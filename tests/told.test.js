import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';
import { agentSend, authenticate, concludeNegotiation, manageAgent, upgrade } from '../src/agents.js';
import { lastUse } from '../src/mcp.js';

// Who has to be told, and is: whoever confirmed something that did not hold, whoever a message was forwarded to, whoever was
// asked into a talk that was settled without them; and what is no longer true goes. Each test fails without its rule.
// Seeded: Alpine Weekend (chat-trip) is Ava, Leo, Sora and Mia, and Leo's muse reads it.
function setup() {
  const store = new Store({ demoReplies: false }), as = (uid, fn) => store.requestUser.run(uid, fn);
  const chat = (id = 'chat-trip') => store.state.conversations.find((c) => c.id === id);
  return { store, as, chat, agent: (uid) => store.state.agents.find((a) => a.uid === uid),
    unread: (id, ...uids) => uids.map((uid) => store.chatPrefs(chat(id), uid).unread) };
}
const since = (before, after) => after.map((n, i) => n - before[i]);

test('a decline or a withdrawal turns the chat unread for whoever had confirmed, and for nobody else', async () => {
  const { store, as, unread } = setup(), all = () => unread('chat-trip', 'ava', 'leo', 'sora', 'mia');
  const propose = () => as('ava', () => store.proposeOutcome('chat-trip', { kind: 'plan', text: 'Dinner at eight', sourceId: 'm-trip-pay', people: ['leo', 'sora', 'mia'] }));
  const answer = (uid, id, action) => as(uid, () => store.respondOutcome('chat-trip', id, { action }));
  const first = await propose();
  await answer('leo', first.id, 'confirm');
  let before = all();
  await answer('sora', first.id, 'decline');
  assert.deepEqual(since(before, all()), [1, 1, 0, 0], 'Ava proposed and Leo confirmed; Mia had not answered, and Sora knows');
  const second = await propose();
  await answer('mia', second.id, 'confirm');
  before = all();
  await answer('ava', second.id, 'cancel');
  assert.deepEqual(since(before, all()), [0, 0, 0, 1]);
});

test('a forwarded message turns the chat unread for the others in it, as one written there does', async () => {
  const { store, as, unread } = setup(), before = unread('chat-mia', 'ava', 'mia');
  await as('ava', () => store.forwardMessage('m-studio-1', 'chat-mia'));
  assert.equal(unread('chat-mia', 'mia')[0] - before[1], 1);
  assert.equal(unread('chat-mia', 'ava')[0], 0);
});

test('someone asked into a talk that is settled without them is named to those who took part, and does not hand the request off again', async () => {
  const { store, as, chat, agent } = setup();
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  await as('sora', () => store.updateSettings({ agentTalks: 'ask' }));
  await as('leo', () => store.updateSettings({ agentTalks: 'now' }));
  const { message } = await agentSend(store, agent('leo/muse'), chat(), { text: 'Who brings what to the cabin?', mentions: ['mia', 'sora'], clientMessageId: 'cabin' });
  const { id } = await as('mia', () => store.startNegotiation('chat-trip', { messageId: message.id, agentUid: 'mia/dots' }));
  const talk = (uid) => store.snapshot(uid).conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.id === id);
  const left = () => store.snapshot('sora').conversations.find((c) => c.id === 'chat-trip').leftRequests ?? [];
  assert.deepEqual([talk('mia').status, talk('mia').absent, left()], ['open', undefined, []]);
  await concludeNegotiation(store, agent('leo/muse'), 'chat-trip', id, { summary: 'Mia brings the food, Leo the firewood.' });
  assert.deepEqual([talk('mia').absent, talk('leo').absent, talk('sora')], [['sora/kit'], ['sora/kit'], undefined]);
  assert.deepEqual(left(), [message.id]);
  // She is told that it is over, and once those who took part have confirmed, that it is settled: never what they settled.
  const missed = () => store.snapshot('sora').conversations.find((c) => c.id === 'chat-trip').missed;
  assert.deepEqual(missed(), [{ topicId: message.id, uid: 'sora/kit', settled: false }]);
  const again = () => as('sora', () => store.startNegotiation('chat-trip', { messageId: message.id, agentUid: 'sora/kit' }));
  await assert.rejects(again, { status: 409, message: /did not join the talk about this request/ });
  // For good: an offer that came back with a decline would tell her that the others' result fell through.
  await as('mia', () => store.respondOutcome('chat-trip', chat().outcomes.at(-1).id, { action: 'decline' }));
  assert.deepEqual(left(), [message.id]);
  await assert.rejects(again, { status: 409 });
  assert.deepEqual(missed(), [{ topicId: message.id, uid: 'sora/kit', settled: false }], 'nor that it was declined');
  assert.equal(JSON.stringify(store.snapshot('sora')).includes('firewood'), false);
  Object.assign(chat().outcomes.at(-1), { status: 'proposed', confirmedBy: ['mia'] });
  await as('leo', () => store.respondOutcome('chat-trip', chat().outcomes.at(-1).id, { action: 'confirm' }));
  assert.deepEqual(missed(), [{ topicId: message.id, uid: 'sora/kit', settled: true }]);
  // Someone in the group who was never asked is told nothing at all.
  assert.equal(store.snapshot('ava').conversations.find((c) => c.id === 'chat-trip').missed, undefined);
  // The same for a talk about a topic, which hangs under no message: she sees the topic she was asked about, and that it is over.
  const talked = await store.agentRequestTalk(agent('mia/dots'), chat(), { topic: 'The sauna on Saturday', people: ['leo', 'sora'] }), asked = () => chat().negotiations.find((n) => n.id === talked.id);
  await as('mia', () => store.updateNegotiation('chat-trip', talked.id, { action: 'approve' }));
  await concludeNegotiation(store, agent('leo/muse'), 'chat-trip', talked.id, { summary: 'Mia books the sauna for six.' });
  assert.deepEqual(missed()[1], { subject: 'The sauna on Saturday', at: asked().at, uid: 'sora/kit', settled: false });
  assert.equal(JSON.stringify(store.snapshot('sora')).includes('for six'), false);
});

