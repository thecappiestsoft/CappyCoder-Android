/*
 * core/theme.js – motyw jasny/ciemny całego IDE.
 * Motyw ustawiany jest atrybutem data-theme na <html>; kolory w css/variables.css.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

  CC.theme = {
    current: CC.util.store.get('cc.theme', prefersDark ? 'dark' : 'light'),

    apply() {
      document.documentElement.dataset.theme = CC.theme.current;
      const btn = document.getElementById('btnTheme');
      if (btn) {
        // Pokazujemy ikonę motywu, na który można przełączyć.
        btn.innerHTML = CC.util.icon(CC.theme.current === 'dark' ? 'sun' : 'moon', 18);
      }
      CC.bus.emit('theme', CC.theme.current);
    },

    toggle() {
      CC.theme.current = CC.theme.current === 'dark' ? 'light' : 'dark';
      CC.util.store.set('cc.theme', CC.theme.current);
      CC.theme.apply();
    }
  };
})();
