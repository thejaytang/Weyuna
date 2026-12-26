import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { upgrade } from '../src/agents.js';
import { demoNote } from '../src/demo.js';
import { Store, asAgent, handAll, letWrite, talkOn, woken } from './world.js';
import { createApp } from '../server.js';

async function fixture(t, loginKeys) {
  const store = new Store({ demoReplies: false }), server = await createApp({ store, loginKeys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const call = (path, method = 'GET', body, headers = {}) => fetch(url + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  async function human(uid) {
    const login = await call('/login', 'POST', { key: server.loginKeys[uid] });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    return (p, method, body) => call(p, method, body, { cookie });
  }
  const ava = await human('ava'), mia = await human('mia');
  const agent = (token) => asAgent(store, token, (path, method, body) => call(`/agent/v1${path}`, method, body, { authorization: `Bearer ${token}` }));
  async function credential(uid) {
    const response = await mia('/agents', 'POST', { action: 'rotate', uid });
    assert.equal(response.status, 200);
    return (await response.json()).token;
  }
  return { ava, mia, call, agent, credential, human, store };
}

test('interface language belongs to one human, supports switching back, and rejects other languages atomically', async (t) => {
  const { ava, mia } = await fixture(t);
  const settings = async (client) => (await (await client('/bootstrap')).json()).settings;
  assert.equal((await settings(ava)).language, 'en');
  assert.equal((await (await ava('/settings', 'PATCH', { language: 'zh-CN' })).json()).settings.language, 'zh-CN');
  assert.equal((await settings(mia)).language, 'en');
  const before = await settings(ava);
  for (const language of ['zh-TW', 'fr', null]) {
    assert.equal((await ava('/settings', 'PATCH', { language, sound: !before.sound })).status, 400);
  }
  assert.deepEqual(await settings(ava), before);
  await ava('/settings', 'PATCH', { language: 'en' });
  assert.equal((await settings(ava)).language, 'en');
});

test('an answer calls the agent it is for and nobody else\'s; pages hold what it was given; its reply is idempotent', async (t) => {
  const { ava, mia, agent, credential, call, store } = await fixture(t);
  const token = await credential('mia/dots');
  const dots = agent(token), duvet = agent(await credential('mia/duvet'));
  const init = await (await dots('/sync')).json();
  assert.equal(init.self.uid, 'mia/dots');
  // Of a chat in which it was given nothing it does not hear that there is one. In the other it is in a talk.
  const path = '/conversations/chat-mia/messages', trip = { id: 'chat-trip', type: 'group', title: 'Alpine Weekend' };
  assert.deepEqual([init.conversations, (await dots(path)).status], [[trip], 404]);
  handAll(store, 'mia/dots', 'chat-mia');
  assert.deepEqual((await (await dots('/sync')).json()).conversations, [{ id: 'chat-mia', type: 'direct', peer: { uid: 'ava', type: 'human', displayName: 'Ava Chen' } }, trip]);
  const { messages: latest, nextCursor } = await (await dots(`${path}?limit=2`)).json();
  const older = await (await dots(`${path}?limit=4&before=${nextCursor}`)).json();
  assert.deepEqual([older.messages.length, older.nextCursor, nextCursor, [...older.messages, ...latest].some((m) => 'seq' in m)], [3, null, latest[0].id, false]);
  assert.ok(older.messages.every((m) => m.sentAt < latest[0].sentAt));
  assert.equal(older.messages[1].content.attachments[0].name, 'onboarding-preview.png');
  assert.equal((await dots('/conversations/chat-sora/messages')).status, 404);
  assert.equal((await call('/bootstrap')).status, 401);
  assert.equal((await call('/events', 'GET', undefined, { authorization: `Bearer ${token}` })).status, 403);
  assert.equal((await mia('/conversations/chat-sora/messages', 'POST', { text: 'wrong chat' })).status, 404);
  const syncPath = `/sync?wait=1&cursor=${init.nextCursor}`;
  const waiting = dots(syncPath);
  store.connections.set('mia', 1); // she is here, so nothing goes to it for her
  await woken(store, 'mia/dots', 'chat-mia');
  const { message: line } = await (await dots(path, 'POST', { text: 'Mia is on her way', clientMessageId: 'line' })).json();
  await waiting;
  const from = (await (await dots('/sync')).json()).nextCursor, other = (await (await duvet('/sync')).json()).nextCursor;
  // Nobody calls an agent by its name: that goes to the chat, and to no agent.
  const { message: named } = await (await ava(path, 'POST', { text: '@mia/dots Hello?', mentions: ['mia/dots'] })).json();
  const { message: question } = await (await ava(path, 'POST', { text: 'With @Mia herself?', mentions: ['mia'], replyToId: line.id })).json();
  const [{ events: [first, ...rest] }, { events: none }] = await Promise.all([dots(`/sync?cursor=${from}`), duvet(`/sync?cursor=${other}`)].map(async (r) => (await r).json()));
  assert.deepEqual([named.mentions, first.delivery, first.message.id, first.message.sender, rest, none], [[], 'mentioned', question.id, { uid: 'ava', type: 'human', displayName: 'Ava Chen' }, [], []]);
  // Who is meant in it stands there as words, and by no ID.
  assert.deepEqual([first.message.replyToId, 'mentions' in first.message, first.message.content.text], [line.id, false, 'With @Mia herself?']);
  assert.ok(Number.isFinite(Date.parse(first.message.sentAt)));
  const body = { replyToId: question.id, text: 'Hello Ava', clientMessageId: 'reply-1', senderId: 'ava' };
  assert.equal((await duvet(path, 'POST', body)).status, 404);
  const sent = await dots(path, 'POST', body);
  assert.equal(sent.status, 201);
  const { message } = await sent.json();
  assert.equal(message.sender.uid, 'mia/dots');
  assert.equal(message.sender.type, 'agent');
  assert.equal((await dots(path, 'POST', { ...body, replyToId: message.id, clientMessageId: 'loop' })).status, 403);
  assert.equal((await (await dots(path, 'POST', body)).json()).message.id, message.id);
  assert.equal((await dots(path, 'POST', { ...body, text: 'different' })).status, 409);
  const reacted = await (await mia(`/messages/${message.id}/reactions`, 'POST', { emoji: '👍' })).json();
  assert.ok(!('signature' in reacted.message || 'clientMessageId' in reacted.message));
  const humanView = await (await ava('/bootstrap')).json();
  assert.equal(humanView.messages.filter((m) => m.id === message.id).length, 1);
  assert.ok(!JSON.stringify(humanView).includes('"hash"'));
  // Taken back, it is told by its number; of a line that was never its own it hears nothing.
  const since = (await (await dots('/sync')).json()).nextCursor;
  for (const { id } of [named, question]) await ava(`/messages/${id}`, 'DELETE');
  const removed = (await (await dots(`/sync?cursor=${since}`)).json()).events;
  assert.deepEqual(removed.map((e) => [e.type, e.message.id, e.message.content]), [['message.deleted', question.id, null]]);
});

test('binding, per-chat grants, access changes, rotation and revocation also cover pending polls', async (t) => {
  const { ava, mia, agent } = await fixture(t);
  const account = await (await mia('/agents', 'POST', { action: 'create', name: 'my-client' })).json();
  assert.equal(account.uid, 'mia/my-client');
  const client = agent(account.token);
  const first = await (await client('/sync')).json();
  assert.equal(first.conversations.length, 0);
  const path = '/conversations/chat-mia/agents';
  assert.equal((await ava(path, 'PATCH', { openAgents: [account.uid] })).status, 403);
  assert.equal((await mia(path, 'PATCH', { openAgents: [account.uid] })).status, 200);
  assert.equal((await client('/conversations/chat-mia/messages')).status, 404);
  assert.equal((await ava('/conversations/chat-mia/request', 'PATCH', { uid: account.uid, decision: 'accept' })).status, 200);
  const change = await (await client(`/sync?cursor=${first.nextCursor}`)).json();
  assert.equal(change.events.find((e) => e.type === 'access.changed').accessible, true);
  // It is in, and has been given nothing.
  assert.equal((await client('/conversations/chat-mia/messages')).status, 404);
  // Another agent coming in is no news about its own access: the line in the chat says it.
  assert.equal((await mia(path, 'PATCH', { openAgents: [account.uid, 'mia/dots'] })).status, 200);
  assert.deepEqual((await (await client(`/sync?cursor=${change.nextCursor}`)).json()).events.map((e) => e.type), []);
  // Who is there it learns with a goal that may ask them, and not before.
  const goal = async (alone) => (await (await mia('/conversations/chat-mia/goals', 'POST', { agentUid: account.uid, text: 'Find a day', alone })).json()).message.id, who = async (q) => { const r = await client(`/conversations/chat-mia/participants?q=${q}`); return r.status === 200 ? (await r.json()).participants.map((v) => [v.uid, v.mentionable]) : r.status; };
  await goal(true);
  assert.equal(await who('Ava'), 403);
  await goal(false);
  assert.deepEqual([await who('my-client'), await who('Ava')], [[[account.uid, false]], [['ava', true]]]);
  await mia(path, 'PATCH', { openAgents: [] });
  const lost = await (await client(`/sync?cursor=${change.nextCursor}`)).json();
  assert.equal(lost.events.findLast((e) => e.type === 'access.changed').accessible, false);
  assert.equal((await client('/conversations/chat-mia/messages')).status, 404);
  const pending = client(`/sync?cursor=${lost.nextCursor}&wait=3`);
  const rotated = await (await mia('/agents', 'POST', { action: 'rotate', uid: account.uid })).json();
  assert.equal((await pending).status, 401);
  assert.equal((await agent(rotated.token)('/sync')).status, 200);
  await mia('/agents', 'POST', { action: 'revoke', uid: account.uid });
  assert.equal((await agent(rotated.token)('/sync')).status, 401);
});

test('an away agent answers what asks its owner: a question in a direct chat, a mention of them in a group; presence is checked again on send', async (t) => {
  const { mia, ava, agent, credential } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const dm = '/conversations/chat-mia/messages', group = '/conversations/chat-studio/messages';
  const send = async (path, mentions = [], more) => (await (await ava(path, 'POST', { text: 'What time?', mentions, ...more })).json()).message;
  const reply = (path, m) => dots(path, 'POST', { replyToId: m.id, clientMessageId: m.id, text: 'Can help' });
  assert.equal((await reply(dm, await send(dm, [], { text: 'I am home' }))).status, 404);
  const helped = await reply(dm, await send(dm)), { message: mine } = await helped.json();
  assert.equal(helped.status, 201);
  assert.equal((await reply(group, await send(group))).status, 404);
  assert.equal((await reply(group, await send(group, ['leo']))).status, 404);
  assert.equal((await reply(group, await send(group, ['mia']))).status, 201);
  assert.equal((await reply(group, await send(group, ['mia/dots']))).status, 403);
  // Mentioning the absent owner reaches the person later and makes their delegate eligible now.
  const asked = await ava(dm, 'POST', { text: '@mia when?', mentions: ['mia'] });
  assert.equal(asked.status, 201);
  assert.equal((await reply(dm, (await asked.json()).message)).status, 201);
  assert.equal((await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').mentions, 1);
  // Once the owner has answered in the chat, their agent does not answer after them.
  const answered = await send(dm);
  assert.equal((await mia(dm, 'POST', { text: 'No, sorry' })).status, 201);
  assert.equal((await reply(dm, answered)).status, 403);
  const beforeOnline = await send(dm);
  const stream = await mia('/events');
  try {
    assert.equal((await dots('/conversations/chat-mia/participants?q=mia')).status, 403, 'an agent reads nowhere who is here');
    assert.equal((await reply(dm, beforeOnline)).status, 403);
    assert.equal((await reply(dm, await send(dm))).status, 403);
    assert.equal((await reply(dm, await send(dm, [], { replyToId: mine.id }))).status, 201);
  } finally { await stream.body.cancel(); }
});

test('upgrading an existing history never grants an agent access implicitly', () => {
  const old = { settings: {}, calls: [], conversations: [{ id: 'chat-mia', type: 'direct', memberIds: ['ava','mia'] }],
    messages: [{ id: 'existing', conversationId: 'chat-mia', createdAt: '2025-01-03T00:00:00Z', text: 'Keep this' }] };
  upgrade(old);
  upgrade(old);
  assert.deepEqual(old.conversations[0].openAgents, []);
  assert.deepEqual(old.agents, []);
  assert.deepEqual(old.messages.map((m) => [m.seq, m.text]), [[1, 'Keep this']]);
});

test('a line that is edited is taken from the agent it was given to by itself, which then answers it no more; logout ends the human session', async (t) => {
  const { ava, agent, credential } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const path = '/conversations/chat-mia/messages';
  const question = await (await ava(path, 'POST', { text: 'Do you have a moment?' })).json();
  await ava(`/messages/${question.message.id}`, 'PATCH', { text: 'Never mind', mentions: [] });
  assert.equal((await dots(path, 'POST', { text: 'Late answer', clientMessageId: 'late', replyToId: question.message.id })).status, 404);
  const q2 = await (await ava(path, 'POST', { text: 'Ready?' })).json();
  const implicit = await (await dots(path, 'POST', { text: 'Ready', clientMessageId: 'latest' })).json();
  assert.equal(implicit.message.replyToId, q2.message.id);
  await ava('/logout', 'POST');
  assert.equal((await ava('/bootstrap')).status, 401);
});

test('one-click demo login is opt-in and only accepts a loopback browser', async (t) => {
  const { call } = await fixture(t);
  assert.equal((await call('/demo-login')).status, 404);
  const app = await createApp({ store: new Store({ demoReplies: false }), demoAutoLogin: 'ava' });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
  const base = `http://127.0.0.1:${app.address().port}/api`;
  const login = await fetch(`${base}/demo-login`, { redirect: 'manual' });
  assert.equal(login.status, 302);
  assert.equal(login.headers.get('location'), '/');
  const cookie = login.headers.get('set-cookie').split(';')[0], use = () => fetch(`${base}/bootstrap`, { headers: { cookie } });
  assert.equal((await use()).status, 200);
  // It lasts 12 hours from its last use: whoever uses it gets the same cookie for 12 more, at most once an hour.
  assert.equal((await use()).headers.get('set-cookie'), null);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 2 * 3_600_000 });
  // Not by an upload, which can be answered after someone else signed in here.
  const sent = await fetch(`${base}/conversations/chat-mia/files`, { method: 'POST', headers: { cookie, 'content-type': 'text/plain', 'x-file-name': 'a.txt' }, body: 'a' });
  assert.deepEqual([sent.status, sent.headers.get('set-cookie')], [201, null]);
  assert.match((await use()).headers.get('set-cookie'), new RegExp(`^${cookie};.*HttpOnly.*Max-Age=43200`));
  assert.equal((await use()).headers.get('set-cookie'), null);
});

test('demo mode lists the people, signs in as any of them, resets the data, and only for this computer', async (t) => {
  const { call } = await fixture(t);
  assert.equal((await (await call('/demo')).json()).people, null);
  const store = new Store({ demoReplies: false });
  const app = await createApp({ store, demo: true });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
  const base = `http://127.0.0.1:${app.address().port}/api`;
  assert.deepEqual((await (await fetch(`${base}/demo`)).json()).people, [{ uid: 'ava', name: 'Ava Chen' }, { uid: 'mia', name: 'Mia Laurent' }]);
  for (const path of ['/demo-login', '/demo-login?as=noah']) assert.equal((await fetch(base + path, { redirect: 'manual' })).status, 404, path);
  const as = async (uid, cookie = '') => (await fetch(`${base}/demo-login?as=${uid}`, { redirect: 'manual', headers: { cookie } })).headers.get('set-cookie').split(';')[0];
  const mia = await as('mia');
  assert.equal((await (await fetch(`${base}/bootstrap`, { headers: { cookie: mia } })).json()).currentUserId, 'mia');
  // Switching person ends the old session.
  const ava = await as('ava', mia);
  assert.equal((await fetch(`${base}/bootstrap`, { headers: { cookie: mia } })).status, 401);
  // A rebound Host is refused (fetch drops a custom Host header, so this uses node:http).
  const rebound = await new Promise((resolve, reject) => request(`${base}/demo-login?as=ava`, { headers: { host: 'evil.example.com' } },
    (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject).end());
  assert.equal(rebound, 404);

  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { cookie: ava, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post('/conversations/chat-mia/messages', { text: 'Before reset', clientMessageId: 'r1' })).status, 201);
  assert.equal((await post('/demo/reset', {})).status, 200);
  assert.ok(!store.state.messages.some((m) => m.text === 'Before reset'));
  const trip = store.state.conversations.find((c) => c.id === 'chat-trip');
  assert.deepEqual([trip.negotiations[0].status, trip.outcomes[0].confirmedBy], ['concluded', ['leo']]);
});

const people = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), noah: 'n'.repeat(43), nina: 'i'.repeat(43) };
const pendingFor = async (client, id) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === id)?.agentRequests;

