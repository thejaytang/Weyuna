import { must, sleep } from './walk.mjs';

// So many seconds of a quiet tone, as a recording would arrive.
const tone = (seconds) => { const n = 8000 * seconds, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); for (const [at, v, wide] of [[16, 16, 4], [20, 1], [22, 1], [24, 8000, 4], [28, 8000, 4], [32, 1], [34, 8], [40, n, 4]]) wide ? b.writeUInt32LE(v, at) : b.writeUInt16LE(v, at); b.write('data', 36); for (let i = 0; i < n; i += 1) b[44 + i] = 128 + 20 * Math.sin(i / 4); return b.toString('base64'); };
export default {
  n: 37, title: 'A voice message is a bubble: I see how long it is and that I have not heard it, a tap plays it and another stops it', home: ['zh', 'phone'],
  async run({ me, friend, step, word }) {
    const { page } = me, says = (uid, seconds) => friend(uid).say('ava', '', { attachments: [{ name: `${word('voice')} 0:${String(seconds).padStart(2, '0')}.wav`, type: 'audio/wav', url: `data:audio/wav;base64,${tone(seconds)}` }] });
    const note = (seconds, fresh = false) => page.getByRole('button', { name: `${word('voice')} · 00:${String(seconds).padStart(2, '0')}${fresh ? ` · ${word('notHeard')}` : ''}`, exact: true });
    const tap = async (it) => { await it.waitFor(); await sleep(450); me.taps += 1; await (me.phone ? it.tap() : it.click()); }, plays = (it) => it.evaluate((e) => e.getAttribute('aria-pressed') === 'true'), sound = () => page.evaluate(() => [...document.querySelectorAll('audio')].filter((a) => !a.paused).length);
    await step('Ava sends two, a short one and a long one: I see their seconds, the long one is wider, and I have heard neither', async () => {
      await says('ava', 4); await says('ava', 20); await me.open('ava'); await note(4, true).waitFor().catch(() => { throw new Error('no bubble says that it takes 4 seconds and was not heard'); });
      const [short, long] = [await note(4, true).boundingBox(), await note(20, true).boundingBox()]; must(long.width > short.width + 20 && short.height >= (me.phone ? 40 : 30), `they are ${Math.round(short.width)} and ${Math.round(long.width)} wide`); must(await note(4, true).getByText('4"').isVisible(), 'it does not show its 4 seconds'); must(!await sound(), 'something plays by itself');
    });
    await step('a tap plays it, and it counts as heard', async () => { await tap(note(4, true)); await sleep(500); must(await sound() === 1 && await plays(note(4)), 'it does not play'); });
    await step('the other one takes over: there are never two at once', async () => { await tap(note(20, true)); await sleep(500); must(await sound() === 1 && await plays(note(20)) && !await plays(note(4)), 'two play, or the wrong one'); });
    await step('another tap stops it', async () => { await tap(note(20)); await sleep(400); must(!await sound() && !await plays(note(20)), 'it goes on'); });
    await step('what plays stops when I leave the chat', async () => { await tap(note(20)); await sleep(400); must(await sound() === 1, 'it does not play again'); await me.open('stall'); await sleep(400); must(!await sound(), 'I still hear it in another chat'); await me.open('ava'); await note(20).waitFor(); must(!await plays(note(20)), 'back in the chat it looks as if it played'); });
    await step('one that cannot be played says so, and I have not heard it', async () => {
      await friend('ava').say('ava', '', { attachments: [{ name: `${word('voice')} 0:07.wav`, type: 'audio/wav', url: `data:audio/wav;base64,${Buffer.from(`RIFF1234WAVE${'no sound '.repeat(20)}`).toString('base64')}` }] });
      await tap(note(7, true)); await me.hears(word('cannotPlay')); must(!await sound() && await note(7, true).isVisible() && !await plays(note(7, true)), 'it looks as if it had played');
    });
    await step('the app opened again still knows what I have heard', async () => { await page.reload(); await me.open('ava'); await note(4).waitFor(); must(await note(20).isVisible() && !await note(4, true).count(), 'it counts as not heard again'); });
  },
};
