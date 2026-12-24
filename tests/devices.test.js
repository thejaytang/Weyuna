// Each browser somebody comes in on is known by a cookie of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) }, jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.from('on the hill')]);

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

test('a link brings its owner in on another device: by the tap there and not by being opened, once, and for ten minutes', async (t) => {
  const f = await fixture(t, { publicUrl: 'https://weyuna.example' }), laptop = f.browser(), phone = f.browser(), tablet = f.browser();
  assert.equal((await phone('/devices/link', 'POST')).status, 401);
  await laptop('/login', 'POST', { key: keys.mia });
  await tablet('/login', 'POST', { key: keys.ava });
  const link = async () => { const { status, body } = await laptop('/devices/link', 'POST'); assert.equal(status, 201); return /^https:\/\/weyuna\.example\/\?device=([\w-]{22})$/.exec(body.url)[1]; };
  const open = (browser, token) => browser(`/devices/link/${token}`), tap = (browser, token) => browser('/login', 'POST', { link: token });

  // A messenger that looks at it first, and the person after it, use nothing up and are not in.
  await f.server.store.requestUser.run('mia', () => f.server.store.setPhoto(jpeg));
  const first = await link(), picture = `/api/devices/link/${first}/photo/${f.server.store.state.users.find((u) => u.id === 'mia').photo}`, face = async () => (await phone(picture.slice(4))).status;
  for (let i = 0; i < 2; i++) assert.deepEqual([(await open(phone, first)).body, phone.set, await face()], [{ name: 'Mia Laurent', avatar: 'ML', color: '#e36a8d', picture, mine: false }, [], 200]);
  assert.equal(await phone.me(), undefined);
  assert.deepEqual([(await tap(phone, first)).body, await phone.me(), await laptop.me()], [{ uid: 'mia' }, 'mia', 'mia']);
  assert.equal(await face(), 404);
  for (const again of [await open(phone, first), await tap(tablet, first), await tap(phone, 'nothing')]) assert.deepEqual([again.status, again.body.error], [404, 'This link no longer works']);

  // In a browser somebody else is in on it changes nothing either, and says who will be out.
  const second = await link(), seen = (await open(tablet, second)).body;
  assert.deepEqual([seen.here, seen.last, seen.mine, await tablet.me()], ['Ava Chen', true, false, 'ava']);
  assert.equal((await open(laptop, second)).body.mine, true);
  await tap(tablet, second);
  assert.deepEqual([await tablet.me(), f.server.store.state.devices.map((d) => d.uid)], ['mia', ['mia', 'mia', 'mia']]);

  const third = await link(), now = Date.now();
  t.mock.method(Date, 'now', () => now + 600_001);
  assert.deepEqual([(await open(phone, third)).status, (await tap(phone, third)).status], [404, 404]);
});

