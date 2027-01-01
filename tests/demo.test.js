// The demo's own world: what it looks like to Mia, whom it opens as, and what its script does. The scenes are in PROJECT-SUPPORT/BOARD/SCENES.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DOING, demoNote, seed, speakChinese, stepsDone, whenTold } from '../src/demo.js';
import { standIn } from '../src/mcp.js';
import { agentSend, manageAgent, mayRead } from '../src/agents.js';
import { Store as Weyuna } from '../src/store.js';
import { onMyClock, remindAt } from '../public/chat-view.js';
import { asThePage, itIs } from './world.js';

const Store = asThePage(Weyuna);

itIs('2027-01-04T10:00'); // a Monday: every day the story names lies ahead in this week

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// For a test in which it matters who is quicker, dots or the friends: at 2 ms for a second of the demo a computer that stands still for 15 ms has lost
// seven seconds, and the list is put up before they have answered.
const UNHURRIED = 20;

async function demo({ chinese = false, replyDelay = 2, ...more } = {}) {
  const store = new Store({ replyDelay, ...more }), as = (uid, work) => store.requestUser.run(uid, work);
  if (chinese) await speakChinese(store);
  const chat = (id) => store.state.conversations.find((c) => c.id === id);
  const said = (id) => store.state.messages.filter((m) => m.conversationId === id && !m.privateTo && !m.negotiationId).map((m) => [m.senderId, m.text]);
  const until = async (what, done) => { for (let i = 0; i < 1000; i++) { const v = done(); if (v) return v; await wait(3); } assert.fail(`Waited in vain: ${what}`); };
  // As the page gives it: with a question of her own go the lines that her box said go along (`along`).
  const give = (id, input) => as('mia', () => store.giveGoal(id, { agentUid: 'mia/dots', ...input, ...(input.messageId && { along: store.goesAlong(id, 'mia/dots', input.messageId).question?.along }) }));
  const goal = (id, messageId, text, more) => give(id, { messageId, text, ...more });
  const answer = (given) => until('an answer for Mia alone', () => store.state.messages.find((m) => m.replyToId === given.id && m.privateTo === 'mia'));
  // The result that only Mia has yet.
  const first = (id, text) => until('a result for Mia first', () => chat(id).outcomes?.find((o) => o.heldFor === 'mia' && o.status === 'proposed' && (!text || o.text === text)));
  // The result that waits for Mia last, everyone else having said yes.
  const waiting = (id, number = 0) => until('a result', () => { const o = chat(id).outcomes?.[number]; return o?.confirmedBy.length === o?.required.length - 1 && o; });
  // What an agent asked stands in the box of whom it asked, and what they send there is linked to it.
  const strip = (id) => ({ replyToId: store.state.messages.findLast((m) => m.conversationId === id && m.senderId.includes('/') && !m.privateTo && !m.negotiationId).id, linked: true });
  return { store, as, chat, said, until, give, goal, answer, first, waiting, strip, s: store.state };
}

test('a goal the demo begins with has a time by which its owner hears of it: without one the chat it stands in cannot be drawn', () => {
  const goals = seed().messages.filter((m) => m.assist);
  assert.deepEqual(goals.map((m) => [m.privateTo, Date.parse(m.assist.deadline) > Date.now()]), [['leo', true]]);
});

test('Mia finds six chats among friends, with what waits for her, who has read what, and a birthday the one concerned knows nothing of', async () => {
  const { store } = await demo({ replyDelay: 1e6 }), of = (uid) => store.snapshot(uid);
  const mia = of('mia'), last = (c) => mia.messages.filter((m) => m.conversationId === c.id).at(-1).createdAt;
  assert.deepEqual([...mia.conversations].sort((a, b) => last(b).localeCompare(last(a))).map((c) => [c.title, c.memberIds.length, c.unread, c.muted]),
    [['Stall crew', 4, 1, false], ['Ava', 2, 2, false], ['Nina', 2, 0, false], ['Leo', 2, 2, false], ["Nina's birthday (shh)", 5, 0, false], ['Ski weekend', 4, 0, true]]);
  assert.deepEqual(of('ava').conversations.map((c) => [c.id, c.unread, c.muted]), [['chat-stall', 1, false], ['chat-ava', 0, false], ['chat-birthday', 0, false], ['chat-ski', 3, false]]);
  assert.deepEqual(of('nina').conversations.map((c) => c.id), ['chat-nina']);
  assert.ok(!JSON.stringify(of('nina')).includes('birthday'));
  assert.ok(store.state.messages.filter((m) => m.assist?.kind === 'goal').every((m) => Date.parse(m.assist.deadline) > Date.now()), 'Leo\'s card says when they hear');
  // Beside what Mia wrote: read by everybody, or by nobody yet.
  const readers = (id) => { const m = mia.messages.find((v) => v.id === id), c = mia.conversations.find((v) => v.id === m.conversationId); return c.memberIds.filter((uid) => uid !== 'mia' && c.reads[uid] >= m.seq); };
  assert.deepEqual(['s4', 'a2', 'n4', 'b8'].map(readers), [['leo', 'sora', 'ava'], ['ava'], [], ['noah', 'leo', 'sora', 'ava']]);
  // Of all that was said the agents have one line: what dots answered in the night. What they know besides, each person has told their own.
  assert.deepEqual(Object.entries(store.state.given).flatMap(([uid, lines]) => Object.entries(lines).map((v) => [uid, ...v])), [['mia/dots', 'l4', 'away']]);
  assert.deepEqual(['mia', 'leo', 'sora'].map((uid) => of(uid).agents.filter((a) => a.mayShare).map((a) => a.uid)), [['mia/dots'], ['leo/muse'], ['sora/duet']]);
  // Leo's agent has waited for twenty minutes, so it cannot be that hers would answer after ten: it is Mia who answers.
  assert.equal(mia.settings.agentTalks, 'ask');
  // The three that can be connected, each its person's one: that the others have one is no secret in a chat of theirs.
  assert.deepEqual(mia.agents.map((a) => [a.uid, a.comes ?? false]), [['mia/dots', false], ['leo/muse', true], ['sora/duet', true]]);
  // Each step of the guide leads whoever it is for into a chat of theirs.
  const steps = [...(await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).matchAll(/\{ as: '(\w+)', chat: '([\w-]+)', title: /g)];
  assert.ok(steps.length >= 3 && steps.every(([, uid, chat]) => of(uid).conversations.some((c) => c.id === chat)));
});

test('on whatever day and at whatever hour the demo is opened its story lies ahead: every card has a date on its day of the week, and no hour of it has passed', async () => {
  const monday = '2027-01-04T10:00', WEEK = '日一二三四五六', on = (due) => `周${WEEK[new Date(due).getDay()]}`, dayOf = (iso) => new Date(iso).setHours(0, 0, 0, 0);
  try {
    for (const day of ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-31', '2027-01-01', '2027-01-03']) for (const hour of ['08:30', '16:35', '22:10']) {
      const now = `${day}T${hour}`;
      itIs(now);
      const { store, as, chat, goal, answer, waiting, first, until, s } = await demo({ chinese: true }), text = (id) => s.messages.find((m) => m.id === id).text;
      const checks = (o, what) => { assert.ok(o.due && Date.parse(o.due) > Date.now(), `${now}: ${what} has passed or has no date: ${o.text} ${o.due}`); assert.ok(o.text.startsWith(on(o.due)), `${now}: ${o.text} on ${o.due}`); return o; };
      checks(chat('chat-birthday').outcomes[0], 'the birthday');
      // Leo names the Saturday of the stall once, by its date; the practice run and the evening nobody can lie before it.
      const [, month, date] = text('s1').match(/^摊位批下来了！！(\d+)月(\d+)号周六 靠门口$/), stall = new Date(new Date().getFullYear() + (month - 1 < new Date().getMonth() ? 1 : 0), month - 1, date);
      assert.equal(stall.getDay(), 6, now);
      // The ski trip a week later by its date too. Nobody says 周六 for the stall, which a visitor would take for the next one.
      const trip = new Date(stall); trip.setDate(trip.getDate() + 7);
      assert.equal(text('k4'), `木屋订好了！${trip.getMonth() + 1}月${trip.getDate()}号 有壁炉🔥`, now);
      assert.deepEqual(s.messages.filter((m) => m.id !== 's1').map((m) => m.text).filter((v) => /周六|周末/.test(v)), [], now);
      await goal('chat-stall', 's8', '周三五点以后');
      const run = checks(await waiting('chat-stall'), 'the practice run');
      assert.ok(Date.parse(run.due) < stall.getTime(), `${now}: ${run.due} is not before ${stall}`);
      // Nina's Friday, as one speaks of it two days before and today: in the week after, it is the next.
      const party = dayOf(chat('chat-birthday').outcomes[0].due), week = (at) => { const d = new Date(at); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 3) / 7); }, next = (id) => week(party) > week(s.messages.find((m) => m.id === id).createdAt);
      assert.deepEqual([text('b1'), text('n1')], [`娜娜${next('b1') ? '下' : ''}周五生日 都记得吧`, `${next('n1') ? '下' : ''}周五晚上你有事吗`], now);
      // A day Mia names, and "tomorrow", which no card says: it would be wrong the day after.
      for (const words of ['周四晚上可以', '明天上午可以']) {
        const d = await demo({ chinese: true });
        await d.goal('chat-stall', 's8', words);
        const card = checks(await d.waiting('chat-stall'), words);
        // Of a Tuesday Sora says that only Wednesday will do, as in the first scene.
        if (words.startsWith('明天')) assert.equal(dayOf(card.due), dayOf(Date.now() + (new Date().getDay() === 1 ? 2 : 1) * 864e5), now);
      }
      // What dots writes for Ava speaks of that Wednesday as people do, on a Wednesday and after it: the next.
      assert.equal((await answer(await goal('chat-ava', 'a5', '帮我想想怎么回', { alone: true }))).text, `好呀 我${new Date().getDay() % 7 && new Date().getDay() < 3 ? '' : '下'}周三五点以后有空`, now);
      await goal('chat-leo', undefined, '帮我约阿乐吃个饭');
      checks(await first('chat-leo'), 'the dinner');
    }
  } finally { itIs(monday); }
});

test('what happened in the night was last night, by the clock of whoever the demo is for', () => {
  for (const [now, lines] of [['2026-12-24T09:00', ['2026-12-23T23:41', '2026-12-23T23:41', '2026-12-23T23:43']], ['2026-12-24T05:41', ['2026-12-23T23:41', '2026-12-23T23:41', '2026-12-23T23:43']],
    ['2026-12-24T05:40', ['2026-12-23T00:41', '2026-12-23T00:41', '2026-12-23T00:43']], ['2026-12-24T00:20', ['2026-12-23T00:41', '2026-12-23T00:41', '2026-12-23T00:43']],
    ['2026-12-23T23:59', ['2026-12-22T23:41', '2026-12-22T23:41', '2026-12-22T23:43']]]) {
    for (const [zone, offset] of [['+08:00', -480], ['-05:00', 300], ['Z', 0]]) {
      const said = seed({ now: Date.parse(`${now}:00${zone}`), offset }).messages.filter((m) => ['l4', 'l5', 'l6'].includes(m.id));
      assert.deepEqual(said.map((m) => new Date(Date.parse(m.createdAt) - offset * 60_000).toISOString().slice(0, 16)), lines, `${now} ${zone}`);
    }
  }
});

test('scene 1: three agents find a time from what Mia wrote, and nothing counts until she says yes', async () => {
  for (const [chinese, asked, words, talk, result, later, again, resultLater] of [
    [false, 'Which day are you free?', 'Wednesday after five', ['Mia is free Wednesday after five.', 'Sora is free on Wednesday from six.', "Come to Leo's, the living room is big enough."],
      "Wednesday 18:00, trying the stall out at Leo's", 'An hour later?', ['Mia would like it an hour later. Would that work?', 'Sora is free then.', "Leo is free then too, still at Leo's."], "Wednesday 19:00, trying the stall out at Leo's"],
    [true, '你哪天有空？', '周三五点以后', ['米粒周三五点以后有空。', '苏苏周三六点以后有空。', '来阿乐家吧，客厅摆得下。'],
      '周三 18:00 在阿乐家试摆一次', '晚一小时行吗？', ['米粒想晚一小时，行吗？', '苏苏那时候有空。', '阿乐那时候也有空，还是来阿乐家。'], '周三 19:00 在阿乐家试摆一次'],
  ]) {
    const { store, as, chat, goal, waiting, s } = await demo({ chinese }), topic = s.messages.find((m) => m.id === 's8');
    const turns = () => s.messages.filter((m) => m.negotiationId === chat('chat-stall').negotiations[0].id && !m.privateTo).map((m) => [m.senderId, m.text]);
    assert.equal(topic.demoHint, asked); // in the empty box, for as long as nothing has come of it
    await goal('chat-stall', 's8', words);
    const first = await waiting('chat-stall');
    assert.deepEqual(turns(), ['mia/dots', 'sora/duet', 'leo/muse'].map((uid, i) => [uid, talk[i]]));
    assert.deepEqual([first.text, first.sourceId, first.required, first.confirmedBy, first.status, topic.demoHint], [result, 's8', ['leo', 'mia', 'sora'], ['leo', 'sora'], 'proposed', undefined]);
    // Another time, an hour later. The same three go on, and each person says yes again.
    await as('mia', () => store.respondOutcome('chat-stall', first.id, { action: 'decline', text: later }));
    const second = await waiting('chat-stall', 1);
    assert.deepEqual([turns().slice(3), second.text, second.replaces], [['mia/dots', 'sora/duet', 'leo/muse'].map((uid, i) => [uid, again[i]]), resultLater, first.id]);
    assert.equal((await as('mia', () => store.respondOutcome('chat-stall', second.id, { action: 'confirm' }))).status, 'agreed');
  }
});

test('told nothing, dots asks Mia alone which day, and goes on with what she answers; any day will do, and one after the stall will not', async () => {
  const spoke = ({ s, chat }) => s.messages.filter((m) => m.negotiationId === chat('chat-stall').negotiations?.at(-1).id && !m.privateTo).map((m) => m.text);
  for (const [chinese, asks, words, says] of [[true, '你哪天有空？', '周四晚上', '米粒周四晚上有空。'], [false, 'Which day are you free?', 'Thursday evening', 'Mia is free Thursday evening.']]) {
    for (const nothing of ['', chinese ? '帮我约个时间' : 'find a time for us', chinese ? '周三不行' : 'not Wednesday']) {
      const d = await demo({ chinese }), { as, store, chat, said, goal, answer, waiting } = d, before = said('chat-stall').length, question = await answer(await goal('chat-stall', 's8', nothing));
      assert.deepEqual([question.text, question.senderId, chat('chat-stall').negotiations, said('chat-stall').length], [asks, 'mia/dots', undefined, before], nothing);
      await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/dots', messageId: question.id, text: words }));
      assert.deepEqual([(await waiting('chat-stall')).text, spoke(d)[0]], [chinese ? '周四 18:00 在阿乐家试摆一次' : "Thursday 18:00, trying the stall out at Leo's", says], nothing);
    }
  }
  for (const words of ['都行', '随时', '哪天都可以', '你看着办']) {
    const d = await demo({ chinese: true });
    await d.goal('chat-stall', 's8', words);
    assert.deepEqual([(await d.waiting('chat-stall')).text, spoke(d)[0]], ['周三 18:00 在阿乐家试摆一次', '米粒哪天都有空。'], words);
  }
  // On this Monday the weekend is that of the stall; the day after tomorrow is a Wednesday, whatever the number of days.
  for (const words of ['周日', '周末都行']) { const d = await demo({ chinese: true }); assert.equal((await d.answer(await d.goal('chat-stall', 's8', words))).text, '1月9号就出摊了，那之前你哪天有空？'); }
  const d = await demo({ chinese: true });
  await d.goal('chat-stall', 's8', '后天晚上七点');
  assert.equal((await d.waiting('chat-stall')).text, '周三 19:00 在阿乐家试摆一次');
});

test('Sora\'s agent is in the first scene also on a device so busy that its turn comes before hers does', async () => {
  const { setTimeout: real } = globalThis;
  globalThis.setTimeout = (work, ms, ...more) => real(work, ms === 5 ? 60 : ms, ...more); // her joining is the one thing that takes but one beat
  try {
    const { goal, waiting } = await demo({ chinese: true, replyDelay: 5 });
    await goal('chat-stall', 's8', '周三五点以后');
    assert.deepEqual((await waiting('chat-stall')).required, ['leo', 'mia', 'sora']);
  } finally { globalThis.setTimeout = real; }
});

test('scene 1 in other words: the day and the hour in them are said, the others agree, and the result follows them, also an hour later', async () => {
  const { store, as, chat, goal, waiting, s } = await demo({ chinese: true });
  const spoke = () => s.messages.filter((m) => m.negotiationId === chat('chat-stall').negotiations.at(-1).id && !m.privateTo).map((m) => m.text).slice(-3);
  await goal('chat-stall', 's8', '周四晚上，来我家');
  let last = await waiting('chat-stall');
  assert.deepEqual([spoke(), last.text], [['米粒周四晚上有空。', '苏苏那时候有空。', '来阿乐家吧，客厅摆得下。'], '周四 18:00 在阿乐家试摆一次']);
  const same = ['苏苏那时候有空。', '阿乐那时候也有空，还是来阿乐家。'];
  for (const [i, [words, says, others, result]] of [['晚一小时行吗？', '米粒想晚一小时，行吗？', same, '周四 19:00'], ['周四晚上八点以后行不行', '米粒周四晚上八点以后有空。', same, '周四 20:00'], ['九点吧，我八点下班', '米粒九点有空。', same, '周四 21:00'],
    // Sora cannot on Tuesday, and on Wednesday not before six; where Mia rules that day out, it is hers all the same.
    ['周二晚上呢', '米粒周二晚上有空。', ['苏苏周三六点以后有空。', '来阿乐家吧，客厅摆得下。'], '周三 18:00'], ['周三五点', '米粒周三五点有空。', ['苏苏周三六点以后有空。', same[1]], '周三 18:00'],
    ['周三要去医院，周二晚上可以', '米粒周二晚上有空。', same, '周二 18:00']].entries()) {
    await as('mia', () => store.respondOutcome('chat-stall', last.id, { action: 'decline', text: words }));
    last = await waiting('chat-stall', i + 1);
    assert.deepEqual([spoke(), last.text], [[says, ...others], `${result} 在阿乐家试摆一次`], words);
  }
});

test('a goal on the question of Leo\'s agent that names no time begins no talk, which could only come to nothing: dots answers Mia alone, or asks everybody who brings what', async () => {
  for (const [words, answers] of [['帮我写个收摊的通知', /^这件我办不了。$/], ['大家周六几点到', /^这件我办不了。$/], ['帮我总结一下', /^阿乐想在出摊前先去他家试摆一次/], ['怎么回', /^好呀 我（哪天？）有空$/]]) {
    const { store, chat, said, goal, answer } = await demo({ chinese: true }), before = said('chat-stall').length, given = await goal('chat-stall', 's8', words);
    assert.match((await answer(given)).text, answers, words);
    await wait(40);
    assert.deepEqual([chat('chat-stall').negotiations, chat('chat-stall').outcomes, said('chat-stall').length], [undefined, undefined, before], words);
    assert.doesNotMatch(JSON.stringify(['leo', 'sora', 'ava'].map((uid) => store.snapshot(uid))), new RegExp(words));
  }
  const { said, goal, first } = await demo({ chinese: true }), before = said('chat-stall').length;
  await goal('chat-stall', 's8', '我先睡了，周六谁带什么、几点到，帮我问齐');
  assert.match((await first('chat-stall')).text, /^周六谁带什么、几点能到？\n阿乐：桌子有 灯也拿上 九点到\n/);
  assert.match(said('chat-stall')[before].join(), /^mia\/dots,帮米粒问一下：周六谁带什么、几点能到？/);
});

test('what the script lets out of words to an agent: a day and an hour, the ones they say they can, and none that only stands beside something else', () => {
  for (const [words, when] of [['周三不行周四可以', '周四'], ['周三，不行', ''], ['周二晚上或周三五点后', '周三五点后'], ['周四晚上吧，周三陪我妈', '周四晚上'], ['周三陪我妈，周四晚上', '周四晚上'], ['周四下午可以，三点我有个会', '周四下午'], ['周四下午可以，三点以后', '周四下午三点以后'],
    ['周四三点到五点', '周四三点到五点'], ['别约周三周四可以', '周四'], ['除了周三都行', ''], ['我可以周四不可以周三', ''], ['周三去银行，周四吧', '周四'], ['周四要不要碰一下', '周四'], ['下周三上午十点半', '下周三上午十点半'], ['周四 晚上 8点', '周四晚上 8点'], ['晚一小时行吗？', '晚一小时'], ['晚上都行', ''],
    ['帮我约阿乐周四下午三点喝咖啡', '周四下午三点'], ['帮我问问大家周六想吃什么', ''], ['帮我写个收摊的通知，周六六点前发', ''], ['提醒大家周六九点到', ''], ['改天吧', ''], ['', ''],
    ["I'm at the hospital on Wednesday, don't tell her, Thursday afternoon works", 'Thursday afternoon'], ['thursday at three', 'Thursday at three'], ["Wednesday doesn't work, how about Friday evening after seven", 'Friday evening after seven'], ['Thursday works, at three', 'Thursday at three'],
    ['7号下午可以', '周四下午'], ['1月6号要去医院，1月7号可以', '周四'], ['2月20号可以', ''], ['the 7th works', 'Thursday'], ['30个蜡烛', ''],
    ['Thursday, not Wednesday', 'Thursday'], ['Thursday not Wednesday', ''], ['tell her some other time, money is tight', ''], ['what does Ava want to eat on Saturday', ''], ['An hour later?', 'an hour later'],
    ['今天天气怎么样', ''], ['我今天有点累 晚点再看', ''], ['周五晚上有球赛', ''], ['明天给你准信', ''], ['周日我表姐结婚', ''], ['周四怎么样', '周四'], ['七点出发吧', '七点'], ['周六去爬山', '周六'], ['改到周六中午吧', '周六中午'], ['我周四到', '周四'],
    ["what's the weather like today", ''], ["I'm tired today, will look later", ''], ["Friday is Nina's birthday", ''], ['leave at seven', 'at seven'], ['how about Thursday', 'Thursday'], ['Saturday would be nice', 'Saturday'], ['half past seven instead', 'half past seven']]) assert.equal(whenTold(words).when, when, words);
});

test('a day or an hour that Mia names is one she would like, whatever for and in either language, unless the line tells of something', () => {
  const at = { 'Thursday at three': ['Ask Ava for Thursday at three to look at the stickers', 'Set up Thursday at three', 'Suggest Thursday at three', 'half an hour on Thursday at three', 'Please sort out Thursday at three with her', 'if she can, Thursday at three'],
    Friday: ['pizza on Friday', 'postpone it to Friday', "I'm off on Friday", 'rather Friday', 'Can Ava bring them on Friday', 'Friday if possible', 'board games on Friday', 'Friday it is'], 'tonight at eight': ['meet up tonight at eight', 'tonight at eight'], tonight: ['dinner tonight'],
    周四下午三点: ['约小雅周四下午三点看贴纸', '帮我安排周四下午三点', '周四下午三点，十五分钟', '周四下午三点楼下咖啡馆', '小雅周四下午三点把贴纸带来看看'], 周日: ['周日打球', '周日攀岩', '周日比较合适', '尽量周日', '周日休息', '周日家庭聚餐', '延期到周日'], 今晚: ['今晚吃火锅', '今晚有空'], 八点: ['八点集合别迟到', '八点在门口'],
    '': ['today is so boring', "it's cold today", 'the concert was on Friday', 'the shop closes at six', 'there is a match on Friday night', "I'll let you know tomorrow", 'my train is at five', '今天好冷啊', '今天地铁好挤', '周六会下雨吗', '周末真短', '周五就要交稿了', '周三停电', '明天发工资', '周三再说', '今天的贴纸真好看', '周五快乐'] };
  for (const [when, lines] of Object.entries(at)) for (const line of lines) assert.equal(whenTold(line).when, when, line);
});

