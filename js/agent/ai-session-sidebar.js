/* AI 会话/工作区侧栏与列表操作：列表、搜索、分组/归档、重命名、置顶、分叉、复制/导出及工作区管理菜单。
   共享的可变状态通过 env getters/setters 读写。 */
(function () {
  'use strict';
  function create(env) {
    var AI_SESSION_LOG_TIPS = env.AI_SESSION_LOG_TIPS;
    var AI_TRAJECTORY_TURN_BATCH = env.AI_TRAJECTORY_TURN_BATCH;
    var AI_VERSION = env.AI_VERSION;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var HISTORY_VERSION = env.HISTORY_VERSION;
    var TRAJECTORY_INSPECTOR_TABS = env.TRAJECTORY_INSPECTOR_TABS;
    var TRAJECTORY_JSON_CHILD_BATCH = env.TRAJECTORY_JSON_CHILD_BATCH;
    var UNCATEGORIZED_WORKSPACE_ID = env.UNCATEGORIZED_WORKSPACE_ID;
    var aiPreferences = env.aiPreferences;
    var appShell = env.appShell;
    var appendConversationEvent = env.appendConversationEvent;
    var appendEmptySessions = env.appendEmptySessions;
    var appendSessionButton = env.appendSessionButton;
    var appendTrajectoryFact = env.appendTrajectoryFact;
    var appendTrajectoryHighlighted = env.appendTrajectoryHighlighted;
    var appendTrajectoryJsonTree = env.appendTrajectoryJsonTree;
    var appendTrajectoryLoadMore = env.appendTrajectoryLoadMore;
    var appendTurnErrorBox = env.appendTurnErrorBox;
    var assistantMarkdown = env.assistantMarkdown;
    var blockWhileBusy = env.blockWhileBusy;
    var buildSessionArchive = env.buildSessionArchive;
    var buildTrajectoryTurns = env.buildTrajectoryTurns;
    var chat = env.chat;
    var closeMobileSidebar = env.closeMobileSidebar;
    var closeModelPicker = env.closeModelPicker;
    var closeTrajectoryInspector = env.closeTrajectoryInspector;
    var closeUsagePopover = env.closeUsagePopover;
    var conversationMatchesSearch = env.conversationMatchesSearch;
    var conversationMoreBtn = env.conversationMoreBtn;
    var conversationMoreMenu = env.conversationMoreMenu;
    var conversationScroll = env.conversationScroll;
    var createAssistantHistoryData = env.createAssistantHistoryData;
    var deriveMessagesFromEvents = env.deriveMessagesFromEvents;
    var disconnectThreadLoadEarlierObserver = env.disconnectThreadLoadEarlierObserver;
    var disconnectTrajectoryLoadObserver = env.disconnectTrajectoryLoadObserver;
    var enhanceLazyMedia = env.enhanceLazyMedia;
    var errorFailureRecord = env.errorFailureRecord;
    var findTrajectoryRowButton = env.findTrajectoryRowButton;
    var finishTurn = env.finishTurn;
    var formatCompactDuration = env.formatCompactDuration;
    var formatCompactTokens = env.formatCompactTokens;
    var formatConversationMarkdown = env.formatConversationMarkdown;
    var formatExactTokens = env.formatExactTokens;
    var formatSessionJsonl = env.formatSessionJsonl;
    var formatTokensPerSecond = env.formatTokensPerSecond;
    var formatTrajectoryClock = env.formatTrajectoryClock;
    var formatTrajectoryDateTime = env.formatTrajectoryDateTime;
    var formatTrajectoryDuration = env.formatTrajectoryDuration;
    var getActiveConversation = env.getActiveConversation;
    var getAiEffort = env.getAiEffort;
    var getAiModel = env.getAiModel;
    var getConversation = env.getConversation;
    var getWorkspace = env.getWorkspace;
    var getWorkspaceChildren = env.getWorkspaceChildren;
    var historyAssistantParts = env.historyAssistantParts;
    var historyBlockText = env.historyBlockText;
    var historyRequestConfig = env.historyRequestConfig;
    var historySystemText = env.historySystemText;
    var historyTiming = env.historyTiming;
    var historyUserText = env.historyUserText;
    var input = env.input;
    var isHistoryObject = env.isHistoryObject;
    var isImeComposing = env.isImeComposing;
    var isNearBottom = env.isNearBottom;
    var main = env.main;
    var matchesArchivedFilter = env.matchesArchivedFilter;
    var newId = env.newId;
    var normalizeLlmFailure = env.normalizeLlmFailure;
    var normalizeTurnError = env.normalizeTurnError;
    var observeTrajectoryLoadMore = env.observeTrajectoryLoadMore;
    var orderedConversations = env.orderedConversations;
    var recordFailedTurn = env.recordFailedTurn;
    var recordStoppedTurn = env.recordStoppedTurn;
    var refreshStickyDisclosures = env.refreshStickyDisclosures;
    var renderComposerStats = env.renderComposerStats;
    var renderConversation = env.renderConversation;
    var renderTrajectoryInspector = env.renderTrajectoryInspector;
    var renderTrajectoryView = env.renderTrajectoryView;
    var replayStateFromStreamMeta = env.replayStateFromStreamMeta;
    var resetLazyContentObserver = env.resetLazyContentObserver;
    var saveAiPreferences = env.saveAiPreferences;
    var saveHistoryState = env.saveHistoryState;
    var scrollToBottom = env.scrollToBottom;
    var sessionActionsMenu = env.sessionActionsMenu;
    var sessionExport = env.sessionExport;
    var sessionList = env.sessionList;
    var sessionSearchBtn = env.sessionSearchBtn;
    var sessionSearchInput = env.sessionSearchInput;
    var sessionTabs = env.sessionTabs;
    var setTrajectoryInspectorTab = env.setTrajectoryInspectorTab;
    var setTrajectoryTurnCollapsed = env.setTrajectoryTurnCollapsed;
    var setView = env.setView;
    var showToast = env.showToast;
    var showTurnError = env.showTurnError;
    var stopActiveSpeech = env.stopActiveSpeech;
    var stoppedGenerationError = env.stoppedGenerationError;
    var subtreeHasMatches = env.subtreeHasMatches;
    var syncAiFontSize = env.syncAiFontSize;
    var syncSendState = env.syncSendState;
    var syncTrajectoryConversation = env.syncTrajectoryConversation;
    var thread = env.thread;
    var title = env.title;
    var toggleTrajectoryRow = env.toggleTrajectoryRow;
    var trajectoryActualSpan = env.trajectoryActualSpan;
    var trajectoryApi = env.trajectoryApi;
    var trajectoryPreview = env.trajectoryPreview;
    var trajectoryRawRecord = env.trajectoryRawRecord;
    var trajectoryRowMatches = env.trajectoryRowMatches;
    var trajectoryUsageMeta = env.trajectoryUsageMeta;
    var trajectoryView = env.trajectoryView;
    var turnLifecycle = env.turnLifecycle;
    var updateBackToBottomButton = env.updateBackToBottomButton;
    var updateTrajectoryCollapseButton = env.updateTrajectoryCollapseButton;
    var updateWorkspaceContext = env.updateWorkspaceContext;
    var usageTotalTokens = env.usageTotalTokens;
    var viewOptions = env.viewOptions;
    var viewOptionsBtn = env.viewOptionsBtn;
    var viewOptionsMenu = env.viewOptionsMenu;
    var waitForTurnDelay = env.waitForTurnDelay;
    var workspaceActionsMenu = env.workspaceActionsMenu;
    var workspaceHead = env.workspaceHead;
    var workspacePickerBtn = env.workspacePickerBtn;
    var workspacePickerMenu = env.workspacePickerMenu;
    var workspaceSearch = env.workspaceSearch;
    var workspaceSectionLabel = env.workspaceSectionLabel;
    var workspaceTreeIndent = env.workspaceTreeIndent;
    var writeClipboardText = env.writeClipboardText;

    function closeWorkspaceActionsMenu(restoreFocus) {
      var trigger = env.getWorkspaceActionsTrigger();
      if (workspaceActionsMenu) workspaceActionsMenu.hidden = true;
      env.setWorkspaceActionsTargetId(null);
      env.setWorkspaceActionsTrigger(null);
      if (!trigger) return;
      trigger.setAttribute('aria-expanded', 'false');
      var group = trigger.closest('.workspace-group');
      if (group) group.classList.remove('menu-open');
      if (restoreFocus && trigger.isConnected) trigger.focus();
    }

    function positionWorkspaceActionsMenu() {
      if (!workspaceActionsMenu || !env.getWorkspaceActionsTrigger()) return;
      var triggerRect = env.getWorkspaceActionsTrigger().getBoundingClientRect();
      var menuRect = workspaceActionsMenu.getBoundingClientRect();
      var gutter = 8;
      var maxLeft = Math.max(gutter, window.innerWidth - menuRect.width - gutter);
      var left = Math.min(maxLeft, Math.max(gutter, triggerRect.right - menuRect.width));
      var top = triggerRect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - gutter) top = triggerRect.top - menuRect.height - 4;
      if (top < gutter) top = gutter;
      workspaceActionsMenu.style.left = Math.round(left) + 'px';
      workspaceActionsMenu.style.top = Math.round(top) + 'px';
    }

    function getWorkspaceActionMenuItems() {
      if (!workspaceActionsMenu) return [];
      return Array.prototype.slice.call(workspaceActionsMenu.querySelectorAll('[role="menuitem"]:not(:disabled)'));
    }

    function openWorkspaceActionsMenu(workspaceId, trigger, focusFirst) {
      if (!workspaceActionsMenu || !trigger) return;
      var workspace = getWorkspace(workspaceId);
      if (!workspace || workspaceId === UNCATEGORIZED_WORKSPACE_ID) return;
      closeViewOptions();
      closeSessionActionsMenu(false);
      env.setWorkspaceActionsTargetId(workspaceId);
      env.setWorkspaceActionsTrigger(trigger);
      trigger.setAttribute('aria-expanded', 'true');
      var group = trigger.closest('.workspace-group');
      if (group) group.classList.add('menu-open');
      workspaceActionsMenu.setAttribute('aria-label', '工作区“' + workspace.name + '”的操作');
      var hasUnarchived = env.getConversations().some(function (conversation) {
        return conversation.workspaceId === workspaceId && !conversation.archived;
      });
      var archiveAllButton = workspaceActionsMenu.querySelector('[data-workspace-action="archive-all"]');
      if (archiveAllButton) {
        archiveAllButton.disabled = !hasUnarchived;
        archiveAllButton.title = hasUnarchived ? '' : '没有可归档的会话';
      }
      workspaceActionsMenu.hidden = false;
      positionWorkspaceActionsMenu();
      if (focusFirst) {
        var items = getWorkspaceActionMenuItems();
        if (items.length) items[0].focus();
      }
    }

    function toggleWorkspaceActionsMenu(workspaceId, trigger) {
      if (!workspaceActionsMenu || !trigger) return;
      if (env.getWorkspaceActionsTargetId() === workspaceId && env.getWorkspaceActionsTrigger() === trigger && !workspaceActionsMenu.hidden) {
        closeWorkspaceActionsMenu(true);
        return;
      }
      closeWorkspaceActionsMenu(false);
      openWorkspaceActionsMenu(workspaceId, trigger, false);
    }

    function getWorkspacePickerMenuItems() {
      if (!workspacePickerMenu) return [];
      return Array.prototype.slice.call(workspacePickerMenu.querySelectorAll('[role="menuitemradio"]:not(:disabled)'));
    }

    function positionWorkspacePickerMenu() {
      if (!workspacePickerMenu || !workspacePickerBtn) return;
      var triggerRect = workspacePickerBtn.getBoundingClientRect();
      var menuRect = workspacePickerMenu.getBoundingClientRect();
      var gutter = 8;
      var left = Math.max(gutter, Math.min(triggerRect.left, window.innerWidth - menuRect.width - gutter));
      var top = triggerRect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - gutter) top = Math.max(gutter, triggerRect.top - menuRect.height - 4);
      workspacePickerMenu.style.left = Math.round(left) + 'px';
      workspacePickerMenu.style.top = Math.round(top) + 'px';
    }

    function workspacePickerDepth(workspace) {
      var depth = 0;
      var seen = Object.create(null);
      var parentId = workspace.parentId;
      while (parentId && !seen[parentId]) {
        seen[parentId] = true;
        var parent = getWorkspace(parentId);
        if (!parent) break;
        depth += 1;
        parentId = parent.parentId;
      }
      return depth;
    }

    function renderWorkspacePickerMenu() {
      if (!workspacePickerMenu) return;
      workspacePickerMenu.textContent = '';
      env.getWorkspaces().forEach(function (workspace) {
        var option = document.createElement('button');
        option.type = 'button';
        option.className = 'workspace-picker-option';
        option.setAttribute('role', 'menuitemradio');
        option.setAttribute('aria-checked', workspace.id === env.getActiveWorkspaceId() ? 'true' : 'false');
        option.setAttribute('data-workspace-pick', workspace.id);
        var pickerDepth = workspacePickerDepth(workspace);
        option.setAttribute('data-workspace-depth', String(pickerDepth));
        // Every level keeps its own indent: 12px for the first four, then a compact 6px step.
        // This preserves 17 distinct hierarchy levels instead of flattening deep names.
        option.style.paddingLeft = workspaceTreeIndent(pickerDepth, 6) + 'px';
        option.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-folder"/></svg><span class="workspace-picker-name"></span><svg class="icon workspace-picker-check" aria-hidden="true"><use href="#i-check"/></svg>';
        option.querySelector('.workspace-picker-name').textContent = workspace.name;
        option.title = workspace.name;
        option.addEventListener('click', function () {
          var workspaceId = workspace.id;
          closeWorkspacePicker(false);
          startSessionInWorkspace(workspaceId);
          showToast('已选择工作区「' + workspace.name + '」');
        });
        workspacePickerMenu.appendChild(option);
      });
    }

    function closeWorkspacePicker(restoreFocus) {
      if (!workspacePickerMenu) return;
      workspacePickerMenu.hidden = true;
      if (workspacePickerBtn) {
        workspacePickerBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus && workspacePickerBtn.isConnected) workspacePickerBtn.focus();
      }
    }

    function openWorkspacePicker(focusFirst) {
      if (!workspacePickerMenu || !workspacePickerBtn) return;
      closeViewOptions();
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      closeUsagePopover(false);
      closeModelPicker(false);
      renderWorkspacePickerMenu();
      workspacePickerMenu.hidden = false;
      workspacePickerBtn.setAttribute('aria-expanded', 'true');
      positionWorkspacePickerMenu();
      if (focusFirst) {
        var items = getWorkspacePickerMenuItems();
        var checked = workspacePickerMenu.querySelector('[role="menuitemradio"][aria-checked="true"]');
        var target = checked || items[0];
        if (target) target.focus();
      }
    }

    if (workspacePickerBtn) {
      workspacePickerBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        if (workspacePickerMenu && !workspacePickerMenu.hidden) closeWorkspacePicker(true);
        else openWorkspacePicker(false);
      });
      workspacePickerBtn.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        if (!workspacePickerMenu || workspacePickerMenu.hidden) {
          event.preventDefault();
          event.stopPropagation();
          openWorkspacePicker(true);
        }
      });
    }
    document.addEventListener('click', function (event) {
      if (!workspacePickerMenu || workspacePickerMenu.hidden) return;
      if (workspacePickerMenu.contains(event.target)) return;
      if (workspacePickerBtn && workspacePickerBtn.contains(event.target)) return;
      closeWorkspacePicker(false);
    });
    document.addEventListener('keydown', function (event) {
      if (isImeComposing(event)) return;
      if (!workspacePickerMenu || workspacePickerMenu.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeWorkspacePicker(true);
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
      var items = getWorkspacePickerMenuItems();
      if (!items.length) return;
      var index = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') index = index < 0 ? 0 : (index + 1) % items.length;
      else if (event.key === 'ArrowUp') index = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
      else if (event.key === 'Home') index = 0;
      else index = items.length - 1;
      event.preventDefault();
      items[index].focus();
    });
    var trajectoryApi = window.ZBAITrajectory.create({
      AI_TRAJECTORY_TURN_BATCH: AI_TRAJECTORY_TURN_BATCH,
      TRAJECTORY_JSON_CHILD_BATCH: TRAJECTORY_JSON_CHILD_BATCH,
      DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
      DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
      aiPreferences: aiPreferences,
      appShell: appShell,
      assistantMarkdown: assistantMarkdown,
      conversationScroll: conversationScroll,
      enhanceLazyMedia: enhanceLazyMedia,
      formatCompactDuration: formatCompactDuration,
      formatCompactTokens: formatCompactTokens,
      formatExactTokens: formatExactTokens,
      formatTokensPerSecond: formatTokensPerSecond,
      getActiveConversation: getActiveConversation,
      getAiEffort: getAiEffort,
      getAiModel: getAiModel,
      historyAssistantParts: historyAssistantParts,
      historyBlockText: historyBlockText,
      historyRequestConfig: historyRequestConfig,
      historySystemText: historySystemText,
      historyTiming: historyTiming,
      historyUserText: historyUserText,
      isHistoryObject: isHistoryObject,
      isImeComposing: isImeComposing,
      refreshStickyDisclosures: refreshStickyDisclosures,
      saveAiPreferences: saveAiPreferences,
      trajectoryView: trajectoryView,
      updateBackToBottomButton: updateBackToBottomButton,
      usageTotalTokens: usageTotalTokens,
      isTrajectoryActive: function () { return env.getActiveSessionView() === 'trajectory'; }
    });
    var formatTrajectoryClock = trajectoryApi.formatTrajectoryClock;
    var trajectoryPreview = trajectoryApi.trajectoryPreview;
    var trajectoryUsageMeta = trajectoryApi.trajectoryUsageMeta;
    var buildTrajectoryTurns = trajectoryApi.buildTrajectoryTurns;
    var trajectoryRowMatches = trajectoryApi.trajectoryRowMatches;
    var updateTrajectoryCollapseButton = trajectoryApi.updateTrajectoryCollapseButton;
    var setTrajectoryTurnCollapsed = trajectoryApi.setTrajectoryTurnCollapsed;
    var formatTrajectoryDateTime = trajectoryApi.formatTrajectoryDateTime;
    var formatTrajectoryDuration = trajectoryApi.formatTrajectoryDuration;
    var findTrajectoryRowButton = trajectoryApi.findTrajectoryRowButton;
    var toggleTrajectoryRow = trajectoryApi.toggleTrajectoryRow;
    var setTrajectoryInspectorTab = trajectoryApi.setTrajectoryInspectorTab;
    var closeTrajectoryInspector = trajectoryApi.closeTrajectoryInspector;
    var appendTrajectoryHighlighted = trajectoryApi.appendTrajectoryHighlighted;
    var trajectoryRawRecord = trajectoryApi.trajectoryRawRecord;
    var appendTrajectoryJsonTree = trajectoryApi.appendTrajectoryJsonTree;
    var appendTrajectoryFact = trajectoryApi.appendTrajectoryFact;
    var renderTrajectoryInspector = trajectoryApi.renderTrajectoryInspector;
    var trajectoryActualSpan = trajectoryApi.trajectoryActualSpan;
    var disconnectTrajectoryLoadObserver = trajectoryApi.disconnectTrajectoryLoadObserver;
    var observeTrajectoryLoadMore = trajectoryApi.observeTrajectoryLoadMore;
    var appendTrajectoryLoadMore = trajectoryApi.appendTrajectoryLoadMore;
    var renderTrajectoryView = trajectoryApi.renderTrajectoryView;
    var TRAJECTORY_INSPECTOR_TABS = trajectoryApi.TRAJECTORY_INSPECTOR_TABS;
    var syncTrajectoryConversation = trajectoryApi.syncTrajectoryConversation;

    function syncSessionTabsState() {
      var hasConversation = !!getActiveConversation();
      sessionTabs.forEach(function (tab) {
        var view = tab.getAttribute('data-view-tab');
        var selected = view === env.getActiveSessionView() && hasConversation;
        tab.classList.toggle('active', selected);
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.tabIndex = selected ? 0 : -1;
        tab.disabled = view === 'trajectory' && !hasConversation;
      });
    }

    function applyConversationView() {
      var conversation = getActiveConversation();
      if (!conversation) env.setActiveSessionView('chat');
      var trajectory = !!conversation && env.getActiveSessionView() === 'trajectory';
      main.setAttribute('data-conversation-view', trajectory ? 'trajectory' : 'chat');
      if (!trajectory) {
        document.body.classList.remove('trajectory-inspector-open');
        var oldInspectorShield = document.querySelector('.trajectory-inspector-shield');
        if (oldInspectorShield) oldInspectorShield.remove();
      }
      if (trajectoryView) trajectoryView.hidden = !trajectory;
      syncSessionTabsState();
      if (trajectory) {
        renderTrajectoryView(conversation);
        // 轨迹只渲染尾部批次，进入/恢复轨迹后必须以底部为初始锚点；
        // 更早的轮次通过在顶部加载行向上分页，不再默认展示最早一轮。
        scrollToBottom();
        window.requestAnimationFrame(scrollToBottom);
      }
      updateBackToBottomButton();
    }

    function setConversationView(view) {
      if (view !== 'chat' && view !== 'trajectory') return;
      if (view === 'trajectory' && !getActiveConversation()) return;
      if (view === env.getActiveSessionView()) {
        if (view === 'trajectory') renderTrajectoryView(getActiveConversation());
        return;
      }
      var previous = env.getActiveSessionView();
      if (previous === 'chat' && conversationScroll) var previousScroll = conversationScroll.scrollTop;
      env.setActiveSessionView(view);
      closeViewOptions();
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      closeWorkspacePicker(false);
      closeConversationMoreMenu(false);
      applyConversationView();
      if (conversationScroll) {
        if (view === 'trajectory') {
          updateBackToBottomButton();
        } else {
          (function (position) {
            requestAnimationFrame(function () {
              conversationScroll.scrollTop = position;
              updateBackToBottomButton();
            });
          })(previousScroll || 0);
        }
      }
    }

    sessionTabs.forEach(function (tab) {
      tab.addEventListener('click', function () { setConversationView(tab.getAttribute('data-view-tab')); });
    });

    function closeSessionActionsMenu(restoreFocus) {
      var trigger = env.getSessionActionsTrigger();
      if (sessionActionsMenu) sessionActionsMenu.hidden = true;
      env.setSessionActionsTargetId(null);
      env.setSessionActionsTrigger(null);
      if (!trigger) return;
      trigger.setAttribute('aria-expanded', 'false');
      var row = trigger.closest('.session-row');
      if (row) row.classList.remove('menu-open');
      if (restoreFocus && trigger.isConnected) trigger.focus();
    }

    function positionSessionActionsMenu() {
      if (!sessionActionsMenu || !env.getSessionActionsTrigger()) return;
      var triggerRect = env.getSessionActionsTrigger().getBoundingClientRect();
      var menuRect = sessionActionsMenu.getBoundingClientRect();
      var gutter = 8;
      var maxLeft = Math.max(gutter, window.innerWidth - menuRect.width - gutter);
      var left = Math.min(maxLeft, Math.max(gutter, triggerRect.right - menuRect.width));
      var top = triggerRect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - gutter) top = triggerRect.top - menuRect.height - 4;
      if (top < gutter) top = gutter;
      sessionActionsMenu.style.left = Math.round(left) + 'px';
      sessionActionsMenu.style.top = Math.round(top) + 'px';
    }

    function getSessionActionMenuItems() {
      if (!sessionActionsMenu) return [];
      return Array.prototype.slice.call(sessionActionsMenu.querySelectorAll('[role="menuitem"]:not(:disabled):not([hidden])'));
    }

    function renderSessionActionsMenu(conversation) {
      if (!sessionActionsMenu || !conversation) return;
      sessionActionsMenu.setAttribute('aria-label', '会话“' + conversation.title + '”的操作');
      var pinButton = sessionActionsMenu.querySelector('[data-session-action="pin"]');
      var readButton = sessionActionsMenu.querySelector('[data-session-action="read"]');
      var archiveButton = sessionActionsMenu.querySelector('[data-session-action="archive"]');
      if (pinButton) {
        pinButton.hidden = !!conversation.archived;
        pinButton.querySelector('span').textContent = conversation.pinned ? '取消置顶' : '置顶会话';
      }
      if (readButton) {
        readButton.hidden = !!conversation.archived;
        readButton.querySelector('span').textContent = conversation.unread ? '标为已读' : '标为未读';
        readButton.querySelector('use').setAttribute('href', conversation.unread ? '#i-mail-open' : '#i-mail');
      }
      if (archiveButton) {
        archiveButton.querySelector('span').textContent = conversation.archived ? '取消归档' : '归档会话';
        archiveButton.querySelector('use').setAttribute('href', conversation.archived ? '#i-unarchive' : '#i-archive');
      }
    }

    function openSessionActionsMenu(conversationId, trigger, focusFirst) {
      if (!sessionActionsMenu || !trigger) return;
      var conversation = getConversation(conversationId);
      if (!conversation) return;
      closeViewOptions();
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      env.setSessionActionsTargetId(conversationId);
      env.setSessionActionsTrigger(trigger);
      trigger.setAttribute('aria-expanded', 'true');
      var row = trigger.closest('.session-row');
      if (row) row.classList.add('menu-open');
      renderSessionActionsMenu(conversation);
      sessionActionsMenu.hidden = false;
      positionSessionActionsMenu();
      if (focusFirst) {
        var items = getSessionActionMenuItems();
        if (items.length) items[0].focus();
      }
    }

    function toggleSessionActionsMenu(conversationId, trigger) {
      if (!sessionActionsMenu || !trigger) return;
      if (env.getSessionActionsTargetId() === conversationId && env.getSessionActionsTrigger() === trigger && !sessionActionsMenu.hidden) {
        closeSessionActionsMenu(true);
        return;
      }
      closeSessionActionsMenu(false);
      openSessionActionsMenu(conversationId, trigger, false);
    }

    function closeConversationMoreMenu(restoreFocus) {
      var wasOpen = !!(conversationMoreMenu && !conversationMoreMenu.hidden);
      if (conversationMoreMenu) conversationMoreMenu.hidden = true;
      if (conversationMoreBtn) {
        conversationMoreBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus && wasOpen && conversationMoreBtn.isConnected) conversationMoreBtn.focus();
      }
    }

    function positionConversationMoreMenu() {
      if (!conversationMoreMenu || !conversationMoreBtn) return;
      var triggerRect = conversationMoreBtn.getBoundingClientRect();
      var menuRect = conversationMoreMenu.getBoundingClientRect();
      var gutter = 8;
      var maxLeft = Math.max(gutter, window.innerWidth - menuRect.width - gutter);
      var left = Math.min(maxLeft, Math.max(gutter, triggerRect.right - menuRect.width));
      var top = triggerRect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - gutter) top = Math.max(gutter, triggerRect.top - menuRect.height - 4);
      conversationMoreMenu.style.left = Math.round(left) + 'px';
      conversationMoreMenu.style.top = Math.round(top) + 'px';
    }

    function getConversationMoreMenuItems() {
      if (!conversationMoreMenu) return [];
      return Array.prototype.slice.call(conversationMoreMenu.querySelectorAll('[role="menuitem"]:not(:disabled):not([hidden])'));
    }

    function openConversationMoreMenu(focusFirst) {
      if (!conversationMoreMenu || !conversationMoreBtn) return;
      if (!chat.activeId || !getConversation(chat.activeId)) return;
      closeViewOptions();
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      closeWorkspacePicker(false);
      closeModelPicker(false);
      closeUsagePopover(false);
      syncAiFontSize();
      conversationMoreMenu.hidden = false;
      conversationMoreBtn.setAttribute('aria-expanded', 'true');
      positionConversationMoreMenu();
      if (focusFirst) {
        var items = getConversationMoreMenuItems();
        if (items.length) items[0].focus();
      }
    }

    function toggleConversationMoreMenu() {
      if (!conversationMoreMenu || !conversationMoreBtn) return;
      if (!conversationMoreMenu.hidden) {
        closeConversationMoreMenu(true);
        return;
      }
      openConversationMoreMenu(false);
    }

    if (conversationMoreBtn) conversationMoreBtn.addEventListener('click', function () { toggleConversationMoreMenu(); });
    if (conversationMoreMenu) conversationMoreMenu.addEventListener('click', function (event) {
      var target = event.target.closest('[data-conversation-more-action]');
      if (!target || target.disabled) return;
      var conversationId = chat.activeId;
      var action = target.getAttribute('data-conversation-more-action');
      closeConversationMoreMenu(true);
      if (!conversationId) return;
      if (action === 'markdown') copyConversationMarkdown(conversationId);
      else if (action === 'copy-id') copyConversationId(conversationId);
      else if (action === 'export') exportConversationLog(conversationId);
      else if (action === 'delete') deleteConversation(conversationId);
    });
    document.addEventListener('click', function (event) {
      if (!conversationMoreMenu || conversationMoreMenu.hidden) return;
      if (conversationMoreMenu.contains(event.target)) return;
      if (conversationMoreBtn && conversationMoreBtn.contains(event.target)) return;
      closeConversationMoreMenu(false);
    });
    document.addEventListener('focusin', function (event) {
      if (!conversationMoreMenu || conversationMoreMenu.hidden) return;
      if (conversationMoreMenu.contains(event.target) || event.target === conversationMoreBtn) return;
      closeConversationMoreMenu(false);
    });
    document.addEventListener('keydown', function (event) {
      if (isImeComposing(event)) return;
      if (!conversationMoreMenu || conversationMoreMenu.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeConversationMoreMenu(true);
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
      var items = getConversationMoreMenuItems();
      if (!items.length) return;
      var index = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') index = index < 0 ? 0 : (index + 1) % items.length;
      else if (event.key === 'ArrowUp') index = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
      else if (event.key === 'Home') index = 0;
      else index = items.length - 1;
      event.preventDefault();
      items[index].focus();
    });
    function appendWorkspaceHeading(workspace, depth, expanded, topGap) {
      var group = document.createElement('div');
      group.className = 'workspace-group' + (topGap ? ' sub' : '');
      var heading = document.createElement('button');
      heading.type = 'button';
      heading.className = 'workspace-title' + (workspace.id === env.getActiveWorkspaceId() ? ' active' : '');
      heading.title = workspace.name;
      heading.setAttribute('aria-pressed', workspace.id === env.getActiveWorkspaceId() ? 'true' : 'false');
      heading.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      heading.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg><span></span>';
      heading.querySelector('span').textContent = workspace.name;
      if (depth > 0) heading.style.paddingLeft = workspaceTreeIndent(depth, 5) + 'px';
      heading.addEventListener('click', function () { toggleWorkspace(workspace.id); });
      group.appendChild(heading);
      if (workspace.id !== UNCATEGORIZED_WORKSPACE_ID) {
        var actions = document.createElement('div');
        actions.className = 'workspace-row-actions';
        var moreButton = document.createElement('button');
        moreButton.type = 'button';
        moreButton.className = 'icon-btn workspace-menu-btn';
        moreButton.setAttribute('aria-label', '工作区“' + workspace.name + '”的操作');
        moreButton.title = '工作区操作';
        moreButton.setAttribute('aria-haspopup', 'menu');
        moreButton.setAttribute('aria-expanded', 'false');
        moreButton.setAttribute('aria-controls', 'workspaceActionsMenu');
        moreButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-more"/></svg>';
        moreButton.addEventListener('click', function (event) {
          event.stopPropagation();
          moreButton.focus({ preventScroll: true });
          toggleWorkspaceActionsMenu(workspace.id, moreButton);
        });
        moreButton.addEventListener('keydown', function (event) {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          event.stopPropagation();
          moreButton.focus({ preventScroll: true });
          openWorkspaceActionsMenu(workspace.id, moreButton, true);
        });
        actions.appendChild(moreButton);
        var newSessionButton = document.createElement('button');
        newSessionButton.type = 'button';
        newSessionButton.className = 'icon-btn workspace-new-session';
        newSessionButton.setAttribute('aria-label', '在“' + workspace.name + '”中新建会话');
        newSessionButton.title = '新建会话';
        newSessionButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg>';
        newSessionButton.addEventListener('click', function (event) {
          event.stopPropagation();
          startSessionInWorkspace(workspace.id);
        });
        actions.appendChild(newSessionButton);
        group.appendChild(actions);
      }
      sessionList.appendChild(group);
    }

    function renderSessionList() {
      if (!sessionList) return;
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      sessionList.textContent = '';
      var terms = env.getSearchOpen() ? env.getSearchQuery().trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
      var archivedFilter = viewOptions.archivedFilter;
      var visibleConversations = env.getConversations().filter(function (conversation) {
        return matchesArchivedFilter(conversation, archivedFilter);
      });
      var matched = visibleConversations.filter(function (conversation) {
        return conversationMatchesSearch(conversation, terms);
      });
      if (workspaceSectionLabel) workspaceSectionLabel.textContent = viewOptions.groupBy === 'flat' ? '会话' : '工作区';
      if (viewOptions.groupBy === 'flat') {
        var flatItems = orderedConversations(matched);
        if (!flatItems.length) {
          if (terms.length) appendEmptySessions('无匹配结果');
          else if (archivedFilter === 'only') appendEmptySessions('暂无已归档会话', true);
          else appendEmptySessions('暂无会话');
          return;
        }
        flatItems.forEach(function (conversation) { appendSessionButton(conversation, 0); });
        return;
      }
      if (terms.length && !matched.length) {
        appendEmptySessions('无匹配结果');
        return;
      }
      if (archivedFilter === 'only' && !matched.length) {
        appendEmptySessions('暂无已归档会话', true);
        return;
      }
      if (viewOptions.groupBy === 'workspace-tree') {
        var renderBranch = function (workspace, depth, index) {
          var items = matched.filter(function (conversation) {
            return conversation.workspaceId === workspace.id;
          });
          var children = getWorkspaceChildren(workspace.id);
          if ((terms.length || archivedFilter === 'only') && !subtreeHasMatches(workspace.id, matched)) return;
          var expanded = terms.length > 0 || !workspace.collapsed;
          appendWorkspaceHeading(workspace, depth, expanded, depth > 0 || index > 0);
          if (!expanded) return;
          if (items.length) {
            orderedConversations(items).forEach(function (conversation) { appendSessionButton(conversation, depth); });
          } else if (!terms.length && workspace.id === env.getActiveWorkspaceId() &&
            !children.some(function (child) { return subtreeHasMatches(child.id, matched); })) {
            appendEmptySessions('暂无会话');
          }
          children.forEach(function (child, childIndex) { renderBranch(child, depth + 1, childIndex); });
        };
        getWorkspaceChildren(null).forEach(function (workspace, index) { renderBranch(workspace, 0, index); });
        return;
      }
      env.getWorkspaces().forEach(function (workspace, index) {
        var items = matched.filter(function (conversation) {
          return conversation.workspaceId === workspace.id;
        });
        if ((terms.length || archivedFilter === 'only') && !items.length) return;
        var expanded = terms.length > 0 || !workspace.collapsed;
        appendWorkspaceHeading(workspace, 0, expanded, index > 0);
        if (!expanded) return;
        if (!items.length) {
          if (!terms.length && workspace.id === env.getActiveWorkspaceId()) appendEmptySessions('暂无会话');
          return;
        }
        orderedConversations(items).forEach(function (conversation) { appendSessionButton(conversation, 0); });
      });
    }

    function renderViewOptionsMenu() {
      if (!viewOptionsMenu) return;
      viewOptionsMenu.querySelectorAll('[data-view-group]').forEach(function (button) {
        button.setAttribute('aria-checked', button.getAttribute('data-view-group') === viewOptions.groupBy ? 'true' : 'false');
      });
      viewOptionsMenu.querySelectorAll('[data-view-order]').forEach(function (button) {
        button.setAttribute('aria-checked', button.getAttribute('data-view-order') === viewOptions.orderBy ? 'true' : 'false');
      });
      viewOptionsMenu.querySelectorAll('[data-view-archive]').forEach(function (button) {
        button.setAttribute('aria-checked', button.getAttribute('data-view-archive') === viewOptions.archivedFilter ? 'true' : 'false');
      });
    }

    function closeViewOptions() {
      if (viewOptionsMenu) viewOptionsMenu.hidden = true;
      if (viewOptionsBtn) viewOptionsBtn.setAttribute('aria-expanded', 'false');
    }

    function toggleViewOptions() {
      if (!viewOptionsMenu) return;
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      var open = viewOptionsMenu.hidden;
      if (!open) {
        closeViewOptions();
        return;
      }
      renderViewOptionsMenu();
      viewOptionsMenu.hidden = false;
      viewOptionsBtn.setAttribute('aria-expanded', 'true');
    }

    function openSearch() {
      closeViewOptions();
      closeWorkspaceActionsMenu(false);
      closeSessionActionsMenu(false);
      if (!env.getSearchOpen()) {
        env.setSearchOpen(true);
        if (workspaceHead) workspaceHead.hidden = true;
        if (workspaceSearch) workspaceSearch.hidden = false;
        if (sessionSearchBtn) sessionSearchBtn.setAttribute('aria-expanded', 'true');
        renderSessionList();
      }
      if (sessionSearchInput) sessionSearchInput.focus();
    }

    function closeSearch() {
      if (!env.getSearchOpen()) return;
      env.setSearchOpen(false);
      env.setSearchQuery('');
      if (sessionSearchInput) sessionSearchInput.value = '';
      if (workspaceHead) workspaceHead.hidden = false;
      if (workspaceSearch) workspaceSearch.hidden = true;
      if (sessionSearchBtn) sessionSearchBtn.setAttribute('aria-expanded', 'false');
      renderSessionList();
    }

    function applyViewOption(kind, value) {
      if (kind === 'group' && (value === 'workspace' || value === 'workspace-tree' || value === 'flat')) viewOptions.groupBy = value;
      if (kind === 'order' && (value === 'updated' || value === 'manual')) viewOptions.orderBy = value;
      if (kind === 'archive' && (value === 'default' || value === 'show' || value === 'only')) viewOptions.archivedFilter = value;
      saveHistoryState();
      renderViewOptionsMenu();
      renderSessionList();
      closeViewOptions();
    }

    function showWelcome() {
      stopActiveSpeech();
      closeConversationMoreMenu(false);
      resetLazyContentObserver();
      disconnectThreadLoadEarlierObserver();
      if (thread) thread.textContent = '';
      setView('welcome', '新会话');
      updateWorkspaceContext();
      env.setActiveSessionView('chat');
      if (trajectoryView) {
        trajectoryView.hidden = true;
        trajectoryView.textContent = '';
      }
      document.body.classList.remove('trajectory-inspector-open');
      var oldInspectorShield = document.querySelector('.trajectory-inspector-shield');
      if (oldInspectorShield) oldInspectorShield.remove();
      main.setAttribute('data-conversation-view', 'chat');
      syncSessionTabsState();
      renderComposerStats();
      syncSendState();
    }

    function openConversation(id) {
      if (blockWhileBusy()) return;
      var conversation = null;
      for (var i = 0; i < env.getConversations().length; i++) {
        if (env.getConversations()[i].id === id) { conversation = env.getConversations()[i]; break; }
      }
      if (!conversation) return;
      if (conversation.archived) {
        showToast('已归档的会话不可打开，请先取消归档。');
        return;
      }
      env.setActiveWorkspaceId(conversation.workspaceId);
      chat.activeId = conversation.id;
      conversation.unread = false;
      saveHistoryState();
      renderSessionList();
      renderConversation(conversation);
      closeMobileSidebar();
    }

    function startSessionInWorkspace(id) {
      if (blockWhileBusy()) return;
      var workspace = getWorkspace(id);
      if (!workspace) return;
      workspace.collapsed = false;
      var ancestor = getWorkspace(workspace.parentId);
      while (ancestor) {
        ancestor.collapsed = false;
        ancestor = getWorkspace(ancestor.parentId);
      }
      env.setActiveWorkspaceId(workspace.id);
      chat.generation += 1;
      chat.activeId = null;
      if (viewOptions.archivedFilter === 'only') viewOptions.archivedFilter = 'default';
      saveHistoryState();
      renderSessionList();
      showWelcome();
      input.focus();
      closeMobileSidebar();
    }

    function toggleWorkspace(id) {
      var workspace = getWorkspace(id);
      if (!workspace) return;
      workspace.collapsed = !workspace.collapsed;
      var currentConversation = getActiveConversation();
      if (!currentConversation || currentConversation.workspaceId === workspace.id) {
        env.setActiveWorkspaceId(workspace.id);
        updateWorkspaceContext();
      }
      saveHistoryState();
      renderSessionList();
    }

    function toggleArchived(id) {
      if (blockWhileBusy()) return;
      var conversation = null;
      for (var i = 0; i < env.getConversations().length; i++) {
        if (env.getConversations()[i].id === id) { conversation = env.getConversations()[i]; break; }
      }
      if (!conversation) return;
      conversation.archived = !conversation.archived;
      if (conversation.archived) {
        conversation.pinned = false;
        conversation.unread = false;
      }
      if (conversation.archived && chat.activeId === conversation.id) {
        chat.generation += 1;
        chat.activeId = null;
        showWelcome();
      }
      saveHistoryState();
      renderSessionList();
      showToast(conversation.archived ? '会话已归档' : '已取消归档');
    }

    function deleteConversation(id) {
      if (blockWhileBusy()) return;
      var index = -1;
      for (var i = 0; i < env.getConversations().length; i++) {
        if (env.getConversations()[i].id === id) { index = i; break; }
      }
      if (index < 0) return;
      var conversation = env.getConversations()[index];
      if (!window.confirm('删除会话「' + conversation.title + '」？删除后无法恢复。')) return;
      var wasActive = chat.activeId === conversation.id;
      env.getConversations().splice(index, 1);
      if (wasActive) {
        chat.generation += 1;
        chat.activeId = null;
        showWelcome();
      }
      saveHistoryState();
      renderSessionList();
      showToast('已删除会话');
    }

    function archiveWorkspaceSessions(id) {
      var workspace = getWorkspace(id);
      if (!workspace || id === UNCATEGORIZED_WORKSPACE_ID) return;
      var candidates = env.getConversations().filter(function (conversation) {
        return conversation.workspaceId === id && !conversation.archived;
      });
      if (!candidates.length) {
        showToast('没有可归档的会话');
        return;
      }
      var activeConversation = getActiveConversation();
      if (chat.busy && activeConversation && activeConversation.workspaceId === id) {
        showToast('有 1 个会话正在执行任务，请稍后重试');
        return;
      }
      candidates.forEach(function (conversation) {
        conversation.archived = true;
        conversation.pinned = false;
        conversation.unread = false;
      });
      if (activeConversation && activeConversation.archived) {
        chat.generation += 1;
        chat.activeId = null;
        showWelcome();
      }
      saveHistoryState();
      renderSessionList();
      showToast('已归档 ' + candidates.length + ' 个会话');
    }

    function renameConversation(id) {
      var conversation = getConversation(id);
      if (!conversation) return;
      var nextTitle = window.prompt('重命名会话', conversation.title);
      if (nextTitle === null) return;
      nextTitle = nextTitle.trim().slice(0, 60);
      if (!nextTitle) {
        showToast('会话名称不能为空');
        return;
      }
      if (nextTitle === conversation.title) return;
      conversation.title = nextTitle;
      saveHistoryState();
      renderSessionList();
      if (chat.activeId === conversation.id && title) title.textContent = conversation.title;
      showToast('已重命名会话');
    }

    function toggleConversationPin(id) {
      var conversation = getConversation(id);
      if (!conversation || conversation.archived) return;
      conversation.pinned = !conversation.pinned;
      saveHistoryState();
      renderSessionList();
      showToast(conversation.pinned ? '已置顶会话' : '已取消置顶');
    }

    function toggleConversationUnread(id) {
      var conversation = getConversation(id);
      if (!conversation || conversation.archived) return;
      conversation.unread = !conversation.unread;
      saveHistoryState();
      renderSessionList();
      showToast(conversation.unread ? '已标为未读' : '已标为已读');
    }

    function incrementedForkTitle(title) {
      var ascii = /^(.*?)\((\d+)\)$/.exec(title);
      if (ascii) return ascii[1] + '(' + (Number(ascii[2]) + 1) + ')';
      var fullWidth = /^(.*?)（(\d+)）$/.exec(title);
      if (fullWidth) return fullWidth[1] + '（' + (Number(fullWidth[2]) + 1) + '）';
      return title + ' (1)';
    }

    function nextForkTitle(title) {
      var taken = Object.create(null);
      env.getConversations().forEach(function (conversation) { taken[conversation.title] = true; });
      var next = incrementedForkTitle(title);
      while (taken[next]) next = incrementedForkTitle(next);
      if (next.length > 60) {
        var base = next.slice(0, 54);
        var suffix = 2;
        next = base + ' (' + suffix + ')';
        while (taken[next]) {
          suffix += 1;
          next = base + ' (' + suffix + ')';
        }
      }
      return next;
    }

    function addForkedConversation(source, forkedEvents, toastMessage) {
      var now = Date.now();
      var forked = {
        id: newId('c'),
        workspaceId: source.workspaceId,
        title: nextForkTitle(source.title),
        createdAt: now,
        updatedAt: now,
        archived: false,
        pinned: false,
        unread: false,
        events: forkedEvents,
        messages: deriveMessagesFromEvents(forkedEvents)
      };
      var sourceIndex = env.getConversations().indexOf(source);
      if (sourceIndex < 0) env.getConversations().unshift(forked);
      else env.getConversations().splice(sourceIndex, 0, forked);
      var workspace = getWorkspace(source.workspaceId);
      while (workspace) {
        workspace.collapsed = false;
        workspace = getWorkspace(workspace.parentId);
      }
      if (viewOptions.archivedFilter === 'only') viewOptions.archivedFilter = 'default';
      env.setActiveWorkspaceId(source.workspaceId);
      chat.generation += 1;
      chat.activeId = forked.id;
      saveHistoryState();
      renderSessionList();
      renderConversation(forked);
      closeMobileSidebar();
      showToast(toastMessage);
      return forked;
    }

    function forkConversation(id) {
      if (blockWhileBusy()) return;
      var source = getConversation(id);
      if (!source) return;
      var forkedEvents = source.events.map(function (event) { return JSON.parse(JSON.stringify(event)); });
      addForkedConversation(source, forkedEvents, '已分叉会话');
    }

    function branchConversationAtTurn(id, turnNumber) {
      if (blockWhileBusy()) return;
      var source = getConversation(id);
      if (!source || !Number.isInteger(turnNumber)) return;
      var cutIndex = -1;
      for (var i = 0; i < source.events.length; i++) {
        var event = source.events[i];
        if (event.type === 'turn/end' && event.data && event.data.turn === turnNumber) {
          cutIndex = i;
          break;
        }
      }
      if (cutIndex < 0) {
        showToast('这一轮尚未完成，暂时不能分支');
        return;
      }
      var forkedEvents = JSON.parse(JSON.stringify(source.events.slice(0, cutIndex + 1)));
      addForkedConversation(source, forkedEvents, '已在新对话中分支');
    }

    function fallbackCopyText(text) {
      var textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      var copied = false;
      try {
        copied = document.execCommand('copy');
      } catch (error) {
        copied = false;
      }
      document.body.removeChild(textarea);
      return copied;
    }

    function copyConversationId(id) {
      var text = String(id);
      writeClipboardText(text).then(function (copied) {
        showToast(copied ? 'Session ID 已复制' : '复制失败，请重试');
      });
    }

    // Markdown transcript formatting follows DSH session-log-export: title, user messages
    // as quotes, the final assistant reply as normal Markdown, and intermediate assistant/
    // tool activity folded into <details>. Reasoning/system/context/runtime events are not
    // part of the readable transcript.
    var sessionExport = window.ZBAISessionExport.create({
      isHistoryObject: isHistoryObject,
      historyUserText: historyUserText,
      historyAssistantParts: historyAssistantParts,
      historyBlockText: historyBlockText,
      historyVersion: HISTORY_VERSION,
      aiVersion: AI_VERSION
    });
    var formatConversationMarkdown = sessionExport.formatConversationMarkdown;
    var formatSessionJsonl = sessionExport.formatSessionJsonl;
    var buildSessionArchive = sessionExport.buildSessionArchive;

    function copyConversationMarkdown(id) {
      var conversation = getConversation(id);
      if (!conversation) return;
      var markdown;
      try {
        markdown = formatConversationMarkdown(conversation);
      } catch (error) {
        showToast('无法生成会话 Markdown，请重试');
        return;
      }
      writeClipboardText(markdown).then(function (copied) {
        showToast(copied ? 'Session 已复制为 Markdown' : '复制失败，请重试');
      });
    }

    function triggerBlobDownload(filename, blob) {
      var url = URL.createObjectURL(blob);
      var anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    async function exportConversationLog(id) {
      var conversation = getConversation(id);
      if (!conversation) return;
      var workspace = getWorkspace(conversation.workspaceId);
      var exportedAt = new Date().toISOString();
      var payload = {
        format: 'zhibank-ai-session-log',
        version: HISTORY_VERSION,
        exportedAt: exportedAt,
        session: {
          id: conversation.id,
          title: conversation.title,
          workspaceId: conversation.workspaceId,
          workspaceName: workspace ? workspace.name : '',
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt
        },
        events: conversation.events
      };
      var json = JSON.stringify(payload, null, 2);
      var jsonl = formatSessionJsonl(conversation, workspace, exportedAt);
      var now = new Date();
      var sessionId = String(conversation.id || 'unknown').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
      var archiveName = 'zhibank-ai-session-' + sessionId + '.zip';
      var encoder = new TextEncoder();
      // tips.txt 是给拿到压缩包的人/外部工具看的说明，不是会话事件，既不进 JSON 的 events，
      // 也不改 JSONL 头。保留独立的纯文本文件，读日志的程序可以按名字忽略它。
      var files = [
        { name: 'session.v6.json', data: encoder.encode(json) },
        { name: 'session.v6.jsonl', data: encoder.encode(jsonl) },
        { name: 'tips.txt', data: encoder.encode(AI_SESSION_LOG_TIPS) }
      ];
      // Future binary attachments belong in this same list under attachments/<name>.
      try {
        var archive = await buildSessionArchive(files, now);
        triggerBlobDownload(archiveName, archive);
        showToast('会话日志压缩包已导出');
      } catch (error) {
        showToast('导出失败，请重试');
      }
    }

    function createWorkspace(parentId) {
      if (blockWhileBusy()) return;
      if (typeof parentId !== 'string' || !getWorkspace(parentId) || parentId === UNCATEGORIZED_WORKSPACE_ID) {
        parentId = null;
      }
      var usedNames = Object.create(null);
      env.getWorkspaces().forEach(function (workspace) { usedNames[workspace.name] = true; });
      var name = '新工作区';
      var number = 2;
      while (usedNames[name]) {
        name = '新工作区 ' + number;
        number += 1;
      }
      var workspace = { id: newId('w'), name: name, createdAt: Date.now(), collapsed: false, parentId: parentId };
      env.getWorkspaces().push(workspace);
      var ancestor = getWorkspace(parentId);
      while (ancestor) {
        ancestor.collapsed = false;
        ancestor = getWorkspace(ancestor.parentId);
      }
      env.setActiveWorkspaceId(workspace.id);
      chat.activeId = null;
      viewOptions.archivedFilter = 'default';
      if (parentId) viewOptions.groupBy = 'workspace-tree';
      saveHistoryState();
      renderSessionList();
      showWelcome();
      showToast('已新建工作区「' + name + '」');
      closeMobileSidebar();
    }

    function renameWorkspace(id) {
      var workspace = getWorkspace(id);
      if (!workspace) return;
      if (id === UNCATEGORIZED_WORKSPACE_ID) {
        showToast('“未分类”工作区不能重命名');
        return;
      }
      var nextName = window.prompt('重命名工作区', workspace.name);
      if (nextName === null) return;
      nextName = nextName.trim().slice(0, 40);
      if (!nextName) {
        showToast('工作区名称不能为空');
        return;
      }
      if (nextName === workspace.name) return;
      if (nextName === '未分类') {
        showToast('“未分类”是保留的工作区名称');
        return;
      }
      for (var i = 0; i < env.getWorkspaces().length; i++) {
        if (env.getWorkspaces()[i].id !== id && env.getWorkspaces()[i].name === nextName) {
          showToast('已存在同名工作区');
          return;
        }
      }
      workspace.name = nextName;
      saveHistoryState();
      renderSessionList();
      updateWorkspaceContext();
      var currentConversation = getActiveConversation();
      if (currentConversation && currentConversation.workspaceId === id && main.getAttribute('data-view') === 'chat') {
        title.textContent = workspace.name;
      }
      showToast('已重命名工作区');
    }

    function deleteWorkspace(id) {
      if (blockWhileBusy()) return;
      var workspace = getWorkspace(id);
      if (!workspace) return;
      if (id === UNCATEGORIZED_WORKSPACE_ID) {
        showToast('“未分类”工作区不能删除');
        return;
      }
      if (!window.confirm('删除工作区「' + workspace.name + '」？其中的会话将移到「未分类」工作区。')) return;
      var bucket = getWorkspace(UNCATEGORIZED_WORKSPACE_ID);
      if (!bucket) {
        bucket = { id: UNCATEGORIZED_WORKSPACE_ID, name: '未分类', createdAt: Date.now(), collapsed: false, parentId: null };
        env.getWorkspaces().push(bucket);
      }
      var moved = 0;
      var promotedParentId = workspace.parentId || null;
      env.getWorkspaces().forEach(function (item) {
        if (item.parentId === id) item.parentId = promotedParentId;
      });
      env.getConversations().forEach(function (conversation) {
        if (conversation.workspaceId !== id) return;
        conversation.workspaceId = bucket.id;
        moved += 1;
      });
      env.setWorkspaces(env.getWorkspaces().filter(function (item) { return item.id !== id; }));
      var currentConversation = getActiveConversation();
      if (env.getActiveWorkspaceId() === id) {
        env.setActiveWorkspaceId(currentConversation ? currentConversation.workspaceId : bucket.id);
      }
      if (currentConversation && currentConversation.workspaceId === bucket.id) env.setActiveWorkspaceId(bucket.id);
      if (currentConversation && currentConversation.workspaceId === bucket.id && main.getAttribute('data-view') === 'chat') {
        title.textContent = bucket.name;
      }
      saveHistoryState();
      renderSessionList();
      updateWorkspaceContext();
      showToast(moved ? '已删除工作区，' + moved + ' 个会话已移到「未分类」' : '已删除工作区');
    }

    var turnLifecycle = window.ZBAITurnLifecycle.create({
      DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
      appendConversationEvent: appendConversationEvent,
      chat: chat,
      createAssistantHistoryData: createAssistantHistoryData,
      getActiveConversation: getActiveConversation,
      isNearBottom: isNearBottom,
      normalizeLlmFailure: normalizeLlmFailure,
      renderComposerStats: renderComposerStats,
      renderSessionList: renderSessionList,
      renderTrajectoryView: renderTrajectoryView,
      replayStateFromStreamMeta: replayStateFromStreamMeta,
      saveHistoryState: saveHistoryState,
      scrollToBottom: scrollToBottom,
      syncSendState: syncSendState,
      isTrajectoryActive: function () { return env.getActiveSessionView() === 'trajectory'; }
    });
    var normalizeTurnError = turnLifecycle.normalizeTurnError;
    var appendTurnErrorBox = turnLifecycle.appendTurnErrorBox;
    var showTurnError = turnLifecycle.showTurnError;
    var finishTurn = turnLifecycle.finishTurn;
    var errorFailureRecord = turnLifecycle.errorFailureRecord;
    var recordFailedTurn = turnLifecycle.recordFailedTurn;
    var stoppedGenerationError = turnLifecycle.stoppedGenerationError;
    var recordStoppedTurn = turnLifecycle.recordStoppedTurn;
    var waitForTurnDelay = turnLifecycle.waitForTurnDelay;

    return {
      closeWorkspaceActionsMenu: closeWorkspaceActionsMenu,
      positionWorkspaceActionsMenu: positionWorkspaceActionsMenu,
      getWorkspaceActionMenuItems: getWorkspaceActionMenuItems,
      openWorkspaceActionsMenu: openWorkspaceActionsMenu,
      toggleWorkspaceActionsMenu: toggleWorkspaceActionsMenu,
      getWorkspacePickerMenuItems: getWorkspacePickerMenuItems,
      positionWorkspacePickerMenu: positionWorkspacePickerMenu,
      workspacePickerDepth: workspacePickerDepth,
      renderWorkspacePickerMenu: renderWorkspacePickerMenu,
      closeWorkspacePicker: closeWorkspacePicker,
      openWorkspacePicker: openWorkspacePicker,
      syncSessionTabsState: syncSessionTabsState,
      applyConversationView: applyConversationView,
      setConversationView: setConversationView,
      closeSessionActionsMenu: closeSessionActionsMenu,
      positionSessionActionsMenu: positionSessionActionsMenu,
      getSessionActionMenuItems: getSessionActionMenuItems,
      renderSessionActionsMenu: renderSessionActionsMenu,
      openSessionActionsMenu: openSessionActionsMenu,
      toggleSessionActionsMenu: toggleSessionActionsMenu,
      closeConversationMoreMenu: closeConversationMoreMenu,
      positionConversationMoreMenu: positionConversationMoreMenu,
      getConversationMoreMenuItems: getConversationMoreMenuItems,
      openConversationMoreMenu: openConversationMoreMenu,
      toggleConversationMoreMenu: toggleConversationMoreMenu,
      appendWorkspaceHeading: appendWorkspaceHeading,
      renderSessionList: renderSessionList,
      renderViewOptionsMenu: renderViewOptionsMenu,
      closeViewOptions: closeViewOptions,
      toggleViewOptions: toggleViewOptions,
      openSearch: openSearch,
      closeSearch: closeSearch,
      applyViewOption: applyViewOption,
      showWelcome: showWelcome,
      openConversation: openConversation,
      startSessionInWorkspace: startSessionInWorkspace,
      toggleWorkspace: toggleWorkspace,
      toggleArchived: toggleArchived,
      deleteConversation: deleteConversation,
      archiveWorkspaceSessions: archiveWorkspaceSessions,
      renameConversation: renameConversation,
      toggleConversationPin: toggleConversationPin,
      toggleConversationUnread: toggleConversationUnread,
      incrementedForkTitle: incrementedForkTitle,
      nextForkTitle: nextForkTitle,
      addForkedConversation: addForkedConversation,
      forkConversation: forkConversation,
      branchConversationAtTurn: branchConversationAtTurn,
      fallbackCopyText: fallbackCopyText,
      copyConversationId: copyConversationId,
      copyConversationMarkdown: copyConversationMarkdown,
      triggerBlobDownload: triggerBlobDownload,
      exportConversationLog: exportConversationLog,
      createWorkspace: createWorkspace,
      renameWorkspace: renameWorkspace,
      deleteWorkspace: deleteWorkspace,
      trajectoryApi: trajectoryApi,
      turnLifecycle: turnLifecycle,
      formatTrajectoryClock: formatTrajectoryClock,
      trajectoryPreview: trajectoryPreview,
      trajectoryUsageMeta: trajectoryUsageMeta,
      buildTrajectoryTurns: buildTrajectoryTurns,
      trajectoryRowMatches: trajectoryRowMatches,
      updateTrajectoryCollapseButton: updateTrajectoryCollapseButton,
      setTrajectoryTurnCollapsed: setTrajectoryTurnCollapsed,
      formatTrajectoryDateTime: formatTrajectoryDateTime,
      formatTrajectoryDuration: formatTrajectoryDuration,
      findTrajectoryRowButton: findTrajectoryRowButton,
      toggleTrajectoryRow: toggleTrajectoryRow,
      setTrajectoryInspectorTab: setTrajectoryInspectorTab,
      closeTrajectoryInspector: closeTrajectoryInspector,
      appendTrajectoryHighlighted: appendTrajectoryHighlighted,
      trajectoryRawRecord: trajectoryRawRecord,
      appendTrajectoryJsonTree: appendTrajectoryJsonTree,
      appendTrajectoryFact: appendTrajectoryFact,
      renderTrajectoryInspector: renderTrajectoryInspector,
      trajectoryActualSpan: trajectoryActualSpan,
      disconnectTrajectoryLoadObserver: disconnectTrajectoryLoadObserver,
      observeTrajectoryLoadMore: observeTrajectoryLoadMore,
      appendTrajectoryLoadMore: appendTrajectoryLoadMore,
      renderTrajectoryView: renderTrajectoryView,
      TRAJECTORY_INSPECTOR_TABS: TRAJECTORY_INSPECTOR_TABS,
      syncTrajectoryConversation: syncTrajectoryConversation,
      normalizeTurnError: normalizeTurnError,
      appendTurnErrorBox: appendTurnErrorBox,
      showTurnError: showTurnError,
      finishTurn: finishTurn,
      errorFailureRecord: errorFailureRecord,
      recordFailedTurn: recordFailedTurn,
      stoppedGenerationError: stoppedGenerationError,
      recordStoppedTurn: recordStoppedTurn,
      waitForTurnDelay: waitForTurnDelay,
      sessionExport: sessionExport,
      formatConversationMarkdown: formatConversationMarkdown,
      formatSessionJsonl: formatSessionJsonl,
      buildSessionArchive: buildSessionArchive
    };
  }
  window.ZBAISessionSidebar = { create: create };
})();
