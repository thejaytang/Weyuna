import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { connect } from 'node:net';
import { Store } from './world.js';
import { createApp } from '../server.js';

// One tap in Weyuna connects Dots, Duet or Muse: an address made for that person and that agent, which lets one app in without
// the page that asks. These tests walk the way as each company's app does, with a stand-in for it, and then every way that must
// not lead in.
const ORIGIN = 'https://weyuna.example', LATE = 'This way in has expired. Go back to Weyuna and tap again.', LATE_DUET = LATE.replace('tap', 'tap Duet');
const PEOPLE = ['ava', 'mia', 'leo'];
// Where each returns to after the sign-in, and one of the three ways an app may prove who it is.
const COMPANIES = {
  dots: { name: 'ChatGPT', back: 'https://chatgpt.com/connector_platform_oauth_redirect', auth: 'client_secret_basic' },
  duet: { name: 'Claude', back: 'https://claude.ai/api/mcp/auth_callback', auth: 'none' },
  muse: { name: 'Muse', back: 'https://agent.meta.ai/api/hatch/oauth/callback', auth: 'client_secret_post' },
};
const plain = (html) => html.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

async function fixture(t, options = {}) {
  const store = new Store({ demoReplies: false }), loginKeys = Object.fromEntries(PEOPLE.map((uid) => [uid, uid.padEnd(43, '-')]));
  const server = await createApp({ store, loginKeys, publicUrl: ORIGIN, ...options }), ports = {}, json = { 'content-type': 'application/json' };
  for (const [who, v] of [['people', server], ['agents', server.agents]]) if (v) {
    v.listen(0, '127.0.0.1');
    await once(v, 'listening');
    ports[who] = v.address().port;
  }
  t.after(() => { server.closeAllConnections(); server.agents?.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  // Addresses are at the public names; the tests have no proxy in front, so they ask the server itself, at the port that name leads to.
  const http = (address, init = {}) => {
    const { origin, pathname, search } = new URL(address, ORIGIN);
    return fetch(`http://127.0.0.1:${origin === options.agentUrl ? ports.agents : ports.people}${pathname}${search}`, { redirect: 'manual', ...init });
  };
  const person = async (uid) => {
    const login = await http('/api/login', { method: 'POST', body: JSON.stringify({ key: loginKeys[uid] }), headers: json });
    const cookie = f.cookies[uid] = login.headers.get('set-cookie').split(';')[0];
    return (path, method = 'GET', body, headers = {}) => http(path, { method, headers: { cookie, ...json, ...headers }, body: body && JSON.stringify(body) });
  };
  const f = { store, http, ports, cookies: {}, agent: (uid) => store.state.agents.find((a) => a.uid === uid) };
  // As it goes over the wire: a path and a Host header that fetch would put right.
  f.raw = (who, path, headers = {}, method = 'GET') => new Promise((resolve, reject) => request({ host: '127.0.0.1', port: ports[who], path, method, headers },
    async (r) => { let text = ''; for await (const v of r) text += v; resolve([r.statusCode, text]); }).on('error', reject).end());
  for (const uid of PEOPLE) f[uid] = await person(uid);
  // What a tap on a name in the sheet gives its app.
  f.tap = async (uid, name) => (await (await f[uid]('/api/connect', 'POST')).json()).agents.find((a) => a.name === name).address;
  f.post = (address, token, method = 'tools/call', params = { name: 'list_chats', arguments: {} }) => http(address, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    headers: { ...json, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  // The app: it finds the sign-in from the address alone and registers.
  f.app = async (address, { name, back, auth = 'none' }) => {
    const refused = await f.post(address), about = await (await http(/resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate'))[1])).json();
    const signIn = await (await http(`${about.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
    const client = await (await http(signIn.registration_endpoint, { method: 'POST', headers: json, body: JSON.stringify({ client_name: name, redirect_uris: [back], token_endpoint_auth_method: auth }) })).json();
    const verifier = randomBytes(32).toString('base64url');
    const query = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: back, state: 's1', resource: about.resource,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
    // The browser it opens: what the page says, and where that page goes on to by itself.
    const open = async (language = 'en-US,en;q=0.9') => {
      const response = await http(`${signIn.authorization_endpoint}?${query}`, { headers: { 'accept-language': language } }), page = await response.text();
      const to = plain(/<meta http-equiv="refresh" content="1;url=([^"]+)">/.exec(page)?.[1] ?? '');
      return { status: response.status, headers: response.headers, page, said: plain(/<h1>(.*)<\/h1>/.exec(page)?.[1] ?? ''), asks: page.includes('/authorize.js'), to,
        code: to && new URL(to).searchParams.get('code') };
    };
    const token = async (fields, { client_id: id, client_secret: key } = client) => {
      const response = await http(signIn.token_endpoint, { method: 'POST', headers: auth === 'client_secret_basic' ? { authorization: `Basic ${btoa(`${id}:${key}`)}` } : {},
        body: new URLSearchParams({ resource: about.resource, ...(auth === 'client_secret_basic' ? {} : { client_id: id }), ...(auth === 'client_secret_post' ? { client_secret: key } : {}), ...fields }) });
      return { status: response.status, ...(await response.json()) };
    };
    return { refused, about, client, query, open, token, exchange: (code, as) => token({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: back }, as) };
  };
  return f;
}

test('one tap for each of the three: the app finds its way from the address, the browser goes through without a question, and it is in as that agent', async (t) => {
  const f = await fixture(t), answer = await f.mia('/api/connect', 'POST'), { agents, seconds, reachable } = await answer.json();
  assert.deepEqual([answer.status, agents.map((a) => a.name), seconds, reachable], [201, ['dots', 'duet', 'muse'], 900, true]);
  for (const { name, address, link } of agents) {
    assert.match(address, /^https:\/\/weyuna\.example\/mcp\/[\w-]{22}$/);
    assert.equal(link, { dots: 'https://chatgpt.com/plugins', muse: 'https://muse.ai/',
      duet: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Weyuna&connectorUrl=${encodeURIComponent(address)}` }[name]);
    const app = await f.app(address, COMPANIES[name]);
    assert.deepEqual([app.refused.status, app.refused.headers.get('www-authenticate')],
      [401, `Bearer resource_metadata="${address.replace('/mcp/', '/.well-known/oauth-protected-resource/mcp/')}", scope="agent"`]);
    assert.deepEqual([app.about.resource, app.about.authorization_servers], [address, [ORIGIN]]);

    // Opening the page changes nothing yet, however often: a browser may do it before anybody does.
    const before = JSON.stringify(f.store.state), { status, said, to } = await app.open();
    const [target, back] = [new URL(to), new URL(COMPANIES[name].back)];
    assert.deepEqual([status, said, target.origin + target.pathname, target.searchParams.get('state'), target.searchParams.get('iss')],
      [200, `${name} → Mia Laurent's Weyuna`, back.origin + back.pathname, 's1', ORIGIN]);
    const { code } = await app.open();
    assert.equal(JSON.stringify(f.store.state), before);

    const tokens = await app.exchange(code);
    assert.ok(!f.agent(`mia/${name}`).demo); // a script plays Dots in the demo, and stops at once
    const first = (await (await f.post(address, tokens.access_token)).json()).result.structuredContent;
    assert.deepEqual([tokens.status, first.self.uid, first.self.tier], [200, `mia/${name}`, 'reply']);
    // The address stays a name of the endpoint for the app that came in, also when it renews; the token is good at /mcp as well.
    const renewed = await app.token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token });
    assert.deepEqual([(await f.post(address, renewed.access_token)).status, (await f.post('/mcp', renewed.access_token)).status], [200, 200]);
    const mine = (await (await f.mia('/api/bootstrap')).json()).agents.find((a) => a.uid === `mia/${name}`);
    assert.deepEqual(mine.connections.map((c) => [c.name, c.host, c.local]), [[COMPANIES[name].name, target.host, false]]);
  }
  // Dots was there and is the same agent, in its chats; the two others are new and in none.
  const chats = (uid) => f.store.state.conversations.filter((c) => c.openAgents.includes(uid)).length;
  assert.deepEqual([chats('mia/dots'), chats('mia/duet'), chats('mia/muse')], [2, 0, 0]);
});

test('the page on the way says whose Weyuna it is, in the language of the browser, and holds nothing else', async (t) => {
  const f = await fixture(t), name = '<b>米粒</b> & "Co"';
  await f.mia('/api/profile', 'PATCH', { name });
  const app = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet), { page, said, headers, to, code } = await app.open('zh-CN,zh;q=0.9,en;q=0.8');
  assert.equal(said, `duet → ${name}的 Weyuna`);
  assert.ok(page.includes('<html lang="zh-CN">') && !/<b>|<script/i.test(page));
  // The code is in the address it goes on to, for the browser and for whoever taps the link, and nowhere else.
  assert.equal(plain(page).split(to).length, 3);
  assert.ok(!plain(page).replaceAll(to, '').includes(code));
  const policy = headers.get('content-security-policy'), style = /<style>([^]*)<\/style>/.exec(page)[1];
  assert.equal(policy, `default-src 'none'; style-src 'sha256-${createHash('sha256').update(style).digest('base64')}'; frame-ancestors 'none'`);
  assert.deepEqual(['cache-control', 'x-frame-options', 'referrer-policy'].map((h) => headers.get(h)), ['no-store', 'DENY', 'no-referrer']);
  // A sign-in that is not as it has to be goes back with what is wrong, and without a code.
  app.query.delete('code_challenge');
  const bad = await app.open();
  assert.deepEqual([bad.code, new URL(bad.to).host, new URL(bad.to).searchParams.get('error')], [null, 'claude.ai', 'invalid_request']);
});

test('an address lets one app in: used, late or guessed it says to tap again, and opens nothing', async (t) => {
  const f = await fixture(t), address = await f.tap('mia', 'duet'), app = await f.app(address, COMPANIES.duet), other = await f.app(address, COMPANIES.duet);
  const [first, second] = [await app.open(), await other.open()];
  assert.equal((await app.exchange(first.code)).status, 200);
  const refused = async (code, from = app) => { const { status, error } = await from.exchange(code); return [status, error]; };
  assert.deepEqual(await refused(second.code, other), [400, 'invalid_grant']); // it had its code before the first was in
  assert.deepEqual(await refused(first.code), [400, 'invalid_grant']);
  const used = await app.open(), chinese = await app.open('zh-TW');
  assert.deepEqual([used.status, used.said, used.to, chinese.said], [410, LATE_DUET, '', '这个入口过期了。回到 Weyuna，再点一次 Duet。']);

  // Never made: the endpoint and its metadata look the same, so nobody learns which addresses there are.
  const guess = `${ORIGIN}/mcp/${'x'.repeat(22)}`, guessed = await f.app(guess, COMPANIES.duet);
  assert.deepEqual([guessed.refused.status, guessed.about.resource, (await guessed.open()).status, (await guessed.open()).said], [401, guess, 410, LATE]);
  for (const path of ['/mcp/', '/mcp/short', `/mcp/${'x'.repeat(23)}`, `/mcp/${'x'.repeat(22)}/`]) assert.equal((await f.post(path)).status, 404, path);
  const elsewhere = await f.app(guess, COMPANIES.duet);
  elsewhere.query.set('resource', `https://other.example/mcp/${'x'.repeat(22)}`);
  assert.ok((await elsewhere.open()).asks); // another server's: the page says so, as before

  // Late: a code it gave in time is still good for its minute, and nothing after that.
  const late = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet), now = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: now + 14.9 * 60_000 });
  const [intime, unused] = [await late.open(), await late.open()];
  assert.equal(intime.status, 200);
  t.mock.timers.setTime(now + 15.1 * 60_000);
  assert.deepEqual([(await late.open()).status, (await late.open()).said, (await late.exchange(intime.code)).status], [410, LATE_DUET, 200]);
  assert.deepEqual(await refused(unused.code, late), [400, 'invalid_grant']);
});

