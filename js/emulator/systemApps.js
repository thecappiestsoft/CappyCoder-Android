/*
 * emulator/systemApps.js – aplikacje systemowe emulowanego Androida:
 * przeglądarka (Chrome), Ustawienia, Aparat, Kalkulator, Zegar, Galeria, ekran ostatnich aplikacji
 * oraz gesty (przesunięcie w górę = ekran główny, od krawędzi = wstecz).
 * Dzięki temu po zamknięciu aplikacji ucznia emulator dalej „żyje” jak prawdziwy telefon.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const SEARCH = q => 'https://www.google.com/search?igu=1&q=' + encodeURIComponent(q);
  const QUICK = [
    { title: 'Wikipedia', url: 'https://www.wikipedia.org/', color: '#636466', letter: 'W' },
    { title: 'Kotlin', url: 'https://kotlinlang.org/docs/home.html', color: '#7F52FF', letter: 'K' },
    { title: 'Android Dev', url: 'https://developer.android.com/', color: '#3DDC84', letter: 'A' },
    { title: 'CappySoft', url: 'https://cappysoft.pl/', color: '#6750A4', letter: 'C' },
    { title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/export/embed.html', color: '#7EBC6F', letter: 'M' },
    { title: 'Material 3', url: 'https://m3.material.io/', color: '#1A73E8', letter: 'M' }
  ];
  const LANGS = [
    ['', 'emu.lang.system'], ['en', 'English'], ['pl', 'Polski'], ['de', 'Deutsch'], ['es', 'Español'],
    ['fr', 'Français'], ['it', 'Italiano'], ['uk', 'Українська'], ['cs', 'Čeština'], ['pt', 'Português'], ['ja', '日本語']
  ];

  /** Ikona aplikacji systemowej – własne, ogólne symbole (bez cudzych logotypów). */
  function appIcon(id) {
    const ic = { chrome: 'globe', settings: 'settings', camera: 'camera', calculator: 'calc', clock: 'clock', gallery: 'layers' }[id];
    return h('span', { class: 'home-ic sys-' + id, html: icon(ic, 28) });
  }

  const SA = CC.systemApps = {
    apps: {
      chrome: { title: () => 'Chrome', build: buildChrome },
      settings: { title: () => t('emu.settings'), build: buildSettings },
      camera: { title: () => t('emu.camera'), build: buildCamera },
      calculator: { title: () => t('emu.calculator'), build: buildCalculator },
      clock: { title: () => t('emu.clock'), build: buildClock },
      gallery: { title: () => t('emu.gallery'), build: buildGallery }
    },
    open: new Map(), // id → { el, api }
    current: null,
    photos: [],

    homeIcons() { return ['chrome', 'settings', 'camera', 'calculator', 'clock', 'gallery'].map(id => ({ id, title: SA.apps[id].title(), icon: appIcon(id) })); },

    layer() {
      const E = CC.emulator;
      if (!E.sys || !E.sys.isConnected) { E.sys = h('div', { class: 'emu-sys hidden' }); E.screen.insertBefore(E.sys, E.overlays); }
      return E.sys;
    },

    /** Otwiera (lub wznawia) aplikację systemową. */
    launch(id, arg) {
      const E = CC.emulator;
      const L = SA.layer();
      E.pauseUserApp();
      let entry = SA.open.get(id);
      if (!entry) {
        const el = h('div', { class: 'sys-app sys-app-' + id });
        const api = SA.apps[id].build(el, arg) || {};
        entry = { id, el, api };
        SA.open.set(id, entry);
        L.appendChild(el);
      } else if (arg && entry.api.onIntent) entry.api.onIntent(arg);
      [...L.children].forEach(c => c.classList.toggle('hidden', c !== entry.el));
      L.classList.remove('hidden');
      E.home.classList.add('hidden');
      E.apps.classList.add('hidden');
      entry.el.classList.remove('app-enter'); void entry.el.offsetWidth; entry.el.classList.add('app-enter');
      SA.current = id;
      SA.touch(id);
      if (entry.api.onResume) entry.api.onResume();
      E.log('I', 'ActivityTaskManager', `START u0 {cmp=${id === 'chrome' ? 'com.android.chrome/.Main' : 'com.android.' + id + '/.Main'}}`);
    },

    order: [],
    touch(id) { SA.order = [id, ...SA.order.filter(x => x !== id)]; },

    hide() {
      const L = SA.layer();
      if (SA.current) { const e = SA.open.get(SA.current); if (e && e.api.onPause) e.api.onPause(); }
      L.classList.add('hidden');
      SA.current = null;
    },

    /** Wstecz w aplikacji systemowej; false = zamknij aplikację. */
    back() {
      const e = SA.open.get(SA.current);
      if (e && e.api.back && e.api.back()) return true;
      SA.close(SA.current);
      CC.emulator.showHome();
      return true;
    },

    close(id) {
      const e = SA.open.get(id);
      if (!e) return;
      if (e.api.onDestroy) e.api.onDestroy();
      e.el.remove();
      SA.open.delete(id);
      SA.order = SA.order.filter(x => x !== id);
      if (SA.current === id) { SA.current = null; SA.layer().classList.add('hidden'); }
    },

    closeAll() { [...SA.open.keys()].forEach(SA.close); },

    /* ---------- Ostatnie aplikacje ---------- */
    recents() {
      const E = CC.emulator;
      E.closeRecents();
      const tasks = [];
      if (E.rt && E.rt.running) tasks.push({ id: 'user', title: E.rt.appName() });
      SA.order.forEach(id => { if (SA.open.has(id)) tasks.push({ id, title: SA.apps[id].title() }); });
      if (E.userApp === 'front' || SA.current) { /* aktualna na początku */ }
      const wrap = h('div', { class: 'emu-recents' });
      const list = h('div', { class: 'rec-list' });
      if (!tasks.length) list.appendChild(h('div', { class: 'rec-empty' }, t('emu.noRecent')));
      tasks.forEach(task => {
        const card = h('div', { class: 'rec-card' },
          h('div', { class: 'rec-head' }, task.id === 'user' ? h('span', { class: 'home-ic user' }) : appIcon(task.id), h('span', null, task.title),
            h('button', { class: 'rec-x', title: t('emu.closeApp'), html: icon('close', 14), onclick: ev => { ev.stopPropagation(); if (task.id === 'user') E.stop(true); else SA.close(task.id); card.remove(); if (!list.querySelector('.rec-card')) { E.closeRecents(); E.showHome(); } } })),
          h('div', { class: 'rec-thumb' }, h('span', null, task.title)));
        card.addEventListener('click', () => { E.closeRecents(); if (task.id === 'user') E.resumeUserApp(); else SA.launch(task.id); });
        // przesunięcie w górę zamyka zadanie
        let sy = null;
        card.addEventListener('pointerdown', ev => { sy = ev.clientY; });
        card.addEventListener('pointerup', ev => { if (sy != null && sy - ev.clientY > 60) card.querySelector('.rec-x').click(); sy = null; });
        list.appendChild(card);
      });
      wrap.append(list, h('div', { class: 'rec-foot' },
        tasks.length ? h('button', { class: 'rec-clear', onclick: () => { E.stop(true); SA.closeAll(); E.closeRecents(); E.showHome(); } }, t('emu.clearAll')) : null));
      wrap.addEventListener('click', ev => { if (ev.target === wrap) { E.closeRecents(); } });
      E.overlays.appendChild(wrap);
    }
  };

  /* ======================= Chrome ======================= */
  function buildChrome(root, startUrl) {
    const hist = [];
    let pos = -1;
    const omni = h('input', { class: 'chr-omni', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: t('chr.placeholder'), enterkeyhint: 'go' });
    const content = h('div', { class: 'chr-content' });
    const btn = (ic, title, fn) => h('button', { class: 'chr-btn', title, html: icon(ic, 18), onclick: fn });
    const bar = h('div', { class: 'chr-bar' }, btn('home', t('chr.home'), () => go('')), h('div', { class: 'chr-omni-wrap' }, h('span', { class: 'chr-lock', html: icon('globe', 14) }), omni), btn('sync', t('chr.reload'), () => show(hist[pos] || '')), btn('dots', t('chr.menu'), () => menu()));
    const foot = h('div', { class: 'chr-foot hidden' },
      h('span', null, t('chr.blockedHint')),
      h('button', { onclick: () => { const u = hist[pos]; if (u) window.open(u, '_blank', 'noopener'); } }, t('chr.openTab')));
    root.append(bar, content, foot);

    function normalize(q) {
      q = q.trim();
      if (!q) return '';
      if (/^[a-z]+:\/\//i.test(q)) return q;
      if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) && !/\s/.test(q)) return 'https://' + q;
      return SEARCH(q);
    }
    function go(q) {
      const url = normalize(q);
      hist.splice(pos + 1);
      hist.push(url);
      pos = hist.length - 1;
      show(url);
    }
    function show(url) {
      omni.value = url.startsWith('https://www.google.com/search?igu=1&q=') ? decodeURIComponent(url.split('&q=')[1] || '') : url;
      content.innerHTML = '';
      foot.classList.toggle('hidden', !url);
      if (!url) { content.appendChild(startPage()); return; }
      const loader = h('div', { class: 'chr-progress' });
      const frame = h('iframe', { class: 'chr-frame', src: url, referrerpolicy: 'no-referrer', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox', allow: 'geolocation; fullscreen' });
      frame.addEventListener('load', () => loader.remove());
      content.append(loader, frame);
      CC.emulator.log('I', 'chromium', 'Navigate: ' + url);
    }
    function startPage() {
      const q = h('input', { class: 'chr-search', placeholder: t('chr.placeholder'), enterkeyhint: 'search' });
      q.addEventListener('keydown', e => { if (e.key === 'Enter' && q.value.trim()) go(q.value); });
      const tiles = h('div', { class: 'chr-tiles' });
      QUICK.forEach(s => tiles.appendChild(h('button', { class: 'chr-tile', onclick: () => go(s.url) }, h('span', { class: 'chr-tile-ic', style: { background: s.color } }, s.letter), h('span', null, s.title))));
      return h('div', { class: 'chr-start' }, h('div', { class: 'chr-logo', html: icon('globe', 44) }), q, tiles, h('p', { class: 'chr-note' }, t('chr.note')));
    }
    function menu() {
      const items = [
        [t('chr.newTab'), () => go('')],
        [t('chr.forward'), () => { if (pos < hist.length - 1) { pos++; show(hist[pos]); } }],
        [t('chr.openTab'), () => { const u = hist[pos]; if (u) window.open(u, '_blank', 'noopener'); }],
        [t('chr.history'), () => { content.innerHTML = ''; const l = h('div', { class: 'chr-hist' }, h('b', null, t('chr.history'))); [...new Set(hist.filter(Boolean))].reverse().forEach(u => l.appendChild(h('button', { onclick: () => go(u) }, u))); content.appendChild(l); }]
      ];
      CC.emulator.dialog({ items: items.map(i => i[0]), buttons: [] }, (b, i) => items[i][1]());
    }
    omni.addEventListener('keydown', e => { if (e.key === 'Enter') { go(omni.value); omni.blur(); } });
    omni.addEventListener('focus', () => omni.select());
    if (startUrl) go(startUrl); else show('');
    return {
      back() { if (pos > 0) { pos--; show(hist[pos]); return true; } if (pos === 0 && hist[0]) { pos = -1; hist.length = 0; show(''); return true; } return false; },
      onIntent(url) { go(url); }
    };
  }

  /* ======================= Ustawienia ======================= */
  function buildSettings(root) {
    const E = CC.emulator;
    const stack = [];
    const page = (title, rows) => h('div', { class: 'set-page' }, h('div', { class: 'set-title' }, stack.length ? h('button', { class: 'set-back', html: icon('back', 20), onclick: () => api.back() }) : null, h('span', null, title)), h('div', { class: 'set-list' }, ...rows));
    const row = (ic, title, sub, fn, right) => h('button', { class: 'set-row', onclick: fn }, ic ? h('span', { class: 'set-ic', html: icon(ic, 20) }) : null, h('span', { class: 'set-txt' }, h('b', null, title), sub ? h('span', null, sub) : null), right || null);
    const toggle = (on, fn) => { const s = h('span', { class: 'set-switch' + (on ? ' on' : '') }); s.addEventListener('click', e => { e.stopPropagation(); s.classList.toggle('on'); fn(s.classList.contains('on')); }); return s; };
    const st = E.state;
    function show(p) { root.innerHTML = ''; root.appendChild(p); }
    function main() {
      const d = CC.deviceById(E.device);
      return page(t('emu.settings'), [
        h('div', { class: 'set-search' }, icon('search', 16), h('span', null, t('set.search'))),
        row('sync', t('set.network'), 'Wi-Fi · AndroidWifi', () => push(network())),
        row('phone', t('set.display'), E.night ? t('set.darkOn') : t('set.darkOff'), () => push(display())),
        row('power', t('set.battery'), `${st.battery.level}%${st.battery.charging ? ' · ' + t('emu.charging') : ''}`, () => push(battery())),
        row('globe', t('set.language'), langName(E.locale), () => push(language())),
        row('sensors', t('set.location'), `${st.location.lat.toFixed(4)}, ${st.location.lng.toFixed(4)}`, () => { E.extended.classList.remove('hidden'); }),
        row('android', t('set.apps'), t('set.appsSub'), () => push(apps())),
        row('info', t('set.about'), `${d.name} · Android ${androidVer(d.api)}`, () => push(about()))
      ]);
    }
    function network() { let wifi = true; return page(t('set.network'), [row('sync', 'Wi-Fi', 'AndroidWifi', null, toggle(wifi, v => { wifi = v; })), row('globe', t('set.mobile'), 'T-Mobile · 5G', null, toggle(true, () => {})), row('phone', t('set.airplane'), '', null, toggle(false, () => {}))]); }
    function display() {
      return page(t('set.display'), [
        row('eye', t('set.dark'), t('set.darkSub'), null, toggle(E.night, v => { E.setNight(v); })),
        row('rotate', t('set.rotate'), '', null, toggle(true, () => {}))
      ]);
    }
    function battery() {
      return page(t('set.battery'), [
        h('div', { class: 'set-big' }, `${st.battery.level}%`),
        row('power', t('set.saver'), '', null, toggle(false, () => {})),
        row('sensors', t('emu.extended'), t('set.batteryHint'), () => E.extended.classList.remove('hidden'))
      ]);
    }
    function language() {
      return page(t('set.language'), LANGS.map(([code, name]) => row(null, code ? name : t(name), code || '', () => { E.setLocale(code); api.back(); }, h('span', { class: 'set-radio' + (E.locale === code ? ' on' : '') }))));
    }
    function apps() {
      const items = [];
      const name = CC.project.data ? CC.project.data.name : 'App';
      items.push(row('android', name, CC.project.data ? CC.project.data.pkg : '', () => {
        E.dialog({ title: name, message: t('set.appInfo'), buttons: [{ kind: 'negative', text: t('set.forceStop'), which: 0 }, { kind: 'positive', text: t('set.clearData'), which: 1 }] }, b => {
          if (!b) return;
          if (b.which === 0) { E.stop(true); E.toast(t('set.stopped')); }
          if (b.which === 1) { try { Object.keys(localStorage).filter(k => k.startsWith('cc.prefs.')).forEach(k => localStorage.removeItem(k)); } catch { /* */ } E.toast(t('set.cleared')); }
        });
      }));
      ['Chrome', t('emu.camera'), t('emu.calculator'), t('emu.clock'), t('emu.gallery')].forEach(n => items.push(row(null, n, t('set.system'), null)));
      return page(t('set.apps'), items);
    }
    function about() {
      const d = CC.deviceById(E.device);
      return page(t('set.about'), [
        row('phone', t('set.model'), d.name), row('android', t('set.version'), `Android ${androidVer(d.api)} (API ${d.api})`),
        row('info', t('set.build'), 'CC.' + d.api + '.260101.001'), row('settings', t('set.resolution'), `${d.w} × ${d.h} dp`),
        row('info', t('set.kernel'), 'CappyCoder virtual device')
      ]);
    }
    function push(p) { stack.push(root.firstChild); show(p); }
    const api = {
      back() { if (!stack.length) return false; stack.pop(); show(stack.length ? stack[stack.length - 1] : main()); if (!stack.length) show(main()); return true; },
      onResume() { if (!stack.length) show(main()); }
    };
    show(main());
    return api;
  }
  const androidVer = api => ({ 36: '16', 35: '15', 34: '14', 33: '13', 32: '12L', 31: '12', 30: '11', 29: '10', 28: '9' }[api] || String(api));
  const langName = code => { const l = LANGS.find(x => x[0] === code); return !l || !code ? t('emu.lang.system') : l[1]; };

  /* ======================= Aparat ======================= */
  function buildCamera(root) {
    const video = h('video', { class: 'cam-video', autoplay: true, playsinline: true, muted: true });
    const msg = h('div', { class: 'cam-msg' }, t('cam.starting'));
    const thumb = h('button', { class: 'cam-thumb', title: t('emu.gallery'), onclick: () => SA.launch('gallery') });
    let facing = 'environment';
    let stream = null;
    const shutter = h('button', { class: 'cam-shutter', title: t('cam.take'), onclick: () => take() });
    const flip = h('button', { class: 'cam-flip', html: icon('sync', 22), title: t('cam.flip'), onclick: () => { facing = facing === 'user' ? 'environment' : 'user'; start(); } });
    root.append(h('div', { class: 'cam-view' }, video, msg), h('div', { class: 'cam-controls' }, thumb, shutter, flip));
    async function start() {
      stop();
      msg.textContent = t('cam.starting'); msg.classList.remove('hidden');
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera API');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
        video.srcObject = stream;
        video.classList.toggle('mirror', facing === 'user');
        msg.classList.add('hidden');
      } catch (e) {
        msg.textContent = t('cam.none');
        video.srcObject = null;
      }
    }
    function stop() { if (stream) { stream.getTracks().forEach(tr => tr.stop()); stream = null; } }
    function take() {
      const c = document.createElement('canvas');
      const w = video.videoWidth || 640, hh = video.videoHeight || 480;
      c.width = w; c.height = hh;
      const g = c.getContext('2d');
      if (stream && video.videoWidth) { if (facing === 'user') { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(video, 0, 0, w, hh); }
      else { const gr = g.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#3DDC84'); gr.addColorStop(1, '#6750A4'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); g.fillStyle = '#fff'; g.font = '32px sans-serif'; g.fillText(new Date().toLocaleTimeString(), 24, hh - 32); }
      const url = c.toDataURL('image/jpeg', 0.85);
      SA.photos.unshift({ url, time: new Date() });
      thumb.style.backgroundImage = `url(${url})`;
      root.classList.remove('flash'); void root.offsetWidth; root.classList.add('flash');
      CC.emulator.log('I', 'Camera', 'Photo captured ' + w + 'x' + hh);
    }
    return { onResume: start, onPause: stop, onDestroy: stop };
  }

  function buildGallery(root) {
    function render() {
      root.innerHTML = '';
      root.appendChild(h('div', { class: 'set-title' }, h('span', null, t('emu.gallery'))));
      const grid = h('div', { class: 'gal-grid' });
      if (!SA.photos.length) grid.appendChild(h('p', { class: 'gal-empty' }, t('gal.empty')));
      SA.photos.forEach((p, i) => {
        const im = h('button', { class: 'gal-item', style: { backgroundImage: `url(${p.url})` } });
        im.onclick = () => { root.innerHTML = ''; root.append(h('div', { class: 'gal-full' }, h('img', { src: p.url, alt: '' }), h('div', { class: 'gal-bar' }, h('button', { onclick: render, html: icon('back', 20) }), h('a', { href: p.url, download: `IMG_${i + 1}.jpg`, html: icon('download', 20), title: t('gal.save') }), h('button', { html: icon('trash', 20), onclick: () => { SA.photos.splice(i, 1); render(); } })))); };
        grid.appendChild(im);
      });
      root.appendChild(grid);
    }
    render();
    return { onResume: render, back() { if (root.querySelector('.gal-full')) { render(); return true; } return false; } };
  }

  /* ======================= Kalkulator ======================= */
  function buildCalculator(root) {
    let expr = '';
    const out = h('div', { class: 'calc-expr' });
    const res = h('div', { class: 'calc-res' });
    const keys = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '%', '0', ',', '='];
    const pad = h('div', { class: 'calc-pad' });
    const evaluate = s => {
      const js = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '.').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
      if (!/^[\d+\-*/().\s]+$/.test(js)) return '';
      try { const v = Function('"use strict";return (' + js + ')')(); return Number.isFinite(v) ? String(+v.toPrecision(12)).replace('.', ',') : t('calc.err'); } catch { return ''; }
    };
    const paint = () => { out.textContent = expr || '0'; res.textContent = expr ? evaluate(expr) : ''; };
    keys.forEach(k => pad.appendChild(h('button', { class: 'calc-k' + (/[÷×−+=]/.test(k) ? ' op' : '') + (k === 'C' ? ' fn' : ''), onclick: () => {
      if (k === 'C') expr = '';
      else if (k === '=') { const r = evaluate(expr); if (r && r !== t('calc.err')) expr = r; }
      else expr += k;
      paint();
    } }, k)));
    root.append(h('div', { class: 'calc-display' }, out, res), pad);
    paint();
    return { back() { if (expr) { expr = expr.slice(0, -1); paint(); return true; } return false; } };
  }

  /* ======================= Zegar ======================= */
  function buildClock(root) {
    let tab = 'clock', swStart = 0, swAcc = 0, swRun = false, laps = [], timerEnd = 0, timerLeft = 5 * 60000, timerRun = false;
    const body = h('div', { class: 'clk-body' });
    const tabs = h('div', { class: 'clk-tabs' });
    [['clock', t('clk.clock')], ['stopwatch', t('clk.stopwatch')], ['timer', t('clk.timer')]].forEach(([id, l]) => tabs.appendChild(h('button', { 'data-t': id, onclick: () => { tab = id; render(); } }, l)));
    root.append(body, tabs);
    const fmt = ms => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000 / 10)).padStart(2, '0')}`; };
    function render() {
      tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
      body.innerHTML = '';
      if (tab === 'clock') {
        const d = new Date();
        body.append(h('div', { class: 'clk-big' }, d.toLocaleTimeString(CC.i18n.lang)), h('div', { class: 'clk-sub' }, d.toLocaleDateString(CC.i18n.lang, { weekday: 'long', day: 'numeric', month: 'long' })),
          h('div', { class: 'clk-zones' }, ...[['London', 'Europe/London'], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo']].map(([n, z]) => h('div', null, h('b', null, n), h('span', null, d.toLocaleTimeString(CC.i18n.lang, { timeZone: z, hour: '2-digit', minute: '2-digit' }))))));
      } else if (tab === 'stopwatch') {
        const el = swRun ? swAcc + (Date.now() - swStart) : swAcc;
        body.append(h('div', { class: 'clk-big mono' }, fmt(el)),
          h('div', { class: 'clk-btns' },
            h('button', { class: 'clk-b', onclick: () => { if (swRun) { laps.unshift(el); } else { swAcc = 0; laps = []; } render(); } }, swRun ? t('clk.lap') : t('clk.reset')),
            h('button', { class: 'clk-b main', onclick: () => { if (swRun) { swAcc += Date.now() - swStart; swRun = false; } else { swStart = Date.now(); swRun = true; } render(); } }, swRun ? t('clk.stop') : t('clk.start'))),
          h('div', { class: 'clk-laps' }, ...laps.map((l, i) => h('div', null, `#${laps.length - i}`, h('span', null, fmt(l))))));
      } else {
        const left = timerRun ? Math.max(0, timerEnd - Date.now()) : timerLeft;
        if (timerRun && left <= 0) { timerRun = false; timerLeft = 5 * 60000; CC.emulator.vibrate(600); CC.emulator.toast(t('clk.timeUp'), true); }
        body.append(h('div', { class: 'clk-big mono' }, fmt(left).slice(0, 5)),
          h('div', { class: 'clk-btns' },
            ...[-60000, 60000].map(d => h('button', { class: 'clk-b', disabled: timerRun, onclick: () => { timerLeft = Math.max(10000, timerLeft + d); render(); } }, d > 0 ? '+1 min' : '−1 min')),
            h('button', { class: 'clk-b main', onclick: () => { if (timerRun) { timerLeft = Math.max(0, timerEnd - Date.now()); timerRun = false; } else { timerEnd = Date.now() + timerLeft; timerRun = true; } render(); } }, timerRun ? t('clk.stop') : t('clk.start'))));
      }
    }
    // odświeżamy tylko tekst (przebudowa przycisków gubiłaby kliknięcia)
    const tick = () => {
      if (tab === 'clock') { if (root.isConnected) render(); return; }
      const big = body.querySelector('.clk-big');
      if (tab === 'stopwatch' && big) big.textContent = fmt(swRun ? swAcc + (Date.now() - swStart) : swAcc);
      if (tab === 'timer') {
        const left = timerRun ? Math.max(0, timerEnd - Date.now()) : timerLeft;
        if (timerRun && left <= 0) render(); else if (big) big.textContent = fmt(left).slice(0, 5);
      }
    };
    const iv = setInterval(tick, 200);
    render();
    return { onDestroy: () => clearInterval(iv) };
  }
})();
