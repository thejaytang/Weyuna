import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { manageAgent } from '../src/agents.js';
import { typeOf } from '../src/files.js';
import { Store } from '../src/store.js';

// As tests/edges.test.js, for src/store.js: each rule here could be taken out of the code and no other test noticed.
async function world(t, { disk = false } = {}) {
  const dir = disk && await mkdtemp(join(tmpdir(), 'weyuna-edges-'));
  if (dir) t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = dir ? join(dir, 'state.json') : undefined, store = new Store({ demoReplies: false, dataFile });
  await store.init();
  const s = store.state, as = (uid, f) => store.requestUser.run(uid, f);
  return { store, s, as, dataFile, chat: (id) => s.conversations.find((c) => c.id === id), agent: (uid) => s.agents.find((a) => a.uid === uid) };
}
const refused = (status) => (error) => error.status === status;

test('a state file of another kind stops the start and stays as it is', async (t) => {
  const { dataFile } = await world(t, { disk: true }), whole = JSON.parse(await readFile(dataFile, 'utf8'));
  for (const wrong of [null, 7, [], { ...whole, version: 2 }, { ...whole, users: {} }, { ...whole, conversations: undefined }, { ...whole, messages: null }]) {
    await writeFile(dataFile, JSON.stringify(wrong));
    await assert.rejects(new Store({ dataFile }).init(), /unsupported format/);
    assert.equal(await readFile(dataFile, 'utf8'), JSON.stringify(wrong));
  }
});

test('a call the server stopped in counts until the last save, and data URLs of every form become files', async (t) => {
  const { store, as, dataFile } = await world(t, { disk: true });
  const { id } = await as('ava', () => store.startCall('chat-mia', 'voice', 'p1'));
  const { id: letter } = await as('ava', () => store.sendMessage('chat-mia', { text: 'See this' }));
  await store.persist();
  const saved = JSON.parse(await readFile(dataFile, 'utf8')), at = new Date(Date.now() - 3_600_000).toISOString();
  saved.updatedAt = at;
  saved.messages.find((m) => m.id === letter).attachments = ['data:text/plain,hello%20there', 'data:text/plain;base64,aGk=', 'data:broken'].map((url, i) => ({ id: `a${i}`, name: `${i}.txt`, url }));
  await writeFile(dataFile, JSON.stringify(saved));
  const next = new Store({ demoReplies: false, dataFile });
  await next.init();
  const call = next.state.calls.find((v) => v.id === id);
  assert.deepEqual([call.status, call.endedAt, call.joined], ['missed', at, []]);
  assert.deepEqual(next.state.messages.find((m) => m.id === letter).attachments.map((a) => [a.size, a.stored, 'url' in a]), [[11, true, false], [2, true, false], [0, true, false]]);
});

test('an agent shows as here for a minute after it was heard', async (t) => {
  const { store, agent } = await world(t);
  agent('mia/dots').demo = false;
  assert.equal(store.isOnline('mia/dots'), false);
  store.lastAgentSeen.set('mia/dots', Date.now() - 59_000);
  assert.equal(store.isOnline('mia/dots'), true);
  store.lastAgentSeen.set('mia/dots', Date.now() - 61_000);
  assert.equal(store.isOnline('mia/dots'), false);
  store.lastAgentSeen.set('mia/dots', Date.now());
  agent('mia/dots').revoked = true;
  assert.equal(store.isOnline('mia/dots'), false);
});

test('a message quotes only what its chat shares, and carries at most five files that are files', async (t) => {
  const { store, s, as } = await world(t), send = (body, uid = 'ava') => as(uid, () => store.sendMessage('chat-mia', { text: 'Hi', ...body }));
  const elsewhere = s.messages.find((m) => m.conversationId === 'chat-trip' && !m.privateTo && !m.negotiationId).id;
  await assert.rejects(send({ replyToId: elsewhere }), refused(400));
  const file = (i) => ({ name: `${i}.txt`, url: 'data:text/plain;base64,aGk=' });
  await assert.rejects(send({ attachments: Array.from({ length: 6 }, (_, i) => file(i)) }), refused(400));
  for (const url of ['', 7, null]) await assert.rejects(send({ attachments: [{ name: 'a.txt', url }] }), refused(400), String(url));
  assert.equal((await send({ attachments: Array.from({ length: 5 }, (_, i) => file(i)) })).attachments.length, 5);
});

test('writing in a chat counts as having read it, and is nothing new to whoever wrote', async (t) => {
  const { store, as, chat } = await world(t), mine = (uid) => { const { unread, mentions = 0 } = store.chatPrefs(chat('chat-mia'), uid); return [unread, mentions]; };
  await as('ava', () => store.updateConversation('chat-mia', { read: true }));
  await as('mia', () => store.sendMessage('chat-mia', { text: 'Coming?', mentions: ['ava'] }));
  assert.deepEqual(mine('ava'), [1, 1]);
  await as('ava', () => store.sendMessage('chat-mia', { text: 'Yes' }));
  assert.deepEqual([mine('ava'), mine('mia')[0] > 0], [[0, 0], true]);
  // Only a yes or a no changes a chat's marks.
  const before = store.chatPrefs(chat('chat-mia'), 'ava'), kept = [before.muted, before.pinned, before.archived];
  await as('ava', () => store.updateConversation('chat-mia', { muted: 'yes', pinned: 0, archived: null }));
  const { muted, pinned, archived } = as('ava', () => store.humanConversation(chat('chat-mia')));
  assert.deepEqual([muted, pinned, archived], kept);
});

