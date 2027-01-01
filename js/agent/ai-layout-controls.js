/* AI 布局控制：对话列宽、侧栏宽度（指针/键盘/滚轮）与 AI 字号百分比；拖拽状态归本模块。 */
(function () {
  'use strict';
  function create(env) {
    var AI_FONT_SIZE_DEFAULT = env.AI_FONT_SIZE_DEFAULT;
    var AI_FONT_SIZE_MAX = env.AI_FONT_SIZE_MAX;
    var AI_FONT_SIZE_MIN = env.AI_FONT_SIZE_MIN;
    var AI_FONT_SIZE_STEP = env.AI_FONT_SIZE_STEP;
    var CHAT_CONTENT_DEFAULT_MAX = env.CHAT_CONTENT_DEFAULT_MAX;
    var CHAT_CONTENT_DEFAULT_MIN = env.CHAT_CONTENT_DEFAULT_MIN;
    var CHAT_CONTENT_EDGE_BUDGET = env.CHAT_CONTENT_EDGE_BUDGET;
    var CHAT_CONTENT_WIDTH_MIN = env.CHAT_CONTENT_WIDTH_MIN;
    var SIDEBAR_WIDTH_DEFAULT = env.SIDEBAR_WIDTH_DEFAULT;
    var SIDEBAR_WIDTH_MAX = env.SIDEBAR_WIDTH_MAX;
    var SIDEBAR_WIDTH_MIN = env.SIDEBAR_WIDTH_MIN;
    var aiFontDown = env.aiFontDown;
    var aiFontInput = env.aiFontInput;
    var aiFontUp = env.aiFontUp;
    var aiPreferences = env.aiPreferences;
    var appShell = env.appShell;
    var chat = env.chat;
    var conversationScroll = env.conversationScroll;
    var conversationWidthHandles = env.conversationWidthHandles;
    var isImeComposing = env.isImeComposing;
    var isNearBottom = env.isNearBottom;
    var main = env.main;
    var saveAiPreferences = env.saveAiPreferences;
    var scrollToBottom = env.scrollToBottom;
    var sidebarElement = env.sidebarElement;
    var sidebarResizeHandle = env.sidebarResizeHandle;
    var updateBackToBottomButton = env.updateBackToBottomButton;
    function getSmallScreen() { return env.getSmallScreen(); }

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
      if (!sidebarElement || env.getSmallScreen().matches || document.body.classList.contains('sidebar-collapsed')) return;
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
      if (!sidebarResizeHandle || env.getSmallScreen().matches || document.body.classList.contains('sidebar-collapsed')) return;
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

    return {
      resolveChatContentWidth: resolveChatContentWidth,
      publishChatContentWidth: publishChatContentWidth,
      syncChatContentWidth: syncChatContentWidth,
      refreshChatContentWidth: refreshChatContentWidth,
      applyChatWidthPointer: applyChatWidthPointer,
      beginChatWidthDrag: beginChatWidthDrag,
      moveChatWidthDrag: moveChatWidthDrag,
      endChatWidthDrag: endChatWidthDrag,
      cancelChatWidthDrag: cancelChatWidthDrag,
      forwardChatWidthWheel: forwardChatWidthWheel,
      initConversationWidthControls: initConversationWidthControls,
      resolveSidebarWidth: resolveSidebarWidth,
      publishSidebarWidth: publishSidebarWidth,
      syncSidebarWidth: syncSidebarWidth,
      beginSidebarWidthDrag: beginSidebarWidthDrag,
      applySidebarWidthPointer: applySidebarWidthPointer,
      moveSidebarWidthDrag: moveSidebarWidthDrag,
      endSidebarWidthDrag: endSidebarWidthDrag,
      cancelSidebarWidthDrag: cancelSidebarWidthDrag,
      adjustSidebarWidthByKeyboard: adjustSidebarWidthByKeyboard,
      initSidebarWidthControls: initSidebarWidthControls,
      resolveAiFontSize: resolveAiFontSize,
      publishAiFontSize: publishAiFontSize,
      syncAiFontSize: syncAiFontSize,
      setAiFontSize: setAiFontSize,
      setAiFontSizeValue: setAiFontSizeValue,
      stepAiFontSize: stepAiFontSize,
      initAiFontSizeControl: initAiFontSizeControl
    };
  }
  window.ZBAILayoutControls = { create: create };
})();
