/*
 * core/devices.js – profile urządzeń (rozmiary w dp) używane przez podgląd projektu i emulator.
 */
(function () {
  'use strict';
  const CC = window.CC;
  CC.DEVICES = [
    { id: 'medium', name: 'Medium Phone', w: 411, h: 891, radius: 36, api: 35 },
    { id: 'pixel8', name: 'Pixel 8', w: 412, h: 915, radius: 40, api: 35 },
    { id: 'pixel8pro', name: 'Pixel 8 Pro', w: 448, h: 998, radius: 40, api: 35 },
    { id: 'small', name: 'Small Phone', w: 360, h: 640, radius: 24, api: 35 },
    { id: 'fold', name: 'Pixel Fold (inner)', w: 673, h: 841, radius: 24, api: 35 },
    { id: 'tablet', name: 'Medium Tablet', w: 1280, h: 800, radius: 24, api: 35 }
  ];
  // urządzenia utworzone przez użytkownika (Device Manager → Utwórz urządzenie)
  try { (JSON.parse(localStorage.getItem('cc.customDevices') || '[]') || []).forEach(d => CC.DEVICES.push(Object.assign({ custom: true }, d))); } catch (e) { /* */ }
  CC.deviceById = id => CC.DEVICES.find(d => d.id === id) || CC.DEVICES[0];
  CC.saveCustomDevices = () => { try { localStorage.setItem('cc.customDevices', JSON.stringify(CC.DEVICES.filter(d => d.custom))); } catch (e) { /* */ } };
})();
