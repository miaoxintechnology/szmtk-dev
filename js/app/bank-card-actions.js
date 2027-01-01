/* 题库卡片动作与设置：复制、解析展开、收藏/错题/笔记标记、记录导出导入、字体/主题、图片预览。 */
(function () {
  'use strict';
  function create(env) {
    var $ = env.$;
    var FONT_MIN = env.FONT_MIN;
    var FONT_MAX = env.FONT_MAX;
    var PAGE_SIZE = env.PAGE_SIZE;
    var VER = env.VER;
    var applyFilter = env.applyFilter;
    var autoGrow = env.autoGrow;
    var clearStoredNotes = env.clearStoredNotes;
    var flashQuestion = env.flashQuestion;
    var flushNotes = env.flushNotes;
    var getChk = env.getChk;
    var loadRichDesc = env.loadRichDesc;
    var loadRichSol = env.loadRichSol;
    var markInner = env.markInner;
    var normalizeNoteList = env.normalizeNoteList;
    var notesOf = env.notesOf;
    var renderNoteItems = env.renderNoteItems;
    var renderPage = env.renderPage;
    var save = env.save;
    var scrollToQuestion = env.scrollToQuestion;
    var showToast = env.showToast;
    var solBodyHtml = env.solBodyHtml;
    var tokens = env.tokens;
    var totalNoteCount = env.totalNoteCount;
    var typeset = env.typeset;
    var updateProgress = env.updateProgress;

      function setSolCopyVisible(q, open, hasContent) {
        var b = q.querySelector('.copy-sol-md'); if (!b) return;
        b.hidden = !(open && hasContent !== false);
      }
      function legacyCopyText(text) {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) {}
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) {}
        ta.remove();
        return ok;
      }
      function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopyText(text); });
        }
        return Promise.resolve(legacyCopyText(text));
      }
      function questionMarkdown(x) {
        if (!x._vid) return Promise.resolve(x.desc || '');
        if (GDESC && GDESC.q && typeof GDESC.q[x._gi] === 'string') return Promise.resolve(GDESC.q[x._gi]);
        return loadRichDesc().then(function (d) {
          return (d && d.q && typeof d.q[x._gi] === 'string') ? d.q[x._gi] : '';
        });
      }
      function solutionMarkdown(x) {
        if (x._vid) return loadRichSol().then(function () { return (GRICH && GRICH.q[Number(x._gi)]) || ''; });
        return Promise.resolve(x.sol || '');
      }
      function copyCardMarkdown(q, btn, kind) {
        var x = env.getView()[Number(q.dataset.vi)]; if (!x) { showToast('没有找到题目内容'); return; }
        var isSol = kind === 'sol', original = isSol ? '复制解析Markdown' : '复制题目Markdown';
        var pending = isSol ? solutionMarkdown(x) : questionMarkdown(x);
        pending.then(function (text) {
          if (!text || !String(text).trim()) { showToast(isSol ? '这道题暂无解析' : '没有可复制的题目内容'); return; }
          return copyText(String(text)).then(function (ok) {
            if (!ok) { showToast('复制失败，请检查剪贴板权限'); return; }
            var lab = btn.querySelector('.copy-label'); if (lab) lab.textContent = '已复制';
            btn.classList.add('is-copied');
            clearTimeout(btn._copyTimer);
            btn._copyTimer = setTimeout(function () {
              var l = btn.querySelector('.copy-label'); if (l) l.textContent = original;
              btn.classList.remove('is-copied');
            }, 1200);
            showToast(isSol ? '已复制解析 Markdown' : '已复制题目 Markdown');
          });
        }).catch(function (e) { showToast('复制失败：' + (e && e.message ? e.message : '请稍后重试')); });
      }
      function toggleLocalSolution(q, btn, forceOpen) {
        var box = q.querySelector('.solution-box:not(.gsol)'); if (!box) return;
        if (!forceOpen && !box.hidden) {
          box.hidden = true;
          btn.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false');
          var l = btn.querySelector('.btn-label'); if (l) l.textContent = '查看解析';
          setSolCopyVisible(q, false);
          return;
        }
        if (!box.dataset.ready) {
          var vi = Number(q.dataset.vi);
          var item = env.getView()[vi];
          box.querySelector('.solution-body').innerHTML = solBodyHtml((item && item.sol) || '', tokens());
          box.dataset.ready = '1';
        }
        box.hidden = false; btn.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true');
        var lab = btn.querySelector('.btn-label'); if (lab) lab.textContent = '收起解析';
        setSolCopyVisible(q, true);
        typeset(box);
      }
      function toggleGlobalSolution(q, btn, forceOpen) {
        var box = q.querySelector('.solution-box.gsol'); if (!box) return;
        if (btn.dataset.ready === '1') {
          var open = box.hidden;
          if (forceOpen === true) open = true;
          if (forceOpen === false) open = false;
          box.hidden = !open;
          btn.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          var l = btn.querySelector('.btn-label'); if (l) l.textContent = open ? '收起解析' : '查看解析';
          setSolCopyVisible(q, open, btn.dataset.hasSol === '1');
          if (open) typeset(box);
          return;
        }
        if (btn.dataset.loading === '1') return;
        btn.dataset.loading = '1'; btn.disabled = true;
        var lbl = btn.querySelector('.btn-label'); if (lbl) lbl.textContent = '正在载入…';
        loadRichSol().then(function () {
          var sol = (GRICH && GRICH.q[Number(btn.dataset.gi)]) || '';
          var body = box.querySelector('.solution-body');
          var state = box.querySelector('.solution-state'); if (state) state.remove();
          body.innerHTML = sol.length ? solBodyHtml(sol, tokens()) : '<p class="quiet-label">这道题暂无解析。</p>';
          box.hidden = false; btn.dataset.ready = '1'; btn.dataset.loading = ''; btn.disabled = false;
          btn.dataset.hasSol = sol.length ? '1' : '0';
          btn.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true');
          var l2 = btn.querySelector('.btn-label'); if (l2) l2.textContent = '收起解析';
          setSolCopyVisible(q, true, sol.length > 0);
          typeset(box);
        }).catch(function (e) {
          btn.dataset.loading = ''; btn.disabled = false;
          var l3 = btn.querySelector('.btn-label'); if (l3) l3.textContent = '查看解析';
          showToast('解析索引加载失败：' + e.message);
        });
      }
      function expandAllVisible(open) {
        document.querySelectorAll('#list .question').forEach(function (q) {
          var lb = q.querySelector('.sol-toggle:not(.gsol-toggle)');
          if (lb) {
            if (open && !lb.classList.contains('is-open')) toggleLocalSolution(q, lb, true);
            if (!open && lb.classList.contains('is-open')) toggleLocalSolution(q, lb, false);
          }
          var gb = q.querySelector('.gsol-toggle');
          if (gb) {
            if (open && !gb.classList.contains('is-open')) toggleGlobalSolution(q, gb, true);
            if (!open && gb.classList.contains('is-open')) toggleGlobalSolution(q, gb, false);
          }
        });
        showToast(open ? '已展开本批解析' : '已收起本批解析');
      }

      /* ============ 标记、笔记、菜单操作 ============ */
      function closeCardMenus(except) {
        document.querySelectorAll('#list .q-menu').forEach(function (m) {
          if (m === except) return;
          m.hidden = true;
          var t = m.parentNode.querySelector('.more-toggle'); if (t) t.setAttribute('aria-expanded', 'false');
          var oq = m.closest('.question'); if (oq) oq.classList.remove('menu-open');
        });
      }
      function toggleQMenu(q, btn) {
        var menu = q.querySelector('.q-menu'); if (!menu) return;
        var willOpen = menu.hidden;
        closeCardMenus(willOpen ? menu : null);
        menu.hidden = !willOpen;
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        q.classList.toggle('menu-open', willOpen);
      }
      function toggleMark(q, act) {
        var k = q.dataset.k;
        var on = !env.getST()[act][k];
        if (on) env.getST()[act][k] = 1; else delete env.getST()[act][k];
        q.classList.toggle('is-' + act, on);
        var btn = q.querySelector('.mark-' + act);
        if (btn) {
          btn.classList.toggle('is-on', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          btn.innerHTML = markInner(act, on);
        }
        save(); updateProgress();
        if ((act === 'star' && !on && getChk('onlyStar')) ||
            (act === 'wrong' && !on && getChk('onlyWrong')) ||
            (act === 'done' && on && getChk('onlyUndone')) ||
            (act === 'done' && !on && getChk('onlyDone'))) applyFilter();
      }
      function toggleNoteBox(q, show) {
        var box = q.querySelector('.note-box'); if (!box) return;
        if (show === false) {
          flushNotes(); delete q.dataset.noteEdit; delete q._noteOriginal; delete q._noteOriginalTime;
          renderNoteItems(q); box.hidden = true;
          setNoteStatus(q, notesOf(q.dataset.k).length ? '已保存' : '自动保存在本机');
          return;
        }
        renderNoteItems(q);
        box.hidden = false;
        box.querySelectorAll('.note-input').forEach(autoGrow);
        var inputs = box.querySelectorAll('.note-input');
        var target = inputs.length ? inputs[inputs.length - 1] : box.querySelector('.note-new');
        setTimeout(function () { try { if (target) target.focus(); } catch (e) {} }, 20);
      }
      function setNoteStatus(q, text) { var n = q.querySelector('.note-status'); if (n) n.textContent = text; }
      function handleCardAct(act, q) {
        var vi = Number(q.dataset.vi);
        if (act === 'top') { scrollToQuestion(q); return; }
        if (act === 'next') {
          if (!(vi + 1 < env.getView().length)) { showToast('已经是当前结果的最后一题'); return; }
          var np = Math.floor((vi + 1) / PAGE_SIZE);
          if (np !== page) { page = np; renderPage(); }
          var el = document.querySelector('#list .question[data-vi="' + (vi + 1) + '"]');
          scrollToQuestion(el); flashQuestion(el);
          return;
        }
        if (act === 'print') {
          var lbtn = q.querySelector('.sol-toggle:not(.gsol-toggle)');
          if (lbtn) { var sbox = q.querySelector('.solution-box:not(.gsol)'); if (sbox && sbox.hidden) toggleLocalSolution(q, lbtn, true); }
          document.body.classList.add('printing-one');
          q.classList.add('print-target');
          var cleaned = false;
          function clean() {
            if (cleaned) return; cleaned = true;
            document.body.classList.remove('printing-one');
            q.classList.remove('print-target');
          }
          window.addEventListener('afterprint', clean, { once: true });
          setTimeout(clean, 4000);
          if (window.print) window.print();
          return;
        }
      }

      /* ============ 导出/导入/清除 ============ */
      function stamp() {
        var d = new Date();
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      }
      function downloadText(filename, text, mime) {
        try {
          var blob = new Blob([text], { type: mime });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = filename;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          return true;
        } catch (e) { return false; }
      }
      function exportRecords() {
        flushNotes();
        var payload = {
          app: 'zhibank', version: 3, exportedAt: new Date().toISOString(),
          done: env.getST().done, star: env.getST().star, wrong: env.getST().wrong, notes: env.getST().notes
        };
        var text = JSON.stringify(payload, null, 2);
        if (downloadText('题库记录_' + stamp() + '.json', text, 'application/json;charset=utf-8')) {
          showToast('已导出：做过 ' + Object.keys(env.getST().done).length + ' 题，收藏 ' + Object.keys(env.getST().star).length +
            ' 题，错题 ' + Object.keys(env.getST().wrong).length + ' 题，笔记 ' + totalNoteCount() + ' 条');
        } else {
          window.prompt('自动下载失败，请复制以下记录：', text);
        }
      }
      function exportNotes() {
        flushNotes();
        var keys = Object.keys(env.getST().notes).filter(function (k) { return notesOf(k).length; });
        if (!keys.length) { showToast('还没有笔记可导出'); return; }
        keys.sort();
        var lines = ['数之谜题库：我的笔记', '导出时间：' + new Date().toLocaleString(), ''];
        var lastVol = '';
        keys.forEach(function (k) {
          var parts = k.split('|');
          var vol = parts[0] || '未知赛事';
          if (vol !== lastVol) { lines.push('【' + vol + '】', ''); lastVol = vol; }
          lines.push(parts[1] + '　第 ' + parts[2] + ' 题');
          var notes = notesOf(k);
          if (notes.length > 1) lines.push('');
          notes.forEach(function (n, idx) {
            if (notes.length > 1) lines.push('【笔记 ' + (idx + 1) + '】');
            lines.push(String(n.text));
            lines.push('');
          });
        });
        var text = lines.join('\n');
        if (downloadText('题库笔记_' + stamp() + '.txt', text, 'text/plain;charset=utf-8')) showToast('已导出 ' + totalNoteCount() + ' 条笔记');
        else window.prompt('自动下载失败，请复制以下笔记：', text);
      }
      function importRecords(file) {
        var reader = new FileReader();
        reader.onload = function () {
          var o;
          try { o = JSON.parse(reader.result); } catch (e) { alert('这个文件不是有效的 JSON，导入取消。'); return; }
          if (!o || typeof o !== 'object' || (!o.done && !o.star && !o.wrong && !o.notes)) {
            alert('文件里没有找到题库记录，导入取消。'); return;
          }
          if (!confirm('导入会把文件里的记录合并到这台设备（相同题目以文件为准），不会删除现有记录。继续吗？')) return;
          var nd = 0, ns = 0, nw = 0, nn = 0, key;
          if (o.done && typeof o.done === 'object') for (key in o.done) if (o.done[key]) { env.getST().done[key] = 1; nd++; }
          if (o.star && typeof o.star === 'object') for (key in o.star) if (o.star[key]) { env.getST().star[key] = 1; ns++; }
          if (o.wrong && typeof o.wrong === 'object') for (key in o.wrong) if (o.wrong[key]) { env.getST().wrong[key] = 1; nw++; }
          if (o.notes && typeof o.notes === 'object') for (key in o.notes) {
            var incomingNotes = normalizeNoteList(o.notes[key]);
            if (incomingNotes.length) { env.getST().notes[key] = incomingNotes; nn += incomingNotes.length; }
          }
          save(); updateProgress(); applyFilter();
          showToast('导入完成：做过 ' + nd + '、收藏 ' + ns + '、错题 ' + nw + '、笔记 ' + nn);
        };
        reader.onerror = function () { alert('读取文件失败，导入取消。'); };
        reader.readAsText(file, 'utf-8');
      }
      function clearRecords() {
        if (!confirm('清除本机全部学习记录和笔记？此操作不可撤销。')) return;
        env.getST().done = {}; env.getST().star = {}; env.getST().wrong = {}; env.getST().notes = {};
        save();
        clearStoredNotes();
        updateProgress(); applyFilter(); showToast('本机记录已清除');
      }

      /* ============ 新版图片查看器接入 ============ */
      function openQuestionImages(q, clicked) {
        var imgs = q.querySelectorAll('.q-body img, .solution-body img');
        var list = [], start = 0;
        for (var i = 0; i < imgs.length; i++) {
          list.push({ src: imgs[i].currentSrc || imgs[i].src, alt: imgs[i].alt || '题目配图' });
          if (imgs[i] === clicked) start = i;
        }
        if (window.ZBImageViewer) window.ZBImageViewer.open(list, start);
      }

      /* ============ 外观 ============ */
      function applyFont() {
        var f = Number(env.getST().prefs.font) || 100;
        f = Math.max(FONT_MIN, Math.min(FONT_MAX, f));
        document.documentElement.style.fontSize = (16 * f / 100) + 'px';
        $('fontLabel').value = String(f);
      }
      function setFont(delta) {
        var f = Number(env.getST().prefs.font) || 100;
        f = Math.max(FONT_MIN, Math.min(FONT_MAX, f + delta));
        env.getST().prefs.font = f; save(); applyFont();
      }
      function setFontValue(value) {
        var raw = String(value == null ? '' : value).trim();
        var n = Number(raw);
        if (!raw || !isFinite(n)) { applyFont(); return; }
        n = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(n)));
        env.getST().prefs.font = n; save(); applyFont();
      }
      function applyTheme() {
        var dark = env.getST().prefs.theme === 'dark';
        document.documentElement.classList.toggle('dark', dark);
        $('btnTheme').textContent = dark ? '浅色模式' : '深色模式';
      }
      function toggleTheme() {
        env.getST().prefs.theme = env.getST().prefs.theme === 'dark' ? 'light' : 'dark';
        save(); applyTheme();
        if (env.getMathRedraw()) env.getMathRedraw()();
      }
      function hardReload() {
        try {
          var u = new URL(location.href);
          u.searchParams.set('_v', VER); u.searchParams.set('_t', Date.now().toString());
          location.replace(u.toString());
      } catch (e) { location.reload(); }
      }

    return {
      setSolCopyVisible: setSolCopyVisible,
      legacyCopyText: legacyCopyText,
      copyText: copyText,
      questionMarkdown: questionMarkdown,
      solutionMarkdown: solutionMarkdown,
      copyCardMarkdown: copyCardMarkdown,
      toggleLocalSolution: toggleLocalSolution,
      toggleGlobalSolution: toggleGlobalSolution,
      expandAllVisible: expandAllVisible,
      closeCardMenus: closeCardMenus,
      toggleQMenu: toggleQMenu,
      toggleMark: toggleMark,
      toggleNoteBox: toggleNoteBox,
      setNoteStatus: setNoteStatus,
      handleCardAct: handleCardAct,
      stamp: stamp,
      downloadText: downloadText,
      exportRecords: exportRecords,
      exportNotes: exportNotes,
      importRecords: importRecords,
      clearRecords: clearRecords,
      openQuestionImages: openQuestionImages,
      applyFont: applyFont,
      setFont: setFont,
      setFontValue: setFontValue,
      applyTheme: applyTheme,
      toggleTheme: toggleTheme,
      hardReload: hardReload
    };
  }
  window.ZBBankCardActions = { create: create };
})();
