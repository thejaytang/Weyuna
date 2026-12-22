import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { typicalReply } from '../src/agents.js';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fixture(t) {
  const server = await createApp({ store: new Store({ demoReplies: false }), loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const controller = new AbortController();
  t.after(() => { controller.abort(); server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const cookie = async (uid) => (await post('/api/login', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
  // The data of each state event one device receives, as the bytes the server wrote.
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
  return { server, base, post, listen, mia: await cookie('mia'), ava: await cookie('ava') };
}

// The server builds what one event sends each person once and writes it to every device they have open, so it must be keyed
// by person: Mia's two devices get the same update, Ava gets her own, without what only Mia may read.
test('an event sends each person their own snapshot, the same on every device they have open', async (t) => {
  const { base, listen, mia, ava } = await fixture(t);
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

// The snapshot is serialised straight from the store, and an agent's typical reply time is worked out once for everyone an
// event reaches. Neither may change a byte of what a person receives: the reference here copies the snapshot first and
// works out each agent's time on its own, as the server did before.
test('an event carries, byte for byte, a deep copy of the snapshot with each reply time worked out on its own', async (t) => {
  const { server, post, listen, mia, ava } = await fixture(t);
  const store = server.store;
  // dots answers a mention, so it has a typical reply time, which Mia and Ava both receive.
  const { token } = await (await post('/api/agents', { action: 'rotate', uid: 'mia/dots' }, { cookie: mia })).json();
  const { message: asked } = await (await post('/api/conversations/chat-mia/messages', { text: 'dots, is Mia free at 3?', mentions: ['mia/dots'] }, { cookie: ava })).json();
  assert.equal((await post('/api/agent/v1/conversations/chat-mia/messages', { text: 'She is.', clientMessageId: 'r1', replyToId: asked.id },
    { authorization: `Bearer ${token}` })).status, 201);
  assert.equal(typeof typicalReply(store.state, 'mia/dots'), 'number');

  const [toMia, toAva] = [listen(mia), listen(ava)];
  await wait(300);
  toMia.length = toAva.length = 0;
  const { message } = await (await post('/api/conversations/chat-mia/messages', { text: 'Thanks!' }, { cookie: ava })).json();
  await wait(300);
  for (const [uid, events] of [['mia', toMia], ['ava', toAva]]) {
    const state = structuredClone(store.snapshot(uid));
    for (const a of state.agents) a.typicalReplyMs = typicalReply(store.state, a.uid);
    assert.equal(typeof state.agents.find((a) => a.uid === 'mia/dots').typicalReplyMs, 'number');
    assert.equal(events.length, 1);
    assert.equal(events[0], JSON.stringify({ type: 'message.created', state, payload: { id: message.id, conversationId: 'chat-mia', senderId: 'ava' } }), uid);
  }
});

test('a device asks whether it is still signed in without loading anything', async (t) => {
  const { base, mia } = await fixture(t);
  const signedIn = await fetch(`${base}/api/session`, { headers: { cookie: mia } });
  assert.deepEqual([signedIn.status, await signedIn.text()], [204, '']);
  assert.equal((await fetch(`${base}/api/session`)).status, 401);
});
