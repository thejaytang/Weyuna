import { must } from './walk.mjs';

// The box while it is for my agent says as little as it can: a name in the field, one grey line, a few words in each button. Every one of them is a
// promise, so this walk reads them to the letter, and then looks whether that is what happens.
export default {
  n: 57, title: 'The box for my agent: its name stands in the field, one grey line says who reads it and whom it asks, each button what it does, and nothing else; that is what happens, and no word of it reaches a chat', home: ['zh', 'phone'], clock: 15.1,
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '想当面给你看 这周哪天有空？' : 'I want to show you in person, which day are you free?', 9]] }),
  async run({ me, friend, agent, also, later, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), others = ['leo', 'sora', 'ava'].map(friend), who = { agent: 'dots' }, mine = word('forAgent', { name: 'dots' }), toMe = me.field(mine), box = page.getByRole('group', { name: mine, exact: true });
    const pack = zh ? '周四晚上一起打包' : 'packing together on Thursday evening', lamp = zh ? '灯串他那儿还有没有多的' : 'whether there is a spare string of lights', free = zh ? '周四下午可以' : 'Thursday afternoon is fine', when = zh ? '问苏苏几点到' : 'ask Sora when they come', more = zh ? '停车方便不也问一下' : 'and whether one can park there';
    const idea = zh ? '周四晚上来我家打包不？' : 'Packing at my place on Thursday?', asks = zh ? '帮米粒问一下：你那儿还有多的灯串吗？' : 'Asking for Mia: do you have a string of lights to spare?';
    const quote = (uid, text) => `${word(uid)}${zh ? '：' : ': '}${text}`, two = (name) => [word('writeIt'), word('intoBox'), word('goAsk', { name: word(name) }), word('saysAI')], then = (line) => `${word('onlyIt', who)}${zh ? '' : ' '}${line}`, firstTime = `${word('firstTime', who)}${zh ? '' : ' '}${word('nothingElse')}`;
    // Every word that stands at the box, in its order. What holds two names together on one line is no word.
    const stands = async (...lines) => { const all = lines.join(' '); for (const until = Date.now() + 3000; ;) { const now = (await box.innerText()).replace(/\s+/g, ' ').replace(/\u2060/g, '').trim(); if (now === all) return; must(Date.now() < until, `At the box stands "${now}", and not "${all}"`); await page.waitForTimeout(100); } };
    const nobodyHas = async (...words) => { for (const f of others) for (const v of words) must(!await f.comesAcross(new RegExp(v.replace(/[?？]/g, '.'))), `${f.uid} came across "${v}", which I wrote for my agent`); };
    const brings = zh ? '周六谁带什么？' : 'Who brings what on Saturday?', all = { names: zh ? '阿乐、苏苏、小雅' : 'Leo, Sora, and Ava', time: zh ? '今晚 7 点' : '7 tonight' }, my = zh ? `你：${brings}` : `You: ${brings}`, ends = [word('tapTime'), word('tonight'), word('noon')];
    await step('under a question of my own: whom dots reminds, when and in whose words, and the first time who dots is; with more words, that it asks those now; and I may want no reminder', async () => {
      await me.open('stall'); await me.say(brings); await me.tap('agent'); await stands('@dots', my, word('remindsFirst', { ...all, ...who }), word('noReminder'), ...ends);
      await toMe.fill(more); await stands('@dots', word('start'), my, `${word('firstSees', who)}${zh ? '' : ' '}${word('asksNow', all)}`, word('noReminder'), ...ends); await toMe.fill('');
      await me.tap('noReminder'); await stands('@dots', my, word('remindsNobody'), word('remindOnce'), ...ends); await me.tap('remindOnce'); await stands('@dots', my, word('remindsFirst', { ...all, ...who }), word('noReminder'), ...ends); await me.tap('typing');
    });
    await step('for the first time in a chat of two: @dots stands in the field where my words begin, nothing above it, and the line below says who that is, and that it sees nothing else of this chat', async () => {
      await me.open('leo'); await me.tap('agent'); await stands('@dots', firstTime);
      const at = await page.getByText('@dots', { exact: true }).last().boundingBox(), field = await toMe.boundingBox(), begins = await toMe.evaluate((e) => { const s = getComputedStyle(e); return e.getBoundingClientRect().x + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft) + parseFloat(s.textIndent); });
      must(at.x >= field.x && at.y >= field.y && at.y + at.height <= field.y + field.height, '@dots does not stand in the field'); must(begins >= at.x + at.width && begins < at.x + at.width + 20, `My words begin ${Math.round(begins - at.x - at.width)} px behind @dots`);
    });
    await step('what I write gets two buttons, and in each stands what becomes of it, for the ear too', async () => {
      await toMe.fill(pack); await stands('@dots', firstTime, ...two('leo'));
      for (const [key, does] of [['writeIt', 'intoBox'], ['goAsk', 'saysAI']]) { const it = page.getByRole('button', { name: word(key, { name: word('leo') }), exact: true }), said = (await it.innerText()).replace(/\s+/g, ' ').trim(), heard = await it.evaluate((e) => document.getElementById(e.getAttribute('aria-describedby'))?.textContent); must(said === `${word(key, { name: word('leo') })} ${word(does)}` && heard === word(does), `The button says "${said}", and to the ear "${heard}"`); }
    });
    await step('I turn it back to the chat, go away and come again: the field for Leo is empty each time, and what I began waits behind the sign of my agent', async () => { const empty = async () => must(await me.field().inputValue() === '', `In the field for Leo stands "${await me.field().inputValue()}"`); await me.tap('typing'); await empty(); await me.open('sora'); await me.open('leo'); await empty(); await me.tap('agent'); must(await toMe.inputValue() === pack, `What I began for dots is "${await toMe.inputValue()}" now`); await nobodyHas(pack); });
    await step('"Write it for me": dots can write to nobody else, its sentence lands in my box, and Leo has it once I send it, from me', async () => {
      await me.tap('writeIt'); const wish = await dots.goal(); must(wish.content.text === pack, `dots got "${wish.content.text}"`); must(!await dots.asks('leo', wish, asks).then(() => true, () => false), 'dots wrote to Leo, though it was for me to see');
      await dots.call('send_message', { chatId: 'leo', text: idea, replyToId: wish.id, draft: true }); for (const until = Date.now() + 4000; await me.field().inputValue() !== idea;) { must(Date.now() < until, 'Its sentence is not in my box'); await page.waitForTimeout(100); }
      await nobodyHas(pack, idea); await me.tap('send'); await page.waitForTimeout(500); const got = (await others[0].messages('leo')).at(-1); must(got.text === idea && got.senderId === 'mia', `Leo has "${got.text}" from ${got.senderId}`);
    });
    await step('"Ask Leo": dots asks them, and on their phone it says that an AI did; what I had written for dots is not there', async () => { await me.tap('agent'); await toMe.fill(lamp); await me.tap('goAsk', { name: word('leo') }); await dots.asks('leo', await dots.goal(), asks); await me.sees(asks); const theirs = await also('leo'); await theirs.open('mia'); await theirs.sees(asks); await theirs.sees('AI · dots'); await nobodyHas(lamp); });
    await step('from then on the line is shorter, since I know who dots is', async () => { await me.tap('agent'); await stands('@dots', word('onlyItAsks', who)); await me.tap('typing'); });
    await step('Ava has asked me something: it comes along below the field, and without a word of mine dots only writes; with one I choose, and I can leave the question out', async () => {
      const hers = quote('ava', zh ? '想当面给你看 这周哪天有空？' : 'I want to show you in person, which day are you free?'); await me.open('ava'); await me.tap('agent'); await stands('@dots', hers, then(word('itWrites')), word('helpReply'), word('whatMeans'));
      await toMe.fill(free); await stands('@dots', hers, word('onlyItAsks', who), ...two('ava')); await me.tap('leaveOut'); await stands('@dots', word('onlyItAsks', who), ...two('ava')); await me.tap('typing');
    });
    await step('in the group the line says whom it asks: Leo gets an answer, everybody a question, or Sora alone while the others read it; and there is no Start before there is something to send', async () => {
      const cloth = zh ? '米粒 桌布你带吗？' : 'Mia, do you bring the tablecloth?'; await me.open('stall'); await me.tap('agent'); await stands('@dots', my, word('remindsNext', all), word('noReminder'), ...ends); await me.tap('typing'); await others[0].say('stall', cloth, { mentions: ['mia'] }); await me.sees(cloth);
      await me.tap('agent'); await stands('@dots', word('start'), quote('leo', cloth), then(word('answersFor', { name: word('leo') })), word('helpReply'), word('whatMeans'));
      await me.tap('leaveOut'); await stands('@dots', then(word('asksOthers'))); await toMe.fill(when); await stands('@dots', word('start'), word('asksSome', { names: word('sora'), others: zh ? '阿乐、小雅' : 'Leo and Ava' })); await me.tap('start'); must((await dots.goal()).content.text === when, 'dots did not get it');
    });
    await step('that dots was here just now it did not say; once that is twelve minutes ago, it does', async () => { await later(12); await me.open('sora'); await me.tap('agent'); await stands('@dots', word('lookedIn', { count: '12' }), word('onlyItAsks', who)); });
    await step('at the end nobody has come across a word that I wrote for dots', () => nobodyHas(pack, lamp, free, when, more));
  },
};
