import { must } from './walk.mjs';

// Whoever gets my link reads who asks them into which group, and nothing else: no word on anybody's AI, before one has written there or after, and nothing of it in what their browser is told: a link goes further than the group. Whoever is in finds it
// behind the tick at a line of their own: who has one, and that it sees only what it is given. The measure is every word that stands at the door.
export default {
  n: 64, title: "The door of my group says who asks them in, into which group, and explains nothing, and whoever holds the link is not told whose AI is there either; that stands inside, behind the tick at their own line", home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, server, stranger, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), bare = (text) => text.replace(/[\s\u2060\u200b]/g, ''), people = ['mia', 'leo', 'sora', 'ava'], faces = zh ? people.map((uid) => word(uid)) : people.map((uid) => word(uid).slice(0, 2).toUpperCase()); let link, zhou;
    // Every word at the door, in its order: the faces, the group, who asks, the field and the button. And what the browser of whoever stands there is told: no name beside that of whoever asks.
    const door = async (when) => {
      await zhou.page.goto(link); await zhou.sees(word('invitedYou', { name: word('sora') })); await zhou.page.waitForTimeout(300); const all = [...faces, `${word('stall')} (4)`, word('invitedYou', { name: word('sora') }), word('profilePhoto'), word('myName'), word('join')].join(' '), says = (await zhou.page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
      must(bare(says) === bare(all), `${when} the door says "${says}", and not "${all}"`);
      const told = await zhou.page.evaluate(async () => (await fetch(`/api/invites/${new URLSearchParams(location.search).get('invite')}`)).json()), chat = { ...told.chat, title: '', avatar: '', faces: told.chat.faces.map(({ avatar, ...rest }) => rest) }; must(!/dots|muse|\bAI\b|agent/i.test(JSON.stringify(told)) && !people.some((uid) => JSON.stringify(chat).includes(word(uid))), `${when} whoever holds the link is told ${JSON.stringify(told.chat)}`);
    };
    const asks = async (who, by) => { await friend(by).ask('POST', '/api/conversations/stall/goals', { text: zh ? '约大家试摆' : 'Find a time to try it out', agentUid: who.uid }); await who.asks('stall', await who.goal(), zh ? `帮${word(by)}问一下：周四下午三点行吗？` : `Asking for ${word(by)}: Thursday at three, all right?`); };
    await step('two of us have an agent, and none has written in the group: whoever opens the link reads who asks them in, into which group, and not a word more', async () => { link = `${server.base}${new URL((await friend('sora').ask('POST', '/api/invites', { conversationId: 'stall' })).url).search}`; zhou = await stranger(); await door('Before an agent has written,'); });
    await step("mine asks something there, and Leo's too: the door says the same as before", async () => { await me.open('stall'); await me.wake(zh ? '约个试摆的时间' : 'find a time for the practice run'); await dots.asks('stall', await dots.goal(), zh ? '帮米粒问一下：周四还是周五？' : 'Asking for Mia: Thursday or Friday?'); await asks(muse, 'leo'); await door('After two agents have written,'); });
    await step('they come in with a name, and write; behind the tick at that line stands which two of us have an AI, and that it sees only what it is given', async () => {
      const hello = zh ? '大家好' : 'Hello all'; await zhou.field(word('myName')).fill(zh ? '小周' : 'Zoe'); await zhou.tap('join'); await zhou.sees(word('stall')); await zhou.say(hello); await me.sees(hello);
      const says = bare(await zhou.behind(hello)); must([['mia', 'leo'], ['leo', 'mia']].some(([a, b]) => says.includes(bare(word('bothHave', { names: word('twoOf', { one: word(a), two: word(b) }) })))), `Behind the tick stands "${says}"`);
    });
  },
};
