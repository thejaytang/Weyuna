import { must } from './walk.mjs';

const DAYS = '日一二三四五六', HOUR = 36e5, hours = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const later = (now, days, h = 0, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.getTime(); }, ahead = (now, weekday) => (weekday - new Date(now).getDay() + 7) % 7;
const dated = (now, month, date, h = 0, m = 0) => { const d = new Date(now); d.setMonth(month - 1, date); d.setHours(h, m, 0, 0); if (d.getTime() < now - 180 * 24 * HOUR) d.setFullYear(d.getFullYear() + 1); return d.getTime(); };
const onDay = (at) => { const d = new Date(at); return `${d.getMonth() + 1}月${d.getDate()}日`; };
// Every day with an hour that a text names, as whoever reads it at `now` takes it: a date as it stands, today, tomorrow, and a weekday as the next one with that name; on that day itself it is today.
function named(text, now) {
  text = text.replace(/下周([一二三四五六日])/g, (_, day) => onDay(later(now, 7 - (new Date(now).getDay() + 6) % 7 + (DAYS.indexOf(day) + 6) % 7))); // the week after this Sunday
  return [...text.matchAll(/(?:(\d{1,2})月(\d{1,2})[日号]\s*(?:周.)?|(今天|明天|后天)|周([一二三四五六日]))\s*(早上|上午|中午|下午|晚上)?\s*(\d{1,2}|十[一二]?|[一二两三四五六七八九])(?::(\d{2})|点(半)?)/g)].map(([all, month, date, word, day, part, h, m, half]) => {
    let hour = hours[h] ?? Number(h); if (hour < 12 && (/下午|晚上/.test(part) || (!part && hour && hour < 8 && !m))) hour += 12; /* 五点 alone is five in the afternoon */ const minute = half ? 30 : Number(m ?? 0);
    return [all, month ? dated(now, month, date, hour, minute) : later(now, word ? ['今天', '明天', '后天'].indexOf(word) : ahead(now, DAYS.indexOf(day)), hour, minute)];
  });
}
// The weekdays in a line with no date beside them, and each day that one can be taken for: the next of that name, and on that very day the one after as well. A weekend is its Saturday.
const taken = (line, now) => (/\d月\d{1,2}[日号]|今天|明天|后天/.test(line) ? [] : [...line.matchAll(/(?<!下)(?:(?:周|星期|礼拜)([一二三四五六日天])|周(末))/g)].map(([word, day, end]) => { const n = ahead(now, end ? 6 : DAYS.indexOf(day === '天' ? '日' : day)); return [word, n ? [later(now, n)] : [later(now, 0), later(now, 7)]]; }));
// What stands in the chat, line by line, without its clock (周二 15:20, 12月19日 15:20) and its name; the day that a card has under its title stands beside it.
const linesOf = async ({ page }, name) => (await page.locator('body').innerText()).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith(name) && !/^((昨天|前天|(周|星期)[一二三四五六日])( \d{1,2}:\d{2})?|\d{1,2}月\d{1,2}日 \d{1,2}:\d{2})$/.test(l)).map((l, i, all) => (/^(\d{1,2}月\d{1,2}日|今天|明天|后天)/.test(all[i + 1] ?? '') && /\d:\d\d/.test(l) ? `${l} ${all[i + 1]}` : l));

// From Sunday on: on a Wednesday the hour that I name is still to come, on a Friday evening the next noon is Saturday's, and at night the last hour of today is over.
const AT = [[22, 40], [8, 10], [16, 30], [16, 30], [23, 40], [20, 0], [0, 20]];

