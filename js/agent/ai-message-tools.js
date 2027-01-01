/* AI 消息工具：时间显示/时钟、复制与已复制状态、代码块读取/保存/反馈及通用格式化。时钟状态归本模块。 */
(function () {
  'use strict';
  function create(env) {
    var messageClockTimer = null;
    var fallbackCopyText = env.fallbackCopyText;
    var formatMessageClock = env.formatMessageClock;
    var input = env.input;
    var normalizeMessageTime = env.normalizeMessageTime;
    var showToast = env.showToast;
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

    return {
      createMessageTime: createMessageTime,
      appendMessageTime: appendMessageTime,
      refreshMessageClocks: refreshMessageClocks,
      scheduleMessageClockRefresh: scheduleMessageClockRefresh,
      formatCompactTokens: formatCompactTokens,
      formatExactTokens: formatExactTokens,
      formatRunDuration: formatRunDuration,
      formatCacheHitPercent: formatCacheHitPercent,
      writeClipboardText: writeClipboardText,
      showCopiedState: showCopiedState,
      appendCopyAction: appendCopyAction,
      getCodeBlockText: getCodeBlockText,
      getCodeBlockExtension: getCodeBlockExtension,
      flashCodeAction: flashCodeAction,
      saveCodeBlock: saveCodeBlock
    };
  }
  window.ZBAIMessageTools = { create: create };
})();
