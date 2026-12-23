import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { Readable, pipeline } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { constants as zlib, createBrotliCompress, gzipSync } from 'node:zlib';
import { Store, HttpError } from './src/store.js';
import { INLINE, MAX_FILE } from './src/files.js';
import { agentConversation, agentSend, authenticate, concludeNegotiation, digest, history, manageAgent, openDirect, outcomesFor, participants, readNegotiation, secret, sync } from './src/agents.js';
import { connectionLine, consentInfo, decide, handleMcp, lastUse, register, resourceMetadata, serverMetadata, token } from './src/mcp.js';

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

async function readBody(request, maxBytes) {
  return (await readBytes(request, maxBytes)).toString('utf8');
}

async function readJson(request, maxBytes = 5_000_000) {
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
  const etag = `W/"${fileStat.mtimeMs}-${fileStat.size}-${POLICY_MARK}"`, cache = { etag, vary: 'accept-encoding', 'cache-control': ['.html', '.js', '.css'].includes(extname(filePath)) ? 'no-cache' : 'public, max-age=3600' };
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
// for), each agent's typical reply time, however many of those people can see the agent, and the rows it sends everyone.
const perEvent = new WeakMap();

// One person's snapshot as the stream sends it. It is labelled as a new message when the event holds one this person can
// read, so the app sounds and notifies; when the timer made several at once, the newest of them. Anything else is a refresh.
function stateEvent(store, uid, event, replyTimes) {
  const state = { ...store.snapshot(uid, replyTimes), sync: { n: store.eventCount(uid) } };
  // The line a chat keeps when an agent starts or stops reading it is only a refresh: people see it there, and nothing rings.
  const created = (event?.type === 'batch' ? event.payload.changes : [event]).filter((v) => ['message.created', 'message.forwarded'].includes(v?.type) && !['reads', 'left'].includes(v.payload?.system?.kind))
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
    const once = perEvent.get(event) ?? perEvent.set(event, { states: new Map(), replyTimes: new Map(), rows: null }).get(event);
    // Only the people an event concerns get their snapshot; nobody else learns that anything happened.
    if (!event.people || event.people.has(uid)) {
      if (!once.states.has(uid)) once.states.set(uid, stateEvent(store, uid, event, once.replyTimes));
      send(once.states.get(uid));
    } else if (event.rows.length) {
      once.rows ??= event.rows.map((id) => store.state.users.find((u) => u.id === id)).filter(Boolean)
        .map((u) => `event: user\ndata: ${JSON.stringify(store.humanUser(u))}\n\n`).join('');
      send(once.rows);
    }
  });
  // A page that has just loaded holds everything already. A snapshot goes to this device alone when something reached the
  // person since it loaded, which is always so for a stream that reconnects: its own first arrival was an event.
  if (Number(after) !== store.eventCount(uid)) send(stateEvent(store, uid));
  store.announce(uid);
  const heartbeat = setInterval(() => send(': heartbeat\n\n'), 20_000);
  heartbeat.unref?.();
  request.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
    zip?.destroy();
    store.connections.set(uid, store.connections.get(uid) - 1);
    if (!store.connections.get(uid)) store.leaveSoon(uid, response.writableEnded ? 0 : store.graceMs); // ended here: the sign-in is over
    store.announce(uid);
  });
}

