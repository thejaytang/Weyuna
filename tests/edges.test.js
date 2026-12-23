import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { accessible, agentSend, authenticate, concludeNegotiation, digest, history, manageAgent, openDirect, participants, recordChange, sync, turnIn, validateMentions } from '../src/agents.js';
import { connectionsOf, decide, handleMcp, lastUse, register, token } from '../src/mcp.js';
import { Store } from './world.js';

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
  const secret = (c) => c.repeat(43), grant = (c, kind, ms) => ({ kind, hash: digest(secret(c)), agentUid: 'mia/dots', clientId: 'app', grantedAt: ago(0), expiresAt: new Date(Date.now() + ms).toISOString() });
  s.oauth = { clients: [{ client_id: 'app', client_name: 'App', redirect_uris: ['http://127.0.0.1/cb'] }], tokens: [grant('a', 'access', DAY), grant('r', 'refresh', DAY), grant('o', 'access', -1)] };
  assert.equal(authenticate(store, `Bearer ${secret('a')}`).uid, 'mia/dots');
  for (const c of ['r', 'o']) assert.throws(() => authenticate(store, `Bearer ${secret(c)}`), refused(401), c);
  // The app's use is noted on its connection, not on the token the owner once pasted elsewhere; and that one's end does not
  // end the connection.
  await key('mia/dots');
  Object.assign(agent('mia/dots'), { tokenMadeAt: ago(40 * DAY), tokenUsedAt: ago(35 * DAY) });
  const used = agent('mia/dots').tokenUsedAt;
  assert.equal(authenticate(store, `Bearer ${secret('a')}`).uid, 'mia/dots');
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
  // What its owner wrote since answers for them, unless they deleted it.
  for (const deleted of [false, true]) {
    const asked = await as('ava', () => store.sendMessage('chat-mia', { text: 'Still on?' })), mine = await as('mia', () => store.sendMessage('chat-mia', { text: 'Wrong chat, sorry' }));
    if (deleted) await as('mia', () => store.deleteMessage(mine.id));
    assert.equal((await dots.next()).events.find((e) => e.message?.id === asked.id).delivery, deleted ? 'delegation_candidate' : 'context');
  }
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
  // A draft lands in its owner's message box: only where they asked for one, and with one sentence on where a time in it comes from.
  const asked = await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', messageId: id, text: 'Help me reply', alone: true })), answer = { replyToId: asked.id, draft: true };
  for (const more of [{ draft: true }, { draft: true, private: true }, { draft: true, replyToId: id }, { knownFrom: 'From your calendar.', replyToId: asked.id }, { ...answer, draft: 'yes' },
    ...['', 5, 'x'.repeat(101)].map((knownFrom) => ({ ...answer, knownFrom }))]) await assert.rejects(post(more), refused(400), JSON.stringify(more).slice(0, 60));
  const { message } = await post({ ...answer, knownFrom: 'From your calendar.' });
  assert.deepEqual([message.private, message.draft, message.knownFrom], [true, true, 'From your calendar.']);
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
});

