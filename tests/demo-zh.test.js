import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server.js';
import { Store } from '../src/store.js';
import { isZh } from '../src/demo-zh.js';

test('a demo opened in Chinese speaks Chinese, its scripted agents too, keeps what people wrote, and stays so after a reset', async (t) => {
  const store = new Store({ replyDelay: 1 }), app = await createApp({ store, demo: true });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); return new Promise((resolve) => app.close(resolve)); });
  const base = `http://127.0.0.1:${app.address().port}/api`;
  const open = async (query) => (await fetch(`${base}/demo-login?${query}`, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0];
  // Everything the demo itself says; a change of the seed without its Chinese shows here.
  const english = () => [...store.state.users.map((u) => u.bio), ...store.state.messages.map((m) => m.text),
    ...store.state.conversations.flatMap((c) => [c.type === 'direct' ? '' : c.title, c.description, ...(c.negotiations || []).map((n) => n.summary), ...(c.outcomes || []).map((o) => o.text)])]
    .filter((v) => v && !isZh(v));

  await open('as=ava&lang=en');
  assert.ok(english().length > 20, 'an English window leaves it in English');
  await store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'My own words', clientMessageId: 'own-1' }));
  const cookie = await open('as=mia&lang=zh-CN');
  assert.deepEqual(english(), ['My own words']);

  // Leo's cabin question, handed off, and the three-way step.
  await store.requestUser.run('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
  await store.demoThreeWay();
  const trip = store.state.conversations.find((c) => c.id === 'chat-trip');
  for (let i = 0; i < 200 && !trip.outcomes.some((o) => /公共账/.test(o.text)); i += 1) await new Promise((r) => setTimeout(r, 5));
  assert.ok(trip.outcomes.some((o) => /公共账/.test(o.text)), 'the talk ends with a result in Chinese');
  assert.deepEqual(english(), ['My own words']);

  await fetch(`${base}/demo/reset`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
  assert.deepEqual([english(), store.setting('mia', 'language')], [[], 'zh-CN']);
});
