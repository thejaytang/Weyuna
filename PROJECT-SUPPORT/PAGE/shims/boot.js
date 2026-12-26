// Runs first in the app's frame. The app is the real one; what it asks of a browser and a network, it asks of the page around it.
const given = JSON.parse(window.name || '{}');
const tell = (message) => window.parent.postMessage(message, '*');
const base = 'http://127.0.0.1:3000';

let at = new URL(given.href || '/', base), n = 0;
const waiting = new Map(), streams = new Map(), themes = new Set();
let dark = !!given.dark;

const storage = (area) => {
  const kept = new Map(Object.entries(given[area] ?? {}));
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem(key, value) { kept.set(key, String(value)); tell({ type: 'keep', area, key, value: String(value) }); },
    removeItem(key) { kept.delete(key); tell({ type: 'keep', area, key }); },
  };
};

function go(to) {
  const next = new URL(to, at);
  if (next.origin !== at.origin) return tell({ type: 'other', href: next.pathname + next.search });
  tell({ type: 'load', href: next.pathname + next.search + next.hash });
}

const location = {
  get href() { return at.href; }, set href(to) { go(to); },
  get hash() { return at.hash; }, get search() { return at.search; }, get pathname() { return at.pathname; },
  get origin() { return at.origin; }, get host() { return at.host; }, get hostname() { return at.hostname; }, get port() { return at.port; }, get protocol() { return at.protocol; },
  reload: () => go(at.href), replace: go, assign: go,
};

// Each phone has a history of its own: the browser keeps one for the whole page, and Back on one would close things on the other.
const entries = [{ state: null, href: at.href }];
let entry = 0;
const history = {
  get state() { return entries[entry].state; }, get length() { return entries.length; },
  pushState(state, _, url) {
    if (url) at = new URL(url, at);
    entries.splice(entry + 1, entries.length, { state: structuredClone(state), href: at.href });
    entry += 1;
    if (state?.layer === 'chat') tell({ type: 'opened' }); // openLayer in the app
  },
  replaceState(state, _, url) {
    if (url) at = new URL(url, at);
    entries[entry] = { state: structuredClone(state), href: at.href };
  },
  go(by) {
    setTimeout(() => {
      if (!by || !entries[entry + by]) return;
      const from = at;
      entry += by;
      at = new URL(entries[entry].href);
      window.dispatchEvent(new PopStateEvent('popstate', { state: entries[entry].state }));
      if (from.hash !== at.hash) window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: from.href, newURL: at.href }));
    });
  },
  back() { this.go(-1); },
};

async function fetch(path, { method = 'GET', headers, body } = {}) {
  const sent = Object.fromEntries(new Headers(headers));
  if (body instanceof Blob) {
    sent['content-type'] ??= body.type;
    body = new Uint8Array(await body.arrayBuffer());
  } else if (body != null) body = new TextEncoder().encode(body);
  const { status, headers: got, bytes } = await new Promise((done) => {
    waiting.set(n += 1, done);
    tell({ type: 'ask', n, method, url: path, headers: sent, body });
  });
  return new Response([204, 304].includes(status) ? null : bytes, { status, headers: got });
}

class EventSource extends EventTarget {
  constructor(url) {
    super();
    this.n = n += 1;
    this.rest = '';
    streams.set(this.n, this);
    tell({ type: 'listen', n, url });
  }
  hear(text) {
    const blocks = (this.rest + text).split('\n\n');
    this.rest = blocks.pop();
    for (const block of blocks) {
      const lines = block.split('\n'), type = lines.find((v) => v.startsWith('event: '))?.slice(7), data = lines.filter((v) => v.startsWith('data: ')).map((v) => v.slice(6)).join('\n');
      if (type) this.dispatchEvent(new MessageEvent(type, { data }));
    }
  }
  close() { streams.delete(this.n); tell({ type: 'hang-up', n: this.n }); }
}

window.addEventListener('message', ({ source, data }) => {
  if (source !== window.parent) return;
  if (data.type === 'answer') { waiting.get(data.n)?.(data); waiting.delete(data.n); }
  if (data.type === 'part') streams.get(data.n)?.hear(data.text);
  if (data.type === 'ended') streams.get(data.n)?.onerror?.(new Event('error'));
  if (data.type === 'left') document.activeElement?.blur?.();
  if (data.type === 'theme') { dark = data.dark; for (const fn of themes) fn({ matches: dark }); }
});

// The page around it says whether it is light or dark; nothing is to be installed from it.
const matchMedia = (query) => (query.includes('display-mode') ? { matches: true } : query.includes('prefers-color-scheme')
  ? { get matches() { return dark === query.includes('dark'); }, addEventListener: (_, fn) => themes.add(fn), removeEventListener: (_, fn) => themes.delete(fn) }
  : window.matchMedia(query));

// A frame like this one gets no microphone, no notifications, no service worker and no share sheet.
const absent = new Set(['serviceWorker', 'mediaDevices', 'share', 'setAppBadge', 'clearAppBadge', 'sendBeacon']);
const navigator = new Proxy(window.navigator, {
  has: (real, key) => !absent.has(key) && key in real,
  get(real, key) {
    if (key === 'sendBeacon') return () => true;
    if (absent.has(key)) return undefined;
    const value = Reflect.get(real, key, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
delete window.Notification;
for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) delete window[name]; // without a microphone it only waits
// A browser's own question is not shown in a frame like this one and counts as a no; here every yes can be undone by starting over.
window.confirm = () => true;

// A picture or a file that someone sent lies in the server, which no address reaches: it is asked for and shown from memory.
const files = new Map(), known = new Map();
const empty = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const remote = '[src^="/"], a[href^="/api/messages/"], a[href^="/assets/"]';
function local(node) {
  const name = node.hasAttribute('src') ? 'src' : 'href', path = node.getAttribute(name);
  if (path.startsWith('/assets/')) return node.setAttribute(name, path.slice(1));
  node.dataset.file = path;
  node.setAttribute(name, known.get(path) ?? (name === 'src' ? empty : '#'));
  if (!files.has(path)) files.set(path, fetch(path).then(async (r) => {
    if (!r.ok) return files.delete(path);
    known.set(path, URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') })));
    for (const v of document.querySelectorAll(`[data-file="${CSS.escape(path)}"]`)) v.setAttribute(v.hasAttribute('src') ? 'src' : 'href', known.get(path));
  }));
}
// Before the markup is on the page, where the browser would already ask for the picture; what gets there another way is caught after.
const markup = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', { get: markup.get, set(text) { markup.set.call(this, text); this.content.querySelectorAll(remote).forEach(local); } });
new MutationObserver(() => document.querySelectorAll(remote).forEach(local)).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'href'] });

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]'), href = link?.getAttribute('href');
  if (!href || event.defaultPrevented || !/^(\/|https?:\/\/(localhost|127\.0\.0\.1))/.test(href)) return;
  event.preventDefault();
  go(href);
});

window.WY = { localStorage: storage('local'), sessionStorage: storage('session'), location, history, fetch, EventSource, matchMedia, navigator, isSecureContext: false };