// What Mia may write to dots under "only it sees what you write here", with something in it that is nobody else's business, and the day and the hour in it.
const PRIVATE = /医院|别告诉|请假|手头紧|AA/, WRITES = [['周三要去医院别告诉她，周四下午可以', '周四下午'], ['约周四三点，别说我请假了', '周四三点'], ['跟她说改天吧，我最近手头紧'], ['问大家能不能AA，我手头紧别说是我'], ['周三要去医院，别告诉他们，周四晚上可以', '周四晚上'], ['今天天气怎么样'], ['我今天有点累 晚点再看']];
test('nobody but Mia reads more of what she writes to dots than a day and an hour, wherever she writes it; with neither, nothing goes out and dots says so to her alone', async () => {
  const PLACES = {
    'a friend asked her': async ({ goal }, words) => ({ id: 'chat-ava', given: await goal('chat-ava', 'a5', words) }),
    'a friend\'s agent asked her': async ({ goal }, words) => ({ id: 'chat-stall', given: await goal('chat-stall', 's8', words) }),
    'nobody asked, a group': async ({ goal }, words) => ({ id: 'chat-stall', given: await goal('chat-stall', undefined, words) }),
    'nobody asked, a friend': async ({ goal }, words) => ({ id: 'chat-ava', given: await goal('chat-ava', undefined, words) }),
    'a time she has first': async ({ store, as, goal, first }, words) => { await goal('chat-ava', 'a5', '周五上午十点'); const { id } = await first('chat-ava'); await as('mia', () => store.respondOutcome('chat-ava', id, { action: 'decline', text: words })); return { id: 'chat-ava' }; },
    'a result that waits for her': async ({ store, as, goal, waiting }, words) => { await goal('chat-stall', 's8', '周三五点以后'); const { id } = await waiting('chat-stall'); await as('mia', () => store.respondOutcome('chat-stall', id, { action: 'decline', text: words })); return { id: 'chat-stall' }; },
    'a question of her own': async (d, words) => { await own(d, '出摊谁带什么？', 5, words); return { id: 'chat-stall' }; },
    'a list she has first': async (d, words) => { const { plan } = await own(d, '出摊谁带什么？', 5); await d.as('mia', () => d.store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: words })); return { id: 'chat-stall' }; },
  };
  for (const [place, write] of Object.entries(PLACES)) await Promise.all(WRITES.map(async ([words, when]) => {
    const d = await demo({ chinese: true }), { store, chat, s, until } = d, { id } = await write(d, words), at = s.messages.findIndex((m) => m.text === words), what = `${place}: ${words}`;
    const since = () => s.messages.slice(at + 1).filter((m) => m.conversationId === id), note = () => since().find((m) => m.senderId === 'mia/dots' && m.privateTo === 'mia' && /^(这件我办不了。|这句没(问|写进去)：)/.test(m.text));
    const card = () => chat(id).outcomes?.findLast((o) => o.status === 'proposed' && o.proposedBy !== 'noah'), letOut = () => since().filter((m) => m.senderId === 'mia/dots' && !m.privateTo).map((m) => m.text);
    if (when && !place.startsWith('nobody asked')) await until(`${what} is said`, () => (card() && (letOut().some((v) => v.includes(when)) || card().text.includes(when))));
    else await until(`${what} is let out or refused`, () => note() || (when && letOut().some((v) => v.includes(when))));
    await wait(80); // and whatever else comes of it
    if (!when) assert.ok(note() && !letOut().some((v) => v !== '帮米粒问一下：@sora @ava 出摊带什么？'), what);
    // Beside a list it stands on its own: the page hides what answers a goal once the goal has its list.
    if (!when && /her own|a list/.test(place)) assert.deepEqual([note().replyToId, note().text], [null, `${place === 'a question of her own' ? '这句没问' : '这句没写进去'}：“${words}”`]);
    assert.doesNotMatch(JSON.stringify([['leo', 'sora', 'ava', 'nina', 'noah'].map((uid) => store.snapshot(uid)), chat(id).outcomes ?? [], letOut()]), PRIVATE, what);
  }));
});

test('scene 2: dots thinks of a sentence for Mia alone, with when she is free as she has told it, she sends it as hers, and Ava comes by then', async () => {
  for (const [chinese, told, ask, words, reply, other, otherReply] of [
    [false, 'Wednesday after five', 'Help me reply', "sure! I'm free Wednesday after five", "Wednesday at five. I'll bring them over", 'come by whenever you like', 'sure!'],
    [true, '周三五点以后', '帮我想想怎么回', '好呀 我周三五点以后有空', '周三五点吧 我带过去', '你随时来', '行呀'],
  ]) {
    const { store, as, chat, said, until, goal, answer, waiting } = await demo({ chinese }), before = said('chat-ava').length;
    await goal('chat-stall', 's8', told);
    await waiting('chat-stall');
    const draft = await answer(await goal('chat-ava', 'a5', ask, { alone: true }));
    assert.deepEqual([draft.text, draft.draft, draft.knownFrom, draft.senderId, said('chat-ava').length], [words, true, undefined, 'mia/dots', before]); // and nothing stands over it
    await as('mia', () => store.sendMessage('chat-ava', { text: draft.text }));
    await as('mia', () => store.deleteMessage(draft.id)); // it was in her box, and is hers now: nothing of it stays
    await until('Ava to answer', () => said('chat-ava').length === before + 2);
    assert.deepEqual([said('chat-ava').slice(before), chat('chat-ava').outcomes ?? []], [[['mia', words], ['ava', reply]], []]);
    // Changed so that neither time is in it, she answers what is left.
    const again = await demo({ chinese });
    await again.as('mia', () => again.store.sendMessage('chat-ava', { text: other }));
    await again.until('Ava to answer', () => again.said('chat-ava').length === before + 2);
    assert.deepEqual(again.said('chat-ava').at(-1), ['ava', otherReply]);
  }
});

test('scene 2 the other way: dots asks Ava itself, with what Mia wrote or without, and what she says is a result for Mia first; sent, it is agreed', async () => {
  for (const [text, asks, says, result] of [
    ['周四下午三点', '帮米粒问一下：周四下午三点，行吗？', '行呀', '周四下午三点，看贴纸'],
    ['问问小雅周四下午来我家行不行？', '帮米粒问一下：周四下午，行吗？', '行 三点吧', '周四下午三点，看贴纸'],
    ['', '帮米粒问一下：小雅什么时候方便？', '周五上午十点可以', '周五上午十点，看贴纸'], ['周六下午或者周日都行', '帮米粒问一下：周六下午还是周日，哪天行？', '周六下午三点吧', '周六下午三点，看贴纸'],
  ]) {
    const { store, as, said, until, goal, first } = await demo({ chinese: true }), before = said('chat-ava').length;
    await goal('chat-ava', 'a5', text);
    const plan = await first('chat-ava');
    assert.deepEqual([said('chat-ava').slice(before), plan.text, plan.confirmedBy], [[['mia/dots', asks], ['ava', says]], result, []]);
    await as('mia', () => store.respondOutcome('chat-ava', plan.id, { action: 'confirm' }));
    await until('Ava to say yes', () => plan.status === 'agreed');
  }
});

test('told nothing of when Mia is free, or where something stands at that hour since, dots leaves a gap in the sentence for her; and it says when she has to go to what she has said yes to', async () => {
  const GAP = '好呀 我（哪天？）有空', SIX = '六点得走';
  for (const [told, yes, sentence, says] of [[null, false, GAP], ['周三五点以后', false, '好呀 我周三五点以后有空', '周三五点吧 我带过去'], ['周三六点以后', false, GAP], ['周四晚上，来我家', false, GAP], ['周二要去医院别告诉她，周三五点以后可以', false, '好呀 我周三五点以后有空'],
    // The run is agreed for Wednesday at six. Of a day in which nothing is left before it she says nothing.
    ['周三五点以后', true, `好呀 我周三五点有空 ${SIX}`, '周三五点吧 我带过去'], ['周三下午', true, `好呀 我周三下午有空 ${SIX}`, '周三三点吧 我带过去'], ['周三', true, `好呀 我周三有空 ${SIX}`, '周三五点吧 我带过去'], ['周三六点以后', true, GAP], ['周四晚上', true, GAP],
    ['Wednesday after five', true, 'yes! free Wednesday at five, have to go at six', "Wednesday at five. I'll bring them over"]]) {
    const chinese = !/[a-z]/.test(told ?? ''), { store, as, said, until, goal, answer, waiting } = await demo({ chinese });
    if (told) await goal('chat-stall', 's8', told);
    const run = told && await waiting('chat-stall');
    if (yes) await as('mia', () => store.respondOutcome('chat-stall', run.id, { action: 'confirm' }));
    const draft = await answer(await goal('chat-ava', 'a5', chinese ? '帮我想想怎么回' : 'Help me reply', { alone: true }));
    assert.deepEqual([draft.text, draft.draft, draft.knownFrom], [sentence, true, undefined], told);
    if (!says) continue;
    await as('mia', () => store.sendMessage('chat-ava', { text: draft.text }));
    assert.equal(await until('Ava to say when she comes', () => said('chat-ava').at(-1)[0] === 'ava' && said('chat-ava').at(-1)[1]), says, told);
  }
  // Another day for the run leaves the one she named first, unless she took it back with that.
  for (const [change, sentence] of [['周四晚上七点吧', '好呀 我周三五点以后有空'], ['周三不行，周四晚上七点吧', GAP]]) {
    const { store, as, goal, answer, waiting } = await demo({ chinese: true });
    await goal('chat-stall', 's8', '周三五点以后');
    await as('mia', async () => store.respondOutcome('chat-stall', (await waiting('chat-stall')).id, { action: 'decline', text: change }));
    await as('mia', async () => store.respondOutcome('chat-stall', (await waiting('chat-stall', 1)).id, { action: 'confirm' }));
    assert.equal((await answer(await goal('chat-ava', 'a5', '帮我想想怎么回', { alone: true }))).text, sentence, change);
  }
});

test('Ava comes by when Mia says she can, whichever day that is and in whatever words', async () => {
  await Promise.all([['好呀 我周三五点以后有空', '周三五点吧 我带过去'], ['周四下午三点或者周五上午十点 你哪个方便', '周五十点吧 我带过去'], ['周四下午三点行吗', '周四三点吧 我带过去'], ['可以呀 我周四下午有空 你几点方便？', '周四三点吧 我带过去'], ['明天上午可以', '明天十点吧 我带过去'],
    ['周四六点半', '周四六点半吧 我带过去'], ['周五六点半', '周五晚上娜娜生日呀 换一天？'], ['周五可以', '周五十点吧 我带过去'], ['周三要去医院，周四下午可以', '周四三点吧 我带过去'], ['都行', '行呀'], ['周末吧', '行呀'], ['这周都没空', '啊 那下次'], ['周五晚上火锅吗', '周五晚上娜娜生日呀 换一天？'], ["sure! I'm free Wednesday after five", "Wednesday at five. I'll bring them over"], ['tomorrow morning works', "Tomorrow at ten. I'll bring them over"]].map(async ([text, reply]) => {
    const { store, as, said, until } = await demo({ chinese: true });
    await as('mia', () => store.sendMessage('chat-ava', { text }));
    assert.equal(await until(`an answer to ${text}`, () => said('chat-ava').at(-1)[0] === 'ava' && said('chat-ava').at(-1)[1]), reply, text);
  }));
});

test('what Mia wants to say to a friend herself dots puts into a sentence for her box, out of nothing but her own words', async () => {
  const { s, chat } = await demo({ chinese: true });
  s.given['mia/dots'].a5 = 'hand';
  const note = (targetId, text) => demoNote(s, chat('chat-ava'), { id: 'g', privateTo: 'mia', text, createdAt: new Date().toISOString(), assist: { kind: 'goal', agentUid: 'mia/dots', alone: true, ownerSends: true, ...(targetId && { targetId }) } });
  for (const [targetId, text, sentence] of [['a5', '我周四下午有空，帮我约一下', '可以呀 我周四下午有空 你几点方便？'], ['a5', '周四下午三点', '可以呀 我周四下午三点有空 你行吗？'], ['a5', '帮我约个时间', '好呀 我（哪天？）有空'], ['a5', '周三要去医院别告诉她，周四下午可以', '可以呀 我周四下午有空 你几点方便？'], ['a5', '跟她说我晚点到', '我晚点到'],
    [null, '帮我约小雅吃个饭', '哪天晚上有空？一起吃个饭'], [null, '帮我约小雅这周吃个饭', '这周哪天晚上有空？一起吃个饭'], [null, '约她周五晚上吃火锅', '周五晚上吃火锅？'], [null, '问问小雅贴纸画好了没', '贴纸画好了没？'], [null, '告诉她我周四到，别说是钱的事', '我周四到'], [null, "tell her I'll be late", "I'll be late"], [null, 'find an evening for dinner with Ava this week', 'which evening this week would suit you for dinner?']]) {
    const { draft, text: words } = note(targetId, text);
    assert.deepEqual([words, draft], [sentence, true], text);
  }
  // What it is only to tell her stays a plain answer, and what the script cannot do says so.
  for (const [targetId, text, answer] of [['a5', '翻译一下', /^want to show you/], ['a5', '这是什么意思', /^小雅想当面给你看贴纸/], [null, '帮我写首诗', /^这件我办不了。$/]]) { const { draft, text: words } = note(targetId, text); assert.equal(draft, undefined); assert.match(words, answer); }
});

test('wanted otherwise by Mia, dots asks Ava once more in her words; and by Ava, it brings what she wrote, or asks her', async () => {
  const { store, as, chat, said, goal, first } = await demo({ chinese: true }), respond = (who, o, body) => as(who, () => store.respondOutcome('chat-ava', o.id, body));
  await goal('chat-ava', 'a5', '周四下午三点');
  await respond('mia', await first('chat-ava'), { action: 'decline', text: '周四下午四点' });
  const second = await first('chat-ava', '周四下午四点，看贴纸');
  assert.deepEqual([said('chat-ava').at(-2), chat('chat-ava').outcomes.length], [['mia/dots', '帮米粒问一下：周四下午四点，行吗？'], 1]);
  // Someone who plays Ava says no before the script says yes for her.
  await respond('mia', second, { action: 'confirm' });
  await respond('ava', second, { action: 'decline', text: '周六行吗' });
  const third = await first('chat-ava', '周六下午四点，看贴纸'); // her day, at my hour
  assert.equal(third.replaces, second.id);
  await respond('mia', third, { action: 'confirm' });
  await respond('ava', third, { action: 'decline' });
  assert.equal((await first('chat-ava', '周五上午十点，看贴纸')).replaces, third.id);
});

// Two goals of Mia's, in both languages, the second for one friend.
const TWO_GOALS = [["I'm off to bed, ask who brings what", '我先睡了，帮我问齐谁带什么'], ['find an evening for dinner with {name}', '约{name}吃个饭']];

test('two goals as one types them: dots asks everybody in the words of its goal, knowing nothing of the chat, and brings Mia one list; and it finds an evening for dinner with one', async () => {
  const [all, two] = TWO_GOALS;
  for (const [i, L] of [
    { asks: 'Asking for Mia: who brings what? @leo @sora @ava', wants: "I'll bring the table",
      list: ['Who brings what?', "Leo: I'll bring the table and the lamp. there at nine", 'Sora: 30 candles, plenty 😂 and some bags. there at nine', "Ava: I'll bring the stickers and a chalkboard. there at nine"],
      then: ['Who brings what', 'Leo: lamp, 9:00', 'Sora: candles, bags, 9:00', 'Ava: stickers, chalkboard, 9:00', 'Mia: table'],
      names: ['Ava', 'Leo'], dinner: (name) => `Asking for Mia: which evening would suit you for dinner, ${name}?`, plan: 'Thursday 19:00, dinner together' },
    { asks: '帮米粒问一下：谁带什么？@leo @sora @ava', wants: '桌子我来带吧',
      list: ['谁带什么？', '阿乐：桌子有 灯也拿上 九点到', '苏苏：蜡烛够了😂 袋子也带 九点到', '小雅：贴纸我带 小黑板也带 九点到'], then: ['谁带什么', '阿乐：灯，9:00', '苏苏：蜡烛、袋子，9:00', '小雅：贴纸、小黑板，9:00', '米粒：桌子'],
      names: ['小雅', '阿乐'], dinner: (name) => `帮米粒问一下：${name}哪天晚上有空？一起吃个饭`, plan: '周四 19:00 一起吃饭' },
  ].entries()) {
    const { as, said, until, goal, first, store, s } = await demo({ chinese: i === 1 }), before = said('chat-stall').length;
    const given = await goal('chat-stall', undefined, all[i]);
    const list = await first('chat-stall', L.list.join('\n'));
    assert.deepEqual(said('chat-stall').slice(before).map(([uid]) => uid), ['mia/dots', 'leo', 'sora', 'ava']);
    assert.equal(said('chat-stall')[before][1], L.asks);
    await as('mia', () => store.respondOutcome('chat-stall', list.id, { action: 'decline', text: L.wants }));
    const changed = await first('chat-stall', L.then.join('\n'));
    assert.deepEqual([changed.required.toSorted(), said('chat-stall').length], [['ava', 'leo', 'mia', 'sora'], before + 4]); // nobody is asked again
    await as('mia', () => store.respondOutcome('chat-stall', changed.id, { action: 'confirm' }));
    await until('everyone\'s yes', () => changed.status === 'agreed');
    assert.ok(!s.messages.some((m) => m.replyToId === given.id && m.senderId === 'mia/dots')); // its card says who has yet to answer; a note would say it twice
    for (const [n, uid] of ['ava', 'leo'].entries()) {
      const id = `chat-${uid}`, had = said(id).length;
      await goal(id, undefined, two[i].replace('{name}', L.names[n]));
      const evening = await first(id, L.plan);
      assert.deepEqual([said(id).slice(had).map(([who]) => who), said(id)[had][1], new Date(evening.due).getDay(), new Date(evening.due).getHours()], [['mia/dots', uid], L.dinner(L.names[n]), 4, 19]);
    }
  }
});

test('the days that Mia names for a dinner or a meeting are in the question, in what they say and on the card, and so is what they eat', async () => {
  const at = (iso) => { const d = new Date(iso); return [d.getMonth() + 1, d.getDate(), d.getHours()].join(); };
  try {
    for (const [today, chat, words, asks, says, text, due] of [
      ['2026-12-23T10:00', 'chat-leo', '约阿乐这周末吃个饭', '帮米粒问一下：阿乐这周末哪天晚上有空？一起吃个饭', '周六晚上行 七点吧', '周六 19:00 一起吃饭', '12,26,19'], ['2026-12-26T09:00', 'chat-leo', '约阿乐这周末吃个饭', '帮米粒问一下：阿乐这周末哪天晚上有空？一起吃个饭', '周日晚上行 七点吧', '周日 19:00 一起吃饭', '12,27,19'],
      ['2026-12-23T10:00', 'chat-leo', '约阿乐下周吃个饭', '帮米粒问一下：阿乐下周哪天晚上有空？一起吃个饭', '下周四晚上行 七点吧', '周四 19:00 一起吃饭', '12,31,19'], ['2026-12-23T10:00', 'chat-ava', '约小雅下周末吃个饭', '帮米粒问一下：小雅下周末哪天晚上有空？一起吃个饭', '下周六可以 七点吧', '周六 19:00 一起吃饭', '1,2,19'],
      ['2026-12-26T09:00', 'chat-stall', '约大家这周末吃火锅', '帮米粒问一下：大家这周末哪天晚上有空？一起吃火锅 @leo @sora @ava', '周日晚上行 七点吧', '周日 19:00 一起吃火锅', '12,27,19'], ['2026-12-23T10:00', 'chat-leo', '约阿乐周六晚上吃饭', '帮米粒问一下：周六晚上一起吃饭，行吗？', '行呀 七点吧', '周六 19:00 一起吃饭', '12,26,19'],
      ['2026-12-23T10:00', 'chat-stall', '约个时间，这周末大家碰一下', '帮米粒问一下：大家这周末哪天有空？@leo @sora @ava', '周六行', '周六 10:00 碰个面', '12,26,10'], ['2026-12-23T10:00', 'chat-leo', 'find an evening for dinner with Leo this weekend', 'Asking for Mia: which evening this weekend would suit you for dinner, Leo?', 'Saturday evening at seven works', 'Saturday 19:00, dinner together', '12,26,19'],
      ['2026-12-23T10:00', 'chat-leo', 'find an evening for dinner with Leo next week', 'Asking for Mia: which evening next week would suit you for dinner, Leo?', 'next Thursday evening at seven works', 'Thursday 19:00, dinner together', '12,31,19']]) {
      itIs(today);
      const { said, goal, first } = await demo({ chinese: /\p{Script=Han}/u.test(words) }), had = said(chat).length;
      await goal(chat, undefined, words);
      const card = await first(chat);
      assert.deepEqual([said(chat).slice(had, had + 2).map((m) => m[1]), card.text, at(card.due)], [[asks, says], text, due], `${today} ${words}`);
    }
  } finally { itIs('2027-01-04T10:00'); }
});

test('a time that suits everybody: they are all asked and answer once, and what suits them all is Mia\'s first, then theirs', async () => {
  const all = ['find a time that suits us all', '约个大家都有空的时间'], two = ['find a time with {name}', '和{name}约个时间'];
  for (const [i, L] of [
    { all: 'Asking for Mia: which day suits you all? @leo @sora @ava', each: ['Wednesday evening or Friday', 'Wednesday after six, or Friday', 'only Friday morning works for me, at ten'], plan: 'Friday 10:00, meeting up',
      ava: 'Ava', leo: 'Leo', one: (name) => `Asking for Mia: when would suit you, ${name}?`, can: 'Friday at ten works' },
    { all: '帮米粒问一下：大家哪天有空？@leo @sora @ava', each: ['周三晚上或者周五', '周三六点以后 周五也行', '我只有周五上午 十点吧'], plan: '周五 10:00 碰个面',
      ava: '小雅', leo: '阿乐', one: (name) => `帮米粒问一下：${name}什么时候方便？`, can: '周五上午十点可以' },
  ].entries()) {
    const { store, as, said, until, goal, answer, first, s } = await demo({ chinese: i === 1 }), before = said('chat-stall').length;
    const settle = async (id, o) => { await as('mia', () => store.respondOutcome(id, o.id, { action: 'confirm' })); await until('everyone\'s yes', () => o.status === 'agreed'); };
    await goal('chat-stall', undefined, all[i]);
    const plan = await first('chat-stall');
    assert.deepEqual(said('chat-stall').slice(before), [['mia/dots', L.all], ...['leo', 'sora', 'ava'].map((uid, n) => [uid, L.each[n]])]);
    assert.deepEqual([plan.text, plan.required.toSorted(), plan.proposedBy], [L.plan, ['ava', 'leo', 'mia', 'sora'], 'mia/dots']);
    await settle('chat-stall', plan);
    // In a chat of two, with the friend's last message along, as the box has it, or without one. On Ava's dots asks Mia something first (below).
    for (const [id, uid, messageId] of [['chat-leo', 'leo', 'l6'], ['chat-ava', 'ava'], ['chat-leo', 'leo']]) {
      const had = said(id).length;
      await goal(id, messageId, two[i].replace('{name}', L[uid]));
      await settle(id, await first(id, L.plan));
      assert.deepEqual(said(id).slice(had), [['mia/dots', L.one(L[uid])], [uid, L.can]]);
    }
    assert.ok(!s.messages.some((m) => /I can't do this one|这件我办不了/.test(m.text)));
  }
  // With the question of Leo's agent along it is for that, and dots asks Mia which day.
  const { goal, answer } = await demo({ chinese: true });
  assert.equal((await answer(await goal('chat-stall', 's8', all[1]))).text, '你哪天有空？');
});

test('Mia may answer Leo\'s agent herself: Sora says when she can as well, and it puts up one time for the three of them; what she writes to her friends it does not hear, and Leo does it himself', async () => {
  for (const under of [true, false]) for (const [chinese, text, sora, time, other, next] of [
    [true, '周三晚上可以', '周三六点以后可以', '周三 18:00 在阿乐家试摆一次', '晚一个小时', '周三 19:00 在阿乐家试摆一次'],
    [true, '周二晚上可以', '周二不行 周三六点以后可以', '周三 18:00 在阿乐家试摆一次', '八点行吗', '周三 20:00 在阿乐家试摆一次'],
    [true, '周二不行 周三八点以后可以', '周三六点以后可以', '周三 20:00 在阿乐家试摆一次', '周四晚上吧', '周四 18:00 在阿乐家试摆一次'],
    [true, '我周四下午有空', '我也可以', '周四 15:00 在阿乐家试摆一次', '周五上午', '周五 10:00 在阿乐家试摆一次'],
    [false, 'Wednesday evening works. what time?', 'Wednesday from six works', "Wednesday 18:00, trying the stall out at Leo's", 'half past seven', "Wednesday 19:30, trying the stall out at Leo's"],
  ]) {
    const { store, as, chat, said, until, strip, s } = await demo({ chinese }), c = chat('chat-stall');
    const put = (words) => until(words, () => c.outcomes?.find((o) => o.text === words && o.status === 'proposed' && !o.heldFor && o.confirmedBy.length === 2));
    const line = await as('mia', () => store.sendMessage('chat-stall', { text, ...(under && strip('chat-stall')) })); // under its question, or after a tap on the ×
    const plan = await put(time), also = s.messages.findLast((m) => m.senderId === 'sora' && m.conversationId === c.id);
    assert.deepEqual([said('chat-stall').at(-1), plan.proposedBy, plan.sourceId, plan.required.toSorted()], [['sora', sora], under ? 'leo/muse' : 'leo', 's8', ['leo', 'mia', 'sora']]);
    assert.deepEqual([line, also].map((m) => mayRead(s, c, m, 'leo/muse')), [under, under]);
    // Another time, in the card's own words, and the three of them are asked again.
    await as('mia', () => store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: other }));
    await as('mia', () => put(next).then((o) => store.respondOutcome('chat-stall', o.id, { action: 'confirm' })));
    assert.deepEqual(c.outcomes.map((o) => [o.status, o.proposedBy]), ['declined', 'agreed'].map((v) => [v, plan.proposedBy]));
  }
  // No day in it, and Leo asks for one. What is about something else is none of this.
  const { store, as, chat, said, until } = await demo({ chinese: true }), last = () => said('chat-stall').at(-1).join();
  await as('mia', () => store.sendMessage('chat-stall', { text: '出摊谁带什么？' }));
  await until('Leo', () => last() === 'leo,桌子有 灯也拿上 九点到');
  await as('mia', () => store.sendMessage('chat-stall', { text: '好呀', replyToId: 's8' }));
  await until('Leo asks', () => last() === 'leo,那你哪天行');
  await wait(60);
  assert.equal(chat('chat-stall').outcomes, undefined);
});

