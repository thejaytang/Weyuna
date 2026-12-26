import { t, language } from './i18n.js';

// What someone is called in a sentence: the first word of their name that is one, so "🌿 Ava" is Ava.
export const firstName = (name) => name.split(' ').find((word) => /[\p{L}\p{N}]/u.test(word)) ?? name;
// First names that two of these people have, in small letters. There each of them goes by the whole name, and the first alone tells nobody who is meant.
export const sharedFirst = (names) => new Set(names.map((v) => firstName(v).toLowerCase()).filter((v, i, all) => all.indexOf(v) !== i));

// What the row for notifications and sounds says: off only where both are.
export const eitherOn = (...switches) => (switches.some(Boolean) ? 'On' : 'Off');

// How long ago, in the largest unit that fits: 刚刚, 5 分钟前, 2 小时前, 3 天前. Intl writes the Chinese without the space the interface has.
export function agoText(iso, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000), [n, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  return n < 1 ? t('just now') : new Intl.RelativeTimeFormat(language).format(-n, unit).replace(/^\d+(?=\p{Script=Han})/u, '$& ');
}

// Whom the @ list offers: the people of this chat, by name (the username only tells two of the same name apart), and my own agents, which
// it never leaves out. Nobody calls another one's agent.
export function mentionChoices(chat, users, viewer, query, mine = []) {
  const q = query.toLowerCase(), people = users.filter((u) => u.id !== viewer && chat.memberIds.includes(u.id));
  const row = (uid, label, note, keys, other) => ({ uid, label, note, rank: keys.includes(q) ? 0 : keys.some((s) => s.startsWith(q)) ? 1 + other : keys.some((s) => s.includes(q)) ? 2 + other : null });
  const own = mine.map((uid) => row(uid, uid.split('/')[1], t('Your agent'), [uid.split('/')[1], uid], 2)).filter((r) => r.rank !== null);
  const all = [...people.map((u) => row(u.id, u.name, people.some((v) => v !== u && v.name === u.name) ? `@${u.username}` : '', [u.name, u.username, u.id].map((s) => s.toLowerCase()), 0))
    .filter((r) => r.rank !== null), ...own].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, language));
  const shown = [...own, ...all.filter((r) => !own.includes(r))].slice(0, 6);
  return { rows: all.filter((r) => shown.includes(r)), total: all.length };
}

// A web address goes to the first space, or to punctuation as Chinese writes it, which follows without one. An @ in one mentions nobody, nor
// does one in the path after a host written without its "https://", or in an e-mail address.
const PART = '[^\\s\\u3000-\\u303f\\uff01\\uff08\\uff09\\uff0c\\uff1a\\uff1b\\uff1f\\u201c\\u201d]';
const ADDRESS = `https?://${PART}+`, AT = `(?<![a-z0-9._%+@-]|\\.[a-z]{2,}(?::\\d+)?/${PART}{0,200})@`;
const UID = '[a-z0-9_]+(?:/[a-z0-9_-]+)?', ENDS_IN_ADDRESS = new RegExp(`${ADDRESS}$`, 'i'), TYPED = new RegExp(`${AT}([\\p{L}\\p{M}\\p{N}_/-]*)$`, 'iu');

// The mention the caret is in. What follows the caret belongs to it only as far as a UID goes, and not right after the "@": put in
// front of words already there, it took them along.
export function mentionAt(value, caret) {
  const match = TYPED.exec(value.slice(0, caret));
  if (!match || ENDS_IN_ADDRESS.test(value.slice(0, match.index))) return null;
  return { start: caret - match[1].length - 1, end: caret + (match[1] ? /^[a-z0-9_/-]*/.exec(value.slice(caret))[0].length : 0), query: match[1] };
}

// A mention is kept by ID, as agents need it, and read and written by name ("@Leo Martin", "@Leo's muse"): the ID of someone
// whose name is in Chinese is "guest" and a number.
const MENTIONED = new RegExp(`${ADDRESS}|${AT}(${UID})`, 'gi');
export const withNames = (text, mentions = [], nameOf) => text.replace(MENTIONED, (all, uid) => (mentions.includes(uid) ? `@${nameOf(uid)}` : all));

// A name without the remark in brackets at its end, as a made-up friend's has one.
export const bareName = (name) => name.replace(/\s*[(（][^()（）]*[)）]$/, '');

// Where a name ends: words of these scripts follow it without a space. After any other name a letter or a digit means a longer one.
const UNSPACED = '[\\p{sc=Han}\\p{sc=Hira}\\p{sc=Kana}\\p{sc=Hang}\\p{sc=Thai}\\p{sc=Laoo}\\p{sc=Khmr}\\p{sc=Mymr}]';
const NAME_ENDS = `(?!(?!${UNSPACED})[\\p{L}\\p{M}\\p{N}_@]|[/-](?!${UNSPACED})[\\p{L}\\p{N}]|\\.[a-z0-9])`;