test('an agent writes to people to answer them or for a goal of its owner, and starts no chat of its own', async (t) => {
  const { ava, mia, agent, credential, store } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  const send = (id, text, extra = {}) => dots(`/conversations/${id}/messages`, 'POST', { text, clientMessageId: text, ...extra });
  assert.equal((await send('chat-mia', 'unasked')).status, 404);
  assert.equal((await dots('/direct', 'POST', { peerUid: 'noah' })).status, 404);
  assert.equal((await mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' })).status, 400, 'there is no more leave to give');
  const goal = await woken(store, 'mia/dots', 'chat-mia'), posted = await send('chat-mia', 'hello from dots');
  assert.equal(posted.status, 201);
  assert.equal((await posted.json()).message.replyToId, null);
  await woken(store, 'mia/dots', 'chat-mia');
  assert.equal((await send('chat-mia', 'bad reply', { replyToId: 'missing' })).status, 403);
  assert.equal((await send('chat-mia', 'bad reply to that', { replyToId: 'missing', goalId: goal.id })).status, 400);
  // The owner is not notified about their own agent's message; the other person is.
  const unread = async (client) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').unread;
  assert.equal(await unread(mia), 0);
  assert.ok(await unread(ava) > 0);
});

test('refusals tell an agent client what to do: what is left to it, and which cursor or wait to send', async (t) => {
  const { agent, credential, store } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const error = async (response, status) => { assert.equal(response.status, status); return (await response.json()).error; };
  assert.match(await error(await dots('/conversations/chat-mia/messages'), 404), /you were given nothing in this chat/);
  handAll(store, 'mia/dots', 'chat-mia');
  assert.match(await error(await dots('/conversations/chat-mia/messages', 'POST', { text: 'Hi', clientMessageId: 'x' }), 403), /Anything else goes to your owner, as a note/);
  assert.match(await error(await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'x', sourceId: 'm-mia-1' }), 403), /only the result of a goal of your owner/);
  for (const cursor of ['nope', 'u99999']) assert.match(await error(await dots(`/sync?cursor=${cursor}`), 400), /pass the nextCursor of your last sync, or sync without a cursor/);
  assert.equal(await error(await dots('/sync?wait=99'), 400), 'Invalid wait: a whole number from 0 to 30');
  assert.match(await error(await dots('/conversations/chat-mia/messages?before=0'), 400), /^Invalid before: the nextCursor of the page you have/);
});

