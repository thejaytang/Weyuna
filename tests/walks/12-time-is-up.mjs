import { must } from './walk.mjs';

export default {
  n: 12, title: 'Time is up: nobody has answered, then one is missing; each time there is a next step', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ said: [['stall', 'mia', lang === 'zh' ? '周六谁带什么？' : 'Who brings what on Saturday?', 3]] }),
  async run({ me, friend, agent, step, later, zh, word }) {
    const dots = agent('mia/dots'), ava = word('ava');
    await step('I ask my agent to keep an eye on my question until ten tonight', async () => { await me.open('stall'); await me.tap('agent'); await me.tap('tonight'); const goal = await dots.goal(); must(goal.missing.length === 3, `My agent waits for ${goal.missing}`); });
    await step('it is past ten, and I am told that nobody has answered', async () => { await later(7 * 60 + 1); await me.sees(word('nobodyYet')); });
    await step('I let it ask once more', async () => { await me.tap('again'); await me.seesNot(word('nobodyYet')); await dots.goal(); });
    await step('two answer; the next day at noon I am told who is missing', async () => { await friend('leo').say('stall', zh ? '桌子我带' : 'I bring the table'); await friend('sora').say('stall', zh ? '灯和插线板我来' : 'Lamp and extension lead are mine'); await later(16 * 60); await me.sees(word('oneMissing', { name: ava })); });
    await step('I ask Ava alone, and only Ava hears of it', async () => { await me.tap('askAlone', { name: ava }); await me.page.waitForTimeout(600); const mine = await me.field().inputValue(); must(mine.trim(), 'My box in the chat with Ava is empty'); must((await friend('ava').messages('ava')).length === 0, 'Ava has it before I sent it'); await me.tap('send'); await me.page.waitForTimeout(500); must((await friend('ava').messages('ava')).at(-1)?.text === mine, 'Ava did not get it'); must((await friend('leo').messages('stall')).filter((m) => m.senderId.startsWith('mia')).length === 1, 'The group got it too'); });
  },
};
