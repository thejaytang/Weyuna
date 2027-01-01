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

test('a field, a switch, a focus ring and quiet text stand out enough in both themes', () => {
  const css = read('styles.css'), light = css.match(/\n:root \{[\s\S]*?\n\}/)[0], dark = css.match(/\n:root\[data-theme="dark"\] \{[\s\S]*?\n\}/)[0];
  const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * channel(parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255), 0);
  for (const [theme, block] of [['light', light], ['dark', dark]]) {
    const colour = (name) => block.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1];
    const ratio = (a, b) => { const [x, y] = [lum(colour(a)), lum(colour(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    for (const [front, least] of [['field-edge', 3], ['accent', 3], ['text-soft', 4.5], ['text-faint', 4.5]]) {
      for (const back of ['bg', 'surface', 'surface-raised']) assert.ok(ratio(front, back) >= least, `${theme}: ${front} on ${back} is ${ratio(front, back).toFixed(2)}:1`);
    }
    assert.ok(ratio('message-out-text', 'message-out') >= 4.5, `${theme}: my own bubble`);
  }
});