test('an agent joins a direct chat only when the other person accepts; blocking stops further requests', async (t) => {
  const { mia, agent, credential, human, store } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  letWrite(store, 'mia/dots');
  const noah = await human('noah');

  const { id } = (await (await mia('/conversations', 'POST', { type: 'direct', title: 'Noah', memberIds: ['noah'] })).json()).conversation;
  assert.equal((await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] })).status, 200);
  assert.equal((await dots(`/conversations/${id}/messages`, 'POST', { text: 'hi', clientMessageId: 'hi' })).status, 404);
  const [request] = await pendingFor(mia, id);
  assert.deepEqual([request.uid, request.approver, request.status], ['mia/dots', 'noah', 'pending']);
  assert.equal((await mia(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' })).status, 404);
  assert.equal((await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'maybe' })).status, 400);
  assert.equal((await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' })).status, 200);
  assert.equal((await dots(`/conversations/${id}/messages`, 'POST', { text: 'hi', clientMessageId: 'hi' })).status, 201);

  // Owner removes the agent and asks again; this time Noah declines, and then never wants to be asked again.
  await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: [] });
  assert.equal((await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] })).status, 200);
  const answer = async (decision) => (await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision })).status;
  assert.deepEqual([await answer('decline'), await answer('accept'), await answer('block'), await answer('block')], [200, 404, 200, 200]);
  assert.equal((await pendingFor(mia, id))[0].status, 'declined'); // for good is hers alone to know
  assert.equal((await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] })).status, 403);
});

