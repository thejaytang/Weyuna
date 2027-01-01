import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentSend, concludeNegotiation, has, upgrade, isLook } from '../src/agents.js';
import { handleMcp } from '../src/mcp.js';
import { aboutCard, answersUnder, momentIn, notAsSaid, oneOffer, otherwise, ownLines, isLine, ownTime, sameTime, yesTo, yesUnder } from '../src/typed-yes.js';
import { brings, isThing } from '../public/answers.js';
import { Store } from './world.js';

const under = JSON.parse(readFileSync(new URL('./fixtures/answers-under.json', import.meta.url), 'utf8'));
const { lines, offers, noOffers, cards, otherwise: other, own, sheet } = JSON.parse(readFileSync(new URL('./fixtures/typed-yes.json', import.meta.url), 'utf8'));
const names = ['米粒', '小雅', '阿乐', '苏苏', '周一鸣', 'dots', 'Mia', 'Leo', 'Ava', 'Sora'];

test('a typed yes counts where it can mean only one thing; everything else waits for the tap', () => {
  const wrong = [];
  for (const { question, yes, waits } of lines) {
    const asker = question.includes('阿乐') ? ['米粒', 'Mia', '阿乐', 'dots'] : ['米粒', 'Mia'], counts = (said) => yesTo(question, said, { names, asker });
    wrong.push(...yes.filter((said) => !counts(said)), ...waits.filter(counts));
  }
  wrong.push(...offers.filter((q) => !oneOffer(q, { names })), ...noOffers.filter((q) => oneOffer(q, { names })), ...cards.filter(([card, want]) => sameTime(lines[0].question, card, { names }) !== want).map(([card]) => card));
  assert.deepEqual(wrong, []);
});

test('a card says what the question said: the same hour of the day, the same matter, no more people or things', () => {
  const zh = '帮米粒问一下：周四下午三点，行吗？', en = 'Asking for Mia: Thursday at 3 pm, does that suit you?', at = (hour, day = 24) => new Date(2026, 11, day, hour).toISOString(), told = '贴纸快画完了\nthe stickers are nearly done';
  for (const [want, question, card, due] of [[true, zh, '周四下午三点，当面看贴纸', at(15)], [true, zh, '周四 15:00', at(15)], [true, en, 'Thursday 15:00, see the stickers', at(15)],
    [false, zh, '周四下午三点，帮米粒搬沙发', at(15)], [false, zh, '周四下午三点看贴纸，带 20 份', at(15)], [false, zh, '周四看贴纸', at(3)], [false, en, 'Thursday 3 am, see the stickers', at(3)], [false, en, 'Thursday 3 pm, help Mia move the sofa', at(15)], [false, zh, '周五下午三点，看贴纸', at(15, 25)]]) {
    assert.equal(sameTime(question, card, { names, asked: '2026-12-23T10:00:00.000Z', due, matter: told }), want, card);
  }
});

test('that two meet is no more than the question said, where it is asked for an hour alone; what they do there, whose home it is and another day are', () => {
  const due = new Date(2026, 11, 27, 15).toISOString(), same = (question, card) => sameTime(question, card, { names, asked: '2026-12-23T10:00:00.000Z', due, matter: '' });
  for (const [question, yes, no] of [['帮米粒问一下：周日下午三点，行吗？', ['周日 15:00 碰个面', '周日下午三点见一面', '周日 15:00 聚一下', '周日下午三点一起聚聚', '15:00 碰头'], ['周日 15:00 吃火锅', '周日 15:00 去你家碰个面', '周日 16:00 碰个面', '周六 15:00 碰个面', '26号 15:00 碰个面', '明天 15:00 碰个面', '下周日 15:00 碰个面']],
    ['Asking for Mia: Sunday at 3 pm, does that suit you?', ['Meet up on Sunday at 3 pm', 'Get together, Sunday 3 pm', 'Catch up at 3 pm'], ['Hot pot on Sunday at 3 pm', 'Meet at your place on Sunday at 3 pm', 'Meet up on Saturday at 3 pm', 'Tomorrow 3 pm, meet up']]]) {
    assert.deepEqual([yes.filter((card) => !same(question, card)), no.filter((card) => same(question, card))], [[], []], question);
  }
});

test('whoever has a sign or a picture in their name sends what they type under a card, and their yes counts', async () => {
  for (const name of ['Anne-Marie', "Mia O'Brien", '米粒🐱', '米粒·北京', 'Mia (work) [1+1]/2']) for (const [text, said, want] of [['Friday at the stall', 'where was it again?', 'proposed'], [`Dinner at ${name}'s place`, 'sure', 'proposed'], ['Friday at the stall', 'sure', 'agreed']]) {
    const store = new Store({ demoReplies: false, typedYes: true }), as = (uid, f) => store.requestUser.run(uid, f), c = store.state.conversations.find((v) => v.id === 'chat-mia');
    await as('mia', () => store.updateProfile({ name }));
    const { id: sourceId } = await as('ava', () => store.sendMessage(c.id, { text: 'When?' }));
    await as('ava', () => store.proposeOutcome(c.id, { text, due: new Date(Date.now() + 3e8).toISOString(), sourceId, people: ['mia'] }));
    c.outcomes.at(-1).at = new Date(Date.now() - 6e4).toISOString(); // she has read it
    await as('mia', () => store.sendMessage(c.id, { text: said }));
    assert.equal(c.outcomes.at(-1).status, want, `${name}: ${text}, ${said}`);
  }
});

test('a yes to a day is one to that date alone: an agent that writes another beside the same words has none', () => {
  const day = (d) => new Date(Date.UTC(2026, 11, d, 7)).toISOString(); // three in the afternoon where they live, asked on Wednesday the 23rd
  for (const [question, dates] of [['周四下午三点，行吗？', [24]], ['下周四下午三点，行吗？', [31]], ['下下周四下午三点，行吗？', [38]], ['24号下午三点，行吗？', [24]], ['明天下午三点，行吗？', [24]], ['下午三点，行吗？', [23]], ['周三下午三点，行吗？', [23, 30]], ['周日下午三点，行吗？', [27]], ['下周日下午三点，行吗？', [34]],
    ['Thursday at 3 pm, does that suit you?', [24]], ['Next Thursday at 3 pm, does that suit you?', [24, 31]], ['Tomorrow at 3 pm, does that suit you?', [24]]]) {
    const counts = Array.from({ length: 20 }, (_, i) => 23 + i).filter((d) => sameTime(question, '15:00 看贴纸', { names, asked: '2026-12-23T02:00:00.000Z', zone: 'Asia/Shanghai', due: day(d), matter: '看贴纸' }));
    assert.deepEqual(counts, dates, question);
  }
});

test('what the working card promises is what the rule does: the moment my words name, and none where they will not count', () => {
  const about = { names, hers: ['米粒', 'Mia'], typed: '2026-12-28T04:00:00Z', zone: 'Asia/Shanghai', before: '2026-12-30T18:00:00+08:00' }, named = (said, more) => { const at = momentIn(said, { ...about, ...more }); return at && Date.parse(at); }, due = Date.parse('2027-01-01T19:00:00+08:00');
  assert.deepEqual([[...sheet.yes, ...own.yes].filter((said) => named(said) !== due), sheet.no.filter((said) => named(said) === due)], [[], []]);
  for (const said of ['周五晚上', '晚一小时行吗？', '哪天都行', '周五七点左右', '周五七点或者八点', '阿乐周五晚上七点有空']) assert.equal(named(said), null, said);
  assert.deepEqual([named('Friday at 7 pm', { card: 'Dinner on Wednesday at six' }), named('Friday at 7 pm', { card: 'Dinner on Wednesday 18:00' })], [null, due]);
  // Another hour, a quarter past, a date, and a day on which the clocks have changed.
  for (const [said, at, more] of [['周六晚上八点一刻', '2027-01-02T20:15:00+08:00'], ['1月5号下午三点', '2027-01-05T15:00:00+08:00'], ['Saturday at 10 am', '2027-01-02T10:00:00+08:00'], ['Sunday at 7 pm', '2026-03-29T19:00:00+02:00', { zone: 'Europe/Berlin', typed: '2026-03-27T11:00:00Z', before: '2026-03-28T18:00:00Z' }]]) assert.equal(named(said, more), Date.parse(at), said);
  const from = performance.now();
  for (const long of ['周五 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 '.repeat(4), '周五晚上七点 '.repeat(28)]) named(long.slice(0, 200));
  assert.ok(performance.now() - from < 1500);
});

test('a card says that it is not on the day or at the time I had told my agent, only where my words gave one and it is another', () => {
  const about = { names, typed: '2026-12-28T04:00:00Z', zone: 'Asia/Shanghai', due: '2026-12-30T18:00:00+08:00' }, card = '周三 18:00 在阿乐家试摆一次', en = "Wednesday 18:00, trying the stall out at Leo's"; // told on a Monday, and the card is for Wednesday at six
  for (const [want, ...lines] of [
    ['tue', '周二', '周二可以', '周二晚上七点以后', '那就周二吧', '约周二试摆', '周二晚上都行', '周二下午三点，行吗？', '周二晚上可以，周三不行', '周三有课，周二晚上可以', '周二晚上可以，周四也行', '周二晚上可以，别周三', '周二晚上可以，不行就周四', '吃什么都行，周二晚上', '除了周三都行，周二最好', "Tuesday evening works, I can't on Wednesday", 'Tuesday evening works, never Wednesday', 'Tuesday', 'Tuesday evening works for me', 'find a time on Tuesday'],
    // Another hour, several days and none of them, or a day not called by its weekday.
    ['time', '周三八点', '周三早上', '周三上午都行', '周三七点以后', '六点半', '周二或者周四', '周二 周四都可以', '明天', '1月5号', '下周三', 'Wednesday after seven', 'Tuesday or Thursday'],
    [null, '周三', '周三六点', '周三五点以后', '周三可以，五点以后', '周三晚上', '六点以后都行', '周二不行 周三六点以后可以', '周二或者周三', '周二到周四都行', '周二以后都行', '哪天都行', '随便', '12月30号', '后天晚上', 'Wednesday from five', 'Wednesday evening', 'any day after five',
      // One of the days I named, or it may be: what it cannot read of the card's own day keeps it quiet.
      '周二晚上可以，周三下午也行', '周二可以，周三也可以', '周二晚上可以，12月30号也行', '周二晚上最好，哪天都行', '周二晚上可以，周三以后都行', '周二晚上可以，周三到周五也行', '周二晚上可以，不行就周三', '周二晚上可以，周三也不是不行', '周二最好，除了周四都行', '这几天都行，周二晚上最好',
      'Tuesday evening works, Wednesday afternoon too', 'Tuesday evening, if not Wednesday', 'Tuesday evening, or Wednesday if we must', 'Tuesday is best, any day works', 'any day but Friday, Tuesday is best', "Tuesday evening works, I'm not busy on Wednesday"],
    // No time for this in them: that of the stall itself, a limit, or none at all.
    [undefined, '周六出摊，提前约个时间试摆', '问问大家哪天有空', '周六前先试一次', '别太早', '帮我约一下', 'before Saturday', 'ask them when they are free']]) for (const said of lines) assert.equal(notAsSaid(said, /[a-z]/i.test(said) ? en : card, about), want, said);
  // Dinner is in the evening, whatever part of the day is free before it.
  for (const [said, want] of [['周三下午没课，帮我问问要不要一起吃晚饭', null], ['周三下午没课，帮我问问要不要一起喝咖啡', 'time'], ['free on Wednesday afternoon, dinner?', null]]) assert.equal(notAsSaid(said, /[a-z]/i.test(said) ? 'Wednesday 19:30, dinner' : '周三 19:30 一起吃饭喝咖啡', { ...about, due: '2026-12-30T19:30:00+08:00' }), want, said);
});

