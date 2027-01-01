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

// It takes a line apart, piece by piece, by the words it knows: days and hours, a yes and a no, free and not free, and little words. Where anything else is left the piece is no plain answer: 图书馆周一休息, "Leo is free
// Sunday". T stands for a day or an hour, N for today, which says little by itself (今天好热), D for 那天, and M for another time without a name: 换一天, 再晚点.
const T = '\ue000', N = '\ue001', D = '\ue002', M = '\ue003', DAYS = /[\ue000\ue001]/, SUN = '[一二三四五六日天]', MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const any = (...words) => new RegExp(words.join('|'), 'giu'), en = (words) => `\\b(?:${words})(?![\\w'])`, has = (v, ...lists) => lists.some((re) => v.search(re) >= 0), without = (v, ...lists) => lists.reduce((w, re) => w.replace(re, ' '), v);
const MOVES = any('(?:换|改|挪)(?:到|个|成|一)?(?:天|时间|日子)|改[天期]|下[次回]|另约|推[迟后]|延后|往?[前后][推挪]|提前|过[几两]天|(?:其他|别的)(?:时间|日子|天)|(?<![今明昨后])[再稍]?[早晚](?:一?[点些]|[一两三半几]个?(?:天|周|小时|星期))',
  en('(?:another|some other|any other|a different) (?:day|time)|next time|(?:(?:half )?an hour |two hours |a (?:bit|little) |bit )?(?:later|earlier)|reschedule|postpone|(?:push|move) it|rain ?check'));
const MORE_DAYS = any(`[这那本下]下?个?(?:周(?!${SUN})末?|星期(?!${SUN})|月)|(?<![周期拜])(?:一两|两三|三四|四五|五六|六七|七八|八九)点|\\d{1,2}月(?:\\d{1,2}[号日]?)?|明后[两]?天|[这后近][两几]天|最近|每[天晚周]|天天|月[初底中]|[年节]后|过(?:完)?年|元旦|春节|国庆|中秋|清明|端午|除夕|圣诞节?|初[一二三四五六七八九十]|[寒暑]假|放假|工作日|平时|周中|白天|下班[后前]?|放学后?|[午晚早]饭[前后]?`,
  '\\b\\d{1,2}\\.[0-5]\\d\\b', en(`(?:the )?\\d{1,2}(?:st|nd|rd|th)|${MONTH}\\.? \\d{1,2}(?:st|nd|rd|th)?|(?:in |mid |early |late )${MONTH}|(?:this|all|the) (?:week|weekend|month)|(?:next|every) (?:week|month|weekend)|weekends?|weekdays?|mornings|afternoons|evenings|noonish|midday|half past(?! \\w)|after work|lunch(?:time)?|christmas|xmas|new year|the holidays`));
const marked = (v) => [MORE_DAYS, TIME, DAY, PARTS, SOME_DAY].reduce((w, re) => w.replace(re, (m) => (/^(?:今|today|tonight)/i.test(m) ? N : T)),
  v.replace(/(?<=[好多少快慢])一点/gu, '点').replace(new RegExp(`(?<=[周期拜]${SUN}{1,3})(?=${SUN}(?![点起早天个下样定些直]))`, 'gu'), '周') // 周四五
    .replace(/那[天晚](?:下午|晚上|早上|上午|中午)?|当天|\bthat (?:day|night|evening|weekend)\b/giu, D).replace(MOVES, M));
// "7 works", "can we do 4": beside a word for free, or right after an answer of theirs (`soon`), a number is an hour.
const NUMBER = new RegExp(`(?<![\\d.:+])\\b(?:half )?(?:${EN_HOUR}|1[0-2]|[1-9])(?:ish)?\\b(?![\\d.:%])`, 'gi'), PICKS = any(en('works?|fine|good|ok(?:ay)?|better|best|perfect|instead|make (?:it|that)|how about|what about|(?:can|could) (?:we|you) do'));
const timed = (v, soon) => { const w = marked(v), n = w.replace(NUMBER, T); return n !== w && (soon || DAYS.test(w) || has(w, PICKS)) ? n : w; };