async function handleAgent(request, response, url, store) {
  const path = url.pathname.slice('/api/agent/v1'.length);
  const auth = request.headers.authorization;
  const a = authenticate(store, auth);
  store.lastAgentSeen.set(a.uid, Date.now());
  if (path === '/sync' && request.method === 'GET') {
    const controller = new AbortController();
    response.once('close', () => controller.abort());
    const batch = await sync(store, auth, url.searchParams, controller.signal);
    if (!response.destroyed) sendJson(response, 200, batch);
    return;
  }
  if (path === '/direct' && request.method === 'POST') {
    const input = await readJson(request, 4096);
    authenticate(store, auth);
    const result = await openDirect(store, a, input);
    return sendJson(response, 200, result);
  }
  const deal = /^\/conversations\/([^/]+)\/negotiations\/([^/]+)(\/conclude)?$/.exec(path);
  if (deal && request.method === 'GET' && !deal[3]) return sendJson(response, 200, readNegotiation(store, a, deal[1], deal[2]));
  if (deal && request.method === 'POST' && deal[3]) {
    const input = await readJson(request, 4096);
    authenticate(store, auth);
    // 202 when the result is held for the owner's approval and the talk stays open.
    const result = await concludeNegotiation(store, a, deal[1], deal[2], input);
    return sendJson(response, result.held ? 202 : 200, result);
  }
  const outcomes = /^\/conversations\/([^/]+)\/outcomes$/.exec(path);
  if (outcomes && request.method === 'GET') return sendJson(response, 200, { outcomes: outcomesFor(store.state, agentConversation(store, a, outcomes[1]), a.uid) });
  if (outcomes && request.method === 'POST') {
    const input = await readJson(request, 4096);
    const c = agentConversation(store, authenticate(store, auth), outcomes[1]);
    // 202 when the proposal is held for the owner's approval: no outcome exists until they send it.
    const result = await store.proposeOutcome(c.id, input, a);
    return result.held ? sendJson(response, 202, result) : sendJson(response, 201, { outcome: result });
  }
  const match = /^\/conversations\/([^/]+)\/(messages|participants)$/.exec(path);
  if (!match) throw new HttpError(404, 'Unknown agent endpoint');
  const id = match[1];
  if (request.method === 'GET') {
    const c = agentConversation(store, a, id);
    return sendJson(response, 200, match[2] === 'messages' ? history(store, a, c, url.searchParams) : participants(store, c, url.searchParams));
  }
  if (request.method === 'POST' && match[2] === 'messages') {
    const input = await readJson(request, 32_000);
    authenticate(store, auth);
    const c = input.negotiationId != null ? store.state.conversations.find((v) => v.id === id) : agentConversation(store, a, id);
    const result = await agentSend(store, a, c, input);
    return sendJson(response, result.replay ? 200 : 201, result);
  }
  throw new HttpError(405, 'Method not supported');
}

// The remote MCP endpoint for assistants and the OAuth 2.1 authorization server in front of it (see src/mcp.js).
async function handleRemote(request, response, url, store, origin, hostAllowed, log) {
  const path = url.pathname, method = request.method;
  if (path === '/oauth/authorize' && method === 'GET') {
    const page = await readFile(join(publicDirectory, 'authorize.html'));
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY',
      'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'referrer-policy': 'no-referrer' });
    return response.end(page);
  }
  // Assistants and browser-based test clients call these from other origins; none of them carries cookies.
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-expose-headers', 'www-authenticate, retry-after');
  if (method === 'OPTIONS') {
    response.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '600',
      'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-method, mcp-name' });
    return response.end();
  }
  if (['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'].includes(path) && method === 'GET') {
    return sendJson(response, 200, resourceMetadata(origin));
  }
  if (path === '/.well-known/oauth-authorization-server' && method === 'GET') return sendJson(response, 200, serverMetadata(origin));
  if (path === '/oauth/register' && method === 'POST') return sendJson(response, 201, await register(store, await readJson(request, 8192)));
  if (path === '/oauth/token' && method === 'POST') {
    return sendJson(response, 200, await token(store, await readBody(request, 8192), request.headers.authorization, origin));
  }
  if (path !== '/mcp') throw new HttpError(404, 'Not found');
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
    response.setHeader('www-authenticate', `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="agent"${request.headers.authorization ? ', error="invalid_token"' : ''}`);
    throw error;
  }
  store.lastAgentSeen.set(a.uid, Date.now());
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
    const reply = await handleMcp(store, a, message, origin, request.headers);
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

