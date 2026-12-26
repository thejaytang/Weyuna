import { must } from './walk.mjs';

export default {
  n: 32, title: 'The computer Weyuna runs on goes off in the middle and comes back: nothing that was sent is lost, and what I wrote meanwhile goes out once', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '试摆哪天呀' : 'Which day for the try-out?', 20]] }),
  async run({ me, server, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), leo = friend('leo'), before = zh ? '桌布我带' : 'I bring the tablecloth', during = zh ? '还有插线板' : 'and an extension lead', mine = zh ? '约个试摆的时间' : 'Find a time for the try-out', half = zh ? '对了 你们谁' : 'By the way, which of you', plan = zh ? '周四晚上六点试摆' : 'Try-out on Thursday at 6 pm';
    const has = async (text) => (await leo.messages('stall')).filter((m) => m.senderId === 'mia' && m.text === text).length;
    let goal;
    await step('I write a line and give my agent a goal; right after that the computer goes off', async () => { await me.open('stall'); await me.say(before); await me.wake(mine); goal = await dots.goal(); must(await has(before) === 1, 'Leo does not have my line'); await server.stop(); });
    await step('what I write now stands in the chat, and I can see that it has not gone; I begin one more line', async () => { await me.say(during); await me.sees(during); await me.sees(word('notSent')); await me.write(half); });
    await step('it is back: Leo has both lines, once each and in order', async () => { await server.start(); for (const until = Date.now() + 40_000; await has(during).catch(() => 0) < 1;) { must(Date.now() < until, 'What I wrote meanwhile has not gone out after forty seconds'); await me.page.waitForTimeout(300); } await me.page.waitForTimeout(1500); must(await has(before) === 1 && await has(during) === 1, `Leo has them ${await has(before)} and ${await has(during)} times`); await me.seesNot(word('notSent')); });
    await step('I am still where I was, with the line that I had begun', async () => { await me.sees(before); must(await me.field().inputValue({ timeout: 1500 }).catch(() => 'no box') === half, 'I am not in the group any more, or my line is gone'); await me.write(''); });
    await step('my goal has survived: my agent asks the group for it and brings a time, and I say yes', async () => { const { message } = await dots.asks('stall', goal, zh ? '帮米粒问一下：周四晚上六点试摆，行吗？' : 'Asking for Mia: the try-out on Thursday at 6 pm, all right?'); await dots.brings('stall', goal, plan, message, { people: ['leo', 'sora', 'ava'] }); await me.sees(plan); await me.tap('works'); await me.page.waitForTimeout(500); must((await leo.results()).some((o) => o.text === plan), 'Leo did not get it'); });
    await step('and once more in the very moment in which it is sent: what was taken is not lost', async () => { const last = zh ? '那就周四' : 'Thursday then'; const sent = await leo.say('stall', last); await server.stop(); await server.start(); must((await friend('sora').messages('stall')).some((m) => m.id === sent.id), 'What Leo was told had been sent is gone'); });
  },
};
