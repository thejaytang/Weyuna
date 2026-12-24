import { must } from './walk.mjs';

export default {
  n: 20, title: 'I say something into the phone: thrown away it goes nowhere, sent it arrives, and my friend hears all of it', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '到哪了 说一声' : 'Where are you? Say something', 10]] }),
  async run({ me, friend, step, also, word }) {
    const mine = async () => (await friend('ava').messages('ava')).filter((m) => m.senderId === 'mia');
    await step('I begin, see the seconds run, and throw it away: Ava gets nothing', async () => { await me.open('ava'); await me.tap('record'); await me.sees(/00:01/, 4000); await me.tap('cancel'); await me.page.waitForTimeout(800); must(!(await mine()).length, 'Ava got what I had thrown away'); });
    await step('I say it again and send it: it reaches Ava once, as a sound', async () => { await me.tap('record'); await me.sees(/00:02/, 5000); await me.tap('sendVoice'); for (const until = Date.now() + 6000; !(await mine())[0]?.attachments?.length;) { must(Date.now() < until, 'Ava did not get it'); await me.page.waitForTimeout(200); } const got = await mine(); must(got.length === 1 && /^audio\//.test(got[0].attachments[0].type), `Ava got ${got.length} messages, the first is ${got[0].attachments[0].type}`); });
    await step('Ava sees how long it is, presses play, and hears it to the end', async () => { const ava = await also('ava'); await ava.open('mia'); const note = ava.page.getByLabel(new RegExp(`^${word('voiceNote')} · `)).last(); await note.waitFor({ state: 'visible' }); must(/0:0[2-4]/.test(await note.getAttribute('aria-label')), `It says: ${await note.getAttribute('aria-label')}`); const box = await note.boundingBox(); await ava.page.mouse.click(box.x + 24, box.y + box.height / 2); await ava.page.waitForTimeout(700); must(await note.evaluate((a) => !a.paused && a.currentTime > 0), 'It does not play'); await note.evaluate((a) => new Promise((done, fail) => { a.onended = done; setTimeout(() => fail(new Error('It does not come to an end')), 8000); })); });
  },
};
