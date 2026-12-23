import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { replyDelays, tierOf, typicalReply, upgrade } from '../src/agents.js';
import { demoNote, shelfText } from '../src/demo.js';
import { Store } from '../src/store.js';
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
  const agent = (token) => (path, method, body) => call(`/agent/v1${path}`, method, body, { authorization: `Bearer ${token}` });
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

test('one mention, two independent deliveries, scoped full history and idempotent agent reply', async (t) => {
  const { ava, mia, agent, credential, call } = await fixture(t);
  const token = await credential('mia/dots');
  const dots = agent(token), duvet = agent(await credential('mia/duvet'));
  const init = await (await dots('/sync')).json();
  assert.equal(init.self.uid, 'mia/dots');
  assert.deepEqual(init.conversations.find((c) => c.type === 'direct').peer,
    { uid: 'ava', type: 'human', displayName: 'Ava Chen' });
  assert.equal(init.conversations.find((c) => c.type === 'group').ownerUid, 'ava');
  const path = '/conversations/chat-mia/messages';
  const { messages: latest, nextCursor } = await (await dots(`${path}?limit=2`)).json();
  const older = await (await dots(`${path}?limit=4&before=${nextCursor}`)).json();
  assert.equal(older.messages.length, 3);
  assert.ok(older.messages.every((m) => m.seq < latest[0].seq));
  assert.equal(older.messages[1].content.attachments[0].name, 'onboarding-preview.svg');
  assert.equal((await dots('/conversations/chat-sora/messages')).status, 404);
  assert.equal((await call('/bootstrap')).status, 401);
  assert.equal((await call('/events', 'GET', undefined, { authorization: `Bearer ${token}` })).status, 403);
  assert.equal((await mia('/conversations/chat-sora/messages', 'POST', { text: 'wrong chat' })).status, 404);
  const syncPath = `/sync?wait=1&cursor=${init.nextCursor}`;
  const waiting = dots(syncPath);
  const { message: question } = await (await ava(path, 'POST', { text: '@mia/dots Hello?', mentions: ['mia/dots'] })).json();
  const [{ events: [first] }, { events: [second] }] = await Promise.all([waiting, duvet(syncPath)].map(async (r) => (await r).json()));
  assert.equal(first.message.sender.type, 'human');
  assert.equal(first.delivery, 'mentioned');
  assert.equal(second.delivery, 'context');
  assert.deepEqual(first.message, second.message);
  assert.equal(first.message.mentions[0].ownerUid, 'mia');
  assert.ok(Number.isFinite(Date.parse(first.message.sentAt)));
  const body = { replyToId: question.id, text: 'Hello Ava', clientMessageId: 'reply-1', senderId: 'ava' };
  assert.equal((await duvet(path, 'POST', body)).status, 403);
  const sent = await dots(path, 'POST', body);
  assert.equal(sent.status, 201);
  const { message } = await sent.json();
  assert.equal(message.sender.uid, 'mia/dots');
  assert.equal(message.sender.type, 'agent');
  assert.equal((await dots(path, 'POST', { ...body, replyToId: message.id, clientMessageId: 'loop' })).status, 403);
  assert.equal((await (await dots(path, 'POST', body)).json()).message.id, message.id);
  assert.equal((await dots(path, 'POST', { ...body, text: 'different' })).status, 409);
  await ava(`/messages/${message.id}/save`, 'POST');
  const saved = await (await mia(`/messages/${message.id}/save`, 'POST')).json();
  assert.deepEqual(saved.message.savedBy, ['mia']);
  assert.ok(!('signature' in saved.message || 'clientMessageId' in saved.message));
  const humanView = await (await ava('/bootstrap')).json();
  assert.equal(humanView.messages.filter((m) => m.id === message.id).length, 1);
  assert.ok(!JSON.stringify(humanView).includes('"hash"'));
  const since = (await (await dots('/sync')).json()).nextCursor;
  await ava(`/messages/${question.id}`, 'PATCH', { text: '@mia/dots Updated?' });
  assert.equal((await (await dots(`/sync?cursor=${since}`)).json()).events[0].type, 'message.updated');
  await ava(`/messages/${question.id}`, 'DELETE');
  const removed = (await (await dots(`/sync?cursor=${since}`)).json()).events;
  assert.equal(removed.length, 1);
  assert.equal(removed[0].type, 'message.deleted');
  assert.equal(removed[0].message.content, null);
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
  // The five seeded messages, the two lines that say dots and duvet no longer read the chat (Mia's new list left them out), and
  // the one that says this client now does.
  assert.equal((await (await client('/conversations/chat-mia/messages')).json()).messages.length, 8);
  // Another agent coming in is no news about its own access: the line in the chat says it.
  assert.equal((await mia(path, 'PATCH', { openAgents: [account.uid, 'mia/dots'] })).status, 200);
  assert.deepEqual((await (await client(`/sync?cursor=${change.nextCursor}`)).json()).events.map((e) => e.type), []);
  const roster = await (await client('/conversations/chat-mia/participants?q=my-client')).json();
  assert.equal(roster.participants[0].uid, account.uid);
  const humans = await (await client('/conversations/chat-mia/participants?q=Ava')).json();
  assert.equal(humans.participants[0].mentionable, true);
  await mia(path, 'PATCH', { openAgents: [] });
  const lost = await (await client(`/sync?cursor=${change.nextCursor}`)).json();
  assert.equal(lost.events[0].accessible, false);
  assert.equal((await client('/conversations/chat-mia/messages')).status, 404);
  const pending = client(`/sync?cursor=${lost.nextCursor}&wait=3`);
  const rotated = await (await mia('/agents', 'POST', { action: 'rotate', uid: account.uid })).json();
  assert.equal((await pending).status, 401);
  assert.equal((await agent(rotated.token)('/sync')).status, 200);
  await mia('/agents', 'POST', { action: 'revoke', uid: account.uid });
  assert.equal((await agent(rotated.token)('/sync')).status, 401);
});

