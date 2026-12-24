import { must } from './walk.mjs';

export default {
  n: 20, title: 'I say something into the phone: thrown away it goes nowhere, sent it arrives, and my friend hears all of it', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '到哪了 说一声' : 'Where are you? Say something', 10]] }),
  async run({ me, friend, step, also, word }) {
    const mine = async () => (await friend('ava').messages('ava')).filter((m) => m.senderId === 'mia');
    await step('I begin, see the seconds run, and throw it away: Ava gets nothing', async () => { await me.open('ava'); await me.tap('record'); await me.sees(/00:01/, 4000); await me.tap('cancel'); await me.page.waitForTimeout(800); must(!(await mine()).length, 'Ava got what I had thrown away'); });
    await step('I say it again and send it: it reaches Ava once, as a sound', async () => { await me.tap('record'); await me.sees(/00:02/, 5000); await me.tap('sendVoice'); for (const until = Date.now() + 6000; !(await mine())[0]?.attachments?.length;) { must(Date.now() < until, 'Ava did not get it'); await me.page.waitForTimeout(200); } const got = await mine(); must(got.length === 1 && /^audio\//.test(got[0].attachments[0].type), `Ava got ${got.length} messages, the first is ${got[0].attachments[0].type}`); });
    await step('Ava sees how long it is, taps it, and hears it to the end', async () => { const ava = await also('ava'); await ava.open('mia'); const note = ava.page.getByRole('button', { name: new RegExp(`^${word('voiceNote')} · 00:0[2-4]`) }).last(), plays = () => note.evaluate((e) => e.getAttribute('aria-pressed') === 'true' && [...document.querySelectorAll('audio')].some((a) => !a.paused && a.currentTime > 0)); await note.waitFor({ state: 'visible' }).catch(() => { throw new Error('Nothing there says how long it is'); }); await note.click(); await ava.page.waitForTimeout(700); must(await plays(), 'It does not play'); for (const until = Date.now() + 8000; await note.getAttribute('aria-pressed') === 'true';) { must(Date.now() < until, 'It does not come to an end'); await ava.page.waitForTimeout(100); } });
  },
};
