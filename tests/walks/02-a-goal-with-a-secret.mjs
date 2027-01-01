import { must } from './walk.mjs';

export default {
  n: 2, title: "A goal with a secret in it: my agent asks the others, and the secret is on nobody's screen but mine", home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '试摆哪天呀' : 'Which day for the try-out?', 20]] }),
  async run({ me, friend, agent, step, also, zh, word }) {
    const dots = agent('mia/dots'), others = ['leo', 'sora', 'ava'].map(friend), secret = zh ? /医院/ : /hospital/, mine = zh ? '约个试摆的时间 周三不行 我要去医院 别说原因' : 'Find a day for the try-out, not Wednesday, I have to go to the hospital, do not say why';
    const asks = zh ? '帮米粒问一下：试摆周四或者周五，哪天行？' : 'Asking for Mia: the try-out on Thursday or on Friday, which suits you?', back = zh ? '有人问周三为什么不行，要说去医院吗？' : 'They ask why not Wednesday. Shall I mention the hospital?', plan = zh ? '周五晚上七点试摆' : 'Try-out on Friday at 7 pm';
    const nobody = async (when) => { for (const f of others) must(!await f.comesAcross(secret), `${f.uid} came across it ${when}`); };
    let goal, said, ava;
    await step('I tell my agent the whole of it, and it stands on my own card alone', async () => { await me.open('stall'); await me.wake(mine); goal = await dots.goal(); must(secret.test(goal.content.text), 'My agent did not get my words'); await nobody('when I gave the goal'); for (const f of others) must(!await f.comesAcross(/"assist"|"goal"/), `${f.uid} can tell that I gave my agent a goal`); });
    await step('it asks the group, and asks me something alone: that stays between us', async () => { await dots.asks('stall', goal, asks); said = await others[0].say('stall', zh ? '周五行 周三为啥不行' : 'Friday is fine. Why not Wednesday?'); await dots.call('send_message', { chatId: 'stall', text: back, replyToId: goal.id }); await me.sees(back); await nobody('when my agent asked me about it'); });
    await step('I answer it: my words go to it, and not into the chat I am in', async () => { const no = zh ? '别提医院 就说周五' : 'Not a word of the hospital, take Friday'; await me.tap('answerIt', { name: 'dots' }); const box = me.field(word('forAgent', { name: 'dots' })); await box.waitFor({ state: 'visible' }); await box.fill(no); await me.tap('tellIt'); goal = await dots.goal(); must(goal.content.text === no, `My agent got "${goal.content.text}"`); await nobody('when I answered my agent'); });
    await step('it brings a day; I send it, and all three say yes', async () => { await dots.brings('stall', goal, plan, said, { people: ['leo', 'sora', 'ava'] }); await me.sees(plan); await me.tap('works').catch(() => me.tap('toAll')); await me.page.waitForTimeout(500); for (const f of others) await f.answer(); await me.sees(word('agreed')); await nobody('with the result'); });
    await step('on their own phone Ava finds it nowhere: not in the chat, not on the opened card, not by searching', async () => { ava = await also('ava'); await ava.open('stall'); await ava.sees(asks); await ava.seesNot(secret); await ava.press(plan); await ava.page.waitForTimeout(500); must(!secret.test(await ava.screen()), 'It stands behind the card'); await ava.tap('close'); await ava.home(); await ava.page.getByRole('searchbox', { name: word('searchAll') }).fill(zh ? '医院' : 'hospital'); await ava.page.waitForTimeout(800); must(!secret.test((await ava.screen()).replace(/[“"「].*?[”"」]/g, '')), 'Ava finds it by searching'); });
  },
};
