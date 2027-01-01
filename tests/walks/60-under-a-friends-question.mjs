import { must } from './walk.mjs';

// A friend's agent asks me something, and I answer as one answers anybody: I write and send. Only what is plainly an answer goes to it, and under my field stands that it does, before I send. The measure is
// that what stands there and what is told to the agent are the same for every line: where nothing stands my line is for my friends, whatever the agent has asked.
export default {
  n: 60, title: "A friend's agent asks me: what is plainly an answer goes to it, and under my field stands so before I send; anything else I write stays with my friends, and there nothing stands", home: ['zh', 'phone'], clock: 15,
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'], ava: ['kit'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['leo', 'leo', lang === 'zh' ? '在吗' : 'You there?', 50]] }),
  async run({ me, friend, agent, step, zh, word, later }) {
    const { page } = me, muse = agent('leo/muse'), kit = agent('ava/kit'), sora = friend('sora'), whose = { 'leo/muse': 'leo', 'ava/kit': 'ava' }, asked = {}, goals = {}, field = me.field(), of = (who) => ({ name: word(whose[who.uid]) });
    const stands = async (who) => { for (const one of await page.getByText(word('alsoToAI', of(who)), { exact: true }).all()) if (await one.isVisible() && (await one.boundingBox())?.width > 9) return true; return false; };
    const told = async (who) => (await who.inbox()).waiting.filter((e) => e.message && !e.message.fromOwner).map((e) => e.message.content.text), low = async () => { const box = await field.boundingBox(); return Math.round(box.y + box.height); };
    // It asks for its person, in the group Sora and me.
    const asks = async (who, chat, text) => {
      const key = `${who.uid} ${chat}`, first = !goals[key]; if (first) { await friend(whose[who.uid]).ask('POST', `/api/conversations/${chat}/goals`, { text: zh ? '帮我问一下' : 'Ask them for me', agentUid: who.uid }); goals[key] = await who.goal(); }
      asked[who.uid] = text; await who.asks(chat, goals[key], chat === 'stall' ? `@mia @sora ${text}` : text, chat === 'stall' ? { mentions: ['mia', 'sora'] } : {}); await me.sees(text); await page.waitForTimeout(300); const under = await me.under(text); must(!first || !under, `Under its question stands "${under}"`); // whose it is and what it sees is behind its mark; a later question has the one before it there
    };
    const type = async (words) => { await page.keyboard.press('End'); await page.keyboard.type(words); await page.waitForTimeout(150); }, goIn = async () => { await (me.phone ? field.tap() : field.click()); await page.waitForTimeout(250); };
    const cross = async (who) => { await page.getByRole('button', { name: word('notToIt', of(who)), exact: true }).last()[me.phone ? 'tap' : 'click'](); await page.waitForTimeout(150); };
    // I send what stands in my field. `to`: the agent that gets it, or null; what stood under the field has said so. A reply by hand has its quote there instead.
    const send = async (to, said = to) => {
      const words = await field.inputValue(), there = []; for (const who of [muse, kit]) if (await stands(who)) there.push(who.uid);
      if (me.phone) { await me.look(); await page.getByRole('button', { name: word('send'), exact: true }).last().tap(); } else await page.keyboard.press('Enter');
      await me.sees(words); await page.waitForTimeout(400); for (const who of [muse, kit]) { const got = (await told(who)).join(' | '); must(got === (who === to ? words : ''), who === to ? `"${words}" is plainly an answer for ${who.uid}, and it has "${got}"` : `${who.uid} was told "${got}", which was not for it`); }
      must(there.join() === (said?.uid ?? ''), `As I sent "${words}", it stood under my field that it goes to the AI of ${there.join(' and ') || 'nobody'}`);
    };
    const line = async (words, to, said) => { await type(words); await send(to, said); };
    await step("Leo's agent asks Sora and me in the group. I tap the field, and nothing stands there; with the letter that makes my line an answer it does, with a word about something else it is gone, and my field does not move for it", async () => {
      await me.open('stall'); await asks(muse, 'stall', zh ? '周四下午三点，半小时，行吗？' : 'Thursday at three, half an hour, all right?'); must(!await stands(muse), 'It stands there before I have touched the field'); await goIn(); must(!await stands(muse), 'It stands under an empty field'); const edge = await low();
      const [first, more, other] = zh ? ['我', '可以呀', ' 对了我妈又催我相亲了'] : ['Sur', 'e', '. My mum called again today']; await type(first); must(!await stands(muse), `It stands there with "${first}"`); await type(more); must(await stands(muse), `It does not stand there with "${first}${more}"`); if (me.phone) must(Math.abs(await low() - edge) < 2, `My field moved by ${await low() - edge} px`);
      await type(other); must(!await stands(muse), `It still stands there with "${first}${more}${other}"`); for (let i = 0; i < other.length; i += 1) await page.keyboard.press('Backspace'); await page.waitForTimeout(150); must(await stands(muse), 'It is not back once my line is an answer again');
    });
    await step('I send, and its agent has my yes; what I add a moment later goes as well, and what I say about anything else does not', async () => { await send(muse); await line(zh ? '不过四点以后' : 'but after four', muse); await line(zh ? '你们看今晚的月亮' : 'Look at the moon tonight', null); });
    await step('I want this one for my friends alone and tap the ×, twice, as one does: nothing goes out half written, and my line stays with them; under the next answer it stands again', async () => {
      await type(zh ? '四点半也' : 'Half past four'); if (!zh) await type(' works'); else await type('行'); const x = await page.getByRole('button', { name: word('notToIt', of(muse)), exact: true }).last().boundingBox(), begun = await field.inputValue(); for (let i = 0; i < 2; i += 1) { await (me.phone ? page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2) : page.mouse.click(x.x + x.width / 2, x.y + x.height / 2)); await page.waitForTimeout(160); }
      must(await field.inputValue() === begun, 'A second tap on the × sent half a line, or lost it'); must(!await stands(muse), 'It still stands there after the ×'); await line(zh ? '吧' : ' too', null); await line(zh ? '五点也行' : 'five works too', muse);
    });
    await step('Sora writes something in between: a bare "okay" can be meant for Sora now, and stays there; an hour is still an answer', async () => { await sora.say('stall', zh ? '我先去洗澡了' : 'Off to the shower', { replyToId: null }); await me.sees(zh ? '我先去洗澡了' : 'Off to the shower'); await line(zh ? '好的' : 'okay', null); await line(zh ? '五点半也行' : 'half past five is fine', muse); });
    await step('it asks again: what I say to Sora by name stays with Sora, and so does a reply to Sora, though both have a day in them; my answer goes, and has no quote in the chat', async () => {
      const text = zh ? '那周四四点，行吗？' : 'Thursday at four then, all right?', often = () => page.getByText(text).filter({ visible: true }).count(); await asks(muse, 'stall', text); await goIn(); await line(zh ? '苏苏周四你来吗？' : 'Sora, will you be there on Thursday?', null);
      const candles = zh ? '蜡烛做好了' : 'The candles are done'; await page.getByText(candles, { exact: true }).last().scrollIntoViewIfNeeded(); await me.menu(candles, 'reply'); await line(zh ? '周四给我吧' : 'Give them to me on Thursday', null); const was = await often(); await line(zh ? '四点行' : 'Four is fine', muse); must(await often() <= was, 'My answer stands in the chat with a quote');
    });
    await step('three minutes later it no longer waits for more: nothing stands there, whatever I write', async () => { await later(3); await goIn(); await line(zh ? '周四也行' : 'Thursday works', null); });
    await step('it asks which stickers: of such a question no word shows what answers it, so nothing goes by itself, and a reply by hand does', async () => { const text = zh ? '贴纸要圆的还是方的？' : 'Round stickers or square ones?'; await asks(muse, 'stall', text); await goIn(); await line(zh ? '圆的' : 'Round', null); await me.menu(text, 'reply'); await line(zh ? '圆的吧' : 'Round, I think', muse, null); });
    await step('it asks who brings what: what I bring goes, a bare word does not', async () => { delete goals[`${muse.uid} stall`]; await asks(muse, 'stall', zh ? '周四谁带什么？' : 'Who brings what on Thursday?'); await goIn(); await line(zh ? '桌布' : 'The cloth', null); await line(zh ? '我带桌布' : 'I bring the cloth', muse); await later(3); });
    await step("Ava's agent asks as well: I tap the × for one answer, and it goes to neither of the two; then I answer both, one after the other", async () => {
      await asks(muse, 'stall', zh ? '周五谁带什么？' : 'Who brings what on Friday?'); await asks(kit, 'stall', zh ? '周六来拿贴纸行吗？' : 'Can you pick the stickers up on Saturday?'); await goIn(); await type(zh ? '周六可以' : 'Saturday works'); must(await stands(kit) && !await stands(muse), 'It does not say that the newest question gets it'); await cross(kit); await send(null); await line(zh ? '周日可以' : 'Sunday works', kit); await later(3); await goIn(); await line(zh ? '我带剪刀' : 'I bring scissors', muse); await later(3);
    });
    await step('three times I tap the ×: after the third nothing stands there for this question any more, and a reply by hand still goes; when it asks anew it is back', async () => {
      const text = zh ? '周五几点？' : 'What time on Friday?'; await asks(kit, 'stall', text); for (const words of zh ? ['六点', '七点', '八点'] : ['6 pm', '7 pm', '8 pm']) { await goIn(); await type(words); must(await stands(kit), `It is not back with "${words}"`); await cross(kit); await send(null); }
      await line(zh ? '九点' : '9 pm', null); await me.menu(text, 'reply'); await line(zh ? '九点半' : 'half past nine', kit, null); await later(3); await asks(kit, 'stall', zh ? '那周六几点？' : 'And what time on Saturday?'); await goIn(); await line(zh ? '十点' : 'at ten', kit);
    });
    await step('in the chat with Leo it is the same: a yes with something else behind it stays with Leo, and a yes goes', async () => { await me.open('leo'); await asks(muse, 'leo', zh ? '周六借你的梯子行吗？' : 'Can Leo have your ladder on Saturday?'); await goIn(); await line(zh ? '行 对了我妈又催我相亲了' : 'Yes. My mum called again today', null); await line(zh ? '周六行' : 'Sure', muse); });
  },
};
