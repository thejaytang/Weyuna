import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { connect, createServer as createLock } from 'node:net';
import { networkInterfaces } from 'node:os';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { Readable, pipeline } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { constants as zlib, createBrotliCompress, gzipSync } from 'node:zlib';
import { Store, HttpError, JUST_IN, nobody } from './src/store.js';
import { meetFriends, seed, speakChinese } from './src/demo.js';
import { INLINE, MAX_FILE, MAX_PHOTO } from './src/files.js';
import { agentConversation, agentSend, authenticate, concludeNegotiation, digest, gave, history, joinsFor, manageAgent, moveInbox, outcomesOf, participants, readNegotiation, secret, sync } from './src/agents.js';
import { connectionLine, consentInfo, decide, handleMcp, lastUse, register, resourceMetadata, serverMetadata, standIn, through, token, waysIn } from './src/mcp.js';
import { setLanguage, t } from './public/i18n.js';
import { qrCode } from './public/qr.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicDirectory = join(root, 'public');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

// This computer's addresses in the networks it is in, and the one a phone at home opens: a VPN and a container have some too.
const EVERYWHERE = '0.0.0.0', LOOPBACK = /^(localhost|127\..*|\[::1\])$/, TAILNET = /^[a-z\d-]+\.[a-z\d-]+\.ts\.net(?::\d{1,5})?$/i;
const addresses = () => Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
const homeAddress = () => [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /./].map((home) => addresses().find((a) => home.test(a))).find(Boolean);

// A code for a phone's camera, two rows of it to a line of text. Black on white with a white edge, whatever colours the terminal has.
export function inTerminal(text) {
  const code = qrCode(text), dark = (x, y) => code[y]?.[x] ?? false;
  return !code ? '' : Array.from({ length: Math.ceil(code.length / 2) + 2 }, (_, line) => `\x1b[38;5;16;48;5;231m${Array.from({ length: code.length + 4 }, (_, i) =>
    ' ▀▄█'[dark(i - 2, 2 * line - 2) + 2 * dark(i - 2, 2 * line - 1)]).join('')}\x1b[0m`).join('\n');
}

// A page loads scripts, images, media and frames from this server only and connects only to it, whatever ends up in its
// HTML: text an agent or anyone else wrote can make the browser ask no other server for anything. Photos and voice notes
// being sent are blob: URLs and styles are set on elements, so those stay allowed; neither reaches another server. And no
// request a page makes to another site says which page it came from.
const PAGE_POLICY = "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
const POLICY_MARK = digest(PAGE_POLICY).slice(0, 8);

// Everything a person can see is one answer, and text shrinks to an eighth: on a phone's connection, a second instead of ten.
const takes = (request, coding) => new RegExp(`\\b${coding}\\b(?!\\s*;\\s*q=0(\\.0*)?\\s*(,|$))`).test(request.headers['accept-encoding'] || '');
function sendJson(response, status, data) {
  const text = JSON.stringify(data), zip = text?.length > 1400 && takes(response.req, 'gzip');
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(zip ? { 'content-encoding': 'gzip' } : {}),
  });
  response.end(zip ? gzipSync(text) : text);
}

// Stops keeping a body once it passes the limit, or before reading at all when its declared length does; Node discards
// the rest after the answer.
function readBytes(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const tooLarge = () => new HttpError(413, 'Request body is too large');
    if (Number(request.headers['content-length']) > maxBytes) return reject(tooLarge());
    const chunks = [];
    let length = 0;
    const onData = (chunk) => {
      length += chunk.length;
      if (length <= maxBytes) return void chunks.push(chunk);
      request.off('data', onData);
      chunks.length = 0;
      reject(tooLarge());
    };
    request.on('data', onData);
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

// A file as it is. The rest of one too large to keep is not read either: the connection closes after the answer.
async function readFileBytes(request, response, maxBytes) {
  try {
    return await readBytes(request, maxBytes);
  } catch (error) {
    response.setHeader('connection', 'close');
    throw error;
  }
}

async function readBody(request, maxBytes) {
  return (await readBytes(request, maxBytes)).toString('utf8');
}

async function readJson(request, maxBytes) {
  const text = await readBody(request, maxBytes);
  if (!text) return {};
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON');
  }
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new HttpError(400, 'Expected a JSON object');
  return value;
}

// An attachment, for someone the store let read it. Its type is the server's own; only images, audio and video are shown in
// the page, the rest only downloads, and nothing in a file can run as a page even when opened directly.
async function serveFile(request, response, { attachment, size, read }) {
  const inline = INLINE.has(attachment.type), etag = `"${attachment.id}"`;
  // A name that came in JSON can hold half a surrogate pair, which cannot be encoded; it is served with a replacement character.
  const name = encodeURIComponent(String(attachment.name).toWellFormed()).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const headers = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox",
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
    // Asked again on every use, so access is checked again; a max-age would outlive it.
    'cache-control': 'private, no-cache', etag, 'accept-ranges': 'bytes' };
  if ((request.headers['if-none-match'] || '').split(',').some((v) => v.trim() === etag)) {
    response.writeHead(304, headers);
    return response.end();
  }
  headers['content-type'] = inline ? attachment.type : 'application/octet-stream';
  // One range is enough for media players (Safari asks for one before it plays); several are answered whole.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || ''), part = !!range && !!(range[1] || range[2]);
  const start = !part ? 0 : range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = part && range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (part && start > end) {
    response.writeHead(416, { ...headers, 'content-range': `bytes */${size}` });
    return response.end();
  }
  // The file is opened only now that there are bytes to send, and before the status goes out: a file deleted since the
  // access check is still the plain 404.
  const bytes = size ? await read(start, end) : Readable.from([]);
  if (!bytes) throw new HttpError(404, 'File not found');
  response.writeHead(part ? 206 : 200, { ...headers, ...(part && { 'content-range': `bytes ${start}-${end}/${size}` }), 'content-length': end - start + 1 });
  // Sent as it is read, so a reader who stalls holds a descriptor and one piece, not the file. However the sending ends
  // (the reader hangs up, the file is removed, a read fails), the file is closed, and an answer cut short closes its
  // connection, so nobody takes part of a file for the whole of it.
  pipeline(bytes, response, (error) => {
    if (error && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('Could not finish sending a file:', error);
  });
}

const decoded = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
};

const zipped = new Map(); // the app's own files, each compressed once per version of it
// Which version of the app its files belong to, by all of them together: a browser that keeps some must not mix two (public/sw.js).
const appVersion = (async () => {
  const files = (await readdir(publicDirectory)).filter((name) => /\.(html|js|css)$/.test(name)).sort();
  return digest((await Promise.all(files.map((name) => readFile(join(publicDirectory, name), 'utf8')))).join('\n')).slice(0, 8);
})().catch(() => '');

