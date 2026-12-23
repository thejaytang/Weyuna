import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { lstat, mkdtemp, readFile, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

// A data folder that can stop taking saves and take them again: it is swapped for a plain file of the same name, which
// fails every write whoever runs the tests (a read-only folder would not stop root).
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-save-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const data = join(dir, 'data'), aside = join(dir, 'aside');
  return { dir: data, dataFile: join(data, 'state.json'),
    async fail() { await rename(data, aside); await writeFile(data, ''); },
    async mend() { await rm(data); await rename(aside, data); } };
}

async function serve(t, store) {
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, method = 'GET', body, headers = {}) => fetch(`${base}${path}`, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const human = async (uid) => {
    const cookie = (await call('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => call(`/api${path}`, method, body, { cookie });
  };
  const tool = async (token, name, args = {}) => (await call('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` }));
  return { base, call, human, tool };
}

async function reload(dataFile) {
  const store = new Store({ dataFile, demoReplies: false });
  await store.init();
  return store;
}
const texts = (store) => store.state.messages.map((m) => m.text);

// The rule after a failed save: the change stays in memory, where people and agents already see it, and the next save
// writes it. The request that caused it is the one that hears of the failure.
test('a failed save is answered to the request that caused it and logged once; the next save runs and writes both', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  const { human } = await serve(t, store);
  const mia = await human('mia'), ava = await human('ava');
  const send = (as, text) => as('/conversations/chat-mia/messages', 'POST', { text });
  const events = [];
  store.subscribe((e) => events.push(e.type));
  const logged = t.mock.method(console, 'error', () => {});

  await disk.fail();
  assert.equal((await send(mia, 'Sent while the disk took nothing')).status, 500);
  assert.equal(logged.mock.callCount(), 1);
  // It is in memory and in the agents' journal, so people are told of it now rather than with whatever happens next.
  assert.deepEqual(events, ['message.created']);
  assert.ok((await (await ava('/bootstrap')).json()).messages.some((m) => m.text === 'Sent while the disk took nothing'));

  await disk.mend();
  assert.equal((await send(ava, 'Sent once it was mended')).status, 201);
  assert.equal(logged.mock.callCount(), 1);
  const saved = texts(await reload(disk.dataFile));
  assert.ok(saved.includes('Sent while the disk took nothing') && saved.includes('Sent once it was mended'));
});

// The app sends a message again under the same name when the answer said no: only what is on disk may then be called sent.
test('a message sent again after a failed save is answered as sent once it is on disk, and health says how saving goes', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  const { call, human, tool } = await serve(t, store);
  const mia = await human('mia'), health = async () => { const r = await call('/api/health'); return [r.status, (await r.json()).ok]; };
  const { token } = await (await mia('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  const send = async () => (await mia('/conversations/chat-mia/messages', 'POST', { text: 'Meet at eight', clientMessageId: 'page-1' })).status;
  const post = async () => (await (await tool(token, 'send_message', { chatId: 'chat-mia', text: 'Noted for eight', private: true, clientMessageId: 'dots-1' })).json());
  t.mock.method(console, 'error', () => {});
  assert.deepEqual(await health(), [200, true]);
  await disk.fail();
  assert.deepEqual([await send(), await send(), await health()], [500, 500, [503, false]]);
  assert.ok(!(await post()).result?.structuredContent && !(await post()).result?.structuredContent);
  await disk.mend();
  assert.deepEqual([await send(), await health()], [201, [200, true]]);
  const again = await post(); assert.ok(again.result?.structuredContent, JSON.stringify(again));
  const saved = texts(await reload(disk.dataFile));
  for (const text of ['Meet at eight', 'Noted for eight']) assert.equal(saved.filter((v) => v === text).length, 1, text);
});

test('what a failed save left unsaved is written by the timer when nothing else changes', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  await store.init();
  await store.saveUnsaved();
  assert.equal(store.unsaved, false);

  await disk.fail();
  await assert.rejects(store.requestUser.run('mia', () => store.sendMessage('chat-mia', { text: 'Kept through a failed save' })));
  assert.equal(store.unsaved, true);
  await assert.rejects(store.saveUnsaved());
  assert.equal(store.unsaved, true);

  await disk.mend();
  assert.ok(!texts(await reload(disk.dataFile)).includes('Kept through a failed save'));
  await store.saveUnsaved();
  assert.equal(store.unsaved, false);
  assert.ok(texts(await reload(disk.dataFile)).includes('Kept through a failed save'));
});

test('an agent whose inbox could not be saved gets the same news again, not a gap', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  const { human, tool } = await serve(t, store);
  const mia = await human('mia'), ava = await human('ava');
  const { token } = await (await mia('/agents', 'POST', { action: 'rotate', uid: 'mia/dots' })).json();
  await ava('/conversations/chat-mia/messages', 'POST', { text: 'Dots, when is Mia free?', mentions: ['mia/dots'] });
  t.mock.method(console, 'error', () => {});

  await disk.fail();
  assert.equal((await tool(token, 'check_inbox')).status, 500);
  await disk.mend();
  const { waiting } = (await (await tool(token, 'check_inbox')).json()).result.structuredContent;
  assert.deepEqual(waiting.map((e) => e.message?.content.text), ['Dots, when is Mia free?']);
});

test('what changes while a save is being written goes out with the next one, and is answered only once it is on disk', async (t) => {
  let turn = 0, counting = true;
  const told = [], count = () => { turn++; if (counting) setImmediate(count); };
  t.after(() => { counting = false; });
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  await store.init();
  const copies = t.mock.method(JSON, 'stringify'), onDisk = async (text) => (await readFile(disk.dataFile, 'utf8')).includes(`"${text}"`);
  const say = (text) => store.requestUser.run('mia', () => store.sendMessage('chat-mia', { text })).then(() => onDisk(text));
  store.subscribe(() => told.push(turn));
  count();
  const first = say('one'), rest = new Promise((done) => setImmediate(() => done(Promise.all(Array.from({ length: 100 }, (_, i) => say(`at once ${i}`))))));
  assert.deepEqual([await first, (await rest).every(Boolean)], [true, true]);
  assert.deepEqual([told.length, new Set(told).size], [101, 101], 'each is told in a turn of its own: nobody else waits for all of them');
  // Each copy is the whole state in memory: a hundred waiting for their turn could end the server.
  const made = copies.mock.calls.filter((call) => call.arguments[0] === store.state).length;
  assert.ok(made <= 4, `${made} copies of the state for 101 messages`);
});

// Enough text that one save is several megabytes and takes many writes.
const fill = (store) => store.state.messages.push({ ...store.state.messages[0], id: 'm-filler', text: 'x'.repeat(8_000_000) });

test('a reader during saves always finds a whole state file', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  await store.init();
  fill(store);
  await store.persist();
  let saving = true, reads = 0;
  const reader = (async () => {
    for (; saving; reads++) JSON.parse(await readFile(disk.dataFile, 'utf8'));
  })().then(() => null, (error) => error);
  for (let i = 0; i < 15; i++) await store.persist();
  saving = false;
  assert.equal(await reader, null);
  assert.ok(reads > 0);
});

test('a second server on the same data folder does not start; after a crash the next one does', { skip: process.platform === 'win32' }, async (t) => {
  const { dir } = await folder(t);
  const run = () => {
    const child = spawn(process.execPath, [new URL('../server.js', import.meta.url).pathname], { env: { ...process.env, PORT: '0', WEYUNA_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => child.kill('SIGKILL'));
    let said = '';
    for (const from of [child.stdout, child.stderr]) from.on('data', (d) => { said += d; });
    return { child, up: Promise.race([once(child.stdout, 'data').then(() => 'up'), once(child, 'exit').then(([code]) => `${code} ${said}`)]) };
  };
  const first = run();
  assert.equal(await first.up, 'up');
  assert.match(await run().up, /^1 Another Weyuna server is using .+ WEYUNA_DATA_DIR\.\n$/);
  first.child.kill('SIGKILL');
  await once(first.child, 'exit');
  assert.equal(await run().up, 'up');
});

test('a server killed in the middle of a save leaves the last whole save, and the next start loads it', async (t) => {
  const disk = await folder(t), tmp = `${disk.dataFile}.tmp`;
  // Another process saves the same state over and over once told to, so it can be killed while it writes.
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { Store } from ${JSON.stringify(new URL('./world.js', import.meta.url).href)};
    const store = new Store({ dataFile: ${JSON.stringify(disk.dataFile)}, demoReplies: false });
    await store.init();
    store.state.messages.push({ ...store.state.messages[0], id: 'm-filler', text: 'x'.repeat(30_000_000) });
    await store.persist();
    console.log('saved');
    process.stdin.once('data', async () => { for (;;) await store.persist(); });
  `], { stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => child.kill('SIGKILL'));
  await once(child.stdout, 'data');
  const whole = (await stat(disk.dataFile)).size;
  child.stdin.write('go\n');
  // Killed at the first sign of a save under way: a temporary file, or a state file shorter than a whole one.
  for (;;) {
    const [partial, state] = await Promise.all([stat(tmp).catch(() => null), stat(disk.dataFile).catch(() => null)]);
    if (partial?.size || !state || state.size < whole) break;
  }
  child.kill('SIGKILL');
  await once(child, 'exit');

  assert.equal((await stat(disk.dataFile)).size, whole);
  const store = await reload(disk.dataFile);
  assert.equal(store.state.messages.at(-1).id, 'm-filler');
  await assert.rejects(stat(tmp), { code: 'ENOENT' });
});

test('a start removes what an interrupted save left, and a save never writes through a link left under the temporary name', async (t) => {
  const disk = await folder(t), tmp = `${disk.dataFile}.tmp`, elsewhere = join(disk.dir, '..', 'elsewhere.txt');
  const first = new Store({ dataFile: disk.dataFile, demoReplies: false });
  await first.init();
  await first.requestUser.run('mia', () => first.sendMessage('chat-mia', { text: 'Saved before the crash' }));
  assert.deepEqual([(await stat(disk.dataFile)).mode & 0o777, (await stat(disk.dir)).mode & 0o777], [0o600, 0o700]);

  await writeFile(tmp, '{ "version": 1, "users": [');
  const second = await reload(disk.dataFile);
  assert.equal(texts(second).at(-1), 'Saved before the crash');
  await assert.rejects(lstat(tmp), { code: 'ENOENT' });

  // A data folder copied from elsewhere can hold a link under any name; the save replaces it and leaves its target alone.
  await writeFile(elsewhere, 'not the state');
  await symlink(elsewhere, tmp);
  await second.requestUser.run('mia', () => second.sendMessage('chat-mia', { text: 'Saved beside a link' }));
  assert.equal(await readFile(elsewhere, 'utf8'), 'not the state');
  await assert.rejects(lstat(tmp), { code: 'ENOENT' });
  assert.ok((await lstat(disk.dataFile)).isFile());
  assert.deepEqual([(await stat(disk.dataFile)).mode & 0o777, texts(await reload(disk.dataFile)).at(-1)], [0o600, 'Saved beside a link']);

  await symlink(elsewhere, tmp);
  await reload(disk.dataFile);
  await assert.rejects(lstat(tmp), { code: 'ENOENT' });
  assert.equal(await readFile(elsewhere, 'utf8'), 'not the state');
});

// What a request without a sign-in can make the server do. A watcher counts saves and the events people would be sent.
function watch(store) {
  const seen = { saves: 0, events: [] }, persist = store.persist.bind(store);
  store.persist = () => { seen.saves++; return persist(); };
  store.subscribe((e) => seen.events.push(e.type));
  return { seen, clear() { seen.saves = 0; seen.events.length = 0; } };
}
const app = (name = 'An app') => ({ client_name: name, redirect_uris: ['http://127.0.0.1:9/cb'] });

test('without a sign-in, registering an app saves it and tells nobody, and no other request saves or tells anyone', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  const { call } = await serve(t, store);
  const { seen, clear } = watch(store);
  const made = await call('/oauth/register', 'POST', app('Quiet app'));
  assert.equal(made.status, 201);
  assert.deepEqual(seen, { saves: 1, events: [] });
  const { client_id: id } = await made.json();
  assert.equal((await reload(disk.dataFile)).state.oauth.clients.find((c) => c.client_id === id)?.client_name, 'Quiet app');

  clear();
  const none = 'x'.repeat(43), statuses = [];
  for (const [path, method, body] of [['/api/health'], ['/.well-known/oauth-protected-resource'], ['/.well-known/oauth-protected-resource/mcp'],
    ['/.well-known/oauth-authorization-server'], [`/oauth/authorize?client_id=${id}`], ['/oauth/register', 'OPTIONS'], ['/oauth/register', 'POST', { redirect_uris: [] }],
    ['/mcp', 'POST', {}], ['/api/agent/v1/sync'], ['/api/login', 'POST', { key: 'wrong' }], ['/api/bootstrap'], ['/api/demo'], [`/api/invites/${none}`],
    [`/api/invites/${none}/accept`, 'POST', { name: 'Nobody' }], [`/api/oauth/request?client_id=${id}`], ['/api/oauth/decision', 'POST', { query: `client_id=${id}`, approve: true }], ['/']]) {
    statuses.push((await call(path, method, body)).status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 204, 400, 401, 401, 401, 401, 200, 404, 404, 401, 401, 200]);
  assert.deepEqual(seen, { saves: 0, events: [] });
});

test('at most 30 apps register in an hour; the refusal says when to try again, and refused requests do not count', async (t) => {
  const store = new Store({ demoReplies: false });
  const { call } = await serve(t, store);
  const { seen, clear } = watch(store);
  const start = Date.now();
  let now = start;
  t.mock.method(Date, 'now', () => now);
  const register = (body = app()) => call('/oauth/register', 'POST', body);
  for (let i = 0; i < 29; i++) assert.equal((await register()).status, 201, `app ${i + 1}`);
  for (let i = 0; i < 40; i++) assert.equal((await register({ redirect_uris: ['http://evil.example/cb'] })).status, 400);
  now = start + 20 * 60_000;
  assert.equal((await register()).status, 201);

  clear();
  const refused = await register();
  assert.equal(refused.status, 429);
  // The first of the 30 leaves the hour 40 minutes from now.
  assert.equal(refused.headers.get('retry-after'), '2400');
  assert.deepEqual(await refused.json(), { error: 'too_many_requests', error_description: 'Too many apps registered in the last hour; try again in 40 minutes' });
  assert.deepEqual(seen, { saves: 0, events: [] });
  assert.equal(store.state.oauth.clients.length, 30);

  now = start + 60 * 60_000 - 1000;
  assert.deepEqual([(await register()).status, (await register()).headers.get('retry-after')], [429, '1']);
  // An hour after the first 29, their places are free again; the one made 20 minutes in still counts.
  now = start + 60 * 60_000;
  for (let i = 0; i < 29; i++) assert.equal((await register()).status, 201, `app ${i + 31}`);
  assert.deepEqual([(await register()).status, (await register()).headers.get('retry-after')], [429, '1200']);
});

test('a new connection is told to people; renewing its tokens is saved and tells nobody', async (t) => {
  const disk = await folder(t), store = new Store({ dataFile: disk.dataFile, demoReplies: false });
  const { base, call, human } = await serve(t, store);
  const mia = await human('mia');
  const form = (fields) => fetch(`${base}/oauth/token`, { method: 'POST', body: new URLSearchParams(fields) });
  const { client_id: id } = await (await call('/oauth/register', 'POST', app())).json();
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: 'http://127.0.0.1:9/cb',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
  const { redirect } = await (await mia('/oauth/decision', 'POST', { query, approve: true, agentUid: 'mia/dots' })).json();
  const { seen, clear } = watch(store);

  const first = await (await form({ grant_type: 'authorization_code', code: new URL(redirect).searchParams.get('code'), code_verifier: verifier, client_id: id })).json();
  // Mia's list of connected apps gains one, so this is an event.
  assert.deepEqual(seen, { saves: 1, events: ['oauth.changed'] });

  clear();
  const renewed = await (await form({ grant_type: 'refresh_token', refresh_token: first.refresh_token, client_id: id })).json();
  assert.ok(renewed.access_token && renewed.refresh_token !== first.refresh_token);
  assert.deepEqual(seen, { saves: 1, events: [] });
  // Saved at once: after a restart the new refresh token works. The one it replaced does not, and its coming back ends the
  // connection, as it would have before the restart.
  const again = await serve(t, await reload(disk.dataFile));
  const retry = (token) => fetch(`${again.base}/oauth/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token, client_id: id }) });
  const third = await retry(renewed.refresh_token);
  assert.deepEqual([third.status, (await retry(first.refresh_token)).status, (await retry((await third.json()).refresh_token)).status], [200, 400, 400]);

  // Wrong codes, secrets and tokens never reach a save.
  clear();
  assert.equal((await form({ grant_type: 'refresh_token', refresh_token: 'x'.repeat(43), client_id: id })).status, 400);
  assert.equal((await form({ grant_type: 'authorization_code', code: 'x'.repeat(43), code_verifier: verifier, client_id: id })).status, 400);
  assert.equal((await form({ grant_type: 'refresh_token', refresh_token: renewed.refresh_token, client_id: 'nobody' })).status, 401);
  assert.deepEqual(seen, { saves: 0, events: [] });
});

