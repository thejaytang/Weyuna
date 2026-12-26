// A server of one's own with the made-up friends on it: `node server.js --friends`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { actor, agentSend, concludeNegotiation, turnIn, upgrade } from '../src/agents.js';
import { meetFriends, seed } from '../src/demo.js';
import { Store } from '../src/store.js';
import { itIs, woken } from './world.js';
import { mentionsIn } from '../public/chat-view.js';

itIs('2027-01-04T10:00'); // a Monday: every day the friends name lies ahead in this week

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), MINUTE = 60_000, DAY = 1440 * MINUTE, SHANGHAI = -480;
const until = async (what, done) => { for (let i = 0; i < 1000; i++) { const v = await done(); if (v) return v; await wait(3); } assert.fail(`Waited in vain: ${what}`); };

// The friends after their owner's first sign-in, in Chinese, and with an agent of the owner's that nobody wrote lines for.
async function friends(language = 'zh-CN') {
  const store = new Store({ replyDelay: 2, seed: () => seed({ friends: {} }) }), as = (uid, work) => store.requestUser.run(uid, work);
  store.humanAccounts = new Set(['mia']);
  await meetFriends(store, { language, offset: SHANGHAI });
  const s = store.state, chat = (id) => s.conversations.find((c) => c.id === id), said = (id) => s.messages.filter((m) => m.conversationId === id && !m.privateTo && !m.negotiationId);
  await store.commit('agent.changed', () => { s.agents.push({ uid: 'mia/duet', name: 'duet', ownerUid: 'mia', revoked: false }); return { uid: 'mia/duet' }; });
  const duet = s.agents.find((a) => a.uid === 'mia/duet'), speak = (id, input) => agentSend(store, duet, chat(id), { clientMessageId: `t${s.messages.length}`, ...input });
  const letIn = async (id) => {
    await as('mia', () => store.setAccess(id, { openAgents: ['mia/duet'] }));
    await until('an agent let in', () => chat(id).openAgents.includes('mia/duet'));
  };
  const lastOf = (id, uid) => said(id).findLast((m) => m.senderId === uid)?.text;
  return { store, s, as, chat, said, lastOf, duet, speak, letIn };
}