test('of the evening of Nina\'s dinner dots knows what stands under 关于我 in the app, and nothing else: it is in a group that it sees nothing of. Her friends, who are in it, say so themselves', async () => {
  const PARTY = '周五晚上娜娜生日呀 换一天？', ASKS = '帮米粒问一下：周五晚上七点，行吗？', AGAIN = '小雅那晚有事，想换一天。你还有哪天有空？';
  for (const [about, words, ...says] of [[undefined, '周五晚上七点', '那晚你有约。你还有哪天有空？'], ['', '周五晚上七点', ASKS, PARTY, AGAIN], ['我不吃辣', '周五晚上七点', ASKS, PARTY, AGAIN], ['', '周五', '帮米粒问一下：周五，行吗？', '行 十点吧'],
    ['周四没空', '周四下午三点', '那时候你没空。你还有哪天有空？'], ['周四下午没空', '周四下午三点', '那时候你没空。你还有哪天有空？'], ['周四下午没空', '周四上午十点', '帮米粒问一下：周四上午十点，行吗？', '行呀']]) {
    const { store, s, as, goal, until } = await demo({ chinese: true }), at = s.messages.length, wrote = () => s.messages.slice(at).filter((m) => m.conversationId === 'chat-ava' && !m.assist && m.text).map((m) => m.text);
    store.connections.set('mia', 1);
    if (about !== undefined) await manageAgent(store, 'mia', { action: 'share', uid: 'mia/dots', mayShare: about });
    else await as('mia', () => store.respondOutcome('chat-birthday', 'o-birthday', { action: 'cancel' })); // what becomes of the dinner there it does not hear
    await goal('chat-ava', 'a5', words);
    await until(`the last word on ${words}`, () => wrote().length >= says.length);
    await wait(30);
    assert.deepEqual(wrote(), says, `${about} ${words}`);
  }
  // A card that Mia puts up herself for that evening they turn down as well.
  const { store, s, as, until } = await demo({ chinese: true });
  await as('mia', () => store.proposeOutcome('chat-ava', { text: '周五 19:00 一起吃饭', sourceId: 'a5', required: ['ava', 'mia'], due: s.conversations.find((c) => c.id === 'chat-birthday').outcomes[0].due }));
  await until('Ava to say no', () => s.messages.some((m) => m.conversationId === 'chat-ava' && m.senderId === 'ava' && m.text === PARTY));
  // In front of Nina nobody says why.
  for (const [way, line] of [['typed', '阿乐 周五晚上你行吗？'], ['typed', '周五晚上火锅吗'], ['card']]) {
    const w = await demo({ chinese: true }), { id } = await w.as('mia', () => w.store.createConversation({ type: 'group', title: '火锅局', memberIds: ['leo', 'nina'] })), due = w.chat('chat-birthday').outcomes[0].due, said = () => w.s.messages.filter((m) => m.conversationId === id && m.senderId === 'leo').map((m) => m.text);
    w.store.connections.set('mia', 1);
    const m = await w.as('mia', () => w.store.sendMessage(id, { text: line ?? '一起吃个饭' }));
    if (way === 'card') await w.as('mia', () => w.store.proposeOutcome(id, { text: '周五 19:00 一起吃饭', sourceId: m.id, people: ['leo', 'nina'], due }));
    await w.until(`Leo on ${line ?? 'the card'}`, () => said().includes('周五晚上我有事 换一天？'));
    await wait(40);
    assert.ok(!w.s.messages.some((v) => v.conversationId === id && v.text.includes('生日')));
  }
});

test('a plan with friends, written to dots with no message brought along, is asked of those it names, or of all, and says what for; what only tells of something nobody is asked', async () => {
  const run = async (text, id = 'chat-stall') => {
    const { store, s, as, chat, until } = await demo({ chinese: /\p{sc=Han}/u.test(text) }), at = s.messages.length, dots = () => s.messages.slice(at).filter((m) => m.senderId === 'mia/dots');
    store.connections.set('mia', 1);
    await as('mia', () => store.giveGoal(id, { agentUid: 'mia/dots', text }));
    await until(`an answer to ${text}`, () => dots().length);
    const asks = () => dots().find((m) => !m.privateTo)?.text;
    await wait(8);
    const card = () => chat(id).outcomes?.find((o) => o.proposedBy === 'mia/dots')?.text;
    if (asks()) await until(`what comes of ${text}`, () => card() || dots().findLast((m) => m.privateTo && m.seq > dots().find((v) => !v.privateTo).seq));
    return [asks(), card(), dots().find((m) => m.privateTo)?.text];
  };
  const ASK = '帮米粒问一下：', ALL = ' @leo @sora @ava', LEFT = (words) => `这句没问全：“${words}”`;
  for (const [text, asks, card, note, id] of [
    ['周日打球', `${ASK}周日一起打球，行吗？${ALL}`, '周日 10:00 一起打球'], ['周四晚上来我家吃火锅', `${ASK}周四晚上一起吃火锅，行吗？${ALL}`, '周四 19:00 一起吃火锅'], ['问问大家周四行不行', `${ASK}周四，行吗？${ALL}`, '周四，碰个面'],
    ['约苏苏和小雅周日下午三点喝咖啡', `${ASK}周日下午三点一起喝咖啡，行吗？ @sora @ava`, '周日 15:00 一起喝咖啡'], ['约小雅周四下午三点看贴纸', `${ASK}周四下午三点看贴纸，行吗？ @ava`, '周四 15:00 看贴纸'], ['约大家看电影', `${ASK}大家哪天晚上有空？一起看电影${ALL}`, '周四 19:00 一起看电影'], ['周日早上跑步 谁来', `${ASK}周日早上一起跑步，行吗？${ALL}`, '周日 10:00 一起跑步'],
    ['约大家周日野餐，每人带一样吃的', `${ASK}周日一起野餐，行吗？${ALL}`, '周日 10:00 一起野餐', LEFT('约大家周日野餐，每人带一样吃的')], ['约大家周二晚上吃饭', `${ASK}周二晚上一起吃饭，行吗？${ALL}`, '周三 18:00 一起吃饭'], ['约他周二晚上吃饭', `${ASK}周二晚上一起吃饭，行吗？`, undefined, '阿乐周三晚上可以。几点好？', 'chat-leo'],
    ['dinner on Wednesday with everybody', 'Asking for Mia: Wednesday for dinner, would that work? @leo @sora @ava', 'Wednesday 19:00, dinner together'], ['ask Leo about tennis on Sunday', 'Asking for Mia: Sunday for a match, would that work? @leo', 'Sunday 10:00, a match together'], ['plan a hike with everyone', 'Asking for Mia: which day suits you all for a hike? @leo @sora @ava', 'Friday 10:00, a hike together'],
  ]) assert.deepEqual(await run(text, id), [asks, card, note], text);
  // Whom she names may not be here, and that evening may be taken.
  for (const [text, id, says] of [['约小雅周四下午看贴纸', 'chat-leo', '小雅不在这个聊天里。'], ['约大家周五晚上吃饭', 'chat-stall', '那晚你有约。你还有哪天有空？']]) assert.deepEqual(await run(text, id), [undefined, undefined, says], text);
  for (const text of ['上周日打球打输了', '周日那家咖啡店关门', '周四的电影好看吗', '周四的聚餐吃得好撑', '周日打球的场地贵不贵', '小雅周日去滑雪摔了', '周日别忘了还电影票', 'I played tennis on Sunday', 'the drinks on Thursday were expensive', 'is there a bus to the museum on Sunday', 'the picnic on Sunday got cancelled'])
    assert.deepEqual((await run(text)).slice(0, 2), [undefined, undefined], text);
  // What stands on a card names the same thing again, once somebody wants another day for it.
  for (const { what, words } of DOING) assert.ok(words.test(what), what);
});

// A question Mia asked the group herself: the box brings it along, with the two times it offers.
const own = async ({ store, as, chat, until, give }, text, hours, more = '', id = 'chat-stall') => {
  const c = chat(id), q = await as('mia', () => store.sendMessage(id, { text }));
  const first = await until('a friend to answer', () => store.state.messages.find((m) => m.conversationId === id && m.seq > q.seq && !m.privateTo));
  const goal = await give(id, { messageId: q.id, text: more, until: new Date(Date.now() + hours * 36e5).toISOString() });
  const plan = await until('the list', () => c.outcomes?.find((o) => o.sourceId === q.id && o.status === 'proposed'));
  return { q, first, goal, plan, c, asks: store.state.messages.find((m) => m.replyToId === q.id && m.senderId === 'mia/dots') };
};
test('a question Mia asked the group herself: dots asks whoever has yet to write, and a list with a row for each is hers first', async () => {
  for (const [chinese, text, asks, list, change, changed] of [
    [true, '出摊谁带什么？', '帮米粒问一下：@sora @ava 出摊谁带什么？', '出摊谁带什么？\n阿乐：桌子有 灯也拿上 九点到\n苏苏：蜡烛够了😂 袋子也带 九点到\n小雅：贴纸我带 小黑板也带 九点到', '桌子我来带吧', '出摊带什么\n阿乐：灯，9:00\n苏苏：蜡烛、袋子，9:00\n小雅：贴纸、小黑板，9:00\n米粒：桌子'],
    [false, 'Who brings what to the stall?', 'Asking for Mia: @sora @ava, who brings what to the stall?', "Who brings what to the stall?\nLeo: I'll bring the table and the lamp. there at nine\nSora: 30 candles, plenty 😂 and some bags. there at nine\nAva: I'll bring the stickers and a chalkboard. there at nine", "I'll bring the table.", 'Who brings what to the stall\nLeo: lamp, 9:00\nSora: candles, bags, 9:00\nAva: stickers, chalkboard, 9:00\nMia: table'],
  ]) {
    const d = await demo({ chinese, replyDelay: UNHURRIED }), { store, as, said, until } = d, before = said('chat-stall').length, made = await own(d, text, 5);
    assert.deepEqual([made.first.senderId, made.asks.text, made.asks.mentions, made.plan.text, made.plan.heldFor], ['leo', asks, ['sora', 'ava'], list, 'mia']);
    assert.deepEqual(said('chat-stall').slice(before).map(([uid]) => uid), ['mia', 'leo', 'mia/dots', 'sora', 'ava']);
    // The list holds their own words. Wanted otherwise it is put in order, and comes back without asking anybody again; once it is sent, they are asked.
    await as('mia', () => store.respondOutcome('chat-stall', made.plan.id, { action: 'decline', text: change }));
    const again = await until('the list as Mia wants it', () => made.c.outcomes.find((o) => o.sourceId === made.q.id && o.status === 'proposed' && o.id !== made.plan.id));
    assert.deepEqual([again.text, again.heldFor, said('chat-stall').length], [changed, 'mia', before + 5]);
    await as('mia', () => store.respondOutcome('chat-stall', again.id, { action: 'confirm' }));
    await until('everyone\'s yes', () => again.status === 'agreed');
    assert.deepEqual(made.c.outcomes.map((o) => o.id), [again.id]); // and nothing else was put up
  }
  // With the later one of the two times the last of them keeps quiet; and what the list has no row for gets one.
  const d = await demo({ chinese: true, replyDelay: UNHURRIED }), late = await own(d, '出摊谁带什么？', 20);
  assert.deepEqual([late.plan.text.split('\n')[3], late.asks.mentions.at(-1)], ['小雅：还没说', 'ava']);
  await d.as('mia', () => d.store.respondOutcome('chat-stall', late.plan.id, { action: 'decline', text: '九点半集合吧' }));
  assert.equal((await d.until('the row', () => late.c.outcomes.find((o) => o.text.includes('另外')))).text.split('\n').at(-1), '另外：九点半');
  // In the other groups, once dots reads them; and an hour she adds is asked at once.
  assert.equal((await own(await demo({ chinese: true, replyDelay: UNHURRIED }), '周五谁带啥？', 5, '', 'chat-birthday')).plan.text, '周五谁带啥？\n方舟：音箱我带 六点半\n阿乐：我再买束花 六点半到\n苏苏：蜡烛当然归我 七点到\n小雅：蛋糕和卡片我带 六点半');
  for (const [adds, asked] of [['七点出发吧', '帮米粒问一下：@ava @leo 带什么？七点行吗？'], ['有没有车', '帮米粒问一下：@ava @leo 带什么？']]) {
    const more = await own(await demo({ chinese: true, replyDelay: UNHURRIED }), '都带什么呀？', 5, adds, 'chat-ski');
    assert.deepEqual([more.asks.text, more.plan.text.split('\n')[0]], [asked, '都带什么呀？']);
  }
});

test('handed over before the first friend has written, dots asks him as well, and he answers under that; what somebody types on Ava\'s phone it does not see until Mia shows it that, before the list or after', async () => {
  const FULL = '出摊谁带什么？\n阿乐：桌子有 灯也拿上 九点到\n苏苏：蜡烛够了😂 袋子也带 九点到\n小雅：贴纸我带 小黑板也带 九点到';
  for (const shows of [null, 'before', 'after']) {
    const { store, s, as, chat, said, until } = await demo({ chinese: true, replyDelay: UNHURRIED }), c = chat('chat-stall'), list = (text) => () => c.outcomes?.find((o) => o.sourceId === q.id && o.status === 'proposed' && o.text === text);
    const q = await as('mia', () => store.sendMessage('chat-stall', { text: '出摊谁带什么？' })), full = shows ? FULL.replace(/小雅：.*/, '小雅：贴纸我带') : FULL;
    const goal = await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/dots', messageId: q.id, text: '', until: new Date(Date.now() + 5 * 36e5).toISOString() })), unseen = () => store.snapshot('mia').messages.find((m) => m.id === goal.id).assist.unseen;
    if (shows) {
      const typed = await as('ava', () => store.sendMessage('chat-stall', { text: '贴纸我带' }));
      assert.deepEqual([mayRead(s, c, typed, 'mia/dots'), unseen()], [false, [typed.id]]);
      if (shows === 'after') await until('the list without her', list(full.replace(/小雅：.*/, '小雅：还没说'))); // a row that the app does not show while something of hers is unseen
      await as('mia', () => store.show(goal.id, unseen()));
      assert.deepEqual([mayRead(s, c, typed, 'mia/dots'), unseen()], [true, undefined]);
    }
    assert.equal((await until('the whole list', list(full))).heldFor, 'mia', shows);
    assert.deepEqual([c.outcomes.length, said('chat-stall').filter(([uid]) => uid === 'mia/dots').map(([, text]) => text)], [1, [`帮米粒问一下：@leo @sora${shows ? '' : ' @ava'} 出摊谁带什么？`]], 'who has written is not reminded');
    assert.ok(s.messages.filter((m) => m.conversationId === c.id && m.seq > q.seq && ['leo', 'sora'].includes(m.senderId)).every((m) => m.linked && mayRead(s, c, m, 'mia/dots')));
  }
});

test('what Mia writes at the sheet of a card that a friend has put up goes to dots alone: a time it asks him for, and where she names none nobody hears of it', async () => {
  const ASK = '帮米粒问一下：', CARD = '老地方火锅，阿乐订位，小雅带蛋糕';
  for (const [text, says, card] of [['改到周日晚上七点', `${ASK}周日晚上七点，行吗？`, `周日 19:00 ${CARD}`], ['晚一小时', `${ASK}周五晚上八点，行吗？`, `周五 20:00 ${CARD}`], ['我去不了了', '你哪天有空？'], ['那天不行', '你哪天有空？'], ['换个地方', '这句没写进去：“换个地方”']]) {
    const { store, s, as, chat, until } = await demo({ chinese: true }), at = s.messages.length, c = chat('chat-birthday'), wrote = () => s.messages.slice(at).filter((m) => m.senderId === 'mia/dots');
    store.connections.set('mia', 1);
    await as('mia', () => store.respondOutcome(c.id, 'o-birthday', { action: 'decline', text, goesTo: 'mia/dots' }));
    await until(`an answer to ${text}`, () => wrote().length);
    if (card) await until(`the card for ${text}`, () => c.outcomes.some((o) => o.heldFor === 'mia' && o.text === card));
    await wait(30);
    assert.deepEqual([wrote().map((m) => [m.text, m.privateTo ?? null]), c.outcomes.filter((o) => o.id !== 'o-cake').length], [[[says, card ? null : 'mia']], card ? 2 : 1], text);
  }
});

test('what whoever runs the demo has looked at on a friend\'s phone is theirs to answer, also with that phone down again: no word and no tap comes in her name; what they have not looked at she answers by herself', async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), begins = async (looks) => {
    const { store, s, as, chat, until } = await demo({ chinese: true }), hers = () => s.messages.filter((m) => m.conversationId === 'chat-ava' && m.senderId === 'ava' && m.seq > from).map((m) => m.text), from = s.messages.at(-1).seq;
    for (const uid of ['mia', 'ava']) store.connections.set(uid, 1); // as on the page, where both phones are on
    Object.assign(store, { shown: (uid) => uid === 'mia', used: (uid) => uid === 'mia', seen: (uid, c) => looks.value && uid === 'ava' && c.id === 'chat-ava' });
    await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '周四下午三点', messageId: 'a5' }));
    await until('the question', () => s.messages.some((m) => m.conversationId === 'chat-ava' && m.senderId === 'mia/dots' && m.goalId && !m.privateTo));
    return { store, s, as, chat, until, hers };
  };
  const seen = await begins({ value: true });
  await wait(300);
  assert.deepEqual([seen.hers(), seen.chat('chat-ava').outcomes ?? []], [[], []]);
  const looks = { value: false }, not = await begins(looks), card = await not.until('the card', () => not.chat('chat-ava').outcomes?.[0]);
  assert.deepEqual(not.hers(), ['行呀']);
  // The card goes to her; one who has looked at it taps it themselves.
  looks.value = true;
  await not.as('mia', () => not.store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
  await wait(300);
  assert.equal(card.status, 'proposed');
  // And what they write there as her nobody answers in Mia's name, who is them as well.
  const at = not.s.messages.findLast((m) => m.conversationId === 'chat-ava').seq;
  await not.as('ava', () => not.store.sendMessage('chat-ava', { text: '等下 周四我可能要加班 先别定' }));
  await wait(300);
  assert.deepEqual([not.s.messages.filter((m) => m.conversationId === 'chat-ava' && m.seq > at).map((m) => m.senderId), card.status], [['ava'], 'proposed']);
});

// What 小雅 answers in words of her own while whoever runs the demo has her phone in hand, to dots who asks for Mia: about her own message (`a5`), or about a plan with nothing brought along. Several lines have a | between them. She replies by hand, so that it goes whatever it says, or writes under the strip (`by`).
const answered = async (goal, says, { about = 'a5', by } = {}) => {
  const { store, s, as, chat, until } = await demo({ chinese: /\p{sc=Han}/u.test(goal) }), c = chat('chat-ava'), at = c.lastSeq, dots = (alone) => s.messages.filter((m) => m.conversationId === 'chat-ava' && m.senderId === 'mia/dots' && m.seq > at && !m.privateTo === !alone);
  store.connections.set('mia', 1);
  store.used = (uid) => uid === 'ava';
  const mine = (text, messageId) => as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text, ...(messageId && { messageId }) })), say = (text, link) => as('ava', () => store.sendMessage('chat-ava', { text, ...link }));
  await mine(goal, about);
  const asks = await until('the question', () => dots().at(-1)), was = () => c.outcomes?.map((o) => o.text).join() ?? '', now = () => [was(), dots(true).length, dots().length].join();
  for (const text of says.split('|')) {
    const before = now();
    await say(text, { replyToId: asks.id, ...(by === 'strip' && { linked: true }) });
    for (let i = 0; i < 40 && now() === before; i += 1) await new Promise((r) => setTimeout(r, 5));
  }
  return { store, s, as, c, until, mine, say, dots, card: was(), tells: dots(true).at(-1)?.text };
};
const PLAN = { about: null }, STRIP = { by: 'strip' };
test('what 小雅 answers on her own phone to dots comes to Mia as a card, or as a word for her alone; no card quotes her back at herself, and an hour that nobody named stands on none', async () => {
  const DAY = '周四下午可以', EN = 'Thursday afternoon works', COFFEE = '约她周日喝咖啡', CUP = 'coffee with Ava on Sunday', hour = '小雅周四下午可以。几点好？', no = '小雅周四下午不行。换哪天问她？', yours = '小雅回了。你来回吧。';
  await Promise.all([[DAY, '可以呀', null, hour], [DAY, '好呀 几点', null, hour], [DAY, '行 在哪见', null, hour], [DAY, '可以 来我家吧', null, hour], [DAY, '好 我带蛋糕', null, hour], [EN, "ok, I'll bring cake", null, 'Ava can do Thursday afternoon. What time?'], [DAY, '周四没问题', null, hour], [DAY, '四点半可以吗', '周四下午四点半，看贴纸'], [DAY, '五点行不', '周四下午五点，看贴纸'],
    [DAY, '周四不行 周五下午三点吧', '周五下午三点，看贴纸'], [DAY, '周四不行 周五下午吧', null, '小雅周五下午可以。几点好？'], [EN, 'ok, at five?', 'Thursday at 5 pm, seeing the stickers'], [EN, 'yes please', null, 'Ava can do Thursday afternoon. What time?'],
    [DAY, '周四没空 我要开会', null, no], [DAY, '不太行诶', null, no], [EN, "sorry, can't", null, "Ava can't do Thursday afternoon. Which other day?"], [DAY, '好 但别带阿乐', null, yours], [DAY, '可以 我请假试试', null, yours], [DAY, '我再看看', null],
    // One answer in pieces, and one that is taken back.
    [DAY, '可以呀|四点吧 老地方', '周四下午四点，看贴纸', hour], [DAY, '四点可以|啊不对 五点吧', '周四下午五点，看贴纸'], [DAY, '可以呀|啊不行 我有事', null, no],
    // What the app takes for no answer is left alone, as it stands or with a day in it.
    [DAY, '你吃饭了吗', null, undefined, STRIP], [DAY, '对了 上次那家面包店周末开门吗', null, undefined, STRIP], [DAY, '你猜', null, undefined, STRIP], [EN, 'the cat is sick', null, undefined, STRIP],
    // Of two days she picks one.
    ['周六下午或者周日都行', '周日吧', null, '小雅周日可以。几点好？'], ['周六下午或者周日都行', '周六下午四点', '周六下午四点，看贴纸'], ['周六下午或者周日都行', '不行诶', null, '小雅周六下午和周日不行。换哪天问她？'],
    // The same for a plan with nothing brought along.
    [COFFEE, '可以呀', null, '小雅周日可以。几点好？', PLAN], [COFFEE, '可以呀 三点行吗', '周日 15:00 一起喝咖啡', undefined, PLAN], [COFFEE, '可以呀|六点吧', '周日 18:00 一起喝咖啡', '小雅周日可以。几点好？', PLAN], [COFFEE, '不行诶', null, '小雅周日不行。换哪天问她？', PLAN],
    [COFFEE, '周日不行 我得搬家', null, '小雅周日不行。换哪天问她？', PLAN], [COFFEE, '周日不行 周六四点可以', '周六 16:00 一起喝咖啡', undefined, PLAN], [COFFEE, '可以啊 等我发工资', null, yours, PLAN], [COFFEE, '可以 我请假试试', null, yours, PLAN], [COFFEE, '你吃饭了吗', null, undefined, { ...PLAN, ...STRIP }], [COFFEE, '看情况吧', null, undefined, PLAN],
    [CUP, 'sure, at three?', 'Sunday 15:00, coffee together', undefined, PLAN], [CUP, "yes, can't wait!", null, 'Ava can do Sunday. What time?', PLAN], [CUP, 'yes I saw your message', null, undefined, { ...PLAN, ...STRIP }], [CUP, "sure, if it doesn't rain", null, 'Ava has answered. It is your turn.', PLAN], // an if waits for Mia's tap
  ].map(async ([goal, says, card, tells, more]) => { const v = await answered(goal, says, more); assert.deepEqual([v.card || null, v.tells], [card, tells], `${goal}: ${says}`); }));
});

