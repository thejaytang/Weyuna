import { must } from './walk.mjs';

// What a person would complain about on a screen, from what stands there: it runs out at the side, something lies over a button however one scrolls, words too pale to read.
const LOOK = () => {
  const out = [], W = innerWidth, H = innerHeight, all = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body, name = (e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30), seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('[hidden], [inert], .sr-only') && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  if (document.scrollingElement.scrollWidth > W + 1) out.push(`the page can be pushed ${document.scrollingElement.scrollWidth - W} px to the side`);
  for (const e of all.querySelectorAll('button, a[href], textarea, input:not([type=file], [type=checkbox], [type=radio])')) { if (!seen(e) || e.disabled) continue; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.right > W + 1 || r.left < -1) out.push(`"${name(e)}" runs out of the screen`); else { const top = y > 0 && y < H && document.elementFromPoint(x, y); if (!top || !(e.contains(top) || top.contains(e) || [...(e.labels ?? [])].some((l) => l.contains(top)))) out.push(`"${name(e)}" cannot be pressed${top ? `: "${name(top)}" lies over it` : ''}`); } }
  const parts = (c) => { const v = c.match(/[\d.]+/g).map(Number), one = c.startsWith('color('); return [...v.slice(0, 3).map((n) => (one ? n : n / 255)), v[3] ?? 1]; }, light = (c) => c.slice(0, 3).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0), over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const words = document.createTreeWalker(all, NodeFilter.SHOW_TEXT); for (let t; (t = words.nextNode());) { const e = t.parentElement; if (!t.data.trim() || !seen(e) || e.closest(':disabled, script, style, [aria-hidden=true]')) continue;
    const line = document.createRange(); line.selectNodeContents(t); const r = line.getBoundingClientRect(); let short = false; for (let p = e; p && !short; p = p.parentElement) short = getComputedStyle(p).textOverflow === 'ellipsis'; if (!short && (r.right > W + 1 || r.left < -1)) out.push(`"${t.data.trim().slice(0, 30)}" runs out of the screen`); // one that ends in … is meant to
    const under = []; for (let p = e; p; p = p.parentElement) { const c = parts(getComputedStyle(p).backgroundColor); if (c[3]) under.push(c); if (c[3] === 1) break; } const back = under.reduceRight((b, c) => over(c, b), [1, 1, 1]), [x, y] = [light(over(parts(getComputedStyle(e).color), back)), light(back)].sort((a, b) => b - a); if ((x + .05) / (y + .05) < 4.5) out.push(`"${t.data.trim().slice(0, 30)}" is pale, ${((x + .05) / (y + .05)).toFixed(1)} to 1`); }
  return [...new Set(out)];
};
// A Chinese keyboard sends a phrase in one piece, and a button comes beside the box with it: is the box high enough at once? If not, it grows at the next letter.
const PIECE = (words) => {
  const box = document.querySelector('#message-input'), typed = () => { box.dispatchEvent(new Event('input', { bubbles: true })); return box.style.height; };
  const low = [...words].map((_, n) => { box.value = ''; typed(); box.value = words.slice(0, n + 1); return typed() !== typed(); }).indexOf(true); box.value = ''; typed();
  if (low >= 0) return [`the box hides words that come in one piece, such as "${words.slice(0, low + 1)}"`];
  // Longer than the box is high, the row I write in is seen whole, and so is the one at its top.
  box.value = `${words} `.repeat(4); box.setSelectionRange(box.value.length, box.value.length); typed();
  const look = getComputedStyle(box), row = parseFloat(look.lineHeight), half = (row - parseFloat(look.fontSize)) / 2, pad = parseFloat(look.paddingTop), rows = Math.round((box.scrollHeight - 2 * pad) / row), cut = [];
  for (let k = 0; k < rows; k++) for (const edge of [box.scrollTop, box.scrollTop + box.clientHeight]) if (pad + k * row + half + 1 < edge && edge < pad + (k + 1) * row - half - 1) cut.push(k + 1);
  const end = pad + rows * row - half <= box.scrollTop + box.clientHeight + 1; box.value = ''; typed();
  return [...(end ? [] : ['the end of a long text is out of sight as I write it']), ...(cut.length ? [`row ${cut[0]} of ${rows} of a long text is cut at the edge of the box`] : [])];
};
const SCREENS = [['small', { width: 320, height: 568 }], ['sideways', { width: 740, height: 360 }], ['with letters twice as large', { width: 390, height: 800 }, '200%'], ['dark', { width: 390, height: 800 }, '100%', 'dark']];
export default {
  n: 39, title: 'A small phone, one held sideways, large letters, the dark: nothing runs out of the screen, every button can be pressed, all words can be read', home: ['zh', 'phone'], only: 'phone',
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '试摆哪天呀，我这边周三周四都行，周五要带孩子去打疫苗，周末两天全天都可以' : 'Which day for the try-out? I can do Wednesday and Thursday, on Friday I take the child to the doctor, and the weekend is free', 60], ['stall', 'leo', 'https://example.org/a/very/long/address/that/does/not/break/anywhere/at/all?and=a&long=query', 50]] }),
  async run({ me, friend, agent, also, step, zh, word }) {
    const dots = agent('mia/dots'), plan = zh ? '周四晚上六点在阿乐家试摆，桌布和灯苏苏带' : 'Try-out at Leo\'s on Thursday at 6 pm; Sora brings the tablecloth and the lamps';
    await step('dots has a time for me', async () => { await me.open('stall'); await me.wake(zh ? '约个试摆的时间' : 'Find a time for the try-out'); const goal = await dots.goal(); await dots.asks('stall', goal, zh ? '帮米粒问一下：周四晚上六点，行吗？' : 'Asking for Mia: Thursday at 6 pm, all right?'); await dots.brings('stall', goal, plan, await friend('leo').say('stall', zh ? '行呀' : 'Fine'), { people: ['leo', 'sora', 'ava'] }); await me.sees(plan); });
    for (const [what, viewport, letters, theme = 'light'] of SCREENS) await step(what, async () => {
      const who = await also('mia', { viewport, screen: viewport }), { page } = who; await page.evaluate((v) => fetch('/api/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ theme: v }) }), theme); await page.addInitScript((v) => { addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = v; }); }, letters ?? '100%'); await page.reload(); await who.sees(word('stall'));
      const wrong = [], at = async (place, go) => { await go(); await page.waitForTimeout(350); wrong.push(...(await page.evaluate(LOOK)).map((v) => `${place}: ${v}`)); }, close = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(250); };
      await at('the list', async () => {}); await at('the group', () => who.open('stall')); wrong.push(...await page.evaluate(PIECE, zh ? '周四下午有空帮我约一下要是不行就周五晚上或者下周随便哪天别太早就好' : 'I am free on Thursday afternoon, and if that does not do, on Friday evening')); await at('the box for my agent', async () => { if (!await who.field(word('forAgent', { name: 'dots' })).isVisible()) await who.tap('agent'); }); // under a card that only I have it has turned to it by itself
      await who.tap('typing'); await at('the opened card', () => who.press(plan)); await close(); await at('the page about the chat', () => who.tap('info')); if (who.phone) { await who.tap('backOne'); await who.home(); }
      await at('Me', () => who.tab('aboutMe')); for (const key of ['myAgents', 'privacy']) { await at(word(key), () => page.getByRole('link', { name: new RegExp(`^${word(key)}`) }).first().click()); if (who.phone) await who.tap('backOne'); }
      must(!wrong.length, wrong.slice(0, 4).join('; ')); await page.context().close();
    });
  },
};