// What is asked: who brings what (or has it), when it suits (also 周六来吃饭吗, for 周日可以 answers it), or a yes or a no to something. Null for anything else, 蛋糕要什么口味？ or 你家还是我家？: to that nothing goes by itself.
// An agent writes more than its question: only the sentences that ask count, and the day may stand before them. 方便不？ is 方便吗？.
const WHO_HAS = /(?:谁(?:那[儿边里]?|家)?(?:也|还)?|有没有(?:人|谁).{0,4})有(?!空|时间|意见|兴趣|想法|问题|过敏|忌口)|有没有(?:人|谁|.{0,4}能|.{0,4}可以).{0,4}带|\b(?:any(?:one|body)|who)\b.{0,16}\b(?:got|have|has|spare)\b(?! (?:an? |any )?(?:time|question|problem|allerg|objection|idea))/i, TO_BRING = /(?:要不要|用不用|需不需要|需要|要|用)带(?!什么|啥|点什么)|[你他她]带[^谁什么啥]{1,8}吗|\b(?:should|shall|does|need) (?!i\b|we\b|you\b|any|every)[a-z]+ (?:need to )?bring\b|\bif (?:she|he|they) (?:should|needs? to) bring\b/i;
const YES_OR_NO = /吗|没有?\s*[?？]|(.)[不没]\1|(?:方便|可以)的话|\b(?:can|could|may|do|does|is|are|will|would|shall|should|any chance|want to|wanna|fancy) /i, ELSE = /还是|\b(?:or|what|which|who|whose|where|why|how)\b/i;
const WHICH_HOUR = /[谁人]有(?:空|时间)|\b(?:has|have|got) time\b|哪个?(?:点|时间|时候|时段|日子)|什么(?:时间|日子)|\bany (?:day|time|evening|afternoon|night)\b/i, NOT_WHEN = /谁|什么|啥|干[嘛吗]|怎么|多少|还是|或者|哪(?!天|个(?:更|最|比较)?(?:合适|方便|好|行|可以))|几(?![点号])|\b(?:who|what|where|why|how|or|which)\b/i, SUITS_YOU = /方便|有空|有时间|[行可以来]吗|合适|\b(?:free|works?|suits?|ok(?:ay)?|make it|come (?:over|along|by|round))\b/i;
const asksWhich = (v) => /还是|\bor\b/i.test(v) && !/吗|几点|哪天|什么时候|[行好可]不|\b(?:when|time|day|ok|okay|all right|works?|suits?|free)\b/i.test(v) && !/[\ue000-\ue003].*(?:还是|\bor\b)[^，,。]{0,8}[\ue000-\ue003]/iu.test(marked(v)); // 周六吃火锅还是烤肉, but not 周六上午方便，还是周日上午
// Nobody's line keeps the others waiting: of a longer one only so much is read, and by itself it goes nowhere.
const LONG = 300, kinds = once();
export const asksFor = (whole) => kinds(whole.slice(0, LONG), () => kindOf(whole.slice(0, LONG).replaceAll('啥时', '什么时').replaceAll('干吗', '干嘛').replace(/(?<=\p{sc=Han})不(?=\s*(?:[?？～~。!！]|\p{Extended_Pictographic}|$))/gu, '吗')));
function kindOf(all) {
  const asks = all.split(/(?<=[?？!！。.～~\n])/).filter((v) => /[?？]\s*$/.test(v) || asksWhen(v) || BRINGS.test(v)).join('') || all, day = (v) => DAYS.test(marked(v));
  if (TO_BRING.test(asks) && !/谁|\b(?:what|who|which)\b[^,，.?!]*\bbring/i.test(asks)) return 'yes';
  if (BRINGS.test(asks) || WHO_HAS.test(asks)) return 'things';
  if (asksWhich(asks)) return null;
  if (asksWhen(asks) || WHICH_HOUR.test(asks) || (day(asks) && /[?？]\s*$|能来的|有空的/.test(asks) && !NOT_WHEN.test(asks)) || (day(all) && SUITS_YOU.test(asks))) return 'when';
  return asksSomething(asks) && YES_OR_NO.test(asks) && !ELSE.test(asks) ? (day(asks) ? 'when' : 'yes') : null;
}

// A yes and a no, and leaving it to whoever asks: 你定, 你们定好跟我说一声. `FREE`: free and not free. The words of `BESIDE` say so only beside a day: 周日没事 is free, 没事 alone is not. A reason without
// a no, 十点我要开会, is no plain answer. `HOW_THEY_ARE`: asked of somebody, these are none either, 周末在家吗.
const YOU = '(?:你们?|大家|[她他])', END = '(?=$|[^\\p{L}]|[呀啊哦噢喔哈的吧叭呢啦嘛呗嗷诶欸昂鸭哒滴嘞咧哇耶呐哼那就都我你也吗么不了])';
const HOW = any(`随便${YOU}?|随意|随${YOU}|随大流|随时|${YOU}来?(?:定|安排|决定|挑|选|说了算|看着[办定来])|听${YOU}(?:的|安排)?|看${YOU}(?:的|(?:哪天|周几|什么时候|啥时候|几点)?(?:方便|有空|时间|安排))?|按${YOU}(?:的|方便|时间)来?|跟着${YOU}走?|${YOU}说(哪天|几点|什么时候|啥时候)就\\1|(?:哪天|周几|什么时候|啥时候|几点|怎么)都|定[好下]?来?了?.{0,2}(?:告诉|通知|[叫喊跟])我`,
  '这么定|说定|算我一个|加我一个|报名|不见不散|准时到?|(?:必须?|一定|肯定)到|到时候?见|还是算了|不参加|没得?(?:啥|什么)?(?:问题|毛病|意见)|问题不大|可以|阔以|可行|要得|得行|得嘞|必须|当然|肯定|[去来赶到抽排起]不[了开过成及来]|走不开|[去来]得[了及成]|赶[不得](?:上|回来|过来)|能(?:过[来去]|[来去到赶行])|够呛|不(?:太|大|怎么)?(?:行|可以|能|成|去|来|好|中|约|方便|合适)|约起来?|走起|欧克',
  '\\+1', en("(?:won'?t|doesn'?t|don'?t) (?:work|suit|make it|think (?:so|i can)|matter|care|mind)|won'?t be able(?: to)?|do not mind|no preference|no difference|not (?:free|available|around|possible|really)|(?:unfortunately|sadly|afraid) not|rather not|something came up|whatever(?:'s| is| works| suits)|(?:good|cool|fine) (?:with|for|by) me|i'?m good(?= (?:any|with|when))|sounds (?:good|great|fine|perfect|lovely|fun|like a plan)|see (?:you|ya)(?= (?:[\\ue000-\\ue003]|then|there))|(?:i'?d |would )?love to|happy to|why not|up for it|it'?s a date|agreed"),
  en("yes+|yep|yeah|yup|yas+|sure(?: thing)?|(?:ok){1,3}k?(?:ay)?|kk|alright|all right|fine|great|perfect|absolutely|definitely|certainly|of course|totally|works?|suits?|no prob(?:lem)?|np|deal|count me in|i'?m (?:in|down|game|around|away|booked|easy)|booked|flexible|i can(?= ?$| do (?:that|it)\\b)|can'?t|cannot|no|nope|nah|up to you|your call|you (?:guys )?(?:pick|choose|decide)|when ?ever|whichever|anything|any ?time|any ?day|either|both"));