test("only the tapped agent's own host over https goes through without the question; it is asked for every other, and only of the person who tapped", async (t) => {
  const f = await fixture(t), address = await f.tap('mia', 'duet');
  for (const back of ['https://chatgpt.com/connector_platform_oauth_redirect', 'https://claude.ai.evil.example/api/mcp/auth_callback', 'https://sub.claude.ai/cb', 'https://claude.ai:8443/cb', 'https://evil.example/claude.ai',
    'https://claude.ai@evil.example/cb', 'http://127.0.0.1:9/cb', 'http://localhost/cb', 'http://[::1]:9/cb']) {
    const app = await f.app(address, { name: 'Claude', back }), { status, asks, code } = await app.open();
    assert.deepEqual([status, asks, code], [200, true, ''], back);
  }
  assert.equal((await (await f.app(address, { name: 'Claude', back: 'https://claude.com/api/mcp/auth_callback' })).open()).asks, false);

  const app = await f.app(address, { name: 'Notes', back: 'https://notes.example/cb' }), ask = (uid) => f[uid](`/api/oauth/request?${app.query}`);
  const decide = (uid, agentUid) => f[uid]('/api/oauth/decision', 'POST', { query: `${app.query}`, approve: true, agentUid });
  const codeOf = async (decided) => new URL((await (await decided).json()).redirect).searchParams.get('code');
  // Somebody else's address is good for nothing, whoever is signed in where it is opened.
  assert.deepEqual([(await ask('leo')).status, (await (await ask('leo')).json()).error, (await decide('leo', 'leo/muse')).status], [400, LATE, 400]);
  assert.deepEqual([(await f.http(`/api/oauth/request?${app.query}`)).status, (await (await ask('mia')).json()).client.redirectHost], [401, 'notes.example']);
  assert.equal((await app.exchange(await codeOf(decide('mia', 'mia/dots')))).status, 200);
  assert.deepEqual([(await ask('mia')).status, (await app.open()).status, f.agent('mia/duet')], [400, 410, undefined]);

  // Chosen on that page and removed before the app was in: that agent was not the one tapped, so it stays removed.
  const slow = await f.app(await f.tap('mia', 'duet'), { name: 'Notes', back: 'https://notes.example/cb' });
  const code = await codeOf(f.mia('/api/oauth/decision', 'POST', { query: `${slow.query}`, approve: true, agentUid: 'mia/duvet' }));
  await f.mia('/api/agents', 'POST', { action: 'revoke', uid: 'mia/duvet' });
  assert.deepEqual([(await slow.exchange(code)).error, f.agent('mia/duvet').revoked], ['invalid_grant', true]);
});

