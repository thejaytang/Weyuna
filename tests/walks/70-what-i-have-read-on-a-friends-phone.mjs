import { must } from './walk.mjs';

// On the page with the phones the friends are played, Ava too, but not while I have Ava's phone in my hand. What I have looked at on it is mine to answer, also once I have put it down: nobody
// writes or taps in their name. What I have not looked at they answer by themselves, or whoever never takes that phone would wait for ever.
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(15, 20, 0, 0); return d; }, ASKS = '帮米粒问一下：周四下午三点', PLAN = '周六下午去看贴纸', HERS = '贴纸画好了！', at = ((d) => { d.setDate(d.getDate() + 2); d.setHours(14, 0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); })(tomorrow());

export default {
  n: 70, title: "What I have looked at on Ava's phone waits for me there, a question as well as a plan, and nobody answers in Ava's name; what I have not looked at Ava answers without me", home: ['zh', 'phone'], speaks: 'zh',
  async run({ visitor, step, word }) {
    const open = async () => {
      const v = await visitor({ time: tomorrow() }), { page, mia, quick, soon } = v, lines = async (who) => (await who.page.getByRole('article').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), last = async (who) => (await lines(who)).slice(-3).join(' | ');
      const until = (what, who, done, most) => soon(what, done, most).catch(async (error) => { throw new Error(`${error.message}. There stands: ${await last(who)}`); }), stands = (who, words) => until(`“${words}” does not stand there`, who, async () => (await lines(who)).some((t) => t.includes(words)));
      const take = async (whose) => { await page.getByRole('button', { name: whose, exact: true }).click(); await quick(1); }, yes = (who) => who.page.getByRole('button', { name: word('works'), exact: true }).filter({ visible: true });
      const sayYes = async (who) => { await until('There is nothing to say yes to', who, async () => await yes(who).count() > 0); await page.waitForTimeout(300); await quick(0.5); await yes(who).last().click(); await quick(2); must(!await yes(who).count(), `My yes does not count: ${await last(who)}`); };
      const ask = async () => { await mia.wake('周四下午三点', 'ava'); await stands(mia, ASKS); }, answers = async () => { const all = await lines(mia); return all.slice(all.findLastIndex((t) => t.includes(ASKS)) + 1).filter((t) => !t.includes('AI ·')); }; // without what my agent writes to me
      // A plan that I put up by hand, from the menu of something Ava has said.
      const plan = async () => {
        const about = mia.page.getByRole('article').filter({ hasText: HERS }).last(); await about.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await about.getByText(HERS).tap(); await quick(0.5); await about.getByRole('button', { name: word('more') }).tap(); await quick(0.5); await mia.page.getByRole('menuitem', { name: '约一下' }).tap(); await quick(0.5);
        const sheet = mia.page.getByRole('dialog'); await sheet.getByRole('textbox', { name: '约一下' }).fill(PLAN); await sheet.getByLabel('什么时候？').fill(at); await sheet.getByRole('button', { name: word('send'), exact: true }).tap(); await stands(mia, PLAN);
      };
      const state = async () => (await lines(mia)).findLast((t) => t.includes(PLAN)) ?? 'no plan', agreed = (most) => until('It is not agreed', mia, async () => (await lines(mia)).at(-1).includes(word('agreed')), most);
      return { ...v, until, stands, take, sayYes, ask, answers, plan, state, agreed };
    };
    const v = await open(), { mia, ava, quick } = v;
    await step("my agent asks Ava for me; I take Ava's phone, read the question and put the phone down: half a minute later nobody has answered it", async () => { await mia.open('ava'); await v.ask(); await v.take('小雅'); await ava.open('mia'); await v.stands(ava, ASKS); await quick(1); await v.take('米粒'); await quick(30); const more = await v.answers(); must(!more.length, `In Ava's name stands: ${more.join(' | ')}`); });
    await step("I take Ava's phone again and answer it there: my agent has the answer and brings me the card, and with my yes it is agreed", async () => { await v.take('小雅'); await ava.say('可以呀'); await v.take('米粒'); await v.sayYes(mia); await v.agreed(); });
    await step("I put up a plan by hand; on Ava's phone I look at it and tap nothing: half a minute later it still waits for Ava", async () => { await v.plan(); await v.take('小雅'); await v.stands(ava, PLAN); await quick(1); await v.take('米粒'); await quick(30); must(/小雅点头/.test(await v.state()), `Without my tap the plan says: ${await v.state()}`); });
    await step("with my tap on Ava's phone it is agreed", async () => { await v.take('小雅'); await v.sayYes(ava); await v.take('米粒'); await v.agreed(); });
    await v.leave();
    await step("on a fresh page I never take Ava's phone: Ava answers my agent without me, and says yes to my plan without me", async () => { const w = await open(); await w.mia.open('ava'); await w.ask(); await w.until('Ava does not answer', w.mia, async () => (await w.answers()).length > 0); await w.plan(); await w.agreed(30); await w.leave(); });
  },
};
