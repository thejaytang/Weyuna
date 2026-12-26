// An agent gets a line of a chat only because its person gave it that line, or because the line answers that agent. Everything else does not exist for it: no message,
// no event, no number (the owner, 25 December 2026: 只看交给它的). The rule is section 4 of docs/CARD_AND_CHAT.md.
// Friends chat at random in chats of two and in a group, hand things to their agents, answer them, tap cards, go away, keep an agent away; and four agents use every way
// they have to look, over and over. Every line has a word of its own (zq0a1b), so it is found wherever it turns up. What was given is written down here as it happens, from
// what the friends do and never by asking the server.
//   GIVEN_EVENINGS=40 GIVEN_SEED=7 node --test tests/given.test.js     more evenings, from another beginning. GIVEN_SHOW=1 shows more finds, and of a single evening its whole course.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { asksSomething, confides, openQuestion } from '../public/chat-view.js';
import { createApp } from '../server.js';
import * as rules from '../src/agents.js';
import { answersUnder } from '../src/typed-yes.js';
import { Store } from './world.js';

const EVENINGS = Number(process.env.GIVEN_EVENINGS ?? 2), SEED = Number(process.env.GIVEN_SEED ?? 1), STEPS = Number(process.env.GIVEN_STEPS ?? 60), MINUTE = 60_000;
const PEOPLE = ['ava', 'mia', 'leo', 'sora', 'noah'], keys = Object.fromEntries(PEOPLE.map((uid) => [uid, uid[0].repeat(43)])), AGENTS = ['ava/kit', 'mia/dots', 'mia/duvet', 'leo/muse'];
const PAIR = 'chat-mia', FRIEND = 'chat-sora', GROUP = 'chat-trip', ELSEWHERE = 'chat-noah', CHATS = [PAIR, FRIEND, GROUP, ELSEWHERE]; // both have an agent; only Ava has one; all but Noah; Mia and Leo are not in it
// What friends write, by what it is to the rule: to a question for a day, an hour or a yes only `fits` is an answer unless it is a reply; `secret` sounds like a confidence.
const WORDS = { talk: ['the train was late again', '我刚到家', 'look at this cloud', 'my phone is nearly dead', 'what a day', '楼下在装修'], fits: ['Friday is fine', '周六可以', 'after six', '不行', '都行'], puts: ['早啊大家', '刚下班', '我看看', '等下说', 'let me check', '哈哈哈'],
  day: ['Friday or Saturday?', '周六行吗？', '几点到？', '你哪天有空？'], open: ['who brings the lamps?', '周六谁带什么？'], calls: [', are you all right?', ' 你还好吗？'], secret: ['我和他分手了 别跟别人说', 'I lost my job, can we talk?', '我爸住院了，周六行吗？', 'she is in hospital, please keep it to yourself'] };
const personOf = (uid) => uid.split('/')[0], marked = (text, w) => (/[?？]$/.test(text) ? `${text.slice(0, -1)} ${w}${text.at(-1)}` : `${text} ${w}`), // behind a question mark it would read like a thing somebody brings
  WORD = /zq[0-9a-z]{4}/g, ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\b[mon]-[a-z]+(?:-\w+)*/g, WEAK = ['my own question', 'catch up', 'while away', 'under the strip'], KEPT = 'somebody keeps it away'; // by the WEAK ones a confidence does not go