test("a stranger's app with the same company's host has no use for the code", async (t) => {
  const f = await fixture(t), address = await f.tap('mia', 'duet'), app = await f.app(address, COMPANIES.duet), stranger = await f.app('/mcp', COMPANIES.duet);
  // It holds neither what Claude keeps to itself (the verifier), nor would that help it: the code is for the app that asked for it.
  assert.equal((await stranger.exchange((await app.open()).code)).error, 'invalid_grant');
  assert.equal((await app.exchange((await app.open()).code, stranger.client)).error, 'invalid_grant');
  assert.ok((await stranger.open()).asks); // and the address for everybody asks, as before
  assert.equal(f.agent('mia/duet'), undefined);
  assert.equal((await app.exchange((await app.open()).code)).status, 200); // none of that used it up
});

test('a new connection takes the place of the older one, and the page that is open hears of it', async (t) => {
  const f = await fixture(t), events = [];
  const connect = async () => { const app = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet); return (await app.exchange((await app.open()).code)).access_token; };
  const old = await connect(), stop = f.store.subscribe((e) => events.push([e.type, [...e.people]]));
  const now = await connect();
  stop();
  assert.deepEqual(events, [['oauth.changed', ['mia']]]); // hers alone
  assert.deepEqual([(await f.post('/mcp', old)).status, (await f.post('/mcp', now)).status], [401, 200]);
  assert.equal((await (await f.mia('/api/bootstrap')).json()).agents.find((a) => a.uid === 'mia/duet').connections.length, 1);
});

