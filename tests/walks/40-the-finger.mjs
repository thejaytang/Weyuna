import { must } from './walk.mjs';

export default {
  n: 40, title: 'The finger: held on a message it opens the menu, pulling does not, twice is once, and turning the phone loses nothing', home: ['zh', 'phone'], only: 'phone',
  evening: (lang) => ({ said: Array.from({ length: 30 }, (_, i) => ['stall', ['leo', 'sora', 'ava'][i % 3], lang === 'zh' ? `闲聊 ${i}` : `Chatter ${i}`, 200 - i * 5]) }),
  async run({ me, friend, agent, step, zh, word }) {
    const { page } = me, wait = (ms) => page.waitForTimeout(ms), cdp = await page.context().newCDPSession(page), touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }), dots = agent('mia/dots'), chat = (i) => (zh ? `闲聊 ${i}` : `Chatter ${i}`);
    const middle = async (it) => { const r = await it.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, menu = () => page.getByRole('menuitem', { name: word('reply'), exact: true }).last().isVisible().catch(() => false);
    const pull = async (at, by, held = 0) => { await touch('touchStart', [at]); await wait(held); for (let i = 1; i <= 10; i += 1) { await touch('touchMove', [{ x: at.x, y: at.y + by * i / 10 }]); await wait(16); } await wait(held ? 600 : 0); await touch('touchEnd', []); await wait(500); }, twice = async (it, apart = 0) => { await wait(450); const { x, y } = await middle(it); /* where it stands now, not where it stood before the card had grown by a line */ await page.touchscreen.tap(x, y); await wait(apart); await page.touchscreen.tap(x, y); await wait(900); };
    const button = (name) => page.getByRole('button', { name: name instanceof RegExp ? name : word(name), exact: true }).last();
    await step('I hold it on a message: the menu; a tap beside closes it, and does nothing else', async () => { await me.open('stall'); const at = await middle(await me.inView(chat(27))); await touch('touchStart', [at]); await wait(700); await touch('touchEnd', []); await wait(350); must(await menu(), 'Holding a message opens no menu'); await page.touchscreen.tap(20, 300); await wait(400); must(!await menu(), 'A tap beside leaves the menu there'); await me.sees(chat(27)); });
    await step('I pull the chat down, quickly and after a moment: it goes back in time, and no menu opens', async () => { const at = await middle(await me.inView(chat(25))); await pull(at, 300); must(!await menu(), 'Pulling opens the menu'); await me.seesNot(chat(29)); await pull(await middle(await me.inView(chat(20))), 90, 250); must(!await menu(), 'Pulling after a moment opens the menu'); });
    await step('I press Send twice: it goes out once', async () => { const once = zh ? '一次就够' : 'Once is enough'; await me.write(once); await twice(button('send')); const got = (await friend('leo').messages('stall')).filter((m) => m.senderId === 'mia'); must(got.length === 1 && got[0].text === once, `Leo has: ${got.map((m) => m.text).join(' / ')}`); });
    await step('I press "Ask everyone" twice, and yes twice: one goal, one yes', async () => { await me.tap('agent'); await me.field(word('forAgent', { name: 'dots' })).fill(zh ? '约个试摆的时间' : 'Find a time for the try-out'); await twice(button('askGroup')); const goals = (await dots.inbox()).waiting.filter((w) => w.message?.assist); must(goals.length === 1, `My agent has ${goals.length} goals`); const goal = goals[0].message, plan = zh ? '周四晚上六点试摆' : 'Try-out on Thursday at 6 pm'; await dots.asks('stall', goal, zh ? '帮米粒问一下：周四晚上六点，行吗？' : 'Asking for Mia: Thursday at 6 pm, all right?'); await dots.brings('stall', goal, plan, await friend('leo').say('stall', zh ? '行' : 'Yes'), { people: ['leo'] }); await me.sees(plan); await twice(button(new RegExp(`^(${word('works')}|${word('toAll')})$`)), 150); /* as people press twice: by then the chat has moved, and something else lies under the finger */ const mine = (await friend('leo').results()).filter((o) => o.text === plan); must(mine.length === 1 && mine[0].status === 'proposed' && !mine[0].confirmedBy.includes('leo'), `Leo has it ${mine.length} times, ${mine[0]?.status}`);
      must(!await page.getByRole('dialog').last().isVisible().catch(() => false), `The second press on my yes opens what has come under the finger: ${(await page.getByRole('dialog').last().innerText().catch(() => '')).replace(/\s+/g, ' ')}`); });
    await step('I turn the phone in the middle of a line, and back: the line and my place in the chat are still there', async () => { const half = zh ? '写到一半 手机转了一下' : 'Half a line, and the phone turns'; await me.write(half); const { width, height } = page.viewportSize(); for (const size of [{ width: height, height: width }, { width, height }]) { await page.setViewportSize(size); await wait(500); const now = await me.field().inputValue({ timeout: 1500 }).catch(() => 'no box'); must(now === half, `${size.width} wide, in the box stands: "${now}"`); await me.sees(zh ? '周四晚上六点试摆' : 'Try-out on Thursday at 6 pm'); }
      // Written sideways in one row, a longer line needs two upright, and both are seen at once.
      await page.setViewportSize({ width: height, height: width }); await me.write(zh ? '周四下午我有空 要是不行就周五晚上 地方你们定' : 'Thursday afternoon suits me, and Friday evening does as well'); await page.setViewportSize({ width, height }); await wait(500);
      must(await me.field().evaluate((box) => box.scrollHeight - box.clientHeight < 5), 'Turned upright, the box hides a row of what I wrote'); await me.write(half); });
    await step('I tap the sign of my agent twice in the same place, where a time and "Ask her" come to lie: nobody is asked anything. A moment later the tap counts', async () => {
      const goals = async () => (await dots.inbox()).waiting.filter((w) => w.message?.assist).map((w) => w.message), had = (await goals()).length, size = page.viewportSize(), line = zh ? '帮我想个不去的借口' : 'Think of an excuse for me', mine = () => me.field(word('forAgent', { name: 'dots' }));
      const sign = async () => { await wait(450); const { x, y } = await middle(button('agent')); for (const ms of [60, 900]) { await page.touchscreen.tap(x, y); await wait(ms); } }, turns = async (what) => { await sign(); const now = await goals(); must(now.length === had && await mine().isVisible(), `${what}, the second tap gives it to my agent: ${now.at(-1)?.content.text ?? 'it is to bring the answers at an hour nobody chose'}`); };
      await page.setViewportSize({ ...size, width: zh ? 360 : 320 }); await me.write(''); await me.say(zh ? '大家周六还是周日方便？' : 'When does it suit you, Saturday or Sunday?'); await turns('In the group, where my own question stands'); await me.tap('typing'); await page.setViewportSize(size);
      await me.open('ava'); await me.write(line); await turns('With a line in the box for Ava'); must(await mine().inputValue() === line, 'What I wrote is not in the box for my agent'); must(!(await friend('ava').messages('ava')).some((m) => /^mia/.test(m.senderId) && m.text), 'Ava was written to');
      await me.tap('goAsk', { name: word('ava') }); await wait(600); must((await goals()).at(-1)?.content.text === line, 'A moment later I tap "Ask her", and my agent is told nothing');
    });
    await step('I tap a friend among my contacts twice: their page opens, and no chat, which would begin one that they see too', async () => {
      const begin = page.getByRole('button', { name: zh ? '发送消息' : 'Send message', exact: true }).last();
      await me.home(); await me.tap('contacts'); await wait(450); const { x, y } = await middle(page.getByRole('button', { name: word('leo') }).filter({ visible: true }).last());
      for (const ms of [120, 700]) { await page.touchscreen.tap(x, y); await wait(ms); } must(await begin.isVisible(), 'The second tap opened a chat'); await begin.tap(); await wait(500); must(!await begin.isVisible(), 'A moment later I tap it, and no chat opens'); await me.home(); await me.tap('chats').catch(() => {});
    });
    await step('I tap + twice: the panel comes up with the calls in it, and nobody is rung', async () => {
      const calls = async () => (await friend('leo').ask('GET', '/api/bootstrap')).calls.length, { x, y } = await (async () => { await me.open('leo'); await wait(450); return middle(button('more')); })();
      for (const ms of [60, 900]) { await page.touchscreen.tap(x, y); await wait(ms); } must(!await calls(), 'The second tap rings Leo'); await page.keyboard.press('Escape'); await wait(400);
    });
    await step('While my finger is on its way a card of Leo comes in below it, and then their call: neither has a yes of mine, and a moment later both do', async () => {
      // Taps where the button that `event` brings has come to lie still, so many ms later, and says by the page's own clock how long it had been there by then.
      const under = async (css, event, ms) => {
        await page.evaluate((css) => { const known = new Set([...document.querySelectorAll(css)].map((b) => JSON.stringify(b.dataset))), at = window.at = {}; let was; const look = () => { const b = [...document.querySelectorAll(css)].findLast((v) => v.getClientRects().length && !known.has(JSON.stringify(v.dataset))), r = b?.getBoundingClientRect(), now = r && `${r.x} ${r.y}`;
          if (now) at.up ??= performance.now(); if (now && now === was && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return Object.assign(at, { still: performance.now(), x: r.x + r.width / 2, y: r.y + r.height / 2 }); was = now; requestAnimationFrame(look); }; look(); addEventListener('click', () => { at.tap = performance.now(); }, { capture: true, once: true }); }, css);
        await event(); await page.waitForFunction(() => window.at.still, null, { polling: 'raf' }); const { x, y } = await page.evaluate(() => window.at); await wait(ms); await page.touchscreen.tap(x, y); await wait(500); const after = await page.evaluate(() => ({ up: window.at.tap - window.at.up, still: window.at.tap - window.at.still })); must(after.up > 0, 'The tap landed nowhere'); return after;
      };
      const yes = async () => (await friend('leo').results('leo')).at(-1).confirmedBy.includes('mia'), text = zh ? '周四晚上六点搬桌子' : 'Moving the table on Thursday at 6 pm', leo = friend('leo'), rung = async () => (await leo.ask('GET', '/api/bootstrap')).calls.at(-1);
      for (let i = 0; i < 16; i += 1) await leo.say('leo', zh ? `搬家的事 ${i}` : `About the move ${i}`); await wait(800);
      // On a busy machine the tap can come too late to be one in passing, and then it counts rightly: once more, with another card and another call.
      for (let left = 5, late = true; late; left -= 1) {
        must(left, 'No tap of five came in time');
        late = (await under('#message-flow [data-outcome-action="confirm"]', async () => { const { id } = await leo.say('leo', `${(zh ? '东西不少 一趟搬不完 ' : 'There is a lot to carry, and one trip will not do. ').repeat(zh ? 14 : 8)}${zh ? '哪天搬？' : 'Which day?'}`); await leo.ask('POST', '/api/conversations/leo/outcomes', { sourceId: id, text: `${text} ${left}` }); }, 110)).still > 170;
        must(late || !await yes(), 'A card that has only just come in has my yes');
      }
      await me.tap('works'); await wait(400); must(await yes(), 'A moment later my yes does not count');
      for (let left = 5, late = true; late; left -= 1) {
        must(left, 'No tap of five came in time');
        late = (await under('[data-call-accept]', () => leo.ask('POST', '/api/calls', { conversationId: 'leo', type: 'voice' }), 20)).up > 330;
        must(late || (await rung()).status === 'ringing', `A call that has only just come in is taken: ${(await rung())?.status}`); if (late && (await rung()).status === 'active') { await me.tap('hangUp'); await wait(600); }
      }
      await me.tap('pickUp'); await wait(600); must((await rung()).status === 'active', 'A moment later I cannot take it'); await me.tap('hangUp');
    });
    await step('In the window of a plan I have said yes to I tap Another time, and the next tap lands on Leave me out in the window that comes: I am still in', async () => {
      const text = zh ? '周四晚上六点搬桌子' : 'Moving the table on Thursday at 6 pm', plan = async () => (await friend('leo').results('leo')).findLast((o) => o.text.startsWith(text) && o.confirmedBy.includes('mia'));
      await me.open('leo'); await me.press((await plan()).text); await wait(450); const { x, y } = await middle(page.locator('#app-dialog [data-change]')); await page.touchscreen.tap(x, y); await wait(60); const next = await middle(page.locator('#app-dialog [data-outcome-action="leave"]')); await page.touchscreen.tap(next.x, next.y); await wait(700);
      const after = await plan(); must(after?.required.includes('mia') && !after.without?.length, 'I am out of the plan'); await page.keyboard.press('Escape'); await wait(400);
    });
    await step('A window closes under two taps, with the button of the box for my agent beneath: nobody is set to work', async () => {
      await me.open('stall'); await me.tap('agent'); await me.field(word('forAgent', { name: 'dots' })).fill(zh ? '问问大家谁带灯' : 'Ask who brings the lamps'); const goals = async () => (await dots.inbox()).waiting.filter((w) => w.message?.assist).length, had = await goals(), { x, y } = await middle(button('askGroup'));
      // A window with its own Close just there, as one of them has it on some phones: here the one behind a tick.
      await page.evaluate(([x, y]) => { [...document.querySelectorAll('[data-message-action="readers"]')].at(-1).click(); const close = document.getElementById('dialog-close'); Object.assign(close.style, { position: 'fixed', left: `${x - 22}px`, top: `${y - 22}px`, zIndex: 9 }); }, [x, y]); await wait(450);
      for (const ms of [60, 900]) { await page.touchscreen.tap(x, y); await wait(ms); } must(await goals() === had, 'The second tap on Close starts my agent');
      await page.evaluate(() => { document.getElementById('dialog-close').removeAttribute('style'); }); await wait(300);
    });
    await step('I tap Voice call twice, and then Hang up twice: Leo is rung once, until I hang up', async () => {
      const live = async () => (await friend('leo').ask('GET', '/api/bootstrap')).calls.filter((c) => ['ringing', 'active'].includes(c.status)).length, both = async (name) => { await wait(450); const { x, y } = await middle(button(name)); for (const ms of [60, 900]) { await page.touchscreen.tap(x, y); await wait(ms); } };
      await me.open('leo'); await me.tap('more'); await both('voiceCall'); must(await live() === 1, 'The second tap hangs up, and Leo reads that he missed a call'); await both('hangUp'); must(await live() === 0, 'The second tap rings Leo again');
    });
    await step('I call off a plan of mine with two taps where some phones count each as the first: I am asked, and nobody reads anything yet', async () => {
      await page.evaluate(() => { const { get } = Object.getOwnPropertyDescriptor(UIEvent.prototype, 'detail'); Object.defineProperty(UIEvent.prototype, 'detail', { get() { return Math.min(get.call(this), 1); } }); });
      const text = zh ? '周日上午收拾帐篷' : 'Packing the tent on Sunday morning', status = async () => (await friend('ava').results('ava')).findLast((o) => o.text === text)?.status;
      await page.evaluate(async (body) => { await fetch('/api/conversations/ava/outcomes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }, { sourceId: (await friend('ava').say('ava', zh ? '帐篷怎么办？' : 'What about the tent?')).id, text, due: new Date(Date.now() + 3 * 864e5).toISOString() });
      await me.open('ava'); await me.press(text); await wait(450); const r = await button('callOff').boundingBox(); for (const ms of [60, 700]) { await page.touchscreen.tap(r.x + r.width * 0.75, r.y + r.height / 2); await wait(ms); } must(await status() === 'proposed', `The second tap answers the question: ${await status()}`);
    });
  },
};
