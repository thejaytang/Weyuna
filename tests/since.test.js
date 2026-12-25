// Who comes to a group by a link reads from then on: nothing of what was before is theirs to see, by any way there is, nor their agent's.
// And an agent, whoever it speaks for, reads from when it was let in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agentSend, concludeNegotiation, delta, forOwner, history, manageAgent, outcomesOf, readNegotiation, sync, upgrade } from '../src/agents.js';
import { handleMcp } from '../src/mcp.js';
import { openQuestion, thereAt } from '../public/chat-view.js';
import { Store, talkOn, woken } from './world.js';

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
  const plan = await as('leo', () => store.proposeOutcome(CHAT, { text: 'EARLIER plan', sourceId: before.id, people: ['mia'] }));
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
  await fails(() => kim(() => store.proposeOutcome(CHAT, { text: 'That', sourceId: before.id, people: ['leo'] })), 400);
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
  const later = await as('leo', () => store.proposeOutcome(CHAT, { text: 'We go at nine', sourceId: before.id, people: ['mia', uid] }));
  assert.deepEqual([mine().conversations[0].outcomes.map((o) => o.id), here().map((m) => m.id).includes(answer.id)], [[later.id], true]);
  // Whoever was there keeps it all; so does whoever had come before there was this rule.
  assert.deepEqual(Object.keys(c.since), [uid]);
  assert.equal(s.conversations.filter((v) => v.since).length, 1);
});

test('nor does an agent that comes with them, by any of its ways, and one it talks with hears of it only what it is asked about', async () => {
  const { store, s, c, as, agent, join, letIn } = await world(), [before, other] = await as('leo', async () => [await store.sendMessage(CHAT, { text: 'EARLIER words' }), await store.sendMessage(CHAT, { text: 'EARLIER, too' })]);
  const old = await as('leo', () => store.proposeOutcome(CHAT, { text: 'EARLIER plan', sourceId: other.id, people: ['mia'] }));
  const { uid } = await join(), kit = await letIn(uid, 'kit'), read = () => JSON.stringify([history(store, kit, c, new URLSearchParams()), delta(store, kit, 0), forOwner(s, kit, 'https://weyuna.example')]);
  assert.deepEqual(history(store, kit, c, new URLSearchParams()).messages.map((m) => [m.seq, m.system]), [[c.agentSince[kit.uid], { kind: 'reads', uid: kit.uid }]]);
  await as('leo', () => store.editMessage(before.id, 'EARLIER, and changed'));
  await as('mia', () => store.respondOutcome(CHAT, old.id, { action: 'confirm' }));
  await as('mia', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: before.id }));
  assert.ok(!read().includes('EARLIER'));
  const { id: goalId } = await woken(store, kit.uid, CHAT);
  await fails(() => agentSend(store, kit, c, { text: 'About that', replyToId: before.id, goalId, clientMessageId: 'k1' }), 400);
  await fails(() => agentSend(store, kit, c, { text: 'As it said', cites: [before.id], clientMessageId: 'k2' }), 400);
  await fails(() => store.proposeOutcome(CHAT, { text: 'That', sourceId: before.id, people: ['leo'] }, kit), 400);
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

