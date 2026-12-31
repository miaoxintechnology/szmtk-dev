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
      var AI_VERSION = window.ZBAIVersion || '0.0.22';
      // 打包后给外部工具/人看的说明，不是内部状态。TextEncoder 不写 BOM，也不会自己补换行，
      // 所以这里的文案要保持单行；要改措辞时连同导出格式说明一起改。
      var AI_SESSION_LOG_TIPS = '💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。';
      var aiClientPromise = import('./js/agent/ai-client.js?v=' + encodeURIComponent(AI_VERSION));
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
      var aiPreferences = readAiPreferences();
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
      var historyStorageWarned = false;
      var historyStorageBackend = 'pending';
      var historyDatabase = null;
      var historyWriteQueue = Promise.resolve();
      var viewOptions = { groupBy: 'workspace', orderBy: 'updated', archivedFilter: 'default' };
      var searchOpen = false;
      var searchQuery = '';
      var messageClockTimer = null;
      var speechSupported = typeof window.Audio === 'function'
        && typeof window.Blob === 'function'
        && typeof window.fetch === 'function'
        && typeof window.URL !== 'undefined'
        && typeof window.URL.createObjectURL === 'function';
      var usagePopover = null;
      var usagePopoverTrigger = null;
      var modelPickerPopover = null;
      var activeSessionView = 'chat';
      var TRAJECTORY_JSON_CHILD_BATCH = 40;
      var AI_MESSAGE_RENDER_BATCH = 20;
      var AI_TRAJECTORY_TURN_BATCH = 20;
      var threadRenderedConversationId = null;
      var threadRenderedStart = 0;
      var threadLoadObserver = null;
      var lazyContentObserver = null;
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
        if (modelPickerPopover) positionModelPicker();
        if (usagePopover) positionUsagePopover();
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

      function newId(prefix) {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
          return prefix + '-' + window.crypto.randomUUID();
        }
        return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      }

      function makeTitle(text) {
        var value = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!value) return '新会话';
        return value.length > 28 ? value.slice(0, 28) + '…' : value;
      }

      function formatRelativeTime(timestamp) {
        var diff = Math.max(0, Date.now() - timestamp);
        if (diff < 60000) return '刚刚';
        if (diff < 3600000) return Math.floor(diff / 60000) + '分钟';
        if (diff < 86400000) return Math.floor(diff / 3600000) + '小时';
        if (diff < 172800000) return '昨天';
        if (diff < 604800000) return Math.floor(diff / 86400000) + '天';
        var date = new Date(timestamp);
        return (date.getMonth() + 1) + '月' + date.getDate() + '日';
      }

      function formatMessageClock(timestamp, nowValue) {
        var date = new Date(timestamp);
        var now = new Date(typeof nowValue === 'number' ? nowValue : Date.now());
        var clock = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
        if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()) {
          return clock;
        }
        var monthDay = (date.getMonth() + 1) + '月' + date.getDate() + '日';
        return (date.getFullYear() === now.getFullYear() ? monthDay : date.getFullYear() + '年' + monthDay) + ' ' + clock;
      }

      function normalizeMessageTime(value) {
        if (typeof value !== 'number' || !isFinite(value) || value <= 0) return null;
        return isNaN(new Date(value).getTime()) ? null : value;
      }

      function normalizeStoredMessage(message) {
        if (!message || typeof message.content !== 'string') return null;
        var time = normalizeMessageTime(message.time);
        if (message.role === 'user') {
          var userOut = { role: 'user', content: message.content };
          if (time !== null) userOut.time = time;
          return userOut;
        }
        if (message.role !== 'assistant') return null;
        var out = { role: 'assistant', content: message.content };
        if (time !== null) out.time = time;
        if (typeof message.reasoning === 'string' && message.reasoning) out.reasoning = message.reasoning;
        if (typeof message.reasoningMs === 'number' && isFinite(message.reasoningMs) && message.reasoningMs >= 0) out.reasoningMs = message.reasoningMs;
        if (typeof message.finishReason === 'string') out.finishReason = message.finishReason;
        return out;
      }

      function normalizeTokenCount(value) {
        if (typeof value !== 'number' || !isFinite(value) || value < 0) return null;
        var count = Math.round(value);
        return count <= 9007199254740991 ? count : null;
      }

      function normalizeStoredUsageV5(raw) {
        if (!isHistoryObject(raw)) return null;
        var input = normalizeTokenCount(raw.inputTokens);
        var output = normalizeTokenCount(raw.outputTokens);
        var total = normalizeTokenCount(raw.totalTokens);
        if (input === null && output === null && total === null) return null;
        var usage = {};
        if (input !== null) usage.inputTokens = input;
        if (output !== null) usage.outputTokens = output;
        if (total !== null && (input === null || output === null)) usage.totalTokens = total;
        var cacheRead = normalizeTokenCount(raw.cacheReadTokens);
        var cacheWrite = normalizeTokenCount(raw.cacheWriteTokens);
        var reasoning = normalizeTokenCount(raw.reasoningTokens);
        if (cacheRead !== null) usage.cacheReadTokens = cacheRead;
        if (cacheWrite > 0) usage.cacheWriteTokens = cacheWrite;
        if (reasoning > 0) usage.reasoningTokens = reasoning;
        return usage;
      }

      // DSH TokenUsage counts are disjoint: inputTokens is uncached input only.
      function normalizeStoredUsage(raw) {
        if (!isHistoryObject(raw)) return null;
        var usage = {};
        ['inputTokens', 'outputTokens', 'totalTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens'].forEach(function (key) {
          var value = normalizeTokenCount(raw[key]);
          if (value === null) return;
          if ((key === 'cacheWriteTokens' || key === 'reasoningTokens') && value === 0) return;
          usage[key] = value;
        });
        if (usage.inputTokens === undefined && usage.outputTokens === undefined && usage.totalTokens === undefined) return null;
        return usage;
      }

      function normalizeUsageFromResult(raw) {
        if (!isHistoryObject(raw)) return null;
        var input = normalizeTokenCount(raw.prompt_tokens !== undefined ? raw.prompt_tokens : raw.input_tokens);
        var output = normalizeTokenCount(raw.completion_tokens !== undefined ? raw.completion_tokens : raw.output_tokens);
        var total = normalizeTokenCount(raw.total_tokens);
        if (input === null && output === null) {
          return total > 0 ? { totalTokens: total } : null;
        }
        if ((input || 0) + (output || 0) <= 0) return null;
        var usage = {};
        var promptDetails = isHistoryObject(raw.prompt_tokens_details) ? raw.prompt_tokens_details : null;
        var completionDetails = isHistoryObject(raw.completion_tokens_details) ? raw.completion_tokens_details : null;
        var cacheRead = normalizeTokenCount(raw.prompt_cache_hit_tokens);
        if (cacheRead === null && promptDetails) cacheRead = normalizeTokenCount(promptDetails.cached_tokens);
        var cacheWrite = normalizeTokenCount(raw.prompt_cache_write_tokens);
        if (cacheWrite === null && promptDetails) {
          cacheWrite = normalizeTokenCount(promptDetails.cache_creation_input_tokens);
        }
        if (cacheWrite === null && promptDetails) cacheWrite = normalizeTokenCount(promptDetails.cache_write_tokens);
        if (cacheRead === null) cacheRead = 0;
        if (cacheWrite === null) cacheWrite = 0;
        if (input !== null) {
          // DeepSeek's prompt_tokens folds cache hits into the total; DSH keeps them separate.
          var uncachedInput = Math.max(0, input - cacheRead - cacheWrite);
          usage.inputTokens = uncachedInput;
          if (uncachedInput + cacheRead + cacheWrite <= 0) return null;
        }
        if (output !== null) usage.outputTokens = output;
        if (total !== null) usage.totalTokens = total;
        var reasoning = normalizeTokenCount(raw.reasoning_tokens);
        if (reasoning === null && completionDetails) reasoning = normalizeTokenCount(completionDetails.reasoning_tokens);
        if (cacheRead !== null) usage.cacheReadTokens = cacheRead;
        if (cacheWrite > 0) usage.cacheWriteTokens = cacheWrite;
        if (reasoning > 0) usage.reasoningTokens = reasoning;
        return normalizeStoredUsage(usage);
      }

      function usageTotalTokens(usage) {
        if (!isHistoryObject(usage)) return 0;
        if (typeof usage.totalTokens === 'number') return usage.totalTokens;
        return (usage.inputTokens || 0) + (usage.cacheReadTokens || 0) + (usage.cacheWriteTokens || 0) + (usage.outputTokens || 0);
      }

      function getAiModel(id) {
        for (var i = 0; i < AI_MODELS.length; i++) {
          if (AI_MODELS[i].id === id) return AI_MODELS[i];
        }
        return null;
      }

      function getAiEffort(id) {
        for (var i = 0; i < AI_REASONING_EFFORTS.length; i++) {
          if (AI_REASONING_EFFORTS[i].id === id) return AI_REASONING_EFFORTS[i];
        }
        return null;
      }

      function readAiPreferences() {
        var preferences = {
          model: DEFAULT_AI_MODEL,
          reasoningEffort: DEFAULT_AI_REASONING_EFFORT,
          theme: 'light',
          sidebarCollapsed: false,
          sidebarWidth: SIDEBAR_WIDTH_DEFAULT,
          fontSize: AI_FONT_SIZE_DEFAULT,
          trajectoryUseActualTime: false,
          conversationContentWidth: null
        };
        try {
          var stored = JSON.parse(localStorage.getItem(AI_PREFERENCES_KEY) || 'null');
          if (isHistoryObject(stored)) {
            if (getAiModel(stored.model)) preferences.model = stored.model;
            if (getAiEffort(stored.reasoningEffort)) preferences.reasoningEffort = stored.reasoningEffort;
            if (stored.theme === 'light' || stored.theme === 'dark') preferences.theme = stored.theme;
            if (typeof stored.sidebarCollapsed === 'boolean') preferences.sidebarCollapsed = stored.sidebarCollapsed;
            if (typeof stored.sidebarWidth === 'number' && Number.isFinite(stored.sidebarWidth) && stored.sidebarWidth > 0) {
              preferences.sidebarWidth = Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(stored.sidebarWidth)));
            }
            if (typeof stored.fontSize === 'number' && Number.isFinite(stored.fontSize) && stored.fontSize > 0) {
              preferences.fontSize = Math.min(AI_FONT_SIZE_MAX, Math.max(AI_FONT_SIZE_MIN, Math.round(stored.fontSize)));
            }
            if (typeof stored.trajectoryUseActualTime === 'boolean') preferences.trajectoryUseActualTime = stored.trajectoryUseActualTime;
            if (typeof stored.conversationContentWidth === 'number' && Number.isFinite(stored.conversationContentWidth) && stored.conversationContentWidth > 0) {
              preferences.conversationContentWidth = stored.conversationContentWidth;
            }
          }
        } catch (error) {}
        return preferences;
      }

      function saveAiPreferences() {
        try {
          localStorage.setItem(AI_PREFERENCES_KEY, JSON.stringify({
            model: aiPreferences.model,
            reasoningEffort: aiPreferences.reasoningEffort,
            theme: aiPreferences.theme,
            sidebarCollapsed: aiPreferences.sidebarCollapsed === true,
            sidebarWidth: (typeof aiPreferences.sidebarWidth === 'number' && Number.isFinite(aiPreferences.sidebarWidth))
              ? Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(aiPreferences.sidebarWidth)))
              : SIDEBAR_WIDTH_DEFAULT,
            fontSize: (typeof aiPreferences.fontSize === 'number' && Number.isFinite(aiPreferences.fontSize))
              ? Math.min(AI_FONT_SIZE_MAX, Math.max(AI_FONT_SIZE_MIN, Math.round(aiPreferences.fontSize)))
              : AI_FONT_SIZE_DEFAULT,
            trajectoryUseActualTime: aiPreferences.trajectoryUseActualTime === true,
            conversationContentWidth: (typeof aiPreferences.conversationContentWidth === 'number' && Number.isFinite(aiPreferences.conversationContentWidth) && aiPreferences.conversationContentWidth > 0)
              ? aiPreferences.conversationContentWidth
              : null
          }));
        } catch (error) {}
      }

      var chatWidthDrag = null;
      var chatWidthResizeObserver = null;

      // 与 DSH ConversationWidthControls 相同的解析规则：未手动调过时随列宽自适应
      // （64%，下限 680、上限 880）；手动值限制在 640 与「列宽 - 176」之间。
      function resolveChatContentWidth(columnWidth, preference) {
        var max = Math.max(CHAT_CONTENT_WIDTH_MIN, columnWidth - CHAT_CONTENT_EDGE_BUDGET);
        if (typeof preference === 'number' && Number.isFinite(preference)) {
          return Math.min(Math.max(preference, CHAT_CONTENT_WIDTH_MIN), max);
        }
        return Math.max(CHAT_CONTENT_DEFAULT_MIN, Math.min(columnWidth * 0.64, CHAT_CONTENT_DEFAULT_MAX));
      }

      function publishChatContentWidth(width) {
        main.style.setProperty('--ai-chat-content-width', width + 'px');
        // 与 DSH 手柄几何一致：两侧留白容不下 24px 留白 + 拖动带 + 24px 安全区时，
        // 手柄等于不存在。显式 display:none 可避免零宽手柄的发光伪元素把页面撑出横向滚动。
        var stripWidth = (main.clientWidth - width) / 2 - 24 - 24;
        conversationWidthHandles.forEach(function (handle) {
          handle.toggleAttribute('data-unavailable', stripWidth <= 0);
        });
      }

      function syncChatContentWidth() {
        publishChatContentWidth(resolveChatContentWidth(main.clientWidth, aiPreferences.conversationContentWidth));
      }

      function refreshChatContentWidth() {
        var preference = chatWidthDrag ? chatWidthDrag.width : aiPreferences.conversationContentWidth;
        publishChatContentWidth(resolveChatContentWidth(main.clientWidth, preference));
      }

      function applyChatWidthPointer(event) {
        if (!chatWidthDrag || event.pointerId !== chatWidthDrag.pointerId) return;
        var handle = chatWidthDrag.handle;
        if (typeof event.clientY === 'number' && Number.isFinite(event.clientY)) {
          var box = handle.getBoundingClientRect();
          var pointerY = Math.max(0, Math.min(box.height, event.clientY - box.top));
          handle.style.setProperty('--ai-width-handle-pointer-y', pointerY + 'px');
        }
        if (typeof event.clientX === 'number' && Number.isFinite(event.clientX)) {
          var dx = event.clientX - chatWidthDrag.appliedX;
          if (dx !== 0) {
            chatWidthDrag.appliedX = event.clientX;
            var outward = chatWidthDrag.side === 'right' ? dx : -dx;
            // 居中列向两侧同时增长：向外移动 dx，内容宽变化 2dx。
            chatWidthDrag.width += outward * 2;
          }
        }
        publishChatContentWidth(resolveChatContentWidth(main.clientWidth, chatWidthDrag.width));
      }

      function beginChatWidthDrag(event) {
        if (event.button !== 0 || event.isPrimary === false || chatWidthDrag) return;
        if (main.getAttribute('data-view') !== 'chat' || main.getAttribute('data-conversation-view') !== 'chat') return;
        var handle = event.currentTarget;
        var side = handle.getAttribute('data-side');
        if (side !== 'left' && side !== 'right') return;
        event.preventDefault();
        chatWidthDrag = {
          pointerId: event.pointerId,
          handle: handle,
          side: side,
          originX: event.clientX,
          appliedX: event.clientX,
          width: resolveChatContentWidth(main.clientWidth, aiPreferences.conversationContentWidth)
        };
        handle.setAttribute('data-dragging', '');
        document.body.classList.add('chat-width-resizing');
        try { handle.setPointerCapture(event.pointerId); } catch (error) {}
        applyChatWidthPointer(event);
      }

      function moveChatWidthDrag(event) {
        if (!chatWidthDrag || event.pointerId !== chatWidthDrag.pointerId) return;
        if (event.cancelable) event.preventDefault();
        applyChatWidthPointer(event);
      }

      function endChatWidthDrag(event) {
        if (!chatWidthDrag || event.pointerId !== chatWidthDrag.pointerId) return;
        // 用抬指坐标结算最后一段位移；只按下不移动时不覆盖已有偏好。
        applyChatWidthPointer(event);
        var drag = chatWidthDrag;
        chatWidthDrag = null;
        drag.handle.removeAttribute('data-dragging');
        document.body.classList.remove('chat-width-resizing');
        try {
          if (drag.handle.hasPointerCapture(event.pointerId)) drag.handle.releasePointerCapture(event.pointerId);
        } catch (error) {}
        if (event.clientX !== drag.originX) {
          aiPreferences.conversationContentWidth = resolveChatContentWidth(main.clientWidth, drag.width);
          saveAiPreferences();
        }
        syncChatContentWidth();
      }

      function cancelChatWidthDrag(event) {
        if (!chatWidthDrag) return;
        if (event && typeof event.pointerId === 'number' && event.pointerId !== chatWidthDrag.pointerId) return;
        var drag = chatWidthDrag;
        chatWidthDrag = null;
        drag.handle.removeAttribute('data-dragging');
        document.body.classList.remove('chat-width-resizing');
        try {
          if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
        } catch (error) {}
        // 取消/失去捕获时放弃未提交的宽度，恢复已保存偏好解析出的显示值。
        syncChatContentWidth();
      }

      function forwardChatWidthWheel(event) {
        if (event.ctrlKey || event.deltaY === 0) return;
        var delta = event.deltaY;
        if (event.deltaMode === 1) {
          var lineHeight = parseFloat(window.getComputedStyle(conversationScroll).lineHeight);
          delta *= Number.isFinite(lineHeight) ? lineHeight : 16;
        } else if (event.deltaMode === 2) {
          delta *= conversationScroll.clientHeight;
        }
        if (!delta) return;
        event.preventDefault();
        conversationScroll.scrollBy({ top: delta });
      }

      function initConversationWidthControls() {
        syncChatContentWidth();
        conversationWidthHandles.forEach(function (handle) {
          handle.addEventListener('pointerdown', beginChatWidthDrag);
          handle.addEventListener('lostpointercapture', cancelChatWidthDrag);
          handle.addEventListener('wheel', forwardChatWidthWheel, { passive: false });
        });
        window.addEventListener('pointermove', moveChatWidthDrag);
        window.addEventListener('pointerup', endChatWidthDrag);
        window.addEventListener('pointercancel', cancelChatWidthDrag);
        window.addEventListener('blur', function () { cancelChatWidthDrag(); });
        window.addEventListener('resize', refreshChatContentWidth);
        if (typeof ResizeObserver === 'function') {
          chatWidthResizeObserver = new ResizeObserver(function () { refreshChatContentWidth(); });
          chatWidthResizeObserver.observe(main);
        }
      }

      var sidebarWidthDrag = null;

      function resolveSidebarWidth(value) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return SIDEBAR_WIDTH_DEFAULT;
        return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(value)));
      }

      function publishSidebarWidth(value) {
        var resolved = resolveSidebarWidth(value);
        if (appShell) appShell.style.setProperty('--ai-sidebar-width', resolved + 'px');
        if (sidebarResizeHandle) {
          sidebarResizeHandle.setAttribute('aria-valuemin', String(SIDEBAR_WIDTH_MIN));
          sidebarResizeHandle.setAttribute('aria-valuemax', String(SIDEBAR_WIDTH_MAX));
          sidebarResizeHandle.setAttribute('aria-valuenow', String(resolved));
        }
        return resolved;
      }

      function syncSidebarWidth() {
        return publishSidebarWidth(aiPreferences.sidebarWidth);
      }

      function beginSidebarWidthDrag(event) {
        if (event.button !== 0 || event.isPrimary === false || sidebarWidthDrag) return;
        if (!sidebarElement || smallScreen.matches || document.body.classList.contains('sidebar-collapsed')) return;
        event.preventDefault();
        var startWidth = sidebarElement.getBoundingClientRect().width;
        sidebarWidthDrag = {
          pointerId: event.pointerId,
          handle: event.currentTarget,
          startX: event.clientX,
          startWidth: startWidth,
          width: resolveSidebarWidth(startWidth)
        };
        event.currentTarget.setAttribute('data-dragging', '');
        document.body.classList.add('sidebar-width-resizing');
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch (error) {}
        publishSidebarWidth(sidebarWidthDrag.width);
      }

      function applySidebarWidthPointer(drag, event) {
        if (typeof event.clientX !== 'number' || !Number.isFinite(event.clientX)) return drag.width;
        drag.width = resolveSidebarWidth(drag.startWidth + event.clientX - drag.startX);
        publishSidebarWidth(drag.width);
        return drag.width;
      }

      function moveSidebarWidthDrag(event) {
        if (!sidebarWidthDrag || event.pointerId !== sidebarWidthDrag.pointerId) return;
        if (event.cancelable) event.preventDefault();
        applySidebarWidthPointer(sidebarWidthDrag, event);
      }

      function endSidebarWidthDrag(event) {
        if (!sidebarWidthDrag || event.pointerId !== sidebarWidthDrag.pointerId) return;
        var drag = sidebarWidthDrag;
        applySidebarWidthPointer(drag, event);
        sidebarWidthDrag = null;
        drag.handle.removeAttribute('data-dragging');
        document.body.classList.remove('sidebar-width-resizing');
        try {
          if (drag.handle.hasPointerCapture(event.pointerId)) drag.handle.releasePointerCapture(event.pointerId);
        } catch (error) {}
        if (event.clientX !== drag.startX) {
          aiPreferences.sidebarWidth = drag.width;
          saveAiPreferences();
        }
        syncSidebarWidth();
      }

      function cancelSidebarWidthDrag(event) {
        if (!sidebarWidthDrag) return;
        if (event && typeof event.pointerId === 'number' && event.pointerId !== sidebarWidthDrag.pointerId) return;
        var drag = sidebarWidthDrag;
        sidebarWidthDrag = null;
        drag.handle.removeAttribute('data-dragging');
        document.body.classList.remove('sidebar-width-resizing');
        try {
          if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
        } catch (error) {}
        syncSidebarWidth();
      }

      function adjustSidebarWidthByKeyboard(event) {
        if (!sidebarResizeHandle || smallScreen.matches || document.body.classList.contains('sidebar-collapsed')) return;
        var step = event.shiftKey ? 16 : 8;
        var current = resolveSidebarWidth(aiPreferences.sidebarWidth);
        var next = current;
        if (event.key === 'ArrowLeft') next = current - step;
        else if (event.key === 'ArrowRight') next = current + step;
        else if (event.key === 'Home') next = SIDEBAR_WIDTH_MIN;
        else if (event.key === 'End') next = SIDEBAR_WIDTH_MAX;
        else return;
        event.preventDefault();
        next = resolveSidebarWidth(next);
        if (next === current) return;
        aiPreferences.sidebarWidth = next;
        publishSidebarWidth(next);
        saveAiPreferences();
      }

      function initSidebarWidthControls() {
        syncSidebarWidth();
        if (!sidebarResizeHandle) return;
        sidebarResizeHandle.addEventListener('pointerdown', beginSidebarWidthDrag);
        sidebarResizeHandle.addEventListener('lostpointercapture', cancelSidebarWidthDrag);
        sidebarResizeHandle.addEventListener('keydown', adjustSidebarWidthByKeyboard);
        window.addEventListener('pointermove', moveSidebarWidthDrag);
        window.addEventListener('pointerup', endSidebarWidthDrag);
        window.addEventListener('pointercancel', cancelSidebarWidthDrag);
        window.addEventListener('blur', function () { cancelSidebarWidthDrag(); });
      }

      function resolveAiFontSize(value) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return AI_FONT_SIZE_DEFAULT;
        return Math.min(AI_FONT_SIZE_MAX, Math.max(AI_FONT_SIZE_MIN, Math.round(value)));
      }

      function publishAiFontSize(value) {
        var resolved = resolveAiFontSize(value);
        if (appShell) {
          var scale = resolved / 100;
          appShell.style.setProperty('--ai-font-scale', String(scale));
          appShell.style.setProperty('--ai-font-inverse', String(1 / scale));
        }
        if (aiFontInput) aiFontInput.value = String(resolved);
        if (aiFontDown) aiFontDown.disabled = resolved <= AI_FONT_SIZE_MIN;
        if (aiFontUp) aiFontUp.disabled = resolved >= AI_FONT_SIZE_MAX;
        return resolved;
      }

      function syncAiFontSize() {
        return publishAiFontSize(aiPreferences.fontSize);
      }

      function setAiFontSize(value) {
        var resolved = resolveAiFontSize(value);
        var wasNearBottom = isNearBottom();
        aiPreferences.fontSize = resolved;
        publishAiFontSize(resolved);
        saveAiPreferences();
        if (wasNearBottom) {
          scrollToBottom();
          requestAnimationFrame(function () { scrollToBottom(); });
        } else {
          updateBackToBottomButton();
        }
      }

      function setAiFontSizeValue(value) {
        var raw = String(value == null ? '' : value).trim();
        var number = Number(raw);
        if (!raw || !Number.isFinite(number)) {
          publishAiFontSize(aiPreferences.fontSize);
          return;
        }
        setAiFontSize(number);
      }

      function stepAiFontSize(delta) {
        var base = resolveAiFontSize(aiPreferences.fontSize);
        if (aiFontInput) {
          // The buttons keep focus in the number field, so its typed value has not gone through
          // change/blur yet. Step from what is visibly in the field, not from the older saved value.
          var raw = aiFontInput.value.trim();
          var number = Number(raw);
          if (raw && Number.isFinite(number)) base = resolveAiFontSize(number);
        }
        setAiFontSize(base + delta);
      }

      function initAiFontSizeControl() {
        syncAiFontSize();
        // A mouse/touch press on these buttons must not blur the number field. Otherwise the
        // soft keyboard closes and the menu moves between pointerdown and pointerup, so the
        // click can be lost (or the keyboard keeps bouncing on every +/−). Keyboard users still
        // reach both buttons normally; only a pointer press suppresses focus transfer.
        [aiFontDown, aiFontUp].forEach(function (button) {
          if (!button) return;
          button.addEventListener('mousedown', function (event) { event.preventDefault(); });
        });
        if (aiFontDown) aiFontDown.addEventListener('click', function (event) {
          event.stopPropagation();
          stepAiFontSize(-AI_FONT_SIZE_STEP);
        });
        if (aiFontUp) aiFontUp.addEventListener('click', function (event) {
          event.stopPropagation();
          stepAiFontSize(AI_FONT_SIZE_STEP);
        });
        if (aiFontInput) {
          aiFontInput.addEventListener('change', function (event) {
            if (isImeComposing(event)) return;
            setAiFontSizeValue(this.value);
          });
          aiFontInput.addEventListener('keydown', function (event) {
            event.stopPropagation();
            if (isImeComposing(event)) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              setAiFontSizeValue(this.value);
              this.blur();
            } else if (event.key === 'Escape') {
              this.value = String(resolveAiFontSize(aiPreferences.fontSize));
              this.blur();
            }
          });
        }
      }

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
          workspaces: workspaces.map(function (workspace) {
            return {
              id: workspace.id,
              name: workspace.name,
              createdAt: workspace.createdAt,
              collapsed: !!workspace.collapsed,
              parentId: workspace.parentId || null
            };
          }),
          conversations: conversations.map(function (conversation) {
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
          activeWorkspaceId: activeWorkspaceId,
          activeConversationId: chat.activeId,
          view: {
            groupBy: viewOptions.groupBy,
            orderBy: viewOptions.orderBy,
            archivedFilter: viewOptions.archivedFilter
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

      function createMessageTime(timestamp) {
        var valid = normalizeMessageTime(timestamp);
        if (valid === null) return null;
        var date = new Date(valid);
        var element = document.createElement('time');
        element.className = 'message-time';
        element.setAttribute('data-time', String(valid));
        element.setAttribute('datetime', date.toISOString());
        element.textContent = formatMessageClock(valid);
        return element;
      }

      function appendMessageTime(element, timestamp) {
        var clock = createMessageTime(timestamp);
        if (!clock) return null;
        element.appendChild(clock);
        var turn = element.closest ? element.closest('.assistant-turn, .user-turn') : null;
        if (turn) turn.classList.add('has-message-time');
        return clock;
      }

      function refreshMessageClocks() {
        var clocks = document.querySelectorAll('.message-time[data-time]');
        var now = Date.now();
        for (var i = 0; i < clocks.length; i++) {
          var timestamp = Number(clocks[i].getAttribute('data-time'));
          if (!isFinite(timestamp)) continue;
          clocks[i].textContent = formatMessageClock(timestamp, now);
        }
      }

      function scheduleMessageClockRefresh() {
        if (messageClockTimer) clearTimeout(messageClockTimer);
        var next = new Date();
        next.setHours(24, 0, 0, 0);
        messageClockTimer = setTimeout(function () {
          refreshMessageClocks();
          scheduleMessageClockRefresh();
        }, Math.max(1000, next.getTime() - Date.now() + 50));
      }

      function formatCompactTokens(value) {
        var number = Number(value);
        if (!isFinite(number) || number <= 0) return '0';
        function scaled(candidate) {
          return candidate >= 100 ? String(Math.round(candidate)) : String(Math.round(candidate * 10) / 10);
        }
        if (number < 1000) return String(Math.round(number));
        if (number < 1000000) return scaled(number / 1000) + 'K';
        return scaled(number / 1000000) + 'M';
      }

      function formatExactTokens(value) {
        return String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      }

      function formatRunDuration(ms) {
        var total = Math.max(0, Math.floor(ms / 1000));
        var hours = Math.floor(total / 3600);
        var minutes = Math.floor(total / 60) % 60;
        var seconds = total % 60;
        var text = '';
        if (hours > 0) text += hours + '小时';
        if (total >= 60) text += minutes + '分';
        return text + seconds + '秒';
      }

      function formatCacheHitPercent(cacheRead, input) {
        if (!(input > 0)) return null;
        if (!(cacheRead > 0)) return '0';
        if (cacheRead >= input) return '100';
        var tenths = Math.floor(cacheRead * 1000 / input);
        if (tenths >= 1000) tenths = 999;
        return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);
      }

      function writeClipboardText(text) {
        var attempt;
        try {
          attempt = navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
            ? navigator.clipboard.writeText(text)
            : Promise.reject(new Error('clipboard unavailable'));
        } catch (error) {
          attempt = Promise.reject(error);
        }
        return Promise.resolve(attempt).then(function () { return true; }, function () {
          return fallbackCopyText(text);
        });
      }

      function showCopiedState(button) {
        if (!button) return;
        var use = button.querySelector('use');
        if (use) use.setAttribute('href', '#i-check');
        button.classList.add('is-copied');
        button.setAttribute('aria-label', '已复制');
        button.title = '已复制';
        clearTimeout(button._copyResetTimer);
        button._copyResetTimer = setTimeout(function () {
          if (!button.isConnected) return;
          button.classList.remove('is-copied');
          if (use) use.setAttribute('href', '#i-copy');
          button.setAttribute('aria-label', '复制');
          button.title = '复制';
        }, 1600);
      }

      function appendCopyAction(footer, text) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'message-action';
        button.setAttribute('data-action', 'copy');
        button.setAttribute('aria-label', '复制');
        button.title = '复制';
        button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg>';
        button.addEventListener('click', function () {
          writeClipboardText(String(text == null ? '' : text)).then(function (copied) {
            if (copied) showCopiedState(button);
            else showToast('复制失败，请重试');
          });
        });
        footer.appendChild(button);
        return button;
      }

      var CODE_BLOCK_EXTENSIONS = {
        javascript: 'js', js: 'js', jsx: 'jsx', mjs: 'mjs', cjs: 'cjs', node: 'js',
        typescript: 'ts', ts: 'ts', tsx: 'tsx',
        python: 'py', py: 'py', 'python-repl': 'py',
        bash: 'sh', sh: 'sh', shell: 'sh', zsh: 'sh', console: 'sh',
        powershell: 'ps1', ps1: 'ps1', pwsh: 'ps1',
        json: 'json', jsonc: 'jsonc', json5: 'json5',
        xml: 'xml', html: 'html', htm: 'html', xhtml: 'html', svg: 'svg',
        css: 'css', scss: 'scss', less: 'less', sass: 'sass',
        java: 'java', kotlin: 'kt', kt: 'kt', scala: 'scala', groovy: 'groovy',
        c: 'c', h: 'h', cpp: 'cpp', 'c++': 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'hpp', hh: 'hpp',
        csharp: 'cs', cs: 'cs', 'c#': 'cs', go: 'go', golang: 'go', rust: 'rs', rs: 'rs',
        ruby: 'rb', rb: 'rb', php: 'php', 'php-template': 'php', perl: 'pl', pl: 'pl', lua: 'lua',
        swift: 'swift', objectivec: 'm', objc: 'm', r: 'r',
        sql: 'sql', mysql: 'sql', pgsql: 'sql', postgresql: 'sql', sqlite: 'sql',
        yaml: 'yaml', yml: 'yaml', toml: 'toml', ini: 'ini', properties: 'properties', env: 'env',
        diff: 'diff', patch: 'diff', markdown: 'md', md: 'md', makefile: 'mk', make: 'mk',
        dockerfile: 'dockerfile', docker: 'dockerfile', graphql: 'graphql', gql: 'graphql',
        wasm: 'wasm', vbnet: 'vb', vb: 'vb', http: 'http', nginx: 'conf', latex: 'tex', tex: 'tex',
        protobuf: 'proto', proto: 'proto', clojure: 'clj', clj: 'clj', dart: 'dart',
        plaintext: 'txt', text: 'txt', txt: 'txt'
      };

      function getCodeBlockText(block) {
        var code = block && block.querySelector('pre code');
        var text = code ? (code.textContent || '') : '';
        if (text.slice(-1) === '\n') text = text.slice(0, -1);
        if (text.slice(-1) === '\r') text = text.slice(0, -1);
        return text;
      }

      function getCodeBlockExtension(language) {
        return CODE_BLOCK_EXTENSIONS[String(language || '').trim().toLowerCase()] || 'txt';
      }

      function flashCodeAction(button, doneLabel) {
        if (!button) return;
        var use = button.querySelector('use');
        var label = button.querySelector('.md-code-action-label');
        if (use) use.setAttribute('href', '#i-check');
        if (label) label.textContent = doneLabel;
        button.classList.add('is-done');
        button.setAttribute('aria-label', doneLabel);
        button.title = doneLabel;
        clearTimeout(button._codeActionResetTimer);
        button._codeActionResetTimer = setTimeout(function () {
          if (!button.isConnected) return;
          var isSave = button.getAttribute('data-code-action') === 'save';
          var actionLabel = isSave ? '保存' : '复制';
          var actionTitle = isSave ? '保存代码' : '复制代码';
          button.classList.remove('is-done');
          if (use) use.setAttribute('href', isSave ? '#i-download' : '#i-copy');
          if (label) label.textContent = actionLabel;
          button.setAttribute('aria-label', actionTitle);
          button.title = actionTitle;
        }, 1600);
      }

      function saveCodeBlock(block) {
        var text = getCodeBlockText(block);
        var extension = getCodeBlockExtension(block ? block.getAttribute('data-code-language') : '');
        var now = new Date();
        var stamp = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0')
          + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0')
          + String(now.getSeconds()).padStart(2, '0');
        var filename = 'zhibank-code-' + stamp + '.' + extension;
        var payload = text + (text.slice(-1) === '\n' ? '' : '\n');
        var blob = new Blob([payload], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        showToast('代码已保存');
      }

      document.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        var button = target.closest('[data-code-action]');
        if (!button) return;
        var block = button.closest('.md-code-block');
        if (!block) return;
        var action = button.getAttribute('data-code-action');
        if (action === 'copy') {
          writeClipboardText(getCodeBlockText(block)).then(function (copied) {
            if (copied) flashCodeAction(button, '已复制');
            else showToast('复制失败，请重试');
          });
        } else if (action === 'save') {
          saveCodeBlock(block);
          flashCodeAction(button, '已保存');
        }
      });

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

      function positionUsagePopover() {
        if (!usagePopover || !usagePopoverTrigger) return;
        var triggerRect = usagePopoverTrigger.getBoundingClientRect();
        var width = usagePopover.offsetWidth;
        var height = usagePopover.offsetHeight;
        var gutter = 8;
        var left = Math.max(gutter, Math.min(triggerRect.left, window.innerWidth - width - gutter));
        var top = triggerRect.top - height - 8;
        if (top < gutter) top = triggerRect.bottom + 8;
        if (top + height > window.innerHeight - gutter) top = Math.max(gutter, window.innerHeight - height - gutter);
        usagePopover.style.left = Math.round(left) + 'px';
        usagePopover.style.top = Math.round(top) + 'px';
      }

      function closeUsagePopover(restoreFocus) {
        if (!usagePopover) return;
        var trigger = usagePopoverTrigger;
        usagePopover.remove();
        usagePopover = null;
        usagePopoverTrigger = null;
        if (trigger) {
          trigger.setAttribute('aria-expanded', 'false');
          if (restoreFocus && trigger.isConnected) trigger.focus();
        }
      }

      function appendUsageDetail(details, label, value, reasoning) {
        var term = document.createElement('dt');
        term.textContent = label;
        var description = document.createElement('dd');
        description.textContent = value;
        if (reasoning) {
          var reasoningNote = document.createElement('span');
          reasoningNote.className = 'usage-reasoning';
          reasoningNote.textContent = '（其中推理 ' + reasoning + ' tok）';
          description.appendChild(reasoningNote);
        }
        details.appendChild(term);
        details.appendChild(description);
      }

      function openUsagePopover(trigger, usage) {
        closeUsagePopover(false);
        closeModelPicker(false);
        closeWorkspacePicker(false);
        var total = usageTotalTokens(usage);
        var panel = document.createElement('div');
        panel.className = 'usage-popover';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', '本轮用量');
        panel.tabIndex = -1;
        var title = document.createElement('div');
        title.className = 'usage-title';
        var titleLabel = document.createElement('span');
        titleLabel.className = 'usage-title-label';
        titleLabel.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-database"/></svg><span>本轮用量</span>';
        var titleTotal = document.createElement('span');
        titleTotal.className = 'usage-title-total';
        titleTotal.textContent = formatExactTokens(total) + ' tok';
        title.appendChild(titleLabel);
        title.appendChild(titleTotal);
        var rule = document.createElement('div');
        rule.className = 'usage-title-rule';
        rule.setAttribute('aria-hidden', 'true');
        var details = document.createElement('dl');
        details.className = 'usage-details';
        details.setAttribute('data-turn-usage-details', '');
        var input = typeof usage.inputTokens === 'number' ? usage.inputTokens : null;
        var output = typeof usage.outputTokens === 'number' ? usage.outputTokens : null;
        var cacheReadKnown = typeof usage.cacheReadTokens === 'number';
        var cacheRead = cacheReadKnown ? usage.cacheReadTokens : 0;
        var cacheWrite = usage.cacheWriteTokens || 0;
        var reasoning = usage.reasoningTokens || 0;
        var cachePercent = cacheReadKnown && input !== null ? formatCacheHitPercent(cacheRead, input + cacheRead + cacheWrite) : null;
        if (cachePercent !== null) appendUsageDetail(details, '缓存命中', cachePercent + '%');
        if (input !== null) {
          appendUsageDetail(details, '未缓存输入', formatExactTokens(input) + ' tok');
        }
        if (cacheRead > 0) appendUsageDetail(details, '缓存读取', formatExactTokens(cacheRead) + ' tok');
        if (cacheWrite > 0) appendUsageDetail(details, '缓存写入', formatExactTokens(cacheWrite) + ' tok');
        if (output !== null) {
          appendUsageDetail(details, '输出', formatExactTokens(output) + ' tok', reasoning > 0 ? formatExactTokens(reasoning) : null);
        }
        panel.appendChild(title);
        panel.appendChild(rule);
        panel.appendChild(details);
        showStatPopover(trigger, panel);
      }

      function showStatPopover(trigger, panel) {
        closeModelPicker(false);
        closeWorkspacePicker(false);
        document.body.appendChild(panel);
        usagePopover = panel;
        usagePopoverTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        positionUsagePopover();
      }

      function toggleUsagePopover(trigger, usage) {
        if (usagePopover && usagePopoverTrigger === trigger) {
          closeUsagePopover(true);
          return;
        }
        openUsagePopover(trigger, usage);
      }

      function attachAssistantFooter(element, message, conversation) {
        var existing = element.querySelector('.turn-actions');
        if (existing) existing.remove();
        var footer = document.createElement('div');
        footer.className = 'turn-actions';
        footer.setAttribute('role', 'group');
        footer.setAttribute('aria-label', '回答操作');
        appendCopyAction(footer, message.content);
        var readButton = document.createElement('button');
        readButton.type = 'button';
        readButton.className = 'message-action';
        readButton.setAttribute('data-action', 'read-aloud');
        readButton.setAttribute('aria-label', '朗读');
        readButton.title = speechSupported ? '朗读' : '当前浏览器不支持语音播放';
        readButton.disabled = !speechSupported;
        readButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-volume"/></svg>';
        readButton.addEventListener('click', function () { toggleReadAloud(message, element, readButton); });
        footer.appendChild(readButton);
        var branchButton = document.createElement('button');
        branchButton.type = 'button';
        branchButton.className = 'message-action';
        branchButton.setAttribute('data-action', 'branch-turn');
        branchButton.setAttribute('aria-label', '在新对话中分支');
        branchButton.title = '在新对话中分支';
        branchButton.disabled = !Number.isInteger(message.turn);
        branchButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-branch"/></svg>';
        branchButton.addEventListener('click', function () {
          branchConversationAtTurn(conversation.id, message.turn);
        });
        footer.appendChild(branchButton);
        var usageTotal = usageTotalTokens(message.usage);
        if (usageTotal > 0) {
          var usageLabel = '用量 ' + formatCompactTokens(usageTotal) + ' tok';
          var usageButton = document.createElement('button');
          usageButton.type = 'button';
          usageButton.className = 'message-action usage-trigger';
          usageButton.setAttribute('data-action', 'usage');
          usageButton.setAttribute('aria-label', usageLabel);
          usageButton.setAttribute('aria-haspopup', 'dialog');
          usageButton.setAttribute('aria-expanded', 'false');
          usageButton.title = '本轮用量';
          usageButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-database"/></svg><span class="usage-label"></span>';
          usageButton.querySelector('.usage-label').textContent = usageLabel;
          usageButton.addEventListener('click', function () { toggleUsagePopover(usageButton, message.usage); });
          footer.appendChild(usageButton);
        }
        appendMessageTime(footer, message.time);
        element.appendChild(footer);
        return footer;
      }

      function formatTokensPerSecond(value) {
        var clamped = Math.max(0, Number(value) || 0);
        return clamped >= 10 ? String(Math.round(clamped)) : String(Math.round(clamped * 10) / 10);
      }

      function formatCompactDuration(ms) {
        var seconds = ms / 1000;
        if (seconds < 60) return (Math.round(seconds * 10) / 10) + '秒';
        var whole = Math.round(seconds);
        return Math.floor(whole / 60) + '分' + (whole % 60) + '秒';
      }

      function getStoredSystemPrompt(conversation) {
        var prompt = '';
        if (!conversation || !Array.isArray(conversation.events)) return prompt;
        conversation.events.forEach(function (event) {
          var text = historySystemPrompt(event);
          if (text) prompt = text;
        });
        return prompt;
      }

      function getConversationStats(conversation) {
        var stats = {
          turns: 0, steps: 0,
          totalTokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0,
          hasUsage: false, hasInput: false, hasOutput: false, hasCacheRead: false,
          totalDurationMs: 0, decodeMs: 0, decodeTokens: 0, speed: null, cacheHitPercent: null, uncachedInputTokens: 0
        };
        if (!conversation) return stats;
        (conversation.events || []).forEach(function (event) {
          if (event.type === 'turn/start' && event.data && Number.isInteger(event.data.turn) && event.data.turn > 0) {
            stats.turns += 1;
          }
        });
        stats.steps = (conversation.events || []).filter(function (event) { return event.type === 'step/start'; }).length;
        (conversation.messages || []).forEach(function (message) {
          if (message.role !== 'assistant') return;
          if (!message.error && message.usage) {
          var usage = message.usage;
          stats.hasUsage = true;
          stats.totalTokens += usageTotalTokens(usage);
          if (typeof usage.inputTokens === 'number') {
            stats.inputTokens += usage.inputTokens;
            stats.hasInput = true;
          }
          if (typeof usage.outputTokens === 'number') {
            stats.outputTokens += usage.outputTokens;
            stats.hasOutput = true;
          }
          if (typeof usage.cacheReadTokens === 'number') {
            stats.cacheReadTokens += usage.cacheReadTokens;
            stats.hasCacheRead = true;
          }
          if (typeof usage.cacheWriteTokens === 'number') stats.cacheWriteTokens += usage.cacheWriteTokens;
          if (typeof usage.reasoningTokens === 'number') stats.reasoningTokens += usage.reasoningTokens;
          if (typeof message.turnDurationMs === 'number' && message.turnDurationMs > 0) {
            stats.totalDurationMs += message.turnDurationMs;
          }
          if (typeof message.decodeMs === 'number' && message.decodeMs > 0 && typeof usage.outputTokens === 'number') {
            stats.decodeMs += message.decodeMs;
            stats.decodeTokens += usage.outputTokens;
          }
          }
        });
        if (stats.decodeMs > 0) stats.speed = stats.decodeTokens / (stats.decodeMs / 1000);
        stats.uncachedInputTokens = stats.inputTokens;
        if (stats.hasCacheRead) stats.cacheHitPercent = formatCacheHitPercent(stats.cacheReadTokens, stats.inputTokens + stats.cacheReadTokens + stats.cacheWriteTokens);
        return stats;
      }

      function estimateContextWeight(text) {
        var value = String(text || '');
        var wide = 0;
        for (var i = 0; i < value.length; i++) {
          if (value.charCodeAt(i) > 255) wide += 1;
        }
        return wide + (value.length - wide) / 4;
      }

      function getContextStats(conversation) {
        if (!conversation || !Array.isArray(conversation.messages)) return null;
        var latest = null;
        var latestIndex = -1;
        for (var i = conversation.messages.length - 1; i >= 0; i--) {
          var message = conversation.messages[i];
          if (message.role === 'assistant' && !message.error && message.usage && usageTotalTokens(message.usage) > 0) {
            latest = message;
            latestIndex = i;
            break;
          }
        }
        if (!latest) return null;
        var usedTokens = usageTotalTokens(latest.usage);
        var latestModel = getAiModel(latest.model) || getAiModel(DEFAULT_AI_MODEL);
        var contextWindow = latestModel ? latestModel.contextWindow : 1048576;
        var systemText = getStoredSystemPrompt(conversation);
        var systemWeight = estimateContextWeight(systemText);
        var messageWeight = 0;
        for (var j = 0; j <= latestIndex; j++) {
          var item = conversation.messages[j];
          if (item.error || (item.role !== 'user' && item.role !== 'assistant')) continue;
          if (item.role === 'assistant' && Array.isArray(item.contextInjections)) {
            item.contextInjections.forEach(function (contextInjection) {
              messageWeight += estimateContextWeight(contextInjection.content);
            });
          }
          messageWeight += estimateContextWeight(item.content);
        }
        var totalWeight = systemWeight + messageWeight;
        var systemTokens = totalWeight > 0 ? Math.round(usedTokens * systemWeight / totalWeight) : 0;
        return {
          percent: Math.min(100, Math.round(usedTokens / contextWindow * 100)),
          usedTokens: usedTokens,
          contextWindow: contextWindow,
          systemTokens: systemTokens,
          toolsTokens: 0,
          messageTokens: Math.max(0, usedTokens - systemTokens)
        };
      }

      function setComposerStatReading(button, first, second) {
        var label = document.createElement('span');
        label.className = 'composer-stat-label';
        label.appendChild(document.createTextNode(first));
        if (second) {
          var separator = document.createElement('span');
          separator.className = 'composer-stat-sep';
          separator.setAttribute('aria-hidden', 'true');
          separator.textContent = '·';
          label.appendChild(separator);
          label.appendChild(document.createTextNode(second));
        }
        button.appendChild(label);
        button.setAttribute('aria-label', second ? first + ' · ' + second : first);
        button.title = second ? first + ' · ' + second : first;
      }

      function createComposerStatButton(kind, iconId) {
        var wrapper = document.createElement('span');
        wrapper.className = 'composer-stat';
        wrapper.setAttribute('data-composer-stat', kind);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'composer-stat-trigger';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-expanded', 'false');
        if (iconId) button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + iconId + '"/></svg>';
        wrapper.appendChild(button);
        return { wrapper: wrapper, button: button };
      }

      function createComposerStatPanel(titleText, titleValue, iconId, ariaLabel) {
        var panel = document.createElement('div');
        panel.className = 'usage-popover';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', ariaLabel);
        panel.tabIndex = -1;
        var title = document.createElement('div');
        title.className = 'usage-title';
        var titleLabel = document.createElement('span');
        titleLabel.className = 'usage-title-label';
        titleLabel.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + iconId + '"/></svg>';
        var titleTextNode = document.createElement('span');
        titleTextNode.textContent = titleText;
        titleLabel.appendChild(titleTextNode);
        var titleTotal = document.createElement('span');
        titleTotal.className = 'usage-title-total';
        titleTotal.textContent = titleValue;
        title.appendChild(titleLabel);
        title.appendChild(titleTotal);
        var rule = document.createElement('div');
        rule.className = 'usage-title-rule';
        rule.setAttribute('aria-hidden', 'true');
        panel.appendChild(title);
        panel.appendChild(rule);
        return panel;
      }

      function openComposerActivityPopover(trigger, stats) {
        closeUsagePopover(false);
        var counts = stats.turns + ' 轮 ' + stats.steps + ' 步';
        var panel = createComposerStatPanel('会话统计', counts, 'i-gauge', '会话统计');
        var details = document.createElement('dl');
        details.className = 'usage-details';
        details.setAttribute('data-session-stats-details', '');
        if (stats.totalDurationMs > 0) appendUsageDetail(details, '模型用时', formatCompactDuration(stats.totalDurationMs));
        if (stats.speed !== null) appendUsageDetail(details, '输出速度（TPS）', formatTokensPerSecond(stats.speed) + ' tok/s');
        panel.appendChild(details);
        showStatPopover(trigger, panel);
      }

      function openComposerUsagePopover(trigger, stats) {
        closeUsagePopover(false);
        var panel = createComposerStatPanel('Token 用量', formatExactTokens(stats.totalTokens) + ' tok', 'i-database', 'Token 用量');
        var details = document.createElement('dl');
        details.className = 'usage-details';
        details.setAttribute('data-session-stats-usage', '');
        if (stats.cacheHitPercent !== null) appendUsageDetail(details, '缓存命中', stats.cacheHitPercent + '%');
        if (stats.hasInput) appendUsageDetail(details, '未缓存输入', formatExactTokens(stats.uncachedInputTokens) + ' tok');
        if (stats.hasInput) appendUsageDetail(details, '缓存读取', formatExactTokens(stats.cacheReadTokens) + ' tok');
        if (stats.cacheWriteTokens > 0) appendUsageDetail(details, '缓存写入', formatExactTokens(stats.cacheWriteTokens) + ' tok');
        if (stats.hasOutput) appendUsageDetail(details, '输出', formatExactTokens(stats.outputTokens) + ' tok');
        panel.appendChild(details);
        showStatPopover(trigger, panel);
      }

      function openContextStatsPopover(trigger, context) {
        closeUsagePopover(false);
        var panel = document.createElement('div');
        panel.className = 'usage-popover context-stat-popover';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', '上下文已用');
        panel.tabIndex = -1;
        var head = document.createElement('div');
        head.className = 'context-stat-head';
        var headline = document.createElement('span');
        headline.className = 'context-stat-headline';
        headline.textContent = '上下文已用';
        var percent = document.createElement('span');
        percent.className = 'context-stat-percent';
        percent.textContent = context.percent + '%';
        var figures = document.createElement('span');
        figures.className = 'context-stat-figures';
        figures.textContent = '~' + formatCompactTokens(context.usedTokens) + ' / ' + formatCompactTokens(context.contextWindow);
        head.appendChild(headline);
        head.appendChild(percent);
        head.appendChild(figures);
        var bar = document.createElement('div');
        bar.className = 'context-stat-bar';
        bar.setAttribute('aria-hidden', 'true');
        var rows = [
          { key: 'systemTokens', label: '系统提示词', className: 'is-system' },
          { key: 'toolsTokens', label: '工具定义', className: 'is-tools' },
          { key: 'messageTokens', label: '对话消息', className: 'is-messages' }
        ];
        var breakdownTotal = context.systemTokens + context.toolsTokens + context.messageTokens;
        if (breakdownTotal > 0) {
          rows.forEach(function (row) {
            var width = context.percent * context[row.key] / breakdownTotal;
            if (!(width > 0)) return;
            var segment = document.createElement('div');
            segment.className = 'context-stat-segment ' + row.className;
            segment.style.width = width + '%';
            bar.appendChild(segment);
          });
        } else {
          var totalSegment = document.createElement('div');
          totalSegment.className = 'context-stat-segment';
          totalSegment.style.width = context.percent + '%';
          bar.appendChild(totalSegment);
        }
        var list = document.createElement('dl');
        list.className = 'context-stat-rows';
        rows.forEach(function (row) {
          var item = document.createElement('div');
          item.className = 'context-stat-row';
          var term = document.createElement('dt');
          var swatch = document.createElement('span');
          swatch.className = 'context-stat-swatch ' + row.className;
          swatch.setAttribute('aria-hidden', 'true');
          term.appendChild(swatch);
          term.appendChild(document.createTextNode(row.label));
          var value = document.createElement('dd');
          value.textContent = '~' + formatCompactTokens(context[row.key]);
          item.appendChild(term);
          item.appendChild(value);
          list.appendChild(item);
        });
        panel.appendChild(head);
        panel.appendChild(bar);
        panel.appendChild(list);
        showStatPopover(trigger, panel);
      }

      function toggleComposerStat(trigger, open) {
        if (usagePopover && usagePopoverTrigger === trigger) {
          closeUsagePopover(true);
          return;
        }
        open();
      }

      function renderComposerStats() {
        var dock = document.getElementById('composerDock');
        if (!dock) return;
        if (usagePopover && usagePopoverTrigger && dock.contains(usagePopoverTrigger)) closeUsagePopover(false);
        dock.textContent = '';
        var conversation = getActiveConversation();
        if (!conversation) {
          dock.hidden = true;
          return;
        }
        var stats = getConversationStats(conversation);
        if (stats.turns === 0 && !stats.hasUsage) {
          dock.hidden = true;
          return;
        }
        dock.hidden = false;
        if (stats.turns > 0) {
          var activity = createComposerStatButton('activity', 'i-gauge');
          var counts = stats.turns + ' 轮 ' + stats.steps + ' 步';
          var speed = stats.speed !== null ? formatTokensPerSecond(stats.speed) + ' tok/s' : null;
          setComposerStatReading(activity.button, counts, speed);
          activity.button.addEventListener('click', function () {
            toggleComposerStat(activity.button, function () { openComposerActivityPopover(activity.button, stats); });
          });
          dock.appendChild(activity.wrapper);
        }
        if (stats.hasUsage && stats.totalTokens > 0) {
          var usageStat = createComposerStatButton('usage', 'i-database');
          var totalText = formatCompactTokens(stats.totalTokens) + ' tok';
          var cacheText = stats.cacheHitPercent !== null ? '缓存命中 ' + stats.cacheHitPercent + '%' : null;
          setComposerStatReading(usageStat.button, totalText, cacheText);
          usageStat.button.addEventListener('click', function () {
            toggleComposerStat(usageStat.button, function () { openComposerUsagePopover(usageStat.button, stats); });
          });
          dock.appendChild(usageStat.wrapper);
        }
        var context = getContextStats(conversation);
        if (context) {
          var contextStat = createComposerStatButton('context', null);
          contextStat.button.classList.add('context-meter-trigger');
          contextStat.button.setAttribute('aria-label', '上下文已用 ' + context.percent + '%');
          contextStat.button.title = '上下文已用 ' + context.percent + '%';
          var circumference = 2 * Math.PI * 5.5;
          contextStat.button.innerHTML = '<svg class="context-meter-ring" viewBox="0 0 14 14" aria-hidden="true">'
            + '<circle class="context-meter-track" cx="7" cy="7" r="5.5"/>'
            + '<circle class="context-meter-fill" cx="7" cy="7" r="5.5" transform="rotate(-90 7 7)"/>'
            + '</svg><span class="context-meter-reading"></span>';
          contextStat.button.querySelector('.context-meter-fill').setAttribute('stroke-dasharray',
            (circumference * context.percent / 100).toFixed(2) + ' ' + circumference.toFixed(2));
          contextStat.button.querySelector('.context-meter-reading').textContent = context.percent + '%';
          contextStat.button.addEventListener('click', function () {
            toggleComposerStat(contextStat.button, function () { openContextStatsPopover(contextStat.button, context); });
          });
          dock.appendChild(contextStat.wrapper);
        }
      }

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

      function updateModelPickerTrigger() {
        if (!modelPickerBtn) return;
        var model = getAiModel(aiPreferences.model) || getAiModel(DEFAULT_AI_MODEL);
        var effort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
        var nameEl = modelPickerBtn.querySelector('.model-name');
        var effortEl = modelPickerBtn.querySelector('.reasoning-level');
        if (nameEl) nameEl.textContent = model.name;
        var effortIndex = codexEffortIndex(effort.id);
        var effortPct = codexPctFromIndex(effortIndex, AI_REASONING_EFFORTS.length);
        var effortColor = effort.id === 'off' ? '' : codexValueColorFor(effortPct);
        if (effortEl) {
          effortEl.textContent = effort.name;
          effortEl.style.color = effortColor;
        }
        var label = '选择模型和思考强度：' + model.name + '，' + effort.name;
        modelPickerBtn.setAttribute('aria-label', label);
        modelPickerBtn.title = label;
      }

      function syncModelControlsState() {
        if (modelPickerBtn) modelPickerBtn.disabled = chat.busy;
        if (!modelPickerPopover) return;
        modelPickerPopover.querySelectorAll('button').forEach(function (control) { control.disabled = chat.busy; });
        var root = modelPickerPopover.querySelector('.ces-slider-root');
        if (root) {
          root.setAttribute('data-busy', chat.busy ? '1' : '0');
          var track = root.querySelector('.ces-track');
          if (track) {
            track.tabIndex = chat.busy ? -1 : 0;
            track.setAttribute('aria-disabled', chat.busy ? 'true' : 'false');
          }
        }
      }

      function updateModelPickerPanel() {
        if (!modelPickerPopover) return;
        var model = getAiModel(aiPreferences.model) || getAiModel(DEFAULT_AI_MODEL);
        var preferenceEffort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
        var effortIndex = codexEffortIndex(preferenceEffort.id);
        var sliderRoot = modelPickerPopover.querySelector('.ces-slider-root');
        modelPickerPopover.querySelectorAll('[data-model-option]').forEach(function (option) {
          option.setAttribute('aria-checked', option.getAttribute('data-model-option') === model.id ? 'true' : 'false');
        });
        var currentModel = modelPickerPopover.querySelector('.model-picker-cell-value');
        if (currentModel) currentModel.textContent = model.name;
        if (sliderRoot) paintCodexEffort(sliderRoot, codexPctFromIndex(effortIndex, AI_REASONING_EFFORTS.length), effortIndex);
        syncModelControlsState();
        updateModelPickerTrigger();
      }

      function applyModelSelection(modelId) {
        if (chat.busy || !getAiModel(modelId)) return;
        var previousModelId = aiPreferences.model;
        aiPreferences.model = modelId;
        saveAiPreferences();
        updateModelPickerTrigger();
        updateModelPickerPanel();
        if (previousModelId !== modelId) {
          var conversation = getActiveConversation();
          if (conversation) {
            var changedAt = Date.now();
            var selectedEffort = getAiEffort(aiPreferences.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
            appendConversationEvent(conversation, 'model/selection', {
              provider: AI_PROVIDER,
              model: modelId,
              reasoningEffort: selectedEffort.id
            }, changedAt);
            conversation.updatedAt = changedAt;
            saveHistoryState();
            renderComposerStats();
            renderSessionList();
            if (activeSessionView === 'trajectory') renderTrajectoryView(conversation);
          }
        }
      }

      function applyReasoningEffort(effortId) {
        if (chat.busy || !getAiEffort(effortId)) return;
        var previousEffortId = aiPreferences.reasoningEffort;
        aiPreferences.reasoningEffort = effortId;
        saveAiPreferences();
        updateModelPickerTrigger();
        updateModelPickerPanel();
        if (previousEffortId !== effortId) {
          var conversation = getActiveConversation();
          if (conversation) {
            var changedAt = Date.now();
            appendConversationEvent(conversation, 'model/selection', {
              provider: AI_PROVIDER,
              model: getAiModel(aiPreferences.model) ? aiPreferences.model : DEFAULT_AI_MODEL,
              reasoningEffort: effortId
            }, changedAt);
            conversation.updatedAt = changedAt;
            saveHistoryState();
            renderSessionList();
            if (activeSessionView === 'trajectory') renderTrajectoryView(conversation);
          }
        }
      }

      function positionModelPicker() {
        if (!modelPickerPopover || !modelPickerBtn) return;
        var triggerRect = modelPickerBtn.getBoundingClientRect();
        var width = modelPickerPopover.offsetWidth;
        var height = modelPickerPopover.offsetHeight;
        var gutter = 8;
        var left = Math.max(gutter, Math.min(triggerRect.right - width, window.innerWidth - width - gutter));
        var top = triggerRect.top - height - 10;
        if (top < gutter) top = triggerRect.bottom + 10;
        if (top + height > window.innerHeight - gutter) top = Math.max(gutter, window.innerHeight - height - gutter);
        modelPickerPopover.style.left = Math.round(left) + 'px';
        modelPickerPopover.style.top = Math.round(top) + 'px';
      }

      function closeModelPicker(restoreFocus) {
        if (!modelPickerPopover) return;
        modelPickerPopover.remove();
        modelPickerPopover = null;
        if (modelPickerBtn) {
          modelPickerBtn.setAttribute('aria-expanded', 'false');
          if (restoreFocus && modelPickerBtn.isConnected) modelPickerBtn.focus();
        }
      }

      function showModelPickerPane(panel, pane, focus) {
        if (!panel) return;
        panel.setAttribute('data-pane', pane);
        var rootPane = panel.querySelector('[data-model-pane="root"]');
        var modelPane = panel.querySelector('[data-model-pane="model"]');
        if (rootPane) rootPane.hidden = pane !== 'root';
        if (modelPane) modelPane.hidden = pane !== 'model';
        positionModelPicker();
        if (!focus) return;
        if (pane === 'model') {
          var target = panel.querySelector('.model-option[aria-checked="true"]')
            || panel.querySelector('.model-option');
          if (target) target.focus({ preventScroll: true });
        } else {
          var cell = panel.querySelector('[data-open-model-list]');
          if (cell) cell.focus({ preventScroll: true });
        }
      }

      function openModelPicker() {
        if (!modelPickerBtn || chat.busy) return;
        closeUsagePopover(false);
        closeWorkspacePicker(false);
        closeModelPicker(false);
        var panel = document.createElement('div');
        panel.className = 'model-picker-popover';
        panel.id = 'modelPickerPanel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', '模型与思考强度');
        panel.tabIndex = -1;

        var rootPane = document.createElement('div');
        rootPane.className = 'model-picker-root';
        rootPane.setAttribute('data-model-pane', 'root');
        var modelCell = document.createElement('button');
        modelCell.type = 'button';
        modelCell.className = 'model-picker-cell';
        modelCell.setAttribute('data-open-model-list', '');
        modelCell.title = '选择模型';
        modelCell.innerHTML = '<span class="model-picker-cell-label">模型</span><span class="model-picker-cell-value"></span><svg class="icon model-picker-cell-chevron" aria-hidden="true"><use href="#i-chevron"/></svg>';
        modelCell.addEventListener('click', function () { showModelPickerPane(panel, 'model', true); });
        rootPane.appendChild(modelCell);

        var effortSection = document.createElement('section');
        effortSection.className = 'effort-section';
        effortSection.setAttribute('data-effort-section', '');
        effortSection.setAttribute('aria-label', '思考强度');
        var effortHeading = document.createElement('div');
        effortHeading.className = 'model-picker-heading';
        var effortHeadingLabel = document.createElement('span');
        effortHeadingLabel.textContent = '思考强度';
        var effortHeadingValue = document.createElement('span');
        effortHeadingValue.className = 'effort-current-value';
        effortHeading.appendChild(effortHeadingLabel);
        effortHeading.appendChild(effortHeadingValue);
        var effortControl = createCodexEffortSlider();
        effortSection.appendChild(effortHeading);
        effortSection.appendChild(effortControl);
        rootPane.appendChild(effortSection);

        var modelPane = document.createElement('div');
        modelPane.className = 'model-picker-model-pane';
        modelPane.setAttribute('data-model-pane', 'model');
        modelPane.setAttribute('role', 'group');
        modelPane.setAttribute('aria-label', '模型');
        modelPane.hidden = true;
        var modelList = document.createElement('div');
        modelList.className = 'model-option-list';
        modelList.id = 'modelPickerOptions';
        modelList.setAttribute('role', 'menu');
        modelList.setAttribute('aria-label', '模型');
        var modelGroup = document.createElement('div');
        modelGroup.className = 'model-option-group';
        modelGroup.setAttribute('role', 'group');
        modelGroup.setAttribute('aria-labelledby', 'modelPickerProviderLabel');
        var providerLabel = document.createElement('div');
        providerLabel.className = 'model-option-group-label';
        providerLabel.id = 'modelPickerProviderLabel';
        providerLabel.textContent = 'DeepSeek API';
        modelGroup.appendChild(providerLabel);
        AI_MODELS.forEach(function (model) {
          var option = document.createElement('button');
          option.type = 'button';
          option.className = 'model-option';
          option.setAttribute('role', 'menuitemradio');
          option.setAttribute('data-model-option', model.id);
          option.setAttribute('aria-checked', 'false');
          option.tabIndex = -1;
          option.title = '请求模型 ID：' + model.id;
          option.innerHTML = '<span class="model-option-copy"><span class="model-option-name"></span></span><svg class="icon model-option-check" aria-hidden="true"><use href="#i-check"/></svg>';
          option.querySelector('.model-option-name').textContent = model.name;
          option.addEventListener('click', function () {
            applyModelSelection(model.id);
            closeModelPicker(true);
          });
          option.addEventListener('keydown', function (event) {
            var visible = Array.prototype.slice.call(panel.querySelectorAll('[data-model-option]'));
            var index = visible.indexOf(option);
            var next = null;
            if (event.key === 'ArrowDown') next = visible[(index + 1) % visible.length];
            else if (event.key === 'ArrowUp') next = visible[(index - 1 + visible.length) % visible.length];
            else if (event.key === 'Home') next = visible[0];
            else if (event.key === 'End') next = visible[visible.length - 1];
            if (next) { event.preventDefault(); next.focus({ preventScroll: true }); }
          });
          modelGroup.appendChild(option);
        });
        modelList.appendChild(modelGroup);
        modelPane.appendChild(modelList);

        panel.appendChild(rootPane);
        panel.appendChild(modelPane);
        // 指针按在浮层按钮上时不让它抢走对话框焦点。虽然没有搜索输入框了，这仍能避免触屏
        // pointerdown/pointerup 之间焦点来回切换造成按钮位移、点击落空。
        panel.addEventListener('mousedown', function (event) {
          if (event.button !== 0 || !event.target.closest) return;
          if (event.target.closest('button')) event.preventDefault();
        });
        document.body.appendChild(panel);
        modelPickerPopover = panel;
        modelPickerBtn.setAttribute('aria-expanded', 'true');
        updateModelPickerPanel();
        showModelPickerPane(panel, 'root', false);
        positionModelPicker();
        modelCell.focus({ preventScroll: true });
      }

      modelPickerBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        if (modelPickerPopover) closeModelPicker(true);
        else openModelPicker();
      });
      document.addEventListener('click', function (event) {
        if (!modelPickerPopover) return;
        if (modelPickerPopover.contains(event.target) || (modelPickerBtn && modelPickerBtn.contains(event.target))) return;
        closeModelPicker(false);
      });
      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape' || !modelPickerPopover) return;
        event.preventDefault();
        if (modelPickerPopover.getAttribute('data-pane') === 'model') {
          showModelPickerPane(modelPickerPopover, 'root', true);
          return;
        }
        closeModelPicker(true);
      });
      document.addEventListener('click', function (event) {
        if (!usagePopover) return;
        if (usagePopover.contains(event.target)) return;
        if (usagePopoverTrigger && usagePopoverTrigger.contains(event.target)) return;
        closeUsagePopover(false);
      });
      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape' || !usagePopover) return;
        event.preventDefault();
        closeUsagePopover(true);
      });
      if (conversationScroll) conversationScroll.addEventListener('scroll', function () {
        if (usagePopover) closeUsagePopover(false);
        updateBackToBottomButton();
      }, { passive: true });
      function createUserTurn(text, time) {
        var userTurn = document.createElement('div');
        userTurn.className = 'user-turn';
        var bubble = document.createElement('div');
        bubble.className = 'user-bubble';
        bubble.textContent = text;
        userTurn.appendChild(bubble);
        var actions = document.createElement('div');
        actions.className = 'message-actions';
        actions.setAttribute('role', 'group');
        actions.setAttribute('aria-label', '用户消息操作');
        appendMessageTime(actions, time);
        appendCopyAction(actions, text);
        userTurn.appendChild(actions);
        return userTurn;
      }

      function enhanceLazyMedia(root) {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll('img').forEach(function (image) {
          if (!image.hasAttribute('loading')) image.loading = 'lazy';
          if (!image.hasAttribute('decoding')) image.decoding = 'async';
          image.draggable = false;
        });
      }

      function hydrateLazyAssistantBody(body) {
        if (!body || body.getAttribute('data-lazy-markdown') !== 'pending') return;
        if (lazyContentObserver) lazyContentObserver.unobserve(body);
        var hydrate = body._lazyMarkdownHydrator;
        body.removeAttribute('data-lazy-markdown');
        body.removeAttribute('aria-busy');
        body._lazyMarkdownHydrator = null;
        if (typeof hydrate === 'function') hydrate();
        enhanceLazyMedia(body);
        refreshStickyDisclosures();
      }

      function registerLazyAssistantBody(body, hydrate) {
        body.setAttribute('data-lazy-markdown', 'pending');
        body.setAttribute('aria-busy', 'true');
        body._lazyMarkdownHydrator = hydrate;
        if (typeof IntersectionObserver !== 'function' || !conversationScroll) {
          hydrateLazyAssistantBody(body);
          return;
        }
        if (!lazyContentObserver) {
          lazyContentObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) hydrateLazyAssistantBody(entry.target);
            });
          }, { root: conversationScroll, rootMargin: '720px 0px 720px 0px' });
        }
        lazyContentObserver.observe(body);
      }

      function resetLazyContentObserver() {
        if (lazyContentObserver) {
          lazyContentObserver.disconnect();
          lazyContentObserver = null;
        }
      }

      function renderStoredAssistant(message, conversation) {
        var element = assistantTemplate.cloneNode(true);
        var isError = !!(message.error && typeof message.error.message === 'string');
        var isInterrupted = !isError && message.interrupted === true;
        var isIntermediate = !isError && message.intermediate === true;
        // stopped 必须独立于 error：停止不弹红框、不进失败统计；它的“已停止”标记只贴在
        // 渲染后的正文末尾，不在 message.content 里，复制和发给模型时都不会带上。
        element.setAttribute('data-status', isError ? 'error' : ((isInterrupted || message.turnStatus === 'aborted') ? 'stopped' : 'done'));
        element.removeAttribute('aria-busy');
        var body = element.querySelector('.assistant-body');
        if (isIntermediate && !message.content) {
          body.hidden = true;
        } else {
          body.innerHTML = '<div class="lazy-content-placeholder" aria-hidden="true">内容按需加载</div>';
          registerLazyAssistantBody(body, function () {
            body.innerHTML = assistantMarkdown.renderMarkdown(message.content || '');
            if (isInterrupted) {
              var stoppedMarker = document.createElement('span');
              stoppedMarker.className = 'assistant-stopped';
              stoppedMarker.textContent = '已停止';
              body.appendChild(stoppedMarker);
            }
          });
        }
        var modelLabel = element.querySelector('.assistant-model');
        if (modelLabel) modelLabel.textContent = message.model || DEFAULT_AI_MODEL;
        var reasoningRow = element.querySelector('.reasoning-row');
        var reasoningBody = element.querySelector('.reasoning-body');
        if (message.reasoning) {
          var reasoningState = { reasoningSeen: true, reasoning: message.reasoning };
          reasoningRow.hidden = false;
          reasoningRow.setAttribute('aria-expanded', 'false');
          reasoningRow.querySelector('.reasoning-label').textContent =
            '已思考 ' + Math.max(1, Math.round((message.reasoningMs || 0) / 1000)) + ' 秒';
          reasoningBody.hidden = true;
          wireReasoningToggle(reasoningRow, reasoningBody, reasoningState);
        } else {
          reasoningRow.hidden = true;
          reasoningBody.hidden = true;
        }
        if (!isError && (message.finishReason === 'length' || message.finishReason === 'max_tokens' || message.finishReason === 'max-tokens' || message.maxTokens === true)) {
          var note = document.createElement('p');
          note.className = 'assistant-note';
          note.textContent = '回答已达到长度上限，内容可能未完整。';
          element.appendChild(note);
        }
        renderAssistantProcess(element, message, conversation);
        renderStoredToolCalls(element, message);
        if (isError) appendTurnErrorBox(element, message.error.message);
        else if (message.syntheticStopped !== true && !isIntermediate && !(Array.isArray(message.toolCalls) && message.toolCalls.length)) {
          attachAssistantFooter(element, message, conversation);
        }
        return element;
      }

      function createConversationMessageElement(message, conversation) {
        if (message.role === 'user') return createUserTurn(message.content, message.time);
        if (message.role === 'assistant') return renderStoredAssistant(message, conversation);
        if (message.role === 'question-answer') return createQuestionAnswerBubble(message);
        return null;
      }

      function updateThreadLoadEarlierLabel(button) {
        var remaining = Math.max(0, threadRenderedStart);
        button.textContent = '加载更早消息（还有 ' + remaining + ' 条）';
        button.setAttribute('aria-label', '加载更早的聊天消息，还有 ' + remaining + ' 条');
      }

      function disconnectThreadLoadEarlierObserver() {
        if (threadLoadObserver) {
          threadLoadObserver.disconnect();
          threadLoadObserver = null;
        }
      }

      function observeThreadLoadEarlier(button, conversation) {
        disconnectThreadLoadEarlierObserver();
        if (!button || typeof IntersectionObserver !== 'function' || !conversationScroll) return;
        threadLoadObserver = new IntersectionObserver(function (entries) {
          if (entries.some(function (entry) { return entry.isIntersecting; })) loadEarlierConversationMessages(conversation);
        }, { root: conversationScroll, rootMargin: '600px 0px 0px 0px' });
        threadLoadObserver.observe(button);
      }

      function createThreadLoadEarlierButton(conversation) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'thread-load-earlier';
        updateThreadLoadEarlierLabel(button);
        button.addEventListener('click', function () { loadEarlierConversationMessages(conversation); });
        observeThreadLoadEarlier(button, conversation);
        return button;
      }

      function loadEarlierConversationMessages(conversation) {
        if (!conversation || chat.activeId !== conversation.id || threadRenderedConversationId !== conversation.id || threadRenderedStart <= 0) return;
        var previousHeight = conversationScroll ? conversationScroll.scrollHeight : 0;
        var previousTop = conversationScroll ? conversationScroll.scrollTop : 0;
        var newStart = Math.max(0, threadRenderedStart - AI_MESSAGE_RENDER_BATCH);
        var fragment = document.createDocumentFragment();
        for (var index = newStart; index < threadRenderedStart; index++) {
          var element = createConversationMessageElement(conversation.messages[index], conversation);
          if (element) fragment.appendChild(element);
        }
        var loader = thread.querySelector(':scope > .thread-load-earlier');
        // 顺序必须是“加载按钮 → 更早消息 → 原先最老消息”；插到 loader 后面，用户滚动位置
        // 由下面的 scrollHeight 差值补回，旧内容不跳，加载按钮仍留在列表最前。
        thread.insertBefore(fragment, loader ? loader.nextSibling : thread.firstChild);
        threadRenderedStart = newStart;
        if (threadRenderedStart === 0) {
          if (loader) loader.remove();
          disconnectThreadLoadEarlierObserver();
        } else if (loader) {
          updateThreadLoadEarlierLabel(loader);
          observeThreadLoadEarlier(loader, conversation);
        }
        if (conversationScroll) conversationScroll.scrollTop = previousTop + (conversationScroll.scrollHeight - previousHeight);
        updateBackToBottomButton();
        refreshStickyDisclosures();
      }

      function renderConversation(conversation) {
        if (!thread) return;
        syncTrajectoryConversation(conversation);
        stopActiveSpeech();
        closeUsagePopover(false);
        resetLazyContentObserver();
        disconnectThreadLoadEarlierObserver();
        thread.textContent = '';
        threadRenderedConversationId = conversation.id;
        threadRenderedStart = Math.max(0, conversation.messages.length - AI_MESSAGE_RENDER_BATCH);
        if (threadRenderedStart > 0) thread.appendChild(createThreadLoadEarlierButton(conversation));
        for (var index = threadRenderedStart; index < conversation.messages.length; index++) {
          var element = createConversationMessageElement(conversation.messages[index], conversation);
          if (element) thread.appendChild(element);
        }
        setView('chat', conversation.title || '新会话');
        updateWorkspaceContext();
        scrollToBottom();
        requestAnimationFrame(scrollToBottom);
        renderComposerStats();
        applyConversationView();
        refreshStickyDisclosures();
      }

      function conversationMatchesSearch(conversation, terms) {
        if (!terms.length) return true;
        var haystack = conversation.title + ' ' + getWorkspaceName(conversation.workspaceId) + ' ' + conversation.id;
        for (var i = 0; i < conversation.messages.length; i++) {
          haystack += ' ' + conversation.messages[i].content;
          if (Array.isArray(conversation.messages[i].contextInjections)) {
            conversation.messages[i].contextInjections.forEach(function (contextInjection) {
              haystack += ' ' + contextInjection.sourceKind + ' ' + (contextInjection.summary || '') + ' ' + contextInjection.content;
            });
          }
          if (conversation.messages[i].error && conversation.messages[i].error.message) {
            haystack += ' ' + conversation.messages[i].error.message;
          }
        }
        haystack = haystack.toLowerCase();
        for (var j = 0; j < terms.length; j++) {
          if (haystack.indexOf(terms[j]) < 0) return false;
        }
        return true;
      }

      function orderedConversations(items) {
        var leading = [];
        var rest = [];
        items.forEach(function (conversation) {
          if (conversation.pinned && !conversation.archived) leading.push(conversation);
          else rest.push(conversation);
        });
        function arrange(list) {
          if (viewOptions.orderBy === 'updated') {
            return list.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; });
          }
          return list.slice();
        }
        return arrange(leading).concat(arrange(rest));
      }

      function appendEmptySessions(text, offerViewOthers) {
        var empty = document.createElement('div');
        empty.className = 'session-empty';
        empty.textContent = text;
        if (offerViewOthers) {
          var action = document.createElement('button');
          action.type = 'button';
          action.className = 'session-empty-action';
          action.textContent = '查看其他会话';
          action.addEventListener('click', function () { applyViewOption('archive', 'default'); });
          empty.appendChild(document.createElement('br'));
          empty.appendChild(action);
        }
        sessionList.appendChild(empty);
      }

      // Early levels use a regular 12px step; deeper levels compact to `deepStep`
      // without flattening. Sessions align with the text of their parent heading.
      function workspaceTreeIndent(depth, deepStep) {
        var resolved = Math.max(0, Math.min(1024, Math.floor(Number(depth) || 0)));
        return 10 + Math.min(resolved, 4) * 12 + Math.max(0, resolved - 4) * deepStep;
      }

      function appendSessionButton(conversation, depth) {
        var row = document.createElement('div');
        row.className = 'session-row';
        row.setAttribute('data-conversation-id', conversation.id);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'session' + (conversation.id === chat.activeId ? ' active' : '') + (conversation.archived ? ' archived' : '');
        // A conversation is a leaf beneath its workspace: align its label with the
        // workspace chevron instead of adding another full text-indent step.
        if (depth > 0) button.style.paddingLeft = workspaceTreeIndent(depth, 5) + 'px';
        if (depth >= 12) button.classList.add('session-deep');
        button.setAttribute('role', 'treeitem');
        button.setAttribute('title', conversation.archived ? conversation.title + '（已归档）' : conversation.title);
        if (conversation.id === chat.activeId) button.setAttribute('aria-current', 'true');
        if (conversation.unread) {
          var unreadDot = document.createElement('span');
          unreadDot.className = 'session-unread-dot';
          unreadDot.title = '未读';
          unreadDot.setAttribute('role', 'img');
          unreadDot.setAttribute('aria-label', '未读');
          button.appendChild(unreadDot);
        }
        if (chat.busy && conversation.id === chat.activeId) {
          var state = document.createElement('span');
          state.className = 'session-state';
          state.textContent = '进行中';
          button.appendChild(state);
        }
        var label = document.createElement('span');
        label.className = 'session-label';
        label.textContent = conversation.title;
        var time = document.createElement('span');
        time.className = 'session-time';
        time.textContent = formatRelativeTime(conversation.updatedAt);
        button.appendChild(label);
        button.appendChild(time);
        if (conversation.pinned && !conversation.archived) {
          var pinIndicator = document.createElement('span');
          pinIndicator.className = 'session-pin-indicator';
          pinIndicator.title = '已置顶';
          pinIndicator.setAttribute('role', 'img');
          pinIndicator.setAttribute('aria-label', '已置顶');
          pinIndicator.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>';
          button.appendChild(pinIndicator);
        }
        button.addEventListener('click', function () { openConversation(conversation.id); });
        row.appendChild(button);
        var actions = document.createElement('div');
        actions.className = 'session-row-actions';
        var menuButton = document.createElement('button');
        menuButton.type = 'button';
        menuButton.className = 'icon-btn session-menu-btn';
        menuButton.setAttribute('aria-label', '会话“' + conversation.title + '”的操作');
        menuButton.title = '会话操作';
        menuButton.setAttribute('aria-haspopup', 'menu');
        menuButton.setAttribute('aria-expanded', 'false');
        menuButton.setAttribute('aria-controls', 'sessionActionsMenu');
        menuButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-more"/></svg>';
        menuButton.addEventListener('click', function (event) {
          event.stopPropagation();
          menuButton.focus({ preventScroll: true });
          toggleSessionActionsMenu(conversation.id, menuButton);
        });
        menuButton.addEventListener('keydown', function (event) {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          event.stopPropagation();
          menuButton.focus({ preventScroll: true });
          openSessionActionsMenu(conversation.id, menuButton, true);
        });
        actions.appendChild(menuButton);
        var archiveButton = document.createElement('button');
        archiveButton.type = 'button';
        archiveButton.className = 'icon-btn session-archive';
        archiveButton.setAttribute('aria-label', conversation.archived ? '取消归档' : '归档会话');
        archiveButton.title = conversation.archived ? '取消归档' : '归档会话';
        archiveButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' +
          (conversation.archived ? 'i-unarchive' : 'i-archive') + '"/></svg>';
        archiveButton.addEventListener('click', function (event) {
          event.stopPropagation();
          toggleArchived(conversation.id);
        });
        actions.appendChild(archiveButton);
        if (!conversation.archived) {
          var pinButton = document.createElement('button');
          pinButton.type = 'button';
          pinButton.className = 'icon-btn session-pin' + (conversation.pinned ? ' is-pinned' : '');
          pinButton.setAttribute('aria-label', conversation.pinned ? '取消置顶' : '置顶会话');
          pinButton.title = conversation.pinned ? '取消置顶' : '置顶会话';
          pinButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg>';
          pinButton.addEventListener('click', function (event) {
            event.stopPropagation();
            toggleConversationPin(conversation.id);
          });
          actions.appendChild(pinButton);
        }
        row.appendChild(actions);
        sessionList.appendChild(row);
      }

      function matchesArchivedFilter(conversation, filter) {
        if (filter === 'only') return !!conversation.archived;
        if (filter === 'show') return true;
        return !conversation.archived;
      }

      function getWorkspaceChildren(parentId) {
        return workspaces.filter(function (workspace) {
          return (workspace.parentId || null) === (parentId || null);
        });
      }

      function subtreeHasMatches(workspaceId, matched) {
        for (var i = 0; i < matched.length; i++) {
          if (matched[i].workspaceId === workspaceId) return true;
        }
        var children = getWorkspaceChildren(workspaceId);
        for (var j = 0; j < children.length; j++) {
          if (subtreeHasMatches(children[j].id, matched)) return true;
        }
        return false;
      }

      function closeWorkspaceActionsMenu(restoreFocus) {
        var trigger = workspaceActionsTrigger;
        if (workspaceActionsMenu) workspaceActionsMenu.hidden = true;
        workspaceActionsTargetId = null;
        workspaceActionsTrigger = null;
        if (!trigger) return;
        trigger.setAttribute('aria-expanded', 'false');
        var group = trigger.closest('.workspace-group');
        if (group) group.classList.remove('menu-open');
        if (restoreFocus && trigger.isConnected) trigger.focus();
      }

      function positionWorkspaceActionsMenu() {
        if (!workspaceActionsMenu || !workspaceActionsTrigger) return;
        var triggerRect = workspaceActionsTrigger.getBoundingClientRect();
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
        workspaceActionsTargetId = workspaceId;
        workspaceActionsTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        var group = trigger.closest('.workspace-group');
        if (group) group.classList.add('menu-open');
        workspaceActionsMenu.setAttribute('aria-label', '工作区“' + workspace.name + '”的操作');
        var hasUnarchived = conversations.some(function (conversation) {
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
        if (workspaceActionsTargetId === workspaceId && workspaceActionsTrigger === trigger && !workspaceActionsMenu.hidden) {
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
        workspaces.forEach(function (workspace) {
          var option = document.createElement('button');
          option.type = 'button';
          option.className = 'workspace-picker-option';
          option.setAttribute('role', 'menuitemradio');
          option.setAttribute('aria-checked', workspace.id === activeWorkspaceId ? 'true' : 'false');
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
        isTrajectoryActive: function () { return activeSessionView === 'trajectory'; }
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
          var selected = view === activeSessionView && hasConversation;
          tab.classList.toggle('active', selected);
          tab.setAttribute('aria-selected', selected ? 'true' : 'false');
          tab.tabIndex = selected ? 0 : -1;
          tab.disabled = view === 'trajectory' && !hasConversation;
        });
      }

      function applyConversationView() {
        var conversation = getActiveConversation();
        if (!conversation) activeSessionView = 'chat';
        var trajectory = !!conversation && activeSessionView === 'trajectory';
        main.setAttribute('data-conversation-view', trajectory ? 'trajectory' : 'chat');
        if (!trajectory) {
          document.body.classList.remove('trajectory-inspector-open');
          var oldInspectorShield = document.querySelector('.trajectory-inspector-shield');
          if (oldInspectorShield) oldInspectorShield.remove();
        }
        if (trajectoryView) trajectoryView.hidden = !trajectory;
        syncSessionTabsState();
        if (trajectory) renderTrajectoryView(conversation);
        updateBackToBottomButton();
      }

      function setConversationView(view) {
        if (view !== 'chat' && view !== 'trajectory') return;
        if (view === 'trajectory' && !getActiveConversation()) return;
        if (view === activeSessionView) {
          if (view === 'trajectory') renderTrajectoryView(getActiveConversation());
          return;
        }
        var previous = activeSessionView;
        if (previous === 'chat' && conversationScroll) var previousScroll = conversationScroll.scrollTop;
        activeSessionView = view;
        closeViewOptions();
        closeWorkspaceActionsMenu(false);
        closeSessionActionsMenu(false);
        closeWorkspacePicker(false);
        closeConversationMoreMenu(false);
        // 轨迹从顶部开始读；先归零再渲染，否则分页观察器会拿到聊天页遗留的底部滚动位置，
        // 在切换后的第一帧就误以为已经滚到底部而多加载一批。
        if (conversationScroll && view === 'trajectory') conversationScroll.scrollTop = 0;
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
        var trigger = sessionActionsTrigger;
        if (sessionActionsMenu) sessionActionsMenu.hidden = true;
        sessionActionsTargetId = null;
        sessionActionsTrigger = null;
        if (!trigger) return;
        trigger.setAttribute('aria-expanded', 'false');
        var row = trigger.closest('.session-row');
        if (row) row.classList.remove('menu-open');
        if (restoreFocus && trigger.isConnected) trigger.focus();
      }

      function positionSessionActionsMenu() {
        if (!sessionActionsMenu || !sessionActionsTrigger) return;
        var triggerRect = sessionActionsTrigger.getBoundingClientRect();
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
        sessionActionsTargetId = conversationId;
        sessionActionsTrigger = trigger;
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
        if (sessionActionsTargetId === conversationId && sessionActionsTrigger === trigger && !sessionActionsMenu.hidden) {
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
        heading.className = 'workspace-title' + (workspace.id === activeWorkspaceId ? ' active' : '');
        heading.title = workspace.name;
        heading.setAttribute('aria-pressed', workspace.id === activeWorkspaceId ? 'true' : 'false');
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
        var terms = searchOpen ? searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
        var archivedFilter = viewOptions.archivedFilter;
        var visibleConversations = conversations.filter(function (conversation) {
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
            } else if (!terms.length && workspace.id === activeWorkspaceId &&
              !children.some(function (child) { return subtreeHasMatches(child.id, matched); })) {
              appendEmptySessions('暂无会话');
            }
            children.forEach(function (child, childIndex) { renderBranch(child, depth + 1, childIndex); });
          };
          getWorkspaceChildren(null).forEach(function (workspace, index) { renderBranch(workspace, 0, index); });
          return;
        }
        workspaces.forEach(function (workspace, index) {
          var items = matched.filter(function (conversation) {
            return conversation.workspaceId === workspace.id;
          });
          if ((terms.length || archivedFilter === 'only') && !items.length) return;
          var expanded = terms.length > 0 || !workspace.collapsed;
          appendWorkspaceHeading(workspace, 0, expanded, index > 0);
          if (!expanded) return;
          if (!items.length) {
            if (!terms.length && workspace.id === activeWorkspaceId) appendEmptySessions('暂无会话');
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
        if (!searchOpen) {
          searchOpen = true;
          if (workspaceHead) workspaceHead.hidden = true;
          if (workspaceSearch) workspaceSearch.hidden = false;
          if (sessionSearchBtn) sessionSearchBtn.setAttribute('aria-expanded', 'true');
          renderSessionList();
        }
        if (sessionSearchInput) sessionSearchInput.focus();
      }

      function closeSearch() {
        if (!searchOpen) return;
        searchOpen = false;
        searchQuery = '';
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
        activeSessionView = 'chat';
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
        for (var i = 0; i < conversations.length; i++) {
          if (conversations[i].id === id) { conversation = conversations[i]; break; }
        }
        if (!conversation) return;
        if (conversation.archived) {
          showToast('已归档的会话不可打开，请先取消归档。');
          return;
        }
        activeWorkspaceId = conversation.workspaceId;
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
        activeWorkspaceId = workspace.id;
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
          activeWorkspaceId = workspace.id;
          updateWorkspaceContext();
        }
        saveHistoryState();
        renderSessionList();
      }

      function toggleArchived(id) {
        if (blockWhileBusy()) return;
        var conversation = null;
        for (var i = 0; i < conversations.length; i++) {
          if (conversations[i].id === id) { conversation = conversations[i]; break; }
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
        for (var i = 0; i < conversations.length; i++) {
          if (conversations[i].id === id) { index = i; break; }
        }
        if (index < 0) return;
        var conversation = conversations[index];
        if (!window.confirm('删除会话「' + conversation.title + '」？删除后无法恢复。')) return;
        var wasActive = chat.activeId === conversation.id;
        conversations.splice(index, 1);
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
        var candidates = conversations.filter(function (conversation) {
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
        conversations.forEach(function (conversation) { taken[conversation.title] = true; });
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
        var sourceIndex = conversations.indexOf(source);
        if (sourceIndex < 0) conversations.unshift(forked);
        else conversations.splice(sourceIndex, 0, forked);
        var workspace = getWorkspace(source.workspaceId);
        while (workspace) {
          workspace.collapsed = false;
          workspace = getWorkspace(workspace.parentId);
        }
        if (viewOptions.archivedFilter === 'only') viewOptions.archivedFilter = 'default';
        activeWorkspaceId = source.workspaceId;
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
        workspaces.forEach(function (workspace) { usedNames[workspace.name] = true; });
        var name = '新工作区';
        var number = 2;
        while (usedNames[name]) {
          name = '新工作区 ' + number;
          number += 1;
        }
        var workspace = { id: newId('w'), name: name, createdAt: Date.now(), collapsed: false, parentId: parentId };
        workspaces.push(workspace);
        var ancestor = getWorkspace(parentId);
        while (ancestor) {
          ancestor.collapsed = false;
          ancestor = getWorkspace(ancestor.parentId);
        }
        activeWorkspaceId = workspace.id;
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
        for (var i = 0; i < workspaces.length; i++) {
          if (workspaces[i].id !== id && workspaces[i].name === nextName) {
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
          workspaces.push(bucket);
        }
        var moved = 0;
        var promotedParentId = workspace.parentId || null;
        workspaces.forEach(function (item) {
          if (item.parentId === id) item.parentId = promotedParentId;
        });
        conversations.forEach(function (conversation) {
          if (conversation.workspaceId !== id) return;
          conversation.workspaceId = bucket.id;
          moved += 1;
        });
        workspaces = workspaces.filter(function (item) { return item.id !== id; });
        var currentConversation = getActiveConversation();
        if (activeWorkspaceId === id) {
          activeWorkspaceId = currentConversation ? currentConversation.workspaceId : bucket.id;
        }
        if (currentConversation && currentConversation.workspaceId === bucket.id) activeWorkspaceId = bucket.id;
        if (currentConversation && currentConversation.workspaceId === bucket.id && main.getAttribute('data-view') === 'chat') {
          title.textContent = bucket.name;
        }
        saveHistoryState();
        renderSessionList();
        updateWorkspaceContext();
        showToast(moved ? '已删除工作区，' + moved + ' 个会话已移到「未分类」' : '已删除工作区');
      }

      function normalizeTurnError(error) {
        var message = error && error.message ? String(error.message) : String(error || '未知错误');
        if (!message) message = '未知错误';
        if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
          message = '网络连接失败，请检查网络或代理是否可用。';
        }
        if (/Token 签发失败: HTTP 403/.test(message)) {
          message += ' 当前页面域名未获代理授权，请从 https://szm.miaoxintechnology.com 访问。';
        }
        return message;
      }

      function appendTurnErrorBox(element, message) {
        var box = document.createElement('div');
        box.className = 'turn-error';
        box.setAttribute('role', 'alert');
        var errorTitle = document.createElement('div');
        errorTitle.className = 'turn-error-title';
        errorTitle.textContent = '本轮运行失败';
        var detail = document.createElement('div');
        detail.textContent = message;
        box.appendChild(errorTitle);
        box.appendChild(detail);
        element.appendChild(box);
      }

      function showTurnError(element, message) {
        var stick = isNearBottom();
        appendTurnErrorBox(element, message);
        if (stick) scrollToBottom();
      }

      function finishTurn(turn) {
        turn.thinking = false;
        // stopping 只是按钮上“正在停止…”那段过渡；真正的取消意图 stopRequested 还要留给
        // 尚未退出的回调继续判断，所以这里只清前者。
        turn.stopping = false;
        turn.element.removeAttribute('aria-busy');
        chat.busy = false;
        chat.turn = null;
        renderSessionList();
        renderComposerStats();
        if (activeSessionView === 'trajectory') renderTrajectoryView(getActiveConversation());
        syncSendState();
      }

      function errorFailureRecord(error, message, fallbackCode) {
        var raw = {
          message: message,
          code: error && typeof error.code === 'string' && error.code ? error.code : fallbackCode
        };
        if (!raw.code) raw.code = 'UNKNOWN';
        if (error) {
          ['status', 'providerRetryAfterMs', 'requestId', 'traceId', 'offloadImages'].forEach(function (key) {
            if (error[key] !== undefined) raw[key] = error[key];
          });
        }
        return normalizeLlmFailure(raw);
      }

      function recordFailedTurn(conversation, turn, errorMessage, errorCode, finishReason, reasoningMs, completedAt, errorSource) {
        var stepNumber = turn.stepNumber || 1;
        var attemptData = createAssistantHistoryData(
          turn.turnNumber, stepNumber, turn.modelId || DEFAULT_AI_MODEL,
          turn.reasoningSeen ? turn.reasoning : '', turn.text,
          {
            attempt: true,
            finishReason: finishReason,
            timing: turn.reasoningSeen ? { reasoningMs: reasoningMs } : null
          }
        );
        appendConversationEvent(conversation, 'assistant/attempt', attemptData, completedAt);
        appendConversationEvent(conversation, 'step/end', { turn: turn.turnNumber, step: stepNumber }, completedAt);
        var error = errorFailureRecord(errorSource, errorMessage, errorCode || 'UNKNOWN');
        appendConversationEvent(conversation, 'turn/end', {
          turn: turn.turnNumber,
          reason: { kind: 'error', error: error }
        }, completedAt);
        conversation.updatedAt = completedAt;
        saveHistoryState();
      }

      function stoppedGenerationError() {
        var error = new Error('生成已停止。');
        error.name = 'AbortError';
        error.code = 'ABORTED';
        return error;
      }

      function recordStoppedTurn(conversation, turn, stoppedAt) {
        // 结案顺序按 DSH：先决定这一轮是“已交付的半截回答”还是“没交付的尝试”，
        // 再 close step、最后 turn/end aborted。两条路都不写 error，也不进重试。
        var reasoningEnd = turn.reasoningEndedAt === null ? stoppedAt : turn.reasoningEndedAt;
        var reasoningStart = turn.reasoningStartedAt === null ? turn.startedAt : turn.reasoningStartedAt;
        var timing = {};
        if (turn.reasoningSeen) timing.reasoningMs = Math.max(0, reasoningEnd - reasoningStart);
        if (turn.firstDeltaAt !== null) timing.decodeMs = Math.max(0, stoppedAt - turn.firstDeltaAt);
        var hasPartialContent = !!(turn.reasoning || turn.text);
        var stepNumber = turn.stepNumber || 1;
        if (hasPartialContent) {
          // interrupted 是 surface assistant/message 的标记；aborted 的原因放 turn/end，不在
          // 这里再补一个 finishReason。usage/replayState 只用流里已经收到的那些，拿不到就空着。
          var interruptedData = createAssistantHistoryData(
            turn.turnNumber, stepNumber, turn.modelId || DEFAULT_AI_MODEL,
            turn.reasoningSeen ? turn.reasoning : '', turn.text,
            {
              interrupted: true,
              replayState: replayStateFromStreamMeta(turn.streamMeta),
              timing: timing,
              usage: turn.streamUsage || null
            }
          );
          appendConversationEvent(conversation, 'assistant/message', interruptedData, stoppedAt);
        } else {
          // 什么都没有时不能写一条空的 assistant/message（模型历史会多一条空回复）。
          // DSH 也把这种取消落成 assistant/attempt，它不算已交付内容。
          var stoppedAttempt = createAssistantHistoryData(
            turn.turnNumber, stepNumber, turn.modelId || DEFAULT_AI_MODEL,
            '', '', { attempt: true }
          );
          appendConversationEvent(conversation, 'assistant/attempt', stoppedAttempt, stoppedAt);
        }
        appendConversationEvent(conversation, 'step/end', { turn: turn.turnNumber, step: stepNumber }, stoppedAt);
        appendConversationEvent(conversation, 'turn/end', {
          turn: turn.turnNumber,
          reason: { kind: 'aborted', reason: { kind: 'user' } }
        }, stoppedAt);
        conversation.updatedAt = stoppedAt;
        saveHistoryState();
      }

      // 重试退避原来是裸的 setTimeout。退避可以到 10 秒，用户按下停止后不该还盯着
      // “后重试…”等计时走完。这里把 abort 变成 Promise 的提前完成信号，醒来以后
      // 由调用方看 stopRequested 决定是继续重试还是抛给停止结案。
      function waitForTurnDelay(turn, delayMs) {
        return new Promise(function (resolve) {
          var controller = turn.controller;
          if (!controller || controller.signal.aborted || turn.stopRequested) {
            resolve();
            return;
          }
          var timer = null;
          function finish() {
            // 两个出口清同一个 timer、摘同一个监听；谁先来谁收尾，Promise 不会走两次。
            if (timer !== null) clearTimeout(timer);
            controller.signal.removeEventListener('abort', finish);
            resolve();
          }
          timer = setTimeout(finish, delayMs);
          controller.signal.addEventListener('abort', finish, { once: true });
        });
      }

      function startResponse(requestMessages, turn, conversation, requestConfig) {
        var requestOptions = buildAIRequestOptions(requestConfig.model, requestConfig.reasoningEffort);
        var retryId = newId('retry');
        var retryCount = 0;

        function retryDelayForFailure(error, retryNumber) {
          var providerDelay = error && typeof error.providerRetryAfterMs === 'number' && isFinite(error.providerRetryAfterMs)
            ? error.providerRetryAfterMs
            : null;
          if (providerDelay !== null && providerDelay > 0) {
            // DSH normal mode: a provider delay inside the max bound replaces local backoff;
            // a delay beyond max means do not retry instead of sleeping past the configured cap.
            return providerDelay <= AI_RETRY_MAX_DELAY_MS ? providerDelay : null;
          }
          var exponent = Math.min(retryNumber - 1, 1024);
          var exponential = Math.min(AI_RETRY_INITIAL_DELAY_MS * Math.pow(2, exponent), AI_RETRY_MAX_DELAY_MS);
          var jitter = 1 - AI_RETRY_JITTER_RATIO + 2 * AI_RETRY_JITTER_RATIO * Math.random();
          return Math.min(exponential * jitter, AI_RETRY_MAX_DELAY_MS);
        }

        function retryFailureRecord(error) {
          return errorFailureRecord(error, normalizeTurnError(error), 'UNKNOWN');
        }

        // abort 只是断开连接，不代表回调就不会再来：已经排进事件队列的 delta、已经 resolve
        // 的成功结果都可能在点击之后进入这里。每个入口都重新确认“还是这一轮、且没停”，
        // 这样只有最外层 catch 能写停止历史，不会成功和取消各写一半。
        function callModel(client) {
          if (turn.stopRequested) throw stoppedGenerationError();
          if (!isCurrentTurn(turn)) throw STALE_REQUEST;
          // 首次请求到首字节之间可能安静几十秒；明确显示仍在等待，不把这段时间做成无反馈的空白。
          if (retryCount === 0) setTurnRetryStatus(turn, '正在等待模型响应…');
          return client.openAIChatStream(requestMessages, requestOptions, {
            signal: turn.controller ? turn.controller.signal : null,
            onEvent: function (chunk) {
              if (!isCurrentTurn(turn) || turn.stopRequested) return;
              captureStreamMetadata(turn, chunk);
            },
            onReasoningDelta: function (delta) {
              if (!isCurrentTurn(turn)) throw STALE_REQUEST;
              if (turn.stopRequested) throw stoppedGenerationError();
              if (turn.retryStatus && !turn.retryStatus.hidden) setTurnRetryStatus(turn, '');
              var deltaAt = Date.now();
              if (turn.firstDeltaAt === null) turn.firstDeltaAt = deltaAt;
              if (turn.reasoningStartedAt === null) turn.reasoningStartedAt = deltaAt;
              if (!turn.reasoningSeen) {
                turn.reasoningSeen = true;
                turn.thinking = true;
                turn.reasoningRow.hidden = false;
                updateReasoningLabel(turn);
              }
              turn.reasoning += delta;
              if (!turn.reasoningBody.hidden) turn.reasoningBody.textContent = turn.reasoning;
            },
            onTextDelta: function (delta) {
              if (!isCurrentTurn(turn)) throw STALE_REQUEST;
              if (turn.stopRequested) throw stoppedGenerationError();
              if (turn.retryStatus && !turn.retryStatus.hidden) setTurnRetryStatus(turn, '');
              var textAt = Date.now();
              if (turn.firstDeltaAt === null) turn.firstDeltaAt = textAt;
              if (turn.reasoningSeen && turn.reasoningEndedAt === null) turn.reasoningEndedAt = textAt;
              if (turn.thinking) {
                turn.thinking = false;
                updateReasoningLabel(turn);
              }
              turn.text += delta;
              scheduleAssistantRender(turn);
            }
          }).then(function (result) {
            if (turn.stopRequested) throw stoppedGenerationError();
            if (!isCurrentTurn(turn)) throw STALE_REQUEST;
            var choice = result && result.choices && result.choices[0];
            var message = choice && choice.message || {};
            if (typeof message.content === 'string') turn.text = message.content;
            if (typeof message.reasoning_content === 'string' && message.reasoning_content) {
              if (!turn.reasoningSeen) {
                turn.reasoningSeen = true;
                turn.reasoningRow.hidden = false;
              }
              turn.reasoning = message.reasoning_content;
              if (!turn.reasoningBody.hidden) turn.reasoningBody.textContent = turn.reasoning;
            }
            var replyToolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
            if (!turn.text.trim() && replyToolCalls.length === 0) {
              var emptyError = new Error('模型没有返回正文内容。');
              emptyError.name = 'ModelRequestError';
              emptyError.code = 'EMPTY_RESPONSE';
              emptyError.finishReason = choice && choice.finish_reason;
              throw emptyError;
            }
            return result;
          });
        }

        // 重试沿用同一个 turn 和 controller，不会另开一轮。点了停止就不再发下一次尝试：
        // 已经写下的 llm/retry 是真实发生过的等待，可以留在日志里；retry-started 和下一枪不能。
        async function runModelRequest(client) {
          while (true) {
            if (turn.stopRequested) throw stoppedGenerationError();
            try {
              return await callModel(client);
            } catch (error) {
              if (error && error.aiStaleRequest) throw error;
              if (!isCurrentTurn(turn)) throw STALE_REQUEST;
              // 停止不是 provider 失败，别被下面“可重试错误码”的表接住再发一次。
              if (turn.stopRequested) throw error;
              var code = error && typeof error.code === 'string' && error.code ? error.code : 'UNKNOWN';
              if (AI_RETRYABLE_CODES.indexOf(code) < 0 || retryCount >= AI_RETRY_MAX_RETRIES) throw error;
              var retryNumber = retryCount + 1;
              var delayMs = retryDelayForFailure(error, retryNumber);
              if (delayMs === null) throw error;
              retryCount = retryNumber;
              var failure = retryFailureRecord(error);
              appendConversationEvent(conversation, 'llm/retry', {
                retryId: retryId,
                turn: turn.turnNumber,
                step: turn.stepNumber || 1,
                provider: AI_PROVIDER,
                mode: 'normal',
                policyKey: 'normal',
                retry: retryCount,
                maxRetries: AI_RETRY_MAX_RETRIES,
                delayMs: delayMs,
                failure: failure
              }, Date.now());
              saveHistoryState();
              resetAssistantAttempt(turn);
              setTurnRetryStatus(turn, '请求失败（' + failure.code + '），' + formatRetryDelay(delayMs) + '后重试（' + retryCount + '/' + AI_RETRY_MAX_RETRIES + '）…');
              await waitForTurnDelay(turn, delayMs);
              // 等待可能提前被 Stop 的 abort 叫醒；醒来不等于可以重试，先再确认会话和停止状态。
              if (!isCurrentTurn(turn)) throw STALE_REQUEST;
              if (turn.stopRequested) throw stoppedGenerationError();
              appendConversationEvent(conversation, 'llm/retry-started', {
                retryId: retryId,
                turn: turn.turnNumber,
                step: turn.stepNumber || 1,
                retry: retryCount
              }, Date.now());
              saveHistoryState();
              turn.startedAt = Date.now();
              setTurnRetryStatus(turn, '正在进行第 ' + retryCount + '/' + AI_RETRY_MAX_RETRIES + ' 次重试…');
            }
          }
        }

        function clientToolCalls(result) {
          var choice = result && result.choices && result.choices[0];
          var raw = choice && choice.message && Array.isArray(choice.message.tool_calls) ? choice.message.tool_calls : [];
          return raw.map(function (item) {
            var fn = item && item.function ? item.function : {};
            return {
              id: typeof item.id === 'string' && item.id ? item.id : newId('call'),
              name: typeof fn.name === 'string' ? fn.name : '',
              arguments: typeof fn.arguments === 'string' ? fn.arguments : ''
            };
          });
        }

        function executeLocalTool(call, activeTurn) {
          if (call.name !== 'ask_user_question') {
            return Promise.resolve({
              ok: false,
              error: { name: 'ToolUnavailableError', code: 'UNKNOWN_TOOL', message: 'tool is not available: ' + call.name }
            });
          }
          var validation = validateAskUserQuestionArguments(call.arguments);
          if (!validation.ok) return Promise.resolve(validation);
          return openQuestionCard(validation.questions, activeTurn.controller ? activeTurn.controller.signal : null).then(function (outcome) {
            if (outcome.ok) return { ok: true, answers: outcome.answers, questions: validation.questions };
            return outcome;
          });
        }

        function persistToolResult(call, outcome, stepNumber, callSeq, time) {
          var error = outcome.ok ? null : (outcome.error || { name: 'ToolError', code: 'UNKNOWN', message: '工具执行失败。' });
          var text = outcome.ok ? JSON.stringify({ answers: outcome.answers }) : 'Error: ' + (error.message || 'tool execution failed');
          var toolMessage = {
            role: 'tool',
            source: { kind: 'tool', callId: call.id },
            toolCallId: call.id,
            content: [{ type: 'text', text: text }],
            isError: !outcome.ok,
            id: newId('msg')
          };
          var data = { turn: turn.turnNumber, step: stepNumber, message: toolMessage };
          if (error) data.error = { name: error.name || 'ToolError', code: error.code || 'UNKNOWN' };
          var event = appendConversationEvent(conversation, 'tool/result', data, time);
          event.sourceEventSeqs = [callSeq];
          call.result = { text: text, isError: !outcome.ok };
          if (error) call.result.error = { name: data.error.name, code: data.error.code };
          return { ok: outcome.ok, text: text, error: error };
        }

        function finishStoppedToolTurn(stoppedAt, stepNumber) {
          appendConversationEvent(conversation, 'step/end', { turn: turn.turnNumber, step: stepNumber }, stoppedAt);
          appendConversationEvent(conversation, 'turn/end', {
            turn: turn.turnNumber,
            reason: { kind: 'aborted', reason: { kind: 'user' } }
          }, stoppedAt);
          conversation.updatedAt = stoppedAt;
          saveHistoryState();
          if (activeSessionView === 'trajectory') renderTrajectoryView(conversation);
          else renderConversation(conversation);
          showToast('已停止生成');
          finishTurn(turn);
        }

        aiClientPromise.then(async function (client) {
          while (true) {
            var result = await runModelRequest(client);
            if (!isCurrentTurn(turn)) return null;
            if (turn.stopRequested) throw stoppedGenerationError();
            setTurnRetryStatus(turn, '');
            var toolCalls = clientToolCalls(result);
            if (!toolCalls.length) return result;
            var toolChoice = result && result.choices && result.choices[0];
            var toolMessage = toolChoice && toolChoice.message || {};
            if (typeof toolMessage.content === 'string') turn.text = toolMessage.content;
            var toolFinishedAt = Date.now();
            var toolReasoningEnd = turn.reasoningEndedAt === null ? toolFinishedAt : turn.reasoningEndedAt;
            var toolReasoningStart = turn.reasoningStartedAt === null ? turn.startedAt : turn.reasoningStartedAt;
            var toolReasoningMs = turn.reasoningSeen ? Math.max(0, toolReasoningEnd - toolReasoningStart) : 0;
            var toolDecodeMs = turn.firstDeltaAt === null ? 0 : Math.max(0, toolFinishedAt - turn.firstDeltaAt);
            var toolStep = turn.stepNumber || 1;
            if (turn.reasoningSeen) {
              turn.thinking = false;
              updateReasoningLabel(turn, toolReasoningMs);
            }
            renderAssistantBody(turn);
            turn.body.hidden = !turn.text.trim();
            var toolUsage = normalizeUsageFromResult(result && result.usage);
            var toolAssistantData = createAssistantHistoryData(
              turn.turnNumber, toolStep, turn.modelId || requestConfig.model,
              turn.reasoningSeen ? turn.reasoning : '', turn.text,
              {
                toolCalls: toolCalls,
                finishReason: toolChoice && toolChoice.finish_reason,
                replayState: replayStateFromResult(result),
                timing: {
                  reasoningMs: turn.reasoningSeen ? toolReasoningMs : undefined,
                  decodeMs: toolDecodeMs > 0 ? toolDecodeMs : undefined
                },
                usage: toolUsage
              }
            );
            appendConversationEvent(conversation, 'assistant/message', toolAssistantData, toolFinishedAt);
            turn.element.setAttribute('data-status', 'done');
            turn.element.removeAttribute('aria-busy');
            var toolDetail = turn.element.querySelector('.assistant-process-detail');
            var stoppedDuringTools = false;
            for (var callIndex = 0; callIndex < toolCalls.length; callIndex++) {
              var call = toolCalls[callIndex];
              var callEvent = appendConversationEvent(conversation, 'tool/call', {
                turn: turn.turnNumber,
                step: toolStep,
                callId: call.id,
                name: call.name,
                arguments: call.arguments
              }, Date.now());
              // 等待用户期间也把“模型已调用工具”这一步落盘；即使页面刷新，
              // 已写入的 assistant/tool-call 记录和问答历史不会丢。
              saveHistoryState();
              var toolRow = appendQuestionToolRow(toolDetail, call);
              var outcome = await executeLocalTool(call, turn);
              var resultTime = Date.now();
              persistToolResult(call, outcome, toolStep, callEvent.seq, resultTime);
              updateQuestionToolRow(toolRow, call);
              if (turn.stopRequested) {
                finishStoppedToolTurn(resultTime, toolStep);
                stoppedDuringTools = true;
                break;
              }
              if (outcome.ok && call.name === 'ask_user_question' && outcome.questions) {
                var answerBubble = createQuestionAnswerBubble({
                  questions: outcome.questions,
                  answers: outcome.answers,
                  time: resultTime
                });
                var stickToBottom = isNearBottom();
                thread.appendChild(answerBubble);
                if (stickToBottom) scrollToBottom();
              }
              saveHistoryState();
            }
            if (stoppedDuringTools) return null;
            var toolStepEndedAt = Date.now();
            appendConversationEvent(conversation, 'step/end', { turn: turn.turnNumber, step: toolStep }, toolStepEndedAt);
            if (activeSessionView === 'trajectory') renderTrajectoryView(conversation);
            if (toolStep >= AI_MAX_TOOL_STEPS) {
              var tooManySteps = new Error('工具调用步骤过多，已停止继续执行。');
              tooManySteps.name = 'ModelRequestError';
              tooManySteps.code = 'TOOL_STEP_LIMIT';
              throw tooManySteps;
            }
            var systemMessage = requestMessages[0];
            requestMessages = [systemMessage].concat(buildRequestHistoryFromMessages(conversation.messages));
            turn = createNextAssistantStep(turn);
            retryId = newId('retry');
            retryCount = 0;
            appendConversationEvent(conversation, 'step/start', {
              turn: turn.turnNumber,
              step: turn.stepNumber
            }, Date.now());
            saveHistoryState();
          }
        }).then(function (result) {
          if (!result) return;
          if (!isCurrentTurn(turn)) return;
          // runModelRequest 已经返回，但 Promise 回调排到之前按钮可能正好被点下。
          // stopRequested 这时已是 true，不能再把流里的半截文本当正常完成写。
          if (turn.stopRequested) throw stoppedGenerationError();
          setTurnRetryStatus(turn, '');
          var choice = result && result.choices && result.choices[0];
          var message = choice && choice.message || {};
          if (typeof message.content === 'string') turn.text = message.content;
          if (typeof message.reasoning_content === 'string' && message.reasoning_content) {
            if (!turn.reasoningSeen) {
              turn.reasoningSeen = true;
              turn.reasoningRow.hidden = false;
            }
            turn.reasoning = message.reasoning_content;
            if (!turn.reasoningBody.hidden) turn.reasoningBody.textContent = turn.reasoning;
          }
          var completedAt = Date.now();
          var reasoningEnd = turn.reasoningEndedAt === null ? completedAt : turn.reasoningEndedAt;
          var reasoningStart = turn.reasoningStartedAt === null ? turn.startedAt : turn.reasoningStartedAt;
          var reasoningMs = turn.reasoningSeen ? Math.max(0, reasoningEnd - reasoningStart) : 0;
          var decodeMs = turn.firstDeltaAt === null ? 0 : Math.max(0, completedAt - turn.firstDeltaAt);
          if (turn.reasoningSeen) {
            turn.thinking = false;
            updateReasoningLabel(turn, reasoningMs);
          }
          renderAssistantBody(turn);
          var hasText = !!turn.text.trim();
          var finish = choice && choice.finish_reason;
          if (hasText) {
            var usage = normalizeUsageFromResult(result && result.usage);
            var assistantData = createAssistantHistoryData(
              turn.turnNumber, turn.stepNumber || 1, turn.modelId || requestConfig.model,
              turn.reasoningSeen ? turn.reasoning : '', turn.text,
              {
                finishReason: finish,
                replayState: replayStateFromResult(result),
                timing: {
                  reasoningMs: turn.reasoningSeen ? reasoningMs : undefined,
                  decodeMs: decodeMs > 0 ? decodeMs : undefined
                },
                usage: usage
              }
            );
            appendConversationEvent(conversation, 'assistant/message', assistantData, completedAt);
            appendConversationEvent(conversation, 'step/end', { turn: turn.turnNumber, step: turn.stepNumber || 1 }, completedAt);
            appendConversationEvent(conversation, 'turn/end', {
              turn: turn.turnNumber,
              reason: { kind: finish === 'length' || finish === 'max_tokens' ? 'max-tokens' : 'completed' }
            }, completedAt);
            conversation.updatedAt = completedAt;
            saveHistoryState();
          } else {
            var emptyReplyMessage = normalizeTurnError({ message: '模型没有返回正文内容。' });
            showTurnError(turn.element, emptyReplyMessage);
            recordFailedTurn(conversation, turn, emptyReplyMessage, 'EMPTY_RESPONSE', finish, reasoningMs, completedAt, { code: 'EMPTY_RESPONSE', finishReason: finish });
            var failedEmpty = conversation.messages[conversation.messages.length - 1];
            if (failedEmpty && failedEmpty.error) renderAssistantProcess(turn.element, failedEmpty, conversation);
          }
          if (hasText && (finish === 'length' || finish === 'max_tokens')) {
            var stick = isNearBottom();
            var note = document.createElement('p');
            note.className = 'assistant-note';
            note.textContent = '回答已达到长度上限，内容可能未完整。';
            turn.element.appendChild(note);
            if (stick) scrollToBottom();
          }
          if (hasText) {
            var storedAssistant = conversation.messages[conversation.messages.length - 1];
            if (storedAssistant && storedAssistant.role === 'assistant' && !storedAssistant.error) {
              renderAssistantProcess(turn.element, storedAssistant);
              attachAssistantFooter(turn.element, storedAssistant, conversation);
            }
          }
          turn.element.setAttribute('data-status', hasText ? 'done' : 'error');
          finishTurn(turn);
        }).catch(function (error) {
          if (error && error.aiStaleRequest) return;
          if (!isCurrentTurn(turn)) return;
          // 取消没有固定的异常形状：可能是 fetch 的 DOMException、包装后的 ModelRequestError，
          // 也可能在还没调 fetch 时就被拦住。只认 turn 上的意图标记；真正的失败走下面。
          if (turn.stopRequested) {
            var stoppedAt = Date.now();
            var stoppedReasoningEnd = turn.reasoningEndedAt === null ? stoppedAt : turn.reasoningEndedAt;
            var stoppedReasoningStart = turn.reasoningStartedAt === null ? turn.startedAt : turn.reasoningStartedAt;
            var stoppedReasoningMs = turn.reasoningSeen ? Math.max(0, stoppedReasoningEnd - stoppedReasoningStart) : 0;
            if (turn.reasoningSeen) {
              turn.thinking = false;
              updateReasoningLabel(turn, stoppedReasoningMs);
            }
            setTurnRetryStatus(turn, '');
            renderAssistantBody(turn);
            recordStoppedTurn(conversation, turn, stoppedAt);
            // stop 可能发生在对话或轨迹视图；从 messages 重建一次，别只改当前 DOM 的局部。
            if (activeSessionView === 'trajectory') renderTrajectoryView(conversation);
            else renderConversation(conversation);
            showToast('已停止生成');
            finishTurn(turn);
            return;
          }
          setTurnRetryStatus(turn, '');
          var failedAt = Date.now();
          var failedReasoningEnd = turn.reasoningEndedAt === null ? failedAt : turn.reasoningEndedAt;
          var failedReasoningStart = turn.reasoningStartedAt === null ? turn.startedAt : turn.reasoningStartedAt;
          var failedReasoningMs = turn.reasoningSeen ? Math.max(0, failedReasoningEnd - failedReasoningStart) : 0;
          if (turn.reasoningSeen) {
            turn.thinking = false;
            updateReasoningLabel(turn, failedReasoningMs);
          }
          renderAssistantBody(turn);
          var errorMessage = normalizeTurnError(error);
          var errorCode = error && typeof error.code === 'string' && error.code ? error.code : 'UNKNOWN';
          var failedFinishReason = error && typeof error.finishReason === 'string' ? error.finishReason : null;
          showTurnError(turn.element, errorMessage);
          recordFailedTurn(conversation, turn, errorMessage, errorCode, failedFinishReason,
            failedReasoningMs, failedAt, error);
          var failedStored = conversation.messages[conversation.messages.length - 1];
          if (failedStored && failedStored.error) renderAssistantProcess(turn.element, failedStored, conversation);
          turn.element.setAttribute('data-status', 'error');
          finishTurn(turn);
        });
      }
      document.getElementById('newChatBtn').addEventListener('click', function () {
        startSessionInWorkspace(activeWorkspaceId);
      });

      var addWorkspaceBtn = document.getElementById('addWorkspaceBtn');
      if (addWorkspaceBtn) addWorkspaceBtn.addEventListener('click', function () { createWorkspace(null); });

      if (sessionSearchBtn) sessionSearchBtn.addEventListener('click', openSearch);
      if (sessionSearchInput) sessionSearchInput.addEventListener('input', function () {
        searchQuery = sessionSearchInput.value;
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
            workspaceId: activeWorkspaceId,
            title: makeTitle(text),
            createdAt: now,
            updatedAt: now,
            archived: false,
            pinned: false,
            unread: false,
            events: [],
            messages: []
          };
          conversations.unshift(conversation);
          chat.activeId = conversation.id;
          if (viewOptions.archivedFilter === 'only') viewOptions.archivedFilter = 'default';
        }
        activeWorkspaceId = conversation.workspaceId;
        conversation.unread = false;
        conversation.updatedAt = now;
        syncTrajectoryConversation(conversation);
        // 发送不是切页操作：在轨迹页发消息后仍留在轨迹页，新写入的事件直接重绘到轨迹里。
        var stayInTrajectory = activeSessionView === 'trajectory';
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
      var smallScreen = window.matchMedia('(max-width: 860px)');

      function closeMobileSidebar() {
        if (smallScreen.matches) document.body.classList.remove('sidebar-open');
      }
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
        workspaces = storedHistory.workspaces;
        conversations = storedHistory.conversations;
        activeWorkspaceId = storedHistory.activeWorkspaceId;
        chat.activeId = storedHistory.activeConversationId;
        viewOptions = storedHistory.view || viewOptions;

        if (loaded.migrateToIndexedDB) {
          var migrated = false;
          try {
            await writeHistoryDatabaseRecord(historyDatabase, buildHistoryStorageRecord());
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
        } else if (historyStorageBackend === 'localstorage' && storedHistory.migrationKey) {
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
    })();
