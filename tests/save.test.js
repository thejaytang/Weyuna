import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43) };

// A data folder that can stop taking saves and take them again: it is swapped for a plain file of the same name, which
// fails every write whoever runs the tests (a read-only folder would not stop root).
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-save-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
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
