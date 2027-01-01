import { must } from './walk.mjs'; import { calls, loud } from './21-a-call-of-two.mjs';

export default {
  n: 22, title: 'A call in the group: Ava comes in later, Leo goes, and those who are left go on hearing each other', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '说两句？' : 'Quick call?', 5]] }),
  async run({ me, also, step, word }) {
    const leo = await also('leo'), ava = await also('ava'), RUNS = /^\d\d:\d[1-9]$/; await me.open('stall');
    await step('I call the group, and Leo picks up', async () => { await calls(me, 'voiceCall'); await leo.tap('pickUp'); await me.sees(RUNS, 9000); await leo.sees(RUNS); });
    await step('Ava was away from it when it rang, sees that we are talking, and joins', async () => { await ava.page.getByRole('button', { name: word('refuse'), exact: true }).click().catch(() => {}); await ava.open('stall'); await ava.sees(word('inTheCall')); await ava.tap('joinCall'); await ava.sees(RUNS, 9000); await me.page.waitForTimeout(1500); for (const [who, name] of [[ava, 'Ava'], [me, 'I'], [leo, 'Leo']]) must(await loud(who) > 0.01, `Two seconds after Ava has joined, ${name} cannot hear anything`); });
    await step('Leo goes: Ava and I go on', async () => { await leo.tap('hangUp'); await leo.page.getByRole('button', { name: word('hangUp'), exact: true }).waitFor({ state: 'hidden' }); await me.page.waitForTimeout(800); for (const [who, name] of [[ava, 'Ava'], [me, 'I']]) must(await loud(who) > 0.01, `After Leo had gone, ${name} cannot hear anything`); });
    await step('we hang up, and the chat keeps one line about it', async () => { await me.tap('hangUp'); await ava.tap('hangUp').catch(() => {}); await me.sees(new RegExp(`${word('voiceCall')} · \\d\\d:\\d\\d`), 8000); must(await me.page.getByRole('main').getByText(new RegExp(`${word('voiceCall')} · `)).count() === 1, 'It stands there more than once'); });
  },
};
