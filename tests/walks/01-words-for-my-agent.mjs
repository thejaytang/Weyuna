import { must } from './walk.mjs';

export default {
  n: 1, title: 'What I write for my agent never lands in the chat, however I begin it, and what I say about it does', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['ava', 'ava', lang === 'zh' ? '到哪了' : 'Where are you?', 10]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), others = ['leo', 'sora', 'ava'].map(friend), mine = word('forAgent', { name: 'dots' });
    const bare = zh ? '问一下大家周六几点到' : 'ask everybody when they come on Saturday', comma = zh ? '提醒大家带围巾' : 'remind them to bring a scarf', excuse = zh ? '帮我想个不去的借口' : 'think of an excuse for me not to go';
    const toMyAgent = async (words) => { for (const until = Date.now() + 3000; !(await me.field(mine).inputValue({ timeout: 300 }).catch(() => '')).includes(words);) { must(Date.now() < until, `The box for my agent does not have "${words}"`); await me.page.waitForTimeout(100); } };
    const nobodyHas = async (words) => { for (const f of others) must(!await f.comesAcross(new RegExp(words)), `${f.uid} came across "${words}", which I wrote for my agent`); };
    const sent = async (uid, chat) => (await friend(uid).messages(chat)).filter((m) => m.senderId === 'mia').map((m) => m.text);
    await step('Leo asks me something, and in my box stands a question of my own: that is what I want asked, and theirs comes along only where I ask about it', async () => {
      const hers = zh ? '米粒 你带灯吗？' : 'Mia, do you bring the lamps?', out = me.page.getByRole('button', { name: word('leaveOut'), exact: true }), along = async (words) => { await me.write(words); await me.tap('agent'); await me.page.waitForTimeout(300); const there = await out.isVisible(); await me.tap('typing'); await me.write(''); return there; };
      await me.open('stall'); await others[0].say('stall', hers, { mentions: ['mia'] }); await me.sees(hers);
      must(!await along(zh ? '周六谁带什么？' : 'Who brings what on Saturday?'), 'The question of Leo comes along with mine'); must(await along(zh ? '这是什么意思？' : 'What does this mean?'), 'I ask what Leo means, and it does not come along');
    });
    await step('I write to it as to a friend, without a sign, and press send: the box turns to my agent', async () => { await me.open('stall'); await me.say(zh ? `dots 帮我${bare}` : `dots please ${bare}`); await toMyAgent(bare); must(!(await sent('leo', 'stall')).length, 'The group has it'); await me.tap('askGroup'); must((await dots.goal()).content.text.includes(bare), 'My agent did not get it'); await nobodyHas(bare); });
    await step('with a comma after its name the box turns while I still write; Leo waits for an answer of mine, and with words that ask nothing their line comes along', async () => { await me.write(zh ? `dots，${comma}` : `dots, ${comma}`); await toMyAgent(comma); await me.tap('start'); must((await dots.goal()).content.text.includes(comma), 'My agent did not get it'); await nobodyHas(comma); });
    await step('I begin a third, and am called away: what I write to Ava goes to Ava, and the rest waits', async () => { await me.tap('agent'); await me.field(mine).fill(excuse); await me.open('ava'); await me.say(zh ? '马上到' : 'Nearly there'); await me.page.waitForTimeout(400); must((await sent('ava', 'ava')).join() === (zh ? '马上到' : 'Nearly there'), `Ava has: ${(await sent('ava', 'ava')).join(' / ')}`); await me.open('stall'); await toMyAgent(excuse); await nobodyHas(excuse); });
    await step('I leave it, and write to the group again: that goes to the group, and nothing of the other', async () => { await me.tap('typing'); const about = zh ? 'dots 说周四可以' : 'dots says Thursday is fine'; await me.say(about); await me.page.waitForTimeout(500); must((await sent('leo', 'stall')).join() === about, `The group has: ${(await sent('leo', 'stall')).join(' / ')}`); });
    await step('at the end nobody has come across any of the three', async () => { for (const words of [bare, comma, excuse]) await nobodyHas(words); });
  },
};
