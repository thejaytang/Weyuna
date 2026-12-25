import { must } from './walk.mjs';

// The friends of the demo answer from a script, and whoever opens the page does not know which words it is waiting for. So here I talk as one talks among friends:
// what I say of a day is an answer only if it says that I can, small talk is small talk, and what is agreed stays agreed until I open the card.
// In Chinese on the page the owner shares, whose clock is pushed; in English in the app's own demo, in real time, so with fewer lines and without Ava's phone.
const thursday = () => { const d = new Date(); d.setDate(d.getDate() + (4 - d.getDay() + 7) % 7); d.setHours(16, 30, 0, 0); return d; }; // two days before a Saturday that is not yet the stall's
const NOTHING = { zh: [['周日我要去爬山'], ['我周日要加班'], ['周六几点集合呀'], ['周四约了牙医', '周三那家店关门', '周五晚上有球赛'], ['周六会下雨吗', '我妈周日过来', '明天见']], en: [["I'm hiking on Sunday", 'what time do we meet on Saturday?']] };
const FREE = { zh: ['周四下班后可以', '只有周四有空', '周四或者周五都行', '我周四晚上没事'], en: ['Thursday after work is fine', 'Thursday or Friday'] };
const CHAT = { zh: [['今天好冷啊', /^是啊$/], ['蜡烛真好看'], ['今天好累']], en: [["it's so cold today", /^it really is$/i]] };

