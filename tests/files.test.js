import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { Files, MAX_FILE } from '../src/files.js';
import { createApp } from '../server.js';

// Photos and files are kept outside the messages and served one by one, only to someone who may read their message.
// Ava and Mia share chat-mia; Noah shares only chat-noah with Ava; Alpine Weekend (chat-trip) has Ava, Leo, Sora and Mia.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43), noah: 'n'.repeat(43) };
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('a cabin by the lake')]);

async function fixture(t, dataFile) {
  const store = new Store({ demoReplies: false, dataFile });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = { nobody: (path, method, body, headers) => send(`/api${path}`, method, body, headers) };
  const cookies = {};
  for (const uid of Object.keys(keys)) {
    const cookie = cookies[uid] = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method, body, headers = {}) => send(`/api${path}`, method, body, { cookie, ...headers });
  }
  // A photo sent the way clients sent one before uploads: a data URL inside the message.
  const photo = async (who, chat, name = 'cabin.png', bytes = PNG) => {
    const r = await people[who](`/conversations/${chat}/messages`, 'POST', { attachments: [{ name, url: `data:image/png;base64,${bytes.toString('base64')}` }] });
    assert.equal(r.status, 201);
    const message = (await r.json()).message;
    return { message, file: message.attachments[0], path: message.attachments[0].url.slice(4) };
  };
  // As the app sends a file now: its raw bytes first, then a message that names it.
  const upload = async (who, chat, bytes, { type = 'image/png', name = 'cabin.png' } = {}) => {
    const r = await fetch(`${base}/api/conversations/${chat}/files`, { method: 'POST', body: bytes,
      headers: { ...(who && { cookie: cookies[who] }), 'content-type': type, 'x-file-name': encodeURIComponent(name) } });
    return { status: r.status, body: await r.json() };
  };
  const sendIds = async (who, chat, ids) => {
    const r = await people[who](`/conversations/${chat}/messages`, 'POST', { attachments: ids.map((id) => ({ id })) });
    return { status: r.status, message: (await r.json()).message };
  };
  return { server, store, base, send, photo, upload, sendIds, cookies, ...people };
}

// A stored file put straight into the state, on a message no person can send files to (a turn, a private note).
async function inject(store, message) {
  const id = randomUUID();
  await store.files.put(id, PNG);
  message.attachments = [{ id, name: 'plan.png', type: 'image/png', size: PNG.length, kind: 'upload', stored: true }];
  return `/messages/${message.id}/files/${id}`;
}