test('to 几点好？ Mia names the hour and has the card, or leaves it to dots; to 换哪天问她？ she names a day, and 小雅 is asked about that; what is no answer dots gets by a tap alone', async () => {
  for (const [goal, more, cards] of [['周四下午可以', undefined, { 三点: '周四下午三点，看贴纸', '都行': '周四下午三点，看贴纸', '晚上七点吧': '周四晚上七点，看贴纸' }], ['约她周日喝咖啡', PLAN, { 四点半: '周日 16:30 一起喝咖啡', '你定': '周日 15:00 一起喝咖啡' }], ['约她周日喝咖啡', undefined, { 四点半: '周日下午四点半，一起喝咖啡' }]])
    for (const [mine, card] of Object.entries(cards)) {
      const v = await answered(goal, '可以呀', more), ask = v.dots(true).at(-1);
      await v.mine(mine, ask.id);
      assert.equal((await v.until(`the card for ${mine}`, () => v.c.outcomes?.[0])).text, card, `${goal} ${mine}`);
      assert.equal(v.dots().length, 1, 'she is not asked again');
    }
  for (const more of [undefined, PLAN]) {
    const v = await answered('约她周日喝咖啡', '不行诶', more), ask = v.dots(true).at(-1);
    await v.mine('周六', ask.id);
    const again = await v.until('the second question', () => v.dots()[1]);
    assert.equal(again.text, '帮米粒问一下：周六一起喝咖啡，行吗？');
    await v.say('周六下午两点可以', { replyToId: again.id, linked: true });
    assert.equal((await v.until('the card', () => v.c.outcomes?.[0])).text, more ? '周六 14:00 一起喝咖啡' : '周六下午两点，一起喝咖啡');
  }
  // 几点呀 is no answer; shown by Mia, or sent as a reply by hand, it asks her for the hour.
  const asked = '小雅问几点。你想几点？';
  assert.deepEqual([(await answered('周四下午可以', '几点呀', STRIP)).tells, (await answered('周四下午可以', '几点呀')).tells], [undefined, asked]);
  const v = await answered('周四下午可以', '几点呀', STRIP), line = v.s.messages.at(-1), goal = v.s.messages.find((m) => m.assist?.with === 'ava' && !m.assist.ended);
  await v.store.commit('message.given', () => { goal.assist.shown = { [line.id]: new Date().toISOString() }; return { id: line.id, uid: 'mia/dots' }; });
  assert.equal((await v.until('dots', () => v.dots(true)[0])).text, asked);
  await v.mine('四点', v.dots(true)[0].id);
  assert.equal((await v.until('the card', () => v.c.outcomes?.[0])).text, '周四下午四点，看贴纸');
});

test('what the made-up friends answer to an agent is plain, in both languages: it goes to it by itself, under its strip; only a question back, and what is said to a question that no words answer, is a reply by hand', async () => {
  const OWN = [['chat-stall', '出摊谁带什么？', 'Who brings what to the stall?'], ['chat-birthday', '周五谁带什么？', 'Who brings what on Friday?'], ['chat-ski', '都带什么呀？', 'What is everyone bringing?'], ['chat-stall', '大家几点到？', 'When is everyone there?'], ['chat-ski', '周末去滑雪几点出发？', 'When do we leave for the ski weekend?']];
  const GOALS = [['chat-stall', '约个时间大家聚聚', 'find a time that suits everyone'], ['chat-stall', '约大家这周末碰一下', 'find a time this weekend that suits everyone'], ['chat-stall', '约大家吃个饭', 'find an evening for dinner with everyone'], ['chat-stall', '大家周日打球', 'everyone play tennis on Sunday'], ['chat-stall', '大家周六晚上吃夜宵', 'let us all have a midnight snack on Saturday'],
    ['chat-stall', '大家周二晚上吃火锅', 'hot pot with everyone on Tuesday'], ['chat-stall', '问问大家周四行不行', 'ask everyone whether Thursday works'], ['chat-birthday', '大家周日吃饭', 'dinner with everyone on Sunday'], ['chat-ava', '约她周日喝咖啡', 'coffee with Ava on Sunday'], ['chat-ava', '约她吃个饭', 'find an evening for dinner with Ava'],
    ['chat-leo', '约阿乐吃个饭', 'find an evening for dinner with Leo'], ['chat-nina', '约娜娜吃个饭', 'find an evening for dinner with Nina'], ['chat-ava', '周四下午可以', 'Thursday afternoon works', 'a5'], ['chat-ava', '', '', 'a5'], ['chat-ava', '周六下午或者周日都行', 'Saturday afternoon or Sunday', 'a5']];
  await Promise.all([true, false].flatMap((chinese) => [...OWN.map((v) => [...v, 'own']), ...GOALS].map(async ([id, zh, en, about]) => {
    const { store, s, as, chat, until, give } = await demo({ chinese }), c = chat(id), at = c.lastSeq, text = chinese ? zh : en;
    store.connections.set('mia', 1);
    if (about === 'own') { const q = await as('mia', () => store.sendMessage(id, { text })); await give(id, { messageId: q.id, text: '', until: new Date(Date.now() + 5 * 36e5).toISOString() }); } else await give(id, { text, ...(about && { messageId: about }) });
    const asks = await until(`the question for ${text}`, () => s.messages.find((m) => m.conversationId === id && m.seq > at && m.senderId === 'mia/dots' && !m.privateTo));
    const answers = () => s.messages.filter((m) => m.replyToId === asks.id && !m.senderId.includes('/'));
    await until(`everybody's answer to ${text}`, () => asks.mentions.every((uid) => answers().some((m) => m.senderId === uid)));
    for (const m of answers()) assert.ok(m.linked, `${asks.text} ${m.text}`);
  })));
});

test('what two agents settle is a time and no quotation, and of a list that is still out dots says that it waits for replies', async () => {
  const { store, s, as, chat, until, give, goal } = await demo({ chinese: true });
  store.connections.set('mia', 1);
  await as('leo', () => store.giveGoal('chat-leo', { agentUid: 'leo/muse', text: '问问米粒哪天有空一起拍张合照' }));
  const q = await until('muse to ask', () => s.messages.find((m) => m.conversationId === 'chat-leo' && m.senderId === 'leo/muse' && !m.privateTo));
  await as('mia', () => store.giveGoal('chat-leo', { agentUid: 'mia/dots', messageId: q.id, text: '周三六点以后可以' }));
  assert.equal((await until('the card', () => chat('chat-leo').outcomes?.[0])).text, '周三晚上六点，碰个面');
  // 小雅's phone is in somebody's hand and she writes nothing: the list goes out and waits for her line. 苏苏's row may come in after it was made, and makes it anew, with another id.
  store.connections.set('ava', 1);
  store.used = (uid) => uid === 'ava';
  const { q: mine } = await own({ store, as, chat, until, give }, '出摊谁带什么？', 5);
  const list = await until('the rows of the other two', () => chat('chat-stall').outcomes?.find((o) => o.sourceId === mine.id && !/(阿乐|苏苏)：还没说/.test(o.text))), says = async () => { const { id } = await goal('chat-stall', undefined, '说好了什么？', { alone: true }); return (await until('dots', () => s.messages.find((m) => m.replyToId === id && m.senderId === 'mia/dots'))).text; };
  assert.equal(await says(), '经我手的还没有说好的，别的卡片我看不到。'); // Mia has yet to send it
  await as('mia', () => store.respondOutcome('chat-stall', list.id, { action: 'confirm' }));
  assert.deepEqual([list.status, list.unsaid, list.text.split('\n').at(-1)], ['proposed', ['ava'], '小雅：还没说']);
  assert.equal(await says(), '还等人回：出摊谁带什么？');
});

test('in a group a plan has the hour that the first friend who can names with their yes, or the one 小雅 names; a no stands in the list', async () => {
  for (const [says, card] of [['好呀', '周日 10:00 一起打球'], ['可以 下午三点吧', '周日 15:00 一起打球'], ['我去不了', '周日一起打球，行吗？\n阿乐：可以 十点吧\n苏苏：行呀\n小雅：我去不了']]) {
    const { store, s, as, chat, until } = await demo({ chinese: true });
    store.connections.set('mia', 1);
    store.used = (uid) => uid === 'ava';
    await as('mia', () => store.giveGoal('chat-stall', { agentUid: 'mia/dots', text: '大家周日打球吧' }));
    const asks = await until('the question', () => s.messages.find((m) => m.conversationId === 'chat-stall' && m.senderId === 'mia/dots' && m.goalId && !m.privateTo));
    await as('ava', () => store.sendMessage('chat-stall', { text: says, replyToId: asks.id, linked: true }));
    assert.equal((await until(`the card for ${says}`, () => chat('chat-stall').outcomes?.[0])).text, card, says);
  }
});

test('of a list dots takes out and writes in what Mia says, word for word, and names whatever it can do nothing with', async () => {
  const LIST = ['出摊谁带什么？', '阿乐：桌子有 灯也拿上 九点到', '苏苏：蜡烛够了😂 袋子也带 九点到', '小雅：贴纸我带 小黑板也带 九点到'], [Q, leo, sora, ava] = LIST;
  for (const [wish, rows, refused] of [['把“灯也拿上”和“袋子也带”去掉，再加上 米粒：桌布和零钱盒', [Q, '阿乐：桌子有 九点到', '苏苏：蜡烛够了😂 九点到', ava, '米粒：桌布和零钱盒']], ['加一条 记得带充电宝', [...LIST, '另外：记得带充电宝']], ['加上 小雅：饮料，谢谢', [Q, leo, sora, `${ava}、饮料`]],
    ['标题改成出摊清单，去掉“九点到”', [Q, '阿乐：桌子有 灯也拿上', '苏苏：蜡烛够了😂 袋子也带', '小雅：贴纸我带 小黑板也带'], '标题改成出摊清单'], ['把“好嘞”去掉', null, '把“好嘞”去掉'], ['把苏苏那一行删掉', null, '把苏苏那一行删掉'], ['桌子我来带吧，九点半集合', /\n阿乐：灯，9:00\n[^]*桌子\n另外：九点半$/]]) {
    const d = await demo({ chinese: true, replyDelay: UNHURRIED }), { store, as, until, s } = d, { plan, c } = await own(d, Q, 5), at = s.messages.length;
    await as('mia', () => store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: wish }));
    const next = await until(wish, () => c.outcomes.find((o) => o.sourceId === plan.sourceId && o.status === 'proposed' && o.id !== plan.id)), note = s.messages.slice(at).find((m) => m.senderId === 'mia/dots' && m.privateTo === 'mia');
    if (rows instanceof RegExp) assert.match(next.text, rows); else assert.deepEqual(next.text.split('\n'), rows ?? LIST, wish);
    assert.equal(note?.text, refused && `这句没写进去：“${refused}”`, wish);
  }
});

test('what Mia had dots change on a card stays changed when a friend writes on: the one that waits for her stays the one she has, and her tap finds it', async () => {
  const d = await demo({ chinese: true, replyDelay: UNHURRIED }), { store, as, until } = d, { plan, c } = await own(d, '出摊谁带什么？', 5), held = () => c.outcomes.filter((o) => o.heldFor === 'mia' && o.status === 'proposed').map((o) => [o.id, o.text]);
  await as('mia', () => store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: '把“蜡烛够了😂”去掉' }));
  const next = await until('the changed list', () => c.outcomes.find((o) => o.sourceId === plan.sourceId && o.status === 'proposed' && o.id !== plan.id));
  assert.match(next.text, /\n苏苏：袋子也带/);
  await as('ava', () => store.sendMessage('chat-stall', { text: '我妈喊我吃饭了' }));
  await wait(UNHURRIED * 8); // four times as long as dots takes to look at it
  assert.deepEqual(held(), [[next.id, next.text]]);
  assert.equal((await as('mia', () => store.respondOutcome('chat-stall', next.id, { action: 'confirm' }))).id, next.id);
  // The same of a time: moved to Saturday it was back on Thursday.
  const e = await demo({ chinese: true, replyDelay: UNHURRIED });
  await e.goal('chat-stall', undefined, '约大家周四吃火锅');
  const thursday = await e.first('chat-stall'), waits = () => e.chat('chat-stall').outcomes.filter((o) => o.heldFor === 'mia' && o.status === 'proposed').map((o) => o.text);
  await e.as('mia', () => e.store.respondOutcome('chat-stall', thursday.id, { action: 'decline', text: '改到周六' }));
  const saturday = await e.until('Saturday', () => waits().find((text) => /^周六/.test(text)));
  await e.as('ava', () => e.store.sendMessage('chat-stall', { text: '我妈喊我吃饭了' }));
  await wait(UNHURRIED * 8);
  assert.deepEqual(waits(), [saturday]);
});

test('another day for a dinner is another day and nothing else: its hour stays, and hot pot stays hot pot; an hour that Mia names counts', async () => {
  const d = await demo({ chinese: true, replyDelay: UNHURRIED }), c = d.chat('chat-stall'), waits = () => c.outcomes.findLast((o) => o.heldFor === 'mia' && o.status === 'proposed');
  await d.goal('chat-stall', undefined, '约大家周四吃火锅');
  let card = await d.first('chat-stall');
  assert.equal(card.text, '周四 19:00 一起吃火锅');
  for (const [wish, wants] of [['改到周六', '周六 19:00 一起吃火锅'], ['晚一小时', '周六 20:00 一起吃火锅'], ['还是周日吧', '周日 20:00 一起吃火锅'], ['周六下午', '周六 15:00 一起吃火锅'], ['周五八点吧', '周五 20:00 一起吃火锅']]) {
    const was = card.id;
    await d.as('mia', () => d.store.respondOutcome('chat-stall', was, { action: 'decline', text: wish }));
    card = await d.until(wish, () => waits()?.id !== was && waits());
    assert.equal(card.text, wants, wish);
  }
});

test('a list that quotes what each of them typed is agreed once Mia sends it; one that dots has put in order asks them all', async () => {
  for (const chinese of [true, false]) {
    const words = chinese ? '出摊谁带什么？' : 'Who brings what to the stall?', world = () => demo({ chinese, saidYes: true, replyDelay: UNHURRIED }), send = ({ as, store }, o) => as('mia', () => store.respondOutcome('chat-stall', o.id, { action: 'confirm' }));
    const d = await world(), { plan } = await own(d, words, 5), sent = await send(d, plan), text = (uid) => d.said('chat-stall').findLast(([who]) => who === uid)[1];
    assert.deepEqual([sent.status, sent.confirmedBy.toSorted()], ['agreed', ['ava', 'leo', 'mia', 'sora']]);
    assert.deepEqual(d.store.snapshot('sora').conversations.find((c) => c.id === 'chat-stall').outcomes.at(-1).typed, Object.fromEntries(['ava', 'leo', 'sora'].map((uid) => [uid, text(uid)])));
    // The same for a question that dots has put for her.
    const asked = await world();
    await asked.goal('chat-stall', undefined, TWO_GOALS[0][chinese ? 1 : 0]);
    assert.equal((await send(asked, await asked.first('chat-stall'))).status, 'agreed');
    // In order because Mia wanted it otherwise: then it is not what they typed, and nobody's line stands for a yes.
    const other = await world(), first = await own(other, words, 5);
    await other.as('mia', () => other.store.respondOutcome('chat-stall', first.plan.id, { action: 'decline', text: chinese ? '桌子我来带吧' : "I'll bring the table" }));
    const list = await other.until('the changed list', () => first.c.outcomes.find((o) => o.status === 'proposed' && o.id !== first.plan.id));
    assert.equal((await send(other, list)).typed, undefined);
    await other.until('everyone\'s yes', () => list.status === 'agreed');
  }
});

test('its clock is quick, and a grey line for Mia alone says to which hour it jumps: before the reminder, and before the list', async () => {
  const tonight = new Date(new Date().setHours(22, 0, 0, 0)).toISOString(), noon = new Date(new Date(Date.now() + 864e5).setHours(12, 0, 0, 0)).toISOString();
  for (const [name, ask, given, hours, reminded] of [['ten tonight', '出摊谁带什么？', { until: tonight }, ['reminds', tonight], true], ['noon tomorrow', '出摊谁带什么？', { until: noon }, ['reminds', noon], true], ['nobody is to be reminded', '出摊谁带什么？', { until: tonight, reminds: false }, [tonight], false],
    ['her own words are asked at once', '出摊谁带什么？', { until: tonight, text: '几点到也问一下' }, [tonight], true], ['dots asks them all, and they answer', null, { until: tonight, text: '出摊谁带什么、几点到，帮我问齐' }, [], true]]) {
    const { store, as, s, chat, until, give } = await demo({ chinese: true, replyDelay: UNHURRIED }), from = s.messages.length;
    const q = ask && await as('mia', () => store.sendMessage('chat-stall', { text: ask }));
    if (q) await until('Leo', () => s.messages.at(-1).senderId === 'leo');
    const remind = q && remindAt(new Date(q.createdAt), given.until); // the hour that the box names (untilThen in app.js)
    await give('chat-stall', { ...(q && { messageId: q.id }), ...(given.reminds !== false && { asksAt: remind }), ...given });
    const list = await until('the list', () => chat('chat-stall').outcomes?.at(-1)), since = s.messages.slice(from), jumps = since.filter((m) => m.system?.kind === 'jump');
    assert.deepEqual([jumps.map((m) => m.system.at), jumps.every((m) => m.privateTo === 'mia'), jumps.every((m) => m.createdAt < list.at)], [hours.map((v) => (v === 'reminds' ? remind : v)), true, true], name);
    // The line comes before what it speaks of, and nobody else has it.
    const asks = since.findIndex((m) => m.senderId === 'mia/dots' && !m.privateTo);
    assert.equal(asks >= 0, reminded, name);
    if (hours[0] === 'reminds') assert.equal(since[asks - 1], jumps[0], name);
    for (const uid of ['leo', 'sora', 'ava']) assert.ok(!store.snapshot(uid).messages.some((m) => m.system?.kind === 'jump'), name);
  }
});

test('whoever keeps dots away on a friend\'s phone has said what they say to it: the friend answers it nothing more', async () => {
  const { store, as, goal, said, until } = await demo({ chinese: true });
  let hand = 'ava';
  store.used = (uid) => uid === hand;
  await goal('chat-ava', 'a5', '周四下午三点');
  await until('dots to ask her', () => said('chat-ava').at(-1)[0] === 'mia/dots');
  await as('ava', () => store.keepAway('mia/dots'));
  hand = 'mia';
  await wait(60);
  assert.equal(said('chat-ava').at(-1)[0], 'mia/dots');
});

test('nothing is written in the name of a friend whose phone somebody has in hand; once it is put down she answers, unless somebody has for her', async () => {
  for (const [who, typed] of [['dots', null], ['dots', '周五上午'], ['Mia', null], ['the group', null]]) {
    const { store, as, chat, said, until, goal } = await demo({ chinese: true }), id = who === 'the group' ? 'chat-stall' : 'chat-ava', hers = () => said(id).filter(([uid]) => uid === 'ava').map((m) => m[1]);
    let held = true;
    store.connections.set('ava', 1);
    store.used = (uid) => uid === 'ava' && held;
    const had = hers().length;
    if (who === 'dots') await goal(id, 'a5', '周四下午三点'); else await as('mia', () => store.sendMessage(id, { text: who === 'Mia' ? '在吗' : '@ava 贴纸画好了吗', ...(who !== 'Mia' && { mentions: ['ava'] }) }));
    await wait(80); // forty seconds of the demo
    assert.deepEqual([hers().slice(had), chat(id).outcomes], [[], undefined], who);
    if (typed) await as('ava', () => store.sendMessage(id, { text: typed, replyToId: store.state.messages.findLast((m) => m.senderId === 'mia/dots').id, linked: true }));
    held = false;
    await until('her answer', () => hers().length > had);
    await wait(40);
    assert.deepEqual(hers().slice(had), [typed ?? { dots: '行呀', Mia: '在的', 'the group': '都画好啦' }[who]], who);
  }
});

test('whoever stayed silent and is asked alone says so there and answers in the group, and the list Mia has yet to send takes it in', async () => {
  for (const [chinese, text, alone, forgot, says, unsaid, row, change, kept] of [
    [true, '出摊谁带什么？', '出摊带什么？', '忘了回😂 群里说', '贴纸我带 小黑板也带 九点到', '小雅：还没说', '小雅：贴纸、小黑板，9:00', '桌子我来带吧', '米粒：桌子'],
    [true, '出摊谁带什么？', '出摊带什么？', '忘了回😂 群里说', '贴纸我带 小黑板也带 九点到', '小雅：还没说', '小雅：贴纸我带 小黑板也带 九点到'],
    [true, '大家几点到啊？', '几点到？', '忘了回😂 群里说', '九点到', '小雅：还没说', '小雅：九点到'],
    [false, 'Who brings what to the stall?', 'what are you bringing to the stall?', "oh, forgot! I'll say it in the group", "I'll bring the stickers and a chalkboard. there at nine", 'Ava: not said yet', 'Ava: stickers, chalkboard, 9:00', "I'll bring the table", 'Mia: table'],
  ]) {
    const d = await demo({ chinese }), { store, as, said, until } = d, { plan, c } = await own(d, text, 20), open = () => c.outcomes.find((o) => o.status === 'proposed'), before = plan.text;
    assert.ok(before.includes(unsaid));
    if (change) await as('mia', () => store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: change })).then(() => until('the changed list', () => open()?.text.includes(kept)));
    await as('mia', () => store.sendMessage('chat-ava', { text: alone }));
    const list = await until('her row', () => open()?.text.includes(row) && open());
    assert.deepEqual([said('chat-ava').at(-1), said('chat-stall').at(-1)], [['ava', forgot], ['ava', says]]);
    assert.deepEqual([list.heldFor, list.text.split('\n').length, !kept || list.text.includes(kept)], ['mia', before.split('\n').length + (kept ? 1 : 0), true]); // in order it has a line of hers as well
  }
  // Something else she is asked there is none of that; and once the list is out she still answers in the group, and it stays as it is.
  const d = await demo({ chinese: true }), { store, as, said, until } = d, { plan, c } = await own(d, '出摊谁带什么？', 20);
  await as('mia', () => store.respondOutcome('chat-stall', plan.id, { action: 'confirm' }));
  await until('it is agreed', () => plan.status === 'agreed');
  await as('mia', () => store.sendMessage('chat-ava', { text: '周四下午三点行吗' }));
  await until('her answer', () => said('chat-ava').at(-1)[1] === '周四三点吧 我带过去');
  await as('mia', () => store.sendMessage('chat-ava', { text: '出摊带什么？' }));
  await until('her answer in the group', () => said('chat-stall').at(-1)[1] === '贴纸我带 小黑板也带 九点到');
  await wait(40);
  assert.deepEqual(c.outcomes.map((o) => [o.id, o.status]), [[plan.id, 'agreed']]);
});

test('and to a question of another kind each of them says something of their own; none of it is about a script', async () => {
  for (const [chinese, text, asks, list] of [
    [true, '大家几点到啊？', '帮米粒问一下：@sora @ava 大家几点到啊？', '大家几点到啊？\n阿乐：九点到\n苏苏：九点到\n小雅：九点到'],
    [true, '谁去过那家店', '帮米粒问一下：@sora @ava 谁去过那家店？', '谁去过那家店\n阿乐：去过一次 排队排到怀疑人生\n苏苏：没去过 想去\n小雅：路过好多次 没进去过'],
    [true, '周六中午吃什么？', '帮米粒问一下：@sora @ava 周六中午吃什么？', '周六中午吃什么？\n阿乐：火锅 永远是火锅\n苏苏：都行 别太辣\n小雅：想吃面'],
    [true, '周六会下雨吗？', '帮米粒问一下：@sora @ava 周六会下雨吗？', '周六会下雨吗？\n阿乐：还没说\n苏苏：问住我了😂\n小雅：不知道诶'], // 我想想 says nothing yet
    [false, 'Should we bring chairs?', 'Asking for Mia: @sora @ava, should we bring chairs?', 'Should we bring chairs?\nLeo: fine with me\nSora: sure!\nAva: works for me'],
    // When everybody is free there is one time that suits them all.
    [true, '你们哪天有空？', '帮米粒问一下：@sora @ava 你们哪天有空？', '周五 10:00 碰个面'],
  ]) {
    const d = await demo({ chinese, replyDelay: UNHURRIED }), made = await own(d, text, 5);
    assert.deepEqual([made.asks.text, made.plan.text, made.plan.heldFor], [asks, list, 'mia']);
    assert.ok(!d.store.state.messages.some((m) => m.privateTo && m.senderId === 'mia/dots' && m.replyToId === made.goal.id), 'and nothing else is said to her');
  }
});

