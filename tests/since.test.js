// Who comes to a group by a link reads from then on: nothing of what was before is theirs to see, by any way there is, nor their agent's.
// And an agent, whoever it speaks for, has what it was given, and no more than its person reads there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agentSend, chatsOf, concludeNegotiation, delta, forOwner, give, history, manageAgent, outcomesOf, questionOf, readNegotiation, sync } from '../src/agents.js';
import { handleMcp } from '../src/mcp.js';
import { openQuestion, thereAt } from '../public/chat-view.js';
import { Store, hand, talkOn, woken } from './world.js';

const CHAT = 'chat-trip', fails = (work, status) => assert.rejects(async () => work(), { status });

async function world() {
  const store = new Store({ demoReplies: false });
  await store.init();
  const s = store.state, as = (uid, work) => store.requestUser.run(uid, work), c = s.conversations.find((v) => v.id === CHAT);
  const agent = (uid) => s.agents.find((a) => a.uid === uid), join = async (name = 'Kim Berg', by = 'mia') => store.acceptInvite((await as(by, () => store.createInvite(CHAT))).token, null, name);
  const comes = async (owner, name) => { await manageAgent(store, owner, { action: 'create', name }); return agent(`${owner}/${name}`); };
  return { store, s, c, as, agent, join, comes };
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

test('nor in anything that reaches an agent that comes with them, by any of its ways, not even handed to it; and one it talks with hears of it only what it is asked about', async () => {
  const { store, s, c, as, agent, join, comes } = await world(), [before, other] = await as('leo', async () => [await store.sendMessage(CHAT, { text: 'EARLIER words' }), await store.sendMessage(CHAT, { text: 'EARLIER, too' })]);
  const old = await as('leo', () => store.proposeOutcome(CHAT, { text: 'EARLIER plan', sourceId: other.id, people: ['mia'] }));
  const { uid } = await join(), kit = await comes(uid, 'kit'), read = () => JSON.stringify([history(store, kit, c, new URLSearchParams()), delta(store, kit, 0), forOwner(s, kit, 'https://weyuna.example')]);
  // Nobody can hand it what they do not read themselves; were it done all the same, it would have nothing of it.
  await fails(() => as(uid, () => store.giveGoal(CHAT, { agentUid: kit.uid, messageId: before.id })), 400);
  give(s, kit.uid, before, 'hand');
  give(s, kit.uid, old, 'hand');
  assert.deepEqual([history(store, kit, c, new URLSearchParams()).messages, outcomesOf(store, kit, c).outcomes], [[], []]);
  await as('leo', () => store.editMessage(before.id, 'EARLIER, and changed'));
  await as('mia', () => store.respondOutcome(CHAT, old.id, { action: 'confirm' }));
  await as('mia', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: before.id }));
  assert.ok(!read().includes('EARLIER'));
  const { id: goalId } = await woken(store, kit.uid, CHAT);
  await fails(() => agentSend(store, kit, c, { text: 'About that', replyToId: before.id, goalId, clientMessageId: 'k1' }), 400);
  await fails(() => agentSend(store, kit, c, { text: 'As it said', cites: [before.id], clientMessageId: 'k2' }), 400);
  await fails(() => store.proposeOutcome(CHAT, { text: 'That', sourceId: before.id, people: ['leo'] }, kit), 400);
  await fails(() => store.agentRequestTalk(kit, c, { people: ['leo'], messageId: before.id }), 400);
  hand(store, 'leo/muse', before.id);
  assert.ok(JSON.stringify(history(store, agent('leo/muse'), c, new URLSearchParams())).includes('EARLIER'));
  await fails(() => store.agentRequestTalk(agent('leo/muse'), c, { people: [uid], messageId: before.id }), 400); // which would give it to theirs
  // A talk with it, and what comes of it, is theirs as anyone's.
  for (const who of ['leo', uid]) await as(who, () => store.updateSettings({ agentTalks: 'now' }));
  const { id } = await store.agentRequestTalk(kit, c, { people: ['leo'], topic: 'Who drives?' });
  await agentSend(store, kit, c, { negotiationId: id, text: 'Kim can drive.', clientMessageId: 'k3' });
  assert.equal(readNegotiation(store, kit, CHAT, id).messages.length, 1);
  await concludeNegotiation(store, kit, CHAT, id, { summary: 'Kim drives.' });
  assert.equal(as(uid, () => store.snapshot()).conversations[0].outcomes[0].text, 'Kim drives.');
});