test('a no typed once it is agreed is told to whoever typed it, on their card; another day, a question and what friends say besides are none', async () => {
  const has = async (said, due = thursday()) => {
    const f = await asked(), { id: sourceId } = await f.say('ava', 'When?');
    await f.as('ava', () => f.store.proposeOutcome('chat-mia', { text: 'Thursday 15:00, see the stickers', ...(due && { due }), sourceId, people: ['mia'] }));
    await f.yes('mia', f.c.outcomes.at(-1));
    await f.say('mia', said);
    return ['mia', 'ava'].map((uid) => [f.card(uid).status, f.card(uid).otherwise]);
  };
  for (const said of ['啊不对 周四我去不了了', '去不了了', '那天不行', "no wait, I can't make it on Thursday", 'sorry, not Thursday after all']) assert.deepEqual(await has(said), [['agreed', true], ['agreed', undefined]], said);
  for (const said of ['周四见～', '周六见！', '周六我加班', '改到周日吧', '周日行不行？', '哈哈哈', 'see you there', 'busy on Saturday']) assert.deepEqual(await has(said), [['agreed', undefined], ['agreed', undefined]], said);
  assert.deepEqual((await has('去不了了', null))[0], ['agreed', undefined]); // nothing to come to
});

test('what I tell my agent is about the card that waits for me only where it names another time or says no to this one, and nothing else stands beside that', () => {
  const about = { names, asked: '2026-12-28T03:00:00Z', typed: '2026-12-28T04:00:00Z', zone: 'Asia/Shanghai', due: '2027-01-02T15:00:00+08:00' }, card = '周六 15:00 在阿乐家试摆一次', en = "Saturday 15:00, trying the stall out at Leo's", is = (said) => aboutCard(said, /[a-z]{2}/i.test(said) ? en : card, about); // told on a Monday
  assert.deepEqual(['改到周日吧', '周日下午三点吧', '周日行吗？', '能不能改到周五呀', '晚一小时', '六点以后', '周日试摆', '去不了', '周六不行', '周六要加班', '换个时间吧', '不去了', '周日吧 周六我去医院', '周日吧，顺便问问谁带饮料', '问问大家周日行不行',
    'Sunday instead', 'can we do Sunday at 3?', 'Sunday at seven', 'an hour later', "I can't make it", 'Saturday is no good', 'Sunday, I see the doctor on Saturday'].filter((said) => !is(said)), []);
  assert.deepEqual(['算了', 'later', 'never mind', '周六开会，帮我准备资料', '周六要加班，跟我妈说一声', 'busy on Saturday, book me a taxi'].filter(is), []); // a card takes no no from that
  assert.deepEqual(['周六开会，来不了，帮我准备资料', '周六要加班，帮我跟大家说一声'].filter((said) => !is(said)), []);
  assert.deepEqual(['问问大家谁带饮料', '谁带饮料', '提醒我周五买灯', '帮我约小雅周五吃饭', '我没时间买饮料，帮我问问谁能带', '可以', '周五不行', '周六下午三点可以', '明天提醒我带伞', '看看大家都说了啥', '谁不能吃辣', '别告诉苏苏', '周日的电影票订了吗',
    'ask who brings drinks', 'remind me on Friday to buy lamps', 'Friday dinner with Ava?', 'thanks', "find out who can't eat nuts"].filter(is), []);
  // Once more, or besides that one, which stays: with a wish for another time it would go, and everybody's yes with it.
  assert.deepEqual(['周日也试摆一次', '周六照旧，周日再来一次', '周六可以 再约个周日的', '周日加一场，周六这场不变', '周六周日都试摆', '再来一场，周日晚上', '除了周六，周日也约一次',
    'Saturday stays, and once more on Sunday', 'sat yes, then the stall again on Sunday', 'can we do this Saturday and next Sunday', 'keep Saturday, and Sunday too', 'another one on Sunday'].filter(is), []);
  assert.deepEqual(['周六我还要加班', '周六又要加班了', '周六我也没空，换一天', '每周六我都要上课，周日吧', '周六不行，也别太早', 'I have another thing on Saturday, Sunday?', 'busy again on Saturday, Sunday instead', "can't keep Saturday free, Sunday"].filter((said) => !is(said)), []); // why that day will not do
  assert.deepEqual(['周六我去不了，你们先试，周日再说', '周六不去 你们仨正常去，周日我行', '别等我，帮我另约周日', '周六我去，周日也行', '周六后面帮我约个下次的时间', "can't on Saturday, go ahead without me, and find us Sunday", "I'm out Saturday, they should still do it, how about Sunday", 'Saturday I\'m in. a date after that?'].filter(is), []); // they go on without me, or it is the time after
  assert.deepEqual(['再晚一小时', '周六改到周日', '还是周日吧', '改到周日，别的不变', '还在阿乐家，改到周日', 'move it from Saturday to Sunday', 'Saturday is too early, Sunday', 'keep the place, but on Sunday'].filter((said) => !is(said)), []);
});

test('no card and no line, however odd, takes long to compare with what I had named', () => {
  const about = { names, hers: ['米粒'], typed: '2026-12-28T04:00:00Z', at: '2026-12-28T05:00:00Z', zone: 'Asia/Shanghai', due: '2027-01-01T19:00:00+08:00', before: '2026-12-30T18:00:00+08:00' }, from = performance.now();
  for (const letters of [70, 480]) { // the longest there can be only once the short ones have shown it does not double with every letter
    for (const long of ['on     ', 'at  ', 'on ', ' ,，。', '   ', '在 ', '1 ', '十', '1月', '周', 'jan ', '\ue000 ', '？', '@a '].map((odd) => odd.repeat(letters).slice(0, letters))) {
      ownTime(`${long}x 周三 18:00`, `${long}x 周五 19:00`, '周五晚上七点', about);
      ownTime('周三 18:00 试摆', '周五 19:00 试摆', `${long.slice(0, 180)}周五晚上七点`, about);
    }
    assert.ok(performance.now() - from < 800, `${letters} letters`);
  }
});

test('a card that comes back at the very moment I named has my yes: the day and the hour, nothing else said, and nothing else changed on it', () => {
  const was = '周三 18:00 在阿乐家试摆一次', card = '周五 19:00 在阿乐家试摆一次', about = { names, hers: ['米粒', 'Mia'], typed: '2026-12-28T04:00:00Z', at: '2026-12-28T05:00:00Z', zone: 'Asia/Shanghai', due: '2027-01-01T19:00:00+08:00', before: '2026-12-30T18:00:00+08:00' }; // a Monday
  assert.deepEqual([own.yes.filter((said) => !ownTime(was, card, said, about)), own.no.filter((said) => ownTime(was, card, said, about))], [[], []]);
  const named = '周五晚上七点', late = (due) => ({ due });
  for (const [want, before, after, more = {}, said = named] of [[true, was, '1月1日周五 19:00 在阿乐家试摆一次'], [true, '周三晚上六点在阿乐家试摆一次', card], [true, '试摆一次', '周五 19:00 试摆一次', { before: undefined }],
    // The place, whom it is about or what it costs has changed, or somebody has moved it by half an hour, or the agent wrote another hour or week than it meant.
    [false, was, '周五 19:00 在苏苏家试摆一次'], [false, was, '周五 19:00 试摆一次'], [false, was, `${card}，每人带一盏灯`], [false, was, '周五 19:30 在阿乐家试摆一次', late('2027-01-01T19:30:00+08:00')], [false, was, card, late('2027-01-01T19:30:00+08:00')], [false, was, '周五 18:00 在阿乐家试摆一次'], [false, was, card, late('2027-01-08T19:00:00+08:00')],
    // The same words in another order, or a word like the other: my part and his are swapped, or it is somebody else. And a sign no eye finds.
    ...[['阿乐带桌子，米粒带灯', '米粒带桌子，阿乐带灯'], ['不带桌子，带灯', '带桌子，不带灯'], ['阿乐来接米粒', '阿乐去接米粒'], ['当面看贴纸', '看贴纸'], ['dinner with Christina', 'dinner with Christopher'], ['Leo picks up Mia', 'Mia picks up Leo'], ['试摆一次', '试\u200b摆一次'], ['地铁3号线见', '地铁1号线见'],
      ['写12月书单', '写1月书单'], ['拍12月的照片', '拍1月的照片'], ['去30号仓库', '去1号仓库'], ['december playlist', 'january playlist'], ['2026年照片', '2027年照片'], ['聊12月30日的事', '聊1月1日的事'], ['抢 18:00 的票', '抢 19:00 的票']].map(([one, two]) => [false, `周三 18:00 ${one}`, `周五 19:00 ${two}`]),
    [false, '周三 18:00 在长乐路5号试摆', '周五 19:00 在长乐路1号试摆'], [false, '周三 18:00 在长乐路30号试摆', '周五 19:00 在长乐路1号试摆'], [false, '周三 18:00 第5号摊位试摆', '周五 19:00 第1号摊位试摆'], [false, '5号摊试摆', '周五 19:00 1号摊试摆', { before: undefined }], [true, '周三 18:00 在长乐路1号试摆', '周五 19:00 在长乐路1号试摆'], [true, '30号 18:00 试摆', '1号 19:00 试摆'],
    ...[['decorate 12 stalls', 'declutter 12 stalls'], ['dinner with Decker', 'dinner with Declan']].map(([one, two]) => [false, `Monday 18:00 ${one}`, `Wednesday 19:00 ${two}`, { before: '2026-12-28T18:00:00+08:00', due: '2026-12-30T19:00:00+08:00' }, 'Wednesday at 7 pm']),
    [false, '周三 @k2v9晚上六点来试摆', '周五 @k2v9晚上八点来试摆'], [false, '周三 18:00 看晚上的照片', '周五 19:00 看下午的照片'], [true, '周三 18:00 看下午的照片', '周五 19:00 看下午的照片'], [true, '周三晚上六点试摆', '周五晚上七点试摆'], [true, 'Wednesday evening, 18:00: practice', 'Friday evening, 19:00: practice', {}, 'Friday at 7 pm'],
    // Nor where it says another date than it is due, or either has two hours or days in it, or it was at that very time before.
    [false, '12月30日周三 18:00 试摆', '1月8日周五 19:00 试摆'], [false, 'Wednesday 30 December 18:00 practice', 'Friday 8 January 19:00 practice', {}, 'Friday at 7 pm'], [false, '周三 18:00 试摆，20:00 吃饭', '周五 19:00 试摆，19:00 吃饭'], [false, '周三 18:00 试摆，周四交贴纸', '周五 19:00 试摆，周五交贴纸'], [false, '试摆周三 18:00吃饭', '周五 19:00试摆吃饭'], [false, '周五 19:00 试摆', '周五 19:00 试摆 ', { before: '2027-01-01T19:00:00+08:00' }, '周五晚上七点换一下吧'],
    [true, '12月30日周三 18:00 试摆', '1月1日周五 19:00 试摆'], [true, '试摆，2026年12月30日（周三）18:00', '试摆，2027年1月1日（周五）19:00'], [true, '周三在阿乐家试摆，18:00 开始', '周五在阿乐家试摆，19:00 开始'], [true, 'Practice on Wednesday, Dec 30th at 18:00', 'Practice on Friday, Jan 1st at 19:00', {}, 'Friday at 7 pm'], [true, 'Wednesday 30 December 18:00 practice', 'Friday 1 January 19:00 practice', {}, 'Friday at 7 pm'], [true, '试摆，周三 18:00', '周五 19:00 试摆'], [true, '试摆一次', '试摆一次'], [false, '周五 19:00 试摆', '周五 19:00 试摆', { before: undefined }, '周五晚上七点换一下吧'], ...['19:00 试摆', '周五试摆', '周三 18:00 试摆'].map((then) => [true, then, '周五 19:00 试摆', { before: undefined }]),
    // Next Friday is next week's, and Friday, said on a Friday, is today or in a week; today is today.
    [true, was, `下${card}`, late('2027-01-08T19:00:00+08:00'), 'next Friday at 7 pm'], ...[['2026-12-25', '周五晚上七点', false], ['2027-01-01', '周五晚上七点', false], ['2026-12-25', '下周五晚上七点', true], ['2026-12-25', 'next Friday at 7 pm', true], ['2027-01-01', '今天晚上七点', true]].map(([typed, words, yes]) => [yes, was, card, { typed: `${typed}T04:00:00Z`, at: `${typed}T05:00:00Z`, before: '2027-01-06T18:00:00+08:00' }, words]),
    // The date as the cards write it, of that day and of no other.
    ...['1月1号晚上七点', '1月1日周五 19:00', '一月一号晚上七点', '12月30号不行，1月1号晚上七点吧', 'Jan 1 at 7 pm', 'Fri, Jan 1, 07:00 PM'].map((said) => [true, was, card, {}, said]), ...['1月晚上七点', '2月1号晚上七点', '1月2号晚上七点', 'Jan 2 at 7 pm', 'January at 7 pm'].map((said) => [false, was, card, {}, said]),
    ...[['1月2号晚上七点', true], ['2月1号晚上七点', false], ['Jan 2 at 7 pm', true], ['Jan 1 at 7 pm', false]].map(([said, yes]) => [yes, was, '周六 19:00 在阿乐家试摆一次', late('2027-01-02T19:00:00+08:00'), said]), [false, '30号 18:00 试摆', '2月1日 19:00 试摆', late('2027-01-02T19:00:00+08:00'), '1月2号晚上七点'],
    // By my clock it is another hour. Mine to give away: my home, and money. And seven what, where no card before said evening or morning.
    [false, was, card, { zone: 'Europe/London' }], [false, '周三 18:00 在米粒家试摆', '周五 19:00 在米粒家试摆'], [false, '周三 18:00 吃饭，每人 200', '周五 19:00 吃饭，每人 200'], [false, '试摆一次', '周五 19:00 试摆一次', { before: undefined }, '周五七点']]) {
    assert.equal(ownTime(before, after, said, { ...about, ...more }), want, `${before} / ${after} / ${said}`);
  }
});