async function handleApi(request, response, url, store, session, origin) {
  const pathname = url.pathname;
  const method = request.method || 'GET';
  if (pathname === '/api/oauth/request' && method === 'GET') return sendJson(response, 200, consentInfo(store, store.viewer, url.search.slice(1), origin));
  if (pathname === '/api/oauth/decision' && method === 'POST') {
    return sendJson(response, 200, await decide(store, store.viewer, await readJson(request, 8192), origin));
  }
  if (pathname === '/api/agents' && method === 'GET') return sendJson(response, 200, { agents: lastUse(store.state, store.viewer) });
  if (pathname === '/api/agents' && method === 'POST') {
    return sendJson(response, 200, await manageAgent(store, store.viewer, await readJson(request, 4096)));
  }
  const negotiations = pathname.match(/^\/api\/conversations\/([^/]+)\/negotiations(?:\/([^/]+))?$/);
  if (negotiations && method === 'POST' && !negotiations[2]) {
    // A talk between agents; or, when the person who asked has none, the caller's request to their own agent to settle it with them.
    const started = await store.startNegotiation(decodeURIComponent(negotiations[1]), await readJson(request, 1024));
    return sendJson(response, 201, started.assist ? { message: store.humanMessage(started) } : { negotiation: started });
  }
  if (negotiations && method === 'PATCH' && negotiations[2]) {
    return sendJson(response, 200, { negotiation: await store.updateNegotiation(decodeURIComponent(negotiations[1]), negotiations[2], await readJson(request, 1024)) });
  }
  const outcomeRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/outcomes(?:\/([^/]+))?$/);
  if (outcomeRoute && method === 'POST' && !outcomeRoute[2]) {
    return sendJson(response, 201, { outcome: await store.proposeOutcome(decodeURIComponent(outcomeRoute[1]), await readJson(request, 4096)) });
  }
  if (outcomeRoute && method === 'PATCH' && outcomeRoute[2]) {
    return sendJson(response, 200, { outcome: await store.respondOutcome(decodeURIComponent(outcomeRoute[1]), outcomeRoute[2], await readJson(request, 1024)) });
  }
  const assistRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/assist$/);
  if (assistRoute && method === 'POST') {
    const message = await store.assist(decodeURIComponent(assistRoute[1]), await readJson(request, 4096));
    return sendJson(response, 201, { message: store.humanMessage(message) });
  }
  const typingRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/typing$/);
  if (typingRoute && method === 'POST') {
    store.typing(decodeURIComponent(typingRoute[1]));
    return sendJson(response, 202, { ok: true });
  }
  const blockRoute = pathname.match(/^\/api\/blocks\/([^/]+)$/);
  if (blockRoute && method === 'DELETE') {
    await store.unblock(decoded(blockRoute[1]));
    return sendJson(response, 200, { ok: true });
  }
  const askRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/ask$/);
  if (askRoute && method === 'POST') {
    await store.askForOwner(decoded(askRoute[1]), await readJson(request, 1024));
    return sendJson(response, 200, { ok: true });
  }
  const requestRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/request$/);
  if (requestRoute && method === 'PATCH') {
    await store.answerRequest(decodeURIComponent(requestRoute[1]), await readJson(request, 1024));
    return sendJson(response, 200, { ok: true });
  }
  const access = pathname.match(/^\/api\/conversations\/([^/]+)\/agents$/);
  if (access && method === 'PATCH') {
    await store.setAccess(access[1], await readJson(request, 16_384));
    return sendJson(response, 200, { ok: true });
  }

  if (pathname === '/api/bootstrap' && method === 'GET') {
    return sendJson(response, 200, { ...store.snapshot(), sync: { n: store.eventCount(store.viewer) } });
  }
  // Carries nothing: a device that lost its stream asks here whether it is still signed in (401 when it is not).
  if (pathname === '/api/session' && method === 'GET') {
    response.writeHead(204, { 'cache-control': 'no-store' });
    return response.end();
  }
  if (pathname === '/api/events' && method === 'GET') {
    session.streams.add(response);
    response.once('close', () => session.streams.delete(response));
    return createEventStream(request, response, store, url.searchParams.get('after'));
  }
  if (pathname === '/api/search' && method === 'GET') {
    return sendJson(response, 200, store.search(url.searchParams.get('q')));
  }

  // The raw bytes of one file, before the message that sends it: its type in content-type, its name in x-file-name.
  const uploadRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/files$/);
  if (uploadRoute && method === 'POST') {
    const id = decoded(uploadRoute[1]);
    // Counted among the person's ten from here on, so the 11th is refused before any of its body is read.
    const arrived = store.startUpload(id);
    let bytes;
    try {
      bytes = await readBytes(request, MAX_FILE);
    } catch (error) {
      // The rest of a body too large to keep is not read either: the connection closes after the answer.
      response.setHeader('connection', 'close');
      throw error;
    } finally {
      arrived();
    }
    const file = await store.upload(id, { bytes, type: request.headers['content-type'], name: decoded(request.headers['x-file-name'] || '') });
    return sendJson(response, 201, file);
  }
  // A file taken out of the box before it was sent. The answer is the same whether or not there was one to drop.
  const unsentRoute = pathname.match(/^\/api\/conversations\/([^/]+)\/files\/([^/]+)$/);
  if (unsentRoute && method === 'DELETE') {
    await store.dropUpload(decoded(unsentRoute[1]), decoded(unsentRoute[2]));
    response.writeHead(204, { 'cache-control': 'no-store' });
    return response.end();
  }

  const messageCollection = pathname.match(/^\/api\/conversations\/([^/]+)\/messages$/);
  if (messageCollection && method === 'POST') {
    const body = await readJson(request);
    const message = await store.sendMessage(decodeURIComponent(messageCollection[1]), body);
    return sendJson(response, 201, { message: store.humanMessage(message) });
  }

  const conversationRoute = pathname.match(/^\/api\/conversations\/([^/]+)$/);
  if (conversationRoute && method === 'PATCH') {
    const body = await readJson(request);
    const conversation = await store.updateConversation(
      decodeURIComponent(conversationRoute[1]),
      body,
    );
    return sendJson(response, 200, { conversation });
  }

  if (pathname === '/api/conversations' && method === 'POST') {
    const conversation = await store.createConversation(await readJson(request));
    return sendJson(response, 201, { conversation });
  }

  const messageRoute = pathname.match(/^\/api\/messages\/([^/]+)$/);
  if (messageRoute && method === 'PATCH') {
    const body = await readJson(request);
    const message = await store.editMessage(decodeURIComponent(messageRoute[1]), body.text, body.mentions);
    return sendJson(response, 200, { message: store.humanMessage(message) });
  }
  if (messageRoute && method === 'DELETE') {
    const result = await store.deleteMessage(decodeURIComponent(messageRoute[1]));
    return sendJson(response, 200, result);
  }

  const fileRoute = pathname.match(/^\/api\/messages\/([^/]+)\/files\/([^/]+)$/);
  if (fileRoute && method === 'GET') return serveFile(request, response, await store.fileFor(decoded(fileRoute[1]), decoded(fileRoute[2])));

  const forwardRoute = pathname.match(/^\/api\/messages\/([^/]+)\/forward$/);
  if (forwardRoute && method === 'POST') {
    const body = await readJson(request);
    const message = await store.forwardMessage(
      decodeURIComponent(forwardRoute[1]),
      body.conversationId,
    );
    return sendJson(response, 201, { message: store.humanMessage(message) });
  }

  const reactionRoute = pathname.match(/^\/api\/messages\/([^/]+)\/reactions$/);
  if (reactionRoute && method === 'POST') {
    const body = await readJson(request);
    const message = await store.toggleReaction(decodeURIComponent(reactionRoute[1]), body.emoji);
    return sendJson(response, 200, { message: store.humanMessage(message) });
  }
  const cancelRoute = pathname.match(/^\/api\/invites\/([a-f0-9]{64})$/);
  if (cancelRoute && method === 'DELETE') {
    await store.cancelInvite(cancelRoute[1]);
    return sendJson(response, 200, { ok: true });
  }
  if (pathname === '/api/invites' && method === 'POST') {
    return sendJson(response, 201, await store.createInvite((await readJson(request, 256)).conversationId));
  }
  const handedRoute = pathname.match(/^\/api\/messages\/([^/]+)\/handoff$/);
  if (handedRoute && method === 'DELETE') {
    await store.takeBack(decodeURIComponent(handedRoute[1]));
    return sendJson(response, 200, { ok: true });
  }
  const heldRoute = pathname.match(/^\/api\/messages\/([^/]+)\/held$/);
  if (heldRoute && method === 'POST') {
    await store.releaseHeld(decodeURIComponent(heldRoute[1]), (await readJson(request, 256)).action);
    return sendJson(response, 200, { ok: true });
  }
  const savedRoute = pathname.match(/^\/api\/messages\/([^/]+)\/save$/);
  if (savedRoute && method === 'POST') {
    const message = await store.toggleSaved(decodeURIComponent(savedRoute[1]), (await readJson(request, 256)).saved);
    return sendJson(response, 200, { message: store.humanMessage(message) });
  }

  if (pathname === '/api/profile' && method === 'PATCH') {
    const user = await store.updateProfile(await readJson(request));
    return sendJson(response, 200, { user });
  }
  if (pathname === '/api/settings' && method === 'PATCH') {
    const settings = await store.updateSettings(await readJson(request));
    return sendJson(response, 200, { settings });
  }
  if (pathname === '/api/calls' && method === 'POST') {
    const body = await readJson(request);
    const call = await store.startCall(body.conversationId, body.type, url.searchParams.get('page'));
    return sendJson(response, 201, { call });
  }

  const callRoute = pathname.match(/^\/api\/calls\/([^/]+)\/(end|join|decline|signal)$/);
  if (callRoute && method === 'POST') {
    const id = decodeURIComponent(callRoute[1]);
    if (callRoute[2] === 'signal') {
      store.signal(id, await readJson(request, 64_000));
      return sendJson(response, 202, { ok: true });
    }
    const call = await store[`${callRoute[2]}Call`](id, url.searchParams.get('page'));
    return sendJson(response, 200, { call });
  }

  throw new HttpError(404, 'API route not found');
}

