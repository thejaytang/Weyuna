import assert from 'node:assert/strict';
import test from 'node:test';
import { Store } from './world.js';

test('people see whom they share a chat with; anyone else is found by their whole username only', async () => {
  const store = new Store({ demoReplies: false });
  await store.init();
  const as = (uid, f) => store.requestUser.run(uid, f), { token } = await as('ava', () => store.createInvite(null));
  const { uid } = await store.acceptInvite(token, null, 'Wen Li'), seen = (who) => store.snapshot(who).users.map((u) => u.id).sort();
  assert.deepEqual(seen(uid), ['ava', uid].sort());
  assert.equal(seen('mia').includes(uid), false);
  assert.deepEqual([store.holds(uid, 'ava'), store.holds(uid, 'mia')], [true, false]);
  const find = (q) => as(uid, () => store.search(q)).users.map((u) => u.id);
  assert.deepEqual([find('mi'), find('Laurent'), find('@MiaLaurent'), find('ava')], [[], [], ['mia'], ['ava']]);
  assert.deepEqual(find('useful things'), []); // what Ava says about herself: her row would not say why it is there
  assert.equal('keyHash' in as('mia', () => store.search(uid)).users[0], false);
  // A forwarded message names its writer, so the reader gets the name; it does not make them hear of each other's chats.
  const direct = store.state.conversations.find((c) => c.type === 'direct' && c.memberIds.includes(uid)), { id } = await as('mia', () => store.sendMessage('chat-mia', { text: 'The late train is fine' }));
  await as('ava', () => store.forwardMessage(id, direct.id));
  assert.deepEqual([seen(uid), seen('mia').includes(uid)], [['ava', 'mia', uid].sort(), false]);
  // A chat with them makes them known to each other.
  await as(uid, () => store.createConversation({ type: 'direct', title: 'Mia', memberIds: ['mia'] }));
  assert.ok(seen(uid).includes('mia') && seen('mia').includes(uid));
});
