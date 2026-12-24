import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { delta } from '../src/agents.js';
import { Store } from './world.js';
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
  // A hand-off the agents settled is not held against her: that one asked the others once and ended well.
  f.talk(made[1].id).status = 'concluded';
  assert.equal((await f.handOff('mia', fromSora.id, 'mia/dots')).status, 201);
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
  const events = [], heard = f.store.subscribe((e) => events.push(e.type));
  assert.equal((await revoke(f, 'sora', 'sora/kit')).status, 200);
  heard();
  // The revocation and the talk it changes are one save and one event, so no talk is ever left holding an agent that is gone.
  assert.deepEqual(events, ['batch']);
  // The same as Sora stopping her side: it goes on between the other two, nothing is unread for that, and
  // Sora sees nothing more of it.
  const live = f.talk(n.id);
  assert.deepEqual([live.status, live.parties, live.approvedBy.sort(), live.stoppedBy, f.unread('mia')], ['open', ['leo/muse', 'mia/dots'], ['leo', 'mia'], 'sora', unread]);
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

test('an agent taken out of a chat leaves its talk there; one it has in another chat goes on', async (t) => {
  const f = await fixture(t), kit = await f.create('sora', 'kit');
  f.store.haveTalked = () => true;
  await f.settings({ mia: 'now', sora: 'now' });
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' });
  const ask = await f.say('sora', 'Mia, do you have the map?', ['mia']);
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.deepEqual([n.status, await turn(f, kit, n.id, 'It is in the car.')], ['open', 201]);
  const other = f.store.state.conversations.find((c) => c.id !== 'chat-trip' && c.memberIds.includes('sora'));
  (other.negotiations ||= []).push({ ...structuredClone(f.talk(n.id)), id: 'n-elsewhere', topicId: null });
  assert.equal((await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: [] })).status, 200);
  assert.deepEqual([f.talk(n.id).status, f.talk(n.id).stoppedBy, f.talk('n-elsewhere', other.id).status], ['stopped', 'sora', 'open']);
  assert.equal(await turn(f, kit, n.id, 'Still here?'), 409);
});

