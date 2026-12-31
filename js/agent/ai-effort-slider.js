/* DSH 思考强度滑条的本地移植（helpers adapted from dsh-codex-effort-slider 2.0.7, MIT）。
   该模块只负责滑条 DOM/视觉/指针与键盘交互，持久化、模型菜单和请求状态仍由主脚本管理。 */
(function () {
  'use strict';

  function create(env) {
    var AI_REASONING_EFFORTS = env.efforts;
    var aiPreferences = env.aiPreferences;
    var chat = env.chat;
    function applyReasoningEffort(id) { return env.applyReasoningEffort(id); }
    function updateModelPickerTrigger() { return env.refreshTrigger(); }
    function updateModelPickerPanel() { return env.refreshPanel(); }

    /* The following effort-slider helpers are adapted from dsh-codex-effort-slider
       2.0.7 (MIT, Copyright (c) 2026 dsh-codex-effort-slider contributors). */
    var CODEX_COLOR_BLUE = [77, 147, 248];
    var CODEX_COLOR_VIOLET = [147, 51, 234];
    var CODEX_COLOR_DEEP = [76, 29, 149];
    var CODEX_COLOR_TEXT_VIOLET = [139, 92, 246];
    var CODEX_ENERGY_START = 1 / 3;
    var CODEX_ENERGY_END = 2 / 3;
    var CODEX_GOLDEN_RATIO = 0.6180339887498949;
    var CODEX_MIN_HEIGHT_SLOTS = 3;
    var CODEX_KNOB_RADIUS = 14;

    function codexClamp01(value) {
      return value < 0 ? 0 : (value > 1 ? 1 : value);
    }

    function codexMixColor(from, to, amount) {
      var t = codexClamp01(amount);
      return [
        Math.round(from[0] + (to[0] - from[0]) * t),
        Math.round(from[1] + (to[1] - from[1]) * t),
        Math.round(from[2] + (to[2] - from[2]) * t)
      ];
    }

    function codexRgb(color) { return 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')'; }

    function codexEnergyFor(pct) {
      return codexClamp01((codexClamp01(pct) - CODEX_ENERGY_START) / (1 - CODEX_ENERGY_START));
    }

    function codexFillChannelsFor(pct) {
      var t = codexClamp01(pct);
      if (t <= CODEX_ENERGY_START) return CODEX_COLOR_BLUE;
      if (t <= CODEX_ENERGY_END) return codexMixColor(CODEX_COLOR_BLUE, CODEX_COLOR_VIOLET, (t - CODEX_ENERGY_START) / (CODEX_ENERGY_END - CODEX_ENERGY_START));
      return codexMixColor(CODEX_COLOR_VIOLET, CODEX_COLOR_DEEP, (t - CODEX_ENERGY_END) / (1 - CODEX_ENERGY_END));
    }

    function codexFillBackgroundFor(pct) {
      return 'linear-gradient(90deg, ' + codexRgb(CODEX_COLOR_BLUE) + ', ' + codexRgb(codexFillChannelsFor(pct)) + ')';
    }

    function codexValueColorFor(pct) {
      return codexRgb(codexMixColor(CODEX_COLOR_BLUE, CODEX_COLOR_TEXT_VIOLET, codexEnergyFor(pct)));
    }

    function codexSpeedFor(pct) {
      return Math.min(2, Math.max(0.55, 3 * codexClamp01(pct) - 1));
    }

    function codexStarLayerOpacityFor(pct) {
      return 0.6 + 0.4 * codexEnergyFor(pct);
    }

    function codexPctFromIndex(index, count) {
      if (count <= 0) return 0;
      if (count === 1) return 1;
      return Math.max(0, Math.min(count - 1, index)) / (count - 1);
    }

    function codexKnobOffsetOf(pct) {
      var t = Math.round(codexClamp01(pct) * 10000) / 10000;
      return 'calc(' + CODEX_KNOB_RADIUS + 'px + ' + t + ' * (100% - ' + (CODEX_KNOB_RADIUS * 2) + 'px))';
    }

    function codexStarHash01(index, salt) {
      var value = (index + 1) * salt * 2654435761 % 4294967296;
      return ((value >>> 8) % 1000) / 1000;
    }

    function codexStarBrightnessFor(index) {
      return 0.5 + 0.5 * codexStarHash01(index, 61);
    }

    function codexStarDurationFor(index) {
      return 2 * (1 - 0.08 + 2 * 0.08 * codexStarHash01(index, 29));
    }

    var CODEX_PARTICLES = (function () {
      var count = 22;
      var out = [];
      var i;
      for (i = 0; i < count; i += 1) out.push({ y: 0, phase: (i + 1) * CODEX_GOLDEN_RATIO % 1 });
      var byPhase = [];
      for (i = 0; i < count; i += 1) byPhase.push(i);
      byPhase.sort(function (a, b) { return out[a].phase - out[b].phase; });
      var slots = null;
      for (var salt = 71; salt < 4000 && slots === null; salt += 1) {
        var candidate = [];
        for (i = 0; i < count; i += 1) candidate.push(i);
        candidate.sort(function (a, b) {
          var ha = codexStarHash01(a, salt);
          var hb = codexStarHash01(b, salt);
          return ha === hb ? a - b : ha - hb;
        });
        var valid = true;
        for (var k = 1; k < count && valid; k += 1) {
          if (Math.abs(candidate[k] - candidate[k - 1]) < CODEX_MIN_HEIGHT_SLOTS) valid = false;
        }
        if (valid) slots = candidate;
      }
      if (slots === null) {
        slots = [];
        for (i = 0; i < count; i += 1) slots.push(i * 5 % count);
      }
      for (var rank = 0; rank < count; rank += 1) out[byPhase[rank]].y = 8 + (slots[rank] / (count - 1)) * 84;
      return out;
    })();

    function codexStarDelayFor(index, duration) {
      var particle = CODEX_PARTICLES[index];
      var phase = particle ? particle.phase : 0;
      var jitter = codexStarHash01(index, 53) * 0.03;
      return -((phase + jitter) % 1) * duration;
    }

    function codexEffortIndex(id) {
      for (var i = 0; i < AI_REASONING_EFFORTS.length; i++) {
        if (AI_REASONING_EFFORTS[i].id === id) return i;
      }
      return 0;
    }

    function paintCodexEffort(root, pct, index) {
      var count = AI_REASONING_EFFORTS.length;
      index = Math.max(0, Math.min(count - 1, index));
      pct = codexClamp01(pct);
      var energy = codexEnergyFor(pct);
      var level = AI_REASONING_EFFORTS[index];
      root.style.setProperty('--ces-fill-edge', codexKnobOffsetOf(pct));
      root.style.setProperty('--ces-energy', String(energy));
      root.style.setProperty('--ces-live-knob', codexKnobOffsetOf(pct));
      root.setAttribute('data-energy', energy > 0 ? '1' : '0');
      var knob = root.querySelector('.ces-knob-motion');
      if (knob) knob.style.transform = 'translateX(' + (pct * 100) + '%)';
      var fill = root.querySelector('.ces-fill');
      if (fill) fill.style.backgroundImage = codexFillBackgroundFor(pct);
      var stars = root.querySelector('.ces-stars');
      if (stars) stars.style.opacity = codexStarLayerOpacityFor(pct).toFixed(3);
      var progress = codexPctFromIndex(1, count) < 1
        ? codexClamp01((pct - codexPctFromIndex(1, count)) / (1 - codexPctFromIndex(1, count))) : pct;
      var glow = 0.45 + 0.55 * progress;
      var rate = codexSpeedFor(pct);
      var starNodes = root.querySelectorAll('.ces-star');
      for (var i = 0; i < starNodes.length; i++) {
        var star = starNodes[i];
        var dot = star.querySelector('.ces-star__dot');
        var visibility = codexClamp01((progress - i / starNodes.length) / 0.22);
        var brightness = codexStarBrightnessFor(i) * glow;
        if (dot) {
          dot.style.setProperty('--ces-b', brightness.toFixed(3));
          dot.style.opacity = (visibility * (0.7 + 0.3 * brightness)).toFixed(3);
        }
        if (typeof star.getAnimations === 'function') {
          var animations = star.getAnimations();
          for (var j = 0; j < animations.length; j++) {
            if (animations[j].playbackRate !== rate) animations[j].playbackRate = rate;
          }
        }
      }
      var ticks = root.querySelectorAll('.ces-tick');
      for (var t = 0; t < ticks.length; t++) ticks[t].setAttribute('data-on', t <= index ? '1' : '0');
      var track = root.querySelector('.ces-track');
      if (track) {
        track.setAttribute('aria-valuenow', String(index));
        track.setAttribute('aria-valuetext', level.name);
      }
      var panel = root.closest ? root.closest('.model-picker-popover') : null;
      if (panel) {
        panel.setAttribute('data-effort', level.id);
        var value = panel.querySelector('.effort-current-value');
        if (value) {
          value.textContent = level.name;
          value.style.color = level.id === 'off' ? '' : codexValueColorFor(pct);
        }
        var trigger = document.getElementById('modelPickerBtn');
        if (trigger) {
          var reasoningLevel = trigger.querySelector('.reasoning-level');
          if (reasoningLevel) {
            reasoningLevel.textContent = level.name;
            reasoningLevel.style.color = level.id === 'off' ? '' : codexValueColorFor(pct);
          }
          var previewLabel = '选择模型和思考强度：' + ((trigger.querySelector('.model-name') || {}).textContent || '') + '，' + level.name;
          trigger.setAttribute('aria-label', previewLabel);
          trigger.title = previewLabel;
        }
      }
    }

    function createCodexEffortSlider(preview) {
      var count = AI_REASONING_EFFORTS.length;
      var root = document.createElement('div');
      root.className = 'ces-slider-root';
      root.setAttribute('data-ces-part', 'root');
      root.setAttribute('data-motion', 'full');
      root.setAttribute('data-shape', 'dot');
      root.setAttribute('data-twinkle', '0');
      var track = document.createElement('div');
      track.className = 'ces-track';
      track.id = 'reasoningEffortSlider';
      track.setAttribute('data-ces-part', 'track');
      track.setAttribute('role', 'slider');
      track.setAttribute('tabindex', '0');
      track.setAttribute('aria-label', '思考强度');
      track.setAttribute('aria-orientation', 'horizontal');
      track.setAttribute('aria-valuemin', '0');
      track.setAttribute('aria-valuemax', String(count - 1));
      var visuals = document.createElement('div');
      visuals.className = 'ces-visuals';
      visuals.setAttribute('data-ces-part', 'visuals');
      var fill = document.createElement('div');
      fill.className = 'ces-fill';
      fill.setAttribute('data-ces-part', 'fill');
      var energy = document.createElement('div');
      energy.className = 'ces-energy';
      energy.setAttribute('data-ces-part', 'energy');
      var sweep = document.createElement('div');
      sweep.className = 'ces-energy__sweep';
      sweep.setAttribute('data-ces-part', 'sweep');
      energy.appendChild(sweep);
      var stars = document.createElement('div');
      stars.className = 'ces-stars';
      stars.setAttribute('data-ces-part', 'stars');
      var effects = document.createElement('span');
      effects.className = 'ces-effects';
      effects.setAttribute('data-ces-part', 'effects');
      effects.setAttribute('aria-hidden', 'true');
      stars.appendChild(effects);
      for (var i = 0; i < CODEX_PARTICLES.length; i++) {
        var star = document.createElement('span');
        star.className = i % 3 === 0 ? 'ces-star ces-glint' : 'ces-star';
        star.setAttribute('data-ces-part', 'star');
        var duration = codexStarDurationFor(i);
        star.style.top = CODEX_PARTICLES[i].y + '%';
        star.style.animationDuration = duration.toFixed(3) + 's';
        star.style.animationDelay = codexStarDelayFor(i, duration).toFixed(3) + 's';
        var dot = document.createElement('span');
        dot.className = 'ces-star__dot';
        dot.setAttribute('data-ces-part', 'particle');
        star.appendChild(dot);
        stars.appendChild(star);
      }
      visuals.appendChild(fill);
      visuals.appendChild(energy);
      visuals.appendChild(stars);
      track.appendChild(visuals);
      for (var t = 0; t < count; t++) {
        var tick = document.createElement('span');
        tick.className = 'ces-tick';
        tick.setAttribute('data-ces-part', 'tick');
        tick.setAttribute('data-tick-index', String(t));
        tick.style.left = codexKnobOffsetOf(codexPctFromIndex(t, count));
        track.appendChild(tick);
      }
      var burstPlane = document.createElement('span');
      burstPlane.className = 'ces-burst-plane';
      burstPlane.setAttribute('data-ces-part', 'burst-plane');
      burstPlane.setAttribute('aria-hidden', 'true');
      track.appendChild(burstPlane);
      var knobMotion = document.createElement('div');
      knobMotion.className = 'ces-knob-motion';
      knobMotion.setAttribute('data-ces-part', 'knob-motion');
      var knob = document.createElement('div');
      knob.className = 'ces-knob';
      knob.setAttribute('data-ces-part', 'knob');
      knobMotion.appendChild(knob);
      track.appendChild(knobMotion);
      root.appendChild(track);

      var drag = null;
      function trackPctAt(clientX) {
        var rect = track.getBoundingClientRect();
        var usable = rect.width - CODEX_KNOB_RADIUS * 2;
        return usable > 0 ? codexClamp01((clientX - rect.left - CODEX_KNOB_RADIUS) / usable) : null;
      }
      function previewAt(clientX) {
        var pct = trackPctAt(clientX);
        if (pct === null) return;
        drag.pct = pct;
        drag.index = Math.max(0, Math.min(count - 1, Math.round(pct * (count - 1))));
        paintCodexEffort(root, pct, drag.index);
      }
      function finishDrag(event, cancel) {
        if (!drag) return;
        if (event && event.pointerId !== undefined && drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        var chosenIndex = drag.index;
        drag = null;
        try { if (track.hasPointerCapture && track.hasPointerCapture(event && event.pointerId)) track.releasePointerCapture(event.pointerId); } catch (error) {}
        if (cancel) {
          updateModelPickerTrigger();
          updateModelPickerPanel();
          return;
        }
        applyReasoningEffort(AI_REASONING_EFFORTS[chosenIndex].id);
      }
      track.addEventListener('pointerdown', function (event) {
        if (chat.busy || (event.button !== undefined && event.button !== 0)) return;
        event.preventDefault();
        drag = { pointerId: event.pointerId, pct: 0, index: codexEffortIndex(aiPreferences.reasoningEffort) };
        if (event.clientX !== undefined) previewAt(event.clientX);
        track.focus({ preventScroll: true });
        try { if (track.setPointerCapture && event.pointerId !== undefined) track.setPointerCapture(event.pointerId); } catch (error) {}
      });
      track.addEventListener('pointermove', function (event) {
        if (!drag) return;
        if (event.pointerId !== undefined && drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        previewAt(event.clientX);
      });
      track.addEventListener('pointerup', function (event) { finishDrag(event, false); });
      track.addEventListener('pointercancel', function (event) { finishDrag(event, true); });
      track.addEventListener('lostpointercapture', function (event) { if (drag) finishDrag(event, false); });
      track.addEventListener('keydown', function (event) {
        if (chat.busy) return;
        var index = codexEffortIndex(aiPreferences.reasoningEffort);
        var next = null;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, index - 1);
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(count - 1, index + 1);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = count - 1;
        if (next === null) return;
        event.preventDefault();
        event.stopPropagation();
        applyReasoningEffort(AI_REASONING_EFFORTS[next].id);
      });
      track.addEventListener('click', function (event) { event.stopPropagation(); });
      root._codexSlider = { track: track };
      return root;
    }

    return {
      create: createCodexEffortSlider,
      effortIndex: codexEffortIndex,
      pctFromIndex: codexPctFromIndex,
      paint: paintCodexEffort,
      valueColor: codexValueColorFor
    };
  }

  window.ZBAIEffortSlider = { create: create };
})();
