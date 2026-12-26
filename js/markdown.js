/* Markdown + KaTeX 渲染（无 DOM 绑定，题库与 AI 页面共用，浏览器全局 ZBMarkdown） */
(function () {
  'use strict';
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  window.ZBMarkdown = {
    create: function (opts) {
      opts = opts || {};
      // 题库会传入内容 CDN 和搜索词；AI 页面不传时使用通用默认值。
      var esc = typeof opts.esc === 'function' ? opts.esc : escapeHtml;
      var contentAssetUrl = typeof opts.assetUrl === 'function' ? opts.assetUrl : function (url) { return url; };
      var contentFallbackUrls = typeof opts.fallbackUrls === 'function' ? opts.fallbackUrls : function () { return []; };
      var getTokens = typeof opts.tokens === 'function' ? opts.tokens : function () { return []; };

    function normalizeTex(tex) {
      return String(tex == null ? '' : tex)
        .replace(/\{\}\{\\sqrt\}/g, '\\sqrt')
        .replace(/\\dd(?![A-Za-z])/g, '\\mathrm{d}');
    }
    function texToHtml(tex, display) {
      if (!window.katex || typeof katex.renderToString !== 'function') {
        return '<code class="math-fallback">' + esc(tex) + '</code>';
      }
      try {
        return katex.renderToString(normalizeTex(tex), {
          displayMode: !!display,
          throwOnError: false,
          strict: 'ignore',
          output: 'html'
        });
      } catch (e) {
        return '<code class="math-fallback">' + esc(tex) + '</code>';
      }
    }
    /* ============ Markdown 排版 ============ */
    var mdRenderer = null;
    var mdDocumentSequence = 0;
    function highlightCodeBlock(code, language) {
      var hljs = window.hljs;
      if (!language || !hljs || typeof hljs.highlight !== 'function') return esc(code);
      var lookup = String(language).toLowerCase();
      try {
        if (typeof hljs.getLanguage === 'function' && !hljs.getLanguage(lookup)) return esc(code);
        var result = hljs.highlight(code, { language: lookup, ignoreIllegals: true });
        return result && typeof result.value === 'string' ? result.value : esc(code);
      } catch (error) {
        return esc(code);
      }
    }
    function renderMarkdownCodeBlock(token) {
      var code = String(token.content == null ? '' : token.content);
      var info = String(token.info == null ? '' : token.info).trim();
      var rawLanguage = info ? info.split(/\s+/)[0] : '';
      // Keep the fence's language token exactly as written (including its case).
      // CSS must not transform it to uppercase; `text` is only the unlabelled fallback.
      var language = rawLanguage || 'text';
      var safeLanguage = esc(language);
      return '<div class="md-code-block" data-code-language="' + safeLanguage + '">' +
        '<div class="md-code-bar">' +
          '<span class="md-code-language" title="' + safeLanguage + '">' + safeLanguage + '</span>' +
          '<span class="md-code-actions">' +
            '<button type="button" class="md-code-action" data-code-action="copy" aria-label="复制代码" title="复制代码">' +
              '<svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg><span class="md-code-action-label">复制</span>' +
            '</button>' +
            '<button type="button" class="md-code-action" data-code-action="save" aria-label="保存代码" title="保存代码">' +
              '<svg class="icon" aria-hidden="true"><use href="#i-download"/></svg><span class="md-code-action-label">保存</span>' +
            '</button>' +
          '</span>' +
        '</div>' +
        '<pre><code class="hljs">' + highlightCodeBlock(code, rawLanguage) + '</code></pre>' +
      '</div>';
    }
    function getMarkdown() {
      if (mdRenderer) return mdRenderer;
      if (!window.markdownit) return null;
      mdRenderer = window.markdownit({ html: false, breaks: false, linkify: true, typographer: false });
      [
        window.markdownitFootnote,
        window.markdownitDeflist,
        window.markdownitSub,
        window.markdownitSup,
        window.markdownitMark,
        window.markdownitIns,
        window.markdownitAbbr,
        window.markdownitTaskLists
      ].forEach(function (plugin) {
        if (typeof plugin === 'function') mdRenderer.use(plugin);
      });
      var imgRule = mdRenderer.renderer.rules.image;
      mdRenderer.renderer.rules.image = function (tokens, idx, options, env, self) {
        tokens[idx].attrSet('loading', 'lazy');
        return imgRule(tokens, idx, options, env, self);
      };
      var linkRule = mdRenderer.renderer.rules.link_open || function (tokens, idx, options, env, self) {
        return self.renderToken(tokens, idx, options);
      };
      mdRenderer.renderer.rules.link_open = function (tokens, idx, options, env, self) {
        tokens[idx].attrSet('target', '_blank');
        tokens[idx].attrSet('rel', 'noopener noreferrer');
        return linkRule(tokens, idx, options, env, self);
      };
      if (opts.codeBlocks === true) {
        var codeBlockRule = function (tokens, idx) {
          return renderMarkdownCodeBlock(tokens[idx]);
        };
        mdRenderer.renderer.rules.fence = codeBlockRule;
        mdRenderer.renderer.rules.code_block = codeBlockRule;
      }
      return mdRenderer;
    }
    function protectMarkdownMath(src) {
      var out = '', store = [], i = 0, n = src.length;
      while (i < n) {
        // Fenced code is literal: leave `$`, `\(` and similar code characters
        // untouched so copied/saved code stays byte-for-byte what the model wrote.
        if (i === 0 || src.charAt(i - 1) === '\n') {
          var fenceLineEnd = src.indexOf('\n', i);
          if (fenceLineEnd < 0) fenceLineEnd = n;
          var fenceOpening = src.slice(i, fenceLineEnd);
          var fenceMatch = /^( {0,3})(`{3,}|~{3,})/.exec(fenceOpening);
          if (fenceMatch) {
            var fenceChar = fenceMatch[2].charAt(0);
            var fenceLength = fenceMatch[2].length;
            var afterFence = fenceOpening.slice(fenceMatch[0].length);
            if (!(fenceChar === '`' && afterFence.indexOf('`') >= 0)) {
              var fenceEnd = fenceLineEnd < n ? fenceLineEnd + 1 : n;
              while (fenceEnd < n) {
                var closingLineEnd = src.indexOf('\n', fenceEnd);
                if (closingLineEnd < 0) closingLineEnd = n;
                var closingMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*\r?$/.exec(src.slice(fenceEnd, closingLineEnd));
                fenceEnd = closingLineEnd < n ? closingLineEnd + 1 : n;
                if (closingMatch && closingMatch[1].charAt(0) === fenceChar && closingMatch[1].length >= fenceLength) break;
              }
              out += src.slice(i, fenceEnd);
              i = fenceEnd;
              continue;
            }
          }
        }
        var ch = src.charAt(i);
        if (ch === '\\' && i + 1 < n) {
          var next = src.charAt(i + 1);
          if (next === '(' || next === '[') {
            var displayTex = next === '[';
            var close = displayTex ? ']' : ')';
            var k = i + 2, endTex = -1;
            while (k < n - 1) {
              if (src.charAt(k) === '\\') {
                if (src.charAt(k + 1) === close) { endTex = k; break; }
                k += 2; continue;
              }
              if (!displayTex && src.charAt(k) === '\n') break;
              k++;
            }
            if (endTex > i + 2) {
              var tex0 = src.slice(i + 2, endTex);
              if (tex0.trim()) {
                out += 'ZXQMATHPLACEHOLDER' + store.length + 'QXZ';
                store.push({ display: displayTex, tex: tex0 });
                i = endTex + 2;
                continue;
              }
            }
          }
          out += ch + next; i += 2; continue;
        }
        if (ch === '$') {
          var display = src.charAt(i + 1) === '$';
          var delim = display ? '$$' : '$';
          var start = i + delim.length, j = start, end = -1;
          while (j < n) {
            if (src.charAt(j) === '\\') { j += 2; continue; }
            if (!display && src.charAt(j) === '\n') break;
            if (src.substr(j, delim.length) === delim) { end = j; break; }
            j++;
          }
          if (end > start) {
            var tex = src.slice(start, end);
            if (tex.trim()) {
              out += 'ZXQMATHPLACEHOLDER' + store.length + 'QXZ';
              store.push({ display: display, tex: tex });
              i = end + delim.length;
              continue;
            }
          }
        }
        out += ch; i++;
      }
      return { src: out, store: store };
    }
    function highlightHtml(html, hl) {
      if (!hl || !hl.length) return html;
      var pats = hl.slice().sort(function (a, b) { return b.length - a.length; })
        .map(function (t) { return esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
      var re;
      try { re = new RegExp('(' + pats.join('|') + ')', 'gi'); } catch (e) { return html; }
      var parts = html.split(/(<[^>]*>|ZXQMATHPLACEHOLDER\d+QXZ)/);
      var out = '', skip = 0;
      for (var i = 0; i < parts.length; i++) {
        var piece = parts[i] || '';
        if (/^ZXQMATHPLACEHOLDER\d+QXZ$/.test(piece)) { out += piece; continue; }
        if (piece.charAt(0) === '<') {
          out += piece;
          if (/^<(pre|code|script|style)\b/i.test(piece)) skip++;
          else if (/^<\/(pre|code|script|style)>/i.test(piece)) skip = Math.max(0, skip - 1);
          continue;
        }
        out += skip ? piece : piece.replace(re, '<mark>$1</mark>');
      }
      return out;
    }
    function restoreMathHtml(html, store) {
      html = html.replace(/<p>\s*(ZXQMATHPLACEHOLDER(\d+)QXZ)([^<]*?)\s*<\/p>/g, function (full, token, idx, rest) {
        var e = store[Number(idx)];
        if (!e || !e.display) return full;
        var punct = rest.trim();
        if (punct && !/^[，。；：、,.!?！？;:]+$/.test(punct)) return full;
        return '<div class="math-block"><span class="math">' + texToHtml(e.tex, true) + '</span>' +
          (punct ? '<span class="math-punct">' + punct + '</span>' : '') + '</div>';
      });
      return html.replace(/ZXQMATHPLACEHOLDER(\d+)QXZ/g, function (m, idx) {
        var e = store[Number(idx)]; if (!e) return '';
        if (e.display) return '<span class="math">' + texToHtml(e.tex, true) + '</span>';
        return texToHtml(e.tex, false);
      });
    }
    function renderMarkdown(src, hl) {
      var md = getMarkdown(), text = String(src == null ? '' : src);
      if (!md) return '<p>' + esc(text).replace(/\n/g, '<br>') + '</p>';
      var p = protectMarkdownMath(text);
      // A render can contain footnotes; unique docIds keep their anchors distinct
      // when several messages are mounted on the same page.
      var env = { docId: String(++mdDocumentSequence) };
      var html = md.render(p.src, env);
      html = html.replace(/<img\b([^>]*?)\bsrc="([^"]+)"([^>]*)>/g, function (full, before, rawSrc, after) {
        var absolute = contentAssetUrl(rawSrc);
        if (absolute === rawSrc) return full;
        var fallbacks = contentFallbackUrls(rawSrc);
        return '<img' + before + 'src="' + esc(absolute) + '"' + after +
          (fallbacks.length ? ' data-content-fallback="' + esc(fallbacks.join('|')) + '"' : '') + '>';
      });
      html = html.replace(/<p>\s*(<img\b[^>]*>)\s*<\/p>/g, '<figure class="q-figure">$1</figure>');
      html = html.replace(/<blockquote>\s*<p>(相关题：[\s\S]*?)<\/p>\s*<\/blockquote>/g, '<div class="related-note">$1</div>');
      html = highlightHtml(html, hl);
      return restoreMathHtml(html, p.store);
    }
    function renderInlineMarkdown(src, hl) {
      var md = getMarkdown(), text = String(src == null ? '' : src);
      if (!md) return esc(text);
      var p = protectMarkdownMath(text);
      var html = md.renderInline(p.src);
      html = highlightHtml(html, hl);
      return restoreMathHtml(html, p.store);
    }
    function markdownPlain(src) {
      var md = getMarkdown(), text = String(src == null ? '' : src);
      if (!md) return text;
      var p = protectMarkdownMath(text), pieces = [];
      function collect(tk) {
        if (!tk) return;
        if (tk.type === 'text' || tk.type === 'code_inline') pieces.push(tk.content || '');
        else if (tk.type === 'softbreak' || tk.type === 'hardbreak') pieces.push(' ');
        else if (tk.type === 'image') return;
        else if (tk.children) tk.children.forEach(collect);
      }
      var tokens = md.parse(p.src, {});
      tokens.forEach(function (tk) {
        if (tk.type === 'inline' && tk.children) tk.children.forEach(collect);
        else if (tk.type === 'fence' || tk.type === 'code_block') pieces.push(tk.content || '');
      });
      var s = pieces.join(' ');
      s = s.replace(/ZXQMATHPLACEHOLDER(\d+)QXZ/g, function (m, idx) {
        var e = p.store[Number(idx)]; return e ? e.tex : '';
      });
      return s.replace(/\s+/g, ' ').trim();
    }
    var TEXSYM = {
      cdots: '…', ldots: '…', dots: '…', cdot: '·', times: '×', div: '÷',
      leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡',
      in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅',
      forall: '∀', exists: '∃', infty: '∞', sum: '∑', prod: '∏', int: '∫', sqrt: '√',
      pm: '±', mp: '∓', angle: '∠', triangle: '△', perp: '⊥', parallel: '∥',
      alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ',
      eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
      sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
      Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
      Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
      to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔', mapsto: '↦',
      quad: ' ', qquad: ' ', ';': ' ', ',': ' ', ':': ' ', '!': '', ' ': ' '
    };
    function texPreview(s) {
      var t = String(s || '');
      t = t.replace(/\\[()\[\]{}|]/g, '')
        .replace(/\\\\/g, ' ')
        .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2')
        .replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, '$2 的 $1 次方根')
        .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
        .replace(/\\([%&#_$])/g, '$1')
        .replace(/\\left|\\right/g, '')
        .replace(/_\{([^{}]*)\}/g, '_($1)')
        .replace(/\^\{([^{}]*)\}/g, '^($1)')
        .replace(/\\([a-zA-Z]+|[,;:! ])/g, function (m, w) { return TEXSYM.hasOwnProperty(w) ? TEXSYM[w] : ''; })
        .replace(/[{}]/g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s+([,.;:，。；：])/g, '$1')
        .trim();
      return t;
    }
    function previewHit(s) {
    var toks = getTokens();
      var body = String(s == null ? '' : s);
      if (toks.length) {
        var low = body.toLowerCase(), at = -1;
        for (var i = 0; i < toks.length; i++) {
          var p = low.indexOf(toks[i]);
          if (p >= 0 && (at < 0 || p < at)) at = p;
        }
        if (at > 60) body = '…' + body.slice(at - 40);
      }
      if (body.length > 260) body = body.slice(0, 260) + '…';
      var html = esc(body);
      if (toks.length) {
        var pats = toks.slice().sort(function (a, b) { return b.length - a.length; })
          .map(function (t) { return esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
        try { html = html.replace(new RegExp('(' + pats.join('|') + ')', 'gi'), '<mark>$1</mark>'); } catch (e) {}
      }
      return html;
    }


      return {
        texToHtml: texToHtml,
        renderMarkdown: renderMarkdown,
        renderInlineMarkdown: renderInlineMarkdown,
        markdownPlain: markdownPlain,
        texPreview: texPreview,
        previewHit: previewHit
      };
    }
  };
})();
