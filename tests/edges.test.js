import test from 'node:test';
import assert from 'node:assert/strict';
import { accessible, agentSend, authenticate, concludeNegotiation, digest, history, inviteWithRequest, manageAgent, openDirect, participants, recordChange, sync, turnIn, validateMentions } from '../src/agents.js';
import { connectionsOf } from '../src/mcp.js';
import { Store } from '../src/store.js';

// Rules found by breaking the server one condition at a time: with any of these gone, no other test noticed.
async function world() {
  const store = new Store({ demoReplies: false });
  await store.init();
  const s = store.state, as = (uid, f) => store.requestUser.run(uid, f), chat = (id) => s.conversations.find((c) => c.id === id), agent = (uid) => s.agents.find((a) => a.uid === uid);
  const key = async (uid) => `Bearer ${(await as(uid.split('/')[0], () => manageAgent(store, uid.split('/')[0], { action: 'rotate', uid }))).token}`;
  // What one agent is told of a message, by the message's ID.
  const reader = async (uid) => {
    const auth = await key(uid), ask = (params) => sync(store, auth, new URLSearchParams(params), new AbortController().signal);
    let cursor = (await ask()).nextCursor;
    const next = async () => { const batch = await ask({ cursor }); cursor = batch.nextCursor; return batch; };
    return Object.assign(async () => Object.fromEntries((await next()).events.filter((e) => e.message).map((e) => [e.message.id, e.delivery])), { next, from: (at) => ask({ cursor: at }), at: () => cursor });
  };
  return { store, s, as, chat, agent, key, reader };
}
const refused = (status) => (error) => error.status === status;
const DAY = 86_400_000, ago = (ms) => new Date(Date.now() - ms).toISOString();

test('only a live access token of a connected app signs an agent in: not its refresh token, nor one that has run out', async () => {
  const { store, s, agent, key } = await world();
  const token = (c) => c.repeat(43), grant = (c, kind, ms) => ({ kind, hash: digest(token(c)), agentUid: 'mia/dots', clientId: 'app', grantedAt: ago(0), expiresAt: new Date(Date.now() + ms).toISOString() });
  s.oauth = { clients: [{ client_id: 'app', client_name: 'App', redirect_uris: ['http://127.0.0.1/cb'] }], tokens: [grant('a', 'access', DAY), grant('r', 'refresh', DAY), grant('o', 'access', -1)] };
  assert.equal(authenticate(store, `Bearer ${token('a')}`).uid, 'mia/dots');
  for (const c of ['r', 'o']) assert.throws(() => authenticate(store, `Bearer ${token(c)}`), refused(401), c);
  // The app's use is noted on its connection, not on the token the owner once pasted elsewhere; and that one's end does not
  // end the connection.
  await key('mia/dots');
  Object.assign(agent('mia/dots'), { tokenMadeAt: ago(40 * DAY), tokenUsedAt: ago(35 * DAY) });
  const used = agent('mia/dots').tokenUsedAt;
  assert.equal(authenticate(store, `Bearer ${token('a')}`).uid, 'mia/dots');
  assert.deepEqual([agent('mia/dots').tokenUsedAt, !!s.oauth.tokens[0].usedAt, connectionsOf(s, 'mia/dots').length], [used, true, 1]);
});

test('an agent has a plain name, and a message mentions at most 32', async () => {
  const { store, s, agent, as, chat } = await world();
  for (const name of ['', 'Dots', 'a b', '-a', 'a/b', 'é', 'x'.repeat(33), 7, null, ['a']]) {
    await assert.rejects(as('ava', () => manageAgent(store, 'ava', { action: 'create', name })), refused(400), JSON.stringify(name));
  }
  assert.ok(!s.agents.some((a) => a.ownerUid === 'ava'));
  assert.equal((await as('ava', () => manageAgent(store, 'ava', { action: 'create', name: 'x'.repeat(32) }))).uid, `ava/${'x'.repeat(32)}`);
  assert.throws(() => validateMentions(store, chat('chat-mia'), Array(33).fill('ava')), refused(400));
  assert.deepEqual(validateMentions(store, chat('chat-mia'), Array(32).fill('ava')), ['ava']);
  assert.equal(accessible(undefined, agent('mia/dots')), undefined);
});

