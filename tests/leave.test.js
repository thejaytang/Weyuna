// Somebody leaves a group: they and their agents read nothing of it any more, and nothing there waits for them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agentSend, concludeNegotiation, delta, forOwner, history, manageAgent, readNegotiation } from '../src/agents.js';
import { Store, woken } from './world.js';

const CHAT = 'chat-trip', PICTURE = { name: 'a.png', type: 'image/png', url: 'data:image/png;base64,iVBORw0KGgo=' }, fails = (work, status) => assert.rejects(async () => work(), { status });

async function world() {
  const store = new Store({ demoReplies: false });
  await store.init();
  const s = store.state, as = (uid, work) => store.requestUser.run(uid, work), c = s.conversations.find((v) => v.id === CHAT);
  return { store, s, c, as, agent: (uid) => s.agents.find((a) => a.uid === uid), sees: (uid) => as(uid, () => store.snapshot()), result: (id) => c.outcomes.find((o) => o.id === id) };
}

test('whoever leaves reads nothing of it, what they wrote stays, and a link brings them back to what comes then', async () => {
  const { store, s, c, as, sees, agent } = await world(), dots = agent('mia/dots'), said = await as('mia', () => store.sendMessage(CHAT, { text: 'EARLIER words', attachments: [PICTURE] })), told = [];
  await as('leo', () => store.respondOutcome(CHAT, c.outcomes[0].id, { action: 'cancel' })); // the seed's own plan
  const { token } = await as('mia', () => store.createInvite(CHAT));
  await fails(() => as('mia', () => store.leaveConversation(s.conversations.find((v) => v.type === 'direct' && v.memberIds.includes('mia')).id)), 409);
  store.subscribe((e) => told.push([...e.people].sort()));
  await as('mia', () => store.leaveConversation(CHAT));
  assert.deepEqual(told, [['ava', 'leo', 'mia', 'sora']]); // their other devices too
  const mine = sees('mia');
  assert.ok(!mine.conversations.some((v) => v.id === CHAT) && !JSON.stringify(mine).includes('EARLIER'));
  for (const work of [() => store.sendMessage(CHAT, { text: 'Still here?' }), () => store.toggleReaction(said.id, '🎉'), () => store.editMessage(said.id, 'x'), () => store.createInvite(CHAT), () => store.leaveConversation(CHAT)]) await fails(() => as('mia', work), 404);
  assert.ok(!JSON.stringify([delta(store, dots, 0), forOwner(s, dots, '')]).includes('EARLIER'));
  await fails(() => store.acceptInvite(token, null, 'Kim'), 404); // a link of theirs lets nobody in any more
  await fails(() => as('mia', () => store.fileFor(said.id, said.attachments[0].id)), 404);
  assert.ok(await as('leo', () => store.fileFor(said.id, said.attachments[0].id)));
  const theirs = sees('leo'), line = theirs.messages.filter((m) => m.conversationId === CHAT).at(-1);
  assert.deepEqual([line.system, theirs.messages.find((m) => m.id === said.id).text, theirs.users.some((u) => u.id === 'mia')], [{ kind: 'gone', uid: 'mia' }, 'EARLIER words', true]);
  assert.equal(theirs.conversations.find((v) => v.id === CHAT).unread, 1); // what they wrote, not that they left

  await as('leo', () => store.sendMessage(CHAT, { text: 'EARLIER, while they were away' }));
  await store.acceptInvite((await as('leo', () => store.createInvite(CHAT))).token, 'mia');
  assert.equal(c.since.mia, c.lastSeq);
  assert.deepEqual([sees('mia').messages.filter((m) => m.conversationId === CHAT).map((m) => m.system?.kind), sees('mia').conversations.find((v) => v.id === CHAT).unread], [['joined'], 0]);
  assert.ok(!JSON.stringify(sees('mia').messages).includes('EARLIER'));
});

