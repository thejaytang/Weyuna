import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { Store } from './world.js';
import { authenticate, digest } from '../src/agents.js';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connectionsOf, consentInfo, decide, register, token } from '../src/mcp.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

async function fixture(t, options = {}) {
  const server = await createApp({ store: new Store({ demoReplies: false }), loginKeys: keys, ...options });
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
  assert.ok(names.includes('check_inbox') && !names.includes('request_talk') && !names.includes('request_direct_chat'));
  assert.equal((await rpc(token, 'tools/call', { name: 'request_talk', arguments: {} })).error.code, -32602);
  // Proposing is listed at every tier, for a request the owner hands to the agent; anything else is refused.
  const proposed = await call(token, 'propose_outcome', { chatId: 'chat-mia', kind: 'plan', text: 'x', sourceId: 'm-mia-1' });
  assert.ok(names.includes('propose_outcome') && proposed.isError);
  assert.match(proposed.content[0].text, /only the result of a request your owner handed to you.*a note \(private: true\)/);
  const { self: me, now } = (await call(token, 'list_chats')).structuredContent;
  assert.equal(me.uid, 'mia/dots');
  assert.match(now, /^\w{3}, \d\d \w{3} \d{4} .* GMT$/); // the weekday and the year, from which an agent works out "Friday"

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
  assert.equal((await call(token, 'read_messages', { chatId: 'chat-design' })).isError, true);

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

test('a renewal whose answer was lost gets the same answer again, a week and a restart later too, until the app has used it', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-renew-')), dataFile = join(dir, 'state.json'), origin = 'http://127.0.0.1';
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const start = async () => { const store = new Store({ demoReplies: false, dataFile }); await store.init(); return store; };
  let store = await start();
  const { client_id: clientId } = await register(store, { redirect_uris: ['http://127.0.0.1/cb'] }), { verifier, challenge } = pkce();
  const query = new URLSearchParams({ response_type: 'code', client_id: clientId, code_challenge: challenge, code_challenge_method: 'S256' }).toString();
  const code = new URL((await decide(store, 'mia', { query, approve: true, agentUid: 'mia/dots' }, origin)).redirect).searchParams.get('code');
  const ask = (fields) => token(store, new URLSearchParams({ client_id: clientId, ...fields }).toString(), undefined, origin);
  const renew = (refresh_token) => ask({ grant_type: 'refresh_token', refresh_token });
  const later = (ms) => { for (const v of store.state.oauth.tokens) if (v.replacedAt) v.replacedAt = new Date(Date.parse(v.replacedAt) - ms).toISOString(); };
  const first = await ask({ grant_type: 'authorization_code', code, code_verifier: verifier }), lost = await renew(first.refresh_token);
  later(7 * 86_400_000);
  await store.persist();
  store = await start();
  const second = await renew(first.refresh_token);
  assert.deepEqual(second, lost);
  assert.equal(connectionsOf(store.state, 'mia/dots').length, 1);
  assert.doesNotMatch(await readFile(dataFile, 'utf8'), new RegExp(`${second.access_token}|${second.refresh_token}`));

  // The app has it: for a minute two of its windows may still ask at once, and after that the old token is a copy.
  authenticate(store, `Bearer ${second.access_token}`);
  assert.deepEqual(await renew(first.refresh_token), second);
  authenticate(store, `Bearer ${second.access_token}`);
  later(61_000);
  await assert.rejects(renew(first.refresh_token), /already used/);
  await assert.rejects(renew(second.refresh_token), /invalid or expired/);
});

