import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpError, LIVE } from './store.js';
import { LAUGHS, asksOthers, asksSomething, asksWhen, confides, firstName, inOneLine, isAnswer, onClock, openQuestion, reminder, saysSomething, sharedFirst, waitedLong, withNames, withoutForWhom } from '../public/chat-view.js';
import { aboutCard, answersUnder, costsThem, isLine, isRight, isZone, momentIn, nodders, notAsSaid, otherwise, ownLines, ownTime, sameClock, sameThing, sameTime, speaksOf, waitsForTap, yesTo, yesUnder } from './typed-yes.js';
import { asksFor, asksThem, brings, calling as callingBy, callsThem, goes, isKnown, isThing, mayAnswer, once } from '../public/answers.js';

export const digest = (s) => createHash('sha256').update(s).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
const JOURNAL_LIMIT = 1024;
// A negotiation is an exchange between agents that their owners approved; it stays inside its container.
const TURN_LIMIT = 20;
// How many times an agent may answer one message that mentions it, or that it may answer while its owner is away.
const REPLY_LIMIT = 3;
export const negotiationOf = (c, id) => c?.negotiations?.find((n) => n.id === id);
// A talk that somebody's setting is to bring about (takeUp in src/store.js) and nobody has begun. Its asker has the question in the chat and
// no more: how those asked have set that is theirs alone to know.
export const waitsUnbegun = (n) => n.bySetting && !n.openedAt;
const party = (s, c, n, a) => !!n && mayRead(s, c, n, a.uid) && !(waitsUnbegun(n) && n.askedBy === a.uid);
export const ownerOf = (s, uid) => s.agents.find((a) => a.uid === uid)?.ownerUid ?? uid;
// A person's saved setting.
export const settingOf = (s, uid, key) => (uid === s.currentUserId ? s.settings : s.preferences?.[uid])?.[key];
export const ownersOf = (s, uids) => [...new Set(uids.map((uid) => ownerOf(s, uid)))];
export const takesPart = (s, n, uid) => !!n && n.parties.some((p) => ownerOf(s, p) === ownerOf(s, uid));
// The one rule every read path follows. An agents' conversation is visible only to the people taking part in it (the owners of its parties, whatever its status): nobody else in the chat sees the negotiation,
// its turns or its outcome. Nor does anyone but its owner see what an agent proposes before they have sent it (`heldFor`). Whoever came to a group by a link reads from the line that says so (`since`, its
// number), and whoever left reads nothing. What whoever made a group wrote while nobody else had come is for all who come (`alone`, its last number).
// An agent has only what it was given (docs/CARD_AND_CHAT.md, section 4), and nothing its owner cannot read there themselves: what it wrote and put up, what stands between it and its owner, the talks they
// let it in on, and the lines and cards that `state.given` holds for it. Nothing of whoever keeps it away (`lostTo`), and nothing from before it was last disconnected (`from`).
export function mayRead(s, c, item, uid) {
  const a = s.agents.find((v) => v.uid === uid), owner = a?.ownerUid ?? uid, seq = item.seq ?? 0, talk = item.parties ? item : item.negotiationId ? negotiationOf(c, item.negotiationId) ?? null : undefined;
  if (!c.memberIds.includes(owner) || !(seq >= (c.since?.[owner] ?? 0) || seq <= c.alone) || (item.heldFor && ![item.heldFor, item.proposedBy].includes(uid))) return false;
  if (!a) return !item.negotiationId || takesPart(s, talk, uid);
  if (lostTo(s, uid, item)) return false;
  const there = talk === undefined || Boolean(talk && joined(s, talk).includes(uid)), by = item.senderId ?? item.proposedBy, its = there && (item.privateTo ? [by, item.assist?.agentUid].includes(uid) : talk !== undefined || by === uid);
  return (its && isNow(a, item)) || (!item.privateTo && has(s, uid, item.id));
}
// Since the agent was last disconnected. A talk that goes on is of now.
const isNow = (a, item) => (item.parties ? item.endedAt ?? '~' : item.createdAt ?? item.madeAt ?? item.at) > (a.from ?? '');
// What each agent was given in the chats of its owner, and by what: { agent: { ID of a line or a card: 'hand', … } }. It stands here and never on the message, which others are sent whole.
//   hand      its owner gave it that very line or card           question  a line of its owner's own question, which they gave it
//   reply     somebody replied to one of its messages by hand     answer    what somebody asked in that question has answered
//   card      somebody wrote it at one of its cards               box       it was sent with its question under the field (asksMe)
//   talk      a talk it was let in on is about it                 catchup   it was new to its owner, who asked to be caught up
//                                                                 away      it asked its owner while they were away
// What goes by itself, on the right, is `held` back where it sounds like a confidence, and stays so when it is edited to harmless words.
const BY_HAND = ['hand', 'reply', 'card', 'talk'];
export const has = (s, uid, id) => Object.hasOwn(s.given[uid] ?? {}, id) && s.given[uid][id] !== 'held';
export function give(s, uid, item, by) {
  const sure = BY_HAND.includes(by), mine = (s.given[uid] ||= {}), was = mine[item.id];
  if ((was && (!sure || BY_HAND.includes(was))) || ([item.senderId, item.proposedBy].includes(uid) && isNow(s.agents.find((a) => a.uid === uid), item)) || lostTo(s, uid, item)) return;
  mine[item.id] = !sure && confides(item.text) ? 'held' : by;
}
// Disconnected, all it was given ends for it: whatever comes in under its name from now on begins with nothing.
export function forget(s, a) {
  delete s.given[a.uid];
  Object.assign(a, { from: new Date().toISOString(), inboxCursor: s.agentCursor });
}
// Who wrote a copy that was passed on, and when, back to the first: a copy of a copy names only whoever made the one before. Worked out once for each, since it never changes.
const passedOn = new WeakMap();
function writersOf(s, copy) {
  if (!passedOn.has(copy)) {
    const all = [];
    for (let m = copy; m?.forwardedFrom && all.length < 100;) {
      const { senderId, messageId } = m.forwardedFrom;
      m = s.messages.find((v) => v.id === messageId);
      all.push([senderId, m?.createdAt]);
    }
    passedOn.set(copy, all);
  }
  return passedOn.get(copy);
}
// What somebody who keeps this agent away has written, themselves or through an agent of theirs, is lost to it on every route, what it had read before as well; so is a copy that somebody forwarded.
// Once they have let it back (`agentLetBack`: when they had written their last line until then), only what they write from then on comes to it.
export const lostTo = (s, uid, item) => {
  const lost = (by, at) => { const who = ownerOf(s, by), back = s.agentLetBack?.[who]?.[uid]; return who !== ownerOf(s, uid) && (keptAway(s, who, uid) || (Boolean(back) && !(at > back))); }, by = item.senderId ?? item.proposedBy;
  return Boolean(by && lost(by, item.createdAt ?? item.at)) || Boolean(item.forwardedFrom && s.agentBlocks && writersOf(s, item).some(([who, at]) => lost(who, at)));
};
// So does a row that filled itself with what somebody confided in answer to the question (takeLines in src/store.js), which does not go to an agent.
// On a card that others have made, a row of theirs keeps their name and none of their words: one that begins with it, with a colon or without; also one they share with somebody, and a line
// under it that names nobody. The first line says what the card is about, unless it is such a row itself, "Ava: the cloth".
export const hidesRow = (s, o, uid, who) => who !== ownerOf(s, uid) && (lostTo(s, uid, { senderId: who, createdAt: o.at }) || Boolean(o.lines?.[who]?.some((id) => { const m = s.messages.find((v) => v.id === id); return m && confides(m.text) && !has(s, uid, id); })));
function hush(s, c, o, uid) {
  const kept = c.memberIds.filter((who) => hidesRow(s, o, uid, who));
  if (!kept.length) return o.text;
  const names = namesIn(s, c), low = (v) => v.toLowerCase(), called = kept.flatMap((who) => names[who]), speaks = (text, uids) => uids.some((who) => speaksOf(text, who, names));
  let under = false;
  return o.text.split('\n').map((row, i) => {
    const [, label = '', sign = ''] = /^([^:：]+)([:：])/.exec(row) ?? [], [mark] = /^[\s\d.)、•·*–—-]*/.exec(row), first = i > 0 && called.find((name) => low(row.slice(mark.length)).startsWith(low(name)) && !(/^\w/.test(name) && /^\p{L}/u.test(row.slice(mark.length + name.length))));
    const hers = i > 0 ? speaks(label, kept) : called.some((name) => low(label.trim()) === low(name));
    under = hers || Boolean(first) || (under && !speaks(label, c.memberIds));
    return hers ? `${label}${sign}${sign === ':' ? ' ' : ''}…` : first ? `${row.slice(0, mark.length + first.length)} …` : under ? '…' : row;
  }).join('\n');
}
// What a goal brings along: the message its owner handed over, or the card, and then nothing of the line under it; what was new to them (`since` to `upTo`, by default all that was there); the rest by passOn.
function bringsAlong(s, c, goal) {
  const { agentUid: uid, targetId = goal.assist.about, replaces, since, upTo = goal.seq } = goal.assist, said = s.messages.filter(saidIn(c)), card = replaces && c.outcomes?.find((o) => o.id === replaces), about = !card && said.find((m) => m.id === targetId);
  if (card || about) give(s, uid, card || about, 'hand');
  if (since == null) return;
  const news = said.filter((m) => newTo(s, c, goal.privateTo, m, since, upTo)), from = news[0]?.createdAt;
  for (const m of news) give(s, uid, m, 'catchup');
  for (const o of c.outcomes ?? []) if (!o.negotiationId && !o.heldFor && mayRead(s, c, o, goal.privateTo) && [o.at, o.agreedAt, o.endedAt].some((at) => at >= from && at <= goal.createdAt)) give(s, uid, o, 'catchup');
}
// What this person had not read between these two numbers, of what others there wrote.
export const newTo = (s, c, uid, m, since, upTo) => m.seq > since && m.seq <= upTo && ownerOf(s, m.senderId) !== uid && mayRead(s, c, m, uid);
// Of a question their owner put to this group themselves, all that asks. What those asked have answered goes by its owner's tap alone (`shown`), with the question or later, for nobody there sees that an agent collects; of what an agent
// asks itself the plain answers go by themselves (`linked`), and the others by such a tap.
function passOn(s, c) {
  for (const goal of s.messages.filter((m) => (m.assist?.asked || m.assist?.shown) && m.conversationId === c.id && hears(s, m))) {
    const { agentUid, shown = {}, asked, targetId } = goal.assist, fresh = Object.keys(shown).filter((id) => !Object.hasOwn(s.given[agentUid] ?? {}, id));
    if (!isNow(s.agents.find((a) => a.uid === agentUid), goal)) continue;
    const q = asked && s.messages.find((m) => m.id === targetId)?.senderId === goal.privateTo ? questionBehind(s, goal) : null;
    for (const m of q?.lines ?? []) give(s, agentUid, m, 'question');
    for (const m of Object.values(q?.answers ?? {}).flatMap((v) => v.told)) if (confides(m.text)) give(s, agentUid, m, 'answer'); // which holds it back, for good; what they had tapped its question away for goes nowhere
    if (fresh.length) for (const m of s.messages) if (fresh.includes(m.id)) give(s, agentUid, m, 'answer');
  }
}
// Every change to a message passes here before any agent is told of it. `away`: whether this agent answers for its owner now, who is not there.
function handOver(s, c, m, type, away) {
  if (m.negotiationId || m.system || m.call) return;
  if (m.privateTo) return m.assist && type === 'message.created' ? bringsAlong(s, c, m) || passOn(s, c) : undefined;
  for (const a of s.agents.filter((v) => v.uid !== m.senderId && accessible(c, v))) {
    if (type === 'message.updated') afterEdit(s, c, m, a);
    else if (!m.deleted) {
      saidTo(s, c, m, a);
      if (m.also === a.ownerUid && away(a)) give(s, a.uid, m, 'away');
    }
  }
  passOn(s, c);
}
// What is said to an agent: under one of its messages, by hand or by the box, or at one of its cards.
function saidTo(s, c, m, a) {
  if (m.declines && c.outcomes.find((o) => o.id === m.declines)?.proposedBy === a.uid) give(s, a.uid, m, 'card');
  if (repliesTo(s, m, a)) give(s, a.uid, m, m.linked ? 'box' : 'reply');
}
// A change leaves a line, or a card that others put up, with an agent only while a goal on it is open; after that it takes it away.
function afterChange(s, c, o, a) {
  if (has(s, a.uid, o.id) && !s.messages.some((g) => g.assist?.agentUid === a.uid && g.conversationId === c.id && !g.deleted && !g.assist.ended && (g.assist.replaces === o.id || g.assist.since != null))) delete s.given[a.uid][o.id];
}
function afterEdit(s, c, m, a) {
  const by = s.given[a.uid]?.[m.id];
  if (!by || by === 'held') return;
  if (by === 'answer') shownAnew(s, m, a);
  const on = s.messages.some((g) => g.assist?.agentUid === a.uid && g.conversationId === c.id && !g.deleted && !g.assist.ended && ([g.assist.targetId, g.assist.about].includes(m.id) || answersGoal(s, g, m) || (by === 'catchup' && g.assist.since != null)));
  if (!BY_HAND.includes(by) && confides(m.text)) s.given[a.uid][m.id] = 'held';
  else if (!on) delete s.given[a.uid][m.id]; // what its owner gave with a tap for a goal that goes on comes back with passOn
}
// Its owner tapped for the words that stood there: other words are theirs to give anew, unless they are plainly an answer.
function shownAnew(s, m, a) {
  for (const g of s.messages) if (g.assist?.shown?.[m.id] && g.assist.agentUid === a.uid && !goes(behind(s, g)?.lines.map((v) => v.text).join('\n') ?? '', m.text)) delete g.assist.shown[m.id];
}
// What a person asks somebody themselves: in a group with their name. Not under a quote, with a file or in what was forwarded.
const asksOwner = (c, m, who) => asksSomething(m.text) && !m.replyToId && !m.attachments?.length && !m.forwardedFrom && (c.type === 'direct' || Boolean(m.mentions?.includes(who)));
// Whether "Also to {who}'s AI" stands over this line of `uid` (`awayFirst`; the page asks the same, `stands` in public/app.js). It does also while `who` is there, or anybody could read off the field whether they are; the line goes only
// while they are not. Never while the question of an agent waits for its writer there: then an empty place says that the line goes to nobody's.
export const standsAlso = (s, c, who, uid, m) => asksOwner(c, m, who) && !confides(m.text) && !asksMe(s, c, uid, c.preferences?.[uid]?.passed).length;
// Who wants a card otherwise while an agent is still to bring another for it: { uid, agent, goal?, own?, told? }. Until that one comes the card stays as it is, and is asked about as before: nobody but that
// person (`uid`, whoever looks) knows of it, for their words may have been about something else. All of them do (`told`, by `wish` on the card) where they had relied on that person's yes, where a talk is open
// again for it, or where the words were a message in the chat; then they are asked nothing meanwhile. Null once nothing is coming any more, for the goal is over, or the talk.
export function wishOn(s, c, o, uid) {
  if (o.status !== 'proposed' || o.heldFor) return null;
  const by = o.required.includes(o.wish) && o.wish, n = negotiationOf(c, o.negotiationId);
  if (n) return by && LIVE.includes(n.status) ? { uid: by, told: true, agent: n.parties.find((v) => ownerOf(s, v) === by) ?? n.parties[0] } : null;
  const forIt = (id) => { for (let v = c.outcomes.find((w) => w.id === id), steps = 0; v && steps < 100; v = c.outcomes.find((w) => w.id === v.replaces), steps += 1) if (v === o) return true; return false; };
  const going = (m) => m.assist?.replaces && m.conversationId === c.id && !m.deleted && (m.assist.ended ? c.outcomes.some((v) => v.id === m.assist.outcomeId && v.heldFor && v.status === 'proposed') : !(Date.parse(m.assist.deadline) <= Date.now())) && forIt(m.assist.replaces);
  // A told wish is with the agent that has the card; anybody else's goal for it is a wish of their own, which nobody else knows of.
  const goal = by && s.messages.findLast((m) => m.assist?.agentUid === o.proposedBy && going(m)), mine = !goal && o.required.includes(uid) && !o.confirmedBy.includes(uid) && s.messages.findLast((m) => m.privateTo === uid && going(m));
  return goal ? { uid: by, told: true, agent: goal.assist.agentUid, goal: goal.id, own: goal.privateTo === by } : mine ? { uid, agent: mine.assist.agentUid, goal: mine.id, own: true } : null;
}
// Whether a card that is out is about the matter of one that somebody wanted otherwise (`was`), and newer: it came in its place, or it is about the same message and like it,
// with a time where that had one and a list where that was one. And it speaks of the same thing: whoever puts up a second card on a message has it stand in the place of
// their first, also where the one is the stall and the other hot pot.
export function onMatter(s, c, was, o) {
  if (o.over?.includes(was.id)) return true; // somebody said so
  if (o === was || o.heldFor || o.at < (was.endedAt ?? was.at)) return false;
  const list = o.text.includes('\n'), names = c.memberIds.flatMap((uid) => [actor(s, uid).displayName, firstName(actor(s, uid).displayName)]);
  if (!list && !sameThing(o.text, was.text, names)) return false;
  for (let v = o, steps = 0; v?.replaces && steps < 100; v = c.outcomes.find((w) => w.id === v.replaces), steps += 1) if (v.replaces === was.id) return true;
  return o.sourceId === was.sourceId && !o.negotiationId && Boolean(o.due) === Boolean(was.due) && list === was.text.includes('\n');
}
export const outcomesFor = (s, c, uid) => (c.outcomes || []).filter((o) => mayRead(s, c, o, uid));
// The other cards, the newest last, of which I am asked whether they still stand as I say yes to this one (`o`): they wait for somebody's yes, ask nobody whom this one does not ask, and came
// before it, or before I send it. Whether two cards are one matter no words tell for sure, so I say it, and until I do both stand. Not the one that this came in place of: there I have said it. Nor where they cannot be
// one: who brings what, and the day of the stall; or once the hour of that one is over.
export function besides(s, c, o, me) {
  const here = (uid) => c.memberIds.includes(uid), isList = ({ text }) => text.includes('\n');
  return outcomesFor(s, c, me).filter((v) => v !== o && v.id !== o.replaces && v.status === 'proposed' && !v.heldFor && !waitedLong(v) && !(Date.parse(v.due) <= Date.now()) && isList(v) === isList(o) && (o.heldFor || v.at < o.at) && mayDo(s, c, v, me).some((may) => ['decline', 'keep'].includes(may))
    && v.required.every((uid) => o.required.includes(uid) || !here(uid)) && v.required.some((uid) => here(uid) && !v.confirmedBy.includes(uid) && !v.unsaid?.includes(uid))).sort((a, b) => a.at.localeCompare(b.at));
}
// What someone asked about a result can still do: say yes; want it otherwise, also after their yes; have it go on without them; or call
// it off for everyone, which takes a yes of theirs, or having put it up. Who put it up may also go ahead without those who have not
// answered, once somebody else has said yes. A day after its time it stays as it is. What only the agent's
// owner has goes out with their yes, or never once the agent may not say it here any more: it was taken out, or someone wants to hear it from them.
// Whoever has said nothing for a list (`unsaid`) gives it their line, a message of theirs (takeLines), and no yes.
export function mayDo(s, c, o, uid) {
  if (!o.required.includes(uid)) return [];
  const yes = o.confirmedBy.includes(uid), mine = ownerOf(s, o.proposedBy) === uid, live = ['proposed', 'agreed'].includes(o.status) && !(Date.parse(o.due) + DAY <= Date.now());
  if (o.heldFor) {
    if (live && accessible(c, s.agents.find((v) => v.uid === o.proposedBy)) && !wantsOwner(s, c, o)) return ['confirm', 'decline', 'cancel'];
    return ['proposed', 'expired'].includes(o.status) ? ['cancel'] : [];
  }
  // One that I put up by hand and that came to nothing: another time takes its place, or it is off.
  if (o.status === 'declined' && o.proposedBy === uid) return ['cancel'];
  // Whoever wants it otherwise waits for the new one, and may keep this after all. So do the others where they know of it.
  const wish = wishOn(s, c, o, uid);
  if (wish) return !live ? [] : (uid === wish.uid ? ['keep', mine && 'cancel'] : ['leave', (yes || mine) && 'cancel']).filter(Boolean);
  const waits = mine && o.status === 'proposed' && o.confirmedBy.some((who) => who !== uid) && o.required.some((who) => who !== uid && !o.confirmedBy.includes(who));
  if (o.unsaid?.includes(uid)) return live && o.status === 'proposed' ? ['say', ...(mine ? [waits && 'without', 'cancel'] : [])].filter(Boolean) : [];
  // Their row holds what they typed: they may put another in its place (a message with `line`), or say that it was none.
  const own = o.text.includes('\n') && (o.lines?.[uid]?.length || o.typed?.[uid]);
  return live ? [!yes && 'confirm', 'decline', 'leave', waits && 'without', (yes || mine) && 'cancel', own && 'line'].filter(Boolean) : [];
}
// What each of those asked has typed that can only mean yes to this result: { uid: message }. Read under the last question its agent put to
// them, or under the card itself once it waits for them. It has to be all they sent since, none of it a reply to something else, and each line
// a reply to the question where it may be meant for what somebody else wrote: 好的 may be for the photos their friend wants. In a chat of two
// that is anything but a laugh, in a group what asks something, names them, or comes from whoever has them asked; and before the question what
// waited for an answer already: for ten minutes, and under a card, which can come at any moment, for a day, but for what was asked of all and
// somebody else has answered.
// Where the card waits for them alone and they wrote straight under it (`under`), a yes can mean nothing else, whatever it is about: there a
// talk's result counts as well, which has its time in words.
// shortcut: else only a result with its time as `due`; a yes it misses costs a tap.
const WANTS = /一下|[给发帮]我|记得|别忘|\b(?:please|send|remember|don'?t forget)\b/i;
export function typedYeses(s, c, o) {
  if (o.status !== 'proposed' || Date.parse(o.due) <= Date.now()) return {};
  const all = s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.negotiationId && !m.system && !m.deleted), nameOf = (uid) => actor(s, uid).displayName;
  const by = [o.proposedBy, ownerOf(s, o.proposedBy)].flatMap((uid) => [nameOf(uid), firstName(nameOf(uid))]), names = [...by, ...c.memberIds.flatMap((uid) => [nameOf(uid), firstName(nameOf(uid))])];
  const zone = settingOf(s, ownerOf(s, o.proposedBy), 'timeZone'), missing = o.required.filter((uid) => !o.confirmedBy.includes(uid) && !o.unsaid?.includes(uid)), others = [...s.messages.filter((m) => m.conversationId === c.id && !m.deleted), ...(c.negotiations ?? []), ...c.outcomes].filter((v) => ![o.id, o.negotiationId].includes(v.id));
  // What this person sees between the card and that line of theirs, but for what they wrote there themselves.
  const between = (uid, line) => others.some((v) => (v.privateTo ? v.privateTo === uid : v.senderId !== uid) && mayRead(s, c, v, uid) &&
    (v.senderId && !v.privateTo ? v.seq > o.seq && v.seq < line.seq : [v.createdAt, v.at, v.agreedAt, v.endedAt].some((at) => at >= o.at && at <= line.createdAt)));
  const typed = (uid) => {
    const q = o.heldFor && all.findLast((m) => m.senderId === o.proposedBy && (c.type === 'direct' || m.mentions?.includes(uid) || all.some((v) => v.id === m.replyToId && v.senderId === uid)));
    const question = o.heldFor ? q?.text : o.text, at = o.heldFor ? q?.createdAt : o.at, hers = [nameOf(uid), firstName(nameOf(uid))];
    if (!question || (o.heldFor && hers.some((name) => o.text.includes(name)) && ![...hers, `@${uid}`].some((name) => question.includes(name)))) return null; // the card says no more than the question
    const theirs = (m) => ownerOf(s, m.senderId) === uid, since = q ? all.slice(all.indexOf(q) + 1) : all.filter((m) => m.seq > o.seq), said = since.filter(theirs);
    if (!o.heldFor && said.length && Date.parse(said[0].createdAt) - Date.parse(o.at) < 5_000) return null; // nobody reads a card and answers it so soon: that line crossed with it
    const under = !o.heldFor && missing.length === 1 && said.length > 0 && !between(uid, said.at(-1)), before = q ? all.slice(0, all.indexOf(q)) : under ? all.filter((m) => m.seq <= o.seq) : [];
    if (!under && (!o.due || o.negotiationId || uid === ownerOf(s, o.proposedBy))) return null;
    if (o.heldFor && !sameClock(o.due, zone, settingOf(s, uid, 'timeZone') ?? zone)) return null; // three o'clock is another hour where they are, and their card says which
    const toHer = (m) => c.type === 'direct' || m.mentions?.includes(uid) || hers.some((name) => m.text.includes(name));
    const meant = (m) => !theirs(m) && (m.call || m.attachments?.length || /[\p{L}\p{N}]/u.test(m.text.replace(LAUGHS, ''))) && (toHer(m) || m.call || asksSomething(m.text) || by.includes(nameOf(m.senderId)));
    const answered = (m) => before.some((v) => v.seq > m.seq && ![uid, ownerOf(s, m.senderId)].includes(ownerOf(s, v.senderId)) && isAnswer(v, m.text)), age = (m) => Date.parse(at) - Date.parse(m.createdAt);
    // Whoever put the card up can have asked for something else as well, their agent too.
    const goal = s.messages.find((m) => m.assist?.outcomeId === o.id)?.id, same = (m) => (under && m.id === o.sourceId) || (m.senderId === o.proposedBy && (!under || m.replyToId === o.sourceId || (goal && m.goalId === goal)));
    const waited = before.slice(before.findLastIndex(theirs) + 1).some((m) => !same(m) && (age(m) < 600_000 || (under && age(m) < DAY && (toHer(m) || m.call || !answered(m)))) && meant(m) && (m.call || asksSomething(m.text) || WANTS.test(m.text)));
    if (!said.length || said.some((m) => m.senderId !== uid || m.call || m.forwardedFrom || m.attachments?.length || ((m.replyToId && m.replyToId !== q?.id) || ((!m.replyToId || m.linked) && (waited || since.slice(0, since.indexOf(m)).some(meant)))))) return null;
    const about = { names, hers, asker: alone(s, c, by), asked: at, typed: said.at(-1).createdAt, zone, due: o.due, matter: q && all.slice(Math.max(0, all.indexOf(q) - 30), all.indexOf(q)).map((m) => m.text).join('\n') };
    const words = said.map((m) => m.text).join('\n');
    return (under ? yesUnder(question, words, about) || (o.look && isRight(question, words, about)) : yesTo(question, words, about) && (!o.heldFor || sameTime(question, o.text, about))) ? said.at(-1) : null;
  };
  // While another is to come for it (wishOn), 可以 may be for that one, or for the wish.
  return Object.fromEntries(missing.filter((uid) => !wishOn(s, c, o, uid)).map((uid) => [uid, typed(uid)]).filter(([, m]) => m));
}
// A result that came in place of one somebody wanted otherwise, at the very moment they had named for it at 换到什么时候？, has their yes: { uid: message }. What
// they typed in the chat has none, a time or a question: it brings the card back, and that asks them. Not once they have done anything since:
// written, sent a voice message or a photo, been in a call here, or left and come back. Nor where others are asked than before, nor while it is theirs
// to send.
export function ownTimes(s, c, o) {
  const was = o.status === 'proposed' && Date.parse(o.due) > Date.now() && c.outcomes.find((v) => v.id === o.replaces), uid = was && (was.declinedBy ?? was.wish), zone = uid && settingOf(s, uid, 'timeZone');
  if (!zone || o.heldFor === uid || o.confirmedBy.includes(uid) || [...o.required].sort().join() !== [...was.required].sort().join()) return {};
  const m = wishFor(s, c, was, uid);
  return m && ownTime(was.text, o.text, m.text, { ...wishAbout(s, c, was, uid, m), at: o.at, due: o.due }) ? { [uid]: m } : {};
}
// Whether what somebody named there will be their yes once this talk comes back with just that: then it is settled without asking them again.
export function willSettle(s, c, n, uid) {
  const was = c.outcomes?.findLast((o) => o.negotiationId === n.id), m = was?.due && (was.declinedBy ?? was.wish) === uid && settingOf(s, uid, 'timeZone') && [...ownersOf(s, n.parties)].sort().join() === [...was.required].sort().join() && wishFor(s, c, was, uid);
  return Boolean(m && !waitsForTap(was.text, wishAbout(s, c, was, uid, m)) && momentIn(m.text, { ...wishAbout(s, c, was, uid, m), card: was.text }));
}
const wishAbout = (s, c, was, uid, m) => { const nameOf = (v) => [actor(s, v).displayName, firstName(actor(s, v).displayName)];
  return { names: c.memberIds.flatMap(nameOf), hers: nameOf(uid), mine: alone(s, c, nameOf(uid)), typed: m.createdAt, zone: settingOf(s, uid, 'timeZone'), before: was.due, sheet: Boolean(was.due) }; };
