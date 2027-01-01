import { must } from './walk.mjs';

export default {
  n: 24, title: 'Back after half a day: sixty new messages, and I begin where I left off, or let my agent tell me', home: ['zh', 'phone'], clock: 9,
  evening: (lang) => ({ said: [['stall', 'mia', lang === 'zh' ? '我先去上课了' : 'Off to class', 5]] }),
  async run({ me, friend, agent, step, later, zh, word }) {
    const dots = agent('mia/dots'), who = ['leo', 'sora', 'ava'], idle = (i) => (zh ? `闲聊 ${i + 1}` : `Chatter ${i + 1}`), news = zh ? '摊位改到 15 号了 大家注意' : 'The stall has moved to number 15, everybody', gist = zh ? '摊位改到 15 号了。小雅问你带不带桌布。' : 'The stall is at number 15 now. Ava asks whether you bring the tablecloth.';
    await step('I leave the group and look away for six hours; the list says how much is new, and that somebody means me', async () => { await me.open('stall'); await me.open('ava'); await me.home(); await later(6 * 60); for (let i = 0; i < 59; i += 1) await friend(who[i % 3]).say('stall', i === 20 ? news : idle(i)); await friend('ava').say('stall', zh ? '@米粒 桌布你带吗' : '@Mia will you bring the tablecloth?', { mentions: ['mia'] }); await me.page.waitForTimeout(600); const row = (await me.page.getByRole('button', { name: new RegExp(`^${word('stall')} `) }).first().innerText()).replace(/\s+/g, ' '); must(/60/.test(row), `The row says: ${row}`); });
    await step('the group opens where the new ones begin, not at the end', async () => { await me.open('stall'); await me.sees(word('newOnes')); await me.sees(idle(0)); await me.seesNot(idle(58)); });
    await step('I am offered to be told: my agent gets that, and what it says is for me alone', async () => { await me.tap('catchUp', { count: 60 }); const goal = await dots.goal(); await dots.call('send_message', { chatId: 'stall', text: gist, replyToId: goal.id }); await me.sees(gist); for (const uid of who) must(!await friend(uid).comesAcross(zh ? /小雅问你带不带桌布/ : /whether you bring the tablecloth/), `${uid} can read what my agent told me`); });
  },
};
