import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { oneOffer, sameTime, yesTo } from '../src/typed-yes.js';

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
