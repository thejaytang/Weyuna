import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { request } from 'node:http';
import { createApp } from '../server.js';
import { Store } from '../src/store.js';
import { isZh, threeWay } from '../src/demo.js';

test('a demo opened in Chinese speaks Chinese, its scripted agents too, keeps what people wrote, and stays so after a reset', async (t) => {
  const store = new Store({ replyDelay: 1 }), app = await createApp({ store, demo: true });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
  const base = `http://127.0.0.1:${app.address().port}/api`;
  const open = async (query) => (await fetch(`${base}/demo-login?${query}`, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  // Everything the demo itself says; a change of the seed without its Chinese shows here. What asks an agent for something is for it alone.
  const english = () => [...store.state.users.map((u) => u.bio), ...store.state.messages.filter((m) => !m.assist).map((m) => m.text),
    ...store.state.conversations.flatMap((c) => [c.type === 'direct' ? '' : c.title, c.description, ...(c.negotiations || []).map((n) => n.summary), ...(c.outcomes || []).map((o) => o.text)])]
    .filter((v) => v && !isZh(v));

  await open('as=ava&lang=en');
  assert.ok(english().length > 20, 'an English window leaves it in English');
  await store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'My own words', clientMessageId: 'own-1' }));
  const cookie = await open('as=mia&lang=zh-CN');
  assert.deepEqual(english(), ['My own words']);

  // Leo's cabin question and Nina's, handed off (she has no agent and answers dots herself), and the three-way step.
  await store.requestUser.run('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
  await store.requestUser.run('mia', () => store.startNegotiation('chat-studio', { messageId: 'm-studio-nina', agentUid: 'mia/dots' }));
  await threeWay(store);
  const settled = (said) => store.state.conversations.some((c) => c.outcomes?.some((o) => said.test(o.text)));
  for (const said of [/公共账/, /明天三点/]) {
    for (let i = 0; i < 200 && !settled(said); i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.ok(settled(said), `a result in Chinese: ${said}`);
  }
  assert.deepEqual(english(), ['My own words']);

  await fetch(`${base}/demo/reset`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.deepEqual([english(), store.setting('mia', 'language')], [[], 'zh-CN']);
});

test('everyone in the demo has a photograph for a face, and each says whose it is', async () => {
  const people = new URL('../public/assets/people/', import.meta.url), credits = await readFile(new URL('CREDITS.md', people), 'utf8');
  for (const { id, picture } of new Store().state.users) {
    assert.equal(picture, `/assets/people/${id}.jpg`);
    assert.ok((await stat(new URL(`${id}.jpg`, people))).size < 40_000, `${id}: small enough for a list`);
    assert.match(credits, new RegExp(`^\\| \`${id}\\.jpg\` \\| \\[.+\\]\\(https://.+\\) \\| .+ \\|$`, 'm'));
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
