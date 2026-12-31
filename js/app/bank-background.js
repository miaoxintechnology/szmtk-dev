/* 题库数学背景：缓慢变化的曲线与公式漂移。主脚本通过 ZBBankBackground.create 注入 DOM 查询与主题重绘回调。 */
(function () {
  'use strict';
  function create(env) {
    var $ = env.$;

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
      env.setRedraw(redraw);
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

    return { init: initMathScene };
  }
  window.ZBBankBackground = { create: create };
})();