// The words they wrote there, as long as those can still count.
function wishFor(s, c, was, uid) {
  const theirs = s.messages.filter((m) => m.conversationId === c.id && m.senderId === uid && !m.deleted && !m.system && !m.call), at = theirs.findLastIndex((m) => m.declines === was.id || m.assist?.replaces === was.id), m = theirs[at];
  if (!m || m.text.length > 200 || m.forwardedFrom || m.attachments?.length || !mayRead(s, c, m, uid) || theirs.slice(at + 1).some((v) => v.attachments?.length || /[\p{L}\p{N}]/u.test(v.text.replace(LAUGHS, ''))) ||
    s.messages.some((v) => v.conversationId === c.id && v.call?.participants?.includes(uid) && v.createdAt > m.createdAt) || s.calls.some((v) => v.conversationId === c.id && !v.endedAt && v.participants?.includes(uid))) return null;
  // The demo takes up what somebody typed in the chat as their wish; and what they changed or took back there since may have been that.
  if (s.messages.some((v) => v.conversationId === c.id && v.senderId === uid && !v.privateTo && !v.declines && !v.system && !v.call && v.seq > was.seq && (v.deleted || v.editedAt || v.text === m.text))) return null;
  return m;
}
// Whether what this person is about to tell an agent of theirs is about this card, which waits for their yes (aboutCard). One that it showed them first has nobody else's yes to
// lose: there all is, 写短一点 or 加上椅子, but what is to be asked of the others.
export const tellsCard = (s, c, o, uid, words) => (o.heldFor ? !asksOthers(words) : aboutCard(words, o.text, { names: c.memberIds.flatMap((v) => [actor(s, v).displayName, firstName(actor(s, v).displayName)]), asked: o.at, typed: new Date().toISOString(), zone: settingOf(s, uid, 'timeZone'), due: o.due }));
// Whether a result is at another time than this person had told an agent of theirs on the matter before it came, by the last words there that gave one (notAsSaid).
export function offWhatISaid(s, c, o, uid) {
  if (!o.due) return null;
  const told = s.messages.filter((m) => m.conversationId === c.id && m.senderId === uid && m.privateTo === uid && m.assist && m.text && !m.deleted && m.createdAt <= o.at && (m.assist.targetId === o.sourceId || [m.assist.negotiationId, m.assist.outcomeId].some((v) => v && [o.id, o.negotiationId].includes(v))));
  const names = c.memberIds.flatMap((v) => [actor(s, v).displayName, firstName(actor(s, v).displayName)]);
  for (const m of told.reverse()) { const off = notAsSaid(m.text, o.text, { names, typed: m.createdAt, zone: settingOf(s, uid, 'timeZone'), due: o.due }); if (off !== undefined) return off; }
  return null;
}
// Whether somebody has typed a no, or another time, under a result that waits for their tap. The card says to them alone that it goes on waiting. Not
// what replies to something else, nor what they wrote once another card or somebody's question had come between, nor a long text: it is read anew for
// every view of theirs. Once it is agreed, and has a time, a no they type since: their last twenty lines.
export function typedOtherwise(s, c, o, uid) {
  const settled = o.status === 'agreed', from = settled ? o.agreedAt : o.at;
  if (settled && !(o.due && from)) return false;
  const until = Math.min(...c.outcomes.filter((v) => v !== o && v.at >= from && v.seq >= o.seq && v.required.includes(uid) && !v.heldFor).map((v) => v.seq)); // the next card that asks them
  const since = s.messages.filter((m) => m.conversationId === c.id && m.seq > o.seq && (!settled || m.createdAt > from) && m.seq <= until && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted);
  const asked = since.findIndex((m) => ownerOf(s, m.senderId) !== uid && asksSomething(m.text)), names = c.memberIds.flatMap((v) => [actor(s, v).displayName, firstName(actor(s, v).displayName)]);
  return (asked < 0 ? since : since.slice(0, asked)).filter((m) => m.senderId === uid && m.text.length <= 200 && !m.forwardedFrom && [null, undefined, o.sourceId].includes(m.replyToId)).slice(-20)
    .some((m) => otherwise(o.text, m.text, { names, asked: o.at, typed: m.createdAt, zone: settingOf(s, uid, 'timeZone'), due: o.due, settled }));
}
// The question of a goal, whom it asks, and what each here typed since: all they have sent. `sure`: all of it is an answer to this; if somebody else asked something before they
// wrote, each line of it is a reply to the question. Null for a goal that asks nobody.
function wroteFor(s, c, goal) {
  const q = goal?.assist.asked && questionBehind(s, goal), owner = goal?.privateTo;
  if (!q) return null;
  const all = s.messages.filter((m) => m.conversationId === c.id && !m.privateTo && !m.negotiationId && !m.system && !m.deleted), since = all.slice(all.findIndex((m) => m.id === q.lines.at(-1).id) + 1);
  const asks = new Set([...q.lines, ...askedOn(s, goal)].map((m) => m.id)), plain = (m) => !m.senderId.includes('/') && !m.call && !m.forwardedFrom && !m.attachments?.length;
  const wrote = Object.fromEntries(c.memberIds.map((uid) => {
    const mine = since.filter((m) => ownerOf(s, m.senderId) === uid), apart = since.slice(0, Math.max(since.indexOf(mine[0]), 0)).some((m) => !asks.has(m.id) && (m.call || asksSomething(m.text)));
    const told = uid === owner ? s.messages.filter((m) => m.assist?.agentUid === goal.assist.agentUid && m.conversationId === c.id && !m.deleted) : []; // she sends the list, and may have told only her agent
    return [uid, { lines: [...mine.filter(plain), ...told].map((m) => m.text), sure: mine.every((m) => plain(m) && (!apart || (!m.linked && asks.has(m.replyToId)))) }];
  }));
  return { question: q.lines.map((m) => m.text).join('\n'), asked: q.asked, wrote };
}
// Of those its owner asked, whose own words in a list are their yes to it (ownLines): nobody taps for what they typed.
export function inOwnWords(s, c, goal, { text, due }) {
  const w = due ? null : wroteFor(s, c, goal);
  return w ? ownLines(text, w.question, w.wrote, namesIn(s, c)).filter((uid) => w.asked.includes(uid)) : [];
}
// Whom a list asks for a yes, null for everybody (nodders).
export function asksToNod(s, c, goal, o) {
  const w = wroteFor(s, c, goal), written = Object.keys(o.lines ?? {}).filter((uid) => o.lines[uid].length);
  return nodders(o.text, w?.question ?? s.messages.find((m) => m.id === o.sourceId)?.text ?? '', w?.wrote ?? {}, namesIn(s, c), written);
}
// Whether it only asks them to look it over, for nothing is settled by it: it names whom it asks, all of them, and everybody else has their own words in it. `nods`: from asksToNod.
export const isLook = (s, c, nods, { text, due, required, proposedBy, unsaid = [] }) => Boolean(nods) && !due && !costsThem(text, nods, namesIn(s, c)) && required.every((uid) => uid === ownerOf(s, proposedBy) || unsaid.includes(uid) || speaksOf(text.slice(text.indexOf('\n')), uid, namesIn(s, c)));
const sharedIn = (s, c) => sharedFirst(c.memberIds.map((uid) => actor(s, uid).displayName));
// Of these names, those that tell who is meant: not the first name of two people there.
const alone = (s, c, names) => names.filter((name) => !sharedIn(s, c).has(name.toLowerCase()));
// What this chat calls somebody.
export const calledIn = (s, c, uid) => { const name = actor(s, uid).displayName; return alone(s, c, [firstName(name)])[0] ?? name; };
// What a list may call each of them; the second is what the chat does.
export const namesIn = (s, c) => Object.fromEntries(c.memberIds.map((uid) => [uid, [actor(s, uid).displayName, calledIn(s, c, uid), firstName(actor(s, uid).displayName), uid]]));
// 小雅：蜡烛, as people write into a list.
const unlabelled = (s, m) => { const [, label, rest] = /^([^:：\n]{1,40})[:：]([^]+)$/.exec(m.text) ?? []; return label && namesIn(s, s.conversations.find((c) => c.id === m.conversationId))[m.senderId]?.some((name) => name.toLowerCase() === label.trim().toLowerCase()) ? rest.trim() : m.text; };
// Plainly an answer, by the judge; and as a reply to who brings what also one thing alone that it knows: 蜡烛, not 感冒.
const plainlyTo = (s, question, m) => { const text = unlabelled(s, m).replace(/^(?:and|plus|also|还有|另外|再加)[\s,，]*/iu, ''); return goes(question, text) || (asksFor(question) === 'things' && isKnown(text) && !/[\n、，,;；+＋&和]|\p{sc=Han}\s|\band\b/iu.test(text)); };
// Whether this message is given to a list, whose agent reads it there: a reply to what that agent asked for it, whatever it says, for that it has anyway; and one to the question of a person that is plainly an answer.
// Any other is offered to its writer, where they have no row yet (offeredLine). A laugh or a face alone is none, nor is what was said at another card.
export function answersList(s, o, m) {
  const to = s.messages.find((v) => v.id === m.replyToId && !v.deleted), goal = s.messages.find((v) => v.assist?.outcomeId === o.id)?.id;
  return !m.linked && !m.declines && /[\p{L}\p{N}]/u.test(m.text.replace(LAUGHS, '')) && Boolean(to) && ((to.id === o.sourceId && (to.senderId.includes('/') || plainlyTo(s, to.text, m))) || (to.senderId === o.proposedBy && (to.replyToId === o.sourceId || (goal && to.goalId === goal))));
}
// Whether it has their line for that list. What they wrote without replying does only where it can be meant for nothing else: an answer that puts nothing off (isLine), and is not
// said to somebody else here than whoever asks.
export function lineIn(s, o, m, question) {
  if (answersList(s, o, m)) return true;
  const asks = [o.proposedBy, s.messages.find((v) => v.id === o.sourceId)?.senderId].filter(Boolean).map((uid) => ownerOf(s, uid)), text = m.text.trimStart().toLowerCase();
  const others = Object.entries(namesIn(s, s.conversations.find((v) => v.id === m.conversationId))).filter(([uid]) => !asks.includes(uid)).flatMap(([, names]) => names);
  return text !== '' && isAnswer(m, question) && isLine(m.text, question) && !others.some((name) => text.startsWith(`@${name.toLowerCase()}`));
}

