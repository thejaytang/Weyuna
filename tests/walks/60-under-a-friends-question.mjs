import { must } from './walk.mjs';

// A friend's agent asks me something, and I answer as one answers anybody: I write and send. Its question stands under my field meanwhile, and says so who gets my line. The
// measure is that what stands there and what is told to the agent are the same for every line: it gets each answer, also the one I add, and never a line I wrote for my friends.
export default {
  n: 60, title: "A friend's agent asks me: its question stands under my field, and what I send there goes to it; what I write for my friends does not, nor what I had begun before it asked", home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'], ava: ['kit'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['leo', 'leo', lang === 'zh' ? '在吗' : 'You there?', 50], ['sora', 'sora', lang === 'zh' ? '睡了吗' : 'Asleep?', 40]] }),
  async run({ me, friend, agent, step, zh, word, later }) {
    const { page } = me, muse = agent('leo/muse'), kit = agent('ava/kit'), sora = friend('sora'), whose = { 'leo/muse': 'leo', 'ava/kit': 'ava' }, asked = {}, goals = {}, field = me.field();
    // Its question with whose AI asks, as it stands at my field; or `quoted` over it, in the chat, and there with our names. A computer's list at the left has the same words, and so has what is only said aloud, which has no size.
    const stands = async (who, quoted = false) => {
      if (!asked[who.uid]) return false; const at = await field.boundingBox(), text = word('asksUnder', { name: word(whose[who.uid]), text: `|${asked[who.uid]}` }).split('|').map((v) => v.replace(/[?.]/g, '\\$&'));
      for (const one of await page.getByText(new RegExp(`^${text.join(quoted ? '.*' : '')}$`)).all()) { const box = await one.isVisible() && await one.boundingBox(); if (box?.width > 9 && box.x > at.x - 60 && (box.y < at.y) === quoted) return true; } return false;
    };
    const told = async (who) => (await who.inbox()).waiting.filter((e) => e.message && !e.message.fromOwner).map((e) => e.message.content.text).filter((v) => v !== hers), hers = zh ? '周四我可以' : 'Thursday is fine for me';
    // It asks for its person, in the group Sora and me. The words before the question and our names are not what I have to read again at the field.
    const asks = async (who, chat, text) => {
      const key = `${who.uid} ${chat}`; if (!goals[key]) { await friend(whose[who.uid]).ask('POST', `/api/conversations/${chat}/goals`, { text: zh ? '帮我问一下' : 'Ask them for me', agentUid: who.uid }); goals[key] = await who.goal(); }
      asked[who.uid] = text; await who.asks(chat, goals[key], chat === 'stall' ? `@mia @sora ${text}` : text, chat === 'stall' ? { mentions: ['mia', 'sora'] } : {}); await me.sees(text); await page.waitForTimeout(300);
    };
    const type = async (words) => { await page.keyboard.press('End'); await page.keyboard.type(words); await page.waitForTimeout(200); }, goIn = () => (me.phone ? field.tap() : field.click());
    // I send what I have written: `to` is the agent it is for, or null. `past`: the question stands there, and my words are to somebody else all the same.
    const send = async (to, past = false) => {
      const words = await field.inputValue(), there = []; for (const who of [muse, kit]) if (await stands(who)) there.push(who.uid);
      if (me.phone) { await me.look(); await page.getByRole('button', { name: word('send'), exact: true }).last().tap(); } else await page.keyboard.press('Enter');
      await me.sees(words); await page.waitForTimeout(400); for (const who of [muse, kit]) { const got = (await told(who)).join(' | '); must(got === (who === to ? words : ''), who === to ? `"${words}" was for ${who.uid}, and it has "${got}"` : `${who.uid} was told "${got}", which was not for it`); }
      must(there.join() === (past ? past.uid : to?.uid ?? ''), `As I sent "${words}", the question of ${there.join(' and ') || 'nobody'} stood under my field`);
    };
    await step("Leo's agent asks Sora and me in the group; as I go to answer, its question stands under my field, and what I write goes to it, and so does what I add", async () => {
      await me.open('stall'); await asks(muse, 'stall', zh ? '周四下午三点，半小时，行吗？' : 'Thursday at three, half an hour, all right?'); must(!await stands(muse), 'Its question stands at my field before I have touched it'); await goIn(); await page.waitForTimeout(300); must(await stands(muse) === me.phone, 'On a phone it comes with the keyboard, at a computer with the first letter');
      await type(zh ? '可以呀' : 'Sure'); await send(muse); await type(zh ? '不过四点以后' : 'but after four'); await send(muse);
    });
    await step('then I write to Sora and tap the × beside it, twice, as one does: nothing goes out half written, and my line is for the group alone; with the next its question is back, and what I add there still goes to it', async () => {
      await type(zh ? '苏苏蜡烛' : 'Sora, the can'); const x = await page.getByRole('button', { name: word('notToIt'), exact: true }).last().boundingBox(), begun = await field.inputValue(); for (let i = 0; i < 2; i += 1) { await (me.phone ? page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2) : page.mouse.click(x.x + x.width / 2, x.y + x.height / 2)); await page.waitForTimeout(160); }
      must(await field.inputValue() === begun, 'A second tap on the × sent half a line, or lost it'); await type(zh ? '多少根了' : 'dles, how many?'); await send(null); await type(zh ? '四点半也行' : 'Half past four works too'); await send(muse); await sora.say('stall', zh ? '六十根' : 'Sixty', { replyToId: null }); await me.sees(zh ? '六十根' : 'Sixty');
    });
    await step('it asks again: a word to Sora by name goes past it, a reply to her as well, and the next line is my answer, without a quote in the chat', async () => {
      await asks(muse, 'stall', zh ? '那周四四点，在阿乐家？' : 'Thursday at four then, at home?'); await goIn(); await type(zh ? '苏苏你还好吗？' : 'Sora, are you all right?'); await send(null, muse);
      const candles = zh ? '蜡烛做好了' : 'The candles are done'; await page.getByText(candles, { exact: true }).last().scrollIntoViewIfNeeded(); await me.menu(candles, 'reply'); await type(zh ? '好看吗' : 'Are they pretty?'); await send(null); await type(zh ? '四点行' : 'Four is fine'); await send(muse); must(!await stands(muse, true), 'My answer stands in the chat with a quote');
    });
    await step('three minutes later it no longer waits for more: what I write then is for the group', async () => { await sora.say('stall', hers); await later(3); await goIn(); await type(zh ? '我去洗澡了' : 'Off to the shower'); await send(null); });
    await step('I am writing to the group when it asks; I look up at the chat, and go on: my line stays for the group, and the next is the answer', async () => {
      await type(zh ? '灯我' : 'I bring'); await asks(muse, 'stall', zh ? '周四要带什么吗？' : 'Anything to bring on Thursday?'); await me.press(zh ? '我去洗澡了' : 'Off to the shower'); await page.waitForTimeout(600); await goIn(); await type(zh ? '来带' : ' the lamps'); await send(null); await type(zh ? '带桌布吧' : 'The cloth, please'); await send(muse); await later(3);
    });
    await step('a line I had left half written before it asked is still for the group when I come back to it', async () => {
      await goIn(); await type(zh ? '明天我' : 'Tomorrow I'); await me.open('sora'); const text = zh ? '周四谁先到？' : 'Who comes first on Thursday?'; await muse.asks('stall', goals[`${muse.uid} stall`], `@mia @sora ${text}`, { mentions: ['mia', 'sora'] }); asked[muse.uid] = text; await me.open('stall'); await me.sees(text); await goIn(); await type(zh ? '要加班' : ' have to work late'); await send(null);
    });
    await step("Ava's agent asks as well: I tap its question away as I write to Sora, and my line goes to neither of the two; then I answer both, one after the other", async () => {
      await asks(kit, 'stall', zh ? '贴纸要几张？' : 'How many stickers?'); await type(zh ? '蜡烛别忘' : 'Mind the can'); must(await stands(kit), 'The newest question does not stand under my field'); await me.tap('notToIt'); await type(zh ? '了' : 'dles'); await send(null); await type(zh ? '二十张' : 'Twenty'); await send(kit); await later(3); await goIn(); await type(zh ? '阿乐先到吧' : 'Leo, I guess'); await send(muse); await later(3);
    });
    await step('three times I have something else to say when it asks: after the third × its question is gone, my next line is for the group, and a reply by hand still goes to it; when it asks anew it is back', async () => {
      await asks(kit, 'stall', zh ? '要圆的吗？' : 'Round ones?'); for (const [begun, rest] of zh ? [['蜡烛装', '盒了'], ['一共五', '盒'], ['放在我', '家门口']] : [['The candles are', ' packed'], ['Five box', 'es'], ['They are at my', ' door']]) { await goIn(); await type(begun); must(await stands(kit), `Its question is not back with "${begun}"`); await me.tap('notToIt'); await type(rest); await send(null); }
      await type(zh ? '辛苦苏苏了' : 'Thank you, Sora'); await send(null); await me.menu(asked[kit.uid], 'reply'); await type(zh ? '圆的吧' : 'Round, please'); await send(kit); await later(3); await asks(kit, 'stall', zh ? '那要防水的吗？' : 'Waterproof ones, then?'); await goIn(); await type(zh ? '要' : 'Yes'); await send(kit);
    });
    await step("Ava's agent asks, I tap that away and wipe my line; what Leo's agent asks only then I have not tapped away: it stands under the next line, and gets it", async () => {
      await later(3); await asks(kit, 'stall', zh ? '贴纸贴哪儿？' : 'Where do the stickers go?'); await goIn(); await type(zh ? '我' : 'I'); await me.tap('notToIt'); await field.fill(''); delete goals[`${muse.uid} stall`]; await asks(muse, 'stall', zh ? '周四几点结束？' : 'When does Thursday end?'); await type(zh ? '九点' : 'At nine'); await send(muse);
    });
    await step('in the chat with Leo it is the same, also where I tap it away before I have written a letter, and then wipe my line and begin it anew', async () => {
      await me.open('leo'); await asks(muse, 'leo', zh ? '周六借你的梯子行吗？' : 'May they borrow your ladder on Saturday?'); await goIn(); if (me.phone) await me.tap('notToIt'); else { await type(zh ? '等' : 'L'); await me.tap('notToIt'); } await type(zh ? '我' : 'I'); await field.fill(''); await type(zh ? '等我问下我爸' : 'Let me ask my dad'); await send(null); await type(zh ? '行 十点来拿' : 'Yes, come at ten'); await send(muse);
    });
  },
};
