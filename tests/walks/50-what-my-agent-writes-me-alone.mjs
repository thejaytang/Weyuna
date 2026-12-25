import { must } from './walk.mjs';

export default {
  n: 50, title: 'What my agent writes me alone stands in the chat, one of two and a group, and the chat goes on; nobody else comes across it', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['leo', 'leo', lang === 'zh' ? '在吗' : 'You there?', 50], ['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, zh }) {
    const dots = agent('mia/dots'), leo = friend('leo');
    for (const [chat, where] of [['leo', 'our chat of two'], ['stall', 'the group']]) {
      const answer = zh ? `桌布和零钱，${chat}` : `The cloth and change, ${chat}`, unasked = zh ? `车位的事你可能想看一眼，${chat}` : `You may want to look at the parking, ${chat}`, next = zh ? `那我九点到，${chat}` : `I am there at nine, ${chat}`;
      await step(`${where}: it answers what I asked it alone`, async () => { await me.open(chat); await me.wake(zh ? '周六要带什么来着' : 'What was I to bring on Saturday?', chat === 'stall' ? 'start' : 'writeIt'); await dots.call('send_message', { chatId: chat, text: answer, replyToId: (await dots.goal()).id }); await me.sees(answer); });
      await step(`${where}: it tells me something nobody asked for`, async () => { await dots.call('send_message', { chatId: chat, text: unasked, private: true }); await me.sees(unasked); });
      await step(`${where}: it asks me something, and the box turns to it by itself; given back it stays my friends' and its button says who gets the words; my answer reaches dots alone`, async () => {
        const asks = zh ? `周六还是周日，${chat}？` : `Saturday or Sunday, ${chat}?`, mine = zh ? `周日吧，${chat}` : `Sunday then, ${chat}`, box = me.page.locator('#message-input'), turned = () => me.page.locator('#goal-to').isVisible(), said = () => me.page.locator('#send-button').innerText();
        await dots.call('send_message', { chatId: chat, text: asks, private: true }); await me.sees(asks); for (const until = Date.now() + 3000; !await turned(); await me.page.waitForTimeout(50)) must(Date.now() < until, 'The box is still the chat\'s');
        await me.page.getByRole('button', { name: zh ? '回到打字' : 'Back to typing', exact: true }).click(); await box.fill(mine); const label = chat === 'stall' ? (zh ? '发到群里' : 'Send to the group') : zh ? '发给阿乐' : 'Send to Leo'; must(await said() === label, `The button says ${await said()}`);
        await box.fill(''); must(!await turned(), 'It turned again'); await me.page.getByRole('button', { name: zh ? '回答 dots' : 'Answer dots', exact: true }).last().click(); await box.fill(mine); await me.tap('tellIt'); must((await dots.goal()).content.text === mine, 'dots did not get my answer'); must(!await leo.comesAcross(new RegExp(mine)), 'Leo came across my answer to dots');
      });
      await step(`${where}: what Leo writes next is there, and Leo came across neither`, async () => { await leo.say(chat, next); await me.sees(next); for (const text of [answer, unasked]) must(!await leo.comesAcross(new RegExp(text)), `Leo came across what my agent wrote me alone: ${text}`); await me.home(); });
    }
  },
};