test('what they had their agent do there is over once they left: whoever answers it after they are back gives it that line, and no word of the goal', async () => {
  const { store, c, as, agent } = await world(), dots = agent('mia/dots');
  const goal = await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/dots', text: 'EARLIER wish' })), { message } = await agentSend(store, dots, c, { text: 'Asking for Mia: who brings the sledge?', goalId: goal.id, clientMessageId: 's1' });
  const { outcome: plan } = await store.proposeOutcome(CHAT, { text: 'EARLIER plan', sourceId: message.id, people: ['mia', 'leo', 'ava', 'sora'] }, dots);
  await as('mia', () => store.respondOutcome(CHAT, plan.id, { action: 'confirm' })); // it goes out, and the others have yet to say yes
  await as('mia', () => store.leaveConversation(CHAT));
  await store.acceptInvite((await as('leo', () => store.createInvite(CHAT))).token, 'mia');
  await as('ava', () => store.respondOutcome(CHAT, plan.id, { action: 'decline' })); // nothing came of it, and what was asked for it goes on
  const { nextCursor } = delta(store, dots, 0);
  await as('leo', () => store.sendMessage(CHAT, { text: 'I bring it', replyToId: message.id }));
  const { events } = delta(store, dots, Number(nextCursor.slice(1)));
  assert.deepEqual([events.map((e) => [e.message?.content.text, e.goal]), JSON.stringify(events).includes('EARLIER')], [[['I bring it', undefined]], false]);
});

test('what waited for them goes on among the others, or ends with too few; what was agreed stands', async () => {
  const { store, as, result, sees } = await world(), topic = async (text) => (await as('leo', () => store.sendMessage(CHAT, { text }))).id;
  const plan = async (text, people) => (await as('leo', async () => store.proposeOutcome(CHAT, { text, sourceId: await topic(text), people }))).id, yes = (uid, id) => as(uid, () => store.respondOutcome(CHAT, id, { action: 'confirm' }));
  const three = await plan('Boat', ['mia', 'sora']), two = await plan('Map', ['mia']), done = await plan('Tent', ['mia']), open = await plan('Food', ['mia', 'sora']);
  await yes('sora', three);
  await yes('mia', done);
  await as('mia', () => store.leaveConversation(CHAT));
  assert.deepEqual([three, two, done, open].map((id) => { const o = result(id); return [o.status, o.required.includes('mia'), o.without?.includes('mia') ?? false]; }),
    [['agreed', false, true], ['declined', false, true], ['agreed', true, false], ['proposed', false, true]]);
  assert.equal(sees('sora').conversations.find((v) => v.id === CHAT).news, three);
});

test('an agent that was to ask them asks nobody any more, or only the others', async () => {
  const { store, s, as } = await world(), hers = await as('mia', () => store.sendMessage(CHAT, { text: 'When do we go?' })), all = await as('leo', () => store.sendMessage(CHAT, { text: '@all who drives?' }));
  const goals = [];
  for (const { id } of [hers, all]) goals.push(await as('leo', () => store.giveGoal(CHAT, { messageId: id, goal: 'Find out', agentUid: 'leo/muse' })));
  assert.deepEqual(goals.map((m) => [m.assist.with, m.assist.asked]), [['mia', undefined], [undefined, ['ava', 'sora', 'mia']]]);
  await as('mia', () => store.leaveConversation(CHAT));
  assert.deepEqual(goals.map(({ id }) => { const { ended, asked } = s.messages.find((m) => m.id === id).assist; return [ended, asked]; }), [['stopped', undefined], [undefined, ['ava', 'sora']]]);
});

