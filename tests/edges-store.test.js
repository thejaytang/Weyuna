import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';

// As tests/edges.test.js, for src/store.js: each rule here could be taken out of the code and no other test noticed.
async function world(t, { disk = false } = {}) {
  const dir = disk && await mkdtemp(join(tmpdir(), 'weyuna-edges-'));
  if (dir) t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = dir ? join(dir, 'state.json') : undefined, store = new Store({ demoReplies: false, dataFile });
  await store.init();
  const s = store.state, as = (uid, f) => store.requestUser.run(uid, f);
  return { store, s, as, dataFile, chat: (id) => s.conversations.find((c) => c.id === id), agent: (uid) => s.agents.find((a) => a.uid === uid) };
}
const refused = (status) => (error) => error.status === status;

test('a state file of another kind stops the start and stays as it is', async (t) => {
  const { dataFile } = await world(t, { disk: true }), whole = JSON.parse(await readFile(dataFile, 'utf8'));
  for (const wrong of [null, 7, [], { ...whole, version: 2 }, { ...whole, users: {} }, { ...whole, conversations: undefined }, { ...whole, messages: null }]) {
    await writeFile(dataFile, JSON.stringify(wrong));
    await assert.rejects(new Store({ dataFile }).init(), /unsupported format/);
    assert.equal(await readFile(dataFile, 'utf8'), JSON.stringify(wrong));
  }
});

test('a call the server stopped in counts until the last save, and data URLs of every form become files', async (t) => {
  const { store, as, dataFile } = await world(t, { disk: true });
  const { id } = await as('ava', () => store.startCall('chat-mia', 'voice', 'p1'));
  const { id: letter } = await as('ava', () => store.sendMessage('chat-mia', { text: 'See this' }));
  await store.persist();
  const saved = JSON.parse(await readFile(dataFile, 'utf8')), at = new Date(Date.now() - 3_600_000).toISOString();
  saved.updatedAt = at;
  saved.messages.find((m) => m.id === letter).attachments = ['data:text/plain,hello%20there', 'data:text/plain;base64,aGk=', 'data:broken'].map((url, i) => ({ id: `a${i}`, name: `${i}.txt`, url }));
  await writeFile(dataFile, JSON.stringify(saved));
  const next = new Store({ demoReplies: false, dataFile });
  await next.init();
  const call = next.state.calls.find((v) => v.id === id);
  assert.deepEqual([call.status, call.endedAt, call.joined], ['missed', at, []]);
  assert.deepEqual(next.state.messages.find((m) => m.id === letter).attachments.map((a) => [a.size, a.stored, 'url' in a]), [[11, true, false], [2, true, false], [0, true, false]]);
});

test('an agent shows as here for a minute after it was heard', async (t) => {
  const { store, agent } = await world(t);
  agent('mia/dots').demo = false;
  assert.equal(store.isOnline('mia/dots'), false);
  store.lastAgentSeen.set('mia/dots', Date.now() - 59_000);
  assert.equal(store.isOnline('mia/dots'), true);
  store.lastAgentSeen.set('mia/dots', Date.now() - 61_000);
  assert.equal(store.isOnline('mia/dots'), false);
  store.lastAgentSeen.set('mia/dots', Date.now());
  agent('mia/dots').revoked = true;
  assert.equal(store.isOnline('mia/dots'), false);
});
