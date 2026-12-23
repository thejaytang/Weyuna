import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// The server as a person starts it. Resolves once it says where it is; `stop` ends it as Ctrl-C does.
async function start(t, dir, port, args = [], env = {}) {
  const child = spawn(process.execPath, ['server.js', ...args], { cwd: root, env: { ...process.env, LC_ALL: 'zh_CN.UTF-8', PORT: port, WEYUNA_DATA_DIR: dir, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  let said = '';
  for await (const part of child.stdout) if (/sign-in|合上盖子/.test(said += part)) break;
  return { said, stop: () => { child.kill('SIGINT'); return once(child, 'exit'); } };
}

// A folder of its own, a port nobody has, and the way to sign in there.
async function place(t) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-start-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const free = createServer().listen(0, '127.0.0.1');
  await once(free, 'listening');
  const { port } = free.address();
  free.close();
  return { dir, port, login: async (body) => (await fetch(`http://127.0.0.1:${port}/api/login`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })).status };
}

test('npm start prints a link for whoever comes first, and once somebody is there one for that person; there are no sign-in files', async (t) => {
  const { dir, port, login } = await place(t), linkIn = (said, before) => said.match(new RegExp(`${before} http://127\\.0\\.0\\.1:${port}/\\?device=([\\w-]{22})\n`))?.[1];
  let server = await start(t, dir, port);
  const link = linkIn(server.said, '打开这个链接，第一个进来：');
  assert.equal(await login({ link, name: '小周' }), 200);
  await server.stop();
  server = await start(t, dir, port);
  assert.deepEqual([await login({ link: linkIn(server.said, '换了手机，十分钟内用这个进来（小周）；过了就重开一次。') }), await login({ link })], [200, 404]);
  await server.stop();
  assert.deepEqual((await readdir(dir)).filter((name) => name.endsWith('.key')), []);
});

test('where the server listens to the whole network, the printed link has an address that opens', async (t) => {
  for (const [args, env] of [[[], { HOST: '0.0.0.0' }], [['--phone'], {}]]) {
    const { dir, port } = await place(t), server = await start(t, dir, port, args, env), links = server.said.match(/http:\S+\?device=\S+/g);
    assert.ok(links.length && !/0\.0\.0\.0|as Mia/.test(server.said), server.said);
    for (const link of links) assert.deepEqual(await (await fetch(link.replace('?device=', 'api/devices/link/'))).json(), { first: true });
    await server.stop();
  }
});

test('a sign-in file still signs in after the server was started again', async (t) => {
  const { dir, port, login } = await place(t), signIn = (key) => login({ key });

  let server = await start(t, dir, port, ['--friends']);
  const key = await readFile(join(dir, `mia-${port}.key`), 'utf8');
  assert.equal(await signIn(key), 200);
  await server.stop();
  server = await start(t, dir, port, ['--friends']);
  assert.deepEqual([await readFile(join(dir, `mia-${port}.key`), 'utf8') === key, await signIn(key)], [true, 200]);
  await server.stop();
  // Whoever deletes a file gets a new key.
  await rm(join(dir, `mia-${port}.key`));
  server = await start(t, dir, port, ['--friends']);
  assert.equal(await signIn(key), 401);
  await server.stop();
});
