import { must } from './walk.mjs';

const later = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 30, 0, 0); return d; };
export default {
  n: 46, title: 'The four steps of the guide, done exactly as they are written: on one phone, and with both side by side, each ends in what it says', home: ['zh', 'phone'], speaks: 'zh',
  async run({ visitor, step, word }) {
    for (const wide of [false, true]) {
      const { page, mia, ava, soon, quick, leave } = await visitor({ time: later(1, 10), wide }), on = wide ? 'both phones: ' : 'one phone: ';
      // The step as it stands there. On one phone it lies over the app, so it is read, remembered and closed.
      const read = async (n) => { if (wide) { const it = page.getByRole('main').getByRole('listitem').nth(n - 1); if (!/。/.test(await it.innerText())) await it.click(); return it.innerText(); } /* beside the phones one step is open at a time: I open the next by its title */ await page.getByRole('button', { name: '试什么' }).click(); const text = await page.getByRole('dialog').getByRole('listitem').nth(n - 1).innerText(); await page.getByRole('button', { name: '知道了' }).click(); return text; };
      const toPhone = async (whose) => { if (!wide) await page.getByRole('button', { name: whose, exact: true }).click(); await quick(1); };
      let text; const says = (v) => text.includes(v), row = async (who, name) => { await who.home(); await quick(0.5); await who.page.getByRole('button', { name: new RegExp(`^${name}( |$)`) }).first().tap(); await quick(1); };
      // I press what the step names, and nothing else; and what it gives me to write, I write.
      const press = async (who, name, as = name, which = -1) => { if (!says(name)) return; const it = as instanceof RegExp ? who.page.getByRole('button', { name: as }).or(who.page.getByRole('link', { name: as })) : who.page.getByRole('button', { name: as, exact: true }); await soon(`“${name}” is nowhere to be pressed`, async () => (await it.filter({ visible: true }).count()) > 0); await quick(0.5); who.taps += 1; await it.filter({ visible: true }).nth(which).tap(); await quick(1); };
      const toWrite = () => /(?:比如|发出去一?句|发一句|写一?句|写上)“([^”]+)”/.exec(text)?.[1], stands = async (who) => (await who.screen()).replace(/\s+/g, ' ').slice(-110), ends = (what, who, done) => soon(what, done).catch(async (error) => { throw new Error(`${error.message}. There stands: … ${await stands(who)}`); });
      const goal = async (who, uid) => { const words = toWrite(), box = who.field(word('forAgent', { name: uid })); if (words) await box.fill(words); await quick(1); await press(who, '开始'); };

      // On one phone a line of the page's says who I am, until a chat is open for the first time.
      const line = async (there, when) => must(await page.getByText('演示：你是米粒，朋友都是替身。').isVisible() === (there && !wide), `${when} the line that says who I am is ${there ? 'not ' : ''}there`);

      await step(`${on}1, three find a time`, async () => { await line(true, 'At first'); text = await read(1); await row(mia, '摆摊小分队'); await line(false, 'In a chat'); await press(mia, 'AI', word('agent')); await goal(mia, 'dots'); await press(mia, '可以'); await ends('It is not agreed', mia, async () => /说好了：你、阿乐、苏苏/.test(await mia.screen())); });
      await step(`${on}2, I ask them all`, async () => { text = await read(2); const words = toWrite(); must(words, 'It does not say what to ask'); await mia.field().fill(words); if (/发出去|“发送”/.test(text)) await mia.tap('send'); await quick(1); if (wide) await soon('Nobody answers', async () => (await mia.screen()).split(words).at(-1).includes('阿乐')); /* on one phone I am as quick as the first friend: dots asks him too, or he writes something it does not see */ await press(mia, 'AI', word('agent')); await press(mia, '点第一个时间', /今晚|明天|中午/, 0); await press(mia, '点一个时间', /今晚|明天|中午/, wide ? -1 : 0); // where it does not say which, I take the first on one phone and the last beside each other
        await ends('The answers are not all there', mia, async () => { const show = mia.page.getByRole('button', { name: '给它看', exact: true }).filter({ visible: true }); if (says('给它看') && await show.count()) await press(mia, '给它看'); const now = await mia.screen(), end = now.lastIndexOf('发给大家'), last = now.slice(now.lastIndexOf(words, end), end); /* the list itself, not what is spoken of it */ return end > 0 && /先给你看/.test(last) && ['阿乐', '苏苏', '小雅'].every((v) => new RegExp(`${v}[：:]`).test(last)) && !/还没说/.test(last); }); });
      await step(`${on}3, a friend asks me`, async () => { text = await read(3); await row(mia, '小雅'); await press(mia, 'AI', word('agent')); await press(mia, '帮我想想怎么回'); const draft = await ends('Nothing stands in my box', mia, async () => (await mia.field().isVisible().catch(() => false)) && mia.field().inputValue()); await mia.tap('send'); await toPhone('小雅'); await row(ava, '米粒'); await ends('Ava does not have it', ava, async () => (await ava.screen()).includes(draft.trim().split(/\s+/).at(-1))); });
      await step(`${on}4, Ava connects an agent of her own`, async () => {
        text = await read(4); await toPhone('小雅'); await row(ava, '周末滑雪'); await press(ava, 'AI', word('agent')); await press(ava, 'Duet', /^Duet/); await press(ava, 'Add', /Add$/); await press(ava, 'Connect', /Connect$/); await press(ava, '让它看'); await goal(ava, 'duet');
        await ends('Mia is not the only one missing', ava, async () => { const now = await ava.screen(); return /米粒还没回/.test(now) && !/(阿乐|苏苏)[^ ]*还没回/.test(now); });
        await toPhone('米粒'); await row(mia, '周末滑雪'); const mine = '我带零食 七点出发'; await mia.say(mine); await toPhone('小雅'); await ends('What Mia answers does not come into the list', ava, async () => { const now = await ava.screen(); return /先给你看/.test(now) && /米粒：[^ ]*(零食|七点)/.test(now); });
      });
      await step(`${on}the guide says of each step that it is done, until I start over`, async () => {
        await toPhone('米粒'); await line(false, 'Back at the chats'); for (const n of [1, 2, 3, 4]) must(/^✓?[^。]*这件已经办好了/.test((await read(n)).replace(/\s+/g, '')), `Step ${n} does not say that it is done`);
        if (!wide) await page.getByRole('button', { name: '试什么' }).click(); await page.getByRole(wide ? 'main' : 'dialog').getByRole('button', { name: '从头再来', exact: true }).click(); await page.waitForTimeout(2500); await quick(1);
        await line(true, 'Started over'); for (const n of [1, 2, 3, 4]) must(!(await read(n)).includes('已经办好了'), `Step ${n} is done before it began`);
      });
      await leave();
    }
  },
};
