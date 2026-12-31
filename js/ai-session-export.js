/* 会话导出：把 v6 事件日志格式化为可读 Markdown / DSH 风格 JSONL，并生成标准 ZIP。
   纯数据与 Web API 逻辑放在这里；下载、剪贴板和 Toast 由主脚本处理。 */
(function () {
  'use strict';

  function create(env) {
    var isHistoryObject = env.isHistoryObject;
    var historyUserText = env.historyUserText;
    var historyAssistantParts = env.historyAssistantParts;
    var historyBlockText = env.historyBlockText;
    var HISTORY_VERSION = env.historyVersion;
    var AI_VERSION = env.aiVersion;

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

    return {
      formatConversationMarkdown: formatConversationMarkdown,
      formatSessionJsonl: formatSessionJsonl,
      buildSessionArchive: buildSessionArchive
    };
  }

  window.ZBAISessionExport = { create: create };
})();
