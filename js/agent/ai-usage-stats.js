/* 用量/上下文统计、助手回答页脚、用量浮层与 composer 统计按钮。 */
(function () {
  'use strict';
  function create(env) {
    var usagePopover = null;
    var usagePopoverTrigger = null;
    var DEFAULT_AI_MODEL = env.DEFAULT_AI_MODEL;
    var appendCopyAction = env.appendCopyAction;
    var appendMessageTime = env.appendMessageTime;
    var branchConversationAtTurn = env.branchConversationAtTurn;
    var closeWorkspacePicker = env.closeWorkspacePicker;
    var formatCacheHitPercent = env.formatCacheHitPercent;
    var formatCompactTokens = env.formatCompactTokens;
    var formatExactTokens = env.formatExactTokens;
    var getActiveConversation = env.getActiveConversation;
    var getAiModel = env.getAiModel;
    var historySystemPrompt = env.historySystemPrompt;
    var input = env.input;
    var speechSupported = env.speechSupported;
    var title = env.title;
    var toggleReadAloud = env.toggleReadAloud;
    var usageTotalTokens = env.usageTotalTokens;
    function closeModelPicker(restoreFocus) { return env.closeModelPicker(restoreFocus); }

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
      // 步数统计与轨迹口径一致：模型 step 之外，每次工具调用也计一步；
      // tool/result 与 tool/call 合并为同一条工具记录，不再重复计步。
      stats.steps = (conversation.events || []).filter(function (event) {
        return event.type === 'step/start' || event.type === 'tool/call';
      }).length;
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

    return {
      positionUsagePopover: positionUsagePopover,
      closeUsagePopover: closeUsagePopover,
      appendUsageDetail: appendUsageDetail,
      openUsagePopover: openUsagePopover,
      showStatPopover: showStatPopover,
      toggleUsagePopover: toggleUsagePopover,
      attachAssistantFooter: attachAssistantFooter,
      formatTokensPerSecond: formatTokensPerSecond,
      formatCompactDuration: formatCompactDuration,
      getStoredSystemPrompt: getStoredSystemPrompt,
      getConversationStats: getConversationStats,
      estimateContextWeight: estimateContextWeight,
      getContextStats: getContextStats,
      setComposerStatReading: setComposerStatReading,
      createComposerStatButton: createComposerStatButton,
      createComposerStatPanel: createComposerStatPanel,
      openComposerActivityPopover: openComposerActivityPopover,
      openComposerUsagePopover: openComposerUsagePopover,
      openContextStatsPopover: openContextStatsPopover,
      toggleComposerStat: toggleComposerStat,
      renderComposerStats: renderComposerStats,
      getPopover: function () { return usagePopover; },
      getTrigger: function () { return usagePopoverTrigger; }
    };
  }
  window.ZBAIUsageStats = { create: create };
})();
