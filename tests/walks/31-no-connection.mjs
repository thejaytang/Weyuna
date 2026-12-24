import { must } from './walk.mjs';

const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export default {
  n: 31, title: 'No connection: what I write goes out later, once and in order, and a goal never becomes a message', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '到哪了' : 'Where are you?', 5]] }),
  async run({ me, server, context, friend, step, zh, word }) {
    const ava = friend('ava'), one = zh ? '在地铁上' : 'On the underground', two = zh ? '还有两站' : 'Two more stops', wish = zh ? '帮我想想晚上吃什么' : 'Think of something for dinner';
    const mine = async () => (await ava.messages('ava')).filter((m) => m.senderId === 'mia');
    await step('I open the chat, and the connection is gone', async () => { await me.open('ava'); await context.setOffline(true); await me.hears(word('offline'), 8000); });
    await step('I write two messages and add a picture; all three stand in the chat', async () => { await me.say(one); await me.sees(one); await me.say(two); await me.sees(two); await me.page.locator('input[type=file]').setInputFiles({ name: 'platform.png', mimeType: 'image/png', buffer: picture }); await me.tap('send'); await me.page.waitForTimeout(500); must(!(await mine()).length, 'Ava has something although I have no connection'); });
    await step('a goal for my agent stays where I wrote it', async () => { await me.tap('agent'); await me.field(word('forAgent', { name: 'dots' })).fill(wish); await me.tap('writeIt').catch(() => {}); await me.page.waitForTimeout(500); });
    await step('the connection is back: Ava has all three, once each and in order', async () => { await context.setOffline(false); for (const until = Date.now() + 15_000; (await mine()).length < 3;) { must(Date.now() < until, `Ava has ${(await mine()).length} of 3 after a quarter of a minute`); await me.page.waitForTimeout(200); } await me.page.waitForTimeout(1500); const got = await mine(); must(got.length === 3 && got[0].text === one && got[1].text === two && got[2].attachments.length === 1, `Ava has: ${got.map((m) => m.text || 'a picture').join(' / ')}`); });
    await step('a line gets through, but the answer to it is lost in a tunnel: Ava has it once', async () => {
      const three = zh ? '到站了' : 'I am there', count = async () => (await mine()).filter((m) => m.text === three).length; let lost = 0;
      await me.page.route('**/api/conversations/ava/messages', async (route) => { if (lost || route.request().method() !== 'POST') return route.fallback(); lost += 1; await route.fetch(); return route.abort('connectionreset'); });
      await me.tap('typing'); await me.say(three); await me.page.waitForTimeout(800); await context.setOffline(true); await me.page.waitForTimeout(600); await context.setOffline(false); await me.page.waitForTimeout(3000);
      must(lost === 1 && await count() === 1, `Ava has it ${await count()} times`); await me.seesNot(word('notSent'));
    });
    await step('and nobody has the words for my agent', async () => { must(!await ava.comesAcross(new RegExp(wish)), 'Ava came across what I wrote to my agent'); });
    await step('Weyuna is started anew while I write: I am still in this chat with my line, and Back leads to my chats', async () => {
      const line = zh ? '我在出口等' : 'I wait at the exit'; await me.write(line); await server.stop(); await server.start();
      for (const until = Date.now() + 15_000; !await me.page.evaluate(() => performance.now() < 4000).catch(() => false);) { must(Date.now() < until, 'The page did not come back'); await me.page.waitForTimeout(200); }
      await me.page.waitForTimeout(1500); must(await me.field().isVisible() && await me.field().inputValue() === line, 'I am out of the chat, or my line is gone'); await me.home(); must(!me.phone || !await me.field().isVisible(), 'Back does not lead to my chats');
    });
  },
};
