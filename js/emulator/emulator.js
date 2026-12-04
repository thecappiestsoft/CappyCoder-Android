/*
 * emulator/emulator.js – panel "Running Devices": wirtualne urządzenie z paskiem stanu,
 * ekranem startowym, aktywnościami, Toast/Snackbar/dialogami oraz rozszerzonymi kontrolkami
 * (bateria, lokalizacja, czujniki – wirtualne lub z prawdziwego telefonu).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const E = CC.emulator = {
    device: CC.util.store.get('cc.emu.device', 'medium'),
    landscape: false,
    night: CC.util.store.get('cc.emu.night', false),
    locale: CC.util.store.get('cc.emu.locale', ''),
    pid: 4242,
    state: { battery: { level: 85, charging: false }, location: { lat: 52.2297, lng: 21.0122 }, accel: [0, 9.81, 0], gyro: [0, 0, 0], light: 300, proximity: 5, realSensors: false },
    rt: null,
    fullscreen: false,

    init(container, opts) {
      opts = opts || {};
      E.fullscreen = !!opts.fullscreen;
      E.container = container;
      container.innerHTML = '';
      container.classList.add('emu-panel');
      if (E.fullscreen) container.classList.add('fullscreen');

      E.toolbar = h('div', { class: 'emu-toolbar' });
      E.stage = h('div', { class: 'emu-stage' });
      E.frame = h('div', { class: 'emu-device' });
      E.screen = h('div', { class: 'emu-screen' });
      E.statusbar = h('div', { class: 'emu-statusbar' });
      E.apps = h('div', { class: 'emu-apps' });
      E.home = h('div', { class: 'emu-home' });
      E.overlays = h('div', { class: 'emu-overlays' });
      E.navbar = h('div', { class: 'emu-navbar' }, h('span', { class: 'pill' }));
      E.screen.append(E.statusbar, E.apps, E.home, E.overlays, E.navbar);
      E.frame.appendChild(E.screen);
      E.stage.appendChild(E.frame);
      E.side = h('div', { class: 'emu-side' });
      E.extended = h('div', { class: 'emu-extended hidden' });
      container.append(E.toolbar, h('div', { class: 'emu-body' }, E.stage, E.side, E.extended));

      E.buildToolbar();
      E.buildSide();
      E.buildExtended();
      E.applyDevice();
      E.showHome();
      E.tickClock();
      setInterval(E.tickClock, 15000);
      new ResizeObserver(() => E.fit()).observe(E.stage);
      E.gestures();
      CC.bus.on('lang', () => { E.buildToolbar(); E.buildSide(); E.buildExtended(); if (!E.rt || !E.rt.running) E.showHome(); });
      CC.bus.on('project:loaded', () => { if (E.rt && E.rt.running) E.stop(true); else E.showHome(); E.buildExtended(); });
      setInterval(E.pumpSensors, 200);
    },

    /* ---------- Pasek narzędzi i przyciski boczne ---------- */
    buildToolbar() {
      const tb = E.toolbar;
      tb.innerHTML = '';
      const sel = h('select', { class: 'cc-select', title: t('emu.device') });
      CC.DEVICES.forEach(d => sel.appendChild(h('option', { value: d.id }, `${d.name} API ${d.api}`)));
      sel.value = E.device;
      sel.addEventListener('change', () => { E.device = sel.value; CC.util.store.set('cc.emu.device', E.device); E.applyDevice(); });
      const btn = (ic, title, fn, extra) => h('button', { class: 'icon-btn' + (extra ? ' ' + extra : ''), title, html: icon(ic, 16), onclick: fn });
      tb.append(
        sel,
        btn('rotate', t('emu.rotate'), () => { E.landscape = !E.landscape; E.applyDevice(); if (E.rt && E.rt.running) E.restart(); }),
        btn('eye', t('emu.dark'), () => { E.night = !E.night; CC.util.store.set('cc.emu.night', E.night); E.applyDevice(); if (E.rt && E.rt.running) E.restart(); }, E.night ? 'active' : ''),
        btn('sensors', t('emu.extended'), () => E.extended.classList.toggle('hidden')),
        btn('share', t('emu.phoneLink'), () => CC.device && CC.device.sharePreview())
      );
      if (E.fullscreen) tb.append(btn('run', t('run.run'), () => E.run()), btn('stop', t('run.stop'), () => E.stop()));
    },

    buildSide() {
      const s = E.side;
      s.innerHTML = '';
      const b = (ic, title, fn) => h('button', { class: 'emu-side-btn', title, html: icon(ic, 18), onclick: fn });
      s.append(
        b('power', t('emu.power'), () => (E.rt && E.rt.running ? E.stop() : E.run())),
        b('volUp', t('emu.volUp'), () => E.volume(+1)),
        b('volDown', t('emu.volDown'), () => E.volume(-1)),
        b('rotate', t('emu.rotate'), () => { E.landscape = !E.landscape; E.applyDevice(); if (E.rt && E.rt.running) E.restart(); }),
        h('div', { class: 'sep' }),
        b('back', t('emu.back'), () => E.back()),
        b('home', t('emu.home'), () => E.goHome()),
        b('recents', t('emu.recents'), () => E.recents())
      );
    },

    /* ---------- Gesty: pasek na dole (dotknij/przesuń w górę = home, przesuń wyżej = ostatnie), krawędź = wstecz ---------- */
    gestures() {
      let start = null;
      E.navbar.addEventListener('pointerdown', ev => { start = { y: ev.clientY, t: Date.now() }; E.navbar.setPointerCapture(ev.pointerId); });
      E.navbar.addEventListener('pointerup', ev => {
        if (!start) return;
        const dy = start.y - ev.clientY;
        start = null;
        if (dy > 90) E.recents(); else E.goHome();
      });
      let edge = null;
      E.screen.addEventListener('pointerdown', ev => {
        const r = E.screen.getBoundingClientRect();
        const scale = r.width / E.size().w;
        const x = (ev.clientX - r.left) / scale;
        if (x < 14 || x > E.size().w - 14) edge = { x: ev.clientX, side: x < 14 ? 1 : -1 };
      }, true);
      E.screen.addEventListener('pointerup', ev => {
        if (edge && (ev.clientX - edge.x) * edge.side > 40) { ev.stopPropagation(); E.back(); E.edgeFlash(edge.side); }
        edge = null;
      }, true);
    },

    edgeFlash(side) {
      const f = h('div', { class: 'emu-edge ' + (side > 0 ? 'left' : 'right'), html: icon('back', 16) });
      E.overlays.appendChild(f);
      setTimeout(() => f.remove(), 350);
    },

    recents() {
      if (E.overlays.querySelector('.emu-recents')) { E.closeRecents(); return; }
      if (E.userFront()) E.pauseUserApp();
      CC.systemApps.recents();
    },
    closeRecents() { const r = E.overlays.querySelector('.emu-recents'); if (r) r.remove(); },

    /** Czy aplikacja ucznia jest na pierwszym planie. */
    userFront() { return !!(E.rt && E.rt.running && !E.apps.classList.contains('hidden') && E.home.classList.contains('hidden')); },

    /** Aplikacja ucznia w tle (onPause/onStop) – jak po naciśnięciu Home na telefonie. */
    pauseUserApp() {
      if (!E.rt || !E.rt.running || E.apps.classList.contains('hidden')) { E.apps.classList.add('hidden'); return; }
      const act = E.rt.top();
      if (act) E.rt.lifecycle(act, ['onPause', 'onStop']);
      E.apps.classList.add('hidden');
      E.log('I', 'ActivityTaskManager', 'Task moved to background');
    },

    resumeUserApp() {
      if (!E.rt || !E.rt.running) { E.run(); return; }
      CC.systemApps.hide();
      E.closeRecents();
      E.home.classList.add('hidden');
      E.apps.classList.remove('hidden');
      E.apps.classList.remove('app-enter'); void E.apps.offsetWidth; E.apps.classList.add('app-enter');
      const act = E.rt.top();
      if (act) { E.showScreen(act); E.rt.lifecycle(act, ['onRestart', 'onStart', 'onResume']); }
      E.rt.scheduleRelayout();
    },

    setNight(v) { E.night = v; CC.util.store.set('cc.emu.night', v); E.applyDevice(); E.buildToolbar(); if (E.rt && E.rt.running) E.restart(); },
    setLocale(code) { E.locale = code; CC.util.store.set('cc.emu.locale', code); E.toast(t('emu.langChanged')); if (E.rt && E.rt.running) E.restart(); else E.showHome(); },

    volume(d) {
      E.vol = CC.util.clamp((E.vol ?? 7) + d, 0, 15);
      E.showVolume();
    },

    showVolume() {
      let v = E.overlays.querySelector('.emu-volume');
      if (!v) { v = h('div', { class: 'emu-volume' }, h('div', { class: 'bar' }, h('div', { class: 'fill' }))); E.overlays.appendChild(v); }
      v.querySelector('.fill').style.height = (E.vol / 15 * 100) + '%';
      clearTimeout(E._volT);
      E._volT = setTimeout(() => v.remove(), 1500);
    },

    /* ---------- Rozszerzone kontrolki (czujniki) ---------- */
    buildExtended() {
      const x = E.extended;
      x.innerHTML = '';
      const st = E.state;
      const row = (label, input) => h('label', { class: 'ext-row' }, h('span', null, label), input);
      const range = (min, max, step, val, fn) => {
        const r = h('input', { type: 'range', min, max, step, value: val });
        const out = h('output', null, String(val));
        r.addEventListener('input', () => { out.textContent = r.value; fn(parseFloat(r.value)); });
        return h('span', { class: 'ext-range' }, r, out);
      };
      x.append(
        h('div', { class: 'ext-head' }, h('b', null, t('emu.extended')), h('button', { class: 'icon-btn', html: icon('close', 14), onclick: () => x.classList.add('hidden') })),
        h('div', { class: 'ext-sec' }, t('emu.battery')),
        row(t('emu.level'), range(0, 100, 1, st.battery.level, v => { st.battery.level = v; E.tickClock(); })),
        row(t('emu.charging'), (() => { const c = h('input', { type: 'checkbox' }); c.checked = st.battery.charging; c.onchange = () => { st.battery.charging = c.checked; E.tickClock(); }; return c; })()),
        h('div', { class: 'ext-sec' }, t('emu.location')),
        row('Lat', (() => { const i = h('input', { type: 'number', step: '0.0001', value: st.location.lat }); i.onchange = () => { st.location.lat = +i.value; E.rt && E.rt.dispatchLocation(st.location); }; return i; })()),
        row('Lng', (() => { const i = h('input', { type: 'number', step: '0.0001', value: st.location.lng }); i.onchange = () => { st.location.lng = +i.value; E.rt && E.rt.dispatchLocation(st.location); }; return i; })()),
        h('button', { class: 'btn small', onclick: () => E.useMyLocation() }, t('emu.myLocation')),
        h('div', { class: 'ext-sec' }, t('emu.sensors')),
        row('Accel X', range(-20, 20, 0.1, st.accel[0], v => { st.accel[0] = v; })),
        row('Accel Y', range(-20, 20, 0.1, st.accel[1], v => { st.accel[1] = v; })),
        row('Accel Z', range(-20, 20, 0.1, st.accel[2], v => { st.accel[2] = v; })),
        row(t('emu.light'), range(0, 2000, 10, st.light, v => { st.light = v; })),
        row(t('emu.proximity'), range(0, 5, 1, st.proximity, v => { st.proximity = v; })),
        h('button', { class: 'btn small', onclick: () => E.shake() }, t('emu.shake')),
        h('div', { class: 'ext-sec' }, t('emu.hardware')),
        h('button', { class: 'btn small', onclick: () => E.toggleRealSensors() }, st.realSensors ? t('emu.realOff') : t('emu.realOn')),
        h('p', { class: 'hint' }, t('emu.realHint')),
        h('div', { class: 'ext-sec' }, t('emu.language')),
        (() => {
          const s = h('select', { class: 'cc-select' }, h('option', { value: '' }, t('emu.langDefault')));
          CC.project.locales().forEach(l => s.appendChild(h('option', { value: l }, l)));
          s.value = E.locale;
          s.onchange = () => { E.locale = s.value; CC.util.store.set('cc.emu.locale', E.locale); if (E.rt && E.rt.running) E.restart(); };
          return s;
        })()
      );
    },

    useMyLocation() {
      if (!navigator.geolocation) return E.toast(t('emu.noGeo'));
      navigator.geolocation.getCurrentPosition(p => {
        E.state.location = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) };
        E.buildExtended();
        E.extended.classList.remove('hidden');
        E.rt && E.rt.dispatchLocation(E.state.location);
      }, () => E.toast(t('emu.noGeo')));
    },

    toggleRealSensors() {
      const st = E.state;
      st.realSensors = !st.realSensors;
      const onMotion = ev => {
        const a = ev.accelerationIncludingGravity;
        if (a && a.x != null) st.accel = [+(-a.x).toFixed(2), +(-a.y).toFixed(2), +(-a.z).toFixed(2)];
        const r = ev.rotationRate;
        if (r) st.gyro = [(r.alpha || 0) * Math.PI / 180, (r.beta || 0) * Math.PI / 180, (r.gamma || 0) * Math.PI / 180];
      };
      if (st.realSensors) {
        const start = () => window.addEventListener('devicemotion', onMotion);
        E._onMotion = onMotion;
        if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().then(r => r === 'granted' && start()).catch(() => {});
        else start();
        if ('AmbientLightSensor' in window) { try { const ls = new window.AmbientLightSensor(); ls.onreading = () => { st.light = ls.illuminance; }; ls.start(); } catch { /* */ } }
        if (navigator.getBattery) navigator.getBattery().then(b => { st.battery = { level: Math.round(b.level * 100), charging: b.charging }; E.tickClock(); });
        E.toast(t('emu.realActive'));
      } else if (E._onMotion) window.removeEventListener('devicemotion', E._onMotion);
      E.buildExtended();
      if (!E.fullscreen) E.extended.classList.remove('hidden');
    },

    shake() {
      const st = E.state;
      const base = st.accel.slice();
      let i = 0;
      const id = setInterval(() => {
        st.accel = [base[0] + (i % 2 ? 18 : -18), base[1] + (i % 2 ? -12 : 12), base[2]];
        if (++i > 6) { clearInterval(id); st.accel = base; }
      }, 60);
      E.frame.classList.add('shaking');
      setTimeout(() => E.frame.classList.remove('shaking'), 450);
    },

    pumpSensors() {
      if (!E.rt || !E.rt.running || !E.rt.sensorListeners.length) return;
      const st = E.state;
      const types = new Set(E.rt.sensorListeners.map(l => l.sensor.type));
      if (types.has(1)) E.rt.dispatchSensor(1, st.accel);
      if (types.has(9)) E.rt.dispatchSensor(9, st.accel);
      if (types.has(10)) E.rt.dispatchSensor(10, [st.accel[0], st.accel[1] - 9.81, st.accel[2]]);
      if (types.has(4)) E.rt.dispatchSensor(4, st.gyro);
      if (types.has(5)) E.rt.dispatchSensor(5, [st.light]);
      if (types.has(8)) E.rt.dispatchSensor(8, [st.proximity]);
      if (types.has(2)) E.rt.dispatchSensor(2, [22, -5, -40]);
      if (types.has(13)) E.rt.dispatchSensor(13, [22.5]);
    },

    sensorsUsed() { /* lista czujników aktualizowana co 200 ms w pumpSensors */ },

    /* ---------- Urządzenie / skalowanie ---------- */
    size() {
      if (E.nativeSize) return E.nativeSize;
      const d = CC.deviceById(E.device);
      return E.landscape ? { w: d.h, h: d.w } : { w: d.w, h: d.h };
    },
    isLandscape() { return E.landscape; },
    deviceName() { return CC.deviceById(E.device).name; },

    applyDevice() {
      const d = CC.deviceById(E.device);
      const s = E.size();
      E.screen.style.width = s.w + 'px';
      E.screen.style.height = s.h + 'px';
      E.screen.style.borderRadius = d.radius + 'px';
      E.frame.style.borderRadius = (d.radius + 10) + 'px';
      E.screen.classList.toggle('night', E.night);
      E.fit();
      // nowy rozmiar ekranu → ponowny układ widoków działającej aplikacji
      if (E.rt && E.rt.running) { E.rt.scheduleRelayout(); setTimeout(() => E.rt && E.rt.running && E.rt.scheduleRelayout(), 60); }
    },

    fit() {
      if (!E.stage) return;
      const s = E.size();
      const pad = E.nativeSize ? 0 : (E.fullscreen ? 8 : 28);
      const sw = E.stage.clientWidth - pad, sh = E.stage.clientHeight - pad;
      if (sw <= 0 || sh <= 0) return;
      const scale = E.nativeSize ? 1 : Math.min(1.4, sw / (s.w + 20), sh / (s.h + 20));
      E.frame.style.transform = `scale(${scale})`;
      const fr = E.nativeSize ? 0 : 20;
      E.frame.style.width = (s.w + fr) + 'px';
      E.frame.style.height = (s.h + fr) + 'px';
      E.frame.style.marginLeft = Math.max(0, (sw - (s.w + fr) * scale) / 2 + pad / 2) + 'px';
      E.frame.style.marginTop = (Math.max(0, (sh - (s.h + fr) * scale) / 2) + pad / 2) + 'px';
    },

    tickClock() {
      const d = new Date();
      const time = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      const b = E.state.battery;
      E.statusbar.innerHTML = `<span class="sb-time">${time}</span><span class="sb-icons">` +
        `<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M12 21 0 8.5A17 17 0 0 1 24 8.5z"/></svg>` +
        `<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M2 22h20V2z"/></svg>` +
        `<span class="sb-bat"><span style="width:${b.level}%"></span></span>${b.charging ? '⚡' : ''}</span>`;
    },

    renderOpts() { return { interactive: true, night: E.night, locale: E.locale }; },

    /* ---------- Ekran startowy (launcher) ---------- */
    showHome() {
      E.closeRecents();
      if (CC.systemApps) CC.systemApps.hide();
      if (!(E.rt && E.rt.running)) E.apps.innerHTML = '';
      E.apps.classList.add('hidden');
      E.home.classList.remove('hidden');
      E.home.innerHTML = '';
      const R = CC.renderer.createContext({ night: E.night });
      const name = (R.values.string.app_name) || (CC.project.data && CC.project.data.name) || 'App';
      const iconUrl = CC.views.drawableUrl(R, '@mipmap/ic_launcher');
      const d = new Date();
      E.home.append(
        h('div', { class: 'home-clock' }, String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')),
        h('div', { class: 'home-date' }, d.toLocaleDateString(CC.i18n.lang, { weekday: 'long', day: 'numeric', month: 'long' })),
        h('button', { class: 'home-search', onclick: () => CC.systemApps.launch('chrome') }, h('span', { html: icon('search', 16) }), h('span', null, t('chr.placeholder'))),
        h('div', { class: 'home-grid' },
          h('button', { class: 'home-app user' + (E.rt && E.rt.running ? ' running' : ''), title: name, onclick: () => (E.rt && E.rt.running ? E.resumeUserApp() : E.run()) },
            iconUrl ? h('img', { src: iconUrl, alt: '' }) : h('span', { class: 'home-ic' }),
            h('span', null, name)),
          ...CC.systemApps.homeIcons().map(a => h('button', { class: 'home-app', title: a.title, onclick: () => CC.systemApps.launch(a.id) }, a.icon, h('span', null, a.title)))
        ),
        h('div', { class: 'home-hint' }, t('emu.homeHint'))
      );
    },

    goHome() {
      E.closeTopOverlay();
      if (E.userFront()) E.pauseUserApp();
      E.showHome();
    },

    /* ---------- Uruchamianie ---------- */
    run() {
      if (!E.rt) E.rt = new CC.AndroidRuntime(E);
      E.closeAllOverlays();
      E.pid = 1000 + Math.floor(Math.random() * 30000);
      E.home.classList.add('hidden');
      E.closeRecents();
      if (CC.systemApps) CC.systemApps.hide();
      E.apps.innerHTML = '';
      E.apps.classList.remove('hidden');
      CC.bus.emit('run:state', 'starting');
      E.log('I', 'Zygote', `Process ${CC.project.data.pkg} created, pid ${E.pid}`);
      const ok = E.rt.start();
      CC.bus.emit('run:state', ok && E.rt.running ? 'running' : 'stopped');
      return ok;
    },

    restart() { E.stop(true); E.run(); },

    stop(silent) {
      if (E.rt) E.rt.stop(silent);
      E.closeAllOverlays();
      E.apps.innerHTML = '';
      E.showHome();
      CC.bus.emit('run:state', 'stopped');
    },

    back() {
      if (E.overlays.querySelector('.emu-recents')) { E.closeRecents(); return; }
      if (E.closeTopOverlay()) return;
      if (CC.systemApps && CC.systemApps.current) { CC.systemApps.back(); return; }
      if (E.userFront()) { E.rt.back(); return; }
    },

    /* ---------- API dla AndroidRuntime ---------- */
    log(level, tag, msg) {
      CC.bus.emit('logcat', { level, tag, msg, pid: E.pid, time: new Date() });
    },

    newScreen() {
      const s = h('div', { class: 'emu-activity' },
        h('div', { class: 'emu-actionbar' }, h('span', { class: 'ab-up hidden', html: icon('back', 22) }), h('div', { class: 'ab-titles' }, h('span', { class: 'ab-title' }), h('span', { class: 'ab-sub' }))),
        h('div', { class: 'emu-content' }));
      s.querySelector('.ab-up').addEventListener('click', () => E.back());
      E.apps.appendChild(s);
      return s;
    },

    showScreen(act) {
      [...E.apps.children].forEach(c => c.classList.toggle('hidden', c !== act.screen));
      if (CC.systemApps && CC.systemApps.current) CC.systemApps.hide();
      E.apps.classList.remove('hidden');
      E.home.classList.add('hidden');
      E.updateActionBar(act);
    },

    updateActionBar(act) {
      const ab = act.screen.querySelector('.emu-actionbar');
      const R = act.Rres || CC.renderer.createContext(E.renderOpts());
      const show = !R.theme.noActionBar && !act.customToolbar && !act.hideActionBar;
      ab.classList.toggle('hidden', !show);
      ab.querySelector('.ab-title').textContent = act.title || '';
      ab.querySelector('.ab-sub').textContent = act.subtitle || '';
      ab.querySelector('.ab-up').classList.toggle('hidden', !act.homeAsUp);
      for (const [k, v] of Object.entries(R.colors)) act.screen.style.setProperty('--md-' + k, v);
      act.screen.classList.toggle('night', R.night);
    },

    setTitle(act, title) { act.title = title; E.updateActionBar(act); },

    contentChanged() { /* miejsce na dodatkowe odświeżenia */ },

    toast(text, long) {
      let wrap = E.overlays.querySelector('.emu-toasts');
      if (!wrap) { wrap = h('div', { class: 'emu-toasts' }); E.overlays.appendChild(wrap); }
      const el = h('div', { class: 'emu-toast' }, text);
      wrap.innerHTML = '';
      wrap.appendChild(el);
      E.log('I', 'Toast', 'Show toast: "' + text + '"');
      setTimeout(() => el.classList.add('out'), long ? 3300 : 1800);
      setTimeout(() => el.remove(), long ? 3600 : 2100);
    },

    snackbar(spec, onAction) {
      E.closeSnackbar();
      const el = h('div', { class: 'emu-snackbar' }, h('span', null, spec.text));
      if (spec.action) el.appendChild(h('button', { onclick: () => { onAction(); E.closeSnackbar(); } }, spec.action));
      E.overlays.appendChild(el);
      if (spec.duration !== -2) E._snackT = setTimeout(E.closeSnackbar, spec.duration === 0 ? 3500 : 2000);
    },

    closeSnackbar() { clearTimeout(E._snackT); const s = E.overlays.querySelector('.emu-snackbar'); if (s) s.remove(); },

    dialog(spec, onClick) {
      const scrim = h('div', { class: 'emu-scrim' });
      const box = h('div', { class: 'emu-dialog' });
      if (spec.title) box.appendChild(h('div', { class: 'dlg-title' }, spec.title));
      if (spec.message) box.appendChild(h('div', { class: 'dlg-msg' }, spec.message));
      const close = () => scrim.remove();
      if (spec.items) {
        const list = h('div', { class: 'dlg-items' });
        spec.items.forEach((it, i) => {
          const row = h('div', { class: 'dlg-item' + (spec.single ? ' single' : '') + (spec.single && spec.checked === i ? ' checked' : '') }, spec.single ? h('span', { class: 'radio' }) : null, it);
          row.onclick = () => { if (spec.single) { list.querySelectorAll('.dlg-item').forEach(r => r.classList.toggle('checked', r === row)); onClick(null, i); } else { close(); onClick(null, i); } };
          list.appendChild(row);
        });
        box.appendChild(list);
      }
      if (spec.view) box.appendChild(h('div', { class: 'dlg-view' }, spec.view));
      if (spec.buttons.length) {
        const bar = h('div', { class: 'dlg-buttons' });
        ['neutral', 'negative', 'positive'].forEach(kind => spec.buttons.filter(b => b.kind === kind).forEach(b => {
          bar.appendChild(h('button', { class: kind, onclick: () => { close(); onClick(b, b.which); } }, b.text));
        }));
        box.appendChild(bar);
      }
      scrim.appendChild(box);
      scrim.addEventListener('click', e => { if (e.target === scrim && spec.cancelable !== false) close(); });
      E.overlays.appendChild(scrim);
      if (spec.view) requestAnimationFrame(() => { const i = spec.view.querySelector('input,textarea'); if (i) i.focus(); });
      return { close };
    },

    permissionDialog(perms, cb) {
      const name = perms.map(p => p.replace('android.permission.', '')).join(', ');
      E.dialog({ title: t('emu.permTitle', { app: E.rt.appName(), perm: name }), buttons: [{ kind: 'positive', text: t('emu.permAllow'), which: 1 }, { kind: 'negative', text: t('emu.permDeny'), which: 0 }] }, b => cb(!!(b && b.which === 1)));
    },

    closeTopOverlay() {
      const list = [...E.overlays.querySelectorAll('.emu-scrim')];
      if (list.length) { list[list.length - 1].remove(); return true; }
      return false;
    },

    closeAllOverlays() { E.overlays.querySelectorAll('.emu-scrim, .emu-snackbar').forEach(e => e.remove()); },

    vibrate(ms) {
      try { if (navigator.vibrate) navigator.vibrate(Math.min(5000, ms)); } catch { /* */ }
      E.frame.classList.remove('vibrating');
      void E.frame.offsetWidth;
      E.frame.classList.add('vibrating');
      setTimeout(() => E.frame.classList.remove('vibrating'), Math.min(1500, ms));
      E.log('D', 'Vibrator', `vibrate ${ms} ms`);
    },

    externalIntent(it) {
      const data = it.data ? CC.kotlin.kStr(it.data) : '';
      if (/VIEW/.test(it.action) && /^https?:/.test(data)) { E.pauseUserApp(); CC.systemApps.launch('chrome', data); }
      else if (/IMAGE_CAPTURE|STILL_IMAGE/.test(it.action)) { E.pauseUserApp(); CC.systemApps.launch('camera'); }
      else if (/SETTINGS/.test(it.action)) { E.pauseUserApp(); CC.systemApps.launch('settings'); }
      else if (/DIAL|CALL/.test(it.action)) E.toast(t('emu.dialer', { n: data.replace('tel:', '') }));
      else if (/SEND/.test(it.action)) E.dialog({ title: t('emu.share'), message: CC.kotlin.kStr(it.extras.get('android.intent.extra.TEXT') ?? ''), buttons: [{ kind: 'positive', text: 'OK' }] }, () => {});
      else E.toast(t('emu.noActivity'));
      E.log('I', 'ActivityTaskManager', `START u0 {act=${it.action}${data ? ' dat=' + data : ''}}`);
    },

    location() { return E.state.location; },
    battery() { return E.state.battery; },

    showCrash(appName, info) {
      E.apps.innerHTML = '';
      E.showHome();
      E.dialog({
        title: t('emu.crashTitle', { app: appName }),
        buttons: [{ kind: 'negative', text: t('emu.crashInfo'), which: 0 }, { kind: 'positive', text: t('emu.crashClose'), which: 1 }]
      }, b => { if (b && b.which === 0) CC.bus.emit('ui:showTool', 'logcat'); });
      CC.bus.emit('run:state', 'crashed');
      CC.bus.emit('run:crash', info);
    },

    buildFailed(errors) {
      E.showHome();
      CC.bus.emit('build:failed', errors);
    }
  };
})();
