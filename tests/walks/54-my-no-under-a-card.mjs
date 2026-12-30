import { must } from './walk.mjs';

// The demo's friends answer from a script. Whoever does not tap but writes is read all the same: a no is a no, and another time is another time.
export default {
  n: 54, title: 'Start with nothing written, and my agent asks which day; under the card I write what I would say: a no gets no cheer and agrees to nothing, for another time a friend says where to tap', home: ['zh', 'phone'], clock: 15, days: [4],
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const SOON = 20_000, waits = async () => { const it = me.page.getByRole('button', { name: word('works'), exact: true }).last(); await it.waitFor({ state: 'visible', timeout: SOON }).catch(() => { throw new Error('No card waits for me after twenty seconds'); }); };
    const cheers = zh ? /^(好呀|好嘞|行呀|行)$/ : /^(ok!|great|sure!|sure|fine with me)$/;
    await step('I press Start and have written nothing: my agent asks me which day', async () => { await me.page.goto(server.base); await me.open('stall'); await me.tap('agent'); must(!(await me.field(word('forAgent', { name: 'dots' })).inputValue()), 'Something stands in the box that I have not written'); await me.tap('start'); await me.sees(zh ? '你哪天有空？' : 'Which day are you free?', SOON); });
    await step('I tell it Tuesday, and the card that waits for me is for Wednesday and says so', async () => { await me.tap('answerIt', { name: 'dots' }); await me.field(word('forAgent', { name: 'dots' })).fill(zh ? '周二晚上' : 'Tuesday evening'); await me.tap('tellIt'); await waits(); await me.sees(zh ? /^周三 18:00/ : /^Wednesday 18:00/); await me.sees(zh ? '不是你说的周二' : 'Not the Tuesday you said'); });
    await step('I write that I cannot come: nobody cheers, and the card still waits', async () => { await me.say(zh ? '不行，我去不了' : "no, I can't make it"); await me.sees(zh ? '那你哪天行' : 'so which day works for you?', SOON); await waits(); await me.seesNot(cheers); });
    await step('what I say after that is no yes to it either', async () => { await me.say(zh ? '好的' : 'ok'); await me.page.waitForTimeout(9000); await waits(); await me.seesNot(zh ? '试摆的时间 你点下“可以”呀😂' : 'for the practice run, tap “Works for me” 😂'); });
    await step('I write another time: the card stays as it is, and a friend says where to tap for it; with my tap it is settled', async () => { const mine = zh ? '周三不行，周四晚上七点吧' : 'Wednesday is no good, Thursday evening at seven'; await me.say(mine); await me.sees(zh ? '试摆想换时间 就点下“换个时间”呀😂' : 'for another practice time, tap “Another time” 😂', SOON); await waits(); await me.page.waitForTimeout(6000); await waits(); await me.seesNot(word('agreed')); await me.seesNot(cheers); await me.tap('works'); await me.sees(word('agreed'), SOON); must(await me.page.evaluate(() => fetch('/api/bootstrap').then((r) => r.json()).then((all) => all.conversations.find((c) => c.id === 'chat-stall').outcomes.filter((o) => o.status === 'agreed').length)) === 1, 'Not one plan is agreed, but none or several'); });
    await step('I write that I cannot come after all: it stays agreed, no sentence stands on its card, and a friend says where to tap; behind that stands a button that leaves me out', async () => {
      await me.say(zh ? '啊不对 那天我去不了了' : "oh no, I can't make it that day"); await me.sees(zh ? '试摆想改 就点开卡片“换个时间”呀😂' : /open the card.*Another time/i, SOON); const card = zh ? /^周三 18:00 在阿乐家试摆一次/ : /^Wednesday 18:00, trying the stall out/, stands = (await me.page.getByRole('article').filter({ hasText: word('agreed') }).last().innerText()).trim(); must(new RegExp(`${word('agreed')}[^\n。.]*$`).test(stands), `Its card says: ${stands}`);
      await me.press(card); const sheet = me.page.getByRole('dialog'); await sheet.waitFor(); await me.tap('another'); await me.sees(word('withoutMe'));
    });
  },
};
