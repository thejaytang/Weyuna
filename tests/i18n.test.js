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
  // A whole string or text of its own: "Invite" inside "Invite a friend" is no use of "Invite".
  const used = (form) => {
    for (let i = everywhere.indexOf(form); i >= 0; i = everywhere.indexOf(form, i + 1)) {
      if (/['"`>]\s*$/.test(everywhere.slice(Math.max(0, i - 40), i)) && /^\s*['"`<]/.test(everywhere.slice(i + form.length, i + form.length + 40))) return true;
    }
    return false;
  };
  const unused = Object.keys(zh).filter((k) => !BUILT.includes(k) && ![k, k.replace(/'/g, "\\'"), k.replace(/"/g, '\\"')].some(used));
  assert.deepEqual(unused, []);
});

test('each Chinese string is written once: a second one with the same key would hide the first', () => {
  const keys = [...readFileSync(`${root}public/i18n.js`, 'utf8').matchAll(/(?:^|[,{])\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_]\w*))\s*:\s*['"]/gm)].map((m) => m[1] ?? m[2] ?? m[3]);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
  assert.equal(keys.length, Object.keys(zh).length);
});

test("every t('...') in the client has a Chinese string", () => {
  const keys = client.flatMap((src) => [...src.matchAll(/\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)].map((m) => (m[1] ?? m[2]).replace(/\\(['"\\])/g, '$1')));
  assert.ok(keys.length > 300);
  assert.deepEqual(keys.filter((k) => !Object.hasOwn(zh, k)), []);
});

test('what is said when something fails has a Chinese string', () => {
  const keys = client.flatMap((src) => [...src.matchAll(/(?:\n\s*|[)}], )'((?:\\.|[^'\\])*)',?\s*\)|(?:showToast|reasonOf)\([^'\n]*'((?:\\.|[^'\\])*)'/g)].map((m) => m[1] ?? m[2]).filter((k) => /^[A-Z].* /.test(k)));
  assert.ok(keys.length > 40, String(keys.length));
  assert.deepEqual([...new Set(keys)].filter((k) => !Object.hasOwn(zh, k)), []);
});

// Owner's decision: the interface says Agent, in both languages. What connects from outside is named (ChatGPT, Claude) or called an app.
// "AI assistant" stands only where someone meets an agent for the first time, to say what that is.
const EXPLAINED = ['For my AI assistant {name}',
  'An agent is your own AI assistant. Once it is connected, it can do things for you in any chat, such as finding a time. Nothing counts until you say yes.',
  "{agent} is {name}'s agent, an AI assistant.", "People's own AI assistants. They see every message here, earlier ones too."];
test('the interface has one word for an agent, and assistant or 助手 only explain it', () => {
  const said = Object.entries(zh).filter(([en, cn]) => /assistant/i.test(en) || cn.includes('助手')).map(([en]) => en);
  assert.deepEqual(said, EXPLAINED);
  const html = read('public', /\.html$/).join('\n').replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/assistant|助手/i.test(html), 'a page still says assistant');
});