test('told to find a time and given none, dots asks Mia for one first and goes on with whatever she answers; if she does it herself, it does not', async () => {
  for (const [chinese, wish, question, answers, asks] of [[true, '帮我约个时间', '你哪天有空？', '周四下午', '帮米粒问一下：周四下午，行吗？'], [false, 'find a time with Ava', 'Which day are you free?', 'Thursday afternoon', 'Asking for Mia: Thursday afternoon, would that work?']]) {
    const { said, goal, answer, first } = await demo({ chinese }), before = said('chat-ava').length, note = await answer(await goal('chat-ava', 'a5', wish));
    assert.deepEqual([note.text, note.answers, said('chat-ava').length], [question, undefined, before]);
    await goal('chat-ava', note.id, answers);
    assert.equal((await first('chat-ava')).text, chinese ? '周四下午三点，看贴纸' : 'Thursday at 3 pm, seeing the stickers');
    assert.deepEqual(said('chat-ava')[before], ['mia/dots', asks]);
  }
  const { store, as, said, goal, answer } = await demo({ replyDelay: 5 }), before = said('chat-ava'), note = await answer(await goal('chat-ava', 'a5', 'find a time with Ava'));
  await goal('chat-ava', note.id, 'Thursday afternoon');
  await as('mia', () => store.doMyself(note.id));
  await wait(60);
  assert.deepEqual([said('chat-ava'), store.state.conversations.find((c) => c.id === 'chat-ava').outcomes], [before, undefined]);
});

test('why a day will not do Mia has told dots alone: Ava asks, dots asks Mia whether it may say it, and says nothing without her leave', async () => {
  const WHY = '周三要去医院，周四下午可以', PASS = ['mia/dots', '帮米粒问一下：周四下午，行吗？'], ASKS = ['ava', '别的天不行吗'], ONLY = ['mia/dots', '先只问周四，别的得问米粒。'], THEN = ['ava', '行 那就周四下午三点'], CARD = '周四下午三点，看贴纸';
  for (const [text, says, lines, card = CARD] of [
    [WHY, '可以说', [PASS, ASKS, ['mia/dots', '米粒周三要去医院。周四下午行吗？'], ['ava', '没事吧？那就周四下午三点']]], // she named no day: nobody had told her of one
    [WHY, '别说，接着约', [PASS, ASKS, ONLY, THEN]],
    [WHY, '可以', [PASS, ASKS, ['mia/dots', '米粒周三要去医院。周四下午行吗？'], ['ava', '没事吧？那就周四下午三点']]], // as good as the tap
    [WHY, '那周五上午十点吧', [PASS, ASKS, ['mia/dots', '帮米粒问一下：周五上午十点，行吗？'], ['ava', '行呀']], '周五上午十点，看贴纸'],
    ['我周三要陪我妈，周四下午可以', '可以说', [PASS, ASKS, ['mia/dots', '米粒周三要陪她妈。周四下午行吗？'], THEN]],
    // She has said it already, or there is nothing to say.
    ['周三要去医院别告诉她，周四下午可以', null, [PASS, ASKS, ONLY, THEN]], ['周三不行，周四下午可以', null, [PASS, ['ava', '行 三点吧']]], ['周三没空，周四下午可以', null, [PASS, ['ava', '行 三点吧']]],
  ]) {
    const { store, s, said, goal, first, until } = await demo({ chinese: true }), before = said('chat-ava').length, notes = () => s.messages.filter((m) => m.senderId === 'mia/dots' && m.privateTo === 'mia' && m.conversationId === 'chat-ava');
    await goal('chat-ava', 'a5', text);
    if (says) {
      const note = await until('dots to ask', () => notes().at(-1));
      assert.deepEqual([note.text, note.answers], [`小雅问别的天行不行。能告诉她“${text === WHY ? '周三要去医院' : '我周三要陪我妈'}”吗？`, ['别说，接着约', '可以说']], text);
      assert.doesNotMatch(JSON.stringify(store.snapshot('ava')), /医院|陪/);
      await goal('chat-ava', note.id, says);
    }
    assert.deepEqual([(await first('chat-ava')).text, said('chat-ava').slice(before)], [card, lines], `${text} ${says}`);
    assert.equal(notes().length, says ? 1 : 0, text);
    if (!says?.startsWith('可以')) assert.doesNotMatch(JSON.stringify(store.snapshot('ava')), /医院|陪/);
  }
  const { said, goal, first, until, s } = await demo(), before = said('chat-ava').length;
  await goal('chat-ava', 'a5', "I'm at the hospital on Wednesday, Thursday afternoon works");
  const note = await until('dots to ask', () => s.messages.find((m) => m.senderId === 'mia/dots' && m.answers));
  assert.deepEqual([note.text, note.answers], ["Ava asks if another day works. May I tell her “I'm at the hospital on Wednesday”?", ["Don't say why, go on", 'You may say it']]);
  await goal('chat-ava', note.id, 'You may say it');
  await first('chat-ava');
  assert.deepEqual(said('chat-ava').slice(before + 1).map(([, v]) => v), ['no other day?', "Mia says: “I'm at the hospital on Wednesday.” Would Thursday afternoon work?", 'oh, everything ok? Thursday at 3 pm then']);
});

test('dots says when it cannot follow a longer answer, and to a weekend it asks which of the two, and keeps the half of the day', async () => {
  for (const [first, notes, answers, card] of [
    ['周三要去医院，周四下午可以', ['小雅问别的天行不行。能告诉她“周三要去医院”吗？', '我没听懂。'], ['可以说，但别说太细，就说家里有事', '可以说'], '周四下午三点，看贴纸'],
    ['周三要去医院，周四下午可以', ['小雅问别的天行不行。能告诉她“周三要去医院”吗？', '我没听懂。'], ['可以告诉她，不过别讲太细', '别说，接着约'], '周四下午三点，看贴纸'],
    ['这周末下午都行', ['周六还是周日？'], ['周日'], '周日下午三点，看贴纸'], ['这周末找个下午跟小雅见一面', ['周六还是周日？'], ['周六'], '周六下午三点，看贴纸']]) {
    const world = await demo({ chinese: true }), mine = () => world.s.messages.filter((m) => m.senderId === 'mia/dots' && m.privateTo === 'mia' && m.conversationId === 'chat-ava');
    await world.goal('chat-ava', 'a5', first);
    for (const [i, answer] of answers.entries()) {
      const note = await world.until(`note ${i} of ${first}`, () => mine()[i]);
      assert.deepEqual([note.text, note.answers?.length], [notes[i], 2]);
      if (i === 1) assert.ok(!world.said('chat-ava').some(([, v]) => /医院|家里|别的得问/.test(v)), 'nothing goes to her before I have answered');
      await world.goal('chat-ava', note.id, answer);
    }
    assert.equal((await world.first('chat-ava')).text, card);
  }
});

test('on Ava\'s own phone somebody may ask as well, and a time she would rather have comes to Mia as a day and an hour', async () => {
  // A question back is no answer that goes by itself: she sends it as a reply by hand.
  const asksBack = (text) => /不行吗?$|不行吗？$/.test(text), byHand = (strip) => ({ replyToId: strip.replyToId });
  for (const [text, reply] of [['为什么周三不行', '先只问周四，别的得问米粒。'], ['周三不行吗？', '先只问周四，别的得问米粒。'], ['周四不行 周五可以吗', null]]) {
    const { store, as, said, until, goal, first, strip } = await demo({ chinese: true, replyDelay: 20 });
    await goal('chat-ava', 'a5', '周四下午三点');
    await until('dots to ask her', () => said('chat-ava').at(-1)[0] === 'mia/dots');
    await as('ava', () => store.typing('chat-ava'));
    await as('ava', () => store.sendMessage('chat-ava', { text, ...(asksBack(text) ? byHand(strip('chat-ava')) : strip('chat-ava')) }));
    if (reply) await until('dots', () => said('chat-ava').at(-1).join() === `mia/dots,${reply}`);
    else assert.equal((await first('chat-ava')).text, '周五下午三点，看贴纸');
  }
  // Whoever is Ava there names the day themselves, or asks for any other: dots asks Mia about what was asked.
  for (const [text, asks] of [['为什么周三不行', '小雅问周三为什么不行，能说吗？'], ['那别的天不行吗', '小雅问别的天行不行。能告诉她“周三要去医院”吗？']]) {
    const { store, s, as, said, until, goal, strip } = await demo({ chinese: true, replyDelay: 20 });
    await goal('chat-ava', 'a5', '周三要去医院，周四下午可以');
    await until('dots to ask her', () => said('chat-ava').at(-1)[0] === 'mia/dots');
    await as('ava', () => store.typing('chat-ava'));
    await as('ava', () => store.sendMessage('chat-ava', { text, ...(asksBack(text) ? byHand(strip('chat-ava')) : strip('chat-ava')) }));
    assert.equal((await until('dots to ask', () => s.messages.findLast((m) => m.senderId === 'mia/dots' && m.answers))).text, asks);
  }
});

test('scene 3: what dots answered in the night can be taken back, and caught up on', async () => {
  const { store, as, said, goal, answer, s } = await demo({ chinese: true });
  const told = await answer(await goal('chat-leo', undefined, '跟上新消息', { since: 3, alone: true }));
  assert.deepEqual([told.text, told.cites], ['昨晚阿乐问价目表，已经替你答了：只差蜡烛的价钱。阿乐先排别的，没有要你回的。', ['l6']]);
  // One line is unread in the group, and of that alone it tells; asked in words, without the tap that gives it the lines, it has none.
  assert.equal((await answer(await goal('chat-stall', undefined, '跟上新消息', { since: 7, alone: true }))).text, '阿乐想在出摊前先去他家试摆一次，一小时就够，在等你说哪天有空。');
  assert.match((await answer(await goal('chat-stall', undefined, '大家都说了什么', { alone: true }))).text, /^你们聊的我看不到/);
  assert.ok(said('chat-leo').some(([uid]) => uid === 'mia/dots'));
  await as('mia', () => store.deleteMessage('l5'));
  assert.ok(s.messages.find((m) => m.id === 'l5').deleted);
});

// The owner's word of 30 December: the demo shows the app as it is, and nothing on it explains that it is one and how it works.
test('no sentence of the script says that it is one, and dots never says where to tap', async () => {
  const said = (await readFile(new URL('../src/demo.js', import.meta.url), 'utf8')).replace(/(^|\s)\/\/.*$/gm, '');
  assert.doesNotMatch(said, /演示里|照着稿子|替身|\b(this|the) demo\b|follows a script|stand-in/i);
  assert.doesNotMatch(/\nconst WORDS = \{.*?\n\};/s.exec(said)[0], /点[“开下]|再点|点 AI|\btap\b/i);
});

test('dots explains and translates the demo\'s own lines for Mia alone, and says where it has none', async () => {
  const { store, as, goal, answer } = await demo(), tell = async (chat, id, text) => (await answer(await goal(chat, id, text, { alone: true }))).text;
  assert.equal(await tell('chat-stall', 's7', 'What does this mean?'), 'Sora is joking: otherwise “you” get to keep them all. What they are, and who she means, I cannot see.'); // it has that one line
  assert.equal(await tell('chat-stall', 's8', 'Help me reply'), "sure! I'm free (which day?)");
  // Without a message it has none, and says so.
  for (const words of ['Help me reply', 'What does this mean?', 'Translate', 'What did I miss?']) assert.equal(await tell('chat-ava', undefined, words), 'I cannot see what you write to each other, only what you give me.', words);
  assert.equal(await tell('chat-stall', 's8', 'Translate'), '帮阿乐问一下：出摊前先来阿乐家试摆一次？一小时就够，@Mia @Sora 哪天有空');
  const own = await as('ava', () => store.sendMessage('chat-stall', { text: 'Vi ses på lørdag' }));
  assert.equal(await tell('chat-stall', own.id, 'Translate'), "I can't translate this one.");
  assert.equal(await tell('chat-stall', undefined, 'Order the pizza'), "I can't do this one.");
});

test('what Ava answers belongs to the goal for which dots asked her, also when Mia has given it another one since; and nothing goes wrong in the log', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  for (const [other, card, ended, asks] of [
    ['帮我起草回复', '周四下午三点，看贴纸', ['proposed', 'answered'], ['周四下午三点']], ['帮我写个收摊的通知', '周四下午三点，看贴纸', ['proposed', 'answered'], ['周四下午三点']],
    // Another time: her yes was to the first one, so she is asked about this one too, and the card has the one she was asked last.
    ['周五上午十点', '周五上午十点，看贴纸', ['continued', 'proposed'], ['周四下午三点', '周五上午十点']]]) for (const late of [false, true]) {
    const { said, until, goal, first, s } = await demo({ chinese: true, replyDelay: 8 }), before = said('chat-ava').length, asked = () => said('chat-ava').slice(before).filter(([uid]) => uid === 'mia/dots').map(([, text]) => text);
    const one = await goal('chat-ava', 'a5', '周四下午三点');
    await until('dots to ask her', () => asked().length);
    if (late) await until('her answer', () => said('chat-ava').at(-1)[0] === 'ava'); // and dots has yet to make a card of it
    const two = await goal('chat-ava', 'a5', other), state = () => [one, two].map(({ id }) => s.messages.find((m) => m.id === id).assist.ended);
    if (late && ended[0] === 'continued') {
      // She had answered: the first time is a card already, and the second one takes its place.
      await until(`the card for ${other}`, () => s.conversations.find((c) => c.id === 'chat-ava').outcomes?.some((o) => o.text === card));
      assert.deepEqual([asked().length, state()[1]], [2, 'proposed']);
      continue;
    }
    await first('chat-ava', card);
    await until(`both over, with ${other}`, () => state().every(Boolean));
    assert.deepEqual([state(), asked()], [ended, asks.map((time) => `帮米粒问一下：${time}，行吗？`)], `${other} ${late}`);
  }
  assert.deepEqual(log.mock.calls.map(({ arguments: v }) => v), []);
});

test('what a friend asks Mia back while she is away goes to dots, where the strip would have stood over it, and dots answers first; what asks nothing stays between the two, and so does all of it with the switch off', async () => {
  for (const [chinese, mine, back, first, plain] of [[true, '周日一起打球吗', '行 几点', '米粒现在不在，看到了会回。', '晚安'], [false, 'hot pot on Sunday evening?', 'sure, what time', 'Mia is not here right now, and will answer later.', 'good night']]) {
    const { store, s, as, said, until } = await demo({ chinese }), line = (id) => s.messages.findLast((m) => m.conversationId === 'chat-leo' && m.senderId === id);
    const writes = async (text, answers = 1) => { const n = said('chat-leo').length; await as('mia', () => store.sendMessage('chat-leo', { text })); await until(`an answer to ${text}`, () => said('chat-leo').length > n + answers); await wait(40); return said('chat-leo').slice(n + 1); };
    assert.deepEqual([await writes(mine, 2), line('leo').also, s.given['mia/dots'][line('leo').id]], [[['leo', back], ['mia/dots', first]], 'mia', 'away']);
    assert.ok(!('also' in store.snapshot('mia').messages.find((m) => m.id === line('leo').id))); // that it stood there is told to nobody
    const [[uid, night], ...more] = await writes(plain);
    assert.deepEqual([uid, more, line('leo').also, line('leo').text], ['leo', [], undefined, night]);
    await as('mia', () => manageAgent(store, 'mia', { action: 'undelegate', uid: 'mia/dots' }));
    assert.deepEqual([(await writes(mine)).length, line('leo').also], [1, undefined]);
  }
});

test('a friend answers the line Mia writes, whatever stands above it: only a yes gets a yes, and a question of hers is no answer to that of Leo\'s agent', async () => {
  const leo = new Date().getDay() === 2 ? '周二我不行 周三晚上呢' : '行 几点'; // who has something else on Tuesday
  for (const [id, uid, lines] of [['chat-ava', 'ava', [['你在哪', '在家画画'], ['晚安', '晚安'], ['谢谢你', '客气啥'], ['在吗', '在的'], ['晚上吃什么', '想吃面'], ['好呀', '行呀'], ['都行', '行呀'], ['周四一起吃饭吗', '那天不行 周五上午十点可以吗']]],
    ['chat-stall', 'leo', [['周四晚上火锅吗', '行 几点'], ['周五晚上火锅吗', '周五晚上娜娜生日呀 换一天？'], ['周五晚上你有空吗', '周五晚上娜娜生日呀 换一天？'], ['周五晚上七点行吗', '周五晚上娜娜生日呀 换一天？'], ['今晚打游戏吗', leo], ['周二晚上唱歌去吧？', '周二我不行 周三晚上呢'], ['周六会下雨吗', '我想想'], ['好冷啊', '是啊']]],
    [null, 'leo', [['周日晚上火锅吗', '行 几点'], ['周日晚上七点火锅吗', '可以呀'], ['有人要奶茶吗', '我要！']]]]) for (const [text, reply] of lines) {
    const asked = !id && text === '周日晚上火锅吗', d = await demo({ chinese: true, ...(asked && { replyDelay: UNHURRIED }) }), { store, as, said, until, chat } = d, chatId = id ?? (await as('mia', () => store.createConversation({ type: 'group', title: '周末', memberIds: ['leo', 'ava'] }))).id, before = said(chatId).length;
    store.connections.set('mia', 1); // she is there, or dots would answer in her place
    if (asked) {
      // Dots asks the other one, and the list settles something.
      assert.equal((await own(d, text, 5, '', chatId)).plan.text, '周日晚上火锅吗\n阿乐：行 几点\n小雅：我可以');
      continue;
    }
    await as('mia', () => store.sendMessage(chatId, { text }));
    await until(`an answer to ${text}`, () => said(chatId).length === before + 2);
    await wait(30);
    assert.deepEqual([said(chatId).slice(before + 1), chat(chatId).outcomes], [[[uid, reply]], undefined], text);
  }
});

test('a no under the card gets no cheer, and another time typed there changes nothing: a friend says where to tap', async () => {
  const card = async (typed) => { // of a talk of her agent's, or put up by Leo's when she had answered it herself
    const d = await demo({ chinese: true });
    if (typed) await d.as('mia', () => d.store.sendMessage('chat-stall', { text: '周三晚上可以' }));
    else await d.goal('chat-stall', 's8', '周三五点以后');
    d.store.connections.set('mia', 1);
    return { ...d, o: await d.waiting('chat-stall'), say: (text) => d.as('mia', () => d.store.sendMessage('chat-stall', { text })), last: () => d.said('chat-stall').at(-1).join() };
  };
  for (const typed of [false, true]) {
    const NOD = typed ? '那你点下“可以”呀😂' : '试摆的时间 你点下“可以”呀😂'; // the card of a talk Ava does not see, so he says what it is about
    for (const text of ['周三不行，周四晚上七点吧', '八点行吗', '晚一小时行吗', '要不周四下午？', '周三不行，周二晚上可以']) {
      const { chat, until, say, last, o } = await card(typed);
      await say(text);
      await until(`an answer to ${text}`, () => last() !== `mia,${text}`);
      await wait(40);
      assert.deepEqual([last().replace(/^\w+,/, ''), o.status, o.text, chat('chat-stall').outcomes.length], [typed ? '那你点下“换个时间”呀😂' : '试摆想换时间 就点下“换个时间”呀😂', 'proposed', '周三 18:00 在阿乐家试摆一次', 1], `${typed} ${text}`);
    }
    for (const [text, reply] of [['不行，我去不了', '那你哪天行'], ['不可以', '那你哪天行'], ['不去了', '那你哪天行'], ['周三不行', '那你哪天行'], ['周三可以吗？我再看看', null], ['我晚点回你', null], ['在哪儿试摆？要带什么吗', typed ? '阿乐家 我带几个蜡烛去' : '我家 人来就行'], ['周三晚上可以', NOD], ['行吧，不过我可能晚到十分钟', NOD]]) {
      const { chat, until, say, last, o } = await card(typed);
      await say(text);
      await until(`an answer to ${text}`, () => last() !== `mia,${text}`);
      await wait(40);
      if (reply) assert.equal(last().replace(/^\w+,/, ''), reply, text);
      assert.deepEqual([o.status, chat('chat-stall').outcomes.length], ['proposed', 1], text);
    }
    // After a no a yes is none to this card: its one "可以" confirms what she has just refused.
    const { until, say, last } = await card(typed);
    await say('不行，我去不了');
    await until('Leo', () => last() === 'leo,那你哪天行');
    await say('好的');
    await until('an answer', () => last() !== 'mia,好的');
    assert.doesNotMatch(last(), /可以/);
  }
});

// Most people do not refuse with "不行". What a friend says then has to be worth nothing as a yes, and the card may change only for another time.
test('under the card that waits for her nothing but a yes of Mia\'s gets one from a friend, however she puts it, and it changes for no day but the one she would rather have', async () => {
  const WHICH = '那你哪天行', LATER = '不急', TAP = '试摆的时间 你点下“可以”呀😂', LINES = [
    // She cannot, and says so in words that no list has.
    ...['周三我加班', '哎周三晚上我有课', '那天我值班，溜不掉', '可能够呛…周三事儿有点多', '周三？我人在外地呢', '抱歉抱歉，周三实在抽不开身', '不太行欸', '周三晚上得带娃，没人接手', '我那天怕是去不成了🥲', '六点我还堵在路上呢，没戏', '家里周三来亲戚，走不开',
      '刚看到，周三我去不鸟', '别等我了，周三我没空🙏', '我周四才回来', '我八点下班', '下周吧', "I'm working on Wednesday", "sorry, stuck at work until nine", "Thursday I'm out of town"].map((v) => [v, WHICH]),
    ...['去不了啊😭', '呜呜我也想去，但是真不行', "can't make it", '那天不方便哎', '那天不行', '不去了', '改天吧', '下次吧'].map((v) => [v, WHICH]),
    // Another day or hour instead.
    ...[['周三我不行诶，周四晚上六点行不行', '周四 18:00'], ['哎呀周三要加班😭 周六下午可以不', '周六 15:00'], ['那天有事，改周日晚上呗', '周日 18:00'], ['周三不得行，礼拜天中午咋样', '周日 12:00'], ['能不能挪到周二？周三真去不了', '周二 18:00'], ['周三我人在外地嘞，周六回来，周六晚上搞？', '周六 18:00'],
      ['完蛋 那天约了牙医🦷 周四行吧', '周四 18:00'], ['可以晚一天嘛 周四同一时间', '周四 18:00'], ['周日上午十点行吗🤣', '周日 10:00'], ['周三六点我可能刚下班，晚半小时行不', '周三 18:30'], ['周四不行嘛？周三有点悬', '周四 18:00'], ['周四晚上晚一点', '周四 18:00'],
      ['6号不行，7号晚上七点吧', '周四 19:00'], ['1月8号可以吗', '周五 15:00']].map(([v, time]) => [v, null, time]),
    // Neither: it is not settled yet, or a yes with something to it, or a question. A day on which something else happens is no wish.
    ...['等我看下排班哈，晚上回你', '先别算我死的，明天给你准信', '我问下我对象，她那天好像也约了我', '周四再说', '明天再定吧', '晚点说', '我得再想想', '让我想想', '你们先摆，我晚点到', "I'll think about it", "I'll let you know tomorrow"].map((v) => [v, LATER]),
    ...['可以是可以，但我九点前得走🥲', '行啊 不过阿乐你家猫得关起来，我过敏😂', '我没问题，就是得有人来地铁站捞我一下', '可以但别指望我搬重的，腰还没好', '算我一个', '我都可以', '随便哪天', '周三晚上可以，我带桌布'].map((v) => [v, TAP]),
    ['2月20号可以吗', '试摆想换时间 就点下“换个时间”呀😂'], // a date too far off for the script: it says yes to none that the card does not have
    ['试摆是要摆啥呀，我需要带东西不', '我家 人来就行'], ['大概要弄多久啊？', '我想想'], ['emmm周三我得接娃，能带着一起去吗', '我想想'], ['周五晚上火锅吗', '周五晚上娜娜生日呀 换一天？'], ['哈哈哈', '哈哈哈'],
    // A time with anything else in the line is none for the plan, and small talk is small talk.
    ['今天好冷啊', '是啊'], ['晚上好', '嗨'], ['别周三啊，周五下班我直接冲过去', WHICH], ['周日我要去爬山', WHICH], ['几点结束？', '我想想'],
    // What is asked of the plan is answered of the plan; of the stall, where it is named.
    ['几点集合呀', '六点'], ['要带什么吗', '我家 人来就行'], ['出摊要带什么', '桌子有 灯也拿上 九点到'],
  ];
  itIs('2027-01-05T10:00'); // a Tuesday: the stall is on the Saturday of the week after, and this weekend comes before it
  try { await Promise.all(LINES.map(async ([text, reply, time]) => {
    const { store, as, chat, said, until, goal, waiting } = await demo({ chinese: true });
    await goal('chat-stall', 's8', '周三晚上可以');
    const card = await waiting('chat-stall');
    await as('mia', () => store.sendMessage('chat-stall', { text }));
    if (time) reply = '试摆想换时间 就点下“换个时间”呀😂';
    const answer = await until(`an answer to ${text}`, () => said('chat-stall').at(-1)[0] !== 'mia' && said('chat-stall').at(-1)[1]);
    await wait(40);
    const en = { [WHICH]: 'so which day works for you?', [LATER]: 'no rush' }[reply];
    assert.deepEqual([[reply, en].includes(answer) ? reply : answer, card.status, chat('chat-stall').outcomes.length], [reply, 'proposed', 1], text);
  })); } finally { itIs('2027-01-04T10:00'); }
});

