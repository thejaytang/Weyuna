import { createHash } from 'node:crypto'; import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { must } from './walk.mjs';

// The files that older versions of Weyuna saved, each made by its own code (tests/fixtures/generate.mjs). What the server makes of them is tested in upgrade.test.js; here somebody looks at it.
const OLD = new URL('../fixtures/', import.meta.url), files = readdirSync(OLD).filter((f) => /^state-.*json$/.test(f));
/** Puts a saved file in the place of what the server has, with a key for everybody in it, and answers what it holds. */
export async function load({ me, server }, file) {
  await me.page.goto('about:blank'); await server.stop(); rmSync(join(server.dir, 'files'), { recursive: true, force: true });
  const state = JSON.parse(readFileSync(new URL(file, OLD))); for (const u of state.users) u.keyHash = createHash('sha256').update(`key-${u.id}`).digest('hex');
  writeFileSync(join(server.dir, 'weyuna-state.json'), JSON.stringify(state)); await server.start(); return state;
}
/** Somebody of that file comes in on this page. Answers what their page is drawn from. */
export async function comesIn({ me: { page }, server, context }, uid) {
  await page.goto(`${server.base}/api/health`); await page.evaluate((key) => { localStorage.clear(); localStorage.setItem('weyuna.key', key); }, `key-${uid}`); await context.clearCookies(); await page.goto(server.base); await page.getByRole('button', { name: /^(聊天|Chats)($|,)/ }).first().waitFor({ state: 'visible' }); return page.evaluate(() => fetch('/api/bootstrap').then((r) => r.json()));
}
export default {
  n: 35, title: 'What older versions saved opens: Ava and Mia find every chat with what was said last, and go on writing', home: ['zh', 'phone'],
  async run(stage) {
    const { me, server, step, zh } = stage, { page } = me;
    must(files.length > 4, `Only ${files.length} old files are there`);
    for (const file of files) await step(file, async () => {
      const state = await load(stage, file);
      const news = zh ? '老朋友们还在吗' : 'Old friends, still here?'; let trip;
      for (const uid of ['ava', 'mia']) {
        const { currentUserId } = await comesIn(stage, uid); must(currentUserId === uid, `${file}: ${uid} is not in, but ${currentUserId}`);
        // What has to be there is read from the old file itself, not from what the server has made of it.
        for (const c of state.conversations.filter((v) => v.memberIds.includes(uid))) {
          const last = state.messages.filter((m) => m.conversationId === c.id && m.text && !m.privateTo && !m.negotiationId && !m.system && !m.deleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1), words = last?.text.split(/@[\w/]+|\n/).at(-1).trim().slice(-12);
          await page.goto(`${server.base}/?open=${c.id}`); if (words) await page.waitForFunction((v) => document.body.innerText.replace(/\s+/g, ' ').includes(v), words, { timeout: 4000 }).catch(() => { throw new Error(`${file}: ${uid} opens "${c.title}" and does not read "${words}"`); });
          if (c.type === 'group' && c.memberIds.includes('mia')) trip = c;
        }
        if (uid === 'ava') { await page.goto(`${server.base}/?open=${trip.id}`); await page.waitForTimeout(500); me.lang = await page.evaluate(() => document.documentElement.lang.slice(0, 2)); await me.say(news); await page.waitForTimeout(500); // in the language that was chosen then
         }
      }
      must((await me.screen()).length > 0 && (await page.evaluate(() => fetch('/api/bootstrap').then((r) => r.json()))).messages.some((m) => m.text === news), `${file}: Mia does not get what Ava writes now`);
    });
  },
};
