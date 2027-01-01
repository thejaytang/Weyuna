import { createApp } from 'weyuna/server.js';
import { asksMe } from 'weyuna/src/agents.js';
import { stepsDone } from 'weyuna/src/demo.js';
import { Store } from 'weyuna/src/store.js';
import { KNOWN, enter } from './cast.js';
import { ask } from './shims/node.js';

// One server for the page, and people's devices around it: each has its own sign-in, its own storage and its own frame.
const root = document.documentElement, scheme = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : scheme.matches);
const devices = [
  { id: 'mia', as: 'mia', title: '米粒的手机' },
  { id: 'ava', as: 'ava', title: '小雅的手机' },
  { id: 'desk', as: 'mia', title: '米粒的电脑' },
];
let server, store, sample, leave;

const slot = (device) => document.getElementById(`at-${device.id}`);
const tell = (device, message) => device.frame?.contentWindow?.postMessage(message, '*');

// One request from a device, with its cookie; answers with everything the server sent back.
function request(device, { method, url, headers, body }) {
  return new Promise((done) => {
    const parts = [];
    let answer;
    ask(server, { method, url, body, headers: { ...headers, ...(device.cookie && { cookie: device.cookie }) } }, {
      head(status, got) {
        answer = { status, headers: { ...got } };
        const [cookie] = got['set-cookie'] ?? []; // the sign-in; what brings a browser back after a restart has no use here
        if (cookie) device.cookie = /Max-Age=0\b/.test(cookie) ? '' : cookie.split(';')[0];
        delete answer.headers['set-cookie'];
      },
      part: (part) => parts.push(typeof part === 'string' ? new TextEncoder().encode(part) : part),
      end() {
        const bytes = new Uint8Array(parts.reduce((n, v) => n + v.length, 0));
        let to = 0;
        for (const part of parts) { bytes.set(part, to); to += part.length; }
        done({ ...answer, bytes });
      },
    });
  });
}

function hangUp(device) {
  for (const end of device.streams.values()) end();
  device.streams.clear();
}

function show(device, href) {
  hangUp(device);
  const frame = document.createElement('iframe');
  frame.title = device.title;
  frame.name = JSON.stringify({ href, dark: isDark(), local: device.local, session: device.session });
  frame.src = 'app.html';
  device.frame = frame;
  slot(device).replaceChildren(frame);
}

async function load(device, href) {
  if (!href.startsWith('/api/')) return show(device, href);
  const { status, headers } = await request(device, { url: href });
  show(device, status === 302 ? headers.location : '/');
}

const said = {
  ask: async (device, { n, method, url, headers, body }) => tell(device, { type: 'answer', n, ...await request(device, { method, url, headers, body }) }),
  listen(device, { n, url }) {
    device.streams.set(n, ask(server, { url, headers: { cookie: device.cookie } }, {
      head() {},
      part(text) {
        tell(device, { type: 'part', n, text });
        tick();
        if (text.startsWith('event: state\ndata: {"type":"message.created"')) news(device);
      },
      end: () => tell(device, { type: 'ended', n }),
    }));
  },
  'hang-up': (device, { n }) => { device.streams.get(n)?.(); device.streams.delete(n); },
  keep(device, { area, key, value }) { if (value === undefined) delete device[area][key]; else device[area][key] = value; },
  load: (device, { href }) => load(device, href),
  other(device, { href }) {
    const next = devices[device.id === 'ava' ? 0 : 1];
    load(next, href);
    choose(next.id);
  },
};
addEventListener('message', ({ source, data }) => {
  const device = devices.find((v) => v.frame && v.frame.contentWindow === source);
  if (device) said[data.type]?.(device, data);
});

// What is on screen: on a narrow screen one phone, on a wide one both, or the computer.
function choose(id) {
  const left = root.dataset.show;
  root.dataset.show = id;
  for (const button of document.querySelectorAll('[data-choose]')) {
    const on = button.dataset.choose === id;
    button.setAttribute('aria-pressed', on);
    if (on) button.classList.remove('has-news');
  }
  if (id === 'desk') fit();
  if (left !== id) tell(devices.find((v) => v.id === left), { type: 'left' }); // its keyboard goes, and does not come again by itself
  if (left === 'ava' && id !== 'ava' && waitsFor('ava')) document.querySelector('[data-choose=ava]').classList.add('has-news');
  devices.find((v) => v.id === id).frame?.contentWindow.focus(); // or the app does not know that somebody is looking at it, and reads nothing
}
// What this friend has been asked and has yet to answer: by somebody's agent, or on a card. While the demo starts anew it has no state yet, and nothing waits.
const waitsFor = (uid) => store.state?.conversations.some((c) => c.memberIds.includes(uid) && (asksMe(store.state, c, uid, store.chatPrefs(c, uid).passed).some((v) => !v.until) ||
  c.outcomes?.some((o) => o.status === 'proposed' && !o.heldFor && o.required.includes(uid) && !o.confirmedBy.includes(uid))));
