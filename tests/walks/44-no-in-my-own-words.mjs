import { must } from './walk.mjs';

const monday = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(16, 30, 0, 0); return d; };
export default {
  n: 44, title: 'I say no in my own words under the card: no friend cheers, and no button is left that agrees to the time I refused without a word about it', home: ['zh', 'phone'], speaks: 'zh',
  async run({ visitor, step, word }) {
    const wrong = [];
    for (const no of ['周三不行，周四晚上七点吧', '不行，我去不了', '周三我加班', '周三晚上得带娃，没人接手']) await step(`I type “${no}”`, async () => {
      const { mia, quick, soon, leave } = await visitor({ time: monday() }), { page } = mia, yes = page.getByRole('button', { name: word('works'), exact: true }).filter({ visible: true });
      await mia.open('stall'); await mia.wake('周三五点以后', 'start'); await soon('No time comes for me', async () => await yes.count() > 0); await soon('The others do not say yes', async () => /都可以，就等你点头/.test(await mia.screen()));
      await mia.say(no); await quick(14);
      const lines = (await page.getByRole('article').allInnerTexts()).map((v) => v.replace(/\s+/g, ' ').trim()), after = lines.slice(lines.findLastIndex((v) => v.includes(no)) + 1).filter((v) => !v.includes('AI ·')), cheer = after.find((v) => /^\S+ (好呀|好嘞|好哒|好的|行呀|可以|没问题|没意见|👌)/.test(v));
      if (cheer) wrong.push(`after “${no}” comes: ${cheer}`);
      // What stands around a button, up to the smallest part that names a day: that is what one agrees to with it.
      const agreesTo = await yes.evaluateAll((all) => all.map((b) => { let e = b; while (e.parentElement && !/周[一二三四五六日]/.test(e.innerText)) e = e.parentElement; return e.innerText.replace(/\s+/g, ' '); }));
      const heard = /还在等你.*换个时间/.test(await mia.screen()) || after.some((v) => /哪天行|那下次|换个时间/.test(v)); // the card says that it waits, or a friend has understood
      if (agreesTo.some((v) => /周三/.test(v)) && !heard) wrong.push(`after “${no}” the only “${word('works')}” agrees to Wednesday, and nothing tells me so`);
      await leave();
    });
    must(!wrong.length, wrong.join('; '));
  },
};
