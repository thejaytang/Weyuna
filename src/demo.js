// The demo: six friends and their chats in English and Chinese, and what the made-up ones and the scripted agents do. They act on what
// happens in the chats and through the same functions as anyone else; the one thing the app grants them is that a made-up person
// lets a talk between agents start at once (requestTalk in store.js).
import { initials } from './store.js';
import { accessible, actor, agentSend, concludeNegotiation, gave, outcomesFor, ownerOf, ownersOf, turnIn } from './agents.js';
import { firstName, withNames } from '../public/chat-view.js';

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
    openAgents: ['mia/dots', 'leo/muse', 'sora/duet'], unread: 1, mentions: 1, preferences: { ava: { ...UNMARKED, unread: 1 } } },
  { id: 'chat-ava', type: 'direct', title: 'Ava', memberIds: ['mia', 'ava'], openAgents: ['mia/dots'], unread: 2 },
  { id: 'chat-nina', type: 'direct', title: 'Nina', memberIds: ['mia', 'nina'], preferences: { nina: { ...UNMARKED, unread: 1 } } },
  { id: 'chat-leo', type: 'direct', title: 'Leo', memberIds: ['mia', 'leo'], openAgents: ['mia/dots', 'leo/muse'], unread: 2, reads: { mia: 3, leo: 6 } },
  { id: 'chat-birthday', type: 'group', title: both("Nina's birthday (shh)", '娜娜生日（嘘）'), memberIds: ['mia', 'noah', 'leo', 'sora', 'ava'], color: '#e1a74b' },
  { id: 'chat-ski', type: 'group', title: both('Ski weekend', '周末滑雪'), memberIds: ['ava', 'leo', 'sora', 'mia'], color: '#7665d8', muted: true,
    preferences: { ava: { ...UNMARKED, unread: 3 } } }, // so that the agent she connects has something to do for her at once
];

