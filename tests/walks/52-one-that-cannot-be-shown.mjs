import { must } from './walk.mjs';

// A goal of mine without the time at which I hear: the app always gives it one, and its card cannot be drawn without.
export default {
  n: 52, title: 'One thing in a chat cannot be shown: its place says so and nothing more, and the chat goes on, one of two and a group', home: ['zh', 'phone'], reports: /cannot be shown RangeError/,
  evening: (lang) => ({ said: ['leo', 'stall'].flatMap((chat) => [[chat, 'leo', lang === 'zh' ? '在吗' : 'You there?', 50],
    [chat, 'mia', lang === 'zh' ? '问阿乐周六几点到' : 'Ask Leo when they come on Saturday', 42, { privateTo: 'mia', assist: { kind: 'goal', agentUid: 'mia/dots', targetId: `asked-${chat}`, asked: ['leo'] } }],
    [chat, 'mia/dots', lang === 'zh' ? '帮米粒问一下：周六几点到？' : 'Asking for Mia: when do you come on Saturday?', 41, { id: `asked-${chat}`, mentions: ['leo'] }], [chat, 'mia', lang === 'zh' ? '我先去买袋子' : 'I am off to buy the bags', 30]]) }),
  async run({ me, friend, step, zh, word }) {
    for (const [chat, where] of [['leo', 'our chat of two'], ['stall', 'the group']]) {
      await step(`${where}: what was said before and after it is there`, async () => { await me.open(chat); await me.sees(word('unshown')); await me.sees(zh ? '在吗' : 'You there?'); await me.sees(zh ? '帮米粒问一下：周六几点到？' : 'when do you come on Saturday?'); await me.sees(zh ? '我先去买袋子' : 'I am off to buy the bags'); must(!(await me.page.getByRole('main').innerText()).includes(zh ? '问阿乐周六几点到' : 'Ask Leo when they come'), 'It shows something of what it cannot show'); });
      await step(`${where}: Leo answers, and so do I`, async () => { await friend('leo').say(chat, zh ? '九点' : 'At nine'); await me.sees(zh ? '九点' : 'At nine'); await me.field().fill(zh ? '好的呀' : 'Good, see you'); await me.tap('send'); await me.sees(zh ? '好的呀' : 'Good, see you'); await me.home(); });
    }
  },
};
