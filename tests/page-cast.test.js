// The page without a server: the viewer's own Claude plays everyone else, through the tools any agent has. Here rules stand in for it.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import { createApp } from '../server.js';
import { manageAgent } from '../src/agents.js';
import { standIn } from '../src/mcp.js';
import { speakChinese } from '../src/demo.js';
import { Store as Weyuna } from '../src/store.js';
import { asThePage, Store, talkOn } from './world.js';

const Friends = asThePage(Weyuna);

register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.replace(/^weyuna\\//, '${new URL('..', import.meta.url)}'), c);`)}`);
const { enter, KNOWN } = await import('../PROJECT-SUPPORT/PAGE/cast.js');

async function stage(t, answer) {
  const store = new Store({}), prompts = [], told = [];
  await createApp({ demo: true, store });
  const leave = await enter(store, { json: async (prompt) => { prompts.push(prompt); return answer(prompt); } }, { known: (uid) => KNOWN[uid], tell: (v) => told.push(v) });
  t.after(leave);
  await talkOn(store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' });
  const talk = () => store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.topicId === 'm-trip-pay');
  for (let i = 0; i < 100 && talk().status === 'open'; i += 1) await new Promise((r) => setTimeout(r, 20));
  return { store, prompts, told, talk: talk(), leave };
}

test('two agents settle what somebody asked, and neither is told what the other knows', async (t) => {
  const { store, prompts, talk } = await stage(t, (p) => (p.startsWith('You are dots') && p.split('<talk')[1].includes('\nLeo Martin\'s agent muse: ') ? { do: 'settle', text: 'Mia pays €120 on Thursday.' } : { do: 'turn', text: 'Thursday?' }));
  assert.equal(talk.status, 'concluded');
  const [result] = store.state.conversations.find((c) => c.id === 'chat-trip').outcomes.filter((o) => o.text === 'Mia pays €120 on Thursday.');
  assert.equal(result.status, 'proposed'); // the people still say yes
  const [dots, muse] = ['dots', 'muse'].map((name) => prompts.filter((p) => p.startsWith(`You are ${name}`)));
  assert.ok(dots.length && muse.length);
  assert.ok(dots.every((p) => p.includes(KNOWN.mia) && !p.includes(KNOWN.leo)) && muse.every((p) => p.includes(KNOWN.leo) && !p.includes(KNOWN.mia)));
});

test('without an answer from Claude the request comes back, and leaving brings the script back', async (t) => {
  const { store, told, talk, leave } = await stage(t, () => { throw { code: 'rate_limited' }; });
  assert.notEqual(talk.status, 'open');
  for (let i = 0; i < 100 && !told.some((v) => v.error); i += 1) await new Promise((r) => setTimeout(r, 5)); // the page hears of it a moment after the talk is over
  assert.ok(told.some((v) => v.error === 'rate_limited'));
  await leave();
  assert.equal(store.played, false);
  assert.ok(store.state.agents.filter((a) => !a.revoked).every((a) => a.demo));
});

test('agents that never agree are stopped', async (t) => {
  const { prompts, talk } = await stage(t, () => ({ do: 'turn', text: 'And another thing.' }));
  assert.notEqual(talk.status, 'open');
  assert.ok(prompts.length <= 14, `${prompts.length} calls`);
});

test('among the demo\'s friends: three agents find a time, a sentence for Mia stays with her until she sends it, and Ava answers it', async (t) => {
  const store = new Friends({ replyDelay: 2 }), prompts = [], s = store.state, as = (uid, work) => store.requestUser.run(uid, work);
  const until = async (what, done) => { for (let i = 0; i < 500; i++) { const v = done(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`Waited in vain: ${what}`); };
  await createApp({ demo: true, store });
  await speakChinese(store);
  store.connections.set('mia', 1); // she is there, so nobody answers for her
  t.after(await enter(store, { json: async (prompt) => {
    prompts.push(prompt);
    await new Promise((r) => setTimeout(r, 10)); // Claude takes a moment, in which duet joins
    if (prompt.startsWith('You play')) return { text: '周五十点吧' };
    if (prompt.includes('"do":"draft"')) return { do: 'draft', text: '周四三点或者周五十点 你哪个方便', from: '时间是你告诉过 dots 的。' };
    return prompt.startsWith('You are muse') ? { do: 'settle', text: '周三 18:00 在阿乐家试摆一次' } : { do: 'turn', text: '周三六点以后可以。' };
  } }, { known: (uid) => KNOWN[uid], tell() {} }));
  const chat = (id) => s.conversations.find((c) => c.id === id), last = (id) => s.messages.findLast((m) => m.conversationId === id && !m.privateTo);
  await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/dots', messageId: 's8', text: '周二晚上或周三五点后' }));
  const o = await until('everyone else said yes', () => { const v = chat('chat-stall').outcomes?.[0]; return v?.confirmedBy.length === 2 && v; });
  assert.deepEqual([o.text, o.required, o.status], ['周三 18:00 在阿乐家试摆一次', ['leo', 'mia', 'sora'], 'proposed']);
  assert.ok(prompts.some((p) => p.startsWith('You are duet') && p.includes(KNOWN.sora) && !p.includes(KNOWN.mia) && !p.includes(KNOWN.leo)));
  // What stands under 关于我 in the app is told to her own agent, and to no other.
  const about = s.agents.find((a) => a.uid === 'mia/dots').mayShare, told = (who) => [...new Set(prompts.filter((p) => p.startsWith(`You are ${who}`)).map((p) => p.includes(about)))];
  assert.deepEqual([told('dots'), told('muse')], [[true], [false]]);

  const goal = await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', messageId: 'a5', text: '帮我想想怎么回', alone: true }));
  const draft = await until('a sentence for Mia', () => s.messages.find((m) => m.replyToId === goal.id && m.privateTo === 'mia'));
  assert.deepEqual([draft.draft, draft.knownFrom, last('chat-ava').id], [true, '时间是你告诉过 dots 的。', 'a5']); // nobody else has seen it
  await as('mia', () => store.sendMessage('chat-ava', { text: draft.text }));
  await until('an answer from Ava', () => last('chat-ava').text === '周五十点吧');
  // Her own words, for her to send: a sentence for her box, or an answer where they only ask dots something.
  const mine = await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '跟她说我晚点到', alone: true, ownerSends: true }));
  assert.equal((await until('a sentence of her own words', () => s.messages.find((m) => m.replyToId === mine.id))).draft, true);
  assert.match(prompts.at(-1), /asks you privately: "跟她说我晚点到"\nIf that is something to say to somebody, 米粒 says it[^]*"do":"draft"[^]*"do":"note"/);
  // On Ava's own phone somebody types as her; that is hers, and Mia, who is no made-up person, answers herself.
  const calls = prompts.length;
  await as('ava', () => store.sendMessage('chat-ava', { text: '我带过去' }));
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual([last('chat-ava').text, prompts.length], ['我带过去', calls]);
});

