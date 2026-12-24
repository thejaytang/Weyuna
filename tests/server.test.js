import assert from 'node:assert/strict';
import { get } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrotliDecompress } from 'node:zlib';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';
import { Store } from './world.js';

let directory;
let server;
let baseUrl;
let cookie;

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (cookie && !headers.has('cookie')) headers.set('cookie', cookie);
  if (options.body && typeof options.body !== 'string') {
    headers.set('content-type', 'application/json');
    options.body = JSON.stringify(options.body);
  }
  return fetch(`${baseUrl}${path}`, { ...options, headers });
}

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'weyuna-test-'));
  server = await createApp({ store: new Store({ dataFile: join(directory, 'state.json'), demoReplies: false }) });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
  const login = await request('/api/login', { method: 'POST', body: { key: server.loginKeys.ava } });
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await rm(directory, { recursive: true, force: true, maxRetries: 9 });
});

test('health says which mode the server runs in', async () => {
  assert.deepEqual(await (await request('/api/health')).json(), { ok: true, mode: 'standard', agentApi: 'v1' });
});

test('serves the app shell and complete demo bootstrap data', async () => {
  const page = await request('/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="app-shell"/);

  const response = await request('/api/bootstrap');
  assert.equal(response.status, 200);
  const state = await response.json();
  assert.equal(state.currentUserId, 'ava');
  assert.ok(state.users.length >= 5);
  assert.deepEqual([...new Set(state.conversations.map((conversation) => conversation.type))].sort(), ['direct', 'group']);
  assert.ok(state.messages.length >= 15);
});

test('ships an installable app: manifest, icons and service worker; pages frame only inside Weyuna', async () => {
  const manifest = await request('/manifest.webmanifest');
  assert.equal(manifest.headers.get('content-type'), 'application/manifest+json');
  const { icons, display, start_url: start } = await manifest.json();
  assert.deepEqual([display, start], ['standalone', '/']);
  assert.ok(icons.some((i) => i.purpose === 'maskable') && icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  for (const icon of icons.filter((i) => i.type === 'image/png')) {
    const png = Buffer.from(await (await request(icon.src)).arrayBuffer());
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, icon.src); // width and height from the PNG header
  }
  const worker = await request('/sw.js');
  assert.deepEqual([worker.status, worker.headers.get('cache-control')], [200, 'no-cache']);
  assert.match(await worker.text(), /\/api/);
  const page = await request('/');
  assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(await page.text(), /rel="manifest"/);
  assert.equal((await request('/assets/apple-touch-icon.png')).status, 200);
});

// The worker answers only the app shell: a private file under /api/ ending in .png must go to the network every time.
test('an address no file can have is not found, or refused, rather than an error in the log', async () => {
  for (const path of ['/nothing.js', '/app.js/more', '/%00', `/${'a'.repeat(300)}`]) assert.equal((await fetch(baseUrl + path)).status, 404, path);
  const { hostname, port } = new URL(baseUrl);
  const status = await new Promise((done, failed) => get({ hostname, port, path: '//' }, (r) => { r.resume(); done(r.statusCode); }).on('error', failed));
  assert.equal(status, 400);
});

test('what is sent is compressed for those who take it, and the app is not sent again until it changes', async () => {
  const { hostname, port } = new URL(baseUrl);
  const raw = (path, headers = {}) => new Promise((done, failed) => get({ hostname, port, path, headers, agent: false }, done).on('error', failed));
  const plain = await raw('/app.js'), small = await raw('/app.js', { 'accept-encoding': 'gzip' });
  plain.resume(); small.resume();
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.equal(small.headers['content-encoding'], 'gzip');
  assert.ok(small.headers['content-length'] < plain.headers['content-length'] / 3);
  const again = await raw('/app.js', { 'if-none-match': small.headers.etag });
  again.resume();
  assert.equal(again.statusCode, 304);

  const stream = await raw('/api/events', { cookie, 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(stream.headers['content-encoding'], 'br');
  let bytes = 0, text = '';
  stream.on('data', (part) => { bytes += part.length; });
  stream.pipe(createBrotliDecompress()).on('data', (part) => { text += part; }).on('error', () => {});
  const says = async (word) => { for (let i = 0; i < 100 && !text.includes(word); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(text.includes(word), word); };
  const conversationId = (await (await request('/api/bootstrap')).json()).conversations[0].id;
  const say = (word) => request(`/api/conversations/${conversationId}/messages`, { method: 'POST', body: { text: word } });
  await say('first-over-br'); await says('first-over-br');
  const before = bytes;
  await say('second-over-br'); await says('second-over-br');
  assert.ok(bytes - before < 1000, `${bytes - before} bytes for one more message`);
  stream.destroy();
  // Not for who refuses it, nor for Safari's engine, which keeps what it got until more comes.
  const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  for (const [headers, coding] of [[{ 'accept-encoding': 'gzip, br;q=0' }, undefined], [{ 'accept-encoding': 'br', 'user-agent': safari }, undefined], [{ 'accept-encoding': 'br', 'user-agent': chrome }, 'br']]) {
    const other = await raw('/api/events', { cookie, ...headers });
    assert.equal(other.headers['content-encoding'], coding, JSON.stringify(headers));
    other.destroy();
  }
});

test('a stream that is not read outlives its sign-in without stopping the server', async () => {
  const { hostname, port } = new URL(baseUrl);
  const signedIn = await fetch(`${baseUrl}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: server.loginKeys.ava }) });
  const session = { cookie: signedIn.headers.get('set-cookie').split(';')[0] };
  const stream = await new Promise((done, failed) => get({ hostname, port, path: '/api/events', headers: session, agent: false }, done).on('error', failed));
  stream.on('error', () => {});
  stream.pause();
  const conversationId = (await (await request('/api/bootstrap')).json()).conversations[0].id;
  const say = () => request(`/api/conversations/${conversationId}/messages`, { method: 'POST', body: { text: 'x'.repeat(3900) } });
  for (let i = 0; i < 60; i++) assert.equal((await say()).status, 201); // more than the connection holds
  assert.equal((await fetch(`${baseUrl}/api/logout`, { method: 'POST', headers: session })).status, 200);
  assert.equal((await say()).status, 201);
  assert.equal((await request('/api/bootstrap')).status, 200);
  stream.destroy();
});

test('the service worker never caches anything under /api/', async () => {
  const { runInNewContext } = await import('node:vm');
  const listeners = {};
  const self = { addEventListener: (type, fn) => { listeners[type] = fn; } };
  runInNewContext(await (await request('/sw.js')).text(), { self, URL, location: { origin: 'http://x' }, caches: {}, fetch: () => new Promise(() => {}), setTimeout: () => {} });
  const answers = (path) => {
    let answered = false;
    listeners.fetch({ request: { method: 'GET', url: `http://x${path}` }, respondWith: () => { answered = true; } });
    return answered;
  };
  assert.deepEqual(['/app.js', '/', '/assets/mark.svg'].map(answers), [true, true, true]);
  assert.deepEqual(['/api/messages/m/files/f.png', '/api/bootstrap', '/api/x.js', '/api/a.svg'].map(answers), [false, false, false, false]);
});

test('the service worker opens Weyuna from what it kept when the computer it runs on sleeps, is off, or a proxy answers for it', async () => {
  const { runInNewContext } = await import('node:vm');
  const listeners = {}, waits = [], cache = new Map([['/', 'kept']]);
  let net = null;
  const caches = { match: async (key) => cache.get(key), open: async () => ({ put: (key, v) => cache.set(key, v) }) };
  runInNewContext(await (await request('/sw.js')).text(), { self: { addEventListener: (type, fn) => { listeners[type] = fn; } }, URL, location: { origin: 'http://x' }, caches, fetch: () => net,
    Response: { error: () => 'the browser says so' }, setTimeout: (fn, ms) => { waits.push([fn, ms]); } });
  const open = (path) => { let answer; listeners.fetch({ request: { method: 'GET', url: `http://x${path}` }, respondWith: (v) => { answer = v; } }); return answer; };
  const comes = (status) => Promise.resolve({ ok: status === 200, status, clone: () => `new ${status}` });
  net = new Promise(() => {}); // asleep: not a word
  const asleep = open('/');
  assert.equal(waits[0][1], 4000);
  waits[0][0]();
  assert.equal(await asleep, 'kept');
  open('/');
  assert.equal(waits[1][1], 0); // it is not waited for a second time
  net = Promise.reject(new TypeError('refused'));
  assert.deepEqual([await open('/'), await open('/other.js')], ['kept', 'the browser says so']);
  net = comes(502);
  assert.equal(await open('/'), 'kept');
  net = comes(200);
  assert.equal((await open('/')).status, 200);
  await new Promise(setImmediate);
  assert.equal(cache.get('/'), 'new 200');
  open('/');
  assert.equal(waits.at(-1)[1], 4000); // awake again
});

test('what a page posts is done once, however often it is sent, and by another name again', async () => {
  const post = (path, body, name) => request(path, { method: 'POST', body, headers: name && { 'x-weyuna-once': name } }), read = async (r) => [r.status, await r.json()];
  const { message } = await (await post('/api/conversations/chat-mia/messages', { text: 'Seen this?' })).json(), copies = async () => (await (await request('/api/bootstrap')).json()).messages.filter((m) => m.forwardedFrom?.messageId === message.id).length;
  const forward = (name) => post(`/api/messages/${message.id}/forward`, { conversationId: 'chat-studio' }, name), [one, two] = await Promise.all([forward('a'), forward('a')]);
  assert.deepEqual([await read(two), await copies()], [await read(one), 1]);
  assert.deepEqual([(await forward('a')).status, await copies()], [one.status, 1]);
  await forward('b');
  await forward();
  assert.equal(await copies(), 3);
  // What was refused may be tried again.
  const group = (title) => post('/api/conversations', { type: 'group', title }, 'g');
  assert.deepEqual([(await group('')).status, (await group('Saturday')).status], [400, 201]);
  // A face stays on at the second tap, and goes when that is meant.
  const faces = async (on) => (await (await post(`/api/messages/${message.id}/reactions`, { emoji: '👍', on })).json()).message.reactions.map((v) => v.userIds.length);
  assert.deepEqual([await faces(true), await faces(true), await faces(false), await faces(false), await faces(), await faces()], [[1], [1], [], [], [1], []]);
});

test('no page gets files of two versions, and what is kept is replaced all at once', async () => {
  const { runInNewContext } = await import('node:vm');
  const of = (version, name) => ({ ok: true, status: 200, name, headers: { get: () => version }, clone() { return this; } }), listeners = {}, waits = [], whole = [];
  const cache = new Map(['/', '/app.js', '/chat-view.js'].map((v) => [v, of('one', v)])), net = {};
  const caches = { match: async (key) => cache.get(key), open: async () => ({ put: async (key, v) => cache.set(key, v), addAll: async (list) => whole.push(list) }) };
  runInNewContext(await (await request('/sw.js')).text(), { self: { addEventListener: (type, fn) => { listeners[type] = fn; } }, URL, location: { origin: 'http://x' }, caches, fetch: ({ url }) => net[new URL(url).pathname],
    Response: { error: () => 'failed' }, setTimeout: (fn, ms) => { waits.push([fn, ms]); } });
  const asks = (path, page) => { let answer; listeners.fetch({ request: { method: 'GET', url: `http://x${path}`, mode: path === '/' ? 'navigate' : 'cors' }, ...(path === '/' ? { resultingClientId: page } : { clientId: page }), respondWith: (v) => { answer = v; } }); return answer; }, settled = () => new Promise(setImmediate);
  // A page of a new version: what it needs is waited for, however late, rather than taken from the old one.
  net['/'] = Promise.resolve(of('two', '/'));
  assert.equal((await asks('/', 'new')).name, '/');
  await settled();
  assert.deepEqual([whole.length, whole[0].includes('/chat-view.js'), cache.get('/').headers.get()], [1, true, 'one']);
  let comes;
  net['/chat-view.js'] = new Promise((done) => { comes = done; });
  const late = asks('/chat-view.js', 'new');
  waits.at(-1)[0]();
  await settled();
  comes(of('two', 'came late'));
  assert.equal((await late).name, 'came late');
  net['/app.js'] = Promise.resolve(of('two', 'new app'));
  await asks('/app.js', 'new');
  await settled();
  assert.deepEqual([cache.get('/app.js').name, cache.get('/chat-view.js').name], ['/app.js', '/chat-view.js'], 'no single one takes the place of an old one');
  // One that never comes fails, and the page loads itself once more (public/theme.js).
  net['/chat-view.js'] = Promise.reject(new TypeError('refused'));
  assert.equal(await asks('/chat-view.js', 'new'), 'failed');
  // A page that came from here has all of it from here, also when the line is back by then.
  net['/'] = new Promise(() => {});
  const old = asks('/', 'old');
  waits.at(-1)[0]();
  assert.equal((await old).headers.get(), 'one');
  assert.deepEqual([(await asks('/app.js', 'old')).headers.get(), (await asks('/chat-view.js', 'old')).headers.get()], ['one', 'one']);
  assert.match((await request('/app.js')).headers.get('x-weyuna-app'), /^[\w-]{8}$/);
});

test('a page that got only part of the app loads itself once more, later each time, and never one that runs', async () => {
  const { runInNewContext } = await import('node:vm'), kept = new Map(), later = [], listeners = {}, store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
  const window = {}, code = await (await request('/theme.js')).text(), script = { tagName: 'SCRIPT' }, load = () => runInNewContext(code, { window, SyntaxError, addEventListener: (type, fn) => { listeners[type] = fn; }, localStorage: store, sessionStorage: store, location: { reload() {} }, matchMedia: () => ({}),
    document: { documentElement: { dataset: {} }, querySelector: () => null, getElementById: () => ({}) }, setTimeout: (_, ms) => later.push(ms) });
  for (let i = 0; i < 7; i++) { load(); listeners.error(i % 2 ? { target: script } : { target: window, error: new SyntaxError('no export of that name') }); }
  assert.deepEqual(later, [2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
  listeners.error({ target: window, error: new Error('something in the app itself') });
  window.started = true;
  listeners.error({ target: script });
  assert.equal(later.length, 7);
});

test('creates, edits, reacts to, saves, and deletes an owned message', async () => {
  const createdResponse = await request('/api/conversations/chat-mia/messages', {
    method: 'POST',
    body: {
      text: 'A test message',
      attachments: [
        {
          name: 'pixel.png',
          type: 'image/png',
          size: 8,
          url: 'data:image/png;base64,iVBORw0KGgo=',
        },
      ],
    },
  });
  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).message;
  assert.equal(created.attachments[0].name, 'pixel.png');

  const editResponse = await request(`/api/messages/${created.id}`, {
    method: 'PATCH',
    body: { text: 'An edited test message' },
  });
  assert.equal(editResponse.status, 200);
  assert.equal((await editResponse.json()).message.text, 'An edited test message');

  const reactionResponse = await request(`/api/messages/${created.id}/reactions`, {
    method: 'POST',
    body: { emoji: '👍' },
  });
  assert.equal(reactionResponse.status, 200);
  assert.deepEqual((await reactionResponse.json()).message.reactions[0].userIds, ['ava']);

  const deleteResponse = await request(`/api/messages/${created.id}`, { method: 'DELETE' });
  assert.equal(deleteResponse.status, 200);
  const snapshot = await request('/api/bootstrap').then((response) => response.json());
  assert.equal(snapshot.messages.find((message) => message.id === created.id).deleted, true);
});

test('validates message input and ownership rules', async () => {
  const blank = await request('/api/conversations/chat-mia/messages', {
    method: 'POST',
    body: { text: '   ' },
  });
  assert.equal(blank.status, 400);
  assert.equal((await blank.json()).error, 'Message text or an attachment is required');

  const foreign = await request('/api/messages/m-mia-1', {
    method: 'PATCH',
    body: { text: 'Not allowed' },
  });
  assert.equal(foreign.status, 403);
});

test('forwards live messages while rejecting deleted sources', async () => {
  const forwardResponse = await request('/api/messages/m-mia-1/forward', {
    method: 'POST',
    body: { conversationId: 'chat-noah' },
  });
  assert.equal(forwardResponse.status, 201);
  const forwarded = (await forwardResponse.json()).message;
  assert.equal(forwarded.text, 'Morning! I finished the new onboarding flow.');
  assert.equal(forwarded.conversationId, 'chat-noah');
  assert.equal(forwarded.senderId, 'ava');
  assert.equal(forwarded.forwardedFrom.messageId, 'm-mia-1');

  const deleted = await request('/api/conversations/chat-mia/messages', {
    method: 'POST',
    body: { text: 'Forward source deletion test' },
  }).then((response) => response.json());
  await request(`/api/messages/${deleted.message.id}`, { method: 'DELETE' });
  const rejected = await request(`/api/messages/${deleted.message.id}/forward`, {
    method: 'POST',
    body: { conversationId: 'chat-noah' },
  });
  assert.equal(rejected.status, 409);
});

test('creates a group and supports global search', async () => {
  const groupResponse = await request('/api/conversations', {
    method: 'POST',
    body: {
      type: 'group',
      title: 'API Test Group',
      description: 'Created by the integration suite',
      memberIds: ['mia', 'noah'],
    },
  });
  assert.equal(groupResponse.status, 201);
  const group = (await groupResponse.json()).conversation;
  assert.deepEqual(group.memberIds, ['ava', 'mia', 'noah']);

  const searchResponse = await request('/api/search?q=API%20Test');
  assert.equal(searchResponse.status, 200);
  const results = await searchResponse.json();
  assert.equal(results.conversations.length, 1);
});

test('updates profile, settings, and conversation state', async () => {
  const profileResponse = await request('/api/profile', {
    method: 'PATCH',
    body: { name: 'Ava Test', username: 'ava_test', bio: 'Integration test profile' },
  });
  assert.equal(profileResponse.status, 200);
  assert.equal((await profileResponse.json()).user.username, 'ava_test');

  const settingsResponse = await request('/api/settings', {
    method: 'PATCH',
    body: { theme: 'dark', demoReplies: false },
  });
  assert.equal(settingsResponse.status, 200);
  assert.equal((await settingsResponse.json()).settings.theme, 'dark');

  const conversationResponse = await request('/api/conversations/chat-studio', {
    method: 'PATCH',
    body: { read: true, pinned: false, muted: true },
  });
  assert.equal(conversationResponse.status, 200);
  const conversation = (await conversationResponse.json()).conversation;
  assert.equal(conversation.unread, 0);
  assert.equal(conversation.muted, true);
});

test('rejects invalid usernames and JSON', async () => {
  const duplicate = await request('/api/profile', {
    method: 'PATCH',
    body: { username: 'mialaurent' },
  });
  assert.equal(duplicate.status, 409);

  const invalidJson = await request('/api/profile', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: '{"name":',
  });
  assert.equal(invalidJson.status, 400);
});

test('a call nobody answers ends as missed', async () => {
  const startResponse = await request('/api/calls', {
    method: 'POST',
    body: { conversationId: 'chat-mia', type: 'video' },
  });
  assert.equal(startResponse.status, 201);
  const call = (await startResponse.json()).call;
  assert.equal(call.status, 'ringing');
  assert.equal(call.type, 'video');

  const endResponse = await request(`/api/calls/${call.id}/end`, { method: 'POST' });
  assert.equal(endResponse.status, 200);
  assert.equal((await endResponse.json()).call.status, 'missed');
});

test('persists domain state and reloads it after process restart simulation', async () => {
  const dataFile = join(directory, 'reload-state.json');
  const first = new Store({ dataFile, demoReplies: false });
  await first.init();
  const sent = await first.sendMessage('chat-sora', { text: 'Persistent demo message' });
  await first.updateSettings({ language: 'zh-CN' });

  const reloaded = new Store({ dataFile, demoReplies: false });
  await reloaded.init();
  const restored = reloaded
    .snapshot()
    .messages.find((message) => message.id === sent.id);
  assert.equal(restored.text, 'Persistent demo message');
  assert.equal(reloaded.snapshot().settings.language, 'zh-CN');
});
