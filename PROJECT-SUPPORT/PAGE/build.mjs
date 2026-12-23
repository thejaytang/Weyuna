// node build.mjs [checkout] [out]: the real app as a page without a server (index.html, app.html and what they load). See README.md.
import { build, transform } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(process.argv[2] ?? join(here, '../..')), out = resolve(process.argv[3] ?? join(here, 'out'));
const node = join(here, 'shims/node.js'), swap = (text, pairs) => {
  for (const [from, to, times] of pairs) {
    const n = text.split(from).length - 1;
    if (times ? n !== times : !n) throw new Error(`${n} times, not ${times ?? 'any'}: ${from}`);
    text = text.replaceAll(from, to);
  }
  return text;
};
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

// The server: its code as it is, with shims for Node.js. Async functions become promises, so that a request keeps its person.
await build({
  entryPoints: [join(here, 'outer.js')], outfile: join(out, 'server.js'), bundle: true, format: 'iife', target: 'es2022', supported: { 'async-await': false, 'async-generator': false, 'for-await': false },
  charset: 'utf8', inject: [join(here, 'shims/node-globals.js')], legalComments: 'none', logLevel: 'warning', define: { 'import.meta.url': '"file:///server.js"' },
  plugins: [{
    name: 'weyuna',
    setup(b) {
      b.onResolve({ filter: /^node:/ }, () => ({ path: node }));
      b.onResolve({ filter: /^weyuna\// }, ({ path }) => ({ path: join(root, path.slice(7)) }));
      b.onLoad({ filter: /\/server\.js$/ }, async ({ path }) => ({ contents: (await readFile(path, 'utf8')).split('\nconst isMain = ')[0], loader: 'js' }));
    },
  }],
});

// The app: its code as it is, asking the page around it instead of a browser and a network.
await build({
  entryPoints: [join(root, 'public/app.js')], outfile: join(out, 'app.js'), bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', inject: [join(here, 'shims/inject.js')], logLevel: 'warning', legalComments: 'none',
});
await writeFile(join(out, 'app.js'), swap(await readFile(join(out, 'app.js'), 'utf8'), [
  ['"/assets/', '"assets/'],
  ['/^\\/(assets|api\\/messages)\\//', '/^(assets|\\/(assets|api\\/messages))\\//', 1], // servedUrl: the photographs in the chats, as below
  ['麦克风需要安全地址：HTTPS，或本机的 localhost。', '这个演示页里用不了麦克风，所以不能通话和录音。', 1],
  ...['在 ChatGPT、Claude 或 Muse 里用这个地址添加一个连接器。', '在电脑的终端里运行其中一条，再到浏览器里点“允许”。'].map((v) => [v, '演示页里接不了你自己的 Agent，要先在你的电脑上运行 Weyuna。', 1]),
]));
const boot = await transform(await readFile(join(here, 'shims/boot.js'), 'utf8'), { format: 'iife', charset: 'utf8' });
const theme = await transform(await readFile(join(root, 'public/theme.js'), 'utf8'), { define: { localStorage: 'WY.localStorage', matchMedia: 'WY.matchMedia' }, charset: 'utf8' });
await writeFile(join(out, 'boot.js'), boot.code + theme.code);
await writeFile(join(out, 'styles.css'), `${await readFile(join(root, 'public/styles.css'), 'utf8')}
/* Not on this page: an invitation nobody could open, an address no agent could reach, and what the page itself has (its phones, its steps, starting over). */
[data-invite-friend], [data-menu-action="invite"], .settings-section:has([data-demo-guide]),
.connect-way, .connect-way ~ .dialog-subtitle, #bind-agent-form, [data-agent-action="rotate"] { display: none; }
`);
await writeFile(join(out, 'app.html'), swap(await readFile(join(root, 'public/index.html'), 'utf8'), [
  ['    <link rel="manifest" href="/manifest.webmanifest" />\n', '', 1], ['    <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />\n', '', 1],
  ['<html lang="en">', '<html lang="zh-CN">', 1], ['Opening your chats...', '正在打开你的聊天…', 1],
  ['href="/assets/', 'href="assets/'], ['src="/assets/', 'src="assets/'],
  ['href="/styles.css?v=apps1"', 'href="styles.css"', 1], ['<script src="/theme.js"></script>', '<script src="boot.js"></script>', 1],
  ['<script type="module" src="/app.js?v=apps1"></script>', '<script src="app.js"></script>', 1],
]));
await mkdir(join(out, 'assets'));
for (const name of ['mark.svg', 'icon-192.png', 'people']) await cp(join(root, 'public/assets', name), join(out, 'assets', name), { recursive: true });
await writeFile(join(out, 'server.js'), swap(await readFile(join(out, 'server.js'), 'utf8'), [['/assets/people/', 'assets/people/', 1]]));
// Whose the photographs are, as CREDITS.md has it: | `mia.jpg` | [title](address) | author |
const authors = [...(await readFile(join(root, 'public/assets/people/CREDITS.md'), 'utf8')).matchAll(/^\| `.*?` \| \[(.*?)\]\((.*?)\) \| (.*?) \|$/gm)]
  .map(([, title, link, author]) => `<a href="${link}" title="${title.replaceAll('"', '&quot;')}" target="_blank" rel="noopener">${author}</a>`).join('、');
await writeFile(join(out, 'index.html'), swap(await readFile(join(here, 'outer.html'), 'utf8'), [['<!--STEPS-->', (await readFile(join(here, 'steps.html'), 'utf8')).trim()], ['<!--AUTHORS-->', authors, 2]]));