async function serveStatic(response, pathname) {
  let requestedPath;
  try {
    requestedPath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  } catch {
    throw new HttpError(400, 'Invalid URL encoding');
  }
  const filePath = resolve(publicDirectory, requestedPath);
  const relativePath = relative(resolve(publicDirectory), filePath);
  if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw new HttpError(403, 'Invalid path');
  }
  let fileStat;
  try {
    fileStat = await stat(filePath);
  } catch (error) {
    // No such file, or an address no file can have.
    if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG', 'ERR_INVALID_ARG_VALUE'].includes(error.code)) throw new HttpError(404, 'Not found');
    throw error;
  }
  if (!fileStat.isFile()) throw new HttpError(404, 'Not found');
  const type = contentTypes[extname(filePath).toLowerCase()] || 'application/octet-stream';
  // Asked for at every start, and sent again only when it has changed: the page also when the policy it is sent with has.
  const etag = `W/"${fileStat.mtimeMs}-${fileStat.size}-${POLICY_MARK}"`, cache = { etag, 'x-weyuna-app': await appVersion, vary: 'accept-encoding', 'cache-control': ['.html', '.js', '.css'].includes(extname(filePath)) ? 'no-cache' : 'public, max-age=3600' };
  if (response.req.headers['if-none-match'] === etag) return void response.writeHead(304, cache).end();
  const zip = /^text|json|svg/.test(type) && takes(response.req, 'gzip');
  if (zip && zipped.get(filePath)?.etag !== etag) zipped.set(filePath, { etag, body: gzipSync(await readFile(filePath)) });
  const body = zip ? zipped.get(filePath).body : await readFile(filePath);
  response.writeHead(200, {
    'content-type': type,
    'content-length': body.length,
    ...cache,
    ...(zip ? { 'content-encoding': 'gzip' } : {}),
    'x-content-type-options': 'nosniff',
    // Pages may be framed only by Weyuna itself (the devices page), never by other sites.
    ...(extname(filePath) === '.html' ? { 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': PAGE_POLICY, 'referrer-policy': 'same-origin' } : {}),
  });
  response.end(body);
}

// What one event works out once: each person's snapshot, however many devices they have open (it depends only on who it is
// for), and the rows it sends everyone.
const perEvent = new WeakMap();

// One person's snapshot as the stream sends it. It is labelled as a new message when the event holds one this person can
// read, so the app sounds and notifies; when the timer made several at once, the newest of them. Anything else is a refresh.
function stateEvent(store, uid, event) {
  const state = { ...store.snapshot(uid), sync: { n: store.eventCount(uid) } };
  // The line a chat keeps when an agent starts or stops reading it, or somebody leaves, is only a refresh: people see it there, and nothing rings.
  const created = (event?.type === 'batch' ? event.payload.changes : [event]).filter((v) => ['message.created', 'message.forwarded'].includes(v?.type) && !['reads', 'left', 'gone'].includes(v.payload?.system?.kind))
    .map((v) => v.payload?.id);
  const m = created.length ? state.messages.findLast((v) => created.includes(v.id)) : null;
  return `event: state\ndata: ${JSON.stringify({ type: m ? 'message.created' : 'refresh', state,
    payload: m ? { id: m.id, conversationId: m.conversationId, senderId: m.senderId } : null })}\n\n`;
}

const MAX_WAITING = 32 * 1024 * 1024;

// `after` is the count the device loaded with (`sync.n` of /api/bootstrap). An app from before events were narrowed sends
// none, and cannot apply one person's row: it gets a snapshot wherever a row would do, so also when it connects, as before.
function createEventStream(request, response, store, after) {
  const uid = store.viewer;
  store.connections.set(uid, (store.connections.get(uid) || 0) + 1);
  clearTimeout(store.leaving.get(uid));
  // One snapshot differs from the last by a line or two. Compressed as one stream that remembers 1 MB (4 MB in a big store), each
  // after the first costs about a hundred bytes. shortcut: 3 MB of memory for each open page (9 MB), for a person's first 20 at once,
  // and no gain once a snapshot is larger than what is remembered; send changes instead of snapshots
  // (PROJECT-SUPPORT/DELTA_PLAN.md) when either is felt. Not for Safari's engine: over https it asks for Brotli and then keeps
  // what it got until more comes, so a message shows late and a call does not ring.
  const zip = takes(request, 'br') && !/AppleWebKit(?!.*Chrom)/.test(request.headers['user-agent'] || '') && store.connections.get(uid) <= 20
    ? createBrotliCompress({ params: { [zlib.BROTLI_PARAM_QUALITY]: 4, [zlib.BROTLI_PARAM_LGWIN]: store.state.messages.length < 3000 ? 20 : 22, [zlib.BROTLI_PARAM_MODE]: zlib.BROTLI_MODE_TEXT } }) : null;
  response.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    ...(zip ? { 'content-encoding': 'br' } : {}),
  });
  // Nothing more is written once the sign-in has ended, which a stream that reads slowly outlives. One that has stopped reading
  // is cut off before what waits for it fills the memory: a page that comes back connects again and gets everything.
  const write = (part) => {
    if (response.writableEnded) return;
    response.write(part);
    if (response.writableLength > MAX_WAITING) response.destroy();
  };
  const send = (text) => {
    if (!zip) return write(text);
    zip.write(text);
    zip.flush();
  };
  zip?.on('data', write);
  send(`event: ready\ndata: ${JSON.stringify({ connectedAt: new Date().toISOString() })}\n\n`);
  const unsubscribe = store.subscribe((event) => {
    // Targeted, unstored events (typing, call signalling) go only to the named people.
    if (Array.isArray(event.payload?.to)) {
      if (event.payload.to.includes(uid)) send(`event: ${event.type}\ndata: ${JSON.stringify({ ...event.payload, to: undefined })}\n\n`);
      return;
    }
    const states = perEvent.get(event) ?? perEvent.set(event, new Map()).get(event);
    // Only the people an event concerns get their snapshot; nobody else learns that anything happened.
    if (!event.people || event.people.has(uid)) {
      if (!states.has(uid)) states.set(uid, stateEvent(store, uid, event));
      send(states.get(uid));
    } else {
      for (const id of event.rows) {
        const user = store.holds(uid, id) && store.state.users.find((u) => u.id === id); // none after a reset of the demo
        if (user) send(`event: user\ndata: ${JSON.stringify(store.humanUser(user, uid))}\n\n`);
      }
    }
  });
  // A page that has just loaded holds everything already. A snapshot goes to this device alone when something reached the
  // person since it loaded, which is always so for a stream that reconnects: its own first arrival counts.
  if (Number(after) !== store.eventCount(uid)) send(stateEvent(store, uid));
  store.arrived(uid);
  const heartbeat = setInterval(() => send('event: beat\ndata: 1\n\n'), 20_000); // so that the page knows this computer has not gone to sleep
  heartbeat.unref();
  request.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
    zip?.destroy();
    store.connections.set(uid, store.connections.get(uid) - 1);
    if (!store.connections.get(uid)) store.leaveSoon(uid, response.writableEnded ? 0 : store.graceMs); // ended here: the sign-in is over
  });
}

// Routes as rows: [method, path, status, the most bytes of JSON its body may have, what it does]. `:name` stands for one part of
// a path. `work` is given the request, those parts decoded, and the body, which is only read where there is a limit; what it
// returns is the answer, { ok: true } when that is nothing. A row without a status answers by itself.
const routes = (rows) => rows.map(([method, path, ...row]) => [method, new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), ...row]);