// Chat, ID, who wrote it, how many minutes ago (`night`: since the last 23:41 at which Mia slept), the text, and what else the
// message has. People leave out full stops; an agent writes whole sentences, names its person and never says "I".
// What belongs together lies less than five minutes apart: from there on the chat puts the time between two lines.
const MESSAGES = [
  ['chat-stall', 's1', 'leo', 1560, both('we got the stall!! number 12, right by the entrance', '摊位批下来了！！12 号 靠门口'), { reactions: [{ emoji: '🎉', userIds: ['sora', 'mia', 'ava'] }] }],
  ['chat-stall', 's2', 'sora', 1558, both('aaaah yes', '啊啊啊太好了')],
  ['chat-stall', 's3', 'ava', 1555, both("oh no, my stickers aren't done", '完了 我贴纸还没画完')],
  ['chat-stall', 's4', 'mia', 1553, both('I have a tablecloth, the white one', '桌布我有 白的那块')],
  ['chat-stall', 's5', 'sora', 310, both('30 of them. burnt a finger', '30 个 手都烫了'), photo('candles', 55682)],
  ['chat-stall', 's6', 'leo', 307, both('can we even sell that many haha', '卖得完吗哈哈哈')],
  ['chat-stall', 's7', 'sora', 306, both("if not, they're all yours", '卖不完你包圆')],
  ['chat-stall', 's8', 'leo/muse', 20, both('Leo would like to try the stall out once before Saturday, with @mia and @sora. An hour will do. Which day suits you?', '阿乐想在周六出摊前，和 @mia @sora 先试摆一次，一小时就够。哪天方便？'), { mentions: ['mia', 'sora'] }],

  ['chat-ava', 'a1', 'ava', 2950, both("where's that bakery you told me about", '你说的那家面包店在哪')],
  ['chat-ava', 'a2', 'mia', 2946, both('right by the metro exit, big tree in front', '地铁口出来右转 门口有棵大树')],
  ['chat-ava', 'a3', 'ava', 2860, both('got some. so good I could cry 😭', '买到了 好吃哭了😭'), { reactions: [{ emoji: '❤', userIds: ['mia'] }] }],
  ['chat-ava', 'a4', 'ava', 41, both('the stickers are done!', '贴纸画好了！'), photo('sticker', 102183)],
  ['chat-ava', 'a5', 'ava', 40, both('want to show you in person, half an hour is enough. when are you free this week?', '想当面给你看 半小时就行 这周哪天有空？')],

  ['chat-nina', 'n1', 'nina', 190, both('are you doing anything Friday night', '周五晚上你有事吗')],
  ['chat-nina', 'n2', 'mia', 186, both('why?', '怎么啦')],
  ['chat-nina', 'n3', 'nina', 185, both("nothing. you're all being weird lately 😏", '没事 就觉得你们最近怪怪的😏')],
  ['chat-nina', 'n4', 'mia', 183, both('who, us? 😂', '哪有😂')],

  ['chat-leo', 'l1', 'leo', 4400, both('can I borrow your big suitcase on Saturday? for all the stuff', '周六能借下你那个大箱子吗 装货用')],
  ['chat-leo', 'l2', 'mia', 4397, both('sure, one wheel is crooked', '行 有个轮子是歪的')],
  ['chat-leo', 'l3', 'leo', 4396, both('as long as it rolls', '能滚就行')],
  ['chat-leo', 'l4', 'leo', (night) => night, both("is the price list done? I'd start on the layout", '价目表写好了吗 我想先排版'), { delivery: { 'mia/dots': 'delegation_candidate' } }],
  ['chat-leo', 'l5', 'mia/dots', (night) => night - 0.4, both('Mia has written it. Only the candles are missing, Sora still has to name a price.', '米粒写好了，只差蜡烛的价钱，要等苏苏定。'), { replyToId: 'l4' }],
  ['chat-leo', 'l6', 'leo', (night) => night - 2, both("ok I'll do the rest first. night", '好 那我先排别的 晚安')],

  ['chat-birthday', 'b1', 'noah', 3010, both("Nina's birthday is on Friday, you all remember right", '娜娜周五生日 都记得吧')],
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
  ['chat-ski', 'k4', 'leo', 4600, both("cabin's booked! there's a fireplace 🔥", '木屋订好了！有壁炉🔥')],
  ['chat-ski', 'k5', 'mia', 4597, both("I'll bring the thermos", '保温杯我带')],
  ['chat-ski', 'k6', 'sora', 4596, both("I'll bring my appetite", '我带嘴'), { reactions: [{ emoji: '😂', userIds: ['leo', 'mia'] }] }],
];
const HOT_POT = both('Friday 19:00, hot pot at the usual place. Leo books, Ava brings the cake', '周五 19:00 老地方火锅，阿乐订位，小雅带蛋糕');

const agent = (ownerUid, name, more) => ({ uid: `${ownerUid}/${name}`, ownerUid, name, demo: true, revoked: false, ...more });

// The state a new server starts with.
export function seed() {
  const now = Date.now(), slept = new Date(), ago = (minutes) => new Date(now - minutes * 60_000).toISOString();
  slept.setHours(23, 41, 0, 0);
  while (now - slept < 6 * 3_600_000) slept.setDate(slept.getDate() - 1);
  const night = (now - slept) / 60_000, party = CHATS.find((c) => c.id === 'chat-birthday').memberIds;
  return {
    version: 1, currentUserId: 'mia', updatedAt: ago(0),
    users: PEOPLE.map(([id, name, color, bio]) => ({ id, name, username: id, bio, avatar: initials(name), picture: `${PHOTOS}${id}.jpg`, color, ...(id !== 'mia' && { demo: true }) })),
    // Muse asks without being asked, so it has the tier that allows that.
    agents: [agent('mia', 'dots'), agent('leo', 'muse', { tier: 'speak' }), agent('sora', 'duet')],
    delegates: { mia: 'mia/dots' }, // it may answer while she is away, as it did in the night (l5)
    conversations: CHATS.map((c) => ({ ...UNMARKED, ...structuredClone(c), ...(c.type === 'group' && { avatar: initials(c.title) }),
      ...(c.openAgents && { agentReads: Object.fromEntries(c.openAgents.map((uid) => [uid, [[1, MESSAGES.filter(([id]) => id === c.id).length]]])) }),
      // Noah put this up by hand, and everyone said yes. It stands under the last thing that belongs to it, the cake.
      ...(c.id === 'chat-birthday' && { outcomes: [{ id: 'o-birthday', kind: 'plan', text: HOT_POT, sourceId: 'b5', proposedBy: 'noah', required: [...party], confirmedBy: [...party],
        confirmedAt: Object.fromEntries(party.map((uid) => [uid, ago(2960)])), status: 'agreed', at: ago(2985), agreedAt: ago(2960) }] }) })),
    messages: MESSAGES.map(([conversationId, id, senderId, when, text, more]) => ({ id, conversationId, senderId, text, createdAt: ago(typeof when === 'function' ? when(night) : when),
      ...structuredClone(more), ...(id === 's8' && { demoGoal: STALL.goal }) })),
    settings: { theme: 'system', sound: true, demoReplies: true, agentTalks: '10m' },
    calls: [],
  };
}

