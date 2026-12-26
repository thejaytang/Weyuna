// The people and chats the tests are written about. The demo has others (src/demo.js) and can change without them.
import { accessible, authenticate, digest, give, joined, joinsFor, readNegotiation, saidIn } from '../src/agents.js';
import { Store as Weyuna, initials } from '../src/store.js';

const PEOPLE = [
  ['ava', 'Ava Chen', 'avachen', '#5f76e8', 'Designing useful things. Oslo, CET.'],
  ['mia', 'Mia Laurent', 'mialaurent', '#e36a8d', 'Product, coffee, and cities.'],
  ['noah', 'Noah Williams', 'noahw', '#52a77e', 'Building quiet software.'],
  ['sora', 'Sora Kim', 'sorakim', '#9b6cc1', 'Research, music, tiny notebooks.'],
  ['leo', 'Leo Martin', 'leomartin', '#d88b48', 'Always taking the scenic route.'],
  ['nina', 'Nina Petrov', 'ninap', '#4e93b8', 'Frontend engineer.'],
];

// The marks on a chat itself are Ava's; Mia's stand under `preferences`.
const UNMARKED = { pinned: false, muted: false, archived: false, unread: 0 };
const CHATS = [
  { id: 'chat-mia', type: 'direct', title: 'Mia Laurent', memberIds: ['ava', 'mia'], pinned: true, unread: 2 },
  { id: 'chat-studio', type: 'group', title: 'Product Studio', description: 'Weekly product critique, notes, and release coordination.',
    memberIds: ['ava', 'mia', 'noah', 'nina', 'leo'], color: '#7665d8', pinned: true, unread: 4,
    preferences: { mia: { ...UNMARKED, unread: 1, mentions: 1 } } }, // Leo's question mentions her
  { id: 'chat-design', type: 'group', title: 'Design Dispatch', description: 'Curated notes on product craft and interface design.',
    memberIds: ['ava', 'mia', 'sora', 'nina'], color: '#e1a74b', unread: 1 },
  { id: 'chat-noah', type: 'direct', title: 'Noah Williams', memberIds: ['ava', 'noah'] },
  { id: 'chat-trip', type: 'group', title: 'Alpine Weekend', description: 'Train times, cabins, and the all-important packing list.',
    memberIds: ['ava', 'leo', 'sora', 'mia'], color: '#439b8b', unread: 2, preferences: { mia: { ...UNMARKED, unread: 2, mentions: 0 } } },
  { id: 'chat-sora', type: 'direct', title: 'Sora Kim', memberIds: ['ava', 'sora'] },
];