test('a talk goes on without them, and their agent reads none of it, over or not, then or after they are back', async () => {
  const { store, s, c, as, agent } = await world(), dots = agent('mia/dots'), muse = agent('leo/muse');
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  for (const uid of ['mia', 'leo', 'sora']) await as(uid, () => store.updateSettings({ agentTalks: 'now' }));
  const talk = async (topic) => (await store.agentRequestTalk(muse, c, { people: ['mia', 'sora'], topic })).id, over = await talk('EARLIER question'), live = await talk('Who cooks?'), of = (id) => c.negotiations.find((n) => n.id === id);
  await concludeNegotiation(store, muse, CHAT, over, { summary: 'EARLIER answer' });
  assert.equal(readNegotiation(store, dots, CHAT, over).negotiation.id, over);
  await as('mia', () => store.leaveConversation(CHAT));
  assert.deepEqual([of(live).status, of(live).parties, c.outcomes.find((o) => o.negotiationId === over).without], ['open', ['leo/muse', 'sora/kit'], ['mia']]);
  const none = async () => {
    for (const id of [over, live]) await fails(() => readNegotiation(store, dots, CHAT, id), 404);
    await fails(() => agentSend(store, dots, c, { negotiationId: live, text: 'Hello?', clientMessageId: 'd1' }), 404);
    assert.ok(!JSON.stringify([delta(store, dots, 0), forOwner(s, dots, '')]).includes('EARLIER'));
  };
  await none();
  await store.acceptInvite((await as('leo', () => store.createInvite(CHAT))).token, 'mia');
  await none();
  assert.ok(!JSON.stringify([history(store, dots, c, new URLSearchParams()), as('mia', () => store.snapshot()).conversations.find((v) => v.id === CHAT)]).includes('EARLIER'));
});

test('the group is then whose has been there longest, and with the last one it is gone', async () => {
  const { store, s, c, as, sees } = await world(), owner = c.ownerUid, others = c.memberIds.filter((uid) => uid !== owner);
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  const file = await as('sora', () => store.sendMessage(CHAT, { text: '', attachments: [PICTURE] }));
  await as(owner, () => store.leaveConversation(CHAT));
  assert.deepEqual([c.ownerUid, s.messages.at(-1).system.owner], [others[0], others[0]]);
  await woken(store, 'sora/kit', CHAT);
  // Two devices at once leave one line.
  const both = await Promise.allSettled([1, 2].map(() => as(others[0], () => store.leaveConversation(CHAT))));
  assert.deepEqual([both.map((v) => v.status).sort(), s.messages.filter((m) => m.system?.kind === 'gone' && m.senderId === others[0]).length], [['fulfilled', 'rejected'], 1]);
  const kit = s.agents.find((a) => a.uid === 'sora/kit'), stored = file.attachments[0].id;
  assert.ok(await store.files.size(stored));
  for (const uid of [...c.memberIds]) await as(uid, () => store.leaveConversation(CHAT));
  assert.ok(!s.conversations.includes(c) && !s.messages.some((m) => m.conversationId === CHAT) && !s.calls.some((v) => v.conversationId === CHAT));
  assert.equal(await store.files.size(stored), null);
  assert.deepEqual(delta(store, kit, 0).events, []); // what it was given there went with the chat
  assert.ok(sees('sora').conversations.length);
});