test('at the sheet that asks for the time a line answers it however it ends, unless it leaves it open or speaks of somebody else; typed in the chat it is read as narrowly as before', () => {
  const was = '周三 18:00 在阿乐家试摆一次', card = '周五 19:00 在阿乐家试摆一次', about = { names: [...names, 'Alexandrina-Victoria'], hers: ['米粒', 'Mia'], typed: '2026-12-28T04:00:00Z', at: '2026-12-28T05:00:00Z', zone: 'Asia/Shanghai', due: '2027-01-01T19:00:00+08:00', before: '2026-12-30T18:00:00+08:00' };
  const asked = (said) => ownTime(was, card, said, { ...about, sheet: true });
  assert.deepEqual([[...sheet.yes, ...own.yes].filter((said) => !asked(said)), [...sheet.no, ...own.no].filter((said) => asked(said) && !sheet.yes.includes(said))], [[], []]);
  assert.deepEqual(sheet.no.filter((said) => ownTime(was, card, said, about)), []);
  // The card is held to the same: another place, half an hour later or another week is no answer to it.
  for (const [after, more] of [['周五 19:00 在苏苏家试摆一次'], ['周五 19:30 在阿乐家试摆一次', { due: '2027-01-01T19:30:00+08:00' }], [card, { due: '2027-01-08T19:00:00+08:00' }]]) assert.equal(ownTime(was, after, '周五晚上七点成不', { ...about, ...more, sheet: true }), false, after);
});

test('a no, or another time, typed under a card that waits for me: my own view of it says so, nobody else\'s, and nothing comes of it', async () => {
  const asks = Date.parse('2026-12-24T08:30:00Z'), about = { names, asked: asks, zone: 'Asia/Shanghai', due: '2026-12-30T10:00:00.000Z' }; // a Thursday, about the Wednesday after
  for (const card of [other.card, 'Wednesday 18:00, trying the stall out', '试摆一次']) assert.deepEqual([other.told.filter((said) => !otherwise(card, said, about)), other.not.filter((said) => otherwise(card, said, about))], [[], []], card);
  assert.deepEqual(lines.flatMap(({ question, yes }) => yes.filter((said) => otherwise(question, said, { names }))), []);
  // Leo has put up a time for three, by hand; Ava has said yes. What counts is what I write while the card is the last thing that asks me.
  for (const [want, ...said] of [[true, 'Not Friday, sorry'], [true, 'haha', "I can't"], [undefined, 'Where do we meet?'], [undefined, 'Leo: And who brings cups?', 'not me'], [undefined, 'Leo: card', 'not Friday']]) {
    const store = new Store({ demoReplies: false }), as = (uid, work) => store.requestUser.run(uid, work), say = (uid, text) => as(uid, () => store.sendMessage('chat-trip', { text }));
    const put = (text) => as('leo', () => store.proposeOutcome('chat-trip', { text, sourceId: 'm-trip-1', due: new Date(Date.now() + 5 * 86_400_000).toISOString(), people: ['mia', 'ava'] })), { id } = await put('Try the stall out');
    await as('ava', () => store.respondOutcome('chat-trip', id, { action: 'confirm' }));
    for (const line of said) await (line === 'Leo: card' ? new Promise((r) => setTimeout(r, 2)).then(() => put('Dinner after')) : line.startsWith('Leo: ') ? say('leo', line.slice(5)) : say('mia', line));
    const card = (uid) => store.snapshot(uid).conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === id);
    assert.deepEqual([card('mia').otherwise, card('leo').otherwise, card('ava').otherwise, card('mia').status, card('mia').confirmedBy], [want, undefined, undefined, 'proposed', ['leo', 'ava']], said.join(' / '));
    await as('mia', () => store.respondOutcome('chat-trip', id, { action: 'confirm' }));
    assert.deepEqual([card('mia').otherwise, card('mia').status], [undefined, 'agreed']);
  }
});

// As one large pattern this rule hung for minutes on 70 characters, and the server with it: it is read piece by piece, and stays so.
test('no text, however odd, keeps the server busy', () => {
  const bits = ['行', '可以', '好', '嗯', '哈', ' ', '，', '？', '周四', '三点', '下午', '那天', '到时候', '我', '就', '都', '带', '见', '(', '（', '[', '{', '\\', '.', '-', 'a', 'ok ', "i'll ", 'see you ', 'and ', 'bring ', '3 ', '15:00 ', '👍', '@小雅 ', '@', '\n', '把', '给你', '帮', '：', '十', '点', '不'];
  const odd = bits.flatMap((bit, i) => [70, 2000].flatMap((n) => [bit.repeat(n), `行呀 ${(bit + bits[(i * 7 + 3) % bits.length]).repeat(n)}`, bits.map((_, k) => bits[(i * k + i) % bits.length].repeat(1 + (i % 9))).join('').repeat(n)].map((text) => text.slice(0, n))));
  let slowest = 0;
  for (const text of odd) for (const run of [() => yesTo(lines[0].question, text, { names, asker: ['米粒'] }), () => yesTo(lines[1].question, text, { names, asker: ['Mia'] }), () => oneOffer(text, { names }), () => sameTime(lines[0].question, text, { names })]) {
    const from = performance.now();
    run();
    slowest = Math.max(slowest, performance.now() - from);
  }
  assert.ok(odd.length > 250 && slowest < 100, `${odd.length} texts, the slowest took ${slowest.toFixed(1)} ms`);
});

// Mia's dots asked Ava for one time (chat-mia), or the group what each brings (chat-studio); behind one switch, off until it is decided.
// People take `pause` seconds before each line.
async function asked({ typedYes = true, saidYes, chat = 'chat-mia', pause = 10 } = {}) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const store = new Store({ demoReplies: false, typedYes, saidYes }), s = store.state, c = s.conversations.find((v) => v.id === chat), dots = s.agents.find((a) => a.uid === 'mia/dots');
  const as = (uid, f) => store.requestUser.run(uid, f), say = (uid, text, more) => { mock.timers.tick(pause * 1000); return as(uid, () => store.sendMessage(chat, { text, ...more })); };
  let n = 0;
  const write = (text, more) => agentSend(store, dots, c, { text, clientMessageId: `d${++n}`, ...more }), card = (uid) => as(uid, () => store.snapshot()).conversations.find((v) => v.id === chat).outcomes.at(-1);
  const propose = (input) => store.proposeOutcome(chat, { ...input }, dots), yes = (uid, o) => as(uid, () => store.respondOutcome(chat, o.id, { action: 'confirm' }));
  return { store, s, c, dots, as, say, write, propose, yes, card };
}
// The coming Thursday at three, by this computer's clock.
const thursday = () => { const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7)); d.setHours(15, 0, 0, 0); return d.toISOString(); };

test('one friend typed yes to the one time she was asked for: the owner sees it and settles it alone', async () => {
  const run = async ({ said, earlier = [], text = 'Thursday 15:00, see the stickers', due = thursday(), zones = {}, ...more }) => {
    const f = await asked(more);
    for (const [uid, timeZone] of Object.entries(zones)) await f.as(uid, () => f.store.updateSettings({ timeZone }));
    const ask = await f.say('ava', 'When do we look at the stickers?');
    await f.as('mia', () => f.store.giveGoal('chat-mia', { agentUid: 'mia/dots', messageId: ask.id, text: 'Thursday' }));
    const wrote = [];
    for (const line of earlier) wrote.push(await f.say('mia', line));
    const { message: q } = await f.write('Asking for Mia: Thursday at 3 pm, does that suit you?', { replyToId: ask.id, mentions: ['ava'] });
    for (const line of said) await f.say(line.by ?? 'ava', line.text ?? line, line.reply && { replyToId: line.reply === 'earlier' ? wrote[0].id : q.id });
    const { outcome } = await f.propose({ text, due, sourceId: ask.id }), before = f.card('mia').typed;
    await f.yes('mia', outcome);
    return { ...f, before, now: f.card('ava') };
  };
  const { before, now } = await run({ said: ['works for me', 'see you Thursday!'] });
  assert.deepEqual([before, now.status, now.confirmedBy, now.typed], [{ ava: 'see you Thursday!' }, 'agreed', ['ava', 'mia'], { ava: 'see you Thursday!' }]);
  for (const other of [{ said: ['works for me', 'but I have to leave at four'] }, { said: ['maybe'] }, { said: ['works for me'], text: 'Thursday 15:30, see the stickers' }, { said: ['works for me'], text: 'Thursday 15:00, at my place' },
    { said: ['works for me'], text: 'Thursday 15:00, with Ava' }, { said: ['works for me'], typedYes: false }]) {
    const { before: seen, now: waits } = await run(other);
    assert.deepEqual([seen, waits.status, waits.confirmedBy], [undefined, 'proposed', ['mia']], JSON.stringify(other));
  }
  // What may be meant for something else that Mia wrote is no yes to this, unless it is a reply to the question.
  const mia = (words) => ({ by: 'mia', text: words });
  for (const [counts, story] of [[true, { said: [mia('haha'), 'works for me'] }], [false, { said: [mia('Send me the photos from last week'), 'sure!'] }], [false, { said: [mia('Never mind, let us do Friday'), 'works for me'] }],
    [false, { said: ['works for me', mia('or Friday?'), 'ok'] }], [true, { said: [mia('Send me the photos from last week'), { text: 'works for me', reply: true }] }], [false, { said: [mia('What time?'), { text: 'works for me', reply: true }, 'I have to leave at four'] }],
    [false, { earlier: ['Can you send me the photos?'], said: ['sure!'] }], [true, { earlier: ['I have dots look for a day'], said: ['works for me'] }],
    [false, { earlier: ['I still have your drill'], said: [{ text: 'sure!', reply: 'earlier' }] }]]) {
    assert.equal((await run(story)).now.status, counts ? 'agreed' : 'proposed', JSON.stringify(story));
  }
  // Three o'clock is three by the clock of whoever asks, wherever the server runs; a friend with another clock taps on her own hour.
  const day = new Date(thursday()), seven = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 7)); // of that Thursday, wherever this runs
  for (const [status, zones] of [['agreed', { mia: 'Asia/Shanghai' }], ['agreed', { mia: 'Asia/Shanghai', ava: 'Asia/Singapore' }], ['proposed', { mia: 'Asia/Shanghai', ava: 'Europe/London' }], ['proposed', { mia: 'America/New_York' }]]) {
    assert.equal((await run({ said: ['works for me'], due: seven.toISOString(), zones })).now.status, status, JSON.stringify(zones));
  }
  // Under the card itself a yes is her tap; anything else is talk.
  const late = await run({ said: [] });
  await late.say('ava', 'let me look');
  assert.equal(late.card('ava').status, 'proposed');
  const other = await run({ said: [] });
  await other.say('ava', 'works for me');
  assert.deepEqual([other.card('mia').status, other.card('mia').typed], ['agreed', { ava: 'works for me' }]);
  const elsewhere = await run({ earlier: ['I still have your drill'], said: [] });
  await elsewhere.say('ava', 'sure!', { replyToId: elsewhere.s.messages.find((m) => m.text === 'I still have your drill').id });
  assert.equal(elsewhere.card('ava').status, 'proposed', 'said to the drill');
});