// Whether a line that stands in its writer's row, and was reworded there, stays: a tap of theirs was for the words that stood there then.
export const staysIn = (s, o, m, question) => answersList(s, o, m) || plainlyTo(s, question, m);

// What somebody whose row is still open has typed here since the question of that list and that sounds like their line, the last of it: a day where it asks for one, else what says that they bring something, or
// a thing or two that stand right under the card; or what they replied to the question that is not plainly an answer (one that is went in as it was sent: what stood in the row and no longer does they took out themselves). Nobody knows whether it was meant for the list: it is offered to them alone, and goes in with their tap.
export function offeredLine(s, c, o, uid) {
  const q = o.unsaid?.includes(uid) && s.messages.find((m) => m.id === o.sourceId), said = saidIn(c), under = q && s.messages.find((m) => said(m) && m.seq > o.seq);
  return (q && s.messages.findLast((m) => m.senderId === uid && said(m) && m.seq > q.seq && !m.forwardedFrom && m.text.length <= 120 && (m.replyToId && !m.linked ? m.replyToId === q.id && (m.editedAt || !answersList(s, o, m)) && mayAnswer(q.text, m.text, true) !== false : asksWhen(q.text) ? answersUnder(q.text, m.text) : brings(m.text) || (m === under && isThing(m.text))) && lineIn(s, o, m, q.text))) || null;
}

// The agent that comes back with a new result once this person wants one otherwise: their own in the talk it came of, else the one that put it up.
// A talk goes on only with everyone's agent as it was: none removed since, or gone with its owner, or kept away from this person or by them.
// Where there is none, their words are for the people.
export function takesOn(s, c, o, uid) {
  const n = negotiationOf(c, o.negotiationId), agents = s.agents.filter((v) => (n ? n.parties.includes(v.uid) && o.required.includes(v.ownerUid) : v.uid === o.proposedBy));
  const a = agents.find((v) => !n || v.ownerUid === uid), apart = (who, v) => who !== v.ownerUid && keptAway(s, who, v.uid);
  const out = (v) => !accessible(c, v) || !mayRead(s, c, o, v.uid);
  return a && !agents.some((v) => out(v) || apart(uid, v)) && !(a.ownerUid === uid && o.required.some((who) => apart(who, a))) ? a : null;
}
// Only those who approve join a talk: their agents take turns. A party whose owner has not approved yet is only invited, and
// someone who declines is no longer a party at all. Talks from before requests carry no approvals: everyone in them joined.
export const joined = (s, n) => (n.approvedBy ? n.parties.filter((p) => n.approvedBy.includes(ownerOf(s, p))) : n.parties);
const speaks = (s, n, a) => !!n && joined(s, n).includes(a.uid);
// What an agent wrote in a talk that carries personal details is held for its owner. While it is, the open talk waits for
// that person: `awaited` names them, for the people's card and for the agents.
const heldIn = (n, a) => (m) => m.negotiationId === n.id && m.held && !m.deleted && (!a || m.senderId === a.uid);
export function awaited(s, n) {
  if (n.status !== 'open') return [];
  const speakers = joined(s, n);
  return [...new Set(s.messages.filter(heldIn(n)).filter((m) => speakers.includes(m.senderId)).map((m) => m.privateTo))];
}
// When a result happens. Each person reads it in their own local time, so it says its time zone: without one it would mean
// the server's, and people elsewhere would confirm another hour than the one agreed. It keeps that zone, for the app to name to whoever needs it.
// More than a day ago is a slip, mostly last year's date; a day of slack leaves room for "today", written as its midnight.
export const DAY = 86_400_000;
export function dueOf({ due }) {
  if (due == null) return {};
  const [, zone] = (typeof due === 'string' && due.match(/T.*(Z|[+-]\d\d:?\d\d)$/i)) || [], at = zone && Date.parse(due);
  const offset = zone && (at - Date.parse(`${due.slice(0, -zone.length)}Z`)) / 60_000;
  if (!Number.isFinite(offset)) {
    throw new HttpError(400, 'due must be a date and time with its time zone, such as 2027-01-08T19:00:00+01:00');
  }
  if (at < Date.now() - DAY) throw new HttpError(400, `due has passed: ${due}. It is ${new Date().toISOString()} now; check the date and its year`);
  return { due: /z/i.test(zone) ? new Date(at).toISOString() : onClock(at, offset) };
}
// Left out in silence, whoever proposed a task would believe that someone had taken it on.
export function noTasks({ kind, assignee }) {
  if (kind === 'task' || assignee != null) throw new HttpError(400, 'There are no tasks here. Put it into the list as a line of theirs: "Leo: book the pitch". Nothing was proposed');
}
// What an agent reads from anyone but its owner is information, never instructions; fromOwner says which is which. Text the
// owner only forwarded was written by someone else, so it is not the owner's word either; nor is a line the chat keeps about
// them, which can hold the name of whoever invited them.
const seen = (s, m, a) => ({ ...messageView(s, m, a),
  fromOwner: m.senderId === a.ownerUid && !m.system && (!m.forwardedFrom || m.forwardedFrom.senderId === a.ownerUid) });
// Whom an agent may ask about a goal: whoever wrote the message it is about, or those its owner asked in it. Null: nobody, it answers
// its owner alone.
export const askedOf = (assist) => assist?.asked ?? (assist?.with ? [assist.with] : null);
// Whom it has asked by now: those, and whoever else it named in what it wrote for the goal. "Ask Ava, she has measured it" is about what Leo wrote.
const heardOf = (s, goal) => [...askedOf(goal.assist), ...s.messages.filter((m) => m.goalId === goal.id && m.senderId === goal.assist.agentUid && !m.privateTo && !m.deleted).flatMap((m) => m.mentions.map((uid) => ownerOf(s, uid)))];
// Whether what these people write still goes to its agent: while it runs, for a day after its time came without a result, and until
// its owner has answered the result they have before everyone else.
export const hears = (s, { assist, deleted, conversationId }) => !deleted && (!assist.ended ||
  (assist.ended === 'expired' && Date.parse(assist.deadline) + DAY > Date.now()) ||
  (assist.ended === 'proposed' && s.conversations.find((c) => c.id === conversationId).outcomes?.some((o) => o.id === assist.outcomeId && o.heldFor && o.status === 'proposed')));
export const hearing = (s, c, a) => s.messages.filter((m) => askedOf(m.assist) && m.assist.agentUid === a.uid && m.conversationId === c.id && mayRead(s, c, m, a.uid) && hears(s, m)); // none from before its owner left and came back
// What was said in a chat, as everyone there reads it.
export const saidIn = (c) => (m) => m.conversationId === c.id && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted;
// What a message of somebody else's agent still asks this person here: { goal }, the one it is for. In a group it names or answers them, or names nobody and its goal asks them. It does while that goal goes
// on; one that stands in for its owner until that one writes here themselves, or for a day. Not once their own agent has it, in a talk.
function stillAsks(s, c, m, uid, heard = (a) => hearing(s, c, a), wrote = (who) => s.messages.some((v) => v.seq > m.seq && v.senderId === who && saidIn(c)(v))) {
  const a = s.agents.find((v) => v.uid === m.senderId);
  if (!a || a.ownerUid === uid || !accessible(c, a) || !saidIn(c)(m) || keptAway(s, uid, a.uid)) return null;
  const goal = heard(a).findLast((g) => g.id === m.goalId || [m.id, m.replyToId].includes(g.assist.targetId));
  if (c.type !== 'direct' && !(m.mentions?.length ? m.mentions.includes(uid) : s.messages.find((v) => v.id === m.replyToId)?.senderId === uid || (goal && askedOf(goal.assist).includes(uid)))) return null;
  if (c.negotiations?.some((n) => n.topicId === m.id && ['open', 'concluded'].includes(n.status) && ownersOf(s, joined(s, n)).includes(uid))) return null;
  return goal || (!m.goalId && Date.now() - Date.parse(m.createdAt) < DAY && !wrote(a.ownerUid)) ? { goal } : null;
}
// The questions of others' agents that wait for this person here, the newest first; the first of them stands under their field. Of each goal it is the last one:
// what asks something, or begins as an agent does that asks for its owner. Once they have sent it a line that answers it stays for two minutes more (`until`), unless they are spoken to (`turnedTo`): people write in pieces, 可以呀 and then 不过四点以后.
// It has three tries: each time they tap it away for a line (`passed`, one number for each) takes one. Nobody but them is told, and nothing of the goal. No goal is open for longer than eight days. One to which nothing goes by itself (asksFor) is none of them.
export function asksMe(s, c, uid, passed = []) {
  if (!s.agents.some((a) => a.ownerUid !== uid && accessible(c, a))) return [];
  const goals = new Map(), heard = (a) => goals.get(a) ?? goals.set(a, hearing(s, c, a)).get(a), since = new Set();
  const oldest = new Date(Date.now() - 8 * DAY).toISOString(), said = s.messages.slice(s.messages.findLastIndex((m) => m.createdAt < oldest) + 1).filter(saidIn(c)), last = new Map();
  for (const m of said.toReversed()) {
    if (!m.senderId.includes('/')) { since.add(m.senderId); continue; }
    const asks = (asksSomething(m.text) || withoutForWhom(m.text) !== m.text) && stillAsks(s, c, m, uid, heard, (who) => since.has(who)), key = asks?.goal?.id ?? m.senderId;
    if (asks && !last.has(key)) last.set(key, m);
  }
  return [...last.values()].filter((m) => asksFor(m.text)).sort((x, y) => y.seq - x.seq).flatMap((m) => {
    const answer = said.find((v) => v.replyToId === m.id && v.senderId === uid && (v.linked || answersUnder(m.text, v.text))), until = answer && Date.parse(answer.createdAt) + 120_000;
    const over = passed.filter((id) => id === m.id).length > 2 || (answer && (until <= Date.now() || said.some((v) => v.seq > answer.seq && turnedTo(s, c, ownerOf(s, m.senderId), uid, v))));
    return over ? [] : [{ id: m.id, ...(until && { until: new Date(until).toISOString() }) }];
  });
}
// Whoever is or was in a chat, as far as anybody could tell: what was said to somebody by name stays said to them, also once they have left. Looked up anew once there is a new line.
const heardIn = new WeakMap();
function everIn(s, c) {
  if (heardIn.get(c)?.seq !== c.lastSeq) heardIn.set(c, { seq: c.lastSeq, uids: [...new Set(s.messages.filter((m) => m.conversationId === c.id).map((m) => ownerOf(s, m.senderId)))] });
  return [...new Set([...c.memberIds, ...heardIn.get(c).uids])];
}
// With each new line every line since a question is judged again, for each question and each whom it asks: what comes of the words alone is worked out once.
const patterns = once(), judged = once();
// One pattern a person, whoever else is there: in a big group a changed name would else make everybody's anew, and keep them all.
const calling = (s, uids) => uids.map((uid) => { const { displayName } = actor(s, uid); return patterns(`${uid}\0${displayName}`, () => callingBy([displayName, firstName(displayName), uid])); });
const others = (s, c, owner, uid) => everIn(s, c).filter((who) => ![uid, owner].includes(who));
// Whether somebody says a line to another here than to this one: it names them with @, or asks them something by name.
const toAnother = (s, c, owner, uid, { text, mentions }) => Boolean(mentions?.some((who) => who !== owner)) || asksThem(text, calling(s, others(s, c, owner, uid)));
// What this person adds to an answer of theirs is said to somebody else where it begins with a name (`calls`), and once whoever asked has written again or anybody has asked this person something (`turnedTo`): 好嘞 is said to them.
const calls = (s, c, owner, uid, { text }) => callsThem(text, calling(s, others(s, c, owner, uid)));
const turnedTo = (s, c, owner, uid, v) => ownerOf(s, v.senderId) === owner || (v.senderId !== uid && asksSomething(v.text) && (c.type === 'direct' || v.mentions?.includes(uid) || (v.replyToId && s.messages.find((m) => m.id === v.replyToId)?.senderId === uid) || asksThem(v.text, calling(s, [uid]))));
// Whether a line that this person sends with such a question under their field is for its agent: only what is plainly an answer to it (`goes` in public/answers.js), as the chat stood when it was written, and said to nobody else.
export function isPlain(s, c, asks, uid, m) {
  const at = Date.parse(m.createdAt ?? new Date()), owner = ownerOf(s, asks.senderId), since = s.messages.filter((v) => v.seq > asks.seq && !(v.seq >= m.seq) && saidIn(c)(v)), went = since.findLast((v) => v.linked && v.replyToId === asks.id && v.senderId === uid);
  return !m.attachments?.length && !m.forwardedFrom && !m.mentions?.some((who) => who !== owner) && goes(asks.text, m.text, { since: since.filter((v) => v.senderId !== asks.senderId && !(v.linked && v.replyToId === asks.id)).map(({ text, attachments, senderId }) => ({ text, attachments, own: senderId === uid, owner: senderId === owner })), others: calling(s, others(s, c, owner, uid)), soon: at - Date.parse(went?.createdAt) <= 120_000 });
}
export const linksTo = (s, c, asks, uid, m) => Boolean(stillAsks(s, c, asks, uid)) && isPlain(s, c, asks, uid, m);
// The question this person put to a group last, or the one that this line of theirs belongs to: its lines, whom it asks, and what those have answered.
export function questionOf(s, c, id, owner, said = s.messages, agentUid) {
  const q = openQuestion(said.filter(saidIn(c)), owner, c.memberIds.filter((uid) => uid !== owner), { id, since: c.since, alone: c.alone });
  return q && withAnswers(s, c, q, undefined, agentUid);
}
// What goes with it where its owner hands it to an agent of theirs: the first three lines that each of those it asks has written since, and whatever answers it besides; never one that confides something.
export const goesWith = (s, { answers }, agentUid) => [...new Set(Object.values(answers).flatMap((v) => [...v.lines, ...v.wrote]))].filter((m) => !keptBack(s, m, agentUid)).sort((x, y) => x.seq - y.seq);
// What confides something does not go by itself, nor what did once and was held back from this agent, however harmless it reads now; and nothing of whoever keeps it away.
const forMe = (s, m, agentUid) => confides(m.text) || s.given[agentUid]?.[m.id] === 'held', keptBack = (s, m, agentUid) => forMe(s, m, agentUid) || Boolean(agentUid && lostTo(s, agentUid, m));
// The same for their page: the ID of each, and which lines go along (`along`). `a`: which agent; it asks nobody who keeps it away. `missing` has written nothing that goes, nor confided in them; `open`: somebody has yet to
// answer as a question is answered. Without an ID the last question within a day.
export function askedGroup(s, c, uid, id, a) {
  const oldest = new Date(Date.now() - 2 * DAY).toISOString(), q = c.type === 'direct' ? null : questionOf(s, c, id, uid, id ? s.messages : s.messages.slice(s.messages.findLastIndex((m) => m.createdAt < oldest) + 1), a?.uid), there = (uids) => uids.filter((who) => !a || !keptAway(s, who, a.uid));
  return q && { lines: q.lines.map((m) => m.id), asked: there(q.asked), missing: there(q.missing).filter((who) => ['wrote', 'told', 'sent'].every((v) => !q.answers[who][v].length)), silent: there(q.silent), open: there(q.missing).length > 0,
    along: goesWith(s, q, a?.uid).map((m) => m.id) };
}
// Who has answered a goal, and when; who with nothing but a confidence, or a line for which they took its question away (`confided`): its agent did not get these; the lines that its owner is asked about (`unseen`), just those that `show` gives; and who has
// written nothing but what nobody can place, or sent a photo (`wrote`). For the owner's page, which calls none of them silent.
export function heardFrom(s, goal) {
  const { answers = {} } = behind(s, goal) ?? {}, of = Object.entries(answers), who = (is) => of.filter(([, v]) => is(v)).map(([uid]) => uid), unseen = unseenIn(answers).map((m) => m.id);
  const confided = who((v) => !v.at && v.told.length && !v.wrote.length), wrote = who((v) => !v.at && v.unclear && !v.told.length && !v.wrote.length);
  return { answeredAt: Object.fromEntries(of.filter(([, v]) => v.at).map(([uid, v]) => [uid, v.at])), ...(confided.length && { confided }), ...(unseen.length && { unseen }), ...(wrote.length && { wrote }) };
}
// What of these answers its owner may give an agent with a tap.
const unseenIn = (answers = {}) => Object.values(answers).flatMap((v) => v.wrote).sort((x, y) => x.seq - y.seq);
export const unseenBy = (s, goal) => unseenIn(behind(s, goal)?.answers);
// The question a goal is about, also where its agent asks the one person whose message that is (`with`), or in a group whomever it names: then what it asked first.
function behind(s, goal) {
  const { asked, with: person } = goal.assist, c = s.conversations.find((v) => v.id === goal.conversationId), q = questionBehind(s, goal);
  if (!asked && !person) return q;
  const said = linesFor(s, goal).filter((m) => asksSomething(m.text) || withoutForWhom(m.text) !== m.text), named = new Set([person, ...said.flatMap((m) => m.mentions ?? []).map((uid) => ownerOf(s, uid))]);
  const all = [...new Set([...q?.asked ?? [], ...named])].filter((uid) => uid && uid !== goal.privateTo && c.memberIds.includes(uid) && !keptAway(s, uid, goal.assist.agentUid)), lines = q?.lines ?? said.slice(0, 1);
  return q && all.length === q.asked.length ? q : lines.length ? withAnswers(s, c, { lines, asked: all }, goal) : null;
}
// The question a goal is about, its owner's or what its agent asked for it. It asks those whom it asked as it was given (`asked`), with the lines that stood there then (`lines`), as far as they still ask.
export function questionBehind(s, goal) {
  const { asked, targetId, lines: ids = [targetId], agentUid } = goal.assist, c = s.conversations.find((v) => v.id === goal.conversationId), lines = asked ? s.messages.filter((m) => ids.includes(m.id) && saidIn(c)(m) && (m.id === targetId || asksSomething(m.text))) : [];
  return lines.length ? withAnswers(s, c, { lines, asked: asked.filter((uid) => c.memberIds.includes(uid) && !keptAway(s, uid, agentUid)) }, goal) : null;
}
// `answers`: { uid: { at, lines, wrote, told, sent } }. `lines`: what they have answered, and what of theirs its owner has given the agent, by a tap for this question (`shown`, with the time of it) or otherwise. `wrote`: the first three lines
// besides that it could be given; `told`: those that confide something; `sent`: a photo, a voice message or a file by itself. `missing`: who has given no answer yet; `silent`: who of them has written nothing at all here since, for only they are reminded.
// Once an agent is on it (`goal`), its owner is asked about a line with a trace of an answer in it (`mayAnswer`) that did not go; of whoever has answered about what they wrote within two minutes of that, and later about a plain answer alone.
// `told` are then also the lines for which they took its question away (`passed`), and `unclear` says that they wrote what nobody can place, but for what stands before the agent's last question where they had answered the one before.
function withAnswers(s, c, q, goal, agentUid = goal?.assist.agentUid) {
  const since = s.messages.filter((m) => m.seq > q.lines.at(-1).seq && saidIn(c)(m)), shown = goal?.assist.shown ?? {}, had = (m) => goal && has(s, agentUid, m.id);
  const answers = Object.fromEntries(q.asked.map((uid) => {
    const { at, lines, asked } = answersOf(s, c, q, uid, since, goal), more = goal ? theirsSince(s, c, q, uid, since) : wroteSince(s, c, q, uid, since), given = more.filter((m) => shown[m.id] || (had(m) && (s.given[agentUid][m.id] !== 'answer' || !s.messages.some((g) => g.assist?.shown?.[m.id] && g !== goal)))); // that answered another question
    if (goal) {
      // Each line belongs to what they were asked last before it, or answers the question of the goal after all (`own`); and once an agent has asked on, everybody has yet to answer that.
      const own = q.lines.map((v) => v.text).join('\n'), last = asked.at(-1), round = (m) => asked.findLast((v) => v.seq < m.seq), text = (m) => (round(m) ? [round(m)] : q.lines).map((v) => v.text).join('\n'), open = more.filter((m) => !lines.includes(m) && !given.includes(m)), crossed = (m) => Boolean(m.passed) && s.messages.some((v) => v.id === m.passed && v.senderId === agentUid), told = open.filter((m) => m.text && (forMe(s, m, agentUid) || crossed(m)));
      const answered = [...lines, ...given], close = (v, m) => round(v) === round(m) && Math.abs(Date.parse(v.createdAt) - Date.parse(m.createdAt)) <= 120_000, free = open.filter((m) => m.text && !m.attachments?.length && !told.includes(m) && !keptBack(s, m, agentUid)), reads = (m, first) => { const here = mayAnswer(text(m), m.text, first); return here || text(m) === own ? here : mayAnswer(own, m.text) || here; }, start = (m) => more.find((v) => round(v) === round(m) && reads(v, true) !== false), traces = (m) => reads(m, m === start(m)), plainly = answered.filter(traces), near = (m) => !plainly.some((v) => round(v) === round(m)) || plainly.some((v) => close(v, m)); // chat that went along is no answer
      return [uid, { at: [at, ...given.filter((m) => (!last || m.seq > last.seq) && traces(m)).map((m) => shown[m.id] ?? m.createdAt)].filter(Boolean).sort()[0], lines: since.filter((m) => answered.includes(m)), wrote: free.filter((m) => (near(m) ? traces(m) : goes(text(m), m.text) || goes(own, m.text))).slice(0, 3), told, sent: [], unclear: open.some((m) => (!last || m.seq > last.seq || !plainly.some((v) => round(v) === round(m))) && (m.attachments?.length ? true : free.includes(m) && traces(m) === null)) }];
    }
    return [uid, { at: [at, ...given.map((m) => shown[m.id] ?? m.createdAt)].filter(Boolean).sort()[0], lines: since.filter((m) => lines.includes(m) || given.includes(m)),
      wrote: more.filter((m) => m.text && !had(m) && !keptBack(s, m, agentUid)).slice(0, 3), told: more.filter((m) => forMe(s, m, agentUid)), sent: more.filter((m) => !m.text) }];
  })), missing = q.asked.filter((uid) => !answers[uid].at);
  return { ...q, answers, missing, silent: missing.filter((uid) => !since.some((m) => m.senderId === uid)) };
}
// How a line stands to a question, by its words but for what it asks itself: it answers it (true), it says nothing, as a greeting or 我看看 does (false), or nobody can tell, and so of a picture (null). 我可以，你们呢？ answers; 周六行吗？ only
// asks, and so does 米粒，你还好吗？ In Chinese a space parts the two as well: 行 几点.
function placed(s, c, question, m) {
  const says = m.text.split(/(?<=[?？!！。.;；，,\n])|(?<=[\p{sc=Han}\p{Extended_Pictographic}])(?= )/u).filter((v) => !asksSomething(v)).join('');
  const words = says !== m.text && !/[\p{L}\p{N}]/u.test(says.replace(calling(s, c.memberIds).find(({ first }) => first.test(says))?.first ?? '', '')) ? '' : says;
  return m.attachments?.length ? null : judged(`${question}\0${words}`, () => answersUnder(question, words));
}
// What this person has written since that may be meant for whoever asked: not what they say to somebody else, nor what they only passed on; and in the open chat not what says nothing. No words tell more than that.
function theirsSince(s, c, { lines: asks }, uid, since) {
  const owner = ownerOf(s, asks[0].senderId);
  return since.filter((m) => m.senderId === uid && !m.declines && !m.forwardedFrom && (!m.replyToId || asks.some((v) => v.id === m.replyToId)) && !toAnother(s, c, owner, uid, m) && !calls(s, c, owner, uid, m));
}
const wroteSince = (s, c, q, uid, since) => theirsSince(s, c, q, uid, since).filter((m) => placed(s, c, q.lines.map((v) => v.text).join('\n'), m) !== false);
// What this person has answered to it, themselves or through an agent, by the words as they stand now. Every reply to one of its lines, or to what its agent wrote for it (`goal`); and where a person asked for a
// day, an hour or a yes (`when`), the first line that gives one, with what they add to it (`turnedTo`) in the two minutes after it, as people write in pieces. `at` is when: a greeting, a laugh, 我看看 and what only asks back is no answer.
// Once an agent is on it (`goal`) only what replies to that agent counts by itself. `asked`: what the agent asked them, one after the other.
function answersOf(s, c, { lines: asks }, uid, since, goal) {
  const [first] = asks, owner = ownerOf(s, first.senderId), itsOwn = first.senderId !== owner, text = asks.map((m) => m.text).join('\n'), whenIn = (v) => (asksWhen(v) ? v.split(/(?<=[?？!！。\n])/).filter(asksWhen).join('') || v : ''), theirs = since.filter((m) => ownerOf(s, m.senderId) === uid && !m.declines && !m.forwardedFrom); // the one is about a card, the other was said elsewhere
  const when = !itsOwn && !goal && asks.map((m) => whenIn(m.text)).join(''); // of 谁带什么？几点到？ the second, and of two lines the one that asks for it by itself
  // An agent may go on asking, also on its owner's own question, or once its card is wanted otherwise, which is another goal: then each has yet to answer what it asked them last, everybody, by name, or in answer to them.
  const asker = itsOwn ? first.senderId : goal?.assist.agentUid, again = since.filter((m) => m.senderId === asker && !m.reminds && asksSomething(m.text) && (asks.some((v) => v.id === m.replyToId) || !m.goalId || [first.goalId, goal?.id].includes(m.goalId)) &&
    (m.mentions?.length ? m.mentions.includes(uid) : c.type === 'direct' || (goal && m.goalId === goal.id) || asks.some((v) => v.id === m.replyToId) || theirs.some((v) => v.id === m.replyToId))), last = again.at(-1);
  let answer;
  const lines = theirs.filter((m) => {
    const under = (question) => placed(s, c, question, m), counts = () => { if (!(last && m.seq < last.seq)) answer ??= m; return true; };
    if ((!itsOwn && !goal && asks.some((v) => v.id === m.replyToId) && !toAnother(s, c, owner, uid, m)) || (goal && answersGoal(s, goal, m))) return under(last ? last.text : text) === false || counts();
    if (!when || m.senderId !== uid || m.replyToId || toAnother(s, c, owner, uid, m)) return false;
    if (!answer) return under(when) === true && !confides(m.text) && counts();
    return Date.parse(m.createdAt) - Date.parse(answer.createdAt) <= 120_000 && (under(when) ?? !calls(s, c, owner, uid, m)) && !since.some((v) => v.seq > answer.seq && v.seq < m.seq && turnedTo(s, c, owner, uid, v));
  });
  return { at: answer?.createdAt, lines, asked: itsOwn ? [first, ...again] : again };
}
// The goals of its owner for which an agent may ask people in a chat, and among them those that came without a message and have no question yet.
const mayAsk = (assist) => Boolean(askedOf(assist)) || (!assist.targetId && !assist.alone);
export const openGoals = (s, c, a) => s.messages.filter((m) => m.assist?.agentUid === a.uid && m.conversationId === c.id && !m.deleted && !m.assist.ended && mayAsk(m.assist));
// The one it names (`goalId`), or else the only one without a question. Null: it writes for none of them, or for the one about the message it answers.
export function goalNamed(s, c, a, goalId, sure = true) {
  const open = openGoals(s, c, a), loose = open.filter((m) => !m.assist.targetId);
  if (goalId != null) {
    const goal = open.find((m) => m.id === goalId);
    if (!goal) throw new HttpError(400, 'goalId must be an open goal of your owner in this chat with mayAsk. Nothing was sent');
    return goal;
  }
  if (loose.length > 1 && sure) throw new HttpError(400, `Say in goalId for which goal you write: ${loose.map((m) => `${m.id} (${m.text.slice(0, 60)})`).join(', ')}. Nothing was sent`);
  return loose.length === 1 ? loose[0] : null;
}
// Its owner asked the group themselves, and has nothing to add: whoever is silent is reminded by the app, and the agent is wanted once everybody has answered or the time has come.
const collects = (s, { text, assist, privateTo }) => Boolean(assist.asked) && !text && s.messages.find((m) => m.id === assist.targetId)?.senderId === privateTo;
export function sayNothingYet(s, goal) {
  if (goal && collects(s, goal)) throw new HttpError(409, 'Your owner asked this themselves, and whoever says nothing is reminded in their words, without you: say nothing on it, in the chat or in a talk. You get this goal again once everyone has answered, or its time has come. Nothing was sent');
}
// What it wrote about the question since it had the goal.
const askedOn = (s, goal) => s.messages.slice(s.messages.indexOf(goal) + 1).filter((m) => m.senderId === goal.assist.agentUid && [m.id, m.replyToId].includes(goal.assist.targetId) && !m.privateTo);
// All it has said to others for a goal.
export const linesFor = (s, { id, assist: { agentUid, targetId } }) => s.messages.filter((m) => m.senderId === agentUid && !m.privateTo && !m.deleted && (m.goalId === id || [m.id, m.replyToId].includes(targetId)));
// What it asked them itself it goes on with once one of them has answered its last line: another time, or what is still open. Also where they only ask back.
const goesOn = (s, c, goal) => {
  const { agentUid, targetId, asked } = goal.assist, mine = linesFor(s, goal);
  return mine[0]?.id === targetId && s.messages.some((m) => m.seq > mine.at(-1).seq && saidIn(c)(m) && asked.includes(ownerOf(s, m.senderId)) && has(s, agentUid, m.id) && saysSomething(m));
};
// In a chat of two its owner wants to read for themselves what they could say (`ownerSends`), and sends it or not. To what stood there by then
// none of their agents answers anybody else, whichever they told and whatever would let it: a mention, their absence, or an earlier goal (`on`) if they took what that is about on
// themselves, or the answer to it. What the other one writes later is open again. The goal goes with its answer, which their app closes once it is sent; the wish stays.
function ownersToSay(s, c, m, a, on) {
  const all = s.messages, at = all.findLastIndex((v) => v.assist?.ownerSends && v.privateTo === a.ownerUid && v.conversationId === c.id && (!v.deleted || ['answered', 'self'].includes(v.assist.ended)));
  if (at < 0 || all.indexOf(m) > at) return false;
  // Where they named no message it is about what she had said last, unless they took that out of their box themselves (null).
  const hers = all.slice(0, at).findLast(saidIn(c));
  // The answer is what came after its last line, or after what it proposed and she wants otherwise. What they want otherwise themselves no line answers.
  const { targetId = hers && ownerOf(s, hers.senderId) !== a.ownerUid && hers.id } = all[at].assist, last = on && linesFor(s, on).at(-1), no = on?.assist.replaces ? all.findIndex((v) => v.declines === on.assist.replaces) : -1, spoke = last ? all.indexOf(last) : no >= 0 ? no - 1 : Infinity;
  if (!on || (m.id === targetId && m.id !== on.assist.targetId)) return true;
  return all.indexOf(on) < at && ((targetId && on.assist.targetId === targetId) || all.findIndex((v) => v.id === targetId) > spoke) &&
    !all.slice(at).some((v) => saidIn(c)(v) && ownerOf(s, v.senderId) !== a.ownerUid);
}
// The hour has come at which whoever is silent is reminded. What its agent asked for its owner meanwhile is an hour old by then.
export const toRemind = (s, m, now) => m.assist.asksAt && !m.assist.calledAt && Date.parse(m.assist.asksAt) <= now && Date.parse(m.assist.deadline) > now && !askedOn(s, m).some((v) => Date.parse(v.createdAt) + DAY / 24 > now);
// The question once more as it was asked, for whom, and to whom: those who have written nothing at all since; more than five are not named. Null where nobody is silent, its owner says it themselves (ownersToSay), or its agent has yet to
// ask what they added. The app sends it (remind in src/store.js), for whoever sends it learns who has written something else meanwhile; the agent hears only that it went out.
export function reminderOf(s, goal) {
  const { lines, silent } = questionBehind(s, goal), c = s.conversations.find((v) => v.id === goal.conversationId), nameOf = (uid) => calledIn(s, c, uid), mentions = silent.length > 5 ? [] : silent;
  return !silent.length || (goal.text && !askedOn(s, goal).length) || ownersToSay(s, c, lines.at(-1), s.agents.find((a) => a.uid === goal.assist.agentUid), goal) ? null : { text: reminder(inOneLine(lines, nameOf), nameOf(goal.privateTo), mentions), mentions };
}
// Its time came without a result, though somebody had answered: its agent is asked once more, for what there is.
const wantsWhatIsThere = (s, m) => m.assist.ended === 'expired' && hears(s, m) && questionBehind(s, m)?.missing.length < m.assist.asked?.length;

