import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect } from 'node:net';
import { readdirSync, readlinkSync } from 'node:fs';
import { lstat, mkdir, mkdtemp, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// A file is sent from where it is kept, piece by piece: a request that only waits holds one piece, not the file. These are
// the cases that adds, on a store on disk and on the one in memory. tests/files.test.js holds who may fetch what.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), noah: 'n'.repeat(43) };
const SANDBOX = "default-src 'none'; sandbox";
// Several pieces long, and no two pieces alike.
const PHOTO = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * 31 + (i >> 8)) & 255));
Buffer.from('89504e470d0a1a0a', 'hex').copy(PHOTO);
// More than a local connection keeps in transit, so a reader who stops reading leaves the sending unfinished.
const FILM = Buffer.alloc(32 * 1024 * 1024, 7);

async function fixture(t, kind) {
  const dir = kind === 'disk' ? await mkdtemp(join(tmpdir(), 'weyuna-stream-')) : null;
  const store = new Store({ demoReplies: false, dataFile: dir ? join(dir, 'weyuna-state.json') : undefined });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (dir) await rm(dir, { recursive: true, force: true });
  });
  const port = server.address().port, base = `http://127.0.0.1:${port}`, cookies = {}, people = {};
  for (const uid of Object.keys(keys)) {
    cookies[uid] = (await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: keys[uid] }) })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, headers = {}, method = 'GET') => fetch(base + path, { method, headers: { cookie: cookies[uid], ...headers } });
  }
  // A file in a message of Mia's in her chat with Ava, put there directly: no upload is as large as FILM.
  const file = async (bytes, type = 'image/png') => {
    const id = randomUUID(), message = { id: randomUUID(), conversationId: 'chat-mia', senderId: 'mia', text: '', mentions: [], reactions: [],
      attachments: [{ id, name: 'cabin.png', type, size: bytes.length, kind: 'upload', stored: true }], createdAt: new Date().toISOString(), status: 'delivered', seq: 99 };
    await store.files.put(id, bytes);
    store.state.messages.push(message);
    return { id, message, path: `/api/messages/${message.id}/files/${id}` };
  };
  // One fetch written by hand, so the reader can stop reading or hang up. `head()` resolves once the status and headers are in.
  const reader = (path, who = 'ava') => {
    const socket = connect(port, '127.0.0.1'), chunks = [];
    let closed = false;
    socket.on('error', () => {});
    socket.on('close', () => { closed = true; });
    socket.on('connect', () => socket.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nCookie: ${cookies[who]}\r\nConnection: close\r\n\r\n`));
    const all = () => Buffer.concat(chunks), split = () => all().indexOf('\r\n\r\n');
    return { socket,
      head: () => new Promise((resolve) => socket.on('data', function more(chunk) {
        chunks.push(chunk);
        if (split() < 0) return;
        socket.off('data', more);
        socket.pause();
        resolve(all().subarray(0, split()).toString('latin1'));
      })),
      rest: () => new Promise((resolve) => {
        const done = () => resolve(all().subarray(split() + 4));
        if (closed) return done();
        socket.on('data', (chunk) => chunks.push(chunk));
        socket.on('close', done);
        socket.resume();
      }) };
  };
  return { dir, store, server, base, file, reader, ...people };
}

// The files of a folder this process holds open. Linux lists them; elsewhere the store's own count of streams has to do.
function heldOpen(dir) {
  try {
    return readdirSync('/proc/self/fd').filter((n) => { try { return readlinkSync(`/proc/self/fd/${n}`).startsWith(dir); } catch { return false; } }).length;
  } catch {
    return 0;
  }
}
// Nothing is being sent and nothing is held open; the stream's own closing takes a moment after it is told to stop.
async function idle(f) {
  for (let i = 0; i < 200 && (f.store.files.readers.size || (f.dir && heldOpen(f.dir))); i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual([f.store.files.readers.size, f.dir ? heldOpen(f.dir) : 0], [0, 0]);
}
const shown = (r) => Object.fromEntries(['content-type', 'content-length', 'content-range', 'content-disposition', 'x-content-type-options', 'content-security-policy',
  'cache-control', 'etag', 'accept-ranges'].map((name) => [name, r.headers.get(name)]));

for (const kind of ['disk', 'memory']) {
  test(`${kind}: a file is sent in pieces with the bytes and headers a member always got, whole or one range of it`, async (t) => {
    const f = await fixture(t, kind);
    const sent = await f.file(PHOTO), size = PHOTO.length;
    // What the message says its size is counts for nothing: the answer states the file's own.
    sent.message.attachments[0].size = 4;
    const whole = t.mock.method(f.store.files, 'get'), opened = t.mock.method(f.store.files, 'read');
    const always = { 'content-disposition': "inline; filename*=UTF-8''cabin.png", 'x-content-type-options': 'nosniff', 'content-security-policy': SANDBOX,
      'cache-control': 'private, no-cache', etag: `"${sent.id}"`, 'accept-ranges': 'bytes' };

    const r = await f.ava(sent.path);
    assert.equal(r.status, 200);
    assert.deepEqual(shown(r), { ...always, 'content-type': 'image/png', 'content-length': String(size), 'content-range': null });
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), PHOTO);
    // Within a piece, across two, the last byte, a suffix, an open end, and an end past the file.
    for (const [range, from, to] of [['bytes=0-0', 0, 0], ['bytes=65530-65545', 65530, 65545], ['bytes=1000-180000', 1000, 180000], [`bytes=${size - 1}-`, size - 1, size - 1],
      ['bytes=-5', size - 5, size - 1], ['bytes=131072-', 131072, size - 1], ['bytes=199990-99999999999', 199990, size - 1]]) {
      const part = await f.ava(sent.path, { range });
      assert.equal(part.status, 206, range);
      assert.deepEqual(shown(part), { ...always, 'content-type': 'image/png', 'content-length': String(to - from + 1), 'content-range': `bytes ${from}-${to}/${size}` }, range);
      assert.deepEqual(Buffer.from(await part.arrayBuffer()), PHOTO.subarray(from, to + 1), range);
    }
    // Several ranges are answered whole.
    const several = await f.ava(sent.path, { range: 'bytes=0-0,5-6' });
    assert.deepEqual([several.status, (await several.arrayBuffer()).byteLength], [200, size]);
    assert.equal(opened.mock.callCount(), 9);

    // Nothing is opened to say "unchanged" or "no such range", nor for someone who may not read the message.
    for (const range of ['bytes=5-2', `bytes=${size}-`, 'bytes=-0']) {
      const none = await f.ava(sent.path, { range });
      assert.equal(none.status, 416, range);
      assert.deepEqual(shown(none), { ...always, 'content-type': 'image/png', 'content-length': null, 'content-range': `bytes */${size}` }, range);
      assert.equal((await none.arrayBuffer()).byteLength, 0);
    }
    const unchanged = await f.ava(sent.path, { 'if-none-match': `"${sent.id}"`, range: 'bytes=0-3' });
    assert.equal(unchanged.status, 304);
    assert.deepEqual(shown(unchanged), { ...always, 'content-type': null, 'content-length': null, 'content-range': null });
    const looked = t.mock.method(f.store.files, 'size');
    for (const headers of [{}, { range: 'bytes=0-3' }, { 'if-none-match': `"${sent.id}"` }]) assert.equal((await f.noah(sent.path, headers)).status, 404);
    const text = { ...sent.message, id: randomUUID(), attachments: [] };
    f.store.state.messages.push(text);
    assert.equal((await f.ava(`/api/messages/${text.id}/files/${sent.id}`)).status, 404, 'a file its message does not list');
    assert.deepEqual([looked.mock.callCount(), opened.mock.callCount(), whole.mock.callCount()], [0, 9, 0]);
    await idle(f);
  });

  test(`${kind}: deleting a message stops its file being sent, and nothing of the file is left open or kept`, async (t) => {
    const f = await fixture(t, kind);
    const sent = await f.file(FILM, 'application/octet-stream'), reading = f.reader(sent.path);
    assert.match(await reading.head(), /^HTTP\/1\.1 200 OK\r\n[^]*content-length: 33554432/i);
    assert.equal(f.store.files.readers.size, 1, 'still being sent');
    assert.equal((await f.mia(`/api/messages/${sent.message.id}`, {}, 'DELETE')).status, 200);
    await idle(f);
    if (f.dir) assert.deepEqual(await readdir(join(f.dir, 'files')), []);
    // The reader gets the start of the file and a closed connection, never a whole answer.
    const got = await reading.rest();
    assert.ok(got.length < FILM.length && got.equals(FILM.subarray(0, got.length)), `${got.length} bytes arrived`);
    for (const who of ['ava', 'mia']) assert.equal((await f[who](sent.path)).status, 404, who);
    assert.equal((await f.ava('/api/bootstrap')).status, 200);
  });

  test(`${kind}: a reader who hangs up early leaves nothing open`, async (t) => {
    const f = await fixture(t, kind);
    const sent = await f.file(FILM, 'application/octet-stream');
    const readers = [f.reader(sent.path), f.reader(sent.path, 'mia')];
    for (const one of readers) await one.head();
    assert.equal(f.store.files.readers.size, 2);
    for (const one of readers) one.socket.destroy();
    await idle(f);
    // The file itself is untouched and still served.
    const part = await f.ava(sent.path, { range: 'bytes=-3' });
    assert.deepEqual([part.status, Buffer.from(await part.arrayBuffer())], [206, FILM.subarray(-3)]);
    await idle(f);
  });
}

test('a read that fails after the answer began closes the connection and is logged; the server goes on', async (t) => {
  const f = await fixture(t, 'disk');
  const sent = await f.file(PHOTO);
  const logged = t.mock.method(console, 'error', () => {});
  const failing = t.mock.method(f.store.files, 'read', async () => new Readable({ read() {
    if (this.began) return this.destroy(Object.assign(new Error('The disk gave up'), { code: 'EIO' }));
    this.began = true;
    this.push(PHOTO.subarray(0, 1000));
  } }));
  // The answer said 200 and 200,000 bytes; it must not end as if that were all of them.
  const got = await f.ava(sent.path).then((r) => r.arrayBuffer()).then((body) => body.byteLength, () => 'cut off');
  assert.equal(got, 'cut off');
  assert.equal(logged.mock.callCount(), 1);
  assert.equal(logged.mock.calls[0].arguments[1].code, 'EIO');
  failing.mock.restore();
  const r = await f.ava(sent.path);
  assert.deepEqual([r.status, Buffer.from(await r.arrayBuffer())], [200, PHOTO]);
  await idle(f);
});

test('only a plain file of the size just seen is opened: a link or a folder put under a file\'s ID is not followed, and a file that changed is not sent', async (t) => {
  const f = await fixture(t, 'disk');
  const sent = await f.file(PHOTO), files = join(f.dir, 'files'), kept = join(files, sent.id), outside = join(f.dir, 'outside.txt');
  await writeFile(outside, 'not a file of this chat');
  const aside = join(f.dir, 'aside');
  await rename(kept, aside);

  await symlink(outside, kept);
  assert.equal((await f.ava(sent.path)).status, 404);
  // Asked the way the route asks once it has a size, the open itself refuses the link.
  assert.equal(await f.store.files.read(sent.id, 23, 0, 22), null);
  await rm(kept);
  await mkdir(kept);
  assert.equal((await f.ava(sent.path)).status, 404);
  assert.equal(await f.store.files.read(sent.id, (await lstat(kept)).size, 0, 0), null);
  await rm(kept, { recursive: true });

  // Back in place, but not the size it was when the answer was planned: nothing is sent, and it is closed again.
  await rename(aside, kept);
  assert.equal(await f.store.files.read(sent.id, PHOTO.length - 1, 0, 9), null);
  const seen = t.mock.method(f.store.files, 'size', async () => PHOTO.length + 1);
  assert.equal((await f.ava(sent.path)).status, 404);
  seen.mock.restore();
  assert.deepEqual(await buffer(await f.store.files.read(sent.id, PHOTO.length, 10, 19)), PHOTO.subarray(10, 20));
  assert.equal((await f.ava(sent.path)).status, 200);
  for (const id of ['../weyuna-state.json', '..', `${sent.id}/`, '']) assert.deepEqual([await f.store.files.size(id), await f.store.files.read(id, 1, 0, 0)], [null, null], id);
  await idle(f);
});

test('a file with no bytes is answered without being opened', async (t) => {
  for (const kind of ['disk', 'memory']) {
    const f = await fixture(t, kind);
    const sent = await f.file(Buffer.alloc(0));
    const r = await f.ava(sent.path);
    assert.deepEqual([r.status, r.headers.get('content-length'), (await r.arrayBuffer()).byteLength], [200, '0', 0]);
    assert.equal((await f.ava(sent.path, { range: 'bytes=0-' })).status, 416);
  }
});