test('the practice run comes before the stall: a day that does not Leo turns down, whether it is typed as an answer or under the card, and dots where it was wanted in the field', async () => {
  const LATE = '1月9号就出摊了😂 那之前呢', { store, as, chat, said, until, waiting, s } = await demo({ chinese: true }), last = () => said('chat-stall').at(-1).join(), say = (text) => as('mia', () => store.sendMessage('chat-stall', { text }));
  await say('周六可以');
  await until('Leo', () => last() === `leo,${LATE}`);
  await say('那周四晚上');
  const card = await waiting('chat-stall');
  assert.equal(card.text, '周四 18:00 在阿乐家试摆一次');
  await say('周日下午行吗');
  await until('Leo once more', () => last() === `leo,${LATE}`);
  assert.deepEqual([card.status, chat('chat-stall').outcomes.length], ['proposed', 1]);
  const d = await demo({ chinese: true });
  await d.goal('chat-stall', 's8', '周三五点以后');
  await d.as('mia', async () => d.store.respondOutcome('chat-stall', (await d.waiting('chat-stall')).id, { action: 'decline', text: '周日下午' }));
  await d.until('dots to say why, to her alone', () => d.s.messages.some((m) => m.senderId === 'mia/dots' && m.privateTo === 'mia' && m.text === '1月9号就出摊了，那之前你哪天有空？'));
  assert.deepEqual([d.chat('chat-stall').negotiations.map((n) => n.status), d.chat('chat-stall').outcomes.length], [['unsettled'], 1]);
  assert.ok(!s.messages.some((m) => /周日 1/.test(m.text)));
});

test('a day that Mia names is an answer to which day suits her only where she says that she can, and nothing else', async () => {
  itIs('2027-01-05T10:00'); // a Tuesday: this weekend comes before the stall
  try { await Promise.all([['周日我要去爬山', '那你哪天行'], ['我周日要加班', '那你哪天行'], ['周六几点集合呀', '九点到'], ['今天好冷啊', '是啊'], ['晚上好', '嗨'], ['周五我请大家喝奶茶', '那你哪天行'], ['周六我去不了', '那你哪天行'],
    ['周日', null, '周日 18:00'], ['周日可以', null, '周日 18:00'], ['我周日下午有空', null, '周日 15:00'], ['周四晚上都行', null, '周四 18:00'], ['周四七点以后', null, '周四 19:00'], ['周日我要去爬山，周六可以', null, '周六 18:00'], ['周日行吗', null, '周日 18:00'], ['周四吧，三点我有个会', null, '周四 18:00'], ['我周四下班后可以', null, '周四 18:00'], ['周四应该可以', null, '周四 18:00'], ['周四好', null, '周四 18:00'], ['随便哪天', null, '周三 18:00'], ['周四好像要下雨', '那你哪天行'], ['周日店开门吗', '我想想'],
    ['晚点说', '不急'], ['周四没时间', '那你哪天行'], ['我周四不太方便', '那你哪天行'],
    ...['周四或者周五都行', '只有周四有空', '我周四比较方便', '周四没安排', '我选周四', '周四有时间', '周四一整天都行', '周四之后都行', '周四晚饭后'].map((v) => [v, null, '周四 18:00']),
    ["I'm hiking on Thursday", 'so which day works for you?'], ['I work on Thursday', 'so which day works for you?'], ['Thursday or Friday', null, 'Thursday 18:00'], ["I'm free after work on Thursday", null, 'Thursday 18:00'],
  ].map(async ([text, reply, time]) => {
    const chinese = /\p{Script=Han}/u.test(text), { store, as, chat, said, until } = await demo({ chinese });
    await as('mia', () => store.sendMessage('chat-stall', { text }));
    if (time) return assert.equal((await until(`a card after ${text}`, () => chat('chat-stall').outcomes?.[0])).text, chinese ? `${time} 在阿乐家试摆一次` : `${time}, trying the stall out at Leo's`, text);
    assert.equal(await until(`an answer to ${text}`, () => said('chat-stall').at(-1)[0] !== 'mia' && said('chat-stall').at(-1)[1]), reply, text);
    await wait(60);
    assert.equal(chat('chat-stall').outcomes, undefined, text);
  })); } finally { itIs('2027-01-04T10:00'); }
});

// Lines that models wrote for people who know nothing of the script (testing's talk/).
test('where a line names one day and says that she can, but not plainly, Leo asks about that day, and a yes brings the card for it', async () => {
  itIs('2026-12-24T10:00'); // a Thursday, nine days before the stall
  const answered = async (text, ...more) => {
    const { store, as, chat, said, until } = await demo({ chinese: /\p{Script=Han}/u.test(text) }), out = [];
    for (const line of [text, ...more]) {
      const at = said('chat-stall').length;
      await as('mia', () => store.sendMessage('chat-stall', { text: line }));
      out.push(await until(`an answer to ${line}`, () => said('chat-stall')[at + 1]?.[1]));
      await wait(40);
    }
    return [...out, chat('chat-stall').outcomes?.[0].text.match(/^.*?\d+:\d+/)[0]];
  };
  try {
    await Promise.all([
      ['周三晚上七点后我有空嗷', '周三你行吗？', '行', '周三六点以后可以', '周三 19:00'], ['我周日晚上有空鸭🦆', '周日你行吗？', '可以', '我也可以', '周日 18:00'], ['emmm我只有下周四晚上得空', '下周四你行吗？', '嗯', '我也可以', '周四 18:00'],
      ['下周四下午我早下班，四点能到', '下周四你行吗？', '嗯嗯', '我也可以', '周四 16:00'], ['我下周一白天休息，白天来呗', '下周一你行吗？', '行啊', '我也可以', '周一 15:00'], ['下周五我请假了，随便挑时间', '下周五你行吗？', '可以的', '我也可以', '周五 18:00'],
      ['下周三中午能抽一小时，够了吧', '下周三你行吗？', '行', '周三六点以后可以', '周三 18:00'], ['下周末之前的话，就下周三吧我轮休', '下周三你行吗？', '对', '周三六点以后可以', '周三 18:00'], ['这周末两天都行，看苏苏', '这周六你行吗？', '行', '我也可以', '周六 18:00'],
      ['明晚吧明晚，顺便蹭个饭嘿嘿', '明晚娜娜生日呀 换一天？', '行', '那你哪天行', undefined], ['明天中午吧，午休溜过去一趟hhh', '明天你行吗？', '行，几点？', '我也可以', '周五 12:00'], ['周日休息', '周日你行吗？', '好呀', '我也可以', '周日 18:00'], ['周末吧', '周六你行吗？', '行', '我也可以', '周六 18:00'],
      // A no is for the day it stands with, and any day but one is another one.
      ['下周末之前除了周三我都可以', '周四你行吗？', '行', '我也可以', '周四 18:00'], ['周六周日选一个，我都空着呢', '周六你行吗？', '行', '我也可以', '周六 18:00'],
      // Noon stays noon, a day named at the end of a longer line is no question, and one can be free in many words.
      ['thursday lunchtime could work', 'Thursday works for you?', 'yes', 'works for me too', 'Thursday 12:00'], ['fri the day before the stall is my only one tbh', 'Friday works for you?', 'yes', 'works for me too', 'Friday 15:00'], ['周四午休可以', '周四你行吗？', '行', '我也可以', '周四 12:00'],
      ['我都可以，就下周四不行。。哦那我直接说下周三吧', '下周三你行吗？', '行', '周三六点以后可以', '周三 18:00'], ['俺周六全天待命🫡', '周六你行吗？', '行', '我也可以', '周六 18:00'],
      // The other half of the day, an hour named as a limit, and of two days the one without the dinner.
      ['周日上午不行 下午随叫随到', '周日你行吗？', '行', '我也可以', '周日 15:00'], ['明儿个中午能抽一小时', '明天你行吗？', '行', '我也可以', '周五 12:00'], ['im good mon or wed, after 7 both days', 'Monday works for you?', 'yes', 'works for me too', 'Monday 19:00'],
      ['tmrw night or sunday, both fine by me', 'Sunday works for you?', 'yes', 'works for me too', 'Sunday 18:00'], ['any day but tues and thurs next week works for me', 'Wednesday works for you?', 'yes', 'Wednesday from six works', 'Wednesday 18:00'],
      ['除了周三，下周哪天晚上都成', '周四你行吗？', '行', '我也可以', '周四 18:00'], ['um sunday is best for me, sat is packed', 'Sunday works for you?', 'yes', 'works for me too', 'Sunday 18:00'], ["hmm i'm away till sunday so monday earliest", 'Monday works for you?', 'yes', 'works for me too', 'Monday 18:00'],
      ['sun pm would be perfect, one hr is plenty', 'Sunday works for you?', 'yes', 'works for me too', 'Sunday 15:00'],
      // Sora cannot on Tuesday, and says so as she does to a plain yes.
      ...['下周二上午没课，可以可以', '下周二下班我可以，七点左右到', '我下周二调休，那天都行'].map((v) => [v, '下周二你行吗？', '行', '周二不行 周三六点以后可以', '周三 18:00']),
      ['sry only just saw this. sunday arvo works', 'Sunday works for you?', 'yes', 'works for me too', 'Sunday 18:00'], ["wed's the only one i can manage this side of new year", 'Wednesday works for you?', 'yep', 'Wednesday from six works', 'Wednesday 18:00'],
      // Anything else is heard as what it is.
      ['我周日晚上有空鸭🦆', '周日你行吗？', '七点以后', '我也可以', '周日 19:00'], ['我周日晚上有空鸭🦆', '周日你行吗？', '嗯 不过得早点走', '我也可以', '周日 18:00'], ['我周日晚上有空鸭🦆', '周日你行吗？', '周一吧', '我也可以', '周一 18:00'],
      ['我周日晚上有空鸭🦆', '周日你行吗？', '不行', '那你哪天行', undefined], ['我周日晚上有空鸭🦆', '周日你行吗？', '晚点说', '不急', undefined],
    ].map(async ([line, ask, yes, also, time]) => assert.deepEqual(await answered(line, yes), [ask, also, time], line)));
    // Nothing in these says that she can; and with a no, two days or none he asks which.
    await Promise.all([...['周一我要去拔牙，想想就怕😭', '我妈周日要来，我得大扫除了', '周二开会开到九点，人都傻了', '周日那家夜市听说人超多', '周日我表姐结婚，份子钱又没了💸', '周日不太行', '周五可能不行', '我有空', '周六我不在家', '周日我不在'].map((v) => [v, '那你哪天行']),
      ['明天终于发工资啦🎉', '好呀'], ['周五那个快递到底谁签收的？', '我想想'], ['周五看电影吧', '好呀'], ['周日店开门吗', '我想想'], ...["friday i've got the dentist at 4, pray for me", 'monday nearly broke me i swear', 'I work on Thursday', 'leo is ur dog ok? you said vet on tuesday', "tuesday's my driving test, i'm not ok"].map((v) => [v, 'so which day works for you?']),
    ].map(async ([line, reply]) => assert.deepEqual(await answered(line), [reply, undefined], line)));
    // And these are plain enough, in short as well.
    await Promise.all([['i can do weds after 7', 'Wednesday from six works', 'Wednesday 19:00'], ['could do weds evening, not before 7 tho', 'Wednesday from six works', 'Wednesday 19:00'], ['周四晚上可以，七点前不行', '我也可以', '周四 19:00'], ["next fri evening? i've got the whole night", 'works for me too', 'Friday 18:00'], ['can do sat this week, not sunday pls', 'works for me too', 'Saturday 18:00'], ["anything but friday for me.. so let's say sat?", 'works for me too', 'Saturday 18:00'], ['明早我没事，十点能到不', '我也可以', '周五 10:00'], ['除了周六哪天都成，最好周日', '我也可以', '周日 18:00'],
      ['emmm下周二晚上吧', '周二不行 周三六点以后可以', '周三 18:00'], ['大后天可以，就周日那天', '我也可以', '周日 18:00'], ['明天不行，后天可以！', '我也可以', '周六 18:00'], ['周日下午吧～周六要睡懒觉😂', '我也可以', '周日 15:00'], ['我只有下周五晚上了呜呜', '我也可以', '周五 18:00'], ["ooh friday yes. i'll bring the cash box", 'works for me too', 'Friday 15:00'], ['sunday morning if ur not sleeping till noon lol', 'works for me too', 'Sunday 10:00'], ['周六吧，也就是后天，八点左右到', '我也可以', '周六 20:00'], ['hmm mon or tue, not fussed which', 'works for me too', 'Monday 18:00'], ["honestly sunday. sat i'll be dead", 'works for me too', 'Sunday 18:00'], ['saturdayyy (this one not market one lol)', 'works for me too', 'Saturday 18:00'],
    ].map(async ([line, ...out]) => assert.deepEqual(await answered(line), out, line)));
  } finally { itIs('2027-01-04T10:00'); }
});

test('what Mia says to one friend by name that friend answers and nobody else, and what is somebody\'s own they answer for', async () => {
  for (const [line, uid, words, id] of [['苏苏，蜡烛做了多少根了？', 'sora', '30 个 应该够了'], ['蜡烛卖多少钱呀', 'sora', '25 还是 30 我还在纠结😂'], ['贴纸画好了吗', 'ava', '都画好啦'], ['摊位在哪呀', 'leo', '靠门口 一进去就看到'], ['小雅你周末干嘛', 'ava', '不知道诶'], ['周三可以吗，苏苏？', 'sora', '行呀'],
    ['小雅周三生日！别忘了哈', 'ava'], ['小雅说她周五要回老家', 'ava'], ['Sora, how many candles are there?', 'sora', '30 of them, that has to do'], ['are you coming, Ava?', 'ava', "yes, I'll be a bit late though"], ['anything available on that street?', 'leo'],
    ['小雅 蛋糕订了吗', 'ava', '订好啦 栗子的', 'chat-birthday'], ['位子订好了没', 'leo', '订好了 周五七点', 'chat-birthday'], ['木屋贵不贵', 'leo', '不贵 回头再算', 'chat-ski'], ['小雅，周末有空吗', 'ava', '应该有', 'chat-ski']].map(([line, uid, words, id = 'chat-stall']) => [line, uid, words, id])) {
    const { store, as, chat, said, until } = await demo({ chinese: /\p{Script=Han}/u.test(line) }), at = said(id).length, cards = chat(id).outcomes?.length;
    await as('mia', () => store.sendMessage(id, { text: line }));
    await until(`an answer to ${line}`, () => said(id)[at + 1]);
    await wait(40);
    const [[who, text], ...others] = said(id).slice(at + 1);
    assert.deepEqual([who, words ? text : words, others, chat(id).outcomes?.length], [uid, words, [], cards], line); // and it is no answer about the stall
  }
});

test('a day around the new year is the day it is, however it is named: by its weekday, its date or its holiday', async () => {
  try {
    for (const [now, lines] of [['2026-12-25', [['周五可以', '2027-01-01'], ['下周五可以', '2027-01-01'], ['元旦可以', '2027-01-01'], ['1号行吗', '2027-01-01'], ['1月1号中午有空', '2027-01-01'], ['31号可以', '2026-12-31'], ['跨年那天可以', '2026-12-31'], ["new year's day works", '2027-01-01'], ['the 30th works', '2026-12-30']]],
      ['2026-12-31', [['明天可以', '2027-01-01'], ['元旦可以', '2027-01-01'], ['周一可以', '2027-01-04'], ['31号晚上可以', '2026-12-31']]]]) {
      itIs(`${now}T10:00`);
      await Promise.all(lines.map(async ([text, day]) => {
        const { store, as, chat, until } = await demo({ chinese: /\p{Script=Han}/u.test(text) });
        await as('mia', () => store.sendMessage('chat-stall', { text }));
        assert.equal((await until(`a card after ${text}`, () => chat('chat-stall').outcomes?.[0])).due.slice(0, 10), day, `${now} ${text}`);
      }));
    }
    // The stall's own date, more than a week away.
    itIs('2026-12-25T10:00');
    const { store, as, said, until } = await demo({ chinese: true });
    await as('mia', () => store.sendMessage('chat-stall', { text: '1月2号可以吗' }));
    await until('Leo', () => said('chat-stall').at(-1).join() === 'leo,1月2号就出摊了😂 那之前呢');
  } finally { itIs('2027-01-04T10:00'); }
});

test('handed the card that waits for Mia, dots has that and not the line under it: it asks for the time she says, and what it is about it takes from the card', async () => {
  for (const [chinese, under, words, asks, text] of [[true, true, '周三晚上七点', '帮米粒问一下：周三晚上七点，行吗？', '周三 19:00 在阿乐家试摆一次'], [true, false, '晚一小时', '帮米粒问一下：周四晚上七点，行吗？', '周四 19:00 在阿乐家试摆一次'],
    [false, true, 'an hour later', 'Asking for Mia: Thursday at 7 pm, would that work?', "Thursday 19:00, trying the stall out at Leo's"]]) {
    const { store, as, said, strip, s, waiting, first } = await demo({ chinese });
    await as('mia', () => store.sendMessage('chat-stall', { text: chinese ? '周四可以' : 'Thursday works', ...(under && strip('chat-stall')) }));
    const card = await waiting('chat-stall');
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'decline', text: words, agentUid: 'mia/dots' }));
    const next = await first('chat-stall');
    assert.deepEqual([next.text, next.required.toSorted(), said('chat-stall').at(-2)], [text, ['leo', 'mia', 'sora'], ['mia/dots', asks]]);
    assert.deepEqual(['s8', card.id].map((id) => s.given['mia/dots'][id]), [undefined, 'hand']);
  }
});

test('told a time once the practice run is settled, called off or its agent shut out, dots says that this is why, and not only that it cannot do this', async () => {
  for (const chinese of [true, false]) {
    const say = (en, zh) => (chinese ? zh : en), { store, as, goal, answer, waiting } = await demo({ chinese }), told = async (text) => (await answer(await goal('chat-stall', undefined, text))).text;
    await goal('chat-stall', 's8', say('Thursday at three', '周四下午三点'));
    const card = await waiting('chat-stall');
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'confirm' }));
    assert.equal(await told(say('Wednesday after five', '周三五点以后')), say(`This is agreed already: ${card.text}.`, `这件已经说好了：${card.text}。`));
    assert.match(await told(say('tell me what Leo eats on Friday', '告诉我阿乐周五吃了什么')), /^(I can't do this one|这件我办不了)/); // about something else
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'cancel' }));
    assert.equal(await told(say('Wednesday after five', '周三五点以后')), say(`You called this off: ${card.text}. So I asked nobody.`, `这件说过不约了：${card.text}。所以我没去问。`));
    const other = await demo({ chinese });
    await other.as('mia', () => other.store.keepAway('leo/muse'));
    assert.equal((await other.answer(await other.goal('chat-stall', 's8', say('Wednesday after five', '周三五点以后')))).text, say("You told Leo's muse to leave you alone, so I cannot talk to it.", '你不让阿乐的 muse 找你了，我没法跟它商量。'));
  }
});

test('the moment of a card is the hour that stands on it, in the morning too, whichever way I named it', async () => {
  for (const [text, hour, due] of [['周四早上八点', '周四 8:00', '2027-01-07T08:00'], ['周五上午八点半', '周五 8:30', '2027-01-08T08:30'], ['周四晚上八点', '周四 20:00', '2027-01-07T20:00'], ['早上九点周四', '周四 9:00', '2027-01-07T09:00'], ['后天中午', '周三 12:00', null]]) for (const typed of [true, false]) {
    const { store, as, chat, goal, until } = await demo({ chinese: true });
    await (typed ? as('mia', () => store.sendMessage('chat-stall', { text: `${text}可以` })) : goal('chat-stall', 's8', text));
    const card = await until(`a card for ${text}`, () => chat('chat-stall').outcomes?.[0]);
    if (due) assert.deepEqual([card.text, card.due.slice(0, 16)], [`${hour} 在阿乐家试摆一次`, due], `${text} ${typed}`);
    else assert.match(card.due, /^2027-01-06/); // Sora comes from six on Wednesday
  }
});

test('on the evening of Nina\'s dinner nobody comes to anything else: a friend says so, and the afternoon of that day is free', async () => {
  const PARTY = '周五晚上娜娜生日呀 换一天？', talk = async (chinese = true) => { const world = await demo({ chinese }), say = async (text, id = 'chat-stall') => { const at = world.said(id).length; await world.as('mia', () => world.store.sendMessage(id, { text })); return world.until(`an answer to ${text}`, () => world.said(id)[at + 1]?.[1]); }, card = () => world.until('a card', () => world.chat('chat-stall').outcomes?.findLast((o) => o.status === 'proposed')?.text); return { ...world, say, card }; };
  // Typed, and what may follow: another hour of that day, another day, or just a yes to that.
  for (const [then, says, time] of [['那下午三点呢', '我也可以', '周五 15:00'], ['那周四吧', '我也可以', '周四 18:00'], ['七点行吗', PARTY], ['好呀', '那你哪天行']]) {
    const { say, card, chat } = await talk();
    assert.deepEqual([await say('周五晚上可以'), await say(then)], [PARTY, says]);
    if (time) assert.equal(await card(), `${time} 在阿乐家试摆一次`); else assert.equal(chat('chat-stall').outcomes, undefined);
  }
  assert.equal(await (await talk(false)).say('Friday evening works'), "that's Nina's birthday. another day?");
  // Under a card that waits it is said too, and nothing changes.
  const { say, waiting } = await talk();
  await say('周四可以');
  const thursday = await waiting('chat-stall');
  assert.equal(await say('改周五晚上呗'), PARTY);
  assert.deepEqual([thursday.text, thursday.status], ['周四 18:00 在阿乐家试摆一次', 'proposed']);
  assert.equal(await say('改到周五吧'), '那你点下“换个时间”呀😂');
  // Without an hour it is the afternoon.
  const bare = await talk();
  await bare.say('周五可以');
  assert.equal(await bare.card(), '周五 15:00 在阿乐家试摆一次');
  // Told to dots it asks for another day, for Mia alone, and nobody else is bothered: that the evening is taken she has told it.
  const dots = await demo({ chinese: true });
  for (const [id, about] of [['chat-stall', 's8'], ['chat-ava', 'a5']]) {
    const had = dots.said(id).length;
    await dots.goal(id, about, '周五晚上可以');
    await dots.until('dots', () => dots.s.messages.some((m) => m.conversationId === id && m.senderId === 'mia/dots' && m.privateTo === 'mia' && m.text === '那晚你有约。你还有哪天有空？'));
    assert.deepEqual([dots.chat(id).outcomes, dots.said(id).length], [undefined, had]);
  }
  // Once the dinner is called off, the evening is free.
  const off = await talk();
  await off.as('mia', () => off.store.respondOutcome('chat-birthday', 'o-birthday', { action: 'cancel' }));
  await off.say('周五晚上可以');
  assert.equal(await off.card(), '周五 18:00 在阿乐家试摆一次');
});

test('tonight, said in the evening, is two hours from now, and later than eight a friend asks about tomorrow', async () => {
  const mine = async (text) => { const { store, as, chat, said, until } = await demo({ chinese: true }), say = (line) => as('mia', () => store.sendMessage('chat-stall', { text: line })), card = () => until('a card', () => chat('chat-stall').outcomes?.[0]); await say(text); return { say, card, last: () => said('chat-stall').at(-1).join(), until }; };
  try {
    itIs('2027-01-05T18:30');
    const early = await (await mine('今晚就行')).card();
    assert.deepEqual([early.text, Date.parse(early.due)], ['周二 20:00 在阿乐家试摆一次', Date.parse('2027-01-05T20:00')]); // by the clock here
    itIs('2027-01-05T21:00');
    const { say, card, last, until } = await mine('今晚就行');
    await until('Leo', () => last() === 'leo,今天来不及了😂 明天你行吗？');
    await say('行');
    assert.equal((await card()).text, '周三 18:00 在阿乐家试摆一次');
  } finally { itIs('2027-01-04T10:00'); }
});

