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

// Whose the photographs are, as CREDITS.md has it: | `mia.jpg` | [title](address) | author |. Their licence asks for the names: a row under 我 > 语言和外观 opens them, and nothing on the page speaks of it.
const credit = `头像和聊天里的照片是 Flickr 上的真照片（CC BY 2.0，裁剪过），作者：${[...(await readFile(join(root, 'public/assets/people/CREDITS.md'), 'utf8')).matchAll(/^\| `.*?` \| \[(.*?)\]\((.*?)\) \| (.*?) \|$/gm)]
  .map(([, title, link, author]) => `<a href="${link}" title="${title.replaceAll('"', '&quot;')}" target="_blank" rel="noopener">${author}</a>`).join('、')}。`;

// The app: its code as it is, asking the page around it instead of a browser and a network.
await build({
  entryPoints: [join(root, 'public/app.js')], outfile: join(out, 'app.js'), bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', inject: [join(here, 'shims/inject.js')], logLevel: 'warning', legalComments: 'none',
});
await writeFile(join(out, 'app.js'), swap(await readFile(join(out, 'app.js'), 'utf8'), [
  ['"/assets/', '"assets/'],
  ['/^\\/(assets|api\\/messages)\\//', '/^(assets|\\/(assets|api\\/messages))\\//', 1], // servedUrl: the photographs in the chats, as below
  ['if (!memberIds.length) await openInvite(conversationById(id));', '', 1], // a link to a group of one, which nobody could open
  ['麦克风需要安全地址：HTTPS，或本机的 localhost。', '这个演示页里用不了麦克风，所以不能通话和录音。', 1],
  ['${standalone() ? "" : ', '${standalone() ? `<div class="cells"><button class="cell" type="button" data-photographers>${cell("照片作者")}</button></div>` : ', 1], // here the app always counts as installed
  ['if (event.target.closest("[data-demo-guide]"))', `if (event.target.closest("[data-photographers]")) return openDialog(${JSON.stringify(`<h2>照片作者</h2><p>${credit}</p>`)});\n      if (event.target.closest("[data-demo-guide]"))`, 1],
]));
const boot = await transform(await readFile(join(here, 'shims/boot.js'), 'utf8'), { format: 'iife', charset: 'utf8' });
const theme = await transform(await readFile(join(root, 'public/theme.js'), 'utf8'), { define: { localStorage: 'WY.localStorage', matchMedia: 'WY.matchMedia' }, charset: 'utf8' });
await writeFile(join(out, 'boot.js'), boot.code + theme.code);
await writeFile(join(out, 'styles.css'), `${await readFile(join(root, 'public/styles.css'), 'utf8')}
/* Not on this page: a link nobody could open, a file for a server that ends with the page, and what the page itself has (its phones, its steps, starting over). */
[data-invite-friend], [data-menu-action="invite"], [data-bring-friends], [data-details-action="invite"], .cells:has(> :is([data-other-device], [data-save-key], [href="#me/demo"])), .cells:has(> [data-save-key]) + .cells-note { display: none; }
.dialog-content a[href*="flickr.com"] { color: inherit; } /* the photographers, see above */
`);
await writeFile(join(out, 'app.html'), swap(await readFile(join(root, 'public/index.html'), 'utf8'), [
  ['    <link rel="manifest" href="/manifest.webmanifest" />\n', '', 1], ['    <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />\n', '', 1],
  ['<html lang="en">', '<html lang="zh-CN">', 1],
  ['href="/assets/', 'href="assets/'], ['src="/assets/', 'src="assets/'],
  ['href="/styles.css?v=apps1"', 'href="styles.css"', 1], ['<script src="/theme.js"></script>', '<script src="boot.js"></script>', 1],
  ['<script type="module" src="/app.js?v=apps1"></script>', '<script src="app.js"></script>', 1],
]));
await mkdir(join(out, 'assets'));
for (const name of ['mark.svg', 'icon-192.png', 'people']) await cp(join(root, 'public/assets', name), join(out, 'assets', name), { recursive: true });
await writeFile(join(out, 'server.js'), swap(await readFile(join(out, 'server.js'), 'utf8'), [['/assets/people/', 'assets/people/', 1]]));
// The steps are written once. In the sheet they all stand open; beside the phones one at a time does, or they run past the first screen.
// Each has the sentence it says once it is done (tick in outer.js).
const steps = (await readFile(join(here, 'steps.html'), 'utf8')).trim().replaceAll('</li>', '<span class="done">这件已经办好了，想再来一遍就点“从头再来”。</span></li>');
const folded = steps.replace(/<li><b>(.*?)<\/b>(.*?)<\/li>/g, '<li><details name="step"><summary>$1</summary>$2</details></li>').replace('<details ', '<details open ');
const [head, body] = swap(await readFile(join(here, 'outer.html'), 'utf8'), [['<!--STEPS, ONE OPEN-->', folded, 1], ['<!--STEPS-->', steps, 1]]).split('<body>');
// A name in quotes, as that of a button, is not torn at the end of a line.
await writeFile(join(out, 'index.html'), `${head}<body>${body.replace(/“[^”<>]{1,9}”/g, '<span class="whole">$&</span>')}`);
