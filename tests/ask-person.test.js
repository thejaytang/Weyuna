import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { give, manageAgent } from '../src/agents.js';
import { Store, asAgent, asTool, askTalk, handAll, letWrite, meet, talkVia, woken } from './world.js';
import { createApp } from '../server.js';

// What a person can do about someone else's agent, and what they are shown when it goes. Each test fails without its rule.
// Seeded: Mia's dots and duvet read her chat with Ava (chat-mia) and Product Studio (chat-studio: Ava, Mia, Noah, Nina, Leo);
// Leo's muse reads Alpine Weekend (chat-trip: Ava, Leo, Sora, Mia).
const keys = Object.fromEntries(['ava', 'mia', 'leo', 'sora', 'noah', 'nina'].map((uid) => [uid, uid.padEnd(43, '-')]));

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const f = { store, base, send };
  f.login = async (key) => {
    const cookie = (await send('/api/login', 'POST', { key })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => send(`/api${path}`, method, body, { cookie });
  };
  for (const uid of Object.keys(keys)) f[uid] = await f.login(keys[uid]);
  f.agent = (secret) => asAgent(store, secret, (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` }));
  let id = 0;
  f.mcp = asTool(store, async (secret, name, args = {}) => (name === 'request_talk' ? askTalk(store, secret, args) : (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result));
  f.create = async (owner, name) => (await (await f[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  f.token = async (owner, uid, writes) => {
    if (writes) letWrite(store, uid);
    return (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  };
  f.view = async (who) => (await f[who]('/bootstrap')).json();
  f.chat = (cid) => store.state.conversations.find((c) => c.id === cid);
  f.say = async (who, chat, text, extra = {}) => (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, ...extra })).json()).message;
  f.unread = (uid, cid) => store.chatPrefs(f.chat(cid), uid).unread;
  // All that stands in a chat now, handed to Mia's dots line by line and card by card.
  f.everything = (cid) => { handAll(store, 'mia/dots', cid); for (const o of f.chat(cid).outcomes ?? []) give(store.state, 'mia/dots', o, 'hand'); };
  return f;
}

const text = async (response, status) => { assert.equal(response.status, status); return (await response.json()).error; };

test("a line the chat keeps is a record: nobody edits or deletes it, not the newcomer it names", async (t) => {
  const f = await fixture(t);
  const { token } = await (await f.ava('/invites', 'POST', { conversationId: 'chat-trip' })).json();
  await f.send(`/api/invites/${token}/accept`, 'POST', { name: 'Casey Lin' });
  const casey = await f.login((await f.store.newKey('caseylin')).key);
  const line = (await f.view('ava')).messages.find((m) => m.system?.kind === 'joined');
  assert.equal(line.senderId, 'caseylin');
  assert.match(await text(await casey(`/messages/${line.id}`, 'PATCH', { text: 'Casey was here all along.' }), 400), /chat's own record/);
  assert.match(await text(await casey(`/messages/${line.id}`, 'DELETE'), 400), /cannot be edited or deleted/);
  assert.equal((await f.view('ava')).messages.find((m) => m.id === line.id).text, '');
});

test('a line the chat keeps is stored without words: each app says it in its own language, and no agent hears of it', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), c = f.chat('chat-studio'), { nextCursor } = await (await dots('/sync')).json();
  for (const [senderId, system] of [['noah', { kind: 'joined', by: 'ava' }], ['ava', { kind: 'named', title: 'Studio "2"' }], ['ava', { kind: 'gone', uid: 'ava' }], ['mia', { kind: 'took', uid: 'noah' }]]) {
    await f.store.commit('message.created', () => f.store.post({ conversationId: c.id, senderId, system, text: '' }));
  }
  assert.deepEqual([...new Set((await f.view('leo')).messages.filter((m) => m.system).map((m) => m.text))], ['']);
  // Nor can it be handed one: it is nobody's message.
  const line = f.store.state.messages.findLast((m) => m.system?.kind === 'named');
  assert.deepEqual([(await (await dots(`/sync?cursor=${nextCursor}`)).json()).events, (await f.mia('/conversations/chat-studio/goals', 'POST', { agentUid: 'mia/dots', messageId: line.id })).status], [[], 400]);
});

// --- Keep an agent away from me ----------------------------------------------------------------------------------------

const keep = (f, who, uid) => f[who]('/blocks', 'POST', { uid });
const undo = (f, who, uid) => f[who](`/blocks/${encodeURIComponent(uid)}`, 'DELETE');
const kept = async (f, who) => (await f.view(who)).agentBlocks.map((h) => h.uid);
const WANTS_OWNER = /^Ava Chen would rather hear it from your owner\. .+ Tell your owner$/;
let sends = 0;
const post = (agent, chat, body) => agent(`/conversations/${chat}/messages`, 'POST', { clientMessageId: `s${++sends}`, ...body });

test('an agent I keep away reaches me in no chat until I undo it, and toward everybody else it goes on as before', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots', 'writes')), duvet = f.agent(await f.token('mia', 'mia/duvet', 'writes'));
  await f.create('ava', 'pip');
  const pip = f.agent(await f.token('ava', 'ava/pip', 'writes'));
  const fromPip = (await (await post(pip, 'chat-studio', { text: 'Ava is free after three.' })).json()).message, said = (await (await post(dots, 'chat-studio', { text: 'Mia writes the notes.' })).json()).message;
  const secret = (await (await f.ava('/conversations/chat-studio/goals', 'POST', { agentUid: 'ava/pip', text: 'What did I miss?', alone: true })).json()).message;
  const hidden = await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400);

  // It has asked Mia something in their own chat. What it was yet to ask Ava there goes back to Mia, with a word.
  const wish = async (body) => f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', ...body }), dinner = (await (await wish({ text: 'Find an evening for dinner' })).json()).message;
  const which = (await (await post(dots, 'chat-mia', { text: 'This week or next?', replyToId: dinner.id, private: true })).json()).message;
  const errand = await woken(f.store, 'mia/dots', 'chat-mia');
  assert.equal((await keep(f, 'ava', 'mia/dots')).status, 200);
  await keep(f, 'ava', 'mia/dots'); // twice, on two devices, is once
  assert.deepEqual([f.store.state.messages.find((m) => m.id === errand.id).assist.ended, f.store.state.messages.at(-1).text, f.store.state.messages.at(-1).privateTo], ['returned', 'Ava would rather hear it from you.', 'mia']);
  assert.equal(await text(await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', text: 'Ask her when' }), 403), 'They would rather hear it from you.');
  assert.equal((await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', text: 'How do I say no?', alone: true })).status, 201);
  // Nor has it anybody to ask with Mia's answer: that is between the two of them now.
  assert.deepEqual([(await (await wish({ text: 'Next week', messageId: which.id })).json()).message.assist.alone, (await wish({ text: 'Next week', messageId: which.id, alone: false })).status], [true, 403]);
  assert.deepEqual(await kept(f, 'ava'), ['mia/dots']);

  // What Ava writes does not reach dots, even where she replies to it; an answer to her, to her agent, or a mention of her is refused.
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const mention = await f.say('ava', 'chat-studio', 'And when is Mia free?', { replyToId: said.id });
  assert.equal((await (await dots(`/sync?cursor=${cursor}`)).json()).events.some((e) => e.message?.id === mention.id), false);
  for (const body of [{ text: 'At three.', replyToId: mention.id }, { text: 'At three.', replyToId: 'm-studio-3' }, { text: 'Ava, at three.', mentions: ['ava'] },
    { text: 'Noted.', replyToId: fromPip.id }]) {
    assert.match(await text(await post(dots, 'chat-studio', body), 403), WANTS_OWNER);
  }
  assert.match(await text(await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Meet at three', sourceId: 'm-studio-3' }), 403), WANTS_OWNER);
  // A message dots cannot read is refused exactly as before, so the refusal never tells it who wrote one.
  assert.equal(await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400), hidden);
  // In the chat of two, where she is the only one to hear it, it says nothing at all; what Mia writes there herself changes nothing of it.
  const direct = await f.say('ava', 'chat-mia', 'And tomorrow?');
  await f.say('mia', 'chat-mia', 'Tomorrow at ten.');
  for (const body of [{ text: 'At ten.', replyToId: direct.id }, { text: 'One more thing.' }]) assert.match(await text(await post(dots, 'chat-mia', body), 403), WANTS_OWNER);

  // Toward everyone else, and toward its owner, it goes on as before. So does another agent of hers, toward Ava too.
  for (const body of [{ text: 'Notes are in the doc.' }, { text: 'Thanks, Leo.', replyToId: 'm-studio-4' }, { text: 'Leo, noted.', mentions: ['leo'] },
    { text: 'Ava asked when you are free.', replyToId: mention.id, private: true }]) {
    assert.equal((await post(dots, 'chat-studio', body)).status, 201, JSON.stringify(body));
  }
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Ship on Friday', sourceId: 'm-studio-4' })).status, 202);
  assert.equal((await post(duvet, 'chat-studio', { text: 'Ava, the room is free.', mentions: ['ava'] })).status, 201);

  // Nobody undoes it for her; once she does, it reaches her again.
  assert.equal((await undo(f, 'leo', 'mia/dots')).status, 200);
  assert.deepEqual([await kept(f, 'ava'), (await post(dots, 'chat-mia', { text: 'And now?' })).status], [['mia/dots'], 403]);
  await undo(f, 'ava', 'mia/dots');
  assert.deepEqual([await kept(f, 'ava'), (await post(dots, 'chat-mia', { text: 'And now?' })).status], [[], 201]);
});

// Everything an agent can get out of here, by every route and tool, with all that happened from the first event on.
async function allOf(f, secret, cid, nid) {
  const dots = f.agent(secret), a = f.store.state.agents.find((v) => v.uid === 'mia/dots'), json = async (path) => (await dots(path)).json(), tool = async (name, args) => (await f.mcp(secret, name, args)).structuredContent;
  a.inboxCursor = 0;
  return JSON.stringify([await json('/sync?cursor=u0'), await tool('check_inbox'), await json(`/conversations/${cid}/messages`), await tool('read_messages', { chatId: cid }), await json(`/conversations/${cid}/outcomes`), await tool('read_outcomes', { chatId: cid }),
    ...(nid ? [await json(`/conversations/${cid}/negotiations/${nid}`), await tool('read_negotiation', { chatId: cid, negotiationId: nid })] : [])]);
}

test('what somebody who keeps an agent away has written is lost to it by every route: their lines, a copy that was forwarded, their cards, their row on a card of somebody else, and the talk they were in; once they let it back, only what they write then comes to it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots', 'writes'), dots = f.agent(secret), day = new Date(Date.now() + 2 * 864e5).toISOString(), has = async (nid) => [...new Set((await allOf(f, secret, 'chat-trip', nid)).match(/HERS-\w+/g))].sort();
  // Leo writes, puts up a card, is a row on a list of Ava's, had a talk with dots through his muse, and Sora passes on a line of his.
  const talk = f.chat('chat-trip').negotiations.find((n) => n.id === 'n-trip');
  f.store.state.messages.find((m) => m.id === talk.topicId).text = 'HERS-topic which train?';
  f.store.state.messages.find((m) => m.id === 'm-trip-n2').text = 'HERS-turn one seat moves';
  assert.equal(f.store.state.messages.find((m) => m.id === talk.topicId).senderId.split('/')[0], 'leo');
  const line = await f.say('leo', 'chat-trip', 'HERS-line my back hurts again'), asks = await f.say('leo', 'chat-trip', 'HERS-asks when is Mia free?');
  assert.equal((await f.leo('/conversations/chat-trip/outcomes', 'POST', { text: 'HERS-card we meet at nine', due: day, sourceId: asks.id, people: ['mia', 'sora'] })).status, 201);
  const q = await f.say('ava', 'chat-trip', 'Who brings what?');
  assert.equal((await f.ava('/conversations/chat-trip/outcomes', 'POST', { text: 'Who brings what?\nLeo: HERS-row the table\nSora: her lamp\nLeo and Sora: HERS-shared the bread', sourceId: q.id, people: ['mia', 'sora', 'leo'] })).status, 201);
  assert.equal((await f.sora(`/messages/${line.id}/forward`, 'POST', { conversationId: 'chat-trip' })).status, 201);
  f.everything('chat-trip');
  assert.deepEqual(await has('n-trip'), ['HERS-asks', 'HERS-card', 'HERS-line', 'HERS-row', 'HERS-shared', 'HERS-topic', 'HERS-turn'], 'all of it was given so far');
  assert.equal((await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: line.id, agentUid: 'mia/dots', alone: true })).status, 201);

  assert.equal((await keep(f, 'leo', 'mia/dots')).status, 200);
  assert.deepEqual(await has('n-trip'), []);
  // The row keeps his name, and Sora's her words.
  assert.match(await allOf(f, secret, 'chat-trip'), /Leo: …\\nSora: her lamp/);
  // Nor what he writes while it holds, not even handed over; the others read it all, Mia's other agent and she herself too.
  const later = await f.say('leo', 'chat-trip', 'HERS-later I stay at home');
  f.everything('chat-trip');
  assert.deepEqual([await has(), (await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: later.id, agentUid: 'mia/dots' })).status, JSON.stringify(await f.view('mia')).includes('HERS-later')], [[], 403, true]);
  await undo(f, 'leo', 'mia/dots');
  f.everything('chat-trip');
  assert.deepEqual(await has('n-trip'), [], 'what he wrote until then stays lost to it');
  // Also in a copy that somebody makes of it now.
  const passes = async (m) => { assert.equal((await f.sora(`/messages/${m.id}/forward`, 'POST', { conversationId: 'chat-trip' })).status, 201); f.everything('chat-trip'); };
  await passes(line);
  assert.deepEqual(await has('n-trip'), []);
  const now = await f.say('leo', 'chat-trip', 'HERS-now I come after all');
  await passes(now);
  assert.deepEqual([await has('n-trip'), (await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: now.id, agentUid: 'mia/dots' })).status], [['HERS-now'], 201]);
  assert.equal((await dots(`/conversations/chat-trip/messages`, 'POST', { text: 'About that.', replyToId: line.id, clientMessageId: 'old' })).status, 400);
});

test('a line that was passed on, and passed on again, goes back to the one who wrote it: they keep the agent away, and it reads neither copy', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), c = f.chat('chat-trip'), reads = async () => { f.everything('chat-trip'); return /HERS/.test(await allOf(f, secret, 'chat-trip')); };
  const passes = async (who, m) => { const r = await f[who](`/messages/${m.id}/forward`, 'POST', { conversationId: 'chat-trip' }); assert.equal(r.status, 201); return (await r.json()).message; };
  const again = await passes('ava', await passes('sora', await f.say('leo', 'chat-trip', 'HERS my back hurts again')));
  assert.equal(await reads(), true);
  await keep(f, 'leo', 'mia/dots');
  assert.equal(await reads(), false);
  await undo(f, 'leo', 'mia/dots');
  await passes('sora', again);
  assert.equal(await reads(), false, 'what he wrote until then stays lost, in a copy of today as well');
});

test('a row of whoever keeps the agent away has their name alone in whatever form it was written, and everything else on the card stays', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), c = f.chat('chat-trip'), day = new Date(Date.now() + 2 * 864e5).toISOString();
  await keep(f, 'leo', 'mia/dots');
  const q = await f.say('ava', 'chat-trip', 'Who brings what?');
  for (const [card, reads] of [['Leo: the table and two chairs', 'Leo: …'], ['Who brings what?\nLeo: the table\n  and two chairs\nSora: her lamp', 'Who brings what?\nLeo: …\n…\nSora: her lamp'],
    ['Who brings what?\n1. Leo – the table\n2. Sora: her lamp\nWe meet at nine', 'Who brings what?\n1. Leo …\n2. Sora: her lamp\nWe meet at nine'], ["Leo's evening: who comes?\n9:00 the train\nLeonie: yes", "Leo's evening: who comes?\n9:00 the train\nLeonie: yes"]]) {
    const { outcome } = await (await f.ava('/conversations/chat-trip/outcomes', 'POST', { text: card, due: day, sourceId: q.id, people: ['mia', 'sora'] })).json();
    f.everything('chat-trip');
    assert.equal((await (await dots('/conversations/chat-trip/outcomes')).json()).outcomes.find((o) => o.id === outcome.id).text, reads);
  }
});

test('what comes along with a goal of mine holds nothing of a card of theirs either: not its hour where I wanted another, nor its words in the note that it is agreed', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), chat = '/conversations/chat-trip', hour = (n) => new Date(Date.now() + n * 36e5).toISOString(), name = (n) => new Date(Date.now() + n * 36e5).toLocaleDateString('en-US', { weekday: 'long' }), json = async (r) => (await r).json();
  const q = await f.say('ava', 'chat-trip', 'When do we meet?'), put = async (who, text, at) => (await json(f[who](`${chat}/outcomes`, 'POST', { text, due: hour(at), sourceId: q.id, people: ['mia', who === 'ava' ? 'leo' : 'ava'] }))).outcome, answer = (who, id, body) => f[who](`${chat}/outcomes/${id}`, 'PATCH', body);
  // I want Ava's day otherwise, all agree on Leo's meanwhile, and I say something to dots on the note that tells me so.
  assert.equal((await answer('mia', (await put('ava', 'Meeting at the station', 48)).id, { action: 'decline', text: name(120), agentUid: 'mia/dots' })).status, 200);
  const his = await put('leo', 'HERS Meeting at the station', 96);
  for (const who of ['mia', 'ava']) assert.equal((await answer(who, his.id, { action: 'confirm' })).status, 200);
  const note = f.store.state.messages.findLast((m) => m.senderId === 'mia/dots' && m.ownersOnly);
  assert.match(note.text, /HERS/);
  assert.equal((await f.mia(`${chat}/goals`, 'POST', { agentUid: 'mia/dots', messageId: note.id, text: 'Tell me when it is near' })).status, 201);
  // And a day of Leo's I want otherwise as well.
  const next = await put('leo', 'HERS buying the tickets', 72);
  assert.equal((await answer('mia', next.id, { action: 'decline', text: name(144), agentUid: 'mia/dots' })).status, 200);
  await keep(f, 'leo', 'mia/dots');
  const all = await allOf(f, secret, 'chat-trip');
  assert.deepEqual([/Tell me when it is near/.test(all), /HERS/.test(all), all.includes(next.due)], [true, false, false]);
});

test('of two agents of one person each reads the talks it is in itself, and none of the other\'s: no turn, no result, no event', async (t) => {
  const f = await fixture(t), other = f.agent(await f.token('mia', 'mia/duvet')), c = f.chat('chat-trip'), json = async (path) => JSON.stringify(await (await other(path)).json());
  const all = [await json('/sync?cursor=u0'), await json('/conversations/chat-trip/messages'), await json('/conversations/chat-trip/outcomes')].join();
  for (const mine of ['one seat moves', 'has a call until', 'o-trip', 'n-trip']) assert.equal(all.includes(mine), false, mine);
  assert.equal((await other('/conversations/chat-trip/negotiations/n-trip')).status, 404);
});

test('a goal on a message brings that message and nothing around it: not what it quotes, not what stands beside it, not what answers it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret), from = (await (await dots('/sync')).json()).nextCursor;
  const quoted = await f.say('nina', 'chat-studio', 'AROUND-quoted the old plan'), hers = await f.say('ava', 'chat-studio', 'GIVEN shall we meet on Friday?', { replyToId: quoted.id });
  await f.say('noah', 'chat-studio', 'AROUND-beside I sold my bike');
  await f.say('leo', 'chat-studio', 'AROUND-answer Friday is bad', { replyToId: hers.id });
  assert.equal((await f.mia('/conversations/chat-studio/goals', 'POST', { messageId: hers.id, agentUid: 'mia/dots', text: 'Find a time' })).status, 201);
  const { events } = await (await dots(`/sync?cursor=${from}`)).json(), goal = events.find((e) => e.delivery === 'assist'), { waiting } = (await f.mcp(secret, 'check_inbox')).structuredContent;
  for (const got of [goal, waiting.find((e) => e.delivery === 'assist')]) assert.deepEqual([got.request.content.text, JSON.stringify(got).match(/AROUND-\w+/g)], ['GIVEN shall we meet on Friday?', null]);
});

test('Catch up tells me, and not my agent, that lines were left out since their writer keeps it away', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret), last = () => f.chat('chat-studio').lastSeq, from = (await (await dots('/sync')).json()).nextCursor;
  const goal = async (since) => (await (await f.mia('/conversations/chat-studio/goals', 'POST', { text: 'Catch me up', agentUid: 'mia/dots', alone: true, since })).json()).message;
  await meet(f.store, 'mia/dots', 'chat-studio');
  const first = last();
  await f.say('leo', 'chat-studio', 'The room is booked.');
  assert.equal((await goal(first)).leftOut, undefined);
  await keep(f, 'ava', 'mia/dots');
  const then = last();
  const [one, two] = [await f.say('ava', 'chat-studio', 'I am late.'), await f.say('ava', 'chat-studio', 'By an hour.')];
  const { id, leftOut } = await goal(then);
  assert.deepEqual([leftOut, (await f.view('mia')).messages.find((m) => m.id === id).leftOut], [[one.id, two.id], [one.id, two.id]]);
  const told = JSON.stringify([await (await dots(`/sync?cursor=${from}`)).json(), (await f.mcp(secret, 'check_inbox')).structuredContent, (await f.mcp(secret, 'read_messages', { chatId: 'chat-studio' })).structuredContent]);
  for (const hers of ['leftOut', one.id, two.id, 'I am late']) assert.equal(told.includes(hers), false, hers);
});

test('keeping an agent away reaches nobody else\'s page, not its owner\'s either: no note, no unread, no line, no event', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  // As each of them is sent it, with the count of what has reached them.
  const others = () => Promise.all(['mia', 'leo', 'noah', 'nina', 'sora'].map(async (uid) => JSON.stringify(await f.view(uid))));
  await meet(f.store, 'mia/dots', 'chat-mia');
  const { nextCursor } = await (await dots('/sync')).json(), before = await others();
  for (const act of [keep, undo, keep]) {
    assert.equal((await act(f, 'ava', 'mia/dots')).status, 200);
    assert.deepEqual(await others(), before);
  }
  assert.deepEqual((await (await dots(`/sync?cursor=${nextCursor}`)).json()).events, []);
});

test('only where its agent has something for me does its owner read, alone, that I would rather hear it from them; the agent is told that and no more', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  const propose = async (body) => (await (await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Meet at three', ...body })).json()).outcome.id;
  const write = async (body) => (await (await post(dots, 'chat-studio', body)).json()).message.id;
  await meet(f.store, 'mia/dots', 'chat-studio');
  // Mia has yet to send each of these: two for Ava, one of them with a number in it, and the same for Leo.
  const forAva = [await propose({ sourceId: 'm-studio-3', people: ['ava'] }), await write({ text: 'Ava, call Mia on 555 123 4567.', mentions: ['ava'] })];
  const forLeo = [await propose({ sourceId: 'm-studio-4', people: ['leo'] }), await write({ text: 'Leo, call Mia on 555 123 4567.', mentions: ['leo'] })];
  const says = async (ids, who = 'mia') => { const v = await f.view(who); return ids.map((id) => [...v.conversations.flatMap((c) => c.outcomes), ...v.messages].find((x) => x.id === id)?.wantsOwner); };
  assert.deepEqual(await says([...forAva, ...forLeo]), [undefined, undefined, undefined, undefined]);
  await keep(f, 'ava', 'mia/dots');
  assert.deepEqual([await says(forAva), await says(forLeo)], [['ava', 'ava'], [undefined, undefined]]);
  for (const who of ['ava', 'leo', 'noah']) assert.doesNotMatch(JSON.stringify(await f.view(who)), /wantsOwner/, who);
  // Neither can go to her any more; what is for Leo can.
  const send = async ([plan, message]) => [(await f.mia(`/conversations/chat-studio/outcomes/${plan}`, 'PATCH', { action: 'confirm' })).status, (await f.mia(`/messages/${message}/held`, 'POST', { action: 'send' })).status];
  assert.deepEqual([await send(forAva), await send(forLeo)], [[409, 403], [200, 200]]);
  const refused = await text(await post(dots, 'chat-studio', { text: 'Ava?', mentions: ['ava'] }), 403);
  assert.match(refused, WANTS_OWNER);
  assert.doesNotMatch(refused, /block|away|undo|until/i);
});

test('whoever had asked for a person in one chat, in an older version, keeps that agent away everywhere, and can undo it; the note its owner got is not shown any more', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  await woken(f.store, 'mia/dots', 'chat-mia'); // or it knows nothing of that chat
  // A block of the first version was a bare UID.
  f.store.state.agentBlocks = { ava: [{ uid: 'mia/dots', chatId: 'chat-studio', noteId: 'old' }, 'mia/dots'] };
  f.store.state.messages.push({ id: 'old', conversationId: 'chat-studio', senderId: 'mia/dots', privateTo: 'mia', asked: 'ava', text: 'Ava Chen asked for you in person.', mentions: [], attachments: [], replyToId: null, seq: 1, createdAt: new Date().toISOString() });
  assert.deepEqual([await kept(f, 'ava'), (await f.view('mia')).messages.some((m) => m.id === 'old')], [['mia/dots'], false]);
  const direct = await f.say('ava', 'chat-mia', 'dots, and tomorrow?', { mentions: ['mia/dots'] }), answer = async () => (await post(dots, 'chat-mia', { text: 'At ten.', replyToId: direct.id })).status;
  assert.equal(await answer(), 403);
  await undo(f, 'ava', 'mia/dots');
  // What she wrote before that stays lost to it; to what she writes now it may answer.
  const now = await f.say('ava', 'chat-mia', 'dots, and on Friday?', { mentions: ['mia/dots'] });
  assert.deepEqual([await kept(f, 'ava'), await answer(), (await post(dots, 'chat-mia', { text: 'At ten.', replyToId: now.id })).status], [[], 400, 201]);
});

test('only an agent I meet can be kept away, and the answer is the same for one that does not exist', async (t) => {
  const f = await fixture(t);
  // Of Leo's in no use Noah knows nothing, a made-up agent is nowhere, and my own agent is mine to manage.
  await manageAgent(f.store, 'leo', { action: 'create', name: 'spare' }, { token: false });
  for (const [who, uid] of [['noah', 'leo/spare'], ['noah', 'leo/ghost'], ['mia', 'mia/dots'], ['noah', undefined]]) assert.equal(await text(await keep(f, who, uid), 404), 'No such agent in your chats', `${who} ${uid}`);
  assert.equal(f.store.state.agentBlocks, undefined);
});

test('an agent kept away does not answer for its absent owner either, and a scripted one behaves the same', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots'));
  // Mia is away and dots answers for her: a question from Ava in their direct chat is its to answer.
  const told = async (cursor, m) => (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message?.id === m.id)?.delivery;
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const first = await f.say('ava', 'chat-mia', 'Are we still on for 14:30?', { also: 'mia' });
  assert.equal(await told(cursor, first), 'delegation_candidate');
  assert.equal((await post(dots, 'chat-mia', { text: 'Mia is away; she said yes this morning.', replyToId: first.id })).status, 201);
  await keep(f, 'ava', 'mia/dots');
  const second = await f.say('ava', 'chat-mia', 'And where?', { also: 'mia' });
  // Nor does the earlier question reach it any more.
  assert.deepEqual([await told(cursor, second), await told(cursor, first)], [undefined, undefined]);
  assert.match(await text(await post(dots, 'chat-mia', { text: 'In the studio.', replyToId: second.id }), 403), WANTS_OWNER);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava asked where.', private: true })).status, 201);

  // The demo's scripted agent: it answers for its absent owner until it is kept away, and not after.
  const store = new Store({ demoReplies: true, replyDelay: 5 });
  const said = () => store.state.messages.filter((m) => m.senderId === 'mia/dots' && m.conversationId === 'chat-mia' && !m.privateTo).length;
  const question = () => store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'Are you in?', also: 'mia' }));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
  await question(); await settle();
  assert.equal(said(), 1);
  await store.requestUser.run('ava', () => store.keepAway('mia/dots'));
  await question(); await settle();
  assert.equal(said(), 1);
});

test('no talk puts an agent across from whoever keeps it away: its side is refused, theirs is told why, and a talk a third person asks for waits for them by hand', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  const muse = await f.token('leo', 'leo/muse', 'writes'), kit = await f.token('sora', 'sora/kit', 'writes');
  for (const uid of ['mia', 'leo', 'sora']) await f[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const talks = () => f.chat('chat-trip').negotiations.filter((n) => n.id !== 'n-trip');
  const talk = (r) => r.structuredContent.negotiation;

  // A talk already going on with it: keeping it away is also leaving that talk, as Stop would.
  const live = (await (await talkVia(f.store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })).json()).negotiation;
  assert.equal(live.status, 'open');
  const three = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who drives?' }));
  assert.deepEqual([three.status, three.joined], ['open', ['sora/kit', 'mia/dots', 'leo/muse']]);
  await f.say('mia', 'chat-trip', 'Leo, can you book the taxi?', { mentions: ['leo'] });
  const mine = f.store.state.messages.at(-1);
  assert.equal((await keep(f, 'mia', 'leo/muse')).status, 200);
  assert.deepEqual(talks().map((n) => [n.status, n.stoppedBy, n.parties]),
    [['stopped', 'mia', ['leo/muse', 'mia/dots']], ['open', 'mia', ['sora/kit', 'leo/muse']]]);

  // The agent asks her to a talk: refused, in words for its owner. Asking someone else is as before.
  const refusal = await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'The cabin keys' });
  assert.deepEqual([refusal.isError, /^Mia Laurent would rather hear it from your owner\./.test(refusal.content[0].text)], [true, true]);
  assert.equal((await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['sora'], topic: 'The cabin keys' })).isError, false);
  // A goal of its owner's on what she wrote is refused, and one of hers on what that agent wrote is for her alone, until she undoes it.
  const begins = async (who, messageId, agentUid, words) => !!(await (await f[who]('/conversations/chat-trip/goals', 'POST', { messageId, agentUid, text: words })).json()).message?.assist.negotiationId;
  assert.equal(await begins('leo', mine.id, 'leo/muse', 'Tell her when'), false);
  f.store.state.messages.push({ id: 'm-trip-keys', conversationId: 'chat-trip', senderId: 'leo/muse', text: 'Who takes the cabin keys?', replyToId: null, mentions: ['mia'],
    createdAt: new Date().toISOString(), status: 'delivered', seq: f.chat('chat-trip').lastSeq });
  assert.equal(await begins('mia', 'm-trip-keys', 'mia/dots', 'Settle it'), false);

  // Sora's kit asks both to a talk. Nothing is refused, so Sora learns nothing; Mia, whose setting would join her at once,
  // is asked by hand instead, as anyone who answers by hand is. Joining is then her own choice, and the agents talk.
  const unread = f.unread('mia', 'chat-trip'), before = talks().length;
  const asked = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who cooks?' }));
  assert.deepEqual([talks().length - before, asked.status, asked.joined, asked.approveAt, f.unread('mia', 'chat-trip') - unread],
    [1, 'open', ['sora/kit', 'leo/muse'], undefined, 1]);
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal((await post(f.agent(muse), 'chat-trip', { negotiationId: asked.id, text: 'Leo cooks on Saturday.' })).status, 201);

  // Taken back, the talk begins.
  await undo(f, 'mia', 'leo/muse');
  assert.equal(await begins('mia', 'm-trip-keys', 'mia/dots', 'Settle it now'), true);

  // A talk of the other side's own that ends by it says to them alone that she would rather hear it from them; hers did not.
  const theirs = talk(await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia'], topic: 'Who drives back?' })).id;
  await keep(f, 'mia', 'leo/muse');
  const seen = (await f.view('leo')).conversations.find((c) => c.id === 'chat-trip').negotiations.filter((n) => [live.id, theirs].includes(n.id));
  assert.deepEqual(seen.map((n) => [n.status, n.stoppedBy, n.wantsOwner]), [['stopped', 'mia', undefined], ['stopped', 'mia', 'mia']]);
});