// Chat, ID, who wrote it, how many minutes ago, the text, and what else the message has.
const MESSAGES = [
  ['chat-mia', 'm-mia-1', 'mia', 88, 'Morning! I finished the new onboarding flow.'],
  ['chat-mia', 'm-mia-2', 'mia', 87, 'It now has a much calmer first screen. Sending you a preview.',
    { attachments: [{ id: 'a-preview', name: 'onboarding-preview.png', type: 'image/png', size: 67107, url: '/assets/onboarding-preview.png' }] }],
  ['chat-mia', 'm-mia-3', 'ava', 76, 'Love this direction. The hierarchy feels clearer already.', { reactions: [{ emoji: '👏', userIds: ['mia'] }] }],
  ['chat-mia', 'm-mia-4', 'mia', 19, 'Want to review the final interaction at 14:30?'],
  ['chat-mia', 'm-mia-5', 'mia', 17, 'I added notes directly to the prototype as well.'],
  ['chat-studio', 'm-studio-1', 'noah', 222, 'Ship room is open. Drop your release blockers here.'],
  ['chat-studio', 'm-studio-2', 'nina', 194, 'The responsive shell is merged. Keyboard navigation needs one more pass.', { reactions: [{ emoji: '🚀', userIds: ['ava', 'leo'] }] }],
  ['chat-studio', 'm-studio-3', 'ava', 175, 'I can take the navigation pass after lunch.'],
  ['chat-studio', 'm-studio-4', 'leo', 38, 'Preview build is live. The compact mode is especially nice.', { replyToId: 'm-studio-2' }],
  // Nina has no agent.
  ['chat-studio', 'm-studio-nina', 'nina', 34, 'Mia, the keyboard test needs a second pair of eyes. When could you look at it with me?', { mentions: ['mia'] }],
  // Leo asks himself, and he has an agent to speak for him.
  ['chat-studio', 'm-studio-ask', 'leo', 30, 'Mia, can we go over the release notes together before we ship? When suits you?', { mentions: ['mia'] }],
  ['chat-design', 'm-design-1', 'sora', 300, 'THE QUIET INTERFACE'],
  ['chat-design', 'm-design-2', 'sora', 300, 'Good interfaces do not compete with the work. They keep the next step obvious, preserve context, and get out of the way.',
    { reactions: [{ emoji: '❤', userIds: ['ava', 'mia', 'nina'] }, { emoji: '🔥', userIds: ['leo'] }] }],
  ['chat-noah', 'm-noah-1', 'noah', 1440, 'I pushed a small performance fix. The timeline loads much faster now.'],
  ['chat-noah', 'm-noah-2', 'ava', 1380, 'Excellent. I will test it against the large account fixture.'],
  ['chat-trip', 'm-trip-1', 'leo', 1680, 'Cabin is booked! Train leaves Central at 08:42.', { reactions: [{ emoji: '🎉', userIds: ['ava', 'sora', 'mia'] }] }],
  ['chat-trip', 'm-trip-2', 'sora', 1620, 'I can bring a thermos and the folding map.'],
  ['chat-sora', 'm-sora-1', 'sora', 2940, 'Sending you the interview synthesis when I get back.'],
  ['chat-sora', 'm-sora-2', 'ava', 2880, 'Perfect, no rush. Thank you!'],
  // Leo's agent asks, naming Mia alone; Mia put dots on it, and the two agents settled it (the talk in `seed`).
  ['chat-trip', 'm-trip-ask', 'leo/muse', 95, 'Mia cannot make the 08:42. Leo asked me to find Mia a later train: the 10:05 arrives 14:30, the 12:10 arrives 16:35. Which one suits Mia?', { mentions: ['mia'] }],
  ['chat-trip', 'm-trip-n1', 'mia/dots', 92, 'Mia has a call until 09:30, so the 10:05 works. Can Leo move her seat on his booking?', { negotiationId: 'n-trip' }],
  ['chat-trip', 'm-trip-n2', 'leo/muse', 90, 'Yes, one seat moves at no cost. Cabin check-in opens at 15:00, so arriving at 14:30 is fine.', { negotiationId: 'n-trip' }],
  ['chat-trip', 'm-trip-n3', 'mia/dots', 89, 'Then Mia takes the 10:05 and meets everyone at the cabin.', { negotiationId: 'n-trip' }],
  // A newer request nobody has taken up yet.
  ['chat-trip', 'm-trip-pay', 'leo/muse', 24, 'Leo asked me to settle the cabin split: €480 for the weekend, €120 each. Can Mia pay that share this week, or should Leo cover it until after the trip?', { mentions: ['mia'] }],
];
const SETTLED = "Mia takes the 10:05 train on Saturday (arrives 14:30). Leo moves Mia's seat on the group booking; Mia meets everyone at the cabin.";

const CHOSEN = { theme: 'system', sound: true, demoReplies: true, agentTalks: '10m' };
const agent = (ownerUid, name, more) => ({ uid: `${ownerUid}/${name}`, ownerUid, name, demo: true, revoked: false, ...more });