const SHORT = any(`(?:行+|成+(?!都)|中+|妥+|可+|好+|来+|去+|约+|冲+|不+|[嗯恩]+)${END}`, '^(?:so )?(?:in|down)$');
const FREE = any('[有没]空|[有没]时间|有的是时间|没法|得[空闲]|不忙|闲(?:着|得[很慌])|[最很]闲|方便|合适|有(?:[个点些]|别的|其[他它]|另外)?的?(?:事|安排|约)|没(?:什么|啥)?安排', en("free|available|busy|swamped|slammed|(?:have|got|'ve got) (?:other )?plans"));
const BESIDE = any('(?<!\ue001)没(?:什么|啥|别的)?事|休息|[调轮单双]休|[请放休](?:了|年)*假|不上班|早下班|[全整]天|空(?:着|的|出来)?|人?不在\\p{sc=Han}{0,3}(?=$|[^\\p{sc=Han}])|人?在(?:家|外地)?|[难悬]|(?<![好太很真])忙|排?满了?|被占了?', en("good|best|better|ideal|lovely|whatever|not|doesn'?t|don'?t|isn'?t|won'?t|out of town|packed|tricky|tough|doable|possible|wide open|swing"));
const HOW_THEY_ARE = any('有(?:[个点些]|别的|其[他它]|另外)?的?(?:事|安排|约)|没(?:什么|啥|别的)?(?:事|安排)|休息|假|班|[全整]天|空(?:着|的|出来)|闲|在|忙|满|占', en('busy|swamped|slammed|have|got|out|packed'));
const TAGS = any('行不行|好不好|成不成|中不中|可不可以|能不能|[行可成]以?不(?=$|[^\\p{L}]|[呀啊哦])|怎么样|咋样|如何');
const PAD = any('可能|不过|不如|要不然?|差不多|大概率?|估计|应该|最好|其实|多半|基本上?|一般|通常|完全|绝对|恐怕|怕是|真的?(?= )|这次|临时|已经|有点儿?|还是|或者?|只有|就是|倒?是|左右|除了?|[以之][后前]|[以之]?外|(?<=\ue000)\\s*(?:[后前见约定早晚多]|[/&+~-](?=\\s*\ue000))|开始|集合|小时|的话|我们|咱们?|你们|这边|到时候?|刚好|正好|第一个|一定|其他的?|别的|改[成到]?|换[成到]?|挪到?|[约定比]\\s*(?=[\ue000-\ue003])|选|再[约聚]|过[来去]|找你们?|不好意思|抱歉|谢谢|时间|不出意外|反正|告诉我|通知我|[叫喊]醒?我|跟我说|说?一[声下]|就行|[半一两三]个?(?:天|周|星期|小时)|还(?= )|能(?=[ \ue003改换])|到(?=\ue000)|(?<=我)到|到(?=$|[^\\p{L}]|[吧呢啊呀的])|\\p{sc=Han}完\\p{sc=Han}{0,3}?(?=[以之]?后|[都就]|$|\\s)',
  en("at|on|or|and|the|an?|i|i'?m|i'?d|i'?ll|i'?ve|we|us|you|your|me|my|it|it'?s|that'?s|that'?d|that|this|them|one|is|are|am|be|for|to|of|with|by|in|if|so|but|then|too|though|tho|also|just|only|except|please|pls|sorry|unfortunately|sadly|alas|afraid|really|probably|actually|already|pretty|fully|maybe|perhaps|about|around|after|before|between|from|till|until|say|make|do|does|start|go(?:ing)? with|vote(?: for)?|gets my vote|any chance|how|what|which|any|all|most|days?|time|sometime|next|would|could|should|might|can|shall|will|let'?s|instead|than|rather|prefer|like|think|guess|ish|tell|everyone|everybody|guys|hell|heck|oh|well|cool|at all|there|arrive|none|obviously|honestly|clearly|gladly|literally|as always|as usual"));
