/* AI 会话持久化：IndexedDB 优先、localStorage 回退、旧版迁移、写入队列与恢复读取。
   存储连接/后端/队列状态归本模块私有；conversation/workspace 状态由 env getters 实时读取。 */
(function () {
  'use strict';
  function create(env) {
    var historyStorageWarned = false;
    var historyStorageBackend = 'pending';
    var historyDatabase = null;
    var historyWriteQueue = Promise.resolve();
    var DEFAULT_WORKSPACE_ID = env.DEFAULT_WORKSPACE_ID;
    var HISTORY_IDB_NAME = env.HISTORY_IDB_NAME;
    var HISTORY_IDB_RECORD_KEY = env.HISTORY_IDB_RECORD_KEY;
    var HISTORY_IDB_STORE = env.HISTORY_IDB_STORE;
    var HISTORY_IDB_VERSION = env.HISTORY_IDB_VERSION;
    var HISTORY_KEY = env.HISTORY_KEY;
    var HISTORY_V2_KEY = env.HISTORY_V2_KEY;
    var HISTORY_V3_KEY = env.HISTORY_V3_KEY;
    var HISTORY_V4_KEY = env.HISTORY_V4_KEY;
    var HISTORY_V5_KEY = env.HISTORY_V5_KEY;
    var HISTORY_VERSION = env.HISTORY_VERSION;
    var LEGACY_COMPRESSED_PREFIX = env.LEGACY_COMPRESSED_PREFIX;
    var LEGACY_HISTORY_KEY = env.LEGACY_HISTORY_KEY;
    var chat = env.chat;
    var deriveMessagesFromEvents = env.deriveMessagesFromEvents;
    var isHistoryObject = env.isHistoryObject;
    var makeTitle = env.makeTitle;
    var normalizeConversationEvents = env.normalizeConversationEvents;
    var normalizeConversationEventsV5 = env.normalizeConversationEventsV5;
    var normalizeLegacyConversationEvents = env.normalizeLegacyConversationEvents;
    var normalizeMessageTime = env.normalizeMessageTime;
    var normalizeStoredMessage = env.normalizeStoredMessage;
    var showToast = env.showToast;
    var title = env.title;
    var upgradeLegacyConversationEvents = env.upgradeLegacyConversationEvents;
    var upgradeV5EventsToV6 = env.upgradeV5EventsToV6;
    function migrateLegacyConversationEvents(item) {
      if (!Array.isArray(item.messages)) return null;
      var legacyMessages = [];
      item.messages.forEach(function (message) {
        var normalized = normalizeStoredMessage(message);
        if (normalized) legacyMessages.push(normalized);
      });
      if (!legacyMessages.length) return null;
      var fallbackTime = normalizeMessageTime(Number(item.updatedAt))
        || normalizeMessageTime(Number(item.createdAt)) || Date.now();
      var events = [];
      var turn = 0;
      var openTurn = false;
      var lastTime = fallbackTime;
      var lastAssistant = null;
      function addEvent(type, time, data) {
        events.push({ type: type, seq: events.length, time: time, data: data });
      }
      function closeTurn() {
        if (!openTurn) return;
        var reason = lastAssistant && (lastAssistant.finishReason === 'length' || lastAssistant.finishReason === 'max_tokens')
          ? { kind: 'max-tokens' }
          : { kind: 'completed' };
        addEvent('turn/end', lastTime, { turn: turn, reason: reason });
        openTurn = false;
        lastAssistant = null;
      }
      legacyMessages.forEach(function (message) {
        var knownTime = normalizeMessageTime(message.time);
        var eventTime = knownTime === null ? lastTime : knownTime;
        if (message.role === 'user') {
          closeTurn();
          turn += 1;
          openTurn = true;
          addEvent('turn/start', eventTime, { turn: turn });
          var userData = { content: message.content };
          if (knownTime === null) userData.timeKnown = false;
          addEvent('user/message', eventTime, userData);
        } else {
          if (!openTurn) {
            turn += 1;
            openTurn = true;
            addEvent('turn/start', eventTime, { turn: turn });
          }
          var assistantData = { turn: turn, step: 1, content: message.content };
          if (message.reasoning) assistantData.reasoning = message.reasoning;
          if (typeof message.reasoningMs === 'number') assistantData.reasoningMs = message.reasoningMs;
          if (message.finishReason) assistantData.finishReason = message.finishReason;
          if (knownTime === null) assistantData.timeKnown = false;
          addEvent('assistant/message', eventTime, assistantData);
          lastAssistant = message;
        }
        if (eventTime > lastTime) lastTime = eventTime;
      });
      closeTurn();
      return events;
    }

    // 题库/AI 页面前端 IndexedDB 可用性探测（来自用户提供的探测代码）。
    // 用随机库试开一次，避免受同名旧库或业务库影响；超时、被阻止、异常都视为不可用。
    function checkIndexedDBUsable(timeout = 3000) {
      return new Promise((resolve) => {
        if (typeof window === 'undefined' || !window.indexedDB) {
          return resolve({ supported: false, reason: 'no-indexedDB-object' });
        }

        let settled = false;
        const done = (result) => {
          if (settled) return;
          settled = true;
          resolve(result);
        };

        // 超时保护：某些环境 open 既不成功也不报错
        const timer = setTimeout(() => {
          done({ supported: false, reason: 'timeout' });
        }, timeout);

        let request;
        try {
          // 用一个随机库名，避免和业务库冲突
          const dbName = `__idb_probe_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          request = window.indexedDB.open(dbName, 1);
        } catch (e) {
          clearTimeout(timer);
          return done({ supported: false, reason: 'open-threw', error: e });
        }

        request.onerror = () => {
          clearTimeout(timer);
          done({ supported: false, reason: 'open-error', error: request.error });
        };

        request.onblocked = () => {
          clearTimeout(timer);
          done({ supported: false, reason: 'blocked' });
        };

        request.onsuccess = () => {
          clearTimeout(timer);
          const db = request.result;
          // 清理探测库，避免遗留
          try {
            db.close();
            window.indexedDB.deleteDatabase(db.name);
          } catch (_) {}
          done({ supported: true, reason: 'ok' });
        };
      });
    }

    function buildHistoryStorageRecord() {
      return {
        version: HISTORY_VERSION,
        savedAt: Date.now(),
        workspaces: env.getWorkspaces().map(function (workspace) {
          return {
            id: workspace.id,
            name: workspace.name,
            createdAt: workspace.createdAt,
            collapsed: !!workspace.collapsed,
            parentId: workspace.parentId || null
          };
        }),
        conversations: env.getConversations().map(function (conversation) {
          return {
            id: conversation.id,
            workspaceId: conversation.workspaceId,
            title: conversation.title,
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
            archived: !!conversation.archived,
            pinned: !!conversation.pinned,
            unread: !!conversation.unread,
            events: Array.isArray(conversation.events) ? conversation.events : []
          };
        }),
        activeWorkspaceId: env.getActiveWorkspaceId(),
        activeConversationId: chat.activeId,
        view: {
          groupBy: env.getViewOptions().groupBy,
          orderBy: env.getViewOptions().orderBy,
          archivedFilter: env.getViewOptions().archivedFilter
        }
      };
    }

    function expandHistoryStorageRecord(record) {
      if (!isHistoryObject(record) || record.v !== 3
        || !Array.isArray(record.w) || !Array.isArray(record.c)) return null;
      var loadedWorkspaces = record.w.filter(Array.isArray).map(function (item) {
        return {
          id: item[0], name: item[1], createdAt: item[2],
          collapsed: item[3] === 1, parentId: typeof item[4] === 'string' ? item[4] : null
        };
      });
      var loadedConversations = record.c.filter(Array.isArray).map(function (item) {
        var flags = typeof item[5] === 'number' ? item[5] : 0;
        return {
          id: item[0], workspaceId: item[1], title: item[2], createdAt: item[3], updatedAt: item[4],
          archived: !!(flags & 1), pinned: !!(flags & 2), unread: !!(flags & 4),
          events: Array.isArray(item[6]) ? item[6] : []
        };
      });
      var view = { groupBy: 'workspace', orderBy: 'updated', archivedFilter: 'default' };
      if (Array.isArray(record.o)) {
        if (record.o[0] === 'flat' || record.o[0] === 'workspace-tree') view.groupBy = record.o[0];
        if (record.o[1] === 'manual') view.orderBy = 'manual';
        if (record.o[2] === 'show' || record.o[2] === 'only') view.archivedFilter = record.o[2];
      }
      return {
        version: 3,
        workspaces: loadedWorkspaces,
        conversations: loadedConversations,
        activeWorkspaceId: typeof record.aw === 'string' ? record.aw : null,
        activeConversationId: typeof record.ac === 'string' ? record.ac : null,
        view: view
      };
    }

    // v3 was compressed (LZString UTF-16) and is decoded only to migrate old
    // history. Current records are readable JSON and never use this path.
    function decodeCompressedHistoryStorage(raw) {
      if (typeof raw !== 'string' || raw.indexOf(LEGACY_COMPRESSED_PREFIX) !== 0) return null;
      if (!window.LZString || typeof window.LZString.decompressFromUTF16 !== 'function') return null;
      var json = window.LZString.decompressFromUTF16(raw.slice(LEGACY_COMPRESSED_PREFIX.length));
      if (!json) return null;
      try {
        var decoded = expandHistoryStorageRecord(JSON.parse(json));
        return decoded && decoded.version === 3 ? decoded : null;
      } catch (error) {
        return null;
      }
    }

    function readHistoryState(indexedDbRecord) {
      function initialState() {
        return {
          workspaces: [{ id: DEFAULT_WORKSPACE_ID, name: '默认工作区', createdAt: Date.now(), collapsed: false, parentId: null }],
          conversations: [],
          activeWorkspaceId: DEFAULT_WORKSPACE_ID,
          activeConversationId: null,
          view: { groupBy: 'workspace', orderBy: 'updated', archivedFilter: 'default' }
        };
      }
      var data = indexedDbRecord || null;
      var sourceKey = data ? HISTORY_IDB_RECORD_KEY : null;
      try {
        if (!data) {
          var sources = [
            { key: HISTORY_KEY, version: HISTORY_VERSION, compressed: false },
            { key: HISTORY_V5_KEY, version: 5, compressed: false },
            { key: HISTORY_V4_KEY, version: 4, compressed: false },
            { key: HISTORY_V3_KEY, version: 3, compressed: true },
            { key: HISTORY_V2_KEY, version: 2, compressed: false },
            { key: LEGACY_HISTORY_KEY, version: 1, compressed: false }
          ];
          for (var sourceIndex = 0; sourceIndex < sources.length && !data; sourceIndex++) {
            var source = sources[sourceIndex];
            var raw = localStorage.getItem(source.key);
            if (!raw) continue;
            var decoded = null;
            if (source.compressed) {
              decoded = decodeCompressedHistoryStorage(raw);
            } else {
              try { decoded = JSON.parse(raw); } catch (error) { decoded = null; }
            }
            if (decoded && decoded.version === source.version) {
              data = decoded;
              sourceKey = source.key;
            }
          }
        }
      } catch (error) {
        return initialState();
      }
      if (!data) return initialState();
      var needsUpgrade = data.version !== HISTORY_VERSION;

      var loadedWorkspaces = [];
      var seenWorkspaces = Object.create(null);
      if (Array.isArray(data.workspaces)) {
        data.workspaces.forEach(function (workspace) {
          if (!workspace || typeof workspace.id !== 'string' || !workspace.id || seenWorkspaces[workspace.id]) return;
          var name = typeof workspace.name === 'string' && workspace.name.trim()
            ? workspace.name.trim().slice(0, 40)
            : '未命名工作区';
          var createdAt = Number(workspace.createdAt) > 0 ? Number(workspace.createdAt) : Date.now();
          seenWorkspaces[workspace.id] = true;
          loadedWorkspaces.push({
            id: workspace.id,
            name: name,
            createdAt: createdAt,
            collapsed: !!workspace.collapsed,
            parentId: typeof workspace.parentId === 'string' ? workspace.parentId : null
          });
        });
      }
      if (!loadedWorkspaces.length) {
        loadedWorkspaces.unshift({ id: DEFAULT_WORKSPACE_ID, name: '默认工作区', createdAt: Date.now(), collapsed: false, parentId: null });
        seenWorkspaces[DEFAULT_WORKSPACE_ID] = true;
      }
      loadedWorkspaces.sort(function (a, b) { return a.createdAt - b.createdAt; });
      loadedWorkspaces.forEach(function (workspace) {
        var parentId = workspace.parentId;
        if (!parentId || parentId === workspace.id || !seenWorkspaces[parentId]) {
          workspace.parentId = null;
          return;
        }
        var chain = Object.create(null);
        var cursor = parentId;
        while (cursor) {
          if (cursor === workspace.id || chain[cursor]) {
            workspace.parentId = null;
            break;
          }
          chain[cursor] = true;
          var parentWorkspace = null;
          for (var k = 0; k < loadedWorkspaces.length; k++) {
            if (loadedWorkspaces[k].id === cursor) { parentWorkspace = loadedWorkspaces[k]; break; }
          }
          cursor = parentWorkspace ? parentWorkspace.parentId : null;
        }
      });

      var loadedConversations = [];
      var seenConversations = Object.create(null);
      if (Array.isArray(data.conversations)) {
        data.conversations.forEach(function (item) {
          if (!item || typeof item.id !== 'string' || !item.id || seenConversations[item.id]) return;
          var events = null;
          if (data.version === HISTORY_VERSION) {
            events = normalizeConversationEvents(item.events);
          } else if (data.version === 5) {
            var v5Events = normalizeConversationEventsV5(item.events);
            if (v5Events) events = upgradeV5EventsToV6(v5Events);
          } else {
            var legacyEvents = normalizeLegacyConversationEvents(
              data.version === 1 ? migrateLegacyConversationEvents(item) : item.events
            );
            if (legacyEvents) events = upgradeLegacyConversationEvents(legacyEvents);
            if (events) events = upgradeV5EventsToV6(events);
          }
          if (!events) return;
          var messages = deriveMessagesFromEvents(events);
          if (!messages.length) return;
          var fallbackWorkspaceId = loadedWorkspaces[0] ? loadedWorkspaces[0].id : DEFAULT_WORKSPACE_ID;
          var workspaceId = seenWorkspaces[item.workspaceId] ? item.workspaceId : fallbackWorkspaceId;
          var firstUser = null;
          for (var i = 0; i < messages.length; i++) {
            if (messages[i].role === 'user') { firstUser = messages[i]; break; }
          }
          var title = typeof item.title === 'string' && item.title.trim()
            ? item.title.trim().slice(0, 60)
            : makeTitle(firstUser ? firstUser.content : '');
          var createdAt = Number(item.createdAt) > 0 ? Number(item.createdAt) : Date.now();
          var updatedAt = Number(item.updatedAt) > 0 ? Number(item.updatedAt) : createdAt;
          var archived = !!item.archived;
          seenConversations[item.id] = true;
          loadedConversations.push({
            id: item.id,
            workspaceId: workspaceId,
            title: title || '新会话',
            createdAt: createdAt,
            updatedAt: updatedAt,
            archived: archived,
            pinned: !archived && !!item.pinned,
            unread: !archived && !!item.unread,
            events: events,
            messages: messages
          });
        });
      }

      var fallbackWorkspaceId = loadedWorkspaces[0] ? loadedWorkspaces[0].id : DEFAULT_WORKSPACE_ID;
      var activeWorkspace = seenWorkspaces[data.activeWorkspaceId] ? data.activeWorkspaceId : fallbackWorkspaceId;
      var activeConversation = null;
      if (typeof data.activeConversationId === 'string') {
        for (var j = 0; j < loadedConversations.length; j++) {
          if (loadedConversations[j].id === data.activeConversationId) {
            activeConversation = loadedConversations[j];
            break;
          }
        }
      }
      if (activeConversation) activeWorkspace = activeConversation.workspaceId;
      if (activeConversation && activeConversation.archived) activeConversation = null;
      var view = { groupBy: 'workspace', orderBy: 'updated', archivedFilter: 'default' };
      if (data.view && (data.view.groupBy === 'flat' || data.view.groupBy === 'workspace-tree')) view.groupBy = data.view.groupBy;
      if (data.view && data.view.orderBy === 'manual') view.orderBy = 'manual';
      if (data.view && (data.view.archivedFilter === 'show' || data.view.archivedFilter === 'only')) view.archivedFilter = data.view.archivedFilter;
      return {
        workspaces: loadedWorkspaces,
        conversations: loadedConversations,
        activeWorkspaceId: activeWorkspace,
        activeConversationId: activeConversation ? activeConversation.id : null,
        view: view,
        migratedFromLegacy: needsUpgrade,
        migrationKey: sourceKey && sourceKey !== HISTORY_KEY && sourceKey !== HISTORY_IDB_RECORD_KEY ? sourceKey : null,
        sourceKey: sourceKey,
        savedAt: Number(data.savedAt) > 0 ? Number(data.savedAt) : 0
      };
    }

    function warnHistoryStorageFailure() {
      if (historyStorageWarned) return;
      historyStorageWarned = true;
      showToast('无法保存会话历史：浏览器存储不可用或空间不足。');
    }

    function saveHistoryRecordToLocalStorage(record) {
      try {
        var json = JSON.stringify(record);
        if (typeof json !== 'string' || !json) throw new Error('history serialization failed');
        localStorage.setItem(HISTORY_KEY, json);
        return true;
      } catch (error) {
        warnHistoryStorageFailure();
        return false;
      }
    }

    function removeLegacyLocalHistoryRecords() {
      try {
        localStorage.removeItem(HISTORY_V5_KEY);
        localStorage.removeItem(HISTORY_V4_KEY);
        localStorage.removeItem(HISTORY_V3_KEY);
        localStorage.removeItem(HISTORY_V2_KEY);
        localStorage.removeItem(LEGACY_HISTORY_KEY);
      } catch (error) {
        // The current record is already saved; leftover old records are ignored on the next read.
      }
    }

    function removeAllLocalHistoryRecords() {
      try {
        localStorage.removeItem(HISTORY_KEY);
        localStorage.removeItem(HISTORY_V5_KEY);
        localStorage.removeItem(HISTORY_V4_KEY);
        localStorage.removeItem(HISTORY_V3_KEY);
        localStorage.removeItem(HISTORY_V2_KEY);
        localStorage.removeItem(LEGACY_HISTORY_KEY);
      } catch (error) {
        // The IndexedDB copy is already committed; an unreadable localStorage entry is harmless.
      }
    }

    function openHistoryDatabase() {
      return new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          reject(new Error('IndexedDB open timeout'));
        }, 3000);
        var request;
        try {
          request = window.indexedDB.open(HISTORY_IDB_NAME, HISTORY_IDB_VERSION);
        } catch (error) {
          clearTimeout(timer);
          reject(error);
          return;
        }
        request.onupgradeneeded = function () {
          var db = request.result;
          if (!db.objectStoreNames.contains(HISTORY_IDB_STORE)) db.createObjectStore(HISTORY_IDB_STORE);
        };
        request.onerror = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(request.error || new Error('IndexedDB open failed'));
        };
        request.onblocked = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(new Error('IndexedDB open blocked'));
        };
        request.onsuccess = function () {
          if (settled) {
            try { request.result.close(); } catch (error) {}
            return;
          }
          settled = true;
          clearTimeout(timer);
          var db = request.result;
          db.onversionchange = function () {
            try { db.close(); } catch (error) {}
            if (historyDatabase === db) historyDatabase = null;
          };
          resolve(db);
        };
      });
    }

    function readHistoryDatabaseRecord(db) {
      return new Promise(function (resolve, reject) {
        if (!db) { reject(new Error('IndexedDB is not open')); return; }
        var transaction, request, value;
        try {
          transaction = db.transaction(HISTORY_IDB_STORE, 'readonly');
          request = transaction.objectStore(HISTORY_IDB_STORE).get(HISTORY_IDB_RECORD_KEY);
        } catch (error) {
          reject(error);
          return;
        }
        var finished = false;
        function fail(error) {
          if (finished) return;
          finished = true;
          reject(error);
        }
        request.onsuccess = function () { value = request.result; };
        request.onerror = function () { fail(request.error || new Error('IndexedDB history read failed')); };
        transaction.oncomplete = function () {
          if (finished) return;
          finished = true;
          resolve(value);
        };
        transaction.onerror = function () { fail(transaction.error || request.error || new Error('IndexedDB history read failed')); };
        transaction.onabort = function () { fail(transaction.error || new Error('IndexedDB history read aborted')); };
      });
    }

    function writeHistoryDatabaseRecord(db, historyRecord) {
      return new Promise(function (resolve, reject) {
        if (!db) { reject(new Error('IndexedDB is not open')); return; }
        var transaction;
        try {
          transaction = db.transaction(HISTORY_IDB_STORE, 'readwrite');
          transaction.objectStore(HISTORY_IDB_STORE).put({
            schemaVersion: 1,
            savedAt: Date.now(),
            history: historyRecord
          }, HISTORY_IDB_RECORD_KEY);
        } catch (error) {
          reject(error);
          return;
        }
        var finished = false;
        function fail(error) {
          if (finished) return;
          finished = true;
          reject(error);
        }
        transaction.oncomplete = function () {
          if (finished) return;
          finished = true;
          resolve(true);
        };
        transaction.onerror = function () { fail(transaction.error || new Error('IndexedDB history write failed')); };
        transaction.onabort = function () { fail(transaction.error || new Error('IndexedDB history write aborted')); };
      });
    }

    function extractIndexedDbHistoryRecord(value) {
      if (!value || typeof value !== 'object') return null;
      var record = value.schemaVersion === 1 && value.history && typeof value.history === 'object'
        ? value.history
        : value;
      if (!record || !Number.isInteger(record.version) || record.version < 1 || record.version > HISTORY_VERSION
        || !Array.isArray(record.workspaces) || !Array.isArray(record.conversations)) return null;
      return record;
    }

    function fallbackHistoryStorageToLocalStorage() {
      if (historyDatabase) {
        try { historyDatabase.close(); } catch (error) {}
        historyDatabase = null;
      }
      historyStorageBackend = 'localstorage';
      try {
        return saveHistoryRecordToLocalStorage(buildHistoryStorageRecord());
      } catch (error) {
        warnHistoryStorageFailure();
        return false;
      }
    }

    function queueHistoryRecordToIndexedDatabase(historyRecord) {
      historyWriteQueue = historyWriteQueue.then(function () {
        if (historyStorageBackend !== 'indexeddb') return false;
        return writeHistoryDatabaseRecord(historyDatabase, historyRecord).then(function () {
          return true;
        }, function () {
          // 写入失败（配额、连接失效、序列化错误等）时保留当前完整状态到 localStorage。
          fallbackHistoryStorageToLocalStorage();
          return false;
        });
      });
      return historyWriteQueue;
    }

    function saveHistoryState() {
      var record;
      try {
        record = buildHistoryStorageRecord();
      } catch (error) {
        warnHistoryStorageFailure();
        return false;
      }
      if (historyStorageBackend === 'indexeddb') {
        queueHistoryRecordToIndexedDatabase(record);
        return true;
      }
      if (historyStorageBackend === 'localstorage') return saveHistoryRecordToLocalStorage(record);
      return false;
    }

    async function loadHistoryStateForBoot() {
      var probe;
      try {
        probe = await checkIndexedDBUsable(3000);
      } catch (error) {
        probe = { supported: false, reason: 'probe-rejected' };
      }
      if (!probe.supported) {
        historyStorageBackend = 'localstorage';
        return { state: readHistoryState(), migrateToIndexedDB: false };
      }
      try {
        historyDatabase = await openHistoryDatabase();
        var dbValue = await readHistoryDatabaseRecord(historyDatabase);
        var indexedRecord = extractIndexedDbHistoryRecord(dbValue);
        var localState = readHistoryState();
        if (indexedRecord) {
          historyStorageBackend = 'indexeddb';
          var indexedSavedAt = Number(dbValue && dbValue.savedAt) || Number(indexedRecord.savedAt) || 0;
          // IndexedDB 主存储成功后 localStorage 会被清空；若它再次出现，只可能是 IDB 不可用期间
          // 的回退写入。带 savedAt 且确实更新的本地记录优先并补写回 IDB，避免恢复时丢新数据。
          if ((localState.sourceKey === HISTORY_KEY || localState.sourceKey === HISTORY_V5_KEY || localState.sourceKey === HISTORY_V4_KEY)
            && Number(localState.savedAt) > indexedSavedAt) {
            return { state: localState, migrateToIndexedDB: true };
          }
          removeAllLocalHistoryRecords();
          var indexedState = readHistoryState(indexedRecord);
          return { state: indexedState, migrateToIndexedDB: indexedState.migratedFromLegacy === true };
        }
        historyStorageBackend = 'indexeddb';
        return { state: localState, migrateToIndexedDB: !!localState.sourceKey };
      } catch (error) {
        if (historyDatabase) {
          try { historyDatabase.close(); } catch (closeError) {}
          historyDatabase = null;
        }
        historyStorageBackend = 'localstorage';
        return { state: readHistoryState(), migrateToIndexedDB: false };
      }
    }

    return {
      migrateLegacyConversationEvents: migrateLegacyConversationEvents,
      checkIndexedDBUsable: checkIndexedDBUsable,
      buildHistoryStorageRecord: buildHistoryStorageRecord,
      expandHistoryStorageRecord: expandHistoryStorageRecord,
      decodeCompressedHistoryStorage: decodeCompressedHistoryStorage,
      readHistoryState: readHistoryState,
      warnHistoryStorageFailure: warnHistoryStorageFailure,
      saveHistoryRecordToLocalStorage: saveHistoryRecordToLocalStorage,
      removeLegacyLocalHistoryRecords: removeLegacyLocalHistoryRecords,
      removeAllLocalHistoryRecords: removeAllLocalHistoryRecords,
      openHistoryDatabase: openHistoryDatabase,
      readHistoryDatabaseRecord: readHistoryDatabaseRecord,
      writeHistoryDatabaseRecord: writeHistoryDatabaseRecord,
      extractIndexedDbHistoryRecord: extractIndexedDbHistoryRecord,
      fallbackHistoryStorageToLocalStorage: fallbackHistoryStorageToLocalStorage,
      queueHistoryRecordToIndexedDatabase: queueHistoryRecordToIndexedDatabase,
      saveHistoryState: saveHistoryState,
      loadHistoryStateForBoot: loadHistoryStateForBoot,
      getDatabase: function () { return historyDatabase; },
      getBackend: function () { return historyStorageBackend; }
    };
  }
  window.ZBAIHistoryStore = { create: create };
})();
