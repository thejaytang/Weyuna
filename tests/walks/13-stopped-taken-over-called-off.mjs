import { must, thursday } from './walk.mjs';

export default {
  n: 13, title: 'I stop my agent, I take a question over myself, and a friend calls it off after we agreed', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '试摆什么时候' : 'When is the try-out?', 25]] }),
  async run({ me, friend, agent, step, zh }) {
    const dots = agent('mia/dots'), sora = friend('sora'), ask = zh ? '帮米粒问一下：周四晚上六点试摆，行吗？' : 'Asking for Mia: the try-out on Thursday at six, does that work?', plan = zh ? '周四晚上六点试摆' : 'Try-out on Thursday at six';
    let goal;
    await step('I wake my agent, and stop it before it did anything: its card is gone', async () => { await me.open('stall'); await me.wake(zh ? '约个大家都行的时间试摆' : 'Find a time for the try-out that suits us all'); goal = await dots.goal(); await me.press(zh ? '约个大家都行的时间试摆' : 'Find a time for the try-out that suits us all'); await me.tap('stop'); await me.seesNot(zh ? '约个大家都行的时间试摆' : 'Find a time for the try-out that suits us all'); });
    await step('what it would say afterwards reaches nobody', async () => { const late = [await dots.asks('stall', goal, ask).catch((e) => e), await dots.call('send_message', { chatId: 'stall', text: ask, replyToId: goal.id }).catch((e) => e)]; await me.page.waitForTimeout(400); for (const uid of ['leo', 'sora', 'ava']) must(!(await friend(uid).messages('stall')).some((m) => m.text === ask), `${uid} still got its question after I stopped it (${late.map((v) => (v instanceof Error ? 'refused' : 'taken'))})`); });
    await step('I wake it again; it asks me something only I know', async () => { await me.wake(zh ? '再约一次试摆' : 'Try again to find a time'); goal = await dots.goal(); await dots.call('send_message', { chatId: 'stall', text: zh ? '周三不行这件事，要跟大家说原因吗？' : 'You cannot on Wednesday: shall the others hear why?', replyToId: goal.id }); await me.sees(zh ? '要跟大家说原因吗' : 'shall the others hear why'); });
    await step('I say I do it myself, and nobody else heard of the question', async () => { await me.tap('myself'); await me.page.waitForTimeout(400); for (const uid of ['leo', 'sora', 'ava']) must(!await friend(uid).comesAcross(zh ? /要跟大家说原因吗/ : /shall the others hear why/), `${uid} came across what my agent asked me`); });
    await step('third time: a plan, I send it, and all three say yes', async () => {
      await me.wake(zh ? '就周四六点，问大家行不行' : 'Thursday at six then, ask everyone'); const now = await dots.goal(), asked = await dots.asks('stall', now, ask); // its card stands under what it asked them
      await dots.call('propose_outcome', { chatId: 'stall', text: plan, sourceId: asked.message.id, goalId: now.id, due: thursday(18), people: ['leo', 'sora', 'ava'] });
      await me.sees(plan); await me.tap('works'); await me.page.waitForTimeout(500); for (const uid of ['leo', 'sora', 'ava']) await friend(uid).answer(); await me.sees(me.word('agreed'));
    });
    await step('Sora calls it off, and I see who did', async () => { const o = (await sora.results()).at(-1); await sora.ask('PATCH', `/api/conversations/stall/outcomes/${o.id}`, { action: 'cancel' }); await me.sees(me.word('calledOff', { name: me.word('sora') })); });
  },
};
