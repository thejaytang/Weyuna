import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// What a person can do about someone else's agent, and what they are shown when it goes. Each test fails without its rule.
// Seeded: Mia's dots and duvet read her chat with Ava (chat-mia) and Product Studio (chat-studio: Ava, Mia, Noah, Nina, Leo);
// Leo's muse reads Alpine Weekend (chat-trip: Ava, Leo, Sora, Mia).
const keys = Object.fromEntries(['ava', 'mia', 'leo', 'sora', 'noah', 'nina'].map((uid) => [uid, uid.padEnd(43, '-')]));

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const f = { store, base, send };
  f.login = async (key) => {
    const cookie = (await send('/api/login', 'POST', { key })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => send(`/api${path}`, method, body, { cookie });
  };
  for (const uid of Object.keys(keys)) f[uid] = await f.login(keys[uid]);
  f.agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` });
  let id = 0;
  f.mcp = async (secret, name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result;
  f.create = async (owner, name) => (await (await f[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  f.token = async (owner, uid, tier) => {
    if (tier) await f[owner]('/agents', 'POST', { action: 'tier', uid, tier });
    return (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  };
  f.view = async (who) => (await f[who]('/bootstrap')).json();
  f.chat = (cid) => store.state.conversations.find((c) => c.id === cid);
  f.say = async (who, chat, text, extra = {}) => (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, ...extra })).json()).message;
  f.lines = (view, cid) => view.messages.filter((m) => m.conversationId === cid && m.system?.kind === 'left');
  f.unread = (uid, cid) => store.chatPrefs(f.chat(cid), uid).unread;
  return f;
}

const text = async (response, status) => { assert.equal(response.status, status); return (await response.json()).error; };

test('an owner who takes their agent out of a chat leaves one line there, for that chat alone, and nothing where it only asked to join', async (t) => {
  const f = await fixture(t);
  const unread = f.unread('ava', 'chat-studio');
  assert.equal((await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] })).status, 200);
  for (const who of ['ava', 'leo', 'mia']) {
    const [line, ...more] = f.lines(await f.view(who), 'chat-studio');
    assert.deepEqual([line?.senderId, line?.system.uid, line?.text, more.length], ['mia', 'mia/dots', "Mia Laurent's dots no longer reads this chat.", 0], `${who} sees one line`);
  }
  // Nothing about why, nothing unread, and no line in the chat it still reads, nor for whoever is not in that chat.
  assert.equal(f.unread('ava', 'chat-studio'), unread);
  assert.deepEqual([f.lines(await f.view('ava'), 'chat-mia'), (await f.view('sora')).messages.filter((m) => m.system?.kind === 'left')], [[], []]);
  // Saving the same list again says nothing more.
  await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] });
  assert.equal(f.lines(await f.view('ava'), 'chat-studio').length, 1);

  // An agent that only asked to join was never open there: withdrawing the request leaves no line.
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal(f.chat('chat-trip').agentRequests.find((r) => r.uid === 'mia/dots').status, 'pending');
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: [] });
  assert.deepEqual(f.lines(await f.view('ava'), 'chat-trip'), []);

  // The agent still in the chat reads the line as the chat's own, not as something to answer.
  const duvet = f.agent(await f.token('mia', 'mia/duvet'));
  const seen = (await (await duvet('/conversations/chat-studio/messages')).json()).messages.at(-1);
  assert.deepEqual([seen.system, seen.sender.uid], [{ kind: 'left', uid: 'mia/dots' }, 'mia']);
  // It is the chat's line, not a request from dots: nobody can hand it to an agent.
  const line = f.lines(await f.view('leo'), 'chat-studio')[0];
  assert.equal((await f.leo('/conversations/chat-studio/negotiations', 'POST', { messageId: line.id, agentUid: 'leo/muse' })).status, 400);
});

test('revoking an agent leaves the line in each chat it could read, and the revoked agent is told nothing', async (t) => {
  const f = await fixture(t);
  const journal = f.store.state.agentJournal.length;
  assert.equal((await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/dots' })).status, 200);
  const ava = await f.view('ava');
  assert.deepEqual(['chat-mia', 'chat-studio', 'chat-trip'].map((cid) => f.lines(ava, cid).length), [1, 1, 0]);
  // Leo is in Product Studio only; Sora in neither chat.
  assert.deepEqual([f.lines(await f.view('leo'), 'chat-studio').length, f.lines(await f.view('leo'), 'chat-mia').length], [1, 0]);
  assert.deepEqual((await f.view('sora')).messages.filter((m) => m.system), []);
  // Each line is journaled for the agents still in that chat, never for the one that left.
  const lines = f.store.state.agentJournal.slice(journal).filter((e) => e.message?.system);
  assert.deepEqual(lines.map((e) => e.audience), [['mia/duvet'], ['mia/duvet']]);
});

test("a line the chat keeps is a record: nobody edits or deletes it, not the newcomer it names nor the owner of the agent that left", async (t) => {
  const f = await fixture(t);
  const { token } = await (await f.ava('/invites', 'POST', { conversationId: 'chat-trip' })).json();
  const joined = await (await f.send(`/api/invites/${token}/accept`, 'POST', { name: 'Casey Lin' })).json();
  const casey = await f.login(joined.key);
  const line = (await f.view('ava')).messages.find((m) => m.system?.kind === 'joined');
  assert.equal(line.senderId, 'caseylin');
  assert.match(await text(await casey(`/messages/${line.id}`, 'PATCH', { text: 'Casey was here all along.' }), 400), /chat's own record/);
  assert.match(await text(await casey(`/messages/${line.id}`, 'DELETE'), 400), /cannot be edited or deleted/);

  await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: [] });
  const left = f.lines(await f.view('mia'), 'chat-studio');
  assert.deepEqual(left.map((m) => m.system.uid).sort(), ['mia/dots', 'mia/duvet']);
  // An owner may delete what they wrote and retract what their agent said; this is neither.
  assert.match(await text(await f.mia(`/messages/${left[0].id}`, 'DELETE'), 400), /chat's own record/);
  assert.equal((await f.mia(`/messages/${left[0].id}`, 'PATCH', { text: 'x' })).status, 400);
  const now = await f.view('ava');
  assert.deepEqual([now.messages.find((m) => m.id === line.id).text, f.lines(now, 'chat-studio').every((m) => !m.deleted && !m.editedAt)],
    ["Casey Lin joined with Ava Chen's invite link.", true]);
});
