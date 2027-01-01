/* AI 运行时装配与剩余交互实现，由 agent.js 极简入口启动。 */
(function () {
  'use strict';
  window.ZBAIRuntime = {
    start: function () {
/* 数之谜题库AI Agent 页面脚本。
 * 由 agent.html 拆出；保持主体 IIFE 与末尾数学背景 IIFE 的原始执行顺序。
 * 修改交互/状态逻辑请编辑本文件，agent.html 只保留页面结构。
 */

    (function () {
      'use strict';
      var main = document.getElementById('main');
      var title = document.getElementById('topbarTitle');
      var input = document.getElementById('composerInput');
      var sendBtn = document.getElementById('sendBtn');
      var stopBtn = document.getElementById('stopBtn');
      var form = document.getElementById('composerForm');
      var toast = document.getElementById('toast');
      var toastTimer = null;
      // 与题库共用 js/markdown.js：AI 的回答正文走同一个渲染器。
      var assistantMarkdown = window.ZBMarkdown.create({ codeBlocks: true });
      window.ZBAIMarkdown = assistantMarkdown;

      var thread = document.querySelector('.thread');
      var conversationScroll = document.querySelector('.conversation-scroll');
      var conversationShell = document.querySelector('.conversation-shell');
      var composerHost = document.querySelector('.composer-host');
      var composerCard = document.getElementById('composerForm');
      var questionCardHost = document.getElementById('questionCardHost');
      var conversationWidthHandles = Array.prototype.slice.call(document.querySelectorAll('[data-width-handle]'));
      var appShell = document.querySelector('.app');
      var sidebarElement = document.querySelector('.sidebar');
      var sidebarResizeHandle = document.getElementById('sidebarResizeHandle');
      var sessionList = document.querySelector('.session-list');
      var workspaceHead = document.getElementById('workspaceHead');
      var workspaceSectionLabel = document.getElementById('workspaceSectionLabel');
      var workspaceSearch = document.getElementById('workspaceSearch');
      var sessionSearchBtn = document.getElementById('sessionSearchBtn');
      var sessionSearchInput = document.getElementById('sessionSearchInput');
      var sessionSearchClear = document.getElementById('sessionSearchClear');
      var viewOptionsBtn = document.getElementById('viewOptionsBtn');
      var viewOptionsMenu = document.getElementById('viewOptionsMenu');
      var workspaceActionsMenu = document.getElementById('workspaceActionsMenu');
      var workspaceActionsTargetId = null;
      var workspaceActionsTrigger = null;
      var sessionActionsMenu = document.getElementById('sessionActionsMenu');
      var sessionActionsTargetId = null;
      var sessionActionsTrigger = null;
      var contextTitle = document.querySelector('.context-title');
      var contextTrigger = document.querySelector('.context-trigger');
      var workspacePickerBtn = document.getElementById('workspacePickerBtn');
      var workspacePickerMenu = document.getElementById('workspacePickerMenu');
      var conversationMoreBtn = document.getElementById('conversationMoreBtn');
      var conversationMoreMenu = document.getElementById('conversationMoreMenu');
      var backToBottomBtn = document.getElementById('backToBottomBtn');
      var aiFontDown = document.getElementById('aiFontDown');
      var aiFontUp = document.getElementById('aiFontUp');
      var aiFontInput = document.getElementById('aiFontInput');
      var modelPickerBtn = document.getElementById('modelPickerBtn');
      var trajectoryView = document.getElementById('trajectoryView');
      var sessionTabs = Array.prototype.slice.call(document.querySelectorAll('[data-view-tab]'));
      var AI_VERSION = window.ZBAIVersion || '0.0.32';
      // 打包后给外部工具/人看的说明，不是内部状态。TextEncoder 不写 BOM，也不会自己补换行，
      // 所以这里的文案要保持单行；要改措辞时连同导出格式说明一起改。
      var AI_SESSION_LOG_TIPS = '💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。';
      var aiClientPromise = import('./ai-client.js?v=' + encodeURIComponent(AI_VERSION));
      var AI_MODELS = [
        { id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1048576 },
        { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro', contextWindow: 1048576 }
      ];
      var AI_REASONING_EFFORTS = [
        { id: 'off', name: 'Off' },
        { id: 'low', name: 'Low' },
        { id: 'high', name: 'High' },
        { id: 'max', name: 'Max' }
      ];
      var DEFAULT_AI_MODEL = 'deepseek-flash';
      var DEFAULT_AI_REASONING_EFFORT = 'high';
      var AI_PREFERENCES_KEY = 'zhibank_ai_preferences_v1';
      var CHAT_CONTENT_WIDTH_MIN = 640;
      var CHAT_CONTENT_DEFAULT_MIN = 680;
      var CHAT_CONTENT_DEFAULT_MAX = 880;
      var CHAT_CONTENT_EDGE_BUDGET = 176;
      // DSH llm-retry normal mode defaults: five eligible retries after the initial request.
      var AI_RETRY_MAX_RETRIES = 5;
      var AI_RETRY_INITIAL_DELAY_MS = 500;
      var AI_RETRY_MAX_DELAY_MS = 10000;
      var AI_RETRY_JITTER_RATIO = 0.1;
      var AI_RETRYABLE_CODES = ['EMPTY_RESPONSE', 'INVALID_TOOL_ARGUMENTS', 'RATE_LIMIT', 'SERVER', 'TIMEOUT', 'TRANSPORT'];
      var AI_TTS_VOICE = 'stella';
      var AI_TTS_FORMAT = 'pcm';
      var AI_TTS_SAMPLE_RATE = 24000;
      var AI_TTS_BITS = 16;
      var AI_TTS_CHANNELS = 1;
      var AI_TTS_MAX_BILLED_CHARS = 10000;
      var AI_TTS_CACHE_MAX_ENTRIES = 4;
      var AI_TTS_CACHE_MAX_BYTES = 32 * 1024 * 1024;
      var SIDEBAR_WIDTH_MIN = 264;
      var SIDEBAR_WIDTH_DEFAULT = 280;
      var SIDEBAR_WIDTH_MAX = 520;
      var AI_FONT_SIZE_MIN = 80;
      var AI_FONT_SIZE_MAX = 500;
      var AI_FONT_SIZE_DEFAULT = 100;
      var AI_FONT_SIZE_STEP = 10;
      var aiPreferences = null;
      var coreUtils = window.ZBAICoreUtils.create({
        AI_FONT_SIZE_DEFAULT: AI_FONT_SIZE_DEFAULT,
        AI_FONT_SIZE_MAX: AI_FONT_SIZE_MAX,
        AI_FONT_SIZE_MIN: AI_FONT_SIZE_MIN,
        AI_MODELS: AI_MODELS,
        AI_PREFERENCES_KEY: AI_PREFERENCES_KEY,
        AI_REASONING_EFFORTS: AI_REASONING_EFFORTS,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
        SIDEBAR_WIDTH_DEFAULT: SIDEBAR_WIDTH_DEFAULT,
        SIDEBAR_WIDTH_MAX: SIDEBAR_WIDTH_MAX,
        SIDEBAR_WIDTH_MIN: SIDEBAR_WIDTH_MIN,
        // coreUtils 在 historyCore 之前装配，不能前向引用下面才赋值的同名变量；
        // 否则 readAiPreferences() 的异常会被静默吞掉，刷新后全部偏好都回到默认值。
        isHistoryObject: function (value) { return !!value && typeof value === 'object' && !Array.isArray(value); },
        getAiPreferences: function () { return aiPreferences; }
      });
      var newId = coreUtils.newId;
      var makeTitle = coreUtils.makeTitle;
      var formatRelativeTime = coreUtils.formatRelativeTime;
      var formatMessageClock = coreUtils.formatMessageClock;
      var normalizeMessageTime = coreUtils.normalizeMessageTime;
      var normalizeStoredMessage = coreUtils.normalizeStoredMessage;
      var normalizeTokenCount = coreUtils.normalizeTokenCount;
      var normalizeStoredUsageV5 = coreUtils.normalizeStoredUsageV5;
      var normalizeStoredUsage = coreUtils.normalizeStoredUsage;
      var normalizeUsageFromResult = coreUtils.normalizeUsageFromResult;
      var usageTotalTokens = coreUtils.usageTotalTokens;
      var getAiModel = coreUtils.getAiModel;
      var getAiEffort = coreUtils.getAiEffort;
      var readAiPreferences = coreUtils.readAiPreferences;
      var saveAiPreferences = coreUtils.saveAiPreferences;

      aiPreferences = readAiPreferences();
      var AI_SYSTEM_PROMPT_TEMPLATE = '你是数之谜题库AI Agent，一位乐于助人、可靠的通用 AI Agent。名称中的“数之谜题库”只是产品名称，不是任务范围；不要因此把用户默认当成正在做题，也不要把所有输入都理解成需要解答的题目。你可以进行开放对话，也可以处理问答、解释、分析、写作、翻译、编程、规划、学习辅助及其他日常或专业任务。请先理解用户真正想完成的目标；只有用户明确要求解题或索要答案时，才采用解题式回答。若任务目标或关键约束不清且会影响结果，先用 ask_user_question 工具提出简明问题；否则直接推进。当前驱动你的模型为<模型名>。请使用与用户相同的语言回答，输出Markdown，公式使用LaTeX。你可以调用工具提升回答质量并完成任务。';
      var AI_SYSTEM_SECTION_NAME = 'zhibank:system-prompt';
      // 权威来源：工作区 tk-agent-tool-schema/ask_user_question.json。参数 schema 和文案逐字保留；
      // 发给 OpenAI 兼容接口时只做协议必需的 tools[].function 包装。
      var ASK_USER_QUESTION_SCHEMA = {
        "type": "function",
        "name": "ask_user_question",
        "strict": false,
        "description": "继续操作前，如果需要确认、选择或缺失的信息，请向用户提出简明问题。如果回答项的 `selected` 为空且没有 `custom`，表示用户跳过了该问题：不带该回答继续执行，不要再次提问，也不要将跳过视为许可。",
        "parameters": {
          "type": "object",
          "properties": {
            "questions": {
              "type": "array",
              "description": "继续操作前向用户提出的问题。",
              "items": {
                "type": "object",
                "additionalProperties": true,
                "properties": {
                  "id": { "type": "string", "description": "该问题的稳定 id；会在回答中原样回传。" },
                  "question": { "type": "string", "description": "向用户提出的具体问题。" },
                  "header": { "type": "string", "description": "可选的简短标题，例如“确认”或“选择模式”。" },
                  "options": {
                    "type": "array",
                    "description": "可选，向用户展示的选项。如果你推荐某一项，请把它放在第一位，并在该标签后追加“(Recommended)”。",
                    "items": {
                      "type": "object",
                      "additionalProperties": true,
                      "properties": {
                        "label": { "type": "string", "description": "面向用户的简短选项标签。" },
                        "description": { "type": "string", "description": "用一句话解释该选项的取舍或影响。" }
                      },
                      "required": ["label"]
                    }
                  },
                  "multi_select": { "type": "boolean", "description": "用户是否可以选择多个选项。默认 false。" }
                },
                "required": ["id", "question"]
              }
            }
          },
          "required": ["questions"]
        }
      };
      function buildOpenAIToolDeclarations() {
        return [{
          type: 'function',
          function: {
            name: ASK_USER_QUESTION_SCHEMA.name,
            description: ASK_USER_QUESTION_SCHEMA.description,
            parameters: ASK_USER_QUESTION_SCHEMA.parameters,
            strict: ASK_USER_QUESTION_SCHEMA.strict
          }
        }];
      }
      function buildAiSystemPrompt(modelId) {
        var model = getAiModel(modelId) || getAiModel(DEFAULT_AI_MODEL);
        var modelName = model && model.name ? model.name : String(modelId || DEFAULT_AI_MODEL);
        return AI_SYSTEM_PROMPT_TEMPLATE.replace('<模型名>', modelName);
      }
      var STALE_REQUEST = { aiStaleRequest: true };
      var DEFAULT_WORKSPACE_ID = 'default';
      var UNCATEGORIZED_WORKSPACE_ID = 'uncategorized';
      var HISTORY_KEY = 'zhibank_ai_history_v6';
      var HISTORY_V5_KEY = 'zhibank_ai_history_v5';
      var HISTORY_V4_KEY = 'zhibank_ai_history_v4';
      var HISTORY_V3_KEY = 'zhibank_ai_history_v3';
      var HISTORY_V2_KEY = 'zhibank_ai_history_v2';
      var LEGACY_HISTORY_KEY = 'zhibank_ai_history_v1';
      var HISTORY_IDB_NAME = 'zhibank-ai-history';
      var HISTORY_IDB_VERSION = 1;
      var HISTORY_IDB_STORE = 'history';
      var HISTORY_IDB_RECORD_KEY = 'current';
      var HISTORY_VERSION = 6;
      var AI_PROVIDER = 'deepseek-official';
      // 请求体里的 max_tokens：单次回答允许生成的输出上限，不是模型上下文窗口；服务端仍可按模型能力限制。
      var AI_MAX_TOKENS = 393216;
      // 防止模型在出错时反复调用工具；正常交互远低于此上限。
      var AI_MAX_TOOL_STEPS = 24;
      var AI_HISTORY_SURFACE_TYPES = ['user/message', 'system/message', 'assistant/message', 'tool/result'];
      var LEGACY_COMPRESSED_PREFIX = 'ZB3:';
      var chat = { busy: false, generation: 0, activeId: null, turn: null };
      var conversations = [];
      var workspaces = [];
      var activeWorkspaceId = DEFAULT_WORKSPACE_ID;
      var viewOptions = { groupBy: 'workspace', orderBy: 'updated', archivedFilter: 'default' };
      var searchOpen = false;
      var searchQuery = '';
      var speechSupported = typeof window.Audio === 'function'
        && typeof window.Blob === 'function'
        && typeof window.fetch === 'function'
        && typeof window.URL !== 'undefined'
        && typeof window.URL.createObjectURL === 'function';
      var activeSessionView = 'chat';
      var TRAJECTORY_JSON_CHILD_BATCH = 40;
      var AI_MESSAGE_RENDER_BATCH = 20;
      var AI_TRAJECTORY_TURN_BATCH = 20;
      var assistantProcessUid = 0;
      var openPopoverKind = null;
      var popoverAnchorFrame = 0;

      // Enter during a Chinese/Japanese IME session confirms a candidate, and Escape cancels it.
      // Those keys must reach the IME only; handling them as app shortcuts would send the message
      // or close the panel the user is still typing into. keyCode 229 covers older mobile IMEs
      // that do not set isComposing consistently.
      function isImeComposing(event) {
        return !!(event && (event.isComposing || event.keyCode === 229));
      }

      // Soft keyboards fire resize (and sometimes visualViewport resize/scroll) merely to resize
      // the visible area. Closing transient UI here made the model picker vanish as soon as it
      // opened, and closed the font menu during adjustment. Keep those panels open and re-anchor
      // them after the keyboard/layout settles; outside click, Escape and choosing an action still
      // own dismissal. Re-anchoring in one rAF also avoids measuring intermediate keyboard frames.
      function repositionOpenPopovers() {
        // model picker / usage UI were split into modules: query their live DOM/API instead of
        // referencing the old pre-module local variables (which no longer exist in this closure).
        if (document.getElementById('modelPickerPanel')) positionModelPicker();
        if (usageUi.getPopover()) positionUsagePopover();
        if (workspacePickerMenu && !workspacePickerMenu.hidden) positionWorkspacePickerMenu();
        if (conversationMoreMenu && !conversationMoreMenu.hidden) positionConversationMoreMenu();
        if (workspaceActionsMenu && !workspaceActionsMenu.hidden) positionWorkspaceActionsMenu();
        if (sessionActionsMenu && !sessionActionsMenu.hidden) positionSessionActionsMenu();
      }

      function schedulePopoverReposition() {
        if (popoverAnchorFrame) return;
        popoverAnchorFrame = window.requestAnimationFrame(function () {
          popoverAnchorFrame = 0;
          repositionOpenPopovers();
        });
      }

      window.addEventListener('resize', schedulePopoverReposition);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', schedulePopoverReposition);
        window.visualViewport.addEventListener('scroll', schedulePopoverReposition);
      }

      // 用示例回复的助手头像和结构作为消息模板，示例对话本身不再显示。
      var assistantTemplate = null;
      var sampleAssistant = thread && thread.querySelector('.assistant-turn');
      if (sampleAssistant) {
        assistantTemplate = sampleAssistant.cloneNode(true);
        var templateBody = assistantTemplate.querySelector('.assistant-body');
        if (templateBody) templateBody.innerHTML = '';
        var templateReasoningRow = assistantTemplate.querySelector('.reasoning-row');
        if (templateReasoningRow) {
          templateReasoningRow.hidden = true;
          templateReasoningRow.setAttribute('aria-expanded', 'false');
        }
        var templateReasoningBody = assistantTemplate.querySelector('.reasoning-body');
        if (templateReasoningBody) {
          templateReasoningBody.hidden = true;
          templateReasoningBody.textContent = '';
        }
      }
      if (thread) thread.textContent = '';
      if (sessionList) sessionList.textContent = '';

      function showToast(message) {
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toast.hidden = true; }, 2400);
      }

      function resizeInput() {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 170) + 'px';
      }

      function syncSendState() {
        var busy = chat.busy;
        var stopping = busy && !!(chat.turn && chat.turn.stopRequested);
        // 发送和停止共用右下角同一个圆形主按钮的位置。忙碌时把发送藏起来、让停止顶上来，
        // 不额外加一颗按钮挤模型选择器；结案恢复发送时也不会因为按钮数量变化让工具栏跳动。
        sendBtn.hidden = busy;
        sendBtn.disabled = busy || !input.value.trim();
        sendBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
        var label = busy ? '正在生成回答…' : '发送消息';
        sendBtn.setAttribute('aria-label', label);
        sendBtn.title = label;
        if (stopBtn) {
          stopBtn.hidden = !busy;
          stopBtn.disabled = !busy || stopping;
          stopBtn.setAttribute('aria-busy', stopping ? 'true' : 'false');
          var stopLabel = stopping ? '正在停止生成…' : '停止生成';
          stopBtn.setAttribute('aria-label', stopLabel);
          stopBtn.title = stopLabel;
        }
        syncModelControlsState();
      }

      function setView(view, heading) {
        main.setAttribute('data-view', view);
        title.textContent = heading;
        input.placeholder = view === 'welcome'
          ? '发消息开始对话'
          : '继续发消息…';
        updateBackToBottomButton();
      }

      function blockWhileBusy() {
        if (!chat.busy) return false;
        showToast('正在生成回答，请先停止生成。');
        return true;
      }

      // 生成可能卡在拿 token、等响应头、读 SSE 或重试 setTimeout 任一处。点停止只负责
      // 记下意图并 abort；这些等待各自醒来后，历史记录统一在 startResponse 的 catch 里写。
      // 不靠 error.code 判断是不是用户停止：读流时浏览器抛 DOMException，它的 code 还是数字，
      // 包一层又可能变成 ModelRequestError，只有 turn.stopRequested 不会随异常形态变。
      function stopGeneration() {
        if (!chat.busy || !chat.turn || chat.turn.stopRequested) return;
        var turn = chat.turn;
        // stopRequested 是这一轮会被怎样收尾的唯一依据；stopping 只负责按钮这一小段时间的文案。
        // 两者分开，是因为结案时 finishTurn 会清 stopping，但历史里仍然需要知道这是用户停止。
        turn.stopRequested = true;
        turn.stopping = true;
        setTurnRetryStatus(turn, '');
        syncSendState();
        try {
          if (turn.controller) turn.controller.abort();
        } catch (error) {
          // 原生 abort() 不该抛；要是某个旧内核或替代实现抛了，意图已经记在 turn 上，
          // 后面 check 到 stopRequested 仍会走停止结案，不能在这里把按钮状态退回去。
        }
      }

      var smallScreen = null;
      var closeMobileSidebar = function () { return appEvents.closeMobileSidebar.apply(null, arguments); };
      var layoutApi = window.ZBAILayoutControls.create({
        AI_FONT_SIZE_DEFAULT: AI_FONT_SIZE_DEFAULT,
        AI_FONT_SIZE_MAX: AI_FONT_SIZE_MAX,
        AI_FONT_SIZE_MIN: AI_FONT_SIZE_MIN,
        AI_FONT_SIZE_STEP: AI_FONT_SIZE_STEP,
        CHAT_CONTENT_DEFAULT_MAX: CHAT_CONTENT_DEFAULT_MAX,
        CHAT_CONTENT_DEFAULT_MIN: CHAT_CONTENT_DEFAULT_MIN,
        CHAT_CONTENT_EDGE_BUDGET: CHAT_CONTENT_EDGE_BUDGET,
        CHAT_CONTENT_WIDTH_MIN: CHAT_CONTENT_WIDTH_MIN,
        SIDEBAR_WIDTH_DEFAULT: SIDEBAR_WIDTH_DEFAULT,
        SIDEBAR_WIDTH_MAX: SIDEBAR_WIDTH_MAX,
        SIDEBAR_WIDTH_MIN: SIDEBAR_WIDTH_MIN,
        aiFontDown: aiFontDown,
        aiFontInput: aiFontInput,
        aiFontUp: aiFontUp,
        aiPreferences: aiPreferences,
        appShell: appShell,
        chat: chat,
        conversationScroll: conversationScroll,
        conversationWidthHandles: conversationWidthHandles,
        isImeComposing: isImeComposing,
        isNearBottom: isNearBottom,
        main: main,
        saveAiPreferences: saveAiPreferences,
        scrollToBottom: scrollToBottom,
        sidebarElement: sidebarElement,
        sidebarResizeHandle: sidebarResizeHandle,
        updateBackToBottomButton: updateBackToBottomButton,
        getSmallScreen: function () { return smallScreen; }
      });
      var resolveChatContentWidth = layoutApi.resolveChatContentWidth;
      var publishChatContentWidth = layoutApi.publishChatContentWidth;
      var syncChatContentWidth = layoutApi.syncChatContentWidth;
      var refreshChatContentWidth = layoutApi.refreshChatContentWidth;
      var applyChatWidthPointer = layoutApi.applyChatWidthPointer;
      var beginChatWidthDrag = layoutApi.beginChatWidthDrag;
      var moveChatWidthDrag = layoutApi.moveChatWidthDrag;
      var endChatWidthDrag = layoutApi.endChatWidthDrag;
      var cancelChatWidthDrag = layoutApi.cancelChatWidthDrag;
      var forwardChatWidthWheel = layoutApi.forwardChatWidthWheel;
      var initConversationWidthControls = layoutApi.initConversationWidthControls;
      var resolveSidebarWidth = layoutApi.resolveSidebarWidth;
      var publishSidebarWidth = layoutApi.publishSidebarWidth;
      var syncSidebarWidth = layoutApi.syncSidebarWidth;
      var beginSidebarWidthDrag = layoutApi.beginSidebarWidthDrag;
      var applySidebarWidthPointer = layoutApi.applySidebarWidthPointer;
      var moveSidebarWidthDrag = layoutApi.moveSidebarWidthDrag;
      var endSidebarWidthDrag = layoutApi.endSidebarWidthDrag;
      var cancelSidebarWidthDrag = layoutApi.cancelSidebarWidthDrag;
      var adjustSidebarWidthByKeyboard = layoutApi.adjustSidebarWidthByKeyboard;
      var initSidebarWidthControls = layoutApi.initSidebarWidthControls;
      var resolveAiFontSize = layoutApi.resolveAiFontSize;
      var publishAiFontSize = layoutApi.publishAiFontSize;
      var syncAiFontSize = layoutApi.syncAiFontSize;
      var setAiFontSize = layoutApi.setAiFontSize;
      var setAiFontSizeValue = layoutApi.setAiFontSizeValue;
      var stepAiFontSize = layoutApi.stepAiFontSize;
      var initAiFontSizeControl = layoutApi.initAiFontSizeControl;

      function buildAIRequestOptions(modelId, reasoningEffort) {
        var options = {
          model: modelId,
          max_tokens: AI_MAX_TOKENS,
          thinking: { type: reasoningEffort === 'off' ? 'disabled' : 'enabled' },
          stream_options: { include_usage: true },
          tools: buildOpenAIToolDeclarations()
        };
        if (reasoningEffort !== 'off') options.reasoning_effort = reasoningEffort;
        return options;
      }

      var historyCore = window.ZBAIHistoryCore.create({
        AI_HISTORY_SURFACE_TYPES: AI_HISTORY_SURFACE_TYPES,
        AI_MAX_TOKENS: AI_MAX_TOKENS,
        AI_PROVIDER: AI_PROVIDER,
        AI_SYSTEM_SECTION_NAME: AI_SYSTEM_SECTION_NAME,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
        askAnswersFromResultText: function () { return askAnswersFromResultText.apply(null, arguments); },
        askQuestionsFromArguments: function () { return askQuestionsFromArguments.apply(null, arguments); },
        getAiEffort: getAiEffort,
        getAiModel: getAiModel,
        newId: newId,
        normalizeMessageTime: normalizeMessageTime,
        normalizeStoredUsage: normalizeStoredUsage,
        normalizeStoredUsageV5: normalizeStoredUsageV5,
        normalizeUsageFromResult: normalizeUsageFromResult,
        questionAnswerCopyText: function () { return questionAnswerCopyText.apply(null, arguments); },
      });
      var isHistoryObject = historyCore.isHistoryObject;
      var normalizeLlmFailure = historyCore.normalizeLlmFailure;
      var normalizeTurnEndCancelCause = historyCore.normalizeTurnEndCancelCause;
      var normalizeTurnEndReason = historyCore.normalizeTurnEndReason;
      var normalizeLegacyConversationEvents = historyCore.normalizeLegacyConversationEvents;
      var upgradeLegacyConversationEvents = historyCore.upgradeLegacyConversationEvents;
      var historyBlockText = historyCore.historyBlockText;
      var historySystemText = historyCore.historySystemText;
      var historyUserText = historyCore.historyUserText;
      var historySystemSectionSummary = historyCore.historySystemSectionSummary;
      var modelSwitchRouteLabel = historyCore.modelSwitchRouteLabel;
      var buildModelSwitchNotice = historyCore.buildModelSwitchNotice;
      var historyContextInjection = historyCore.historyContextInjection;
      var historyAssistantParts = historyCore.historyAssistantParts;
      var historyTiming = historyCore.historyTiming;
      var normalizeHistoryFinishReason = historyCore.normalizeHistoryFinishReason;
      var historyFinishReasonKind = historyCore.historyFinishReasonKind;
      var historySystemPrompt = historyCore.historySystemPrompt;
      var normalizeReplayState = historyCore.normalizeReplayState;
      var replayStateFromResult = historyCore.replayStateFromResult;
      var captureStreamMetadata = historyCore.captureStreamMetadata;
      var replayStateFromStreamMeta = historyCore.replayStateFromStreamMeta;
      var createAssistantHistoryData = historyCore.createAssistantHistoryData;
      var historyRequestConfig = historyCore.historyRequestConfig;
      var normalizeHistoryContentBlocks = historyCore.normalizeHistoryContentBlocks;
      var normalizeHistoryTextBlocks = historyCore.normalizeHistoryTextBlocks;
      var normalizeV5UserMessage = historyCore.normalizeV5UserMessage;
      var normalizeV5SystemMessage = historyCore.normalizeV5SystemMessage;
      var normalizeV5AssistantData = historyCore.normalizeV5AssistantData;
      var normalizeV5RequestHeader = historyCore.normalizeV5RequestHeader;
      var normalizeV5RequestContext = historyCore.normalizeV5RequestContext;
      var normalizeV5ModelSelection = historyCore.normalizeV5ModelSelection;
      var normalizeV5Retry = historyCore.normalizeV5Retry;
      var normalizeConversationEventsV5 = historyCore.normalizeConversationEventsV5;
      var upgradeV5UsageToV6 = historyCore.upgradeV5UsageToV6;
      var upgradeV5ProviderToV6 = historyCore.upgradeV5ProviderToV6;
      var upgradeV5SystemSourceToV6 = historyCore.upgradeV5SystemSourceToV6;
      var upgradeV5EventsToV6 = historyCore.upgradeV5EventsToV6;
      var normalizeV6UserMessage = historyCore.normalizeV6UserMessage;
      var normalizeV6SystemMessage = historyCore.normalizeV6SystemMessage;
      var normalizeV6AssistantData = historyCore.normalizeV6AssistantData;
      var normalizeV6RequestHeader = historyCore.normalizeV6RequestHeader;
      var normalizeV6ToolCall = historyCore.normalizeV6ToolCall;
      var normalizeV6ToolResult = historyCore.normalizeV6ToolResult;
      var normalizeV6Retry = historyCore.normalizeV6Retry;
      var normalizeConversationEvents = historyCore.normalizeConversationEvents;
      var deriveMessagesFromEvents = historyCore.deriveMessagesFromEvents;
      var buildRequestHistoryFromMessages = historyCore.buildRequestHistoryFromMessages;
      var appendConversationEvent = historyCore.appendConversationEvent;
      var nextConversationTurn = historyCore.nextConversationTurn;

      var historyStoreUi = window.ZBAIHistoryStore.create({
        DEFAULT_WORKSPACE_ID: DEFAULT_WORKSPACE_ID,
        HISTORY_IDB_NAME: HISTORY_IDB_NAME,
        HISTORY_IDB_RECORD_KEY: HISTORY_IDB_RECORD_KEY,
        HISTORY_IDB_STORE: HISTORY_IDB_STORE,
        HISTORY_IDB_VERSION: HISTORY_IDB_VERSION,
        HISTORY_KEY: HISTORY_KEY,
        HISTORY_V2_KEY: HISTORY_V2_KEY,
        HISTORY_V3_KEY: HISTORY_V3_KEY,
        HISTORY_V4_KEY: HISTORY_V4_KEY,
        HISTORY_V5_KEY: HISTORY_V5_KEY,
        HISTORY_VERSION: HISTORY_VERSION,
        LEGACY_COMPRESSED_PREFIX: LEGACY_COMPRESSED_PREFIX,
        LEGACY_HISTORY_KEY: LEGACY_HISTORY_KEY,
        chat: chat,
        deriveMessagesFromEvents: deriveMessagesFromEvents,
        isHistoryObject: isHistoryObject,
        makeTitle: makeTitle,
        normalizeConversationEvents: normalizeConversationEvents,
        normalizeConversationEventsV5: normalizeConversationEventsV5,
        normalizeLegacyConversationEvents: normalizeLegacyConversationEvents,
        normalizeMessageTime: normalizeMessageTime,
        normalizeStoredMessage: normalizeStoredMessage,
        showToast: showToast,
        title: title,
        upgradeLegacyConversationEvents: upgradeLegacyConversationEvents,
        upgradeV5EventsToV6: upgradeV5EventsToV6,
        getActiveWorkspaceId: function () { return activeWorkspaceId; },
        getConversations: function () { return conversations; },
        getWorkspaces: function () { return workspaces; },
        getViewOptions: function () { return viewOptions; }
      });
      var migrateLegacyConversationEvents = historyStoreUi.migrateLegacyConversationEvents;
      var checkIndexedDBUsable = historyStoreUi.checkIndexedDBUsable;
      var buildHistoryStorageRecord = historyStoreUi.buildHistoryStorageRecord;
      var expandHistoryStorageRecord = historyStoreUi.expandHistoryStorageRecord;
      var decodeCompressedHistoryStorage = historyStoreUi.decodeCompressedHistoryStorage;
      var readHistoryState = historyStoreUi.readHistoryState;
      var warnHistoryStorageFailure = historyStoreUi.warnHistoryStorageFailure;
      var saveHistoryRecordToLocalStorage = historyStoreUi.saveHistoryRecordToLocalStorage;
      var removeLegacyLocalHistoryRecords = historyStoreUi.removeLegacyLocalHistoryRecords;
      var removeAllLocalHistoryRecords = historyStoreUi.removeAllLocalHistoryRecords;
      var openHistoryDatabase = historyStoreUi.openHistoryDatabase;
      var readHistoryDatabaseRecord = historyStoreUi.readHistoryDatabaseRecord;
      var writeHistoryDatabaseRecord = historyStoreUi.writeHistoryDatabaseRecord;
      var extractIndexedDbHistoryRecord = historyStoreUi.extractIndexedDbHistoryRecord;
      var fallbackHistoryStorageToLocalStorage = historyStoreUi.fallbackHistoryStorageToLocalStorage;
      var queueHistoryRecordToIndexedDatabase = historyStoreUi.queueHistoryRecordToIndexedDatabase;
      var saveHistoryState = historyStoreUi.saveHistoryState;
      var loadHistoryStateForBoot = historyStoreUi.loadHistoryStateForBoot;

      function getWorkspace(id) {
        for (var i = 0; i < workspaces.length; i++) {
          if (workspaces[i].id === id) return workspaces[i];
        }
        return null;
      }

      function getActiveWorkspace() {
        return getWorkspace(activeWorkspaceId) || workspaces[0] || { id: DEFAULT_WORKSPACE_ID, name: '默认工作区' };
      }

      function getWorkspaceName(id) {
        var workspace = getWorkspace(id);
        return workspace ? workspace.name : '默认工作区';
      }

      function getActiveConversation() {
        for (var i = 0; i < conversations.length; i++) {
          if (conversations[i].id === chat.activeId) return conversations[i];
        }
        return null;
      }

      function getConversation(id) {
        for (var i = 0; i < conversations.length; i++) {
          if (conversations[i].id === id) return conversations[i];
        }
        return null;
      }

      function updateWorkspaceContext() {
        var workspace = getActiveWorkspace();
        if (contextTitle) contextTitle.textContent = workspace.name;
        if (workspacePickerBtn) workspacePickerBtn.title = workspace.name;
        if (contextTrigger) contextTrigger.setAttribute('aria-label', '当前工作区：' + workspace.name);
      }

      function isCurrentTurn(turn) {
        return !!turn && turn.generation === chat.generation;
      }

      function isNearBottom() {
        return !conversationScroll ||
          conversationScroll.scrollHeight - conversationScroll.scrollTop - conversationScroll.clientHeight < 120;
      }

      function updateBackToBottomButton() {
        if (!backToBottomBtn) return;
        var show = !!conversationScroll &&
          main.getAttribute('data-view') === 'chat' &&
          (activeSessionView === 'chat' || activeSessionView === 'trajectory') &&
          !isNearBottom();
        backToBottomBtn.hidden = !show;
      }

      function scrollToBottom() {
        if (conversationScroll) conversationScroll.scrollTop = conversationScroll.scrollHeight;
        updateBackToBottomButton();
      }

      function initBackToBottomControl() {
        if (!backToBottomBtn) return;
        backToBottomBtn.addEventListener('click', function () {
          if (!conversationScroll) return;
          if (activeSessionView === 'trajectory') {
            var conversation = getActiveConversation();
            if (conversation) {
              // 回到底部就是要看最新一轮；把尚未分页加载的轨迹一起补齐，再一次落到真正底部。
              trajectoryApi.showAll();
              renderTrajectoryView(conversation);
            }
          }
          conversationScroll.scrollTop = conversationScroll.scrollHeight;
          updateBackToBottomButton();
        });
        updateBackToBottomButton();
      }

      var stickyHeaderFrame = 0;

      function closestVerticalScroller(element) {
        var parent = element.parentElement;
        while (parent && parent !== document.documentElement) {
          var overflowY = getComputedStyle(parent).overflowY;
          if ((overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') && parent.clientHeight > 0) return parent;
          parent = parent.parentElement;
        }
        return conversationScroll || null;
      }

      function updateStickyHeaderStates() {
        stickyHeaderFrame = 0;
        document.querySelectorAll('.md-code-block.is-sticky-long').forEach(function (block) {
          var bar = block.querySelector(':scope > .md-code-bar');
          var scroller = closestVerticalScroller(block);
          if (!bar || !scroller) return;
          var view = scroller.getBoundingClientRect();
          var barRect = bar.getBoundingClientRect();
          var blockRect = block.getBoundingClientRect();
          var stuck = barRect.top <= view.top + 2 && blockRect.bottom > view.top + Math.max(1, barRect.height);
          bar.classList.toggle('is-sticky-active', stuck);
        });
        document.querySelectorAll('.reasoning-disclosure.is-sticky-long').forEach(function (disclosure) {
          var row = disclosure.querySelector(':scope > .reasoning-row');
          var scroller = closestVerticalScroller(disclosure);
          if (!row || !scroller) return;
          var view = scroller.getBoundingClientRect();
          var rowRect = row.getBoundingClientRect();
          var disclosureRect = disclosure.getBoundingClientRect();
          var stuck = rowRect.top <= view.top + 2 && disclosureRect.bottom > view.top + Math.max(1, rowRect.height);
          row.classList.toggle('is-sticky-active', stuck);
        });
      }

      function scheduleStickyHeaderStateUpdate() {
        if (stickyHeaderFrame) return;
        stickyHeaderFrame = requestAnimationFrame(updateStickyHeaderStates);
      }

      // DSH only needs CSS sticky because its opened header is always considered pinned. Here the
      // user asked for it only on genuinely long content, so measure against the nearest scroll
      // viewport. The active class switches only the masking fill: at rest long headers keep their
      // translucent fill; while pinned they cover content crossing under them.
      function refreshStickyDisclosures() {
        document.querySelectorAll('.md-code-block').forEach(function (block) {
          var bar = block.querySelector(':scope > .md-code-bar');
          var scroller = closestVerticalScroller(block);
          var isLong = !!(bar && scroller && block.getClientRects().length && block.offsetHeight > scroller.clientHeight);
          block.classList.toggle('is-sticky-long', isLong);
          if (!isLong && bar) bar.classList.remove('is-sticky-active');
        });
        // “已完成”这个 turn-process 头不能 sticky；旧版本可能给它留过状态类，顺手清掉。
        document.querySelectorAll('.assistant-process.is-sticky-long').forEach(function (host) {
          host.classList.remove('is-sticky-long');
          var oldSummary = host.querySelector(':scope > .turn-process');
          if (oldSummary) oldSummary.classList.remove('is-sticky-active');
        });
        document.querySelectorAll('.reasoning-disclosure').forEach(function (disclosure) {
          var row = disclosure.querySelector(':scope > .reasoning-row');
          var body = disclosure.querySelector(':scope > .reasoning-body');
          var scroller = closestVerticalScroller(disclosure);
          var expanded = !!(row && body && !row.hidden && !body.hidden);
          // 门槛只量这一条思维链（“思考”行 + 正文），而不是整个 assistant-process：
          // 别的注入/工具行再长也不能让短思维链的标题吸顶。
          var isLong = !!(expanded && scroller && disclosure.getClientRects().length && disclosure.offsetHeight > scroller.clientHeight);
          disclosure.classList.toggle('is-sticky-long', isLong);
          if (!isLong && row) row.classList.remove('is-sticky-active');
        });
        scheduleStickyHeaderStateUpdate();
      }

      function initStickyDisclosureHeaders() {
        if (conversationScroll) conversationScroll.addEventListener('scroll', scheduleStickyHeaderStateUpdate, { passive: true });
        window.addEventListener('resize', refreshStickyDisclosures);
        if (typeof ResizeObserver === 'function') {
          var stickyResizeObserver = new ResizeObserver(function () { refreshStickyDisclosures(); });
          if (thread) stickyResizeObserver.observe(thread);
          if (trajectoryView) stickyResizeObserver.observe(trajectoryView);
        }
        refreshStickyDisclosures();
      }

      if (backToBottomBtn) {
        window.addEventListener('resize', updateBackToBottomButton);
      }

      function renderAssistantBody(turn) {
        var stick = isNearBottom();
        turn.body.innerHTML = assistantMarkdown.renderMarkdown(turn.text);
        enhanceLazyMedia(turn.body);
        refreshStickyDisclosures();
        if (stick) scrollToBottom();
      }

      function scheduleAssistantRender(turn) {
        if (turn.renderScheduled) return;
        turn.renderScheduled = true;
        requestAnimationFrame(function () {
          turn.renderScheduled = false;
          if (!isCurrentTurn(turn)) return;
          renderAssistantBody(turn);
        });
      }

      function updateReasoningLabel(turn, elapsedMs) {
        var elapsed = typeof elapsedMs === 'number' ? elapsedMs : Date.now() - turn.startedAt;
        var seconds = Math.max(1, Math.round(elapsed / 1000));
        turn.reasoningRow.querySelector('.reasoning-label').textContent =
          turn.thinking ? '思考中…' : '已思考 ' + seconds + ' 秒';
      }

      function prepareAssistantProcessDetail(element, turnNumber) {
        var detail = element.querySelector('.assistant-process-detail');
        if (!detail) return null;
        if (!detail.id) detail.id = 'assistant-process-detail-' + (Number.isInteger(turnNumber) ? turnNumber : (++assistantProcessUid));
        return detail;
      }

      function setAssistantProcessExpanded(element, expanded) {
        var detail = prepareAssistantProcessDetail(element);
        var summary = element.querySelector('.turn-process');
        if (!detail || !summary) return;
        detail.hidden = !expanded;
        element.setAttribute('data-process-expanded', expanded ? 'true' : 'false');
        summary.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        var label = summary.querySelector('.turn-process-label');
        var summaryText = label ? label.textContent : summary.textContent;
        var action = expanded ? '收起' : '展开';
        summary.setAttribute('aria-label', summaryText + '，过程已' + (expanded ? '展开' : '折叠') + '，点击' + action);
        summary.title = '点击' + action + '本轮过程';
        refreshStickyDisclosures();
      }

      function wireAssistantProcessSummary(summary, element) {
        if (summary._processToggleWired) return;
        summary._processToggleWired = true;
        summary.addEventListener('click', function () {
          var detail = element.querySelector('.assistant-process-detail');
          if (!detail) return;
          setAssistantProcessExpanded(element, detail.hidden);
        });
      }

      function wireReasoningToggle(reasoningRow, reasoningBody, turn) {
        reasoningRow.addEventListener('click', function () {
          if (!turn.reasoningSeen) return;
          var open = reasoningBody.hidden;
          reasoningBody.hidden = !open;
          reasoningRow.setAttribute('aria-expanded', open ? 'true' : 'false');
          if (open) reasoningBody.textContent = turn.reasoning;
          refreshStickyDisclosures();
        });
      }

      function createAssistantTurn(inheritedTurn) {
        var element = assistantTemplate.cloneNode(true);
        element.setAttribute('data-status', 'running');
        element.setAttribute('aria-busy', 'true');
        var reasoningRow = element.querySelector('.reasoning-row');
        var reasoningBody = element.querySelector('.reasoning-body');
        var turn = {
          element: element,
          body: element.querySelector('.assistant-body'),
          reasoningRow: reasoningRow,
          reasoningBody: reasoningBody,
          retryStatus: element.querySelector('.turn-retry-status'),
          text: '',
          reasoning: '',
          reasoningSeen: false,
          thinking: false,
          startedAt: Date.now(),
          firstDeltaAt: null,
          reasoningStartedAt: null,
          reasoningEndedAt: null,
          // controller 管整轮（含多次重试和工具后的下一个 step），不会换新对象。
          controller: inheritedTurn && inheritedTurn.controller
            ? inheritedTurn.controller
            : (typeof window.AbortController === 'function' ? new window.AbortController() : null),
          stopRequested: inheritedTurn ? inheritedTurn.stopRequested === true : false,
          // 流式中断时 openAIChatStream 不会返回 result，只能靠途中攒下的这两个值落盘。
          streamMeta: null,
          streamUsage: null,
          generation: inheritedTurn ? inheritedTurn.generation : chat.generation,
          stepNumber: 1,
          renderScheduled: false
        };
        wireReasoningToggle(reasoningRow, reasoningBody, turn);
        return turn;
      }

      function createNextAssistantStep(previousTurn) {
        var nextTurn = createAssistantTurn(previousTurn);
        nextTurn.turnNumber = previousTurn.turnNumber;
        nextTurn.stepNumber = (previousTurn.stepNumber || 1) + 1;
        nextTurn.modelId = previousTurn.modelId || DEFAULT_AI_MODEL;
        var modelLabel = nextTurn.element.querySelector('.assistant-model');
        if (modelLabel) modelLabel.textContent = nextTurn.modelId;
        thread.appendChild(nextTurn.element);
        chat.turn = nextTurn;
        return nextTurn;
      }

      function setTurnRetryStatus(turn, text) {
        if (!turn.retryStatus) return;
        turn.retryStatus.textContent = text || '';
        turn.retryStatus.hidden = !text;
      }

      function resetAssistantAttempt(turn) {
        // 重试算新的 attempt：上一次的部分文字、思考、usage、元数据和计时都不能混进来。
        // controller/stopRequested 不在清理范围，取消的是整轮，不是只取消某次尝试。
        turn.text = '';
        turn.reasoning = '';
        turn.reasoningSeen = false;
        turn.thinking = false;
        turn.firstDeltaAt = null;
        turn.reasoningStartedAt = null;
        turn.reasoningEndedAt = null;
        turn.streamMeta = null;
        turn.streamUsage = null;
        turn.startedAt = Date.now();
        turn.body.innerHTML = '';
        turn.reasoningBody.textContent = '';
        turn.reasoningBody.hidden = true;
        turn.reasoningRow.hidden = true;
        turn.reasoningRow.setAttribute('aria-expanded', 'false');
        var reasoningLabel = turn.reasoningRow.querySelector('.reasoning-label');
        if (reasoningLabel) reasoningLabel.textContent = '';
        setTurnRetryStatus(turn, '');
      }

      function formatRetryDelay(delayMs) {
        if (delayMs < 1000) return Math.round(delayMs) + 'ms';
        return (delayMs / 1000).toFixed(delayMs % 1000 === 0 ? 0 : 1) + '秒';
      }

      var messageTools = window.ZBAIMessageTools.create({
        fallbackCopyText: fallbackCopyText,
        formatMessageClock: formatMessageClock,
        input: input,
        normalizeMessageTime: normalizeMessageTime,
        showToast: showToast,
      });
      var createMessageTime = messageTools.createMessageTime;
      var appendMessageTime = messageTools.appendMessageTime;
      var refreshMessageClocks = messageTools.refreshMessageClocks;
      var scheduleMessageClockRefresh = messageTools.scheduleMessageClockRefresh;
      var formatCompactTokens = messageTools.formatCompactTokens;
      var formatExactTokens = messageTools.formatExactTokens;
      var formatRunDuration = messageTools.formatRunDuration;
      var formatCacheHitPercent = messageTools.formatCacheHitPercent;
      var writeClipboardText = messageTools.writeClipboardText;
      var showCopiedState = messageTools.showCopiedState;
      var appendCopyAction = messageTools.appendCopyAction;
      var getCodeBlockText = messageTools.getCodeBlockText;
      var getCodeBlockExtension = messageTools.getCodeBlockExtension;
      var flashCodeAction = messageTools.flashCodeAction;
      var saveCodeBlock = messageTools.saveCodeBlock;

      var speechApi = window.ZBAISpeech.create({
        AI_TTS_VOICE: AI_TTS_VOICE,
        AI_TTS_FORMAT: AI_TTS_FORMAT,
        AI_TTS_SAMPLE_RATE: AI_TTS_SAMPLE_RATE,
        AI_TTS_BITS: AI_TTS_BITS,
        AI_TTS_CHANNELS: AI_TTS_CHANNELS,
        AI_TTS_MAX_BILLED_CHARS: AI_TTS_MAX_BILLED_CHARS,
        AI_TTS_CACHE_MAX_ENTRIES: AI_TTS_CACHE_MAX_ENTRIES,
        AI_TTS_CACHE_MAX_BYTES: AI_TTS_CACHE_MAX_BYTES,
        aiClientPromise: aiClientPromise,
        speechSupported: speechSupported,
        hydrateLazyAssistantBody: hydrateLazyAssistantBody,
        showToast: showToast,
      });
      var setSpeechButtonState = speechApi.setSpeechButtonState;
      var releaseSpeechResources = speechApi.releaseSpeechResources;
      var stopActiveSpeech = speechApi.stopActiveSpeech;
      var finishSpeech = speechApi.finishSpeech;
      var assistantSpeechText = speechApi.assistantSpeechText;
      var ttsBilledLength = speechApi.ttsBilledLength;
      var splitTextForSpeech = speechApi.splitTextForSpeech;
      var buildSpeechWav = speechApi.buildSpeechWav;
      var synthesizeSpeechAudio = speechApi.synthesizeSpeechAudio;
      var speechErrorMessage = speechApi.speechErrorMessage;
      var getCachedSpeechAudio = speechApi.getCachedSpeechAudio;
      var rememberSpeechAudio = speechApi.rememberSpeechAudio;
      var forgetCachedSpeechAudio = speechApi.forgetCachedSpeechAudio;
      var playSpeechBlob = speechApi.playSpeechBlob;
      var toggleReadAloud = speechApi.toggleReadAloud;

      function appendProcessDisclosure(container, options) {
        var wrapper = document.createElement('div');
        wrapper.className = 'process-injection';
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'process-row';
        row.setAttribute('aria-expanded', 'false');
        var iconId = options.icon === 'document' ? 'i-document' : (options.icon === 'question' ? 'i-question' : 'i-context');
        var iconClass = options.icon === 'document' || options.icon === 'question' ? 'icon' : 'icon context-injection-glyph';
        row.innerHTML = '<span class="process-leading"><svg class="' + iconClass + '" aria-hidden="true"><use href="#' +
          iconId + '"/></svg></span>';
        var title = document.createElement('span');
        title.className = 'process-title';
        title.textContent = options.title;
        row.appendChild(title);
        if (options.source) {
          var sourceSeparator = document.createElement('span');
          sourceSeparator.className = 'process-sep';
          sourceSeparator.setAttribute('aria-hidden', 'true');
          row.appendChild(sourceSeparator);
          var source = document.createElement('span');
          source.className = 'process-source';
          source.textContent = options.source;
          row.appendChild(source);
        }
        if (options.summary) {
          var summarySeparator = document.createElement('span');
          summarySeparator.className = 'process-sep';
          summarySeparator.setAttribute('aria-hidden', 'true');
          row.appendChild(summarySeparator);
          var summary = document.createElement('span');
          summary.className = 'process-summary';
          summary.textContent = options.summary;
          row.appendChild(summary);
        }
        var chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        chevron.setAttribute('class', 'icon process-chevron');
        chevron.setAttribute('aria-hidden', 'true');
        var chevronUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        chevronUse.setAttribute('href', '#i-chevron-right');
        chevron.appendChild(chevronUse);
        row.appendChild(chevron);
        var body = document.createElement('div');
        body.className = 'process-body';
        body.hidden = true;
        var pre = document.createElement('pre');
        body.appendChild(pre);
        row.addEventListener('click', function () {
          var open = body.hidden;
          body.hidden = !open;
          row.setAttribute('aria-expanded', open ? 'true' : 'false');
          // 过程正文不随历史恢复一次性写满 DOM；第一次展开时才落入 <pre>。
          if (open && !pre.textContent) pre.textContent = options.body || '';
          refreshStickyDisclosures();
        });
        wrapper.appendChild(row);
        wrapper.appendChild(body);
        wrapper._processOptions = options;
        container.appendChild(wrapper);
        return wrapper;
      }

      function renderAssistantInjections(element, promptInfo, contextInjections) {
        var host = element.querySelector('.assistant-process');
        if (!host) return;
        var detailHost = host.querySelector('.assistant-process-detail') || host;
        var injections = detailHost.querySelector('.process-injections');
        if (!injections) {
          injections = document.createElement('div');
          injections.className = 'process-injections';
          detailHost.insertBefore(injections, detailHost.firstChild);
        }
        injections.textContent = '';
        if (promptInfo && promptInfo.text) {
          appendProcessDisclosure(injections, {
            icon: 'document',
            title: promptInfo.update ? '系统提示词更新' : '系统提示词',
            summary: promptInfo.summary || '',
            body: promptInfo.text
          });
        }
        (contextInjections || []).forEach(function (contextInjection) {
          appendProcessDisclosure(injections, {
            icon: 'context',
            title: '上下文注入',
            source: contextInjection.sourceKind || '',
            summary: contextInjection.summary || '',
            body: contextInjection.content || ''
          });
        });
        if (!injections.childNodes.length) injections.remove();
      }

      var questionUI = window.ZBAIQuestionUI.create({
        isHistoryObject: isHistoryObject,
        assistantMarkdown: assistantMarkdown,
        enhanceLazyMedia: enhanceLazyMedia,
        questionCardHost: questionCardHost,
        composerHost: composerHost,
        isImeComposing: isImeComposing,
        closeModelPicker: closeModelPicker,
        closeUsagePopover: closeUsagePopover,
        closeWorkspacePicker: closeWorkspacePicker,
        syncSendState: syncSendState,
        resizeInput: resizeInput,
        renderComposerStats: renderComposerStats,
        appendProcessDisclosure: appendProcessDisclosure,
        appendMessageTime: appendMessageTime,
        appendCopyAction: appendCopyAction
      });
      var validateAskUserQuestionArguments = questionUI.validateAskUserQuestionArguments;
      var askQuestionsFromArguments = questionUI.askQuestionsFromArguments;
      var askAnswersFromResultText = questionUI.askAnswersFromResultText;
      var questionAnswerCopyText = questionUI.questionAnswerCopyText;
      var openQuestionCard = questionUI.openQuestionCard;
      var appendQuestionToolRow = questionUI.appendQuestionToolRow;
      var updateQuestionToolRow = questionUI.updateQuestionToolRow;
      var renderStoredToolCalls = questionUI.renderStoredToolCalls;
      var createQuestionAnswerBubble = questionUI.createQuestionAnswerBubble;

      function renderAssistantProcess(element, message, conversation) {
        var host = element.querySelector('.assistant-process');
        if (!host) return;
        var detail = prepareAssistantProcessDetail(element, message.turn);
        var terminal = message.turnStatus === 'completed' || message.turnStatus === 'error' || message.turnStatus === 'aborted';
        if (terminal) {
          var summary = host.querySelector('.turn-process');
          if (!summary) {
            summary = document.createElement('button');
            summary.type = 'button';
            summary.className = 'turn-process';
            host.insertBefore(summary, host.firstChild);
          }
          var hasDuration = typeof message.turnDurationMs === 'number';
          var summaryText;
          if (message.turnStatus === 'error') {
            summaryText = hasDuration
              ? '处理失败，用时 ' + formatRunDuration(Math.max(1000, message.turnDurationMs))
              : '处理失败';
          } else if (message.turnStatus === 'aborted') {
            summaryText = '已停止';
          } else {
            summaryText = hasDuration
              ? '已完成，用时 ' + formatRunDuration(Math.max(1000, message.turnDurationMs))
              : '已完成';
          }
          summary.textContent = '';
          var summaryLabel = document.createElement('span');
          summaryLabel.className = 'turn-process-label';
          summaryLabel.textContent = summaryText;
          var summaryChevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          summaryChevron.setAttribute('class', 'icon turn-process-chevron');
          summaryChevron.setAttribute('aria-hidden', 'true');
          var summaryChevronUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
          summaryChevronUse.setAttribute('href', '#i-chevron');
          summaryChevron.appendChild(summaryChevronUse);
          summary.appendChild(summaryLabel);
          summary.appendChild(summaryChevron);
          if (detail) summary.setAttribute('aria-controls', detail.id);
          wireAssistantProcessSummary(summary, element);
        }
        var promptInfo = message.systemPrompt
          ? { text: message.systemPrompt, update: message.systemPromptUpdate === true, summary: message.systemPromptSummary || '' }
          : null;
        var contextInjections = Array.isArray(message.contextInjections) ? message.contextInjections : [];
        if ((promptInfo || contextInjections.length) && !host.querySelector('.process-injections')) {
          renderAssistantInjections(element, promptInfo, contextInjections);
        }
        if (terminal) {
          // 停止不是普通完成：摘要不报耗时，只留“已停止”，也不折起来，用户得看得到自己停在哪一截。
          // 错误仍走下面原来的折叠失败摘要，两者别混成一种状态。
          setAssistantProcessExpanded(element, message.turnStatus === 'aborted');
          if (message.turnStatus === 'aborted') {
            summary.disabled = true;
            summary.setAttribute('aria-label', '已停止');
            summary.title = '已停止';
          }
        }
      }

      var usageUi = window.ZBAIUsageStats.create({
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        appendCopyAction: appendCopyAction,
        appendMessageTime: appendMessageTime,
        branchConversationAtTurn: branchConversationAtTurn,
        closeWorkspacePicker: closeWorkspacePicker,
        formatCacheHitPercent: formatCacheHitPercent,
        formatCompactTokens: formatCompactTokens,
        formatExactTokens: formatExactTokens,
        getActiveConversation: getActiveConversation,
        getAiModel: getAiModel,
        historySystemPrompt: historySystemPrompt,
        input: input,
        speechSupported: speechSupported,
        title: title,
        toggleReadAloud: toggleReadAloud,
        usageTotalTokens: usageTotalTokens,
        closeModelPicker: function (restoreFocus) { return closeModelPicker(restoreFocus); }
      });
      var positionUsagePopover = usageUi.positionUsagePopover;
      var closeUsagePopover = usageUi.closeUsagePopover;
      var appendUsageDetail = usageUi.appendUsageDetail;
      var openUsagePopover = usageUi.openUsagePopover;
      var showStatPopover = usageUi.showStatPopover;
      var toggleUsagePopover = usageUi.toggleUsagePopover;
      var attachAssistantFooter = usageUi.attachAssistantFooter;
      var formatTokensPerSecond = usageUi.formatTokensPerSecond;
      var formatCompactDuration = usageUi.formatCompactDuration;
      var getStoredSystemPrompt = usageUi.getStoredSystemPrompt;
      var getConversationStats = usageUi.getConversationStats;
      var estimateContextWeight = usageUi.estimateContextWeight;
      var getContextStats = usageUi.getContextStats;
      var setComposerStatReading = usageUi.setComposerStatReading;
      var createComposerStatButton = usageUi.createComposerStatButton;
      var createComposerStatPanel = usageUi.createComposerStatPanel;
      var openComposerActivityPopover = usageUi.openComposerActivityPopover;
      var openComposerUsagePopover = usageUi.openComposerUsagePopover;
      var openContextStatsPopover = usageUi.openContextStatsPopover;
      var toggleComposerStat = usageUi.toggleComposerStat;
      var renderComposerStats = usageUi.renderComposerStats;

      var effortSliderApi = window.ZBAIEffortSlider.create({
        efforts: AI_REASONING_EFFORTS,
        aiPreferences: aiPreferences,
        chat: chat,
        applyReasoningEffort: function (id) { applyReasoningEffort(id); },
        refreshTrigger: function () { updateModelPickerTrigger(); },
        refreshPanel: function () { updateModelPickerPanel(); }
      });
      var createCodexEffortSlider = effortSliderApi.create;
      var codexEffortIndex = effortSliderApi.effortIndex;
      var codexPctFromIndex = effortSliderApi.pctFromIndex;
      var paintCodexEffort = effortSliderApi.paint;
      var codexValueColorFor = effortSliderApi.valueColor;

      var transcriptUi = window.ZBAITranscriptUI.create({
        AI_MESSAGE_RENDER_BATCH: AI_MESSAGE_RENDER_BATCH,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        appendCopyAction: appendCopyAction,
        appendMessageTime: appendMessageTime,
        // 同一装配顺序：报错气泡 helper 也来自稍后装配的会话侧栏，必须延迟读取。
        appendTurnErrorBox: function () { return appendTurnErrorBox.apply(null, arguments); },
        // 会话侧栏模块在 transcriptUi 之后装配；经延迟桥接读取其导出的 applyConversationView。
        applyConversationView: function () { return applyConversationView(); },
        // 会话侧栏在 transcriptUi 之后装配，列表项动作必须经延迟桥接调用。
        applyViewOption: function () { return applyViewOption.apply(null, arguments); },
        assistantMarkdown: assistantMarkdown,
        assistantTemplate: assistantTemplate,
        attachAssistantFooter: attachAssistantFooter,
        chat: chat,
        closeUsagePopover: closeUsagePopover,
        conversationScroll: conversationScroll,
        createQuestionAnswerBubble: createQuestionAnswerBubble,
        formatRelativeTime: formatRelativeTime,
        getWorkspaceName: getWorkspaceName,
        openConversation: function () { return openConversation.apply(null, arguments); },
        openSessionActionsMenu: function () { return openSessionActionsMenu.apply(null, arguments); },
        refreshStickyDisclosures: refreshStickyDisclosures,
        renderAssistantProcess: renderAssistantProcess,
        renderComposerStats: renderComposerStats,
        renderStoredToolCalls: renderStoredToolCalls,
        scrollToBottom: scrollToBottom,
        sessionActionsMenu: sessionActionsMenu,
        sessionList: sessionList,
        setView: setView,
        stopActiveSpeech: stopActiveSpeech,
        thread: thread,
        toggleArchived: function () { return toggleArchived.apply(null, arguments); },
        toggleConversationPin: function () { return toggleConversationPin.apply(null, arguments); },
        toggleSessionActionsMenu: function () { return toggleSessionActionsMenu.apply(null, arguments); },
        updateBackToBottomButton: updateBackToBottomButton,
        updateWorkspaceContext: updateWorkspaceContext,
        wireReasoningToggle: wireReasoningToggle,
        syncTrajectoryConversation: function (conversation) { return syncTrajectoryConversation(conversation); },
        getViewOptions: function () { return viewOptions; },
        getWorkspaces: function () { return workspaces; }
      });
      var createUserTurn = transcriptUi.createUserTurn;
      var enhanceLazyMedia = transcriptUi.enhanceLazyMedia;
      var hydrateLazyAssistantBody = transcriptUi.hydrateLazyAssistantBody;
      var registerLazyAssistantBody = transcriptUi.registerLazyAssistantBody;
      var resetLazyContentObserver = transcriptUi.resetLazyContentObserver;
      var renderStoredAssistant = transcriptUi.renderStoredAssistant;
      var createConversationMessageElement = transcriptUi.createConversationMessageElement;
      var updateThreadLoadEarlierLabel = transcriptUi.updateThreadLoadEarlierLabel;
      var disconnectThreadLoadEarlierObserver = transcriptUi.disconnectThreadLoadEarlierObserver;
      var observeThreadLoadEarlier = transcriptUi.observeThreadLoadEarlier;
      var createThreadLoadEarlierButton = transcriptUi.createThreadLoadEarlierButton;
      var loadEarlierConversationMessages = transcriptUi.loadEarlierConversationMessages;
      var renderConversation = transcriptUi.renderConversation;
      var conversationMatchesSearch = transcriptUi.conversationMatchesSearch;
      var orderedConversations = transcriptUi.orderedConversations;
      var appendEmptySessions = transcriptUi.appendEmptySessions;
      var workspaceTreeIndent = transcriptUi.workspaceTreeIndent;
      var appendSessionButton = transcriptUi.appendSessionButton;
      var matchesArchivedFilter = transcriptUi.matchesArchivedFilter;
      var getWorkspaceChildren = transcriptUi.getWorkspaceChildren;
      var subtreeHasMatches = transcriptUi.subtreeHasMatches;

      var sessionExport = null;
      var formatConversationMarkdown = null;
      var formatSessionJsonl = null;
      var buildSessionArchive = null;
      var sessionSidebar = window.ZBAISessionSidebar.create({
        AI_SESSION_LOG_TIPS: AI_SESSION_LOG_TIPS,
        AI_TRAJECTORY_TURN_BATCH: AI_TRAJECTORY_TURN_BATCH,
        AI_VERSION: AI_VERSION,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
        HISTORY_VERSION: HISTORY_VERSION,
        TRAJECTORY_INSPECTOR_TABS: TRAJECTORY_INSPECTOR_TABS,
        TRAJECTORY_JSON_CHILD_BATCH: TRAJECTORY_JSON_CHILD_BATCH,
        UNCATEGORIZED_WORKSPACE_ID: UNCATEGORIZED_WORKSPACE_ID,
        aiPreferences: aiPreferences,
        appShell: appShell,
        appendConversationEvent: appendConversationEvent,
        appendEmptySessions: appendEmptySessions,
        appendSessionButton: appendSessionButton,
        appendTrajectoryFact: appendTrajectoryFact,
        appendTrajectoryHighlighted: appendTrajectoryHighlighted,
        appendTrajectoryJsonTree: appendTrajectoryJsonTree,
        appendTrajectoryLoadMore: appendTrajectoryLoadMore,
        appendTurnErrorBox: appendTurnErrorBox,
        assistantMarkdown: assistantMarkdown,
        blockWhileBusy: blockWhileBusy,
        buildSessionArchive: buildSessionArchive,
        buildTrajectoryTurns: buildTrajectoryTurns,
        chat: chat,
        closeMobileSidebar: closeMobileSidebar,
        closeModelPicker: function (restoreFocus) { return closeModelPicker(restoreFocus); },
        closeTrajectoryInspector: closeTrajectoryInspector,
        closeUsagePopover: closeUsagePopover,
        conversationMatchesSearch: conversationMatchesSearch,
        conversationMoreBtn: conversationMoreBtn,
        conversationMoreMenu: conversationMoreMenu,
        conversationScroll: conversationScroll,
        conversations: conversations,
        createAssistantHistoryData: createAssistantHistoryData,
        deriveMessagesFromEvents: deriveMessagesFromEvents,
        disconnectThreadLoadEarlierObserver: disconnectThreadLoadEarlierObserver,
        disconnectTrajectoryLoadObserver: disconnectTrajectoryLoadObserver,
        enhanceLazyMedia: enhanceLazyMedia,
        errorFailureRecord: errorFailureRecord,
        findTrajectoryRowButton: findTrajectoryRowButton,
        finishTurn: finishTurn,
        formatCompactDuration: formatCompactDuration,
        formatCompactTokens: formatCompactTokens,
        formatConversationMarkdown: formatConversationMarkdown,
        formatExactTokens: formatExactTokens,
        formatSessionJsonl: formatSessionJsonl,
        formatTokensPerSecond: formatTokensPerSecond,
        formatTrajectoryClock: formatTrajectoryClock,
        formatTrajectoryDateTime: formatTrajectoryDateTime,
        formatTrajectoryDuration: formatTrajectoryDuration,
        getActiveConversation: getActiveConversation,
        getAiEffort: getAiEffort,
        getAiModel: getAiModel,
        getConversation: getConversation,
        getWorkspace: getWorkspace,
        getWorkspaceChildren: getWorkspaceChildren,
        historyAssistantParts: historyAssistantParts,
        historyBlockText: historyBlockText,
        historyRequestConfig: historyRequestConfig,
        historySystemText: historySystemText,
        historyTiming: historyTiming,
        historyUserText: historyUserText,
        input: input,
        isHistoryObject: isHistoryObject,
        isImeComposing: isImeComposing,
        isNearBottom: isNearBottom,
        main: main,
        matchesArchivedFilter: matchesArchivedFilter,
        newId: newId,
        normalizeLlmFailure: normalizeLlmFailure,
        normalizeTurnError: normalizeTurnError,
        observeTrajectoryLoadMore: observeTrajectoryLoadMore,
        orderedConversations: orderedConversations,
        recordFailedTurn: recordFailedTurn,
        recordStoppedTurn: recordStoppedTurn,
        refreshStickyDisclosures: refreshStickyDisclosures,
        renderComposerStats: renderComposerStats,
        renderConversation: renderConversation,
        renderTrajectoryInspector: renderTrajectoryInspector,
        renderTrajectoryView: renderTrajectoryView,
        replayStateFromStreamMeta: replayStateFromStreamMeta,
        resetLazyContentObserver: resetLazyContentObserver,
        saveAiPreferences: saveAiPreferences,
        saveHistoryState: saveHistoryState,
        scrollToBottom: scrollToBottom,
        sessionActionsMenu: sessionActionsMenu,
        sessionExport: sessionExport,
        sessionList: sessionList,
        sessionSearchBtn: sessionSearchBtn,
        sessionSearchInput: sessionSearchInput,
        sessionTabs: sessionTabs,
        setTrajectoryInspectorTab: setTrajectoryInspectorTab,
        setTrajectoryTurnCollapsed: setTrajectoryTurnCollapsed,
        setView: setView,
        showToast: showToast,
        showTurnError: showTurnError,
        stopActiveSpeech: stopActiveSpeech,
        stoppedGenerationError: stoppedGenerationError,
        subtreeHasMatches: subtreeHasMatches,
        syncAiFontSize: syncAiFontSize,
        syncSendState: syncSendState,
        syncTrajectoryConversation: syncTrajectoryConversation,
        thread: thread,
        title: title,
        toggleTrajectoryRow: toggleTrajectoryRow,
        trajectoryApi: trajectoryApi,
        trajectoryPreview: trajectoryPreview,
        trajectoryRawRecord: trajectoryRawRecord,
        trajectoryRowMatches: trajectoryRowMatches,
        trajectoryUsageMeta: trajectoryUsageMeta,
        trajectoryView: trajectoryView,
        turnLifecycle: turnLifecycle,
        updateBackToBottomButton: updateBackToBottomButton,
        updateTrajectoryCollapseButton: updateTrajectoryCollapseButton,
        updateWorkspaceContext: updateWorkspaceContext,
        usageTotalTokens: usageTotalTokens,
        viewOptions: viewOptions,
        viewOptionsBtn: viewOptionsBtn,
        viewOptionsMenu: viewOptionsMenu,
        waitForTurnDelay: waitForTurnDelay,
        workspaceActionsMenu: workspaceActionsMenu,
        workspaceHead: workspaceHead,
        workspacePickerBtn: workspacePickerBtn,
        workspacePickerMenu: workspacePickerMenu,
        workspaceSearch: workspaceSearch,
        workspaceSectionLabel: workspaceSectionLabel,
        workspaceTreeIndent: workspaceTreeIndent,
        writeClipboardText: writeClipboardText,
        getActiveSessionView: function () { return activeSessionView; },
        setActiveSessionView: function (value) { activeSessionView = value; },
        getActiveWorkspaceId: function () { return activeWorkspaceId; },
        setActiveWorkspaceId: function (value) { activeWorkspaceId = value; },
        getSearchOpen: function () { return searchOpen; },
        setSearchOpen: function (value) { searchOpen = value; },
        getSearchQuery: function () { return searchQuery; },
        setSearchQuery: function (value) { searchQuery = value; },
        getSessionActionsTargetId: function () { return sessionActionsTargetId; },
        setSessionActionsTargetId: function (value) { sessionActionsTargetId = value; },
        getSessionActionsTrigger: function () { return sessionActionsTrigger; },
        setSessionActionsTrigger: function (value) { sessionActionsTrigger = value; },
        getWorkspaceActionsTargetId: function () { return workspaceActionsTargetId; },
        setWorkspaceActionsTargetId: function (value) { workspaceActionsTargetId = value; },
        getWorkspaceActionsTrigger: function () { return workspaceActionsTrigger; },
        setWorkspaceActionsTrigger: function (value) { workspaceActionsTrigger = value; },
        getConversations: function () { return conversations; },
        getWorkspaces: function () { return workspaces; },
        setWorkspaces: function (value) { workspaces = value; }
      });
      var closeWorkspaceActionsMenu = sessionSidebar.closeWorkspaceActionsMenu;
      var positionWorkspaceActionsMenu = sessionSidebar.positionWorkspaceActionsMenu;
      var getWorkspaceActionMenuItems = sessionSidebar.getWorkspaceActionMenuItems;
      var openWorkspaceActionsMenu = sessionSidebar.openWorkspaceActionsMenu;
      var toggleWorkspaceActionsMenu = sessionSidebar.toggleWorkspaceActionsMenu;
      var getWorkspacePickerMenuItems = sessionSidebar.getWorkspacePickerMenuItems;
      var positionWorkspacePickerMenu = sessionSidebar.positionWorkspacePickerMenu;
      var workspacePickerDepth = sessionSidebar.workspacePickerDepth;
      var renderWorkspacePickerMenu = sessionSidebar.renderWorkspacePickerMenu;
      var closeWorkspacePicker = sessionSidebar.closeWorkspacePicker;
      var openWorkspacePicker = sessionSidebar.openWorkspacePicker;
      var syncSessionTabsState = sessionSidebar.syncSessionTabsState;
      var applyConversationView = sessionSidebar.applyConversationView;
      var setConversationView = sessionSidebar.setConversationView;
      var closeSessionActionsMenu = sessionSidebar.closeSessionActionsMenu;
      var positionSessionActionsMenu = sessionSidebar.positionSessionActionsMenu;
      var getSessionActionMenuItems = sessionSidebar.getSessionActionMenuItems;
      var renderSessionActionsMenu = sessionSidebar.renderSessionActionsMenu;
      var openSessionActionsMenu = sessionSidebar.openSessionActionsMenu;
      var toggleSessionActionsMenu = sessionSidebar.toggleSessionActionsMenu;
      var closeConversationMoreMenu = sessionSidebar.closeConversationMoreMenu;
      var positionConversationMoreMenu = sessionSidebar.positionConversationMoreMenu;
      var getConversationMoreMenuItems = sessionSidebar.getConversationMoreMenuItems;
      var openConversationMoreMenu = sessionSidebar.openConversationMoreMenu;
      var toggleConversationMoreMenu = sessionSidebar.toggleConversationMoreMenu;
      var appendWorkspaceHeading = sessionSidebar.appendWorkspaceHeading;
      var renderSessionList = sessionSidebar.renderSessionList;
      var renderViewOptionsMenu = sessionSidebar.renderViewOptionsMenu;
      var closeViewOptions = sessionSidebar.closeViewOptions;
      var toggleViewOptions = sessionSidebar.toggleViewOptions;
      var openSearch = sessionSidebar.openSearch;
      var closeSearch = sessionSidebar.closeSearch;
      var applyViewOption = sessionSidebar.applyViewOption;
      var showWelcome = sessionSidebar.showWelcome;
      var openConversation = sessionSidebar.openConversation;
      var startSessionInWorkspace = sessionSidebar.startSessionInWorkspace;
      var toggleWorkspace = sessionSidebar.toggleWorkspace;
      var toggleArchived = sessionSidebar.toggleArchived;
      var deleteConversation = sessionSidebar.deleteConversation;
      var archiveWorkspaceSessions = sessionSidebar.archiveWorkspaceSessions;
      var renameConversation = sessionSidebar.renameConversation;
      var toggleConversationPin = sessionSidebar.toggleConversationPin;
      var toggleConversationUnread = sessionSidebar.toggleConversationUnread;
      var incrementedForkTitle = sessionSidebar.incrementedForkTitle;
      var nextForkTitle = sessionSidebar.nextForkTitle;
      var addForkedConversation = sessionSidebar.addForkedConversation;
      var forkConversation = sessionSidebar.forkConversation;
      var branchConversationAtTurn = sessionSidebar.branchConversationAtTurn;
      var fallbackCopyText = sessionSidebar.fallbackCopyText;
      var copyConversationId = sessionSidebar.copyConversationId;
      var copyConversationMarkdown = sessionSidebar.copyConversationMarkdown;
      var triggerBlobDownload = sessionSidebar.triggerBlobDownload;
      var exportConversationLog = sessionSidebar.exportConversationLog;
      var createWorkspace = sessionSidebar.createWorkspace;
      var renameWorkspace = sessionSidebar.renameWorkspace;
      var deleteWorkspace = sessionSidebar.deleteWorkspace;
      var trajectoryApi = sessionSidebar.trajectoryApi;
      var turnLifecycle = sessionSidebar.turnLifecycle;
      var sessionExport = sessionSidebar.sessionExport;
      var formatConversationMarkdown = sessionSidebar.formatConversationMarkdown;
      var formatSessionJsonl = sessionSidebar.formatSessionJsonl;
      var buildSessionArchive = sessionSidebar.buildSessionArchive;
      var formatTrajectoryClock = sessionSidebar.formatTrajectoryClock;
      var trajectoryPreview = sessionSidebar.trajectoryPreview;
      var trajectoryUsageMeta = sessionSidebar.trajectoryUsageMeta;
      var buildTrajectoryTurns = sessionSidebar.buildTrajectoryTurns;
      var trajectoryRowMatches = sessionSidebar.trajectoryRowMatches;
      var updateTrajectoryCollapseButton = sessionSidebar.updateTrajectoryCollapseButton;
      var setTrajectoryTurnCollapsed = sessionSidebar.setTrajectoryTurnCollapsed;
      var formatTrajectoryDateTime = sessionSidebar.formatTrajectoryDateTime;
      var formatTrajectoryDuration = sessionSidebar.formatTrajectoryDuration;
      var findTrajectoryRowButton = sessionSidebar.findTrajectoryRowButton;
      var toggleTrajectoryRow = sessionSidebar.toggleTrajectoryRow;
      var setTrajectoryInspectorTab = sessionSidebar.setTrajectoryInspectorTab;
      var closeTrajectoryInspector = sessionSidebar.closeTrajectoryInspector;
      var appendTrajectoryHighlighted = sessionSidebar.appendTrajectoryHighlighted;
      var trajectoryRawRecord = sessionSidebar.trajectoryRawRecord;
      var appendTrajectoryJsonTree = sessionSidebar.appendTrajectoryJsonTree;
      var appendTrajectoryFact = sessionSidebar.appendTrajectoryFact;
      var renderTrajectoryInspector = sessionSidebar.renderTrajectoryInspector;
      var disconnectTrajectoryLoadObserver = sessionSidebar.disconnectTrajectoryLoadObserver;
      var observeTrajectoryLoadMore = sessionSidebar.observeTrajectoryLoadMore;
      var appendTrajectoryLoadMore = sessionSidebar.appendTrajectoryLoadMore;
      var renderTrajectoryView = sessionSidebar.renderTrajectoryView;
      var TRAJECTORY_INSPECTOR_TABS = sessionSidebar.TRAJECTORY_INSPECTOR_TABS;
      var syncTrajectoryConversation = sessionSidebar.syncTrajectoryConversation;
      var normalizeTurnError = sessionSidebar.normalizeTurnError;
      var appendTurnErrorBox = sessionSidebar.appendTurnErrorBox;
      var showTurnError = sessionSidebar.showTurnError;
      var finishTurn = sessionSidebar.finishTurn;
      var errorFailureRecord = sessionSidebar.errorFailureRecord;
      var recordFailedTurn = sessionSidebar.recordFailedTurn;
      var stoppedGenerationError = sessionSidebar.stoppedGenerationError;
      var recordStoppedTurn = sessionSidebar.recordStoppedTurn;
      var waitForTurnDelay = sessionSidebar.waitForTurnDelay;

      var modelPickerApi = window.ZBAIModelPicker.create({
        AI_MODELS: AI_MODELS,
        AI_PROVIDER: AI_PROVIDER,
        AI_REASONING_EFFORTS: AI_REASONING_EFFORTS,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
        aiPreferences: aiPreferences,
        appendConversationEvent: appendConversationEvent,
        chat: chat,
        closeUsagePopover: closeUsagePopover,
        closeWorkspacePicker: closeWorkspacePicker,
        codexEffortIndex: codexEffortIndex,
        codexPctFromIndex: codexPctFromIndex,
        codexValueColorFor: codexValueColorFor,
        conversationScroll: conversationScroll,
        createCodexEffortSlider: createCodexEffortSlider,
        getActiveConversation: getActiveConversation,
        getAiEffort: getAiEffort,
        getAiModel: getAiModel,
        isImeComposing: isImeComposing,
        modelPickerBtn: modelPickerBtn,
        paintCodexEffort: paintCodexEffort,
        renderComposerStats: renderComposerStats,
        renderSessionList: renderSessionList,
        renderTrajectoryView: renderTrajectoryView,
        saveAiPreferences: saveAiPreferences,
        saveHistoryState: saveHistoryState,
        updateBackToBottomButton: updateBackToBottomButton,
        isTrajectoryActive: function () { return activeSessionView === 'trajectory'; },
        getUsagePopover: function () { return usageUi.getPopover(); },
        getUsagePopoverTrigger: function () { return usageUi.getTrigger(); }
      });
      var updateModelPickerTrigger = modelPickerApi.updateModelPickerTrigger;
      var syncModelControlsState = modelPickerApi.syncModelControlsState;
      var updateModelPickerPanel = modelPickerApi.updateModelPickerPanel;
      var applyModelSelection = modelPickerApi.applyModelSelection;
      var applyReasoningEffort = modelPickerApi.applyReasoningEffort;
      var positionModelPicker = modelPickerApi.positionModelPicker;
      var closeModelPicker = modelPickerApi.closeModelPicker;
      var showModelPickerPane = modelPickerApi.showModelPickerPane;
      var openModelPicker = modelPickerApi.openModelPicker;

      var generation = window.ZBAIGeneration.create({
        AI_MAX_TOOL_STEPS: AI_MAX_TOOL_STEPS,
        AI_PROVIDER: AI_PROVIDER,
        AI_RETRYABLE_CODES: AI_RETRYABLE_CODES,
        AI_RETRY_INITIAL_DELAY_MS: AI_RETRY_INITIAL_DELAY_MS,
        AI_RETRY_JITTER_RATIO: AI_RETRY_JITTER_RATIO,
        AI_RETRY_MAX_DELAY_MS: AI_RETRY_MAX_DELAY_MS,
        AI_RETRY_MAX_RETRIES: AI_RETRY_MAX_RETRIES,
        STALE_REQUEST: STALE_REQUEST,
        aiClientPromise: aiClientPromise,
        appendConversationEvent: appendConversationEvent,
        appendQuestionToolRow: appendQuestionToolRow,
        attachAssistantFooter: attachAssistantFooter,
        buildAIRequestOptions: buildAIRequestOptions,
        buildRequestHistoryFromMessages: buildRequestHistoryFromMessages,
        captureStreamMetadata: captureStreamMetadata,
        createAssistantHistoryData: createAssistantHistoryData,
        createNextAssistantStep: createNextAssistantStep,
        createQuestionAnswerBubble: createQuestionAnswerBubble,
        errorFailureRecord: errorFailureRecord,
        finishTurn: finishTurn,
        formatRetryDelay: formatRetryDelay,
        isCurrentTurn: isCurrentTurn,
        isNearBottom: isNearBottom,
        newId: newId,
        normalizeTurnError: normalizeTurnError,
        normalizeUsageFromResult: normalizeUsageFromResult,
        openQuestionCard: openQuestionCard,
        recordFailedTurn: recordFailedTurn,
        recordStoppedTurn: recordStoppedTurn,
        renderAssistantBody: renderAssistantBody,
        renderAssistantProcess: renderAssistantProcess,
        renderConversation: renderConversation,
        renderTrajectoryView: renderTrajectoryView,
        replayStateFromResult: replayStateFromResult,
        resetAssistantAttempt: resetAssistantAttempt,
        saveHistoryState: saveHistoryState,
        scheduleAssistantRender: scheduleAssistantRender,
        scrollToBottom: scrollToBottom,
        setTurnRetryStatus: setTurnRetryStatus,
        showToast: showToast,
        showTurnError: showTurnError,
        stoppedGenerationError: stoppedGenerationError,
        thread: thread,
        updateQuestionToolRow: updateQuestionToolRow,
        updateReasoningLabel: updateReasoningLabel,
        validateAskUserQuestionArguments: validateAskUserQuestionArguments,
        waitForTurnDelay: waitForTurnDelay,
        isTrajectoryActive: function () { return activeSessionView === 'trajectory'; }
      });
      var startResponse = generation.startResponse;

      var appEvents = window.ZBAIBootstrap.create({
        AI_MAX_TOKENS: AI_MAX_TOKENS,
        AI_PROVIDER: AI_PROVIDER,
        AI_SYSTEM_SECTION_NAME: AI_SYSTEM_SECTION_NAME,
        ASK_USER_QUESTION_SCHEMA: ASK_USER_QUESTION_SCHEMA,
        DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
        DEFAULT_AI_REASONING_EFFORT: DEFAULT_AI_REASONING_EFFORT,
        aiPreferences: aiPreferences,
        appendConversationEvent: appendConversationEvent,
        applyViewOption: applyViewOption,
        archiveWorkspaceSessions: archiveWorkspaceSessions,
        assistantTemplate: assistantTemplate,
        buildAiSystemPrompt: buildAiSystemPrompt,
        buildHistoryStorageRecord: buildHistoryStorageRecord,
        buildModelSwitchNotice: buildModelSwitchNotice,
        buildRequestHistoryFromMessages: buildRequestHistoryFromMessages,
        chat: chat,
        closeModelPicker: closeModelPicker,
        closeSearch: closeSearch,
        closeSessionActionsMenu: closeSessionActionsMenu,
        closeViewOptions: closeViewOptions,
        closeWorkspaceActionsMenu: closeWorkspaceActionsMenu,
        closeWorkspacePicker: closeWorkspacePicker,
        copyConversationId: copyConversationId,
        createAssistantTurn: createAssistantTurn,
        createUserTurn: createUserTurn,
        createWorkspace: createWorkspace,
        deleteConversation: deleteConversation,
        deleteWorkspace: deleteWorkspace,
        exportConversationLog: exportConversationLog,
        fallbackHistoryStorageToLocalStorage: fallbackHistoryStorageToLocalStorage,
        forkConversation: forkConversation,
        form: form,
        getActiveConversation: getActiveConversation,
        getAiEffort: getAiEffort,
        getAiModel: getAiModel,
        getSessionActionMenuItems: getSessionActionMenuItems,
        getWorkspaceActionMenuItems: getWorkspaceActionMenuItems,
        historyRequestConfig: historyRequestConfig,
        historyStoreUi: historyStoreUi,
        historySystemPrompt: historySystemPrompt,
        initAiFontSizeControl: initAiFontSizeControl,
        initBackToBottomControl: initBackToBottomControl,
        initConversationWidthControls: initConversationWidthControls,
        initSidebarWidthControls: initSidebarWidthControls,
        initStickyDisclosureHeaders: initStickyDisclosureHeaders,
        input: input,
        isImeComposing: isImeComposing,
        loadHistoryStateForBoot: loadHistoryStateForBoot,
        makeTitle: makeTitle,
        newId: newId,
        nextConversationTurn: nextConversationTurn,
        openSearch: openSearch,
        refreshMessageClocks: refreshMessageClocks,
        removeAllLocalHistoryRecords: removeAllLocalHistoryRecords,
        removeLegacyLocalHistoryRecords: removeLegacyLocalHistoryRecords,
        renameConversation: renameConversation,
        renameWorkspace: renameWorkspace,
        renderAssistantInjections: renderAssistantInjections,
        renderComposerStats: renderComposerStats,
        renderConversation: renderConversation,
        renderSessionList: renderSessionList,
        renderTrajectoryView: renderTrajectoryView,
        renderViewOptionsMenu: renderViewOptionsMenu,
        resizeInput: resizeInput,
        saveAiPreferences: saveAiPreferences,
        saveHistoryState: saveHistoryState,
        scheduleMessageClockRefresh: scheduleMessageClockRefresh,
        scrollToBottom: scrollToBottom,
        sendBtn: sendBtn,
        sessionActionsMenu: sessionActionsMenu,
        sessionActionsTargetId: sessionActionsTargetId,
        sessionActionsTrigger: sessionActionsTrigger,
        sessionList: sessionList,
        sessionSearchBtn: sessionSearchBtn,
        sessionSearchClear: sessionSearchClear,
        sessionSearchInput: sessionSearchInput,
        setView: setView,
        showToast: showToast,
        showWelcome: showWelcome,
        startResponse: startResponse,
        startSessionInWorkspace: startSessionInWorkspace,
        stopBtn: stopBtn,
        stopGeneration: stopGeneration,
        syncSendState: syncSendState,
        syncSessionTabsState: syncSessionTabsState,
        syncTrajectoryConversation: syncTrajectoryConversation,
        thread: thread,
        title: title,
        toggleArchived: toggleArchived,
        toggleConversationPin: toggleConversationPin,
        toggleConversationUnread: toggleConversationUnread,
        toggleViewOptions: toggleViewOptions,
        trajectoryApi: trajectoryApi,
        updateModelPickerTrigger: updateModelPickerTrigger,
        updateWorkspaceContext: updateWorkspaceContext,
        viewOptionsBtn: viewOptionsBtn,
        viewOptionsMenu: viewOptionsMenu,
        workspaceActionsMenu: workspaceActionsMenu,
        workspaceActionsTargetId: workspaceActionsTargetId,
        workspaceActionsTrigger: workspaceActionsTrigger,
        writeHistoryDatabaseRecord: writeHistoryDatabaseRecord,
        getActiveWorkspaceId: function () { return activeWorkspaceId; },
        setActiveWorkspaceId: function (value) { activeWorkspaceId = value; },
        getActiveSessionView: function () { return activeSessionView; },
        setActiveSessionView: function (value) { activeSessionView = value; },
        getSearchQuery: function () { return searchQuery; },
        setSearchQuery: function (value) { searchQuery = value; },
        getConversations: function () { return conversations; },
        setConversations: function (value) { conversations = value; },
        getViewOptions: function () { return viewOptions; },
        setViewOptions: function (value) { viewOptions = value; },
        getWorkspaces: function () { return workspaces; },
        setWorkspaces: function (value) { workspaces = value; },
        getCloseMobileSidebar: function () { return closeMobileSidebar; },
        getSmallScreen: function () { return smallScreen; }
      });
      appEvents.init();
      smallScreen = appEvents.getSmallScreen();
      closeMobileSidebar = appEvents.closeMobileSidebar;
    })();

    }
  };
})();
