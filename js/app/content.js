/* 题库内容加载：CDN 回退、流式进度、持久缓存
   模块只负责“取内容”，不依赖页面 DOM；浏览器全局暴露为 ZBContent。 */
(function () {
  'use strict';

  var VERSION = '';
  var CONTENT_REPO = 'miaoxintechnology/miaoxintechnology-szmtk-content';
  var CONTENT_REF = 'latest';
  var REQUESTED_REF = 'latest';
  // Gitea 是用户指定的第一内容源。网页 /raw/ 路径没有 CORS 头，改用带 CORS 的 API raw；
  // 文件路径接在 /raw/ 后，分支/标签通过 ?ref= 指定（main 取最新，SemVer 固定到 tag）。
  var GITEA_API_RAW_BASE = 'https://git.miaoxintechnology.com/api/v1/repos/' + CONTENT_REPO + '/raw/';
  var GITEA_RAW_MAIN_REF = 'main';
  var GITEA_RAW_MAIN_BASE = GITEA_API_RAW_BASE + '?ref=' + GITEA_RAW_MAIN_REF;
  var GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/' + CONTENT_REPO + '/';
  var GITHUB_RAW_MAIN_REF = 'main';
  var CONTENT_BASES = [
    GITEA_RAW_MAIN_BASE,
    'https://fastly.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    'https://quantil.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    'https://gcore.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    'https://testingcf.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    'https://cdn.jsdmirror.com/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    // 前五个是按实测成功率/延迟排的；官方主域按用户要求只放它们后面、GitHub Raw 前面。
    // 不要因为“官方”把它提前，也别删掉这行；它和前面的镜像不是同一档优先级。
    'https://cdn.jsdelivr.net/gh/' + CONTENT_REPO + '@' + CONTENT_REF + '/',
    // Last resort: GitHub Raw has no x-jsd-version response header. Use main
    // before a SemVer is known, then pin to the confirmed tag like the CDNs.
    GITHUB_RAW_BASE + GITHUB_RAW_MAIN_REF + '/'
  ];
  var CONTENT_ACTIVE_INDEX = 0;
  var PINNED_VERSION = '';
  var EXPECTED_BYTES = { searchMeta: 472341, searchIndex: 2880779, searchDesc: 2975111, searchSol: 6666030, searchSolRich: 8105331 };
  var REQUEST_TIMEOUT = 240000;
  var CACHE_NAME = 'zhibank-content-v1';
  var CACHE_META_KEY = 'zhibank_content_cache_meta';
  var BUST_KEY = 'zhibank_content_bust';
  var CONTENT_IDB_NAME = 'zhibank-content';
  var CONTENT_IDB_VERSION = 1;
  var CONTENT_IDB_STORE = 'files';
  var contentIdbProbe = null;
  var contentDatabase = null;
  var contentDatabasePromise = null;

  // 与 AI 历史相同的 IndexedDB 可用性探测（来自用户提供的探测代码）。
  // 随机库只试开一次；成功立即关闭并删除，不碰业务缓存库。
  function checkIndexedDBUsable(timeout = 3000) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return resolve({ supported: false, reason: 'no-indexedDB-object' });
      }

      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      // 超时保护：某些环境 open 既不成功也不报错
      const timer = setTimeout(() => {
        done({ supported: false, reason: 'timeout' });
      }, timeout);

      let request;
      try {
        // 用一个随机库名，避免和业务库冲突
        const dbName = `__idb_probe_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        request = window.indexedDB.open(dbName, 1);
      } catch (e) {
        clearTimeout(timer);
        return done({ supported: false, reason: 'open-threw', error: e });
      }

      request.onerror = () => {
        clearTimeout(timer);
        done({ supported: false, reason: 'open-error', error: request.error });
      };

      request.onblocked = () => {
        clearTimeout(timer);
        done({ supported: false, reason: 'blocked' });
      };

      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        // 清理探测库，避免遗留
        try {
          db.close();
          window.indexedDB.deleteDatabase(db.name);
        } catch (_) {}
        done({ supported: true, reason: 'ok' });
      };
    });
  }

  function configure(opts) {
    if (opts && opts.version) VERSION = String(opts.version);
    if (opts && Object.prototype.hasOwnProperty.call(opts, 'ref')) REQUESTED_REF = semverValid(opts.ref) ? String(opts.ref) : 'latest';
  }
  function semverValid(v) { return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(String(v || '')); }
  function semverLess(a, b) {
    var pa = String(a).split(/[+-]/)[0].split('.').map(Number);
    var pb = String(b).split(/[+-]/)[0].split('.').map(Number);
    for (var i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] < pb[i]; }
    return false;
  }
  function pinnedBases() {
    var ref = PINNED_VERSION || (REQUESTED_REF !== 'latest' ? REQUESTED_REF : '');
    return CONTENT_BASES.map(function (b) {
      if (b.indexOf(GITEA_API_RAW_BASE) === 0) {
        return GITEA_API_RAW_BASE + '?ref=' + (semverValid(ref) ? ref : GITEA_RAW_MAIN_REF);
      }
      if (b.indexOf(GITHUB_RAW_BASE) === 0) {
        return GITHUB_RAW_BASE + (semverValid(ref) ? ref : GITHUB_RAW_MAIN_REF) + '/';
      }
      return ref ? b.replace('@latest/', '@' + ref + '/') : b;
    });
  }
  function requestedPin() { return REQUESTED_REF !== 'latest' ? REQUESTED_REF : ''; }
  function activeBase() { return pinnedBases()[CONTENT_ACTIVE_INDEX]; }
  function baseIndex(base) {
    var value = String(base || '');
    var norm;
    if (value.indexOf(GITEA_API_RAW_BASE) === 0) norm = GITEA_RAW_MAIN_BASE;
    else if (value.indexOf(GITHUB_RAW_BASE) === 0) norm = GITHUB_RAW_BASE + GITHUB_RAW_MAIN_REF + '/';
    else norm = value.replace(/@[^/]+\//, '@latest/');
    var i = CONTENT_BASES.indexOf(norm);
    return i >= 0 ? i : 0;
  }
  function storageGet(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function storageSet(store, key, value) { try { window[store].setItem(key, value); return true; } catch (e) { return false; } }
  function storageRemove(store, key) { try { window[store].removeItem(key); } catch (e) {} }
  function withContentVersion(url) {
    var u = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(VERSION);
    var bust = storageGet('sessionStorage', BUST_KEY);
    if (bust) u += '&_cb=' + encodeURIComponent(bust);
    return u;
  }
  function contentUrl(base, rel) {
    var value = String(base || '');
    if (value.indexOf(GITEA_API_RAW_BASE) === 0) {
      var queryAt = value.indexOf('?');
      return GITEA_API_RAW_BASE + rel + (queryAt >= 0 ? value.slice(queryAt) : '');
    }
    return value + rel;
  }
  function contentSourceOrder(useLatestRef) {
    var all = useLatestRef ? CONTENT_BASES.slice() : pinnedBases();
    var list = [all[CONTENT_ACTIVE_INDEX]];
    all.forEach(function (base, i) { if (i !== CONTENT_ACTIVE_INDEX) list.push(base); });
    return list;
  }
  function lowPowerDevice() {
    try {
      var nav = navigator || {};
      if (nav.connection && nav.connection.saveData) return true;
      if (nav.deviceMemory && nav.deviceMemory <= 2) return true;
      if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) return true;
    } catch (e) {}
    return false;
  }
  function dataPath(rel) {
    var s = String(rel == null ? '' : rel);
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(s) || s.charAt(0) === '/') return s;
    s = s.replace(/^(?:\.\/)+/, '');
    return /^data\//.test(s) ? s : 'data/' + s;
  }
  function assetUrl(src, base) {
    var s = String(src == null ? '' : src);
    if (!s || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(s) || s.charAt(0) === '/' || s.indexOf('data:') === 0 || s.indexOf('blob:') === 0) return s;
    return contentUrl(base || activeBase(), s.replace(/^(?:\.\/)+/, ''));
  }
  function fallbackUrls(src) {
    var s = String(src == null ? '' : src);
    if (!s || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(s) || s.charAt(0) === '/' || s.indexOf('data:') === 0 || s.indexOf('blob:') === 0) return [];
    var all = pinnedBases();
    var rel = s.replace(/^(?:\.\/)+/, ''), list = [];
    all.forEach(function (base, i) { if (i !== CONTENT_ACTIVE_INDEX) list.push(contentUrl(base, rel)); });
    return list;
  }

  /* ============ 流式读取 + 字节进度 ============ */
  function readJSONResponse(response, onData) {
    if (!response.body || typeof response.body.getReader !== 'function' || typeof TextDecoder === 'undefined') {
      return response.json();
    }
    var reader = response.body.getReader(), decoder = new TextDecoder('utf-8'), chunks = [];
    var loaded = 0, compressedTotal = Number(response.headers.get('content-length')) || 0;
    function pump() {
      return reader.read().then(function (step) {
        if (step.done) {
          chunks.push(decoder.decode());
          return JSON.parse(chunks.join(''));
        }
        loaded += step.value.byteLength;
        if (typeof onData === 'function') { try { onData(loaded, compressedTotal); } catch (e) {} }
        chunks.push(decoder.decode(step.value, { stream: true }));
        return pump();
      });
    }
    return pump();
  }
  function requestJSON(url, timeoutMs, onData, onMeta) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var done = false, timer = null;
    var options = { cache: 'no-cache' };
    if (controller) options.signal = controller.signal;
    var promise = fetch(url, options).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (typeof onMeta === 'function') { try { onMeta({ version: r.headers.get('x-jsd-version') || '' }); } catch (e) {} }
      return readJSONResponse(r, onData);
    }).then(function (data) {
      done = true; clearTimeout(timer);
      return data;
    }, function (err) {
      done = true; clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('请求超时');
      throw err;
    });
    timer = setTimeout(function () {
      if (!done && controller) { try { controller.abort(); } catch (e) {} }
    }, timeoutMs);
    return {
      promise: promise,
      cancel: function () {
        if (done) return;
        done = true; clearTimeout(timer);
        if (controller) { try { controller.abort(); } catch (e) {} }
      }
    };
  }
  function createLoadTracker(expectedBytes, fallbackMs) {
    return {
      expectedBytes: Number(expectedBytes) || 0,
      compressedTotal: 0, loaded: 0, samples: [],
      startedAt: Date.now(), updatedAt: 0,
      fallbackMs: Number(fallbackMs) || 4500, fromCache: false
    };
  }
  function updateLoadTracker(tracker, loaded) {
    var now = Date.now();
    if (loaded > tracker.loaded) {
      tracker.loaded = loaded; tracker.updatedAt = now;
      tracker.samples.push({ t: now, bytes: loaded });
      if (tracker.samples.length > 240) tracker.samples.splice(0, 120);
    } else if (loaded < tracker.loaded) {
      tracker.loaded = loaded; tracker.updatedAt = now;
      tracker.samples = [{ t: now, bytes: loaded }];
    }
  }
  function trackerSpeed(tracker) {
    var s = tracker && tracker.samples;
    if (!s || s.length < 2) return 0;
    var last = s[s.length - 1], cutoff = last.t - 2000, base = s[0];
    for (var i = s.length - 2; i >= 0; i--) if (s[i].t <= cutoff) { base = s[i]; break; }
    var dt = (last.t - base.t) / 1000;
    if (dt < 0.15) return 0;
    return Math.max(0, (last.bytes - base.bytes) / dt);
  }
  function estimateLoadingRemaining(tracker) {
    if (!tracker || tracker.loaded <= 0) return null;
    var total = Number(tracker.expectedBytes) || 0;
    if (!total && tracker.compressedTotal) total = Math.round(tracker.compressedTotal * 4.5);
    if (total > 0 && tracker.loaded > total * 1.02 && tracker.compressedTotal) total = Math.round(tracker.compressedTotal * 4.5);
    if (!total) return null;
    var remaining = Math.max(0, total - tracker.loaded);
    if (remaining <= 0) return 1;
    var speed = trackerSpeed(tracker);
    if (!(speed > 0)) return null;
    return Math.min(99, Math.max(1, Math.ceil(remaining / speed)));
  }

  /* ============ 浏览器持久缓存（IndexedDB 优先，Cache Storage 兜底） ============ */
  function canCache() { return typeof caches !== 'undefined' && caches && typeof caches.open === 'function'; }
  function cacheKey(rel) { return location.origin + '/__zibank_content_cache__/' + encodeURIComponent(rel); }

  function canContentIndexedDb() {
    return typeof window !== 'undefined' && !!window.indexedDB && typeof window.indexedDB.open === 'function';
  }
  function contentIndexedDbAvailable() {
    if (!contentIdbProbe) {
      contentIdbProbe = canContentIndexedDb()
        ? checkIndexedDBUsable(3000).then(function (result) { return !!(result && result.supported); }, function () { return false; })
        : Promise.resolve(false);
    }
    return contentIdbProbe;
  }
  function openContentDatabase() {
    if (contentDatabase) return Promise.resolve(contentDatabase);
    if (contentDatabasePromise) return contentDatabasePromise;
    contentDatabasePromise = contentIndexedDbAvailable().then(function (supported) {
      if (!supported) throw new Error('IndexedDB unavailable');
      return new Promise(function (resolve, reject) {
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          reject(new Error('IndexedDB content open timeout'));
        }, 3000);
        var request;
        try {
          request = window.indexedDB.open(CONTENT_IDB_NAME, CONTENT_IDB_VERSION);
        } catch (error) {
          clearTimeout(timer);
          reject(error);
          return;
        }
        request.onupgradeneeded = function () {
          var db = request.result;
          if (!db.objectStoreNames.contains(CONTENT_IDB_STORE)) db.createObjectStore(CONTENT_IDB_STORE);
        };
        request.onerror = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(request.error || new Error('IndexedDB content open failed'));
        };
        request.onblocked = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(new Error('IndexedDB content open blocked'));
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
            if (contentDatabase === db) {
              contentDatabase = null;
              contentDatabasePromise = null;
            }
          };
          resolve(db);
        };
      });
    }).then(function (db) {
      contentDatabase = db;
      return db;
    }, function (error) {
      contentDatabasePromise = null;
      throw error;
    });
    return contentDatabasePromise;
  }
  function contentStoreRequest(mode, operation) {
    return openContentDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction, request;
        try {
          transaction = db.transaction(CONTENT_IDB_STORE, mode);
          request = operation(transaction.objectStore(CONTENT_IDB_STORE));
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
        request.onerror = function () { fail(request.error || new Error('IndexedDB content request failed')); };
        transaction.oncomplete = function () {
          if (finished) return;
          finished = true;
          resolve(value);
        };
        transaction.onerror = function () { fail(transaction.error || request.error || new Error('IndexedDB content transaction failed')); };
        transaction.onabort = function () { fail(transaction.error || new Error('IndexedDB content transaction aborted')); };
      });
    });
  }
  function contentCacheGeneration() {
    var meta = metaGet();
    if (!meta || !meta.hash) return '';
    return String(meta.version || '') + '|' + String(meta.hash);
  }
  function indexedDbCacheGet(rel) {
    var generation = contentCacheGeneration();
    if (!generation) return Promise.resolve(null);
    return contentStoreRequest('readonly', function (store) { return store.get(rel); }).then(function (record) {
      if (!record || record.generation !== generation || !Object.prototype.hasOwnProperty.call(record, 'data')) return null;
      return record.data === undefined ? null : record.data;
    }).catch(function () { return null; });
  }
  function indexedDbCachePut(rel, data) {
    var generation = contentCacheGeneration();
    if (!generation) return Promise.resolve(false);
    var record = { generation: generation, savedAt: Date.now(), data: data };
    return contentStoreRequest('readwrite', function (store) { return store.put(record, rel); })
      .then(function () { return true; }, function () { return false; });
  }
  function indexedDbCacheClear() {
    if (!canContentIndexedDb()) return Promise.resolve(false);
    return contentStoreRequest('readwrite', function (store) { return store.clear(); })
      .then(function () { return true; }, function () { return false; });
  }

  function cacheStorageGet(rel) {
    if (!canCache()) return Promise.resolve(null);
    return caches.open(CACHE_NAME).then(function (cache) { return cache.match(cacheKey(rel)); })
      .then(function (r) { return r ? r.json() : null; }).catch(function () { return null; });
  }
  function cacheStoragePut(rel, data) {
    if (!canCache()) return Promise.resolve();
    var text;
    try { text = JSON.stringify(data); } catch (e) { return Promise.resolve(); }
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(cacheKey(rel), new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
    }).catch(function () {});
  }
  function cacheStorageHas(rel) {
    if (!canCache()) return Promise.resolve(false);
    return caches.open(CACHE_NAME).then(function (cache) { return cache.match(cacheKey(rel)); })
      .then(function (r) { return !!r; }).catch(function () { return false; });
  }
  function cacheGet(rel) {
    // IndexedDB 直接返回结构化对象，免去 Cache Storage 的 Response/文本/JSON 往返。
    return indexedDbCacheGet(rel).then(function (cached) {
      if (cached !== null && cached !== undefined) return cached;
      return cacheStorageGet(rel).then(function (legacyCached) {
        // 旧版本只写入 Cache Storage 的内容，首次命中时回填到 IndexedDB，后续启动直接走快速副本。
        if (legacyCached !== null && legacyCached !== undefined) indexedDbCachePut(rel, legacyCached);
        return legacyCached;
      });
    });
  }
  function cachePut(rel, data) {
    // 双写是为了 IndexedDB 写入失败/配额不足时仍能从 Cache Storage 拿回；读取优先 IndexedDB。
    return Promise.all([cacheStoragePut(rel, data), indexedDbCachePut(rel, data)]).then(function () {});
  }
  function hasCached(rel) {
    return cacheStorageHas(rel).then(function (hit) {
      if (hit) return true;
      return indexedDbCacheGet(rel).then(function (cached) {
        return cached !== null && cached !== undefined;
      });
    });
  }
  function metaGet() { try { return JSON.parse(storageGet('localStorage', CACHE_META_KEY) || 'null'); } catch (e) { return null; } }
  function metaSet(meta) { storageSet('localStorage', CACHE_META_KEY, JSON.stringify(meta)); }
  function fingerprint(value) {
    var s = JSON.stringify(value), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return { hash: (h >>> 0).toString(16) + ':' + s.length, size: s.length };
  }
  function deleteOwnCache() {
    storageRemove('localStorage', CACHE_META_KEY);
    var cacheClear = (!canCache() || typeof caches.delete !== 'function')
      ? Promise.resolve()
      : caches.delete(CACHE_NAME).catch(function () {});
    // 清单版本/哈希变化就是新的内容代际；旧代际的 IndexedDB 副本与 Cache Storage 一起清掉。
    return Promise.all([cacheClear, indexedDbCacheClear()]).then(function () {});
  }
  function clearAllCaches() {
    storageRemove('localStorage', CACHE_META_KEY);
    PINNED_VERSION = ''; CONTENT_ACTIVE_INDEX = 0;
    var cacheClear;
    if (!canCache()) cacheClear = Promise.resolve();
    else if (typeof caches.keys !== 'function') cacheClear = typeof caches.delete === 'function' ? caches.delete(CACHE_NAME).catch(function () {}) : Promise.resolve();
    else cacheClear = caches.keys().then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); }).catch(function () {});
    return Promise.all([cacheClear, indexedDbCacheClear()]).then(function () {});
  }
  function commitManifest(raw, responseVersion) {
    var fp = fingerprint(raw), meta = metaGet();
    var requested = requestedPin();
    var v = requested || (semverValid(responseVersion) ? String(responseVersion) : '');
    var current = PINNED_VERSION || (meta && meta.version) || '';
    if (requested) {
      // 用户明确固定在某个版本：允许主动切到更旧版本，但缓存必须整体替换，不能混用。
      var same = !!(meta && meta.version === requested && meta.hash === fp.hash);
      PINNED_VERSION = requested;
      if (same) {
        metaSet({ version: requested, hash: fp.hash, size: fp.size, savedAt: Date.now() });
        return cachePut('data/library.json', raw).then(function () { return false; });
      }
      return deleteOwnCache().then(function () {
        metaSet({ version: requested, hash: fp.hash, size: fp.size, savedAt: Date.now() });
        PINNED_VERSION = requested;
        return cachePut('data/library.json', raw).then(function () { return true; });
      });
    }
    // 旧 CDN 边缘缓存不能把已确定的新版本降级回旧版本；没有版本头的响应不能用哈希差异误判更新。
    if (current && semverValid(current)) {
      if (!v) {
        if (meta && meta.hash === fp.hash) {
          metaSet({ version: current, hash: fp.hash, size: fp.size, savedAt: Date.now() });
          return cachePut('data/library.json', raw).then(function () { return false; });
        }
        return Promise.resolve(false);
      }
      if (semverLess(v, current)) return Promise.resolve(false);
    }
    var changed = false;
    if (meta) {
      if (meta.hash !== fp.hash) changed = true;
      else if (meta.version && v && meta.version !== v) changed = true;
    }
    return (changed ? deleteOwnCache() : Promise.resolve()).then(function () {
      metaSet({ version: v || (meta && meta.version) || '', hash: fp.hash, size: fp.size, savedAt: Date.now() });
      PINNED_VERSION = v || current || '';
      return cachePut('data/library.json', raw).then(function () { return changed; });
    });
  }
  function clearContentCacheToken() { return String(Date.now()); }

  /* ============ 网络加载 + 稳定顺序的并行兜底 ============ */
  function loadFromNetwork(s, tracker, opts) {
    var bases = contentSourceOrder(opts.latestRef === true), attemptTimeout = REQUEST_TIMEOUT, hedgeDelay = lowPowerDevice() ? 1500 : 450;
    return new Promise(function (resolve, reject) {
      var requests = [], nextIndex = 0, pending = 0, settled = false, hedgeTimer = null, lastErr = null;
      var attempts = [];
      function reportTracker() {
        if (!tracker) return;
        var best = null;
        for (var i = 0; i < attempts.length; i++) {
          var a = attempts[i];
          if (a.active && (!best || a.loaded > best.loaded)) best = a;
        }
        if (!best) return;
        if (best.total) tracker.compressedTotal = Math.max(tracker.compressedTotal || 0, best.total);
        updateLoadTracker(tracker, best.loaded);
      }
      function stopAll() {
        if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
        requests.forEach(function (req) { req.cancel(); });
      }
      function succeed(base, data, attempt) {
        if (settled) return;
        settled = true; stopAll();
        var idx = baseIndex(base);
        if (idx !== CONTENT_ACTIVE_INDEX) {
          var sourceLabel;
          if (base.indexOf(GITEA_API_RAW_BASE) === 0) sourceLabel = 'git.miaoxintechnology.com';
          else if (base.indexOf(GITHUB_RAW_BASE) === 0) sourceLabel = 'raw.githubusercontent.com';
          else sourceLabel = base.replace(/^https:\/\//, '').replace(/\/gh\/.*/, '');
          console.warn('[题库内容] 内容源已回退到 ' + sourceLabel);
          CONTENT_ACTIVE_INDEX = idx;
        }
        if (!opts.disableCache) cachePut(s, data);
        if (typeof opts.onMeta === 'function') { try { opts.onMeta({ version: attempt.version || '' }); } catch (e) {} }
        resolve(data);
      }
      function fail(err) {
        lastErr = err; pending--;
        if (settled) return;
        if (nextIndex < bases.length) launchNext();
        else if (pending === 0) {
          settled = true; stopAll();
          reject(new Error('所有内容源均不可用：' + (lastErr && lastErr.message ? lastErr.message : '网络错误')));
        }
      }
      function launchNext() {
        if (settled || nextIndex >= bases.length) return;
        if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
        var base = bases[nextIndex++];
        pending++;
        var attempt = { active: true, loaded: 0, total: 0, version: '' };
        attempts.push(attempt);
        var req = requestJSON(withContentVersion(contentUrl(base, s)), attemptTimeout, function (loaded, total) {
          if (settled) return;
          attempt.loaded = loaded; attempt.total = total;
          reportTracker();
        }, function (meta) { attempt.version = meta.version || ''; });
        requests.push(req);
        req.promise.then(function (data) { attempt.active = false; succeed(base, data, attempt); }, function (err) {
          attempt.active = false;
          if (!settled) reportTracker();
          fail(err);
        });
        if (nextIndex < bases.length) {
          hedgeTimer = setTimeout(function () { hedgeTimer = null; launchNext(); }, hedgeDelay);
        }
      }
      launchNext();
    });
  }
  function loadContentJSON(rel, tracker, opts) {
    opts = opts || {};
    var s = String(rel == null ? '' : rel);
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(s) || s.charAt(0) === '/') {
      return requestJSON(withContentVersion(s), REQUEST_TIMEOUT, function (loaded) {
        if (tracker) updateLoadTracker(tracker, loaded);
      }).promise;
    }
    s = s.replace(/^(?:\.\/)+/, '');
    if (opts.cacheOnly) {
      return cacheGet(s).then(function (cached) {
        if (cached === null || cached === undefined) throw new Error('没有可用的离线缓存');
        if (tracker) { tracker.loaded = tracker.expectedBytes || 1; tracker.fromCache = true; }
        if (s === 'data/library.json') {
          var meta = metaGet();
          var requested = requestedPin();
          if (requested) {
            if (!meta || meta.version !== requested) throw new Error('缓存中的内容版本与指定版本不一致');
            PINNED_VERSION = requested;
          } else if (meta && semverValid(meta.version)) PINNED_VERSION = String(meta.version);
        }
        return cached;
      });
    }
    if (opts.networkOnly) return loadFromNetwork(s, tracker, opts);
    return cacheGet(s).then(function (cached) {
      if (cached !== null && cached !== undefined) {
        if (tracker) { tracker.loaded = tracker.expectedBytes || 1; tracker.fromCache = true; }
        return cached;
      }
      return loadFromNetwork(s, tracker, opts);
    });
  }

  window.ZBContent = {
    configure: configure,
    loadJSON: loadContentJSON,
    dataPath: dataPath,
    assetUrl: assetUrl,
    fallbackUrls: fallbackUrls,
    createLoadTracker: createLoadTracker,
    estimateLoadingRemaining: estimateLoadingRemaining,
    expectedBytes: EXPECTED_BYTES,
    commitManifest: commitManifest,
    hasCached: hasCached,
    clearAllCaches: clearAllCaches,
    clearContentCacheToken: clearContentCacheToken,
    checkIndexedDBUsable: checkIndexedDBUsable,
    getVersion: function () { return VERSION; },
    getPinnedVersion: function () { return PINNED_VERSION; },
    baseList: function () { return pinnedBases(); }
  };
})();