test('what dots asks the chat each friend answers once, having read the one before, and dots brings what they said', async (t) => {
  for (const [question, typedByAva] of [['帮米粒问一下：周六谁带什么？@阿乐 桌子你有吧 @苏苏 蜡烛够不够 @小雅 贴纸来得及吗'], ['帮米粒问一下：周六大家带什么？', '贴纸我带']]) {
    const store = new Friends({ replyDelay: 2, saidYes: true }), prompts = [], s = store.state, as = (uid, work) => store.requestUser.run(uid, work);
    const until = async (what, done) => { for (let i = 0; i < 500; i++) { const v = done(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`Waited in vain: ${what}`); };
    await createApp({ demo: true, store });
    await speakChinese(store);
    store.connections.set('mia', 1);
    const LINES = { 阿乐: '桌子有 灯也拿上', 苏苏: '30 个够了', 小雅: '来得及' };
    t.after(await enter(store, { json: async (prompt) => {
      prompts.push(prompt);
      await new Promise((r) => setTimeout(r, 10));
      const who = prompt.match(/^You play (\S+),/)?.[1];
      if (who) return { text: LINES[who] };
      if (!prompt.includes('What they answered:')) return { do: 'ask', text: question };
      return { do: 'list', text: `周六带什么\n${prompt.includes('桌子我来带吧') ? '阿乐：灯\n米粒：桌子' : '阿乐：桌子、灯'}\n苏苏：蜡烛\n小雅：贴纸` };
    } }, { known: (uid) => KNOWN[uid], tell() {} }));
    const c = s.conversations.find((v) => v.id === 'chat-stall'), start = c.lastSeq, result = (but) => until('a result for Mia first', () => c.outcomes?.find((o) => o.heldFor === 'mia' && o.status === 'proposed' && o.id !== but));
    const said = () => s.messages.filter((m) => m.conversationId === c.id && m.seq > start && !m.privateTo && !m.negotiationId);
    const goal = await as('mia', () => store.giveGoal(c.id, { agentUid: 'mia/dots', text: '周六谁带什么，帮我问齐' }));
    if (typedByAva) {
      await until('the question', () => said().length);
      await as('ava', () => store.sendMessage(c.id, { text: typedByAva, replyToId: said()[0].id, linked: true })); // under the strip in her box
    }
    const first = await result(), [asked, ...answers] = said();
    assert.deepEqual([asked.senderId, asked.mentions, asked.text.includes('@leo')], ['mia/dots', ['leo', 'sora', 'ava'], !typedByAva]);
    assert.deepEqual(Object.fromEntries(answers.map((m) => [m.senderId, m.text])), { leo: LINES['阿乐'], sora: LINES['苏苏'], ava: typedByAva ?? LINES['小雅'] });
    // One for the goal, one for each friend, and one for the list where each was asked something of their own. Else it holds what they typed, which nobody has to write.
    // Each goes to dots, linked to what it asked.
    assert.deepEqual([answers.length, answers.every((m) => m.replyToId === asked.id), prompts.length], [3, true, typedByAva ? 3 : 5]);
    assert.ok(prompts.find((p) => p.startsWith('You play 苏苏')).includes('阿乐: 桌子有 灯也拿上') && !prompts.some((p) => /@(leo|sora|ava|mia)\b/.test(p)));
    if (!typedByAva) assert.ok(prompts.at(-1).includes(goal.text) && prompts.at(-1).includes('小雅: '));
    const { assist } = s.messages.find((m) => m.id === goal.id); // its card says whom it asked: no note says it twice
    assert.deepEqual([assist.targetId, assist.asked, s.messages.some((m) => m.replyToId === goal.id)], [asked.id, ['leo', 'sora', 'ava'], false]);
    assert.deepEqual(first.typed, typedByAva ? Object.fromEntries(answers.map((m) => [m.senderId, m.id])) : undefined); // only where the list quotes them it is their yes
    assert.deepEqual([first.text, first.sourceId, first.required.toSorted()], [typedByAva ? '周六大家带什么？\n阿乐：桌子有 灯也拿上\n苏苏：30 个够了\n小雅：贴纸我带' : '周六带什么\n阿乐：桌子、灯\n苏苏：蜡烛\n小雅：贴纸', asked.id, ['ava', 'leo', 'mia', 'sora']]);
    // Mia wants it otherwise, and it comes back so.
    await as('mia', () => store.respondOutcome(c.id, first.id, { action: 'decline', text: '桌子我来带吧' }));
    const second = await result(first.id);
    assert.deepEqual([second.text, second.sourceId, said().length], ['周六带什么\n阿乐：灯\n米粒：桌子\n苏苏：蜡烛\n小雅：贴纸', asked.id, 4]);
    await as('mia', () => store.respondOutcome(c.id, second.id, { action: 'confirm' }));
    await until('everyone\'s yes', () => second.status === 'agreed');
  }
});

test('a question Mia asked the group herself: dots reads it, asks only whoever has yet to answer, with what she adds, and brings one list', async (t) => {
  const store = new Friends({ replyDelay: 2 }), prompts = [], s = store.state, as = (uid, work) => store.requestUser.run(uid, work), LINES = { 阿乐: '桌子有 灯也拿上', 苏苏: '蜡烛和袋子', 小雅: '贴纸' };
  const until = async (what, done) => { for (let i = 0; i < 500; i++) { const v = done(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`Waited in vain: ${what}`); };
  await createApp({ demo: true, store });
  await speakChinese(store);
  store.connections.set('mia', 1);
  t.after(await enter(store, { json: async (prompt) => {
    prompts.push(prompt);
    await new Promise((r) => setTimeout(r, 10));
    const who = prompt.match(/^You play (\S+),/)?.[1];
    const last = prompt.match(/wrote last to \S+: "(.*?)"/s)?.[1];
    if (who) return { text: last.includes('几点到？') ? '九点到' : last.includes('相机') ? '相机我带' : LINES[who] };
    if (prompt.includes('Nothing yet from') && !prompt.includes('What they answered:')) return { do: 'ask', text: '帮米粒问一下：@阿乐 @小雅 周六带什么？有没有车？' };
    return { do: 'list', text: `周六带什么\n${prompt.includes('桌子我来带吧') ? '阿乐：灯\n米粒：桌布、桌子' : '阿乐：桌子、灯\n米粒：桌布'}\n苏苏：蜡烛、袋子\n小雅：贴纸` };
  } }, { known: (uid) => KNOWN[uid], tell() {} }));
  const c = s.conversations.find((v) => v.id === 'chat-stall'), start = c.lastSeq, said = () => s.messages.filter((m) => m.conversationId === c.id && m.seq > start && !m.privateTo && !m.negotiationId);
  const list = (but) => until('a list for Mia first', () => c.outcomes?.find((o) => o.heldFor === 'mia' && o.status === 'proposed' && o.id !== but)), give = (messageId, text = '') => as('mia', () => store.giveGoal(c.id, { agentUid: 'mia/dots', messageId, along: store.goesAlong(c.id, 'mia/dots', messageId).question.along, text, until: new Date(Date.now() + 5 * 36e5).toISOString() }));
  const question = await as('mia', () => store.sendMessage(c.id, { text: '周六谁带什么？' }));
  await until('one friend to answer by themselves', () => said().length === 2);
  await give(question.id, '有没有车');
  const first = await list(), [, sora, asked, ...answers] = said(), ask = prompts.find((p) => p.includes('Nothing yet from'));
  assert.ok(ask.includes('米粒 asked in the chat: "周六谁带什么？"') && ask.includes('for you alone: "有没有车"') && ask.includes('Nothing yet from 阿乐, 小雅.'));
  assert.deepEqual([sora.senderId, asked.senderId, asked.replyToId, asked.mentions, asked.text], ['sora', 'mia/dots', question.id, ['leo', 'ava'], '帮米粒问一下：@leo @ava 周六带什么？有没有车？']);
  assert.deepEqual([answers.map((m) => m.senderId), answers.every((m) => m.replyToId === asked.id), prompts.length], [['leo', 'ava'], true, 5]); // one for each friend, one to ask, one for the list
  assert.ok(['苏苏: 蜡烛和袋子', '阿乐: 桌子有 灯也拿上', '小雅: 贴纸'].every((v) => prompts.at(-1).split('What they answered:')[1].includes(v)) && !prompts.at(-1).includes('Nothing yet from'));
  assert.deepEqual([first.sourceId, first.required.toSorted()], [question.id, ['ava', 'leo', 'mia', 'sora']]);
  // Wanted otherwise, it comes back so without another question, and once it is sent everybody says yes.
  await as('mia', () => store.respondOutcome(c.id, first.id, { action: 'decline', text: '桌子我来带吧' }));
  const second = await list(first.id);
  assert.deepEqual([second.text.split('\n').slice(1, 3), said().length, prompts.length], [['阿乐：灯', '米粒：桌布、桌子'], 5, 6]);
  await as('mia', () => store.respondOutcome(c.id, second.id, { action: 'confirm' }));
  await until('everyone\'s yes', () => second.status === 'agreed');
  // Everybody has answered before she taps: nobody is asked.
  const other = await as('mia', () => store.sendMessage(c.id, { text: '几点到？' }));
  await until('one friend', () => said().length === 7);
  for (const uid of ['leo', 'sora']) await as(uid, () => store.sendMessage(c.id, { text: '九点' }));
  await give(other.id);
  assert.equal((await list(second.id)).sourceId, other.id);
  assert.ok(!said().some((m) => m.senderId === 'mia/dots' && m.seq > other.seq));
  // Nothing to add, and two are silent: the app reminds them in her words, no Claude has to, and the list quotes what they answered.
  const third = await as('mia', () => store.sendMessage(c.id, { text: '谁带相机？' })), had = said().length, asks = prompts.length;
  await until('one friend', () => said().length === had + 1);
  await give(third.id);
  const quoted = await until('the list', () => c.outcomes?.find((o) => o.sourceId === third.id)), reminder = said().find((m) => m.reminds);
  assert.deepEqual([reminder.senderId, reminder.replyToId, reminder.mentions.length, reminder.text.includes('谁带相机')], ['mia/dots', third.id, 2, true]);
  assert.deepEqual([quoted.text.split('\n').length, /还没说/.test(quoted.text), prompts.slice(asks).every((p) => p.startsWith('You play'))], [4, false, true]);
});

test('Mia answers what muse asked the group, Sora does too, and muse puts up a time for them; what she says to her friends it does not hear', async (t) => {
  for (const [text, comes, under] of [['周三晚上可以', '周三 18:00 在阿乐家试摆一次', true], ['哈哈', undefined, true], ['周三晚上可以', undefined, false], ['苏苏，周三去看电影吗', undefined, false]]) {
    const store = new Friends({ replyDelay: 2 }), prompts = [], s = store.state, c = s.conversations.find((v) => v.id === 'chat-stall');
    await createApp({ demo: true, store });
    await speakChinese(store);
    store.connections.set('mia', 1);
    const leave = await enter(store, { json: async (prompt) => {
      prompts.push(prompt);
      return prompt.startsWith('You play') ? { text: comes ? '周三六点以后可以' : '哈哈哈' } : prompt.startsWith('You are muse') && comes && prompt.includes(`What they answered:\n米粒: ${text}\n苏苏: 周三六点以后可以`) ? { do: 'list', text: comes } : { do: 'pass' };
    } }, { known: (uid) => KNOWN[uid], tell() {} });
    t.after(leave);
    // Under the strip in her box, or without it, once she has tapped that away: then a friend answers her, whom she names if she names one, and no agent is asked anything.
    await store.requestUser.run('mia', () => store.sendMessage('chat-stall', { text, ...(under && { replyToId: 's8', linked: true }) }));
    for (let i = 0; i < 200 && !(comes ? c.outcomes?.[0]?.confirmedBy.length === 2 : prompts.length === (comes ? 2 : 1)); i++) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual([c.outcomes?.map((o) => [o.text, o.proposedBy, o.sourceId, o.required.toSorted().join()]), prompts.length], [comes && [[comes, 'leo/muse', 's8', 'leo,mia,sora']], comes ? 2 : 1], text); // a laugh under the strip is no answer, and muse does not hear it
    assert.match(prompts[0], /^You play 苏苏,/);
  }
});

test('before it tells anybody why, dots asks Mia alone, with answers to tap, and goes on with the one she taps', async (t) => {
  const store = new Friends({ replyDelay: 2 }), prompts = [], s = store.state, as = (uid, work) => store.requestUser.run(uid, work);
  const until = async (what, done) => { for (let i = 0; i < 500; i++) { const v = done(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`Waited in vain: ${what}`); };
  await createApp({ demo: true, store });
  await speakChinese(store);
  store.connections.set('mia', 1);
  t.after(await enter(store, { json: async (prompt) => {
    prompts.push(prompt);
    if (prompt.startsWith('You play')) return { text: '没事吧' };
    if (prompt.includes('answered you about')) return { do: 'propose', text: '周五 10:00 看贴纸' };
    return prompt.includes('"别说，接着约"') ? { do: 'say', text: '帮米粒问一下：周四下午三点，行吗？' } : { do: 'check', text: '周三去医院，可以告诉小雅吗？', answers: ['别说，接着约', '可以说', 7] };
  } }, { known: (uid) => KNOWN[uid], tell() {} }));
  const start = s.messages.length, written = (of) => s.messages.slice(start).filter((m) => m.conversationId === 'chat-ava' && of(m)), give = (messageId, text) => as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', messageId, text }));
  await give('a5', '跟她说我周三来不了，解释一下为什么');
  const note = await until('its question', () => written((m) => m.answers)[0]);
  assert.deepEqual([note.privateTo, note.answers, written((m) => !m.privateTo).length], ['mia', ['别说，接着约', '可以说'], 0]);
  await give(note.id, note.answers[0]);
  const [card] = await until('the result', () => s.conversations.find((c) => c.id === 'chat-ava').outcomes), day = new Date(card.due);
  assert.deepEqual([day.getDay(), day.getHours(), day > new Date()], [5, 10, true]); // 周五 10:00, the next there is: its day is on the card
  assert.deepEqual(written((m) => !m.privateTo).map((m) => m.text), ['帮米粒问一下：周四下午三点，行吗？', '没事吧']);
  assert.equal(prompts.length, 4);
});

test('handed a card that waits for Mia, dots is told that card, and not the line it stands on', async (t) => {
  const store = new Friends({ replyDelay: 2, typedYes: true }), prompts = [], s = store.state, as = (uid, work) => store.requestUser.run(uid, work);
  await createApp({ demo: true, store });
  await speakChinese(store);
  store.connections.set('mia', 1);
  t.after(await enter(store, { json: async (prompt) => { prompts.push(prompt); return { do: 'say', text: '帮米粒问一下：周三晚上七点，行吗？' }; } }, { known: (uid) => KNOWN[uid], tell() {} }));
  const c = s.conversations.find((v) => v.id === 'chat-stall'), line = s.messages.find((m) => m.id === 's6');
  const card = await as('leo', () => store.proposeOutcome(c.id, { text: '周四 18:00 在阿乐家试摆一次', sourceId: line.id, people: ['mia'] }));
  await as('mia', () => store.respondOutcome(c.id, card.id, { action: 'decline', text: '周三晚上七点', agentUid: 'mia/dots' }));
  for (let i = 0; i < 200 && !s.messages.some((m) => m.senderId === 'mia/dots' && m.replyToId === line.id); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(s.messages.findLast((m) => m.senderId === 'mia/dots').text, '帮米粒问一下：周三晚上七点，行吗？'); // it asks under that line all the same
  const [told] = prompts.filter((p) => p.startsWith('You are dots'));
  assert.ok(told.includes(card.text) && told.includes('"周三晚上七点"') && !told.includes(line.text), told);
});

test('an agent that was removed and comes back as a stand-in has its script again, while Claude plays the others', async (t) => {
  const store = new Friends({ replyDelay: 2 }), prompts = [], as = (work) => store.requestUser.run('mia', work);
  await createApp({ demo: true, store });
  t.after(await enter(store, { json: async (prompt) => { prompts.push(prompt); return { do: 'note', text: 'From Claude.' }; } }, { known: (uid) => KNOWN[uid], tell() {} }));
  await manageAgent(store, 'mia', { action: 'revoke', uid: 'mia/dots' });
  await standIn(store, 'mia', 'dots');
  await new Promise((r) => setTimeout(r, 2)); // what it is given in the very moment in which it came back is not told from what was before
  const goal = await as(() => store.giveGoal('chat-stall', { agentUid: 'mia/dots', text: 'Which band plays tonight', alone: true }));
  const answers = () => store.state.messages.filter((m) => m.replyToId === goal.id);
  for (let i = 0; i < 200 && !answers().length; i++) await new Promise((r) => setTimeout(r, 5));
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual([answers().length, /^I can't do this one/.test(answers()[0].text), prompts.length], [1, true, 0]);
});
