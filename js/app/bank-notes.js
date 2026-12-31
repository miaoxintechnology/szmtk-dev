/* 题库本地记录/笔记存储：IndexedDB 优先，失败回退 localStorage；主脚本通过 ZBBankNotes.create 注入 LS 与 ZBC。 */
(function () {
  'use strict';
  function create(env) {
    var LS = env.LS;
    var ZBC = env.ZBC;

    var NOTES_IDB_NAME = 'zhibank-notes';
    var NOTES_IDB_VERSION = 1;
    var NOTES_IDB_STORE = 'notes';
    var NOTES_IDB_RECORD_KEY = 'current';
    var notesStorageMode = 'localstorage';
    var notesDatabase = null;
    var notesDatabasePromise = null;
    var notesWriteQueue = Promise.resolve();
    var ST = { done: {}, star: {}, wrong: {}, notes: {}, prefs: {} };
    try {
      var savedRaw = localStorage.getItem(LS);
      if (savedRaw) {
        var savedObj = JSON.parse(savedRaw) || {};
        ST.done = savedObj.done || {}; ST.star = savedObj.star || {};
        ST.wrong = savedObj.wrong || {}; ST.notes = savedObj.notes || {};
        ST.prefs = savedObj.prefs || {};
      }
    } catch (e) {}
    function progressRecordForLocalStorage(includeNotes) {
      var record = { done: ST.done, star: ST.star, wrong: ST.wrong, prefs: ST.prefs };
      if (includeNotes) record.notes = ST.notes;
      return record;
    }
    function saveProgressRecord(includeNotes) {
      try { localStorage.setItem(LS, JSON.stringify(progressRecordForLocalStorage(includeNotes))); return true; } catch (e) { return false; }
    }
    function save() {
      saveProgressRecord(notesStorageMode !== 'indexeddb');
      if (notesStorageMode === 'indexeddb') queueNotesWriteToIndexedDb();
    }
    var noteSeq = 0;
    function makeNoteId() {
      noteSeq++;
      return 'n' + Date.now().toString(36) + noteSeq.toString(36) + Math.random().toString(36).slice(2, 6);
    }
    function normalizeNoteList(value) {
      var src;
      if (Array.isArray(value)) src = value;
      else if (typeof value === 'string' && value.trim()) src = [value];
      else src = [];
      var out = [];
      src.forEach(function (item) {
        var text = typeof item === 'string' ? item : (item && typeof item.text === 'string' ? item.text : '');
        if (!text || !text.trim()) return;
        var at = item && typeof item === 'object' ? Number(item.at) || 0 : 0;
        out.push({
          id: item && typeof item === 'object' && item.id ? String(item.id) : makeNoteId(),
          text: text,
          at: at || Date.now(),
          updatedAt: item && typeof item === 'object' ? Number(item.updatedAt) || at || 0 : 0
        });
      });
      return out;
    }
    Object.keys(ST.notes).forEach(function (k) {
      var arr = normalizeNoteList(ST.notes[k]);
      if (arr.length) ST.notes[k] = arr; else delete ST.notes[k];
    });
    function notesOf(k) {
      var v = ST.notes[k];
      if (!v) return [];
      if (!Array.isArray(v)) {
        v = normalizeNoteList(v);
        if (v.length) ST.notes[k] = v; else delete ST.notes[k];
      }
      return v;
    }
    function totalNoteCount() {
      var n = 0;
      Object.keys(ST.notes).forEach(function (k) { n += notesOf(k).length; });
      return n;
    }

    /* ============ 题库笔记存储：IndexedDB 优先，失败回退 localStorage ============ */
    function normalizeNotesMap(raw) {
      var out = {};
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
      Object.keys(raw).forEach(function (k) {
        var arr = normalizeNoteList(raw[k]);
        if (arr.length) out[k] = arr;
      });
      return out;
    }
    function noteUpdatedTime(note) {
      return Number(note && (note.updatedAt || note.at)) || 0;
    }
    function mergeNotesMaps(indexedNotes, localNotes) {
      var out = normalizeNotesMap(indexedNotes);
      var incoming = normalizeNotesMap(localNotes);
      Object.keys(incoming).forEach(function (k) {
        var current = out[k] ? out[k].slice() : [];
        var byId = {};
        current.forEach(function (note, i) { byId[note.id] = i; });
        incoming[k].forEach(function (note) {
          if (!Object.prototype.hasOwnProperty.call(byId, note.id)) {
            byId[note.id] = current.length;
            current.push(note);
          } else {
            var index = byId[note.id];
            // 旧版/降级期间写入 localStorage 的笔记同 id 较新时覆盖 IndexedDB 中较旧的那条。
            if (noteUpdatedTime(note) >= noteUpdatedTime(current[index])) current[index] = note;
          }
        });
        if (current.length) out[k] = current;
      });
      return out;
    }
    function openNotesDatabase() {
      if (notesDatabase) return Promise.resolve(notesDatabase);
      if (notesDatabasePromise) return notesDatabasePromise;
      notesDatabasePromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          reject(new Error('IndexedDB notes open timeout'));
        }, 3000);
        var request;
        try {
          request = window.indexedDB.open(NOTES_IDB_NAME, NOTES_IDB_VERSION);
        } catch (error) {
          clearTimeout(timer);
          reject(error);
          return;
        }
        request.onupgradeneeded = function () {
          var db = request.result;
          if (!db.objectStoreNames.contains(NOTES_IDB_STORE)) db.createObjectStore(NOTES_IDB_STORE);
        };
        request.onerror = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(request.error || new Error('IndexedDB notes open failed'));
        };
        request.onblocked = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(new Error('IndexedDB notes open blocked'));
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
            if (notesDatabase === db) {
              notesDatabase = null;
              notesDatabasePromise = null;
            }
          };
          notesDatabase = db;
          resolve(db);
        };
      }).catch(function (error) {
        notesDatabasePromise = null;
        throw error;
      });
      return notesDatabasePromise;
    }
    function notesStoreRequest(mode, operation) {
      return openNotesDatabase().then(function (db) {
        return new Promise(function (resolve, reject) {
          var transaction, request;
          try {
            transaction = db.transaction(NOTES_IDB_STORE, mode);
            request = operation(transaction.objectStore(NOTES_IDB_STORE));
          } catch (error) {
            reject(error);
            return;
          }
          var value;
          var finished = false;
          function fail(error) {
            if (finished) return;
            finished = true;
            reject(error);
          }
          request.onsuccess = function () { value = request.result; };
          request.onerror = function () { fail(request.error || new Error('IndexedDB notes request failed')); };
          transaction.oncomplete = function () {
            if (finished) return;
            finished = true;
            resolve(value);
          };
          transaction.onerror = function () { fail(transaction.error || request.error || new Error('IndexedDB notes transaction failed')); };
          transaction.onabort = function () { fail(transaction.error || new Error('IndexedDB notes transaction aborted')); };
        });
      });
    }
    function readIndexedDbNotes(value) {
      if (value && typeof value === 'object' && value.schemaVersion === 1
        && value.notes && typeof value.notes === 'object' && !Array.isArray(value.notes)) return value.notes;
      return null;
    }
    function writeNotesToDatabase(notes) {
      return notesStoreRequest('readwrite', function (store) {
        return store.put({ schemaVersion: 1, savedAt: Date.now(), notes: notes }, NOTES_IDB_RECORD_KEY);
      }).then(function () { return true; });
    }
    function fallbackNotesToLocalStorage() {
      if (notesDatabase) {
        try { notesDatabase.close(); } catch (error) {}
        notesDatabase = null;
        notesDatabasePromise = null;
      }
      notesStorageMode = 'localstorage';
      return saveProgressRecord(true);
    }
    function queueNotesWriteToIndexedDb() {
      var snapshot;
      try { snapshot = JSON.parse(JSON.stringify(ST.notes || {})); } catch (error) { snapshot = {}; }
      notesWriteQueue = notesWriteQueue.then(function () {
        if (notesStorageMode !== 'indexeddb') return false;
        return writeNotesToDatabase(snapshot).then(function () {
          return true;
        }, function () {
          fallbackNotesToLocalStorage();
          return false;
        });
      });
      return notesWriteQueue;
    }
    function clearStoredNotes() {
      notesWriteQueue = notesWriteQueue.then(function () {
        // 即使当前是 localStorage 回退模式，也要清掉可能更早写入的 IDB 副本，避免以后恢复 IDB 时旧笔记复活。
        if (!window.indexedDB) return false;
        return notesStoreRequest('readwrite', function (store) {
          return store.delete(NOTES_IDB_RECORD_KEY);
        }).then(function () { return true; }, function () { return false; });
      });
      return notesWriteQueue;
    }
    async function initNotesStorage() {
      try {
        if (!ZBC || typeof ZBC.checkIndexedDBUsable !== 'function') return false;
        var probe = await ZBC.checkIndexedDBUsable(3000);
        if (!probe.supported) return false;
        var storedValue = await notesStoreRequest('readonly', function (store) {
          return store.get(NOTES_IDB_RECORD_KEY);
        });
        var indexedNotes = readIndexedDbNotes(storedValue) || {};
        var mergedNotes = mergeNotesMaps(indexedNotes, ST.notes);
        // 首次迁移或降级期间产生的新笔记在这里合并并写回；写入成功后才切到 IndexedDB 主存储。
        await writeNotesToDatabase(mergedNotes);
        ST.notes = mergedNotes;
        notesStorageMode = 'indexeddb';
        saveProgressRecord(false);
        return true;
      } catch (error) {
        if (notesDatabase) {
          try { notesDatabase.close(); } catch (closeError) {}
          notesDatabase = null;
          notesDatabasePromise = null;
        }
        notesStorageMode = 'localstorage';
        return false;
      }
    }

    return {
      ST: ST,
      clearStoredNotes: clearStoredNotes,
      initNotesStorage: initNotesStorage,
      makeNoteId: makeNoteId,
      normalizeNoteList: normalizeNoteList,
      notesOf: notesOf,
      save: save,
      totalNoteCount: totalNoteCount
    };
  }
  window.ZBBankNotes = { create: create };
})();
