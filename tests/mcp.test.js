import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { Store } from '../src/store.js';
import { digest } from '../src/agents.js';
import { connectionsOf, consentInfo, decide, register, token } from '../src/mcp.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

async function fixture(t) {
  const server = await createApp({ store: new Store({ demoReplies: false }), loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const http = (path, init = {}) => fetch(base + path, init);
  async function human(uid) {
    const login = await http('/api/login', { method: 'POST', body: JSON.stringify({ key: keys[uid] }), headers: { 'content-type': 'application/json' } });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    return (path, method = 'GET', body) => http(path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  }
  const form = (path, fields, headers = {}) => http(path, { method: 'POST', body: new URLSearchParams(fields), headers });
  let id = 0;
  const rpc = async (token, method, params, headers = {}) => {
    const response = await http('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
    return response.status === 200 ? response.json() : response;
  };
  const call = async (token, name, args = {}) => (await rpc(token, 'tools/call', { name, arguments: args })).result;
  return { base, http, human, form, rpc, call, ava: await human('ava'), mia: await human('mia') };
}

const pkce = () => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};

// Register a client, have Mia approve it as `agent`, and exchange the code; returns the token response.
async function connect({ base, http, form, mia }, agent = { agentUid: 'mia/dots' }) {
  const client = await (await http('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Test Assistant', redirect_uris: ['http://127.0.0.1:9/cb'] }) })).json();
  const { verifier, challenge } = pkce();
  const query = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: 'http://127.0.0.1:9/cb',
    code_challenge: challenge, code_challenge_method: 'S256', state: 's1', resource: `${base}/mcp` }).toString();
  const { redirect } = await (await mia('/api/oauth/decision', 'POST', { query, approve: true, ...agent })).json();
  const back = new URL(redirect);
  assert.deepEqual([back.origin, back.searchParams.get('state'), back.searchParams.get('iss')], ['http://127.0.0.1:9', 's1', base]);
  const tokens = await (await form('/oauth/token', { grant_type: 'authorization_code', code: back.searchParams.get('code'), code_verifier: verifier,
    client_id: client.client_id, redirect_uri: 'http://127.0.0.1:9/cb', resource: `${base}/mcp` })).json();
  return { client, query, tokens };
}

test('an assistant finds the authorization server from the MCP endpoint and registers itself', async (t) => {
  const { base, http } = await fixture(t);
  const denied = await http('/mcp', { method: 'POST', body: '{}' });
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get('www-authenticate'), `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="agent"`);
  const resource = await (await http('/.well-known/oauth-protected-resource/mcp')).json();
  assert.deepEqual([resource.resource, resource.authorization_servers], [`${base}/mcp`, [base]]);
  const as = await (await http('/.well-known/oauth-authorization-server')).json();
  assert.deepEqual([as.issuer, as.code_challenge_methods_supported, as.registration_endpoint], [base, ['S256'], `${base}/oauth/register`]);
  const register = (body) => http('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  for (const uris of [undefined, [], ['http://evil.example/cb'], ['https://a.example/cb#x'], ['javascript:alert(1)']]) {
    const response = await register({ redirect_uris: uris });
    assert.equal(response.status, 400, JSON.stringify(uris));
    assert.equal((await response.json()).error, 'invalid_redirect_uri');
  }
  const client = await (await register({ client_name: 'ChatGPT', redirect_uris: ['https://chatgpt.com/connector/oauth/cb'] })).json();
  assert.deepEqual([client.token_endpoint_auth_method, client.client_secret], ['none', undefined]);
  const confidential = await (await register({ redirect_uris: ['https://claude.ai/cb'], token_endpoint_auth_method: 'client_secret_basic' })).json();
  assert.equal(confidential.client_secret.length, 43);
});

