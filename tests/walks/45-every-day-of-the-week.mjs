import { must } from './walk.mjs';

const DAYS = '日一二三四五六', HOUR = 36e5, hours = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
// Every day with an hour that a text names, as whoever reads it at `now` takes it: a date as it stands, today, tomorrow, and a weekday as the next one with that name; on that day itself it is today.
function named(text, now) {
  const at = (days, h, m) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.getTime(); }, out = [];
  for (const [all, month, date, word, day, part, h, m, half] of text.matchAll(/(?:(\d{1,2})月(\d{1,2})[日号]\s*(?:周.)?|(今天|明天|后天)|周([一二三四五六日]))\s*(早上|上午|中午|下午|晚上)?\s*(\d{1,2}|十[一二]?|[一二两三四五六七八九])(?::(\d{2})|点(半)?)/g)) {
    let hour = hours[h] ?? Number(h); if (hour < 12 && (/下午|晚上/.test(part) || (!part && hour && hour < 8 && !m))) hour += 12; /* 五点 alone is five in the afternoon */ const minute = half ? 30 : Number(m ?? 0);
    if (month) { const d = new Date(now); d.setMonth(month - 1, date); d.setHours(hour, minute, 0, 0); if (d.getTime() < now - 180 * 24 * HOUR) d.setFullYear(d.getFullYear() + 1); out.push([all, d.getTime()]); } else out.push([all, at(word ? ['今天', '明天', '后天'].indexOf(word) : (DAYS.indexOf(day) - new Date(now).getDay() + 7) % 7, hour, minute)]);
  }
  return out;
}

export default {
  n: 45, title: 'The demo opened on each day of the week, at half past four: no card and no line for my box names an hour that is over, or a day after the Saturday it is meant to come before', home: ['zh', 'phone'], speaks: 'zh',
  async run({ visitor, step, word }) {
    const wrong = [];
    for (let day = 0; day < 7; day += 1) {
      const time = new Date(); time.setDate(time.getDate() + day); time.setHours(16, 30, 0, 0); const today = `周${DAYS[time.getDay()]}`;
      await step(today, async () => {
        const { mia, page, soon, now, leave } = await visitor({ time }), box = mia.field(word('forAgent', { name: 'dots' })), problem = (v) => wrong.push(`${today}: ${v}`);
        await mia.open('stall'); const stall = named((/摊位批下来[^\n]*/.exec(await mia.screen())?.[0] ?? '').replace(/([日号]) ?(周六)?.*/, '$1 23:59'), await now())[0]?.[1] ?? time.getTime() + ((6 - time.getDay() + 7) % 7 || 7) * 24 * HOUR + 7 * HOUR; // the date they name, else the next Saturday, to its end
        await mia.tap('agent'); if (!await box.inputValue()) { await page.getByRole('button', { name: '试什么' }).click(); const example = /比如“([^”]+)”/.exec(await page.getByRole('dialog').getByRole('listitem').first().innerText())?.[1]; must(example, 'The box is empty, and the guide does not say what to write'); await page.getByRole('button', { name: '知道了' }).click(); await box.fill(example); }
        await mia.tap('start'); const yes = mia.page.getByRole('button', { name: word('works'), exact: true }).filter({ visible: true }); await soon('No time comes for me', async () => await yes.count() > 0);
        const card = await yes.last().evaluate((b) => { let e = b; while (e.parentElement && !/\d{1,2}:\d{2}/.test(e.innerText)) e = e.parentElement; return e.innerText; }), date = /\d{1,2}月\d{1,2}日|今天|明天/.exec(card)?.[0], hour = /\d{1,2}:\d{2}/.exec(card)?.[0], [what, when] = named(date && hour ? `${date} ${hour}` : card, await now())[0] ?? []; must(what, `The card names no time: ${card}`);
        if (when < await now()) problem(`the card says “${what}”, and that is over`); else if (when > stall) problem(`the card says “${what}”, which comes after the Saturday of the stall`);
        await mia.home(); await mia.open('ava'); await mia.tap('agent'); await mia.tap('helpReply'); const draft = await soon('Nothing comes into my box', async () => (await mia.field().isVisible().catch(() => false)) && mia.field().inputValue()); for (const [v, at] of named(draft, await now())) if (at < await now()) problem(`“${v}” stands in my box for Ava, and that is over`);
        await leave();
      });
    }
    must(!wrong.length, wrong.join('; '));
  },
};