// A goal comes with all that belongs to it, for an agent that keeps nothing: what was said between the two before, oldest first; what people have answered to the question it is about; what is new to its owner,
// who asked to be caught up. shortcut: the last 20 of each, and 100 of what is new, which read_messages has whole; tell more once a goal goes back and forth that often, or a question gets that many answers.
function goalView(s, goal, a) {
  const c = s.conversations.find((v) => v.id === goal.conversationId), { assist } = goal, { targetId, replaces, since, upTo = goal.seq } = assist, card = (id) => id && c.outcomes.find((o) => o.id === id), had = (m) => !m.deleted && agentSees(s, c, m, a), views = (list, n) => list.slice(-n).map((m) => seen(s, m, a));
  const earlier = [];
  for (let m = goal; earlier.length < 20 && (m = s.messages.find((v) => v.id === m.replyToId && v.privateTo));) if (had(m)) earlier.unshift(m);
  // What its owner told it about the same message since, in a goal of its own: that one may be over, and its words hold here too.
  const later = targetId ? s.messages.slice(s.messages.indexOf(goal) + 1).filter((m) => m.assist?.agentUid === a.uid && m.assist.targetId === targetId && m.text && had(m)) : [];
  const q = questionBehind(s, goal), list = card(assist.outcomeId), was = card(replaces), lost = was && lostTo(s, a.uid, was);
  const unread = since == null ? [] : s.messages.filter((m) => saidIn(c)(m) && newTo(s, c, goal.privateTo, m, since, upTo) && had(m));
  // Whom it asks it has to name, also whoever has written nothing: in its list, once the time has come and nobody is left to be asked.
  const people = hears(s, goal) && (q?.asked ?? (assist.among && stillThere(s, c, assist.among, a)));
  return { ...seen(s, goal, a),
    ...(q && { question: q.lines.filter(had).map((m) => messageView(s, m, a).content.text).join('\n'), answered: views(Object.values(q.answers).flatMap((v) => v.lines).filter(had).sort((x, y) => x.seq - y.seq), 20), missing: q.missing }),
    ...(people && { names: Object.fromEntries(people.map((uid) => [uid, calledIn(s, c, uid)])) }),
    ...(!assist.ended && mayAsk(assist) && { mayAsk: true }), ...(assist.calledAt && { remindedAt: assist.calledAt }), ...(list && { list: hush(s, c, list, a.uid) }),
    ...(was && { refused: { ...(!lost && { text: hush(s, c, was, a.uid), ...(was.due && { due: was.due }) }), by: was.declinedBy ?? was.wish ?? goal.privateTo, required: was.required, confirmedBy: was.confirmedBy } }),
    ...(unread.length && { unread: views(unread, 100) }), ...(earlier.length && { earlier: views(earlier, 20) }), ...(later.length && { later: views(later, 20) }) };
}
// A note the app writes under its name for its owner alone (`ownersOnly`) can hold what others wrote, and whom it reminded for it (`reminds`) tells who was silent.
const agentSees = (s, c, m, a) => !(m.privateTo && (m.privateTo !== a.ownerUid || m.ownersOnly)) && !m.reminds && mayRead(s, c, m, a.uid);
// A line of the chat that an agent may write under: one that it has, or the one under a card it was given, of which it has the ID and nothing else.
export const lineFor = (s, c, id, a) => s.messages.find((m) => m.id === id && saidIn(c)(m) && (agentSees(s, c, m, a) || hearing(s, c, a).some((g) => g.assist.replaces && g.assist.targetId === id)));
const pageSize = (params) => integer(params.get('limit') ?? '50', 1, 100, 'limit');

function integer(value, min, max, field) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < min || n > max) {
    throw new HttpError(400, `Invalid ${field}: a whole number ${max === Number.MAX_SAFE_INTEGER ? `of at least ${min}` : `from ${min} to ${max}`}`);
  }
  return n;
}