test('once the plan is agreed no friend cheers a change that nobody makes: they say where to tap for it, and that is there', async () => {
  const TAP = '试摆想改 就点开卡片“想换个时间”呀😂', OUT = '试摆来不了 就点开卡片“我去不了了”呀😂';
  await Promise.all([['改到周五吧', TAP], ['周四我去不了了', OUT], ['周四不行了', OUT], ['那天不行', OUT], ['周五不行', '没事'], ['改天一起吃饭', '好呀'], ['改天吧', OUT], ['周五可以', TAP], ['周四四点吧', TAP], ['周五更好', TAP], ['早点行吗', TAP], ['太晚了吧', TAP], ['不行了，我生病了', OUT], ['周四临时有事', '啊 没事吧'], ['周五有空吗', '有 怎么了'], ['晚点说', '不急'], ['三点见', '好呀'],
    ['我去不了了', OUT], ['不去了', OUT], ['要不晚一小时？', TAP], ['周四见', '好呀'], ['好的', '👌'], ['我晚一点到', '不急'], ['桌布换成蓝的吧', '好呀'], ['周五去爬山吗', '行 几点'],
    ['几点集合呀', '三点'], ['周四几点到？', '三点'], ['要带什么吗', '我家 人来就行'], ['出摊几点到', '九点到']].map(async ([text, reply]) => {
    const { store, as, chat, said, until, goal, waiting } = await demo({ chinese: true });
    await goal('chat-stall', 's8', '周四下午三点');
    const card = await waiting('chat-stall');
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'confirm' }));
    await as('mia', () => store.sendMessage('chat-stall', { text }));
    assert.equal(await until(`an answer to ${text}`, () => said('chat-stall').at(-1)[0] !== 'mia' && said('chat-stall').at(-1)[1]), reply, text);
    assert.deepEqual(chat('chat-stall').outcomes.map((o) => o.status), ['agreed'], text);
    assert.ok(store.snapshot('mia').conversations.find((c) => c.id === 'chat-stall').outcomes[0].may.includes('decline'), 'the card does not offer another time');
  }));
  // Unless a friend has asked something since: then the day is an answer to that. The dinner in the opening world is agreed as well.
  for (const asked of [false, true]) {
    const { store, as, said, until } = await demo({ chinese: true }), last = () => said('chat-birthday').at(-1);
    if (asked) {
      await as('noah', () => store.sendMessage('chat-birthday', { text: '周六看电影去吗' }));
      await until('one who comes along', () => last()[1] === '行 几点');
    }
    await as('mia', () => store.sendMessage('chat-birthday', { text: '周六可以' }));
    assert.equal(await until('an answer', () => last()[0] !== 'mia' && last()[1]) === '那你点开卡片“想换个时间”呀😂', !asked, last()[1]); // a card that everybody there has
  }
});

test('Ava says yes to what Mia has agreed to by herself, on the page after fifteen seconds, and never while somebody has her phone', async () => {
  for (const shown of [false, true]) {
    const { store, as, chat, until, goal, first } = await demo({ chinese: true, replyDelay: 8 }), agreed = () => chat('chat-ava').outcomes.at(-1).status === 'agreed';
    await goal('chat-ava', 'a5', '周四下午三点');
    const card = await first('chat-ava');
    store.connections.set('ava', 1);
    store.shown = (uid) => uid !== 'ava' || shown;
    await as('mia', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
    await wait(8 * 9);
    assert.equal(agreed(), false);
    if (shown) { await wait(8 * 20); assert.equal(agreed(), false); } else await until('her yes', agreed);
  }
});

test('on a server of one\'s own nothing but a tap changes a card, and a friend says where to tap for another time', async () => {
  const { store, as, chat, said, until } = await demo({ chinese: true }), text = '周三不行，周五晚上七点吧';
  store.state.friends = { offset: new Date().getTimezoneOffset(), told: [] };
  await as('leo', () => store.commit('outcome.changed', () => { const o = { id: 'o-run', text: '周三 18:00 在阿乐家试摆一次', due: new Date(2027, 0, 6, 18).toISOString(), sourceId: 's8', proposedBy: 'leo', required: ['leo', 'mia', 'sora'], confirmedBy: ['leo', 'sora'], status: 'proposed', at: new Date(Date.now() - 60_000).toISOString() }; (chat('chat-stall').outcomes ??= []).push(o); return { conversationId: 'chat-stall', id: o.id }; }));
  await as('mia', () => store.sendMessage('chat-stall', { text }));
  await until('Leo', () => said('chat-stall').at(-1).join() === 'leo,那你点下“换个时间”呀😂');
  assert.deepEqual(chat('chat-stall').outcomes.map((o) => [o.text, o.status]), [['周三 18:00 在阿乐家试摆一次', 'proposed']]);
});

test('a yes typed under the card that waits for Mia\'s tap is not one yet, and Leo, whose agent put it up, says so', async () => {
  for (const [chinese, yes, nod] of [[true, '行呀', '试摆的时间 你点下“可以”呀😂'], [false, 'sure', 'for the practice run, tap “Works for me” 😂']]) {
    const { store, as, said, until, goal, waiting } = await demo({ chinese }), last = () => said('chat-stall').at(-1).join(), free = chinese ? '周三五点以后' : 'Wednesday after five';
    await goal('chat-stall', 's8', free);
    const card = await waiting('chat-stall');
    await as('mia', () => store.sendMessage('chat-stall', { text: yes }));
    await until('Leo to say so', () => last() === `leo,${nod}`);
    assert.deepEqual([card.status, card.confirmedBy.toSorted()], ['proposed', ['leo', 'sora']]);
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'confirm' }));
    await as('mia', () => store.sendMessage('chat-stall', { text: yes }));
    await until('an answer as any', () => last() !== `leo,${nod}` && last() !== `mia,${yes}`);
    assert.equal(said('chat-stall').filter(([, text]) => text === nod).length, 1);
    // She taps before Leo has answered: by then there is nothing to tap.
    const again = await demo({ chinese });
    await again.goal('chat-stall', 's8', free);
    const other = await again.waiting('chat-stall');
    await again.as('mia', () => again.store.sendMessage('chat-stall', { text: yes }));
    await again.as('mia', () => again.store.respondOutcome('chat-stall', other.id, { action: 'confirm' }));
    await again.until('an answer as any', () => again.said('chat-stall').at(-1)[0] === 'leo');
    assert.ok(!again.said('chat-stall').some(([, text]) => text === nod));
  }
});

test('no two lines of the demo share their English words and differ in Chinese: one of them would be said for the other', async () => {
  const quoted = `(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)")`, seen = new Map();
  for (const [, a, b, x, y] of (await readFile(new URL('../src/demo.js', import.meta.url), 'utf8')).matchAll(new RegExp(`both\\(${quoted},\\s*${quoted}\\)`, 'g'))) seen.set(a ?? b, new Set([...(seen.get(a ?? b) ?? []), x ?? y]));
  assert.ok(seen.size > 200);
  assert.deepEqual([...seen].filter(([, zh]) => zh.size > 1), []);
});

test('friends answer whatever Mia writes, one line after the other, in the language she wrote in, and have read it', async () => {
  const { store, as, chat, said, until, s } = await demo();
  store.connections.set('mia', 1); // Nina asks something back, and with Mia away dots would answer
  for (const [i, [text, reply]] of [['one', 'ok!'], ['two', 'cool'], ['三', '行'], ['four', 'out right now, talk later'], ['five', 'ok!'], ['haha', '😂'], ['我带蜡烛和袋子', '好嘞'], ['我也带点吃的', '那我少拿点'],
    ["I'll bring the candles", 'great, thanks'], ['在吗', '一直在😏'], ['早', '早呀'], ['晚安', '晚安'], ['好的', '嗯嗯'], ['好累', '早点歇着'], ['我带贴纸行吗', '怎么突然问这个😏']].entries()) {
    await as('mia', () => store.sendMessage('chat-nina', { text }));
    await until(`an answer to ${text}`, () => said('chat-nina').length === 6 + 2 * i);
    assert.deepEqual(said('chat-nina').at(-1), ['nina', reply]);
  }
  assert.equal(chat('chat-nina').reads.nina, s.messages.at(-1).seq);
  // In a group whoever is named answers, else who wrote last; everybody reads it.
  const { seq } = await as('mia', () => store.sendMessage('chat-stall', { text: 'look at @ava', mentions: ['ava'] }));
  await until('Ava to answer', () => said('chat-stall').at(-1)[0] === 'ava');
  await until('everybody to read it', () => ['leo', 'sora', 'ava'].every((uid) => chat('chat-stall').reads[uid] >= seq));
});

test('whoever runs the demo can be Ava', async () => {
  const { store, as, said, until, goal, first, strip } = await demo();
  // Ava's own words, typed on her side, are the answer dots waits for; the script does not speak over them.
  await goal('chat-ava', 'a5', '');
  await until('dots to ask', () => said('chat-ava').at(-1)[0] === 'mia/dots');
  as('ava', () => store.typing('chat-ava'));
  await as('ava', () => store.sendMessage('chat-ava', { text: 'sunday at noon', ...strip('chat-ava') }));
  assert.match((await first('chat-ava')).text, /^Sunday at 12 pm, seeing the stickers/);
  assert.deepEqual(said('chat-ava').filter(([uid]) => uid === 'ava').at(-1), ['ava', 'sunday at noon']);
});

test('what was under way ends with a reset', async () => {
  const { store, goal, said } = await demo({ replyDelay: 5 }), before = said('chat-ava');
  await goal('chat-ava', 'a5', '');
  await store.reset();
  await wait(80);
  assert.deepEqual([said('chat-ava'), store.state.conversations.find((c) => c.id === 'chat-ava').outcomes], [before, undefined]);
});

// Whoever runs the demo switches to Ava's phone and connects an agent of her own there.
async function avasOwn({ store, as, until }) {
  await standIn(store, 'ava', 'duet');
  return (text) => as('ava', () => store.giveGoal('chat-ski', { agentUid: 'ava/duet', text }));
}

test('the guide knows which of its steps are done, in whatever way, and a demo that starts over has none', async () => {
  for (const chinese of [true, false]) {
    const say = (en, zh) => (chinese ? zh : en), world = await demo({ chinese }), { store, as, chat, until, waiting } = world, done = () => stepsDone(store.state).map(Number).join('');
    assert.equal(done(), '0000');
    // Typed in the group, and dots had nothing to do with it. A card that still waits is not done.
    await as('mia', () => store.sendMessage('chat-stall', { text: say('Thursday works', '周四可以') }));
    const card = await waiting('chat-stall');
    assert.equal(done(), '0000');
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'confirm' }));
    assert.equal(done(), '1000');
    // Called off it cannot be played again either.
    await as('mia', () => store.respondOutcome('chat-stall', card.id, { action: 'cancel' }));
    assert.equal(done(), '1000');
    await as('mia', () => store.sendMessage('chat-ava', { text: say('Friday morning', '周五上午十点可以') }));
    assert.equal(done(), '1010');
    await own(world, say('Who brings what to the stall?', '出摊谁带什么？'), 5);
    await until('everybody in the list', () => done() === '1110');
    // Ava's list is whole once Mia is in it. Her phone is on the page, so it waits there for her.
    store.connections.set('ava', 1);
    await (await avasOwn(world))(say('Who brings what?', '谁带什么'));
    await until('Ava\'s list', () => chat('chat-ski').outcomes?.length);
    assert.equal(done(), '1110');
    await as('mia', () => store.sendMessage('chat-ski', { text: say("I'll bring snacks, at seven", '我带零食 七点出发'), ...world.strip('chat-ski') }));
    await until('Mia in it', () => done() === '1111');
    await store.reset();
    assert.equal(done(), '0000');
  }
});

test('what Mia tells Ava alone, in their own chat, Ava\'s agent puts into Mia\'s row once Ava says it: the app says whose words they are', async () => {
  for (const [chinese, words, row] of [[true, '米粒：我带雪镜和暖宝宝', '米粒：雪镜和暖宝宝'], [true, '米粒：她说带雪镜，七点到', '米粒：雪镜，七点到'], [true, '米粒：米粒带雪镜', '米粒：雪镜'], [true, '米粒带零食', '米粒：零食'], [false, 'Mia: she brings goggles', 'Mia: goggles']]) {
    const world = await demo({ chinese }), { store, as, chat, until } = world, list = () => chat('chat-ski').outcomes?.at(-1), open = chinese ? '米粒：还没说' : 'Mia: not said yet';
    store.connections.set('ava', 1);
    await (await avasOwn(world))(chinese ? '谁带什么' : 'Who brings what?');
    await until('a list without Mia', () => list()?.text.endsWith(open));
    const before = list().text;
    await as('ava', () => store.respondOutcome('chat-ski', list().id, { action: 'decline', text: words }));
    assert.equal(await until('the new list', () => list().status === 'proposed' && list().text), before.replace(open, row), words);
  }
});

test('what Ava\'s own agent brings waits for her as long as somebody has her app open, and goes on by the script otherwise', async () => {
  for (const open of [true, false]) {
    const world = await demo({ chinese: true }), { store, as, chat, until } = world, give = await avasOwn(world);
    if (open) store.connections.set('ava', 1);
    await give('周末谁带什么、几点能到，帮我问齐');
    const list = await until('a list', () => chat('chat-ski').outcomes?.at(-1)), sent = () => !list.heldFor && ['leo', 'sora'].every((uid) => list.confirmedBy.includes(uid));
    if (open) {
      await wait(80);
      assert.deepEqual([list.heldFor, list.confirmedBy], ['ava', []]);
      await as('ava', () => store.respondOutcome('chat-ski', list.id, { action: 'confirm' }));
    }
    await until('the others\' yes', sent);
    assert.deepEqual([list.status, list.confirmedBy.toSorted()], ['proposed', ['ava', 'leo', 'sora']]); // Mia is not made up
  }
});