test('under a card a yes waits for the tap where money stands on it, or the home of whoever types; somebody else\'s home gives nothing of theirs away', () => {
  for (const [counts, card, hers = ['米粒', 'Mia']] of [[true, '周三 18:00 在阿乐家试摆一次'], [true, '周三晚上在阿乐的家试摆'], [true, "Wednesday 18:00 at Leo's place"], [true, '周六谁带什么\n阿乐：桌子'], [true, '大家都来'],
    [false, '周三 18:00 在阿乐家试摆一次', ['阿乐', 'Leo']], [false, "Wednesday 18:00 at Leo's place", ['阿乐', 'Leo']], [false, '周三 18:00 在米粒家试摆一次'], [false, '周三在家试摆一次'], [false, 'Wednesday at your place'],
    [false, '每人 200 块，周五前给阿乐'], [false, '在阿乐家吃饭，每人付 50'], [false, 'Everybody pays Leo 20 euros'], [false, 'Mia owes Leo for the train'], [false, '每人 50'], [false, '定金 300 元转给阿乐'], [true, '元旦在阿乐家吃饭'], [false, '周三 18:00 在小阿乐家', ['小阿乐']],
    // Bought, treated, shared out, lent, a number that is no hour and no date; keys, nights, any place of whoever types.
    ...['每人五十', 'AA', '米粒请客', '米粒买票', '米粒借阿乐三千', '押 500', '各出一半', '门票 80', 'Mia covers dinner', 'split the bill', 'Venmo Leo 80', 'twenty each', 'dinner is on Mia', '周六在米粒那儿集合', '周六在米粒宿舍', '钥匙放门口', '门禁码 4812', '苏苏周六住过来', "Saturday at Mia's", "party at Mia's flat", 'door code 4812', 'Sora stays the night'].map((v) => [false, v]),
    ...['12月28日 14:00 看展', '二月十二号看展', 'December 28 at 2 pm, the exhibition', '九点在门口汇合', '打出租车去', '请大家准时到', '记住带伞', '周六摆摊卖贴纸', '摊位在 12 号', "dinner at Leo's flat", 'Leo drives, Mia brings the table'].map((v) => [true, v])]) {
    assert.equal(yesUnder(card, '行呀', { names: [...names, '小阿乐'], hers }), counts, `${card} (${hers[0]})`);
  }
});

// What Leo's and Mia's agents settled in a talk, about something Leo's asked the group: its card has the time in words, and a home on it.
test('under a card that waits for me alone my yes is my yes, whatever the card is about, unless anything else came between', async () => {
  const CARD = "Wednesday 18:00 at Leo's place, trying the stall out";
  const run = async (story, { text = CARD, typedYes, before, pause } = {}) => {
    const f = await asked({ chat: 'chat-studio', typedYes, pause }), { store, s, c } = f, muse = s.agents.find((a) => a.uid === 'leo/muse');
    await f.say('mia', 'Later'); // to what they had asked her here before
    const ask = await f.say('leo', 'Which evening suits you for a practice run?');
    await before?.(f);
    const n = { id: 'n-typed', topicId: ask.id, status: 'open', parties: ['leo/muse', 'mia/dots'], startedBy: 'leo', approvedBy: ['leo', 'mia'], approveAt: {}, confirmedBy: [], turns: 0, at: ask.createdAt };
    (c.negotiations ||= []).push(n);
    await concludeNegotiation(store, muse, c.id, n.id, { summary: text });
    const o = c.outcomes.at(-1), leo = () => f.yes('leo', o);
    await story({ ...f, leo, mia: (line, more) => f.say('mia', line, more) });
    return { ...f, o, n };
  };
  for (const [counts, what, story, more] of [
    [true, 'it waits for me', async ({ leo, mia }) => { await leo(); await mia('sure!'); }],
    [true, 'before Leo has said yes', async ({ leo, mia }) => { await mia('sure!'); await leo(); }],
    [true, 'and somebody goes on after me', async ({ leo, mia, say }) => { await mia('sure!'); await say('ava', 'Can you bring the lamp?'); await leo(); }],
    [true, 'its own day again', async ({ leo, mia }) => { await leo(); await mia('sure, see you Wednesday'); }],
    [false, 'another day', async ({ leo, mia }) => { await leo(); await mia('sure, see you Thursday'); }],
    [false, 'with a but', async ({ leo, mia }) => { await leo(); await mia('sure, but I have to leave at eight'); }],
    [false, 'with a but a moment later', async ({ leo, mia }) => { await mia('sure!'); await mia('but I have to leave at eight'); await leo(); }],
    [false, 'somebody else asked meanwhile', async ({ leo, mia, say }) => { await leo(); await say('ava', 'Can you bring the lamp?'); await mia('sure!'); }],
    [false, 'or had asked just before', async ({ leo, mia }) => { await leo(); await mia('sure!'); }, { before: ({ say }) => say('ava', 'Mia, can you bring the lamp?') }],
    [false, 'my agent told me something meanwhile', async ({ leo, mia, write }) => { await leo(); await write('You are at the dentist on Wednesday.', { private: true }); await mia('sure!'); }],
    [false, 'said to an older message', async ({ leo, mia, s }) => { await leo(); await mia('sure!', { replyToId: s.messages.find((m) => m.conversationId === 'chat-studio').id }); }],
    [true, 'to a list', async ({ leo, mia }) => { await leo(); await mia('sure!'); }, { text: 'Who brings what?\nLeo: the table\nMia: not said yet' }],
    [false, 'a line of my own for the list', async ({ leo, mia }) => { await leo(); await mia("sure, I'll bring the table"); }, { text: 'Who brings what?\nLeo: the table\nMia: not said yet' }],
    [false, 'where a typed yes counts for nothing', async ({ leo, mia }) => { await leo(); await mia('sure!'); }, { typedYes: false }],
  ]) {
    const { o, n, card } = await run(story, more);
    assert.deepEqual([o.status, n.confirmedBy.toSorted(), card('leo').typed && Object.keys(card('leo').typed)], counts ? ['agreed', ['leo', 'mia'], ['mia']] : ['proposed', ['leo'], undefined], what);
  }
  // Nobody reads a card and answers it within a few seconds: such a line had been written to what stood there before.
  for (const [pause, status] of [[4, 'proposed'], [6, 'agreed']]) assert.equal((await run(async ({ leo, mia }) => { await leo(); await mia('sure!'); }, { pause })).o.status, status, `${pause} s`);
  // Taken back, it waits for me again.
  const { o, n, as, store, s } = await run(async ({ leo, mia }) => { await leo(); await mia('sure!'); });
  await as('mia', () => store.deleteMessage(s.messages.findLast((m) => m.senderId === 'mia').id));
  assert.deepEqual([o.status, o.confirmedBy, n.confirmedBy, o.typed], ['proposed', ['leo'], ['leo'], undefined]);
});

test('under a card a yes is none while something else waits for her answer, also from whoever put the card up, their agent, and hours ago', async () => {
  for (const [counts, what, lines, byAgent, chat] of [
    [true, 'nothing waits', []], [true, 'only told her something', [['mia', 'I am home', 5]]],
    [false, 'asked for the photos', [['mia', 'Please send me the photos', 5]]], [false, 'asked for a lift hours ago', [['mia', 'Can you pick me up on Saturday?', 200]]],
    [true, 'which she has answered', [['mia', 'Can you pick me up on Saturday?', 200], ['ava', 'Not on Saturday', 100]]], [true, 'days ago', [['mia', 'Can you pick me up on Saturday?', 3000]]],
    [false, 'asked everybody, and nobody has said a thing', [['leo', 'Who can bring the table?', 60]], false, 'chat-studio'], [true, 'and somebody has', [['leo', 'Who can bring the table?', 60], ['nina', 'I can', 50]], false, 'chat-studio'],
    [false, 'asked her by name', [['leo', 'Ava, can you bring the table?', 60], ['nina', 'I have chairs', 50]], false, 'chat-studio'], [false, 'called her', [['call', '', 60]]],
    [true, 'the agent asked this', [['dots', 'Asking for Mia: Thursday at 3 pm, does that suit you?', 5, 'same']], true], [false, 'and something else', [['dots', 'Asking for Mia: can you bring the table on Saturday?', 5]], true],
  ]) {
    const { store, s, c, as, say, write, propose, yes } = await asked({ chat }), back = (id, minutes) => { s.messages.find((m) => m.id === id).createdAt = new Date(Date.now() - minutes * 60_000).toISOString(); };
    const source = await say('ava', 'The stickers are nearly done');
    back(source.id, 4000);
    const goal = (text, more) => as('mia', () => store.giveGoal(c.id, { agentUid: 'mia/dots', text, ...more }));
    if (byAgent) await goal('Thursday', { messageId: source.id });
    for (const [who, text, minutes, same] of lines) {
      if (who === 'call') s.messages.push({ id: 'call', conversationId: c.id, senderId: 'mia', call: { type: 'voice', participants: ['mia'] }, text: '', mentions: [], seq: ++c.lastSeq });
      const id = who === 'call' ? who : who !== 'dots' ? (await say(who, text)).id : (await write(text, { mentions: ['ava'], ...(same ? { replyToId: source.id } : { goalId: (await goal('The table')).id }) })).message.id;
      back(id, minutes);
    }
    const card = { sourceId: source.id, text: 'Thursday 15:00, see the stickers', people: ['ava'] }, o = byAgent ? (await propose(card)).outcome : await as('mia', () => store.proposeOutcome(c.id, { ...card, kind: 'plan' }));
    if (byAgent) await yes('mia', o);
    await say('ava', 'works for me');
    assert.equal(c.outcomes.find((v) => v.id === o.id).status, counts ? 'agreed' : 'proposed', what);
  }
});

