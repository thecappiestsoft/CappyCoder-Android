/*
 * core/i18n.js – tłumaczenia interfejsu (PL | EN | DE | ES | UK).
 * Słowniki znajdują się w js/i18n/*.js; brakujący klucz bierze się z angielskiego.
 * W HTML: data-i18n="klucz", data-i18n-title="klucz", data-i18n-placeholder="klucz".
 */
(function () {
  'use strict';
  const CC = window.CC;
  const dicts = (CC.i18nDicts = CC.i18nDicts || {});

  const saved = CC.util.store.get('cc.lang', null);
  const nav = (navigator.language || 'pl').toLowerCase().slice(0, 2);
  const initial = saved || (['pl', 'en', 'de', 'es', 'uk'].includes(nav) ? nav : 'en');

  CC.i18n = {
    lang: initial,

    t(key, params) {
      let s = (dicts[CC.i18n.lang] && dicts[CC.i18n.lang][key]) ?? (dicts.en && dicts.en[key]) ?? key;
      if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
      return s;
    },

    set(lang) {
      if (!dicts[lang]) return;
      CC.i18n.lang = lang;
      CC.util.store.set('cc.lang', lang);
      document.documentElement.lang = lang;
      CC.i18n.apply(document);
      CC.bus.emit('lang', lang);
    },

    apply(root) {
      root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = CC.i18n.t(el.dataset.i18n); });
      root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = CC.i18n.t(el.dataset.i18nTitle); });
      root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = CC.i18n.t(el.dataset.i18nPlaceholder); });
    }
  };
  CC.t = CC.i18n.t;
})();
