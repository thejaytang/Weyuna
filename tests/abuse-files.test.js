import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect } from 'node:net';
import { request } from 'node:http';
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { Store } from './world.js';
import { FILE_ID, INLINE } from '../src/files.js';
import { createApp } from '../server.js';

// Someone who should not get through tries the file rules: signed in but not in the chat, in the chat but lying in a header,
// racing two requests, or naming a file that is not theirs. Each attempt says what must happen. tests/files.test.js holds what
// the routes do for people who may; nothing here repeats it.
// Ava and Mia share chat-mia; Noah shares only chat-noah with Ava; Alpine Weekend (chat-trip) has Ava, Leo, Sora and Mia.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43), noah: 'n'.repeat(43) };
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('a cabin by the lake')]);
const DATA_URL = `data:image/png;base64,${PNG.toString('base64')}`;
const OTHER = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('another picture')]);
const MARKUP = Buffer.from('<html><script>alert(1)</script></html>');
const SANDBOX = "default-src 'none'; sandbox";

async function fixture(t, options = {}) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const port = server.address().port, base = `http://127.0.0.1:${port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = {}, cookies = {};
  for (const uid of Object.keys(keys)) {
    const cookie = cookies[uid] = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method, body, headers = {}) => send(`/api${path}`, method, body, { cookie, ...headers });
  }
  const upload = async (who, chat, bytes, { type = 'image/png', name = 'cabin.png', headers = {} } = {}) => {
    const r = await fetch(`${base}/api/conversations/${chat}/files`, { method: 'POST', body: bytes,
      headers: { cookie: cookies[who], 'content-type': type, 'x-file-name': encodeURIComponent(name), ...headers } });
    return { status: r.status, body: await r.json() };
  };
  const sendFiles = async (who, chat, attachments, extra = {}) => {
    const r = await people[who](`/conversations/${chat}/messages`, 'POST', { attachments, ...extra });
    return { status: r.status, message: (await r.json()).message };
  };
  // A file in a message, as the app sends one: uploaded, then named.
  const file = async (who, chat, bytes = PNG, options) => {
    const up = await upload(who, chat, bytes, options), sent = await sendFiles(who, chat, [{ id: up.body.id }]);
    assert.deepEqual([up.status, sent.status], [201, 201]);
    return { message: sent.message, id: up.body.id, type: up.body.type, path: sent.message.attachments[0].url.slice(4) };
  };
  return { server, store, port, base, send, upload, sendFiles, file, cookies, ...people };
}

// Every stored file belongs to exactly one message or waits as someone's upload: nothing is left over, nothing is shared.
function accounted(store) {
  const listed = store.state.messages.flatMap((m) => (m.attachments || []).filter((a) => a.stored).map((a) => a.id));
  assert.deepEqual([...store.files.memory.keys()].sort(), [...listed, ...store.pending.keys()].sort());
}

test('a message carries only a file its sender uploaded to that chat and has not sent: a path, a file already in a message, junk or someone else\'s upload attaches nothing', async (t) => {
  const f = await fixture(t);
  const mine = await f.file('mia', 'chat-mia'), avas = await f.file('ava', 'chat-mia'), waiting = (await f.upload('ava', 'chat-mia', PNG)).body.id;
  const before = f.store.state.messages.length;
  for (const attachment of [{ id: '../weyuna-state.json' }, { id: '/' }, { id: '__proto__' }, { id: 'constructor' }, { id: 'a-preview' },
    { id: mine.id }, { id: avas.id }, { id: waiting }, { id: true }, { id: {} }, { id: [waiting] }, { id: waiting, url: null }, { id: 0 }, {}, 'x', 7, [], null]) {
    assert.equal((await f.sendFiles('mia', 'chat-mia', [attachment], { text: 'Look' })).status, 400, JSON.stringify(attachment));
  }
  assert.equal(f.store.state.messages.length, before);
  // A send refused for one attachment, a quote or a mention uses up none of the others: Mia's own upload still waits and still goes.
  const own = (await f.upload('mia', 'chat-mia', PNG)).body.id;
  for (const body of [{ attachments: [{ id: own }, { id: waiting }] }, { attachments: [{ id: own }, { name: 'x.svg', url: 'data:image/svg+xml;base64,PHN2Zy8+' }] },
    { attachments: [{ id: own }], replyToId: 'no-such-message' }, { attachments: [{ id: own }], mentions: ['noah'] }, { attachments: [{ id: own }], text: 'x'.repeat(4001) },
    { attachments: [{ id: own }, {}, {}, {}, {}, {}] }]) {
    const r = await f.mia('/conversations/chat-mia/messages', 'POST', body);
    assert.ok(r.status >= 400 && r.status < 500, JSON.stringify(body).slice(0, 80));
    assert.ok(f.store.pending.has(own));
  }
  assert.equal((await f.sendFiles('mia', 'chat-mia', [{ id: own }])).status, 201);
  // Behind a data URL an ID counts for nothing: the message gets the URL's own bytes under a new ID, and Ava's upload stays hers.
  const both = await f.sendFiles('mia', 'chat-mia', [{ id: waiting, name: 'mine.png', url: `data:image/png;base64,${OTHER.toString('base64')}` }]);
  assert.equal(both.status, 201);
  assert.notEqual(both.message.attachments[0].id, waiting);
  assert.deepEqual(Buffer.from(await (await f.ava(both.message.attachments[0].url.slice(4))).arrayBuffer()), OTHER);
  assert.equal((await f.sendFiles('ava', 'chat-mia', [{ id: waiting }])).status, 201);
  // An edit changes words only: it attaches nothing, and nobody edits another person's file message.
  const up = (await f.upload('mia', 'chat-mia', OTHER)).body.id;
  assert.equal((await f.mia(`/messages/${mine.message.id}`, 'PATCH', { text: 'The lake', attachments: [{ id: up }] })).status, 200);
  assert.deepEqual(f.store.state.messages.find((m) => m.id === mine.message.id).attachments.map((a) => a.id), [mine.id]);
  assert.ok(f.store.pending.has(up));
  assert.equal((await f.ava(`/messages/${mine.message.id}`, 'PATCH', { text: 'Mine now', attachments: [] })).status, 403);
  accounted(f.store);
});

test('two requests at once: an upload goes into one message, a person never has more than 10 waiting, and a deletion leaves no bytes behind', async (t) => {
  const f = await fixture(t);
  const up = (await f.upload('mia', 'chat-mia', PNG)).body.id;
  const sends = await Promise.all([1, 2, 3].map(() => f.sendFiles('mia', 'chat-mia', [{ id: up }])));
  assert.deepEqual(sends.map((r) => r.status).sort(), [201, 400, 400]);
  assert.equal(f.store.state.messages.filter((m) => m.attachments?.some((a) => a.id === up)).length, 1);

  const many = await Promise.all(Array.from({ length: 15 }, () => f.upload('leo', 'chat-trip', PNG)));
  assert.deepEqual(many.map((r) => r.status).sort(), [...Array(10).fill(201), ...Array(5).fill(429)]);
  assert.equal([...f.store.pending.values()].filter((p) => p.uid === 'leo').length, 10);

  // Deleted while it is fetched and forwarded: afterwards the original is gone for everyone, and a copy, if one was made in
  // time, is whole and its own.
  const sent = sends.find((r) => r.status === 201).message, path = sent.attachments[0].url.slice(4);
  const [gone, , copy] = await Promise.all([f.mia(`/messages/${sent.id}`, 'DELETE'), f.ava(path),
    f.ava(`/messages/${sent.id}/forward`, 'POST', { conversationId: 'chat-noah' })]);
  assert.equal(gone.status, 200);
  assert.ok([201, 409].includes(copy.status), String(copy.status));
  for (const who of ['mia', 'ava']) assert.equal((await f[who](path)).status, 404, who);
  for (const a of (await copy.json()).message?.attachments || []) assert.deepEqual(Buffer.from(await (await f.ava(a.url.slice(4))).arrayBuffer()), PNG);
  accounted(f.store);
});

test('a file someone was never sent stays out of reach: they cannot forward, quote or re-attach it, and its uploader cannot bring it back once deleted', async (t) => {
  const f = await fixture(t);
  const photo = await f.file('mia', 'chat-mia'), stored = () => f.store.files.memory.size;
  const before = [stored(), f.store.state.messages.length];
  // Noah is signed in but not in chat-mia.
  for (const [label, r] of [['forward', await f.noah(`/messages/${photo.message.id}/forward`, 'POST', { conversationId: 'chat-noah' })],
    ['quote', await f.noah('/conversations/chat-noah/messages', 'POST', { text: 'About this', replyToId: photo.message.id })],
    ['upload', await fetch(`${f.base}/api/conversations/chat-mia/files`, { method: 'POST', body: PNG, headers: { cookie: f.cookies.noah, 'x-file-name': 'x.png' } })]]) {
    assert.equal(r.status, 404, label);
    assert.ok(!(await r.text()).includes(photo.id), label);
  }
  assert.equal((await f.sendFiles('noah', 'chat-noah', [{ id: photo.id }])).status, 400);
  // Mia cannot forward into a chat she is not in, and nothing is copied on the way to the refusal.
  assert.equal((await f.mia(`/messages/${photo.message.id}/forward`, 'POST', { conversationId: 'chat-noah' })).status, 404);
  assert.deepEqual([stored(), f.store.state.messages.length], before);

  // Ava forwards it to Noah; then Mia deletes hers. The copy is Ava's message in a chat Mia is not in.
  const copy = (await (await f.ava(`/messages/${photo.message.id}/forward`, 'POST', { conversationId: 'chat-noah' })).json()).message;
  assert.equal((await f.mia(`/messages/${photo.message.id}`, 'DELETE')).status, 200);
  assert.equal((await f.mia(photo.path)).status, 404);
  assert.equal((await f.sendFiles('mia', 'chat-mia', [{ id: photo.id }])).status, 400);
  assert.equal((await f.mia(`/messages/${photo.message.id}/forward`, 'POST', { conversationId: 'chat-trip' })).status, 409);
  assert.equal((await f.mia(copy.attachments[0].url.slice(4))).status, 404);
  assert.equal((await f.mia(`/messages/${copy.id}/files/${photo.id}`)).status, 404);
  assert.equal((await f.noah(copy.attachments[0].url.slice(4))).status, 200);
  accounted(f.store);
});

test('uploads come from a signed-in person in this site\'s own page: another site is refused, and an agent neither uploads nor sends its owner\'s waiting file', async (t) => {
  const f = await fixture(t);
  const cross = await f.upload('mia', 'chat-mia', PNG, { headers: { origin: 'http://evil.example' } });
  assert.equal(cross.status, 403);
  assert.equal(f.store.pending.size, 0);

  const muse = (await (await f.leo('/agents', 'POST', { action: 'rotate', uid: 'leo/muse' })).json()).token, bearer = { authorization: `Bearer ${muse}` };
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  for (const [path, status] of [['/api/agent/v1/conversations/chat-trip/files', 404], ['/api/conversations/chat-trip/files', 403]]) {
    const r = await fetch(f.base + path, { method: 'POST', body: PNG, headers: { ...bearer, 'content-type': 'image/png', 'x-file-name': 'x.png' } });
    assert.equal(r.status, status, path);
  }
  const waiting = (await f.upload('leo', 'chat-trip', PNG)).body.id;
  const said = await f.send('/api/agent/v1/conversations/chat-trip/messages', 'POST', { text: 'Here it is', clientMessageId: 'a1', attachments: [{ id: waiting }] }, bearer);
  assert.equal(said.status, 201);
  const tool = await f.send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'send_message',
    arguments: { chatId: 'chat-trip', text: 'And again', attachments: [{ id: waiting }] } } }, { ...bearer, accept: 'application/json, text/event-stream' });
  // The first went out as words alone; the tool says it has no such argument, and sends nothing.
  assert.match((await tool.json()).result.content[0].text, /^send_message has no argument attachments\. .+ Nothing was done$/);
  const sent = f.store.state.messages.filter((m) => m.senderId === 'leo/muse' && ['Here it is', 'And again'].includes(m.text));
  assert.deepEqual(sent.map((m) => m.attachments?.length ?? 0), [0]);
  assert.ok(f.store.pending.has(waiting));
  assert.equal((await f.sendFiles('leo', 'chat-trip', [{ id: waiting }])).status, 201);
  accounted(f.store);
});

// Every answer the file route gives a member, whatever the request claims: a download stays a download and nothing can run.
async function safely(r, { inline, type, size }) {
  const label = `${r.status} ${r.headers.get('content-range') ?? ''}`;
  assert.ok([200, 206, 304, 416].includes(r.status), label);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff', label);
  assert.equal(r.headers.get('content-security-policy'), SANDBOX, label);
  assert.match(r.headers.get('content-disposition'), inline ? /^inline; / : /^attachment; /, label);
  assert.equal(r.headers.get('cache-control'), 'private, no-cache', label);
  assert.equal(r.headers.get('content-type'), r.status === 304 ? null : inline ? type : 'application/octet-stream', label);
  const body = Buffer.from(await r.arrayBuffer());
  assert.ok(body.length <= size && ([200, 206].includes(r.status) || !body.length), label);
  return body;
}

test('whatever Range or If-None-Match says, a member gets at most the file with the same safe headers on 200, 206, 304 and 416, and nobody else gets a byte', async (t) => {
  const f = await fixture(t);
  const cases = [[await f.file('mia', 'chat-mia', MARKUP, { type: 'text/html', name: 'page.html' }), MARKUP, { inline: false }],
    [await f.file('mia', 'chat-mia', PNG), PNG, { inline: true, type: 'image/png' }]];
  for (const [sent, bytes, expected] of cases) {
    const size = bytes.length, get = (headers) => f.ava(sent.path, 'GET', undefined, headers);
    for (const [range, status, from, to] of [['bytes=0-0', 206, 0, 1], [`bytes=${size - 1}-`, 206, size - 1, size], ['bytes=-5', 206, size - 5, size],
      ['bytes=0-99999999999999999999999', 206, 0, size], ['bytes=-99999999999999999999', 206, 0, size], [`bytes=-${'9'.repeat(400)}`, 206, 0, size],
      ['bytes=5-2', 416], ['bytes=-0', 416], [`bytes=${size}-`, 416], ['bytes=99999999999999999999-', 416], [`bytes=${'9'.repeat(400)}-`, 416],
      // Not one plain range: answered whole.
      ['bytes=0-0,5-6', 200, 0, size], ['bytes=abc', 200, 0, size], ['bytes=-', 200, 0, size], ['items=0-1', 200, 0, size], ['bytes= 0-1', 200, 0, size], ['bytes=-1-2', 200, 0, size]]) {
      const r = await get({ range }), body = await safely(r, { ...expected, size });
      assert.equal(r.status, status, range);
      if (status !== 416) assert.deepEqual(body, bytes.subarray(from, to), range);
      else assert.equal(r.headers.get('content-range'), `bytes */${size}`, range);
    }
    const unchanged = await get({ 'if-none-match': `W/"x", "${sent.id}"`, range: 'bytes=0-3' });
    assert.equal(unchanged.status, 304);
    await safely(unchanged, { ...expected, size });
    // Another file's tag, a wildcard or a weak tag is not this file unchanged.
    for (const tag of ['"other"', '*', `W/"${sent.id}"`, sent.id]) assert.equal((await get({ 'if-none-match': tag })).status, 200, tag);
    // Noah is not in the chat, and nobody is signed in: the same refusal for every kind of request, with nothing of the file.
    for (const headers of [{}, { range: 'bytes=0-3' }, { range: `bytes=${size}-` }, { 'if-none-match': `"${sent.id}"` }, { 'if-none-match': '*' }]) {
      for (const [who, status] of [[f.noah, 404], [(path, method, body, h) => f.send(`/api${path}`, method, body, h), 401]]) {
        const r = await who(sent.path, 'GET', undefined, headers), text = await r.text();
        assert.equal(r.status, status, JSON.stringify(headers));
        assert.deepEqual([r.headers.get('content-type'), r.headers.get('etag'), r.headers.get('content-range')], ['application/json; charset=utf-8', null, null]);
        assert.ok(!text.includes('cabin') && !text.includes('script') && !text.includes(sent.id));
      }
    }
    // No other method reads it.
    for (const method of ['HEAD', 'POST', 'PUT', 'DELETE']) assert.equal((await fetch(`${f.base}/api${sent.path}`, { method, headers: { cookie: f.cookies.ava } })).status, 404, method);
  }
});

test('no declared type or first bytes get markup or script shown in the page: only a picture, audio or video type is ever inline, the rest only downloads', async (t) => {
  const f = await fixture(t);
  const script = '<script>alert(1)</script>';
  // [declared type, bytes, the type it is served as]; markup rides behind the first bytes of something the page would show.
  const tricks = [['image/gif', `GIF89a${script}`, 'image/gif'], ['text/html', `GIF89a/*${script}*/`, 'image/gif'], ['image/svg+xml', `RIFFxxxxWEBP<svg onload="alert(1)"/>`, 'image/webp'],
    ['text/html', `\u0089PNG\r\n\u001a\n${script}`, 'image/png'], ['video/mp4', `<!--ftyp-->${script}`, 'video/mp4'], ['audio/mpeg', `ID3${script}`, 'audio/mpeg'],
    ['audio/ogg', `OggS${script}`, 'audio/ogg'], ['video/webm', `\u001aE\u00df\u00a3${script}`, 'video/webm'], ['audio/x-wav', `RIFFxxxxWAVE${script}`, 'audio/wav'],
    // The same first bytes without a claim to be audio or video, and claims with nothing behind them, are downloads.
    ['text/html', `<!--ftyp-->${script}`], ['application/xhtml+xml', `OggS${script}`], ['image/svg+xml', `ID3<svg onload="alert(1)"/>`], ['audio/webm', script], ['video/mp4', script],
    ['image/png', script], ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'], ['application/pdf', `%PDF-1.4 ${script}`],
    ...['text/html', 'TEXT/HTML; charset=utf-8', 'text/plain;charset=utf-7', 'text/plain, text/html', 'text/xml', 'text/xsl', 'text/css', 'text/javascript', 'text/vtt', 'text/markdown',
      'application/xml', 'application/xhtml+xml', 'application/foo+xml;x=1', 'application/xml-dtd', 'application/html', 'application/svg', 'application/hta', 'application/x-javascript',
      'application/ecmascript', 'application/json', 'application/wasm', 'application/x-shockwave-flash', 'message/rfc822', 'multipart/x-mixed-replace', 'image/bmp', 'image/x-icon',
      'font/woff2', 'x', ''].map((type) => [type, script])];
  for (const [declared, bytes, shown] of tricks) {
    const sent = await f.file('sora', 'chat-trip', Buffer.from(bytes, 'latin1'), { type: declared, name: 'page.html' });
    const r = await f.ava(sent.path), label = `${declared}: ${bytes.slice(0, 12)}`;
    assert.equal(r.headers.get('content-type'), shown ?? 'application/octet-stream', label);
    assert.match(r.headers.get('content-disposition'), shown ? /^inline; / : /^attachment; /, label);
    assert.deepEqual([r.headers.get('x-content-type-options'), r.headers.get('content-security-policy')], ['nosniff', SANDBOX], label);
    // What the app is told agrees: it draws only what the server typed as a picture, audio or video from the bytes.
    assert.equal(INLINE.has(sent.type), !!shown, label);
    if (!shown) assert.ok(!/^(image|audio|video)\//.test(sent.type), `${label} -> ${sent.type}`);
  }
  // The older data URL form ends the same way: a text type with parameters is a download, never text the browser shows.
  const old = await f.sendFiles('sora', 'chat-trip', [{ name: 'note.txt', url: `data:text/plain;charset=utf-7;base64,${Buffer.from('+ADw-script+AD4-alert(1)+ADw-/script+AD4-').toString('base64')}` }]);
  const r = await f.ava(old.message.attachments[0].url.slice(4));
  assert.deepEqual([old.status, old.message.attachments[0].type, r.headers.get('content-type'), r.headers.get('content-disposition').split(';')[0]],
    [201, 'text/plain', 'application/octet-stream', 'attachment']);
});

test('a file name that is not well-formed text does not make its file unreadable: the file is served, under a well-formed header', async (t) => {
  const f = await fixture(t);
  // JSON can carry half of a surrogate pair. The upload header cannot: its percent-encoding does not decode, so it has no name.
  const body = `{"attachments":[{"name":"cabin\\ud83d.png","url":"${DATA_URL}"}]}`;
  const r = await fetch(`${f.base}/api/conversations/chat-mia/messages`, { method: 'POST', headers: { cookie: f.cookies.mia, 'content-type': 'application/json' }, body });
  assert.equal(r.status, 201);
  const sent = (await r.json()).message.attachments[0];
  for (const who of ['mia', 'ava']) {
    const got = await f[who](sent.url.slice(4));
    assert.equal(got.status, 200, who);
    assert.match(got.headers.get('content-disposition'), /^inline; filename\*=UTF-8''cabin[A-Za-z0-9%]+\.png$/);
    assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
  }
  assert.equal((await f.upload('mia', 'chat-mia', PNG, { headers: { 'x-file-name': 'cabin%ED%A0%BD.png' } })).status, 400);
});

test('an upload needs a name of 1 to 255 characters: none, blank, only control characters, too long or not decodable is refused, and nothing is kept', async (t) => {
  const f = await fixture(t);
  const put = (headers) => fetch(`${f.base}/api/conversations/chat-mia/files`, { method: 'POST', body: PNG, headers: { cookie: f.cookies.mia, 'content-type': 'image/png', ...headers } });
  for (const name of [undefined, '', '%20%20', '%00%0A%0D%1F%7F', 'a'.repeat(256), encodeURIComponent('照'.repeat(256)), '%E0%A4%A', '%ED%A0%BD', '%']) {
    assert.equal((await put(name === undefined ? {} : { 'x-file-name': name })).status, 400, String(name).slice(0, 20));
  }
  assert.deepEqual([f.store.pending.size, f.store.files.memory.size], [0, 0]);
  // The longest name allowed is kept whole and still makes a header the file is served under.
  const long = await (await put({ 'x-file-name': encodeURIComponent('照'.repeat(255)) })).json();
  assert.equal(long.name, '照'.repeat(255));
  const sent = await f.sendFiles('mia', 'chat-mia', [{ id: long.id }]);
  const r = await f.ava(sent.message.attachments[0].url.slice(4));
  assert.deepEqual([r.status, decodeURIComponent(r.headers.get('content-disposition').split("''")[1])], [200, '照'.repeat(255)]);
});

// One request written by hand, so its headers can say what its body does not. Resolves with everything the server answered.
const raw = (port, head, body, { hangUpAfter } = {}) => new Promise((resolve, reject) => {
  const socket = connect(port, '127.0.0.1');
  let answer = '';
  socket.on('connect', () => {
    socket.write(`${head.join('\r\n')}\r\n\r\n`);
    socket.write(body);
    if (hangUpAfter) setTimeout(() => socket.destroy(), hangUpAfter);
  });
  socket.on('data', (chunk) => { answer += chunk; });
  socket.on('close', () => resolve(answer));
  socket.on('error', reject);
});

test('a length that lies: a body cut short is never kept and holds no place among the 10, a longer one is kept at most as far as it said, and a length that is not one is refused', async (t) => {
  const f = await fixture(t);
  // A client hanging up mid-upload is logged as a failed request; that is expected here.
  t.mock.method(console, 'error', () => {});
  const head = (length, ...more) => ['POST /api/conversations/chat-mia/files HTTP/1.1', `Host: 127.0.0.1:${f.port}`, `Cookie: ${f.cookies.mia}`,
    'Content-Type: image/png', 'X-File-Name: cabin.png', `Content-Length: ${length}`, ...more, 'Connection: close'];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
  const stalled = raw(f.port, head(1000), PNG, { hangUpAfter: 150 });
  await settle();
  // While it stalls nothing waits in its name, and everyone else is served.
  assert.equal(f.store.pending.size, 0);
  assert.equal((await f.ava('/bootstrap')).status, 200);
  assert.ok(!(await stalled).startsWith('HTTP/1.1 201'));
  await settle();
  assert.deepEqual([f.store.pending.size, f.store.files.memory.size], [0, 0]);

  // A length that is no length, or two that disagree, never reaches the route.
  for (const lie of [head(-5), head('abc'), head(5, `Content-Length: ${PNG.length}`), head(5, 'Transfer-Encoding: chunked')]) {
    assert.match(await raw(f.port, lie, Buffer.concat([PNG, MARKUP])), /^HTTP\/1\.1 400 /, lie[5]);
    await settle();
    assert.equal(f.store.pending.size, 0, lie[5]);
  }
  // Markup after the declared end is not part of the file. (Node answers 400 for the bytes left over; the picture may already be kept.)
  await raw(f.port, head(PNG.length), Buffer.concat([PNG, MARKUP]));
  await settle();
  assert.ok(f.store.pending.size <= 1);
  for (const kept of f.store.pending.values()) assert.deepEqual([kept.size, kept.type, f.store.files.memory.get(kept.id)], [PNG.length, 'image/png', PNG]);
  // A stalled request does not last: Node cuts off one that has not arrived in full within the server's request timeout.
  assert.ok(f.server.requestTimeout > 0 && f.server.requestTimeout <= 300_000 && f.server.headersTimeout > 0);
});

test('a demo reset is for this computer only: without demo mode, from another site or under another Host it changes nothing and removes no file', async (t) => {
  const plain = await fixture(t);
  const kept = await plain.file('mia', 'chat-mia');
  assert.equal((await plain.mia('/demo/reset', 'POST', {})).status, 404);
  assert.equal((await plain.ava(kept.path)).status, 200);

  const f = await fixture(t, { demo: true });
  const photo = await f.file('mia', 'chat-mia');
  assert.equal((await f.mia('/demo/reset', 'POST', {}, { origin: 'http://evil.example' })).status, 403);
  // fetch drops a custom Host header, so the rebound request uses node:http.
  const rebound = await new Promise((resolve, reject) => request(`${f.base}/api/demo/reset`, { method: 'POST',
    headers: { host: 'weyuna.example', cookie: f.cookies.mia, 'content-type': 'application/json' } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject).end('{}'));
  assert.equal(rebound, 404);
  assert.equal((await f.send('/api/demo/reset', 'POST', {})).status, 401);
  assert.equal((await f.ava(photo.path)).status, 200);
  assert.ok(f.store.state.messages.some((m) => m.id === photo.message.id));
  // From this computer, signed in, it works and takes the files with it.
  assert.equal((await f.mia('/demo/reset', 'POST', {})).status, 200);
  assert.equal(f.store.files.memory.size, 0);
});

// A data folder as someone else might hand it over (a copy, a restored backup): its state file and whatever lies in files/ are
// theirs to craft. Everything hostile points at `outside`, a folder beside the data folder. Both are inside this test's own
// temporary folder, and every path below stays within it.
const ID = '11111111-1111-4111-8111-111111111111', ID2 = '22222222-2222-4222-8222-222222222222', ID3 = '33333333-3333-4333-8333-333333333333';
async function crafted(t, build) {
  const root = await mkdtemp(join(tmpdir(), 'weyuna-abuse-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 9 }));
  const data = join(root, 'data'), files = join(data, 'files'), outside = join(root, 'outside');
  await mkdir(files, { recursive: true });
  await mkdir(outside);
  await writeFile(join(outside, 'note.txt'), 'kept');
  const state = JSON.parse(JSON.stringify(new Store({ demoReplies: false }).state));
  const message = (id, attachments) => state.messages.push({ id, conversationId: 'chat-mia', senderId: 'mia', text: 'Look', attachments, reactions: [],
    createdAt: new Date().toISOString(), status: 'delivered', seq: 99 });
  await build({ message, files, outside });
  await writeFile(join(data, 'weyuna-state.json'), JSON.stringify(state));
  const store = new Store({ dataFile: join(data, 'weyuna-state.json'), demoReplies: false });
  await store.init();
  await store.writeQueue;
  // Outside is as it was, and the data folder holds its state file, its files folder and nothing else.
  const untouched = async () => assert.deepEqual(
    [await readdir(outside), await readFile(join(outside, 'note.txt'), 'utf8'), (await readdir(root)).sort(), (await readdir(data)).sort()],
    [['note.txt'], 'kept', ['data', 'outside'], ['files', 'weyuna-state.json']]);
  return { store, files, outside, untouched, as: (uid, fn) => store.requestUser.run(uid, fn),
    attachments: (id) => store.state.messages.find((m) => m.id === id).attachments };
}
const listed = (id) => ({ id, name: 'note.txt', type: 'text/plain', size: 4, kind: 'upload', stored: true });

test('start-up writes each saved data URL under an ID of its own making: an attachment ID that is a path names no file', async (t) => {
  const paths = ['../../outside/note.txt', '../weyuna-state.json', '..', '.', '', 'x/../../../outside/new.txt', `${ID}/../../../outside/new.txt`, `${ID}.tmp`];
  const c = await crafted(t, ({ message, outside }) => message('m-paths', [...paths, join(outside, 'note.txt')].map((id) => ({ id, name: 'cabin.png', url: DATA_URL }))));
  await c.untouched();
  const now = c.attachments('m-paths');
  assert.equal(now.length, paths.length + 1);
  assert.ok(now.every((a) => FILE_ID.test(a.id) && a.stored && !a.url && a.type === 'image/png'));
  assert.deepEqual((await readdir(c.files)).sort(), now.map((a) => a.id).sort());
  for (const a of now) assert.deepEqual(await readFile(join(c.files, a.id)), PNG);
});

test('a saved data URL of markup becomes a download at start-up, whatever type the old state gave it', async (t) => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), html = '<script>alert(1)</script>';
  const c = await crafted(t, ({ message }) => message('m-markup', [
    { id: ID, name: 'drawing.svg', type: 'image/svg+xml', size: 1, url: `data:image/svg+xml;base64,${svg.toString('base64')}` },
    { id: ID2, name: 'page.html', type: 'image/png', size: 1, url: `data:text/html,${encodeURIComponent(html)}` },
    { id: ID3, name: 'photo.png', type: 'image/png', size: 1, url: `data:image/png;base64,${Buffer.from(html).toString('base64')}` }]));
  assert.deepEqual(c.attachments('m-markup').map((a) => [a.type, a.size, a.stored, a.url]),
    [['application/octet-stream', svg.length, true, undefined], ['application/octet-stream', html.length, true, undefined], ['application/octet-stream', html.length, true, undefined]]);
  const served = await c.as('ava', () => c.store.fileFor('m-markup', ID2));
  assert.deepEqual((await buffer(await served.read(0, served.size - 1))).toString(), html);
  await c.untouched();
});

test('a file the state lists under an ID that is a path is never opened, copied or removed', async (t) => {
  const c = await crafted(t, ({ message, outside }) => message('m-listed', ['../../outside/note.txt', '../weyuna-state.json', join(outside, 'note.txt'), '..', '.'].map(listed)));
  for (const a of c.attachments('m-listed')) await assert.rejects(c.as('ava', () => c.store.fileFor('m-listed', a.id)), { status: 404 }, a.id);
  assert.deepEqual((await c.as('mia', () => c.store.forwardMessage('m-listed', 'chat-trip'))).attachments, []);
  await c.as('mia', () => c.store.deleteMessage('m-listed'));
  await c.store.writeQueue;
  assert.deepEqual(await readdir(c.files), []);
  await c.untouched();
});

test('the start-up sweep removes what the state does not list without following a link: what a planted link or folder points at stays', async (t) => {
  const c = await crafted(t, async ({ files, outside }) => {
    await symlink(join(outside, 'note.txt'), join(files, 'link-to-a-file'));
    await symlink(outside, join(files, 'link-to-a-folder'));
    await symlink(join(outside, 'note.txt'), join(files, ID));
    await mkdir(join(files, 'folder'));
    await symlink(outside, join(files, 'folder', 'inner'));
    await writeFile(join(files, `${ID2}.tmp`), 'half written');
  });
  assert.deepEqual(await readdir(c.files), []);
  await c.untouched();
});

test('start-up never writes through a link planted in files/: a saved data URL becomes a plain file there, and the file the link points at keeps its content', async (t) => {
  const c = await crafted(t, async ({ message, files, outside }) => {
    message('m-old', [ID, ID2, ID3].map((id) => ({ id, name: 'cabin.png', url: DATA_URL })));
    // Under the name a write passes through, pointing at a file that exists and at one that does not; and under the final name.
    await symlink(join(outside, 'note.txt'), join(files, `${ID}.tmp`));
    await symlink(join(outside, 'new.txt'), join(files, `${ID2}.tmp`));
    await symlink(join(outside, 'note.txt'), join(files, ID3));
  });
  await c.untouched();
  assert.deepEqual((await readdir(c.files)).sort(), [ID, ID2, ID3]);
  for (const id of [ID, ID2, ID3]) {
    assert.ok((await lstat(join(c.files, id))).isFile(), id);
    assert.deepEqual(await readFile(join(c.files, id)), PNG);
  }
});

test('a listed file is served only if it is a plain file in files/: a link or a folder under its ID is removed at start, so nothing outside is read or copied', async (t) => {
  const c = await crafted(t, async ({ message, files, outside }) => {
    message('m-link', [ID, ID2].map(listed));
    await symlink(join(outside, 'note.txt'), join(files, ID));
    await mkdir(join(files, ID2));
    await symlink(outside, join(files, ID2, 'inner'));
  });
  for (const id of [ID, ID2]) await assert.rejects(c.as('ava', () => c.store.fileFor('m-link', id)), { status: 404 }, id);
  assert.deepEqual((await c.as('mia', () => c.store.forwardMessage('m-link', 'chat-trip'))).attachments, []);
  assert.deepEqual(await readdir(c.files), []);
  await c.untouched();
});
