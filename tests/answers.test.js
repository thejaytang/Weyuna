import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calling, goes, mayAnswer } from '../public/answers.js';

const { lines } = JSON.parse(readFileSync(new URL('./fixtures/plain-answers.json', import.meta.url), 'utf8')), SUNDAY = '帮米粒问一下：周日，行吗？';

test('only what is plainly an answer goes to the agent that asked; what may be one its person is asked about, and nothing else', () => {
  for (const { question, ...is } of lines) for (const [want, said] of Object.entries(is)) assert.deepEqual(said.filter((line) => (goes(question, line) ? 'goes' : mayAnswer(question, line) ? 'asked' : 'left') !== want), [], `${question} ${want}`);
});

test('what others have written since decides too: a bare yes may be for any of it, a day only for a question that it would answer as well; and what is said to somebody else goes to no agent', () => {
  const after = (line, ...since) => goes(SUNDAY, line, { since: since.map((text) => (text === '[photo]' ? { text: '', attachments: [{}] } : { text })) });
  for (const since of [[], ['哈哈哈'], ['周四可以'], ['可以呀', '😂']]) assert.deepEqual([after('好', ...since), after('周六可以', ...since)], [true, true], since.join());
  for (const since of [['我先去洗澡了'], ['[photo]'], ['周四可以', '你们看这个']]) assert.deepEqual([after('好', ...since), after('👌', ...since), after('周六可以', ...since)], [false, false, true], since.join());
  assert.deepEqual([after('周六可以', '周六去爬山吗？'), after('周六可以', '你吃饭了吗？'), goes('帮米粒问一下：出摊谁带什么？', '我带灯', { since: [{ text: '露营谁带什么？' }] })], [false, true, false]);
  const others = [calling(['小雅', 'Ava']), calling(['阿乐', 'Leo'])];
  for (const line of ['小雅，周日行吗', '周日行吗 小雅', '阿乐 周四可以', 'Leo, Sunday works']) assert.deepEqual([goes(SUNDAY, line), goes(SUNDAY, line, { others })], [true, false], line);
  assert.equal(goes(SUNDAY, '我周日可以 小雅也行', { others }), true);
});