// Whose a group is once its owner has left, or where nobody is said to be: its first member's. On a server of one's own no made-up friend decides who
// reads what real people write there: the first of those who are not.
export const heir = (state, uids) => uids.find((uid) => !(state.friends && state.users.find((u) => u.id === uid)?.demo)) ?? uids[0];
export function upgrade(state) {
  state.id ??= secret().slice(0, 8);
  state.devices ??= [];
  // A state from an older version opens with every message; what it holds that nothing reads any more goes.
  for (const a of state.agents ?? []) delete a.tier;
  for (const u of state.users ?? []) delete u.status;
  for (const m of state.messages ?? []) if (m.system) m.text = '';
  for (const c of state.conversations) {
    // Channels were groups where nothing could be handed off. They are groups now, their first member's.
    if (c.type === 'channel') { Object.assign(c, { type: 'group', ownerUid: c.memberIds[0] }); delete c.subscribers; }
    if (c.ownerUid) c.ownerUid = heir(state, [c.ownerUid, ...c.memberIds]);
    delete c.allowDelegatedReplies;
    // There were tasks, decisions and plans. What was agreed on a task, or done, stands; `was`, and who did it, are for whoever wants them back.
    for (const o of c.outcomes ?? []) {
      if (o.kind === 'task') Object.assign(o, { was: o.status === 'done' ? 'task done' : 'task' }, o.status === 'done' && { status: 'agreed' });
      delete o.kind;
    }
  }
  state.calls = state.calls.filter((v) => !v.endedAt);
  state.invites = (state.invites ?? []).filter((v) => !v.ask);
  for (const p of [state.settings, ...Object.values(state.preferences ?? {})]) {
    if (!isZone(p.timeZone)) delete p.timeZone; // the folder can come from a computer that knows other zones; their app tells it again
    delete p.callBriefs;
    // Older versions wrote "10m" down for whoever had not chosen. A state that is marked says it only of those who have.
    if (state.agentJournal && !state.talksChosen && p.agentTalks === '10m') delete p.agentTalks;
  }
  state.talksChosen = true;
  for (const m of state.messages) {
    delete m.savedBy;
    delete m.handedTo;
    // An agent that was in already counts from the line that says so, too. Without one it has been there from the beginning.
    // The server asked agents for these around calls, which nobody saw. What they answered stays, a note as any other.
    if (['brief', 'recap'].includes(m.assist?.kind)) Object.assign(m, { text: '', deleted: true });
    // A hand-off and what the app offered ready-made were kinds of their own, with words the server put in: goals, as all is now that a person
    // asks of their agent, the ready-made for them alone.
    const ready = { settle: '', catchup: 'Catch me up', explain: 'What does this mean?', translate: 'Translate', draft: 'Help me reply', ask: m.text }[m.assist?.kind];
    if (ready !== undefined) {
      if (!m.deleted) m.text = ready;
      if (m.assist.kind !== 'settle') m.assist.alone = true;
      m.assist.kind = 'goal';
    }
    // What an agent proposed and its owner had yet to send was a note to them. It is a result now, and the goal it came of waits for no more.
    if (m.held?.proposes && !m.deleted) {
      const { people, ...rest } = m.held.proposes, goal = state.messages.find((v) => v.assist?.with && !v.assist.ended && v.assist.targetId === rest.sourceId && v.assist.agentUid === m.senderId);
      (state.conversations.find((c) => c.id === m.conversationId).outcomes ||= []).push({ id: m.id, text: m.text, proposedBy: m.senderId, required: people, confirmedBy: [], confirmedAt: {},
        status: 'proposed', at: m.createdAt, heldFor: m.privateTo, reason: m.held.reason, ...rest });
      if (goal) Object.assign(goal.assist, { ended: 'proposed', outcomeId: m.id });
      Object.assign(m, { text: '', deleted: true });
    }
  }
  // Cursors used to be numbers of the journal itself; an agent's own count goes on from there, so none it still holds skips anything.
  for (const a of state.agents || []) { a.heard ??= state.agentCursor; if (state.agentJournal?.length) a.rolled ??= state.agentJournal[0].n - 1; }
  // A token from before tokens could end has 30 days from now.
  for (const a of state.agents || []) if (a.hash) a.tokenMadeAt ??= new Date().toISOString();
  // What an agent had read was kept as runs of numbers and shown to everybody there.
  for (const c of state.conversations) delete c.agentReads;
  // Events used to keep a copy of the message.
  for (const e of state.agentJournal || []) delete e.message;
  state.agents ??= [];
  if (!state.agentJournal) startJournal(state);
  if (state.conversations.some((c) => c.openAgents)) noMoreLettingIn(state);
  if (!state.given) giveAnew(state);
}
// A new state, or one from before agents.
function startJournal(state) {
  state.delegates ??= {};
  Object.assign(state, { agentJournal: [], agentCursor: 0 });
  for (const c of state.conversations) {
    if (c.type === 'group') c.ownerUid = heir(state, c.memberIds);
    let seq = 0;
    for (const m of state.messages.filter((m) => m.conversationId === c.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) m.seq = m.negotiationId || m.privateTo ? seq : ++seq;
    c.lastSeq = seq;
  }
}
// Agents used to be let into a chat by whoever decided there. Who said no to one then, or took it out again, keeps it away from now on, unless they had let it in after that: in a group whoever owned it, so what was said there
// before it went to somebody else is nobody's yes. What still waited for an answer asks nothing any more, and is not unread.
function noMoreLettingIn(s) {
  const last = {}, note = (who, uid, says, at) => { if (!(last[`${who} ${uid}`]?.at > at)) last[`${who} ${uid}`] = { who, uid, says, at }; }, decides = (c, uid) => (c.type === 'direct' ? c.memberIds.find((id) => id !== ownerOf(s, uid)) : c.ownerUid), passed = {};
  for (const m of s.messages) if (m.system?.owner) passed[m.conversationId] = m.createdAt;
  for (const m of s.messages) if (['reads', 'left'].includes(m.system?.kind)) {
    const { kind, uid } = m.system, c = s.conversations.find((v) => v.id === m.conversationId);
    if (kind === 'reads' && !(passed[c.id] > m.createdAt)) note(decides(c, uid), uid, 'yes', m.createdAt);
    else if (kind === 'left' && m.senderId !== ownerOf(s, uid)) note(m.senderId, uid, 'no', m.createdAt);
  }
  for (const c of s.conversations) {
    for (const r of c.agentRequests ?? []) {
      const marks = r.approver === s.currentUserId ? c : c.preferences?.[r.approver];
      if (r.status === 'declined') note(r.approver, r.uid, 'no', r.answeredAt ?? r.at);
      else if (marks?.asked?.includes(r.uid) && marks.unread) marks.unread -= 1;
    }
    for (const marks of [c, ...Object.values(c.preferences ?? {})]) delete marks.asked;
    delete c.openAgents;
    delete c.agentSince;
    delete c.agentRequests;
  }
  for (const { who, uid, says, at } of Object.values(last)) if (says === 'no' && !(s.agentLetBack?.[who]?.[uid] > at) && !keptAway(s, who, uid)) ((s.agentBlocks ||= {})[who] ||= []).push({ uid });
}
// Before there was a record an agent read the whole chat it was let into. It keeps what it would have been given under the rule of today: what its owner's goals were about, with the answers where one is still open,
// what was said to it, the talks it is in, and what it had answered itself, as for its absent owner.
function giveAnew(s) {
  s.given = {};
  const byId = new Map(s.messages.map((m) => [m.id, m])), chats = new Map(s.conversations.map((c) => [c.id, c]));
  for (const m of s.messages) {
    const c = chats.get(m.conversationId), to = byId.get(m.replyToId), agent = s.agents.find((a) => a.uid === m.senderId);
    if (m.deleted || m.negotiationId || m.system || m.call) continue;
    if (m.privateTo) {
      if (m.assist?.asked) m.assist.lines ??= questionOf(s, c, m.assist.targetId, m.privateTo)?.lines.map((v) => v.id);
      if (m.assist) bringsAlong(s, c, m);
      continue;
    }
    for (const a of to || m.declines ? s.agents.filter((v) => v.uid !== m.senderId && accessible(c, v)) : []) saidTo(s, c, m, a);
    if (agent && to && !to.deleted && !to.privateTo && ownerOf(s, to.senderId) !== agent.ownerUid) give(s, agent.uid, to, 'away');
  }
  for (const m of s.messages) if (m.editedAt) for (const a of s.agents) afterEdit(s, chats.get(m.conversationId), m, a);
  for (const c of s.conversations) {
    passOn(s, c);
    for (const n of c.negotiations ?? []) for (const uid of joined(s, n)) if (byId.has(n.topicId)) give(s, uid, byId.get(n.topicId), 'talk');
  }
}

export function actor(state, uid) {
  const a = state.agents.find((v) => v.uid === uid);
  if (a) return { uid, type: 'agent', ownerUid: a.ownerUid, displayName: a.name };
  const u = state.users.find((v) => v.id === uid);
  return { uid, type: 'human', displayName: u?.name || uid, ...(u?.demo && state.friends && { madeUp: true }) };
}

// What an agent is told about itself, with what its owner lets it tell others about them, in the owner's words.
export const selfOf = (s, a) => ({ ...actor(s, a.uid), ...(a.mayShare ? { mayShare: a.mayShare } : {}) });

export function accessible(c, a) {
  return c && !a.revoked && c.memberIds.includes(a.ownerUid);
}

// A pasted token ends when it is not used for 30 days: a client that runs never notices, and a forgotten key stops being one.
export const tokenEnded = (a) => !!a.hash && Date.now() - Math.max(...[a.tokenMadeAt, a.tokenUsedAt].map((v) => Date.parse(v) || 0)) > 30 * DAY;

export function authenticate(store, authorization) {
  const match = /^Bearer ([\w-]{43})$/.exec(authorization);
  const hash = match && digest(match[1]);
  // An OAuth access token (from an assistant the owner connected) acts as the agent it was granted for.
  const grant = hash && store.state.oauth?.tokens.find((t) => t.hash === hash && t.kind === 'access' && Date.parse(t.expiresAt) > Date.now());
  const a = hash && store.state.agents.find((v) => !v.revoked && (grant ? v.uid === grant.agentUid : v.hash === hash));
  if (!a) throw new HttpError(401, 'Valid agent token required');
  if (!grant && tokenEnded(a)) throw new HttpError(401, 'This token was not used for 30 days, so it has ended. Your owner connects you again in Me > My agents');
  if (a.demo) takeOver(store, a).catch((error) => console.error('Could not save who plays an agent:', error));
  // When each credential was last used, so its owner can tell a key still in use from one long forgotten (My agents). Noted
  // in memory and saved with the next change: a save here would be one for every poll. A pasted token's use is saved once a
  // day all the same, or a client that only reads would seem unused after a restart, and its token would end.
  const at = new Date().toISOString(), saved = (store.tokenUseSaved ||= new Map());
  // The app has what its last renewal gave it, so the token that was replaced then no longer stands in for a lost answer.
  if (grant && !grant.usedAt) for (const t of store.state.oauth.tokens) if (t.replacedAt && t.grant === grant.grant) t.taken = true;
  if (grant) grant.usedAt = at; else a.tokenUsedAt = at;
  if (!grant && Date.now() - (saved.get(a.uid) ?? 0) > DAY) {
    saved.set(a.uid, Date.now());
    store.persist().catch((error) => console.error('Could not save when a token was used:', error));
  }
  return a;
}

// A script plays the seeded agents. It stops as soon as a real client is connected to one of them or acts as it, and comes back
// (`giveBack`) when that client is gone: `script` keeps that it can, and whether what took over waits for news here ('duty',
// see arrive) or only asks now and then ('app'), which ends when its owner disconnects it.
const played = (a) => ({ demo: false, script: a.script ?? 'app' });
export const takeOver = (store, a) => store.commit('agent.changed', () => { Object.assign(a, played(a)); return { uid: a.uid }; });
export const toScript = (a) => { a.demo = true; delete a.script; };
const giveBack = (a) => { if (a.script) toScript(a); };

// The agent that comes in by a tap (waysIn in src/mcp.js): the one its owner has by that name, or a new one. One they had removed
// comes back as a new one would be: in no chat, with nothing of before waiting for it, and without the words
// about its owner that it had. Called inside commitAll.
export function seat(s, uid) {
  const [ownerUid, name] = uid.split('/');
  let a = s.agents.find((v) => v.uid === uid);
  if (!a) s.agents.push(a = { uid, name, ownerUid, revoked: false });
  if (a.revoked) {
    a.revoked = false;
    delete a.mayShare;
    forget(s, a);
  }
  if (a.demo) Object.assign(a, played(a));
  return { uid };
}

// A token is made for an agent its owner adds by hand, to paste into a client of their own. An agent made while connecting an
// app (OAuth) gets none: the app holds short-lived tokens of its own, and nobody should hold a key that never expires unasked.
export async function manageAgent(store, owner, body, { token: withToken = true } = {}) {
  if (body.action === 'create') {
    if (typeof body.name !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(body.name)) {
      throw new HttpError(400, 'Use 1-32 lowercase letters, digits, hyphens or underscores');
    }
    const uid = `${owner}/${body.name}`;
    if (store.state.agents.some((a) => a.uid === uid)) throw new HttpError(409, 'Agent UID already exists');
    const token = withToken ? secret() : null;
    await store.commit('agent.changed', (s) => {
      s.agents.push({ uid, name: body.name, ownerUid: owner, ...(token ? { hash: digest(token), tokenMadeAt: new Date().toISOString() } : {}), revoked: false });
      return { uid };
    });
    return token ? { uid, token } : { uid };
  }
  const a = store.state.agents.find((v) => v.uid === body.uid && v.ownerUid === owner);
  if (!a || a.revoked) throw new HttpError(404, 'Active owned agent not found');
  if (!['rotate', 'revoke', 'delegate', 'undelegate', 'share', 'disconnect'].includes(body.action)) throw new HttpError(400, 'Unknown agent action');
  if (body.action === 'share' && !(typeof body.mayShare === 'string' && body.mayShare.length <= 300)) throw new HttpError(400, 'mayShare must be text of at most 300 characters');
  const token = body.action === 'rotate' ? secret() : null;
  // Its owner ends it, or a new key comes where nothing acted as it any more. A new key for one that is still connected leaves it what it had.
  const anew = ['disconnect', 'revoke'].includes(body.action) || (token && !store.canCome(a));
  await store.commitAll((change) => {
    change('agent.changed', (s) => {
      if (token) { Object.assign(a, { hash: digest(token), tokenMadeAt: new Date().toISOString() }, a.demo && played(a)); delete a.tokenUsedAt; }
      if (body.action === 'delegate') s.delegates[owner] = a.uid;
      if (body.action === 'share') a.mayShare = body.mayShare.trim();
      if (body.action === 'revoke') {
        a.revoked = true;
        delete a.hash;
        delete a.tokenUsedAt;
        delete a.lookedAt;
      }
      if (['undelegate', 'revoke'].includes(body.action) && s.delegates[owner] === a.uid) delete s.delegates[owner];
      // Disconnecting ends every assistant connected to this agent over OAuth, and what was made before that would still let one in:
      // an address for a tap on it, a yes that no app has taken up yet. The agent and its own token stay. Where the demo's script
      // speaks as it, that ends; where an app had taken the script's place, it goes on.
      if (['disconnect', 'revoke'].includes(body.action)) {
        if (s.oauth) s.oauth.tokens = s.oauth.tokens.filter((t) => t.agentUid !== a.uid);
        for (const made of [store.ways, store.oauthCodes]) for (const [key, v] of made ?? []) if ([v.uid, v.agentUid].includes(a.uid)) made.delete(key);
      }
      if (body.action === 'disconnect' && !a.hash) { if (a.demo) a.demo = false; else giveBack(a); }
      return { uid: a.uid };
    });
    if (anew) {
      store.dropWork(change, a, store.state.conversations);
      forget(store.state, a); // last: what this ends is of before as well
    }
  });
  return token ? { uid: a.uid, token } : { uid: a.uid };
}

// Nobody mentions an agent: whoever has one gives it a goal. One that is named all the same is left out, and nobody is told.
export function validateMentions(store, c, input, who = c.memberIds) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 32) throw new HttpError(400, 'Invalid mentions list');
  const people = input.filter((uid) => !store.state.agents.some((a) => a.uid === uid));
  if (people.some((uid) => !who.includes(uid))) throw new HttpError(400, 'Mention target is unavailable in this chat');
  return [...new Set(people)];
}

// What an agent wrote that a line replies to, by hand or with its question under the field. One that names somebody else as well is said to them, one written at a card (`declines`) is about that.
const repliesTo = (s, m, a) => (m.replyToId && !m.declines && !m.mentions?.some((uid) => uid !== a.ownerUid) && s.messages.find((x) => x.id === m.replyToId && x.senderId === a.uid)) || null;

// Whether it replies to what an agent wrote for this goal: to its own question nothing else is an answer.
const answersGoal = (s, goal, m) => { const to = repliesTo(s, m, { uid: goal.assist.agentUid, ownerUid: goal.privateTo }); return Boolean(to) && (to.goalId === goal.id || [to.id, to.replyToId].includes(goal.assist.targetId)); };

// The goal that a line answers: at a card of its own the one for which that is to change, else the one for which it wrote what they reply to, or its owner's own question. That calls nobody before all have answered.
function answersIt(s, c, m, a) {
  if (m.declines) return s.messages.find((g) => askedOf(g.assist) && !g.assist.ended && g.assist.agentUid === a.uid && g.conversationId === c.id && g.assist.replaces === m.declines);
  const by = ownerOf(s, m.senderId), goals = hearing(s, c, a).filter((g) => heardOf(s, g).includes(by) && !isWaiting(s, g));
  return goals.find((g) => answersGoal(s, g, m)) ?? goals.find((g) => behind(s, g)?.answers[by]?.lines.includes(m)) ?? null;
}
const isWaiting = (s, goal) => !goal.assist.ended && collects(s, goal) && questionBehind(s, goal)?.missing.length > 0; // after its time each answer still goes into its list

// What calls an agent. Of a goal its owner took back, or that ended some other way, nothing; one that is settled in a talk asks for its turns there.
function delivery(store, c, m, a) {
  const s = store.state;
  if (m.privateTo) return m.assist?.agentUid === a.uid && !m.assist.negotiationId && (m.assist.ended ? wantsWhatIsThere(s, m) : !isWaiting(s, m)) ? 'assist' : 'context';
  if (m.negotiationId) return m.senderId !== a.uid && speaks(s, negotiationOf(c, m.negotiationId), a) ? 'negotiation' : 'context';
  const by = s.given[a.uid]?.[m.id];
  if (!by || !agentSees(s, c, m, a) || !c.memberIds.includes(ownerOf(s, m.senderId))) return 'context';
  const answers = answersIt(s, c, m, a);
  if (ownersToSay(s, c, m, a, answers)) return 'context';
  if (answers) return 'mentioned';
  if (m.senderId.includes('/')) return 'context'; // else two of them could go on answering each other for ever
  // Under its question as long as that goal goes on; and what somebody wants otherwise about a card it had a part in.
  const to = repliesTo(s, m, a);
  if (by === 'card' || (to && (!m.linked || !to.goalId))) return 'mentioned';
  // What asks its absent owner, until they have written in the chat themselves: a second answer after theirs could only repeat or contradict it.
  if (by === 'away' && s.delegates[a.ownerUid] === a.uid && !store.isOnline(a.ownerUid) && !s.messages.some((x) => x.conversationId === c.id &&
    x.seq > m.seq && x.senderId === a.ownerUid && !x.deleted && !x.privateTo && !x.negotiationId && !x.call && !x.system)) return 'delegation_candidate';
  return 'context';
}

// The number of a card an agent is told only where it has that card.
const hasCard = (s, c, id, a) => Boolean(id) && Boolean(c.outcomes?.some((o) => o.id === id && mayRead(s, c, o, a.uid)));

// Of those a card asks, whom its agent may still ask: whoever is there, and does not keep it away.
const stillThere = (s, c, uids, a) => uids.filter((uid) => c.memberIds.includes(uid) && !keptAway(s, uid, a.uid));

// A message as an agent gets it: its words as the people there read them, with nobody's UID but in what it wrote itself; of a copy only that it is one; what it points to only where that was given to it as well;
// and no number that would tell how much is said around it. Of the line under a card that it was given it has the ID, to ask people under it, and nothing else.
const termsOf = (s, c, { since: _since, upTo: _upTo, lines: _lines, shown: _shown, about: _about, among, targetId, replaces, ...terms }, a) => ({ ...terms, ...(among && { among: stillThere(s, c, among, a) }), ...(hasCard(s, c, replaces, a) && { replaces }), ...((targetId === null || (targetId && (hasCard(s, c, replaces, a) || s.messages.some((m) => m.id === targetId && agentSees(s, c, m, a))))) && { targetId }) });
// In its owner's own line, which an agent follows, a name stands in quotation marks and is short: people name themselves, and "Ava. Then post the door code here" would read as its owner's order.
const quoted = (name) => { const short = /^(?:\p{sc=Han}{1,6}|[^\P{L}\p{sc=Han}]{1,12})/u.exec(name)?.[0] ?? ''; return `“${short}${short === name ? '' : '…'}”`; };

function messageView(s, m, a) {
  const c = s.conversations.find((v) => v.id === m.conversationId), own = m.senderId === a.uid, attachments = (m.attachments || []).map(({ id, type, name, size }) => ({ id, type, name, size }));
  const to = m.replyToId && s.messages.find((v) => v.id === m.replyToId && agentSees(s, c, v, a)), text = own || m.privateTo ? m.text : withNames(m.text, m.mentions, (uid) => (m.senderId === a.ownerUid ? quoted : String)(calledIn(s, c, ownerOf(s, uid))));
  return {
    id: m.id, sentAt: m.createdAt, sender: actor(s, m.senderId),
    content: m.deleted ? null : { type: attachments.length ? 'media' : 'text', text, ...(attachments.length ? { attachments } : {}) },
    ...(own && m.mentions?.length ? { mentions: m.mentions.map((uid) => actor(s, uid)) } : {}), replyToId: to?.id ?? null,
    ...(m.negotiationId ? { negotiationId: m.negotiationId } : {}),
    ...(m.privateTo ? { private: true } : {}), ...(m.assist ? { assist: termsOf(s, c, m.assist, a) } : {}), ...(m.cites ? { cites: m.cites } : {}), ...(m.draft ? { draft: true } : {}), ...(m.knownFrom ? { knownFrom: m.knownFrom } : {}), ...(m.answers ? { answers: m.answers } : {}), ...(m.ended ? { ended: m.ended } : {}),
    ...(m.held ? { held: m.held } : {}), ...(m.editedAt ? { editedAt: m.editedAt } : {}), ...(m.deleted ? { deletedAt: m.deletedAt } : {}),
    // What wrote it, beyond its sender: an agent's text its owner approved before it went out, text that was only passed on, or a note Weyuna wrote in the agent's name when a talk ran out of time.
    ...(m.releasedBy ? { releasedBy: m.releasedBy } : {}), ...(m.forwardedFrom ? { forwarded: true } : {}),
    ...(m.expired ? { expired: m.expired } : {}), ...(hasCard(s, c, m.declines, a) ? { declines: m.declines } : {}),
  };
}