test('an agent that is not in the chat has of it what it was given, never what they go on writing there: not the one that asked, nor the one that took it up', async () => {
  const { store, s, c, as, agent } = await world(), muse = agent('leo/muse'), talk = () => c.negotiations.at(-1);
  for (const owner of ['leo', 'mia']) await manageAgent(store, owner, { action: 'create', name: 'spare' });
  const spare = agent('mia/spare'), reads = (a) => JSON.stringify([readNegotiation(store, a, CHAT, talk().id), delta(store, a, 0), forOwner(s, a, 'https://weyuna.example')]), words = (a) => [...new Set(reads(a).match(/FIRST|ELSE|REPLY/g))].sort();
  // One that was never let in is given no goal there, and asks nothing.
  await fails(() => woken(store, 'leo/spare', CHAT), 400);
  await fails(() => agentSend(store, agent('leo/spare'), c, { text: 'When?', clientMessageId: 'a1' }), 404);
  const { id: goalId } = await woken(store, muse.uid, CHAT), { message: question } = await agentSend(store, muse, c, { text: 'Mia, when do you come on Friday?', goalId, mentions: ['mia'], clientMessageId: 'a2' });
  // Mia has one of hers talk about it that does not read the chat, and writes there herself.
  await talkOn(store, 'mia', CHAT, { messageId: question.id, agentUid: spare.uid });
  await as('leo', () => store.updateNegotiation(CHAT, talk().id, { action: 'approve' }));
  const began = Date.now(), writes = async (text, minutes, more) => {
    const { id } = await as('mia', () => store.sendMessage(CHAT, { text, ...more }));
    s.messages.find((m) => m.id === id).createdAt = new Date(began + minutes * 60_000).toISOString();
  };
  await writes('FIRST, at four', 1);
  for (const text of ['ELSE one', 'ELSE two', 'ELSE three']) await writes(text, 21);
  await writes('REPLY, rather at five', 24 * 60, { replyToId: question.id });
  await concludeNegotiation(store, spare, CHAT, talk().id, { summary: 'Mia comes at five.' });
  assert.deepEqual([words(spare), reads(spare).includes(question.content.text)], [[], true]);
  await as('mia', () => store.respondOutcome(CHAT, talk().outcomeId, { action: 'decline', text: 'WISH: at six' }));
  assert.deepEqual([words(spare), reads(spare).includes('WISH')], [[], true]);
  // muse reads the chat. If it did not, it would have the answers to what it asked: the first, and what replies to it.
  assert.deepEqual(words(muse), ['ELSE', 'FIRST', 'REPLY']);
  c.openAgents = c.openAgents.filter((uid) => uid !== muse.uid);
  assert.deepEqual(words(muse), ['FIRST', 'REPLY']);
});

test('what a group\'s maker wrote before anybody had come is for all who come, one after the other; nothing that was written once somebody had', async () => {
  const { store, s, as } = await world(), { id } = await as('mia', () => store.createConversation({ type: 'group', title: 'Saturday' })), c = s.conversations.find((v) => v.id === id);
  const say = (uid, text) => as(uid, () => store.sendMessage(id, { text })), join = async (name, by = 'mia') => (await store.acceptInvite((await as(by, () => store.createInvite(id))).token, null, name)).uid;
  const reads = (uid) => as(uid, () => store.snapshot()).messages.filter((m) => m.conversationId === id && !m.system).map((m) => m.text);
  const welcome = await say('mia', 'Welcome, all about Saturday goes here'), asks = await say('mia', 'Who can come?');
  const kim = await join('Kim Berg');
  await say('mia', 'Hello Kim');
  await say(kim, 'I can');
  const lee = await join('Lee Falk', kim);
  await say(lee, 'Me too');
  const pat = await join('Pat Holm');
  assert.deepEqual([kim, lee, pat].map(reads), [['Hello Kim', 'I can', 'Me too'], ['Me too'], []].map((v) => [welcome.text, asks.text, ...v]));
  assert.deepEqual([thereAt(c, asks), openQuestion(s.messages.filter((m) => m.conversationId === id && !m.system), 'mia', [kim, lee, pat], { since: c.since, alone: c.alone }).missing], [['mia', kim, lee, pat], [pat]]);
  // An agent of theirs still reads from when it was let in, and may be given it.
  await manageAgent(store, pat, { action: 'create', name: 'pip' });
  await as(pat, () => store.setAccess(id, { openAgents: [`${pat}/pip`] }));
  await as('mia', () => store.answerRequest(id, { uid: `${pat}/pip`, decision: 'accept' }));
  const pip = s.agents.find((a) => a.uid === `${pat}/pip`), given = () => history(store, pip, c, new URLSearchParams()).messages.filter((m) => !m.system && !m.private).map((m) => m.content.text);
  assert.deepEqual(given(), []);
  await as(pat, () => store.giveGoal(id, { agentUid: pip.uid, messageId: asks.id, text: 'What is this about?' }));
  assert.deepEqual(given(), [asks.text]);

  // Whoever is alone again is not alone in this sense: somebody was here, and what is written now is for nobody who comes later.
  const { id: other } = await as('mia', () => store.createConversation({ type: 'group', title: 'Two of us', memberIds: ['leo'] }));
  await as('leo', () => store.leaveConversation(other));
  await as('mia', () => store.sendMessage(other, { text: 'Only me now' }));
  const { uid: sam } = await store.acceptInvite((await as('mia', () => store.createInvite(other))).token, null, 'Sam Lund');
  assert.ok(!JSON.stringify(as(sam, () => store.snapshot())).includes('Only me now'));
  // The same when they were taken out and had never written a word, so that nothing in the chat is theirs.
  const { id: third } = await as('mia', () => store.createConversation({ type: 'group', title: 'Two again', memberIds: ['leo'] }));
  await as('mia', () => store.sendMessage(third, { text: 'For Leo' }));
  await as('mia', () => store.takeOut(third, 'leo'));
  await as('mia', () => store.sendMessage(third, { text: 'Leo is out' }));
  for (const uid of [null, 'leo']) {
    const { uid: next } = await store.acceptInvite((await as('mia', () => store.createInvite(third))).token, uid, 'Tom Wiik');
    assert.ok(!/For Leo|Leo is out/.test(JSON.stringify(as(next, () => store.snapshot()))), next);
    await as('mia', () => store.takeOut(third, next));
  }
  // Nor is a group of two one where nobody had come, though only one of them has written.
  const { id: pair } = await as('mia', () => store.createConversation({ type: 'group', title: 'Leo and me', memberIds: ['leo'] }));
  await as('mia', () => store.sendMessage(pair, { text: 'Between us' }));
  const { uid: jo } = await store.acceptInvite((await as('mia', () => store.createInvite(pair))).token, null, 'Jo Dahl');
  assert.ok(!JSON.stringify(as(jo, () => store.snapshot())).includes('Between us'));
});

