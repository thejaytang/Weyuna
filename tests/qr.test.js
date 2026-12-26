import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { qrCode } from '../public/qr.js';
import { inTerminal } from '../server.js';

// The codes expected here are those of the npm package qrcode 1.5.4, not ours. While this was written, ours were the same as those in
// every cell, in all sizes and under all eight masks, and a reader (jsQR) read them.
test('a QR code is the one that another encoder makes', () => {
  const rows = (text) => qrCode(text).map((row) => row.map(Number).join(''));
  assert.equal(rows('weyuna').map((row) => parseInt(row, 2).toString(16).padStart(6, '0')).join(' '), '1fd47f 105841 175c5d 174d5d 17595d 104f41 1fd57f 000b00 13f597 '
    + '0a215c 1744d7 1da607 0be041 001f00 1fd5fc 1053bc 175363 175f04 174c57 1048df 1fd600');
  for (const [url, known] of [['http://192.168.1.23:3000/?device=abcdefghijklmnopqrstuv', '53802bc00f0365b7dfc957293be882227b31d16b03d05dcdaab909f628c981b3'],
    ['https://weyuna.tail1234ab.ts.net/?device=0123456789_-ABCDEFGHIJ', '347863d673f2dff346f178abcb7079cb9fb5ac82f3e53a13d4ccc2d6ac6bdcaf']]) {
    assert.equal(createHash('sha256').update(rows(url).join('\n')).digest('hex'), known);
  }
  assert.equal(qrCode('x'.repeat(106)).length, 41);
  assert.equal(qrCode('x'.repeat(107)), null);
});

test('in the terminal it is the same code, black on white with a white edge all round, two rows to a line', () => {
  for (const url of ['http://192.168.1.23:3000/?device=abcdefghijklmnopqrstuv', 'https://weyuna.tail1234ab.ts.net/?device=0123456789_-ABCDEFGHIJ']) {
    const code = qrCode(url), size = code.length, lines = inTerminal(url).split('\n').map((line) => /^\x1b\[38;5;16;48;5;231m([ ▀▄█]+)\x1b\[0m$/.exec(line)[1]);
    const rows = lines.flatMap((line) => ['▀█', '▄█'].map((dark) => [...line].map((v) => dark.includes(v))));
    assert.deepEqual(rows.slice(2, size + 2).map((row) => row.slice(2, size + 2)), code);
    const edge = [...rows.slice(0, 2), ...rows.slice(size + 2), ...rows.map((row) => [...row.slice(0, 2), ...row.slice(size + 2)])];
    assert.ok(edge.flat().every((dark) => !dark) && rows.length >= size + 4 && lines.length <= 21, `${lines.length} lines`);
  }
  assert.equal(inTerminal('x'.repeat(107)), '');
});
