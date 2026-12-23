// The demo: its people and chats, what they say in English and Chinese, and what its simulated people and scripted agents do. They act
// on what happens in the chats and through the same functions as anyone else; the one thing the app grants them is that a simulated
// person lets a talk between agents start at once (requestTalk in store.js).
import { HttpError, initials } from './store.js';
import { accessible, actor, agentSend, concludeNegotiation, joined, mayRead, outcomesFor, ownerOf, ownersOf, turnIn } from './agents.js';
import { firstName } from '../public/chat-view.js';

// A text of the demo in both languages: the English one, whose Chinese is found by it. The people keep their names.
const ZH = {};
const both = (en, zh) => { ZH[en] = zh; return en; };
const spoken = (store, uid, text) => (store.setting(uid, 'language') === 'zh-CN' ? ZH[text] : text); // as this person says it

const PEOPLE = [
  ['ava', 'Ava Chen', 'avachen', '#5f76e8', both('Designing useful things. Oslo, CET.', '设计师，喜欢把事情做简单。')],
  ['mia', 'Mia Laurent', 'mialaurent', '#e36a8d', both('Product, coffee, and cities.', '产品、咖啡和城市。')],
  ['noah', 'Noah Williams', 'noahw', '#52a77e', both('Building quiet software.', '做安静的软件。')],
  ['sora', 'Sora Kim', 'sorakim', '#9b6cc1', both('Research, music, tiny notebooks.', '研究、音乐和小本子。')],
  ['leo', 'Leo Martin', 'leomartin', '#d88b48', both('Always taking the scenic route.', '总爱绕远路看风景。')],
  ['nina', 'Nina Petrov', 'ninap', '#4e93b8', both('Frontend engineer.', '前端工程师。')],
];

// The marks on a chat itself are Ava's; Mia's stand under `preferences`.
const UNMARKED = { pinned: false, muted: false, archived: false, unread: 0 };
const CHATS = [
  { id: 'chat-mia', type: 'direct', title: 'Mia Laurent', memberIds: ['ava', 'mia'], pinned: true, unread: 2, openAgents: ['mia/dots', 'mia/duvet'] },
  { id: 'chat-studio', type: 'group', title: both('Product Studio', '产品小组'), description: both('Weekly product critique, notes, and release coordination.', '每周产品评审、笔记和发布安排。'),
    memberIds: ['ava', 'mia', 'noah', 'nina', 'leo'], color: '#7665d8', pinned: true, unread: 4, openAgents: ['mia/dots', 'mia/duvet'],
    preferences: { mia: { ...UNMARKED, unread: 1, mentions: 1 } } }, // Leo's question mentions her
  { id: 'channel-design', type: 'channel', title: both('Design Dispatch', '设计快报'), description: both('Curated notes on product craft and interface design.', '关于产品打磨和界面设计的笔记。'),
    memberIds: ['ava', 'mia', 'sora', 'nina'], color: '#e1a74b', unread: 1, subscribers: 2840 },
  { id: 'chat-noah', type: 'direct', title: 'Noah Williams', memberIds: ['ava', 'noah'] },
  { id: 'chat-trip', type: 'group', title: both('Alpine Weekend', '周末滑雪'), description: both('Train times, cabins, and the all-important packing list.', '车次、木屋，还有最重要的行李清单。'),
    memberIds: ['ava', 'leo', 'sora', 'mia'], color: '#439b8b', unread: 2, openAgents: ['leo/muse'], preferences: { mia: { ...UNMARKED, unread: 2, mentions: 0 } } },
  { id: 'chat-sora', type: 'direct', title: 'Sora Kim', memberIds: ['ava', 'sora'] },
  { id: 'channel-updates', type: 'channel', title: both('Weyuna Updates', 'Weyuna 动态'), description: both('A simulated product update channel.', '模拟的产品更新频道。'),
    memberIds: ['ava', 'noah', 'nina'], color: '#4e7fd5', muted: true, subscribers: 12400 },
];

