import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const as = (store, uid, f) => store.requestUser.run(uid, f);

test('a dropped line keeps its person in a call for a moment; longer, or a sign-out, takes them out', async (t) => {
  const store = new Store({ demoReplies: false }), server = await createApp({ store, loginKeys: { mia: 'm'.repeat(43) } });
  store.graceMs = 120;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, cookie) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: JSON.stringify(body) });
  const cookie = (await post('/api/login', { key: 'm'.repeat(43) })).headers.get('set-cookie').split(';')[0];
  const online = async (n) => { while ((store.connections.get('mia') || 0) !== n) await wait(5); };
  const listen = async () => { const c = new AbortController(); (await fetch(`${base}/api/events`, { headers: { cookie }, signal: c.signal })).text().catch(() => {}); await online(1); return c; };
  const { id } = await as(store, 'ava', () => store.startCall('chat-studio', 'voice'));
  for (const uid of ['mia', 'leo']) await as(store, uid, () => store.joinCall(id));
  const joined = () => store.state.calls.find((v) => v.id === id).joined;

  let line = await listen();
  line.abort(); await online(0); await wait(50);
  line = await listen(); await wait(150);
  assert.deepEqual(joined(), ['ava', 'mia', 'leo']);
  line.abort(); await online(0); await wait(200);
  assert.deepEqual(joined(), ['ava', 'leo']);

  await as(store, 'mia', () => store.joinCall(id));
  await listen();
  store.graceMs = 60_000;
  assert.equal((await post('/api/logout', {}, cookie)).status, 200);
  await online(0); await wait(30);
  assert.deepEqual(joined(), ['ava', 'leo']);
});

test('a call is on one page of a person: joined on another it moves there, and what the first still sends ends nothing', async () => {
  const store = new Store({ demoReplies: false });
  await store.init();
  const { id } = await as(store, 'ava', () => store.startCall('chat-studio', 'voice', 'desk')), now = () => store.state.calls.find((v) => v.id === id);
  await as(store, 'mia', () => store.joinCall(id, 'laptop'));
  await as(store, 'mia', () => store.startCall('chat-studio', 'voice', 'phone')); // the call button, on the phone
  assert.deepEqual([now().joined, now().pages.mia], [['ava', 'mia'], 'phone']);
  await as(store, 'mia', () => store.endCall(id, 'laptop'));
  assert.deepEqual([now().status, now().joined], ['active', ['ava', 'mia']]);
  await as(store, 'mia', () => store.endCall(id, 'phone'));
  assert.equal(now().status, 'ended');
});

test('the server ends a call nobody answers, and leaves an answered one alone', async () => {
  const store = new Store({ demoReplies: false });
  await store.init();
  store.ringMs = 60;
  const missed = await as(store, 'ava', () => store.startCall('chat-mia', 'voice')), taken = await as(store, 'ava', () => store.startCall('chat-studio', 'voice'));
  await as(store, 'leo', () => store.joinCall(taken.id));
  await wait(120);
  const status = (call) => store.state.calls.find((v) => v.id === call.id).status;
  assert.deepEqual([status(missed), status(taken)], ['missed', 'active']);
});

test('a call the server stopped in the middle of is over when it starts again', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-calls-')), dataFile = join(dir, 'state.json');
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const before = new Store({ demoReplies: false, dataFile });
  await before.init();
  const rang = await as(before, 'ava', () => before.startCall('chat-mia', 'voice')), talked = await as(before, 'ava', () => before.startCall('chat-studio', 'voice'));
  await as(before, 'leo', () => before.joinCall(talked.id));
  const after = new Store({ demoReplies: false, dataFile });
  await after.init();
  const over = (call) => { const { status, joined, endedAt } = after.state.calls.find((v) => v.id === call.id); return [status, joined, endedAt <= new Date().toISOString()]; };
  assert.deepEqual([over(rang), over(talked)], [['missed', [], true], ['ended', [], true]]);
  assert.equal(after.state.messages.filter((m) => [rang.id, talked.id].includes(m.call?.id)).length, 2);
  assert.notEqual((await as(after, 'mia', () => after.startCall('chat-mia', 'voice'))).id, rang.id);
});
