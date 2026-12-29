// Τοπική αποθήκευση (IndexedDB), κοινή για το app και τον service worker. Τίποτα δεν φεύγει από τη συσκευή.
(function (root) {
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('home-balance', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = async (mode, f) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('kv', mode), q = f(t.objectStore('kv'));
        t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error);
      });
    } finally { db.close(); }
  };
  root.HBStore = { load: () => run('readonly', s => s.get('state')), save: v => run('readwrite', s => s.put(v, 'state')) };
})(self);
