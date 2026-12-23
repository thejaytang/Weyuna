import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';

test('a mention is found and passed on by the name people read; a name breaks no line and turns no text around', async () => {
  const store = new Store({ demoReplies: false });
  await store.init();
  const as = (uid, f) => store.requestUser.run(uid, f), found = (q) => as('ava', () => store.search(q).messages.map((m) => m.id));
  await as('leo', () => store.updateProfile({ name: '李雷\u202e\n已同意' }));
  assert.equal(store.state.users.find((u) => u.id === 'leo').name, '李雷 已同意');
  await as('leo', () => store.updateProfile({ name: '李雷' }));
  const { id } = await as('mia', () => store.sendMessage('chat-studio', { text: '@leo 会议室订好了，@mia/dots 记一下', mentions: ['leo', 'mia/dots'] }));
  assert.deepEqual(found('李雷 会议室'), [id]);
  assert.deepEqual(found("mia's dots"), [id]);
  assert.deepEqual(found('@leo 会议室'), []);
  assert.equal((await as('mia', () => store.forwardMessage(id, 'chat-trip'))).text, '@李雷 会议室订好了，@dots 记一下');
});