test('the first talk with someone is joined by hand, whatever the timer; once their agents have talked, the timer runs', async () => {
  const { store, as, chat, agent, unread } = setup();
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  await as('sora', () => store.updateSettings({ agentTalks: 'now' }));
  Object.assign(agent('sora/kit'), { tier: 'speak' });
  chat().openAgents.push('sora/kit');
  const talk = (topic) => store.agentRequestTalk(agent('sora/kit'), chat(), { people: ['mia'], topic });
  assert.equal(store.snapshot('mia').settings.agentTalks, '10m', 'the default');
  const before = unread('chat-trip', 'mia'), first = await talk('Who drives?');
  assert.deepEqual([first.status, first.approveAt, since(before, unread('chat-trip', 'mia'))], ['pending', {}, [1]], 'it waits for Mia, and she finds the chat unread');
  await store.expireNegotiations(Date.now() + 60 * 60_000);
  assert.equal(chat().negotiations.at(-1).status, 'pending', 'an hour of silence is no yes');
  await as('mia', () => store.updateNegotiation('chat-trip', first.id, { action: 'approve' }));
  const second = await talk('Who cooks?');
  assert.deepEqual([second.status, Object.keys(second.approveAt)], ['pending', ['mia']]);
  // Leo has talked with Mia but not with Sora: a talk of all three waits for him by hand, not for her.
  const three = await store.agentRequestTalk(agent('sora/kit'), chat(), { people: ['mia', 'leo'], topic: 'Who pays?' });
  assert.deepEqual(Object.keys(three.approveAt), ['mia']);
});

test('a pasted token not used for 30 days ends, one in use never does, and one from before this has 30 days', async () => {
  const { store, agent } = setup(), day = 86_400_000, ago = (days) => new Date(Date.now() - days * day).toISOString();
  const { token } = await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/dots' }), a = agent('mia/dots'), use = () => authenticate(store, `Bearer ${token}`).uid;
  const mine = () => [store.snapshot('mia').agents.find((v) => v.uid === 'mia/dots').hasToken, lastUse(store.state, 'mia').find((v) => v.uid === 'mia/dots').tokenEnded];
  Object.assign(a, { tokenMadeAt: ago(90), tokenUsedAt: ago(29) });
  assert.equal(use(), 'mia/dots');
  assert.deepEqual(mine(), [true, undefined]);
  Object.assign(a, { tokenUsedAt: ago(31) });
  assert.throws(use, { status: 401, message: /not used for 30 days/ });
  assert.deepEqual(mine(), [undefined, true]);
  // Made and never used is the same; a new one starts afresh.
  delete a.tokenUsedAt;
  assert.throws(use, { status: 401 });
  const { token: next } = await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/dots' });
  assert.equal(authenticate(store, `Bearer ${next}`).uid, 'mia/dots');
  // A state saved before tokens could end: the count starts when it is first loaded.
  delete a.tokenMadeAt; delete a.tokenUsedAt;
  upgrade(store.state);
  assert.equal(authenticate(store, `Bearer ${next}`).uid, 'mia/dots');
  // What a client that only reads leaves behind is saved once a day, or a restart would forget that it is in use.
  let saves = 0; store.persist = async () => { saves++; };
  store.tokenUseSaved = new Map();
  for (let i = 0; i < 5; i++) authenticate(store, `Bearer ${next}`);
  assert.equal(saves, 1);
});