test('a member gets the bytes with safe headers, a range, and a 304 while the file is unchanged; others get nothing', async (t) => {
  const f = await fixture(t);
  const { message, file, path } = await f.photo('mia', 'chat-mia');
  assert.equal(file.url, `/api/messages/${message.id}/files/${file.id}`);
  assert.deepEqual([file.type, file.size, file.stored], ['image/png', PNG.length, true]);

  const r = await f.ava(path);
  assert.equal(r.status, 200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  assert.equal(r.headers.get('content-disposition'), "inline; filename*=UTF-8''cabin.png");
  assert.equal(r.headers.get('cache-control'), 'private, no-cache');
  assert.equal(r.headers.get('etag'), `"${file.id}"`);
  assert.equal(r.headers.get('accept-ranges'), 'bytes');

  const part = await f.ava(path, 'GET', undefined, { range: 'bytes=8-12' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 8-12/${PNG.length}`);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), PNG.subarray(8, 13));
  assert.equal((await f.ava(path, 'GET', undefined, { range: 'bytes=-4' }).then((v) => v.arrayBuffer())).byteLength, 4);
  assert.equal((await f.ava(path, 'GET', undefined, { range: `bytes=${PNG.length}-` })).status, 416);
  assert.equal((await f.ava(path, 'GET', undefined, { 'if-none-match': `"${file.id}"` })).status, 304);

  assert.equal((await f.nobody(path)).status, 401);
  // An agent's token is for the agent API; it never opens a person's routes.
  assert.equal((await f.nobody(path, 'GET', undefined, { authorization: `Bearer ${'x'.repeat(43)}` })).status, 403);
  // Noah is signed in but not in this chat, and his revalidation is refused like a first request.
  assert.equal((await f.noah(path)).status, 404);
  assert.equal((await f.noah(path, 'GET', undefined, { 'if-none-match': `"${file.id}"` })).status, 404);
});

test('a file is reached only through its own message: another message, another chat, or a made-up path is 404', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-files-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const f = await fixture(t, join(dir, 'weyuna-state.json'));
  const mine = await f.photo('mia', 'chat-mia');
  const other = await f.photo('ava', 'chat-noah');
  const text = (await (await f.ava('/conversations/chat-mia/messages', 'POST', { text: 'Nice' })).json()).message;
  // Ava can read both messages, but each file only through the message that lists it.
  assert.equal((await f.ava(`/messages/${text.id}/files/${mine.file.id}`)).status, 404);
  assert.equal((await f.ava(`/messages/${mine.message.id}/files/${other.file.id}`)).status, 404);
  assert.equal((await f.mia(other.path)).status, 404);
  for (const id of ['../weyuna-state.json', '%2e%2e%2fweyuna-state.json', '..%2Fweyuna-state.json', '%2Fetc%2Fpasswd', `${mine.file.id}%00`,
    `${mine.file.id}.png`, 'a-preview']) {
    assert.equal((await f.mia(`/messages/${mine.message.id}/files/${id}`)).status, 404, id);
  }
  assert.equal((await f.mia(`/messages/${mine.message.id}/files/%E0%A4%A`)).status, 400, 'percent signs that spell nothing');
  assert.equal((await f.mia(`/messages/..%2F..%2Fweyuna-state.json/files/${mine.file.id}`)).status, 404);
  // The store itself never turns anything but its own IDs into a path.
  const files = new Files(join(dir, 'files'));
  assert.equal(await files.size('../weyuna-state.json'), null);
  await assert.rejects(files.put('../escape', PNG));
  assert.deepEqual((await readdir(dir)).sort(), ['files', 'weyuna-state.json']);
});

test('a strange file name is only display text, and the header stays well formed', async (t) => {
  const f = await fixture(t);
  for (const name of ['../../x', 'a\r\nset-cookie: x=1.png', 'say "hi" \'there\'.png', '照片 (1).png']) {
    const { file, path } = await f.photo('mia', 'chat-mia', name);
    assert.equal(file.name, name.trim());
    const r = await f.ava(path);
    assert.equal(r.status, 200, name);
    assert.match(r.headers.get('content-disposition'), /^inline; filename\*=UTF-8''[A-Za-z0-9%._~!-]+$/, name);
    assert.equal(decodeURIComponent(r.headers.get('content-disposition').split("''")[1]), name.trim());
    assert.equal(r.headers.get('set-cookie'), null);
  }
});

test('no snapshot, event or state file carries a photo; the client gets its URL', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-files-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const f = await fixture(t, join(dir, 'weyuna-state.json'));
  const { file } = await f.photo('mia', 'chat-mia');
  const snapshot = await (await f.ava('/bootstrap')).text();
  assert.ok(!snapshot.includes('data:') && snapshot.includes(file.url));
  await f.store.writeQueue;
  const saved = await readFile(join(dir, 'weyuna-state.json'), 'utf8');
  assert.ok(!saved.includes('data:') && !saved.includes(file.url) && saved.includes(file.id));
  assert.deepEqual(await readFile(join(dir, 'files', file.id)), PNG);
});

test('a turn of a hidden talk: its parties read its file, others and a party who stops get 404', async (t) => {
  const f = await fixture(t);
  await f.sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' })).status, 200);
  const muse = (await (await f.leo('/agents', 'POST', { action: 'rotate', uid: 'leo/muse' })).json()).token;
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  for (const who of ['leo', 'mia', 'sora']) await f[who]('/settings', 'PATCH', { agentTalks: 'now' });
  const call = await f.send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'request_talk', arguments: { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Ski hire' } } },
  { accept: 'application/json, text/event-stream', authorization: `Bearer ${muse}` });
  const talk = (await call.json()).result.structuredContent.negotiation;
  const said = await f.send('/api/agent/v1/conversations/chat-trip/messages', 'POST', { text: 'Leo hires skis.', clientMessageId: 'ski-1', negotiationId: talk.id },
    { authorization: `Bearer ${muse}` });
  const turnId = (await said.json()).message.id, turn = f.store.state.messages.find((m) => m.id === turnId);
  const path = await inject(f.store, turn);
  for (const who of ['leo', 'mia', 'sora']) assert.equal((await f[who](path)).status, 200, who);
  for (const who of ['ava', 'noah']) assert.equal((await f[who](path)).status, 404, who);
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${talk.id}`, 'PATCH', { action: 'stop' })).status, 200);
  assert.equal((await f.sora(path)).status, 404);
  for (const who of ['leo', 'mia']) assert.equal((await f[who](path)).status, 200, who);
});

