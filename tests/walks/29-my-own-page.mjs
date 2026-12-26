import { crc32, deflateSync } from 'node:zlib'; import { must } from './walk.mjs';

// A photograph twice as wide as high, blue in the middle and red at both sides, whose file says where it was taken.
const PLACE = 'taken at Hazel Lane 7', part = (name, data) => { const words = Buffer.concat([Buffer.from(name), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(words)); return Buffer.concat([size, words, sum]); };
const head = Buffer.from([0, 0, 1, 144, 0, 0, 0, 200, 8, 2, 0, 0, 0]), line = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 400 }, (_, x) => Buffer.from(x >= 100 && x < 300 ? [20, 60, 200] : [200, 30, 30]))]);
const photograph = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('tEXt', Buffer.from(`Comment\0${PLACE}`)), part('IDAT', deflateSync(Buffer.concat(Array(200).fill(line)))), part('IEND', Buffer.alloc(0))]);

export default {
  n: 29, title: 'My own page: my friends see my photograph and my new name, my language and the dark are mine alone, and I can go and come back with my file', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '我下个月要搬走了' : 'I move away next month', 30], ['ava', 'mia', lang === 'zh' ? '啊 这么快' : 'So soon', 29]] }),
  async run({ me, also, step, zh, word }) {
    const half = zh ? '我有点舍不得' : 'I will miss you', secret = zh ? /搬走|这么快|舍不得/ : /move away|So soon|miss you/, toAva = () => me.page.getByRole('button', { name: new RegExp(`^${word('ava')}( |$)`) }).first().click(), called = zh ? '米粒儿' : 'Mia B', page = async (key) => { await me.tab('aboutMe'); await me.page.getByRole('link', { name: key }).first().click(); await me.page.waitForTimeout(300); };
    const ava = await also('ava'); await ava.open('mia'); await ava.sees(zh ? '啊 这么快' : 'So soon');
    await step('I choose a photograph: Ava sees its middle beside what I wrote, and its file no longer says where it was taken', async () => {
      await page(word('mia')); const [chooser] = await Promise.all([me.page.waitForEvent('filechooser'), me.page.getByText(word('profilePhoto'), { exact: true }).click()]); await chooser.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: photograph });
      const face = ava.page.locator('img[src^="/api/people/mia/photo/"]').last(); await face.waitFor({ state: 'visible', timeout: 6000 }).catch(() => { throw new Error('Ava does not see my photograph'); });
      const { edges, file } = await face.evaluate(async (img) => { await img.decode(); const pen = Object.assign(document.createElement('canvas'), { width: 100, height: 100 }).getContext('2d'); pen.drawImage(img, 0, 0, 100, 100); return { edges: [4, 50, 95].map((x) => [...pen.getImageData(x, 50, 1, 1).data]), file: await (await fetch(img.src)).text() }; });
      must(edges.every(([r, , b]) => b > r), `It is not the middle of my photograph: ${JSON.stringify(edges)}`); must(!file.includes(PLACE), 'The file still says where it was taken');
    });
    await step('I give myself another name: it stands above our chat on Ava\'s phone', async () => { const field = me.field(word('calledName')).last(); await field.fill(called); await field.blur(); await ava.sees(called); });
    await step('I turn my app to the other language and dark: mine changes and stays so, Ava\'s does not', async () => {
      await page(word('languageAndLook')); await me.page.getByRole('radio', { name: zh ? 'English' : '简体中文' }).click(); me.lang = zh ? 'en' : 'zh'; await me.page.getByRole('radio', { name: me.word('dark') }).click(); await me.page.waitForTimeout(600); await me.page.reload();
      await me.page.getByRole('button', { name: new RegExp(`^${me.word('chats')}($|,)`) }).first().waitFor({ state: 'visible' }); const dark = (who) => who.page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).reduce((sum, v) => sum + Number(v), 0) < 200);
      must(await dark(me), 'After loading it is not dark any more'); must(!await dark(ava), "Ava's app is dark as well"); await ava.sees(zh ? '啊 这么快' : 'So soon'); await ava.page.getByRole('button', { name: word('agent'), exact: true }).last().waitFor({ state: 'visible' }).catch(() => { throw new Error("Ava's app speaks another language now"); });
    });
    await step('I begin a line, save my file and sign out: I am told first what I need to come back, and nothing of my chats stays here', async () => {
      await me.tab('chats'); await toAva(); await me.write(half); await me.home(); await page(me.word('privacy')); const [saved] = await Promise.all([me.page.waitForEvent('download'), me.page.getByRole('button', { name: me.word('signInFile'), exact: true }).click()]); me.file = await saved.path();
      await me.tap('signOut'); await me.sees(me.word('noWayBack')); await me.tap('signOut'); await me.page.getByText(word('chooseFile')).waitFor({ state: 'visible' }); // the door knows nobody, so it speaks the browser's language
      must(!secret.test(await me.page.content()), 'My chats are still in the page'); must(!secret.test(await me.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))), 'My chats are still stored in the browser');
    });
    await step('with the file I am back, with my name, my language, the dark and all my chats', async () => { const [chooser] = await Promise.all([me.page.waitForEvent('filechooser'), me.page.getByText(word('chooseFile')).click()]); await chooser.setFiles(me.file); await me.page.getByRole('button', { name: new RegExp(`^${me.word('chats')}($|,)`) }).first().waitFor({ state: 'visible' }).catch(() => { throw new Error('My app does not speak my language any more'); }); await toAva(); await me.sees(zh ? '啊 这么快' : 'So soon'); must((await ava.screen()).includes(called), 'Ava does not see my name any more'); });
  },
};
