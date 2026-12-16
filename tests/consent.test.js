import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

const MINUTE = 60_000;
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43) };

// Leo signs in here, so he is a real person: nobody approves for him.
async function fixture(t, store = new Store({ demoReplies: false }), demo = false) {
  const server = await createApp({ store, demo, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const human = async (uid) => {
    const cookie = (await call('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => call(`/api${path}`, method, body, { cookie });
  };
  const ava = await human('ava'), mia = await human('mia'), leo = await human('leo');
  const token = async (owner, uid, tier) => {
    const { token } = await (await owner('/agents', 'POST', { action: 'rotate', uid })).json();
    if (tier) await owner('/agents', 'POST', { action: 'tier', uid, tier });
    return token;
  };
  const agent = (t) => (path, method, body) => call(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${t}` });
  let id = 0;
  const mcp = async (t, name, args) => (await (await call('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { authorization: `Bearer ${t}`, accept: 'application/json, text/event-stream' })).json());
  const handOff = (body = {}) => mia('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-pay', agentUid: 'mia/dots', ...body });
  const talk = (nid) => store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.id === nid);
  const decide = (client, nid, action) => client(`/conversations/chat-trip/negotiations/${nid}`, 'PATCH', { action });
  return { store, call, ava, mia, leo, token, agent, mcp, handOff, talk, decide };
}

test('each person sets when agent conversations start; it is 10 minutes after the request unless they choose otherwise', async (t) => {
  const { leo } = await fixture(t);
  const settings = async () => (await (await leo('/bootstrap')).json()).settings;
  assert.equal((await settings()).agentTalks, '10m');
  for (const agentTalks of ['later', '5m', null, true]) assert.equal((await leo('/settings', 'PATCH', { agentTalks })).status, 400);
  for (const agentTalks of ['ask', 'now', '10m']) {
    assert.equal((await (await leo('/settings', 'PATCH', { agentTalks })).json()).settings.agentTalks, agentTalks);
  }
});

test('a hand-off is a request: it opens when the other owner approves, by default 10 minutes later, and the timer survives a restart', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-consent-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = join(dir, 'state.json');
  const store = new Store({ demoReplies: false, dataFile });
  const { mia, token, agent, handOff, talk } = await fixture(t, store);
  const started = await handOff();
  assert.equal(started.status, 201);
  const { negotiation: n } = await started.json();
  // Mia's tap is her approval; Leo has not chosen, so his side starts 10 minutes after the request.
  assert.deepEqual([n.status, n.approvedBy, Object.keys(n.approveAt)], ['pending', ['mia'], ['leo']]);
  assert.ok(Math.abs(Date.parse(n.approveAt.leo) - Date.now() - 10 * MINUTE) < MINUTE);
  assert.equal((await handOff()).status, 409);
  const dots = agent(await token(mia, 'mia/dots'));
  const say = () => dots('/conversations/chat-trip/messages', 'POST', { text: 'Shared pot?', negotiationId: n.id, clientMessageId: `t${Math.random()}` });
  assert.equal((await say()).status, 409);

  await store.expireNegotiations(Date.now() + 9 * MINUTE);
  assert.equal(talk(n.id).status, 'pending');
  // A restart keeps the due time: a fresh store reading the same file approves it when it is due.
  await store.writeQueue;
  const restarted = new Store({ demoReplies: false, dataFile });
  await restarted.init();
  await restarted.expireNegotiations(Date.now() + 11 * MINUTE);
  const reopened = restarted.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((v) => v.id === n.id);
  assert.deepEqual([reopened.status, reopened.approvedBy], ['open', ['mia', 'leo']]);
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  assert.equal(talk(n.id).status, 'open');
  assert.equal((await say()).status, 201);
});

test('"right away" opens at once; "ask me" waits for the owner, who approves or declines; others cannot decide', async (t) => {
  const { store, mia, leo, ava, token, agent, handOff, talk, decide } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const first = (await (await handOff()).json()).negotiation;
  assert.equal(first.status, 'open');
  await decide(mia, first.id, 'stop');

  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const asked = (await (await handOff()).json()).negotiation;
  assert.deepEqual([asked.status, asked.approveAt], ['pending', {}]);
  await store.expireNegotiations(Date.now() + 60 * MINUTE);
  assert.equal(talk(asked.id).status, 'pending');
  assert.equal((await decide(ava, asked.id, 'approve')).status, 404);
  assert.equal((await decide(mia, asked.id, 'approve')).status, 409);
  assert.equal((await decide(leo, asked.id, 'maybe')).status, 400);
  assert.equal((await decide(leo, asked.id, 'approve')).status, 200);
  assert.equal(talk(asked.id).status, 'open');
  assert.equal((await decide(leo, asked.id, 'approve')).status, 409);
  assert.equal((await decide(leo, asked.id, 'decline')).status, 409);
  await decide(leo, asked.id, 'stop');

  const declined = (await (await handOff()).json()).negotiation;
  assert.equal((await decide(leo, declined.id, 'decline')).status, 200);
  assert.deepEqual([talk(declined.id).status, talk(declined.id).declinedBy], ['declined', 'leo']);
  const dots = agent(await token(mia, 'mia/dots'));
  assert.equal((await dots('/conversations/chat-trip/messages', 'POST', { text: 'Hi', negotiationId: declined.id, clientMessageId: 'd' })).status, 409);
  assert.equal((await handOff()).status, 201);
});

test('a request nobody approved before its deadline comes back to the person who made it', async (t) => {
  const { store, leo, handOff, talk } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const { negotiation: n } = await (await handOff({ within: 1 })).json();
  await store.expireNegotiations(Date.now() + 2 * 60 * MINUTE);
  assert.equal(talk(n.id).status, 'expired');
  assert.ok(store.state.messages.some((m) => m.expired === n.id && m.privateTo === 'mia'));
});

test('the settled-talks guardrail counts talks that ran, not requests still waiting or declined', async (t) => {
  const { ava, leo, handOff, decide } = await fixture(t, new Store({ demoReplies: false }), true);
  const settled = async () => (await (await ava('/metrics')).json()).guardrails.negotiationsSettledPercent;
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const { negotiation: n } = await (await handOff()).json();
  assert.equal(await settled(), 100);
  await decide(leo, n.id, 'decline');
  assert.equal(await settled(), 100);
});

test('an agent that may speak requests a talk over MCP with people in its chat; every owner approves, however many parties', async (t) => {
  const { store, ava, mia, leo, token, mcp, talk, decide } = await fixture(t);
  const muse = await token(leo, 'leo/muse');
  const request = (args) => mcp(muse, 'request_talk', { chatId: 'chat-trip', ...args });
  assert.equal((await request({ people: ['mia'], topic: 'Train times' })).error.code, -32602);
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const refused = async (args) => (await request(args)).result.isError;
  assert.ok(await refused({ people: ['leo'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['nina'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['ava'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['mia'], messageId: 'm-mia-1' }));
  assert.ok(await refused({ people: ['mia'] }));
  assert.ok(await refused({ people: [] }));
  assert.equal((await mcp(muse, 'request_talk', { chatId: 'chat-mia', people: ['mia'], topic: 'x' })).result.isError, true);

  // The requesting agent's owner decides too: Leo and Mia both keep the 10-minute default.
  const one = (await request({ people: ['mia'], topic: 'Who books the train?' })).result.structuredContent.negotiation;
  assert.deepEqual([one.status, one.parties, one.startedBy, one.subject, one.approvedBy, Object.keys(one.approveAt).sort()],
    ['pending', ['leo/muse', 'mia/dots'], 'leo', 'Who books the train?', [], ['leo', 'mia']]);
  assert.ok(!(await refused({ people: ['mia'], messageId: 'm-trip-pay' })));
  assert.ok(await refused({ people: ['mia'], messageId: 'm-trip-pay' }));

  await ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  await ava('/settings', 'PATCH', { agentTalks: 'now' });
  await mia('/settings', 'PATCH', { agentTalks: 'ask' });
  const three = (await request({ people: ['mia', 'ava'], topic: 'Cabin chores' })).result.structuredContent.negotiation;
  assert.deepEqual([three.status, three.parties, three.approvedBy.sort()], ['pending', ['leo/muse', 'mia/dots', 'ava/pip'], ['ava', 'leo']]);
  assert.equal((await decide(mia, three.id, 'approve')).status, 200);
  assert.equal(talk(three.id).status, 'open');
  assert.ok(store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.length >= 3);
});