test('while someone is away, only the agent they chose is asked for them, and only by what a person wrote', async () => {
  const { store, s, as, reader, chat } = await world();
  const dots = await reader('mia/dots'), duvet = await reader('mia/duvet');
  const { id: asked } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Dinner on Friday?' })), { id: gone } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Never mind' }));
  // A call nobody took leaves a line in the caller's name, and so does someone who joins: neither asks anything.
  const call = await as('ava', () => store.startCall('chat-mia', 'voice', 'page'));
  await as('ava', () => store.endCall(call.id));
  await store.commit('message.created', () => store.post({ conversationId: 'chat-mia', senderId: 'ava', text: 'Ava Chen joined.', system: { kind: 'joined', by: 'mia' } }));
  const lines = s.messages.filter((m) => m.conversationId === 'chat-mia' && (m.call || m.system)).map((m) => m.id);
  assert.equal(lines.length, 2);
  await as('ava', () => store.deleteMessage(gone));
  const told = await dots(), other = await duvet();
  assert.deepEqual([told[asked], other[asked]], ['delegation_candidate', 'context']);
  for (const id of lines) assert.equal(told[id], 'context', s.messages.find((m) => m.id === id).text);
  assert.equal(told[gone], 'context');
});

test('an agent answers a message once: an edit, or one its owner was back for, asks nothing', async () => {
  const { store, as, reader } = await world(), dots = await reader('mia/dots');
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'dots, which day?', mentions: ['mia/dots'] }));
  assert.deepEqual((await dots.next()).events.map((e) => [e.type, e.delivery]), [['message.created', 'mentioned']]);
  await as('ava', () => store.editMessage(id, 'dots, which day suits Mia?', ['mia/dots']));
  assert.deepEqual((await dots.next()).events.map((e) => [e.type, e.delivery]), [['message.updated', 'context']]);
  await as('ava', () => store.sendMessage('chat-mia', { text: 'And where?' }));
  store.connections.set('mia', 1); // Mia is here before dots reads it
  assert.deepEqual((await dots.next()).events.map((e) => e.delivery), ['context']);
  // Nor one that reached its owner while they were here, if they have left since.
  await as('ava', () => store.sendMessage('chat-mia', { text: 'And when?' }));
  store.connections.delete('mia');
  assert.deepEqual((await dots.next()).events.map((e) => e.delivery), ['context']);
  // A forwarded message is news like any other, and may ask the same.
  await as('ava', () => store.forwardMessage(id, 'chat-mia'));
  assert.deepEqual((await dots.next()).events.map((e) => [e.type, e.delivery]), [['message.created', 'delegation_candidate']]);
});

test('an agent that can read a chat no more gets nothing said there before, and nothing of a deleted message is kept for any', async () => {
  const { store, s, as, reader } = await world(), dots = await reader('mia/dots'), duvet = await reader('mia/duvet');
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'The door code is on the fridge' }));
  await as('ava', () => store.proposeOutcome('chat-mia', { kind: 'plan', text: 'Meet at the cabin', sourceId: id }));
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/duvet'] }));
  const { events, conversations } = await dots.next();
  assert.deepEqual([[...new Set(events.map((e) => e.type))], events.at(-1).accessible, conversations], [['access.changed'], false, []]);
  const batch = await duvet.next();
  assert.ok(batch.events.some((e) => e.message?.id === id) && batch.conversations.every((c) => !('openToYou' in c)));
  await as('ava', () => store.deleteMessage(id));
  assert.ok(!JSON.stringify(s.agentJournal).includes('fridge'));
});

test('an agent far behind reads on in batches of 100, and starts again once what it missed is no longer kept', async () => {
  const { store, s, as, reader, agent } = await world(), dots = await reader('mia/dots'), start = dots.at();
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'One' }));
  const more = (n) => { for (let i = 0; i < n; i++) recordChange(store, 'message.updated', { id }); };
  more(149);
  const [first, second] = [await dots.next(), await dots.next()];
  assert.deepEqual([first.events.length, first.hasMore, second.events.length, second.hasMore], [100, true, 50, false]);
  // Only what reaches this agent counts as more.
  more(100);
  await as('ava', () => store.sendMessage('chat-sora', { text: 'Not for dots' }));
  const last = await dots.next();
  assert.deepEqual([last.events.length, last.hasMore], [100, false]);
  more(1100);
  assert.equal(s.agentJournal.length, 1024);
  await assert.rejects(dots.from(start), refused(410));
  await assert.rejects(dots.from(`u${agent('mia/dots').heard + 1}`), refused(400));
});