async function answer(rows, path, given, afterBody) {
  const { request, response } = given;
  for (const [method, pattern, status, limit, work] of rows) {
    const found = method === request.method && pattern.exec(path);
    if (!found) continue;
    const parts = Object.fromEntries(Object.entries(found.groups ?? {}).map(([name, value]) => [name, decodeURIComponent(value)]));
    const body = limit ? await readJson(request, limit) : null;
    if (limit) afterBody?.();
    const does = () => work({ ...given, ...parts, body }), result = await (method === 'POST' && given.once ? given.once(request.headers['x-weyuna-once'], does) : does());
    if (given.a && status) gave(given.store, given.a, result); // a row that answers by itself says so itself
    if (status === 204) response.writeHead(204, { 'cache-control': 'no-store' }).end();
    else if (status) sendJson(response, typeof status === 'function' ? status(result) : status, result ?? { ok: true });
    return true;
  }
  return false;
}

const AGENT_ROUTES = routes([
  ['GET', '/sync', null, 0, async ({ store, a, request, response, url }) => {
    const controller = new AbortController();
    response.once('close', () => controller.abort());
    const batch = await sync(store, request.headers.authorization, url.searchParams, controller.signal);
    if (response.destroyed) return;
    sendJson(response, 200, batch);
    // A program on duty only watches for what should start the agent, which then reads for itself.
    if (!url.searchParams.has('duty')) gave(store, a, batch);
  }],
  ['POST', '/inbox', 200, 256, ({ store, a, body }) => moveInbox(store, a, body)],
  ['GET', '/conversations/:id/messages', 200, 0, ({ store, a, id, url }) => history(store, a, agentConversation(store, a, id), url.searchParams)],
  ['POST', '/conversations/:id/messages', (sent) => (sent.replay ? 200 : 201), 32_000, ({ store, a, id, body }) =>
    agentSend(store, a, body.negotiationId != null ? store.state.conversations.find((c) => c.id === id) : agentConversation(store, a, id), body)],
  ['GET', '/conversations/:id/participants', 200, 0, ({ store, a, id, url }) => participants(store, agentConversation(store, a, id), url.searchParams)],
  ['GET', '/conversations/:id/negotiations/:nid', 200, 0, ({ store, a, id, nid }) => readNegotiation(store, a, id, nid)],
  // 202: its owner has it first. The talk stays open, or nobody else has the outcome, until they send it.
  ['POST', '/conversations/:id/negotiations/:nid/conclude', (made) => (made.held ? 202 : 200), 4096, ({ store, a, id, nid, body }) => concludeNegotiation(store, a, id, nid, body)],
  ['GET', '/conversations/:id/outcomes', 200, 0, ({ store, a, id }) => outcomesOf(store, a, agentConversation(store, a, id))],
  ['POST', '/conversations/:id/outcomes', 202, 4096, ({ store, a, id, body }) => store.proposeOutcome(agentConversation(store, a, id).id, body, a)],
]);

async function handleAgent(request, response, url, store) {
  const auth = request.headers.authorization, a = authenticate(store, auth);
  // Asked again once the body is here: its token may have ended meanwhile.
  if (!await answer(AGENT_ROUTES, url.pathname.slice('/api/agent/v1'.length), { store, request, response, url, a }, () => authenticate(store, auth))) throw new HttpError(404, 'Unknown agent endpoint');
}

const sendPage = (response, status, policy, page) => response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
  'x-frame-options': 'DENY', 'content-security-policy': `${policy}; frame-ancestors 'none'`, 'referrer-policy': 'no-referrer' }).end(page);

// What a browser sees that comes with an address made for one tap (waysIn in src/mcp.js): whose Weyuna this is, and after a second
// it goes on by itself, without a tap or a script; or why it goes no further. The page needs nothing but this answer.
const WAY_STYLE = `body{display:grid;place-content:center;box-sizing:border-box;min-height:100vh;margin:0;padding:24px;color:#181a19;background:#efefef;font:17px/1.5 system-ui,sans-serif;text-align:center}
h1{margin:0;font-size:20px;font-weight:500;overflow-wrap:anywhere}a{display:inline-block;padding:12px 24px;color:#0a7b52}
@media (prefers-color-scheme:dark){body{color:#e6e8e7;background:#111312}a{color:#55cc99}}`;
const WAY_POLICY = `default-src 'none'; style-src 'sha256-${createHash('sha256').update(WAY_STYLE).digest('base64')}'`;
function sendWay(request, response, { agent, owner, to }, error) {
  const language = /^zh/i.test(request.headers['accept-language'] ?? '') ? 'zh-CN' : 'en', safe = (v) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  setLanguage(language); // nothing waits between here and the last t() below, so no other request changes it on the way
  const line = safe(error ? t(error.message, error) : `${agent} → ${t("{name}'s Weyuna", { name: owner })}`);
  sendPage(response, error?.status ?? 200, WAY_POLICY, `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${to ? `<meta http-equiv="refresh" content="1;url=${safe(to)}">` : ''}<title>${line}</title><style>${WAY_STYLE}</style></head>
<body><h1>${line}</h1>${to ? `<p><a href="${safe(to)}">${t('Continue')}</a></p>` : ''}</body></html>`);
}

