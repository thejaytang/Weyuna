import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agentSend } from '../src/agents.js';
import { handleMcp } from '../src/mcp.js';
import { oneOffer, sameTime, yesTo } from '../src/typed-yes.js';
import { Store } from './world.js';

const { lines, offers, noOffers, cards } = JSON.parse(readFileSync(new URL('./fixtures/typed-yes.json', import.meta.url), 'utf8'));
const names = ['米粒', '小雅', '阿乐', '苏苏', '周一鸣', 'dots', 'Mia', 'Leo', 'Ava', 'Sora'];

test('a typed yes counts where it can mean only one thing; everything else waits for the tap', () => {
  const wrong = [];
  for (const { question, yes, waits } of lines) {
    const asker = question.includes('阿乐') ? ['米粒', 'Mia', '阿乐', 'dots'] : ['米粒', 'Mia'], counts = (said) => yesTo(question, said, { names, asker });
    wrong.push(...yes.filter((said) => !counts(said)), ...waits.filter(counts));
  }
  wrong.push(...offers.filter((q) => !oneOffer(q, { names })), ...noOffers.filter((q) => oneOffer(q, { names })), ...cards.filter(([card, want]) => sameTime(lines[0].question, card, { names }) !== want).map(([card]) => card));
  assert.deepEqual(wrong, []);
});

// As one large pattern this rule hung for minutes on 70 characters, and the server with it: it is read piece by piece, and stays so.
test('no text, however odd, keeps the server busy', () => {
  const bits = ['行', '可以', '好', '嗯', '哈', ' ', '，', '？', '周四', '三点', '下午', '那天', '到时候', '我', '就', '都', '带', '见', '(', '（', '[', '{', '\\', '.', '-', 'a', 'ok ', "i'll ", 'see you ', 'and ', 'bring ', '3 ', '15:00 ', '👍', '@小雅 ', '@', '\n', '把', '给你', '帮', '：', '十', '点', '不'];
  const odd = bits.flatMap((bit, i) => [70, 2000].flatMap((n) => [bit.repeat(n), `行呀 ${(bit + bits[(i * 7 + 3) % bits.length]).repeat(n)}`, bits.map((_, k) => bits[(i * k + i) % bits.length].repeat(1 + (i % 9))).join('').repeat(n)].map((text) => text.slice(0, n))));
  let slowest = 0;
  for (const text of odd) for (const run of [() => yesTo(lines[0].question, text, { names, asker: ['米粒'] }), () => yesTo(lines[1].question, text, { names, asker: ['Mia'] }), () => oneOffer(text, { names }), () => sameTime(lines[0].question, text, { names })]) {
    const from = performance.now();
    run();
    slowest = Math.max(slowest, performance.now() - from);
  }
  assert.ok(odd.length > 250 && slowest < 100, `${odd.length} texts, the slowest took ${slowest.toFixed(1)} ms`);
});

// Mia's dots asked Ava for one time (chat-mia), or the group what each brings (chat-studio); behind one switch, off until it is decided.
async function asked({ typedYes = true, saidYes, chat = 'chat-mia' } = {}) {
  const store = new Store({ demoReplies: false, typedYes, saidYes }), s = store.state, c = s.conversations.find((v) => v.id === chat), dots = s.agents.find((a) => a.uid === 'mia/dots');
  const as = (uid, f) => store.requestUser.run(uid, f), say = (uid, text, more) => as(uid, () => store.sendMessage(chat, { text, ...more }));
  let n = 0;
  const write = (text, more) => agentSend(store, dots, c, { text, clientMessageId: `d${++n}`, ...more }), card = (uid) => as(uid, () => store.snapshot()).conversations.find((v) => v.id === chat).outcomes.at(-1);
  const propose = (input) => store.proposeOutcome(chat, { kind: 'plan', ...input }, dots), yes = (uid, o) => as(uid, () => store.respondOutcome(chat, o.id, { action: 'confirm' }));
  return { store, s, c, dots, as, say, write, propose, yes, card };
}
// Thursday next week at three, by this computer's clock.
const thursday = () => { const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7) + 7); d.setHours(15, 0, 0, 0); return d.toISOString(); };

