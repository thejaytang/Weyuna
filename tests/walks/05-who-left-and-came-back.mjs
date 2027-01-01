import { must } from './walk.mjs';

// An agent never has more of a chat than its person may read there. Leo leaves the group and comes back by a link: what was written meanwhile Leo does not read, and what they had given
// their agent before they left is gone for it as well, since Leo can no longer read that either. The measure is all that either of them can come across.
export default {
  n: 5, title: 'Who left the group and came back by a link reads from then on, and their agent has no more of it than they do, not even what it had been given before', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了 三十个' : 'The candles are done, all thirty', 60], ['stall', 'ava', lang === 'zh' ? '哇 好多' : 'wow, that many', 58]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const muse = agent('leo/muse'), leo = friend('leo'), sora = friend('sora'), candles = zh ? '蜡烛做好了 三十个' : 'The candles are done, all thirty', many = zh ? '哇 好多' : 'wow, that many', party = zh ? '趁阿乐不在 说说生日的事' : 'While Leo is away: the birthday', back = zh ? '欢迎回来' : 'Welcome back', lamps = zh ? '灯谁带呀' : 'Who brings the lamps?';
    // What Leo's agent has now, by every way its app has to look.
    const has = async () => { const all = [await muse.inbox(), await muse.call('list_chats')]; for (const tool of ['read_messages', 'read_outcomes', 'list_participants']) all.push(await muse.call(tool, { chatId: 'stall' }).catch((e) => e.message)); return JSON.stringify(all); };
    const only = async (yes, ...no) => { const all = await has(); for (const v of yes) must(all.includes(v), `Leo's agent does not have "${v}"`); for (const v of no) must(!all.includes(v), `Leo's agent comes across "${v}"`); }, gives = async (line) => { const { id } = (await leo.messages('stall')).findLast((m) => m.text === line); await leo.ask('POST', '/api/conversations/stall/goals', { agentUid: 'leo/muse', messageId: id, alone: true, text: zh ? '这是什么意思？' : 'What does this mean?' }); };
    await step('Leo gives their agent one line of the group: it has that, and not the one beside it', async () => { await me.open('stall'); await me.sees(many); await gives(candles); await only([candles], many); });
    await step('Leo leaves: neither they nor their agent come across what is written then, and the agent no longer has the line it was given', async () => { await leo.ask('POST', '/api/conversations/stall/leave'); await sora.say('stall', party); await me.sees(party); must(!await leo.comesAcross(party), 'Leo came across it'); await only([], party, candles); });
    await step('Leo comes back by a link: they read from then on, and what was written meanwhile stays unread, for both', async () => {
      const link = await sora.ask('POST', '/api/invites', { conversationId: 'stall' }); await leo.ask('POST', `/api/invites/${link.token}/accept`, {}); await sora.say('stall', back); await me.sees(back); const now = (await leo.messages('stall')).map((m) => m.text); must(now.includes(back), 'Leo cannot read what is written now'); must(!now.includes(candles), 'Leo reads what was written before they came back'); must(!await leo.comesAcross(party), 'Leo came across what was written while they were away'); await only([], back, party, candles);
    });
    await step('what they give it now it has, and nothing else', async () => { await friend('ava').say('stall', lamps); await me.sees(lamps); await gives(lamps); await only([lamps], back, party, candles, many); });
  },
};
