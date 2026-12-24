import { must } from './walk.mjs';

// The demo's friends answer from a script. Whoever does not tap but writes is read all the same: a no is a no, and another time is another time.
export default {
  n: 54, title: 'Under a card that waits for me I write what I would say: another time is taken up, a no gets no cheer, and nothing is agreed by it', home: ['zh', 'phone'], clock: 15, days: [4],
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const SOON = 20_000, waits = async () => { const it = me.page.getByRole('button', { name: word('works'), exact: true }).last(); await it.waitFor({ state: 'visible', timeout: SOON }).catch(() => { throw new Error('No card waits for me after twenty seconds'); }); };
    const cheers = zh ? /^(好呀|好嘞|行呀|行)$/ : /^(ok!|great|sure!|sure|fine with me)$/, later = zh ? '周五 19:00 在阿乐家试摆一次' : "Friday 19:00, trying the stall out at Leo's";
    await step('a card for Wednesday waits for me', async () => { await me.page.goto(server.base); await me.page.getByRole('button', { name: word('go') }).first().click(); await me.sees(word('stall')); await me.tap('agent'); await me.tap('start'); await waits(); await me.sees(zh ? /^周三 18:00/ : /^Wednesday 18:00/); });
    await step('I write another time, and the next card has it', async () => { await me.say(zh ? '周三不行，周五晚上七点吧' : 'Wednesday is no good, Friday evening at seven'); await me.sees(later, SOON); await waits(); await me.seesNot(cheers); });
    await step('I write that I cannot come: nobody cheers, and the card still waits', async () => { await me.say(zh ? '不行，我去不了' : "no, I can't make it"); await me.sees(zh ? '啊 那下次' : 'oh, next time then', SOON); await waits(); await me.seesNot(cheers); });
    await step('what I say after that is no yes to it either', async () => { await me.say(zh ? '好的' : 'ok'); await me.page.waitForTimeout(9000); await waits(); await me.seesNot(zh ? '那你点下“可以”呀😂' : 'then tap “Works for me” 😂'); });
    await step('it is agreed once I tap', async () => { await me.tap('works'); await me.sees(word('agreed'), SOON); must(await me.page.evaluate(() => fetch('/api/bootstrap').then((r) => r.json()).then((all) => all.conversations.find((c) => c.id === 'chat-stall').outcomes.filter((o) => o.status === 'agreed').length)) === 1, 'Not one plan is agreed, but none or several'); });
  },
};