// The 30-second timer after a pause or a restart: many talks and tasks are due at once.
test('everything the timer finds due is one save and one event, and each talk still gets its own notices, note and unread', async () => {
  const store = new Store({ demoReplies: false }), s = store.state, trip = s.conversations.find((c) => c.id === 'chat-trip');
  store.preferences('mia').language = 'zh-CN';
  const made = {}, by = (list) => ({ agentTalks: list });
  const talk = async (label, settings, options) => {
    for (const uid of ['mia', 'leo']) Object.assign(store.preferences(uid), settings);
    made[label] = (await store.requestTalk(trip, { approvedBy: [], ...options })).id;
  };
  // Leo joins this one after 10 minutes; its deadline is hours away.
  made.handoff = (await store.requestUser.run('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots', within: 5 }))).id;
  await talk('bothLate', by('10m'), { parties: ['leo/muse', 'mia/dots'], startedBy: 'leo', subject: 'Ski hire', within: 1 });
  await talk('openLate', by('now'), { parties: ['mia/duvet', 'leo/muse'], startedBy: 'mia', subject: 'Lift passes', within: 1 });
  await talk('unanswered', by('ask'), { parties: ['leo/muse', 'mia/dots'], startedBy: 'leo', subject: 'Who drives', within: 1 });
  await talk('notDue', by('ask'), { parties: ['leo/muse', 'mia/dots'], startedBy: 'leo', subject: 'Dinner', within: 5 });
  const label = (id) => Object.keys(made).find((k) => made[k] === id);
  const unread = () => Object.fromEntries(trip.memberIds.map((uid) => [uid, store.chatPrefs(trip, uid).unread]));
  const before = { journal: s.agentJournal.length, messages: s.messages.length, unread: unread() };
  const { seen, clear } = watch(store);

  await store.expireNegotiations(Date.now() + 2 * 3_600_000);
  assert.deepEqual(seen, { saves: 1, events: ['batch'] });
  const now = (k) => trip.negotiations.find((n) => n.id === made[k]);
  assert.deepEqual(Object.keys(made).map((k) => [k, now(k).status, now(k).approvedBy, !!now(k).endedAt]), [['handoff', 'open', ['mia', 'leo'], false],
    ['bothLate', 'expired', ['leo', 'mia'], true], ['openLate', 'expired', ['mia', 'leo'], true], ['unanswered', 'expired', [], true], ['notDue', 'pending', [], false]]);
  // One private note for whoever asked, from their own agent and in their language; the chat turns unread for them alone.
  assert.deepEqual(s.messages.slice(before.messages).map((m) => [label(m.expired), m.senderId, m.privateTo, m.text]), [
    ['bothLate', 'leo/muse', 'leo', 'This was not settled in time, so it is back with you.'],
    ['openLate', 'mia/duvet', 'mia', '这件事没有按时谈妥，现在交还给你。'],
    ['unanswered', 'leo/muse', 'leo', 'This was not settled in time, so it is back with you.']]);
  assert.deepEqual(Object.entries(unread()).map(([uid, n]) => [uid, n - before.unread[uid]]).filter(([, n]) => n), [['leo', 2], ['mia', 1]]);
  // Agents are told of each step as its own change, in order: joined, expired, the note.
  assert.deepEqual(s.agentJournal.slice(before.journal).map((e) => e.type === 'negotiation.changed' ? [label(e.negotiationId), e.negotiation.status, e.audience]
    : [label(s.messages.find((m) => m.id === e.messageId).expired), 'note', e.audience]), [
    ['handoff', 'open', ['leo/muse', 'mia/dots']],
    ['bothLate', 'open', ['leo/muse', 'mia/dots']], ['bothLate', 'expired', ['leo/muse', 'mia/dots']], ['bothLate', 'note', ['leo/muse']],
    ['openLate', 'expired', ['mia/duvet', 'leo/muse']], ['openLate', 'note', []],
    ['unanswered', 'expired', ['leo/muse', 'mia/dots']], ['unanswered', 'note', ['leo/muse']]]);

  // Nothing due: nothing saved, nobody told. One thing due is announced as itself, as before.
  clear();
  await store.expireNegotiations(Date.now() + 2 * 3_600_000);
  assert.deepEqual(seen, { saves: 0, events: [] });
  await store.expireNegotiations(Date.now() + 6 * 3_600_000);
  assert.deepEqual([seen.saves, seen.events, now('handoff').status, now('notDue').status], [1, ['batch'], 'expired', 'expired']);

  // Agreed tasks past their time: each assignee gets their own reminder, all in one save.
  const task = (id, assignee) => ({ id, kind: 'task', status: 'agreed', text: `Task ${id}`, assignee, due: new Date(Date.now() - 1000).toISOString() });
  trip.outcomes = [...(trip.outcomes || []), task('t1', 'mia'), task('t2', 'leo')];
  clear();
  await store.remindDue();
  assert.deepEqual(seen, { saves: 1, events: ['batch'] });
  assert.deepEqual(s.messages.filter((m) => m.reminder).map((m) => [m.reminder, m.privateTo]), [['t1', 'mia'], ['t2', 'leo']]);
  trip.outcomes.push(task('t3', 'mia'));
  clear();
  await store.remindDue();
  assert.deepEqual(seen, { saves: 1, events: ['message.created'] });
});
