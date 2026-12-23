// Keeps the app shell (pages, scripts, styles, icons) available offline, so Weyuna opens like an installed app.
// Nothing dynamic is cached: /api, /mcp and /oauth answers carry private messages and must be current.
const CACHE = 'weyuna-shell-v1';
const SHELL = ['/', '/styles.css', '/app.js', '/chat-view.js', '/i18n.js', '/platform.js', '/theme.js', '/manifest.webmanifest', '/assets/mark.svg'];
// Never anything under /api/, whatever its path ends in: a photo there must not outlive the right to see it.
const isShell = (url) => !url.pathname.startsWith('/api/') && (url.pathname === '/' || /\.(html|js|css|svg|png|webmanifest)$/.test(url.pathname));

self.addEventListener('install', (event) => {
  // Nothing of the API passes here. What a page sends as it closes, to leave its call, would be lost with the page on the way through.
  event.addRoutes?.({ condition: { urlPattern: '/api/*' }, source: 'network' });
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, so an online app is always current; the cache answers when the network does not. A computer that is asleep refuses
// nothing: after four seconds without a word the cache answers too, and until there is one, at once.
let silent = false;
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Where a browser has no such routes, that last word is sent from here, which nearly always is in time.
  if (/^\/api\/calls\/[^/]+\/end$/.test(url.pathname)) return void event.respondWith(fetch(event.request));
  if (event.request.method !== 'GET' || url.origin !== location.origin || !isShell(url)) return;
  const key = url.pathname === '/index.html' ? '/' : url.pathname;
  const kept = (otherwise) => caches.match(key).then((hit) => hit || otherwise());
  const fresh = fetch(event.request).then((response) => {
    if ([502, 503, 504].includes(response.status)) throw response; // a proxy answers for a server that does not
    silent = false;
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(key, copy));
    }
    return response;
  });
  let word = false;
  fresh.finally(() => { word = true; }).catch(() => {});
  const patience = new Promise((over) => setTimeout(over, silent ? 0 : 4000)).then(() => { silent ||= !word; return kept(() => fresh); });
  event.respondWith(Promise.race([fresh, patience]).catch(() => kept(() => Response.error())));
});

// A notification opens its chat: in an open Weyuna window if there is one, else in a new one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = event.notification.data?.conversationId;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const open = windows[0];
    if (open) return open.focus().then(() => open.postMessage({ openConversation: id }));
    return self.clients.openWindow(`/?open=${encodeURIComponent(id || '')}`);
  }));
});
