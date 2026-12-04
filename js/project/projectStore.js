/*
 * project/projectStore.js – wiele projektów w IndexedDB (bez limitu 5 MB localStorage).
 * W localStorage zostaje tylko id bieżącego projektu. Gdy IndexedDB jest niedostępne
 * (np. tryb prywatny), działa zapasowy magazyn w localStorage.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const DB = 'cappycoder-android';
  const STORE = 'projects';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
    return dbp;
  }

  function tx(mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      if (!db) { resolve(fn(null)); return; }
      const t = db.transaction(STORE, mode);
      const st = t.objectStore(STORE);
      let result;
      Promise.resolve(fn(st)).then(r => { result = r; });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
    }));
  }

  const req2p = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  /* Zapasowy magazyn (localStorage) */
  const LS = {
    all() { return CC.util.store.get('cc.projects.fallback', {}); },
    put(p) { const a = LS.all(); a[p.id] = p; CC.util.store.set('cc.projects.fallback', a); },
    del(id) { const a = LS.all(); delete a[id]; CC.util.store.set('cc.projects.fallback', a); }
  };

  CC.projectStore = {
    newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },

    async put(project) {
      project.updatedAt = Date.now();
      const copy = JSON.parse(JSON.stringify(project));
      return tx('readwrite', st => (st ? req2p(st.put(copy)) : LS.put(copy)));
    },

    async get(id) {
      return tx('readonly', st => (st ? req2p(st.get(id)) : LS.all()[id]));
    },

    async remove(id) {
      return tx('readwrite', st => (st ? req2p(st.delete(id)) : LS.del(id)));
    },

    /** Lista projektów (bez treści plików), od najnowszego. */
    async list() {
      const all = await tx('readonly', st => (st ? req2p(st.getAll()) : Object.values(LS.all())));
      return (all || []).map(p => ({ id: p.id, name: p.name, pkg: p.pkg, updatedAt: p.updatedAt || 0, files: Object.keys(p.files || {}).length }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    currentId() { return CC.util.store.get('cc.currentProject', null); },
    setCurrentId(id) { CC.util.store.set('cc.currentProject', id); }
  };
})();
