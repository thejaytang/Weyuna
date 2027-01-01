import { must } from './walk.mjs';

// A plan that I put up by hand is mine to move. A newcomer of 1 January sent one that had no time, and had one that said Friday for ever, because Leo could not on Friday.
const at = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 30, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
export default {
  n: 71, title: 'I put up a plan by hand: it goes only with a time, and says whom it waits for and no yes that I have not given; when Leo cannot then, I give another time from the card itself, and that one takes its place', home: ['zh', 'phone'],
  evening: (lang) => ({ said: (lang === 'zh' ? ['箱子用完还你 哪天在家', '出摊那天能借下你那个大箱子吗'] : ['When are you in? I bring the box back after it', 'Could I borrow your big box for the stall?']).map((text, i) => ['leo', 'leo', text, 30 - i]) }),
  async run({ me, friend, step, zh, word }) {
    const leo = friend('leo'), name = word('leo'), { page } = me, [asked, what, back, more] = zh ? ['出摊那天能借下你那个大箱子吗', '把大箱子拿给阿乐', '箱子用完还你 哪天在家', '阿乐来还箱子'] : ['Could I borrow your big box for the stall?', 'Hand Leo the big box', 'When are you in? I bring the box back after it', 'Leo brings the box back'];
    const sheet = page.getByRole('dialog').last(), words = sheet.getByRole('textbox', { name: word('plan'), exact: true }), when = sheet.getByLabel(word('planWhen')), go = sheet.getByRole('button', { name: word('send'), exact: true }), cards = (text) => page.getByRole('article').filter({ hasText: text }), says = async (text) => (await cards(text).last().innerText()).replace(/\s+/g, ' ');
    const answers = async (action, text) => { const o = (await leo.results()).findLast((v) => v.status === 'proposed'); await leo.ask('PATCH', `/api/conversations/leo/outcomes/${o.id}`, { action, ...(text && { text }) }); return o; };
    await step('from what Leo wrote I make a plan: what it is about I say myself, for their sentence is no name for it, and it does not go before it has a time', async () => {
      await me.open('leo'); await me.menu(asked, 'plan'); await words.waitFor(); must(!await words.inputValue(), `There stands: ${await words.inputValue()}`); await words.fill(what);
      must(await go.isDisabled(), 'It goes without a time'); await when.fill(at(2, 19)); must(await go.isEnabled(), 'With a time it does not go either'); await me.tap('send'); await me.sees(what);
    });
    await step('it says that it waits for Leo, and nothing of a yes that I have not given', async () => { await me.sees(word('waitsFor', { name })); const now = await says(what); must(!now.includes(word('youSaid')), `The card says: ${now}`); });
    await step('Leo cannot then: the card says so and has the one word that is mine; opened it has that and calling it off', async () => {
      await answers('decline', zh ? '晚上娜娜生日呀 换一天？' : "It's Nana's birthday that evening, another day?"); await me.sees(word('wantsOther', { name })); must(await cards(what).last().getByRole('button', { name: word('another'), exact: true }).isVisible(), `On the card stands no "${word('another')}": ${await says(what)}`);
      await me.press(what); for (const key of ['another', 'callOff']) must(await sheet.getByRole('button', { name: word(key), exact: true }).isVisible(), `Opened it has no "${word(key)}": ${(await sheet.innerText()).replace(/\s+/g, ' ')}`); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    });
    await step('I tap it: my words are still there, the time is to be given, and what I send takes the place of the first', async () => {
      await me.tap('another'); await words.waitFor(); must(await words.inputValue() === what, `There stands: ${await words.inputValue()}`); must(!await when.inputValue(), `The time says: ${await when.inputValue()}`); must(await go.isDisabled(), 'It goes without a new time'); await when.fill(at(3, 18)); await me.tap('send');
      await me.seesNot(word('wantsOther', { name })); await me.sees(word('waitsFor', { name })); must(await cards(what).count() === 1, `${await cards(what).count()} cards stand there`); const open = (await leo.results()).filter((o) => o.status === 'proposed'); must(open.length === 1 && open[0].may.includes('confirm') && new Date(open[0].due).getTime() === new Date(at(3, 18)).getTime(), `Leo has: ${open.map((o) => `${o.text} ${o.due}`).join(' | ')}`);
    });
    await step('Leo says yes, and it is agreed for the new time on my phone', async () => { await answers('confirm'); await me.sees(word('agreed')); });
    await step('another plan, for tomorrow, says its date; Leo cannot come, and I call it off from the opened card: it is struck through', async () => {
      await me.menu(back, 'plan'); await words.waitFor(); await words.fill(more); await when.fill(at(1, 10)); await me.tap('send'); await me.sees(more); const tomorrow = `${zh ? '明天 ' : 'Tomorrow, '}${new Date(at(1, 10)).toLocaleDateString(zh ? 'zh-CN' : 'en', { month: 'long', day: 'numeric' })}`; must((await says(more)).includes(tomorrow), `The card says: ${await says(more)}, and not ${tomorrow}`); await answers('decline'); await me.sees(word('wantsOther', { name })); await me.press(more); await me.tap('callOff'); await me.tap('callOff'); await me.sees(word('youCalledOff')); must(await cards(more).last().getByText(more, { exact: true }).evaluate((e) => { for (let it = e; it; it = it.parentElement) if (getComputedStyle(it).textDecorationLine.includes('line-through')) return true; return false; }), 'What is off looks like what is on'); must(!(await leo.results()).some((o) => o.text === more && o.may?.includes('confirm')), 'Leo is still asked');
    });
  },
};