test('a data folder from a computer that knew another time zone opens here: nobody is kept from their chats by a name', async () => {
  const { store, s, as, say, write, propose } = await asked(), ask = await say('ava', 'When do we look at the stickers?');
  await as('mia', () => store.updateSettings({ timeZone: 'Asia/Shanghai' }));
  await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', messageId: ask.id, text: 'Thursday' }));
  await write('Asking for Mia: Thursday at 3 pm, does that suit you?', { replyToId: ask.id, mentions: ['ava'] });
  await say('ava', 'works for me');
  await propose({ text: 'Thursday 15:00, see the stickers', due: thursday(), sourceId: ask.id });
  const settings = [s.settings, ...Object.values(s.preferences)].find((p) => p.timeZone);
  settings.timeZone = 'Asia/Nowhere';
  upgrade(s);
  assert.deepEqual([settings.timeZone, as('mia', () => store.snapshot()).conversations.length > 0], [undefined, true]);
});

// Mia's question to the group, what comes after it in the chat ([who, what]), as replies unless somebody only typed it, and the list her dots puts up in the words it was given.
async function quoted(after, list, { due, question = 'Who brings what on Saturday?', people = ['leo'], told, then } = {}) {
  const f = await asked({ chat: 'chat-trip', typedYes: false, saidYes: true });
  const ask = await f.say('mia', question), sent = [];
  const goal = await f.as('mia', () => f.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: ask.id }));
  for (const [uid, text, more] of after) if (uid === 'dots') await f.store.remind(f.s.messages.find((m) => m.id === goal.id));
  else sent.push(await f.say(uid, text, more === 'typed' ? {} : { replyToId: ask.id, ...more }));
  if (told) await f.as('mia', () => f.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: ask.id, text: told }));
  const said = Object.fromEntries(people.map((uid) => [uid, sent.findLast((m) => m.senderId === uid && has(f.s, 'mia/dots', m.id))?.id]).filter(([, id]) => id));
  const made = await f.propose({ text: list, sourceId: ask.id, people, said, ...(due && { due }) });
  await then?.(f, sent);
  await f.yes('mia', made.outcome);
  return { ...f, ask, sent, said, notice: made.notice, id: made.outcome.id, now: () => f.card('leo') };
}

test('a list is a yes of theirs only where it is nothing but quotations: the question, and all that each typed since they were asked', async () => {
  const Q = 'Who brings what on Saturday?', SOON = new Date(Date.now() + 40 * 3_600_000).toISOString();
  for (const [what, after, list, more, counts = ['leo']] of [
    ['word for word', [['leo', "I'll bring the table and, if it fits, the lamp"]], `${Q}\nLeo: I'll bring the table and, if it fits, the lamp`],
    ['signs, case and a laugh do not count', [['leo', 'haha'], ['leo', 'The table 😄']], `who brings what on saturday\nLeo: the table.`],
    ['two lines are one answer', [['leo', 'the table'], ['leo', 'and a lamp']], `${Q}\nLeo: the table, and a lamp`],
    ['who has said nothing stands there so, and is asked for their line', [['leo', 'the table']], `${Q}\nLeo: the table\nAva: not said yet`],
    ['each for themselves', [['leo', 'the table'], ['ava', 'stickers']], `${Q}\nLeo: the table\nAva: stickers`, { people: ['leo', 'ava'] }, ['leo', 'ava']],
    ['a part of it leaves the others theirs', [['leo', 'the table'], ['ava', 'stickers'], ['ava', 'my knee hurts', 'typed']], `${Q}\nLeo: the table\nAva: stickers`, { people: ['leo', 'ava'] }],
    ['a reply to the question, whatever was asked in between', [['ava', 'What time?', 'typed'], ['leo', 'the table']], `${Q}\nLeo: the table`],
    ['once her agent had asked again', [['dots'], ['leo', 'the table']], `${Q}\nLeo: the table`],
    ['with what she told only her agent', [['leo', 'the table']], `${Q}\nLeo: the table\nMia: a tablecloth`, { told: 'A tablecloth' }],
    ['in Chinese', [['leo', '桌子我有 灯也拿上']], '周六谁带什么\nLeo：桌子我有，灯也拿上', { question: '周六谁带什么？' }],
    ['more than he said', [['leo', 'the table']], `${Q}\nLeo: the table and his car`, {}, []],
    ['less than he said', [['leo', 'no table from me']], `${Q}\nLeo: table from me`, {}, []],
    ['his condition left out', [['leo', 'the table, if somebody picks me up']], `${Q}\nLeo: the table`, {}, []],
    ['what he said after it left out', [['leo', 'the table'], ['leo', 'no wait, I have none', 'typed']], `${Q}\nLeo: the table`, {}, []],
    ['the question turned round', [['leo', 'me']], 'Who can come on Saturday?\nLeo: me', { question: "Who can't come on Saturday?" }, []],
    ['a demand on top', [['leo', 'the table']], `${Q} And 20 each for Mia\nLeo: the table`, {}, []],
    ['a line for everybody', [['leo', 'the table']], `${Q}\nLeo: the table\nAlso: at seven, all of us`, {}, []],
    ["somebody else's line in the agent's words", [['leo', 'the table'], ['ava', 'stickers']], `${Q}\nLeo: the table\nAva: stickers, Leo picks her up`, {}, []],
    ["her line in the agent's words", [['leo', 'the table']], `${Q}\nLeo: the table\nMia: 20 from each`, {}, []],
    ['a picture beside it', [['leo', 'the table'], ['leo', '', { replyToId: null, attachments: [{ name: 'a.png', type: 'image/png', url: 'data:image/png;base64,iVBORw0KGgo=' }] }]], `${Q}\nLeo: the table`, {}, []],
    ['a second line for him', [['leo', 'the table']], `${Q}\nLeo: the table\nLeo: cleans up`, {}, []],
    ['no line for him', [['leo', 'ok']], 'Leo cleans up', {}, []],
    ['a time that nobody named', [['leo', 'the table']], `${Q}\nLeo: the table`, { due: SOON }, []],
    ['money and a home in his own words', [['leo', 'I pay the drinks, the table is at my place']], `${Q}\nLeo: I pay the drinks, the table is at my place`],
    ['his question as he asked it', [['leo', 'the table?']], `${Q}\nLeo: the table?`],
    ['what he asks back, as if he had said it', [['leo', 'the table?']], `${Q}\nLeo: the table`, {}, []],
    ['he is in doubt', [['leo', 'the table 🤷']], `${Q}\nLeo: the table`, {}, []],
    ['he answers somebody else', [['ava', 'Leo, do you still have my drill?', 'typed'], ['leo', 'the drill, yes', 'typed']], `${Q}\nLeo: the drill, yes`, {}, []],
  ]) {
    const f = await quoted(after, list, more), o = f.now();
    assert.deepEqual([o.confirmedBy.filter((uid) => uid !== 'mia'), o.status === 'agreed', Object.keys(o.typed ?? {})], [counts, !o.unsaid?.length && counts.length === (more?.people ?? ['leo']).length, counts], what);
    assert.equal(/ will be asked to confirm/.test(f.notice), o.status !== 'agreed' && !o.unsaid?.length && Object.keys(f.said).length > 0, what);
  }
  // What her agent asked them for her, where she had written nothing herself, stands on top without its beginning.
  assert.deepEqual(ownLines('周六谁带什么\n阿乐：桌子', '帮米粒问一下：@leo @ava 周六谁带什么？', { leo: { lines: ['桌子'], sure: true } }, { leo: ['阿乐'] }), ['leo']);
});

test('whoever changes or takes back what stands for their yes is asked, before the list is sent and after', async () => {
  const LIST = 'Who brings what on Saturday?\nLeo: the table\nAva: stickers', people = ['leo', 'ava'], said = [['leo', 'the table'], ['ava', 'stickers']], change = (f, [m]) => f.as('leo', () => f.store.editMessage(m.id, 'nothing')), takeBack = (f, [m]) => f.as('leo', () => f.store.deleteMessage(m.id)), more = (f) => f.say('leo', 'no wait, I have none');
  const stands = (f) => { const { status, confirmedBy, typed, agreedAt } = f.now(); return [status, confirmedBy.toSorted(), typed, Boolean(agreedAt)]; }, open = ['proposed', ['ava', 'mia'], { ava: 'stickers' }, false], agreed = ['agreed', ['ava', 'leo', 'mia'], { leo: 'the table', ava: 'stickers' }, true];
  // Whose line is no quotation any more is asked, and nobody else.
  for (const then of [change, takeBack, more]) assert.deepEqual(stands(await quoted(said, LIST, { people, then })), open, then.name);
  for (const then of [change, takeBack]) {
    const f = await quoted(said, LIST, { people });
    assert.deepEqual(stands(f), agreed);
    await then(f, f.sent);
    assert.deepEqual(stands(f), open, then.name);
    // His tap is as good as ever, and stays his whatever becomes of his words.
    await f.yes('leo', { id: f.id });
    assert.deepEqual([f.now().status, f.now().typed], ['agreed', { ava: 'stickers' }]);
  }
  // Of two lines either.
  const two = await quoted([['leo', 'the table'], ['leo', 'and a lamp'], ['ava', 'stickers']], 'Who brings what on Saturday?\nLeo: the table and a lamp\nAva: stickers', { people });
  assert.equal(two.now().status, 'agreed');
  await takeBack(two, two.sent);
  assert.deepEqual(stands(two), open);
  // What he says once it is agreed is said later; and long after, he may tidy up.
  const f = await quoted(said, LIST, { people });
  await f.as('leo', async () => f.store.deleteMessage((await f.say('leo', 'see you')).id));
  assert.deepEqual(stands(f), agreed);
  f.c.outcomes.at(-1).at = new Date(Date.now() - 8 * 86_400_000).toISOString();
  await takeBack(f, f.sent);
  assert.deepEqual(stands(f).slice(0, 2), agreed.slice(0, 2));
});

// Sending a list only sends it. Leo has typed what he brings, Ava nothing yet, and Mia's dots makes a list of it.
const asReply = (v) => ({ replyToId: v.s.messages.findLast((m) => m.senderId === 'mia' && !m.privateTo && /\?|？/.test(m.text)).id });
async function missing({ list = (Q) => `${Q}\nLeo: the table\nAva: not said yet`, question = 'Who brings what on Saturday?', people = ['ava', 'leo'], quote = true, reminds, before, named, ...switches } = {}) {
  const f = await asked({ chat: 'chat-trip', typedYes: true, saidYes: true, ...switches });
  if (named) await f.as('ava', () => f.store.updateProfile({ name: named }));
  const ask = await f.say('mia', question);
  await f.as('mia', () => f.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: ask.id }));
  const table = await f.say('leo', 'the table', { replyToId: ask.id });
  await f.as('mia', () => f.store.show(f.s.messages.findLast((m) => m.assist?.targetId === ask.id).id, [table.id])); // to her own question nothing goes by itself
  if (reminds) await f.store.remind(f.s.messages.find((m) => m.assist && m.assist.targetId === ask.id));
  const reminded = f.s.messages.findLast((m) => m.reminds), { outcome } = await f.propose({ text: list(question), sourceId: ask.id, people, ...(quote && { said: { leo: table.id } }) });
  await before?.(f);
  await f.yes('mia', outcome);
  const line = (text, more = { replyToId: ask.id }) => f.say('ava', text, more), o = f.c.outcomes.at(-1), rows = () => o.text.split('\n').slice(1);
  return { ...f, ask, o, line, rows, table, reminded, stands: () => [o.status, o.confirmedBy.toSorted(), o.unsaid ?? [], rows()], may: (uid) => f.card(uid).may };
}

