// Keeps the app shell (pages, scripts, styles, icons) available offline, so Weyuna opens like an installed app.
// Nothing dynamic is cached: /api, /mcp and /oauth answers carry private messages and must be current.
const CACHE = 'weyuna-shell-v1';
const SHELL = ['/', '/styles.css', '/app.js', '/answers.js', '/chat-view.js', '/i18n.js', '/platform.js', '/theme.js', '/manifest.webmanifest', '/assets/mark.svg'];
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

// The files of one version belong together: app.js of today does not start with chat-view.js of yesterday. The server says which version a file
// is of, and so what is kept is replaced all at once, when a page of a new one comes.
const versionOf = (response) => response?.headers?.get('x-weyuna-app') ?? null;
async function keep(key, response) {
  const cache = await caches.open(CACHE);
  if (!SHELL.includes(key) || versionOf(response) === versionOf(await caches.match('/'))) await cache.put(key, response);
  else if (key === '/') await cache.addAll(SHELL);
}

// Network first, so an online app is always current; the cache answers when the network does not. A computer that is asleep refuses
// nothing: after four seconds without a word the cache answers too, and until there is one, at once. A page that was answered from here
// gets all its files from here; one that was not gets of what is kept only what is of its version, and waits for the rest.
let silent = false;
const pages = new Map(); // by the browser's ID for it: { version, kept }
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Where a browser has no such routes, that last word is sent from here, which nearly always is in time.
  if (/^\/api\/calls\/[^/]+\/end$/.test(url.pathname)) return void event.respondWith(fetch(event.request));
  if (event.request.method !== 'GET' || url.origin !== location.origin || !isShell(url)) return;
  const key = url.pathname === '/index.html' ? '/' : url.pathname, opens = event.request.mode === 'navigate', page = opens ? null : pages.get(event.clientId);
  let fromHere = false;
  const kept = async (otherwise) => {
    const hit = await caches.match(key);
    if (!hit || (page && versionOf(hit) !== page.version)) return otherwise();
    fromHere = true;
    return hit;
  };
  const answer = (promise) => event.respondWith(promise.then((response) => {
    if (opens && event.resultingClientId) pages.set(event.resultingClientId, { version: versionOf(response), kept: fromHere });
    if (pages.size > 50) pages.delete(pages.keys().next().value);
    return response;
  }));
  if (page?.kept) return answer(kept(() => fetch(event.request)));
  const fresh = fetch(event.request).then((response) => {
    if ([502, 503, 504].includes(response.status)) throw response; // a proxy answers for a server that does not
    silent = false;
    if (response.ok) keep(key, response.clone()).catch(() => {}); // what did not come whole leaves the old ones as they are
    return response;
  });
  let word = false;
  fresh.finally(() => { word = true; }).catch(() => {});
  const patience = new Promise((over) => setTimeout(over, silent ? 0 : 4000)).then(() => { silent ||= !word; return kept(() => fresh); });
  answer(Promise.race([fresh, patience]).catch(() => kept(() => Response.error())));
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
