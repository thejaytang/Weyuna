import { must } from './walk.mjs';

export default {
  n: 14, title: 'My agent is not at home: my goal waits for it, and it is the first thing it reads when it comes', home: ['zh', 'phone'], clock: 14, away: true,
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '试摆哪天呀' : 'Which day for the try-out?', 20]] }),
  async run({ me, friend, agent, step, later, zh, word }) {
    const dots = agent('mia/dots'), mine = zh ? '约个试摆的时间，周四六点以后都行' : 'Find a time for the try-out, any time from six on Thursday', asks = zh ? '帮米粒问一下：周四晚上六点以后试摆，哪个点行？' : 'Asking for Mia: the try-out on Thursday from six on, what time suits you?';
    await step('I wake it, and I am told that it is not here and that this waits', async () => { await me.open('stall'); await me.wake(mine); await me.sees(word('waitsForIt')); });
    await step('meanwhile the others go on talking, and nobody knows of it', async () => { for (let i = 0; i < 3; i += 1) await friend(['leo', 'sora', 'ava'][i % 3]).say('stall', zh ? `闲聊 ${i}` : `Chatter ${i}`); await later(3 * 60); await me.sees(word('waitsForIt')); for (const uid of ['leo', 'sora', 'ava']) must(!await friend(uid).comesAcross(new RegExp(mine.slice(0, 12))), `${uid} came across my goal`); });
    await step('three hours later it comes: my goal is what it reads first, in my words', async () => { const { waiting } = await dots.inbox(), first = waiting.find((w) => w.message); must(first?.message.assist?.kind === 'goal' && first.message.content.text === mine, `The first thing it reads is: ${first?.message.content.text}`); await dots.asks('stall', first.message, asks); await me.sees(asks); await me.seesNot(word('waitsForIt')); });
    await step('one answer is enough to go on: it hears of it at its next look', async () => { const back = zh ? '七点吧' : 'At seven'; await friend('leo').say('stall', back); must((await dots.hears('leo')).content.text === back, 'My agent did not hear of it'); });
  },
};
