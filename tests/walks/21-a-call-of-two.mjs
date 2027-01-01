import { must } from './walk.mjs';

// How loud it is in somebody's ear for two seconds, from 0 to 1. The microphone here is a beep every second.
export const loud = (who) => who.page.evaluate(async () => {
  const from = [...document.querySelectorAll('audio, video')].filter((m) => !m.muted && m.srcObject?.getAudioTracks().length); if (!from.length) return 0;
  const context = new AudioContext(), ear = context.createAnalyser(), part = new Float32Array(ear.fftSize); let most = 0; await context.resume(); for (const m of from) context.createMediaStreamSource(m.srcObject).connect(ear);
  for (let i = 0; i < 50; i += 1) { await new Promise((done) => setTimeout(done, 40)); ear.getFloatTimeDomainData(part); most = part.reduce((max, v) => Math.max(max, Math.abs(v)), most); } await context.close(); return most;
});
export const calls = async (who, key) => { if (who.phone) await who.tap('more'); await who.tap(key); };

export default {
  n: 21, title: 'A call of two: it rings, we hear each other, I am silent when I want to be, and the chat keeps how long it was', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '方便说两句吗' : 'Can you talk?', 5]] }),
  async run({ me, also, step, word }) {
    const ava = await also('ava'), RUNS = /^\d\d:\d[1-9]$/; await me.open('ava');
    await step('I call Ava: it rings there, and says who it is', async () => { await calls(me, 'voiceCall'); await ava.page.getByRole('button', { name: word('pickUp'), exact: true }).waitFor({ state: 'visible' }); must((await ava.page.getByRole('region', { name: /来电|Incoming/ }).innerText()).includes(word('mia')), 'It does not say that it is me'); });
    await step('Ava picks up: we both see the seconds and hear each other', async () => { await ava.tap('pickUp'); await me.sees(RUNS, 9000); await ava.sees(RUNS); for (const [who, name] of [[ava, 'Ava'], [me, 'I']]) must(await loud(who) > 0.01, `${name} cannot hear anything`); });
    await step('I turn my microphone off: Ava hears nothing, and me again once it is on', async () => { await me.tap('micOff'); await me.page.waitForTimeout(600); must(await loud(ava) < 0.01, 'Ava still hears me'); await me.tap('micOn'); await me.page.waitForTimeout(600); must(await loud(ava) > 0.01, 'Ava does not hear me any more'); });
    await step('I hang up: we are both back in the chat, and it says how long we talked', async () => { await me.tap('hangUp'); for (const who of [me, ava]) { await who.page.getByRole('button', { name: word('hangUp'), exact: true }).waitFor({ state: 'hidden' }); } await ava.open('mia').catch(() => {}); for (const who of [me, ava]) await who.sees(new RegExp(`${word('voiceCall')} · \\d\\d:\\d\\d`)); });
    await step('Ava calls with the camera and I refuse: Ava is told, and it stands in the chat', async () => { await calls(ava, 'videoCall'); await me.tap('refuse'); await ava.sees(word('refused')); await me.sees(word('refusedVideo')); });
    await step('I call and give up before Ava answers: with Ava it stands as missed', async () => { await calls(me, 'voiceCall'); await ava.page.getByRole('button', { name: word('pickUp'), exact: true }).waitFor({ state: 'visible' }); await me.tap('hangUp'); await ava.page.getByRole('button', { name: word('pickUp'), exact: true }).waitFor({ state: 'hidden' }); await ava.sees(word('missedCall')); });
  },
};