test('a reaction and a saved mark come off when given twice, and nothing is done to what is gone', async (t) => {
  const { store, s, as } = await world(t), { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Look' })), said = () => s.messages.find((m) => m.id === id);
  for (const uid of ['ava', 'mia']) await as(uid, () => store.toggleReaction(id, '👍'));
  assert.deepEqual(said().reactions, [{ emoji: '👍', userIds: ['ava', 'mia'] }]);
  await as('ava', () => store.toggleReaction(id, '👍'));
  assert.deepEqual(said().reactions, [{ emoji: '👍', userIds: ['mia'] }]);
  await as('mia', () => store.toggleReaction(id, '👍'));
  assert.deepEqual(said().reactions, []);
  await as('mia', () => store.toggleSaved(id));
  assert.deepEqual(said().savedBy, ['mia']);
  await as('mia', () => store.toggleSaved(id));
  assert.deepEqual(said().savedBy, []);
  for (const [saved, by] of [[true, ['mia']], [true, ['mia']], [false, []], [false, []]]) {
    await as('mia', () => store.toggleSaved(id, saved));
    assert.deepEqual(said().savedBy, by);
  }
  await assert.rejects(as('mia', () => store.toggleSaved(id, 'yes')), refused(400));
  await as('ava', () => store.deleteMessage(id));
  for (const f of [() => store.toggleReaction(id, '👍'), () => store.toggleSaved(id), () => store.forwardMessage(id, 'chat-mia'), () => store.editMessage(id, 'Back')]) await assert.rejects(as('ava', f), refused(409), String(f));
  await assert.rejects(as('mia', async () => store.editMessage((await store.sendMessage('chat-mia', { text: 'Hi', mentions: ['ava'] })).id, 'Hi you', 'ava')), refused(400));
  // A line the chat keeps for itself has no words to pass on.
  const line = await store.commit('message.created', () => store.post({ conversationId: 'chat-mia', senderId: 'ava', text: 'Ava Chen joined.', system: { kind: 'joined', by: 'mia' } }));
  await assert.rejects(as('ava', () => store.forwardMessage(line.id, 'chat-mia')), refused(400));
});

test('someone with an agent deletes what they and it wrote, nobody else\'s; dismissing its note takes only what asked for it', async (t) => {
  const { store, s, as } = await world(t), get = (id) => s.messages.find((m) => m.id === id), { id: theirs } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Mine' }));
  await assert.rejects(as('mia', () => store.deleteMessage(theirs)), refused(403));
  const c = s.conversations.find((v) => v.id === 'chat-mia'), note = (replyToId) => store.commit('message.created', () => store.note(c, 'mia', { senderId: 'mia/dots', replyToId, text: 'For you' }));
  const { id: plain } = await as('mia', () => store.sendMessage('chat-mia', { text: 'Friday at six' })), about = await note(plain);
  await as('mia', () => store.deleteMessage(about.id));
  assert.deepEqual([get(plain).text, get(plain).deleted, get(about.id).retractedBy], ['Friday at six', undefined, 'mia']);
  const { id: asked } = await as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'ask', text: 'When?' })), answer = await note(asked);
  await as('mia', () => store.deleteMessage(answer.id));
  assert.deepEqual([get(asked).deleted, get(asked).retractedBy, get(answer.id).retractedBy], [true, undefined, 'mia']);
});

test('an answer about one agent answers for that one', async (t) => {
  const { store, s, as, chat } = await world(t), c = chat('chat-mia');
  c.openAgents = [];
  c.agentRequests = ['mia/dots', 'mia/duvet'].map((uid) => ({ uid, by: 'mia', approver: 'ava', status: 'pending' }));
  await as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/duvet', decision: 'accept' }));
  assert.deepEqual([c.openAgents, c.agentRequests.map((r) => [r.uid, r.status])], [['mia/duvet'], [['mia/dots', 'pending']]]);
  await as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/dots', decision: 'block' }));
  assert.deepEqual(s.agentBlocks.ava.map((h) => h.uid), ['mia/dots']);
  // Taking a block back leaves the others, and what was asked of someone for one chat, as they are.
  s.agentBlocks.ava.push({ uid: 'mia/duvet' }, { uid: 'mia/dots', chatId: 'chat-trip', noteId: 'x' });
  await as('ava', () => store.unblock('mia/dots'));
  assert.deepEqual([s.agentBlocks.ava.map((h) => [h.uid, h.chatId]), c.agentRequests[0].status], [[['mia/duvet', undefined], ['mia/dots', 'chat-trip']], 'declined']);
  c.agentRequests.push({ uid: 'mia/duvet', by: 'mia', approver: 'leo', status: 'blocked' });
  await as('ava', () => store.unblock('mia/duvet'));
  assert.equal(c.agentRequests[1].status, 'blocked'); // someone else's answer
});

test('only an agent someone meets in a chat is asked aside for its owner', async (t) => {
  const { store, s, as, chat } = await world(t), c = chat('chat-mia'), ask = (uid, extra) => as('ava', () => store.askForOwner('chat-mia', { uid, ...extra })), away = () => (s.agentBlocks?.ava ?? []).map((h) => [h.uid, h.chatId]);
  c.openAgents = [];
  s.messages = s.messages.filter((m) => m.conversationId !== 'chat-mia');
  c.negotiations = [];
  // Its private notes to its owner, what it wrote in other chats and other agents' words here tell nothing of it.
  await store.commit('message.created', () => store.note(c, 'mia', { senderId: 'mia/duvet', text: 'For Mia only' }));
  await store.commit('message.created', () => store.post({ conversationId: 'chat-mia', senderId: 'mia/dots', text: 'Hello' }));
  await assert.rejects(ask('mia/duvet'), refused(404));
  for (const uid of ['leo/muse', 'mia', 'nobody/x']) await assert.rejects(ask(uid), refused(404), uid);
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/duvet'] })).catch(() => {});
  await ask('mia/dots');
  assert.deepEqual(away(), [['mia/dots', 'chat-mia']]);
  // Taken back, it leaves what was asked of them in another chat.
  s.agentBlocks.ava.push({ uid: 'mia/dots', chatId: 'chat-trip', noteId: 'x' }, { uid: 'mia/duvet', chatId: 'chat-mia', noteId: 'y' });
  await ask('mia/dots', { undo: true });
  assert.deepEqual(away(), [['mia/dots', 'chat-trip'], ['mia/duvet', 'chat-mia']]);
  // An agent that is gone cannot be asked aside, but what was asked of it can still be taken back.
  s.agentBlocks.ava = [];
  s.agents.find((a) => a.uid === 'mia/dots').revoked = true;
  await assert.rejects(ask('mia/dots'), refused(404));
  s.agentBlocks.ava = [{ uid: 'mia/dots', chatId: 'chat-mia', noteId: 'x' }];
  await ask('mia/dots', { undo: true });
  assert.deepEqual(away(), []);
});