test('a private note\'s file is for its owner only', async (t) => {
  const f = await fixture(t);
  const note = { id: randomUUID(), conversationId: 'chat-mia', senderId: 'mia/dots', privateTo: 'mia', text: 'Only for you', mentions: [],
    reactions: [], createdAt: new Date().toISOString(), status: 'delivered', seq: 1 };
  f.store.state.messages.push(note);
  const path = await inject(f.store, note);
  assert.equal((await f.mia(path)).status, 200);
  assert.equal((await f.ava(path)).status, 404);
});

test('search finds a message by its file\'s name, only for those who may read it; not by a voice note\'s name', async (t) => {
  const f = await fixture(t);
  const found = async (who, q) => (await (await f[who](`/search?q=${encodeURIComponent(q)}`)).json()).messages.map((m) => m.id);
  const pdf = await f.upload('mia', 'chat-mia', Buffer.from('%PDF-1.4 budget'), { type: 'application/pdf', name: 'Budget 2027.pdf' });
  const { message } = await f.sendIds('mia', 'chat-mia', [pdf.body.id]);
  for (const who of ['mia', 'ava']) assert.deepEqual(await found(who, 'budget'), [message.id], who);
  assert.deepEqual(await found('noah', 'budget'), []);
  // A private note and a hidden talk's turn: their files are found only by whoever may read them.
  const note = { id: randomUUID(), conversationId: 'chat-mia', senderId: 'mia/dots', privateTo: 'mia', text: '', mentions: [],
    reactions: [], createdAt: new Date().toISOString(), status: 'delivered', seq: 1 };
  f.store.state.messages.push(note);
  await inject(f.store, note);
  note.attachments[0].name = 'Ledger.png';
  assert.deepEqual(await found('mia', 'ledger'), [note.id]);
  assert.deepEqual(await found('ava', 'ledger'), []);
  await f.sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' })).status, 200);
  const muse = (await (await f.leo('/agents', 'POST', { action: 'rotate', uid: 'leo/muse' })).json()).token;
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  for (const who of ['leo', 'mia', 'sora']) await f[who]('/settings', 'PATCH', { agentTalks: 'now' });
  const call = await f.send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'request_talk', arguments: { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Ski hire' } } },
  { accept: 'application/json, text/event-stream', authorization: `Bearer ${muse}` });
  const talk = (await call.json()).result.structuredContent.negotiation;
  const said = await f.send('/api/agent/v1/conversations/chat-trip/messages', 'POST', { text: 'Leo hires skis.', clientMessageId: 'ski-1', negotiationId: talk.id },
    { authorization: `Bearer ${muse}` });
  const turnId = (await said.json()).message.id, turn = f.store.state.messages.find((m) => m.id === turnId);
  await inject(f.store, turn);
  turn.attachments[0].name = 'Ski quote.png';
  for (const who of ['leo', 'mia', 'sora']) assert.deepEqual(await found(who, 'ski quote'), [turnId], who);
  assert.deepEqual(await found('ava', 'ski quote'), []);
  // A voice note is named by the app; its name is not something anyone searches for.
  const webm = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.from('voice')]);
  const voice = await f.upload('mia', 'chat-mia', webm, { type: 'audio/webm', name: 'Voice message 00:03.webm' });
  assert.equal((await f.sendIds('mia', 'chat-mia', [voice.body.id])).status, 201);
  assert.deepEqual(await found('ava', 'voice message'), []);
  // An audio file someone chose keeps its own name, and is found by it.
  const song = await f.upload('mia', 'chat-mia', webm, { type: 'audio/webm', name: 'Lullaby.webm' });
  const { message: sent } = await f.sendIds('mia', 'chat-mia', [song.body.id]);
  assert.deepEqual(await found('ava', 'lullaby'), [sent.id]);
});

test('deleting a message removes its file; a forwarded copy has its own and outlives the original', async (t) => {
  const f = await fixture(t);
  const { message, file, path } = await f.photo('mia', 'chat-mia');
  const copy = (await (await f.mia(`/messages/${message.id}/forward`, 'POST', { conversationId: 'chat-trip' })).json()).message;
  const copied = copy.attachments[0];
  assert.notEqual(copied.id, file.id);
  assert.equal(await f.store.files.size(copied.id), PNG.length);
  assert.equal((await f.mia(`/messages/${message.id}`, 'DELETE')).status, 200);
  assert.equal((await f.mia(path)).status, 404);
  assert.equal(await f.store.files.size(file.id), null);
  const r = await f.leo(copied.url.slice(4));
  assert.equal(r.status, 200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);
  // An agent's message its owner takes back loses its file too.
  const said = await f.store.requestUser.run('mia', () => f.store.sendMessage('chat-mia', { text: 'From dots' }));
  const byDots = Object.assign(f.store.state.messages.find((m) => m.id === said.id), { senderId: 'mia/dots' });
  const id = (await inject(f.store, byDots)).split('/').pop();
  assert.equal((await f.mia(`/messages/${said.id}`, 'DELETE')).status, 200);
  assert.equal(byDots.retractedBy, 'mia');
  assert.equal(await f.store.files.size(id), null);
});

