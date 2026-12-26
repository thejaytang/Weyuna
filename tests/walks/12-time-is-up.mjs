import { must } from './walk.mjs';

export default {
  n: 12, title: 'Time is up: nobody has answered, then one is missing; each time there is a next step', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ said: [['stall', 'mia', lang === 'zh' ? '周六谁带什么？' : 'Who brings what on Saturday?', 3]] }),
  async run({ me, friend, agent, step, later, zh, word }) {
    const dots = agent('mia/dots'), ava = word('ava'), mine = async (uid, chat) => (await friend(uid).messages(chat)).filter((m) => m.senderId === 'mia');
    await step('I ask my agent to keep an eye on my question until ten tonight, and what I type on reaches nobody; at six it reminds them', async () => { await me.open('stall'); await me.field().click(); await me.tap('agent'); await me.tap('tonight'); await me.page.keyboard.type(zh ? '别说是我问的' : 'do not say that I asked', { delay: 60 }); await me.page.waitForTimeout(300); must(!await me.field().inputValue(), 'What I typed on after the tap stands in the box for the group'); await later(3 * 60 + 1); const out = (await friend('ava').messages('stall')).filter((m) => m.senderId === 'mia/dots'); must(out.length === 1 && out[0].mentions.length === 3, `At six the group reads ${out.map((m) => `${m.text} (to ${m.mentions})`).join(' / ') || 'nothing'}`); });
    await step('it is past ten, and I am told that nobody has answered, with something to do about it', async () => { await later(4 * 60); await me.sees(word('nobodyYet')); await me.sees(word('myself')); });
    await step('two answer after all: now I am told who is missing', async () => { await friend('leo').say('stall', zh ? '桌子我带' : 'I bring the table'); await friend('sora').say('stall', zh ? '灯和插线板我来' : 'Lamp and extension lead are mine'); await me.sees(word('oneMissing', { name: ava })); });
    await step('I ask Ava alone, and only Ava hears of it', async () => { await me.tap('askAlone', { name: ava }); await me.page.waitForTimeout(600); const words = await me.field().inputValue(); must(words.trim(), 'My box in the chat with Ava is empty'); must(!(await mine('ava', 'ava')).length, 'Ava has it before I sent it'); await me.tap('send'); await me.page.waitForTimeout(500); must((await mine('ava', 'ava')).at(-1)?.text === words, 'Ava did not get it'); must((await mine('leo', 'stall')).length === 1, 'The group got it too'); });
  },
};
