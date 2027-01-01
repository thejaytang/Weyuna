import { must, thursday } from './walk.mjs';

export default {
  n: 4, title: "A friend's agent asks me, mine answers for me: nothing of their talk reaches a friend who takes no part", home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), leo = friend('leo'), others = [friend('sora'), friend('ava')];
    const asks = zh ? '帮阿乐问一下：周六前先试摆一次，米粒哪天有空？' : 'Asking for Leo: one try-out before Saturday, which day suits Mia?', plan = zh ? '周四七点试摆' : 'Try-out on Thursday 19:00';
    const turn = zh ? '米粒周四六点以后都行，周五要早点走' : 'Mia is free from six on Thursday and leaves early on Friday', back = zh ? '阿乐周四七点可以' : 'Leo can do Thursday at seven', wish = zh ? '约个时间，周四六点以后都行' : 'Find a time, any time from six on Thursday';
    const secret = zh ? /周五要早点走|周四七点/ : /leaves early on Friday|Thursday at seven|Thursday 19:00/;
    const talkOf = async (uid) => (await friend(uid).all()).conversations.find((c) => c.id === 'stall').negotiations.at(-1), nobodyKnows = async (what) => { for (const f of others) must(!await f.comesAcross(secret), `${f.uid} ${what}`); };
    let talk;
    await step("Leo's agent asks me in the group, and I can tell that it was not Leo who wrote", async () => { await leo.ask('POST', '/api/conversations/stall/goals', { agentUid: 'leo/muse', text: zh ? '问问米粒哪天能试摆' : 'Ask Mia which day suits for a try-out' }); await muse.asks('stall', await muse.goal(), asks, { mentions: ['mia'] }); await me.open('stall'); await me.sees(asks); await me.sees('AI · muse'); });
    await step('I let my agent settle it', async () => { await me.wake(wish, 'start'); await me.page.waitForTimeout(500); talk = await talkOf('leo'); must(talk?.status === 'open', `The two agents cannot talk yet: ${talk?.status}`); });
    await step('the two talk; whoever takes no part comes across none of it', async () => { await dots.call('send_message', { chatId: 'stall', text: turn, negotiationId: talk.id }); await muse.call('send_message', { chatId: 'stall', text: back, negotiationId: talk.id }); await me.page.waitForTimeout(500); await nobodyKnows('can read what the agents say to each other'); });
    await step('in the chat I see one card and no line of their talk on it; behind a tap on it stands what they said, the newest line last', async () => {
      await me.seesNot(back); await me.seesNot(turn, 0); await me.press(wish); for (const line of [word('theySaid'), turn, back]) await me.sees(line);
      const all = await me.screen(); must(all.lastIndexOf(back) > all.lastIndexOf(turn), 'The newest line does not stand last'); await me.tap('close'); await me.seesNot(back);
    });
    await step('they bring one time to the two of us; the opened card says who sees it, the card itself does not', async () => { await dots.call('conclude_negotiation', { negotiationId: talk.id, chatId: 'stall', summary: plan, due: thursday(19) }).then(() => {}, (e) => { throw e; }); await me.sees(plan); await me.seesNot(word('onlyTwo', { name: word('leo') })); await me.press(plan); await me.sees(word('onlyTwo', { name: word('leo') })); });
    await step('I want it on another day at eight, and with that very time nobody asks me again: it waits for Leo alone', async () => {
      const at = new Date(); at.setDate(at.getDate() + 2); at.setHours(20, 0, 0, 0); const day = at.toLocaleDateString(zh ? 'zh-CN' : 'en-US', { weekday: zh ? 'short' : 'long' }), later = zh ? `${day}八点试摆` : `Try-out on ${day} 20:00`;
      await me.tap('another'); await me.field(word('when')).fill(zh ? `${day}晚上八点吧` : `${day} at 8 pm`); await me.tap('tellIt'); await me.page.getByRole('dialog').waitFor({ state: 'hidden' }); // only then is the talk open again
      await dots.call('send_message', { chatId: 'stall', text: `${day}?`, negotiationId: talk.id }); await muse.call('send_message', { chatId: 'stall', text: day, negotiationId: talk.id });
      await dots.call('conclude_negotiation', { negotiationId: talk.id, chatId: 'stall', summary: later, due: at.toISOString() }); await me.sees(later); must(!await me.page.getByRole('button', { name: word('works'), exact: true }).count(), 'I am asked again about the time I named'); await leo.answer(); await me.sees(word('agreed'));
    });
    await step('a card with nothing else behind it, no word of mine or of the agents, opens as well and says it', async () => {
      const again = zh ? '帮阿乐问一下：收摊以后一起吃饭，米粒来吗？' : 'Asking for Leo: dinner once the stall is packed, is Mia in?', dinner = zh ? '收摊以后一起吃饭' : 'Dinner once the stall is packed'; await leo.ask('POST', '/api/conversations/stall/goals', { agentUid: 'leo/muse', text: zh ? '问米粒收摊以后吃饭来不来' : 'Ask Mia about dinner after the stall' }); await muse.asks('stall', await muse.goal(), again, { mentions: ['mia'] });
      await me.sees(again); await me.tap('agent'); await me.tap('start'); await me.page.waitForTimeout(500); await muse.call('conclude_negotiation', { negotiationId: (await talkOf('leo')).id, chatId: 'stall', summary: dinner }); await me.sees(word('works')); await me.press(dinner); await me.sees(word('onlyTwo', { name: word('leo') })); await me.tap('works');
    });
    await step('nor do the others learn what came of it, also when they open the app again', async () => { await nobodyKnows('came across the result'); });
  },
};