// Whoever opens the demo in Chinese finds it in Chinese, names too: every text that is still word for word the demo's, while what
// people wrote themselves stays. shortcut: one way; reset it from an English window to go back.
export async function speakChinese(store) {
  const s = store.state;
  let any = false;
  const translate = (list = [], ...keys) => {
    for (const v of list) for (const k of keys) if (Object.hasOwn(ZH, v[k])) { v[k] = ZH[v[k]]; any = true; }
  };
  translate(s.users, 'name', 'bio');
  translate(s.messages.filter((m) => !m.clientMessageId || scriptWrote(m)), 'text', 'demoGoal');
  translate(s.conversations, 'title');
  for (const c of s.conversations) { translate(c.negotiations, 'summary'); translate(c.outcomes, 'text'); }
  if (!any) return;
  for (const u of s.users) { store.preferences(u.id).language = 'zh-CN'; u.avatar = initials(u.name); }
  for (const c of s.conversations) if (c.avatar) c.avatar = initials(c.title);
  await store.persist();
  store.emit('demo.reset');
}

// The first scene: a goal about s8, on which three agents find a time, Sora's joining a moment after Mia's. `goal` stands in the message
// box already. Once there is a result HOUR_LATER stands there, and with that it comes back an hour later.
const HOUR_LATER = both('An hour later?', '晚一小时行吗？');
const STALL = { goal: both('Tuesday evening or Wednesday after five', '周二晚上或周三五点后'), joins: 'sora/duet',
  says: { mia: both('Mia is free on Tuesday evening, or on Wednesday after five.', '米粒周二晚上，或者周三五点以后有空。'),
    sora: both('Tuesday is no good for Sora. Wednesday from six is.', '苏苏周二不行，周三六点以后可以。'),
    leo: both("Leo says Wednesday at six is fine, and you are welcome at Leo's: the living room is big enough.", '阿乐说周三六点可以，来家里也行，客厅摆得下。') },
  again: { sora: both('That works for Sora.', '苏苏可以。'), leo: both("That works for Leo too, still at Leo's.", '阿乐也行，还是来阿乐家。') },
  results: [18, 19, 20, 21].map((h) => both(`Wednesday ${h}:00, trying the stall out at Leo's`, `周三 ${h}:00 在阿乐家试摆一次`)) };
// The second: Mia answers a5 herself, with the sentence dots thought of. Ava takes one of its two times, and anything else as it comes.
const STICKERS = { times: /周[四五]|[三十]点|1[05][:：]00|thursday|friday|\bthree\b|\bten\b/i, says: both("Friday at ten. I'll bring them over", '周五十点吧 我带过去') };