test('the group owner approves other members\' agents; their own agents join at once', async (t) => {
  const { ava, mia, agent, human } = await fixture(t, people);
  const scout = await (await mia('/agents', 'POST', { action: 'create', name: 'scout' })).json();
  await mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/dots', 'mia/duvet', scout.uid] });
  assert.equal((await agent(scout.token)('/conversations/chat-studio/messages')).status, 404);
  assert.equal((await pendingFor(ava, 'chat-studio'))[0].approver, 'ava');
  const nina = await human('nina');
  assert.equal((await nina('/conversations/chat-studio/request', 'PATCH', { uid: scout.uid, decision: 'accept' })).status, 404);
  assert.equal((await ava('/conversations/chat-studio/request', 'PATCH', { uid: scout.uid, decision: 'block' })).status, 400);
  assert.equal((await ava('/conversations/chat-studio/request', 'PATCH', { uid: scout.uid, decision: 'decline' })).status, 200);
  const [no] = await pendingFor(mia, 'chat-studio');
  assert.deepEqual([no.status, no.answeredAt >= no.at], ['declined', true]);

  const relay = await (await ava('/agents', 'POST', { action: 'create', name: 'relay' })).json();
  await ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: [relay.uid] });
  assert.ok((await (await ava('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-studio').openAgents.includes(relay.uid));
});

test('owners retract what their agents said and mark agent activity as reviewed', async (t) => {
  const { ava, mia, agent, credential, store } = await fixture(t, people);
  const token = await credential('mia/dots');
  const dots = agent(token);
  letWrite(store, 'mia/dots');
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const { message } = await (await dots('/conversations/chat-mia/messages', 'POST', { text: 'Wrong date', clientMessageId: 'w' })).json();
  assert.equal((await ava(`/messages/${message.id}`, 'DELETE')).status, 403);
  assert.equal((await mia(`/messages/${message.id}`, 'DELETE')).status, 200);
  const seen = (await (await ava('/bootstrap')).json()).messages.find((m) => m.id === message.id);
  assert.deepEqual([seen.deleted, seen.retractedBy, seen.text], [true, 'mia', '']);
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events;
  assert.deepEqual(events.slice(-2).map((e) => [e.type, e.message.assist?.ended]), [['message.deleted', undefined], ['message.updated', 'stopped']]); // and its goal is over

  const before = Date.now();
  const settings = (await (await mia('/settings', 'PATCH', { agentsReviewed: true })).json()).settings;
  assert.ok(Date.parse(settings.agentsReviewedAt) >= before - 1000);
});

test('a person delegates a negotiation to their agent; it stays scoped, capped, stoppable and needs both people to confirm', async (t) => {
  const { mia, agent, credential, human, store } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  letWrite(store, 'mia/dots');
  const noah = await human('noah');
  const { id } = (await (await mia('/conversations', 'POST', { type: 'direct', title: 'Noah', memberIds: ['noah'] })).json()).conversation;
  await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] });
  await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  const ask = (await (await dots(`/conversations/${id}/messages`, 'POST', { text: 'Does Thursday 15:00 work?', clientMessageId: 'ask' })).json()).message;
  await (await noah(`/conversations/${id}/messages`, 'POST', { text: 'Private note for Mia only' })).json();

  const sage = await (await noah('/agents', 'POST', { action: 'create', name: 'sage' })).json();
  const helper = agent(sage.token);
  // Mia lets agent conversations start right away; Noah, who asks for one, has approved his side.
  await mia('/settings', 'PATCH', { agentTalks: 'now' });
  const { id: nid } = await talkOn(store, 'noah', id, { messageId: ask.id, agentUid: sage.uid });

  // Sage was never approved for the chat: it sees the negotiation and its topic, not the history.
  assert.equal((await helper(`/conversations/${id}/messages`)).status, 404);
  const view = await (await helper(`/conversations/${id}/negotiations/${nid}`)).json();
  assert.equal(view.negotiation.topic.id, ask.id);
  assert.equal((await helper(`/conversations/${id}/messages`, 'POST', { text: 'outside', clientMessageId: 'o' })).status, 404);

  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const miaUnread = async () => (await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === id).unread;
  const before = await miaUnread();
  const say = (client, text) => client(`/conversations/${id}/messages`, 'POST', { text, clientMessageId: text, negotiationId: nid });
  assert.equal((await say(helper, 'Noah is free after 16:00 on Thursday.')).status, 201);
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events;
  assert.equal(events.at(-1).delivery, 'negotiation');
  assert.equal(await miaUnread(), before);

  for (let i = 1; i < 20; i++) assert.equal((await say(i % 2 ? dots : helper, `turn ${i}`)).status, 201);
  assert.equal((await say(dots, 'one too many')).status, 409);

  const conclude = (client, summary) => client(`/conversations/${id}/negotiations/${nid}/conclude`, 'POST', { summary });
  assert.equal((await conclude(dots, '')).status, 400);
  assert.equal((await conclude(dots, 'Thursday 16:30, video call.')).status, 200);
  assert.equal((await conclude(helper, 'again')).status, 409);
  const patch = (client, action) => client(`/conversations/${id}/negotiations/${nid}`, 'PATCH', { action });
  assert.equal((await patch(noah, 'stop')).status, 409);
  assert.equal((await patch(noah, 'confirm')).status, 400); // the result is what people confirm
  const { outcomeId } = (await (await dots(`/conversations/${id}/negotiations/${nid}`)).json()).negotiation;
  for (const [who, status] of [[noah, 200], [noah, 409], [mia, 200]]) assert.equal((await who(`/conversations/${id}/outcomes/${outcomeId}`, 'PATCH', { action: 'confirm' })).status, status);
  const done = (await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === id).negotiations[0];
  assert.deepEqual([done.status, done.summary, done.confirmedBy], ['concluded', 'Thursday 16:30, video call.', ['noah', 'mia']]);
  const agreed = (await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === id).outcomes[0];
  assert.deepEqual([agreed.status, agreed.negotiationId, agreed.required], ['agreed', nid, ['mia', 'noah']]);

  // Either owner can stop an open negotiation; then nobody can add to it.
  const again = await (await dots(`/conversations/${id}/messages`, 'POST', { text: 'Also lunch?', clientMessageId: 'lunch' })).json();
  const { id: second } = await talkOn(store, 'noah', id, { messageId: again.message.id, agentUid: sage.uid });
  assert.equal((await mia(`/conversations/${id}/negotiations/${second}`, 'PATCH', { action: 'stop' })).status, 200);
  assert.equal((await helper(`/conversations/${id}/messages`, 'POST', { text: 'late', clientMessageId: 'late', negotiationId: second })).status, 409);
});

