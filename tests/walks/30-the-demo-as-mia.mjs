import { must } from './walk.mjs';

// The friends in the demo are made up and follow a script, so what comes back is known; the walk is about whoever tries it for the first time.
export default {
  n: 30, title: 'The demo as Mia: the scenes its guide names, each with a result within twenty seconds', home: ['zh', 'phone'], clock: 15, days: [1, 4],
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const SOON = 20_000, ready = async (key, what) => { const it = me.page.getByRole('button', { name: word(key), exact: true }).last(); await it.waitFor({ state: 'visible', timeout: SOON }).catch(() => { throw new Error(`${what} is not there after twenty seconds`); }); };
    const free = zh ? '周三五点以后' : 'Wednesday after five', row = zh ? /^阿乐：桌子/ : /^Leo: (the )?table/i, yes = zh ? '行呀' : 'sure!';
    // Whatever day it is, nothing the friends arrange with me lies in the past.
    const ahead = async (chat, what) => { const past = await me.page.evaluate(async (id) => { const all = await (await fetch('/api/bootstrap')).json(), card = all.conversations.find((c) => c.id === id).outcomes.at(-1); return card.due && Date.parse(card.due) > Date.now() ? null : `${card.text}, ${card.due}`; }, chat); must(!past, `${what} has passed, or has no date: ${past}`); };
    await step('it opens as Mia, and a guide says what to try', async () => { await me.page.goto(server.base); await me.sees(word('guide')); });
    await step('three friends find a time: it lies before me, and with my yes and theirs it is agreed', async () => { await me.page.getByRole('button', { name: word('go') }).first().click(); await me.sees(word('stall')); await me.wake(free); await ready('works', 'A time'); await me.tap('works'); await me.sees(word('agreed'), SOON); await ahead('chat-stall', 'The practice run'); });
    await step('I ask everybody who brings what: the list comes to me, a row for each, and then to all of us', async () => { await me.say(zh ? '周六谁带什么？' : 'Who brings what on Saturday?'); await me.tap('agent'); await me.tap('tonight'); await me.sees(word('jumps'), SOON); await ready('toAll', 'The list'); await me.sees(row); must(await me.page.getByText(word('jumps')).count() === 2, 'The demo does not say both hours to which it jumps'); await me.tap('toAll'); await me.sees(word('ownWords')); });
    await step('Ava asks when I am free: a sentence stands in my box with what I told my agent before, and it is mine to send', async () => { await me.open('ava'); await me.tap('agent'); await me.tap('helpReply'); let stands = ''; for (const until = Date.now() + SOON; !stands;) { must(Date.now() < until, 'My box is empty after twenty seconds'); stands = await me.field().inputValue({ timeout: 300 }).catch(() => ''); } must(stands.includes(free), `It says ${stands}`); await me.write(''); });
    await step('my agent asks Ava for one hour: Ava types yes, I read it on the card, and my yes settles it', async () => { await me.wake(zh ? '约小雅周四下午三点看贴纸' : 'Ask Ava for Thursday at 3 pm to look at the stickers'); await ready('works', 'The result'); await me.sees(zh ? `小雅：${yes}` : `Ava: ${yes}`); await me.tap('works'); await me.sees(word('agreed')); await ahead('chat-ava', 'The hour with Ava'); });
  },
};
