import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { manageAgent } from '../src/agents.js';
import { createApp } from '../server.js';
import { Store } from '../src/store.js';

// As tests/edges.test.js, for server.js: each rule here could be taken out of the code and no other test noticed.
// `ask` sends the path as it is written: fetch would tidy it first.
async function world(t) {
  const store = new Store({ demoReplies: false }), server = await createApp({ store });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const open = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const sent = request({ host: '127.0.0.1', port: server.address().port, path, method, headers });
    sent.on('error', () => {});
    sent.end(body);
    return (await once(sent, 'response'))[0];
  };
  const ask = async (path, options) => {
    const response = await open(path, options), parts = [];
    for await (const part of response) parts.push(part);
    return { status: response.statusCode, headers: response.headers, text: Buffer.concat(parts).toString() };
  };
  const login = await ask('/api/login', { method: 'POST', body: JSON.stringify({ key: server.loginKeys.mia }) }), cookie = login.headers['set-cookie'][0].split(';')[0];
  return { store, server, open, ask, cookie, mia: (path, options = {}) => ask(path, { ...options, headers: { cookie, ...options.headers } }) };
}

test('no address reaches a file outside the folder of the app', async (t) => {
  const { ask } = await world(t);
  for (const path of ['/..%2fpackage.json', '/%2e%2e%2fserver.js', '/assets/..%2f..%2fREADME.md', '/..%2f..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc%2fpasswd', '/%2fetc%2fpasswd', '/..', '/%2e%2e', '/..%2f', '/../package.json', '/..%5cpackage.json', '/%00', '/assets']) {
    const { status, text } = await ask(path);
    assert.ok([400, 403, 404].includes(status) || text.includes('id="app-shell"'), `${path}: ${status}`);
    assert.doesNotMatch(text, /root:|"name": "weyuna"|createApp/, path);
  }
  assert.equal((await ask('/..%2fpackage.json')).status, 403);
});

test('a body that is no JSON object is refused, and none at all counts as an empty one', async (t) => {
  const { mia } = await world(t);
  for (const body of ['[]', 'null', '7', '"x"', '{', 'x']) assert.equal((await mia('/api/settings', { method: 'PATCH', body })).status, 400, body);
  assert.equal((await mia('/api/invites', { method: 'POST' })).status, 201);
});

test('the wrong method changes and tells nothing on the agent API, and too long a call to /mcp is told so', async (t) => {
  const { store, ask } = await world(t), { token } = await manageAgent(store, 'mia', { action: 'create', name: 'pip' }), authorization = `Bearer ${token}`;
  store.state.conversations.find((c) => c.id === 'chat-mia').openAgents.push('mia/pip');
  for (const [method, path] of [['PUT', '/conversations/chat-mia/messages'], ['POST', '/conversations/chat-mia/participants'], ['DELETE', '/conversations/chat-mia/messages'], ['POST', '/conversations/chat-trip/negotiations/n-trip'], ['GET', '/direct'], ['PATCH', '/conversations/chat-mia/outcomes'], ['POST', '/sync']]) {
    const { status } = await ask(`/api/agent/v1${path}`, { method, headers: { authorization }, body: ['GET', 'DELETE'].includes(method) ? undefined : '{"text":"Hi"}' });
    assert.ok([404, 405].includes(status), `${method} ${path}: ${status}`);
  }
  assert.equal((await ask('/mcp', { method: 'POST', headers: { authorization }, body: JSON.stringify({ x: 'y'.repeat(70_000) }) })).status, 413);
  const broken = await ask('/mcp', { method: 'POST', headers: { authorization }, body: '{' });
  assert.deepEqual([broken.status, JSON.parse(broken.text).error.code], [400, -32700]);
});

test('a page that stops reading is cut off before it fills the memory; the 21st page of one person gets its stream plain', async (t) => {
  const { store, open, cookie } = await world(t), page = (encoding) => open('/api/events', { headers: { cookie, 'accept-encoding': encoding } });
  const stuck = await page('identity');
  const gone = once(stuck, 'close').catch(() => {});
  stuck.on('error', () => {});
  for (let i = 0; i < 60; i++) store.emit('test', { to: ['mia'], text: 'x'.repeat(1_000_000) });
  stuck.resume(); // what had been sent still arrives, then the end
  await gone;
  assert.equal(stuck.complete, false);
  const all = [];
  for (let i = 0; i < 21; i++) all.push(await page('br'));
  assert.deepEqual([all[19].headers['content-encoding'], all[20].headers['content-encoding']], ['br', undefined]);
});