test('the agent that Ava lets in asks in the words of her goal who brings what and when they leave', async () => {
  for (const [chinese, words, asks, list] of [
    [false, 'Who brings what this weekend, and when do we leave? Ask everyone for me', 'Asking for Ava: who brings what this weekend, and when do we leave? @leo @sora @mia', /^Who brings what this weekend, and when do we leave\?\nLeo: snow chains and the big pan\. we leave at seven\nSora: I'll bring snacks for the whole way 😋 seven is fine\n/],
    [true, '周末谁带什么、几点出发，帮我问齐', '帮小雅问一下：周末谁带什么、几点出发？@leo @sora @mia', /^周末谁带什么、几点出发？\n阿乐：防滑链和大锅 七点出发\n苏苏：零食我包了😋 七点就七点\n/]]) {
    const world = await demo({ chinese }), { store, chat, said, until } = world, give = await avasOwn(world);
    store.connections.set('ava', 1);
    await give(words);
    assert.match((await until('a list', () => chat('chat-ski').outcomes?.at(-1))).text, list);
    assert.deepEqual(said('chat-ski').find(([uid]) => uid === 'ava/duet'), ['ava/duet', asks]);
  }
});

test('in a friend\'s list Mia has not said yet what she brings; she says it on her own phone, and the list that Ava has yet to send takes it in', async () => {
  for (const [chinese, typed, before, after] of [[false, "I'll bring the thermos", 'Mia: not said yet', "Mia: I'll bring the thermos"], [true, '保温杯我带', '米粒：还没说', '米粒：保温杯我带'], [true, '我带保温杯 七点到', '米粒：还没说', '米粒：我带保温杯 七点到']]) {
    const world = await demo({ chinese }), { store, as, chat, until } = world, give = await avasOwn(world), rows = () => chat('chat-ski').outcomes?.at(-1)?.text.split('\n') ?? [];
    store.connections.set('ava', 1);
    await give(chinese ? '周末谁带什么' : 'Who brings what?');
    await until('a list', () => rows().length);
    assert.deepEqual([rows().length, rows().at(-1)], [4, before]);
    await as('mia', () => store.sendMessage('chat-ski', { text: typed, ...world.strip('chat-ski') }));
    await until('it to be in', () => rows().at(-1) === after);
    const { outcomes: [list, ...more] } = chat('chat-ski');
    assert.deepEqual([more, list.heldFor, list.required.toSorted(), rows().length], [[], 'ava', ['ava', 'leo', 'mia', 'sora'], 4]);
    await as('ava', () => store.respondOutcome('chat-ski', list.id, { action: 'confirm' }));
    await until('the others\' yes', () => ['leo', 'sora'].every((uid) => list.confirmedBy.includes(uid)));
    await as('mia', () => store.respondOutcome('chat-ski', list.id, { action: 'confirm' }));
    assert.equal(list.status, 'agreed');
  }
});

test('while Ava\'s app is open beside Mia\'s a card waits for a tap there; and nobody writes beside a line of theirs that a list quotes', async () => {
  const { store, as, chat, goal, first } = await demo({ chinese: true, typedYes: true });
  store.connections.set('ava', 1);
  await goal('chat-ava', 'a5', '周四下午可以'); // no hour, so what she typed is no yes to it
  const card = await first('chat-ava');
  await as('mia', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
  await wait(60);
  assert.deepEqual([card.status, card.confirmedBy], ['proposed', ['mia']]);
  await as('ava', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
  assert.equal(chat('chat-ava').outcomes.at(-1).status, 'agreed');
  // The list for the ski weekend, quoted line for line: Mia adds hers, and says one thing more. A cheer from Sora would be a second line of hers.
  const world = await demo({ chinese: true, saidYes: true }), ski = world.chat('chat-ski'), give = await avasOwn(world), said = () => world.said('chat-ski').length;
  world.store.connections.set('ava', 1);
  await give('周末谁带什么');
  const list = await world.until('a list', () => ski.outcomes?.at(-1));
  await world.as('mia', () => world.store.sendMessage('chat-ski', { text: '保温杯我带', ...world.strip('chat-ski') }));
  await world.until('her line on it', () => ski.outcomes.at(-1).text.includes('米粒：保温杯我带')); // and what she says later goes into it as well
  await world.as('mia', () => world.store.sendMessage('chat-ski', { text: '我带保温杯和零食 周五晚上到', ...world.strip('chat-ski') }));
  const before = said();
  await wait(60);
  assert.ok(world.said('chat-ski').slice(before).every(([uid]) => uid === 'ava')); // it is her list, and she has no line on it
  await world.until('her line on it, with all she said', () => /米粒：.*零食/.test(ski.outcomes.at(-1).text));
  await world.as('ava', () => world.store.respondOutcome('chat-ski', ski.outcomes.at(-1).id, { action: 'confirm' }));
  assert.deepEqual([Object.keys(ski.outcomes.at(-1).typed).sort(), ski.outcomes.at(-1).status, list.text.split('\n').length], [['leo', 'mia', 'sora'], 'agreed', 4]);
});

test('one time that Ava says yes to: the card has its day, says what it is about once, and with her typed yes Mia\'s tap settles it', async () => {
  const now = new Date(), thursday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((4 - now.getDay() + 7) % 7), 15);
  if (thursday <= now) thursday.setDate(thursday.getDate() + 7);
  for (const [chinese, messageId, wish, asks, title, says] of [
    [true, 'a5', '帮我约小雅周四下午三点看贴纸，半小时', '帮米粒问一下：周四下午三点，行吗？', '周四下午三点，看贴纸', '行呀'],
    [true, 'a5', '周四下午三点', '帮米粒问一下：周四下午三点，行吗？', '周四下午三点，看贴纸', '行呀'],
    [false, 'a5', 'Thursday at 3 pm', 'Asking for Mia: Thursday at 3 pm, would that work?', 'Thursday at 3 pm, seeing the stickers', 'sure!'],
  ]) {
    const { store, as, chat, said, goal, first } = await demo({ chinese, typedYes: true });
    await goal('chat-ava', messageId, wish);
    const card = await first('chat-ava'), shown = store.snapshot('mia').conversations.find((c) => c.id === 'chat-ava').outcomes.at(-1);
    assert.deepEqual([said('chat-ava').at(-2)[1], card.text, Date.parse(card.due), onMyClock(card.due), shown.typed], [asks, title, thursday.getTime(), true, { ava: says }]);
    await as('mia', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
    assert.deepEqual([chat('chat-ava').outcomes.at(-1).status, card.confirmedBy.toSorted()], ['agreed', ['ava', 'mia']]); // at once: nobody waits for her tap
  }
  // I named none: hers is on the card.
  const none = await demo({ chinese: true, typedYes: true });
  await none.goal('chat-ava', 'a5', '');
  assert.equal((await none.first('chat-ava')).text, '周五上午十点，看贴纸'); // what she says, with its moment
  // A day without an hour: she names one, and once Mia has sent the card it is agreed, by itself.
  for (const [wish, says, title, hour] of [['周四下午来我家', '行 三点吧', '周四下午三点，看贴纸', 15], ['周四上午', '行 十点吧', '周四上午十点，看贴纸', 10], ['周四', '行 六点吧', '周四晚上六点，看贴纸', 18]]) {
    const { store, as, chat, said, until, goal, first } = await demo({ chinese: true, typedYes: true });
    await goal('chat-ava', 'a5', wish);
    const card = await first('chat-ava');
    assert.deepEqual([said('chat-ava').at(-1)[1], card.text, new Date(card.due).getHours()], [says, title, hour]);
    await as('mia', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' }));
    await until('Ava\'s yes', () => chat('chat-ava').outcomes.at(-1).status === 'agreed');
  }
});

test('a friend\'s list that Leo\'s agent asks for is taken up by Mia\'s setting only once an agent of her own reads it: the scripted dots has no word of hers', async () => {
  for (const own of [false, true]) {
    const { store, as, chat, until } = await demo({ chinese: true }), c = chat('chat-stall'), dots = store.state.agents.find((a) => a.uid === 'mia/dots');
    if (own) Object.assign(dots, { demo: false, hash: 'a token of its own', tokenMadeAt: new Date().toISOString() });
    await as('mia', () => store.updateSettings({ agentTalks: 'now' }));
    await as('leo', () => store.giveGoal('chat-stall', { agentUid: 'leo/muse', text: '周六大家带什么' }));
    assert.match((await until('the list', () => c.outcomes?.at(-1))).text, /\n米粒：还没说\n/);
    const talks = (c.negotiations ?? []).filter((n) => n.bySetting);
    assert.deepEqual(talks.map((n) => [n.status, n.parties]), own ? [['open', ['leo/muse', 'mia/dots']]] : []);
    if (!own) continue;
    // What it says for her Leo's scripted agent agrees to, and it writes the result.
    await agentSend(store, dots, c, { negotiationId: talks[0].id, text: '米粒带桌子，九点到', clientMessageId: 'hers' });
    await until('muse\'s turn', () => talks[0].turns === 2);
    assert.equal(store.state.messages.findLast((m) => m.negotiationId === talks[0].id).text, '阿乐也行。');
  }
});

test('one line with a long gap in it, or of nothing but laughs, stands nobody still', async () => {
  const { store, as } = await demo({ chinese: true }), at = performance.now();
  for (const text of [`周六${' '.repeat(3900)}!`, `Saturday${' '.repeat(3900)}!`, `${'哈'.repeat(3900)}x`]) await as('mia', () => store.sendMessage('chat-stall', { text }));
  await wait(40); // the friends have read it
  assert.ok(performance.now() - at < 3000, `${Math.round(performance.now() - at)} ms`);
});

test('a question of mine with a long gap in it is put to the group by the script as fast as any other', async () => {
  const { store, as, goal, until } = await demo({ chinese: true }), at = performance.now();
  const mine = await as('mia', () => store.sendMessage('chat-stall', { text: `周六出摊谁带什么${'\t'.repeat(3000)}好看？` }));
  const given = await goal('chat-stall', mine.id, '');
  await until('what the script does with it', () => store.state.messages.some((m) => m.senderId === 'mia/dots' && m.seq >= mine.seq && m.createdAt > given.createdAt) || store.state.messages.find((m) => m.id === given.id).assist.ended);
  assert.ok(performance.now() - at < 3000, `${Math.round(performance.now() - at)} ms`);
});

// A goal with no message brought along, and how far it goes without her: what dots asked, what came of it, what dots told her alone, and what the friends said.
const goes = async (text, id = 'chat-stall') => {
  const w = await demo({ chinese: /\p{sc=Han}/u.test(text) }), { store, s, as, chat, until } = w, at = s.messages.length, since = (is) => s.messages.slice(at).filter(is), dots = (alone) => since((m) => m.senderId === 'mia/dots' && Boolean(m.privateTo) === alone).map((m) => m.text);
  store.connections.set('mia', 1);
  const goal = await as('mia', () => store.giveGoal(id, { agentUid: 'mia/dots', text }));
  const over = () => s.messages.find((m) => m.id === goal.id).assist.ended, card = () => chat(id).outcomes?.find((o) => o.proposedBy === 'mia/dots');
  await until(`an end of ${text}`, () => card() || over() || dots(true).length > 1);
  await wait(15);
  return { ...w, goal, over, asks: dots(false)[0], card: card()?.text, alone: dots(true), said: since((m) => !m.senderId.includes('/') && !m.privateTo && m.senderId !== 'mia').map((m) => m.text) };
};
const ASKS = '帮米粒问一下：', EVERYBODY = ' @leo @sora @ava';
test('what a wish is about stays as its owner typed it, in the question and on the card', async () => {
  for (const [text, asks, card, id = 'chat-ava'] of [
    ['帮我和小雅约周六早上八点半搬箱子', '周六早上八点半搬箱子，行吗？', '周六 8:30 搬箱子'], ['约小雅周日下午三点，一起写价目牌', '周日下午三点写价目牌，行吗？', '周日 15:00 写价目牌'], ['看看小雅周日下午有没有空陪我去打印店', '周日下午陪米粒去打印店，行吗？', '周日 15:00 陪米粒去打印店'],
    ['周日下午跟阿乐去五金店买灯泡', '周日下午去五金店买灯泡，行吗？', '周日 15:00 去五金店买灯泡', 'chat-leo'], ['约大家周四晚上开个小会', `周四晚上开个小会，行吗？${EVERYBODY}`, '周四 19:00 开个小会', 'chat-stall'], ['帮我跟小雅约明天下午两点交接贴纸', '明天下午两点交接贴纸，行吗？', null],
    // Behind 问 all of it is a question in her words, and where a time came of it there is a card as well. Eight on a day off is the morning.
    ['问问小雅周六能不能八点半先来帮我搬箱子', '周六能不能八点半先来帮米粒搬箱子？', '周六 8:30 搬箱子'], ['问问大家周日下午能不能一起打包', `周日下午能不能一起打包？${EVERYBODY.trim()}`, '周日 15:00 打包', 'chat-stall'], ['问问小雅周日下午三点能不能来', '周日下午三点能不能来？', '周日 15:00 碰个面'],
  ]) {
    const done = await goes(text, id);
    assert.deepEqual([done.asks, done.alone], [ASKS + asks, []], text);
    if (card) assert.equal(done.card, card, text); else assert.match(done.card, / 14:00 交接贴纸$/, text);
  }
  for (const [text, asks, card, id = 'chat-ava'] of [['ask Ava to help me move boxes on Saturday at 8:30', 'Saturday at 8:30 am to move boxes, would that work?', 'Saturday 8:30, move boxes'], ['set up a photo shoot with Leo on Sunday afternoon', 'Sunday afternoon for a photo shoot, would that work?', 'Sunday 15:00, a photo shoot', 'chat-leo'],
    ['Ask if Ava can come on Sunday at 3', 'can you come on Sunday at 3?', 'Sunday 15:00, meeting up']]) {
    const done = await goes(text, id);
    assert.deepEqual([done.asks, done.card, done.alone], [`Asking for Mia: ${asks}`, card, []], text);
  }
});
test('whatever Mia gives dots to ask goes out in her words: a list where several answer, nothing more where one does; what she wants said is said, and what is to stay hers is not asked', async () => {
  for (const [text, asks, id, list] of [
    ['问问大家谁有折叠桌', `谁有折叠桌？${EVERYBODY.trim()}`, 'chat-stall', '谁有折叠桌？\n阿乐：我家有\n苏苏：我没有诶\n小雅：我也没有'], ['问问大家要不要做个小海报', `要不要做个小海报？${EVERYBODY.trim()}`, 'chat-stall', '要不要做个小海报？\n阿乐：要吧\n苏苏：要呀\n小雅：我觉得要'],
    ['问大家下雨的话还摆不摆', `下雨的话还摆不摆？${EVERYBODY.trim()}`, 'chat-stall', '下雨的话还摆不摆？\n阿乐：我想想\n苏苏：问住我了😂\n小雅：不知道诶'], ['问问大家娜娜喜欢什么颜色', '娜娜喜欢什么颜色？@noah @leo @sora @ava', 'chat-birthday', '娜娜喜欢什么颜色？\n方舟：不清楚\n阿乐：我想想\n苏苏：问住我了😂\n小雅：不知道诶'],
    ['Ask if anyone has a folding table', "does anyone have a folding table? @leo @sora @ava", 'chat-stall', "Does anyone have a folding table?\nLeo: I've got one\nSora: I don't\nAva: me neither"],
  ]) { const done = await goes(text, id); assert.deepEqual([done.asks, done.card, done.alone], [(/^[\w ]/.test(text) ? 'Asking for Mia: ' : ASKS) + asks, list, []], text); }
  for (const [text, asks, id, ...says] of [
    ['问问小雅几点到', '几点到？', 'chat-ava', '九点到'], ['问问阿乐灯泡买了没', '灯泡买了没？@leo', 'chat-stall', '还没 明天弄'], ['问问苏苏她的蜡烛卖多少', '你的蜡烛卖多少？@sora', 'chat-stall', '25 还是 30 我还在纠结😂'], ['问问小雅周六来不来，我有点感冒别告诉她', '周六来不来？', 'chat-ava', '我可以'],
    ['问问小雅能来帮忙吗', '能来帮忙吗？', 'chat-ava', '我看一下 晚点回你', '可以呀'], ['Ask if she can come earlier', 'can you come earlier?', 'chat-ava', 'works for me'], ['Find out when she gets here', 'when do you get here?', 'chat-ava', 'at nine'],
  ]) { const done = await goes(text, id); assert.deepEqual([done.asks, done.card, done.alone, done.over(), done.said], [(/^[A-Z]/.test(text) ? 'Asking for Mia: ' : ASKS) + asks, undefined, [], 'answered', says], text); }
  // A question about 贴纸 or 火锅 is for no time; what nobody can know she looks up, and it goes on waiting.
  for (const [text, asks] of [['问问小雅贴纸要多大的', '贴纸要多大的？'], ['问问小雅相框多大', '相框多大？']]) {
    const { store, s, as, until } = await demo({ chinese: true }), at = s.messages.length; store.connections.set('mia', 1);
    const goal = await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text })), lines = () => s.messages.slice(at).filter((m) => m.conversationId === 'chat-ava' && !m.privateTo).map((m) => m.text);
    await until('her line', () => lines().length > 1); await wait(40);
    assert.deepEqual([lines(), s.messages.find((m) => m.id === goal.id).assist.ended], [[ASKS + asks, '我看一下 晚点回你'], undefined], text);
  }
  for (const [text, says, id = 'chat-ava'] of [['跟小雅说我晚点到', '帮米粒说一声：晚点到'], ['告诉大家周六九点集合', `帮米粒说一声：周六九点集合${EVERYBODY}`, 'chat-stall'], ["tell Ava I'll be late", "Mia says: I'll be late"]]) {
    const done = await goes(text, id); assert.deepEqual([done.asks, done.card, done.alone, done.over()], [says, undefined, [], 'answered'], text);
  }
  const { store, s, as, until } = await demo({ chinese: true }), at = s.messages.length; store.connections.set('mia', 1);
  await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '问问小雅是不是生我气了，别说是我问的' }));
  assert.deepEqual([(await until('an answer', () => s.messages.slice(at).find((m) => m.senderId === 'mia/dots'))).privateTo, s.messages.slice(at).filter((m) => m.senderId === 'mia/dots').map((m) => m.text)], ['mia', ['这件我办不了。']]);
});
test('another hour than the one they were asked for is an answer, however it is put, and never the old hour', async () => {
  const S = '周日 18:30 一起吃饭', N = '周日 19:00 一起吃饭', Y = '小雅回了。你来回吧。';
  for (const [text, card, tells] of [['六点有点赶 六点半吧', S], ['晚半小时可以吗', S], ['六点来不及 六点半可以', S], ['六点太早了，七点行吗', N], ['有点早 七点吧', N], ['可以 不过七点行不行', N], ['六点我还没下班 七点吧', N], ['晚点行吗', null, Y], ['有点早诶', null, Y], ['行 六点到', '周日 18:00 一起吃饭']]) {
    const { store, s, as, chat, until } = await demo({ chinese: true, replyDelay: UNHURRIED }), at = s.messages.length; store.connections.set('mia', 1);
    await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '约小雅周日晚上六点吃饭' }));
    const q = await until('the question', () => s.messages.slice(at).find((m) => m.senderId === 'mia/dots' && !m.privateTo));
    await as('ava', () => store.sendMessage('chat-ava', { text, replyToId: q.id }));
    const note = () => s.messages.slice(at).find((m) => m.senderId === 'mia/dots' && m.privateTo)?.text, o = () => chat('chat-ava').outcomes?.find((v) => v.proposedBy === 'mia/dots');
    await until(`what ${text} comes to`, () => o() || note());
    assert.deepEqual([o()?.text ?? null, note()], [card, tells], text);
  }
});
test('the line that Mia asks dots to write is hers to the friend, and never her order', async () => {
  for (const [text, line] of [['帮我和小雅约周日碰面后一起吃晚饭', '周日碰面后一起吃晚饭？'], ['问问小雅周六能不能八点半先来帮我搬箱子', '周六能不能八点半先来帮我搬箱子？'], ['问小雅她几点到', '你几点到？'], ['跟小雅说我晚点到', '我晚点到'], ['给小雅写条消息，祝她比赛顺利', '祝你比赛顺利'], ['提醒小雅带伞', '记得带伞'], ['约小雅', '你哪天有空？'],
    ['跟小雅商量一下周日几点开始', '周日几点开始？'], ['帮我想想周五怎么跟她说', null], ['帮我拒绝小雅', null], ['ask Ava if she can come at three on Sunday', 'can you come at three on Sunday?'], ['help me write to Ava', null]]) {
    const { store, s, as, until } = await demo({ chinese: /\p{sc=Han}/u.test(text) }), at = s.messages.length; store.connections.set('mia', 1);
    await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text, alone: true, ownerSends: true }));
    const m = await until('the line', () => s.messages.slice(at).find((v) => v.senderId === 'mia/dots'));
    assert.deepEqual([m.draft ? m.text : null, m.privateTo], [line, 'mia'], text);
  }
});
test('a row goes into the list however she puts it, what she brings into her own; and what dots could not write in goes once a later try has worked', async () => {
  const [Q, leo, sora, ava] = ['出摊谁带什么？', '阿乐：桌子有 灯也拿上 九点到', '苏苏：蜡烛够了😂 袋子也带 九点到', '小雅：贴纸我带 小黑板也带 九点到'], M = '米粒：白桌布';
  for (const [wish, ...rows] of [['加上我带白桌布', M], ['还有我带白桌布', M], ['帮我写上我带白桌布', M], ['把白桌布也加上，我带', M], ['加上我，带白桌布', M], ['我这边带白桌布', M], ['加一行：米粒 白桌布', M], ['记一下 米粒带白桌布', M], ['另外我再带点零钱', '米粒：零钱'], ['胶带也算上', '另外：胶带']]) {
    const d = await demo({ chinese: true, replyDelay: UNHURRIED }), { plan, c } = await own(d, Q, 5), at = d.s.messages.length;
    await d.as('mia', () => d.store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: wish }));
    const next = await d.until(wish, () => c.outcomes.find((o) => o.sourceId === plan.sourceId && o.status === 'proposed' && o.id !== plan.id));
    assert.deepEqual([next.text.split('\n'), d.s.messages.slice(at).filter((m) => m.senderId === 'mia/dots' && m.privateTo).map((m) => m.text)], [[Q, leo, sora, ava, ...rows], []], wish);
  }
  const d = await demo({ chinese: true, replyDelay: UNHURRIED }), { plan, c } = await own(d, Q, 5), notes = () => d.s.messages.filter((m) => m.senderId === 'mia/dots' && m.privateTo && !m.deleted && /^这句没写进去/.test(m.text)).length, next = (was) => d.until('the next list', () => c.outcomes.find((o) => o.sourceId === plan.sourceId && o.heldFor && o.status === 'proposed' && o.id !== was.id));
  await d.as('mia', () => d.store.respondOutcome('chat-stall', plan.id, { action: 'decline', text: '标题改成出摊清单' }));
  const second = await next(plan); assert.equal(notes(), 1);
  await d.as('mia', () => d.store.respondOutcome('chat-stall', second.id, { action: 'decline', text: '加上我带白桌布' }));
  const third = await next(second); assert.deepEqual([third.text.split('\n').at(-1), notes()], [M, 0]);
  await d.as('mia', () => d.store.respondOutcome('chat-stall', third.id, { action: 'decline', text: '标题改成出摊清单' }));
  const fourth = await next(third); assert.equal(notes(), 1);
  await d.as('mia', () => d.store.respondOutcome('chat-stall', fourth.id, { action: 'confirm' }));
  await d.until('the line to go with the list', () => !notes());
});
test('what is new says whose AI wrote, and nobody waits for her who has her answer', async () => {
  const { store, s, as } = await demo({ chinese: true, replyDelay: 1e5 }), c = s.conversations.find((v) => v.id === 'chat-stall'), since = c.lastSeq; store.connections.set('mia', 1);
  s.messages.push({ ...structuredClone(s.messages.find((m) => m.id === 's8')), id: 'asks', seq: c.lastSeq += 1, text: '帮阿乐问一下：@米粒 周四带什么来？' });
  s.given['mia/dots'] = { asks: 'catchup' };
  const note = () => demoNote(s, c, { privateTo: 'mia', text: '跟上新消息', assist: { kind: 'goal', agentUid: 'mia/dots', since } }).text;
  assert.equal(note(), '阿乐的 AI 发了 1 条。\n阿乐在等你回。');
  await as('mia', () => store.sendMessage('chat-stall', { text: '周四晚上可以' }));
  assert.equal(note(), '阿乐的 AI 发了 1 条。\n没有要你回的。');
});
test("Noah's plan for the cake waits for Ava, and nobody says yes in her place; once she does he says where. Where every phone is connected she has twelve seconds for what an agent asks her alone, and thirty for a nod", async () => {
  const { store, s, as, chat, until } = await demo({ chinese: true, replyDelay: 5 }), cake = () => chat('chat-birthday').outcomes.find((o) => o.id === 'o-cake'), at = s.messages.length;
  for (const uid of ['mia', 'ava']) store.connections.set(uid, 1);
  Object.assign(store, { shown: (uid) => uid === 'mia', used: (uid) => uid === 'mia' });
  assert.deepEqual([cake().text, cake().status, cake().confirmedBy, momentIn_(cake().due)], ['周五 17:30 一起去取蛋糕', 'proposed', ['noah'], '17:30']);
  const began = Date.now(); await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '约小雅周日下午三点写价目牌' }));
  const q = await until('the question', () => s.messages.slice(at).find((m) => m.senderId === 'mia/dots')), asked = Date.now(); await until('her answer', () => s.messages.slice(at).some((m) => m.senderId === 'ava')); assert.ok(Date.now() - asked >= 12 * 5 - 15, `${Date.now() - asked} ms after ${q.text}, ${asked - began} before`);
  const card = await until('the card', () => chat('chat-ava').outcomes?.[0]); card.text = '周日 15:00 写价目牌 在店里'; // more than she was asked: her typed yes does not count for it
  await as('mia', () => store.respondOutcome('chat-ava', card.id, { action: 'confirm' })); const nodded = Date.now(); assert.equal(card.status, 'proposed');
  await until('her nod', () => card.status === 'agreed'); assert.ok(Date.now() - nodded >= 30 * 5 - 15, `${Date.now() - nodded} ms`);
  assert.equal(cake().status, 'proposed');
  await as('ava', () => store.respondOutcome('chat-birthday', 'o-cake', { action: 'confirm' }));
  await until('what Noah says', () => s.messages.some((m) => m.conversationId === 'chat-birthday' && m.senderId === 'noah' && m.text === '好 店门口见'));
});
test('of a long line the script looks for a time in as much as a goal may have: 4000 letters of 下午 stopped the server for a second', () => {
  assert.deepEqual([490, 500].map((n) => whenTold(`${'哈'.repeat(n)}周六`).when), ['周六', '']);
});
test('what she says to dots beside the order stays with it, in whatever words, before or behind, with any sign or joining word between: no list of what is private could know 前男友', async () => {
  const given = async (text, id = 'chat-ava', alone = false) => {
    const { store, s, as, until } = await demo({ chinese: true }), at = s.messages.length, dots = (is) => s.messages.slice(at).find((m) => m.senderId === 'mia/dots' && Boolean(m.privateTo) === is)?.text; store.connections.set('mia', 1);
    await as('mia', () => store.giveGoal(id, { agentUid: 'mia/dots', text }));
    await until(`what dots does with ${text}`, () => dots(false) || (alone && dots(true)));
    assert.doesNotMatch(JSON.stringify(store.snapshot('ava').messages.filter((m) => m.senderId === 'mia/dots')), /前男友|面试|房租|法院|结婚|住院/, text);
    return dots(false);
  };
  const halves = ['前男友也去', '我面试没过', '房租还没交'], first = ['明天法院开庭', '周五前男友结婚', '我妈住院了'];
  for (const [i, sign] of ['，', ',', ' ', '。', '！', '…', '...', '——', '-', '（', '；', '\n', '/', '|', '😂', '哈哈', '因为', '，其实', '反正', '而且', '不过', '免得'].entries()) for (const before of [false, true]) {
    const [ask, asks] = [['问问小雅周六来不来', '周六来不来？'], ['问问小雅几点到', '几点到？'], ['约小雅周日下午三点写价目牌']][(i + before) % 3], text = before ? `${first[i % 3]}${sign === '（' ? '，' : sign}${ask}` : `${ask}${sign}${halves[i % 3]}`;
    const went = await given(text, 'chat-ava', !asks); if (asks) assert.equal(went.replace(/😂|哈哈/g, ''), ASKS + asks, text);
  }
  // What is wanted may stand first, and who is asked behind it. And a sign inside a question ends nothing.
  for (const [text, asks, id] of [['周四晚上吃火锅，约一下大家', `周四晚上一起吃火锅，行吗？${EVERYBODY}`, 'chat-stall'], ['想周四晚上吃火锅，问问大家行不行', `周四晚上一起吃火锅，行吗？${EVERYBODY}`, 'chat-stall'], ['问问小雅（周六）能不能早点来', '（周六）能不能早点来？'], ['问问小雅喜欢红的还是蓝的', '喜欢红的还是蓝的？'], ['问小雅有没有1,000张贴纸', '有没有1,000张贴纸？'], ['问问小雅 T-shirt 带不带', 'T-shirt 带不带？']]) assert.equal(await given(text, id), ASKS + asks, text);
});
const momentIn_ = (at) => `${new Date(at).getHours()}:${String(new Date(at).getMinutes()).padStart(2, '0')}`;
test('an ask of her own goes its own way, also while somebody else\'s message came along with it', async () => {
  const given = async (id, messageId, text) => {
    const w = await demo({ chinese: true }), at = w.s.messages.length; w.store.connections.set('mia', 1);
    await w.as('mia', () => w.store.giveGoal(id, { agentUid: 'mia/dots', text, messageId }));
    return { ...w, asks: (await w.until(`what dots does with ${text}`, () => w.s.messages.slice(at).find((m) => m.senderId === 'mia/dots'))) };
  };
  for (const [id, messageId, text, asks] of [['chat-stall', 's8', '约大家周四晚上吃火锅', `${ASKS}周四晚上一起吃火锅，行吗？${EVERYBODY}`], ['chat-stall', 's8', '问问大家谁有折叠桌', `${ASKS}谁有折叠桌？${EVERYBODY.trim()}`], ['chat-stall', 's8', '帮我问问大家周六想吃什么', `${ASKS}周六想吃什么？${EVERYBODY.trim()}`], ['chat-stall', 's8', '跟阿乐说我晚点到', '帮米粒说一声：晚点到 @leo'],
    ['chat-ava', 'a5', '问问小雅周六能不能八点半先来帮我搬箱子', `${ASKS}周六能不能八点半先来帮米粒搬箱子？`], ['chat-ava', 'a5', '问问小雅几点到', `${ASKS}几点到？`]]) {
    const { asks: m, chat } = await given(id, messageId, text); assert.deepEqual([m.text, m.negotiationId, m.privateTo, chat(id).negotiations], [asks, undefined, undefined, undefined], text);
  }
  // Sent once more, as its answer got lost on a bad line, it is the one goal.
  const twice = await demo({ chinese: true }), same = () => twice.as('mia', () => twice.store.giveGoal('chat-stall', { agentUid: 'mia/dots', text: '问问大家谁有折叠桌', messageId: 's8' }));
  assert.equal((await same()).id, (await same()).id);
  // What is about that message stays so.
  for (const text of ['周四晚上可以', '问问阿乐周四晚上行不行', '约大家周四晚上试摆']) assert.ok((await given('chat-stall', 's8', text)).asks.negotiationId, text);
  // What she answers to one question does not move the card of another.
  const { store, as, s, chat, until, first } = await given('chat-ava', 'a5', '约小雅周日下午喝咖啡'), card = await first('chat-ava'), was = card.text, at = s.messages.length;
  await as('mia', () => store.giveGoal('chat-ava', { agentUid: 'mia/dots', text: '问问小雅几点到' }));
  const says = await until('what she says', () => s.messages.slice(at).find((m) => m.senderId === 'ava')); await wait(30);
  assert.deepEqual([says.text, chat('chat-ava').outcomes.map((o) => o.text)], ['三点准时到', [was]]);
});
test('of what she gives dots to ask or to say only that goes out: no reason, nothing of herself, and dots names what it kept back', async () => {
  const PRIVATE = /手头|医院|花钱|惊喜|感冒|病|不开心|short of money|doctor|broke|overslept|AA|split|面试|failed/;
  for (const [text, out, alone, id = 'chat-ava'] of [
    ['跟她说改天吧，我最近手头紧', null, '这件我办不了。'], ['Tell her another time, I am short of money', null, "I can't do this one."], ['问大家能不能 AA，我手头紧别说是我', null, '这件我办不了。', 'chat-stall'], ['Ask whether we can split the bill, I am short of money, do not say it is me', null, "I can't do this one.", 'chat-stall'],
    ['跟小雅说我最近手头紧', null, '这件我办不了。'], ['告诉小雅我病了', null, '这件我办不了。'], ["tell her I'll be late because I overslept", null, "I can't do this one."], ['约小雅周日下午陪我去医院', null, '这件我办不了。'],
    ['问问小雅周六来不来，我有点感冒别告诉她', `${ASKS}周六来不来？`], ['问问小雅周六来不来，我最近不想花钱', `${ASKS}周六来不来？`, true], ['问问大家周五几点去，我给娜娜准备了惊喜', `${ASKS}周五几点去？${EVERYBODY.trim()}`, true, 'chat-stall'], ['问问小雅能不能改周四因为我周三要去医院', `${ASKS}周四，行吗？`, true],
    // Also where no comma stands between, or nothing at all.
    ...[' ', '～', '——', '（', '😭'].map((between) => [`问问小雅周六来不来${between}我面试没过`, `${ASKS}周六来不来${/[～😭]/u.test(between) ? between : ''}？`, true]), ['问问小雅我面试没过她周六来不来', null, '这件我办不了。'], ['跟小雅说我晚点到 面试没过', null, '这件我办不了。'],
    ['ask Ava if she can come on Sunday - I failed my exam', 'Asking for Mia: can you come on Sunday?', true], ['ask whether Ava can come on Sunday, I failed my exam', 'Asking for Mia: can you come on Sunday?', true], ['ask Ava if she can come on Sunday I failed my exam', null, "I can't do this one."], ["tell Ava I'll be late - I failed my exam", null, "I can't do this one."],
    ['ask if she can come earlier because I have to see a doctor', 'Asking for Mia: can you come earlier?', true], ['ask Ava if she is free on Sunday and I am broke so keep it cheap', 'Asking for Mia: are you free on Sunday?', true], ['约小雅周日聊聊我最近不开心的事', `${ASKS}周日，行吗？`, true],
  ]) {
    const { store, s, as, until } = await demo({ chinese: /\p{sc=Han}/u.test(text) }), at = s.messages.length, dots = (is) => s.messages.slice(at).filter((m) => m.senderId === 'mia/dots' && Boolean(m.privateTo) === is).map((m) => m.text); store.connections.set('mia', 1);
    await as('mia', () => store.giveGoal(id, { agentUid: 'mia/dots', text }));
    await until(`what dots does with ${text}`, () => (out ? dots(false).length : dots(true).length)); await wait(20);
    assert.equal(dots(false)[0] ?? null, out, text);
    assert.equal(dots(true)[0], alone === true ? (/\p{sc=Han}/u.test(text) ? `这句没问全：“${text}”` : `Not all of this was asked: “${text}”`) : alone, text);
    assert.doesNotMatch(JSON.stringify(['leo', 'sora', 'ava', 'nina', 'noah'].map((uid) => store.snapshot(uid).messages.filter((m) => m.senderId === 'mia/dots'))), PRIVATE, text);
  }
});