// A dot where something came for somebody who is not on screen. The computer is a phone's owner once more, and has nothing new of its own.
function news(device) {
  if (device.id !== 'desk' && device.as !== devices.find((v) => v.id === root.dataset.show).as) document.querySelector(`[data-choose="${device.id}"]`).classList.add('has-news');
}

// The steps of the guide that are done already say so. After what is happening now, and once for all of it.
let ticking;
function tick() {
  ticking ??= setTimeout(() => {
    ticking = undefined;
    const done = stepsDone(store.state);
    for (const list of document.querySelectorAll('ol')) [...list.children].forEach((step, i) => step.classList.toggle('is-done', done[i]));
  });
}

// The computer is drawn at its own size and made to fit.
function fit() {
  const box = document.getElementById('at-desk');
  box.style.setProperty('--scale', Math.min(1, box.parentElement.clientWidth / 1200));
}

async function start() {
  await leave?.();
  for (const device of devices) hangUp(Object.assign(device, { streams: device.streams ?? new Map() }));
  store = new Store({ typedYes: true }); // as `npm run demo` has it
  store.shown = (uid) => devices.some((v) => v.as === uid && v.frame?.getClientRects().length); // one phone or both, by the width
  // Whoever's phone is out of sight is away, as in life, though it stays connected: a line that asks them goes to their agent then as well, and that answers first. Side by side both are there.
  const connected = store.isOnline.bind(store);
  store.isOnline = (uid) => connected(uid) && (store.shown(uid) || !devices.some((v) => v.as === uid));
  // Whose phone is in the viewer's hands: the one that is seen, or of the two the one they touched last. What stands on it in that person's name they write themselves.
  store.used = (uid) => { const seen = devices.filter((v) => v.frame?.getClientRects().length); return seen.some((v) => v.as === uid && (seen.length < 2 || v.frame === document.activeElement)); };
  // What they have had before them there is theirs to answer, also once they have put that phone down: no stand-in writes to it or taps anything on it. The app says so each time a chat is read.
  const looked = new Map();
  store.subscribe(({ type, payload }) => { if (type === 'conversation.updated' && store.used(store.viewer)) looked.set(`${store.viewer} ${payload.id}`, Date.now()); });
  store.seen = (uid, c, at) => (looked.get(`${uid} ${c.id}`) ?? 0) >= Date.parse(at);
  server = await createApp({ demo: true, store });
  for (const device of devices) {
    Object.assign(device, { cookie: '', local: {}, session: {} });
    await load(device, `/api/demo-login?as=${device.as}&lang=zh-CN`);
  }
  tick();
  if (leave) await play();
}
function again() {
  cast.close();
  choose('mia');
  return start();
}

// Who answers for the others: the demo's script, or the viewer's own Claude where the page may ask it.
const cast = document.getElementById('cast'), who = document.getElementById('who'), line = document.getElementById('cast-line'), turnOn = document.getElementById('play'), toScript = document.getElementById('script');
const known = (uid) => cast.querySelector(`[data-known="${uid}"]`)?.value ?? KNOWN[uid] ?? '';
const WHY = { not_granted: '你没有允许这个页面用 Claude，所以还是照着稿子说话。', rate_limited: 'Claude 用得太频繁，或者你的用量到了。过一会儿再试。', session_expired: 'Claude 需要你重新登录。', enough: '它们来回太多次，先停了。' };
let thinking = 0;
function playing(error) {
  who.textContent = thinking ? 'Claude 在想…' : leave ? 'Claude 在答' : '让 Claude 来答';
  who.setAttribute('aria-pressed', !!leave);
  turnOn.textContent = leave ? '从头再来' : '打开';
  toScript.hidden = !leave;
  line.textContent = error ? WHY[error] ?? '没连上 Claude，过一会儿再试。' : '';
  who.classList.toggle('has-news', !!error && !cast.open);
}
async function play() {
  leave = await enter(store, sample, { known, tell(v) { thinking = v.thinking ?? thinking; playing(v.error); } });
  playing();
}
async function turn() {
  if (leave) return again();
  turnOn.disabled = true;
  try {
    line.textContent = '正在连 Claude…';
    await sample('Reply with the one word: ready', { modelTier: 'quick', cache: false }); // the viewer is asked here, not in the middle of a talk
    await play();
    cast.close();
  } catch (error) { playing(error.code ?? 'other'); } finally { turnOn.disabled = false; }
}
for (const box of cast.querySelectorAll('[data-known]')) box.value = KNOWN[box.dataset.known];
who.addEventListener('click', () => { who.classList.remove('has-news'); cast.showModal(); turnOn.focus(); });
turnOn.addEventListener('click', turn);
toScript.addEventListener('click', async () => {
  const stop = leave;
  leave = null;
  cast.close();
  await stop();
  playing();
});
window.claude?.use('sample').then((got) => { sample = got; who.hidden = !got; });

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.choose) choose(button.dataset.choose);
  if (button?.matches('[data-again]')) again();
});
const recolor = () => { for (const device of devices) tell(device, { type: 'theme', dark: isDark() }); };
scheme.addEventListener('change', recolor);
new MutationObserver(recolor).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
addEventListener('resize', fit);
fit();
start();