// What an agent tells its person alone about these messages; to catch up, for as long as they are the last. The times in a draft it knows from here:
const CALENDAR = both('The times are from your calendar.', '时间是从你日历上看的。');
const TOLD = {
  catchup: {
    s8: both('You have the stall: number 12, by the entrance. Sora has made 30 candles, Ava is on the stickers. Leo wants to try it out before Saturday and waits for your day.',
      '摊位批下来了，12 号，靠门口。苏苏做了 30 个蜡烛，小雅在画贴纸。阿乐想在周六前试摆一次，在等你说哪天。'),
    l6: both('Last night Leo asked about the price list, and got an answer for you: only the candles are missing. Leo goes on with the rest. Nothing is waiting for you.',
      '昨晚阿乐问价目表，已经替你答了：只差蜡烛的价钱。阿乐先排别的，没有事在等你。'),
    k6: both('The cabin is booked, and it has a fireplace. Mia brings a thermos, Sora only an appetite. Nothing is waiting for you.',
      '木屋订好了，有壁炉。米粒带保温杯，苏苏只带嘴。没有事在等你。') },
  draft: { a5: both('yes! thursday at three or friday at ten, which is better for you', '好呀 周四下午三点或者周五上午十点 你哪个方便'),
    s8: both('Wednesday evening works. where?', '周三晚上可以 在哪摆？') },
  explain: { s7: both('Sora is joking: whatever is left over, Leo has to buy.', '苏苏在开玩笑：蜡烛卖剩下的，都归阿乐买。') },
};
// What a friend writes back, in turn, to something no scene knows; and to an agent that asks.
const CHAT = [both('haha', '哈哈哈'), both('ok!', '好呀'), both('really?', '真的吗'), both('sure', '行'), both('out right now, talk later', '在外面 晚点说')];
const SURE = both('sure!', '行呀'), FRIDAY = both('Friday morning works', '周五上午可以');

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
  let typing = false, turns = 0;
  const answer = (c, uid, m, text) => {
    const s = store.state, seconds = 3 + m.text.length % 6;
    const free = () => !m.deleted && Date.now() - (byHand.get(`${uid} ${c.id}`) ?? 0) > 5_000 &&
      !s.messages.some((v) => v.conversationId === c.id && v.seq > m.seq && [uid, m.senderId].includes(v.senderId) && !v.privateTo && !v.negotiationId);
    later(seconds - 2, async () => {
      if (!free()) return;
      await as(uid, () => store.updateConversation(c.id, { read: true }));
      typing = true;
      try { as(uid, () => store.typing(c.id)); } finally { typing = false; }
    });
    later(seconds, () => free() && as(uid, () => store.sendMessage(c.id, { text: voice(s, uid, m.text).say(text ?? CHAT[turns++ % CHAT.length]), clientMessageId: `demo:${m.id}` })));
  };

  // Something was written in a chat, and the others read it, except friends whose app somebody has open. An agent that asked about its
  // owner's goal proposes what it was told, an absent owner's agent takes up a question, and of the friends whoever was meant answers.
  const heard = (c, m) => {
    const s = store.state, goals = store.handOffsOf(null, c), agents = s.agents.filter((a) => a.demo && accessible(c, a));
    if (off(ownerOf(s, m.senderId))) return;
    const friends = c.memberIds.filter((uid) => uid !== m.senderId && store.madeUp(uid));
    later(1, () => { for (const a of agents) gave(store, a, s.messages.filter((v) => v.conversationId === c.id)); }, `${c.id} is read`);
    friends.forEach((uid, i) => later(4 + 3 * i, () => !store.connections.get(uid) && as(uid, () => store.updateConversation(c.id, { read: true })), `${c.id} is read by ${uid}`));
    for (const a of agents) {
      const goal = goals.findLast((v) => v.assist.agentUid === a.uid && v.assist.with === m.senderId), why = m.delivery?.[a.uid];
      if (goal && why === 'mentioned' && m.text) {
        later(2, () => !goal.assist.ended && scripted(a.uid) && store.proposeOutcome(c.id, { kind: 'plan', text: matter(s, c, goal).result(m.text), sourceId: goal.assist.targetId }, a));
      } else if (why === 'delegation_candidate' && asks(m.text)) {
        later(2, () => scripted(a.uid) && agentSend(store, a, c, { text: voice(s, a.ownerUid, m.text).away(first(s, a.ownerUid)), replyToId: m.id, clientMessageId: `demo:${m.id}` }));
      }
    }
    if (store.played || (scriptWrote(m) && !m.senderId.includes('/'))) return; // `played`: someone else speaks for the friends (PAGE/cast.js)
    // An agent, scripted or not, is answered what it asks about a goal, and nothing else.
    const goal = goals.find((v) => v.assist.agentUid === m.senderId && (m.replyToId === v.assist.targetId || m.mentions.includes(v.assist.with)));
    if (goal && store.madeUp(goal.assist.with)) return answer(c, goal.assist.with, m, matter(s, c, goal).says);
    if (m.senderId.includes('/')) return;
    const before = s.messages.filter((v) => v.conversationId === c.id && v.seq < m.seq && !v.privateTo && !v.negotiationId);
    const called = [...m.mentions, before.find((v) => v.id === m.replyToId)?.senderId].filter(Boolean).map((uid) => ownerOf(s, uid));
    const one = called.length ? friends.find((uid) => called.includes(uid)) : before.findLast((v) => friends.includes(v.senderId))?.senderId ?? friends[0];
    if (one) answer(c, one, m, before.at(-1)?.id === 'a5' ? (STICKERS.times.test(m.text) ? STICKERS.says : SURE) : undefined);
  };

  // An owner gave their agent a goal: it answers them in private, or asks whoever wrote the message.
  const asked = (c, m) => {
    if (off(m.senderId) || m.assist.negotiationId) return; // in a talk it speaks when its turn comes
    later(2, () => {
      const s = store.state, { agentUid, targetId, with: person, ended } = m.assist, a = scripted(agentUid);
      if (!a || ended || m.deleted) return;
      return agentSend(store, a, c, kindOf(m) === 'settle' ? { text: matter(s, c, m).asks, replyToId: targetId, mentions: [person], clientMessageId: `demo:${m.id}:${results(c, targetId).length}` }
        : { ...demoNote(s, c, m), replyToId: m.id, clientMessageId: `demo:${m.id}` });
    });
  };

  // Made-up people say yes to what they are asked, one after the other.
  const confirm = (c, id) => {
    const s = store.state, o = c.outcomes?.find((v) => v.id === id);
    if (o?.status !== 'proposed' || o.required.some(off)) return;
    if (o.sourceId === 's8') s.messages.find((m) => m.id === 's8').demoGoal = voice(s, s.currentUserId).say(HOUR_LATER); // for when it does not suit; saved with the first yes
    o.required.filter((uid) => store.madeUp(uid)).forEach((uid, i) => {
      const waits = () => o.status === 'proposed' && !o.confirmedBy.includes(uid);
      if (waits()) later(2 + 3 * i, () => waits() && as(uid, () => store.respondOutcome(c.id, o.id, { action: 'confirm' })), `${o.id} ${uid}`);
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
    const script = scriptOf(s, c, n), last = n.parties.every(spoke) && scripted(script.ends);
    if (last) return { a: last, conclude: { kind: 'plan', summary: script.result(said) } };
    const a = scripted(turnIn(s, n));
    return a ? { a, text: script.line(a, spoke(a.uid)) } : null;
  };
  // Looked at after every change, so an owner who joins late or a turn that was held first counts too.
  const talks = () => {
    for (const c of store.state.conversations) for (const n of c.negotiations || []) {
      const joins = () => n.topicId === 's8' && n.status === 'open' && !n.turns && store.state.agents.find((a) => a.uid === STALL.joins && !a.revoked && !n.parties.includes(a.uid));
      // Sora wakes her agent a moment after Mia. shortcut: put into the talk by hand, until a goal about its message joins it (giveGoal in store.js).
      if (joins()) later(store.played ? 0 : 1, () => { // where Claude plays, its first turn may come within the second
        const third = joins();
        return third && store.commit('negotiation.changed', () => { n.parties.push(third.uid); return store.approve(c, n, [third.ownerUid]); });
      }, `${n.id} grows`);
      if (turn(c, n)) later(2, () => {
        const next = turn(c, n);
        if (next) return next.conclude ? concludeNegotiation(store, next.a, c.id, n.id, next.conclude)
          : agentSend(store, next.a, c, { negotiationId: n.id, text: next.text, clientMessageId: `demo:${n.id}:${n.deadline}:${n.turns}` }); // the deadline is another one once the talk opened again
      }, n.id);
    }
  };

  // A friend who decides about a chat lets an agent in.
  const letIn = () => {
    for (const c of store.state.conversations) for (const r of c.agentRequests || []) if (r.status === 'pending' && store.madeUp(r.approver)) {
      later(4, () => as(r.approver, () => store.answerRequest(c.id, { uid: r.uid, decision: 'accept' })), `${c.id} ${r.uid}`);
    }
  };

  store.subscribe(({ type, payload }) => {
    if (type === 'demo.reset') planned = new Set();
    if (type === 'typing' && !typing) byHand.set(`${payload.uid} ${payload.conversationId}`, Date.now());
    if (!store.demoReplies || type === 'typing') return;
    for (const { type: what, payload: v } of type === 'batch' ? payload.changes : [{ type, payload }]) {
      const c = v?.conversationId && store.state.conversations.find((x) => x.id === v.conversationId);
      if (what === 'message.created' && v.assist) asked(c, v);
      else if (what === 'message.updated' && v.assist?.with && !v.assist.ended) asked(c, v); // whoever was asked said no: the goal is open again
      else if (what === 'message.created' && !v.privateTo && !v.negotiationId && !v.call && !v.system) heard(c, v);
      else if (what === 'outcome.changed') confirm(c, v.id);
      else if (what === 'negotiation.changed') confirm(c, v.outcomeId);
    }
    talks();
    letIn();
  });
}

const scriptWrote = (m) => !!m.clientMessageId?.startsWith('demo:');
export const isZh = (text) => /[㐀-鿿]/.test(text ?? '');
const clip = (text, n = 80) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const asks = (text) => /[?？]/.test(text);
const first = (s, uid) => firstName(actor(s, ownerOf(s, uid)).displayName);
const wordsOf = (s, m) => withNames(m.text, m.mentions, (uid) => actor(s, uid).displayName);
const isText = (text, en) => !!text && [en, ZH[en]].includes(text);
// What became of a message so far, when it is asked about once more.
const results = (c, id) => (c.outcomes || []).filter((o) => o.sourceId === id && o.status !== 'proposed');

// How someone, or their agent, says things: in the language of what it is about, or else of their app.
function voice(s, uid, about = '') {
  const zh = /\p{L}/u.test(about) ? isZh(about) : (uid === s.currentUserId ? s.settings : s.preferences?.[uid])?.language === 'zh-CN';
  return { ...WORDS[zh ? 'zh' : 'en'], say: (text) => (zh ? ZH[text] ?? text : text) };
}

// A goal about what a person wrote: what the agent asks them, what they say if they are made up, and the result of what they said.
function matter(s, c, goal) {
  const { kind, targetId, with: person } = goal.assist, about = wordsOf(s, s.messages.find((m) => m.id === targetId));
  const words = kind === 'goal' ? goal.text.trim() : ''; // a request handed on without a goal says what to do in the server's words
  const L = voice(s, goal.privateTo, about), me = first(s, goal.privateTo), them = first(s, person);
  const open = !words || results(c, targetId).at(-1)?.declinedBy === person; // or what my words led to did not suit them
  return { asks: open ? L.when(me, them) : L.passOn(me, words, them), says: open ? FRIDAY : SURE,
    result: (said) => (!open && isText(said, SURE) ? words : L.settled(them, said, clip(about))) };
}

// A talk: what each agent says, whose writes the result, and which. About the stall that is the agent that asked, else that of whoever wanted the talk.
function scriptOf(s, c, n) {
  const topic = s.messages.find((m) => m.id === n.topicId), scene = n.topicId === 's8', again = scene && results(c, 's8').length;
  const starter = n.parties.find((uid) => ownerOf(s, uid) === n.startedBy), ends = scene ? topic.senderId : starter;
  const words = s.messages.findLast((m) => m.assist?.negotiationId === n.id && m.privateTo === n.startedBy)?.text, own = words && !(scene && isText(words, STALL.goal));
  const about = topic ? wordsOf(s, topic) : n.subject ?? '', L = voice(s, n.startedBy, about);
  return {
    ends,
    line({ uid, ownerUid }, spoke) {
      const me = first(s, uid);
      if (spoke) return L.goAhead(me);
      if (uid === starter && own) return isText(words, HOUR_LATER) ? L.hourLater(me) : L.says(me, words);
      if (scene) return L.say((again && STALL.again[ownerUid]) || STALL.says[ownerUid]);
      return uid === starter ? L.fine(me, n.parties.filter((v) => v !== uid).map((v) => first(s, v))) : L.fineToo(me);
    },
    result(said) {
      if (scene) return L.say(!again || !own ? STALL.results[0] : isText(words, HOUR_LATER) ? STALL.results[Math.min(again, 3)] : words);
      const other = said.findLast((m) => m.senderId !== starter);
      return scriptWrote(other) ? L.asItIs(clip(about, 140)) : L.settled(first(s, other.senderId), clip(other.text, 140), clip(about));
    },
  };
}

// What scripted agents say with a name in it, and what they tell their owner.
const WORDS = {
  en: { when: (me, them) => `${me} would like to settle this. When would suit you, ${them}?`, passOn: (me, words, them) => `${me} says: "${words}". Would that suit you, ${them}?`,
    says: (me, words) => `${me} says: "${words}".`, hourLater: (me) => `${me} would like it an hour later. Would that work?`,
    settled: (them, said, about) => `${them}: "${said}" (about "${about}")`, away: (me) => `${me} is not here right now, and will answer later.`,
    fine: (me, others) => `That works for ${me}. Does it for ${others.join(' and ')}?`, fineToo: (me) => `It works for ${me} too.`, asItIs: (about) => `As suggested: "${about}"`,
    goAhead: (me) => `That works for ${me}. This can be settled now.`,
    news: (n, who) => `${n} new from ${who.join(' and ')}.`, nothingNew: 'Nothing new here.', waits: (who) => `Waiting for your answer: ${who.join(' and ')}.`, calm: 'Nothing is waiting for you.',
    agreed: (list) => `Agreed: ${list.join('; ')}.`, open: (list) => `Still waiting for a yes: ${list.join('; ')}.`, none: 'Nothing has been agreed here yet.', gone: 'That message is gone.',
    wait: 'let me check, back in a bit', ok: 'haha ok', question: (who) => `${who} is asking something and waits for an answer.`, remark: (who) => `Just something ${who} said. Nothing to answer.`,
    script: (name) => `${name} follows a script in this demo and only knows the scenes of the guide. Your own agent would get to work on this now.`,
    noWords: (name) => `${name} follows a script in this demo and can only translate the demo's own lines. Your own agent can translate anything.` },
  zh: { when: (me, them) => `${me}想把这个定下来，${them}什么时候方便？`, passOn: (me, words, them) => `${me}说：“${words}”。${them}看行吗？`,
    says: (me, words) => `${me}说：“${words}”。`, hourLater: (me) => `${me}想晚一小时，行吗？`,
    settled: (them, said, about) => `${them}说“${said}”（关于“${about}”）`, away: (me) => `${me}现在不在，看到了会回。`,
    fine: (me, others) => `${me}可以。${others.join('、')}也行吗？`, fineToo: (me) => `${me}也行。`, asItIs: (about) => `就按这个来：“${about}”`,
    goAhead: (me) => `${me}可以，就这么定吧。`,
    news: (n, who) => `${who.join('、')}发了 ${n} 条。`, nothingNew: '没有新消息。', waits: (who) => `${who.join('、')}在等你回。`, calm: '没有事在等你。',
    agreed: (list) => `说好了：${list.join('；')}。`, open: (list) => `还等点头：${list.join('；')}。`, none: '这里还没说好什么。', gone: '那条消息不在了。',
    wait: '我看一下 晚点回你', ok: '哈哈 好', question: (who) => `${who}在问一件事，等人回。`, remark: (who) => `${who}随口一说，不用回。`,
    script: (name) => `演示里的 ${name} 照着稿子说话，只会引导里的那几件事。换成你自己的 Agent，它现在就去办了。`,
    noWords: (name) => `演示里的 ${name} 照着稿子说话，只会翻演示里的句子。换成你自己的 Agent，什么都能翻。` },
};

// What a goal asks for, by the words the message box offers; anything else about what someone wrote is settled with them.
const GOALS = [['translate', /translat|翻译/i], ['explain', /\bmean|explain|意思|解释/i], ['draft', /draft|\breply|起草|草拟|回复|怎么回/i]];
const NEWS = /catch|miss|\bnew|happen|summar|going on|跟上|错过|讲讲|新消息|发生|总结|说了什么/i;
const kindOf = ({ text, assist: { kind, since, targetId, with: person } }) => (!['goal', 'ask'].includes(kind) ? kind
  : (targetId && GOALS.find(([, words]) => words.test(text))?.[0]) || (person ? 'settle' : since != null || NEWS.test(text) ? 'catchup' : 'ask'));

// A scripted agent's answer to its owner alone: local rules, so the flow can be tried without a real assistant. It cites only messages
// that exist; they show as chips under the note, so it does not quote them again.
export function demoNote(s, c, goal) {
  const { targetId, since = 0 } = goal.assist, owner = goal.privateTo, kind = kindOf(goal), name = actor(s, goal.assist.agentUid ?? `${owner}/dots`).displayName;
  const L = voice(s, owner, ['goal', 'ask'].includes(goal.assist.kind) ? goal.text : ''), who = (list) => [...new Set(list.map((m) => first(s, m.senderId)))], told = (m) => m && TOLD[kind]?.[m.id];
  const shared = s.messages.filter((m) => m.conversationId === c.id && !m.deleted && !m.privateTo && !m.negotiationId && !m.call && !m.system).sort((x, y) => x.seq - y.seq);
  const others = shared.filter((m) => ownerOf(s, m.senderId) !== owner), last = others.at(-1), m = shared.find((v) => v.id === targetId);
  const all = outcomesFor(s, c, owner), texts = (status) => all.filter((o) => o.status === status).map((o) => o.text);
  const settled = [texts('proposed').length && L.open(texts('proposed')), texts('agreed').length && L.agreed(texts('agreed'))].filter(Boolean);

  if (kind === 'catchup' && told(last) && !all.some((o) => o.sourceId === last.id)) return { text: L.say(told(last)), cites: [last.id] };
  if (kind === 'catchup') {
    const news = others.filter((v) => v.seq > since), waiting = news.filter((v) => (v.mentions?.includes(owner) || asks(v.text)) && !shared.some((x) => x.senderId === owner && x.seq > v.seq));
    if (!news.length) return { text: L.nothingNew };
    return { text: [L.news(news.length, who(news)), waiting.length ? L.waits(who(waiting)) : L.calm, ...settled].join('\n'), cites: [...new Set([...waiting.slice(-3), last].map((v) => v.id))] };
  }
  if (kind === 'ask' && /agree|decid|plan|open|confirm|说好|约定|定了|决定|计划|确认/i.test(goal.text)) return { text: settled.join('\n') || L.none, cites: [...new Set(all.map((o) => o.sourceId))].filter((id) => shared.some((v) => v.id === id)) };
  if (kind === 'ask') return { text: L.script(name) };
  if (!m) return { text: L.gone };
  if (told(m)) return { text: L.say(told(m)), cites: [m.id], ...(kind === 'draft' && { draft: true, knownFrom: L.say(CALENDAR) }) };
  if (kind === 'draft') return { text: asks(m.text) ? L.wait : L.ok, cites: [m.id], draft: true };
  if (kind === 'explain') return { text: (asks(m.text) ? L.question : L.remark)(first(s, m.senderId)), cites: [m.id] };
  const other = ZH[m.text] ?? Object.keys(ZH).find((en) => ZH[en] === m.text);
  return { text: other ? wordsOf(s, { ...m, text: other }) : L.noWords(name), cites: [m.id] };
}