test('what somebody says at another card about the same message is no line of theirs for a list', async () => {
  const f = await missing(), was = f.stands();
  await f.as('ava', async () => { const { id } = await f.store.proposeOutcome('chat-trip', { text: 'Load the van', people: ['leo'], sourceId: f.ask.id }); await f.store.respondOutcome('chat-trip', id, { action: 'decline', text: 'Monday at five instead' }); });
  assert.deepEqual([f.stands(), f.s.messages.at(-1).text], [was, 'Monday at five instead']);
});

test('who has said nothing for a list is asked for their line and for no yes; what they answer goes into their row as they wrote it', async () => {
  const open = ['proposed', ['leo', 'mia'], ['ava'], ['Leo: the table', 'Ava: not said yet']], done = (words) => ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', `Ava: ${words}`]];
  const f = await missing(), chat = (uid) => f.as(uid, () => f.store.snapshot()).conversations.find((v) => v.id === 'chat-trip');
  assert.deepEqual([f.stands(), f.may('ava'), f.may('leo').includes('confirm'), chat('ava').unread > 0], [open, ['say'], false, true]);
  // No yes of hers, tapped or typed, and no laugh or face alone; nor what she writes in the chat, or in reply to something else.
  await assert.rejects(f.yes('ava', f.o), { status: 409, message: /your line/ });
  for (const [text, more] of [['sure!', {}], ['haha'], ['😂'], ['哈哈哈'], ['see you there', {}], ['fine with me', { replyToId: f.table.id }], ["not sure yet, I'll let you know", {}]]) await f.line(text, more);
  assert.deepEqual(f.stands(), open);
  await f.line('stickers\nand tape');
  assert.deepEqual([f.stands(), f.card('leo').typed, chat('leo').news], [done('stickers and tape'), { leo: 'the table', ava: 'stickers\nand tape' }, f.o.id]);
  // Her row goes with her message: changed as she changes it, and gone when she takes it back. Then it waits for her line again.
  const mine = f.s.messages.at(-1).id;
  await f.as('ava', () => f.store.editMessage(mine, '30 stickers'));
  assert.deepEqual(f.stands(), done('30 stickers'));
  await f.as('ava', () => f.store.deleteMessage(mine));
  assert.deepEqual([f.stands(), f.may('ava'), f.card('leo').typed], [open, ['say'], { leo: 'the table' }]);
  await f.line('Ava: tape');
  assert.deepEqual(f.stands(), done('tape'));
  // What she adds to it goes in as well, and out again.
  await f.line('and scissors');
  assert.deepEqual(f.stands(), done('tape and scissors'));
  await f.as('ava', () => f.store.deleteMessage(f.s.messages.at(-1).id));
  assert.deepEqual(f.stands(), done('tape'));
  // A reply to what dots asked for her is an answer to it as well.
  const g = await missing({ reminds: true });
  await g.line('stickers', { replyToId: g.reminded.id });
  assert.deepEqual(g.stands(), done('stickers'));
});

test('a reply that is plainly an answer is the row, and nobody nods to it; so is one from before the list went out. Any other that may be one is offered to its writer alone, and a put-off or a question back is none', async () => {
  const both = async (text) => { const f = await missing(), g = await missing({ before: (v) => v.say('ava', text, { replyToId: v.s.messages.findLast((m) => m.senderId === 'mia' && !m.privateTo).id }) }); await f.line(text); return [f, g]; };
  const done = (words) => ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', `Ava: ${words}`]], open = ['proposed', ['leo', 'mia'], ['ava'], ['Leo: the table', 'Ava: not said yet']], offer = (f, uid = 'ava') => f.as(uid, () => f.store.snapshot(uid)).conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === f.o.id).offer;
  for (const [text, words = text] of [['the lamps'], ['30 candles'], ['我带折叠桌'], ['Ava: tape', 'tape'], ['nothing from me']]) for (const f of await both(text)) assert.deepEqual([f.stands(), offer(f)], [done(words), undefined], text);
  for (const text of ['not sure yet, maybe later', 'which table?', 'ok!', '还缺啥不', '都行', "no idea, I'll let you know"]) for (const f of await both(text)) assert.deepEqual([f.stands(), offer(f)], [open, undefined], text);
  for (const text of ['我带折叠桌，家里那张还结实', 'my brother is coming along']) for (const f of await both(text)) {
    const mine = f.s.messages.findLast((m) => m.senderId === 'ava').id;
    assert.deepEqual([f.stands(), offer(f), offer(f, 'mia'), offer(f, 'leo')], [open, mine, undefined, undefined], text);
    await f.as('ava', () => f.store.respondOutcome('chat-trip', f.o.id, { action: 'say', messageId: mine }));
    assert.deepEqual(f.stands(), done(text));
    await f.line('and tape');
    assert.deepEqual(f.stands(), done(`${text} and tape`), 'what they have put there stays, and a plain reply adds to it');
  }
  // What is no plain answer is not for the agent that reads the list, also where its writer has a row: a later reply adds nothing, and reworded so a line leaves the row, also one that she put there. The new words are offered to her.
  for (const [first, tapped] of [['the lamps'], ['my brother is coming along', true]]) {
    const f = await missing(), { id } = await f.line(first);
    if (tapped) await f.as('ava', () => f.store.respondOutcome('chat-trip', f.o.id, { action: 'say', messageId: id }));
    await f.line('I had a row with my boss last night');
    assert.deepEqual([f.stands(), offer(f)], [done(first), undefined], first);
    await f.as('ava', () => f.store.deleteMessage(f.s.messages.at(-1).id));
    await f.as('ava', () => f.store.editMessage(id, `${first}, and I had a row with my boss last night`));
    assert.deepEqual([f.stands()[3], offer(f)], [open[3], id], first);
  }
  // To who brings what one thing alone is an answer where the judge knows it.
  for (const text of ['flu', 'a summons', '感冒', '大姨妈', '感冒 蜡烛']) { const f = await missing(); await f.line(text); assert.deepEqual(f.stands(), open, text); }
  // The agent reads her row on its card: the tick of her line says so, to her alone.
  const told = await missing(), lamps = await told.line('the lamps'), had = (uid) => told.as(uid, () => told.store.snapshot(uid)).messages.find((m) => m.id === lamps.id).had;
  assert.deepEqual([had('ava'), had('leo')], [{ 'mia/dots': 'given' }, undefined]);
  // Without a reply it has to be plain that she means the list.
  const f = await missing({ before: (v) => v.say('ava', 'let me check') });
  assert.deepEqual(f.may('ava'), ['say']);
});

test('what is a line of a list where it is no reply, and what says nothing for it', () => {
  const Q = '周六谁带什么？', EN = 'Who brings what on Saturday?';
  for (const [question, lines] of [[Q, ['桌子', '我带桌子，灯还没想好', '桌布我带 九点到', '不来了', '这次我不带东西', '阿乐：桌子有 灯也拿上', '30 个蜡烛', '啥也不带哈哈', '可以带个锅', '桌子，要几张？', '忙死了，但蛋糕我会做', '随便，那我带水吧', '你们带啥我不管，我带音响', '问题不大，桌椅都有', '带两盏灯，还缺什么跟我说', '叫两个披萨', '找了个大锅']], [EN, ['the table', "I'll bring the lamp, not sure about the chairs", 'nothing from me this time', 'stickers and tape', "I can't come", 'cups, what size?', "I guess I'll bring the tent", 'bags. busy that morning so I come at ten']],
    ['周六谁能来？', ['可以', '我能来', '来不了']], ['周六中午吃什么？', ['都行', '火锅']], ['Can everybody make it at seven?', ['yes', 'sure!', 'only at eight']]]) assert.deepEqual(lines.filter((v) => !isLine(v, question)), [], question);
  for (const [question, lines] of [[Q, ['还没想好', '等我问问', '可以', '都行', '还没说', '好的好的', '晚点告诉你', '不知道诶', '看看再说', '哈哈哈', '收到！', '😂', '在开会，晚点说', '还差什么？', '你带啥我就带啥', '有人带桌子了吗', '能不能让阿乐带', '现在说不好', '叫阿乐带吧', '找个人带桌子', '真的吗？！可以呀']], [EN, ['ok', 'sure!', 'not sure yet', "I'll let you know", 'let me ask my mum', "don't know", 'haha', 'sounds good', "what's left?", 'depends on the weather', 'does anyone have a table?', 'one sec', 'really? but ok']],
    ['周六谁能来？', ['还不确定', '我看看']]]) assert.deepEqual(lines.filter((v) => isLine(v, question)), [], question);
});

test('somebody whose row is not their own words says yes to it, beside one whose line is missing; the list waits for both', async () => {
  const both = (Q) => `${Q}\nLeo: table, 9:00\nAva: not said yet`, f = await missing({ list: both, quote: false });
  assert.deepEqual([f.stands(), f.may('leo')[0], f.may('ava')], [['proposed', ['mia'], ['ava'], ['Leo: table, 9:00', 'Ava: not said yet']], 'confirm', ['say']]);
  await f.line('stickers');
  assert.deepEqual(f.stands(), ['proposed', ['ava', 'mia'], [], ['Leo: table, 9:00', 'Ava: stickers']]);
  await f.yes('leo', f.o);
  assert.equal(f.o.status, 'agreed');
  // The other way round, and where no typed yes counts: her own line is as good as a tap.
  const g = await missing({ list: both, quote: false, typedYes: false, saidYes: false });
  await g.yes('leo', g.o);
  assert.equal(g.o.status, 'proposed');
  await g.line('stickers');
  assert.equal(g.o.status, 'agreed');
});

test('a line is a yes to a list of nothing but such rows: what costs her besides, or speaks of her elsewhere, waits for her tap', async () => {
  const f = async (row, more) => { const v = await missing({ list: (Q) => `${Q}\nLeo: a table\nAva: not said yet${row}`, quote: false, typedYes: false, saidYes: false, ...more }); return { ...v, after: async () => { await v.line('stickers'); return [v.o.confirmedBy.includes('ava'), v.may('ava').includes('confirm'), v.rows()[1]]; } }; };
  assert.deepEqual(await (await f('')).after(), [true, false, 'Ava: stickers']); // the table is Leo's to say yes to
  for (const row of ['\nEach of us pays 200', '\nAva: pays the deposit', '\nMia: the lamps, and Ava buys them', '\nMia: the lamps, everybody else cooks']) assert.deepEqual(await (await f(row)).after(), [false, true, 'Ava: stickers'], row);
  // The agent says that she has not answered, although she has: her words are put in, and what else it wrote has no yes of hers.
  const g = await f('\nEach of us pays 200', { before: (v) => v.say('ava', 'stickers', asReply(v)) });
  assert.deepEqual([g.o.confirmedBy, g.may('ava').includes('confirm'), g.rows()[1]], [['mia'], true, 'Ava: stickers']);
  // A row for Leo in the agent's own words is his to say yes to, and none of hers.
  const h = await f('', { before: (v) => v.say('ava', 'stickers', asReply(v)) });
  assert.deepEqual([h.o.confirmedBy.toSorted(), h.may('ava').includes('confirm'), h.may('leo').includes('confirm')], [['ava', 'mia'], false, true]);
});

test('a row for all asks everybody, whether it has a colon or not, and one for other things does not', async () => {
  for (const [row, all] of [['Everyone: own cups', true], ['everybody brings a cup', true], ['大家：自带杯子', true], ['所有人：自带杯子', true], ['大家自己带杯子', true], ['每人一把椅子', true], ['Others: tape and rope', false], ['其他：纸巾', false], ['Start: at seven', false]]) {
    const f = await missing({ list: (Q) => `${Q}\nLeo: the table\nAva: stickers\n${row}`, before: (v) => v.say('ava', 'stickers', asReply(v)) });
    assert.deepEqual(['leo', 'ava'].filter((uid) => f.may(uid).includes('confirm')), all ? ['leo', 'ava'] : [], row);
  }
});

