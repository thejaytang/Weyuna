import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { Store, talkVia } from './world.js';
import { createApp } from '../server.js';

// Whether somebody is home for an agent, what a program on duty for it is told (/sync?duty), and the demo's script, which gives way
// to a real client and comes back. Seeded: Mia's dots, her delegate, reads chat-mia (with Ava) and Product Studio (chat-studio: Ava,
// Mia, Noah, Nina, Leo); Leo's muse reads Alpine Weekend (chat-trip: Ava, Leo, Sora, Mia).
// In the demo the others are simulated, and only Ava and Mia sign in.
async function fixture(t, { demo = false } = {}) {
  const keys = Object.fromEntries((demo ? ['ava', 'mia'] : ['ava', 'mia', 'leo', 'noah']).map((uid) => [uid, uid.padEnd(43, '-')]));
  const store = new Store({ demoReplies: demo, replyDelay: 5 });
  store.graceMs = 60;
  store.connections.set('mia', 1); // she is here, so nothing goes to her delegate, but where a test sends her away
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = async (path, method = 'GET', body, headers = {}, signal) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body), signal });
    return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], body: await r.json() };
  };
  const f = { store };
  for (const uid of Object.keys(keys)) {
    const { cookie } = await send('/api/login', 'POST', { key: keys[uid] });
    f[uid] = async (path, method, body) => (await send(`/api${path}`, method, body, { cookie })).body;
  }
  let id = 0;
  // An agent as a client holds it: its API, a poll that can be hung up, and check_inbox.
  f.client = async (uid) => {
    const { token } = await f[uid.split('/')[0]]('/agents', 'POST', { action: 'rotate', uid }), authorization = `Bearer ${token}`;
    const api = (path, method, body, signal) => send(`/api/agent/v1${path}`, method, body, { authorization }, signal);
    return { api,
      say: async (chat, body) => (await api(`/conversations/${chat}/messages`, 'POST', { clientMessageId: `c-${++id}`, ...body })).body.message,
      duty: async (query = '') => (await api(`/sync?duty=Test${query}`)).body,
      waiting: async () => (await api('/sync?duty=Test')).body.waiting.map(({ messageId, negotiationId, delivery, fromOwner }) => [messageId ?? negotiationId, delivery, fromOwner]),
      inbox: async () => (await send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_inbox', arguments: {} } }, { authorization })).body.result.structuredContent };
  };
  f.say = async (who, chat, text, extra) => (await f[who](`/conversations/${chat}/messages`, 'POST', { text, ...extra })).message;
  // Ava answers what dots once asked her for a goal that is over: such an answer is meant for dots, and for no goal.
  f.replies = async (dots) => {
    const goal = (await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', text: 'Ask her for the file' })).message, asks = await dots.say('chat-mia', { text: 'Asking for Mia: which file is it?', goalId: goal.id });
    await f.mia(`/messages/${goal.id}`, 'DELETE');
    return (text) => f.say('ava', 'chat-mia', text, { replyToId: asks.id });
  };
  f.agent = (uid) => store.state.agents.find((a) => a.uid === uid);
  f.row = async (who, uid) => (await f[who]('/bootstrap')).agents.find((a) => a.uid === uid);
  // Who is told of each coming and going, and nobody else is sent anything.
  f.told = [];
  store.subscribe(({ type, people, rows }) => { if (type === 'presence' && !rows.length) f.told.push([...people].sort()); });
  return f;
}
const until = async (yes) => { for (let i = 0; i < 200 && !await yes(); i++) await pause(5); assert.ok(await yes()); };

test('an agent is home while it waits for news and a moment after, and only those who are shown it hear of it', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots'), online = async () => (await f.row('mia', 'mia/dots')).online;
  // Looking in now and then is not being home.
  await dots.inbox();
  await dots.api('/sync');
  assert.deepEqual([await online(), f.told], [false, []]);
  const { nextCursor } = (await dots.api('/sync')).body, hang = new AbortController();
  const poll = dots.api(`/sync?wait=30&cursor=${nextCursor}`, 'GET', undefined, hang.signal).catch(() => {});
  await until(online);
  // Mia alone is told, and nobody else could read it.
  assert.deepEqual([f.told, (await f.row('ava', 'mia/dots'))?.online], [[['mia']], undefined]);
  // Between two polls it is still home, and nothing is sent.
  const next = dots.api(`/sync?wait=1&cursor=${nextCursor}`);
  hang.abort();
  await poll;
  await next;
  await pause(20);
  assert.deepEqual([await online(), f.told.length], [true, 1]);
  await until(async () => !await online());
  assert.deepEqual(f.told, [['mia'], ['mia']]);
});

test('everyone in a talk that has begun hears whether an agent in it is home; before that nobody but its owner', async (t) => {
  const f = await fixture(t), muse = await f.client('leo/muse');
  await f.client('mia/dots');
  await talkVia(f.store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' });
  f.store.graceMs = 600; // it is asked twice before muse is gone, also on a busy computer
  await muse.duty();
  assert.deepEqual([f.told, (await f.row('mia', 'leo/muse')).online], [[['leo']], undefined]);
  await f.store.requestUser.run('leo', () => f.store.updateNegotiation('chat-trip', f.store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.at(-1).id, { action: 'approve' }));
  assert.equal((await f.row('mia', 'leo/muse')).online, true);
  await until(async () => !(await f.row('leo', 'leo/muse')).online);
  assert.deepEqual(f.told.at(-1), ['leo', 'mia']);
});

test('a program on duty says what it starts and what that may read, for its owner alone, and a second one takes over from the first', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots');
  const { nextCursor, language } = await dots.duty('&folder=map-app');
  assert.equal(language, 'en');
  assert.deepEqual([(await f.row('mia', 'mia/dots')).onDuty, (await f.row('ava', 'mia/dots'))?.onDuty], [{ app: 'Test', folder: 'map-app' }, undefined]);
  const first = dots.api(`/sync?duty=Test&wait=30&cursor=${nextCursor}`);
  await pause(30);
  const second = dots.api(`/sync?duty=Test&wait=1&cursor=${nextCursor}`);
  const { status, body } = await first;
  assert.deepEqual([status, body.error], [409, 'Another program is on duty for this agent now']);
  assert.equal((await second).status, 200);
});

test('what waits is what needs an answer from the agent now and is new to its inbox', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots');
  assert.deepEqual(await dots.waiting(), []);
  // Its owner asks in private, someone answers it, someone asks its owner who is here: the first two are for it.
  const reply = await f.replies(dots);
  assert.deepEqual(await dots.waiting(), []);
  const asked = (await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', text: 'What is open?', alone: true })).message;
  const answer = await reply('Which files are there?');
  await f.say('ava', 'chat-mia', 'Mia, lunch?', { mentions: ['mia'] });
  const both = [[asked.id, 'assist', true], [answer.id, 'mentioned', false]];
  assert.deepEqual(await dots.waiting(), both);
  // Read is not answered, but it is not new. A run that failed gives it back; what is answered stays away.
  const { inbox: before } = await dots.duty();
  assert.equal((await dots.inbox()).waiting.length, 2);
  assert.deepEqual(await dots.waiting(), []);
  await dots.say('chat-mia', { text: 'The plan.', replyToId: asked.id });
  const back = await dots.api('/inbox', 'POST', { again: before });
  assert.deepEqual([back.status, back.body.inbox, await dots.waiting()], [200, before, [both[1]]]);
  assert.deepEqual((await dots.inbox()).waiting.map((e) => e.message.id), [answer.id]);
  // Neither moves it the other way, and a cursor nobody gave out is refused.
  const { inbox: now, nextCursor } = await dots.duty();
  assert.equal((await dots.api('/inbox', 'POST', { done: before })).body.inbox, now);
  await reply('And the title?');
  assert.equal((await dots.api('/inbox', 'POST', { again: (await dots.duty()).nextCursor })).body.inbox, now);
  assert.equal((await dots.waiting()).length, 1);
  await dots.api('/inbox', 'POST', { done: (await dots.duty()).nextCursor });
  assert.deepEqual(await dots.waiting(), []);
  for (const wrong of [{}, { again: 'u99999' }, { done: 7 }, { again: nextCursor.slice(1) }]) assert.equal((await dots.api('/inbox', 'POST', wrong)).status, 400);

  // Away, a question to her goes to her delegate, until she is back.
  f.store.connections.set('mia', 0);
  const away = await f.say('ava', 'chat-mia', 'Can we move to Friday?', { also: 'mia' });
  assert.deepEqual(await dots.waiting(), [[away.id, 'delegation_candidate', false]]);
  f.store.connections.set('mia', 1);
  assert.deepEqual(await dots.waiting(), []);
});

test('a goal on what a friend asked waits for the agent again when the friend answers under its question, and when they decline what it proposes', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots'), read = () => dots.inbox();
  const ask = await f.say('ava', 'chat-studio', 'Mia, when do we ship?', { mentions: ['mia'] });
  const { message: request } = await f.mia('/conversations/chat-studio/goals', 'POST', { messageId: ask.id, agentUid: 'mia/dots' });
  assert.deepEqual(await dots.waiting(), [[request.id, 'assist', true]]);
  await read();
  const asks = await dots.say('chat-studio', { text: 'Ava, Thursday or Friday?', replyToId: ask.id, mentions: ['ava'] });
  await dots.api('/inbox', 'POST', { again: 'u0' });
  assert.deepEqual(await dots.waiting(), [], 'it waits for Ava');
  // Others write in between; Ava answers with the question under her field. What she writes without it is not for the agent. It is part of what Mia asked for.
  await f.say('noah', 'chat-studio', 'Coffee, anyone?');
  const answer = await f.say('ava', 'chat-studio', 'Friday is fine', { replyToId: asks.id, linked: true });
  await f.say('ava', 'chat-studio', 'And coffee, yes');
  await read();
  await dots.api('/inbox', 'POST', { again: 'u0' });
  assert.deepEqual(await dots.waiting(), [[request.id, 'assist', true], [answer.id, 'mentioned', true]]);
  assert.deepEqual((await read()).waiting.filter((e) => e.message.id === answer.id).map((e) => e.message.content.text), ['Friday is fine']);
  const { body: { outcome } } = await dots.api('/conversations/chat-studio/outcomes', 'POST', { text: 'We ship on Friday', sourceId: ask.id });
  await read();
  assert.deepEqual(await dots.waiting(), []);
  for (const [who, action] of [['mia', 'confirm'], ['ava', 'decline']]) await f[who](`/conversations/chat-studio/outcomes/${outcome.id}`, 'PATCH', { action });
  assert.ok((await dots.waiting()).some(([id]) => id === request.id), 'it is with the agent again');
});