test('a refresh token stored before grants were told apart still renews once, and is covered from then on', async () => {
  const store = new Store({ demoReplies: false }), origin = 'http://127.0.0.1', old = 'o'.repeat(43);
  const { client_id: clientId } = await register(store, { redirect_uris: ['http://127.0.0.1/cb'] });
  const stored = { agentUid: 'mia/dots', clientId, grantedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
  store.state.oauth.tokens.push({ ...stored, kind: 'refresh', hash: digest(old) });
  const renew = (refresh_token) => token(store, new URLSearchParams({ grant_type: 'refresh_token', refresh_token, client_id: clientId }).toString(), undefined, origin);
  const first = await renew(old), second = await renew(first.refresh_token);
  assert.equal(connectionsOf(store.state, 'mia/dots').length, 1);
  authenticate(store, `Bearer ${second.access_token}`);
  for (const v of store.state.oauth.tokens) if (v.replacedAt) v.replacedAt = new Date(Date.now() - 61_000).toISOString();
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

test('the consent and the list of connected apps say where the access goes, whether that is this device, and the name only as the app gave it', async (t) => {
  const store = new Store({ demoReplies: false }), origin = 'https://chat.example.org', { verifier, challenge } = pkce();
  const ask = async (redirect_uris, uri, client_name) => {
    const { client_id: id } = await register(store, { redirect_uris, ...(client_name ? { client_name } : {}) });
    return { id, query: new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: uri, code_challenge: challenge, code_challenge_method: 'S256' }).toString() };
  };
  const told = async (uri, name) => consentInfo(store, 'mia', (await ask([uri], uri, name)).query, origin).client;
  assert.deepEqual(await told('https://chatgpt.com/cb', 'ChatGPT'), { name: 'ChatGPT', redirectHost: 'chatgpt.com', local: false });
  // Whatever it calls itself, an app that returns to this device is known only as something on this device.
  for (const [uri, host] of [['http://127.0.0.1:9/cb', '127.0.0.1:9'], ['http://localhost:7/cb', 'localhost:7'], ['http://[::1]:7/cb', '[::1]:7'], ['https://localhost/cb', 'localhost'],
    ['https://127.0.0.2/cb', '127.0.0.2'], ['https://0x7f.1/cb', '127.0.0.1'], ['https://app.localhost/cb', 'app.localhost'], ['https://localhost./cb', 'localhost.']]) {
    assert.deepEqual(await told(uri, 'ChatGPT'), { name: 'ChatGPT', redirectHost: host, local: true }, uri);
  }
  // A look-alike shows as the host it is; an app that gave no name is not said to call itself anything.
  for (const [uri, host] of [['https://localhost.evil.example/cb', 'localhost.evil.example'], ['https://127.0.0.1.evil.example/cb', '127.0.0.1.evil.example'],
    ['https://notlocalhost/cb', 'notlocalhost'], ['https://ch\u0430tgpt.com/cb', 'xn--chtgpt-4nf.com']]) {
    assert.deepEqual(await told(uri), { name: null, redirectHost: host, local: false }, uri);
  }

  // Signs that turn text around or hide in it are taken out of a name, so it cannot rewrite the address shown beside it.
  assert.equal((await told('https://evil.example/cb', 'ChatGPT\u202E\u200B')).name, 'ChatGPT');

  // The host is the one the owner approved, though this app registered two, and it stays through renewals.
  const { id, query } = await ask(['https://app.example/cb', 'http://localhost:7/cb'], 'http://localhost:7/cb', 'Kit');
  const code = new URL((await decide(store, 'mia', { query, approve: true, agentUid: 'mia/dots' }, origin)).redirect).searchParams.get('code');
  const exchange = (fields) => token(store, new URLSearchParams({ client_id: id, ...fields }).toString(), undefined, origin);
  const first = await exchange({ grant_type: 'authorization_code', code, code_verifier: verifier });
  await exchange({ grant_type: 'refresh_token', refresh_token: first.refresh_token });
  const listed = () => connectionsOf(store.state, 'mia/dots').map(({ name, host, local }) => [name, host, local]);
  assert.deepEqual(listed(), [['Kit', 'localhost:7', true]]);
  // A connection stored before the host was kept: told from an app with one host, left out where it could be either.
  for (const v of store.state.oauth.tokens) delete v.host;
  assert.deepEqual(listed(), [['Kit', undefined, undefined]]);
  store.state.oauth.clients.find((c) => c.client_id === id).redirect_uris.pop();
  assert.deepEqual(listed(), [['Kit', 'app.example', false]]);

  // The page runs no script but its own files and loads nothing from elsewhere.
  const f = await fixture(t), page = await f.http(`/oauth/authorize?${query}`), html = await page.text(), script = await readFile(new URL('../public/authorize.js', import.meta.url), 'utf8');
  assert.equal(page.headers.get('content-security-policy'), "default-src 'self'; frame-ancestors 'none'");
  assert.ok(!/<script(?![^>]* src="\/)|\son\w+=|\sstyle=|(src|href)="(?!\/)/.test(html + script));
  // Its yes says whom it was shown to, so it is not taken for that of somebody who came in on this browser meanwhile.
  assert.match(script, /fetch\('\/api\/oauth\/decision', .*'x-weyuna-person': owner.*\n.*headers\.has\('x-weyuna-person'\)/);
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
  const preflight = await f.http('/mcp', { method: 'OPTIONS' });
  assert.deepEqual([preflight.status, preflight.headers.get('access-control-allow-origin')], [204, '*']);
});

// A request as revision 2026-07-28 writes it: the version in a header and in _meta beside the client's capabilities, the
// method in a header and, for a tool call, the tool's name. `change` leaves a header out (undefined) or sets another value;
// `meta` does the same for _meta, and null sends no _meta at all.
const META = 'io.modelcontextprotocol/';
function speaker(f, token) {
  let id = 100;
  return async (method, params = {}, change = {}, meta = {}) => {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`,
      'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': params.name } : {}), ...change };
    for (const [name, value] of Object.entries(headers)) if (value === undefined) delete headers[name];
    const _meta = meta && { [`${META}protocolVersion`]: '2026-07-28', [`${META}clientInfo`]: { name: 'Modern', version: '2' }, [`${META}clientCapabilities`]: {}, ...meta };
    const response = await f.http('/mcp', { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params: { ...params, ...(_meta ? { _meta } : {}) } }) });
    const answer = await response.json();
    assert.deepEqual([answer.jsonrpc, answer.id], ['2.0', id], 'every answer is a JSON-RPC answer to this request');
    return { status: response.status, result: answer.result, code: answer.error?.code, message: answer.error?.message, data: answer.error?.data };
  };
}

test('a request that names 2026-07-28 is answered as that revision writes', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), say = speaker(f, tokens.access_token);
  const server = { name: 'weyuna', title: 'Weyuna', version: '0.6.0' };
  // Every result says it is complete and names the server; the two lists also say how long they may be kept, and for whom.
  const discover = await say('server/discover');
  assert.deepEqual([discover.status, discover.result.resultType, discover.result.ttlMs, discover.result.cacheScope, discover.result.supportedVersions[0], discover.result._meta[`${META}serverInfo`]],
    [200, 'complete', 3_600_000, 'public', '2026-07-28', server]);
  assert.ok(discover.result.capabilities.tools && discover.result.instructions.length > 100);
  const list = await say('tools/list');
  assert.deepEqual([list.status, list.result.resultType, list.result.ttlMs, list.result.cacheScope, list.result.tools[0].name, list.result._meta[`${META}serverInfo`]],
    [200, 'complete', 60_000, 'private', 'check_inbox', server]);
  const called = await say('tools/call', { name: 'list_chats', arguments: {} });
  assert.deepEqual([called.status, called.result.resultType, called.result.isError, called.result.structuredContent.self.uid, 'ttlMs' in called.result], [200, 'complete', false, 'mia/dots', false]);
  const refusedByTool = await say('tools/call', { name: 'read_messages', arguments: { chatId: 'chat-design' } });
  assert.deepEqual([refusedByTool.status, refusedByTool.result.resultType, refusedByTool.result.isError], [200, 'complete', true]);
  // A name that does not fit a header travels in base64 and is compared decoded.
  const encoded = `=?base64?${Buffer.from('list_chats').toString('base64')}?=`;
  assert.equal((await say('tools/call', { name: 'list_chats', arguments: {} }, { 'mcp-name': encoded })).result.resultType, 'complete');
  // A tool nobody has is an error of the call, not of the transport.
  assert.deepEqual(await say('tools/call', { name: 'no_such_tool', arguments: {} }).then((r) => [r.status, r.code]), [200, -32602]);
  // A method the revision or this server does not have is 404; that revision has no handshake and no ping.
  for (const method of ['resources/list', 'ping', 'initialize', 'subscriptions/listen']) {
    assert.deepEqual(await say(method).then((r) => [r.status, r.code, r.message]), [404, -32601, `Method not found: ${method}`], method);
  }
});

test('a 2026-07-28 request without what that revision requires is refused with 400, and nothing runs', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), say = speaker(f, tokens.access_token);
  const note = { name: 'send_message', arguments: { chatId: 'chat-mia', text: 'This must not arrive', private: true } };
  const other = `=?base64?${Buffer.from('list_chats').toString('base64')}?=`;
  const refusals = [
    // A required header is missing.
    ['tools/list', {}, { 'mcp-protocol-version': undefined }, {}, -32020, /the MCP-Protocol-Version header is missing/],
    ['tools/list', {}, { 'mcp-method': undefined }, {}, -32020, /the Mcp-Method header is missing/],
    ['tools/call', note, { 'mcp-name': undefined }, {}, -32020, /the Mcp-Name header is missing/],
    // A header says something else than the body.
    ['tools/call', note, { 'mcp-name': 'list_chats' }, {}, -32020, /Mcp-Name header value 'list_chats' does not match body value 'send_message'/],
    ['tools/call', note, { 'mcp-name': other }, {}, -32020, /Mcp-Name/],
    // Base64 with a stray sign in it, or without its padding, is no name, even where a lenient reader would find the right one.
    ['tools/call', note, { 'mcp-name': '=?base64?c2VuZF9t*ZXNzYWdl?=' }, {}, -32020, /Mcp-Name/],
    ['tools/call', { name: 'list_chats', arguments: {} }, { 'mcp-name': '=?base64?bGlzdF9jaGF0cw?=' }, {}, -32020, /Mcp-Name/],
    // A name that is no text is refused like any other mismatch.
    ['tools/call', { name: { toString: 1 }, arguments: {} }, { 'mcp-name': 'list_chats' }, {}, -32020, /does not match body value '\{"toString":1\}'/],
    ['tools/call', note, { 'mcp-method': 'tools/list' }, {}, -32020, /Mcp-Method header value 'tools\/list' does not match body value 'tools\/call'/],
    ['tools/list', {}, {}, { [`${META}protocolVersion`]: '2025-11-25' }, -32020, /MCP-Protocol-Version header value '2026-07-28' does not match body value '2025-11-25'/],
    ['tools/list', {}, { 'mcp-protocol-version': '2025-11-25' }, {}, -32020, /MCP-Protocol-Version/],
    // The body does not carry its version or the client's capabilities.
    ['tools/list', {}, {}, null, -32602, /_meta must carry/],
    ['tools/list', {}, {}, { [`${META}protocolVersion`]: undefined }, -32602, /_meta must carry/],
    ['tools/list', {}, {}, { [`${META}clientCapabilities`]: undefined }, -32602, /_meta must carry/],
    ['tools/list', {}, {}, { [`${META}clientCapabilities`]: [] }, -32602, /_meta must carry/],
    ['tools/call', note, {}, { [`${META}clientCapabilities`]: 'all' }, -32602, /_meta must carry/],
  ];
  for (const [method, params, headers, meta, code, why] of refusals) {
    const r = await say(method, params, headers, meta), label = JSON.stringify([method, headers, meta]);
    assert.deepEqual([r.status, r.code, r.result], [400, code, undefined], label);
    assert.match(r.message, why, label);
  }
  // The same call with everything in place runs, once: none of the refused ones left a note.
  assert.equal((await say('tools/call', note)).result.isError, false);
  const { messages } = (await say('tools/call', { name: 'read_messages', arguments: { chatId: 'chat-mia' } })).result.structuredContent;
  assert.equal(messages.filter((m) => m.content.text === 'This must not arrive').length, 1);
});

test('a version this server does not speak gets 400 and the list of those it does, wherever the request named it', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), say = speaker(f, tokens.access_token);
  const supported = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26'], asked = '2027-03-30';
  for (const [headers, meta] of [[{ 'mcp-protocol-version': asked }, { [`${META}protocolVersion`]: asked }], [{ 'mcp-protocol-version': asked }, null],
    [{ 'mcp-protocol-version': undefined }, { [`${META}protocolVersion`]: asked }]]) {
    const r = await say('tools/list', {}, headers, meta);
    assert.deepEqual([r.status, r.code, r.message, r.data], [400, -32022, 'Unsupported protocol version', { supported, requested: asked }], JSON.stringify([headers, meta]));
  }
});

test('an older client is answered as before: bare results, a handshake, ping, and 200 for a method the server lacks', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), token = tokens.access_token;
  for (const version of ['2025-11-25', '2025-06-18', '2025-03-26', undefined]) {
    const headers = version ? { 'mcp-protocol-version': version } : {};
    // The handshake agrees on the version asked for; 2026-07-28 has none, so asking for it there gets the newest that has.
    for (const [asks, gets] of [[version ?? '2025-03-26', version ?? '2025-03-26'], ['2026-07-28', '2025-11-25'], ['1999-01-01', '2025-11-25']]) {
      const init = (await f.rpc(token, 'initialize', { protocolVersion: asks, capabilities: {}, clientInfo: { name: 'Old', version: '1' } }, headers)).result;
      assert.deepEqual([init.protocolVersion, Object.keys(init)], [gets, ['protocolVersion', 'capabilities', 'serverInfo', 'instructions']], `${version} ${asks}`);
    }
    assert.deepEqual(Object.keys((await f.rpc(token, 'tools/list', {}, headers)).result), ['tools'], String(version));
    assert.deepEqual(Object.keys((await f.rpc(token, 'tools/call', { name: 'list_chats', arguments: {} }, headers)).result), ['content', 'structuredContent', 'isError']);
    assert.deepEqual((await f.rpc(token, 'ping', undefined, headers)).result, {});
    assert.deepEqual((await f.rpc(token, 'resources/list', undefined, headers)).error, { code: -32601, message: 'Method not found: resources/list' });
  }
});

test('the server writes one line for each new connection, with no token and nothing anyone wrote in it', async (t) => {
  const lines = [], f = await fixture(t, { log: (line) => lines.push(line) });
  const { tokens } = await connect(f), token = tokens.access_token, say = speaker(f, token);
  // An older client: its first request is the handshake.
  await f.rpc(token, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'Old "client"\n\u2028MCP connection: agent=ava', version: '1' } }, { 'mcp-protocol-version': '2025-11-25' });
  assert.deepEqual(lines, ['MCP connection: agent=mia/dots via=oauth app="Test Assistant" identified=registration returns=127.0.0.1:9 resource=exact/exact ' +
    'version="2025-11-25" meta="none" client="Old \\"client\\"  MCP connection: agent=ava 1" method="initialize" headers=none answer=ok']);
  await f.call(token, 'send_message', { chatId: 'chat-mia', text: 'A private matter', private: true });
  await f.rpc(token, 'tools/list');
  assert.equal(lines.length, 1, 'later requests of a connection that is known write nothing');
  // The first time it is refused for how it speaks the protocol is written too, once: a trial shows at once what an app leaves out.
  for (let i = 0; i < 2; i++) await say('tools/call', { name: 'list_chats', arguments: {} }, { 'mcp-name': undefined });
  assert.deepEqual(lines.slice(1), ['MCP connection: agent=mia/dots via=oauth app="Test Assistant" identified=registration returns=127.0.0.1:9 ' +
    'version="2026-07-28" meta="2026-07-28" client="Modern 2" method="tools/call" headers=mcp-method answer=400 -32020']);
  // Another refusal is another line, and what an app says of itself cannot break the line or the answer, whatever it sends.
  const odd = await say('tools/list', {}, {}, { [`${META}clientCapabilities`]: undefined, [`${META}clientInfo`]: { name: { toString: 1 } } });
  assert.deepEqual([odd.status, odd.code], [400, -32602]);
  assert.match(lines.at(-1), /client="\{\\"toString\\":1\} undefined" method="tools\/list" headers=mcp-method answer=400 -32602$/);
  // Another connection of the same agent, one that sent no resource, and an agent's own pasted token are each new.
  const { client_id: id } = await (await f.http('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'x'.repeat(200), redirect_uris: ['https://app.example/cb', 'http://localhost:7/cb'] }) })).json();
  const { verifier, challenge } = pkce(), query = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: 'https://app.example/cb', code_challenge: challenge, code_challenge_method: 'S256' }).toString();
  const { redirect } = await (await f.mia('/api/oauth/decision', 'POST', { query, approve: true, agentUid: 'mia/dots' })).json();
  const second = await (await f.form('/oauth/token', { grant_type: 'authorization_code', code: new URL(redirect).searchParams.get('code'), code_verifier: verifier, client_id: id,
    resource: `${f.base.replace('http', 'HTTP')}/mcp` })).json();
  await speaker(f, second.access_token)('tools/list');
  const pasted = (await (await f.mia('/api/agents', 'POST', { action: 'create', name: 'own' })).json()).token;
  await f.rpc(pasted, 'tools/list');
  assert.deepEqual(lines.slice(3), [`MCP connection: agent=mia/dots via=oauth app="${'x'.repeat(60)}" identified=registration returns=app.example,localhost:7 resource=none/upper-case ` +
    'version="2026-07-28" meta="2026-07-28" client="Modern 2" method="tools/list" headers=mcp-method answer=ok',
  'MCP connection: agent=mia/own via=pasted-token version="none" meta="none" client="none" method="tools/list" headers=none answer=ok']);
  // A request without a valid token is no connection.
  await f.rpc('z'.repeat(43), 'tools/list');
  assert.equal(lines.length, 5);
  const written = lines.join('\n');
  for (const secret of [token, tokens.refresh_token, second.access_token, second.refresh_token, pasted, 'A private matter']) assert.ok(!written.includes(secret));
  assert.ok(lines.every((line) => !/[\p{C}\u2028\u2029]/u.test(line)), 'one line each, whatever an app calls itself');
});

test('a refusal says what is left to the agent: to tell its owner', async (t) => {
  const f = await fixture(t), { tokens } = await connect(f), token = tokens.access_token;
  const above = await f.rpc(token, 'tools/call', { name: 'request_direct_chat', arguments: { peerUid: 'ava' } });
  assert.match(above.error.message, /^request_direct_chat is not open to you\. Tell your owner/);
  assert.equal((await f.rpc(token, 'tools/call', { name: 'no_such_tool', arguments: {} })).error.message, 'Unknown tool: no_such_tool');
  const unprompted = await f.call(token, 'send_message', { chatId: 'chat-mia', text: 'Hello' });
  assert.equal(unprompted.isError, true);
  assert.match(unprompted.content[0].text, /replyToId must name a message that mentions you.*a note \(private: true\)/);
});

test('every tool input is described, so a model can fill it without the docs', async (t) => {
  const f = await fixture(t);
  await f.mia('/api/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'contact' });
  const { tokens } = await connect(f), { tools } = (await f.rpc(tokens.access_token, 'tools/list', {})).result;
  assert.equal(tools.length, 11);
  const bare = tools.flatMap((tool) => Object.entries(tool.inputSchema.properties).filter(([, p]) => !p.description).map(([name]) => `${tool.name}.${name}`));
  assert.deepEqual(bare, []);
});
