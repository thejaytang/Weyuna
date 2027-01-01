import { must } from './walk.mjs';

// The box while it is for my agent explains nothing: its name stands in the field, and what becomes of my words is said by each button's own name. So this walk
// reads every word that stands there, and then looks whether that is what happens.
export default {
  n: 57, title: 'The box for my agent explains nothing: its name stands in the field, each button says by its name what it does, and one switch whether it reminds; that is what happens, and no word of it reaches a chat', home: ['zh', 'phone'], clock: 15.1,
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '想当面给你看 这周哪天有空？' : 'I want to show you in person, which day are you free?', 9]] }),
  async run({ me, friend, agent, also, later, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), others = ['leo', 'sora', 'ava'].map(friend), mine = word('forAgent', { name: 'dots' }), toMe = me.field(mine), box = page.getByRole('group', { name: mine, exact: true });
    const pack = zh ? '周四晚上一起打包' : 'packing together on Thursday evening', lamp = zh ? '灯串他那儿还有没有多的' : 'whether there is a spare string of lights', free = zh ? '周四下午可以' : 'Thursday afternoon is fine', when = zh ? '问苏苏几点到' : 'ask Sora when they come', more = zh ? '停车方便不也问一下' : 'and whether one can park there';
    const idea = zh ? '周四晚上来我家打包不？' : 'Packing at my place on Thursday?', asks = zh ? '帮米粒问一下：你那儿还有多的灯串吗？' : 'Asking for Mia: do you have a string of lights to spare?', toSora = zh ? '帮米粒问一下 苏苏你几点到？' : 'Asking for Mia: Sora, when do you come?';
    const quote = (uid, text) => `${word(uid)}${zh ? '：' : ': '}${text}`, two = (name) => [word('writeIt'), word('goAsk', { name: word(name) })], ready = [word('helpReply'), word('whatMeans')];
    // Every word that stands at the box, in its order, with the grey ones of its field while that is empty. What holds two names together on one line is no word.
    const mayAskFor = (uid) => (uid ? [word('findTimeWith', { name: word(uid) }), word('askThemIf', { name: word(uid) })] : [word('findTime'), word('askIf')]); // what one may ask, while nothing stands there and nothing comes along
    const stands = async (grey, ...lines) => { const all = ['@dots', ...lines].join(' '); for (const until = Date.now() + 3000; ;) { const now = (await box.innerText()).replace(/\s+/g, ' ').replace(/\u2060/g, '').trim(), hint = await toMe.inputValue() ? null : await toMe.getAttribute('placeholder'); if (now === all && hint === (grey && word(grey))) return; must(Date.now() < until, `At the box stands "${now}" with "${hint}" in the field, and not "${all}" with "${grey && word(grey)}"`); await page.waitForTimeout(100); } };
    const nobodyHas = async (...words) => { for (const f of others) for (const v of words) must(!await f.comesAcross(new RegExp(v.replace(/[?？]/g, '.'))), `${f.uid} came across "${v}", which I wrote for my agent`); };
    const brings = zh ? '周六谁带什么？' : 'Who brings what on Saturday?', my = zh ? `你：${brings}` : `You: ${brings}`, times = [word('remindThem'), word('whenTell'), word('tonight'), word('noon')], reminds = page.getByRole('switch', { name: word('remindThem'), exact: true });
    await step('under a question of my own stand that question, a switch whether it reminds, which is on, and two times; with more words the button says that it asks the group', async () => {
      await me.open('stall'); await me.say(brings); await me.tap('agent'); await stands('anythingElse', my, ...times); must(await reminds.isChecked(), 'The switch is off');
      await toMe.fill(more); await stands(null, word('askGroup'), my, ...times); await toMe.fill(''); await stands('anythingElse', my, ...times); await me.tap('typing');
    });
    await step('for the first time in a chat of two: @dots stands in the field where my words begin, and nothing else around it', async () => {
      await me.open('leo'); await me.tap('agent'); await stands('whatToDo', ...mayAskFor('leo'));
      const at = await page.getByText('@dots', { exact: true }).last().boundingBox(), field = await toMe.boundingBox(), begins = await toMe.evaluate((e) => { const s = getComputedStyle(e); return e.getBoundingClientRect().x + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft) + parseFloat(s.textIndent); });
      must(at.x >= field.x && at.y >= field.y && at.y + at.height <= field.y + field.height, '@dots does not stand in the field'); must(begins >= at.x + at.width && begins < at.x + at.width + 20, `My words begin ${Math.round(begins - at.x - at.width)} px behind @dots`);
    });
    await step('what I write gets two buttons with nothing but their names, for the ear too', async () => {
      await toMe.fill(pack); await stands(null, ...two('leo'));
      for (const name of two('leo')) { const said = await page.getByRole('button', { name, exact: true }).evaluate((e) => [e.getAttribute('aria-describedby'), e.title].filter(Boolean).join(' ')); must(!said, `The button "${name}" says as well: ${said}`); }
    });
    await step('I turn it back to the chat, go away and come again: the field for Leo is empty each time, and what I began waits behind the sign of my agent', async () => { const empty = async () => must(await me.field().inputValue() === '', `In the field for Leo stands "${await me.field().inputValue()}"`); await me.tap('typing'); await empty(); await me.open('sora'); await me.open('leo'); await empty(); await me.tap('agent'); must(await toMe.inputValue() === pack, `What I began for dots is "${await toMe.inputValue()}" now`); await nobodyHas(pack); });
    await step('"Write it for me": dots can write to nobody else, its sentence lands in my box, and Leo has it once I send it, from me', async () => {
      await me.tap('writeIt'); const wish = await dots.goal(); must(wish.content.text === pack, `dots got "${wish.content.text}"`); must(!await dots.asks('leo', wish, asks).then(() => true, () => false), 'dots wrote to Leo, though it was for me to see');
      await dots.call('send_message', { chatId: 'leo', text: idea, replyToId: wish.id, draft: true }); for (const until = Date.now() + 4000; await me.field().inputValue() !== idea;) { must(Date.now() < until, 'Its sentence is not in my box'); await page.waitForTimeout(100); }
      await nobodyHas(pack, idea); await me.tap('send'); await page.waitForTimeout(500); const got = (await others[0].messages('leo')).at(-1); must(got.text === idea && got.senderId === 'mia', `Leo has "${got.text}" from ${got.senderId}`);
    });
    await step('"Ask Leo": dots asks them, and on their phone it says that an AI did; what I had written for dots is not there', async () => { await me.tap('agent'); await toMe.fill(lamp); await me.tap('goAsk', { name: word('leo') }); await dots.asks('leo', await dots.goal(), asks); await me.sees(asks); const theirs = await also('leo'); await theirs.open('mia'); await theirs.sees(asks); await theirs.sees('AI · dots'); await nobodyHas(lamp); });
    await step('Ava has asked me something: it comes along below the field, and without a word of mine dots writes or explains; with one I choose, and I can leave the question out', async () => {
      const hers = quote('ava', zh ? '想当面给你看 这周哪天有空？' : 'I want to show you in person, which day are you free?'); await me.open('ava'); await me.tap('agent'); await stands('howReply', hers, ...ready);
      await toMe.fill(free); await stands(null, hers, ...two('ava')); await me.tap('leaveOut'); await stands(null, ...two('ava')); await me.tap('typing');
    });
    await step('in the group: Leo asks me by name, so my agent answers, and the button is Start; without that line it says that the group is asked, and there is no button before there is something to send', async () => {
      const cloth = zh ? '米粒 桌布你带吗？' : 'Mia, do you bring the tablecloth?'; await me.open('stall'); await others[0].say('stall', cloth, { mentions: ['mia'] }); await me.sees(cloth);
      await me.tap('agent'); await stands('howReply', word('start'), quote('leo', cloth), ...ready); await toMe.fill(free); await stands(null, word('start'), quote('leo', cloth)); await toMe.fill(''); await me.tap('leaveOut'); await stands('whatToDo', ...mayAskFor());
      await toMe.fill(when); await stands(null, word('askGroup')); await me.tap('askGroup');
    });
    await step('and the group is asked: dots writes there, Sora and whoever is not meant read it, and of my words for dots nothing', async () => { const wish = await dots.goal(); must(wish.content.text === when, `dots got "${wish.content.text}"`); await dots.asks('stall', wish, toSora); await me.sees(toSora); for (const f of others) must((await f.messages('stall')).some((m) => m.text === toSora && m.senderId === 'mia/dots'), `${f.uid} does not read it`); await nobodyHas(when, more); });
    await step('that dots was here just now it did not say; once that is twelve minutes ago, it does', async () => { await later(12); await me.open('sora'); await me.tap('agent'); await stands('whatToDo', word('lookedIn', { count: '12' }), ...mayAskFor('sora')); await me.tap('typing'); });
    await step('I ask once more, with the switch off: my card names no reminder, at its hour nobody is reminded, and at ten I hear that nobody has answered', async () => {
      const again = zh ? '周日谁开车？' : 'Who drives on Sunday?'; await me.open('stall'); await me.say(again); await me.tap('agent'); await me.look(); await reminds.click(); me.taps += 1; must(!await reminds.isChecked(), 'The switch does not go off'); await me.tap('tonight'); await me.sees(again); await me.seesNot(word('remindsCard'));
      const nobodyIsReminded = async () => must(!(await others[1].messages('stall')).some((m) => m.senderId === 'mia/dots' && m.text.includes(again)), 'Somebody was reminded, though I had switched that off'); await later(5 * 60); await dots.inbox(); await page.waitForTimeout(500); await nobodyIsReminded(); await later(2 * 60 + 5); await me.sees(word('nobodyYet')); await nobodyIsReminded();
    });
    await step('at the end nobody has come across a word that I wrote for dots', () => nobodyHas(pack, lamp, free, when, more));
  },
};
