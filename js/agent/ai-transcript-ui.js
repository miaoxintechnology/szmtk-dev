/* AI 对话记录渲染：用户/存储助手消息、正文懒加载、前文加载与分页、会话列表条目生成。
   懒加载观察器和渲染游标由本模块私有持有；workspace/viewOptions 通过 env getter 读取最新引用。 */
(function () {
  'use strict';
  function create(env) {
    var threadLoadObserver = null;
    var lazyContentObserver = null;
    var threadRenderedConversationId = null;
    var threadRenderedStart = 0;
    var AI_MESSAGE_RENDER_BATCH = env.AI_MESSAGE_RENDER_BATCH;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var appendCopyAction = env.appendCopyAction;
    var appendMessageTime = env.appendMessageTime;
    var appendTurnErrorBox = env.appendTurnErrorBox;
    var applyConversationView = env.applyConversationView;
    var applyViewOption = env.applyViewOption;
    var assistantMarkdown = env.assistantMarkdown;
    var assistantTemplate = env.assistantTemplate;
    var attachAssistantFooter = env.attachAssistantFooter;
    var chat = env.chat;
    var closeUsagePopover = env.closeUsagePopover;
    var conversationScroll = env.conversationScroll;
    var createQuestionAnswerBubble = env.createQuestionAnswerBubble;
    var formatRelativeTime = env.formatRelativeTime;
    var getWorkspaceName = env.getWorkspaceName;
    var openConversation = env.openConversation;
    var openSessionActionsMenu = env.openSessionActionsMenu;
    var refreshStickyDisclosures = env.refreshStickyDisclosures;
    var renderAssistantProcess = env.renderAssistantProcess;
    var renderComposerStats = env.renderComposerStats;
    var renderStoredToolCalls = env.renderStoredToolCalls;
    var scrollToBottom = env.scrollToBottom;
    var sessionActionsMenu = env.sessionActionsMenu;
    var sessionList = env.sessionList;
    var setView = env.setView;
    var stopActiveSpeech = env.stopActiveSpeech;
    var thread = env.thread;
    var toggleArchived = env.toggleArchived;
    var toggleConversationPin = env.toggleConversationPin;
    var toggleSessionActionsMenu = env.toggleSessionActionsMenu;
    var updateBackToBottomButton = env.updateBackToBottomButton;
    var updateWorkspaceContext = env.updateWorkspaceContext;
    var wireReasoningToggle = env.wireReasoningToggle;
    function syncTrajectoryConversation(conversation) { return env.syncTrajectoryConversation(conversation); }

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
        if (env.getViewOptions().orderBy === 'updated') {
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
      return env.getWorkspaces().filter(function (workspace) {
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

    return {
      createUserTurn: createUserTurn,
      enhanceLazyMedia: enhanceLazyMedia,
      hydrateLazyAssistantBody: hydrateLazyAssistantBody,
      registerLazyAssistantBody: registerLazyAssistantBody,
      resetLazyContentObserver: resetLazyContentObserver,
      renderStoredAssistant: renderStoredAssistant,
      createConversationMessageElement: createConversationMessageElement,
      updateThreadLoadEarlierLabel: updateThreadLoadEarlierLabel,
      disconnectThreadLoadEarlierObserver: disconnectThreadLoadEarlierObserver,
      observeThreadLoadEarlier: observeThreadLoadEarlier,
      createThreadLoadEarlierButton: createThreadLoadEarlierButton,
      loadEarlierConversationMessages: loadEarlierConversationMessages,
      renderConversation: renderConversation,
      conversationMatchesSearch: conversationMatchesSearch,
      orderedConversations: orderedConversations,
      appendEmptySessions: appendEmptySessions,
      workspaceTreeIndent: workspaceTreeIndent,
      appendSessionButton: appendSessionButton,
      matchesArchivedFilter: matchesArchivedFilter,
      getWorkspaceChildren: getWorkspaceChildren,
      subtreeHasMatches: subtreeHasMatches
    };
  }
  window.ZBAITranscriptUI = { create: create };
})();
