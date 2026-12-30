import { must } from './walk.mjs';

// My agent asks me something alone, and I answer where one answers: in the only field on the screen. That is how a newcomer's 别说，就说我要加班 reached the friend it was
// about. So the field has to be my agent's by itself, or say on its button whose it is; and the measure is that nobody else ever comes across a word meant for my agent.
export default {
  n: 59, title: "My agent asks me alone, and I answer in the one field there is: nobody else comes across a word of it; and while its question waits, the button says who gets what I write to my friends", home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60], ['ava', 'ava', lang === 'zh' ? '贴纸画好了 周六给你看？' : 'The stickers are done, shall I show you on Saturday?', 20]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), ava = friend('ava'), others = [friend('leo'), friend('sora'), ava], own = word('forAgent', { name: 'dots' }), toAva = word('toFriend', { name: word('ava') });
    const wish = zh ? '约个时间看贴纸，周六我临时有事' : 'find a time for the stickers, something came up on Saturday', asks = zh ? '帮米粒问一下：周日看贴纸行吗？' : 'Asking for Mia: the stickers on Sunday?', no = zh ? '别说，就说我要加班' : 'No, just tell them I have to work', day = zh ? '周五五点以后吧，周六要陪我妈去医院' : 'Friday after five, on Saturday I take my mother to the hospital', later = zh ? '那就说周日下午吧' : 'then take Sunday afternoon';
    const button = (name) => page.getByRole('button', { name, exact: true }).last(), stands = (name) => button(name).isVisible(), nobodyHas = async (...words) => { for (const f of others) for (const v of words) must(!await f.comesAcross(new RegExp(v)), `${f.uid} came across "${v}", which was for my agent`); };
    // As somebody does who has not read a word around it: into the field that is there, and then what stands at its end, or Enter.
    const answer = async (words) => { const field = page.getByRole('textbox').last(); await me.look(); await field.click(); await field.fill(words); await page.waitForTimeout(300); if (!me.phone) return page.keyboard.press('Enter'); for (const name of [word('tellIt'), toAva, word('toGroup'), word('send')]) if (await stands(name)) { me.taps += 1; return button(name).tap(); } throw new Error('No button stands at the field'); };
    const asksMe = async (chatId, goal, text) => { await dots.call('send_message', { chatId, text, replyToId: goal.id }); await me.sees(text); await page.waitForTimeout(400); };
    const gets = async (words) => { const goal = await dots.goal(); must(goal.content.text === words, `dots has "${goal.content.text}" and not "${words}"`); return goal; };
    // The box is my agent's: its name, what it asks, and once I have written the button that tells it. No sentence says who reads it.
    const itsOwn = async (asked, ...typed) => { const all = ['@dots', ...typed, `${word('myAI')}${zh ? '：' : ': '}${asked}`].join(' '); for (const until = Date.now() + 3000; ;) { const now = (await page.getByRole('group', { name: own, exact: true }).innerText()).replace(/\s+/g, ' ').trim(); if (now === all) return; must(Date.now() < until, `At the box stands "${now}", and not "${all}"`); await page.waitForTimeout(100); } };
    let goal;
    await step('in the chat with Ava dots asks me alone whether it may say why: I answer in the field there is, dots gets it, and nobody else a word', async () => {
      await me.open('ava'); await me.wake(wish, 'ava'); goal = await dots.goal(); await dots.asks('ava', goal, asks); await me.sees(asks); const back = zh ? '周六不行吗' : 'Not on Saturday?'; await ava.say('ava', back); await me.sees(back); await dots.inbox(); await asksMe('ava', goal, zh ? '小雅问周六怎么了。能说你临时有事吗？' : 'Ava asks about Saturday. Shall I say that something came up?');
      await answer(no); await page.waitForTimeout(700); await nobodyHas(no, wish); goal = await gets(no);
    });
    await step('it asks once more: the field is its own by itself, @dots stands in it, it asks for my answer, its question stands below and no other word, and the button is for dots', async () => {
      const asked = zh ? '那我说你要加班。周日下午还是晚上？' : 'I say that you have to work. Sunday afternoon or evening?'; await asksMe('ava', goal, asked); const field = me.field(own); await field.waitFor({ state: 'visible' }); await page.getByText('@dots', { exact: true }).last().waitFor({ state: 'visible' });
      must(await field.getAttribute('placeholder') === word('yourAnswer'), `The field says "${await field.getAttribute('placeholder')}"`); await itsOwn(asked); await field.fill(later); await itsOwn(asked, word('tellIt')); await field.fill('');
    });
    await step('the keyboard sign gives it back to my friends, and there it stays; as I write, the button says that Ava gets it, and Ava does; so it does beside a voice note', async () => {
      await me.tap('typing'); const soon = zh ? '等我一下' : 'Give me a minute', field = me.field(); await page.waitForTimeout(600); await others[0].say('leo', zh ? '在吗' : 'You there?'); await page.waitForTimeout(3400); // time enough to turn again, and something new on the page must(await field.isVisible() && !await me.field(own).isVisible(), 'The field has turned to dots again');
      await field.fill(soon); await page.waitForTimeout(200); must(await stands(toAva) && !await stands(word('send')), 'The button does not say that Ava gets it'); await button(toAva).click(); await page.waitForTimeout(500); const last = (await ava.messages('ava')).at(-1); must(last.text === soon && last.senderId === 'mia', `Ava has "${last.text}" from ${last.senderId}`);
      await me.tap('record'); const voice = button(`${word('sendVoice')} · ${toAva}`); await voice.waitFor({ state: 'visible' }); must((await voice.innerText()).trim() === toAva, `A voice note says "${await voice.innerText()}"`); await me.tap('cancel');
    });
    await step('I have begun to write to Ava when dots asks: my words stay in the field for Ava, its button says so, and the sign of my agent does not move as I write', async () => {
      const field = me.field(), sign = async () => { const { x, y } = await button(word('agent')).boundingBox(); return [x, y]; }, before = await sign(), begun = zh ? '我看看' : 'Let me see'; await field.fill(begun); const moved = (await sign()).map((v, i) => Math.round(v - before[i])); must(moved.every((v) => Math.abs(v) < 2), `The sign of my agent moves by ${moved} px as I write`);
      await asksMe('ava', goal, zh ? '小雅说周日可以。就定下午三点？' : 'Ava can do Sunday. Shall I take three in the afternoon?'); await page.waitForTimeout(3200); must(await field.isVisible() && await field.inputValue() === begun, 'What I had begun for Ava is not in the field for Ava any more'); must(await stands(toAva), 'The button does not say that Ava gets it');
      await ava.ask('PATCH', '/api/profile', { name: zh ? '小雅的贴纸铺子' : 'Avangeline' }); await me.sees(zh ? '小雅的贴纸铺子' : 'Avangeline'); await field.fill(`${begun}…`); await button(word('toChat')).waitFor({ state: 'visible' }); must(!await stands(word('send')), 'With a long name it only says that it sends'); await ava.ask('PATCH', '/api/profile', { name: word('ava') }); await page.waitForTimeout(500); await field.fill(''); must(!await stands(word('toChat')), 'The button stands there without a word of mine');
    });
    await step('in the group I am about to send when dots asks: under my finger is another button now, and a tap in that moment sends nothing; a moment later the group gets it, as the button says', async () => {
      const cloth = zh ? '桌布我带' : 'I bring the cloth', leo = others[0], has = async () => (await leo.messages('stall')).some((m) => m.text === cloth), press = async () => { const { x, y, width, height } = await button(word('toGroup')).boundingBox(); await (me.phone ? page.touchscreen.tap(x + width / 2, y + height / 2) : page.mouse.click(x + width / 2, y + height / 2)); await page.waitForTimeout(500); };
      await me.open('stall'); await me.wake(zh ? '约个时间试摆一次' : 'find a time to try the stall out'); goal = await dots.goal(); await me.field().fill(cloth); await button(word('send')).waitFor({ state: 'visible' }); await me.look();
      const asking = dots.call('send_message', { chatId: 'stall', text: zh ? '试摆要多久？' : 'How long will it take?', replyToId: goal.id }); await press(); await asking; must(!await has() && await me.field().inputValue() === cloth, 'A tap on the button that had only just come sent my words'); await press(); must(await has(), 'The group does not get what I sent');
    });
    await step('in the group it asks me when I can, and I say more than the others need to know: dots gets it, and nobody else a word; given back, the button says that the group gets what I write', async () => {
      await asksMe('stall', goal, zh ? '你自己哪天有空？' : 'Which day suits you?'); await page.waitForTimeout(3000); /* I have just sent something, and read this first */ await answer(day); await page.waitForTimeout(700); await nobodyHas(day, no, wish); goal = await gets(day);
      const six = zh ? '周五六点行吗？' : 'Friday at six?'; await asksMe('stall', goal, six); await me.field(own).waitFor({ state: 'visible' }); await itsOwn(six); await me.tap('typing'); await me.field().fill(zh ? '灯我也带' : 'and the lamps'); await page.waitForTimeout(200); must(await stands(word('toGroup')) && !await stands(word('send')), 'The button does not say that the group gets it'); await me.field().fill('');
    });
    await step('at the end nobody has come across a word that was for my agent', () => nobodyHas(no, day, later, wish));
  },
};
