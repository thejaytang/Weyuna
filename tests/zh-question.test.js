import test from 'node:test';
import assert from 'node:assert/strict';
import { demoNote } from '../src/demo.js';
import { Store } from './world.js';

// The scripted notes read a full-width ？ as a question, as the delegate reply does: Chinese chats ask with it.
test('demo notes treat a Chinese ？ as a question', () => {
  const store = new Store({ demoReplies: false }), s = store.state, c = s.conversations.find((v) => v.id === 'chat-studio');
  const last = s.messages.findLast((m) => m.conversationId === c.id);
  const say = (id, text) => { s.messages.push({ ...last, id, senderId: 'leo', text, replyToId: null, mentions: [], seq: ++c.lastSeq }); (s.given['mia/dots'] ??= {})[id] = 'hand'; };
  say('zh-q', '周五可以吗？');
  const note = (text, assist) => demoNote(s, c, { privateTo: 'mia', text, assist: { kind: 'goal', ...assist } }).text;
  store.preferences('mia').language = 'zh-CN';
  assert.equal(note('帮我想想怎么回', { targetId: 'zh-q' }), '我看一下 晚点回你');
  assert.equal(note('这是什么意思？', { targetId: 'zh-q' }), 'Leo在问一件事，等人回。');
  assert.equal(note('跟上新消息', { since: c.lastSeq - 1 }), 'Leo发了 1 条。\nLeo在等你回。');
  say('zh-after', '我先订了车票。');
  assert.equal(note('这是什么意思？', { targetId: 'zh-after' }), 'Leo随口一说，不用回。');
  assert.match(note('我错过了什么', { since: 0 }), /在等你回/);
});