test('two agents that talk about something in a chat have of it what they were given, never what is written there meanwhile: not the one that asked, nor the one that took it up', async () => {
  const { store, s, c, as, agent } = await world(), muse = agent('leo/muse'), talk = () => c.negotiations.at(-1);
  for (const owner of ['leo', 'mia']) await manageAgent(store, owner, { action: 'create', name: 'spare' });
  const spare = agent('mia/spare'), reads = (a) => JSON.stringify([readNegotiation(store, a, CHAT, talk().id), delta(store, a, 0), forOwner(s, a, 'https://weyuna.example')]), words = (a) => [...new Set(reads(a).match(/FIRST|ELSE|REPLY/g))].sort();
  // One that was given no goal asks nothing.
  await fails(() => agentSend(store, agent('leo/spare'), c, { text: 'When?', clientMessageId: 'a1' }), 404);
  const { id: goalId } = await woken(store, muse.uid, CHAT), { message: question } = await agentSend(store, muse, c, { text: 'Mia, when do you come on Friday?', goalId, mentions: ['mia'], clientMessageId: 'a2' });
  // Mia has one of hers talk about it, and writes in the chat herself.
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
  // Of what it asked muse has only what replies to it.
  assert.deepEqual(words(muse), ['REPLY']);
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
  // An agent of theirs has of it what they give it.
  await manageAgent(store, pat, { action: 'create', name: 'pip' });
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

test('of twenty messages an agent has the one its owner gives it a goal about, and none of the others by any tool', async () => {
  const { store, s, c, as, agent, comes } = await world(), old = [];
  // The seventh, Leo's, quotes the third. A plan that waits for Mia and a talk her other agent is in are about two others.
  for (let i = 1; i <= 20; i++) old.push(await as(['mia', 'sora', 'ava', 'leo'][i % 4], () => store.sendMessage(CHAT, { text: `OLD ${i}.`, ...(i === 7 && { replyToId: old[2].id }) })));
  await as('sora', () => store.proposeOutcome(CHAT, { text: 'OLD plan', sourceId: old[4].id, people: ['mia'] }));
  hand(store, 'leo/muse', old[5].id);
  await store.agentRequestTalk(agent('leo/muse'), c, { people: ['mia'], messageId: old[5].id });
  const pal = await comes('mia', 'pal'), texts = (v) => [...new Set(JSON.stringify(v).match(/OLD[^"\\]*/g))];
  const { id: goalId } = await woken(store, 'mia/pal', CHAT);
  const tool = async (name, args) => (name === 'request_talk' ? store.agentRequestTalk(pal, c, args).then(() => ({ isError: false }), (error) => ({ isError: true, content: error.message })) : (await handleMcp(store, pal, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { ...args } } }, 'https://weyuna.example')).result);
  const readsAll = async () => {
    const all = [await tool('check_inbox'), await tool('list_chats'), await tool('list_participants', { chatId: CHAT }), await tool('read_outcomes', { chatId: CHAT }), delta(store, pal, 0)];
    all.push(await tool('read_messages', { chatId: CHAT }), await tool('read_messages', { chatId: CHAT, limit: 1 }));
    assert.ok(all.every((r) => !r.isError));
    // To name one of them tells no more than that it has no such message.
    const [one, none] = [await tool('read_messages', { chatId: CHAT, before: old[0].id }), await tool('read_messages', { chatId: CHAT, before: 'nothing' })];
    assert.deepEqual([one.isError, one.content], [true, none.content]);
    return all;
  };
  // One of them is changed, one gets a face, one is answered.
  await as('mia', () => store.editMessage(old[3].id, 'OLD 4, and changed'));
  await as('mia', () => store.toggleReaction(old[8].id, '🎉'));
  await as('leo', () => store.sendMessage(CHAT, { text: 'Fine by me', replyToId: old[9].id }));
  assert.deepEqual(texts(await readsAll()), []);
  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: old[6].id, text: 'Ask him' }));
  assert.deepEqual(texts(await readsAll()), ['OLD 7.']);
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

test('with a question of its owner to the group it is given the lines that ask and the answers, and nothing else those they asked said, or anybody', async () => {
  const { store, s, c, as, comes } = await world();
  const say = async (uid, minutes, text, more) => {
    const m = await as(uid, () => store.sendMessage(CHAT, { text, ...more }));
    s.messages.find((v) => v.id === m.id).createdAt = new Date(Date.now() - minutes * 60_000).toISOString();
    return m.id;
  };
  await say('mia', 90, 'Hello all');
  const first = await say('mia', 62, 'Can you come on Saturday?');
  await say('mia', 61, 'I got the big car'); // it asks nothing, and stays with her
  const last = await say('mia', 60, '@leo @sora and who brings the tent?', { mentions: ['leo', 'sora'] });
  // With the tap goes what each of them has written since, the first three lines: not a laugh, what is said to somebody else, nor whom she did not ask. And whatever answers it besides.
  await say('leo', 58, 'haha');
  const tent = await say('leo', 57, 'I have a tent');
  for (const [uid, minutes, text] of [['ava', 57, 'Saturday is fine'], ['sora', 56, 'Leo, are you all right?']]) await say(uid, minutes, text);
  const answer = await say('leo', 50, 'Saturday works'), added = await say('leo', 49, 'but only after six');
  await say('leo', 30, 'My knee hurts again');
  const reply = await say('leo', 20, 'The big tent', { replyToId: last });
  await say('leo', 19, '@sora is it yours?', { replyToId: last, mentions: ['sora'] });
  const sora = await say('sora', 10, 'Not on Saturday, sorry');
  const pal = await comes('mia', 'pal'), reads = () => history(store, pal, c, new URLSearchParams()).messages.filter((m) => !m.private).map((m) => m.id);
  assert.deepEqual([reads(), chatsOf(s, pal)], [[], []]);
  const goal = await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: last, along: [tent, answer, added, reply, sora] }));
  assert.deepEqual([goal.assist.asked, goal.assist.lines], [['leo', 'sora'], [first, last]]);
  assert.deepEqual(reads(), [first, last, tent, answer, added, reply, sora]);
  // The goal brings the same with it, and of what they answer from now on what its owner gives it.
  await say('leo', 0, 'My knee is better');
  const now = await say('sora', 0, 'I bring the small tent', { replyToId: first }), brought = () => delta(store, pal, 0).events.find((e) => e.message?.id === goal.id).message.answered.map((m) => m.id);
  assert.deepEqual(brought(), [tent, answer, added, reply, sora]); // that waits for her tap
  await as('mia', () => store.show(goal.id, [now]));
  assert.deepEqual(brought(), [tent, answer, added, reply, sora, now]);
  const note = (cites) => agentSend(store, pal, c, { text: 'Leo has none', private: true, cites, clientMessageId: cites[0] });
  assert.deepEqual((await note([reply])).message.cites, [reply]);
  await fails(() => note([s.messages.find((m) => m.text === 'My knee hurts again').id]), 400);
  // What it was given stays with it once the goal is over, and nothing comes to it any more.
  await as('mia', () => store.deleteMessage(goal.id));
  await say('leo', 0, 'And a lamp', { replyToId: last });
  assert.deepEqual(reads(), [first, last, tent, answer, added, reply, sora, now]);
});

