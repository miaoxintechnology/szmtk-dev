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
      var activeQuestionState = null;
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
      var AI_VERSION = window.ZBAIVersion || '0.0.20';
      // 打包后给外部工具/人看的说明，不是内部状态。TextEncoder 不写 BOM，也不会自己补换行，
      // 所以这里的文案要保持单行；要改措辞时连同导出格式说明一起改。
      var AI_SESSION_LOG_TIPS = '💡提示：本日志是数之谜题库AI Agent会话日志v6，不是标准DSH会话日志，仅形式相似，无法兼容。';
      var aiClientPromise = import('./js/ai-client.js?v=' + encodeURIComponent(AI_VERSION));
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
      var activeSpeech = null;
      var speechAudioCache = new Map();
      var speechAudioCacheBytes = 0;
      var speechSupported = typeof window.Audio === 'function'
        && typeof window.Blob === 'function'
        && typeof window.fetch === 'function'
        && typeof window.URL !== 'undefined'
        && typeof window.URL.createObjectURL === 'function';
      var usagePopover = null;
      var usagePopoverTrigger = null;
      var modelPickerPopover = null;
      var activeSessionView = 'chat';
      var trajectoryConversationId = null;
      var trajectorySearch = '';
      var trajectoryCollapsedTurns = Object.create(null);
      var trajectorySelectedRowId = null;
      var trajectoryInspectorTab = 'overview';
      var trajectoryJsonTreeUid = 0;
      var TRAJECTORY_JSON_CHILD_BATCH = 40;
      var AI_MESSAGE_RENDER_BATCH = 20;
      var AI_TRAJECTORY_TURN_BATCH = 20;
      var threadRenderedConversationId = null;
      var threadRenderedStart = 0;
      var threadLoadObserver = null;
      var lazyContentObserver = null;
      var trajectoryRenderCount = 0;
      var trajectoryLoadObserver = null;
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

      function isHistoryObject(value) {
        return !!value && typeof value === 'object' && !Array.isArray(value);
      }

      function normalizeLlmFailure(raw) {
        if (!isHistoryObject(raw) || typeof raw.message !== 'string' || !raw.message) return null;
        var failure = { message: raw.message };
        if (typeof raw.code === 'string' && raw.code) failure.code = raw.code;
        if (typeof raw.status === 'number' && isFinite(raw.status)) failure.status = raw.status;
        if (typeof raw.providerRetryAfterMs === 'number' && isFinite(raw.providerRetryAfterMs) && raw.providerRetryAfterMs > 0) {
          failure.providerRetryAfterMs = raw.providerRetryAfterMs;
        }
        if (typeof raw.requestId === 'string' && raw.requestId) failure.requestId = raw.requestId;
        if (typeof raw.traceId === 'string' && raw.traceId) failure.traceId = raw.traceId;
        if (typeof raw.offloadImages === 'number' && Number.isInteger(raw.offloadImages) && raw.offloadImages >= 0) failure.offloadImages = raw.offloadImages;
        return failure;
      }

      // DSH 的结束原因不止 completed/max-tokens/error。aborted 如果不认 reason，就看不出是用户
      // 自己停的、父 agent 取消的还是会话被释放；hook 还会带一段人看的解释。这里只收已知种类，
      // 不从坏数据里拼个半残原因出来。blocked/interrupted/forked 目前只会从导入的日志读到。
      function normalizeTurnEndCancelCause(raw) {
        if (!isHistoryObject(raw) || typeof raw.kind !== 'string') return null;
        if (raw.kind === 'user' || raw.kind === 'parent' || raw.kind === 'disposed' || raw.kind === 'legacy') {
          return { kind: raw.kind };
        }
        if (raw.kind === 'hook' && typeof raw.reason === 'string' && raw.reason) {
          return { kind: 'hook', reason: raw.reason };
        }
        return null;
      }

      function normalizeTurnEndReason(reason) {
        if (!isHistoryObject(reason)) return null;
        if (reason.kind === 'completed' || reason.kind === 'max-tokens'
          || reason.kind === 'blocked' || reason.kind === 'interrupted' || reason.kind === 'forked') {
          return { kind: reason.kind };
        }
        if (reason.kind === 'aborted') {
          var cause = normalizeTurnEndCancelCause(reason.reason);
          return cause ? { kind: 'aborted', reason: cause } : null;
        }
        if (reason.kind !== 'error') return null;
        var error = normalizeLlmFailure(reason.error);
        if (!error) return null;
        return { kind: 'error', error: error };
      }

      // v2-v4 used the flat assistant/message shape and had no step boundaries.
      // This strict reader is kept only as the input gate for upgrading old logs.
      function normalizeLegacyConversationEvents(rawEvents) {
        if (!Array.isArray(rawEvents) || !rawEvents.length) return null;
        var events = [];
        for (var index = 0; index < rawEvents.length; index++) {
          var event = rawEvents[index];
          if (!isHistoryObject(event) || event.seq !== index || typeof event.type !== 'string'
            || normalizeMessageTime(event.time) === null || !isHistoryObject(event.data)) return null;
          var data = event.data;
          var clean;
          if (event.type === 'turn/start') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            clean = { turn: data.turn };
            if (data.timed === true) clean.timed = true;
          } else if (event.type === 'request/config') {
            if (!Number.isInteger(data.turn) || data.turn <= 0 || !getAiModel(data.model) || !getAiEffort(data.reasoningEffort)) return null;
            clean = { turn: data.turn, model: data.model, reasoningEffort: data.reasoningEffort };
          } else if (event.type === 'system/message') {
            if (!Number.isInteger(data.turn) || data.turn <= 0 || typeof data.text !== 'string' || !data.text) return null;
            clean = { turn: data.turn, text: data.text };
          } else if (event.type === 'context/inject') {
            if (!Number.isInteger(data.turn) || data.turn <= 0 || data.source !== 'history'
              || !Number.isInteger(data.count) || data.count < 0) return null;
            clean = { turn: data.turn, source: 'history', count: data.count };
          } else if (event.type === 'user/message') {
            if (typeof data.content !== 'string') return null;
            clean = { content: data.content };
            if (data.timeKnown === false) clean.timeKnown = false;
          } else if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            if (typeof data.content !== 'string' || !Number.isInteger(data.turn) || data.turn <= 0) return null;
            clean = {
              turn: data.turn,
              step: Number.isInteger(data.step) && data.step > 0 ? data.step : 1,
              content: data.content
            };
            if (data.timeKnown === false) clean.timeKnown = false;
            if (typeof data.reasoning === 'string' && data.reasoning) clean.reasoning = data.reasoning;
            if (typeof data.reasoningMs === 'number' && isFinite(data.reasoningMs) && data.reasoningMs >= 0) clean.reasoningMs = data.reasoningMs;
            if (typeof data.decodeMs === 'number' && isFinite(data.decodeMs) && data.decodeMs >= 0) clean.decodeMs = data.decodeMs;
            if (typeof data.finishReason === 'string' && data.finishReason) clean.finishReason = data.finishReason;
            if (event.type === 'assistant/message') {
              var usage = normalizeStoredUsageV5(data.usage);
              if (usage) clean.usage = usage;
            }
          } else if (event.type === 'model/switch') {
            if (typeof data.from !== 'string' || !data.from || typeof data.to !== 'string' || !data.to
              || typeof data.fromName !== 'string' || !data.fromName || typeof data.toName !== 'string' || !data.toName) return null;
            clean = { from: data.from, to: data.to, fromName: data.fromName, toName: data.toName };
          } else if (event.type === 'llm/retry') {
            if (typeof data.retryId !== 'string' || !data.retryId || data.mode !== 'normal'
              || !Number.isInteger(data.turn) || data.turn <= 0
              || !Number.isInteger(data.step) || data.step <= 0
              || !Number.isInteger(data.retry) || data.retry < 1
              || !Number.isInteger(data.maxRetries) || data.maxRetries < 0
              || typeof data.delayMs !== 'number' || !isFinite(data.delayMs) || data.delayMs < 0
              || !isHistoryObject(data.failure) || typeof data.failure.code !== 'string' || !data.failure.code
              || typeof data.failure.message !== 'string') return null;
            var retryFailure = { code: data.failure.code, message: data.failure.message };
            if (typeof data.failure.status === 'number' && isFinite(data.failure.status)) retryFailure.status = data.failure.status;
            if (typeof data.failure.providerRetryAfterMs === 'number' && isFinite(data.failure.providerRetryAfterMs) && data.failure.providerRetryAfterMs > 0) {
              retryFailure.providerRetryAfterMs = data.failure.providerRetryAfterMs;
            }
            clean = {
              retryId: data.retryId,
              turn: data.turn,
              step: data.step,
              mode: 'normal',
              retry: data.retry,
              maxRetries: data.maxRetries,
              delayMs: data.delayMs,
              failure: retryFailure
            };
          } else if (event.type === 'llm/retry-started') {
            if (typeof data.retryId !== 'string' || !data.retryId
              || !Number.isInteger(data.turn) || data.turn <= 0
              || !Number.isInteger(data.step) || data.step <= 0
              || !Number.isInteger(data.retry) || data.retry < 1) return null;
            clean = { retryId: data.retryId, turn: data.turn, step: data.step, retry: data.retry };
          } else if (event.type === 'turn/end') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            var reason = normalizeTurnEndReason(data.reason);
            if (!reason) return null;
            clean = { turn: data.turn, reason: reason };
          } else {
            return null;
          }
          events.push({ type: event.type, seq: event.seq, time: event.time, data: clean });
        }
        return events;
      }

      function upgradeLegacyConversationEvents(events) {
        var upgraded = [];
        var currentTurn = 0;
        var currentStep = 0;
        var stepOpen = false;
        var stepAssistantSeen = false;
        var currentModel = DEFAULT_AI_MODEL;
        var currentEffort = DEFAULT_AI_REASONING_EFFORT;
        var lastHeaderSignature = '';

        function put(type, time, data, surface) {
          var event = { type: type, seq: upgraded.length, time: time, data: data };
          if (surface) event.surfaceOp = 'append';
          upgraded.push(event);
          return event;
        }
        function closeStep(time) {
          if (!stepOpen) return;
          put('step/end', time, { turn: currentTurn, step: currentStep });
          stepOpen = false;
        }
        function openStep(turn, step, time) {
          if (stepOpen) closeStep(time);
          currentTurn = turn;
          currentStep = step;
          put('step/start', time, { turn: turn, step: step });
          stepOpen = true;
          stepAssistantSeen = false;
        }
        function assistantId(prefix, seq) { return prefix + '-' + seq; }

        events.forEach(function (event) {
          var data = event.data || {};
          if (event.type === 'turn/start') {
            if (stepOpen) closeStep(event.time);
            var turnStart = { turn: data.turn };
            if (data.timed === true) turnStart.timed = true;
            put('turn/start', event.time, turnStart);
            openStep(data.turn, 1, event.time);
            return;
          }
          if (event.type === 'request/config') {
            currentModel = data.model;
            currentEffort = data.reasoningEffort;
            var config = { provider: AI_PROVIDER, model: data.model, maxTokens: AI_MAX_TOKENS, reasoningEffort: data.reasoningEffort };
            var signature = JSON.stringify(config);
            if (signature !== lastHeaderSignature) {
              put('request/header', event.time, {
                header: { config: config },
                reason: lastHeaderSignature ? 'change' : 'initial'
              });
              var modelInfo = getAiModel(data.model);
              put('request/context', event.time, {
                provider: AI_PROVIDER,
                model: data.model,
                contextWindow: modelInfo.contextWindow
              });
              lastHeaderSignature = signature;
            }
            return;
          }
          // DSH does not have a separate context-injection event: the model-visible
          // history is derived from the user/assistant messages in this same log.
          if (event.type === 'context/inject') return;
          if (event.type === 'system/message') {
            if (!stepOpen) openStep(data.turn || currentTurn, 1, event.time);
            put('system/message', event.time, {
              turn: data.turn,
              step: currentStep || 1,
              message: {
                role: 'system',
                content: [{ type: 'text', text: data.text }],
                source: { kind: 'system-prompt' },
                id: assistantId('msg-legacy-system', event.seq)
              }
            }, true);
            return;
          }
          if (event.type === 'user/message') {
            var userData = {
              role: 'user',
              content: [{ type: 'text', text: data.content }],
              source: { kind: 'user' },
              id: assistantId('msg-legacy-user', event.seq)
            };
            if (data.timeKnown === false) userData.timeKnown = false;
            put('user/message', event.time, userData, true);
            return;
          }
          if (event.type === 'model/switch') {
            var effort = getAiEffort(currentEffort) ? currentEffort : DEFAULT_AI_REASONING_EFFORT;
            put('model/selection', event.time, { provider: AI_PROVIDER, model: data.to, reasoningEffort: effort });
            return;
          }
          if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            if (!stepOpen || stepAssistantSeen) {
              var turnNumber = currentTurn;
              var nextStep = currentStep + 1;
              if (!stepOpen && data.turn) {
                turnNumber = data.turn;
                nextStep = 1;
              }
              openStep(turnNumber, nextStep, event.time);
            }
            var attempt = event.type === 'assistant/attempt';
            var blocks = [];
            if (typeof data.reasoning === 'string' && data.reasoning) blocks.push({ type: 'reasoning', text: data.reasoning });
            if (typeof data.content === 'string' && data.content) blocks.push({ type: 'text', text: data.content });
            var modelId = getAiModel(currentModel) ? currentModel : DEFAULT_AI_MODEL;
            var assistantData = {
              turn: currentTurn,
              step: currentStep,
              message: {
                role: 'assistant',
                content: blocks,
                source: { kind: 'model', provider: AI_PROVIDER, model: modelId },
                id: assistantId(attempt ? 'msg-legacy-attempt' : 'msg-legacy-assistant', event.seq)
              }
            };
            if (data.timeKnown === false) assistantData.timeKnown = false;
            if (data.finishReason) assistantData.finishReason = data.finishReason;
            var timing = {};
            if (typeof data.reasoningMs === 'number' && isFinite(data.reasoningMs) && data.reasoningMs >= 0) timing.reasoningMs = data.reasoningMs;
            if (typeof data.decodeMs === 'number' && isFinite(data.decodeMs) && data.decodeMs >= 0) timing.decodeMs = data.decodeMs;
            if (Object.keys(timing).length) assistantData.timing = timing;
            if (!attempt && data.usage) assistantData.usage = data.usage;
            put(event.type, event.time, assistantData, !attempt);
            stepAssistantSeen = true;
            return;
          }
          if (event.type === 'llm/retry') {
            var retryData = JSON.parse(JSON.stringify(data));
            retryData.provider = AI_PROVIDER;
            retryData.policyKey = 'normal';
            put('llm/retry', event.time, retryData);
            return;
          }
          if (event.type === 'llm/retry-started') {
            put('llm/retry-started', event.time, { retryId: data.retryId, turn: data.turn, step: data.step, retry: data.retry });
            return;
          }
          if (event.type === 'turn/end') {
            if (stepOpen) closeStep(event.time);
            put('turn/end', event.time, JSON.parse(JSON.stringify(data)));
          }
        });
        if (stepOpen) closeStep(events.length ? events[events.length - 1].time : Date.now());
        return upgraded;
      }

      // v5 stores the same kind of turn/step boundaries and role messages as a
      // DSH session. Only fields this page understands are persisted.
      function historyBlockText(blocks, blockType) {
        if (!Array.isArray(blocks)) return '';
        return blocks.filter(function (block) {
          return block && block.type === blockType && typeof block.text === 'string';
        }).map(function (block) { return block.text; }).join('');
      }

      function historySystemText(data) {
        return data && data.message ? historyBlockText(data.message.content, 'text') : '';
      }

      function historyUserText(data) {
        if (!data) return '';
        if (Array.isArray(data.content)) return historyBlockText(data.content, 'text');
        return typeof data.content === 'string' ? data.content : '';
      }

      function historySystemSectionSummary(data) {
        var sections = data && data.message && data.message.source && data.message.source.sections;
        if (!Array.isArray(sections)) return '';
        var names = [];
        for (var i = 0; i < sections.length; i++) {
          var section = sections[i];
          if (section && section.state === 'active' && typeof section.name === 'string' && section.name) names.push(section.name);
        }
        return names.join(', ');
      }

      // DSH logs model switches as later user/message context, not as a custom
      // transcript or event type. Only a step whose route differs from the last
      // request header gets this notice; effort-only changes never do.
      function modelSwitchRouteLabel(selection, other) {
        return selection.provider === other.provider ? selection.model : selection.provider + '/' + selection.model;
      }

      function buildModelSwitchNotice(previousHeader, nextSelection) {
        if (!previousHeader || !previousHeader.model) return null;
        var previous = { provider: previousHeader.provider, model: previousHeader.model };
        var next = { provider: nextSelection.provider, model: nextSelection.model };
        if (previous.provider === next.provider && previous.model === next.model) return null;
        var from = modelSwitchRouteLabel(previous, next);
        var to = modelSwitchRouteLabel(next, previous);
        var summary = from + ' → ' + to;
        return {
          text: '[model changed: assistant turns above this point were generated by ' + from +
            '; the session continues with ' + to + ']',
          summary: summary,
          source: { kind: 'model-selection', form: 'notice', summary: summary }
        };
      }

      function historyContextInjection(data) {
        if (!data || !isHistoryObject(data.source) || typeof data.source.kind !== 'string'
          || !data.source.kind || data.source.kind === 'user') return null;
        var context = { sourceKind: data.source.kind, content: historyUserText(data) };
        if (typeof data.source.form === 'string' && data.source.form) context.form = data.source.form;
        if (typeof data.source.summary === 'string' && data.source.summary) context.summary = data.source.summary;
        return context;
      }

      function parseRecommendedLabel(label) {
        var suffix = /\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/i;
        return suffix.test(label)
          ? { label: label.replace(suffix, ''), recommended: true }
          : { label: label, recommended: false };
      }

      function submittedQuestionOptionLabel(question, label) {
        var stripped = parseRecommendedLabel(label).label;
        return (question.options || []).some(function (option) { return option.label === stripped; }) ? label : stripped;
      }

      function validateAskUserQuestionArguments(rawArguments) {
        var value;
        try {
          value = typeof rawArguments === 'string' ? JSON.parse(rawArguments) : rawArguments;
        } catch (error) {
          return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: expected a JSON object' } };
        }
        if (!isHistoryObject(value) || !Array.isArray(value.questions)) {
          return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: questions must be an array' } };
        }
        if (!value.questions.length) {
          return { ok: false, error: { name: 'UserQuestionError', code: 'EMPTY_QUESTIONS', message: 'ask_user_question requires at least one question' } };
        }
        var questions = [];
        var ids = new Set();
        for (var i = 0; i < value.questions.length; i++) {
          var q = value.questions[i];
          if (!isHistoryObject(q) || typeof q.id !== 'string' || typeof q.question !== 'string') {
            return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: each question requires string id and question' } };
          }
          if (ids.has(q.id)) {
            return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: question id ' + JSON.stringify(q.id) + ' must be unique within this call' } };
          }
          ids.add(q.id);
          var question = { id: q.id, question: q.question, multiSelect: q.multi_select === true };
          if (typeof q.header === 'string') question.header = q.header;
          if (q.options !== undefined) {
            if (!Array.isArray(q.options)) {
              return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: question ' + JSON.stringify(q.id) + ' options must be an array' } };
            }
            var options = [];
            for (var j = 0; j < q.options.length; j++) {
              var option = q.options[j];
              if (!isHistoryObject(option) || typeof option.label !== 'string'
                || (option.description !== undefined && typeof option.description !== 'string')) {
                return { ok: false, error: { name: 'ToolArgsError', code: 'INVALID_ARGS', message: 'Invalid arguments: each option requires a string label and optional string description' } };
              }
              var cleanOption = { label: option.label };
              if (typeof option.description === 'string') cleanOption.description = option.description;
              options.push(cleanOption);
            }
            question.options = options;
          }
          questions.push(question);
        }
        return { ok: true, questions: questions };
      }

      function askQuestionsFromArguments(rawArguments) {
        var parsed = validateAskUserQuestionArguments(rawArguments);
        return parsed.ok ? parsed.questions : null;
      }

      function askAnswersFromResultText(text) {
        var parsed;
        try { parsed = JSON.parse(text); } catch (error) { return null; }
        if (!isHistoryObject(parsed) || !Array.isArray(parsed.answers)) return null;
        var answers = [];
        for (var i = 0; i < parsed.answers.length; i++) {
          var answer = parsed.answers[i];
          if (!isHistoryObject(answer) || typeof answer.id !== 'string' || !Array.isArray(answer.selected)
            || !answer.selected.every(function (label) { return typeof label === 'string'; })
            || (answer.custom !== undefined && typeof answer.custom !== 'string')) return null;
          var clean = { id: answer.id, selected: answer.selected.slice() };
          if (typeof answer.custom === 'string' && answer.custom !== '') clean.custom = answer.custom;
          answers.push(clean);
        }
        return { answers: answers };
      }

      function questionAnswerValues(answers, id) {
        var answer = answers.find(function (item) { return item.id === id; });
        if (!answer) return [];
        var custom = answer.custom && answer.custom.trim() ? [answer.custom.trim()] : [];
        return answer.selected.concat(custom);
      }

      function questionAnswerHeading(question) {
        return question.header && question.header !== question.question
          ? question.header + ' — ' + question.question
          : question.question;
      }

      function questionAnswerBlockText(question, answers) {
        var values = questionAnswerValues(answers, question.id);
        return questionAnswerHeading(question) + '\n' + (values.length ? '回答：' + values.join(', ') : '已跳过');
      }

      function questionAnswerCopyText(questions, answers) {
        return questions.map(function (question) { return questionAnswerBlockText(question, answers); }).join('\n\n');
      }

      function historyAssistantParts(data) {
        var blocks = data && data.message && Array.isArray(data.message.content) ? data.message.content : [];
        var toolCalls = [];
        blocks.forEach(function (block) {
          if (block && block.type === 'tool-call') toolCalls.push({ id: block.id, name: block.name, arguments: block.arguments });
        });
        return {
          reasoning: historyBlockText(blocks, 'reasoning'),
          content: historyBlockText(blocks, 'text'),
          toolCalls: toolCalls
        };
      }

      function historyTiming(data) {
        if (!data || !isHistoryObject(data.timing)) return {};
        var timing = {};
        ['reasoningMs', 'decodeMs'].forEach(function (key) {
          var value = data.timing[key];
          if (typeof value === 'number' && isFinite(value) && value >= 0) timing[key] = value;
        });
        return timing;
      }

      function normalizeHistoryFinishReason(value) {
        if (typeof value === 'string' && value) {
          if (value === 'stop') return { kind: 'stop' };
          if (value === 'length' || value === 'max_tokens' || value === 'max-tokens') return { kind: 'max-tokens' };
          if (value === 'tool_calls' || value === 'tool-calls') return { kind: 'tool-calls' };
          return { kind: value };
        }
        if (!isHistoryObject(value) || typeof value.kind !== 'string' || !value.kind) return null;
        var finish = { kind: value.kind };
        if (value.kind === 'max-tokens' && typeof value.maxTokens === 'number' && Number.isFinite(value.maxTokens) && value.maxTokens > 0) {
          finish.maxTokens = value.maxTokens;
        }
        if ((value.kind === 'aborted' || value.kind === 'error') && isHistoryObject(value.failure)) {
          var failure = normalizeLlmFailure(value.failure);
          if (failure) finish.failure = failure;
        }
        return finish;
      }

      function historyFinishReasonKind(value) {
        var finish = normalizeHistoryFinishReason(value);
        return finish ? finish.kind : '';
      }

      function historySystemPrompt(event) {
        return event && event.type === 'system/message' && event.data ? historySystemText(event.data) : '';
      }

      // DSH ReplayEnvelope: response-level adapter metadata is opaque and
      // optional. Only JSON values survive; the AI client currently provides
      // response metadata but no per-block provider replay payload.
      function normalizeReplayState(raw) {
        if (!isHistoryObject(raw) || !Object.prototype.hasOwnProperty.call(raw, 'response')) return null;
        try {
          var responseText = JSON.stringify(raw.response);
          if (responseText === undefined) return null;
          var state = { response: JSON.parse(responseText) };
          if (raw.blocks !== undefined) {
            if (!Array.isArray(raw.blocks)) return null;
            var blocksText = JSON.stringify(raw.blocks);
            if (blocksText === undefined) return null;
            state.blocks = JSON.parse(blocksText);
          }
          return state;
        } catch (error) {
          return null;
        }
      }

      function replayStateFromResult(result) {
        if (!isHistoryObject(result)) return null;
        var response = {};
        if (typeof result.id === 'string' && result.id) response.id = result.id;
        if (typeof result.object === 'string' && result.object) response.object = result.object;
        if (typeof result.created === 'number' && isFinite(result.created)) response.created = result.created;
        if (typeof result.model === 'string' && result.model) response.model = result.model;
        if (typeof result.system_fingerprint === 'string' && result.system_fingerprint) {
          response.system_fingerprint = result.system_fingerprint;
        }
        var choice = result.choices && result.choices[0];
        if (choice && typeof choice.finish_reason === 'string' && choice.finish_reason) {
          response.finish_reason = choice.finish_reason;
        }
        if (!Object.keys(response).length) return null;
        return normalizeReplayState({ response: response });
      }

      // 正常成功时，openAIChatStream 会把所有东西组装成 result 返回，replayState 可以从那里取。
      // 用户点停止时 promise 是 reject，拿不到 result；所以每来一个 chunk 就先记住已经露出的
      // 响应级元数据。usage 也一起记，因为有的服务端会在最终结束前单独发一条只带 usage 的 chunk。
      function captureStreamMetadata(turn, chunk) {
        if (!isHistoryObject(chunk)) return;
        var meta = turn.streamMeta || {};
        // 后面的 usage chunk 往往不带完整的 id/model，只在字段真的出现时覆盖，别把前面记下的擦掉。
        if (typeof chunk.id === 'string' && chunk.id) meta.id = chunk.id;
        if (typeof chunk.object === 'string' && chunk.object) meta.object = chunk.object;
        if (typeof chunk.created === 'number' && isFinite(chunk.created)) meta.created = chunk.created;
        if (typeof chunk.model === 'string' && chunk.model) meta.model = chunk.model;
        if (typeof chunk.system_fingerprint === 'string' && chunk.system_fingerprint) {
          meta.system_fingerprint = chunk.system_fingerprint;
        }
        var choice = chunk.choices && chunk.choices[0];
        if (choice && typeof choice.finish_reason === 'string' && choice.finish_reason) {
          meta.finish_reason = choice.finish_reason;
        }
        turn.streamMeta = meta;
        if (chunk.usage) {
          var usage = normalizeUsageFromResult(chunk.usage);
          if (usage) turn.streamUsage = usage;
        }
      }

      // streamMeta 是流式过程中的可空集合，不能整块塞进历史。固定挑 DSH ReplayEnvelope 的
      // response 允许的这几个响应级字段；provider 没发的字段就不存在，不补默认值。
      function replayStateFromStreamMeta(meta) {
        if (!isHistoryObject(meta)) return null;
        var response = {};
        ['id', 'object', 'created', 'model', 'system_fingerprint', 'finish_reason'].forEach(function (key) {
          if (meta[key] !== undefined) response[key] = meta[key];
        });
        if (!Object.keys(response).length) return null;
        return normalizeReplayState({ response: response });
      }

      function createAssistantHistoryData(turnNumber, step, modelId, reasoning, content, options) {
        options = options || {};
        var blocks = [];
        if (reasoning) blocks.push({ type: 'reasoning', text: reasoning });
        if (content) blocks.push({ type: 'text', text: content });
        if (Array.isArray(options.toolCalls)) {
          options.toolCalls.forEach(function (call) {
            blocks.push({ type: 'tool-call', id: call.id, name: call.name, arguments: call.arguments });
          });
        }
        var data = {
          turn: turnNumber,
          step: step,
          message: {
            role: 'assistant',
            content: blocks,
            source: {
              kind: 'model',
              provider: AI_PROVIDER,
              model: getAiModel(modelId) ? modelId : DEFAULT_AI_MODEL
            },
            id: options.id || newId('msg')
          }
        };
        if (options.replayState) {
          var replayState = normalizeReplayState(options.replayState);
          if (replayState) data.message.source.replayState = replayState;
        }
        if (options.timeKnown === false) data.timeKnown = false;
        // interrupted 只能挂在留下来的 assistant/message 上。失败 attempt 不是表层回答，
        // 即使它是被停下来的，也仍由 assistant/attempt 表示。
        if (options.interrupted === true && options.attempt !== true) data.interrupted = true;
        var finishReason = normalizeHistoryFinishReason(options.finishReason);
        if (finishReason) data.finishReason = finishReason;
        var timing = {};
        if (options.timing && typeof options.timing.reasoningMs === 'number' && isFinite(options.timing.reasoningMs) && options.timing.reasoningMs >= 0) {
          timing.reasoningMs = options.timing.reasoningMs;
        }
        if (options.timing && typeof options.timing.decodeMs === 'number' && isFinite(options.timing.decodeMs) && options.timing.decodeMs >= 0) {
          timing.decodeMs = options.timing.decodeMs;
        }
        if (Object.keys(timing).length) data.timing = timing;
        if (options.usage && options.attempt !== true) data.usage = options.usage;
        return data;
      }

      function historyRequestConfig(data) {
        var config = data && data.header && data.header.config;
        if (!config) return null;
        var result = { provider: config.provider, model: config.model, reasoningEffort: config.reasoningEffort, maxTokens: config.maxTokens };
        if (Array.isArray(data.header.tools)) result.tools = data.header.tools;
        return result;
      }

      function normalizeHistoryContentBlocks(rawBlocks, allowEmpty, allowToolCalls) {
        if (!Array.isArray(rawBlocks)) return null;
        var blocks = [];
        for (var i = 0; i < rawBlocks.length; i++) {
          var block = rawBlocks[i];
          if (!isHistoryObject(block)) return null;
          if (block.type === 'tool-call') {
            if (allowToolCalls !== true || typeof block.id !== 'string' || !block.id
              || typeof block.name !== 'string' || !block.name || typeof block.arguments !== 'string') return null;
            blocks.push({ type: 'tool-call', id: block.id, name: block.name, arguments: block.arguments });
            continue;
          }
          if ((block.type !== 'reasoning' && block.type !== 'text') || typeof block.text !== 'string') return null;
          if (!block.text) continue;
          blocks.push({ type: block.type, text: block.text });
        }
        if (!blocks.length && allowEmpty !== true) return null;
        return blocks;
      }

      function normalizeHistoryTextBlocks(rawBlocks, allowEmpty) {
        var blocks = normalizeHistoryContentBlocks(rawBlocks, allowEmpty);
        if (!blocks) return null;
        for (var i = 0; i < blocks.length; i++) if (blocks[i].type !== 'text') return null;
        return blocks;
      }

      function normalizeV5UserMessage(data) {
        if (!isHistoryObject(data) || data.role !== 'user' || typeof data.id !== 'string' || !data.id
          || !isHistoryObject(data.source) || typeof data.source.kind !== 'string' || !data.source.kind) return null;
        var blocks = normalizeHistoryTextBlocks(data.content, true);
        if (!blocks) return null;
        var clean = {
          role: 'user',
          content: blocks,
          source: { kind: data.source.kind },
          id: data.id
        };
        if (data.timeKnown === false) clean.timeKnown = false;
        return clean;
      }

      function normalizeV5SystemMessage(data) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0 || !isHistoryObject(data.message)) return null;
        var message = data.message;
        if (message.role !== 'system' || typeof message.id !== 'string' || !message.id
          || !isHistoryObject(message.source) || message.source.kind !== 'system-prompt') return null;
        var blocks = normalizeHistoryTextBlocks(message.content, true);
        if (!blocks) return null;
        return {
          turn: data.turn,
          step: data.step,
          message: { role: 'system', content: blocks, source: { kind: 'system-prompt' }, id: message.id }
        };
      }

      function normalizeV5AssistantData(data, isAttempt) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0 || !isHistoryObject(data.message)) return null;
        var message = data.message;
        if (message.role !== 'assistant' || typeof message.id !== 'string' || !message.id
          || !isHistoryObject(message.source) || message.source.kind !== 'model'
          || typeof message.source.provider !== 'string' || !message.source.provider
          || typeof message.source.model !== 'string' || !getAiModel(message.source.model)) return null;
        var blocks = normalizeHistoryContentBlocks(message.content, isAttempt === true);
        if (!blocks) return null;
        var clean = {
          turn: data.turn,
          step: data.step,
          message: {
            role: 'assistant',
            content: blocks,
            source: { kind: 'model', provider: message.source.provider, model: message.source.model },
            id: message.id
          }
        };
        if (data.timeKnown === false) clean.timeKnown = false;
        if (typeof data.finishReason === 'string' && data.finishReason) clean.finishReason = data.finishReason;
        var timing = historyTiming(data);
        if (Object.keys(timing).length) clean.timing = timing;
        if (!isAttempt) {
          var usage = normalizeStoredUsageV5(data.usage);
          if (usage) clean.usage = usage;
        }
        return clean;
      }

      function normalizeV5RequestHeader(data) {
        if (!isHistoryObject(data) || !isHistoryObject(data.header) || !isHistoryObject(data.header.config)) return null;
        var config = data.header.config;
        if (typeof config.provider !== 'string' || !config.provider
          || !getAiModel(config.model) || !getAiEffort(config.reasoningEffort)
          || ['initial', 'resume', 'change', 'series'].indexOf(data.reason) < 0) return null;
        var cleanConfig = { provider: config.provider, model: config.model, reasoningEffort: config.reasoningEffort };
        if (typeof config.maxTokens === 'number' && isFinite(config.maxTokens) && config.maxTokens > 0) cleanConfig.maxTokens = config.maxTokens;
        return { header: { config: cleanConfig }, reason: data.reason };
      }

      function normalizeV5RequestContext(data) {
        if (!isHistoryObject(data) || typeof data.provider !== 'string' || !data.provider
          || !getAiModel(data.model)) return null;
        var clean = { provider: data.provider, model: data.model };
        if (typeof data.contextWindow === 'number' && isFinite(data.contextWindow) && data.contextWindow > 0) clean.contextWindow = data.contextWindow;
        return clean;
      }

      function normalizeV5ModelSelection(data) {
        if (!isHistoryObject(data) || typeof data.provider !== 'string' || !data.provider || !getAiModel(data.model)) return null;
        var clean = { provider: data.provider, model: data.model };
        if (data.reasoningEffort !== undefined) {
          if (!getAiEffort(data.reasoningEffort)) return null;
          clean.reasoningEffort = data.reasoningEffort;
        }
        return clean;
      }

      function normalizeV5Retry(data) {
        if (!isHistoryObject(data) || typeof data.retryId !== 'string' || !data.retryId || data.mode !== 'normal'
          || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0
          || !Number.isInteger(data.retry) || data.retry < 1
          || !Number.isInteger(data.maxRetries) || data.maxRetries < 0
          || typeof data.delayMs !== 'number' || !isFinite(data.delayMs) || data.delayMs < 0
          || !isHistoryObject(data.failure) || typeof data.failure.code !== 'string' || !data.failure.code
          || typeof data.failure.message !== 'string') return null;
        var failure = { code: data.failure.code, message: data.failure.message };
        if (typeof data.failure.status === 'number' && isFinite(data.failure.status)) failure.status = data.failure.status;
        if (typeof data.failure.providerRetryAfterMs === 'number' && isFinite(data.failure.providerRetryAfterMs) && data.failure.providerRetryAfterMs > 0) {
          failure.providerRetryAfterMs = data.failure.providerRetryAfterMs;
        }
        return {
          retryId: data.retryId,
          turn: data.turn,
          step: data.step,
          provider: typeof data.provider === 'string' && data.provider ? data.provider : AI_PROVIDER,
          mode: 'normal',
          policyKey: typeof data.policyKey === 'string' && data.policyKey ? data.policyKey : 'normal',
          retry: data.retry,
          maxRetries: data.maxRetries,
          delayMs: data.delayMs,
          failure: failure
        };
      }

      // v5 validation is frozen here so existing v5 snapshots can be read and
      // upgraded to the DSH-aligned v6 shape without changing their meaning.
      function normalizeConversationEventsV5(rawEvents) {
        if (!Array.isArray(rawEvents) || !rawEvents.length) return null;
        var events = [];
        for (var index = 0; index < rawEvents.length; index++) {
          var event = rawEvents[index];
          if (!isHistoryObject(event) || event.seq !== index || typeof event.type !== 'string'
            || normalizeMessageTime(event.time) === null || !isHistoryObject(event.data)) return null;
          var data = event.data;
          var clean;
          if (event.type === 'turn/start') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            clean = { turn: data.turn };
            if (data.timed === true) clean.timed = true;
          } else if (event.type === 'turn/end') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            var reason = normalizeTurnEndReason(data.reason);
            if (!reason) return null;
            clean = { turn: data.turn, reason: reason };
          } else if (event.type === 'step/start' || event.type === 'step/end') {
            if (!Number.isInteger(data.turn) || data.turn <= 0 || !Number.isInteger(data.step) || data.step <= 0) return null;
            clean = { turn: data.turn, step: data.step };
          } else if (event.type === 'request/header') {
            clean = normalizeV5RequestHeader(data);
            if (!clean) return null;
          } else if (event.type === 'request/context') {
            clean = normalizeV5RequestContext(data);
            if (!clean) return null;
          } else if (event.type === 'model/selection') {
            clean = normalizeV5ModelSelection(data);
            if (!clean) return null;
          } else if (event.type === 'system/message') {
            clean = normalizeV5SystemMessage(data);
            if (!clean) return null;
          } else if (event.type === 'user/message') {
            clean = normalizeV5UserMessage(data);
            if (!clean) return null;
          } else if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            clean = normalizeV5AssistantData(data, event.type === 'assistant/attempt');
            if (!clean) return null;
          } else if (event.type === 'llm/retry') {
            clean = normalizeV5Retry(data);
            if (!clean) return null;
          } else if (event.type === 'llm/retry-started') {
            if (typeof data.retryId !== 'string' || !data.retryId
              || !Number.isInteger(data.turn) || data.turn <= 0
              || !Number.isInteger(data.step) || data.step <= 0
              || !Number.isInteger(data.retry) || data.retry < 1) return null;
            clean = { retryId: data.retryId, turn: data.turn, step: data.step, retry: data.retry };
          } else {
            return null;
          }
          var normalizedEvent = { type: event.type, seq: event.seq, time: event.time, data: clean };
          if (AI_HISTORY_SURFACE_TYPES.indexOf(event.type) >= 0) normalizedEvent.surfaceOp = 'append';
          events.push(normalizedEvent);
        }
        return events;
      }

      function upgradeV5UsageToV6(raw) {
        var old = normalizeStoredUsageV5(raw);
        if (!old) return null;
        var next = {};
        if (typeof old.inputTokens === 'number') {
          next.inputTokens = Math.max(0, old.inputTokens - (old.cacheReadTokens || 0) - (old.cacheWriteTokens || 0));
        }
        if (typeof old.outputTokens === 'number') next.outputTokens = old.outputTokens;
        if (typeof old.cacheReadTokens === 'number') next.cacheReadTokens = old.cacheReadTokens;
        if (typeof old.cacheWriteTokens === 'number' && old.cacheWriteTokens > 0) next.cacheWriteTokens = old.cacheWriteTokens;
        if (typeof old.reasoningTokens === 'number' && old.reasoningTokens > 0) next.reasoningTokens = old.reasoningTokens;
        if (typeof old.totalTokens === 'number') next.totalTokens = old.totalTokens;
        else if (typeof old.inputTokens === 'number' || typeof old.outputTokens === 'number') next.totalTokens = (old.inputTokens || 0) + (old.outputTokens || 0);
        return normalizeStoredUsage(next);
      }

      function upgradeV5ProviderToV6(provider) {
        return provider === 'deepseek' ? AI_PROVIDER : provider;
      }

      function upgradeV5SystemSourceToV6(message) {
        if (!message.source || !Array.isArray(message.source.sections)) {
          message.source.sections = (message.content || []).map(function (block, index) {
            return { name: AI_SYSTEM_SECTION_NAME + (index ? ':' + index : ''), state: 'active', order: index, contentIndex: index };
          });
        }
        return message;
      }

      function upgradeV5EventsToV6(events) {
        return events.map(function (event) {
          var data = JSON.parse(JSON.stringify(event.data));
          if (event.type === 'request/header') data.header.config.provider = upgradeV5ProviderToV6(data.header.config.provider);
          if (event.type === 'request/context' || event.type === 'model/selection') data.provider = upgradeV5ProviderToV6(data.provider);
          if (event.type === 'llm/retry') data.provider = upgradeV5ProviderToV6(data.provider);
          if (event.type === 'system/message') upgradeV5SystemSourceToV6(data.message);
          if (event.type === 'user/message' && data.source && data.source.kind === 'user') data.source.kind = 'user';
          if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            data.message.source.provider = upgradeV5ProviderToV6(data.message.source.provider);
            if (data.finishReason !== undefined) {
              var finish = normalizeHistoryFinishReason(data.finishReason);
              if (finish) data.finishReason = finish; else delete data.finishReason;
            }
            if (event.type === 'assistant/message' && data.usage) data.usage = upgradeV5UsageToV6(data.usage);
          }
          var upgraded = { type: event.type, seq: event.seq, time: event.time, data: data };
          if (event.surfaceOp === 'append') upgraded.surfaceOp = 'append';
          return upgraded;
        });
      }

      function normalizeV6UserMessage(data) {
        if (!isHistoryObject(data) || data.role !== 'user' || typeof data.id !== 'string' || !data.id
          || !isHistoryObject(data.source) || typeof data.source.kind !== 'string' || !data.source.kind) return null;
        var blocks = normalizeHistoryTextBlocks(data.content, true);
        if (!blocks) return null;
        var source = { kind: data.source.kind };
        ['rpcId', 'clientTimeZone', 'form'].forEach(function (key) {
          if (typeof data.source[key] === 'string' && data.source[key]) source[key] = data.source[key];
        });
        if (typeof data.source.summary === 'string' && data.source.summary) source.summary = data.source.summary;
        var clean = { role: 'user', content: blocks, source: source, id: data.id };
        if (data.timeKnown === false) clean.timeKnown = false;
        return clean;
      }

      function normalizeV6SystemMessage(data) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0 || !isHistoryObject(data.message)) return null;
        var message = data.message;
        if (message.role !== 'system' || typeof message.id !== 'string' || !message.id
          || !isHistoryObject(message.source) || message.source.kind !== 'system-prompt'
          || !Array.isArray(message.source.sections)) return null;
        var blocks = normalizeHistoryTextBlocks(message.content, true);
        if (!blocks) return null;
        var sections = [];
        for (var i = 0; i < message.source.sections.length; i++) {
          var section = message.source.sections[i];
          if (!isHistoryObject(section) || typeof section.name !== 'string' || !section.name) return null;
          if (section.state === 'active') {
            if (!Number.isFinite(section.order) || !Number.isInteger(section.contentIndex)
              || section.contentIndex < 0 || section.contentIndex >= blocks.length) return null;
            sections.push({ name: section.name, state: 'active', order: section.order, contentIndex: section.contentIndex });
          } else if (section.state === 'retired') {
            sections.push({ name: section.name, state: 'retired' });
          } else return null;
        }
        var source = { kind: 'system-prompt' };
        if (message.source.complete === true) source.complete = true;
        if (message.source.reset === true) source.reset = true;
        source.sections = sections;
        return {
          turn: data.turn,
          step: data.step,
          message: { role: 'system', content: blocks, source: source, id: message.id }
        };
      }

      function normalizeV6AssistantData(data, isAttempt) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0 || !isHistoryObject(data.message)) return null;
        var message = data.message;
        if (message.role !== 'assistant' || typeof message.id !== 'string' || !message.id
          || !isHistoryObject(message.source) || message.source.kind !== 'model'
          || typeof message.source.provider !== 'string' || !message.source.provider
          || typeof message.source.model !== 'string' || !getAiModel(message.source.model)) return null;
        var blocks = normalizeHistoryContentBlocks(message.content, isAttempt === true, true);
        if (!blocks) return null;
        var source = { kind: 'model', provider: message.source.provider, model: message.source.model };
        if (message.source.replayState !== undefined) {
          var replayState = normalizeReplayState(message.source.replayState);
          if (!replayState) return null;
          source.replayState = replayState;
        }
        var clean = {
          turn: data.turn,
          step: data.step,
          message: {
            role: 'assistant',
            content: blocks,
            source: source,
            id: message.id
          }
        };
        if (data.timeKnown === false) clean.timeKnown = false;
        if (!isAttempt && data.interrupted === true) clean.interrupted = true;
        if (data.finishReason !== undefined) {
          var finish = normalizeHistoryFinishReason(data.finishReason);
          if (!finish) return null;
          clean.finishReason = finish;
        }
        var timing = historyTiming(data);
        if (Object.keys(timing).length) clean.timing = timing;
        if (!isAttempt) {
          var usage = normalizeStoredUsage(data.usage);
          if (usage) clean.usage = usage;
        }
        return clean;
      }

      function normalizeV6RequestHeader(data) {
        var clean = normalizeV5RequestHeader(data);
        if (!clean) return null;
        if (data.header.tools !== undefined) {
          if (!Array.isArray(data.header.tools)) return null;
          var tools = [];
          for (var i = 0; i < data.header.tools.length; i++) {
            var tool = data.header.tools[i];
            if (!isHistoryObject(tool) || typeof tool.name !== 'string' || !tool.name
              || !isHistoryObject(tool.parameters)) return null;
            try { tools.push(JSON.parse(JSON.stringify(tool))); } catch (error) { return null; }
          }
          clean.header.tools = tools;
        }
        if (data.startsSeries === true) clean.startsSeries = true;
        return clean;
      }

      function normalizeV6ToolCall(data) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0
          || typeof data.callId !== 'string' || !data.callId
          || typeof data.name !== 'string' || !data.name
          || typeof data.arguments !== 'string') return null;
        return { turn: data.turn, step: data.step, callId: data.callId, name: data.name, arguments: data.arguments };
      }

      function normalizeV6ToolResult(data) {
        if (!isHistoryObject(data) || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0 || !isHistoryObject(data.message)) return null;
        var message = data.message;
        if (message.role !== 'tool' || typeof message.id !== 'string' || !message.id
          || typeof message.toolCallId !== 'string' || !message.toolCallId
          || !isHistoryObject(message.source) || message.source.kind !== 'tool'
          || message.source.callId !== message.toolCallId) return null;
        if (message.isError !== undefined && typeof message.isError !== 'boolean') return null;
        var blocks = normalizeHistoryTextBlocks(message.content, true);
        if (!blocks) return null;
        var cleanMessage = {
          role: 'tool',
          source: { kind: 'tool', callId: message.toolCallId },
          toolCallId: message.toolCallId,
          content: blocks,
          id: message.id
        };
        if (typeof message.isError === 'boolean') cleanMessage.isError = message.isError;
        var clean = { turn: data.turn, step: data.step, message: cleanMessage };
        if (data.error !== undefined) {
          if (message.isError !== true || !isHistoryObject(data.error)
            || typeof data.error.name !== 'string' || !data.error.name
            || typeof data.error.code !== 'string' || !data.error.code) return null;
          clean.error = { name: data.error.name, code: data.error.code };
          if (typeof data.error.reason === 'string' && data.error.reason) clean.error.reason = data.error.reason;
        }
        return clean;
      }

      function normalizeV6Retry(data) {
        if (!isHistoryObject(data) || typeof data.retryId !== 'string' || !data.retryId || data.mode !== 'normal'
          || !Number.isInteger(data.turn) || data.turn <= 0
          || !Number.isInteger(data.step) || data.step <= 0
          || !Number.isInteger(data.retry) || data.retry < 1
          || !Number.isInteger(data.maxRetries) || data.maxRetries < 0
          || typeof data.delayMs !== 'number' || !isFinite(data.delayMs) || data.delayMs < 0) return null;
        var failure = normalizeLlmFailure(data.failure);
        if (!failure || !failure.code) return null;
        return {
          retryId: data.retryId,
          turn: data.turn,
          step: data.step,
          provider: typeof data.provider === 'string' && data.provider ? data.provider : AI_PROVIDER,
          mode: 'normal',
          policyKey: typeof data.policyKey === 'string' && data.policyKey ? data.policyKey : 'normal',
          retry: data.retry,
          maxRetries: data.maxRetries,
          delayMs: data.delayMs,
          failure: failure
        };
      }

      function normalizeConversationEvents(rawEvents) {
        if (!Array.isArray(rawEvents) || !rawEvents.length) return null;
        var events = [];
        for (var index = 0; index < rawEvents.length; index++) {
          var event = rawEvents[index];
          if (!isHistoryObject(event) || event.seq !== index || typeof event.type !== 'string'
            || normalizeMessageTime(event.time) === null || !isHistoryObject(event.data)) return null;
          var data = event.data;
          var clean;
          if (event.type === 'turn/start') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            clean = { turn: data.turn };
            if (data.timed === true) clean.timed = true;
          } else if (event.type === 'turn/end') {
            if (!Number.isInteger(data.turn) || data.turn <= 0) return null;
            var reason = normalizeTurnEndReason(data.reason);
            if (!reason) return null;
            clean = { turn: data.turn, reason: reason };
          } else if (event.type === 'step/start' || event.type === 'step/end') {
            if (!Number.isInteger(data.turn) || data.turn <= 0 || !Number.isInteger(data.step) || data.step <= 0) return null;
            clean = { turn: data.turn, step: data.step };
          } else if (event.type === 'request/header') {
            clean = normalizeV6RequestHeader(data);
            if (!clean) return null;
          } else if (event.type === 'request/context') {
            clean = normalizeV5RequestContext(data);
            if (!clean) return null;
          } else if (event.type === 'model/selection') {
            clean = normalizeV5ModelSelection(data);
            if (!clean) return null;
          } else if (event.type === 'system/message') {
            clean = normalizeV6SystemMessage(data);
            if (!clean) return null;
          } else if (event.type === 'user/message') {
            clean = normalizeV6UserMessage(data);
            if (!clean) return null;
          } else if (event.type === 'tool/call') {
            clean = normalizeV6ToolCall(data);
            if (!clean) return null;
          } else if (event.type === 'tool/result') {
            clean = normalizeV6ToolResult(data);
            if (!clean) return null;
          } else if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            clean = normalizeV6AssistantData(data, event.type === 'assistant/attempt');
            if (!clean) return null;
          } else if (event.type === 'llm/retry') {
            clean = normalizeV6Retry(data);
            if (!clean) return null;
          } else if (event.type === 'llm/retry-started') {
            if (typeof data.retryId !== 'string' || !data.retryId
              || !Number.isInteger(data.turn) || data.turn <= 0
              || !Number.isInteger(data.step) || data.step <= 0
              || !Number.isInteger(data.retry) || data.retry < 1) return null;
            clean = { retryId: data.retryId, turn: data.turn, step: data.step, retry: data.retry };
          } else {
            return null;
          }
          var normalizedEvent = { type: event.type, seq: event.seq, time: event.time, data: clean };
          if (AI_HISTORY_SURFACE_TYPES.indexOf(event.type) >= 0) normalizedEvent.surfaceOp = 'append';
          if (event.sourceEventSeqs !== undefined) {
            if (event.type !== 'tool/result' || !Array.isArray(event.sourceEventSeqs)) return null;
            normalizedEvent.sourceEventSeqs = [];
            for (var sourceIndex = 0; sourceIndex < event.sourceEventSeqs.length; sourceIndex++) {
              var sourceSeq = event.sourceEventSeqs[sourceIndex];
              if (!Number.isInteger(sourceSeq) || sourceSeq < 0 || sourceSeq >= event.seq
                || normalizedEvent.sourceEventSeqs.indexOf(sourceSeq) >= 0) return null;
              normalizedEvent.sourceEventSeqs.push(sourceSeq);
            }
          }
          events.push(normalizedEvent);
        }
        return events;
      }

      function deriveMessagesFromEvents(events) {
        var messages = [];
        var attempts = Object.create(null);
        var assistantsByTurn = Object.create(null);
        var turnStarts = Object.create(null);
        var turnPrompts = Object.create(null);
        var turnContexts = Object.create(null);
        var injectedTurns = Object.create(null);
        var toolCallOwners = new Map();
        var currentTurn = 0;
        var hasEarlierPrompt = false;
        var currentModel = DEFAULT_AI_MODEL;
        var currentEffort = DEFAULT_AI_REASONING_EFFORT;
        function attachTurnInjected(message, turnNumber) {
          if (injectedTurns[turnNumber]) return message;
          injectedTurns[turnNumber] = true;
          var prompt = turnPrompts[turnNumber];
          if (prompt) {
            message.systemPrompt = prompt.text;
            if (prompt.update) message.systemPromptUpdate = true;
            if (prompt.summary) message.systemPromptSummary = prompt.summary;
          }
          var contexts = turnContexts[turnNumber];
          if (contexts && contexts.length) message.contextInjections = contexts.slice();
          return message;
        }
        for (var index = 0; index < events.length; index++) {
          var event = events[index];
          var data = event.data;
          if (event.type === 'turn/start') {
            turnStarts[data.turn] = { time: event.time, timed: data.timed === true };
            currentTurn = data.turn;
          } else if (event.type === 'request/header') {
            var headerConfig = historyRequestConfig(data);
            if (headerConfig && getAiModel(headerConfig.model)) {
              currentModel = headerConfig.model;
              if (getAiEffort(headerConfig.reasoningEffort)) currentEffort = headerConfig.reasoningEffort;
            }
          } else if (event.type === 'request/context') {
            if (getAiModel(data.model)) currentModel = data.model;
          } else if (event.type === 'model/selection') {
            var nextModelInfo = getAiModel(data.model);
            if (nextModelInfo) {
              currentModel = data.model;
              if (getAiEffort(data.reasoningEffort)) currentEffort = data.reasoningEffort;
            }
          } else if (event.type === 'system/message') {
            turnPrompts[data.turn] = {
              text: historySystemText(data),
              update: hasEarlierPrompt,
              summary: historySystemSectionSummary(data)
            };
            hasEarlierPrompt = true;
          } else if (event.type === 'user/message') {
            var contextInjection = historyContextInjection(data);
            if (contextInjection) {
              if (currentTurn > 0) {
                if (!turnContexts[currentTurn]) turnContexts[currentTurn] = [];
                turnContexts[currentTurn].push(contextInjection);
              }
              continue;
            }
            var user = { role: 'user', content: historyUserText(data) };
            if (data.timeKnown !== false) user.time = event.time;
            messages.push(user);
          } else if (event.type === 'assistant/message') {
            var parts = historyAssistantParts(data);
            var timing = historyTiming(data);
            var sourceModel = data.message.source && getAiModel(data.message.source.model) ? data.message.source.model : currentModel;
            var assistant = { role: 'assistant', content: parts.content, turn: data.turn };
            if (data.timeKnown !== false) assistant.time = event.time;
            assistant.model = getAiModel(sourceModel) ? sourceModel : DEFAULT_AI_MODEL;
            assistant.reasoningEffort = getAiEffort(currentEffort) ? currentEffort : DEFAULT_AI_REASONING_EFFORT;
            assistant.step = data.step;
            if (parts.reasoning) assistant.reasoning = parts.reasoning;
            if (parts.toolCalls.length) {
              assistant.toolCalls = parts.toolCalls.map(function (call) {
                var record = { id: call.id, name: call.name, arguments: call.arguments };
                toolCallOwners.set(call.id, { assistant: assistant, call: record });
                return record;
              });
            }
            if (typeof timing.reasoningMs === 'number') assistant.reasoningMs = timing.reasoningMs;
            if (typeof timing.decodeMs === 'number') assistant.decodeMs = timing.decodeMs;
            if (data.finishReason) assistant.finishReason = historyFinishReasonKind(data.finishReason);
            if (data.usage) assistant.usage = data.usage;
            // interrupted 是事件自己的标记，要跟着 assistant 留到界面；它不是 error，
            // 所以后面按 error 走的分支碰不到它。
            if (data.interrupted === true) assistant.interrupted = true;
            attachTurnInjected(assistant, data.turn);
            if (assistantsByTurn[data.turn] && assistantsByTurn[data.turn] !== assistant) {
              assistantsByTurn[data.turn].intermediate = true;
            }
            messages.push(assistant);
            assistantsByTurn[data.turn] = assistant;
          } else if (event.type === 'tool/call') {
            // The call's arguments are already projected from the preceding
            // assistant/message; the event remains in the log for DSH-shaped replay.
          } else if (event.type === 'tool/result') {
            var resultMessage = data.message;
            var resultOwner = toolCallOwners.get(resultMessage.toolCallId);
            if (resultOwner) {
              resultOwner.call.result = {
                text: historyBlockText(resultMessage.content, 'text'),
                isError: resultMessage.isError === true
              };
              if (data.error) resultOwner.call.result.error = JSON.parse(JSON.stringify(data.error));
              if (!resultOwner.call.result.isError && resultOwner.call.name === 'ask_user_question') {
                var answeredQuestions = askQuestionsFromArguments(resultOwner.call.arguments);
                var answerValue = askAnswersFromResultText(resultOwner.call.result.text);
                if (answeredQuestions && answerValue) {
                  messages.push({
                    role: 'question-answer',
                    callId: resultMessage.toolCallId,
                    questions: answeredQuestions,
                    answers: answerValue.answers,
                    time: event.time,
                    content: questionAnswerCopyText(answeredQuestions, answerValue.answers)
                  });
                }
              }
            }
          } else if (event.type === 'assistant/attempt') {
            var attemptParts = historyAssistantParts(data);
            var attemptTiming = historyTiming(data);
            var attempt = { content: attemptParts.content };
            if (attemptParts.reasoning) attempt.reasoning = attemptParts.reasoning;
            if (typeof attemptTiming.reasoningMs === 'number') attempt.reasoningMs = attemptTiming.reasoningMs;
            if (typeof attemptTiming.decodeMs === 'number') attempt.decodeMs = attemptTiming.decodeMs;
            if (data.finishReason) attempt.finishReason = historyFinishReasonKind(data.finishReason);
            if (data.timeKnown === false) attempt.timeKnown = false;
            attempts[data.turn] = attempt;
          } else if (event.type === 'turn/end' && data.reason.kind === 'error') {
            var failedAttempt = attempts[data.turn] || { content: '' };
            var failed = {
              role: 'assistant',
              turn: data.turn,
              content: failedAttempt.content,
              time: event.time,
              error: JSON.parse(JSON.stringify(data.reason.error))
            };
            failed.model = getAiModel(currentModel) ? currentModel : DEFAULT_AI_MODEL;
            failed.reasoningEffort = getAiEffort(currentEffort) ? currentEffort : DEFAULT_AI_REASONING_EFFORT;
            failed.turnStatus = 'error';
            var failedStart = turnStarts[data.turn];
            if (failedStart && failedStart.timed) failed.turnDurationMs = Math.max(0, event.time - failedStart.time);
            if (failedAttempt.reasoning) failed.reasoning = failedAttempt.reasoning;
            if (typeof failedAttempt.reasoningMs === 'number') failed.reasoningMs = failedAttempt.reasoningMs;
            if (failedAttempt.finishReason) failed.finishReason = failedAttempt.finishReason;
            if (data.usage) failed.usage = data.usage;
            if (assistantsByTurn[data.turn]) assistantsByTurn[data.turn].intermediate = true;
            attachTurnInjected(failed, data.turn);
            messages.push(failed);
            delete attempts[data.turn];
          } else if (event.type === 'turn/end' && data.reason.kind === 'aborted') {
            var stopped = assistantsByTurn[data.turn];
            if (stopped) {
              stopped.turnStatus = 'aborted';
              var stoppedStart = turnStarts[data.turn];
              if (stoppedStart && stoppedStart.timed) {
                stopped.turnDurationMs = Math.max(0, event.time - stoppedStart.time);
              }
            } else {
              // 一个可见块都没收到就停了：历史只能留下空的 assistant/attempt，不能伪造成
              // assistant/message，不然下一轮会凭空多出一条空的 assistant 历史。这里造的对象
              // 只存在于运行时的 messages 里，刷新时同样由 aborted 结束原因再投影出来；
              // syntheticStopped 让它绝不被 priorRequestMessages 发给模型。
              var stoppedWithoutContent = {
                role: 'assistant', content: '', turn: data.turn, time: event.time,
                turnStatus: 'aborted', interrupted: true, syntheticStopped: true,
                model: getAiModel(currentModel) ? currentModel : DEFAULT_AI_MODEL,
                reasoningEffort: getAiEffort(currentEffort) ? currentEffort : DEFAULT_AI_REASONING_EFFORT
              };
              var stoppedTurnStart = turnStarts[data.turn];
              if (stoppedTurnStart && stoppedTurnStart.timed) {
                stoppedWithoutContent.turnDurationMs = Math.max(0, event.time - stoppedTurnStart.time);
              }
              if (assistantsByTurn[data.turn]) assistantsByTurn[data.turn].intermediate = true;
              attachTurnInjected(stoppedWithoutContent, data.turn);
              messages.push(stoppedWithoutContent);
            }
          } else if (event.type === 'turn/end' && data.reason.kind === 'max-tokens') {
            var target = assistantsByTurn[data.turn];
            if (target) {
              target.maxTokens = true;
              target.turnStatus = 'completed';
              var start = turnStarts[data.turn];
              if (start && start.timed) target.turnDurationMs = Math.max(0, event.time - start.time);
            }
          } else if (event.type === 'turn/end' && data.reason.kind === 'completed') {
            var completed = assistantsByTurn[data.turn];
            if (completed) {
              completed.turnStatus = 'completed';
              var completedStart = turnStarts[data.turn];
              if (completedStart && completedStart.timed) {
                completed.turnDurationMs = Math.max(0, event.time - completedStart.time);
              }
            }
          }
        }
        return messages;
      }

      // Rebuild the OpenAI-compatible request history from the derived view.
      // Context injections remain user-role context; a tool-using assistant
      // turn replays its tool_calls followed by each paired tool result.
      function buildRequestHistoryFromMessages(messages) {
        var out = [];
        (messages || []).forEach(function (message) {
          if (message.role === 'assistant' && Array.isArray(message.contextInjections)) {
            message.contextInjections.forEach(function (contextInjection) {
              out.push({ role: 'user', content: contextInjection.content });
            });
          }
          if (message.role === 'assistant') {
            if (message.error) return;
            var toolCalls = Array.isArray(message.toolCalls) ? message.toolCalls : [];
            if (toolCalls.length) {
              // An incomplete tool step cannot be replayed without every
              // matching tool result; do not create an invalid provider request.
              if (toolCalls.some(function (call) { return !call.result; })) return;
              out.push({
                role: 'assistant',
                content: typeof message.content === 'string' && message.content.trim() ? message.content : null,
                tool_calls: toolCalls.map(function (call) {
                  return { id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } };
                })
              });
              toolCalls.forEach(function (call) {
                out.push({ role: 'tool', tool_call_id: call.id, content: call.result.text });
              });
              return;
            }
            if (message.syntheticStopped !== true && typeof message.content === 'string' && message.content.trim()) {
              out.push({ role: 'assistant', content: message.content });
            }
            return;
          }
          if (message.role === 'user') out.push({ role: 'user', content: message.content });
        });
        return out;
      }

      function appendConversationEvent(conversation, type, data, time) {
        if (!Array.isArray(conversation.events)) conversation.events = [];
        var event = { type: type, seq: conversation.events.length, time: time, data: data };
        if (AI_HISTORY_SURFACE_TYPES.indexOf(type) >= 0) event.surfaceOp = 'append';
        conversation.events.push(event);
        conversation.messages = deriveMessagesFromEvents(conversation.events);
        return event;
      }

      function nextConversationTurn(conversation) {
        var next = 0;
        (conversation.events || []).forEach(function (event) {
          if (event.data && typeof event.data.turn === 'number' && event.data.turn > next) next = event.data.turn;
        });
        return next + 1;
      }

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
              trajectoryRenderCount = Number.MAX_SAFE_INTEGER;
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

      function setSpeechButtonState(button, state) {
        if (!button) return;
        var loading = state === 'loading';
        var reading = state === 'playing';
        button.classList.toggle('is-loading', loading);
        button.classList.toggle('is-reading', reading);
        var label = loading ? '正在合成语音，点击取消' : (reading ? '停止朗读' : '朗读');
        button.setAttribute('aria-label', label);
        button.title = speechSupported ? label : '当前浏览器不支持语音播放';
      }

      function releaseSpeechResources(state, abortRequest) {
        if (!state) return;
        if (abortRequest && state.controller) {
          try { state.controller.abort(); } catch (error) {}
        }
        state.controller = null;
        if (state.audio) {
          try { state.audio.pause(); } catch (error) {}
          state.audio.onended = null;
          state.audio.onerror = null;
          state.audio = null;
        }
        if (state.objectUrl) {
          try { window.URL.revokeObjectURL(state.objectUrl); } catch (error) {}
          state.objectUrl = null;
        }
      }

      function stopActiveSpeech() {
        var state = activeSpeech;
        if (!state) return;
        activeSpeech = null;
        releaseSpeechResources(state, true);
        if (state.button && state.button.isConnected) setSpeechButtonState(state.button, 'idle');
      }

      function finishSpeech(state) {
        if (activeSpeech !== state) return;
        activeSpeech = null;
        releaseSpeechResources(state, false);
        if (state.button && state.button.isConnected) setSpeechButtonState(state.button, 'idle');
      }

      // Extract a readable plain-text transcript from the rendered answer. The
      // TTS request uses filter_markdown:false, so remove Markdown itself and
      // skip control-bar labels/buttons, footnote back-links and KaTeX markup.
      function assistantSpeechText(element, message) {
        var body = element && element.querySelector('.assistant-body');
        if (!body) return String(message && message.content || '').trim();
        if (body.getAttribute('data-lazy-markdown') === 'pending') hydrateLazyAssistantBody(body);
        var chunks = [];
        var blockTags = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
        function separator() {
          if (chunks.length && chunks[chunks.length - 1] !== '\n') chunks.push('\n');
        }
        function walk(node) {
          if (node.nodeType === 3) {
            var value = String(node.nodeValue || '');
            if (value.trim()) chunks.push(value.replace(/\s+/g, ' '));
            else if (value) chunks.push(' ');
            return;
          }
          if (node.nodeType !== 1) return;
          var tag = node.tagName;
          // “已停止”只是界面状态，不能混进朗读文本；但前面真实的半截回答可以读。
          if (node.matches && node.matches('.md-code-bar,.footnote-backref,button,script,style,.katex,.assistant-stopped')) return;
          if (tag === 'BR') { chunks.push('\n'); return; }
          if (tag === 'IMG') {
            var alt = node.getAttribute('alt');
            if (alt && alt.trim()) chunks.push(alt.trim());
            return;
          }
          if (tag === 'PRE') {
            separator();
            var code = String(node.textContent || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
            if (code) chunks.push(code);
            separator();
            return;
          }
          var isBlock = blockTags.test(tag);
          if (isBlock) separator();
          if (tag === 'TD' || tag === 'TH') chunks.push(' ');
          for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
          if (isBlock) separator();
        }
        walk(body);
        return chunks.join('').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
      }

      function ttsBilledLength(text) {
        var total = 0;
        for (var i = 0; i < text.length; i++) {
          var code = text.charCodeAt(i);
          if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
            total += 2;
            i++;
          } else {
            total += code > 127 ? 2 : 1;
          }
        }
        return total;
      }

      function splitTextForSpeech(text) {
        var source = String(text || '').trim();
        var chunks = [];
        while (source) {
          if (ttsBilledLength(source) <= AI_TTS_MAX_BILLED_CHARS) {
            chunks.push(source);
            break;
          }
          var used = 0, end = 0;
          while (end < source.length) {
            var code = source.charCodeAt(end);
            var step = code >= 0xd800 && code <= 0xdbff && end + 1 < source.length ? 2 : 1;
            var cost = step === 2 || code > 127 ? 2 : 1;
            if (used + cost > AI_TTS_MAX_BILLED_CHARS) break;
            used += cost;
            end += step;
          }
          if (end <= 0) end = 1;
          var cut = end;
          var minimum = Math.floor(end * 0.55);
          for (var p = end - 1; p >= minimum; p--) {
            var ch = source.charAt(p);
            if (ch === '\n' || /[。！？!?；;]/.test(ch)) { cut = p + 1; break; }
          }
          if (cut === end) {
            for (var w = end - 1; w >= minimum; w--) {
              if (/\s/.test(source.charAt(w))) { cut = w + 1; break; }
            }
          }
          if (cut <= 0) cut = end;
          var piece = source.slice(0, cut).trim();
          if (piece) chunks.push(piece);
          source = source.slice(cut).trim();
        }
        return chunks;
      }

      function buildSpeechWav(pcmBuffers, dataBytes) {
        var header = new ArrayBuffer(44);
        var view = new DataView(header);
        function ascii(offset, text) {
          for (var i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
        }
        var blockAlign = AI_TTS_CHANNELS * AI_TTS_BITS / 8;
        ascii(0, 'RIFF');
        view.setUint32(4, 36 + dataBytes, true);
        ascii(8, 'WAVE');
        ascii(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, AI_TTS_CHANNELS, true);
        view.setUint32(24, AI_TTS_SAMPLE_RATE, true);
        view.setUint32(28, AI_TTS_SAMPLE_RATE * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, AI_TTS_BITS, true);
        ascii(36, 'data');
        view.setUint32(40, dataBytes, true);
        return new Blob([header].concat(pcmBuffers), { type: 'audio/wav' });
      }

      async function synthesizeSpeechAudio(text, signal) {
        var client = await aiClientPromise;
        var chunks = splitTextForSpeech(text);
        var buffers = [], totalBytes = 0;
        for (var i = 0; i < chunks.length; i++) {
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
          var response = await client.deepseekTTS({
            text: chunks[i],
            voice_id: AI_TTS_VOICE,
            format: AI_TTS_FORMAT,
            filter_markdown: false
          }, { signal: signal });
          var contentType = String(response.headers.get('content-type') || '').toLowerCase();
          if (contentType.indexOf('audio/pcm') !== 0) {
            var raw = '';
            try { raw = await response.text(); } catch (error) {}
            var detail = raw;
            try {
              var parsed = JSON.parse(raw);
              detail = parsed && parsed.error && (parsed.error.message || parsed.error) || raw;
            } catch (error) {}
            throw new Error(String(detail || '语音合成服务没有返回 PCM 音频'));
          }
          var pcm = await response.arrayBuffer();
          if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
          if (!pcm.byteLength || pcm.byteLength % 2 !== 0) {
            throw new Error('语音合成返回的音频不完整，请重试');
          }
          buffers.push(pcm);
          totalBytes += pcm.byteLength;
        }
        if (!buffers.length) throw new Error('没有可朗读的内容');
        return buildSpeechWav(buffers, totalBytes);
      }

      function speechErrorMessage(error) {
        var message = error && error.message ? String(error.message) : String(error || '');
        var status = error && error.status;
        if (status === 429) return '语音合成请求过于频繁，请稍后重试';
        if (status === 503) return '语音合成服务繁忙，请稍后重试';
        if (status === 504) return '语音合成超时，请稍后重试';
        if (status === 400) {
          if (/No readable text/i.test(message)) return '没有可朗读的内容';
          if (/Content Exists Risk|content.?filter|内容审核/i.test(message)) return '朗读内容未通过内容审核';
          if (/10000|too long|exceed/i.test(message)) return '回答过长，无法朗读';
          return '朗读请求无效：' + message.replace(/^HTTP 400:\s*/i, '');
        }
        if (status === 401 || status === 403 || (error && error.code === 'AUTH')) return '朗读鉴权失败，请刷新页面后重试';
        if (/Failed to fetch|NetworkError|Load failed|network connection|connection lost/i.test(message) || (error && error.code === 'TRANSPORT')) {
          return '语音合成连接中断，请检查网络后重试';
        }
        if (error && error.code === 'TIMEOUT') return '语音合成超时，请稍后重试';
        return '朗读失败：' + (message || '请稍后重试');
      }

      function getCachedSpeechAudio(key) {
        if (!speechAudioCache.has(key)) return null;
        var blob = speechAudioCache.get(key);
        speechAudioCache.delete(key);
        speechAudioCache.set(key, blob);
        return blob;
      }

      function rememberSpeechAudio(key, blob) {
        if (!blob || blob.size > AI_TTS_CACHE_MAX_BYTES) return;
        var previous = speechAudioCache.get(key);
        if (previous) {
          speechAudioCacheBytes -= previous.size;
          speechAudioCache.delete(key);
        }
        speechAudioCache.set(key, blob);
        speechAudioCacheBytes += blob.size;
        while (speechAudioCache.size > AI_TTS_CACHE_MAX_ENTRIES || speechAudioCacheBytes > AI_TTS_CACHE_MAX_BYTES) {
          var oldestKey = speechAudioCache.keys().next().value;
          var oldest = speechAudioCache.get(oldestKey);
          speechAudioCache.delete(oldestKey);
          speechAudioCacheBytes -= oldest.size;
        }
      }

      function forgetCachedSpeechAudio(key) {
        var blob = speechAudioCache.get(key);
        if (!blob) return;
        speechAudioCache.delete(key);
        speechAudioCacheBytes = Math.max(0, speechAudioCacheBytes - blob.size);
      }

      function playSpeechBlob(blob, state) {
        if (activeSpeech !== state) return;
        try {
          state.objectUrl = window.URL.createObjectURL(blob);
          var audio = new window.Audio(state.objectUrl);
          state.audio = audio;
          audio.onended = function () { finishSpeech(state); };
          audio.onerror = function () {
            if (activeSpeech !== state) return;
            if (state.cacheKey) forgetCachedSpeechAudio(state.cacheKey);
            finishSpeech(state);
            showToast('朗读播放失败，请重试');
          };
          setSpeechButtonState(state.button, 'playing');
          var playing = audio.play();
          if (playing && typeof playing.catch === 'function') {
            playing.catch(function (error) {
              if (activeSpeech !== state) return;
              finishSpeech(state);
              showToast(error && error.name === 'NotAllowedError' ? '浏览器阻止了自动播放，请再点一次朗读' : '朗读播放失败，请重试');
            });
          }
        } catch (error) {
          finishSpeech(state);
          showToast('朗读播放失败，请重试');
        }
      }

      function toggleReadAloud(message, element, button) {
        if (!speechSupported) return;
        if (activeSpeech && activeSpeech.button === button) {
          stopActiveSpeech();
          return;
        }
        stopActiveSpeech();
        var text = assistantSpeechText(element, message);
        if (!text) {
          showToast('没有可朗读的内容');
          return;
        }
        var state = {
          button: button,
          cacheKey: AI_TTS_VOICE + '\n' + text,
          controller: typeof window.AbortController === 'function' ? new window.AbortController() : null,
          audio: null,
          objectUrl: null
        };
        activeSpeech = state;
        setSpeechButtonState(button, 'loading');
        var cached = getCachedSpeechAudio(state.cacheKey);
        if (cached) {
          playSpeechBlob(cached, state);
          return;
        }
        synthesizeSpeechAudio(text, state.controller ? state.controller.signal : null).then(function (blob) {
          if (activeSpeech !== state) return;
          state.controller = null;
          rememberSpeechAudio(state.cacheKey, blob);
          playSpeechBlob(blob, state);
        }).catch(function (error) {
          if (activeSpeech !== state) return;
          activeSpeech = null;
          releaseSpeechResources(state, true);
          if (button.isConnected) setSpeechButtonState(button, 'idle');
          if (!error || error.name !== 'AbortError' && error.code !== 'ABORTED') showToast(speechErrorMessage(error));
        });
      }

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

      function recommendedQuestionOptions(question) {
        var labels = (question.options || []).map(function (option) { return option.label; });
        var candidates = question.multiSelect === true ? labels : labels.slice(0, 1);
        return candidates.filter(function (label) { return parseRecommendedLabel(label).recommended; });
      }

      function newQuestionDraft(question) {
        return { selected: recommendedQuestionOptions(question), custom: '', skipped: false };
      }

      function questionDraftAnswered(draft) {
        return !!draft && (draft.selected.length > 0 || draft.custom.trim() !== '');
      }

      function questionDraftComplete(draft) {
        return questionDraftAnswered(draft) || !!(draft && draft.skipped);
      }

      function submittedQuestionAnswer(question, draft) {
        if (draft.skipped) return { id: question.id, selected: [] };
        var custom = draft.custom.trim();
        var answer = {
          id: question.id,
          selected: custom === '' || question.multiSelect === true
            ? draft.selected.map(function (label) { return submittedQuestionOptionLabel(question, label); })
            : []
        };
        if (custom !== '') answer.custom = custom;
        return answer;
      }

      function questionAbortError(code, message) {
        return { name: 'UserQuestionError', code: code, message: message };
      }

      function finishQuestionCard(state, outcome) {
        if (!state || state.settled) return;
        state.settled = true;
        state.busy = true;
        if (state.signal && state.onAbort) state.signal.removeEventListener('abort', state.onAbort);
        if (activeQuestionState === state) activeQuestionState = null;
        questionCardHost.textContent = '';
        questionCardHost.hidden = true;
        composerHost.classList.remove('is-question-open');
        syncSendState();
        resizeInput();
        renderComposerStats();
        if (state.resolve) state.resolve(outcome);
      }

      function cancelQuestionCard(state) {
        if (!state || state.settled) return;
        finishQuestionCard(state, {
          ok: false,
          error: questionAbortError('ASK_CANCELLED', 'the user cancelled ask_user_question')
        });
      }

      function focusQuestionCard(state, optionIndex) {
        if (!state.root) return;
        var target = null;
        if (typeof optionIndex === 'number') target = state.root.querySelector('.question-option[data-question-option-index="' + optionIndex + '"]');
        if (!target) target = state.root.querySelector('.question-option') || state.root.querySelector('.question-custom');
        if (target) target.focus({ preventScroll: true });
      }

      function syncQuestionCardState(state, keepInput) {
        if (!state || !state.root) return;
        var question = state.questions[state.index];
        var draft = state.drafts[state.index];
        var optionButtons = state.root.querySelectorAll('.question-option');
        for (var i = 0; i < optionButtons.length; i++) {
          var option = (question.options || [])[i];
          var selected = !!option && draft.selected.indexOf(option.label) >= 0;
          var button = optionButtons[i];
          button.setAttribute('aria-checked', selected ? 'true' : 'false');
          button.classList.toggle('is-selected', selected);
          var mark = button.querySelector('.question-option-mark');
          if (mark && question.multiSelect === true) {
            mark.classList.toggle('is-checked', selected);
            mark.innerHTML = selected ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '';
          }
        }
        var customInput = state.root.querySelector('.question-custom');
        if (customInput && !keepInput && customInput.value !== draft.custom) customInput.value = draft.custom;
        var feedback = state.root.querySelector('.question-feedback');
        if (feedback) feedback.textContent = state.error || '';
        var previous = state.root.querySelector('.question-pager-prev');
        var next = state.root.querySelector('.question-pager-next');
        var skip = state.root.querySelector('.question-skip');
        var proceed = state.root.querySelector('.question-continue');
        var close = state.root.querySelector('.question-card-close');
        var busy = state.busy === true;
        if (previous) previous.disabled = busy || state.index === 0;
        if (next) next.disabled = busy || state.index === state.questions.length - 1;
        if (skip) skip.disabled = busy;
        if (close) close.disabled = busy;
        if (proceed) {
          proceed.disabled = busy || !questionDraftAnswered(draft);
          proceed.textContent = state.index === state.questions.length - 1 ? '提交' : '下一题';
        }
      }

      function renderQuestionCard(state, focusOptionIndex) {
        var question = state.questions[state.index];
        var draft = state.drafts[state.index];
        questionCardHost.textContent = '';
        var card = document.createElement('section');
        card.className = 'question-card';
        card.setAttribute('role', 'region');
        card.setAttribute('aria-labelledby', 'activeQuestionTitle');
        card.setAttribute('data-question-index', String(state.index));

        var header = document.createElement('header');
        header.className = 'question-card-header';
        var headingBlock = document.createElement('div');
        headingBlock.className = 'question-card-heading-block';
        if (typeof question.header === 'string' && question.header !== '') {
          var eyebrow = document.createElement('div');
          eyebrow.className = 'question-card-eyebrow';
          eyebrow.textContent = question.header;
          headingBlock.appendChild(eyebrow);
        }
        header.appendChild(headingBlock);
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'question-card-icon-btn question-card-close';
        close.setAttribute('aria-label', '放弃整组问题');
        close.title = '放弃整组问题';
        close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
        close.addEventListener('click', function () { cancelQuestionCard(state); });
        header.appendChild(close);
        card.appendChild(header);

        var body = document.createElement('div');
        body.className = 'question-card-body';
        var title = document.createElement('h2');
        title.id = 'activeQuestionTitle';
        title.className = 'question-card-title';
        title.textContent = question.question;
        body.appendChild(title);

        if (Array.isArray(question.options) && question.options.length) {
          var options = document.createElement('div');
          options.className = 'question-options';
          options.setAttribute('role', question.multiSelect === true ? 'group' : 'radiogroup');
          options.setAttribute('aria-label', question.question);
          question.options.forEach(function (option, optionIndex) {
            var display = parseRecommendedLabel(option.label);
            var selected = draft.selected.indexOf(option.label) >= 0;
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'question-option' + (selected ? ' is-selected' : '');
            button.setAttribute('role', question.multiSelect === true ? 'checkbox' : 'radio');
            button.setAttribute('aria-checked', selected ? 'true' : 'false');
            button.setAttribute('data-question-option-index', String(optionIndex));
            button.setAttribute('aria-label', display.label);
            var mark = document.createElement('span');
            mark.className = 'question-option-mark' + (question.multiSelect === true ? ' is-checkbox' : ' is-number') + (selected && question.multiSelect === true ? ' is-checked' : '');
            mark.setAttribute('aria-hidden', 'true');
            mark.innerHTML = question.multiSelect === true
              ? (selected ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' : '')
              : String(optionIndex + 1);
            button.appendChild(mark);
            var copy = document.createElement('span');
            copy.className = 'question-option-copy';
            var label = document.createElement('span');
            label.className = 'question-option-label';
            label.textContent = display.label;
            copy.appendChild(label);
            if (display.recommended) {
              var badge = document.createElement('span');
              badge.className = 'question-recommended';
              badge.textContent = '推荐';
              copy.appendChild(badge);
            }
            if (option.description) {
              var description = document.createElement('span');
              description.className = 'question-option-description';
              description.textContent = option.description;
              copy.appendChild(description);
              var descriptionId = 'activeQuestionOptionDescription-' + optionIndex;
              button.setAttribute('aria-describedby', descriptionId);
              description.id = descriptionId;
            }
            button.appendChild(copy);
            button.addEventListener('click', function () {
              if (state.settled) return;
              var current = state.drafts[state.index];
              if (question.multiSelect === true) {
                var at = current.selected.indexOf(option.label);
                current.selected = at >= 0
                  ? current.selected.filter(function (item) { return item !== option.label; })
                  : current.selected.concat([option.label]);
              } else {
                current.selected = [option.label];
                current.custom = '';
              }
              current.skipped = false;
              state.error = '';
              if (question.multiSelect !== true && state.index < state.questions.length - 1) state.index += 1;
              renderQuestionCard(state, question.multiSelect === true ? optionIndex : undefined);
            });
            button.addEventListener('keydown', function (event) {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              submitQuestionBatch(state);
            });
            options.appendChild(button);
          });
          body.appendChild(options);
        }

        var custom = document.createElement('textarea');
        custom.className = 'question-custom' + (question.options && question.options.length ? '' : ' is-only-answer');
        custom.rows = 2;
        custom.placeholder = '输入你的答案';
        custom.setAttribute('aria-label', '输入你的答案');
        custom.value = draft.custom;
        custom.addEventListener('input', function () {
          var current = state.drafts[state.index];
          current.custom = custom.value;
          if (question.multiSelect !== true) current.selected = [];
          current.skipped = false;
          state.error = '';
          syncQuestionCardState(state, true);
        });
        custom.addEventListener('keydown', function (event) {
          if (event.key !== 'Enter' || event.shiftKey || isImeComposing(event)) return;
          event.preventDefault();
          continueQuestionFlow(state);
        });
        body.appendChild(custom);
        card.appendChild(body);

        var footer = document.createElement('footer');
        footer.className = 'question-card-footer';
        var pager = document.createElement('div');
        pager.className = 'question-pager';
        var previous = document.createElement('button');
        previous.type = 'button';
        previous.className = 'question-card-icon-btn question-pager-prev';
        previous.setAttribute('aria-label', '上一题');
        previous.title = '上一题';
        previous.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
        previous.addEventListener('click', function () {
          if (state.index <= 0) return;
          state.index -= 1;
          state.error = '';
          renderQuestionCard(state);
        });
        pager.appendChild(previous);
        var progress = document.createElement('span');
        progress.className = 'question-progress';
        progress.textContent = (state.index + 1) + ' / ' + state.questions.length;
        pager.appendChild(progress);
        var next = document.createElement('button');
        next.type = 'button';
        next.className = 'question-card-icon-btn question-pager-next';
        next.setAttribute('aria-label', '下一题');
        next.title = '下一题';
        next.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
        next.addEventListener('click', function () {
          if (state.index >= state.questions.length - 1) return;
          state.index += 1;
          state.error = '';
          renderQuestionCard(state);
        });
        pager.appendChild(next);
        footer.appendChild(pager);
        var feedback = document.createElement('div');
        feedback.className = 'question-feedback';
        feedback.setAttribute('role', 'status');
        feedback.setAttribute('aria-live', 'polite');
        feedback.textContent = state.error || '';
        footer.appendChild(feedback);
        var actions = document.createElement('div');
        actions.className = 'question-footer-actions';
        var skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'question-btn question-skip';
        skip.textContent = '跳过';
        skip.addEventListener('click', function () { skipQuestion(state); });
        actions.appendChild(skip);
        var proceed = document.createElement('button');
        proceed.type = 'button';
        proceed.className = 'question-btn question-btn-primary question-continue';
        proceed.addEventListener('click', function () { continueQuestionFlow(state); });
        actions.appendChild(proceed);
        footer.appendChild(actions);
        card.appendChild(footer);
        questionCardHost.appendChild(card);
        state.root = card;
        syncQuestionCardState(state, false);
        focusQuestionCard(state, focusOptionIndex);
      }

      function continueQuestionFlow(state) {
        if (!state || state.settled) return;
        var draft = state.drafts[state.index];
        if (!questionDraftAnswered(draft)) {
          state.error = '请选择一个选项或填写自定义答案。';
          syncQuestionCardState(state, true);
          return;
        }
        if (state.index < state.questions.length - 1) {
          state.index += 1;
          state.error = '';
          renderQuestionCard(state);
          return;
        }
        submitQuestionBatch(state);
      }

      function submitQuestionBatch(state) {
        if (!state || state.settled) return;
        var missing = -1;
        for (var i = 0; i < state.questions.length; i++) {
          if (!questionDraftComplete(state.drafts[i])) { missing = i; break; }
        }
        if (missing >= 0) {
          state.index = missing;
          state.error = '请先完成这道问题。';
          renderQuestionCard(state);
          return;
        }
        var answers = state.questions.map(function (question, index) {
          return submittedQuestionAnswer(question, state.drafts[index]);
        });
        finishQuestionCard(state, { ok: true, answers: answers });
      }

      function skipQuestion(state) {
        if (!state || state.settled) return;
        var draft = state.drafts[state.index];
        draft.selected = [];
        draft.custom = '';
        draft.skipped = true;
        state.error = '';
        if (state.index < state.questions.length - 1) {
          state.index += 1;
          renderQuestionCard(state);
          return;
        }
        submitQuestionBatch(state);
      }

      function openQuestionCard(questions, signal) {
        return new Promise(function (resolve) {
          if (activeQuestionState) {
            finishQuestionCard(activeQuestionState, {
              ok: false,
              error: questionAbortError('ASK_CANCELLED', 'the user cancelled ask_user_question')
            });
          }
          closeModelPicker(false);
          closeUsagePopover(false);
          closeWorkspacePicker(false);
          var state = {
            questions: questions,
            index: 0,
            drafts: questions.map(newQuestionDraft),
            busy: false,
            error: '',
            settled: false,
            resolve: resolve,
            root: null,
            signal: signal || null,
            onAbort: null
          };
          activeQuestionState = state;
          if (state.signal) {
            state.onAbort = function () {
              finishQuestionCard(state, {
                ok: false,
                error: questionAbortError('ASK_ABORTED', 'ask_user_question was aborted before the user answered')
              });
            };
            if (state.signal.aborted) {
              activeQuestionState = null;
              resolve({ ok: false, error: questionAbortError('ASK_ABORTED', 'ask_user_question was aborted before the user answered') });
              return;
            }
            state.signal.addEventListener('abort', state.onAbort, { once: true });
          }
          composerHost.classList.add('is-question-open');
          questionCardHost.hidden = false;
          renderQuestionCard(state);
        });
      }

      function questionToolPresentation(call) {
        if (call.name !== 'ask_user_question') {
          return {
            title: call.name || '工具',
            summary: call.result ? (call.result.isError ? '失败' : '已完成') : '运行中',
            stateClass: call.result ? (call.result.isError ? 'is-error' : 'is-done') : 'is-running',
            body: call.result ? (call.result.text || '') : (call.arguments || '')
          };
        }
        var validation = validateAskUserQuestionArguments(call.arguments);
        var result = call.result || null;
        var summary = '等待回答';
        var stateClass = 'is-running';
        var body = validation.ok ? validation.questions.map(questionAnswerHeading).join('\n\n') : call.arguments;
        if (result) {
          if (result.isError) {
            var code = result.error && result.error.code;
            summary = code === 'ASK_CANCELLED' ? '已取消' : (code === 'ASK_ABORTED' ? '已中断' : '失败');
            stateClass = code === 'ASK_ABORTED' ? 'is-stopped' : (code === 'ASK_CANCELLED' ? 'is-done' : 'is-error');
            body = result.text || '';
          } else {
            var parsedAnswers = askAnswersFromResultText(result.text);
            if (validation.ok && parsedAnswers) {
              var answered = parsedAnswers.answers.filter(function (answer) {
                return answer.selected.length > 0 || (answer.custom !== undefined && answer.custom !== '');
              }).length;
              summary = answered + '/' + parsedAnswers.answers.length + ' 已回答';
              body = questionAnswerCopyText(validation.questions, parsedAnswers.answers);
            } else {
              summary = '已结束';
              body = result.text || '';
            }
            stateClass = 'is-done';
          }
        }
        return { title: '提问', summary: summary, stateClass: stateClass, body: body };
      }

      function appendQuestionToolRow(container, call) {
        var presentation = questionToolPresentation(call);
        var wrapper = appendProcessDisclosure(container, {
          icon: 'question',
          title: presentation.title || '提问',
          summary: presentation.summary,
          body: presentation.body
        });
        wrapper.classList.add('question-tool-row', presentation.stateClass);
        wrapper.setAttribute('data-tool', 'ask_user_question');
        wrapper.setAttribute('data-call-id', call.id || '');
        return wrapper;
      }

      function updateQuestionToolRow(wrapper, call) {
        if (!wrapper) return;
        var presentation = questionToolPresentation(call);
        wrapper.classList.remove('is-running', 'is-done', 'is-error', 'is-stopped');
        wrapper.classList.add(presentation.stateClass);
        var summary = wrapper.querySelector('.process-summary');
        if (summary) summary.textContent = presentation.summary;
        var options = wrapper._processOptions;
        if (options) {
          options.summary = presentation.summary;
          options.body = presentation.body;
        }
        var pre = wrapper.querySelector('.process-body pre');
        if (pre && !wrapper.querySelector('.process-body').hidden) pre.textContent = presentation.body;
      }

      function renderStoredToolCalls(element, message) {
        var detail = element.querySelector('.assistant-process-detail');
        if (!detail || !Array.isArray(message.toolCalls)) return;
        message.toolCalls.forEach(function (call) {
          appendQuestionToolRow(detail, call);
        });
      }

      function createQuestionAnswerBubble(message) {
        var outer = document.createElement('div');
        outer.className = 'question-answer-turn';
        var bubble = document.createElement('div');
        bubble.className = 'question-answer-bubble';
        bubble.setAttribute('role', 'group');
        bubble.setAttribute('aria-label', '问题与回答');
        var label = document.createElement('div');
        label.className = 'question-answer-label';
        label.textContent = '问题与回答';
        bubble.appendChild(label);
        (message.questions || []).forEach(function (question) {
          var item = document.createElement('div');
          item.className = 'question-answer-item';
          var heading = document.createElement('div');
          heading.className = 'question-answer-question';
          if (question.header && question.header !== question.question) {
            var tag = document.createElement('span');
            tag.className = 'question-answer-header';
            tag.textContent = question.header;
            heading.appendChild(tag);
            heading.appendChild(document.createTextNode(' '));
          }
          heading.appendChild(document.createTextNode(question.question));
          item.appendChild(heading);
          var values = questionAnswerValues(message.answers || [], question.id);
          var answer = document.createElement('div');
          answer.className = 'question-answer-answer' + (values.length ? '' : ' is-skipped');
          answer.textContent = values.length ? '回答：' + values.join(', ') : '已跳过';
          item.appendChild(answer);
          bubble.appendChild(item);
        });
        outer.appendChild(bubble);
        var actions = document.createElement('div');
        actions.className = 'message-actions question-answer-actions';
        actions.setAttribute('role', 'group');
        actions.setAttribute('aria-label', '回答操作');
        appendMessageTime(actions, message.time);
        appendCopyAction(actions, questionAnswerCopyText(message.questions || [], message.answers || []));
        outer.appendChild(actions);
        return outer;
      }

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

      /* The following effort-slider helpers are adapted from dsh-codex-effort-slider
         2.0.7 (MIT, Copyright (c) 2026 dsh-codex-effort-slider contributors). */
      var CODEX_COLOR_BLUE = [77, 147, 248];
      var CODEX_COLOR_VIOLET = [147, 51, 234];
      var CODEX_COLOR_DEEP = [76, 29, 149];
      var CODEX_COLOR_TEXT_VIOLET = [139, 92, 246];
      var CODEX_ENERGY_START = 1 / 3;
      var CODEX_ENERGY_END = 2 / 3;
      var CODEX_GOLDEN_RATIO = 0.6180339887498949;
      var CODEX_MIN_HEIGHT_SLOTS = 3;
      var CODEX_KNOB_RADIUS = 14;

      function codexClamp01(value) {
        return value < 0 ? 0 : (value > 1 ? 1 : value);
      }

      function codexMixColor(from, to, amount) {
        var t = codexClamp01(amount);
        return [
          Math.round(from[0] + (to[0] - from[0]) * t),
          Math.round(from[1] + (to[1] - from[1]) * t),
          Math.round(from[2] + (to[2] - from[2]) * t)
        ];
      }

      function codexRgb(color) { return 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')'; }

      function codexEnergyFor(pct) {
        return codexClamp01((codexClamp01(pct) - CODEX_ENERGY_START) / (1 - CODEX_ENERGY_START));
      }

      function codexFillChannelsFor(pct) {
        var t = codexClamp01(pct);
        if (t <= CODEX_ENERGY_START) return CODEX_COLOR_BLUE;
        if (t <= CODEX_ENERGY_END) return codexMixColor(CODEX_COLOR_BLUE, CODEX_COLOR_VIOLET, (t - CODEX_ENERGY_START) / (CODEX_ENERGY_END - CODEX_ENERGY_START));
        return codexMixColor(CODEX_COLOR_VIOLET, CODEX_COLOR_DEEP, (t - CODEX_ENERGY_END) / (1 - CODEX_ENERGY_END));
      }

      function codexFillBackgroundFor(pct) {
        return 'linear-gradient(90deg, ' + codexRgb(CODEX_COLOR_BLUE) + ', ' + codexRgb(codexFillChannelsFor(pct)) + ')';
      }

      function codexValueColorFor(pct) {
        return codexRgb(codexMixColor(CODEX_COLOR_BLUE, CODEX_COLOR_TEXT_VIOLET, codexEnergyFor(pct)));
      }

      function codexSpeedFor(pct) {
        return Math.min(2, Math.max(0.55, 3 * codexClamp01(pct) - 1));
      }

      function codexStarLayerOpacityFor(pct) {
        return 0.6 + 0.4 * codexEnergyFor(pct);
      }

      function codexPctFromIndex(index, count) {
        if (count <= 0) return 0;
        if (count === 1) return 1;
        return Math.max(0, Math.min(count - 1, index)) / (count - 1);
      }

      function codexKnobOffsetOf(pct) {
        var t = Math.round(codexClamp01(pct) * 10000) / 10000;
        return 'calc(' + CODEX_KNOB_RADIUS + 'px + ' + t + ' * (100% - ' + (CODEX_KNOB_RADIUS * 2) + 'px))';
      }

      function codexStarHash01(index, salt) {
        var value = (index + 1) * salt * 2654435761 % 4294967296;
        return ((value >>> 8) % 1000) / 1000;
      }

      function codexStarBrightnessFor(index) {
        return 0.5 + 0.5 * codexStarHash01(index, 61);
      }

      function codexStarDurationFor(index) {
        return 2 * (1 - 0.08 + 2 * 0.08 * codexStarHash01(index, 29));
      }

      var CODEX_PARTICLES = (function () {
        var count = 22;
        var out = [];
        var i;
        for (i = 0; i < count; i += 1) out.push({ y: 0, phase: (i + 1) * CODEX_GOLDEN_RATIO % 1 });
        var byPhase = [];
        for (i = 0; i < count; i += 1) byPhase.push(i);
        byPhase.sort(function (a, b) { return out[a].phase - out[b].phase; });
        var slots = null;
        for (var salt = 71; salt < 4000 && slots === null; salt += 1) {
          var candidate = [];
          for (i = 0; i < count; i += 1) candidate.push(i);
          candidate.sort(function (a, b) {
            var ha = codexStarHash01(a, salt);
            var hb = codexStarHash01(b, salt);
            return ha === hb ? a - b : ha - hb;
          });
          var valid = true;
          for (var k = 1; k < count && valid; k += 1) {
            if (Math.abs(candidate[k] - candidate[k - 1]) < CODEX_MIN_HEIGHT_SLOTS) valid = false;
          }
          if (valid) slots = candidate;
        }
        if (slots === null) {
          slots = [];
          for (i = 0; i < count; i += 1) slots.push(i * 5 % count);
        }
        for (var rank = 0; rank < count; rank += 1) out[byPhase[rank]].y = 8 + (slots[rank] / (count - 1)) * 84;
        return out;
      })();

      function codexStarDelayFor(index, duration) {
        var particle = CODEX_PARTICLES[index];
        var phase = particle ? particle.phase : 0;
        var jitter = codexStarHash01(index, 53) * 0.03;
        return -((phase + jitter) % 1) * duration;
      }

      function codexEffortIndex(id) {
        for (var i = 0; i < AI_REASONING_EFFORTS.length; i++) {
          if (AI_REASONING_EFFORTS[i].id === id) return i;
        }
        return 0;
      }

      function paintCodexEffort(root, pct, index) {
        var count = AI_REASONING_EFFORTS.length;
        index = Math.max(0, Math.min(count - 1, index));
        pct = codexClamp01(pct);
        var energy = codexEnergyFor(pct);
        var level = AI_REASONING_EFFORTS[index];
        root.style.setProperty('--ces-fill-edge', codexKnobOffsetOf(pct));
        root.style.setProperty('--ces-energy', String(energy));
        root.style.setProperty('--ces-live-knob', codexKnobOffsetOf(pct));
        root.setAttribute('data-energy', energy > 0 ? '1' : '0');
        var knob = root.querySelector('.ces-knob-motion');
        if (knob) knob.style.transform = 'translateX(' + (pct * 100) + '%)';
        var fill = root.querySelector('.ces-fill');
        if (fill) fill.style.backgroundImage = codexFillBackgroundFor(pct);
        var stars = root.querySelector('.ces-stars');
        if (stars) stars.style.opacity = codexStarLayerOpacityFor(pct).toFixed(3);
        var progress = codexPctFromIndex(1, count) < 1
          ? codexClamp01((pct - codexPctFromIndex(1, count)) / (1 - codexPctFromIndex(1, count))) : pct;
        var glow = 0.45 + 0.55 * progress;
        var rate = codexSpeedFor(pct);
        var starNodes = root.querySelectorAll('.ces-star');
        for (var i = 0; i < starNodes.length; i++) {
          var star = starNodes[i];
          var dot = star.querySelector('.ces-star__dot');
          var visibility = codexClamp01((progress - i / starNodes.length) / 0.22);
          var brightness = codexStarBrightnessFor(i) * glow;
          if (dot) {
            dot.style.setProperty('--ces-b', brightness.toFixed(3));
            dot.style.opacity = (visibility * (0.7 + 0.3 * brightness)).toFixed(3);
          }
          if (typeof star.getAnimations === 'function') {
            var animations = star.getAnimations();
            for (var j = 0; j < animations.length; j++) {
              if (animations[j].playbackRate !== rate) animations[j].playbackRate = rate;
            }
          }
        }
        var ticks = root.querySelectorAll('.ces-tick');
        for (var t = 0; t < ticks.length; t++) ticks[t].setAttribute('data-on', t <= index ? '1' : '0');
        var track = root.querySelector('.ces-track');
        if (track) {
          track.setAttribute('aria-valuenow', String(index));
          track.setAttribute('aria-valuetext', level.name);
        }
        var panel = root.closest ? root.closest('.model-picker-popover') : null;
        if (panel) {
          panel.setAttribute('data-effort', level.id);
          var value = panel.querySelector('.effort-current-value');
          if (value) {
            value.textContent = level.name;
            value.style.color = level.id === 'off' ? '' : codexValueColorFor(pct);
          }
          var trigger = document.getElementById('modelPickerBtn');
          if (trigger) {
            var reasoningLevel = trigger.querySelector('.reasoning-level');
            if (reasoningLevel) {
              reasoningLevel.textContent = level.name;
              reasoningLevel.style.color = level.id === 'off' ? '' : codexValueColorFor(pct);
            }
            var previewLabel = '选择模型和思考强度：' + ((trigger.querySelector('.model-name') || {}).textContent || '') + '，' + level.name;
            trigger.setAttribute('aria-label', previewLabel);
            trigger.title = previewLabel;
          }
        }
      }

      function createCodexEffortSlider(preview) {
        var count = AI_REASONING_EFFORTS.length;
        var root = document.createElement('div');
        root.className = 'ces-slider-root';
        root.setAttribute('data-ces-part', 'root');
        root.setAttribute('data-motion', 'full');
        root.setAttribute('data-shape', 'dot');
        root.setAttribute('data-twinkle', '0');
        var track = document.createElement('div');
        track.className = 'ces-track';
        track.id = 'reasoningEffortSlider';
        track.setAttribute('data-ces-part', 'track');
        track.setAttribute('role', 'slider');
        track.setAttribute('tabindex', '0');
        track.setAttribute('aria-label', '思考强度');
        track.setAttribute('aria-orientation', 'horizontal');
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', String(count - 1));
        var visuals = document.createElement('div');
        visuals.className = 'ces-visuals';
        visuals.setAttribute('data-ces-part', 'visuals');
        var fill = document.createElement('div');
        fill.className = 'ces-fill';
        fill.setAttribute('data-ces-part', 'fill');
        var energy = document.createElement('div');
        energy.className = 'ces-energy';
        energy.setAttribute('data-ces-part', 'energy');
        var sweep = document.createElement('div');
        sweep.className = 'ces-energy__sweep';
        sweep.setAttribute('data-ces-part', 'sweep');
        energy.appendChild(sweep);
        var stars = document.createElement('div');
        stars.className = 'ces-stars';
        stars.setAttribute('data-ces-part', 'stars');
        var effects = document.createElement('span');
        effects.className = 'ces-effects';
        effects.setAttribute('data-ces-part', 'effects');
        effects.setAttribute('aria-hidden', 'true');
        stars.appendChild(effects);
        for (var i = 0; i < CODEX_PARTICLES.length; i++) {
          var star = document.createElement('span');
          star.className = i % 3 === 0 ? 'ces-star ces-glint' : 'ces-star';
          star.setAttribute('data-ces-part', 'star');
          var duration = codexStarDurationFor(i);
          star.style.top = CODEX_PARTICLES[i].y + '%';
          star.style.animationDuration = duration.toFixed(3) + 's';
          star.style.animationDelay = codexStarDelayFor(i, duration).toFixed(3) + 's';
          var dot = document.createElement('span');
          dot.className = 'ces-star__dot';
          dot.setAttribute('data-ces-part', 'particle');
          star.appendChild(dot);
          stars.appendChild(star);
        }
        visuals.appendChild(fill);
        visuals.appendChild(energy);
        visuals.appendChild(stars);
        track.appendChild(visuals);
        for (var t = 0; t < count; t++) {
          var tick = document.createElement('span');
          tick.className = 'ces-tick';
          tick.setAttribute('data-ces-part', 'tick');
          tick.setAttribute('data-tick-index', String(t));
          tick.style.left = codexKnobOffsetOf(codexPctFromIndex(t, count));
          track.appendChild(tick);
        }
        var burstPlane = document.createElement('span');
        burstPlane.className = 'ces-burst-plane';
        burstPlane.setAttribute('data-ces-part', 'burst-plane');
        burstPlane.setAttribute('aria-hidden', 'true');
        track.appendChild(burstPlane);
        var knobMotion = document.createElement('div');
        knobMotion.className = 'ces-knob-motion';
        knobMotion.setAttribute('data-ces-part', 'knob-motion');
        var knob = document.createElement('div');
        knob.className = 'ces-knob';
        knob.setAttribute('data-ces-part', 'knob');
        knobMotion.appendChild(knob);
        track.appendChild(knobMotion);
        root.appendChild(track);

        var drag = null;
        function trackPctAt(clientX) {
          var rect = track.getBoundingClientRect();
          var usable = rect.width - CODEX_KNOB_RADIUS * 2;
          return usable > 0 ? codexClamp01((clientX - rect.left - CODEX_KNOB_RADIUS) / usable) : null;
        }
        function previewAt(clientX) {
          var pct = trackPctAt(clientX);
          if (pct === null) return;
          drag.pct = pct;
          drag.index = Math.max(0, Math.min(count - 1, Math.round(pct * (count - 1))));
          paintCodexEffort(root, pct, drag.index);
        }
        function finishDrag(event, cancel) {
          if (!drag) return;
          if (event && event.pointerId !== undefined && drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
          var chosenIndex = drag.index;
          drag = null;
          try { if (track.hasPointerCapture && track.hasPointerCapture(event && event.pointerId)) track.releasePointerCapture(event.pointerId); } catch (error) {}
          if (cancel) {
            updateModelPickerTrigger();
            updateModelPickerPanel();
            return;
          }
          applyReasoningEffort(AI_REASONING_EFFORTS[chosenIndex].id);
        }
        track.addEventListener('pointerdown', function (event) {
          if (chat.busy || (event.button !== undefined && event.button !== 0)) return;
          event.preventDefault();
          drag = { pointerId: event.pointerId, pct: 0, index: codexEffortIndex(aiPreferences.reasoningEffort) };
          if (event.clientX !== undefined) previewAt(event.clientX);
          track.focus({ preventScroll: true });
          try { if (track.setPointerCapture && event.pointerId !== undefined) track.setPointerCapture(event.pointerId); } catch (error) {}
        });
        track.addEventListener('pointermove', function (event) {
          if (!drag) return;
          if (event.pointerId !== undefined && drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
          previewAt(event.clientX);
        });
        track.addEventListener('pointerup', function (event) { finishDrag(event, false); });
        track.addEventListener('pointercancel', function (event) { finishDrag(event, true); });
        track.addEventListener('lostpointercapture', function (event) { if (drag) finishDrag(event, false); });
        track.addEventListener('keydown', function (event) {
          if (chat.busy) return;
          var index = codexEffortIndex(aiPreferences.reasoningEffort);
          var next = null;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, index - 1);
          else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(count - 1, index + 1);
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = count - 1;
          if (next === null) return;
          event.preventDefault();
          event.stopPropagation();
          applyReasoningEffort(AI_REASONING_EFFORTS[next].id);
        });
        track.addEventListener('click', function (event) { event.stopPropagation(); });
        root._codexSlider = { track: track };
        return root;
      }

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

      function syncTrajectoryConversation(conversation) {
        if (!conversation || trajectoryConversationId === conversation.id) return;
        trajectoryConversationId = conversation.id;
        trajectoryRenderCount = 0;
        trajectorySearch = '';
        trajectoryCollapsedTurns = Object.create(null);
        trajectorySelectedRowId = null;
        trajectoryInspectorTab = 'overview';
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
      function formatTrajectoryClock(timestamp) {
        var date = new Date(timestamp);
        if (isNaN(date.getTime())) return '—';
        return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') + ':'
          + String(date.getSeconds()).padStart(2, '0');
      }

      function trajectoryPreview(text) {
        var preview = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!preview) return '（无内容）';
        return preview.length > 160 ? preview.slice(0, 160) + '…' : preview;
      }

      function trajectoryUsageMeta(usage) {
        if (!isHistoryObject(usage)) return '';
        var parts = [];
        if (typeof usage.inputTokens === 'number') parts.push('未缓存输入 ' + formatExactTokens(usage.inputTokens) + ' tok');
        if (typeof usage.cacheReadTokens === 'number') parts.push('缓存读取 ' + formatExactTokens(usage.cacheReadTokens) + ' tok');
        if (typeof usage.cacheWriteTokens === 'number') parts.push('缓存写入 ' + formatExactTokens(usage.cacheWriteTokens) + ' tok');
        if (typeof usage.outputTokens === 'number') parts.push('输出 ' + formatExactTokens(usage.outputTokens) + ' tok');
        if (typeof usage.reasoningTokens === 'number') parts.push('其中推理 ' + formatExactTokens(usage.reasoningTokens) + ' tok');
        return parts.join(' · ');
      }

      function buildTrajectoryTurns(conversation) {
        var turns = [];
        var byTurn = Object.create(null);
        var active = null;
        var promptSeen = false;
        var pendingTools = Object.create(null);
        var requestModel = DEFAULT_AI_MODEL;
        var requestEffort = DEFAULT_AI_REASONING_EFFORT;

        function addRow(turn, row, event) {
          row.id = turn.turn + '-' + turn.rows.length;
          row.turnNumber = turn.turn;
          if (row.stepNumber === undefined) row.stepNumber = null;
          if (event) {
            row.eventType = event.type;
            row.eventSeq = event.seq;
            row.eventTime = event.time;
            row.eventData = event.data || {};
          }
          turn.rows.push(row);
          return row;
        }
        function statusLabel(status) {
          if (status === 'completed') return '已完成';
          if (status === 'max-tokens') return '已达到长度上限';
          if (status === 'error') return '失败';
          if (status === 'aborted' || status === 'interrupted') return '已停止';
          return '进行中';
        }

        (conversation.events || []).forEach(function (event) {
          var data = event.data || {};
          if (event.type === 'turn/start') {
            var existingTurn = byTurn[data.turn];
            if (existingTurn && existingTurn.syntheticTurn) {
              active = existingTurn;
              active.syntheticTurn = false;
              active.startTime = event.time;
              active.endTime = null;
              active.timed = data.timed === true;
              active.durationMs = null;
              active.status = 'pending';
              active.model = requestModel;
              active.reasoningEffort = requestEffort;
              active.reasoningMs = 0;
              active.errorMessage = '';
            } else {
              active = {
                turn: data.turn, startTime: event.time, endTime: null, timed: data.timed === true,
                durationMs: null, status: 'pending', model: requestModel, reasoningEffort: requestEffort,
                reasoningMs: 0, rows: [], errorMessage: ''
              };
              turns.push(active);
              byTurn[data.turn] = active;
            }
            return;
          }
          if (event.type === 'model/selection') {
            // Selection is durable state, not a process record. The transcript
            // shows only the DSH context notice that a later request actually sent.
            requestModel = data.model;
            if (getAiEffort(data.reasoningEffort)) requestEffort = data.reasoningEffort;
            return;
          }
          if (!active) return;
          if (typeof data.turn === 'number' && byTurn[data.turn]) active = byTurn[data.turn];
          var turn = active;
          if (event.type === 'request/header') {
            var headerConfig = historyRequestConfig(data);
            if (headerConfig) {
              requestModel = headerConfig.model;
              requestEffort = headerConfig.reasoningEffort;
              turn.model = requestModel;
              turn.reasoningEffort = requestEffort;
            }
          } else if (event.type === 'request/context') {
            if (getAiModel(data.model)) requestModel = data.model;
          } else if (event.type === 'system/message') {
            addRow(turn, {
              kind: 'system', tag: '系统', title: promptSeen ? '系统提示词更新' : '系统提示词',
              preview: trajectoryPreview(historySystemText(data)), detail: historySystemText(data), time: event.time, metric: ''
            }, event);
            promptSeen = true;
          } else if (event.type === 'user/message') {
            var userText = historyUserText(data);
            var messageSourceKind = data.source && typeof data.source.kind === 'string' ? data.source.kind : '';
            if (messageSourceKind && messageSourceKind !== 'user') {
              var contextSummary = data.source.form === 'notice' && typeof data.source.summary === 'string'
                ? data.source.summary : '';
              addRow(turn, {
                kind: 'context', tag: '上下文', title: '上下文注入',
                preview: trajectoryPreview(messageSourceKind + (contextSummary ? ' · ' + contextSummary : (userText ? ' · ' + userText : ''))),
                detail: userText, time: data.timeKnown === false ? null : event.time, metric: ''
              }, event);
            } else {
              addRow(turn, {
                kind: 'user', tag: '用户', title: '用户消息', preview: trajectoryPreview(userText),
                detail: userText, time: data.timeKnown === false ? null : event.time, metric: ''
              }, event);
            }
          } else if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            var isFinal = event.type === 'assistant/message';
            var usage = isFinal ? data.usage : null;
            var assistantParts = historyAssistantParts(data);
            var assistantTiming = historyTiming(data);
            var reasoningMs = typeof assistantTiming.reasoningMs === 'number' ? assistantTiming.reasoningMs : null;
            var decodeMs = typeof assistantTiming.decodeMs === 'number' ? assistantTiming.decodeMs : null;
            if (reasoningMs !== null && reasoningMs > turn.reasoningMs) turn.reasoningMs = reasoningMs;
            var assistantMetric = [];
            if (assistantParts.reasoning) {
              if (usage && typeof usage.reasoningTokens === 'number' && usage.reasoningTokens > 0) assistantMetric.push('思考 ' + formatCompactTokens(usage.reasoningTokens) + ' tok');
              else if (reasoningMs !== null) assistantMetric.push('思考 ' + formatCompactDuration(reasoningMs));
            }
            if (assistantParts.content.trim()) {
              if (usage && typeof usage.outputTokens === 'number') {
                assistantMetric.push(formatCompactTokens(Math.max(0, usage.outputTokens - (usage.reasoningTokens || 0))) + ' tok');
              } else if (decodeMs !== null && decodeMs > 0) {
                assistantMetric.push(formatCompactDuration(decodeMs));
              }
            }
            if (data.interrupted === true) assistantMetric.push('已停止');
            var assistantDuration = decodeMs !== null && decodeMs > 0 ? decodeMs : reasoningMs;
            addRow(turn, {
              kind: 'assistant', tag: '助手', title: isFinal ? '助手回答' : '助手回答（失败尝试）',
              preview: trajectoryPreview(assistantParts.content.trim() ? assistantParts.content : assistantParts.reasoning),
              detail: assistantParts.content, reasoning: assistantParts.reasoning, output: assistantParts.content,
              detailMeta: usage ? trajectoryUsageMeta(usage) : '',
              time: event.time, metric: assistantMetric.join(' · '), usage: usage || null,
              reasoningMs: reasoningMs, decodeMs: decodeMs, durationMs: assistantDuration,
              stepNumber: data.step, countsAsStep: true, attempt: !isFinal,
              interrupted: data.interrupted === true
            }, event);
          } else if (event.type === 'tool/call' || event.type === 'tool/result') {
            var toolIsCall = event.type === 'tool/call';
            var toolResultMessage = !toolIsCall && isHistoryObject(data.message) ? data.message : null;
            var toolName = String(data.name || data.toolName || data.tool || 'tool');
            var toolCallId = String(toolIsCall
              ? (data.callId || data.toolCallId || data.id || ('event-' + event.seq))
              : (toolResultMessage ? toolResultMessage.toolCallId : (data.callId || data.toolCallId || data.id || ('event-' + event.seq))));
            var toolKey = turn.turn + ':' + toolCallId;
            var toolInput = data.arguments !== undefined ? data.arguments
              : (data.args !== undefined ? data.args : (data.input !== undefined ? data.input : ''));
            var toolInputText = typeof toolInput === 'string' ? toolInput : JSON.stringify(toolInput == null ? {} : toolInput, null, 2);
            if (toolIsCall) {
              pendingTools[toolKey] = addRow(turn, {
                kind: 'tool', tag: '工具', title: '工具调用 · ' + toolName,
                preview: trajectoryPreview(toolInputText || toolName), detail: toolInputText,
                time: event.time, metric: '进行中', toolName: toolName, toolCallId: toolCallId,
                toolStatus: 'pending', durationMs: null
              }, event);
            } else {
              var toolRow = pendingTools[toolKey];
              if (toolRow) toolName = toolRow.toolName;
              var toolOutput = toolResultMessage ? historyBlockText(toolResultMessage.content, 'text')
                : (data.content !== undefined ? data.content
                  : (data.output !== undefined ? data.output : (data.result !== undefined ? data.result : '')));
              var toolOutputText = typeof toolOutput === 'string' ? toolOutput : JSON.stringify(toolOutput == null ? '' : toolOutput, null, 2);
              var toolEndTime = typeof data.time === 'number' ? data.time : event.time;
              if (!toolRow) {
                toolRow = addRow(turn, {
                  kind: 'tool', tag: '工具', title: '工具结果 · ' + toolName,
                  preview: '', detail: '', time: event.time, metric: '', toolName: toolName, toolCallId: toolCallId
                }, event);
              }
              toolRow.resultText = toolOutputText;
              var toolIsError = toolResultMessage ? toolResultMessage.isError === true : !!(data.error || data.isError);
              toolRow.toolStatus = toolIsError ? 'error' : 'done';
              toolRow.status = toolRow.toolStatus;
              toolRow.resultEventTime = toolEndTime;
              toolRow.resultEventSeq = event.seq;
              toolRow.resultEventData = data;
              toolRow.preview = trajectoryPreview(toolOutputText || (data.error && data.error.code) || toolRow.title);
              toolRow.detail = (toolRow.detail ? toolRow.detail + '\n\n' : '') + (toolRow.resultText || (data.error && data.error.code) || '');
              var toolDuration = typeof data.durationMs === 'number' ? data.durationMs
                : (typeof event.time === 'number' && typeof toolRow.eventTime === 'number' ? Math.max(0, event.time - toolRow.eventTime) : null);
              if (toolDuration !== null) toolRow.durationMs = toolDuration;
              toolRow.metric = toolRow.toolStatus === 'error' ? '失败' : (toolDuration !== null ? formatCompactDuration(toolDuration) : '完成');
            }
          } else if (event.type === 'turn/end') {
            turn.endTime = event.time;
            if (turn.timed) turn.durationMs = Math.max(0, event.time - turn.startTime);
            turn.status = data.reason.kind === 'error' ? 'error'
              : (data.reason.kind === 'max-tokens' ? 'max-tokens'
                : (data.reason.kind === 'aborted' ? 'aborted'
                  : (data.reason.kind === 'interrupted' ? 'interrupted' : 'completed')));
            if (data.reason.kind === 'error') {
              turn.errorMessage = data.reason.error.message;
              addRow(turn, {
                kind: 'error', tag: '错误', title: '本轮错误', preview: trajectoryPreview(data.reason.error.message),
                detail: data.reason.error.message + (data.reason.error.code ? '\n' + data.reason.error.code : ''),
                time: event.time, metric: '', errorCode: data.reason.error.code || ''
              }, event);
            }
            active = null;
          }
        });
        turns.forEach(function (turn) {
          if (!getAiModel(turn.model)) turn.model = DEFAULT_AI_MODEL;
          if (!getAiEffort(turn.reasoningEffort)) turn.reasoningEffort = DEFAULT_AI_REASONING_EFFORT;
          turn.stepCount = turn.rows.filter(function (row) { return row.countsAsStep === true; }).length;
        });
        turns.statusLabel = statusLabel;
        return turns;
      }

      function trajectoryRowMatches(row, query) {
        if (!query) return true;
        return [row.tag, row.title, row.preview, row.detail, row.reasoning || '', row.metric, row.detailMeta || ''].join(' ').toLowerCase().indexOf(query) >= 0;
      }

      function updateTrajectoryCollapseButton() {
        if (!trajectoryView) return;
        var button = trajectoryView.querySelector('#trajectoryToggleAllTurns');
        if (!button) return;
        var labels = Array.prototype.slice.call(trajectoryView.querySelectorAll('.trajectory-turn-label'));
        var allCollapsed = labels.length > 0 && labels.every(function (label) { return label.getAttribute('aria-expanded') === 'false'; });
        button.setAttribute('aria-label', allCollapsed ? '展开所有轮次' : '收起所有轮次');
        button.setAttribute('title', allCollapsed ? '展开所有轮次' : '收起所有轮次');
        button.setAttribute('aria-pressed', allCollapsed ? 'true' : 'false');
        var glyph = button.querySelector('.trajectory-collapse-glyph');
        if (glyph) glyph.textContent = allCollapsed ? '⊞' : '⊟';
      }

      function setTrajectoryTurnCollapsed(turnNumber, collapsed) {
        trajectoryCollapsedTurns[turnNumber] = !!collapsed;
      }

      var TRAJECTORY_INSPECTOR_TABS = [
        { id: 'overview', name: '概览' }, { id: 'content', name: '内容' },
        { id: 'usage', name: '用量' }, { id: 'raw', name: '原始' }, { id: 'json', name: 'JSON' }
      ];

      function formatTrajectoryDateTime(timestamp) {
        var date = new Date(timestamp);
        if (isNaN(date.getTime())) return '—';
        return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
          + ' ' + formatTrajectoryClock(timestamp);
      }

      function formatTrajectoryDuration(ms) {
        if (typeof ms !== 'number' || !isFinite(ms) || ms < 0) return '—';
        if (ms < 1000) return Math.max(1, Math.round(ms)) + ' ms';
        return formatCompactDuration(ms);
      }

      function findTrajectoryRowButton(rowId) {
        if (!trajectoryView) return null;
        var buttons = trajectoryView.querySelectorAll('.trajectory-row');
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].getAttribute('data-trajectory-row-id') === rowId) return buttons[i];
        }
        return null;
      }

      function toggleTrajectoryRow(rowId) {
        var conversation = getActiveConversation();
        if (!conversation || !rowId) return;
        trajectorySelectedRowId = trajectorySelectedRowId === rowId ? null : rowId;
        trajectoryInspectorTab = 'overview';
        renderTrajectoryView(conversation);
      }

      function setTrajectoryInspectorTab(tab) {
        var valid = false;
        TRAJECTORY_INSPECTOR_TABS.forEach(function (item) { if (item.id === tab) valid = true; });
        if (!valid) return;
        var conversation = getActiveConversation();
        if (!conversation) return;
        trajectoryInspectorTab = tab;
        renderTrajectoryView(conversation);
      }

      function closeTrajectoryInspector(restoreFocus) {
        var previousId = trajectorySelectedRowId;
        if (!previousId) return;
        var conversation = getActiveConversation();
        trajectorySelectedRowId = null;
        trajectoryInspectorTab = 'overview';
        if (!conversation) return;
        renderTrajectoryView(conversation);
        if (restoreFocus !== false) {
          var target = findTrajectoryRowButton(previousId);
          if (target) target.focus({ preventScroll: true });
        }
      }

      document.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape' || !trajectorySelectedRowId || !trajectoryView || trajectoryView.hidden || activeSessionView !== 'trajectory') return;
        event.preventDefault();
        closeTrajectoryInspector(true);
      });

      function appendTrajectoryHighlighted(parent, text, query) {
        var raw = String(text == null ? '' : text);
        parent.textContent = '';
        if (!query) { parent.textContent = raw; return; }
        var lower = raw.toLowerCase();
        var start = 0;
        var found = false;
        while (start < raw.length) {
          var hit = lower.indexOf(query, start);
          if (hit < 0) break;
          found = true;
          if (hit > start) parent.appendChild(document.createTextNode(raw.slice(start, hit)));
          var mark = document.createElement('mark');
          mark.className = 'trajectory-hit';
          mark.textContent = raw.slice(hit, hit + query.length);
          parent.appendChild(mark);
          start = hit + query.length;
        }
        if (!found) { parent.textContent = raw; return; }
        if (start < raw.length) parent.appendChild(document.createTextNode(raw.slice(start)));
      }

      function trajectoryRawRecord(row) {
        var first = { type: row.eventType, seq: row.eventSeq, time: row.eventTime, data: row.eventData || {} };
        if (row.kind === 'tool' && row.eventType === 'tool/call' && row.resultEventSeq !== undefined) {
          return [first, { type: 'tool/result', seq: row.resultEventSeq, time: row.resultEventTime, data: row.resultEventData || {} }];
        }
        return first;
      }

      // JSON 页故意不把 JSON.stringify(raw, null, 2) 塞进 <pre>：日志的对象层级多，
      // 得能按分支收起来看。根层默认展开，子对象/数组折叠到首次展开时才创建节点；
      // 大分支按批追加，点箭头不重画检查器，已展开的分支和焦点不会被冲掉。
      function appendTrajectoryJsonTree(container, rootValue) {
        var tree = document.createElement('div');
        tree.className = 'trajectory-json-tree';
        tree.setAttribute('role', 'group');
        tree.setAttribute('aria-label', '可折叠的 JSON 树');
        // 所有键、值都用 textContent 写进独立的 span，不拼 HTML：事件里的字符串可能带 < 或 &，
        // 回放旧日志时也不能让它变成页面结构。
        function valueKind(value) {
          if (Array.isArray(value)) return 'array';
          return value !== null && typeof value === 'object' ? 'object' : '';
        }
        function appendKey(row, key) {
          if (key === null) return;
          var keyNode = document.createElement('span');
          keyNode.className = 'trajectory-json-key';
          keyNode.textContent = typeof key === 'number' ? String(key) : JSON.stringify(String(key));
          var colon = document.createElement('span');
          colon.className = 'trajectory-json-colon';
          colon.textContent = ': ';
          row.appendChild(keyNode);
          row.appendChild(colon);
        }
        function appendComma(row, last) {
          if (last) return;
          var comma = document.createElement('span');
          comma.className = 'trajectory-json-comma';
          comma.textContent = ',';
          row.appendChild(comma);
        }
        function appendScalar(row, value) {
          var valueNode = document.createElement('span');
          valueNode.className = 'trajectory-json-value';
          if (value === null) {
            valueNode.classList.add('is-null');
            valueNode.textContent = 'null';
          } else if (typeof value === 'string') {
            valueNode.classList.add('is-string');
            valueNode.textContent = JSON.stringify(value);
          } else if (typeof value === 'number') {
            valueNode.classList.add('is-number');
            valueNode.textContent = Number.isFinite(value) ? String(value) : 'null';
          } else if (typeof value === 'boolean') {
            valueNode.classList.add('is-boolean');
            valueNode.textContent = String(value);
          } else {
            valueNode.classList.add('is-null');
            valueNode.textContent = 'null';
          }
          row.appendChild(valueNode);
        }
        function buildNode(key, value, depth, last) {
          var kind = valueKind(value);
          // 按 JSON.stringify 的规则：对象里值为 undefined 的键不显示，数组里的空位补成 null，
          // 否则画出来的下标或字段数会跟实际 JSON 对不上。
          var childKeys = kind === 'array' ? null : (kind === 'object' ? Object.keys(value).filter(function (name) { return value[name] !== undefined; }) : []);
          var count = kind === 'array' ? value.length : (kind === 'object' ? childKeys.length : 0);
          if (!kind || !count) {
            // 空对象/空数组和原始值没有可折的内容，直接当叶子，别造一个永远打不开的箭头。
            var leaf = document.createElement('div');
            leaf.className = 'trajectory-json-leaf';
            leaf.style.paddingLeft = (depth * 14) + 'px';
            var spacer = document.createElement('span');
            spacer.className = 'trajectory-json-spacer';
            spacer.setAttribute('aria-hidden', 'true');
            leaf.appendChild(spacer);
            appendKey(leaf, key);
            if (kind) {
              var empty = document.createElement('span');
              empty.className = 'trajectory-json-value is-bracket';
              empty.textContent = kind === 'array' ? '[]' : '{}';
              leaf.appendChild(empty);
            } else appendScalar(leaf, value);
            appendComma(leaf, last);
            return leaf;
          }
          var node = document.createElement('div');
          node.className = 'trajectory-json-node';
          node.setAttribute('data-json-kind', kind);
          var row = document.createElement('div');
          row.className = 'trajectory-json-row';
          row.style.paddingLeft = (depth * 14) + 'px';
          var groupId = 'trajectory-json-group-' + (++trajectoryJsonTreeUid);
          var toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'trajectory-json-toggle';
          toggle.setAttribute('aria-expanded', 'true');
          toggle.setAttribute('aria-controls', groupId);
          // 标签里带字段名和数量，折叠后读屏仍知道这按钮管的是哪一块、里面有多少项。
          var subject = key === null ? '根节点' : (typeof key === 'number' ? String(key) : JSON.stringify(String(key)));
          var countLabel = kind === 'array' ? count + ' 项' : count + ' 个字段';
          function updateToggle(expanded) {
            toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            var action = (expanded ? '折叠 ' : '展开 ') + subject + '，' + countLabel;
            toggle.setAttribute('aria-label', action);
            toggle.title = action;
          }
          // 根层直接展开便于先看事件结构；子对象/数组默认折叠，只在展开时才创建子节点。
          updateToggle(depth === 0);
          toggle.innerHTML = '<svg class="icon trajectory-json-chevron" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
          row.appendChild(toggle);
          appendKey(row, key);
          var bracket = document.createElement('span');
          bracket.className = 'trajectory-json-bracket';
          bracket.textContent = kind === 'array' ? '[' : '{';
          row.appendChild(bracket);
          var summary = document.createElement('span');
          summary.className = 'trajectory-json-summary';
          // 展开时只有开括号；收起后同一行补上 …} / …]，行高不变，不把整棵树挤一下。
          summary.textContent = kind === 'array' ? '…]' : '…}';
          row.appendChild(summary);
          var children = document.createElement('div');
          children.className = 'trajectory-json-children';
          children.id = groupId;
          children.setAttribute('role', 'group');
          var built = false;
          var nextChild = 0;
          var loadMore = null;
          function appendChildBatch() {
            if (loadMore) {
              loadMore.remove();
              loadMore = null;
            }
            var batchEnd = Math.min(count, nextChild + TRAJECTORY_JSON_CHILD_BATCH);
            while (nextChild < batchEnd) {
              if (kind === 'array') {
                var item = value[nextChild] === undefined ? null : value[nextChild];
                children.appendChild(buildNode(nextChild, item, depth + 1, nextChild === count - 1));
              } else {
                var childKey = childKeys[nextChild];
                children.appendChild(buildNode(childKey, value[childKey], depth + 1, nextChild === count - 1));
              }
              nextChild += 1;
            }
            if (nextChild < count) {
              var remaining = count - nextChild;
              loadMore = document.createElement('button');
              loadMore.type = 'button';
              loadMore.className = 'trajectory-json-load-more';
              loadMore.style.paddingLeft = ((depth + 1) * 14 + 16) + 'px';
              loadMore.textContent = '继续加载剩余 ' + remaining + (kind === 'array' ? ' 项' : ' 个字段');
              loadMore.setAttribute('aria-label', '继续加载 ' + subject + ' 剩余 ' + remaining + (kind === 'array' ? ' 项' : ' 个字段'));
              loadMore.addEventListener('click', appendChildBatch);
              children.appendChild(loadMore);
            }
          }
          function ensureChildrenBuilt() {
            if (built) return;
            built = true;
            appendChildBatch();
          }
          var closing = document.createElement('div');
          closing.className = 'trajectory-json-closing';
          closing.style.paddingLeft = ((depth + 1) * 14) + 'px';
          var closeBracket = document.createElement('span');
          closeBracket.className = 'trajectory-json-bracket';
          closeBracket.textContent = kind === 'array' ? ']' : '}';
          closing.appendChild(closeBracket);
          appendComma(closing, last);
          function setCollapsed(collapsed) {
            // 折叠只切 hidden/class；首次展开才建子节点，大数组/对象按批追加。
            if (!collapsed) ensureChildrenBuilt();
            node.classList.toggle('is-collapsed', collapsed);
            children.hidden = collapsed;
            closing.hidden = collapsed;
            updateToggle(!collapsed);
          }
          toggle.addEventListener('click', function () {
            setCollapsed(toggle.getAttribute('aria-expanded') === 'true');
          });
          toggle.addEventListener('keydown', function (event) {
            if (event.key === 'ArrowLeft' && toggle.getAttribute('aria-expanded') === 'true') {
              event.preventDefault();
              setCollapsed(true);
              return;
            }
            if (event.key === 'ArrowRight' && toggle.getAttribute('aria-expanded') === 'false') {
              event.preventDefault();
              setCollapsed(false);
              return;
            }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return;
            // 上下跳转只算当前看得见的箭头；用布局盒过滤，被父级 hidden 的孙节点不会抢到焦点。
            var visibleToggles = Array.prototype.slice.call(tree.querySelectorAll('.trajectory-json-toggle')).filter(function (candidate) {
              return candidate.getClientRects().length > 0;
            });
            var currentIndex = visibleToggles.indexOf(toggle);
            if (currentIndex < 0 || !visibleToggles.length) return;
            event.preventDefault();
            var nextIndex = currentIndex;
            if (event.key === 'ArrowDown') nextIndex = Math.min(visibleToggles.length - 1, currentIndex + 1);
            else if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
            else if (event.key === 'Home') nextIndex = 0;
            else nextIndex = visibleToggles.length - 1;
            visibleToggles[nextIndex].focus();
          });
          node.appendChild(row);
          node.appendChild(children);
          node.appendChild(closing);
          setCollapsed(depth !== 0);
          return node;
        }
        tree.appendChild(buildNode(null, rootValue, 0, true));
        container.appendChild(tree);
      }

      function appendTrajectoryFact(facts, label, value) {
        if (value === undefined || value === null || value === '') return;
        var item = document.createElement('div');
        item.className = 'trajectory-inspector-fact';
        var term = document.createElement('dt');
        term.textContent = label;
        var detail = document.createElement('dd');
        detail.textContent = String(value);
        detail.title = String(value);
        item.appendChild(term);
        item.appendChild(detail);
        facts.appendChild(item);
      }

      function renderTrajectoryInspector(conversation, allTurns, selectedRow) {
        var inspector = document.createElement('aside');
        inspector.className = 'trajectory-inspector';
        inspector.id = 'trajectoryInspector';
        inspector.setAttribute('aria-label', '轨迹记录详情');
        if (!selectedRow) {
          inspector.classList.add('is-empty');
          var empty = document.createElement('div');
          empty.className = 'trajectory-inspector-empty';
          var emptyTitle = document.createElement('strong');
          emptyTitle.textContent = '记录详情';
          var emptyCopy = document.createElement('p');
          emptyCopy.textContent = '选择左侧任一过程、步骤或泳道记录，在这里查看完整内容、实际耗时、Token 用量与持久化的原始事件。';
          empty.appendChild(emptyTitle);
          empty.appendChild(emptyCopy);
          inspector.appendChild(empty);
          return inspector;
        }

        var head = document.createElement('div');
        head.className = 'trajectory-inspector-head';
        var heading = document.createElement('div');
        heading.className = 'trajectory-inspector-heading';
        var kicker = document.createElement('div');
        kicker.className = 'trajectory-inspector-kicker';
        var badge = document.createElement('span');
        badge.className = 'trajectory-tag is-' + selectedRow.kind;
        badge.textContent = selectedRow.tag;
        var location = document.createElement('span');
        location.textContent = '第 ' + selectedRow.turnNumber + ' 轮 · 第 ' + selectedRow.stepNumber + ' 步';
        kicker.appendChild(badge);
        kicker.appendChild(location);
        var title = document.createElement('h3');
        title.className = 'trajectory-inspector-title';
        title.textContent = selectedRow.title;
        heading.appendChild(kicker);
        heading.appendChild(title);
        var close = document.createElement('button');
        close.type = 'button';
        close.id = 'trajectoryInspectorClose';
        close.className = 'trajectory-inspector-close';
        close.setAttribute('aria-label', '关闭记录详情');
        close.title = '关闭记录详情';
        close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
        close.addEventListener('click', function () { closeTrajectoryInspector(true); });
        head.appendChild(heading);
        head.appendChild(close);
        inspector.appendChild(head);

        var tabs = document.createElement('div');
        tabs.className = 'trajectory-inspector-tabs';
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', '记录详情视图');
        var selectedTab = trajectoryInspectorTab;
        var validTab = false;
        TRAJECTORY_INSPECTOR_TABS.forEach(function (item) { if (item.id === selectedTab) validTab = true; });
        if (!validTab) selectedTab = trajectoryInspectorTab = 'overview';
        TRAJECTORY_INSPECTOR_TABS.forEach(function (item, index) {
          var tab = document.createElement('button');
          tab.type = 'button';
          tab.className = 'trajectory-inspector-tab';
          tab.id = 'trajectoryInspectorTab-' + item.id;
          tab.setAttribute('role', 'tab');
          tab.setAttribute('aria-selected', item.id === selectedTab ? 'true' : 'false');
          tab.setAttribute('aria-controls', 'trajectoryInspectorPanel');
          tab.setAttribute('data-trajectory-inspector-tab', item.id);
          tab.setAttribute('data-trajectory-focus-restore', 'inspector-tab:' + item.id);
          tab.tabIndex = item.id === selectedTab ? 0 : -1;
          tab.textContent = item.name;
          if (item.id === 'json') tab.title = '数之谜 AI 持久化原始事件（JSON）';
          tab.addEventListener('click', function () { setTrajectoryInspectorTab(item.id); });
          tab.addEventListener('keydown', function (event) {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            var next = index;
            if (event.key === 'ArrowLeft') next = (index - 1 + TRAJECTORY_INSPECTOR_TABS.length) % TRAJECTORY_INSPECTOR_TABS.length;
            else if (event.key === 'ArrowRight') next = (index + 1) % TRAJECTORY_INSPECTOR_TABS.length;
            else if (event.key === 'Home') next = 0;
            else next = TRAJECTORY_INSPECTOR_TABS.length - 1;
            setTrajectoryInspectorTab(TRAJECTORY_INSPECTOR_TABS[next].id);
          });
          tabs.appendChild(tab);
        });
        inspector.appendChild(tabs);

        var panel = document.createElement('div');
        panel.className = 'trajectory-inspector-panel';
        panel.id = 'trajectoryInspectorPanel';
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', 'trajectoryInspectorTab-' + selectedTab);

        function appendSectionLabel(text) {
          var label = document.createElement('p');
          label.className = 'trajectory-inspector-section-label';
          label.textContent = text;
          panel.appendChild(label);
        }
        function appendMarkdown(text, isReasoning) {
          var body = document.createElement('div');
          body.className = 'trajectory-inspector-markdown assistant-body' + (isReasoning ? ' is-reasoning' : '');
          body.innerHTML = assistantMarkdown.renderMarkdown(text || '');
          enhanceLazyMedia(body);
          panel.appendChild(body);
        }
        function appendPre(text, extraClass) {
          var pre = document.createElement('pre');
          pre.className = 'trajectory-inspector-pre' + (extraClass ? ' ' + extraClass : '');
          pre.textContent = text;
          panel.appendChild(pre);
        }
        function appendAssistantContent(prefix) {
          var hasContent = false;
          if (selectedRow.reasoning) {
            appendSectionLabel(prefix + ' · 思考');
            appendMarkdown(selectedRow.reasoning, true);
            hasContent = true;
          }
          if (selectedRow.output) {
            appendSectionLabel(prefix + ' · 输出');
            appendMarkdown(selectedRow.output, false);
            hasContent = true;
          }
          if (!hasContent) {
            appendSectionLabel(prefix);
            appendPre('（无内容）');
          }
        }
        function appendAssistantRawText() {
          // “原始”直接拿落盘 message.content 的块数组，不拿 selectedRow.reasoning/output 拼。
          // 后两者是给渲染和分组用的：同一类块会被合并，块与块的原始先后会丢。只有很旧的
          // 行没有 eventData 时才退回那两个字段。
          var blocks = selectedRow.eventData && selectedRow.eventData.message && selectedRow.eventData.message.content;
          var hasContent = false;
          if (Array.isArray(blocks)) {
            blocks.forEach(function (block) {
              if (!block || (block.type !== 'reasoning' && block.type !== 'text')
                || typeof block.text !== 'string' || !block.text) return;
              appendSectionLabel('未渲染纯文本 · ' + (block.type === 'reasoning' ? '思考' : '输出'));
              appendPre(block.text, 'trajectory-inspector-raw-text');
              hasContent = true;
            });
          }
          if (!hasContent && selectedRow.reasoning) {
            appendSectionLabel('未渲染纯文本 · 思考');
            appendPre(selectedRow.reasoning, 'trajectory-inspector-raw-text');
            hasContent = true;
          }
          if (!hasContent && selectedRow.output) {
            appendSectionLabel('未渲染纯文本 · 输出');
            appendPre(selectedRow.output, 'trajectory-inspector-raw-text');
            hasContent = true;
          }
          if (!hasContent) {
            appendSectionLabel('未渲染纯文本');
            appendPre('（无内容）', 'trajectory-inspector-raw-text');
          }
        }

        if (selectedTab === 'overview') {
          var facts = document.createElement('dl');
          facts.className = 'trajectory-inspector-facts';
          appendTrajectoryFact(facts, '轮次', '第 ' + selectedRow.turnNumber + ' 轮');
          if (selectedRow.stepNumber !== null) appendTrajectoryFact(facts, '步骤', '#' + selectedRow.stepNumber);
          if (selectedRow.kind === 'tool') {
            appendTrajectoryFact(facts, '工具', selectedRow.toolName);
            appendTrajectoryFact(facts, '调用 ID', selectedRow.toolCallId);
            appendTrajectoryFact(facts, '工具状态', selectedRow.toolStatus === 'pending' ? '进行中' : (selectedRow.toolStatus === 'error' ? '失败' : '已完成'));
          }
          if (selectedRow.interrupted) appendTrajectoryFact(facts, '状态', '已停止');
          if (selectedRow.errorCode) appendTrajectoryFact(facts, '错误代码', selectedRow.errorCode);
          if (selectedRow.kind === 'assistant') {
            if (typeof selectedRow.reasoningMs === 'number') appendTrajectoryFact(facts, '思考耗时', formatTrajectoryDuration(selectedRow.reasoningMs));
            if (typeof selectedRow.decodeMs === 'number' && selectedRow.decodeMs > 0) appendTrajectoryFact(facts, '生成总耗时', formatTrajectoryDuration(selectedRow.decodeMs));
          } else if (typeof selectedRow.durationMs === 'number') {
            appendTrajectoryFact(facts, selectedRow.kind === 'tool' ? '工具耗时' : '耗时', formatTrajectoryDuration(selectedRow.durationMs));
          }
          if (selectedRow.kind === 'error') {
            var errorTurn = allTurns[selectedRow.turnNumber - 1];
            if (errorTurn && typeof errorTurn.durationMs === 'number') appendTrajectoryFact(facts, '本轮用时', formatTrajectoryDuration(errorTurn.durationMs));
          }
          if (selectedRow.usage) {
            var overviewUsage = selectedRow.usage;
            if (typeof overviewUsage.inputTokens === 'number') appendTrajectoryFact(facts, '未缓存输入', formatExactTokens(overviewUsage.inputTokens) + ' tok');
            if (typeof overviewUsage.outputTokens === 'number') appendTrajectoryFact(facts, '输出', formatExactTokens(overviewUsage.outputTokens) + ' tok');
            if (typeof overviewUsage.reasoningTokens === 'number' && overviewUsage.reasoningTokens > 0) appendTrajectoryFact(facts, '其中推理', formatExactTokens(overviewUsage.reasoningTokens) + ' tok');
          }
          if (selectedRow.eventType) appendTrajectoryFact(facts, '事件序号', '#' + selectedRow.eventSeq);
          appendTrajectoryFact(facts, '记录时间', selectedRow.eventTime !== undefined ? formatTrajectoryDateTime(selectedRow.eventTime) : (selectedRow.time !== null ? formatTrajectoryDateTime(selectedRow.time) : '未知'));
          inspector.appendChild(panel);
          if (facts.childNodes.length) panel.appendChild(facts);
          if (selectedRow.kind === 'assistant') appendAssistantContent('内容预览 · 渲染显示');
          else {
            appendSectionLabel('内容预览');
            appendPre(selectedRow.detail || '（无内容）');
          }
        } else if (selectedTab === 'content') {
          if (selectedRow.kind === 'assistant') appendAssistantContent('完整内容 · 渲染显示');
          else {
            appendSectionLabel('完整原文');
            var exactText = selectedRow.detail || '（无内容）';
            if (selectedRow.kind === 'tool' && selectedRow.toolStatus === 'pending') exactText += '\n\n工具尚未返回结果。';
            appendPre(exactText);
          }
          if (selectedRow.detailMeta) {
            var metaNote = document.createElement('p');
            metaNote.className = 'trajectory-inspector-note';
            metaNote.textContent = selectedRow.detailMeta;
            panel.appendChild(metaNote);
          }
          inspector.appendChild(panel);
        } else if (selectedTab === 'usage') {
          if (!selectedRow.usage) {
            var noUsage = document.createElement('p');
            noUsage.className = 'trajectory-inspector-note';
            noUsage.textContent = '此过程没有模型用量记录。Token 只计入服务端实际返回 usage 的成功模型输出。';
            panel.appendChild(noUsage);
          } else {
            var usageFacts = document.createElement('dl');
            usageFacts.className = 'trajectory-inspector-facts';
            var detailUsage = selectedRow.usage;
            if (typeof detailUsage.inputTokens === 'number') {
              appendTrajectoryFact(usageFacts, '未缓存输入', formatExactTokens(detailUsage.inputTokens) + ' tok');
            }
            if (typeof detailUsage.cacheReadTokens === 'number') appendTrajectoryFact(usageFacts, '缓存读取', formatExactTokens(detailUsage.cacheReadTokens) + ' tok');
            if (typeof detailUsage.cacheWriteTokens === 'number' && detailUsage.cacheWriteTokens > 0) appendTrajectoryFact(usageFacts, '缓存写入', formatExactTokens(detailUsage.cacheWriteTokens) + ' tok');
            if (typeof detailUsage.inputTokens === 'number') {
              appendTrajectoryFact(usageFacts, '输入合计', formatExactTokens(detailUsage.inputTokens + (detailUsage.cacheReadTokens || 0) + (detailUsage.cacheWriteTokens || 0)) + ' tok');
            }
            if (typeof detailUsage.outputTokens === 'number') {
              appendTrajectoryFact(usageFacts, '输出总量', formatExactTokens(detailUsage.outputTokens) + ' tok');
              if (typeof detailUsage.reasoningTokens === 'number') {
                appendTrajectoryFact(usageFacts, '其中推理', formatExactTokens(detailUsage.reasoningTokens) + ' tok');
                appendTrajectoryFact(usageFacts, '非推理输出', formatExactTokens(Math.max(0, detailUsage.outputTokens - detailUsage.reasoningTokens)) + ' tok');
              }
            }
            if (typeof selectedRow.decodeMs === 'number' && selectedRow.kind === 'assistant' && selectedRow.decodeMs > 0 && typeof detailUsage.outputTokens === 'number') {
              appendTrajectoryFact(usageFacts, '输出速度', formatTokensPerSecond(detailUsage.outputTokens / (selectedRow.decodeMs / 1000)) + ' tok/s');
            }
            panel.appendChild(usageFacts);
          }
          inspector.appendChild(panel);
        } else if (selectedTab === 'raw') {
          if (selectedRow.kind === 'assistant') appendAssistantRawText();
          else {
            // 非 assistant 没有 Markdown 与纯文本两份表示；detail 本来就是原文，同样用
            // pre.textContent 放，不能因为切到“原始”又跑去把内容当 Markdown 渲染。
            appendSectionLabel('未渲染纯文本');
            var rawText = selectedRow.detail || '（无内容）';
            if (selectedRow.kind === 'tool' && selectedRow.toolStatus === 'pending') rawText += '\n\n工具尚未返回结果。';
            appendPre(rawText, 'trajectory-inspector-raw-text');
          }
          inspector.appendChild(panel);
        } else {
          // JSON 只负责“长这样”；要读正文去“内容”，要看未渲染的原文去“原始”。
          // raw 仍用原“原始”页的 trajectoryRawRecord，字段不能因为换了个视图就变。
          appendSectionLabel('持久化原始事件 · JSON');
          var raw = trajectoryRawRecord(selectedRow);
          appendTrajectoryJsonTree(panel, raw);
          inspector.appendChild(panel);
        }
        inspector.classList.add('has-selection');
        return inspector;
      }

      // Actual-time timeline spans. Event timestamps are completion times, so subtract the
      // recorded decode/reasoning durations to recover when each generation phase started.
      function trajectoryActualSpan(row, turn) {
        var eventTime = typeof row.eventTime === 'number' && Number.isFinite(row.eventTime)
          ? row.eventTime
          : turn.startTime;
        var start = eventTime;
        var end = eventTime;
        if (row.kind === 'assistant') {
          var totalMs = typeof row.decodeMs === 'number' && row.decodeMs > 0
            ? row.decodeMs
            : (typeof row.reasoningMs === 'number' && row.reasoningMs > 0 ? row.reasoningMs : 0);
          start = eventTime - totalMs;
          end = eventTime;
        } else if (row.kind === 'tool') {
          var toolEnd = typeof row.resultEventTime === 'number' ? row.resultEventTime
            : (typeof row.durationMs === 'number' ? eventTime + row.durationMs : eventTime);
          end = Math.max(eventTime, toolEnd);
        }
        start = Math.max(turn.startTime, Math.min(turn.endTime === null ? eventTime : turn.endTime, start));
        end = Math.max(start, Math.min(turn.endTime === null ? eventTime : turn.endTime, end));
        return { start: start, end: end };
      }

      function disconnectTrajectoryLoadObserver() {
        if (trajectoryLoadObserver) {
          trajectoryLoadObserver.disconnect();
          trajectoryLoadObserver = null;
        }
      }

      function observeTrajectoryLoadMore(button, conversation) {
        disconnectTrajectoryLoadObserver();
        if (!button || typeof IntersectionObserver !== 'function' || !conversationScroll) return;
        trajectoryLoadObserver = new IntersectionObserver(function (entries) {
          if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
          var previousTop = conversationScroll.scrollTop;
          trajectoryRenderCount += AI_TRAJECTORY_TURN_BATCH;
          renderTrajectoryView(conversation);
          conversationScroll.scrollTop = previousTop;
          updateBackToBottomButton();
        }, { root: conversationScroll, rootMargin: '0px 0px 240px 0px' });
        trajectoryLoadObserver.observe(button);
      }

      function appendTrajectoryLoadMore(conversation, renderedTurns, totalTurns) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'trajectory-load-more';
        button.textContent = '加载更多轨迹（还有 ' + (totalTurns - renderedTurns) + ' 轮）';
        button.setAttribute('aria-label', '加载更多轨迹，还有 ' + (totalTurns - renderedTurns) + ' 轮');
        button.addEventListener('click', function () {
          var previousTop = conversationScroll ? conversationScroll.scrollTop : 0;
          trajectoryRenderCount += AI_TRAJECTORY_TURN_BATCH;
          renderTrajectoryView(conversation);
          if (conversationScroll) conversationScroll.scrollTop = previousTop;
          updateBackToBottomButton();
        });
        trajectoryView.appendChild(button);
        observeTrajectoryLoadMore(button, conversation);
      }

      function renderTrajectoryView(conversation) {
        if (!trajectoryView || !conversation) return;
        var activeElement = document.activeElement;
        var activeInput = activeElement && activeElement.id === 'trajectorySearchInput';
        var searchPosition = activeInput ? activeElement.selectionStart : null;
        var restoreToken = activeElement && activeElement.getAttribute ? activeElement.getAttribute('data-trajectory-focus-restore') : null;
        var query = trajectorySearch.trim().toLowerCase();
        var allTurns = buildTrajectoryTurns(conversation);
        var visible = [];
        var selectedRow = null;
        allTurns.forEach(function (turn) {
          var rows = turn.rows.filter(function (row) {
            return trajectoryRowMatches(row, query);
          });
          if (query && rows.length === 0) return;
          rows.forEach(function (row) { if (row.id === trajectorySelectedRowId) selectedRow = row; });
          visible.push({ turn: turn, rows: rows });
        });
        if (trajectorySelectedRowId && !selectedRow) {
          trajectorySelectedRowId = null;
          trajectoryInspectorTab = 'overview';
        }
        var visibleStepCount = 0;
        visible.forEach(function (entry) {
          entry.rows.forEach(function (row) { if (row.countsAsStep === true) visibleStepCount += 1; });
        });
        var totalVisibleTurns = visible.length;
        if (trajectoryRenderCount <= 0) {
          trajectoryRenderCount = Math.min(totalVisibleTurns, AI_TRAJECTORY_TURN_BATCH);
        }
        var renderLimit = Math.max(0, Math.min(totalVisibleTurns, trajectoryRenderCount));
        if (selectedRow) {
          var selectedEntryIndex = -1;
          for (var selectedIndex = 0; selectedIndex < visible.length; selectedIndex++) {
            if (visible[selectedIndex].rows.indexOf(selectedRow) !== -1) { selectedEntryIndex = selectedIndex; break; }
          }
          if (selectedEntryIndex >= renderLimit) renderLimit = selectedEntryIndex + 1;
        }
        trajectoryRenderCount = renderLimit;
        var renderedVisible = visible.slice(0, renderLimit);
        disconnectTrajectoryLoadObserver();
        trajectoryView.textContent = '';
        var oldInspectorShield = document.querySelector('.trajectory-inspector-shield');
        if (oldInspectorShield) oldInspectorShield.remove();
        document.body.classList.remove('trajectory-inspector-open');

        function restoreFocus() {
          if (activeInput) {
            var restoredInput = trajectoryView.querySelector('#trajectorySearchInput');
            if (restoredInput) {
              restoredInput.focus({ preventScroll: true });
              var caret = typeof searchPosition === 'number' ? searchPosition : restoredInput.value.length;
              try { restoredInput.setSelectionRange(caret, caret); } catch (error) {}
            }
            return;
          }
          if (!restoreToken) return;
          var target = null;
          var candidates = trajectoryView.querySelectorAll('[data-trajectory-focus-restore]');
          for (var i = 0; i < candidates.length; i++) {
            if (candidates[i].getAttribute('data-trajectory-focus-restore') === restoreToken) { target = candidates[i]; break; }
          }
          if (target) target.focus({ preventScroll: true });
        }

        var toolbar = document.createElement('div');
        toolbar.className = 'trajectory-toolbar';
        toolbar.setAttribute('role', 'toolbar');
        toolbar.setAttribute('aria-label', '轨迹工具栏');
        var actions = document.createElement('div');
        actions.className = 'trajectory-toolbar-actions';
        var collapseButton = document.createElement('button');
        collapseButton.type = 'button';
        collapseButton.id = 'trajectoryToggleAllTurns';
        collapseButton.className = 'trajectory-toolbar-button';
        collapseButton.setAttribute('aria-label', '收起所有轮次');
        collapseButton.setAttribute('aria-pressed', 'false');
        collapseButton.title = '收起所有轮次';
        collapseButton.setAttribute('data-trajectory-focus-restore', 'collapse-all');
        collapseButton.innerHTML = '<span class="trajectory-collapse-glyph" aria-hidden="true">⊟</span><span>轮次</span>';
        collapseButton.addEventListener('click', function () {
          var turnLabels = Array.prototype.slice.call(trajectoryView.querySelectorAll('.trajectory-turn-label'));
          var allCollapsed = turnLabels.length > 0 && turnLabels.every(function (label) {
            return label.getAttribute('aria-expanded') === 'false';
          });
          var collapse = !allCollapsed;
          visible.forEach(function (entry) {
            setTrajectoryTurnCollapsed(entry.turn.turn, collapse);
          });
          renderTrajectoryView(conversation);
        });
        actions.appendChild(collapseButton);
        var durationMode = document.createElement('button');
        durationMode.type = 'button';
        durationMode.id = 'trajectoryDurationMode';
        durationMode.className = 'trajectory-toolbar-button';
        durationMode.setAttribute('data-trajectory-focus-restore', 'duration-mode');
        var actualTime = aiPreferences.trajectoryUseActualTime === true;
        durationMode.setAttribute('aria-pressed', actualTime ? 'true' : 'false');
        durationMode.setAttribute('aria-label', actualTime ? '时间线按实际时间显示' : '时间线按等宽操作显示');
        durationMode.title = actualTime ? '实际时间：按记录到的起止时刻与耗时比例显示；点击切换为等宽操作' : '等宽操作：每个过程等宽；点击切换为实际时间';
        durationMode.innerHTML = '<span aria-hidden="true">↔</span><span>实际时间</span>';
        durationMode.addEventListener('click', function () {
          aiPreferences.trajectoryUseActualTime = !(aiPreferences.trajectoryUseActualTime === true);
          saveAiPreferences();
          renderTrajectoryView(getActiveConversation());
        });
        actions.appendChild(durationMode);
        var countText = document.createElement('span');
        countText.className = 'trajectory-toolbar-count';
        countText.textContent = visible.length + ' 轮 · ' + visibleStepCount + ' 步';
        actions.appendChild(countText);
        var searchWrap = document.createElement('div');
        searchWrap.className = 'trajectory-search';
        searchWrap.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>';
        var searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.id = 'trajectorySearchInput';
        searchInput.className = 'trajectory-search-input';
        searchInput.setAttribute('aria-label', '搜索轨迹');
        searchInput.placeholder = '搜索';
        searchInput.autocomplete = 'off';
        searchInput.spellcheck = false;
        searchInput.value = trajectorySearch;
        var searchComposing = false;
        searchInput.addEventListener('compositionstart', function () { searchComposing = true; });
        searchInput.addEventListener('compositionend', function () {
          searchComposing = false;
          trajectorySearch = searchInput.value;
          renderTrajectoryView(conversation);
        });
        searchInput.addEventListener('input', function (event) {
          // This view rebuilds the input on search. Doing that for every pinyin keystroke aborts
          // the IME session, so filter only after compositionend commits the candidate text.
          if (searchComposing || isImeComposing(event)) return;
          trajectorySearch = searchInput.value;
          renderTrajectoryView(conversation);
        });
        searchInput.addEventListener('keydown', function (event) {
          if (isImeComposing(event)) return;
          if (event.key !== 'Escape' || !trajectorySearch) return;
          event.preventDefault();
          event.stopPropagation();
          trajectorySearch = '';
          renderTrajectoryView(conversation);
        });
        searchWrap.appendChild(searchInput);
        toolbar.appendChild(actions);
        toolbar.appendChild(searchWrap);
        trajectoryView.appendChild(toolbar);

        if (allTurns.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'trajectory-empty';
          empty.textContent = '暂无轨迹记录';
          trajectoryView.appendChild(empty);
          restoreFocus();
          return;
        }

        if (visible.length === 0) {
          var noResult = document.createElement('div');
          noResult.className = 'trajectory-empty';
          noResult.textContent = '没有匹配的轨迹记录';
          trajectoryView.appendChild(noResult);
          restoreFocus();
          return;
        }


        var timeline = document.createElement('section');
        timeline.className = 'trajectory-timeline';
        timeline.setAttribute('data-trajectory-timeline-mode', actualTime ? 'actual' : 'equal');
        timeline.setAttribute('aria-label', '轨迹时间线：输入、模型、工具三条泳道');
        var plot = document.createElement('div');
        plot.className = 'trajectory-timeline-plot';
        var laneLabels = document.createElement('div');
        laneLabels.className = 'trajectory-timeline-labels';
        laneLabels.setAttribute('aria-hidden', 'true');
        ['输入', '模型', '工具'].forEach(function (text) {
          var laneLabel = document.createElement('span');
          laneLabel.textContent = text;
          laneLabels.appendChild(laneLabel);
        });
        var timelineTrack = document.createElement('div');
        timelineTrack.className = 'trajectory-timeline-track';
        timelineTrack.setAttribute('role', 'group');
        timelineTrack.setAttribute('aria-label', '时间线概览');
        var timelineItems = [];
        renderedVisible.forEach(function (entry) {
          entry.rows.forEach(function (row) { timelineItems.push({ row: row, turn: entry.turn }); });
        });
        var timelineTotal = Math.max(1, timelineItems.length);
        var rangeStart = Infinity;
        var rangeEnd = -Infinity;
        renderedVisible.forEach(function (entry) {
          var rangeTurn = entry.turn;
          if (typeof rangeTurn.startTime === 'number') rangeStart = Math.min(rangeStart, rangeTurn.startTime);
          if (typeof rangeTurn.endTime === 'number') rangeEnd = Math.max(rangeEnd, rangeTurn.endTime);
          entry.rows.forEach(function (rangeRow) {
            if (typeof rangeRow.eventTime === 'number' && Number.isFinite(rangeRow.eventTime)) {
              rangeStart = Math.min(rangeStart, rangeRow.eventTime);
              rangeEnd = Math.max(rangeEnd, rangeRow.eventTime);
            }
          });
        });
        if (!isFinite(rangeStart)) rangeStart = Date.now();
        if (!isFinite(rangeEnd) || rangeEnd < rangeStart) rangeEnd = rangeStart + 1;
        var rangeSpan = Math.max(1, rangeEnd - rangeStart);
        // Attach before placing spans so actual-time bars can use measured pixel widths
        // (minimum hit width and end-of-track clamping cannot be expressed reliably in % alone).
        plot.appendChild(laneLabels);
        plot.appendChild(timelineTrack);
        timeline.appendChild(plot);
        trajectoryView.appendChild(timeline);
        var timelineTrackWidth = Math.max(1, timelineTrack.clientWidth || 1);
        var boundarySeen = Object.create(null);
        var actualLaneLastPct = Object.create(null);
        var actualLaneStack = Object.create(null);
        timelineItems.forEach(function (item, index) {
          var row = item.row;
          var timelineTurn = item.turn;
          var laneId = row.kind === 'tool' ? 'tool' : ((row.kind === 'assistant' || row.kind === 'reasoning' || row.kind === 'output' || row.kind === 'error' || row.kind === 'model') ? 'model' : 'input');
          var laneIndex = laneId === 'tool' ? 2 : (laneId === 'model' ? 1 : 0);
          var leftPct;
          var widthPct;
          var spanStart = null;
          var spanEnd = null;
          if (actualTime) {
            var actualSpan = trajectoryActualSpan(row, timelineTurn);
            spanStart = Math.max(rangeStart, Math.min(rangeEnd, actualSpan.start));
            spanEnd = Math.max(spanStart, Math.min(rangeEnd, actualSpan.end));
            leftPct = Math.max(0, Math.min(100, (spanStart - rangeStart) / rangeSpan * 100));
          } else {
            var equalSlot = 100 / timelineTotal;
            leftPct = index * equalSlot + equalSlot * 0.06;
            widthPct = equalSlot * 0.88;
          }
          if (!boundarySeen[timelineTurn.turn]) {
            boundarySeen[timelineTurn.turn] = true;
            var boundary = document.createElement('span');
            boundary.className = 'trajectory-timeline-boundary';
            boundary.setAttribute('aria-hidden', 'true');
            boundary.setAttribute('data-trajectory-timeline-turn', String(timelineTurn.turn));
            var boundaryLeft = actualTime
              ? Math.max(0, Math.min(100, ((timelineTurn.startTime || rangeStart) - rangeStart) / rangeSpan * 100))
              : index / timelineTotal * 100;
            boundary.style.left = boundaryLeft + '%';
            timelineTrack.appendChild(boundary);
          }
          var cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'trajectory-timeline-cell is-' + row.kind + (row.kind === 'error' || row.toolStatus === 'error' ? ' is-error' : '');
          var timelineStack = 0;
          if (actualTime) {
            var previousLeftPct = actualLaneLastPct[laneId];
            if (typeof previousLeftPct === 'number' && Math.abs(previousLeftPct - leftPct) < 1.25) timelineStack = (actualLaneStack[laneId] || 0) + 1;
            actualLaneStack[laneId] = timelineStack;
            actualLaneLastPct[laneId] = leftPct;
            var rawLeftPx = (spanStart - rangeStart) / rangeSpan * timelineTrackWidth;
            var rawWidthPx = Math.max(0, (spanEnd - spanStart)) / rangeSpan * timelineTrackWidth;
            var barGap = Math.min(rawWidthPx * 0.08, 1);
            var minBarWidth = row.kind === 'error' || row.toolStatus === 'error' ? 10 : 2;
            var actualWidthPx = Math.min(timelineTrackWidth, Math.max(minBarWidth, rawWidthPx - barGap * 2));
            var stackOffset = timelineStack * 10;
            var clampedLeftPx = Math.max(0, Math.min(timelineTrackWidth - actualWidthPx, rawLeftPx + barGap + stackOffset));
            cell.style.left = clampedLeftPx.toFixed(2) + 'px';
            cell.style.width = actualWidthPx.toFixed(2) + 'px';
            cell.setAttribute('data-trajectory-timeline-start', String(spanStart));
            cell.setAttribute('data-trajectory-timeline-end', String(spanEnd));
          } else {
            cell.style.left = leftPct + '%';
            cell.style.width = widthPct + '%';
          }
          cell.setAttribute('data-trajectory-timeline-stack', String(timelineStack));
          cell.style.top = (7 + laneIndex * 14) + 'px';
          cell.setAttribute('data-trajectory-timeline-row-id', row.id);
          cell.setAttribute('data-trajectory-timeline-lane', laneId);
          cell.setAttribute('data-trajectory-timeline-kind', row.kind);
          cell.setAttribute('data-trajectory-focus-restore', 'timeline:' + row.id);
          cell.setAttribute('aria-pressed', trajectorySelectedRowId === row.id ? 'true' : 'false');
          cell.setAttribute('aria-controls', 'trajectoryInspector');
          var tooltip = (row.stepNumber !== null ? '第 ' + row.stepNumber + ' 步 · ' : '') + row.title;
          if (row.metric) tooltip += '\n' + row.metric;
          if (typeof row.durationMs === 'number') tooltip += '\n耗时 ' + formatTrajectoryDuration(row.durationMs);
          if (actualTime && row.stepNumber !== null) tooltip += '\n实际时间：块宽按记录耗时，等宽保留可见下限；同刻记录已错开';
          cell.title = tooltip;
          cell.setAttribute('aria-label', (row.stepNumber !== null ? '第 ' + row.stepNumber + ' 步，' : '') + row.title + '，' + row.tag + (row.metric ? '，' + row.metric : '') + '；点击查看记录');
          cell.addEventListener('click', function () {
            if (trajectoryCollapsedTurns[timelineTurn.turn]) trajectoryCollapsedTurns[timelineTurn.turn] = false;
            toggleTrajectoryRow(row.id);
            var target = findTrajectoryRowButton(row.id);
            if (target) {
              var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              target.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
            }
          });
          timelineTrack.appendChild(cell);
        });
        var stage = document.createElement('div');
        stage.className = 'trajectory-stage';
        var ledger = document.createElement('div');
        ledger.className = 'trajectory-ledger trajectory-table-shell';
        var table = document.createElement('table');
        table.className = 'trajectory-table';
        table.setAttribute('aria-label', '轨迹事件表');
        renderedVisible.forEach(function (entry) {
          var turn = entry.turn;
          var collapsed = !!trajectoryCollapsedTurns[turn.turn];
          var group = document.createElement('tbody');
          group.className = 'trajectory-turn' + (collapsed ? ' is-collapsed' : '') + (turn.status === 'error' ? ' is-error-turn' : '');
          group.setAttribute('data-trajectory-turn', String(turn.turn));
          var model = getAiModel(turn.model) || getAiModel(DEFAULT_AI_MODEL);
          var effort = getAiEffort(turn.reasoningEffort) || getAiEffort(DEFAULT_AI_REASONING_EFFORT);
          var summaryParts = [allTurns.statusLabel(turn.status)];
          if (typeof turn.durationMs === 'number') summaryParts.push('用时 ' + formatCompactDuration(turn.durationMs));
          summaryParts.push(turn.stepCount + ' 步');
          summaryParts.push(model.name + ' · ' + effort.name);
          var turnUsage = null;
          turn.rows.forEach(function (row) { if (row.kind === 'assistant' && !row.attempt && row.usage) turnUsage = row.usage; });
          if (turnUsage && usageTotalTokens(turnUsage) > 0) summaryParts.push(formatCompactTokens(usageTotalTokens(turnUsage)) + ' tok');
          var turnLabelText = '第 ' + turn.turn + ' 轮';
          var turnLabelTitle = turnLabelText + ' · ' + summaryParts.join(' · ');

          function appendTurnLabel(cell, expanded) {
            var label = document.createElement('button');
            label.type = 'button';
            label.className = 'trajectory-turn-label';
            label.textContent = turnLabelText;
            label.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            label.setAttribute('aria-label', (expanded ? '收起' : '展开') + turnLabelText + '轨迹');
            label.title = turnLabelTitle + '；点击' + (expanded ? '收起' : '展开') + '本轮';
            label.setAttribute('data-trajectory-focus-restore', 'turn-toggle:' + turn.turn);
            label.addEventListener('click', function (event) {
              event.stopPropagation();
              setTrajectoryTurnCollapsed(turn.turn, expanded);
              renderTrajectoryView(conversation);
            });
            cell.appendChild(label);
          }

          if (collapsed || !entry.rows.length) {
            var summaryRow = document.createElement('tr');
            summaryRow.className = 'trajectory-summary-row' + (turn.status === 'error' ? ' is-error-summary' : '');
            var summaryEvent = document.createElement('td');
            summaryEvent.className = 'trajectory-event-cell';
            appendTurnLabel(summaryEvent, false);
            var summaryContent = document.createElement('td');
            summaryContent.className = 'trajectory-content-cell';
            var summaryText = document.createElement('span');
            summaryText.className = 'trajectory-summary-text';
            summaryText.textContent = (entry.rows.length ? '… ' : '') + summaryParts.join(' · ');
            summaryText.title = turnLabelTitle;
            summaryContent.appendChild(summaryText);
            summaryRow.appendChild(summaryEvent);
            summaryRow.appendChild(summaryContent);
            group.appendChild(summaryRow);
            table.appendChild(group);
            return;
          }

          entry.rows.forEach(function (row, rowIndex) {
            var selected = trajectorySelectedRowId === row.id;
            var rowEl = document.createElement('tr');
            rowEl.className = 'trajectory-row is-' + row.kind + (rowIndex === 0 ? ' is-turn-start' : '') + (rowIndex === entry.rows.length - 1 ? ' is-turn-end' : '');
            rowEl.tabIndex = 0;
            rowEl.setAttribute('data-trajectory-row-id', row.id);
            rowEl.setAttribute('data-trajectory-focus-restore', 'row:' + row.id);
            rowEl.setAttribute('data-metric', row.metric || '');
            rowEl.setAttribute('aria-selected', selected ? 'true' : 'false');
            rowEl.setAttribute('aria-controls', 'trajectoryInspector');
            rowEl.setAttribute('aria-label', '第 ' + turn.turn + ' 轮，' + row.title + '，' + (row.preview || '（无内容）'));
            var rowTooltip = row.title + (row.metric ? ' · ' + row.metric : '');
            if (row.time !== null) rowTooltip += ' · ' + formatTrajectoryClock(row.time);
            rowEl.title = rowTooltip;

            var eventCell = document.createElement('td');
            eventCell.className = 'trajectory-event-cell';
            if (rowIndex === 0) appendTurnLabel(eventCell, true);
            var kindSlot = document.createElement('span');
            kindSlot.className = 'trajectory-kind-slot';
            var step = document.createElement('span');
            step.className = 'trajectory-row-step';
            step.textContent = row.stepNumber === null ? '·' : String(row.stepNumber);
            var tag = document.createElement('span');
            tag.className = 'trajectory-tag is-' + row.kind;
            var tagLabel = document.createElement('span');
            tagLabel.className = 'trajectory-kind-label';
            tagLabel.textContent = row.tag;
            tag.appendChild(tagLabel);
            kindSlot.appendChild(step);
            kindSlot.appendChild(tag);
            eventCell.appendChild(kindSlot);

            var contentCell = document.createElement('td');
            contentCell.className = 'trajectory-content-cell';
            var preview = document.createElement('span');
            preview.className = 'trajectory-row-text';
            appendTrajectoryHighlighted(preview, row.preview, query);
            contentCell.appendChild(preview);

            rowEl.appendChild(eventCell);
            rowEl.appendChild(contentCell);
            rowEl.addEventListener('click', function () { toggleTrajectoryRow(row.id); });
            rowEl.addEventListener('keydown', function (event) {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              toggleTrajectoryRow(row.id);
            });
            group.appendChild(rowEl);
          });
          table.appendChild(group);
        });
        ledger.appendChild(table);
        stage.appendChild(ledger);
        if (selectedRow) {
          stage.classList.add('has-inspector');
          var inspectorShield = document.createElement('div');
          inspectorShield.className = 'trajectory-inspector-shield';
          inspectorShield.setAttribute('aria-hidden', 'true');
          inspectorShield.addEventListener('click', function () { closeTrajectoryInspector(true); });
          document.body.appendChild(inspectorShield);
          document.body.classList.add('trajectory-inspector-open');
          stage.appendChild(renderTrajectoryInspector(conversation, allTurns, selectedRow));
        }
        trajectoryView.appendChild(stage);
        if (renderLimit < totalVisibleTurns) appendTrajectoryLoadMore(conversation, renderLimit, totalVisibleTurns);
        updateTrajectoryCollapseButton();
        restoreFocus();
        refreshStickyDisclosures();
      }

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
      function markdownTrimBlankEdgeLines(text) {
        var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
        var start = 0, end = lines.length;
        while (start < end && lines[start].trim() === '') start += 1;
        while (end > start && lines[end - 1].trim() === '') end -= 1;
        return lines.slice(start, end).join('\n');
      }
      function markdownOpeningFence(line) {
        var opening = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (!opening) return null;
        var marker = String(opening[1]);
        var info = String(opening[2]);
        if (marker.charAt(0) === '`' && info.indexOf('`') >= 0) return null;
        return { character: marker.charAt(0), length: marker.length };
      }
      function markdownClosesFence(line, fence) {
        var closing = new RegExp('^ {0,3}' + (fence.character === '`' ? '`' : '~') + '{' + fence.length + ',}\\s*$');
        return closing.test(line);
      }
      function markdownScan(text) {
        var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
        var scanned = [];
        var fence = null;
        var indented = false;
        lines.forEach(function (line) {
          if (fence) {
            scanned.push({ text: line, code: true });
            if (markdownClosesFence(line, fence)) fence = null;
            return;
          }
          var opening = markdownOpeningFence(line);
          if (opening) {
            fence = opening;
            indented = false;
            scanned.push({ text: line, code: true });
            return;
          }
          if (/^(?: {4}|\t)/.test(line)) {
            indented = true;
            scanned.push({ text: line, code: true });
            return;
          }
          scanned.push({ text: line, code: indented && line.trim() === '' });
          if (line.trim() !== '') indented = false;
        });
        return { lines: scanned, openFence: fence };
      }
      function markdownCloseUnfinishedFence(text) {
        var scan = markdownScan(text);
        if (!scan.openFence) return text;
        var content = String(text).replace(/\n+$/, '');
        return content + '\n' + scan.openFence.character.repeat(scan.openFence.length);
      }
      function markdownEscapeWrapperTags(text) {
        return String(text == null ? '' : text).replace(/<(?=\/?(?:details|summary)(?=[\s/>]))/gi, '&lt;');
      }
      function markdownEscapeWrapperTagsOutsideFences(text) {
        return markdownScan(text).lines.map(function (line) {
          return line.code ? line.text : markdownEscapeWrapperTags(line.text);
        }).join('\n');
      }
      function markdownFenced(text, language) {
        var content = String(text == null ? '' : text).replace(/\n+$/, '');
        var runs = content.match(/`+/g) || [];
        var longest = 0;
        runs.forEach(function (run) { if (run.length > longest) longest = run.length; });
        var fence = '`'.repeat(Math.max(3, longest + 1));
        return fence + String(language || '') + '\n' + content + '\n' + fence;
      }
      function markdownJsonArguments(text) {
        var raw = String(text == null ? '' : text);
        try { return JSON.stringify(JSON.parse(raw), null, 2); } catch (error) { return raw; }
      }
      function markdownQuote(text) {
        return String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map(function (line) {
          return line === '' ? '>' : '> ' + line;
        }).join('\n');
      }
      function markdownProcessEntry(entry) {
        if (entry.kind === 'assistant') {
          var assistantText = markdownEscapeWrapperTagsOutsideFences(
            markdownCloseUnfinishedFence(markdownTrimBlankEdgeLines(entry.text))
          );
          return '**Assistant**\n\n' + assistantText;
        }
        if (entry.kind === 'context') {
          var contextHeading = '**上下文注入 · `' + markdownEscapeWrapperTags(entry.sourceKind) + '`';
          if (entry.summary) contextHeading += ' · ' + markdownEscapeWrapperTags(entry.summary);
          return contextHeading + '**\n\n' + markdownEscapeWrapperTags(entry.text);
        }
        var heading = '**Tool: `' + markdownEscapeWrapperTags(entry.name) + '`**';
        var argumentsText = entry.arguments === ''
          ? '(no arguments)'
          : markdownFenced(markdownJsonArguments(entry.arguments), 'json');
        var result = entry.result;
        var resultHeading = result && result.isError === true ? '**Result (error)**' : '**Result**';
        var resultBody;
        if (!result) {
          resultBody = '(no result recorded)';
        } else if (result.reason) {
          resultBody = 'Error: ' + markdownEscapeWrapperTags(result.reason);
          if (result.text) resultBody += '\n\n' + markdownFenced(result.text);
        } else if (!result.text) {
          resultBody = '(no output)';
        } else {
          resultBody = markdownFenced(result.text);
        }
        return heading + '\n\n' + argumentsText + '\n\n' + resultHeading + '\n\n' + resultBody;
      }
      function markdownCollapsibleSection(entries) {
        var summary = entries.length === 1 ? '1 previous message' : entries.length + ' previous messages';
        var body = entries.map(markdownProcessEntry).join('\n\n');
        return '<details><summary>' + summary + '</summary>\n\n' + body + '\n\n</details>';
      }
      function formatConversationMarkdown(conversation) {
        var rawTitle = String(conversation && conversation.title || '').replace(/\r\n?|\n/g, ' ').trim();
        var sections = ['# ' + (rawTitle || 'Untitled Session')];
        var turns = [];
        var current = null;
        function beginTurn() {
          current = { segments: [], calls: Object.create(null) };
          turns.push(current);
          return current;
        }
        function activeTurn() { return current || beginTurn(); }
        function toolCallId(data, event) {
          if (event.type === 'tool/result' && isHistoryObject(data.message) && typeof data.message.toolCallId === 'string') return data.message.toolCallId;
          return String(data.callId || data.toolCallId || data.id || ('event-' + event.seq));
        }
        function toolName(data) {
          return String(data.name || data.toolName || data.tool || 'unknown');
        }
        (Array.isArray(conversation && conversation.events) ? conversation.events : []).forEach(function (event) {
          var data = event.data || {};
          if (event.type === 'turn/start') { beginTurn(); return; }
          if (event.type === 'turn/end') { current = null; return; }
          if (event.type === 'user/message') {
            var userText = historyUserText(data);
            var userSourceKind = data.source && typeof data.source.kind === 'string' ? data.source.kind : '';
            if (userSourceKind && userSourceKind !== 'user') {
              activeTurn().segments.push({
                kind: 'context',
                sourceKind: userSourceKind,
                summary: data.source && typeof data.source.summary === 'string' ? data.source.summary : '',
                text: userText
              });
              return;
            }
            if (userText.trim() !== '') activeTurn().segments.push({ kind: 'user', text: userText });
            return;
          }
          if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
            var assistantText = historyAssistantParts(data).content;
            if (markdownTrimBlankEdgeLines(assistantText) !== '') {
              activeTurn().segments.push({ kind: 'assistant', text: assistantText, attempt: event.type === 'assistant/attempt' });
            }
            return;
          }
          if (event.type === 'tool/call') {
            var input = data.arguments !== undefined ? data.arguments
              : (data.args !== undefined ? data.args : (data.input !== undefined ? data.input : ''));
            var argsText = typeof input === 'string' ? input : JSON.stringify(input == null ? {} : input, null, 2);
            var entry = { kind: 'tool', name: toolName(data), arguments: argsText, result: null };
            var callTurn = activeTurn();
            callTurn.segments.push(entry);
            callTurn.calls[toolCallId(data, event)] = entry;
            return;
          }
          if (event.type === 'tool/result') {
            var mdResultMessage = isHistoryObject(data.message) ? data.message : null;
            var output = mdResultMessage ? historyBlockText(mdResultMessage.content, 'text')
              : (data.content !== undefined ? data.content
                : (data.output !== undefined ? data.output : (data.result !== undefined ? data.result : '')));
            var outputText = typeof output === 'string' ? output : JSON.stringify(output == null ? '' : output, null, 2);
            var resultTurn = activeTurn();
            var callId = toolCallId(data, event);
            var toolEntry = resultTurn.calls[callId];
            if (!toolEntry) {
              toolEntry = { kind: 'tool', name: toolName(data), arguments: '', result: null };
              resultTurn.segments.push(toolEntry);
              resultTurn.calls[callId] = toolEntry;
            }
            var reason = typeof data.error === 'string' ? data.error
              : (data.error && typeof data.error.message === 'string' ? data.error.message
                : (data.error && typeof data.error.reason === 'string' ? data.error.reason : String(data.reason || '')));
            var mdToolError = mdResultMessage ? mdResultMessage.isError === true : !!(data.error || data.isError);
            toolEntry.result = { text: outputText, isError: mdToolError, reason: reason };
          }
        });
        turns.forEach(function (turn) {
          if (!turn.segments.length) return;
          var last = turn.segments[turn.segments.length - 1];
          var finalIndex = last.kind === 'assistant' && !last.attempt ? turn.segments.length - 1 : -1;
          var end = finalIndex < 0 ? turn.segments.length : finalIndex;
          var pending = [];
          function flushPending() {
            if (!pending.length) return;
            sections.push(markdownCollapsibleSection(pending));
            pending = [];
          }
          for (var i = 0; i < end; i++) {
            var segment = turn.segments[i];
            if (segment.kind === 'user') {
              flushPending();
              sections.push(markdownQuote(segment.text));
            } else {
              pending.push(segment);
            }
          }
          flushPending();
          if (finalIndex >= 0) {
            var finalText = markdownCloseUnfinishedFence(markdownTrimBlankEdgeLines(turn.segments[finalIndex].text));
            if (finalText.trim() !== '') sections.push(finalText);
          }
        });
        return sections.join('\n\n').trimEnd() + '\n';
      }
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

      function formatSessionJsonl(conversation, workspace, exportedAt) {
        var header = {
          type: 'session',
          version: HISTORY_VERSION,
          id: conversation.id,
          title: conversation.title,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
          workspaceId: conversation.workspaceId,
          workspaceName: workspace ? workspace.name : '',
          aiVersion: AI_VERSION,
          exportedAt: exportedAt
        };
        var lines = [JSON.stringify(header)];
        (conversation.events || []).forEach(function (event) { lines.push(JSON.stringify(event)); });
        return lines.join('\n') + '\n';
      }

      var zipCrcTable = null;
      function zipCrc32(bytes) {
        if (!zipCrcTable) {
          zipCrcTable = new Uint32Array(256);
          for (var n = 0; n < 256; n++) {
            var c = n;
            for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            zipCrcTable[n] = c >>> 0;
          }
        }
        var crc = 0xFFFFFFFF;
        for (var i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ zipCrcTable[(crc ^ bytes[i]) & 255];
        return (crc ^ 0xFFFFFFFF) >>> 0;
      }

      async function deflateZipBytes(bytes) {
        if (typeof CompressionStream !== 'function') return null;
        try {
          var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
          return new Uint8Array(await new Response(stream).arrayBuffer());
        } catch (error) {
          return null;
        }
      }

      // Build a standard ZIP archive (store or raw DEFLATE per entry). Entries are
      // byte arrays, so future image attachments can be added as attachments/<name>.
      async function buildSessionArchive(files, modifiedAt) {
        if (!Array.isArray(files) || !files.length) throw new Error('empty archive');
        var date = modifiedAt instanceof Date ? modifiedAt : new Date();
        var dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
        var dosDate = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
        var parts = [];
        var central = [];
        var offset = 0;
        for (var i = 0; i < files.length; i++) {
          var nameBytes = new TextEncoder().encode(files[i].name);
          var data = files[i].data;
          if (!(data instanceof Uint8Array)) throw new Error('archive entry must be bytes');
          if (data.length > 0xFFFFFFFF || nameBytes.length > 65535) throw new Error('archive entry too large');
          var crc = zipCrc32(data);
          var compressed = data.length ? await deflateZipBytes(data) : null;
          var method = compressed && compressed.length < data.length ? 8 : 0;
          var payload = method === 8 ? compressed : data;
          var local = new Uint8Array(30);
          var localView = new DataView(local.buffer);
          localView.setUint32(0, 0x04034B50, true);
          localView.setUint16(4, 20, true);
          localView.setUint16(6, 0x0800, true);
          localView.setUint16(8, method, true);
          localView.setUint16(10, dosTime, true);
          localView.setUint16(12, dosDate, true);
          localView.setUint32(14, crc, true);
          localView.setUint32(18, payload.length, true);
          localView.setUint32(22, data.length, true);
          localView.setUint16(26, nameBytes.length, true);
          localView.setUint16(28, 0, true);
          parts.push(local, nameBytes, payload);
          var centralEntry = new Uint8Array(46);
          var centralView = new DataView(centralEntry.buffer);
          centralView.setUint32(0, 0x02014B50, true);
          centralView.setUint16(4, 20, true);
          centralView.setUint16(6, 20, true);
          centralView.setUint16(8, 0x0800, true);
          centralView.setUint16(10, method, true);
          centralView.setUint16(12, dosTime, true);
          centralView.setUint16(14, dosDate, true);
          centralView.setUint32(16, crc, true);
          centralView.setUint32(20, payload.length, true);
          centralView.setUint32(24, data.length, true);
          centralView.setUint16(28, nameBytes.length, true);
          centralView.setUint32(42, offset, true);
          central.push(centralEntry, nameBytes);
          offset += local.length + nameBytes.length + payload.length;
        }
        if (files.length > 65535) throw new Error('too many archive entries');
        var centralOffset = offset;
        var centralSize = 0;
        for (var c = 0; c < central.length; c++) { parts.push(central[c]); centralSize += central[c].length; }
        var end = new Uint8Array(22);
        var endView = new DataView(end.buffer);
        endView.setUint32(0, 0x06054B50, true);
        endView.setUint16(8, files.length, true);
        endView.setUint16(10, files.length, true);
        endView.setUint32(12, centralSize, true);
        endView.setUint32(16, centralOffset, true);
        parts.push(end);
        return new Blob(parts, { type: 'application/zip' });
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
          trajectoryRenderCount = Number.MAX_SAFE_INTEGER;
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

/* 题库同款数学背景：从题库 app.js 的 renderBgFormulas / initMathScene 迁移，
   暗色判断改为读取 AI 页面的 html[data-theme="dark"]。 */

    (function () {
      'use strict';
      function renderBackgroundFormulas() {
        if (!window.katex || typeof window.katex.renderToString !== 'function') return;
        var nodes = document.querySelectorAll('.bg-formula[data-tex]');
        for (var i = 0; i < nodes.length; i++) {
          var el = nodes[i];
          if (el.getAttribute('data-rendered') === '1') continue;
          try {
            var display = el.getAttribute('data-display') !== 'false';
            el.innerHTML = window.katex.renderToString(el.getAttribute('data-tex'), {
              displayMode: display, throwOnError: false, strict: 'ignore'
            });
            el.setAttribute('data-rendered', '1');
          } catch (e) {}
        }
      }
      renderBackgroundFormulas();

      var cv = document.getElementById('curve-canvas');
      if (!cv || !cv.getContext) return;
      var ctx = cv.getContext('2d');
      if (!ctx) return;
      var W = 0, H = 0, dpr = 1, colors = null, lastDark = null;
      var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var driftEls = Array.prototype.slice.call(document.querySelectorAll('.bg-formula'));
      var driftData = driftEls.map(function (el, i) {
        return {
          el: el,
          rot: parseFloat(getComputedStyle(el).getPropertyValue('--rot')) || 0,
          phase: i * 1.37 + 0.6,
          speed: 0.36 + 0.05 * Math.sin(i * 1.9 + 0.5),
          ax: 4.6 + 2.6 * Math.sin(i * 1.31 + 0.4),
          ay: 7.6 + 3.4 * Math.sin(i * 1.71 + 1.2),
          tilt: 1.4 + 0.5 * Math.sin(i * 0.9 + 0.2),
          last: ''
        };
      });
      function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
      function driftFormulas(t) {
        for (var i = 0; i < driftData.length; i++) {
          var d = driftData[i];
          var fx = d.ax * Math.sin(t * d.speed * 0.63 + d.phase * 1.4);
          var fy = d.ay * (0.72 * Math.sin(t * d.speed + d.phase) + 0.28 * Math.sin(2.1 * t * d.speed - d.phase * 0.7));
          var ft = d.tilt * Math.cos(t * d.speed + d.phase);
          var tf = 'translate3d(' + fx.toFixed(2) + 'px,' + fy.toFixed(2) + 'px,0) rotate(' + (d.rot + ft).toFixed(2) + 'deg)';
          if (tf !== d.last) { d.el.style.transform = tf; d.last = tf; }
        }
      }
      function readColors() {
        var cs = getComputedStyle(document.documentElement);
        function g(n) { return cs.getPropertyValue(n).trim(); }
        colors = { a: g('--curve-a'), b: g('--curve-b'), c: g('--curve-c'), dot: g('--curve-dot') };
        lastDark = isDark();
      }
      function resize() {
        W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
        dpr = Math.min(1, 1600 / Math.max(W, H));
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        cv.style.width = W + 'px'; cv.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      }
      function draw(t) {
        if (!colors) readColors();
        if (lastDark !== isDark()) readColors();
        var narrow = W < 700;
        var dark = lastDark;
        ctx.clearRect(0, 0, W, H);
        var unit = Math.min(W, H);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        var N = narrow ? 10 : 15;
        var top = H * 0.035, bottom = H * 0.965;
        var step = Math.max(5, W / 240);
        var accentIndex = Math.floor(N * 0.68);
        var strength = dark ? 1.12 : 1;
        for (var i = 0; i < N; i++) {
          var u = N > 1 ? i / (N - 1) : 0.5;
          var yBase = top + u * (bottom - top);
          var env = 0.52 + 0.48 * Math.sin(Math.PI * u);
          var amp = unit * (narrow ? 0.042 : 0.047) * env;
          var k = 0.0105 + 0.0022 * Math.sin(i * 1.37);
          var omega = 0.16 + 0.05 * Math.sin(i * 1.77 + 0.5);
          var phase = i * 0.69 + 0.4 * Math.sin(i * 0.8);
          var isAccent = i === accentIndex;
          var alpha = (0.082 + 0.105 * env) * strength * (isAccent ? 0.92 : 1);
          ctx.globalAlpha = Math.max(0.04, Math.min(0.27, alpha));
          ctx.strokeStyle = isAccent ? colors.b : colors.a;
          ctx.lineWidth = isAccent ? 1.15 : 1;
          ctx.beginPath();
          for (var x = -step; x <= W + step; x += step) {
            var y = yBase + amp * Math.sin(k * x + phase - omega * t) +
              amp * 0.36 * Math.sin(2.1 * k * x - phase * 0.7 + omega * 0.6 * t);
            if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (!reduce) driftFormulas(t);
      }
      var raf = 0, start = 0, last = 0;
      function frame(ts) {
        if (!start) start = ts;
        if (ts - last >= 48) {
          draw((ts - start) / 1000);
          last = ts;
        }
        raf = requestAnimationFrame(frame);
      }
      function redraw() {
        readColors();
        draw(start ? (performance.now() - start) / 1000 : 0);
      }
      resize(); readColors(); draw(0);
      var themeToggle = document.getElementById('themeToggle');
      if (themeToggle) themeToggle.addEventListener('click', redraw);
      window.addEventListener('resize', function () { resize(); redraw(); });
      if (!reduce) raf = requestAnimationFrame(frame);
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
        } else if (!reduce && !raf) {
          last = 0; raf = requestAnimationFrame(frame);
        }
      });
    })();
