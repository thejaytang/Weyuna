import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';

// A recap draft counts in whole minutes, so only a call connected for a minute or more leaves one; the call line stays either way.
test('a call shorter than a minute leaves its line but no recap draft', async () => {
  const store = new Store({ demoReplies: false }), as = (uid, fn) => store.requestUser.run(uid, fn);
  const talk = async (seconds) => {
    const call = await as('ava', () => store.startCall('chat-mia', 'voice'));
    await as('mia', () => store.joinCall(call.id));
    store.state.calls.find((v) => v.id === call.id).connectedAt = new Date(Date.now() - seconds * 1000).toISOString();
    await as('ava', () => store.endCall(call.id));
    const line = store.state.messages.find((m) => m.call?.id === call.id);
    return [line.call.seconds, store.state.messages.some((m) => m.assist?.kind === 'recap' && m.assist.callId === call.id)];
  };
  assert.deepEqual(await talk(4), [4, false]);
  assert.deepEqual(await talk(59), [59, false]);
  assert.deepEqual(await talk(60), [60, true]);
});