test('what was held for the owner is open again once they discard it, for a goal and in a talk, but no other answer is', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots'), muse = await f.client('leo/muse');
  const answer = await (await f.replies(dots))('How do I reach Mia?');
  const ask = await f.say('ava', 'chat-studio', 'Mia, when do we ship?', { mentions: ['mia'] });
  const { message: request } = await f.mia('/conversations/chat-studio/goals', 'POST', { messageId: ask.id, agentUid: 'mia/dots' });
  await dots.inbox();
  const held = [await dots.say('chat-mia', { text: 'mia@example.com', replyToId: answer.id }), await dots.say('chat-studio', { text: 'Write to mia@example.com', replyToId: ask.id })];
  assert.deepEqual([held.map((m) => m.held.reason), await dots.waiting()], [['an email address', 'an email address'], []]);
  for (const m of held) await f.mia(`/messages/${m.id}/held`, 'POST', { action: 'discard' });
  assert.deepEqual(await dots.waiting(), [[request.id, 'assist', true]]);

  await f.leo('/settings', 'PATCH', { agentTalks: 'now' });
  const { negotiation } = await talkVia(f.store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' });
  const say = (who, text) => who.say('chat-trip', { text, negotiationId: negotiation.id });
  const turn = [negotiation.id, 'negotiation', true], turnOf = async (who) => (await who.waiting()).filter(([id]) => id === negotiation.id);
  // A talk that starts is news to both; whose turn it is says who is needed.
  const starts = (await turnOf(dots)).length ? dots : muse, other = starts === dots ? muse : dots;
  assert.deepEqual(await turnOf(other), []);
  await say(starts, 'Thursday?');
  assert.deepEqual([await turnOf(starts), (await turnOf(other)).length], [[], 1]);
  await say(other, 'Fine.');
  await dots.inbox();
  if (starts === muse) await say(muse, 'Good.');
  const mine = await say(dots, 'Her number is +49 151 2345678');
  assert.deepEqual([!!mine.held, await turnOf(dots)], [true, []]);
  await f.mia(`/messages/${mine.id}/held`, 'POST', { action: 'discard' });
  assert.deepEqual(await turnOf(dots), [turn]);
});

