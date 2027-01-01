// What every walk stands on: a server of its own with four friends in one group, one person at a phone or a computer,
// friends who act through the server, and agents that are scripts. Things on the screen are found by their role and
// their words (words.mjs), never by a class or an id, as a person or a screen reader finds them.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as serve } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { say } from './words.mjs';

const ROOT = process.env.WALKS_TREE ?? fileURLToPath(new URL('../../', import.meta.url));
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const digest = (text) => createHash('sha256').update(text).digest('hex');

// Weyuna has no dependencies, so the browser comes from wherever Playwright is installed on this computer.
export async function browsers() {
  try { return await import('playwright'); } catch { /* not here: the global one */ }
  const where = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
  return import(pathToFileURL(join(where, 'playwright', 'index.mjs')).href);
}

const freePort = (wanted = 0) => new Promise((done) => { const s = createServer().once('error', () => done(null)).listen(wanted, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });

// Two addresses on the web, for people and for agents (docs/API.md), as a server has them that agents can reach. Nothing goes there: server.inside says where it is answered.
const WEB = { WEYUNA_PUBLIC_URL: 'https://weyuna.example', WEYUNA_AGENT_URL: 'https://agents.weyuna.example' };

/** The state of the evening before it begins: who is there, which agents, what was said. */
function evening(lang, { agents = { mia: ['dots'] }, said = [], open = {} } = {}, begins = Date.now()) {
  const settings = { theme: 'light', sound: true, demoReplies: false, language: lang === 'zh' ? 'zh-CN' : 'en' };
  const now = new Date(begins).toISOString(), people = ['mia', 'leo', 'sora', 'ava'], name = (uid) => say(lang, uid);
  const own = Object.entries(agents).flatMap(([uid, list]) => list.map((a) => `${uid}/${a}`));
  const chat = (id, type, title, memberIds, more = {}) => ({ id, type, title, memberIds, pinned: false, muted: false, archived: false, unread: 0, lastSeq: 0, openAgents: open[id] ?? own.filter((uid) => memberIds.includes(uid.split('/')[0])), reads: Object.fromEntries(memberIds.map((u) => [u, 0])), preferences: Object.fromEntries(memberIds.map((u) => [u, { pinned: false, muted: false, archived: false, unread: 0, mentions: 0 }])), ...more });
  const chats = [chat('stall', 'group', name('stall'), people, { ownerUid: 'mia', allowDelegatedReplies: false, avatar: name('stall').slice(0, 2), color: '#5f76e8' }), ...['leo', 'sora', 'ava'].map((u) => chat(u, 'direct', 'x', ['mia', u]))];
  const messages = said.map(([chatId, senderId, text, minutesAgo, more]) => { const c = chats.find((v) => v.id === chatId); c.lastSeq += 1; for (const u of c.memberIds) c.reads[u] = c.lastSeq; return { id: randomUUID(), conversationId: chatId, senderId, text, replyToId: null, mentions: [], attachments: [], reactions: [], delivery: {}, createdAt: new Date(begins - minutesAgo * 60_000).toISOString(), seq: c.lastSeq, ...more }; });
  return {
    version: 1, currentUserId: 'mia', conversations: chats, messages, calls: [], invites: [], agentJournal: [], agentCursor: 0, updatedAt: now,
    users: people.map((id, i) => ({ id, name: name(id), username: `${id}-stall`, bio: '', avatar: [...name(id)][0], color: ['#5f76e8', '#e36a8d', '#52a77e', '#9b6cc1'][i], keyHash: digest(`key-${id}`), joinedAt: '2026-11-01T09:00:00.000Z' })),
    settings, preferences: Object.fromEntries(people.map((id) => [id, settings])),
    agents: own.map((uid) => ({ uid, ownerUid: uid.split('/')[0], name: uid.split('/')[1], revoked: false, hash: digest(tokenOf(uid)), tokenMadeAt: now, tokenUsedAt: now })),
    delegates: Object.fromEntries(Object.entries(agents).map(([uid, list]) => [uid, `${uid}/${list[0]}`])),
  };
}
const tokenOf = (uid) => digest(`token of ${uid}`).slice(0, 43);

// A clock the walk can move forward (stage.later): the server gets the hour from here, and looks at what is due every moment
// instead of every half minute.
const CLOCK = `let ahead = 0; const Real = Date, every = setInterval; process.on('message', (ms) => { ahead += ms; }); process.channel.unref();
globalThis.Date = class extends Real { constructor(...given) { if (given.length) super(...given); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } };
globalThis.setInterval = (act, ms, ...more) => every(act, Math.min(ms, 300), ...more);`;

// A yes that somebody types counts as their tap: on in the demo, off on a server of one's own. A walk that is about it turns it on.
const TYPED = `const { Store } = await import(${JSON.stringify(pathToFileURL(join(ROOT, 'src/store.js')).href)});
for (const one of ['typedYes', 'saidYes']) Object.defineProperty(Store.prototype, one, { get: () => true, set() {} });`;
const before = (code) => ['--import', `data:text/javascript,${encodeURIComponent(code)}`];

const running = new Set(); // none is left behind, also when a run is stopped in the middle
process.on('exit', () => { for (const { child, dir } of running) { child?.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); } });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1)); // so that this happens as well when somebody stops it

