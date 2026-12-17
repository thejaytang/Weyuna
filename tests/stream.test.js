import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The server builds what one event sends each person once and writes it to every device they have open, so it must be keyed
// by person: Mia's two devices get the same update, Ava gets her own, without what only Mia may read.
test('an event sends each person their own snapshot, the same on every device they have open', async (t) => {
  const server = await createApp({ store: new Store({ demoReplies: false }), loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const controller = new AbortController();
  t.after(() => { controller.abort(); server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = async (uid) => (await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: keys[uid] }) })).headers.get('set-cookie').split(';')[0];
  const listen = (c) => {
    const events = [];
    fetch(`${base}/api/events`, { headers: { cookie: c }, signal: controller.signal }).then(async (response) => {
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
          const block = buffer.slice(0, end);
          if (block.startsWith('event: state')) events.push(block.split('\n').find((line) => line.startsWith('data: ')).slice(6));
        }
      }
    }).catch(() => {});
    return events;
  };
  const [mia, ava] = [await cookie('mia'), await cookie('ava')];
  const phone = listen(mia), laptop = listen(mia), avas = listen(ava);
  await wait(300);
  for (const events of [phone, laptop, avas]) events.length = 0;
  await fetch(`${base}/api/conversations/chat-trip/messages`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ava },
    body: JSON.stringify({ text: 'Who brings the map?' }) });
  await wait(300);
  assert.equal(phone.length, 1);
  assert.equal(phone[0], laptop[0]);
  const forMia = JSON.parse(phone[0]).state, forAva = JSON.parse(avas[0]).state;
  assert.deepEqual([forMia.currentUserId, forAva.currentUserId], ['mia', 'ava']);
  // Mia takes part in the agents' talk in Alpine Weekend; Ava does not, so its turns reach only Mia.
  assert.ok(forMia.messages.some((m) => m.id === 'm-trip-n1'));
  assert.ok(!forAva.messages.some((m) => m.id === 'm-trip-n1'));
});
