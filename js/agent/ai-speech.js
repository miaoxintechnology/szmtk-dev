/* DeepSeek TTS 朗读：回答文本抽取、PCM/WAV 封装、分段与缓存、播放/停止按钮状态。
   当前播放、音频缓存和缓存字节数由本模块私有持有，主脚本通过返回 API 调用。 */
(function () {
  'use strict';

  function create(env) {
    var AI_TTS_VOICE = env.AI_TTS_VOICE;
    var AI_TTS_FORMAT = env.AI_TTS_FORMAT;
    var AI_TTS_SAMPLE_RATE = env.AI_TTS_SAMPLE_RATE;
    var AI_TTS_BITS = env.AI_TTS_BITS;
    var AI_TTS_CHANNELS = env.AI_TTS_CHANNELS;
    var AI_TTS_MAX_BILLED_CHARS = env.AI_TTS_MAX_BILLED_CHARS;
    var AI_TTS_CACHE_MAX_ENTRIES = env.AI_TTS_CACHE_MAX_ENTRIES;
    var AI_TTS_CACHE_MAX_BYTES = env.AI_TTS_CACHE_MAX_BYTES;
    var aiClientPromise = env.aiClientPromise;
    var speechSupported = env.speechSupported;
    var hydrateLazyAssistantBody = env.hydrateLazyAssistantBody;
    var showToast = env.showToast;
    var activeSpeech = null;
    var speechAudioCache = new Map();
    var speechAudioCacheBytes = 0;

    function setSpeechButtonState(button, state) {
      if (!button) return;
      var loading = state === 'loading';
      var reading = state === 'playing';
      button.classList.toggle('is-loading', loading);
      button.classList.toggle('is-reading', reading);
      var label = loading ? '正在合成语音，点击取消' : (reading ? '停止朗读' : '朗读');
      button.setAttribute('aria-label', label);
      button.title = speechSupported ? label : '当前浏览器不支持语音播放';
    }

    function releaseSpeechResources(state, abortRequest) {
      if (!state) return;
      if (abortRequest && state.controller) {
        try { state.controller.abort(); } catch (error) {}
      }
      state.controller = null;
      if (state.audio) {
        try { state.audio.pause(); } catch (error) {}
        state.audio.onended = null;
        state.audio.onerror = null;
        state.audio = null;
      }
      if (state.objectUrl) {
        try { window.URL.revokeObjectURL(state.objectUrl); } catch (error) {}
        state.objectUrl = null;
      }
    }

    function stopActiveSpeech() {
      var state = activeSpeech;
      if (!state) return;
      activeSpeech = null;
      releaseSpeechResources(state, true);
      if (state.button && state.button.isConnected) setSpeechButtonState(state.button, 'idle');
    }

    function finishSpeech(state) {
      if (activeSpeech !== state) return;
      activeSpeech = null;
      releaseSpeechResources(state, false);
      if (state.button && state.button.isConnected) setSpeechButtonState(state.button, 'idle');
    }

    // Extract a readable plain-text transcript from the rendered answer. The
    // TTS request uses filter_markdown:false, so remove Markdown itself and
    // skip control-bar labels/buttons, footnote back-links and KaTeX markup.
    function assistantSpeechText(element, message) {
      var body = element && element.querySelector('.assistant-body');
      if (!body) return String(message && message.content || '').trim();
      if (body.getAttribute('data-lazy-markdown') === 'pending') hydrateLazyAssistantBody(body);
      var chunks = [];
      var blockTags = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
      function separator() {
        if (chunks.length && chunks[chunks.length - 1] !== '\n') chunks.push('\n');
      }
      function walk(node) {
        if (node.nodeType === 3) {
          var value = String(node.nodeValue || '');
          if (value.trim()) chunks.push(value.replace(/\s+/g, ' '));
          else if (value) chunks.push(' ');
          return;
        }
        if (node.nodeType !== 1) return;
        var tag = node.tagName;
        // “已停止”只是界面状态，不能混进朗读文本；但前面真实的半截回答可以读。
        if (node.matches && node.matches('.md-code-bar,.footnote-backref,button,script,style,.katex,.assistant-stopped')) return;
        if (tag === 'BR') { chunks.push('\n'); return; }
        if (tag === 'IMG') {
          var alt = node.getAttribute('alt');
          if (alt && alt.trim()) chunks.push(alt.trim());
          return;
        }
        if (tag === 'PRE') {
          separator();
          var code = String(node.textContent || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
          if (code) chunks.push(code);
          separator();
          return;
        }
        var isBlock = blockTags.test(tag);
        if (isBlock) separator();
        if (tag === 'TD' || tag === 'TH') chunks.push(' ');
        for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
        if (isBlock) separator();
      }
      walk(body);
      return chunks.join('').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
    }

    function ttsBilledLength(text) {
      var total = 0;
      for (var i = 0; i < text.length; i++) {
        var code = text.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
          total += 2;
          i++;
        } else {
          total += code > 127 ? 2 : 1;
        }
      }
      return total;
    }

    function splitTextForSpeech(text) {
      var source = String(text || '').trim();
      var chunks = [];
      while (source) {
        if (ttsBilledLength(source) <= AI_TTS_MAX_BILLED_CHARS) {
          chunks.push(source);
          break;
        }
        var used = 0, end = 0;
        while (end < source.length) {
          var code = source.charCodeAt(end);
          var step = code >= 0xd800 && code <= 0xdbff && end + 1 < source.length ? 2 : 1;
          var cost = step === 2 || code > 127 ? 2 : 1;
          if (used + cost > AI_TTS_MAX_BILLED_CHARS) break;
          used += cost;
          end += step;
        }
        if (end <= 0) end = 1;
        var cut = end;
        var minimum = Math.floor(end * 0.55);
        for (var p = end - 1; p >= minimum; p--) {
          var ch = source.charAt(p);
          if (ch === '\n' || /[。！？!?；;]/.test(ch)) { cut = p + 1; break; }
        }
        if (cut === end) {
          for (var w = end - 1; w >= minimum; w--) {
            if (/\s/.test(source.charAt(w))) { cut = w + 1; break; }
          }
        }
        if (cut <= 0) cut = end;
        var piece = source.slice(0, cut).trim();
        if (piece) chunks.push(piece);
        source = source.slice(cut).trim();
      }
      return chunks;
    }

    function buildSpeechWav(pcmBuffers, dataBytes) {
      var header = new ArrayBuffer(44);
      var view = new DataView(header);
      function ascii(offset, text) {
        for (var i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
      }
      var blockAlign = AI_TTS_CHANNELS * AI_TTS_BITS / 8;
      ascii(0, 'RIFF');
      view.setUint32(4, 36 + dataBytes, true);
      ascii(8, 'WAVE');
      ascii(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, AI_TTS_CHANNELS, true);
      view.setUint32(24, AI_TTS_SAMPLE_RATE, true);
      view.setUint32(28, AI_TTS_SAMPLE_RATE * blockAlign, true);
      view.setUint16(32, blockAlign, true);
      view.setUint16(34, AI_TTS_BITS, true);
      ascii(36, 'data');
      view.setUint32(40, dataBytes, true);
      return new Blob([header].concat(pcmBuffers), { type: 'audio/wav' });
    }

    async function synthesizeSpeechAudio(text, signal) {
      var client = await aiClientPromise;
      var chunks = splitTextForSpeech(text);
      var buffers = [], totalBytes = 0;
      for (var i = 0; i < chunks.length; i++) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        var response = await client.deepseekTTS({
          text: chunks[i],
          voice_id: AI_TTS_VOICE,
          format: AI_TTS_FORMAT,
          filter_markdown: false
        }, { signal: signal });
        var contentType = String(response.headers.get('content-type') || '').toLowerCase();
        if (contentType.indexOf('audio/pcm') !== 0) {
          var raw = '';
          try { raw = await response.text(); } catch (error) {}
          var detail = raw;
          try {
            var parsed = JSON.parse(raw);
            detail = parsed && parsed.error && (parsed.error.message || parsed.error) || raw;
          } catch (error) {}
          throw new Error(String(detail || '语音合成服务没有返回 PCM 音频'));
        }
        var pcm = await response.arrayBuffer();
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (!pcm.byteLength || pcm.byteLength % 2 !== 0) {
          throw new Error('语音合成返回的音频不完整，请重试');
        }
        buffers.push(pcm);
        totalBytes += pcm.byteLength;
      }
      if (!buffers.length) throw new Error('没有可朗读的内容');
      return buildSpeechWav(buffers, totalBytes);
    }

    function speechErrorMessage(error) {
      var message = error && error.message ? String(error.message) : String(error || '');
      var status = error && error.status;
      if (status === 429) return '语音合成请求过于频繁，请稍后重试';
      if (status === 503) return '语音合成服务繁忙，请稍后重试';
      if (status === 504) return '语音合成超时，请稍后重试';
      if (status === 400) {
        if (/No readable text/i.test(message)) return '没有可朗读的内容';
        if (/Content Exists Risk|content.?filter|内容审核/i.test(message)) return '朗读内容未通过内容审核';
        if (/10000|too long|exceed/i.test(message)) return '回答过长，无法朗读';
        return '朗读请求无效：' + message.replace(/^HTTP 400:\s*/i, '');
      }
      if (status === 401 || status === 403 || (error && error.code === 'AUTH')) return '朗读鉴权失败，请刷新页面后重试';
      if (/Failed to fetch|NetworkError|Load failed|network connection|connection lost/i.test(message) || (error && error.code === 'TRANSPORT')) {
        return '语音合成连接中断，请检查网络后重试';
      }
      if (error && error.code === 'TIMEOUT') return '语音合成超时，请稍后重试';
      return '朗读失败：' + (message || '请稍后重试');
    }

    function getCachedSpeechAudio(key) {
      if (!speechAudioCache.has(key)) return null;
      var blob = speechAudioCache.get(key);
      speechAudioCache.delete(key);
      speechAudioCache.set(key, blob);
      return blob;
    }

    function rememberSpeechAudio(key, blob) {
      if (!blob || blob.size > AI_TTS_CACHE_MAX_BYTES) return;
      var previous = speechAudioCache.get(key);
      if (previous) {
        speechAudioCacheBytes -= previous.size;
        speechAudioCache.delete(key);
      }
      speechAudioCache.set(key, blob);
      speechAudioCacheBytes += blob.size;
      while (speechAudioCache.size > AI_TTS_CACHE_MAX_ENTRIES || speechAudioCacheBytes > AI_TTS_CACHE_MAX_BYTES) {
        var oldestKey = speechAudioCache.keys().next().value;
        var oldest = speechAudioCache.get(oldestKey);
        speechAudioCache.delete(oldestKey);
        speechAudioCacheBytes -= oldest.size;
      }
    }

    function forgetCachedSpeechAudio(key) {
      var blob = speechAudioCache.get(key);
      if (!blob) return;
      speechAudioCache.delete(key);
      speechAudioCacheBytes = Math.max(0, speechAudioCacheBytes - blob.size);
    }

    function playSpeechBlob(blob, state) {
      if (activeSpeech !== state) return;
      try {
        state.objectUrl = window.URL.createObjectURL(blob);
        var audio = new window.Audio(state.objectUrl);
        state.audio = audio;
        audio.onended = function () { finishSpeech(state); };
        audio.onerror = function () {
          if (activeSpeech !== state) return;
          if (state.cacheKey) forgetCachedSpeechAudio(state.cacheKey);
          finishSpeech(state);
          showToast('朗读播放失败，请重试');
        };
        setSpeechButtonState(state.button, 'playing');
        var playing = audio.play();
        if (playing && typeof playing.catch === 'function') {
          playing.catch(function (error) {
            if (activeSpeech !== state) return;
            finishSpeech(state);
            showToast(error && error.name === 'NotAllowedError' ? '浏览器阻止了自动播放，请再点一次朗读' : '朗读播放失败，请重试');
          });
        }
      } catch (error) {
        finishSpeech(state);
        showToast('朗读播放失败，请重试');
      }
    }

    function toggleReadAloud(message, element, button) {
      if (!speechSupported) return;
      if (activeSpeech && activeSpeech.button === button) {
        stopActiveSpeech();
        return;
      }
      stopActiveSpeech();
      var text = assistantSpeechText(element, message);
      if (!text) {
        showToast('没有可朗读的内容');
        return;
      }
      var state = {
        button: button,
        cacheKey: AI_TTS_VOICE + '\n' + text,
        controller: typeof window.AbortController === 'function' ? new window.AbortController() : null,
        audio: null,
        objectUrl: null
      };
      activeSpeech = state;
      setSpeechButtonState(button, 'loading');
      var cached = getCachedSpeechAudio(state.cacheKey);
      if (cached) {
        playSpeechBlob(cached, state);
        return;
      }
      synthesizeSpeechAudio(text, state.controller ? state.controller.signal : null).then(function (blob) {
        if (activeSpeech !== state) return;
        state.controller = null;
        rememberSpeechAudio(state.cacheKey, blob);
        playSpeechBlob(blob, state);
      }).catch(function (error) {
        if (activeSpeech !== state) return;
        activeSpeech = null;
        releaseSpeechResources(state, true);
        if (button.isConnected) setSpeechButtonState(button, 'idle');
        if (!error || error.name !== 'AbortError' && error.code !== 'ABORTED') showToast(speechErrorMessage(error));
      });
    }

    return {
      setSpeechButtonState: setSpeechButtonState,
      releaseSpeechResources: releaseSpeechResources,
      stopActiveSpeech: stopActiveSpeech,
      finishSpeech: finishSpeech,
      assistantSpeechText: assistantSpeechText,
      ttsBilledLength: ttsBilledLength,
      splitTextForSpeech: splitTextForSpeech,
      buildSpeechWav: buildSpeechWav,
      synthesizeSpeechAudio: synthesizeSpeechAudio,
      speechErrorMessage: speechErrorMessage,
      getCachedSpeechAudio: getCachedSpeechAudio,
      rememberSpeechAudio: rememberSpeechAudio,
      forgetCachedSpeechAudio: forgetCachedSpeechAudio,
      playSpeechBlob: playSpeechBlob,
      toggleReadAloud: toggleReadAloud
    };
  }

  window.ZBAISpeech = { create: create };
})();
