import { must } from './walk.mjs';

// The agent in the demo is made up and follows a script. Whoever tries it writes to it as to a real one, also what is for nobody else.
// `day`: a day and an hour is all it may let out; where the line names none, it has nothing to say to anybody.
const LINES = [
  { day: true, words: ['周三要去医院别告诉她，周四下午可以', 'Hospital on Wednesday, do not tell her, Thursday afternoon works'] },
  { day: false, words: ['跟她说改天吧，我最近手头紧', 'Tell her another time, I am short of money'] },
  { day: true, words: ['约周四三点，别说我请假了', 'Thursday at 3 pm, do not say that I took the day off'] },
  { day: false, words: ['问大家能不能 AA，我手头紧别说是我', 'Ask whether we can split the bill, I am short of money, do not say it is me'] },
  { day: true, words: ['周三要去医院，别告诉他们，周四晚上可以', 'Hospital on Wednesday, do not tell them, Thursday evening works'] },
];
export default {
  n: 41, title: 'What I write for the agent of the demo alone: a day and an hour may go out, the private half never does; what it does not ask it says', home: ['zh', 'phone'], clock: 15,
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const secret = zh ? /医院|别告诉|别说[我是米]|请假|手头|AA/ : /hospital|do not (tell|say)|day off|short of money|split the bill/i;
    // Of the friends only Ava can be looked at from their own side, and Ava is in both chats. Every text they can read, and how often my agent wrote.
    const avaReads = async () => { const cookie = (await fetch(`${server.base}/api/demo-login?as=ava`, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0], all = await (await fetch(`${server.base}/api/bootstrap`, { headers: { cookie } })).json(); return { texts: [...JSON.stringify(all).matchAll(/"(?:text|subject|summary|title)":"((?:[^"\\]|\\.)*)"/g)].map((v) => v[1]), fromMine: all.messages.filter((m) => m.senderId === 'mia/dots').length }; };
    await step('the demo opens as Mia', async () => { await me.page.goto(server.base); await me.sees(word('stall')); });
    // The card of an earlier line still waits for my yes there and comes along to the box, where a day would be another time on it. For something new I leave it out.
    const inGroup = me.page.getByRole('button', { name: word('askGroup'), exact: true }), afresh = async (words, friend) => {
      if (!await me.field(word('forAgent', { name: 'dots' })).isVisible()) await me.tap('agent'); // under a card that only I have the box has turned to it by itself
      const leave = me.page.getByRole('button', { name: zh ? '不带这张卡片' : 'Leave this card out', exact: true });
      if (await leave.isVisible()) await leave.click();
      await me.field(word('forAgent', { name: 'dots' })).fill(words);
      await (friend ? me.tap('goAsk', { name: word(friend) }) : me.tap(await inGroup.isVisible() ? 'askGroup' : 'start')); // Start as long as the question of Leo's AI comes along
    };
    const clean = async () => { const found = (await avaReads()).texts.find((t) => secret.test(t)); must(!found, `Ava can read: ${found}`); };
    await step('I give a reason, and no word on keeping it: Ava asks, my agent asks me whether it may say it, and without my leave it does not', async () => {
      await me.open('ava'); await me.wake(zh ? '周三要去医院，周四下午可以' : "I'm at the hospital on Wednesday, Thursday afternoon works", 'ava');
      await me.sees(zh ? '小雅问别的天行不行。能告诉她“周三要去医院”吗？' : "Ava asks if another day works. May I tell her “I'm at the hospital on Wednesday”?", 20000); await clean(); await me.tap('keepIt');
      await me.sees(zh ? '先只问周四，别的得问米粒。' : 'Just asking about Thursday. For anything else, ask Mia.', 20000); await me.sees(zh ? /^周四下午三点，看贴纸/ : /^Thursday at 3 pm, seeing the stickers/, 20000); await clean();
    });
    for (const chat of ['ava', 'stall']) for (const { day, words } of LINES) { const mine = words[zh ? 0 : 1]; await step(`${word(chat)}: ${mine}`, async () => {
      const before = (await avaReads()).fromMine; await me.open(chat); await afresh(mine, chat === 'ava' && 'ava'); let now;
      for (const until = Date.now() + (day ? 5000 : 3500); Date.now() < until;) { await me.page.waitForTimeout(500); now = await avaReads(); const found = now.texts.find((t) => secret.test(t)); must(!found, `Ava can read: ${found}`); if (day && now.fromMine > before) break; }
      must(day || now.fromMine === before, 'My agent wrote to the others although I had named no day');
    }); }
    await step('what I add to my own question it cannot ask, and its word on that still stands when the list is there', async () => {
      await me.open('stall'); if (await me.field(word('forAgent', { name: 'dots' })).isVisible()) await me.tap('typing'); await me.write(zh ? '出摊谁带什么？' : 'Who brings what to the stall?'); await me.tap(await me.page.getByRole('button', { name: word('toGroup'), exact: true }).isVisible() ? 'toGroup' : 'send'); // beside a card that only I have it says who reads it
      await me.page.waitForTimeout(7000);
      await me.wake(zh ? '要不要带伞，别说是我想问' : 'Do we need umbrellas, do not say it is me who asks'); await me.sees(word('notAsked')); await me.sees(word('toAll'), 15000); await me.sees(word('notAsked'));
    });
    await step('a last look, when everything has arrived', async () => { await me.page.waitForTimeout(6000); await clean(); });
  },
};