test('what somebody adds within two minutes of their answer is part of it, until they are spoken to: whoever asked writes again, or anybody asks them something; and what begins with another\'s name is said to that one', async () => {
  const { store, s, c, as } = await world(), all = structuredClone(s.messages);
  for (const [uid, name] of [['mia', '米粒'], ['leo', '阿乐'], ['sora', '苏苏']]) await as(uid, () => store.updateProfile({ name }));
  const adds = async (...lines) => {
    s.messages = structuredClone(all);
    const { id } = await as('mia', () => store.sendMessage(CHAT, { text: '周六几点到？' }));
    await as('sora', () => store.sendMessage(CHAT, { text: '六点' }));
    for (const [uid, text, more] of lines) await as(uid, () => (more?.from ? store.forwardMessage(more.from, CHAT) : store.sendMessage(CHAT, { text, ...more })));
    return questionOf(s, c, id, 'mia').answers.sora.lines.slice(1).map((m) => m.text);
  };
  assert.deepEqual(await adds(['sora', '不过要晚点走']), ['不过要晚点走']);
  assert.deepEqual(await adds(['leo', '小雅你开车吗？'], ['leo', '好冷'], ['sora', '不过要晚点走']), ['不过要晚点走'], 'said to others, or to nobody');
  const { id: from } = await as('sora', () => store.sendMessage('chat-sora', { text: '行，没问题' }));
  all.push(s.messages.find((m) => m.id === from));
  assert.deepEqual(await adds(['sora', '', { from }]), [], 'said to somebody else, elsewhere');
  for (const spoken of [['mia', '太好了'], ['leo', '苏苏你开车吗？'], ['leo', '@sora 你开车吗？', { mentions: ['sora'] }]]) assert.deepEqual(await adds(spoken, ['sora', '好嘞']), [], spoken[1]);
  assert.deepEqual(await adds(['sora', '阿乐 开车慢点'], ['sora', '阿乐，我六点半到'], ['sora', '米粒 带上伞']), ['阿乐，我六点半到', '米粒 带上伞']);
  // Said to Leo it stays said to him, also once he has left.
  const { id: when } = await as('mia', () => store.sendMessage(CHAT, { text: '周日几点到？' })), answers = () => questionOf(s, c, when, 'mia').answers.sora.lines.map((m) => m.text);
  for (const text of ['六点', '阿乐，你还好吗？']) await as('sora', () => store.sendMessage(CHAT, { text }));
  assert.deepEqual(answers(), ['六点']);
  c.memberIds = c.memberIds.filter((uid) => uid !== 'leo');
  await as('ava', () => store.sendMessage(CHAT, { text: 'It is snowing here' }));
  assert.deepEqual(answers(), ['六点']);
  c.memberIds.push('leo');
  // In Chinese a space parts a yes from what they ask back; what only asks back is nothing.
  const { id } = await as('mia', () => store.sendMessage(CHAT, { text: '周五晚上火锅吗' }));
  await as('leo', () => store.sendMessage(CHAT, { text: '行 几点' }));
  await as('sora', () => store.sendMessage(CHAT, { text: '几点' }));
  assert.deepEqual(questionOf(s, c, id, 'mia').missing.filter((uid) => uid !== 'ava'), ['sora']);
});

