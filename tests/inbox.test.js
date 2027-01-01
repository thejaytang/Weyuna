import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, hand } from './world.js';
import { createApp } from '../server.js';
import { agentSend, manageAgent } from '../src/agents.js';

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

  await ava('/conversations/chat-mia/messages', 'POST', { text: 'When are you free?', also: 'mia' });
  writes = 0;
  assert.equal((await inbox(token)).waiting.length, 1);
  assert.equal(writes, 1); // where it has got to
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

// Who has a line is told of an agent only where those there can know it anyway: never what a friend showed theirs for themselves.
test('behind the tick: my own agent, one that I answered, one that wrote about my line or has it in a row everybody sees, and of the others only that there is one', async (t) => {
  const store = new Store({ demoReplies: false }), { human } = await serve(t, store), ava = await human('ava'), mia = await human('mia'), json = async (r) => (await r).json();
  await mia('/agents', 'POST', { action: 'undelegate', uid: 'mia/dots' }); // or what Ava asks here is for dots while Mia is away
  await ava('/agents', 'POST', { action: 'create', name: 'pip' });
  const chat = 'chat-mia', dots = store.state.agents.find((a) => a.uid === 'mia/dots'), c = store.state.conversations.find((v) => v.id === chat);
  const write = async (text, more) => (await json(ava(`/conversations/${chat}/messages`, 'POST', { text, ...more }))).message, give = (who, agentUid, messageId) => who(`/conversations/${chat}/goals`, 'POST', { agentUid, messageId, text: 'And?' });
  const had = async (who, id) => (await json(who('/bootstrap'))).messages.find((m) => m.id === id).had, page = async (who) => { const { sync: _sync, ...v } = await json(who('/bootstrap')); return JSON.stringify(v); };
  const one = await write('Shall we meet at six?'), two = await write('Two'), before = await page(ava);
  const { message: goal } = await json(give(mia, 'mia/dots', one.id));
  await agentSend(store, dots, c, { text: 'You could say yes', private: true, replyToId: goal.id, clientMessageId: 'd1' });
  assert.equal(await page(ava), before, 'that Mia showed it to hers is hers');
  await give(ava, 'ava/pip', two.id);
  assert.deepEqual([await had(ava, two.id), await had(mia, two.id)], [{ 'ava/pip': 'given' }, undefined], 'mine shows to me alone');
  // dots asks about the first in the chat, so everybody knows; and what Ava answers it she knows herself.
  const { message: again } = await json(give(mia, 'mia/dots', one.id)), { message: { id } } = await agentSend(store, dots, c, { text: 'Asking for Mia: six in the morning?', replyToId: one.id, goalId: again.id, clientMessageId: 'd2' });
  const three = await write('In the evening', { replyToId: id });
  assert.deepEqual([await had(ava, one.id), await had(ava, three.id), await had(mia, one.id)], [{ 'mia/dots': 'given' }, { 'mia/dots': 'answer' }, undefined]);
  // Read receipts are a choice of each, and whoever shows none sees none; of my own agent I am told all the same.
  for (const who of [mia, ava]) {
    await who('/settings', 'PATCH', { readReceipts: false });
    assert.deepEqual([await had(ava, three.id), await had(ava, two.id)], [undefined, { 'ava/pip': 'given' }]);
    await who('/settings', 'PATCH', { readReceipts: true });
  }
  // A row of a list that all have.
  const four = await write('I bring the lamp'), list = { id: 'o-list', text: 'Party\n- Ava: the lamp', proposedBy: 'mia/dots', status: 'proposed', required: ['ava', 'mia'], confirmedBy: [], at: new Date().toISOString(), seq: c.lastSeq, sourceId: goal.id, lines: { ava: [four.id] } };
  hand(store, 'mia/dots', four.id);
  assert.equal(await had(ava, four.id), undefined);
  c.outcomes = [{ ...list, heldFor: 'mia' }];
  assert.equal(await had(ava, four.id), undefined, 'nor by a list that only Mia has');
  c.outcomes = [list];
  assert.deepEqual(await had(ava, four.id), { 'mia/dots': 'given' });
  // What Ava writes at its card, wanting it otherwise, it is told as well, and she knows.
  assert.equal((await ava(`/conversations/${chat}/outcomes/o-list`, 'PATCH', { action: 'decline', text: 'Only the small lamp' })).status, 200);
  const five = store.state.messages.findLast((m) => m.declines === 'o-list');
  assert.deepEqual([await had(ava, five.id), await had(mia, five.id)], [{ 'mia/dots': 'answer' }, undefined]);
  // That somebody in a chat of mine has one that is connected, used here or not, is all that is said of the rest.
  await manageAgent(store, 'mia', { action: 'create', name: 'spare' }, { token: false });
  const agents = async () => Object.fromEntries((await json(ava('/bootstrap'))).agents.map((a) => [a.uid, a.comes ?? false]));
  assert.deepEqual(await agents(), { 'mia/dots': true, 'mia/duvet': true, 'leo/muse': true, 'ava/pip': false });
  // Once they share no chat any more an old line of its keeps its name, and nothing tells her whether Mia still has one connected.
  for (const v of store.state.conversations) if (v.memberIds.includes('ava')) v.memberIds = v.memberIds.filter((uid) => uid !== 'mia');
  assert.deepEqual(await agents(), { 'mia/dots': false, 'leo/muse': true, 'ava/pip': false });
});

test('a question of my own is news for my agent at once where everybody had answered before I handed it over, and else once the last of them has', async (t) => {
  const store = new Store({ demoReplies: false }), { inbox } = await serve(t, store), c = store.state.conversations.find((v) => v.id === 'chat-studio'), as = (uid, work) => store.requestUser.run(uid, work);
  const { token } = await manageAgent(store, 'mia', { action: 'rotate', uid: 'mia/dots' }), friends = c.memberIds.filter((uid) => uid !== 'mia'), news = async () => (await inbox(token)).waiting.map((e) => [e.delivery, e.message.missing]);
  await news();
  for (const late of [[], friends.slice(-1)]) {
    const q = await as('mia', () => store.sendMessage(c.id, { text: 'Who brings what on Saturday?' })), says = (uid) => as(uid, () => store.sendMessage(c.id, { text: "I'll bring a lamp" }));
    for (const uid of friends) if (!late.includes(uid)) await says(uid);
    const goal = await as('mia', () => store.giveGoal(c.id, { agentUid: 'mia/dots', messageId: q.id, text: '', along: store.goesAlong(c.id, 'mia/dots', q.id).question.along }));
    assert.deepEqual(await news(), late.length ? [] : [['assist', []]]);
    for (const uid of late) { const line = await says(uid); await as('mia', () => store.show(goal.id, [line.id])); }
    if (late.length) assert.equal((await news()).length, 1);
  }
});
