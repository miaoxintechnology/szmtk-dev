/* AI 轮次收尾：错误归一/展示、失败记录、停止记录、完成收尾与重试等待。 */
(function () {
  'use strict';
  function create(env) {
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var appendConversationEvent = env.appendConversationEvent;
    var chat = env.chat;
    var createAssistantHistoryData = env.createAssistantHistoryData;
    var getActiveConversation = env.getActiveConversation;
    var isNearBottom = env.isNearBottom;
    var normalizeLlmFailure = env.normalizeLlmFailure;
    var renderComposerStats = env.renderComposerStats;
    var renderSessionList = env.renderSessionList;
    var renderTrajectoryView = env.renderTrajectoryView;
    var replayStateFromStreamMeta = env.replayStateFromStreamMeta;
    var saveHistoryState = env.saveHistoryState;
    var scrollToBottom = env.scrollToBottom;
    var syncSendState = env.syncSendState;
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
      if (env.isTrajectoryActive()) renderTrajectoryView(getActiveConversation());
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

    return {
      normalizeTurnError: normalizeTurnError,
      appendTurnErrorBox: appendTurnErrorBox,
      showTurnError: showTurnError,
      finishTurn: finishTurn,
      errorFailureRecord: errorFailureRecord,
      recordFailedTurn: recordFailedTurn,
      stoppedGenerationError: stoppedGenerationError,
      recordStoppedTurn: recordStoppedTurn,
      waitForTurnDelay: waitForTurnDelay
    };
  }
  window.ZBAITurnLifecycle = { create: create };
})();