test('direct delegation needs no room switch; only group owner can enable it; recheck presence and policy on send', async (t) => {
  const { mia, ava, agent, credential } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const dm = '/conversations/chat-mia/messages', group = '/conversations/chat-studio/messages';
  const send = async (path, mentions = []) => (await (await ava(path, 'POST', { text: 'What time?', mentions })).json()).message;
  const reply = (path, m) => dots(path, 'POST', { replyToId: m.id, clientMessageId: m.id, text: 'Can help' });
  assert.equal((await reply(dm, await send(dm))).status, 201);
  assert.equal((await reply(group, await send(group))).status, 403);
  assert.equal((await reply(group, await send(group, ['mia/dots']))).status, 201);
  const policy = '/conversations/chat-studio/agents';
  assert.equal((await mia(policy, 'PATCH', { allowDelegatedReplies: true })).status, 403);
  await ava(policy, 'PATCH', { allowDelegatedReplies: true });
  assert.equal((await reply(group, await send(group))).status, 201);
  const late = await send(group);
  await ava(policy, 'PATCH', { allowDelegatedReplies: false });
  assert.equal((await reply(group, late)).status, 403);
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
    const roster = await (await dots('/conversations/chat-mia/participants?q=mia')).json();
    assert.equal(roster.participants.find((v) => v.uid === 'mia').online, true);
    assert.equal((await reply(dm, beforeOnline)).status, 403);
    assert.equal((await reply(dm, await send(dm))).status, 403);
    assert.equal((await reply(dm, await send(dm, ['mia/dots']))).status, 201);
  } finally { await stream.body.cancel(); }
});

test('upgrading an existing history never grants an agent access implicitly', () => {
  const old = { conversations: [{ id: 'chat-mia', type: 'direct', memberIds: ['ava','mia'] }],
    messages: [{ id: 'existing', conversationId: 'chat-mia', createdAt: '2025-01-03T00:00:00Z', text: 'Keep this' }] };
  upgrade(old);
  upgrade(old);
  assert.deepEqual(old.conversations[0].openAgents, []);
  assert.deepEqual(old.agents, []);
  assert.deepEqual(old.messages.map((m) => [m.seq, m.text]), [[1, 'Keep this']]);
});

test('revoking a mention by editing prevents a delayed reply and logout ends the human session', async (t) => {
  const { ava, agent, credential } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const path = '/conversations/chat-mia/messages';
  const question = await (await ava(path, 'POST', { text: '@mia/dots One moment', mentions: ['mia/dots'] })).json();
  await ava(`/messages/${question.message.id}`, 'PATCH', { text: 'Never mind', mentions: [] });
  assert.equal((await dots(path, 'POST', { text: 'Late answer', clientMessageId: 'late', replyToId: question.message.id })).status, 403);
  const q2 = await (await ava(path, 'POST', { text: '@mia/dots Ready?', mentions: ['mia/dots'] })).json();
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

test('no seeded agent wrote what its tier refuses: whoever asks something unprompted in the demo may speak', () => {
  const { state } = new Store({ demoReplies: false });
  const unprompted = state.messages.filter((m) => m.senderId.includes('/') && !m.replyToId && !m.negotiationId && !m.privateTo).map((m) => m.senderId);
  assert.deepEqual([...new Set(unprompted)], ['leo/muse']);
  assert.deepEqual(state.agents.map((a) => [a.uid, tierOf(a)]), [['mia/dots', 'reply'], ['mia/duvet', 'reply'], ['leo/muse', 'speak']]);
});

test('tiers: reply-only by default, speak posts unprompted, contact only reaches people the owner knows', async (t) => {
  const { ava, mia, agent, credential, human } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  const send = (id, text, extra = {}) => dots(`/conversations/${id}/messages`, 'POST', { text, clientMessageId: text, ...extra });
  const tier = (value) => mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: value });

  assert.equal((await (await dots('/sync')).json()).self.tier, 'reply');
  assert.equal((await send('chat-mia', 'unprompted')).status, 403);
  assert.equal((await dots('/direct', 'POST', { peerUid: 'noah' })).status, 403);
  assert.equal((await tier('admin')).status, 400);
  assert.equal((await ava('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' })).status, 404);

  assert.equal((await tier('speak')).status, 200);
  const posted = await send('chat-mia', 'hello from dots');
  assert.equal(posted.status, 201);
  assert.equal((await posted.json()).message.replyToId, null);
  assert.equal((await send('chat-mia', 'bad reply', { replyToId: 'missing' })).status, 400);
  // The owner is not notified about their own agent's message; the other person is.
  const unread = async (client) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').unread;
  assert.equal(await unread(mia), 0);
  assert.ok(await unread(ava) > 0);

  assert.equal((await tier('contact')).status, 200);
  assert.equal((await dots('/direct', 'POST', { peerUid: 'mia' })).status, 400);
  assert.deepEqual(await (await dots('/direct', 'POST', { peerUid: 'ava' })).json(), { conversationId: 'chat-mia', status: 'open' });

  const nina = await human('nina');
  const own = await (await nina('/agents', 'POST', { action: 'create', name: 'scout' })).json();
  await nina('/agents', 'POST', { action: 'tier', uid: own.uid, tier: 'contact' });
  assert.equal((await agent(own.token)('/direct', 'POST', { peerUid: 'sora' })).status, 403);
});

