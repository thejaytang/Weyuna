import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// The server as a person starts it. Resolves once it says where it is; `stop` ends it as Ctrl-C does.
async function start(t, dir, port, ...args) {
  const child = spawn(process.execPath, ['server.js', ...args], { cwd: root, env: { ...process.env, PORT: port, WEYUNA_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  let said = '';
  for await (const part of child.stdout) if (/sign-in/.test(said += part)) break;
  return { said, stop: () => { child.kill('SIGINT'); return once(child, 'exit'); } };
}

test('a sign-in file still signs in after the server was started again', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-start-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const free = createServer().listen(0, '127.0.0.1');
  await once(free, 'listening');
  const { port } = free.address();
  free.close();
  const signIn = async (key) => (await fetch(`http://127.0.0.1:${port}/api/login`, { method: 'POST', body: JSON.stringify({ key }), headers: { 'content-type': 'application/json' } })).status;

  let server = await start(t, dir, port);
  const key = await readFile(join(dir, `mia-${port}.key`), 'utf8');
  assert.equal(await signIn(key), 200);
  await server.stop();
  server = await start(t, dir, port);
  assert.deepEqual([await readFile(join(dir, `mia-${port}.key`), 'utf8') === key, await signIn(key)], [true, 200]);
  await server.stop();
  // Whoever deletes a file gets a new key.
  await rm(join(dir, `mia-${port}.key`));
  server = await start(t, dir, port);
  assert.equal(await signIn(key), 401);
  await server.stop();
});