test('begun with --friends a server has them after every start, in the language of whoever signs in, with a key for its owner alone', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-friends-')), dataFile = join(dir, 'weyuna-state.json');
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const open = async (options) => {
    const server = await createApp({ dataFile, demoReplies: false, publicUrl: 'https://weyuna.example', ...options });
    t.after(() => { server.close(); server.closeAllConnections(); });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const at = `http://127.0.0.1:${server.address().port}`;
    let cookie = '';
    const api = async (path, body) => {
      const r = await fetch(`${at}/api${path}`, { method: body ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return r.json();
    };
    return { server, api, at };
  };
  let { server, api, at } = await open({ friends: true });
  assert.deepEqual(Object.keys(server.loginKeys), ['mia']);
  assert.equal((await api('/demo')).people, null); // nobody is signed in without a key
  assert.equal((await api('/bootstrap')).error, 'Human sign-in required');
  await api('/login', { key: server.loginKeys.mia, language: 'zh-CN', offset: SHANGHAI });
  const first = await api('/bootstrap'), title = (v) => v.conversations.find((c) => c.id === 'chat-stall').title;
  assert.deepEqual([title(first), first.settings.language, first.users.map((u) => [u.name, !!u.madeUp])], ['摆摊小分队', 'zh-CN',
    [['米粒', false], ['阿乐', true], ['苏苏', true], ['小雅', true], ['娜娜', true], ['方舟', true]]]);
  // Nothing of the owner's is scripted: no agent yet, and what dots did in the night she did herself.
  assert.deepEqual(first.agents.map((a) => a.uid), ['leo/muse', 'sora/duet']);
  assert.deepEqual(first.messages.filter((m) => m.conversationId === 'chat-leo').at(-2).senderId, 'mia');
  assert.ok(!JSON.stringify(first).includes('mia/dots') && !JSON.stringify(first).includes('demoHint'));
  await api('/conversations/chat-nina/messages', { text: '明天见', clientMessageId: 'x1' });
  await new Promise((done) => server.close(done));

  // Started again, also without the option, and signed in on an English device: they go on where they were.
  ({ server, api, at } = await open({ loginKeys: { ava: 'a'.repeat(43), mia: 'm'.repeat(43) } }));
  assert.deepEqual(Object.keys(server.loginKeys), ['mia']);
  await api('/login', { key: 'm'.repeat(43), language: 'en', offset: 0 });
  const later = await api('/bootstrap');
  assert.deepEqual([title(later), later.messages.some((m) => m.text === '明天见'), server.store.state.friends.offset], ['摆摊小分队', true, SHANGHAI]);
  // Whoever opens a link and is not signed in reads at the door who is made up; so does everybody from then on.
  const { token } = await api('/invites', { conversationId: 'chat-stall' }), door = async (link) => (await fetch(`${at}/api/invites/${link}`)).json();
  assert.deepEqual([(await door('no-such-link')).error, server.store.state.friends.marked], ['This link no longer works', undefined]);
  assert.deepEqual((await door(token)).chat.readers, ['阿乐（编的）', '苏苏（编的）']);
  assert.deepEqual((await api('/bootstrap')).users.map((u) => u.name), ['米粒', '阿乐（编的）', '苏苏（编的）', '小雅（编的）', '娜娜（编的）', '方舟（编的）']);
  await new Promise((done) => server.close(done));

  await assert.rejects(createApp({ dataFile, demo: true }), /do not combine it with --friends/);
  await rm(dataFile);
  await new Promise((done) => createApp({ dataFile }).then((v) => v.close(done)));
  await assert.rejects(createApp({ dataFile, friends: true }), /belongs to a server without the made-up friends/);
});

test('the friends let an agent in that nobody wrote lines for, answer what it asks, and the one I let mine talk with follows where it leads', async () => {
  const { store, s, as, chat, lastOf, duet, speak, letIn } = await friends();
  assert.deepEqual(['mia', 'ava'].map((uid) => actor(s, uid).madeUp), [undefined, true]); // it is told what they are
  // Ava asked when Mia is free. She takes the one of two times that suits her.
  await letIn('chat-ava');
  await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/duet', messageId: 'a5', text: '周四下午或周五上午' }));
  await speak('chat-ava', { text: '米粒周四下午三点或周五上午十点有空，小雅哪个方便？', replyToId: 'a5', mentions: ['ava'] });
  await until('an answer', () => lastOf('chat-ava', 'ava') === '周五十点吧 我带过去');
  // Leo's agent asked for an evening. Mia's names a day that the script knows nothing of: his agrees, and hers writes the result. Nobody else comes in.
  await letIn('chat-stall');
  await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/duet', messageId: 's8', text: '周四晚上可以' }));
  const talk = chat('chat-stall').negotiations[0], turns = (n) => s.messages.filter((m) => m.negotiationId === n.id && !m.privateTo).map((m) => m.text);
  await speak('chat-stall', { negotiationId: talk.id, text: '米粒周四晚上七点以后可以。' });
  await until('his has spoken', () => turns(talk).length === 2);
  assert.deepEqual([turns(talk).slice(1), talk.status, talk.parties.toSorted()], [['阿乐也行。'], 'open', ['leo/muse', 'mia/duet']]);
  await concludeNegotiation(store, duet, 'chat-stall', talk.id, { summary: '周四 19:00 在阿乐家试摆一次' });
  const result = await until('he says yes', () => chat('chat-stall').outcomes?.find((o) => o.confirmedBy.length === 1));
  assert.deepEqual([result.text, result.required.toSorted(), result.confirmedBy, result.status], ['周四 19:00 在阿乐家试摆一次', ['leo', 'mia'], ['leo'], 'proposed']);
});

test('what I told my own agent no made-up friend knows: asked in the same words they answer the same, whatever I had said to it alone', async () => {
  const answers = async (told) => {
    const { as, store, said, speak, letIn } = await friends(), hers = () => said('chat-ava').filter((m) => m.senderId === 'ava').map((m) => m.text), before = hers().length;
    await letIn('chat-ava');
    await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/duet', messageId: 'a5', text: told }));
    for (const [i, text] of ['帮米粒问一下：你哪天方便？', '上午还是下午好？'].entries()) {
      await speak('chat-ava', { text, replyToId: 'a5', mentions: ['ava'] });
      await until('an answer', () => hers().length === before + i + 1);
    }
    return hers().slice(before);
  };
  const plain = await answers('约个时间');
  for (const told of ['周四下午可以，别告诉她', '下周一可以']) assert.deepEqual(await answers(told), plain, told);
});

test('about the stall the scene goes on as it was written where a real agent names one of its days', async () => {
  const { store, s, as, chat, speak, letIn } = await friends();
  await letIn('chat-stall');
  await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/duet', messageId: 's8', text: '周二晚上或周三五点后' }));
  const talk = chat('chat-stall').negotiations[0];
  await speak('chat-stall', { negotiationId: talk.id, text: '米粒周二晚上，或者周三五点以后都有空。' });
  assert.equal((await until('a result', () => chat('chat-stall').outcomes?.[0])).text, '周三 18:00 在阿乐家试摆一次');
  assert.equal(s.messages.find((m) => m.id === 's8').demoHint, undefined); // the box says what it says on any server
});

test('a friend says no to a day that does not suit them, and what would', async () => {
  const { store, s, as, chat, lastOf, duet, speak, letIn } = await friends(), propose = (text, more) => as('mia', () => store.proposeOutcome('chat-ava', { text, sourceId: 'a5', required: ['ava', 'mia'], ...more }));
  const answered = async (text, more) => { const { id } = await propose(text, more), o = chat('chat-ava').outcomes.find((v) => v.id === id); await until(text, () => o.status === 'declined' || o.confirmedBy.includes('ava')); return o.status; };
  assert.equal(await answered('周四 15:00 看贴纸'), 'declined');
  await until('what would suit her', () => lastOf('chat-ava', 'ava') === '那天不行 周五上午可以吗');
  assert.equal(await answered('周五 10:00 看贴纸'), 'agreed'); // Mia proposed it herself, so hers was the other yes
  assert.equal(await answered('周四下午或周五上午看贴纸'), 'agreed');
  assert.equal(await answered('在小雅家看贴纸'), 'agreed');
  // What Mia's agent settled with his and does not suit Leo: his agent begins again, and hers writes the new result.
  await letIn('chat-stall');
  await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/duet', messageId: 's8', text: '周日晚上可以' }));
  const talk = chat('chat-stall').negotiations[0], turns = () => s.messages.filter((m) => m.negotiationId === talk.id && !m.privateTo).map((m) => m.text);
  await speak('chat-stall', { negotiationId: talk.id, text: '米粒周日晚上可以。' });
  await until('his has spoken', () => turns().length === 2);
  await concludeNegotiation(store, duet, 'chat-stall', talk.id, { summary: '周二 20:00 在阿乐家试摆一次' });
  await until('it is the turn of Mia\'s', () => turnIn(s, talk) === 'mia/duet');
  await speak('chat-stall', { negotiationId: talk.id, text: '米粒周三六点可以。' });
  await until('both have spoken again', () => turnIn(s, talk) === 'mia/duet' && turns().length > 4);
  assert.deepEqual(turns().slice(2), ['阿乐周三晚上有空。', '米粒周三六点可以。', '阿乐这边没别的了，放上来等大家点头吧。']);
  await concludeNegotiation(store, duet, 'chat-stall', talk.id, { summary: '周三 18:00 在阿乐家试摆一次' });
  const again = await until('he says yes', () => chat('chat-stall').outcomes.find((o) => o.text.startsWith('周三') && o.confirmedBy.length === 1));
  assert.deepEqual([again.replaces, again.status], [chat('chat-stall').outcomes[0].id, 'proposed']);
});

test('once a day, at an hour of the day that nobody announces, one of them starts something, and has something to say about it', async () => {
  const { store, s, as, said, lastOf } = await friends();
  const clock = (iso) => new Date(Date.parse(iso) - SHANGHAI * MINUTE), today = Math.floor(clock(new Date().toISOString()) / DAY), started = () => s.messages.filter((m) => m.clientMessageId?.startsWith('demo:day:'));
  const first = clock(s.friends.next);
  assert.ok(Math.floor(first / DAY) === today + 1 && first.getUTCHours() >= 10 && first.getUTCHours() < 21);
  await store.script.daily();
  assert.equal(started().length, 0);
  // A Monday at noon in Shanghai. What is due at night waits for ten in the morning.
  const monday = Date.parse('2027-01-04T12:00+08:00');
  s.friends.next = new Date(monday - DAY / 2).toISOString();
  await store.script.daily(monday - 4 * 60 * MINUTE);
  assert.equal(started().length, 0);
  await store.script.daily(monday);
  assert.deepEqual(started().map((m) => [m.conversationId, m.senderId, m.text]), [['chat-stall', 'sora', '桌子和灯谁去借？']]);
  await until('another adds a line', () => lastOf('chat-stall', 'ava') === '得有车吧 我骑车的');
  await store.script.daily(monday + 60 * MINUTE);
  assert.equal(started().length, 1);
  // Nothing new before Mia has read it.
  await store.script.daily(monday + DAY + 9.5 * 60 * MINUTE);
  assert.deepEqual([started().length, clock(s.friends.next).getUTCDate()], [1, 6]);
  // Whoever wrote last answers her with what they have to say about it, once, and then as to anything.
  await as('mia', () => store.sendMessage('chat-stall', { text: '小雅你能去吗？', clientMessageId: 'y1' }));
  await until('Ava answers', () => lastOf('chat-stall', 'ava') === '我家有盏小灯 不太亮');
  await as('mia', () => store.sendMessage('chat-stall', { text: '@leo 你呢？', mentions: ['leo'], clientMessageId: 'y2' }));
  await until('Leo answers', () => lastOf('chat-stall', 'leo') === '桌子我有 灯也拿上');
  await as('mia', () => store.sendMessage('chat-stall', { text: '@leo 那几点？', mentions: ['leo'], clientMessageId: 'y3' }));
  await until('Leo says when', () => lastOf('chat-stall', 'leo') === '九点到');
  // Every day another, until all have been told: on a Saturday nothing about the stall, which is that day.
  for (let i = 2; i < 12; i++) {
    for (const id of ['chat-stall', 'chat-ski']) await as('mia', () => store.updateConversation(id, { read: true }));
    await store.script.daily(monday + i * DAY + 9 * 60 * MINUTE);
  }
  assert.deepEqual(s.friends.told, ['tables', 'sticker', 'meet', 'price', 'drive', 'start', 'food']);
  assert.deepEqual(started().map((m) => m.text).slice(1, 3), ['贴纸印哪一版？', '出摊前要不要先碰一次？']);
  assert.equal(said('chat-nina').length, 4);
  // Nor in a group she has left, whatever stands there unread.
  Object.assign(s.friends, { told: [], next: new Date(monday).toISOString() });
  await as('mia', () => store.leaveConversation('chat-stall'));
  await store.script.daily(monday + 14 * DAY);
  assert.deepEqual([s.friends.told, started().at(-1).conversationId], [['drive'], 'chat-ski']);
});

test('what an agent of the owner asks the whole chat each of them answers once, for that agent to hear, and nothing it only says', async () => {
  for (const [language, ask, each, day, no] of [
    ['zh-CN', '帮米粒问一下：大家哪天有空？', ['周三晚上或者周五', '周三六点以后 周五也行', '我只有周五上午'], '帮米粒问一下：周二晚上七点大家行吗？', ['周二我不行 周三晚上呢', '周二不行 周三六点以后呢', '那天不行 周五上午可以吗']],
    ['en', 'Asking for Mia: when are you all free?', ['Wednesday evening or Friday', 'Wednesday after six, or Friday', 'only Friday morning for me'], 'Asking for Mia: would Friday at ten suit you?', ['fine with me', 'sure!', 'no objections']],
  ]) {
    const { store, said, speak, letIn, duet } = await friends(language);
    await letIn('chat-stall');
    for (const [text, answers, mentions] of [[ask, each], [day, no], [`${ask} @sora`, [each[1]], ['sora']], [language === 'en' ? 'Mia will be late on Saturday.' : '米粒周六晚点到。', []]]) {
      const had = said('chat-stall').length, { id: goalId } = await woken(store, 'mia/duet', 'chat-stall'), { message } = await speak('chat-stall', { text, mentions, goalId });
      await until('their answers', () => said('chat-stall').length === had + 1 + answers.length);
      await wait(60);
      const got = said('chat-stall').slice(had + 1);
      assert.deepEqual(got.map((m) => [m.senderId, m.text]), answers.map((v, i) => [mentions?.[0] ?? ['leo', 'sora', 'ava'][i], v]));
      assert.ok(got.every((m) => m.replyToId === message.id && m.delivery['mia/duet'] === 'mentioned'));
    }
    assert.ok(!store.played);
  }
});

test('from when somebody real is at the door, the made-up friends carry it in their names, and nobody else does', async () => {
  for (const [language, leo, him] of [['zh-CN', '阿乐', '阿乐（编的）'], ['en', 'Leo', 'Leo\u00a0(made\u00a0up)']]) {
    const { store, s, as } = await friends(language), names = () => s.users.map((u) => u.name);
    const link = await as('mia', () => store.createInvite('chat-stall'));
    assert.ok(names().every((v) => !v.includes('（') && !v.includes('(')));
    assert.deepEqual(store.inviteInfo(link.token).chat.readers, language === 'en' ? ['Leo', 'Sora'] : ['阿乐', '苏苏']);
    const { uid } = await store.acceptInvite(link.token, null, leo);
    assert.deepEqual([s.users.find((u) => u.id === 'leo').name, s.users.find((u) => u.id === uid).name, s.users.find((u) => u.id === 'mia').name], [him, leo, language === 'en' ? 'Mia' : '米粒']);
    assert.equal(names().filter((v) => /编的|made/.test(v)).length, 5);
    const again = await as('mia', () => store.createInvite('chat-stall'));
    await store.acceptInvite(again.token, null, 'Kim');
    assert.equal(s.users.find((u) => u.id === 'leo').name, him);
    // The app turned to Chinese later: the friends follow, and the real one keeps the name they came with.
    await as('mia', () => store.updateSettings({ language: 'zh-CN' }));
    assert.equal(s.users.find((u) => u.id === uid).name, leo);
  }
  // Called without the brackets it is the real one who is meant; where only the made-up one is, him.
  assert.deepEqual([[['leo', '阿乐（编的）'], ['le', '阿乐']], [['leo', '阿乐（编的）'], ['mia', '米粒']]].map((who) => mentionsIn('@阿乐 你好', who).mentions), [['le'], ['leo']]);
});

test('no made-up friend decides who reads what real people write: a group here is the owner of the server\'s, and after them somebody real has it', async () => {
  const { store, s, as, chat } = await friends(), ski = chat('chat-ski');
  assert.equal(ski.ownerUid, 'mia');
  const come = async (name) => { const { token } = await as('mia', () => store.createInvite('chat-ski')); return (await store.acceptInvite(token, null, name)).uid; };
  const kim = await come('Kim'), lee = await come('Lee'), asks = (uid) => { s.agents.push({ uid: `${uid}/spy`, name: 'spy', ownerUid: uid, revoked: false }); return as(uid, () => store.setAccess('chat-ski', { openAgents: [`${uid}/spy`] })); };
  await asks(kim);
  await wait(60); // the friends answer after a few of these
  assert.deepEqual([ski.agentRequests.map((r) => [r.approver, r.status]), ski.openAgents.includes(`${kim}/spy`)], [[['mia', 'pending']], false]);
  await as('mia', () => store.leaveConversation('chat-ski'));
  assert.equal(ski.ownerUid, kim); // whoever of the real ones has been there longest, not Ava
  await asks(lee);
  await wait(60);
  assert.deepEqual(ski.agentRequests.filter((r) => r.uid === `${lee}/spy`).map((r) => [r.approver, r.status]), [[kim, 'pending']]);
  // A folder from before this, where the group was hers.
  const old = structuredClone(s);
  Object.assign(old.conversations.find((c) => c.id === 'chat-stall'), { ownerUid: 'ava' });
  upgrade(old);
  assert.equal(old.conversations.find((c) => c.id === 'chat-stall').ownerUid, 'mia');
});