test('a brief goes when its call is over, answered or not, and one still being written does not come after it', async () => {
  const { store, as, agent, chat } = setup();
  const briefs = () => store.state.messages.filter((m) => !m.deleted && (m.assist?.kind === 'brief' || m.senderId === 'mia/dots' && m.privateTo === 'mia' && /about to call/i.test(m.text)));
  const ring = async () => {
    const call = await as('ava', () => store.startCall('chat-mia', 'voice'));
    const request = store.state.messages.findLast((m) => m.assist?.kind === 'brief' && m.assist.callId === call.id && m.privateTo === 'mia');
    return { call, request, brief: () => agentSend(store, agent('mia/dots'), chat('chat-mia'), { text: 'You are about to call Ava Chen.', replyToId: request.id, clientMessageId: `b-${call.id}` }) };
  };
  const answered = await ring();
  await answered.brief();
  await as('mia', () => store.joinCall(answered.call.id));
  assert.ok(briefs().length >= 2, 'it stays while they talk');
  await as('ava', () => store.endCall(answered.call.id));
  assert.deepEqual(briefs(), []);
  const missed = await ring();
  await as('ava', () => store.endCall(missed.call.id));
  await assert.rejects(missed.brief);
  assert.deepEqual(briefs(), []);
  // The call's own line stays, and nothing else was touched.
  assert.equal(store.state.messages.filter((m) => m.call && [answered.call.id, missed.call.id].includes(m.call.id) && !m.deleted).length, 2);
});

test('asking for the person keeps every agent of theirs quiet toward the asker in that chat, and taking it back on any of them ends it', async () => {
  const { store, as, chat, agent } = setup(), studio = chat('chat-studio');
  for (const uid of ['mia/dots', 'mia/duvet']) agent(uid).tier = 'speak';
  const mention = (uid, n) => agentSend(store, agent(uid), studio, { text: 'Ava, a question', mentions: ['ava'], clientMessageId: `${uid}-${n}` });
  await as('ava', () => store.askForOwner('chat-studio', { uid: 'mia/dots' }));
  for (const uid of ['mia/dots', 'mia/duvet']) await assert.rejects(() => mention(uid, 1), { status: 403, message: /^Ava Chen asked for your owner in person/ }, uid);
  // Asking again, of the other one, is the same asking: one entry, one note.
  await as('ava', () => store.askForOwner('chat-studio', { uid: 'mia/duvet' }));
  assert.deepEqual([store.snapshot('ava').agentBlocks.length, store.state.messages.filter((m) => m.asked === 'ava' && !m.deleted).length], [1, 1]);
  // Elsewhere, and toward everybody else, they are as before.
  await agentSend(store, agent('mia/duvet'), studio, { text: 'Leo, the notes are in', mentions: ['leo'], clientMessageId: 'leo' });
  await as('ava', () => store.askForOwner('chat-studio', { uid: 'mia/duvet', undo: true }));
  for (const uid of ['mia/dots', 'mia/duvet']) await mention(uid, 2);
});

test('a message people are asked to confirm something about keeps its words until they have answered; nobody else is told why', async () => {
  const { store, as } = setup(), say = await as('ava', () => store.sendMessage('chat-trip', { text: 'The taxi is 12 euros each.', mentions: [] }));
  const plan = await as('leo', () => store.proposeOutcome('chat-trip', { kind: 'decision', text: 'We share the taxi', sourceId: say.id, people: ['ava'] }));
  const edit = () => as('ava', () => store.editMessage(say.id, 'The taxi is 1200 euros each.'));
  await assert.rejects(edit, { status: 409, message: /^People are asked to confirm something about this message/ });
  await as('ava', () => store.respondOutcome('chat-trip', plan.id, { action: 'confirm' }));
  assert.equal((await edit()).text, 'The taxi is 1200 euros each.');
});

test('at tier reply, what an agent proposes on a request handed to it asks its owner and whoever asked, and nobody else', async () => {
  const { store, as, agent } = setup(), mia = await as('nina', () => store.sendMessage('chat-studio', { text: 'Mia, when could you look at it?', mentions: ['mia'] }));
  await as('mia', () => store.startNegotiation('chat-studio', { messageId: mia.id, agentUid: 'mia/dots' }));
  const propose = (people) => store.proposeOutcome('chat-studio', { kind: 'plan', text: 'Tomorrow at three', sourceId: mia.id, people }, agent('mia/dots'));
  await assert.rejects(() => propose(['nina', 'ava', 'leo', 'noah']), { status: 403, message: /for your owner and whoever asked/ });
  assert.deepEqual((await propose(['nina'])).required.sort(), ['mia', 'nina']);
});

test('what an agent has held is only discarded once it no longer reads the chat: taken out or revoked, it says nothing more there', async () => {
  const { store, as, chat, agent } = setup();
  agent('mia/dots').tier = 'speak';
  const { message } = await agentSend(store, agent('mia/dots'), chat('chat-studio'), { text: 'Mia is at 12 Baker Street', mentions: [], clientMessageId: 'held' });
  assert.ok(message.held);
  await as('mia', () => store.setAccess('chat-studio', { openAgents: ['mia/duvet'] }));
  await assert.rejects(() => as('mia', () => store.releaseHeld(message.id, 'send')), { status: 409, message: /no longer reads the chat/ });
  await as('mia', () => store.releaseHeld(message.id, 'discard'));
  assert.ok(store.state.messages.find((m) => m.id === message.id).deleted);
});
