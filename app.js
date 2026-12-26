/* 题库 · 前端交互 */
(function () {
  'use strict';

  var VER = '0.9.0';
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
  var NOTES_IDB_NAME = 'zhibank-notes';
  var NOTES_IDB_VERSION = 1;
  var NOTES_IDB_STORE = 'notes';
  var NOTES_IDB_RECORD_KEY = 'current';
  var notesStorageMode = 'localstorage';
  var notesDatabase = null;
  var notesDatabasePromise = null;
  var notesWriteQueue = Promise.resolve();
  var ST = { done: {}, star: {}, wrong: {}, notes: {}, prefs: {} };
  try {
    var savedRaw = localStorage.getItem(LS);
    if (savedRaw) {
      var savedObj = JSON.parse(savedRaw) || {};
      ST.done = savedObj.done || {}; ST.star = savedObj.star || {};
      ST.wrong = savedObj.wrong || {}; ST.notes = savedObj.notes || {};
      ST.prefs = savedObj.prefs || {};
    }
  } catch (e) {}
  function progressRecordForLocalStorage(includeNotes) {
    var record = { done: ST.done, star: ST.star, wrong: ST.wrong, prefs: ST.prefs };
    if (includeNotes) record.notes = ST.notes;
    return record;
  }
  function saveProgressRecord(includeNotes) {
    try { localStorage.setItem(LS, JSON.stringify(progressRecordForLocalStorage(includeNotes))); return true; } catch (e) { return false; }
  }
  function save() {
    saveProgressRecord(notesStorageMode !== 'indexeddb');
    if (notesStorageMode === 'indexeddb') queueNotesWriteToIndexedDb();
  }
  var noteSeq = 0;
  function makeNoteId() {
    noteSeq++;
    return 'n' + Date.now().toString(36) + noteSeq.toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function normalizeNoteList(value) {
    var src;
    if (Array.isArray(value)) src = value;
    else if (typeof value === 'string' && value.trim()) src = [value];
    else src = [];
    var out = [];
    src.forEach(function (item) {
      var text = typeof item === 'string' ? item : (item && typeof item.text === 'string' ? item.text : '');
      if (!text || !text.trim()) return;
      var at = item && typeof item === 'object' ? Number(item.at) || 0 : 0;
      out.push({
        id: item && typeof item === 'object' && item.id ? String(item.id) : makeNoteId(),
        text: text,
        at: at || Date.now(),
        updatedAt: item && typeof item === 'object' ? Number(item.updatedAt) || at || 0 : 0
      });
    });
    return out;
  }
  Object.keys(ST.notes).forEach(function (k) {
    var arr = normalizeNoteList(ST.notes[k]);
    if (arr.length) ST.notes[k] = arr; else delete ST.notes[k];
  });
  function notesOf(k) {
    var v = ST.notes[k];
    if (!v) return [];
    if (!Array.isArray(v)) {
      v = normalizeNoteList(v);
      if (v.length) ST.notes[k] = v; else delete ST.notes[k];
    }
    return v;
  }
  function totalNoteCount() {
    var n = 0;
    Object.keys(ST.notes).forEach(function (k) { n += notesOf(k).length; });
    return n;
  }

  /* ============ 题库笔记存储：IndexedDB 优先，失败回退 localStorage ============ */
  function normalizeNotesMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      var arr = normalizeNoteList(raw[k]);
      if (arr.length) out[k] = arr;
    });
    return out;
  }
  function noteUpdatedTime(note) {
    return Number(note && (note.updatedAt || note.at)) || 0;
  }
  function mergeNotesMaps(indexedNotes, localNotes) {
    var out = normalizeNotesMap(indexedNotes);
    var incoming = normalizeNotesMap(localNotes);
    Object.keys(incoming).forEach(function (k) {
      var current = out[k] ? out[k].slice() : [];
      var byId = {};
      current.forEach(function (note, i) { byId[note.id] = i; });
      incoming[k].forEach(function (note) {
        if (!Object.prototype.hasOwnProperty.call(byId, note.id)) {
          byId[note.id] = current.length;
          current.push(note);
        } else {
          var index = byId[note.id];
          // 旧版/降级期间写入 localStorage 的笔记同 id 较新时覆盖 IndexedDB 中较旧的那条。
          if (noteUpdatedTime(note) >= noteUpdatedTime(current[index])) current[index] = note;
        }
      });
      if (current.length) out[k] = current;
    });
    return out;
  }
  function openNotesDatabase() {
    if (notesDatabase) return Promise.resolve(notesDatabase);
    if (notesDatabasePromise) return notesDatabasePromise;
    notesDatabasePromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('IndexedDB notes open timeout'));
      }, 3000);
      var request;
      try {
        request = window.indexedDB.open(NOTES_IDB_NAME, NOTES_IDB_VERSION);
      } catch (error) {
        clearTimeout(timer);
        reject(error);
        return;
      }
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(NOTES_IDB_STORE)) db.createObjectStore(NOTES_IDB_STORE);
      };
      request.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(request.error || new Error('IndexedDB notes open failed'));
      };
      request.onblocked = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('IndexedDB notes open blocked'));
      };
      request.onsuccess = function () {
        if (settled) {
          try { request.result.close(); } catch (error) {}
          return;
        }
        settled = true;
        clearTimeout(timer);
        var db = request.result;
        db.onversionchange = function () {
          try { db.close(); } catch (error) {}
          if (notesDatabase === db) {
            notesDatabase = null;
            notesDatabasePromise = null;
          }
        };
        notesDatabase = db;
        resolve(db);
      };
    }).catch(function (error) {
      notesDatabasePromise = null;
      throw error;
    });
    return notesDatabasePromise;
  }
  function notesStoreRequest(mode, operation) {
    return openNotesDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction, request;
        try {
          transaction = db.transaction(NOTES_IDB_STORE, mode);
          request = operation(transaction.objectStore(NOTES_IDB_STORE));
        } catch (error) {
          reject(error);
          return;
        }
        var value;
        var finished = false;
        function fail(error) {
          if (finished) return;
          finished = true;
          reject(error);
        }
        request.onsuccess = function () { value = request.result; };
        request.onerror = function () { fail(request.error || new Error('IndexedDB notes request failed')); };
        transaction.oncomplete = function () {
          if (finished) return;
          finished = true;
          resolve(value);
        };
        transaction.onerror = function () { fail(transaction.error || request.error || new Error('IndexedDB notes transaction failed')); };
        transaction.onabort = function () { fail(transaction.error || new Error('IndexedDB notes transaction aborted')); };
      });
    });
  }
  function readIndexedDbNotes(value) {
    if (value && typeof value === 'object' && value.schemaVersion === 1
      && value.notes && typeof value.notes === 'object' && !Array.isArray(value.notes)) return value.notes;
    return null;
  }
  function writeNotesToDatabase(notes) {
    return notesStoreRequest('readwrite', function (store) {
      return store.put({ schemaVersion: 1, savedAt: Date.now(), notes: notes }, NOTES_IDB_RECORD_KEY);
    }).then(function () { return true; });
  }
  function fallbackNotesToLocalStorage() {
    if (notesDatabase) {
      try { notesDatabase.close(); } catch (error) {}
      notesDatabase = null;
      notesDatabasePromise = null;
    }
    notesStorageMode = 'localstorage';
    return saveProgressRecord(true);
  }
  function queueNotesWriteToIndexedDb() {
    var snapshot;
    try { snapshot = JSON.parse(JSON.stringify(ST.notes || {})); } catch (error) { snapshot = {}; }
    notesWriteQueue = notesWriteQueue.then(function () {
      if (notesStorageMode !== 'indexeddb') return false;
      return writeNotesToDatabase(snapshot).then(function () {
        return true;
      }, function () {
        fallbackNotesToLocalStorage();
        return false;
      });
    });
    return notesWriteQueue;
  }
  function clearStoredNotes() {
    notesWriteQueue = notesWriteQueue.then(function () {
      // 即使当前是 localStorage 回退模式，也要清掉可能更早写入的 IDB 副本，避免以后恢复 IDB 时旧笔记复活。
      if (!window.indexedDB) return false;
      return notesStoreRequest('readwrite', function (store) {
        return store.delete(NOTES_IDB_RECORD_KEY);
      }).then(function () { return true; }, function () { return false; });
    });
    return notesWriteQueue;
  }
  async function initNotesStorage() {
    try {
      if (!ZBC || typeof ZBC.checkIndexedDBUsable !== 'function') return false;
      var probe = await ZBC.checkIndexedDBUsable(3000);
      if (!probe.supported) return false;
      var storedValue = await notesStoreRequest('readonly', function (store) {
        return store.get(NOTES_IDB_RECORD_KEY);
      });
      var indexedNotes = readIndexedDbNotes(storedValue) || {};
      var mergedNotes = mergeNotesMaps(indexedNotes, ST.notes);
      // 首次迁移或降级期间产生的新笔记在这里合并并写回；写入成功后才切到 IndexedDB 主存储。
      await writeNotesToDatabase(mergedNotes);
      ST.notes = mergedNotes;
      notesStorageMode = 'indexeddb';
      saveProgressRecord(false);
      return true;
    } catch (error) {
      if (notesDatabase) {
        try { notesDatabase.close(); } catch (closeError) {}
        notesDatabase = null;
        notesDatabasePromise = null;
      }
      notesStorageMode = 'localstorage';
      return false;
    }
  }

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
    if (!GDESC || !GIDX || !isScope()) return;
    var host = $('list'); if (!host) return;
    var toks = tokens();
    host.querySelectorAll('.question').forEach(function (card) {
      var x = view[Number(card.dataset.vi)];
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
    return REMOTE_COMMENTS && REMOTE_COMMENTS.threads ? REMOTE_COMMENTS.threads[qid] : null;
  }
  function remoteCommentsFor(qid) {
    var t = remoteThreadFor(qid);
    return t && Array.isArray(t.comments) ? t.comments : [];
  }
  function allCommentsFor(qid) { return remoteCommentsFor(qid).slice(); }
  function commentCountFor(qid) { return allCommentsFor(qid).length; }
  function qidOfCard(q) {
    var x = view[Number(q.dataset.vi)];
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
    var defaultSource = REMOTE_COMMENTS && REMOTE_COMMENTS.source ? REMOTE_COMMENTS.source.name : '';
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
    empty.textContent = !REMOTE_COMMENTS ? '正在载入评论…' :
      (REMOTE_COMMENTS.error ? '评论载入失败，请稍后再试。' : '还没有评论。');
    updateCommentToggle(q, qid);
  }
  function toggleCommentBox(q, show) {
    var box = q.querySelector('.comment-box'); if (!box) return;
    if (show === false) { box.hidden = true; return; }
    box.hidden = false; renderCommentBox(q);
    if (!REMOTE_COMMENTS) {
      loadComments().then(function () { if (!box.hidden) { renderCommentBox(q); refreshCommentCounts(); } });
    }
    box.scrollTop = 0;
  }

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
    var x = view[Number(q.dataset.vi)]; if (!x) { showToast('没有找到题目内容'); return; }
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
      var item = view[vi];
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
    var on = !ST[act][k];
    if (on) ST[act][k] = 1; else delete ST[act][k];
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
      if (!(vi + 1 < view.length)) { showToast('已经是当前结果的最后一题'); return; }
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
      done: ST.done, star: ST.star, wrong: ST.wrong, notes: ST.notes
    };
    var text = JSON.stringify(payload, null, 2);
    if (downloadText('题库记录_' + stamp() + '.json', text, 'application/json;charset=utf-8')) {
      showToast('已导出：做过 ' + Object.keys(ST.done).length + ' 题，收藏 ' + Object.keys(ST.star).length +
        ' 题，错题 ' + Object.keys(ST.wrong).length + ' 题，笔记 ' + totalNoteCount() + ' 条');
    } else {
      window.prompt('自动下载失败，请复制以下记录：', text);
    }
  }
  function exportNotes() {
    flushNotes();
    var keys = Object.keys(ST.notes).filter(function (k) { return notesOf(k).length; });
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
      if (o.done && typeof o.done === 'object') for (key in o.done) if (o.done[key]) { ST.done[key] = 1; nd++; }
      if (o.star && typeof o.star === 'object') for (key in o.star) if (o.star[key]) { ST.star[key] = 1; ns++; }
      if (o.wrong && typeof o.wrong === 'object') for (key in o.wrong) if (o.wrong[key]) { ST.wrong[key] = 1; nw++; }
      if (o.notes && typeof o.notes === 'object') for (key in o.notes) {
        var incomingNotes = normalizeNoteList(o.notes[key]);
        if (incomingNotes.length) { ST.notes[key] = incomingNotes; nn += incomingNotes.length; }
      }
      save(); updateProgress(); applyFilter();
      showToast('导入完成：做过 ' + nd + '、收藏 ' + ns + '、错题 ' + nw + '、笔记 ' + nn);
    };
    reader.onerror = function () { alert('读取文件失败，导入取消。'); };
    reader.readAsText(file, 'utf-8');
  }
  function clearRecords() {
    if (!confirm('清除本机全部学习记录和笔记？此操作不可撤销。')) return;
    ST.done = {}; ST.star = {}; ST.wrong = {}; ST.notes = {};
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
    var f = Number(ST.prefs.font) || 100;
    f = Math.max(FONT_MIN, Math.min(FONT_MAX, f));
    document.documentElement.style.fontSize = (16 * f / 100) + 'px';
    $('fontLabel').value = String(f);
  }
  function setFont(delta) {
    var f = Number(ST.prefs.font) || 100;
    f = Math.max(FONT_MIN, Math.min(FONT_MAX, f + delta));
    ST.prefs.font = f; save(); applyFont();
  }
  function setFontValue(value) {
    var raw = String(value == null ? '' : value).trim();
    var n = Number(raw);
    if (!raw || !isFinite(n)) { applyFont(); return; }
    n = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(n)));
    ST.prefs.font = n; save(); applyFont();
  }
  function applyTheme() {
    var dark = ST.prefs.theme === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    $('btnTheme').textContent = dark ? '浅色模式' : '深色模式';
  }
  function toggleTheme() {
    ST.prefs.theme = ST.prefs.theme === 'dark' ? 'light' : 'dark';
    save(); applyTheme();
    if (mathRedraw) mathRedraw();
  }
  function hardReload() {
    try {
      var u = new URL(location.href);
      u.searchParams.set('_v', VER); u.searchParams.set('_t', Date.now().toString());
      location.replace(u.toString());
  } catch (e) { location.reload(); }
  }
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
  var SELECT_POP = { sel: null, items: [], active: -1 };
  function selectOptionText(opt) {
    return String(opt.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function setSelectActive(i, scroll) {
    var items = SELECT_POP.items; if (!items.length) return;
    i = Math.max(0, Math.min(items.length - 1, i));
    SELECT_POP.active = i;
    items.forEach(function (it, j) { it.classList.toggle('is-active', j === i); });
    if (scroll) { try { items[i].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  function moveSelectActive(dir) {
    var items = SELECT_POP.items, n = items.length; if (!n) return;
    var i = SELECT_POP.active;
    for (var c = 0; c < n; c++) {
      i = (i + dir + n) % n;
      if (!items[i].disabled) {
        setSelectActive(i, true);
        try { items[i].focus({ preventScroll: true }); } catch (e) { try { items[i].focus(); } catch (e2) {} }
        return;
      }
    }
  }
  function positionSelectPopover(sel) {
    var pop = $('selectPopover'); if (!pop || !sel) return;
    var r = sel.getBoundingClientRect();
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    pop.style.minWidth = Math.max(0, Math.min(r.width, vw - 16)) + 'px';
    pop.style.maxWidth = Math.min(Math.max(r.width, 420), vw - 16) + 'px';
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left, vw - pw - 8));
    var spaceBelow = vh - r.bottom - 8, spaceAbove = r.top - 8;
    var top = (spaceBelow < ph && spaceAbove > spaceBelow) ? (r.top - ph - 6) : (r.bottom + 6);
    top = Math.max(8, Math.min(top, vh - ph - 8));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }
  function closeSelect(restoreFocus) {
    var pop = $('selectPopover'); if (!pop) return;
    var sel = SELECT_POP.sel;
    pop.hidden = true; pop.innerHTML = '';
    if (sel) {
      sel.classList.remove('is-select-open'); sel.setAttribute('aria-expanded', 'false');
      if (restoreFocus) { try { sel.focus({ preventScroll: true }); } catch (e) { try { sel.focus(); } catch (e2) {} } }
    }
    SELECT_POP = { sel: null, items: [], active: -1 };
  }
  function openSelect(sel) {
    var pop = $('selectPopover'); if (!pop || !sel || sel.disabled) return;
    if (SELECT_POP.sel === sel && !pop.hidden) return;
    closeSelect(false);
    pop.innerHTML = '';
    var items = [];
    function addOption(opt) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'select-option';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
      b.tabIndex = -1; b.disabled = !!opt.disabled;
      b.dataset.value = opt.value;
      if (opt.selected) b.classList.add('is-selected');
      if (opt.disabled) b.classList.add('is-disabled');
      var label = document.createElement('span'); label.className = 'select-option-label';
      label.textContent = selectOptionText(opt); b.appendChild(label);
      pop.appendChild(b); items.push(b);
    }
    Array.prototype.forEach.call(sel.children, function (child) {
      if (child.tagName === 'OPTGROUP') {
        var title = document.createElement('div');
        title.className = 'select-group-label'; title.setAttribute('role', 'presentation');
        title.textContent = child.label || ''; pop.appendChild(title);
        Array.prototype.forEach.call(child.children, function (opt) { if (opt.tagName === 'OPTION') addOption(opt); });
      } else if (child.tagName === 'OPTION') addOption(child);
    });
    if (!items.length) return;
    SELECT_POP.sel = sel; SELECT_POP.items = items;
    pop.setAttribute('aria-label', sel.getAttribute('aria-label') || '选项');
    pop.hidden = false;
    sel.classList.add('is-select-open'); sel.setAttribute('aria-expanded', 'true');
    positionSelectPopover(sel);
    var active = items.findIndex(function (it) { return it.classList.contains('is-selected'); });
    if (active < 0) active = items.findIndex(function (it) { return !it.disabled; });
    if (active >= 0) {
      setSelectActive(active, true);
      try { items[active].focus({ preventScroll: true }); } catch (e) { try { items[active].focus(); } catch (e2) {} }
    }
  }
  function chooseSelectValue(value) {
    var sel = SELECT_POP.sel; if (!sel) return;
    var changed = sel.value !== value;
    sel.value = value;
    closeSelect(true);
    if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function initSelectMenus() {
    var pop = $('selectPopover'); if (!pop) return;
    document.querySelectorAll('select').forEach(function (sel) {
      if (sel._customSelectBound) return;
      sel._customSelectBound = true;
      sel.setAttribute('aria-haspopup', 'listbox'); sel.setAttribute('aria-expanded', 'false');
      function openFromPointer(e) {
        if (e.type === 'mousedown' && e.button !== 0) return;
        e.preventDefault();
        try { sel.focus({ preventScroll: true }); } catch (e2) { try { sel.focus(); } catch (e3) {} }
        openSelect(sel);
      }
      sel.addEventListener('mousedown', openFromPointer);
      sel.addEventListener('touchstart', openFromPointer, { passive: false });
      sel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault(); openSelect(sel);
        }
      });
    });
    pop.addEventListener('click', function (e) {
      var opt = e.target && e.target.closest ? e.target.closest('.select-option') : null;
      if (!opt || opt.disabled) return;
      chooseSelectValue(opt.dataset.value);
    });
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSelect(true); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation(); moveSelectActive(e.key === 'ArrowDown' ? 1 : -1); return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault(); e.stopPropagation();
        var items = SELECT_POP.items, n = items.length;
        for (var c = 0; c < n; c++) {
          var idx = e.key === 'Home' ? c : n - 1 - c;
          if (!items[idx].disabled) {
            setSelectActive(idx, true);
            try { items[idx].focus({ preventScroll: true }); } catch (e) { try { items[idx].focus(); } catch (e2) {} }
            break;
          }
        }
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation();
        var cur = SELECT_POP.items[SELECT_POP.active];
        if (cur && !cur.disabled) chooseSelectValue(cur.dataset.value);
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeSelect(true); }
    });
    document.addEventListener('mousedown', function (e) {
      if (!SELECT_POP.sel) return;
      var t = e.target;
      if (t === SELECT_POP.sel || pop.contains(t)) return;
      closeSelect(false);
    });
    document.addEventListener('touchstart', function (e) {
      if (!SELECT_POP.sel) return;
      var t = e.target;
      if (t === SELECT_POP.sel || pop.contains(t)) return;
      closeSelect(false);
    }, { passive: true });
    document.addEventListener('scroll', function (e) {
      if (!SELECT_POP.sel) return;
      if (e.target === pop || pop.contains(e.target)) return;
      closeSelect(false);
    }, true);
    window.addEventListener('resize', function () { if (SELECT_POP.sel) positionSelectPopover(SELECT_POP.sel); });
  }

  /* ============ 事件绑定 ============ */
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
  function initMathScene() {
    var cv = $('curve-canvas'); if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'); if (!ctx) return;
    var W = 0, H = 0, dpr = 1, colors = null, lastDark = null;
    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var driftEls = Array.prototype.slice.call(document.querySelectorAll('.bg-formula'));
    var driftData = driftEls.map(function (el, i) {
      return {
        el: el,
        rot: parseFloat(getComputedStyle(el).getPropertyValue('--rot')) || 0,
        phase: i * 1.37 + 0.6,
        speed: 0.36 + 0.05 * Math.sin(i * 1.9 + 0.5),
        ax: 4.6 + 2.6 * Math.sin(i * 1.31 + 0.4),
        ay: 7.6 + 3.4 * Math.sin(i * 1.71 + 1.2),
        tilt: 1.4 + 0.5 * Math.sin(i * 0.9 + 0.2),
        last: ''
      };
    });
    function driftFormulas(t) {
      for (var i = 0; i < driftData.length; i++) {
        var d = driftData[i];
        var fx = d.ax * Math.sin(t * d.speed * 0.63 + d.phase * 1.4);
        var fy = d.ay * (0.72 * Math.sin(t * d.speed + d.phase) + 0.28 * Math.sin(2.1 * t * d.speed - d.phase * 0.7));
        var ft = d.tilt * Math.cos(t * d.speed + d.phase);
        var tf = 'translate3d(' + fx.toFixed(2) + 'px,' + fy.toFixed(2) + 'px,0) rotate(' + (d.rot + ft).toFixed(2) + 'deg)';
        if (tf !== d.last) { d.el.style.transform = tf; d.last = tf; }
      }
    }
    function readColors() {
      var cs = getComputedStyle(document.documentElement);
      function g(n) { return cs.getPropertyValue(n).trim(); }
      colors = { a: g('--curve-a'), b: g('--curve-b'), c: g('--curve-c'), dot: g('--curve-dot') };
      lastDark = document.documentElement.classList.contains('dark');
    }
    function resize() {
      W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
      // 背景只需柔和曲线，按视口大小限制内部画布分辨率，避免高分屏上每帧清空超大画布
      dpr = Math.min(1, 1600 / Math.max(W, H));
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    }
    function draw(t) {
      if (!colors) readColors();
      if (lastDark !== document.documentElement.classList.contains('dark')) readColors();
      var narrow = W < 700;
      var dark = lastDark;
      ctx.clearRect(0, 0, W, H);
      var unit = Math.min(W, H);
      // 贯穿整幅背景的缓波场：每一条曲线都从画面外延伸进来，
      // 相位与振幅缓慢变化，没有孤立的闭合图形或突然的端点。
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var N = narrow ? 10 : 15;
      var top = H * 0.035, bottom = H * 0.965;
      var step = Math.max(5, W / 240);
      var accentIndex = Math.floor(N * 0.68);
      var strength = dark ? 1.12 : 1;
      for (var i = 0; i < N; i++) {
        var u = N > 1 ? i / (N - 1) : 0.5;
        var yBase = top + u * (bottom - top);
        var env = 0.52 + 0.48 * Math.sin(Math.PI * u);
        var amp = unit * (narrow ? 0.042 : 0.047) * env;
        var k = 0.0105 + 0.0022 * Math.sin(i * 1.37);
        var omega = 0.16 + 0.05 * Math.sin(i * 1.77 + 0.5);
        var phase = i * 0.69 + 0.4 * Math.sin(i * 0.8);
        var isAccent = i === accentIndex;
        var alpha = (0.082 + 0.105 * env) * strength * (isAccent ? 0.92 : 1);
        ctx.globalAlpha = Math.max(0.04, Math.min(0.27, alpha));
        ctx.strokeStyle = isAccent ? colors.b : colors.a;
        ctx.lineWidth = isAccent ? 1.15 : 1;
        ctx.beginPath();
        for (var x = -step; x <= W + step; x += step) {
          var y = yBase + amp * Math.sin(k * x + phase - omega * t) +
            amp * 0.36 * Math.sin(2.1 * k * x - phase * 0.7 + omega * 0.6 * t);
          if (x === -step) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!reduce) driftFormulas(t);
    }
    var raf = 0, start = 0, last = 0;
    function overlayOpen() {
      return !!document.querySelector('#filterDrawer.open, .modal:not([hidden]), #imageViewer:not([hidden]), #selectPopover:not([hidden])');
    }
    function frame(ts) {
      if (!start) start = ts;
      if (!overlayOpen() && ts - last >= 48) {
        draw((ts - start) / 1000);
        last = ts;
      }
      raf = requestAnimationFrame(frame);
    }
    function redraw() {
      readColors();
      draw(start ? (performance.now() - start) / 1000 : 0);
    }
    resize(); readColors(); draw(0);
    mathRedraw = redraw;
    window.addEventListener('resize', function () { resize(); redraw(); });
    if (!reduce) raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      } else if (!reduce && !raf) {
        last = 0; raf = requestAnimationFrame(frame);
      }
    });
  }

  /* ============ 初始化 ============ */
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