test('my question is what stood there as I handed it over: a line that goes from between makes it no longer; the words as they stand now decide what answers it', async () => {
  const { store, s, c, as, comes } = await world(), say = (uid, text, more) => as(uid, () => store.sendMessage(CHAT, { text, ...more })), pal = await comes('mia', 'pal'), goalOf = () => s.messages.findLast((m) => m.assist?.agentUid === 'mia/pal').assist;
  const reads = () => history(store, pal, c, new URLSearchParams()).messages.filter((m) => !m.private).map((m) => m.content.text);
  await say('mia', 'Can you come on Friday?');
  const between = await say('leo', 'What a day');
  const asks = await say('mia', 'Who brings the lamps?');
  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: asks.id }));
  // With his line gone the two of mine stand together, and are still two.
  await as('leo', () => store.deleteMessage(between.id));
  const fine = await say('sora', 'Friday is fine'), show = (...ids) => as('mia', () => store.show(s.messages.findLast((m) => m.assist?.agentUid === 'mia/pal').id, ids));
  assert.deepEqual([goalOf().lines, reads()], [[asks.id], ['Who brings the lamps?']]);
  // What I ask otherwise now is what they answer.
  await as('mia', () => store.editMessage(asks.id, 'Which day suits you?'));
  await show(fine.id);
  assert.deepEqual(reads(), ['Which day suits you?', 'Friday is fine']);
  // What becomes a confidence is held back from then on, and does not come with harmless words either.
  const late = await say('leo', 'Sunday');
  await show(late.id);
  assert.deepEqual(reads(), ['Which day suits you?', 'Friday is fine', 'Sunday']);
  for (const text of ['I lost my job, not on Sunday', 'Sunday then']) {
    await as('leo', () => store.editMessage(late.id, text));
    assert.deepEqual(reads(), ['Which day suits you?', 'Friday is fine'], text);
  }
});

test('what an agent was given ends as it is disconnected: whatever comes in under its name begins with nothing; a new key for one that is connected leaves it what it had', async () => {
  const { store, s, c, as, agent, comes } = await world(), say = (uid, text, more) => as(uid, () => store.sendMessage(CHAT, { text, ...more })), pal = await comes('mia', 'pal'), later = () => new Promise((done) => setTimeout(done, 3));
  const reads = () => history(store, pal, c, new URLSearchParams()).messages.map((m) => m.content?.text), all = () => JSON.stringify([reads(), outcomesOf(store, pal, c), delta(store, pal, 0), chatsOf(s, pal), forOwner(s, pal, '')]);
  const one = await say('leo', 'ONE');
  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: one.id, text: 'Settle it' }));
  await store.proposeOutcome(CHAT, { text: 'CARD at nine', sourceId: one.id, people: ['leo'] }, pal);
  await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', text: 'OPEN still' }));
  await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/pal' });
  assert.deepEqual(['ONE', 'CARD', 'OPEN'].map((v) => all().includes(v)), [true, true, true]);
  for (let i = 0; i < 2; i += 1) {
    await later();
    await manageAgent(store, 'mia', { action: 'disconnect', uid: 'mia/pal' });
    const { token } = await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/pal' });
    assert.deepEqual([reads(), outcomesOf(store, pal, c).outcomes, delta(store, pal, 0).events, chatsOf(s, pal), forOwner(s, pal, '')], [[], [], [], [], []]);
    assert.deepEqual((await sync(store, `Bearer ${token}`, new URLSearchParams({ duty: 'x' }), new AbortController().signal)).waiting, []);
    assert.equal(s.messages.findLast((m) => m.text === 'OPEN still').assist.ended, 'stopped');
    // What I hand to that one it has, also a line of before.
    await later();
    await as('mia', () => store.giveGoal(CHAT, { agentUid: 'mia/pal', messageId: one.id, text: 'And you?' }));
    assert.deepEqual(reads(), ['ONE', 'And you?']);
  }
  // A key that nobody has used for thirty days is none, and what comes with the next begins with nothing as well.
  await later();
  Object.assign(agent('mia/pal'), { tokenMadeAt: '2026-01-01T00:00:00Z', tokenUsedAt: '2026-01-01T00:00:00Z' });
  await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/pal' });
  assert.deepEqual(reads(), []);
});
