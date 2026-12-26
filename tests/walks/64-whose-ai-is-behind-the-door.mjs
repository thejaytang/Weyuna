import { must } from './walk.mjs';

// Whoever gets my link reads before they come in whose AI they will meet in this group, and what it sees of them. Only an agent that has written there: whoever holds a link is not yet one of
// us, and need not know which of my friends have one at home. The measure is every word that stands at the door.
export default {
  n: 64, title: 'The door of my group names whose AI has written in it, and says that it sees only what it is given; before one has written it says nothing of any', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'], ava: ['kit'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, server, stranger, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), bare = (text) => text.replace(/[\s\u2060\u200b]/g, ''), invited = word('invitedYou', { name: word('sora') }); let link, zhou;
    // What the door says of anybody's AI, without the signs that only keep words together. (Our names stand there anyway, in our pictures.)
    const door = async () => { await zhou.page.goto(link); await zhou.sees(invited); await zhou.page.waitForTimeout(300); const said = []; for (const one of await zhou.page.getByText(/AI/).all()) if (await one.isVisible()) said.push(bare(await one.innerText())); return said.join(' | '); };
    const names = (said, ...uids) => { for (const uid of ['mia', 'leo', 'ava']) must(said.includes(bare(word(uid))) === uids.includes(uid), `It ${uids.includes(uid) ? 'does not name' : 'names'} ${uid}: "${said}"`); };
    const asks = async (who, by) => { await friend(by).ask('POST', '/api/conversations/stall/goals', { text: zh ? '约大家试摆' : 'Find a time to try it out', agentUid: who.uid }); const goal = await who.goal(), text = zh ? `帮${word(by)}问一下：周四下午三点行吗？` : `Asking for ${word(by)}: Thursday at three, all right?`; await who.asks('stall', goal, text); return text; };
    await step('three of us have an agent, and none has written in the group: whoever opens the link reads who asks them in, and nothing of any AI', async () => {
      link = `${server.base}${new URL((await friend('sora').ask('POST', '/api/invites', { conversationId: 'stall' })).url).search}`; zhou = await stranger(); const said = await door(); must(!said, `The door says "${said}"`);
    });
    await step('mine asks something there: now the door says that I have one and that it sees only what I give it, and names nobody else', async () => {
      await me.open('stall'); await me.wake(zh ? '约个试摆的时间' : 'find a time for the practice run'); const goal = await dots.goal(); await dots.asks('stall', goal, zh ? '帮米粒问一下：周四还是周五？' : 'Asking for Mia: Thursday or Friday?');
      const said = await door(); names(said, 'mia'); must(said === bare(word('hasOne', { name: word('mia') }).replaceAll('{name}', word('mia'))), `The door says "${said}"`);
    });
    await step("Leo's asks as well: it names the two of us, and still not Ava, whose agent never wrote here", async () => {
      await asks(muse, 'leo'); const said = await door(); names(said, 'mia', 'leo'); must([['mia', 'leo'], ['leo', 'mia']].some(([a, b]) => said === bare(word('bothHave', { names: word('twoOf', { one: word(a), two: word(b) }) }))), `The door says "${said}"`);
    });
    await step('they come in with a name, and write', async () => { const name = zh ? '小周' : 'Zoe', hello = zh ? '大家好' : 'Hello all'; await zhou.field(word('myName')).fill(name); await zhou.tap('join'); await zhou.sees(word('stall')); await zhou.say(hello); await me.sees(hello); });
  },
};