test('a demo reset removes every file', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-files-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const f = await fixture(t, join(dir, 'weyuna-state.json'));
  const { file } = await f.photo('mia', 'chat-mia');
  assert.deepEqual(await readdir(join(dir, 'files')), [file.id]);
  await f.store.reset();
  assert.ok(!(await readdir(dir)).includes('files'));
  assert.equal(await f.store.files.size(file.id), null);
});

test('an upload is raw bytes typed by the server, sent once by its uploader in its chat, and served to the chat', async (t) => {
  const f = await fixture(t);
  const up = await f.upload('mia', 'chat-mia', PNG, { type: 'application/pdf', name: 'lake.png' });
  assert.equal(up.status, 201);
  assert.deepEqual([up.body.name, up.body.type, up.body.size], ['lake.png', 'image/png', PNG.length]);
  // Not Ava's to send, nor for another chat.
  assert.equal((await f.sendIds('ava', 'chat-mia', [up.body.id])).status, 400);
  assert.equal((await f.sendIds('mia', 'chat-trip', [up.body.id])).status, 400);
  assert.equal((await f.sendIds('mia', 'chat-mia', [up.body.id, up.body.id])).status, 400);
  const sent = await f.sendIds('mia', 'chat-mia', [up.body.id]);
  assert.equal(sent.status, 201);
  assert.equal((await f.sendIds('mia', 'chat-mia', [up.body.id])).status, 400, 'used once');
  const r = await f.ava(sent.message.attachments[0].url.slice(4));
  assert.equal(r.status, 200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);
  assert.equal((await f.noah(sent.message.attachments[0].url.slice(4))).status, 404);
  // Only members upload, only people, only signed in.
  assert.equal((await f.upload('noah', 'chat-mia', PNG)).status, 404);
  assert.equal((await f.upload(null, 'chat-mia', PNG)).status, 401);
  const agent = await fetch(`${f.base}/api/conversations/chat-mia/files`, { method: 'POST', body: PNG, headers: { authorization: `Bearer ${'x'.repeat(43)}` } });
  assert.equal(agent.status, 403);
  assert.equal((await f.upload('mia', 'chat-mia', Buffer.alloc(0))).status, 400);
});

test('an upload over 10 MB is refused while it is read, whether or not it says its length', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.upload('mia', 'chat-mia', Buffer.alloc(MAX_FILE + 1))).status, 413);
  // Sent in chunks with no length, as if it never ended: reading stops past the limit and the connection closes.
  let sent = 0, read = 0;
  f.server.on('request', (request) => request.headers['transfer-encoding'] && request.socket.on('close', () => { read = request.socket.bytesRead; }));
  const body = new ReadableStream({ pull(controller) {
    if (sent > 20 * MAX_FILE) return controller.close();
    sent += 65_536;
    controller.enqueue(new Uint8Array(65_536));
  } });
  const r = await fetch(`${f.base}/api/conversations/chat-mia/files`, { method: 'POST', body, duplex: 'half',
    headers: { cookie: f.cookies.mia, 'content-type': 'application/pdf', 'x-file-name': 'big.pdf' } }).catch(() => null);
  // The client may see the 413 or only the closed connection, depending on how far its sending got.
  assert.ok(!r || r.status === 413);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(read > MAX_FILE && read < 2 * MAX_FILE, `the server read ${read} bytes`);
  assert.equal(f.store.pending.size, 0);
  assert.equal((await f.upload('mia', 'chat-mia', Buffer.alloc(MAX_FILE, 1), { type: 'application/pdf', name: 'big.pdf' })).status, 201);
});

