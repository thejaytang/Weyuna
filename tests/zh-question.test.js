import test from 'node:test';
import assert from 'node:assert/strict';
import { demoNote } from '../src/agents.js';
import { Store } from '../src/store.js';

// The scripted notes read a full-width ？ as a question, as the delegate reply does: Chinese chats ask with it.
test('demo notes treat a Chinese ？ as a question', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio');
  const last = s.messages.findLast((m) => m.conversationId === c.id);
  const say = (id, text) => { s.messages.push({ ...last, id, senderId: 'leo', text, replyToId: null, mentions: [], seq: ++c.lastSeq }); };
  say('zh-q', '周五可以吗？');
  const note = (assist, text) => demoNote(s, c, { privateTo: 'mia', text, assist }).text;
  store.preferences('mia').language = 'zh-CN';
  assert.match(note({ kind: 'draft', targetId: 'zh-q' }), /^可以的/);
  assert.match(note({ kind: 'explain', targetId: 'zh-q' }), /提了一个问题/);
  assert.match(note({ kind: 'catchup', since: c.lastSeq - 1 }), /需要你回应：Leo Martin/);
  say('zh-after', '我先订了车票。');
  assert.match(note({ kind: 'ask' }, '我错过了什么？'), /周五可以吗/);
});
