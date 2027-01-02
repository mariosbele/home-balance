// Άλλαζε το VERSION σε κάθε αλλαγή αρχείου του app, αλλιώς οι χρήστες μένουν στην παλιά έκδοση.
const VERSION = '9';
importScripts('config.js', 'core.js', 'store.js');
const CACHE = 'hb-app-' + VERSION;
const FILES = ['./', 'app.css', 'app.js', 'config.js', 'core.js', 'store.js', 'xlsx.js', 'share.js', 'manifest.webmanifest', 'icon-192.png', '../logo.png',
  '../literata-greek.woff2', '../literata-latin.woff2', '../manrope-greek.woff2', '../manrope-latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hb-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
// Το σήμα από τον server είναι κενό. Το κείμενο γράφεται εδώ, από τα δεδομένα της συσκευής.
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = { title: 'Home Balance', body: 'Ώρα για τη γραμμή του μήνα. Θέλει 2 λεπτά.' }, url = './#new';
  try {
    const s = await HBStore.load(), d = new Date(), k = HB.key(d);
    if (s) { n = HB.note(s, k, HB.kind(HB.upgrade(s).notify.days, d.getDate())); if (s.entries[k]) url = './#month'; }
  } catch {}
  await self.registration.showNotification(n.title, { body: n.body, icon: 'icon-192.png', tag: 'hb-month', lang: 'el', data: { url } });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: 'window' }))[0];
    if (w) { w.postMessage({ go: new URL(url).hash.slice(1) }); return w.focus(); }
    return self.clients.openWindow(url);
  })());
});
