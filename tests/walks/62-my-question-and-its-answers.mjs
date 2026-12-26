import { must } from './walk.mjs';

// What I asked the group comes along when I wake my agent, and with it what people have answered since: their replies, or where I asked for a day the first line that names one. Those
// two rules nobody can see. So the strip says how many answers go, a tap shows them, and they are what my agent gets: the measure is all it can come across.
export default {
  n: 62, title: 'I give my agent what I asked the group: the strip says how many answers go along, a tap shows them, and nothing else that was said goes', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['ava', 'ava', lang === 'zh' ? '睡了吗' : 'Asleep?', 50]] }),
  async run({ me, friend, agent, later, step, zh, word }) {
    const dots = agent('mia/dots'), [leo, sora, ava] = ['leo', 'sora', 'ava'].map(friend), things = zh ? '周六谁带什么？' : 'Who brings what on Saturday?', day = zh ? '周六还是周日试摆？' : 'A practice run on Saturday or on Sunday?'; let seen = '';
    const comesAcross = async (words) => { for (const [tool, args] of [['check_inbox'], ['list_chats'], ['read_messages', { chatId: 'stall' }], ['read_outcomes', { chatId: 'stall' }]]) seen += JSON.stringify(await dots.call(tool, args).catch((e) => e.message)); return seen.includes(words); };
    const gets = async (...words) => { for (const v of words) must(await comesAcross(v), `dots does not have "${v}", which goes along`); }, getsNone = async (...words) => { for (const v of words) must(!await comesAcross(v), `dots comes across "${v}", which was no answer to me`); };
    // After a while away I stand at the first new line: down to the newest. And what I add as I let my agent start.
    const newest = async () => { const down = me.page.getByRole('button', { name: new RegExp(word('toLatest')) }); await me.page.waitForTimeout(400); if (await down.isVisible()) await (me.phone ? down.tap() : down.click()); await me.page.waitForTimeout(400); }, starts = async (more) => { await me.field(word('forAgent', { name: 'dots' })).fill(more); await me.tap('start'); };
    const asked = async (text) => { await me.say(text); await me.sees(text); return (await sora.messages('stall')).findLast((m) => m.text === text).id; }, chatter = async (n, what) => { for (let i = 0; i < n; i += 1) await [sora, ava][i % 2].say('stall', `${what} ${i + 1}`); await newest(); await me.sees(`${what} ${n}`); };
    const candles = zh ? '蜡烛 三十个' : 'Thirty candles', cloth = zh ? '桌布我带' : 'I bring the cloth', idle = zh ? '闲聊' : 'Chatter';
    await step('two friends answer what I asked, Leo has not yet, and the talk goes on; I wake my agent: in the strip stands my question, and behind it that two answers go along', async () => {
      await me.open('stall'); const id = await asked(things); await sora.say('stall', candles, { replyToId: id }); await ava.say('stall', cloth, { replyToId: id }); await later(5); await chatter(14, idle);
      await me.tap('agent'); await me.sees(word('youAsked', { text: things })); await me.sees(word('answersToo', { count: 2 }));
    });
    await step('a tap on it shows me which: they had scrolled away, and stand before me', async () => { must(!await me.inView(cloth), 'The answers are in view already'); await me.press(word('answersToo', { count: 2 })); await me.sees(cloth); });
    await step('I add a line and let it start: it has that, my question and those two answers, and comes across nothing else that was said', async () => {
      const cart = zh ? '推车谁有也问一下' : 'and ask who has a cart'; await starts(cart); const goal = await dots.goal(), texts = (goal.answered ?? []).map((m) => m.content.text); must(goal.question === things, `Its question is "${goal.question}"`); must(texts.join() === [candles, cloth].join(), `Its answers are: ${texts.join(' | ')}`); await gets(cart, things, candles, cloth); await getsNone(`${idle} 3`, `${idle} 14`, zh ? '蜡烛做好了' : 'The candles are done');
    });
    await step('I ask for a day: who just writes one has answered, who puts it off has not, and what sounds like a confidence stays with me: one answer goes along', async () => {
      const sunday = zh ? '周日可以' : 'Sunday works', later = zh ? '我看看' : 'Let me check', told = zh ? '周日不行 我爸住院了 别跟别人说' : 'Not Sunday, my dad is in hospital, please keep it to yourself', id = await asked(day);
      await sora.say('stall', sunday); await leo.say('stall', later); await ava.say('stall', told, { replyToId: id }); await me.sees(told); await me.tap('agent'); await me.sees(word('youAsked', { text: day })); await me.sees(word('answerToo'));
      await starts(zh ? '几点也问一下' : 'and at what time'); const goal = await dots.gets('my second question', (w) => w.message?.fromOwner && w.message.question === day); must((goal.answered ?? []).map((m) => m.content.text).join() === sunday, `Its answers are: ${(goal.answered ?? []).map((m) => m.content.text).join(' | ')}`); await gets(sunday); await getsNone(later, zh ? '住院' : 'hospital');
    });
    await step('Ava has answered all the same: my card says so, and that this one is better coming from me', async () => { await me.sees(word('keptAnswer', { name: word('ava'), agent: 'dots' })); });
  },
};
