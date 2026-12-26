// A typed yes that counts as a tap on 可以: the rule and its limits (docs/CARD_AND_CHAT.md, "A typed yes"). Its lines are in
// tests/fixtures/typed-yes.json.
//
//   yesTo(question, answer, about)    what an agent asked, and everything the person has sent in this chat since, joined with "\n"
//   sameTime(question, card, about)   whether the card holds what that yes was given to
//   yesUnder(card, answer, about)     the same yes under a card that asks nothing else of them (typedYeses in src/agents.js)
//   ownTime(was, card, words, about)  whether the card that came in its place is at the very moment they had asked for (ownTimes)
//   otherwise(card, answer, about)    whether it is a no there, or names another time: then the card says what to tap (typedOtherwise)
//   about: { names, hers, asker, asked, typed, zone, due, matter }   all names shown in this chat; hers; those of whoever asks and of the agent; when each
//   was written, and the time zone of whoever asks; the card's `due`; what was said before the question. A name is taken out first (周一鸣 is no Monday); in the answer only the
//   asker's and the agent's are.
//
// THE RULE. The question makes one offer: one exact time on one day. The answer is a yes, and beside it stands nothing but the question's
// own time and what friends add to a yes: see you then, I am free, I'll bring them, where do we meet, you choose the place, thanks, a
// laugh, a glad face. Anything else waits for her tap, however kind it sounds. Nobody can list all the ways to take a yes back; what
// friends add to one is a short list, and no place in it is open to any word: 带贴纸 is a yes and 带孩子看病 is none, 给你看 is one and
// 给你回复 is none, and 有空就到 is an if. A missed yes costs a tap, a wrong one a friendship.
//
// THE LIMITS. All of them, or she is asked for her tap as today:
// 1. The question is the last thing dots wrote to her, and one offer that invites: a yes to 你忙吗？, 你不行吧？ or "is out, right?" means no,
//    每周四 is no single day, and a home or money always wait for the tap.
// 2. The card says no more than the question did: the same hour of the same date (3 am is not 3 pm, and 周四 is the coming one), what was spoken of before, no home or money,
//    no other number, and her name only if the question had it.
// 3. All she has sent since the question, up to my tap, is typed by her and is this yes. 行呀 and a minute later 不过我四点得走 is none;
//    neither is 行呀 and a voice message.
// 4. If her line may be meant for something else that was written, 照片发我一下 or 算了，改周五吧, she answered dots' message itself (回复).
// 5. When I tap, the time is still ahead.
// The same for 可以 typed under a card that waits for her: the card is the question. Where it waits for her alone and is the last thing in the
// chat, a yes can mean nothing else, whatever the card is about, unless something they had asked of her still waits (4, up to a day back,
// also from whoever put the card up) or it was typed within five seconds of the card: then 1 and 2 do not matter, and the rest holds. Money still waits for the tap,
// and so does a home, unless it is somebody else's: 在阿乐家 gives nothing of hers away. There 3 ends with the line itself, as with a tap: 行呀 settles
// the card, and what she writes a minute later, 不过我四点得走, stands in the chat for them to read; in one message with it, it is no yes.
// Her words stand on my card before I tap (小雅：行呀，在哪见？), so what the rule lets through I have read.

import { UNSAID, asksSomething, asksWhen, firstName, isAnswer } from '../public/chat-view.js';

const T = '\ue000', NUM = '零一二三四五六七八九', ZH_HOUR = '二?十[一二三四五六七八九]?|[一二两三四五六七八九]|\\d{1,2}', HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), EN_HOUR = HOURS.join('|');
const number = (w) => { if (/^\d+$/.test(w)) return Number(w); if (HOURS.includes(w.toLowerCase())) return HOURS.indexOf(w.toLowerCase()) + 1; if (w === '两') return 2; const [tens, ones] = w.split('十'); return w.includes('十') ? (tens ? NUM.indexOf(tens) : 1) * 10 + (ones ? NUM.indexOf(ones) : 0) : NUM.indexOf(w); };
const TIME = new RegExp(`(${ZH_HOUR})\\s*点(?:钟|整)?(半|一刻|三刻|(?:\\d{1,2}|[二三四五]?十[一二三四五六七八九]?)分?)?|(\\d{1,2})\\s*[:：]\\s*(\\d\\d)(?:\\s?[ap]\\.?m\\b)?|\\b(\\d{1,2}|${EN_HOUR})\\s?(?:[ap]\\.?m\\b\\.?|o'?clock\\b)|\\bat (\\d{1,2})\\b(?!\\s*[:：]|\\s?[ap]\\.?m\\b)`, 'gi');
const BARE = new RegExp(`\\b(\\d{1,2}|${EN_HOUR})\\b`, 'gi'); // an hour only in an answer: "thursday 3 works"
const minutes = (m) => (number(m[1] ?? m[3] ?? m[5] ?? m[6]) % 12) * 60 + ({ 半: 30, 一刻: 15, 三刻: 45 }[m[2]] ?? (m[2] ? number(m[2].replace('分', '')) : Number(m[4] ?? 0)));
// 3 am is not 3 pm, where both are said.
const halfOf = (m) => /([ap])\.?m\b/i.exec(m[0])?.[1].toLowerCase() ?? (number(m[1] ?? m[3] ?? m[5] ?? m[6]) > 12 ? 'p' : null), apart = (one, two) => Boolean(one && two && one !== two);
// Thursday, thurs, 周四 and, on a Wednesday, 明天 are one day.
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], DAY = /(下下?|这|本|上)?(?:周|星期|礼拜)([一二三四五六日天末])|(大后|后|明|今)(?:天|日|儿|晚上?|早上?)|(\d{1,2})[号日](?![线楼门口馆厅院机车棚柜位]|桌(?!子))|\b(?:(next) |this )?(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b|\b(today|tonight|tomorrow|tmrw?)\b/gi;
// What the clock of whoever asks says at a moment; without a zone, this computer's.
const clock = (at, timeZone) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(at)).map((v) => [v.type, v.value]));
  return { day: p.weekday.toLowerCase(), date: Number(p.day), days: Date.UTC(p.year, p.month - 1, p.day) / 864e5, half: p.hour < 12 ? 'a' : 'p', at: (p.hour % 12) * 60 + Number(p.minute) }; };
export const isZone = (name) => { try { return typeof name === 'string' && Boolean(new Intl.DateTimeFormat('en', { timeZone: name })); } catch { return false; } };
export const sameClock = (at, one, two) => Object.values(clock(at, one)).join() === Object.values(clock(at, two)).join();
const dayOf = (m, at, zone) => { const ahead = { 今: 0, 明: 1, 后: 2, 大后: 3 }[m[3]] ?? (m[7] ? (/^t(?:od|on)/i.test(m[7]) ? 0 : 1) : null);
  const day = m[2] ? ('日一二三四五六'.includes(m[2]) ? WEEK['日一二三四五六'.indexOf(m[2])] : m[2] === '天' ? 'sun' : m[2]) : m[6] ? m[6].slice(0, 3).toLowerCase() : m[4] ? `d${m[4]}` : at ? WEEK[(WEEK.indexOf(clock(at, zone).day) + ahead) % 7] : `+${ahead}`; return { day, ahead, far: /^(?:下|上|next)/i.test(m[1] ?? m[5] ?? '') ? (m[1] ?? m[5]) : '' }; };
// Whether a date is the one those words mean: 周四 the coming one, 下周四 that of the week after, which begins on a Monday; next Thursday either.
const isThat = ({ day, ahead, far }, on, asked) => { const days = on.days - asked.days, monday = 7 - (WEEK.indexOf(asked.day) + 6) % 7;
  if (ahead != null) return days === ahead;
  if (/^d/.test(day)) return on.date === Number(day.slice(1)) && days >= 0 && days <= 31;
  return on.day === day && (far ? (/^next/i.test(far) ? days > 0 && days < 14 : days - monday === (WEEK.indexOf(day) + 6) % 7 + 7 * (far.length - 1) && far[0] === '下') : days >= 0 && days <= 7); };
const PARTS = /早上|早晨|上午|中午|下午|傍晚|晚上|(?<=[今明后])[早晚]|\b(?:morning|afternoon|evening|night|tonight|noon)\b/gi, partOf = (w) => (/早|上午|morning/i.test(w) ? 'morning' : /中午|noon$/i.test(w) && !/after/i.test(w) ? 'noon' : /下午|after/i.test(w) ? 'afternoon' : 'evening');