test('one friend typed yes to the one time she was asked for: the owner sees it and settles it alone', async () => {
  const run = async ({ said, text = 'Thursday 15:00, see the stickers', ...more }) => {
    const f = await asked(more), ask = await f.say('ava', 'When do we look at the stickers?');
    await f.as('mia', () => f.store.giveGoal('chat-mia', { agentUid: 'mia/dots', messageId: ask.id, text: 'Thursday' }));
    await f.write('Asking for Mia: Thursday at 3 pm, does that suit you?', { replyToId: ask.id, mentions: ['ava'] });
    for (const line of said) await f.say(line.by ?? 'ava', line.text ?? line, line.more);
    const { outcome } = await f.propose({ text, due: thursday(), sourceId: ask.id }), before = f.card('mia').typed;
    await f.yes('mia', outcome);
    return { ...f, before, now: f.card('ava') };
  };
  const { before, now } = await run({ said: ['works for me', 'see you Thursday!'] });
  assert.deepEqual([before, now.status, now.confirmedBy, now.typed], [{ ava: 'see you Thursday!' }, 'agreed', ['ava', 'mia'], { ava: 'see you Thursday!' }]);
  for (const other of [{ said: ['works for me', 'but I have to leave at four'] }, { said: ['maybe'] }, { said: ['works for me'], text: 'Thursday 15:30, see the stickers' }, { said: ['works for me'], text: 'Thursday 15:00, at my place' },
    { said: ['works for me'], text: 'Thursday 15:00, with Ava' }, { said: ['works for me'], typedYes: false }]) {
    const { before: seen, now: waits } = await run(other);
    assert.deepEqual([seen, waits.status, waits.confirmedBy], [undefined, 'proposed', ['mia']], JSON.stringify(other));
  }
  // Under the card itself a yes is her tap; anything else is talk.
  const late = await run({ said: [] });
  await late.say('ava', 'let me look');
  assert.equal(late.card('ava').status, 'proposed');
  const other = await run({ said: [] });
  await other.say('ava', 'works for me');
  assert.deepEqual([other.card('mia').status, other.card('mia').typed], ['agreed', { ava: 'works for me' }]);
});

test('what each typed for a list is their yes to it, if they typed it themselves after they were asked', async () => {
  const f = await asked({ chat: 'chat-trip', typedYes: false, saidYes: true });
  f.c.openAgents.push('mia/dots');
  const early = await f.say('leo', 'I have a table'), ask = await f.say('mia', 'Who brings what on Saturday?', { mentions: [] });
  await f.as('mia', () => f.store.giveGoal('chat-trip', { agentUid: 'mia/dots', messageId: ask.id }));
  const [table, stickers] = [await f.say('leo', 'the table'), await f.say('ava', 'stickers')], list = (said) => f.propose({ text: 'Saturday\nLeo: table\nAva: stickers', sourceId: ask.id, people: ['ava', 'leo'], said });
  for (const wrong of [{ leo: early.id }, { leo: stickers.id }, { mia: ask.id }, { nobody: table.id }]) await assert.rejects(list(wrong), { status: 400 });
  const { outcome } = await list({ leo: table.id, ava: stickers.id });
  await f.yes('mia', outcome);
  assert.deepEqual([f.card('leo').status, f.card('leo').typed], ['agreed', { leo: 'the table', ava: 'stickers' }]);
  // The two have a switch each. Without this one no agent is told of it, and one that names somebody all the same is told so.
  const tool = async (store, method, params = {}) => (await handleMcp(store, store.state.agents.find((a) => a.uid === 'mia/dots'), { jsonrpc: '2.0', id: 1, method, params }, 'http://localhost')).result;
  for (const [typedYes, saidYes] of [[true, true], [true, false], [false, true], [false, undefined]]) {
    const { store } = await asked({ typedYes, saidYes }), { said } = (await tool(store, 'tools/list')).tools.find((v) => v.name === 'propose_outcome').inputSchema.properties;
    assert.equal(Boolean(said), Boolean(saidYes), `${typedYes} ${saidYes}`);
    if (!said) assert.match((await tool(store, 'tools/call', { name: 'propose_outcome', arguments: { said: {} } })).content[0].text, /has no argument said/);
  }
});
