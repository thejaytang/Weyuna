import { must, thursday } from './walk.mjs';

export default {
  n: 10, title: 'Friends who have no agent: a yes they type settles it, half a yes does not; what I type under a card; and a reply thought out for me, which nobody has before I send it', home: ['zh', 'phone'],
  evening: (lang) => ({ typed: true, said: [['ava', 'ava', lang === 'zh' ? '贴纸样我想当面给你看 半小时就行 你哪天方便' : 'I would like to show you the stickers in person, half an hour, which day suits you?', 15]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const ava = friend('ava'), dots = agent('mia/dots');
    const asks = zh ? '帮米粒问一下：周四下午三点，行吗？' : 'Asking for Mia: Thursday at 3 pm, does that work?', plan = zh ? '周四下午三点看贴纸样' : 'Look at the stickers on Thursday at 3 pm', idea = zh ? '周四下午三点行 在我家看' : 'Thursday at three is good, at my place';
    let goal, answer;
    await step('I ask my agent to find a time with Ava', async () => { await me.open('ava'); await me.wake(zh ? '和小雅约个时间，周四下午我有空' : 'Find a time with Ava, I am free on Thursday afternoon', 'ava'); goal = await dots.goal(); });
    await step('it asks Ava in the chat, and Ava sees that my agent wrote it', async () => { await dots.asks('ava', goal, asks); await me.sees(asks); const got = (await ava.messages('ava')).at(-1); must(got.text === asks && got.senderId === 'mia/dots', 'Ava cannot tell who asks'); });
    await step('Ava answers with their own words', async () => { answer = await ava.say('ava', zh ? '周四三点可以呀' : 'Thursday at three works'); await me.sees(answer.text); });
    await step('the result comes to me first; Ava has nothing yet', async () => { await dots.brings('ava', goal, plan, answer, { due: thursday(15) }); await me.sees(plan); must(!(await ava.results()).length, 'Ava has the result before I sent it'); });
    await step('I say it suits me too, and it is agreed: Ava has typed their yes and has nothing to tap', async () => { await me.tap('works'); await me.sees(word('agreed')); const [o] = await ava.results(); must(o?.text === plan, 'Ava did not get it'); must(!o.may.includes('confirm'), 'Ava is asked once more'); });
    await step('I ask for a reply thought out for me: it lands in my box, and is mine when I send it', async () => {
      await ava.say('ava', zh ? '那在哪看呀' : 'And where?'); await me.sees(zh ? '那在哪看呀' : 'And where?');
      await me.tap('agent'); await me.tap('helpReply'); const wish = await dots.goal(); await dots.call('send_message', { chatId: 'ava', text: idea, replyToId: wish.id, draft: true });
      for (const until = Date.now() + 4000; await me.field().inputValue() !== idea;) { must(Date.now() < until, 'The sentence is not in my box'); await me.page.waitForTimeout(100); }
      must(!await ava.comesAcross(new RegExp(idea)), 'Ava has it before I sent it'); await me.tap('send'); await me.page.waitForTimeout(500);
      const got = (await ava.messages('ava')).at(-1); must(got.text === idea && got.senderId === 'mia', `Ava has "${got.text}" from ${got.senderId}`);
    });
    await step('I say what I want and want to see it first: my agent can write to nobody else, though Ava called it by its name, and its sentence is mine to send', async () => {
      const called = zh ? '@dots 那周日呢？' : '@dots and what about Sunday?', words = zh ? '周日不行，周六可以' : 'Not on Sunday, Saturday is fine', sentence = zh ? '周日不行哎 周六？' : 'Sunday is no good, Saturday?';
      const hers = await ava.say('ava', called, { mentions: ['mia/dots'] }); await me.sees(called); await me.wake(words, 'writeIt'); const wish = await dots.goal();
      const goesOut = await dots.call('send_message', { chatId: 'ava', text: sentence, replyToId: hers.id }).then(() => true, () => false); must(!goesOut, 'My agent wrote to Ava, though I wanted to see it first');
      await dots.call('send_message', { chatId: 'ava', text: sentence, replyToId: wish.id, draft: true }); for (const until = Date.now() + 4000; await me.field().inputValue() !== sentence;) { must(Date.now() < until, 'The sentence is not in my box'); await me.page.waitForTimeout(100); }
      must(!await ava.comesAcross(new RegExp(`${sentence.replace(/[?？]/g, '.')}|${words}`)), 'Ava has it before I sent it'); await me.tap('send'); await me.page.waitForTimeout(500);
      const got = (await ava.messages('ava')).at(-1); must(got.text === sentence && got.senderId === 'mia', `Ava has "${got.text}" from ${got.senderId}`);
      // The page has closed the sentence it brought, and with that my wish is not over.
      const again = () => dots.call('send_message', { chatId: 'ava', text: sentence, replyToId: hers.id }).then(() => true, () => false); must(!await again(), 'Once I had sent it, my agent wrote to Ava as well');
      await me.wake(words, 'writeIt'); const more = await dots.goal(); await dots.call('send_message', { chatId: 'ava', text: idea, replyToId: more.id, draft: true }); for (const until = Date.now() + 4000; await me.field().inputValue() !== idea;) { must(Date.now() < until, 'The second sentence is not in my box'); await me.page.waitForTimeout(100); }
      await me.write(''); await me.page.waitForTimeout(600); must(!await again(), 'Once I had wiped it, my agent wrote to Ava');
      // Her next question comes along by itself. Taken out, my wish is about something else, and the page says so.
      const next = zh ? '那几点？' : 'And at what time?'; await ava.say('ava', next); await me.sees(next); await me.tap('agent'); await me.tap('leaveOut'); await me.field(word('forAgent', { name: 'dots' })).fill(words); await me.tap('writeIt');
      must((await dots.goal()).assist.targetId === null, 'The server does not hear that I took her question out');
    });
    await step('Leo types half a yes: it waits for their tap', async () => {
      const leo = friend('leo'), call = zh ? '周五晚上八点打电话对清单' : 'Call about the list on Friday at 8 pm'; await me.open('leo'); await me.wake(zh ? '和阿乐约个电话，周五晚上八点' : 'Find a time to call Leo, Friday at eight in the evening', 'leo'); const wish = await dots.goal(); await dots.asks('leo', wish, zh ? '帮米粒问一下：周五晚上八点打个电话，行吗？' : 'Asking for Mia: a call on Friday at 8 pm, does that work?');
      const half = await leo.say('leo', zh ? '可以，但要晚一点' : 'Yes, but a bit later'); await dots.brings('leo', wish, call, half, { due: thursday(20 + 24) }); await me.sees(call); await me.tap('works'); await me.page.waitForTimeout(600); await me.seesNot(word('agreed')); must((await leo.results())[0].may.includes('confirm'), 'Leo is not asked, though they said something else'); await leo.answer(); await me.sees(word('agreed'));
    });
    await step('under a card of Leo a no of mine changes nothing, and it tells me what to tap; a yes counts, and the card says which words did it', async () => {
      const leo = friend('leo'), card = async () => (await leo.results()).filter((o) => o.chat === 'stall').at(-1), put = async (hour) => { const q = await leo.say('stall', zh ? '试摆？' : 'Shall we try it out?'); await leo.ask('POST', '/api/conversations/stall/outcomes', { text: zh ? `周四 ${hour}:00 试摆` : `Try-out, Thursday ${hour}:00`, sourceId: q.id, people: ['mia'], due: thursday(hour) }); await me.sees(new RegExp(`${hour}:00`)); };
      await me.open('stall'); await put(18); await me.say(zh ? '周四不行' : "Can't on Thursday"); await me.sees(word('stillWaits')); must((await card()).status === 'proposed', 'My no in the chat did something to the card');
      await put(19); await me.page.waitForTimeout(5200); await me.say(zh ? '行呀' : 'Sure'); await me.sees(word('youSaidYes')); must((await card()).status === 'agreed', 'My yes did not count');
    });
  },
};
