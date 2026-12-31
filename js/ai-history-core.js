/* AI 会话历史核心（v1–v6 读取/升级/严格校验、请求投影与事件追加）。
   这是无 DOM 的纯数据层；IndexedDB/localStorage 存储仍在主脚本，所有外部符号由 create(env) 注入。 */
(function () {
  'use strict';

  function create(env) {
    var AI_HISTORY_SURFACE_TYPES = env.AI_HISTORY_SURFACE_TYPES;
    var AI_MAX_TOKENS = env.AI_MAX_TOKENS;
    var AI_PROVIDER = env.AI_PROVIDER;
    var AI_SYSTEM_SECTION_NAME = env.AI_SYSTEM_SECTION_NAME;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var askAnswersFromResultText = env.askAnswersFromResultText;
    var askQuestionsFromArguments = env.askQuestionsFromArguments;
    var getAiEffort = env.getAiEffort;
    var getAiModel = env.getAiModel;
    var newId = env.newId;
    var normalizeMessageTime = env.normalizeMessageTime;
    var normalizeStoredUsage = env.normalizeStoredUsage;
    var normalizeStoredUsageV5 = env.normalizeStoredUsageV5;
    var normalizeUsageFromResult = env.normalizeUsageFromResult;
    var questionAnswerCopyText = env.questionAnswerCopyText;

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

    return {
      isHistoryObject: isHistoryObject,
      normalizeLlmFailure: normalizeLlmFailure,
      normalizeTurnEndCancelCause: normalizeTurnEndCancelCause,
      normalizeTurnEndReason: normalizeTurnEndReason,
      normalizeLegacyConversationEvents: normalizeLegacyConversationEvents,
      upgradeLegacyConversationEvents: upgradeLegacyConversationEvents,
      historyBlockText: historyBlockText,
      historySystemText: historySystemText,
      historyUserText: historyUserText,
      historySystemSectionSummary: historySystemSectionSummary,
      modelSwitchRouteLabel: modelSwitchRouteLabel,
      buildModelSwitchNotice: buildModelSwitchNotice,
      historyContextInjection: historyContextInjection,
      historyAssistantParts: historyAssistantParts,
      historyTiming: historyTiming,
      normalizeHistoryFinishReason: normalizeHistoryFinishReason,
      historyFinishReasonKind: historyFinishReasonKind,
      historySystemPrompt: historySystemPrompt,
      normalizeReplayState: normalizeReplayState,
      replayStateFromResult: replayStateFromResult,
      captureStreamMetadata: captureStreamMetadata,
      replayStateFromStreamMeta: replayStateFromStreamMeta,
      createAssistantHistoryData: createAssistantHistoryData,
      historyRequestConfig: historyRequestConfig,
      normalizeHistoryContentBlocks: normalizeHistoryContentBlocks,
      normalizeHistoryTextBlocks: normalizeHistoryTextBlocks,
      normalizeV5UserMessage: normalizeV5UserMessage,
      normalizeV5SystemMessage: normalizeV5SystemMessage,
      normalizeV5AssistantData: normalizeV5AssistantData,
      normalizeV5RequestHeader: normalizeV5RequestHeader,
      normalizeV5RequestContext: normalizeV5RequestContext,
      normalizeV5ModelSelection: normalizeV5ModelSelection,
      normalizeV5Retry: normalizeV5Retry,
      normalizeConversationEventsV5: normalizeConversationEventsV5,
      upgradeV5UsageToV6: upgradeV5UsageToV6,
      upgradeV5ProviderToV6: upgradeV5ProviderToV6,
      upgradeV5SystemSourceToV6: upgradeV5SystemSourceToV6,
      upgradeV5EventsToV6: upgradeV5EventsToV6,
      normalizeV6UserMessage: normalizeV6UserMessage,
      normalizeV6SystemMessage: normalizeV6SystemMessage,
      normalizeV6AssistantData: normalizeV6AssistantData,
      normalizeV6RequestHeader: normalizeV6RequestHeader,
      normalizeV6ToolCall: normalizeV6ToolCall,
      normalizeV6ToolResult: normalizeV6ToolResult,
      normalizeV6Retry: normalizeV6Retry,
      normalizeConversationEvents: normalizeConversationEvents,
      deriveMessagesFromEvents: deriveMessagesFromEvents,
      buildRequestHistoryFromMessages: buildRequestHistoryFromMessages,
      appendConversationEvent: appendConversationEvent,
      nextConversationTurn: nextConversationTurn
    };
  }

  window.ZBAIHistoryCore = { create: create };
})();
