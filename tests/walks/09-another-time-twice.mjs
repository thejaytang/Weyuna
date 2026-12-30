import { must, thursday } from './walk.mjs';

export default {
  n: 9, title: 'Another time, twice: who had said yes is asked again, and nobody has agreed to what they did not see', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '试摆什么时候' : 'When is the try-out?', 25]] }),
  async run({ me, friend, agent, also, step, zh, word }) {
    const dots = agent('mia/dots'), all = ['leo', 'sora', 'ava'], plans = zh ? ['周四晚上六点试摆', '周四晚上七点试摆', '周四晚上八点试摆'] : ['Try-out on Thursday at six', 'Try-out on Thursday at seven', 'Try-out on Thursday at eight'], hours = [18, 19, 20];
    const buying = zh ? '后天 10:00 去进货' : 'Buying the things at 10:00', wish = zh ? '后天我要上课，下周再去吧' : 'I have a class that day, next week then'; let its; const propose = (i, more = {}) => dots.call('propose_outcome', { chatId: 'stall', text: plans[i], sourceId: its, due: thursday(hours[i]), people: all, ...more }); // under the question it asked them
    const asked = async (uid, text) => (await friend(uid).results()).find((o) => o.text === text);
    const other = async (uid, text, wish) => { const o = await asked(uid, text); await friend(uid).ask('PATCH', `/api/conversations/stall/outcomes/${o.id}`, { action: 'decline', text: wish }); };
    await step('I ask my agent for a time; it comes back with one and says the day, I send it', async () => { await me.open('stall'); await me.wake(zh ? '约个大家都行的时间试摆' : 'Find a time for the try-out that suits us all'); its = (await dots.asks('stall', await dots.goal(), zh ? '帮米粒问一下：周四晚上六点试摆，行吗？' : 'Asking for Mia: the try-out on Thursday at six, all right?')).message.id; await propose(0); await me.sees(plans[0]); await me.sees(zh ? /明天|\d+月\d+日/ : /Tomorrow|[A-Z][a-z]{2} \d{1,2}/); await me.tap('works'); await me.page.waitForTimeout(500); });
    await step('Leo says yes, Sora wants another time and says which', async () => { await friend('leo').answer(); await other('sora', plans[0], zh ? '七点行吗，六点我还没下班' : 'At seven? I am still at work at six'); await me.sees(zh ? '七点行吗' : 'At seven?'); });
    await step('my agent comes back with seven, to me first', async () => { await dots.hears('sora'); await propose(1); await me.sees(plans[1]); must(!await asked('leo', plans[1]), 'Leo has the new time before I sent it'); });
    await step('I send it, and Leo is asked again although they had said yes to six', async () => { await me.tap('works'); await me.page.waitForTimeout(500); const o = await asked('leo', plans[1]); must(o, 'Leo did not get the new time'); must(!o.confirmedBy.includes('leo'), 'Leo stands as having agreed to a time they were never asked about'); });
    await step('this time I want another time myself, and say eight', async () => { for (const uid of ['leo', 'sora']) await friend(uid).answer(); await me.press(plans[1]); await me.seesNot(zh ? '看得到这张卡片' : 'can see this card'); await me.tap('another'); await me.field(word('when')).fill(zh ? '八点吧，我七点还有事' : 'Eight, I have something at seven'); await me.tap('tellIt'); });
    await step('eight: nobody counts as agreed until they say so, then all have', async () => { await dots.goal(); await propose(2); await me.sees(plans[2]); await me.tap('works'); await me.page.waitForTimeout(500); for (const uid of all) { const o = await asked(uid, plans[2]); must(o && !o.confirmedBy.includes(uid), `${uid} was not asked about eight`); } for (const uid of all) await friend(uid).answer(); await me.sees(word('agreed')); });
    await step('Leo puts one up by hand and I want another day: what I write at the sheet, which names it and says nothing else, goes to my agent alone', async () => {
      const { id: sourceId } = await friend('leo').say('stall', zh ? '哪天去进货？' : 'When do we buy the things?'); await friend('leo').ask('POST', '/api/conversations/stall/outcomes', { text: buying, due: new Date(Date.now() + 2 * 864e5).toISOString(), sourceId, people: ['mia', 'sora', 'ava'] });
      await me.sees(buying); await me.tap('another'); const sheet = me.page.getByRole('dialog'); await sheet.waitFor(); const says = (await sheet.innerText()).replace(/\s+/g, ' ').trim(), should = [word('when'), '@dots', word('withoutMe'), word('tellIt')].join(' '); must(says === should, `The sheet says "${says}", and not "${should}"`);
      await me.field(word('when')).fill(wish); await me.tap('tellIt'); await dots.gets('my wish', (w) => JSON.stringify(w).includes(wish)); for (const uid of all) must(!(await friend(uid).messages('stall')).some((m) => m.text.includes(wish)), `${uid} reads what I told my agent alone`);
    });
    await step('Ava has no agent: at the same card the sheet names none, the button says that the words go to the group, and there they stand', async () => {
      const ava = await also('ava'), hers = zh ? '后天我上班，周日行吗' : 'I work that day, would Sunday do?'; await ava.open('stall'); await ava.sees(buying); await ava.tap('another'); const sheet = ava.page.getByRole('dialog'); await sheet.waitFor(); const says = (await sheet.innerText()).replace(/\s+/g, ' ').trim(), should = [word('when'), word('withoutMe'), word('toGroup')].join(' '); must(says === should, `The sheet says "${says}", and not "${should}"`);
      await ava.field(word('when')).fill(hers); await ava.tap('toGroup'); await me.sees(hers); must((await friend('leo').messages('stall')).some((m) => m.text === hers), 'Leo does not read it');
    });
  },
};
