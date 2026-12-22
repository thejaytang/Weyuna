import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { delta } from '../src/agents.js';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// Rules that earlier attempts found loose (tests/abuse.test.js, a developer connecting their own agent). Each test fails without
// its rule. Alpine Weekend (chat-trip) has Ava, Leo, Sora and Mia; Leo's muse and Mia's dots are seeded.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };
const HOUR = 3_600_000;

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const f = { store };
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    f[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie });
  }
  f.agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` });
  let id = 0;
  f.mcp = async (secret, name, args = {}) => (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json();
  f.create = async (owner, name) => (await (await f[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  f.token = async (owner, uid, tier) => {
    if (tier) await f[owner]('/agents', 'POST', { action: 'tier', uid, tier });
    return (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  };
  f.chat = (cid = 'chat-trip') => store.state.conversations.find((c) => c.id === cid);
  f.talk = (nid, cid) => f.chat(cid).negotiations.find((n) => n.id === nid);
  f.settings = (policies) => Promise.all(Object.entries(policies).map(([uid, agentTalks]) => f[uid]('/settings', 'PATCH', { agentTalks })));
  f.say = async (who, text, mentions, chat = 'chat-trip', extra = {}) =>
    (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, mentions, ...extra })).json()).message;
  f.handOff = (who, messageId, agentUid, chat = 'chat-trip') => f[who](`/conversations/${chat}/negotiations`, 'POST', { messageId, agentUid });
  f.decide = (who, nid, action, chat = 'chat-trip') => f[who](`/conversations/${chat}/negotiations/${nid}`, 'PATCH', { action });
  f.unread = (uid, cid) => store.chatPrefs(f.chat(cid), uid).unread;
  return f;
}

const refused = (r) => r.result?.isError === true;

test("a person's hand-offs in a chat are capped at three that are live or within the hour, apart from the three their agent may ask for", async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.settings({ leo: 'now', mia: 'now', sora: 'ask' });
  const talks = () => f.chat().negotiations.length, before = talks();
  // m-trip-pay is muse's request to Mia. Leo's muse joins right away, so each hand-off pulls it back in; Mia stops and repeats.
  const made = [];
  for (let i = 0; i < 3; i++) {
    const r = await f.handOff('mia', 'm-trip-pay', 'mia/dots');
    assert.equal(r.status, 201, `hand-off ${i + 1}`);
    made.push((await r.json()).negotiation);
    assert.deepEqual([made[i].status, made[i].askedBy], ['open', 'mia']);
    assert.equal((await f.decide('mia', made[i].id, 'stop')).status, 200);
  }
  // The fourth asks nobody: it is refused, and says what to do instead.
  const fourth = await f.handOff('mia', 'm-trip-pay', 'mia/dots');
  assert.equal(fourth.status, 429);
  assert.match((await fourth.json()).error, /^Three requests you handed off in this chat .* Answer this one yourself, or hand it off later\.$/);
  // Any request in this chat, whoever it is from: the limit is per person and chat, not per message.
  const fromSora = await f.say('sora', 'Mia, do you have the map?', ['mia']);
  assert.equal((await f.handOff('mia', fromSora.id, 'mia/dots')).status, 429);
  assert.equal(talks(), before + 3);
  // Another chat, and another person in this chat, are not held back by Mia's three.
  const studio = await f.say('leo', 'Mia, can you take the release notes?', ['mia'], 'chat-studio');
  assert.equal((await f.handOff('mia', studio.id, 'mia/dots', 'chat-studio')).status, 201);
  const forSora = await f.say('leo', 'Sora, can you bring the sledge?', ['sora']);
  assert.equal((await f.handOff('sora', forSora.id, 'sora/kit')).status, 201);

  // Counted apart, both ways. Mia's three hand-offs leave her agent its own three requests...
  const dots = await f.token('mia', 'mia/dots', 'speak');
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'mia/dots', decision: 'accept' })).status, 200);
  const ask = (secret, people, topic) => f.mcp(secret, 'request_talk', { chatId: 'chat-trip', people, topic });
  for (const topic of ['One', 'Two', 'Three']) assert.ok(!refused(await ask(dots, ['leo'], topic)), topic);
  assert.ok(refused(await ask(dots, ['leo'], 'Four')));
  // ...and muse's three requests leave Leo his own hand-offs.
  const muse = await f.token('leo', 'leo/muse', 'speak');
  for (const topic of ['Uno', 'Due', 'Tre']) assert.ok(!refused(await ask(muse, ['sora'], topic)), topic);
  assert.ok(refused(await ask(muse, ['sora'], 'Quattro')));
  const forLeo = await f.say('mia', 'Leo, when do we leave?', ['leo']);
  assert.equal((await f.handOff('leo', forLeo.id, 'leo/muse')).status, 201);
  assert.equal((await f.handOff('mia', 'm-trip-pay', 'mia/dots')).status, 429);

  // An hour after the first was handed off, Mia may hand off one more: three ended ones count only for the hour.
  f.talk(made[0].id).at = new Date(Date.now() - HOUR - 1000).toISOString();
  const again = await f.handOff('mia', 'm-trip-pay', 'mia/dots');
  assert.equal(again.status, 201);
  // One still going on counts however old it is.
  f.talk((await again.json()).negotiation.id).at = new Date(Date.now() - 5 * HOUR).toISOString();
  assert.equal((await f.handOff('mia', fromSora.id, 'mia/dots')).status, 429);
});

test("a hand-off stays the person's when the asker steps out of it, and a talk saved before askers were recorded counts the same", async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.settings({ leo: 'ask', mia: 'now', sora: 'now' });
  // Three three-way hand-offs by Mia; Leo, who asked, declines each, so each goes on between dots and kit with dots listed first.
  for (const text of ['Who drives?', 'Who cooks?', 'Who pays?']) {
    const m = await f.say('leo', `Mia and Sora: ${text}`, ['mia', 'sora']);
    const n = (await (await f.handOff('mia', m.id, 'mia/dots')).json()).negotiation;
    assert.equal((await f.decide('leo', n.id, 'decline')).status, 200);
    assert.deepEqual([f.talk(n.id).status, f.talk(n.id).parties, f.talk(n.id).startedBy], ['open', ['mia/dots', 'sora/kit'], 'mia']);
  }
  const more = await f.say('leo', 'Mia, and the keys?', ['mia']);
  assert.equal((await f.handOff('mia', more.id, 'mia/dots')).status, 429);
  // They are Mia's, not requests dots made: dots still has its own three.
  const dots = await f.token('mia', 'mia/dots', 'speak');
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['mia/dots'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  assert.ok(!refused(await f.mcp(dots, 'request_talk', { chatId: 'chat-trip', people: ['sora'], topic: 'Skis' })));

  // Saved by an older version: no asker on the talk. A hand-off lists the request's agent first, an agent's request the asking agent.
  const old = [{ parties: ['leo/muse', 'mia/dots'], startedBy: 'mia' }, { parties: ['leo/muse', 'mia/dots'], startedBy: 'mia' }, { parties: ['mia/dots', 'leo/muse'], startedBy: 'mia' }]
    .map((v, i) => ({ id: `old-${i}`, subject: 'Old', status: 'stopped', approvedBy: ['mia'], approveAt: {}, turns: 0, summary: '', confirmedBy: [], at: new Date().toISOString(), ...v }));
  f.chat().negotiations = old;
  assert.deepEqual([f.store.talksAskedBy(f.chat(), 'mia'), f.store.talksAskedBy(f.chat(), 'mia/dots')], [2, 1]);
  assert.equal((await f.handOff('mia', more.id, 'mia/dots')).status, 201);
  assert.equal((await f.handOff('mia', 'm-trip-pay', 'mia/dots')).status, 429);
});

const revoke = (f, owner, uid) => f[owner]('/agents', 'POST', { action: 'revoke', uid });
const turn = async (f, secret, nid, text) => (await f.agent(secret)('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: text, negotiationId: nid })).status;
const sees = async (f, who, trace) => JSON.stringify(await (await f[who]('/bootstrap')).json()).includes(trace);

test('a revoked agent leaves a talk that goes on without it: its owner is out as if they had stopped or declined, and it is told nothing', async (t) => {
  const f = await fixture(t), kit = await f.create('sora', 'kit');
  await f.settings({ leo: 'now', mia: 'now', sora: 'now' });
  const muse = await f.token('leo', 'leo/muse'), dots = await f.token('mia', 'mia/dots');
  // Mia hands off Leo's request to her and Sora: all three agents join, and kit takes a turn.
  const ask = await f.say('leo', 'Mia and Sora, who drives on Saturday?', ['mia', 'sora']);
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.deepEqual([n.status, n.parties, n.approvedBy.sort()], ['open', ['leo/muse', 'mia/dots', 'sora/kit'], ['leo', 'mia', 'sora']]);
  assert.equal(await turn(f, kit, n.id, 'Sora can drive.'), 201);
  const cursor = f.store.state.agentCursor, unread = f.unread('mia'), agent = f.store.state.agents.find((a) => a.uid === 'sora/kit');
  assert.equal((await revoke(f, 'sora', 'sora/kit')).status, 200);
  // The same as Sora stopping her side: it goes on between the other two, Mia, who handed it off, hears of it as unread, and
  // Sora sees nothing more of it.
  const live = f.talk(n.id);
  assert.deepEqual([live.status, live.parties, live.approvedBy.sort(), live.stoppedBy, f.unread('mia')], ['open', ['leo/muse', 'mia/dots'], ['leo', 'mia'], 'sora', unread + 1]);
  assert.ok(!(await sees(f, 'sora', n.id)) && await sees(f, 'mia', n.id));
  assert.deepEqual([await turn(f, dots, n.id, 'Then Mia rides with Sora.'), await turn(f, kit, n.id, 'Still here?')], [201, 401]);
  // The others' agents are told who left. Nothing is addressed to kit after it was revoked, not even that it is out.
  const told = (await (await f.agent(muse)(`/sync?cursor=u${cursor}`)).json()).events.find((e) => e.type === 'negotiation.changed');
  assert.deepEqual([told.negotiation.parties.map((p) => p.uid), told.negotiation.stoppedBy], [['leo/muse', 'mia/dots'], 'sora']);
  assert.ok(!f.store.state.agentJournal.some((e) => e.n > cursor && e.audience.includes('sora/kit')));
  assert.deepEqual(delta(f.store, agent, cursor).events, []);

  // Only invited when its agent is revoked: the same as a decline.
  await f.create('sora', 'fox');
  await f.settings({ sora: 'ask' });
  const next = await f.say('leo', 'Mia and Sora, who cooks on Sunday?', ['mia', 'sora']);
  const m = (await (await f.handOff('mia', next.id, 'mia/dots')).json()).negotiation;
  assert.deepEqual([m.status, m.parties, m.approvedBy.sort()], ['open', ['leo/muse', 'mia/dots', 'sora/fox'], ['leo', 'mia']]);
  assert.equal((await revoke(f, 'sora', 'sora/fox')).status, 200);
  assert.deepEqual([f.talk(m.id).status, f.talk(m.id).parties, f.talk(m.id).declinedBy], ['open', ['leo/muse', 'mia/dots'], 'sora']);
  assert.equal((await f.decide('sora', m.id, 'approve')).status, 404);
});

test('revoking an agent ends a talk nobody else could carry on, and one its owner asked for; a talk that already ended is left as it is', async (t) => {
  const f = await fixture(t), kit = await f.create('sora', 'kit');
  await f.settings({ leo: 'now', mia: 'now', sora: 'now' });
  const dots = await f.token('mia', 'mia/dots');
  // Two people: Mia hands off Sora's request. Without kit nobody is left for dots to talk to, so it ends at once and Mia hears of it.
  const ask = await f.say('sora', 'Mia, do you have the map?', ['mia']);
  const two = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.deepEqual([two.status, two.parties], ['open', ['sora/kit', 'mia/dots']]);
  const unread = f.unread('mia');
  assert.equal((await revoke(f, 'sora', 'sora/kit')).status, 200);
  assert.deepEqual([f.talk(two.id).status, f.talk(two.id).stoppedBy, !!f.talk(two.id).endedAt, f.unread('mia')], ['stopped', 'sora', true, unread + 1]);
  assert.equal(await turn(f, dots, two.id, 'Hello?'), 409);
  assert.equal(await turn(f, kit, two.id, 'Hello?'), 401);
  // It does not wait for its deadline: a day later nothing has changed, and Mia gets no "not settled in time" note.
  await f.store.expireNegotiations(Date.now() + 25 * HOUR);
  assert.equal(f.talk(two.id).status, 'stopped');
  assert.ok(!f.store.state.messages.some((v) => v.expired === two.id));

  // Asked for before the agent was revoked, and due to open by timer: it never opens for an agent that cannot speak.
  await f.create('sora', 'fox');
  await f.settings({ leo: '10m', mia: '10m', sora: '10m' });
  const muse = await f.token('leo', 'leo/muse', 'speak');
  const asked = async (people, topic) => (await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people, topic })).result.structuredContent.negotiation;
  const alone = await asked(['sora'], 'Sledges'), three = await asked(['sora', 'mia'], 'Skis');
  assert.deepEqual([alone.status, three.status, Object.keys(three.approveAt).sort()], ['pending', 'pending', ['leo', 'mia', 'sora']]);
  assert.equal((await revoke(f, 'sora', 'sora/fox')).status, 200);
  assert.deepEqual([f.talk(alone.id).status, f.talk(alone.id).declinedBy], ['declined', 'sora']);
  assert.deepEqual([f.talk(three.id).status, f.talk(three.id).parties, Object.keys(f.talk(three.id).approveAt).sort()], ['pending', ['leo/muse', 'mia/dots'], ['leo', 'mia']]);
  await f.store.expireNegotiations(Date.now() + 11 * 60_000);
  assert.deepEqual([f.talk(alone.id).status, f.talk(three.id).status, f.talk(three.id).approvedBy.sort()], ['declined', 'open', ['leo', 'mia']]);

  // The agent of whoever asked for the talk: it ends for everyone, as when they stop it, and nothing comes back to them as unread.
  const mine = f.unread('leo');
  assert.equal((await revoke(f, 'leo', 'leo/muse')).status, 200);
  assert.deepEqual([f.talk(three.id).status, f.talk(three.id).stoppedBy, f.talk(three.id).parties, f.unread('leo')], ['stopped', 'leo', ['leo/muse', 'mia/dots'], mine]);
  assert.equal(await turn(f, dots, three.id, 'Anyone?'), 409);
  for (const who of ['leo', 'mia']) assert.ok(await sees(f, who, three.id), who);
  // The seeded talk between muse and dots concluded long ago: it and its plan stay as they were.
  assert.deepEqual([f.talk('n-trip').status, f.talk('n-trip').parties], ['concluded', ['leo/muse', 'mia/dots']]);
  assert.equal(f.chat().outcomes.find((o) => o.id === 'o-trip').status, 'proposed');
});