test('markup and script are only ever downloads, whatever they claim', async (t) => {
  const f = await fixture(t);
  for (const [name, type, bytes] of [['x.png', 'image/png', '<html><script>alert(1)</script></html>'],
    ['x.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'],
    ['x.js', 'application/javascript', 'alert(1)'], ['x.html', 'text/html', '<script>alert(1)</script>']]) {
    const up = await f.upload('mia', 'chat-mia', Buffer.from(bytes), { type, name });
    assert.equal(up.body.type, 'application/octet-stream', name);
    const sent = await f.sendIds('mia', 'chat-mia', [up.body.id]);
    const r = await f.ava(sent.message.attachments[0].url.slice(4));
    assert.equal(r.headers.get('content-type'), 'application/octet-stream', name);
    assert.match(r.headers.get('content-disposition'), /^attachment; /, name);
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  }
  // Text files keep their type and are downloads too; a voice note is audio, shown inline.
  const text = await f.upload('mia', 'chat-mia', Buffer.from('# Cabin'), { type: 'text/markdown', name: 'plan.md' });
  assert.equal(text.body.type, 'text/markdown');
  const voice = await f.upload('mia', 'chat-mia', Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(40)]), { type: 'audio/webm;codecs=opus', name: 'Voice message 0:03.webm' });
  assert.equal(voice.body.type, 'audio/webm');
});

test('a person has at most 10 uploads waiting; each waits an hour, then it is gone', async (t) => {
  const f = await fixture(t);
  const ids = [];
  for (let i = 0; i < 10; i++) ids.push((await f.upload('mia', 'chat-mia', PNG)).body.id);
  assert.equal((await f.upload('mia', 'chat-mia', PNG)).status, 429);
  assert.equal((await f.upload('ava', 'chat-mia', PNG)).status, 201, 'the cap is per person');
  assert.equal((await f.sendIds('mia', 'chat-mia', [ids[0]])).status, 201);
  assert.equal((await f.upload('mia', 'chat-mia', PNG)).status, 201, 'sending frees a place');
  f.store.prunePending(Date.now() + 60 * 60_000 + 1);
  assert.equal(f.store.pending.size, 0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await f.store.files.size(ids[1]), null);
  assert.equal((await f.sendIds('mia', 'chat-mia', [ids[1]])).status, 400);
});

test('an upload taken back before it is sent frees its place at once; nobody drops another person\'s, or a file a message carries', async (t) => {
  const f = await fixture(t);
  const drop = (who, chat, id) => f[who](`/conversations/${chat}/files/${id}`, 'DELETE');
  const ids = [];
  for (let i = 0; i < 10; i++) ids.push((await f.upload('mia', 'chat-mia', PNG)).body.id);
  assert.equal((await f.upload('mia', 'chat-mia', PNG)).status, 429);
  // Not someone else's, not through another chat of mine, not from outside the chat: each answers as if there were nothing.
  assert.equal((await drop('ava', 'chat-mia', ids[0])).status, 204);
  assert.equal((await drop('mia', 'chat-trip', ids[0])).status, 204);
  assert.equal((await drop('noah', 'chat-mia', ids[0])).status, 404);
  assert.equal((await drop('nobody', 'chat-mia', ids[0])).status, 401);
  assert.equal(f.store.pending.size, 10);
  assert.equal((await f.upload('mia', 'chat-mia', PNG)).status, 429);
  // My own: the place is back, the bytes are gone, and the ID can no longer be sent.
  const gone = await drop('mia', 'chat-mia', ids[0]);
  assert.equal(gone.status, 204);
  assert.equal(await gone.text(), '');
  assert.equal(await f.store.files.size(ids[0]), null);
  assert.equal((await f.sendIds('mia', 'chat-mia', [ids[0]])).status, 400);
  assert.equal((await f.upload('mia', 'chat-mia', PNG)).status, 201);
  assert.equal((await drop('mia', 'chat-mia', ids[0])).status, 204, 'dropping it twice is the same answer');
  // A file a message carries is not an upload any more: the same request leaves it where it is.
  const sent = await f.sendIds('mia', 'chat-mia', [ids[1]]);
  assert.equal(sent.status, 201);
  assert.equal((await drop('mia', 'chat-mia', ids[1])).status, 204);
  assert.equal((await f.ava(sent.message.attachments[0].url.slice(4))).status, 200);
});

test('an uploaded name is display text: control characters go, a path stays a name', async (t) => {
  const f = await fixture(t);
  const up = await f.upload('mia', 'chat-mia', PNG, { name: '../../x\r\nset-cookie: a=1.png' });
  assert.equal(up.body.name, '../../xset-cookie: a=1.png');
  const sent = await f.sendIds('mia', 'chat-mia', [up.body.id]);
  const r = await f.ava(sent.message.attachments[0].url.slice(4));
  assert.equal(r.headers.get('set-cookie'), null);
  assert.equal(decodeURIComponent(r.headers.get('content-disposition').split("''")[1]), '../../xset-cookie: a=1.png');
});
