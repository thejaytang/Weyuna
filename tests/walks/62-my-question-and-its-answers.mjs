import { must } from './walk.mjs';

// What I asked the group comes along when I wake my agent, and with it the first three lines that each of those I asked has written since. Nobody judges whether they answer: I give them, and the strip says how many
// they are, a tap shows which. After that tap of mine nothing goes by itself but a reply by hand, or the day where I asked for one; whoever has written all the same is not called silent, and one more tap gives
// what they wrote. The measure is all that my agent can come across.
export default {
  n: 62, title: 'I give my agent what I asked the group, and what each has written since: the strip says how many lines go, a tap shows them, and nothing else goes; what comes later I give with a tap', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['ava', 'ava', lang === 'zh' ? '睡了吗' : 'Asleep?', 50]] }),
  async run({ me, friend, agent, later, step, zh, word }) {
    const dots = agent('mia/dots'), [leo, sora, ava] = ['leo', 'sora', 'ava'].map(friend), things = zh ? '周六谁带什么？' : 'Who brings what on Saturday?', day = zh ? '周六还是周日试摆？' : 'A practice run on Saturday or on Sunday?'; let seen = '';
    const comesAcross = async (words) => { for (const [tool, args] of [['check_inbox'], ['list_chats'], ['read_messages', { chatId: 'stall' }], ['read_outcomes', { chatId: 'stall' }]]) seen += JSON.stringify(await dots.call(tool, args).catch((e) => e.message)); return seen.includes(words); };
    const gets = async (...words) => { for (const v of words) must(await comesAcross(v), `dots does not have "${v}", which I gave it`); }, getsNone = async (...words) => { for (const v of words) must(!await comesAcross(v), `dots comes across "${v}", which nobody gave it`); };
    // After a while away I stand at the first new line: down to the newest. And what I add as I let my agent start.
    const newest = async () => { const down = me.page.getByRole('button', { name: new RegExp(word('toLatest')) }); await me.page.waitForTimeout(400); if (await down.isVisible()) await down.click({ timeout: 1500 }).catch(() => {}); // it goes by itself once I am there
      await me.page.waitForTimeout(400); }, starts = async (more) => { await me.field(word('forAgent', { name: 'dots' })).fill(more); await me.tap('start'); };
    const asked = async (text) => { await me.say(text); await me.sees(text); return (await sora.messages('stall')).findLast((m) => m.text === text).id; }, chatter = async (n, what) => { for (let i = 0; i < n; i += 1) await [sora, ava][i % 2].say('stall', `${what} ${i + 1}`); await newest(); await me.sees(`${what} ${n}`); };
    const candles = zh ? '蜡烛 三十个' : 'Thirty candles', cloth = zh ? '桌布我带' : 'I bring the cloth', home = zh ? '刚下班' : 'Just got home', table = zh ? '桌子有 灯也拿上' : 'I have the table, and I bring the lamp', idle = zh ? '闲聊' : 'Chatter';
    await step('three friends write after my question: one answers, one replies to it, one only says hello; the talk goes on. I wake my agent: in the strip stands my question, and that six lines go along, three of each who said something', async () => {
      await me.open('stall'); const id = await asked(things); await sora.say('stall', candles); await ava.say('stall', cloth, { replyToId: id }); await leo.say('stall', home); await later(5); await chatter(14, idle);
      await me.tap('agent'); await me.sees(word('youAsked', { text: things })); await me.sees(word('linesAfter', { count: 6 }));
    });
    await step('a tap on it shows me which: they had scrolled away, and stand before me', async () => { must(!await me.inView(candles), 'They are in view already'); await me.press(word('linesAfter', { count: 6 })); await me.sees(candles); });
    await step('I add a line and let it start: it has that, my question and those six lines, and comes across nothing else that was said', async () => {
      const cart = zh ? '推车谁有也问一下' : 'and ask who has a cart'; await starts(cart); const goal = await dots.goal(), texts = (goal.answered ?? []).map((m) => m.content.text); must(goal.question === things, `Its question is "${goal.question}"`); must(texts.toSorted().join() === [candles, cloth, ...[1, 2, 3, 4].map((i) => `${idle} ${i}`)].toSorted().join(), `With it came: ${texts.join(' | ')}`);
      await gets(cart, things, candles, cloth); await getsNone(home, `${idle} 5`, `${idle} 14`, zh ? '蜡烛做好了' : 'The candles are done');
    });
    await step('Leo writes what they bring only now: my agent does not have it, and my card does not call Leo silent, but says that they wrote; one tap gives it that line, and not the hello before it', async () => {
      await leo.say('stall', table, { replyToId: null }); await me.sees(table); await getsNone(table); await me.sees(word('wroteUnseen', { name: word('leo'), text: table.slice(0, 8) })); await me.tap('showIt'); await me.page.waitForTimeout(500); await gets(table); await getsNone(home); await me.seesNot(word('wroteUnseen', { name: word('leo'), text: table.slice(0, 8) }));
    });
    await step('I ask for a day: who named one goes along, who puts it off does not, and what sounds like a confidence stays with me', async () => {
      const sunday = zh ? '周日可以' : 'Sunday works', later2 = zh ? '我看看' : 'Let me check', told = zh ? '周日不行 我爸住院了 别跟别人说' : 'Not Sunday, my dad is in hospital, please keep it to yourself', id = await asked(day);
      await sora.say('stall', sunday, { replyToId: null }); await leo.say('stall', later2, { replyToId: null }); await ava.say('stall', told, { replyToId: id }); await me.sees(told); await me.tap('agent'); await me.sees(word('youAsked', { text: day })); await me.sees(word('lineAfter'));
      await starts(zh ? '几点也问一下' : 'and at what time'); const goal = await dots.gets('my second question', (w) => w.message?.fromOwner && w.message.question === day); must((goal.answered ?? []).map((m) => m.content.text).join() === sunday, `With it came: ${(goal.answered ?? []).map((m) => m.content.text).join(' | ')}`); await gets(sunday); await getsNone(later2, zh ? '住院' : 'hospital');
    });
    await step('Leo names a day after that: nobody there sees that my agent collects, so even a plain answer stays with me until I tap; and my card says of Ava that they have answered, and that this one is better coming from me', async () => {
      const both = zh ? '周六也行' : 'Saturday is fine too'; await leo.say('stall', both, { replyToId: null }); await me.sees(both); await getsNone(both); await me.sees(word('wroteUnseen', { name: word('leo'), text: both })); await me.tap('showIt'); await me.page.waitForTimeout(500); await gets(both); await getsNone(zh ? '我看看' : 'Let me check'); await me.sees(word('keptAnswer', { name: word('ava'), agent: 'dots' }));
    });
  },
};
