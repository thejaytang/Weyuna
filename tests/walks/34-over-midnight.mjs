import { must } from './walk.mjs';

export default {
  n: 34, title: 'A page left open over midnight: today turns into yesterday by itself, in the chat, in the list and in what my agent offers', home: ['zh', 'phone'], clock: 23.95,
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '到家说一声' : 'Tell me when you are home', 40], ['stall', 'mia', lang === 'zh' ? '周六谁带什么？' : 'Who brings what on Saturday?', 3]] }),
  async run({ me, friend, step, later, zh, word }) {
    const time = zh ? '23:54' : '11:54 PM', early = zh ? '00:16' : '12:16 AM', yesterday = `${word('yesterday')} ${time}`, late = zh ? '还醒着吗' : 'Still up?';
    await step('it is shortly before midnight: what I wrote stands with its hour alone, and my agent offers tomorrow', async () => { await me.open('stall'); await me.sees(time); await me.seesNot(yesterday); await me.tap('agent'); await me.sees(word('noon')); await me.sees(word('tomorrowNight')); await me.tap('typing'); });
    // In small steps: over a long one the app thinks that the computer slept, and fetches everything anew.
    await step('I leave the phone as it is, midnight passes, and the same line says yesterday', async () => { for (let i = 0; i < 13; i += 1) await later(0.3); await me.sees(yesterday); });
    await step('somebody writes a quarter of an hour later: that stands with its hour, after it', async () => { await later(15); await friend('ava').say('stall', late); await me.sees(late); await me.sees(early); });
    await step('what my agent offers has moved with the day', async () => { await me.tap('agent'); await me.sees(word('noonToday')); await me.sees(word('tonight')); await me.seesNot(word('tomorrowNight')); await me.tap('typing'); });
    await step('and in the list last night is yesterday', async () => { await me.home(); const row = await me.page.getByRole('button', { name: new RegExp(`^${word('ava')} `) }).first().innerText(); must(row.includes(word('yesterday')), `The row of Ava says: ${row.replace(/\s+/g, ' ')}`); });
  },
};
