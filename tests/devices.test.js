// Each browser somebody comes in on is known by a cookie of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

// A server to start again on the same file, and browsers: each keeps its cookies, as any browser does, and what it was sent last.
async function fixture(t, options) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-devices-')), f = { file: join(dir, 'state.json') };
  t.after(async () => { await f.stop(); await rm(dir, { recursive: true, force: true, maxRetries: 9 }); });
  f.stop = async () => { f.server.closeAllConnections(); await new Promise((done) => f.server.close(done)); };
  f.start = async () => {
    f.server = await createApp({ store: new Store({ demoReplies: false, dataFile: f.file }), loginKeys: { ...keys }, ...options });
    f.server.listen(0, '127.0.0.1');
    await once(f.server, 'listening');
  };
  f.browser = () => {
    const jar = new Map(), b = async (path, method = 'GET', body) => {
      const r = await fetch(`http://127.0.0.1:${f.server.address().port}/api${path}`, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json', cookie: [...jar].map((v) => v.join('=')).join('; ') } });
      b.set = r.headers.getSetCookie();
      for (const line of b.set) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(line); if (/Max-Age=0\b/.test(line)) jar.delete(name); else jar.set(name, value); }
      return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : r };
    };
    b.me = async () => (await b('/bootstrap')).body.currentUserId;
    b.jar = jar;
    return b;
  };
  await f.start();
  return f;
}

test('whoever comes in stays in on that browser over a restart, by a cookie that no script reads, until they sign out there', async (t) => {
  const f = await fixture(t, { publicUrl: 'https://weyuna.example' }), phone = f.browser(), laptop = f.browser(), stranger = f.browser();
  const { token } = await f.server.store.requestUser.run('ava', () => f.server.store.createInvite('chat-studio'));
  assert.deepEqual((await phone(`/invites/${token}/accept`, 'POST', { name: 'Kai Lee' })).body, { conversationId: 'chat-studio' });
  const [, cookie] = phone.set;
  assert.match(cookie, /^weyuna_in_[\w-]{8}=[\w-]{43}; HttpOnly; SameSite=Strict; Path=\/api; Secure; Max-Age=34560000$/);
  await laptop('/login', 'POST', { key: keys.mia });
  // What the browser holds is written down nowhere, and no page is sent any of it.
  const secret = cookie.split(/[=;]/)[1], saved = await readFile(f.file, 'utf8');
  assert.ok(!saved.includes(secret) && saved.includes('"devices"') && !JSON.stringify((await phone('/bootstrap')).body).includes('"hash"'));

  await f.stop();
  await f.start();
  // A page that was open is refused and loads again; what a page asks first knows them, and the 400 days begin anew.
  assert.equal((await phone('/session')).status, 401);
  assert.deepEqual([await phone.me(), phone.set.length, phone.set[1].split(';')[0]], ['kailee', 2, cookie.split(';')[0]]);
  assert.deepEqual([(await phone('/session')).status, await laptop.me(), await stranger.me()], [204, 'mia', undefined]);
  assert.ok(!f.server.store.madeUp('kailee'), 'and nothing speaks for them');

  // Signed out in one tab, every tab there is out, also one that signed in with a cookie of its own at the same moment.
  const tab = f.browser(), [name] = cookie.split('=');
  tab.jar.set(name, phone.jar.get(name));
  await tab.me();
  assert.equal((await tab('/session')).status, 204);
  await phone('/logout', 'POST');
  assert.deepEqual([phone.jar.has(name), await phone.me(), (await tab('/session')).status, await tab.me(), await laptop.me()], [false, undefined, 401, undefined, 'mia']);

  // Somebody else comes in on the laptop: Mia is out there, and her entry is gone with her.
  await laptop('/login', 'POST', { key: keys.ava });
  assert.deepEqual([await laptop.me(), f.server.store.state.devices.map((d) => d.uid)], ['ava', ['ava']]);
  await laptop('/login', 'POST', { key: keys.ava });
  assert.equal(f.server.store.state.devices.length, 1, 'once for each browser');
});

test('a page left at the door makes no second person of whoever came in on that browser since', async (t) => {
  const f = await fixture(t), phone = f.browser(), { state } = f.server.store;
  const link = (chat) => f.server.store.requestUser.run('ava', () => f.server.store.createInvite(chat)), { token } = await link('chat-studio');
  await phone(`/invites/${token}/accept`, 'POST', { name: 'Kai Lee' });
  const people = state.users.length;
  for (const name of phone.jar.keys()) if (!name.startsWith('weyuna_in_')) phone.jar.delete(name); // the sign-in ended
  assert.deepEqual((await phone(`/invites/${token}/accept`, 'POST', { name: 'Kai' })).body, { conversationId: 'chat-studio' });
  assert.deepEqual([(await phone('/session')).status, await phone.me(), state.users.length, state.devices.map((d) => d.uid)], [204, 'kailee', people, ['kailee']]);
});

test('a program that keeps no cookies does not pile up sign-ins without end, and puts nobody else out', async (t) => {
  const f = await fixture(t), all = [], hers = f.browser(), came = async () => { const b = f.browser(); await b('/login', 'POST', { key: keys.mia }); all.push(b); };
  await hers('/login', 'POST', { key: keys.ava });
  for (let i = 0; i < 101; i++) await came();
  const inside = async (b) => (await b('/session')).status;
  assert.deepEqual([await inside(all[0]), await inside(all[1]), await inside(all[100]), await inside(hers)], [401, 204, 204, 204]);
  assert.equal(await all[0].me(), 'mia', 'a browser that keeps its cookies comes back');
});