test('refusals tell an agent client what to do: which tier it needs, and which cursor or wait to send', async (t) => {
  const { agent, credential } = await fixture(t);
  const dots = agent(await credential('mia/dots'));
  const error = async (response, status) => { assert.equal(response.status, status); return (await response.json()).error; };
  assert.match(await error(await dots('/conversations/chat-mia/messages', 'POST', { text: 'Hi', clientMessageId: 'x' }), 403), /needs tier speak, which your owner sets in Settings > My agents/);
  assert.match(await error(await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'x', sourceId: 'm-mia-1' }), 403), /needs tier speak/);
  assert.match(await error(await dots('/direct', 'POST', { peerUid: 'noah' }), 403), /needs tier contact/);
  for (const cursor of ['nope', 'u99999']) assert.match(await error(await dots(`/sync?cursor=${cursor}`), 400), /pass the nextCursor of your last sync, or sync without a cursor/);
  assert.equal(await error(await dots('/sync?wait=99'), 400), 'Invalid wait: a whole number from 0 to 30');
  assert.equal(await error(await dots('/conversations/chat-mia/messages?before=0'), 400), 'Invalid before: a whole number of at least 1');
});

test('an agent joins a direct chat only when the other person accepts; blocking stops further requests', async (t) => {
  const { mia, agent, credential, human } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  await mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'contact' });
  const noah = await human('noah');

  const opened = await (await dots('/direct', 'POST', { peerUid: 'noah', note: 'Mia asked me to find a time.' })).json();
  assert.equal(opened.status, 'pending');
  const id = opened.conversationId;
  assert.equal((await dots(`/conversations/${id}/messages`, 'POST', { text: 'hi', clientMessageId: 'hi' })).status, 404);
  const [request] = await pendingFor(mia, id);
  assert.deepEqual([request.uid, request.approver, request.status, request.note], ['mia/dots', 'noah', 'pending', 'Mia asked me to find a time.']);
  assert.equal((await mia(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' })).status, 404);
  assert.equal((await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'maybe' })).status, 400);
  assert.equal((await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' })).status, 200);
  assert.equal((await dots(`/conversations/${id}/messages`, 'POST', { text: 'hi', clientMessageId: 'hi' })).status, 201);

  // Owner removes the agent and asks again; this time Noah blocks it.
  await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: [] });
  assert.equal((await mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] })).status, 200);
  assert.equal((await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'block' })).status, 200);
  assert.equal((await pendingFor(mia, id))[0].status, 'blocked');
  assert.equal((await dots('/direct', 'POST', { peerUid: 'noah' })).status, 403);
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
  assert.equal((await pendingFor(mia, 'chat-studio'))[0].status, 'declined');
  // Changing only the delegation policy leaves requests as they are.
  await ava('/conversations/chat-studio/agents', 'PATCH', { allowDelegatedReplies: true });
  assert.equal((await pendingFor(mia, 'chat-studio')).length, 1);

  const relay = await (await ava('/agents', 'POST', { action: 'create', name: 'relay' })).json();
  await ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: [relay.uid] });
  assert.equal((await agent(relay.token)('/conversations/chat-studio/messages')).status, 200);
});

test('owners retract what their agents said and mark agent activity as reviewed', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const token = await credential('mia/dots');
  const dots = agent(token);
  await mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const { message } = await (await dots('/conversations/chat-mia/messages', 'POST', { text: 'Wrong date', clientMessageId: 'w' })).json();
  assert.equal((await ava(`/messages/${message.id}`, 'DELETE')).status, 403);
  assert.equal((await mia(`/messages/${message.id}`, 'DELETE')).status, 200);
  const seen = (await (await ava('/bootstrap')).json()).messages.find((m) => m.id === message.id);
  assert.deepEqual([seen.deleted, seen.retractedBy, seen.text], [true, 'mia', '']);
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events;
  assert.equal(events.at(-1).type, 'message.deleted');

  const before = Date.now();
  const settings = (await (await mia('/settings', 'PATCH', { agentsReviewed: true })).json()).settings;
  assert.ok(Date.parse(settings.agentsReviewedAt) >= before - 1000);
});