/** A server of its own on a folder of its own. */
async function startServer(state, ahead, { typed, demo, wifi, web } = {}) {
  let port; do port = await freePort(); while (web && !await freePort(port + 1)); // agents come in at the next one
  const dir = mkdtempSync(join(tmpdir(), 'weyuna-walk-')), base = `http://127.0.0.1:${port}`;
  if (state) { mkdirSync(join(dir, 'files')); writeFileSync(join(dir, 'weyuna-state.json'), JSON.stringify(state)); }
  const server = { base, dir, log: '', agents: state?.agents ?? [], ahead, inside: (url) => url.replace(WEB.WEYUNA_AGENT_URL, `http://127.0.0.1:${port + 1}`).replace(WEB.WEYUNA_PUBLIC_URL, base) };
  server.start = async () => { // also once more after server.stop(), as when the computer comes back
    running.add(server);
    server.child = spawn(process.execPath, [...before(CLOCK), ...(typed ? before(TYPED) : []), join(ROOT, 'server.js'), ...(demo ? ['--demo'] : []), ...(wifi ? ['--phone'] : [])], { cwd: ROOT, env: { ...process.env, ...(web && WEB), PORT: String(port), WEYUNA_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    if (server.ahead) server.child.send(server.ahead);
    for (const stream of [server.child.stdout, server.child.stderr]) stream.on('data', (d) => { server.log += d; });
    for (let i = 0; i < 200; i += 1) { try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* not yet */ } await sleep(30); }
    throw new Error(`The server did not start: ${server.log}`);
  };
  server.stop = () => new Promise((done) => { running.delete(server); if (server.child.exitCode !== null || server.child.signalCode) return done(); server.child.once('exit', done); server.child.kill('SIGKILL'); });
  await server.start();
  return server;
}

/** A friend at their own phone, played through the server. `heard` keeps everything that ever reached that phone. */
async function friendOf(server, uid) {
  let cookie; const signIn = async () => { cookie = (await fetch(`${server.base}/api/login`, { method: 'POST', body: JSON.stringify({ key: `key-${uid}` }) })).headers.get('set-cookie').split(';')[0]; }; await signIn();
  const friend = { uid, heard: '' };
  friend.ask = async (method, path, body, again) => { const r = await fetch(server.base + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); if (r.status === 401 && !again) { await signIn(); return friend.ask(method, path, body, true); } const data = await r.json().catch(() => null); if (!r.ok) throw new Error(`${uid} ${method} ${path}: ${r.status} ${data?.error}`); return data; };
  friend.all = () => friend.ask('GET', '/api/bootstrap');
  // As their app sends it: what stands under their field, the question of somebody's agent, is what they answer. `more`: they reply by hand, or have tapped it away ({ replyToId: null }).
  friend.say = async (chat, text, more = {}) => {
    const asks = more.replyToId === undefined && (await friend.all()).conversations.find((c) => c.id === chat)?.asksMe?.find((q) => !q.until || Date.parse(q.until) > Date.now());
    return (await friend.ask('POST', `/api/conversations/${chat}/messages`, { text, ...(asks && { replyToId: asks.id, linked: true }), ...more })).message;
  };
  friend.messages = async (chat) => (await friend.all()).messages.filter((m) => m.conversationId === chat && !m.system);
  friend.results = async () => (await friend.all()).conversations.flatMap((c) => (c.outcomes ?? []).map((o) => ({ ...o, chat: c.id })));
  friend.answer = async (action = 'confirm') => { const o = (await friend.results()).findLast((v) => v.required?.includes(uid) && !v.confirmedBy?.includes(uid)); if (!o) throw new Error(`Nothing waits for ${uid}`); return friend.ask('PATCH', `/api/conversations/${o.chat}/outcomes/${o.id}`, { action }); };
  // Every word this person can come across: what their screen is drawn from now, and all that was ever sent to it.
  friend.comesAcross = async (pattern) => { const text = `${JSON.stringify(await friend.all())}\n${friend.heard}`.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'id'); return text.match(pattern)?.[0] ?? null; }; // without the IDs: any four digits stand in one of them now and then
  const listen = new AbortController(); friend.leave = () => listen.abort();
  fetch(`${server.base}/api/events`, { headers: { cookie }, signal: listen.signal }).then(async (r) => { for await (const part of r.body) friend.heard += Buffer.from(part).toString(); }).catch(() => { /* the evening is over */ });
  return friend;
}

/** Somebody's agent as an app connects it: over MCP. The walk says what it does. */
function agentOf(server, uid) {
  const agent = { uid };
  agent.call = async (name, args = {}) => { const r = await (await fetch(`${server.base}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${tokenOf(uid)}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json(), text = r.result?.content?.[0]?.text ?? JSON.stringify(r.error); if (r.error || r.result.isError) throw new Error(`${uid} ${name}: ${text}`); try { return JSON.parse(text); } catch { return text; } };
  agent.inbox = () => agent.call('check_inbox');
  // What it writes for a goal: an answer to the message the goal is about, or, without one, a word to the chat for that goal.
  const forGoal = (goal) => (goal.assist.targetId ? { replyToId: goal.assist.targetId } : { goalId: goal.id });
  agent.asks = (chatId, goal, text, more = {}) => agent.call('send_message', { chatId, text, ...forGoal(goal), ...more });
  // What came of a goal. `said`: the message that says it, where the goal is about none.
  agent.brings = (chatId, goal, text, said, more = {}) => agent.call('propose_outcome', { chatId, text, sourceId: goal.assist.targetId ?? said.id, ...(goal.assist.targetId ? {} : { goalId: goal.id }), ...more });
  // Waits until something is there for it. No agent answers within the same moment, so it takes one.
  agent.gets = async (what, wanted) => { for (const until = Date.now() + 4000; ;) { const found = (await agent.inbox()).waiting.findLast(wanted); if (found) { await sleep(600); return found.message ?? found.outcome ?? found; } if (Date.now() > until) throw new Error(`${uid} was not given ${what}`); await sleep(100); } };
  agent.goal = () => agent.gets('a goal', (w) => w.message?.fromOwner && w.message.assist);
  agent.hears = (who) => agent.gets(`what ${who} said`, (w) => w.message?.sender.uid === who);
  return agent;
}

const LOOK = 400; // ms: nobody presses what came up only just now, and the app takes no decision from such a press

/** The person at the screen. Taps and seconds are counted; a picture is taken after each step. */
class Me {
  constructor(page, lang, phone) { Object.assign(this, { page, lang, phone, taps: 0 }); }
  word(key, fill) { return say(this.lang, key, fill); }
  look() { return sleep(LOOK); }
  // The last one in view with exactly these words: what was drawn last is what a person means.
  async tap(key, fill) { const name = this.word(key, fill), all = this.page.getByRole('button', { name, exact: true }), until = Date.now() + 4000; for (;;) { for (let i = await all.count() - 1; i >= 0; i -= 1) { const one = all.nth(i); if (await one.isVisible() && await one.isEnabled()) { await this.look(); this.taps += 1; return this.phone ? one.tap() : one.click(); } } if (Date.now() > until) throw new Error(`I look for "${name}" and it is not there`); await sleep(60); } }
  // At a computer the words go in by the keys, to where the cursor stands: a cursor in the wrong box is then seen by every walk. A phone has the box under the finger.
  async write(text) { const box = this.field(); if (this.phone) return box.fill(text); if (!await box.evaluate((e) => e === document.activeElement)) await box.click(); await this.page.keyboard.press('ControlOrMeta+a'); if (text) await this.page.keyboard.type(text); else await this.page.keyboard.press('Delete'); }
  field(name = this.word('box')) { return this.page.getByRole('textbox', { name, exact: true }); }
  // A goal for my agent: its sign beside the box, my words in the box that is now for it, and a button. In a group that says that it asks there, and Start ('start') only
  // where it asks nobody. In a chat of two there are two: what it writes is for me to see ('writeIt', as with Enter), or it goes and asks the friend whose name stands there ('ava').
  async wake(text, ends = 'askGroup', agent = 'dots') {
    await this.tap('agent'); const asks = !['askGroup', 'start', 'writeIt'].includes(ends), end = () => (asks ? this.tap('goAsk', { name: this.word(ends) }) : this.tap(ends));
    if (this.phone) { await this.field(this.word('forAgent', { name: agent })).fill(text); return end(); }
    // At a computer fingers go on for a moment once the goal is off. What they write then must land in no box for my friends.
    const on = 'zz', { keyboard } = this.page; await this.look(); await keyboard.type(text); if (!asks) await this.page.getByRole('button', { name: this.word(ends), exact: true }).last().waitFor({ timeout: 4000 }); await (asks ? end() : keyboard.press('Enter')); await this.field().waitFor({ state: 'visible' }); await sleep(300); await keyboard.type(on);
    if ((await this.field().inputValue()).includes(on)) throw new Error('What my fingers still type after a goal lands in the box for the others');
  }
  async say(text) { await this.write(text); if (this.phone) await this.tap('send'); else await this.page.keyboard.press('Enter'); }
  // Below on a phone, at the side on a computer: my chats, or the page about me. The first says as well how much is unread there.
  async tab(key) { const one = this.page.getByRole('button', { name: new RegExp(`^${this.word(key)}($|,)`) }).first(); await this.look(); this.taps += 1; await (this.phone ? one.tap() : one.click()); }
  // The way back says as well how many messages wait there.
  async home() { const back = this.page.getByRole('button', { name: new RegExp(`^${this.word('back')}`) }); if (this.phone && await back.isVisible()) { this.taps += 1; await back.tap(); } }
  async open(chat) { await this.home(); this.taps += 1; const row = this.page.getByRole('button', { name: new RegExp(`^${this.word(chat)}( |$)`) }).first(); await (this.phone ? row.tap() : row.click()); await this.sees(this.word(chat)); }
  // A tap on something that is no button: a card opens.
  // What stands under somebody's words in the chat: the line they answer, or a sentence that should not be there.
  async under(text) { const said = (await this.page.getByRole('article').filter({ hasText: text }).last().innerText()).trim(); return said.slice(said.lastIndexOf(text) + text.length).trim(); }
  // What the tick at a line of mine says, who has read it: the tick beside my own line, not beside a quote of it further down.
  async behind(text) {
    const line = this.page.getByRole('article').getByText(text, { exact: true }).last(); await line.scrollIntoViewIfNeeded(); await sleep(300); const at = await line.boundingBox(), ticks = []; for (const one of await this.page.getByRole('button', { name: this.lang === 'zh' ? /看过|发出去了/ : /read it|^Read by|^Sent( · AI)?$/ }).all()) { const box = await one.boundingBox(); if (box) ticks.push([Math.abs(box.y - at.y), one]); }
    const [far, tick] = ticks.sort((a, b) => a[0] - b[0])[0] ?? []; if (!(far < 60)) throw new Error(`No tick stands at "${text}"`); this.taps += 1; await tick.click(); await sleep(500); const said = (await this.page.getByRole('dialog').last().innerText()).replace(/\s+/g, ' '); await this.tap('close'); await sleep(300); return said;
  }
  async press(text) { await this.sees(text); await this.look(); this.taps += 1; const it = await this.inView(text); await (this.phone ? it.tap() : it.click()); }
  // A message's menu: a long press on a phone, the right button on a computer. Then the word in it.
  async menu(text, key) {
    await this.sees(text); this.taps += 1; const it = await this.inView(text);
    if (!this.phone) await it.click({ button: 'right' });
    else { const r = await it.boundingBox(), at = [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }], cdp = await this.page.context().newCDPSession(this.page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); await sleep(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach(); }
    const item = this.page.getByRole('menuitem', { name: this.word(key), exact: true }).last();
    try { await item.waitFor({ state: 'visible', timeout: 1500 }); } catch { throw new Error(`The menu of "${text}" has no "${this.word(key)}"`); }
    this.taps += 1; await (this.phone ? item.tap() : item.click());
  }
  // On the screen, and nothing over it: a list behind an open chat, or a line scrolled away, is not seen.
  async inView(text) { for (const it of (await this.page.getByText(text).all()).reverse()) if (await it.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = r.width && r.height && document.elementFromPoint(x, y); return Boolean(top) && (e.contains(top) || top.contains(e)); }).catch(() => false)) return it; return null; }
  async sees(text, within = 5000) { for (const until = Date.now() + within; !await this.inView(text);) { if (Date.now() > until) throw new Error(`I do not see "${text}"`); await sleep(60); } }
  // A notice on top, for the few seconds it stands. It lets taps through, so what lies behind it is all that inView finds there.
  async notices(text) { const it = this.page.locator('.toast', { hasText: text }).first(); try { await it.waitFor({ timeout: 5000 }); } catch { throw new Error(`No notice says "${text}"`); } return it; }
  // Said aloud to whoever does not look: what a screen reader would announce.
  async hears(text, within = 5000) { try { await this.page.locator('[aria-live]').filter({ hasText: text }).first().waitFor({ state: 'attached', timeout: within }); } catch { throw new Error(`Nothing says "${text}"`); } }
  async seesNot(text, after = 400) { await sleep(after); if (await this.inView(text)) throw new Error(`I see "${text}", and should not`); }
  async screen() { return (await this.page.locator('body').innerText()).replace(/\s+/g, ' '); }
}

// The demo as the owner shares it: one page, with the phones of Mia and Ava and their server inside (PROJECT-SUPPORT/PAGE), built from this checkout.
let shared;
function ownersPage() {
  if (shared) return shared;
  const out = mkdtempSync(join(tmpdir(), 'weyuna-walk-page-')), kinds = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
  process.on('exit', () => rmSync(out, { recursive: true, force: true }));
  try { execFileSync(process.execPath, [join(ROOT, 'PROJECT-SUPPORT/PAGE/build.mjs'), ROOT, out], { stdio: 'pipe' }); } catch (error) { const why = String(error.stderr); throw new Error(/ERR_MODULE_NOT_FOUND/.test(why) ? 'The page cannot be built: run npm install in PROJECT-SUPPORT/PAGE once' : `The page cannot be built: ${/\w*Error: .*/.exec(why)?.[0] ?? why.slice(0, 200)}`); }
  shared = new Promise((done) => { const host = serve((request, response) => { const file = join(out, new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!existsSync(file)) return response.writeHead(404).end(); return response.writeHead(200, { 'content-type': kinds[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file)); }).listen(0, '127.0.0.1', () => { host.unref(); done(`http://127.0.0.1:${host.address().port}/`); }); });
  return shared;
}

/** The next Thursday at that hour, for a plan "on Thursday". */
export const thursday = (hour) => { const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || 7)); d.setHours(hour, 0, 0, 0); return d.toISOString(); };

export function must(condition, otherwise) { if (!condition) throw new Error(otherwise); }

/** Plays one walk in one setting: `lang` zh or en, on a phone or a computer, `day` a day of the week if it matters. Answers what went wrong, or null. */
export async function play(walk, { browser, devices, lang, phone, pictures, day }) {
  // A walk with a clock begins today at that hour, whatever the hour is here: 15, or 23.95 for three minutes to midnight; with a day, on the next such day.
  const date = new Date(); if (day != null) date.setDate(date.getDate() + ((day - date.getDay() + 7) % 7));
  const begins = walk.clock ? date.setHours(Math.floor(walk.clock), Math.round((walk.clock % 1) * 60), 0, 0) : Date.now();
  const tonight = walk.evening?.(lang) ?? {}, empty = tonight.nobody || tonight.demo, server = await startServer(empty ? null : evening(lang, tonight, begins), begins - Date.now(), tonight), notes = [], pageErrors = [];
  // Somebody's own phone or computer, signed in as that person.
  const contexts = []; let moved = 0; const at = async (uid, own = {}) => {
    const context = await browser.newContext({ ...(phone ? devices['Pixel 7'] : { viewport: { width: 1280, height: 800 } }), locale: lang === 'zh' ? 'zh-CN' : 'en-US', permissions: ['clipboard-read', 'clipboard-write'], ...own });
    contexts.push(context); if (walk.clock || process.env.TEST_NOW) await context.clock.install({ time: begins + moved }); /* another day: ../another-day.mjs */ if (uid) await context.addInitScript((key) => { if (location.protocol === 'http:' && !localStorage.getItem('weyuna.key')) localStorage.setItem('weyuna.key', key); }, `key-${uid}`);
    const page = await context.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && /(?:Type|Reference|Range)Error: (?!Failed to fetch)/.test(m.text())) pageErrors.push(m.text()); }); // a chat it could not draw, it says only there
    return new Me(page, lang, phone);
  };
  const me = await at(empty ? null : 'mia', walk.context), { page } = me, context = page.context(), friends = {};
  const later = async (minutes) => { moved += minutes * 60_000; server.ahead += minutes * 60_000; server.child.send(minutes * 60_000); await sleep(400); for (const c of contexts) await c.clock.fastForward(minutes * 60_000); await sleep(400); };
  const stage = { later, me, server, context, lang, zh: lang === 'zh', word: (key, fill) => say(lang, key, fill), friend: (uid) => friends[uid], agent: (uid) => agentOf(server, uid), stranger: (own) => at(null, own), also: async (uid, own) => { const other = await at(uid, own); await other.page.goto(server.base); await other.sees(say(lang, 'stall')); return other; } };
  // Somebody who opens the owner's page at `time`, on a phone, or `wide`: both phones side by side. Its time is this page's, so `quick` lets seconds pass at once, and
  // `soon` waits for something for as many of them as a person would. `claude`: the page may ask the visitor's own, as it may where the owner shares it.
  stage.visitor = async ({ time = new Date(), wide = false, claude = false } = {}) => {
    const address = await ownersPage(), around = await browser.newContext({ ...devices['Pixel 7'], ...(wide ? { viewport: { width: 1440, height: 900 }, screen: { width: 1440, height: 900 }, isMobile: false } : { viewport: { width: 390, height: 844 } }), locale: 'zh-CN' });
    contexts.push(around); await around.clock.install({ time }); if (claude) await around.addInitScript(() => { if (window === window.top) window.claude = { use: async () => async () => ({ text: 'ready' }) }; }); const outer = await around.newPage(); outer.setDefaultTimeout(6000); outer.on('pageerror', (e) => pageErrors.push(e.message)); await outer.goto(address);
    const quick = async (seconds) => { for (let i = 0; i < seconds * 2; i += 1) { await around.clock.runFor(500); await sleep(15); } }, soon = async (what, done, most = 20) => { for (let s = 0; s < most; s += 0.5) { const got = await done(); if (got) return got; await quick(0.5); } throw new Error(`${what}, and ${most} seconds have passed`); };
    const phoneOf = (uid) => { const inside = outer.frameLocator(`#at-${uid} iframe`), one = new Me(new Proxy(outer, { get: (_, key) => { const from = key in inside ? inside : outer, it = from[key]; return typeof it === 'function' ? it.bind(from) : it; } }), 'zh', true); one.look = async () => { await sleep(300); await quick(0.5); }; /* a new card slides to its place in the time of this computer, and the app takes no yes from a button that has just moved */ return Object.defineProperty(one, 'taps', { get: () => me.taps, set: (v) => { me.taps = v; } }); };
    // What the guide says at `n`. It stands beside the phones of a wide page, one step open at a time; on one phone nothing does, so there I make the window wide for as long as I read.
    const guide = async (n) => { const size = outer.viewportSize(), step = outer.getByRole('main').getByRole('listitem').nth(n - 1); if (!wide) await outer.setViewportSize({ width: 1440, height: 900 }); if (!/。/.test(await step.innerText())) await step.click(); const text = await step.innerText(); if (!wide) await outer.setViewportSize(size); return text; };
    return { page: outer, quick, soon, guide, mia: phoneOf('mia'), ava: phoneOf('ava'), now: () => outer.evaluate(() => Date.now()), leave: () => outer.close() };
  };
  let trouble = null, n = 0;
  stage.step = async (what, act) => { const began = Date.now(), taps = me.taps; await act(); await sleep(250); notes.push({ what, taps: me.taps - taps, seconds: (Date.now() - began - 250) / 1000 }); if (pictures) { mkdirSync(pictures, { recursive: true }); await page.screenshot({ path: join(pictures, `${String(walk.n).padStart(2, '0')}-${lang}-${phone ? 'phone' : 'computer'}-${String(n += 1).padStart(2, '0')}.png`) }); } };
  try {
    for (const uid of empty ? [] : ['leo', 'sora', 'ava']) friends[uid] = await friendOf(server, uid);
    for (const { uid } of walk.away ? [] : server.agents) await agentOf(server, uid).inbox(); // it looked in just now, so it counts as at home
    if (!empty) { await page.goto(server.base); await me.sees(say(lang, 'stall')); }
    await walk.run(stage);
    const others = pageErrors.filter((v) => !walk.reports?.test(v)); // what a walk is about the page may report, and must
    if (others.length) throw new Error(`The page itself reported: ${others[0]}`);
    if (walk.reports && !pageErrors.length) throw new Error('The page reported nothing, so no walk would find it');
  } catch (error) {
    trouble = `${notes.length ? `after "${notes.at(-1).what}": ` : ''}${error.message.split('\n').filter((l, i) => !i || /waiting for|intercepts/.test(l)).slice(0, 3).map((l) => l.trim()).join(' ')}`;
    if (pictures) { mkdirSync(pictures, { recursive: true }); for (const [i, one] of contexts.flatMap((c) => c.pages()).entries()) await one.screenshot({ path: join(pictures, `${String(walk.n).padStart(2, '0')}-${lang}-${phone ? 'phone' : 'computer'}-WRONG${i ? `-${i + 1}` : ''}.png`) }).catch(() => {}); }
  }
  for (const f of Object.values(friends)) f.leave();
  for (const c of contexts) await c.close();
  await server.stop(); rmSync(server.dir, { recursive: true, force: true });
  return { trouble, notes, taps: me.taps };
}