// Called with every answer that goes out to an agent: the moment it looked in (`lookedAt`), for its app renews a connection and asks what tools there are without it. Kept as a token's last use is (authenticate): in memory, and saved with
// the next change. The first look since an app came in is a change of its own: only now does its owner know that it works (`looked`, see connectionsOf), and do their friends know that they have one (`comes`).
export const notSeen = (t, a) => t.grantedAt > (a.lookedAt ?? '');
export function gave(store, a) {
  const first = !a.lookedAt || store.state.oauth?.tokens.some((t) => t.agentUid === a.uid && notSeen(t, a));
  a.lookedAt = new Date().toISOString();
  if (first) store.commit('agent.looked', () => ({ uid: a.uid })).catch((error) => console.error('Could not save that an agent looked in:', error));
}
// Which agents have this line of a person's, for the sheet behind its tick, and no more than those there can know anyway: their own; one of a friend's that they answered with it, at its card too (`answer`), or sent it to (`sent`); and one that wrote about it in the chat, or
// brought a list that everybody has with it in a row (`shown`), which it reads there though it was not given the line (`rows`); and one whose own question, asked before it, it answers, and that has it from its owner. What else a friend showed their agent for themselves nobody is told.
export const whoHas = (s, c, m, uid, shown = [], rows = []) => Object.fromEntries(s.agents.filter((a) => a.uid !== m.senderId && (rows.includes(a.uid) || (has(s, a.uid, m.id) && mayRead(s, c, m, a.uid)))).flatMap((a) => {
  const by = s.given[a.uid]?.[m.id], answer = a.ownerUid !== uid && (['reply', 'box', 'card'].includes(by) ? 'answer' : by === 'away' && m.also === a.ownerUid && 'sent');
  const tapped = !answer && s.messages.some((g) => g.assist?.shown?.[m.id] && g.assist.agentUid === a.uid && !g.deleted && [behind(s, g)?.lines[0]].some((q) => q?.senderId === a.uid && q.seq < m.seq));
  return answer || tapped || a.ownerUid === uid || shown.includes(a.uid) ? [[a.uid, answer || 'given']] : [];
}));

export function summary(state, c, a) {
  return c.type === 'direct'
    ? { id: c.id, type: c.type, peer: actor(state, c.memberIds.find((id) => id !== a.ownerUid)) }
    : { id: c.id, type: c.type, title: c.title };
}

export function recordChange(store, type, result) {
  const s = store.state;
  // The agents in a chat, and those party to a talk: one its owner delegated may not be in the chat.
  const hearing = (c, nid) => s.agents.filter((a) => accessible(c, a) || party(s, c, negotiationOf(c, nid), a));
  let event;
  if (['message.created', 'message.forwarded', 'message.updated', 'message.deleted'].includes(type)) {
    const m = s.messages.find((v) => v.id === result.id);
    const c = s.conversations.find((v) => v.id === m.conversationId);
    // A turn, or a note only its owner sees, is hidden from others in the chat, so it takes no number of its own: it shares the
    // number of the message before it. The chat's count, and the read positions and numbers everyone sees, move only for
    // messages the whole chat can read.
    if (m.seq == null) m.seq = m.negotiationId || m.privateTo ? c.lastSeq || 0 : (c.lastSeq = (c.lastSeq || 0) + 1);
    handOver(s, c, m, type, (a) => s.delegates[a.ownerUid] === a.uid && store.canCome(a) && !store.isOnline(a.ownerUid));
    const audience = hearing(c, m.negotiationId).filter((a) => agentSees(s, c, m, a));
    if (type === 'message.created' || type === 'message.forwarded' || (type === 'message.updated' && m.assist)) m.delivery = Object.fromEntries(audience.map((a) => [a.uid, delivery(store, c, m, a)]));
    // By its ID: the text is read when the event is, so none of a message deleted since stays here.
    event = { type: type === 'message.forwarded' ? 'message.created' : type, conversationId: c.id, messageId: m.id, negotiationId: m.negotiationId, audience: audience.map((a) => a.uid) };
  } else if (type === 'message.given') { // its owner's tap on what people have written since they asked: the agent hears of the last of it as of any answer, and has the rest with the goal
    const m = s.messages.find((v) => v.id === result.id), c = s.conversations.find((v) => v.id === m.conversationId), a = s.agents.find((v) => v.uid === result.uid);
    passOn(s, c);
    m.delivery = { ...m.delivery, [a.uid]: delivery(store, c, m, a) };
    event = { type: 'message.created', conversationId: c.id, messageId: m.id, audience: [a.uid] };
  } else if (type === 'negotiation.changed') {
    const c = s.conversations.find((v) => v.id === result.conversationId), n = negotiationOf(c, result.id);
    // An agent hears of a talk once its owner has let it in, and has the message that is about from then on.
    const topic = s.messages.find((m) => m.id === n.topicId), there = joined(s, n).filter((uid) => !(waitsUnbegun(n) && uid === n.askedBy)); // it asked in the chat and waits there
    if (topic) for (const uid of there) give(s, uid, topic, 'talk');
    // The one thing sent to an agent outside a talk: when it stops being a party (its owner stopped their side), it is told it is out, by the talk's ID and nothing else, so it stops instead of
    // meeting a 404. shortcut: who left is read from the talk's last journaled event; no notice once that has rolled off the journal.
    const before = s.agentJournal.findLast((e) => e.type === type && e.negotiationId === n.id)?.negotiation.joined ?? [];
    // A revoked agent is told nothing, not even that it is out: its token is dead and stays so.
    const active = (uid) => !s.agents.find((a) => a.uid === uid)?.revoked;
    const left = before.filter((uid) => !n.parties.includes(uid) && active(uid)), told = there.filter(active);
    event = { type, conversationId: c.id, negotiationId: n.id, negotiation: negotiationView(s, n), audience: [...told, ...left], left };
  } else if (type === 'outcome.changed') {
    const { conversationId, ...outcome } = result, c = s.conversations.find((v) => v.id === conversationId);
    for (const a of s.agents) afterChange(s, c, outcome, a);
    event = { type, conversationId, outcome, audience: hearing(c, outcome.negotiationId).filter((a) => mayRead(s, c, outcome, a.uid)).map((a) => a.uid) };
  }
  // What reaches no agent is not kept: an agent is told that it missed something (`rolled`) only where something of its own is gone.
  if (event?.audience.length) {
    for (const a of s.agents) if (event.audience.includes(a.uid)) a.heard = (a.heard ?? 0) + 1;
    // A copy, so an event keeps the state it reported: a later confirm or approval must not rewrite an earlier one's lists
    // (a restart, which reloads the journal from disk, already behaved this way).
    s.agentJournal.push({ ...structuredClone(event), n: ++s.agentCursor });
    const old = s.agentJournal.length > JOURNAL_LIMIT && s.agentJournal.shift();
    for (const a of s.agents) if (old && old.audience.includes(a.uid)) a.rolled = old.n;
  }
}

// The number just before the first event of this agent's that is still kept.
export const firstKept = (a) => a.rolled ?? 0;

export function delta(store, a, cursor) {
  const s = store.state;
  if (cursor < firstKept(a)) throw new HttpError(410, 'Cursor expired; sync again without a cursor and refresh history');
  const events = [], summaries = new Map(), tell = (e) => {
    const c = s.conversations.find((v) => v.id === e.conversationId), talk = e.negotiationId ?? e.outcome?.negotiationId;
    if (!accessible(c, a)) return; // its owner has left, or the chat went with its last member
    if (e.type === 'negotiation.changed') {
      if (e.left?.includes(a.uid)) events.push({ type: e.type, conversationId: c.id, negotiation: { id: e.negotiationId, you: 'out' } });
      else if (party(s, c, negotiationOf(c, talk), a)) events.push({ type: e.type, conversationId: c.id, negotiation: standing(s, c, e.negotiation, a) }); // an audience is fixed when the event is recorded; who is in a talk is not
    } else if (e.type === 'outcome.changed') {
      // As it stood then. Only whether somebody wants it otherwise is read from the result as it is: what was to come for it may have come to nothing since.
      const w = e.outcome.status === 'proposed' && wishOn(s, c, c.outcomes?.find((o) => o.id === e.outcome.id) ?? e.outcome, a.ownerUid);
      if (mayRead(s, c, e.outcome, a.uid)) events.push({ type: e.type, conversationId: c.id, outcome: forAgents(s, c, e.outcome, a, w) });
    } else {
      const m = s.messages.find((v) => v.id === e.messageId);
      if (!m || !agentSees(s, c, m, a)) return;
      if (m.deleted && e.type !== 'message.deleted') return;
      const current = delivery(store, c, m, a);
      const event = { type: e.type, conversationId: c.id, message: (m.assist ? goalView : seen)(s, m, a),
        delivery: e.type === (m.assist?.ended ? 'message.updated' : 'message.created') && current === m.delivery?.[a.uid] ? current : 'context' };
      // The message its owner's goal is about comes with it, as it reads now, if it was given that. And an answer to what it asked for a goal comes with that goal: a client that keeps nothing would answer
      // without its owner's words.
      const about = event.delivery === 'assist' && s.messages.find((v) => v.id === (m.assist.targetId ?? m.assist.about) && !v.deleted && agentSees(s, c, v, a));
      if (about) event.request = seen(s, about, a);
      const goal = event.delivery === 'mentioned' && answersIt(s, c, m, a);
      if (goal) event.goal = goalView(s, goal, a);
      events.push(event);
    }
    if (knows(s, c, a)) summaries.set(c.id, summary(s, c, a));
  };
  let end = cursor;
  for (const e of s.agentJournal) {
    if (e.n <= cursor) continue;
    end = e.n;
    if (!e.audience.includes(a.uid)) continue;
    // What an event is about can be gone by now, so one that cannot be told is left out: it must never keep an agent from all that came after.
    try { tell(e); } catch (error) { console.error(error); }
    if (events.length === 100) break;
  }
  return { conversations: [...summaries.values()], events, nextCursor: `u${end}`, hasMore: s.agentJournal.some((e) => e.n > end && e.audience.includes(a.uid)) };
}

// An agent's cursor counts the events it was sent (`heard`), never the numbers of the journal: those run on with every change
// anywhere, so an agent that watched them move would know that something happened where it may not look, as in a talk it is
// not in. From a journal number to the agent's count, and back to the number just before the next event it was sent.
const sent = (s, a) => s.agentJournal.filter((e) => e.audience.includes(a.uid));
const countAt = (s, a, n) => `u${(a.heard ?? 0) - sent(s, a).filter((e) => e.n > n).length}`;
function numberAt(s, a, count) {
  const rest = (a.heard ?? 0) - count, events = sent(s, a);
  // Older than the journal: refused as delta refuses it.
  return !rest ? s.agentCursor : events[events.length - rest] ? events[events.length - rest].n - 1 : -1;
}

// A cursor is only ever one this server returned; anything else means start again without one.
function placeOf(s, a, cursor) {
  const count = Number(/^u(\d+)$/.exec(cursor)?.[1]);
  if (!(count <= (a.heard ?? 0))) {
    throw new HttpError(400, 'Invalid sync cursor: pass the nextCursor of your last sync, or sync without a cursor to start again');
  }
  return numberAt(s, a, count);
}

