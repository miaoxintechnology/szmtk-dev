/* AI 轨迹双视图：事件投影、时间线、轨迹表、五页签检查器与 JSON 树。
   视图状态封装在此模块；会话/模型、偏好、历史核心与 DOM 节点由 create(env) 注入。
   移动端遮罩必须挂在 .app 内，与详情卡片共享层叠上下文（见 agent.js 中的同源规则维护说明）。 */
(function () {
  'use strict';

  function create(env) {
    var state = {
      conversationId: null,
      renderCount: 0,
      lastRenderedTurnCount: 0,
      search: '',
      collapsedTurns: Object.create(null),
      selectedRowId: null,
      inspectorTab: 'overview',
      jsonTreeUid: 0,
      loadObserver: null
    };
    var AI_TRAJECTORY_TURN_BATCH = env.AI_TRAJECTORY_TURN_BATCH;
    var TRAJECTORY_JSON_CHILD_BATCH = env.TRAJECTORY_JSON_CHILD_BATCH;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var DEFAULT_AI_REASONING_EFFORT = env.DEFAULT_AI_REASONING_EFFORT;
    var aiPreferences = env.aiPreferences;
    var appShell = env.appShell;
    var assistantMarkdown = env.assistantMarkdown;
    var conversationScroll = env.conversationScroll;
    var enhanceLazyMedia = env.enhanceLazyMedia;
    var formatCompactDuration = env.formatCompactDuration;
    var formatCompactTokens = env.formatCompactTokens;
    var formatExactTokens = env.formatExactTokens;
    var formatTokensPerSecond = env.formatTokensPerSecond;
    var getActiveConversation = env.getActiveConversation;
    var getAiEffort = env.getAiEffort;
    var getAiModel = env.getAiModel;
    var historyAssistantParts = env.historyAssistantParts;
    var historyBlockText = env.historyBlockText;
    var historyRequestConfig = env.historyRequestConfig;
    var historySystemText = env.historySystemText;
    var historyTiming = env.historyTiming;
    var historyUserText = env.historyUserText;
    var isHistoryObject = env.isHistoryObject;
    var isImeComposing = env.isImeComposing;
    var refreshStickyDisclosures = env.refreshStickyDisclosures;
    var saveAiPreferences = env.saveAiPreferences;
    var trajectoryView = env.trajectoryView;
    var updateBackToBottomButton = env.updateBackToBottomButton;
    var usageTotalTokens = env.usageTotalTokens;

    function syncTrajectoryConversation(conversation) {
      if (!conversation || state.conversationId === conversation.id) return;
      state.conversationId = conversation.id;
      state.renderCount = 0;
      state.lastRenderedTurnCount = 0;
      state.search = '';
      state.collapsedTurns = Object.create(null);
      state.selectedRowId = null;
      state.inspectorTab = 'overview';
    }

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

    function formatTrajectoryToolPreview(name, argsRaw, resultText, status) {
      var head = String(name || 'tool');
      var args = String(argsRaw == null ? '' : argsRaw).replace(/\s+/g, ' ').trim();
      if (args) head += ' · ' + (args.length > 160 ? args.slice(0, 160) + '…' : args);
      if (status === 'pending') return head;
      var result = String(resultText == null ? '' : resultText).replace(/\s+/g, ' ').trim();
      if (!result) result = status === 'error' ? '失败' : '（无输出）';
      else if (result.length > 160) result = result.slice(0, 160) + '…';
      return head + ' → ' + result;
    }

    function trajectoryToolStatusLabel(status) {
      return status === 'pending' ? '进行中' : (status === 'error' ? '失败' : (status === 'missing' ? '无调用记录' : '已完成'));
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
          var assistantToolCalls = [];
          (assistantParts.toolCalls || []).forEach(function (callBlock) {
            if (!callBlock || typeof callBlock.name !== 'string' || !callBlock.name) return;
            var blockCallId = typeof callBlock.id === 'string' ? callBlock.id : '';
            if (!blockCallId) return;
            var blockArgs = typeof callBlock.arguments === 'string'
              ? callBlock.arguments
              : JSON.stringify(callBlock.arguments == null ? {} : callBlock.arguments, null, 2);
            assistantToolCalls.push({ callId: blockCallId, name: callBlock.name, argsRaw: blockArgs });
          });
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
          var assistantPreviewText = assistantParts.content.trim() ? assistantParts.content : assistantParts.reasoning;
          if (!String(assistantPreviewText || '').trim() && assistantToolCalls.length) assistantPreviewText = '工具调用';
          addRow(turn, {
            kind: 'assistant', tag: '助手', title: isFinal ? '助手回答' : '助手回答（失败尝试）',
            preview: trajectoryPreview(assistantPreviewText),
            detail: assistantParts.content, reasoning: assistantParts.reasoning, output: assistantParts.content,
            toolCalls: assistantToolCalls,
            detailMeta: usage ? trajectoryUsageMeta(usage) : '',
            time: event.time, metric: assistantMetric.join(' · '), usage: usage || null,
            reasoningMs: reasoningMs, decodeMs: decodeMs, durationMs: assistantDuration,
            stepNumber: data.step, countsAsStep: true, attempt: !isFinal,
            interrupted: data.interrupted === true
          }, event);
          // DSH 的助手节点保留本次 message.content 的完整 blocks（含 tool-call）；每个
          // tool-call 紧跟助手行生成独立工具记录，后续 tool/call、tool/result 只补充该记录。
          assistantToolCalls.forEach(function (callBlock) {
            var blockToolKey = turn.turn + ':' + callBlock.callId;
            if (pendingTools[blockToolKey]) return;
            pendingTools[blockToolKey] = addRow(turn, {
              kind: 'tool', tag: '工具', title: '工具调用 · ' + callBlock.name,
              preview: formatTrajectoryToolPreview(callBlock.name, callBlock.argsRaw, '', 'pending'),
              detail: callBlock.argsRaw, inputDetail: callBlock.argsRaw, outputDetail: '',
              resultText: '', time: event.time, metric: '进行中',
              toolName: callBlock.name, toolCallId: callBlock.callId,
              toolStatus: 'pending', durationMs: null, countsAsStep: true, fromAssistantBlock: true
            }, event);
          });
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
            var callToolRow = pendingTools[toolKey];
            if (!callToolRow) {
              callToolRow = addRow(turn, {
                kind: 'tool', tag: '工具', title: '工具调用 · ' + toolName,
                preview: '', detail: toolInputText, inputDetail: toolInputText, outputDetail: '',
                resultText: '', time: event.time, metric: '进行中', toolName: toolName, toolCallId: toolCallId,
                toolStatus: 'pending', durationMs: null, countsAsStep: true
              }, event);
            }
            pendingTools[toolKey] = callToolRow;
            callToolRow.title = '工具调用 · ' + toolName;
            callToolRow.time = event.time;
            callToolRow.eventType = 'tool/call';
            callToolRow.eventSeq = event.seq;
            callToolRow.eventTime = event.time;
            callToolRow.eventData = data || {};
            callToolRow.toolName = toolName;
            callToolRow.toolCallId = toolCallId;
            callToolRow.inputDetail = toolInputText;
            callToolRow.outputDetail = callToolRow.outputDetail || '';
            callToolRow.resultText = callToolRow.resultText || '';
            callToolRow.detail = [toolInputText, callToolRow.resultText || callToolRow.toolErrorText].filter(function (part) { return !!part; }).join('\n\n');
            callToolRow.toolStatus = 'pending';
            callToolRow.metric = '进行中';
            callToolRow.countsAsStep = true;
            callToolRow.preview = formatTrajectoryToolPreview(toolName, toolInputText, '', 'pending');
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
                kind: 'tool', tag: '工具', title: '工具调用 · ' + toolName,
                preview: '', detail: '', inputDetail: '', outputDetail: '',
                time: event.time, metric: '', toolName: toolName, toolCallId: toolCallId
              }, event);
            }
            toolRow.resultText = toolOutputText;
            var toolIsError = toolResultMessage ? toolResultMessage.isError === true : !!(data.error || data.isError);
            var toolErrorText = '';
            if (toolIsError) {
              var toolError = data.error || (toolResultMessage && toolResultMessage.error) || {};
              var toolErrorParts = [];
              if (toolError.name) toolErrorParts.push(String(toolError.name));
              if (toolError.code) toolErrorParts.push(String(toolError.code));
              toolErrorText = toolErrorParts.join(' · ') || 'error';
              toolRow.toolErrorName = toolError.name ? String(toolError.name) : '';
              toolRow.toolErrorCode = toolError.code ? String(toolError.code) : '';
              toolRow.toolErrorText = toolErrorText;
            }
            toolRow.toolStatus = toolIsError ? 'error' : 'done';
            toolRow.status = toolRow.toolStatus;
            toolRow.resultEventTime = toolEndTime;
            toolRow.resultEventSeq = event.seq;
            toolRow.resultEventData = data;
            toolRow.inputDetail = toolRow.inputDetail || '';
            toolRow.outputDetail = toolOutputText;
            toolRow.preview = formatTrajectoryToolPreview(toolName, toolRow.inputDetail, toolOutputText || toolErrorText, toolRow.toolStatus);
            toolRow.detail = [toolRow.inputDetail, toolOutputText || toolErrorText].filter(function (part) { return !!part; }).join('\n\n');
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
        // 轨迹中的“步”按实际动作计数：一次模型输出行 + 每次工具调用行都各占一步。
        // 工具结果合并回所属 tool/call 行，不重复计步；助手的失败尝试仍是独立记录。
        var displayStep = 0;
        turn.rows.forEach(function (row) {
        if (row.countsAsStep !== true) return;
          displayStep += 1;
          row.stepNumber = displayStep;
        });
        turn.stepCount = displayStep;
        turn.rows.forEach(function (row) {
          if (row.kind !== 'assistant' || !Array.isArray(row.toolCalls)) return;
          row.toolCalls.forEach(function (callBlock) {
            var linkedTool = pendingTools[turn.turn + ':' + callBlock.callId];
            callBlock.toolRowId = linkedTool ? linkedTool.id : null;
            callBlock.toolStatus = linkedTool ? linkedTool.toolStatus : 'missing';
          });
        });
      });
      turns.statusLabel = statusLabel;
      return turns;
    }

    function trajectoryRowMatches(row, query) {
      if (!query) return true;
      var searchable = [row.tag, row.title, row.preview, row.detail, row.reasoning || '', row.metric, row.detailMeta || ''];
      searchable.push(row.errorCode || '', row.toolErrorCode || '', row.toolErrorName || '', row.toolCallId || '', row.toolName || '');
      (row.toolCalls || []).forEach(function (callBlock) { searchable.push(callBlock.name, callBlock.argsRaw); });
      return searchable.join(' ').toLowerCase().indexOf(query) >= 0;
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
      state.collapsedTurns[turnNumber] = !!collapsed;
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
      state.selectedRowId = state.selectedRowId === rowId ? null : rowId;
      state.inspectorTab = 'overview';
      renderTrajectoryView(conversation);
    }

    function openTrajectoryToolCall(rowId) {
      var conversation = getActiveConversation();
      if (!conversation || !rowId) return;
      state.selectedRowId = rowId;
      state.inspectorTab = 'overview';
      renderTrajectoryView(conversation);
      var target = findTrajectoryRowButton(rowId);
      if (target) target.focus({ preventScroll: true });
    }

    function setTrajectoryInspectorTab(tab) {
      var valid = false;
      TRAJECTORY_INSPECTOR_TABS.forEach(function (item) { if (item.id === tab) valid = true; });
      if (!valid) return;
      var conversation = getActiveConversation();
      if (!conversation) return;
      state.inspectorTab = tab;
      renderTrajectoryView(conversation);
    }

    function closeTrajectoryInspector(restoreFocus) {
      var previousId = state.selectedRowId;
      if (!previousId) return;
      var conversation = getActiveConversation();
      state.selectedRowId = null;
      state.inspectorTab = 'overview';
      if (!conversation) return;
      renderTrajectoryView(conversation);
      if (restoreFocus !== false) {
        var target = findTrajectoryRowButton(previousId);
        if (target) target.focus({ preventScroll: true });
      }
    }

    document.addEventListener('keydown', function (event) {
      if (isImeComposing(event)) return;
      if (event.key !== 'Escape' || !state.selectedRowId || !trajectoryView || trajectoryView.hidden || !env.isTrajectoryActive()) return;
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
        var groupId = 'trajectory-json-group-' + (++state.jsonTreeUid);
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
      // 纯样式挂钩：工具记录的标题使用等宽工具名排版，不改变选择、内容或行为。
      inspector.classList.add('is-' + selectedRow.kind);
      inspector.setAttribute('data-trajectory-kind', selectedRow.kind);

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
      var selectedTab = state.inspectorTab;
      var validTab = false;
      TRAJECTORY_INSPECTOR_TABS.forEach(function (item) { if (item.id === selectedTab) validTab = true; });
      if (!validTab) selectedTab = state.inspectorTab = 'overview';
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
        if (appendAssistantToolCalls(prefix)) hasContent = true;
        if (!hasContent) {
          appendSectionLabel(prefix);
          appendPre('（无内容）');
        }
      }
      function appendAssistantToolCalls(prefix) {
        var calls = Array.isArray(selectedRow.toolCalls) ? selectedRow.toolCalls : [];
        if (!calls.length) return false;
        appendSectionLabel(prefix + ' · 工具调用（' + calls.length + '）');
        var list = document.createElement('div');
        list.className = 'trajectory-assistant-tool-calls';
        calls.forEach(function (callBlock) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'trajectory-assistant-tool-call';
          button.setAttribute('data-trajectory-open-call', callBlock.callId || '');
          if (callBlock.toolRowId) button.setAttribute('data-trajectory-tool-row-id', callBlock.toolRowId);
          button.setAttribute('aria-label', '打开工具调用 ' + (callBlock.name || 'tool') + ' 的记录');
          button.title = '打开工具调用记录';
          var name = document.createElement('span');
          name.className = 'trajectory-assistant-tool-call-name';
          name.textContent = callBlock.name || 'tool';
          var args = document.createElement('span');
          args.className = 'trajectory-assistant-tool-call-args';
          args.textContent = callBlock.argsRaw || '（无参数）';
          var status = document.createElement('span');
          status.className = 'trajectory-assistant-tool-call-status is-' + (callBlock.toolStatus || 'missing');
          status.textContent = trajectoryToolStatusLabel(callBlock.toolStatus);
          button.appendChild(name);
          button.appendChild(args);
          button.appendChild(status);
          if (callBlock.toolRowId) {
            button.addEventListener('click', function () { openTrajectoryToolCall(callBlock.toolRowId); });
          } else {
            button.disabled = true;
          }
          list.appendChild(button);
        });
        panel.appendChild(list);
        return true;
      }
      function appendAssistantRawText() {
        // “原始”直接拿落盘 message.content 的块数组，不拿 selectedRow.reasoning/output 拼。
        // 后两者是给渲染和分组用的：同一类块会被合并，块与块的原始先后会丢。只有很旧的
        // 行没有 eventData 时才退回那两个字段。
        var blocks = selectedRow.eventData && selectedRow.eventData.message && selectedRow.eventData.message.content;
        var hasContent = false;
        if (Array.isArray(blocks)) {
          blocks.forEach(function (block) {
            if (!block) return;
            if ((block.type === 'reasoning' || block.type === 'text') && typeof block.text === 'string' && block.text) {
              appendSectionLabel('未渲染纯文本 · ' + (block.type === 'reasoning' ? '思考' : '输出'));
              appendPre(block.text, 'trajectory-inspector-raw-text');
              hasContent = true;
            } else if (block.type === 'tool-call') {
              appendSectionLabel('未渲染纯文本 · 工具调用 · ' + String(block.name || 'tool'));
              appendPre(
                '工具：' + String(block.name || '') + '\n调用 ID：' + String(block.id || '') +
                '\n参数：\n' + String(block.arguments == null ? '' : block.arguments),
                'trajectory-inspector-raw-text'
              );
              hasContent = true;
            }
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
        if (!hasContent && Array.isArray(selectedRow.toolCalls)) {
          selectedRow.toolCalls.forEach(function (callBlock) {
            appendSectionLabel('未渲染纯文本 · 工具调用 · ' + String(callBlock.name || 'tool'));
            appendPre(
              '工具：' + String(callBlock.name || '') + '\n调用 ID：' + String(callBlock.callId || '') +
              '\n参数：\n' + String(callBlock.argsRaw == null ? '' : callBlock.argsRaw),
              'trajectory-inspector-raw-text'
            );
            hasContent = true;
          });
        }
        if (!hasContent) {
          appendSectionLabel('未渲染纯文本');
          appendPre('（无内容）', 'trajectory-inspector-raw-text');
        }
      }
      function toolResultDisplay(row) {
        if (row.toolStatus === 'pending') return '工具尚未返回结果。';
        var text = row.outputDetail || row.resultText || '';
        if (text) return text;
        if (row.toolErrorText) return row.toolErrorText;
        return row.toolStatus === 'error' ? '工具执行失败。' : '（无输出）';
      }
      function appendToolContent(prefix) {
        appendSectionLabel(prefix + ' · 输入（参数）');
        appendPre(selectedRow.inputDetail || '（空参数）');
        appendSectionLabel(prefix + ' · 结果');
        appendPre(toolResultDisplay(selectedRow));
        if (selectedRow.toolErrorCode) {
          var errorNote = document.createElement('p');
          errorNote.className = 'trajectory-inspector-note trajectory-tool-error';
          errorNote.textContent = '错误：' + [selectedRow.toolErrorName, selectedRow.toolErrorCode].filter(Boolean).join(' · ');
          panel.appendChild(errorNote);
        }
      }
      function appendToolRawText() {
        appendSectionLabel('未渲染纯文本 · 输入（参数）');
        appendPre(selectedRow.inputDetail || '（空参数）', 'trajectory-inspector-raw-text');
        appendSectionLabel('未渲染纯文本 · 结果');
        appendPre(toolResultDisplay(selectedRow), 'trajectory-inspector-raw-text');
      }

      if (selectedTab === 'overview') {
        var facts = document.createElement('dl');
        facts.className = 'trajectory-inspector-facts';
        appendTrajectoryFact(facts, '轮次', '第 ' + selectedRow.turnNumber + ' 轮');
        if (selectedRow.stepNumber !== null) appendTrajectoryFact(facts, '步骤', '#' + selectedRow.stepNumber);
        if (selectedRow.kind === 'tool') {
          appendTrajectoryFact(facts, '工具', selectedRow.toolName);
          appendTrajectoryFact(facts, '调用 ID', selectedRow.toolCallId);
          appendTrajectoryFact(facts, '工具状态', trajectoryToolStatusLabel(selectedRow.toolStatus));
        }
        if (selectedRow.interrupted) appendTrajectoryFact(facts, '状态', '已停止');
        if (selectedRow.errorCode || selectedRow.toolErrorCode) appendTrajectoryFact(facts, '错误代码', selectedRow.errorCode || selectedRow.toolErrorCode);
        if (selectedRow.kind === 'assistant') {
          if (Array.isArray(selectedRow.toolCalls) && selectedRow.toolCalls.length) appendTrajectoryFact(facts, '工具调用', selectedRow.toolCalls.length + ' 次');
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
        else if (selectedRow.kind === 'tool') appendToolContent('内容预览');
        else {
          appendSectionLabel('内容预览');
          appendPre(selectedRow.detail || '（无内容）');
        }
      } else if (selectedTab === 'content') {
        if (selectedRow.kind === 'assistant') appendAssistantContent('完整内容 · 渲染显示');
        else if (selectedRow.kind === 'tool') appendToolContent('完整内容');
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
        else if (selectedRow.kind === 'tool') appendToolRawText();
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
      if (state.loadObserver) {
        state.loadObserver.disconnect();
        state.loadObserver = null;
      }
    }

    function loadEarlierTrajectoryPage(conversation) {
      if (!conversation || !conversationScroll) return;
      var previousHeight = conversationScroll.scrollHeight;
      var previousTop = conversationScroll.scrollTop;
      state.renderCount += AI_TRAJECTORY_TURN_BATCH;
      renderTrajectoryView(conversation);
      // 更早的轮次插在原内容上方：用新增高度补偿 scrollTop，保持用户正在看的记录不跳动。
      conversationScroll.scrollTop = previousTop + Math.max(0, conversationScroll.scrollHeight - previousHeight);
      updateBackToBottomButton();
    }

    function observeTrajectoryLoadMore(button, conversation) {
      disconnectTrajectoryLoadObserver();
      if (!button || typeof IntersectionObserver !== 'function' || !conversationScroll) return;
      state.loadObserver = new IntersectionObserver(function (entries) {
        if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
        loadEarlierTrajectoryPage(conversation);
      }, { root: conversationScroll, rootMargin: '240px 0px 0px 0px' });
      state.loadObserver.observe(button);
    }

    function appendTrajectoryLoadMore(conversation, renderedTurns, totalTurns) {
      var remaining = Math.max(0, totalTurns - renderedTurns);
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'trajectory-load-more';
      button.textContent = '加载更早轨迹（还有 ' + remaining + ' 轮）';
      button.setAttribute('aria-label', '加载更早轨迹，还有 ' + remaining + ' 轮');
      button.addEventListener('click', function () { loadEarlierTrajectoryPage(conversation); });
      // 历史从底部（最新一轮）开始展示；未加载的更早轮次只放在列表最前面的加载行。
      trajectoryView.insertBefore(button, trajectoryView.children[1] || null);
      observeTrajectoryLoadMore(button, conversation);
    }

    function renderTrajectoryView(conversation) {
      if (!trajectoryView || !conversation) return;
      var activeElement = document.activeElement;
      var activeInput = activeElement && activeElement.id === 'trajectorySearchInput';
      var searchPosition = activeInput ? activeElement.selectionStart : null;
      var restoreToken = activeElement && activeElement.getAttribute ? activeElement.getAttribute('data-trajectory-focus-restore') : null;
      var query = state.search.trim().toLowerCase();
      var allTurns = buildTrajectoryTurns(conversation);
      var totalTurns = allTurns.length;
      // 已经渲染的尾部窗口不能因为新来一轮就把窗口顶端挤掉：新增轮次时同步扩大
      // 已加载窗口，保留原来的前缀，只从底部追加新记录。
      if (state.lastRenderedTurnCount > 0 && totalTurns > state.lastRenderedTurnCount && state.renderCount > 0) {
        state.renderCount += totalTurns - state.lastRenderedTurnCount;
      }
      state.lastRenderedTurnCount = totalTurns;
      var visible = [];
      var selectedRow = null;
      allTurns.forEach(function (turn) {
        var rows = turn.rows.filter(function (row) {
          return trajectoryRowMatches(row, query);
        });
        if (query && rows.length === 0) return;
        rows.forEach(function (row) { if (row.id === state.selectedRowId) selectedRow = row; });
        visible.push({ turn: turn, rows: rows });
      });
      if (state.selectedRowId && !selectedRow) {
        state.selectedRowId = null;
        state.inspectorTab = 'overview';
      }
      var visibleStepCount = 0;
      visible.forEach(function (entry) {
        entry.rows.forEach(function (row) { if (row.countsAsStep === true) visibleStepCount += 1; });
      });
      var totalVisibleTurns = visible.length;
      if (state.renderCount <= 0) {
        state.renderCount = Math.min(totalVisibleTurns, AI_TRAJECTORY_TURN_BATCH);
      }
      var renderLimit = Math.max(0, Math.min(totalVisibleTurns, state.renderCount));
      if (selectedRow) {
        var selectedEntryIndex = -1;
        for (var selectedIndex = 0; selectedIndex < visible.length; selectedIndex++) {
          if (visible[selectedIndex].rows.indexOf(selectedRow) !== -1) { selectedEntryIndex = selectedIndex; break; }
        }
        // 尾部分页按“离末尾多少轮”计数；选中的旧记录必须包含在窗口内，
        // 所以要覆盖从选中轮次到末尾的整段，而不是截到选中索引为止。
        var selectedTailCount = selectedEntryIndex >= 0 ? totalVisibleTurns - selectedEntryIndex : 0;
        if (selectedTailCount > renderLimit) state.renderCount = selectedTailCount;
      }
      renderLimit = Math.max(0, Math.min(totalVisibleTurns, state.renderCount));
      // 一旦包含最早一轮（含短会话首页即全量），以后新增轮次也一直保持全量尾部跟随。
      // 搜索结果临时全量不改变完整列表的加载量，清空搜索仍按原来的尾部分页窗口。
      if (!query && renderLimit >= totalVisibleTurns && totalVisibleTurns > 0) state.renderCount = Number.MAX_SAFE_INTEGER;
      var renderStart = Math.max(0, totalVisibleTurns - renderLimit);
      var renderedVisible = visible.slice(renderStart);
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
      searchInput.value = state.search;
      var searchComposing = false;
      searchInput.addEventListener('compositionstart', function () { searchComposing = true; });
      searchInput.addEventListener('compositionend', function () {
        searchComposing = false;
        state.search = searchInput.value;
        renderTrajectoryView(conversation);
      });
      searchInput.addEventListener('input', function (event) {
        // This view rebuilds the input on search. Doing that for every pinyin keystroke aborts
        // the IME session, so filter only after compositionend commits the candidate text.
        if (searchComposing || isImeComposing(event)) return;
        state.search = searchInput.value;
        renderTrajectoryView(conversation);
      });
      searchInput.addEventListener('keydown', function (event) {
        if (isImeComposing(event)) return;
        if (event.key !== 'Escape' || !state.search) return;
        event.preventDefault();
        event.stopPropagation();
        state.search = '';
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
        cell.setAttribute('aria-pressed', state.selectedRowId === row.id ? 'true' : 'false');
        cell.setAttribute('aria-controls', 'trajectoryInspector');
        var tooltip = (row.stepNumber !== null ? '第 ' + row.stepNumber + ' 步 · ' : '') + row.title;
        if (row.metric) tooltip += '\n' + row.metric;
        if (typeof row.durationMs === 'number') tooltip += '\n耗时 ' + formatTrajectoryDuration(row.durationMs);
        if (actualTime && row.stepNumber !== null) tooltip += '\n实际时间：块宽按记录耗时，等宽保留可见下限；同刻记录已错开';
        cell.title = tooltip;
        cell.setAttribute('aria-label', (row.stepNumber !== null ? '第 ' + row.stepNumber + ' 步，' : '') + row.title + '，' + row.tag + (row.metric ? '，' + row.metric : '') + '；点击查看记录');
        cell.addEventListener('click', function () {
          if (state.collapsedTurns[timelineTurn.turn]) state.collapsedTurns[timelineTurn.turn] = false;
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
      // CSS 以手记卡布局展示行；显式保留表格语义，供读屏与键盘用户识别。
      table.setAttribute('role', 'table');
      renderedVisible.forEach(function (entry) {
        var turn = entry.turn;
        var collapsed = !!state.collapsedTurns[turn.turn];
        var group = document.createElement('tbody');
        group.className = 'trajectory-turn' + (collapsed ? ' is-collapsed' : '') + (turn.status === 'error' ? ' is-error-turn' : '');
        group.setAttribute('role', 'rowgroup');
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
          summaryRow.setAttribute('role', 'row');
          var summaryEvent = document.createElement('td');
          summaryEvent.className = 'trajectory-event-cell';
          summaryEvent.setAttribute('role', 'cell');
          appendTurnLabel(summaryEvent, false);
          var summaryContent = document.createElement('td');
          summaryContent.className = 'trajectory-content-cell';
          summaryContent.setAttribute('role', 'cell');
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
          var selected = state.selectedRowId === row.id;
          var rowEl = document.createElement('tr');
          rowEl.className = 'trajectory-row is-' + row.kind + (rowIndex === 0 ? ' is-turn-start' : '') + (rowIndex === entry.rows.length - 1 ? ' is-turn-end' : '');
          rowEl.setAttribute('role', 'row');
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
          eventCell.setAttribute('role', 'cell');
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
          contentCell.setAttribute('role', 'cell');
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
        // 遮罩必须和详情卡片在同一个层叠上下文：`.app` 自带 z-index:1，
        // 曾把遮罩挂到 body 后，它反而压在 `.app` 内的 z-index:74 卡片之上，
        // 手机端点卡片任何位置都会命中遮罩并关闭。
        (appShell || document.body).appendChild(inspectorShield);
        document.body.classList.add('trajectory-inspector-open');
        stage.appendChild(renderTrajectoryInspector(conversation, allTurns, selectedRow));
      }
      trajectoryView.appendChild(stage);
      if (renderLimit < totalVisibleTurns) appendTrajectoryLoadMore(conversation, renderLimit, totalVisibleTurns);
      updateTrajectoryCollapseButton();
      restoreFocus();
      refreshStickyDisclosures();
    }

    return {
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
      showAll: function () { state.renderCount = Number.MAX_SAFE_INTEGER; }
    };
  }

  window.ZBAITrajectory = { create: create };
})();
