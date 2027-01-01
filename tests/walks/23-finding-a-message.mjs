import { must } from './walk.mjs';

export default {
  n: 23, title: 'I look for something said yesterday: the search leads to that very message, and what was taken back is not found', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '摊位号是 12 靠门口' : 'The stall is number 12, by the door', 900], ...Array.from({ length: 90 }, (_, i) => ['stall', ['leo', 'sora', 'ava'][i % 3], lang === 'zh' ? `闲聊 ${i}` : `Chatter ${i}`, 890 - i * 5]), ['ava', 'ava', lang === 'zh' ? '摊位费我先垫了' : 'I paid for the stall', 30]] }),
  async run({ me, friend, step, zh, word }) {
    const what = zh ? '摊位' : 'the stall', theOne = zh ? '摊位号是 12 靠门口' : 'The stall is number 12, by the door', ends = zh ? '闲聊 89' : 'Chatter 89', hit = zh ? '闲聊 79' : 'Chatter 79', next = zh ? '闲聊 78' : 'Chatter 78', look = (name) => me.page.getByRole('searchbox', { name: word(name) });
    const results = () => me.page.getByRole('button', { name: new RegExp(zh ? '摊位(号|费)' : 'The stall is|paid for the stall') });
    await step('from the list: both chats in which it was said come up, with the words', async () => { await look('searchAll').fill(what); for (const until = Date.now() + 4000; await results().count() < 2;) { must(Date.now() < until, `${await results().count()} of 2 messages come up`); await me.page.waitForTimeout(100); } });
    await step('I tap the one from yesterday: I see that very message, not the end of the chat', async () => { await results().filter({ hasText: theOne }).last().click(); await me.sees(theOne); await me.seesNot(ends); });
    await step('in the chat itself: the newest one that fits, then the one before', async () => { await me.tap('info'); await me.page.getByRole('button', { name: word('findHere') }).last().click(); await look('findHere').fill(zh ? '闲聊 7' : 'Chatter 7'); await me.sees(hit); await me.tap('before'); await me.sees(next); });
    await step('what somebody takes back is found no more', async () => { const mine = (await friend('ava').messages('ava')).find((m) => m.senderId === 'ava'); await friend('ava').ask('DELETE', `/api/messages/${mine.id}`); await me.tap('endSearch').catch(() => {}); await me.home(); await look('searchAll').fill(what); await me.page.waitForTimeout(700); must(await results().count() === 1, `${await results().count()} messages come up`); });
  },
};
