import { must } from './walk.mjs';

export default {
  n: 53, title: 'What my fingers still type once the words for my agent are off, or I have turned the box back, reaches nobody', home: ['zh', 'computer'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, step, zh }) {
    const keys = me.page.keyboard, late = zh ? '别说是我问的' : 'do not say that I asked', mine = async () => (await friend('leo').messages('stall')).filter((m) => m.senderId === 'mia').map((m) => m.text);
    const nothing = async (when) => { await me.page.waitForTimeout(500); must(!(await mine()).length, `${when}, the group reads: ${(await mine()).join(' / ')}`); must(!await me.field().inputValue(), `${when}, it stands in the box for the group`); };
    await step('I tell my agent what to ask, press Enter, and type on', async () => { await me.open('stall'); await me.tap('agent'); await keys.type(zh ? '问问大家周六几点到' : 'Ask when they come on Saturday'); await keys.press('Enter'); await me.page.waitForTimeout(900); await keys.type(late); await keys.press('Enter'); await nothing('After my goal was off'); });
    await step('I begin with the group, turn to my agent, drop that with Escape, and type on', async () => { await me.tap('agent'); await keys.type(zh ? '算了' : 'Never mind'); await keys.press('Escape'); await me.page.waitForTimeout(300); await keys.type(late); await keys.press('Enter'); await nothing('After I had turned the box back'); });
    await step('I look, tap the box, and write to the group', async () => { await me.field().click(); await keys.type(zh ? '我带桌子' : 'I bring the table'); await keys.press('Enter'); await me.page.waitForTimeout(500); must((await mine()).join() === (zh ? '我带桌子' : 'I bring the table'), `The group has: ${(await mine()).join(' / ')}`); });
  },
};