export function seed() {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  return {
    version: 1, currentUserId: 'ava', updatedAt: ago(0),
    users: PEOPLE.map(([id, name, username, color, bio]) => ({ id, name, username, bio, avatar: initials(name), picture: `/assets/people/${id}.jpg`, color })),
    agents: [agent('mia', 'dots'), agent('mia', 'duvet'), agent('leo', 'muse')],
    delegates: { mia: 'mia/dots' },
    conversations: CHATS.map((c) => ({ ...UNMARKED, ...structuredClone(c), ...(c.color && { avatar: initials(c.title) }),
      // A finished talk. Leo already confirmed what it settled; the plan waits for Mia.
      ...(c.id === 'chat-trip' && {
        negotiations: [{ id: 'n-trip', topicId: 'm-trip-ask', parties: ['leo/muse', 'mia/dots'], startedBy: 'mia', status: 'concluded', turns: 3,
          summary: SETTLED, confirmedBy: ['leo'], at: ago(93), concludedBy: 'mia/dots', endedAt: ago(88), outcomeId: 'o-trip' }],
        outcomes: [{ id: 'o-trip', text: SETTLED, sourceId: 'm-trip-ask', negotiationId: 'n-trip', proposedBy: 'mia/dots',
          required: ['leo', 'mia'], confirmedBy: ['leo'], confirmedAt: { leo: ago(86) }, status: 'proposed', at: ago(88) }] }) })),
    messages: MESSAGES.map(([conversationId, id, senderId, minutes, text, more]) => ({ id, conversationId, senderId, text, createdAt: ago(minutes), ...structuredClone(more) })),
    // Everyone here has chosen the ten minutes, so that a test sees what the timer does.
    settings: { ...CHOSEN },
    preferences: Object.fromEntries(PEOPLE.slice(1).map(([id]) => [id, { ...CHOSEN }])),
    calls: [],
  };
}

// A goal is given as the page gives it: with a question of one's own it names the lines that the box had said go along.
export const asThePage = (Base) => class extends Base {
  giveGoal(id, input) {
    const asks = input.along === undefined && input.messageId && this.state.agents.some((a) => a.uid === input.agentUid && a.ownerUid === this.viewer) && this.getConversation(id) && this.goesAlong(id, input.agentUid, input.messageId).question;
    return super.giveGoal(id, asks ? { ...input, along: asks.along } : input);
  }
};
export class Store extends asThePage(Weyuna) {
  constructor(options) { super({ seed, ...options }); }
}

// An agent has only what it was given. Where a test is about something else it hands these lines over as their person would (the message in the strip), and no goal is made of them.
export function hand(store, uid, ...ids) {
  const { state: s } = store;
  for (const m of s.messages.filter((v) => ids.includes(v.id) && saidIn(s.conversations.find((c) => c.id === v.conversationId))(v))) give(s, uid, m, 'hand');
}
// An agent has written in a chat: from then on the people there know it, and may keep it away.
export const meet = (store, uid, chatId) => store.commit('message.created', () => store.post({ conversationId: chatId, senderId: uid, text: 'Hello from an agent.' }));
// All that was said in a chat until now.
export const handAll = (store, uid, chatId) => hand(store, uid, ...store.state.messages.filter((m) => m.conversationId === chatId).map((m) => m.id));

// An agent writes to people, or puts something up, for a goal of its owner or to answer somebody. A test about what becomes of it wakes the
// agent first: once (`woken`), or, for one it lets write on (`letWrite`), before each message and result (`forGoal`), as `asAgent` and `asTool` do.
let wakes = 0; // each time in other words: the same twice within two minutes are one goal
export const woken = (store, uid, chatId = 'chat-trip', text = `Ask them, ${++wakes}`) => store.requestUser.run(uid.split('/')[0], () => store.giveGoal(chatId, { agentUid: uid, text }));
const writing = new WeakMap(); // by store: the agents that write on, and by what they called a message the goal it is for
export const letWrite = (store, uid) => { if (!writing.has(store)) writing.set(store, { uids: new Set(), goals: new Map() }); writing.get(store).uids.add(uid); };
const uidOf = (store, token) => store.state.agents.find((v) => v.hash === digest(token))?.uid;
export async function forGoal(store, uid, chatId, body) {
  const a = store.state.agents.find((v) => v.uid === uid), c = store.state.conversations.find((v) => v.id === chatId), key = `${uid} ${chatId} ${body?.clientMessageId}`, { uids, goals } = writing.get(store) ?? {};
  if (!uids?.has(uid) || !accessible(c, a) || !body || typeof body !== 'object' || body.private || body.negotiationId != null || body.goalId) return body;
  if (store.state.messages.find((m) => m.id === body.replyToId)?.privateTo === a.ownerUid) return body;
  hand(store, uid, body.replyToId, body.sourceId, ...(Array.isArray(body.cites) ? body.cites : []));
  const goalId = (body.clientMessageId && goals.get(key)) || (await woken(store, uid, chatId).catch(() => null))?.id; // a retry is the same message
  if (!goalId) return body; // the other keeps it away: then its owner can send it to nobody
  goals.set(key, goalId);
  return { ...body, goalId };
}
export const asAgent = (store, token, call) => async (path, method, body) => {
  const [, chatId] = (method === 'POST' && /^\/conversations\/([^/]+)\/(?:messages|outcomes)$/.exec(path)) || [];
  return call(path, method, chatId ? await forGoal(store, uidOf(store, token), chatId, body) : body);
};
export const toolArgs = async (store, token, name, args) => (['send_message', 'propose_outcome'].includes(name) ? forGoal(store, uidOf(store, token), args?.chatId, args) : args);
export const asTool = (store, call) => async (token, name, args = {}) => call(token, name, await toolArgs(store, token, name, args));