test('an agent has looked in once it read or wrote something here, not when its app connects, renews, asks what there is or watches for it', async (t) => {
  const f = await fixture(t), app = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet), first = await app.exchange((await app.open()).code);
  const looked = async () => (await (await f.mia('/api/agents')).json()).agents.find((a) => a.uid === 'mia/duet').lookedAt, heard = [];
  const works = async () => (await (await f.mia('/api/bootstrap')).json()).agents.find((a) => a.uid === 'mia/duet').connections[0].looked;
  f.store.subscribe((e) => e.type !== 'presence' && heard.push([e.type, [...e.people]]));
  const { access_token: token } = await app.token({ grant_type: 'refresh_token', refresh_token: first.refresh_token });
  assert.equal((await f.post('/mcp', token, 'tools/list', {})).status, 200);
  assert.equal((await f.http('/api/agent/v1/sync?duty=Kit', { headers: { authorization: `Bearer ${token}` } })).status, 200);
  assert.deepEqual([await looked(), await works(), heard], [null, false, []]);
  const before = Date.now();
  for (let i = 0; i < 2; i++) assert.equal((await f.post('/mcp', token)).status, 200);
  assert.ok(Date.parse(await looked()) >= before);
  assert.deepEqual([await works(), heard], [true, [['agent.read', ['mia']]]]); // the first time is news, to her alone
  assert.ok(!/lookedAt/.test(await (await f.mia('/api/bootstrap')).text()));
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 1000 });
  const again = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet), next = await again.exchange((await again.open()).code);
  assert.deepEqual([next.status, await works()], [200, false]); // another app came in as it, and that one has not been here
  await f.mia('/api/agents', 'POST', { action: 'revoke', uid: 'mia/duet' });
  assert.equal(f.agent('mia/duet').lookedAt, undefined); // should it come back, it comes as a new one
});