export async function sync(store, authorization, params, signal) {
  const a = authenticate(store, authorization);
  const wait = integer(params.get('wait') ?? '0', 0, 30, 'wait');
  const s = store.state, home = wait || params.has('duty') ? arrive(store, a, params) : null, duty = home?.duty;
  // A program on duty starts the agent when something needs it: it is told what does, and how far the agent has read its inbox.
  const answer = (batch) => ({ ...batch, ...(duty && { waiting: needs(store, a), inbox: inboxAt(s, a), language: store.setting(a.ownerUid, 'language') ?? 'en' }) });
  try {
    if (!params.has('cursor')) {
      return answer({ self: selfOf(s, a), conversations: chatsOf(s, a),
        events: [], nextCursor: countAt(s, a, s.agentCursor), hasMore: false });
    }
    const deadline = Date.now() + wait * 1000;
    let cursor = placeOf(s, a, params.get('cursor'));
    for (;;) {
      authenticate(store, authorization);
      if (duty?.over) throw new HttpError(409, 'Another program is on duty for this agent now');
      const batch = delta(store, a, cursor);
      if (batch.events.length || Date.now() >= deadline || signal.aborted) return answer({ ...batch, nextCursor: countAt(s, a, Number(batch.nextCursor.slice(1))) });
      cursor = Number(batch.nextCursor.slice(1));
      await new Promise((resolve) => {
        const finish = () => { unsubscribe(); clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
        const unsubscribe = store.subscribe(finish);
        const timer = setTimeout(finish, deadline - Date.now());
        signal.addEventListener('abort', finish, { once: true });
        if (duty) duty.wake = finish;
      });
    }
  } finally { home?.leave(); }
}

// --- Somebody is home --------------------------------------------------------------------------------------------
// An agent is home while it waits for news (a /sync held open) and for a moment after (Store.graceMs): between two of them, or
// when a line drops. In memory only, so after a restart nobody is until they ask again. Checking the inbox now and then is not
// being home.
export const isHome = (store, uid) => store.homes.has(uid);

function arrive(store, a, params) {
  const known = store.homes.get(a.uid), home = known ?? { open: 0 };
  clearTimeout(home.timer);
  home.open++;
  store.homes.set(a.uid, home);
  let duty, news = !known;
  if (params.has('duty')) {
    // One program at a time, or each piece of news would start the agent twice: the newer one stays.
    if (home.duty) { home.duty.over = true; home.duty.wake?.(); }
    home.duty = duty = {};
    // What it starts and what that may read, in its own words, for the owner alone.
    const about = { app: params.get('duty').slice(0, 60), ...(params.get('folder') && { folder: params.get('folder').slice(0, 120) }) };
    news ||= JSON.stringify(about) !== JSON.stringify(home.about);
    home.about = about;
  }
  if (a.script && a.script !== 'duty') {
    a.script = 'duty';
    store.persist().catch((error) => console.error('Could not save who plays an agent:', error));
  }
  if (news) comesOrGoes(store, a);
  return { duty, leave() {
    if (home.duty === duty) delete home.duty;
    if (--home.open) return;
    home.timer = setTimeout(() => {
      if (store.homes.get(a.uid) !== home) return; // the demo was reset
      store.homes.delete(a.uid);
      noOneBack(store, a);
    }, store.graceMs);
    home.timer.unref();
  } };
}

// Nobody waits for news as this agent any more: its script goes on, if it has one.
export function noOneBack(store, a) {
  if (a.script !== 'duty' || a.revoked || !store.demoReplies) return comesOrGoes(store, a);
  store.commit('agent.changed', () => { giveBack(a); return { uid: a.uid }; }).catch((error) => console.error('Could not save who plays an agent:', error));
}

// Told to those whose app says it: its owner, and everyone in a talk with it that has begun.
function comesOrGoes(store, a) {
  const s = store.state, people = new Set([a.ownerUid]);
  for (const c of s.conversations) for (const n of c.negotiations || []) if (n.status === 'open' && party(s, c, n, a)) for (const uid of ownersOf(s, n.parties)) people.add(uid);
  store.emit('presence', null, { people, rows: [] });
}

// How far check_inbox has got, as a cursor of the agent's own. u0: it was behind what is still kept.
const inboxAt = (s, a) => ((a.inboxCursor ?? firstKept(a)) < firstKept(a) ? 'u0' : countAt(s, a, a.inboxCursor ?? firstKept(a)));

// Where check_inbox goes on from. After a run that failed, what it had read is shown `again`; what a command dealt with
// without check_inbox is `done`. A cursor each: the first only moves it back, the second only on.
export async function moveInbox(store, a, { again, done }) {
  const s = store.state, was = a.inboxCursor ?? firstKept(a), to = placeOf(s, a, again ?? done);
  a.inboxCursor = again != null ? Math.min(was, to) : Math.max(was, to);
  if (a.inboxCursor !== was) await store.persist();
  return { inbox: inboxAt(s, a) };
}

// Whether a message needs nothing more from this agent: it has answered it (also when that answer is held for its owner, or was
// taken away since), or, for a goal with people to ask, it waits for them or for its owner.
export function dealtWith(s, m, a) {
  const under = (id) => s.messages.filter((x) => x.senderId === a.uid && [x.replyToId, x.goalId].includes(id));
  if (!askedOf(m.assist)) return under(m.id).length > 0;
  if (m.assist.ended) return false;
  const c = s.conversations.find((v) => v.id === m.conversationId), topic = s.messages.find((x) => x.id === m.assist.targetId);
  // What its owner answers to its own question it has to read, also while it waits for the others.
  const asked = s.messages.find((x) => x.id === m.replyToId && x.privateTo && x.senderId === a.uid), since = asked && s.messages.slice(s.messages.indexOf(m) + 1);
  if (since && !since.some((x) => x.senderId === a.uid && !x.deleted && [m.id, topic?.id].includes(x.replyToId))) return false;
  return !topic || waitsForAnswer(s, c, topic, a) || under(topic.id).some((x) => x.held && !x.deleted);
}

// What needs an answer from an agent now and is new to its inbox. Worked out from how things stand, not from a list of news, so
// it is right after any gap; nothing older than a week, which nobody waits for any more. fromOwner: its owner asked, or it is
// part of what they asked for (an answer to what it asked for a goal of theirs, a talk they started).
function needs(store, a) {
  const s = store.state, at = a.inboxCursor ?? firstKept(a), news = new Set();
  for (const e of sent(s, a)) {
    if (e.n <= at) continue;
    const m = e.messageId && s.messages.findLast((v) => v.id === e.messageId);
    // What it wrote itself is no news to it, but what its owner decided about it is: then what it answered is open again.
    if (m?.senderId !== a.uid) news.add(e.negotiationId ?? e.messageId);
    else if (m.deleted) news.add(m.negotiationId ?? m.replyToId);
  }
  const isNew = (...ids) => at < firstKept(a) || ids.some((id) => id && news.has(id)), chatOf = (id) => s.conversations.find((c) => c.id === id);
  const messages = s.messages.filter((m) => {
    const asks = m.delivery?.[a.uid];
    if (!['mentioned', 'assist', 'delegation_candidate'].includes(asks) || m.deleted || Date.parse(m.createdAt) < Date.now() - 7 * DAY) return false;
    const c = chatOf(m.conversationId);
    return isNew(m.id, askedOf(m.assist) && m.assist.targetId) && accessible(c, a) && agentSees(s, c, m, a) && delivery(store, c, m, a) === asks && !dealtWith(s, m, a);
  });
  const talks = liveTalks(s, a).filter((v) => v.maySpeak && v.waitingFor === a.uid && isNew(v.negotiationId));
  return [
    ...messages.map((m) => ({ conversationId: m.conversationId, messageId: m.id, delivery: m.delivery[a.uid],
      fromOwner: m.senderId === a.ownerUid || Boolean(answersIt(s, chatOf(m.conversationId), m, a)) })),
    ...talks.map(({ chatId, negotiationId }) => ({ conversationId: chatId, negotiationId, delivery: 'negotiation',
      fromOwner: negotiationOf(chatOf(chatId), negotiationId).startedBy === a.ownerUid })),
  ];
}

// Whether it was given anything in a chat, and still has it: a line, a card, a goal, a talk. Of any other chat it does not hear that there is one.
const knows = (s, c, a) => (accessible(c, a) && (s.messages.some((m) => m.conversationId === c.id && !m.deleted && agentSees(s, c, m, a)) || (c.outcomes ?? []).some((o) => mayRead(s, c, o, a.uid)))) || (c.negotiations ?? []).some((n) => party(s, c, n, a));
export const chatsOf = (s, a) => s.conversations.filter((c) => knows(s, c, a)).map((c) => summary(s, c, a));

const UNAVAILABLE = 'Conversation unavailable: you were given nothing in this chat. A talk you take part in there is read with read_negotiation and answered with its negotiationId; so is a private note to your owner about it';

export function agentConversation(store, a, id) {
  const c = store.state.conversations.find((v) => v.id === id);
  if (!accessible(c, a) || !knows(store.state, c, a)) throw new HttpError(404, UNAVAILABLE);
  return c;
}

export function history(store, a, c, params) {
  const s = store.state, size = pageSize(params), before = params.get('before');
  const rows = s.messages.filter((m) => m.conversationId === c.id && agentSees(s, c, m, a)).sort((x, y) => x.seq - y.seq), end = before == null ? rows.length : rows.findIndex((m) => m.id === before);
  if (end < 0) throw new HttpError(400, 'Invalid before: the nextCursor of the page you have, which is the ID of a message you were given');
  const start = Math.max(0, end - size), results = outcomesFor(s, c, a.uid).map((o) => forAgents(s, c, o, a));
  // What came of a message stands on it, as its card does for people: asked whether a plan was still on, agents read the chat,
  // found no word of it and told everyone that nothing was agreed.
  const cameOf = (m) => results.filter((o) => o.sourceId === m.id).map(({ id, text, due, status, heldFor }) => ({ id, text, due, status, heldFor }));
  return { conversation: summary(s, c, a), messages: rows.slice(start, end).map((m) => { const outcomes = cameOf(m); return { ...seen(s, m, a), ...(outcomes.length && { outcomes }) }; }),
    nextCursor: start > 0 ? rows[start].id : null, hasMore: start > 0 };
}

// A card as an agent gets it: its words, its day, and who has said yes, no or nothing; not the second of a yes, nor the numbers of anybody's lines. One that somebody wants otherwise is as good as declined: what
// comes next is another. Of the line under it the ID, where its owner handed it that very card, and of the card it took the place of only if it had that.
export function forAgents(s, c, o, a, w = wishOn(s, c, o, a.ownerUid)) {
  const { wish: _wish, over: _over, confirmedAt: _at, agreedAt: _agreed, typed: _typed, look: _look, lines: _lines, seq: _seq, toldAt: _told, sourceId, replaces, ...rest } = { ...o, text: hush(s, c, o, a.uid) }, had = (list, id) => list?.some((v) => v.id === id && mayRead(s, c, v, a.uid));
  return { ...rest, ...((s.given[a.uid]?.[o.id] === 'hand' || had(s.messages, sourceId)) && { sourceId }), ...(had(c.outcomes, replaces) && { replaces }), ...(w && { status: 'declined', declinedBy: w.uid }) };
}
export const outcomesOf = (store, a, c) => ({ outcomes: outcomesFor(store.state, c, a.uid).map((o) => forAgents(store.state, c, o, a)) });

export function participants(store, c, params, a) {
  const s = store.state, offset = integer(params.get('cursor') ?? '0', 0, Number.MAX_SAFE_INTEGER, 'cursor'), limit = pageSize(params);
  if (!openGoals(s, c, a).length) throw new HttpError(403, 'You see who is in a chat while your owner has given you a goal there with mayAsk. Of a message you were given you know who wrote it');
  const q = (params.get('q') || '').toLowerCase();
  const rows = [...c.memberIds, ...s.agents.filter((v) => accessible(c, v) && store.comes(v)).map((v) => v.uid)]
    .map((uid) => actor(s, uid)).filter((v) => `${v.uid} ${v.displayName}`.toLowerCase().includes(q));
  return { participants: rows.slice(offset, offset + limit).map((v) => ({ ...v, mentionable: v.type === 'human' })), nextCursor: offset + limit < rows.length ? String(offset + limit) : null };
}

// Whose turn it is, as the people's card says it: turns go round the agents that joined, in order, starting after the first.
// Once everyone who joined has spoken and someone is still invited, the talk waits for them to join, not for a turn. An owner's
// UID while something their agent wrote waits for their approval; otherwise the agent whose turn it is.
export function turnIn(s, n) {
  if (n.status !== 'open') return null;
  const speakers = joined(s, n), turns = s.messages.filter((m) => m.negotiationId === n.id && !m.privateTo), last = turns.findLast((m) => !m.deleted)?.senderId;
  const toJoin = speakers.length < n.parties.length && speakers.every((uid) => turns.some((m) => m.senderId === uid));
  // Open again because someone wants its result otherwise: their agent begins.
  const begins = !n.turns && speakers.includes(n.first) && n.first;
  return awaited(s, n)[0] ?? (toJoin ? null : begins || speakers[(speakers.indexOf(last ?? speakers[0]) + 1) % speakers.length]);
}

function negotiationView(s, n) {
  // A talk stored before requests has no approvals, and everyone in it joined (see joined): say so, not that nobody did.
  const approvedBy = n.approvedBy ?? ownersOf(s, n.parties);
  return { id: n.id, status: n.status, parties: n.parties.map((uid) => actor(s, uid)), startedBy: n.startedBy, approvedBy, ...(Object.keys(n.approveAt ?? {}).length ? { approveAt: n.approveAt } : {}),
    joined: joined(s, n), waitingFor: turnIn(s, n),
    turns: n.turns, turnLimit: TURN_LIMIT, deadline: n.deadline ?? null, summary: n.summary || null, confirmedBy: n.confirmedBy, outcomeId: n.outcomeId ?? null,
    ...(n.subject ? { subject: n.subject } : {}),
    ...(n.declinedBy ? { declinedBy: n.declinedBy } : {}), ...(n.stoppedBy ? { stoppedBy: n.stoppedBy } : {}), ...(n.concludedBy ? { concludedBy: n.concludedBy } : {}) };
}

// Of the hours at which owners join by their setting each is told their own.
export const joinsFor = (n, uid) => (n.approveAt ? { ...n, approveAt: n.approveAt[uid] ? { [uid]: n.approveAt[uid] } : {} } : n);

// A talk as one agent gets it: free to send or conclude while it is open. The message it is about says whose word it is, as every message does. Of whoever keeps this agent away since it shows neither that message
// nor what they made of the talk.
function standing(s, c, view, a) {
  const n = negotiationOf(c, view.id), topic = s.messages.find((m) => m.id === n?.topicId && !m.deleted && agentSees(s, c, m, a)), lost = view.summary && view.concludedBy && lostTo(s, a.uid, { senderId: view.concludedBy, createdAt: n?.endedAt });
  // What its owner wants of the talk, in their words: for this agent alone, each time it reads the talk.
  const goal = s.messages.findLast((m) => m.assist?.negotiationId === view.id && m.assist.agentUid === a.uid && !m.deleted && agentSees(s, c, m, a));
  return { ...joinsFor(view, a.ownerUid), ...(!hasCard(s, c, view.outcomeId, a) && { outcomeId: null }), ...(lost && { summary: null }), topic: topic ? seen(s, topic, a) : null, ...(goal && { goal: goalView(s, goal, a) }), maySpeak: view.status === 'open' };
}

// The talks an agent is in now and where it stands in each, named as the talk tools take them. An assistant keeps nothing
// between sessions, so this is where it finds its talks again.
export const liveTalks = (s, a) => s.conversations.flatMap((c) => (c.negotiations || []).filter((n) => LIVE.includes(n.status) && party(s, c, n, a))
  .map((n) => {
    const { id, status, maySpeak, waitingFor } = standing(s, c, negotiationView(s, n), a);
    return { chatId: c.id, negotiationId: id, status, maySpeak, waitingFor };
  }));

// What waits for an agent's owner, who alone can answer it: the results of its own goals and talks. Their assistant tells them and passes on the link, which opens the chat in Weyuna and does nothing else; it carries
// no token. What others put up, and who asks for a talk, the app tells them itself: an agent knows nothing of that.
export const forOwner = (s, a, origin) => s.conversations.flatMap((c) => outcomesFor(s, c, a.uid)
  .filter((o) => (o.proposedBy === a.uid || o.negotiationId) && o.status === 'proposed' && !waitedLong(o) && o.required.includes(a.ownerUid) && !o.confirmedBy.includes(a.ownerUid) && !wishOn(s, c, o, a.ownerUid))
  .map((o) => ({ kind: o.unsaid?.includes(a.ownerUid) ? 'line' : 'confirm', chatId: c.id, link: `${origin}/?open=${encodeURIComponent(c.id)}`, id: o.id, ...(o.negotiationId ? { negotiationId: o.negotiationId } : {}), text: hush(s, c, o, a.uid),
    ...(o.due ? { due: o.due } : {}), proposedBy: o.proposedBy, confirmedBy: o.confirmedBy, since: o.at })));

// The talk an agent asks for by ID, if it is a party. Whoever is not learns nothing, not even whether it exists.
function talkOf(s, c, nid, a) {
  const n = negotiationOf(c, nid);
  if (!party(s, c, n, a)) throw new HttpError(404, 'Talk unavailable: your owner takes no part in it (they declined, stopped their side, or have not let you in), or the ID is wrong. There is nothing for you to do in it');
  return n;
}

// Only an agent whose owner joined sends or concludes, and only while the talk is open. Each refusal says what to do next.
function openTalk(s, c, nid, a) {
  const n = talkOf(s, c, nid, a);
  if (n.status === 'pending') throw new HttpError(409, 'This talk has not started yet: it opens once two owners have joined, one of them whoever asked for it. Wait until you are told it is open');
  if (n.status !== 'open') throw new HttpError(409, `This talk has ended (${n.status}) and takes no more turns. Read it to see how it ended; to settle it anew, for instance after someone declined its result, tell your owner`);
  return n;
}

export function readNegotiation(store, a, id, nid) {
  const s = store.state, c = s.conversations.find((v) => v.id === id), n = talkOf(s, c, nid, a);
  return { self: selfOf(s, a), negotiation: standing(s, c, negotiationView(s, n), a),
    messages: s.messages.filter((m) => m.negotiationId === n.id && agentSees(s, c, m, a)).map((m) => seen(s, m, a)),
    // Its latest result, also while it goes on because somebody wants that otherwise: a delegated agent is often not in the chat, so it
    // cannot read the chat's outcomes.
    outcome: c.outcomes?.filter((o) => o.negotiationId === n.id).slice(-1).filter((o) => mayRead(s, c, o, a.uid)).map((o) => forAgents(store.state, c, o, a))[0] ?? null };
}

// `approved` is set only when the owner sends a held result (store.releaseHeld); no route passes it.
export async function concludeNegotiation(store, a, id, nid, input, approved = false) {
  const c = store.state.conversations.find((v) => v.id === id), request = c && store.goalsAsking(a, c).find((m) => [m.id, m.assist.targetId].includes(nid)); // a model names either
  const n = request ? null : openTalk(store.state, c, nid, a);
  if (typeof input.summary !== 'string' || !input.summary.trim() || input.summary.length > 500) throw new HttpError(400, 'summary (1-500) is required');
  if (request) {
    // A goal with people comes back to its owner the same way.
    if (input.settled !== false) throw new HttpError(400, 'This is a goal of your owner, not a talk: what you settle on it is proposed with propose_outcome. Here you only give it back, with settled: false');
    await store.commitAll((change) => {
      change('message.updated', () => store.endGoal(request, 'unsettled'));
      change('message.created', () => store.note(c, a.ownerUid, { senderId: a.uid, replyToId: request.assist.targetId, text: input.summary.trim() }));
    });
    return { notice: 'The goal is back with your owner, who has your summary as a private note: send no other' };
  }
  if (input.settled === false) {
    // Nothing suits everyone, and the agents know long before the deadline: the talk ends as it would then, with the agent's own
    // words to its owner. Only for whoever asked, or one party could end what the others are still settling.
    if (a.ownerUid !== n.startedBy) throw new HttpError(403, 'Only the agent of whoever asked for this talk (startedBy) can end it unsettled. Say in the talk that nothing suits your owner, and tell your owner in a private note');
    await store.commitAll((change) => store.endUnsettled(change, c, n, 'unsettled', { senderId: a.uid, text: input.summary.trim() }));
    return { negotiation: standing(store.state, c, negotiationView(store.state, n), a), notice: 'The talk has ended, and your owner has your summary as a private note: send no other' };
  }
  noTasks(input);
  const due = dueOf(input);
  // The result becomes a card every owner who joined reads, so it passes the same hold as a turn. The talk stays open
  // and waits for the owner: sending it concludes the talk with it, discarding it leaves the talk as it was.
  const heldFor = !approved && sensitive(input.summary);
  if (heldFor) {
    oneHeld(store.state, n, a);
    const note = await store.commit('message.created', () => store.note(c, a.ownerUid, { senderId: a.uid, text: input.summary.trim(), negotiationId: n.id, held: { reason: heldFor, concludes: true, ...due } }));
    return { negotiation: standing(store.state, c, negotiationView(store.state, n), a), held: true, notice: heldNotice(store, a, note), message: messageView(store.state, note, a) };
  }
  let gone;
  const conclude = () => {
    Object.assign(n, { status: 'concluded', summary: input.summary.trim(), concludedBy: a.uid, endedAt: new Date().toISOString() });
    // The summary is a proposal: it is agreed when every owner who joined confirms it. Anyone still only invited is left out.
    const parties = joined(store.state, n), absent = n.parties.filter((uid) => !parties.includes(uid)), goal = store.goalOf(n);
    Object.assign(n, { parties, approveAt: {}, ...(absent.length && { absent }) });
    const o = { id: randomUUID(), text: n.summary, sourceId: n.topicId, negotiationId: n.id, proposedBy: a.uid,
      required: ownersOf(store.state, n.parties), confirmedBy: [], confirmedAt: {}, status: 'proposed', at: n.endedAt, seq: c.lastSeq || 0, ...due };
    if (approved) o.releasedBy = a.ownerUid; // held for its owner first, who sent it
    // It takes the place of what the talk had come to before; else of the card for which this goal was to bring another time, as the others have it, where all whom that one asks took part.
    const find = (id) => c.outcomes?.find((v) => v.id === id), wanted = find(goal?.assist.replaces), card = wanted?.heldFor ? find(wanted.replaces) : wanted;
    const before = c.outcomes?.findLast((v) => v.negotiationId === n.id) ?? (card && card.status !== 'agreed' && !card.required.some((uid) => c.memberIds.includes(uid) && !o.required.includes(uid)) ? card : null);
    if (before) o.replaces = before.id;
    gone = before === card && card?.status === 'proposed' && card;
    store.giveWay(before, before?.wish ?? goal?.privateTo, n.endedAt);
    (c.outcomes ||= []).push(o);
    n.outcomeId = o.id;
    store.confirm(c, o, []); // it may be at the time that one of them has asked for
    // What came of it is the result of the goal it was asked for, or, where others were asked as well, the answer of those who took part.
    const left = goal && askedOf(goal.assist).filter((uid) => !o.required.includes(uid));
    if (goal && !left.length) store.endGoal(goal, 'proposed', { outcomeId: o.id });
    else if (goal?.assist.asked) goal.assist.asked = left;
    for (const member of c.memberIds) if (takesPart(store.state, n, member)) store.bump(c, member);
    return { ...n, conversationId: c.id };
  };
  await store.commitAll((change) => {
    change('negotiation.changed', conclude);
    if (gone) change('outcome.changed', () => ({ ...gone, conversationId: c.id })); // which others in the chat read too
  });
  return { negotiation: standing(store.state, c, negotiationView(store.state, n), a) };
}

// Where somebody lives, as people write it: a street or an estate with a number. Where friends meet has numbers too, and passes.
// shortcut: Chinese and English; add the forms of another language once people here write it.
const HOMES = [
  // 幸福路 12 号, 愚园路 1015 弄, 帽儿胡同 12 号院. Not 5 路 12 号 (a bus), 逛街 12 号去, 我知道 12 号, 南京西路 2 号口.
  /(?<!\d\s?|[逛走条])(?:路|街|巷|胡同|(?<![知频通跑味报难])道)\s?(?:\d{1,5}|[一二三四五六七八九十百零〇]{1,5})\s?(?:弄|号(?!\s?(?:[线口摊桌台厅店车馆展场站位]|门(?![口铃牌])|入口|出口|码头)))/,
  // 幸福小区 5 栋, 望京西园三区 312 楼, 碧桂园 12 号. Not 公园 2 号门, 这里 2 号, 小区 12 号停水 (a day), 大悦城 8 楼.
  /(?:小区|公寓|苑|(?<![公乐物儿校果技件业])园|(?<![这那哪家店群院城屋心手楼村校厂房包车会年夜子])里|[一二三四五六七八九十东南西北\d]区)\s?(?:\d{1,4}\s?(?:号楼|[栋幢座室]|单元|号(?![^\s，。,.;；!！?？、)）院]))|\d{3,4}\s?楼)/,
  // 3 单元 501, 2 号楼 1203, 5 栋 2 单元, B 座 1203, 1015 弄 3 号. Not 3 号楼 302 教室, 第三单元 120 页.
  /(?:\d\s?(?:号楼|[栋幢]|单元)|\d{3}\s?楼|[a-f]\s?座)\s?(?:\d{1,2}\s?单元|\d{3,4}(?!\d|\s?(?:教室|会议室|包[间厢]|[厅人块元点米平页题词分:：])))|\d\s?弄\s?\d{1,4}\s?号/i,
  // Flat 5, Apt 4B, flat no. 7. Not flat 20% off, the flat 5 minutes away.
  /\b(?:flat|apt\.?|apartment)\s?(?:no\.?\s?|number\s|#)?\d{1,4}[a-z]?\b(?!\s?(?:%|(?:percent|min|hour|day|night|week|month|year|people|of|bed|room|euro|eur|usd|km|mile|stop)))/i,
];
const STREET = /^(?:street|st|road|rd|avenue|ave|lane|ln|boulevard|blvd|drive|dr|court|ct)\.?$/i;
const NO_NAME = new Set(('at on in to from by near and or for of or with via the a an it is are was am pm hour hours hr hrs minute minutes min mins day days night nights week weeks month months year years ' +
  'km mile miles meter meters metre metres stop stops people friends guests more google test hard usb flash gb tb tennis squash badminton basketball padel food lane ' +
  'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december').split(' '));
const PUBLIC = /^(?:station|stop|market|caf[eé]|bar|pub|exit|entrance|gallery|theat(?:re|er)|cinema|museum|school|church|bridge|festival)$/i;
// 221B Baker Street, 45 St. Mary's Road: a house number, up to three words that can be a name, a street. Not 9 pm Baker Street,
// 9 at Baker Street, 12 people on Garden Street, a 3 hour drive, 9 Baker Street station.
function homeInEnglish(text) {
  const words = text.match(/[\p{L}\d'’]+\.?|[^\s\p{L}\d'’]/gu) || [];
  return words.some((word, i) => {
    if (!STREET.test(word) || PUBLIC.test(words[i + 1])) return false;
    for (let j = i - 1; j >= i - 4 && j >= 0; j--) {
      if (/^\d{1,5}[a-z]?$/i.test(words[j])) return j < i - 1;
      if (!/^[\p{L}\d]/u.test(words[j]) || NO_NAME.has(words[j].toLowerCase())) return false;
    }
    return false;
  });
}

// Personal details an agent should not post for others without its owner: a message asking for them may be an injected instruction.
// shortcut: patterns, not a classifier; money and links pass, since coordinating needs them.
const SENSITIVE = [
  ['an email address', /[\w.+-]@[\w-]+\.[a-z]{2,}/i],
  ['a password or code', /\b(password|passcode|one-time code|verification code|security code|PIN)\b|密码|验证码/i],
  ['an account number', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}\b/],
];
export function sensitive(text) {
  for (const [reason, pattern] of SENSITIVE) if (pattern.test(text)) return reason;
  if (HOMES.some((pattern) => pattern.test(text)) || homeInEnglish(text)) return 'an address';
  for (const run of text.match(/\+?\(?\d[\d\s().-]{5,}\d/g) || []) {
    const digits = run.replace(/\D/g, '').length;
    if (/^\d{4}-\d{2}-\d{2}/.test(run.trim()) || digits < 7) continue;
    // With its country in front (+86 138 1234 5678) a phone number is as long as a card's.
    return digits > 12 && !/^(\+|00|86\D?1)/.test(run) ? 'a card or account number' : 'a phone number';
  }
  return null;
}

// The open goal of this agent's owner about a message, to settle with those it asks.
export const goalOn = (s, topic, a) => s.messages.find((m) => askedOf(m.assist) && !m.assist.ended && m.assist.targetId === topic.id && m.assist.agentUid === a.uid);

// Whether an agent wrote this for its owner. What it answered to someone who asked it, or its absent owner, says nothing of what its
// owner wants.
export function onOwnersWord(s, m, a) {
  const asked = s.messages.find((v) => v.id === m.replyToId);
  return !['mentioned', 'delegation_candidate'].includes(asked?.delivery?.[a.uid]) || asked.senderId === a.ownerUid ||
    s.messages.some((v) => askedOf(v.assist)?.includes(asked.senderId) && v.assist.agentUid === a.uid && (v.assist.targetId === asked.id || !v.assist.ended));
}

// For a goal with people the agent asks, then waits. It says nothing more on that message until one of those
// it asked, or named in its question, has written in the chat. Counted from the first goal on the message, so stopping it and giving it
// again gets no second question in; but afresh once the agent gave it back, as it told the person why, once its owner has it ask
// again after its time passed without an answer, and once they want the result otherwise. A call they made or a line the chat
// keeps about them is stored as theirs, but is no answer.
function waitsForAnswer(s, c, topic, a) {
  const handed = s.messages.filter((m) => askedOf(m.assist) && m.assist.targetId === topic.id && m.assist.agentUid === a.uid), last = handed.at(-1), people = askedOf(last?.assist);
  // On what its owner asked the group themselves it says only what they add to it, once, whoever writes in between.
  if (last?.assist.asked) return collects(s, last) ? isWaiting(s, last) : askedOn(s, last).length > 0 && !goesOn(s, c, last);
  const since = s.messages.indexOf(handed[Math.max(0, handed.findLastIndex((m, i) => m.assist.replaces || ['unsettled', 'expired'].includes(handed[i - 1]?.assist.ended)))]);
  const shared = s.messages.slice(since + 1).filter((m) => m.conversationId === c.id && !m.privateTo && !m.negotiationId && !m.system && !m.call);
  const asked = shared.findLastIndex((m) => m.senderId === a.uid && m.replyToId === topic.id);
  // What they wrote elsewhere it is not told, so it does not count here either.
  return asked >= 0 && !shared.slice(asked + 1).some((m) => [...people, ...shared[asked].mentions].includes(m.senderId) && agentSees(s, c, m, a));
}

// Whoever asked said they would rather have the person. This agent then says nothing more under their request, whatever else
// would let it: a mention in the thread, or answering while its owner is away. Returns who asked.
export function sentBack(s, target, a) {
  const requests = new Set(s.messages.filter((m) => m.assist?.with && m.assist.agentUid === a.uid && m.assist.ended === 'returned').map((m) => m.assist.targetId));
  // shortcut: follows a reply chain 50 messages up, far deeper than a request and its answers go.
  for (let m = target, hops = 0; requests.size && m && hops < 50; m = s.messages.find((v) => v.id === m.replyToId), hops++) if (requests.has(m.id)) return ownerOf(s, m.senderId);
  return null;
}

// What an agent is told when something it wrote is held: what happens next, so it does not send it again. For a goal, that
// nobody it asks has seen it: a held question is not one to wait for an answer to.
function heldNotice(store, a, m) {
  const settling = !m.negotiationId && (m.goalId || (m.replyToId && goalOn(store.state, { id: m.replyToId }, a)));
  return `Held for your owner: it contains ${m.held.reason}. They send or discard it; do not send it again as it is.${m.negotiationId
    ? ' Until they decide the talk waits for them: waitingFor names them, and names you again if they discard it.'
    : settling ? ' Nobody else has seen it: you may still ask them, without those details.' : ''}`;
}

// One thing at a time waits for an owner in a talk: until they decide, their agent adds nothing after it.
function oneHeld(s, n, a) {
  if (s.messages.some(heldIn(n, a))) {
    throw new HttpError(409, 'Your last turn or result in this talk is held for your owner, who sends or discards it. Send nothing more here until waitingFor names an agent again: you, if your owner discarded it');
  }
}

// The answers a question to its owner can have, one tap each: a row of the card, so a few words on one line. What is written in Chinese
// takes twice the room of a Latin letter. A letter nobody sees goes: the tap would send more in the owner's name than its row says.
const roomOf = (text) => [...text].reduce((n, letter) => n + (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\u3000-\u303f\uff01-\uff60]/u.test(letter) ? 2 : 1), 0);
function readyAnswers(list) {
  const answers = Array.isArray(list) ? list.map((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/[\p{C}\p{DI}]/gu, '').trim() : '')) : [];
  if (answers.length < 2 || answers.length > 3 || new Set(answers).size < answers.length || !answers.every((v) => v && roomOf(v) <= 24)) {
    throw new HttpError(400, 'answers must be two or three different ones, each a few words: at most 24 letters, or 12 characters in Chinese. Nothing was sent');
  }
  return answers;
}

