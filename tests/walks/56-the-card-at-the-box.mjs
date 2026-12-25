import { must } from './walk.mjs';

// One matter has never two cards: what I tell my agent while a card waits for my yes is another time on that card.
export default {
  n: 56, title: 'A card waits for my yes and I wake my agent: the card comes along to the box, what I write brings another in its place, and without it my words are for something new', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, also, zh, word }) {
    const leo = friend('leo'), dots = agent('mia/dots'), at = (n) => { const d = new Date(Date.now() + n * 864e5); d.setHours(15, 0, 0, 0); return d; }, day = (n) => at(n).toISOString(), [one, two] = [2, 3].map((n) => at(n).toLocaleDateString(zh ? 'zh-CN' : 'en-US', { weekday: zh ? 'short' : 'long' })), first = zh ? `${one}下午三点在阿乐家试摆` : `${one} at 3 pm, trying the stall out`, next = zh ? `${two}下午三点在阿乐家试摆` : `${two} at 3 pm, trying the stall out`;
    const mine = zh ? `${two}吧 ${one}我去医院` : `${two}, I see the doctor on ${one}`, leave = zh ? '不带这张卡片' : 'Leave this card out', beside = () => me.page.locator('#reply-banner'), box = () => me.field(word('forAgent', { name: 'dots' })); let ask, sora;
    await step("Leo puts a time up, Sora says yes, and it waits for me", async () => { ask = await leo.say('stall', zh ? '哪天来试摆一次？' : 'When do we try the stall out?'); await leo.ask('POST', '/api/conversations/stall/outcomes', { text: first, due: day(2), sourceId: ask.id, people: ['mia', 'sora'] }); await friend('sora').answer(); await me.open('stall'); await me.sees(first); });
    await step('I wake my agent: the card comes along to the box, which asks when instead; with the × it is gone, and the box asks what it should do', async () => {
      await me.tap('agent'); must((await beside().innerText()).includes(first), 'The card does not stand at the box'); const asks = () => box().getAttribute('placeholder'); must(await asks() === word('when'), `The box asks ${await asks()}`);
      await me.page.getByRole('button', { name: leave, exact: true }).click(); must(!await beside().isVisible() && await asks() !== word('when'), 'The card is still there'); await me.page.getByRole('button', { name: zh ? '回到打字' : 'Back to typing', exact: true }).click(); await me.tap('agent'); must(await beside().isVisible(), 'The card does not come back');
    });
    await step('I write about something else: the card goes from the box by itself, comes back once I have taken that out, and as I send it, it is a goal of its own; the card keeps every yes it has', async () => {
      const drinks = zh ? '问问大家谁带饮料' : 'Ask everybody who brings drinks', gone = async (want) => { for (const until = Date.now() + 4000; await beside().isVisible() === want; await me.page.waitForTimeout(100)) must(Date.now() < until, want ? 'The card stays at the box' : 'The card does not come back'); };
      await box().fill(drinks); await gone(true); await box().fill(''); await gone(false); await box().fill(drinks); await gone(true); await me.tap('start'); const goal = await dots.goal(); must(!goal.refused, 'My agent has it as a change of the card');
      const [card] = (await leo.all()).conversations.find((c) => c.id === 'stall').outcomes; must(card.status === 'proposed' && ['leo', 'sora'].every((uid) => card.confirmedBy.includes(uid)), `The card is ${card.status}, with the yes of ${card.confirmedBy}`); await me.tap('agent');
    });
    await step('I write another day and why: the others see nothing of it, and still read that it waits for me', async () => { await box().fill(mine); await me.tap('tellIt'); sora = await also('sora'); await sora.open('stall'); await sora.sees(first); await sora.sees(zh ? '就等米粒点头' : 'waiting for Mia'); await sora.seesNot(zh ? '米粒想换个时间' : 'Mia asks for another time'); await sora.seesNot(mine); });
    await step('until my agent brings another, the card stands with every yes it has: I read whom it waits for, and one tap keeps the time', async () => {
      await me.sees(zh ? '你想换个时间，等 dots 来' : 'You want another time, waiting for dots'); await me.sees(first); must(await me.page.getByRole('button', { name: zh ? '还是这个时间' : 'Keep this time', exact: true }).isVisible(), 'I cannot keep the time');
      const [card] = (await leo.all()).conversations.find((c) => c.id === 'stall').outcomes; must(card.status === 'proposed' && ['leo', 'sora'].every((uid) => card.confirmedBy.includes(uid)), `The card is ${card.status}, with the yes of ${card.confirmedBy}`);
    });
    await step('what my agent brings is mine first; once I send it there is one card for all of us, and it asks Sora again', async () => {
      await dots.call('propose_outcome', { chatId: 'stall', text: next, due: day(3), sourceId: ask.id }); await me.sees(next); await sora.seesNot(next); await me.tap('works'); await sora.sees(next); await sora.seesNot(first); await me.seesNot(first); must(await sora.page.getByRole('button', { name: word('works'), exact: true }).count() === 1, 'Sora is not asked once');
    });
  },
};