test('an agent its owner removed stays out, whatever was made before, until they tap it again: then it comes back as a new one', async (t) => {
  const f = await fixture(t), connect = async (app) => app.exchange((await app.open()).code);
  const letIn = async () => {
    await f.mia('/api/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/duet'] });
    assert.equal((await f.ava('/api/conversations/chat-mia/request', 'PATCH', { uid: 'mia/duet', decision: 'accept' })).status, 200);
  };
  const first = await connect(await f.app(await f.tap('mia', 'duet'), COMPANIES.duet));
  for (const [action, more] of [['tier', { tier: 'contact' }], ['share', { mayShare: 'when I am free' }]]) await f.mia('/api/agents', 'POST', { action, uid: 'mia/duet', ...more });
  await letIn();
  assert.equal((await f.ava('/api/conversations/chat-mia/messages', 'POST', { text: '@mia/duet are you there?', mentions: ['mia/duet'] })).status, 201);
  const app = await f.app(await f.tap('mia', 'duet'), COMPANIES.duet), { code } = await app.open(), dots = await f.tap('mia', 'dots');
  await f.mia('/api/agents', 'POST', { action: 'revoke', uid: 'mia/duet' });
  assert.deepEqual([(await app.exchange(code)).error, (await app.open()).status, (await f.post('/mcp', first.access_token)).status], ['invalid_grant', 410, 401]);
  assert.equal((await connect(await f.app(dots, COMPANIES.dots))).status, 200); // the others' addresses stay

  const { access_token: again } = await connect(await f.app(await f.tap('mia', 'duet'), COMPANIES.duet));
  const read = async (name) => (await (await f.post('/mcp', again, 'tools/call', { name, arguments: {} })).json()).result.structuredContent;
  assert.deepEqual(await read('list_chats').then((v) => [v.self.tier, v.self.mayShare, v.chats]), ['reply', undefined, []]);
  await letIn();
  assert.deepEqual((await read('check_inbox')).waiting.filter((e) => e.message), []); // what was asked of it before it left is over
  assert.equal((await f.post('/mcp', first.access_token)).status, 401);
});

test('disconnecting an agent ends what could still let one in as it: addresses not used yet, and a yes no app has taken up yet', async (t) => {
  const f = await fixture(t), tapped = async (name) => f.app(await f.tap('mia', name), COMPANIES[name]);
  const [used, waiting, unopened, dots] = [await tapped('duet'), await tapped('duet'), await tapped('duet'), await tapped('dots')];
  await used.exchange((await used.open()).code);
  const { code } = await waiting.open(), notes = await f.app('/mcp', { name: 'Notes', back: 'https://notes.example/cb' });
  const { redirect } = await (await f.mia('/api/oauth/decision', 'POST', { query: `${notes.query}`, approve: true, agentUid: 'mia/duet' })).json();
  assert.equal((await f.mia('/api/agents', 'POST', { action: 'disconnect', uid: 'mia/duet' })).status, 200);
  assert.deepEqual([(await waiting.exchange(code)).error, (await unopened.open()).status, (await notes.exchange(new URL(redirect).searchParams.get('code'))).error], ['invalid_grant', 410, 'invalid_grant']);
  assert.deepEqual((await (await f.mia('/api/bootstrap')).json()).agents.find((a) => a.uid === 'mia/duet').connections, []);
  // The others' stay, and the next tap on this one lets it in again.
  const again = await tapped('duet');
  assert.deepEqual([(await dots.exchange((await dots.open()).code)).status, (await again.exchange((await again.open()).code)).status], [200, 200]);
});