test('a message keeps its number when it changes, and a new chat counts from one', async () => {
  const { store, s, as } = await world();
  const one = await as('ava', () => store.createConversation({ type: 'group', title: 'New', memberIds: ['mia'] })), say = (text) => as('ava', () => store.sendMessage(one.id, { text }));
  const first = await say('First'), second = await say('Second');
  await as('ava', () => store.editMessage(first.id, 'First, mended'));
  assert.deepEqual([first, second].map(({ id }) => s.messages.find((m) => m.id === id).seq), [1, 2]);
});

test('history and the people of a chat come in pages, and the last says so', async () => {
  const { store, chat, agent } = await world(), dots = agent('mia/dots'), c = chat('chat-studio'), ask = (f, params) => f === 'people' ? participants(store, c, new URLSearchParams(params)) : history(store, dots, c, new URLSearchParams(params));
  const all = ask('history', { limit: 100 }), page = ask('history', { limit: 2 });
  assert.deepEqual([all.nextCursor, all.hasMore, page.hasMore, page.nextCursor], [null, false, true, String(page.messages[0].seq)]);
  const people = ask('people', {}), some = ask('people', { limit: 3 }), rest = ask('people', { limit: 100, cursor: 3 });
  assert.deepEqual([people.nextCursor, some.nextCursor, rest.nextCursor], [null, '3', null]);
  assert.deepEqual([...some.participants, ...rest.participants].map((p) => p.uid), people.participants.map((p) => p.uid));
});

