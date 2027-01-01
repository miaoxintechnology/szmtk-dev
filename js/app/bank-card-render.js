/* 题库卡片渲染：题干/解析 HTML、行内标记、笔记编辑器与只读评论树/评论框。
   GIDX/view/REMOTE_COMMENTS 是会被数据加载替换的引用，通过 env getter 实时读取。 */
(function () {
  'use strict';
  function create(env) {
    var $ = env.$;
    var barPct = env.barPct;
    var esc = env.esc;
    var isScope = env.isScope;
    var loadComments = env.loadComments;
    var makeNoteId = env.makeNoteId;
    var notesOf = env.notesOf;
    var pct = env.pct;
    var qkey = env.qkey;
    var renderMarkdown = env.renderMarkdown;
    var save = env.save;
    var setNoteStatus = env.setNoteStatus;
    var showToast = env.showToast;
    var toggleNoteBox = env.toggleNoteBox;
    var tokens = env.tokens;
    var ST = env.ST;

      function solBodyHtml(sol, hl) {
        var h = renderMarkdown(sol, hl);
        return h.trim() ? h : '<p class="quiet-label">这道题暂无解析。</p>';
      }

      /* ============ 题目卡片 ============ */
      var ICON = {
        done: '<svg class="m-ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.25 8.35 6.4 11.4 12.8 4.75" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        star: '<svg class="m-ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M8 1.9l1.86 3.77 4.16.6-3.01 2.94.71 4.14L8 11.4l-3.72 1.95.71-4.14L1.98 6.27l4.16-.6z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>',
        wrong: '<svg class="m-ico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4.3 14V2.3" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M4.3 3.45 12.2 6.7 4.3 9.95Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
        chev: '<svg class="chev" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.9 6.1 8 10.05l4.1-3.95" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      };
      function markInner(act, on) {
        var labels = { done: ['做过', '已做过'], star: ['收藏', '已收藏'], wrong: ['标错', '已标错'] };
        var pair = labels[act];
        return ICON[act] + '<span>' + (on ? pair[1] : pair[0]) + '</span>';
      }
      function refreshGlobalRichPreview() {
        if (!GDESC || !env.getGidx() || !isScope()) return;
        var host = $('list'); if (!host) return;
        var toks = tokens();
        host.querySelectorAll('.question').forEach(function (card) {
          var x = env.getView()[Number(card.dataset.vi)];
          if (!x || !x._vid || !GDESC.q || typeof GDESC.q[x._gi] !== 'string') return;
          var body = card.querySelector('.q-body');
          if (body) body.innerHTML = renderMarkdown(GDESC.q[x._gi], toks);
        });
      }
      function questionHtml(x, vi) {
        var k = qkey(x), isGlobal = !!x._vid;
        var done = !!ST.done[k], star = !!ST.star[k], wrong = !!ST.wrong[k];
        var toks = tokens();
        var bodyHtml;
        if (isGlobal) {
          // 全库始终用完整 Markdown 题干渲染公式；search_index 的纯文本会残留 TeX 命令，不能直接当预览。
          if (GDESC && typeof GDESC.q[x._gi] === 'string') bodyHtml = renderMarkdown(GDESC.q[x._gi], toks);
          else bodyHtml = '<p class="preview q-preview-loading">题干加载中…</p>';
        } else {
          bodyHtml = renderMarkdown(x.desc || '', toks);
        }

        var solHtml = '', solBtn = '<span class="quiet-label">暂无解析</span>', solCopyBtn = '';
        if (isGlobal) {
          if (x.has) {
            solHtml = '<div class="solution-box gsol" hidden><div class="solution-state">正在载入解析…</div><div class="solution-body"></div></div>';
            solBtn = '<button type="button" class="foot-btn sol-toggle gsol-toggle" data-gi="' + esc(x._gi) + '" aria-expanded="false">' + ICON.chev + '<span class="btn-label">查看解析</span></button>';
            solCopyBtn = '<button type="button" class="foot-btn copy-toggle copy-sol-md" hidden><span class="copy-label">复制解析Markdown</span></button>';
          }
        } else if (x.sol && String(x.sol).trim()) {
          solHtml = '<div class="solution-box" data-vi="' + vi + '" hidden><div class="solution-body"></div></div>';
          solBtn = '<button type="button" class="foot-btn sol-toggle" aria-expanded="false">' + ICON.chev + '<span class="btn-label">查看解析</span></button>';
          solCopyBtn = '<button type="button" class="foot-btn copy-toggle copy-sol-md" hidden><span class="copy-label">复制解析Markdown</span></button>';
        }
        var copyQBtn = '<button type="button" class="foot-btn copy-toggle copy-q-md"><span class="copy-label">复制题目Markdown</span></button>';

        var noteArr = notesOf(k);
        var noteCount = noteArr.filter(function (n) { return n && n.text && String(n.text).trim(); }).length;
        var noteHtml = noteBoxHtml(k);
        var commentQid = x.qid ? String(x.qid) : '';
        var commentCount = commentQid ? commentCountFor(commentQid) : 0;
        var commentHtml = commentQid ? commentBoxHtml(commentQid) : '';

        var originBtn = isGlobal ? '<button type="button" class="foot-btn open-origin" data-vid="' + esc(x._vid) + '" data-y="' + esc(x.y) + '" data-n="' + esc(x.n) + '">打开原题 ↗</button>' : '';

        return '<article class="question' + (done ? ' is-done' : '') + (star ? ' is-star' : '') + (wrong ? ' is-wrong' : '') + '" data-k="' + esc(k) + '" data-vi="' + vi + '">' +
          '<header class="q-head"><div class="q-ident"><svg class="q-target" viewBox="0 0 32 32" width="16" height="16" fill="none" aria-hidden="true"><path fill="currentColor" d="M3.2 9.9c4.3-2 8.4-1.6 12 1.4v14.5c-3.6-2.5-7.7-2.9-12-1.4V9.9Z"/><path fill="currentColor" d="M28.8 9.9c-4.3-2-8.4-1.6-12 1.4v14.5c3.6-2.5 7.7-2.9 12-1.4V9.9Z"/></svg>' +
          '<span class="q-source">' + esc(isGlobal ? (x.v + '，' + x.y) : x.y) + '</span>' +
          '<span class="q-number">第' + esc(x.n) + '题</span>' +
          (x.qid ? '<span class="q-id" title="题目编号"># ' + esc(x.qid) + '</span>' : '') + '</div>' +
    '<div class="q-metrics"><span class="q-metric q-metric-d"><span class="q-metric-label">难度</span><span class="q-meter" aria-hidden="true"><span class="q-meter-fill" style="width:' + barPct(x.d, 7) + '%"></span></span><strong>' + esc(pct(x.d, 7)) + '</strong><span class="of">/ 7</span></span><span class="q-metric q-metric-e"><span class="q-metric-label">优雅度</span><span class="q-meter" aria-hidden="true"><span class="q-meter-fill" style="width:' + barPct(x.e, 5) + '%"></span></span><strong>' + esc(pct(x.e, 5)) + '</strong><span class="of">/ 5</span></span></div></header>' +
          '<div class="q-body">' + bodyHtml + '</div>' + solHtml + noteHtml + commentHtml +
          '<footer class="q-foot">' +
          '<div class="q-foot-left">' + solBtn + copyQBtn + solCopyBtn +
          '<button type="button" class="foot-btn note-toggle' + (noteCount ? ' has-note' : '') + '"><span>' + (noteCount ? '笔记 ' + noteCount : '笔记') + '</span></button>' +
          '<button type="button" class="foot-btn comment-toggle' + (commentCount ? ' has-comment' : '') + '"><span>' + (commentCount ? '评论 ' + commentCount : '评论') + '</span></button>' +
          originBtn + '</div>' +
          '<div class="q-foot-right">' +
          '<button type="button" class="mark-btn mark-done' + (done ? ' is-on' : '') + '" data-act="done" aria-pressed="' + (done ? 'true' : 'false') + '">' + markInner('done', done) + '</button>' +
          '<button type="button" class="mark-btn mark-star' + (star ? ' is-on' : '') + '" data-act="star" aria-pressed="' + (star ? 'true' : 'false') + '">' + markInner('star', star) + '</button>' +
          '<button type="button" class="mark-btn mark-wrong' + (wrong ? ' is-on' : '') + '" data-act="wrong" aria-pressed="' + (wrong ? 'true' : 'false') + '">' + markInner('wrong', wrong) + '</button>' +
          '<div class="q-more"><button type="button" class="more-toggle" aria-haspopup="true" aria-expanded="false" aria-label="本题更多操作" title="更多">⋯</button>' +
          '<div class="q-menu" hidden>' +
          '<button type="button" data-card-act="next">下一题</button>' +
          '<button type="button" data-card-act="top">回到本题顶部</button>' +
          '<button type="button" data-card-act="print">打印本题</button>' +
          '</div></div></div></footer></article>';
      }

      function autoGrow(ta) {
        if (!ta) return;
        ta.style.height = 'auto';
        ta.style.height = Math.max(30, ta.scrollHeight) + 'px';
      }
      function noteItemHtml(n, i, editing) {
        var when = formatCommentTime(n.updatedAt || n.at);
        var body = editing
          ? '<textarea class="note-input" rows="1" placeholder="记下思路、疑问或易错点…" aria-label="笔记 ' + (i + 1) + '">' + esc(n.text || '') + '</textarea>'
          : '<div class="comment-text note-text">' + esc(String(n.text || '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>') + '</div>';
        var actions = editing
          ? '<button type="button" class="note-act note-save">保存</button><button type="button" class="note-act note-cancel">取消</button>'
          : '<button type="button" class="note-act note-edit">编辑</button><button type="button" class="note-act note-del" title="删除这条笔记">删除</button>';
        return '<div class="note-item' + (editing ? ' is-editing' : '') + '" data-nid="' + esc(n.id) + '">' +
          '<div class="comment-avatar note-avatar" aria-hidden="true">笔</div>' +
          '<div class="comment-main">' +
            '<div class="comment-meta"><span class="comment-author">笔记 ' + (i + 1) + '</span>' +
            '<span class="comment-source">本机</span>' +
            (when ? '<time class="comment-time note-time">' + esc(when) + '</time>' : '') + '</div>' +
            body +
            '<div class="comment-actions">' + actions + '</div>' +
          '</div></div>';
      }
      function noteBoxHtml(k) {
        var arr = notesOf(k);
        return '<div class="note-box"' + (arr.length ? '' : ' hidden') + '>' +
          '<div class="note-head"><span class="note-title">笔记</span><button type="button" class="note-close">收起</button></div>' +
          '<div class="note-list">' + arr.map(function (n, i) { return noteItemHtml(n, i, false); }).join('') + '</div>' +
          '<div class="note-foot"><span class="note-status">' + (arr.length ? '已保存' : '自动保存在本机') + '</span>' +
          '<span class="note-foot-actions"><button type="button" class="note-new">＋ 新建笔记</button></span></div></div>';
      }
      function updateNoteToggle(q, k) {
        var arr = notesOf(k);
        var count = arr.filter(function (n) { return n && n.text && n.text.trim(); }).length;
        var nt = q.querySelector('.note-toggle'); if (!nt) return;
        nt.classList.toggle('has-note', count > 0);
        var sp = nt.querySelector('span'); if (sp) sp.textContent = count ? '笔记 ' + count : '笔记';
      }
      function renderNoteItems(q) {
        var k = q.dataset.k, list = q.querySelector('.note-list'); if (!list) return;
        var arr = notesOf(k);
        var editing = q.dataset.noteEdit || '';
        if (editing && !arr.some(function (n) { return n.id === editing; })) { delete q.dataset.noteEdit; delete q._noteOriginal; editing = ''; }
        list.innerHTML = arr.map(function (n, i) { return noteItemHtml(n, i, n.id === editing); }).join('');
        list.querySelectorAll('.note-input').forEach(autoGrow);
        var box = q.querySelector('.note-box');
        if (box) box.classList.toggle('empty', !arr.length);
        updateNoteToggle(q, k);
      }
      function addNote(q) {
        var k = q.dataset.k, box = q.querySelector('.note-box'); if (!box) return;
        if (box.hidden) toggleNoteBox(q, true);
        var arr = notesOf(k); if (!ST.notes[k]) ST.notes[k] = arr;
        var empty = null;
        for (var i = 0; i < arr.length; i++) if (!String(arr[i].text || '').trim()) { empty = arr[i]; break; }
        if (!empty) {
          empty = { id: makeNoteId(), text: '', at: Date.now(), updatedAt: Date.now() };
          arr.push(empty);
          save();
        }
        q.dataset.noteEdit = empty.id; q._noteOriginal = empty.text || '';
        renderNoteItems(q);
        var inputs = box.querySelectorAll('.note-input');
        var ta = inputs[inputs.length - 1];
        if (ta) {
          autoGrow(ta); ta.focus();
          try { ta.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
        setNoteStatus(q, '新建了一条笔记');
      }
      function startNoteEdit(q, item) {
        var k = q.dataset.k, nid = item && item.dataset.nid; if (!nid) return;
        var arr = notesOf(k), n = arr.filter(function (x) { return x.id === nid; })[0]; if (!n) return;
        q.dataset.noteEdit = nid; q._noteOriginal = String(n.text || ''); q._noteOriginalTime = n.updatedAt;
        renderNoteItems(q);
        var inputs = q.querySelectorAll('.note-input');
        var ta = inputs[inputs.length - 1];
        if (ta) {
          autoGrow(ta);
          try { ta.scrollIntoView({ block: 'nearest' }); } catch (e) {}
          ta.focus();
        }
        setNoteStatus(q, '编辑中…');
      }
      function finishNoteEdit(q, keep) {
        var k = q.dataset.k, id = q.dataset.noteEdit; if (!id) return;
        var arr = notesOf(k), n = arr.filter(function (x) { return x.id === id; })[0];
        if (!keep && n) {
          if (String(q._noteOriginal || '').trim()) {
            n.text = q._noteOriginal;
            n.updatedAt = q._noteOriginalTime || n.at || Date.now();
          } else {
            arr = arr.filter(function (x) { return x.id !== id; }); n = null;
          }
        }
        if (keep && n && !String(n.text || '').trim()) {
          arr = arr.filter(function (x) { return x.id !== id; }); n = null;
        }
        if (arr.length) ST.notes[k] = arr; else delete ST.notes[k];
        delete q.dataset.noteEdit; delete q._noteOriginal; delete q._noteOriginalTime;
        save(); renderNoteItems(q);
        setNoteStatus(q, notesOf(k).length ? '已保存' : '自动保存在本机');
      }
      function deleteNote(q, item) {
        var k = q.dataset.k, arr = notesOf(k), nid = item && item.dataset.nid; if (!nid) return;
        var target = arr.filter(function (n) { return n.id === nid; })[0]; if (!target) return;
        if (String(target.text || '').trim() && !confirm('删除这条笔记？')) return;
        arr = arr.filter(function (n) { return n.id !== nid; });
        if (arr.length) ST.notes[k] = arr; else delete ST.notes[k];
        save(); renderNoteItems(q);
        setNoteStatus(q, arr.length ? '已保存' : '自动保存在本机');
        showToast('已删除这条笔记');
      }
      function flushNotes() {
        Object.keys(ST.notes).forEach(function (k) {
          var arr = notesOf(k).filter(function (n) { return n && typeof n.text === 'string' && n.text.trim(); });
          if (arr.length) ST.notes[k] = arr; else delete ST.notes[k];
        });
        save();
      }

      /* ============ 评论（只读转载数据） ============ */
      function remoteThreadFor(qid) {
        return env.getRemoteComments() && env.getRemoteComments().threads ? env.getRemoteComments().threads[qid] : null;
      }
      function remoteCommentsFor(qid) {
        var t = remoteThreadFor(qid);
        return t && Array.isArray(t.comments) ? t.comments : [];
      }
      function allCommentsFor(qid) { return remoteCommentsFor(qid).slice(); }
      function commentCountFor(qid) { return allCommentsFor(qid).length; }
      function qidOfCard(q) {
        var x = env.getView()[Number(q.dataset.vi)];
        return x && x.qid ? String(x.qid) : '';
      }
      function formatCommentTime(value) {
        if (!value) return '';
        var d = new Date(value);
        if (isNaN(d.getTime())) return String(value).slice(0, 16);
        function p(n) { return (n < 10 ? '0' : '') + n; }
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
      }
      function commentAuthorName(c) {
        return c && c.author && c.author.name ? String(c.author.name) : '匿名用户';
      }
      function commentSourceName(c) {
        return c && c.source && c.source.name ? String(c.source.name) : '数之谜小程序';
      }
      function commentTree(list) {
        var map = {}, roots = [];
        list.forEach(function (c) {
          if (!c || !c.id || map[c.id]) return;
          map[c.id] = { data: c, children: [] };
        });
        Object.keys(map).forEach(function (id) {
          var node = map[id], pid = node.data.parentId;
          if (pid && pid !== id && map[pid]) map[pid].children.push(node);
          else roots.push(node);
        });
        function tv(c) { var t = Date.parse(c.createdAt || c.updatedAt || ''); return isNaN(t) ? 0 : t; }
        function sortNodes(arr, desc) {
          arr.sort(function (a, b) {
            var d = tv(a.data) - tv(b.data);
            if (d) return desc ? -d : d;
            return String(a.data.id).localeCompare(String(b.data.id));
          });
          arr.forEach(function (n) { sortNodes(n.children, false); });
        }
        sortNodes(roots, true);
        return roots;
      }
      function commentItemHtml(node) {
        var c = node.data;
        var author = commentAuthorName(c);
        var initial = author.replace(/\s+/g, '').charAt(0) || '评';
        var sourceName = commentSourceName(c);
        var time = formatCommentTime(c.createdAt || c.updatedAt);
        var likes = c.stats ? Number(c.stats.likes) || 0 : 0;
        var html = '<article class="comment-item" data-cid="' + esc(c.id) + '">' +
          '<div class="comment-avatar" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="comment-main">' +
            '<div class="comment-meta"><span class="comment-author">' + esc(author) + '</span>' +
            '<span class="comment-source">' + esc(sourceName) + '</span>' +
            (time ? '<time class="comment-time">' + esc(time) + '</time>' : '') + '</div>' +
            '<div class="comment-text">' + esc(String(c.content || '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>') + '</div>' +
            (likes > 0 ? '<div class="comment-actions"><span class="comment-likes" title="点赞数">♥ ' + likes + '</span></div>' : '') +
          '</div></article>';
        if (node.children.length) html += '<div class="comment-replies">' + node.children.map(commentItemHtml).join('') + '</div>';
        return html;
      }
      function commentOriginHtml(qid) {
        var t = remoteThreadFor(qid);
        if (!t || !t.repost) return '';
        var rep = t.repost, src = rep.source && typeof rep.source === 'object' ? rep.source : {};
        var defaultSource = env.getRemoteComments() && env.getRemoteComments().source ? env.getRemoteComments().source.name : '';
        var name = src.name || rep.sourceName || defaultSource || '数之谜小程序';
        var title = rep.title || rep.questionTitle || rep.name || '';
        var url = rep.url || rep.originalUrl || src.url || '';
        var time = rep.repostedAt || rep.createdAt || rep.repostTime || '';
        var html = '<div class="comment-origin"><span class="comment-origin-label">转载自</span>' +
          '<span class="comment-origin-name">' + esc(name) + '</span>';
        if (title) html += '<span class="comment-origin-title">' + esc(title) + '</span>';
        if (time) html += '<span class="comment-origin-time">' + esc(formatCommentTime(time)) + '</span>';
        if (/^https?:\/\//i.test(String(url))) html += '<a class="comment-origin-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">查看原帖 ↗</a>';
        return html + '</div>';
      }
      function commentBoxHtml(qid) {
        return '<div class="comment-box" hidden>' +
          '<div class="comment-head"><span class="comment-title">评论</span><button type="button" class="comment-close">收起</button></div>' +
          '<div class="comment-origin" hidden></div>' +
          '<div class="comment-list"></div>' +
          '<div class="comment-empty" hidden></div>' +
          '<div class="comment-note">评论转载自「数之谜」小程序，仅供阅读。</div>' +
          '</div>';
      }
      function updateCommentToggle(q, qid) {
        var btn = q.querySelector('.comment-toggle'); if (!btn) return;
        var count = commentCountFor(qid);
        btn.classList.toggle('has-comment', count > 0);
        var sp = btn.querySelector('span'); if (sp) sp.textContent = count ? '评论 ' + count : '评论';
      }
      function refreshCommentCounts() {
        document.querySelectorAll('#list .question').forEach(function (q) { updateCommentToggle(q, qidOfCard(q)); });
      }
      function renderCommentBox(q) {
        var qid = qidOfCard(q), box = q.querySelector('.comment-box'); if (!box || !qid) return;
        var origin = box.querySelector('.comment-origin');
        var oh = commentOriginHtml(qid);
        origin.innerHTML = oh; origin.hidden = !oh;
        var all = allCommentsFor(qid);
        box.querySelector('.comment-list').innerHTML = commentTree(all).map(commentItemHtml).join('');
        var empty = box.querySelector('.comment-empty');
        empty.hidden = all.length > 0;
        empty.textContent = !env.getRemoteComments() ? '正在载入评论…' :
          (env.getRemoteComments().error ? '评论载入失败，请稍后再试。' : '还没有评论。');
        updateCommentToggle(q, qid);
      }
      function toggleCommentBox(q, show) {
        var box = q.querySelector('.comment-box'); if (!box) return;
        if (show === false) { box.hidden = true; return; }
        box.hidden = false; renderCommentBox(q);
        if (!env.getRemoteComments()) {
          loadComments().then(function () { if (!box.hidden) { renderCommentBox(q); refreshCommentCounts(); } });
        }
        box.scrollTop = 0;
      }

    return {
      solBodyHtml: solBodyHtml,
      markInner: markInner,
      refreshGlobalRichPreview: refreshGlobalRichPreview,
      questionHtml: questionHtml,
      autoGrow: autoGrow,
      noteItemHtml: noteItemHtml,
      noteBoxHtml: noteBoxHtml,
      updateNoteToggle: updateNoteToggle,
      renderNoteItems: renderNoteItems,
      addNote: addNote,
      startNoteEdit: startNoteEdit,
      finishNoteEdit: finishNoteEdit,
      deleteNote: deleteNote,
      flushNotes: flushNotes,
      remoteThreadFor: remoteThreadFor,
      remoteCommentsFor: remoteCommentsFor,
      allCommentsFor: allCommentsFor,
      commentCountFor: commentCountFor,
      qidOfCard: qidOfCard,
      formatCommentTime: formatCommentTime,
      commentAuthorName: commentAuthorName,
      commentSourceName: commentSourceName,
      commentTree: commentTree,
      commentItemHtml: commentItemHtml,
      commentOriginHtml: commentOriginHtml,
      commentBoxHtml: commentBoxHtml,
      updateCommentToggle: updateCommentToggle,
      refreshCommentCounts: refreshCommentCounts,
      renderCommentBox: renderCommentBox,
      toggleCommentBox: toggleCommentBox
    };
  }
  window.ZBBankCardRender = { create: create };
})();