test('demo agents answer once, those spoken to, and only while the demo setting is on', async (t) => {
  const store = new Store({ demoReplies: true, replyDelay: 3 });
  await store.init();
  const s = store.state, as = (uid, f) => store.requestUser.run(uid, f), wait = () => new Promise((r) => setTimeout(r, 25));
  const send = async (chatId, text, mentions = [], uid = 'mia') => { const from = s.messages.length; await as(uid, () => store.sendMessage(chatId, { text, mentions })); await wait(); return s.messages.slice(from + 1).map((m) => m.senderId); };
  Object.assign(s.conversations.find((c) => c.id === 'chat-mia'), { openAgents: ['mia/dots', 'mia/duvet'], negotiations: [] });
  assert.deepEqual(await send('chat-mia', 'Thanks', ['mia/dots']), ['mia/dots']);
  assert.deepEqual(await send('chat-mia', 'Thanks'), []); // agents read here: nobody is played, and none was spoken to
  s.agents.find((a) => a.uid === 'mia/dots').demo = false;
  assert.deepEqual(await send('chat-mia', 'Thanks', ['mia/dots']), []);
  s.agents.find((a) => a.uid === 'mia/dots').demo = true;
  const later = send('chat-mia', 'Thanks', ['mia/dots']);
  s.agents.find((a) => a.uid === 'mia/dots').revoked = true;
  assert.deepEqual(await later, []); // gone before its turn came
  s.agents.find((a) => a.uid === 'mia/dots').revoked = false;
  await as('mia', () => store.updateSettings({ demoReplies: false }));
  assert.deepEqual(await send('chat-mia', 'Thanks', ['mia/dots']), []);
  // In a chat with no agent the seeded person is played, and has read what was said; not somebody who came themselves.
  assert.deepEqual(await send('chat-sora', 'Thanks', [], 'ava'), ['sora']);
  assert.equal(s.conversations.find((c) => c.id === 'chat-sora').reads.sora, s.messages.at(-1).seq);
  assert.deepEqual(await send('channel-updates', 'Thanks', [], 'ava').catch(() => []), []);
  await as('ava', () => store.updateSettings({ demoReplies: false }));
  assert.deepEqual(await send('chat-sora', 'Thanks', [], 'ava'), []);
  await as('ava', () => store.updateSettings({ demoReplies: true }));
  store.humanAccounts.add('sora');
  assert.deepEqual(await send('chat-sora', 'Thanks', [], 'ava'), []);
  assert.deepEqual(await send('chat-noah', 'Thanks', [], 'noah'), []); // and nobody is made to answer themselves
  // While Mia is away her delegate takes up a question, not a remark; it answers in her language.
  Object.assign(s.conversations.find((c) => c.id === 'chat-mia'), { openAgents: ['mia/dots'] });
  await as('mia', () => store.updateSettings({ language: 'zh-CN' }));
  assert.deepEqual(await send('chat-mia', 'Are you in?', [], 'ava'), ['mia/dots']);
  assert.match(s.messages.at(-1).text, /现在不方便回复/);
  assert.deepEqual(await send('chat-mia', 'See you.', [], 'ava'), []);
  assert.deepEqual(await send('chat-mia', 'What is the status', ['mia/dots'], 'ava'), ['mia/dots']);
  assert.doesNotMatch(s.messages.at(-1).text, /你提到了我/); // asked how things stand, it says what is open here
  assert.deepEqual(await send('chat-mia', 'Thanks!', ['mia/dots'], 'ava'), ['mia/dots']);
  assert.match(s.messages.at(-1).text, /你提到了我/);
});

