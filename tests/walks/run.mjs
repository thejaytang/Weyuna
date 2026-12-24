// npm run walks [-- numbers] [--en|--zh] [--phone|--computer] [--pictures folder]
import { readdirSync, readFileSync } from 'node:fs';
import { browsers, play } from './walk.mjs';

const args = process.argv.slice(2), has = (flag) => args.includes(flag), pictures = has('--pictures') ? args[args.indexOf('--pictures') + 1] : null;
// Several people write in words.mjs, and of a word that stands there twice only the second counts, for every walk.
const words = [...readFileSync(new URL('words.mjs', import.meta.url), 'utf8').matchAll(/(?:[{,]|^)\s*([a-zA-Z]+): \[/gm)].map((m) => m[1]), twice = words.filter((w, i) => words.indexOf(w) !== i);
if (twice.length) { console.log(`words.mjs has twice: ${twice.join(', ')}`); process.exit(1); }
const wanted = args.filter((a) => /^\d+$/.test(a)).map(Number);
const files = readdirSync(new URL('.', import.meta.url)).filter((f) => /^\d\d-.*\.mjs$/.test(f)).sort();
const walks = (await Promise.all(files.map(async (f) => (await import(`./${f}`)).default))).filter((w) => !wanted.length || wanted.includes(w.n));
const { chromium, devices } = await browsers(), browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }); // a microphone and a camera made of beeps and a green picture
let wrong = 0;
for (const walk of walks) for (const day of walk.days ?? [undefined]) {
  const [homeLang, homeDevice] = walk.home ?? ['zh', 'phone'], lang = walk.speaks ?? (has('--en') ? 'en' : has('--zh') ? 'zh' : homeLang), phone = has('--phone') ? true : has('--computer') ? false : homeDevice === 'phone';
  if (walk.only && walk.only !== (phone ? 'phone' : 'computer')) { console.log(`-     ${String(walk.n).padStart(2)} is for a ${walk.only} only`); continue; }
  const began = Date.now(), { trouble, notes, taps } = await play(walk, { browser, devices, lang, phone, pictures, day });
  console.log(`${trouble ? 'WRONG' : 'ok   '} ${String(walk.n).padStart(2)} ${walk.title} (${lang}, ${phone ? 'phone' : 'computer'}${day == null ? '' : `, on a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]}`}; ${taps} taps, ${((Date.now() - began) / 1000).toFixed(0)} s)`);
  if (trouble) { wrong += 1; console.log(`         ${trouble}`); }
  if (has('--steps')) for (const s of notes) console.log(`         ${s.what}: ${s.taps} taps, ${s.seconds.toFixed(1)} s`);
}
await browser.close();
console.log(wrong ? `${wrong} of ${walks.length} went wrong` : `all ${walks.length} went well`);
process.exit(wrong ? 1 : 0);