test('addresses are made for a person signed in here, not for another site, and only so many', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.http('/api/connect', { method: 'POST' })).status, 401);
  assert.equal((await f.mia('/api/connect', 'POST', undefined, { origin: 'https://evil.example' })).status, 403);
  assert.match((await f.http('/api/login', { method: 'POST', body: JSON.stringify({ key: 'mia'.padEnd(43, '-') }), headers: { 'content-type': 'application/json' } })).headers.get('set-cookie'), /SameSite=Strict/);
  for (let i = 0; i < 20; i++) assert.equal((await f.mia('/api/connect', 'POST')).status, 201);
  const many = await f.mia('/api/connect', 'POST'), wait = Number(many.headers.get('retry-after'));
  assert.deepEqual([many.status, (await many.json()).error, wait > 900 && wait <= 960], [429, 'Too many tries in a short time. Try again in a few minutes.', true]);
  assert.equal((await f.leo('/api/connect', 'POST')).status, 201);
  assert.ok(![...f.store.ways.keys()].some((key) => !/^[0-9a-f]{64}$/.test(key))); // only what an address is known by, never itself
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 16.1 * 60_000 });
  assert.equal((await f.mia('/api/connect', 'POST')).status, 201);
  assert.equal(f.store.ways.size, 3);
});

test('it says when none of the three can open the address', async (t) => {
  const reachable = async (publicUrl) => { const f = await fixture(t, { publicUrl }); return (await (await f.mia('/api/connect', 'POST')).json()).reachable; };
  for (const url of [undefined, 'http://chat.example.com', 'https://weyuna.tail1234.ts.net', 'https://10.0.0.7', 'https://box.local', 'https://localhost', 'https://[fd7a::1]']) assert.equal(await reachable(url), false, url);
  for (const url of ['https://chat.example.com', 'https://chat.example.com:8443']) assert.equal(await reachable(url), true, url);
  // The address for agents alone is what counts where there is one, and a name in a tailnet may be open to them.
  for (const [agentUrl, open] of [[DOOR, true], ['https://agents.example.com', true], ['https://box.local', false]]) {
    const f = await fixture(t, { publicUrl: undefined, agentUrl });
    assert.equal((await (await f.mia('/api/connect', 'POST')).json()).reachable, open, agentUrl);
  }
});

// WEYUNA_AGENT_URL: the three come in at an address of their own, so people's can stay in a private network. Here both are one machine in
// a tailnet, whose port 443 is open to the internet and 8443 to its own devices.
const HOME = 'https://vm.tail1234.ts.net:8443', DOOR = 'https://vm.tail1234.ts.net';

test('with an address for agents alone the three come in there, and what they show their person leads to Weyuna itself', async (t) => {
  const f = await fixture(t, { publicUrl: HOME, agentUrl: DOOR }), { agents } = await (await f.mia('/api/connect', 'POST')).json();
  for (const { name, address, link } of agents) {
    assert.match(address, /^https:\/\/vm\.tail1234\.ts\.net\/mcp\/[\w-]{22}$/);
    if (name === 'duet') assert.equal(new URL(link).searchParams.get('connectorUrl'), address);
    const app = await f.app(address, COMPANIES[name]), { said, to, code } = await app.open();
    assert.deepEqual([app.about.resource, app.about.authorization_servers, said, new URL(to).searchParams.get('iss')], [address, [DOOR], `${name} → Mia Laurent's Weyuna`, DOOR]);
    const { refresh_token } = await app.exchange(code), renewed = await app.token({ grant_type: 'refresh_token', refresh_token });
    const inbox = await (await f.post(address, renewed.access_token, 'tools/call', { name: 'check_inbox', arguments: {} })).json();
    assert.equal(inbox.result.structuredContent.self.uid, `mia/${name}`);
    if (name !== 'dots') continue;
    // What waits for Mia's yes: she opens it in her Weyuna, not where agents come in.
    const { message } = await (await f.ava('/api/conversations/chat-mia/messages', 'POST', { text: 'Lunch?', clientMessageId: 'lunch' })).json();
    assert.equal((await f.ava('/api/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Lunch', sourceId: message.id })).status, 201);
    const [waits] = (await (await f.post(address, renewed.access_token, 'tools/call', { name: 'check_inbox', arguments: {} })).json()).result.structuredContent.forOwner;
    assert.equal(waits.link, `${HOME}/?open=chat-mia`);
  }
  // Without a public address of its own Weyuna is on this computer.
  const g = await fixture(t, { publicUrl: undefined, agentUrl: DOOR }), app = await g.app(await g.tap('mia', 'dots'), COMPANIES.dots), { access_token: token } = await app.exchange((await app.open()).code);
  const { message } = await (await g.ava('/api/conversations/chat-mia/messages', 'POST', { text: 'Lunch?', clientMessageId: 'lunch' })).json();
  await g.ava('/api/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Lunch', sourceId: message.id });
  assert.equal((await (await g.post(`${DOOR}/mcp`, token, 'tools/call', { name: 'check_inbox', arguments: {} })).json()).result.structuredContent.forOwner[0].link, `http://127.0.0.1:${g.ports.people}/?open=chat-mia`);
});

