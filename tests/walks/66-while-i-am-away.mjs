import { must } from './walk.mjs';

// While I am away my AI may answer for me, and for that it gets the one line that asks me. Whoever writes to me has to know that before they send, so it stands under their field, and where
// it does not stand nothing goes: in a chat of two what asks nothing, in the group what does not name me. The measure is what my agent comes across.
export default {
  n: 66, title: 'While I am away my AI gets the one line that asks me, and answers first; whoever writes it reads that under their field before they send, and with the switch off neither happens', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['ava', 'ava', lang === 'zh' ? '今天好热' : 'So hot today', 90], ['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, also, server, friend, agent, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), name = word('mia'), row = word('whoAnswers', { name }).replaceAll('{name}', name), [home, when, bring, lamp, later] = zh ? ['我到家了', '周六几点集合？', '周六你带桌布吗？', '灯谁带呀', '那几点结束？'] : ['Home now', 'What time do we meet on Saturday?', 'Do you bring the tablecloth on Saturday?', 'Who brings the lamp?', 'And when does it end?']; let ava, seen = '';
    const comesAcross = async (words) => { for (const [tool, args] of [['check_inbox'], ['list_chats'], ...['ava', 'stall'].flatMap((chatId) => [['read_messages', { chatId }], ['read_outcomes', { chatId }]])]) seen += JSON.stringify(await dots.call(tool, args).catch((e) => e.message)); return seen.includes(words); };
    const gets = async (...words) => { for (const until = Date.now() + 4000; ;) { const not = []; for (const v of words) if (!await comesAcross(v)) not.push(v); if (!not.length) return; must(Date.now() < until, `dots does not have "${not.join('", "')}"`); await ava.page.waitForTimeout(300); } }, getsNone = async (...words) => { await ava.page.waitForTimeout(600); for (const v of words) must(!await comesAcross(v), `dots comes across "${v}"`); };
    const away = async () => { await page.goto('about:blank'); await ava.page.waitForTimeout(800); }, back = async () => { await page.goto(server.base); await page.getByRole('button', { name: new RegExp(`^${word('chats')}($|,)`) }).first().waitFor({ state: 'visible' }); };
    // On a phone the row comes with the keyboard, at a computer with the first letter.
    const begins = async (letters = zh ? '周' : 'O') => { await ava.write(''); if (me.phone) await ava.field().tap(); else await ava.write(letters); await ava.page.waitForTimeout(400); }, stands = () => ava.page.getByText(row, { exact: true }).last().isVisible();
    const mine = async () => { await me.home(); await me.tab('aboutMe'); await page.getByRole('link', { name: new RegExp(`^${word('myAgents')}`) }).click(); };
    await step('under the name of my agent stands a switch, and which line of whoever asks me goes to it', async () => { await mine(); must(await page.getByRole('switch', { name: word('mayAnswer') }).isChecked(), 'It is off'); await me.sees(word('oneGoes', { agent: 'dots' })); });
    await step('Ava begins to write to me: before anything is sent it stands under their field who answers first while I am away', async () => { ava = await also('ava'); await ava.open('mia'); await begins(); must(await stands(), `"${row}" does not stand there`); });
    await step('I go away. What Ava writes that asks nothing stays between us; the question goes to my agent, that one line and no other', async () => { await away(); await ava.say(home); await getsNone(home); await ava.say(when); await gets(when); await getsNone(home, zh ? '今天好热' : 'So hot today', zh ? '蜡烛做好了' : 'The candles are done'); });
    await step('it answers first, and Ava reads that it is the AI', async () => { const answer = zh ? '米粒现在不在，看到了会回你' : 'Mia is away and will answer you later', ask = (await friend('ava').messages('ava')).findLast((m) => m.text === when); await dots.call('send_message', { chatId: 'ava', text: answer, replyToId: ask.id }); await ava.sees(answer); });
    await step('in the group it comes only with my name in the field: who does not name me is not heard, and who does is', async () => {
      await ava.open('stall'); await begins(); must(!await stands(), 'It stands there before anybody named me'); await ava.say(lamp); await getsNone(lamp);
      await ava.write(''); await ava.field().pressSequentially(`@${zh ? '米' : 'Mi'}`); await ava.page.getByRole('option', { name: new RegExp(name) }).first().click(); await ava.page.waitForTimeout(400); must(await stands(), `With my name in the field "${row}" does not stand there`); await ava.field().pressSequentially(` ${bring}`); await ava.tap('send'); await gets(bring); await getsNone(lamp);
    });
    await step("I come back and turn it off: on Ava's phone the line goes at once, and what they ask me while I am away again stays between us", async () => {
      await back(); await mine(); await page.getByRole('switch', { name: word('mayAnswer') }).click(); await ava.open('mia'); await begins(); must(!await stands(), 'It still stands there'); await away(); await ava.say(later); await getsNone(later);
    });
  },
};
