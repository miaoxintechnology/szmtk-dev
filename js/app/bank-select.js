/* 题库统一自定义下拉框：选项弹层状态、定位、键盘导航与打开/关闭。 */
(function () {
  'use strict';
  function create(env) {
    var $ = env.$;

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

    return {
      selectOptionText: selectOptionText,
      setSelectActive: setSelectActive,
      moveSelectActive: moveSelectActive,
      positionSelectPopover: positionSelectPopover,
      closeSelect: closeSelect,
      openSelect: openSelect,
      chooseSelectValue: chooseSelectValue,
      initSelectMenus: initSelectMenus
    };
  }
  window.ZBBankSelect = { create: create };
})();
