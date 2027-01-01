// The demo: six friends and their chats in English and Chinese, and what the made-up ones and the scripted agents do. They act on what
// happens in the chats and through the same functions as anyone else; the one thing the app grants them is that a made-up person
// lets a talk between agents start at once (requestTalk in store.js). The same friends live on a server of one's own that was begun with
// `--friends` (`state.friends`), where Mia is its owner and nothing of hers is scripted.
import { initials } from './store.js';
import { accessible, actor, agentSend, concludeNegotiation, hearing, keptAway, linksTo, mayRead, namesIn, outcomesFor, ownerOf, ownersOf, questionBehind, questionOf, saidIn, takesOn, turnIn, wishOn } from './agents.js';
import { oneOffer, yesUnder } from './typed-yes.js';
import { asksSomething, bareName, confides, firstName, onClock, remindAt, withNames } from '../public/chat-view.js';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

// A text of the demo in both languages: the English one, whose Chinese is found by it.
const ZH = {};
const both = (en, zh) => { ZH[en] = zh; return en; };

const PHOTOS = '/assets/people/'; // whose they are: public/assets/people/CREDITS.md
const photo = (name, size) => ({ attachments: [{ id: `photo-${name}`, name: `${name}.jpg`, type: 'image/jpeg', size, url: `${PHOTOS}${name}.jpg` }] });

// Whoever opens the demo is Mia. The script plays the others, and nobody plays Mia.
const PEOPLE = [
  ['mia', both('Mia', '米粒'), '#e36a8d', both('Eats well, sleeps late', '好好吃饭')],
  ['leo', both('Leo', '阿乐'), '#d88b48', both('Takes the long way round', '总爱绕远路')],
  ['sora', both('Sora', '苏苏'), '#9b6cc1', both('Makes candles, no rush orders', '做蜡烛，不接急单')],
  ['ava', both('Ava', '小雅'), '#5f76e8', both('Draws. Answers slowly', '画画的，回得慢')],
  ['nina', both('Nina', '娜娜'), '#4e93b8', both('Call me for hot pot', '火锅随叫随到')],
  ['noah', both('Noah', '方舟'), '#52a77e', both('Listening to something', '在听歌')],
];

// The marks on a chat itself are Mia's; anyone else's stand under `preferences`. Leo's chat says how far each of them has read, since
// what her own agent wrote in between is nothing new to Mia.
const UNMARKED = { pinned: false, muted: false, archived: false, unread: 0 };
const CHATS = [
  { id: 'chat-stall', type: 'group', title: both('Stall crew', '摆摊小分队'), memberIds: ['mia', 'leo', 'sora', 'ava'], color: '#439b8b',
    unread: 1, mentions: 1, preferences: { ava: { ...UNMARKED, unread: 1 } } },
  { id: 'chat-ava', type: 'direct', title: 'Ava', memberIds: ['mia', 'ava'], unread: 2 },
  { id: 'chat-nina', type: 'direct', title: 'Nina', memberIds: ['mia', 'nina'], preferences: { nina: { ...UNMARKED, unread: 1 } } },
  { id: 'chat-leo', type: 'direct', title: 'Leo', memberIds: ['mia', 'leo'], unread: 2, reads: { mia: 3, leo: 6 } },
  { id: 'chat-birthday', type: 'group', title: both("Nina's birthday (shh)", '娜娜生日（嘘）'), memberIds: ['mia', 'noah', 'leo', 'sora', 'ava'], color: '#e1a74b' },
  { id: 'chat-ski', type: 'group', title: both('Ski weekend', '周末滑雪'), memberIds: ['ava', 'leo', 'sora', 'mia'], color: '#7665d8', muted: true,
    preferences: { ava: { ...UNMARKED, unread: 3 } } },
];

// Chat, ID, who wrote it, how many minutes ago (`night`: since Mia slept, 23:41 or so), the text, and what else the
// message has. People leave out full stops; an agent writes whole sentences, names its person and never says "I".
// What belongs together lies less than five minutes apart: from there on the chat puts the time between two lines.
const MESSAGES = [
  ['chat-stall', 's1', 'leo', 1560, ({ stall }) => stallNews(stall), { reactions: [{ emoji: '🎉', userIds: ['sora', 'mia', 'ava'] }] }],
  ['chat-stall', 's2', 'sora', 1558, both('aaaah yes', '啊啊啊太好了')],
  ['chat-stall', 's3', 'ava', 1555, both("oh no, my stickers aren't done", '完了 我贴纸还没画完')],
  ['chat-stall', 's4', 'mia', 1553, both('I have a tablecloth, the white one', '桌布我有 白的那块')],
  ['chat-stall', 's5', 'sora', 310, both('30 of them. burnt a finger', '30 个 手都烫了'), photo('candles', 55682)],
  ['chat-stall', 's6', 'leo', 307, both('can we even sell that many haha', '卖得完吗哈哈哈')],
  ['chat-stall', 's7', 'sora', 306, both("if not, they're all yours", '卖不完你包圆')],
  ['chat-stall', 's8', 'leo/muse', 20, both("Asking for Leo: a practice run at Leo's before the stall? One hour is enough. @mia @sora, which day suits you?", '帮阿乐问一下：出摊前先来阿乐家试摆一次？一小时就够，@mia @sora 哪天有空'), { mentions: ['mia', 'sora'] }],

  ['chat-ava', 'a1', 'ava', 2950, both("where's that bakery you told me about", '你说的那家面包店在哪')],
  ['chat-ava', 'a2', 'mia', 2946, both('right by the metro exit, big tree in front', '地铁口出来右转 门口有棵大树')],
  ['chat-ava', 'a3', 'ava', 2860, both('got some. so good I could cry 😭', '买到了 好吃哭了😭'), { reactions: [{ emoji: '❤', userIds: ['mia'] }] }],
  ['chat-ava', 'a4', 'ava', 41, both('the stickers are done!', '贴纸画好了！'), photo('sticker', 102183)],
  ['chat-ava', 'a5', 'ava', 40, both('want to show you the stickers in person, half an hour is enough. which day are you free?', '想当面给你看下贴纸 半小时就行 最近哪天有空？')],

  ['chat-nina', 'n1', 'nina', 190, ({ party, spoken }) => partyNight(isNext(party, spoken))],
  ['chat-nina', 'n2', 'mia', 186, both('why?', '怎么啦')],
  ['chat-nina', 'n3', 'nina', 185, both("nothing. you're all being weird lately 😏", '没事 就觉得你们最近怪怪的😏')],
  ['chat-nina', 'n4', 'mia', 183, both('who, us? 😂', '哪有😂')],

  ['chat-leo', 'l1', 'leo', 4400, both('can I borrow your big suitcase for the stall? for all the stuff', '出摊那天能借下你那个大箱子吗 装货用')],
  ['chat-leo', 'l2', 'mia', 4397, both('sure, one wheel is crooked', '行 有个轮子是歪的')],
  ['chat-leo', 'l3', 'leo', 4396, both('as long as it rolls', '能滚就行')],
  ['chat-leo', 'l4', 'leo', (night) => night, both("is the price list done? I'd start on the layout", '价目表写好了吗 我想先排版'), { delivery: { 'mia/dots': 'delegation_candidate' } }],
  ['chat-leo', 'l5', 'mia/dots', (night) => night - 0.4, both('Mia has written it. Only the candles are missing, Sora still has to name a price.', '米粒写好了，只差蜡烛的价钱，要等苏苏定。'), { replyToId: 'l4' }],
  ['chat-leo', 'l6', 'leo', (night) => night - 2, both("ok I'll do the rest first. night", '好 那我先排别的 晚安')],

  ['chat-birthday', 'b1', 'noah', 3010, ({ party, spoken }) => partyDay(isNext(party, spoken))],
  ['chat-birthday', 'b2', 'mia', 3007, both("hot pot then. she's been going on about it for weeks", '那吃火锅吧 她念叨半个月了')],
  ['chat-birthday', 'b3', 'sora', 3006, '+1'],
  ['chat-birthday', 'b4', 'leo', 3003, both("usual place, I'll book", '老地方 我来订')],
  ['chat-birthday', 'b5', 'ava', 3000, both("I'll get the cake. chestnut", '蛋糕我来 栗子的')],
  ['chat-birthday', 'b6', 'noah', 2955, both('nobody let it slip', '谁都别说漏嘴啊')],
  ['chat-birthday', 'b7', 'leo', 2954, '@mia 👀', { mentions: ['mia'] }],
  ['chat-birthday', 'b8', 'mia', 2953, both('my lips are sealed!!', '我嘴很严的！！')],

  ['chat-ski', 'k1', 'leo', 8700, both('this time last year', '去年这时候'), photo('snow', 79646)],
  ['chat-ski', 'k2', 'sora', 8697, both("who's teaching me to brake this year", '今年谁教我刹车')],
  ['chat-ski', 'k3', 'ava', 8694, both('you fall until you can', '摔着摔着就会了')],
  ['chat-ski', 'k4', 'leo', 4600, ({ stall }) => cabinNews(stall + 7)],
  ['chat-ski', 'k5', 'mia', 4597, both('the bed by the fire is mine', '壁炉边那张床是我的')],
  ['chat-ski', 'k6', 'sora', 4596, both('dream on', '想得美'), { reactions: [{ emoji: '😂', userIds: ['leo', 'mia'] }] }],
];
// Which days they mean depends on today, and is said once: the stall and the ski trip a week after it by their dates, Nina's Friday as one speaks
// of it two days before, or today. Nobody calls the stall Saturday: whoever reads that on a Thursday takes it for the next.
const dateOf = (day, zh) => { const d = new Date(day * DAY); return zh ? `${d.getUTCMonth() + 1}月${d.getUTCDate()}号` : `${d.getUTCDate()} ${d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })}`; };
const stallNews = (day) => both(`we got the stall!! Saturday ${dateOf(day)}, right by the entrance`, `摊位批下来了！！${dateOf(day, true)}周六 靠门口`);
const cabinNews = (day) => both(`cabin's booked for ${dateOf(day)}! there's a fireplace 🔥`, `木屋订好了！${dateOf(day, true)} 有壁炉🔥`);
// What Mia has let dots say about her, under Me > My agent: an agent sees nothing of a chat but what it is given, so whatever dots knows besides, it knows from here. Not whose
// evening that is.
const aboutMia = (stall, party) => both(`Busy on ${dateOf(party)} in the evening. The stall is on ${dateOf(stall)}. The price list is done but for the candles: Sora still has to name a price.`,
  `${dateOf(party, true)}晚上有约，${dateOf(stall, true)}出摊。价目表写好了，只差蜡烛的价钱，等苏苏定。`);
// To a day that comes only with the stall or after it, dots to Mia and Leo in the group; and to that evening.
const THAT_EVENING = both('You have something on that evening. Which other day are you free?', '那晚你有约。你还有哪天有空？'), NOT_THEN = both('You are not free then. Which other day are you?', '那时候你没空。你还有哪天有空？');
const beforeIt = (day) => both(`The stall is on ${dateOf(day)}. Which day before it?`, `${dateOf(day, true)}就出摊了，那之前你哪天有空？`), sayBefore = (day) => both(`the stall is on ${dateOf(day)} 😂 any day before that?`, `${dateOf(day, true)}就出摊了😂 那之前呢`);
const partyDay = (next) => both(`Nina's birthday is ${next ? 'next' : 'on'} Friday, you all remember right`, `娜娜${next ? '下' : ''}周五生日 都记得吧`);
const partyNight = (next) => both(`are you doing anything ${next ? 'next ' : ''}Friday night`, `${next ? '下' : ''}周五晚上你有事吗`);
for (const next of [false, true]) [partyDay, partyNight].forEach((line) => line(next)); // known in both languages, whichever was said
const HOT_POT = both('Friday 19:00, hot pot at the usual place. Leo books, Ava brings the cake', '周五 19:00 老地方火锅，阿乐订位，小雅带蛋糕');

// Noah's plan for the two of them waits for Ava, and nobody says yes to it in her place: whoever takes up her phone finds something that is theirs to answer.
const CAKE = both('Friday 17:30, picking up the cake together', '周五 17:30 一起去取蛋糕'), AT_THE_DOOR = both('ok, see you at the shop door', '好 店门口见');

const BY_HAND = both('done! only the candles are missing, Sora still has to name a price', '写好了 就差蜡烛 等苏苏定价');

const agent = (ownerUid, name, more) => ({ uid: `${ownerUid}/${name}`, ownerUid, name, demo: true, revoked: false, ...more });

// The state a new server starts with. `offset`: minutes from the clock of whoever it is for to UTC. `friends`: it is the owner's own, and
// what the script keeps there: when one of them starts something next, and what they have started.
export function seed({ now = Date.now(), offset = new Date(now).getTimezoneOffset(), friends } = {}) {
  const ago = (minutes) => new Date(now - minutes * MINUTE).toISOString(), clock = now - offset * MINUTE, day = (at) => Math.floor(at / DAY);
  let slept = day(clock) * DAY + (23 * 60 + 41) * MINUTE;
  while (clock - slept < 6 * HOUR) slept -= DAY;
  if (day(clock) - day(slept) > 1) slept += HOUR; // before the morning that is two dates ago: an hour later it was yesterday, as one says
  const night = (clock - slept) / MINUTE, party = CHATS.find((c) => c.id === 'chat-birthday').memberIds, stall = stallDay(day(clock)), hotPot = momentIn(HOT_POT.split(',')[0], offset, now), dinner = dayAt(offset, Date.parse(hotPot));
  // What stands there was said on its day: `said`, by the minutes that have passed since.
  const said = (text, minutes) => (typeof text === 'function' ? text({ stall, party: dinner, spoken: day(clock - minutes * MINUTE) }) : text);
  const state = {
    version: 1, currentUserId: 'mia', updatedAt: ago(0), stallDay: stall,
    users: PEOPLE.map(([id, name, color, bio]) => ({ id, name, username: id, bio, avatar: initials(name), picture: `${PHOTOS}${id}.jpg`, color, ...(id !== 'mia' && { demo: true }) })),
    agents: [agent('mia', 'dots', { mayShare: aboutMia(stall, dinner) }), agent('leo', 'muse', { mayShare: both('There is room for a practice run at my place.', '我家客厅摆得下，可以来试摆。') }),
      agent('sora', 'duet', { mayShare: both('Free on Wednesday from six. Not on Tuesday.', '周三六点以后有空，周二不行。') })],
    delegates: { mia: 'mia/dots' }, // it may answer while she is away, as it did in the night (l5)
    conversations: CHATS.map((c) => ({ ...UNMARKED, ...structuredClone(c), ...(c.type === 'group' && { avatar: initials(c.title) }),
      // Noah put this up by hand, and everyone said yes. It stands under the last thing that belongs to it, the cake.
      ...(c.id === 'chat-birthday' && { outcomes: [{ id: 'o-birthday', text: HOT_POT, due: hotPot, sourceId: 'b5', proposedBy: 'noah', required: [...party], confirmedBy: [...party],
        confirmedAt: Object.fromEntries(party.map((uid) => [uid, ago(2960)])), status: 'agreed', at: ago(2985), agreedAt: ago(2960) },
        ...(friends ? [] : [{ id: 'o-cake', text: CAKE, due: momentIn(CAKE.split(',')[0], offset, now), sourceId: 'b5', proposedBy: 'noah', required: ['noah', 'ava'], confirmedBy: ['noah'], confirmedAt: { noah: ago(2950) }, status: 'proposed', at: ago(2950) }])] }) })),
    // Before s8 stands what Leo had muse ask, for him alone.
    messages: MESSAGES.flatMap(([conversationId, id, senderId, when, text, more]) => [...(id === 's8' ? [{ id: 's8-goal', conversationId, senderId: 'leo', privateTo: 'leo', text: STALL.asks, createdAt: ago(21),
      assist: { kind: 'goal', agentUid: senderId, targetId: id, asked: more.mentions, deadline: ago(21 - 24 * 60) } }] : []), { id, conversationId, senderId, text: said(text, when), createdAt: ago(typeof when === 'function' ? when(night) : when),
      ...structuredClone(more), ...(id === 's8' && { demoHint: WHICH_DAY, goalId: 's8-goal' }) }]),
    settings: { theme: 'system', sound: true, demoReplies: true, agentTalks: 'ask' },
    calls: [],
  };
  if (!friends) return state;
  // Until the owner connects their own, Mia has no agent, and what dots did for her she did herself.
  const message = (id) => state.messages.find((m) => m.id === id);
  Object.assign(state, { friends, delegates: {}, agents: state.agents.filter((a) => a.ownerUid !== 'mia') });
  Object.assign(state.conversations.find((c) => c.id === 'chat-leo'), { unread: 1, reads: { mia: 5, leo: 6 } });
  Object.assign(message('l5'), { senderId: 'mia', text: BY_HAND });
  delete message('l4').delivery;
  delete message('s8').demoHint;
  return state;
}

// The first time the owner of such a server signs in: only now does anybody know in which language and by which clock, so the friends
// begin here, as if they had just written.
export async function meetFriends(store, { language, offset } = {}) {
  offset = Number.isInteger(offset) && Math.abs(offset) <= 14 * 60 ? offset : new Date().getTimezoneOffset();
  store.seed = () => seed({ offset, friends: { offset, next: tomorrow(offset), told: [] } });
  await store.reset();
  if (language === 'zh-CN') await speakChinese(store);
}

// Whoever opens the demo in Chinese finds it in Chinese, names too: every text that is still word for word the demo's, while what
// people wrote themselves stays. shortcut: one way; reset it from an English window to go back.
export async function speakChinese(store) {
  const s = store.state;
  const dinner = s.conversations.find((c) => c.id === 'chat-birthday')?.outcomes?.find((o) => o.id === 'o-birthday')?.due;
  if (s.stallDay) [stallNews, beforeIt, sayBefore, (day) => cabinNews(day + 7), (day) => dinner && aboutMia(day, dayAt(s.friends?.offset, Date.parse(dinner)))].forEach((line) => line(s.stallDay)); // said in an earlier run
  let any = false;
  const translate = (list = [], ...keys) => {
    for (const v of list) for (const k of keys) if (Object.hasOwn(ZH, v[k])) { v[k] = ZH[v[k]]; any = true; }
  };
  const ours = s.users.filter((u) => u.demo || u.id === s.currentUserId); // whoever joined may be called Leo as well
  translate(ours, 'name', 'bio');
  translate(s.agents, 'mayShare');
  translate(s.messages.filter((m) => !m.clientMessageId || scriptWrote(m)), 'text', 'demoHint');
  for (const m of s.messages.filter((v) => v.answers && scriptWrote(v))) m.answers = m.answers.map((v) => ZH[v] ?? v);
  translate(s.conversations, 'title');
  for (const c of s.conversations) { translate(c.negotiations, 'summary'); translate(c.outcomes, 'text'); }
  if (!any) return;
  for (const u of ours) { store.preferences(u.id).language = 'zh-CN'; u.avatar = initials(u.name); }
  for (const c of s.conversations) if (c.avatar) c.avatar = initials(c.title);
  await store.persist();
  store.emit('demo.reset');
}

// The first scene: a goal about s8, on which three agents find a time, Sora's joining a moment after Mia's. What day suits her Mia writes
// herself: the empty box asks that (`demoHint`) until there is a result. Told nothing, dots asks her.
const WHICH_DAY = both('Which day are you free?', '你哪天有空？');
const STALL = { asks: both('Ask Mia and Sora which day suits them for a practice run at mine before the stall', '问问米粒和苏苏，出摊前哪天有空来我家试摆一次'), joins: 'sora/duet',
  says: { sora: both('Sora is free on Wednesday from six.', '苏苏周三六点以后有空。'), // when somebody is free, never what sounds like their yes: that they give themselves, on the card
    leo: both("Come to Leo's, the living room is big enough.", '来阿乐家吧，客厅摆得下。') },
  again: { sora: both('Sora is free then.', '苏苏那时候有空。'), leo: both("Leo is free then too, still at Leo's.", '阿乐那时候也有空，还是来阿乐家。') },
  what: both("trying the stall out at Leo's", '在阿乐家试摆一次'),
  // Mia may as well type which day suits her. Then Sora does too, and Leo's agent puts up the result; where she names none, Leo asks.
  typed: { wednesday: both('Wednesday from six works', '周三六点以后可以'), tuesday: both("Tuesday's no good. Wednesday from six works", '周二不行 周三六点以后可以'), other: both('works for me too', '我也可以'),
    none: both('so which day works for you?', '那你哪天行'), ask: (day) => both(`${day[0].toUpperCase()}${day.slice(1)} works for you?`, `${day}你行吗？`), tomorrow: both('too late for today 😂 Tomorrow works for you?', '今天来不及了😂 明天你行吗？') } };
// The second: Mia answers a5 herself, with the sentence dots thought of, and Ava comes by at the time in it. Or dots asks Ava. Given no day it asks
// Mia for one first; and what she says besides, "周三要去医院，周四下午可以", it keeps: Ava reads of the Thursday alone. She asks
// whether no other day would do, and names none, for nobody has told her of one; and dots asks Mia whether it may pass on her own words, with two answers to tap. If Mia has said 别说 already, it does not even ask.
const STICKERS = both('seeing the stickers', '看贴纸'), UNCLEAR = both('I did not get that.', '我没听懂。'), WHICH_OF_TWO = both('Saturday or Sunday?', '周六还是周日？'), TWO_DAYS = [both('Saturday', '周六'), both('Sunday', '周日')], MAY_I = [both("Don't say why, go on", '别说，接着约'), both('You may say it', '可以说')];
const WHY_NOT = /为什么|为啥|怎么(不|没)|不(行|可以|方便)(吗|嘛|么)|\bwhy\b|\bno other day\b|\bnot (on )?\w+day\b.*\?/i, ILL = /医院|看病|手术|\b(hospital|doctor|surgery)\b/i;

