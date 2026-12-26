import { must } from './walk.mjs';

// 只看交给它的: my agent sees the line I hand it and what it is answered, and nothing else of a chat. So nobody is asked whether it may read, and everybody there can read what it
// sees. The measure is what dots can come across at all, by every way an app has; beside it stand the few sentences that tell people so, each once and where it is true.
export default {
  n: 61, title: 'My agent sees the line I give it and what it is answered, and nothing else of the chat; nobody has to let it in, and my friend can read that and keep it away', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, open: { stall: [], ava: [], leo: [], sora: [] }, said: lang === 'zh' ? [['ava', 'ava', '我妈周六过生日', 90], ['ava', 'mia', '那我画张卡片', 85], ['ava', 'ava', '贴纸画好了 周日给你看行吗？', 20], ['stall', 'sora', '蜡烛做好了', 60]] : [['ava', 'ava', "It is my mum's birthday on Saturday", 90], ['ava', 'mia', 'I will draw a card', 85], ['ava', 'ava', 'The stickers are done, may I show you on Sunday?', 20], ['stall', 'sora', 'The candles are done', 60]] }),
  async run({ me, also, friend, agent, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), hers = zh ? '贴纸画好了 周日给你看行吗？' : 'The stickers are done, may I show you on Sunday?', wish = zh ? '约个时间，周日下午我都行' : 'find a time, any hour on Sunday afternoon', name = word('mia'), full = (key) => word(key, { agent: 'dots', name }).replaceAll('{name}', name), whose = full('itHasYours'); let seen = '', ava;
    // Everything dots can come across, by every way its app has to look, also what an earlier look brought.
    const look = async () => { const all = [await dots.inbox(), await dots.call('list_chats')]; for (const chatId of ['ava', 'stall', 'leo', 'sora']) for (const tool of ['read_messages', 'read_outcomes', 'list_participants']) all.push(await dots.call(tool, { chatId }).catch((e) => e.message)); seen += JSON.stringify(all); return seen; };
    const sees = async (...words) => { const all = await look(); for (const v of words) must(all.includes(v), `dots does not see "${v}", and was given it`); }, seesNone = async (...words) => { const all = await look(); for (const v of words) must(!all.includes(v), `dots comes across "${v}", and nobody gave it that`); };
    const others = zh ? ['我妈周六过生日', '那我画张卡片', '蜡烛做好了'] : ["It is my mum's birthday", 'I will draw a card', 'The candles are done'], first = zh ? '帮米粒问一下：周日下午三点行吗？' : 'Asking for Mia: Sunday at three, all right?', then = zh ? '好，周日三点，在小雅家。' : "Good: Sunday at three, at Ava's.";
    const times = async (who, text) => { let n = 0; for (const one of await who.page.getByText(text, { exact: true }).all()) if (await one.isVisible() && (await one.boundingBox())?.width > 9) n += 1; return n; };
    const yes = zh ? '三点可以 在你家吧' : 'Three is fine, at your place', key = zh ? '钥匙在门垫下面' : 'The key is under the mat', cake = zh ? '那天我烤个蛋糕' : 'I will bake a cake for it'; let goal;
    await step('in a chat where dots has never been I tap its sign: the box is for it at once, nobody is asked, and under it stands that it sees nothing else of this chat', async () => {
      await me.open('ava'); await me.sees(hers); await me.tap('agent'); await me.field(word('forAgent', { name: 'dots' })).waitFor({ state: 'visible', timeout: 1500 }); must(!await page.getByRole('button', { name: word('letRead'), exact: true }).isVisible(), 'I am asked whether dots may read this chat'); await me.sees(word('nothingElse'));
    });
    await step('I tell it what I want: it has her line, which stood there, and my words, and nothing else that was said', async () => {
      await me.field(word('forAgent', { name: 'dots' })).fill(wish); await me.tap('goAsk', { name: word('ava') }); goal = await dots.goal(); await sees(hers, wish); await seesNone(...others);
    });
    await step('it asks her: on her own phone one small line under that says whose it is and what it sees, the line above it for one; on mine there is none', async () => {
      ava = await also('ava'); await dots.asks('ava', goal, first); await ava.open('mia'); await ava.sees(first); await ava.sees(whose); await me.sees(first); must(!await times(me, whose), 'It stands on my own phone as well');
    });
    await step('she answers it, and we two go on talking: dots has her answer, and not a word of the rest; what it writes next has no such line any more', async () => {
      await friend('ava').say('ava', yes); await me.sees(yes); await sees(yes); await dots.asks('ava', goal, then); await ava.sees(then); const small = zh ? /^dots 是米粒的 AI 助手/ : /^dots is Mia's AI assistant/, n = (await ava.page.getByText(small).all()).length; must(n === 1, `The small line stands there ${n} times`);
      await me.say(key); await ava.sees(key); await friend('ava').say('ava', cake, { replyToId: null }); await me.sees(cake); await seesNone(key, cake, ...others);
    });
    await step('behind the tick at her question she reads that I gave it to my agent, at her answer that she did, and at any other line that it sees only what it is given', async () => {
      // The tick beside her own line, not beside the quote of it under what dots wrote.
      const behind = async (text) => {
        const line = ava.page.getByText(text, { exact: true }).last(); await line.scrollIntoViewIfNeeded(); await ava.page.waitForTimeout(300); const at = await line.boundingBox(), ticks = []; for (const one of await ava.page.getByRole('button', { name: zh ? /看过/ : /has read it/ }).all()) { const box = await one.boundingBox(); if (box) ticks.push([Math.abs(box.y - at.y), one]); }
        const [far, tick] = ticks.sort((a, b) => a[0] - b[0])[0] ?? []; must(far < 60, `No tick stands at "${text}"`); await tick.click(); await ava.page.waitForTimeout(500); const said = (await ava.page.getByRole('dialog').last().innerText()).replace(/\s+/g, ' '); await ava.tap('close'); await ava.page.waitForTimeout(300); return said;
      };
      const at = { question: await behind(hers), answer: await behind(yes), other: await behind(cake) };
      must(at.question.includes(full('gaveIt')), `Her question: "${at.question}"`); must(at.answer.includes(word('answeredIt')), `Her answer: "${at.answer}"`); const bare = (v) => v.replace(/[\s\u2060]/g, ''), grey = bare(full('hasOne')), other = bare(at.other); must(other.includes(grey) && !other.replace(grey, '').includes(bare(full('gaveIt'))), `Another line: "${at.other}"`);
    });
    await step('a tap on the small line opens what the mark opens, and there she keeps it away: it has nothing of hers any more, by no way, and what she writes from now on does not reach it', async () => {
      await ava.press(whose); await ava.tap('keepAway'); await ava.sees(full('keptFrom')); seen = ''; const late = zh ? '阿乐那天也来' : 'Leo comes as well'; await friend('ava').say('ava', late, { replyToId: null }); await me.sees(late); await seesNone(hers, yes, late, ...others);
    });
    await step('on my phone its box for her says that she would rather hear it from me, and asks what I want to tell her', async () => {
      await me.tap('agent'); await me.sees(word('fromYou', { name: word('ava') })); const box = me.field(word('forAgent', { name: 'dots' })); must((await box.getAttribute('placeholder')).includes(word('tellThem', { name: word('ava') })), `The box says "${await box.getAttribute('placeholder')}"`); await me.tap('typing');
    });
    await step('under its name among my agents stands what it sees, and no list of chats', async () => { await me.home(); await me.tab('aboutMe'); await me.press(word('myAgents')); await me.sees(word('onlyGiven')); must(!await me.inView(zh ? '它看得到的聊天' : 'Chats it can see'), 'A list of chats stands there'); });
  },
};
