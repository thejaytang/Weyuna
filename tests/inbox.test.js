import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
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
  return { human, inbox };
}

// check_inbox writes the state file only when it returned something. Moving past events that were none of the agent's stays in
// memory until the next change is saved; after a restart the agent skips them again and never gets twice what it already had.
test('check_inbox saves the state only when it returned events; after a restart nothing comes back twice', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-inbox-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = join(dir, 'state.json');
  const store = new Store({ demoReplies: false, dataFile });
  const { human, inbox } = await serve(t, store);
  const ava = await human('ava'), mia = await human('mia');
  const { token } = await (await mia('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  await inbox(token); // a token's first use of the day is saved, so that it does not end while it is in use
  let writes = 0;
  const persist = store.persist.bind(store);
  store.persist = () => { writes++; return persist(); };

  await ava('/conversations/chat-mia/messages', 'POST', { text: 'Dots, when is Mia free?', mentions: ['mia/dots'] });
  writes = 0;
  assert.equal((await inbox(token)).waiting.length, 1);
  assert.equal(writes, 1);
  assert.equal((await inbox(token)).waiting.length, 0);
  // Ava writes to Noah, a chat dots is not in: the event is not for dots, so the cursor moves without a write.
  await ava('/conversations/chat-noah/messages', 'POST', { text: 'See you at noon' });
  writes = 0;
  const quiet = await inbox(token);
  assert.deepEqual([quiet.waiting.length, quiet.otherUpdates, writes], [0, 0, 0]);
  const dots = () => store.state.agents.find((a) => a.uid === 'mia/dots');
  assert.equal(dots().inboxCursor, store.state.agentCursor);

  // A restart from the file: the saved cursor is the one after the mention, so dots does not get the mention again.
  await store.writeQueue;
  const again = new Store({ demoReplies: false, dataFile });
  const restarted = await serve(t, again);
  const after = await restarted.inbox(token);
  assert.deepEqual([after.waiting.length, after.otherUpdates], [0, 0]);
  await again.writeQueue; // the token's first use after the restart is being saved; the folder must not go meanwhile
});

test('what waits behind a busy group comes with the first check', async (t) => {
  const store = new Store({ demoReplies: false }), { human, inbox } = await serve(t, store), say = (uid, text, mentions) => store.requestUser.run(uid, () => store.sendMessage('chat-studio', { text, mentions }));
  const { token } = await (await (await human('mia'))('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  await inbox(token);
  for (let i = 0; i < 130; i++) await say('ava', `Chatter ${i}`);
  await say('ava', 'Dots, when is Mia free?', ['mia/dots']);
  const news = await inbox(token);
  assert.deepEqual([news.waiting.map((e) => e.message.content.text), news.otherUpdates, news.hasMore], [['Dots, when is Mia free?'], 130, false]);
});

test('an agent that was away for longer than the news is kept is told that it missed some', async (t) => {
  const store = new Store({ demoReplies: false }), { human, inbox } = await serve(t, store);
  const { token } = await (await (await human('mia'))('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  assert.equal((await inbox(token)).missed, undefined);
  await store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'Are you in?', mentions: ['mia/dots'] }));
  store.state.agentJournal = [{ ...store.state.agentJournal.at(-1), n: store.state.agentCursor + 5 }]; // what lies between is no longer kept
  store.state.agentCursor += 5;
  assert.match((await inbox(token)).missed, /read_messages/);
  assert.equal((await inbox(token)).missed, undefined);
});
