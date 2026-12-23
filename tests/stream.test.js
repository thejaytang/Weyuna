import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from './world.js';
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
  // One device's stream. The array holds the data of each state event, as the bytes the server wrote; `users` holds the
  // rows it was sent. `after` is the count the device loaded with; an app from before events were narrowed sends none.
  const open = new Set();
  const listen = (c, after, signal = controller.signal) => {
    const events = Object.assign([], { users: [], mark: 0 });
    open.add(events);
    signal.addEventListener('abort', () => open.delete(events));
    fetch(`${base}/api/events${after === undefined ? '' : `?after=${after}`}`, { headers: { cookie: c }, signal }).then(async (response) => {
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
          const [name, data] = buffer.slice(0, end).split('\n');
          if (name === 'event: state') events.push(data.slice(6));
          if (name === 'event: user') events.users.push(JSON.parse(data.slice(6)));
          if (name === 'event: typing') events.mark = JSON.parse(data.slice(6)).mark;
        }
      }
    }).catch(() => {});
    return events;
  };
  // Resolves once every open stream has received all that was sent so far: a last event, for these streams only, has arrived.
  let marks = 0;
  const caughtUp = async () => {
    const mark = ++marks;
    for (let i = 0; [...open].some((events) => events.mark !== mark); i++) {
      assert.ok(i < 400, 'the streams caught up');
      server.store.emit('typing', { mark, to: Object.keys(keys) });
      await wait(10);
    }
  };
  const loaded = async (c) => (await (await fetch(`${base}/api/bootstrap`, { headers: { cookie: c } })).json()).sync.n;
  return { server, base, post, listen, caughtUp, loaded, mia: await cookie('mia'), ava: await cookie('ava') };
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

// The snapshot is serialised straight from the store, which it shares objects with: the reference here copies it first.
test('an event carries each person\'s own snapshot, byte for byte', async (t) => {
  const { server, post, listen, mia, ava } = await fixture(t);
  const store = server.store;
  const [toMia, toAva] = [listen(mia), listen(ava)];
  await wait(300);
  toMia.length = toAva.length = 0;
  const { message } = await (await post('/api/conversations/chat-mia/messages', { text: 'Thanks!' }, { cookie: ava })).json();
  await wait(300);
  for (const [uid, events] of [['mia', toMia], ['ava', toAva]]) {
    const state = { ...structuredClone(store.snapshot(uid)), sync: { n: store.eventCount(uid) } }; // the count tells the page which of two answers is newer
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

// A page loads everything and then opens its stream, saying the count it loaded with. Nothing is sent twice; what happened
// in between, or while a stream was away, is made up for with one snapshot, to that device alone.
test('a page that has just loaded is sent nothing again; one that missed something, or reconnects, is sent its snapshot', async (t) => {
  const { server, post, listen, caughtUp, loaded, mia, ava } = await fixture(t);
  const avas = listen(ava, await loaded(ava));
  await caughtUp();
  const n = await loaded(mia), away = new AbortController(), phone = listen(mia, n, away.signal);
  await caughtUp();
  // Each device learns who is online from that person's row, its own included; nobody is sent a snapshot.
  assert.deepEqual([phone.length, avas.length, avas.users.map((u) => [u.id, u.online]), phone.users.map((u) => [u.id, u.online])],
    [0, 0, [['ava', true], ['mia', true]], [['mia', true]]]);

  // The browser reconnects with the same address, so the same count. Mia's own arrival moved it: she is sent a snapshot.
  away.abort();
  while (server.store.connections.get('mia')) await wait(5);
  const back = listen(mia, n);
  await caughtUp();
  assert.deepEqual([back.length, JSON.parse(back[0]).type, avas.length, avas.users.slice(2).map((u) => [u.id, u.online])], [1, 'refresh', 0, [['mia', false], ['mia', true]]]);

  // A message that lands between loading and opening the stream is not lost.
  const before = await loaded(mia);
  const { message } = await (await post('/api/conversations/chat-mia/messages', { text: 'Are you there?' }, { cookie: ava })).json();
  const laptop = listen(mia, before);
  await caughtUp();
  assert.equal(laptop.length, 1);
  assert.ok(JSON.parse(laptop[0]).state.messages.some((m) => m.id === message.id));
  const tablet = listen(mia, await loaded(mia));
  await caughtUp();
  assert.equal(tablet.length, 0);
});

// A page cannot see a comment, and a computer that falls asleep closes nothing: only the beat that is missing tells it.
test('the stream beats every 20 seconds, as an event a page can hear', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { base, mia } = await fixture(t), stream = new AbortController();
  t.after(() => stream.abort());
  const reader = (await fetch(`${base}/api/events`, { headers: { cookie: mia }, signal: stream.signal })).body.getReader();
  let heard = '';
  const hear = async (what) => { while (!what.test(heard)) heard += new TextDecoder().decode((await reader.read()).value); };
  await hear(/event: ready/);
  t.mock.timers.tick(19_999);
  assert.doesNotMatch(heard, /beat/);
  t.mock.timers.tick(1);
  await hear(/event: beat\ndata: 1\n\n/);
});
