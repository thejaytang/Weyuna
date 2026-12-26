import { must } from './walk.mjs';

// A phone throws a page away when it likes, and changing the person in the demo loads it as well; the address stays. Weyuna has to open from each of them.
export default {
  n: 48, title: 'Weyuna loaded anew on each page under Me, in the contacts and in a chat: it opens again, where I was', home: ['zh', 'phone'],
  evening: () => ({ demo: true }),
  async run({ me, server, step, zh, word }) {
    const { page } = me, rows = page.getByRole('link').filter({ visible: true }), away = zh ? '无法打开 Weyuna' : 'Could not open Weyuna';
    const anew = async (what) => { await page.waitForTimeout(300); const was = await page.title(); await page.reload(); for (const until = Date.now() + 6000; ;) { must(!await page.getByText(away).isVisible(), `Loaded anew at ${what}, it says “${away}”`); if (await page.title() === was) return; must(Date.now() < until, `Loaded anew at ${what} I am somewhere else: ${await page.title()}, not ${was}`); await page.waitForTimeout(100); } };
    await step('the demo opens', async () => { await page.goto(server.base); await me.sees(word('guide')); await page.getByRole('button', { name: word('go') }).first().click(); await me.sees(word('stall')); });
    await step('in a chat', () => anew('the chat'));
    await me.home(); await me.tab('aboutMe'); await page.waitForTimeout(300); const names = (await rows.allInnerTexts()).map((v) => v.split('\n')[0].trim()); must(names.length > 5, `Under Me stand only ${names.join(', ')}`);
    for (const [i, name] of names.entries()) await step(name, async () => { await me.home(); await me.tab('aboutMe'); await rows.nth(i).click(); me.taps += 1; await anew(name); });
    await step('in the contacts', async () => { await me.home(); await me.tab('contacts'); await anew('the contacts'); });
  },
};