const swap = (text, names = [], put = ' ') => names.filter(Boolean).toSorted((a, b) => b.length - a.length).reduce((s, n) => s.replace(new RegExp(`(?<![a-z])${n.replace(/[^\p{L}\p{N}\s]/gu, '\\$&')}(?![a-z])`, 'gi'), put), text.replaceAll('’', "'"));
const FOR = /^\s*(?:帮[^:：]{0,24}问一下|asking for [^:：]{0,40})[:：]/i, plain = (text, names) => swap(text.replace(FOR, ' '), names).replace(/@\S*/g, ' ');
const PRIVATE = /(?<![大这那哪一几两每])家|钱|元(?!旦|宵)|[百千万\d两]\s*块|每人\s*\d|付|转[账给]|红包|[定押]金|地址|[¥€£$]|\b(?:home|house|your place|my place|address|pay(?:s|ing)?|paid|owes?|money|cash|euros?|dollars?|quid|bucks)\b/i;
const VAGUE = /还是|或|以[后前]|之[后前]|前后|左右|大概|每|天天|整天|全天|点半?[前后]|[\d点]\s*[-–~～到至]\s*[\d一二两三四五六七八九十]|\b(?:or|before|after|around|(?<!(?:how|what) )about|by|until|till|from|every|each|weekly|daily|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b|\d\s?ish\b/i;
const AGAINST = /[不没别改换挪撤退停免]|取消|推迟|提前|延后|\b(?:not|out|off|cancel\w*|skip|without|too|no|bad|busy|late|move|push|delay|postpone|reschedule|change|instead)\b|n't\b/i, WHETHER = /(.)[不没]\1/g;
// What asks for a yes: 行吗, does that suit you. To "are you busy" a yes says no, and nobody can list all of those either.
const INVITES = new RegExp('(?:行|成|(?<!还)好|(?<![回出离])[来去]|可以|方便|合适|有空|有时间|ok|能[^，,。！!？?]{1,12})(?:吗|么|嘛|呀|啊|呢)?\\s*[？?]?\\s*$|怎么样|咋样|\\b(?:(?:does|would|could|will) (?:that|it|this) (?:suit|work|be (?:ok|okay|fine|good|alright))|(?:is|are) (?:that|it|this|you) (?:ok|okay|fine|good|alright|free|available|around|up for)|(?:ok|okay|fine|good|works?) (?:for|with|by) you|sounds? good|shall we|(?:how|what) about|(?:can|could|would|will) you (?:please )?(?:make it|come|join|meet|help|bring))\\b|\\b(?:ok|okay|al(?:l |)right)\\s*\\?\\s*$', 'i');
// The one offer in a question: minutes on a twelve-hour clock, and its day if it names one. Null if there is none, or more.
const timesIn = (q, asked, zone) => {
  const times = [...q.matchAll(TIME)], parts = [...q.matchAll(PARTS)].map(([w]) => partOf(w));
  return { times, at: times.length === 1 ? minutes(times[0]) : null, half: (times.length ? halfOf(times[0]) : null) ?? (parts.length ? (parts.includes('morning') ? 'a' : 'p') : null), days: [...q.matchAll(DAY)].map((m) => dayOf(m, asked, zone)), parts };
};
export function oneOffer(question, { names, asked, zone } = {}) {
  const q = plain(question, names), offer = timesIn(q, asked, zone), { times, days } = offer;
  if (times.length !== 1 || new Set(days.map((d) => d.far + d.day)).size > 1 || (q.match(/[?？]/g) ?? []).length > 1 || VAGUE.test(q) || PRIVATE.test(q) || AGAINST.test(q.replace(WHETHER, '')) || (/[?？吗么呢]|吧\s*$/.test(q) && !INVITES.test(q.replace(WHETHER, '$1').trim()))) return null;
  return offer;
}
// And what it is for: half the words on the card at least were said in the question or before it (`matter`), and no other number.
const SMALL = /一起|当面|见面|[的了在去来见]|\b(?:the|an?|at|on|in|to|of|for|with|and|we|us|our)\b/gi;
const wordsOf = (text) => text.replace(SMALL, ' ').normalize('NFKC').toLowerCase().match(/\p{sc=Han}+|(?:(?!\p{sc=Han})[\p{L}\p{N}])+/gu)?.flatMap((w) => (/\p{sc=Han}{2}/u.test(w) ? [...w].slice(1).map((_, i) => w.slice(i, i + 2)) : w.slice(0, 5))) ?? []; // two letters of Chinese, or a word's beginning
const samePlan = (question, card, matter) => { const known = new Set(wordsOf(`${question}\n${matter}`)), rest = wordsOf(card.replace(TIME, ' ').replace(DAY, ' ').replace(PARTS, ' ')), others = rest.filter((w) => !known.has(w));
  return others.length * 2 <= rest.length && !others.some((w) => /\d/.test(w)); };
export function sameTime(question, card, { names, asked, zone, due, matter } = {}) {
  const offer = oneOffer(question, { names, asked, zone }), c = plain(card, names), times = [...c.matchAll(TIME)], on = due && clock(due, zone); if (!offer || PRIVATE.test(c) || times.length > 1 || (matter != null && !samePlan(question, c, matter))) return false;
  const from = on && clock(asked, zone), day = [...c.matchAll(DAY)].map((m) => dayOf(m, asked, zone).day), at = times.length ? minutes(times[0]) : on ? on.at : null;
  return at === offer.at && !(times.length && apart(halfOf(times[0]), offer.half)) && (!on || (on.at === at && !apart(on.half, offer.half))) && (on ? (offer.days.length ? offer.days.every((d) => isThat(d, on, from)) : on.days === from.days) : day.every((d) => !offer.days.length || offer.days.some((o) => o.day === d)));
}

// What an answer may be made of. No place in it takes just any word: 给你 takes 看 and not 回复, 带 what one brings and not 孩子看病, thanks for
// setting it up and not for understanding. K stands for such a thing: one that friends bring, or that the question names.
const K = '\ue002', THINGS = /贴纸|零食|点心|水果|蛋糕|吃的|喝的|咖啡|奶茶|饮料|可乐|啤酒|红酒|酒|茶|早饭|午饭|晚饭|东西|照片|相机|伞|充电宝|(?<=\b(?:bring|bringing) (?:(?:the|my|some|your|a|an|both|all) )?)(?:sticker sheets|stickers|snacks?|coffees?|tea|cake|cookies|fruit|wine|beers?|drinks?|food|lunch|dinner|dessert|appetite|camera|photos|umbrella|everything|something)\b/gi;
const OH = '(?:的|呀|啊|哇|哒|滴|嘟|啦|嘞|勒|咧|哦|噢|喔|哟|哈)?', THEN = `(?:那天|那会儿?|那时候?|到时候?|那|就|我|正好|刚好|都|${T}|\\s)*`, STOP = '(?=$|[\\s,，。.!！~～？?;；:：])';
const YES = [`(?:行|可以|好(?!好\\p{sc=Han}|在|到(?!时))|成|妥|没问题|没毛病|ok+a?y?)${OH}(?![a-z])`, '[嗯恩]{2}', '就?这么定[了啦]', `(?:(?:(?:${T}|那天|到时候?)\\s*|(?<=说))我?|我?(?=[能会准一肯]))(?:能|会|准时?|一定|肯定)*到(?![时底处哪什])${OH}`, `${THEN}(?:${T}|到时候?|那天|老地方)[\\s就]*见${OH}`, '不见不散',
  "\\b(?:yes|yep|yeah|yup|sure(?: thing)?|okay|perfect|great|deal|absolutely|definitely|of course|for sure|no problem|sounds (?:good|great|perfect|lovely)|i'?m in|count me in|i'?ll be there|(?:i )?can (?:do|make)(?: it| that)?|(?:it|that) (?:does|would|is)(?! [a-z\ue000]))\\b", "(?:\\bworks|\\bwould work|'d work|(?:\\bis|'s) (?:perfect|great|fine|good|ok|okay)|\\bsuits me|\\b(?:fine|good|great) (?:for|by|with) me)\\b(?: (?:perfectly|great|well|fine|for me|with me))*", `\\bsee (?:you|u|ya)(?: (?:then|there|on|at|${T}))*? ?(?:then\\b|${T})`];
const ADDED = [T, `${THEN}(?:没事|没别的事|有空|没课|没安排|不忙|不上班|休息|空着)${OH}${STOP}`, `${THEN}(?:(?:把|那)?${K}${THEN})?(?:带(?:过?[来去]|上|着|点儿?|些)?(?:给你看?)?(?:${K}(?:过?[来去]|给你看?)?)?|给你(?:看|带${K}))${OH}${STOP}`, '(?:你们?来?定|听你的)(?:个|下)?(?:地方|地点)?[吧呗啦]?', `(?<![好到成行以妥题k])(?:咱们?|我们|那)?在?(?:哪[儿里]?|什么地方)(?:见面?|碰头|碰面|集合)?[呀啊呢]?${STOP}[\\s？?]*`, '半个?小时就?(?:够|足够)[了啦]?', `等你们?${OH}${STOP}`, '(?:跟|和)\\s*[她他]?\\s*说(?:一声|一下)?|告诉\\s*[她他]?', '太好了|好耶|耶+|谢谢[你啦]?|辛苦[了啦]|记[下住]了|老地方|我|那|就|嗯|哦|噢|啊|呀|哇|诶|啦',
  `\\b(?:i )?can'?t wait(?: to (?:see|show|meet)(?: (?:you|it|them|that))*| for (?:it|that|you to see(?: (?:it|them|that))?))?`, `\\b(?:i'?ll |i will |i'?m |and )*bring(?:ing)?(?: (?:the|my|some|your|a|an|both|all))? (?:${K}|it|them|that)`, `\\b(?:i'?m|i am) (?:totally |all )?free(?: (?:then|all day|that day|${T}))*`, '\\bsee (?:you|u|ya) there', '\\bwhere(?: (?:shall|should|do) we meet| at)?\\b[\\s?]*', '\\bhalf an hour is (?:plenty|enough|fine)', "\\blooking forward(?: to (?:it|that|seeing you))?", '\\bthank(?:s| you) for (?:setting (?:it|this|that) up|(?:arranging|organi[sz]ing|sorting|planning)(?: (?:it|this|that))?)', '\\b(?:talk|speak)(?: to you)? then', "\\b(?:for me|that|it|the|time|on|at|this|then|and|oh|ooh|hi|hey|hello|tell|her|him|aw+|yay+|thank you|thanks?|thx|please|nice|cool|lovely|awesome|x+)\\b"];
const SEP = /[\s,，。.、！!～~；;:：^—-]*/y, ECHO = new RegExp(`(?:[${T}\\s]+[？?]+)?`, 'y'), pieces = (list) => list.map((p) => new RegExp(p, 'iuy')), IS_YES = pieces(YES), IS_ADDED = pieces(ADDED);
const after = (re, s, i) => { re.lastIndex = i; return re.exec(s) ? re.lastIndex : i; };
// Read piece by piece from every place it can come to, so that no answer, however odd, takes long.
function allYes(s) {
  const open = [[after(SEP, s, after(ECHO, s, 0)), false]], seen = new Set();
  while (open.length) {
    const [i, yes] = open.pop(), key = i * 2 + yes; if (seen.has(key)) continue; seen.add(key);
    if (i >= s.length) { if (yes) return true; continue; }
    for (const [list, is] of [[IS_ADDED, yes], [IS_YES, true]]) for (const re of list) { const j = after(re, s, i); if (j > i) open.push([after(SEP, s, j), is]); }
  }
  return false;
}
const PICTURE = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]|[:;]-?[)DPp]+(?![a-z])/giu, LAUGH = /哈{2,}|嘿{2,}|嘻{2,}|\b(?:ha){1,4}h?\b|\blol\b/gi, HANDS = /👌|👍|🙆|🆗|✅/u;
// The faces that go with a yes. Any other waits, 🙂 and 🙃 among them: nobody can list all the ways to look unhappy.
const GLAD = /^(?:[😀😃😄😁😆😊☺😉😍🥰😘😗😙😚😋😎🤩🤗🥳😸😻😺😂🤣🙌👏🤝👋💪🙏✨⭐🌟💫🔥❤🧡💛💚💙💜🤎🖤🤍💕💖💗💓💞💘🎉🎊🥂🍻🍺☕🍵🧋🍰🎂🍪🍕🌸🌷🌹🌻☀🌞🌈👍👌🙆🆗✅💯♀♂]|[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]|[:;])/u, unhappy = (text) => /[:;=]\s?['-]?[(（]/.test(text) || (text.match(PICTURE) ?? []).some((face) => !GLAD.test(face));
const THRICE = /([行好成])\1\1|(?:可以){4}|(?<!哈)([嗯恩])\2\2|(\p{sc=Han}{2,3})\3\3|\b(ok|okay|yeah|yep|yes|sure|fine|great)\W+\4\b/iu, TRAILS = /…|\.\.|。。|、、|[—–-]\s*$/; // 行行行 and yeah yeah can be annoyed, "行…" is not sure
// 有空就到, 能到一定到, 你定就行: with a 就 after it, or run on without a stop, it is no yes but an if.
const IF = /(?:有空|没(?:别的)?事|没课|没安排|不忙|不上班|休息|空着|[能会]到)[^\p{L}\p{N}]*(?:(?:那天|到时候?|我)\s*)*(?:就|一定|肯定|准)|(?:有空|没(?:别的)?事|没课|没安排|不忙|不上班|休息|空着)(?![的呀啊哇哒滴啦嘞咧哦噢喔哟哈嘿嘻]|[^\p{L}\p{N}]|$)|(?<!这么)就\s*(?:行|好|可以|成|妥|到(?!时))/iu;

// What stands in the question may be brought: 你能带桌子吗 and 桌子我带.
const named = (question, v) => { for (let n = v.length; n > 1; n--) for (const part of [v.slice(0, n), v.slice(-n)]) if (question.includes(part) && !/[吗么呢你能]/.test(part)) return v.replace(part, K); return v; };
export const yesTo = (question, answer, about = {}) => saysYes(question, oneOffer(question, about), answer, about);
// Nobody can list all the ways to spend something either. Under a card, where no question has said what it may be about, what is bought, treated,
// shared out or lent waits for the tap, and so does every number of two digits that is no hour and no date; a key, a night, and any place of hers.
const MONEY = /买单|请客|请(?:大家)?[吃喝]|请(?=$|[\s，,。!！])|[一二三四五六七八九\d]折|结账|垫(?!子)|凑(?!齐|热闹|合)|份子|借|欠|还给|退款|(?<!出)租|押|充值|汇(?!合|总|报)|打款|[分平均]摊|人均|[一每]人|各出|出一半|费|票|账|预算|贷款|(?<![a-z])aa(?![a-z])|\b(?:bill|tab|split|halves|chip(?:s|ping)? in|treats?|apiece|per (?:head|person)|costs?|price|fees?|fare|tickets?|deposit|rent|lends?|lent|borrows?|loan|venmo|paypal|transfers?|wires?|refund|donates?|invests?|(?:is|are) on (?:me|you|him|her|us))\b/i;
const COSTS = new RegExp(`${MONEY.source}|买|订(?!正)|卖给|\\d{2}|[十百千万](?!一)|\\b(?:cover(?:s|ing)? (?:the|dinner|lunch|drinks|it|for)|each|buys?|buying|bought|orders?|book(?:s|ing)? (?:a|the|our|two|three|\\d)|(?:twen|thir|for|fif)ty|hundred)\\b`, 'i');
const NIGHTS = /钥匙|门禁|密码|给.{0,4}开门|过夜|留宿|(?<![记站忍抓靠守拦顶])住(?!院)|宿舍|公寓|[你她我]楼|\b(?:keys?|codes?|sleep(?:s|ing)?|stay(?:s|ing)?|hosts?|hosting|flat|apartment|dorm|(?:at|to) (?:mine|yours|theirs|hers|his|her place))\b/i;
const DATE = /\d{4}\s*年(?=\s*\d{1,2}\s*月)|\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}|(?:\d{1,2}|[一二三四五六七八九十]+)\s*月(?:\s*(?:\d{1,2}|[一二三四五六七八九十]+)[号日]?)?|\d{1,2}\s*[号日]|\b(?:\d{1,2}(?:st|nd|rd|th)? )?(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?(?: \d{1,2}(?:st|nd|rd|th)?\b)?/gi;
const placesOf = (names = []) => new RegExp(names.filter(Boolean).map((n) => n.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')) // no other sign may be escaped with the flag u
  .map((n) => `${n}的?(?:家|宿舍|公寓|那[儿里边]?|这[儿里边]|屋|房|楼|门口|老家|小区)|(?:(?:at|to|in|from|by|on) )?${n}'s (?:place|house|home|flat|apartment|dorm|room|door)|(?:at|to|in|from|by|on) ${n}\\b(?:'s)?`).join('|') || '(?!)', 'giu');
export const waitsForTap = (card, { names, hers } = {}) => { const c = card.replaceAll('’', "'"), rest = swap(c.replace(placesOf(names), ' '), names); // somebody else's home gives nothing of hers away
  return placesOf(hers).test(c) || PRIVATE.test(rest) || NIGHTS.test(rest) || COSTS.test(rest.replace(TIME, ' ').replace(DATE, ' ').replace(DAY, ' ')); };
// Under a list what somebody brings is a line of their own, and no yes to the others'.
export const yesUnder = (card, answer, about = {}) => !(card.includes('\n') && /带|拿|\bbring/i.test(answer)) && !waitsForTap(card, about) && saysYes(card, timesIn(plain(card, about.names), about.asked, about.zone), answer, about);
// A list in which somebody is to pay, lend or owe is agreed to: a row about that which speaks of one of these (`uids`).
export const costsThem = (list, uids, names) => { const all = Object.values(names).flat(); return list.split('\n').slice(1).some((row) => MONEY.test(swap(row, all)) && [...uids].some((uid) => speaksOf(row, uid, names))); };
// Under a list that is only looked over the card itself has asked: 提到你的那行，对吗？ Nothing is settled by it, but what costs, and a home of theirs, waits for the tap there too. "Yeah, right" is a no.
export const isRight = (card, answer, about = {}) => !waitsForTap(card, about) && !asksSomething(answer) && !unhappy(answer) && !TRAILS.test(answer) && /^[^\p{L}\p{N}]*(?!yeah\W+right)(?:(?:[嗯恩哦噢][\s,，]*)*(?:对+|没错|是)[的哒呀啊哦哈]*|(?:(?:yes|yep|yeah|that'?s|it'?s|all)[\s,]+)*(?:right|correct))[^\p{L}\p{N}]*$/iu.test(answer);
function saysYes(question, offer, answer, { names, asker, asked, typed, zone }) {
  const said = swap(swap(answer, asker), names, '\ue001').replaceAll('@', ' ').trim(); // another's name stays, and waits
  if (!offer || !said || said.length > 80 || PRIVATE.test(said) || unhappy(said) || IF.test(said) || TRAILS.test(said) || THRICE.test(said)) return false;
  // 下午好 says hello.
  let other = false; const own = (ok) => { other ||= !ok; return ` ${T} `; };
  const words = said.replace(/(?:早上?|上午|中午|下午|傍晚|晚上?)好/g, ' ').replace(TIME, (...m) => own(minutes(m) === offer.at && !apart(halfOf(m), offer.half))).replace(/(?<=[今明后])[早晚](?!上)/g, (w) => { other ||= !offer.parts.includes(partOf(w)); return '天'; })
    .replace(DAY, (...m) => { const d = dayOf(m, typed ?? asked, zone); return (/tonight/i.test(m[0]) && !offer.parts.includes('evening')) ? own(false) : own(offer.days.some((o) => o.day === d.day && (!d.far || d.far === o.far))); })
    .replace(PARTS, (w) => own(offer.parts.includes(partOf(w)))).replace(BARE, (w) => own((number(w) % 12) * 60 === offer.at))
    .replace(PICTURE, ' ').replace(/([^\s，,。！!～~？?带把]{2,6})(?=我?带)|(?<=带[上着点些]?|把)([^\s，,。！!～~？?带把]{2,6})/g, (v) => named(question, v)).replace(/(?<=\bbring(?:ing)? (?:(?:the|my|some|your|a|an|both) )?)(?!(?:the|some|your|both|them|that)\b)[a-z]{3,}/gi, (w) => (new RegExp(`\\b${w}\\b`, 'i').test(question) ? K : w)).replace(THINGS, K).replace(LAUGH, ' ').replace(/\s+/g, ' ').trim();
  return !other && (words ? allYes(words) : HANDS.test(said));
}

// Whether what somebody typed under a card that waits for them is a no, or names another day or hour than the card has. Nothing comes of it but
// a line on the card, for them alone, that it still waits and what to tap; so, other than a yes, it may be wrong now and then. Read clause by
// clause, and what asks something is no no: 周三不行，周五行吗？ is one by its first half. Once it is agreed (`settled`) only a no to that day is one: friends talk of other days then.
const NO = /不(?:行|可以|能|去|来|想|方便|合适|太|在|到|成|约|参加)|不了|没(?:空|时间|法|戏)|(?<!没)有(?:事(?!没)|课|约了|安排)|加班|上班|出差|冲突|改(?:天|期|个|到|成|一?下)|换(?:个|到|成|一?[天下])|取消|算了|推(?:迟|到)|延[后期]|下次|👎|\b(?:can(?:'|no)?t|cannot|won'?t|doesn'?t|don'?t|not|no|nope|busy|another|instead|reschedul\w*|postpone|cancel|unable)\b/iu;
const NOT_NO = /不(?:好意思|见不散|客气|错|用谢|知道|过|能再|太好|得了|上班|加班)|没(?:问题|关系|毛病|错)|\b(?:(?:oh|no),? no\b|no (?:problem|worries)|not (?:bad|at all)|can'?t wait|why not|don'?t worry)\b/gi;
const CLAUSES = /(?:(?!\p{sc=Han}\s+\p{sc=Han}|\p{Extended_Pictographic})[^，,。！!？?；;\n])+(?:\p{sc=Han}(?=\s))?[？?]*|\p{sc=Han}(?=\s)|👎/gu; // one letter by itself too: 他 周五七点有空
const offCard = (card, { names, asked, typed, zone, due }) => {
  const on = due && clock(due, zone), offer = timesIn(plain(card, names), asked, zone), at = offer.at ?? on?.at, half = offer.half ?? on?.half, now = typed ?? asked;
  const day = (d) => (on ? isThat(d, on, clock(now, zone)) : !offer.days.length || offer.days.some((v) => v.day === d.day && (!d.far || d.far === v.far))), part = (p) => (p === 'morning') === (half === 'a') && (!offer.parts.length || offer.parts.includes(p));
  return (v) => { const said = timesIn(v, now, zone); return (at != null && said.times.some((m) => minutes(m) !== at || apart(halfOf(m), half))) || !said.days.every(day) || Boolean(half && !said.parts.every(part)); };
};
export function otherwise(card, answer, { settled, ...about } = {}) {
  const off = offCard(card, about);
  return (plain(answer, about.names).match(CLAUSES) ?? []).some((v) => { const no = !asksSomething(v) && NO.test(v.replace(NOT_NO, ' ')); return settled ? no && !off(v) : no || off(v); });
}

// Whether the card that came in place of another (`was`) stands at the very moment whoever wanted that otherwise had named, day and hour, and is the
// same to the letter but for that: nobody nods to their own words. They are that moment and how one offers it, and nothing more: 周五晚上七点吧 and
// 周三不行，周五七点行吗？, not 周五晚上, 周五七点左右 or 周五七点在我家. An hour without its half of the day is in that of the card before
// (`before`, its `due`). `at`: when the card came. Money and a home of theirs wait for the tap here as well. `sheet`: it was asked for (atSheet).
const OFFERS = new RegExp(['那就?|要不|不如|还是|最好|[改换](?:[到成在]|一?下)?|[定约]在?|能不能|可不可以|可以[吗么]?|行不行|行[吗么]?|好不好|好[吗么]|怎么样|咋样|如何|我|有空|方便[吗么]?|[吧呢呀啊哈哦嘛]',
  "\\b(?:how about|what about|(?:can|could) (?:we|i)(?: do)?|i (?:can|could)(?: do)?|i'?m free|make it|rather|better|instead|works?(?: for me)?|suits?(?: me)?|(?:would|does) (?:that|it)|would be|let'?s (?:do|say)|please|on|at|ok|okay|fine|good)\\b"].join('|'), 'gi');
// What a card says beside its time, as it is written and in its order: Leo brings the table and Mia the lamps is not the other way round. Where the time
// stands between two things a mark stays, and a date stays that is not the day it is due (`on`): 长乐路5号 is no date.
const MONTHS = 'january february march april may june july august september october november december'.split(' '), GAP = '[ ,，。、:：·()（）—–-]', H = '\ue003', TIMES = new RegExp(`(?:(?:\\b(?:on|at) |${GAP})*[${T}${H}])+${GAP}*`, 'gi'); // one space at a time, or 80 letters take seconds
const isDate = (w, on) => { const d = new Date(on.days * 864e5), day = d.getUTCDate(), month = d.getUTCMonth() + 1, numbers = (w.match(/\d+|[一二三四五六七八九十]+/g) ?? []).map(number); // Declan is no December, and Jane no January
  const mean = /月/.test(w) ? [month, day] : /[a-z号日]/i.test(w) && [day]; // 1月2号 is not 2月1号, nor Dec 12 any other day of it; and 1月 alone is no day
  return (mean ? numbers.join() === mean.join() : numbers.every((v) => [d.getUTCFullYear(), month, day].includes(v))) && (w.toLowerCase().match(/[a-z]+/g) ?? []).every((v) => /^(?:st|nd|rd|th)$/.test(v) || (v.length > 2 && MONTHS[d.getUTCMonth()].startsWith(v))); };
const BY_TIME = new RegExp(`(?<=[${T}${H}]\\s*)(?:${PARTS.source})|(?:${PARTS.source})(?=\\s*[${T}${H}])`, 'gi'); // 晚上 beside its hour; 晚上的照片 is another thing than 下午的
// A day in a second place belongs to the thing itself, 周五 19:00 去1号仓库, and nobody knows which of the two: NaN, a card like no other.
// shortcut: 去30号仓库 and 去1号仓库 with no time in their words, each on that very day, still pass; tell the two apart once a card keeps its thing and its time apart.
const beside = (text, on) => { const rest = text.replace(/(?<=[路街弄巷]\s*\d{1,4}\s*)号/g, '#').replace(TIME, H).replace(DATE, (w) => (on && isDate(w, on) ? T : w)).replace(DAY, (w) => (/^\d/.test(w) && !(on && isDate(w, on)) ? w : T)).replace(BY_TIME, H).replace(/\s+/g, ' ').replace(TIMES, (w) => (w.includes(T) ? T : H)); return rest.split(T).length > 2 ? NaN : rest.replace(new RegExp(`^[${T}${H}]|[${T}${H}]$`, 'g'), '').trim(); };
// One hour and one day: of a card that had more nobody knows which of them I would have otherwise.
const oneTime = ({ times, days }) => times.length < 2 && [true, false].every((dated) => new Set(days.filter((d) => /^d\d/.test(d.day) === dated).map((d) => d.far + d.day)).size < 2);
// What asks twice, trails off or stands in quotation marks is in doubt, or not mine; 约七点 is about seven, and 我有空吗 asks whether I am free.
const DOUBT = /我有空\s*[?？吗么不没]|[?？][!！?？]|[!！][?？]|["“”「」『』«»]|^\s*>|约\s*[\d一二两三四五六七八九十]/m;
// At the sheet 换到什么时候？ the question has been asked, and a line that names a day and an hour answers it, however it ends: 周五晚上七点成不,
// 周三要加班，周五晚7点可以不. No place in it takes just any word here either. Beside my hour stands how one offers it (ASKS, SOFT). A reason names the
// other day, 周三 or 那天, and says no to that one, not that it would do or is better: 有课，周五七点 may be a no to Friday. Before mine there may be a sorry
// besides, after it what friends add to a yes, or that it suits me (SUITS). Whatever else is there, an if, a place, who comes or stays away, when I have
// to go, leaves it open: null. shortcut: words and no sense; a line it misses costs a tap.
const ASKS = /可不可以|能不能|行不行|成不成|好不好|是不是(?=更|好|行|可以)|(?:可以|方便|有空|来得及|行|成|能|好)[不吗么嘛没](?!\p{sc=Han})|怎么样|[咋怎]样|咋整|不行(?:的话)?就?再[说看改议]|觉得|\b(?:instead|(?:how|what) about|let'?s say|how'?s|(?:would|could|can|does|that|it) work)\b/giu;
const MOVE = new RegExp(`(?:挪|改期?|换|调|推迟?|延[后期]?|提前|约|(?<![一确不])定)(?:[到成在为]|一?下)?(?=.*${T})`, 'gu'); // to it: 周五七点提前 is earlier than that
const SOFT = /更(?:好|合适|舒服|方便|稳|从容|宽松|轻松)|碰[头面]?|走[起着]|搞?起来|准时到?|来不来得及|见[面吧]?|集合|开始|那种|那啥|那(?![个批次])|[俺我咱]们?|要不|不如|还是|最好|干脆|可以|方便|有空|妥妥|如何|哎呀?|em+|[行成能好就想搞冲整是诶欸嗯呃额吧呢呀啊哈哦噢嘛的呗哟啦哇么吗]|\b(?:can|could|shall|would|will|let'?s?|make|move|do|it|to|i|we|and|i'?m|in|the|yes|yeah|ok|okay|hey|ooh?|oh|hi|guys|please|pls|thanks?|sorry|works|suits?|good|great|fine|better|best|perfect|rather|then|be|is|are|for|me|us|i'?d|prefer|free|on|at|but|so|just)\b/giu;
const SORRY = /不好意思|抱歉|对不起|麻烦|(?:改|换|调)(?:个?时间|一?下|期)|[记看搞弄]错|等(?:一?下|等)|稍等|了|\b(?:apologies|hmm+|my (?:bad|mistake)|mixed (?:it|that|them) up|got (?:it|that) wrong)\b/giu;
const SUITS = /(?:吃完[早午晚]?饭|下了?班|放学|下课|忙完)(?:以?后|了)?(?:赶?过[去来])?|刚刚好|[刚正]好|那天我?(?:休息|放假)?|到时候?|不用?(?:加班|上班|赶|急|请假)|没(?:事|课|安排)|\b(?:after (?:work|dinner|lunch|class|school)|no (?:rush|hurry)|day off|that day)\b/giu;
// Made of the same words, and yet it asks back, thinks about it, or has a but to come (可以是可以, I'd rather be free); or says that mine is the one at seven.
const NOT_YET = /要不是|(?:是|对)[吗么吧嘛]|想一?想|(可以|[行能好])倒?是\1|\b(?:is it|are we|am i|will it|let me|could be|rather be|do it for)\b|\bbut\W*$/iu, MINE_IS = /(?<!可以|有空|方便|妥妥|[行好成能])的\s*$/u;
const LEFT_OUT = /(?:\bnot(?: on)?|\binstead of|\brather than|不要|不是)\s*(?:(?:周|星期|礼拜)[一二三四五六日天]|(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b)/gi;
// Beside the name of the other day stands a no to it or what is on then, and nothing else, in the words of NOT_THEN and LITTLE: any other may be another plan for that day, as 周三换个地方,
// 周三加班完过去 or wed 20 min late. Nor may the no belong to what is said next, which then is none: 周三不能改期, 周三加班取消, wed isn't that bad.
const NOT_THEN = ((ended, moved) => new RegExp([`不[行成](?:(?!\\s*${T})|(?<!^\\s*不[行成]))`, '不太?合适|不太[行好成]', `(?:不太?(?:可以|能|方便|想)|没(?:空|时间|法)|来不及|不(?=[去来参]))(?:[去来]|参加)?${ended}`, `不(?:约|在家?)${ended}`,
  '[去来]不成|(?:[去来到走]|参加)不了|赶不(?:上|及|过[来去]?)|[走推躲]不[开掉]', `${moved}(?:取消|换一天|改一下|[改换](?:个|一下)(?:时间|日子)|(?:改[天期]|(?:推迟|延期)(?:一下)?)(?!\\s*${T}))`, `[先就]?算了|冲突|撞[车期上]?了|撞车|悬|迟到(?!\\s*${T})`,
  '(?:(?:家里|公司|单位|学校)(?:突然|临时)?)?(?:[和跟](?:朋友|同[学事]|客户|家人))?有个?(?:急?事|课|会|安排|约|考试|面试|培训|饭局)', '约了(?:人|朋友|同[学事]|客户|医生|牙医)', '[加上值][夜晚早]?班|出差|开家?长?会|考试|上课|补课|培训|面试|搬家|出门|生?病了?|感冒|发烧|才到家?',
  '回(?:一?趟)?(?:老?家|公司|学校)|去(?:一?趟)?(?:医院|公司|学校|外地|机场|车站)', '去?(?:[陪接送]|照顾|带(?=[娃孩小]))(?:我家?)?(?:爸妈|[爸妈娃人]|老[婆公人]|对象|朋友|孩子|小孩|儿子|女儿|家人|同[学事]|客户|领导)(?:去?(?:医院|看病|看电影|放学|下课))?', '(?:下班)?太[早晚赶忙累紧]|[好很]?忙(?:死了?|不过来)?',
  `\\b(?:can'?t|cannot|won'?t|doesn'?t|don'?t|isn'?t|not)(?: really)?(?:(?: (?:do|make|free|good|(?<!\\bi \\S+ )work|possible|ok|okay|back|in town))+\\b|(?=\\W*(?:$|${T}|on ${T}|that (?:day|time)\\b)))`, '\\bno(?: (?:good|way|time|chance|can do)\\b|(?=\\W*$))|\\bnope\\b',
  "\\b(?:(?:i'?m|be|get|home|back|finish|work(?:ing)?|too) )+late\\b", '\\btoo (?:early|soon|tight|busy|tired)\\b', '\\banother (?:day|time|evening|date|thing|meeting|class|shift|exam)\\b', `\\b(?:postpone|reschedule)\\b(?<=(?:^|${T}|\\bto)\\W*\\w+)`,
  '\\b(?:a (?:bit|little) )?(?:busy|tight|hard|full)\\b', '\\b(?:late )?(?:class|shift|meeting)\\b', '\\b(?:unable|work(?:ing)?|sick|ill|away|travell?ing|trip|exam|doctor|dentist|bad|terrible)\\b'].join('|'), 'giu'))(`(?=\\s*(?:[了啦嘞啊呀哈哦噢嘛诶欸哎唉呜]|${T}|$))`, `(?<=^|[\\s${T}要得都先了啊行我]|有事|突然|临时|那天|真的?)`);
const LITTLE = new RegExp(`不好意思|抱歉|(?<=${T})'?s\\b|对不起|救命|我|那天|当天|那会儿?|那时候?|全天|整天|实在是?|真的?|确实|突然|临时|恐怕|估计|有点|已经|h{3,}|到(?=\\s*${T}|很晚)|很晚|[都又还得要会怕在和很了啦嘞啊呀哈哦噢嘛诶欸哎呀唉呜哇的]|\\b(?:i'?(?:m|ve|d|ll)|i|we|me|my|it'?s|it|is|the|an?|that|this|day|for|on|at|to|till?|got|gotta|have|has|need|study|stuck|so|and|really|pretty|very|quite|all|sorry|unfortunately|actually|hey|hmm|oh|nah|already)\\b`, 'giu');
const notThen = (clause) => { const marked = clause.replace(PICTURE, ' ').replace(TIME, T).replace(DAY, T).replace(PARTS, T).replace(LAUGH, ' '), rest = marked.replace(NOT_THEN, ' '); return rest !== marked && !/要[是不没有]/.test(marked) && !left(rest, LITTLE); }; // 周三要不行 is an if
const SAYS_NO = /🙅|❌|✖|✕|❎|🚫|⛔|👎|🤔|🙄|😒|😑|😐|🙃|🤷|😕|🫤|😬|🤨|😤|😡|😠|🤮|🥱|💔|[:;=]\s?['-]?[(（]/u, OTHERS = /(?<!其)[他她]|\b(?:s?he|they|h(?:im|er)|his|their)\b/i, SAID = /[\p{L}\p{N}\p{S}/%&*]/u; // a figure or a sign says something too: +1 brings somebody, 80% is not sure
const left = (text, ...lists) => SAID.test(lists.reduce((v, list) => v.replace(list, ' '), text));
// A face or a hand goes with my hour only if it is a glad one; that of 周三加班😭 looks at Wednesday.
const FACES = /[\u{1F600}-\u{1F64F}\u{1F910}-\u{1F93E}\u{1F970}-\u{1F97A}\u{1FAE0}-\u{1FAE8}☹💀💩]/gu;
// fri 7, friday evening seven, seven in the evening: an hour without a mark, beside its day.
const HOUR = `(?:\\d{1,2}|${EN_HOUR})`, HOUR_LAST = new RegExp(`(?<=\\b(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?(?: morning| afternoon| evening| night)?,? )${HOUR}\\b(?!\\s*[:：.]\\d|\\s?[ap]\\.?m|\\s?o'?clock|号)|\\b${HOUR}(?= in the (?:morning|afternoon|evening))`, 'gi');
const ENDS = new RegExp(`(?<=${T}\\S*)(?<!我)不\\s*$`); // 能改周五 19:00 不
// `read` tells of each hour and day in a clause whether it is that of the card; `others`, how the others are called.
function atSheet(line, read, others) {
  const mine = [];
  if (OTHERS.test(line) || others.some((name) => /^\p{sc=Han}{3,}$/u.test(name) && line.includes(name.slice(-2)))) return null;
  for (const whole of line.replace(LEFT_OUT, ' ').replace(/…+|\.{2,}|。{2,}|、{2,}/g, '…，').replace(/(?:\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]*)+/gu, '$&，').split(/[，,。!！?？;；～~\n]|\.(?=\s|$)|(?<=\p{sc=Han}{2}) +(?=\p{sc=Han})/u)
    .flatMap((v) => v.split(/(?<=(?:周|星期|礼拜)[一二三四五六日天末].*)(?<![下这本])(?=(?:下下?|这|本)?(?:周|星期|礼拜)[一二三四五六日天末])/))) { // 周三不行周五七点吧
    const clause = whole.replace(PICTURE, ' '), { hours, days, parts } = read(clause), named = [...hours, ...days], rest = clause.replace(TIME, T).replace(DAY, T).replace(PARTS, T).replace(ENDS, '').replace(MOVE, ' ').replaceAll(T, ' ').replace(LAUGH, ' ');
    if (days.length ? !days.includes(true) : named.length ? !hours.includes(true) : !mine.length && /那天|当天|那时候?|\bthat (?:day|time|evening)\b/i.test(clause)) {
      if (!notThen(clause)) return null;
      continue;
    }
    if ([...named, ...parts].includes(false)) return null;
    if (named.length) mine.push(clause);
    if (mine.length && ((whole.match(FACES) ?? []).some((v) => !GLAD.test(v)) || TRAILS.test(clause))) return null;
    const said = rest.replace(ASKS, ' ');
    if (NOT_YET.test(clause.replace(ASKS, ' ')) || (named.length ? MINE_IS.test(said) || left(said, SOFT) : mine.length ? left(said, SUITS, SOFT) && !allYes(`好 ${rest.replace(THINGS, K).replace(/\s+/g, ' ').trim()}`) : left(said, SORRY, SOFT))) return null;
  }
  return mine.join(' ');
}
export function ownTime(was, card, words, { names, hers, mine: myName = hers, typed, at, zone, due, before, sheet }) {
  const alone = swap(words, names.map((n) => `@${n}`)).replace(/@[\w-]+(?:\/[\w-]+)?/g, ' '); // whom I call, but not what I say of them: @苏苏没空
  // 苏苏周五晚上七点有空 says when 苏苏 can, not that I can: a line that names somebody else is no yes of mine.
  if (DOUBT.test(words) || (sheet ? SAYS_NO.test(words) : TRAILS.test(words) || unhappy(words)) || swap(alone, names.filter((n) => !myName.includes(n)), '\0').includes('\0')) return false;
  const on = clock(due, zone), from = clock(typed, zone), next = (d) => (/^next/i.test(d.far) ? { ...d, far: '下' } : d); // next Friday is next week's
  const that = (text, when) => { const read = timesIn(text, when, zone), said = { ...read, days: read.days.map(next) }; return { ...said, other: said.times.some((m) => minutes(m) !== on.at || apart(halfOf(m), on.half)) || !said.days.every((d) => isThat(d, on, clock(when, zone))) }; };
  // 周五晚七点 is 周五晚上七点, and at seven is at 7; that the other time was none is said and done.
  // And 12月31日, as the card writes it, or Dec 31, is 31号, where that is its day or the day of the one before.
  const dated = (w) => { const day = /[月a-z]/i.test(w) && [on, before && clock(before, zone)].find((v) => v && isDate(w, v)); return day ? `${day.date}号` : w; };
  const line = swap(alone, names).replace(DATE, dated).replace(new RegExp(`(?<=\\bat )(?:${EN_HOUR})\\b`, 'gi'), number).replace(/(?<=[一二三四五六日天末号])([早晚])(?=\s*[\d一二两三四五六七八九十])/g, '$1上');
  const ofCard = (v) => { const w = that(v, typed); return { hours: w.times.map((m) => minutes(m) === on.at && !apart(halfOf(m), on.half)), days: w.days.map((d) => isThat(d, on, from)), parts: w.parts.map((p) => (p === 'morning') === (on.half === 'a')) }; };
  const said = sheet ? atSheet(line.replace(HOUR_LAST, (w) => `at ${number(w)}`), ofCard, names.filter((n) => !hers.includes(n))) : (line.match(CLAUSES) ?? []).filter((v) => { const w = that(v, typed); return !(w.other && NO.test(v.replace(NOT_NO, ' ')) && notThen(v) && !w.days.some((d) => isThat(d, on, from))); }).join(' ');
  if (!said) return false;
  const mine = that(said, typed), its = that(swap(card, names), at), half = mine.half ?? (before && clock(before, zone).half);
  // At another moment than the card before, whose time may stand in its words alone.
  const then = that(swap(was, names), at), changed = before ? Date.parse(before) !== Date.parse(due) : !then.times.length || !then.days.length || then.other;
  // Friday, said on a Friday, is today or in a week.
  return mine.times.length > 0 && mine.days.length > 0 && !mine.days.some((d) => !d.far && d.ahead == null && d.day === from.day) && mine.parts.every((p) => (p === 'morning') === (on.half === 'a')) && !mine.other && !its.other && [half, its.half ?? on.half].every((v) => v === on.half) && !waitsForTap(card, { names, hers }) && changed && [was, card].every((v) => oneTime(timesIn(v, at, zone))) && beside(was, before && clock(before, zone)) === beside(card, on) &&
    (sheet || !/[\p{L}\p{N}]/u.test(said.replace(TIME, ' ').replace(DAY, ' ').replace(PARTS, ' ').replace(LAUGH, ' ').replace(OFFERS, ' ')));
}

// The moment that words at 换到什么时候？ name, if they will be a yes to a result at it. ownTime itself says so, of two bare cards, for each hour and day that
// stand in them in any way; null where it takes none, or where the card before (`card`) has its hour in a word, "at seven", which no other is compared with.
export function momentIn(words, { typed, zone, before, card = '', ...about }) {
  const ofDay = (c) => c.at + (c.half === 'p' ? 720 : 0), from = clock(typed, zone), numbers = (words.match(new RegExp(`${ZH_HOUR}|\\b(?:${EN_HOUR})\\b`, 'gi')) ?? []).map(number);
  if (new RegExp(`\\bat (?:${EN_HOUR})\\b`, 'i').test(card) || new Set(numbers).size > 6) return null; // no moment has so many
  const bare = (at) => { const c = clock(at, zone); return `${new Date(c.days * 864e5).getUTCMonth() + 1}月${c.date}日 ${Math.floor(ofDay(c) / 60)}:${String(c.at % 60).padStart(2, '0')}`; };
  const at = (days, minute) => { const rough = Math.floor(Date.parse(typed) / 6e4) + days * 1440 + minute - ofDay(from); return new Date((rough + minute - ofDay(clock(rough * 6e4, zone))) * 6e4).toISOString(); }; // the clocks may have changed between
  const days = [...words.matchAll(DAY)].map((m) => dayOf(m, typed, zone)), dates = words.match(DATE) ?? [], hours = new Set(numbers.flatMap((n) => [n % 12, (n % 12) + 12])), parts = new Set([0, 15, 30, 45, ...numbers.filter((n) => n < 60)]);
  for (let ahead = 0; ahead <= 31; ahead += 1) {
    const on = clock(at(ahead, 720), zone);
    if (days.some((d) => isThat(d, on, from)) || dates.some((w) => isDate(w, on))) for (const hour of hours) for (const minute of parts) {
      const due = at(ahead, hour * 60 + minute);
      if (ownTime(bare(before), bare(due), words, { ...about, typed, zone, before, due, at: typed, sheet: true })) return due;
    }
  }
  return null;
}

// A card at another time than somebody had told their own agent: the weekday they named ('tue') if they named one and the card is on another, else 'time'. Null where it
// fits or any time would do, undefined where their words give none. Read clause by clause: a no to a day gives none, nor does a clause with anything in it but
// times, how one gives them and what the card is about: 周六出摊 is no time for trying it out. But where such a clause speaks of the card's own day, or of several, it may
// be one I named as well, 周三晚上可以，周四下午也行, and the card says nothing. shortcut: words and no sense; what it does not know says nothing.
const GIVES = /帮我|帮忙|问[问下]?|一下|[约找定选挑]个?|安排|时间|时候|大家|[他她]们?|都|左右|以[后前]|之[后前]|[前后]|(?<!一)起|到|或者?|[和跟]|最好|尽量|\b(?:find|set|plan|ask|see|them|everyone|every|all|any|anytime|time|day|after|before|from|or|later|onwards?|about|around|with|when|which|whether|if|only|have|can)\b/giu;
const FREE = /哪天都|什么时候都|随便|都[行可好]|\b(?:any ?(?:day|time)|whenever|whatever)\b/i, ANY_DAY = /(?:哪天|什么时候|几天|工作日)[都也]|随便哪天|随时|\b(?:any ?(?:day|time)|whenever)\b/i, BUT_THAT = /除了|\b(?:except|day but)\b/i, SPAN = /[到至~～–-]|\b(?:to|until|till|through)\b/i, LATER = /以后|之后|后|(?<!一)起|\b(?:after|from|onwards?|or later)\b/i, SOONER = /以前|之前|前|\b(?:before|by|until|till)\b/i, ROUGHLY = /左右|大概|差不多|约|\b(?:around|about)\b/i;
// 不行就周四 is a no to another day than Thursday, and 也不是不行 is none at all; 别周四 is one.
const A_DAY = `(?:${DAY.source}|${DATE.source})`, NO_NO = new RegExp(`不[行成](?:的话)?[就那再]*(?=${A_DAY})|不是不(?:行|可以|能)|\\b(?:if not|not busy|no plans|don'?t mind)\\b`, 'gi'), NOT_ON = new RegExp(`(?:别|不要)(?=${A_DAY})|别[约来定选排]|\\bnever\\b`, 'i');
const SPOKEN = new RegExp(`\\b(?!at \\d)(after|from|before|by|until|till|around|about|at|to) (${EN_HOUR}|\\d{1,2})\\b(?!\\s*(?:[:.]\\d|[ap]\\.?m|o'?clock))`, 'gi'), spoken = (text) => text.replace(SPOKEN, "$1 $2 o'clock"); // from five
export function notAsSaid(words, card, { names, typed, zone, due }) {
  const on = clock(due, zone), from = clock(typed, zone), now = on.at + (on.half === 'p' ? 720 : 0), about = new Set(wordsOf(plain(card, names))), given = [], any = { times: [], days: [], parts: [], dates: [], any: true };
  const thatDay = (v) => v.any || v.days.some((d) => isThat(d, on, from)) || v.dates.some((w) => isDate(w, on));
  let free = false;
  for (const clause of spoken(plain(words, names)).match(CLAUSES) ?? []) {
    const { times, days, parts } = timesIn(clause, typed, zone), dates = clause.match(DATE) ?? [], bare = clause.replace(TIME, ' ').replace(DATE, ' ').replace(DAY, ' ').replace(PARTS, ' ');
    if (!times.length && !days.length && !parts.length && !dates.length) { if (ANY_DAY.test(clause)) given.push(any); free ||= FREE.test(clause); continue; } // 哪天都行, but not 吃什么都行
    if (BUT_THAT.test(clause)) { if (!thatDay({ days, dates })) given.push(any); continue; } // 除了周四都行
    if (NO.test(clause.replace(NOT_NO, ' ').replace(NO_NO, ' ')) || NOT_ON.test(clause)) continue;
    const several = (days.length > 1 ? SPAN : days.length ? LATER : /$^/).test(bare); // 周三以后都行, 周三到周五
    if (wordsOf([SOFT, ASKS, SUITS, GIVES, LAUGH, PICTURE].reduce((v, list) => v.replace(list, ' '), bare)).some((w) => !about.has(w))) {
      if (several || thatDay({ days, dates })) return null;
      continue;
    }
    if (!times.length && several) { given.push(any); continue; }
    if (times.length || !days.length || !SOONER.test(bare)) given.push({ times, days, parts, dates, bare });
  }
  if (!given.length) return free ? null : undefined;
  const dated = given.filter((v) => v.any || v.days.length || v.dates.length), other = given.filter((v) => !dated.includes(v));
  const thatHour = ({ times, parts, bare }) => {
    if (!times.length) return !parts.length || (now >= 1020 && /晚[饭餐]|夜宵|\b(?:dinner|supper)\b/i.test(words)) || parts.some((p) => ({ morning: now < 720, noon: now >= 660 && now < 840, afternoon: now >= 720 && now < 1140, evening: now >= 1020 })[p]);
    const could = times.map((m) => { const at = minutes(m), half = halfOf(m) ?? (parts.length ? (parts.includes('morning') ? 'a' : 'p') : at < 420 ? 'p' : on.half); return at + (half === 'p' ? 720 : 0); }); // 五点 is five in the afternoon, 七点 in the half of the day the card is in
    if (times.length > 1 && SPAN.test(bare)) return could[0] <= now && could.at(-1) >= now;
    return could.some((v) => (LATER.test(bare) ? v <= now : SOONER.test(bare) ? v >= now : ROUGHLY.test(bare) ? Math.abs(v - now) <= 60 : v === now));
  };
  const hours = !other.length || other.some(thatHour);
  if (hours && (!dated.length || dated.some((v) => thatDay(v) && thatHour(v)))) return null;
  const named = dated.some(thatDay) ? [] : [...new Set(dated.flatMap((v) => (v.dates.length ? ['time'] : v.days.map((d) => (d.ahead == null && d.day !== on.day ? d.day : 'time')))))];
  return named.length === 1 ? named[0] : 'time';
}

// Whether what somebody tells their own agent while a card waits for their yes is about that card: a no to it, or another day or hour, or so much later. One clause that
// says so is enough, but nothing may stand in it except how one says that and what the card is about: 提醒我周五买灯 names a day for something else. In doubt it is not
// about the card, which stays as it is with every yes it has. shortcut: words and no sense; what it misses is a goal of its own, and a second card at worst.
const SO_MUCH = /(?:晚|早|推[迟后]|提前|延后)(?:[一二两三四半\d]+)?个?半?(?:小时|钟头|分钟|刻钟|点儿?|些)|\b(?:an|one|two|half an|\d+) (?:hours?|minutes?) (?:later|earlier)\b|\b(?:later|earlier)\b/giu, ELSEWHEN = /^\s*(?:那|还是|要不|能不能|可以|帮我)?(?:换个?(?:时间|日子)|改天|改个?(?:时间|日子|期)|换一?天)\s*[吧呗呀啊吗?？]*$|^\s*(?:maybe |rather |can we (?:find |do )?)?another (?:time|day)\b[\s?]*$/iu, CHANGES = /[改换挪调推移]|延后|提前|再|\b(?:push|shift|change|reschedule|switch|back|forward)\b/giu;
// Whether two cards speak of the same thing: beside their days and hours, the people and their places, they have a word in common, or one of them says nothing besides.
// shortcut: 搬桌子 and 搬家具 are two things to it, and then two cards stand; nobody's yes to hot pot is lost over the stall.
export function sameThing(a, b, names) {
  const [x, y] = [a, b].map((text) => new Set(wordsOf(swap([TIME, DATE, DAY, PARTS, placesOf(names)].reduce((left, list) => left.replace(list, ' '), text), names)).filter((w) => w.length > 1)));
  return !x.size || !y.size || [...x].some((w) => y.has(w));
}
// Once more, or one besides, is another matter than the card there is, 周日也试摆一次, and so is whatever keeps that one: 周四照旧. 再找个时间, 周日也行吗 and another day are the same thing at
// another time. What stands in a clause that says why a day will not do counts only where it can mean nothing else (AGAIN): 周四我还要加班, I have another thing on Thursday.
const AGAIN = /第[二三两](?!天)|[两三]次|都要(?=$|[的吧呀啊哈])|[再加多].{0,6}[一两二][次回场局顿趟个]|[再另]?加[一个]?[次场局顿]|照[旧常样]|(?<!别的|其[他它]|地[点方]|人|内容)不[变动]|留着|保留|\+ ?1|\b(?:(?:once|one) more|twice|2nd|(?<!(?:wait|just|in) )(?:a|the) second(?! of)|follow-?up|round two|repeat|besides|on top of|in addition|additional)\b/i;
// So is what goes on without me, or comes the time after: 你们先试, 不用等我, 约个下次.
const WITHOUT_ME = /[你他她]们(?:仨|俩|[两三四几]个)?(?:先|就|正常|继续)?(?:去|来|打|吃|开|试|看|玩|聚|搞|约|照)|别取消|照(?:打|吃|去|开|来|看|玩|试)|(?:不用|别|不必)[等管]我|别因为我|没有?我也|少我一个|下下?[次回].{0,8}(?:约|时间|哪天|什么时候)|约.{0,4}下下?[次回]|\b(?:go(?:es)? ahead|without me|don'?t wait|skip me|(?:count|leave) me (?:out|in)|(?:should|can) still|put me down|don'?t touch|next time|the next one|the one after|after that)\b/i;
const STAYS = /连着|(?:除了|除外|[之此以]外)(?!.{0,8}(?:都|随便|哪天))|\b(?:again|both|extra|apart from|keeps?(?! (?:the (?:place|rest|venue|hour|time)|it (?:at|in)|everything|all else))|stays?(?! at)|stands?|unchanged|still on|as (?:it is|is|planned))\b/i;
const ALSO = /也(?!都?[行好成可问叫喊找别]|方便|有空|没事)|又(?![改换变])|还(?:[要想]|有(?!哪|啥|什么|别|其))|每[周天个次]|再(?![找约定问挑选换改说看议晚早推])|另(?!外?[找约定问挑选换改])|\b(?:also|too(?! (?:early|late|soon|long|far|busy|tight|much|close|many))|as well|plus|weekly|every (?:week|\w+day)|another(?! (?:time|day|date|hour|morning|afternoon|evening|night|slot)))\b/i;
const NOT_THEN_WHY = /不(?:行|能|去|来|在|了|方便|合适|太行)|[去来赶抽]不[了开过]|没(?:空|时间|法)|有(?:事|课|约|安排)|有.{0,3}会(?![议儿])|加班|上班|上课|出差|开会|值班|考试|\b(?:can(?:'|no)?t|won'?t|doesn'?t|don'?t|isn'?t|not|busy|at work|working|shift|appointment|commitment|plans|i(?:'ve| have| got))\b/i;
const asked = (text) => text.replaceAll('’', "'").replace(/不[行成能]的话|\bif not\b/gi, ' ').replace(WHETHER, ' '); // 行不行 and 不行的话 say no no
export const onceMore = (text) => text.split(/[，,。.！!？?；;\n]|(?<=\p{sc=Han})\s+(?=\p{sc=Han})/u).some((v) => AGAIN.test(v) || WITHOUT_ME.test(v) || ((STAYS.test(v) || ALSO.test(v)) && !NOT_THEN_WHY.test(asked(v))));
// Whether somebody says of a thing that it is to be at another time, or that this one is no good: 周四我不行, 改到周日.
const MOVES = /[改换挪调推移]|提前|延后|(?:重新|另外?|再)[找约定挑排]|(?:别|其他|其它)的?(?:时间|时候|日子|天|晚上)|[晚早]一?[点些]|鸽|撞|pass|\b(?:move|push|shift|change|switch|earlier|later|different|other|else|another (?:time|day|date|night|evening|slot)|new (?:time|day|date|slot)|better|rather|bad|off|out|clash\w*|except|but)\b/i;
export const movesIt = (text) => { const bare = asked(text.replace(NOT_NO, ' ')); return NO.test(bare) || MOVES.test(bare); };

// Said by itself it takes back what I was about to ask of my agent. And a reason, 明天开会 or 今晚加班, says no to the card only where nothing else is asked for it:
// 明天开会，帮我准备资料 tells of my day.
const NEVER_MIND = /^\s*(?:那|还是|就)?(?:算了|不用了|later|never ?mind|not now)\s*[吧啊呀哈嘛]*\s*$/iu, PLAIN_NO = /不(?:行|可以|能|去|来|方便|合适|约|在)|不了|没(?:空|时间|法)|取消|\b(?:can(?:'|no)?t|cannot|won'?t|doesn'?t|don'?t|isn'?t|not|no)\b/iu;
const ERRAND = /^\s*(?:那|再|顺便|然后|你|麻烦|请)*(?:帮我|替我|给我|提醒|告诉|通知|[跟给].{1,6}[说发打回讲]|翻译|订|点个|准备|整理|总结)|^\s*(?:please |can you |could you |and )?(?:remind|tell|book|find|look up|translate|order|play|write|send)\b/iu;
export function aboutCard(words, card, about) {
  const its = (v) => { const { days } = timesIn(v, about.typed, about.zone); return Boolean(about.due) && days.length > 0 && days.every((d) => isThat(d, clock(about.due, about.zone), clock(about.typed, about.zone))); };
  // With 周四照旧, or a yes to its own day, that one stays whatever else is said: 周日再来一次, 周三ok 再约个周五的.
  if (NEVER_MIND.test(words) || onceMore(words) || words.split(/[，,。.！!？?；;\n]|(?<=[\p{sc=Han}a-z])\s+(?=\p{sc=Han})/iu).some((v) => v.trim() && (yesUnder(card, v.trim(), about) || (/(?:我[去来在到]|\bi(?:'m| am| will be) (?:in|there))$/iu.test(v.trim()) && its(v))))) return false;
  const off = offCard(card, about), known = new Set(wordsOf(plain(card, about.names))), clauses = spoken(plain(words, about.names)).match(CLAUSES) ?? [];
  const more = (v) => wordsOf([SO_MUCH, TIME, DATE, DAY, PARTS, CHANGES, ASKS, SOFT, SUITS, GIVES, LAUGH, PICTURE].reduce((text, list) => text.replace(list, ' '), v)).some((w) => !known.has(w));
  return clauses.some((v) => {
    if (ELSEWHEN.test(v)) return !off(v);
    if (notThen(v.replace(ASKS, ' '))) return !off(v) && (PLAIN_NO.test(v) || !clauses.some((w) => ERRAND.test(w) && more(w.replace(/(?:转告|告诉|通知|说|讲)(?:一?[声下])?|[帮替给]|\btell\b/giu, ' ')))); // 能不能周日 is no no
    const said = timesIn(v, about.typed, about.zone);
    if (about.due && said.days.length > 1 && said.days.some((d) => isThat(d, clock(about.due, about.zone), clock(about.typed, about.zone))) && !movesIt(v)) return false; // this Saturday and next Sunday
    return (said.times.length + said.days.length + said.parts.length > 0 ? off(v) : v.match(SO_MUCH) !== null) && !more(v);
  });
}

// A list in everyone's own words (`said` in proposeOutcome): what somebody typed is their yes to it as it stands, so the list is nothing but
// quotations. On top the question, whole, since "who can come" over the answers to "who can't come" turns them round; under it a line for
// each person, the name before the colon and then what they typed since they were asked, or that they have said nothing yet. Letters and
// numbers are compared; case, signs, faces and laughs are not. Whose line has not all they typed, and whoever asks back or is in doubt, is
// asked for the tap. So are all where one line is no quotation, or a home or money stands in the list.
//   wrote   { uid: { lines, sure } }: each thing they typed; `sure`: all of it is an answer to this
//   names   { uid: what this chat calls them }
const wordsIn = (v = '') => (v.normalize('NFKC').replace(/@\S+/g, ' ').replace(PICTURE, ' ').replace(LAUGH, ' ').toLowerCase().match(/\p{sc=Han}|(?:(?!\p{sc=Han})[\p{L}\p{M}\p{N}])+/gu) ?? []).join(' ');
// Whose row it is, by the name before its colon: one person's, or nobody's.
const rowOf = (row, names) => { const [, name, text = ''] = /^([^:：]+)[:：](.*)$/.exec(row.trim()) ?? [], who = Object.keys(names).filter((uid) => name && names[uid].some((v) => wordsIn(v) === wordsIn(name))); return { uid: who.length === 1 ? who[0] : null, text: text.trim() }; };
// Whether a text speaks of somebody, by any name they have here. The whole name of another with the same first name does not.
export const speaksOf = (text, uid, names, called = names[uid]) => {
  const low = (v) => v.toLowerCase(), first = (v) => low(firstName(names[v][0])), whole = Object.keys(names).filter((v) => first(v) === first(uid) && ![first(uid), low(names[uid][0])].includes(low(names[v][0]))).map((v) => names[v][0]), rest = low(swap(text, whole));
  return called.some((name) => swap(rest, [name]) !== rest); // Leo and Leo's, not a leopard
};
// What of a list speaks of everybody.
const TO_EACH = /^\s*(?:大家|所有人|每(?:个人|人|位)|你们|我们|咱们?|every(?:body|one)|all|each)\s*[:：]/i; // a row for all by its name, where 其他：纸巾 is about things
const EVERYBODY = /大家|每(?:个人|人|位)|人均|所有|全[体员部]|各[自人位]|你们|咱|我们|其[他它余]|剩下|没(?:来|说|带)的|都[要得由归]|\b(?:every(?:body|one)|each|all|we|us|our|you|others?|the rest|whoever)\b/i;
// Word for word, but for signs and laughs: a question stays one, and a doubtful face too.
const sameWords = (said, text) => wordsIn(said) === wordsIn(text) && /[?？]/.test(said) === /[?？]/.test(text) && unhappy(said) === unhappy(text);
const quotes = (lines = [], text) => Boolean(wordsIn(text)) && [lines.join('\n'), ...lines].some((v) => sameWords(v, text));
// Whom a list asks for a yes, by its rows: whoever's row is not a quotation of what they typed, and everybody whom such a row names; nobody else. Null is everybody: where such a row
// speaks of all, of money or of a home, unless it says whose, or where the line on top is not the question as it was asked. Somebody's own words ask nobody, whatever they say, and nor does a row that
// says that they have said nothing yet. `written`: whose first row is what they wrote for it themselves (withLine).
export function nodders(list, question, wrote, names, written = []) {
  const [head, ...rows] = list.split('\n').filter((v) => v.trim()), nods = new Set(), had = new Set(), all = Object.values(names).flat(), homes = placesOf(all);
  if (!wordsIn(head) || wordsIn(head) !== wordsIn(question.replace(FOR, ''))) return null;
  for (const row of rows) {
    const { uid, text } = rowOf(row, names), own = uid && ((written.includes(uid) && !had.has(uid)) || quotes(wrote[uid]?.lines, text) || UNSAID.test(text));
    had.add(uid);
    if (own) continue;
    const rest = row.replace(homes, ' '); // 阿乐家 asks Leo alone, whom the row speaks of, where nothing beside it costs: 阿乐家吃火锅，AA
    if (PRIVATE.test(rest) || NIGHTS.test(rest) || TO_EACH.test(row) || EVERYBODY.test(text || row) || (rest !== row && waitsForTap(row, { names: all }))) return null;
    for (const who of Object.keys(names)) if (who === uid || speaksOf(row, who, names)) nods.add(who);
  }
  return nods;
}
// Whether what somebody types into their own row is something for this other person to say yes to: it speaks of them, of everybody, of money or of a home.
export const concerns = (words, uid, names) => PRIVATE.test(words) || EVERYBODY.test(words) || speaksOf(words, uid, names);
// And whose words are their yes to it: those whom it asks for none, where their row is all that they typed since they were asked.
export function ownLines(list, question, wrote, names) {
  const nods = nodders(list, question, wrote, names), rows = list.split('\n').slice(1).map((row) => rowOf(row, names));
  return !nods ? [] : Object.keys(wrote).filter((uid) => { const all = wrote[uid].lines.join('\n'); return !nods.has(uid) && wrote[uid].sure && wordsIn(all) && rows.some((row) => row.uid === uid && sameWords(all, row.text)); });
}

// Who has said nothing yet, by a list: their row says so, or they were asked and have not answered (`silent`), and it does not speak of them.
export const unsaidIn = (list, names, silent = []) => [...new Set([...list.split('\n').slice(1).map((row) => rowOf(row, names)).filter(({ uid, text }) => uid && UNSAID.test(text)).map(({ uid }) => uid),
  ...silent.filter((uid) => !speaksOf(list, uid, names))])];
// Whether an answer says something for such a row: not that they do not know yet, and to who brings what no bare yes. Read bit by bit: 桌子我带，灯还没想好 does.
// shortcut: words and no sense, so it knows the ways of putting it off that somebody has written down, and of new ones not half; it is to refuse no real answer.
// What it takes wrongly stands under their own name, and goes with the message.
const NOT_KNOWN = /没(?:有)?(?:想好|想到|想|定(?!金)|决定|说|看|问(?!题))|不(?:知道|清楚|确定|一定|好说)|说不[好准]|得问|想一?想|看一?看|考虑|问一?问|问一?下|等我|等[等下会]|稍等|一会儿?(?:再|说|回)|晚(?:一?点|会儿?)(?:再|说|回|告诉|看)|待会|回头|到时候?(?:再|看|说)|再(?:说|看|想|定|议)|\b(?:not sure|no (?:idea|clue)|don'?t know|dunno|haven'?t (?:decided|thought|checked)|not (?:decided|said|yet)|let me (?:check|think|see|ask|get back)|(?:i'?ll|i will|will) (?:check|see|think|ask|let you know|tell you|get back)|later|tbd)\b/iu;
const ONLY_YES = /^(?:(?:我?都|那|就)?(?:行|可以|好|成|没问题|ok(?:ay)?|[嗯恩]|收到|知道了|随便|无所谓|听你们?的|yes|yep|yeah|sure|fine|great|sounds good|works(?: for me)?|anything|whatever|got it|noted)[的呀啊哦噢哈啦嘞呢吧滴哒\s]*){1,6}$/iu, BRINGS = /谁.{0,6}[带拿买出做]|谁.{0,4}负责|[带拿买](?:点|些)?(?:什么|啥)|\bwho\b.{0,12}\b(?:bring|get|buy|do|make|cook|drive)|\bbring/i;
// To who brings what more says nothing: a question back (ASKS_BACK), and what puts it off in other words, is busy, or has somebody else bring something (PUTS_OFF).
const ASKS_BACK = /(?:(?<![不也])[带拿买出做补][点些]?|[缺差少])(?:啥|什么)|[吗么]\s*\??\s*$|(?:行|好|可以|有|去)[不没]\s*\??\s*$|来着|\b(?:what|who|whose|which|how many|does any(?:one|body))\b|\?\s*$/iu;
const PUTS_OFF = /在(?:忙|开会|上课|上班|路上|地铁)|忙着|太忙|准话|看(?:情况|天气|心情|着办)|容我|三思|别催|(?:急|慌|催)(?:啥|什么)|[不别]急|还早|猜猜|抓阄|(?:这个?|好)问题|你们?先|(?:下班|回家|到家|回去|今晚|晚上|明[天早]|周[一二三四五六日])(?:以?后)?再?(?:给你|回你|告诉|跟你|答复|说)|^(?:能不能|可以|要不|不如)?(?:让(?!我)|(?:叫|喊)(?!我).{1,8}(?:带|拿|买|出|来|做|弄|搞|负责|去)|找(?:个|别|其他)?(?:人|谁))|\b(?:depends|busy|guess|(?:hang|hold) on|(?:one|a|in a) (?:sec|minute|moment|bit)|get back to|text you|tell you|ask me|(?:need|have|got) to check|good question)\b/iu;
const I_BRING = /我(?:这边|自己|[会能可也就都再去还]|可以|还是)?(?:来|带|拿|买|出|有|搬|扛|拎|背|做|写|包|管|负责|准备|打印|换|塞|揣|开|空手|不)|归我|交给我|\bi(?:'ll|'m|'ve| will| can| have| got)?\b.{0,16}\b(?:bring|take|get|got|have|do|make|buy|carry|cover|handle|own)/iu;
// Whether somebody says in it what they bring or do themselves, or that they bring nothing. Narrower than I_BRING, for a line that nobody asked for: 他帮我拿进去了 and "I have so many questions" are none.
const MY_PART = new RegExp('(?<![帮给替跟叫让陪和对把])我(?:这边|自己|家)?(?:[会能可也就都再去还先]|可以|还是|顺[路便]|早点|[今明]晚|[今明]天|周[一二三四五六日末]){0,4}(?:[带拿买搬扛拎端背做弄烤煮炒画写管送占]|出(?!来|去|门|发)|包(?!括)|有(?!点|时|种|人|事|课|空|没)' +
  '|来(?=\\p{sc=Han}?(?:$|[\\s，,。！!吧呀啊的])|[订做弄搞换带拿买写画])|负责|准备|打印|下单|搞定|空手)|归我|交给我|算我的|包在我|我搞定|空手[去来到]|不带了|(?:啥|什么|东西)(?:也|都|就)?不带|一起[拎带]|顺便[带买]', 'u');
const MY_PART_EN = new RegExp(["^(?:me|mine)\\s*[:：]", "\\b(?:i|we)(?:'ll| will|'d| can| could|'m (?:going to|gonna)| am going to)\\b.{0,16}\\b(?:bring|take|get|grab|do|make|bake|cook|buy|carry|cover|handle|own|pick up|order)", "^(?:ok(?:ay)?,? |so |uhh?,? |and )*(?:can|could|will|gonna|going to) (?:bring|grab|do|get|make|bake|buy|take)\\b", '\\bbringing\\b(?! (?:back|up|down))', '\\bbuying\\b', "\\b(?:nothing|something|\\w+) from (?:me|us|our side)\\b", '\\bput me down for\\b', '\\b(?:is|are) mine\\b', '\\bempty[- ]handed\\b', "\\b(?:can'?t|cannot|won'?t|not) (?:bring|have anything to bring)\\b", "\\bi'?m on (?:drinks|ice|snacks|food|dessert|music)\\b", "(?:^|[.!?,;] ?)(?:ok |so |uhh )*i(?:'ve got| have) (?!so |to |not |no |never |your |been |had |many )(?:(?:a|an|some|the|two|three|four|\\d+) )?[a-z-]+(?: [a-z-]+)?(?: and (?:(?:a|an|some|the|two|three|four|\\d+) )?[a-z-]+)?(?=$|[.!?,;])"].join('|'), 'i');
export const brings = (text) => { const words = text.replaceAll('’', "'").replace(/\b(i|we)(ll|m|ve)\b/gi, "$1'$2").replace(/\b(ca|wo)nt\b/gi, "$1n't"); // ill bring the frisbee
  return (MY_PART.test(words) && !/我不(?:太?行|能|去|想|来|可以)/.test(words)) || MY_PART_EN.test(words); };
// 灯和桌布, 蜡烛 30 个, "two chairs": a thing or two, and nothing else.
const NO_THING = /[被里上下去来说想看吃喝玩睡走跑要会能在有把给让从着过啥吗呢吧呀啊哦嗯哈了好不没这那是又太真很死我你他她它们都就也还再救命谁懂]/u, NO_THINGS = /\b(?:every|single|day|night|lol|with|to|up|down|out|me|you|he|she|it|we|they|i|so|why|what|when|where|how|is|was|are|am|be|no|not|yes|yeah|ok|okay|really|never|again|today|tonight|tomorrow|still|just|very|too|good|bad|nice|same|sorry|thanks|love|hate|this|that|hey|hi|wow|omg|haha|done|here|there|now|then|late|early|back|finally|exactly|true|help|please|pls|sure|maybe|tired|sleepy|bored|hungry|cold|hot|busy|sick|dead|crying)\b/i;
// One letter by itself is mostly how somebody feels, 困. With an aside behind them it takes two, or a number: "cash box + change, I'll go to the bank Friday".
const thing = (text) => { const bare = text.replace(PICTURE, ' ').replace(/[.!。！~～]+$/u, '').trim(); return /\p{sc=Han}/u.test(bare) ? bare.split(/[和、，,+＋\s]+/u).every((v) => /^[\d一二两三四五六七八九十几半]*[个把张条盏瓶箱袋包盒杯套件块只根副台桶]?(?:\p{sc=Han}{2,5}|[灯伞酒茶水米面糖冰锅碗鱼肉蛋盐醋布])[\d一二两三四五六七八九十几半]*[个把张条盏瓶箱袋包盒杯套件块只根副台桶]?$/u.test(v)) && !NO_THING.test(bare.replace(/[\d一二两三四五六七八九十几半]+[个把张条盏瓶箱袋包盒杯套件块只根副台桶]/gu, ''))
  : bare.split(/\s*(?:,|&|\+|\band\b)\s*/i).every((v) => /^(?:\d+ |[a-z]+ ){0,3}[a-z-]{3,}$/i.test(v)) && !NO_THINGS.test(bare); };
export const isThing = (text) => { const [first] = text.split(/[，,。.!！?？;；\n]/); return thing(text) || (/[和、+＋&\d]|[一二两三四五六七八九十][个把张条盏瓶箱袋包盒]|\b(?:and|two|three|four|five)\b/i.test(first) && thing(first)); };
export function isLine(text, question) {
  const bits = text.replace(PICTURE, ' ').replace(LAUGH, ' ').split(/(?<=[?？])|[，,。.!！~～;；\n]|\s+(?=\p{sc=Han})|(?<=\p{sc=Han})\s+|\s(?:but|and)\s/iu).map((v) => v.replace(/？/g, '?').replace(/^(?:[^\p{L}\p{N}]|(?:but|and)\s)+/iu, '').trim()).filter(Boolean); // what stands right after a question mark is no part of the next bit
  if (!BRINGS.test(question)) return bits.some((v) => !NOT_KNOWN.test(v));
  // Beside 晚点回你 the rest, 在忙, is no line either: after such a thing only what they bring themselves is; before it, 桌子，要几张？, all that says something.
  const empty = (v) => NOT_KNOWN.test(v) || ASKS_BACK.test(v) || (PUTS_OFF.test(v) && !I_BRING.test(v)), first = bits.findIndex(empty);
  return bits.some((v, i) => !empty(v) && !ONLY_YES.test(v) && (first < 0 || i < first || I_BRING.test(v)));
}
// Whether what somebody sent under a question answers it, in its own kind: where that wants a day or an hour, or a yes to one, with a day, an hour, a yes, a no or 随便; else with something they
// say themselves (isLine). It is false for a greeting, a laugh, 我看看 and what only asks back; null for what no word here places, such as 今天好热.
// shortcut: words and no sense, held to tests/fixtures/answers-under.json. What it takes wrongly takes the question from under their field too soon; what it misses leaves it there for three such lines (asksMe).
const HELLO = /^(?:大家|各位|你们|哈喽|哈罗|嗨|嘿|hi+|hey+|hello|早(?:上好|安)?|(?:中午|下午|晚上)好|晚安|在(?:吗)?|回?来了|收到|[谢多]谢你?|生日快乐|新年快乐|我?刚刚?(?:下班|下课|到家?|醒|起床?|睡醒|忙完|看到|开完会|洗完澡|吃完饭?)|(?:good )?(?:morning|evening|night+|afternoon)|x|happy (?:birthday|new year)|thanks?(?: you)?|just (?:got|woke|saw|finished)\b.*|back|all|everyone|guys|[了的呀啊哇哦哈~\s])+$/iu;
const WHICH = /[几哪谁啥]|什么|多[久少]|怎么|为何|\b(?:what|when|where|who|which|why|how)\b/i, OTHER_THAN_WHEN = /谁|什么(?!时候)|啥|哪(?![天晚])|多少|几(?![点号])|还是|\b(?:who|where|what(?! (?:time|day))|which(?! (?:time|day|evening|night))|how many|or)\b/i;
const YES_FIRST = /^(?:那|就|我|都|也|哦|噢|啊|应该|当然)*(?:行|可以|好(?=$|[的呀啊哇哒滴啦嘞勒咧哦噢喔哟哈吧呢就那我\s])|成|妥|没问题|没毛病|[嗯恩]+|要得|算我一个|[看听随]你们?(?:方便|的)?|你们?定|都?有空|(?:[能会]?[来去到]|能|会|要|中|可|冲)(?=$|[的呀啊哇哒滴啦嘞咧哦噢喔哟吧呢\s])|(?:ok+a?y?|yes|yep|yeah|yup|sure|fine|great|works|perfect|sounds|deal|i can|i'?m (?:in|free)|count me)(?![a-z]))/iu;
const A_TIME = '(?:(?:周|星期|礼拜)[一二三四五六日天末]|[今明后]天|[上下中]午|[早晚]上|[\\d一二两三四五六七八九十]+点?半?|\\w+day|to(?:day|night|morrow)|noon|morning|afternoon|evening|one|two|three|four|five|six|seven|eight|nine|ten)', TWO_TIMES = new RegExp(`${A_TIME}\\s*(?:还是|,? or)\\s*(?:(?:on|at) )?${A_TIME}|^or\\b`, 'giu'); // 周四还是周五 asks for nothing else than when
const SOME_DAY = /下下?个?周|周末|(?<!根)[一二三四五六七八九十]{1,3}(?:号|月)|\b(?:next week|weekend|half past \w+|(?:do|make it) \d{1,2})\b/giu;
const ONE_OF_TWO = /第[一二]个|[前后](?:者|一?[个天])|两[个天]都|\b(?:both|neither|whichever|whatever'?s|the (?:first|second|former|latter|other(?! (?:day|night|week))))\b/i; // to 周四还是周五？
const AGREES = /(?<!有)没(?:有|啥|什么)?(?:问题|意见)|问题不大|约起|走起|\b(?:no problem|absolutely|definitely|of course|either|let's do (?:it|that))\b/i; // a yes wherever it stands: 周四没问题
const AROUND = [LAUGH, TIME, DAY, PARTS, SOME_DAY, /有[课会事]|约了|休息|空着|不忙|左右|会儿|一点|估计|应该|可能|大概|[你我]家|算我一个|这周|真的?|满了|悬|[就都也只但不过得要会才还多半有点在呗]|\b(?:i'?m|out of town|whatever|any|time|you|class|have|really|bit)\b/giu, OFFERS, SOFT, SUITS, SORRY, VAGUE, new RegExp(`${AGREES.source}|${NO.source}`, 'giu')], MORE_NO = /^悬|满了|\bout of town\b/i;
const CHATTER = /[了好不没这那是又太真很死我你他她]|\b(?:so|too|very|is|was|were|are|be|been|has|had|it|this|that|i'?m|just|you|we|me|he|she|they|wants?|needs?|going|gone|home)\b/i; // to who brings what: 蜡烛 is one, 地铁又停了 is none
export function answersUnder(question, text) {
  const words = spoken(text.replaceAll('’', "'")).replace(/@\S+/g, ' ').replace(LAUGH, ' '), parts = (words.replace(PICTURE, ' ').match(CLAUSES) ?? []).map((v) => v.trim()).filter((v) => SAID.test(v) && !HELLO.test(v.replace(/[!！?？.。…]+$/, ''))), when = asksWhen(question);
  if (when && (HANDS.test(text) || yesTo(question, text) || (ONE_OF_TWO.test(words) && question.replace(TWO_TIMES, '') !== question) || parts.some((v) => {
    if (NOT_KNOWN.test(v) || (WHICH.test(v) && !FREE.test(v) && !AGREES.test(v))) return false;
    // A yes, a no or a day is an answer where that is nearly all of it: "my cat is on my homework and i'm not moving her" is none, nor is 周六那家店好吃. Of a day, 今天 alone says nothing (今天好热).
    const rest = AROUND.reduce((w, list) => w.replace(list, ' '), v.replace(AGREES, ' ').replace(NOT_NO, ' ')).match(/\p{sc=Han}|(?:(?!\p{sc=Han})[\p{L}\p{N}])+/gu) ?? [], times = [TIME, DAY, PARTS, SOME_DAY].flatMap((re) => v.match(re) ?? []);
    if (rest.reduce((n, w) => n + (/\p{sc=Han}/u.test(w) ? 1 : 1.5), 0) >= 3) return false;
    return YES_FIRST.test(v) || AGREES.test(v) || FREE.test(v) || NO.test(v.replace(NOT_NO, ' ')) || MORE_NO.test(v) || times.some((w) => !/^(?:今|today|tonight)/i.test(w));
  }))) return true;
  if ((!when || OTHER_THAN_WHEN.test(question.replace(TWO_TIMES, ' '))) && isAnswer({ text: parts.join('，') }, question) && isLine(parts.join('，'), question) && (!BRINGS.test(question) || parts.some((v) => I_BRING.test(v) || /[带拿买]/.test(v) || !CHATTER.test(v)))) return true;
  return parts.every((v) => NOT_KNOWN.test(v) || PUTS_OFF.test(v) || WHICH.test(v) || asksSomething(v)) ? false : null;
}
// The list with what this person says in their row, the last one where they had none. Without `words` they have said nothing.
// Whoever is called Leo and no more finds the row that has just that before its colon, though it is no yes of theirs while a Leo Kim is there.
// shortcut: two people of the very same whole name get a row for each time they write; tell them apart once that happens.
export function withLine(list, names, uid, words) {
  const isMine = (row) => rowOf(row, names).uid === uid || (row.split(/[:：]/)[0].trim() === names[uid][0] && Object.values(names).filter(([name]) => name === names[uid][0]).length === 1);
  const rows = list.split('\n'), chinese = /：/.test(rows.slice(1).join('')) || !/:/.test(rows.slice(1).join('')), at = rows.findIndex((row, i) => i > 0 && isMine(row));
  const own = words && rowOf(words, names), said = own?.uid === uid && own.text ? own.text : words; // who writes their name before it
  const line = `${at < 0 ? names[uid][1] : rows[at].split(/[:：]/)[0].trim()}${chinese ? '：' : ': '}${said ?? (chinese ? '还没说' : 'not said yet')}`;
  return (at < 0 ? [...rows, line] : rows.with(at, line)).join('\n');
}