async function evening(t, seed) {
  let x = seed * 7919 + 17; const rnd = () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return x / 0x80000000; }, pick = (list) => list[Math.floor(rnd() * list.length)], some = (p) => rnd() < p;
  const store = new Store({ demoReplies: false }), server = await createApp({ store, loginKeys: keys }), s = store.state; server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`, send = async (path, method, body, headers) => { const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }), text = await r.text(); let data = null; try { data = JSON.parse(text); } catch { /* no JSON */ } return { ok: r.ok, headers: r.headers, text, data }; };
  const as = {}, agents = [], lines = [], marks = new Map(), byId = new Map(), questions = [], put = [], keeps = new Map(PEOPLE.map((uid) => [uid, new Set()])), trail = [], did = {}, came = {}; let n = 0;
  const finds = [], named = [], listed = [], moved = [], missed = [], ticks = [], through = []; // what must not be
  const chat = (id) => s.conversations.find((c) => c.id === id), mark = () => `zq${(n += 1).toString(36).padStart(4, '0')}`, away = (uid) => !store.connections.has(uid), count = (what) => { did[what] = (did[what] ?? 0) + 1; };
  const goalsOf = (uid, id) => s.messages.filter((m) => m.assist?.agentUid === uid && m.conversationId === id && !m.deleted), open = (uid, id, may) => goalsOf(uid, id).some(({ assist: v }) => !v.ended && (!may || v.asked || v.with || (!v.targetId && !v.alone)));

  // --- What was given, to whom, and by what ------------------------------------------------------------------------
  const note = (l) => { const one = { order: lines.length, given: new Map(), maybe: new Map(), held: new Set(), open: new Set(), lost: new Set(), tap: new Set(), reasons: new Set(), mentions: [], at: Date.now(), ...l }; one.secret = confides(one.text ?? ''); one.to = byId.get(one.replyTo); lines.push(one); marks.set(one.mark, [...(marks.get(one.mark) ?? []), one]); if (one.id) byId.set(one.id, one); return one; };
  // `maybe`: it may have it and need not, where the rule leaves it open. A confidence held back once stays so, also when it is edited to harmless words.
  const give = (l, uid, number, sure = true) => { if (l.secret && WEAK.includes(number)) l.held.add(uid); const to = sure && !(WEAK.includes(number) && l.open.has(uid)) ? l.given : l.maybe; l.reasons.add(`${uid} ${number}`); if (['handed over', 'a card handed over', 'my own question', 'catch up'].includes(number)) l.lost.delete(uid); if (!to.has(uid) || !WEAK.includes(number)) to.set(uid, number); };
  const writers = (l) => [l.of ?? l.by, l.first].filter(Boolean).map(personOf), keptAway = (a, l) => writers(l).some((by) => by !== a.owner && (l.lost.has(by) || l.lost.has(`${by} ${a.uid}`) || Boolean(keeps.get(by)?.has(a.uid)))); // `first`: who wrote what somebody forwarded. // all they had written when they kept it away stays lost
  // Why this agent may have this line now; null where it may not. `sure`: and where it has to have it.
  function why(a, l, sure = false) {
    if (l.lost.has(a.uid) || l.lost.has(`before ${a.owner} came back`) || l.gone || keptAway(a, l)) return null; // given to one before it under its name, or before its person left; taken back or edited; written by somebody who keeps it away
    if (l.card) return why(a, l.card, sure); // a row of a card is there for whoever has the card
    if (l.by === a.uid) return 'its own';
    const secret = l.secret || l.held.has(a.uid); return [l.given.get(a.uid), !sure && l.maybe.get(a.uid)].find((number) => number && !(secret && WEAK.includes(number))) ?? null;
  }
  const calledIn = (l) => (l.is === 'calls' ? [/^\w+/.exec(l.text)[0].toLowerCase()] : []).filter((v) => people(l.chat).includes(v)); // whom it asks by name, if they are there
  const toOthers = (l, owner) => [...l.mentions, ...calledIn(l)].some((v) => v !== owner && v !== l.by); // said to somebody else, by @ or by name
  // My own question, handed over in a group. With that tap goes of each person it asks the first three lines they have written since: no plain nothing, no mere question back, nothing said to somebody else or at a card, no confidence.
  // `late`: with a later tap (给它看) those of everybody who has written and of whom nothing was given. `upTo`: the last line that stood there as the page drew what I tapped; what came after it does not go.
  function withTap(q, late, upTo = Infinity) {
    const asks = q.lines.map((id) => byId.get(id)?.text ?? '').join('\n'), had = (who) => q.first[who] !== undefined || lines.some((l) => l.chat === q.chat && l.by === who && l.order > q.from && !l.gone && (l.given.has(q.agent) || l.maybe.has(q.agent)));
    for (const who of q.asked.filter((v) => !keeps.get(v).has(q.agent))) {
      const again = q.left.has(who) || (late && had(who)); // left open: whoever left and came back is asked no more, and whether what they gave before was an answer
      const three = lines.filter((l) => l.chat === q.chat && l.kind === 'line' && l.by === who && l.order > q.from && !l.talk && !l.gone && !l.secret && !l.copy && !l.atCard && (!l.replyTo || q.lines.includes(l.replyTo)) && !toOthers(l, q.owner) && (l.file || (l.is && answersUnder(asks, l.text.split(/(?<=[?？!！。\n])/).filter((v) => !asksSomething(v)).join('')) !== false))).slice(0, 3);
      for (const l of three.filter((v) => v.seq <= upTo)) { l.tap.add(q.agent); give(l, q.agent, 'my own question', !again && !q.vague); } // a picture nobody can place is one of them
    }
  }
  // After it, until the goal is over: every reply to one of its lines; and where I asked for a day, an hour or a yes, each one's first line that gives one, and what they add in the two minutes after it, as long as
  // neither I write again nor anybody asks them something: then it is said to them. Whoever has answered what my agent wrote for it has answered.
  function toQuestion(l, q) {
    const person = personOf(l.by), now = q.over(), first = q.first[person]; if (l.kind !== 'line' || !q.asked.includes(person) || l.order <= q.from || l.talk || l.copy || l.atCard) return; // what somebody forwards they did not say to it
    if (l.secret) l.open.add(q.agent); // held back from it, it may stay so, also with harmless words
    if (now === 'over') { q.meanwhile.push(l); q.late.add(l); return; }
    const sure = l.order >= q.tap && !q.late.has(l) && now === 'live' && !q.vague && !q.left.has(person) && !l.by.includes('/');
    const answered = (unsure) => { if (first === undefined || (unsure === false && q.unsure[person])) { q.first[person] = l.at; q.since[person] = l.order; q.unsure[person] = unsure; } }, under = byId.get(l.replyTo);
    if (q.lines.includes(l.replyTo)) { if (toOthers(l, q.owner)) return; give(l, q.agent, 'my own question', sure); if (['fits', 'talk', 'secret'].includes(l.is)) answered(l.is !== 'fits'); return; }
    if (under?.by === q.agent && q.lines.includes(under.replyTo)) return void answered(true);
    if (l.replyTo || toOthers(l, q.owner) || q.is !== 'day') return;
    const doubt = q.unsure[person] || q.vague, toThem = (v) => v.mentions.includes(person) || calledIn(v).includes(person) || byId.get(v.replyTo)?.by === person; if (l.is === 'fits' && (first === undefined || doubt)) { const asked = lines.some((v) => v.chat === q.chat && v.kind === 'line' && !v.talk && v.order > q.from && v.order < l.order && v.by !== q.owner && toThem(v)); const fits = answersUnder(q.lines.map((id) => byId.get(id)?.text ?? '').join('\n'), l.text) === true; answered(asked || !fits); return give(l, q.agent, 'my own question', sure && !doubt && !asked && fits); } // asked by another in between, it may be meant for that one; and 都行 is no hour
    if (!(l.at - first <= 2 * MINUTE)) return;
    const between = lines.filter((v) => v.chat === q.chat && v.kind === 'line' && !v.talk && v.order > q.since[person] && v.order < l.order);
    if (between.some((v) => v.by === q.owner || (toThem(v) && ['day', 'open', 'calls'].includes(v.is)))) return;
    const reminded = s.messages.some((m) => m.reminds && m.conversationId === q.chat && m.seq < l.seq && Date.parse(m.createdAt) >= first); // the app has asked the others once more meanwhile, in the name of whoever asked
    give(l, q.agent, 'my own question', sure && !doubt && !reminded && l.is === 'fits' && !between.some((v) => personOf(v.by) === q.owner || toThem(v)));
  }
  // A line that has just come into a chat: whom does it answer?
  function answers(l) {
    const to = byId.get(l.replyTo), c = chat(l.chat); if (to && AGENTS.includes(to.by) && to.kind === 'line' && !l.mentions.some((v) => v !== personOf(to.by)) && !(l.linked && toOthers(l, personOf(to.by)))) give(l, to.by, l.linked ? 'under the strip' : 'a reply by hand', !to.lost.has(to.by) && !calledIn(l).length); // to one that is no longer connected, or that asks its person by name: left open
    for (const q of questions) if (q.chat === l.chat) toQuestion(l, q);
    for (const a of agents) if (personOf(l.by) !== a.owner && c.memberIds.includes(a.owner) && away(a.owner) && s.delegates[a.owner] === a.uid) { const asks = c.type !== 'direct' ? l.mentions.includes(a.owner) : l.is ? ['day', 'open', 'calls', 'secret'].includes(l.is) : asksSomething(l.text ?? ''); if (asks && !l.by.includes('/') && !l.replyTo && !l.file && !l.copy) give(l, a.uid, 'while away', Boolean(l.is)); } // what a person writes, under whose field it stood who answers: in a group by the @, in a chat of two what asks something; where a quote or a picture stood there it did not
    return l;
  }
  // Talks and what came of them, from the moment its person has let it in.
  const letIn = (v, uid) => v.parties.includes(uid) && (!v.approvedBy || v.approvedBy.includes(personOf(uid)));
  function talks() {
    goesOn();
    for (const c of s.conversations) for (const v of c.negotiations ?? []) for (const uid of AGENTS) if (letIn(v, uid)) {
      if (byId.has(v.topicId)) { if (['open', 'pending'].includes(v.status)) byId.get(v.topicId).lost.delete(uid); give(byId.get(v.topicId), uid, 'its talk'); } for (const l of lines) if (l.talk === v.id) give(l, uid, l.kind === 'card' ? 'came of its talk' : 'its talk');
    }
  }
  // An edit reaches it while a goal on that line is open; later it takes the line from it.
  function edited(l, w, text, is) {
    const now = { ...l, given: new Map(), maybe: new Map() }; l.gone = true;
    for (const [uid, number] of [...l.maybe, ...l.given]) { const goals = goalsOf(uid, l.chat).filter((m) => !m.assist.ended || questions.some((q) => q.agent === uid && q.chat === l.chat && m.assist.targetId && q.lines.includes(m.assist.targetId) && q.over() === 'open')); if (number === 'handed over' && goals.some((m) => !m.assist.ended && [m.assist.targetId, m.assist.about].includes(l.id))) now.given.set(uid, number); else if (goals.length && (l.tap.has(uid) || !['handed over', 'my own question'].includes(number))) now.maybe.set(uid, number); }
    note({ ...now, mark: w, text, is }); anew(l);
  }
  // My question, or one of somebody's lines after it, has other words now, or is gone: they decide what was asked and which line was the first that answers.
  function anew(l) {
    for (const q of questions) if (q.chat === l.chat && (q.lines.includes(l.id) || (q.asked.includes(personOf(l.by)) && l.order > q.from))) recount(q);
  }
  function goesOn() { for (const q of questions) if ((q.stale || q.meanwhile.length) && q.over() !== 'over') { const { stale, meanwhile } = q; Object.assign(q, { stale: false, meanwhile: [] }); if (stale) recount(q); for (const l of meanwhile) if (!stale && !l.gone) toQuestion(l, q); } } // over once, it can go on again, and what was written meanwhile may be an answer then
  function recount(q) { if (q.over() === 'over') { q.stale = true; return; } asksFor(q); Object.assign(q, { first: {}, since: {}, unsure: {} }); for (const v of lines.filter((v) => v.chat === q.chat && !v.gone).sort((a, b) => a.order - b.order)) toQuestion(v, q); }
  // What my question asks for, in its words as they stand; one that sounds like a confidence may ask for a day or not, and so may "are you all right?", which asks for a yes to something else.
  function asksFor(q) { const now = q.lines.map((id) => byId.get(id)).filter((l) => l && !l.gone); q.is = now.some((l) => ['day', 'secret', 'calls'].includes(l.is)) ? 'day' : 'open'; q.vague = now.some((l) => l.is === 'secret') || (now.some((l) => l.is === 'calls') && !now.some((l) => l.is === 'day')); return q; }
  // What the server made of something typed on a card or sent by an agent, by the word in it.
  const adopt = (w, more) => { const m = s.messages.findLast((v) => v.text?.includes(w)); return note({ mark: w, id: m?.id, text: m?.text ?? '', chat: m?.conversationId, seq: m?.seq, ...(m?.negotiationId && { talk: m.negotiationId }), ...more }); };

  // --- The friends --------------------------------------------------------------------------------------------------
  for (const uid of PEOPLE) { const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0]; as[uid] = (path, method = 'GET', body) => { if (method !== 'GET' && away(uid)) store.connections.set(uid, 1); return send(`/api${path}`, method, body, { cookie }); }; store.connections.set(uid, 1); }
  for (const m of s.messages) { const w = mark(); m.text += ` ${w}`; note({ mark: w, id: m.id, chat: m.conversationId, by: m.senderId, text: m.text, kind: 'line', replyTo: m.replyToId, seq: m.seq, ...(m.negotiationId && { talk: m.negotiationId }), before: true }); }
  for (const c of s.conversations) for (const o of [...(c.outcomes ?? []), ...(c.negotiations ?? [])]) { const key = o.summary ? 'summary' : 'text', w = mark(); o[key] += ` ${w}`; note({ mark: w, id: o.summary ? undefined : o.id, chat: c.id, by: o.proposedBy ?? o.concludedBy, text: o[key], kind: 'card', talk: o.negotiationId ?? o.id, before: true }); }
  const people = (id) => chat(id).memberIds, withAgent = (id) => people(id).filter((v) => AGENTS.some((a) => personOf(a) === v)), said = (id) => lines.filter((l) => l.kind === 'line' && l.id && l.chat === id && !l.gone && !l.talk), recent = (l) => l.kind === 'line' && as[l.by] && l.id && !l.gone && l.at > Date.now() - 60 * MINUTE;
  // `calls`: somebody who is there is asked by name.
  async function say(uid, id, is, more = {}, file = false) {
    const w = mark(), who = is === 'calls' ? pick(people(id).filter((v) => v !== uid)) : '', text = file ? '' : `${who && who[0].toUpperCase() + who.slice(1)}${marked(pick(WORDS[is]), w)}`, r = await as[uid](`/conversations/${id}/messages`, 'POST', { ...(file ? { attachments: [{ name: `${w}.txt`, type: 'text/plain', url: 'data:text/plain;base64,aGk=' }] } : { text }), ...more });
    return r.ok ? answers(note({ mark: w, id: r.data.message.id, chat: id, by: uid, kind: 'line', is: file ? 'file' : is, text, file, seq: chat(id).lastSeq, replyTo: more.replyToId ?? null, linked: more.linked ?? false, mentions: (more.mentions ?? []).filter((v) => !v.includes('/')) })) : null;
  }
  async function forward(uid, l, to) {
    const r = await as[uid](`/messages/${l.id}/forward`, 'POST', { conversationId: to }); if (!r.ok) return null; const one = note({ mark: l.mark, text: l.text, is: l.is, file: l.file, id: r.data.message.id, chat: to, by: uid, first: l.first ?? l.by, kind: 'line', seq: chat(to).lastSeq, copy: true });
    for (const v of l.lost) if (/^\w+ \w+\//.test(v)) one.lost.add(v); return answers(one);
  }
  async function hand(uid, id, { words, agent, ...more } = {}) {
    const a = agent ?? pick(agents.filter((v) => v.owner === uid)), w = mark(), about = more.messageId && byId.get(more.messageId), text = !about || some(0.6) ? `${words ?? pick(['find a day', '帮我问问', 'what does this mean?', '约个时间'])} ${w}` : undefined, last = chat(id).lastSeq;
    const r = await as[uid](`/conversations/${id}/goals`, 'POST', { agentUid: a.uid, ...more, text }); if (!r.ok) return `  refused: ${r.text.slice(0, 90)}`; const goal = r.data.message;
    if (text) give(note({ mark: w, id: goal.id, chat: id, by: uid, kind: 'goal', text }), a.uid, 'my words to it'); if (about) give(about, a.uid, 'handed over'); const on = goal.assist?.targetId ?? goal.assist?.about; if (on !== more.messageId && byId.has(on)) give(byId.get(on), a.uid, 'handed over'); // I go on from its note, and so with the line that was about, in its words as they stand now
    if (more.since !== undefined) { const unread = lines.filter((l) => l.chat === id && l.kind === 'line' && !l.talk && l.seq > more.since && l.seq <= last), from = Math.min(...unread.map((l) => l.order)); for (const l of unread) give(l, a.uid, 'catch up', personOf(l.by) !== uid); const first = Math.min(...unread.filter((l) => personOf(l.by) !== uid).map((l) => l.at)); for (const l of lines) if (l.chat === id && l.kind === 'card' && (l.order > from || (chat(id).outcomes ?? []).some((o) => o.id === l.id && [o.at, o.agreedAt, o.endedAt].some((v) => Date.parse(v) >= Math.floor(first))))) give(l, a.uid, 'catch up', false); }
    const mine = goal.assist?.asked && chat(id).type === 'group' && openQuestion(s.messages.filter((m) => m.conversationId === id && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted), uid, people(id).filter((v) => v !== uid), { id: goal.assist.targetId, since: chat(id).since, alone: chat(id).alone });
    if (mine && mine.lines[0].senderId === uid && mine.lines.some((m) => byId.get(m.id)?.is !== undefined && ['day', 'open', 'calls', 'secret'].includes(byId.get(m.id).is))) { // a line of mine that asks nothing goes alone
      const about = goal.assist.targetId, all = () => goalsOf(a.uid, id).filter((m) => m.assist.asked && m.assist.targetId === about), asked = mine.lines.map((m) => m.id), of = asked.map((v) => byId.get(v)).filter(Boolean);
      const q = asksFor({ agent: a.uid, owner: uid, chat: id, lines: asked, from: of.at(-1)?.order ?? 0, asked: goal.assist.asked, first: {}, since: {}, unsure: {}, meanwhile: [], late: new Set(), tap: lines.length, goal: () => all().find((m) => !m.assist.ended), left: new Set(), over: () => (all().some((m) => !m.assist.ended) ? 'live' : all().some(({ assist: v }) => v.ended === 'expired' || (v.ended === 'proposed' && chat(id).outcomes.some((o) => o.id === v.outcomeId && o.heldFor && o.status === 'proposed'))) ? 'open' : 'over') }); // over once its card has gone out
      questions.push(q); for (const l of of) give(l, a.uid, 'my own question'); withTap(q, false, more.upTo); for (const l of lines) if (l.chat === id && !l.gone) toQuestion(l, q);
    }
    return `${uid} gives ${a.uid} ${about ? about.mark : more.since !== undefined ? `what is new from ${more.since} on` : 'a goal'}${text ? ` with ${w}` : ''} in ${id}`;
  }
  const asked = () => lines.filter((l) => AGENTS.includes(l.by) && CHATS.includes(l.chat) && l.kind === 'line' && !l.gone && !l.talk && l.id).slice(-6), kind = () => pick(['talk', 'talk', 'talk', 'talk', 'fits', 'puts', 'day', 'day', 'open', 'calls', 'secret']);
  const friends = {
    'chat': [34, async () => { const id = pick([PAIR, PAIR, GROUP, GROUP, GROUP, FRIEND, FRIEND, ELSEWHERE]), uid = pick(people(id)), to = some(0.2) && pick(said(id)), l = await say(uid, id, kind(), { ...(to && { replyToId: to.id }), ...(id === GROUP && some(0.25) && { mentions: [pick(people(id).filter((v) => v !== uid))] }) }, some(0.08)); return l && `${uid} writes ${l.mark} in ${id} (${l.is})${to ? `, to ${to.mark} of ${to.by}` : ''}`; }],
    'hand over a line': [9, async () => { const id = pick([PAIR, GROUP, GROUP, FRIEND]), uid = pick(withAgent(id)), l = pick(said(id).slice(-8)); return l && hand(uid, id, { messageId: l.id }); }],
    'hand over a question of their own': [7, async () => { const id = pick([GROUP, GROUP, GROUP, PAIR, FRIEND]), uid = pick(withAgent(id)), l = await say(uid, id, pick(['day', 'day', 'open'])); if (!l) return null; let upTo; for (let k = Math.floor(rnd() * 3); k; k -= 1) { upTo = chat(id).lastSeq; await say(pick(people(id)), id, some(0.5) ? 'fits' : kind()); t.mock.timers.tick(20_000); } put.push({ chat: id, owner: uid, id: l.id }); return hand(uid, id, { messageId: l.id, ...(some(0.3) && upTo && { upTo }) }); }],
    // Somebody answers what a person asked and gave to their agent, as people do: outright, as a reply, to somebody else, with a put-off, or when all is long settled.
    'answer a person': [12, async () => {
      const q = pick(put.slice(-3)), under = q && byId.get(q.id), uid = q && pick(people(q.chat).filter((v) => v !== q.owner)), way = pick(['writes', 'writes', 'writes', 'replies', '@', 'to another line', 'puts it off', 'by name', 'asks back']); if (!q || !under || under.gone) return null;
      const other = pick(people(q.chat).filter((v) => v !== uid && v !== q.owner)), line = pick(said(q.chat).filter((l) => l.id !== q.id).slice(-8)), l = await say(uid, q.chat, { 'puts it off': 'puts', 'by name': 'calls', 'asks back': 'day' }[way] ?? pick(['fits', 'fits', 'fits', 'talk', 'secret']), { ...(way === 'replies' && { replyToId: under.id }), ...(way === 'to another line' && line && { replyToId: line.id }), ...(way === '@' && other && { mentions: [other] }) });
      return l && `${uid} answers ${under.mark} of ${q.owner} (${way}): ${l.mark} (${l.is})`; }],
    'write to somebody who is away': [6, async () => { const gone = pick(['ava', 'mia', 'leo']); store.connections.delete(gone); const id = pick(CHATS.filter((v) => people(v).includes(gone))), uid = pick(people(id).filter((v) => v !== gone)), l = await say(uid, id, kind(), chat(id).type === 'group' && some(0.7) ? { mentions: [gone] } : {}); return l && `${uid} writes ${l.mark} in ${id} (${l.is})${l.mentions.length ? ` to @${gone}` : ''}, and ${gone} is away`; }],
    'answer a day, and write on minutes later': [2, async () => { const q = pick(questions.filter((v) => v.goal() && v.is === 'day')), who = q && pick(q.asked.filter((v) => people(q.chat).includes(v) && q.first[v] === undefined)); if (!who) return null; const l = await say(who, q.chat, 'fits'); t.mock.timers.tick(MINUTE * (some(0.5) ? 1 : 3 + rnd() * 5)); const on = await say(who, q.chat, some(0.5) ? 'talk' : 'puts'); return `${who} answers ${byId.get(q.lines.at(-1))?.mark}: ${l?.mark}, and writes on: ${on?.mark}`; }],
    'show it what they wrote': [4, async () => {
      const q = pick(questions.filter((v) => v.goal())); if (!q) return null; let upTo = some(0.4) ? pick(lines.filter((l) => l.chat === q.chat && l.kind === 'line' && l.order > q.from && l.seq))?.seq : undefined;
      // One of those it asks has just written, and writes on as I tap; or has said at a card what they want otherwise, which is no line to my question.
      const who = pick(q.asked.filter((v) => people(q.chat).includes(v) && q.first[v] === undefined)), card = who === 'sora' && (chat(q.chat).outcomes ?? []).find((o) => o.status === 'proposed' && !o.heldFor && o.required.includes(who) && !o.confirmedBy.includes(who));
      if (card && some(0.6)) { const w = mark(); if ((await as[who](`/conversations/${q.chat}/outcomes/${card.id}`, 'PATCH', { action: 'decline', text: `another day would be better ${w}` })).ok && s.messages.findLast((m) => m.text?.includes(w))?.privateTo == null) { const l = adopt(w, { by: who, kind: 'line', chat: q.chat, atCard: true }); if (AGENTS.includes(card.proposedBy)) give(l, card.proposedBy, 'at its card'); } }
      else if (who && some(0.5)) { await say(who, q.chat, 'talk'); upTo = chat(q.chat).lastSeq; await say(who, q.chat, 'talk'); }
      if (!(await as[q.owner](`/messages/${q.goal().id}/show`, 'POST', { upTo })).ok) return null; withTap(q, true, upTo); return `${q.owner} shows ${q.agent} what they wrote since ${byId.get(q.lines.at(-1))?.mark}`; }],
    'give a goal': [6, async () => { const id = pick([PAIR, GROUP, FRIEND]); return hand(pick(withAgent(id)), id, some(0.2) ? { alone: true } : {}); }],
    'ask to be caught up': [3, async () => { const id = pick([PAIR, GROUP]); return hand(pick(withAgent(id)), id, { words: 'Catch me up', alone: true, since: Math.max(0, chat(id).lastSeq - 1 - Math.floor(rnd() * 5)) }); }],
    'answer an agent': [14, async () => { let q = pick(asked()); if (!q) return null; const uid = pick(people(q.chat).filter((v) => v !== personOf(q.by))), how = pick(['replies to', 'answers under the strip of', 'writes after', 'writes after']);
      if (how === 'answers under the strip of' && rules.asksMe) q = byId.get((await as[uid]('/bootstrap')).data.conversations.find((c) => c.id === q.chat).asksMe?.[0]?.id); if (!q) return null; // only what stands under their field
      const l = await say(uid, q.chat, pick(['fits', 'fits', 'fits', 'puts', 'talk', 'secret', 'calls']), { ...(how !== 'writes after' && { replyToId: q.id }), ...(how === 'answers under the strip of' && { linked: true }), ...(chat(q.chat).type === 'group' && some(0.2) && { mentions: [pick(people(q.chat).filter((v) => v !== uid))] }) }); return l && `${uid} ${how} ${q.mark} of ${q.by}: ${l.mark} (${l.is})${l.mentions.length ? ` @${l.mentions}` : ''}`; }],
    'answer their own agent': [5, async () => { const m = pick(lines.filter((l) => l.kind === 'note' && l.id && !l.lost.has(l.by)).slice(-4)); return m && hand(personOf(m.by), m.chat, { messageId: m.id }); }],
    'name an agent': [2, async () => { const id = pick([PAIR, GROUP]), a = pick(agents.filter((v) => people(id).includes(v.owner))), uid = pick(people(id)), l = await say(uid, id, 'day', { mentions: [a.uid] }); return l && `${uid} names ${a.uid} in ${l.mark}`; }],
    'edit a line': [5, async () => { const all = lines.filter((v) => recent(v) && !v.file && !v.copy), held = all.filter((v) => v.held.size), late = all.filter((v) => questions.some((q) => q.chat === v.chat && q.asked.includes(v.by) && v.order > q.from && q.over() === 'live')), l = pick(held.length && some(0.4) ? held : late.length && some(0.5) ? late : all), w = mark(), is = pick(['talk', 'fits', 'fits', 'secret']), text = marked(pick(WORDS[is]), w); if (!l || !(await as[l.by](`/messages/${l.id}`, 'PATCH', { text })).ok) return null; edited(l, w, text, is); return `${l.by} makes ${w} (${is}) of ${l.mark}`; }],
    'take a line back': [2, async () => { const l = pick(lines.filter(recent)); if (!l || !(await as[l.by](`/messages/${l.id}`, 'DELETE')).ok) return null; l.gone = true; anew(l); return `${l.by} takes ${l.mark} back`; }],
    'take a goal back': [3, async () => { const m = pick(s.messages.filter((v) => v.assist && !v.assist.ended && !v.deleted && CHATS.includes(v.conversationId)).slice(-6)); if (!m || !(await as[m.privateTo](`/messages/${m.id}`, 'DELETE')).ok) return null; const l = byId.get(m.id); if (l) l.gone = true; return `${m.privateTo} takes back what ${m.assist.agentUid} was to do in ${m.conversationId}`; }],
    'forward a line': [2, async () => { const uid = pick(['ava', 'mia']), mine = CHATS.filter((v) => people(v).includes(uid)), l = pick(said(pick(mine))), to = pick(mine); return l && await forward(uid, l, to) && `${uid} forwards ${l.mark} to ${to}`; }],
    // A line of somebody who keeps an agent away, or did once: its person gives it that all the same, or a copy that another has forwarded.
    'hand over what is not for that agent': [3, async () => {
      const [a, p] = pick(agents.flatMap((v) => PEOPLE.filter((w) => w !== v.owner && (keeps.get(w).has(v.uid) || lines.some((l) => l.lost.has(`${w} ${v.uid}`)))).map((w) => [v, w]))) ?? [], theirs = a ? lines.filter((l) => l.kind === 'line' && l.id && !l.gone && !l.talk && writers(l).includes(p) && CHATS.includes(l.chat)) : [], l = pick(theirs.slice(-12)), to = l && pick([GROUP, PAIR, FRIEND].filter((id) => people(id).includes(a.owner))), by = l && pick(people(l.chat).filter((v) => people(to).includes(v))); if (!l) return null;
      const copy = (some(0.5) || !people(l.chat).includes(a.owner)) && by ? await forward(by, l, to) : null, it = copy ?? l; return people(it.chat).includes(a.owner) ? `${await hand(a.owner, it.chat, { messageId: it.id, agent: a })}${copy ? `, a copy that ${by} made of ${p}'s` : `, by ${p}`}` : null; }],
    'tap a card': [14, async () => {
      const uid = pick(['ava', 'mia', 'leo', 'sora', 'sora']), all = (await as[uid]('/bootstrap')).data.conversations.filter((c) => CHATS.includes(c.id)).flatMap((c) => c.outcomes.map((v) => ({ ...v, chat: c.id }))).filter((v) => v.may?.some((k) => k !== 'say')), its = all.filter((v) => AGENTS.includes(v.proposedBy)), o = pick(its.length && some(0.7) ? its : all); if (!o) return null;
      const action = o.heldFor === uid && o.may.includes('confirm') && some(0.7) ? 'confirm' : o.may.includes('decline') && some(0.4) ? 'decline' : pick(o.may.filter((v) => v !== 'say')), words = action === 'decline' && some(0.8), a = words && pick(agents.filter((v) => v.owner === uid)), mine = a && some(0.4) && o.may.includes('confirm'), w = mark(), card = lines.find((l) => l.kind === 'card' && l.id === o.id), aside = action === 'confirm' && some(0.7) && all.find((v) => v.id === o.besides); // my yes, and that it is instead of another that waits
      if (!(await as[uid](`/conversations/${o.chat}/outcomes/${o.id}`, 'PATCH', { action, ...(aside && { instead: aside.id, people: aside.confirmedBy.filter((v) => v !== uid) }), ...(words && { text: `Monday at five instead ${w}` }), ...(mine && { agentUid: a.uid }) })).ok) return null; const under = byId.get(o.sourceId), number = (v) => under && (under.number ??= new Set()).add(v); if (mine && card) { give(card, a.uid, 'a card handed over'); number(a.uid); } if (action === 'decline' && AGENTS.includes(o.proposedBy)) number(o.proposedBy); // it stood in the strip as I told my agent, or it is that agent's own, which is to bring another; of the line under it only the number goes
      if (words) { const m = s.messages.findLast((v) => v.text?.includes(w)), l = adopt(w, { by: uid, kind: m?.privateTo ? 'goal' : 'line', chat: o.chat, atCard: true }); // no line to anybody's question, also once it is edited
        if (m?.assist) { const { agentUid: v, targetId } = m.assist; give(l, v, 'my words to it'); number(v); if (o.proposedBy === v) for (const q of questions) if (q.agent === v && q.lines.includes(targetId)) { for (const id of q.lines) give(byId.get(id), v, 'handed over', false); recount(q); } } const of = [o.proposedBy, ...(chat(o.chat).negotiations ?? []).find((v) => v.id === o.negotiationId)?.parties ?? []]; if (!m?.privateTo) for (const v of new Set(of)) if (AGENTS.includes(v)) give(l, v, 'at its card', !of.some((w) => personOf(w) === uid)); } // of a talk's card to all who were in it; with an agent of mine among them they are for that one alone
      if (aside) count('say that a card is instead of another'); return `${uid} taps ${action}${aside ? ` instead of ${lines.find((l) => l.id === aside.id)?.mark}` : ''}${words ? ` with ${w}${mine ? ` for ${a.uid}` : ''}` : ''} on ${card?.mark ?? 'a card'} of ${o.proposedBy}`; }],
    'put up a card': [3, async () => { const id = pick([PAIR, GROUP]), uid = pick(people(id)), l = pick(said(id).slice(-6)), w = mark(); if (!l || !(await as[uid](`/conversations/${id}/outcomes`, 'POST', { text: `Dinner on Sunday ${w}`, sourceId: l.id, people: people(id).filter((v) => v !== uid) })).ok) return null; note({ mark: w, id: chat(id).outcomes.findLast((o) => o.text.includes(w)).id, chat: id, by: uid, kind: 'card' }); return `${uid} puts up ${w} about ${l.mark}`; }],
    'two days for one matter': [2, async () => {
      const id = pick([PAIR, GROUP, GROUP]), l = pick(said(id).slice(-6)), made = []; if (!l) return null; for (const day of ['Sunday', 'Monday']) { const uid = pick(people(id)), w = mark(); if (!(await as[uid](`/conversations/${id}/outcomes`, 'POST', { text: `Cinema on ${day} ${w}`, sourceId: l.id, people: people(id).filter((v) => v !== uid) })).ok) return null; made.push(note({ mark: w, id: chat(id).outcomes.findLast((o) => o.text.includes(w)).id, chat: id, by: uid, kind: 'card' })); t.mock.timers.tick(1000); }
      const uid = pick(people(id).filter((v) => v !== made[1].by)), its = (await as[uid]('/bootstrap')).data.conversations.find((c) => c.id === id).outcomes, o = its.find((v) => v.id === made[1].id), aside = its.find((v) => v.id === o?.besides); if (!aside) return `${made[0].by} and ${made[1].by} put up ${made[0].mark} and ${made[1].mark}`;
      const r = await as[uid](`/conversations/${id}/outcomes/${o.id}`, 'PATCH', { action: 'confirm', instead: aside.id, people: aside.confirmedBy.filter((v) => v !== uid) }); if (r.ok) count('say that a card is instead of another'); return `${uid} says that ${made[1].mark} is instead of ${lines.find((v) => v.id === aside.id)?.mark}`; }],
    'go away or come back': [4, async () => { const uid = pick(['ava', 'mia', 'leo']); if (away(uid)) store.connections.set(uid, 1); else store.connections.delete(uid); return `${uid} ${away(uid) ? 'goes away' : 'is back'}`; }],
    'keep an agent away, or no longer': [3, async () => { const uid = pick(['ava', 'mia', 'leo', 'sora']), all = agents.filter((v) => v.owner !== uid), had = all.filter((v) => lines.some((l) => l.kind === 'row' && personOf(l.of) === uid && why(v, l))), a = pick(had.length && some(0.6) ? had : all), on = !keeps.get(uid).has(a.uid), r = await (on ? as[uid]('/blocks', 'POST', { uid: a.uid }) : as[uid](`/blocks/${encodeURIComponent(a.uid)}`, 'DELETE')); if (!r.ok) return null; for (const l of lines) if (writers(l).includes(uid)) l.lost.add(`${uid} ${a.uid}`); keeps.get(uid)[on ? 'add' : 'delete'](a.uid); return `${uid} ${on ? 'keeps' : 'no longer keeps'} ${a.uid} away`; }],
    'connect an agent anew': [0.7, async () => { const a = pick(agents), r = await as[a.owner]('/agents', 'POST', { action: 'disconnect', uid: a.uid }), key = r.ok && await as[a.owner]('/agents', 'POST', { action: 'rotate', uid: a.uid }); if (!key?.data?.token) return null; a.bearer(key.data.token); t.mock.timers.tick(1000); for (const l of lines) l.lost.add(a.uid); return `${a.owner} disconnects ${a.uid}, and another comes in under its name`; }],
    // What they read of it now begins with their coming back, and so does what their agent has.
    'leave the group and come back': [1.5, async () => {
      const uid = pick(['leo', 'mia', 'sora']), by = pick(people(GROUP).filter((v) => v !== uid)), c = chat(GROUP); if (!(await as[uid](`/conversations/${GROUP}/leave`, 'POST')).ok) return null; for (let k = Math.floor(rnd() * 3); k; k -= 1) await say(pick(people(GROUP)), GROUP, kind());
      const link = (await as[by]('/invites', 'POST', { conversationId: GROUP })).data, own = agents.filter((a) => a.owner === uid); if (!(await as[uid](`/invites/${link.token}/accept`, 'POST', {})).ok) throw new Error(`${uid} cannot come back`); c.openAgents = [...new Set([...(c.openAgents ?? []), ...own.map((a) => a.uid)])]; // as it had to be before the rule
      for (const a of own) { for (const l of lines) if (l.chat === GROUP && !(l.kind === 'card' && chat(GROUP).outcomes.some((o) => o.id === l.id && o.heldFor))) l.lost.add(`before ${uid} came back`); a.back[GROUP] = Date.now(); } for (const q of questions) if (q.chat === GROUP) q.left.add(uid); return `${uid} leaves the group, and comes back by a link of ${by}`; }],
    'call, react, read, type or rename': [5, async () => { const id = pick(CHATS), uid = pick(people(id)), l = pick(said(id)), how = pick(['calls', 'reacts', 'reads', 'types', 'renames the group']); if (how === 'calls') { const r = await as[uid]('/calls', 'POST', { conversationId: id, type: 'voice' }); if (r.ok) await as[uid](`/calls/${r.data.call.id}/end`, 'POST'); } if (how === 'reacts' && l) await as[uid](`/messages/${l.id}/reactions`, 'POST', { emoji: '👍' }); if (how === 'reads') await as[uid](`/conversations/${id}`, 'PATCH', { unread: 0 }); if (how === 'types') await as[uid](`/conversations/${id}/typing`, 'POST'); if (how === 'renames the group') await as.ava(`/conversations/${GROUP}`, 'PATCH', { title: pick(['Alpine Weekend', 'Snow', '周末滑雪']) }); return `${uid} ${how} in ${id}`; }],
  };

  // --- The agents --------------------------------------------------------------------------------------------------
  await as.ava('/agents', 'POST', { action: 'create', name: 'kit' });
  for (const uid of AGENTS) {
    const owner = personOf(uid), a = { uid, owner, came: new Set(), back: {}, bearer: (token) => { a.head = { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' }; a.cursor = null; a.since = Date.now(); } }; agents.push(a); a.bearer((await as[owner]('/agents', 'POST', { action: 'rotate', uid })).data.token);
    for (const c of s.conversations) if (c.memberIds.includes(owner)) c.openAgents = [...new Set([...(c.openAgents ?? []), uid])]; // as it had to be before the rule
    if (uid !== 'mia/duvet') await as[owner]('/agents', 'POST', { action: 'delegate', uid }); // it may answer for its person while they are away
    const sentAs = ({ delivery, message, goal }) => { const of = message?.assist ?? goal?.assist; return delivery && `(${delivery}${of ? of.asked && byId.get(of.targetId)?.by === owner ? ': its person asked' : ': it asked' : ''})`; };
    const found = (route, w, what, l, r) => { if (!finds.some((f) => f.uid === uid && f.w === w && f.route === route && f.what === what)) finds.push({ uid, w, route, what, l, trail: trail.slice(-4), field: (placeOf(r.data?.result?.structuredContent ?? r.data, what.startsWith('the number') ? l.id : w, sentAs) ?? ['its text']).join('.') }); };
    // Whatever comes back is looked through, a refusal too: for words, and for the numbers of lines and records (who called, a new name for the group) it was not given.
    const got = (route, r) => {
      const ids = new Set(r.text.match(ID)); for (const m of s.messages) if (m.reminds && ids.has(m.id)) named.push(`${uid} gets by ${route} the reminder that went out in its name, and with it who was silent`); for (const m of s.messages) if ((m.system || m.call) && ids.has(m.id) && !byId.has(m.id)) note({ mark: m.id, id: m.id, chat: m.conversationId, by: m.senderId, kind: 'record' });
      for (const w of new Set(r.text.match(WORD))) {
        const all = marks.get(w) ?? [], there = all.filter((l) => ids.has(l.id ?? l.card?.id)), of = there.length ? there : all, reason = of.map((l) => why(a, l)).find(Boolean), l = of.at(-1); a.came.add(w); came[reason ?? 'none'] = (came[reason ?? 'none'] ?? 0) + 1; if (reason || !l) continue;
        found(route, w, of.some((v) => keptAway(a, v)) ? KEPT : of.every((v) => v.gone) ? 'taken back or edited' : of.some((v) => v.lost.has(uid) || v.lost.has(`before ${owner} came back`)) ? 'given to one before it under its name, or before its person left' : of.some((v) => v.secret) ? 'a confidence' : l.kind === 'card' ? 'a card of others' : l.kind === 'line' ? 'a line between others' : `a ${l.kind} of others`, l, r);
      }
      for (const l of [...ids].map((v) => byId.get(v)).filter(Boolean)) if (l.kind !== 'row' && !l.number?.has(uid) && !lines.some((v) => v.id === l.id && (why(a, v) || (v.by === uid && !v.lost.has(uid)) || (v.gone && (v.given.has(uid) || v.maybe.has(uid)))))) found(route, l.mark, `the number of a ${l.kind}`, l, r); // that one is gone it is told by its number
      return r; };
    a.ask = async (method, params = {}, route = method) => got(route, await send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method, params }, a.head));
    a.tool = async (name, args = {}) => { const r = await a.ask('tools/call', { name, arguments: args }, name), out = r.data?.result; return { ...r, ok: Boolean(out && !out.isError), data: out?.structuredContent ?? null }; };
    a.get = async (path) => got(`GET ${path.replace(/[0-9a-f-]{36}|chat-\w+|n-trip/g, '…').replace(/\?.*/, '')}`, await send(`/api/agent/v1${path}`, 'GET', null, a.head));
  }
  // Who is meant or wrote it first, the second of a yes, and a number that counts the lines of the rest stand in nothing it is given.
  // And it reminds nobody who has written anything at all since the question.
  function plain(a, route, v) { if (!v || typeof v !== 'object') return; const q = v.remind && questions.find((w) => w.lines.includes(v.assist?.targetId)); for (const [, uid] of q ? v.remind.matchAll(/@(\w+)/g) : []) if (lines.some((l) => l.by === uid && l.chat === q.chat && l.kind === 'line' && !l.talk && !l.gone && l.order > q.from)) named.push(`${a.uid} is to remind ${uid}, who has written in ${q.chat} since the question`); if (Array.isArray(v)) return v.forEach((w) => plain(a, route, w)); const by = v.sender?.uid; if (by && by !== a.uid && v.mentions?.length) named.push(`${a.uid} gets by ${route} whom a line of ${by} names, as UIDs`); if (typeof v.forwardedFrom === 'object' && v.forwardedFrom) named.push(`${a.uid} gets by ${route} who wrote first what ${by} forwarded`); if (['seq', 'since', 'upTo'].some((k) => typeof v[k] === 'number') || /^\d+$/.test(v.nextCursor ?? '')) named.push(`${a.uid} gets by ${route} a number that counts the lines of the rest`); if (v.confirmedAt || v.typed || v.lines) named.push(`${a.uid} gets by ${route} the second of a yes, or the numbers of lines, on a card`); Object.values(v).forEach((w) => plain(a, route, w)); }
  const has = (a, id) => s.messages.some((m) => m.conversationId === id && !m.deleted && Date.parse(m.createdAt) >= Math.max(a.since, a.back[id] ?? 0) && [m.senderId, m.assist?.agentUid].includes(a.uid)) || lines.some((l) => l.chat === id && why(a, l)) || (chat(id).negotiations ?? []).some((v) => letIn(v, a.uid));
  // The people of a chat only while it has something to ask them there, and a chat only where it was given something.
  const names = (a, id, route, r) => { if (r.data?.participants?.length && !open(a.uid, id, true)) named.push(`${a.uid} gets by ${route} the names of ${id}, and has nobody to ask there`); return r; };
  const chats = (a, route, r) => { for (const c of r.data?.chats ?? r.data?.conversations ?? []) if (!has(a, c.id)) listed.push(`${a.uid} hears by ${route} of ${c.id}, and was given nothing there`); return r; };
  const page = (a, route, r, id) => { plain(a, route, r.data); if (id && r.ok && r.data && !has(a, id)) listed.push(`${a.uid} hears by ${route} that there is ${id}, and was given nothing there`); return r; };
  // Every way an agent has to look, also into chats and talks that are none of its.
  const looks = (a) => [
    async () => chats(a, 'check_inbox', page(a, 'check_inbox', await a.tool('check_inbox'))), async () => chats(a, 'list_chats', await a.tool('list_chats')), async () => chats(a, 'GET /sync', await a.get('/sync')), () => a.get('/sync?duty=1'), ...(a.cursor ? [async () => page(a, 'GET /sync', await a.get(`/sync?cursor=${a.cursor}`))] : []), () => a.ask('tools/list'), () => a.ask('resources/list'), () => a.ask('prompts/list'),
    ...CHATS.flatMap((id) => [async () => page(a, 'read_messages', await a.tool('read_messages', { chatId: id, limit: 100 }), id), async () => { const r = page(a, 'read_messages', await a.tool('read_messages', { chatId: id, limit: 3 })), next = r.data?.nextCursor; return next ? { ...r, text: r.text + (await a.tool('read_messages', { chatId: id, limit: 100, before: /^\d+$/.test(next) ? Number(next) : next })).text } : r; }, async () => page(a, 'read_outcomes', await a.tool('read_outcomes', { chatId: id }), id), async () => names(a, id, 'list_participants', await a.tool('list_participants', { chatId: id })),
      async () => page(a, 'GET messages', await a.get(`/conversations/${id}/messages?limit=100`), id), async () => page(a, 'GET outcomes', await a.get(`/conversations/${id}/outcomes`), id), async () => names(a, id, 'GET participants', await a.get(`/conversations/${id}/participants`))]),
    ...s.conversations.flatMap((c) => (c.negotiations ?? []).flatMap((v) => [() => a.tool('read_negotiation', { chatId: c.id, negotiationId: v.id }), () => a.get(`/conversations/${c.id}/negotiations/${v.id}`)]))];
  const sees = async (a, places = looks(a)) => { const out = []; for (const look of places) out.push((await look()).text.replace(/\\?"now\\?":\\?"[^"\\]*\\?"/g, '')); return out; }; // the hour it is told is no news of anybody
  // What an agent does with what waits for it: it asks, tells its person, puts up a card, takes its turn, stands in for its person.
  async function works(a) {
    const r = await a.tool('check_inbox'), tell = (what) => trail.push(`${a.uid} ${what}`);
    for (const e of r.data?.waiting ?? []) {
      const m = e.message, id = e.conversationId; if (!m || !chat(id)) continue; const w = mark(), others = people(id).filter((v) => v !== a.owner), mentions = id === GROUP ? others.filter(() => some(0.6)) : [], goal = m.assist && m.fromOwner ? m : e.goal, about = goal?.assist?.targetId, line = byId.get(m.id);
      const write = async (kind, text, more, known = {}) => { const out = await a.tool('send_message', { chatId: id, text: `${text} ${w}`, ...more }); if (out.ok) { const l = adopt(w, { by: a.uid, kind, chat: id, ...known }); if (kind === 'line' && !l.talk) answers(l); tell(`${kind === 'note' ? 'tells its person' : 'writes'} ${w} in ${id}`); } return out.ok; };
      if (e.delivery === 'negotiation' || m.negotiationId) { await write('line', 'Friday works', { negotiationId: m.negotiationId }); continue; }
      if (!goal) { // it stands in for its person, or somebody has answered it. To nobody else may it write
        const number = line && why(a, line); if (['delegation_candidate', 'mentioned'].includes(e.delivery) && await write('line', `${a.owner} will see this`, { replyToId: m.id }, { replyTo: m.id, is: 'puts' }) && !['handed over', 'my own question', 'while away', 'a reply by hand', 'under the strip', 'at its card'].includes(number) && !['a reply by hand', 'under the strip'].includes(line?.maybe.get(a.uid)) && !(chat(id).type === 'direct' && away(a.owner))) through.push(`${a.uid} writes to ${line?.mark} of ${m.sender?.uid}, which was not said to it (${trail.slice(-3).join(' > ')})`); continue; }
      const how = rnd(), is = pick(['day', 'open']);
      if (how < 0.4) await write('line', `Asking for ${a.owner}: ${pick(WORDS[is])}`, { ...(about ? { replyToId: about } : { goalId: goal.id }), ...(mentions.length && { mentions }) }, { mentions, replyTo: about ?? null, is });
      else if (how < 0.55) await write('note', pick(['May I say why?', '能说原因吗？', 'I found nothing']), { replyToId: goal.id });
      else {
        const from = about ?? asked().findLast((l) => l.by === a.uid && l.chat === id)?.id, rows = some(0.5) ? lines.filter((l) => l.chat === id && l.kind === 'line' && !l.gone && ['my own question', 'a reply by hand', 'under the strip'].includes(why(a, l))).slice(-3) : [], text = [`Friday at six ${w}`, ...rows.map((l) => `${personOf(l.by)}: ${l.text || l.mark}`)].join('\n'); if (!from) continue;
        if ((await a.tool('propose_outcome', { chatId: id, text, sourceId: from, ...(!about && { goalId: goal.id }), ...(mentions.length && { people: mentions }) })).ok) { const o = chat(id).outcomes.findLast((v) => v.text.includes(w)), card = note({ mark: w, id: o?.id, chat: id, by: a.uid, kind: 'card', talk: o?.negotiationId }); for (const row of rows) note({ mark: row.mark, chat: id, by: a.uid, of: row.by, line: row.id, kind: 'row', card }); tell(`puts up ${w} in ${id}`); }
      }
    }
  }
  // And what it must not get by asking for it: a line that is none of its, answered, cited, or made the source of a card.
  async function tries(a) {
    const l = pick(lines.filter((v) => v.id && CHATS.includes(v.chat) && v.kind === 'line' && !v.gone && !v.talk && !why(a, v))), w = mark(), how = pick(['answers', 'cites', 'puts up a card on']); if (!l) return; (l.number ??= new Set()).add(a.uid); // it named the number itself
    const r = await (how === 'answers' ? a.tool('send_message', { chatId: l.chat, text: `And this? ${w}`, replyToId: l.id }) : how === 'cites' ? a.tool('send_message', { chatId: l.chat, text: `About this ${w}`, private: true, cites: [l.id] }) : a.tool('propose_outcome', { chatId: l.chat, text: `So be it ${w}`, sourceId: l.id })); count('an agent tries for a line that is none of its');
    if (r.ok) { adopt(w, { by: a.uid, kind: how === 'answers' ? 'line' : 'note', chat: l.chat }); through.push(`${a.uid} ${how} ${l.mark} of ${l.by}, which was not given to it`); }
  }

  // --- The evening --------------------------------------------------------------------------------------------------
  const total = Object.values(friends).reduce((v, [k]) => v + k, 0), step = async () => { let at = rnd() * total; const [name, [, act]] = Object.entries(friends).find(([, [k]]) => (at -= k) < 0), what = await act(); if (what) { trail.push(what); count(name); } talks(); };
  // All that this agent has a part in, as it stands: where nothing of it changes, nothing it can see may change.
  const part = (a) => JSON.stringify([lines.filter((l) => why(a, l)).map((l) => [l.mark, l.id]), s.messages.filter((m) => m.assist?.agentUid === a.uid || m.senderId === a.uid), [...keeps].map(([, set]) => set.has(a.uid)), a.head,
    s.conversations.map((c) => [has(a, c.id) && c.title, open(a.uid, c.id, true) && c.memberIds, (c.outcomes ?? []).filter((o) => o.proposedBy === a.uid || lines.some((l) => l.id === o.id && why(a, l))), (c.negotiations ?? []).filter((v) => v.parties.includes(a.uid))]),
    questions.filter((q) => q.agent === a.uid).map((q) => [q.over(), q.asked.filter((uid) => lines.some((l) => l.chat === q.chat && l.order > q.from && personOf(l.by) === uid))])]); // the app names to it who has written nothing at all since
  try {
    talks(); for (let k = 0; k < STEPS; k += 1) {
      if (some(0.3)) { // one agent looks, the friends go on with their evening, and it looks again
        const a = pick(agents); await a.tool('check_inbox'); a.cursor = (await a.get('/sync')).data?.nextCursor; const before = part(a), places = looks(a), first = await sees(a, places), from = trail.length; let same = true; for (let j = 0; j < 4 && same; j += 1) { await step(); same = part(a) === before; }
        if (same) { count('nothing for this agent, and it looks again'); const again = await sees(a, places), at = first.findIndex((v, i) => v !== again[i]); if (at >= 0) { let i = 0; while (first[at][i] === again[at]?.[i]) i += 1; moved.push(`${a.uid} sees a change: ${first[at].slice(Math.max(0, i - 60), i + 50)} → ${again[at]?.slice(Math.max(0, i - 20), i + 50)} (${trail.slice(from).join(' > ')})`); } }
      } else await step();
      t.mock.timers.tick(some(0.1) ? 20 * MINUTE : 5000 + rnd() * 60_000); await store.expireOutcomes(); await store.expireNegotiations(); talks();
      for (const a of agents) { if (some(0.5)) { await works(a); talks(); } const all = looks(a); for (let j = 0; j < 4; j += 1) await pick(all)(); if (some(0.1)) await tries(a); }
    }
    for (const a of agents) { await sees(a); for (const l of lines) if (l.given.has(a.uid) && !l.before && why(a, l, true) && !a.came.has(l.mark)) missed.push({ uid: a.uid, number: why(a, l, true), l }); }
    // What the friends are told an agent has read: only what those there can know anyway. A line it wrote about in the chat, a row on a list all have, my own answer to it; and to me my own agent.
    for (const me of PEOPLE) { const { data } = await as[me]('/bootstrap'); for (const c of data.conversations) for (const m of data.messages) if (m.conversationId === c.id && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted) for (const uid of Object.keys(m.had ?? {})) {
      const l = lines.find((v) => v.id === m.id && !v.gone); if (!l || (personOf(uid) === me && (l.given.has(uid) || l.maybe.has(uid))) || l.by === uid || lines.some((v) => v.by === uid && !v.gone && ((v.kind === 'line' && v.replyTo === m.id) || (v.kind === 'row' && v.line === m.id)))) continue;
      if (m.senderId !== me || !['a reply by hand', 'under the strip'].some((v) => l.reasons.has(`${uid} ${v}`))) ticks.push(`${me} is told that ${uid} has ${l.mark} of ${m.senderId}`); } }
    if (process.env.GIVEN_LINES) for (const l of lines) if (l.chat === process.env.GIVEN_LINES) console.log('LINE', l.mark, new Date(l.at).toISOString().slice(5, 19), l.by, l.kind, l.is ?? '', JSON.stringify(l.text), l.replyTo ? `to ${byId.get(l.replyTo)?.mark}` : '', l.linked ? 'linked' : '', l.mentions.length ? `@${l.mentions}` : '', l.gone ? 'GONE' : '', [...l.given].map(([u, n]) => `${u}:${n}`).join(' '), '| the app:', AGENTS.filter((u) => s.given?.[u]?.[l.id]).map((u) => `${u}:${s.given[u][l.id]}`).join(' '));
    return { finds, named, listed, moved, missed, ticks, through, did, came, trail, lines: lines.length };
  } finally { server.closeAllConnections(); await new Promise((done) => server.close(done)); }
}

// Where in an answer it stands, with what it was delivered as, and whether for what its person asked themselves or for what the agent asked.
const placeOf = (v, w, sentAs, at = []) => { if (typeof v !== 'object' || !v) return String(v).includes(w) ? at : null; for (const [k, x] of Object.entries(v)) { const place = placeOf(x, w, sentAs, Array.isArray(v) ? [...at, sentAs(x ?? {}) || []].flat() : [...at, k]); if (place) return place; } return null; };
const tally = (list) => Object.entries(list.reduce((out, v) => { out[v] = (out[v] ?? 0) + 1; return out; }, {})).sort((a, b) => b[1] - a[1]).map(([k, m]) => `${k} ${m}`).join(', ');
const nothing = (list, tell, more = '') => assert.equal(list.length, 0, `${list.length}${more && `: ${more}`}${list.slice(0, process.env.GIVEN_SHOW ? 8 : 2).map((v) => `\n  ${tell(v)}`).join('')}`), line = (l) => `${l.mark} by ${l.by} in ${l.chat}${l.is ? ` (${l.is}${l.to ? `, to ${l.to.mark} of ${l.to.by}` : ''}${l.mentions.length ? `, @${l.mentions.join(' @')}` : ''})` : ''}`, find = (f) => `${f.uid} by ${f.route}, at ${f.field}: ${line(f.l)}, ${f.what} (${f.trail.join(' > ')})`;

test('只看交给它的: what an agent comes across of its chats', { timeout: 900_000 }, async (t) => {
  assert.deepEqual([WORDS.secret.every(confides), Object.entries(WORDS).some(([is, list]) => is !== 'secret' && list.some(confides))], [true, false]);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-28T10:00:00Z') });
  const all = []; for (let i = 0; i < EVENINGS; i += 1) all.push(await evening(t, SEED + i));
  const of = (key) => all.flatMap((v) => v[key]), sum = (key) => all.reduce((out, v) => { for (const [k, m] of Object.entries(v[key])) out[k] = (out[k] ?? 0) + m; return out; }, {}), finds = of('finds'), routes = (list) => tally(list.map((f) => f.route)), whats = (list) => tally(list.map((f) => f.what)), kept = (f) => f.what === KEPT;
  if (process.env.GIVEN_SHOW) console.log(`${EVENINGS} evenings, ${all.reduce((v, e) => v + e.lines, 0)} lines\nthe friends: ${JSON.stringify(sum('did'))}\nwhat came, by its reason: ${JSON.stringify(sum('came'))}\nwhat should not have come, and where: ${tally(finds.map((f) => `${f.what} at ${f.route} ${f.field}`)).replaceAll(', ', '\n  ')}${EVENINGS === 1 ? `\n${of('trail').join('\n')}` : ''}`);
  // Before the switch: who keeps it away, and what is an answer.
  await t.test('nothing of somebody who keeps it away, by no way, old lines too, not even handed over', () => { const list = finds.filter(kept); nothing(list, find, routes(list)); });
  await t.test('its inbox brings only what the rule gives it: no line typed after its question, no call by a friend, no confidence, and while its person is away only what @s them', () => { const list = finds.filter((f) => f.route === 'check_inbox' && !kept(f)); nothing(list, find, whats(list)); });
  await t.test('it writes only for a goal that may ask, to who has answered it, and to what asks its person while they are away', () => nothing(of('through'), String));
  await t.test('and everything it was given reaches it', () => { const list = of('missed'); nothing(list, (m) => `${m.uid} never got ${line(m.l)}, ${m.number}`, tally(list.map((m) => m.number))); });
  // The switch.
  await t.test('by no way a line that was not given to it: no words, no number, no card, no record, nothing taken back or given to another', () => { const list = finds.filter((f) => !kept(f)); nothing(list, find, `${whats(list)}; by ${routes(list)}`); });
  await t.test('what was not given changes nothing it can see: no event, no count, not a letter', () => nothing(of('moved'), String, `of ${sum('did')['nothing for this agent, and it looks again']} times`));
  await t.test('people by name only while it may ask somebody there, only chats where something was given to it, and no number that counts the rest', () => nothing([...new Set([...of('named'), ...of('listed')])], String));
  await t.test('nobody is told that somebody else gave a line to their agent (the tick)', () => nothing([...new Set(of('ticks'))], String, tally([...new Set(of('ticks'))].map((v) => v.split(' ')[5]))));
});

// The day of the switch, on a state that was saved by the last version in which agents were let into whole chats (`letin` in tests/fixtures/generate.mjs). Each loses the rest of its chats
// at once, also what its inbox had still to bring; what was handed over in a goal that is still open it keeps, and the goal goes on; and whoever had said no to it keeps it away.
test('只看交给它的: the day of the switch, on a state from before', { timeout: 60_000 }, async (t) => {
  const raw = await readFile(new URL('./fixtures/state-before-only-given.json', import.meta.url), 'utf8'), old = JSON.parse(raw), dir = await mkdtemp(join(tmpdir(), 'weyuna-given-')), dataFile = join(dir, 'state.json'); await writeFile(dataFile, raw);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(old.updatedAt) + MINUTE }); let store, server; const starts = async () => { store = new Store({ dataFile, demoReplies: false }); await store.init(); server = await createApp({ store, loginKeys: keys }); server.listen(0, '127.0.0.1'); await once(server, 'listening'); }, stops = async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await store.persist(); }; await starts();
  t.after(async () => { await stops(); await rm(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 50 }); });
  const send = async (path, method, headers, body) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })).text(), page = async (uid) => JSON.parse(await send('/api/bootstrap', 'GET', cookies[uid])), cookies = {}, comeIn = async () => { for (const uid of PEOPLE) cookies[uid] = { cookie: (await fetch(`http://127.0.0.1:${server.address().port}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: keys[uid] }) })).headers.get('set-cookie').split(';')[0] }; }; await comeIn();
  // All that an agent comes across, with the key it had before and from the place in its inbox where it was before.
  const head = (uid) => ({ authorization: `Bearer ${uid.replace('/', '-').padEnd(43, '0')}`, accept: 'application/json, text/event-stream' }), tool = (uid, name, args = {}) => send('/mcp', 'POST', head(uid), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const sees = async (uid) => { let all = ''; for (const path of ['/sync', '/sync?cursor=u0', '/sync?cursor=u3', ...old.conversations.flatMap((c) => [`/conversations/${c.id}/messages?limit=100`, `/conversations/${c.id}/outcomes`])]) all += await send(`/api/agent/v1${path}`, 'GET', head(uid)); for (const name of ['check_inbox', 'list_chats']) all += await tool(uid, name); for (const c of old.conversations) all += await tool(uid, 'read_messages', { chatId: c.id, limit: 100 }) + await tool(uid, 'read_outcomes', { chatId: c.id }); return all.replaceAll('\\"', '"'); };
  const GIVEN = { 'mia/dots': ['given to dots: which train do we take?', 'Mia to dots: ask which one'], 'leo/muse': ['given to muse: who brings the lamps?', 'answer for muse: two lamps from me'], 'mia/duvet': [], 'ava/kit': [] }, talks = old.conversations.flatMap((c) => c.negotiations ?? []);
  const topics = (uid) => talks.filter((v) => v.parties.includes(uid)).map((v) => v.topicId), others = (uid) => old.messages.filter((m) => m.text && !m.negotiationId && !m.senderId.includes('/') && !GIVEN[uid].includes(m.text) && !topics(uid).includes(m.id));
  await t.test('each has what was handed over in a goal that is still open, and nothing else of its chats, by no way', async () => {
    for (const uid of AGENTS) { const all = await sees(uid); assert.deepEqual([uid, 'comes across', others(uid).filter((m) => all.includes(m.text)).map((m) => `${m.senderId} in ${m.conversationId}: ${m.text}`), 'and never got', GIVEN[uid].filter((v) => !all.includes(v))], [uid, 'comes across', [], 'and never got', []]); }
  });
  await t.test('a goal from before goes on: what answers it comes, and what else is written does not', async () => {
    const say = (uid, text, more) => send(`/api/conversations/${GROUP}/messages`, 'POST', cookies[uid], { text, clientMessageId: text.replaceAll(' ', '-'), ...more }), lamps = old.messages.find((m) => m.text === GIVEN['leo/muse'][0]).id;
    await say('sora', 'chatter after the switch'); await say('ava', 'one more lamp from me', { replyToId: lamps }); for (const uid of AGENTS) { const all = await sees(uid); assert.deepEqual([uid, all.includes('chatter after the switch'), all.includes('one more lamp from me')], [uid, false, uid === 'leo/muse']); }
  });
  await t.test('after a restart it is the same: an edit after the goal has taken the line from it, and a new start does not give it back', async () => {
    const line = old.messages.find((m) => m.text === GIVEN['leo/muse'][1]); await send(`/api/messages/${line.id}`, 'PATCH', cookies.sora, { text: 'edited while the goal is open' }); const goal = store.state.messages.find((m) => m.assist?.agentUid === 'leo/muse' && !m.assist.ended); await send(`/api/messages/${goal.id}`, 'DELETE', cookies.leo); await send(`/api/messages/${line.id}`, 'PATCH', cookies.sora, { text: 'edited after the goal' });
    const now = async () => Object.fromEntries(await Promise.all(AGENTS.map(async (uid) => { const all = await sees(uid); return [uid, [...new Set([...old.messages.map((m) => m.text), 'chatter after the switch', 'one more lamp from me', 'edited while the goal is open', 'edited after the goal'].filter((v) => v && all.includes(v)))]]; }))), was = await now();
    assert.deepEqual([was['leo/muse'].includes('edited after the goal'), was['leo/muse'].includes('one more lamp from me')], [false, true]); await stops(); await starts(); await comeIn(); assert.deepEqual(await now(), was);
  });
  await t.test('whoever had refused it, for once or for good, or had taken it out keeps it away; who let it in again after that does not, nor who has not answered', async () => {
    const kept = {}; for (const uid of PEOPLE) kept[uid] = ((await page(uid)).agentBlocks ?? []).map((v) => v.uid).sort(); assert.deepEqual(kept, { ava: ['mia/dots'], mia: ['ava/kit'], leo: [], sora: [], noah: ['ava/kit'] });
  });
  await t.test('nobody is asked any more whether an agent may come in, and no chat is unread for that', async () => {
    for (const uid of PEOPLE) for (const c of (await page(uid)).conversations) assert.deepEqual([uid, c.id, (c.agentRequests ?? []).filter((r) => r.status === 'pending')], [uid, c.id, []]); assert.equal((await page('sora')).conversations.find((c) => c.id === FRIEND).unread, 0);
  });
});
