// A server that holds nobody made up: who comes first, and how they come back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-first-')), f = { file: join(dir, 'weyuna-state.json') };
  f.stop = async () => { f.server.closeAllConnections(); await new Promise((done) => f.server.close(done)); };
  t.after(async () => { await f.stop(); await rm(dir, { recursive: true, force: true, maxRetries: 9 }); });
  f.start = async () => {
    f.server = await createApp({ nobody: true, loginKeys: {}, dataFile: f.file });
    f.server.listen(0, '127.0.0.1');
    await once(f.server, 'listening');
  };
  f.browser = () => {
    const jar = new Map();
    return async (path, method = 'GET', body) => {
      const r = await fetch(`http://127.0.0.1:${f.server.address().port}/api${path}`, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json', cookie: [...jar].map((v) => v.join('=')).join('; ') } });
      for (const line of r.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(line); jar.set(name, value); }
      return { status: r.status, body: await r.json() };
    };
  };
  await f.start();
  return f;
}

test('nobody is on a new server; the printed link brings in the first one, once, who makes a group alone and brings a friend by its link', async (t) => {
  const f = await fixture(t), { token, name } = f.server.printed(), zhou = f.browser(), dawei = f.browser(), late = f.browser();
  assert.deepEqual([name, f.server.store.state.users, f.server.store.state.conversations], [undefined, [], []]);
  assert.deepEqual((await zhou(`/devices/link/${token}`)).body, { first: true }); // looking at it uses nothing up
  for (const name of ['  ', '\u200b']) assert.equal((await zhou('/login', 'POST', { link: token, name })).status, 400); // nor does a name nobody can see
  const { uid } = (await zhou('/login', 'POST', { link: token, name: '小周', device: 'iPhone' })).body, me = (await zhou('/bootstrap')).body;
  assert.match(uid, /^guest\d{7}$/);
  assert.deepEqual([me.currentUserId, me.users.map((u) => u.name), me.conversations], [uid, ['小周'], []]);
  for (const path of [`/devices/link/${token}`, '/login']) assert.equal((await late(path, ...(path === '/login' ? ['POST', { link: token, name: '小吴' }] : []))).status, 404);
  const made = await zhou('/conversations', 'POST', { type: 'group', title: '周六摆摊', memberIds: [] }), { id } = made.body.conversation ?? {};
  assert.deepEqual([made.status, made.body.error, made.body.conversation?.memberIds], [201, undefined, [uid]]);
  const invite = (await zhou('/invites', 'POST', { conversationId: id })).body, friend = await dawei(`/invites/${new URL(invite.url).searchParams.get('invite')}/accept`, 'POST', { name: '大伟', device: 'Android' });
  const theirs = (await dawei('/bootstrap')).body, number = async (who) => (await who('/bootstrap')).body.conversations[0].unread, wu = f.browser();
  assert.deepEqual([await number(zhou), await number(dawei)], [1, 0]); // the moment 小周 waits for has its red number
  await zhou(`/conversations/${id}`, 'PATCH', { read: true });
  await wu(`/invites/${(await zhou('/invites', 'POST', { conversationId: id })).body.token}/accept`, 'POST', { name: '小吴' });
  assert.deepEqual([await number(zhou), await number(dawei)], [1, 0]); // whoever did not send the link reads a line about it
  assert.deepEqual([friend.status, friend.body.conversationId, theirs.conversations[0].memberIds.length], [200, id, 2]);
  assert.deepEqual([theirs.host, me.host], ['小周', null]); // whose computer it is, for when that one sleeps; null: mine
  assert.equal((await zhou('/conversations', 'POST', { type: 'direct', title: 'x', memberIds: [] })).status, 400);
});

