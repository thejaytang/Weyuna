import { must } from './walk.mjs';

// The friends in the demo are made up and follow a script, so what comes back is known; the walk is about whoever tries it for the first time.
export default {
  n: 30, title: 'The demo as Mia: the scenes its guide names, each with a result within twenty seconds', home: ['zh', 'phone'], clock: 15,
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const SOON = 20_000, ready = async (key, what) => { const it = me.page.getByRole('button', { name: word(key), exact: true }).last(); await it.waitFor({ state: 'visible', timeout: SOON }).catch(() => { throw new Error(`${what} is not there after twenty seconds`); }); };
    const row = zh ? /^阿乐：桌子/ : /^Leo: (the )?table/i, yes = zh ? '行呀' : 'sure!';
    await step('it opens as Mia, and a guide says what to try', async () => { await me.page.goto(server.base); await me.sees(word('guide')); });
    await step('three friends find a time: it lies before me, and with my yes and theirs it is agreed', async () => { await me.page.getByRole('button', { name: word('go') }).first().click(); await me.sees(word('stall')); await me.tap('agent'); await me.tap('start'); await ready('works', 'A time'); await me.tap('works'); await me.sees(word('agreed'), SOON); });
    await step('I ask everybody who brings what: the list comes to me, a row for each, and then to all of us', async () => { await me.say(zh ? '周六谁带什么？' : 'Who brings what on Saturday?'); await me.tap('agent'); await me.tap('tonight'); await ready('toAll', 'The list'); await me.sees(row); await me.tap('toAll'); await me.sees(word('ownWords')); });
    await step('Ava asks when I am free: a sentence for it stands in my box, and it is mine to send', async () => { await me.open('ava'); await me.tap('agent'); await me.tap('helpReply'); for (const until = Date.now() + SOON; !(await me.field().inputValue({ timeout: 300 }).catch(() => ''));) must(Date.now() < until, 'My box is empty after twenty seconds'); await me.write(''); });
    await step('my agent asks Ava for one hour: Ava types yes, I read it on the card, and my yes settles it', async () => { await me.wake(zh ? '约小雅周四下午三点看贴纸' : 'Ask Ava for Thursday at 3 pm to look at the stickers'); await ready('works', 'The result'); await me.sees(zh ? `小雅：${yes}` : `Ava: ${yes}`); await me.tap('works'); await me.sees(word('agreed')); });
  },
};
