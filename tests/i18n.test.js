import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { setLanguage, t, zh } from '../public/i18n.js';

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

test('a name or a number in a Chinese text gets a space beside it only where Han letters meet Latin ones or digits', () => {
  const said = (key, values) => { setLanguage('zh-CN'); try { return t(key, values); } finally { setLanguage('en'); } };
  const of = "{owner}'s {name}", waits = 'Only {name} has not answered yet'; // written with spaces, and without
  assert.deepEqual([said(of, { owner: 'Ava', name: 'dots' }), said(of, { owner: '小雅', name: 'dots' }), said(of, { owner: '小雅', name: '小助' })],
    ['Ava 的 dots', '小雅的 dots', '小雅的小助']);
  assert.deepEqual([said(waits, { name: 'Ava' }), said(waits, { name: '小雅' })], ['就差 Ava 还没回', '就差小雅还没回']);
  assert.equal(said(of, { owner: '<b class="x">小雅</b>', name: '<i>dots</i>' }), '<b class="x">小雅</b>的 <i>dots</i>');
  assert.equal(said('{name}: {text}', { name: '小雅', text: '周五 去吗 ok吗' }), '小雅：周五 去吗 ok吗'); // what a person wrote is theirs
  assert.equal(said('Catch up on {count} new', { count: 3 }), '跟上 3 条新消息');
  assert.equal(t(of, { owner: 'Ava', name: 'dots' }), "Ava's dots");
});

// Owner's decision: the interface says Agent, in both languages. What connects from outside is named (ChatGPT, Claude) or called an app.
// "AI assistant" stands only where someone meets an agent for the first time, to say what that is.
const EXPLAINED = ["People's own AI assistants. Each sees every message here since it came in.",
  "{owner} would like an agent, {name}, to read this chat. It is {owner}'s AI assistant and sees every message here from now on. What it writes is marked AI, and you can end this at any time.",
  "{agent} is {name}'s agent, an AI assistant that {other} let into this chat.",
  'Whoever has not answered by {time} is reminded once in the group by {agent}, your AI assistant, in your words.', '{agent}, your AI assistant,',
  'Only {agent}, your AI assistant, sees this, and it asks you before anything is settled.', 'Only {agent}, your AI assistant, sees this.', 'An agent is your own AI assistant. It can find times and ask around for you. It and the company behind it see only what you give it and what people answer it. What it writes is marked AI, nothing counts until you say yes, and you can disconnect it at any time. Your friends see that you have an AI assistant. The one you tap is the one you connect.',
  'This is an AI assistant that came in with an address from your Weyuna. If it was not you, somebody had that address, or used your phone or computer. Disconnect it, and that is all: the address no longer works.',
  '{names} have AI assistants of their own, which see only the lines the {count} give them.', '{name} has an AI assistant, which sees only the lines {name} gives it.',
  'You are {mia}. Your AI assistant, called an agent here, is dots from ChatGPT. {leo} uses muse from Meta, {sora} uses duet from Claude, {ava} has none yet. Everybody here is a stand-in and follows a script.',
  "{agent} is {name}'s agent, an AI assistant.", "{name}'s AI assistant {agent} is in and sees the messages here from now on", 'Your AI assistant {agent} is in and sees the messages here from now on'];
test('the interface has one word for an agent, and assistant or 助手 only explain it', () => {
  const said = Object.entries(zh).filter(([en, cn]) => /assistant/i.test(en) || cn.includes('助手')).map(([en]) => en);
  assert.deepEqual(said, EXPLAINED);
  const html = read('public', /\.html$/).join('\n').replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!/assistant|助手/i.test(html), 'a page still says assistant');
});
