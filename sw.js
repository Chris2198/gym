// Opens without internet: every file of this version is kept on the phone, the fonts after the first visit.
const V = 'df6ac1254f8a', FILES = ["./", "app.css", "app.js", "figures.css", "figures.js", "data/exercises.js", "data/shop.js", "data/food.json", "photos/calf.jpg", "photos/row.jpg", "photos/incline.jpg", "photos/fly.jpg", "photos/pulldown.jpg", "photos/midrow.jpg", "photos/cable.jpg", "store.js", "icon-180.png", "icon-512.png", "manifest.json", "index.html"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V && n !== 'fonts').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
  else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.open('fonts').then(async c => await c.match(e.request) || fetch(e.request).then(r => { c.put(e.request, r.clone()); return r; })));
});