test('an address answers only to its own methods, so no link that is opened changes anything', async (t) => {
  const { store, mia } = await world(t), c = '/api/conversations/chat-mia', id = store.state.messages.find((m) => m.conversationId === 'chat-mia' && m.senderId === 'mia').id, m = `/api/messages/${id}`;
  const { token } = await store.requestUser.run('mia', () => store.createInvite('chat-studio'));
  const { id: call } = await store.requestUser.run('mia', () => store.startCall('chat-mia', 'voice', 'p1'));
  const routes = { '/api/agents': 'GET POST', '/api/oauth/decision': 'POST', [`${c}/negotiations`]: 'POST', [`${c}/negotiations/x`]: 'PATCH', [`${c}/outcomes`]: 'POST', [`${c}/outcomes/x`]: 'PATCH', [`${c}/assist`]: 'POST',
    [`${c}/typing`]: 'POST', '/api/blocks/ava%2Fpip': 'DELETE', [`${c}/ask`]: 'POST', [`${c}/request`]: 'PATCH', [`${c}/agents`]: 'PATCH', '/api/bootstrap': 'GET', '/api/session': 'GET', '/api/events': 'GET', '/api/search?q=a': 'GET',
    [`${c}/files`]: 'POST', [`${c}/files/x`]: 'DELETE', [`${c}/messages`]: 'POST', [c]: 'PATCH', '/api/conversations': 'POST', [m]: 'PATCH DELETE', [`${m}/files/x`]: 'GET', [`${m}/forward`]: 'POST', [`${m}/reactions`]: 'POST',
    [`/api/invites/${store.state.invites.at(-1).hash}`]: 'DELETE', '/api/invites': 'POST', [`${m}/handoff`]: 'DELETE', [`${m}/held`]: 'POST', [`${m}/save`]: 'POST', '/api/profile': 'PATCH', '/api/settings': 'PATCH', '/api/calls': 'POST',
    [`/api/calls/${call}/end`]: 'POST', [`/api/calls/${call}/join`]: 'POST', '/api/logout': 'POST', [`/api/invites/${token}/accept`]: 'POST' };
  const before = JSON.stringify(store.state);
  for (const [path, methods] of Object.entries(routes)) {
    for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].filter((v) => !methods.split(' ').includes(v))) {
      const body = ['GET', 'DELETE'].includes(method) ? undefined : JSON.stringify({ text: 'Hi', emoji: '👍', title: 'New', memberIds: ['ava'], type: 'group', conversationId: 'chat-mia', action: 'send' });
      const { status } = await mia(path, { method, body });
      assert.equal(status, 404, `${method} ${path}`);
    }
  }
  assert.equal(JSON.stringify(store.state), before);
});

test('a fault of the server says nothing of itself to whoever asked', async (t) => {
  const { store, mia } = await world(t), said = t.mock.method(console, 'error', () => {});
  store.search = () => { throw new Error('ENOENT /home/someone/data'); };
  const { status, text } = await mia('/api/search?q=a');
  assert.deepEqual([status, JSON.parse(text), said.mock.callCount()], [500, { error: 'Internal server error' }, 1]);
});

test('a message the app sends again after a lost answer is there once, and a page of someone else sends nothing', async (t) => {
  const { store, open, mia, cookie } = await world(t), path = '/api/conversations/chat-mia/messages', count = () => store.state.messages.length, before = count();
  const say = async (body, headers) => { const r = await mia(path, { method: 'POST', body: JSON.stringify(body), headers }); return [r.status, JSON.parse(r.text)]; };
  const live = await open('/api/events?after=0', { headers: { cookie } });
  let heard = '';
  live.on('data', (part) => { heard += part; });
  const [, { message }] = await say({ text: 'Hi', clientMessageId: 'a1' });
  assert.deepEqual((await say({ text: 'Hi', clientMessageId: 'a1' }))[1].message.id, message.id);
  assert.equal(count(), before + 1);
  assert.equal(message.clientMessageId, 'a1');
  await say({ text: 'Hi', clientMessageId: 'a2' });
  await say({ text: 'Hi' });
  await say({ text: 'Hi' });
  assert.equal(count(), before + 4);
  // The same name from someone else, or in another chat, is another message.
  await store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'Hello', clientMessageId: 'a1' }));
  await store.requestUser.run('mia', () => store.sendMessage('chat-studio', { text: 'Hello', clientMessageId: 'a1' }));
  assert.equal(count(), before + 6);
  for (const clientMessageId of [7, '', null, 'x'.repeat(129)]) assert.equal((await say({ text: 'Hi', clientMessageId }))[0], 400, String(clientMessageId));
  // Only its sender reads the name back, so their app knows that what it waits to send has arrived.
  await new Promise((r) => setTimeout(r, 50));
  const { messages } = heard.split('\n').filter((l) => l.startsWith('data: {"type":"message.created"')).map((l) => JSON.parse(l.slice(6)).state).at(-1);
  assert.deepEqual(messages.filter((m) => m.clientMessageId).map((m) => [m.senderId, m.clientMessageId]), [['mia', 'a1'], ['mia', 'a2'], ['mia', 'a1']]);
  assert.ok(messages.some((m) => m.senderId === 'ava' && m.text === 'Hello'));
  live.destroy();
  assert.deepEqual([(await say({ text: 'Hi' }, { 'x-weyuna-person': 'ava' }))[0], (await say({ text: 'Hi' }, { 'x-weyuna-person': 'mia' }))[0], count()], [409, 201, before + 7]);
  // Nor does whoever is signed in join a group from a page that was loaded for someone else.
  const { id, memberIds } = await store.requestUser.run('ava', () => store.createConversation({ type: 'group', title: 'Mine', memberIds: ['noah'] }));
  const { token } = await store.requestUser.run('ava', () => store.createInvite(id));
  const join = await mia(`/api/invites/${token}/accept`, { method: 'POST', body: '{}', headers: { 'x-weyuna-person': 'ava' } });
  assert.deepEqual([join.status, store.state.conversations.find((c) => c.id === id).memberIds], [409, memberIds]);
});
