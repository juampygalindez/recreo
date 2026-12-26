// Opens the app without a network. Data never passes through here: it lives in IndexedDB.
const VERSION = '__VERSION__', FILES = ["__FILES__"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/v1/') || url.pathname === '/healthz') return;
  // Module scripts carry an Origin header, so a server that varies on it would make every match fail
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(key, { ignoreVary: true })).then(hit => hit ?? fetch(e.request)));
});