// The remote MCP endpoint for assistants and the OAuth 2.1 authorization server in front of it (see src/mcp.js). `home` is where people
// open Weyuna: another address than `origin` for what came in at the one for agents alone.
async function handleRemote(request, response, url, store, { origin, home, hostAllowed, log }) {
  const path = url.pathname, method = request.method;
  if (path === '/oauth/authorize' && method === 'GET') {
    try {
      const way = through(store, url.search.slice(1), origin, log);
      if (way) return sendWay(request, response, way);
      if (home !== origin) throw new HttpError(403, 'Only Dots, Duet and Muse can connect here. Tap one of them in Weyuna.'); // nobody is signed in there to be asked
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      return sendWay(request, response, {}, error);
    }
    return sendPage(response, 200, "default-src 'self'", await readFile(join(publicDirectory, 'authorize.html')));
  }
  // Assistants and browser-based test clients call these from other origins; none of them carries cookies.
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-expose-headers', 'www-authenticate, retry-after');
  if (method === 'OPTIONS') {
    response.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '600',
      'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-method, mcp-name' });
    return response.end();
  }
  // The endpoint is /mcp for everybody, and /mcp/<characters> for whoever was given an address made for one tap: its metadata names it the same way.
  const [, described, endpoint] = /^(\/\.well-known\/oauth-protected-resource)?(\/mcp(?:\/[\w-]{22})?)?$/.exec(path) ?? [];
  if (described && method === 'GET') return sendJson(response, 200, resourceMetadata(origin, endpoint));
  if (path === '/.well-known/oauth-authorization-server' && method === 'GET') return sendJson(response, 200, serverMetadata(origin));
  if (path === '/oauth/register' && method === 'POST') return sendJson(response, 201, await register(store, await readJson(request, 8192)));
  if (path === '/oauth/token' && method === 'POST') {
    return sendJson(response, 200, await token(store, await readBody(request, 8192), request.headers.authorization, origin));
  }
  if (described || !endpoint) throw new HttpError(404, 'Not found');
  // DNS rebinding: a page on another site must not reach a local server through the browser.
  if (!hostAllowed(request.headers.host) || (request.headers.origin && !hostAllowed(request.headers.origin))) throw new HttpError(403, 'Host or Origin not allowed');
  if (method !== 'POST') {
    response.writeHead(405, { allow: 'POST' });
    return response.end();
  }
  let a;
  try {
    a = authenticate(store, request.headers.authorization);
  } catch (error) {
    response.setHeader('www-authenticate', `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource${endpoint}", scope="agent"${request.headers.authorization ? ', error="invalid_token"' : ''}`);
    throw error;
  }
  let message;
  try {
    message = JSON.parse(await readBody(request, 64_000));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    return sendJson(response, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
  authenticate(store, request.headers.authorization);
  // What the protocol itself refuses is thrown with its status and its JSON-RPC error; the versions and headers are checked there.
  let answer = 'ok';
  try {
    const reply = await handleMcp(store, a, message, home, request.headers);
    if (!reply) {
      response.writeHead(202);
      return response.end();
    }
    return sendJson(response, 200, reply);
  } catch (error) {
    answer = `${error.status ?? 500}${error.body?.error ? ` ${error.body.error.code}` : ''}`;
    throw error;
  } finally {
    const line = log && connectionLine(store, a, request.headers, message, answer);
    if (line) log(line);
  }
}

const MAX_BODY = 5_000_000; // a message sent the older way carries its files inside it
const said = async (store, message) => ({ message: store.humanMessage(await message) });

// What a signed-in person asks for.
const PERSON_ROUTES = routes([
  ['GET', '/api/bootstrap', 200, 0, ({ store, session }) => ({ ...store.snapshot(), device: session.device, sync: { n: store.eventCount(store.viewer) } })],
  ['POST', '/api/key', 200, 0, ({ store, session }) => store.newKey(session.uid, session.device)],
  // Carries nothing: a device that lost its stream asks here whether it is still signed in (401 when it is not).
  ['GET', '/api/session', 204, 0, () => {}],
  ['GET', '/api/events', null, 0, ({ store, request, response, session, url }) => {
    session.streams.add(response);
    response.once('close', () => session.streams.delete(response));
    createEventStream(request, response, store, url.searchParams.get('after'));
  }],
  ['GET', '/api/search', 200, 0, ({ store, url }) => store.search(url.searchParams.get('q'))],
  ['PATCH', '/api/profile', 200, MAX_BODY, async ({ store, body }) => ({ user: await store.updateProfile(body) })],
  ['PUT', '/api/profile/photo', 200, 0, async ({ store, request, response }) => { await store.setPhoto(await readFileBytes(request, response, MAX_PHOTO)); }],
  ['DELETE', '/api/profile/photo', 200, 0, ({ store }) => store.setPhoto(null)],
  ['GET', '/api/people/:uid/photo/:file', null, 0, async ({ store, uid, file, request, response }) => serveFile(request, response, await store.photoFor(uid, file))],
  ['PATCH', '/api/settings', 200, MAX_BODY, async ({ store, body }) => ({ settings: await store.updateSettings(body) })],

  ['POST', '/api/conversations', 201, MAX_BODY, async ({ store, body }) => ({ conversation: await store.createConversation(body) })],
  ['PATCH', '/api/conversations/:id', 200, MAX_BODY, async ({ store, id, body }) => ({ conversation: await store.updateConversation(id, body) })],
  ['POST', '/api/conversations/:id/typing', 202, 0, ({ store, id }) => store.typing(id)],
  ['POST', '/api/conversations/:id/leave', 200, 0, ({ store, id }) => store.leaveConversation(id)],
  ['DELETE', '/api/conversations/:id/members/:uid', 200, 0, ({ store, id, uid }) => store.takeOut(id, uid)],
  ['POST', '/api/invites', 201, 256, async ({ store, body, linkTo }) => {
    const made = await store.createInvite(body.conversationId, body.instead);
    return { ...made, ...linkTo(`invite=${made.token}`) };
  }],

  ['POST', '/api/conversations/:id/messages', 201, MAX_BODY, ({ store, id, body }) => said(store, store.sendMessage(id, body))],
  ['PATCH', '/api/messages/:id', 200, MAX_BODY, ({ store, id, body }) => said(store, store.editMessage(id, body.text, body.mentions))],
  ['DELETE', '/api/messages/:id', 200, 0, ({ store, id }) => store.deleteMessage(id)],
  ['POST', '/api/messages/:id/forward', 201, MAX_BODY, ({ store, id, body }) => said(store, store.forwardMessage(id, body.conversationId))],
  ['POST', '/api/messages/:id/reactions', 200, MAX_BODY, ({ store, id, body }) => said(store, store.toggleReaction(id, body.emoji, body.on))],
  // The raw bytes of one file, before the message that sends it: its type in content-type, its name in x-file-name.
  ['POST', '/api/conversations/:id/files', 201, 0, async ({ store, id, request, response }) => {
    // Counted among the person's ten from here on, so the 11th is refused before any of its body is read.
    const arrived = store.startUpload(id);
    let bytes;
    try {
      bytes = await readFileBytes(request, response, MAX_FILE);
    } finally {
      arrived();
    }
    return store.upload(id, { bytes, type: request.headers['content-type'], name: decoded(request.headers['x-file-name'] || '') });
  }],
  // A file taken out of the box before it was sent. The answer is the same whether or not there was one to drop.
  ['DELETE', '/api/conversations/:id/files/:file', 204, 0, ({ store, id, file }) => store.dropUpload(id, file)],
  ['GET', '/api/messages/:id/files/:file', null, 0, async ({ store, id, file, request, response }) => serveFile(request, response, await store.fileFor(id, file))],

  ['GET', '/api/agents', 200, 0, ({ store }) => ({ agents: lastUse(store.state, store.viewer) })],
  ['POST', '/api/agents', 200, 4096, ({ store, body }) => manageAgent(store, store.viewer, body)],
  ['PATCH', '/api/conversations/:id/agents', 200, 16_384, async ({ store, id, body }) => { await store.setAccess(id, body); }],
  ['PATCH', '/api/conversations/:id/request', 200, 1024, async ({ store, id, body }) => { await store.answerRequest(id, body); }],
  ['POST', '/api/blocks', 200, 1024, ({ store, body }) => store.keepAway(body.uid)],
  ['DELETE', '/api/blocks/:uid', 200, 0, ({ store, uid }) => store.unblock(uid)],
  ['POST', '/api/connect', 201, 0, ({ store, origin, agentOrigin, demo }) => (demo ? { agents: [], seconds: 900, standIn: true } : waysIn(store, store.viewer, agentOrigin ?? origin, !!agentOrigin))],
  ['GET', '/api/oauth/request', 200, 0, ({ store, url, origin }) => consentInfo(store, store.viewer, url.search.slice(1), origin)],
  ['POST', '/api/oauth/decision', 200, 8192, ({ store, body, origin }) => decide(store, store.viewer, body, origin)],

  ['POST', '/api/conversations/:id/negotiations', 201, 1024, async ({ store, id, body }) => {
    // A talk between agents; or, when the person who asked has none, the caller's request to their own agent to settle it with them.
    const started = await store.startNegotiation(id, body);
    return started.assist ? said(store, started) : { negotiation: joinsFor(started, store.viewer) };
  }],
  ['PATCH', '/api/conversations/:id/negotiations/:nid', 200, 1024, async ({ store, id, nid, body }) => ({ negotiation: joinsFor(await store.updateNegotiation(id, nid, body), store.viewer) })],
  ['DELETE', '/api/messages/:id/handoff', 200, 0, ({ store, id }) => store.takeBack(id)],
  ['POST', '/api/messages/:id/held', 200, 256, ({ store, id, body }) => store.releaseHeld(id, body.action)],
  ['POST', '/api/messages/:id/self', 200, 0, ({ store, id }) => store.doMyself(id)],
  ['POST', '/api/conversations/:id/goals', 201, 4096, ({ store, id, body }) => said(store, store.giveGoal(id, body))],
  ['POST', '/api/conversations/:id/assist', 201, 4096, ({ store, id, body }) => said(store, store.assist(id, body))],
  ['POST', '/api/conversations/:id/outcomes', 201, 4096, async ({ store, id, body }) => ({ outcome: await store.proposeOutcome(id, body) })],
  ['PATCH', '/api/conversations/:id/outcomes/:oid', 200, 4096, async ({ store, id, oid, body }) => ({ outcome: await store.respondOutcome(id, oid, body) })],

  ['POST', '/api/calls', 201, MAX_BODY, async ({ store, body, page }) => ({ call: await store.startCall(body.conversationId, body.type, page) })],
  ['POST', '/api/calls/:id/join', 200, 0, async ({ store, id, page }) => ({ call: await store.joinCall(id, page) })],
  ['POST', '/api/calls/:id/decline', 200, 0, async ({ store, id }) => ({ call: await store.declineCall(id) })],
  ['POST', '/api/calls/:id/end', 200, 0, async ({ store, id, page }) => ({ call: await store.endCall(id, page) })],
  ['POST', '/api/calls/:id/signal', 202, 64_000, ({ store, id, body }) => store.signal(id, body)],
]);

export async function createApp(options = {}) {
  const store =
    options.store ||
    new Store({
      dataFile: options.dataFile || join(root, 'data', 'weyuna-state.json'),
      demoReplies: options.demoReplies,
      replyDelay: options.replyDelay,
      // A typed yes counts as a tap where one tries the app; on a server of one's own not before its owner says so.
      typedYes: options.typedYes ?? !!options.demo,
      saidYes: options.saidYes,
      ...(options.friends ? { seed: () => seed({ friends: {} }) } : options.nobody && { seed: nobody }),
    });
  await store.init();
  // Made-up friends on a server of one's own (src/demo.js). Once begun it stays one, with or without the option.
  const { friends } = store.state;
  if (options.friends && !friends) throw new Error('This data folder belongs to a server without the made-up friends. Give this one a folder of its own with WEYUNA_DATA_DIR.');
  const loginKeys = options.loginKeys || { ava: secret(), mia: secret() };
  if (friends) delete loginKeys.ava; // nobody signs in as someone made up
  // People who joined by invite link are people too, so no script ever speaks for them.
  store.humanAccounts = new Set([...Object.keys(loginKeys), ...store.state.users.filter((u) => u.keyHash !== undefined).map((u) => u.id)]);
  const cookieName = `weyuna_${secret().slice(0, 10)}`;
  const sessions = new Map();
  const demoAutoLogin = options.demoAutoLogin || null;
  // Demo mode adds one-click sign-in as any local human, switching people and resetting the data, from this computer only.
  const demo = !!options.demo || !!demoAutoLogin;
  // Behind a proxy every request comes from 127.0.0.1, and some proxies also send Host: 127.0.0.1, so demo sign-in would be open to anyone.
  if (demo && (options.publicUrl || options.agentUrl)) throw new Error('Demo mode is for this computer only: do not combine it with WEYUNA_PUBLIC_URL or WEYUNA_AGENT_URL');
  if (demo && friends) throw new Error('Demo mode opens as anybody without asking: do not combine it with --friends or its data folder');
  // Whoever comes in stays in on that browser: it gets a cookie with a secret of its own, which outlives a restart and which no script
  // can read. 400 days are the most a browser keeps one. Cookies do not tell ports apart, so its name says which state it belongs to.
  const deviceCookie = () => `weyuna_in_${store.state.id}`, DEVICE_AGE = 400 * 86_400;
  const cookieFlags = `HttpOnly; SameSite=Strict; Path=/api${options.publicUrl?.startsWith('https:') ? '; Secure' : ''}`;
  // shortcut: one cap for the whole server, since behind a proxy every client has the same address; per-client limits need X-Forwarded-For.
  const joins = [], JOINS_PER_HOUR = 30;
  const demoPeople = Object.keys(loginKeys);
  const local = (request) => demo && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(`http://${request.headers.host}`).hostname) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress);
  // Behind a tunnel or proxy, the public URL names this server in OAuth metadata and is an allowed Host.
  const [publicOrigin, agentOrigin] = [options.publicUrl, options.agentUrl].map((address) => (address ? new URL(address).origin : null));
  const originOf = (request) => publicOrigin ?? `http://${request.headers.host}`;
  // A link goes to a phone. Where this server listens to its whole network, it has the address there, also when it is made on this
  // computer at 127.0.0.1; where it does not, `start` says what to type so that it does. `tailnet`: somebody who is in has reached it by its
  // name in Tailscale, which it was not told as it started, so a link of its own would not open there. Then that is what to type.
  // Not where a phone came to this port itself, as with --phone: that link opens.
  let tailnet;
  const proxied = (host) => !publicOrigin && TAILNET.test(host) && !host.endsWith(`:${server.address().port}`);
  const linkFrom = (origin) => (query) => {
    const { host, hostname } = new URL(origin), only = !publicOrigin && LOOPBACK.test(hostname), { address, port } = server.address(), here = only && address === EVERYWHERE && homeAddress();
    const start = options.command && ((only && !here) || proxied(host)) ? (tailnet ? `WEYUNA_PUBLIC_URL=https://${tailnet} ${options.command}` : `${options.command}${/^npm /.test(options.command) ? ' --' : ''} --phone`) : null;
    return { url: `${here ? `http://${here}:${port}` : origin}/?${query}`, ...(start && { start, ...(tailnet && { tailnet: true }) }) };
  };
  const hostAllowed = (value) => {
    try {
      const u = new URL(String(value).includes('://') ? value : `http://${value}`);
      return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || [publicOrigin, agentOrigin].some((v) => v && u.host === new URL(v).host);
    } catch { return false; }
  };
  // An address for agents alone, so that people's can stay in a private network. What comes in there is told by its port (server.agents):
  // a Host header says what the sender or a proxy wrote. A request that names that address on the port for people gets no more than there.
  if (agentOrigin && (!agentOrigin.startsWith('https:') || agentOrigin === publicOrigin)) throw new Error('WEYUNA_AGENT_URL must be an https address, and not the one of WEYUNA_PUBLIC_URL');
  const namesAgents = ({ headers }) => !!agentOrigin && [headers.host, headers['x-forwarded-host']].join().toLowerCase().split(/[\s,]+/).some((v) => v.replace(/\.?(:443)?$/, '') === new URL(agentOrigin).host);
  if (demoAutoLogin && !Object.hasOwn(loginKeys, demoAutoLogin)) throw new Error('Demo auto-login must name a configured local human');
  const endSession = (id) => {
    const session = sessions.get(id);
    if (!session) return;
    clearTimeout(session.timer);
    sessions.delete(id);
    for (const stream of session.streams) stream.end();
  };
  // The links people make to come in on another phone or computer. Whoever has one and taps there is them, so it works once and for ten
  // minutes; opening it uses nothing up, since a messenger looks at a link before anybody does. shortcut: a restart ends them.
  const links = new Map();
  const madeBy = (token) => {
    const link = links.get(token), user = link?.until > Date.now() && store.state.users.find((u) => u.id === link.uid);
    if (!user && !(link?.uid === null && !store.state.users.length)) throw new HttpError(404, 'This link no longer works');
    return user;
  };
  // The one the server prints as it starts: for whoever comes in first, and later for that person, who may have lost every phone. It
  // works once, and as somebody for ten minutes only, like every link of that kind. While nobody is there it waits for the first one.
  const printed = () => {
    const token = randomBytes(16).toString('base64url'), { users, currentUserId } = store.state, user = users.find((u) => u.id === currentUserId) ?? users[0];
    links.set(token, { uid: user?.id ?? null, until: user ? Date.now() + 600_000 : Infinity });
    return { token, name: user?.name };
  };
  // Of every tab there, also one whose cookie another tab has replaced since.
  const endDevice = (device) => { for (const [id, session] of sessions) if (session.device === device) endSession(id); heard(device); };
  // Who was let in by a page that may never hear of it: on a bad line the answer gets lost, and then they stand at the door again, where their
  // own name is taken and the link used up. So that page brings a word of its own (`once`), and with the same link and name gets the same
  // answer. Until it asks for the first thing as somebody who is in, or for an hour. shortcut: a restart ends them.
  // And what somebody who is in asked for is done once, also where the browser or they ask again since the answer got lost: the page has a name
  // for each thing it posts, and by that gets the first answer. For two minutes, since some of them hold a key; what was refused is not kept.
  const done = new Map(), onceFor = (uid) => (name, does) => {
    const key = `${uid} ${name}`, before = done.get(key);
    if (!name || before) return before ?? does();
    const work = (async () => does())(), over = () => done.delete(key);
    done.set(key, work);
    work.catch(over);
    setTimeout(over, 120_000).unref();
    return work;
  };
  const unheard = new Map(), heard = (device) => { for (const [word, v] of unheard) if (v.id === device || v.at < Date.now() - 3_600_000) unheard.delete(word); };

  // A sign-in ends 12 hours after it was last used, not in the middle of being used.
  const keep = (response, id, session) => {
    clearTimeout(session.timer);
    sessions.set(id, Object.assign(session, { usedAt: Date.now(), timer: setTimeout(() => endSession(id), 43_200_000).unref() }));
    response.appendHeader('Set-Cookie', `${cookieName}=${id}; ${cookieFlags}; Max-Age=43200`);
    store.deviceSeen(session.device);
  };
  const demoSignIn = async ({ response, signIn }, uid, lang) => {
    if (!demoPeople.includes(uid)) throw new HttpError(404, 'Not found');
    // The demo keeps the language of the window it is tried in, whoever you switch to.
    if (['en', 'zh-CN'].includes(lang) && (store.setting(uid, 'language') ?? 'en') !== lang) {
      await store.requestUser.run(uid, () => store.updateSettings({ language: lang }));
    }
    if (lang === 'zh-CN') await speakChinese(store);
    signIn(uid);
    response.writeHead(302, { location: '/', 'cache-control': 'no-store' }).end();
  };
  // The demo's own requests are answered on this computer only.
  const here = (work) => (given) => {
    if (!local(given.request)) throw new HttpError(404, 'Not found');
    return work(given);
  };

  // What works before anyone is signed in here.
  const OPEN_ROUTES = routes([
    // null outside demo mode, rather than a 404 every browser logs as an error.
    ['GET', '/api/demo', 200, 0, ({ request }) => ({ people: local(request) ? demoPeople.map((uid) => ({ uid, name: store.state.users.find((u) => u.id === uid)?.name ?? uid })) : null })],
    ['GET', '/api/demo-login', null, 0, here((given) => demoSignIn(given, given.url.searchParams.get('as') ?? demoAutoLogin, given.url.searchParams.get('lang')))],
    // A phone on the same Wi-Fi is not this computer: it signs in with the address `npm run demo:phone` prints, and nothing else of the demo is open to it.
    ...(demo && options.phoneCode ? [['GET', `/api/phone/${options.phoneCode}`, null, 0, (given) => demoSignIn(given, 'mia', /^zh/i.test(given.request.headers['accept-language'] ?? '') && 'zh-CN')]] : []),
    ['POST', '/api/login', 200, 512, async ({ body, comeIn, letIn }) => ({ uid: await letIn(body, body.link, async () => {
      const saved = !body.link && store.keyOwner(body.key), uid = body.link ? madeBy(body.link)?.id ?? store.comeFirst(body.name) : Object.entries(loginKeys).find(([, v]) => v === body.key)?.[0] ?? saved;
      if (!uid) throw new HttpError(401, 'Invalid local sign-in key');
      links.delete(body.link);
      if (store.state.friends && !store.state.friends.told) await meetFriends(store, body);
      return comeIn(uid, body.device, { link: !!body.link, ...(saved && { file: true }) });
    }) })],
    // Whose link it is, and who is in on this browser until they tap there: `last` says that it is the only one that person is in on.
    ['GET', '/api/devices/link/:token', 200, 0, ({ token, who, known }) => {
      const user = madeBy(token);
      if (!user) return { first: true };
      const { id, name, avatar, color, picture, photo } = user, device = known(), uid = who() ?? device?.uid;
      return { name, avatar, color, picture: photo ? `/api/devices/link/${token}/photo/${photo}` : picture, mine: uid === id,
        ...(uid && uid !== id ? { here: store.state.users.find((u) => u.id === uid).name, last: device?.uid === uid && !store.state.devices.some((d) => d.uid === uid && d !== device) } : {}) };
    }],
    ['GET', '/api/devices/link/:token/photo/:file', null, 0, async ({ token, file, request, response }) => serveFile(request, response, await store.photoFor(madeBy(token).id, file, true))],
    // Invite links work before sign-in: someone new joins with just a name.
    ['GET', '/api/invites/:token', 200, 0, async ({ token, who }) => {
      const uid = who();
      if (!uid && store.invite(token)) await store.script.mark(); // before they read any name
      return store.inviteInfo(token, uid);
    }],
    ['GET', '/api/invites/:token/photo/:file', null, 0, async ({ token, file, request, response }) => serveFile(request, response, await store.doorPhoto(token, file))],
    ['POST', '/api/invites/:token/accept', 200, 512, async ({ token, body, who, known, comeIn, letIn }) => {
      // A page that was at the door since before somebody came in here, and whose sign-in has ended: a new person would take their place
      // on this browser, and whoever joined by a link has no other way back.
      const inside = who(), current = inside ?? known()?.uid ?? null, uid = current ?? await letIn(body, token, async () => {
        while (joins.length && joins[0] < Date.now() - 3_600_000) joins.shift();
        if (joins.length >= JOINS_PER_HOUR) throw new HttpError(429, 'Too many people joined in the last hour; try again later');
        const made = await store.acceptInvite(token, null, body.name);
        // Counted once the account exists, so dead links cannot use up the hour.
        joins.push(Date.now());
        return comeIn(made.uid, body.device);
      });
      const joined = await store.acceptInvite(token, uid, body.name);
      if (current && !inside) await comeIn(uid, body.device);
      return { conversationId: joined.conversationId };
    }],
  ]);
  const SESSION_ROUTES = routes([
    ['POST', '/api/logout', 200, 0, async ({ cookie, known, response }) => {
      for (const name of [cookieName, deviceCookie()]) response.appendHeader('Set-Cookie', `${name}=; ${cookieFlags}; Max-Age=0`);
      endSession(cookie);
      const device = known();
      if (device) { endDevice(device.id); await store.dropDevice(device.id); }
    }],
    ['POST', '/api/devices/link', 201, 0, ({ session, linkTo }) => {
      for (const [token, { until }] of links) if (until < Date.now()) links.delete(token);
      const mine = [...links].filter(([, v]) => v.uid === session.uid);
      if (mine.length > 19) links.delete(mine[0][0]);
      const token = randomBytes(16).toString('base64url'); // 128 bits: nobody guesses one, and a code to scan stays coarse
      links.set(token, { uid: session.uid, until: Date.now() + 600_000 });
      return linkTo(`device=${token}`);
    }],
    ['POST', '/api/devices/:id/known', 200, 0, ({ id, session: { uid, device } }) => store.knowDevice(uid, id, device)],
    // From afar, since it may be in wrong hands. So it comes back with nothing that was made there: not with a link, nor with an address
    // for an app or a yes to one that is still open, nor with the sign-in file. Signing out on the spot (logout) leaves them all: one may
    // just have made the link for the other phone.
    ['DELETE', '/api/devices/:id', 200, 0, async ({ id, session: { uid, device } }) => {
      if (!store.state.devices.some((d) => d.id === id && d.uid === uid)) throw new HttpError(404, 'Not found');
      if (store.elders(device).some((d) => d.id === id)) throw new HttpError(403, JUST_IN);
      endDevice(id);
      for (const made of [links, store.ways, store.oauthCodes]) for (const [key, v] of made ?? []) if ((v.uid ?? v.agentUid).split('/')[0] === uid) made.delete(key);
      await store.dropDevice(id, true);
    }],
    ['GET', '/api/metrics', 200, 0, here(() => store.metrics())],
    // Also from the phone: it changes nothing but what the person who is signed in there has.
    ...(demo ? [['POST', '/api/demo/agent', 200, 64, ({ session, body }) => standIn(store, session.uid, body.name)]] : []),
    ['POST', '/api/demo/reset', 200, 0, here(async ({ session }) => {
      const zh = store.setting(session.uid, 'language') === 'zh-CN';
      await store.reset();
      if (zh) await speakChinese(store);
    })],
  ]);

  const serve = async (request, response, agentsOnly) => {
    if (!URL.canParse(request.url, 'http://localhost')) throw new HttpError(400, 'Invalid URL');
    const url = new URL(request.url, 'http://localhost'), path = url.pathname, there = agentsOnly || namesAgents(request);
    const home = there ? publicOrigin ?? `http://127.0.0.1:${server.address().port}` : originOf(request), origin = there ? agentOrigin : home;
    if (path === '/mcp' || path.startsWith('/mcp/') || path.startsWith('/oauth/') || path.startsWith('/.well-known/oauth-')) return handleRemote(request, response, url, store, { origin, home, hostAllowed, log: options.log });
    if (there) throw new HttpError(404, 'Not found');
    if (!path.startsWith('/api/')) return serveStatic(response, path);
    if (path === '/api/health' && request.method === 'GET') return sendJson(response, store.unsaved ? 503 : 200, { ok: !store.unsaved, mode: demo ? 'demo' : 'standard', agentApi: 'v1' });
    if (path.startsWith('/api/agent/v1/')) return handleAgent(request, response, url, store);
    if (request.headers.authorization) throw new HttpError(403, 'Use the agent API with agent credentials');
    if (request.method !== 'GET' && request.headers.origin && ![`http://${request.headers.host}`, publicOrigin].includes(request.headers.origin)) {
      throw new HttpError(403, 'Cross-origin write denied');
    }
    const cookieOf = (name) => (request.headers.cookie || '').split(';').map((v) => v.trim()).find((v) => v.startsWith(`${name}=`))?.slice(name.length + 1);
    let cookie = cookieOf(cookieName);
    // Several tabs sign in at once after a restart: one must not end what another just got.
    const signIn = (uid, device) => {
      const now = sessions.get(cookie);
      if (now?.uid === uid) return void (now.device = device ?? now.device);
      endSession(cookie);
      // What keeps no cookies, such as a program, gets one more each time: of thirty on one browser the first goes.
      const mine = [...sessions].filter(([, v]) => v.uid === uid && v.device === device);
      if (mine.length > 29) endSession(mine[0][0]);
      keep(response, cookie = secret(), { uid, device, streams: new Set() });
    };
    const known = () => store.deviceOf(cookieOf(deviceCookie()));
    const stay = ({ uid, id }, key) => {
      signIn(uid, id);
      response.appendHeader('Set-Cookie', `${deviceCookie()}=${key}; ${cookieFlags}; Max-Age=${DEVICE_AGE}`);
    };
    // By a key, a link or a name of their own. Whoever was in on this browser before is not any more.
    const comeIn = async (uid, name, how) => {
      const before = known(), key = secret();
      if (before?.uid === uid) { stay(how?.link ? before : Object.assign(before, how), cookieOf(deviceCookie())); return { uid }; } // a link brings in, and nobody who is
      for (const device of [before, store.lastOfMany(uid)]) if (device) { endDevice(device.id); await store.dropDevice(device.id); }
      const device = await store.addDevice(uid, key, name, how);
      stay(device, key);
      return { uid, id: device.id, key };
    };
    const letIn = async ({ once, name }, link, work) => {
      const word = typeof once === 'string' && once.length > 20 && digest(JSON.stringify([once, link, String(name).trim().toLowerCase()])), before = word && unheard.get(word);
      if (before) {
        const { uid, id, key } = await before.made;
        if (key) stay({ uid, id }, key);
        return uid;
      }
      const made = work(), waits = { made, at: Date.now() };
      if (word) unheard.set(word, waits);
      try { waits.id = (await made).id; } catch (error) { unheard.delete(word); throw error; }
      return (await made).uid;
    };
    // A page says whom it was loaded for: someone else may have signed in in another tab since.
    const who = () => {
      const uid = sessions.get(cookie)?.uid;
      if (uid && (request.headers['x-weyuna-person'] ?? uid) !== uid) {
        response.setHeader('x-weyuna-person', uid);
        throw new HttpError(409, 'Someone else is signed in here now');
      }
      return uid;
    };
    const given = { store, request, response, url, origin, linkTo: linkFrom(home), agentOrigin, demo, signIn, comeIn, letIn, known, who, page: url.searchParams.get('page') };
    if (await answer(OPEN_ROUTES, path, given)) return;
    // What a page asks first signs it in again by that cookie, which gets another 400 days. One that was open when its sign-in ended
    // asks for something else, is refused and loads again: that brings it the app that belongs to the server of now.
    const back = ['/api/bootstrap', '/api/oauth/request'].includes(path) && known();
    if (back && (who() ?? back.uid) === back.uid) { stay(back, cookieOf(deviceCookie())); heard(back.id); }
    const session = who() && sessions.get(cookie), signedIn = { ...given, cookie, session, once: session && onceFor(session.uid) };
    if (!session) throw new HttpError(401, 'Human sign-in required');
    tailnet = [request.headers['x-forwarded-host'], request.headers.host].find((v = '') => proxied(v)) ?? tailnet;
    // Not on an upload: its answer can come after someone signed in again here, and would put this cookie back over theirs.
    if (Date.now() - session.usedAt > 3_600_000 && !path.endsWith('/files')) keep(response, cookie, session);
    if (await answer(SESSION_ROUTES, path, signedIn) || await store.requestUser.run(session.uid, () => answer(PERSON_ROUTES, path, signedIn))) return;
    throw new HttpError(404, 'API route not found');
  };

  const listener = (agentsOnly) => async (request, response) => {
    try {
      await serve(request, response, agentsOnly);
    } catch (error) {
      if (response.headersSent) return void response.end();
      // An address or a sign-in whose percent signs spell nothing is the caller's mistake.
      const status = error instanceof HttpError ? error.status : error instanceof URIError ? 400 : 500;
      if (status >= 500) console.error(error);
      if (error.retryAfter) response.setHeader('retry-after', error.retryAfter);
      sendJson(response, status, error.body ?? { error: status >= 500 ? 'Internal server error' : error.message });
    }
  };
  const server = createServer(listener(false));
  if (agentOrigin) {
    server.agents = createServer(listener(true));
    server.agents.maxConnections = 500; // strangers may reach it: what they hold open must leave room for people at the other port
    server.once('close', () => server.agents.close());
  }

  server.store = store;
  server.loginKeys = loginKeys;
  server.printed = printed;
  return server;
}

