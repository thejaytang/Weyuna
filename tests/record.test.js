import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';

function fixture() {
  const store = new Store({ demoReplies: false });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  return { store, c, s: store.state, as: (uid, fn) => store.requestUser.run(uid, fn) };
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

test('a result a person proposes keeps when each person confirmed, the proposer from the start', async () => {
  const { store, c, as } = fixture();
  const { id } = await as('mia', () => store.proposeOutcome(c.id, { kind: 'decision', text: 'Split the cabin evenly', sourceId: 'm-trip-1', people: ['ava', 'leo'] }));
  const o = c.outcomes.find((v) => v.id === id);
  assert.deepEqual(o.confirmedAt, { mia: o.at });
  await pause();
  await as('leo', () => store.respondOutcome(c.id, id, { action: 'confirm' }));
  await pause();
  await as('ava', () => store.respondOutcome(c.id, id, { action: 'confirm' }));
  assert.deepEqual(o.confirmedBy, ['mia', 'leo', 'ava']);
  const times = o.confirmedBy.map((uid) => o.confirmedAt[uid]);
  assert.ok(times[0] < times[1] && times[1] < times[2], times.join(' '));
  assert.equal(o.agreedAt, o.confirmedAt.ava);
});

test("a talk's result keeps when each owner confirmed; one who declines is named with the time", async () => {
  const { store, c, as } = fixture(), o = c.outcomes.find((v) => v.id === 'o-trip'), leo = o.confirmedAt.leo;
  assert.ok(Date.parse(leo) > Date.parse(o.at));
  await as('mia', () => store.respondOutcome(c.id, o.id, { action: 'confirm' }));
  assert.deepEqual(o.confirmedAt, { leo, mia: o.agreedAt });

  const other = fixture(), p = other.c.outcomes.find((v) => v.id === 'o-trip');
  await other.as('mia', () => other.store.respondOutcome(c.id, p.id, { action: 'decline' }));
  assert.deepEqual([p.declinedBy, Object.keys(p.confirmedAt)], ['mia', ['leo']]);
  assert.ok(Date.parse(p.endedAt));
});

test('a result stored before these times loads without any, and gets one only for whoever confirms from now on', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-record-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = join(dir, 'state.json');
  await copyFile(new URL('./fixtures/state-before-join.json', import.meta.url), dataFile);
  const before = JSON.parse(await readFile(dataFile, 'utf8')).conversations.find((v) => v.id === 'chat-trip').outcomes;
  const store = new Store({ dataFile, demoReplies: false });
  await store.init();
  const { outcomes } = store.state.conversations.find((v) => v.id === 'chat-trip');
  assert.deepEqual(outcomes, before);
  assert.equal(outcomes.find((v) => v.status === 'agreed').confirmedAt, undefined);

  // One still waiting when the new version started: Leo had confirmed, with no time kept.
  const { c, as, store: live } = fixture(), o = c.outcomes.find((v) => v.id === 'o-trip');
  delete o.confirmedAt;
  await as('mia', () => live.respondOutcome(c.id, o.id, { action: 'confirm' }));
  assert.deepEqual([o.confirmedBy, o.confirmedAt], [['leo', 'mia'], { mia: o.agreedAt }]);
});
