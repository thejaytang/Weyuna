// The tests and the walks as if it were another moment, so that what holds only until Thursday is found before the Friday.
//   npm run test:days                                          all tests on each of the MOMENTS
//   npm run test:days -- 2027-01-01T15:00 tests/demo.test.js   some of them, at a moment of one's own; "2026-12-31T23:58 Asia/Shanghai" for another zone
//   npm run test:days -- 30 45                                 these walks (tests/walks) on each of the MOMENTS
// Every test file, or walk, begins at that moment by the clock of its zone, and time goes on from there; a server that it starts has the same clock.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { TEST_NOW, NODE_TEST_CONTEXT, TEST_AHEAD } = process.env, Real = Date, WALKS = fileURLToPath(new URL('./walks/run.mjs', import.meta.url));
if (TEST_NOW && (NODE_TEST_CONTEXT || TEST_AHEAD || process.argv[1] === WALKS)) {
  process.env.TEST_AHEAD ??= String(Real.parse(TEST_NOW) - Real.now()); // whatever is started from here has it from here
  const ahead = Number(process.env.TEST_AHEAD), now = () => Real.now() + ahead;
  globalThis.Date = new Proxy(Real, {
    construct: (_, given, as) => Reflect.construct(Real, given.length ? given : [now()], as),
    apply: () => new Real(now()).toString(),
    get: (_, key) => (key === 'now' ? now : Real[key]),
  });
}

// Each day of a week over the turn of the year, and the minutes around its midnight, in London and far from it.
const MOMENTS = ['2026-12-27T15:00', '2026-12-28T15:00', '2026-12-29T15:00', '2026-12-30T15:00', '2026-12-31T15:00', '2027-01-01T15:00', '2027-01-02T15:00', '2026-12-31T23:58', '2027-01-01T00:03',
  '2026-12-31T23:58 Asia/Shanghai', '2027-01-01T00:03 Asia/Shanghai', '2026-12-31T23:58 America/Los_Angeles', '2027-01-01T00:03 America/Los_Angeles'];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const given = process.argv.slice(2), moments = given.filter((v) => /^\d{4}-/.test(v)), rest = given.filter((v) => !/^\d{4}-/.test(v)), walks = rest.some((v) => /^\d{1,2}$/.test(v)); let wrong = 0;
  for (const moment of moments.length ? moments : MOMENTS) {
    const [now, TZ = 'UTC'] = moment.split(' '), began = Real.now(), child = spawn(process.execPath, walks ? [WALKS, ...rest] : ['--test', '--test-reporter=tap', ...rest], { env: { ...process.env, TEST_NOW: now, TZ, NODE_OPTIONS: `--import=${import.meta.url}` }, stdio: ['ignore', 'pipe', 'inherit'] }); let said = '';
    child.stdout.on('data', (v) => { said += v; }); await new Promise((done) => { child.on('close', done); });
    const failed = walks ? [...said.matchAll(/^WRONG[^\n]*\n[^\n]*/gm)].map(([v]) => v) : [...said.matchAll(/^ *not ok \d+ - (.*)$/gm)].map(([, name]) => name), passed = walks ? (said.match(/^ok /gm) ?? []).length : /^# pass (\d+)/m.exec(said)?.[1];
    console.log(`${failed.length || !Number(passed) ? 'WRONG' : 'ok   '} ${now.replace('T', ' ')} ${TZ}, a ${new Real(now).toLocaleDateString('en', { weekday: 'long' })}: ${passed} pass (${((Real.now() - began) / 1000).toFixed(0)} s)`); for (const what of failed) console.log(`      ${what}`); wrong += failed.length || !Number(passed) ? 1 : 0;
  }
  process.exit(wrong ? 1 : 0);
}
