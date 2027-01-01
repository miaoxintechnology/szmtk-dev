/* AI 生成循环：模型流式调用、重试/超时、停止、工具调用执行与同轮多 step 推进、历史落盘。 */
(function () {
  'use strict';
  function create(env) {
    var AI_MAX_TOOL_STEPS = env.AI_MAX_TOOL_STEPS;
    var AI_PROVIDER = env.AI_PROVIDER;
    var AI_RETRYABLE_CODES = env.AI_RETRYABLE_CODES;
    var AI_RETRY_INITIAL_DELAY_MS = env.AI_RETRY_INITIAL_DELAY_MS;
    var AI_RETRY_JITTER_RATIO = env.AI_RETRY_JITTER_RATIO;
    var AI_RETRY_MAX_DELAY_MS = env.AI_RETRY_MAX_DELAY_MS;
    var AI_RETRY_MAX_RETRIES = env.AI_RETRY_MAX_RETRIES;
    var STALE_REQUEST = env.STALE_REQUEST;
    var aiClientPromise = env.aiClientPromise;
    var appendConversationEvent = env.appendConversationEvent;
    var appendQuestionToolRow = env.appendQuestionToolRow;
    var attachAssistantFooter = env.attachAssistantFooter;
    var buildAIRequestOptions = env.buildAIRequestOptions;
    var buildRequestHistoryFromMessages = env.buildRequestHistoryFromMessages;
    var captureStreamMetadata = env.captureStreamMetadata;
    var createAssistantHistoryData = env.createAssistantHistoryData;
    var createNextAssistantStep = env.createNextAssistantStep;
    var createQuestionAnswerBubble = env.createQuestionAnswerBubble;
    var errorFailureRecord = env.errorFailureRecord;
    var finishTurn = env.finishTurn;
    var formatRetryDelay = env.formatRetryDelay;
    var isCurrentTurn = env.isCurrentTurn;
    var isNearBottom = env.isNearBottom;
    var newId = env.newId;
    var normalizeTurnError = env.normalizeTurnError;
    var normalizeUsageFromResult = env.normalizeUsageFromResult;
    var openQuestionCard = env.openQuestionCard;
    var recordFailedTurn = env.recordFailedTurn;
    var recordStoppedTurn = env.recordStoppedTurn;
    var renderAssistantBody = env.renderAssistantBody;
    var renderAssistantProcess = env.renderAssistantProcess;
    var renderConversation = env.renderConversation;
    var renderTrajectoryView = env.renderTrajectoryView;
    var replayStateFromResult = env.replayStateFromResult;
    var resetAssistantAttempt = env.resetAssistantAttempt;
    var saveHistoryState = env.saveHistoryState;
    var scheduleAssistantRender = env.scheduleAssistantRender;
    var scrollToBottom = env.scrollToBottom;
    var setTurnRetryStatus = env.setTurnRetryStatus;
    var showToast = env.showToast;
    var showTurnError = env.showTurnError;
    var stoppedGenerationError = env.stoppedGenerationError;
    var thread = env.thread;
    var updateQuestionToolRow = env.updateQuestionToolRow;
    var updateReasoningLabel = env.updateReasoningLabel;
    var validateAskUserQuestionArguments = env.validateAskUserQuestionArguments;
    var waitForTurnDelay = env.waitForTurnDelay;

    function refreshTrajectoryAfterChange(conversation) {
      if (!env.isTrajectoryActive()) return false;
      renderTrajectoryView(conversation);
      // 轨迹新增记录（回答完成、工具步骤、停止/失败）后固定落到最新尾部；
      // 不能依赖渲染前的高度判断，连续同步更新时高度尚未稳定会停在旧底部。
      scrollToBottom();
      window.requestAnimationFrame(scrollToBottom);
      return true;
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
        if (!refreshTrajectoryAfterChange(conversation)) renderConversation(conversation);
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
          refreshTrajectoryAfterChange(conversation);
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
        refreshTrajectoryAfterChange(conversation);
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
          if (!refreshTrajectoryAfterChange(conversation)) renderConversation(conversation);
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
        refreshTrajectoryAfterChange(conversation);
      });
    }

    return { startResponse: startResponse };
  }
  window.ZBAIGeneration = { create: create };
})();