// Chat, ID, who wrote it, how many minutes ago, the text, and what else the message has.
const MESSAGES = [
  ['chat-mia', 'm-mia-1', 'mia', 88, both('Morning! I finished the new onboarding flow.', '早！新的引导流程我做完了。')],
  ['chat-mia', 'm-mia-2', 'mia', 87, both('It now has a much calmer first screen. Sending you a preview.', '首屏清爽多了，先发你一张预览。'),
    { attachments: [{ id: 'a-preview', name: 'onboarding-preview.svg', type: 'image/svg+xml', size: 2460, url: '/assets/onboarding-preview.svg' }] }],
  ['chat-mia', 'm-mia-3', 'ava', 76, both('Love this direction. The hierarchy feels clearer already.', '喜欢这个方向，层级一下就清楚了。'), { reactions: [{ emoji: '👏', userIds: ['mia'] }] }],
  ['chat-mia', 'm-mia-4', 'mia', 19, both('Want to review the final interaction at 14:30?', '14:30 一起过一遍最终的交互？')],
  ['chat-mia', 'm-mia-5', 'mia', 17, both('I added notes directly to the prototype as well.', '批注我也直接写在原型里了。')],
  ['chat-studio', 'm-studio-1', 'noah', 222, both('Ship room is open. Drop your release blockers here.', '发布群开了，卡住发布的问题都发到这里。')],
  ['chat-studio', 'm-studio-2', 'nina', 194, both('The responsive shell is merged. Keyboard navigation needs one more pass.', '响应式框架已经合并，键盘导航还要再过一遍。'), { reactions: [{ emoji: '🚀', userIds: ['ava', 'leo'] }] }],
  ['chat-studio', 'm-studio-3', 'ava', 175, both('I can take the navigation pass after lunch.', '导航那块我午饭后来弄。'), { savedBy: ['ava'] }],
  ['chat-studio', 'm-studio-4', 'leo', 38, both('Preview build is live. The compact mode is especially nice.', '预览版上线了，紧凑模式特别好看。'), { replyToId: 'm-studio-2' }],
  // Nina has no agent, as most people: handed to dots, it asks Nina itself.
  ['chat-studio', 'm-studio-nina', 'nina', 34, both('Mia, the keyboard test needs a second pair of eyes. When could you look at it with me?', 'Mia，键盘测试需要再有个人看一眼，你什么时候能和我一起看？'), { mentions: ['mia'] }],
  // Leo asks Mia himself, and he has an agent to speak for him, so Mia can hand this to dots: the demo's person-to-person request.
  ['chat-studio', 'm-studio-ask', 'leo', 30, both('Mia, can we go over the release notes together before we ship? When suits you?', 'Mia，发布前我们一起过一遍更新说明吧？你什么时候方便？'), { mentions: ['mia'] }],
  ['channel-design', 'm-design-1', 'sora', 300, both('THE QUIET INTERFACE', '安静的界面')],
  ['channel-design', 'm-design-2', 'sora', 300, both('Good interfaces do not compete with the work. They keep the next step obvious, preserve context, and get out of the way.', '好的界面不和手头的事抢注意力：下一步一目了然，上下文不丢，然后让到一边。'),
    { reactions: [{ emoji: '❤', userIds: ['ava', 'mia', 'nina'] }, { emoji: '🔥', userIds: ['leo'] }], savedBy: ['ava'] }],
  ['chat-noah', 'm-noah-1', 'noah', 1440, both('I pushed a small performance fix. The timeline loads much faster now.', '我提交了一个小的性能修复，时间线加载快多了。')],
  ['chat-noah', 'm-noah-2', 'ava', 1380, both('Excellent. I will test it against the large account fixture.', '太好了，我拿大账号的数据测一下。')],
  ['chat-trip', 'm-trip-1', 'leo', 1680, both('Cabin is booked! Train leaves Central at 08:42.', '木屋订好了！火车 08:42 从中央车站出发。'), { reactions: [{ emoji: '🎉', userIds: ['ava', 'sora', 'mia'] }] }],
  ['chat-trip', 'm-trip-2', 'sora', 1620, both('I can bring a thermos and the folding map.', '我可以带保温壶和折叠地图。')],
  ['chat-sora', 'm-sora-1', 'sora', 2940, both('Sending you the interview synthesis when I get back.', '我回来就把访谈总结发你。')],
  ['chat-sora', 'm-sora-2', 'ava', 2880, both('Perfect, no rush. Thank you!', '好的，不急，谢谢！')],
  ['channel-updates', 'm-updates-1', 'noah', 4320, both('Weyuna 0.1 ships with conversations, search, groups, channels, reactions, attachments, settings, and calls.', 'Weyuna 0.1 上线：聊天、搜索、群聊、频道、表情回应、附件、设置和通话。')],
  // Leo's agent asks, naming Mia alone; Mia handed it to dots, and the two agents settled it (the talk in `seed`).
  ['chat-trip', 'm-trip-ask', 'leo/muse', 95, both('Mia cannot make the 08:42. Leo asked me to find Mia a later train: the 10:05 arrives 14:30, the 12:10 arrives 16:35. Which one suits Mia?', 'Mia 赶不上 08:42 那班。Leo 让我帮 Mia 找晚一点的车：10:05 那班 14:30 到，12:10 那班 16:35 到。Mia 坐哪班合适？'), { mentions: ['mia'] }],
  ['chat-trip', 'm-trip-n1', 'mia/dots', 92, both('Mia has a call until 09:30, so the 10:05 works. Can Leo move her seat on his booking?', 'Mia 09:30 前有个电话，10:05 那班可以。Leo 能在订单里把 Mia 的座位改过去吗？'), { negotiationId: 'n-trip' }],
  ['chat-trip', 'm-trip-n2', 'leo/muse', 90, both('Yes, one seat moves at no cost. Cabin check-in opens at 15:00, so arriving at 14:30 is fine.', '可以，改一个座位不收费。木屋 15:00 开始入住，14:30 到正好。'), { negotiationId: 'n-trip' }],
  ['chat-trip', 'm-trip-n3', 'mia/dots', 89, both('Then Mia takes the 10:05 and meets everyone at the cabin.', '那 Mia 坐 10:05，到木屋和大家会合。'), { negotiationId: 'n-trip' }],
  // A newer request nobody handled yet: the live hand-off in the demo guide.
  ['chat-trip', 'm-trip-pay', 'leo/muse', 24, both('Leo asked me to settle the cabin split: €480 for the weekend, €120 each. Can Mia pay that share this week, or should Leo cover it until after the trip?', 'Leo 让我来谈妥木屋的分摊：周末一共 €480，每人 €120。Mia 这周能付自己那份吗，还是 Leo 先垫着，回来再算？'), { mentions: ['mia'] }],
];
const SETTLED = both("Mia takes the 10:05 train on Saturday (arrives 14:30). Leo moves Mia's seat on the group booking; Mia meets everyone at the cabin.", 'Mia 周六坐 10:05 的火车，14:30 到。Leo 在团体订单里改好 Mia 的座位，Mia 到木屋和大家会合。');

