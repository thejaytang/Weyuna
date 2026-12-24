// A typed yes that counts as a tap on 可以: the rule and its limits (docs/CARD_AND_CHAT.md, "A typed yes"). Its lines are in
// tests/fixtures/typed-yes.json.
//
//   yesTo(question, answer, about)    what an agent asked, and everything the person has sent in this chat since, joined with "\n"
//   sameTime(question, card, about)   whether the card holds what that yes was given to
//   about: { names, asker, asked, typed, due }   all names shown in this chat; those of whoever asks and of the agent; when each was
//   written; the card's `due`. A name is taken out first (周一鸣 is no Monday); in the answer only the asker's and the agent's are.
//
// THE RULE. The question makes one offer: one exact time on one day. The answer is a yes, and beside it stands nothing but the question's
// own time and what friends add to a yes: see you then, I am free, I'll bring them, where do we meet, you choose the place, thanks, a
// laugh. Anything else waits for her tap, however kind it sounds. Nobody can list all the ways to take a yes back; what friends add to
// one is a short list. A missed yes costs a tap, a wrong one a friendship.
//
// THE LIMITS. All of them, or she is asked for her tap as today:
// 1. The question is the last thing dots wrote to her, and one offer: a yes to 你不行吧？ or "is out, right?" means no, 每周四 is no single
//    day, and a home or money always wait for the tap.
// 2. The card says no more than the question did: the same time, not a task, no home or money, and her name only if the question had it.
// 3. All she has sent since the question, up to my tap, is typed by her and is this yes. 行呀 and a minute later 不过我四点得走 is none;
//    neither is 行呀 and a voice message.
// 4. If somebody else asked something in between, she answered dots' message itself (回复), and only her replies to it are read.
// 5. When I tap, the time is still ahead.
// The same for 可以 typed under a card that waits for her: the card is the question.
// Her words stand on my card before I tap (小雅：行呀，在哪见？), so what the rule lets through I have read.