test('everybody sees where they are in and nobody else does, and can sign one place out from another', async (t) => {
  const f = await fixture(t), laptop = f.browser(), phone = f.browser(), hers = f.browser();
  await laptop('/login', 'POST', { key: keys.mia, device: 'Mac' });
  await hers('/login', 'POST', { key: keys.ava, device: `a\u202eb\n${'c'.repeat(60)}` });
  const { token } = await f.server.store.requestUser.run('mia', () => f.server.store.createInvite(null));
  await phone(`/invites/${token}/accept`, 'POST', { name: 'Kai Lee', device: 7 });
  const link = async () => (await laptop('/devices/link', 'POST')).body.url.split('=')[1], mine = async (browser) => { const { devices, device } = (await browser('/bootstrap')).body; return [devices.map((d) => d.name), devices.findIndex((d) => d.id === device)]; };
  assert.deepEqual([await mine(laptop), await mine(hers), await mine(phone)], [[['Mac'], 0], [[`a b ${'c'.repeat(36)}`], 0], [[''], 0]]);

  await phone('/login', 'POST', { link: await link(), device: 'iPhone' });
  assert.deepEqual([await mine(laptop), await mine(phone)], [[['Mac', 'iPhone'], 0], [['Mac', 'iPhone'], 1]]);
  // When each was last used is known to the hour, however little it is asked for.
  const { devices } = (await laptop('/bootstrap')).body, gone = devices[1].id, now = Date.now(), later = t.mock.method(Date, 'now', () => now + 3_600_001);
  await phone('/session');
  later.mock.restore();
  assert.ok(devices.every((d) => d.seen >= d.at) && (await laptop('/bootstrap')).body.devices[1].seen > devices[1].seen);
  assert.equal((await hers(`/devices/${gone}`, 'DELETE')).status, 404);
  const stream = (await phone('/events')).body;
  assert.equal((await laptop(`/devices/${gone}`, 'DELETE')).status, 200);
  for await (const _ of stream.body); // it ends
  assert.deepEqual([await phone.me(), await laptop.me(), await mine(laptop), (await laptop(`/devices/${gone}`, 'DELETE')).status], [undefined, 'mia', [['Mac'], 0], 404]);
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

test('whoever was let in and never heard of it is let in again by the word that their page has, as the same person, until they have heard', async (t) => {
  const f = await fixture(t), { state } = f.server.store, { token } = await f.server.store.requestUser.run('ava', () => f.server.store.createInvite('chat-studio'));
  const word = 'a'.repeat(32), join = (page, body) => page(`/invites/${token}/accept`, 'POST', { name: 'Kai Lee', device: 'Phone', ...body });
  // The answer to the first is lost, and with it the cookie; so is the one to the second, which came in at the same moment.
  const people = state.users.length, [first, second] = await Promise.all([join(f.browser(), { once: word }), join(f.browser(), { once: word })]);
  assert.deepEqual([first.status, second.status], [200, 200]);
  const here = f.browser();
  assert.deepEqual([(await join(here, { once: word })).body, state.users.length, state.devices.filter((d) => d.uid === 'kailee').length], [{ conversationId: 'chat-studio' }, people + 1, 1]);
  // Nobody else is let in for them: not by the name alone, nor somebody of another name on that browser.
  assert.equal((await join(f.browser(), { once: 'b'.repeat(32) })).status, 409);
  assert.equal((await join(f.browser(), {})).status, 409);
  const brother = f.browser();
  await join(brother, { once: word, name: 'Tom Lee' });
  assert.deepEqual([await brother.me(), state.users.length], ['tomlee', people + 2]);
  // Once the page asks for something as somebody who is in, it has heard, and the word is worth nothing.
  assert.equal(await here.me(), 'kailee');
  assert.equal((await join(f.browser(), { once: word })).status, 409);

  // The same for a link to come in on a second device, which works once.
  const { body: { url } } = await here('/devices/link', 'POST'), link = url.split('=')[1], laptop = f.browser();
  assert.equal((await f.browser()('/login', 'POST', { link, once: word, device: 'Laptop' })).status, 200);
  assert.equal((await f.browser()('/login', 'POST', { link, device: 'Laptop' })).status, 404);
  assert.equal((await laptop('/login', 'POST', { link, once: word, device: 'Laptop' })).status, 200);
  assert.deepEqual([await laptop.me(), state.devices.filter((d) => d.uid === 'kailee').map((d) => d.name)], ['kailee', ['Phone', 'Laptop']]);
  // Signed out from afar before it was heard of, it does not come back.
  const { body: { url: more } } = await here('/devices/link', 'POST'), next = { link: more.split('=')[1], once: word };
  await f.browser()('/login', 'POST', next);
  await here(`/devices/${state.devices.at(-1).id}`, 'DELETE');
  assert.equal((await f.browser()('/login', 'POST', next)).status, 404);
});

test('a program that comes in again and again piles up nothing without end, and puts out nobody who was there before', async (t) => {
  const f = await fixture(t), hers = f.browser(), laptop = f.browser(), first = f.browser(), { state } = f.server.store;
  const inside = async (b) => (await b('/session')).status, link = async (b) => (await b('/devices/link', 'POST')).body.url.split('=')[1], open = async (token) => (await first(`/devices/link/${token}`)).status;
  await hers('/login', 'POST', { key: keys.ava });
  await laptop('/login', 'POST', { key: keys.mia });
  // Pages opened with nothing but the cookie that lasts, as when it keeps no other.
  const pages = [], [name, key] = [...laptop.jar].find(([v]) => v.startsWith('weyuna_in_'));
  for (let i = 0; i < 30; i++) { const b = f.browser(); b.jar.set(name, key); await b.me(); pages.push(b); }
  assert.deepEqual([await inside(laptop), await inside(pages[0]), await inside(pages[29]), await laptop.me()], [401, 204, 204, 'mia']);
  // Links: the twenty newest of each person open.
  const avas = await link(hers), links = [];
  for (let i = 0; i < 21; i++) links.push(await link(laptop));
  assert.deepEqual([await open(links[0]), await open(links[1]), await open(links[20]), await open(avas)], [404, 200, 200, 200]);
  // Browsers: the last to come goes, one that a link brought before any other.
  await f.browser()('/login', 'POST', { link: links[20], device: 'by a link' });
  for (let i = 0; i < 99; i++) await f.browser()('/login', 'POST', { key: keys.mia, device: `${i}` });
  const mine = state.devices.filter((d) => d.uid === 'mia').map((d) => d.name);
  assert.deepEqual([mine.length, mine.includes('by a link'), mine[0], mine.at(-1), await inside(hers)], [100, false, '', '98', 204]);
  await f.browser()('/login', 'POST', { key: keys.mia, device: 'one more' });
  assert.deepEqual(state.devices.filter((d) => d.uid === 'mia').map((d) => d.name).slice(-2), ['97', 'one more']);
});

test('a device signed out from afar comes back with nothing that was made or saved there', async (t) => {
  const f = await fixture(t), { store } = f.server, laptop = f.browser(), phone = f.browser(), hers = f.browser();
  await laptop('/login', 'POST', { key: keys.mia });
  await hers('/login', 'POST', { key: keys.ava });
  const link = async (browser) => (await browser('/devices/link', 'POST')).body.url.split('=')[1], file = async (browser) => (await browser('/key', 'POST')).body.key;
  const comes = async (by) => (await f.browser()('/login', 'POST', by)).status, others = async () => (await laptop('/bootstrap')).body.devices.slice(1), endIt = async () => laptop(`/devices/${(await others())[0].id}`, 'DELETE');
  await phone('/login', 'POST', { link: await link(laptop) });
  const later = Date.now() + 90_000_000;
  t.mock.method(Date, 'now', () => later);

  const saved = await file(phone), spare = await link(phone), avas = await link(hers);
  for (const browser of [phone, hers]) await browser('/connect', 'POST');
  store.oauthCodes = new Map([['a', { agentUid: 'mia/dots' }], ['b', { agentUid: 'ava/kit' }]]);
  assert.deepEqual((await others()).map((d) => d.file), [true]);
  assert.equal((await endIt()).status, 200);
  assert.deepEqual([await comes({ key: saved }), await comes({ link: spare }), await comes({ link: avas })], [401, 404, 200]);
  assert.deepEqual([[...store.ways.values()].map((v) => v.owner), [...store.oauthCodes.keys()]], [['ava', 'ava', 'ava'], ['b']]);
  assert.ok(!store.madeUp('mia'));

  // One it did not have goes on; one that brought it in is as good as saved there.
  const mine = await file(laptop);
  await phone('/login', 'POST', { link: await link(laptop) });
  await endIt();
  assert.deepEqual([(await phone('/login', 'POST', { key: mine })).status, (await others()).map((d) => d.file), (await endIt()).status, await comes({ key: mine })], [200, [true], 200, 401]);
  // Signing out on the spot ends neither: what I made there is for me.
  const kept = await file(laptop), next = await link(laptop);
  await laptop('/logout', 'POST');
  assert.deepEqual([await comes({ key: kept }), await comes({ link: next })], [200, 200]);
});

test('whoever came in by a link puts nobody out for a day but those who did so after them, and saves no file; and can be put out at once', async (t) => {
  const f = await fixture(t), laptop = f.browser(), wrong = f.browser(), phone = f.browser(), tablet = f.browser();
  await f.browser()('/login', 'POST', { key: keys.ava });
  await laptop('/login', 'POST', { key: keys.mia, device: 'laptop' });
  const enter = async (browser, device) => { // each a moment after the one before
    await new Promise((done) => setTimeout(done, 2));
    return browser('/login', 'POST', { link: (await laptop('/devices/link', 'POST')).body.url.split('=')[1], device });
  };
  await enter(wrong, 'wrong');
  await enter(phone, 'phone');
  const end = async (by, name) => (await by(`/devices/${f.server.store.state.devices.find((d) => d.name === name).id}`, 'DELETE')).status;
  assert.deepEqual([await end(wrong, 'laptop'), (await wrong('/key', 'POST')).status, await end(phone, 'wrong')], [403, 403, 403]);
  assert.deepEqual([await end(wrong, 'phone'), await end(laptop, 'wrong'), await laptop.me()], [200, 200, 'mia']);

  // A file brings in without such a limit, and what came in with it is not theirs to end.
  const { key } = (await laptop('/key', 'POST')).body;
  await enter(wrong, 'wrong');
  await phone('/login', 'POST', { key, device: 'phone' });
  assert.deepEqual([await end(wrong, 'phone'), await end(phone, 'wrong')], [403, 200]);
  // It ends after a day, and at once when nobody is left who could be put out.
  await enter(wrong, 'wrong');
  await enter(tablet, 'tablet');
  await phone('/logout', 'POST');
  assert.equal((await wrong('/key', 'POST')).status, 403);
  await laptop('/logout', 'POST');
  assert.equal((await wrong('/key', 'POST')).status, 200);
  const later = Date.now() + 86_400_001;
  t.mock.method(Date, 'now', () => later);
  assert.deepEqual([await end(tablet, 'wrong'), (await tablet('/key', 'POST')).status], [200, 200]);
});

test('that day ends once its owner has read of it where they were in before, and not by what is said anywhere else', { timeout: 20_000 }, async (t) => {
  const f = await fixture(t), laptop = f.browser(), phone = f.browser(), second = f.browser(), byFile = f.browser(), ava = f.browser(), { state } = f.server.store;
  await ava('/login', 'POST', { key: keys.ava });
  await laptop('/login', 'POST', { key: keys.mia, device: 'laptop' });
  const link = async () => (await laptop('/devices/link', 'POST')).body.url.split('=')[1], id = (name) => state.devices.find((d) => d.name === name).id;
  for (const [browser, device] of [[phone, 'phone'], [second, 'second']]) {
    await new Promise((done) => setTimeout(done, 2)); // a moment after the one before
    await browser('/login', 'POST', { link: await link(), device });
  }
  await byFile('/login', 'POST', { key: keys.mia, device: 'by a file' });
  const end = async (by, name) => (await by(`/devices/${id(name)}`, 'DELETE')).status, know = async (by, name) => (await by(`/devices/${id(name)}/known`, 'POST')).status;
  // Never read: said by itself, by one that came after it, by one whose own day has not ended, or by somebody else, it counts for nothing.
  assert.deepEqual([await know(phone, 'phone'), await know(byFile, 'phone'), await know(phone, 'second'), await know(ava, 'phone')], [403, 403, 403, 404]);
  assert.deepEqual([await end(phone, 'laptop'), (await phone('/key', 'POST')).status, await end(second, 'laptop')], [403, 403, 403]);
  // Read: of that one only. Its open page hears of it, and another link opened there takes nothing back.
  const page = (await phone('/events')).body.body.getReader();
  assert.equal(await know(laptop, 'phone'), 200);
  for (let sent = ''; !/"name":"phone","at":"[^"]*","seen":"[^"]*"}/.test(sent);) sent += Buffer.from((await page.read()).value);
  await phone('/login', 'POST', { link: await link(), device: 'phone' });
  assert.deepEqual([(await phone('/key', 'POST')).status, await end(second, 'laptop'), await end(second, 'phone'), await end(phone, 'laptop')], [200, 403, 403, 200]);
});
