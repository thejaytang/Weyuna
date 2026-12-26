import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as view from '../public/chat-view.js';
import * as typed from '../src/typed-yes.js';
import { sensitive } from '../src/agents.js';

// Where a pattern has a + within a +, each further letter of a line that fits it almost doubles the time: thirty-five times 啊, or x, and the server answers nobody for minutes, and again for every page that
// shows the line. So everything that reads people's words is given a line of each word, letter and sign that stands in the patterns, over and over, with an end that does not fit.
const names = { mia: ['米粒', 'Mia'], leo: ['阿乐', 'Leo'] }, day = '帮米粒问一下：周六下午两点，行吗？', things = '周六谁带什么？', card = '周六 14:00 试摆';
const about = { names: ['米粒', 'Leo'], hers: ['米粒'], asker: ['Leo'], asked: '2026-12-25T10:00:00Z', typed: '2026-12-25T10:05:00Z', before: '2027-01-01T00:00:00Z', zone: 'Asia/Shanghai', due: '2026-12-26T06:00:00Z', matter: '' };
const reads = {
  answersUnder: (v) => typed.answersUnder(day, v), answersThings: (v) => typed.answersUnder(things, v), isLine: (v) => typed.isLine(v, things), brings: typed.brings, isThing: typed.isThing, otherwise: (v) => typed.otherwise(card, v, about),
  aboutCard: (v) => typed.aboutCard(v, card, about), onceMore: typed.onceMore, yesTo: (v) => typed.yesTo(day, v, about), yesUnder: (v) => typed.yesUnder(card, v, about), asQuestion: (v) => typed.yesTo(v, '可以', about), momentIn: (v) => typed.momentIn(v, about), notAsSaid: (v) => typed.notAsSaid(v, card, about),
  nodders: (v) => typed.nodders(`${things}\n阿乐：${v}`, things, {}, names), isAnswer: (v) => view.isAnswer({ text: v }, day), asksSomething: view.asksSomething, asksOthers: view.asksOthers, asksWhen: view.asksWhen, asksTheSame: (v) => view.asksTheSame(v, v), confides: view.confides, withoutForWhom: view.withoutForWhom, withoutNames: (v) => view.withoutNames(`hello ${v}`), sensitive,
};

test('no line made of one piece over and over keeps anybody waiting', () => {
  // The lines of the sources that hold a pattern: each letter in them, and each word of Latin letters.
  const source = ['../public/chat-view.js', '../src/typed-yes.js'].map((file) => readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter((line) => /[=(,] ?\/(?![/*]).*\/[gimsuy]*|RegExp\(/.test(line) && !line.startsWith('//')).join('\n')).join('\n');
  const pieces = new Set([...source.match(/(?<![a-z])[a-z]{1,9}(?![a-z])/gi).map((v) => v.toLowerCase()), ...source.match(/\p{sc=Han}/gu), ...'abcdefghijklmnopqrstuvwxyz0123456789 \n\t,，.。!！?？:：;-~…@#&+/()（）"“']);
  const time = (read, line) => { const at = performance.now(); read(line); return performance.now() - at; };
  for (const piece of pieces) for (const [name, read] of Object.entries(reads)) {
    const line = `${piece.repeat(24)}好a`;
    if (time(read, line) > 100) assert.ok(Math.min(time(read, line), time(read, line)) < 100, `${name} takes too long for ${JSON.stringify(line)}`); // twice more: the machine may have been busy
  }
});
