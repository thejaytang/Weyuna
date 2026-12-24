import { must } from './walk.mjs';

export default {
  n: 50, title: 'What my agent writes me alone stands in the chat, one of two and a group, and the chat goes on; nobody else comes across it', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['leo', 'leo', lang === 'zh' ? '在吗' : 'You there?', 50], ['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, zh }) {
    const dots = agent('mia/dots'), leo = friend('leo');
    for (const [chat, where] of [['leo', 'our chat of two'], ['stall', 'the group']]) {
      const answer = zh ? `桌布和零钱，${chat}` : `The cloth and change, ${chat}`, unasked = zh ? `车位的事你可能想看一眼，${chat}` : `You may want to look at the parking, ${chat}`, next = zh ? `那我九点到，${chat}` : `I am there at nine, ${chat}`;
      await step(`${where}: it answers what I asked it alone`, async () => { await me.open(chat); await me.wake(zh ? '周六要带什么来着' : 'What was I to bring on Saturday?', chat === 'stall' ? 'start' : 'writeIt'); await dots.call('send_message', { chatId: chat, text: answer, replyToId: (await dots.goal()).id }); await me.sees(answer); });
      await step(`${where}: it tells me something nobody asked for`, async () => { await dots.call('send_message', { chatId: chat, text: unasked, private: true }); await me.sees(unasked); });
      await step(`${where}: what Leo writes next is there, and Leo came across neither`, async () => { await leo.say(chat, next); await me.sees(next); for (const text of [answer, unasked]) must(!await leo.comesAcross(new RegExp(text)), `Leo came across what my agent wrote me alone: ${text}`); await me.home(); });
    }
  },
};