test('they are asked nothing by a question of before, and are none of those who have yet to read it', async () => {
  const { store, s, c, as, join } = await world(), { id } = await as('mia', () => store.sendMessage(CHAT, { text: 'Who brings the tent?' })), { uid } = await join();
  const said = s.messages.filter((m) => m.conversationId === CHAT && !m.negotiationId && !m.system), others = c.memberIds.filter((v) => v !== 'mia');
  assert.deepEqual(openQuestion(said, 'mia', others, { since: c.since }).asked, ['ava', 'leo', 'sora']);
  assert.ok(others.includes(uid));
  assert.deepEqual(thereAt(c, said.find((m) => m.id === id)), ['ava', 'leo', 'sora', 'mia']);
  assert.equal(thereAt(c, s.messages.at(-1)).includes(uid), true);
});

test('an agent reads from when it was let in: of twenty messages before it has the one its owner gives it a goal about, and none of the others by any tool', async () => {
  const { store, s, c, as, agent, letIn } = await world(), old = [];
  // The seventh, Leo's, quotes the third. A plan that waits for Mia and a talk her other agent is in are about two others.
  for (let i = 1; i <= 20; i++) old.push(await as(['mia', 'sora', 'ava', 'leo'][i % 4], () => store.sendMessage(CHAT, { text: `OLD ${i}.`, ...(i === 7 && { replyToId: old[2].id }) })));
  await as('sora', () => store.proposeOutcome(CHAT, { text: 'OLD plan', sourceId: old[4].id, people: ['mia'] }));
  await store.agentRequestTalk(agent('leo/muse'), c, { people: ['mia'], messageId: old[5].id });
  const pal = await letIn('mia', 'pal'), texts = (v) => [...new Set(JSON.stringify(v).match(/OLD[^"\\]*/g))];
  const { id: goalId } = await woken(store, 'mia/pal', CHAT);
  const tool = async (name, args) => (name === 'request_talk' ? store.agentRequestTalk(pal, c, args).then(() => ({ isError: false }), (error) => ({ isError: true, content: error.message })) : (await handleMcp(store, pal, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { ...args } } }, 'https://weyuna.example')).result);
  const readsAll = async () => {
    const all = [await tool('check_inbox'), await tool('list_chats'), await tool('list_participants', { chatId: CHAT }), await tool('read_outcomes', { chatId: CHAT }), delta(store, pal, 0)];
    for (const before of [c.lastSeq + 1, ...old.map((m) => m.seq)]) all.push(await tool('read_messages', { chatId: CHAT, before }));
    assert.ok(all.every((r) => !r.isError));
    return all;
  };
  // One of them is changed, one gets a face, one is answered.
  await as('mia', () => store.editMessage(old[3].id, 'OLD 4, and changed'));
  await as('mia', () => store.toggleReaction(old[8].id, '🎉'));
  await as('leo', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: old[9].id }));
  assert.deepEqual(texts(await readsAll()), []);
  // Where it looks further back it is told from when it reads, or it would say that nothing was said and nothing agreed.
  for (const [name, args] of [['read_messages', { before: old[0].seq }], ['read_outcomes']]) assert.match((await tool(name, { chatId: CHAT, ...args })).structuredContent.notice, /^You read this chat from \w{3}, .* GMT on/);
  assert.equal(history(store, agent('leo/muse'), c, new URLSearchParams()).notice, undefined);

  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: old[6].id, text: 'Ask him' }));
  assert.deepEqual(texts(await readsAll()), ['OLD 7.']);
  assert.deepEqual(c.agentReads['mia/pal'], [[old[6].seq, old[6].seq], [c.agentSince['mia/pal'], c.lastSeq]]);
  // Nor by naming another; the one it was given it answers, and settles.
  const names = (id) => [['send_message', { text: 'About that', replyToId: id, goalId }], ['send_message', { text: 'As it said', cites: [id], goalId }], ['request_talk', { people: ['leo'], messageId: id }], ['propose_outcome', { text: 'That', sourceId: id, people: ['leo'], goalId }]];
  for (const m of old) if (m !== old[6]) for (const [name, args] of names(m.id)) {
    const r = await tool(name, { chatId: CHAT, ...args });
    assert.deepEqual([r.isError, texts(r)], [true, []], `${name} on ${m.text}`);
  }
  assert.equal((await tool('send_message', { chatId: CHAT, text: 'When?', replyToId: old[6].id, mentions: ['leo'] })).isError, false);
  assert.equal((await tool('propose_outcome', { chatId: CHAT, text: 'On Friday', sourceId: old[6].id })).isError, false);
  assert.deepEqual(texts(await readsAll()), ['OLD 7.']);
});