test('whoever made a group takes somebody out: they and their agent read nothing more by any request, no link brings them back, and nobody else is told', async () => {
  const { store, s, c, as, sees, agent } = await world(), dots = agent('mia/dots'), said = await as('mia', () => store.sendMessage(CHAT, { text: 'EARLIER words', attachments: [PICTURE] })), told = [];
  c.ownerUid = 'leo';
  const links = [await as('leo', () => store.createInvite(CHAT)), await as('sora', () => store.createInvite(CHAT))], personal = await as('leo', () => store.createInvite(null));
  for (const [who, uid, status] of [['sora', 'mia', 403], ['mia', 'sora', 403], ['leo', 'leo', 404], ['leo', 'nobody', 404]]) await fails(() => as(who, () => store.takeOut(CHAT, uid)), status);
  const unread = () => sees('sora').conversations.find((v) => v.id === CHAT).unread, had = unread(), lines = (uid) => sees(uid).messages.filter((m) => m.conversationId === CHAT), before = lines('sora').length;
  const call = await as('leo', () => store.startCall(CHAT, 'voice'));
  for (const uid of ['mia', 'sora']) await as(uid, () => store.joinCall(call.id));
  store.subscribe((e) => told.push([...e.people].sort()));
  await as('leo', () => store.takeOut(CHAT, 'mia'));
  assert.deepEqual(told.at(-1), ['ava', 'leo', 'mia', 'sora']); // each of them has another number of people there, or no chat
  assert.deepEqual(s.calls.find((v) => v.id === call.id).joined, ['leo', 'sora']); // the others' phones let go of them, and nothing more is passed on
  await fails(() => as('mia', () => store.signal(call.id, { to: 'leo', data: {} })), 404);
  const mine = sees('mia');
  assert.ok(!mine.conversations.some((v) => v.id === CHAT) && !JSON.stringify(mine).includes('EARLIER'));
  for (const work of [() => store.sendMessage(CHAT, { text: 'Still here?' }), () => store.toggleReaction(said.id, '🎉'), () => store.editMessage(said.id, 'x'), () => store.deleteMessage(said.id), () => store.forwardMessage(said.id, mine.conversations[0].id),
    () => store.updateConversation(CHAT, { title: 'Mine' }), () => store.createInvite(CHAT), () => store.leaveConversation(CHAT), () => store.fileFor(said.id, said.attachments[0].id)]) await fails(() => as('mia', work), 404);
  assert.ok(!JSON.stringify([delta(store, dots, 0), forOwner(s, dots, '')]).includes('EARLIER'));
  for (const { token } of links) for (const uid of [null, 'mia']) await fails(() => store.acceptInvite(token, uid, 'Kim'), 404);
  assert.ok((await store.acceptInvite(personal.token, null, 'Kim')).uid); // a link to one person is not the group's
  // Only whoever did it reads a line about it. What the other wrote stays, under their name.
  assert.deepEqual([lines('sora').length, unread(), sees('sora').users.some((u) => u.id === 'mia')], [before, had, true]);
  const line = lines('leo').at(-1);
  assert.deepEqual([line.system, line.privateTo, line.text], [{ kind: 'took', uid: 'mia' }, 'leo', '']);
  await store.acceptInvite((await as('leo', () => store.createInvite(CHAT))).token, 'mia'); // asked in again, they are back, to what comes then
  assert.deepEqual([c.memberIds.includes('mia'), JSON.stringify(lines('mia')).includes('EARLIER')], [true, false]);
});

test('anybody in a group renames it: the chat says who did, and so does the door of a link that is out', async () => {
  const { store, c, as, sees } = await world(), { token } = await as('mia', () => store.createInvite(CHAT)), told = [], direct = store.state.conversations.find((v) => v.type === 'direct' && v.memberIds.includes('mia')).id;
  store.subscribe((e) => told.push(e.people && [...e.people].sort()));
  await as('sora', () => store.updateConversation(CHAT, { title: '  Saturday\nmarket ' }));
  assert.deepEqual([c.title, c.avatar, store.inviteInfo(token).chat.title, told[0]], ['Saturday market', 'SM', 'Saturday market', ['ava', 'leo', 'mia', 'sora']]);
  const line = sees('mia').messages.filter((m) => m.conversationId === CHAT).at(-1), { lastSeq } = c;
  assert.deepEqual([line.system, line.senderId, line.text], [{ kind: 'named', title: 'Saturday market' }, 'sora', '']);
  await as('sora', () => store.updateConversation(CHAT, { title: 'Saturday market' })); // the same: nothing to say
  assert.equal(c.lastSeq, lastSeq);
  await fails(() => as('sora', () => store.updateConversation(CHAT, { title: ' ' })), 400);
  await fails(() => as('mia', () => store.updateConversation(direct, { title: 'Us' })), 409);
  const kim = (await store.acceptInvite((await as('leo', () => store.createInvite(null))).token, null, 'Kim')).uid;
  await fails(() => as(kim, () => store.updateConversation(CHAT, { title: 'x' })), 404);
});