export async function createApp(options = {}) {
  const store =
    options.store ||
    new Store({
      dataFile: options.dataFile || join(root, 'data', 'weyuna-state.json'),
      demoReplies: options.demoReplies,
      replyDelay: options.replyDelay,
    });
  await store.init();
  const loginKeys = options.loginKeys || { ava: secret(), mia: secret() };
  // People who joined by invite link are people too, so simulated replies never speak for them.
  store.humanAccounts = new Set([...Object.keys(loginKeys), ...store.state.users.filter((u) => u.keyHash).map((u) => u.id)]);
  const cookieName = `weyuna_${secret().slice(0, 10)}`;
  const sessions = new Map();
  const demoAutoLogin = options.demoAutoLogin || null;
  // Demo mode adds one-click sign-in as any local human, switching people and resetting the data, from this computer only.
  const demo = !!options.demo || !!demoAutoLogin;
  // Behind a proxy every request comes from 127.0.0.1, and some proxies also send Host: 127.0.0.1, so demo sign-in would be open to anyone.
  if (demo && options.publicUrl) throw new Error('Demo mode is for this computer only: do not combine it with WEYUNA_PUBLIC_URL');
  const cookieFlags = `HttpOnly; SameSite=Strict; Path=/api${options.publicUrl?.startsWith('https:') ? '; Secure' : ''}`;
  // shortcut: one cap for the whole server, since behind a proxy every client has the same address; per-client limits need X-Forwarded-For.
  const joins = [], JOINS_PER_HOUR = 30;
  // The people the demo can sign in as: the local humans, and anyone a demo step brought in to play.
  const demoPeople = () => [...new Set([...Object.keys(loginKeys), ...store.demoGuests])];
  const local = (request) => demo && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(`http://${request.headers.host}`).hostname) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress);
  // Behind a tunnel or proxy, the public URL names this server in OAuth metadata and is an allowed Host.
  const publicOrigin = options.publicUrl ? new URL(options.publicUrl).origin : null;
  const originOf = (request) => publicOrigin ?? `http://${request.headers.host}`;
  const hostAllowed = (value) => {
    try {
      const u = new URL(String(value).includes('://') ? value : `http://${value}`);
      return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || (!!publicOrigin && u.host === new URL(publicOrigin).host);
    } catch { return false; }
  };
  if (demoAutoLogin && !Object.hasOwn(loginKeys, demoAutoLogin)) throw new Error('Demo auto-login must name a configured local human');
  const endSession = (id) => {
    const session = sessions.get(id);
    if (!session) return;
    clearTimeout(session.timer);
    sessions.delete(id);
    for (const stream of session.streams) stream.end();
  };

  const server = createServer(async (request, response) => {
    try {
      if (!URL.canParse(request.url, 'http://localhost')) throw new HttpError(400, 'Invalid URL');
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/mcp' || url.pathname.startsWith('/oauth/') || url.pathname.startsWith('/.well-known/oauth-')) {
        return await handleRemote(request, response, url, store, originOf(request), hostAllowed, options.log);
      }
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/health' && request.method === 'GET') return sendJson(response, 200, { ok: true, mode: demo ? 'demo' : 'standard', agentApi: 'v1' });
        if (url.pathname.startsWith('/api/agent/v1/')) return await handleAgent(request, response, url, store);
        if (request.headers.authorization) throw new HttpError(403, 'Use the agent API with agent credentials');
        if (request.method !== 'GET' && request.headers.origin && ![`http://${request.headers.host}`, publicOrigin].includes(request.headers.origin)) {
          throw new HttpError(403, 'Cross-origin write denied');
        }
        const cookie = (request.headers.cookie || '').split(';').map((v) => v.trim()).find((v) => v.startsWith(`${cookieName}=`));
        const id = cookie?.slice(cookieName.length + 1);
        // A sign-in ends 12 hours after it was last used, not in the middle of being used.
        const keep = (token, session) => {
          clearTimeout(session.timer);
          sessions.set(token, Object.assign(session, { usedAt: Date.now(), timer: setTimeout(() => endSession(token), 43_200_000).unref() }));
          response.setHeader('Set-Cookie', `${cookieName}=${token}; ${cookieFlags}; Max-Age=43200`);
        };
        const signIn = (uid) => {
          endSession(id);
          keep(secret(), { uid, streams: new Set() });
        };
        if (url.pathname === '/api/demo' && request.method === 'GET') {
          // null outside demo mode, rather than a 404 every browser logs as an error.
          if (!local(request)) return sendJson(response, 200, { people: null });
          return sendJson(response, 200, { people: demoPeople().map((uid) => ({ uid, name: store.state.users.find((u) => u.id === uid)?.name ?? uid })) });
        }
        // A phone on the same Wi-Fi is not this computer: it signs in with the address `npm run demo:phone` prints, and nothing else of the demo is open to it.
        const phone = demo && options.phoneCode && url.pathname === `/api/phone/${options.phoneCode}`;
        if ((phone || url.pathname === '/api/demo-login') && request.method === 'GET') {
          const uid = phone ? 'mia' : url.searchParams.get('as') ?? demoAutoLogin;
          if (!(phone || local(request)) || !demoPeople().includes(uid)) throw new HttpError(404, 'Not found');
          // The demo keeps the language of the window it is tried in, whoever you switch to.
          const lang = phone ? /^zh/i.test(request.headers['accept-language'] ?? '') && 'zh-CN' : url.searchParams.get('lang');
          if (['en', 'zh-CN'].includes(lang) && (store.setting(uid, 'language') ?? 'en') !== lang) {
            await store.requestUser.run(uid, () => store.updateSettings({ language: lang }));
          }
          if (lang === 'zh-CN') await store.demoInZh();
          if (sessions.get(id)?.uid !== uid) signIn(uid);
          response.writeHead(302, { location: '/', 'cache-control': 'no-store' });
          return response.end();
        }
        if (url.pathname === '/api/login' && request.method === 'POST') {
          const { key } = await readJson(request, 512);
          const uid = Object.entries(loginKeys).find(([, v]) => v === key)?.[0] ?? store.keyOwner(key);
          if (!uid) throw new HttpError(401, 'Invalid local sign-in key');
          if (sessions.get(id)?.uid !== uid) signIn(uid); // several tabs sign in at once after a restart: one must not end what another just got
          return sendJson(response, 200, { uid });
        }
        // A page says whom it was loaded for: someone else may have signed in in another tab since.
        const who = sessions.get(id)?.uid;
        if (who && (request.headers['x-weyuna-person'] ?? who) !== who) {
          response.setHeader('x-weyuna-person', who);
          throw new HttpError(409, 'Someone else is signed in here now');
        }
        // Invite links work before sign-in: someone new joins with just a name.
        const inviteRoute = url.pathname.match(/^\/api\/invites\/([\w-]{43})(\/accept)?$/);
        if (inviteRoute && request.method === 'GET' && !inviteRoute[2]) return sendJson(response, 200, store.inviteInfo(inviteRoute[1], who));
        if (inviteRoute && request.method === 'POST' && inviteRoute[2]) {
          const { name } = await readJson(request, 512), current = sessions.get(id)?.uid ?? null;
          if (!current) {
            while (joins.length && joins[0] < Date.now() - 3_600_000) joins.shift();
            if (joins.length >= JOINS_PER_HOUR) throw new HttpError(429, 'Too many people joined in the last hour; try again later');
          }
          const joined = await store.acceptInvite(inviteRoute[1], current, name);
          // Counted once the account exists, so dead links cannot use up the hour.
          if (!current) { joins.push(Date.now()); signIn(joined.uid); }
          return sendJson(response, 200, { conversationId: joined.conversationId, ...(joined.key ? { key: joined.key } : {}) });
        }
        const session = sessions.get(id);
        if (!session) throw new HttpError(401, 'Human sign-in required');
        // Not on an upload: its answer can come after someone signed in again here, and would put this cookie back over theirs.
        if (Date.now() - session.usedAt > 3_600_000 && !url.pathname.endsWith('/files')) keep(id, session);
        if (url.pathname === '/api/logout' && request.method === 'POST') {
          endSession(id);
          response.setHeader('Set-Cookie', `${cookieName}=; ${cookieFlags}; Max-Age=0`);
          return sendJson(response, 200, { ok: true });
        }
        if (url.pathname === '/api/metrics' && request.method === 'GET') {
          if (!local(request)) throw new HttpError(404, 'Not found');
          return sendJson(response, 200, store.metrics());
        }
        if (url.pathname === '/api/demo/three-way' && request.method === 'POST') {
          if (!local(request)) throw new HttpError(404, 'Not found');
          await store.demoThreeWay();
          return sendJson(response, 200, { ok: true });
        }
        if (url.pathname === '/api/demo/reset' && request.method === 'POST') {
          if (!local(request)) throw new HttpError(404, 'Not found');
          const guests = [...store.demoGuests], zh = store.setting(session.uid, 'language') === 'zh-CN';
          await store.reset();
          if (zh) await store.demoInZh();
          // Whoever a demo step brought in is simulated again, so their sign-in ends and the sign-in screen offers the demo's people.
          for (const [token, s] of sessions) if (guests.includes(s.uid)) endSession(token);
          return sendJson(response, 200, { ok: true });
        }
        await store.requestUser.run(session.uid, () => handleApi(request, response, url, store, session, originOf(request)));
        return;
      }
      await serveStatic(response, url.pathname);
    } catch (error) {
      if (response.headersSent) {
        response.end();
        return;
      }
      // An address or a sign-in whose percent signs spell nothing is the caller's mistake.
      const status = error instanceof HttpError ? error.status : error instanceof URIError ? 400 : 500;
      if (status >= 500) console.error(error);
      if (error.retryAfter) response.setHeader('retry-after', error.retryAfter);
      sendJson(response, status, error.body ?? {
        error: status >= 500 ? 'Internal server error' : error.message,
      });
    }
  });

  server.store = store;
  server.loginKeys = loginKeys;
  return server;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const phoneCode = process.argv.includes('--phone') && randomBytes(5).toString('hex'); // short enough to type
  const host = process.env.HOST || (phoneCode ? '0.0.0.0' : '127.0.0.1');
  const directory = resolve(process.env.WEYUNA_DATA_DIR || join(root, 'data'));
  const server = await createApp({ dataFile: join(directory, 'weyuna-state.json'),
    demo: process.argv.includes('--demo'), phoneCode, demoAutoLogin: process.env.WEYUNA_DEMO_AUTO_LOGIN, publicUrl: process.env.WEYUNA_PUBLIC_URL, log: console.log });
  server.listen(port, host, async () => {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    for (const [uid, key] of Object.entries(server.loginKeys)) {
      await writeFile(join(directory, `${uid}-${server.address().port}.key`), key, { mode: 0o600 });
    }
    console.log(`Weyuna is available at ${process.env.WEYUNA_PUBLIC_URL || `http://${phoneCode ? '127.0.0.1' : host}:${port}`}`);
    if (phoneCode) {
      for (const v of Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal)) {
        console.log(`On a phone on the same Wi-Fi, as Mia: http://${v.address}:${port}/api/phone/${phoneCode}`);
      }
      console.log('Whoever has that address is Mia in this demo until you stop it. Use it only on a network you trust.');
    }
    if (process.argv.includes('--demo')) console.log('Demo mode: choose a person on the sign-in screen. Settings can switch people, open the other person in a second window, or reset the demo.');
    else console.log(`Choose your local sign-in file in ${directory} (ava-${server.address().port}.key or mia-${server.address().port}.key).`);
  });
}