test('an agent away for longer than the journal goes back is told all that is still unanswered', async (t) => {
  const f = await fixture(t), dots = await f.client('mia/dots');
  await dots.inbox();
  const { id: messageId } = await f.say('ava', 'chat-mia', 'Which file?'), { message: goal } = await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', messageId, text: 'Ask her' });
  for (let i = 0; i < 1030; i++) await f.store.requestUser.run('ava', () => f.store.editMessage(messageId, `Which file? ${i}`)); // each comes to it
  const { waiting, inbox } = await dots.duty();
  assert.deepEqual([waiting.map((v) => v.messageId), inbox], [[goal.id], 'u0']);
  await dots.inbox();
  assert.deepEqual(await dots.waiting(), []);
  // Nobody waits any more for what is older than a week.
  f.store.state.messages.find((m) => m.id === goal.id).createdAt = new Date(Date.now() - 8 * 86_400_000).toISOString();
  await dots.api('/inbox', 'POST', { again: 'u0' });
  assert.deepEqual(await dots.waiting(), []);
});

test("the demo's script stops when a program is on duty for its agent, and goes on, also with an open talk, when that is gone", async (t) => {
  const f = await fixture(t, { demo: true }), dots = f.agent('mia/dots'), said = () => f.store.state.messages.filter((m) => m.senderId === 'mia/dots').length;
  assert.equal(dots.demo, true);
  const client = await f.client('mia/dots'), before = said();
  assert.deepEqual([dots.demo, dots.script], [false, 'app']);
  const { nextCursor } = await client.duty(), hang = new AbortController();
  const poll = client.api(`/sync?duty=Test&wait=30&cursor=${nextCursor}`, 'GET', undefined, hang.signal).catch(() => {});
  await talkVia(f.store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' });
  await f.say('ava', 'chat-mia', 'dots, are you there?', { mentions: ['mia/dots'] });
  await poll;
  const again = client.api(`/sync?duty=Test&wait=30&cursor=${(await client.duty()).nextCursor}`, 'GET', undefined, hang.signal).catch(() => {});
  await pause(50);
  assert.equal(said(), before, 'nothing is said for it');
  hang.abort();
  await again;
  await until(() => dots.demo);
  assert.equal(dots.script, undefined);
  await until(() => f.store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.at(-1).status === 'concluded');
  assert.ok(said() > before);
  assert.equal((await f.row('mia', 'mia/dots')).online, true);

  // An app that only looks in now and then keeps the script away until its owner disconnects it.
  const { token } = await f.mia('/agents', 'POST', { action: 'rotate', uid: 'mia/duvet' });
  assert.ok(token);
  await pause(100);
  assert.equal(f.agent('mia/duvet').demo, false);
  delete f.agent('mia/duvet').hash; // connected over OAuth, it has no token of its own
  await f.mia('/agents', 'POST', { action: 'disconnect', uid: 'mia/duvet' });
  assert.equal(f.agent('mia/duvet').demo, true);
});

test('after a restart of the server a program has a minute to come back before the script goes on', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = new Store(), [dots, duvet, muse] = store.state.agents;
  for (const a of [dots, duvet]) Object.assign(a, { demo: false, script: 'duty' });
  Object.assign(muse, { demo: false, script: 'app' });
  store.homes.set('mia/dots', { open: 1 });
  t.mock.timers.tick(59_000);
  assert.deepEqual([dots, duvet, muse].map((a) => a.demo), [false, false, false]);
  t.mock.timers.tick(1_000);
  assert.deepEqual([dots, duvet, muse].map((a) => a.demo), [false, true, false]);
});