const BITS = /[我你咱俺们那就都也只但得要才吧叭呀啊哦噢喔呢哈啦嘛呗嗷诶欸昂鸭哒滴的了嘞咧哇耶呐哼嗯恩呃哎吗么~～–—\ue000-\ue003-]|'s\b/gu;
const PROPOSES = any('[吧呢?？]|那就|要不|不如|还是|最好|[改换]|吗|怎么样|咋样|如何|行不', en("how about|what about|let'?s|instead|maybe|then|could|can we|would|make it|say|prefer|rather"));
// A sigh or the calendar, though it only names a day: 都周三了, 明天又周一, 周五啦, "it's Friday". Hellos and good-byes, and what puts it off. And what only sounds like a yes: 不行了, 好了, 那就好, 我去！, "it works".
const SIGH = /^(?:都|才|又|终于)|(?<!(?:^就|那就|[改换定约挪]).{0,4})[了啦咯喽]$|^(?:it'?s|is it) (?:only )?[\ue000\ue001]$/iu, CALENDAR = /^(?:今|明|后|大后)天[就又都是]*(?:周|星期|礼拜)[一二三四五六日天末]/u;
const GREETS = /^[\ue000\ue001]好[呀啊]?$|^(?:(?:see|talk|speak|catch|tell).*)?later$|^早(?:一?点|些)(?:休息|睡)|你.{0,3}没事|不一定|不确定|看情况/iu, NO_YES = /^[我都也那真]*(?:不?(?:[行好成中妥]|可以)|[来去])[了啦]|^(?:那?就[好行]|我去|it works)$/iu;
const bareOf = (v) => v.replace(/[!！。.~～\s]+$/u, ''), empty = (v, ...lists) => !SAID.test(without(without(v, TAGS, ...lists), PAD, SHORT, BITS));
// A number by itself is an hour where nothing but the hour is asked (几点？, What time on Friday?): under a question for the day 7 may be the 7th. It counts as a bare yes does, for 几个人？ of somebody
// else since is answered by it too; and 1 alone is a yes among friends in China.
const HOUR = /几点|\b(?:what|which) (?:time|hour)\b/i, NO_HOUR = /哪一?[天几日]|[周期拜]几|几号|哪个?(?:日子|周末|晚上|下午)|\bwhen\b|\b(?:what|which) (?:day|date|evening|night|weekend)\b/i;
const BARE_HOUR = new RegExp(`^(?:(?:maybe|perhaps|around|about|at|say|like|make it|大概|差不多|就|那就|要不)\\s*)?(?:(?:half )?(?:${EN_HOUR})|1[0-9]|2[0-3]|[2-9])(?:ish)?\\s*(?:maybe|then|please|for me|左右|吧|呀|啊|呗|咯|哈)?[\\s!！。.~～]*$`, 'i');
// A piece under a question for a time: it `says` one, or is one `alone`; a bare `yes` or no; or nothing that is plain.
function timely(v, soon, hour) {
  if (hour && BARE_HOUR.test(v)) return 'yes';
  const w = bareOf(timed(v, soon)), how = (...lists) => has(without(w, TAGS), ...lists) || has(without(w, TAGS, PAD), SHORT);
  if (GREETS.test(bareOf(v)) || GREETS.test(w) || !empty(w, FREE, HOW, BESIDE)) return null;
  if (w.includes(M)) return /到(?!时)|arrive|there\b/iu.test(v) ? null : 'says'; // 不过我可能晚半小时到
  if (!DAYS.test(w) && !w.includes(D)) return empty(w, FREE, HOW) && how(FREE, HOW) && !NO_YES.test(w) && !/[?？]|吗/u.test(v) ? 'yes' : null;
  if (/[?？]|吗/u.test(v) && (has(w, HOW_THEY_ARE) || /你(?!们)|\bare you\b/iu.test(v))) return has(w, FREE) ? 'about' : null; // 周末在家吗, 后天你有空吗
  if (how(FREE, HOW, ...(w.includes(N) ? [] : [BESIDE]))) return 'says';
  if (!DAYS.test(w) || SIGH.test(w) || (w.includes(N) && has(w, BESIDE))) return null;
  return has(v, PROPOSES) ? 'says' : w.includes(N) || CALENDAR.test(v) ? null : 'alone';
}
// Under a question for a yes or a no also the word of the question given back, and what goes with lending something.
const YES_TOO = any('拿去用?|尽管[拿用]|你?来拿|拿走|借你|借给你', `(?:不|没)?(?:要|能|有|会|用)${END}`, en("i do|i don'?t|go ahead|go for it|help yourself|feel free|it'?s yours|(?:have|got)(?= ?$)"));
const agreed = (v) => { const w = bareOf(v); return empty(w, YES_TOO, HOW) && (has(without(w, TAGS), YES_TOO, HOW) || has(without(w, TAGS, PAD), SHORT)) && !NO_YES.test(w) && !/[?？]|吗|^(?:不会|没有|有|会)吧/u.test(v); };

// Under who brings what: what they bring, have or take care of themselves, or that they bring nothing. The one word that stands open is the thing, and it is none of these.
const NOT_BROUGHT = new RegExp('娃|孩子|(?<!暖)宝宝|学生|儿子|女儿|闺女|老[公婆]|对象|朋友|同[学事]|[爸妈爷奶哥姐弟妹]|猫|狗|快递|外卖|票|驾照|作业|论文|代码|报告|方案|头发|指甲|梦|题|病|时间|想法|办法|预感|意见|工资|脑子|肚子|灵魂|心情|祝福|笑容|颜值|核酸|瑜伽|运动|家务|自己|宿舍|基金|例假|貌美|捣乱|添乱|搞笑|摸鱼|围观|躺平|加油|鼓掌|气氛|卖萌|可爱|开心|快乐|辞职|考[试研]|结婚|面试|[人队班课家门差汗国院单话事会空觉困证货嘴脸胃心]$' +
  "|\\b(?:headache|meeting|question|cold|fever|work|job|idea|feeling|dream|shift|plans?|appointment|call|class|exam|nap|bus|taxi|cab|train|shower|walk|break|rest|sleep|look|going|homework|laundry|dishes|dogs?|cats?|kids?|baby|people|son|daughter|mum|mom|dad|wife|husband|boyfriend|girlfriend|friends?|brother|sister|life|news|problem|point|quick|shoes|myself|whatever|anything|everything)\\b", 'iu');
const counted = (v) => v.replace(/([\d一二两三四五六七八九十几半])\s*[卷罐打支份样提听双串]/gu, '$1个'), LOTS = /^(?:很多|好多|不少|一堆|一些|几个|点儿?|些|个)|(?:我?家里?的|我的)/gu;
const AWAY = /[去到回看]|不[动了起]|^[了着过得他她它你我谁]|什么|啥|^(?:it|him|her|them|you|us|up|out|back|any|every)\b|\b(?:to|back|up)\b/iu; // 我带他去医院, "bring it up"
const isObject = (v) => { const bare = counted(v).trim().replace(LOTS, '').replace(/好?[吃喝用玩]的/gu, '零食'); return bare !== '' && thing(bare) && !NOT_BROUGHT.test(bare); };
const SOME = '(?:[一二两三四五六七八九十几半\\d]+\\s*[个把张条盏瓶箱袋包盒杯套件块只根副台桶样份])?', TAIL = '(?:过去|过来|[去来上])?[吧呀啊哦哈啦呗咯嗷诶哒]*(?:(?:行|可以|好)[吗不]|怎么样)?[?？!！。~～]*$', MINE = '我(?:这[边儿里]?|那[边儿]?|家里?|自己|手[上头])?', LEAD = '(?:那|要不|不如|还是|就|然后)*', ALSO = '(?:会|能|可以|就|都|也|再|还|先|来|多|顺[路便]|早点|帮忙|可能|应该)*', OWN = '(?:(?: (?:is|are))? (?:on|from) (?:me|us)| (?:is|are) (?:mine|ours))';
const BROUGHT = [`^${LEAD}${MINE}${ALSO}(?:带|拿|搬|扛|拎|抱|捎|推|管|提供|贡献|负责|包|打印|买|订|备|出|准备(?=[点些个一两二三四五\\d]))上?(.+?)${TAIL}`, `^${LEAD}${MINE}${ALSO}把(.+?)(?:带|拿|搬|扛|拎|抱|捎|推)${TAIL}`,
  `^${LEAD}(.+?)(?:的话)?[就都也还]*${MINE}(?:能|可以|都|也|就|去|会|来)*(?:带|拿|搬|扛|拎|抱|拉|管|买|订|做|弄|写|画|打印|准备|负责|来|出|备|包了?)(?:上|好了)?${SOME}${TAIL}`, `^${LEAD}(.+?)[就都也]*(?:归我|交给我|算我的|包在?我身?上?)${TAIL}`, `^(.{2,}?)(?:带上?|拿上?|备[着好了]|够了?|来得及|搞定了?|做好了)${TAIL}`, `^(.+?)[也都](?:带上?|拿上?|备[着好了]|够了?|来得及|搞定了?|做好了)${TAIL}`, '^(?:我|me|mine)\\s*[:：-]\\s*(.+)$', '^(.+?)\\s*[:：-]\\s*(?:我|me|mine)$',
  "^(?:ok(?:ay)?,? |so |then |maybe |how about |shall |should |and )*(?:i|we)(?:'ll| will| can| could|'d| would)?(?: also| probably| just| happily)*(?: (?:be )?(?:going to|gonna|happy to))? (?:bring|supply|provide|take care of|handle|sort(?: out)?|organi[sz]e) (.+)$", "^(?:ok(?:ay)?,? |so |then |maybe |how about |and )*i(?:'ll| will| can| could|'d)(?: also| probably| just| happily)*(?: be (?:going to|gonna|happy to))? (?:take|cover|get|grab|make|do|buy|bake|cook|print|design|carry|pick up) (.+)$", "^(?:(?:i|we)(?:'m| am|'re| are) )?bringing (.+)$", `^(.+?)${OWN}$`, '^(?:put me down for|dibs on|i call) (.+)$'].map((v) => new RegExp(v, 'iu'));
const ANY_THING = [new RegExp(`^${LEAD}${MINE}${ALSO}带(.{1,14}?)${TAIL}`, 'iu'), new RegExp(`^(?:再|就|那)*带(?:[点些个几一两二三四五]|\\d)(.{1,14}?)${TAIL}`, 'iu'), /^(?:ok(?:ay)?,? |so |then |and )*(?:i|we)(?:'ll| will| can| could|'m going to)?(?: also| probably| just)*(?: be)? bring(?:ing)? (.{3,60})$/iu];
// One has much in life that is no thing for a stall, 我有肝炎, "I have a date": what they have, or make, goes by itself only where it is one of these.
const HAS = [`^${LEAD}${MINE}${ALSO}(?:有|做|烤)(.+?)${TAIL}`, `^${LEAD}(.+?)[就都也还]*${MINE}(?:也|都|还)*有${SOME}${TAIL}`, `^(.+?)[也都]?有了?${TAIL}`, "^(?:(?:i|we)(?:'ve| have)? )?(?:have|got|own) (.+)$", "^(?:i|we)(?:'ve| have) (.+)$"].map((v) => new RegExp(v, 'iu'));
const KNOWN = new RegExp('(?:灯|桌[子布椅]?|椅子?|凳子?|垫子?|布|伞|棚|帐篷|[推小拖]车|车|锅|炉子?|烤架|音[箱响]|喇叭|插[排座]|插线板|线|充电宝|电池|电源|胶[带水布]?|贴纸|剪刀|[纸笔杯盘碗筷勺刀叉瓶袋盒箱桶篮筐]子?|冰[块袋]?|水|饮料|可乐|汽水|啤?酒|茶|咖啡|奶茶?|果汁?|水果|零食|饼干?|面包|蛋糕|糖|薯片|瓜子|坚果|肉|菜|饭团?|寿司|三明治|沙拉|汤|点心|甜品|毯子?|相机|拍立得|相纸|三脚架|投影仪?|幕布|麦|话筒|琴|吉他|扑克|牌|桌游|球|球?拍|网|绳子?|钉子?|锤子?|工具箱?|梯子|架子?|招牌|海报|传单|黑板|价[签目]表?|收款码|零钱|蜡烛|打火机|气球|彩[带旗]|花|礼物|口罩|创可贴|药箱|急救包|雨[衣披]|手套|帽子?|暖宝宝|扇子?|风扇|纸巾|湿巾)$' +
  '|\\b(?:lamps?|lights?|tables?|chairs?|stools?|(?:table)?cloths?|umbrellas?|tents?|cart|trolley|car|van|pots?|pans?|stove|grill|bbq|speakers?|cords?|leads?|cables?|power ?bank|chargers?|batteries|tape|glue|stickers?|scissors|paper|pens?|markers?|cups?|glasses|plates?|bowls?|forks?|knives|spoons?|cutlery|napkins?|bags?|box(?:es)?|cooler|ice|water|drinks?|soda|coke|beers?|wine|juice|tea|coffee|milk|snacks?|crisps|chips|dip|bread|cakes?|cookies|brownies|sandwiches|fruit|salad|cheese|meat|food|blankets?|mats?|cushions?|camera|tripod|projector|screen|mic|guitar|cards|board games?|balls?|rackets?|nets?|ropes?|tools?|hammer|ladder|signs?|board|chalkboard|tags|change|candles?|lighter|balloons?|flowers?|kit|gloves|raincoats?)$', 'iu');
export const isKnown = (v) => { const bare = counted(v).trim().replace(LOTS, '').replace(/好?[吃喝用玩]的/gu, '零食').replace(/\s*[\d一二两三四五六七八九十几半]+\s*[个把张条盏瓶箱袋包盒杯套件块只根副台桶]$/u, ''); return isObject(v) && KNOWN.test(bare); };
// To 谁有折叠桌？ a bare 我有 is an answer, and as bare as a yes.
const I_HAVE = /^我?们?(?:这[边儿里]?|那[边儿]?|家里?)?[也都就还]*有(?:[的啊呀哦呢哈]|[一两三几]?[个把台盏张件套副])*$|^(?:i |we )?(?:do|have|got|have got)(?: one| two| some| both| a few)?$|^(?:i|we)'ve got(?: one| two| some| both| a few)?$/iu;
const NOTHING = /(?<!别|不要|不能)空[着]?手|两手空空|(?:什么|啥)[也都]?带不了|(?:什么|啥|东西)[也都就]?(?:不|没[法有]?)[可能]?带|不带(?:东西|什么|啥)?了?$|没(?:什么|啥|东西|(?:什么|啥)东西)[可能]*带|缺(?:什么|啥)我?[带补买拿]|\b(?:nothing (?:from (?:me|us)|to bring|sorry)|(?:got|have) nothing$|empty[- ]handed|(?:can'?t|cannot|won'?t|not) bring(?:ing)? (?:anything|much|stuff)|bring whatever|fill the gaps|i(?:'?ll| can| will) drive)\b/iu;
const TWO_THINGS = /[和、+＋&]|[\d一二两三四五六七八九十]\s*[个把张条盏瓶箱袋包盒根副台桶]|\b(?:and|two|three|four|five|some|a few|\d+)\b/i; // 灯和桌布, 折叠椅两把; one bare word may be how somebody feels: 困
const tidy = (v) => counted(marked(v).replace(/[\ue000-\ue003]/gu, '').replace(/,? (?:ok|okay|all right|if .*|on the way|too|as well|again|this time|(?:that )?i can bring)(?=[?.!]*$)/iu, '').replace(/[?.!]+$/, '')).trim();
// 灯和桌布, 贴纸 胶带 剪刀: nothing but things, two with a sign between them or three.
const isList = (w) => { const all = w.split(/[，,\s]+/u); return (TWO_THINGS.test(w) && isThing(w) && !NOT_BROUGHT.test(w)) || (/\p{sc=Han}/u.test(w) && new Set(all).size > 2 && all.every(isObject)); };
const bringsIt = (v) => {
  const w = tidy(v);
  return !/^[^我]{0,4}[你您](?!们[缺要])/u.test(w) && (NOTHING.test(w) || ANY_THING.some((re) => { const m = re.exec(w); return Boolean(m) && !AWAY.test(m[1]) && !NOT_BROUGHT.test(m[1].trim()); }) || isList(w) || HAS.some((re) => { const m = re.exec(w); return Boolean(m) && isKnown(m[1]); }) || BROUGHT.some((re) => { const m = re.exec(w); return Boolean(m) && isObject(m[1]); }));
};

// Asked back, and about the matter: 可以呀 几点, 要带什么吗. Not 你在哪, nor 你吃什么了.
const ASKS_BACK = any('几点|什么时候|啥时候|哪[天家]|几号|[在去]?哪(?:里|儿)?|多久|多长时间|几天|怎么[去走来过]|(?:都|还)?有谁|谁[去来在]|几个人|多少人?|[带穿吃喝买缺](?:点|些)?(?:什么|啥)|够[吗不]|你们?(?:说|觉得|看|想)?呢', en("what time|when|where|how long|how far|who else|who(?:'s| is) (?:coming|going|there)|what day|which day|what (?:should|shall|can|do) (?:i|we) (?:need to )?bring|(?:should|shall|do) i (?:need to )?(?:bring|get|grab|buy|make) (?:anything|something)|what about you|and you"));
const MATTER = any('见面?|碰[头面]|集合|开始|结束|出发|地[点址方]|位置|大概|具体|大约|需要|合适|方便|有空|可以|[到去来走吃用拿取借还是在都会能给人个店带]', en('meet|start|end|finish|over|need|coming|going|there|get|want|exactly|again|borrow'));
const aboutIt = (v) => has(v, ASKS_BACK) && !/^你们?.{0,2}(?:在哪|哪(?![天家]))|了[?？]?$|where are you/iu.test(v) && !SAID.test(without(marked(v), ASKS_BACK, TAGS, MATTER, PAD, BITS));

// What may stand beside an answer: more about this matter, a reason in words that say no more than that, or a glad word. 可以 不过我五点得走, 不行 那天要加班, 可以呀 好久没见了. Not 行 我猫丢了.
const REASONS = any('加班|上班|下班|上课|值班|出差|开会|考试|搬家|接娃|带娃|在外地|出门|有[会课]|约了人?|一起|吃[个顿]?饭|火锅|请客|订[位座]|开车|接你们?|老地方|[你我]家|楼下|门口|记得|用完|(?:太|有点儿?|好|挺|比较)[早晚远赶近紧]了?|起不来|可惜|补觉|[早晚中]班|排班', en("at work|work|working|class|travell?ing|on a trip|leav(?:e|ing)|arriving|(?:wake|call|ping|text) me(?: up)?|get there|(?:have|got|need) to|gotta|(?:the usual|my|your) place|at (?:mine|yours)|downstairs"));
const GLAD = any('好久[不没]见|想(?:死)?你们?|期待|等你们?|太[好棒]了|开心|辛苦|么么哒|爱你们?|正好?|不对|等等|[搞说打]错了?', en("no,? wait|wait|i mean|can'?t wait|been (?:ages|too long|a while)|long time no see|looking forward(?: to it)?|miss you|excited|thanks|cheers|love it|yay|ages"));
// More about the thing: 应该够用, 上次那个还能用, "should be enough". Not what somebody else is to bring, 你带点咸的吧.
const OF_THINGS = any('以防万一|好[吃喝用]|上次|家里|车[上里]?|现成|备用|多余|刚买|新买|超市|网上|下单|到货|手工|亲手|自己|大家|路上|顺路|提前|再[说加]|其他|别的|还有|[够用大小重沉轻放帮搬拿买装摆挂铺照亮坐新旧多少几分缺晒遮吃喝甜咸辣做洗修充电满两三四五]', en('enough|big|small|heavy|spare|extra|old|new|in the car|from home|at home|last time|left ?over|just in case|if needed|on the way|should'));
const besideIt = (v, things) => !SAID.test(without(without(marked(v), TAGS, GLAD, REASONS, FREE, HOW, BESIDE, ...(things && !/你(?!们)|\byou\b/iu.test(v) ? [OF_THINGS] : []), MATTER), PAD, SHORT, BITS)) || (/带|\bbring/i.test(v) && bringsIt(v) && !asksSomething(v));

const NEW_TOPIC = /^(?:[哦噢啊诶哎嗯]*对了|哦对|话说(?:回来)?|顺便(?:问|说)(?:一?[下句])?|还有(?:个|件)?事|突然想起来?|by the way|btw)[，,\s]*/iu, STILL_THINKS = /别催|再想|在想|纠结/;
const OPENS = /^(?:em+|hmm+|ooh?|ugh|um+|oh|嗯+[，, ]|呃+|诶|哎)[，,\s]*(?=\S)/iu, ARRIVES = /^(?:不好意思|抱歉|sorry)?[，,\s]*(?:我?[才刚]{1,2}(?:看到|看见)(?:消息|了)?|我?看了?一?下(?:日历|日程|时间|安排)?|看到了|(?:just|only) saw (?:this|it)|cool|nice|awesome|amazing|yay|aww+)?$/iu;
// 可以呀几点 and 不行那天有事 are two pieces, written as one.
const FIRST = /^(?:(?:[好行成中妥可嗯]|可以|没问题|不行|不可以|不太行|没空|去不了|来不了|不方便|不了|不去|不来)[呀啊哦噢的吧哒滴诶欸嘞哈嗯耶呢]{1,3}|(?:[好行]|可以|不行|没问题|没空|去不了|来不了)(?=那|但|不过|几点|[在去]哪|什么时候|啥时候|周|我(?!们)|[改换]|要不))(?=[^话\s])/u, FIRST_EN = /^(?:yes+|yep|yeah|yup|sure|ok(?:ay)?|no|nope|nah|great|perfect|fine|sorry)(?= )/i;
const parts = (v) => { const [topic] = NEW_TOPIC.exec(v) ?? [], rest = v.slice(topic?.length ?? 0), [first] = FIRST.exec(rest) ?? FIRST_EN.exec(rest) ?? []; return [topic, ...(first ? [first, rest.slice(first.length).trim()] : [rest])].filter(Boolean); };

// What each piece of a line is to such a question. `is`: it `says` a day, an hour or a thing, or is a day `alone`; a bare `yes` or no; it asks `about` the matter, or `asks` something else; begins a new `topic`, puts it `off`; stands `beside` an answer (besideIt); and what nobody can place, `other`.
const words = once();
const read = (asks, whole, soon = false) => words(`${asks.slice(0, LONG)}\0${whole.slice(0, LONG)}\0${soon}`, () => {
  const question = asks.slice(0, LONG), line = whole.slice(0, LONG);
  const kind = asksFor(question), [, asker] = /帮\s*(\S{1,12}?)\s*问一下|asking for ([^:：]{1,24})/iu.exec(question)?.filter((v, i) => !i || v) ?? [], said = spoken((asker ? line.replaceAll(asker, /\p{sc=Han}/u.test(line) ? '你' : 'you') : line).replace(OPENS, '').replaceAll('’', "'")).replace(/@\S+/g, ' ').replace(LAUGH, ' ').replace(PICTURE, ' ').replace(/\bgood (?:night|morning|evening|afternoon)\b/gi, ' ').replace(/(?<![ap]\.?m)\.(?=\s|$)/gi, '。');
  const hour = HOUR.test(question) && !NO_HOUR.test(question);
  let after = soon; // Thursday works, say seven
  const of = (v) => {
    const by = kind === 'when' ? timely(v, after, hour) : kind === 'yes' ? agreed(v) && 'yes' : kind === 'things' && WHO_HAS.test(question) && I_HAVE.test(bareOf(v)) ? 'yes' : kind === 'things' && !aboutIt(v) && (bringsIt(v) || (after && /\b(?:too|as well)\b/i.test(v) && isObject(tidy(v)))) && 'says'; // I'll bring stickers, chalkboard too
    after ||= Boolean(by);
    return by || (NEW_TOPIC.test(v) && !v.replace(NEW_TOPIC, '') ? 'topic' : aboutIt(v) ? 'about' : NOT_KNOWN.test(v) || STILL_THINKS.test(v) ? 'off' : asksSomething(v) ? 'asks' : besideIt(v, kind === 'things') ? 'beside' : 'other');
  };
  if (kind === 'things' && isList(tidy(said))) return [{ v: said, is: 'says' }];
  const all = (said.match(CLAUSES) ?? []).map((v) => v.trim()).map((v) => (kind === 'things' ? v.replace(/^(?:and|plus|also|还有|另外|再加)[\s,，]*(.+)$/iu, '$1 too') : v)).filter((v) => SAID.test(v) && !HELLO.test(v.replace(/[!！?？.。…]+$/, '')) && !ARRIVES.test(v)).flatMap((v) => {
    const whole = { v, is: of(v) }, all = parts(v), split = all.length < 2 ? [whole] : all.map((w) => ({ v: w, is: of(w) }));
    return FIRST_EN.test(v) && (['yes', 'says'].includes(whole.is) || (split.at(-1).is === 'other' && !/^but\b/i.test(split.at(-1).v))) ? [whole] : split; // "yeah that was wild" is no yes
  }).filter(({ v, is }) => !['other', 'asks'].includes(is) || SAID.test(without(v, PAD, BITS))); // maybe, "I guess?"
  if (!all.length) return kind && kind !== 'things' && HANDS.test(line) ? [{ v: line, is: 'yes' }] : [];
  return all.filter(({ is }, i) => !(is === 'topic' && all[i + 1] && all.slice(i + 1).every((w) => ['says', 'alone', 'yes', 'about', 'beside'].includes(w.is)))); // 对了 周四可以: behind it there is nothing but the answer
});
// By its words alone: whether it is an answer. `says`, `yes`, or null. The line goes whole or not at all, so where one piece of it is about anything else it is none; and a yes has to come first, 晚饭吃啥 你定.
function answer(question, line, soon) {
  const is = read(question, line, soon).map((v) => v.is);
  if (confides(line) || is.some((v) => ['topic', 'asks', 'off', 'other'].includes(v))) return null;
  return is.includes('says') || is.includes('alone') ? 'says' : is[0] === 'yes' ? 'yes' : null;
}

// How somebody is called in what is said to them: 苏苏你还好吗？ at its beginning, 你呢苏苏 at its end; `first`: at the beginning, and then a pause, 阿乐 开车慢点.
export function calling(names) {
  const all = [...new Set(names)].map((v) => `${v.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}${/^(?:will|may)$/i.test(v) ? '(?=\\s*[,，])' : ''}`).join('|'), hey = '^(?:hey|hi|hello|哎|诶|欸|喂|嗨|哈喽)?[\\s,，]*'; // "Will four do?" is asked of nobody called that
  return { asked: new RegExp(`${hey}(?:${all})(?![a-z])|(?:[,，、?？!！吗呢吧啊呀]\\s*|(?<=\\p{sc=Han})\\s+)(?:${all})[^\\p{L}\\p{N}]*$`, 'iu'), first: new RegExp(`${hey}(?:${all})[\\s,，]`, 'iu') };
}
export const asksThem = (text, called) => text.split(/(?<=[?？!！。\n])/).some((v) => asksSomething(v) && called.some(({ asked }) => asked.test(v.trim())));
export const callsThem = (text, called) => called.some(({ first }) => first.test(text));

// Whether this line goes to the agent whose question it is written under. `since`: what was written there since that question, but for what went to its agent under it; `own` is what they wrote themselves, `owner` what whoever sent the agent did. A bare yes may be for any of
// that, 我先去洗澡了 or a photo, unless it answers the question too, as the owner's own words never do, or is a laugh, and of their own for what they have asked; a day or a thing only for what somebody has asked that it would answer as well,
// 周六去爬山吗？ `others`: how those are called (`calling`) to whom it would not be for the agent. `soon`: within two minutes of a line of theirs that went.
export function goes(question, line, { since = [], others = [], soon = false } = {}) {
  const is = line.length <= LONG && answer(question, line, soon);
  if (!is || asksThem(line, others) || callsThem(line, others)) return false;
  const open = since.filter((m) => m.attachments?.length || m.text.length > LONG || (/[\p{L}\p{N}]/u.test(m.text.replace(LAUGH, '')) && (m.owner || !answer(question, m.text)) && (!m.own || read(question, m.text).some((v) => ['asks', 'topic'].includes(v.is)))));
  // A question of somebody else is read widely: 还是你周六陪我去？ and 周六谁来？ are answered by a day as well.
  return is === 'yes' ? !open.length : !open.some((m) => !m.own && asksSomething(m.text.slice(0, LONG)) && [m.text, m.text.slice(0, LONG).replace(/还是|谁|\b(?:or|who)\b/giu, ' ')].some((v) => answer(v, line)));
}
// Whether the card of whoever sent the agent asks about a line that did not go: one with a trace of an answer in it, or a question about the matter; to a question whose answers no words tell, `first`, the first one they write. Never a hello, a laugh or a
// put-off, nor what only asks or speaks of something else.
const TRACE = any(`(?:可以|不?行|不能|没问题|好|[有没])${END}`, '[有没][空事课约]|[有没]时间|[去来赶到]不[了及]|方便|加班|上班|上课|出差|没有|[拿借]', en("yes+|yeah|no|sure|ok|okay|free|busy|can'?t|works?")), PASSES = /\b(?:after|before|in|on|at|for|from|by|about|has|had|went|goes?)\b/i, COMES = /[去来]不[了成]|不[去来]|\b(?:can'?t|won'?t) (?:make it|come|be there)\b/iu, LACKS = /[缺差没带拿买搬拉]|\b(?:bring|have|need|got|get)\b/iu;
// Null: nobody can place it. False: it says nothing here.
export function mayAnswer(question, line, first = false) {
  const kind = asksFor(question), all = read(question, line), topic = all.findIndex((v) => v.is === 'topic'), till = topic < 0 ? all : all.slice(0, topic);
  // seven?, 水果行吗: a question, and an answer in it.
  const offers = (v) => { const bare = tidy(v.replace(/(?:行|可以|好)[吗不]\s*[?？]?$|^(?:maybe|perhaps|or) /giu, '').replace(/[?？!！\s]+$/u, '')); return kind === 'when' ? timely(bare, true) : kind === 'things' && (isThing(bare) || isObject(bare)) && !PASSES.test(bare); };
  const traces = till.some(({ v, is }) => ['says', 'alone', 'yes', 'about'].includes(is) || (is === 'asks' && offers(v)) || (['other', 'beside'].includes(is) && (kind === 'things' ? brings(v) || ((isThing(tidy(v)) || isObject(tidy(v))) && !PASSES.test(v)) || LACKS.test(v) || COMES.test(v) : kind ? !NO_YES.test(v) && (has(v, TRACE) || (kind === 'when' && (/[\ue000\ue002\ue003]/.test(marked(v)) || timely(v, true)))) : first)));
  return traces || (till.some(({ is }) => ['other', 'beside'].includes(is)) ? null : false);
}