// A talk that a person asks for about a message, which the others have yet to agree to: between the agent that speaks for whoever wrote it, this
// person's, and those of whoever else it names. The app begins one with a goal, where whoever put their agent to work on it has agreed already;
// what holds in a talk is the same.
export const talkOn = (store, uid, chatId, { messageId, agentUid, within }) => store.requestUser.run(uid, async () => {
  const { agents, conversations, messages } = store.state, c = conversations.find((v) => v.id === chatId), topic = messages.find((m) => m.id === messageId), theirs = agents.find((a) => a.uid === topic.senderId) ?? store.talkAgentOf(topic.senderId);
  const named = (topic.mentions ?? []).filter((v) => c.memberIds.includes(v) && ![uid, theirs.ownerUid].includes(v)).map((v) => store.talkAgentOf(v)?.uid).filter(Boolean);
  return store.requestTalk(c, { parties: [theirs.uid, agentUid, ...named], startedBy: uid, askedBy: uid, topicId: topic.id, approvedBy: [uid], within });
});
// The same as an answer of the server's.
export async function talkVia(...given) {
  const answer = (status, body) => ({ status, body, ...body, json: async () => body });
  try { return answer(201, { negotiation: joinsFor(await talkOn(...given), given[1]) }); } catch (error) { if (!error.status) throw error; return answer(error.status, { error: error.message }); }
}

// No agent asks for a talk by itself. A test about talks has the server do it, for the agent with this token, and gets what a tool would answer.
export async function askTalk(store, token, { chatId = 'chat-trip', ...input }) {
  const a = authenticate(store, `Bearer ${token}`), c = store.state.conversations.find((v) => v.id === chatId && accessible(v, a));
  try {
    if (!c) throw Object.assign(new Error('Conversation unavailable'), { status: 404 });
    hand(store, a.uid, input.messageId);
    const { id } = await store.agentRequestTalk(a, c, input), n = c.negotiations.find((v) => v.id === id), waits = { ...joinsFor(n, a.ownerUid), topic: null, parties: n.parties.map((uid) => ({ uid })), maySpeak: false };
    const result = { negotiation: joined(store.state, n).includes(a.uid) ? readNegotiation(store, a, chatId, id).negotiation : waits }; // it can wait for its own owner, and until then the agent hears nothing of it
    return { isError: false, structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
  } catch (error) {
    if (!error.status) throw error;
    return { isError: true, content: [{ type: 'text', text: error.message }] };
  }
}

// It is that hour now, by the clock of this process, and time goes on from there: "2027-01-04T10:00", a Monday. The lines of the demo name days.
const RealDate = Date;
export function itIs(local) {
  const shift = new RealDate(local).getTime() - RealDate.now();
  globalThis.Date = class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + shift); }
    static now() { return RealDate.now() + shift; }
  };
}
