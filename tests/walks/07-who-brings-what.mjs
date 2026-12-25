import { must } from './walk.mjs';

// My own question to three friends, on a clock: it is three in the afternoon, whoever is missing at six is reminded once, and at ten I
// want to know.
export default {
  n: 7, title: 'Who brings what: one reminder at its hour, the list comes to me first, and what a friend tells me alone stays with me', home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ open: { ava: [] }, said: [['stall', 'mia', lang === 'zh' ? '周六谁带什么？' : 'Who brings what on Saturday?', 3]] }),
  async run({ me, friend, agent, step, later, zh, word, also }) {
    const dots = agent('mia/dots'), ava = word('ava'), others = ['leo', 'sora', 'ava'].map(friend), question = zh ? '周六谁带什么？' : 'Who brings what on Saturday?';
    const row = (name, what) => (zh ? `${name}：${what}` : `${name}: ${what}`), list = (hers) => [zh ? '周六带什么' : 'What we bring on Saturday', row(word('leo'), zh ? '桌子、灯，九点到' : 'table, lamp, here at nine'), row(word('sora'), zh ? '蜡烛 30 个、零钱' : 'thirty candles, change'), row(ava, hers)].join('\n');
    const cups = zh ? '杯子' : 'cups', secret = zh ? /手头有点紧/ : /short of money/, byDots = async () => (await others[2].messages('stall')).filter((m) => m.senderId === 'mia/dots');
    let goal;
    await step('I let my agent keep an eye on my question, and the box says whom it reminds, when and in which words', async () => { await me.open('stall'); await me.tap('agent'); await me.sees(word('remindsBox')); for (const uid of ['leo', 'sora', 'ava']) await me.sees(word(uid)); await me.tap('tonight'); await me.sees(word('remindsCard')); for (const f of others) must(!await f.comesAcross(/"asksAt"|"goal"/), `${f.uid} can tell that my agent is on it`); });
    await step('Leo answers; until six my agent has nothing to say', async () => { await others[0].say('stall', zh ? '桌子有 灯也拿上 九点到' : 'I have the table, I bring the lamp too, there at nine'); await later(2 * 60); must(!(await dots.inbox()).waiting.some((w) => w.message?.assist), 'My agent was woken before the hour'); must(!(await byDots()).length, 'My agent wrote before the hour'); });
    await step('six: one reminder, in my words, for the two who are missing', async () => {
      await later(61); goal = await dots.goal();
      const other = await dots.asks('stall', goal, zh ? '大家快点回一下米粒' : 'Hurry up and answer Mia').catch((e) => e); must(other instanceof Error, 'My agent can say something else than I was told');
      await dots.asks('stall', goal, goal.remind); const twice = await dots.asks('stall', goal, goal.remind).catch((e) => e); must(twice instanceof Error, 'My agent can remind them twice');
      const all = await byDots(); must(all.length === 1 && all[0].text.toLowerCase().includes(question.toLowerCase()), `The group reads ${all.map((m) => m.text).join(' / ')}`); must(!all[0].mentions.includes('leo') && ['sora', 'ava'].every((uid) => all[0].mentions.includes(uid)), 'It reminds somebody who has answered, or not everybody who has not');
    });
    await step('Sora answers, and I read who is still missing', async () => { await others[1].say('stall', zh ? '蜡烛 30 个够了 再带点零钱' : 'Thirty candles will do, and I bring change'); await me.sees(word('stillMissing', { name: ava })); });
    await step('ten: the list comes to me, and nobody else has it', async () => { await later(4 * 60); await dots.brings('stall', await dots.goal(), list(zh ? '还没说' : 'not said yet')); await me.sees(row(word('leo'), zh ? '桌子、灯，九点到' : 'table, lamp, here at nine')); await me.sees(zh ? `${ava}还没回` : `${ava} has not answered`); await me.seesNot(row(ava, zh ? '还没说' : 'not said yet')); for (const f of others) must(!(await f.results()).length, `${f.uid} has the list before I sent it`); });
    await step('I ask Ava alone: my question is in my box, and Ava answers me alone', async () => { await me.tap('askAlone', { name: ava }); await me.page.waitForTimeout(600); const mine = await me.field().inputValue(); must(mine.toLowerCase().includes(question.toLowerCase()), `My box in the chat with Ava has "${mine}"`); await me.tap('send'); await others[2].say('ava', zh ? '杯子我带 这周手头有点紧 别跟他们说' : 'I bring the cups. A bit short of money this week, do not tell them'); await me.sees(secret); });
    await step('neither my agent nor the others come across that', async () => { await me.page.waitForTimeout(400); must(!secret.test(JSON.stringify(await dots.inbox())), 'My agent has it in its inbox'); const read = await dots.call('read_messages', { chatId: 'ava' }).catch((e) => e); must(read instanceof Error, 'My agent can read our chat of two'); for (const uid of ['leo', 'sora']) must(!await friend(uid).comesAcross(secret), `${uid} came across it`); });
    await step('I say what goes in, and the list comes back with it', async () => { await me.open('stall'); await me.press(list('').split('\n')[0]); await me.sees(row(ava, zh ? '还没说' : 'not said yet')); await me.tap('change'); // every row stands behind the tap
      await me.field(word('whatTheySay', { name: ava })).fill(zh ? '小雅带杯子' : 'Ava brings the cups'); await me.tap('tellIt'); await dots.brings('stall', await dots.goal(), list(cups)); await me.sees(row(ava, cups)); for (const f of others) must(!(await f.results()).length, `${f.uid} has the list before I sent it`); });
    await step('I send it: everybody has it, and what Ava told me is in nothing they can read', async () => { await me.tap('toAll'); await me.page.waitForTimeout(500); for (const f of others) must((await f.results()).some((o) => o.text === list(cups)), `${f.uid} did not get the list`); for (const uid of ['leo', 'sora']) must(!await friend(uid).comesAcross(secret), `${uid} came across what Ava told me alone`); const leo = await also('leo'); await leo.open('stall'); await leo.sees(row(word('leo'), zh ? '桌子、灯，九点到' : 'table, lamp, here at nine')); await leo.sees(row(ava, cups)); });
    await step('all three say yes, and it is agreed', async () => { for (const f of others) await f.answer(); await me.sees(word('agreed')); });
  },
};
