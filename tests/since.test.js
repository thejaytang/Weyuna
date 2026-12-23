// Who comes to a group by a link reads from then on: nothing of what was before is theirs to see, by any way there is, nor their agent's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agentSend, concludeNegotiation, delta, forOwner, history, manageAgent, readNegotiation } from '../src/agents.js';
import { openQuestion, thereAt } from '../public/chat-view.js';
import { Store } from './world.js';

const CHAT = 'chat-trip', fails = (work, status) => assert.rejects(async () => work(), { status });

async function world() {
  const store = new Store({ demoReplies: false });
  await store.init();
  const s = store.state, as = (uid, work) => store.requestUser.run(uid, work), c = s.conversations.find((v) => v.id === CHAT);
  const agent = (uid) => s.agents.find((a) => a.uid === uid), join = async (name = 'Kim Berg', by = 'mia') => store.acceptInvite((await as(by, () => store.createInvite(CHAT))).token, null, name);
  const letIn = async (owner, name) => {
    await manageAgent(store, owner, { action: 'create', name });
    await as(owner, () => store.setAccess(CHAT, { openAgents: [`${owner}/${name}`] }));
    await as(c.ownerUid, () => store.answerRequest(CHAT, { uid: `${owner}/${name}`, decision: 'accept' }));
    return agent(`${owner}/${name}`);
  };
  return { store, s, c, as, agent, join, letIn };
}

test('what was written, sent, agreed and called before is in nothing that reaches them', async () => {
  const { store, s, c, as, join } = await world(), before = await as('leo', () => store.sendMessage(CHAT, { text: 'EARLIER words', attachments: [{ name: 'EARLIER.png', type: 'image/png', url: 'data:image/png;base64,iVBORw0KGgo=' }] }));
  const plan = await as('leo', () => store.proposeOutcome(CHAT, { kind: 'plan', text: 'EARLIER plan', sourceId: before.id, people: ['mia'] }));
  await as('mia', () => store.respondOutcome(CHAT, plan.id, { action: 'confirm' }));
  const call = await as('leo', () => store.startCall(CHAT, 'voice'));
  await as('leo', () => store.endCall(call.id));
  const { uid } = await join(), kim = (work) => as(uid, work), mine = () => kim(() => store.snapshot()), here = () => mine().messages.filter((m) => m.conversationId === CHAT);

  assert.deepEqual(here().map((m) => [m.system?.kind, m.seq]), [['joined', c.since[uid]]]);
  assert.deepEqual([mine().conversations[0].outcomes, mine().calls, mine().conversations[0].unread], [[], [], 0]);
  assert.ok(!JSON.stringify(mine()).includes('EARLIER'));
  assert.deepEqual(kim(() => store.search('EARLIER')), { conversations: [], users: [], messages: [] });
  const [file] = before.attachments;
  await fails(() => kim(() => store.fileFor(before.id, file.id)), 404);
  // By its ID, which a later answer to it tells.
  const answer = await as('mia', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: before.id }));
  assert.equal(here().at(-1).replyToId, before.id);
  assert.ok(!JSON.stringify(mine()).includes('EARLIER'));
  await fails(() => kim(() => store.toggleReaction(before.id, '🎉')), 404);
  await fails(() => kim(() => store.forwardMessage(before.id, CHAT)), 404);
  await fails(() => kim(() => store.sendMessage(CHAT, { text: 'What was it?', replyToId: before.id })), 404);
  await fails(() => kim(() => store.proposeOutcome(CHAT, { kind: 'plan', text: 'That', sourceId: before.id, people: ['leo'] })), 400);
  await fails(() => kim(() => store.respondOutcome(CHAT, plan.id, { action: 'decline' })), 404);
  assert.ok(['EARLIER words', 'EARLIER plan'].every((words) => JSON.stringify(as('sora', () => store.snapshot())).includes(words)));
  // Nor are they told that something of before changed, while the others are.
  const told = [];
  store.subscribe((e) => told.push([e.type, e.people.has(uid), e.people.has('sora')]));
  await as('leo', () => store.editMessage(before.id, 'EARLIER, and changed'));
  await as('mia', () => store.toggleReaction(before.id, '🎉'));
  await as('mia', () => store.respondOutcome(CHAT, plan.id, { action: 'decline' }));
  assert.deepEqual(told, [['message.updated', false, true], ['reaction.updated', false, true], ['outcome.changed', false, true]]);
  // From then on it is all theirs, a result about something of before too, and the others lose nothing.
  const later = await as('leo', () => store.proposeOutcome(CHAT, { kind: 'plan', text: 'We go at nine', sourceId: before.id, people: ['mia', uid] }));
  assert.deepEqual([mine().conversations[0].outcomes.map((o) => o.id), here().map((m) => m.id).includes(answer.id)], [[later.id], true]);
  // Whoever was there keeps it all; so does whoever had come before there was this rule.
  assert.deepEqual(Object.keys(c.since), [uid]);
  assert.equal(s.conversations.filter((v) => v.since).length, 1);
});

