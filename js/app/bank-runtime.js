/* 题库运行时装配与剩余交互实现，由 app.js 极简入口启动。 */
(function () {
  'use strict';
  window.ZBBankRuntime = {
    start: function () {
/* 题库 · 前端交互 */
(function () {
  'use strict';

  var VER = '0.10.1';
  var PAGE_SIZE = 5;
  var FONT_MIN = 50, FONT_MAX = 300;
  var $ = function (id) { return document.getElementById(id); };

  var ZBC = window.ZBContent;
  var URLS = window.ZBUrlState;
  function normalizeContentRef(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || s === 'latest') return 'latest';
    return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(s) ? s : 'latest';
  }
  var contentRef = normalizeContentRef(new URLSearchParams(location.search).get('cv'));
  ZBC.configure({ version: VER, ref: contentRef });
  var loadContentJSON = ZBC.loadJSON;
  var dataContentPath = ZBC.dataPath;
  var contentAssetUrl = ZBC.assetUrl;
  var contentFallbackUrls = ZBC.fallbackUrls;
  var createLoadTracker = ZBC.createLoadTracker;
  var estimateLoadingRemaining = ZBC.estimateLoadingRemaining;
  function getChk(id) { var el = $(id); return !!(el && el.checked); }
  function setChk(id, val) { var el = $(id); if (el) el.checked = !!val; }
  function getVal(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var ZBM = window.ZBMarkdown.create({ esc: esc, assetUrl: contentAssetUrl, fallbackUrls: contentFallbackUrls, tokens: tokens });
  var texToHtml = ZBM.texToHtml;
  var renderMarkdown = ZBM.renderMarkdown;
  var renderInlineMarkdown = ZBM.renderInlineMarkdown;
  var markdownPlain = ZBM.markdownPlain;
  var texPreview = ZBM.texPreview;
  var previewHit = ZBM.previewHit;
  function pct(v, max) {
    var n = Number(v); if (!isFinite(n)) return '0';
    return String(Math.round(n * 10) / 10);
  }
  function barPct(v, max) {
    var n = Number(v);
    if (!isFinite(n) || !(max > 0)) return '0.0';
    return (Math.max(0, Math.min(1, n / max)) * 100).toFixed(1);
  }

  /* ============ KaTeX 公式 ============ */
  function typeset() {}
  // 背景公式同样由 KaTeX 直接生成静态排版结果
  function renderBgFormulas() {
    if (!window.katex || typeof katex.renderToString !== 'function') return;
    var nodes = document.querySelectorAll('.bg-formula[data-tex]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getAttribute('data-rendered') === '1') continue;
      try {
        var display = el.getAttribute('data-display') !== 'false';
        el.innerHTML = texToHtml(el.getAttribute('data-tex'), display);
        el.setAttribute('data-rendered', '1');
      } catch (e) {}
    }
  }

  /* ============ 本机存储 ============ */
  var LS = 'zhibank_progress_v1';
  var bankNotes = window.ZBBankNotes.create({ LS: LS, ZBC: ZBC });
  var ST = bankNotes.ST;
  var clearStoredNotes = bankNotes.clearStoredNotes;
  var initNotesStorage = bankNotes.initNotesStorage;
  var makeNoteId = bankNotes.makeNoteId;
  var normalizeNoteList = bankNotes.normalizeNoteList;
  var notesOf = bankNotes.notesOf;
  var save = bankNotes.save;
  var totalNoteCount = bankNotes.totalNoteCount;

  /* ============ 运行时状态 ============ */
  var INDEX = null, DATA = null, curVol = null, loaded = {};
  var view = [], page = 0, randomMode = false, baseView = null;
  var pendingLocate = null;
  var pendingUrlPage = null, urlStateInitialized = false, urlFromHistory = false;
  var clearingPrefs = false;
  var GIDX = null, GDESC = null, GSOL = null, GRICH = null;
  var gLoading = false, descLoading = null, solLoading = false, richLoading = null;
  var globalWarmStarted = false, scopeWait = null, solWait = null;
  var volLoading = null, volLoadingName = '';
  var volumeWarmStarted = false, volumeLoads = {}, volumeTrackers = {};
  var volLoadingTracker = null, GIDX_TRACKER = null, GFULL_TRACKER = null, GSOL_TRACKER = null, fullWait = null;
  var loadingEtaKey = '', loadingEtaStarted = 0, loadingEtaTracker = null, loadingEtaDelay = null, loadingEtaTick = null;
  var LIBRARY = null;
  var GVOL = {}, VOL_NAME = {};
  var REMOTE_COMMENTS = null, commentsLoading = null;
  var mathRedraw = null;

  function isScope() { return !!ST.prefs.scopeAll; }
  function isSearchSol() { return !!ST.prefs.searchSol; }

  /* ============ 工具 ============ */
  function qkey(x) {
    var vid = x._vid || (curVol && curVol.id) || '';
    return vid + '|' + x.y + '|' + x.n;
  }
  function yearOrderValue(y) {
    var s = String(y == null ? '' : y).trim();
    var m = s.match(/^第\s*(\d+)\s*届/);
    if (m) return Number(m[1]);
    m = s.match(/^((?:19|20)\d{2})/);
    if (m) return Number(m[1]);
    m = s.match(/(\d+)\s*$/);
    if (m) return Number(m[1]);
    return NaN;
  }
  function volumeById(id) {
    if (!INDEX) return null;
    for (var i = 0; i < INDEX.volumes.length; i++) if (INDEX.volumes[i].id === id) return INDEX.volumes[i];
    return null;
  }
  function tokens() {
    var v = getVal('q').toLowerCase();
    return v ? v.split(/\s+/).filter(function (t) { return t; }) : [];
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg; el.hidden = false;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.hidden = true; }, 180); }, 2200);
  }

  /* ============ 数据加载 ============ */
  function libFile(key) {
    var rel = LIBRARY && LIBRARY.files && LIBRARY.files[key];
    if (!rel) throw new Error('全库结构缺少 files.' + key);
    return dataContentPath(rel);
  }
  function normalizeManifest(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('全库结构文件格式无效');
    if (!Array.isArray(raw.volumes) || !raw.volumes.length) throw new Error('全库结构缺少题库列表 volumes');
    var files = {};
    Object.keys(raw.files || {}).forEach(function (k) { files[k] = String(raw.files[k] || ''); });
    ['searchIndex', 'searchDesc', 'searchSol', 'searchSolRich'].forEach(function (k) {
      if (!files[k]) throw new Error('全库结构缺少 files.' + k);
    });
    var seen = {}, vols = [];
    raw.volumes.forEach(function (v, i) {
      if (!v || !v.id || !v.file) throw new Error('volumes[' + i + '] 缺少 id 或 file');
      var id = String(v.id);
      if (seen[id]) throw new Error('volumes 中 id 重复：' + id);
      seen[id] = true;
      var c = {};
      Object.keys(v).forEach(function (k) { c[k] = v[k]; });
      c.id = id;
      c.name = String(v.name || id);
      c.file = String(v.file).replace(/\\/g, '/');
      c.group = String(v.group || '');
      c.count = Number(v.count) || 0;
      c.order = (v.order === '' || v.order == null || !isFinite(Number(v.order))) ? i : Number(v.order);
      vols.push(c);
    });
    vols.sort(function (a, b) { return a.order - b.order; });
    var lib = {};
    Object.keys(raw).forEach(function (k) { lib[k] = raw[k]; });
    lib.files = files;
    lib.volumes = vols;
    lib.total = vols.reduce(function (sum, v) { return sum + (Number(v.count) || 0); }, 0);
    return lib;
  }
  function applyLibraryMeta(lib) {
    if (Array.isArray(lib.groups) && lib.groups.length) {
      var gs = [['', '全部']];
      lib.groups.forEach(function (g) {
        var id = '', label = '';
        if (Array.isArray(g)) { id = String(g[0] || ''); label = String(g[1] || g[0] || ''); }
        else if (g && typeof g === 'object') { id = String(g.id || ''); label = String(g.label || g.id || ''); }
        else if (typeof g === 'string') { id = g; label = g; }
        if (id) gs.push([id, label]);
      });
      GROUPS = gs;
    }
    if (Array.isArray(lib.categories) && lib.categories.length) {
      CATS = lib.categories.map(function (c) { return String(c); }).filter(function (c) { return c; });
    }
    if (lib.name) {
      document.title = lib.name;
      var brand = document.querySelector('.brand-name'); if (brand) brand.textContent = lib.name;
    }
  }
  function loadLibrary() {
    if (LIBRARY) return Promise.resolve(LIBRARY);
    function accept(raw) {
      LIBRARY = normalizeManifest(raw);
      applyLibraryMeta(LIBRARY);
      updateContentVersionUI();
      return LIBRARY;
    }
    function revalidateManifest() {
      var freshVersion = '';
      return ZBC.loadJSON('data/library.json', null, {
        networkOnly: true, disableCache: true, latestRef: true,
        onMeta: function (meta) { freshVersion = meta.version || ''; }
      }).then(function (raw) {
        return ZBC.commitManifest(raw, freshVersion).then(function (changed) {
          if (changed) {
            console.info('[题库内容] 检测到内容更新，重新加载页面');
            location.reload();
          }
          return changed;
        });
      }).catch(function () { return false; });
    }
    function loadFreshManifest(trackingLatest) {
      var manifestVersion = '';
      return ZBC.loadJSON('data/library.json', null, {
        networkOnly: true, disableCache: true, latestRef: trackingLatest,
        onMeta: function (meta) { manifestVersion = meta.version || ''; }
      }).then(function (raw) {
        return ZBC.commitManifest(raw, manifestVersion).then(function () { return raw; });
      });
    }
    if (contentRef !== 'latest') {
      // 固定在指定版本时只用该版本的清单/缓存，不后台升级。
      return loadContentJSON('data/library.json', null, { cacheOnly: true }).then(accept, function () {
        return loadFreshManifest(false).then(accept);
      });
    }
    // 有缓存时先立即用缓存清单启动；网络校验放到后台，检测到新版本才清理缓存并重载。
    return loadContentJSON('data/library.json', null, { cacheOnly: true }).then(function (raw) {
      setTimeout(revalidateManifest, 0);
      return accept(raw);
    }, function () {
      return loadFreshManifest(true).then(accept);
    });
  }
  function normalizeRemoteComment(raw, qid, index) {
    if (!raw || typeof raw !== 'object') return null;
    var status = String(raw.status || 'visible');
    if (status !== 'visible') return null;
    var content = typeof raw.content === 'string' ? raw.content : (typeof raw.text === 'string' ? raw.text : '');
    if (!content.trim()) return null;
    var a = raw.author && typeof raw.author === 'object' ? raw.author : {};
    var authorName = typeof raw.author === 'string' ? raw.author : String(a.name || a.nickname || '匿名用户');
    var src = raw.source && typeof raw.source === 'object' ? raw.source : {};
    var created = String(raw.createdAt || raw.created || raw.time || '');
    return {
      id: String(raw.id || ('remote-' + qid + '-' + index)),
      qid: qid,
      parentId: raw.parentId == null || raw.parentId === '' ? null : String(raw.parentId),
      content: content,
      contentType: String(raw.contentType || 'text'),
      author: { id: String(a.id || raw.authorId || ''), name: authorName, avatar: String(a.avatar || raw.avatar || '') },
      createdAt: created,
      updatedAt: String(raw.updatedAt || created),
      edited: !!raw.edited,
      status: 'visible',
      stats: { likes: Number(raw.stats && raw.stats.likes) || Number(raw.likes) || 0 },
      source: {
        platform: String(src.platform || 'shuzhimi-mini'),
        name: String(src.name || '数之谜小程序'),
        url: String(src.url || raw.url || '')
      },
      local: false
    };
  }
  function loadComments() {
    if (REMOTE_COMMENTS) return Promise.resolve(REMOTE_COMMENTS);
    if (commentsLoading) return commentsLoading;
    var rel = LIBRARY && LIBRARY.files && LIBRARY.files.comments;
    if (!rel) {
      REMOTE_COMMENTS = { schema: 'zhibank-comments', schemaVersion: 1, source: {}, threads: {} };
      return Promise.resolve(REMOTE_COMMENTS);
    }
    commentsLoading = loadContentJSON(dataContentPath(rel)).then(function (raw) {
      var src = raw && typeof raw === 'object' ? raw : {};
      var rawThreads = src.threads && typeof src.threads === 'object' ? src.threads : {};
      var threads = {};
      Object.keys(rawThreads).forEach(function (qid) {
        var rawThread = rawThreads[qid];
        var thread = Array.isArray(rawThread) ? { comments: rawThread } : (rawThread && typeof rawThread === 'object' ? rawThread : {});
        var list = Array.isArray(thread.comments) ? thread.comments : [];
        var comments = [];
        list.forEach(function (c, i) { var n = normalizeRemoteComment(c, qid, i); if (n) comments.push(n); });
        var repost = thread.repost && typeof thread.repost === 'object' ? thread.repost : null;
        if (comments.length || repost) threads[qid] = { repost: repost, comments: comments };
      });
      REMOTE_COMMENTS = {
        schema: String(src.schema || 'zhibank-comments'), schemaVersion: Number(src.schemaVersion) || 1,
        generatedAt: src.generatedAt || null, source: src.source && typeof src.source === 'object' ? src.source : {},
        sync: src.sync && typeof src.sync === 'object' ? src.sync : null, threads: threads
      };
      commentsLoading = null;
      return REMOTE_COMMENTS;
    }).catch(function (e) {
      commentsLoading = null;
      REMOTE_COMMENTS = { schema: 'zhibank-comments', schemaVersion: 1, source: {}, threads: {}, error: e && e.message ? e.message : 'load failed' };
      return REMOTE_COMMENTS;
    });
    return commentsLoading;
  }
  function loadGlobalIndex() {
    if (GIDX) return Promise.resolve(GIDX);
    if (gLoading) return gLoading;
    $('scopeHint').textContent = '正在加载全库索引…';
    GFULL_TRACKER = null; fullWait = null;
    function startLoad(rel, metaOnly) {
      GIDX_TRACKER = createLoadTracker(metaOnly ? ZBC.expectedBytes.searchMeta : ZBC.expectedBytes.searchIndex, metaOnly ? 2600 : 4500);
      if (loadingEtaKey === '正在加载全库索引') loadingEtaTracker = GIDX_TRACKER;
      return loadContentJSON(rel, GIDX_TRACKER).then(function (raw) { return { raw: raw || {}, metaOnly: metaOnly }; });
    }
    var metaRel = LIBRARY && LIBRARY.files && LIBRARY.files.searchMeta;
    var req;
    if (metaRel) {
      req = startLoad(dataContentPath(metaRel), true).catch(function (e) {
        console.warn('[题库内容] 轻量全库索引不可用，回退完整 search_index：' + e.message);
        return startLoad(libFile('searchIndex'), false);
      });
    } else req = startLoad(libFile('searchIndex'), false);
    var p = req.then(function (res) {
      var raw = res.raw, rows = Array.isArray(raw.q) ? raw.q : [], active = 0;
      if (res.metaOnly) {
        // 轻量行：[volId,y,n,d,e,has,cat,qid] -> 内部统一 9 列（第 6 列题干留空，等 rich 索引补齐）。
        rows = rows.map(function (r) { return [r[0], r[1], r[2], r[3], r[4], r[5], '', r[6], r[7]]; });
      }
      for (var i = 0; i < rows.length; i++) {
        if (Object.prototype.hasOwnProperty.call(VOL_NAME, rows[i][0])) active++;
      }
      GIDX = { built: raw.built || '', count: active, vols: raw.vols || {}, q: rows, full: !res.metaOnly };
      gLoading = false;
      $('scopeHint').textContent = '已加载全库 ' + GIDX.count + ' 题。';
      // 先让轻量浏览索引单独完成，再开始完整题干，避免低性能设备同时承受多份大文件。
      if (!GDESC && !descLoading) loadRichDesc().catch(function () {});
      else if (GDESC) warmVolumeContent();
      return GIDX;
    }).catch(function (e) {
      gLoading = false; GIDX_TRACKER = null;
      $('scopeHint').textContent = '全库索引加载失败：' + e.message;
      throw e;
    });
    gLoading = p;
    return p;
  }
  function loadFullSearchIndex() {
    if (GIDX && GIDX.full) return Promise.resolve(GIDX);
    if (fullWait) return fullWait;
    $('scopeHint').textContent = '正在加载搜索索引…';
    GFULL_TRACKER = createLoadTracker(ZBC.expectedBytes.searchIndex, 5000);
    if (loadingEtaKey === '正在加载搜索索引') loadingEtaTracker = GFULL_TRACKER;
    var p = loadContentJSON(libFile('searchIndex'), GFULL_TRACKER).then(function (raw) {
      raw = raw || {};
      var rows = Array.isArray(raw.q) ? raw.q : [];
      if (!GIDX) GIDX = { built: raw.built || '', count: rows.length, vols: raw.vols || {}, q: rows, full: true };
      else { GIDX.q = rows; GIDX.built = raw.built || GIDX.built; GIDX.vols = raw.vols || GIDX.vols; GIDX.full = true; }
      fullWait = null; GFULL_TRACKER = null;
      $('scopeHint').textContent = '已加载全库 ' + GIDX.count + ' 题。';
      return GIDX;
    }).catch(function (e) {
      fullWait = null; GFULL_TRACKER = null;
      $('scopeHint').textContent = '搜索索引加载失败：' + e.message;
      throw e;
    });
    fullWait = p;
    return p;
  }
  function warmGlobalContent() {
    if (globalWarmStarted || GIDX || gLoading || !INDEX) return;
    globalWarmStarted = true;
    var run = function () {
      if (!INDEX || GIDX || gLoading) return;
      loadGlobalIndex().catch(function () { globalWarmStarted = false; });
    };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 900 });
    else setTimeout(run, 250);
  }
  function warmVolumeContent() {
    if (volumeWarmStarted || !INDEX || !GIDX || !GDESC) return;
    if (navigator.connection && navigator.connection.saveData) return;
    volumeWarmStarted = true;
    var list = INDEX.volumes.slice(), i = 0;
    function next() {
      while (i < list.length && loaded[list[i].file]) i++;
      if (i >= list.length) return;
      var v = list[i++];
      var delay = function () { setTimeout(next, 120); };
      ZBC.hasCached(dataContentPath(v.file)).then(function (cached) {
        // 已经在本机 Cache Storage 的卷不必全部解析进内存，切换时命中缓存即可。
        if (cached) setTimeout(next, 0);
        else ensureVolumeData(v).then(delay, delay);
      }, function () { ensureVolumeData(v).then(delay, delay); });
    }
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(next, { timeout: 1500 });
    else setTimeout(next, 400);
  }
  function loadRichDesc() {
    if (GDESC) return Promise.resolve(GDESC);
    if (descLoading) return descLoading;
    descLoading = loadContentJSON(libFile('searchDesc')).then(function (d) {
      GDESC = d;
      if (GIDX && isScope()) refreshGlobalRichPreview();
      warmVolumeContent();
      return d;
    })
      .catch(function (e) { descLoading = null; throw e; });
    return descLoading;
  }
  function loadSolIndex() {
    if (GSOL) return Promise.resolve(GSOL);
    if (solLoading) return solLoading;
    $('scopeHint').textContent = '正在加载解析索引…';
    GSOL_TRACKER = createLoadTracker(ZBC.expectedBytes.searchSol, 6500);
    if (loadingEtaKey === '正在加载解析索引') loadingEtaTracker = GSOL_TRACKER;
    var p = loadContentJSON(libFile('searchSol'), GSOL_TRACKER).then(function (d) {
      GSOL = d; solLoading = false;
      $('scopeHint').textContent = '已加载全库 ' + (GIDX ? GIDX.count : '') + ' 题。';
      return GSOL;
    }).catch(function (e) { solLoading = false; GSOL_TRACKER = null; $('scopeHint').textContent = '解析索引加载失败：' + e.message; throw e; });
    solLoading = p;
    return p;
  }
  function loadRichSol() {
    if (GRICH) return Promise.resolve(GRICH);
    if (richLoading) return richLoading;
    richLoading = loadContentJSON(libFile('searchSolRich')).then(function (d) { GRICH = d; return d; })
      .catch(function (e) { richLoading = null; throw e; });
    return richLoading;
  }
  function ensureVolumeData(v) {
    var file = v.file;
    if (loaded[file]) return Promise.resolve(loaded[file]);
    if (volumeLoads[file]) return volumeLoads[file];
    if (!volumeTrackers[file]) volumeTrackers[file] = createLoadTracker(Number(v.size) || 0, 3500);
    var p = loadContentJSON(dataContentPath(file), volumeTrackers[file]).then(function (d) {
      loaded[file] = d; delete volumeLoads[file]; return d;
    }, function (e) { delete volumeLoads[file]; delete volumeTrackers[file]; throw e; });
    volumeLoads[file] = p;
    return p;
  }

  function loadVolume(v) {
    if (!v) return;
    var file = v.file;
    function show() {
      if (volLoading && volLoading !== file) return;
      volLoading = null; volLoadingName = '';
      DATA = loaded[file]; curVol = v;
      rebuildVolOptions();
      updateHomeHeader();
      buildYears();
      applyFilter();
      if (pendingLocate) { var p = pendingLocate; pendingLocate = null; doLocate(p); }
      else scrollTop(true);
      warmGlobalContent();
      warmVolumeContent();
    }
    if (loaded[file]) { volLoading = null; volLoadingName = ''; show(); return; }
    var prevVol = curVol;
    volLoading = file; volLoadingName = v.name;
    volLoadingTracker = volumeTrackers[file] || createLoadTracker(Number(v.size) || 0, 3500);
    volumeTrackers[file] = volLoadingTracker;
    $('volName').textContent = v.name;
    renderListLoading('正在载入 ' + v.name + '…', false, volLoadingTracker);
    ensureVolumeData(v).then(function () {
      if (volLoading === file) show();
    }).catch(function (e) {
      if (volLoading !== file) return;
      volLoading = null; volLoadingName = '';
      curVol = prevVol;
      pendingLocate = null;
      updateHomeHeader();
      if (curVol) $('vol').value = curVol.id;
      if (view.length) renderPage(); else renderListLoading('题库数据加载失败，请重试', true);
      showToast('题库数据加载失败：' + e.message);
    });
  }

  /* ============ 筛选控件 ============ */
  var GROUPS = [['', '全部'], ['联赛到IMO', '联赛→IMO'], ['其他国内赛事', '其他国内赛事'], ['国外赛事', '国外赛事']];
  var GROUP_ALIAS = { '国内联赛': '其他国内赛事', '国内赛事': '其他国内赛事', '国际赛事': '国外赛事', '广场原创': '其他国内赛事' };

  function curGroup() {
    return ST.prefs.group || '';
  }
  function groupLabel(g) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0] === g) return GROUPS[i][1];
    return g;
  }
  function normalizeGroup() {
    var g = ST.prefs.group || '';
    if (!isScope()) g = '';
    if (GROUP_ALIAS[g]) g = GROUP_ALIAS[g];
    if (!GROUPS.some(function (p) { return p[0] === g; })) g = '';
    if (g !== ST.prefs.group) { ST.prefs.group = g; save(); }
  }
  var CATS = ['代数', '几何', '数论', '组合', '一试', '预赛', '未分类'];
  function curCats() {
    if (!Array.isArray(ST.prefs.catsSel)) return CATS.slice();
    return ST.prefs.catsSel.filter(function (c) { return CATS.indexOf(c) >= 0; });
  }
  function setCats(arr) {
    var host = $('cats'); if (!host) return;
    var list = (arr || []).filter(function (c) { return CATS.indexOf(c) >= 0; });
    host.querySelectorAll('.chip').forEach(function (x) {
      x.classList.toggle('on', list.indexOf(x.dataset.c) >= 0);
    });
    ST.prefs.catsSel = list;
    delete ST.prefs.cats; delete ST.prefs.cat;
    save();
  }
  function buildCats() {
    var host = $('cats'); if (!host) return;
    var saved = curCats();
    host.innerHTML = CATS.map(function (c) {
      return '<button type="button" class="chip' + (saved.indexOf(c) >= 0 ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    host.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        var arr = curCats(), cv = c.dataset.c, i = arr.indexOf(cv);
        if (i >= 0) arr.splice(i, 1); else arr.push(cv);
        setCats(arr);
        applyFilter();
      });
    });
  }
  function curYears() {
    if (!DATA) return [];
    var src = DATA.years || [];
    if (!Array.isArray(ST.prefs.years) || !curVol || ST.prefs.yearsVol !== curVol.id) return src.slice();
    return ST.prefs.years.filter(function (y) { return src.indexOf(y) >= 0; });
  }
  function setYearsSelection(arr) {
    var src = DATA ? (DATA.years || []) : [];
    ST.prefs.years = arr.filter(function (y) { return src.indexOf(y) >= 0; });
    ST.prefs.yearsVol = curVol ? curVol.id : '';
    save();
    var host = $('years');
    if (host) host.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', ST.prefs.years.indexOf(x.dataset.y) >= 0); });
  }
  function buildYears() {
    var host = $('years'); if (!host || !DATA) return;
    var src = DATA.years || [];
    var chosen = curYears();
    var ys = src.map(function (y, i) { return { y: y, i: i, k: yearOrderValue(y) }; });
    ys.sort(function (a, b) {
      var ak = isNaN(a.k), bk = isNaN(b.k);
      if (ak && bk) return a.i - b.i;
      if (ak) return 1;
      if (bk) return -1;
      if (b.k !== a.k) return b.k - a.k;
      return a.i - b.i;
    });
    host.innerHTML = ys.map(function (it) {
      return '<button type="button" class="chip' + (chosen.indexOf(it.y) >= 0 ? ' on' : '') + '" data-y="' + esc(it.y) + '">' + esc(it.y) + '</button>';
    }).join('');
    host.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        var arr = curYears(); var y = c.dataset.y; var i = arr.indexOf(y);
        if (i >= 0) arr.splice(i, 1); else arr.push(y);
        setYearsSelection(arr);
        applyFilter();
      });
    });
  }
  function curEvents() {
    if (!INDEX) return [];
    var list = groupVolumes();
    var ids = list.map(function (v) { return v.id; });
    if (!Array.isArray(ST.prefs.events) || ST.prefs.eventsGroup !== curGroup()) return ids;
    return ST.prefs.events.filter(function (id) { return ids.indexOf(id) >= 0; });
  }
  function setEventsSelection(arr) {
    var list = groupVolumes();
    var ids = list.map(function (v) { return v.id; });
    ST.prefs.events = arr.filter(function (id) { return ids.indexOf(id) >= 0; });
    ST.prefs.eventsGroup = curGroup();
    save();
    var host = $('eventsFilter');
    if (host) host.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', ST.prefs.events.indexOf(x.dataset.ev) >= 0); });
  }
  function buildEventFilter() {
    var host = $('eventsFilter'); if (!host || !INDEX) return;
    var list = groupVolumes();
    var chosen = curEvents();
    host.innerHTML = list.map(function (v) {
      return '<button type="button" class="chip' + (chosen.indexOf(v.id) >= 0 ? ' on' : '') + '" data-ev="' + esc(v.id) + '" title="' + esc(v.name) + '（' + (v.count || 0) + ' 题）">' + esc(v.name) + '</button>';
    }).join('');
    host.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        var arr = curEvents(); var id = c.dataset.ev; var i = arr.indexOf(id);
        if (i >= 0) arr.splice(i, 1); else arr.push(id);
        setEventsSelection(arr);
        applyFilter();
      });
    });
  }

  function groupVolumes() {
    if (!INDEX) return [];
    var g = curGroup();
    var list = INDEX.volumes.filter(function (v) { return !g || v.group === g; });
    return list.length ? list : INDEX.volumes.slice();
  }
  function rebuildVolOptions() {
    if (!INDEX) return;
    var sel = $('vol'); if (!sel) return;
    var all = INDEX.volumes;
    var groupOpts = '';
    GROUPS.forEach(function (p) {
      if (!p[0]) return;
      var sub = all.filter(function (v) { return v.group === p[0]; });
      var sum = 0; sub.forEach(function (v) { sum += (v.count || 0); });
      groupOpts += '<option value="group:' + esc(p[0]) + '">' + esc(p[1]) + '（' + sum + ' 题）</option>';
    });
    var allTotal = all.reduce(function (sum, v) { return sum + (Number(v.count) || 0); }, 0);
    sel.innerHTML = '<option value="all">全库（' + allTotal + ' 题）</option><optgroup label="分类">' + groupOpts + '</optgroup>' +
      '<optgroup label="单个赛事">' + all.map(function (v) {
      return '<option value="' + esc(v.id) + '">' + esc(v.name) + '（' + (v.count || 0) + ' 题）</option>';
    }).join('') + '</optgroup>';
    if (isScope()) {
      sel.value = curGroup() ? ('group:' + curGroup()) : 'all';
    } else {
      var id = curVol ? curVol.id : '';
      if (!all.some(function (v) { return v.id === id; })) id = all[0] ? all[0].id : 'all';
      sel.value = id;
    }
    $('libHint').textContent = curGroup() ? ('当前来源含 ' + groupVolumes().length + ' 个赛事') : ('共 ' + all.length + ' 个赛事');
  }

  function syncSearchSol() {
    var b = $('btnSearchSol'); if (!b) return;
    var on = isSearchSol();
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function syncScopeUI() {
    var all = isScope();
    document.body.classList.toggle('mode-all', all);
    var yg = $('yearGroup'), eg = $('eventsGroup');
    if (yg) yg.hidden = all;
    if (eg) eg.hidden = !all;
    syncSearchSol();
  }

  function readRange(id, def) {
    var v = parseFloat(getVal(id)); return isNaN(v) ? def : v;
  }
  function syncDif() {
    var lo = readRange('dMin', 0), hi = readRange('dMax', 7);
    if (lo > hi) { $('dMax').value = lo; hi = lo; }
    $('dMinVal').textContent = lo; $('dMaxVal').textContent = hi;
    $('dVal').textContent = (!lo && hi >= 7) ? '不限' : (lo && hi < 7 ? lo + '–' + hi : (lo ? '≥ ' + lo : '≤ ' + hi));
  }
  function syncEle() {
    var lo = readRange('eMin', 0), hi = readRange('eMax', 5);
    if (lo > hi) { $('eMax').value = lo; hi = lo; }
    $('eMinVal').textContent = lo; $('eMaxVal').textContent = hi;
    $('eVal').textContent = (!lo && hi >= 5) ? '不限' : (lo && hi < 5 ? lo + '–' + hi : (lo ? '≥ ' + lo : '≤ ' + hi));
  }
  function onRangeInput(which) {
    if (which === 'dMin' || which === 'dMax') {
      if (which === 'dMin') { var hi = readRange('dMax', 7); if (readRange('dMin', 0) > hi) $('dMax').value = $('dMin').value; }
      else { var lo = readRange('dMin', 0); if (readRange('dMax', 7) < lo) $('dMin').value = $('dMax').value; }
      syncDif();
    } else {
      if (which === 'eMin') { var h2 = readRange('eMax', 5); if (readRange('eMin', 0) > h2) $('eMax').value = $('eMin').value; }
      else { var l2 = readRange('eMin', 0); if (readRange('eMax', 5) < l2) $('eMin').value = $('eMax').value; }
      syncEle();
    }
  }

  /* ============ 过滤逻辑 ============ */
  function localFilter() {
    var toks = tokens();
    var cats = curCats();
    var catFilterOn = cats.length !== CATS.length;
    var catMap = {};
    for (var ci = 0; ci < cats.length; ci++) catMap[cats[ci]] = true;
    var dLo = readRange('dMin', 0), dHi = readRange('dMax', 7);
    var eLo = readRange('eMin', 0), eHi = readRange('eMax', 5);
    var years = curYears();
    var yearFilterOn = years.length !== (DATA.years || []).length;
    var yearMap = {};
    for (var yi = 0; yi < years.length; yi++) yearMap[years[yi]] = true;
    var hasSol = getChk('onlyHasSol'), onlyStar = getChk('onlyStar'), onlyWrong = getChk('onlyWrong');
    var onlyDone = getChk('onlyDone'), onlyUndone = getChk('onlyUndone');
    return DATA.questions.filter(function (x) {
      if (yearFilterOn && !yearMap[x.y]) return false;
      if (catFilterOn && !catMap[x.cat || '未分类']) return false;
      if (dLo && !(Number(x.d) >= dLo)) return false;
      if (dHi < 7 && !(Number(x.d) <= dHi)) return false;
      if (eLo && !(Number(x.e) >= eLo)) return false;
      if (eHi < 5 && !(Number(x.e) <= eHi)) return false;
      var qk = qkey(x);
      if (onlyStar && !ST.star[qk]) return false;
      if (onlyWrong && !ST.wrong[qk]) return false;
      if (onlyDone && !ST.done[qk]) return false;
      if (onlyUndone && ST.done[qk]) return false;
      if (hasSol && !x.has) return false;
      if (toks.length) {
        if (x._mdPlain == null) x._mdPlain = markdownPlain(x.desc);
        var hay = x._mdPlain + ' ' + x.y + ' ' + x.n + ' ' + (x.qid || '');
        if (isSearchSol()) {
          if (x._mdPlainSol == null) x._mdPlainSol = markdownPlain(x.sol);
          hay += ' ' + x._mdPlainSol;
        }
        if (!hitAll(hay.toLowerCase(), toks)) return false;
      }
      return true;
    });
  }
  function hitAll(text, toks) {
    for (var i = 0; i < toks.length; i++) if (text.indexOf(toks[i]) < 0) return false;
    return true;
  }
  function globalFilter() {
    if (!GIDX) return [];
    var toks = tokens();
    var withSol = isSearchSol();
    var selVal = getVal('vol');
    var vol = (isScope() && /^\d+$/.test(selVal)) ? selVal : '';
    var cats = curCats();
    var catFilterOn = cats.length !== CATS.length;
    var catMap = {};
    for (var ci = 0; ci < cats.length; ci++) catMap[cats[ci]] = true;
    var grp = curGroup();
    var selectedEvents = curEvents();
    var eventFilterOn = selectedEvents.length !== groupVolumes().length;
    var eventMap = {};
    for (var ei = 0; ei < selectedEvents.length; ei++) eventMap[selectedEvents[ei]] = true;
    if (eventFilterOn && !selectedEvents.length) return [];
    var dLo = readRange('dMin', 0), dHi = readRange('dMax', 7);
    var eLo = readRange('eMin', 0), eHi = readRange('eMax', 5);
    var hasSol = getChk('onlyHasSol'), onlyStar = getChk('onlyStar'), onlyWrong = getChk('onlyWrong');
    var onlyDone = getChk('onlyDone'), onlyUndone = getChk('onlyUndone');
    var out = [];
    for (var i = 0; i < GIDX.q.length; i++) {
      var r = GIDX.q[i];
      if (!Object.prototype.hasOwnProperty.call(VOL_NAME, r[0])) continue;
      if (vol && r[0] !== vol) continue;
      if (grp && GVOL[r[0]] !== grp) continue;
      if (eventFilterOn && !eventMap[r[0]]) continue;
      if (catFilterOn && !catMap[r[7] || '未分类']) continue;
      if (dLo && !(Number(r[3]) >= dLo)) continue;
      if (dHi < 7 && !(Number(r[3]) <= dHi)) continue;
      if (eLo && !(Number(r[4]) >= eLo)) continue;
      if (eHi < 5 && !(Number(r[4]) <= eHi)) continue;
      if (hasSol && !r[5]) continue;
      var k = r[0] + '|' + r[1] + '|' + r[2];
      if (onlyStar && !ST.star[k]) continue;
      if (onlyWrong && !ST.wrong[k]) continue;
      if (onlyDone && !ST.done[k]) continue;
      if (onlyUndone && ST.done[k]) continue;
      if (toks.length) {
        var txt = r[6].toLowerCase();
        var stx = (withSol && GSOL && GSOL.q[i]) ? String(GSOL.q[i]).toLowerCase() : '';
        var idtx = r[8] ? String(r[8]).toLowerCase() : '';
        var all = true;
        for (var t = 0; t < toks.length; t++) {
          if (txt.indexOf(toks[t]) < 0 && stx.indexOf(toks[t]) < 0 && idtx.indexOf(toks[t]) < 0) { all = false; break; }
        }
        if (!all) continue;
      }
      out.push({ qid: r[8] || '', n: r[2], y: r[1], d: r[3], e: r[4], has: !!r[5], desc: r[6], sol: '', v: VOL_NAME[r[0]] || (GIDX.vols && GIDX.vols[r[0]]) || r[0], _vid: r[0], _gi: i });
    }
    return out;
  }

  function sortView() {
    var mode = getVal('sortBy');
    if (!mode) return;
    var key = mode.charAt(0);
    var dir = mode.indexOf('desc') >= 0 ? -1 : 1;
    view.sort(function (a, b) {
      var av = Number(a[key]), bv = Number(b[key]);
      if (!isFinite(av)) av = -1;
      if (!isFinite(bv)) bv = -1;
      if (av !== bv) return (av - bv) * dir;
      return (Number(a.n) || 0) - (Number(b.n) || 0);
    });
  }

  /* ============ 偏好与筛选摘要 ============ */
  function persistPrefs() {
    if (clearingPrefs) return;
    var p = ST.prefs;
    p.q = getVal('q');
    p.d = getVal('dMin'); p.dMax = getVal('dMax'); p.e = getVal('eMin'); p.eMax = getVal('eMax');
    p.years = curYears(); p.yearsVol = curVol ? curVol.id : '';
    if (isScope()) { p.events = curEvents(); p.eventsGroup = curGroup(); }
    delete p.year;
    p.onlyStar = getChk('onlyStar'); p.onlyWrong = getChk('onlyWrong');
    p.onlyDone = getChk('onlyDone'); p.onlyUndone = getChk('onlyUndone');
    p.hasSol = getChk('onlyHasSol'); p.inlineSol = getChk('inlineSol');
    p.scopeAll = isScope(); p.searchSol = isSearchSol(); p.pageSize = PAGE_SIZE;
    if (curVol) p.vol = curVol.id;
    p.sort = getVal('sortBy');
    p.catsSel = curCats();
    delete p.cats; delete p.cat;
    p.group = curGroup();
    save();
  }
  function applyUrlStateToPrefs(s) {
    var p = ST.prefs, src = String(s.src || '');
    if (src === 'all' || src.indexOf('group:') === 0) {
      p.scopeAll = true; p.group = src === 'all' ? '' : src.slice(6);
      p.events = s.events || null; p.eventsGroup = p.group;
      p.years = null; p.yearsVol = null;
    } else {
      p.scopeAll = false; p.group = '';
      if (src) p.vol = src;
      p.years = s.years || null; p.yearsVol = p.vol || '';
      p.events = null; p.eventsGroup = null;
    }
    p.q = s.q || '';
    if (s.cats != null) p.catsSel = s.cats.slice(); else delete p.catsSel;
    p.d = s.dlo != null ? s.dlo : 0; p.dMax = s.dhi != null ? s.dhi : 7;
    p.e = s.elo != null ? s.elo : 0; p.eMax = s.ehi != null ? s.ehi : 5;
    p.onlyDone = !!s.only.done; p.onlyUndone = !!s.only.undone;
    p.onlyStar = !!s.only.star; p.onlyWrong = !!s.only.wrong;
    p.hasSol = !!s.only.hasSol; p.searchSol = !!s.only.searchSol;
    p.inlineSol = false; p.sort = s.sort || '';
    if (s.size != null && s.size >= 1) p.pageSize = s.size;
    pendingUrlPage = s.page || 0;
    delete p.cats; delete p.cat; delete p.year;
  }
  function currentUrlState() {
    var p = ST.prefs;
    var src = isScope() ? (curGroup() ? 'group:' + curGroup() : 'all') : ((curVol && curVol.id) || p.vol || '');
    var state = {
      src: src, cv: contentRef, q: getVal('q'), cats: null, years: null, events: null,
      dlo: null, dhi: null, elo: null, ehi: null,
      only: {}, sort: getVal('sortBy') || '', size: PAGE_SIZE, page: page
    };
    var cats = curCats();
    if (cats.length !== CATS.length) state.cats = cats.slice();
    var dlo = readRange('dMin', 0), dhi = readRange('dMax', 7), elo = readRange('eMin', 0), ehi = readRange('eMax', 5);
    if (dlo !== 0) state.dlo = dlo;
    if (dhi !== 7) state.dhi = dhi;
    if (elo !== 0) state.elo = elo;
    if (ehi !== 5) state.ehi = ehi;
    state.only.done = getChk('onlyDone'); state.only.undone = getChk('onlyUndone');
    state.only.star = getChk('onlyStar'); state.only.wrong = getChk('onlyWrong');
    state.only.hasSol = getChk('onlyHasSol'); state.only.searchSol = isSearchSol();
    if (isScope()) {
      var ev = curEvents(), allEv = groupVolumes();
      if (ev.length !== allEv.length) state.events = ev.slice();
    } else if (DATA) {
      var ys = curYears(), allYs = DATA.years || [];
      if (ys.length !== allYs.length) state.years = ys.slice();
    }
    return state;
  }
  function updateContentVersionUI() {
    var actual = String(ZBC.getPinnedVersion ? ZBC.getPinnedVersion() : '');
    var cur = $('contentVersionCurrent'); if (cur) cur.textContent = actual ? 'v' + actual : '—';
    var mode = $('contentVersionMode');
    if (mode) {
      var following = contentRef === 'latest';
      mode.textContent = following ? '跟随最新' : '已固定';
      mode.classList.toggle('is-pinned', !following);
    }
  }
  function switchContentVersion(ref) {
    ref = normalizeContentRef(ref);
    if (ref === contentRef) { updateContentVersionUI(); return; }
    var state = currentUrlState();
    state.cv = ref;
    var next = URLS.write(location.href, state);
    toggleTopMenu(false);
    showToast(ref === 'latest' ? '正在回到最新版本并跟随更新…' : '正在切换到内容版本 v' + ref + '…');
    location.href = next;
  }
  function pinCustomContentVersion() {
    var input = $('contentVersionInput');
    if (!input) return;
    var raw = String(input.value || '').trim().replace(/^v/i, '');
    if (/^latest$/i.test(raw)) { switchContentVersion('latest'); return; }
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(raw)) {
      showToast('版本号格式应类似 0.0.1');
      input.focus();
      return;
    }
    switchContentVersion(raw);
  }
  function syncUrlState(replace) {
    if (clearingPrefs) return;
    try {
      var next = URLS.write(location.href, currentUrlState());
      if (next === location.href) return;
      if (replace || urlFromHistory || !urlStateInitialized) history.replaceState(history.state, '', next);
      else history.pushState({ zhibank: true }, '', next);
      urlStateInitialized = true;
    } catch (e) {}
  }
  function handlePopState() {
    var state = URLS.read(location.search);
    if (!state) return;
    var nextContentRef = normalizeContentRef(state.cv);
    if (nextContentRef !== contentRef) {
      contentRef = nextContentRef;
      ZBC.configure({ ref: contentRef });
      location.reload();
      return;
    }
    urlFromHistory = true;
    urlStateInitialized = true;
    applyUrlStateToPrefs(state);
    restorePrefsUI();
    normalizeGroup();
    buildCats();
    rebuildVolOptions();
    if (isScope()) {
      buildEventFilter();
      applyFilter();
    } else {
      var v = volumeById(ST.prefs.vol);
      if (v) { $('vol').value = v.id; loadVolume(v); }
    }
    urlFromHistory = false;
  }
  function activeFilterLabels() {
    var a = [];
    if (isScope()) {
      var evList = groupVolumes(), evSel = curEvents();
      if (evSel.length !== evList.length) {
        if (!evSel.length) a.push('赛事：全不选');
        else if (evSel.length <= evList.length / 2) {
          var evNames = evList.filter(function (v) { return evSel.indexOf(v.id) >= 0; }).map(function (v) { return v.name; });
          a.push('赛事：' + evNames.slice(0, 3).join('、') + (evNames.length > 3 ? ' 等' : ''));
        } else {
          var evOut = evList.filter(function (v) { return evSel.indexOf(v.id) < 0; }).map(function (v) { return v.name; });
          a.push('赛事：不含 ' + evOut.slice(0, 3).join('、') + (evOut.length > 3 ? ' 等' : ''));
        }
      }
    } else if (DATA) {
      var ysSel = curYears(), ysAll = DATA.years || [];
      if (ysSel.length !== ysAll.length) {
        if (!ysSel.length) a.push('年份：全不选');
        else if (ysSel.length <= ysAll.length / 2) a.push('年份：' + ysSel.slice(0, 4).join('、') + (ysSel.length > 4 ? ' 等' : ''));
        else {
          var ysOut = ysAll.filter(function (y) { return ysSel.indexOf(y) < 0; });
          a.push('年份：不含 ' + ysOut.slice(0, 4).join('、') + (ysOut.length > 4 ? ' 等' : ''));
        }
      }
    }
    var cats = curCats();
    if (cats.length !== CATS.length) {
      if (!cats.length) a.push('板块：全不选');
      else if (cats.length <= CATS.length / 2) a.push('板块：' + cats.join('、'));
      else {
        var cOut = CATS.filter(function (c) { return cats.indexOf(c) < 0; });
        a.push('板块：不含 ' + cOut.join('、'));
      }
    }
    var dLo = readRange('dMin', 0), dHi = readRange('dMax', 7);
    if (dLo || dHi < 7) a.push('难度 ' + dLo + '–' + dHi);
    var eLo = readRange('eMin', 0), eHi = readRange('eMax', 5);
    if (eLo || eHi < 5) a.push('优雅度 ' + eLo + '–' + eHi);
    if (getChk('onlyDone')) a.push('做过');
    if (getChk('onlyUndone')) a.push('未做过');
    if (getChk('onlyStar')) a.push('已收藏');
    if (getChk('onlyWrong')) a.push('错题');
    if (getChk('onlyHasSol')) a.push('有解析');
    return a;
  }
  function updateFilterBadge() {
    var n = activeFilterLabels().length;
    var b = $('filterCount');
    if (b) { b.hidden = n === 0; b.textContent = n; }
    var f = $('btnFilter'); if (f) f.classList.toggle('has-filters', n > 0);
    var s = $('filterSummary'); if (s) s.textContent = activeFilterLabels().join('，');
    var fh = document.querySelector('.feed-head');
    if (fh) fh.hidden = !((s ? s.textContent : '') || ($('count') ? $('count').textContent : ''));
  }

  function updateHomeHeader() {
    if (isScope()) $('volName').textContent = curGroup() ? groupLabel(curGroup()) : '全库';
    else if (DATA && curVol) $('volName').textContent = curVol.name;
    updateDataStrip();
  }
  // 数据放进和卡片同材质的透明信息条里
  function updateDataStrip() {
    if (!$('dataStrip')) return;
    var total = 0, metaLabel = '年份', metaValue = 0, done = 0;
    if (isScope()) {
      var grp = curGroup();
      var allowed = {};
      if (grp) {
        var gList = INDEX ? INDEX.volumes.filter(function (v) { return v.group === grp; }) : [];
        gList.forEach(function (v) { allowed[v.id] = true; total += (v.count || 0); });
        metaValue = gList.length;
      } else {
        total = GIDX ? GIDX.count : (INDEX ? INDEX.total : 0);
        metaValue = INDEX ? INDEX.volumes.length : 0;
      }
      metaLabel = '赛事';
      var allKeys = Object.keys(ST.done);
      for (var a = 0; a < allKeys.length; a++) {
        if (!ST.done[allKeys[a]]) continue;
        if (grp && !allowed[allKeys[a].split('|')[0]]) continue;
        done++;
      }
    } else if (DATA && curVol) {
      total = DATA.questions.length;
      metaValue = DATA.years.length;
      var pre = curVol.id + '|';
      var keys = Object.keys(ST.done);
      for (var i = 0; i < keys.length; i++) if (keys[i].indexOf(pre) === 0 && ST.done[keys[i]]) done++;
    }
    $('dataTotal').textContent = total || '—';
    $('dataMetaLabel').textContent = metaLabel;
    $('dataMetaValue').textContent = metaValue || '—';
    $('dataDone').textContent = done;
    $('dataDoneTotal').textContent = '/ ' + (total || '—');
  }
  function updateProgress() { updateDataStrip(); }
  function updateCount() {
    var totalPages = Math.max(1, Math.ceil(view.length / PAGE_SIZE));
    var label = '';
    if (randomMode) label = '随机 ' + view.length + ' 题';
    else if (isScope()) {
      var gBase = 0;
      if (curGroup() && INDEX) {
        INDEX.volumes.forEach(function (v) { if (v.group === curGroup()) gBase += (v.count || 0); });
      } else gBase = GIDX ? GIDX.count : 0;
      if ((curGroup() ? true : !!GIDX) && view.length !== gBase) label = '找到 ' + view.length + ' 题';
    } else {
      var base = DATA ? DATA.questions.length : 0;
      if (view.length !== base) label = '找到 ' + view.length + ' 题';
    }
    $('count').textContent = label;
    $('pageInfo').textContent = view.length ? ((page + 1) + ' / ' + totalPages) : '';
    updateFilterBadge();
  }

  /* ============ 解析渲染 ============ */
  var bankCardRender = window.ZBBankCardRender.create({
    $: $,
    barPct: barPct,
    esc: esc,
    isScope: isScope,
    loadComments: loadComments,
    makeNoteId: makeNoteId,
    notesOf: notesOf,
    pct: pct,
    qkey: qkey,
    renderMarkdown: renderMarkdown,
    save: save,
    setNoteStatus: setNoteStatus,
    showToast: showToast,
    toggleNoteBox: toggleNoteBox,
    tokens: tokens,
    ST: ST,
    getGidx: function () { return GIDX; },
    getView: function () { return view; },
    getRemoteComments: function () { return REMOTE_COMMENTS; }
  });
  var solBodyHtml = bankCardRender.solBodyHtml;
  var markInner = bankCardRender.markInner;
  var refreshGlobalRichPreview = bankCardRender.refreshGlobalRichPreview;
  var questionHtml = bankCardRender.questionHtml;
  var autoGrow = bankCardRender.autoGrow;
  var noteItemHtml = bankCardRender.noteItemHtml;
  var noteBoxHtml = bankCardRender.noteBoxHtml;
  var updateNoteToggle = bankCardRender.updateNoteToggle;
  var renderNoteItems = bankCardRender.renderNoteItems;
  var addNote = bankCardRender.addNote;
  var startNoteEdit = bankCardRender.startNoteEdit;
  var finishNoteEdit = bankCardRender.finishNoteEdit;
  var deleteNote = bankCardRender.deleteNote;
  var flushNotes = bankCardRender.flushNotes;
  var remoteThreadFor = bankCardRender.remoteThreadFor;
  var remoteCommentsFor = bankCardRender.remoteCommentsFor;
  var allCommentsFor = bankCardRender.allCommentsFor;
  var commentCountFor = bankCardRender.commentCountFor;
  var qidOfCard = bankCardRender.qidOfCard;
  var formatCommentTime = bankCardRender.formatCommentTime;
  var commentAuthorName = bankCardRender.commentAuthorName;
  var commentSourceName = bankCardRender.commentSourceName;
  var commentTree = bankCardRender.commentTree;
  var commentItemHtml = bankCardRender.commentItemHtml;
  var commentOriginHtml = bankCardRender.commentOriginHtml;
  var commentBoxHtml = bankCardRender.commentBoxHtml;
  var updateCommentToggle = bankCardRender.updateCommentToggle;
  var refreshCommentCounts = bankCardRender.refreshCommentCounts;
  var renderCommentBox = bankCardRender.renderCommentBox;
  var toggleCommentBox = bankCardRender.toggleCommentBox;

  function clearLoadingEtaTimers() {
    if (loadingEtaDelay) { clearTimeout(loadingEtaDelay); loadingEtaDelay = null; }
    if (loadingEtaTick) { clearInterval(loadingEtaTick); loadingEtaTick = null; }
  }
  function stopLoadingEta() {
    clearLoadingEtaTimers();
    loadingEtaKey = ''; loadingEtaStarted = 0; loadingEtaTracker = null;
  }
  function renderListLoading(message, isError, tracker) {
    var host = $('list'); if (!host) return;
    clearLoadingEtaTimers();
    var base = String(message == null ? '' : message).replace(/[…\.]+$/, '');
    if (isError) stopLoadingEta();
    else if (loadingEtaKey !== base) {
      loadingEtaKey = base;
      loadingEtaStarted = Date.now();
      loadingEtaTracker = tracker || null;
    }
    else if (tracker) loadingEtaTracker = tracker;
    host.innerHTML = '<div class="list-loading' + (isError ? ' is-error' : '') + '" role="status"><span class="list-loading-text">' + esc(message) + '</span></div>';
    $('empty').hidden = true;
    $('btnPrev').disabled = true;
    $('btnNext').disabled = true;
    $('pageInfo').textContent = '';
    $('count').textContent = message;
    if (!isError) {
      var textEl = host.querySelector('.list-loading-text');
      var paint = function () {
        if (!document.body.contains(textEl)) return;
        var elapsed = Date.now() - loadingEtaStarted;
        var text = base;
        if (elapsed >= 2000) {
          var remain = estimateLoadingRemaining(loadingEtaTracker, elapsed);
          if (remain == null) text = base + '······' + (loadingEtaTracker && loadingEtaTracker.loaded > 0 ? '正在估算…' : '正在连接…');
          else text = base + '······预计剩余' + remain + '秒';
        }
        textEl.textContent = text;
        $('count').textContent = text;
      };
      var startTick = function () {
        paint();
        loadingEtaTick = setInterval(paint, 500);
      };
      var wait = Math.max(0, 2000 - (Date.now() - loadingEtaStarted));
      if (wait <= 0) startTick();
      else loadingEtaDelay = setTimeout(function () { loadingEtaDelay = null; startTick(); }, wait);
    }
    updateProgress();
    updateFilterBadge();
  }
  function renderPage() {
    var host = $('list'), start = page * PAGE_SIZE, part = view.slice(start, start + PAGE_SIZE);
    stopLoadingEta();
    host.innerHTML = part.map(function (x, i) { return questionHtml(x, start + i); }).join('');
    host.querySelectorAll('.note-input').forEach(autoGrow);
    // 当全部展开打开时，渲染后逐个展开
    if (getChk('inlineSol')) {
      host.querySelectorAll('.sol-toggle:not(.gsol-toggle)').forEach(function (btn) {
        var q = btn.closest('.question'); if (q) toggleLocalSolution(q, btn, true);
      });
      host.querySelectorAll('.gsol-toggle').forEach(function (btn) {
        var q = btn.closest('.question'); if (q) toggleGlobalSolution(q, btn, true);
      });
    }
    var empty = view.length === 0;
    $('empty').hidden = !empty;
    var hasQuery = tokens().length > 0;
    $('btnEmptySearchSol').hidden = !(empty && hasQuery && !isSearchSol());
    $('emptyMsg').textContent = (empty && hasQuery && !isSearchSol())
      ? '没有找到题干匹配的题目。解题方法可能只出现在解析里，可以试试「在解析里再搜一次」。'
      : '没有符合条件的题目，可以换个条件或清除筛选。';
    $('btnPrev').disabled = page === 0;
    $('btnNext').disabled = start + PAGE_SIZE >= view.length;
    updateCount();
    updateProgress();
    typeset(host);
  }

  /* ============ 应用筛选 ============ */
  function applyFilter(keepRandom) {
    if (!keepRandom) {
      randomMode = false; baseView = null;
      var ex = $('btnExitRandom'); if (ex) ex.hidden = true;
      page = pendingUrlPage != null ? pendingUrlPage : 0;
    }
    syncUrlState(false);
    if (volLoading) {
      renderListLoading('正在载入 ' + volLoadingName + '…', false, volLoadingTracker);
      return;
    }
    if (isScope()) {
      if (!GIDX) {
        updateHomeHeader();
        renderListLoading('正在加载全库索引…', false, GIDX_TRACKER);
        if (!scopeWait) {
          scopeWait = loadGlobalIndex().then(function () {
            scopeWait = null;
            if (isScope()) applyFilter(true);
          }, function (e) {
            scopeWait = null;
            if (isScope()) renderListLoading('全库索引加载失败，请重试', true);
            showToast('全库索引加载失败：' + e.message);
          });
        }
        return;
      }
      if (!GIDX.full && tokens().length) {
        updateHomeHeader();
        renderListLoading('正在加载搜索索引…', false, GFULL_TRACKER);
        if (!fullWait) {
          fullWait = loadFullSearchIndex().then(function () {
            fullWait = null;
            if (isScope()) applyFilter(true);
          }, function (e) {
            fullWait = null;
            if (isScope()) renderListLoading('搜索索引加载失败，请重试', true);
            showToast('搜索索引加载失败：' + e.message);
          });
        }
        return;
      }
      if (isSearchSol() && tokens().length && !GSOL) {
        updateHomeHeader();
        renderListLoading('正在加载解析索引…', false, GSOL_TRACKER);
        if (!solWait) {
          solWait = loadSolIndex().then(function () {
            solWait = null;
            if (isScope()) applyFilter(true);
          }, function (e) {
            solWait = null;
            if (isScope()) renderListLoading('解析索引加载失败，请重试', true);
            showToast('解析索引加载失败：' + e.message);
          });
        }
        return;
      }
      if (!GDESC && !descLoading) loadRichDesc().catch(function () {});
      view = globalFilter();
    } else {
      if (!DATA) return;
      view = localFilter();
    }
    sortView();
    if (pendingUrlPage != null) {
      var maxUrlPage = Math.max(0, Math.ceil(view.length / PAGE_SIZE) - 1);
      page = Math.min(Math.max(0, pendingUrlPage), maxUrlPage);
      pendingUrlPage = null;
      syncUrlState(false);
    }
    persistPrefs();
    updateHomeHeader();
    renderPage();
    if (!keepRandom) scrollTop(true);
  }

  /* ============ 随机、跳转、定位 ============ */
  function startRandom(n) {
    if (!view.length) { showToast('当前筛选结果为空，无法抽题'); return; }
    if (!randomMode) baseView = view.slice();
    var fresh = baseView.filter(function (x) { return !ST.done[qkey(x)]; });
    var pool = fresh.length >= n ? fresh.slice() : baseView.slice();
    var take = Math.min(n, pool.length), picked = [];
    for (var i = 0; i < take; i++) {
      var j = Math.floor(Math.random() * pool.length);
      picked.push(pool[j]); pool.splice(j, 1);
    }
    view = picked; page = 0; randomMode = true;
    sortView();
    $('btnExitRandom').hidden = false;
    renderPage();
    scrollTop();
  }
  function exitRandom() {
    if (!randomMode) return;
    view = baseView || view; baseView = null; randomMode = false; page = 0;
    $('btnExitRandom').hidden = true;
    sortView(); persistPrefs(); renderPage();
    scrollTop();
  }
  function volumeByQid(qid) {
    if (!INDEX) return null;
    var n = parseInt(qid, 10); if (!(n >= 1)) return null;
    var seen = 0;
    for (var i = 0; i < INDEX.volumes.length; i++) {
      var v = INDEX.volumes[i];
      if (n > seen && n <= seen + (v.count || 0)) return v;
      seen += (v.count || 0);
    }
    return null;
  }
  function jumpToId(qid) {
    var idx = -1;
    for (var i = 0; i < view.length; i++) if (view[i].qid === qid) { idx = i; break; }
    if (idx >= 0) {
      page = Math.floor(idx / PAGE_SIZE);
      renderPage();
      var el = document.querySelector('#list .question[data-vi="' + idx + '"]');
      scrollToQuestion(el); flashQuestion(el);
      return true;
    }
    if (!INDEX) { showToast('题库索引尚未加载完成'); return false; }
    var v = volumeByQid(qid);
    if (!v) { showToast('没有找到编号 ' + qid + ' 的题目'); return false; }
    ensureVolumeData(v).then(function (data) {
      var q = null;
      for (var j = 0; j < data.questions.length; j++) if (data.questions[j].qid === qid) { q = data.questions[j]; break; }
      if (!q) { showToast('没有找到编号 ' + qid + ' 的题目'); return; }
      openResult(v.id, q.y, q.n);
    }).catch(function (e) { showToast('题目数据加载失败：' + e.message); });
    return true;
  }
  function openResult(vid, y, n) {
    var v = volumeById(vid);
    if (!v) { showToast('没有找到对应的赛事'); return; }
    pendingLocate = { y: y, n: Number(n) };
    resetFilterControls();
    ST.prefs.scopeAll = false; ST.prefs.group = ''; save(); syncScopeUI();
    delete ST.prefs.year; ST.prefs.q = ''; save();
    rebuildVolOptions();
    $('vol').value = v.id; ST.prefs.vol = v.id;
    $('scopeHint').textContent = '当前只搜本赛事。';
    loadVolume(v);
  }
  function doLocate(p) {
    if (!p || !DATA) return;
    var idx = -1;
    for (var i = 0; i < view.length; i++) if (view[i].y === p.y && Number(view[i].n) === p.n) { idx = i; break; }
    if (idx < 0) { showToast('已切换赛事，但当前条件下没有这道题'); return; }
    page = Math.floor(idx / PAGE_SIZE);
    renderPage();
    var cards = document.querySelectorAll('#list .question');
    var want = ((curVol && curVol.id) || '') + '|' + p.y + '|' + p.n;
    var target = null;
    for (var j = 0; j < cards.length; j++) if (cards[j].dataset.k === want) { target = cards[j]; break; }
    if (target) { scrollToQuestion(target); flashQuestion(target); }
  }
  function scrollToQuestion(el) {
    if (!el) return;
    var wrap = document.querySelector('.paper-wrap'); if (!wrap) return;
    var wr = wrap.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top >= wr.top && r.bottom <= wr.bottom) return;
    var top = wrap.scrollTop + (r.top - wr.top) - 12;
    try { wrap.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } catch (e) { wrap.scrollTop = Math.max(0, top); }
  }
  function flashQuestion(el) {
    if (!el) return;
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 1600);
  }

  /* ============ 解析展开/收起 ============ */
  var bankCardActions = window.ZBBankCardActions.create({
    $: $,
    FONT_MIN: FONT_MIN,
    FONT_MAX: FONT_MAX,
    PAGE_SIZE: PAGE_SIZE,
    VER: VER,
    applyFilter: applyFilter,
    autoGrow: autoGrow,
    clearStoredNotes: clearStoredNotes,
    flashQuestion: flashQuestion,
    flushNotes: flushNotes,
    getChk: getChk,
    loadRichDesc: loadRichDesc,
    loadRichSol: loadRichSol,
    markInner: markInner,
    normalizeNoteList: normalizeNoteList,
    notesOf: notesOf,
    renderNoteItems: renderNoteItems,
    renderPage: renderPage,
    save: save,
    scrollToQuestion: scrollToQuestion,
    showToast: showToast,
    solBodyHtml: solBodyHtml,
    tokens: tokens,
    totalNoteCount: totalNoteCount,
    typeset: typeset,
    updateProgress: updateProgress,
    getST: function () { return ST; },
    getView: function () { return view; },
    getMathRedraw: function () { return mathRedraw; }
  });
  var setSolCopyVisible = bankCardActions.setSolCopyVisible;
  var legacyCopyText = bankCardActions.legacyCopyText;
  var copyText = bankCardActions.copyText;
  var questionMarkdown = bankCardActions.questionMarkdown;
  var solutionMarkdown = bankCardActions.solutionMarkdown;
  var copyCardMarkdown = bankCardActions.copyCardMarkdown;
  var toggleLocalSolution = bankCardActions.toggleLocalSolution;
  var toggleGlobalSolution = bankCardActions.toggleGlobalSolution;
  var expandAllVisible = bankCardActions.expandAllVisible;
  var closeCardMenus = bankCardActions.closeCardMenus;
  var toggleQMenu = bankCardActions.toggleQMenu;
  var toggleMark = bankCardActions.toggleMark;
  var toggleNoteBox = bankCardActions.toggleNoteBox;
  var setNoteStatus = bankCardActions.setNoteStatus;
  var handleCardAct = bankCardActions.handleCardAct;
  var stamp = bankCardActions.stamp;
  var downloadText = bankCardActions.downloadText;
  var exportRecords = bankCardActions.exportRecords;
  var exportNotes = bankCardActions.exportNotes;
  var importRecords = bankCardActions.importRecords;
  var clearRecords = bankCardActions.clearRecords;
  var openQuestionImages = bankCardActions.openQuestionImages;
  var applyFont = bankCardActions.applyFont;
  var setFont = bankCardActions.setFont;
  var setFontValue = bankCardActions.setFontValue;
  var applyTheme = bankCardActions.applyTheme;
  var toggleTheme = bankCardActions.toggleTheme;
  var hardReload = bankCardActions.hardReload;
  function clearContentCache() {
    try { sessionStorage.setItem('zhibank_content_bust', String(Date.now())); } catch (e) {}
    // 清空当前页面内存里的清单/索引/卷缓存；随后整页重新加载，释放全部运行时缓存。
    loaded = {}; volumeLoads = {}; volumeTrackers = {};
    GIDX = null; GDESC = null; GSOL = null; GRICH = null;
    gLoading = false; descLoading = null; solLoading = false; richLoading = null;
    scopeWait = null; solWait = null; fullWait = null; globalWarmStarted = false; volumeWarmStarted = false;
    volLoading = null; volLoadingName = ''; pendingLocate = null;
    volLoadingTracker = null; GIDX_TRACKER = null; GFULL_TRACKER = null; GSOL_TRACKER = null;
    stopLoadingEta();
    showToast('已清空缓存，正在重新加载…');
    var redirect = function () { hardReload(); };
    ZBC.clearAllCaches().then(redirect, redirect);
  }
  function clearPreferences() {
    clearingPrefs = true;
    ST.prefs = {};
    save();
    var u = new URL(location.href);
    URLS.keys.forEach(function (k) { u.searchParams.delete(k); });
    u.searchParams.set('_v', VER); u.searchParams.set('_t', Date.now().toString());
    location.replace(u.toString());
  }
  function resetEverything() {
    if (!confirm('全部初始化会清除本机所有偏好、缓存文件和学习记录（做过、收藏、错题、笔记）。此操作不可撤销，继续吗？')) return;
    clearingPrefs = true;
    ST = { done: {}, star: {}, wrong: {}, notes: {}, prefs: {} };
    save();
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('zhibank_') === 0) localStorage.removeItem(k); });
      Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('zhibank_') === 0) sessionStorage.removeItem(k); });
    } catch (e) {}
    save();
    try { sessionStorage.setItem('zhibank_content_bust', String(Date.now())); } catch (e) {}
    var u = new URL(location.href);
    URLS.keys.forEach(function (k) { u.searchParams.delete(k); });
    u.searchParams.set('_v', VER); u.searchParams.set('_t', Date.now().toString());
    var go = function () { location.replace(u.toString()); };
    // 笔记在 IndexedDB 时也要等它真正清空（队列中可能还有刚排入的保存）再重载。
    Promise.all([ZBC.clearAllCaches(), clearStoredNotes()]).then(go, go);
  }

  /* ============ 抽屉、菜单、弹窗 ============ */
  function openDrawer() {
    $('filterDrawer').classList.add('open'); $('filterDrawer').setAttribute('aria-hidden', 'false');
    $('scrim').hidden = false; $('btnFilter').setAttribute('aria-expanded', 'true');
    document.body.classList.add('no-scroll');
  }
  function closeDrawer() {
    $('filterDrawer').classList.remove('open'); $('filterDrawer').setAttribute('aria-hidden', 'true');
    $('scrim').hidden = true; $('btnFilter').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('no-scroll');
  }
  function toggleTopMenu(force) {
    var p = $('menuPanel'), b = $('btnMenu');
    var open = force !== undefined ? !!force : p.hidden;
    p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      updateContentVersionUI();
      var cvInput = $('contentVersionInput'); if (cvInput) cvInput.value = '';
    }
  }
  function openJump() { $('jumpModal').hidden = false; $('jumpInput').value = ''; setTimeout(function () { try { $('jumpInput').focus(); } catch (e) {} }, 30); }
  function closeJump() { $('jumpModal').hidden = true; }
  function confirmJump() {
    var raw = String($('jumpInput').value).trim().replace(/^#\s*/, '');
    if (/^\d{1,5}$/.test(raw)) raw = ('00000' + raw).slice(-5);
    if (!/^\d{5}$/.test(raw)) {
      showToast('请输入五位题目编号，例如 00001');
      $('jumpInput').focus();
      try { $('jumpInput').select(); } catch (e) {}
      return;
    }
    if (jumpToId(raw)) closeJump();
  }
  function openRandom() {
    $('randomModal').hidden = false;
    var last = parseInt(ST.prefs.randomCount, 10);
    $('randomInput').value = (isFinite(last) && last >= 1) ? String(last) : '';
    setTimeout(function () {
      try { $('randomInput').focus(); $('randomInput').select(); } catch (e) {}
    }, 30);
  }
  function closeRandom() { $('randomModal').hidden = true; }
  function confirmRandom() {
    var raw = String($('randomInput').value).trim();
    var n = Number(raw);
    if (!/^\d+$/.test(raw) || !isFinite(n) || n < 1 || Math.floor(n) !== n) {
      showToast('请输入正整数');
      $('randomInput').focus();
      try { $('randomInput').select(); } catch (e) {}
      return;
    }
    ST.prefs.randomCount = n; save();
    closeRandom();
    startRandom(n);
  }

  function resetFilterControls() {
    $('q').value = '';
    $('dMin').value = 0; $('dMax').value = 7; $('eMin').value = 0; $('eMax').value = 5;
    syncDif(); syncEle();
    ['onlyHasSol', 'onlyStar', 'onlyWrong', 'onlyDone', 'onlyUndone'].forEach(function (id) { setChk(id, false); });
    ST.prefs.years = null; ST.prefs.yearsVol = null;
    ST.prefs.events = null; ST.prefs.eventsGroup = null;
    delete ST.prefs.year;
    setCats(CATS.slice());
  }
  function resetFilters() {
    resetFilterControls();
    if (!INDEX) { applyFilter(); return; }
    rebuildVolOptions();
    if (isScope()) buildEventFilter(); else buildYears();
    save();
    applyFilter();
  }

  /* ============ 统一自定义下拉框 ============ */
  var bankSelect = window.ZBBankSelect.create({ $: $ });
  var selectOptionText = bankSelect.selectOptionText;
  var setSelectActive = bankSelect.setSelectActive;
  var moveSelectActive = bankSelect.moveSelectActive;
  var positionSelectPopover = bankSelect.positionSelectPopover;
  var closeSelect = bankSelect.closeSelect;
  var openSelect = bankSelect.openSelect;
  var chooseSelectValue = bankSelect.chooseSelectValue;
  var initSelectMenus = bankSelect.initSelectMenus;

  function bindEvents() {
    // 题目配图：当前 CDN 加载失败时自动切换到备用 CDN
    document.addEventListener('error', function (e) {
      var img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.getAttribute('data-content-fallback')) return;
      var list = img.getAttribute('data-content-fallback').split('|').filter(Boolean);
      var index = parseInt(img.getAttribute('data-fallback-index') || '0', 10);
      if (!(index >= 0) || index >= list.length) return;
      img.setAttribute('data-fallback-index', String(index + 1));
      img.src = list[index];
    }, true);
    // 搜索：点击「搜索」或按回车执行；搜解析只切换解析检索，不改变当前题库
    $('q').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); applyFilter(); }
    });
    $('btnSearch').addEventListener('click', function () { applyFilter(); });
    $('btnSearchSol').addEventListener('click', function () {
      ST.prefs.searchSol = !isSearchSol(); save(); syncSearchSol();
      applyFilter();
    });

    // 抽屉
    $('btnFilter').addEventListener('click', function () { openDrawer(); });
    $('filterClose').addEventListener('click', closeDrawer);
    $('btnFilterDone').addEventListener('click', closeDrawer);
    $('scrim').addEventListener('click', closeDrawer);
    $('btnReset').addEventListener('click', resetFilters);
    $('btnEmptyReset').addEventListener('click', resetFilters);
    $('btnEmptySearchSol').addEventListener('click', function () {
      ST.prefs.searchSol = true; save(); syncSearchSol();
      applyFilter();
    });

    // 多选筛选的一键全选 / 全不选
    $('yearsAll').addEventListener('click', function () {
      if (!DATA) return;
      setYearsSelection((DATA.years || []).slice()); applyFilter();
    });
    $('yearsNone').addEventListener('click', function () {
      if (!DATA) return;
      setYearsSelection([]); applyFilter();
    });
    $('eventsAll').addEventListener('click', function () {
      if (!INDEX) return;
      setEventsSelection(groupVolumes().map(function (v) { return v.id; })); applyFilter();
    });
    $('eventsNone').addEventListener('click', function () {
      if (!INDEX) return;
      setEventsSelection([]); applyFilter();
    });
    $('catsAll').addEventListener('click', function () {
      setCats(CATS.slice()); applyFilter();
    });
    $('catsNone').addEventListener('click', function () {
      setCats([]); applyFilter();
    });

    // 来源下拉：全库、来源库与单个赛事同级
    $('vol').addEventListener('change', function () {
      var val = this.value;
      if (val === 'all' || val.indexOf('group:') === 0) {
        volLoading = null; volLoadingName = ''; pendingLocate = null;
        ST.prefs.scopeAll = true;
        ST.prefs.group = val === 'all' ? '' : val.slice(6);
        ST.prefs.events = null; ST.prefs.eventsGroup = null;
        ST.prefs.years = null; ST.prefs.yearsVol = null;
        delete ST.prefs.year;
        ST.prefs.q = ''; $('q').value = '';
        save(); rebuildVolOptions(); syncScopeUI(); buildEventFilter(); applyFilter();
        return;
      }
      var v = volumeById(val); if (!v) return;
      pendingLocate = null;
      ST.prefs.scopeAll = false;
      ST.prefs.group = '';
      ST.prefs.vol = v.id; ST.prefs.years = null; ST.prefs.yearsVol = null;
      delete ST.prefs.year;
      ST.prefs.q = ''; $('q').value = '';
      save(); syncScopeUI();
      loadVolume(v);
    });

    // 范围滑块
    ['dMin', 'dMax', 'eMin', 'eMax'].forEach(function (id) {
      $(id).addEventListener('input', function () { onRangeInput(id); });
      $(id).addEventListener('change', function () { onRangeInput(id); applyFilter(); });
    });
    // 复选开关
    $('onlyStar').addEventListener('change', function () { applyFilter(); });
    $('onlyWrong').addEventListener('change', function () { applyFilter(); });
    $('onlyHasSol').addEventListener('change', function () { applyFilter(); });
    $('onlyDone').addEventListener('change', function () { if (this.checked) setChk('onlyUndone', false); applyFilter(); });
    $('onlyUndone').addEventListener('change', function () { if (this.checked) setChk('onlyDone', false); applyFilter(); });
    $('inlineSol').addEventListener('change', function () { ST.prefs.inlineSol = this.checked; save(); applyFilter(); });

    // 顶栏更多菜单
    $('btnMenu').addEventListener('click', function (e) { e.stopPropagation(); toggleTopMenu(); });
    $('contentVersionForm').addEventListener('submit', function (e) { e.preventDefault(); pinCustomContentVersion(); });
    $('btnContentLatest').addEventListener('click', function (e) { e.stopPropagation(); switchContentVersion('latest'); });
    $('menuPanel').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button') : null;
      if (!t || t.id === 'fontDown' || t.id === 'fontUp' || t.id === 'btnTheme') return;
      if (t.id === 'btnExpandAll' || t.id === 'btnCollapseAll') { expandAllVisible(t.id === 'btnExpandAll'); toggleTopMenu(false); return; }
      if (t.id === 'btnJump') { toggleTopMenu(false); openJump(); return; }
      if (t.id === 'btnRandom10') { toggleTopMenu(false); openRandom(); return; }
      if (t.id === 'btnExport') { exportRecords(); toggleTopMenu(false); return; }
      if (t.id === 'btnExportNotes') { exportNotes(); toggleTopMenu(false); return; }
      if (t.id === 'btnImport') { $('fileImport').click(); toggleTopMenu(false); return; }
      if (t.id === 'btnClear') { toggleTopMenu(false); clearRecords(); return; }
      if (t.id === 'btnClearCache') { toggleTopMenu(false); clearContentCache(); return; }
      if (t.id === 'btnClearPrefs') { toggleTopMenu(false); clearPreferences(); return; }
      if (t.id === 'btnResetAll') { toggleTopMenu(false); resetEverything(); return; }
      if (t.id === 'btnReload') { toggleTopMenu(false); hardReload(); return; }
    });
    $('fontDown').addEventListener('click', function (e) { e.stopPropagation(); setFont(-10); });
    $('fontUp').addEventListener('click', function (e) { e.stopPropagation(); setFont(10); });
    $('fontLabel').addEventListener('change', function () { setFontValue(this.value); });
    $('fontLabel').addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); setFontValue(this.value); this.blur(); }
      else if (e.key === 'Escape') { this.value = String(Math.max(FONT_MIN, Math.min(FONT_MAX, Number(ST.prefs.font) || 100))); this.blur(); }
    });
    $('btnTheme').addEventListener('click', function (e) { e.stopPropagation(); toggleTheme(); });
    $('fileImport').addEventListener('change', function () { if (this.files && this.files[0]) importRecords(this.files[0]); this.value = ''; });

    // 头部操作
    $('btnRandom1').addEventListener('click', openRandom);
    $('btnExitRandom').addEventListener('click', exitRandom);
    $('sortBy').addEventListener('change', function () {
      ST.prefs.sort = this.value; save();
      if (randomMode) { sortView(); page = 0; renderPage(); scrollTop(true); }
      else applyFilter();
    });
    $('btnPrev').addEventListener('click', function () { if (page > 0) { page--; syncUrlState(false); renderPage(); scrollTop(); } });
    $('btnNext').addEventListener('click', function () { page++; syncUrlState(false); renderPage(); scrollTop(); });
    $('pageSize').addEventListener('change', function () {
      var raw = String(this.value).trim();
      if (!/^\d+$/.test(raw) || !isFinite(Number(raw)) || parseInt(raw, 10) < 1) {
        showToast('请输入正整数');
        this.value = String(PAGE_SIZE);
        return;
      }
      var v = parseInt(raw, 10);
      var start = page * PAGE_SIZE;
      PAGE_SIZE = v;
      ST.prefs.pageSize = v; save();
      page = Math.floor(start / v);
      syncUrlState(false);
      renderPage();
      scrollTop(true);
    });

    // 列表事件委托
    var list = $('list');
    list.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var q = t.closest('.question');
      if (!q) return;
      var mark = t.closest('.mark-btn');
      if (mark) { toggleMark(q, mark.dataset.act); return; }
      var more = t.closest('.more-toggle');
      if (more) { toggleQMenu(q, more); return; }
      var cardAct = t.closest('[data-card-act]');
      if (cardAct) { handleCardAct(cardAct.dataset.cardAct, q); closeCardMenus(); return; }
      var copyBtn = t.closest('.copy-toggle');
      if (copyBtn) { copyCardMarkdown(q, copyBtn, copyBtn.classList.contains('copy-sol-md') ? 'sol' : 'q'); return; }
      var noteToggle = t.closest('.note-toggle');
      if (noteToggle) { toggleNoteBox(q, true); return; }
      var noteNew = t.closest('.note-new');
      if (noteNew) { addNote(q); return; }
      var noteEdit = t.closest('.note-edit');
      if (noteEdit) { startNoteEdit(q, noteEdit.closest('.note-item')); return; }
      var noteSave = t.closest('.note-save');
      if (noteSave) { finishNoteEdit(q, true); return; }
      var noteCancel = t.closest('.note-cancel');
      if (noteCancel) { finishNoteEdit(q, false); return; }
      var noteDel = t.closest('.note-del');
      if (noteDel) { deleteNote(q, noteDel.closest('.note-item')); return; }
      var noteClose = t.closest('.note-close');
      if (noteClose) { toggleNoteBox(q, false); return; }
      var commentToggle = t.closest('.comment-toggle');
      if (commentToggle) { toggleCommentBox(q, true); return; }
      var commentClose = t.closest('.comment-close');
      if (commentClose) { toggleCommentBox(q, false); return; }
      var solBtn = t.closest('.sol-toggle');
      if (solBtn) { if (solBtn.classList.contains('gsol-toggle')) toggleGlobalSolution(q, solBtn); else toggleLocalSolution(q, solBtn); return; }
      var origin = t.closest('.open-origin');
      if (origin) { openResult(origin.dataset.vid, origin.dataset.y, origin.dataset.n); return; }
      var img = t.closest('img');
      if (img && img.closest('.q-body, .solution-body')) { openQuestionImages(q, img); return; }
      closeCardMenus();
    });
    list.addEventListener('input', function (e) {
      var ta = e.target && e.target.closest ? e.target.closest('.note-input') : null;
      if (!ta) return;
      var q = ta.closest('.question'), item = ta.closest('.note-item'); if (!q || !item) return;
      var k = q.dataset.k, val = ta.value, nid = item.dataset.nid;
      autoGrow(ta);
      var arr = notesOf(k); if (!Array.isArray(ST.notes[k])) ST.notes[k] = arr;
      var n = null;
      for (var i = 0; i < arr.length; i++) if (arr[i].id === nid) { n = arr[i]; break; }
      if (!n && val) {
        n = { id: nid || makeNoteId(), text: '', at: Date.now(), updatedAt: Date.now() };
        arr.push(n); item.dataset.nid = n.id;
      }
      if (n) {
        n.text = val; n.updatedAt = Date.now(); if (!n.at) n.at = n.updatedAt;
        var tm = item.querySelector('.note-time'); if (tm) tm.textContent = formatCommentTime(n.updatedAt);
      }
      updateNoteToggle(q, k);
      setNoteStatus(q, '保存中…');
      clearTimeout(q._noteTimer);
      q._noteTimer = setTimeout(function () { save(); setNoteStatus(q, '已保存'); }, 300);
    });
    // 跳题弹窗
    $('jumpClose').addEventListener('click', closeJump);
    $('jumpCancel').addEventListener('click', closeJump);
    $('jumpConfirm').addEventListener('click', confirmJump);
    $('jumpModal').addEventListener('click', function (e) { if (e.target === this) closeJump(); });
    $('jumpInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') confirmJump(); });

    // 随机抽题弹窗
    $('randomClose').addEventListener('click', closeRandom);
    $('randomCancel').addEventListener('click', closeRandom);
    $('randomConfirm').addEventListener('click', confirmRandom);
    $('randomModal').addEventListener('click', function (e) { if (e.target === this) closeRandom(); });
    $('randomInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); confirmRandom(); } });

    // 全局点击：关菜单
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!$('menuPanel').hidden && !(t.closest && t.closest('.menu-anchor'))) toggleTopMenu(false);
      if (!(t.closest && t.closest('.q-more'))) closeCardMenus();
    });
    // 键盘
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('jumpModal').hidden) { closeJump(); return; }
        if (!$('randomModal').hidden) { closeRandom(); return; }
        if ($('filterDrawer').classList.contains('open')) { closeDrawer(); return; }
        if (!$('menuPanel').hidden) { toggleTopMenu(false); return; }
        closeCardMenus(); return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && $('jumpModal').hidden && $('randomModal').hidden && $('selectPopover').hidden) {
          e.preventDefault(); $('q').focus(); $('q').select();
        }
      }
    });
    window.addEventListener('pagehide', flushNotes);
    window.addEventListener('beforeunload', flushNotes);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flushNotes(); });
  }
  function scrollTop(instant) {
    var wrap = document.querySelector('.paper-wrap'); if (!wrap) return;
    try { wrap.scrollTo({ top: 0, behavior: instant ? 'auto' : 'smooth' }); }
    catch (e) { wrap.scrollTop = 0; }
  }

  /* ============ 数学背景：缓慢变化的曲线 ============ */
  var bankBackground = window.ZBBankBackground.create({
    $: $,
    setRedraw: function (redraw) { mathRedraw = redraw; }
  });
  var initMathScene = bankBackground.init;

  function restorePrefsUI() {
    var p = ST.prefs;
    $('q').value = p.q || '';
    $('dMin').value = p.d != null && p.d !== '' ? p.d : 0;
    $('dMax').value = p.dMax != null && p.dMax !== '' ? p.dMax : 7;
    $('eMin').value = p.e != null && p.e !== '' ? p.e : 0;
    $('eMax').value = p.eMax != null && p.eMax !== '' ? p.eMax : 5;
    syncDif(); syncEle();
    setChk('inlineSol', !!p.inlineSol);
    setChk('onlyHasSol', !!p.hasSol);
    setChk('onlyStar', !!p.onlyStar);
    setChk('onlyWrong', !!p.onlyWrong);
    setChk('onlyDone', !!p.onlyDone);
    setChk('onlyUndone', !!p.onlyUndone && !getChk('onlyDone'));
    $('sortBy').value = p.sort || '';
    if ($('sortBy').value !== (p.sort || '')) $('sortBy').value = '';
    var ps = parseInt(p.pageSize, 10);
    if (!isFinite(ps) || ps < 1) ps = 5;
    PAGE_SIZE = ps;
    if ($('pageSize')) $('pageSize').value = String(ps);
    syncScopeUI();
  }

  var initialUrlState = URLS.read(location.search);
  if (initialUrlState) applyUrlStateToPrefs(initialUrlState);
  applyFont();
  applyTheme();
  restorePrefsUI();
  bindEvents();
  updateContentVersionUI();
  window.addEventListener('popstate', handlePopState);
  initSelectMenus();
  renderBgFormulas();
  initMathScene();

  // 先探测并恢复 IndexedDB 笔记；不可用/失败时 initNotesStorage 内部留在 localStorage。
  // 清单加载与此并行，等两者都就绪后才首次渲染题目，避免只显示旧 localStorage 里的笔记。
  var notesStorageReady = initNotesStorage();
  loadLibrary().then(function (lib) {
    return notesStorageReady.then(function () { return lib; });
  }).then(function (lib) {
    INDEX = lib;
    GVOL = {}; VOL_NAME = {};
    lib.volumes.forEach(function (v) { GVOL[v.id] = v.group || ''; VOL_NAME[v.id] = v.name || v.id; });
    loadComments().then(function () { refreshCommentCounts(); });
    normalizeGroup();
    buildCats();
    var list = groupVolumes();
    var wanted = volumeById(ST.prefs.vol);
    if (!wanted || list.indexOf(wanted) < 0) wanted = list[0] || INDEX.volumes[0];
    curVol = wanted;
    rebuildVolOptions();
    if (isScope()) buildEventFilter();
    updateHomeHeader();
    if (isScope()) $('scopeHint').textContent = '正在加载全库索引…';
    else $('scopeHint').textContent = '当前只搜本赛事。';
    loadVolume(curVol);
  }).catch(function (e) {
    $('volName').textContent = '加载失败';
    showToast('全库结构加载失败：' + e.message);
  });

})();

    }
  };
})();