const agent = (ownerUid, name, more) => ({ uid: `${ownerUid}/${name}`, ownerUid, name, demo: true, revoked: false, ...more });

// The state a new server starts with.
export function seed() {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  return {
    version: 1, currentUserId: 'ava', updatedAt: ago(0),
    users: PEOPLE.map(([id, name, username, color, bio]) => ({ id, name, username, bio, avatar: initials(name), color })),
    // Muse asks unasked, so it has the tier that allows that.
    agents: [agent('mia', 'dots'), agent('mia', 'duvet'), agent('leo', 'muse', { tier: 'speak' })],
    delegates: { mia: 'mia/dots' },
    conversations: CHATS.map((c) => ({ ...UNMARKED, ...structuredClone(c), ...(c.color && { avatar: initials(c.title) }),
      // A finished talk, so the demo shows one without outside agents. Leo already confirmed what it settled; the plan waits for Mia.
      ...(c.id === 'chat-trip' && {
        negotiations: [{ id: 'n-trip', topicId: 'm-trip-ask', parties: ['leo/muse', 'mia/dots'], startedBy: 'mia', status: 'concluded', turns: 3,
          summary: SETTLED, confirmedBy: ['leo'], at: ago(93), concludedBy: 'mia/dots', endedAt: ago(88), outcomeId: 'o-trip' }],
        outcomes: [{ id: 'o-trip', kind: 'plan', text: SETTLED, sourceId: 'm-trip-ask', negotiationId: 'n-trip', proposedBy: 'mia/dots',
          required: ['leo', 'mia'], confirmedBy: ['leo'], confirmedAt: { leo: ago(86) }, status: 'proposed', at: ago(88) }] }) })),
    messages: MESSAGES.map(([conversationId, id, senderId, minutes, text, more]) => ({ id, conversationId, senderId, text, createdAt: ago(minutes), ...structuredClone(more) })),
    settings: { theme: 'light', sound: true, demoReplies: true },
    calls: [{ id: 'call-1', conversationId: 'chat-noah', type: 'voice', startedAt: ago(1800), connectedAt: ago(1800), endedAt: ago(1792), status: 'ended' }],
  };
}

// Whoever opens the demo in Chinese finds it in Chinese: every text that is still word for word the demo's, while what people wrote
// themselves stays. shortcut: one way; reset it from an English window to go back.
export async function speakChinese(store) {
  const s = store.state;
  let any = false;
  const translate = (list = [], ...keys) => {
    for (const v of list) for (const k of keys) if (Object.hasOwn(ZH, v[k])) { v[k] = ZH[v[k]]; any = true; }
  };
  translate(s.users, 'bio');
  translate(s.messages, 'text');
  translate(s.conversations, 'title', 'description');
  for (const c of s.conversations) { translate(c.negotiations, 'summary'); translate(c.outcomes, 'text'); }
  if (!any) return;
  for (const { id } of s.users) store.preferences(id).language = 'zh-CN';
  for (const c of s.conversations) if (c.avatar) c.avatar = initials(c.title);
  await store.persist();
  store.emit('demo.reset');
}

// The guide's three-way step: Leo's agent asks Mia and Sora who brings what, and Sora gets an agent if she has none. From here on the
// person running the demo plays Sora too: nothing simulated approves, confirms or replies for her, so her card waits for her Join or
// Decline, and Settings > Demo can switch to her. shortcut: one scene; reset the demo to play it again.
const WHO_BRINGS = both('Leo asked me to share out the cabin chores: who brings the food, the drinks and the firewood?', 'Leo 让我来分一下木屋要带的东西：谁带吃的，谁带喝的，谁带柴火？');
export async function threeWay(store) {
  const s = store.state, c = s.conversations.find((v) => v.id === 'chat-trip' && v.memberIds.includes('sora'));
  if (!c) throw new HttpError(404, 'Reset the demo to try this again');
  store.demoGuests.add('sora');
  store.humanAccounts.add('sora');
  store.announce('sora'); // her row no longer says she is simulated
  if (s.messages.some((m) => m.id === 'm-trip-chores')) return;
  await store.commit('message.created', () => {
    if (!store.talkAgentOf('sora')) s.agents.push(agent('sora', 'kit'));
    const mentions = ['mia', 'sora'];
    for (const uid of c.memberIds) if (uid !== 'leo') store.bump(c, uid, mentions.includes(uid));
    return store.post({ id: 'm-trip-chores', conversationId: c.id, senderId: 'leo/muse', mentions, text: spoken(store, 'leo', WHO_BRINGS) });
  });
}

const REPLIES = [both('Got it. I will take a closer look.', '收到，我仔细看一下。'), both('That works for me. Thanks for the update!', '我这边可以，谢谢告诉我！'),
  both('Nice. Let us keep the next step small and clear.', '不错，下一步就做小一点、清楚一点。'), both('I am on it. I will send you a note shortly.', '我来处理，稍后给你发个说明。')];

