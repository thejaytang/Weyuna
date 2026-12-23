import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { MAX_PHOTO } from '../src/files.js';
import { createApp } from '../server.js';

// Everyone here shares a chat with Mia but Kai, who comes in by Ava's own link and so knows Ava alone.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };
const MADE_UP = '/assets/people/mia.jpg'; // the face this world drew for her
const jpeg = (words) => Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.from(words)]);

test("a person's own photo: a small JPEG, set by them alone, seen by whoever shares a chat with them, and gone once replaced or taken back", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-photo-')), dataFile = join(dir, 'state.json');
  const server = await createApp({ store: new Store({ demoReplies: false, dataFile }), loginKeys: keys }), { store } = server;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await rm(dir, { recursive: true, force: true, maxRetries: 9 }); });
  const nobody = (path, method = 'GET', body, headers) => fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method, body, headers });
  const signedIn = (r) => (path, method, body) => nobody(path, method, body, { cookie: r.headers.get('set-cookie').split(';')[0] });
  const as = {};
  for (const [uid, key] of Object.entries(keys)) as[uid] = signedIn(await nobody('/login', 'POST', JSON.stringify({ key })));
  const { token } = await (await as.ava('/invites', 'POST', '{}')).json();
  as.kai = signedIn(await nobody(`/invites/${token}/accept`, 'POST', '{"name":"Kai"}'));
  const put = async (bytes) => (await as.mia('/profile/photo', 'PUT', bytes)).status, files = () => readdir(join(dir, 'files')).catch(() => []);
  const miaTo = async (uid) => (await (await as[uid]('/bootstrap')).json()).users.find((u) => u.id === 'mia');
  const path = async () => (await miaTo('ava')).picture.slice(4);

  // Whatever it says it is, its bytes decide: no drawing that could hold a script, no other file, nothing empty or large.
  for (const [bytes, status] of [[Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 415], [Buffer.from('89504e470d0a1a0a00', 'hex'), 415], [Buffer.alloc(0), 415], [jpeg('x'.repeat(MAX_PHOTO)), 413]]) {
    assert.equal(await put(bytes), status);
  }
  assert.deepEqual([await files(), (await miaTo('ava')).photo], [[], undefined]);

  assert.equal(await put(jpeg('on the hill')), 200);
  const first = await path(), seen = await as.ava(first);
  assert.deepEqual([seen.status, seen.headers.get('content-type'), Buffer.from(await seen.arrayBuffer())], [200, 'image/jpeg', jpeg('on the hill')]);
  assert.equal((await as.mia(first)).status, 200);

  // Kai finds her by her whole username, and gets neither the photo nor word that there is one. Nor does anyone who is not signed in.
  const [found] = (await (await as.kai('/search?q=@mialaurent')).json()).users;
  assert.deepEqual([found.id, 'photo' in found, found.picture], ['mia', false, MADE_UP]);
  assert.deepEqual([(await as.kai(first)).status, (await nobody(first)).status], [404, 401]);
  // What an open page is sent when she changes it follows the same rule: it is worked out for whoever gets it, not for her.
  const rows = store.requestUser.run('mia', () => ['kai', 'ava'].map((uid) => store.humanUser(store.state.users.find((u) => u.id === 'mia'), uid)));
  assert.deepEqual(rows.map((u) => 'photo' in u), [false, true]);

  // A new one has an address of its own, and the file of the old one goes; a start keeps the one that is in use.
  assert.equal(await put(jpeg('by the sea')), 200);
  const second = await path();
  assert.notEqual(second, first);
  assert.equal((await as.ava(first)).status, 404);
  assert.deepEqual(await files(), [second.split('/').at(-1)]);
  await new Store({ dataFile }).init();
  assert.equal((await as.ava(second)).status, 200);

  assert.equal((await as.mia('/profile/photo', 'DELETE')).status, 200);
  assert.deepEqual([(await miaTo('ava')).picture, await files(), (await as.ava(second)).status], [MADE_UP, [], 404]);
});