export default {
  n: 45, title: 'The demo opened on each day of the week, early, in the afternoon or late at night: no card and no line for my box names an hour that is over or a day after the stall, and no weekday can be taken for another day than the one that is meant', home: ['zh', 'phone'], speaks: 'zh',
  async run({ visitor, step, word }) {
    const wrong = [];
    for (let day = 0; day < 7; day += 1) {
      const time = new Date(); time.setDate(time.getDate() + day); time.setHours(...AT[time.getDay()], 0, 0); const today = `周${DAYS[time.getDay()]}`;
      await step(today, async () => {
        const { mia, quick, soon, guide, now, leave } = await visitor({ time }), box = mia.field(word('forAgent', { name: 'dots' })), problem = (v) => wrong.push(`${today}: ${v}`);
        const steps = []; for (const n of [1, 2, 3, 4]) steps.push(await guide(n));
        const toSend = steps.map((s) => /(?:发出去|发|写)一句“([^”]+)”/.exec(s)?.[1]), example = /比如“([^”]+)”/.exec(steps[0])?.[1];
        // In each chat a date that somebody names says which day is meant there. A weekday alone, in a line of theirs or in what the guide has me write, must not be another.
        const dates = {}; for (const [name, mine] of [['周末滑雪', toSend[3]], ['摆摊小分队', toSend[1]]]) {
          if (name === '摆摊小分队') await mia.open('stall'); else { await mia.page.getByText(name, { exact: true }).first().click(); await quick(1); }
          const lines = await linesOf(mia, name), at = await now(); dates[name] = lines.flatMap((l) => [...l.matchAll(/(\d{1,2})月(\d{1,2})[日号] ?(?:周([一二三四五六日]))?/g)].map(([all, m, d, w]) => { const on = dated(at, m, d); if (w && new Date(on).getDay() !== DAYS.indexOf(w)) problem(`“${all}” is no 周${w}`); return on; }));
          for (const line of [...lines, mine ?? '']) for (const [w, days] of taken(line, at)) for (const meant of dates[name].filter((d) => new Date(d).getDay() === new Date(days[0]).getDay())) { const other = days.find((d) => d !== meant); if (other) problem(`“${line}” can be taken for ${onDay(other)}, and ${onDay(meant)} is meant`); }
          if (name !== '摆摊小分队') await mia.home();
        }
        const stall = (dates['摆摊小分队'][0] ?? later(await now(), ahead(await now(), 6) || 7)) + 24 * HOUR - 1; // the date they name, else the next Saturday, to its end
        await mia.tap('agent'); if (!await box.inputValue()) { must(example, 'The box is empty, and the guide does not say what to write'); await box.fill(example); }
        await mia.tap('start'); const yes = mia.page.getByRole('button', { name: word('works'), exact: true }).filter({ visible: true }); await soon('No time comes for me', async () => await yes.count() > 0);
        const card = await yes.last().evaluate((b) => { let e = b; while (e.parentElement && !/\d{1,2}:\d{2}/.test(e.innerText)) e = e.parentElement; return e.innerText; }), date = /\d{1,2}月\d{1,2}日|今天|明天/.exec(card)?.[0], hour = /\d{1,2}:\d{2}/.exec(card)?.[0], [what, when] = named(date && hour ? `${date} ${hour}` : card, await now())[0] ?? []; must(what, `The card names no time: ${card}`);
        if (when < await now()) problem(`the card says “${what}”, and that is over`); else if (when > stall) problem(`the card says “${what}”, which comes after the day of the stall`);
        const its = /周([一二三四五六日])/.exec(card)?.[1]; if (its && new Date(when).getDay() !== DAYS.indexOf(its)) problem(`the card says 周${its} and “${what}”, which is another day`);
        // I ask them all, as the guide has it: an hour at which I could have the answers must not come on the day itself.
        await mia.page.waitForTimeout(300); await quick(0.5); /* the card slides to its place in real time, and I look before I tap */ await yes.last().click(); await quick(3); must(!await yes.count(), 'My yes does not count'); if (toSend[1]) { await mia.say(toSend[1]); await quick(1); await mia.tap('agent'); await quick(1); const at = await now(), about = taken(toSend[1], at)[0]?.[1][0] ?? stall - 24 * HOUR + 1; for (const l of await linesOf(mia, '摆摊小分队')) for (const [v, t] of named(/^(今晚|今天|明天)[^，。]*结果$/.test(l) ? l.replace('今晚', '今天晚上').replace('中午告诉', '中午12点告诉') : '', at)) if (t >= about) problem(`“${l}” is offered for “${toSend[1]}”, which can be taken for ${onDay(about)}: too late (${v})`); await mia.tap('typing'); }
        await mia.home(); await mia.open('ava'); await mia.tap('agent'); await mia.tap('helpReply'); const draft = await soon('Nothing comes into my box', async () => (await mia.field().isVisible().catch(() => false)) && mia.field().inputValue()); for (const [v, at] of named(draft, await now())) if (at < await now()) problem(`“${v}” stands in my box for Ava, and that is over`);
        await leave();
      });
    }
    must(!wrong.length, wrong.join('; '));
  },
};
