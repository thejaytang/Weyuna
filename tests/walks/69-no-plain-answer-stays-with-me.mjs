import { must } from './walk.mjs';

// The other side of walk 60: my agent asks a friend, and what they write and is no plain answer has gone to nobody but me. So my card has to say where an answer waits. It asks about a line that has the trace of one, it goes on
// waiting where they only chat, it never calls somebody silent who has written, and it says so where they kept a line from my agent.
export default {
  n: 69, title: 'My agent asks a friend, and what they write that is no plain answer stays with me: my card asks me about a line that may be one, and says when they answered me alone', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['ava', 'ava', lang === 'zh' ? '贴纸画好了！' : 'The stickers are done!', 60], ['leo', 'leo', lang === 'zh' ? '灯修好了' : 'The lamp works again', 50], ['sora', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 40]] }),
  async run({ me, also, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), filled = (key, uid) => word(key, { agent: 'dots', name: word(uid) }); let seen = '';
    const look = async () => { const all = [await dots.inbox(), await dots.call('list_chats')]; for (const chatId of ['ava', 'leo', 'sora']) for (const tool of ['read_messages', 'read_outcomes']) all.push(await dots.call(tool, { chatId }).catch((e) => e.message)); seen += JSON.stringify(all); return seen; };
    const has = async (words) => must((await look()).includes(words), `dots does not have "${words}"`), hasNot = async (...words) => { await me.page.waitForTimeout(500); const all = await look(); for (const v of words) must(!all.includes(v), `dots comes across "${v}", and nobody gave it that`); };
    // I have dots ask one of them something, and it does.
    const asks = async (uid, wish, text) => { await me.open(uid); await me.wake(wish, uid); const goal = await dots.goal(); await dots.asks(uid, goal, text); await me.sees(text); await waits(uid); }, offers = () => me.page.getByRole('button', { name: word('showIt'), exact: true }).filter({ visible: true }).count();
    const waits = async (uid) => { must(!await offers(), 'My card wants to show dots a line'); for (const key of ['keptAnswer', 'notSeen']) must(!await me.inView(filled(key, uid)), `My card says "${filled(key, uid)}"`); }; // it goes on waiting, and says no more than before
    await step('dots asks Ava for me. They write about something else: dots has nothing of it, and my card goes on waiting', async () => {
      await asks('ava', zh ? '问问小雅周日行不行' : 'Ask Ava whether Sunday works', zh ? '帮米粒问一下：周日下午，行吗？' : 'Asking for Mia: Sunday afternoon, all right?'); const bakery = zh ? '上次那家面包店周末开门吗' : 'Is that bakery open at weekends?'; await friend('ava').say('ava', bakery, { replyToId: null }); await me.sees(bakery); await hasNot(bakery); await waits('ava');
    });
    await step('they answer me alone, with a tap on the ×: my card says that they have, and that dots was not given it', async () => {
      const ava = await also('ava'), hers = zh ? '周日可以' : 'Sunday works'; await ava.open('mia'); await ava.write(hers); await ava.sees(word('alsoToAI', { name: word('mia') })); await ava.tap('notToIt', { name: word('mia') }); await ava.tap('send'); await me.sees(hers); await me.sees(filled('keptAnswer', 'ava')); must(!await offers(), 'My card offers a line they kept from dots'); await hasNot(hers);
    });
    const maybe = zh ? '周日我妈要来' : 'Mum is coming on Sunday';
    await step('Leo writes a line with a day in it that is no answer as it stands: my card shows it to me and asks, and dots has it only once I tap, that one line and no other', async () => {
      await asks('leo', zh ? '问问阿乐周日行不行' : 'Ask Leo whether Sunday works', zh ? '帮米粒问一下：周日下午三点，行吗？' : 'Asking for Mia: Sunday at three, all right?'); const tired = zh ? '今天好累' : 'So tired today'; await friend('leo').say('leo', tired, { replyToId: null }); await friend('leo').say('leo', maybe, { replyToId: null });
      await me.sees(word('wroteUnseen', { name: word('leo'), text: maybe })); await hasNot(maybe, tired); await me.tap('showIt'); await me.page.waitForTimeout(400); await has(maybe); await hasNot(tired); must(!await offers(), 'My card still asks about it');
    });
    await step("behind the tick at that line Leo reads that I gave it to my AI", async () => { const leo = await also('leo'); await leo.open('mia'); const said = await leo.behind(maybe), gave = word('gaveIt', { name: word('mia') }); must(said.replace(/[\s\u2060]/g, '').includes(gave.replace(/\s/g, '')), `Behind the tick stands "${said}"`); });
    await step('Sora writes what nobody can place: my card never says that they have not answered, it says that dots has not seen it; I pick the line, and dots has that one', async () => {
      await asks('sora', zh ? '问问苏苏周日在哪见' : 'Ask Sora where to meet on Sunday', zh ? '帮米粒问一下：周日下午三点见，行吗？' : 'Asking for Mia: Sunday at three, all right?'); const [hello, place] = zh ? ['哈哈哈', '老地方'] : ['haha', 'The old place']; await friend('sora').say('sora', hello, { replyToId: null }); await me.sees(hello); await me.page.waitForTimeout(400); await waits('sora');
      await friend('sora').say('sora', place, { replyToId: null }); await me.sees(filled('notSeen', 'sora')); await hasNot(place, hello); await me.tap('pickLine'); await me.sees(filled('whichLine', 'sora')); const rows = me.page.getByRole('dialog').getByRole('button', { name: place }); must(await rows.count() === 1 && !await me.page.getByRole('dialog').getByRole('button', { name: hello, exact: true }).count(), 'The sheet does not list just the line nobody can place'); await rows.first()[me.phone ? 'tap' : 'click'](); await me.page.waitForTimeout(500); await has(place); await hasNot(hello);
    });
  },
};
