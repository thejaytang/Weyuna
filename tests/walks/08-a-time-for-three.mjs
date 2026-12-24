import { must } from './walk.mjs';

// Thursday, seven in the evening in Shanghai: eleven in the morning in London.
const due = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7 || 7)); d.setUTCHours(11, 0, 0, 0); return d.toISOString(); })();
export default {
  n: 8, title: 'A time for three, one of them in London: each reads it in their own hours', home: ['zh', 'phone'], context: { timezoneId: 'Asia/Shanghai' },
  evening: (lang) => ({ said: [['stall', 'ava', lang === 'zh' ? '周四晚上我都行' : 'Thursday evening suits me', 30], ['stall', 'leo', lang === 'zh' ? '这周我在伦敦 视频碰一下？' : 'I am in London this week, shall we meet on video?', 20]] }),
  async run({ me, friend, agent, step, zh, word, also }) {
    const dots = agent('mia/dots'), plan = zh ? '周四视频碰一下，半小时' : 'Meet on video on Thursday, half an hour'; let goal, said;
    await step('I ask my agent for a time for the three of us', async () => { await me.open('stall'); await me.wake(zh ? '和阿乐、小雅约个周四碰的时间' : 'Find a time on Thursday for Leo, Ava and me'); goal = await dots.goal(); });
    await step('it asks the two, and they answer', async () => { await dots.asks('stall', goal, zh ? '帮米粒问一下：周四视频碰半小时，几点方便？' : 'Asking for Mia: half an hour on video on Thursday, what time suits you?', { mentions: ['leo', 'ava'] }); await friend('ava').say('stall', zh ? '晚上七点行' : 'Seven in the evening is good'); said = await friend('leo').say('stall', zh ? '七点可以 我这边是上午' : 'Fine, that is morning here'); });
    await step('a time comes back to me first', async () => { await dots.brings('stall', goal, plan, said, { due, people: ['leo', 'ava'] }); await me.sees(plan); for (const uid of ['leo', 'ava']) must(!(await friend(uid).results()).length, `${uid} has it before I sent it`); });
    await step('I read it in my own hours', () => me.sees(zh ? '19:00' : '07:00 PM'));
    await step('I send it and Ava says yes; Sora, who is not asked, reads and hears that it waits for Leo, and not for her', async () => {
      const sora = await also('sora'), waits = zh ? '米粒、小雅都可以，就等阿乐点头' : 'Mia and Ava said yes, waiting for Leo'; await sora.open('stall'); await me.tap('works'); await sora.sees(plan); await sora.page.waitForTimeout(500); await friend('ava').answer(); await sora.sees(waits); await sora.hears(waits);
    });
    await step('Leo says yes too', async () => { await friend('leo').answer(); await me.sees(word('agreed')); });
    await step('Leo, in London, reads eleven', async () => { const leo = await also('leo', { timezoneId: 'Europe/London' }); await leo.open('stall'); await leo.sees(zh ? '11:00' : '11:00 AM'); await leo.seesNot(zh ? '19:00' : '07:00 PM'); });
  },
};