test('a person delegates a negotiation to their agent; it stays scoped, capped, stoppable and needs both people to confirm', async (t) => {
  const { mia, agent, credential, human } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  await mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'contact' });
  const noah = await human('noah');
  const { conversationId: id } = await (await dots('/direct', 'POST', { peerUid: 'noah' })).json();
  await noah(`/conversations/${id}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  const ask = (await (await dots(`/conversations/${id}/messages`, 'POST', { text: 'Does Thursday 15:00 work?', clientMessageId: 'ask' })).json()).message;
  await (await noah(`/conversations/${id}/messages`, 'POST', { text: 'Private note for Mia only' })).json();

  const sage = await (await noah('/agents', 'POST', { action: 'create', name: 'sage' })).json();
  const helper = agent(sage.token);
  // Mia lets agent conversations start right away; Noah's hand-off approves his side.
  await mia('/settings', 'PATCH', { agentTalks: 'now' });
  const start = (body) => noah(`/conversations/${id}/negotiations`, 'POST', body);
  assert.equal((await start({ messageId: ask.id, agentUid: 'mia/dots' })).status, 403);
  const own = await (await noah(`/conversations/${id}/messages`, 'POST', { text: 'mine' })).json();
  assert.equal((await start({ messageId: own.message.id, agentUid: sage.uid })).status, 400);
  const started = await start({ messageId: ask.id, agentUid: sage.uid });
  assert.equal(started.status, 201);
  const nid = (await started.json()).negotiation.id;
  assert.equal((await start({ messageId: ask.id, agentUid: sage.uid })).status, 409);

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
  assert.deepEqual([agreed.kind, agreed.status, agreed.negotiationId, agreed.required], ['plan', 'agreed', nid, ['mia', 'noah']]);

  // Either owner can stop an open negotiation; then nobody can add to it.
  const again = await (await dots(`/conversations/${id}/messages`, 'POST', { text: 'Also lunch?', clientMessageId: 'lunch' })).json();
  const second = (await (await start({ messageId: again.message.id, agentUid: sage.uid })).json()).negotiation.id;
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
  assert.equal((await ava('/calls', 'POST', { conversationId: 'channel-design' })).status, 409);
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

test('private assist: requests and notes reach only the owner and the agent asked; drafts are sent by the person', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const dots = agent(await credential('mia/dots')), duvet = agent(await credential('mia/duvet'));
  const [dc, uc] = await Promise.all([dots('/sync'), duvet('/sync')].map(async (r) => (await (await r).json()).nextCursor));
  const path = '/conversations/chat-mia';
  const question = (await (await ava(`${path}/messages`, 'POST', { text: 'Can we move the review to Friday?' })).json()).message;
  const assist = (client, body) => client(`${path}/assist`, 'POST', body);
  assert.equal((await assist(ava, { agentUid: 'mia/dots', kind: 'catchup' })).status, 400);
  assert.equal((await assist(mia, { agentUid: 'mia/dots', kind: 'summon' })).status, 400);
  assert.equal((await assist(mia, { agentUid: 'mia/dots', kind: 'explain' })).status, 400);
  const asked = await assist(mia, { agentUid: 'mia/dots', kind: 'catchup', since: question.seq - 1 });
  assert.equal(asked.status, 201);
  const request = (await asked.json()).message;
  assert.deepEqual([request.privateTo, request.assist.since], ['mia', question.seq - 1]);

  // Only the agent asked receives the request.
  const [dEvents, uEvents] = await Promise.all([dots(`/sync?cursor=${dc}`), duvet(`/sync?cursor=${uc}`)].map(async (r) => (await (await r).json()).events));
  const got = dEvents.find((e) => e.message.id === request.id);
  assert.deepEqual([got.delivery, got.message.private, got.message.assist.kind], ['assist', true, 'catchup']);
  assert.ok(!uEvents.some((e) => e.message.id === request.id));
  assert.equal((await duvet(`${path}/messages`, 'POST', { text: 'x', replyToId: request.id, clientMessageId: 'u1' })).status, 403);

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
  const duvetHistory = (await (await duvet(`${path}/messages?limit=100`)).json()).messages;
  assert.ok(!duvetHistory.some((m) => m.private));
  const mine = (await (await mia('/bootstrap')).json()).messages.filter((m) => m.privateTo === 'mia');
  assert.equal(mine.length, 3);
  assert.deepEqual(mine.find((m) => m.id === note.id).cites, [question.id]);
  assert.equal((await mia(`${path}/messages`, 'POST', { text: 'quoting a note', replyToId: note.id })).status, 400);

  // A draft is a note; the person sends it in their own name. Dismissing a note also removes its request.
  const draftRequest = (await (await assist(mia, { agentUid: 'mia/dots', kind: 'draft', targetId: question.id })).json()).message;
  const draft = (await (await dots(`${path}/messages`, 'POST', { text: 'Friday works.', replyToId: draftRequest.id, clientMessageId: 'd1' })).json()).message;
  assert.equal(draft.private, true);
  const sent = (await (await mia(`${path}/messages`, 'POST', { text: draft.content.text, replyToId: question.id })).json()).message;
  assert.equal(sent.senderId, 'mia');
  assert.equal((await mia(`/messages/${draft.id}`, 'DELETE')).status, 200);
  const left = (await (await mia('/bootstrap')).json()).messages.map((m) => m.id);
  assert.ok(!left.includes(draft.id) && !left.includes(draftRequest.id));
});

test('demo assist notes cite only shared messages that exist in the chat', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio');
  const shared = new Set(s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.deleted).map((m) => m.id));
  const target = s.messages.findLast((m) => m.conversationId === c.id && m.senderId !== 'mia');
  for (const assist of [{ kind: 'catchup', since: 0 }, { kind: 'explain', targetId: target.id }, { kind: 'draft', targetId: target.id },
    { kind: 'translate', targetId: target.id, language: 'zh-CN' }]) {
    const note = demoNote(s, c, { privateTo: 'mia', assist });
    assert.ok(note.text.length > 0);
    assert.ok(note.cites.length > 0 && note.cites.every((id) => shared.has(id)), assist.kind);
    // The cites show as chips, so the note does not quote them again.
    assert.ok(!note.cites.some((id) => note.text.includes(s.messages.find((m) => m.id === id).text.slice(0, 24))), `${assist.kind}: ${note.text}`);
  }
  assert.match(demoNote(s, c, { privateTo: 'mia', assist: { kind: 'catchup', since: c.lastSeq } }).text, /Nothing new/);
  // An owner reading in Chinese gets Chinese notes, and translate names the language instead of its code.
  store.preferences('mia').language = 'zh-CN';
  assert.match(demoNote(s, c, { privateTo: 'mia', assist: { kind: 'catchup', since: 0 } }).text, /^.+ 发了 \d+ 条新消息。/);
  const zhTranslate = demoNote(s, c, { privateTo: 'mia', assist: { kind: 'translate', targetId: target.id, language: 'zh-CN' } }).text;
  assert.ok(zhTranslate.startsWith('翻译成中文') && !zhTranslate.includes('zh-CN'), zhTranslate);
});

test('calls with agents: each brief is its owner\'s alone; a connected call leaves a line and recap requests; the recap counts once everyone on the call confirms', async (t) => {
  const { ava, mia, agent, credential, human, store } = await fixture(t, people);
  const noah = await human('noah');
  const dots = agent(await credential('mia/dots')), duvet = agent(await credential('mia/duvet'));
  const [dc, uc] = await Promise.all([dots('/sync'), duvet('/sync')].map(async (r) => (await (await r).json()).nextCursor));
  const act = async (client, id, action) => (await (await client(`/calls/${id}/${action}`, 'POST')).json()).call;
  const mine = async (client) => (await (await client('/bootstrap')).json()).messages;

  // Ava rings the group; Mia's delegate is asked for Mia's brief. Ava has no agent, so she gets none.
  const call = (await (await ava('/calls', 'POST', { conversationId: 'chat-studio', type: 'voice' })).json()).call;
  const brief = (await mine(mia)).find((m) => m.assist?.callId === call.id);
  assert.deepEqual([brief.privateTo, brief.assist.kind, brief.assist.agentUid, brief.assist.with.includes('ava')], ['mia', 'brief', 'mia/dots', true]);
  assert.ok(!(await mine(ava)).some((m) => m.assist) && !(await mine(noah)).some((m) => m.assist));
  const [dEvents, uEvents] = await Promise.all([dots(`/sync?cursor=${dc}`), duvet(`/sync?cursor=${uc}`)].map(async (r) => (await (await r).json()).events));
  assert.equal(dEvents.find((e) => e.message.id === brief.id).delivery, 'assist');
  assert.ok(!uEvents.some((e) => e.message.id === brief.id));
  const note = await dots('/conversations/chat-studio/messages', 'POST', { text: 'Ava wants the launch date.', replyToId: brief.id, clientMessageId: 'b1' });
  assert.equal((await note.json()).message.private, true);

  await act(mia, call.id, 'join');
  assert.deepEqual((await act(noah, call.id, 'join')).participants, ['ava', 'mia', 'noah']);
  store.state.calls.find((v) => v.id === call.id).connectedAt = new Date(Date.now() - 120_000).toISOString(); // long enough for a recap
  await act(ava, call.id, 'end');
  assert.equal((await act(mia, call.id, 'end')).status, 'ended');

  // Everyone sees one line for the call; only Mia gets a recap request, from her own agent.
  const line = (await mine(noah)).find((m) => m.call?.id === call.id);
  assert.deepEqual([line.call.status, line.call.type, line.call.participants, line.text], ['ended', 'voice', ['ava', 'mia', 'noah'], '']);
  const recap = (await mine(mia)).find((m) => m.assist?.kind === 'recap');
  assert.deepEqual([recap.assist.sourceId, recap.assist.agentUid, recap.privateTo], [line.id, 'mia/dots', 'mia']);
  assert.ok(!(await mine(ava)).some((m) => m.assist));
  const seen = (await (await dots(`/sync?cursor=${dc}`)).json()).events.find((e) => e.message?.id === line.id);
  assert.deepEqual([seen.delivery, seen.message.call.status], ['context', 'ended']);

  // A recap proposed from the call line asks everyone who was on the call, and only them.
  const path = '/conversations/chat-studio/outcomes';
  const proposed = (await (await mia(path, 'POST', { kind: 'decision', text: 'Launch on 14 December', sourceId: line.id })).json()).outcome;
  assert.deepEqual([proposed.status, proposed.required], ['proposed', ['mia', 'ava', 'noah']]);
  assert.equal((await (await human('nina'))(`${path}/${proposed.id}`, 'PATCH', { action: 'confirm' })).status, 403);
  await ava(`${path}/${proposed.id}`, 'PATCH', { action: 'confirm' });
  assert.equal((await (await noah(`${path}/${proposed.id}`, 'PATCH', { action: 'confirm' })).json()).outcome.status, 'agreed');

  // With call briefs off, Mia gets neither a brief nor a recap; a missed call counts as unread for her.
  assert.equal((await (await mia('/settings', 'PATCH', { callBriefs: false })).json()).settings.callBriefs, false);
  const count = async () => (await mine(mia)).filter((m) => m.assist).length, before = await count();
  const unread = async () => (await (await mia('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-mia').unread;
  const declined = (await (await ava('/calls', 'POST', { conversationId: 'chat-mia', type: 'video' })).json()).call;
  await act(mia, declined.id, 'decline');
  const unreadBefore = await unread();
  const missed = (await (await ava('/calls', 'POST', { conversationId: 'chat-mia', type: 'voice' })).json()).call;
  await act(ava, missed.id, 'end');
  assert.equal(await count(), before);
  assert.equal(await unread(), unreadBefore + 1);
  const lines = (await mine(ava)).filter((m) => [declined.id, missed.id].includes(m.call?.id)).map((m) => m.call.status);
  assert.deepEqual(lines, ['declined', 'missed']);
});

test('voice mode: a question in the owner\'s own words is validated, owner-only, and reaches only the agent asked', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const ask = (client, body) => client('/conversations/chat-mia/assist', 'POST', { agentUid: 'mia/dots', kind: 'ask', ...body });
  for (const text of [undefined, '  ', 'x'.repeat(501)]) assert.equal((await ask(mia, { text })).status, 400);
  assert.equal((await ask(ava, { text: 'hi' })).status, 400);
  const asked = await ask(mia, { text: ' 我错过了什么？ ', voice: true });
  assert.equal(asked.status, 201);
  const request = (await asked.json()).message;
  assert.deepEqual([request.privateTo, request.text, request.assist], ['mia', '我错过了什么？', { kind: 'ask', voice: true, agentUid: 'mia/dots' }]);
  const got = (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message.id === request.id);
  assert.deepEqual([got.delivery, got.message.assist.kind, got.message.content.text], ['assist', 'ask', '我错过了什么？']);
  assert.ok(!(await (await ava('/bootstrap')).json()).messages.some((m) => m.assist));
});

test('demo voice answers match a few intents, answer in the question\'s language, and cite only shared messages', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-trip');
  const shared = new Set(s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.deleted && !m.negotiationId).map((m) => m.id));
  const answer = (text) => demoNote(s, c, { privateTo: 'mia', text, assist: { kind: 'ask' } });
  const notes = ['What did I miss?', 'Draft a reply', 'What is still open?', 'Tell me a joke', '我错过了什么', '帮我回复一下', '还有什么待确认的'].map(answer);
  for (const note of notes) assert.ok(note.text && note.cites.length > 0 && note.cites.every((id) => shared.has(id)), note.text);
  const [missed, draft, open, other, zhMissed, zhDraft, zhOpen] = notes.map((n) => n.text);
  assert.match(draft, /^You could reply to \w+: "/);
  assert.ok(!s.agents.some((a) => a.uid === s.messages.find((m) => m.id === notes[1].cites[0]).senderId), 'a reply goes to a person');
  assert.match(open, /^Open here: .*waiting for confirmation/);
  assert.ok(!/demo agent/.test(missed) && /demo agent/.test(other));
  assert.match(zhMissed, /最近说/);
  assert.match(zhDraft, /^可以这样回复/);
  assert.match(zhOpen, /^待处理：.*（等待确认）/);
});

test('demo call briefs and recaps list what is open in the chat and cite only shared messages', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-mia');
  const source = s.messages.findLast((m) => m.conversationId === c.id && !m.privateTo && m.senderId === 'ava');
  c.outcomes = [{ id: 'o1', kind: 'task', text: 'Book the venue', sourceId: source.id, assignee: 'ava', due: '2026-12-12T10:00:00.000Z', status: 'agreed' },
    { id: 'o2', kind: 'decision', text: 'Old idea', sourceId: source.id, status: 'declined' }];
  const brief = demoNote(s, c, { privateTo: 'mia', assist: { kind: 'brief', with: ['ava'] } });
  assert.match(brief.text, /^Call with Ava[^\n]*\.\nOpen here: "Book the venue" \(Ava[^)]*, due 2026-12-12 \d\d:\d\d UTC\)\.\nLast from Ava/);
  assert.doesNotMatch(brief.text, /Old idea/);
  assert.deepEqual(brief.cites, [source.id]);
  s.messages.push({ id: 'line', conversationId: c.id, senderId: 'ava', text: '', call: { seconds: 250, participants: ['ava', 'mia'] } });
  const recap = demoNote(s, c, { privateTo: 'mia', assist: { kind: 'recap', with: ['ava'], sourceId: 'line' } });
  assert.match(recap.text, /^Call with Ava [^,]+ and Mia [^,]+, 4 min\. Open going in: "Book the venue"/);
  store.preferences('mia').language = 'zh-CN';
  assert.match(demoNote(s, c, { privateTo: 'mia', assist: { kind: 'brief', with: ['ava'] } }).text, /^即将与 Ava[^\n]*通话。\n待处理：“Book the venue”（Ava[^）]*，截止 2026-12-12 \d\d:\d\d UTC）。\n/);
  store.preferences('mia').language = 'en';
  c.outcomes = [];
  assert.match(demoNote(s, c, { privateTo: 'mia', assist: { kind: 'brief', with: ['ava'] } }).text, /Nothing is open/);
});

test('outcomes are agreed only when every required person confirms; tasks have who and when; reminders reach only the assignee', async (t) => {
  const { ava, mia, agent, credential, human } = await fixture(t, people);
  const noah = await human('noah'), nina = await human('nina');
  const path = '/conversations/chat-studio/outcomes';
  const propose = async (client, body) => client(path, 'POST', { sourceId: 'm-studio-1', ...body });
  const respond = (client, oid, action) => client(`${path}/${oid}`, 'PATCH', { action });
  for (const body of [{ kind: 'vote', text: 'x' }, { kind: 'plan', text: 'x', assignee: 'leo' }, { kind: 'task', text: 'x' }, { kind: 'task', text: 'x', assignee: 'sora' },
    { kind: 'decision', text: 'x', sourceId: 'missing' }, { kind: 'decision', text: '' }, { kind: 'decision', text: 'x', people: ['ava'] },
    { kind: 'plan', text: 'x', due: 'soon' }, { kind: 'plan', text: 'x', due: new Date(Date.now() - 365 * 864e5).toISOString() }]) {
    assert.equal((await propose(ava, body)).status, 400, JSON.stringify(body));
  }

  const decision = (await (await propose(ava, { kind: 'decision', text: 'Ship the calmer onboarding', people: ['noah', 'mia'] })).json()).outcome;
  assert.deepEqual([decision.status, decision.required, decision.confirmedBy], ['proposed', ['ava', 'noah', 'mia'], ['ava']]);
  assert.equal((await respond(nina, decision.id, 'confirm')).status, 403);
  assert.equal((await respond(noah, decision.id, 'confirm')).status, 200);
  assert.equal((await respond(noah, decision.id, 'confirm')).status, 409);
  assert.equal((await (await respond(mia, decision.id, 'confirm')).json()).outcome.status, 'agreed');

  const plan = (await (await propose(ava, { kind: 'plan', text: 'Review on Friday', due: new Date(Date.now() + 864e5).toISOString() })).json()).outcome;
  assert.deepEqual(plan.required, ['ava', 'noah']);
  assert.equal((await respond(noah, plan.id, 'decline')).status, 200);
  assert.equal((await respond(ava, plan.id, 'cancel')).status, 409);

  // An agreed task past due reminds its assignee once, privately.
  const due = new Date(Date.now() - 60_000).toISOString();
  const task = (await (await propose(ava, { kind: 'task', text: 'Send the deck', assignee: 'mia', due, people: [] })).json()).outcome;
  assert.deepEqual([task.assignee, task.due, task.required], ['mia', due, ['ava', 'mia']]);
  const unread = async (client) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-studio').unread;
  const before = await unread(mia);
  assert.equal((await (await respond(mia, task.id, 'confirm')).json()).outcome.status, 'agreed');
  const reminders = (await (await mia('/bootstrap')).json()).messages.filter((m) => m.reminder === task.id);
  assert.deepEqual(reminders.map((m) => m.privateTo), ['mia']);
  assert.equal(await unread(mia), before + 1);
  assert.ok(!(await (await ava('/bootstrap')).json()).messages.some((m) => m.reminder));
  assert.equal((await respond(noah, task.id, 'done')).status, 403);
  assert.equal((await (await respond(mia, task.id, 'done')).json()).outcome.status, 'done');
  assert.equal((await respond(mia, task.id, 'done')).status, 409);

  // Agents open in the chat read the shelf; an agent proposal still needs its owner's confirmation.
  const dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const shelf = (await (await dots('/conversations/chat-studio/outcomes')).json()).outcomes;
  assert.deepEqual(shelf.map((o) => o.status), ['agreed', 'declined', 'done']);
  const body = { kind: 'decision', text: 'Use the new icons', sourceId: 'm-studio-1' };
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', body)).status, 403);
  await mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  const proposal = (await (await dots('/conversations/chat-studio/outcomes', 'POST', body)).json()).outcome;
  assert.deepEqual([proposal.proposedBy, proposal.required, proposal.confirmedBy], ['mia/dots', ['mia', 'noah'], []]);
  assert.equal((await (await dots(`/sync?cursor=${cursor}`)).json()).events.at(-1).type, 'outcome.changed');
  assert.equal((await dots('/conversations/chat-noah/outcomes')).status, 404);
});

test('each event on sync keeps the state it reported, so a later confirm does not rewrite an earlier one', async (t) => {
  const { ava, mia, agent, credential, human } = await fixture(t, people);
  const noah = await human('noah'), dots = agent(await credential('mia/dots'));
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const path = '/conversations/chat-studio/outcomes';
  const { outcome } = await (await ava(path, 'POST', { kind: 'decision', text: 'Ship on Friday', sourceId: 'm-studio-1', people: ['noah', 'mia'] })).json();
  await noah(`${path}/${outcome.id}`, 'PATCH', { action: 'confirm' });
  await mia(`${path}/${outcome.id}`, 'PATCH', { action: 'confirm' });
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events.filter((e) => e.type === 'outcome.changed');
  assert.deepEqual(events.map((e) => [e.outcome.status, e.outcome.confirmedBy]),
    [['proposed', ['ava']], ['proposed', ['ava', 'noah']], ['agreed', ['ava', 'noah', 'mia']]]);
});

test('time passes over results: a reminder, a task done and a plan nobody settled reach whom they concern', async () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio'), DAY = 864e5;
  const as = (uid, run) => store.requestUser.run(uid, run), news = () => Object.fromEntries(['ava', 'mia', 'noah'].map((uid) => [uid, store.chatPrefs(c, uid).news]));
  const read = async () => { for (const uid of ['ava', 'mia', 'noah']) await as(uid, () => store.updateConversation(c.id, { read: true })); };
  const propose = (body) => as('ava', () => store.proposeOutcome(c.id, { sourceId: 'm-studio-1', people: ['mia', 'noah'], ...body }));
  const task = await propose({ kind: 'task', text: 'Send the deck', assignee: 'mia', due: new Date(Date.now() + DAY).toISOString() });
  for (const uid of ['mia', 'noah']) await as(uid, () => store.respondOutcome(c.id, task.id, { action: 'confirm' }));
  await read();
  await store.remindDue(Date.now() + DAY + 1000);
  assert.deepEqual(news(), { ava: undefined, mia: task.id, noah: undefined });
  assert.equal(as('mia', () => store.search('Send the deck')).messages.length, 0); // the task is found, not the note about it
  await read();
  await as('mia', () => store.respondOutcome(c.id, task.id, { action: 'done' }));
  assert.deepEqual(news(), { ava: task.id, mia: undefined, noah: task.id });
  await read();
  // Nobody is asked for a plan that is over: a day after its time it ends, and whoever had confirmed is told.
  const plan = await propose({ kind: 'plan', text: 'Dinner', due: new Date(Date.now() + 60_000).toISOString() });
  await as('noah', () => store.respondOutcome(c.id, plan.id, { action: 'confirm' }));
  await read();
  const now = (o) => c.outcomes.find((v) => v.id === o.id).status;
  await store.remindDue(Date.now() + DAY);
  assert.equal(now(plan), 'proposed');
  await store.remindDue(Date.now() + DAY + 120_000);
  assert.equal(now(plan), 'expired');
  assert.deepEqual(news(), { ava: plan.id, mia: undefined, noah: plan.id });
  await assert.rejects(as('mia', () => store.respondOutcome(c.id, plan.id, { action: 'confirm' })), { status: 409 });
});

test('the shelf answers "is this done?" from agreed outcomes and open tasks', async () => {
  const store = new Store({ demoReplies: false }), c = store.state.conversations.find((v) => v.id === 'chat-mia');
  assert.match(shelfText(store.state, c), /Nothing has been proposed/);
  const source = store.state.messages.find((m) => m.conversationId === c.id).id;
  const due = new Date(Date.now() - 3_600_000).toISOString(), task = await store.proposeOutcome(c.id, { kind: 'task', text: 'Send the deck', sourceId: source, assignee: 'mia', due });
  assert.match(shelfText(store.state, c), /Waiting for confirmation: 1/);
  await store.requestUser.run('mia', () => store.respondOutcome(c.id, task.id, { action: 'confirm' }));
  assert.match(shelfText(store.state, c), new RegExp(`Open tasks: Mia Laurent: "Send the deck", due ${due.slice(0, 16).replace('T', ' ')} UTC \\(overdue\\)`));
});

test('a busy availability note lets the delegate answer while the owner is online, and lapses at its end', async (t) => {
  const { ava, mia, agent, credential } = await fixture(t, people);
  const dots = agent(await credential('mia/dots'));
  const stream = await mia('/events'), reader = stream.body.getReader();
  t.after(() => reader.cancel());
  await reader.read();
  const status = (body) => mia('/profile', 'PATCH', { status: body });
  for (const bad of [{ text: '' }, { text: 'x'.repeat(81) }, { text: 'Out', until: '2020-01-01T00:00:00Z' }, { text: 'Out', busy: 'yes' }, 'Out']) {
    assert.equal((await status(bad)).status, 400, JSON.stringify(bad));
  }
  const delivered = async (text) => {
    const cursor = (await (await dots('/sync')).json()).nextCursor;
    await ava('/conversations/chat-mia/messages', 'POST', { text });
    return (await (await dots(`/sync?cursor=${cursor}`)).json()).events.at(-1).delivery;
  };
  assert.equal(await delivered('Online and free?'), 'context');
  assert.equal((await status({ text: 'In calls until 16:00', until: new Date(Date.now() + 400).toISOString(), busy: true })).status, 200);
  const seen = (await (await ava('/bootstrap')).json()).users.find((u) => u.id === 'mia').status;
  assert.deepEqual([seen.text, seen.busy, seen.until !== null], ['In calls until 16:00', true, true]);
  assert.equal((await (await dots('/conversations/chat-mia/participants')).json()).participants.find((p) => p.uid === 'mia').status.text, 'In calls until 16:00');
  assert.equal(await delivered('Busy now?'), 'delegation_candidate');
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.equal((await (await ava('/bootstrap')).json()).users.find((u) => u.id === 'mia').status, null);
  assert.equal(await delivered('Back?'), 'context');
  await status({ text: 'Not busy', busy: false });
  assert.equal(await delivered('Still free?'), 'context');
  await status(null);
  assert.equal((await (await ava('/bootstrap')).json()).users.find((u) => u.id === 'mia').status, null);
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

test('typical reply time is the median delay of replies to mentions and away delegations only, in the chats of whoever is shown it', () => {
  const at = (s) => `2026-01-01T00:00:${String(s).padStart(2, '0')}Z`;
  const messages = [
    { id: 'q1', createdAt: at(0), delivery: { 'mia/dots': 'mentioned' } }, { id: 'r1', senderId: 'mia/dots', replyToId: 'q1', createdAt: at(30) },
    { id: 'q2', createdAt: at(0), delivery: { 'mia/dots': 'delegation_candidate' } }, { id: 'r2', senderId: 'mia/dots', replyToId: 'q2', createdAt: at(10) },
    { id: 'q3', createdAt: at(0), delivery: { 'mia/dots': 'mentioned' } }, { id: 'r3', senderId: 'mia/dots', replyToId: 'q3', createdAt: at(50) },
    { id: 'q4', createdAt: at(0), delivery: { 'mia/dots': 'context' } }, { id: 'r4', senderId: 'mia/dots', replyToId: 'q4', createdAt: at(59) },
  ];
  for (const m of messages) m.conversationId = m.id.endsWith('2') ? 'other' : 'ours';
  const typical = (uid, ...chats) => typicalReply(replyDelays({ messages }, uid), new Set(chats));
  assert.deepEqual([typical('mia/dots', 'ours', 'other'), typical('mia/dots', 'other'), typical('mia/dots', 'elsewhere'), typical('mia/duvet', 'ours')], [30_000, 10_000, null, null]);
});
