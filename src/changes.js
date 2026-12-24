// Who a change concerns: the people whose snapshot it alters, so only they are sent one. The store asks before each commit
// and again right after it, because a few changes take something away (a talk from whoever leaves it) and only the state
// before says from whom. Every answer comes from the functions that decide who may see what; a type not listed here, or an
// answer that cannot be worked out, concerns everyone.
import { goesOutTo, mayRead, negotiationOf, ownerOf, ownersOf, takesPart } from './agents.js';
import { connectionsOf } from './mcp.js';

const only = (uids) => ({ people: new Set(uids), rows: [] });
const chatOf = (s, id) => s.conversations.find((c) => c.id === id);

// The people who see a talk, its turns and its result: the owners of its parties, in its chat.
const talkPeople = (s, c, n) => c.memberIds.filter((uid) => takesPart(s, n, uid));

// The people who see a message, by the rule a snapshot applies. A private note that was just deleted still concerns its
// owner: it leaves their view.
const readers = (s, c, m) => c.memberIds.filter((uid) => (!m.privateTo || m.privateTo === uid) && mayRead(s, c, m, uid));

// Everyone in a chat with this person. An agent is only ever open, heard or a party to a talk in chats its owner is in, so
// this holds everyone who can see any of the owner's agents, whatever the change took out of which chat.
const around = (s, uid) => [uid, ...s.conversations.filter((c) => c.memberIds.includes(uid)).flatMap((c) => c.memberIds)];

const message = (store) => (result) => {
  const s = store.state, m = s.messages.findLast((v) => v.id === result.id), c = chatOf(s, m.conversationId);
  const people = new Set(readers(s, c, m));
  // A turn held for its owner counts in its talk's row for everyone in the talk all the same. What is held there
  // (a turn, or the result the talk would end with) also names, for everyone in the talk, whose approval it waits for, and
  // that ends when its owner sends or drops it: so its leaving concerns them as its arrival did. A note on the talk for its
  // agent's owner is neither, and nobody else is told that there is one.
  if (m.negotiationId && m.held) for (const uid of talkPeople(s, c, negotiationOf(c, m.negotiationId))) people.add(uid);
  // A request that hands a message to its owner's agent is the owner's alone, but making it, ending it or deleting it puts
  // `handedTo` on that message or takes it off, and everyone who reads the message holds that.
  const handed = m.assist?.kind === 'settle' && s.messages.find((v) => v.id === m.assist.targetId);
  if (handed) for (const uid of readers(s, c, handed)) people.add(uid);
  return { people, rows: [] };
};

// What the whole chat sees: who its agents are, and its calls.
const members = (store) => (result) => only(chatOf(store.state, result.conversationId).memberIds);
const mine = () => (result) => only([result.by]);

const RULES = {
  'message.created': message, 'message.forwarded': message, 'message.updated': message, 'message.deleted': message, 'reaction.updated': message,
  'access.changed': members, 'call.started': members, 'call.updated': members, 'call.ended': members,
  // A link shows in nobody's view.
  'invite.created': () => () => only([]),
  'conversation.created': () => (result) => only(result.memberIds),
  'conversation.left': (store) => (result) => only([store.viewer, ...(chatOf(store.state, result.conversationId)?.memberIds ?? [])]),
  // Whom I keep away is mine alone to see. Its owner's view changes only where it has something for me that waits for them to send it.
  'block.changed': (store) => ({ by, uid }) => {
    const s = store.state, forMe = (c, v) => goesOutTo(s, c, v).includes(by);
    const waits = s.conversations.some((c) => c.outcomes?.some((o) => o.heldFor && o.status === 'proposed' && o.proposedBy === uid && forMe(c, o)))
      || s.messages.some((m) => m.held && !m.deleted && !m.negotiationId && m.senderId === uid && forMe(chatOf(s, m.conversationId), m));
    return only(waits ? [by, ownerOf(s, uid)] : [by]);
  },
  // Where I am in is mine alone to see.
  'device.changed': mine,
  // My pin, mute, archive and unread are mine alone; my read position also shows to the members who share theirs with me.
  'conversation.updated'(store) {
    const s = store.state, me = store.viewer, was = new Map(s.conversations.map((c) => [c.id, c.reads?.[me]]));
    return (result) => {
      const c = chatOf(s, result.id), moved = c.reads?.[me] !== was.get(c.id);
      return only(moved && store.sharesReads(me) ? [me, ...c.memberIds.filter((uid) => store.sharesReads(uid))] : [me]);
    };
  },
  // What an agent has read shows to its owner and, where both share read receipts, to the others in the chat.
  'agent.read': (store) => ({ uid, chats }) => {
    const owner = uid.split('/')[0];
    return only([owner, ...(store.sharesReads(owner) ? chats.flatMap((id) => chatOf(store.state, id).memberIds).filter((v) => store.sharesReads(v)) : [])]);
  },
  // A talk drops whoever declines, stops their side or never joined when it concludes: they lose it and its turns, so the
  // parties before the change count as well as those after. Whoever asked for it hears of a decline as unread.
  'negotiation.dropped': () => ({ people }) => only(people),
  'negotiation.changed'(store) {
    const s = store.state, was = new Map(s.conversations.flatMap((c) => (c.negotiations || []).map((n) => [n, [...n.parties]])));
    return (result) => {
      const c = chatOf(s, result.conversationId), n = negotiationOf(c, result.id);
      return only(c.memberIds.filter((uid) => takesPart(s, n, uid) || takesPart(s, { parties: was.get(n) ?? [] }, uid)));
    };
  },
  // A talk's result is for the talk's people; any other is for the chat.
  'outcome.changed': (store) => (result) => {
    const s = store.state, c = chatOf(s, result.conversationId);
    // Whoever was asked into that talk and never joined sees that it is settled, not what; nor hears of a confirm or a decline.
    const n = result.status === 'agreed' && negotiationOf(c, result.negotiationId), missed = n ? ownersOf(s, n.absent ?? []) : [];
    return only(c.memberIds.filter((uid) => mayRead(s, c, result, uid) || missed.includes(uid)));
  },
  // Only the person's own row changes: each device that lists them gets that row, none a snapshot.
  'profile.updated': () => (result) => ({ people: new Set(), rows: [result.id] }),
  // Turning read receipts on or off shows or hides read positions for everyone I share a chat with.
  'settings.updated'(store) {
    const me = store.viewer, shared = store.sharesReads(me);
    return () => only(store.sharesReads(me) === shared ? [me] : around(store.state, me));
  },
  'agent.changed': (store) => (result) => only(around(store.state, store.state.agents.find((a) => a.uid === result.uid).ownerUid)),
  // Connected apps show only to an agent's owner, in the agent's row.
  'oauth.changed'(store) {
    const s = store.state, apps = () => new Map(s.agents.map((a) => [a, JSON.stringify(connectionsOf(s, a.uid))])), was = apps();
    return () => only([...apps()].filter(([a, now]) => now !== was.get(a)).map(([a]) => a.ownerUid));
  },
};

// Call before the change is made; call what it returns with the commit's result right after. The answer is null for
// everyone, or { people: who gets a snapshot, rows: whose own row every device that lists them gets }.
export function concerned(store, type) {
  const guarded = (work) => { try { return work(); } catch (error) { console.error(`Could not tell who ${type} concerns:`, error); return null; } };
  const after = Object.hasOwn(RULES, type) ? guarded(() => RULES[type](store)) : null;
  return (result) => (after ? guarded(() => after(result)) : null);
}
