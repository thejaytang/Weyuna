import { must } from './walk.mjs';

// Who brings what is no agreement. Whoever stands in the list in their own words is asked nothing; whoever stands there in other words reads whether that row is right, and says so with a tap or a word. Nobody
// is said to have agreed to anything. Where a row is for all it is something to agree to, as before.
export default {
  n: 68, title: 'A list is looked over and not nodded at: only whoever stands there in words not their own is asked whether the row is right, and at the end all have replied; a row for all is agreed to as before', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ typed: true, agents: { mia: ['dots'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, also, step, zh, word }) {
    const dots = agent('mia/dots'), friends = Object.fromEntries(['leo', 'sora', 'ava'].map((uid) => [uid, friend(uid)])), row = (uid, what) => (zh ? `${word(uid)}：${what}` : `${word(uid)}: ${what}`), nods = [word('works'), zh ? /点头/ : /say yes|said yes|waiting for you/, word('agreed')];
    const last = async (uid) => (await friends[uid].results()).at(-1), never = async (who) => { for (const v of nods) if (await who.inView(v)) throw new Error(`"${v}" stands there, and nobody is asked to agree`); };
    // I ask and set my agent on it, all three reply to my question, and it brings the list: `rows` says who stands in it, in which words. I send it.
    const list = async (question, says, rows, more = []) => {
      await me.say(question); await me.sees(question); await me.tap('agent'); await me.tap('tonight'); const { id } = (await friends.leo.messages('stall')).findLast((m) => m.text === question); const said = {}; for (const [uid, text] of Object.entries(says)) said[uid] = (await friends[uid].say('stall', text, { replyToId: id })).id;
      await me.page.waitForTimeout(500); await me.tap('showThem'); const its = (w) => [w.goal, w.message].find((m) => m?.assist?.targetId === id); await dots.gets('my question, once all have answered', its); const title = question;
      await dots.call('propose_outcome', { chatId: 'stall', text: [title, ...Object.entries(rows).map(([uid, what]) => row(uid, what)), ...more].join('\n'), sourceId: id, said }); await me.sees(title); await me.page.waitForTimeout(1500); /* I read it; and three seconds after I last typed the box turns to the card by itself: a press in that moment counts for nothing */ await me.tap('toAll'); await me.page.waitForTimeout(400); return title;
    };
    const own = { leo: zh ? '桌子和灯我带' : 'I bring the table and the lamps', sora: zh ? '蜡烛 三十来个吧' : 'candles, thirty or so', ava: zh ? '我带袋子' : 'I bring bags' }, other = zh ? '蜡烛 30 个' : '30 candles'; let sora, leo;
    await step('three friends reply, my agent makes a list and I send it: Sora alone stands there in other words, and is asked whether that row is right', async () => {
      await me.open('stall'); await list(zh ? '周六谁带什么？' : 'Who brings what on Saturday?', own, { ...own, sora: other }); sora = await also('sora'); await sora.sees(word('lookItOver')); await sora.open('stall'); await sora.sees(row('sora', other)); await sora.sees(word('looksRight')); await sora.sees(word('right')); await never(sora);
    });
    await step('Leo and I read that Sora has yet to look, and are asked nothing', async () => { leo = await also('leo'); await leo.open('stall'); for (const one of [me, leo]) { await one.sees(word('yetToLook', { names: word('sora') })); must(!await one.page.getByRole('button', { name: word('right'), exact: true }).filter({ visible: true }).count(), 'Somebody else is asked whether it is right'); await never(one); } });
    await step('Sora taps Right: all have replied, and nobody has agreed to anything, neither here nor in the list of chats', async () => { await sora.tap('right'); for (const one of [me, leo, sora]) { await one.sees(word('allReplied')); await never(one); } await me.home(); await never(me); await me.open('stall'); });
    await step('the next list, and Sora only types that it is right: that does as a tap', async () => { const more = { ...own, sora: zh ? '我带胶带和剪刀' : 'I bring tape and scissors' }; await list(zh ? '周日谁带什么？' : 'Who brings what on Sunday?', more, { ...more, sora: zh ? '胶带、剪刀' : 'tape, scissors' }); await sora.sees(word('looksRight')); await sora.page.waitForTimeout(5200); /* what comes sooner was on its way before the card */ await sora.say(zh ? '对的' : 'right'); await me.page.waitForTimeout(500); must(!['proposed'].includes((await last('leo')).status), `It still waits: ${(await last('leo')).status}`); await me.sees(word('allReplied')); await never(sora); });
    await step('the third has a row for all: that asks everybody for a yes, as something one agrees to', async () => { await list(zh ? '下周谁带什么？' : 'Who brings what next week?', own, own, [zh ? '大家：自带杯子' : 'Everybody: your own cup']); await leo.sees(word('works')); await sora.sees(word('works')); for (const uid of ['leo', 'sora', 'ava']) await friends[uid].answer(); await me.sees(word('agreed')); });
  },
};
