import { must } from './walk.mjs';

// Thursday, seven in the evening in Shanghai: eleven in the morning in London.
const due = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7 || 7)); d.setUTCHours(11, 0, 0, 0); return d.toISOString(); })();
export default {
  n: 8, title: 'A time for three, two of them with agents, one of them in London: each reads it in their own hours', home: ['zh', 'phone'], context: { timezoneId: 'Asia/Shanghai' },
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'ava', lang === 'zh' ? '周四晚上我都行' : 'Thursday evening suits me', 30], ['stall', 'leo', lang === 'zh' ? '这周我在伦敦 视频碰一下？' : 'I am in London this week, shall we meet on video?', 20]] }),
  async run({ me, friend, agent, step, zh, word, also }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), plan = zh ? '周四视频碰一下，半小时' : 'Meet on video on Thursday, half an hour', inside = zh ? '阿乐上午十点到十二点有空' : 'Leo is free from ten to twelve in the morning';
    let talk;
    await step('I ask my agent for a time for the three of us', async () => { await me.open('stall'); await me.wake(zh ? '和阿乐、小雅约个周四碰的时间' : 'Find a time on Thursday for Leo, Ava and me'); await dots.goal(); });
    await step('the two agents talk; both of us let them', async () => { talk = (await dots.call('request_talk', { chatId: 'stall', people: ['leo'], topic: zh ? '周四几点碰' : 'What time on Thursday' })).negotiation; await friend('leo').ask('PATCH', `/api/conversations/stall/negotiations/${talk.id}`, { action: 'approve' }); await me.tap('letIt', { agent: 'dots' }); await me.page.waitForTimeout(500); await muse.call('send_message', { chatId: 'stall', text: inside, negotiationId: talk.id }); });
    await step('a time comes back; Ava, who has no agent, saw nothing of the talk', async () => { const source = (await friend('ava').messages('stall'))[0]; await dots.call('propose_outcome', { chatId: 'stall', kind: 'plan', text: plan, sourceId: source.id, due, people: ['leo', 'ava'] }); await me.sees(plan); must(!await friend('ava').comesAcross(new RegExp(inside)), "Ava came across what Leo's agent said to mine"); });
    await step('I read it in my own hours', () => me.sees('19:00'));
    await step('I send it, and both say yes', async () => { await me.tap('works'); await me.page.waitForTimeout(500); for (const uid of ['leo', 'ava']) await friend(uid).answer(); await me.sees(word('agreed')); });
    await step('Leo, in London, reads eleven', async () => { const leo = await also('leo', { timezoneId: 'Europe/London' }); await leo.open('stall'); await leo.sees('11:00'); await leo.seesNot('19:00'); });
  },
};
