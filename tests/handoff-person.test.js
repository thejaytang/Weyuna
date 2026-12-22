import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';
import { manageAgent } from '../src/agents.js';

// A person's own request can be handed to an agent by whoever it mentions; the asker's agent then speaks for them.
test("a person's request is handed off by someone it mentions, to talk with the asker's agent", async () => {
  const store = new Store({ demoReplies: false }), as = (uid, fn) => store.requestUser.run(uid, fn);
  const say = (uid, text, mentions = [], replyToId) => as(uid, () => store.sendMessage('chat-trip', { text, mentions, replyToId }));
  const handOff = (uid, messageId, agentUid) => as(uid, () => store.startNegotiation('chat-trip', { messageId, agentUid }))
    .then((n) => n, (error) => error.status);
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');

  // Leo asks Mia and Sora himself. Mia hands it to dots: Leo's muse speaks for him, and Sora's kit is asked to join.
  const ask = await say('leo', 'What time is dinner on Saturday? Can you two decide?', ['mia', 'sora']);
  assert.notEqual(typeof await handOff('mia', ask.id, 'mia/dots'), 'number');
  const n = c.negotiations.at(-1);
  assert.deepEqual([n.topicId, n.parties, n.startedBy, n.approvedBy], [ask.id, ['leo/muse', 'mia/dots', 'sora/kit'], 'mia', ['mia']]);

  // Not a request to me: it mentions nobody, or only someone else.
  assert.equal(await handOff('mia', (await say('leo', 'Dinner was great.')).id, 'mia/dots'), 400);
  assert.equal(await handOff('mia', (await say('leo', 'Sora, your call.', ['sora'])).id, 'mia/dots'), 403);
  // Nobody to talk with: Ava has no agent, and dots is not in this chat to ask her itself (tests/solo.test.js has it where it is).
  assert.equal(await handOff('mia', (await say('ava', 'Mia, which train?', ['mia'])).id, 'mia/dots'), 400);
  // My own message is not a request to me, and a reply answers someone.
  assert.equal(await handOff('leo', (await say('leo', 'Mia?', ['mia'])).id, 'leo/muse'), 400);
  assert.equal(await handOff('mia', (await say('leo', 'Mia, and the place?', ['mia'], ask.id)).id, 'mia/dots'), 400);
});
