import { must } from './walk.mjs';

export default {
  n: 34, title: 'A page left open over midnight: today turns into yesterday by itself, in the chat, in the list and in what my agent offers', home: ['zh', 'phone'], clock: 23,
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '到家说一声' : 'Tell me when you are home', 40], ['stall', 'mia', lang === 'zh' ? '周六谁带什么？' : 'Who brings what on Saturday?', 3]] }),
  async run({ me, friend, step, later, zh, word }) {
    const time = zh ? '22:57' : '10:57 PM', early = zh ? '00:15' : '12:15 AM', yesterday = `${word('yesterday')} ${time}`, late = zh ? '还醒着吗' : 'Still up?';
    await step('it is eleven at night: what I wrote stands with its hour alone, and my agent offers tomorrow', async () => { await me.open('stall'); await me.sees(time); await me.seesNot(yesterday); await me.tap('agent'); await me.sees(word('noon')); await me.sees(word('tomorrowNight')); await me.tap('typing'); });
    await step('I leave the phone as it is; a quarter past twelve the same line says yesterday', async () => { await later(75); await me.sees(yesterday); });
    await step('somebody writes now: that stands with its hour, after it', async () => { await friend('ava').say('stall', late); await me.sees(late); await me.sees(early); });
    await step('what my agent offers has moved with the day', async () => { await me.tap('agent'); await me.sees(word('noonToday')); await me.sees(word('tonight')); await me.seesNot(word('tomorrowNight')); await me.tap('typing'); });
    await step('and in the list last night is yesterday', async () => { await me.home(); const row = await me.page.getByRole('button', { name: new RegExp(`^${word('ava')} `) }).first().innerText(); must(row.includes(word('yesterday')), `The row of Ava says: ${row.replace(/\s+/g, ' ')}`); });
  },
};
