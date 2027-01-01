import { must } from './walk.mjs';

export default {
  n: 38, title: 'Without the Tab key no ring stands around anything I did not choose; with it I always see where I am', home: ['zh', 'computer'],
  async run({ me, step, zh, word }) {
    const { page } = me, group = zh ? '周日放风筝' : 'Kites on Sunday';
    // What the ring stands around: the name of the control, as one reads or hears it.
    const ringed = () => page.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return a.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? a.getAttribute('aria-label') || a.innerText.trim() || a.tagName : null; });
    const sheet = page.getByRole('dialog', { name: word('bringThem'), exact: true });
    await step('I type the name of a group and press Enter: the invitation opens by itself, and nothing in it is ringed', async () => {
      await me.tap('newChat'); await page.getByRole('menuitem', { name: word('newGroup'), exact: true }).click(); await me.field(word('groupName')).click(); await page.keyboard.type(group); await page.keyboard.press('Enter');
      await sheet.waitFor(); const ring = await ringed(); must(!ring, `a ring stands around "${ring}", which nobody chose`);
    });
    await step('by the Tab key I come to the button that opens it again, and see ✕ ringed when it does', async () => {
      await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' });
      for (let i = 0; await ringed() !== word('bringThem'); i += 1) { must(i < 40, `the Tab key never comes to "${word('bringThem')}"`); await page.keyboard.press('Tab'); }
      await page.keyboard.press('Enter'); await sheet.waitFor(); must(await ringed() === word('close'), `the ring is around "${await ringed()}"`);
    });
    await step('the next Tab leads into the sheet, and Escape back to the button', async () => {
      await page.keyboard.press('Tab'); const next = await ringed(); must(next && next !== word('close'), `the ring is around "${next}"`);
      await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' }); must(await ringed() === word('bringThem'), `closed, the ring is around "${await ringed()}"`);
    });
  },
};
