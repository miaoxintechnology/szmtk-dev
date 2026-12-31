/* 新版图片查看器：独立模块，带缩放、拖动、双击、触控双指、键盘、缩略图。
   不依赖旧灯箱的 DOM / 样式 / 方法，对外只暴露 window.ZBImageViewer.open(items, startIndex)。 */
(function () {
  'use strict';
  var root = null, viewport = null, image = null, countEl = null, readoutEl = null;
  var thumbsEl = null, prevBtn = null, nextBtn = null, errorEl = null, loaderEl = null;
  var items = [], index = 0, isOpen = false, lastFocus = null;
  var zoom = 1, tx = 0, ty = 0, baseW = 0, baseH = 0, fitZoom = 1, fitReady = false;
  var pointers = new Map(), drag = null, pinch = null, moved = 0;
  var MIN_ZOOM = 0.05, MAX_ZOOM = 16, STEP = 1.25;

  function build() {
    root = document.createElement('div');
    root.id = 'imageViewer';
    root.className = 'image-viewer';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '题目配图查看器');
    root.innerHTML = [
      '<div class="iv-loader" aria-hidden="true"></div>',
      '<header class="iv-top">',
        '<div class="iv-meta"><span class="iv-title">题目配图</span><span class="iv-count" id="ivCount"></span></div>',
        '<div class="iv-tools" role="toolbar" aria-label="图片查看工具">',
          '<button type="button" class="iv-tool iv-glyph" data-iv-action="zoom-out" aria-label="缩小" title="缩小 (−)">−</button>',
          '<span class="iv-readout" id="ivReadout" aria-live="polite">100%</span>',
          '<button type="button" class="iv-tool iv-glyph" data-iv-action="zoom-in" aria-label="放大" title="放大 (+)">+</button>',
          '<span class="iv-sep" aria-hidden="true"></span>',
          '<button type="button" class="iv-tool" data-iv-action="fit" title="适应窗口，撑满可用区域 (0)">适应</button>',
          '<button type="button" class="iv-tool" data-iv-action="actual" title="还原到 100% 像素 (1)">还原</button>',
          '<button type="button" class="iv-tool iv-close" data-iv-action="close" aria-label="关闭图片查看器" title="关闭 (Esc)">✕</button>',
        '</div>',
      '</header>',
      '<div class="iv-viewport" id="ivViewport" tabindex="0" role="application" aria-label="图片画布：滚轮缩放、拖动平移、双击切换缩放">',
        '<img class="iv-image" id="ivImage" alt="" draggable="false">',
        '<div class="iv-error" id="ivError" role="status" hidden>图片加载失败</div>',
      '</div>',
      '<button type="button" class="iv-nav iv-nav-prev" id="ivPrev" aria-label="上一张" title="上一张 (←)">‹</button>',
      '<button type="button" class="iv-nav iv-nav-next" id="ivNext" aria-label="下一张" title="下一张 (→)">›</button>',
      '<footer class="iv-bottom">',
        '<div class="iv-thumbs" id="ivThumbs" aria-label="图片缩略图"></div>',
        '<div class="iv-hint">滚轮缩放 · 拖动平移 · 双击切换 · 0 适应 · 1 还原 100% · 方向键切换</div>',
      '</footer>'
    ].join('');
    document.body.appendChild(root);
    viewport = root.querySelector('#ivViewport');
    image = root.querySelector('#ivImage');
    countEl = root.querySelector('#ivCount');
    readoutEl = root.querySelector('#ivReadout');
    thumbsEl = root.querySelector('#ivThumbs');
    prevBtn = root.querySelector('#ivPrev');
    nextBtn = root.querySelector('#ivNext');
    errorEl = root.querySelector('#ivError');
    loaderEl = root.querySelector('.iv-loader');
    bind();
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function viewportMetrics() {
    var r = viewport.getBoundingClientRect();
    var cs = window.getComputedStyle(viewport);
    var pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    var pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    return {
      left: r.left + pl, top: r.top + pt,
      width: Math.max(1, r.width - pl - pr), height: Math.max(1, r.height - pt - pb),
      cx: r.left + pl + (r.width - pl - pr) / 2, cy: r.top + pt + (r.height - pt - pb) / 2
    };
  }
  function viewportCenter() {
    var m = viewportMetrics();
    return { x: m.cx, y: m.cy };
  }
  function syncBase() {
    baseW = image.naturalWidth || image.clientWidth || 1;
    baseH = image.naturalHeight || image.clientHeight || 1;
  }
  function clampPan() {
    var m = viewportMetrics();
    var maxX = Math.max(0, (baseW * zoom - m.width) / 2);
    var maxY = Math.max(0, (baseH * zoom - m.height) / 2);
    tx = clamp(tx, -maxX, maxX);
    ty = clamp(ty, -maxY, maxY);
  }
  function applyTransform() {
    image.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + zoom.toFixed(4) + ')';
    readoutEl.textContent = Math.round(zoom * 100) + '%';
    root.classList.toggle('is-zoomed', fitReady && zoom > fitZoom + 0.001);
  }
  function fitToView() {
    if (!baseW || !baseH) return;
    var m = viewportMetrics();
    fitZoom = clamp(Math.min(m.width / baseW, m.height / baseH), MIN_ZOOM, MAX_ZOOM);
    fitReady = true;
    zoom = fitZoom; tx = 0; ty = 0;
    applyTransform();
  }
  function actualSize() {
    zoom = 1; tx = 0; ty = 0;
    fitReady = true;
    applyTransform();
  }
  function zoomAt(nextZoom, clientX, clientY) {
    nextZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(nextZoom - zoom) < 0.0001) return;
    var c = viewportCenter();
    var px = clientX - c.x, py = clientY - c.y;
    var ratio = nextZoom / zoom;
    tx = px - (px - tx) * ratio;
    ty = py - (py - ty) * ratio;
    zoom = nextZoom;
    clampPan();
    applyTransform();
  }
  function zoomBy(factor, clientX, clientY) {
    var c = viewportCenter();
    zoomAt(zoom * factor, clientX == null ? c.x : clientX, clientY == null ? c.y : clientY);
  }

  function updateThumbActive() {
    var thumbs = thumbsEl.querySelectorAll('.iv-thumb');
    for (var i = 0; i < thumbs.length; i++) {
      var on = i === index;
      thumbs[i].classList.toggle('is-current', on);
      thumbs[i].setAttribute('aria-current', on ? 'true' : 'false');
    }
  }
  function updateMeta() {
    countEl.textContent = items.length > 1 ? (index + 1) + ' / ' + items.length : '';
    var many = items.length > 1;
    prevBtn.hidden = !many; nextBtn.hidden = !many;
    thumbsEl.hidden = !many;
    updateThumbActive();
  }
  function buildThumbs() {
    thumbsEl.innerHTML = '';
    items.forEach(function (it, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'iv-thumb'; b.setAttribute('data-iv-index', String(i));
      b.setAttribute('aria-label', '查看第 ' + (i + 1) + ' 张图片'); b.title = '第 ' + (i + 1) + ' 张';
      var t = document.createElement('img'); t.src = it.src; t.alt = ''; t.draggable = false;
      b.appendChild(t); thumbsEl.appendChild(b);
    });
    thumbsEl.hidden = items.length < 2;
  }
  function preloadAround() {
    if (items.length < 2) return;
    [-1, 1].forEach(function (d) {
      var it = items[(index + d + items.length) % items.length];
      if (it && it.src) { var pre = new Image(); pre.src = it.src; }
    });
  }
  function showImage(nextIndex, keepFocus) {
    if (!items.length) return;
    index = ((nextIndex % items.length) + items.length) % items.length;
    pointers.clear(); drag = null; pinch = null; moved = 0;
    root.classList.remove('is-dragging', 'is-ready');
    root.classList.add('is-loading');
    errorEl.hidden = true;
    var item = items[index];
    fitReady = false; zoom = 1; fitZoom = 1; tx = 0; ty = 0; applyTransform();
    image.alt = item.alt || '题目配图';
    image.classList.remove('is-failed');
    image.style.visibility = '';
    image.src = item.src;
    updateMeta();
    if (image.complete && image.naturalWidth > 0) {
      root.classList.remove('is-loading'); root.classList.add('is-ready');
      syncBase(); fitToView();
    }
    preloadAround();
    if (keepFocus !== false) {
      try { viewport.focus({ preventScroll: true }); } catch (e) { viewport.focus(); }
    }
  }
  function step(delta) {
    if (items.length < 2) return;
    showImage(index + delta);
  }
  function onImageLoad() {
    if (!isOpen) return;
    root.classList.remove('is-loading', 'is-error');
    root.classList.add('is-ready');
    errorEl.hidden = true;
    syncBase(); fitToView();
  }
  function onImageError() {
    if (!isOpen) return;
    root.classList.remove('is-loading', 'is-ready');
    root.classList.add('is-error');
    errorEl.hidden = false;
    image.style.visibility = 'hidden';
  }

  function open(list, startIndex) {
    if (!root) build();
    items = (Array.isArray(list) ? list : []).filter(function (it) { return it && it.src; }).map(function (it) {
      return { src: String(it.src), alt: String(it.alt || '题目配图') };
    });
    if (!items.length) return;
    lastFocus = document.activeElement;
    buildThumbs();
    root.hidden = false;
    isOpen = true;
    document.body.classList.add('no-scroll');
    showImage(Number(startIndex) || 0, false);
    setTimeout(function () {
      if (isOpen) { try { viewport.focus({ preventScroll: true }); } catch (e) { viewport.focus(); } }
    }, 30);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.hidden = true;
    root.classList.remove('is-dragging', 'is-loading', 'is-error', 'is-ready', 'is-zoomed');
    document.body.classList.remove('no-scroll');
    pointers.clear(); drag = null; pinch = null;
    items = [];
    image.removeAttribute('src');
    thumbsEl.innerHTML = '';
    if (lastFocus && lastFocus.focus && document.documentElement.contains(lastFocus)) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function bind() {
    image.addEventListener('load', onImageLoad);
    image.addEventListener('error', onImageError);
    root.addEventListener('click', function (e) {
      var actionEl = e.target.closest ? e.target.closest('[data-iv-action]') : null;
      if (actionEl) {
        var action = actionEl.getAttribute('data-iv-action');
        if (action === 'close') close();
        else if (action === 'fit') fitToView();
        else if (action === 'actual') actualSize();
        else if (action === 'zoom-in') zoomBy(STEP);
        else if (action === 'zoom-out') zoomBy(1 / STEP);
        return;
      }
      var thumb = e.target.closest ? e.target.closest('[data-iv-index]') : null;
      if (thumb) showImage(Number(thumb.getAttribute('data-iv-index')));
    });
    prevBtn.addEventListener('click', function () { step(-1); });
    nextBtn.addEventListener('click', function () { step(1); });

    viewport.addEventListener('wheel', function (e) {
      if (!isOpen) return;
      e.preventDefault();
      var k = e.ctrlKey ? 0.008 : 0.0015;
      zoomAt(zoom * Math.exp(-e.deltaY * k), e.clientX, e.clientY);
    }, { passive: false });
    viewport.addEventListener('dblclick', function (e) {
      if (e.target.closest && e.target.closest('.iv-nav')) return;
      e.preventDefault();
      if (Math.abs(zoom - fitZoom) < 0.02) zoomAt(Math.min(MAX_ZOOM, Math.max(1, fitZoom * 2)), e.clientX, e.clientY);
      else fitToView();
    });

    function pointerList() { return Array.from(pointers.values()); }
    function onDown(e) {
      if (!isOpen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        drag = { x: e.clientX, y: e.clientY, dx: tx, dy: ty };
        moved = 0;
        root.classList.add('is-dragging');
      } else if (pointers.size === 2) {
        var pts = pointerList();
        drag = null;
        pinch = {
          startDist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
          startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
          startZoom: zoom, startTx: tx, startTy: ty
        };
        moved = 10;
        root.classList.add('is-dragging');
      }
      e.preventDefault();
    }
    function onMove(e) {
      if (!isOpen || !pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var pts = pointerList();
      if (pts.length === 1 && drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
        if (zoom > fitZoom + 0.0001) {
          tx = drag.dx + dx; ty = drag.dy + dy;
          clampPan(); applyTransform();
        }
      } else if (pts.length >= 2 && pinch) {
        var dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        var mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        var nextZoom = clamp(pinch.startZoom * dist / pinch.startDist, MIN_ZOOM, MAX_ZOOM);
        var c = viewportCenter();
        var p = {
          x: (pinch.startMid.x - c.x - pinch.startTx) / pinch.startZoom,
          y: (pinch.startMid.y - c.y - pinch.startTy) / pinch.startZoom
        };
        zoom = nextZoom;
        tx = (mid.x - c.x) - p.x * zoom;
        ty = (mid.y - c.y) - p.y * zoom;
        clampPan();
        applyTransform();
      }
      e.preventDefault();
    }
    function onUp(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try { viewport.releasePointerCapture(e.pointerId); } catch (err) {}
      if (pointers.size === 1) {
        var rest = pointerList()[0];
        drag = { x: rest.x, y: rest.y, dx: tx, dy: ty };
        pinch = null; moved = Math.max(moved, 5);
      } else if (pointers.size === 0) {
        drag = null; pinch = null;
        root.classList.remove('is-dragging');
        if (e.type === 'pointerup' && moved < 4 && zoom <= fitZoom + 0.0001) {
          var ir = image.getBoundingClientRect();
          var inside = e.clientX >= ir.left && e.clientX <= ir.right && e.clientY >= ir.top && e.clientY <= ir.bottom;
          if (!inside) close();
        }
      }
    }
    viewport.addEventListener('pointerdown', onDown);
    viewport.addEventListener('pointermove', onMove);
    viewport.addEventListener('pointerup', onUp);
    viewport.addEventListener('pointercancel', onUp);
    viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });

    window.addEventListener('resize', function () {
      if (!isOpen || !image.naturalWidth) return;
      var wasFit = fitReady && Math.abs(zoom - fitZoom) < 0.02;
      syncBase();
      var m = viewportMetrics();
      fitZoom = clamp(Math.min(m.width / baseW, m.height / baseH), MIN_ZOOM, MAX_ZOOM);
      if (wasFit) { zoom = fitZoom; tx = 0; ty = 0; }
      clampPan(); applyTransform();
    });

    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      var key = e.key;
      if (key === 'Tab') {
        var els = Array.prototype.slice.call(root.querySelectorAll('button:not([hidden]):not([disabled]), [tabindex="0"]'))
          .filter(function (el) { return el.getClientRects().length > 0; });
        if (!els.length) return;
        var cur = els.indexOf(document.activeElement);
        var next = cur < 0 ? 0 : (cur + (e.shiftKey ? -1 : 1) + els.length) % els.length;
        e.preventDefault(); e.stopPropagation();
        try { els[next].focus({ preventScroll: true }); } catch (err) { els[next].focus(); }
        return;
      }
      e.stopPropagation();
      if (key === 'Escape') { e.preventDefault(); close(); }
      else if (key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (key === '+' || key === '=') { e.preventDefault(); zoomBy(STEP); }
      else if (key === '-' || key === '_') { e.preventDefault(); zoomBy(1 / STEP); }
      else if (key === '0') { e.preventDefault(); fitToView(); }
      else if (key === '1') { e.preventDefault(); actualSize(); }
    }, true);
  }

  window.ZBImageViewer = {
    open: open,
    close: close,
    isOpen: function () { return isOpen; }
  };
})();