test('what somebody writes into their own row asks nobody else, whatever it says of them, of everybody or of money: it stands under their name, and nothing is settled by it', async () => {
  const f = await missing();
  await f.line('stickers');
  for (const text of ['stickers and 30 candles', 'stickers, and Leo gets the ice', 'stickers, everybody else cooks', 'stickers, you owe me 20 euros', '我带折叠桌，家里那张还结实']) {
    await f.line(text, { replyToId: f.ask.id, line: f.o.id });
    assert.deepEqual(f.stands(), ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', `Ava: ${text}`]], text);
  }
});

test('whose row is in other words than their own says yes to it, and so does everybody whom it names, asked or not; nobody else, unless it speaks of all, of money or of a home', async () => {
  const asks = (f) => ['leo', 'ava', 'sora'].filter((uid) => f.may(uid).includes('confirm')), list = (row, more) => missing({ list: (Q) => `${Q}\nLeo: the table\n${row}`, before: (v) => v.say('ava', 'stickers', asReply(v)), ...more });
  // What names whom it asks is looked over, and nothing is settled by it (`look`): Leo's place asks Leo. A home of nobody's, money and what is about all stay something to agree to.
  for (const [row, who, look] of [['Ava: the stickers for the stall', ['ava'], true], ['Ava: stickers, and Sora drives', ['ava', 'sora'], true], ["Lamps: Sora's", ['sora'], true], ['Lamps: nobody yet', [], true], ["Ava: the stickers, at Leo's place", ['leo', 'ava'], true], ['Ava: stickers', [], true], ['Ava: 零钱、剪刀', ['ava'], true], ['Ava: the cash box', ['ava'], true],
    ['Ava: stickers\nLamps: 20 euros', ['leo', 'ava']], ['Ava: 收 20 块钱', ['leo', 'ava']], ['Ava: stickers\nAlso: we meet at seven', ['leo', 'ava']], ['Ava: the stickers, at my place', ['leo', 'ava']], ['Ava: gets the tickets', ['ava']], ['Ava: a loan from Leo', ['leo', 'ava']],
    // Beside the home whose name it says a row may speak of money or of all.
    ["Ava: the stickers, at Leo's place, and it is 20 a head", ['leo', 'ava']], ["Ava: stickers\nHot pot at Leo's place, split the bill", ['leo', 'ava']], ["Ava: stickers\nLeo's place, everybody brings a cup", ['leo', 'ava']]]) { const f = await list(row); assert.deepEqual([asks(f), f.card('leo').look], [who, look], row); }
  // The line on top is not the question as she asked it.
  const other = await list('Ava: stickers', { list: () => 'Saturday\nLeo: the table\nAva: stickers' });
  assert.deepEqual([asks(other), other.card('leo').look], [['leo', 'ava'], undefined]);
  // Whom it asks and says nothing of has nothing there to look over.
  const f = await list('Ava: stickers'), asked = (more) => isLook(f.s, f.c, new Set(), { ...f.o, required: [...f.o.required, 'sora'], ...more });
  assert.deepEqual([asked(), asked({ unsaid: ['sora'] }), asked({ text: `${f.o.text}\nLamps: Sora` }), asked({ unsaid: ['sora'], due: f.o.at })], [false, true, true, false]);
});

test('whoever looked over a row in the words of an agent is asked again once somebody writes of them into their own, and whoever agreed to a list also once it is about everybody or money; whoever typed theirs is not', async () => {
  const f = await missing({ list: (Q) => `${Q}\nLeo: table, 9:00\nAva: not said yet`, quote: false }), said = () => [f.o.status, f.o.confirmedBy.toSorted()];
  await f.yes('leo', f.o);
  await f.line('stickers');
  assert.deepEqual(said(), ['agreed', ['ava', 'leo', 'mia']]);
  const change = (v, text) => v.line(text, { replyToId: v.ask.id, line: v.o.id }), edit = (text) => change(f, text);
  await edit('stickers, and Leo pays the van');
  assert.deepEqual([said(), f.may('leo').includes('confirm')], [['proposed', ['ava', 'mia']], true]);
  await f.yes('leo', f.o);
  for (const text of ['stickers and tape', 'stickers, everybody else cooks', 'stickers, 20 euros each']) { await edit(text); assert.deepEqual(said(), ['agreed', ['ava', 'leo', 'mia']], text); }
  const all = await missing({ list: (Q) => `${Q}\nLeo: the table\nAva: not said yet\nAlso: we meet at seven` });
  await all.yes('leo', all.o); await all.line('stickers'); await all.yes('ava', all.o);
  assert.equal(all.o.status, 'agreed');
  for (const text of ['stickers, everybody else cooks', 'stickers, 20 euros each']) { await change(all, text); assert.deepEqual([all.o.status, all.may('leo').includes('confirm')], ['proposed', true], text); await all.yes('leo', all.o); }
  const own = await missing(); // Leo's row is what he typed: nothing is settled by such a list, and nobody nods to it
  await own.line('stickers');
  await change(own, 'stickers, and Leo pays the van');
  assert.deepEqual([own.o.status, own.o.confirmedBy.toSorted()], ['agreed', ['ava', 'leo', 'mia']]);
});

test('under a list that asks only them to look it over 对的 is what it asks for, and nothing else with it; where they agree to something it is no yes', async () => {
  const under = async (text, { row = '', all = Boolean(row), between } = {}) => {
    const f = await missing({ list: (Q) => `${Q}\nLeo: table, 9:00\nAva: stickers${row}`, quote: false, before: (v) => v.say('ava', 'stickers', asReply(v)) });
    if (all) await f.yes('ava', f.o);
    if (between) await f.say('ava', between);
    await f.say('leo', text);
    return f.o.confirmedBy.includes('leo');
  };
  for (const text of ['对', '对的', '嗯 对', '没错', '是的', "that's right", 'Correct', 'yep', '可以']) assert.equal(await under(text), true, text);
  for (const text of ['对，不过灯是苏苏带', '不对', '对吗？', 'right now I have no table']) assert.equal(await under(text), false, text);
  assert.equal(await under('对的', { between: 'Leo, is it cold out there?' }), false);
  assert.equal(await under('对的', { row: '\nAlso: we meet at seven' }), false);
  // Not to what costs, nor to his home: there he taps, as under any card. Nor with a face or in a tone that says otherwise.
  for (const row of ['\nThe van: Leo covers the bill', '\nTickets: Leo', "\nWhere: Leo's place"]) for (const text of ['对', "that's right"]) assert.equal(await under(text, { row, all: false }), false, `${text} under ${row}`);
  for (const text of ['对👎', '对❌', '对…', 'Yeah, right.']) assert.equal(await under(text), false, text);
});

test('somebody puts another line in the place of theirs, or takes it back: the row follows, and nobody nods to it', async () => {
  const open = ['proposed', ['leo', 'mia'], ['ava'], ['Leo: the table', 'Ava: not said yet']], done = (words) => ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', `Ava: ${words}`]];
  const f = await missing(), instead = (text, more) => f.line(text, { replyToId: f.ask.id, line: f.o.id, ...more });
  await assert.rejects(instead('tape'), { status: 409 }); // she has none yet
  await f.line('glue');
  assert.deepEqual([f.stands(), f.may('ava').includes('line'), f.may('mia').includes('line')], [done('glue'), true, false]);
  await instead('stickers and tape');
  await f.line('and scissors');
  assert.deepEqual(f.stands(), done('stickers and tape and scissors'));
  for (const wrong of [{ line: 'nothing' }, { replyToId: f.table.id }]) await assert.rejects(instead('glue', wrong), { status: 409 });
  // Both taken back, the line that she had put another in the place of is not offered to her again.
  const was = await missing(), [glue] = [await was.line('glue'), await was.line('tape', { replyToId: was.ask.id, line: was.o.id })];
  await was.as('ava', () => was.store.deleteMessage(was.s.messages.at(-1).id));
  assert.deepEqual([was.stands(), glue.deleted, was.as('ava', () => was.store.snapshot('ava')).conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === was.o.id).offer], [open, undefined, undefined]);
  await assert.rejects(instead('😂'), { status: 409 });
  for (const m of f.s.messages.filter((v) => v.senderId === 'ava' && v.replyToId === f.ask.id && !v.deleted)) await f.as('ava', () => f.store.deleteMessage(m.id));
  assert.deepEqual([f.stands(), f.may('ava')], [open, ['say']]);
  await f.line('stickers');
  assert.deepEqual(f.stands(), done('stickers'));
  // Leo's row is a quotation by the agent: his to change as well, and nobody else's.
  await f.as('leo', () => f.store.sendMessage('chat-trip', { text: 'two tables', replyToId: f.ask.id, line: f.o.id }));
  const both = ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: two tables', 'Ava: stickers']];
  assert.deepEqual(f.stands(), both);
  // What stood there before counts for nothing any more: changed or taken back, it leaves the row and his yes alone.
  await f.as('leo', () => f.store.editMessage(f.table.id, 'the big table'));
  await f.as('leo', () => f.store.deleteMessage(f.table.id));
  assert.deepEqual(f.stands(), both);
});

test('whoever sends a list in which their own row says that they have said nothing yet is asked for their line as anybody is, and can go on without it', async () => {
  const f = await missing({ list: (Q) => `${Q}\nLeo: the table\nAva: stickers\nMia: not said yet`, before: (v) => v.say('ava', 'stickers', asReply(v)) });
  assert.deepEqual([f.stands(), f.may('mia')], [['proposed', ['ava', 'leo'], ['mia'], ['Leo: the table', 'Ava: stickers', 'Mia: not said yet']], ['say', 'cancel']]);
  await f.say('mia', 'the lamps', { replyToId: f.ask.id });
  assert.deepEqual(f.stands(), ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', 'Ava: stickers', 'Mia: the lamps']]);
});

test('what somebody types under a list without a reply is offered to them alone, the last that sounds like their line, and goes into their row with their tap', async () => {
  const f = await missing(), offer = (uid) => f.as(uid, () => f.store.snapshot(uid)).conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === f.o.id).offer, was = f.stands();
  const tap = (messageId) => f.as('ava', () => f.store.respondOutcome('chat-trip', f.o.id, { action: 'say', messageId }));
  assert.equal(offer('ava'), undefined);
  await f.say('ava', 'my mum wants me home for dinner');
  await f.say('ava', 'let me think');
  assert.equal(offer('ava'), undefined);
  const first = await f.say('ava', 'I have stickers'), second = await f.say('ava', "I'll bring the lamps"), leo = await f.say('leo', 'I bring a drill too');
  await f.say('ava', 'pizza'); // one word may be anything, but right under the card
  await f.say('ava', 'haha');
  assert.deepEqual([offer('ava'), offer('leo'), offer('mia'), f.stands()], [second.id, undefined, undefined, was]);
  for (const id of [undefined, first.id, leo.id, 'nothing']) await assert.rejects(tap(id), { status: 409 });
  f.s.messages.find((m) => m.id === second.id).createdAt = new Date(Date.now() - 7 * 36e5).toISOString(); // she typed it hours ago
  const now = new Date().toISOString();
  await tap(second.id);
  assert.deepEqual([f.stands(), offer('ava')], [['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', "Ava: I'll bring the lamps"]], undefined]);
  assert.ok(f.s.conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === f.o.id).agreedAt >= now, 'it is agreed with her tap, or it stands in the list of chats under what came since');
  // Taken back, it leaves the row again.
  await f.as('ava', () => f.store.deleteMessage(second.id));
  assert.deepEqual([f.stands()[2], offer('ava')], [['ava'], first.id]);
  // What says somebody's own part, also as people type it, and what is a thing or two.
  for (const [is, lines] of [[brings, ['灯我带', '冰块我搞定', '空手去哈哈', 'me: candles', 'ill bring the frisbee', 'nothing from me', 'put me down for napkins']], [isThing, ['桌布', '灯和桌布，周五去拿', '两把椅子，挺重的', 'two chairs', "cash box + change, I'll go to the bank Friday"]]]) assert.deepEqual(lines.filter((text) => !is(text)), []);
  for (const text of ['隔壁大哥还帮我拿进去了', '我弟把我的草稿纸拿去折飞机了', '困', 'back', '奶茶，谁要', 'i have so many questions', "i've got 3% battery so if i vanish that's why"]) assert.deepEqual([brings(text), isThing(text)], [false, false], text);
  const right = await missing(), { id } = await right.say('ava', 'stickers');
  assert.equal(right.as('ava', () => right.store.snapshot('ava')).conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.id === right.o.id).offer, id);
});