// One server for each data folder: each writes the whole state from its own memory, so two would undo each other's messages.
// The lock is a socket, which the system lets go of together with the process, so a crash leaves nothing in the way. Where none
// can be made (some network drives) the server runs without.
// shortcut: two servers started in the same instant after a crash can both pass; a lock from the system once Node offers one.
async function holdFolder(directory) {
  const path = process.platform === 'win32' ? `\\\\.\\pipe\\weyuna-${digest(directory)}` : join(directory, 'weyuna.lock');
  const hold = () => new Promise((done, fail) => createLock((s) => s.destroy()).once('error', fail).listen(path, done).unref());
  const held = () => new Promise((done) => { const s = connect(path, () => { s.destroy(); done(true); }).once('error', () => done(false)); });
  await hold().catch(async (error) => {
    if (error.code !== 'EADDRINUSE') return;
    if (await held()) throw new Error(`Another Weyuna server is using ${directory}. Stop it first, or give this one a folder of its own with WEYUNA_DATA_DIR.`);
    await rm(path, { force: true });
    await hold();
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const phoneCode = process.argv.includes('--phone') && randomBytes(5).toString('hex'); // short enough to type
  const host = process.env.HOST || (phoneCode ? '0.0.0.0' : '127.0.0.1');
  const friends = process.argv.includes('--friends');
  const demo = process.argv.includes('--demo'), directory = resolve(process.env.WEYUNA_DATA_DIR || join(root, 'data', demo ? 'demo' : friends ? 'friends' : ''));
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await holdFolder(directory).catch((error) => { console.error(error.message); process.exit(1); });
  // Only made-up people have a sign-in file from the start; it stays the same from one start to the next. A folder that has some keeps them.
  const seeded = demo || friends || !!process.env.WEYUNA_DEMO_AUTO_LOGIN;
  const loginKeys = Object.fromEntries((await Promise.all(['ava', 'mia'].map(async (uid) =>
    [uid, (await readFile(join(directory, `${uid}-${port}.key`), 'utf8').catch(() => '')).trim() || (seeded && secret())]))).filter(([, key]) => key));
  const script = process.env.npm_lifecycle_event, command = script ? `npm ${script === 'start' ? '' : 'run '}${script}` : ['node server.js', ...process.argv.slice(2)].join(' ');
  const server = await createApp({ loginKeys, command, dataFile: join(directory, 'weyuna-state.json'), friends, nobody: !seeded,
    demo, phoneCode, demoAutoLogin: process.env.WEYUNA_DEMO_AUTO_LOGIN, publicUrl: process.env.WEYUNA_PUBLIC_URL, agentUrl: process.env.WEYUNA_AGENT_URL, log: console.log });
  server.listen(port, host, async () => {
    for (const [uid, key] of Object.entries(server.loginKeys)) {
      await writeFile(join(directory, `${uid}-${server.address().port}.key`), key, { mode: 0o600 });
    }
    const own = server.address().port, everywhere = host === EVERYWHERE;
    // Not while nobody is there: that address opens no door, and it would stand above the link that does.
    if (server.store.state.users.length) console.log(`Weyuna is available at ${process.env.WEYUNA_PUBLIC_URL || `http://${everywhere ? '127.0.0.1' : host}:${port}`}`);
    server.agents?.listen(own + 1, host, () => console.log(`Agents come in at ${process.env.WEYUNA_AGENT_URL}. Lead that address to port ${own + 1}, which answers nothing else, and not to port ${own}.`));
    if (demo && phoneCode) {
      for (const address of addresses()) console.log(`On a phone on the same Wi-Fi, as Mia: http://${address}:${port}/api/phone/${phoneCode}`);
      console.log('Whoever has that address is Mia in this demo until you stop it. Use it only on a network you trust.');
    }
    if (demo) console.log('Demo mode: it opens as Mia. Me > Demo can switch people, open the other person in a second window, or reset it.');
    else if (friends || Object.keys(server.loginKeys).length) console.log(`Choose your local sign-in file in ${directory} (${Object.keys(server.loginKeys).map((uid) => `${uid}-${server.address().port}.key`).join(' or ')}).`);
    if (seeded) return;
    const { token, name } = server.printed(), zh = /^zh/i.test(process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '');
    const at = process.env.WEYUNA_PUBLIC_URL?.replace(/\/$/, '') || `http://${everywhere ? homeAddress() ?? '127.0.0.1' : host}:${own}`;
    console.log(`${name ? (zh ? `换了手机，十分钟内用这个进来（${name}）；过了就重开一次。` : `On a new phone, come in as ${name} by this within ten minutes. Later, start again.`)
      : zh ? '打开这个链接，第一个进来：' : 'Open this link to come in first:'} ${at}/?device=${token}`);
    // For the phone's camera, where a phone can open it and somebody looks on: a log has no use for it.
    if (process.stdout.isTTY && !LOOPBACK.test(new URL(at).hostname)) console.log(`${name ? '' : zh ? '拿手机扫一下，第一个进来：\n' : 'Scan this with your phone to come in first:\n'}${inTerminal(`${at}/?device=${token}`)}`);
    console.log(zh ? '别让这台电脑睡着，也别合上盖子。' : 'Keep this computer awake and its lid open.');
    if (process.platform === 'darwin') console.log(zh ? '在 Mac 上可以这样开，它就不睡：caffeinate -is npm start' : 'On a Mac, start it like this and it stays awake: caffeinate -is npm start');
  });
}
