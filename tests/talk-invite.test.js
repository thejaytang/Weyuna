import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };

test('a talk invitation turns the chat unread only for owners who answer by hand', async (t) => {
  const store = new Store({ demoReplies: false });
  store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const human = async (uid) => {
    const cookie = (await call('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => call(`/api${path}`, method, body, { cookie });
  };
  const mia = await human('mia'), leo = await human('leo'), sora = await human('sora');
  // Sora gets an agent and answers each request by hand; Leo keeps the default, 10 minutes.
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await sora('/settings', 'PATCH', { agentTalks: 'ask' });
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const { token } = await (await leo('/agents', 'POST', { action: 'rotate', uid: 'leo/muse' })).json();
  const { message } = await (await call('/api/agent/v1/conversations/chat-trip/messages', 'POST',
    { text: 'Who brings what to the cabin?', mentions: ['mia', 'sora'], clientMessageId: 'cabin' }, { authorization: `Bearer ${token}` })).json();
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  const unread = () => ['mia', 'leo', 'sora', 'ava'].map((uid) => store.chatPrefs(c, uid).unread);
  const before = unread();
  const r = await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: message.id, agentUid: 'mia/dots' });
  assert.equal(r.status, 201);
  const n = c.negotiations.at(-1);
  assert.deepEqual([n.parties, n.approvedBy, Object.keys(n.approveAt)], [['leo/muse', 'mia/dots', 'sora/kit'], ['mia'], ['leo']]);
  // Only Sora has a decision waiting; Mia handed it off, Leo's side starts by itself, Ava takes no part.
  assert.deepEqual(unread(), [before[0], before[1], before[2] + 1, before[3]]);
});