export default {
  n: 49, title: 'I talk in the group as one talks among friends: only a day on which I can brings a card, small talk moves none, and what is agreed stays; and what is asked of Ava waits for her', home: ['zh', 'phone'], clock: 15, days: [4],
  evening: () => ({ demo: true }),
  async run({ me, server, visitor, step, lang, zh, word }) {
    const wrong = [], cheer = zh ? /^(好呀|好嘞|行呀|行|可以|👌)$/ : /^(ok!|great|sure!?|cool|👌)$/i, at = (d) => (zh ? `周${'日一二三四五六'[d]}` : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]);
    // Where I talk: a page of my own each time. `wait` lets seconds pass there.
    const group = async () => {
      let who = me, wait = (s) => me.page.waitForTimeout(s * 1000), leave = async () => { must(await me.page.evaluate(async () => (await fetch('/api/demo/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).ok), 'The demo does not go back to its beginning'); };
      if (zh) { const v = await visitor({ time: thursday() }); who = v.mia; wait = v.quick; leave = v.leave; } else { await me.page.goto(server.base); await me.page.waitForTimeout(900); const go = me.page.getByRole('dialog').getByRole('button', { name: word('go') }).first(); if (await go.isVisible()) await go.click(); }
      await who.open('stall');
      const { page } = who, yes = page.getByRole('button', { name: word('works'), exact: true }).filter({ visible: true }), lines = async () => (await page.getByRole('article').allInnerTexts()).map((v) => v.replace(/\s+/g, ' ').trim());
      const until = async (what, done, most = 20) => { for (let s = 0; s < most; s += 1) { if (await done()) return true; await wait(1); } throw new Error(what); };
      // What friends wrote after a line of mine, in their own names.
      const answers = async (mine) => { const all = await lines(); return all.slice(all.findLastIndex((v) => v.includes(mine)) + 1).filter((v) => !v.includes('AI ·')).map((v) => v.replace(/^\S+ /, '')); };
      const card = async () => (await lines()).findLast((v) => v.includes('AI ·') && /\d{1,2}:\d{2}/.test(v)) ?? '';
      return { who, wait, leave, yes, until, answers, card };
    };

    await step('the question stands open, and I say something about a day that is no answer: no card, and nobody can as well', async () => {
      for (const said of NOTHING[lang]) { const { who, wait, leave, yes, answers, card } = await group(); for (const line of said) { await who.say(line); await wait(zh ? 14 : 9); const came = await yes.count() ? await card() : '', also = (await answers(line)).find((v) => /^(我也可以|me too)/i.test(v)); if (came || also) { wrong.push(`“${line}” brings ${came ? `the card ${came}` : `“${also}”`}`); break; } } await leave(); }
    });
    await step('I say on which day I can, in words of my own: that day comes as a card', async () => {
      for (const line of FREE[lang]) { const { who, leave, yes, until, card } = await group(); await who.say(line); const came = await until('', async () => await yes.count() > 0).catch(() => false); if (!came) wrong.push(`“${line}” brings no card`); else if (!(await card()).includes(`${at(4)} `)) wrong.push(`“${line}” brings ${await card()}`); await leave(); }
    });
    const { who, wait, leave, yes, until, answers, card } = await group();
    await step('under a card that waits for me small talk is small talk, and for another day a friend says where to tap', async () => {
      await who.say(zh ? '周三晚上可以' : 'Wednesday evening is fine'); await until('No card comes for Wednesday', async () => await yes.count() > 0); await wait(3); let first = (await card()).match(/\S+ \d{1,2}:\d{2}/)?.[0]; must(first?.startsWith(at(3)), `The card is for ${first}`);
      for (const [line, back] of CHAT[lang]) { await who.say(line); await wait(zh ? 28 : 14); const now = (await card()).match(/\S+ \d{1,2}:\d{2}/)?.[0]; if (now !== first) { wrong.push(`“${line}” moves the card from ${first} to ${now}`); first = now; } if (back && !(await answers(line)).some((v) => back.test(v))) wrong.push(`to “${line}” they say ${(await answers(line)).join(', ') || 'nothing'}`); }
      const line = zh ? '改到周六吧' : "let's move it to Saturday"; await who.say(line); await wait(zh ? 20 : 12); const now = (await card()).match(/\S+ \d{1,2}:\d{2}/)?.[0]; if (now !== first) wrong.push(`“${line}” changes the card to ${now} without a tap`); if (!(await answers(line)).some((v) => (zh ? /点下.*换个时间/ : /tap .*Another time/i).test(v))) wrong.push(`to “${line}” nobody says where to tap: ${(await answers(line)).join(', ') || 'nothing'}`);
    });
    await step('it is agreed, and I write another day: nobody cheers, the card stays, and a friend says how it is changed', async () => {
      await until('The others do not say yes', async () => new RegExp(zh ? '都可以，就等你点头|还在等你' : 'waiting for you', 'i').test(await card()), 30); await yes.last().click(); await until('It is not agreed', async () => (await card()).includes(word('agreed'))); const agreed = await card();
      for (const line of zh ? ['改到周日吧', '能不能改到周五呀'] : ["let's move it to Sunday"]) { await who.say(line); await wait(zh ? 20 : 12); const said = await answers(line), ruled = said.find((v) => cheer.test(v)); if (ruled) wrong.push(`“${line}” gets “${ruled}”, and the card stays as it was`); if (!said.some((v) => (zh ? /点开卡片.*换个时间/ : /open the card.*Another time/i).test(v))) wrong.push(`to “${line}” nobody says how it is changed: ${said.join(', ') || 'nothing'}`); if (await card() !== agreed) wrong.push(`“${line}” changes what was agreed to ${await card()}`); }
      await leave();
    });
    // What is asked of Ava is hers to answer, and I hold her phone.
    if (zh) for (const wide of [true, false]) await step(`${wide ? 'both phones' : 'one phone'}: my agent needs Ava's yes, and her phone goes on asking until she answers`, async () => {
      const { page, mia, ava, quick, soon, leave: close } = await visitor({ time: thursday(), wide }), ski = async (phone) => { await phone.page.getByRole('button', { name: /^周末滑雪( |$)/ }).first().tap(); await quick(1); }, asks = ava.page.getByRole('button', { name: '让它看', exact: true }).filter({ visible: true });
      await ski(mia); await mia.tap('agent'); await quick(1); await mia.page.getByRole('button', { name: '问小雅', exact: true }).last().tap(); await quick(1); if (!wide) await page.getByRole('button', { name: '小雅', exact: true }).click();
      await ski(ava); await soon('Nobody asks Ava', async () => await asks.count() > 0, 5); for (const after of [10, 30]) { await quick(after); if (!await asks.count()) { wrong.push(`Ava is not asked any more after ${after} seconds, and has not answered`); break; } }
      if (await asks.count()) { await ava.page.getByRole('button', { name: '不要', exact: true }).last().tap(); await quick(2); if (await asks.count()) wrong.push('Ava says no and is still asked'); if (!/你没让 dots 看这里，米粒看得到/.test(await ava.screen())) wrong.push('Ava does not read that Mia can see it'); if (!wide) await page.getByRole('button', { name: '米粒', exact: true }).click(); await quick(2); if (!/小雅没让 dots 看/.test(await mia.screen())) wrong.push('Mia does not read that Ava said no'); if (/dots 进来了/.test(await mia.screen())) wrong.push('My agent is in, though Ava said no'); }
      await close();
    });
    must(!wrong.length, wrong.join('; '));
  },
};
