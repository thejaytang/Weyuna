import { must } from './walk.mjs';

// A friend's list in which my row is missing: nobody asks me for a yes to it, and what I say goes into it.
export default {
  n: 55, title: "A friend's list without my line: I am asked for it and not for a yes, I write it under the question, and it stands in my row on every phone", home: ['zh', 'phone'],
  evening: (lang) => ({ typed: true, agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, also, zh, word }) {
    const leo = friend('leo'), muse = agent('leo/muse'), question = zh ? '周六谁带什么？' : 'Who brings what on Saturday?', unsaid = zh ? '还没说' : 'not said yet', mia = word('mia');
    const row = (uid, what) => (zh ? `${word(uid)}：${what}` : `${word(uid)}: ${what}`), hers = zh ? '30 个蜡烛 袋子也带' : 'thirty candles, and bags', stickers = zh ? '贴纸来得及' : 'the stickers will be ready', mine = zh ? '桌布我带 九点到' : 'I bring the tablecloth, there at nine';
    // What friends write to Leo's question stays with Leo, whose card offers it: only what Leo taps goes to muse.
    const given = async (goal) => { const { unseen } = (await leo.ask('GET', '/api/bootstrap')).messages.find((m) => m.id === goal).assist; must(unseen?.length, 'The card offers Leo nothing of what they wrote'); await leo.ask('POST', `/api/messages/${goal}/show`, { lines: unseen }); };
    const missing = (name) => word('onlyMissing', { name }), you = zh ? '你' : 'you'; let sora, ask;
    await step('Leo asks the group, Sora and Ava answer, and his agent makes a list; he sends it', async () => {
      ask = await leo.say('stall', question); const goal = (await leo.ask('POST', '/api/conversations/stall/goals', { agentUid: 'leo/muse', messageId: ask.id })).message.id; // nobody calls it before all have answered
      const said = { sora: (await friend('sora').say('stall', hers)).id, ava: (await friend('ava').say('stall', stickers)).id }; await given(goal);
      await muse.call('propose_outcome', { chatId: 'stall', text: [question, row('sora', hers), row('ava', stickers), row('mia', unsaid)].join('\n'), sourceId: ask.id, said }); await leo.answer();
    });
    await step('my list of chats says that they wait for a line of mine', async () => { await me.sees(word('yourLine')); await me.seesNot(zh ? '等你点头' : 'Waiting for your yes'); });
    await step('the card says that I am the one who is missing, and offers no yes; Sora reads my name and has nothing to tap', async () => {
      await me.open('stall'); await me.sees(missing(you)); await me.sees(row('ava', stickers)); await me.seesNot(row('mia', unsaid)); must(!await me.page.getByRole('button', { name: word('works'), exact: true }).count() && !await me.page.getByRole('button', { name: word('change'), exact: true }).count(), 'I can say yes to a list without me');
      sora = await also('sora'); await sora.open('stall'); await sora.sees(missing(mia)); must(!await sora.page.getByRole('button', { name: word('addYours'), exact: true }).count(), 'Sora is asked for a line');
      await me.press(question); await me.sees(row('mia', unsaid)); await me.tap('close');
    });
    await step('a yes typed under it is none, and the card goes on waiting', async () => { await me.say(zh ? '可以呀' : 'Sure'); await me.page.waitForTimeout(600); await me.sees(missing(you)); });
    await step('I tap, the question stands over my box, and what I write is in my row on every phone', async () => {
      await me.tap('addYours'); await me.sees(zh ? `${word('leo')}：${question}` : `${word('leo')}: ${question}`); await me.say(mine);
      for (const one of [me, sora]) { await one.sees(row('mia', mine)); await one.sees(word('ownWords')); } await sora.hears(word('ownWords')); must(!await me.page.getByRole('button', { name: word('addYours'), exact: true }).count(), 'I am still asked');
    });
    await step('I take it back: my row is empty again, and it waits for me', async () => { await me.menu(mine, 'takeBack'); await me.tap('takeBack'); await me.sees(missing(you)); await sora.sees(missing(mia)); await sora.seesNot(mine); });
    await step('from the opened card I write another line in its place; taken back, what I type without the tap is only offered, to me alone, and a tap puts it in', async () => {
      const other = zh ? '桌布和餐巾 十点到' : 'the tablecloth and napkins, there at ten'; await me.tap('addYours'); await me.say(mine); await me.sees(row('mia', mine)); await me.press(row('ava', stickers)); await me.tap('changeLine'); must(await me.field().inputValue() === mine, `The box does not have my line: ${await me.field().inputValue()}`); await me.say(other);
      for (const one of [me, sora]) { await one.sees(row('mia', other)); await one.seesNot(row('mia', mine)); } await me.menu(other, 'takeBack'); await me.tap('takeBack'); await me.sees(missing(you));
      const typed = `@${word('leo')} ${zh ? '桌布还是我带' : "I'll bring the cloth after all"}`; await me.say(typed); // the name first: behind one at the end Enter takes it from the list, and sends only then
      await me.sees(word('offered', { text: typed })); await sora.sees(missing(mia)); must(!await friend('sora').comesAcross(/"offer"/), 'Sora can tell that something is offered to me'); await me.tap('addIt'); for (const one of [me, sora]) await one.sees(row('mia', typed));
    });
    await step('the next list has Sora in words that are not hers: she is asked whether that row is right, and for no yes', async () => {
      const next = zh ? '周日谁收摊？' : 'Who packs up on Sunday?', about = await leo.say('stall', next); await leo.ask('POST', '/api/conversations/stall/goals', { agentUid: 'leo/muse', messageId: about.id });
      await muse.call('propose_outcome', { chatId: 'stall', text: [next, row('sora', zh ? '收棚子' : 'the tent'), row('mia', unsaid)].join('\n'), sourceId: about.id }); await leo.answer();
      await sora.sees(word('looksRight'));
    });
    await step('Sora takes the first name that Leo has: from then on the card calls them by the whole one', async () => {
      const same = zh ? '阿乐 二号' : 'Leo Kim'; await friend('sora').ask('PATCH', '/api/profile', { name: same }); await me.sees(zh ? `等${same}看一眼，你和${word('ava')}还没说` : `${same} has yet to look. Still missing: you and ${word('ava')}`);
    });
  },
};
