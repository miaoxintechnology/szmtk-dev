/* AI 页面启动与事件绑定：发送表单、侧栏/主题、各浮层与快捷键绑定、历史恢复与首次渲染。 */
(function () {
  'use strict';
  function create(env) {
    var AI_MAX_TOKENS = env.AI_MAX_TOKENS;
    var AI_PROVIDER = env.AI_PROVIDER;
    var AI_SYSTEM_SECTION_NAME = env.AI_SYSTEM_SECTION_NAME;
    var ASK_USER_QUESTION_SCHEMA = env.ASK_USER_QUESTION_SCHEMA;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var aiPreferences = env.aiPreferences;
    var appendConversationEvent = env.appendConversationEvent;
    var applyViewOption = env.applyViewOption;
    var archiveWorkspaceSessions = env.archiveWorkspaceSessions;
    var assistantTemplate = env.assistantTemplate;
    var buildAiSystemPrompt = env.buildAiSystemPrompt;
    var buildHistoryStorageRecord = env.buildHistoryStorageRecord;
    var buildModelSwitchNotice = env.buildModelSwitchNotice;
    var buildRequestHistoryFromMessages = env.buildRequestHistoryFromMessages;
    var chat = env.chat;
    var closeModelPicker = env.closeModelPicker;
    var closeSearch = env.closeSearch;
    var closeSessionActionsMenu = env.closeSessionActionsMenu;
    var closeViewOptions = env.closeViewOptions;
    var closeWorkspaceActionsMenu = env.closeWorkspaceActionsMenu;
    var closeWorkspacePicker = env.closeWorkspacePicker;
    var copyConversationId = env.copyConversationId;
    var createAssistantTurn = env.createAssistantTurn;
    var createUserTurn = env.createUserTurn;
    var createWorkspace = env.createWorkspace;
    var deleteConversation = env.deleteConversation;
    var deleteWorkspace = env.deleteWorkspace;
    var exportConversationLog = env.exportConversationLog;
    var fallbackHistoryStorageToLocalStorage = env.fallbackHistoryStorageToLocalStorage;
    var forkConversation = env.forkConversation;
    var form = env.form;
    var getActiveConversation = env.getActiveConversation;
    var getAiEffort = env.getAiEffort;
    var getAiModel = env.getAiModel;
    var getSessionActionMenuItems = env.getSessionActionMenuItems;
    var getWorkspaceActionMenuItems = env.getWorkspaceActionMenuItems;
    var historyRequestConfig = env.historyRequestConfig;
    var historyStoreUi = env.historyStoreUi;
    var historySystemPrompt = env.historySystemPrompt;
    var initAiFontSizeControl = env.initAiFontSizeControl;
    var initBackToBottomControl = env.initBackToBottomControl;
    var initConversationWidthControls = env.initConversationWidthControls;
    var initSidebarWidthControls = env.initSidebarWidthControls;
    var initStickyDisclosureHeaders = env.initStickyDisclosureHeaders;
    var input = env.input;
    var isImeComposing = env.isImeComposing;
    var loadHistoryStateForBoot = env.loadHistoryStateForBoot;
    var makeTitle = env.makeTitle;
    var newId = env.newId;
    var nextConversationTurn = env.nextConversationTurn;
    var openSearch = env.openSearch;
    var refreshMessageClocks = env.refreshMessageClocks;
    var removeAllLocalHistoryRecords = env.removeAllLocalHistoryRecords;
    var removeLegacyLocalHistoryRecords = env.removeLegacyLocalHistoryRecords;
    var renameConversation = env.renameConversation;
    var renameWorkspace = env.renameWorkspace;
    var renderAssistantInjections = env.renderAssistantInjections;
    var renderComposerStats = env.renderComposerStats;
    var renderConversation = env.renderConversation;
    var renderSessionList = env.renderSessionList;
    var renderTrajectoryView = env.renderTrajectoryView;
    var renderViewOptionsMenu = env.renderViewOptionsMenu;
    var resizeInput = env.resizeInput;
    var saveAiPreferences = env.saveAiPreferences;
    var saveHistoryState = env.saveHistoryState;
    var scheduleMessageClockRefresh = env.scheduleMessageClockRefresh;
    var scrollToBottom = env.scrollToBottom;
    var sendBtn = env.sendBtn;
    var sessionActionsMenu = env.sessionActionsMenu;
    var sessionActionsTargetId = env.sessionActionsTargetId;
    var sessionActionsTrigger = env.sessionActionsTrigger;
    var sessionList = env.sessionList;
    var sessionSearchBtn = env.sessionSearchBtn;
    var sessionSearchClear = env.sessionSearchClear;
    var sessionSearchInput = env.sessionSearchInput;
    var setView = env.setView;
    var showToast = env.showToast;
    var showWelcome = env.showWelcome;
    var startResponse = env.startResponse;
    var startSessionInWorkspace = env.startSessionInWorkspace;
    var stopBtn = env.stopBtn;
    var stopGeneration = env.stopGeneration;
    var syncSendState = env.syncSendState;
    var syncSessionTabsState = env.syncSessionTabsState;
    var syncTrajectoryConversation = env.syncTrajectoryConversation;
    var thread = env.thread;
    var title = env.title;
    var toggleArchived = env.toggleArchived;
    var toggleConversationPin = env.toggleConversationPin;
    var toggleConversationUnread = env.toggleConversationUnread;
    var toggleViewOptions = env.toggleViewOptions;
    var trajectoryApi = env.trajectoryApi;
    var updateModelPickerTrigger = env.updateModelPickerTrigger;
    var updateWorkspaceContext = env.updateWorkspaceContext;
    var viewOptionsBtn = env.viewOptionsBtn;
    var viewOptionsMenu = env.viewOptionsMenu;
    var workspaceActionsMenu = env.workspaceActionsMenu;
    var workspaceActionsTargetId = env.workspaceActionsTargetId;
    var workspaceActionsTrigger = env.workspaceActionsTrigger;
    var writeHistoryDatabaseRecord = env.writeHistoryDatabaseRecord;
    var smallScreen = null;
    function closeMobileSidebar() {
      if (smallScreen && smallScreen.matches) document.body.classList.remove('sidebar-open');
    }

    function init() {
      document.getElementById('newChatBtn').addEventListener('click', function () {
        startSessionInWorkspace(env.getActiveWorkspaceId());
      });

      var addWorkspaceBtn = document.getElementById('addWorkspaceBtn');
      if (addWorkspaceBtn) addWorkspaceBtn.addEventListener('click', function () { createWorkspace(null); });

      if (sessionSearchBtn) sessionSearchBtn.addEventListener('click', openSearch);
      if (sessionSearchInput) sessionSearchInput.addEventListener('input', function () {
        env.setSearchQuery(sessionSearchInput.value);
        renderSessionList();
      });
      if (sessionSearchInput) sessionSearchInput.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape') return;
        event.preventDefault();
        closeSearch();
      });
      if (sessionSearchClear) sessionSearchClear.addEventListener('click', closeSearch);
      if (viewOptionsBtn) viewOptionsBtn.addEventListener('click', toggleViewOptions);
      if (viewOptionsMenu) viewOptionsMenu.addEventListener('click', function (event) {
        var target = event.target.closest('[data-view-group], [data-view-order], [data-view-archive]');
        if (!target) return;
        var group = target.getAttribute('data-view-group');
        var order = target.getAttribute('data-view-order');
        var archive = target.getAttribute('data-view-archive');
        if (group) applyViewOption('group', group);
        else if (order) applyViewOption('order', order);
        else if (archive) applyViewOption('archive', archive);
      });
      document.addEventListener('click', function (event) {
        if (!viewOptionsMenu || viewOptionsMenu.hidden) return;
        if (viewOptionsMenu.contains(event.target) || (viewOptionsBtn && viewOptionsBtn.contains(event.target))) return;
        closeViewOptions();
      });
      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape' || !viewOptionsMenu || viewOptionsMenu.hidden) return;
        closeViewOptions();
        if (viewOptionsBtn) viewOptionsBtn.focus();
      });

      if (workspaceActionsMenu) workspaceActionsMenu.addEventListener('click', function (event) {
        var target = event.target.closest('[data-workspace-action]');
        if (!target || target.disabled) return;
        var workspaceId = workspaceActionsTargetId;
        var action = target.getAttribute('data-workspace-action');
        closeWorkspaceActionsMenu(true);
        if (!workspaceId) return;
        if (action === 'new-child') createWorkspace(workspaceId);
        else if (action === 'rename') renameWorkspace(workspaceId);
        else if (action === 'archive-all') archiveWorkspaceSessions(workspaceId);
        else if (action === 'delete') deleteWorkspace(workspaceId);
      });
      document.addEventListener('click', function (event) {
        if (!workspaceActionsMenu || workspaceActionsMenu.hidden) return;
        if (workspaceActionsMenu.contains(event.target)) return;
        if (workspaceActionsTrigger && workspaceActionsTrigger.contains(event.target)) return;
        closeWorkspaceActionsMenu(false);
      });
      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (!workspaceActionsMenu || workspaceActionsMenu.hidden) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          closeWorkspaceActionsMenu(true);
          return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
        var items = getWorkspaceActionMenuItems();
        if (!items.length) return;
        var index = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown') index = index < 0 ? 0 : (index + 1) % items.length;
        else if (event.key === 'ArrowUp') index = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
        else if (event.key === 'Home') index = 0;
        else index = items.length - 1;
        event.preventDefault();
        items[index].focus();
      });
      document.addEventListener('focusin', function (event) {
        if (!workspaceActionsMenu || workspaceActionsMenu.hidden) return;
        if (workspaceActionsMenu.contains(event.target)) return;
        if (event.target === workspaceActionsTrigger) return;
        closeWorkspaceActionsMenu(false);
      });

      if (sessionActionsMenu) sessionActionsMenu.addEventListener('click', function (event) {
        var target = event.target.closest('[data-session-action]');
        if (!target || target.disabled || target.hidden) return;
        var conversationId = sessionActionsTargetId;
        var action = target.getAttribute('data-session-action');
        closeSessionActionsMenu(true);
        if (!conversationId) return;
        if (action === 'pin') toggleConversationPin(conversationId);
        else if (action === 'rename') renameConversation(conversationId);
        else if (action === 'read') toggleConversationUnread(conversationId);
        else if (action === 'fork') forkConversation(conversationId);
        else if (action === 'copy-id') copyConversationId(conversationId);
        else if (action === 'export') exportConversationLog(conversationId);
        else if (action === 'archive') toggleArchived(conversationId);
        else if (action === 'delete') deleteConversation(conversationId);
      });
      document.addEventListener('click', function (event) {
        if (!sessionActionsMenu || sessionActionsMenu.hidden) return;
        if (sessionActionsMenu.contains(event.target)) return;
        if (sessionActionsTrigger && sessionActionsTrigger.contains(event.target)) return;
        closeSessionActionsMenu(false);
      });
      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (!sessionActionsMenu || sessionActionsMenu.hidden) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSessionActionsMenu(true);
          return;
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
        var items = getSessionActionMenuItems();
        if (!items.length) return;
        var index = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown') index = index < 0 ? 0 : (index + 1) % items.length;
        else if (event.key === 'ArrowUp') index = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
        else if (event.key === 'Home') index = 0;
        else index = items.length - 1;
        event.preventDefault();
        items[index].focus();
      });
      document.addEventListener('focusin', function (event) {
        if (!sessionActionsMenu || sessionActionsMenu.hidden) return;
        if (sessionActionsMenu.contains(event.target)) return;
        if (event.target === sessionActionsTrigger) return;
        closeSessionActionsMenu(false);
      });
      if (sessionList) sessionList.addEventListener('scroll', function () {
        closeWorkspaceActionsMenu(false);
        closeSessionActionsMenu(false);
      }, { passive: true });

      input.addEventListener('input', function () {
        resizeInput();
        syncSendState();
      });

      input.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' || event.shiftKey || event.altKey) return;
        if (isImeComposing(event)) return;
        event.preventDefault();
        if (event.repeat) return;
        form.requestSubmit();
      });

      sendBtn.addEventListener('mousedown', function (event) { event.preventDefault(); });
      if (stopBtn) {
        stopBtn.addEventListener('mousedown', function (event) { event.preventDefault(); });
        stopBtn.addEventListener('click', stopGeneration);
      }

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (chat.busy) return;
        var text = input.value.trim();
        if (!text) return;
        if (!assistantTemplate || !thread) {
          showToast('对话界面尚未就绪，请刷新后重试。');
          return;
        }
        closeModelPicker(false);
        closeWorkspacePicker(false);
        var now = Date.now();
        var conversation = getActiveConversation();
        if (!conversation) {
          conversation = {
            id: newId('c'),
            workspaceId: env.getActiveWorkspaceId(),
            title: makeTitle(text),
            createdAt: now,
            updatedAt: now,
            archived: false,
            pinned: false,
            unread: false,
            events: [],
            messages: []
          };
          env.getConversations().unshift(conversation);
          chat.activeId = conversation.id;
          if (env.getViewOptions().archivedFilter === 'only') env.getViewOptions().archivedFilter = 'default';
        }
        env.setActiveWorkspaceId(conversation.workspaceId);
        conversation.unread = false;
        conversation.updatedAt = now;
        syncTrajectoryConversation(conversation);
        // 发送不是切页操作：在轨迹页发消息后仍留在轨迹页，新写入的事件直接重绘到轨迹里。
        var stayInTrajectory = env.getActiveSessionView() === 'trajectory';
        if (!stayInTrajectory) syncSessionTabsState();
        var turnNumber = nextConversationTurn(conversation);
        var previousPrompt = null;
        conversation.events.forEach(function (event) {
          var prompt = historySystemPrompt(event);
          if (prompt) previousPrompt = prompt;
        });
        // 只把真实有正文的 assistant / 成对工具步骤交给模型；上下文注入保持在所属
        // assistant 之前，question-answer 气泡只是 UI 投影，不重复发给模型。
        var priorRequestMessages = buildRequestHistoryFromMessages(conversation.messages);
        var requestConfig = {
          model: getAiModel(aiPreferences.model) ? aiPreferences.model : DEFAULT_AI_MODEL,
          reasoningEffort: getAiEffort(aiPreferences.reasoningEffort) ? aiPreferences.reasoningEffort : DEFAULT_AI_REASONING_EFFORT
        };
        var systemPrompt = buildAiSystemPrompt(requestConfig.model);
        appendConversationEvent(conversation, 'turn/start', { turn: turnNumber, timed: true }, now);
        appendConversationEvent(conversation, 'step/start', { turn: turnNumber, step: 1 }, now);
        var injectedPrompt = null;
        if (previousPrompt !== systemPrompt) {
          appendConversationEvent(conversation, 'system/message', {
            turn: turnNumber,
            step: 1,
            message: {
              role: 'system',
              content: [{ type: 'text', text: systemPrompt }],
              source: {
                kind: 'system-prompt',
                sections: [{ name: AI_SYSTEM_SECTION_NAME, state: 'active', order: 0, contentIndex: 0 }]
              },
              id: newId('msg')
            }
          }, now);
          injectedPrompt = { text: systemPrompt, update: previousPrompt !== null, summary: AI_SYSTEM_SECTION_NAME };
        }
        var userSource = { kind: 'user', rpcId: newId('rpc') };
        try {
          var clientTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
          if (clientTimeZone) userSource.clientTimeZone = clientTimeZone;
        } catch (error) {}
        appendConversationEvent(conversation, 'user/message', {
          role: 'user',
          content: [{ type: 'text', text: text }],
          source: userSource,
          id: newId('msg')
        }, now);
        var previousHeader = null;
        for (var headerIndex = conversation.events.length - 1; headerIndex >= 0; headerIndex--) {
          var previousHeaderEvent = conversation.events[headerIndex];
          if (previousHeaderEvent.type === 'request/header') {
            previousHeader = historyRequestConfig(previousHeaderEvent.data);
            break;
          }
        }
        var injectedContexts = [];
        var modelSwitchNotice = buildModelSwitchNotice(previousHeader, {
          provider: AI_PROVIDER,
          model: requestConfig.model
        });
        if (modelSwitchNotice) {
          appendConversationEvent(conversation, 'user/message', {
            role: 'user',
            content: [{ type: 'text', text: modelSwitchNotice.text }],
            source: modelSwitchNotice.source,
            id: newId('msg')
          }, now);
          injectedContexts.push({
            sourceKind: 'model-selection',
            form: 'notice',
            summary: modelSwitchNotice.summary,
            content: modelSwitchNotice.text
          });
        }
        var toolsChanged = JSON.stringify(previousHeader && previousHeader.tools ? previousHeader.tools : []) !== JSON.stringify([ASK_USER_QUESTION_SCHEMA]);
        if (!previousHeader || previousHeader.model !== requestConfig.model || previousHeader.reasoningEffort !== requestConfig.reasoningEffort || toolsChanged) {
          appendConversationEvent(conversation, 'request/header', {
            header: {
              config: {
                provider: AI_PROVIDER,
                model: requestConfig.model,
                maxTokens: AI_MAX_TOKENS,
                reasoningEffort: requestConfig.reasoningEffort
              },
              tools: [ASK_USER_QUESTION_SCHEMA]
            },
            reason: previousHeader ? 'change' : 'initial'
          }, now);
          appendConversationEvent(conversation, 'request/context', {
            provider: AI_PROVIDER,
            model: requestConfig.model,
            contextWindow: getAiModel(requestConfig.model).contextWindow
          }, now);
        }
        input.value = '';
        resizeInput();
        chat.generation += 1;
        var turn = createAssistantTurn();
        turn.turnNumber = turnNumber;
        turn.stepNumber = 1;
        turn.modelId = requestConfig.model;
        turn.element.querySelector('.assistant-model').textContent = requestConfig.model;
        renderAssistantInjections(turn.element, injectedPrompt, injectedContexts);
        thread.appendChild(createUserTurn(text, now));
        thread.appendChild(turn.element);
        chat.busy = true;
        chat.turn = turn;
        syncTrajectoryConversation(conversation);
        setView('chat', conversation.title || '新会话');
        updateWorkspaceContext();
        renderComposerStats();
        saveHistoryState();
        renderSessionList();
        syncSendState();
        scrollToBottom();
        requestAnimationFrame(scrollToBottom);
        if (stayInTrajectory) {
          trajectoryApi.showAll();
          renderTrajectoryView(conversation);
          scrollToBottom();
        }
        var currentRequestMessages = [{ role: 'user', content: text }];
        if (modelSwitchNotice) currentRequestMessages.push({ role: 'user', content: modelSwitchNotice.text });
        var requestMessages = [{ role: 'system', content: systemPrompt }].concat(priorRequestMessages, currentRequestMessages);
        startResponse(requestMessages, turn, conversation, requestConfig);
      });

      var themeToggle = document.getElementById('themeToggle');
      function applyThemePreference(dark) {
        var root = document.documentElement;
        root.setAttribute('data-theme', dark ? 'dark' : 'light');
        if (dark) document.body.setAttribute('data-ds-dark-theme', ''); else document.body.removeAttribute('data-ds-dark-theme');
        themeToggle.setAttribute('aria-label', dark ? '切换到浅色主题' : '切换到深色主题');
        themeToggle.title = dark ? '切换到浅色主题' : '切换到深色主题';
      }
      applyThemePreference(aiPreferences.theme === 'dark');
      themeToggle.addEventListener('click', function () {
        var dark = document.documentElement.getAttribute('data-theme') !== 'dark';
        applyThemePreference(dark);
        aiPreferences.theme = dark ? 'dark' : 'light';
        saveAiPreferences();
      });

      var sideToggles = Array.prototype.slice.call(document.querySelectorAll('[data-sidebar-toggle]'));
      var backdrop = document.getElementById('sidebarBackdrop');
      smallScreen = window.matchMedia('(max-width: 860px)');
      function syncSidebarLabels() {
        var collapsed = document.body.classList.contains('sidebar-collapsed');
        sideToggles.forEach(function (btn) {
          var label = smallScreen.matches ? '收起侧边栏' : (collapsed ? '展开侧边栏' : '收起侧边栏');
          btn.title = label; btn.setAttribute('aria-label', label);
        });
      }
      if (!smallScreen.matches && aiPreferences.sidebarCollapsed) document.body.classList.add('sidebar-collapsed');
      syncSidebarLabels();
      sideToggles.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (smallScreen.matches) {
            document.body.classList.toggle('sidebar-open');
          } else {
            aiPreferences.sidebarCollapsed = document.body.classList.toggle('sidebar-collapsed');
            saveAiPreferences();
            syncSidebarLabels();
          }
        });
      });
      backdrop.addEventListener('click', closeMobileSidebar);
      smallScreen.addEventListener('change', function () {
        document.body.classList.remove('sidebar-open');
        document.body.classList.toggle('sidebar-collapsed', !smallScreen.matches && aiPreferences.sidebarCollapsed);
        syncSidebarLabels();
      });
      initSidebarWidthControls();
      initConversationWidthControls();
      initAiFontSizeControl();
      initBackToBottomControl();
      initStickyDisclosureHeaders();

      async function restoreHistoryFromStorage() {
        var loaded = await loadHistoryStateForBoot();
        var storedHistory = loaded.state;
        env.setWorkspaces(storedHistory.workspaces);
        env.setConversations(storedHistory.conversations);
        env.setActiveWorkspaceId(storedHistory.activeWorkspaceId);
        chat.activeId = storedHistory.activeConversationId;
        env.setViewOptions(storedHistory.view || env.getViewOptions());

        if (loaded.migrateToIndexedDB) {
          var migrated = false;
          try {
            await writeHistoryDatabaseRecord(historyStoreUi.getDatabase(), buildHistoryStorageRecord());
            migrated = true;
          } catch (error) {
            migrated = false;
          }
          if (migrated) {
            // IndexedDB 已是主存储；迁移成功后清掉 localStorage 里的历史源，避免长期占用配额和读到旧副本。
            removeAllLocalHistoryRecords();
          } else {
            // 业务库打开成功但首次写入失败：立即退回 localStorage，当前完整状态不丢。
            var fallbackSaved = fallbackHistoryStorageToLocalStorage();
            if (fallbackSaved && storedHistory.migrationKey) removeLegacyLocalHistoryRecords();
          }
        } else if (historyStoreUi.getBackend() === 'localstorage' && storedHistory.migrationKey) {
          if (saveHistoryState()) removeLegacyLocalHistoryRecords();
        }

        renderViewOptionsMenu();
        renderSessionList();
        updateWorkspaceContext();
        var restoredConversation = getActiveConversation();
        if (restoredConversation) renderConversation(restoredConversation);
        else showWelcome();
        resizeInput();
        updateModelPickerTrigger();
        syncSendState();
        scheduleMessageClockRefresh();
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) refreshMessageClocks();
        });
      }
      restoreHistoryFromStorage();

    }
    return { init: init, closeMobileSidebar: closeMobileSidebar, getSmallScreen: function () { return smallScreen; } };
  }
  window.ZBAIBootstrap = { create: create };
})();