// What was written, by ID, and whom it mentions, picked from the list or typed: `who` holds [uid, name] of everyone here who can be
// mentioned, and [null, name] of those who are here but cannot be. A person's first name will do. A name two of them share mentions nobody,
// and an ID is never someone else's name.
export function mentionsIn(text, who) {
  const keys = new Map(), mentions = new Set(), key = (v) => v.toLowerCase().replaceAll('’', "'"); // a phone types ’
  for (const [uid, name] of who) {
    const names = uid?.includes('/') ? [name] : [name, firstName(name)];
    for (const k of new Set(names.map(key))) keys.set(k, keys.has(k) && keys.get(k) !== uid ? null : uid);
  }
  for (const [uid, name] of who) { // where nobody else is called that
    const k = key(bareName(name));
    if (k && !keys.has(k)) keys.set(k, uid);
  }
  for (const [uid] of who) if (uid) keys.set(uid, uid);
  if (!keys.size || !text.includes('@')) return { text, mentions: [] };
  const any = [...keys.keys()].sort((a, b) => b.length - a.length)
    .map((v) => v.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replaceAll("'", "['’]")).join('|');
  const words = text.replace(new RegExp(`${ADDRESS}|${AT}(${any})(?:(?<=${UNSPACED})|${NAME_ENDS})`, 'giu'), (all, name, at) => {
    const uid = name && keys.get(key(name));
    if (!uid || (mentions.size === 32 && !mentions.has(uid))) return all; // as many as the server takes
    mentions.add(uid);
    // What follows must not read as more of the ID, nor a mention after it as part of an e-mail address.
    return `@${uid}${(uid.includes('/') ? /^[\w@-]/ : /^[\w@]|^\/[\w-]/).test(text.slice(at + all.length)) ? ' ' : ''}`;
  });
  return { text: words, mentions: [...mentions] };
}

// My own agent called by name in what I write: "@dots" wherever it stands, or "dots, …" at the start. The rest is then for it alone;
// "dots 说周六可以" is said to friends.
export function calledAgent(text, uids) {
  for (const uid of uids) {
    const name = uid.split('/')[1], call = [...text.matchAll(new RegExp(`${ADDRESS}|^\\s*${name}\\s*[,，:：]|${AT.slice(0, -1)}[@＠](?:${uid}|${name})${NAME_ENDS}[,，:：]?`, 'giu'))].find(([v]) => !/^http/i.test(v));
    if (call) return { uid, words: [text.slice(0, call.index), text.slice(call.index + call[0].length)].map((v) => v.trim()).filter(Boolean).join(' ') };
  }
  return null;
}

// The same without a comma, "dots 帮我问一下…" or "dots ask Leo…": asked to do something, it is meant; talked about, or as something that
// is done, it is not. Only a whole line says which. shortcut: words and no sense, held to the 55 lines of tests/fixtures/asks-by-name.json;
// what it misses goes out as a message, what it takes wrongly comes back with one tap.
export function asksByName(text, uids) {
  for (const uid of uids) {
    const call = text.match(new RegExp(`^\\s*${uid.split('/')[1]}(?:\\s*(?:你|请|麻烦你?|能不能|去|再|先)?(?:(?:帮|替|给我|提醒|告诉|问(?!我))(?!(?:我|你)?\\S{0,2}(?:了(?!解)|过|的(?=$|[\\s，。！!,.~～哈])))` +
      '|([问找查看讲说约催记])(?:\\1|一\\1|一?下))|\\s+(?:please\\s+|can you\\s+|could you\\s+)?(?:ask|tell|remind|find|help|check)\\b)', 'iu'));
    if (call) return { uid, words: text.trim().slice(uid.split('/')[1].length).trim() };
  }
  return null;
}