// The simulated people and scripted agents, for as long as the store has `demoReplies` on; each person can turn them off for what they
// do themselves (Settings > Demo). shortcut: instant consent and stock answers; real people decide in their own time.
export function simulate(store) {
  const off = (uid) => store.setting(uid, 'demoReplies') === false;
  const simulated = (uid) => !store.humanAccounts.has(uid);
  const scripted = (uid) => store.state.agents.find((a) => a.uid === uid && a.demo && !a.revoked);
  // What is planned goes with the state it was planned in when the demo is reset. A refusal is the app's rules at work: it no longer fits.
  const later = (steps, work) => {
    const { state } = store;
    setTimeout(async () => {
      try { if (store.state === state) await work(); } catch (error) { if (![403, 404, 409, 429].includes(error.status)) console.error('Demo:', error); }
    }, store.replyDelay * steps).unref();
  };

  // Someone wrote in the chat: its scripted agents answer what is for them; with no agent open there, a simulated member answers.
  const heard = (c, m) => {
    if (off(m.senderId)) return;
    for (const a of store.state.agents.filter((v) => v.demo && accessible(c, v))) {
      const why = m.delivery?.[a.uid];
      if (why === 'mentioned' || (why === 'delegation_candidate' && asks(m.text))) later(1, () => scripted(a.uid) && answer(c, m, a, why));
    }
    if (c.openAgents?.length || m.mentions.length || c.type === 'channel' || simulated(m.senderId)) return;
    const member = c.memberIds.find((uid) => uid !== m.senderId && simulated(uid));
    if (member) later(1, () => store.commit('message.created', () => {
      store.bump(c, m.senderId);
      (c.reads ||= {})[member] = (c.lastSeq || 0) + 1;
      return store.post({ conversationId: c.id, senderId: member, text: spoken(store, member, REPLIES[m.text.length % REPLIES.length]) });
    }));
  };
  const answer = (c, m, a, why) => {
    // What it asked about a request handed to it has an answer: it proposes that, for the people to confirm.
    const request = why === 'mentioned' && m.text && store.handOffsOf(a, c).findLast((r) => r.assist.with === m.senderId);
    if (request) return store.proposeOutcome(c.id, settledWith(store.state, request, m), a);
    const zh = store.setting(a.ownerUid, 'language') === 'zh-CN', owner = actor(store.state, a.ownerUid).displayName;
    const text = why !== 'mentioned' ? (zh ? `${owner} 现在不方便回复，我先接下你的问题。` : `${owner} cannot answer right now; I picked up your question.`)
      : /\b(done|agreed|status|tasks?)\b/i.test(m.text) ? shelfText(store.state, c)
      : zh ? '收到。你提到了我，所以我读了这条消息。' : 'Got it. I read this because you mentioned me.';
    return agentSend(store, a, c, { text, clientMessageId: `demo:${m.id}`, replyToId: m.id });
  };

  // An owner asked their agent something in private, or handed it a request to settle with whoever sent it.
  const asked = (c, m) => {
    const { agentUid, kind, with: person } = m.assist, over = () => m.deleted || m.assist.ended;
    if (off(m.senderId) || !scripted(agentUid)) return;
    later(1, async () => {
      const note = !over() && scripted(agentUid) && demoNote(store.state, c, m);
      if (!note) return;
      // A note answers the request; what it asks about a request handed to it goes under that request.
      const { message } = await agentSend(store, scripted(agentUid), c, { replyToId: m.id, ...note, clientMessageId: `demo:${m.id}` });
      // Whoever sent it is simulated too: they answer, and the agent proposes what they said (`heard`).
      if (kind === 'settle') later(2, () => !over() && simulated(person) && store.commit('message.created', () => {
        store.bump(c, m.senderId);
        return store.post({ conversationId: c.id, senderId: person, text: 'Tomorrow at three works for me.', replyToId: message.id });
      }));
    });
  };

  // Simulated people confirm what they are asked to, so a loop closes without a second person.
  const confirm = (c, id) => {
    const o = c.outcomes?.find((v) => v.id === id), waiting = () => (o.status === 'proposed' ? o.required.filter((uid) => simulated(uid) && !o.confirmedBy.includes(uid)) : []);
    if (!o || off(ownerOf(store.state, o.proposedBy)) || !waiting().length) return;
    later(2, () => waiting().length && store.commit('outcome.changed', () => {
      store.confirm(c, o, waiting());
      return { ...o, conversationId: c.id };
    }));
  };

  // What a scripted agent says next in a talk, or settles; null while it is someone else's turn.
  const turn = (c, n) => {
    const s = store.state;
    if (n.status !== 'open') return null;
    if (!n.parties.every(scripted)) {
      // With an agent a real app acts as, tried from either side: it answers each turn that comes to it, and ends the talk its own owner asked for.
      const a = scripted(turnIn(s, n));
      return a && !ownersOf(s, n.parties).some(off) ? { a, ...partnerTurn(s, n, a) } : null;
    }
    const turns = s.messages.filter((m) => m.negotiationId === n.id), here = joined(s, n);
    if (off(n.startedBy) || turns.some((m) => m.held)) return null;
    // Among themselves they follow a script. An agent whose owner has not joined yet speaks once they do, and the talk waits for that
    // before it concludes; whoever declined is no longer in it, nor is their line.
    const mine = n.parties.find((uid) => ownerOf(s, uid) === n.startedBy), script = scriptOf(s, n, mine), left = [...script.turns];
    for (const m of turns) { // each turn said takes its agent's next line off
      const i = left.findIndex(([uid]) => uid === m.senderId);
      if (i >= 0) left.splice(i, 1);
    }
    const next = left.find(([uid]) => here.includes(uid));
    if (next) return { a: scripted(next[0]), text: next[1] };
    return left.length ? null : { a: scripted(mine), conclude: { kind: script.kind, summary: script.summary(new Set(ownersOf(s, here))) } };
  };
  // Looked at after every change, so an owner who joins late or a turn that was held first counts too.
  const planned = new Set();
  const talks = () => {
    for (const c of store.state.conversations) for (const n of c.negotiations || []) {
      if (planned.has(n.id) || !turn(c, n)) continue;
      planned.add(n.id);
      later(2, () => {
        planned.delete(n.id);
        const next = turn(c, n);
        if (next) return next.conclude ? concludeNegotiation(store, next.a, c.id, n.id, next.conclude)
          : agentSend(store, next.a, c, { negotiationId: n.id, text: next.text, clientMessageId: `demo:${n.id}:${n.turns}` });
      });
    }
  };

  store.subscribe(({ type, payload }) => {
    if (!store.demoReplies) return;
    for (const { type: what, payload: v } of type === 'batch' ? payload.changes : [{ type, payload }]) {
      const c = v?.conversationId && store.state.conversations.find((x) => x.id === v.conversationId);
      if (what === 'message.created' && v.assist) asked(c, v);
      else if (what === 'message.created' && !v.senderId.includes('/') && !v.privateTo && !v.call && !v.system) heard(c, v);
      else if (what === 'outcome.changed') confirm(c, v.id);
      else if (what === 'negotiation.changed') confirm(c, v.outcomeId);
    }
    talks();
  });
}

