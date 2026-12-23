import { must, thursday } from './walk.mjs';

export default {
  n: 10, title: 'A chat of two with a friend who has no agent: asked, answered, settled; and a reply thought out for me', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '贴纸样我想当面给你看 半小时就行 你哪天方便' : 'I would like to show you the stickers in person, half an hour, which day suits you?', 15]] }),
  async run({ me, friend, agent, step, zh }) {
    const ava = friend('ava'), dots = agent('mia/dots');
    const asks = zh ? '帮米粒问一下：周四下午三点，行吗？' : 'Asking for Mia: Thursday at three, does that work?', plan = zh ? '周四下午三点看贴纸样' : 'Look at the stickers on Thursday at three', idea = zh ? '周四下午三点行 在我家看' : 'Thursday at three is good, at my place';
    let answer;
    await step('I ask my agent to find a time with Ava', async () => { await me.open('ava'); await me.wake(zh ? '和小雅约个时间，周四下午我有空' : 'Find a time with Ava, I am free on Thursday afternoon'); await dots.goal(); });
    await step('it asks Ava in the chat, and Ava sees that my agent wrote it', async () => { await dots.call('send_message', { chatId: 'ava', text: asks }); await me.sees(asks); const got = (await ava.messages('ava')).at(-1); must(got.text === asks && got.senderId === 'mia/dots', 'Ava cannot tell who asks'); });
    await step('Ava answers with their own words', async () => { answer = await ava.say('ava', zh ? '周四三点可以呀' : 'Thursday at three works'); await me.sees(answer.text); });
    await step('the result comes to me first; Ava has nothing yet', async () => { await dots.call('propose_outcome', { chatId: 'ava', kind: 'plan', text: plan, sourceId: answer.id, due: thursday(15) }); await me.sees(plan); must(!(await ava.results()).length, 'Ava has the result before I sent it'); });
    await step('I say it suits me, and only now it goes to Ava', async () => { await me.tap('works'); await me.page.waitForTimeout(500); must((await ava.results()).some((o) => o.text === plan), 'Ava did not get it'); });
    await step('Ava says yes, and it is agreed for both', async () => { const o = (await ava.results())[0]; if (o.status !== 'confirmed') await ava.answer(); await me.sees(me.word('agreed')); });
    await step('I ask for a reply thought out for me: it lands in my box, and is mine when I send it', async () => {
      await ava.say('ava', zh ? '那在哪看呀' : 'And where?'); await me.sees(zh ? '那在哪看呀' : 'And where?');
      await me.tap('agent'); await me.tap('helpReply'); const wish = await dots.goal(); await dots.call('send_message', { chatId: 'ava', text: idea, replyToId: wish.id, draft: true });
      for (const until = Date.now() + 4000; await me.field().inputValue() !== idea;) { must(Date.now() < until, 'The sentence is not in my box'); await me.page.waitForTimeout(100); }
      must(!await ava.comesAcross(new RegExp(idea)), 'Ava has it before I sent it'); await me.tap('send'); await me.page.waitForTimeout(500);
      const got = (await ava.messages('ava')).at(-1); must(got.text === idea && got.senderId === 'mia', `Ava has "${got.text}" from ${got.senderId}`);
    });
  },
};