// Mia hands Leo's agent's request in the trip chat to dots; both people have joined, so the agents talk.
async function talk(w) {
  for (const uid of ['leo', 'mia']) await w.as(uid, () => w.store.updateSettings({ agentTalks: 'now' }));
  const { id } = await w.as('mia', () => w.store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
  const c = w.chat('chat-trip'), n = c.negotiations.find((v) => v.id === id);
  let sent = 0;
  const send = (uid, input) => agentSend(w.store, w.agent(uid), c, { clientMessageId: `n${++sent}`, ...input });
  return { c, n, id, send, turn: (uid, text) => send(uid, { text, negotiationId: id }), conclude: (uid, input) => concludeNegotiation(w.store, w.agent(uid), c.id, id, input) };
}

test('a turn asks an answer of the other agent only, a note to an owner is no turn, and revoking an agent leaves the talks of the others', async () => {
  const w = await world(), dots = await w.reader('mia/dots'), { n, send, turn } = await talk(w);
  await dots.next();
  const { message: mine } = await turn('mia/dots', 'Mia pays her share on Friday.'), { message: theirs } = await turn('leo/muse', 'Friday works.');
  assert.deepEqual(await dots(), { [mine.id]: 'context', [theirs.id]: 'negotiation' });
  assert.equal(turnIn(w.s, n), 'mia/dots');
  await send('mia/dots', { text: 'Leo seems to be in a hurry.', negotiationId: n.id, private: true });
  assert.equal(turnIn(w.s, n), 'mia/dots');
  await w.as('mia', () => manageAgent(w.store, 'mia', { action: 'revoke', uid: 'mia/duvet' }));
  assert.equal(n.status, 'open');
});

test('what an agent writes has a length, a chat it reads, and a result of a kind there is', async () => {
  const w = await world(), { c, n, send, turn, conclude } = await talk(w);
  for (const text of ['', '  ', 'x'.repeat(4001), 7, undefined]) await assert.rejects(turn('leo/muse', text), refused(400), String(text).slice(0, 9));
  // dots takes part in this talk and is not in its chat.
  assert.ok(!c.openAgents.includes('mia/dots'));
  await assert.rejects(send('mia/dots', { text: 'Hello all' }), refused(404));
  await turn('leo/muse', 'x'.repeat(4000));
  for (const summary of ['', ' ', 'x'.repeat(501), null]) await assert.rejects(conclude('mia/dots', { summary }), refused(400), String(summary).slice(0, 9));
  for (const kind of ['task', 'party', 1]) await assert.rejects(conclude('mia/dots', { summary: 'Mia pays on Friday', kind }), refused(400), String(kind));
  assert.equal(n.status, 'open');
  await conclude('mia/dots', { summary: 'x'.repeat(500), kind: 'decision' });
  assert.deepEqual([n.status, c.outcomes.at(-1).kind], ['concluded', 'decision']);
  // A note stands on the card for as long as its reader has not answered it: another result still open does not count.
  const note = (uid, text) => send(uid, { text, negotiationId: n.id, private: true }), o = c.outcomes.at(-1);
  await note('mia/dots', 'It is what you asked for.');
  await w.as('mia', () => w.store.respondOutcome(c.id, o.id, { action: 'confirm' }));
  await assert.rejects(note('mia/dots', 'One more thing.'), refused(409));
  await note('leo/muse', 'Mia has confirmed.');
  await w.as('leo', () => w.store.respondOutcome(c.id, o.id, { action: 'decline' }));
  await assert.rejects(note('leo/muse', 'One more thing.'), refused(409));
});

test('what an agent posts names itself once, cites its own chat, and answers a message it can read there', async () => {
  const { store, s, as, chat, agent } = await world(), c = chat('chat-mia'), dots = agent('mia/dots');
  let sent = 0;
  const post = (input, a = dots, where = c) => agentSend(store, a, where, { text: 'Fine.', clientMessageId: `p${++sent}`, ...input });
  await as('mia', () => manageAgent(store, 'mia', { action: 'tier', uid: 'mia/dots', tier: 'speak' }));
  for (const clientMessageId of [7, '', ' ', 'x'.repeat(129), null]) await assert.rejects(post({ clientMessageId }), refused(400), String(clientMessageId));
  await post({ clientMessageId: 'x'.repeat(128) });
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Friday, then?' })), { id: elsewhere } = await as('ava', () => store.sendMessage('chat-studio', { text: 'Another chat' }));
  for (const cites of [id, [elsewhere], [id, 'none'], Array(21).fill(id), {}]) await assert.rejects(post({ cites }), refused(400), JSON.stringify(cites).slice(0, 60));
  assert.deepEqual((await post({ cites: Array(20).fill(id) })).message.cites.length, 20);
  for (const replyToId of [elsewhere, 'none']) await assert.rejects(post({ replyToId }), refused(400));
  // The same clientMessageId is a message of its own from another agent, or in another chat.
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/dots', 'mia/duvet'] }));
  await as('mia', () => manageAgent(store, 'mia', { action: 'tier', uid: 'mia/duvet', tier: 'speak' }));
  const same = { text: 'Same words.', clientMessageId: 'same' };
  assert.deepEqual([(await post(same)).replay, (await post(same)).replay, (await post(same, agent('mia/duvet'))).replay, (await post(same, dots, chat('chat-studio'))).replay], [false, true, false, false]);
  // Sent again after its owner discarded it, a held message is no longer said to wait for them.
  const held = { text: 'Her card is 4111 1111 1111 1111.', clientMessageId: 'held' }, first = await post(held);
  assert.deepEqual([first.held, (await post(held)).held], [true, true]);
  await as('mia', () => store.releaseHeld(first.message.id, 'discard'));
  assert.deepEqual([(await post(held)).replay, (await post(held)).held], [true, undefined]);
  // A note to the owner waits for nobody, and is news for nobody else.
  const unread = () => store.chatPrefs(c, 'ava').unread, before = unread();
  const note = await post({ text: 'Her card is 4111 1111 1111 1111.', private: true });
  assert.deepEqual([note.held, s.messages.find((m) => m.id === note.message.id).privateTo, unread()], [undefined, 'mia', before]);
});

test('an agent that only replies answers the last thing said to everyone there, three times at most, and notes to its owner are not counted', async () => {
  const { store, s, as, chat, agent, reader } = await world(), c = chat('chat-mia'), dots = agent('mia/dots'), read = await reader('mia/dots');
  let sent = 0;
  const post = (input) => agentSend(store, dots, c, { text: 'Fine.', clientMessageId: `p${++sent}`, ...input });
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'dots, which day?', mentions: ['mia/dots'] }));
  await read();
  // What came after it and is not there for everyone: a note, a deleted message, and anything in another chat.
  await post({ text: 'Ava asks which day.', private: true, replyToId: id });
  const gone = await as('ava', () => store.sendMessage('chat-mia', { text: 'Never mind' }));
  await as('ava', () => store.deleteMessage(gone.id));
  await as('ava', () => store.sendMessage('chat-studio', { text: 'Another chat' }));
  const { message } = await post({});
  assert.equal(message.replyToId, id);
  // Each one is news for whoever is there, and what others answer is not counted as its own.
  await as('ava', () => store.sendMessage('chat-mia', { text: 'I can do Friday', replyToId: id }));
  const { unread } = store.chatPrefs(c, 'ava');
  await post({ replyToId: id }); await post({ replyToId: id });
  assert.equal(store.chatPrefs(c, 'ava').unread, unread + 2);
  await assert.rejects(post({ replyToId: id }), refused(429));
  await post({ private: true, replyToId: id });
  assert.equal(s.messages.filter((m) => m.replyToId === id && !m.privateTo).length, 4);
});

