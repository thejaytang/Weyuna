import { must } from './walk.mjs';

export default {
  n: 11, title: "A friend's agent comes to me: nobody answers for me, I do it myself, and when I have had enough it does not come again", home: ['zh', 'phone'], clock: 14,
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, later, zh, word }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), leo = friend('leo'), asked = zh ? '帮阿乐问一下：米粒周六几点到？' : 'Asking for Leo: what time does Mia come on Saturday?', more = zh ? '帮阿乐问一下：米粒能带个插线板吗？' : 'Asking for Leo: can Mia bring an extension lead?', mine = zh ? '九点吧' : 'Around nine';
    const comes = async (chat, text) => { await leo.ask('POST', `/api/conversations/${chat}/goals`, { agentUid: 'leo/muse', text: zh ? '问问米粒' : 'Ask Mia' }); return muse.asks(chat, await muse.goal(), text, { mentions: ['mia'] }); };
    await step("Leo's agent asks me; a quarter of an hour later nobody has answered for me", async () => { await comes('stall', asked); await me.open('stall'); await me.sees(asked); await later(15); must(!(await dots.inbox()).waiting.length, 'My agent was woken, though I had said that I answer myself'); must(!(await leo.messages('stall')).some((m) => m.senderId.startsWith('mia')), 'Something went out from my side'); });
    await step("I answer myself, and Leo's agent has it", async () => { await me.say(mine); must((await muse.hears('mia')).content.text === mine, "Leo's agent did not get my answer"); });
    await step('one look at the mark tells me whose it is, and there I can keep it away', async () => { const seen = async () => JSON.stringify((await friend('sora').all()).messages), before = await seen(); await me.press('AI · muse'); await me.sees(zh ? /muse 是阿乐的 Agent/ : /muse is Leo's agent/); await me.tap('keepAway'); await me.sees(word('keptAway')); must(await seen() === before, 'Sora reads in the group that I keep it away'); });
    await step('it cannot come to me again, in the group or in our chat of two; Leo can', async () => { for (const chat of ['stall', 'leo']) must(await comes(chat, more).catch((e) => e) instanceof Error, `It still asks me ${chat === 'leo' ? 'in our chat of two' : 'in the group'}`); await me.page.waitForTimeout(400); await me.seesNot(more); const own = zh ? '那我自己问你 插线板有吗' : 'Then I ask you myself: an extension lead?'; await leo.say('leo', own); await me.tap('close'); await me.open('leo'); await me.sees(own); });
  },
};
