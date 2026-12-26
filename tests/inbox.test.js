import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentsWhoRead } from '../public/chat-view.js';
import { Store, hand } from './world.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

async function serve(t, store) {
  await store.init();
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const human = async (uid) => {
    const cookie = (await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: keys[uid] }) })).headers.get('set-cookie').split(';')[0];
    return (path, method = 'GET', body) => fetch(`${base}/api${path}`, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  };
  let id = 0;
  const inbox = async (token) => (await (await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json',
    accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'check_inbox', arguments: {} } }) })).json()).result.structuredContent;
  return { base, human, inbox };
}

// check_inbox writes the state file only when it returned something. Moving past events that were none of the agent's stays in
// memory until the next change is saved; after a restart the agent skips them again and never gets twice what it already had.
test('check_inbox saves the state only when it returned events; after a restart nothing comes back twice', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-inbox-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json');
  const store = new Store({ demoReplies: false, dataFile });
  const { human, inbox } = await serve(t, store);
  const ava = await human('ava'), mia = await human('mia');
  const { token } = await (await mia('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  await inbox(token); // a token's first use of the day is saved, so that it does not end while it is in use
  let writes = 0;
  const persist = store.persist.bind(store);
  store.persist = () => { writes++; return persist(); };

  await ava('/conversations/chat-mia/messages', 'POST', { text: 'When are you free?' });
  writes = 0;
  assert.equal((await inbox(token)).waiting.length, 1);
  assert.equal(writes, 2); // where it has got to, and that it has read this
  assert.equal((await inbox(token)).waiting.length, 0);
  // Ava writes to Noah, a chat dots is not in: the event is not for dots, so the cursor moves without a write.
  await ava('/conversations/chat-noah/messages', 'POST', { text: 'See you at noon' });
  writes = 0;
  const quiet = await inbox(token);
  assert.deepEqual([quiet.waiting.length, writes], [0, 0]);
  const dots = () => store.state.agents.find((a) => a.uid === 'mia/dots');
  assert.equal(dots().inboxCursor, store.state.agentCursor);

  // A restart from the file: the saved cursor is the one after the question, so dots does not get it again.
  await store.writeQueue;
  const again = new Store({ demoReplies: false, dataFile });
  const restarted = await serve(t, again);
  const after = await restarted.inbox(token);
  assert.equal(after.waiting.length, 0);
  await again.writeQueue; // the token's first use after the restart is being saved; the folder must not go meanwhile
});

test('what waits behind much that asks nothing comes with the first check', async (t) => {
  const store = new Store({ demoReplies: false }), { human, inbox } = await serve(t, store), as = (uid, work) => store.requestUser.run(uid, work);
  const { token } = await (await (await human('mia'))('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  const { id } = await as('ava', () => store.sendMessage('chat-studio', { text: 'Who books the room?' })), give = (more) => as('mia', () => store.giveGoal('chat-studio', { agentUid: 'mia/dots', ...more }));
  await give({ messageId: id, text: 'Ask them' });
  await inbox(token);
  for (let i = 0; i < 130; i++) await as('ava', () => store.editMessage(id, `Who books the room? ${i}`)); // each comes to it, as long as its goal on that is open
  await give({ text: 'What is open here?' });
  const news = await inbox(token);
  assert.deepEqual([news.waiting.map((e) => e.message.content.text), news.hasMore], [['What is open here?'], false]);
});

test('an agent that was away for longer than the news is kept is told that it missed some', async (t) => {
  const store = new Store({ demoReplies: false }), { human, inbox } = await serve(t, store);
  const { token } = await (await (await human('mia'))('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  assert.equal((await inbox(token)).missed, undefined);
  // Only news of its own counts: whatever happens elsewhere it hears nothing of, not even that much did.
  const { id } = await store.requestUser.run('ava', () => store.sendMessage('chat-studio', { text: 'Who books the room?' })), changes = async () => { for (let i = 0; i < 1100; i += 1) await store.requestUser.run('ava', () => store.editMessage(id, `Who books the room? ${i}`)); };
  await changes();
  assert.equal((await inbox(token)).missed, undefined);
  await store.requestUser.run('mia', () => store.giveGoal('chat-studio', { agentUid: 'mia/dots', messageId: id, text: 'Ask them' }));
  await changes();
  assert.match((await inbox(token)).missed, /read_messages/);
  assert.equal((await inbox(token)).missed, undefined);
  // Also where it has never looked before.
  const { token: other } = await (await (await human('mia'))('/agents', 'POST', { action: 'rotate', uid: 'mia/duvet' })).json();
  await store.requestUser.run('mia', () => store.giveGoal('chat-studio', { agentUid: 'mia/duvet', messageId: id, text: 'And you?' }));
  await changes();
  assert.match((await inbox(other)).missed, /read_messages/);
});

// "Read" is said of an agent only for what reached it: not for all that lies there for it, and a page of that leaves out what came before.
test('an agent has read what it was given, and nothing else', async (t) => {
  const store = new Store({ demoReplies: false });
  const { base, human, inbox } = await serve(t, store);
  const ava = await human('ava'), mia = await human('mia');
  const { token } = await (await mia('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  const dots = async (path) => (await fetch(`${base}/api/agent/v1${path}`, { headers: { authorization: `Bearer ${token}` } })).json();
  await mia('/agents', 'POST', { action: 'undelegate', uid: 'mia/dots' }); // or what Ava asks here is for dots while Mia is away
  const write = async (text, more) => (await (await ava('/conversations/chat-mia/messages', 'POST', { text, ...more })).json()).message;
  // Which of these messages dots has read, as this person's app is told.
  const read = async (who, ...messages) => {
    const c = (await (await who('/bootstrap')).json()).conversations.find((v) => v.id === 'chat-mia');
    return messages.filter((m) => agentsWhoRead(c, m).includes('mia/dots')).map((m) => m.text);
  };
  const { nextCursor } = await dots('/sync');
  const one = await write('one'), two = await write('two'), three = await write('three');
  hand(store, 'mia/dots', one.id, two.id);
  await mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', messageId: three.id, text: 'And?' });
  assert.deepEqual(await read(ava, one, two, three), [], 'given, but it never came for them');
  await dots('/sync?duty=claude');
  await dots(`/sync?duty=claude&cursor=${nextCursor}`);
  assert.deepEqual(await read(ava, one, two, three), [], 'a program that watches for it is not the agent');

  assert.deepEqual((await inbox(token)).waiting.map((e) => e.request.content.text), ['three']);
  assert.deepEqual(await read(ava, one, two, three), ['three'], 'the inbox gives what is meant for it');
  await dots('/conversations/chat-mia/messages?limit=3');
  const four = await write('four');
  assert.deepEqual(await read(ava, one, two, three, four), ['two', 'three'], 'a page of what it has, and nothing newer');
  await mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', text: 'What is open here?' });
  assert.deepEqual((await inbox(token)).waiting.map((e) => e.message.content.text), ['What is open here?']);
  assert.deepEqual(await read(ava, four), [], 'nor by a note that shares its number');
  hand(store, 'mia/dots', four.id);
  await dots('/conversations/chat-mia/messages');
  assert.deepEqual(await read(ava, one, two, three, four), ['one', 'two', 'three', 'four']);
  const kept = store.state.conversations.find((c) => c.id === 'chat-mia').agentReads['mia/dots'];
  assert.deepEqual(kept, [[one.seq, four.seq]], 'runs that touch are one');

  // Its owner's choice about read receipts is its own, and whoever shows none sees none.
  await mia('/settings', 'PATCH', { readReceipts: false });
  assert.deepEqual([await read(ava, four), await read(mia, four)], [[], ['four']]);
  await mia('/settings', 'PATCH', { readReceipts: true });
  await ava('/settings', 'PATCH', { readReceipts: false });
  assert.deepEqual([await read(ava, four), await read(mia, four)], [[], ['four']]);
  await ava('/settings', 'PATCH', { readReceipts: true });
  assert.deepEqual(await read(ava, four), ['four']);
  // Out of the chat, it is no longer among those who read here.
  await mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: [] });
  assert.deepEqual([await read(ava, four), await read(mia, four)], [[], []]);
});
