import { createApp } from 'weyuna/server.js';
import { Store } from 'weyuna/src/store.js';
import { ask } from './shims/node.js';

// One server for the page, and people's devices around it: each has its own sign-in, its own storage and its own frame.
const root = document.documentElement, scheme = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : scheme.matches);
const devices = [
  { id: 'mia', as: 'mia', title: 'Mia 的手机' },
  { id: 'ava', as: 'ava', title: 'Ava 的手机' },
  { id: 'desk', as: 'mia', title: 'Mia 的电脑' },
];
let server;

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
        const cookie = got['set-cookie'];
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
  root.dataset.show = id;
  for (const button of document.querySelectorAll('[data-choose]')) {
    const on = button.dataset.choose === id;
    button.setAttribute('aria-pressed', on);
    if (on) button.classList.remove('has-news');
  }
  if (id === 'desk') fit();
}
function news(device) {
  const button = document.querySelector(`[data-choose="${device.id}"]`);
  if (root.dataset.show !== device.id) button?.classList.add('has-news');
}

// The computer is drawn at its own size and made to fit.
function fit() {
  const box = document.getElementById('at-desk');
  box.style.setProperty('--scale', Math.min(1, box.parentElement.clientWidth / 1200));
}

async function start() {
  for (const device of devices) hangUp(Object.assign(device, { streams: device.streams ?? new Map() }));
  server = await createApp({ demo: true, store: new Store({}) });
  for (const { id } of server.store.state.users) server.store.preferences(id).theme = 'system';
  for (const device of devices) {
    Object.assign(device, { cookie: '', local: { 'weyuna.demoGuideSeen': '1' }, session: {} });
    await load(device, `/api/demo-login?as=${device.as}&lang=zh-CN`);
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button?.dataset.choose) choose(button.dataset.choose);
  if (button?.id === 'again') { start(); choose('mia'); document.getElementById('steps')?.removeAttribute('open'); }
});
const recolor = () => { for (const device of devices) tell(device, { type: 'theme', dark: isDark() }); };
scheme.addEventListener('change', recolor);
new MutationObserver(recolor).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
addEventListener('resize', fit);
fit();
start();