export const isZh = (text) => /[㐀-鿿]/.test(text ?? '');
const clip = (text, n = 80) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const asks = (text) => /[?？]/.test(text);
const nameOf = (s, uid) => actor(s, uid).displayName;
const first = (s, uid) => firstName(nameOf(s, uid));
const topicOf = (s, n) => s.messages.find((m) => m.id === n.topicId)?.text || n.subject || '';
const and = (names) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');

// What agents say in a talk about one of the demo's own requests, and what they settle for the owners still in it. A line names the
// owner whose agent says it; 'mine' is whoever handed the request off, and `me` their first name.
const CHORES = [['mia', 'Mia', 'the food', '吃的'], ['sora', 'Sora', 'the drinks', '喝的'], ['leo', 'Leo', 'the firewood', '柴火']];
const SCRIPTS = {
  'm-trip-pay': { kind: 'decision',
    en: (me) => ({ turns: [['mine', `${me} can pay the €120 this week. Does Leo prefer a bank transfer or the group's shared pot?`],
      ['leo', 'The shared pot, please: Leo already paid the cabin from it, so it evens out there.'],
      ['mine', `Then ${me} puts €120 in the shared pot by Thursday evening.`]],
    summary: () => `${me} pays a €120 share of the cabin into the shared pot by Thursday evening; Leo does not need to cover it.` }),
    zh: (me) => ({ turns: [['mine', `${me} 这周可以付 €120。Leo 想收转账，还是放进群里的公共账？`],
      ['leo', '放公共账吧：木屋的钱 Leo 就是从那里付的，这样正好平。'],
      ['mine', `那 ${me} 周四晚上前把 €120 放进公共账。`]],
    summary: () => `${me} 周四晚上前把木屋分摊的 €120 放进公共账，Leo 不用垫付。` }) },
  'm-studio-ask': { kind: 'plan',
    en: (me) => ({ turns: [['mine', `${me} is free on Thursday at 10:00 or after 15:00. Which suits Leo?`],
      ['leo', 'Thursday at 15:00. Leo will share the draft notes that morning.'],
      ['mine', `Then ${me} and Leo go over the release notes on Thursday at 15:00.`]],
    summary: () => `${me} and Leo go over the release notes together on Thursday at 15:00; Leo shares the draft that morning.` }),
    zh: (me) => ({ turns: [['mine', `${me} 周四 10:00，或者 15:00 以后有空，Leo 哪个方便？`],
      ['leo', '周四 15:00。Leo 当天上午会把说明草稿发出来。'],
      ['mine', `那 ${me} 和 Leo 周四 15:00 一起过更新说明。`]],
    summary: () => `${me} 和 Leo 周四 15:00 一起过更新说明，Leo 当天上午发草稿。` }) },
  // Each line reads right in any order, since an agent whose owner joins late speaks last.
  'm-trip-chores': { kind: 'plan',
    en: () => ({ turns: CHORES.map(([uid, name, what]) => [uid, `${name} can bring ${what}.`]),
      summary: (owners) => {
        const [taken, open] = [CHORES.filter(([uid]) => owners.has(uid)), CHORES.filter(([uid]) => !owners.has(uid))];
        return `${and(taken.map(([, name, what]) => `${name} brings ${what}`))}${open.length ? `; nobody has ${and(open.map(([, , what]) => what))} yet` : ''}.`;
      } }),
    zh: () => ({ turns: CHORES.map(([uid, name, , what]) => [uid, `${name} 可以带${what}。`]),
      summary: (owners) => {
        const [taken, open] = [CHORES.filter(([uid]) => owners.has(uid)), CHORES.filter(([uid]) => !owners.has(uid))];
        return `${taken.map(([, name, , what]) => `${name} 带${what}`).join('，')}${open.length ? `；${open.map(([, , , what]) => what).join('和')}还没有人带` : ''}。`;
      } }) },
};
// A talk goes on in the language of its request. On any request that has no script, everyone else answers once, in order.
function scriptOf(s, n, mine) {
  const at = n.parties.indexOf(mine), others = [...n.parties.slice(at + 1), ...n.parties.slice(0, at)], all = [mine, ...others]; // as the card's turns go round
  const about = topicOf(s, n), zh = isZh(about), name = (uid) => first(s, ownerOf(s, uid)), me = name(mine), script = SCRIPTS[n.topicId];
  if (script) {
    const { turns, summary } = script[zh ? 'zh' : 'en'](me);
    return { kind: script.kind, summary, turns: turns.map(([who, text]) => [who === 'mine' ? mine : all.find((uid) => ownerOf(s, uid) === who), text]).filter(([uid]) => uid) };
  }
  const quote = clip(about, 140), names = (owners) => all.filter((uid) => owners.has(ownerOf(s, uid))).map(name);
  if (zh) return { kind: 'plan', turns: [[mine, `${me} 可以按你说的第一个方案来，${others.map(name).join('、')} 还方便吗？`], ...others.map((uid) => [uid, `方便，${name(uid)} 就按这个来。`])],
    summary: (owners) => `${names(owners).join('、')} 按第一个方案来：“${quote}”` };
  return { kind: 'plan', turns: [[mine, `${me} is fine with the first option you suggested. Does it still work for ${and(others.map(name))}?`], ...others.map((uid) => [uid, `Yes, it does. ${name(uid)} will go with that.`])],
    summary: (owners) => `${and(names(owners))} go with the first option in: "${quote}"` };
}