const T = '\ue000', NUM = '零一二三四五六七八九', ZH_HOUR = '二?十[一二三四五六七八九]?|[一二两三四五六七八九]|\\d{1,2}', HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), EN_HOUR = HOURS.join('|');
const number = (w) => { if (/^\d+$/.test(w)) return Number(w); if (HOURS.includes(w.toLowerCase())) return HOURS.indexOf(w.toLowerCase()) + 1; if (w === '两') return 2; const [tens, ones] = w.split('十'); return w.includes('十') ? (tens ? NUM.indexOf(tens) : 1) * 10 + (ones ? NUM.indexOf(ones) : 0) : NUM.indexOf(w); };
const TIME = new RegExp(`(${ZH_HOUR})\\s*点(?:钟|整)?(半|一刻|三刻|(?:\\d{1,2}|[二三四五]?十[一二三四五六七八九]?)分?)?|(\\d{1,2})\\s*[:：]\\s*(\\d\\d)(?:\\s?[ap]\\.?m\\b)?|\\b(\\d{1,2}|${EN_HOUR})\\s?(?:[ap]\\.?m\\b\\.?|o'?clock\\b)|\\bat (\\d{1,2})\\b(?!\\s*[:：]|\\s?[ap]\\.?m\\b)`, 'gi');
const BARE = new RegExp(`\\b(\\d{1,2}|${EN_HOUR})\\b`, 'gi'); // an hour only in an answer: "thursday 3 works"
const minutes = (m) => (number(m[1] ?? m[3] ?? m[5] ?? m[6]) % 12) * 60 + ({ 半: 30, 一刻: 15, 三刻: 45 }[m[2]] ?? (m[2] ? number(m[2].replace('分', '')) : Number(m[4] ?? 0)));
// Thursday, thurs, 周四 and, on a Wednesday, 明天 are one day.
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], DAY = /(下下?|这|本|上)?(?:周|星期|礼拜)([一二三四五六日天末])|(大后|后|明|今)(?:天|日|儿|晚上?|早上?)|(\d{1,2})[号日]|\b(?:(next) |this )?(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b|\b(today|tonight|tomorrow|tmrw?)\b/gi;
const dayOf = (m, at) => { const ahead = { 今: 0, 明: 1, 后: 2, 大后: 3 }[m[3]] ?? (m[7] ? (/^t(?:od|on)/i.test(m[7]) ? 0 : 1) : null);
  const day = m[2] ? ('日一二三四五六'.includes(m[2]) ? WEEK['日一二三四五六'.indexOf(m[2])] : m[2] === '天' ? 'sun' : m[2]) : m[6] ? m[6].slice(0, 3).toLowerCase() : m[4] ? `d${m[4]}` : at ? WEEK[(new Date(at).getDay() + ahead) % 7] : `+${ahead}`; return { day, far: /^(?:下|上|next)/i.test(m[1] ?? m[5] ?? '') ? (m[1] ?? m[5]) : '' }; };
const PARTS = /早上|早晨|上午|中午|下午|傍晚|晚上|(?<=[今明后])[早晚]|\b(?:morning|afternoon|evening|night|tonight|noon)\b/gi, partOf = (w) => (/早|上午|morning/i.test(w) ? 'morning' : /中午|noon$/i.test(w) && !/after/i.test(w) ? 'noon' : /下午|after/i.test(w) ? 'afternoon' : 'evening');

const swap = (text, names = [], put = ' ') => names.filter(Boolean).toSorted((a, b) => b.length - a.length).reduce((s, n) => s.replace(new RegExp(`(?<![a-z])${n.replace(/[^\p{L}\p{N}\s]/gu, '\\$&')}(?![a-z])`, 'gi'), put), text.replaceAll('’', "'"));
const FOR = /^\s*(?:帮[^:：]{0,24}问一下|asking for [^:：]{0,40})[:：]/i, plain = (text, names) => swap(text.replace(FOR, ' '), names).replace(/@\S*/g, ' ');
const PRIVATE = /(?<![大这那哪一几两每])家|钱|[百千万\d两]块|付|转账|地址|[¥€£$]|\b(?:home|house|your place|my place|address|pay|money|cash|euros?|dollars?|quid|bucks)\b/i;
const VAGUE = /还是|或|以[后前]|之[后前]|前后|左右|大概|每|天天|整天|全天|点半?[前后]|[\d点]\s*[-–~～到至]\s*[\d一二两三四五六七八九十]|\b(?:or|before|after|around|about|by|until|till|from|every|each|weekly|daily|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b|\d\s?ish\b/i;
const AGAINST = /[不没别]|取消|推迟|改期|\b(?:not|out|off|cancel\w*|skip|without|too (?:early|late))\b|n't\b/i, WHETHER = /(.)[不没]\1/g;
// The one offer in a question: minutes on a twelve-hour clock, and its day if it names one. Null if there is none, or more.
export function oneOffer(question, { names, asked } = {}) {
  const q = plain(question, names), times = [...q.matchAll(TIME)], days = [...q.matchAll(DAY)].map((m) => dayOf(m, asked));
  if (times.length !== 1 || new Set(days.map((d) => d.far + d.day)).size > 1 || (q.match(/[?？]/g) ?? []).length > 1 || VAGUE.test(q) || PRIVATE.test(q) || AGAINST.test(q.replace(WHETHER, ''))) return null;
  return { at: minutes(times[0]), days, parts: [...q.matchAll(PARTS)].map(([w]) => partOf(w)) };
}
export function sameTime(question, card, { names, asked, due } = {}) {
  const offer = oneOffer(question, { names, asked }), c = plain(card, names), times = [...c.matchAll(TIME)], on = due && new Date(due); if (!offer || PRIVATE.test(c) || times.length > 1) return false;
  const day = on ? [WEEK[on.getDay()]] : [...c.matchAll(DAY)].map((m) => dayOf(m, asked).day), at = times.length ? minutes(times[0]) : on ? (on.getHours() % 12) * 60 + on.getMinutes() : null;
  return at === offer.at && (!on || (on.getHours() % 12) * 60 + on.getMinutes() === at) && day.every((d) => !offer.days.length || offer.days.some((o) => o.day === d || (on && /^[+d]/.test(o.day))));
}

// What an answer may be made of.
const OH = '(?:的|呀|啊|哇|哒|滴|嘟|啦|嘞|勒|咧|哦|噢|喔|哟|哈)?', THEN = `(?:那天|那会儿?|那时候?|到时候?|那|就|我|正好|刚好|都|${T}|\\s)*`, CLAUSE = '[^\\s，,。！!～~？?\ue001不没别吗吧但什啥几多谁哪人来]', NOT = "(?!(?:but|if|not|no|unless|until|till|though|only|maybe|or|when|before|after)\\b|[a-z]+n't)", WORDS = (n) => `(?: ${NOT}[a-z']+){0,${n}}`;
const YES = [`(?:行|可以|好|成|妥|没问题|没毛病|ok+a?y?)${OH}(?![a-z])`, '[嗯恩]{2,}', '就?这么定[了啦]', `我?(?:能|会|准时?|一定|肯定)*到(?![时底处])${OH}`, `${THEN}(?:${T}|到时候?|那天|老地方)[\\s就]*见${OH}`, '不见不散',
  "\\b(?:yes|yep|yeah|yup|sure(?: thing)?|okay|perfect|great|deal|absolutely|definitely|of course|for sure|no problem|all good|sounds (?:good|great|perfect|lovely)|i'?m in|count me in|i'?ll be there|(?:i )?can (?:do|make)(?: it| that)?|(?:it|that) (?:does|would|is))\\b", "(?:\\bworks|\\bwould work|'d work|(?:\\bis|'s) (?:perfect|great|fine|good|ok|okay)|\\bsuits me|\\b(?:fine|good|great) (?:for|by|with) me)\\b(?: (?:perfectly|great|well|fine|for me|with me))*", `\\bsee (?:you|u|ya)(?: (?:then|there|on|at|${T}))*? ?(?:then\\b|${T})`];
const ADDED = [T, `${THEN}(?:没事|没别的事|有空|没课|没安排|不忙|不上班|休息|空着)${OH}`, `${THEN}(?:把${CLAUSE}{1,8})?(?:带(?:过?来)?|给你)${CLAUSE}{0,12}`, '(?:你们?来?定|听你的)(?:个|下)?(?:地方|地点)?[吧呗啦]?', '(?:咱们?|我们|那)?在?(?:哪[儿里]?|什么地方)(?:见面?|碰头|碰面|集合)?[呀啊呢]?[\\s？?]*', '半个?小时就?(?:够|足够)[了啦]?', `等你们?${OH}`, '(?:跟|和)\\s*[她他]?\\s*说(?:一声|一下)?|告诉\\s*[她他]?', '太好了|好耶|耶+|谢谢[你啦]?|辛苦[了啦]|记[下住]了|老地方|我|那|就|嗯|哦|噢|啊|呀|哇|诶|啦',
  `\\b(?:i )?can'?t wait(?: (?:to|for)${WORDS(6)})?`, `\\b(?:i'?ll |i will |i'?m |and )*bring(?:ing)?${WORDS(4)}`, `\\b(?:i'?m|i am) (?:totally |all )?free(?: (?:then|all day|that day|${T}))*`, '\\bsee (?:you|u|ya) (?:there|soon)', '\\bwhere(?: (?:shall|should|do) we meet| at)?\\b[\\s?]*', '\\bhalf an hour is (?:plenty|enough|fine)', "\\blooking forward(?: to (?:it|that|seeing you))?", `\\bthank(?:s| you) for${WORDS(4)}`, `\\b(?:talk|speak)(?: (?:then|soon|to you))+`, "\\b(?:for me|that|it|the|time|on|at|this|then|and|oh|ooh|hi|hey|hello|tell|her|him|aw+|yay+|thanks?|thank you|thx|please|nice|cool|lovely|awesome|x+)\\b"];
const SEP = /[\s,，。.、！!~～;；:：()（）"“”^—-]*/y, ECHO = new RegExp(`(?:[${T}\\s]+[？?]+)?`, 'y'), pieces = (list) => list.map((p) => new RegExp(p, 'iuy')), IS_YES = pieces(YES), IS_ADDED = pieces(ADDED);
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
const PICTURE = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]|[:;]-?[)DPp]+(?![a-z])/giu, LAUGH = /哈{2,}|嘿{2,}|嘻{2,}|\b(?:ha){1,4}h?\b|\blol\b/gi, HANDS = /👌|👍|🙆|🆗|✅/u, DOUBT = /[👎🙅🤷❌✋🤔🙄😅😬😒😑😐😕🙁😔😞😢😭😓😥🥲😩😫🤨]/u;
const THRICE = /([行好成])\1\1|(?:可以){4}|\b(\w+)\W+\2\W+\2\b/i, TRAILS = /…|\.\.|。。/; // 行行行 and 好好好 can be annoyed, "行…" is not sure

export function yesTo(question, answer, { names, asker, asked, typed } = {}) {
  const offer = oneOffer(question, { names, asked }), said = swap(swap(answer, asker), names, '\ue001').replaceAll('@', ' ').trim(); // another's name stays, and waits
  if (!offer || !said || said.length > 80 || PRIVATE.test(said) || DOUBT.test(said) || TRAILS.test(said) || THRICE.test(said)) return false;
  let other = false; const own = (ok) => { other ||= !ok; return ` ${T} `; };
  const words = said.replace(TIME, (...m) => own(minutes(m) === offer.at)).replace(/(?<=[今明后])[早晚](?!上)/g, (w) => { other ||= !offer.parts.includes(partOf(w)); return '天'; })
    .replace(DAY, (...m) => { const d = dayOf(m, typed ?? asked); return (/tonight/i.test(m[0]) && !offer.parts.includes('evening')) ? own(false) : own(offer.days.some((o) => o.day === d.day && (!d.far || d.far === o.far))); })
    .replace(PARTS, (w) => own(offer.parts.includes(partOf(w)))).replace(BARE, (w) => own((number(w) % 12) * 60 === offer.at))
    .replace(PICTURE, ' ').replace(LAUGH, ' ').replace(/\s+/g, ' ').trim();
  return !other && (words ? allYes(words) : HANDS.test(said));
}

// A list in everyone's own words (`said` in proposeOutcome): what somebody typed is their yes to it as it stands, so the list is nothing but
// quotations. On top the question, whole, since "who can come" over the answers to "who can't come" turns them round; under it a line for
// each person, the name before the colon and then what they typed since they were asked, or that they have said nothing yet. Letters and
// numbers are compared; case, signs, faces and laughs are not. Whose line has not all they typed, and whoever asks back or is in doubt, is
// asked for the tap. So are all where one line is no quotation, or a home or money stands in the list.
//   wrote   { uid: { lines, sure } }: each thing they typed; `sure`: all of it is an answer to this
//   names   { uid: what this chat calls them }
const UNSAID = /^(?:还没说|not said yet)$/i, wordsIn = (v = '') => (v.normalize('NFKC').replace(/@\S+/g, ' ').replace(PICTURE, ' ').replace(LAUGH, ' ').toLowerCase().match(/\p{sc=Han}|(?:(?!\p{sc=Han})[\p{L}\p{M}\p{N}])+/gu) ?? []).join(' ');
export function ownLines(list, question, wrote, names) {
  const [head, ...rows] = list.split('\n').filter((v) => v.trim()), own = new Map();
  if (!rows.length || PRIVATE.test(list) || !wordsIn(head) || wordsIn(head) !== wordsIn(question.replace(FOR, ''))) return [];
  for (const row of rows) {
    const [, name, text = ''] = /^([^:：]+)[:：](.*)$/.exec(row.trim()) ?? [], who = Object.keys(names).filter((uid) => name && names[uid].some((v) => wordsIn(v) === wordsIn(name)));
    if (who.length !== 1) return [];
    const { lines, sure } = wrote[who[0]], words = wordsIn(text), all = lines.join('\n');
    if (words ? ![all, ...lines].some((v) => wordsIn(v) === words) && !(UNSAID.test(text.trim()) && !wordsIn(all)) : true) return [];
    own.set(who[0], sure && wordsIn(all) === words && !/[?？]/.test(all) && !DOUBT.test(all));
  }
  return [...own].filter(([, yes]) => yes).map(([uid]) => uid);
}
