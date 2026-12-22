import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');

test('everything spoken goes through say(), and an open dialog has a live region of its own', () => {
  // showModal() makes the rest of the page inert, live regions included: words put into the page's region then are never read.
  const dialog = read('index.html').match(/<dialog [^>]*id="app-dialog"[\s\S]*?<\/dialog>/)[0];
  assert.match(dialog, /<div class="sr-only" id="dialog-region" aria-live="polite"><\/div>/);
  const written = read('app.js').split('\n').filter((line) => /(live|dialog)Region\.textContent = (?!'')/.test(line));
  assert.deepEqual(written, []);
});
