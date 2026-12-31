/* 可分享/可前进后退的 URL 视图状态（纯解析，不操作 DOM 或 localStorage） */
(function () {
  'use strict';
  var PARAM_KEYS = ['src', 'q', 'cats', 'years', 'events', 'dlo', 'dhi', 'elo', 'ehi', 'only', 'sort', 'size', 'page', 'cv'];
  var ONLY_KEYS = ['done', 'undone', 'star', 'wrong', 'hasSol', 'searchSol'];

  function splitList(value, sep) {
    if (value == null) return null;
    if (value === '') return [];
    return String(value).split(sep).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
  }
  function read(search) {
    var p = new URLSearchParams(search || '');
    var src = p.get('src');
    if (!src) return null;
    var only = {};
    (p.get('only') || '').split(',').forEach(function (k) { if (ONLY_KEYS.indexOf(k) >= 0) only[k] = true; });
    var pageNum = parseInt(p.get('page') || '1', 10);
    var sizeNum = parseInt(p.get('size') || '', 10);
    return {
      src: src,
      cv: p.get('cv') || 'latest',
      q: p.get('q') || '',
      cats: splitList(p.get('cats'), '|'),
      years: splitList(p.get('years'), '|'),
      events: splitList(p.get('events'), ','),
      dlo: p.get('dlo'), dhi: p.get('dhi'), elo: p.get('elo'), ehi: p.get('ehi'),
      only: only,
      sort: p.get('sort') || '',
      size: isFinite(sizeNum) && sizeNum >= 1 ? sizeNum : null,
      page: isFinite(pageNum) && pageNum > 1 ? pageNum - 1 : 0
    };
  }
  function write(href, state) {
    var u = new URL(href), p = u.searchParams;
    PARAM_KEYS.forEach(function (k) { p.delete(k); });
    p.set('src', state.src);
    p.set('cv', state.cv || 'latest');
    if (state.q) p.set('q', state.q);
    if (state.cats != null) p.set('cats', state.cats.join('|'));
    if (state.years != null) p.set('years', state.years.join('|'));
    if (state.events != null) p.set('events', state.events.join(','));
    if (state.dlo != null) p.set('dlo', String(state.dlo));
    if (state.dhi != null) p.set('dhi', String(state.dhi));
    if (state.elo != null) p.set('elo', String(state.elo));
    if (state.ehi != null) p.set('ehi', String(state.ehi));
    var only = ONLY_KEYS.filter(function (k) { return state.only && state.only[k]; });
    if (only.length) p.set('only', only.join(','));
    if (state.sort) p.set('sort', state.sort);
    if (state.size >= 1) p.set('size', String(state.size));
    if (state.page > 0) p.set('page', String(state.page + 1));
    return u.toString();
  }
  window.ZBUrlState = { read: read, write: write, keys: PARAM_KEYS.slice(), onlyKeys: ONLY_KEYS.slice() };
})();