const ORIGIN = 'http://127.0.0.1:4173', VERIFIER = 'v'.repeat(43), CALLBACK = 'https://app.example/cb';
// Mia connects an app to dots. `code` is a fresh one each time; `exchange` and `renew` answer as /oauth/token does.
async function connector() {
  const w = await world(), { store, as } = w;
  const app = (extra = {}) => register(store, { redirect_uris: [CALLBACK], client_name: 'App', ...extra });
  const query = (client, extra = {}) => new URLSearchParams(Object.entries({ response_type: 'code', client_id: client.client_id, redirect_uri: CALLBACK, state: 's1', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'), ...extra }).filter(([, v]) => v != null)).toString();
  const approve = async (client, extra) => new URL((await as('mia', () => decide(store, 'mia', { query: query(client, extra), approve: true, agentUid: 'mia/dots' }, ORIGIN))).redirect).searchParams;
  const ask = (client, fields, basic) => token(store, new URLSearchParams({ client_id: client.client_id, ...fields }), basic, ORIGIN);
  const exchange = async (client, extra = {}) => ask(client, { grant_type: 'authorization_code', code: (await approve(client)).get('code'), code_verifier: VERIFIER, ...extra });
  return { ...w, app, approve, ask, exchange, renew: (client, refresh_token) => ask(client, { grant_type: 'refresh_token', refresh_token }) };
}

test('a code is good for a minute, for the app and the address it was made for, and only with the secret the app started with', async (t) => {
  const { store, app, approve, ask, exchange } = await connector(), client = await app(), other = await app();
  await assert.rejects(exchange(client, { code_verifier: 'w'.repeat(43) }), refused(400));
  await assert.rejects(exchange(client, { redirect_uri: 'https://app.example/other' }), refused(400));
  assert.ok((await exchange(client, { redirect_uri: CALLBACK })).access_token);
  await assert.rejects(ask(other, { grant_type: 'authorization_code', code: (await approve(client)).get('code'), code_verifier: VERIFIER }), refused(400));
  const late = (await approve(client)).get('code');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61_000 });
  await assert.rejects(ask(client, { grant_type: 'authorization_code', code: late, code_verifier: VERIFIER }), refused(400));
  // One nobody came for is not kept.
  await approve(client);
  t.mock.timers.setTime(Date.now() + 61_000);
  await approve(client);
  assert.equal(store.oauthCodes.size, 1);
});

test('an app must prove itself with S256, gets its state back as it sent it, and its secret is asked for if it has one', async () => {
  const { app, approve, ask, exchange } = await connector(), client = await app();
  assert.equal((await approve(client, { code_challenge_method: 'plain' })).get('error'), 'invalid_request');
  assert.equal((await approve(client, { code_challenge: 'short' })).get('error'), 'invalid_request');
  assert.deepEqual([(await approve(client)).get('state'), (await approve(client, { state: null })).has('state')], ['s1', false]);
  const secretive = await app({ token_endpoint_auth_method: 'client_secret_post' });
  assert.deepEqual([!!secretive.client_secret, 'client_secret' in client], [true, false]);
  for (const client_secret of ['', 'wrong']) await assert.rejects(exchange(secretive, { client_secret }), refused(401));
  await assert.rejects(ask(secretive, { grant_type: 'authorization_code' }), refused(401));
  assert.ok((await exchange(secretive, { client_secret: secretive.client_secret })).access_token);
});

test('only its live refresh token renews a connection, never of a revoked agent, and what has run out is not kept', async (t) => {
  const { store, s, app, agent, exchange, renew } = await connector(), client = await app(), first = await exchange(client);
  await assert.rejects(renew(client, first.access_token), refused(400));
  const second = await renew(client, first.refresh_token);
  agent('mia/dots').revoked = true;
  await assert.rejects(renew(client, second.refresh_token), refused(400));
  agent('mia/dots').revoked = false;
  assert.equal(connectionsOf(s, 'mia/dots').length, 1);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * DAY });
  assert.equal(connectionsOf(s, 'mia/dots').length, 0);
  await assert.rejects(renew(client, second.refresh_token), refused(400));
  await exchange(client);
  assert.equal(s.oauth.tokens.length, 2);
});

test('an app names one to five addresses on https or this device; past 200 apps the oldest nobody connected goes', async () => {
  const { store, s, app, exchange } = await connector(), at = (n) => Array.from({ length: n }, (_, i) => `https://app.example/${i}`);
  for (const redirect_uris of [[], at(6), CALLBACK, [[CALLBACK]], ['ftp://localhost/cb'], ['http://app.example/cb'], [`${CALLBACK}#x`], [CALLBACK, 'x']]) await assert.rejects(app({ redirect_uris }), refused(400), JSON.stringify(redirect_uris));
  await app({ redirect_uris: at(5) });
  const kept = await app({ client_name: 'Connected' });
  await exchange(kept);
  s.oauth.clients.unshift(s.oauth.clients.pop()); // the oldest of all
  while (s.oauth.clients.length < 200) s.oauth.clients.push({ client_id: `c${s.oauth.clients.length}`, client_name: 'Idle', redirect_uris: [CALLBACK] });
  const [, idle] = s.oauth.clients;
  await app();
  assert.deepEqual([s.oauth.clients.length, s.oauth.clients.includes(idle), s.oauth.clients[0].client_name], [200, false, 'Connected']);
  assert.equal(store.registrations.length, 3);
});

