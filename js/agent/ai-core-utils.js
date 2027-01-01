/* AI 基础工具：ID/标题/相对时间/时钟、usage 归一/总量、模型与思考档位、偏好读写。 */
(function () {
  'use strict';
  function create(env) {
    var isHistoryObject = function (value) { return env.isHistoryObject(value); };
    var AI_FONT_SIZE_DEFAULT = env.AI_FONT_SIZE_DEFAULT;
    var AI_FONT_SIZE_MAX = env.AI_FONT_SIZE_MAX;
    var AI_FONT_SIZE_MIN = env.AI_FONT_SIZE_MIN;
    var AI_MODELS = env.AI_MODELS;
    var AI_PREFERENCES_KEY = env.AI_PREFERENCES_KEY;
    var AI_REASONING_EFFORTS = env.AI_REASONING_EFFORTS;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var SIDEBAR_WIDTH_DEFAULT = env.SIDEBAR_WIDTH_DEFAULT;
    var SIDEBAR_WIDTH_MAX = env.SIDEBAR_WIDTH_MAX;
    var SIDEBAR_WIDTH_MIN = env.SIDEBAR_WIDTH_MIN;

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
          model: env.getAiPreferences().model,
          reasoningEffort: env.getAiPreferences().reasoningEffort,
          theme: env.getAiPreferences().theme,
          sidebarCollapsed: env.getAiPreferences().sidebarCollapsed === true,
          sidebarWidth: (typeof env.getAiPreferences().sidebarWidth === 'number' && Number.isFinite(env.getAiPreferences().sidebarWidth))
            ? Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(env.getAiPreferences().sidebarWidth)))
            : SIDEBAR_WIDTH_DEFAULT,
          fontSize: (typeof env.getAiPreferences().fontSize === 'number' && Number.isFinite(env.getAiPreferences().fontSize))
            ? Math.min(AI_FONT_SIZE_MAX, Math.max(AI_FONT_SIZE_MIN, Math.round(env.getAiPreferences().fontSize)))
            : AI_FONT_SIZE_DEFAULT,
          trajectoryUseActualTime: env.getAiPreferences().trajectoryUseActualTime === true,
          conversationContentWidth: (typeof env.getAiPreferences().conversationContentWidth === 'number' && Number.isFinite(env.getAiPreferences().conversationContentWidth) && env.getAiPreferences().conversationContentWidth > 0)
            ? env.getAiPreferences().conversationContentWidth
            : null
        }));
      } catch (error) {}
    }

    return {
      newId: newId,
      makeTitle: makeTitle,
      formatRelativeTime: formatRelativeTime,
      formatMessageClock: formatMessageClock,
      normalizeMessageTime: normalizeMessageTime,
      normalizeStoredMessage: normalizeStoredMessage,
      normalizeTokenCount: normalizeTokenCount,
      normalizeStoredUsageV5: normalizeStoredUsageV5,
      normalizeStoredUsage: normalizeStoredUsage,
      normalizeUsageFromResult: normalizeUsageFromResult,
      usageTotalTokens: usageTotalTokens,
      getAiModel: getAiModel,
      getAiEffort: getAiEffort,
      readAiPreferences: readAiPreferences,
      saveAiPreferences: saveAiPreferences
    };
  }
  window.ZBAICoreUtils = { create: create };
})();