test('what somebody only chats before a list goes out is no row of theirs: they are asked for their line', async () => {
  for (const text of ['my mum wants me home for dinner', '我妈又催我回家吃饭', 'stickers']) {
    const f = await missing({ before: (v) => v.say('ava', text) });
    assert.deepEqual([f.rows()[1], f.may('ava'), f.o.confirmedBy.includes('ava')], ['Ava: not said yet', ['say'], false], text);
    await f.line('the lamps');
    assert.equal(f.rows()[1], 'Ava: the lamps');
  }
});

test('a line that came between the list and its sending is in it; a row that the list has not is added; without her it goes on as before', async () => {
  // She replies to the question before Mia sends the list: nobody asks her for it again, and Leo's own words stay his yes.
  const f = await missing({ before: (v) => v.say('ava', 'stickers', asReply(v)) });
  assert.deepEqual(f.stands(), ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', 'Ava: stickers']]);
  // An agent that calls her silent although she has written: her line is in the list as it goes out, and Leo's own words stay his yes.
  const wrong = await asked({ chat: 'chat-trip', saidYes: true });
  const q = await wrong.say('mia', 'Who brings what on Saturday?');
  await wrong.as('mia', () => wrong.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: q.id }));
  const [leo] = [await wrong.say('leo', 'the table', { replyToId: q.id }), await wrong.say('ava', 'stickers', { replyToId: q.id })];
  await wrong.as('mia', () => wrong.store.show(wrong.s.messages.findLast((m) => m.assist).id, [leo.id]));
  await wrong.yes('mia', (await wrong.propose({ text: `${q.text}\nLeo: the table\nAva: not said yet`, sourceId: q.id, said: { leo: leo.id } })).outcome);
  assert.deepEqual([wrong.card('leo').text.split('\n')[2], wrong.card('leo').confirmedBy.toSorted(), wrong.card('leo').may[0], wrong.card('ava').unsaid], ['Ava: stickers', ['ava', 'leo', 'mia'], 'decline', ['sora']]); // Sora was asked too, and nothing speaks of her
  const g = await missing({ list: (Q) => `${Q}\nLeo: the table` });
  assert.deepEqual([g.o.unsaid, g.rows()], [['ava'], ['Leo: the table']]);
  await g.line('stickers');
  assert.deepEqual(g.stands(), ['agreed', ['ava', 'leo', 'mia'], [], ['Leo: the table', 'Ava: stickers']]);
  // In Chinese, by the words agents use for it. What an agent put down for her is no line of hers: that she says yes to.
  for (const [words, unsaid] of [['还没说', ['ava']], ['还没回', ['ava']], ['带贴纸', undefined]]) assert.deepEqual((await missing({ question: '周六谁带什么？', list: (Q) => `${Q}\nLeo：the table\nAva：${words}` })).o.unsaid, unsaid, words);
  const zh = await missing({ question: '周六谁带什么？', list: (Q) => `${Q}\nLeo：the table\nAva：还没说` });
  await zh.line('贴纸和胶带');
  assert.deepEqual(zh.rows(), ['Leo：the table', 'Ava：贴纸和胶带']);
  // An agent that has her in the list and does not name her as asked: she is, for her line.
  const left = await missing({ people: ['leo'] });
  assert.deepEqual([left.o.required.toSorted(), left.o.unsaid, left.o.status], [['ava', 'leo', 'mia'], ['ava'], 'proposed']);
  // Mia goes ahead without her, or takes her question back, or Ava leaves the group: the list stands as it is.
  const back = await missing();
  await back.as('mia', () => back.store.deleteMessage(back.ask.id));
  assert.deepEqual([back.stands(), back.may('ava')], [['agreed', ['leo', 'mia'], [], ['Leo: the table', 'Ava: not said yet']], []]);
  const h = await missing();
  assert.ok(h.may('mia').includes('without'));
  await h.as('mia', () => h.store.respondOutcome('chat-trip', h.o.id, { action: 'without', people: ['ava'] }));
  assert.deepEqual([h.stands(), h.may('ava')], [['agreed', ['leo', 'mia'], [], ['Leo: the table', 'Ava: not said yet']], []]);
  const gone = await missing();
  await gone.as('ava', () => gone.store.leaveConversation('chat-trip'));
  assert.deepEqual(gone.stands().slice(0, 3), ['agreed', ['leo', 'mia'], []]);
  // Leo wants something changed: the next list asks her as well.
  const next = await missing();
  await next.as('leo', () => next.store.respondOutcome('chat-trip', next.o.id, { action: 'decline', text: 'the table and a lamp' }));
  const { outcome } = await next.propose({ text: 'Who brings what on Saturday?\nLeo: the table and a lamp\nAva: not said yet', sourceId: next.ask.id });
  assert.deepEqual([outcome.required.toSorted(), outcome.unsaid], [['ava', 'leo', 'mia'], ['ava']]);
});

test('two of one first name stand in a list by their whole names; the first alone is nobody\'s row, and no yes of either', async () => {
  // Leo Martin has a row, Leo Kim has said nothing or was left out: he is asked for his line, and it goes beside the other's.
  for (const row of ['\nLeo Kim: not said yet', '']) {
    const f = await missing({ named: 'Leo Kim', list: (Q) => `${Q}\nLeo Martin: the table${row}` }), done = (words) => ['agreed', ['ava', 'leo', 'mia'], [], ['Leo Martin: the table', `Leo Kim: ${words}`]];
    assert.deepEqual([f.o.confirmedBy.toSorted(), f.o.unsaid, f.may('ava')], [['leo', 'mia'], ['ava'], ['say']], row);
    await f.line('Leo Kim: stickers');
    await f.line('and tape');
    assert.deepEqual(f.stands(), done('stickers and tape'), row);
    // Whom he means by Leo he alone knows: the words stay as they are.
    await f.line('Leo: a chair');
    assert.deepEqual(f.stands(), done('stickers and tape Leo: a chair'), row);
  }
  // With the first name alone in it, everybody taps: whose words they are, or whose are missing, it does not say.
  for (const rows of ['Leo: the table\nLeo: not said yet', 'Leo: the table', 'Leo: not said yet\nLeo Kim: stickers']) {
    const f = await missing({ named: 'Leo Kim', list: (Q) => `${Q}\n${rows}`, before: (v) => rows.includes('Kim') && v.say('ava', 'stickers') });
    assert.deepEqual([f.o.confirmedBy, f.o.unsaid ?? [], f.may('ava').includes('confirm'), f.may('leo').includes('confirm')], [['mia'], [], true, true], rows);
  }
  // Who is called Leo and no more has no other name: his line stands in one row, however often he writes, and waits for his tap.
  const f = await missing({ named: 'Leo', list: (Q) => `${Q}\nLeo Martin: the table` });
  assert.deepEqual(f.may('ava'), ['say']);
  for (const text of ['stickers', 'and tape']) await f.line(text);
  assert.deepEqual([f.stands(), f.may('ava').includes('confirm')], [['proposed', ['leo', 'mia'], [], ['Leo Martin: the table', 'Leo: stickers and tape']], true]);
});

test('"sure, Leo" is a yes to the one Leo there is; with a second one there it waits for the tap', async () => {
  for (const [named, said, want] of [['Ava Chen', 'sure, Leo', 'agreed'], ['Leo Kim', 'sure, Leo', 'proposed'], ['Leo Kim', 'sure, Leo Martin', 'agreed'], ['Leo Kim', 'sure, Leo Kim', 'proposed'], ['Leo Kim', 'sure', 'agreed'], ['leo', 'sure, Leo', 'proposed']]) {
    const f = await asked({ chat: 'chat-trip' }), { id: sourceId } = await f.say('leo', 'When do we pack?');
    await f.as('ava', () => f.store.updateProfile({ name: named }));
    await f.say('sora', 'soon I hope'); // nothing of before waits for her any more
    await f.as('leo', () => f.store.proposeOutcome('chat-trip', { text: 'Pack on Friday', due: new Date(Date.now() + 3e8).toISOString(), sourceId, people: ['sora'] }));
    await f.say('sora', said);
    assert.equal(f.c.outcomes.at(-1).status, want, `${named}: ${said}`);
  }
});

test('what each typed for a list is their yes to it, if they typed it themselves after they were asked', async () => {
  const f = await asked({ chat: 'chat-trip', typedYes: false, saidYes: true });
  const early = await f.say('leo', 'I have a table'), ask = await f.say('mia', 'Who brings what on Saturday?', { mentions: [] });
  await f.as('mia', () => f.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: ask.id }));
  const [table, stickers] = [await f.say('leo', 'the table', { replyToId: ask.id }), await f.say('ava', 'stickers', { replyToId: ask.id })], list = (said) => f.propose({ text: 'Who brings what on Saturday?\nLeo: The table\nAva: stickers', sourceId: ask.id, people: ['ava', 'leo'], said });
  await f.as('mia', () => f.store.show(f.s.messages.findLast((m) => m.assist).id, [table.id, stickers.id]));
  for (const wrong of [{ leo: early.id }, { leo: stickers.id }, { mia: ask.id }, { nobody: table.id }]) await assert.rejects(list(wrong), { status: 400 });
  const { outcome } = await list({ leo: table.id, ava: stickers.id });
  await f.yes('mia', outcome);
  assert.deepEqual([f.card('leo').status, f.card('leo').typed], ['agreed', { leo: 'the table', ava: 'stickers' }]);
  // The two have a switch each. Without this one no agent is told of it, and one that names somebody all the same is told so.
  const tool = async (store, method, params = {}) => (await handleMcp(store, store.state.agents.find((a) => a.uid === 'mia/dots'), { jsonrpc: '2.0', id: 1, method, params }, 'http://localhost')).result;
  for (const [typedYes, saidYes] of [[true, true], [true, false], [false, true], [false, undefined]]) {
    const { store } = await asked({ typedYes, saidYes }), { said } = (await tool(store, 'tools/list')).tools.find((v) => v.name === 'propose_outcome').inputSchema.properties;
    assert.equal(Boolean(said), Boolean(saidYes), `${typedYes} ${saidYes}`);
    if (!said) assert.match((await tool(store, 'tools/call', { name: 'propose_outcome', arguments: { said: {} } })).content[0].text, /has no argument said/);
  }
});

test('what a friend sends under an agent\'s question answers it in its own kind: no greeting, no putting it off, no question back', () => {
  // `other`: what nobody can place, neither an answer nor plainly none.
  for (const { question, answers = [], none = [], other = [], missed = [], wrong = [] } of under.lines) for (const [lines, is] of [[answers, true], [none, false], [other, null], [missed, null], [wrong, true]]) assert.deepEqual(lines.filter((text) => answersUnder(question, text) !== is), [], `${question} ${is}`);
});