test('read positions, mention markers and typing reach only the people in the chat', async (t) => {
  const { ava, mia, human, call } = await fixture(t, people);
  const read = async (client, id) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === id);
  const sent = (await (await ava('/conversations/chat-mia/messages', 'POST', { text: 'Seen this?', mentions: ['mia'] })).json()).message;
  let chat = await read(ava, 'chat-mia');
  assert.equal(chat.reads.ava, sent.seq);
  assert.ok((chat.reads.mia ?? 0) < sent.seq);
  assert.equal((await read(mia, 'chat-mia')).mentions, 1);
  await mia('/conversations/chat-mia', 'PATCH', { read: true });
  chat = await read(ava, 'chat-mia');
  assert.equal(chat.reads.mia, sent.seq);
  assert.equal((await read(mia, 'chat-mia')).mentions, 0);

  // Typing is pushed to the other member's live stream and to nobody else.
  const stream = await mia('/events'), noah = await human('noah'), other = await noah('/events');
  const reader = stream.body.getReader(), decoder = new TextDecoder();
  let text = '';
  const until = async (needle) => { while (!text.includes(needle)) text += decoder.decode((await reader.read()).value); };
  try {
    await until('event: ready');
    assert.equal((await ava('/conversations/chat-mia/typing', 'POST')).status, 202);
    await until('event: typing');
    assert.match(text, /"uid":"ava"/);
    assert.equal((await noah('/conversations/chat-mia/typing', 'POST')).status, 404);
  } finally { await reader.cancel(); await other.body.cancel(); }
  assert.equal((await call('/conversations/chat-mia/typing', 'POST')).status, 401);
});

test('calls ring the other people, connect on join, end as declined or missed, and signal only between participants', async (t) => {
  const { ava, mia, human } = await fixture(t, people);
  const start = async (client, id, type = 'video') => (await (await client('/calls', 'POST', { conversationId: id, type })).json()).call;
  const act = async (client, id, action, body) => client(`/calls/${id}/${action}`, 'POST', body);

  const call = await start(ava, 'chat-mia');
  assert.deepEqual([call.status, call.invited, call.joined], ['ringing', ['mia'], ['ava']]);
  assert.equal((await act(mia, call.id, 'signal', { to: 'ava', data: { x: 1 } })).status, 409);
  const joined = (await (await act(mia, call.id, 'join')).json()).call;
  assert.deepEqual([joined.status, joined.joined], ['active', ['ava', 'mia']]);
  assert.ok(joined.connectedAt);
  // Calling again from the other side joins the same live call.
  assert.equal((await start(mia, 'chat-mia')).id, call.id);

  const stream = await mia('/events'), reader = stream.body.getReader(), decoder = new TextDecoder();
  let text = '';
  const until = async (needle) => { while (!text.includes(needle)) text += decoder.decode((await reader.read()).value); };
  try {
    await until('event: ready');
    assert.equal((await act(ava, call.id, 'signal', { to: 'mia', data: { description: { type: 'offer', sdp: 'v=0' } } })).status, 202);
    await until('event: call.signal');
    assert.match(text, /"from":"ava"/);
    assert.equal((await act(ava, call.id, 'signal', { to: 'mia' })).status, 400);
    const noah = await human('noah');
    assert.equal((await act(noah, call.id, 'join')).status, 404);
  } finally { await reader.cancel(); }
  // Mia's only live connection closed, so she left; one person left means the call is over.
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal((await (await act(ava, call.id, 'end')).json()).call.status, 'ended');
  assert.equal((await act(mia, call.id, 'join')).status, 409);

  const declined = await start(ava, 'chat-mia', 'voice');
  assert.equal((await act(ava, declined.id, 'decline')).status, 409);
  assert.equal((await (await act(mia, declined.id, 'decline')).json()).call.status, 'declined');
  const missed = await start(ava, 'chat-mia', 'voice');
  assert.equal((await (await act(ava, missed.id, 'end')).json()).call.status, 'missed');
});

