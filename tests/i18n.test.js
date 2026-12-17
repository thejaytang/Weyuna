import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { zh } from '../public/i18n.js';

const root = new URL('..', import.meta.url).pathname;
const read = (dir, pattern) => readdirSync(root + dir).filter((f) => pattern.test(f) && f !== 'i18n.js').map((f) => readFileSync(`${root}${dir}/${f}`, 'utf8'));
const client = read('public', /\.js$/);
const everywhere = [...client, ...read('public', /\.html$/), ...read('src', /\.js$/), readFileSync(`${root}server.js`, 'utf8')].join('\n');
// Keys the client builds at run time.
const BUILT = ['Light', 'Dark', 'System', 'Missed voice call', 'Missed video call', 'Declined voice call', 'Declined video call'];

test('every Chinese string is still used somewhere, so removed features leave no dead copy', () => {
  const unused = Object.keys(zh).filter((k) => !BUILT.includes(k) && ![k, k.replace(/'/g, "\\'"), k.replace(/"/g, '\\"')].some((form) => everywhere.includes(form)));
  assert.deepEqual(unused, []);
});

test("every t('...') in the client has a Chinese string", () => {
  const keys = client.flatMap((src) => [...src.matchAll(/\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)].map((m) => (m[1] ?? m[2]).replace(/\\(['"\\])/g, '$1')));
  assert.ok(keys.length > 300);
  assert.deepEqual(keys.filter((k) => !Object.hasOwn(zh, k)), []);
});

// Owner's decision: the interface says Agent, in both languages. What connects from outside is named (ChatGPT, Claude) or called an app.
test('the interface has one word for an agent: never assistant or 助手', () => {
  const said = Object.entries(zh).filter(([en, cn]) => /assistant/i.test(en) || cn.includes('助手')).map(([en]) => en);
  assert.deepEqual(said, []);
  const html = read('public', /\.html$/).join('\n').replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/assistant|助手/i.test(html), 'a page still says assistant');
});
