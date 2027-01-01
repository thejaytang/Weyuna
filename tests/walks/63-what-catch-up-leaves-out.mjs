import { must } from './walk.mjs';

// Catch up gives my agent what it counts. Two kinds of lines it leaves out: what sounds like a confidence, and what somebody wrote who keeps my agent away. I would otherwise think that
// its note is all there was. So the note says how many it was not given, and leads there; whose they were and why it does not say, since that is theirs.
export default {
  n: 63, title: 'Catch up leaves out a confidence and what a friend wrote who keeps my agent away: its note says how many, not whose, and a tap leads me there', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'mia/dots', lang === 'zh' ? '帮米粒问一下：周六谁有空？' : 'Asking for Mia: who is free on Saturday?', 120], ['stall', 'mia', lang === 'zh' ? '我先去上课了' : 'Off to class', 90], ['sora', 'sora', lang === 'zh' ? '睡了吗' : 'Asleep?', 50]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), all = ['leo', 'sora', 'ava'].map(friend), [leo, sora, ava] = all, { page } = me; let seen = '';
    const comesAcross = async (words) => { for (const [tool, args] of [['check_inbox'], ['list_chats'], ['read_messages', { chatId: 'stall', limit: 100 }], ['read_outcomes', { chatId: 'stall' }]]) seen += JSON.stringify(await dots.call(tool, args).catch((e) => e.message)); return seen.includes(words); };
    const spot = zh ? '摊位在门口左边第二个' : 'Our spot is the second on the left', secret = zh ? '我跟他分手了 别跟别人说' : 'We broke up, please do not tell anybody', late = zh ? '我周六要晚点到' : 'I come late on Saturday', idle = (i) => (zh ? `闲聊 ${i}` : `Chatter ${i}`), gist = zh ? '摊位在门口左边第二个。别的都是闲聊。' : 'The spot is the second on the left. The rest was chatter.', nothing = zh ? '没什么新的。' : 'Nothing new.';
    const leftOut = () => page.getByText(zh ? /条没给它看/ : /not given to it/), out = async () => { await me.open('sora'); await page.waitForTimeout(300); };
    const catches = async (count, text) => { await me.open('stall'); await me.tap('catchUp', { count }); const goal = await dots.goal(); await dots.call('send_message', { chatId: 'stall', text, replyToId: goal.id }); await me.sees(text); };
    await step('Ava keeps my agent away. I am elsewhere while they write, twenty-two lines, one of them from Ava and one that is not for others; my agent catches me up, and has neither of the two', async () => {
      await ava.ask('POST', '/api/blocks', { uid: 'mia/dots' }); await me.open('stall'); await out(); await leo.say('stall', spot); await sora.say('stall', secret); for (let i = 1; i < 20; i += 1) { await all[i % 2].say('stall', idle(i)); if (i === 11) await ava.say('stall', late); } await page.waitForTimeout(500);
      await catches(22, gist); for (const v of [spot, idle(5), idle(19)]) must(await comesAcross(v), `dots was not given "${v}", which Catch up counts`); for (const v of [secret, late]) must(!await comesAcross(v), `dots comes across "${v}"`);
    });
    await step('under its note stands that two were not given to it, and neither whose they were nor why; what it told me nobody else can read', async () => {
      await me.sees(word('leftOut', { count: 2 })); const row = (await leftOut().last().innerText()).replace(/\s+/g, ' ').trim(); must(row.length < 60 && ![...['ava', 'sora', 'leo'].map((v) => word(v)), ...(zh ? ['私', '不让'] : ['private', 'away'])].some((v) => row.includes(v)), `It says "${row}"`); for (const f of all) must(!await f.comesAcross(gist), `${f.uid} can read what my agent told me`);
    });
    await step('a tap leads to the first of them, which had scrolled away', async () => { must(!await me.inView(secret), 'It is in view already'); const read = page.getByRole('button', { name: new RegExp(word('readMyself')) }).last(); await me.look(); await (me.phone ? read.tap() : read.click()); await me.sees(secret); must(!await me.inView(late), 'It leads to the last of them, or to both'); });
    await step('the next time it is given all there is, and nothing of that kind stands under its note', async () => { const before = await leftOut().count(); await out(); for (let i = 30; i < 46; i += 1) await all[i % 2].say('stall', idle(i)); await page.waitForTimeout(500); await catches(16, nothing); await page.waitForTimeout(400); must(await leftOut().count() <= before, 'It says that something was left out, and nothing was'); });
    await step('sixteen more, and I answer them myself: nothing is left to catch up on, not in the chat and not at the box for my agent', async () => {
      await out(); for (let i = 50; i < 66; i += 1) await all[i % 2].say('stall', idle(i)); await page.waitForTimeout(500); await me.open('stall'); const offer = page.getByRole('button', { name: zh ? /^跟上/ : /^Catch up/ }).filter({ visible: true }); await offer.first().waitFor({ timeout: 4000 }); await me.say(zh ? '我都看了 没问题' : 'Read it all, fine with me'); await page.waitForTimeout(400); must(!await offer.count(), 'I have answered, and it is still offered');
      await me.tap('agent'); await page.waitForTimeout(400); must(!await offer.count(), 'At the box for my agent it is still offered'); await me.tap('typing');
    });
  },
};
