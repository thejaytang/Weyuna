import { must } from './walk.mjs';

// One matter has never two cards: what I tell my agent while a card waits for my yes is another time on that card.
export default {
  n: 56, title: 'A card waits for my yes and I wake my agent: the card comes along to the box, what I write changes it for everybody, and without it my words are for something new', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, also, zh, word }) {
    const leo = friend('leo'), dots = agent('mia/dots'), day = (n) => new Date(Date.now() + n * 864e5).toISOString(), first = zh ? '周六下午三点在阿乐家试摆' : 'Saturday at 3 pm, trying the stall out', next = zh ? '周日下午三点在阿乐家试摆' : 'Sunday at 3 pm, trying the stall out';
    const mine = zh ? '周日吧 周六我去医院' : 'Sunday, I see the doctor on Saturday', leave = zh ? '不带这张卡片' : 'Leave this card out', beside = () => me.page.locator('#reply-banner'), box = () => me.field(word('forAgent', { name: 'dots' })); let ask, sora;
    await step("Leo puts a time up, Sora says yes, and it waits for me", async () => { ask = await leo.say('stall', zh ? '哪天来试摆一次？' : 'When do we try the stall out?'); await leo.ask('POST', '/api/conversations/stall/outcomes', { text: first, due: day(2), sourceId: ask.id, people: ['mia', 'sora'] }); await friend('sora').answer(); await me.open('stall'); await me.sees(first); });
    await step('I wake my agent: the card comes along to the box, which asks when instead; with the × it is gone, and the box asks what it should do', async () => {
      await me.tap('agent'); must((await beside().innerText()).includes(first), 'The card does not stand at the box'); const asks = () => box().getAttribute('placeholder'); must(await asks() === word('when'), `The box asks ${await asks()}`);
      await me.page.getByRole('button', { name: leave, exact: true }).click(); must(!await beside().isVisible() && await asks() !== word('when'), 'The card is still there'); await me.page.getByRole('button', { name: zh ? '回到打字' : 'Back to typing', exact: true }).click(); await me.tap('agent'); must(await beside().isVisible(), 'The card does not come back');
    });
    await step('I write another day and why: the others read that I want another time, and not my reason', async () => { await box().fill(mine); await me.tap('tellIt'); sora = await also('sora'); await sora.open('stall'); await sora.sees(zh ? '米粒想换个时间' : 'Mia asks for another time'); await sora.seesNot(mine); });
    await step('what my agent brings is mine first; once I send it there is one card for all of us, and it asks Sora again', async () => {
      await dots.call('propose_outcome', { chatId: 'stall', text: next, due: day(3), sourceId: ask.id }); await me.sees(next); await sora.seesNot(next); await me.tap('works'); await sora.sees(next); await sora.seesNot(first); await me.seesNot(first); must(await sora.page.getByRole('button', { name: word('works'), exact: true }).count() === 1, 'Sora is not asked once');
    });
  },
};