test('with a question of its owner to the group it is given all lines of it and the answers, and nothing else those they asked said, or anybody', async () => {
  const { store, s, c, as, letIn } = await world();
  const say = async (uid, minutes, text, more) => {
    const m = s.messages.find((v) => v.id === uid) ?? await as(uid, () => store.sendMessage(CHAT, { text, ...more }));
    s.messages.find((v) => v.id === m.id).createdAt = new Date(Date.now() - minutes * 60_000).toISOString();
    return m.id;
  };
  await say('mia', 90, 'Hello all');
  const first = await say('mia', 62, 'Can you come on Saturday?'), last = await say('mia', 60, '@leo @sora and who brings the tent?', { mentions: ['leo', 'sora'] });
  await say('leo', 58, 'haha');
  const aside = await say('ava', 57, 'I was not asked'), answer = await say('leo', 50, 'I have a tent'), added = await say('leo', 45, 'and a lamp');
  await say('leo', 30, 'My knee hurts again');
  const reply = await say('leo', 20, 'No, it is torn', { replyToId: last }), sora = await say('sora', 10, 'Not me');
  const pal = await letIn('mia', 'pal'), reads = () => history(store, pal, c, new URLSearchParams()).messages.filter((m) => !m.system && !m.private).map((m) => m.id);
  assert.deepEqual(reads(), []);
  const goal = await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: last }));
  assert.deepEqual(goal.assist.asked, ['leo', 'sora']);
  assert.deepEqual(reads(), [first, last, answer, added, reply, sora]);
  // The goal brings the same with it, and what they say from now on.
  const now = await say('leo', 0, 'My knee is better'), brought = () => delta(store, pal, 0).events.find((e) => e.message?.id === goal.id).message.answered.map((m) => m.id);
  assert.deepEqual(brought(), [answer, added, reply, sora, now]);
  const note = (cites) => agentSend(store, pal, c, { text: 'Leo has none', private: true, cites, clientMessageId: cites[0] });
  assert.deepEqual((await note([reply])).message.cites, [reply]);
  await fails(() => note([aside]), 400);
  // Taken back, it is given no more.
  await as('mia', () => store.deleteMessage(goal.id));
  assert.deepEqual(reads(), [now]);
});

