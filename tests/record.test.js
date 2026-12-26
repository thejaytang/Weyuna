import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';

function fixture() {
  const store = new Store({ demoReplies: false });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  return { store, c, s: store.state, as: (uid, fn) => store.requestUser.run(uid, fn) };
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

test('a result a person proposes keeps when each person confirmed, the proposer from the start', async () => {
  const { store, c, as } = fixture();
  const { id } = await as('mia', () => store.proposeOutcome(c.id, { text: 'Split the cabin evenly', sourceId: 'm-trip-1', people: ['ava', 'leo'] }));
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
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json');
  await copyFile(new URL('./fixtures/state-before-join.json', import.meta.url), dataFile);
  const before = JSON.parse(await readFile(dataFile, 'utf8')).conversations.find((v) => v.id === 'chat-trip').outcomes;
  const store = new Store({ dataFile, demoReplies: false });
  await store.init();
  const { outcomes } = store.state.conversations.find((v) => v.id === 'chat-trip');
  assert.deepEqual(outcomes, before.map(({ kind: _kind, ...o }) => o)); // what tells plans from decisions is gone
  assert.equal(outcomes.find((v) => v.status === 'agreed').confirmedAt, undefined);

  // One still waiting when the new version started: Leo had confirmed, with no time kept.
  const { c, as, store: live } = fixture(), o = c.outcomes.find((v) => v.id === 'o-trip');
  delete o.confirmedAt;
  await as('mia', () => live.respondOutcome(c.id, o.id, { action: 'confirm' }));
  assert.deepEqual([o.confirmedBy, o.confirmedAt], [['leo', 'mia'], { mia: o.agreedAt }]);
});

test('agents in a talk are told who has said yes on every route, and not when; people and agents outside it get none of the result', async (t) => {
  const keys = { mia: 'm'.repeat(43), leo: 'l'.repeat(43), ava: 'a'.repeat(43), sora: 's'.repeat(43) };
  const store = new Store({ demoReplies: false }), server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const send = (path, method, body, headers) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method,
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: body && JSON.stringify(body) });
  const people = {};
  for (const [uid, key] of Object.entries(keys)) {
    const cookie = (await send('/api/login', 'POST', { key })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method = 'GET', body) => send(`/api${path}`, method, body, { cookie });
  }
  const agent = async (owner, input) => {
    const authorization = `Bearer ${(await (await people[owner]('/agents', 'POST', input)).json()).token}`;
    return { http: async (path) => (await send(`/api/agent/v1${path}`, 'GET', undefined, { authorization })).json(),
      tool: async (name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { authorization })).json()).result };
  };
  // Leo's muse is open in the chat; Mia's dots is only a party; Ava's pip is open in the chat and outside the talk.
  const muse = await agent('leo', { action: 'rotate', uid: 'leo/muse' }), dots = await agent('mia', { action: 'rotate', uid: 'mia/dots' });
  const pip = await agent('ava', { action: 'create', name: 'pip' });
  assert.equal((await people.ava('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['ava/pip'] })).status, 200);
  await dots.tool('check_inbox');
  assert.equal((await people.mia('/conversations/chat-trip/outcomes/o-trip', 'PATCH', { action: 'confirm' })).status, 200);
  const { confirmedAt } = store.state.conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === 'o-trip');
  assert.deepEqual(Object.keys(confirmedAt), ['leo', 'mia']);

  const talk = '/conversations/chat-trip/negotiations/n-trip', chat = { chatId: 'chat-trip' }, talkArgs = { ...chat, negotiationId: 'n-trip' };
  const saysWho = (o) => { assert.deepEqual([o.id, o.confirmedBy], ['o-trip', ['leo', 'mia']]); for (const at of Object.values(confirmedAt)) assert.ok(!JSON.stringify(o).includes(at)); };
  for (const a of [muse, dots]) {
    const synced = (await a.http('/sync?cursor=u0')).events.findLast((e) => e.type === 'outcome.changed').outcome;
    for (const o of [synced, (await a.http(talk)).outcome, (await a.tool('read_negotiation', talkArgs)).structuredContent.outcome]) saysWho(o);
  }
  saysWho((await dots.tool('check_inbox')).structuredContent.waiting.find((e) => e.outcome).outcome);
  saysWho((await muse.http('/conversations/chat-trip/outcomes')).outcomes.find((o) => o.id === 'o-trip'));
  saysWho((await muse.tool('read_outcomes', chat)).structuredContent.outcomes.find((o) => o.id === 'o-trip'));

  const views = {
    'pip sync': await pip.http('/sync?cursor=u0'), 'pip snapshot': await pip.http('/sync'), 'pip outcomes': await pip.http('/conversations/chat-trip/outcomes'),
    'pip talk': await pip.http(talk), 'pip inbox': await pip.tool('check_inbox'), 'pip read_outcomes': await pip.tool('read_outcomes', chat),
    'pip read_negotiation': await pip.tool('read_negotiation', talkArgs),
  };
  for (const uid of ['ava', 'sora']) {
    views[`${uid} snapshot`] = await (await people[uid]('/bootstrap')).json();
    views[`${uid} search`] = await (await people[uid]('/search?q=10:05')).json();
    views[`${uid} answer`] = await (await people[uid]('/conversations/chat-trip/outcomes/o-trip', 'PATCH', { action: 'confirm' })).json();
  }
  for (const [name, view] of Object.entries(views)) {
    for (const trace of ['o-trip', 'takes the 10:05 train', ...Object.values(confirmedAt)]) assert.ok(!JSON.stringify(view).includes(trace), `${name} shows ${trace}`);
  }
  assert.ok(views['pip sync'].events.length && views['pip snapshot'].nextCursor && views['ava snapshot'].conversations.length);
});
