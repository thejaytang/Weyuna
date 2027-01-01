import { must } from './walk.mjs';

// 只看交给它的: my agent sees the line I hand it and what it is answered, and nothing else of a chat. So nobody is asked whether it may read. The measure is what dots can come across at all, by every
// way an app has. The app does not explain that in the chat or under the name of my agent (the owner, 30 December 2026): whoever wants to know reads it behind the mark.
export default {
  n: 61, title: 'My agent sees the line I give it and what it is answered, and nothing else of the chat; nobody has to let it in, nothing in the chat explains it, and my friend reads it behind the mark and keeps it away there', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, open: { stall: [], ava: [], leo: [], sora: [] }, said: lang === 'zh' ? [['ava', 'ava', '我妈周六过生日', 90], ['ava', 'mia', '那我画张卡片', 85], ['ava', 'ava', '贴纸画好了 周日给你看行吗？', 20], ['stall', 'sora', '蜡烛做好了', 60]] : [['ava', 'ava', "It is my mum's birthday on Saturday", 90], ['ava', 'mia', 'I will draw a card', 85], ['ava', 'ava', 'The stickers are done, may I show you on Sunday?', 20], ['stall', 'sora', 'The candles are done', 60]] }),
  async run({ me, also, friend, agent, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), hers = zh ? '贴纸画好了 周日给你看行吗？' : 'The stickers are done, may I show you on Sunday?', wish = zh ? '约个时间，周日下午我都行' : 'find a time, any hour on Sunday afternoon', name = word('mia'), full = (key) => word(key, { agent: 'dots', name }).replaceAll('{name}', name), mark = 'AI · dots'; let seen = '', ava;
    // Everything dots can come across, by every way its app has to look, also what an earlier look brought.
    const look = async () => { const all = [await dots.inbox(), await dots.call('list_chats')]; for (const chatId of ['ava', 'stall', 'leo', 'sora']) for (const tool of ['read_messages', 'read_outcomes', 'list_participants']) all.push(await dots.call(tool, { chatId }).catch((e) => e.message)); seen += JSON.stringify(all); return seen; };
    const sees = async (...words) => { const all = await look(); for (const v of words) must(all.includes(v), `dots does not see "${v}", and was given it`); }, seesNone = async (...words) => { const all = await look(); for (const v of words) must(!all.includes(v), `dots comes across "${v}", and nobody gave it that`); };
    const others = zh ? ['我妈周六过生日', '那我画张卡片', '蜡烛做好了'] : ["It is my mum's birthday", 'I will draw a card', 'The candles are done'], first = zh ? '帮米粒问一下：周日下午三点行吗？' : 'Asking for Mia: Sunday at three, all right?', then = zh ? '好，周日三点，在小雅家。' : "Good: Sunday at three, at Ava's.";
    // What dots writes stands there with its mark and nothing under it but the line of hers that it answers, and nowhere in view does the chat say whose it is or what it sees.
    const plain = async (who, text) => {
      await who.sees(text); await who.page.waitForTimeout(300); const under = await who.under(text); must(!under || under.replace(/^\S{1,8}[:：]\s?/, '') === hers, `Under "${text}" stands "${under}"`); must(await who.page.getByRole('article').filter({ hasText: text }).last().getByText(mark, { exact: true }).isVisible(), `"${text}" stands there without its mark`);
      must(!await who.inView(zh ? /AI 助手|只看得到|看不到/ : /AI assistant|sees only|cannot see/i), 'The chat explains whose agent it is, or what it sees');
    };
    const yes = zh ? '三点可以 在你家吧' : 'Three is fine, at your place', key = zh ? '钥匙在门垫下面' : 'The key is under the mat', cake = zh ? '那天我烤个蛋糕' : 'I will bake a cake for it'; let goal;
    await step('in a chat where dots has never been I tap its sign: the box is for it at once, nobody is asked, her line comes along with two things ready-made, and no sentence says what it sees', async () => {
      await me.open('ava'); await me.sees(hers); await me.tap('agent'); await me.field(word('forAgent', { name: 'dots' })).waitFor({ state: 'visible', timeout: 1500 }); must(!await page.getByRole('button', { name: word('letRead'), exact: true }).isVisible(), 'I am asked whether dots may read this chat'); const box = (await page.getByRole('group', { name: word('forAgent', { name: 'dots' }), exact: true }).innerText()).replace(/\s+/g, ' ').trim(), all = `@dots ${word('ava')}${zh ? '：' : ': '}${hers} ${word('helpReply')} ${word('whatMeans')}`; must(box === all, `At the box stands "${box}", and not "${all}"`);
    });
    await step('I tell it what I want: it has her line, which stood there, and my words, and nothing else that was said', async () => {
      await me.field(word('forAgent', { name: 'dots' })).fill(wish); await me.tap('goAsk', { name: word('ava') }); goal = await dots.goal(); await sees(hers, wish); await seesNone(...others);
    });
    await step('it asks her: on her phone and on mine nothing stands under that, and a tap on its mark tells her whose it is and what it sees', async () => {
      ava = await also('ava'); await dots.asks('ava', goal, first); await ava.open('mia'); await plain(ava, first); await plain(me, first); await ava.press(mark); await ava.sees(full('whoseAgent')); await ava.sees(word('seesGiven')); await ava.tap('close');
    });
    await step('she answers it, and we two go on talking: dots has her answer, and not a word of the rest; and nothing stands under what it writes next', async () => {
      await friend('ava').say('ava', yes); await me.sees(yes); await sees(yes); await dots.asks('ava', goal, then); for (const who of [ava, me]) await plain(who, then);
      await me.say(key); await ava.sees(key); await friend('ava').say('ava', cake, { replyToId: null }); await me.sees(cake); await seesNone(key, cake, ...others);
    });
    await step('behind the tick at her question she reads that I gave it to my agent, at her answer that she did, and at any other line that it sees only what it is given', async () => {
      const at = { question: await ava.behind(hers), answer: await ava.behind(yes), other: await ava.behind(cake) };
      must(at.question.includes(full('gaveIt')), `Her question: "${at.question}"`); must(at.answer.includes(word('answeredIt')), `Her answer: "${at.answer}"`); const bare = (v) => v.replace(/[\s\u2060]/g, ''), grey = bare(full('hasOne')), other = bare(at.other); must(other.includes(grey) && !other.replace(grey, '').includes(bare(full('gaveIt'))), `Another line: "${at.other}"`);
    });
    await step('behind the mark she keeps it away: it has nothing of hers any more, by no way, and what she writes from now on does not reach it', async () => {
      await ava.press(mark); await ava.tap('keepAway'); await ava.sees(full('keptFrom')); seen = ''; const late = zh ? '阿乐那天也来' : 'Leo comes as well'; await friend('ava').say('ava', late, { replyToId: null }); await me.sees(late); await seesNone(hers, yes, late, ...others);
    });
    await step('on my phone its box for her says that it cannot reach her, and nothing that she has not said, and asks what I want to tell her', async () => {
      await me.tap('agent'); const box = me.field(word('forAgent', { name: 'dots' })); await box.waitFor(); await me.page.waitForTimeout(200); const at = (await me.page.getByRole('group', { name: word('forAgent', { name: 'dots' }), exact: true }).innerText()).replace(/\s+/g, ' '); must(at.includes(word('cannotReach', { agent: 'dots', name: word('ava') })), `At the box stands: ${at}`); must((await box.getAttribute('placeholder')).includes(word('tellThem', { name: word('ava') })), `The box says "${await box.getAttribute('placeholder')}"`); await me.tap('typing');
    });
    await step('under its name among my agents stand the switch, what it may say and what it wrote, with no sentence between them or anywhere on the page, and no list of chats', async () => {
      await me.home(); await me.tab('aboutMe'); await me.press(word('myAgents')); await me.sees(word('wroteLately')); const all = await me.screen(), row = ['mayAnswer', 'maySay', 'wroteLately'].map((key) => word(key)).join(' '); must(all.includes(row), `The page has more than "${row}": ${all}`);
      const tells = await page.getByRole('paragraph').filter({ visible: true }).allInnerTexts(); must(!tells.length, `The page explains: "${tells.join(' | ')}"`); must(!await me.inView(zh ? '它看得到的聊天' : 'Chats it can see'), 'A list of chats stands there');
    });
  },
};
