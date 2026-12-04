/*
 * device/device.js – fizyczne urządzenia i budowanie:
 *  • WebUSB: wykrywanie telefonu z Androidem (interfejs ADB) – Chrome/Edge,
 *  • link podglądu: uruchomienie aplikacji na telefonie w przeglądarce z prawdziwymi czujnikami,
 *  • Build: "Make Project" (walidacja jak Gradle/Lint) i "Build APK" (GitHub Actions / Android Studio).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const ADB_FILTER = { classCode: 0xff, subclassCode: 0x42, protocolCode: 0x01 };

  const D = CC.device = {
    usbDevices: [],

    supported() { return !!navigator.usb; },

    async refresh() {
      if (!D.supported()) return;
      try {
        const list = await navigator.usb.getDevices();
        D.usbDevices = list.filter(isAdb);
      } catch { D.usbDevices = []; }
      CC.bus.emit('devices:changed', D.usbDevices);
    },

    async connectUsb() {
      if (!D.supported()) {
        CC.ui.dialog({ title: t('dev.usbTitle'), body: t('dev.usbUnsupported'), buttons: [{ label: 'OK', primary: true }] });
        return;
      }
      try {
        const dev = await navigator.usb.requestDevice({ filters: [ADB_FILTER] });
        if (!D.usbDevices.includes(dev)) D.usbDevices.push(dev);
        CC.bus.emit('devices:changed', D.usbDevices);
        CC.bus.emit('logcat', { level: 'I', tag: 'adb', msg: `USB device attached: ${dev.manufacturerName || ''} ${dev.productName || ''} (serial ${dev.serialNumber || '?'})`, pid: 0, time: new Date() });
        D.deviceDialog(dev);
      } catch (e) {
        if (e && e.name !== 'NotFoundError') CC.ui.dialog({ title: t('dev.usbTitle'), body: String(e.message || e), buttons: [{ label: 'OK', primary: true }] });
      }
    },

    label(dev) { return `${dev.manufacturerName || 'Android'} ${dev.productName || ''}`.trim() + (dev.serialNumber ? ` (${dev.serialNumber})` : ''); },

    /** Informacje i dalsze kroki po podłączeniu telefonu. */
    deviceDialog(dev) {
      const body = h('div', { class: 'dlg-rich' },
        h('p', null, h('b', null, D.label(dev))),
        h('p', null, t('dev.connectedInfo')),
        h('ol', null,
          h('li', null, t('dev.step1')),
          h('li', null, t('dev.step2')),
          h('li', null, t('dev.step3'))),
        h('pre', { class: 'code' }, 'adb install -r app-debug.apk\nadb shell am start -n ' + CC.project.data.pkg + '/.' + CC.project.launcherActivity()));
      CC.ui.dialog({
        title: t('dev.usbTitle'), body, wide: true,
        buttons: [
          { label: t('dev.previewOnPhone'), onClick: () => D.sharePreview() },
          { label: t('build.apk'), onClick: () => D.buildApk() },
          { label: 'OK', primary: true }
        ]
      });
    },

    /** Link podglądu: projekt zakodowany w adresie URL (#run=...). */
    async sharePreview() {
      const code = await CC.exporter.encodeForUrl();
      const base = location.href.split('#')[0].split('?')[0];
      const url = `${base}#run=${code}`;
      const local = location.protocol === 'file:' || /^(localhost|127\.)/.test(location.hostname);
      const input = h('textarea', { class: 'link-box', readonly: true, rows: 3 }, url);
      const qr = url.length <= 2900 && CC.qr ? CC.qr.svg(url, 240) : null;
      const body = h('div', { class: 'dlg-rich' },
        h('p', null, t('dev.linkInfo')),
        qr ? h('div', { class: 'qr-box' }, h('div', { html: qr }), h('p', { class: 'hint' }, t('dev.qrHint'))) : h('p', { class: 'hint' }, t('dev.qrTooLong', { n: url.length })),
        input,
        url.length > 8000 ? h('p', { class: 'warn' }, t('dev.linkLong')) : null,
        local ? h('p', { class: 'warn' }, t('dev.linkLocal')) : null,
        h('p', { class: 'hint' }, t('dev.linkHint')));
      const buttons = [
        { label: t('dev.copy'), onClick: () => { input.select(); navigator.clipboard && navigator.clipboard.writeText(url); CC.bus.emit('status', t('status.copied')); return false; } },
        { label: t('dev.open'), onClick: () => window.open(url, '_blank') },
        { label: 'OK', primary: true }
      ];
      if (navigator.share) buttons.unshift({ label: t('dev.share'), onClick: () => navigator.share({ title: CC.project.data.name, url }).catch(() => {}) });
      CC.ui.dialog({ title: t('dev.previewOnPhone'), body, buttons, wide: true });
    },

    /* ---------- Budowanie ---------- */

    /** "Make Project" – walidacja (symulacja zadań Gradle). */
    make() {
      CC.bus.emit('ui:showTool', 'build');
      const out = [];
      const start = performance.now();
      const p = CC.project.data;
      const line = (s, cls) => out.push({ s, cls });
      line(`> Configure project :app`);
      line(`AGP ${CC.versions.agp} · Kotlin ${CC.versions.kotlin} · compileSdk ${CC.versions.compileSdk}`, 'dim');
      ['preBuild', 'preDebugBuild', 'generateDebugResValues', 'mergeDebugResources', 'processDebugManifest', 'processDebugResources', 'dataBindingGenBaseClassesDebug', 'compileDebugKotlin'].forEach(task => line(`> Task :app:${task}`));
      const problems = CC.lint.run();
      const errors = problems.filter(x => x.severity === 'error');
      const warnings = problems.filter(x => x.severity === 'warning');
      problems.forEach(pr => line(`${pr.severity === 'error' ? 'e' : 'w'}: file:///${p.name}/${pr.path}:${pr.line} ${pr.message}`, pr.severity));
      const ms = Math.round(performance.now() - start) + 400;
      if (errors.length) {
        line('> Task :app:compileDebugKotlin FAILED', 'error');
        line(`BUILD FAILED in ${(ms / 1000).toFixed(1)}s`, 'error');
      } else {
        ['compileDebugJavaWithJavac', 'dexBuilderDebug', 'mergeDebugJavaResource', 'packageDebug', 'assembleDebug'].forEach(task => line(`> Task :app:${task}`));
        line(`BUILD SUCCESSFUL in ${(ms / 1000).toFixed(1)}s`, 'ok');
        line(t('build.simNote'), 'dim');
      }
      CC.bus.emit('build:output', { lines: out, ok: !errors.length, errors: errors.length, warnings: warnings.length });
      return !errors.length;
    },

    /** "Build APK" – wyjaśnienie i eksport z workflow GitHub Actions. */
    buildApk() {
      const ok = D.make();
      const repo = CC.project.data.name.replace(/[^A-Za-z0-9_-]+/g, '-');
      const body = h('div', { class: 'dlg-rich' },
        ok ? null : h('p', { class: 'warn' }, t('build.fixErrors')),
        h('p', null, t('build.apkInfo')),
        h('h4', null, t('build.optGithub')),
        h('ol', null, h('li', null, t('build.gh1')), h('li', null, t('build.gh2')), h('li', null, t('build.gh3')), h('li', null, t('build.gh4'))),
        h('pre', { class: 'code' }, `cd ${repo}\ngit init && git add . && git commit -m "Initial commit"\ngit branch -M main\ngit remote add origin https://github.com/<user>/${repo}.git\ngit push -u origin main`),
        h('h4', null, t('build.optStudio')),
        h('ol', null, h('li', null, t('build.as1')), h('li', null, t('build.as2')), h('li', null, t('build.as3'))));
      CC.ui.dialog({
        title: t('build.apkTitle'), body, wide: true,
        buttons: [
          { label: t('build.exportZip'), primary: true, onClick: () => CC.exporter.exportDialog(), keepOpen: true },
          { label: t('dialog.close') }
        ]
      });
    }
  };

  function isAdb(dev) {
    try {
      return dev.configurations.some(c => c.interfaces.some(i => i.alternates.some(a => a.interfaceClass === 0xff && a.interfaceSubclass === 0x42 && a.interfaceProtocol === 0x01)));
    } catch { return true; }
  }

  if (navigator.usb) {
    navigator.usb.addEventListener('connect', () => D.refresh());
    navigator.usb.addEventListener('disconnect', e => {
      D.usbDevices = D.usbDevices.filter(d => d !== e.device);
      CC.bus.emit('devices:changed', D.usbDevices);
      CC.bus.emit('logcat', { level: 'W', tag: 'adb', msg: 'USB device detached', pid: 0, time: new Date() });
    });
  }
})();
