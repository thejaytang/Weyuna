import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { request } from 'node:http';
import { createApp } from '../server.js';
import { Store } from '../src/store.js';
import { isZh } from '../src/demo.js';

test('a demo opened in Chinese speaks Chinese, names and scripted agents too, keeps what people wrote, and stays so after a reset', async (t) => {
  const store = new Store({ replyDelay: 1 }), app = await createApp({ store, demo: true });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
  const base = `http://127.0.0.1:${app.address().port}/api`;
  const open = async (query) => (await fetch(`${base}/demo-login?${query}`, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  // Everything the demo itself says; a change of the seed without its Chinese shows here. What asks an agent for something is for it alone.
  const english = () => [...store.state.users.flatMap((u) => [u.name, u.bio]), ...store.state.messages.filter((m) => !m.assist).flatMap((m) => [m.text, m.demoHint]),
    ...store.state.conversations.flatMap((c) => [c.type === 'direct' ? '' : c.title, ...Object.values(c.demoHint ?? {}), ...(c.negotiations || []).map((n) => n.summary), ...(c.outcomes || []).map((o) => o.text)])]
    .filter((v) => /\p{L}/u.test((v ?? '').replace(/@[\w/]+/g, '')) && !isZh(v));

  await open('as=mia&lang=en');
  assert.ok(english().length > 40, 'an English window leaves it in English');
  await store.requestUser.run('ava', () => store.sendMessage('chat-ava', { text: 'My own words', clientMessageId: 'own-1' }));
  const cookie = await open('as=mia&lang=zh-CN');
  assert.deepEqual(english(), ['My own words']);
  assert.deepEqual(store.state.users.map((u) => u.name), ['米粒', '阿乐', '苏苏', '小雅', '娜娜', '方舟']);

  // A goal about Leo's question, one about Ava's and a question of Nina's: agents and people answer in Chinese.
  const mia = (work) => store.requestUser.run('mia', work), agentUid = 'mia/dots';
  await mia(() => store.giveGoal('chat-stall', { agentUid, messageId: 's8', text: '周二晚上或周三五点后' }));
  await mia(() => store.giveGoal('chat-ava', { agentUid, messageId: 'a5', text: '' }));
  await mia(() => store.sendMessage('chat-leo', { text: '箱子要还吗' }));
  const done = () => ['chat-stall', 'chat-ava'].every((id) => store.state.conversations.find((c) => c.id === id).outcomes?.length) && store.state.messages.at(-1).senderId !== 'mia';
  for (let i = 0; i < 400 && !done(); i += 1) await new Promise((r) => setTimeout(r, 5));
  assert.ok(done());
  assert.deepEqual(english(), ['My own words']);

  await fetch(`${base}/demo/reset`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.deepEqual([english(), store.setting('mia', 'language')], [[], 'zh-CN']);
});

test('everyone in the demo has a photograph for a face, some send one, and each says whose it is', async () => {
  const people = new URL('../public/assets/people/', import.meta.url), credits = await readFile(new URL('CREDITS.md', people), 'utf8'), s = new Store({ demoReplies: false }).state;
  const credited = (name) => assert.match(credits, new RegExp(`^\\| \`${name}\` \\| \\[.+\\]\\(https://.+\\) \\| .+ \\|$`, 'm'));
  for (const { id, picture } of s.users) {
    assert.equal(picture, `/assets/people/${id}.jpg`);
    assert.ok((await stat(new URL(`${id}.jpg`, people))).size < 40_000, `${id}: small enough for a list`);
    credited(`${id}.jpg`);
  }
  const sent = s.messages.flatMap((m) => m.attachments ?? []);
  assert.deepEqual(sent.map((f) => f.url), ['candles', 'sticker', 'snow'].map((name) => `/assets/people/${name}.jpg`));
  for (const { name, size } of sent) {
    assert.equal((await stat(new URL(name, people))).size, size);
    credited(name);
  }
});

test('a phone on the same Wi-Fi signs in as Mia with the printed address, in its own language, and gets nothing else of the demo', async (t) => {
  const start = async (options) => {
    const app = await createApp({ store: new Store({ demoReplies: false }), demo: true, ...options });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
    // The Host a phone sends; fetch drops a custom one.
    return { store: app.store, get: (path, headers = {}) => new Promise((resolve, reject) => request(`http://127.0.0.1:${app.address().port}/api${path}`,
      { headers: { host: '192.168.1.23:3000', ...headers } }, async (r) => { let text = ''; for await (const v of r) text += v; resolve({ status: r.statusCode, headers: r.headers, text }); }).on('error', reject).end()) };
  };
  const { store, get } = await start({ phoneCode: '1f0c9a77b2' });
  const inside = await get('/phone/1f0c9a77b2', { 'accept-language': 'zh-CN,zh;q=0.9' }), cookie = inside.headers['set-cookie'][0].split(';')[0];
  assert.deepEqual([inside.status, inside.headers.location, store.setting('mia', 'language')], [302, '/', 'zh-CN']);
  assert.equal(JSON.parse((await get('/bootstrap', { cookie })).text).currentUserId, 'mia');
  assert.equal(JSON.parse((await get('/demo', { cookie })).text).people, null);
  // Another language leaves the account's as it is.
  await get('/phone/1f0c9a77b2', { 'accept-language': 'en-US' });
  assert.equal(store.setting('mia', 'language'), 'zh-CN');
  for (const path of ['/phone/1f0c9a77b3', '/phone/', '/phone/undefined', '/demo-login?as=mia']) assert.notEqual((await get(path)).status, 302, path);
  for (const options of [{}, { demo: false, phoneCode: 'c' }]) assert.notEqual((await (await start(options)).get(`/phone/${options.phoneCode}`)).status, 302);
});
