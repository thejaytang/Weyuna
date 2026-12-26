// What is plainly an answer to a question that somebody's agent has put to a friend, so that it goes to that agent by itself. One judge for all: the page asks it with each letter for the strip under the field, the
// server for what goes and for the card of whoever sent the agent, the demo for its friends (docs/CARD_AND_CHAT.md). WHAT IS NO ANSWER NEVER GOES. What this misses is not lost: that card asks about it. So nothing
// is added because an answer waited for a tap, only where it can mean nothing else. Its lines: tests/fixtures/plain-answers.json.
// The words for times and things in the first half serve src/typed-yes.js too.
import { asksSomething, asksWhen, confides } from './chat-view.js';

// What has been worked out for a text is kept by it: with each new line all those since a question are read again. It forgets all at ten thousand.
export const once = () => { const had = new Map(); return (key, work) => { if (!had.has(key)) { if (had.size > 9999) had.clear(); had.set(key, work()); } return had.get(key); }; };

export const NUM = '零一二三四五六七八九', ZH_HOUR = '二?十[一二三四五六七八九]?|[一二两三四五六七八九]|\\d{1,2}', HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' '), EN_HOUR = HOURS.join('|');
export const TIME = new RegExp(`(${ZH_HOUR})\\s*点(?:钟|整)?(半|一刻|三刻|(?:\\d{1,2}|[二三四五]?十[一二三四五六七八九]?)分?)?|(\\d{1,2})\\s*[:：]\\s*(\\d\\d)(?:\\s?[ap]\\.?m\\b)?|\\b(\\d{1,2}|${EN_HOUR})\\s?(?:[ap]\\.?m\\b\\.?|o'?clock\\b)|\\bat (\\d{1,2})\\b(?!\\s*[:：]|\\s?[ap]\\.?m\\b)`, 'gi');
export const DAY = /(下下?|这|本|上)?(?:周|星期|礼拜)([一二三四五六日天末])|(大后|后|明|今)(?:天|日|儿|晚上?|早上?)|(\d{1,2})[号日](?![线楼门口馆厅院机车棚柜位]|桌(?!子))|\b(?:(next) |this )?(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b|\b(today|tonight|tomorrow|tmrw?)\b/gi;
export const PARTS = /早上|早晨|上午|中午|下午|傍晚|晚上|(?<=[今明后])[早晚]|\b(?:morning|afternoon|evening|night|tonight|noon)\b/gi;
export const SOME_DAY = /下下?个?周|周末|(?<!根)[一二三四五六七八九十]{1,3}(?:号|月)|\b(?:next week|weekend|half past \w+|(?:do|make it) \d{1,2})\b/giu;
export const SPOKEN = new RegExp(`\\b(?!at \\d)(after|from|before|by|until|till|around|about|at|to) (${EN_HOUR}|\\d{1,2})\\b(?!\\s*(?:[:.]\\d|[ap]\\.?m|o'?clock))`, 'gi'), spoken = (text) => text.replace(SPOKEN, "$1 $2 o'clock"); // from five
export const PICTURE = /\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3]|[:;]-?[)DPp]+(?![a-z])/giu, LAUGH = /哈{2,}|嘿{2,}|嘻{2,}|\b(?:ha){1,4}h?\b|\blol\b/gi, HANDS = /👌|👍|🙆|🆗|✅/u;
export const SAID = /[\p{L}\p{N}\p{S}/%&*]/u; // a figure or a sign says something too: +1 brings somebody, 80% is not sure
export const CLAUSES = /(?:(?!\p{sc=Han}\s+\p{sc=Han}|\p{Extended_Pictographic})[^，,。！!？?；;\n])+(?:\p{sc=Han}(?=\s))?[？?]*|\p{sc=Han}(?=\s)|👎/gu; // one letter by itself too: 他 周五七点有空
// Hello, a thank you, and what one says as one comes: no answer to anything.
export const HELLO = /^(?:大家|各位|你们|哈喽|哈罗|嗨|嘿|hi+|hey+|hello|早(?:上好|安)?|(?:中午|下午|晚上)好|晚安|在(?:吗)?|回?来了|收到|[谢多]谢你?|生日快乐|新年快乐|我?刚刚?(?:下班|下课|到家?|醒|起床?|睡醒|忙完|看到|开完会|洗完澡|吃完饭?)|(?:good )?(?:morning|evening|night+|afternoon)|x|happy (?:birthday|new year)|thanks?(?: you)?|just (?:got|woke|saw|finished)\b.*|back|all|everyone|guys|[了的呀啊哇哦哈~\s])+$/iu;
// That they do not know yet.
export const NOT_KNOWN = /没(?:有)?(?:想好|想到|想|定(?!金)|决定|说|看|问(?!题))|不(?:知道|清楚|确定|一定|好说)|说不[好准]|得问|想一?想|看一?看|考虑|问一?问|问一?下|等我|等[等下会]|稍等|一会儿?(?:再|说|回)|晚(?:一?点|会儿?)(?:再|说|回|告诉|看)|待会|回头|到时候?(?:再|看|说)|再(?:说|看|想|定|议)|\b(?:not sure|no (?:idea|clue)|don'?t know|dunno|haven'?t (?:decided|thought|checked)|not (?:decided|said|yet)|let me (?:check|think|see|ask|get back)|(?:i'?ll|i will|will) (?:check|see|think|ask|let you know|tell you|get back)|later|tbd)\b/iu;
export const BRINGS = /谁.{0,6}[带拿买出做]|谁.{0,4}负责|[带拿买](?:点|些)?(?:什么|啥)|\bwho\b.{0,12}\b(?:bring|get|buy|do|make|cook|drive)|\bbring/i;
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

// --- The judge

const TIMES = [TIME, DAY, PARTS, SOME_DAY], timesIn = (v) => TIMES.flatMap((re) => v.match(re) ?? []);

// What is asked: who brings what, when it suits (also 周六来吃饭吗, for 周日可以 answers it), or a yes or a no to something. Null for anything else, 蛋糕要什么口味？ or 你家还是我家？: to that nothing goes by itself.
const YES_OR_NO = /吗|(.)[不没]\1|\b(?:can|could|do|does|is|are|will|would|shall) /i, ELSE = /还是|\b(?:or|what|which|who|whose|where|why|how)\b/i;
export const asksFor = (question) => (BRINGS.test(question) ? 'things' : asksWhen(question) ? 'when' : !(asksSomething(question) && YES_OR_NO.test(question)) || ELSE.test(question) ? null : timesIn(question).length ? 'when' : 'yes');

const any = (words) => words.join('|'), ENDS = '(?=$|[，,。.！!～~、\\s呀啊哦哈的吧呢啦嗷诶昂鸭哒嘞咧喔哟吗么不没])';
// Beside a day: free, or it suits; and busy, or it does not.
const FREE = new RegExp(any(['有空', '有时间', '得[空闲]', '没(?:什么|啥)?(?:事|安排)', '不忙', '[空闲]着', '空的', '[全整]天', '休息', '[调轮休]休', '(?:请|放|休)(?:了|年|了年)?假', '不上班', '早下班', '可以|阔以|没问题|方便', `(?:行|成|中|妥|可|ok)${ENDS}`, '哪天都', '都[行成]', '随便', '随[时叫]',
  '你(?:们)?[定挑选说]', '看你(?:们)?', '听你(?:们)?的', '都[在空闲]', '能(?:来|去|到|溜|抽|挤|过去|赶)', '来得[了及]', '去得了', '算我一个', '就(?:能|可以)[来去到]', '\\b(?:free|works?|fine|good|great|ok(?:ay)?|perfect|suits?|can (?:do|make)|could do|any ?time|available|happy to|best|only)\\b']), 'iu');
const TAKEN = new RegExp(any(['不(?:太)?(?:行|可以|方便|能|成|在|去|来)', '没(?:空|时间|法)', '[去来赶到抽]不[了开过成及]', '有(?:事|课|会|安排)(?!儿)', `满了${ENDS}`, '\\b(?:can.?t|cannot|won.?t|not (?:free|available|great|good)|busy|no good|working|out of town|packed)\\b']), 'iu');
const WORKS = /有约|约了|加班|上班|上课|值班|出差|开会|接娃|带娃|\b(?:working|on lates?|class)\b/iu; // a reason that says no by itself, where it is all they say: 周三加班
// A yes or a no and nothing else; where that is what was asked, also the word of the question given back.
const YES = '行|可以|阔以|好|好的|成|中|妥|可|没问题|没毛病|没意见|要得|[嗯恩]+|来|来的|能来|能去|冲|约起|走起|算我一个|随便|你(?:们)?定|都行|不行|不可以|不太行|去不了|来不了|不去了|不来了|没空|没时间|不方便|不了|ok+|okay|yes|yep|yeah|yup|sure|fine|great|perfect|absolutely|definitely|of course|sounds good|works for me|no problem|deal|i can|can\'?t|nope|no|i\'?m (?:in|free)|count me in';
const barely = (words) => new RegExp(`^(?:那|就|我|都|也|哦|噢|啊|嗯+|恩|应该|当然|呃|诶)*(?:${words})(?:[的了呀啊哇哒滴啦嘞咧哦噢喔哟吧呢哈嗷鸭诶昂\\s]|没问题|可以|行|好|嗯|ok|yes|yep)*$`, 'iu'), BARELY = { when: barely(YES), yes: barely(`${YES}|不?要|不用|不?能|没?有|不?会|i do|i don'?t|we do|we don'?t`) };
// The time of somebody else: 我妈周日要来.
const OF_OTHERS = /我(?:妈|爸|姐|哥|弟|妹|奶|爷|外婆|外公|对象|老公|老婆|男朋友|女朋友|男友|女友|朋友|同事|领导|老板|室友|家?孩子|娃|闺女|儿子|家?猫|家?狗)|[他她]们?|\b(?:he|she|they|my (?:mum|mom|dad|sister|brother|boss|cat|dog|friend|partner))\b/iu;
const TWO_THINGS = /[和、+＋&]|[\d一二两三四五六七八九十]\s*[个把张条盏瓶箱袋包盒根副台桶]|\b(?:and|two|three|four|five|\d+)\b/i; // 灯和桌布, 折叠椅两把; one bare word may be how somebody feels: 困
const NEW_TOPIC = /^(?:对了|话说|顺便(?:问|说)|还有(?:个|件)?事|哎对|突然想起|by the way|btw)/i, STILL_THINKS = /别催|再想|在想|纠结/;
const ABOUT_IT = /^(?:那)?(?:几点|什么时候|在?哪(?:里|儿)?(?:[见碰集][头合面]?)?|多久|多长时间|你(?:们)?呢?|几点(?:见|好|合适|方便)|(?:[要用]|需要)?我?带点?(?:什么|啥))[呀啊呢吗]*[?？\s]*$|^(?:what time|where(?: (?:do we )?meet)?|how long|you|what (?:shall|should|can) i bring)[?\s]*$/iu; // asked back, and about the matter: 可以呀 几点
const LITTLE = [LAUGH, /[我你]|们|那|就|都|也|只|但|不过|得|要|会|才|还|多半|有点|在|吧|呀|啊|哦|噢|呢|哈|啦|嘛|呗|嗷|诶|昂|鸭|哒|的|了|一|个|小时|左右|以?[后前]|之[后前]|到|最好|大概|估计|应该|可能|其实|差不多|要不|不如|还是|改|换|约|定|挪|除了|这|那?周|见|开始|集合|点|钟|半|整|刻|行[吗么不]|可以[吗么]|成[吗么不]|好[吗么不]|怎么样|[~～\-–—至]|\b(?:at|on|or|and|the|a|i|i'?m|is|are|it|for|me|maybe|then|after|before|from|till|until|by|about|around|say|make|do|how|what|instead|only|just|please|pls|would|could|be|to|not|this|next|that|day|time|too|though|tho|ish|so|but|if|with|you|of|my|one)\b/giu];
const OPENS = /^(?:em+|emmm*|hmm+|ooh?|ugh|um+|oh|嗯+[，, ]|呃+|诶|哎)[，,\s]*(?=\S)/iu;
const TODAY = /^(?:今|today|tonight)/i, PART_ALONE = /^(?:早上|早晨|上午|中午|下午|傍晚|晚上|早|晚|morning|afternoon|evening|night|noon)$/i, ASKS_IF = /(?:行|可以|成|好|ok)[吗么嘛不]?|怎么样|how about|[?？]\s*$/i;
// Of 今天 alone nobody can tell whether it answers: 今天好热.
const onlyToday = (v) => timesIn(v).every((w) => TODAY.test(w) || PART_ALONE.test(w));
const timeAlone = (v) => !timesIn(v).some((w) => TODAY.test(w)) && !SAID.test([...TIMES, ...LITTLE].reduce((w, re) => w.replace(re, ' '), v));
const shortBeside = (v) => ([TIME, DAY, PARTS, WORKS].reduce((w, re) => w.replace(re, ''), v).match(/\p{sc=Han}/gu) ?? []).length <= 3;
const saysWhen = (v, alone) => timesIn(v).length > 0 && !OF_OTHERS.test(v) && !(asksSomething(v) && !ASKS_IF.test(v)) && (FREE.test(v) || timeAlone(v) || (!onlyToday(v) && (TAKEN.test(v) || (alone && WORKS.test(v) && shortBeside(v)))));
const JOKE = /我负责(?:貌美|美|帅|[吃喝玩](?!的)|躺|睡|笑|开心|快乐|气氛|加油|鼓掌|喊)/;
const saysWhat = (v) => !JOKE.test(v) && (brings(v) || (isThing(v) && TWO_THINGS.test(v))) && !/[?？]|[吗么]\s*$|行不行/.test(v);

// What each piece of a line is to such a question: a bare `yes` or no; what `says` a day, an hour or a thing; what asks `about` the matter, `asks` something else, begins a new `topic` or puts it `off`; and what nobody can place, `other`.
const words = once();
const read = (question, line) => words(`${question}\0${line}`, () => {
  const kind = asksFor(question), said = spoken(line.replace(OPENS, '').replaceAll('’', "'")).replace(/@\S+/g, ' ').replace(LAUGH, ' ').replace(PICTURE, ' ');
  const pieces = (said.match(CLAUSES) ?? []).map((v) => v.trim()).filter((v) => SAID.test(v) && !HELLO.test(v.replace(/[!！?？.。…]+$/, '')));
  if (!pieces.length) return BARELY[kind] && HANDS.test(line) ? ['yes'] : [];
  const is = pieces.map((v) => (NEW_TOPIC.test(v) ? 'topic' : ABOUT_IT.test(v) ? 'about' : (NOT_KNOWN.test(v) || STILL_THINKS.test(v)) && !FREE.test(v) ? 'off' : BARELY[kind]?.test(v.replace(/[!！.。~～]+$/u, '')) ? 'yes'
    : (kind === 'things' && saysWhat(v)) || (kind === 'when' && saysWhen(v, pieces.length === 1)) ? 'says' : asksSomething(v) ? 'asks' : 'other'));
  return is.filter((v, i) => !(v === 'topic' && !pieces[i].replace(NEW_TOPIC, '') && is[i + 1] && is.slice(i + 1).every((w) => ['says', 'yes', 'about'].includes(w)))); // 对了 周四可以: behind it there is nothing but the answer
});
// By its words alone: whether it is an answer, as a whole. `yes`, `says`, or null.
const answer = (question, line) => { const is = read(question, line); return confides(line) || is.some((v) => ['topic', 'asks', 'off'].includes(v)) ? null : is.includes('says') ? 'says' : is.includes('yes') ? 'yes' : null; };

// How somebody is called in what is said to them: 苏苏你还好吗？ at its beginning, 你呢苏苏 at its end; `first`: at the beginning, and then a pause, 阿乐 开车慢点.
export function calling(names) {
  const all = [...new Set(names)].map((v) => `${v.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}${/^(?:will|may)$/i.test(v) ? '(?=\\s*[,，])' : ''}`).join('|'), hey = '^(?:hey|hi|hello|哎|诶|欸|喂|嗨|哈喽)?[\\s,，]*'; // "Will four do?" is asked of nobody called that
  return { asked: new RegExp(`${hey}(?:${all})(?![a-z])|(?:[,，、?？!！吗呢吧啊呀]\\s*|(?<=\\p{sc=Han})\\s+)(?:${all})[^\\p{L}\\p{N}]*$`, 'iu'), first: new RegExp(`${hey}(?:${all})[\\s,，]`, 'iu') };
}
export const asksThem = (text, called) => text.split(/(?<=[?？!！。\n])/).some((v) => asksSomething(v) && called.some(({ asked }) => asked.test(v.trim())));
export const callsThem = (text, called) => called.some(({ first }) => first.test(text));

// Whether this line goes to the agent whose question it is written under. `since`: what others have written there since that question, but for replies to it. A bare yes may be for any of that, 我先去洗澡了 or a photo, unless
// it answers the question too or is a laugh; a day or a thing only for what somebody has asked that it would answer as well, 周六去爬山吗？ `others`: how those are called (`calling`) to whom it would not be for the agent.
export function goes(question, line, { since = [], others = [] } = {}) {
  const is = answer(question, line);
  if (!is || asksThem(line, others) || callsThem(line, others)) return false;
  const between = since.filter((m) => (m.attachments?.length || /[\p{L}\p{N}]/u.test(m.text.replace(LAUGH, ''))) && !answer(question, m.text));
  return is === 'yes' ? !between.length : !between.some((m) => asksSomething(m.text) && answer(m.text, line));
}
// Whether the card of whoever sent the agent asks about a line that did not go: one with an answer in it, one that nobody can place, or a question about the matter. Not a hello, a laugh or a put-off, nor what only asks or speaks of something else.
export const mayAnswer = (question, line) => { const is = read(question, line); return is.some((v) => ['says', 'yes', 'about'].includes(v)) || (is.includes('other') && !is.includes('topic')); };