test('a request its owner gave an agent: it asks once and waits, and whatever it settles, notes to its owner still go', async () => {
  const { store, s, as, chat, agent } = await world(), c = chat('chat-studio'), dots = agent('mia/dots');
  let sent = 0;
  const post = (input) => agentSend(store, dots, c, { text: 'Which day suits you?', clientMessageId: `p${++sent}`, ...input });
  const { id } = await as('nina', () => store.sendMessage('chat-studio', { text: 'Mia, when do we ship?', mentions: ['mia'] }));
  await as('mia', () => store.startNegotiation('chat-studio', { messageId: id, agentUid: 'mia/dots' }));
  await post({ replyToId: id });
  await assert.rejects(post({ replyToId: id }), refused(409));
  await post({ replyToId: id, private: true, text: 'I asked Nina which day.' });
  await as('nina', () => store.askForOwner('chat-studio', { uid: 'mia/dots' }));
  assert.equal(s.messages.find((m) => m.assist?.targetId === id).assist.ended, 'returned');
  await assert.rejects(post({ replyToId: id }), refused(403));
  await post({ replyToId: id, private: true, text: 'Nina would rather have you.' });
});

test('a note on a talk is short, and goes to its owner also while their answer to a turn is waited for', async () => {
  const w = await world(), { n, send, turn } = await talk(w), note = (text) => send('mia/dots', { text, negotiationId: n.id, private: true });
  await turn('mia/dots', 'x'.repeat(301));
  await turn('leo/muse', 'Which card?');
  assert.equal((await turn('mia/dots', 'Her card is 4111 1111 1111 1111.')).held, true);
  await assert.rejects(turn('mia/dots', 'Hello?'), refused(409));
  await note('x'.repeat(300));
  await assert.rejects(note('x'.repeat(301)), refused(400));
});

test('an agent asks into a direct chat once, with a short note, and never someone who blocked it, also where it is already in', async () => {
  const { store, as, chat, agent } = await world(), duvet = agent('mia/duvet'), c = chat('chat-mia');
  await as('mia', () => manageAgent(store, 'mia', { action: 'tier', uid: 'mia/duvet', tier: 'contact' }));
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/dots'] }));
  for (const note of [7, 'x'.repeat(281), ['x']]) await assert.rejects(openDirect(store, duvet, { peerUid: 'ava', note }), refused(400), String(note).slice(0, 9));
  const ask = () => openDirect(store, duvet, { peerUid: 'ava', note: 'x'.repeat(280) }), { unread } = store.chatPrefs(c, 'ava');
  assert.deepEqual([(await ask()).status, (await ask()).status, c.agentRequests.length, store.chatPrefs(c, 'ava').unread], ['pending', 'pending', 1, unread + 1]);
  assert.equal(c.agentRequests[0].note.length, 280);
  await as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/duvet', decision: 'accept' }));
  assert.equal((await ask()).status, 'open');
  store.state.agentBlocks = { ava: [{ uid: 'mia/duvet' }] };
  await assert.rejects(ask(), refused(403));
  // A link's request is some words, at most 500 characters.
  for (const text of ['', '  ', 'x'.repeat(501), 7, undefined]) await assert.rejects(inviteWithRequest(store, duvet, { text }), refused(400), String(text).slice(0, 9));
  assert.ok(await inviteWithRequest(store, duvet, { text: 'x'.repeat(500) }));
});