test('revoking an agent ends a talk nobody else could carry on, and one its owner asked for; a talk that already ended is left as it is', async (t) => {
  const f = await fixture(t), kit = await f.create('sora', 'kit');
  f.store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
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

const edit = (f, who, id, body) => f[who](`/messages/${id}`, 'PATCH', body);
const text = (f, id) => f.store.state.messages.find((m) => m.id === id).text;

test('a request is not edited by someone in a talk about it until the talk ends; someone outside the talk is told nothing by a refusal', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.create('ava', 'pip');
  await f.settings({ leo: 'ask', mia: 'now', sora: 'now', ava: 'now' });
  const dots = await f.token('mia', 'mia/dots');
  const ask = await f.say('leo', 'Mia, can you bring the folding map?', ['mia']);
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  // While it waits for Leo, and once it is open, his request keeps its words and whom it asks.
  for (const step of ['pending', 'open']) {
    assert.equal(f.talk(n.id).status, step);
    for (const body of [{ text: 'Mia, can you pay for the map?' }, { text: 'Can anyone bring the folding map?', mentions: [] }]) {
      const r = await edit(f, 'leo', ask.id, body);
      assert.equal(r.status, 409, step);
      assert.equal((await r.json()).error, 'Agents are talking about this message. You can edit it once their talk ends.');
    }
    if (step === 'pending') assert.equal((await f.decide('leo', n.id, 'approve')).status, 200);
  }
  const stored = f.store.state.messages.find((m) => m.id === ask.id);
  assert.deepEqual([stored.text, stored.mentions, stored.editedAt], ['Mia, can you bring the folding map?', ['mia'], undefined]);
  // Any other message of his is edited as before, and so is the request once the talk has ended.
  const other = await f.say('leo', 'See you all on Saturday.', []);
  assert.equal((await edit(f, 'leo', other.id, { text: 'See you all on Sunday.' })).status, 200);
  assert.equal((await f.agent(dots)(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Mia brings the map.' })).status, 200);
  // What they settled now waits for a yes, and that yes is about these words; once both have answered, he may edit them.
  const waiting = await edit(f, 'leo', ask.id, { text: 'Mia, can you pay for the map?' });
  assert.deepEqual([waiting.status, (await waiting.json()).error], [409, 'People are asked to confirm something about this message. You can edit it once they have answered.']);
  for (const uid of ['mia', 'leo']) assert.equal((await f[uid](`/conversations/chat-trip/outcomes/${f.talk(n.id).outcomeId}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.equal((await edit(f, 'leo', ask.id, { text: 'Mia, can you bring the folding map, please?' })).status, 200);

  // Leo declines his side of a three-way talk on his own request: it goes on without him and he sees nothing of it. His edit
  // is taken as for any message, so the answer does not tell him whether that talk is still going on.
  const three = await f.say('leo', 'Mia and Sora, who drives on Saturday?', ['mia', 'sora']);
  const m = (await (await f.handOff('mia', three.id, 'mia/dots')).json()).negotiation;
  assert.equal((await f.decide('leo', m.id, 'decline')).status, 200);
  assert.deepEqual([f.talk(m.id).status, f.talk(m.id).parties], ['open', ['mia/dots', 'sora/kit']]);
  assert.equal((await edit(f, 'leo', three.id, { text: 'Mia and Sora, who drives on Sunday?' })).status, 200);
  // The same for a bystander whose message an agent chose as a talk's topic: Ava takes no part in the talk about her message.
  const muse = await f.token('leo', 'leo/muse', 'speak');
  const avas = await f.say('ava', 'The cabin has two sledges.', []);
  const talk = (await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia'], messageId: avas.id })).result.structuredContent.negotiation;
  assert.ok(['pending', 'open'].includes(f.talk(talk.id).status) && !(await sees(f, 'ava', talk.id)));
  assert.equal((await edit(f, 'ava', avas.id, { text: 'The cabin has three sledges.' })).status, 200);
});

test('deleting or retracting a request ends every live talk about it for everyone, as when whoever started it stops it', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.settings({ leo: 'now', mia: 'now', sora: 'now' });
  const dots = await f.token('mia', 'mia/dots'), remove = (who, id) => f[who](`/messages/${id}`, 'DELETE');
  const stopped = (nid) => [f.talk(nid).status, f.talk(nid).stoppedBy, !!f.talk(nid).endedAt];
  // Leo deletes his own request while the agents talk about it: the talk ends, Mia, who handed it off, hears of it as unread,
  // her agent is told and has nobody left to answer, and the request is not handed off again.
  const ask = await f.say('leo', 'Mia, can you book the taxi?', ['mia']);
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.equal(n.status, 'open');
  const unread = f.unread('mia'), cursor = (await (await f.agent(dots)('/sync')).json()).nextCursor;
  const events = [], heard = f.store.subscribe((e) => events.push(e.type));
  assert.equal((await remove('leo', ask.id)).status, 200);
  heard();
  assert.deepEqual(events, ['batch'], 'the deletion and the end of its talk are one save and one event');
  assert.deepEqual([...stopped(n.id), f.unread('mia')], ['stopped', 'leo', true, unread + 1]);
  assert.equal(await turn(f, dots, n.id, 'Mia can book it.'), 409);
  const told = (await (await f.agent(dots)(`/sync?cursor=${cursor}`)).json()).events.filter((e) => e.type === 'negotiation.changed').at(-1);
  assert.deepEqual([told.negotiation.status, told.negotiation.stoppedBy, told.negotiation.topic.content], ['stopped', 'leo', null]);
  assert.equal((await f.handOff('mia', ask.id, 'mia/dots')).status, 400);
  // A day later it is still stopped: it did not wait for its deadline, and nothing comes back as "not settled in time".
  await f.store.expireNegotiations(Date.now() + 25 * HOUR);
  assert.ok(f.talk(n.id).status === 'stopped' && !f.store.state.messages.some((v) => v.expired === n.id));

  // An agent's request retracted by its owner: the same. m-trip-pay is muse's; Mia handed it off.
  const pay = (await (await f.handOff('mia', 'm-trip-pay', 'mia/dots')).json()).negotiation;
  assert.equal((await remove('leo', 'm-trip-pay')).status, 200);
  assert.deepEqual(stopped(pay.id), ['stopped', 'leo', true]);

  // Deleted by its author after he stepped out of the talk: it ends for the two who went on, and he learns nothing from it.
  const three = await f.say('leo', 'Mia and Sora, who cooks on Sunday?', ['mia', 'sora']);
  const m = (await (await f.handOff('mia', three.id, 'mia/dots')).json()).negotiation;
  assert.equal((await f.decide('leo', m.id, 'stop')).status, 200);
  assert.deepEqual([f.talk(m.id).status, f.talk(m.id).parties], ['open', ['mia/dots', 'sora/kit']]);
  const gone = await remove('leo', three.id);
  assert.deepEqual([gone.status, await gone.json()], [200, { id: three.id }]);
  assert.deepEqual(stopped(m.id), ['stopped', 'leo', true]);
  assert.ok(!(await sees(f, 'leo', m.id)) && await sees(f, 'sora', m.id));

  // Whoever started the talk deleting its topic gets no unread for it; a talk that already concluded keeps its result.
  const muse = await f.token('leo', 'leo/muse', 'speak');
  const own = await f.say('leo', 'We still need a sledge.', []);
  const asked = (await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['sora'], messageId: own.id })).result.structuredContent.negotiation;
  const mine = f.unread('leo');
  assert.equal((await remove('leo', own.id)).status, 200);
  assert.deepEqual([...stopped(asked.id), f.unread('leo')], ['stopped', 'leo', true, mine]);
  assert.equal((await remove('leo', 'm-trip-ask')).status, 200);
  assert.deepEqual([f.talk('n-trip').status, f.chat().outcomes.find((o) => o.id === 'o-trip').status], ['concluded', 'proposed']);
});

test("a call's line is a record: nobody edits or deletes it, and it stays in its chat; replying and reacting are as before", async (t) => {
  const f = await fixture(t);
  // Ava calls Alpine Weekend, Leo answers, and it lasts two minutes (its connection time is moved back in the state).
  const call = (await (await f.ava('/calls', 'POST', { conversationId: 'chat-trip', type: 'voice' })).json()).call;
  assert.equal((await f.leo(`/calls/${call.id}/join`, 'POST')).status, 200);
  f.store.state.calls.find((v) => v.id === call.id).connectedAt = new Date(Date.now() - 120_000).toISOString();
  assert.equal((await f.ava(`/calls/${call.id}/end`, 'POST')).status, 200);
  const line = () => f.store.state.messages.find((m) => m.call?.id === call.id), id = line().id, was = structuredClone(line());
  assert.deepEqual([was.senderId, was.call.participants], ['ava', ['ava', 'leo']]);
  // The caller, whose message it is stored as, and everyone else: the same plain refusal, and the line is untouched.
  for (const who of ['ava', 'leo', 'mia']) {
    for (const [method, body] of [['PATCH', { text: 'We talked for two hours' }], ['PATCH', { text: 'x', mentions: [] }], ['DELETE']]) {
      const r = await f[who](`/messages/${id}`, method, body);
      assert.equal(r.status, 400, `${who} ${method}`);
      assert.equal((await r.json()).error, "A call's line is its record in the chat. It cannot be edited or deleted.");
    }
  }
  assert.deepEqual(line(), was);
  // What else a person can do with a line is unchanged: react and reply to it. Forwarded, it would be a message with no words.
  assert.equal((await f.mia(`/messages/${id}/reactions`, 'POST', { emoji: '👍' })).status, 200);
  assert.equal((await f.mia('/conversations/chat-trip/messages', 'POST', { text: 'Sorry I missed it.', replyToId: id })).status, 201);
  assert.equal((await f.mia(`/messages/${id}/forward`, 'POST', { conversationId: 'chat-mia' })).status, 400);
  assert.deepEqual([line().reactions.map((v) => v.emoji), line().deleted, line().editedAt], [['👍'], undefined, undefined]);
  // Any other message is edited and deleted as before.
  const own = await f.say('ava', 'Thanks both.', []);
  assert.equal((await f.ava(`/messages/${own.id}`, 'PATCH', { text: 'Thanks, both.' })).status, 200);
  assert.equal((await f.ava(`/messages/${own.id}`, 'DELETE')).status, 200);
});

test('a reply-tier agent answers one mention at most three times; notes to its owner, a talk\'s turns and agents that may speak are not held by it', async (t) => {
  const f = await fixture(t);
  // Ava's pip, at tier reply, is open in her own group. Mia mentions it.
  const pip = await f.create('ava', 'pip'), api = f.agent(pip);
  await f.ava('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['ava/pip'] });
  const post = (client, body) => client('/conversations/chat-trip/messages', 'POST', body);
  const reply = (to, text, extra = {}) => post(api, { text, clientMessageId: text, replyToId: to, ...extra });
  const mention = await f.say('mia', 'pip, which train does Ava take?', ['ava/pip']);
  for (const text of ['The 10:05.', 'It arrives 14:30.', 'Platform 4.']) assert.equal((await reply(mention.id, text)).status, 201, text);
  // The fourth is refused over HTTP and MCP, and says what the limit is and what to do.
  const fourth = await reply(mention.id, 'One more thing.');
  assert.equal(fourth.status, 429);
  assert.match((await fourth.json()).error, /^You have replied to this message three times, .* Wait until you are mentioned again; a note to your owner \(private: true\) is not limited$/);
  const tool = await f.mcp(pip, 'send_message', { chatId: 'chat-trip', text: 'And another.', replyToId: mention.id });
  assert.ok(refused(tool) && /three times/.test(tool.result.content[0].text));
  const sent = () => f.store.state.messages.filter((m) => m.senderId === 'ava/pip' && !m.privateTo && !m.negotiationId).length;
  assert.equal(sent(), 3);
  // Sending one of the three again with its clientMessageId is still answered as the replay it is.
  const again = await reply(mention.id, 'Platform 4.');
  assert.deepEqual([again.status, (await again.json()).replay], [200, true]);
  // Its owner retracting a reply gives no reply back, and text that would be held for its owner is refused the same.
  const last = f.store.state.messages.findLast((m) => m.senderId === 'ava/pip');
  assert.equal((await f.ava(`/messages/${last.id}`, 'DELETE')).status, 200);
  assert.equal((await reply(mention.id, 'Platform 5, sorry.')).status, 429);
  assert.equal((await reply(mention.id, 'Call Ava on +44 20 7946 0958.')).status, 429);
  // Notes only Ava sees are not replies in the chat: as many as it likes, about the same message.
  for (const text of ['Note 1', 'Note 2', 'Note 3', 'Note 4', 'Note 5']) assert.equal((await reply(mention.id, text, { private: true })).status, 201, text);
  assert.equal(sent(), 3);
  // A new mention is a new message to answer; the old one stays used up.
  const next = await f.say('mia', 'pip, and the return?', ['ava/pip']);
  assert.equal((await reply(next.id, 'The 17:20 on Sunday.')).status, 201);
  assert.equal((await reply(mention.id, 'About the first one again.')).status, 429);

  // A talk's turns are not held by it: dots, also at tier reply, answers the same turn four times.
  await f.settings({ leo: 'now', mia: 'now' });
  const muse = await f.token('leo', 'leo/muse'), dots = await f.token('mia', 'mia/dots');
  const n = (await (await f.handOff('mia', 'm-trip-pay', 'mia/dots')).json()).negotiation;
  const first = (await (await post(f.agent(muse), { text: 'Transfer or shared pot?', clientMessageId: 't0', negotiationId: n.id })).json()).message;
  for (const text of ['Shared pot.', 'By Thursday.', 'In euros.', 'From Mia.']) {
    assert.equal((await post(f.agent(dots), { text, clientMessageId: text, negotiationId: n.id, replyToId: first.id })).status, 201, text);
  }
  // An agent its owner lets speak posts on its own, so replying is not what limits it: five replies to one message, and one without.
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  for (const text of ['A', 'B', 'C', 'D', 'E']) assert.equal((await post(f.agent(muse), { text, clientMessageId: `s-${text}`, replyToId: mention.id })).status, 201, text);
  assert.equal((await post(f.agent(muse), { text: 'Unprompted.', clientMessageId: 's-free' })).status, 201);
});

test('whoever steps out of a talk that goes on starts no second talk on the same request, for good, and only their own view says so', async (t) => {
  const f = await fixture(t);
  const kit = await f.create('sora', 'kit'), pip = await f.create('ava', 'pip');
  await f.settings({ leo: 'now', mia: 'ask', sora: 'ask', ava: 'ask' }); // while muse asks, or their agents would have it at once
  const muse = await f.token('leo', 'leo/muse', 'speak'), dots = await f.token('mia', 'mia/dots');
  const post = (secret, body) => f.agent(secret)('/conversations/chat-trip/messages', 'POST', body);
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' })).status, 200);
  // muse asks Mia, Sora and Ava. Mia hands it off: muse, dots and kit join, and Ava's pip is invited.
  const ask = (await (await post(muse, { text: 'Who brings what to the cabin?', mentions: ['mia', 'sora', 'ava'], clientMessageId: 'cabin' })).json()).message;
  await f.settings({ sora: 'now' });
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.deepEqual([n.status, n.parties, n.approvedBy.sort()], ['open', ['leo/muse', 'mia/dots', 'sora/kit', 'ava/pip'], ['leo', 'mia', 'sora']]);
  const talks = () => f.chat().negotiations.filter((v) => v.topicId === ask.id).length;
  const view = async (who) => (await (await f[who]('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-trip');
  for (const who of ['mia', 'sora', 'ava', 'leo']) assert.equal((await view(who)).leftRequests, undefined, who);

  // Sora leaves, then Ava declines: the talk goes on between muse and dots, and names only Ava as the latest to step out by a decline.
  assert.equal((await f.decide('sora', n.id, 'stop')).status, 200);
  assert.equal((await f.decide('ava', n.id, 'decline')).status, 200);
  assert.deepEqual([f.talk(n.id).status, f.talk(n.id).parties, f.talk(n.id).leftBy], ['open', ['leo/muse', 'mia/dots'], ['sora', 'ava']]);
  // Neither can hand the same request off: no second talk, nobody asked again, and the words say what they can do.
  const unread = ['mia', 'leo'].map((uid) => f.unread(uid));
  const refusals = {};
  for (const [who, agentUid] of [['sora', 'sora/kit'], ['ava', 'ava/pip']]) {
    const r = await f.handOff(who, ask.id, agentUid);
    refusals[who] = [r.status, await r.text()];
    assert.equal(r.status, 409, who);
    assert.equal(JSON.parse(refusals[who][1]).error, 'You declined, left or did not join the talk about this request, so you cannot hand it off again. You can still answer it yourself.');
  }
  assert.deepEqual([talks(), ['mia', 'leo'].map((uid) => f.unread(uid))], [1, unread]);
  // Their agents asking for a talk about that message are the same door; a talk about a topic of its own is not.
  await f.sora('/agents', 'POST', { action: 'tier', uid: 'sora/kit', tier: 'speak' });
  const again = await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia'], messageId: ask.id });
  assert.ok(refused(again) && /^Your owner declined or left a talk about this message/.test(again.result.content[0].text));
  assert.ok(!refused(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia'], topic: 'Sledges' })));
  assert.equal(talks(), 1);

  // The marker is in their own view only: not Mia's or Leo's, who are in the talk, and not in what any agent reads.
  assert.deepEqual([(await view('sora')).leftRequests, (await view('ava')).leftRequests, (await view('mia')).leftRequests, (await view('leo')).leftRequests],
    [[ask.id], [ask.id], undefined, undefined]);
  for (const secret of [kit, pip, dots, muse]) {
    const read = JSON.stringify([await (await f.agent(secret)('/sync')).json(), await (await f.agent(secret)('/sync?cursor=u0')).json(),
      await f.mcp(secret, 'check_inbox'), await f.mcp(secret, 'list_chats'), await f.mcp(secret, 'read_negotiation', { chatId: 'chat-trip', negotiationId: n.id })]);
    assert.ok(!read.includes('leftRequests') && !read.includes('leftBy'), 'an agent reads the marker');
  }
  // They still answer the request themselves, and hand off any other.
  assert.equal((await f.sora('/conversations/chat-trip/messages', 'POST', { text: 'I bring the drinks.', replyToId: ask.id })).status, 201);
  await f.settings({ sora: 'ask' });
  const other = (await (await post(muse, { text: 'Sora, can you bring the sledge?', mentions: ['sora'], clientMessageId: 'sledge' })).json()).message;
  assert.equal((await f.handOff('sora', other.id, 'sora/kit')).status, 201);

  // For good: however the talk ends, the answer and the marker stay word for word the same, so neither tells them how it went.
  const same = async (label) => {
    for (const [who, agentUid] of [['sora', 'sora/kit'], ['ava', 'ava/pip']]) {
      const r = await f.handOff(who, ask.id, agentUid);
      assert.deepEqual([r.status, await r.text()], refusals[who], `${who} ${label}`);
      assert.deepEqual((await view(who)).leftRequests, [ask.id], `${who} ${label}`);
    }
  };
  assert.equal((await f.agent(dots)(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Mia brings food, Leo firewood.' })).status, 200);
  await same('after it concluded');
  const plan = f.chat().outcomes.find((o) => o.id === f.talk(n.id).outcomeId);
  assert.equal((await f.leo(`/conversations/chat-trip/outcomes/${plan.id}`, 'PATCH', { action: 'decline' })).status, 200);
  await same('after its result was declined');
  // Mia, who is in it, gets the request back and hands it off again. Sora's kit is asked into the new talk, and she may join it.
  await f.settings({ sora: 'now' });
  const retry = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  assert.ok(retry.parties.includes('sora/kit') && retry.approvedBy.includes('sora'));
  assert.equal((await f.decide('mia', retry.id, 'stop')).status, 200);
  await same('after a second talk was stopped by whoever started it');
});

test('a decline that ends the talk leaves the request with everyone, and a talk saved before leavers were listed still counts', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.settings({ leo: 'ask', mia: 'now', sora: 'ask' });
  const muse = await f.token('leo', 'leo/muse', 'speak');
  const ask = (await (await f.agent(muse)('/conversations/chat-trip/messages', 'POST', { text: 'Who drives on Saturday?', mentions: ['mia', 'sora'], clientMessageId: 'drive' })).json()).message;
  const n = (await (await f.handOff('mia', ask.id, 'mia/dots')).json()).negotiation;
  // Leo declines and it waits for Sora; her decline leaves nobody for dots to talk to, so it ends. She is still in it and sees
  // how it ended, so nothing is hidden from her: the request is hers to hand off, as it is Mia's.
  assert.equal((await f.decide('leo', n.id, 'decline')).status, 200);
  assert.equal((await f.decide('sora', n.id, 'decline')).status, 200);
  assert.deepEqual([f.talk(n.id).status, f.talk(n.id).leftBy, f.talk(n.id).parties], ['declined', ['leo'], ['mia/dots', 'sora/kit']]);
  assert.ok(await sees(f, 'sora', n.id));
  assert.equal((await f.handOff('sora', ask.id, 'sora/kit')).status, 201);

  // Saved by an older version: no list, only the latest to decline and the latest to stop. Whoever of them is no longer a
  // party stepped out; whoever still is ended it.
  const old = (id, topicId, more) => ({ id, topicId, parties: ['leo/muse', 'mia/dots'], startedBy: 'mia', status: 'open', approvedBy: ['leo', 'mia'], approveAt: {},
    turns: 0, summary: '', confirmedBy: [], at: new Date(Date.now() - 3 * HOUR).toISOString(), ...more });
  const two = (await (await f.agent(muse)('/conversations/chat-trip/messages', 'POST', { text: 'Who cooks on Sunday?', mentions: ['mia', 'sora'], clientMessageId: 'cook' })).json()).message;
  f.chat().negotiations = [old('old-1', two.id, { declinedBy: 'sora' }), old('old-2', 'm-trip-pay', { status: 'stopped', stoppedBy: 'mia' })];
  assert.deepEqual([f.store.leftRequests(f.chat(), 'sora'), f.store.leftRequests(f.chat(), 'mia'), f.store.leftRequests(f.chat(), 'leo')], [[two.id], [], []]);
  assert.equal((await f.handOff('sora', two.id, 'sora/kit')).status, 409);
  assert.equal((await f.handOff('mia', 'm-trip-pay', 'mia/dots')).status, 201);
  // Someone else stepping out of that old talk later keeps her on its list.
  await f.create('ava', 'pip');
  f.chat().negotiations[0].parties.push('ava/pip');
  assert.equal((await f.decide('ava', 'old-1', 'decline')).status, 200);
  assert.deepEqual(f.talk('old-1').leftBy, ['sora', 'ava']);
});