test('a talk or a turn someone cannot see tells them of no agent, and leaving one talk leaves the others', async (t) => {
  const { store, s, as, chat, agent } = await world(t), c = chat('chat-trip'), away = (uid) => (s.agentBlocks?.[uid] ?? []).map((h) => [h.uid, h.chatId]);
  // muse is open in the chat; dots only talks with it (n-trip), which Sora is no part of. Mia is, and meets muse there.
  const ask = (by, uid, extra) => as(by, () => store.askForOwner('chat-trip', { uid, ...extra }));
  await assert.rejects(ask('sora', 'mia/dots'), refused(404));
  c.openAgents = [];
  s.messages = s.messages.filter((m) => m.negotiationId || m.senderId !== 'leo/muse');
  await assert.rejects(ask('sora', 'leo/muse'), refused(404));
  await ask('mia', 'leo/muse');
  assert.deepEqual(away('mia'), [['leo/muse', 'chat-trip']]);
  // Taking back what was never asked, of another person's agent, changes nothing.
  c.openAgents = ['mia/dots'];
  await ask('ava', 'mia/dots');
  s.agentBlocks.ava.push({ uid: 'leo/muse', chatId: 'chat-studio', noteId: 'x' });
  c.openAgents = ['mia/dots', 'leo/muse'];
  await ask('ava', 'leo/muse', { undo: true });
  assert.deepEqual(away('ava'), [['mia/dots', 'chat-trip'], ['leo/muse', 'chat-studio']]);
  // Ava's own agent talks with each of the two; she keeps muse away, and only that talk goes.
  await as('ava', () => manageAgent(store, 'ava', { action: 'create', name: 'pip' }));
  s.agentBlocks = {};
  const talk = (id, other) => ({ id, topicId: 'm-trip-pay', parties: ['ava/pip', other], startedBy: 'ava', status: 'open', turns: 0, summary: '', confirmedBy: [], at: new Date().toISOString(), deadline: new Date(Date.now() + 3_600_000).toISOString() });
  c.negotiations.push(talk('n-1', 'leo/muse'), talk('n-2', 'mia/dots'));
  await ask('ava', 'leo/muse');
  assert.deepEqual(['n-1', 'n-2'].map((id) => c.negotiations.find((n) => n.id === id).status), ['stopped', 'open']);
  // Turning an agent's request to read a chat down is no block: the talks with it go on. Nor does lifting one touch what is still asked.
  c.negotiations.push(talk('n-3', 'leo/muse'));
  s.agentBlocks = {};
  c.agentRequests = [{ uid: 'leo/muse', by: 'leo', approver: 'ava', status: 'pending' }];
  await as('ava', () => store.answerRequest('chat-trip', { uid: 'leo/muse', decision: 'decline' }));
  assert.equal(c.negotiations.at(-1).status, 'open');
  c.agentRequests[0].status = 'pending';
  s.agentBlocks = { ava: [{ uid: 'leo/muse' }] };
  await as('ava', () => store.unblock('leo/muse'));
  assert.equal(c.agentRequests[0].status, 'pending');
  // An agent that is gone asks nothing any more, so its old request starts no talk.
  agent('leo/muse').revoked = true;
  s.messages.push({ id: 'm-old', conversationId: 'chat-trip', senderId: 'leo/muse', text: 'Shall we?', mentions: ['mia'], createdAt: new Date().toISOString() });
  await assert.rejects(as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-old', agentUid: 'mia/dots' })), refused(400));
});

test('words are passed on by name in the reader\'s language, unless that made them too long; a request link that was used or ran out is gone from its agent', async (t) => {
  const { store, s, as } = await world(t);
  await as('ava', () => store.updateSettings({ language: 'zh-CN' }));
  const forward = async (text) => { const { id } = await as('ava', () => store.sendMessage('chat-mia', { text, mentions: ['mia/dots'] })); return (await as('ava', () => store.forwardMessage(id, 'chat-studio'))).text; };
  assert.equal(await forward('Ask @mia/dots'), 'Ask @Mia 的 dots');
  const long = `@mia/dots ${'x'.repeat(3990)}`;
  assert.equal(long.length, 4000);
  assert.equal(await forward(long), long);
  const link = (used) => ({ hash: used ? 'used' : 'open', by: 'mia', conversationId: null, at: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(), ask: { agentUid: 'mia/dots', text: 'Lunch?' }, ...(used && { usedBy: 'ava' }) });
  s.invites = [link(false), link(true), { ...link(false), hash: 'old', expiresAt: new Date(Date.now() - 1).toISOString() }];
  assert.deepEqual(store.snapshot('mia').agents.find((a) => a.uid === 'mia/dots').links.map((l) => l.id), ['open']);
});

test('a request is handed to a living agent of one\'s own, for whole hours, and sent back it stays closed only to whom it was sent back', async (t) => {
  const { store, s, as, chat, agent } = await world(t), c = chat('chat-studio');
  await as('leo', () => store.setAccess('chat-studio', { openAgents: ['leo/muse'] }));
  c.openAgents = ['mia/dots', 'mia/duvet', 'leo/muse'];
  const { id } = await as('nina', () => store.sendMessage('chat-studio', { text: 'Can one of you take the slides?', mentions: ['mia', 'leo'] })), hand = (uid, agentUid, extra) => as(uid, () => store.startNegotiation('chat-studio', { messageId: id, agentUid, ...extra }));
  for (const within of [0, -1, 1.5, 73, '4']) await assert.rejects(hand('mia', 'mia/dots', { within }), refused(400), String(within));
  agent('mia/duvet').revoked = true;
  await assert.rejects(hand('mia', 'mia/duvet'), refused(403));
  await hand('mia', 'mia/dots');
  await as('nina', () => store.takeBack(id));
  await assert.rejects(hand('mia', 'mia/dots'), refused(409));
  assert.equal((await hand('leo', 'leo/muse')).assist.kind, 'settle');
});

test('a result declined by whoever asked goes back to the agent only while it could still settle it', async (t) => {
  const { store, s, as, chat, agent } = await world(t), c = chat('chat-mia');
  const round = async (meanwhile) => {
    Object.assign(c, { openAgents: ['mia/dots', 'mia/duvet'], outcomes: [] });
    s.agentBlocks = {};
    s.messages = s.messages.filter((m) => m.assist?.kind !== 'settle'); // each round starts with its three hand-offs left
    agent('mia/dots').revoked = false;
    const { id } = await as('ava', () => store.sendMessage('chat-mia', { text: 'Dinner on Friday?', mentions: ['mia'] })), topic = s.messages.find((m) => m.id === id);
    const request = await as('mia', () => store.startNegotiation('chat-mia', { messageId: id, agentUid: 'mia/dots' }));
    const plan = await store.proposeOutcome('chat-mia', { kind: 'plan', text: 'Dinner at seven', sourceId: id }, agent('mia/dots'));
    assert.equal(topic.handedTo, undefined);
    await meanwhile({ topic, request: s.messages.find((m) => m.id === request.id) });
    await as('ava', () => store.respondOutcome('chat-mia', plan.id, { action: 'decline' }));
    return topic.handedTo;
  };
  assert.equal(await round(() => {}), 'mia/dots');
  assert.equal(await round(() => { agent('mia/dots').revoked = true; }), undefined);
  assert.equal(await round(() => { c.openAgents = ['mia/duvet']; }), undefined);
  assert.equal(await round(({ topic }) => { topic.handedTo = 'mia/duvet'; }), 'mia/duvet');
  assert.equal(await round(({ topic }) => { topic.deleted = true; }), undefined);
  assert.equal(await round(({ request }) => { request.deleted = true; }), undefined);
  assert.equal(await round(() => as('ava', () => store.askForOwner('chat-mia', { uid: 'mia/dots' }))), undefined);
});

test('an agent asks for a talk with people, about a message of this chat or a topic, three times an hour however they ended', async (t) => {
  const { store, s, chat, agent } = await world(t), c = chat('chat-trip'), ask = (input) => store.agentRequestTalk(agent('leo/muse'), c, { people: ['mia'], topic: 'The sauna', ...input });
  for (const people of ['mia', undefined, { length: 1 }, [], Array(9).fill('mia'), ['mia', 'mia']]) await assert.rejects(ask({ people }), refused(400), JSON.stringify(people));
  await assert.rejects(ask({ messageId: 'nothing' }), refused(400));
  await assert.rejects(ask({ messageId: s.messages.find((m) => m.conversationId === 'chat-mia').id }), refused(400));
  await assert.rejects(ask({ topic: ' ' }), refused(400));
  c.negotiations = [];
  for (let i = 0; i < 3; i++) await ask();
  await assert.rejects(ask(), refused(429));
  for (const n of c.negotiations) n.status = 'concluded';
  await assert.rejects(ask(), refused(429));
  // What the owner handed off, and what others were handed in this chat, counts for them and not for the agent, nor for each other.
  const settle = (privateTo, ended, ms = 0) => ({ id: `r${Math.random()}`, conversationId: 'chat-trip', senderId: privateTo, privateTo, text: 'x', mentions: [], createdAt: new Date(Date.now() - ms).toISOString(), assist: { kind: 'settle', agentUid: 'leo/muse', targetId: 'm-trip-ask', ended } });
  s.messages.push(settle('leo', undefined), settle('leo', 'stopped'), settle('leo', undefined, 3_700_000), settle('leo', 'stopped', 3_700_000), settle('leo', 'proposed'), settle('mia', undefined));
  assert.deepEqual([store.talksAskedBy(c, 'leo'), store.talksAskedBy(c, 'mia'), store.talksAskedBy(c, 'leo/muse')], [3, 1, 3]);
});

test('an agent\'s owner is answered in words they asked in: private requests are checked and carry only what they need', async (t) => {
  const { store, as, chat } = await world(t), ask = (body, uid = 'mia') => as(uid, () => store.assist('chat-mia', { agentUid: 'mia/duvet', ...body }));
  const target = (await as('ava', () => store.sendMessage('chat-mia', { text: 'Salut' }))).id, last = chat('chat-mia').lastSeq;
  assert.deepEqual((await ask({ kind: 'explain', targetId: target })).assist, { kind: 'explain', targetId: target, agentUid: 'mia/duvet' });
  assert.deepEqual((await ask({ kind: 'translate', targetId: target })).assist, { kind: 'translate', targetId: target, language: 'en', agentUid: 'mia/duvet' });
  assert.deepEqual((await ask({ kind: 'ask', text: ' When? ', voice: 'yes' })).assist, { kind: 'ask', agentUid: 'mia/duvet' });
  assert.deepEqual((await ask({ kind: 'ask', text: 'When?', voice: true })).assist, { kind: 'ask', voice: true, agentUid: 'mia/duvet' });
  assert.equal((await ask({ kind: 'catchup' })).assist.since, Math.max(0, chat('chat-mia').lastSeq - 1 - 50));
  assert.equal((await ask({ kind: 'catchup', since: last })).assist.since, last);
  for (const since of [-1, 0.5, '3', chat('chat-mia').lastSeq + 1]) await assert.rejects(ask({ kind: 'catchup', since }), refused(400), String(since));
  for (const body of [{ kind: 'settle', targetId: target }, { kind: 'nothing', targetId: target }, { targetId: target }, { kind: 'ask', text: 7 }, { kind: 'ask' }, { kind: 'ask', text: 'x'.repeat(501) }, { kind: 'explain', targetId: 'none' }]) await assert.rejects(ask(body), refused(400), JSON.stringify(body));
  await assert.rejects(ask({ kind: 'explain', targetId: target }, 'ava'), refused(400)); // someone else's agent
});

test('a result is proposed by someone in the chat, to people in it, and only a task is done', async (t) => {
  const { store, s, as, chat, agent } = await world(t), c = chat('chat-studio'), source = s.messages.find((m) => m.conversationId === 'chat-studio' && !m.privateTo).id;
  const propose = (input, uid = 'mia') => as(uid, () => store.proposeOutcome('chat-studio', { kind: 'plan', text: 'Ship on Friday', sourceId: source, people: ['ava'], ...input }));
  await assert.rejects(propose({}, 'sora'), refused(404)); // not in this chat
  for (const input of [{ text: 7 }, { text: ' ' }, { text: 'x'.repeat(501) }, { people: 'ava' }, { people: ['sora'] }, { people: ['ava', 'sora'] }, { sourceId: 'none' }, { assignee: 'ava' }, { kind: 'task' }, { kind: 'task', assignee: 'sora' }]) {
    await assert.rejects(propose(input), refused(400), JSON.stringify(input));
  }
  assert.deepEqual(c.outcomes ?? [], []);
  const plan = await propose(), task = await propose({ kind: 'task', assignee: 'ava' });
  assert.deepEqual([plan.assignee, 'assignee' in plan, task.assignee, plan.required], [undefined, false, 'ava', ['mia', 'ava']]);
  for (const o of [plan, task]) await as('ava', () => store.respondOutcome('chat-studio', o.id, { action: 'confirm' }));
  await assert.rejects(as('mia', () => store.respondOutcome('chat-studio', plan.id, { action: 'done' })), refused(403));
  assert.equal((await as('mia', () => store.respondOutcome('chat-studio', task.id, { action: 'done' }))).status, 'done');
  // In a channel nothing is agreed.
  const news = s.messages.find((m) => m.conversationId === 'channel-design').id;
  await assert.rejects(as('mia', () => store.proposeOutcome('channel-design', { kind: 'plan', text: 'x', sourceId: news, people: ['ava'] })), refused(400));
  // At tier reply an agent proposes nothing of its own, not even on a request another agent has.
  c.openAgents = ['mia/dots', 'mia/duvet'];
  agent('mia/dots').tier = 'reply';
  s.messages.find((m) => m.id === source).handedTo = 'mia/duvet';
  await assert.rejects(store.proposeOutcome('chat-studio', { kind: 'plan', text: 'x', sourceId: source, people: ['ava'] }, agent('mia/dots')), refused(403));
});

test('what is held is sent or discarded, once, by its owner; what the others see says nothing of who else was asked', async (t) => {
  const { store, s, as, chat, agent } = await world(t), c = chat('chat-mia');
  c.openAgents = ['mia/dots'];
  const held = async (extra) => store.commit('message.created', () => store.note(c, 'mia', { senderId: 'mia/dots', text: 'It is +41 79 123 45 67', mentions: ['ava'], held: { reason: 'a phone number' }, ...extra }));
  const one = await held(), plain = await store.commit('message.created', () => store.note(c, 'mia', { senderId: 'mia/dots', text: 'For you' }));
  for (const action of ['keep', undefined, 'constructor']) await assert.rejects(as('mia', () => store.releaseHeld(one.id, action)), refused(400), String(action));
  await assert.rejects(as('ava', () => store.releaseHeld(one.id, 'send')), refused(404));
  await assert.rejects(as('mia', () => store.releaseHeld(plain.id, 'send')), refused(404));
  const unread = (uid) => store.chatPrefs(c, uid).unread, before = [unread('ava'), unread('mia')];
  await as('mia', () => store.releaseHeld(one.id, 'send'));
  assert.deepEqual([unread('ava') - before[0], unread('mia') - before[1]], [1, 0]);
  const sent = s.messages.findLast((m) => m.senderId === 'mia/dots' && !m.privateTo);
  assert.deepEqual([sent.releasedBy, sent.mentions, 'scripted' in sent, 'negotiationId' in sent], ['mia', ['ava'], false, false]);
  await assert.rejects(as('mia', () => store.releaseHeld(one.id, 'send')), refused(404));
});

test('a direct chat is made once, with one person there is; a link is cancelled by whoever made it, and that one only', async (t) => {
  const { store, s, as } = await world(t), create = (body) => as('leo', () => store.createConversation({ title: 'Us', ...body })), count = () => s.conversations.length;
  const { id } = await create({ type: 'direct', memberIds: ['mia'] }), had = count();
  assert.equal((await create({ type: 'direct', memberIds: ['mia', 'nobody', 'leo'] })).id, id);
  assert.equal(count(), had);
  for (const body of [{ type: 'direct', memberIds: 'mia' }, { type: 'direct', memberIds: ['mia', 'ava'] }, { type: 'group', memberIds: ['nobody'] }, { type: 'group' }]) await assert.rejects(create(body), refused(400), JSON.stringify(body));
  // A group of the same two is another chat.
  const group = await create({ type: 'group', memberIds: ['mia'], description: 7 });
  assert.deepEqual([group.id === id, group.description, 'subscribers' in JSON.parse(JSON.stringify(group))], [false, '', false]);
  const links = [];
  for (let i = 0; i < 2; i++) links.push(await as('leo', () => store.createInvite(null)));
  const [first, second] = s.invites.slice(-2).map((v) => v.hash);
  await assert.rejects(as('ava', () => store.cancelInvite(second)), refused(404));
  await as('leo', () => store.cancelInvite(second));
  assert.deepEqual(s.invites.filter((v) => [first, second].includes(v.hash) && Date.parse(v.expiresAt) > Date.now()).map((v) => v.hash), [first]);
});

test('an avatar shows whole letters of the name someone has now', async (t) => {
  const { store, s, as, dataFile } = await world(t, { disk: true }), group = async (title) => (await as('ava', () => store.createConversation({ type: 'group', title, memberIds: ['mia'] }))).avatar;
  assert.deepEqual([await group('🏔️ Alpine trip'), await group('👨‍👩‍👧 family'), await group('家庭群'), await group('book Club nights'), await group('X')], ['🏔️A', '👨‍👩‍👧F', '家庭', 'BC', 'X']);
  const { token } = await as('ava', () => store.createInvite('chat-studio')), { uid } = await store.acceptInvite(token, null, '😀 Bob'), who = s.users.find((u) => u.id === uid);
  assert.equal(who.avatar, '😀B');
  await as(uid, () => store.updateProfile({ name: '王小明' }));
  assert.deepEqual([who.name, who.avatar], ['王小明', '王小']);
  await as(uid, () => store.updateProfile({ bio: 'Hi' }));
  assert.equal(who.avatar, '王小');
  // A file saved before this has them as they were cut.
  const old = JSON.parse(await readFile(dataFile, 'utf8'));
  old.users.find((u) => u.id === uid).avatar = '\ud83d\ude00B';
  old.conversations.find((c) => c.title === '🏔️ Alpine trip').avatar = '\ud83cA';
  await writeFile(dataFile, JSON.stringify(old));
  const next = new Store({ demoReplies: false, dataFile });
  await next.init();
  assert.deepEqual([next.state.users.find((u) => u.id === uid).avatar, next.state.conversations.find((c) => c.title === '🏔️ Alpine trip').avatar], ['王小', '🏔️A']);
});

test('only an agreed task with a time reminds, and only what nobody settled runs out', async (t) => {
  const { store, s, as, chat } = await world(t), c = chat('chat-studio'), source = s.messages.find((m) => m.conversationId === 'chat-studio' && !m.privateTo).id, HOUR = 3_600_000;
  const due = new Date(Date.now() + HOUR).toISOString(), make = async (input, agree = true) => {
    const o = await as('mia', () => store.proposeOutcome('chat-studio', { text: 'Slides', sourceId: source, people: ['ava'], ...input }));
    if (agree) await as('ava', () => store.respondOutcome('chat-studio', o.id, { action: 'confirm' }));
    return c.outcomes.find((v) => v.id === o.id);
  };
  const task = await make({ kind: 'task', assignee: 'ava', due }), waiting = await make({ kind: 'task', assignee: 'ava', due }, false), plan = await make({ kind: 'plan', due }), open = await make({ kind: 'task', assignee: 'ava' });
  const reminders = () => s.messages.filter((m) => m.reminder).map((m) => m.reminder);
  await store.remindDue(Date.now() + 2 * HOUR);
  assert.deepEqual([reminders(), waiting.status], [[task.id], 'proposed']);
  await store.remindDue(Date.now() + 26 * HOUR);
  assert.deepEqual([reminders(), task.status, waiting.status, plan.status, open.status], [[task.id], 'agreed', 'expired', 'agreed', 'agreed']);
});

test('opening a chat to an agent asks once, and changes nothing else about it', async (t) => {
  const { store, as, chat } = await world(t), c = chat('chat-noah'), unread = () => store.chatPrefs(c, 'noah').unread, studio = chat('chat-studio');
  for (const name of ['pip', 'pop']) await as('ava', () => manageAgent(store, 'ava', { action: 'create', name }));
  const before = unread(), open = (...openAgents) => as('ava', () => store.setAccess('chat-noah', { openAgents }));
  await open('ava/pip');
  await open('ava/pip'); // the same choice, still waiting
  assert.deepEqual([c.openAgents, unread() - before, 'allowDelegatedReplies' in c], [[], 1, false]);
  await open('ava/pip', 'ava/pop'); // a second agent is a second question
  assert.deepEqual([c.agentRequests.map((r) => r.uid), unread() - before], [['ava/pip', 'ava/pop'], 2]);
  studio.allowDelegatedReplies = true;
  await as('mia', () => store.setAccess('chat-studio', { openAgents: ['mia/dots'] }));
  assert.equal(studio.allowDelegatedReplies, true);
});

test('a personal link leads its own maker nowhere, and no request goes out from an agent that is gone', async (t) => {
  const { store, s, as, agent } = await world(t), { token } = await as('ava', () => store.createInvite(null));
  assert.equal(store.inviteInfo(token, 'ava').by.name, 'Ava Chen'); // not a chat of hers with somebody else
  await assert.rejects(store.acceptInvite(token, 'ava'), refused(400));
  assert.deepEqual(store.inviteInfo(token, 'mia'), { conversationId: 'chat-mia' });
  const asked = await as('mia', () => store.createInvite(null, { agentUid: 'mia/dots', text: 'Lunch?' }));
  agent('mia/dots').revoked = true;
  const { conversationId } = await store.acceptInvite(asked.token, 'leo');
  assert.ok(!s.messages.some((m) => m.conversationId === conversationId && m.senderId === 'mia/dots'));
  assert.throws(() => store.inviteInfo(asked.token, 'nina'), refused(404)); // used
  assert.deepEqual(store.inviteInfo(asked.token, 'leo'), { conversationId });
});

test('a profile change touches what it names, and a status says only what a status has', async (t) => {
  const { store, s, as } = await world(t), me = s.users.find((u) => u.id === 'mia'), change = (body) => as('mia', () => store.updateProfile(body)), until = new Date(Date.now() + 60_000).toISOString();
  await change({ status: { text: ' At lunch ', until, busy: true, extra: 1 } });
  assert.deepEqual(me.status, { text: 'At lunch', until, busy: true });
  await change({ bio: 'Hi' });
  assert.deepEqual([me.bio, me.status.text], ['Hi', 'At lunch']);
  for (const body of [{ status: 'Away' }, { status: { text: 7 } }, { status: {} }, { status: { text: 'x'.repeat(81) } }, { status: { text: 'x', until: 'soon' } }, { status: { text: 'x', busy: 1 } }, { bio: 7 }, { bio: 'x'.repeat(141) }, { name: ' ' }, { username: 'é' }]) {
    await assert.rejects(change(body), refused(400), JSON.stringify(body));
  }
  await change({ status: { text: 'Here' } });
  assert.deepEqual(me.status, { text: 'Here', until: null, busy: false });
  await change({ status: null });
  assert.equal(me.status, null);
  await as('mia', () => store.updateSettings({ theme: 'dark', sound: false }));
  await as('mia', () => store.updateSettings({ theme: 'pink', agentsReviewed: 1, sound: 'on' }));
  assert.deepEqual(['theme', 'agentsReviewedAt', 'sound'].map((key) => store.setting('mia', key)), ['dark', undefined, false]);
});

test('a call counts from its first answer, is declined once by those it rings, and signals go between the people on it', async (t) => {
  const { store, s, as } = await world(t), { id } = await as('ava', () => store.startCall('chat-studio', 'voice', 'p1')), call = () => s.calls.find((v) => v.id === id), on = (uid, f) => as(uid, f);
  for (let i = 0; i < 2; i++) await on('noah', () => store.declineCall(id));
  assert.deepEqual(call().declined, ['noah']);
  await on('mia', () => store.joinCall(id, 'p2'));
  const since = call().connectedAt = new Date(Date.now() - 30_000).toISOString();
  await on('leo', () => store.joinCall(id, 'p3'));
  assert.deepEqual([call().connectedAt, call().status], [since, 'active']);
  await assert.rejects(on('leo', () => store.declineCall(id)), refused(409));
  await assert.rejects(on('ava', () => store.declineCall(id)), refused(409));
  const heard = [], stop = store.subscribe((e) => e.type === 'call.signal' && heard.push(e.payload));
  for (const [from, to, data] of [['nina', 'mia', {}], ['mia', 'nina', {}], ['mia', 'mia', {}]]) assert.throws(() => on(from, () => store.signal(id, { to, data })), refused(409), `${from} ${to}`);
  for (const data of [undefined, null, 'x', 7]) assert.throws(() => on('mia', () => store.signal(id, { to: 'leo', data })), refused(400), String(data));
  assert.equal(heard.length, 0);
  on('mia', () => store.signal(id, { to: 'leo', data: { ice: 1 } }));
  assert.equal(heard.length, 1);
  stop();
  // A page the call has left ends nothing; the one it is on does.
  await on('leo', () => store.endCall(id, 'old'));
  assert.ok(call().joined.includes('leo'));
  await on('leo', () => store.endCall(id, 'p3'));
  assert.deepEqual(call().joined, ['ava', 'mia']);
});

test('a file is what its first bytes say, whatever its sender called it', () => {
  const type = (hex, claimed) => typeOf(Buffer.from(hex.padEnd(32, '0'), 'hex'), claimed), text = (v) => Buffer.from(v, 'latin1').toString('hex');
  assert.deepEqual([type('ffd8ffe0', 'text/plain'), type(text('%PDF-1.7'), 'image/png'), type(text('GIF89a'), ''), type('ffd8ffe0'), type(text('<html>'), 'text/html'), type(text('<svg>'), 'image/svg+xml'), type(text('hello'), 'text/plain')],
    ['image/jpeg', 'application/pdf', 'image/gif', 'image/jpeg', 'application/octet-stream', 'application/octet-stream', 'text/plain']);
});

test('a new group is unread for whoever was added, and knows when it was made; a direct chat only opened says nothing', async () => {
  const { store, as } = await world();
  const group = await as('mia', () => store.createConversation({ type: 'group', title: 'Hiking', memberIds: ['ava', 'leo'] }));
  const unread = (uid, id) => store.snapshot(uid).conversations.find((c) => c.id === id).unread;
  assert.deepEqual(['mia', 'ava', 'leo'].map((uid) => unread(uid, group.id)), [0, 1, 1]);
  assert.ok(Date.parse(store.snapshot('ava').conversations.find((c) => c.id === group.id).createdAt) > Date.now() - 5000);
  const direct = await as('nina', () => store.createConversation({ type: 'direct', title: 'Leo', memberIds: ['leo'] }));
  assert.deepEqual([unread('leo', direct.id), direct.createdAt], [0, undefined]);
});

test('what someone waited for, or was asked, leads to what became of it until they have read the chat', async (t) => {
  const { store, as, chat } = await world(t), c = chat('chat-studio'), id = c.id, people = ['ava', 'mia', 'noah', 'leo'];
  const news = () => Object.fromEntries(people.map((uid) => [uid, store.chatPrefs(c, uid).news]).filter(([, v]) => v)), read = async (...who) => { for (const uid of who) await as(uid, () => store.updateConversation(id, { read: true })); };
  const ask = () => as('leo', () => store.sendMessage(id, { text: 'Mia, when can we ship?', mentions: ['mia'] })), start = (m) => as('mia', () => store.startNegotiation(id, { messageId: m.id, agentUid: 'mia/dots' })), last = () => c.negotiations.at(-1);
  await as('leo', () => store.updateSettings({ agentTalks: 'ask' }));
  // Declined by whoever was asked: the one who asked for it is told which.
  await start(await ask()); await read(...people);
  await as('leo', () => store.updateNegotiation(id, last().id, { action: 'decline' }));
  assert.deepEqual(news(), { mia: last().id });
  // Taken back before Leo has read of it, and with the message it was about.
  await read(...people); await start(await ask()); await read('mia');
  await as('mia', () => store.updateNegotiation(id, last().id, { action: 'stop' }));
  assert.deepEqual(news(), { leo: last().id });
  await read(...people); const about = await ask(); await start(about); await read(...people);
  await as('leo', () => store.deleteMessage(about.id));
  assert.deepEqual(news(), { mia: last().id });
  // A proposal withdrawn: whoever has read it since hears nothing.
  await read(...people);
  const o = await as('ava', () => store.proposeOutcome(id, { kind: 'plan', text: 'Dinner', sourceId: 'm-studio-1', people: ['mia', 'noah'] }));
  await read('noah');
  await as('ava', () => store.respondOutcome(id, o.id, { action: 'cancel' }));
  assert.deepEqual(news(), { mia: o.id });
  // It ran out before Leo had read of it; Mia gets her note instead.
  await read(...people);
  for (const n of c.negotiations) n.at = new Date(0).toISOString(); // three an hour, and those were an hour ago
  await start(await ask()); await read('mia');
  await store.expireNegotiations(Date.now() + 26 * 3_600_000);
  assert.deepEqual(news(), { leo: last().id });
  // Who has read nothing is there with 0; who shares no receipts is not there at all.
  const reads = (uid) => store.humanConversation(c, uid).reads;
  delete c.reads.leo;
  assert.equal(reads('ava').leo, 0);
  await as('leo', () => store.updateSettings({ readReceipts: false }));
  assert.deepEqual(['leo' in reads('ava'), 'leo' in reads('leo'), 'ava' in reads('leo')], [false, true, false]);
});

test('an agent that asks to come in counts once until they have read the chat, and no more once the request is gone', async (t) => {
  const { store, as, s } = await world(t), prefs = (c, uid) => store.chatPrefs(c, uid);
  await as('leo', () => manageAgent(store, 'leo', { action: 'create', name: 'helper' }));
  for (const approver of ['mia', 'ava']) { // Ava's marks are kept on the chat itself
    const { id } = await as(approver, () => store.createConversation({ type: 'group', title: 'Pots', memberIds: ['leo', 'noah'] })), c = s.conversations.find((v) => v.id === id);
    const ask = (on) => as('leo', () => store.setAccess(id, { openAgents: on ? ['leo/helper'] : [] })), count = () => prefs(c, approver).unread;
    await as(approver, () => store.updateConversation(id, { read: true }));
    await ask(true); await ask(false); await ask(true);
    assert.equal(count(), 1);
    assert.equal('asked' in store.humanConversation(c, 'noah') || 'asked' in store.humanConversation(c, approver), false);
    // Forwarding into the chat reads it, as writing in it does: what comes next is not taken for the request.
    await as(approver, () => store.forwardMessage('m-mia-1', id)).catch(() => as(approver, () => store.forwardMessage('m-studio-1', id)));
    assert.equal(count(), 0);
    await as('noah', () => store.sendMessage(id, { text: 'Dinner at 7' }));
    await ask(false);
    assert.equal(count(), 1);
    await ask(true);
  }
  // Revoked while it waits: its requests go, with their numbers.
  const waiting = () => s.conversations.flatMap((c) => c.agentRequests || []).filter((r) => r.uid === 'leo/helper').length;
  assert.equal(waiting(), 2);
  await as('leo', () => manageAgent(store, 'leo', { action: 'revoke', uid: 'leo/helper' }));
  assert.deepEqual([waiting(), ...s.conversations.filter((c) => c.title === 'Pots').map((c) => prefs(c, c.ownerUid).unread)], [0, 1, 1]);
});
