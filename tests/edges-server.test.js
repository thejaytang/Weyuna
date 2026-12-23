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