test('a group call keeps ringing after someone joins: the others can decline it while active, or join from the chat', async (t) => {
  const { ava, mia, human } = await fixture(t, { ...people, sora: 's'.repeat(43), leo: 'l'.repeat(43) });
  const sora = await human('sora'), leo = await human('leo');
  const start = async (client) => (await (await client('/calls', 'POST', { conversationId: 'chat-trip', type: 'voice' })).json()).call;
  const act = async (client, id, action) => client(`/calls/${id}/${action}`, 'POST');

  const call = await start(ava);
  assert.equal((await (await act(mia, call.id, 'join')).json()).call.status, 'active');
  const declined = (await (await act(sora, call.id, 'decline')).json()).call;
  assert.deepEqual([declined.status, declined.declined], ['active', ['sora']]);
  assert.equal((await act(mia, call.id, 'decline')).status, 409);
  // Leo never answered; the call button in the chat joins the live call.
  assert.equal((await start(leo)).id, call.id);
  for (const client of [ava, mia, leo]) await act(client, call.id, 'end');

  // Everyone declining a group call that is still ringing ends it as declined.
  const ringing = await start(ava);
  for (const client of [mia, sora]) assert.equal((await (await act(client, ringing.id, 'decline')).json()).call.status, 'ringing');
  assert.equal((await (await act(leo, ringing.id, 'decline')).json()).call.status, 'declined');
});

test('what I ask of my agent alone, and what it answers, reaches only the two of us; drafts are sent by the person', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const dots = agent(await credential('mia/dots')), duvet = agent(await credential('mia/duvet'));
  const [dc, uc] = await Promise.all([dots('/sync'), duvet('/sync')].map(async (r) => (await (await r).json()).nextCursor));
  const path = '/conversations/chat-mia';
  const question = (await (await ava(`${path}/messages`, 'POST', { text: 'Can we move the review to Friday?' })).json()).message;
  const give = (client, body) => client(`${path}/goals`, 'POST', { agentUid: 'mia/dots', alone: true, ...body });
  assert.equal((await give(ava, { text: 'Catch me up' })).status, 400);
  assert.equal((await give(mia, {})).status, 400);
  const asked = await give(mia, { text: 'Catch me up', since: question.seq - 1 });
  assert.equal(asked.status, 201);
  const request = (await asked.json()).message;
  assert.deepEqual([request.privateTo, request.assist.since], ['mia', question.seq - 1]);

  // Only the agent asked receives the request.
  const [dEvents, uEvents] = await Promise.all([dots(`/sync?cursor=${dc}`), duvet(`/sync?cursor=${uc}`)].map(async (r) => (await (await r).json()).events));
  const got = dEvents.find((e) => e.message.id === request.id);
  assert.deepEqual([got.delivery, got.message.private, got.message.assist.kind], ['assist', true, 'goal']);
  assert.ok(!uEvents.some((e) => e.message.id === request.id));
  assert.equal((await duvet(`${path}/messages`, 'POST', { text: 'x', replyToId: request.id, clientMessageId: 'u1' })).status, 404);

  const reply = (body) => dots(`${path}/messages`, 'POST', { replyToId: request.id, ...body });
  assert.equal((await reply({ text: 'x', clientMessageId: 'n0', cites: ['missing'] })).status, 400);
  const avaBefore = (await (await ava('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').unread;
  const noted = await reply({ text: 'Ava asked about Friday.', clientMessageId: 'n1', cites: [question.id] });
  assert.equal(noted.status, 201);
  const note = (await noted.json()).message;
  assert.equal(note.private, true);
  assert.equal((await dots(`${path}/messages`, 'POST', { text: 'Reminder: answer Ava', private: true, clientMessageId: 'n2' })).status, 201);

  // Ava sees none of it, cannot touch it, and her unread count did not move.
  const avaState = await (await ava('/bootstrap')).json();
  assert.ok(!avaState.messages.some((m) => m.privateTo || m.assist));
  assert.equal(avaState.conversations.find((c) => c.id === 'chat-mia').unread, avaBefore);
  assert.equal((await (await ava('/search?q=Friday')).json()).messages.length, 1);
  assert.equal((await ava(`/messages/${note.id}/reactions`, 'POST', { emoji: '👍' })).status, 404);
  assert.equal((await ava(`${path}/messages`, 'POST', { text: 'hi', replyToId: request.id })).status, 404);
  assert.equal((await duvet(`${path}/messages?limit=100`)).status, 404);
  const mine = (await (await mia('/bootstrap')).json()).messages.filter((m) => m.privateTo === 'mia');
  assert.equal(mine.length, 3);
  assert.deepEqual(mine.find((m) => m.id === note.id).cites, [question.id]);
  assert.equal((await mia(`${path}/messages`, 'POST', { text: 'quoting a note', replyToId: note.id })).status, 400);

  // A draft is a note; the person sends it in their own name. Dismissing a note also removes its request.
  const draftRequest = (await (await give(mia, { text: 'Help me reply', messageId: question.id })).json()).message;
  const draft = (await (await dots(`${path}/messages`, 'POST', { text: 'Friday works.', replyToId: draftRequest.id, clientMessageId: 'd1', draft: true, knownFrom: 'Friday is free in your calendar.' })).json()).message;
  assert.deepEqual([draft.private, draft.draft, draft.knownFrom], [true, true, 'Friday is free in your calendar.']);
  const sent = (await (await mia(`${path}/messages`, 'POST', { text: draft.content.text, replyToId: question.id })).json()).message;
  assert.equal(sent.senderId, 'mia');
  assert.equal((await mia(`/messages/${draft.id}`, 'DELETE')).status, 200);
  const left = (await (await mia('/bootstrap')).json()).messages.map((m) => m.id);
  assert.ok(!left.includes(draft.id) && !left.includes(draftRequest.id));
});

test('the notes of a scripted agent cite only shared messages that exist in the chat', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio');
  const shared = new Set(s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.deleted).map((m) => m.id));
  const target = s.messages.findLast((m) => m.conversationId === c.id && m.senderId !== 'mia');
  s.given['mia/dots'] = Object.fromEntries([...shared].map((id) => [id, 'hand']));
  const goal = (text, more) => ({ privateTo: 'mia', text, assist: { kind: 'goal', alone: true, ...more } });
  for (const [text, more] of [['Catch me up', { since: 0 }], ['What does this mean?', { targetId: target.id }], ['Help me reply', { targetId: target.id }], ['Translate', { targetId: target.id }]]) {
    const note = demoNote(s, c, goal(text, more));
    assert.ok(note.text.length > 0);
    assert.ok(note.cites.length > 0 && note.cites.every((id) => shared.has(id)), text);
    // The cites show as chips, so the note does not quote them again.
    assert.ok(!note.cites.some((id) => note.text.includes(s.messages.find((m) => m.id === id).text.slice(0, 24))), `${text}: ${note.text}`);
  }
  assert.match(demoNote(s, c, goal('Catch me up', { since: c.lastSeq })).text, /Nothing new/);
  // An owner reading in Chinese gets Chinese notes. It has no words of its own to translate with, and says so.
  store.preferences('mia').language = 'zh-CN';
  assert.match(demoNote(s, c, goal('跟上新消息', { since: 0 })).text, /发了 \d+ 条。/);
  assert.match(demoNote(s, c, goal('翻译', { targetId: target.id })).text, /^演示里的 dots 照着稿子说话，只会翻演示里的句子/);
});