test('a link that was sent to the wrong place ends with a new one: mine for that chat, and nobody else\'s', async (t) => {
  const f = await fixture(t), zhou = f.browser(), dawei = f.browser(), friend = f.browser();
  await zhou('/login', 'POST', { link: f.server.printed().token, name: '小周' });
  const group = async (title) => (await zhou('/conversations', 'POST', { type: 'group', title })).body.conversation.id, [stall, ski] = [await group('摆摊'), await group('滑雪')];
  const link = async (who, conversationId, instead) => { const { status, body } = await who('/invites', 'POST', { conversationId, instead }); assert.equal(status, 201); return { ...body, opens: async () => (await friend(`/invites/${body.token}`)).status }; };
  const first = await link(zhou, stall), other = await link(zhou, ski), mine = await link(zhou, null);
  assert.deepEqual([first.older, other.older, mine.older], [false, false, false]); // the first of each: nothing to put right
  await dawei(`/invites/${first.token}/accept`, 'POST', { name: '大伟' });
  const his = await link(dawei, stall), again = await link(zhou, stall);
  assert.deepEqual([his.older, again.older], [false, true]);
  const fresh = await link(zhou, stall, true);
  assert.equal(fresh.older, false);
  assert.deepEqual(await Promise.all([first, again, fresh, his, other, mine].map((v) => v.opens())), [404, 404, 200, 200, 200, 200]);
  const personal = await link(zhou, null, true);
  assert.deepEqual(await Promise.all([mine, personal, fresh].map((v) => v.opens())), [404, 200, 200]);
});

test('at each later start the server prints a link by which the first one comes in again, after every phone is lost', async (t) => {
  const f = await fixture(t), zhou = f.browser(), { uid } = (await zhou('/login', 'POST', { link: f.server.printed().token, name: 'Zhou Wen', device: 'iPhone' })).body;
  assert.equal(uid, 'zhouwen');
  await f.stop();
  assert.equal(JSON.parse(await readFile(f.file, 'utf8')).currentUserId, uid);
  await f.start();
  const { token, name } = f.server.printed(), phone = f.browser(), other = f.browser();
  assert.equal(name, 'Zhou Wen');
  const door = (await phone(`/devices/link/${token}`)).body;
  assert.deepEqual([door.name, door.mine, door.first], ['Zhou Wen', false, undefined]);
  assert.equal((await phone('/login', 'POST', { link: token, name: 'Somebody else', device: 'Android' })).body.uid, uid);
  assert.equal((await phone('/bootstrap')).body.currentUserId, uid);
  assert.equal((await other('/login', 'POST', { link: token, device: 'iPad' })).status, 404); // once
  assert.equal((await zhou('/bootstrap')).body.currentUserId, uid); // whoever was in stays in
});

test('a printed link that comes in as somebody ends after ten minutes; one for whoever comes first waits', async (t) => {
  const f = await fixture(t), first = f.server.printed().token, page = f.browser();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 30 * 86_400_000 });
  assert.deepEqual((await page(`/devices/link/${first}`)).body, { first: true });
  await page('/login', 'POST', { link: first, name: '小周' });
  const { token } = f.server.printed(), late = f.browser();
  t.mock.timers.setTime(Date.now() + 599_000);
  assert.equal((await late(`/devices/link/${token}`)).body.name, '小周');
  t.mock.timers.setTime(Date.now() + 2000);
  assert.deepEqual([(await late(`/devices/link/${token}`)).status, (await late('/login', 'POST', { link: token })).status], [404, 404]);
});

test('a typed yes counts in the demo, and on a server of one\'s own only when it is switched on', async (t) => {
  const made = async (options) => { const dir = await mkdtemp(join(tmpdir(), 'weyuna-yes-')), server = await createApp({ loginKeys: {}, dataFile: join(dir, 'weyuna-state.json'), ...options }); t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 })); return [server.store.typedYes, server.store.saidYes]; };
  assert.deepEqual([await made({ demo: true }), await made({ nobody: true }), await made({ friends: true }), await made({ nobody: true, typedYes: true }), await made({ demo: true, saidYes: false })], [[true, true], [false, false], [false, false], [true, true], [true, false]]);
});