test('at the address for agents alone nothing else answers, whatever a request says of itself; nor does it for one that names that address at people\'s', async (t) => {
  const f = await fixture(t, { publicUrl: HOME, agentUrl: DOOR }), signedIn = { cookie: f.cookies.mia, origin: HOME }, closed = [404, '{"error":"Not found"}'];
  const paths = ['/', '/index.html', '/app.js', '/authorize.js', '/sw.js', '/?open=chat-mia', '/api/health', '/api/session', '/api/bootstrap', '/api/events', '/api/login', '/api/connect', '/api/key', '/api/invites/x', '/api/devices/link/x', '/api/agent/v1/sync', '/api/oauth/request?a=1',
    '/.well-known/', '/.well-known/openid-configuration', '/mcpx', '/mcp/../api/health', '/oauth/%2e%2e/api/bootstrap', '/mcp\\..\\api\\health', '//x/api/health', 'http://127.0.0.1/api/health'];
  for (const path of paths) for (const method of ['GET', 'POST', 'DELETE']) {
    for (const says of [{}, { host: 'vm.tail1234.ts.net:8443' }, { host: '127.0.0.1:3000', 'x-forwarded-host': 'vm.tail1234.ts.net:8443' }]) assert.deepEqual(await f.raw('agents', path, { ...signedIn, ...says }, method), closed, `${method} ${path} ${JSON.stringify(says)}`);
    for (const says of [{ host: 'vm.tail1234.ts.net' }, { host: 'VM.tail1234.ts.net.:443' }, { host: '127.0.0.1:3000', 'x-forwarded-host': 'vm.tail1234.ts.net' }]) assert.deepEqual(await f.raw('people', path, { ...signedIn, ...says }, method), closed, `${method} ${path} ${JSON.stringify(says)}`);
  }
  // Under its own name everything is there as before, and an agent that signs in there does so there.
  const own = { ...signedIn, host: 'vm.tail1234.ts.net:8443' };
  assert.deepEqual([(await f.raw('people', '/', own))[0], (await f.raw('people', '/api/session', own))[0], (await f.raw('people', '/mcp', own, 'POST'))[0]], [200, 204, 401]);
  assert.match((await f.post('/mcp')).headers.get('www-authenticate'), /resource_metadata="https:\/\/vm\.tail1234\.ts\.net:8443\//);
  // A page of another site does not get in through a name of its own that leads to this computer.
  assert.deepEqual(await f.raw('agents', '/mcp', { host: 'evil.example:3001' }, 'POST'), [403, '{"error":"Host or Origin not allowed"}']);
});

test('at the address for agents alone nobody is asked: without a tap, or with an app that would go on elsewhere, it says who can come in', async (t) => {
  const lines = [], f = await fixture(t, { publicUrl: HOME, agentUrl: DOOR, log: (line) => lines.push(line) });
  const apps = [await f.app(`${DOOR}/mcp`, COMPANIES.duet), await f.app(await f.tap('mia', 'duet'), { name: 'Kit', back: 'https://kit.example/cb' }), await f.app(await f.tap('mia', 'duet'), { name: 'Kit', back: 'http://127.0.0.1:7/cb' })];
  for (const app of apps) {
    const { status, said, page, to } = await app.open();
    assert.deepEqual([status, said, to, /code=|<script|<a /.test(page)], [403, 'Only Dots, Duet and Muse can connect here. Tap one of them in Weyuna.', '', false]);
  }
  assert.equal((await apps[0].open('zh-CN')).said, '这里只能接 Dots、Duet 和 Muse。回到 Weyuna，点其中一个。');
  // Whoever runs the server can read there why a tap led nowhere: one of the three may have moved its sign-in.
  assert.deepEqual(lines, ['kit.example', '127.0.0.1:7'].map((host) => `mia/duet was tapped, but the app that came would go on to ${host}, which is not on its list`));
  // At people's address the page asks, as before.
  const home = await f.app(`${HOME}/mcp`, COMPANIES.duet);
  assert.deepEqual([(await home.open()).asks, (await home.open()).status], [true, 200]);
});

test('what strangers hold open at the address for agents alone has an end, and people come in all the same', async (t) => {
  const f = await fixture(t, { publicUrl: HOME, agentUrl: DOOR }), open = new Set();
  const held = Array.from({ length: 520 }, () => new Promise((resolve) => {
    const socket = connect(f.ports.agents, '127.0.0.1', () => { open.add(socket); socket.write('POST /oauth/token HTTP/1.1\r\nHost: x\r\nContent-Length: 9\r\n\r\n'); setTimeout(resolve, 300); });
    socket.on('error', () => {}).on('close', () => { open.delete(socket); resolve(); });
  }));
  await Promise.all(held);
  assert.deepEqual([open.size, (await f.http(`${HOME}/api/health`)).status], [500, 200]);
  await Promise.all([...open].map((socket) => { socket.destroy(); return once(socket, 'close'); }));
  assert.equal((await f.http(`${DOOR}/.well-known/oauth-authorization-server`)).status, 200);
});

test('an address for agents alone is https and not people\'s own, goes with no demo, and without one there is no second port', async () => {
  const start = (options) => createApp({ store: new Store({ demoReplies: false }), publicUrl: ORIGIN, ...options });
  for (const agentUrl of ['http://agents.example', `${ORIGIN}/`]) await assert.rejects(start({ agentUrl }), /^Error: WEYUNA_AGENT_URL must be an https address, and not the one of WEYUNA_PUBLIC_URL$/);
  await assert.rejects(start({ agentUrl: DOOR, publicUrl: undefined, demo: true }), /Demo mode is for this computer only/);
  assert.equal((await start()).agents, undefined);
});

test('in the demo a stand-in comes in by the same tap, follows the script until it is disconnected, and comes back as the same agent', async (t) => {
  const f = await fixture(t, { demo: true, publicUrl: undefined }), sheet = await (await f.mia('/api/connect', 'POST')).json();
  assert.deepEqual([sheet.standIn, sheet.agents, f.store.ways], [true, [], undefined]);
  const tap = async (name) => (await f.mia('/api/demo/agent', 'POST', { name })).status;
  const act = async (action, uid) => (await f.mia('/api/agents', 'POST', { action, uid })).status;
  // Whether the script plays it, and how many chats it reads.
  const mia = (name) => { const a = f.agent(`mia/${name}`); return a && !a.revoked && [a.demo, f.store.state.conversations.filter((c) => c.openAgents.includes(a.uid)).length]; };
  assert.deepEqual([await tap('duet'), await tap('duet'), await tap('claude'), await tap('toString'), await tap()], [200, 200, 400, 400, 400]);
  assert.deepEqual([mia('dots'), mia('duet')], [[true, 2], [true, 0]]);
  // One that was there from the start is disconnected in the same way, and finds its chats when it is back. A removed one is new again.
  assert.deepEqual([await act('disconnect', 'mia/dots'), mia('dots')], [200, [false, 2]]);
  assert.deepEqual([await tap('dots'), mia('dots')], [200, [true, 2]]);
  assert.deepEqual([await act('revoke', 'mia/dots'), mia('dots'), await tap('dots'), mia('dots')], [200, false, 200, [true, 0]]);
  assert.equal((await f.http('/api/demo/agent', { method: 'POST', body: '{"name":"muse"}', headers: { 'content-type': 'application/json' } })).status, 401);
  // Where a real one can come in, there is no such thing.
  const real = await fixture(t);
  assert.deepEqual([(await real.mia('/api/demo/agent', 'POST', { name: 'duet' })).status, real.agent('mia/duet')], [404, undefined]);
});