test('the owner chooses the agent; codes are single-use and need the PKCE verifier; tokens act only as that agent', async (t) => {
  const f = await fixture(t);
  const { base, http, form, mia, ava, rpc, call } = f;
  const { client, query, tokens } = await connect(f);
  assert.equal(tokens.token_type, 'Bearer');

  // The consent page learns the client and Mia's agents; a wrong redirect URI is shown, not followed.
  const info = await (await mia(`/api/oauth/request?${query}`)).json();
  assert.deepEqual([info.client.name, info.client.redirectHost, info.agents.map((a) => a.uid)], ['Test Assistant', '127.0.0.1:9', ['mia/dots', 'mia/duvet']]);
  const swapped = query.replace(encodeURIComponent('http://127.0.0.1:9/cb'), encodeURIComponent('http://127.0.0.1:9/other'));
  assert.equal((await mia(`/api/oauth/request?${swapped}`)).status, 400);
  const noPkce = new URLSearchParams(query);
  noPkce.delete('code_challenge');
  assert.match((await (await mia(`/api/oauth/request?${noPkce}`)).json()).redirect, /error=invalid_request/);
  assert.match((await (await mia('/api/oauth/decision', 'POST', { query, approve: false })).json()).redirect, /error=access_denied&state=s1/);
  assert.equal((await ava('/api/oauth/decision', 'POST', { query, approve: true, agentUid: 'mia/dots' })).status, 400);
  assert.equal((await http(`/api/oauth/request?${query}`)).status, 401);

  // A code needs its verifier and works once.
  const code = async () => new URL((await (await mia('/api/oauth/decision', 'POST', { query, approve: true, agentUid: 'mia/dots' })).json()).redirect).searchParams.get('code');
  const exchange = (c, verifier) => form('/oauth/token', { grant_type: 'authorization_code', code: c, code_verifier: verifier, client_id: client.client_id });
  const wrong = await exchange(await code(), 'x'.repeat(43));
  assert.deepEqual([wrong.status, (await wrong.json()).error], [400, 'invalid_grant']);
  assert.equal((await form('/oauth/token', { grant_type: 'password', client_id: client.client_id })).status, 400);
  assert.equal((await form('/oauth/token', { grant_type: 'authorization_code', client_id: 'nobody' })).status, 401);

  // Stateless MCP: initialize is optional; the tools are those of an L1 agent.
  const token = tokens.access_token;
  const init = await rpc(token, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.deepEqual([init.result.protocolVersion, init.result.serverInfo.name], ['2025-11-25', 'weyuna']);
  assert.equal((await rpc(token, 'initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
  const names = (await rpc(token, 'tools/list')).result.tools.map((v) => v.name);
  assert.ok(names.includes('check_inbox') && !names.includes('propose_outcome') && !names.includes('request_direct_chat'));
  assert.equal((await rpc(token, 'tools/call', { name: 'propose_outcome', arguments: {} })).error.code, -32602);
  assert.equal((await call(token, 'list_chats')).structuredContent.self.uid, 'mia/dots');

  // Ava mentions the agent; the inbox shows it once; the agent replies and cannot speak unprompted.
  const asked = (await (await ava('/api/conversations/chat-mia/messages', 'POST', { text: '@mia/dots when is the review?', mentions: ['mia/dots'] })).json()).message;
  const inbox = (await call(token, 'check_inbox')).structuredContent;
  assert.deepEqual(inbox.waiting.map((e) => [e.delivery, e.message.id]), [['mentioned', asked.id]]);
  assert.equal((await call(token, 'check_inbox')).structuredContent.waiting.length, 0);
  const sent = await call(token, 'send_message', { chatId: 'chat-mia', text: 'Thursday at 10.', replyToId: asked.id });
  assert.equal(sent.structuredContent.message.sender.uid, 'mia/dots');
  const unprompted = await call(token, 'send_message', { chatId: 'chat-mia', text: 'Hello all' });
  assert.equal(unprompted.isError, true);
  assert.match(unprompted.content[0].text, /current mention/);
  assert.equal((await call(token, 'read_messages', { chatId: 'channel-design' })).isError, true);

  // One permission model: the same token works on Agent API v1, and a higher tier adds tools.
  assert.equal((await http('/api/agent/v1/sync', { headers: { authorization: `Bearer ${token}` } })).status, 200);
  await mia('/api/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  assert.ok((await rpc(token, 'tools/list')).result.tools.some((v) => v.name === 'propose_outcome'));

  // Refresh rotates; the owner sees the connection and can end it.
  const refreshed = await (await form('/oauth/token', { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id })).json();
  assert.ok(refreshed.access_token && refreshed.access_token !== token);
  const mine = (await (await mia('/api/bootstrap')).json()).agents.find((a) => a.uid === 'mia/dots');
  assert.deepEqual([mine.connections.map((c) => c.name), mine.demo], [['Test Assistant'], false]);
  const avaView = await (await ava('/api/bootstrap')).json();
  assert.ok(!avaView.agents.some((a) => a.connections) && !JSON.stringify(avaView).includes('oauth'));
  await mia('/api/agents', 'POST', { action: 'disconnect', uid: 'mia/dots' });
  assert.equal((await rpc(refreshed.access_token, 'tools/list')).status, 401);
  assert.equal((await (await mia('/api/bootstrap')).json()).agents.find((a) => a.uid === 'mia/dots').connections.length, 0);
  assert.equal(base.startsWith('http://127.0.0.1:'), true);
});

test('a refresh token that comes back after it was replaced ends its connection, and no other', async (t) => {
  const f = await fixture(t), { form, mia, rpc } = f;
  const { client, tokens } = await connect(f), other = await connect(f, { agentUid: 'mia/duvet' });
  const renew = (refresh_token, id = client.client_id) => form('/oauth/token', { grant_type: 'refresh_token', refresh_token, client_id: id });
  const connections = async (uid) => (await (await mia('/api/bootstrap')).json()).agents.find((a) => a.uid === uid).connections.length;
  const second = await (await renew(tokens.refresh_token)).json(), third = await (await renew(second.refresh_token)).json();
  // A guess, a token of another app's grant under this app's name, and a used token under another app's name end nothing.
  for (const [token, id] of [['x'.repeat(43)], [`${'x'.repeat(22)}.${'y'.repeat(43)}`], [other.tokens.refresh_token], [tokens.refresh_token, other.client.client_id]]) {
    assert.deepEqual([(await renew(token, id)).status, (await rpc(third.access_token, 'tools/list')).result.tools.length > 0], [400, true]);
  }
  assert.deepEqual([await connections('mia/dots'), await connections('mia/duvet')], [1, 1]);

  // The first token, two renewals old, comes back: whoever holds the newest ones is cut off, the app and a thief alike.
  const replay = await renew(tokens.refresh_token), { error, error_description: why } = await replay.json();
  assert.deepEqual([replay.status, error], [400, 'invalid_grant']);
  assert.match(why, /already used.*connect again/);
  for (const dead of [tokens, second, third]) assert.equal((await rpc(dead.access_token, 'tools/list')).status, 401);
  assert.equal((await renew(third.refresh_token)).status, 400);
  // The owner's list loses that app and keeps the other, which still renews.
  assert.deepEqual([await connections('mia/dots'), await connections('mia/duvet')], [0, 1]);
  assert.equal((await renew(other.tokens.refresh_token, other.client.client_id)).status, 200);
});

test('a refresh token stored before grants were told apart still renews once, and is covered from then on', async () => {
  const store = new Store({ demoReplies: false }), origin = 'http://127.0.0.1', old = 'o'.repeat(43);
  const { client_id: clientId } = await register(store, { redirect_uris: ['http://127.0.0.1/cb'] });
  const stored = { agentUid: 'mia/dots', clientId, grantedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
  store.state.oauth.tokens.push({ ...stored, kind: 'refresh', hash: digest(old) });
  const renew = (refresh_token) => token(store, new URLSearchParams({ grant_type: 'refresh_token', refresh_token, client_id: clientId }).toString(), undefined, origin);
  const first = await renew(old), second = await renew(first.refresh_token);
  assert.equal(connectionsOf(store.state, 'mia/dots').length, 1);
  await assert.rejects(renew(first.refresh_token), /already used/);
  await assert.rejects(renew(second.refresh_token), /invalid or expired/);
  assert.equal(connectionsOf(store.state, 'mia/dots').length, 0);
});

test('resource may be written with its scheme and host in upper case; nothing else about it may differ', async () => {
  const store = new Store({ demoReplies: false }), origin = 'https://chat.example.org', upper = 'HTTPS://Chat.Example.ORG/mcp', { verifier, challenge } = pkce();
  const { client_id: id } = await register(store, { redirect_uris: ['http://127.0.0.1:9/cb'] });
  const ask = (resource) => new URLSearchParams({ response_type: 'code', client_id: id, code_challenge: challenge, code_challenge_method: 'S256', resource }).toString();
  for (const same of [`${origin}/mcp`, upper]) assert.equal(consentInfo(store, 'mia', ask(same), origin).client.redirectHost, '127.0.0.1:9', same);
  // The server's own name may reach it in upper case too, when it comes from the request's Host.
  assert.ok(consentInfo(store, 'mia', ask('http://localhost:8787/mcp'), 'http://LOCALHOST:8787').client);
  for (const other of [origin, `${origin}/`, `${origin}/mcp/`, `${origin}/MCP`, `${origin}/mcp?x=1`, 'http://chat.example.org/mcp', 'https://chat.example.org:8443/mcp',
    'https://evil.example/mcp', 'chat.example.org/mcp']) {
    assert.match(consentInfo(store, 'mia', ask(other), origin).redirect, /error=invalid_target/, other);
  }
  const code = async () => new URL((await decide(store, 'mia', { query: ask(upper), approve: true, agentUid: 'mia/dots' }, origin)).redirect).searchParams.get('code');
  const exchange = async (resource) => token(store, new URLSearchParams({ grant_type: 'authorization_code', code: await code(), code_verifier: verifier, client_id: id, resource }).toString(), undefined, origin);
  assert.ok((await exchange(upper)).access_token);
  await assert.rejects(exchange(`${origin}/MCP`), (error) => error.body.error === 'invalid_target');
});

test('the consent can create a new agent for the assistant; it starts at L1 with access to no chat', async (t) => {
  const f = await fixture(t);
  const { tokens } = await connect(f, { name: 'claude' });
  const self = (await f.call(tokens.access_token, 'list_chats')).structuredContent;
  assert.deepEqual([self.self.uid, self.self.tier, self.chats.length], ['mia/claude', 'reply', 0]);
});

test('MCP transport: notifications, methods, versions, Host and Origin checks', async (t) => {
  const f = await fixture(t);
  const { tokens } = await connect(f);
  const token = tokens.access_token, auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const post = (body, headers = {}) => f.http('/mcp', { method: 'POST', headers: { ...auth, ...headers }, body: JSON.stringify(body) });
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.equal((await f.http('/mcp', { headers: auth })).status, 405);
  // fetch drops a custom Host header, so a DNS-rebound request is sent with node:http.
  const rebound = await new Promise((resolve, reject) => request(`${f.base}/mcp`, { method: 'POST', headers: { ...auth, host: 'evil.example.com' } },
    (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject).end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })));
  assert.equal(rebound, 403);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example.com' })).status, 403);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'http://localhost:6274' })).status, 200);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'mcp-protocol-version': '1999-01-01' })).status, 400);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'mcp-method': 'tools/list' })).status, 400);
  assert.equal((await f.http('/mcp', { method: 'POST', headers: auth, body: '{' })).status, 400);
  assert.equal((await f.rpc(token, 'resources/list')).error.code, -32601);
  // 2026-07-28 clients skip initialize, discover the server, and name their version on each request.
  const discover = await f.rpc(token, 'server/discover');
  assert.ok(discover.result.supportedVersions.includes('2026-07-28') && discover.result.capabilities.tools);
  assert.equal(discover.result._meta['io.modelcontextprotocol/serverInfo'].name, 'weyuna');
  const meta = (v) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': v } });
  assert.ok((await f.rpc(token, 'tools/list', meta('2026-07-28'))).result.tools.length > 0);
  assert.equal((await f.rpc(token, 'tools/list', meta('1999-01-01'))).error.code, -32602);
  const preflight = await f.http('/mcp', { method: 'OPTIONS' });
  assert.deepEqual([preflight.status, preflight.headers.get('access-control-allow-origin')], [204, '*']);
});

test('a refusal for lack of tier names the tier needed and where the owner sets it', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), token = tokens.access_token;
  const above = await f.rpc(token, 'tools/call', { name: 'create_request_link', arguments: { text: 'Hi' } });
  assert.match(above.error.message, /^Unknown tool at tier reply: create_request_link needs tier contact, .*Settings > My agents/);
  assert.equal((await f.rpc(token, 'tools/call', { name: 'no_such_tool', arguments: {} })).error.message, 'Unknown tool: no_such_tool');
  const unprompted = await f.call(token, 'send_message', { chatId: 'chat-mia', text: 'Hello' });
  assert.equal(unprompted.isError, true);
  assert.match(unprompted.content[0].text, /replyToId must name a message that mentions you.*needs tier speak.*Settings > My agents/);
});

test('every tool input is described, so a model can fill it without the docs', async (t) => {
  const f = await fixture(t);
  await f.mia('/api/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'contact' });
  const { tokens } = await connect(f), { tools } = (await f.rpc(tokens.access_token, 'tools/list', {})).result;
  assert.equal(tools.length, 12);
  const bare = tools.flatMap((tool) => Object.entries(tool.inputSchema.properties).filter(([, p]) => !p.description).map(([name]) => `${tool.name}.${name}`));
  assert.deepEqual(bare, []);
});