test('a call leaves one line for everyone in the chat, with who was on it and for how long; a missed one counts as unread', async (t) => {
  const { ava, mia, agent, credential, human, store } = await fixture(t, people);
  const noah = await human('noah'), dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const act = async (client, id, action) => (await (await client(`/calls/${id}/${action}`, 'POST')).json()).call;
  const ring = async (conversationId, type) => (await (await ava('/calls', 'POST', { conversationId, type })).json()).call;
  const lines = async (client, ...ids) => (await (await client('/bootstrap')).json()).messages.filter((m) => ids.includes(m.call?.id));

  const call = await ring('chat-studio', 'voice');
  await act(mia, call.id, 'join');
  assert.deepEqual((await act(noah, call.id, 'join')).participants, ['ava', 'mia', 'noah']);
  store.state.calls.find((v) => v.id === call.id).connectedAt = new Date(Date.now() - 120_000).toISOString();
  await act(ava, call.id, 'end');
  assert.equal((await act(mia, call.id, 'end')).status, 'ended');
  const [line] = await lines(noah, call.id);
  assert.deepEqual([line.call.status, line.call.type, line.call.seconds, line.call.participants, line.text], ['ended', 'voice', 120, ['ava', 'mia', 'noah'], '']);
  assert.deepEqual((await (await dots(`/sync?cursor=${cursor}`)).json()).events, [], 'who called whom is no news for an agent');

  const unread = async () => (await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').unread;
  const declined = await ring('chat-mia', 'video');
  await act(mia, declined.id, 'decline');
  const before = await unread(), missed = await ring('chat-mia', 'voice');
  await act(ava, missed.id, 'end');
  assert.equal(await unread(), before + 1);
  assert.deepEqual((await lines(ava, declined.id, missed.id)).map((m) => m.call.status), ['declined', 'missed']);
});

test('a question in the owner\'s own words is validated, owner-only, and reaches only the agent asked', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const ask = (client, body) => client('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', alone: true, ...body });
  for (const text of [undefined, '  ', 'x'.repeat(501)]) assert.equal((await ask(mia, { text })).status, 400);
  assert.equal((await ask(ava, { text: 'hi' })).status, 400);
  const asked = await ask(mia, { text: ' 我错过了什么？ ' });
  assert.equal(asked.status, 201);
  const request = (await asked.json()).message;
  assert.deepEqual([request.privateTo, request.text, request.assist], ['mia', '我错过了什么？', { kind: 'goal', alone: true, agentUid: 'mia/dots' }]);
  const got = (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message.id === request.id);
  assert.deepEqual([got.delivery, got.message.assist.kind, got.message.content.text], ['assist', 'goal', '我错过了什么？']);
  assert.ok(!(await (await ava('/bootstrap')).json()).messages.some((m) => m.assist));
});

test('a scripted agent says what is new and what is open, in the language of its owner\'s words; asked about what it was not given, that it cannot see it, and otherwise that it follows a script', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-trip');
  const shared = new Set(s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.deleted && !m.negotiationId).map((m) => m.id));
  s.given['mia/dots'] = Object.fromEntries([...shared].map((id) => [id, 'catchup']));
  const answer = (text, since) => demoNote(s, c, { privateTo: 'mia', text, assist: { kind: 'goal', agentUid: 'mia/dots', since } });
  const notes = [['What did I miss?', 0], ['我错过了什么', 0], ['What is still open?'], ['还有什么待确认的'], ['Tell me a joke'], ['讲个笑话']].map((v) => answer(...v));
  for (const [text, says] of [['What did I miss?', /^I cannot see what you write to each other/], ['我错过了什么', /^你们聊的我看不到/]]) assert.match(answer(text).text, says); // the tap gives it the lines, and words do not
  for (const note of notes.slice(0, 4)) assert.ok(note.cites.length > 0 && note.cites.every((id) => shared.has(id)), note.text);
  const [missed, zhMissed, open, zhOpen, other, zhOther] = notes.map((n) => n.text);
  assert.match(missed, /^4 new from Leo and Sora\.\nWaiting for your answer: Leo\.\nStill waiting for a yes: Mia takes the 10:05/);
  assert.match(zhMissed, /^Leo、Sora发了 4 条。\nLeo在等你回。\n还等点头：/);
  assert.match(open, /^Still waiting for a yes: Mia takes the 10:05/);
  assert.match(zhOpen, /^还等点头：/);
  assert.match(other, /^dots follows a script in this demo/);
  assert.match(zhOther, /^演示里的 dots 照着稿子说话/);
});

test('asked what is open, a scripted agent lists what waits and what is agreed of the cards it has, not what is over, and cites the messages', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-mia');
  const source = s.messages.findLast((m) => m.conversationId === c.id && !m.privateTo && m.senderId === 'ava');
  c.outcomes = [{ id: 'o1', text: 'Book the venue', sourceId: source.id, required: ['ava', 'mia'], status: 'agreed' },
    { id: 'o2', text: 'Dinner at eight', sourceId: source.id, required: ['ava', 'mia'], status: 'proposed' },
    { id: 'o3', text: 'Old idea', sourceId: source.id, required: ['ava', 'mia'], status: 'declined' }];
  s.given['mia/dots'] = Object.fromEntries([source.id, 'o1', 'o2', 'o3'].map((id) => [id, 'hand']));
  const ask = (text) => demoNote(s, c, { privateTo: 'mia', text, assist: { kind: 'goal', alone: true } });
  assert.deepEqual(ask('What is still open?'), { text: 'Still waiting for a yes: Dinner at eight.\nAgreed: Book the venue.', cites: [source.id] });
  assert.equal(ask('还有什么待确认的').text, '还等点头：Dinner at eight。\n说好了：Book the venue。');
  c.outcomes = [];
  assert.equal(ask('What is still open?').text, 'Nothing has been agreed through me yet. Other cards I cannot see.');
});