test('My agents says when each app was last used, not when another was', async (t) => {
  const { store, s, app, exchange } = await connector(), [one, two] = [await app({ client_name: 'One' }), await app({ client_name: 'Two' })];
  await exchange(one);
  const { access_token: access } = await exchange(two);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60_000 });
  authenticate(store, `Bearer ${access}`);
  const used = Object.fromEntries(lastUse(s, 'mia').find((v) => v.uid === 'mia/dots').connections.map((v) => [v.clientId, Date.parse(v.usedAt)]));
  assert.equal(used[two.client_id], Date.now());
  assert.ok(used[one.client_id] <= Date.now() - 59_000);
  assert.ok(lastUse(s, 'mia').find((v) => v.uid === 'mia/duvet').connections.length === 0);
});

test('a message that is no request gets no answer, a broken one says so, and a tool takes an object of what it knows', async () => {
  const { store, agent } = await world(), dots = agent('mia/dots'), send = (m) => handleMcp(store, dots, m, ORIGIN);
  for (const m of [{ jsonrpc: '2.0', id: 1, result: {} }, { jsonrpc: '2.0', id: 1, error: { code: 1 } }, { jsonrpc: '2.0', method: 'notifications/initialized' }]) assert.equal(await send(m), null, JSON.stringify(m));
  for (const m of [null, 7, [], {}, { id: 1, method: 'ping' }, { jsonrpc: '1.0', id: 1, method: 'ping' }, { jsonrpc: '1.0', id: 1, result: {} }, { jsonrpc: '2.0', id: 1 }, { jsonrpc: '2.0', id: 1, method: 7 }]) {
    assert.equal((await send(m)).error.code, -32600, JSON.stringify(m));
  }
  const call = (name, args) => send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  for (const args of [[], 'x', 7, false, '']) assert.equal((await call('list_chats', args)).error.code, -32602, JSON.stringify(args));
  for (const args of [undefined, null, {}]) assert.equal((await call('list_chats', args)).result.isError, false);
  assert.match((await call('list_chats', { all: true })).result.content[0].text, /It takes: none/);
  for (const chatId of ['chat-sora', 'none', undefined]) assert.equal((await call('send_message', { chatId, text: 'Hello' })).result.isError, true, String(chatId));
});

test('what an owner decided about a held message is news only for the agent that wrote it, and a deleted message is none', async () => {
  const { store, as, agent } = await world(), inbox = async (uid) => (await handleMcp(store, agent(uid), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_inbox' } }, ORIGIN)).result.structuredContent;
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/dots', 'mia/duvet'] }));
  const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'dots, duvet: what is her number?', mentions: ['mia/dots', 'mia/duvet'] })), { id: other } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Never mind' }));
  for (const uid of ['mia/dots', 'mia/duvet']) await inbox(uid);
  const { message } = await agentSend(store, agent('mia/dots'), store.state.conversations.find((c) => c.id === 'chat-mia'), { text: 'It is +44 20 7946 0958.', replyToId: id, clientMessageId: 'h1' });
  await as('mia', () => store.releaseHeld(message.id, 'discard'));
  await as('ava', () => store.deleteMessage(other));
  assert.deepEqual((await inbox('mia/dots')).waiting.map((e) => [e.type, e.message.id, e.message.held.decision]), [['message.deleted', message.id, 'discarded']]);
  assert.deepEqual((await inbox('mia/duvet')).waiting, []);
});
