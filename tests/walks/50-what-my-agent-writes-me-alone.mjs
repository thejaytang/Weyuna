import { must } from './walk.mjs';

export default {
  n: 50, title: 'What my agent writes me alone stands in the chat, one of two and a group, and the chat goes on; nobody else comes across it', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['leo', 'leo', lang === 'zh' ? '在吗' : 'You there?', 50], ['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const dots = agent('mia/dots'), leo = friend('leo');
    for (const [chat, where] of [['leo', 'our chat of two'], ['stall', 'the group']]) {
      const answer = zh ? `桌布和零钱，${chat}` : `The cloth and change, ${chat}`, unasked = zh ? `车位的事你可能想看一眼，${chat}` : `You may want to look at the parking, ${chat}`, next = zh ? `那我九点到，${chat}` : `I am there at nine, ${chat}`;
      await step(`${where}: it answers what I asked it alone`, async () => { await me.open(chat); await me.wake(zh ? '周六要带什么来着' : 'What was I to bring on Saturday?', chat === 'stall' ? 'askGroup' : 'writeIt'); await dots.call('send_message', { chatId: chat, text: answer, replyToId: (await dots.goal()).id }); await me.sees(answer); });
      await step(`${where}: it tells me something nobody asked for`, async () => { await dots.call('send_message', { chatId: chat, text: unasked, private: true }); await me.sees(unasked); });
      await step(`${where}: it asks me something, and the box turns to it by itself; given back it stays my friends' and its button says who gets the words; my answer reaches dots alone`, async () => {
        const asks = zh ? `周六还是周日，${chat}？` : `Saturday or Sunday, ${chat}?`, mine = zh ? `周日吧，${chat}` : `Sunday then, ${chat}`, box = me.page.locator('#message-input'), turned = () => me.page.locator('#goal-to').isVisible(), said = () => me.page.locator('#send-button').innerText();
        await dots.call('send_message', { chatId: chat, text: asks, private: true }); await me.sees(asks); for (const until = Date.now() + 3000; !await turned(); await me.page.waitForTimeout(50)) must(Date.now() < until, 'The box is still the chat\'s');
        await me.page.getByRole('button', { name: zh ? '回到打字' : 'Back to typing', exact: true }).click(); await box.fill(mine); const label = chat === 'stall' ? (zh ? '发到群里' : 'To group') : zh ? '发给阿乐' : 'To Leo'; must(await said() === label, `The button says ${await said()}`);
        await box.fill(''); must(!await turned(), 'It turned again'); await me.page.getByRole('button', { name: zh ? '回答 dots' : 'Answer dots', exact: true }).last().click(); await box.fill(mine); await me.tap('tellIt'); must((await dots.goal()).content.text === mine, 'dots did not get my answer'); must(!await leo.comesAcross(new RegExp(mine)), 'Leo came across my answer to dots');
      });
      await step(`${where}: the cursor stands in the box to answer dots, and Leo writes something before I begin: what I type then does not stand in the box for my friends`, async () => {
        const asks = zh ? `几点呢，${chat}？` : `And at what time, ${chat}?`, line = zh ? `我到了，${chat}` : `I am here, ${chat}`, box = me.page.locator('#message-input'), turned = () => me.page.locator('#goal-to').isVisible();
        await box.blur(); await dots.call('send_message', { chatId: chat, text: asks, private: true }); await me.sees(asks); await me.page.waitForTimeout(400); must(await turned(), 'The box did not turn');
        await box.click(); await me.page.waitForTimeout(3200); await leo.say(chat, line); await me.sees(line); await me.page.waitForTimeout(300); await me.page.keyboard.type(zh ? '三点，先别说' : 'At three, keep it to yourself'); must(await turned() || !await box.inputValue(), 'What I was about to tell dots stands in the box for my friends'); await box.fill('');
      });
      // Choosing a photo takes a while, and my agent may ask me something meanwhile.
      if (me.phone) await step(`${where}: it asks while I am on my way to a photo for my friends: the plus stays open under my finger, and the photo is theirs`, async () => {
        const [first, second] = zh ? [`带几块布，${chat}？`, `要不要带灯，${chat}？`] : [`How many cloths, ${chat}?`, `Bring a lamp too, ${chat}?`], ask = async (text) => { await dots.call('send_message', { chatId: chat, text, private: true }); await me.sees(text); await me.page.waitForTimeout(400); };
        await me.page.getByRole('button', { name: word('more'), exact: true }).last().tap(); await me.page.waitForTimeout(400); await ask(first); const photos = me.page.getByRole('button', { name: word('photos'), exact: true }).last(); must(await photos.isVisible(), 'The plus has closed');
        const [chooser] = await Promise.all([me.page.waitForEvent('filechooser'), photos.click()]); await ask(second); must(await me.page.locator('#goal-to').isVisible(), 'The box did not turn');
        await chooser.setFiles({ name: 'cloth.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); await me.page.waitForTimeout(600); await me.page.locator('#send-button').click({ timeout: 2000 }).catch(() => { throw new Error('The photo is not in the box'); });
        for (const until = Date.now() + 5000; !(await leo.messages(chat)).filter((m) => m.senderId === 'mia').at(-1)?.attachments?.length; await me.page.waitForTimeout(100)) must(Date.now() < until, 'Leo did not get the photo');
      });
      await step(`${where}: what Leo writes next is there, and Leo came across neither`, async () => { await leo.say(chat, next); await me.sees(next); for (const text of [answer, unasked]) must(!await leo.comesAcross(new RegExp(text)), `Leo came across what my agent wrote me alone: ${text}`); await me.home(); });
    }
    await step('one errand has one box: once Leo has answered, what my agent tells me alone about it stands in the place of its card', async () => {
      const wish = zh ? '问问阿乐周四几点方便' : 'Ask Leo what time on Thursday', asks = zh ? '帮米粒问一下：周四几点方便？' : 'Asking for Mia: what time on Thursday?', tells = zh ? '阿乐周四三点行，你来定吧' : 'Leo can do three on Thursday. The rest is for you', card = me.page.getByRole('article').filter({ hasText: wish });
      await me.open('leo'); await me.wake(wish, 'leo'); const goal = await dots.goal(); await dots.asks('leo', goal, asks); await me.sees(asks); await me.sees(wish); await leo.say('leo', zh ? '三点可以' : 'Three is fine'); await dots.hears('leo'); await dots.call('send_message', { chatId: 'leo', text: tells, replyToId: goal.id, private: true }); await me.sees(tells); await me.page.waitForTimeout(400); const boxes = (await card.allInnerTexts()).map((v) => v.replace(/\s+/g, ' ').trim()); must(boxes.length === 1 && boxes[0].includes(tells), `There stand: ${boxes.join(' | ')}`); /* the one that tells me, with my own words under it */
    });
  },
};