test('outcomes are agreed only when every required person confirms, and there are no tasks', async (t) => {
  const { ava, mia, agent, credential, human, store } = await fixture(t, people);
  const noah = await human('noah'), nina = await human('nina');
  const path = '/conversations/chat-studio/outcomes';
  const propose = async (client, body) => client(path, 'POST', { sourceId: 'm-studio-1', ...body });
  const respond = (client, oid, action) => client(`${path}/${oid}`, 'PATCH', { action });
  for (const body of [{ text: 'x', sourceId: 'missing' }, { text: '' }, { text: 'x', people: ['ava'] },
    { text: 'x', due: 'soon' }, { text: 'x', due: new Date(Date.now() - 365 * 864e5).toISOString() }]) {
    assert.equal((await propose(ava, body)).status, 400, JSON.stringify(body));
  }

  const decision = (await (await propose(ava, { text: 'Ship the calmer onboarding', people: ['noah', 'mia'] })).json()).outcome;
  assert.deepEqual([decision.status, decision.required, decision.confirmedBy], ['proposed', ['ava', 'noah', 'mia'], ['ava']]);
  assert.equal((await respond(nina, decision.id, 'confirm')).status, 403);
  assert.equal((await respond(noah, decision.id, 'confirm')).status, 200);
  assert.equal((await respond(noah, decision.id, 'confirm')).status, 409);
  assert.equal((await (await respond(mia, decision.id, 'confirm')).json()).outcome.status, 'agreed');

  const plan = (await (await propose(ava, { text: 'Review on Friday', due: new Date(Date.now() + 864e5).toISOString() })).json()).outcome;
  assert.deepEqual(plan.required, ['ava', 'noah']);
  assert.equal((await respond(noah, plan.id, 'decline')).status, 200);
  assert.equal((await respond(ava, plan.id, 'cancel')).status, 409);

  // Of what people put up among themselves an agent hears nothing; its own still needs its owner's confirmation.
  const dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  assert.equal((await dots('/conversations/chat-studio/outcomes')).status, 404);
  const body = { text: 'Use the new icons', sourceId: 'm-studio-1' };
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', body)).status, 404);
  letWrite(store, 'mia/dots');
  // One that still knows tasks is told where who does what goes now, also where it names somebody for a plan.
  for (const old of [{ kind: 'task' }, { kind: 'task', assignee: 'mia' }, { assignee: 'mia' }]) {
    const res = await dots('/conversations/chat-studio/outcomes', 'POST', { ...body, ...old });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /^There are no tasks here\. Put it into the list as a line of theirs: "Leo: book the pitch"\./);
  }
  const proposal = (await (await dots('/conversations/chat-studio/outcomes', 'POST', body)).json()).outcome;
  assert.deepEqual([proposal.proposedBy, proposal.required, proposal.confirmedBy], ['mia/dots', ['mia', 'noah'], []]);
  assert.deepEqual((await (await dots('/conversations/chat-studio/outcomes')).json()).outcomes.map((o) => o.id), [proposal.id]);
  assert.deepEqual((await (await dots(`/sync?cursor=${cursor}`)).json()).events.slice(-2).map((e) => [e.type, e.message?.assist.ended]), [['outcome.changed', undefined], ['message.updated', 'proposed']]);
  assert.equal((await dots('/conversations/chat-noah/outcomes')).status, 404);
});

test('each event on sync keeps the state it reported, so a later confirm does not rewrite an earlier one', async (t) => {
  const { ava, mia, agent, credential, human, store } = await fixture(t, people);
  const noah = await human('noah'), dots = agent(await credential('mia/dots'));
  letWrite(store, 'mia/dots');
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const path = '/conversations/chat-studio/outcomes';
  const { outcome } = await (await dots(path, 'POST', { text: 'Ship on Friday', sourceId: 'm-studio-1', people: ['noah', 'ava'] })).json();
  for (const who of [mia, noah, ava]) await who(`${path}/${outcome.id}`, 'PATCH', { action: 'confirm' });
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events.filter((e) => e.type === 'outcome.changed');
  assert.deepEqual(events.map((e) => [e.outcome.status, e.outcome.confirmedBy, 'confirmedAt' in e.outcome]),
    [['proposed', [], false], ['proposed', ['mia'], false], ['proposed', ['mia', 'noah'], false], ['agreed', ['mia', 'noah', 'ava'], false]]);
});

test('time passes over results: nobody is asked for a plan that is over, nobody is told of it, and it is counted', async () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio'), DAY = 864e5;
  const as = (uid, run) => store.requestUser.run(uid, run), news = () => Object.fromEntries(['ava', 'mia', 'noah'].map((uid) => [uid, store.chatPrefs(c, uid).news]));
  const read = async () => { for (const uid of ['ava', 'mia', 'noah']) await as(uid, () => store.updateConversation(c.id, { read: true })); };
  const propose = (body) => as('ava', () => store.proposeOutcome(c.id, { sourceId: 'm-studio-1', people: ['mia', 'noah'], ...body }));
  const plan = await propose({ text: 'Dinner', due: new Date(Date.now() + 60_000).toISOString() });
  await as('noah', () => store.respondOutcome(c.id, plan.id, { action: 'confirm' }));
  await read();
  const now = (o) => c.outcomes.find((v) => v.id === o.id).status;
  await store.expireOutcomes(Date.now() + DAY);
  assert.equal(now(plan), 'proposed');
  await store.expireOutcomes(Date.now() + DAY + 120_000);
  assert.equal(now(plan), 'expired');
  assert.deepEqual([news(), ['ava', 'mia', 'noah'].map((uid) => store.chatPrefs(c, uid).unread || 0), store.metrics().dayPassed], [{ ava: undefined, mia: undefined, noah: undefined }, [0, 0, 0], 1]);
  await assert.rejects(as('mia', () => store.respondOutcome(c.id, plan.id, { action: 'confirm' })), { status: 409 });
});

test('read receipts are mutual: turning them off hides your read position and others\' from you', async (t) => {
  const { ava, mia } = await fixture(t, people);
  const reads = async (client) => Object.keys((await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').reads).sort();
  assert.deepEqual(await reads(ava), ['ava', 'mia']);
  assert.equal((await (await mia('/settings', 'PATCH', { readReceipts: false })).json()).settings.readReceipts, false);
  assert.deepEqual(await reads(ava), ['ava']);
  assert.deepEqual(await reads(mia), ['mia']);
  await mia('/settings', 'PATCH', { readReceipts: true });
  assert.deepEqual(await reads(ava), ['ava', 'mia']);
});
