import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';
import { agentSend, concludeNegotiation, manageAgent } from '../src/agents.js';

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
  const again = () => as('sora', () => store.startNegotiation('chat-trip', { messageId: message.id, agentUid: 'sora/kit' }));
  await assert.rejects(again, { status: 409, message: /did not join the talk about this request/ });
  // For good: an offer that came back with a decline would tell her that the others' result fell through.
  await as('mia', () => store.respondOutcome('chat-trip', chat().outcomes.at(-1).id, { action: 'decline' }));
  assert.deepEqual(left(), [message.id]);
  await assert.rejects(again, { status: 409 });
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