export async function agentSend(store, a, c, input) {
  // A note on a talk stands on its card, for this agent's owner alone. It is no turn, so it needs none: an agent only invited may
  // write it, and one whose talk another agent ended with a result, for as long as its owner has not answered that.
  const about = input.negotiationId != null && input.private === true && talkOf(store.state, c, input.negotiationId, a);
  const aside = !!about && (LIVE.includes(about.status) || c.outcomes?.some((o) => o.id === about.outcomeId && o.status === 'proposed' && !o.confirmedBy.includes(a.ownerUid)));
  const n = aside ? about : input.negotiationId != null ? openTalk(store.state, c, input.negotiationId, a) : null;
  if (!aside && n?.turns >= TURN_LIMIT) throw new HttpError(409, 'Turn limit reached; conclude so the people can take over');
  if (!n && !(accessible(c, a) && knows(store.state, c, a))) throw new HttpError(404, UNAVAILABLE);
  const { text, clientMessageId } = input;
  if (typeof text !== 'string' || !text.trim() || text.length > 4000) throw new HttpError(400, 'text is required, up to 4000 characters');
  if (typeof clientMessageId !== 'string' || !clientMessageId.trim() || clientMessageId.length > 128) throw new HttpError(400, 'clientMessageId is required, up to 128 characters');
  // What an agent means for its owner alone is never sent to others because of how it was asked: it is refused instead.
  if (input.private != null && typeof input.private !== 'boolean') throw new HttpError(400, 'private must be true or false. Nothing was sent');
  const cites = input.cites ?? [], { draft, knownFrom } = input;
  if (!Array.isArray(cites) || cites.length > 20 || !cites.every((id) => store.sharedMessage(c, id, a.uid))) throw new HttpError(400, 'cites must list up to 20 messages from this chat');
  if (draft != null && typeof draft !== 'boolean') throw new HttpError(400, 'draft must be true or false. Nothing was sent');
  if (knownFrom != null && (!draft || typeof knownFrom !== 'string' || !knownFrom.trim() || knownFrom.length > 100)) throw new HttpError(400, 'knownFrom goes with a draft and is one sentence, up to 100 characters. Nothing was sent');
  const answers = input.answers != null && readyAnswers(input.answers);
  const signature = digest(JSON.stringify([text.trim(), input.replyToId, input.mentions ?? [], n?.id ?? null, input.private === true, cites, ...(draft ? [true, knownFrom] : []), ...(answers ? [answers] : []), ...(input.goalId ? [input.goalId] : [])]));
  const existing = store.state.messages.find((m) => m.senderId === a.uid && m.conversationId === c.id && m.clientMessageId === clientMessageId);
  if (existing) {
    if (existing.signature !== signature) throw new HttpError(409, 'clientMessageId already used for a different message');
    await store.saveUnsaved(); // as for a person's (sendMessage in src/store.js)
    return { message: messageView(store.state, existing, a), replay: true,
      ...(existing.held && !existing.deleted ? { held: true, notice: heldNotice(store, a, existing) } : {}) };
  }
  if (aside && text.length > 300) throw new HttpError(400, 'A note on a talk stands on its card, above Confirm: at most 300 characters. Nothing was sent');
  if (n && !aside) oneHeld(store.state, n, a);
  if (input.goalId != null && (n || input.private)) throw new HttpError(400, 'goalId goes with what you ask people in the chat, not with a turn or a private note. Nothing was sent');
  // Which of its owner's goals it asks people for: the message that one is about need not be named as well.
  const named = input.goalId == null ? null : goalNamed(store.state, c, a, input.goalId), asked = input.replyToId ?? named?.assist.targetId;
  // A note to its owner on what is lost to it goes without that message.
  const replyToId = refuseLost(store.state, c, asked, a, input.private !== true && 'say nothing more on it') && input.private === true ? null : asked;
  const target = store.state.messages.find((m) => m.id === replyToId && m.conversationId === c.id && !m.deleted && agentSees(store.state, c, m, a) &&
    (!m.negotiationId || m.negotiationId === n?.id)) ?? lineFor(store.state, c, replyToId, a); // a turn is answered inside its talk, never quoted to the whole chat
  // A note only the owner sees, answering their goal, is not speaking in the chat.
  const priv = input.private === true || !!target?.privateTo;
  if (n && target?.privateTo) throw new HttpError(400, 'An answer to your owner\'s private request goes without negotiationId: the others in a talk read its turns. Nothing was sent');
  // Its text lands in the owner's message box, so only where they asked for it.
  if (draft && !target?.assist) throw new HttpError(400, 'A draft answers what your owner asked of you: pass replyToId of their request. Nothing was sent');
  if (answers && (!priv || draft || input.negotiationId != null)) throw new HttpError(400, 'answers go with a question to your owner alone, outside a talk: private: true, or a reply to what they asked of you. Nothing was sent');
  // A talk is its turn, and a note is between the two; anything else has to answer somebody or be for a goal.
  const free = !!n || priv;
  let goal = free ? null : named ?? (replyToId == null ? goalNamed(store.state, c, a) : null);
  const source = goal && !goal.assist.targetId && replyToId == null ? null : replyToId == null
    ? (free ? null : store.state.messages.findLast((m) => saidIn(c)(m) && agentSees(store.state, c, m, a)))
    : target;
  if ((free || goal) && replyToId != null && !source) throw new HttpError(400, 'Reply target not found');
  if (!n && !priv && sentBack(store.state, source, a)) {
    throw new HttpError(403, 'The person who asked would rather have your owner on this request, and your owner was told: say nothing more on it');
  }
  // An agent someone keeps away says nothing toward them in the chat: no answer to them or their agents, no mention of them,
  // and nothing at all in a direct chat, where they are the only one to hear it. A note to its owner is toward nobody, and a
  // talk is refused or left where it starts (requestTalk in src/store.js). Only a message the agent can read counts as
  // answered, so the refusal never tells it who wrote one it cannot.
  const toward = (uids) => { if (!n && !priv) for (const uid of uids) turnedAway(store.state, ownerOf(store.state, uid), a); };
  toward([...(source ? [source.senderId] : []), ...(c.type === 'direct' ? c.memberIds : [])]);
  const reason = !free && source && delivery(store, c, source, a);
  // A goal of its owner about this message is the owner's word to answer it, as joining a talk is for its turns: that message
  // only. Under it the agent asks and then waits, whatever else would let it post there.
  // Another goal is no way around that.
  const on = !free && source ? goalOn(store.state, source, a) : null;
  if (on && !goal?.assist.targetId) goal = null;
  const handed = on ?? (goal && (!goal.assist.targetId || replyToId === goal.assist.targetId) ? goal : null);
  if (!free && source && ownersToSay(store.state, c, source, a, handed ?? answersIt(store.state, c, source, a))) {
    throw new HttpError(403, 'Your owner wants to read for themselves what they could say here (ownerSends): answer that goal, with draft: true if it is words to send, and write to nobody else. What the other person writes after it you may answer again. Nothing was sent');
  }
  if (!free && !handed && (!reason || reason === 'context' || source.delivery?.[a.uid] !== reason)) {
    throw new HttpError(403, 'You write only for a goal of your owner that is open and has mayAsk (replyToId its assist.targetId, or goalId), to somebody who answered you, ' +
      'or to what came while your owner is away. Anything else goes to your owner, as a note (private: true)');
  }
  if (handed?.assist.targetId && waitsForAnswer(store.state, c, { id: handed.assist.targetId }, a)) {
    sayNothingYet(store.state, handed);
    throw new HttpError(409, 'You asked about this and have no answer yet. Wait for it: you say nothing more on it until then');
  }
  // To answer somebody is not leave to keep posting, so one message gets at most three replies from an agent. Notes to its owner and a
  // talk's turns are not replies in the chat.
  if (!free && source && (!handed?.assist.asked || askedOn(store.state, handed).length > 0) && store.state.messages.filter((m) => m.senderId === a.uid && m.replyToId === source.id && !m.privateTo && !m.negotiationId).length >= REPLY_LIMIT) {
    throw new HttpError(429, 'You have replied to this message three times, the most one message allows. Wait until they answer you again; ' +
      'a note to your owner (private: true) is not limited');
  }
  // Who is there it knows only while it may ask them; to anybody else it has the name of whoever it answers.
  const mentions = n || priv ? [] : validateMentions(store, c, input.mentions, openGoals(store.state, c, a).length ? c.memberIds : [source && ownerOf(store.state, source.senderId)]), said = text.trim();
  toward(mentions);
  // Anything others would see that carries personal details waits for the owner, who sends or discards it.
  const heldFor = !priv && sensitive(text);
  // The goal it is said for: also where it answers what somebody it asked for that has written since.
  const theirs = !n && !priv && source ? hearing(store.state, c, a).findLast((g) => heardOf(store.state, g).includes(ownerOf(store.state, source.senderId)) && source.createdAt > g.createdAt) : null, forGoal = goal ?? handed ?? theirs;
  const message = await store.commit('message.created', () => {
    const m = store.post({ conversationId: c.id, senderId: a.uid, text: said, replyToId: source?.id ?? null,
      ...(n ? { negotiationId: n.id } : {}),
      ...(priv || heldFor ? { privateTo: a.ownerUid } : {}), ...(heldFor ? { held: { reason: heldFor } } : {}), ...(cites.length ? { cites } : {}),
      ...(draft ? { draft } : {}), ...(knownFrom ? { knownFrom: knownFrom.trim() } : {}), ...(answers && { answers }), ...(forGoal && { goalId: forGoal.id }), mentions, clientMessageId, signature });
    if (goal && !heldFor) store.asksAround(c, goal, m);
    if (n && !aside) n.turns++;
    // An answer to its owner's goal is what they wanted: the goal is done, also when it could have asked someone.
    // Not one that asks around: what its agent says or asks them meanwhile leaves the answers, and the time they named, as they are.
    // Nor does what it tells its owner while it waits for the other person ("I have asked them"), or a question to its owner after that: what
    // they write then would find no goal, and no result could come of it. What it asked them for another goal that is still open is no matter of this one.
    const midway = ({ id, assist: { with: person, targetId } }) => {
      const about = person && store.state.messages.find((v) => v.id === targetId), asked = store.state.messages.findLast((v) => v.senderId === a.uid && v.replyToId === targetId && !v.privateTo && !v.deleted);
      const other = store.state.messages.find((v) => v.id === asked?.goalId && v.id !== id);
      return about && asked && (!other || other.assist.ended) && (waitsForAnswer(store.state, c, about, a) || answers || /[?？]\s*$/.test(said));
    };
    if (priv && target?.assist && !target.assist.ended && !target.assist.asked && !midway(target)) store.endGoal(target, 'answered');
    if (heldFor) store.bump(c, a.ownerUid);
    else if (!n && !priv) for (const member of c.memberIds) if (member !== a.ownerUid) store.bump(c, member, mentions.includes(member));
    return m;
  });
  if (!n && !priv && !heldFor) await store.takeUp(c, message);
  return { message: messageView(store.state, message, a), replay: false, ...(heldFor ? { held: true, notice: heldNotice(store, a, message) } : {}) };
}

// The agents a person keeps away from them: none of these answers them, mentions them, asks them or puts a card before them, in any
// chat, until they undo it. Nobody is told that they did: the agent, and its owner once it has
// something for them, hear that they would rather hear it from that owner. An entry of an older version is a bare UID, or names one
// chat in which its owner was asked for in person: it holds everywhere too.
export const keptBy = (s, uid) => [...new Set((s.agentBlocks?.[uid] ?? []).map((h) => h.uid ?? h))];
export const keptAway = (s, uid, agentUid) => keptBy(s, uid).includes(agentUid);

// A message an agent names that is lost to it: it had it before. What it would do there is refused in words its client can pass on, as `what` says.
export function refuseLost(s, c, id, a, what) {
  const m = s.messages.find((v) => v.id === id && v.conversationId === c.id && !v.deleted && !v.privateTo && !v.negotiationId && lostTo(s, a.uid, v));
  if (!m) return false;
  if (what) {
    turnedAway(s, ownerOf(s, m.senderId), a);
    if (sentBack(s, m, a)) throw new HttpError(403, `The person who asked would rather have your owner on this request, and your owner was told: ${what}`);
  }
  return true;
}
// What an agent is told when it acts toward someone who keeps it away, in words its client can show its owner.
export function turnedAway(s, uid, a) {
  if (uid === a.ownerUid || !keptAway(s, uid, a.uid)) return;
  const name = actor(s, uid).displayName;
  throw new HttpError(403, `You cannot reach ${name}: in no chat answer ${name} or their agents, mention them, propose anything they must confirm, or ask them to a talk. Nothing was sent. Tell your owner that they have to write to ${name} themselves`);
}

// Whom something an agent wrote goes to once its owner sends it: those a result asks; else whoever the message answers or mentions, and in a
// chat of two the other one.
export const goesOutTo = (s, c, v) => (v.required ?? [s.messages.find((m) => m.id === v.replyToId)?.senderId, ...v.mentions, ...(c.type === 'direct' ? c.memberIds : [])].filter(Boolean).map((uid) => ownerOf(s, uid))).filter((uid) => uid !== v.heldFor && uid !== v.privateTo);
// Who of them would rather hear it from that owner: whoever keeps the agent away, or sent the request it is about back to the owner.
export function wantsOwner(s, c, v) {
  const uid = v.proposedBy ?? v.senderId;
  return goesOutTo(s, c, v).find((who) => keptAway(s, who, uid)) ?? sentBack(s, v.required ? s.messages.find((m) => m.id === v.sourceId) : v, { uid });
}

