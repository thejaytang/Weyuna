import { must } from './walk.mjs';

export default {
  n: 51, title: 'Every chat of the demo opens, on Mia\'s phone and on Ava\'s', home: ['zh', 'phone'], evening: () => ({ demo: true }),
  async run({ me, server, step, lang }) {
    const { page } = me;
    for (const uid of ['mia', 'ava']) await step(`as ${uid}`, async () => {
      await page.goto('about:blank'); // or the page of whoever was here before hears of the other person, loads itself again and stops this
      await page.goto(`${server.base}/api/demo-login?as=${uid}&lang=${lang === 'zh' ? 'zh-CN' : 'en'}`); await page.waitForTimeout(800); await page.keyboard.press('Escape'); // the guide
      const chats = await page.evaluate(() => fetch('/api/bootstrap').then((r) => r.json()).then((d) => d.conversations.map((c) => [c.id, c.title, d.messages.findLast((m) => m.conversationId === c.id && m.text && !m.privateTo && !m.negotiationId).text]))); must(chats.length > 1, `${uid} has no chats`);
      for (const [id, title, last] of chats) { await page.goto(`${server.base}/?open=${id}`); await page.waitForTimeout(700); must((await me.screen()).includes(last.split(/@\w+/).at(-1).trim().slice(-8)), `${uid} opens ${title} and does not read the last thing said there`); }
    });
  },
};