// What an agent tells its person alone about these messages, out of nothing else; to catch up, for as long as they are the last.
const TOLD = {
  catchup: {
    s8: both('Leo would like a practice run at his place before the stall, an hour is enough. He waits to hear which day suits you.', '阿乐想在出摊前先去他家试摆一次，一小时就够，在等你说哪天有空。'),
    l6: both('Last night Leo asked about the price list, and got an answer for you: only the candles are missing. Leo goes on with the rest. Nothing there needs an answer.',
      '昨晚阿乐问价目表，已经替你答了：只差蜡烛的价钱。阿乐先排别的，没有要你回的。'),
    k6: both('The cabin is booked, and it has a fireplace. The bed beside it is already being fought over. Nothing there needs an answer.',
      '木屋订好了，有壁炉。壁炉边那张床已经有人抢了。没有要你回的。') },
  explain: { s8: both('Before the stall itself Leo would like you and Sora to set it up once at his place, to see that it works. An hour is enough. He asks which day you are free.', '正式出摊前，阿乐想请你和苏苏先去他家把摊子摆一遍，练练手，一小时就够。他在问你们哪天有空。'),
    a5: both('Ava would like to show you the stickers in person. Half an hour is enough, and she asks which day you are free.', '小雅想当面给你看贴纸，半小时就够，在问你最近哪天有空。'),
    s7: both('Sora is joking: otherwise “you” get to keep them all. What they are, and who she means, I cannot see.', '苏苏在开玩笑：要是卖不完，剩下的都得“你”买。这个“你”是谁，我看不到。') },
};
const FROM = { l6: 'l4', k6: 'k4' }; // the first line of those that it tells of
// What a friend writes back, in turn, to something no scene knows and that asks nothing: by its words, the first that fits, or whatever fits
// most things. A laugh answers a laugh and nothing else.
const PICTURE = [both('oh nice', '好看！'), both('where is that', '这是哪')];
const REMARKS = [
  [/^(哈|嘿嘿|笑死|ha(ha)+|lol|lmao|[😂🤣😆😹]+$)/iu, [both('haha', '哈哈哈'), '😂']],
  [{ test: (text) => refuses(text) }, [both('oh, next time then', '啊 那下次')]],
  [/^[\p{Extended_Pictographic}\u{fe0f}\s]*[😭😢😞😡😩]|唉|烦死|难过|\b(ugh|so sad)\b/iu, [both('what happened', '怎么啦'), both('oh no', '啊 怎么了')]],
  [/^[\p{Extended_Pictographic}\u{fe0f}\s]+$/u, ['😄', '👀']],
  [/^早(安|上好|啊|呀)?[~～!！]*$|^(good )?morning\b/i, [both('morning', '早'), both('morning ☀️', '早呀')]],
  [/^(晚上|下午|中午)好[~～!！啊呀]*$|^good (evening|afternoon)\b/i, [both('hey', '嗨')]],
  [/[好真太](冷|热)(啊|呀|哦|了|死|$)|[冷热]死|\bso (cold|hot)\b/i, [both('it really is', '是啊')]],
  [/晚安|先?睡(了|啦|觉去)|\b(good ?night|off to bed|going to bed)\b|^night\b/i, [both('night', '晚安'), both('sleep well', '早点睡')]],
  [/迟到|堵(车|住)|晚(一?(点|会)儿?|.{1,3}分钟)到|来晚|(running|be|bit|minutes) late\b/i, [both('no rush', '不急'), both('no worries, see you there', '没事 慢慢来')]],
  [/(临时|突然)有事|生病|发烧|感冒|\b(sick|ill|a fever|something came up)\b/i, [both('oh no, everything ok?', '啊 没事吧')]],
  [/累|好困|\b(tired|exhausted|sleepy)\b/i, [both('get some rest', '早点歇着'), both('same here', '我也是')]],
  [/谢|\bthank|\bthx\b/i, [both('any time', '客气啥'), '😄']],
  [/(回|告诉|通知)你|准信|答复|再(说|看|定)吧?|晚一?(点|会)儿?(说|聊|讲|看)|(?<!帮)我[^，,。]{0,3}想一?想|考虑|不确定|说不准|看情况|我(先|再|去|得)?(看|问|确认)(一?下|看|问)|\b(let you know|get back to you|let me (check|ask|see|think)|think about it|not sure yet)\b/i, [both('no rush', '不急')]],
];
// And what sounds like a yes. Under a card with a time that still waits for its reader nobody says that to anything but a yes.
const CHEERS = [
  [/^(好(的|啊|呀|嘞|滴)?|行|可以|收到|嗯+|知道了|没问题|ok(ay)?|sure|got it|cool)[~～!！.。]*$/i, ['👌', both('cool', '嗯嗯')]],
  [/我(来|去|再|也|可以|能|负责)?(带|拿|买)|\b(i'll|i will|i can|let me) (bring|buy|get|take)\b/i, [both('great, thanks', '好嘞'), both("then I'll bring less", '那我少拿点')]],
  [/我(来|去|做|订|借|搬|开车|负责)|\b(i'll|i will|i can|let me)\b/i, [both('great', '好嘞'), both('you are the best', '辛苦啦')]],
];
const CHAT = [both('ok!', '好呀'), both('cool', '嗯嗯'), both('sure', '行'), both('out right now, talk later', '在外面 晚点说')];
const saysBack = ({ text, attachments }, turn, waits) => {
  const find = (list) => list.find(([words]) => words.test(text.trim().replaceAll('’', "'")))?.[1];
  const lines = !text && attachments?.some((v) => v.type.startsWith('image/')) ? PICTURE : find(REMARKS) ?? (waits ? [STALL.typed.none] : find(CHEERS) ?? CHAT);
  return lines[turn % lines.length];
};
// A line that is a yes and nothing else: what a friend says to it while a card waits for the tap that counts.
const YES = /^((好|行|(都|我)?可以|都行|没问题|没意见|同意|就这么定)(的|啊|呀|嘞|滴|吧|哒|了|哈|哇|哦|噢)?)+(?=$|[^\p{L}\p{N}])|^(ok(ay)?|sure|yes|yep|yeah|fine|works|sounds good|deal|perfect)(?=$|[^\p{L}\p{N}])|^[👌👍🆗✅]+$/iu;
const NOD = both('then tap “Works for me” 😂', '那你点下“可以”呀😂'), ANOTHER = both('then tap “Another time” 😂', '那你点下“换个时间”呀😂'), REOPEN = both('then open the card and tap “I’d like another time” 😂', '那你点开卡片“想换个时间”呀😂'), NOT_ME = both('then open the card and tap “I can’t make it” 😂', '那你点开卡片“我去不了了”呀😂');
// The card of a talk only those in it have. Whoever else reads along is told what it is about, or he would speak of a card that they do not see.
const NAMED_AS_WELL = new Map([[NOD, both('for the practice run, tap “Works for me” 😂', '试摆的时间 你点下“可以”呀😂')], [ANOTHER, both('for another practice time, tap “Another time” 😂', '试摆想换时间 就点下“换个时间”呀😂')],
  [REOPEN, both('to change the practice run, open the card and tap “I’d like another time” 😂', '试摆想改 就点开卡片“想换个时间”呀😂')], [NOT_ME, both('if you can’t make the practice run, open the card and tap “I can’t make it” 😂', '试摆来不了 就点开卡片“我去不了了”呀😂')]]);
const whereToTap = (s, c, card, line) => (c.memberIds.every((uid) => mayRead(s, c, card, uid)) ? line : NAMED_AS_WELL.get(line));
// "可以但我九点前得走" is one as well, with something to it, and "算我一个".
const YES_BUT = /^我?(可以|行|没问题|ok)(啊|呀|的)?(是可以)?[，,\s]*(但|不过|就是|只是)|^算上?我|^(走起|安排|没毛病|妥)/i;
// What the app itself takes for a yes to a card (typed-yes.js), counted or not.
const meansYes = (s, c, o, m) => yesUnder(o.text, m.text, { names: c.memberIds.flatMap((uid) => [actor(s, uid).displayName, first(s, uid)]), asked: o.at, typed: m.createdAt, due: o.due });
const THAT_DAY = /[那这][天次]|\bthat day\b/i, GOES_NOT = /[来去]不(了|成)|不[来去]了|\b(can't|cannot) (come|make it)\b|\bnot coming\b/i, SOME_DAY = /改天|下次|\b(another|next) time\b/i, NOT_NOW = /^(那|要不)?(改天|下次|another time|next time)(再说|再约|吧|呀)*\P{L}*$/iu;
const ARE_FREE = /有(没有)?(空|时间)(吗|么|嘛|没|不|\?|？)|有没有(空|时间)|\b(are|is) \w+ free\b/i; // "周日有空吗" is about something else once this is settled
const SHIFTS = /太[早晚]了|[早晚]一?点儿?(行|可以|好|吧|呗|吗|嘛)|能(不能)?.{0,2}[早晚]一?点|\b(too (early|late)|instead|(earlier|later)\?)/i; // wants another hour, and names none
// A line that is a no, and names no other time.
const refuses = (text) => /不(行|可以|方便|去了|来了)|[去来]不了|没(空|时间)|来不及|算了|下次吧|改天|\b(another|next) time\b|\b(can't(?! (wait|believe|stand))|cannot|won't work|doesn't work|nope|no way)\b|^no\b/i.test(aNotA(text)) && !/[吗么?？]\s*$/.test(text) && !whenTold(text).when;
const SURE = both('sure!', '行呀'), FRIDAY = both('Friday at ten works', '周五上午十点可以'), DECIDE = both('up to you, fine with me', '你定 我都行');
// The goal the message box suggests, a time that suits everybody: the agent asks them all, each says when they can, and what suits all goes up.
const TIME = /约.{0,12}(时间|吃)|约一下|找个?时间|[聚碰](一?[下次]|[聚碰]|一[聚碰]|个?[头面])|(哪天|周几|什么时候).{0,4}(有空|方便|可以|行)|\bfind (an?|some) (time|day|evening)\b|\bwhen\b.{0,30}\b(free|suits?|works?)\b/i, WHEN = /哪天|周几|什么时候|\b(which|what) (day|evening)\b|\bwhen\b/i;
const FREE = { leo: both('Wednesday evening or Friday', '周三晚上或者周五'), sora: both('Wednesday after six, or Friday', '周三六点以后 周五也行'), ava: both('only Friday morning works for me, at ten', '我只有周五上午 十点吧'), noah: both('any day', '都行') };
const MEET = both('Friday 10:00, meeting up', '周五 10:00 碰个面'), MEETING = both('meeting up', '碰个面');
// In a chat of two the box suggests dinner: which evening each of them can, and what that comes to.
const DINNER = both('Thursday 19:00, dinner together', '周四 19:00 一起吃饭'), DINING = both('dinner together', '一起吃饭');
// What people do together at a time: of what somebody writes to their agent the script tells others a day, an hour and one of these. Behind it, whether it is for the evening, and the hour it begins where nobody names one.
export const DOING = [[both('hot pot together', '一起吃火锅'), /火锅|\bhot ?pot\b/i, true], [both('a midnight snack together', '一起吃夜宵'), /吃?[个顿]?(夜宵|宵夜)|\b(midnight|late) snack\b/i, true, '21:00'], [both('breakfast together', '一起吃早饭'), /吃?[个顿]?早(饭|餐|茶)|\bbreakfast\b/i, false, '9:00'], [DINING, /吃[个顿]?(晚?饭|便饭|大餐)|晚[饭餐]|聚餐|\b(dinner|supper)\b/i, true], [both('lunch together', '一起吃午饭'), /吃?[个顿]?早?午[饭餐]|\b(lunch|brunch)\b/i, false, '12:00'],
  [both('a film together', '一起看电影'), /电影|看(场|个)?片子?(?!刻)|\b(movies?|films?|cinema)\b/i, true], [both('karaoke together', '一起唱歌'), /唱(个|会儿?)?歌|k ?歌|\bktv\b|\bkaraoke\b/i, true], [both('board games together', '一起玩桌游'), /桌游|剧本杀|密室|狼人杀|\bboard ?games?\b/i, true],
  [both('cards together', '一起打牌'), /打(个|会儿?|场)?(扑克)?牌|[打搓]?麻将|\b(play )?cards\b/i, true], [both('gaming together', '一起打游戏'), /开黑|打(个|会儿?|两?[把盘局])?游戏|\b(gaming|video ?games?|games? night)\b/i, true], [both('drinks together', '一起喝一杯'), /喝(一?杯|点|酒|两杯)|小酌|\b(beers?|drinks?|wine|the pub)\b/i, true],
  [both('coffee together', '一起喝咖啡'), /喝?(个|杯)?咖啡|\bcoffee\b/i, false, '15:00'], [both('tea together', '一起喝茶'), /喝(个|杯|点)?(奶|下午|早)?茶|下午茶|\btea\b/i, false, '15:00'], [both('a hike together', '一起爬山'), /爬(个|座)?山|徒步|登山|\bhik(e|ing)\b/i], [both('a match together', '一起打球'), /[打踢](个|场|会儿?)?(羽毛|篮|网|乒乓|排|台|足)?球|(羽毛|篮|网|乒乓|排|台|足)球|\b(tennis|badminton|basketball|football|ping.?pong|bowling|a match)\b|保龄球/i],
  [both('watching the match together', '一起看球'), /看(个|场)?(球赛|比赛|球)|\bwatch(ing)? the (match|game)\b/i, true], [both('climbing together', '一起攀岩'), /攀岩|抱石|\b(climbing|bouldering)\b/i], [both('yoga together', '一起练瑜伽'), /[练做]?瑜伽|\byoga\b/i], [both('the gym together', '一起健身'), /健身|撸铁|\b(the )?gym\b/i],
  [both('making dumplings together', '一起包饺子'), /包(个|顿)?饺子|\bdumplings\b/i], [both('baking together', '一起做蛋糕'), /做(个)?(蛋糕|烘焙)|烘焙|\bbak(e|ing)\b/i], [both('a picnic together', '一起野餐'), /野餐|\bpicnic\b/i], [both('camping together', '一起露营'), /露营|\bcamping\b/i], [both('a barbecue together', '一起烧烤'), /吃?(烧烤|烤肉|烤串)|撸串|\b(barbecue|bbq)\b/i, true], [both('shopping together', '一起逛街'), /逛(个|会儿?)?(街|逛|商场|市集|夜市)|\bshopping\b/i],
  [both('a run together', '一起跑步'), /跑(个|会儿?)?步|夜跑|晨跑|\b(running|a run|go for a run|jog\w*)\b/i], [both('a walk together', '一起散步'), /散(个|会儿?)?步|遛弯|走一走|\b(a )?walk(ing)?\b/i], [both('a bike ride together', '一起骑车'), /骑(个|会儿?)?(车|行|单车)|\b(cycling|(a )?bike ride)\b/i], [both('swimming together', '一起游泳'), /游(个|会儿?)?泳|\bswim\w*\b/i], [both('skiing together', '一起滑雪'), /滑(个|场)?雪|\bski(ing)?\b/i],
  [both('an exhibition together', '一起看展'), /看(个|场)?展|博物馆|美术馆|\b(museum|exhibition|gallery)\b/i], [both('a concert together', '一起看演出'), /看?(个|场)?(演出|话剧|音乐剧|脱口秀|演唱会|音乐节|livehouse)|\b(concert|gig|theat(re|er)|musical|stand.?up)\b/i, true], [both('studying together', '一起自习'), /自习|\bstudy\w*\b/i], [both('a call together', '一起打个电话'), /打(个|通)?电话|视频(?=一?下|通?话|聊|吧|\s*$)|语音|\b(a|video|quick) (call|chat)\b|\bon the phone\b/i]]
  .map(([what, words, evening = false, hour = evening ? '19:00' : '10:00']) => ({ what, words, evening, hour })).concat([{ what: STICKERS, words: /看.{0,3}贴纸|贴纸|\bstickers\b/i, hour: '15:00' }, { what: STALL.what, words: /(在阿乐家)?试(摆|一次)(一?[下次遍])?|(把摊子|摊位)?摆一[遍次下]|(出摊前?)?彩排|练一[下遍次]|\b(practi[cs]e( run)?|rehears\w+|try(ing)? (it|the stall) out( at Leo's)?|set(ting)? up the stall)\b/i, evening: true, hour: '19:00' }]);
const doing = (text) => DOING.find(({ words }) => words.test(text));
// The hour for that at a time that names none, "周日下午一起打球", and a yes with it.
const hourFor = (when, it) => (HOUR_IN.test(when) || /[早午]|noon|morning|lunch/i.test(when) ? hourIn(when) : /晚|evening|night/i.test(when) && !it.evening ? '19:00' : it.hour);
const withHour = (yes, hour) => both(`${yes.replace(/!$/, '')}, at ${spoken(hour, 1)}${parseInt(hour) > 19 ? ' in the evening' : ''}?`, `${ZH[yes]} ${parseInt(hour) > 19 ? '晚上' : ''}${spoken(hour, 0)}吧`);
const EVENING = { leo: both('Thursday evening at seven works', '周四晚上行 七点吧'), sora: both('Thursday evening, yes please', '周四晚上可以呀'), ava: both('Thursday works, at seven', '周四可以 七点吧'), noah: both('Thursday', '周四行'), nina: both('Thursday at seven works!!', '周四晚上七点！好耶') };
// In a stretch of days that somebody names, "这周末", each says one day, and it is one of those (inStretch).
const THEN = { leo: both('Friday works for me', '周五行'), sora: both('Friday, sure', '周五可以呀'), ava: FRIDAY, noah: both('any day', '都行') };
const AHEAD = new Set([FRIDAY, ...Object.values(FREE), ...Object.values(THEN), ...Object.values(EVENING)]); // said of the days to come, and not of those before the stall
const whenAsked = (c, text) => (doing(text)?.evening ? { says: (uid) => EVENING[uid], plan: DINNER, what: doing(text).what } : { says: (uid) => (c.type === 'direct' ? FRIDAY : (STRETCH.test(text) ? THEN : FREE)[uid]), plan: MEET, what: doing(text)?.what ?? MEETING });

// Who brings what, in the chats where it comes up: what each friend answers, and the same as a row of the list.
// shortcut: elsewhere they leave it to the others.
const HOUR_ASKED = /几点|什么时候|\bwhen\b|what time/i, LEAVES = /出发|走|\bleave\b|\bset off\b/i, hourAsked = (text) => HOUR_ASKED.test(text) && (LEAVES.test(text) ? 'leave' : 'there');
const BRINGS = /谁.{0,3}带|带(点|些)?(什么|啥)|(什么|啥).{0,3}带|\b(who|what)\b.{0,24}\bbring/i;
const BRING = {
  'chat-stall': { leo: [both("I'll bring the table and the lamp. there at nine", '桌子有 灯也拿上 九点到'), both('table, lamp, 9:00', '桌子、灯，9:00')],
    sora: [both('30 candles, plenty 😂 and some bags. there at nine', '蜡烛够了😂 袋子也带 九点到'), both('candles, bags, 9:00', '蜡烛、袋子，9:00')],
    ava: [both("I'll bring the stickers and a chalkboard. there at nine", '贴纸我带 小黑板也带 九点到'), both('stickers, chalkboard, 9:00', '贴纸、小黑板，9:00')] },
  'chat-birthday': { leo: [both("I'll get flowers, there at half past six", '我再买束花 六点半到'), both('flowers, 18:30', '花，18:30')],
    sora: [both("I'll bring the candles, there at seven", '蜡烛当然归我 七点到'), both('candles, 19:00', '蜡烛，19:00')], ava: [both("I'll bring the cake and a card. there at half past six", '蛋糕和卡片我带 六点半'), both('cake, card, 18:30', '蛋糕、卡片，18:30')],
    noah: [both("I'll bring a speaker. there at half past six", '音箱我带 六点半'), both('speaker, 18:30', '音箱，18:30')] },
  'chat-ski': { leo: [both('snow chains and the big pan. we leave at seven', '防滑链和大锅 七点出发'), both('snow chains, big pan, 7:00', '防滑链、大锅，7:00')],
    sora: [both("I'll bring snacks for the whole way 😋 seven is fine", '零食我包了😋 七点就七点'), both('snacks, 7:00', '零食，7:00')], ava: [both("I'll bring a first-aid kit and cards. at seven", '药箱和扑克我带 七点行'), both('first-aid kit, cards, 7:00', '药箱、扑克，7:00')] },
};
// What it is for, in the words of whoever asks: the day, or the stall. Of the chat around them their agent knows nothing.
const TO_THE_STALL = both('to the stall', '出摊'), occasion = (text, L) => dayWord(text) || (/出摊|摆摊|\bstall\b/i.test(text) ? L.say(TO_THE_STALL) : '');

// What is one friend's own in these chats: whoever asks about that hears it from them, named or not.
const SPLIT = both("not much, we'll split it later", '不贵 回头再算'), PRICE = /多少钱|怎么卖|卖多少|[定什]么?价|贵|\b(price|cost|how much)\b/i;
const OWN = [
  ['sora', /蜡烛|\bcandles?\b/i, [PRICE, both('still torn between 25 and 30 😂', '25 还是 30 我还在纠结😂')], [/多少|几[个根支]|够|[做好完]了?[吗没么]|\b(how many|enough|done|ready|finished)\b/i, both('30 of them, that has to do', '30 个 应该够了')]],
  ['ava', /贴纸|\bstickers?\b/i, [/多少|几[张个种]|来得及|[画做好完]了?[吗没么]|\b(how many|done|ready|finished)\b/i, both('all done!', '都画好啦')]],
  ['leo', /摊位|\b(the|our) (stall|spot)\b/i, [PRICE, SPLIT], [/在哪|哪(里|儿)|位置|\bwhere\b/i, both('right by the entrance, you cannot miss it', '靠门口 一进去就看到')]],
  ['leo', /木屋|\bcabin\b/i, [PRICE, SPLIT]],
  ['ava', /蛋糕|\bcake\b/i, [/[订买好]了?[吗没么]|\b(ordered|bought|ready)\b/i, both('ordered! chestnut', '订好啦 栗子的')]],
  ['leo', /位子|饭店|餐厅|\b(restaurant|the table)\b/i, [/[订好]了?[吗没么]|几点|\b(booked|when|what time)\b/i, both('booked, seven on Friday', '订好了 周五七点')]],
];
const ownOf = (text, uids) => { for (const [uid, thing, ...says] of OWN) if (uids.includes(uid) && thing.test(text)) for (const [words, line] of says) if (words.test(text)) return { uid, line }; return null; };
// Whom of these a line names, the first of them: what is said to 苏苏 by name nobody else answers. `called`: only where it begins with the name or ends with it, "周三可以吗，苏苏？", not "看苏苏".
function namedIn(s, c, text, uids, called) {
  const all = namesIn(s, c), line = text.toLowerCase().replace(/^((hey|hi|hello)\b|哈喽|[哎诶欸喂嗨\P{L}])*|(?<=\p{L})\P{L}+$/gu, ''), at = (name) => { // a name in Latin letters is a word of its own
    for (let i = line.indexOf(name); i >= 0; i = line.indexOf(name, i + 1)) {
      const before = line[i - 1] ?? '', after = line[i + name.length] ?? '';
      if ((!/^\w/.test(name) || !/\w/.test(before + after)) && (!called || !i || (!after && /[\P{L}吗呢吧啊呀]/u.test(before)))) return i;
    }
    return Infinity;
  };
  const found = uids.map((uid) => ({ uid, at: Math.min(...all[uid].map((name) => at(plainName(name)))) })).sort((x, y) => x.at - y.at)[0];
  return found?.at < Infinity ? found.uid : null;
}
const plainName = (name) => bareName(name).toLowerCase();
// "周三可以吗，苏苏？" asks what stands before the name.
const unnamed = (s, c, uid, text) => namesIn(s, c)[uid].map(plainName).reduce((v, name) => { const i = v.toLowerCase().lastIndexOf(name), end = v.slice(i + name.length); return i > 0 && !/\p{L}/u.test(end) ? v.slice(0, i).replace(/[\s,，、]+$/, '') + end : v; }, text);

// Anything else they are asked, by its words, the first that fits: what each of them says. When they come is in what they bring, and what
// no line fits they do not know.
const HOURS = { '7:00': both('at seven', '七点到'), '9:00': both('at nine', '九点到'), '18:30': both('at half past six', '六点半到'), '19:00': both('at seven', '七点到') };
const AGREE = { leo: both('fine with me', '可以'), sora: both('sure!', '行呀'), ava: both('works for me', '没意见'), noah: both('ok', '好') };
const TRYOUT = { leo: both('at my place, just bring yourself', '我家 人来就行'), sora: both("at Leo's. I'll bring a few candles", '阿乐家 我带几个蜡烛去'), ava: both('Leo knows', '这个得问阿乐') };
const WHAT_TIME = /几点(?!结束|完|散|收)|什么时候(到|出发|集合|碰头|见面|走)|what time|\bwhen (do|does|shall|should|will|are) \w+ (meet|leave|arrive|start|get|be there|going)/i;
const QUESTIONS = [
  [/^(有人)?在(吗|么|不|嘛|不在)[?？]?$|^有人吗|^(hey,? |hi,? )?(anyone|anybody|are you|you) (there|here|around)\b/i, { leo: both('here', '在'), sora: both("here! what's up", '在呢 怎么啦'), ava: both('yes?', '在的'), noah: both('here', '在'), nina: both('always 😏', '一直在😏') }],
  [/你(们)?(现在|都)*在(哪|干|做|忙)|在(干嘛|干什么|干啥|忙什么|忙啥)|\bwhere are you\b|\bwhat are you (doing|up to)\b/i, { leo: both('at home, why', '在家 怎么了'), sora: both('just got home', '刚到家'), ava: both('at home, drawing', '在家画画'), noah: both('still at work', '还在公司'), nina: both('in bed, not moving', '床上躺着') }],
  [/到(家)?了(吗|没|么)|到哪(儿|里)?了|\b(there yet|home yet)\b/i, { leo: both('nearly there', '快到了'), sora: both('just left, sorry 😂', '刚出门 等我一下😂'), ava: both('on my way', '在路上'), noah: both('there', '到了'), nina: both('two minutes!', '两分钟！') }],
  [/你[也都]?[来去](吗|么|嘛|不)|\bare you (coming|going|in)\b/i, { leo: both('of course', '当然'), sora: both('of course I am', '肯定来呀'), ava: both("yes, I'll be a bit late though", '来 可能晚一点'), noah: both('yes', '来'), nina: both('obviously', '必须的') }],
  [/试(摆|一下|一次)|\bpractice\b|\btr(y|ying) (it|the stall) out\b/i, TRYOUT],
  // Who has one to lend, or can bring it along: and whether something is done yet.
  [/(谁|有人|有没有人|哪个)(家里?|手上|那边?|还|能|可以)*(有(?!空|时间|事|课|兴趣)|借(?!过)|[带拿](?!什么|啥|的|[吗么呢?？]|$))|(家里?|手上)有(没有)?|有没有(多|闲|备用|不用的)|\b(who|anyone|anybody)\b.{0,12}\b(has|have|got|owns?|lend|bring (an?|the|some|her|his|their))\b/i, { leo: both("I've got one", '我家有'), sora: both("I don't", '我没有诶'), ava: both('me neither', '我也没有'), noah: both('no', '没有'), nina: both('my mum might', '我问问我妈') }],
  [BRINGS, (c, uid) => BRING[c.id]?.[uid]?.[0]],
  [/(买|画|做|弄|写|印|订|修|洗|搬|拿|寄|准备|收拾|打印|搞)(好|完|到|齐|定)?了?(没有?|吗|么)[?？\s]*(@.*)?$|\b(finished|done|ready|bought|made|printed|ordered|fixed)( (?:it|them))?( yet)?[?\s]*(@.*)?$/is, { leo: both('not yet, tomorrow', '还没 明天弄'), sora: both('almost', '快好了'), ava: both('a tiny bit left', '还差一点点'), noah: both('done', '弄好了'), nina: both('done!', '好啦！') }],
  [/(有人|有没有人|谁)(想?要|想[吃喝])(?!去|来)|\b(anyone|anybody|who) (wants?|fancies|fancy|needs?)\b/i, { leo: both('me!', '我要！'), sora: both('one for me too', '我也要'), ava: both('save me one', '给我留一份'), noah: both('plus one', '+1'), nina: both('me me me', '我要我要') }],
  [{ test: invites }, (c, uid, text) => (uid === 'leo' && HOUR_IN.test(text) ? JOINS.sora : JOINS[uid])],
  [/几点(?:钟)?(?:比较)?(?:方便|有空|可以|行|好|合适)|\bwhat time (?:suits|works|is good)\b/i, { leo: both('three or so', '三点吧'), sora: both('after three', '三点以后都行'), ava: both('in the afternoon, at three', '下午三点吧'), noah: both('whenever', '几点都行'), nina: both('not before noon', '别太早就行') }],
  // Between two with a plan that is what it is about.
  [{ test: (text) => WHAT_TIME.test(text) && /到|arrive|get (?:here|there)|be there/i.test(text) }, (c, uid) => { const o = c.type === 'direct' && c.outcomes?.findLast((v) => Date.parse(v.due) > Date.now() && !['declined', 'cancelled'].includes(v.status)), at = o && (o.text.match(/\d+:\d\d/)?.[0] ?? hourIn(o.text)); return at ? both(`at ${spoken(at, 1)} sharp`, `${spoken(at, 0)}准时到`) : HOURS[(BRING[c.id] ?? BRING['chat-stall'])[uid]?.[1].match(/\d+:\d+/)?.[0] ?? '19:00']; }],
  [WHAT_TIME, (c, uid) => HOURS[(BRING[c.id] ?? BRING['chat-stall'])[uid]?.[1].match(/\d+:\d+/)?.[0] ?? '19:00']],
  [WHEN, (c, uid, text) => whenAsked(c, text).says(uid)],
  [/吃(什么|啥|点)|想吃|\b(eat(ing)?|dinner|lunch|food)\b/i, { leo: both('hot pot. always hot pot', '火锅 永远是火锅'), sora: both('anything, not too spicy', '都行 别太辣'), ava: both('noodles?', '想吃面'), noah: both('barbecue', '烤肉'), nina: both('hot pot!!', '火锅！！') }],
  [/去过|吃过|试过|用过|\bbeen (to|there)\b|\btried\b/i, { leo: both('once. stood in line forever', '去过一次 排队排到怀疑人生'), sora: both("not yet, I'd like to", '没去过 想去'), ava: both('walked past it, never went in', '路过好多次 没进去过'), noah: both('no', '没有'), nina: both('yes! so good', '去过！好吃') }],
  [/开车|谁的车|有(没有)?车|\b(driv\w+|a car|whose car)\b/i, { leo: both('I can drive, there is room in the car', '我开 车上还有位置'), sora: both('I get sick in the back, let me sit in front', '我坐后面会晕 让我坐前面'), ava: both("I can't drive", '我不会开'), noah: both("I'll take the train", '我坐地铁') }],
  [/在哪|哪里|哪儿|去哪|\bwhere\b/i, { leo: both('my place? the living room is big enough', '来我家？客厅够大'), sora: both('anywhere close to the metro', '离地铁近点就行'), ava: both('send me the address and I find it', '发个定位 我能找到'), noah: both('the usual place', '老地方') }],
  [/(谁|有人|有没有人)(来|去|能|想?要|有空|在|一起|帮)|来不来|去不去|\bwho('s| is| can| wants?)?\b.{0,16}\b(come|coming|go|going|in|join|free|help)\b/i, { leo: both('I can', '我可以'), sora: both('count me in', '算我一个'), ava: both('me too', '我也来'), noah: both('in', '我在') }],
  [/哪(个|种|版|款|家|张|一)|选|(?<!是)[^，,。？?\s]{1,8}还是[^，,。？?\s]{1,10}[好呀啊呢]*[?？\s]*(@.*)?$|\b(which|prefer|choose|pick)\b/i, { leo: DECIDE, sora: both('the first one', '第一个'), ava: both('I like them both', '都好看'), noah: DECIDE }],
  [ARE_FREE, { leo: both('I am, why', '有 怎么了'), sora: both("I am! what's up", '有呀 干嘛'), ava: both('should be', '应该有'), noah: both('I am', '有'), nina: both('I am, why', '有 怎么了') }],
  [/要不要|用不用|需不需要|(?<![想不])要(?![是不]).{1,10}[吗么]|\b(do we|should we) (need|have to)\b/i, { leo: both('I think so', '要吧'), sora: both('yes, better', '要呀'), ava: both('I would', '我觉得要'), noah: both('yes please', '要'), nina: both('of course we do', '当然要') }],
  [/(行|可以|好|成|怎么样|方便|有空)(吗|么|不)?\s*([?？]|$)|要不要|好不好|行不行|可不可以|能不能|想不想|愿不愿意|\b(shall|should|can|could|would) (we|you|that|it)\b|\b(suits?|works?)\b|(what|how) about|\bok(ay)?\b/i, AGREE],
];
// Somebody asks whether we do something on a day, and not whether it rains then. Whoever is free that day joins (saysTo).
function invites(text) {
  return !!dayWord(text) && !ELSE.test(text) && !/哪[天个]|周几|\b(which|what) (day|evening)\b/i.test(text) && /(吗|么|吧|不)[?？~～]*$|[?？]\s*$/.test(text.trim()) &&
    /[吃喝玩打唱逛爬滑跑聚约看]|火锅|烧烤|咖啡|奶茶|电影|游戏|一起|(?<!有人)[去来](?!得及)|\b(dinner|lunch|brunch|breakfast|drinks?|coffee|movies?|cinema|games?|hike|hot pot|barbecue|bbq|party|go(ing)?|come|coming|meet|join|play|eat|watch)\b/i.test(text);
}
const JOINS = { leo: both('sure, what time', '行 几点'), sora: both("I'm in", '可以呀'), ava: both('I can', '我可以'), noah: both('ok', '好'), nina: both('yes!!', '要要要') };
const FORGOT = both("oh, forgot! I'll say it in the group", '忘了回😂 群里说');
const kindOfQuestion = (text) => QUESTIONS.findIndex(([words]) => words.test(text));
const sameQuestion = (one, other) => (kindOfQuestion(other) < 0 ? tidy(one, '').includes(tidy(other, '')) : kindOfQuestion(one) === kindOfQuestion(other));
const LOOKS = both('let me look, I will tell you later', '我看一下 晚点回你'), CAN_DO = both('yes, sure', '可以呀'), HEARS = both('ok!', '好呀');
const UNSURE = { leo: both('let me think', '我想想'), sora: both('you got me there 😂', '问住我了😂'), ava: both('no idea', '不知道诶'), noah: both('not sure', '不清楚'), nina: both('why do you ask 😏', '怎么突然问这个😏') };

// On a server of one's own one of the friends starts something for several of them once a day, at an hour nobody announces. `each`: what
// a friend says about it when Mia, or her agent, turns to them. `not`: days of the week (Sunday is 0) on which it would come too late.
const DAILY = [
  { id: 'tables', chat: 'chat-stall', not: [6], says: [['sora', both('who borrows the table and the lamp?', '桌子和灯谁去借？')], ['ava', both('takes a car, no? I only have a bike', '得有车吧 我骑车的')]],
    each: { leo: both("got a folding table, I'll bring the lamp too", '桌子我有 灯也拿上'), sora: both('I can carry, but somebody has to drive', '我能搬 但得有人开车'), ava: both('I have a small lamp at home, not very bright', '我家有盏小灯 不太亮') } },
  { id: 'sticker', chat: 'chat-stall', not: [5, 6], says: [['leo', both('which sticker do we print?', '贴纸印哪一版？')], ['ava', both('the flower and the cat are both done, you pick', '花的和猫的都画好了 你们挑')]],
    each: { leo: both("the cat. who doesn't like cats", '猫 谁不喜欢猫'), sora: both('the flower, it goes with the candles', '花的 跟蜡烛配'), ava: both('either. just tell me by Thursday', '我都行 周四前告诉我就好') } },
  { id: 'meet', chat: 'chat-stall', not: [5, 6], says: [['ava', both('shall we meet once before the stall?', '出摊前要不要先碰一次？')], ['leo', both('yes, all four of us', '要 四个人都来')]],
    each: FREE },
  { id: 'price', chat: 'chat-stall', not: [6], says: [['leo', both("what do the candles cost? it's the last thing missing on the price list", '蜡烛到底卖多少？价目表就差这个了')], ['sora', both('25? 30? been going back and forth all day', '25？30？我纠结一天了')]],
    each: { leo: both('30, easier with the change', '30 好找钱'), sora: both('28 then, nobody pays more', '那就 28 再高没人买'), ava: both("I'd pay 30", '换我 30 也买') } },
  { id: 'drive', chat: 'chat-ski', not: [], says: [['sora', both('whose car are we taking to the cabin? I get sick in the back', '去木屋坐谁的车呀 我坐后面会晕')], ['ava', both("I can't drive", '我不会开')]],
    each: { leo: both('mine, if we leave at seven', '坐我的 早上七点出发就行'), sora: both('seven is cruel. fine if I get the front seat', '七点太狠了 让我坐前面就行'), ava: both('any time, just wake me up', '几点都行 叫醒我就好') } },
  { id: 'start', chat: 'chat-stall', not: [6], says: [['leo', both('when do we meet at the stall? they let us in from eight', '出摊几点碰头？八点就能进场')], ['sora', both("I'm asleep at eight 😴", '八点我还没醒😴')]],
    each: { leo: both('half past eight at the latest', '最晚八点半 再晚摆不完'), sora: both('nine would be nice. half past eight if I must', '九点最好 八点半也不是不行'), ava: both("any time, I'm up early", '几点都行 我起得早') } },
  { id: 'food', chat: 'chat-ski', not: [], says: [['ava', both('who cooks at the cabin? last year it was instant noodles for three days', '木屋里谁做饭？去年吃了三天泡面')], ['leo', both("what's wrong with noodles", '泡面怎么了')]],
    each: { leo: both("I'll do the dishes", '我洗碗'), sora: both('curry from me the first night, then you', '第一晚我做咖喱 后面你们来'), ava: both("I'll chop. keep me away from the fire", '我切菜 别让我碰火') } },
];
// There a friend also says no to a result on a day that is no good for them, and what would be.
const BUSY = { leo: [[2], both('not Tuesday. Wednesday evening?', '周二我不行 周三晚上呢')], sora: [[2], both("Tuesday's no good. Wednesday after six?", '周二不行 周三六点以后呢')],
  ava: [[1, 2, 3, 4], both("can't that day. Friday at ten?", '那天不行 周五上午十点可以吗')] };
const busyOn = (uid, days) => days.length > 0 && !!BUSY[uid] && days.every((day) => BUSY[uid][0].includes(day));
// The days of the week a text names, Sunday being 0. `today` is which one it is.
const NAMED = [...['sun', 'mon', 'tues?', 'wed(?:nes)?', 'thu(?:rs?)?', 'fri', 'sat(?:ur)?'].map((en, i) => [new RegExp(`(?:周|星期|礼拜)[${['日天', '一', '二', '三', '四', '五', '六'][i]}]|\\b${en}(?:days?)?\\b`, 'i'), () => i]),
  ...[/今天|今晚|\btoday\b|\btonight\b/i, /明[天晚早]|\btomorrow\b/i, /后天/].map((words, n) => [words, (today) => (today + n) % 7])];
const daysIn = (text, today) => NAMED.filter(([words]) => words.test(text)).map(([, day]) => day(today));
// Days since 1970, which began on a Thursday, by the clock of whoever the demo is for. A week begins on Monday.
const dayAt = (offset = new Date().getTimezoneOffset(), at = Date.now()) => Math.floor((at - offset * MINUTE) / DAY), weekdayOf = (day) => (day + 4) % 7, weekOf = (day) => Math.floor((day + 3) / 7);
const weekday = (offset, at) => weekdayOf(dayAt(offset, at)), isNext = (day, spoken) => weekOf(day) > weekOf(spoken);
// The stall is on a Saturday, and what comes before it begins on the Tuesday: the first week of which nothing has passed.
const stallDay = (today) => today + 5 + ((6 - weekdayOf(today + 5) + 7) % 7);
// Some minute between ten in the morning and nine in the evening of the day after, by the owner's clock.
const tomorrow = (offset, now = Date.now()) => new Date((Math.floor((now - offset * MINUTE) / DAY) + 1) * DAY + (10 + 11 * Math.random()) * HOUR + offset * MINUTE).toISOString();

// The made-up people and scripted agents, for as long as the store has `demoReplies` on; each person can turn them off for what they
// do themselves (Me > Demo). shortcut: instant consent and stock answers; real people decide in their own time.
export function simulate(store) {
  const off = (uid) => store.setting(uid, 'demoReplies') === false, as = (uid, work) => store.requestUser.run(uid, work);
  const scripted = (uid) => store.state.agents.find((a) => a.uid === uid && a.demo && !a.revoked);
  // In about so many seconds, and under one `key` only once at a time. What is planned goes with the state it was planned in when the
  // demo is reset. A refusal is the app's rules at work: it no longer fits.
  let planned = new Set();
  const later = (seconds, work, key = {}) => {
    const { state } = store, mine = planned;
    if (mine.has(key)) return;
    mine.add(key);
    setTimeout(async () => {
      mine.delete(key);
      try { if (store.state === state) await work(); } catch (error) { if (![403, 404, 409, 429].includes(error.status)) console.error('Demo:', error); }
    }, store.replyDelay * seconds).unref();
  };

  // A friend reads what was written, types and answers, 3 to 8 seconds after it. Not when whoever runs the demo does that as them (it
  // opens as Ava too), nor when its writer has written more: that gets the answer.
  const byHand = new Map(); // person and chat: when somebody last typed there as them
  let typing = false, turns = 0, typed = new Set(); // person and chat: an answer that is on its way
  // What an agent has asked stands in the box of whom it asked, and what they send under it is linked to it (`to`): only what is plainly an answer reaches the agent so (`linksTo`); anything else they send as a reply by hand, which always does. So it does where the agent of
  // whoever wrote `m` has asked them the same in the meantime.
  const toAgent = (c, uid, id, text) => ({ replyToId: id, ...(linksTo(store.state, c, store.state.messages.find((v) => v.id === id), uid, { text }) && { linked: true }) });
  const answer = (c, uid, m, text, { seconds = 3 + m.text.length % 6, to = m.senderId.includes('/') && m.id } = {}) => {
    const s = store.state;
    const free = () => !m.deleted && !seen(uid, c, m.createdAt) && !(m.senderId.includes('/') && keptAway(s, uid, m.senderId)) && Date.now() - (byHand.get(`${uid} ${c.id}`) ?? 0) > 5_000 &&
      !s.messages.some((v) => v.conversationId === c.id && v.seq > m.seq && [uid, m.senderId].includes(v.senderId) && !v.privateTo && !v.negotiationId);
    later(seconds - 2, async () => {
      if (!free() || held(uid)) return;
      await as(uid, () => store.updateConversation(c.id, { read: true }));
      typing = true;
      try { as(uid, () => store.typing(c.id)); } finally { typing = false; }
    });
    const write = async () => {
      const line = (typeof text === 'function' ? text() : text) ?? saysBack(m, turns++), said = voice(s, uid, m.text).say(line);
      const under = s.messages.findLast((v) => v.conversationId === c.id && v.seq > m.seq && v.senderId.includes('/') && ownerOf(s, v.senderId) === m.senderId && v.mentions?.includes(uid))?.id ?? to;
      const says = AHEAD.has(line) ? inStretch(said, m.text, s.friends?.offset) ?? ahead(said, s.friends?.offset) : said;
      if (free()) await as(uid, () => store.sendMessage(c.id, { text: says, clientMessageId: `demo:${m.id}`, ...(line === LOOKS ? {} : under ? toAgent(c, uid, under, says) : alsoTo(store, c, uid, says)) })); // that they will look is no answer yet
    };
    const mine = typed, key = `${uid} ${c.id}`;
    mine.add(key);
    later(seconds, async () => {
      try { return held(uid) ? void unheld(uid, write) : await write(); } finally { mine.delete(key); }
    });
  };
  // Whoever runs the demo has this friend's phone in hand: what stands there in their name they write themselves, and until they have put it down nothing is written for them (`used`, PAGE/outer.js).
  // What they have had before them on it they answer themselves, also once it is down again (`seen`, there as well).
  const seen = (uid, c, at) => Boolean(store.seen?.(uid, c, at)), held = (uid) => Boolean(store.used?.(uid)), unheld = (uid, work) => later(2, () => (held(uid) ? unheld(uid, work) : work()));

  // Where the friends live on: whether what a text or a result names is a day that suits one of them, and what they still have to say
  // about what one of them started here last.
  const suits = (uid, text, due) => {
    const { friends } = store.state, days = friends?.told ? (due ? [weekday(friends.offset, Date.parse(due))] : daysIn(text, weekday(friends.offset))) : [];
    return !busyOn(uid, days);
  };
  const has = (c, uid) => {
    const said = store.state.messages.filter((m) => m.conversationId === c.id && !m.deleted), at = said.findLastIndex((m) => m.clientMessageId?.startsWith(STARTS));
    const text = DAILY.find((d) => `${STARTS}${d.id}` === said[at]?.clientMessageId)?.each[uid];
    return text && !said.slice(at).some((m) => m.senderId === uid && isText(m.text, text)) ? text : null;
  };

  // Mia's own answer about the stall (dayTyped): Sora says when she can as well, and Leo's agent puts up a time. What she wrote to her friends it did not get: Leo has read that,
  // and puts it up himself.
  const dayAnswered = (c, m) => {
    const s = store.state, muse = scripted('leo/muse'), day = muse && dayTyped(s, c, m);
    if (!day) return false;
    if (day.party) return answer(c, 'leo', m, onParty(s, day.party, m.text), { seconds: 4 }) ?? true;
    if (day.word) day.word = day.word.replace(/^([今明])[晚早]$/, '$1天').replace(/^tonight$/i, 'today'); // the hour says it
    // Today, and its hour has passed: two hours from now, or not today any more.
    if (/今|today|tonight/i.test(day.word)) {
      const hour = new Date(Date.parse(m.createdAt) - (s.friends?.offset ?? new Date().getTimezoneOffset()) * 6e4).getUTCHours();
      if (hour >= parseInt(day.at)) { if (hour > 19) return answer(c, 'leo', m, STALL.typed.tomorrow, { seconds: 4 }) ?? true; day.at = `${hour + 2}:00`; }
    }
    const its = [m, day.before].every((v) => !v || mayRead(s, c, v, muse.uid));
    answer(c, day.word ? 'sora' : 'leo', m, day.says === 'late' ? sayBefore(s.stallDay) : day.ask ? STALL.typed.ask(day.ask) : STALL.typed[day.says], { seconds: 4, ...(day.word && its && { to: 's8' }) }); // Leo's agent has asked Sora too
    if (day.word) later(9, () => {
      if (!dayTyped(s, c, m) || s.messages.some((v) => v.seq > m.seq && dayTyped(s, c, v)?.word)) return undefined;
      const card = { ...timeCard(s, voice(s, m.senderId, m.text).tryOut(day.word, day.at)), sourceId: 's8', people: [m.senderId, 'sora'] };
      return its ? store.proposeOutcome(c.id, card, muse) : as('leo', () => store.proposeOutcome(c.id, card));
    });
    return true;
  };
  // Something was written in a chat, and the others read it, except friends whose app somebody has open. An agent that asked about its
  // owner's goal proposes what it was told, an absent owner's agent takes up a question, and of the friends whoever was meant answers.
  const heard = (c, m) => {
    const s = store.state, goals = store.goalsAsking(null, c), agents = s.agents.filter((a) => a.demo && accessible(c, a));
    if (off(ownerOf(s, m.senderId))) return;
    const friends = c.memberIds.filter((uid) => uid !== m.senderId && store.madeUp(uid));
    friends.forEach((uid, i) => later(4 + 3 * i, () => !store.connections.get(uid) && as(uid, () => store.updateConversation(c.id, { read: true })), `${c.id} is read by ${uid}`));
    const before = s.messages.slice(0, s.messages.findIndex((v) => v.id === m.id));
    for (const a of agents) {
      // What they say answers the goal for which they were asked. One that still has its question to ask, since another was on its way, asks now.
      const waiting = goals.filter((v) => v.assist.agentUid === a.uid && v.assist.with === m.senderId && before.includes(v)), why = m.delivery?.[a.uid];
      if (waiting.length && why === 'mentioned' && !waiting.some((v) => before.some((q) => q.goalId === v.id && !q.privateTo))) {
        asked(c, waiting.at(-1));
      } else if (why === 'mentioned') {
        later(2, () => take(c, a, m.senderId));
      } else if (why === 'delegation_candidate' && asks(m.text)) {
        later(2, () => scripted(a.uid) && agentSend(store, a, c, { text: voice(s, a.ownerUid, m.text).away(first(s, a.ownerUid)), replyToId: m.id, clientMessageId: `demo:${m.id}` }));
      }
    }
    // Of a goal given since, its agent looks itself at what is there (askMissing): what happened may be told only after the next thing has.
    for (const goal of agents.flatMap((a) => hearing(s, c, a))) if (goal.assist.targetId !== 's8' && goal.assist.asked?.includes(m.senderId) && before.includes(goal)) later(2, () => collect(c, goal), `${goal.id} is answered`);
    // `played`: someone else speaks for the friends (PAGE/cast.js). A no is for the agent whose result it was.
    if (store.played || (scriptWrote(m) && !m.senderId.includes('/'))) return;
    // What she writes under a card that waits for her changes nothing on it, as on a server: for another time a friend says where to tap (ANOTHER). Only a day
    // that will not do at all is told as such.
    const text = inWeekdays(m.text.trim()), waits = (o) => o.status === 'proposed' && !wishOn(s, c, o, m.senderId) && !o.heldFor && o.required.includes(m.senderId) && !o.confirmedBy.includes(m.senderId), under = !m.senderId.includes('/') && c.outcomes?.findLast(waits);
    if (under?.sourceId === 's8' && !s.friends && namesOther(under, text)) {
      if (tooLate(s, 's8', whenTold(text).when)) return answer(c, 'leo', m, sayBefore(s.stallDay));
      const [day, at] = otherTime(under.text, whenTold(text).when);
      if (!freeAt(s, day, at, text)) return answer(c, 'leo', m, onParty(s, day, text));
    }
    if (dayAnswered(c, m)) return;
    if (m.declines) return;
    // An agent, scripted or not, is answered what it asks about a goal, and nothing else.
    const goal = goals.find((v) => v.assist.agentUid === m.senderId && (m.replyToId === v.assist.targetId || m.mentions.includes(v.assist.with)));
    if (goal?.assist.with && store.madeUp(goal.assist.with)) {
      // A real agent asks in its own words, and nothing but those is known to whoever is asked: what I told it stays between the two of us.
      const uid = goal.assist.with, comes = s.friends && goal.assist.targetId === 'a5' && comesBy(s, uid, m.text);
      const says = scripted(m.senderId) ? matter(s, c, goal).says : forTime(m.text) && !whenTold(m.text).when ? FRIDAY : null;
      return answer(c, uid, m, has(c, uid) ?? (comes || (!suits(uid, m.text) ? BUSY[uid][1] : says ?? (asks(m.text) ? saysTo(c, uid, m.text) : SURE))));
    }
    if (m.senderId.includes('/')) {
      // What it asks the chat, everyone it names answers, or everyone if it names nobody. A connected one hears of it by a reply.
      const told = /^帮[^：]+说一声：|^\S+ says: /.test(m.text);
      if (!told && !asks(m.text)) return;
      const whom = friends.filter((uid) => uid !== ownerOf(s, m.senderId) && (!m.mentions.length || m.mentions.includes(uid)) && uid !== quiet(c, m)), says = whom.map((uid) => told ? HEARS : saysTo(c, uid, offered(m.text) || !offerOf(s, c, m) ? m.text : voice(s, uid, m.text).passOn(first(s, m.senderId), offerOf(s, c, m))));
      // Where all can and it named no hour, the first of them does: nobody's hour stands on no card.
      const said = offerOf(s, c, m), from = said && s.messages.find((v) => v.id === m.goalId), it = said && !HOUR_IN.test(said) && (from ? aboutWhat(s, c, from) : doing(said)), names = it && says.every((v, i) => [SURE, AGREE[whom[i]]].includes(v)) ? whom.findIndex((uid) => !held(uid)) : -1;
      // Asked alone what they cannot know, they look it up, and then it is a yes where it can be one. And where every phone is connected one has the time to go over to theirs first.
      const [one] = whom, unknown = whom.length === 1 && Object.values(UNSURE).includes(says[0]);
      whom.forEach((uid, i) => answer(c, uid, m, unknown ? LOOKS : i === names ? withHour(says[i], hourFor(said, it)) : says[i], { seconds: whom.length === 1 && store.connections.get(uid) ? 12 : 3 + 3 * i }));
      if (unknown && /能.*吗|([要行能来去])不\1|可不可以|^Asking for [^:]+: (?:do|does|can|could|will|would|are|is|have|has) /.test(m.text)) later(store.connections.get(one) ? 24 : 12, () => unheld(one, () => !seen(one, c, m.createdAt) && !m.deleted && as(one, () => store.sendMessage(c.id, { text: voice(s, one, m.text).say(CAN_DO), clientMessageId: `demo:${m.id}:then`, ...toAgent(c, one, m.id, voice(s, one, m.text).say(CAN_DO)) }))));
      return;
    }
    if (!friends.length) return; // Ava writes to Mia, and for her nobody answers
    const read = before.filter((v) => v.conversationId === c.id && !v.privateTo && !v.negotiationId);
    const called = [...m.mentions, read.find((v) => v.id === m.replyToId)?.senderId].filter(Boolean).map((uid) => ownerOf(s, uid));
    // Whom it is for: whoever it answers or names, or whose own it asks about; else whoever wrote last.
    const by = called.length ? friends.find((uid) => called.includes(uid)) : namedIn(s, c, m.text, friends) ?? (asks(m.text) ? ownOf(m.text, friends)?.uid : null);
    const one = called.length || by ? by : read.map((v) => ownerOf(s, v.senderId)).findLast((uid) => friends.includes(uid)) ?? friends[0];
    // Asked alone what they left unanswered in a group, they say it there, for everybody to read.
    const owed = c.type === 'direct' && one && s.conversations.filter((g) => g.type === 'group' && g.memberIds.includes(one)).map((g) => ({ g, q: questionOf(s, g, undefined, m.senderId) }))
      .find(({ q }) => q?.missing.includes(one) && sameQuestion(q.lines.map((v) => v.text).join('\n'), m.text));
    if (owed) {
      answer(c, one, m, FORGOT, { seconds: 3 });
      const asks = s.messages.findLast((v) => v.conversationId === owed.g.id && v.senderId.includes('/') && v.mentions?.includes(one) && v.seq > owed.q.lines.at(-1).seq); // an agent, since
      const says = voice(s, one, m.text).say(saysTo(owed.g, one, owed.q.lines.map((v) => v.text).join('\n')));
      return unheld(one, () => later(5, () => questionOf(s, owed.g, undefined, m.senderId)?.missing.includes(one) &&
        as(one, () => store.sendMessage(owed.g.id, { text: says, clientMessageId: `demo:${m.id}`, ...(asks ? toAgent(owed.g, one, asks.id, says) : { replyToId: owed.q.lines.at(-1).id }) }))));
    }
    // Whatever its writer adds to a question, it is the question that this friend has yet to answer.
    const q = c.type === 'group' && questionOf(s, c, undefined, m.senderId), open = q?.missing?.includes(one), about = open ? q.lines.map((v) => v.text).join('\n') : m.text;
    // A card that waits for its writer (`under`). A yes that has not counted by the time a friend answers, whoever put the card up says so; not
    // while it may yet count, once the others have said theirs, nor where they have said no to it since. A no gets no cheer. Under one with a
    // time nothing but a yes gets one, or it would sound agreed: another time they are told where to tap for, else they are asked which day.
    const no = refuses(text), yes = YES.test(text) || YES_BUT.test(text) || (under && (anyDay(text) || (under.sourceId === 's8' && !asks(text) && !NOT_YET.test(text) && !no && clauses(text).some((v) => whenTold(v).when && !besides(v)) && !namesOther(under, text)) || meansYes(s, c, under, m)));
    const timed = under && !isList(under.text), day = timed && daysIn(under.text, weekday(s.friends?.offset)).join(), back = read.some((v) => v.seq > under?.seq && v.senderId === m.senderId && refuses(v.text));
    const card = under && (no || (yes && !back) || (timed && !yes && !asks(text.replace(/^[^，。,.!！?？]{0,8}[?？]\s*(?=[^\s?？])/, '').replace(/(我[^，。,.!！?？你]*)呢\P{L}*$/u, '$1')))) && under; // "周三？我在外地呢" asks nothing
    // Whoever has a line of their own on a list that is not agreed yet writes nothing beside it, or it would be no quotation any more.
    const bound = (uid) => c.outcomes?.some((o) => o.status === 'proposed' && o.typed?.[uid]), who = one && !by && !asks(about) && bound(one) ? friends.find((uid) => !bound(uid)) : one;
    const suited = read.at(-1)?.id === 'a5' && !invites(text) && (comesBy(s, one, text) ?? ((YES.test(text) || ANY_DAY.test(text) || (!asks(text) && whenTold(text).when)) && SURE)); // Ava asked which day: the last time in it is taken
    // A plan that is agreed no word moves: whoever wants it otherwise, or will not come after all, is told where to tap, and not cheered. The card
    // has no button any more, it is opened for that.
    const done = !under && c.outcomes?.findLast((o) => o.status === 'agreed' && o.required.includes(m.senderId) && Date.parse(o.due) > Date.now() && !isList(o.text)), { no: not } = whenTold(text);
    const day0 = done && daysIn(done.text, weekday(s.friends?.offset))[0], out = NOT_NOW.test(text) || ((no || GOES_NOT.test(text)) && !SOME_DAY.test(text)) && !asks(text) && (!not.length || not.includes(day0));
    const otherwise = done && !asks(read.findLast((v) => v.createdAt > done.agreedAt && v.senderId !== m.senderId)?.text ?? '') && (out || SHIFTS.test(text) || (namesOther(done, text) && !ARE_FREE.test(text)));
    // With the practice run on a card, that is what "几点集合" and "要带什么吗" are about, unless the stall is named, or another day.
    const run = [under, done].find((o) => o?.sourceId === 's8'), named = daysIn(about, weekday(s.friends?.offset)).join(), itsOwn = run && !/出摊|\bstall\b/i.test(about) && ['', daysIn(run.text, weekday(s.friends?.offset)).join()].includes(named);
    const ofRun = itsOwn && (BRINGS.test(about) ? TRYOUT[who] : WHAT_TIME.test(about) && both(...[1, 0].map((lang) => spoken(run.text.match(HOUR_IN)[0], lang))));
    if (otherwise) answer(c, friends.find((uid) => uid === ownerOf(s, done.proposedBy)) ?? one ?? friends[0], m, whereToTap(s, c, done, out && c.type === 'group' && !whenTold(text).when ? NOT_ME : REOPEN));
    else if (done && no) answer(c, one ?? friends[0], m, SOME_DAY.test(text) ? both('ok!', '好呀') : both('no worries', '没事')); // of another day, and the plan stays
    else if (card) answer(c, friends.find((uid) => uid === ownerOf(s, card.proposedBy)) ?? one ?? friends[0], m, () => {
      if (card.status !== 'proposed') return undefined;
      if (no) return timed ? STALL.typed.none : both('what happened', '怎么啦');
      if (timed && namesOther(card, text)) return whereToTap(s, c, card, ANOTHER);
      if (yes) return !store.typedYes || card.confirmedBy.length === card.required.length - 1 ? whereToTap(s, c, card, NOD) : undefined;
      return saysBack(m, turns++, true);
    });
    // About the day on the card no invitation is meant: "周三我得接娃，能带着一起去吗". And nobody says yes to another time while the card stays.
    else if (who) answer(c, who, m, suited || (asks(about) ? timed && (namesOther(under, about) || (!invites(about) && (namesOther(under, about, true) || inWeekdays(about).search(DATES) >= 0))) ? whereToTap(s, c, under, ANOTHER) : ofRun || saysTo(c, who, timed && daysIn(about, weekday(s.friends?.offset)).join() === day ? about.replace(dayWord(about), '') : about) : has(c, who) ?? undefined));
  };

  // What a friend says to a question, whoever asks it: whether the day it names suits them, what they think of what one of them started here,
  // or what they know.
  const saysTo = (c, uid, words) => {
    const text = unnamed(store.state, c, uid, words);
    if (!suits(uid, text) || (invites(text) && busyOn(uid, daysIn(text, weekday(store.state.friends?.offset))))) return BUSY[uid][1];
    const said = offered(text), then = said || (invites(text) || ARE_FREE.test(text) || /[行可]以?[吗么不]|方便|\b(works?|ok(ay)?)\b/i.test(text) ? text : ''), day = dayWord(then);
    if (day && freeAt(store.state, day, hourIn(then), then) === null && partyOf(store.state).required.includes(uid)) return thatNight(store.state, c, uid, then, day);
    if (said && c.type === 'group' && uid !== 'ava' && busyOn(uid, daysIn(said, weekday(store.state.friends?.offset)))) return BUSY[uid][1]; // on Tuesday Leo and Sora cannot, whoever asks, and would on Wednesday evening
    if (said) return (c.type === 'group' && AGREE[uid]) || SURE;
    const own = !BRINGS.test(text) && ownOf(text, [uid]);
    if (own) return own.line;
    const [, says] = QUESTIONS.find(([v]) => v.test(text)) ?? [], known = typeof says === 'function' ? says(c, uid, text) : says?.[uid];
    return (says !== AGREE && known) || has(c, uid) || known || UNSURE[uid];
  };
  // What a goal wants asked in its owner's words. Who brings what has a way of its own, and so has a day that is asked for and nothing else.
  const asksTheirs = (c, goal) => {
    const { text, assist } = goal, kind = kindOf(goal);
    const puts = assist.alone || assist.targetId || !['ask', 'time', 'brings'].includes(kind) || (kind === 'brings' && /什么|啥|\bwhat\b/i.test(text)) ? null : putsToThem(store.state, c, goal);
    // "周四行不行" and 周四晚上吃火锅 are for a time and nothing else; 贴纸要多大的 is for none, whatever it names.
    return puts && kind === 'time' && isZh(puts.words) && timed(puts.words) && (!(besides(puts.words) || /[来去]/.test(puts.words)) || !asks(puts.words)) ? null : puts;
  };
  // A goal that came without a message: it asks the others here, once, and from then on it is like a question of its owner's own.
  const askAll = async (c, a, goal) => {
    const s = store.state, L = voice(s, goal.privateTo, goal.text), me = first(s, a.uid), puts = asksTheirs(c, goal), brings = !puts && kindOf(goal) === 'brings', it = aboutWhat(s, c, goal), { when } = timeOf(s, c, goal.text, it), what = it && L.say(it.what);
    const others = c.memberIds.filter((uid) => uid !== goal.privateTo), to = puts?.to ?? goal.text, called = brings ? [] : others.filter((uid) => namedIn(s, c, to, [uid])), them = called.length ? called : others;
    const one = them.length === 1 && first(s, them[0]), names = c.type === 'direct' ? '' : them.map((uid) => `@${uid}`).join(' '), toThem = one && names ? ` ${names}` : names;
    // Whoever is named and is not here cannot be asked here.
    const elsewhere = !called.length && !brings && !/大家|所有人|\bevery(one|body)\b/i.test(to) && namedIn(s, { ...c, memberIds: s.users.map((u) => u.id) }, to, s.users.map((u) => u.id).filter((uid) => !c.memberIds.includes(uid)));
    if (elsewhere) return agentSend(store, a, c, { text: L.notHere(first(s, elsewhere)), replyToId: goal.id, clientMessageId: `demo:${goal.id}` });
    // On an evening that she has told it is taken it asks nobody.
    const spare = !brings && dayWord(when) ? freeAsTold(s, a.uid, dayWord(when), hourIn(when), goal.text) : '';
    if (spare === null || spare === false) return agentSend(store, a, c, { text: L.say(notThen(spare)), replyToId: goal.id, clientMessageId: `demo:${goal.id}` });
    // The days its owner names go along: "这周末", or it would be another day than they wrote.
    const stretch = goal.text.match(STRETCH)?.[0] ?? '';
    const text = puts ? L.puts(me, one ? toYou(puts.words) : puts.words, names) : brings ? L.whoBrings(me, occasion(goal.text, L), hourAsked(goal.text), names)
      : when && !findsTime(goal.text) && !A_WEEKEND.test(dayWord(when)) ? `${L.passOn(me, `${when}${it ? L.toDo(what) : ''}`)}${names && ` ${names}`}`
      : it?.evening ? L.evening(me, one, toThem, stretch, what) : one ? `${L.when(me, one, stretch, what)}${toThem}` : L.whenAll(me, names, stretch, what, them.length < others.length);
    const left = puts ? puts.lost && goal.text : !brings && leftOf(s, c, goal.text, it); // on its own, before what everybody reads
    if (left) await agentSend(store, a, c, { private: true, text: L.leftOut(clip(left)), clientMessageId: `demo:${goal.id}:script` });
    later(6 + 3 * them.length, () => collect(c, goal, true)); // whoever answers or not
    return agentSend(store, a, c, { text, mentions: them, goalId: goal.id, clientMessageId: `demo:${goal.id}` });
  };

  // An owner's own question to the group: their agent asks whoever has yet to write, once, and then puts up what everybody said.
  // shortcut: the demo's clock is quick, so the time its owner named is not waited for. With the later one of the two the box offers, the
  // last one asked keeps quiet, and the list says so.
  const LATER_ONE = 17 * HOUR;
  const quiet = (c, question) => {
    const goal = store.goalsAsking(null, c).find((v) => v.assist.asked && v.assist.agentUid === question.senderId && v.assist.targetId === question.replyToId);
    return goal && scripted(question.senderId) && Date.parse(goal.assist.deadline) - Date.parse(question.createdAt) > LATER_ONE ? question.mentions.at(-1) : null;
  };
  const putAway = async (c, uid) => { for (const m of store.state.messages.filter((v) => v.conversationId === c.id && v.senderId === uid && v.privateTo && !v.deleted && v.clientMessageId?.endsWith(':script'))) await as(m.privateTo, () => store.deleteMessage(m.id)); };
  const askMissing = async (c, a, goal) => {
    const s = store.state, { targetId, replaces } = goal.assist, q = questionBehind(s, goal);
    // On its own, and with the words: what answers a goal goes from the page once its list is there.
    const { lost, anew } = gathering(s, c, goal, q);
    if (lost) await agentSend(store, a, c, { private: true, text: voice(s, goal.privateTo, goal.text)[replaces ? 'notChanged' : 'notAsked'](clip(lost)), clientMessageId: `demo:${goal.id}:script` });
    else if (replaces) await putAway(c, a.uid);
    if (anew) return agentSend(store, a, c, { text: anew, replyToId: targetId, mentions: q.asked, clientMessageId: `demo:${goal.id}` });
    if (replaces || !q.missing.length) return collect(c, goal, true);
    later(6 + 3 * q.missing.length, () => collect(c, goal, true)); // whoever answers or not, and also where nobody is to be reminded
    // With words of its owner's it asks at once. Else the app reminds whoever has written nothing, at its hour, unless its owner wants none (`asksAt`).
    if (goal.text) return agentSend(store, a, c, { text: gathering(s, c, goal, q).asks(q.missing.map((uid) => `@${uid}`).join(' ')), replyToId: targetId, mentions: q.missing, clientMessageId: `demo:${goal.id}` });
    if (goal.assist.asksAt === null) return undefined;
    await jump(store, c, a, remindAt(new Date(q.lines.at(-1).createdAt), goal.assist.deadline));
    return store.remind(s.messages.find((m) => m.id === goal.id));
  };
  // What people have written since, and its owner gives it now ("给它看"), goes into the list like any answer.
  const given = ({ id, uid }) => {
    const s = store.state, a = scripted(uid), m = s.messages.find((v) => v.id === id), c = s.conversations.find((v) => v.id === m.conversationId);
    for (const goal of a ? hearing(s, c, a).filter((v) => v.assist.asked) : []) later(2, () => collect(c, goal), `${goal.id} is given more`);
    if (a) later(2, () => take(c, a, m.senderId), `${id} is given`);
  };
  // What somebody has written since an agent asked them something for its owner, as far as it has that, is one answer, also in pieces: "周日可以", and then "六点 老地方". Its owner gets the card, in its new form
  // for as long as they have not sent it, or a line for them alone. What is no answer the agent does not get (goes in public/answers.js), unless its owner shows it.
  const take = (c, a, uid) => {
    const s = store.state, mine = (v) => c.outcomes?.find((o) => o.id === v.assist.outcomeId && o.heldFor), asks = (v) => s.messages.findLast((m) => m.conversationId === c.id && m.senderId === a.uid && !m.privateTo && m.replyToId === v.assist.targetId && m.mentions.includes(uid));
    // The goal whose question that was, or one that goes on from what its agent has asked its owner since ("几点好？").
    const goal = hearing(s, c, a).findLast((v) => v.assist.with === uid && (!v.assist.ended || mine(v)) && asks(v) && (asks(v).goalId === v.id || s.messages.find((m) => m.id === v.replyToId)?.senderId === a.uid)), q = goal && asks(goal), { targetId } = goal?.assist ?? {};
    if (!goal || !scripted(a.uid)) return undefined;
    // An answer to something else that its owner had it ask, 问问小雅几点到, is none to this.
    const isIts = (to) => to?.senderId === a.uid && !(to.goalId !== goal.id && s.messages.find((m) => m.id === to.goalId)?.assist.asked);
    const lines = s.messages.filter((v) => v.conversationId === c.id && v.senderId === uid && v.seq > q.seq && v.text && !v.deleted && mayRead(s, c, v, a.uid) && (v.declines || goal.assist.shown?.[v.id] || isIts(s.messages.find((m) => m.id === v.replyToId)))); // `declines`: written at its card
    const v = lines.length ? matter(s, c, goal).comes(lines.map((m) => m.text)) : null, id = `demo:${lines.at(-1)?.id}`;
    if (!v) return undefined;
    if (v.card) return mine(goal)?.text === v.card.text ? undefined : store.proposeOutcome(c.id, { sourceId: targetId, goalId: goal.id, ...v.card }, a);
    if (v.asks) return agentSend(store, a, c, { text: v.asks, replyToId: targetId, mentions: [uid], clientMessageId: id });
    return tellAlone(c, a, goal, v, id);
  };
  // To its owner alone, who can answer it; the same thing once.
  const tellAlone = (c, a, goal, { tells, answers }, id) => (store.state.messages.findLast((m) => m.senderId === a.uid && m.privateTo === goal.privateTo && m.replyToId === goal.id)?.text === tells ? undefined
    : agentSend(store, a, c, { text: tells, answers, replyToId: goal.id, clientMessageId: id }));
  const collecting = new Set(); // goals whose list is being saved: a second one would come after its owner's answer to the first
  const collect = async (c, { id, assist }, now) => {
    const s = store.state, a = scripted(assist.agentUid), goal = a && hearing(s, c, a).find((v) => v.id === id);
    const has = c.outcomes?.find((o) => o.id === goal?.assist.outcomeId), q = goal && questionBehind(s, goal);
    if (!goal || collecting.has(id) || (has && has.status !== 'proposed')) return; // once its owner has answered it, nothing goes into it any more
    if (!now && !goal.assist.ended && q.missing.some((uid) => store.madeUp(uid))) return; // a list its owner has yet to send takes in whatever comes
    if (q.missing.some((uid) => typed.has(`${uid} ${c.id}`))) return later(1, () => collect(c, goal, now));
    const found = gathering(s, c, goal, q), list = found.list();
    if (list?.heard) return store.commit('message.updated', () => store.endGoal(s.messages.find((m) => m.id === id), 'answered'));
    if (!list || list.tells) return list && tellAlone(c, a, goal, list, `demo:${s.messages.findLast((m) => q.asked.includes(m.senderId) && m.conversationId === c.id).id}`); // of one person alone (gathering), or they have yet to answer
    const { text, due } = isList(list) ? { text: list } : timeCard(s, list);
    if (has?.text === text) return; // its owner has it already
    collecting.add(id);
    try {
      if (!has && !goal.assist.replaces && (q.missing.length || q.lines[0].senderId === goal.privateTo)) await jump(store, c, a, goal.assist.deadline); // the hour its owner tapped, or one at which somebody is still missing
      await store.proposeOutcome(c.id, { text, sourceId: goal.assist.targetId, said: found.said(text), due }, a);
    } finally { collecting.delete(id); }
  };

  // An owner gave their agent a goal: it answers them in private, asks whoever wrote the message, or everyone. Of two times for one message
  // the later counts, though the person answers the first question first.
  const asked = (c, m) => {
    if (off(m.senderId) || m.assist.negotiationId) return; // in a talk it speaks when its turn comes
    later(2, async () => {
      const s = store.state, { agentUid, targetId, with: person, ended } = m.assist, a = scripted(agentUid);
      if (!a || ended || m.deleted) return;
      if (m.assist.asked) return askMissing(c, a, m);
      const kind = kindOf(m), told = !targetId && !m.assist.alone && ['ask', 'time'].includes(kind) && !(doing(m.text) && whenTold(m.text).when) && tellsThem(s, c, m);
      if (!told && (kind === 'brings' || (kind === 'time' && !targetId && (findsTime(m.text) || whenTold(m.text).when)) || (kind === 'ask' && !targetId && !m.assist.alone && (meetsFor(s, c, m) || asksTheirs(c, m))))) return askAll(c, a, m);
      if (told) {
        const others = c.memberIds.filter((uid) => uid !== m.privateTo), to = others.filter((uid) => namedIn(s, c, told.to, [uid])), L = voice(s, m.privateTo, m.text), one = others.length === 1 || to.length === 1;
        await agentSend(store, a, c, { text: L.tells(first(s, a.uid), one ? toYou(told.words) : told.words, c.type === 'direct' ? '' : (to.length ? to : others).map((uid) => `@${uid}`).join(' ')), mentions: to.length ? to : others, clientMessageId: `demo:${m.id}` });
        return store.commit('message.updated', () => store.endGoal(m, 'answered'));
      }
      const { question, card, asks: text } = kind === 'settle' ? matter(s, c, m) : { question: demoNote(s, c, m) };
      if (card) return store.proposeOutcome(c.id, { sourceId: targetId, goalId: m.id, ...card }, a);
      const open = store.goalsAsking(a, c).filter((v) => v.assist.targetId === targetId), older = question ? [] : open.slice(0, open.findIndex((v) => v.id === m.id));
      for (const v of older) await store.commit('message.updated', () => store.endGoal(v, 'continued'));
      return agentSend(store, a, c, question ? { ...question, replyToId: m.id, clientMessageId: `demo:${m.id}` }
        : { text, replyToId: targetId, mentions: [person], clientMessageId: `demo:${m.id}:${m.assist.replaces ?? ''}` });
    });
  };

  // Made-up people say yes to what they are asked, one after the other, or no where the day does not suit them; to a list with what they
  // typed themselves at once, and whoever had said nothing says it now. While somebody has that person's app open it waits there for a tap, as for anybody.
  const confirm = (c, id) => {
    const s = store.state, o = c.outcomes?.find((v) => v.id === id);
    if (o?.id === 'o-cake') return void (o.status === 'agreed' && later(3, () => !s.messages.some((m) => m.clientMessageId === 'demo:o-cake') && as('noah', () => store.sendMessage(c.id, { text: voice(s, 'noah', o.text).say(AT_THE_DOOR), clientMessageId: 'demo:o-cake' })), o.id));
    if (o?.status !== 'proposed' || wishOn(s, c, o) || o.required.some(off)) return; // where all know that somebody's agent is to bring another, nobody is asked meanwhile
    if (o.sourceId === 's8' && !s.friends) delete s.messages.find((m) => m.id === 's8').demoHint; // that day is found; saved with the first yes
    (o.heldFor ? [o.heldFor] : o.required).filter((uid) => store.madeUp(uid)).forEach((uid, i) => {
      const waits = () => o.status === 'proposed' && !wishOn(s, c, o) && !o.confirmedBy.includes(uid) && !seen(uid, c, o.at), key = `${o.id} ${uid}`;
      const party = partyOf(s), offset = s.friends?.offset, thatEvening = party && o.due && !o.negotiationId && o.id !== party.id && party.required.includes(uid) && dayAt(offset, Date.parse(o.due)) === dayAt(offset, Date.parse(party.due)) && Math.abs(Date.parse(o.due) - Date.parse(party.due)) < 3 * HOUR;
      const says = () => (thatEvening ? { action: 'decline', text: thatNight(s, c, uid, o.text, dayWord(o.text)) } : suits(uid, o.text, o.due) ? { action: 'confirm' } : { action: 'decline', text: voice(s, uid, o.text).say(BUSY[uid][1]) });
      const line = () => store.sendMessage(c.id, { text: voice(s, uid, o.text).say(saysTo(c, uid, s.messages.find((m) => m.id === o.sourceId).text)), replyToId: o.sourceId, clientMessageId: `demo:${o.id}:${uid}` });
      // On the shared page every phone is connected: there they do it by themselves after thirty seconds, while nobody has that phone before them: whoever is told by the dot that something waits for them comes in time.
      // What an agent of theirs brought is theirs to send.
      const nods = () => waits() && (inHand(uid) ? later(2, nods, key) : as(uid, () => (o.unsaid?.includes(uid) ? line() : store.respondOutcome(c.id, o.id, says()))));
      if (waits() && !(o.heldFor && store.connections.get(uid))) later(store.connections.get(uid) ? 30 : isList(o.text) ? (o.unsaid?.includes(uid) ? 5 : 0) : 4 + 4 * i, nods, key); // slowly enough to see whom it still waits for
    });
  };

  // What a scripted agent says next in a talk, or settles; null while it is someone else's turn. The result is written once every agent
  // in it has spoken, also one whose owner has yet to join.
  const turn = (c, n) => {
    const s = store.state;
    if (n.status !== 'open' || ownersOf(s, n.parties).some(off)) return null;
    const all = s.messages.filter((m) => m.negotiationId === n.id && !m.deleted && (m.held || !m.privateTo));
    if (all.some((m) => m.held)) return null;
    const said = all.slice(all.length - n.turns), spoke = (uid) => said.some((m) => m.senderId === uid); // since it opened, or opened again
    const script = scriptOf(s, c, n, said), last = n.parties.every(spoke) && scripted(script.ends);
    if (last) { const { text: summary, due } = script.result(said); return { a: last, conclude: { summary, due } }; }
    const a = scripted(turnIn(s, n));
    if (a && a.uid === script.lost) return { a, conclude: { summary: script.why || voice(s, a.ownerUid).script, settled: false } }; // its owner alone reads why
    return a ? { a, text: script.line(a, spoke(a.uid)) } : null;
  };
  // Looked at after every change, so an owner who joins late or a turn that was held first counts too.
  const talks = () => {
    for (const c of store.state.conversations) for (const n of c.negotiations || []) {
      const joins = () => !store.state.friends && n.topicId === 's8' && n.status === 'open' && !n.turns && store.state.agents.find((a) => a.uid === STALL.joins && !a.revoked && !n.parties.includes(a.uid));
      // Sora wakes her agent a moment after Mia. shortcut: put into the talk by hand, until a goal about its message joins it (giveGoal in store.js). Not
      // on a server of one's own: there I have let my agent talk with Leo's, and no friend's app can bring a third one in.
      if (joins()) later(store.played ? 0 : 1, () => { // where Claude plays, its first turn may come within the second
        const third = joins();
        return third && store.commit('negotiation.changed', () => { n.parties.push(third.uid); return store.approve(c, n, [third.ownerUid]); });
      }, `${n.id} grows`);
      const goesOn = () => {
        if (joins()) return later(1, goesOn, n.id); // on a busy device the two may come the other way round
        const next = turn(c, n);
        if (next) return next.conclude ? concludeNegotiation(store, next.a, c.id, n.id, next.conclude)
          : agentSend(store, next.a, c, { negotiationId: n.id, text: next.text, clientMessageId: `demo:${n.id}:${n.deadline}:${n.turns}` }); // the deadline is another one once the talk opened again
      };
      if (turn(c, n)) later(2, goesOn, n.id);
    }
  };

  // Whether whoever runs the demo has this friend's phone before them, and answers for that friend: the page knows which of its phones are to be seen
  // (`shown`, PAGE/outer.js), a server which are open.
  const inHand = (uid) => store.connections.get(uid) > 0 && (store.shown?.(uid) ?? true);

  // Someone is at the door who is not made up. From here on the friends' names say that they are: to everybody, wherever they stand, and
  // to agents too. No plain space in it, or it would be left off where only a first name stands (firstName).
  const mark = async () => {
    const { state: s } = store, says = s.settings.language === 'zh-CN' ? '（编的）' : '\u00a0(made\u00a0up)';
    if (!s.friends || s.friends.marked) return;
    s.friends.marked = true;
    await store.commitAll((change) => { for (const u of s.users) if (u.demo) change('profile.updated', () => { u.name += says; return { id: u.id }; }); });
  };

  // Once a minute (store.js): whether one of them starts something now, in a group Mia is still in. Not while what was started last is
  // unread there.
  const daily = async (now = Date.now()) => {
    const { state: s } = store, f = s.friends;
    if (!store.demoReplies || !f?.next || now < Date.parse(f.next) || off(s.currentUserId)) return;
    const hour = new Date(now - f.offset * MINUTE).getUTCHours(), last = s.messages.findLast((m) => m.clientMessageId?.startsWith(STARTS));
    const here = (id) => s.conversations.find((c) => c.id === id && c.memberIds.includes(s.currentUserId));
    if (hour < 10) return; // the server was off at the hour it had drawn
    const unread = last && here(last.conversationId)?.reads[s.currentUserId] < last.seq;
    const one = hour < 22 && !unread && DAILY.find((d) => here(d.chat) && !f.told.includes(d.id) && !d.not.includes(weekday(f.offset, now)));
    f.next = tomorrow(f.offset, now);
    if (!one) return store.persist();
    f.told.push(one.id);
    const says = ([uid, text], id) => as(uid, () => store.sendMessage(one.chat, { text: voice(s, uid).say(text), clientMessageId: id }));
    await says(one.says[0], STARTS + one.id);
    later(40, () => says(one.says[1], `demo:${one.id}`));
  };

  store.subscribe(({ type, payload }) => {
    if (type === 'demo.reset') { planned = new Set(); typed = new Set(); }
    const { friends, currentUserId } = store.state;
    // Its owner has turned the app to Chinese.
    if (friends && type === 'settings.updated' && payload.language === 'zh-CN' && store.viewer === currentUserId) speakChinese(store).catch((error) => console.error('Demo:', error));
    if (type === 'typing' && !typing) byHand.set(`${payload.uid} ${payload.conversationId}`, Date.now());
    if (!store.demoReplies || type === 'typing') return;
    for (const { type: what, payload: v } of type === 'batch' ? payload.changes : [{ type, payload }]) {
      const c = v?.conversationId && store.state.conversations.find((x) => x.id === v.conversationId);
      if (what === 'message.created' && v.assist) asked(c, v);
      else if (what === 'message.updated' && v.assist?.with && !v.assist.ended) asked(c, v); // whoever was asked said no: the goal is open again
      else if (what === 'message.created' && !v.privateTo && !v.negotiationId && !v.call && !v.system) heard(c, v);
      else if (what === 'message.given') given(v);
      else if (what === 'outcome.changed') {
        confirm(c, v.id);
        const o = c.outcomes?.find((x) => x.id === v.id);
        if (o && !o.heldFor && o.status !== 'declined' && o.proposedBy.includes('/') && scripted(o.proposedBy)) later(0, () => putAway(c, o.proposedBy), `${c.id} ${o.proposedBy} is out`);
      }
      else if (what === 'negotiation.changed') confirm(c, v.outcomeId);
    }
    talks();
  });
  // What becomes of a goal on the message of another agent where its words name no time: who brings what it asks everybody, as without that
  // message; about anything else it writes to its owner alone, whom it asks for a day where that message does. Null: a time for a talk.
  const apart = (topic, words) => (!store.demoReplies || off(store.viewer) || (whenTold(words).when && !tooLate(store.state, topic?.id, whenTold(words).when)) || anyDay(words) || (!words && !forTime(topic.text)) ? null : BRINGS.test(words) ? { targetId: undefined } : {});
  // An ask of its own, while a message of somebody else's came along with it: 约大家周四晚上吃火锅 is no answer to whether one tries the stall out first, and 问问大家谁有折叠桌 none at all.
  const itsOwn = (topic, text) => {
    const s = store.state, c = s.conversations.find((v) => v.id === topic.conversationId), goal = { text, privateTo: store.viewer, assist: {} }, puts = store.demoReplies && !off(store.viewer) && putsToThem(s, c, goal);
    if (puts === false) return false;
    // Her day at my place is still about her own line.
    if ((puts && besides(puts.words.replace(new RegExp(`[来去到](?:${literal(first(s, goal.privateTo))}|我)(?:家|这儿?|那儿?)`), ''))) || (!dayWord(whenTold(text).when) && tellsThem(s, c, goal))) return true;
    const who = `(?:${calledHere(s, c)}|${ALL_OF_THEM})`, it = topic.senderId.includes('/') && new RegExp(`^(?:请|麻烦你?)?(?:帮我|替我)?(?:[跟和与同]\\s*${who}.{0,8}约|(?:约|叫|喊)上?\\s*${who})|^(?:please )?(?:find a time|invite ${who}|plan|set up)\\b`, 'iu').test(text) && aboutWhat(s, c, goal);
    return Boolean(it) && it.what !== STALL.what;
  };
  return { daily, mark, apart, itsOwn };
}

// A stand-in has no strip over their field: what they write goes along to the agent of somebody who is away (`also`) where it would have stood there, and nowhere else.
export const alsoTo = (store, c, uid, text) => { const also = c.memberIds.find((who) => who !== uid && store.asksAway(c, who, uid, { text })); return also && { also }; };

// In a demo the clock is quick: what an agent does at an hour comes now. A grey line before it tells its owner alone which hour that is; a
// millisecond before, for of the same moment the app draws a card first.
export const jump = (store, c, { uid, ownerUid }, at) => (Date.parse(at) > Date.now() ? store.commit('message.created', () => store.post({ conversationId: c.id, senderId: ownerUid, privateTo: ownerUid, system: { kind: 'jump', uid, at }, text: '', createdAt: new Date(Date.now() - 1).toISOString() })) : null);

// By the ID its sender gave it: the first line of what one of them starts.
const STARTS = 'demo:day:';
const scriptWrote = (m) => !!m.clientMessageId?.startsWith('demo:');
export const isZh = (text) => /[㐀-鿿]/.test(text ?? '');
const clip = (text, n = 80) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const asks = (text) => asksSomething(text) || BRINGS.test(text) || /咋|干[嘛啥]|([贵远难多大冷好行去来要会能])不\1|几[楼号层]|了没$|[要行能用有带][^，,。\s]{0,6}不$/.test(text.trim());
export const forTime = (text) => WHEN.test(text) && !BRINGS.test(text);
const namesDay = (text) => daysIn(inWeekdays(text), 0).length > 0, findsTime = (text) => (TIME.test(text) || (Boolean(doing(text)) && (WANTS.test(text) || (STRETCH.test(text) && isWish(text, doing(text)))) && !/多少|哪[家里儿个]|怎么|推荐/.test(text))) && !namesDay(text);
// With a day in it, and something that people do together or a word for asking somebody: "周日打球", "问问大家周四行不行". A day alone it would not know what to ask about.
const WANTS = /约|问|叫(?=大家|上|他|她|[阿苏小娜方])|喊|找(?!到)|(?<!没|有|没有|别的|什么)安排|组(个|织)|定[在个下]|碰[个一头面]|聚(?!精|餐)|见(个|一)?面|看看(大家|他|她|谁)|\b(ask|see (if|whether)|check (if|whether|with)|find|arrange|set (it |something )?up|schedule|plan|organi[sz]e|invite|get (us|everybody|everyone|them)\b.*\btogether|meet)\b/i, // Less plain is "大家周四晚上出来喝酒呗": it counts with something people do, and where nothing says that it is over.
  INVITES_TO = /大家|咱|一起|一块儿?|[跟和]|[吧呗]\P{L}*$|走起|^我?想|\b(everyone|everybody|anyone|anybody|let('s| us)|with (them|us|\w+)|want to|would like to|fancy|together|try to)\b/iu, OVER = /[了过][吧吗呢啊]?\P{L}*$|取消|\b(was|were|had|did|went|cancelled|\w{3,}ed)\b/iu,
  isWish = (text, it) => WANTS.test(text) || (Boolean(it) && (!more(text, it) || (INVITES_TO.test(text) && !OVER.test(text)))), setsTime = (text) => namesDay(text) && Boolean(whenTold(text).when) && isWish(text, doing(text));
// What an agent asks yes or no to in its owner's words (passOn), and any question it puts, without for whom and to whom.
const offered = (text) => text.match(/(?:问一下：|^Asking for [^:]+: )(.+?)(?:，行吗？|, would that work\?)/s)?.[1];
const withoutWhom = (text) => text.replace(/^(帮[^：]+问一下：|Asking for [^:]+: )/, '').replace(/\s*@.*$/s, '').replace(/^[a-z]/, (v) => v.toUpperCase()), bare = (text) => withoutWhom(text).replace(/[?？]$/, '');
const first = (s, uid) => firstName(actor(s, ownerOf(s, uid)).displayName);
const wordsOf = (s, m) => withNames(m.text, m.mentions, (uid) => actor(s, uid).displayName);
const isText = (text, en) => !!text && [text, text.replace(WHOSE_WEEK, '')].some((v) => [en, ZH[en]].includes(v)); // whichever week it was said of (ahead)
// Their own words as somebody else says them.
const byName = (text, me) => text.replace(/我们|咱们/g, '大家').replaceAll('我', me).replace(/\bI('m| am)\b/g, `${me} is`).replace(/\b(I|me)\b/g, me).replace(/\bmy\b/gi, `${me}'s`);
// A person's own question, which everybody has read, as their agent puts it once more or over a list: without whom to ask, "how about" and "would that work", and with
// their name for "I".
function tidy(text, me) {
  return byName(text.trim().replace(/^(帮我)?([问跟和约]|告诉)(问|一下)?(大家|他们|[他她])[说约]?[，,：:\s]*|^(please )?(ask|tell) (everyone|them|her|him)( if| whether| about| that)?\s+/i, '')
    .replace(/^(帮我)?(问问|问一下)[，,：:\s]*|^(how|what) about\s+|^(can|could) we (do|meet|say)\s+|^would\s+(?=.*\bwork\b)|^(let's (do|say)|make it|maybe)\s+/i, '').replace(/^(能不能|可不可以|要不|不如)?(改到|改成|换到|换成)?/, '')
    .replace(/[\s。.!！?？]+$/, '').replace(/(行不行|[也都]行|行吗|[也都]?可以吗?|可不可以|好不好|好吗|怎么样|(?<!酒)吧|[呢啊呀嘛]|((would|does) (that|it) work|works?|is that ok(ay)?|is (ok(ay)?|fine)|instead)( for (you|them|her|him))?)$/i, '').replace(/[\s，,]+$/, ''), me) || text.trim();
}
const LATER = /^再?晚([一半]个?小时|一?点儿?)$|^((half )?an hour|a bit|a little) later$/i;
const timed = (text) => !!daysIn(text, 0).length || /\d|[一二两三四五六七八九十]点|早|晚|中午|[上下]午|\b(morning|noon|afternoon|evening|night|later|earlier)\b/i.test(text);

// The day a text names, in its own words, and the hour: what the evening is good for, where it names none.
const ANY_ZH = /[这下]?(周|星期|礼拜)[一二三四五六日天]|今[天晚]|明[天晚早]|后天|[这下]?周末/, ANY_EN = /\b((next|this) )?(mon|tues|wednes|thurs|fri|satur|sun)day\b|\btomorrow\b|\bto(day|night)\b|\bthis weekend\b/i;
const dayWord = (text) => text.match(isZh(text) ? ANY_ZH : ANY_EN)?.[0] ?? '';
const NUMBERS = ['一 one', '二 两 two', '三 three', '四 four', '五 five', '六 six', '七 seven', '八 eight', '九 nine', '十 ten', '十一 eleven', '十二 twelve'].map((v) => v.split(' '));
const HOUR_NAMED = /(\d{1,2})(?=\s*([:：点]|[ap]m\b)|ish\b|\s*$)|(?<=\b(?:at|after|by|from|around|till|until) )(\d{1,2})\b|(十[一二]|[一二两三四五六七八九十])(?=点)|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i;
function hourIn(text) {
  const found = text.match(HOUR_NAMED)?.[0].toLowerCase();
  const n = found && (Number(found) || NUMBERS.findIndex((v) => v.includes(found)) + 1), early = /早|上午|morning|\bam\b/i.test(text), half = /点半|[:：]30|half past/i.test(text) ? '30' : '00';
  if (n) return `${n < 12 && (!early || (n < 6 && !/凌晨|\bam\b/i.test(text))) && (n < 9 || /晚|evening|night|pm\b/i.test(text)) ? n + 12 : n}:${half}`;
  return early ? '10:00' : /中午|午[休饭]|noon\b|\blunch/i.test(text) && !/afternoon/i.test(text) ? '12:00' : /下午|白天|afternoon/i.test(text) ? '15:00' : '18:00';
}
// The cards show dates, so people write them: "31号" is that day of the week, which is what the script reads, and a week later "下周六". Not further off.
const DATES = /(?:(\d{1,2})月)?(\d{1,2})[号日]|\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/gi;
const HOLIDAYS = [[/元旦(节|当天|那天)?/g, '1月1号'], [/跨年(夜|当天|那天)?/g, '12月31号'], [/圣诞节?(?!树|礼物|老人|帽|快乐)/g, '12月25号'], [/\bnew year'?s eve\b/gi, 'the 31st'], [/\bnew year'?s day\b/gi, 'the 1st'], [/\bboxing day\b/gi, 'the 26th'], [/\bchristmas day\b/gi, 'the 25th']];
const inWeekdays = (text, today = dayAt()) => HOLIDAYS.reduce((v, [day, date]) => v.replace(day, date), text).replaceAll('大后天', `周${'日一二三四五六'[weekdayOf(today + 3)]}`).replace(DATES, (all, month, date, th) => {
  const n = Array.from({ length: 14 }, (_, i) => i).find((v) => { const d = new Date((today + v) * DAY); return d.getUTCDate() === Number(date ?? th) && (!month || d.getUTCMonth() + 1 === Number(month)); }), at = new Date((today + n) * DAY).getUTCDay();
  if (n === undefined || (n > 7 && weekOf(today + n) > weekOf(today) + 1)) return all;
  if (!n) return th ? 'today' : '今天';
  return th ? `${n > 7 ? 'next ' : ''}${WEEKDAYS[at]}` : `${n > 7 ? '下' : ''}周${'日一二三四五六'[at]}`;
});
// "17:30" as people say it, "五点半" or "half past five" (`lang` 0 or 1).
const spoken = (at, lang) => { const [hour, minute] = at.split(':'), n = NUMBERS[(hour % 12 || 12) - 1], half = minute === '30'; return lang ? `${half ? 'half past ' : ''}${n.at(-1)}` : `${n.at(-2)}点${half ? '半' : ''}`; };
// All that the script lets out of what somebody writes to their agent, which the box says nobody else reads: a day and an hour, `when`, in
// their own words. Of several days the one they say they can, else the last; never one they say no to or are away on (`no`, Sunday being 0).
// Nothing at all where they want something else than a time.
const CLOCK = '(?:(?:\\d{1,2}|十[一二]?|[一二两三四五六七八九])点(?:半|钟|[一三]刻|[二三四五]?十五?分?)?|\\d{1,2}[:：]\\d\\d)', HALF = '(?:早上|上午|中午|下午|傍晚|晚上)';
const O_CLOCK = '(?:\\d{1,2}(?::\\d\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon)', HALF_EN = '(?:morning|noon|afternoon|evening|night)\\b';
const AT_ZH = `${CLOCK}(?:[到至~～-]${CLOCK})?(?:以后|之后|后|以前|之前|前|左右)?`, DAY_EN = '\\b(?:(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow|this weekend)\\b';
const AT_EN = `(?:\\b(?:(?:at|after|before|from|around) (?:half past )?|half past )${O_CLOCK}\\b(?! of)(?: ?[ap]\\.?m\\b| o'clock)?|\\b${O_CLOCK} ?(?:[ap]\\.?m\\b|o'clock)|\\b\\d{1,2}:\\d\\d\\b)`;
const MOMENT = new RegExp(`(?:[这下]?(?:周|星期|礼拜)[一二三四五六日天]|今[天晚]|明[天晚早]|(?<!大)后天|[这下]?周末)\\s*(?:${HALF}\\s*)?(?:${AT_ZH})?|(?:${HALF}\\s*)?${AT_ZH}|${HALF}|再?晚(?:半|一)?个?(?:小时|点儿?)|` +
  `${DAY_EN}(?: ${HALF_EN})?(?: ${AT_EN})?|${AT_EN}(?: (?:on )?${DAY_EN}(?: ${HALF_EN})?)?|\\b${HALF_EN}|\\b(?:(?:half )?an hour|a (?:bit|little)) later\\b`, 'gi');
const MOMENT_ALONE = new RegExp(`^(?:${MOMENT.source})$`, 'i'), HOUR_IN = new RegExp(`${CLOCK}|${AT_EN}`, 'i');
const PARTS = /[，。；;！!？?\n]|\.\s|\bbut\b|(?=千万别|别[说提告让跟]|不要[说提告让跟]|\b(?:and )?don't (?:tell|say|mention|let)\b)/i, PIECES = /,|\b(?:and|or|(?<!\b(?:is|are|am|i'm|it's|be) )so)\b|或者?|还是|(?<!\w) +(?=[㐀-鿿])/i;
const KEPT_FROM = /(?<![不帮]|帮个)忙|我(家里?人|[爸妈爷奶姐哥弟妹]|同事|老板|对象)[^，,。]{0,4}[来要喊叫找让]|(?<!不)(加班|出差|开会|上班|上课)|有(点|些|个)?(事|约|会|课|局)|约了|够呛|悬|外地|[要得]去|要陪|请假|医院|看病|手术|考试|面试|(?<![特没])别(?!迟到|忘|晚)|除了|不[太大得]?(要|是|行|可以|方便|能|在|成)|没(空|时间)|[来去]不了|\b(no(?! problem)|not|never|except|can't|cannot|won't|doesn't|don't|isn't|busy|away|working|at work|a meeting|hospital|doctor|dentist|appointment|interview|exam)\b|\b(i'm|am|is) out\b/i;
const CAN = /可以|有空|方便|(?<![银旅出自步同])行(?![李程业])|(?<!可)能|没(事|问题)|不忙|\b(works?|free|suits?|can|fine|good|ok(ay)?)\b/i, AROUND = /帮我|咱|大家|最好|的话|大概|[我你他她们请跟和与约问说就那改换到成在是定要想吧吗么呢啊呀哦嘛啦了的也都还]|再(?![说聊想议看])|\b(find|make|it|let's|us|we|i|i'm|am|you|how|what|about|on|for|with|her|him|them|please|maybe|then|say|tell|ask|is|be|would|could|should|the|to|that|if|in)\b|[^\p{L}\p{N}]/giu;
const ELSE = /什么(?!时候)|(几点|什么时候)(到|来|走|出发|集合)|谁|哪(?!天)|怎么(?!样)|多少|提醒|通知|^(写|买|订|查|翻译|整理|画)|帮我(?![约问跟和定改回告把换找看说答确安])|\b(who|where|why|what(?! (day|time|about)\b)|how(?! (about|is)\b|'s\b)|remind)\b|^(please )?(write|draft|buy|book|order|look up|translate|list|send)\b/i;
// A day or an hour that somebody names is one they would like, whatever they want to do then, unless the clause tells of something: the
// weather, how they are, what is on that day, or that they will say later. Of today people tell more than they plan, so beside it something
// has to stand that people do together at a time, or how they move one: "今晚吃火锅", but not "我今天有点累".
const TELLS = /天气|[下有大小]雨|[下有大]雪|刮风|[降升]温|台风|[很好真太有点]冷|冷死|[很好真太有点]热|热死|太阳|有(?!.{0,3}(空|时间)|人|没|兴趣|[的想])|要.{1,6}了\s*$|停[电水]|[决比球]赛|补班|[涨跌]|降价|我(家里?)?(人|[爸妈爷奶姐哥弟妹]|表|堂|同事|老板)|(?<![还也不就要好])是(?!不是)|[累困醒疼痛饿撑饱堵挤]|睡[不得过太了]|没睡|感冒|发烧|心情|胃口|开心|难过|倒霉|快乐|愉快|准信|告诉|回(你|复)|通知|联系|再[说聊想]|再看(?!一)|考虑|想想|上班|开工|开学|工资|快递|到货|截止|过期|结婚|婚礼|生日(?![会派聚饭])|真(?!的)|太(?!好)|死了|\b(weather|rain\w*|snow\w*|sunny|cloudy|storm\w*|windy|cold|hot(?! pot)|warm|freezing|tired|sleep\w*|slept|woke|sick|ill|hurts?|headache|hungry|awful|terrible|happy|merry|birthday(?! (party|dinner|cake))|pay ?day|paid|holiday|wedding|married|parcels?|package|delivery|match|traffic|news|prices?|deadline|there('s| is| are)|got|arrived|forgot|died|ran|my (train|flight|bus)|closes?|opens?|(tell|talk to|get back to|write) you|let (you|him|her|them) know|think (about|it)|what a|believe)\b/i;
const PLANS = /约|见(?!过|底)|碰|聚|[吃喝](?!不|药|亏|力)|(?<![好难])[看逛唱滑爬玩](?!起来|来|看|不|见|情况|病)|(?<![出起过回越])来(?!不|着|自|说|的)|(?<![过出回])去(?!不|世|年)|到(?!货|账|底|处|了|时)|走(?!了|神)|打(?=球|牌|电话|个?电话|麻将|游戏|羽|网|篮|乒)|[接送](?!到)|出发|集合|开始|[试练摆]|改|换|挪|推[到迟后]|定(?!了)|提前|延[后期]|火锅|烧烤|电影|桌游|野餐|露营|钓鱼|散步|跑步|游泳|健身|视频(?=一?下|通?话|聊|吧|\s*$)|开黑|帮个?忙|\b(meet|see|come|go(?!ing to|es|t)|leave|start|dinner|lunch|breakfast|brunch|drinks?|beers?|coffee|eat|pizza|hot pot|barbecue|watch|look at|movies?|film|cinema|show|play|games?|walk|run|swim\w*|picnic|party|hike|concert|hang out|catch up|visit|drop by|pick|join|help|move|change|shift|make it|book|try|practi[cs]e|set up|call|prefer|would be (nice|great|good|lovely|perfect|ideal|better|best))\b/i;
const PAST = /\b(was|were|had|did|went|came|called|texted|slept|woke)\b/i; // what has been, whatever people did then
const TODAY = new RegExp(`^(?:今[天晚](?:${HALF})?|(?:today|tonight)(?: ${HALF_EN})?)$`, 'i');
const aNotA = (text) => text.replaceAll('’', "'").replace(/([行好能成要去来])不\1|可不可以|方不方便|不(行|可以|方便)(?=[吗嘛么])/g, '行'); // whether it will do
export function whenTold(said) {
  const text = inWeekdays(said.slice(0, 500)); // as long as a goal may be: every time it names is held against the rest of its clause, which grows with the square
  if (ELSE.test(text.replace(/谁(一起|想|要|能|可以|有空)*[来去]?\P{L}*$|\bwho('s| is) (in|coming|up for)\b/iu, ''))) return { when: '', no: [] }; // "周日跑步 谁来" is an invitation
  const found = [];
  for (const part of aNotA(text).split(PARTS).flatMap((v) => v.split(PIECES))) {
    const all = [...part.matchAll(MOMENT)], bare = (words) => !words.replace(AROUND, '');
    if (!all.length && found.length && KEPT_FROM.test(part) && !KEEP_BACK.test(part) && bare(part.replace(KEPT_FROM, ''))) found.at(-1).no = true; // "Wednesday, no"
    all.forEach((m, i) => {
      const rest = `${i ? '' : part.slice(0, m.index)} ${part.slice(m.index + m[0].length, all[i + 1]?.index)}`, can = CAN.test(rest);
      found.push({ when: m[0].trim(), day: dayWord(m[0]), can: can || bare(rest), wish: !besides(part) || (!LATER.test(m[0]) && !PAST.test(part) && (PLANS.test(rest) || !(TODAY.test(m[0].trim()) || TELLS.test(part)))), no: KEPT_FROM.test(rest) || (!can && KEPT_FROM.test(part)) }); // "Thursday, not Wednesday"
    });
  }
  // An hour that stands alone belongs to the day before it, where that has none.
  const times = [];
  for (const v of found.filter((one) => !one.no)) {
    const last = times.at(-1), both = last?.day && `${last.when}${isZh(v.when) ? '' : ' '}${v.when}`;
    const turned = v.day && last?.can && !last.day && HOUR_IN.test(last.when) && !HOUR_IN.test(v.when) && `${v.when}${isZh(v.when) ? '' : ' '}${last.when}`; // "早上九点周一可以"
    if (turned && MOMENT_ALONE.test(turned)) times.splice(-1, 1, { ...v, when: turned });
    else if (v.day || !last?.day || LATER.test(v.when)) times.push(v);
    else if (v.can && MOMENT_ALONE.test(both)) last.when = both;
  }
  const good = times.filter((v) => v.day || HOUR_IN.test(v.when) || LATER.test(v.when)), one = good.findLast((v) => v.can && !LATER.test(v.when)) ?? good.findLast((v) => v.can) ?? good.findLast((v) => v.wish);
  const named = (v) => v.toLowerCase().replace(/\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/g, (w) => w[0].toUpperCase() + w.slice(1)), days = [...new Map(good.filter((v) => v.day && v.can && !LATER.test(v.when)).map((v) => [v.day, named(v.when)])).values()];
  return { when: named(one?.when ?? ''), two: days.length === 2 && !days.some((v) => A_WEEKEND.test(v)) ? days : null, no: found.filter((v) => v.no).flatMap((v) => daysIn(v.when, weekday())) };
}
const dayNamed = (when) => dayWord(when).replace('周末', '周日').replace(/this weekend/i, 'Sunday');
// The practice run comes before the stall.
const tooLate = (s, topicId, when) => topicId === 's8' && dayNamed(when) && dayMeant(dayNamed(when), dayAt(s.friends?.offset)) >= s.stallDay;
// The day and the hour of a card, as whoever it is for wants it now: an hour later, at another hour of that day, or on another day.
function otherTime(was, when) {
  const [, day, hour, minute] = was?.match(/^(.+?) (\d+):(\d+)/) ?? [], at = hourIn(when), named = dayNamed(when);
  if (day && LATER.test(when)) return [day, /半|half/i.test(when) && minute === '00' ? `${hour}:30` : `${Math.min(Number(hour) + 1, 22)}:${/半|half/i.test(when) ? '00' : minute}`];
  if (named && day && !SAYS_HOUR.test(when)) return [named, `${hour}:${minute}`]; // 改到周六: the hour is not what they want changed
  const evening = !named && hour > 16 && parseInt(at) < 12 && !/早|上午|morning|\bam\b/i.test(when); // nine, where the card said eight in the evening
  return [named || day, evening ? `${parseInt(at) + 12}${at.slice(-3)}` : at];
}
// The day a word names: 周四 is the next there is, never today, which nobody calls so; 下周四 the one of the week after this, 这周四 of this one.
const RELATIVE = /今[天晚]|明[天晚早]|后天|\b(?:today|tonight|tomorrow)\b/i, WHOSE_WEEK = /[这下](?=周|星期|礼拜)|\b(?:this|next) (?=(?:mon|tues|wednes|thurs|fri|satur|sun)day)/gi;
function dayMeant(text, today) {
  const at = daysIn(text, weekdayOf(today))[0], ahead = (at - weekdayOf(today) + 7) % 7, [week] = text.match(WHOSE_WEEK) ?? [];
  return week ? (weekOf(today) + (/下|next/i.test(week) ? 1 : 0)) * 7 - 3 + (at + 6) % 7 : today + (RELATIVE.test(text) ? ahead : ahead || 7);
}
// The moment a text names: its one day and its one hour. None where it leaves one of them open, or where that has passed.
export function momentIn(text, offset = new Date().getTimezoneOffset(), now = Date.now()) {
  const at = daysIn(text, 0).length === 1 && oneOffer(text) && fromThen(text, offset, now);
  return at > now ? onClock(at, offset) : undefined;
}
function fromThen(text, offset, now) {
  // On a card stands the hour itself, "周一 8:00"; as people say it, eight without 早上 is the evening.
  const [hour, minute] = (text.match(/^\S+(?: [a-z]+)? (\d{1,2}:\d\d)/i)?.[1] ?? hourIn(text)).split(':');
  return dayMeant(text, dayAt(offset, now)) * DAY + offset * MINUTE + hour * HOUR + minute * MINUTE;
}
// On a card stands the day of the week, never "tomorrow" or "next", and beside it the moment, which the app shows as a date.
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function timeCard(s, text) {
  const offset = s.friends?.offset, part = (word) => (/晚|night/i.test(word) ? 1 : /早/.test(word) ? 2 : 0);
  const named = (word) => { const at = daysIn(word, weekday(offset))[0]; return isZh(word) ? `周${'日一二三四五六'[at]}${['', '晚上', '早上'][part(word)]}` : `${WEEKDAYS[at]}${part(word) ? ' evening' : ''}`; };
  return { text: text.replace(RELATIVE, named).replace(WHOSE_WEEK, '').replace(/(?:星期|礼拜)(?=[一二三四五六日天])/, '周').replace('周天', '周日').replace(/^[a-z]/, (v) => v.toUpperCase()), due: momentIn(text.match(/^.+? \d+:\d\d/)?.[0] ?? text, offset) };
}
// What somebody says to a friend of the days ahead. In Chinese one that comes only after Sunday is next week's, 下周五; in English "next Friday" is said on a
// Friday, and the day after it is "Friday" again.
function ahead(text, offset) {
  const today = dayAt(offset);
  return text.replace(/(?<![下这])周[一二三四五六日]|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi, (word) => (isZh(word) ? (isNext(dayMeant(word, today), today) ? `下${word}` : word) : dayMeant(word, today) === today + 7 ? `next ${word}` : word));
}
// Some days that somebody names together, and the one of them that the friends take: of a weekend the Saturday, on a Saturday the Sunday; next week the day they would name otherwise; this week the first there
// is from that day on. None where that has passed, on a Sunday for this week.
const STRETCH = /(?:(?:这|下)个?)?周末|(?:这|下)个?(?:周|星期|礼拜)(?![一二三四五六日天末])|\b(?:this|next) week(?:end)?\b/i;
function stretchDay(text, offset) {
  const [named] = text.match(STRETCH) ?? [], today = dayAt(offset), monday = weekOf(today) * 7 - 3, usual = doing(text)?.evening ? 3 : 4, next = /下|next/i.test(named) ? 7 : 0;
  if (!named) return null;
  if (A_WEEKEND.test(named)) return monday + 5 + (next || (today < monday + 5 ? 0 : today === monday + 5 ? 1 : 7));
  return next ? monday + 7 + usual : [...Array(7).keys()].slice(usual).map((i) => monday + i).find((day) => day > today) ?? null;
}
// What somebody says of a day, said of that one: "周六晚上行".
function inStretch(line, asked, offset) {
  const day = stretchDay(asked, offset), today = dayAt(offset), at = day && weekdayOf(day);
  return day && line.replace(/周[一二三四五六日]|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i, (word) => (isZh(word) ? `${isNext(day, today) ? '下' : ''}周${'日一二三四五六'[at]}` : `${day - today > 6 ? 'next ' : ''}${WEEKDAYS[at]}`));
}
// Mia's own answer to what Leo's agent asks about the stall, or to the time it put up: which day, or that she named none. Not once that is
// agreed, or while it waits for her, or in a talk of the agents.
const WEEKEND = /(周|星期|礼拜)[六日天]|周末|(satur|sun)day|weekend/i, NO = /不行|没空|不可以|不方便|来不了|去不了|\b(not?|can't|cannot|won't|doesn't|busy)\b/i;
// Where a line names one day alone and something in it says that she can, but not that plainly, Leo asks about that day: "周三你行吗？". "周日我要去爬山" says no such
// thing, and with a no in it, or two days, there is none to ask about.
const ASKED_BACK = /(\S+)你行吗？$|((?:next |this )?\S+) works for you\?$/i, INDEED = /^(嗯+|恩+|对+|是)(的|啊|呀|哒|呢|嘞|滴|吧|哦|噢)*(?=$|[^\p{L}\p{N}])|^(yup|it does)\b/iu;
const DAY_OFF = /[有得]空|有时间|没(什么|啥|有|别的)?安排|闲着|休息|[调轮补]休|放假|请假|没课|不(上班|加班|忙)|早下班|躺平|随叫随到|随时|待命|奉陪|[有得]闲|空着|空闲|不出门|得(等?到|等)?(?=下?(周|星期|礼拜)|明|后天)|哪(儿|里)?[都也]不去|腾得?出|抽得出|走起|约起|安排上|来[吧呗]|\b(off|best|manage|i can|can do|could do|could be|would be|perfect|ideal|earliest|(?<=day (next week )?)for me|(my|the) only day)\b/i, ITS_DAY = new RegExp(`(?:${ANY_ZH.source})[^，,。.!！?？\\s]{0,4}[吧呗]`);
const A_WEEKEND = /周末|weekend/i, OR = /或|还是|选一|都|\bor\b|either|whichever/i, BUT = /(除了|除开|除|except( for)?|not|till|until)\s*$/i, FULL = /packed|\bfull\b|chaos|booked|排满|满了/i;
function oneDay(s, text, sure) {
  // A no counts for the clause it stands in, and a day after 除了 is the one that will not do.
  // Nor does a question about something else say that she can: "is your dog ok?".
  const parts = clauses(text.replace(/[^,，.。!！?？\n]*[?？]/g, (v) => (dayWord(v) ? v : ''))).filter((v) => !NO.test(aNotA(v)) && !FULL.test(v)), { no } = whenTold(text.replace('请假', '休息')), left = parts.join('，'), days = [], out = [];
  for (const v of parts) for (const m of v.matchAll(new RegExp((isZh(v) ? ANY_ZH : ANY_EN).source, 'gi'))) {
    const before = v.slice(0, m.index), with_ = out.length && before.endsWith(out.at(-1) + before.match(/\s*(?:and|or|和|跟|与|、|[,，/])\s*$/i)?.[0]);
    (BUT.test(before) || with_ ? out : days).push(m[0]);
  }
  const on = (v) => daysIn(v, weekday()).join(), can = /哪天.{0,4}都/.test(left) || CAN.test(left.replace(/\bcan\b|\bi (have to )?work\b/gi, '')) || DAY_OFF.test(left) || ANY_DAY.test(left) || ITS_DAY.test(left);
  let open = days.filter((v) => !out.map(on).includes(on(v)) && (A_WEEKEND.test(v) || out.length || !no.includes(Number(on(v)))));
  if (open.some((v) => !A_WEEKEND.test(v))) open = open.filter((v) => !A_WEEKEND.test(v));
  // Any day but that one: he asks about another.
  if (out.length) return can ? open.find((v) => !A_WEEKEND.test(v)) ?? ['周四', '周三', '周日'].map((v) => (isZh(text) ? v : { 周四: 'Thursday', 周三: 'Wednesday', 周日: 'Sunday' }[v])).find((v) => !out.map(on).includes(on(v))) : null;
  open = open.map((v) => v.replace('周末', '周六').replace(/this weekend/i, 'Saturday'));
  const n = new Set(open.map(on)).size, free = open.find((v) => freeAt(s, v, hourIn(text), text)) ?? open[0]; // not the evening of Nina's dinner, where there is another
  return n && (n === 1 ? sure || can : n === 2 && OR.test(left)) ? free : null;
}
// "weds after 7", "tmrw", "saturdayyy", and what is said beside it: "emmm", "(not the market one)", "if that's not weird".
const inFull = (text) => text.replace(/([今明])儿个?/g, '$1天').replace(/后儿个?/g, '后天').replace(/请了?(个|一天|半天)?假/g, '请假')
  // The half that will not do, and then the one that does; and an hour before which it will not.
  .replace(/([上下中]午|早上|晚上)(不行|不可以|没空|有事|不太行)[，,。\s]*(?=[上下中]午|早上|晚上)/g, '').replace(/([\d一二两三四五六七八九十]+点半?)(?:以前|之前|前)(?:都|我)?(?:不行|不可以|没空|到不了|来不了|不方便)/g, '$1以后').replace(/\bnot before (?=\d|\w+\b)/gi, 'after ').replace(/[,.]?\s*\b(tho|though)\b/gi, '')
  .replace(/[（(][^（()）]*[）)]/g, '').replace(/\bif (that|it|you|u|ur)('s|'re| is| are)? not [^,.!?，。！？]*/gi, '').replace(/(?<![呜嘤哈嘿嘻])[呜嘤哈嘿嘻]+(?=\P{L}*$)/u, '').replace(/阔以/g, '可以').replace(/俺|咱(?!们)/g, '我').replace(/^(e?m{2,}|[呃额唔]+|hmm+|um+|uh+|嗯+(?=[这下]?周|今|明|后|大后))[，,。.…~～\s]*(?=\S)/i, '')
  .replace(/\b(any ?(thing|day|time)|every ?(thing|day)) but\b/gi, 'except').replace(/day{1}y+\b/gi, 'day').replace(/\b(only|the|this|that|next) one\b/gi, '$1 day').replace(/\b(mon|tue|wed|thu|fri|sat|sun)(s|rs?)?\b/gi, (all, v) => WEEKDAYS.find((day) => day.toLowerCase().startsWith(v.toLowerCase()))).replace(/\b(\w+day) (next|this) week\b/gi, '$2 $1').replace(/(?<=day )pm\b/gi, 'afternoon').replace(/(?<=day )am\b/gi, 'morning').replace(/\bone (hr|hour)\b/gi, '').replace(/(我[^，,。.!！?？你]*)呢(?=\P{L}*$)/u, '$1').replace(/\b(tmrw?|tmw)\b/gi, 'tomorrow');
function dayTyped(s, c, line) {
  const found = typedDay(s, c, line), day = found?.word ?? found?.ask;
  if (!day) return found;
  const at = freeAt(s, day, found.at ?? hourIn(line.text), `${line.text} ${found.said ?? ''}`);
  return !at ? { party: day } : found.word ? { ...found, at } : found;
}
// Nina's dinner, agreed in the other group: whoever is asked is there that evening, and Mia too. The hour at which something else can be on that day, null for
// the evening; where `said` names none it is three o'clock. That is what her friends know, who are in that group (freeAsTold for her agent).
const SAYS_HOUR = /[早晚夜]|[上下中]午|午[休饭]|傍晚|白天|下班|[\d一二两三四五六七八九十][:：点]|\b(morning|noon|lunch\w*|afternoon|evening|night|tonight|work|[ap]m)\b|\d ?([ap]m|ish)\b|\b(at|after|by|from|around) \d/i;
const partyOf = (s) => s.conversations.find((c) => c.id === 'chat-birthday')?.outcomes?.find((o) => o.id === 'o-birthday' && o.status === 'agreed'), beside = (at, said) => (!SAYS_HOUR.test(said) ? '15:00' : parseInt(at) >= 18 ? null : at);
function freeAt(s, day, at, said) {
  const party = partyOf(s), offset = s.friends?.offset;
  return !party || !dayNamed(day) || dayMeant(dayNamed(day), dayAt(offset)) !== dayAt(offset, Date.parse(party.due)) ? at : beside(at, said);
}
// Her agent sees nothing of that group. It knows what stands under 关于我 on its page: "1月1号晚上有约", or "周四下午没空" (false for what else is taken than an evening).
function freeAsTold(s, uid, day, at, said) {
  const offset = s.friends?.offset, then = dayNamed(day) && dayMeant(dayNamed(day), dayAt(offset)), told = s.agents.find((a) => a.uid === uid)?.mayShare ?? '';
  const taken = then && clauses(told).find((v) => KEPT_FROM.test(v) && ([dateOf(then), dateOf(then, true)].some((date) => v.includes(date)) || daysIn(v, weekday(offset)).includes(weekdayOf(then))));
  if (!taken || HOUR_IN.test(taken)) return at; // nor does the script reckon with "五点前没空"
  if (/晚|evening|night/i.test(taken)) return beside(at, said);
  const hour = parseInt(at), [from, to] = /下午|afternoon/i.test(taken) ? [12, 18] : /中午|\bnoon/i.test(taken) ? [12, 13] : /早|上午|morning/i.test(taken) ? [0, 12] : [0, 24];
  return hour >= from && hour < to ? false : at;
}
const notThen = (spare) => (spare === false ? NOT_THEN : THAT_EVENING);
// Why a friend cannot that evening nobody says where Nina reads along.
const thatNight = (s, c, uid, about, day) => voice(s, uid, about)[c.memberIds.includes('nina') ? 'busyThen' : 'party'](ahead(day, s.friends?.offset));
const PARTY = /晚上?(娜娜生日呀|我有事) 换一天？$|^(that's Nina's birthday|I can't that evening)\. another day\?$/, onParty = (s, day, about) => voice(s, 'leo', about).party(ahead(day, s.friends?.offset));
function typedDay(s, c, line) {
  const m = { ...line, text: inWeekdays(inFull(line.text)) }, was = c.outcomes?.findLast((o) => o.sourceId === 's8');
  if (c.id !== 'chat-stall' || m.senderId !== s.currentUserId || (was && was.status !== 'declined' && !wishOn(s, c, was, m.senderId)) || c.negotiations?.some((n) => n.topicId === 's8')) return null;
  if (!m.replyToId && namedIn(s, c, m.text, c.memberIds.filter((uid) => ![m.senderId, 'leo'].includes(uid)), true)) return null; // "苏苏 周三你行吗？"
  const last = s.messages.findLast((v) => v.conversationId === c.id && v.seq < m.seq && !v.privateTo && !v.negotiationId), back = last?.senderId === 'leo' && last.text.match(ASKED_BACK), party = last?.senderId === 'leo' && PARTY.test(last.text), here = back || party || [m.replyToId, last?.id].includes('s8') || [STALL.typed.none, sayBefore(s.stallDay)].some((v) => isText(last?.text, v));
  const other = (text) => { const [word, at] = otherTime(was.text, text); return { says: 'other', word, at }; }, later = whenTold(m.text).when;
  if (was && LATER.test(later) && !besides(m.text)) return other(later); // "晚一小时行吗？"
  // Leo has asked about one day (oneDay), and this says yes to it: at the hour in it, or else in what she had written before (`before`, which had the day).
  const before = (back || party) && s.messages.findLast((v) => saidIn(c)(v) && v.seq < last.seq && v.senderId === m.senderId);
  if (back && !dayWord(m.text) && !NO.test(m.text) && (YES.test(m.text) || INDEED.test(m.text) || (!asks(m.text) && !NOT_YET.test(m.text) && (anyDay(m.text) || (!besides(m.text) && (CAN.test(m.text) || timed(m.text))))))) {
    const day = back[1] ?? back[2], hour = clauses(m.text).filter((v) => !besides(v) && timed(v)).join(' ');
    const at = hourIn((hour || inFull(before?.text ?? '')).replace(/早(一?点|些|下班|走|退)/g, ''));
    if (/[周期拜]二|\btue/i.test(day)) return { says: 'tuesday', word: voice(s, m.senderId, m.text).wednesday, at: '18:00', before };
    return /[周期拜]三|\bwed/i.test(day) ? { says: 'wednesday', word: day, at: parseInt(at) >= 18 ? at : '18:00', before } : { says: 'other', word: day, at, before, said: hour ? '' : before?.text };
  }
  // "周五晚上娜娜生日呀 换一天？": then in the afternoon of it.
  if (party && !dayWord(m.text) && !NO.test(m.text) && clauses(m.text).some((v) => SAYS_HOUR.test(v) && !besides(v))) return { says: 'other', word: isZh(last.text) ? (/^明/.test(last.text) ? '明天' : last.text.match(/下?周五/)[0]) : 'Friday', at: hourIn(m.text), before };
  if (asksElse(m.text) || clauses(m.text).some((v) => dayWord(v) && besides(v) && asks(v) && !OFFERS_DAY.test(v) && !/哪天.{0,4}都/.test(v))) return null; // "周六几点集合呀"
  const parts = clauses(m.text), late = (v) => tooLate(s, 's8', dayWord(v)), named = parts.filter((v) => dayWord(v) && !(here ? late(v) : WEEKEND.test(v)));
  // Elsewhere in the chat only what is short, or says that it suits her: "周五我请大家喝奶茶" is no answer.
  // Nor what only has today or tomorrow in it: "今天好冷". And nowhere a day with something else on it: "周日我要去爬山", "我周日要加班".
  const good = named.filter((v) => !NO.test(aNotA(v)) && !KEPT_FROM.test(aNotA(v)) && !besides(v) && (!/今|明|to(day|night|morrow)/i.test(dayWord(v)) || HOUR_NAMED.test(v) || CAN.test(v) || DAY_OFF.test(v) || MOMENT_ALONE.test(v.trim())) && (here || v.length < (isZh(v) ? 9 : 30) || /可以|有空|方便|\b(works?|free|suits?)\b/i.test(v)));
  const at = (v) => { const rest = parts.slice(parts.indexOf(v)).filter((w) => !besides(w)), on = (w) => daysIn(dayWord(w), weekday()).join(), next = rest.findIndex((w, i) => i && dayWord(w) && on(w) !== on(v)); return hourIn(rest.slice(0, next < 0 ? undefined : next).join(' ')); };
  const wednesday = good.find((v) => /[周期拜]三|\bwed/i.test(v)), isTuesday = (v) => /[周期拜]二|\btue/i.test(v);
  // Sora cannot on Tuesday: of two days it is the other.
  const each = good.flatMap((v) => [...v.matchAll(new RegExp((isZh(v) ? ANY_ZH : ANY_EN).source, 'gi'))].map(([word]) => ({ v, word }))), others = each.filter(({ word }) => !isTuesday(word)), first = others.find(({ v, word }) => freeAt(s, word, at(v), v)) ?? others[0], tuesday = each.length > 0 && !first;
  if (was && !good.length && here && parts.some((v) => HOUR_NAMED.test(v) && !besides(v))) return other(m.text); // the same day at another hour
  const any = here && !dayWord(m.text) && !NO.test(m.text) && !NOT_YET.test(m.text) && (anyDay(m.text) || (!besides(m.text) && (ANY_DAY.test(m.text) || (timed(m.text) && !asks(m.text)))));
  if (wednesday || tuesday || any) { // Sora comes from six on Wednesday
    const hour = wednesday ? at(wednesday) : any ? hourIn(m.text) : '';
    return { says: tuesday || any ? 'tuesday' : 'wednesday', word: wednesday ? dayWord(wednesday) : voice(s, m.senderId, m.text).wednesday, at: parseInt(hour) >= 18 ? hour : '18:00' };
  }
  if (first && !A_WEEKEND.test(first.word)) return { says: 'other', word: first.word, at: at(first.v) };
  const one = oneDay(s, m.text, good.length);
  if (one && (here || CAN.test(parts.find(dayWord)))) return tooLate(s, 's8', one) ? { says: 'late' } : { ask: one };
  if (here && parts.some((v) => late(v) && !besides(v))) return { says: 'late' };
  return here && (named.some((v) => !/今|明|to(day|night|morrow)/i.test(dayWord(v))) || NO.test(m.text) || YES.test(m.text.trim()) || (CAN.test(m.text) && !asks(m.text)) || m.declines) ? { says: 'none' } : null; // and at the card whatever names none
}
const ANY_DAY = /都(行|可以|可(?!能)|有空|成(?!了))|随便|随时|你(看着办|定|安排)|\bany ?(day|time)\b|\bwhenever\b|\bup to you\b/i, anyDay = (text) => ANY_DAY.test(text) && clauses(text).length === 1 && !KEPT_FROM.test(text) && !/[约找]|大家|\bfind\b/i.test(text) && !whenTold(text).when; // and nothing besides
const BREAKS = /[，,。；;！!？?～~…\n]+|\.\s|\bbut\b|(?<!\w) +(?=[㐀-鿿])/, clauses = (text) => text.split(BREAKS).filter((v) => v?.trim());
// "周五晚上火锅吗": it asks for something else on that day than whether the day will do.
// "那我直接说下周三吧" asks nothing: it names the day.
const OFFERS_DAY = new RegExp(`(?:${MOMENT.source})\\s*[吧呗]+\\s*$`, 'i');
const asksElse = (text) => clauses(text).some((v) => dayWord(v) && !OFFERS_DAY.test(v) && (/(吗|么|吧)\s*$/.test(v) || /^\s*[？?]/.test(text.slice(text.indexOf(v) + v.length))) && besides(v));
// When Mia is free, as she told her agent about the stall today: the last day she has not taken back, unless what she has said yes to, or is asked for,
// stands at that very hour, by the cards it has. `until`: where she has to go that day an hour later or more.
function toldBefore(s, { privateTo: me, assist: { agentUid } }) {
  const offset = new Date().getTimezoneOffset(), today = dayAt(offset), back = new Set(), at = (o) => Date.parse(o.due);
  const plans = s.conversations.flatMap((c) => outcomesFor(s, c, agentUid)).filter((o) => o.due && ['proposed', 'agreed'].includes(o.status) && o.required.includes(me)).sort((x, y) => at(x) - at(y));
  for (const m of s.messages.filter((v) => v.assist?.targetId === 's8' && v.assist.agentUid === agentUid && v.privateTo === me && dayAt(offset, Date.parse(v.createdAt)) === today).reverse()) {
    const { when, no } = whenTold(m.text), day = dayWord(when) && dayMeant(when, today), from = timed(when.replace(dayWord(when), '')) ? fromThen(when, offset, Date.now()) : day * DAY + offset * MINUTE;
    if (day && !back.has(weekdayOf(day))) {
      const then = plans.filter((o) => dayAt(offset, at(o)) === day);
      if (!then.some((o) => Math.abs(at(o) - from) < HOUR)) return { when, until: then.find((o) => o.confirmedBy.includes(me) && at(o) > from) };
    }
    for (const d of no) back.add(d);
  }
  return { when: '' };
}
// Ava comes by at a time she is offered, the last of several.
const GOES = new RegExp(`${HALF}?${CLOCK}得走|have to go at (?:half past )?${O_CLOCK}`, 'i');
function comesBy(s, uid, text) {
  const { when } = whenTold(text.replace(/哪[个天]|\bwhich\b/gi, '')), day = dayWord(when), goes = text.match(GOES)?.[0], end = goes && parseInt(hourIn(goes.replace(/得走|have to go at/i, ''))), named = hourIn(when), at = end <= parseInt(named) ? `${end - 1}:00` : named; // before Mia has to go
  const free = day && freeAt(s, day, at, text), L = voice(s, uid, text);
  if (free === null) return L.party(ahead(day, s.friends?.offset));
  const hour = free === at ? at : '10:00'; // on the day of the dinner she has the morning, as she says when she is asked
  return momentIn(`${day} ${hour}`, s.friends?.offset) ? L.comesBy(day, hour) : null;
}
// Whether what is written under a card about a time names another one than stands on it, for what is planned there or, `anyhow`, at all.
function namesOther(card, text, anyhow) {
  const { when } = whenTold(text), [, day, hour, minute] = card.text.match(/^(.+?) (\d+):(\d+)/) ?? [];
  if (!when || !day || (!anyhow && (asksElse(text) || !offers(text, when)))) return false;
  const [word, at] = otherTime(card.text, when), exact = HOUR_IN.test(when) || LATER.test(when), sameDay = daysIn(word, weekday()).join() === daysIn(day, weekday()).join();
  return !sameDay || (exact ? at !== `${hour}:${minute}` : timed(when.replace(dayWord(when), '')) && (parseInt(at) >= 18) !== hour >= 18);
}
// Whether the time in a line is meant for what is planned: it stands there alone, or with nothing but how one offers it, as in typed-yes.js (ownTime).
// "今天好冷啊", "明天给你准信" and "我八点下班" have something else in them.
const NOT_YET = /再(说|看|议|定)|晚一?(点|会)儿?(说|聊|讲|看|回)|给你|告诉|回(你|复)|准信|知道|看看|问问|确认|通知|我.{0,6}晚一?(点|会)儿?[到来]|\b(let you know|tell you|get back|check|ask)\b/i;
function offers(text, when) {
  const part = clauses(text).findLast((v) => { const one = whenTold(v).when; return one && when.includes(one); }) ?? text;
  return !NOT_YET.test(part) && !besides(part);
}
// What is left of a wish once the day, what they do together, whom to ask and how long are out of it: 接我, 半路买水果. Without a word for asking somebody such a line tells of something, "上周日打球打输了"; with one its owner is told that nobody was asked that.
const HOW_LONG = /(半|一|两|三|[1-9]|十五|二十|几)(个半?)?(小时|分钟|钟头)|\b(half an|an|two|three|a couple of|fifteen|twenty|thirty) (hours?|minutes?)\b/gi;
const ASKING = /帮忙|让|一起|一块儿?|一下|一次|一个|约|问(问|一问|下|一下)?|叫上?|喊上?|看看|安排|组个?局?|定[在个下]?|找个?|聚(聚|一聚|会)?|碰个?头?面?|见个?面|大家|他们|她们|你们|咱们|有没有|周末|时间|晚饭|早点|准时|谁(来|去|一起)|[吃喝看玩去来这下个再]|\b(ask|see|check|find|time|arrange|organi[sz]e|set|up|schedule|plan|invite|get|together|everybody|everyone|anyone|anybody|all|let|them|us|whether|works?|got|have|has|there|fancy|a|an|some|something|sometime|week|weekend|night|both|best|rather|like|want|need|suits?|she|he|they|play|go|going|come|over|help|wants|for|look|do|when|out|who|who's|is|in)\b/gi;
const CALLED = /米粒|阿乐|苏苏|小雅|娜娜|方舟|\b(mia|leo|sora|ava|nina|noah)\b/gi;
const more = (text, it, called = CALLED) => clauses(text).some((v) => besides(aNotA(v).replace(called, ' ').replace(/有没有(时间|空)?/g, '').replace(it?.words ?? /$^/, '').replace(LEISURE, '').replace(MOMENT, '').replace(HOW_LONG, '').replace(STRETCH, '').replace(ASKING, '')));
const literal = (v) => v.replace(/[^\p{L}\p{N}\s]/gu, '\\$&');
function calledHere(s, c) {
  const names = c.memberIds.flatMap((uid) => namesIn(s, c)[uid].map(plainName)).sort((x, y) => y.length - x.length).map(literal);
  return `${CALLED.source}|${names.map((v) => (/^\w/.test(v) ? `\\b${v}\\b` : v)).join('|')}`;
}
const leftOf = (s, c, text, it) => (more(text, it, new RegExp(calledHere(s, c), 'gi')) ? text : '');
// What is none of the things that friends do together (DOING) stays as its owner typed it: what is left of the clause with the time once whom, when and how one asks are out of it. 帮我和小雅约周六早上八点半搬箱子 is about 搬箱子.
// Nothing where that tells of something, asks something else, or is for their agent alone: then nobody hears it, and its owner is told (leftOut).
// To come earlier, or in time, is nothing that people do together.
const NO_MATTER = /提前|准时|[早晚迟]一?点儿?[来到走去]|[早迟]到|\b(?:early|earlier|late|later|remind)\b/i;
const ALL_OF_THEM = '大家|他们|她们|你们|[他她](?![们的])|\\b(?:everyone|everybody|them|her|him|us all|all of us|us)\\b';
const IN_FRONT = (who) => new RegExp(`^(?:[\\s，,、：:]+|请(?!假|客)|麻烦你?|拜托|帮我|替我|帮忙(?=.{2})|(?:和|跟|与|同|约上?|叫上?|喊上?|找|拉上?|让|请|邀请?|问一?下|问一?问|问|看看|看下)\\s*(?=${who})|${who}|问一?下|问一?问|看看(?=[能可有要想愿方行])|问(?=[能可有要想愿方行])|约(?!会)一?下?|[找定]?一?个时间|找时间|谁(?:有空|有时间|能|可以|想|要|愿意)+(?=\\s*(?:一起|来|去|跟|和))|找一?天|抽空|定(?=[个在一])|安排(?!好)|组织|有没有(?:空|时间)|有(?:空|时间)[吗没]?|能不能|可不可以|要不要|想不想|愿不愿意|来不来|方不方便|方便|行不行|可以|能(?!量)|打算|准备(?=[去来做])|想(?=[去来跟和约把])|我想|我们|咱们?|要(?=[去来])|一起|一块儿?|先(?!生)|就|也|再|都|过来|来(?!我|米粒|不及)|的时候|左右|`
  + '(?:please|pls|hey|can you|could you|ask|tell|invite|get(?= (?:him|her|them|everyone|everybody))|see if|see whether|check (?:if|whether|with)|find out (?:if|whether)|set up|arrange|organi[sz]e|plan|schedule|meet(?: up)?|with|and|if|whether|to|she|he|they|can|could|would|will|is|are|free|(?:want|wants|like|likes|love|loves) to|(?:help|helps) (?:me|us)(?: to)?|come(?: over| round| by)? (?:and|to)(?! (?:my|our|the|a|his|her|leo|sora|ava)\\b)|(?:find |make )?(?:a |some )?time|for|about|let\'s|let us|we|i\'d|i|together|on|at|in)\\b)', 'iu');
const AT_THE_END = (who) => new RegExp(`(?:[\\s，,。.！!？?、~～]+|[吧呗吗呀啊嘛呢哈哦啦]|行吗|可以吗|好吗|好不好|行不行|怎么样|可不可以|谢谢你?|拜托|(?<=[\\s\\w])(?:\\b(?:please|thanks|thank you|together|on|at|by|in|for|this|next|around|from|with|and)\\b)|(?<=\\b(?:with|and) )(?:${who}))$`, 'iu');
function ownWords(s, c, { text, privateTo }, also) {
  const who = `(?:${calledHere(s, c)}|${ALL_OF_THEM})`, [front, end] = [IN_FRONT(who), AT_THE_END(who)], zh = isZh(text), said = clauses(inWeekdays(meant(s, c, text))).flatMap(apiece);
  const bare = (v) => { let rest = v.replace(MOMENT, ' ').replace(STRETCH, ' ').trim(); for (let was; was !== rest;) { was = rest; rest = rest.replace(front, '').replace(end, '').trim(); } return rest; };
  const at = said.findIndex((v) => v.match(MOMENT) || STRETCH.test(v)), own = bare(said[Math.max(at, 0)] ?? '').replace(/\s{2,}/g, ' ') || (said.length === 2 && /^\s*(?:我们|咱们?|大家)?(?:一起|一块儿?|去|来|想|to\b|for\b|let)/i.test(said[1 - Math.max(at, 0)]) ? bare(said[1 - Math.max(at, 0)]) : '');
  const fits = zh ? /^[\p{L}\p{N} ]{2,16}$/u.test(own) && !/^[不没别的是有]|吗|[了过]$/.test(own) : /^[\p{L}\p{N}' -]{3,40}$/u.test(own) && own.split(' ').length < 8 && !/^(?:is|was|were|do|did|has|had|i'm|my|you)\b/i.test(own);
  return !fits || (doing(own) && doing(own).what !== also) || [KEEP_BACK, PAST, OVER, /时间|有空|^(?:碰|见)(?:个|一)?(?:面|头|下|碰|见)?$|天气|生日|[累困病疼饿]|\b(?:weather|birthday|tired|sick|ill)\b/i, /什么|谁|哪|怎么|多少|几[点号]|提醒/, NO_MATTER].some((words) => words.test(own)) || /^(?:when|what|who|where|how|why|which|whether|if|that|do|instead|come)\b/i.test(own) || asksSomething(own.replace(/几[张个下次本件条页]$/, '')) || confides(text) || OF_THEM.test(own) || (/我/.test(own) && !/(?:陪|帮|送|接|教|给|跟|和|来|去|到)我|我(?:家|这|那)/.test(own)) ? null : { what: byName(own, first(s, privateTo)), words: new RegExp(`先?(?:过?来)?(?:帮我|帮忙)?\\s*(?:help (?:me|us)(?: to)? )?${literal(own)}`, 'i'), evening: false, hour: '15:00' };
}
const aboutWhat = (s, c, goal) => {
  const it = doing(meant(s, c, goal.text)), when = clauses(meant(s, c, goal.text)).find((v) => v.match(MOMENT) || STRETCH.test(v)) ?? '', own = (!it || (it.what === STICKERS && !/看|\bsee/i.test(goal.text)) || (isZh(goal.text) && more(when, it, new RegExp(calledHere(s, c), 'gi')))) && ownWords(s, c, goal, it?.what);
  return own || it;
};
// The time in a wish, what it is about left aside: 周六能不能八点半来搬箱子 is for 周六八点半.
function timeOf(s, c, typed, it) {
  const text = meant(s, c, typed), whole = whenTold(text), rest = it ? whenTold(text.replace(it.words, ' ')) : whole;
  const told = dayWord(rest.when) && (!whole.when || (dayWord(rest.when) === dayWord(whole.when) && rest.when.length > whole.when.length)) ? rest : whole;
  // Eight o'clock on a Saturday or a Sunday is the morning, but for what belongs to the evening; its friends read it so too.
  const early = it && !it.evening && !halfOf(told.when) && daysIn(told.when, weekday()).some((day) => day % 6 === 0) && /^(?:20:|8:)/.test(hourIn(told.when)) && HOUR_IN.test(told.when);
  return early ? { ...told, when: isZh(told.when) ? told.when.replace(new RegExp(CLOCK), (v) => `早上${v}`) : `${told.when} am` } : told;
}
// A wish for a time with something of its owner's own in it: 约小雅搬箱子, 周日下午三点跟阿乐去买灯泡.
const meetsFor = (s, c, goal) => {
  const { text } = goal, it = aboutWhat(s, c, goal), who = `${calledHere(s, c)}|${ALL_OF_THEM}`;
  return Boolean(it) && (dayWord(timeOf(s, c, text, it).when) ? WANTS.test(text) || (INVITES_TO.test(text) && !OVER.test(text) && new RegExp(who, 'iu').test(text)) || new RegExp(`^(?:请|麻烦你?)?(?:帮我|替我)?(?:看看|看下|问|叫|喊|找|让|请|(?:please )?(?:can|could|would|will|see|have))\\s*(?:${who})`, 'iu').test(text) : /约(?!会)|安排(?!好)|\b(arrange|set up|plan|schedule|find (a|some) time)\b/i.test(text));
};
const HAS_DONE = '(?= (?:\\w+ed|been|done|seen|got|made|gone|had|heard|found|bought|brought|written|drawn)\\b)';
const toYou = (text) => text.replace(/[他她](?!们)/g, '你').replace(new RegExp(`\\b(?:if|whether) (?:she|he) has${HAS_DONE}`, 'gi'), 'have you').replace(/(\b(?:when|where|what time|what|how|why|if|whether) )?\b(?:she|he)(?: (\w+)|'s)/gi, (_, asks = '', verb = 'is') => {
  const is = { is: 'are', was: 'were', can: 'can', could: 'could', will: 'will', would: 'would' }[verb], plain = is ?? ({ has: 'have', does: 'do', goes: 'go' }[verb] ?? verb.replace(/(?<=[^s])s$/, ''));
  return !asks ? `you ${plain}` : is ? `${asks}${is} you` : `${asks}do you ${plain}`;
}).replace(/^(?:if|whether) /i, '').replace(/\b(?:her|his)\b/gi, 'your');
// What its owner wants put to the others goes out as they typed it, whatever it is: 问问大家谁有折叠桌, 问问小雅周六能不能来. Without what they want kept back; and nothing where the question itself is to stay theirs, 别说是我问的.
const FROM_ME = /别(?:说|让.{1,3}知道)是?我|匿名|\b(?:don't|do not) (?:say|mention|tell .{1,8}) (?:it's|it is|it was|that i)\b/i;
function putsToThem(s, c, { text: typed, privateTo }) {
  const text = meant(s, c, typed), who = `(?:${calledHere(s, c)}|${ALL_OF_THEM})`, more = `(?:\\s*[和跟、,]\\s*${who})*(?:[他她](?![们的]))?`, { zh, en } = text.trim().match(new RegExp(`^(?:请|麻烦你?)?(?:帮我|帮忙|替我)?去?(?:(?:问一?下|问一?问)(?:\\s*${who}${more})?|问\\s*${who}${more})(?:一下)?[，,：:\\s]*(?<zh>.+)$|^(?:please |can you |could you )?(?:ask(?: ${who}(?:(?:,| and|, and) ${who})*)?|find out(?: from ${who})?)[,:]? (?<en>.+)$`, 'isu'))?.groups ?? {};
  // Who is to say it may stand in the question itself: "if Leo and Sora can do Friday". And what stands behind "if" turns round.
  const { they, verb, rest } = en?.match(new RegExp(`^(?:if|whether) (?<they>any(?:one|body)|some(?:one|body)|every(?:one|body)|they|we|i|${who}(?:(?:,| and|, and) ${who})*) (?<verb>\\w+)(?<rest>.*)$`, 'is'))?.groups ?? {};
  const thing = !they && en?.match(/^(?:if|whether) (?!(?:she|he)\b)(.+?) (is|are|was|were|can|could|will|would|should) (.+)$/is), turned = they ? turnRound(they, verb, rest) : thing && `${thing[2]} ${thing[1]} ${thing[3]}`;
  const puts = turned ? theirWords(s, text, en, privateTo, true, turned, !they || /^(?:any|some|every|they|we$|i$)/i.test(they) ? '' : they)
    : theirWords(s, text, zh ?? en, privateTo, zh || /^(?:if|whether|who|what|when|where|how|why|which|can|could|do|does|did|is|are|will|would|has|have|should)\b/i.test(en));
  return puts && { ...puts, lost: puts.lost || text !== typed };
}
// The same for what they want said: 跟小雅说我晚点到.
function tellsThem(s, c, { text: typed, privateTo }) {
  const text = meant(s, c, typed), who = `(?:${calledHere(s, c)}|${ALL_OF_THEM})`, { zh, en } = text.trim().match(new RegExp(`^(?:请|麻烦你?)?(?:帮我|帮忙|替我)?去?(?:[跟和对给]\\s*${who}(?:说|讲|发|回)|(?:告诉|通知|提醒|转告)\\s*${who})(?:一[声下])?[，,：:\\s]*(?<zh>.+)$|^(?:please )?(?:tell|text|remind|let) ${who} (?:know )?(?:that )?(?<en>.+)$`, 'isu'))?.groups ?? {};
  const told = (zh ?? en ?? '').trim().replace(/[\s，,。.!！?？；;]+$/, '');
  return told && apiece(told).length === 1 && ![confides, (v) => OF_THEM.test(v), (v) => KEEP_BACK.test(v)].some((is) => is(text)) ? theirWords(s, text, zh?.replace(/^我(?!们)/, '') ?? en, en ? null : privateTo, true, undefined, '', true) : null;
}
// "if anyone has a table" asks: does anyone have a table.
function turnRound(they, verb, more) {
  const all = /^(?:any|some|every)/i.test(they), you = all || /^we$/i.test(they) ? they.toLowerCase() : /^i$/i.test(they) ? 'I' : 'you', one = all || /^(?:she|he|her|him)$/i.test(they) || !/ and |,|^they$/i.test(they);
  if (/^(?:can|could|will|would|is|are|was|were|should|may|might)$/i.test(verb) || (/^(?:has|have)$/i.test(verb) && new RegExp(`^${HAS_DONE}`, 'i').test(more))) return `${all ? verb : { is: 'are', was: 'were', has: 'have' }[verb] ?? verb} ${you}${more}`;
  return `${all ? 'does' : 'do'} ${you} ${{ has: 'have', does: 'do', goes: 'go' }[verb] ?? (one ? verb.replace(/(?<=[^s])s$/, '') : verb)}${more}`;
}
// How they are, what they have and what ails them is for their agent alone, whoever it was written for.
const OF_THEM = /医院|看病|手术|体检|检查|生病|病了|感冒|发烧|怀孕|例假|手头|缺钱|没钱|借钱|欠|工资|辞职|被裁|分手|离婚|抑郁|焦虑|心情|不?开心|难过|难受|压力|吵架|生气|烦|\b(?:hospital|doctor|dentist|surgery|sick|ill|pregnant|broke|short of|debt|owe|salary|fired|quit|divorce\w*|break.?up|depress\w*|therap\w*|upset|angry)\b/i;
// What they want asked goes out, and what they say to their agent beside it does not. That hangs on where one thing ends and the next begins, and not on a list of what is private, which nobody can finish. Any sign is
// an end, but inside a number, 8:30 and 3-5, or a word, T-shirt; so is a space before Chinese, a laugh, and a word that gives a reason or turns round: 周六来不来,前男友也去 and "can you come, as it is chemo day" are two.
const SIGN = '[^\\p{L}\\p{N}\\p{M}\\s\'’"“”「」『』《》、（(\\[【@#%$¥&+]', TURNS = '因为|由于|毕竟|不然|否则|其实|反正|而且|并且|免得|省得|主要是|顺便说|不过(?![来去])|但是|可是|所以|万一|既然|虽然';
const TURNS_EN = '(?:because|\'?cause|\'?cos|since|given that|now that|in case|(?:even )?though|although|unless|otherwise|but|(?<!\\ba )while)\\b', SOMEBODY = '(?:my\\b|(?:i|we|you|it|he|she|they|there)(?:\'\\w+)?\\b|(?:[\\w\']+ ){1,3}?(?:is|are|was|were|has|had|will|isn\'t|can\'t|won\'t)\\b)';
const ENDS = new RegExp(`(?<=${SIGN}\\ufe0f?)(?!${SIGN}|\\ufe0f)(?<!(?<=\\p{N})[-–/~～:：.,，](?=\\p{N})|(?<=\\w)[-.](?=\\w))|(?=[（(\\[【])|\\n|(?<=、)(?=我|[^、]{3,}了$)|(?<!\\w)\\s+(?=\\p{sc=Han})|(?<=哈哈|呵呵|嘿嘿|嘻嘻|唉|呜呜)(?![哈呵嘿嘻唉呜])|(?=${TURNS})|\\s(?=${TURNS_EN}|(?:as|and|so) ${SOMEBODY}|as the\\b)`, 'iu');
const apiece = (text) => text.split(ENDS).map((v) => v.trim()).filter((v) => /[\p{L}\p{N}]/u.test(v));
// What stands before the order is for their agent alone as well, 明天法院开庭，约大家周四吃火锅, where the order says by itself what is wanted: 周四晚上吃火锅，约一下大家 and 问问大家行不行 need what stands before them, and a time belongs to it wherever it stands.
const LEADS = new RegExp(`^(?:(?:那就?|对了|顺便(?:说一[句下声])?|另外|请|麻烦你?|拜托|能不能|可不可以|帮我|帮忙|替我|${TURNS}|${TURNS_EN}|(?:and|so|as|please|pls|can you|could you|btw|actually|honestly|anyway|i mean)\\b)[\\s，,]*)*`, 'iu');
const ORDER = new RegExp('^去?(?:问(?!题)(?:一?[下问])?|约(?!了|会|定)(?:一?下)?|[叫喊](?!了|我)上?|让(?!我|人)|告诉|通知|提醒|转告|看[看下]|安排(?![了好])|组织|找(?:一?个时间|时间|(?=大家|[他她阿小苏娜方]))|[跟和对给与](?=.{1,6}?(?:说|讲|约|发|写|回|确认|商量|定))|'
  + '(?:ask|tell|text|remind|find (?:an?|some|out|time)|set up|see (?:if|whether)|check|arrange|plan|schedule|invite|organi[sz]e|let (?!me\\b)|get (?=him|her|them|every)|help me)\\b)', 'iu');
const A_TIME = (v) => !/[\p{L}\p{N}]/u.test(v.replace(MOMENT, '').replace(STRETCH, '').replace(/我|有空|都|可以|行|没事|空着|想|\b(?:on|at|in|the|this|next|for|i|i'm|am|can|free)\b/giu, ''));
function meant(s, c, text) {
  const all = apiece(text), at = all.findIndex((v) => ORDER.test(v.replace(LEADS, ''))), order = all[at]?.replace(LEADS, '') ?? '';
  const says = order.replace(ORDER, '').replace(new RegExp(`${calledHere(s, c)}|${ALL_OF_THEM}|[和跟、]|一[下声]|\\b(?:if|whether|that|it|with|works?)\\b`, 'giu'), ''), whole = says.match(MOMENT) || STRETCH.test(says) || /几点|什么|哪/.test(says) || (isZh(text) ? /\p{L}{4}/u : /\w+\W+\w+/).test(says);
  const from = whole ? at : at - 1;
  return from < 1 ? text : [...all.slice(0, from).filter(A_TIME), from === at ? order : all[from], ...all.slice(from + 1)].join(isZh(text) ? '' : ' ');
}
// And where nothing stands between: of themselves only what the question needs, 陪我, 我家, 我能不能, "what I should bring", and never 我面试没过她来不来.
const OF_ME = /(?<![陪帮送接教给跟和与同来去到等找叫约借还问]|告诉|通知)我(?![们家这那能可该]|要不要|几点|什么|怎么|用不用|需不需要)|(?<!\b(?:what|when|where|how|why|which|who|if|whether|can|could|should|shall|may|do|did|am|will|would|time) )\b(?:i|i'm|i've|i'd|i'll)\b|\bmy (?!(?:place|house|home|flat|birthday|party)\b)/i;
// Of what stands behind 问问小雅 only what asks goes out, and what it needs for that: a time, or what it is about, before it. A reason, and whatever tells of its owner, stays with them (`lost`): 我手头紧, "because I have to see a doctor".
function theirWords(s, text, typed, uid, fits, turned, names = '', told = false) {
  const all = apiece(turned ?? typed ?? ''), ask = (v, i) => (turned && !i) || asks(v.replace(/[，,。.；;]$/, '')) || /还是|^(?:if|whether|who|what|when|where|how|why|which|can|could|do|does|is|are|will|would|should)\b/i.test(v);
  const mine = (v) => /我|\b(?:i|i'm|i've|my|me|we|our)\b/i.test(v), last = all.length === 1 || !all.some(ask) ? 0 : all.findLastIndex(ask), said = all.filter((v, i) => i <= last && (i === last || ask(v, i) || !mine(v)) && !(i > 0 && turned && !ask(v, i)) && !KEEP_BACK.test(v));
  const words = said.join(isZh(text) ? '' : ' ').replace(/[^\p{L}\p{N}\p{M}\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f～~”"’'）)》]+$/u, '');
  return !fits || words.length < 2 || words.length > 120 || FROM_ME.test(text) || confides(words) || OF_THEM.test(words) || (!told && OF_ME.test(words)) ? null : { words: uid ? byName(words, first(s, uid)) : words, to: `${text.slice(0, text.indexOf(typed))}${names}`, lost: all.some((v) => !said.includes(v) && !KEEP_BACK.test(v)) };
}
// What an agent's question offers, a time and what it is for, also where it went out in its owner's own words: 周六能不能八点半来搬箱子 is 周六早上八点半搬箱子.
function offerOf(s, c, m) {
  const from = s.messages.find((v) => v.id === m.goalId), plain = offered(m.text);
  const exact = from && !aboutWhat(s, c, from) && !NO_MATTER.test(from.text) && whenTold(from.text).when, comes = exact && dayWord(exact) && HOUR_IN.test(exact);
  const together = exact || !putsToThem(s, c, from ?? { text: '' }) || doing(from.text) || HOUR_IN.test(from.text) || /一起|一块|[来去陪]|帮(?!我问)|有空|有时间|\b(?:together|come|join|help|free|time)\b/i.test(from.text);
  if (plain || !from || !together || !(comes || meetsFor(s, c, from)) || /要不要|会不会|是不是|用不用|有没有(?!空|时间)|还.{1,8}[吗么不没]\P{L}*$/u.test(from.text.replace(/[要想]不[要想]一起/, ''))) return plain;
  const it = aboutWhat(s, c, from), { when } = timeOf(s, c, from.text, it), L = voice(s, from.privateTo, from.text);
  return when && !A_WEEKEND.test(dayWord(when)) ? `${when}${it ? L.toDo(L.say(it.what)) : ''}` : plain; // of two days it finds out which
}
// What a clause has in it besides the time, whether it will do, and the practice run it is about.
const LEISURE = /有时间|没(什么|啥|有|别的)?安排|闲着?|比较|挺|有?空着?(?![调气间])|一?整天|全天|(下班|[早午晚]?饭)?[以之]?后(?!天)|选|如何|可(?=\P{L}*$)|\bafter (work|class|school|lunch|dinner)\b/giu;
const besides = (clause) => aNotA(clause).replace(/\bi'm\b/gi, 'i').replace(/\bi (have to )?work\b/i, 'busy').replace(/(?<=[一二三四五六日天])(更|比较)?好的?$/, '').replace(LEISURE, '').replace(MOMENT, '').replace(new RegExp(CAN.source, 'gi'), '').replace(/[试摆碰见来过家搞挪推成不呗诶欸哈]|要不|不如|或(者|是)?|和|只有?|一下|一次|阿乐|怎么样|咋样|同一时间|应该|\b(leo|meet|practice|run|push|move|change|shift|really|better|instead|all|me|do|should|probably|or|and|only|so|say|pls|please|honestly|actually|either|yes|yep|yeah|sorry|lol|haha|o+h+|a+h+|aww?|hey)\b/gi, '').replace(AROUND, '');

// What became of a message so far, by the cards that this agent has, when it is asked about once more.
// `not`: a card that waits, and is the one somebody wants otherwise.
const results = (s, c, uid, id, not) => outcomesFor(s, c, uid).filter((o) => o.sourceId === id && (o.status !== 'proposed' || o.wish || o.id === not));

// How someone, or their agent, says things: in the language of what it is about, or else of their app.
function voice(s, uid, about = '') {
  const zh = /\p{L}/u.test(about) ? isZh(about) : (uid === s.currentUserId ? s.settings : s.preferences?.[uid])?.language === 'zh-CN';
  return { ...WORDS[zh ? 'zh' : 'en'], say: (text) => (zh ? ZH[text] ?? text : text) };
}

// A goal about what a person wrote: what the agent asks them, what they say if they are made up, and the result of what they said; or
// what it asks its owner before (`question`).
function matter(s, c, goal) {
  const { targetId, with: person, agentUid, replaces } = goal.assist, line = s.messages.find((m) => m.id === targetId), card = replaces && c.outcomes?.find((o) => o.id === replaces);
  const about = !card || mayRead(s, c, line, agentUid) ? wordsOf(s, line) : card.text; // handed a card alone, it has nothing of the line under it
  const L = voice(s, goal.privateTo, about), me = first(s, goal.privateTo), them = first(s, person), given = goal.text.trim();
  // What its owner says to MAY_I goes on from what they had told it before (`leave`), unless it names a time.
  const at = (id) => s.messages.find((m) => m.id === id), asked = at(goal.replyToId), leave = asked?.answers && !whenTold(given).when;
  // The words its owner gave it at first, behind whatever it asked them since.
  const first_ = (m) => { const mine = at(m?.replyToId), before = at(mine?.replyToId); return before?.answers ? first_(before) : mine?.text ?? ''; }, weekend = asked && isText(asked.text, WHICH_OF_TWO) && dayWord(given);
  // What we do together is in what I said before, "约她周日喝咖啡" and then "三点"; of her own matter it is the stickers.
  const chain = (m) => { const before = at(at(m.replyToId)?.replyToId); return before?.assist ? [...chain(before), before.text] : []; }, plan = [...chain(goal), given].map(doing).findLast(Boolean), what = plan?.what ?? (targetId === 'a5' ? STICKERS : MEETING);
  // To "几点好？" I name the hour, or leave it to the script. She has said yes to the day, so the card is made at once.
  const dayFor = asked && !dayWord(given) && ASKS_HOUR.test(asked.text) && [asked.text, ...chain(goal).toReversed()].map((v) => whenTold(v).when).find(dayWord), hour_ = given.replace(HOUR_ALONE, (_, half, n) => `at ${half ?? ''}${n}`);
  const myHour = dayFor && (HOUR_IN.test(hour_) || halfOf(given) ? hourIn(`${halfOf(given) || halfOf(dayFor)} ${hour_}`) : LEAVES_IT.test(given) ? (halfOf(dayFor) && hourIn(dayFor)) || plan?.hour || '15:00' : '');
  const told = myHour ? L.atHour(dayWord(dayFor), myHour) : (leave ? first_(asked) : weekend ? first_(asked).replace(/[这下]?周末|\b(this|the|next) weekend\b/i, dayWord(given)) : given).replace(/(周末|周[六日])找?个?(?=上午|中午|下午|晚上)/, '$1'), { when, no, two: either } = whenTold(told), two = !card && !myHour && either, meets = findsTime(given), before = results(s, c, agentUid, targetId, replaces).at(-1), open = !when || before?.declinedBy === person; // or the time I gave did not suit them
  if (meets && open && !before && forTime(about)) return { question: { text: L.say(WHICH_DAY) } };
  if (A_WEEKEND.test(dayWord(when))) return { question: { text: L.say(WHICH_OF_TWO), answers: TWO_DAYS.map(L.say) } };
  // More than a yes or a no to whether it may say why: it cannot tell what of it.
  if (leave && !MAY_I.some((v) => isText(given, v)) && !/^(可以|行|好|说吧|别说|不要说|不用说?|不行|yes|ok|sure|no|don't)[^\p{L}\p{N}]*$/iu.test(given)) return { question: { text: L.say(UNCLEAR), answers: MAY_I.map(L.say) } };
  // At the sheet of a card she wrote no time: "我去不了了" it asks her for one, "换个地方" it cannot do, and either way it asks nobody else.
  if (card && given && !meets && !when && before?.declinedBy !== person && !anyDay(given)) return { question: { text: clauses(given).length === 1 && !SOME_DAY.test(given) && (refuses(given) || GOES_NOT.test(given)) ? L.say(WHICH_DAY) : L.notChanged(clip(given)) } };
  if (given && !meets && !when && (before?.status === 'proposed' ? person : before?.declinedBy) !== person) return { question: { text: L.script } };
  // One time that she says yes to: the card has its day and hour, so that her typed yes can count, and what it is about. Where I named none, she does: "行 三点吧".
  const hourOf = plan && !SAYS_HOUR.test(when) ? plan.hour : hourIn(when), spare = dayWord(when) ? freeAsTold(s, agentUid, dayWord(when), hourOf, when) : '';
  if (spare === null || spare === false) return { question: { text: L.say(notThen(spare)) } };
  const named = when && Boolean(momentIn(when, s.friends?.offset)), hour = !named && dayWord(when) ? ([spare, freeAt(s, dayWord(when), hourOf, when)].every((v) => v === hourOf) ? spare : '10:00') : '', full = hour ? L.atHour(HOUR_IN.test(when) ? dayWord(when) : when, hour) : when;
  // What a card is about besides the time in front stays: "周日 18:00 在阿乐家试摆一次".
  const was = targetId !== 'a5' && when && card?.text.match(/^.+? \d{1,2}:\d\d/)?.[0], [to, then_] = was ? otherTime(card.text, when) : [];
  const sure = hour ? both(`sure, at ${spoken(hour, 1)} then`, `行 ${spoken(hour, 0)}吧`) : SURE, agreed = () => timeCard(s, was ? card.text.replace(was, `${to} ${hour || then_}`) : L.about(full, L.say(what)));
  if (myHour) return { card: agreed(), comes };
  const why = !s.friends && no.length > 0 && clauses(told).find((v) => whenTold(v).no.length && besides(v.replace(PLAIN_NO, ''))), says = leave ? Number(isText(given, MAY_I[1]) || /^(可以|行|好|说吧|yes|ok|sure)[^\p{L}\p{N}]*$/iu.test(given)) : -1, day = dayWord(when); // anything else than 可以说 is no leave to
  const only = L.onlyAsks(me, day), then = L.thenOn(hour ? L.atHour(day, hour) : day, says === 1 && ILL.test(why)), again = s.messages.filter((m) => m.goalId === goal.id && m.senderId === agentUid && !m.privateTo).length > 1;
  // Two days that I can go out both, and she takes the first that suits her: "周六下午还是周日，哪天行？"
  const pick = two && (two.find((v) => freeAt(s, dayWord(v), hourIn(v), v)) ?? two[0]);
  if (two && says < 0) return { comes, asks: L.oneOf(me, ...two), says: L.takes(L.atHour(dayWord(pick), freeAt(s, dayWord(pick), hourIn(pick), pick) || '10:00')) };
  return { comes, asks: open ? L.when(me, them) : says === 1 ? L.because(me, why, when) : says === 0 ? only : L.passOn(me, `${was && LATER.test(when) ? L.atHour(to, then_) : when}${plan && ![STICKERS, STALL.what].includes(plan.what) ? L.toDo(L.say(plan.what)) : ''}`), says: open ? FRIDAY : day && freeAt(s, day, hourIn(when), when) === null && partyOf(s).required.includes(person) ? thatNight(s, c, person, about, day) : says >= 0 || again ? then : why ? L.otherDay : sure };
  // What her lines come to, in their order: a card (`card`), what my agent tells me alone (`tells`) or asks her (`asks`), or nothing, and it goes on waiting. No card quotes her back at herself.
  function comes(lines) {
    const said = lines.at(-1), he = ['leo', 'noah'].includes(person);
    if (PARTY.test(said)) return { tells: L.elsewhere(them) };
    if (!myHour && !open && WHY_NOT.test(said) && !daysIn(said, weekday()).some((v) => daysIn(when, weekday()).includes(v))) // she asks back about another day than the one she was asked for
      return why && says < 0 && !again && !KEEP_BACK.test(told) ? { tells: L.mayI(them, daysIn(said, weekday()).length > 0 && dayWord(why), why.trim(), he), answers: MAY_I.map(L.say) } : { asks: only };
    if (!open && !two && (isText(said, sure) || said === then)) return { card: agreed() };
    if (meets && isText(said, FRIDAY)) return { card: timeCard(s, L.say(MEET)) };
    const v = comesTo(L, { them, he, when: open ? '' : two ? L.either(...two) : when }, lines.map((text) => inWeekdays(text)));
    return !v || v.tells ? v : { card: v.own ? timeCard(s, L.about(L.atHour(v.day, v.hour), L.say(what))) : agreed() };
  }
}
// It asked for the hour, and the hour is left to it.
const ASKS_HOUR = /几点(好)?？$|What time\?|what time\. What suits/, LEAVES_IT = /^\P{L}*(都(行|可以)|随便|随意|[你她他]们?定|[看听][你她他]们?的?|无所谓|哪个都行|any(thing| ?time)?|whatever|whenever|you (pick|choose|decide)|up to (you|her|him))\P{L}*[的吧啦呀]?\P{L}*$/iu;
// She has yet to see: it goes on waiting for her.
const PUTS_OFF = /想(一|了)?想|考虑|看(情况|看)|再(说|看|议|定|问)|到时候|不(一定|确定|好说)|可能|也许|问(问|一?下)|确认|\b(maybe|perhaps|not sure|might|depends|let me|let you know|get back)\b/i;
// That a day will not do, and nothing on why.
const PLAIN_NO = /没(空|时间|办?法)|不(太|大)?(行|可以|方便|能|在)|[来去]不了|有事|忙|\b(no|not|can't|cannot|won't work|doesn't work|busy)\b/gi;

// What somebody has answered to a question (`q`, questionBehind in agents.js), as far as the agent that collects it has that.
const answersBy = (s, c, q, uid, agentUid) => (q.answers[uid]?.lines ?? []).filter((m) => mayRead(s, c, m, agentUid));
// What everybody said to a question, in their own words: on top the question as it was asked, then a line for each, with all of their
// answer. In no other list is a line its person's yes (ownLines in typed-yes.js). None where an agent asked each of them something of their
// own: that is no title. `said`: the message each of them is quoted from.
export function quotes(s, c, q, people, agentUid) {
  const { lines } = q;
  if (lines.some((m) => m.senderId.includes('/') && /@\S+\s+[^@\s]/.test(m.text))) return null;
  const L = voice(s, lines[0].senderId, lines[0].text), typed = (uid) => answersBy(s, c, q, uid, agentUid);
  const head = clip(lines.map((m) => (m.senderId.includes('/') ? withoutWhom(m.text) : wordsOf(s, m))).join(' '), 120), line = (uid) => L.row(first(s, uid), clip(typed(uid).map((m) => wordsOf(s, m)).join(' ').replace(/\s+/g, ' '), 120) || L.unsaid);
  return { head, line, text: [head, ...people.map(line)].join('\n'), said: Object.fromEntries(people.map((uid) => [uid, typed(uid).at(-1)?.id]).filter(([, id]) => id)) };
}

// What an answer in somebody's own words says, asked about a plan or for a day: the day and the hour they take, that it will not do (`no`), or null where that is not plain. Every clause of it has to be known: a yes, a
// day or an hour with nothing else in it, what goes with a yes ("几点", "我带蛋糕"), or a no, alone or beside another day that will do ("周日不行 周六可以"). "可以啊 等我发工资" and "yes I saw your message" are none.
const A_YES = /^(?:(?:那天?|哦|噢|啊|哈|嗯)*(?:[都我]?(?:行|可以|有空)|好|嗯|没问题|没意见|没毛病|同意|就这么定|走起|安排|妥|必须|当然|没得说|冲|来|耶|算上?我(?:一个)?|[👌👍🆗✅])[的啊呀嘞滴吧哒了哈哇哦噢呢]*|\P{L}*\b(?:ok(?:ay)?|no (?:objections?|problem)|sure(?: thing)?|yes|yep|yeah|yup|fine(?: (?:by|with) me)?|works(?: for me)?|(?:that |it )?sounds (?:good|great|fun|lovely|perfect)(?: to me)?|deal|perfect|count me in|i'm in|i'd love to|why not|absolutely|definitely|of course|gladly|(?:i'm |i am )?free)\b\P{L}*)+/iu;
const GOES_WITH = /^\P{L}*(?:但是?|不过|只是|就是)?\P{L}*(?:我|i|(?:那|咱们?)?(?:几点|什么时候|(?:在|约|去)?哪(?:里|儿|家|个)?|老地方|你来?(?:定|选|挑)(?:地方|时间)?|听你的?|[你我]请(?!假|问|教|回)[^\s，,。不没别看问吗]{0,8}|不见不散|到时候?|等你|我去|我来|没事|谢谢[你啦]?|(?:啊|哦|哎|等等)*(?:不对|[说打]?错了)|(?:下班|[午晚]饭)[以之]?后)(?:见|去|碰头|集合|[呀啊呢哈吧嘞])*|(?:正|好)?馋(?:死)?[了呢]*|好久没.{1,2}了|我?[要得会想]?[晚迟早]一?点儿?(?:到|走|来|过去)?|哈+|嘿+|嘻+|哇+|where(?: to)?|when|what time|which (?:one|place|café|cafe)|(?:my|your) treat|you (?:pick|choose|decide)|see you(?: there| then| soon)?|can't wait|looking forward(?: to it)?|please|thanks|thank you|sorry|抱歉|不好意思|great|cool|nice|lovely|good|ha(?:ha)+|lol|oh|wow|then|after (?:lunch|work|class)|(?:not too |i have to |i'll be |i might be )?(?:a bit )?(?:late|early|leave early))?\P{L}*$/iu;
// Or an offer with it, "可以 来我家吧", "好 我带蛋糕", "行 你来接我": where, what they bring or book, who fetches whom, with nothing in it that takes it back.
const OFFERS_WITH = /^\P{L}*(?:(?:那|我|你|咱|就|也|再|顺便|顺路|记得|到时候?|开车|来|去)*(?:(?:来|去|到|在|约)?[我你咱]们?家(?:楼下|附近)?(?:见|碰头|坐坐)?|(?:带|买|拿|拎|做|烤|订|捎|叫|喊)(?:上|点|个|些|一?下)?[^\s不没别等看问怕忙了去到吗么?？，,。]{1,7}|把[^\s不没别看问了吗么?？，,。]{1,6}[带拿拎捎][上来着]|[接送][我你](?:一?下|回家)?)[吧呀啊呗哈哦嘞]*|(?!回头|改天|下次|再)[^\s不没别等看问了?？，,。]{1,5}(?:见|碰头|集合)[吧呀啊]*|(?:(?:i'll |i will |let me |i can |can you |you )(?:bring|get|buy|book|make)|bring) (?:(?!\b(?:not|if|unless|but|up|it|day|me)\b)[^,.?!]){2,24}|(?:come to |at )?(?:my|your) place|(?:i can |i'll |can you |you )?pick (?:me|you) up)\P{L}*$/iu;
// A no that is nothing else, with the day out of it: "我得开会", "那天不太行", "sorry, i can't". "好 但别带阿乐" and "sure, if it doesn't rain" are none.
const A_NO = /^\P{L}*(?:(?:但是?|不过|可是|可惜|啊|呃|嗯|唉|哎|抱歉|不好意思|真的?|我|那天|那时候|这天|那|最近|都|也|还|就|恐怕|估计|刚好|正好|已经|又|得|要|在|是|有点)*(?:不(?:太|大)?(?:行|可以|方便|能|在|成|去|来|得空)|没(?:空|时间|办?法|档期)|[去来]不了|来不及|有(?:点|个|些|别的)?(?:事|约|会|课|班|局|安排|演出|考试|比赛)|约(?:了|好了)(?:人|别人)?|加班|出差|开会|上班|上课|值班|补课|补觉|考试|面试|搬家|看病|去医院|(?:去|在)?外地|改天|下次|算了|忙|够呛|悬)[吧了呀啊诶欸呢哦的啦哎唉]*|(?:(?:but|sorry|oh|no|i|i'm|i am|i'll|it|that|really|honestly|actually|just|am|is|be|a|an|at|to|the|got|have|has|day|afraid|on)(?!\p{L})\P{L}*)*(?:can't|cannot|won't|doesn't|not|no|nope|busy|away|out of town|another (?:day|time)|next time|work(?:ing)?|meeting|class|exam|appointment|dentist|doctor|hospital|plans)(?!\p{L})\P{L}*(?:(?:do|make|work|suit|free|possible|really|good|then|that|day|available|for|me|it|on|at|in|all|with|you|sorry|way)(?!\p{L})\P{L}*)*)$/iu;
const WITH_TIME = /^(?:提前|推迟|往[前后]|不过|但是?|可是|只是|那|就|要不|不如|还是|只有|[过以之]后|我|都|也|一?整天|全天|随时|正好|刚好|可以|有空|没(?:问题|意见|事|课)|没(?:什么|啥|别的)?安排|空着|闲着|不忙|在|见|去|来|约|碰头|行|好|合适|方便|比较|更|最|挺|能|是|怎么样|咋样|左右|换|改|到|成|一起|老地方|[的吧呗呢啊呀哦哈啦了吗么嘛诶欸嗯]|(?<!\p{L})(?:i|i'm|i'll|am|is|it|be|we|can|do|does|could|would|should|make|free|works?|fine|good|great|ok|okay|perfect|best|better|for|by|with|me|to|on|in|the|then|how about|what about|let's|say|all day|any ?time|meet|see you|there|suits|please|instead|only|yes|so)(?!\p{L})|[^\p{L}\p{N}])*$/iu;
// Why the hour they were asked for will not do: 六点有点赶, 太早啦, "six is a bit tight". It is no answer by itself, but beside another hour it is the same as 周日不行 周六可以.
const NOT_AT_THAT = new RegExp(`^\\P{L}*(?:那|这|时间|我|感觉|好像|恐怕|怕|可能|估计|${CLOCK}|${HALF}|有一?点儿?|稍微|太|真的?|还是|会|是|就)*(?:(?:早|晚|赶|紧张?|急|来不及|赶不[及上]|到不了|起不来|够呛|悬|还没(?:[起醒]床?|下班|睡醒)|还?在(?:上课|上班|开会|忙|路上|睡觉?))(?:了|啦)?(?:一?点儿?)?[的啊呀诶欸哎哈嘞吧呢了]*)+\\P{L}*$|^\\P{L}*(?:(?:that|this|it|at|${O_CLOCK}|half past|${HALF_EN}|[ap]m|'s|is|might be|would be|will be|a|bit|little|tad|too|quite|rather|pretty|kind of)\\W*)+(?:tight|early|late|soon|rushed|hard)(?: for me)?\\P{L}*$`, 'iu');
const LATER_BY = /^再?晚(半|一)个?小时|^(half )?an hour later/i;
const HOUR_ALONE = new RegExp(`^\\P{L}*(?:(?:could|can|shall) (?:we|you) (?:do|make it|say|try) |make it |how about |what about |maybe |let's say )?(half past )?(${O_CLOCK}(?: thirty)?)(?: (?:then|works|instead|is (?:fine|good|ok)))?\\P{L}*$`, 'iu'); // "sure, three?"
const NEXT = /^(下|next)/i, sameDay = (day, offered) => dayWord(offered ?? '') !== '' && daysIn(day, 0).join() === daysIn(dayWord(offered), 0).join() && (!NEXT.test(day) || NEXT.test(dayWord(offered)));
function accepts(said, offered) {
  const cut = said.replaceAll('’', "'").replace(/(行|好|可以|方便)不(?=\P{L}*$)/u, '$1吗').replace(GOES, '').replace(/@?(米粒|\bmia\b|\bdots\b)|\[[^\]]{1,8}\]/gi, ' ').split(new RegExp(`(${BREAKS.source})`));
  const all = cut.flatMap((part, i) => (i % 2 || !/[\p{L}\p{N}👌👍🆗✅]/u.test(part) ? [] : [{ part: part.trim(), asks: /[?？]/.test(cut[i + 1] ?? '') || /[吗么嘛]\P{L}*$/u.test(part) || aNotA(part) !== part }])).map(({ part, asks }) => {
    const words = aNotA(part).replace(/(?<=^\P{L}*ok)[的啦哒呀哈]+/iu, ''), left = A_NO.test(words) ? words : words.replace(A_YES, ''), yes = left !== words && !asks, rest = left.replace(HOUR_ALONE, (_, half, hour) => `at ${half ?? ''}${hour}`);
    const moments = rest.match(new RegExp(MOMENT.source, 'gi')) ?? [], days = moments.map(dayWord).filter(Boolean), bare = moments.reduce((v, moment) => v.replace(moment, ' '), rest), time = moments.length > 0 && WITH_TIME.test(bare);
    const kind = NOT_AT_THAT.test(words) ? 'hour' : !rest.trim() || GOES_WITH.test(rest) || (!moments.length && OFFERS_WITH.test(rest)) ? 'with' : time ? (days.length && !CAN.test(words) && (asks || /[啊呀]\P{L}*$/u.test(words)) ? 'with' : 'time') : A_NO.test(bare) ? 'no' : days.some((day) => sameDay(day, offered)) ? 'about' : '';
    return { yes, moments, days, kind: kind === 'no' && moments.length && !days.length ? 'hour' : kind }; // 六点来不及 is a no to the hour, and not to the day
  });
  // Of a yes and a no the later one counts, "可以呀 啊不行"; what else is said beside a no, on why or of the day itself, does not matter ("不行 我妈来"), nor beside another day that will do ("周日我搬家 周六可以").
  const nos = all.filter((v) => ['no', 'about'].includes(v.kind)), times = all.filter((v) => v.kind === 'time'), moments = times.flatMap((v) => v.moments), no = all.findLastIndex((v) => v.kind === 'no') > all.findLastIndex((v) => v.yes);
  if (!times.length && no) return { no: true };
  if (all.some((v) => !v.kind || (['about', 'hour'].includes(v.kind) && !times.length)) || (!times.length && !all.some((v) => v.yes))) return null;
  const said_ = times.flatMap((v) => v.days), out = (day) => sameDay(day, offered) || nos.some((v) => v.days.some((no) => sameDay(day, no))), swapped = /[换改]|\binstead\b/i.test(said);
  const day = nos.length || swapped ? said_.find((v) => !out(v)) : said_.find((v) => sameDay(v, offered)) ?? said_[0];
  if (moments.some((v) => LATER.test(v) && !LATER_BY.test(v)) && !moments.some((v) => HOUR_IN.test(v))) return null; // later, and by how much nobody knows
  const by = HOUR_IN.test(offered ?? '') && moments.findLast((v) => LATER_BY.test(v)), at = by && hourIn(offered).split(':').map(Number), shifted = by && at[0] * 60 + at[1] + (/半|half/i.test(by) ? 30 : 60);
  return nos.length && !day ? (nos.some((v) => v.kind === 'no') ? { no: true } : null) : { day, hour: by ? `${Math.floor(shifted / 60)}:${String(shifted % 60).padStart(2, '0')}` : moments.findLast((v) => HOUR_IN.test(v)) ?? moments.findLast((v) => HALF_DAY.test(v)) };
}
// What the lines of the one person come to whom an agent asked whether a time will do (`when`), or which would (none): the day and hour for a card, what it tells its owner alone (`tells`), or null, and it goes on waiting.
// A later line counts over an earlier one, "可以呀" and then "啊不行 我有事"; what is not known beside an answer stands in the chat. An hour that nobody has named stands on no card: it asks its owner for it.
const HALF_DAY = /早上|上午|中午|下午|傍晚|[早晚](?=\P{L}|$)|晚上|\b(?:morning|noon|afternoon|evening|night)\b/iu, halfOf = (text) => text?.match(HALF_DAY)?.[0] ?? '';
const WHAT_TIME_ALONE = /^\P{L}*(?:那|大概|具体)?(?:几点钟?|什么时候)(?:[呀啊呢见去好]|方便|开始|合适)*\P{L}*$|^\P{L}*(?:ok |and )?(?:what time|when)\P{L}*$/iu;
function comesTo(L, { them, he, when = '', mine: my = '' }, lines) {
  let v = null, lost = '';
  for (const said of lines) {
    const next = accepts(said, when);
    if (next?.no) v = next;
    else if (next) v = { day: next.day ?? v?.day, hour: next.hour ?? (next.day && !sameDay(next.day, v?.day ?? when) ? undefined : v?.hour) };
    else if (PUTS_OFF.test(said)) v = { waits: true };
    else if (!v) lost = said;
  }
  if (!v) return lost ? { tells: WHAT_TIME_ALONE.test(lost) ? L.asksTime(them) : L.yours(them) } : null;
  if (v.waits) return null;
  const day = v.day ?? dayWord(when), mine = !v.day || sameDay(v.day, when), hour = [v.hour, when, my].find((w) => HOUR_IN.test(w ?? '')), half = halfOf(v.hour) || halfOf(my) || (mine ? halfOf(when) : '');
  if (v.no || !day) return { tells: v.no && when ? L.notThat(them, when, he) : L.yours(them) };
  return hour ? { day, hour: hourIn(`${half} ${hour}`), own: !mine || Boolean(v.hour && HOUR_IN.test(v.hour)) } : { tells: L.whatTime(them, mine && !v.hour ? when : L.halfDay(day, half)) };
}

// An owner's own question to the group (`q`), or the one their agent put for them, and what they told it besides: what it asks those who have
// yet to write, and what comes of it. A time, where one suits them all. Else a list of what everybody said, or of what it makes of that; or
// the list it had put up before, as its owner wants it now.
function gathering(s, c, goal, q) {
  const text = q.lines.map((m) => m.text).join('\n'), more = goal.text.trim(), L = voice(s, goal.privateTo, text), me = first(s, goal.privateTo), { asked: people, agentUid } = goal.assist;
  const brings = BRINGS.test(text), day = occasion(text, L), when = hourAsked(text), own = q.lines.map((m) => (m.senderId.includes('/') ? bare(m.text) : tidy(m.text, me))).join(L.and);
  const asked = QUESTIONS.find(([words]) => words.test(text))?.[0] === WHEN && whenAsked(c, text), offer = q.lines.length === 1 ? offerOf(s, c, q.lines[0]) : offered(text), from = s.messages.find((v) => v.id === q.lines[0].goalId), it = from ? aboutWhat(s, c, from) : doing(text), what = it?.what ?? MEETING, quoted = quotes(s, c, q, people, agentUid);
  const was = c.outcomes?.find((o) => o.id === goal.assist.replaces), list_ = Boolean(was) && isList(was.text), wants = more ? piecesOf(more, list_, [...people, goal.privateTo].map((uid) => literal(first(s, uid))).join('|')) : [];
  // Words to take out of the list, or to write in, are no time and nothing that its owner brings.
  const rest = list_ ? wants.filter((v) => !v.cut && !v.add).map((v) => v.piece).join('，') : more, { when: time } = whenTold(rest), things = iBring(rest), told = c.outcomes?.find((o) => o.id === goal.assist.outcomeId); // its owner has the list already, and somebody answers late
  const saidBy = (uid) => answersBy(s, c, q, uid, agentUid);
  // Asked of one person alone whether a time will do, or which would: what they answer is a card, or a word to its owner alone, and never a list. After a no it asks about another day, and only what follows that counts.
  const [one] = people.length === 1 && !brings && !was && (asked || offer) ? people : [], again = one && s.messages.findLast((m) => m.conversationId === c.id && m.senderId === agentUid && !m.privateTo && m.replyToId === goal.assist.targetId && offered(m.text));
  const put = (offered(again?.text ?? '') ?? offer ?? '').replace(it ? L.toDo(L.say(it.what)) : '', ''), myHour = LEAVES_IT.test(more) ? L.atHour('', it?.hour ?? '15:00') : time, anew = one && dayWord(time) && !sameDay(time, put) ? L.passOn(me, `${time}${it ? L.toDo(L.say(it.what)) : ''}`) : '';
  const row = (uid) => {
    const said = saidBy(uid), known = brings && BRING[c.id]?.[uid], typed = said.filter((m) => !scriptWrote(m)).map((m) => m.text).join(' ');
    if (known && said.some((m) => isText(m.text, known[0]))) return L.say(known[1]);
    return (typed && clip(brings ? L.thing(typed) : typed, 80)) || (!known && said[0]?.text) || (uid !== goal.privateTo && L.unsaid);
  };
  const inOrder = () => [brings ? L.broughtBy(day, when) : clip(own), ...[...people, goal.privateTo].map((uid) => [uid, row(uid)]).filter(([, v]) => v).map(([uid, v]) => L.row(first(s, uid), v))].join('\n');
  const quotesThem = (list) => list.split('\n')[0] === quoted?.head;
  const filled = (list) => list.split('\n').map((v) => { const uid = people.find((u) => v === L.row(first(s, u), L.unsaid)); return !uid ? v : quotesThem(list) ? quoted.line(uid) : L.row(first(s, uid), row(uid)); }).join('\n');
  // What the one friend whom the list still waits for has told its owner alone comes with 改一下, and with their name before it: 米粒：蜡烛和袋子.
  const theirs = (() => {
    const uid = more && was && people.find((one) => more.startsWith(first(s, one)) && was.text.split('\n').includes(L.row(first(s, one), L.unsaid)));
    if (!uid) return null;
    let rest = more;
    while (rest.startsWith(first(s, uid))) rest = rest.slice(first(s, uid).length).replace(/^[：:，,\s]+/, ''); // and in the words themselves: 米粒：米粒带零食
    const words = L.thing(rest.replace(/^([他她]|s?he\b)?\s*(说|says?\b|said\b)?\s*[：:，,]?\s*/i, '').replace(/^(?=[带拿买])/, '我').replace(/^brings? /i, '')).trim();
    return words ? was.text.replace(L.row(first(s, uid), L.unsaid), () => L.row(first(s, uid), clip(words, 80))) : null;
  })();
  // What the script can do nothing with, piece by piece; where it can do with none, all of it. Only what asks or wants something is spoken of: that 我手头紧 it keeps to itself anyway.
  const within = (v) => list_ && was.text.split('\n').slice(1).some((row) => row.replace(/^[^：:]*[：:]/, '').includes(v)), does = ({ piece, cut, add }) => (cut ? cut.every(within) : Boolean(add || whenTold(piece).when || (list_ && iBring(piece))));
  const left = wants.filter((v) => !does(v)).map((v) => v.piece), lost = theirs || !left.length || (time && left.length === wants.length) ? '' : left.length === wants.length ? more : left.filter((v) => ASKS_MORE.test(v) || asks(v)).join('，');
  const rowOf = (words) => { const uid = [...people, goal.privateTo].find((v) => words.startsWith(first(s, v)) && /^\s*[：:]/.test(words.slice(first(s, v).length))), said = uid && words.slice(first(s, uid).length).replace(/^\s*[：:]\s*/, ''); return uid ? [L.row(first(s, uid), ''), said] : [L.row(L.also, ''), words]; };
  return {
    lost: one && LEAVES_IT.test(more) ? '' : lost, anew,
    said: (list) => (quotesThem(list) ? quoted.said : {}),
    asks: (all) => L.asksAll(me, all, [brings ? L.brings(day, when) : L.toThem(own), time && L.would(time)].filter(Boolean)),
    list() {
      const then = (line) => inStretch(L.say(line), text, s.friends?.offset) ?? L.say(line);
      const allSaid = (says) => !goal.assist.replaces && people.every((uid) => saidBy(uid).some((m) => says(uid).some((v) => isText(m.text, v) || m.text === then(v))));
      if (asked && allSaid((uid) => [asked.says(uid)])) return then(asked.plan).replace(L.say(DINING), L.say(what)).replace(L.say(MEETING), L.say(what));
      if (one) {
        const v = comesTo(L, { them: first(s, one), he: ['leo', 'noah'].includes(one), when: put, mine: myHour }, saidBy(one).filter((m) => m.seq > (again?.seq ?? 0)).map((m) => inWeekdays(m.text)));
        return !v || v.tells ? v : L.tryOut(v.day, v.hour, what);
      }
      // What they wrote since is one answer: the script's yes, or words of their own.
      const accepted = (uid) => accepts(saidBy(uid).map((m) => (isText(m.text, SURE) || isText(m.text, AGREE[uid] ?? SURE) ? 'ok' : m.text)).join('\n'), offer), yes = (uid) => { const v = accepted(uid); return v && !v.no && (!v.day || sameDay(v.day, offer)) ? v : null; };
      if (offer && !goal.assist.replaces && people.every(yes)) {
        const named = people.map((uid) => yes(uid).hour).findLast(Boolean);
        return dayWord(offer) && (it || named || HOUR_IN.test(offer)) ? L.tryOut(dayWord(offer), named ? hourIn(named) : hourFor(offer, it), what) : L.about(offer.replace(it ? L.toDo(L.say(it.what)) : '', ''), L.say(what));
      }
      if (offer && people.length > 1 && allSaid((uid) => [SURE, AGREE[uid], ...(BUSY[uid] ? [BUSY[uid][1]] : [])])) return L.tryOut(L.wednesday, '18:00', what); // what those who cannot offered instead, from six on
      if (told) return !goal.assist.replaces && quotesThem(told.text) ? quoted.text : isList(told.text) ? filled(told.text) : told.text; // or a second line of theirs were missing in it
      if (theirs) return filled(theirs);
      if (list_) {
        // What I bring that nobody had is a row more, and the others' words stay as they are; else it goes over to me.
        const theirs_ = things?.some((v) => was.text.split('\n').slice(1).some((row) => !row.startsWith(L.row(me, '')) && row.includes(v))), base = things && !theirs_ && !time ? writtenIn(L, filled(was.text), L.row(me, ''), things.join(L.and)) : changed(L, quotesThem(was.text) && (things || time) ? inOrder() : filled(was.text), me, things, time);
        return wants.filter(does).reduce((text, { cut = [], add }) => (add ? writtenIn(L, text, ...rowOf(add)) : cut.reduce(takenOut, text)), base);
      }
      if (from && !was && people.length === 1 && !brings && !asked && !offer) return saidBy(people[0]).length ? { heard: true } : null; // what one person answers stands in the chat, and is all there is to it
      if (was) return time ? L.tryOut(...otherTime(was.text, time), was.text.match(/^.+? \d+:\d\d,?\s*(.+)$/s)?.[1] ?? what) : was.text;
      return quoted?.text ?? inOrder();
    },
  };
}
// Which of the guide's four steps are done already, in whatever way: followed once more they would not end in what they say.
export function stepsDone(s) {
  const chat = (id) => s.conversations.find((c) => c.id === id), results = (id) => chat(id)?.outcomes ?? [], from = s.messages.find((m) => m.id === 'a5')?.seq;
  const listed = (id, owner) => results(id).some((o) => ownerOf(s, o.proposedBy) === owner && isList(o.text) && (!o.heldFor || !o.unsaid?.length)); // everybody is in it, or it has gone out
  return [results('chat-stall').some((o) => o.sourceId === 's8' && !['proposed', 'declined'].includes(o.status)), listed('chat-stall', 'mia'),
    results('chat-ava').length > 0 || s.messages.some((m) => m.conversationId === 'chat-ava' && m.senderId === 'mia' && m.seq > from), listed('chat-ski', 'ava')];
}
const isList = (text) => text.includes('\n');

// "I'll bring the table": it goes from whoever had it to my row. Anything else I want of the list is a row of its own.
// Out of my words come only the things themselves, and an hour (whenTold).
const MINE = /^那?(.+?)[就还是也]*(?:[由归]?我[来去]?[带拿管出搬借买]|[由归]我)[吧了]?[。.！!]?$|^那?我[来去再也]?[带拿管出搬借买](.+?)[吧了]?[。.！!]?$|^(?:i'll|i will|i can|let me) (?:bring|take|get|do) (?:the |my |an? |some )?(.+?)[.!]?$/i;
function iBring(words) {
  const found = words.replaceAll('’', "'").split(PARTS).map((v) => v.trim().match(MINE)?.slice(1).find(Boolean)).filter(Boolean);
  const things = found.join('、').split(/、|和|, | and /).filter((v) => v.length < 20 && !/我|\b(i|i'm|me|my|because|so)\b/i.test(v) && !KEPT_FROM.test(v));
  return found.length && things.length ? things : null;
}
// What its owner wants, piece by piece, words in quotation marks kept whole; of a list what is to come out of it (`cut`) and what is to stand in it as well (`add`): 把“好嘞”去掉，再加上 米粒：桌布.
const CUT = /^(?:请|麻烦)?(?:把|将)?(.+?)都?(?:去掉|删掉|删了|删除|去了|拿掉|划掉|不要了)$|^(?:去掉|删掉|删除|拿掉|划掉)(.+)$|^(?:please )?(?:remove|delete|drop|take out) (.+)$/i;
const ASKS_MORE = /问|谁|[把加添补改换删写]|去掉|\b(ask|who|add|remove|delete|drop|change|replace|write|take out)\b/i;
// A row may be put in many ways: 加上我带白桌布, 还有小雅带饮料, 把白桌布也写上. `who`: what those in the list are called, for a pattern; whatever one of them brings goes into their row.
const PLEASE = /^(?:请|麻烦你?|帮我|帮忙|给我|别忘了|记得|don't forget(?: that| to)?\s|please\s|oh\s)*/i;
const PUT_IN = /^(?:再|还|也|另外|然后|顺便|对了|and |also )*(?:(?:还有|以及|外加|加上|添上|补上|写上|记上|算上|[加添补记写]一?(?:下|[个条行句项笔])|[加写添](?=\s|[我“])|add(?! me)|put down|write down|note)(?:[：:\s]+|(?=\P{L}|\p{sc=Han}))(?:that )?|(?:put|add|count) me(?: down| in)?(?: for | with |: ?)|put (?=.+ on (?:the|my|our) list))/iu;
const PUT_BEHIND = /^(?:把|将)?(.+?)(?: on (?:the|my|our) list(?: too| as well)?|[也都再]*(?:加上|添上|补上|写上|记上|算上|(?:加|写|放|填|补)(?:进去?|到?(?:清单|列表|单子)(?:里|上)?去?))[吧呗啊呀]?)$/iu, ONLY_PUT = /^[也都再]*(?:加上|添上|补上|写上|记上|算上|[加写记]一?下)[吧呀哦]*$/, I_DO = /^(?:由|就)?我(?:这边|自己)?(?:来|去|可以|会|能)*(?:带|拿|出|买|准备|负责)?[吧呀啊的]*$/;
const BRINGS_IT = '(?:带上?|拿上?|买|借|搬|出(?!发|门)|准备|负责|管|背|扛)', WITH_IT = '(?:这边|这儿|那边|自己|家里?|来|去|再|也|还|会|可以|能|要|想|就|打算|得|多|都|到时候?)*';
function rowIn(words, who, put) {
  const zh = words.match(new RegExp(`^(${who}|我)(?:${WITH_IT}${BRINGS_IT}(?:了|着|一下)?|${WITH_IT}有|\\s*[：:]|${put ? '\\s' : '[：:]'})\\s*([^\\s吧呀啊].*?)[吧呀啊的。！!]*$`, 'u')), behind = words.match(new RegExp(`^(.+?)(?:就|还是|也|都|由|归)*(${who}|我)(?:${WITH_IT}${BRINGS_IT}|来)[吧呀啊的。！!]*$`, 'u'));
  const en = words.replaceAll('’', "'").match(new RegExp(`^(${who}|i)(?:'ll|'m|'ve| will| can| am| is)? (?:also )?(?:bring(?:ing|s)?|tak(?:e|es|ing)|get(?:ting|s)?|got|have|has) (?:the |my |an? |some )?(.+?)[.!]*$`, 'i'));
  const [name, thing] = zh ? [zh[1], zh[2]] : behind ? [behind[2], behind[1]] : en ? [en[1], en[2]] : [];
  const bare = thing?.replace(/^(?:一?点儿?|一?些)(?=.)/, '').replace(/ (?:too|as well)$/i, '');
  return bare && !asks(bare) ? { name: /^(我|i)$/i.test(name) ? '' : name, thing: bare } : null;
}
function piecesOf(words, ofList, who = '$^') {
  const kept = [], back = (v) => v.replace(/\u0001(\d+)\u0001/g, (all, i) => kept[i]);
  const parts = words.replace(/[“"「『]([^”"」』]+)[”"」』]/g, (all, v) => `\u0001${kept.push(v) - 1}\u0001`).split(/[，,。；;！!\n]+|\.\s|\band (?=(?:add|remove|delete|take)\b)/i).map((v) => v.trim().replace(ofList ? PLEASE : /^$/, '')).filter((v) => v && !(ofList && ONLY_PUT.test(v)));
  // "加上我，带白桌布" and "把白桌布也加上，我带" are one wish each.
  const whole = !ofList ? parts : parts.reduce((all, v) => { const last = all.at(-1) ?? ''; return /(?:^|上|有)我$/.test(last) && new RegExp(`^${WITH_IT}${BRINGS_IT}`, 'u').test(v) ? [...all.slice(0, -1), last + v] : I_DO.test(v) && PUT_BEHIND.test(last) ? [...all.slice(0, -1), `我带${last.match(PUT_BEHIND)[1]}`] : [...all, v]; }, []);
  return whole.map((v) => {
    const cut = ofList && v.match(CUT)?.slice(1).find(Boolean), quoted = cut ? [...cut.matchAll(/\u0001(\d+)\u0001/g)].map(([, i]) => kept[i]) : [];
    if (cut) return { piece: back(v), cut: quoted.length ? quoted : cut.split(/和|跟|、|\band\b/).map((w) => w.trim()).filter(Boolean) };
    const put = ofList && (v.match(PUT_IN) ? v.replace(PUT_IN, (m) => (/^(?:put|add|count) me\b/i.test(m) ? "I'll bring " : '')).replace(PUT_BEHIND, '$1') : v.match(PUT_BEHIND)?.[1]), row = ofList && !iBring(put || v) && rowIn((put || v).trim().replace(/^(?:再|还|也|另外|然后|顺便|对了|and |also )+/i, ''), who, Boolean(put));
    // What I bring myself is taken from whoever had it (iBring); what one of the others does, or nobody in particular, is a row, or the end of one.
    if (row) return row.name ? { piece: back(v), add: back(`${row.name}：${row.thing}`) } : { piece: back(/\p{sc=Han}/u.test(row.thing) ? `我带${row.thing}` : `I'll bring ${row.thing}`) };
    return { piece: back(put && iBring(put) ? put : v), ...(put && !iBring(put) && { add: back(put).trim() }) };
  });
}
// Out of every row but the title, with what parted them from the rest; a row with nothing left in it goes.
const takenOut = (text, words) => text.split('\n').map((row, i) => (!i ? row : row.split(words).reduce((left, right) => {
  const [, before, parts] = left.match(/^(.*?)([\s、，,]*)$/), after = right.replace(/^[\s、，,]+/, '');
  return before + (/[：:]$/.test(before) || (after && !/^[.。!！?？]/.test(after)) ? parts : '') + after;
}))).filter((row) => !/[：:]\s*$/.test(row)).join('\n');
function writtenIn(L, text, row, words) {
  const rows = text.split('\n'), i = rows.findIndex((v) => v.startsWith(row));
  if (i < 0) return [...rows, row + words].join('\n');
  return rows.map((v, at) => (at !== i || v.includes(words) ? v : v === row + L.unsaid ? row + words : `${v}${L.and}${words}`)).join('\n');
}
function changed(L, text, me, things, time) {
  if (time) return [changed(L, text, me, things), L.row(L.also, time)].join('\n');
  if (!things) return text;
  const mine = L.row(me, ''), [title, ...rows] = text.split('\n');
  const without = (row, thing) => { const v = thing.replace(/\W/g, '\\$&'); return row.replace(new RegExp(`(?<=[：:、,，] ?)${v}(?:[、，]|, |$)|(?:、|, )${v}(?=[、，]|, |$)`, 'i'), ''); };
  const others = rows.filter((row) => !row.startsWith(mine)).map((row) => things.reduce(without, row)).filter((row) => !/[：:]\s*$/.test(row));
  return [title, ...others, [...rows.filter((row) => row.startsWith(mine)), ...(rows.some((row) => row.startsWith(mine)) ? things : [mine + things.join(L.and)])].join(L.and)].join('\n');
}


// A talk: what each agent says, whose writes the result, and which. About the stall that is the agent that asked, else that of whoever wanted the talk.
// `lost`: whoever wanted it named no time, or one that comes only with the stall (`why`), so there is nothing to say for them.
function scriptOf(s, c, n, turns) {
  const topic = s.messages.find((m) => m.id === n.topicId), starter = n.parties.find((uid) => ownerOf(s, uid) === n.startedBy);
  // The scene is about Tuesday and Wednesday. An agent nobody wrote lines for may name other days, or somebody comes back to it: then the
  // others agree, and that agent writes the result.
  const own = s.friends && n.parties.find((uid) => !s.agents.find((a) => a.uid === uid).demo);
  const named = s.friends ? daysIn(turns.find((m) => m.senderId === starter)?.text ?? '', weekday(s.friends.offset)) : [];
  const had = (uid) => results(s, c, uid, 's8'), scene = n.topicId === 's8' && (!s.friends || (!had(starter).length && (!named.length || named.some((day) => day === 2 || day === 3))));
  const last = scene && had(starter).at(-1)?.text, ends = scene ? topic.senderId : own || starter;
  const words = s.messages.findLast((m) => m.assist?.negotiationId === n.id && m.privateTo === n.startedBy)?.text ?? '', any = anyDay(words);
  // Sora cannot on Tuesday and comes from six on Wednesday. So the result is the scene's own where Tuesday is the one day given, unless it is Wednesday that will not do.
  const { when, no } = whenTold(words), later = LATER.test(when), day = daysIn(when, weekday(s.friends?.offset)).join(), tuesday = day === '2' && !no.includes(3), sorasOwn = tuesday || day === '3';
  const about = topic ? wordsOf(s, topic) : n.subject ?? '', L = voice(s, n.startedBy, about), late = scene && !s.friends && tooLate(s, 's8', when);
  const other = scene && when && (last || dayWord(when)) && otherTime(last, when), at = other && freeAsTold(s, starter, other[0], other[1], words), party = other && !at;
  return {
    ends, lost: ((words || scene) && !when && !any) || late || party ? starter : null, why: late ? L.say(beforeIt(s.stallDay)) : party && L.say(notThen(at)),
    line({ uid, ownerUid }, spoke) {
      const me = first(s, uid);
      if (spoke) return L.goAhead(me);
      if (uid === starter && words) return any ? L.anyDay(me) : !later ? L.suits(me, when) : at && !had(ends).length ? L.suits(me, L.atHour(...other)) : L.later(me, when); // of a card that Leo put up himself his agent knows no hour
      if (scene) return L.say((ownerUid === 'leo' ? had(uid).length && !tuesday : (last || when) && !sorasOwn) ? STALL.again[ownerUid] : STALL.says[ownerUid]);
      const then = whenTold(about).when; // what it is about names a time
      return uid === starter && !turns.length ? L.fine(me, n.parties.filter((v) => v !== uid).map((v) => first(s, v)), then) : L.fineToo(me, then);
    },
    result(said) {
      if (scene) return timeCard(s, !when || tuesday || (day === '3' && parseInt(hourIn(when)) < 18) ? L.tryOut(undefined, '18:00') : L.tryOut(other[0], at));
      const by = said.findLast((m) => m.senderId !== starter);
      if (when) return timeCard(s, L.about(dayWord(when) && HOUR_IN.test(when) ? L.atHour(dayWord(when), hourIn(when)) : when, L.say(doing(about)?.what ?? MEETING))); // both are to nod to it, and nobody to their own words
      return { text: scriptWrote(by) ? L.asItIs(clip(about, 140)) : L.settled(first(s, by.senderId), clip(by.text, 140), clip(about)) };
    },
  };
}

// What scripted agents say with a name in it, and what they tell their owner.
const on = (day) => day && (/(?<!to)day$/i.test(day) ? ` on ${day}` : ` ${day}`);
// "for a hot pot", and with words of its owner's own "to move boxes".
const toDo = (what) => (/^[a-z]/.test(what) && !/ together$|^(?:an?|the|some|his|her|our)\b|^\w+ing\b/.test(what) ? ` to ${what}` : ` for ${what.replace(/ together$/, '')}`);
const WORDS = {
  en: { party: () => "that's Nina's birthday. another day?", busyThen: () => "I can't that evening. another day?", elsewhere: (them) => `${them} has something on that evening. Which other day are you free?`, notThat: (them, when) => `${them} can't do ${when}. Which other day?`, either: (a, b) => `${a} or ${b}`, oneOf: (me, a, b) => `Asking for ${me}: ${a} or ${b}, which one suits you?`, takes: (when) => `${when} then`, whatTime: (them, when) => `${them} can do ${when}. What time?`, asksTime: (them) => `${them} asks what time. What suits you?`, halfDay: (day, half) => `${day}${half && ` ${half}`}`, yours: (them) => `${them} has answered. It is your turn.`, atHour: (when, at) => `${dayWord(when)} at ${at === '12:00' ? 12 : parseInt(at) % 12}${at.endsWith('30') ? ':30' : ''} ${parseInt(at) < 12 ? 'am' : 'pm'}`,
    when: (me, them, then, what) => `Asking for ${me}: when ${then ? `${then} ` : ''}would suit you${what ? toDo(what) : ''}, ${them}?`, toDo, passOn: (me, words) => `Asking for ${me}: ${words}, would that work?`, about: (words, what) => `${words[0].toUpperCase()}${words.slice(1)}${what ? `, ${what}` : ''}`,
    because: (me, why, when) => `${me} says: “${why.trim()}.” Would ${when} work?`, onlyAsks: (me, day) => `Just asking about ${day}. For anything else, ask ${me}.`, mayI: (them, day, why, he) => (day ? `${them} asks why not ${day}. May I tell ${he ? 'him' : 'her'}?` : `${them} asks if another day works. May I tell ${he ? 'him' : 'her'} “${why}”?`),
    otherDay: 'no other day?', thenOn: (day, worried) => `${worried ? 'oh, everything ok? ' : 'ok, '}${day} then`,
    suits: (me, when) => `${me} is free ${when}.`, anyDay: (me) => `${me} is free on any day.`, free: (when) => `sure! I'm free ${when || '(which day?)'}`, freeUntil: (when, at) => `yes! free ${when.replace(/\b(after|from) /, 'at ')}, have to go at ${spoken(at, 1)}`,
    freeThen: (when) => `sure! I'm free ${when}. ${HOUR_IN.test(when) ? 'does that work for you?' : 'what time suits you?'}`,
    whichEvening: (week) => `which evening${week ? ` ${week}` : ''} would suit you for dinner?`, whenFree: 'when are you free?', ask: '?',
    comesBy: (day, at) => `${day[0].toUpperCase()}${day.slice(1)} at ${spoken(at, 1)}. I'll bring them over`, would: (when) => `would ${when} work`, later: (me, when) => `${me} would like it ${when}. Would that work?`,
    asksAll: (me, all, what) => `Asking for ${me}: ${all} ${what.join('? ')}?`, toThem: (words) => words.replace(/^(?!I\b)[A-Z](?=[a-z])/, (v) => v.toLowerCase()), brings: (day, when) => `what are you bringing${on(day)}${{ leave: ', and when do we leave', there: ', and when will you be there' }[when] ?? ''}`,
    broughtBy: (day, when) => `Who brings what${on(day)}${when ? ', and when' : ''}`, row: (name, words) => `${name}: ${words}`, and: ', ', unsaid: 'not said yet', also: 'Also',
    thing: (words) => words.replace(/^(ok(ay)?,? )?(i'll|i can|i will|i have|i've got) (bring |take |get )?(the |my |an? )?/i, ''),
    tryOut: (day = 'Wednesday', at, what = STALL.what) => `${day[0].toUpperCase()}${day.slice(1)} ${at}, ${what}`, wednesday: 'Wednesday',
    puts: (me, words, all) => `Asking for ${me}: ${words}${words.includes('?') ? '' : '?'}${all && ` ${all}`}`, tells: (me, words, all) => `${me} says: ${words}${all && ` ${all}`}`,
    whoBrings: (me, day, when, all) => `Asking for ${me}: who brings what${on(day)}${{ leave: ', and when do we leave', there: ', and when can you be there' }[when] ?? ''}?${all && ` ${all}`}`,
    whenAll: (me, all, then, what, some) => `Asking for ${me}: which day ${then ? `${then} ` : ''}suits you${some ? '' : ' all'}${what ? toDo(what) : ''}? ${all}`,
    evening: (me, them, all, then, what) => `Asking for ${me}: which evening ${then ? `${then} ` : ''}${them ? `would suit you for ${what.replace(/ together$/, '')}, ${them}?${all}` : `suits you all for ${what.replace(/ together$/, '')}? ${all}`}`,
    settled: (them, said, about) => `${them}: "${said}" (about "${about}")`, away: (me) => `${me} is not here right now, and will answer later.`,
    fine: (me, others, then) => (then ? `${me} is free then. What about ${others.join(' and ')}?` : `That works for ${me}. Does it for ${others.join(' and ')}?`), fineToo: (me, then) => (then ? `${me} is free then too.` : `It works for ${me} too.`), asItIs: (about) => `As suggested: "${about}"`,
    goAhead: (me) => `Nothing more from ${me}'s side. Everybody can be asked to confirm it.`,
    itsAi: (name) => `${name}'s AI`, news: (n, who) => `${n} new from ${who.join(', ').replace(/, (?=[^,]+$)/, ' and ')}.`, nothingNew: 'Nothing new here.', waits: (who) => `Waiting for your answer: ${who.join(' and ')}.`, calm: 'Nothing there needs an answer.',
    agreed: (list) => `Agreed: ${list.join('; ')}.`, open: (list) => `Still waiting for a yes: ${list.join('; ')}.`, openLists: (list) => `Still waiting for replies: ${list.join('; ')}`, none: 'Nothing has been agreed through me yet. Other cards I cannot see.', gone: 'That message is gone.',
    cannotSee: 'I cannot see what you write to each other, only what you give me.',
    wait: 'let me check, back in a bit', ok: 'haha ok', question: (who) => `${who} is asking something and waits for an answer.`, remark: (who) => `Just something ${who} said. Nothing to answer.`,
    already: (plan) => `This is agreed already: ${plan}.`, calledOff: (plan) => `You called this off: ${plan}. So I asked nobody.`, shutOut: (who, agent) => `You told ${who}'s ${agent} to leave you alone, so I cannot talk to it.`,
    script: "I can't do this one.",
    notHere: (who) => `${who} is not in this chat.`,
    leftOut: (words) => `Not all of this was asked: “${words}”`, notAsked: (words) => `This was not asked: "${words}"`, notChanged: (words) => `This did not go into the list: "${words}"`,
    noWords: "I can't translate this one." },
  zh: { elsewhere: (them) => `${them}那晚有事，想换一天。你还有哪天有空？`, notThat: (them, when, he) => `${them}${when}不行。换哪天问${he ? '他' : '她'}？`, either: (a, b) => `${a}和${b}`, oneOf: (me, a, b) => `帮${me}问一下：${a}还是${b}，哪天行？`, takes: (when) => `${when}吧`, whatTime: (them, when) => `${them}${when}可以。几点好？`, asksTime: (them) => `${them}问几点。你想几点？`, halfDay: (day, half) => `${day}${half}`, yours: (them) => `${them}回了。你来回吧。`, busyThen: (day) => `${/明/.test(day) ? '明晚' : `${dayWord(day)}晚上`}我有事 换一天？`, party: (day) => `${/明/.test(day) ? '明晚' : `${dayWord(day)}晚上`}娜娜生日呀 换一天？`, atHour: (when, at) => `${when}${/[早午晚]/.test(when) ? '' : parseInt(at) < 12 ? '上午' : at === '12:00' ? '中午' : parseInt(at) < 18 ? '下午' : '晚上'}${spoken(at, 0)}`,
    when: (me, them, then = '', what = '') => `帮${me}问一下：${them}${then}什么时候方便？${what || ''}`, toDo: (what) => what, passOn: (me, words) => `帮${me}问一下：${words}，行吗？`, about: (words, what) => `${words}${what ? `，${what}` : ''}`,
    because: (me, why, when) => `${me}${why.trim().replace(/^我|(?<=[一二三四五六日天午晚])我/, '').replaceAll('我', '她')}。${when}行吗？`, onlyAsks: (me, day) => `先只问${day}，别的得问${me}。`, mayI: (them, day, why, he) => (day ? `${them}问${day}为什么不行，能说吗？` : `${them}问别的天行不行。能告诉${he ? '他' : '她'}“${why}”吗？`),
    otherDay: '别的天不行吗', thenOn: (day, worried) => `${worried ? '没事吧？' : '行 '}那就${day}`,
    suits: (me, when) => `${me}${when}有空。`, anyDay: (me) => `${me}哪天都有空。`, free: (when) => `好呀 我${when || '（哪天？）'}有空`, freeUntil: (when, at) => `好呀 我${when.replace(/(以|之)?后$/, '')}有空 ${spoken(at, 0)}得走`,
    freeThen: (when) => `可以呀 我${when}有空 ${HOUR_IN.test(when) ? '你行吗？' : '你几点方便？'}`,
    whichEvening: (week, what) => `${week ?? ''}哪天晚上有空？一起${what}`, whenFree: '你哪天有空？', ask: '？', comesBy: (day, at) => `${day}${spoken(at, 0)}吧 我带过去`, would: (when) => `${when}行吗`, later: (me, when) => `${me}想${when}，行吗？`,
    asksAll: (me, all, what) => `帮${me}问一下：${all} ${what.join('？')}？`, toThem: (words) => words.replace(/^(大家|你们|各位)都?/, ''), brings: (day, when) => `${day}带什么${{ leave: '、几点出发', there: '、几点到' }[when] ?? ''}`,
    broughtBy: (day, when) => `${day || '谁'}带什么${{ leave: '、几点出发', there: '、几点到' }[when] ?? ''}`, row: (name, words) => `${name}：${words}`, and: '、', unsaid: '还没说', also: '另外', thing: (words) => words.replace(/^那?我[也来再去能]*(可以)?[带拿出买借有]?/, '').replace(/我[来去]?[带拿][吧了]?[。！!]?$/, '') || words,
    tryOut: (day = '周三', at, what = STALL.what) => `${day} ${at} ${ZH[what] ?? what}`, wednesday: '周三',
    puts: (me, words, all) => `帮${me}问一下：${words}${words.includes('？') ? ' ' : '？'}${all}`.trim(), tells: (me, words, all) => `帮${me}说一声：${words}${all && ` ${all}`}`,
    whoBrings: (me, day, when, all) => `帮${me}问一下：${day}谁带什么${{ leave: '、几点出发', there: '、几点能到' }[when] ?? ''}？${all}`,
    whenAll: (me, all, then, what, some) => `帮${me}问一下：${some ? '你们' : '大家'}${then}哪天有空？${what ? `${what} ` : ''}${all}`, evening: (me, them, all, then, what) => `帮${me}问一下：${them || '大家'}${then}哪天晚上有空？${what.replace('吃饭', '吃个饭')}${all && ` ${all.trim()}`}`,
    settled: (them, said, about) => `${them}说“${said}”（关于“${about}”）`, away: (me) => `${me}现在不在，看到了会回。`,
    fine: (me, others, then) => (then ? `${me}那时候有空。${others.join('、')}呢？` : `${me}可以。${others.join('、')}也行吗？`), fineToo: (me, then) => `${me}${then ? '那时候也有空' : '也行'}。`, asItIs: (about) => `就按这个来：“${about}”`,
    goAhead: (me) => `${me}这边没别的了，放上来等大家点头吧。`,
    itsAi: (name) => `${name}的 AI`, news: (n, who) => `${who.join('、')}${/ AI$/.test(who.at(-1)) ? ' ' : ''}发了 ${n} 条。`, nothingNew: '没有新消息。', waits: (who) => `${who.join('、')}在等你回。`, calm: '没有要你回的。',
    agreed: (list) => `说好了：${list.join('；')}。`, open: (list) => `还等点头：${list.join('；')}。`, openLists: (list) => `还等人回：${list.join('；')}`, none: '经我手的还没有说好的，别的卡片我看不到。', gone: '那条消息不在了。',
    cannotSee: '你们聊的我看不到，只看得到你交给我的。',
    wait: '我看一下 晚点回你', ok: '哈哈 好', question: (who) => `${who}在问一件事，等人回。`, remark: (who) => `${who}随口一说，不用回。`,
    already: (plan) => `这件已经说好了：${plan}。`, calledOff: (plan) => `这件说过不约了：${plan}。所以我没去问。`, shutOut: (who, agent) => `你不让${who}的 ${agent} 找你了，我没法跟它商量。`,
    script: '这件我办不了。',
    notHere: (who) => `${who}不在这个聊天里。`,
    leftOut: (words) => `这句没问全：“${words}”`, notAsked: (words) => `这句没问：“${words}”`, notChanged: (words) => `这句没写进去：“${words}”`,
    noWords: '这句我翻不了。' },
};

// What a goal asks for, by the words the message box offers; anything else about what someone wrote is settled with them.
const GOALS = [['translate', /translat|翻译/i], ['explain', /\bmean|explain|意思|解释/i], ['draft', /draft|\breply|起草|草拟|回复|怎么回/i]];
const NEWS = /catch|miss|\bnew|happen|summar|going on|跟上|错过|讲讲|新消息|发生|总结|说了什么/i;
// In words that point at a message, where none came with them.
const POINTS = /怎么回|[什啥]么?意思|^翻译[一下这那句条段个]*\P{L}*$|\breply\b|\b(this|that|it) mean|^translate( (this|that|it))?\P{L}*$/iu;
const kindOf = ({ text, assist: { since, targetId, alone, with: person } }) => ((targetId && GOALS.find(([, words]) => words.test(text))?.[0]) || (person ? 'settle' : !alone && BRINGS.test(text) ? 'brings' : since != null || NEWS.test(text) ? 'catchup' : !alone && (findsTime(text) || setsTime(text)) ? 'time' : 'ask'));

// What its owner would write there themselves, for them to send (`ownerSends`): made of their own words, without whom to tell it and what they ask
// to be kept back. A day nobody has named it asks for, or leaves open. Null where the script has nothing to make of them.
const TELL = '(?:一下|一声)?[，,：:\\s]*', KEEP_BACK = /别(说|告诉|提|让)|不(要|用)(说|告诉|提)|\b(don'?t|do not) (tell|say|mention|let)\b/i;
function inTheirWords(s, c, goal, m) {
  const L = voice(s, goal.privateTo, goal.text), { when } = whenTold(goal.text), names = ['她', '他', 'her', 'him', ...c.memberIds.filter((uid) => uid !== goal.privateTo).flatMap((uid) => [actor(s, uid).displayName, first(s, uid)])].map((v) => v.replace(/[^\p{L}\p{N}]/gu, '\\$&')).join('|');
  if (m?.id === 'a5' && dayWord(when)) return ahead(L.freeThen(when), s.friends?.offset);
  const said = goal.text.split(/(?<=[，,。；;！!？?\n])/).filter((v) => !KEEP_BACK.test(v)).join('').trim().replace(/[，,；;]$/, '');
  // In front of it stands what their agent is to do: that goes, 帮我和米粒约, 问问小雅, "ask Ava if". What is left is theirs to her, and never the order itself.
  const her = `(?:${names})`, message = `(?:给${her}?(?:写|发|编)(?:一?[句条段个])?(?:消息|微信|话)?|(?:写|编|发)(?:一?[句条段个])?(?:消息|微信|话)?给${her}?)`, asks_ = `(?<asks>(?:[跟和与同]\\s*${her}(?:约|定|商量)|约上?|问一?下|问一?问|问|叫上?|喊上?|找|看看|看下|邀请?)(?:一?下)?(?:\\s*${her})?(?:\\s*[和跟、]\\s*${her})*)`, tells = `(?:[跟和对给]${her}?[说讲回]|告诉${her}?|回复?${her}?|(?<keep>提醒)${her}|让${her}|说)`;
  const lead = said.match(new RegExp(`^(?:请|麻烦你?)?(?:帮我|帮忙|替我)?(?:${message}[，,：:\\s]*(?:${asks_.replace('<asks>', '<asked>')}|${tells.replace('<keep>', '<kept>')})?|${asks_}|${tells})${TELL}|^(?:please )?(?:(?<en>(?:ask|invite|see|check|find out)(?: ${her})?(?: (?=if|whether|when|what|where|how|who)| about | to | for | )|(?:arrange|plan|set up|organi[sz]e|schedule) )|(?:tell|text|write to|say to) ${her}(?: that)?[,: ]+|(?<minds>remind) ${her} (?:to )?)`, 'i')), { en, minds, keep = lead?.groups.kept, asks: asksZh = lead?.groups.asked } = lead?.groups ?? {};
  const thanks = said.match(new RegExp(`^(?:帮我|替我)?(谢谢|恭喜|祝贺|祝)${her}(.*)$`)); // 替我谢谢小雅
  if (!lead && thanks) return `${thanks[1]}你${thanks[2]}`;
  const left_ = said.slice(lead?.[0].length ?? 0).replace(/的(?:消息|微信|话)$/, ''), rest = en ? toYou(left_).replace(new RegExp(` with (?:${names})\\b`, 'i'), '') : lead && isZh(left_) ? toYou(left_) : left_, [week] = rest.match(/^(这|下)周|^最近/) ?? [''];
  // What speaks of her is for her agent, and no line to her.
  if (!lead && (/^(?:请|麻烦|帮我|替我|帮忙|please\b|can you\b|could you\b)/i.test(rest) || new RegExp(her, 'i').test(rest))) return null;
  if (doing(rest)?.evening && !when) return L.whichEvening(week || /\bthis week\b/i.exec(rest)?.[0], rest.slice(week.length));
  if (!rest) return findsTime(goal.text) || /约/.test(asksZh ?? '') ? L.whenFree : null;
  return lead || when ? `${keep ? '记得' : minds ? 'remember to ' : ''}${rest}${(asksZh || en || !lead) && !/[\p{P}\p{S}]$/u.test(rest) ? L.ask : ''}` : null;
}

// A scripted agent's answer to its owner alone: local rules, so the flow can be tried without a real assistant. It cites only messages
// that exist; they show as chips under the note, so it does not quote them again.
export function demoNote(s, c, goal) {
  const owner = goal.privateTo, { targetId, since, upTo = Infinity, agentUid: uid = `${owner}/dots` } = goal.assist;
  const L = voice(s, owner, goal.text), who = (list) => [...new Set(list.map((m) => first(s, m.senderId)))], wrote = (list) => [...new Set(list.map((m) => (m.senderId.includes('/') ? L.itsAi(first(s, m.senderId)) : first(s, m.senderId))))];
  // As any agent it has of the chat what it was given, and nothing else.
  const shared = s.messages.filter((m) => saidIn(c)(m) && mayRead(s, c, m, uid)).sort((x, y) => x.seq - y.seq);
  const kind = kindOf(goal), m = shared.find((v) => v.id === targetId), told = (v) => v && TOLD[kind]?.[v.id];
  const all = outcomesFor(s, c, uid), texts = (status) => all.filter((o) => o.status === status && !isList(o.text)).map((o) => o.text); // of a list nobody says that it is agreed
  const lists = all.filter((o) => o.status === 'proposed' && isList(o.text) && !o.heldFor).map((o) => o.text.split('\n')[0]);
  const settled = [texts('proposed').length && L.open(texts('proposed')), lists.length && L.openLists(lists), texts('agreed').length && L.agreed(texts('agreed'))].filter(Boolean);

  const helps = m && ['a5', 's8'].includes(m.id) && (kind === 'draft' || (goal.assist.ownerSends && findsTime(goal.text))), theirs = !helps && goal.assist.ownerSends && ['ask', 'time'].includes(kind) && inTheirWords(s, c, goal, m);
  if (theirs) return { text: theirs, draft: true, ...(m && { cites: [m.id] }) };
  if (helps) {
    const { when, until } = toldBefore(s, goal), V = voice(s, owner, when || goal.text), then = until && new Date(until.due), hour = until && `${then.getHours()}:${String(then.getMinutes()).padStart(2, '0')}`;
    return { text: ahead(until ? V.freeUntil(when, hour) : V.free(when), s.friends?.offset), cites: [m.id], draft: true };
  }
  if (!m && (kind === 'catchup' ? since == null : !targetId && POINTS.test(goal.text))) return { text: L.cannotSee };
  if (kind === 'catchup') {
    const news = since == null ? [m] : shared.filter((v) => v.seq > since && v.seq <= upTo && ownerOf(s, v.senderId) !== owner), last = news.at(-1), from = FROM[last?.id];
    if (told(last) && !all.some((o) => o.sourceId === last.id) && (!from || news.some((v) => v.id === from))) return { text: L.say(told(last)), cites: [last.id] };
    // Whoever has its owner's answer, or their yes to what came of it, waits no more, whether it was given that or not.
    const done = (v) => s.messages.some((x) => x.conversationId === c.id && ownerOf(s, x.senderId) === owner && !x.privateTo && !x.deleted && x.seq > v.seq) || c.outcomes?.some((o) => o.sourceId === v.id && !o.heldFor && o.confirmedBy.includes(owner));
    const waiting = news.filter((v) => (v.mentions?.includes(owner) || asks(v.text)) && !done(v));
    if (!news.length) return { text: L.nothingNew };
    return { text: [L.news(news.length, wrote(news)), waiting.length ? L.waits(who(waiting)) : L.calm, ...settled].join('\n'), cites: [...new Set([...waiting.slice(-3), last].map((v) => v.id))] };
  }
  if (kind === 'ask' && /agree|decid|plan|open|confirm|说好|约定|定了|决定|计划|确认/i.test(goal.text)) return { text: settled.join('\n') || L.none, cites: [...new Set(all.map((o) => o.sourceId))].filter((id) => shared.some((v) => v.id === id)) };
  if (['ask', 'time'].includes(kind) && tooLate(s, targetId, whenTold(goal.text).when)) return { text: L.say(beforeIt(s.stallDay)) };
  // The practice run has been settled already, or called off, or I have shut its agent out: that is why dots cannot do it, and not its script.
  if (['ask', 'time'].includes(kind) && c.id === 'chat-stall' && (findsTime(goal.text) || clauses(goal.text).some((v) => whenTold(v).when && !besides(v)))) {
    const run = all.findLast((o) => o.sourceId === 's8' && ['agreed', 'cancelled'].includes(o.status)), muse = s.agents.find((a) => a.uid === 'leo/muse');
    if (run) return { text: run.status === 'agreed' ? L.already(run.text) : L.calledOff(run.text) };
    if (keptAway(s, owner, muse?.uid)) return { text: L.shutOut(first(s, muse.ownerUid), actor(s, muse.uid).displayName) };
  }
  if (['ask', 'time'].includes(kind)) return { text: m && forTime(m.text) && (!goal.text || findsTime(goal.text) || whenTold(goal.text).no.length) ? L.say(WHICH_DAY) : L.script };
  if (!m) return { text: L.gone };
  if (told(m)) return { text: L.say(told(m)), cites: [m.id] };
  if (kind === 'draft') return { text: asks(m.text) ? L.wait : L.ok, cites: [m.id], draft: true };
  if (kind === 'explain') return { text: (asks(m.text) ? L.question : L.remark)(first(s, m.senderId)), cites: [m.id] };
  const other = ZH[m.text] ?? Object.keys(ZH).find((en) => ZH[en] === m.text);
  return { text: other ? wordsOf(s, { ...m, text: other }) : L.noWords, cites: [m.id] };
}