// Whom of these people, [uid, name] each, a goal wants asked where it means only some of them: "问问阿乐和苏苏", "ask everyone but Ava".
// Nobody where it names none, or all. shortcut: a name counts after a word that asks, or keeps from, and after another that does; the box
// says of anything else that everybody is asked, which my agent, reading the sentence, may know better.
const ASKS_THEM = /(?:问[问下]?|问一[问下]|找|约|喊|叫上?|提醒|告诉|通知|催[催下]?|催一下|跟|和|@|\b(?:ask|tell|remind|invite|nudge|with|get)\s)\s*$/i;
const NOT_THEM = /(?:(?<!特)别|(?<!要)不要|不用|先不|瞒着|除了|不让)[告诉让跟问和对叫给\s]*$|\b(?:don['’]?t|do not|not|without|except(?: for)?|(?:every(?:one|body)|all) but|keep it from)\s+(?:(?:tell(?:ing)?|ask(?:ing)?|let|to)\s+)?$/i;
const TOO = /^\s*(?:、|，|,|和|跟|与|及|还有|以及|&|and|or|或者?)?\s*(?:and\s+)?$/i;
export function goalAsks(text, who) {
  const found = who.flatMap(([uid, name]) => [...new Set([bareName(name), firstName(name)])].filter((v) => v.length > 1).flatMap((v) =>
    [...text.matchAll(new RegExp(`(?<![\\p{sc=Latin}\\p{N}_])${v.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}${NAME_ENDS}(?!的|家|那边|['’]s)`, 'giu'))].map((m) => ({ uid, at: m.index, end: m.index + v.length })))).sort((a, b) => a.at - b.at || b.end - a.end);
  let last = null;
  const asked = new Set(), apart = new Set();
  for (const { uid, at, end } of found) {
    const before = text.slice(0, at), too = last && at >= last.end && TOO.test(text.slice(last.end, at)), to = NOT_THEM.test(before) ? apart : too ? last.to : ASKS_THEM.test(before) ? asked : null;
    if (to) (last = { end, to }).to.add(uid);
  }
  const all = who.map(([uid]) => uid), some = asked.size ? all.filter((uid) => asked.has(uid) && !apart.has(uid)) : apart.size ? all.filter((uid) => !apart.has(uid)) : [];
  return some.length < all.length ? some : [];
}

// Whether I made `now` out of `was`: it holds it, or still begins and ends with most of it. Wiped and written anew, it does neither.
export function madeFrom(was, now) {
  was = was.trim();
  let start = 0, end = 0;
  while (start < was.length && was[start] === now[start]) start++;
  while (end < was.length - start && was.at(-1 - end) === now.at(-1 - end)) end++;
  return now.includes(was) || start + end >= was.length / 2;
}

// Whether what I wrote to one of them still asks what that question asked them all: 周六谁带什么？ is 周六你带什么呀 then. By half of the words that say what it is about; a day, or whom it asks, does not.
const NO_MATTER = /[谁你您我他她它们的了吗呢吧呀啊哦嘛哈都也就还有没是在要会能]|什么|啥|大家|可以|哪[天个里儿]?|几[点号个]?|多少|怎么|周[一二三四五六日天末]|今[天晚]|明[天晚]|\b(?:who|what|when|where|which|how|do|does|did|is|are|will|can|could|you|your|i|me|we|it|the|an?|on|at|in|to|for|of|and|or|please|hey|hi|(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow|everyone|everybody)\b/giu;
const matterOf = (text) => text.toLowerCase().replace(NO_MATTER, ' ').match(/\p{sc=Han}|(?:(?!\p{sc=Han})[\p{L}\p{N}]){3,}/gu)?.map((v) => v.slice(0, 4)) ?? []; // bring, brings, bringing
export const asksTheSame = (was, now) => { const about = matterOf(was), said = matterOf(now); return madeFrom(was, now) || (about.length > 0 && about.filter((v) => said.includes(v)).length * 2 >= about.length); };

// Whether a line asks its readers something: by its question mark, or by words that do.
// shortcut: words and no sense, tried on six made-up chats (tests/fixtures/open-question.json): it misses 周六带啥 and takes a question in
// jest for one. Let my agent say which line asks, once it reads the chat for that.
const ASKS_ZH = /吗|[么呢]\s*[！!~～。]*\s*$|(?:谁|哪|几[点号个张杯]|周几)(?!\S?都(?:行|可以|别|好))|多少|怎么|什么时候|([行有要来能会是可])不\1|有没有|报一?下|报个|回一?下|回一?声|说一声|投一?下|接龙/;
const ASKS_EN = /(?:^|[.!,;:]\s*|\b(?:so|and|but|ok|okay|hey|hi|guys|all|everyone|also|then)\s+)(?:who|whose|which|where|any(?:one|body)|what(?:'s|\s+(?:time|day|do|does|is|are|about|if))|how(?:'s|\s+(?:many|much|about|long|do|does|is|are))|when\s+(?:do|does|is|are|can|shall|should|will)|(?:can|could|shall|should|will|would|are|do|did)\s+(?:you|we|any|every)\w*|let me know)\b/i;
export const asksSomething = (text) => /[\p{L}\p{N}]/u.test(text) && [/[?？]/, ASKS_ZH, ASKS_EN].some((words) => words.test(text.replaceAll('’', "'")));

// Whether what stands in my box when I turn to my agent is itself what I want asked, as 周六谁带什么？ or 问问大家带什么 is: then what a friend asked me
// does not come along. A question about their words, 这是什么意思？ or 怎么回？, needs them. shortcut: words and no sense; what comes along stands over the box, and
// goes with its ×, until my agent reads what I mean.
const ABOUT_THEIRS = /这(?!周|个?(?:周末|星期|礼拜|月)|次|几?天|两天|会儿)|那(?=[句条个张段]|是)|它|意思|翻译|解释|说的|写的|怎么(?:回(?!来|去|家)|说|答)|回(?=复|一?下|[他她]|个|信|话)|答应|\b(?:this(?! (?:week|month|morning|afternoon|evening|time|year|mon|tue|wed|thu|fri|sat|sun))|that|it|means?|reply|answer|respond|says?|said|translate|explain)\b/i;
const ASKS_ALL = /问[问一下]{0,2}(?:大家|所有人|群里)|\bask (?:every(?:one|body)|them all|the others)\b/i;
export const asksOthers = (text) => (asksSomething(text) || ASKS_ALL.test(text)) && !ABOUT_THEIRS.test(text);

// Whether somebody confides in me here: heartache, illness, death, a secret, money. That is for me to answer, and no agent of mine is
// offered for it. shortcut: words and no sense, so it makes that rarer and not impossible.
const CONFIDES = new RegExp('分手|分开吧|离婚|提了离|出轨|吵架|吵翻|我们散了|掰了|不要我了|睡不着|失眠|难受|想哭|(?<![吃笑帅美])哭了|抑郁|撑不住|不舒服|怀孕|我有了|流产|没保住|住院|急诊|化疗|手术(?!刀)|确诊|癌|恶性|结节|复[查发]|查出来|不想活|心理医生|戒[酒烟]|去世|过世|葬礼|[爸妈爷奶公婆姥哥姐弟妹].{0,3}(?:走了|不行了|进去了)|出事了' +
  '|别告诉(?!我)|别(?:往外|说出去)|别[跟和让].{1,5}(?:说|提|讲|知道)|不要告诉|只[跟和告]诉?你|就你知道|瞒着|保密|没告诉|喜欢上|在一起了|借.{0,4}[钱块千万]|手头紧|周转|欠了|房租|被裁|裁员|被开了|不要我|失业|离职|考砸|被拒|被骗|报警|打我' +
  "|\\b(?:br(?:oke|eak(?:ing)?|oken) up|split up|break-?up|left me|cheat\\w*|divorc\\w*|can(?:['’]?t|not) sleep|crying|depress\\w*|antidepress\\w*|therap\\w*|pregnant|abortion|miscarr\\w*|lost the baby|hospital|icu|surgery|diagnosed|biopsy|a lump|cancer|dementia|relapsed|feel(?:ing)? sick|see a doctor|died(?! laughing)|passed (?:away|this|last|yesterday)|kill myself|funeral|don['’]?t (?:tell(?! me)|mention)|not a word to|nobody knows|no idea yet|between (?:us|you and me|ourselves)|keep (?:it|this|that) (?:to yourself|quiet)|lend me|can['’]?t pay|i owe|(?:lost my|got) (?:job|fired)|fired|quitting|laid off|hits me)\\b", 'i');
export const confides = (text) => CONFIDES.test(text);

// What these people have answered in the chat since this line, themselves or through an agent, and who of them has not. `said`: what
// everyone there reads. A laugh or a face alone is no answer, nor is a line that only asks something back: whoever wrote it is asked again.
// A 👍 or 👌 is one where the question was whether it suits.
export const LAUGHS = /[哈嘿嘻呵]+|\b(?:a?(?:ha+)+h?|(?:he){2,}h?|h{2,}|lo+l|lmf?ao|233+)\b/giu;
const SUITS = /吗|([行有要来能会是可])不\1|[好行]吧|(?:^|[.!,;:]\s*|\b(?:so|and|but|ok|okay|hey|hi|guys|all|everyone|also|then)\s+)(?:can|could|shall|should|will|would|are|is|do|does|did)\s|\b(?:ok(?:ay)?|all ?right)\s*[?？]/i;
export const saysSomething = (m, question = '') => Boolean(m.attachments?.length) || /[\p{L}\p{N}]/u.test(m.text.replace(LAUGHS, '')) || (/👍|👌/u.test(m.text) && SUITS.test(question));
export const isAnswer = (m, question = '') => saysSomething(m, question) && (Boolean(m.attachments?.length) || !onlyAsks(m.text, question));
// 还醒着吗, 几点开始？ But a question can be the answer: with something of one's own (我带灯行吗, 桌子可以吗, 要不周五？), with a yes in it, with a day
// where the question is which, or with one of the things it lets choose from.
// shortcut: words and no sense. What it takes for an answer wrongly is not reminded; who only asked back is, once.
const CALLS = /^(?:@[^@\s]+|各位|大家|你们|[亲诶哎欸喂嗨嗯啊哦噢咦]|对了|话说|哈喽|请问|hey|hi|hello|guys|all|everyone|btw|so|oh|um+|sorry|wait)+$/i; // no + within the +: 啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊好看 would be tried in every way there is
const OWN = /我(?!们)(?=来|带|拿|买|出|有|可以|能|去|行|到|想|要|就|也|家|只|应该|大概|可能|不|没|定|订|做|开|负责)|要不(?!要)|不如|.(?:行|可以|好)[吗么嘛不]|\bi\b|\bi'(?:ll|d|m|ve)\b|\b(?:how|what) about\b|\b(?:would|is|are) .+ (?:ok|okay|fine|work|help|do)\b/i;
const YES = /^都?(?:行(?!不行)|可以(?!吗|么|不)|好(?!不好|吗|几|多|像|久)|没问题)|^(?:ok|okay|yes|yeah|sure|fine|works)\b/i, WHEN = /哪[天晚]|几[点号]|周几|什么时候|\bwhen\b|\bwh(?:at|ich) (?:time|day|evening|night|date|weekend)\b/i;
const DAY = /[周期拜][一二三四五六日天末]|[今明后]天|[今明]晚|\d{1,2}\s*[点号日:：]|[一二两三四五六七八九十]点|\b(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?|today|tonight|tomorrow|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|\d{1,2})\b/i;
const HOUR = /[\d一二两三四五六七八九十]\s*点|\bat (?:\d|noon|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|\d\s?(?:am|pm|o'clock)\b/i;
// Whether a question wants a day or an hour, or a yes to one, or one of two: 周四还是周五？
export const asksWhen = (question) => WHEN.test(question) || ((SUITS.test(question) || /还是|\bor\b/i.test(question)) && (DAY.test(question) || HOUR.test(question)));
function onlyAsks(text, question) {
  const bare = (v) => v.replace(/[^\p{L}\p{N}@/]/gu, ''), parts = text.replaceAll('’', "'").split(/(?<=[?？!！。.;；\n])|[,，、]|\s+(?=\p{sc=Han})|(?<=\p{sc=Han})\s+/u).map((v) => v.trim()).filter((v) => bare(v.replace(LAUGHS, '')) && !CALLS.test(bare(v)));
  if (!parts.length) return /[?？]/.test(text);
  // The question is when, or names an hour itself.
  const time = WHEN.test(question) || SUITS.test(question) || HOUR.test(question);
  return parts.every((v) => (asksSomething(v) || /(?:了没有?|在不在)[呢呀啊]?$/.test(bare(v))) && !OWN.test(v) && !YES.test(v)) && !(time && DAY.test(text)) &&
    !(/还是|\bor\b/i.test(question) && parts.some((v) => question.includes(bare(v).replace(/[吧啊呀呢嘛]+$/, ''))));
}
const personOf = (m) => m.senderId.split('/')[0];
export const answersTo = (said, id, uids, counts = isAnswer) => {
  const at = said.findIndex((m) => m.id === id);
  return said.slice(at + 1).filter((m) => uids.includes(personOf(m)) && counts(m, said[at]?.text));
};
// A list has a row for each person, their name before a colon. Whether this row says that somebody of these names has said nothing yet.
export const UNSAID = /^(?:还?没(?:有)?(?:说|回|回复|答|回答)|(?:has )?not (?:said|answered|replied)(?: anything)? yet|no (?:answer|reply) yet)$/i;
export function saysNothing(row, names) {
  const [, name, words] = /^([^:：]+)[:：](.*)$/.exec(row) ?? [], key = (v) => v.normalize('NFKC').trim().toLowerCase();
  return Boolean(name) && UNSAID.test(words.trim()) && names.some((v) => key(v) === key(name));
}
// Where an agent asked for its owner it may go on asking: then each has yet to answer what it asked them last, everybody, by name, or in
// answer to them.
export const silentSince = (said, id, uids) => {
  const at = said.findIndex((m) => m.id === id), first = said[at], more = !first?.senderId.includes('/') ? [] : said.slice(at + 1).filter((m) => m.senderId === first.senderId && asksSomething(m.text) &&
    (m.replyToId === id || !m.goalId || m.goalId === first.goalId));
  const asked = (uid) => more.findLast((m) => (m.mentions?.length ? m.mentions.includes(uid) : m.replyToId === id || said.some((v) => v.id === m.replyToId && personOf(v) === uid))) ?? { id };
  return uids.filter((uid) => !answersTo(said, asked(uid).id, [uid]).length);
};

// The newest message that asks me something, by name or, in a chat of two (`alone`), at all, as long as nothing came from my side since:
// "good night" of the evening before is nothing that a wish of mine goes on. `confided`: around it they told me what is for me to answer.
export function questionToMe(said, me, alone) {
  const since = said.slice(said.findLastIndex((m) => personOf(m) === me) + 1), asks = since.findLast((m) => (alone || m.mentions?.includes(me)) && asksSomething(m.text));
  return asks ? { asks, confided: said.some((m) => personOf(m) === personOf(asks) && Date.parse(asks.createdAt) - Date.parse(m.createdAt) <= 6e5 && confides(m.text)) } : null;
}

// What I last asked this group within a day, or the line with this `id`, and with it what else I asked in the ten minutes before, as long
// as nobody else wrote in between: these are one question. It asks whoever I name in it, or else everybody (`people`, without me) who
// had come by then. What my agent asked them for me, by its `id`, is one message and stands alone. A line of mine that asks nothing is none.
export function openQuestion(said, me, people, { id, now = Date.now(), since, alone } = {}) {
  const typed = (m) => m.senderId === me && !m.forwardedFrom, mine = (m) => typed(m) || m.senderId.startsWith(`${me}/`), at = (m) => Date.parse(m.createdAt);
  let i = said.findLastIndex((m) => (id ? m.id === id && mine(m) : typed(m) && asksSomething(m.text) && now - at(m) <= 864e5));
  if (i < 0) return null;
  const lines = [said[i]];
  if (typed(said[i]) && !asksSomething(said[i].text)) return null;
  while (typed(lines[0]) && i-- > 0 && typed(said[i]) && at(lines[0]) - at(said[i]) <= 6e5) if (asksSomething(said[i].text)) lines.unshift(said[i]);
  const there = thereAt({ memberIds: people, since, alone }, lines.at(-1)), named = there.filter((uid) => lines.some((m) => m.mentions?.includes(uid))), asked = named.length ? named : there;
  return { lines, asked, missing: silentSince(said, lines.at(-1).id, asked) };
}

// Who was in a chat already when this was written, and so can read it. `since`: the number of the line that says somebody came. `alone`: the
// last one that whoever made the group wrote before anybody had, which is for all who come.
// A moment with the clock it was agreed by ("2027-01-08T19:00:00+08:00"), which is how a plan keeps it; `offset` as getTimezoneOffset() has it.
// Whoever reads it on the same clock needs no zone beside it. One in UTC ("Z") says nothing about whose clock that was.
export function onClock(at, offset = new Date(at).getTimezoneOffset()) {
  const away = Math.abs(offset), two = (n) => String(Math.floor(n)).padStart(2, '0');
  return `${new Date(at - offset * 6e4).toISOString().slice(0, -5)}${offset > 0 ? '-' : '+'}${two(away / 60)}:${two(away % 60)}`;
}
export const onMyClock = (due, offset) => due === onClock(Date.parse(due), offset);

// Whether a title gives the hour that my own clock shows at `due`, 18:00 or 6 pm: then a card does not say it twice. 晚上 9:00 over a `due` at nine in
// the morning is a slip of the agent, which has to show. In words, 下午三点 or "at three", it counts where it can only be that hour.
export function saysHour(title, due) {
  const at = new Date(due), h = at.getHours(), min = String(at.getMinutes()).padStart(2, '0');
  return !(h < 12 && /下午|傍晚|晚上|\b(?:afternoon|evening|night)\b/i.test(title)) && (hourInWords(title, h, min) ||
    new RegExp(`(?<!\\d)0?(?:${h}[:：]${min}(?!\\d|\\s?[ap]m)|${h % 12 || 12}(?:[:：]${min})${min === '00' ? '?' : ''}\\s?${h < 12 ? 'am' : 'pm'})`, 'i').test(title));
}
const IN_WORDS = [['一', 'one'], ['[二两]', 'two'], ['三', 'three'], ['四', 'four'], ['五', 'five'], ['六', 'six'], ['七', 'seven'], ['八', 'eight'], ['九', 'nine'], ['十', 'ten'], ['十一', 'eleven'], ['十二', 'twelve']];
function hourInWords(title, h, min) {
  const [han, english] = IN_WORDS[(h + 11) % 12], half = { '00': '(?!半)', 30: '半' }[min], day = h >= 11 && h <= 18, part = h < 12 ? '早上|上午' : h < 13 ? '中午' : h < 17 ? '下午' : `${h < 19 ? '下午|' : ''}傍晚|晚上|[今明当]晚`;
  return Boolean(half) && new RegExp(`(?:${part}|(?<!午|晚|上|十|(?<![周期拜])[一二两三四五六七八九])${day ? '' : '(?!)'})\\s?${han}点${half}(?![一二三四五十\\d])${min === '00' && day ? `|\\bat ${english}\\b(?! (?:thirty|fifteen|forty|am\\b))` : ''}`, 'i').test(title);
}

// A card without a time that somebody has left unanswered for a week: it still takes a yes, and nobody is named or reminded any more.
export const waitedLong = (o, now = Date.now()) => o.status === 'proposed' && !o.heldFor && !o.due && now - Date.parse(o.at) > 7 * 864e5;

// What the red number counts: not a chat I muted, whose dot in the list is enough, nor one I hid. `but`: the chat I am in.
export const unreadIn = (chats, but) => chats.reduce((n, c) => n + (c.archived || c.muted || c.id === but ? 0 : c.unread || 0), 0);

// How long a voice message is, which its name says ("Voice message 0:05.webm"; an audio file somebody chose has its own name and says
// nothing), how one reads that, and how wide its bubble gets: a second 76, a minute 165, five minutes, the longest there is, 200.
export function voiceSeconds({ type, name }) {
  const [, minutes, seconds] = (type?.startsWith('audio/') && name?.match(/\b(\d+):([0-5]\d)\b/)) || [];
  return seconds ? Math.max(1, minutes * 60 + Number(seconds)) : 0;
}
export const shortLength = (s) => (s < 60 ? `${s}"` : `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}"`);
export const voiceWidth = (s) => 76 + Math.round(124 * Math.min(1, Math.log(s) / Math.log(300)));

// Which voice messages I have heard on this device: all up to `from`, and after that those written at one of the times in `at`. The last
// 300 are kept; whatever is older than the one that falls out counts as heard, so no dot comes back.
export const wasHeard = ({ from, at }, m) => m.createdAt <= from || at.includes(m.createdAt);
export function nowHeard({ from, at }, m) {
  const all = [...at, m.createdAt], out = all.length > 300 ? all.shift() : '';
  return { from: out > from ? out : from, at: all };
}

export const thereAt = (chat, m) => chat.memberIds.filter((uid) => m?.seq <= chat.alone || !(chat.since?.[uid] > m?.seq));
// Whoever is alone in a group is the only one who ever was: anybody else left a line of their own, or the one that they were taken out.
export const nobodyYet = (chat, said) => chat.memberIds.length === 1 && said.every((m) => personOf(m) === chat.memberIds[0] && m.system?.kind !== 'took');

// My question within a sentence, and as it is sent in my name to those who have not answered it: these words and no others.
const QUESTION_WORD = /^(?:who|whose|what|when|where|which|how|can|could|is|are|do|does|did|will|would|shall|should|any(?:one|body)?)\b(?!,)/i;
export const inOneLine = (lines, nameOf) => lines.map((m) => bareQuestion(m.text, m.mentions, nameOf)).join(' ')
  .replace(QUESTION_WORD, (v) => v.toLowerCase()).replace(/[\p{L}\p{N}]$/u, (v) => v + (/\p{sc=Han}/u.test(v) ? '？' : '?'));
export function reminder(question, name, uids) {
  const to = uids.map((uid) => `@${uid}`).join(' '), zh = /\p{sc=Han}/u.test(question);
  return zh ? `帮${name}问一下：${to && `${to} `}${question}` : `Asking for ${name}: ${to && `${to}, `}${question}`;
}

// When my agent reminds whoever has not answered by then: halfway to the time I named, or three hours after I asked if that is sooner, by the
// full hour and never at night by my clock (22 to 9). Now where those three hours are over, null where my time comes first.
export function remindAt(asked, until, now = new Date()) {
  const late = Date.parse(asked) + 3 * 36e5, at = new Date(late <= now ? now : Math.min((+now + Date.parse(until)) / 2, late));
  if (at > now && at % 36e5) at.setHours(at.getHours() + 1, 0, 0, 0);
  if (at.getHours() >= 22 || at.getHours() < 9) at.setHours(at.getHours() >= 22 ? 33 : 9, 0, 0, 0);
  return at < new Date(until) ? at.toISOString() : null;
}

// Whose a message is: always a person's. What one of their agents wrote is theirs too, and `via` is that agent's name.
export function speakerView(sender, viewer, owner, delivery) {
  const agent = sender?.type === 'agent', mine = (agent ? sender.ownerUid : sender?.id) === viewer;
  return { name: mine ? t('You') : (agent ? owner?.name || sender.ownerUid : sender?.name) || t('Unknown'), via: agent ? sender.name : '', mine,
    delegated: agent && delivery === 'delegation_candidate', canEdit: !agent && mine, canDelete: mine };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
}

// A line without the names it is addressed to, before or after what it says. A name ends at the next @: were it allowed inside one, "@a@a@a… x" would be tried in every way there is, and stand the page still.
export const withoutNames = (text) => text.replace(/^(?:@[^@\s，,、]+[\s，,、]*)+|(?:[\s，,、]*@[^@\s，,、]+)+$/g, '');

// An agent's question begins with whom it asks for: 帮阿乐问一下：… / Asking for Leo: …. Where that stands beside it anyway, it is left out.
const FOR_WHOM = /^\s*(?:帮[^：:]{1,24}问一下|asking for [^：:]{1,40})[：:]\s*/iu;
export const withoutForWhom = (text) => text.replace(FOR_WHOM, '') || text;
// A message as the title of its matter: neither for whom it is asked nor whom it calls, and no more sentences than say what it is about. A
// name that is part of what it says stays, without its "@".
const CALLED = new RegExp(`(^|[，。；：！？,.;:!?\\n]\\s*)(?:@${UID}[\\s,，、]*(?:(?:和|and )\\s*(?=@))?)+`, 'giu');
export const bareQuestion = (text, mentions = [], nameOf = (uid) => uid) => text.replace(FOR_WHOM, '').replace(CALLED, '$1').replace(MENTIONED, (all, uid) => (mentions.includes(uid) ? nameOf(uid) : all)).replace(/[,，、]\s*(?=[.。!！?？]|$)/gu, '').trim();
// A yes and nothing else, or that it may go: 可以的, 嗯嗯, 好，发吧, 👍.
export const justYes = (text) => /^(?:(?:(?:可以|行|好|对|是|成|妥|没问题|挺好|不错)[的呀啊哒滴嘞了吧]?|[嗯恩]|就这样吧?|就这么[定办][了吧]?|发(?:出去)?吧|ok(?:ay)?|yes|yep|yeah|yup|sure|fine|good|great|perfect|(?:sounds|looks) good|works(?: for me)?|go ahead|send it|please|👍|👌)[\s,，!！。.~～\u{1f3fb}-\u{1f3ff}]*)+$/iu.test(text);
export const capital = (v) => v.charAt(0).toUpperCase() + v.slice(1); // it stands at the beginning now
// The same as a line I send myself.
export const asMyOwn = (text, mentions, nameOf) => { const bare = bareQuestion(text, mentions, nameOf); return bare === text ? text : capital(bare); };
export function gistOf(text, mentions = [], nameOf = (uid) => uid) {
  const bare = bareQuestion(text, mentions, nameOf);
  let title = '';
  for (const sentence of bare.match(/.+?(?:[。！？]+|[.!?]+(?=\s|$|\p{sc=Han})|\n|$)/gsu) ?? []) if (title.length + (title.match(/\p{sc=Han}/gu)?.length ?? 0) < 16) title += sentence;
  title = title.trim().replace(/[。.]+$/u, '');
  return (bare === text ? title : capital(title)) || withNames(text, mentions, nameOf);
}

// A name after @ stays on one line, unless it is too long for that.
const mentionMarkup = (name) => `<bdi class="mention${name.length > 10 ? ' is-long' : ''}">@${escapeHtml(name)}</bdi>`;
// A title is often a message with names in it.
export const titleMarkup = (text) => text.split(/@([^\s，。、；：！？,.;:!?]+)/u).map((part, i) => (i % 2 ? mentionMarkup(part) : escapeHtml(part))).join('');

// The same for the head of a sheet, which goes on over several lines: parted where it pauses, each stretch with its mark. One stays together
// where a line holds it, and breaks like any words where none does; so no line begins with a comma.
export const headMarkup = (text) => text.split(/(?<=[，。、；：！？])/u).map((part) => `<span class="breath">${titleMarkup(part)}</span>`).join('');
// In what runs on, only this is not torn: the name of a button in quotes, and a few words behind the last comma, 今晚 10 点告诉你.
export const wholeWords = (text) => escapeHtml(text).replace(/“[^”]{1,12}”[，。、,.]?|(?<=，)[^，“]{1,12}$/g, '<span class="breath">$&</span>');

// A message's text as HTML: the text itself, mentions, and web addresses as links. Nothing else is ever made from it (no
// image, preview or embed), so drawing a message asks no other server for anything. A link shows the address as it was
// written, opens in a new tab and tells the site neither where it was clicked nor which window opened it.
// What an agent wrote may repeat an address someone else gave it, so there an address is a link only when the host it shows
// is the host it opens: not with a name and password before the host, nor a host written in look-alike letters or as a number.
export function richText(text, mentions = [], byAgent = false, nameOf = (uid) => uid) {
  // An agent may write a name where it was to write the ID. What a person wrote has the IDs already, and any other @ in it is as they left it.
  const byName = byAgent ? mentions.filter((uid) => !text.includes(`@${uid}`)) : [];
  const value = byName.length ? mentionsIn(text, byName.map((uid) => [uid, nameOf(uid)])).text : String(text || '');
  let output = '';
  let cursor = 0;
  for (const match of value.matchAll(MENTIONED)) {
    output += escapeHtml(value.slice(cursor, match.index));
    const candidate = match[0];
    if (candidate.startsWith('@')) {
      output += mentions.includes(candidate.slice(1)) ? mentionMarkup(nameOf(candidate.slice(1))) : escapeHtml(candidate);
    } else {
      let url = null;
      try { url = new URL(candidate); } catch { /* not an address: shown as the text it is */ }
      const plain = url && !url.username && !url.password && candidate.slice(candidate.indexOf('//') + 2).toLowerCase().startsWith(url.host);
      output += url && ['http:', 'https:'].includes(url.protocol) && (plain || !byAgent)
        ? `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(candidate)}</a>` : escapeHtml(candidate);
    }
    cursor = match.index + candidate.length;
  }
  return output + escapeHtml(value.slice(cursor));
}
