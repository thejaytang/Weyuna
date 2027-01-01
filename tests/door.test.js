import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, meet } from './world.js';
import { createApp } from '../server.js';

const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.from('on the hill')]);

test('the door: a link says whose chat it is and nothing of anybody\'s agent, shows their faces to whoever holds it and nobody else, and lets no second person in under a name that is there', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-door-'));
  const server = await createApp({ store: new Store({ demoReplies: false, dataFile: join(dir, 'state.json') }) }), { store } = server;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await rm(dir, { recursive: true, force: true, maxRetries: 9 }); });
  const stranger = (path, method = 'GET', body) => fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method, body: body && JSON.stringify(body) });
  const as = (uid, work) => store.requestUser.run(uid, work), link = async (uid, chat) => (await as(uid, () => store.createInvite(chat))).token;
  const door = async (token) => (await stranger(`/invites/${token}`)).json();
  const [group, mine, hers] = [await link('ava', 'chat-studio'), await link('ava', null), await link('mia', null)];

  await as('mia', () => store.setPhoto(jpeg));
  await meet(store, 'mia/dots', 'chat-studio'); // it has written there
  const { by, chat } = await door(group), [face] = chat.faces.filter((f) => f.picture.startsWith('/api/'));
  assert.deepEqual([by.name, chat.title, chat.people, chat.faces.length], ['Ava Chen', 'Product Studio', 5, 5]);
  assert.deepEqual([Object.keys(chat), /Mia|dots|agent/i.test(JSON.stringify({ by, chat }))], [['title', 'avatar', 'color', 'people', 'faces'], false]);
  // Whoever is only at the door learns nobody's username and nobody's ID.
  assert.doesNotMatch(JSON.stringify({ by, chat }).replaceAll(group, ''), /avachen|mialaurent|noahw|"(ava|mia|noah|nina|leo)"/);

  const seen = await stranger(face.picture.slice(4)), id = face.picture.split('/').at(-1);
  assert.deepEqual([seen.status, seen.headers.get('content-type'), Buffer.from(await seen.arrayBuffer())], [200, 'image/jpeg', jpeg]);
  assert.equal((await door(hers)).by.picture, `/api/invites/${hers}/photo/${id}`);
  // Not by a link that leads elsewhere, not without one, not by the address her friends have.
  for (const path of [`/invites/${mine}/photo/${id}`, `/invites/nothing/photo/${id}`]) assert.equal((await stranger(path)).status, 404);
  assert.equal((await stranger(`/people/mia/photo/${id}`)).status, 401);

  // Most likely it is the same person on a second device, who would stand in the chat beside themselves.
  const before = store.state.users.length, comes = (name) => stranger(`/invites/${group}/accept`, 'POST', { name });
  assert.equal((await comes('Kim')).status, 200);
  assert.deepEqual([(await comes(' kim ')).status, (await comes('MIA laurent')).status, store.state.users.length], [409, 409, before + 1]);
  // Nor beside a name that looks the same, or with one that nobody sees.
  for (const [name, status] of [['Mia  Laurent', 409], ['Mia\u00a0Laurent', 409], ['Mia\u200b Laurent', 409], ['\u200b', 400], ['\u2800', 400]]) assert.equal((await comes(name)).status, status, JSON.stringify(name));

  store.state.invites.find((v) => v.conversationId).expiresAt = new Date(0).toISOString();
  assert.deepEqual([(await stranger(`/invites/${group}`)).status, (await stranger(face.picture.slice(4))).status], [404, 404]);
});