test('nor does an agent that comes with them, by any of its ways, and one it talks with hears of it only what it is asked about', async () => {
  const { store, s, c, as, agent, join, letIn } = await world(), [before, other] = await as('leo', async () => [await store.sendMessage(CHAT, { text: 'EARLIER words' }), await store.sendMessage(CHAT, { text: 'EARLIER, too' })]);
  const old = await as('leo', () => store.proposeOutcome(CHAT, { kind: 'plan', text: 'EARLIER plan', sourceId: other.id, people: ['mia'] }));
  const { uid } = await join(), kit = await letIn(uid, 'kit'), read = () => JSON.stringify([history(store, kit, c, new URLSearchParams()), delta(store, kit, 0), forOwner(s, kit, 'https://weyuna.example')]);
  assert.equal(history(store, kit, c, new URLSearchParams()).messages[0].seq, c.since[uid]);
  await as('leo', () => store.editMessage(before.id, 'EARLIER, and changed'));
  await as('mia', () => store.respondOutcome(CHAT, old.id, { action: 'confirm' }));
  await as('mia', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: before.id }));
  assert.ok(!read().includes('EARLIER'));
  kit.tier = 'speak';
  await fails(() => agentSend(store, kit, c, { text: 'About that', replyToId: before.id, clientMessageId: 'k1' }), 400);
  await fails(() => agentSend(store, kit, c, { text: 'As it said', cites: [before.id], clientMessageId: 'k2' }), 400);
  await fails(() => store.proposeOutcome(CHAT, { kind: 'plan', text: 'That', sourceId: before.id, people: ['leo'] }, kit), 400);
  await fails(() => store.agentRequestTalk(kit, c, { people: ['leo'], messageId: before.id }), 400);
  await fails(() => store.agentRequestTalk(agent('leo/muse'), c, { people: [uid], messageId: before.id }), 400); // which would give it to theirs
  // The agents of the others go on reading everything.
  assert.ok(JSON.stringify(history(store, agent('leo/muse'), c, new URLSearchParams())).includes('EARLIER'));
  // A talk with it, and what comes of it, is theirs as anyone's.
  for (const who of ['leo', uid]) await as(who, () => store.updateSettings({ agentTalks: 'now' }));
  const { id } = await store.agentRequestTalk(kit, c, { people: ['leo'], topic: 'Who drives?' });
  await agentSend(store, kit, c, { negotiationId: id, text: 'Kim can drive.', clientMessageId: 'k3' });
  assert.equal(readNegotiation(store, kit, CHAT, id).messages.length, 1);
  await concludeNegotiation(store, kit, CHAT, id, { summary: 'Kim drives.' });
  assert.equal(as(uid, () => store.snapshot()).conversations[0].outcomes[0].text, 'Kim drives.');
});

test('they are asked nothing by a question of before, and are none of those who have yet to read it', async () => {
  const { store, s, c, as, join } = await world(), { id } = await as('mia', () => store.sendMessage(CHAT, { text: 'Who brings the tent?' })), { uid } = await join();
  const said = s.messages.filter((m) => m.conversationId === CHAT && !m.negotiationId && !m.system), others = c.memberIds.filter((v) => v !== 'mia');
  assert.deepEqual(openQuestion(said, 'mia', others, { since: c.since }).asked, ['ava', 'leo', 'sora']);
  assert.ok(others.includes(uid));
  assert.deepEqual(thereAt(c, said.find((m) => m.id === id)), ['ava', 'leo', 'sora', 'mia']);
  assert.equal(thereAt(c, s.messages.at(-1)).includes(uid), true);
});