test('let in again an agent begins anew, but for the talks it was in; one that was in before there was this rule counts from its line, or from the beginning without one', async () => {
  const { store, s, c, as, agent, letIn } = await world(), say = (uid, text, more) => as(uid, () => store.sendMessage(CHAT, { text, ...more }));
  const pal = await letIn('mia', 'pal'), reads = (a) => history(store, a, c, new URLSearchParams()).messages.filter((m) => !m.system).map((m) => m.content.text), open = (openAgents) => as('mia', () => store.setAccess(CHAT, { openAgents }));
  const one = await say('leo', 'ONE, @mia/pal', { mentions: ['mia/pal'] });
  assert.deepEqual(reads(pal), ['ONE, @mia/pal']);
  // What lies between the two, and what it put up, stays with it.
  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', text: 'Whatever comes, tell me' }));
  const { outcome } = await store.proposeOutcome(CHAT, { text: 'At nine', sourceId: one.id, people: ['leo'] }, pal);
  await as('mia', () => store.respondOutcome(CHAT, outcome.id, { action: 'confirm' }));
  await open([]);
  await say('leo', 'TWO');
  await open(['mia/pal']);
  await as(c.ownerUid, () => store.answerRequest(CHAT, { uid: 'mia/pal', decision: 'accept' }));
  await say('leo', 'THREE');
  assert.deepEqual([reads(pal).slice(0, 1), outcomesOf(store, pal, c).outcomes.map((o) => o.id)], [['Whatever comes, tell me'], [outcome.id]]);
  assert.deepEqual([reads(pal), delta(store, pal, 0).events.flatMap((e) => e.message?.content.text ?? [])].map((v) => v.filter((text) => /ONE|TWO|THREE/.test(text))), [['THREE'], ['THREE']]);
  // Nor does a program that starts it wake it for what named it before.
  const { token } = await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/pal' });
  assert.deepEqual((await sync(store, `Bearer ${token}`, new URLSearchParams({ duty: 'x' }), new AbortController().signal)).waiting, []);
  // dots was in a talk here without the chat, and keeps it once it is let in.
  const dots = agent('mia/dots'), talk = () => readNegotiation(store, dots, CHAT, 'n-trip'), before = talk();
  assert.ok(before.messages.length);
  await open(['mia/pal', 'mia/dots']);
  await as(c.ownerUid, () => store.answerRequest(CHAT, { uid: 'mia/dots', decision: 'accept' }));
  assert.deepEqual([talk(), outcomesOf(store, dots, c).outcomes.map((o) => o.id)], [before, ['o-trip']]);

  // All that the chat has but the turns of a talk that another agent of Mia's is in: those are that one's.
  const now = structuredClone(c.agentSince), muse = reads(agent('leo/muse')), turns = talk().messages.map((m) => m.content.text), all = muse.filter((text) => !turns.includes(text));
  assert.deepEqual(Object.keys(now), ['mia/pal', 'mia/dots']);
  delete c.agentSince;
  assert.deepEqual(reads(pal).filter((text) => muse.includes(text)), all);
  upgrade(s);
  assert.deepEqual([c.agentSince, reads(pal).at(-1), reads(pal).length, reads(agent('leo/muse'))], [now, 'THREE', 2, muse]);
});