// What a scripted agent says or settles when its turn comes in a talk with an agent a real app acts as.
function partnerTurn(s, n, a) {
  const last = s.messages.findLast((m) => m.negotiationId === n.id && !m.privateTo && !m.deleted && m.senderId !== a.uid), L = wordsFor(s, a.ownerUid), me = first(s, a.ownerUid);
  if (!last) return { text: scriptOf(s, n, a.uid).turns[0][1] };
  if (n.startedBy !== a.ownerUid) return { text: L.works(me) };
  return { conclude: { kind: 'plan', summary: L.settled(me, first(s, ownerOf(s, last.senderId)), clip(last.text, 140), clip(topicOf(s, n))) } };
}

// Whoever asked has told the scripted agent what suits them: it proposes that, for both to confirm. The plan still says what it is
// about a week later.
function settledWith(s, request, answer) {
  const { targetId, with: person } = request.assist, asked = s.messages.find((m) => m.id === targetId)?.text ?? '';
  return { kind: 'plan', text: wordsFor(s, request.privateTo).settled(first(s, request.privateTo), first(s, person), clip(answer.text, 140), clip(asked)), sourceId: targetId };
}

// What scripted agents tell their owner, in the owner's language.
const wordsFor = (s, owner) => WORDS[(owner === s.currentUserId ? s.settings : s.preferences?.[owner])?.language === 'zh-CN' ? 'zh' : 'en'];
const WORDS = {
  en: { draft: (n, d) => `You could reply to ${n}: "${d}"`, quiet: 'Nobody else has written here yet.', latest: (n, t) => `Latest from ${n}: "${t}"`,
    needs: (v) => `Needs you: ${v}.`, asked: (n, t) => `${n} asked "${t}"`, open: (v) => `Open here: ${v}.`, none: 'Nothing is open here.',
    agreed: (k) => `${k} agreed.`, waiting: 'waiting for confirmation', due: (n, d) => (d ? `${n}, due ${d}` : n), q: (t, x) => `"${t}" (${x})`, list: '; ',
    hint: 'I am a demo agent, so I can catch you up, say what is open or agreed, or draft a reply.',
    nothingNew: 'Nothing new from others since you last read this chat.', count: (k, v) => `${k} new from ${v}.`, names: ', ',
    noneForYou: 'Nothing asks for you directly.', gone: 'That message is no longer available.',
    yes: (n) => `Yes, that works for me, ${n}. Let me confirm the details shortly.`, thanks: (n) => `Thanks, ${n}! I will take a look and get back to you.`,
    replyTo: (n, b) => `${n} wrote this in reply to ${b}.`, after: (n, b) => `${n} wrote this after ${b}.`, opener: (n) => `${n} wrote this to open the chat.`,
    question: 'It asks a question that is waiting for an answer.', noQuestion: 'It does not ask for anything.', sep: ' ',
    language: { en: 'English', 'zh-CN': 'Chinese' }, translate: (l) => `Translating into ${l} needs a real agent, not this scripted one.`,
    brief: (v) => `Call with ${v}.`, noneChat: 'Nothing is open in this chat.', lastFrom: (n, t) => `Last from ${n}: "${t}"`,
    all: (v) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v.at(-1)}` : v[0]),
    recap: (v, k, o) => `Call with ${v}, ${k} min.${o ? ` Open going in: ${o}.` : ''}`,
    settle: (me, them) => `${me} asked me to settle this with you, ${them}. What would work for you? Tell me in a sentence and I will propose it to you both.`,
    settled: (me, them, said, asked) => `On "${asked}", ${me} and ${them} go with what ${them} said: "${said}"`,
    works: (me) => `That works for ${me}. I am a demo agent and agree to anything, so end the talk with what you settled.` },
  zh: { draft: (n, d) => `可以这样回复 ${n}：“${d}”`, quiet: '这里还没有别人发言。', latest: (n, t) => `${n} 最近说：“${t}”`,
    needs: (v) => `需要你回应：${v}。`, asked: (n, t) => `${n} 问“${t}”`, open: (v) => `待处理：${v}。`, none: '这里没有待处理的事项。',
    agreed: (k) => `已约定 ${k} 项。`, waiting: '等待确认', due: (n, d) => (d ? `${n}，截止 ${d}` : n), q: (t, x) => `“${t}”（${x}）`, list: '；',
    hint: '我是演示 Agent，可以帮你跟上进度、说明待处理和已约定的事项，或者起草回复。',
    nothingNew: '你上次读过之后，没有别人发新消息。', count: (k, v) => `${v} 发了 ${k} 条新消息。`, names: '、',
    noneForYou: '没有需要你直接回应的。', gone: '那条消息已经不在了。',
    yes: (n) => `可以的，${n}。细节我稍后确认。`, thanks: (n) => `谢谢，${n}！我看一下再回复你。`,
    replyTo: (n, b) => `这是 ${n} 对 ${b} 的回复。`, after: (n, b) => `这是 ${n} 接着 ${b} 写的。`, opener: (n) => `这是 ${n} 开启聊天的第一条消息。`,
    question: '它提了一个问题，还在等回答。', noQuestion: '它没有要求什么。', sep: '',
    language: { en: '英文', 'zh-CN': '中文' }, translate: (l) => `翻译成${l}需要真正的 Agent，我只是个脚本演示。`,
    brief: (v) => `即将与 ${v} 通话。`, noneChat: '这个聊天里没有待处理的事项。', lastFrom: (n, t) => `${n} 最后说：“${t}”`,
    all: (v) => v.join('、'),
    recap: (v, k, o) => `与 ${v} 通话 ${k} 分钟。${o ? `通话前待处理：${o}。` : ''}`,
    settle: (me, them) => `${me} 让我来和你把这件事谈妥，${them}。你觉得怎样合适？用一句话告诉我，我会提出来请你们两位确认。`,
    settled: (me, them, said, asked) => `关于“${asked}”，${me} 和 ${them} 按 ${them} 说的办：“${said}”`,
    works: (me) => `${me} 可以。我是演示 Agent，什么都会同意，请把谈妥的内容写成结果来结束对话。` },
};

// A scripted agent's answer to its owner: local rules, so the flow can be tried without a real assistant. It cites only messages that
// exist; they show as chips under the note, so it names who wrote them instead of quoting them again. No note: nothing to say.
export function demoNote(s, c, request) {
  const { kind, targetId, since = 0 } = request.assist, owner = request.privateTo, L = wordsFor(s, owner);
  const visible = s.messages.filter((m) => m.conversationId === c.id && !m.deleted && !m.privateTo && !m.negotiationId && !m.call).sort((x, y) => x.seq - y.seq);
  const others = visible.filter((m) => ownerOf(s, m.senderId) !== owner), names = (list) => [...new Set(list.map((m) => nameOf(s, m.senderId)))].join(L.names);
  if (kind === 'brief' || kind === 'recap') return callNote(s, c, request, visible, others.at(-1), L);
  // A request handed to it with a person: not a note but one question to them, under their message, in the chat.
  if (kind === 'settle') return { text: L.settle(first(s, owner), first(s, request.assist.with)), replyToId: targetId, mentions: [request.assist.with] };
  if (kind === 'ask') return askNote(s, c, request, visible, others);
  if (kind === 'catchup') {
    const rows = others.filter((m) => m.seq > since), forYou = rows.filter((m) => m.mentions?.includes(owner) || asks(m.text)).slice(-3);
    if (!rows.length) return { text: L.nothingNew };
    return { text: [L.count(rows.length, names(rows)), forYou.length ? L.needs(names(forYou)) : L.noneForYou].join('\n'), cites: [...new Set([...forYou, rows.at(-1)].map((m) => m.id))] };
  }
  const m = visible.find((v) => v.id === targetId), name = m && nameOf(s, m.senderId);
  if (!m) return { text: L.gone };
  if (kind === 'draft') return { text: draftFor(m, name, L), cites: [m.id] };
  if (kind === 'translate') return { text: L.translate(L.language[request.assist.language] ?? request.assist.language), cites: [m.id] };
  const before = m.replyToId ? visible.find((v) => v.id === m.replyToId) : visible.findLast((v) => v.seq < m.seq);
  return { text: [before ? L[m.replyToId ? 'replyTo' : 'after'](name, nameOf(s, before.senderId)) : L.opener(name), asks(m.text) ? L.question : L.noQuestion].join(L.sep),
    cites: [m.id, ...(before ? [before.id] : [])] };
}
const draftFor = (m, name, L) => (asks(m.text) ? L.yes : L.thanks)(firstName(name));

// What is still open in the chat for its owner, as a list in words, and the messages it came from. The server does not know the reader's
// time zone, in which a due time may be another day: so it says which it uses.
const dueText = (o) => o.due && `${o.due.slice(0, 16).replace('T', ' ')} UTC`;
function openHere(s, c, owner, visible, L) {
  const open = outcomesFor(s, c, owner).filter((o) => o.status === 'proposed' || (o.kind === 'task' && o.status === 'agreed'));
  return { items: open.map((o) => L.q(clip(o.text, 60), o.status === 'proposed' ? L.waiting : L.due(nameOf(s, o.assignee), dueText(o)))).join(L.list),
    cites: open.map((o) => o.sourceId).filter((id) => visible.some((m) => m.id === id)) };
}

// A question the owner asked in their own words (voice mode), answered in the question's language.
// shortcut: keyword intents only; a connected assistant answers anything.
function askNote(s, c, request, visible, others) {
  const owner = request.privateTo, q = request.text.toLowerCase(), L = WORDS[isZh(q) ? 'zh' : 'en'], last = others.at(-1);
  if (/draft|reply|respond|answer|回复|回覆|怎么回|草拟/.test(q)) {
    const m = others.findLast((v) => !v.senderId.includes('/')), name = m && nameOf(s, m.senderId); // a reply goes to a person, not to their agent
    return m ? { text: L.draft(firstName(name), draftFor(m, name, L)), cites: [m.id] } : { text: L.quiet };
  }
  const { items, cites } = openHere(s, c, owner, visible, L);
  if (/agree|decid|plan|task|to-?do|open|confirm|约定|决定|计划|任务|待办|确认|安排/.test(q)) {
    const agreed = outcomesFor(s, c, owner).filter((o) => ['agreed', 'done'].includes(o.status) && o.kind !== 'task').length;
    return { text: [items ? L.open(items) : L.none, agreed ? L.agreed(agreed) : ''].filter(Boolean).join(' '), cites };
  }
  const forYou = others.slice(-5, -1).filter((m) => m.mentions?.includes(owner) || asks(m.text)).slice(-2);
  const known = /catch|miss|new|happen|summar|update|going on|错过|新|发生|总结|进展|说了|怎么样/.test(q);
  return { text: [last ? L.latest(nameOf(s, last.senderId), clip(last.text)) : L.quiet, forYou.length ? L.needs(forYou.map((m) => L.asked(nameOf(s, m.senderId), clip(m.text))).join(L.list)) : '',
    items && L.open(items), known ? '' : L.hint].filter(Boolean).join('\n'), cites: [...new Set([...forYou.map((m) => m.id), ...(last ? [last.id] : []), ...cites])] };
}

// A brief before a call, or a recap draft after it: built only from what is open in the chat, since nothing on the call is recorded.
// A brief is its owner's alone; a recap draft is proposed (and edited first) by them.
function callNote(s, c, request, visible, last, L) {
  const { kind, sourceId, with: people } = request.assist, { items, cites } = openHere(s, c, request.privateTo, visible, L);
  if (kind === 'recap') {
    if (!items) return null; // the call's own line already says who and how long: nothing to draft
    // The recap becomes a shared card, so it names everyone on the call rather than "the others".
    const call = s.messages.find((m) => m.id === sourceId)?.call;
    return { text: L.recap(L.all((call?.participants ?? people).map((uid) => nameOf(s, uid))), Math.max(1, Math.round((call?.seconds ?? 0) / 60)), items), cites };
  }
  return { text: [L.brief(people.map((uid) => nameOf(s, uid)).join(L.names)), items ? L.open(items) : L.noneChat, last ? L.lastFrom(nameOf(s, last.senderId), clip(last.text)) : ''].filter(Boolean).join('\n'),
    cites: [...new Set([...cites, ...(last ? [last.id] : [])])] };
}

// What the chat has agreed, for agents asked "is this done?". The answer is posted in the chat, so it lists only what every member sees.
export function shelfText(s, c, now = Date.now()) {
  const all = (c.outcomes || []).filter((o) => c.memberIds.every((uid) => mayRead(s, c, o, uid)));
  if (!all.length) return 'Nothing has been proposed or agreed in this chat yet.';
  const agreed = all.filter((o) => o.status === 'agreed' && o.kind !== 'task'), done = all.filter((o) => o.status === 'done');
  const open = all.filter((o) => o.kind === 'task' && o.status === 'agreed'), waiting = all.filter((o) => o.status === 'proposed');
  const due = (o) => (o.due ? `, due ${dueText(o)}${Date.parse(o.due) < now ? ' (overdue)' : ''}` : '');
  return [`Agreed: ${agreed.map((o) => `"${clip(o.text, 60)}"`).join('; ') || 'nothing yet'}.`,
    `Open tasks: ${open.map((o) => `${nameOf(s, o.assignee)}: "${clip(o.text, 60)}"${due(o)}`).join('; ') || 'none'}.`,
    done.length ? `Done: ${done.map((o) => `"${clip(o.text, 60)}"`).join('; ')}.` : '',
    waiting.length ? `Waiting for confirmation: ${waiting.length}.` : ''].filter(Boolean).join('\n');
}
