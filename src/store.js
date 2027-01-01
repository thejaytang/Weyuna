import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { connectionsOf } from './mcp.js';
import { FILE_ID, Files, typeOf } from './files.js';
import { asksSomething, confides, isAnswer, nobodyYet, withNames } from '../public/chat-view.js';
import { concerned } from './changes.js';
import { seed, simulate } from './demo.js';
import { DAY, accessible, actor, answersList, askedGroup, askedOf, asksMe, awaited, besides, calledIn, digest, secret, concludeNegotiation, sensitive, dueOf, give, goalNamed, has, hearing, hears, heir, hidesRow, inOwnWords, isHome, joined, joinsFor, lineFor, linesFor, isPlain, linksTo, mayDo, mayRead, namesIn, negotiationOf, newTo, noOneBack, noTasks, offWhatISaid, offeredLine, onMatter, onOwnersWord, outcomesFor, ownerOf, ownersOf, questionBehind, questionOf, recordChange, reminderOf, goalOn, saidIn, sayNothingYet, sentBack, settingOf, standsAlso, staysIn, takesOn, takesPart, tellsCard, wishOn, toRemind, tokenEnded, turnIn, typedOtherwise, typedYeses, upgrade, validateMentions, keptAway, keptBy, lostTo, refuseLost, turnedAway, waitsUnbegun, wantsOwner, willSettle, asksToNod, whoHas, goesWith, unseenBy, heardFrom, ownTimes, openGoals, isLook } from './agents.js';
import { concerns, isZone, unsaidIn, withLine, movesIt, onceMore, speaksOf } from './typed-yes.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// When another agent asks to talk with yours: start right away, 10 minutes after the request unless you decline, or ask you.
const TALK_POLICIES = ['now', '10m', 'ask'];
// A talk is requested (pending) until two owners approve; it is live until it ends.
export const LIVE = ['pending', 'open'];
// The line a call leaves is stored as the caller's message, but it is the chat's record of the call: nobody edits or deletes it,
// the caller included.
const CALL_RECORD = "A call's line is its record in the chat. It cannot be edited or deleted.";
// So is a line the chat itself keeps (who joined by a link, who left): it is stored as a message
// of whoever it is about, and neither they nor the owner of an agent it names may reword it or take it away.
const CHAT_RECORD = "This line is the chat's own record. It cannot be edited or deleted.";
// To the owner of an agent that somebody keeps away (see keptAway in src/agents.js).
const OUT_OF_REACH = 'Your agent cannot reach them.'; // whoever keeps it away: nothing is said in their name
export const JUST_IN = 'Whoever came in by a link can sign others out and save a sign-in file after a day.';

function clone(value) {
  return structuredClone(value);
}

// An attachment is what its data URL holds, never what the client says: the server reads the type and measures the size.
// Only what the app sends and shows: PNG, JPEG, WebP and GIF photos whose bytes start like one, audio (voice notes), video, and
// other application/* files, which the app only offers as downloads. Markup and script (SVG, HTML, XHTML, any XML, JavaScript)
// are refused: a browser would render or run them.
const IMAGES = { png: '89504e47', jpeg: 'ffd8ff', jpg: 'ffd8ff', gif: '47494638', webp: '52494646' };
function readDataUrl(url, label) {
  const comma = url.indexOf(',');
  const header = comma > 0 && comma <= 200 ? url.slice(0, comma) : '';
  const parsed = /^data:([a-z0-9.+-]+)\/([a-z0-9.+-]+)(?:;[a-z0-9.+-]+=[a-z0-9.+-]+)*;base64$/i.exec(header), body = url.slice(comma + 1);
  if (!parsed || !body || body.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw new HttpError(400, `${label} must be a base64 data URL`);
  const [kind, sub] = [parsed[1].toLowerCase(), parsed[2].toLowerCase()], head = Buffer.from(body.slice(0, 16), 'base64').toString('hex');
  const allowed = kind === 'image' ? Object.hasOwn(IMAGES, sub) && head.startsWith(IMAGES[sub]) && (sub !== 'webp' || head.slice(16, 24) === '57454250')
    : ['audio', 'video'].includes(kind) || (kind === 'application' && !/(^|\+)xml$|xhtml|javascript|ecmascript/.test(sub))
      || (kind === 'text' && ['plain', 'csv', 'markdown'].includes(sub));
  if (!allowed) throw new HttpError(415, `${label} must be a PNG, JPEG, WebP or GIF photo, audio, video, a document or a text file, not ${kind}/${sub}`);
  const size = body.length / 4 * 3 - (body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0);
  if (size > 3_500_000) throw new HttpError(413, `${label} is larger than 3.5 MB`);
  return { type: `${kind}/${sub}`, size, bytes: Buffer.from(body, 'base64') };
}

// Every attachment the state lists as stored, and every person's own photo, so its file is kept.
const storedIds = (state) => new Set([...state.users.map((u) => u.photo), ...state.messages.flatMap((m) => (m.attachments || []).filter((v) => v.stored).map((v) => v.id))]);

// Names and titles stand inside sentences of the app and of other people: they break no line and turn no text around.
const inLine = (v) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ') : v);

// What stands in an avatar: the first letter of the first two words, or the first two of a single one. Whole characters: half an emoji is none.
export const initials = (name) => {
  const letters = (word) => Array.from(new Intl.Segmenter().segment(word), (v) => v.segment), [one, two] = name.trim().split(/\s+/);
  return (two ? letters(one)[0] + letters(two)[0] : letters(one).slice(0, 2).join('')).toUpperCase();
};

// A name as it looks: two that differ in a space, a capital or a character nobody sees are one to whoever reads them.
const lookOf = (name) => name.normalize('NFKC').replace(/[\s\p{C}\p{DI}\u2800]/gu, '').toLowerCase();
function assertText(value, field, maxLength) {
  if (typeof value !== 'string') {
    throw new HttpError(400, `${field} must be a string`);
  }
  const text = value.trim();
  if (!text) {
    throw new HttpError(400, `${field} is required`);
  }
  if (text.length > maxLength) {
    throw new HttpError(400, `${field} must be ${maxLength} characters or fewer`);
  }
  return text;
}

// Each person's read position is the highest message seq they have seen.
function seedReads(state) {
  for (const c of state.conversations) {
    if (c.reads) continue;
    c.reads = Object.fromEntries(c.memberIds.map((uid) =>
      [uid, Math.max(0, (c.lastSeq || 0) - ((uid === state.currentUserId ? c.unread : c.preferences?.[uid]?.unread) || 0))]));
  }
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

// What a server for friends starts with: nobody. Whoever comes in first (comeFirst) is its `currentUserId`.
export const nobody = () => ({ version: 1, currentUserId: null, updatedAt: new Date().toISOString(), users: [], agents: [], conversations: [], messages: [], calls: [],
  settings: { theme: 'system', sound: true, demoReplies: true, agentTalks: '10m' } });

export class Store {
  // `seed` makes the state a new store starts with: the demo's, or the one the tests are written about (tests/world.js).
  // What somebody typed counts as their yes: where it can mean nothing else (`typedYes`, see typedYeses in src/agents.js), and where an agent
  // names it as their own line of a list (`saidYes`, see `said` in proposeOutcome).
  constructor({ dataFile, demoReplies = true, replyDelay = 900, seed: start = seed, typedYes = false, saidYes = typedYes } = {}) {
    Object.assign(this, { typedYes, saidYes });
    this.seed = start;
    this.dataFile = dataFile;
    this.files = new Files(dataFile ? join(dirname(dataFile), 'files') : null);
    // Uploaded files not yet in a message, by ID. shortcut: kept in memory, so a restart drops them and the start-up sweep
    // removes their files; keep them in the state if uploads must survive a restart.
    this.pending = new Map();
    // How many uploads of each person are arriving: their bodies are being read and not yet stored.
    this.arriving = new Map();
    // Held messages whose owner's answer is being carried out.
    this.deciding = new Set();
    this.demoReplies = demoReplies;
    this.replyDelay = replyDelay;
    this.state = this.fresh();
    this.humanAccounts = new Set(['ava', 'mia']);
    this.requestUser = new AsyncLocalStorage();
    this.connections = new Map();
    this.known = new Map(); // person -> the people their last snapshot listed
    this.leaving = new Map(); // people whose last connection closed a moment ago: uid -> the timer that takes them out of their calls
    this.graceMs = 15_000; // how long a dropped line may be gone before that happens, and before an agent that waited for news is gone
    this.ringMs = 30_000; // how long a call nobody answers rings
    this.homes = new Map(); // the agents that wait for news now (arrive in src/agents.js)
    this.listeners = new Set();
    this.script = simulate(this);
    // How many events have reached everyone, and each person alone, since this server started (see emit).
    this.reached = { all: 0, own: new Map() };
    this.writeQueue = Promise.resolve();
    this.unsaved = false;
    this.initialized = false;
    // An agent that a program was on duty for when the server stopped has a minute to come back; then its script goes on.
    setTimeout(() => { for (const a of this.state.agents) if (a.script === 'duty' && !isHome(this, a.uid)) noOneBack(this, a); }, MINUTE).unref();
    setInterval(() => this.prunePending(), 60_000).unref();
    setInterval(() => this.saveUnsaved().catch((e) => console.error('Save:', e)), 30_000).unref();
    setInterval(() => this.script.daily().catch((e) => console.error('Demo:', e)), MINUTE).unref();
    setInterval(() => this.expireOutcomes().then(() => this.expireNegotiations()).catch((e) => console.error('Time is up:', e)), 30_000).unref();
  }

  async init() {
    if (this.initialized) return;
    this.initialized = true;

    if (!this.dataFile) return;
    // What a save that never finished left behind; the state file beside it is the last whole save.
    await rm(`${this.dataFile}.tmp`, { force: true, recursive: true });

    let raw;
    try {
      raw = await readFile(this.dataFile, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        await this.persist();
        return;
      }
      throw error;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Could not parse Weyuna state file ${this.dataFile}: ${error.message}`);
    }

    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.users) ||
      !Array.isArray(parsed.conversations) ||
      !Array.isArray(parsed.messages)
    ) {
      throw new Error(`Weyuna state file ${this.dataFile} has an unsupported format`);
    }
    this.state = parsed;
    upgrade(this.state);
    for (const v of [...this.state.users, ...this.state.conversations]) if (v.avatar) v.avatar = initials(v.name ?? v.title); // older versions cut emoji in half and kept those of a former name
    seedReads(this.state);
    await this.storeDataUrls();
    await this.files.sweep(storedIds(this.state));
    // No browser is in a call the server stopped in the middle of. It counts until the last save: nobody knows when it broke off.
    const saved = this.state.updatedAt || new Date().toISOString();
    for (const call of this.state.calls.filter((v) => ['ringing', 'active'].includes(v.status))) {
      Object.assign(call, { status: call.status === 'ringing' ? 'missed' : 'ended', endedAt: saved, joined: [] });
      await this.logCall(call);
    }
  }

  // Older versions kept each attachment inside its message as a data URL. All files are written before the one save that
  // drops the URLs, so an interrupted start leaves the state as it was and the next start does it again.
  async storeDataUrls() {
    const found = this.state.messages.flatMap((m) => (m.attachments || []).filter((v) => v.url?.startsWith('data:')));
    if (!found.length) return;
    const done = [];
    for (const a of found) {
      const comma = a.url.indexOf(','), header = a.url.slice(5, comma).toLowerCase(), body = a.url.slice(comma + 1);
      const bytes = comma < 0 ? Buffer.alloc(0) : Buffer.from(header.endsWith(';base64') ? body : unescape(body), header.endsWith(';base64') ? 'base64' : 'latin1');
      const id = FILE_ID.test(a.id) ? a.id : randomUUID();
      await this.files.put(id, bytes);
      done.push([a, { id, type: typeOf(bytes, header.split(';')[0]), size: bytes.length }]);
    }
    for (const [a, measured] of done) {
      delete a.url;
      Object.assign(a, measured, { stored: true });
    }
    await this.persist();
  }

  fresh() {
    const state = this.seed();
    upgrade(state);
    seedReads(state);
    return state;
  }

  // Demo mode only: back to the seed, so a walk-through can start over. Agent tokens and assistant grants go too.
  async reset() {
    this.state = this.fresh();
    this.oauthCodes?.clear();
    this.ways?.clear();
    this.homes.clear();
    this.pending.clear();
    await this.files.clear();
    await this.persist();
    this.emit('demo.reset');
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // `to` says who an event concerns (src/changes.js): null for everyone, else { people: who gets their snapshot, rows: whose
  // own row every device gets instead }. Each event is counted for the people it reaches, so a device that opens its stream
  // can say the count it loaded with and get a snapshot only if something reached that person in between. Typing and call
  // signals change nothing a device holds and are not counted. The counts live in memory, like the sessions.
  emit(type, payload = null, to = null) {
    const event = { type, payload, people: to?.people ?? null, rows: to?.rows ?? [] };
    if (!Array.isArray(payload?.to)) {
      if (!event.people || event.rows.length) this.reached.all++;
      else for (const uid of event.people) this.reached.own.set(uid, (this.reached.own.get(uid) || 0) + 1);
    }
    for (const listener of this.listeners) listener(event);
  }

  eventCount(uid) { return this.reached.all + (this.reached.own.get(uid) || 0); }

  // Whether this person's pages list that one, so that they are told when the row changes.
  holds(uid, id) { return !!this.known.get(uid)?.has(id); }
  // A page has come, which nobody else hears of. One that comes back asks by the count it loaded with, and is then always sent what it holds.
  arrived(uid) { this.reached.own.set(uid, (this.reached.own.get(uid) || 0) + 1); }

  get viewer() { return this.requestUser.getStore() ?? this.state.currentUserId; }

  isOnline(uid) {
    const a = this.state.agents.find((v) => v.uid === uid);
    return a ? !a.revoked && (a.demo || isHome(this, uid))
      : (this.connections.get(uid) || 0) > 0;
  }

  // New activity brings an archived chat back to the list, unless the chat is muted.
  bump(c, uid = this.viewer, mentioned = false) {
    const prefs = this.chatPrefs(c, uid);
    prefs.unread++;
    if (mentioned) prefs.mentions = (prefs.mentions || 0) + 1;
    if (!prefs.muted) prefs.archived = false;
  }

  // A result someone had confirmed is settled or fell, or a talk they asked for was declined or stopped: until they read the
  // chat, `news` says which one, so its row and the open chat can say so. The unread count alone stood beside the last message,
  // which said nothing of it.
  bumpResult(c, uid, o) {
    this.bump(c, uid);
    this.chatPrefs(c, uid).news = o.id;
  }
  // What these people were asked is over before they read of it: the count stays, and leads to what became of it.
  overUnread(c, uids, o) {
    for (const uid of uids) if (this.chatPrefs(c, uid).unread) this.chatPrefs(c, uid).news = o.id;
  }

  // They have read the chat, or written in it.
  markRead(c, uid, upTo = c.lastSeq || 0) {
    Object.assign(this.chatPrefs(c, uid), { unread: 0, mentions: 0, news: undefined });
    (c.reads ||= {})[uid] = upTo;
  }

  // Inside a change: a new message, with what every message has.
  post(fields) {
    const m = { id: randomUUID(), replyToId: null, mentions: [], attachments: [], reactions: [], createdAt: new Date().toISOString(), ...fields };
    this.state.messages.push(m);
    return m;
  }

  // Inside a change: a note only this person sees, which turns the chat unread for them.
  note(c, owner, fields) {
    this.bump(c, owner);
    return this.post({ conversationId: c.id, privateTo: owner, ...fields });
  }

  chatPrefs(c, uid = this.viewer) {
    if (uid === this.state.currentUserId) return c;
    c.preferences ||= {};
    return c.preferences[uid] ||= { pinned: false, muted: false, archived: false, unread: 0, mentions: 0 };
  }

  preferences(uid = this.viewer) {
    this.state.preferences ||= {};
    const settings = uid === this.state.currentUserId ? this.state.settings :
      (this.state.preferences[uid] ||= { theme: 'system', sound: true, demoReplies: true });
    settings.language ??= 'en';
    settings.readReceipts ??= true;
    settings.agentTalks ??= 'ask';
    return settings;
  }

  // A person's saved setting, read without creating their preferences.
  setting(uid, key) { return settingOf(this.state, uid, key); }

  // A stored file is fetched by URL, which is computed here and never saved: the route checks access on every use.
  // What each agent made of a message (`delivery`) is not for the chat: "context" on one that mentions an agent would tell
  // everyone that its sender keeps that agent away. Only an answer they can read says that it was given for an absent owner.
  // The name its sender gave it is theirs: so their app knows that what it waits to send has arrived. That they took an agent's question away for it (`passed`), or that it was for somebody's agent as well (`also`), nobody is told: the card of whoever sent the agent says that it got nothing.
  humanMessage({ signature, clientMessageId, delivery, goalId, passed: _passed, also, ...m }, uid = this.viewer, answeredBy = [], shown, rows) {
    const away = answeredBy.filter((a) => delivery?.[a] === 'delegation_candidate');
    const wants = m.held && !m.negotiationId && !m.deleted && wantsOwner(this.state, this.state.conversations.find((c) => c.id === m.conversationId), m);
    const goal = m.assist && askedOf(m.assist) && hears(this.state, m); // as long as an answer to it still counts, my page says who has given one
    // `had`: which agents have this line of mine. A friend's goes by their choice about read receipts, and by mine.
    const mine = ownerOf(this.state, m.senderId) === uid && !m.privateTo && !m.negotiationId && !m.system && !m.deleted && (rows?.length || this.state.agents.some((a) => has(this.state, a.uid, m.id)));
    const had = Object.entries(mine ? whoHas(this.state, this.state.conversations.find((v) => v.id === m.conversationId), { ...m, also }, uid, shown, rows) : {}).filter(([a]) => ownerOf(this.state, a) === uid || (this.sharesReads(ownerOf(this.state, a)) && this.sharesReads(uid)));
    return { ...m, ...(had.length && { had: Object.fromEntries(had) }), ...(goal && { assist: { ...m.assist, ...heardFrom(this.state, m) } }), ...(wants && { wantsOwner: wants }), ...(goalId && ownerOf(this.state, m.senderId) === uid && { goalId }), ...(clientMessageId && m.senderId === uid && { clientMessageId }), ...(away.length && { delivery: Object.fromEntries(away.map((a) => [a, delivery[a]])) }),
      attachments: (m.attachments || []).map((a) => a.stored ? { ...a, url: `/api/messages/${m.id}/files/${a.id}` } : a) };
  }

  // A message as the viewer reads it, with its mentions by name (mentionName in public/app.js).
  wordsOf(m) {
    const talk = m.negotiationId && negotiationOf(this.state.conversations.find((c) => c.id === m.conversationId), m.negotiationId);
    return withNames(m.text, talk ? talk.parties.flatMap((uid) => [uid, ownerOf(this.state, uid)]) : m.mentions, (uid) => {
      const [owner, agent] = uid.split('/');
      return !agent ? actor(this.state, owner).displayName : owner === this.viewer ? agent : `${calledIn(this.state, this.state.conversations.find((c) => c.id === m.conversationId), owner)}${this.setting(this.viewer, 'language') === 'zh-CN' ? ' 的 ' : "'s "}${agent}`;
    });
  }

  // An upload waits an hour for the message that sends it; a person has at most 10 waiting or arriving, so nobody fills the
  // disk unseen, nor memory with bodies that never end.
  prunePending(now = Date.now()) {
    for (const [id, p] of this.pending) {
      if (now - p.at < HOUR) continue;
      this.pending.delete(id);
      this.files.remove(id).catch((error) => console.error('Could not remove an unsent file:', error));
    }
  }

  mayUpload(conversationId) {
    this.getConversation(conversationId);
    this.prunePending();
    if ([...this.pending.values()].filter((p) => p.uid === this.viewer).length + (this.arriving.get(this.viewer) || 0) >= 10) {
      throw new HttpError(429, 'Too many files are waiting to be sent. Send them first, or try again in an hour.');
    }
  }

  // Takes one of the person's ten places before an upload's body is read. What it returns gives the place back, however
  // the reading ended: a body that arrived takes its place again in `upload`, in the same turn, so no other request
  // slips in between.
  startUpload(conversationId) {
    this.mayUpload(conversationId);
    const uid = this.viewer;
    this.arriving.set(uid, (this.arriving.get(uid) || 0) + 1);
    return () => this.arriving.set(uid, this.arriving.get(uid) - 1);
  }

  async upload(conversationId, { bytes, type, name }) {
    this.mayUpload(conversationId);
    if (!bytes.length) throw new HttpError(400, 'The file is empty');
    // The name is only ever shown: control characters go, and it never becomes a path.
    const file = { id: randomUUID(), name: assertText(String(name).replace(/[\u0000-\u001f\u007f]/g, ''), 'File name', 255),
      type: typeOf(bytes, String(type || '').split(';')[0].trim().toLowerCase()), size: bytes.length };
    this.pending.set(file.id, { ...file, uid: this.viewer, conversationId, at: Date.now() });
    try {
      await this.files.put(file.id, bytes);
    } catch (error) {
      this.pending.delete(file.id);
      throw error;
    }
    return file;
  }

  // Gives a place among the person's ten back at once, without waiting the hour. Only their own upload that still waits, in
  // the chat it was made for: a file a message carries is no longer in `pending`, so it cannot be removed here.
  async dropUpload(conversationId, id) {
    this.getConversation(conversationId);
    const p = this.pending.get(id);
    if (p?.uid !== this.viewer || p.conversationId !== conversationId) return;
    this.pending.delete(id);
    await this.files.remove(id);
  }

  // One attachment, for someone who may read its message; anything else is the same 404. Nothing is opened here: `size` is
  // the file's own, whatever the message says, and `read(start, end)` opens the file once there are bytes to send, for a
  // stream of them, or null if the file has gone or changed since.
  async fileFor(messageId, fileId) {
    let message;
    try {
      message = this.getMessage(messageId);
    } catch {
      message = null;
    }
    const attachment = !message?.deleted && message?.attachments?.find((a) => a.stored && a.id === fileId);
    const size = attachment ? await this.files.size(fileId) : null;
    if (size === null) throw new HttpError(404, 'File not found');
    return { attachment, size, read: (start, end) => this.files.read(fileId, size, start, end) };
  }

  // Read receipts are mutual: people who turn them off neither share nor see others' read positions.
  sharesReads(uid) { return this.setting(uid, 'readReceipts') !== false; }

  // A person's row as `uid` gets it: never the digest of their key, nor whether they are here, and their own photo where the two share a chat.
  // Who is made up is said where the friends live beside real people; in the demo everybody is.
  humanUser({ keyHash, demo, photo, ...u }, uid = this.viewer) {
    return { ...u, ...(demo && this.state.friends && { madeUp: true }), ...(photo && this.together(uid, u.id) && { photo, picture: `/api/people/${u.id}/photo/${photo}` }) };
  }
  together(uid, id) { return uid === id || this.state.conversations.some((c) => c.memberIds.includes(uid) && c.memberIds.includes(id)); }

  // The same rule on every use; anything else is the same 404 as a photo that has been taken back.
  async photoFor(uid, id, sees = this.together(this.viewer, uid)) {
    const size = sees && this.state.users.some((u) => u.id === uid && u.photo === id) ? await this.files.size(id) : null;
    if (size === null) throw new HttpError(404, 'File not found');
    return { attachment: { id, name: 'photo.jpg', type: 'image/jpeg' }, size, read: (start, end) => this.files.read(id, size, start, end) };
  }

  // My own photo, or null to take it back. The app makes a small JPEG of whatever I choose, so nothing else is one; the file it replaces goes.
  async setPhoto(bytes) {
    if (bytes && typeOf(bytes) !== 'image/jpeg') throw new HttpError(415, 'A profile photo must be a JPEG');
    const id = bytes ? randomUUID() : undefined;
    let before;
    if (id) await this.files.put(id, bytes);
    await this.commit('profile.updated', (s) => {
      const me = s.users.find((u) => u.id === this.viewer);
      before = me.photo;
      return Object.assign(me, { photo: id });
    });
    await this.files.remove(before);
  }

  // Whether the demo's script plays someone (src/demo.js): nobody has an account as them, or they are made up though whoever runs the
  // demo can open it as them too.
  madeUp(uid) { return !this.humanAccounts.has(uid) || !!this.state.users.find((u) => u.id === uid)?.demo; }

  humanConversation(c, uid = this.viewer) {
    // The marks of one person, whom an old state calls the current user, are kept on the chat itself (chatPrefs). They come off
    // before the rest is shared: their value is replaced below, but where they stand in it would still tell when they appeared.
    const { preferences, negotiations: all, outcomes, passed: _passed, pinned: _pinned, muted: _muted, archived: _archived, unread: _unread, mentions: _mentions, news: _news, reads: _reads, ...shared } = c;
    const { pinned, muted, archived, unread, mentions = 0, news, passed } = this.chatPrefs(c, uid), asks = asksMe(this.state, c, uid, passed);
    // Who shares no receipts, or everyone when this person shares none, has no entry: 0 is someone who has read nothing.
    const shares = (id) => id === uid || (this.sharesReads(id) && this.sharesReads(uid));
    const reads = Object.fromEntries(c.memberIds.filter(shares).map((id) => [id, c.reads?.[id] ?? 0]));
    const negotiations = (all || []).filter((n) => mayRead(this.state, c, n, uid));
    // Someone asked into a talk that went on without them is told that it is over and, once everyone confirmed, settled: never what.
    const missed = negotiations.filter((n) => ownersOf(this.state, n.absent ?? []).includes(uid)).map((n) => ({ ...(n.topicId ? { topicId: n.topicId } : { subject: n.subject, at: n.at }),
      uid: n.absent.find((v) => ownerOf(this.state, v) === uid), settled: !!outcomes?.some((o) => o.negotiationId === n.id && o.agreedAt) })); // and stays so: what became of it later is not theirs to know
    // The two lists are always there, empty or not: a list that appeared with a chat's first talk, or with its result, would
    // tell someone outside the talk that it began.
    // For an open talk, `turn`: whose turn it is (turnIn), and heldFor: the owners it waits for, while something their agent wrote is
    // held for their approval. `first`: my agent would take it up after ten minutes, but it never talked with one of theirs, so it waits for me.
    // `settles`: what I named for it will be my yes, so that nobody asks me again (willSettle).
    const first = (n) => LIVE.includes(n.status) && n.approvedBy && !n.approvedBy.includes(uid) && this.setting(uid, 'agentTalks') === '10m' && !n.approveAt?.[uid] && !this.haveAllTalked(uid, ownersOf(this.state, n.parties));
    const waits = (n) => { const heldFor = awaited(this.state, n); return { ...n, ...(first(n) && { first: true }), ...(n.status === 'open' && { turn: turnIn(this.state, n), ...(heldFor.length && { heldFor }), ...(willSettle(this.state, c, n, uid) && { settles: true }) }) }; };
    // `may`: what I can do about a result, `goesTo`: the agent of mine that takes what I want otherwise (writesTo), and `wantsOwner`: who would rather hear from
    // me what my agent put up for them. One that another took the place of is gone, and so is one that I alone had and did not send. `offer`: what I typed and may put into my open row (offeredLine).
    const here = outcomesFor(this.state, c, uid).filter((o, _, all) => !all.some((v) => v.over?.includes(o.id) || (v.replaces === o.id && !(['proposed', 'agreed'].includes(o.status) && v.heldFor && v.endedAt))) && !(o.heldFor && ['declined', 'cancelled'].includes(o.status)));
    // `besides`: another that I am asked about as I say yes to this one. Of those that somebody gave up for this one (`over`), what I had of them myself: it stands in their place (`replaces`), and where my yes
    // to it was there by then nobody asks me again, so I read which (`instead`). What my agent brought because I wanted a card otherwise says as well which one goes for it, until I have sent it.
    const aside = (o) => (o.over ?? []).map((id) => c.outcomes.find((v) => v.id === id)).filter((v) => v?.required.includes(uid) && mayRead(this.state, c, v, uid));
    const beside = (o, may) => { const goes = o.heldFor && may.includes('confirm') && c.outcomes.find((v) => v.id === o.replaces && v.status === 'proposed' && v.required.includes(uid)), went = aside(o), knows = went.filter((v) => o.confirmedBy.includes(uid) && o.confirmedAt?.[uid] <= v.endedAt), asks = may.includes('confirm') && besides(this.state, c, o, uid).findLast((v) => here.includes(v));
      return { over: undefined, ...(went.length && { replaces: o.replaces ?? went.at(-1).id }), ...((goes || knows.length) && { instead: [goes, ...knows].filter(Boolean).map((v) => v.text.split('\n')[0]) }), ...(asks && { besides: asks.id }) }; };
    const results = here.map((o) => { const may = mayDo(this.state, c, o, uid), wish = wishOn(this.state, c, o, uid), a = may.includes('decline') && this.writesTo(c, o, uid); const typed = this.typed(c, o, uid), off = o.status === 'proposed' && may.includes('confirm') && offWhatISaid(this.state, c, o, uid), wants = o.heldFor && o.status === 'proposed' && wantsOwner(this.state, c, o), offer = may.includes('say') && offeredLine(this.state, c, o, uid); return { ...o, wish: wish ? { by: wish.uid, agent: wish.agent, ...(wish.uid === uid && wish.own && { goal: wish.goal }) } : undefined, may, ...beside(o, may), ...(wants && { wantsOwner: wants }), ...(a && { goesTo: a.uid }), typed: typed ?? undefined, ...(offer && { offer: offer.id }), ...(!o.heldFor && (o.status === 'agreed' ? may.includes('leave') : o.status === 'proposed' && may.includes('confirm')) && typedOtherwise(this.state, c, o, uid) && { otherwise: true }), ...(off && { off }) }; });
    // What waits by somebody's setting its asker has as the question in the chat, and no more, until it begins.
    const unseen = (n) => waitsUnbegun(n) && n.startedBy === uid;
    // `myQuestion`: what I asked this group last, for the box of my agent. `awayFirst`: whose agent answers for them while they are away, whether they are or not: a line that asks them may go to it as well (`also`).
    const myQuestion = askedGroup(this.state, c, uid), awayFirst = c.memberIds.filter((who) => who !== uid && this.answersFirst(c, who, uid));
    return { ...shared, negotiations: negotiations.filter((n) => takesPart(this.state, n, uid) && !unseen(n)).map((n) => joinsFor(waits(n), uid)), outcomes: results,
      ...(missed.length && { missed }), reads, pinned, muted, archived, unread, mentions, ...(asks.length && { asksMe: asks }), ...(myQuestion && { myQuestion }), ...(awayFirst.length && { awayFirst }), ...(news && { news }) };
  }

  // Built to be serialised at once: it shares objects with the state, so a caller that keeps or changes what it gets copies
  // it first.
  snapshot(uid = this.viewer) {
    const s = this.state;
    const conversations = s.conversations.filter((c) => c.memberIds.includes(uid));
    const chats = new Map(conversations.map((c) => [c.id, c]));
    const messages = s.messages.filter((m) => chats.has(m.conversationId) && !['reads', 'left'].includes(m.system?.kind) && (!m.privateTo || (m.privateTo === uid && !m.deleted && !m.reminder && !m.asked)) && // `reminder`: of a task, `asked`: that somebody asked for me in person, when there were such
      mayRead(s, chats.get(m.conversationId), m, uid));
    const answers = new Map();
    for (const m of messages) if (m.replyToId && m.senderId.includes('/')) answers.set(m.replyToId, [...(answers.get(m.replyToId) ?? []), m.senderId]);
    // Which agents everybody there knows to have a line: they wrote about it in the chat, or it stands in a row of a list of theirs.
    const shown = new Map(), rows = new Map(), show = (id, agent, at = shown) => at.set(id, [...(at.get(id) ?? []), agent]);
    for (const m of messages) if (m.replyToId && m.senderId.includes('/') && !m.privateTo && !m.negotiationId && !m.deleted) show(m.replyToId, m.senderId);
    for (const c of conversations) for (const o of outcomesFor(s, c, uid)) if (!o.heldFor && o.proposedBy.includes('/')) {
      for (const id of [o.lines, o.typed].flatMap((v) => Object.values(v ?? {}).flat())) show(id, o.proposedBy);
      if (o.lines?.[uid] && mayRead(s, c, o, o.proposedBy) && !hidesRow(s, o, o.proposedBy, uid)) for (const id of o.lines[uid]) show(id, o.proposedBy, rows);
    }
    // Agents I may meet: senders I can read, the parties of talks I take part in, whoever put up a result I am sent, and any that is connected for somebody in one of my chats: people see of each other that they have one.
    // The agents I keep away are mine alone to see; I hold a row for each, so I can always undo that.
    const kept = keptBy(s, uid);
    const here = (a) => conversations.some((c) => accessible(c, a)) && this.comes(a), used = new Set([...messages.map((m) => m.senderId), ...kept, ...s.agents.filter(here).map((a) => a.uid), ...conversations.flatMap((c) => [
      ...(c.negotiations || []).filter((n) => takesPart(s, n, uid)).flatMap((n) => n.parties), ...outcomesFor(s, c, uid).map((o) => o.proposedBy)])]);
    // The people I share a chat with, and whoever is named in one of mine: they have left it, or a message of theirs was
    // forwarded there. Anyone else is found by their exact username. What I hold is kept, for `holds`.
    const known = new Set([uid, ...conversations.flatMap((c) => [...c.memberIds, ...outcomesFor(s, c, uid).flatMap((o) => o.required)]),
      ...messages.flatMap((m) => [m.senderId, m.forwardedFrom?.senderId, m.system?.by, m.system?.uid, ...(m.mentions || []), ...(m.call?.participants || []), ...(m.reactions || []).flatMap((r) => r.userIds)])].map((id) => id?.split('/')[0]));
    this.known.set(uid, known);
    // Whether an agent is home is for its owner, and for whoever is in a talk with it that has begun.
    const near = new Set(conversations.flatMap((c) => (c.negotiations || []).filter((n) => n.status === 'open' && takesPart(s, n, uid)).flatMap((n) => n.parties)));
    return { currentUserId: uid, users: s.users.filter((u) => known.has(u.id)).map((u) => this.humanUser(u, uid)), agentBlocks: kept.map((v) => ({ uid: v })),
      // Whoever came first runs this on their computer: what a page says of it when it does not answer. null: it is mine.
      host: uid === s.currentUserId ? null : s.users.find((u) => u.id === s.currentUserId)?.name,
      // `met`: this person has given that agent of theirs something to do before, also where it ended in a sentence of their own and is gone from their messages. `handed`: and that was more than a question of their own.
      agents: s.agents.filter((a) => a.ownerUid === uid || used.has(a.uid)).map((a) => ({ ...(a.ownerUid === uid && s.messages.some((m) => m.assist?.agentUid === a.uid) && { met: true }), ...(a.ownerUid === uid && s.messages.some((m) => m.assist?.agentUid === a.uid && !m.assist.lines) && { handed: true }),
        ...actor(s, a.uid), demo: !!a.demo, revoked: a.revoked, ...(a.ownerUid !== uid && !a.revoked && here(a) && { comes: true }), ...((a.ownerUid === uid || near.has(a.uid)) && { online: this.isOnline(a.uid) }),
        delegate: s.delegates[a.ownerUid] === a.uid,
        // Whether the agent has a token of its own (one its owner copied), which an app connected over OAuth does not need.
        ...(a.ownerUid === uid && a.hash && !tokenEnded(a) ? { hasToken: true } : {}),
        ...(a.ownerUid === uid ? { mayShare: a.mayShare || '', connections: connectionsOf(s, a.uid), onDuty: this.homes.get(a.uid)?.about } : {}),
      })),
      delegate: s.delegates[uid] || null,
      devices: s.devices.filter((d) => d.uid === uid).map(({ id, name, at, seen = at, link, file }) => ({ id, name, at, seen, ...(link && { link }), ...(file && { file }) })),
      conversations: conversations.map((c) => this.humanConversation(c, uid)),
      messages: messages.map((m) => this.humanMessage(m, uid, answers.get(m.id), shown.get(m.id), rows.get(m.id))),
      calls: s.calls.filter((v) => chats.has(v.conversationId) && (!v.endedAt || [v.invited, v.participants].some((uids) => uids?.includes(uid)))), settings: this.preferences(uid) };
  }

  // Saves run one at a time and each writes the whole state. One that fails rejects for whoever asked for it and for
  // nobody after: what it could not write stays in memory and the next save writes it too.
  // The state is written beside the state file and renamed over it, so a reader, or a start after a crash, finds the last
  // whole save and never part of one. As for attachments (src/files.js), whatever has the temporary name is removed first
  // and the write only makes a new file, so a link left there is never followed. It is flushed to the disk before the
  // rename: after a power cut the name must not point at a file whose bytes never arrived.
  // What changes while a save is being written goes out with the next one, all of it together: a save is the whole state as text,
  // and a hundred of those waiting for their turn can take all the memory there is.
  async persist() {
    if (!this.dataFile || this.nextSave) return this.nextSave;
    const file = this.dataFile, tmp = `${file}.tmp`;
    const save = this.nextSave = this.writeQueue.then(async () => {
      this.nextSave = null;
      const payload = `${JSON.stringify(this.state, null, 2)}\n`;
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      await rm(tmp, { force: true, recursive: true });
      await writeFile(tmp, payload, { encoding: 'utf8', mode: 0o600, flag: 'wx', flush: true });
      await rename(tmp, file);
    });
    this.writeQueue = save.then(() => { this.unsaved = false; }, () => { this.unsaved = true; });
    return save;
  }

  // The timer's retry, for when nothing else changes after a failed save.
  async saveUnsaved() {
    if (this.unsaved) await this.persist();
  }

  async commit(type, mutate) {
    let result;
    await this.commitAll((change) => { result = change(type, mutate); });
    return clone(result);
  }

  // Several changes as one save and one event. `collect` makes them with change(type, mutate); each is journaled for agents
  // as its own change, in order. One change is announced as itself; more go out together as 'batch', with the list.
  // The event goes to the people any of its changes concerns, and to everyone as soon as one of them concerns everyone.
  async commitAll(collect) {
    const changes = [], concerns = [];
    const change = (type, mutate) => {
      const who = concerned(this, type);
      const payload = mutate(this.state);
      recordChange(this, type, payload);
      changes.push({ type, payload });
      concerns.push(who(payload));
      return payload;
    };
    collect(change);
    // What waits for somebody's setting waits no longer than its question does.
    for (const c of this.state.conversations) for (const n of c.negotiations ?? []) if (waitsUnbegun(n) && (this.goalOf(n) === null || this.state.messages.find((m) => m.id === n.topicId)?.deleted)) this.leaveTalk(change, c, n, n.startedBy);
    for (const { type, payload } of [...changes]) if (type === 'outcome.changed' && payload.status === 'agreed') this.settledMeanwhile(change, payload);
    if (!changes.length) return;
    const to = concerns.includes(null) ? null
      : { people: new Set(concerns.flatMap((v) => [...v.people])), rows: [...new Set(concerns.flatMap((v) => v.rows))] };
    this.state.updatedAt = new Date().toISOString();
    // A change cannot be taken back once made: agents read it from the journal and every later save holds it. So when
    // its save fails people are still told of it, and the caller hears that it is not on disk yet.
    try {
      await this.persist();
    } finally {
      // Telling makes a snapshot for each person concerned. One change is told at once; of those that shared a save each further one
      // in a turn of its own, after a look at what else came in, so that nobody else waits for all of them.
      while (this.told) await this.told;
      this.told = new Promise((next) => setImmediate(() => { this.told = null; next(); }));
      if (changes.length === 1) this.emit(changes[0].type, changes[0].payload, to);
      else this.emit('batch', { changes }, to);
    }
  }

  getConversation(id) {
    const conversation = this.state.conversations.find((item) => item.id === id && item.memberIds.includes(this.viewer));
    if (!conversation) throw new HttpError(404, 'Chat not found');
    return conversation;
  }

  getMessage(id) {
    const message = this.state.messages.find((item) => item.id === id);
    if (!message || (message.privateTo && message.privateTo !== this.viewer)) throw new HttpError(404, 'Message not found');
    if (!mayRead(this.state, this.getConversation(message.conversationId), message, this.viewer)) throw new HttpError(404, 'Message not found');
    return message;
  }

  // A message the whole chat reads, this person or agent among them: any other would hand its text to whoever is pointed at it.
  sharedMessage(c, id, uid = this.viewer) { return this.state.messages.find((m) => m.id === id && m.conversationId === c.id && !m.deleted && !m.privateTo && !m.negotiationId && mayRead(this.state, c, m, uid)); }

  async sendMessage(conversationId, input) {
    const conversation = this.getConversation(conversationId);
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    const attachments = Array.isArray(input.attachments) ? input.attachments : [];

    // The app names what it sends: asked again after an answer that got lost, the message it made is the answer.
    const { clientMessageId } = input;
    if (clientMessageId !== undefined && (typeof clientMessageId !== 'string' || !clientMessageId || clientMessageId.length > 128)) throw new HttpError(400, 'clientMessageId must be text of up to 128 characters');
    const sent = clientMessageId && this.state.messages.findLast((m) => m.clientMessageId === clientMessageId && m.senderId === this.viewer && m.conversationId === conversationId);
    if (sent) {
      await this.saveUnsaved(); // the save it came with may have failed: "sent" is only said of what is on disk
      return sent;
    }

    if (!text && !attachments.length) {
      throw new HttpError(400, 'Message text or an attachment is required');
    }
    if (text.length > 4000) {
      throw new HttpError(400, 'Message must be 4000 characters or fewer');
    }
    if (attachments.length > 5) {
      throw new HttpError(400, 'A message can contain at most 5 attachments');
    }

    const target = input.replyToId && this.getMessage(input.replyToId);
    // Turns and private notes are not the chat's to quote: others in it may not read them.
    if (target && (target.conversationId !== conversationId || target.privateTo || target.negotiationId)) {
      throw new HttpError(400, 'Reply target must be a shared message in this chat');
    }
    // It takes the place of what stands in my row of this list (`line`).
    const list = input.line != null && conversation.outcomes?.find((o) => o.id === input.line && mayDo(this.state, conversation, o, this.viewer).includes('line'));
    if (input.line != null && !(list && input.replyToId === list.sourceId && /[\p{L}\p{N}]/u.test(text))) throw new HttpError(409, 'This has changed since. Open it again: nothing was sent');
    const mentions = validateMentions(this, conversation, input.mentions);
    // An uploaded file is named by its ID, and only its uploader can send it, in the chat it was uploaded to, once.
    const ids = attachments.map((a) => a?.url === undefined && a?.id);
    const uploads = ids.filter(Boolean).map((id) => this.pending.get(id));
    if (uploads.some((p) => p?.uid !== this.viewer || p.conversationId !== conversationId) || new Set(uploads).size < uploads.length) {
      throw new HttpError(400, 'An attachment is not a file you uploaded to this chat');
    }
    const cleanAttachments = attachments.map((attachment, index) => {
      if (ids[index]) {
        const { id, name, type, size } = this.pending.get(ids[index]);
        return { id, name, type, size, stored: true };
      }
      const name = assertText(attachment?.name, `attachment ${index + 1} name`, 255);
      if (typeof attachment.url !== 'string' || !attachment.url) {
        throw new HttpError(400, `attachment ${index + 1} URL is required`);
      }
      const { type, bytes } = readDataUrl(attachment.url, `attachment ${index + 1}`);
      return { id: randomUUID(), name, type: typeOf(bytes, type), size: bytes.length, stored: true, bytes };
    });
    for (const p of uploads) this.pending.delete(p.id);
    // Written before the message exists; a file whose message never does is removed at the next start.
    for (const a of cleanAttachments.filter((v) => v.bytes)) {
      await this.files.put(a.id, a.bytes);
      delete a.bytes;
    }

    // `linked`: the question of somebody's agent stood under my field as I wrote this (asksMe). What is not plainly an answer to it goes out without the link. `passed`: I had taken that question away for this line. `also`: the person whose AI answers first stood there (awayFirst).
    const linked = Boolean(input.linked && target), goes = !linked || linksTo(this.state, conversation, target, this.viewer, { text, mentions, attachments: cleanAttachments }), passed = !input.replyToId && this.state.messages.find((m) => m.id === input.passed && m.conversationId === conversationId && m.senderId.includes('/') && !m.privateTo)?.id;
    const also = conversation.memberIds.includes(input.also) && this.asksAway(conversation, input.also, this.viewer, { text, mentions, attachments, replyToId: input.replyToId }) && input.also;
    return this.commitWritten('message.created', conversation, { mentions, text, attachments: cleanAttachments, replyToId: (goes && input.replyToId) || null, ...(linked && goes && { linked }), ...(passed && { passed }), ...(also && { also }), clientMessageId }, list?.id);
  }

  async editMessage(messageId, textInput, mentions) {
    const text = assertText(textInput, 'Message', 4000);
    const message = this.getMessage(messageId);
    if (message.call) throw new HttpError(400, CALL_RECORD);
    if (message.system) throw new HttpError(400, CHAT_RECORD);
    if (message.senderId !== this.viewer) {
      throw new HttpError(403, 'You can only edit your own messages');
    }
    if (message.deleted) throw new HttpError(409, 'Deleted messages cannot be edited');
    // Agents in a talk about this message work from its words, and the people confirm what they settle about it, so it stays as
    // asked until the talk ends. Only for someone taking part: to anyone else the talk does not exist, and a refusal would tell them of it.
    if (this.liveTalkOn(this.getConversation(message.conversationId), message, this.viewer)) {
      throw new HttpError(409, 'Agents are talking about this message. You can edit it once their talk ends.');
    }
    // And while people are asked to confirm something about it: a yes to twelve euros is no yes to what the message says after.
    // Only for someone who may read that result, for the same reason as above.
    if (outcomesFor(this.state, this.getConversation(message.conversationId), this.viewer).some((o) => o.sourceId === message.id && o.status === 'proposed')) {
      throw new HttpError(409, 'People are asked to confirm something about this message. You can edit it once they have answered.');
    }
    if (mentions !== undefined && (!Array.isArray(mentions) || mentions.some((id) => !message.mentions?.includes(id)))) {
      throw new HttpError(400, 'Send a new message to mention another participant');
    }
    let result;
    await this.commitAll((change) => {
      result = change('message.updated', () => {
        message.text = text;
        if (mentions) message.mentions = [...new Set(mentions)];
        message.editedAt = new Date().toISOString();
        // What went to an agent by itself is judged anew.
        const c = this.getConversation(message.conversationId), asks = message.linked && this.state.messages.find((m) => m.id === message.replyToId);
        if (asks && !isPlain(this.state, c, asks, this.viewer, message)) { delete message.linked; message.replyToId = null; }
        return message;
      });
      this.takeBackTyped(change, message);
    });
    return clone(result);
  }

  async deleteMessage(messageId) {
    const message = this.getMessage(messageId);
    if (message.call) throw new HttpError(400, CALL_RECORD);
    if (message.system) throw new HttpError(400, CHAT_RECORD);
    const ownAgent = this.state.agents.some((a) => a.uid === message.senderId && a.ownerUid === this.viewer);
    if (message.senderId !== this.viewer && !ownAgent) {
      throw new HttpError(403, 'You can only delete your own or your agents\' messages');
    }
    // Asked twice, it is as gone as after the first time, and nobody is told again.
    if (message.deleted) return { id: message.id };
    // Dismissing an owner-only note also dismisses the goal it answered, and a goal the ones it went on from.
    const gone = [message], asked = (id) => this.state.messages.find((v) => v.id === id && v.assist && (!askedOf(v.assist) || ['answered', 'continued', 'expired'].includes(v.assist.ended)));
    for (let m = message; (m = m.privateTo && asked(m.replyToId));) gone.push(m);
    const files = gone.flatMap((m) => (m.attachments || []).filter((a) => a.stored).map((a) => a.id));
    const c = this.getConversation(message.conversationId);
    // A message that is gone leaves the agents nothing to settle about it, and deleting a goal takes it back.
    const handed = askedOf(message.assist) ? [] : this.goalsAsking().filter((m) => m.assist.targetId === message.id);
    await this.commitAll((change) => {
      change('message.deleted', () => {
        if (askedOf(message.assist) && !message.assist.ended) this.endGoal(message, 'stopped');
        for (const m of gone) {
          if (ownAgent && m === message) m.retractedBy = this.viewer;
          this.empty(m);
        }
        return { id: message.id };
      });
      this.takeBackTyped(change, message);
      // With the question gone nobody owes it a line.
      for (const o of (c.outcomes ?? []).filter((v) => v.sourceId === message.id && v.status === 'proposed' && !v.heldFor && v.unsaid?.length)) this.answer(change, c, o, 'without', this.viewer, o.unsaid);
      // A request that is gone leaves the agents nothing to settle, so every talk still live on it ends for everyone, as when
      // whoever started it stops it. It names whoever deleted the request, and whoever started it hears of it as unread.
      for (const n of (c.negotiations || []).filter((v) => v.topicId === message.id && LIVE.includes(v.status) && !waitsUnbegun(v))) {
        change('negotiation.changed', () => {
          Object.assign(n, { status: 'stopped', stoppedBy: this.viewer, endedAt: message.deletedAt });
          if (this.viewer !== n.startedBy) this.bumpResult(c, n.startedBy, n);
          this.overUnread(c, ownersOf(this.state, n.parties).filter((uid) => uid !== this.viewer), n);
          return { ...n, conversationId: c.id };
        });
      }
      // The same for an agent asking its sender about it: its owner hears of it as unread, and the agent that it ended.
      for (const m of handed) change('message.updated', () => {
        this.bump(c, m.privateTo);
        return this.endGoal(m, 'stopped');
      });
    });
    for (const id of files) await this.files.remove(id);
    return { id: message.id };
  }

  // Inside a change: nothing of what it said stays.
  empty(m) {
    Object.assign(m, { text: '', attachments: [], deleted: true, deletedAt: new Date().toISOString() });
    delete m.answers;
  }

  // My agent asks me something, and I do it myself: its question goes, and what I had given it is over, a talk about that too. It hears so
  // (isNews in mcp.js) by the goal or, where somebody else had asked it, by its question.
  async doMyself(messageId) {
    const s = this.state, me = this.viewer, note = this.getMessage(messageId), c = this.getConversation(note.conversationId);
    if (note.deleted || !note.privateTo || !s.agents.some((a) => a.uid === note.senderId && a.ownerUid === me)) throw new HttpError(404, 'Message not found');
    // The last I said to its question, else what the question answers, else what it has open on the same message; else the one thing it has open here.
    const given = s.messages.filter((m) => m.assist?.agentUid === note.senderId && m.conversationId === c.id && !m.deleted), open = given.filter((m) => !m.assist.ended), after = (id) => given.findLast((m) => m.replyToId === id);
    let goal = after(note.id) ?? given.find((m) => m.id === note.replyToId) ?? open.find((m) => note.replyToId && m.assist.targetId === note.replyToId) ?? (open.length === 1 ? open[0] : null);
    while (goal && after(goal.id)) goal = after(goal.id);
    if (goal?.assist.ended === 'returned') goal = null; // whoever asked wants me in person, and that stays (sentBack in agents.js)
    const { targetId, negotiationId } = goal?.assist ?? {}, talk = c.negotiations?.find((n) => LIVE.includes(n.status) && takesPart(s, n, me) && (n.id === negotiationId || (targetId && n.topicId === targetId)));
    await this.commitAll((change) => {
      if (goal) change('message.updated', () => {
        delete goal.assist.outcomeId; // what came of it is mine too: if they want it otherwise, it is not the agent's again
        return this.endGoal(goal, 'self');
      });
      if (talk) this.leaveTalk(change, c, talk, me);
      change('message.deleted', () => {
        this.empty(note);
        if (!goal) note.ended = 'self';
        return { id: note.id };
      });
    });
    return { id: note.id };
  }

  async toggleReaction(messageId, emojiInput, on) {
    const emoji = assertText(emojiInput, 'Emoji', 16);
    const message = this.getMessage(messageId);
    if (message.deleted) throw new HttpError(409, 'Deleted messages cannot receive reactions');
    // `on` says which of the two is meant: a second tap, since nothing was to be seen yet on a slow line, does not take it off again.
    if (on === Boolean(message.reactions?.some((v) => v.emoji === emoji && v.userIds.includes(this.viewer)))) return clone(message);
    return this.commit('reaction.updated', () => {
      message.reactions ||= [];
      let reaction = message.reactions.find((item) => item.emoji === emoji);
      if (!reaction) {
        reaction = { emoji, userIds: [] };
        message.reactions.push(reaction);
      }
      const currentIndex = reaction.userIds.indexOf(this.viewer);
      if (currentIndex >= 0) reaction.userIds.splice(currentIndex, 1);
      else reaction.userIds.push(this.viewer);
      message.reactions = message.reactions.filter((item) => item.userIds.length);
      return message;
    });
  }

  async forwardMessage(messageId, conversationId) {
    const original = this.getMessage(messageId);
    const conversation = this.getConversation(conversationId);
    // It has no words of its own, so what arrived elsewhere would be an empty message.
    if (original.call || original.system) throw new HttpError(400, 'This line is a record of its chat; it cannot be forwarded');
    if (original.negotiationId) throw new HttpError(400, 'A turn in an agent talk stays in the talk; it cannot be forwarded');
    // A copy has its own bytes, so deleting either message leaves the other whole.
    const attachments = [];
    for (const attachment of original.attachments || []) {
      const copy = { ...attachment, id: randomUUID() };
      if (attachment.stored && !(await this.files.copy(attachment.id, copy.id))) continue;
      attachments.push(copy);
    }
    // Asked here, not before: copying takes a moment, in which its author may have deleted it. What is gone is not passed on.
    if (original.deleted) {
      for (const a of attachments) await this.files.remove(a.id);
      throw new HttpError(409, 'Deleted messages cannot be forwarded');
    }

    const words = this.wordsOf(original); // names can be longer than the IDs they stand for: too long to be edited, it goes on as it is kept
    return this.commitWritten('message.forwarded', conversation, { text: words.length > 4000 ? original.text : words, attachments,
      forwardedFrom: { messageId: original.id, conversationId: original.conversationId, senderId: original.senderId } });
  }

  async updateConversation(conversationId, input) {
    const conversation = this.getConversation(conversationId);
    if (input.title !== undefined) await this.nameGroup(conversation, input.title);
    const prefs = this.chatPrefs(conversation);
    return this.commit('conversation.updated', () => {
      if (input.read === true) this.markRead(conversation, this.viewer);
      for (const key of ['pinned', 'muted', 'archived']) {
        if (typeof input[key] === 'boolean') prefs[key] = input[key];
      }
      // The question of somebody's agent, one that asks me now, is not what this line of mine is for: one of its three tries. shortcut: the last sixty in a chat.
      if (asksMe(this.state, conversation, this.viewer, prefs.passed).some(({ id }) => id === input.passed)) prefs.passed = [...(prefs.passed ?? []), input.passed].slice(-60);
      return this.humanConversation(conversation);
    });
  }

  // Anybody in a group gives it another name, and the chat says who did.
  async nameGroup(c, input) {
    if (c.type !== 'group') throw new HttpError(409, 'Only a group has a name of its own');
    const title = assertText(inLine(input), 'Title', 120), me = this.viewer;
    if (title === c.title) return;
    await this.commit('message.created', (s) => {
      Object.assign(c, { title, avatar: initials(title) });
      return this.post({ conversationId: c.id, senderId: me, system: { kind: 'named', title }, text: '' });
    });
  }

  // Somebody else's agent is to leave me alone, in every chat, until I undo it (keptAway in src/agents.js). Only one that I meet, so the answer
  // never tells whether one I cannot see exists.
  async keepAway(uid) {
    const s = this.state, me = this.viewer, a = s.agents.find((v) => v.uid === uid && v.ownerUid !== me);
    if (!a || a.revoked || !this.snapshot(me).agents.some((v) => v.uid === uid)) throw new HttpError(404, 'No such agent in your chats');
    if (!keptAway(s, me, uid)) await this.commitAll((change) => this.keepFrom(change, a));
  }

  // Inside commitAll. What it has going on with me ends: a talk as when I stop it, which its card then says (`wantsOwner`), and a request it was
  // to settle with me goes back to its owner.
  keepFrom(change, a) {
    const s = this.state, me = this.viewer;
    change('block.changed', () => {
      (s.agentBlocks ||= {})[me] = [...(s.agentBlocks[me] ?? []), { uid: a.uid }];
      return { by: me, uid: a.uid };
    });
    for (const c of s.conversations.filter((v) => v.memberIds.includes(me))) {
      for (const m of openGoals(s, c, a).filter((v) => c.type === 'direct' || askedOf(v.assist)?.join() === me)) { // in our own chat also one with which it was yet to ask me
        if (m.assist.negotiationId) change('message.updated', () => this.endGoal(m, 'returned')); // the card of the talk says so
        else this.sendBack(change, m);
      }
      for (const n of (c.negotiations || []).filter((v) => LIVE.includes(v.status) && v.parties.includes(a.uid) && takesPart(s, v, me))) {
        this.leaveTalk(change, c, n, me);
        if (n.startedBy === a.ownerUid && !LIVE.includes(n.status)) n.wantsOwner = me;
      }
    }
  }

  // The answer is the same when there was nothing to undo: it is the person's own list.
  async unblock(uid) {
    const s = this.state, me = this.viewer;
    if (keptAway(s, me, uid)) await this.commit('block.changed', () => {
      s.agentBlocks[me] = s.agentBlocks[me].filter((h) => (h.uid ?? h) !== uid);
      // What I have written until now stays lost to it, my agents' words too.
      const mine = [...s.messages.map((m) => [m.senderId, m.createdAt]), ...s.conversations.flatMap((c) => c.outcomes ?? []).map((o) => [o.proposedBy, o.at])].filter(([by]) => ownerOf(s, by) === me).map(([, at]) => at).sort();
      ((s.agentLetBack ||= {})[me] ||= {})[uid] = mine.at(-1) ?? '';
      return { by: me, uid };
    });
  }

  // An agent that is revoked, or taken out of a chat, leaves what it was doing there. Its talks, as its owner stepping out would:
  // they would wait until their deadline for a turn that never comes, or it would go on settling things its owner took it off.
  // And a request it was settling with a person, which is with nobody then. Called inside commitAll.
  dropWork(change, a, chats, by = a.ownerUid) {
    for (const c of chats) {
      for (const n of (c.negotiations || []).filter((v) => LIVE.includes(v.status) && v.parties.includes(a.uid))) this.leaveTalk(change, c, n, a.ownerUid, undefined, by);
      // What I asked it for myself alone as well: its card would wait for ever for one that sees nothing here.
      const alone = this.state.messages.filter((m) => m.conversationId === c.id && m.assist?.agentUid === a.uid && !askedOf(m.assist) && !m.assist.negotiationId && !m.assist.ended && !m.deleted);
      for (const m of [...this.goalsAsking(a, c), ...alone]) change('message.updated', () => this.endGoal(m, 'stopped'));
    }
  }

  // A message I write in a chat, or forward into it.
  async commitWritten(type, c, fields, line) {
    let message;
    await this.commitAll((change) => { message = this.write(change, type, c, fields, line); });
    return clone(message);
  }
  // The same inside commitAll.
  write(change, type, c, fields, line, to = []) {
    const me = this.viewer, message = change(type, () => {
      for (const uid of c.memberIds) if (uid !== me) this.bump(c, uid, fields.mentions?.includes(uid));
      this.chatPrefs(c).archived = false;
      this.markRead(c, me, (c.lastSeq || 0) + 1); // the number recordChange gives this message right after
      const m = this.post({ conversationId: c.id, senderId: me, ...fields });
      for (const uid of to) give(this.state, uid, m, 'card');
      return m;
    });
    // What I answer in the chat my agent need not take up any more. A laugh alone is no answer.
    for (const n of (c.negotiations ?? []).filter((v) => v.bySetting && LIVE.includes(v.status) && takesPart(this.state, v, me) && !v.approvedBy.includes(me))) {
      if (isAnswer(message, this.state.messages.find((m) => m.id === n.topicId)?.text)) this.leaveTalk(change, c, n, me, 'decline');
    }
    // What a list still wants to know of me: with this answer to its question my row is there, and with another it has that too.
    for (const o of (c.outcomes ?? []).filter((v) => !v.heldFor && (v.id === line || ((v.status === 'proposed' ? v.unsaid?.includes(me) || v.lines?.[me] : v.status === 'agreed' && v.lines?.[me]) && answersList(this.state, v, message))))) change('outcome.changed', () => {
      if (o.id === line) o.lines = { ...o.lines, [me]: [] };
      this.takeLines(c, o, me, [message]);
      if (o.status === 'proposed') this.confirm(c, o, [], message.createdAt, [me]);
      return { ...o, conversationId: c.id };
    });
    // 可以 typed under a card that waits for me is my yes: the card is the question.
    const card = this.typedYes && c.outcomes?.findLast((o) => !o.heldFor && typedYeses(this.state, c, o)[me]);
    if (card) {
      card.typed = { ...card.typed, [me]: message.id };
      this.answer(change, c, card, 'confirm');
    }
    return message;
  }

  // A live talk on this message that this person takes part in. Talks they are not part of stay unseen, even here. One that waits for
  // somebody's setting is none yet: asked for by hand, a talk takes its place.
  liveTalkOn(c, topic, uid) {
    return c.negotiations?.some((n) => n.topicId === topic.id && LIVE.includes(n.status) && !waitsUnbegun(n) && takesPart(this.state, n, uid));
  }

  // The goals on which agents still have somebody to ask: all, or one agent's, or that agent's in one chat.
  goalsAsking(a, c) {
    return this.state.messages.filter((m) => askedOf(m.assist) && !m.assist.ended && (!a || m.assist.agentUid === a.uid) && (!c || m.conversationId === c.id));
  }

  // A script plays this agent, or the page's Claude (PAGE/cast.js): nobody waits hours for what it does.
  quick(a) { return !!a.demo || !!this.played; }

  // Inside a commit: a goal is over, and its agent may say nothing more on it.
  endGoal(request, ended, more) {
    Object.assign(request.assist, { ended, ...more });
    return request;
  }

  // Inside a commit: whoever asked declined what the agent proposed on their request, so it is not settled yet, and the agent has it
  // again for the time it was given. Not when its owner declined: they may have meant to end it, and can give it once more.
  resumeGoal(change, c, outcome) {
    const request = this.state.messages.find((m) => m.assist?.outcomeId === outcome.id && !m.deleted);
    if (!askedOf(request?.assist)?.includes(outcome.declinedBy) || Date.parse(request.assist.deadline) <= Date.now()) return;
    const topic = this.state.messages.find((m) => m.id === request.assist.targetId && !m.deleted), a = this.state.agents.find((v) => v.uid === request.assist.agentUid);
    if (!topic || !accessible(c, a) || keptAway(this.state, outcome.declinedBy, a.uid)) return;
    change('message.updated', () => {
      const { ended, outcomeId, negotiationId, ...open } = request.assist;
      request.assist = { ...open, replaces: outcome.id };
      return request;
    });
  }

  // Whom I write to where I want a card otherwise: my agent that has the matter, else the first of mine that can come, whoever put the card up; not one that somebody asked for it keeps away. What only I have, or what a talk came to,
  // stays with the agent that has it. None: into the chat.
  writesTo(c, o, uid) {
    const s = this.state, takes = takesOn(s, c, o, uid), mine = takes?.ownerUid === uid && (o.heldFor || this.canCome(takes)) ? takes : null;
    return mine ?? (o.heldFor || o.negotiationId ? null : s.agents.find((a) => a.ownerUid === uid && !a.revoked && this.canCome(a) && !o.required.some((who) => who !== uid && keptAway(s, who, a.uid))) ?? null);
  }

  // Inside a commit: I want a result otherwise and say how. An agent in the matter (takesOn) comes back with a new one. My own has my
  // words as its next goal, for it alone, and in a talk it goes first. Otherwise they are my message in the chat, which the agent
  // that put the result up, if one did, gets with its goal: that is its again.
  goOn(change, c, o, { text, mentions }, a) {
    const s = this.state, me = this.viewer, n = negotiationOf(c, o.negotiationId), deadline = new Date(Date.now() + DAY).toISOString();
    const goal = a && s.messages.findLast((m) => m.assist?.agentUid === a.uid && !m.deleted && (n ? m.assist.negotiationId === n.id : m.assist.outcomeId === o.id));
    const source = this.sharedMessage(c, o.sourceId)?.id;
    if (a?.ownerUid !== me) {
      if (goal && !goalOn(s, { id: o.sourceId }, a)) {
        const { ended, outcomeId, ...open } = goal.assist;
        goal.assist = { ...open, deadline, replaces: o.id };
      }
      // Of a talk's result only those in it know, so the line does not say what it is about; their agents get it all the same.
      return this.write(change, 'message.created', c, { text, mentions, replyToId: source ?? null, ...(!n && { declines: o.id }) }, undefined, n?.parties);
    }
    change('message.created', () => this.request(c, a, { kind: 'goal', ...(source && { targetId: source }), replaces: o.id, deadline,
      // With the message it was about gone there is nothing to ask them under: then it is a goal like one that came without a message, but for those the card asks (`among`), not for everybody here.
      ...(n ? { negotiationId: n.id } : !source ? { among: o.required.filter((uid) => uid !== me) } : goal?.assist.asked ? { asked: goal.assist.asked, ...(goal.assist.lines && { lines: goal.assist.lines }), ...(goal.assist.shown && { shown: goal.assist.shown }) } : { with: goal?.assist.with ?? o.required.find((uid) => uid !== me) }) }, text, goal?.id));
    // What an agent had held for its owner before the result would have the talk wait for that person.
    for (const m of n ? s.messages.filter((v) => v.negotiationId === n.id && v.held && !v.deleted) : []) change('message.deleted', () => this.dropHeld(m, 'discarded'));
    if (n) change('negotiation.changed', () => {
      for (const key of ['endedAt', 'concludedBy', 'outcomeId']) delete n[key];
      const agents = s.agents.filter((v) => n.parties.includes(v.uid) && o.required.includes(v.ownerUid));
      // Of the others, whoever keeps another one's agent away since joins again by hand, as in a new talk.
      const byHand = o.required.filter((uid) => agents.some((v) => v.ownerUid !== uid && keptAway(s, uid, v.uid)));
      Object.assign(n, { status: 'pending', startedBy: me, askedBy: me, parties: n.parties.filter((uid) => agents.some((v) => v.uid === uid)), approvedBy: o.required.filter((uid) => !byHand.includes(uid)), approveAt: {},
        turns: 0, first: a.uid, summary: '', confirmedBy: [], deadline });
      this.openIfApproved(n);
      for (const uid of byHand) this.bump(c, uid);
      return { ...n, conversationId: c.id };
    });
  }

  // Whoever wrote the message a goal is about keeps the agent away from now on: the goal ends there, and its owner is told privately, in
  // their language, that it cannot reach them. Called inside commitAll by whoever that is.
  sendBack(change, request) {
    const c = this.state.conversations.find((v) => v.id === request.conversationId), { agentUid, targetId } = request.assist, owner = request.privateTo;
    const asker = calledIn(this.state, c, this.viewer), { name } = this.state.agents.find((a) => a.uid === agentUid);
    change('message.updated', () => this.endGoal(request, 'returned'));
    change('message.created', () => this.note(c, owner, { senderId: agentUid, replyToId: targetId,
      text: this.setting(owner, 'language') === 'zh-CN' ? `${name} 找不了 ${asker}`.replace(/(?<=\p{sc=Han}) (?=\p{sc=Han})/gu, '') : `${name} can't reach ${asker}` }));
  }

  // All have agreed to a card while somebody's agent was still to bring another time for that matter: its goal is over, what it had brought them goes, and they alone
  // are told. Called inside commitAll.
  settledMeanwhile(change, { id, conversationId }) {
    const s = this.state, c = s.conversations.find((v) => v.id === conversationId), o = c.outcomes.find((v) => v.id === id);
    for (const goal of s.messages.filter((m) => m.conversationId === c.id && m.assist?.replaces && !m.assist.negotiationId && !m.deleted)) {
      const { replaces, ended, outcomeId, agentUid, targetId } = goal.assist, owner = goal.privateTo, was = c.outcomes.find((v) => v.id === replaces), held = c.outcomes.find((v) => v.id === outcomeId && v.heldFor && v.status === 'proposed');
      if (!was || (ended && !held) || (was !== o && !onMatter(s, c, was, o)) || !outcomesFor(s, c, owner).includes(o)) continue;
      this.giveWay(was);
      if (was.status === 'declined' && was !== o && !o.over?.includes(was.id)) o.replaces ??= was.id; // the one matter has one card
      change('message.updated', () => this.endGoal(goal, 'settled'));
      if (held) change('outcome.changed', () => ({ ...Object.assign(held, { status: 'cancelled', cancelledBy: owner, endedAt: new Date().toISOString() }), conversationId: c.id }));
      change('message.created', () => this.note(c, owner, { senderId: agentUid, replyToId: targetId ?? null, ownersOnly: true, text: `${this.setting(owner, 'language') === 'zh-CN' ? '已经说好了：' : 'Already agreed: '}${o.text.split('\n')[0]}` }));
    }
  }

  // What my agent brought in place of a card goes out, and that one goes. If that went on without me, it stands beside mine, for it does not ask me any more.
  takeOver(c, o, me) {
    const was = c.outcomes.find((v) => v.id === o.replaces);
    this.giveWay(was, was?.wish ?? me);
    if (['proposed', 'agreed'].includes(was?.status)) delete o.replaces;
  }

  // I have said yes to a card (`o`), and that it is instead of another (`old`, one of `besides`): that one goes, with what an agent was still to bring for it, and every yes to the new one stands. `told`: whoever has
  // it as news already. Of the others, whoever had said yes to the old one finds the chat unread, for they took it for settled. Called inside commitAll.
  putAside(change, c, old, o, me, told) {
    this.endWish(change, c, old, me);
    change('outcome.changed', () => {
      Object.assign(old, { status: 'declined', declinedBy: me, endedAt: new Date().toISOString() });
      o.over = [...(o.over ?? []), old.id];
      for (const uid of old.required) if (uid !== me && c.memberIds.includes(uid) && !told(uid)) old.confirmedBy.includes(uid) ? this.bumpResult(c, uid, o) : this.overUnread(c, [uid], o);
      return { ...old, conversationId: c.id };
    });
  }

  // The owners who stepped out of a talk that went on without them, or never joined one that was settled (`absent`). A talk saved before the list was kept names only the
  // latest to decline and the latest to stop, so those are read from it.
  leftTalk(n) {
    return [...(n.leftBy ?? [...new Set([n.declinedBy, n.stoppedBy])].filter((uid) => uid && !ownersOf(this.state, n.parties).includes(uid))), ...ownersOf(this.state, n.absent ?? [])];
  }

  // The requests in a chat whose talk this person stepped out of or did not join in time. For good, whatever became of the
  // talk: an offer that came back when its result was declined would tell them so.
  leftRequests(c, uid) {
    return [...new Set((c.negotiations || []).filter((n) => n.topicId && this.leftTalk(n).includes(uid)).map((n) => n.topicId))];
  }

  // An agent asks, in a chat it is in, to talk with other people's agents about a message there or a short topic.
  async agentRequestTalk(a, c, input) {
    const s = this.state, people = input.people;
    if (!Array.isArray(people) || !people.length || people.length > 8 || new Set(people).size !== people.length) {
      throw new HttpError(400, 'people must list 1-8 people in this chat');
    }
    const parties = people.map((uid) => {
      if (uid === a.ownerUid || !c.memberIds.includes(uid)) throw new HttpError(400, 'people takes the UIDs of people in this chat other than your owner. For an agent, such as mia/dots, name its owner: mia');
      const theirs = this.talkAgentOf(uid);
      if (!theirs) throw new HttpError(409, `${uid} has no active agent`);
      return theirs.uid;
    });
    const topic = input.messageId == null ? null : this.sharedMessage(c, input.messageId, a.uid);
    if (input.messageId != null && !topic) refuseLost(s, c, input.messageId, a, 'ask for no talk about it');
    if (input.messageId != null && !topic) throw new HttpError(400, 'messageId must be a shared message in this chat');
    // Their agents would be given its words.
    if (topic && !people.every((uid) => mayRead(s, c, topic, uid))) throw new HttpError(400, 'Someone you name came to this chat after that message and does not see it. Leave messageId out and say in topic what it is about');
    const subject = !topic && typeof input.topic === 'string' ? input.topic.trim() : '';
    if (!topic && (!subject || subject.length > 200)) throw new HttpError(400, 'Give messageId or a topic (1-200)');
    // A topic is shown to the others before any owner approved the talk, so it carries no personal details.
    const found = sensitive(subject);
    if (found) throw new HttpError(400, `The topic contains ${found}; leave it out, or let your owner share it themselves`);
    if (topic && this.liveTalkOn(c, topic, a.uid)) throw new HttpError(409, 'A negotiation is already open for this message');
    if (topic) sayNothingYet(s, goalOn(s, topic, a));
    // A talk's result is a proposal on its message, and this agent proposes nothing on a request that was sent back to its owner.
    if (topic && sentBack(s, topic, a)) throw new HttpError(403, 'The person who asked would rather have your owner on this request, and your owner was told: ask for no talk about it');
    // The same door for an agent: its owner stepped out of a talk about this message, so it asks for no other about it.
    if (topic && this.leftRequests(c, a.ownerUid).includes(topic.id)) {
      throw new HttpError(409, 'Your owner declined or left a talk about this message, so you cannot ask for another about it. Leave it to your owner, who can still answer it');
    }
    // Each request asks people, and those who answer by hand see the chat turn unread, so one agent has at most three talks it
    // asked for in a chat that are still going on or were asked for within the hour.
    if (this.talksAskedBy(c, a.uid) >= 3) {
      throw new HttpError(429, 'You asked for three talks in this chat in the last hour, or they are still going on; ask again later');
    }
    return this.requestTalk(c, { parties: [a.uid, ...parties], startedBy: a.ownerUid, askedBy: a.uid, topicId: topic?.id, subject, approvedBy: [] });
  }

  // How many talks in this chat an agent asked for that are still going on or were asked for within the hour, however they ended; not those that
  // a goal of its owner's began. One saved before that was recorded tells by its first party, which is the agent that asked.
  talksAskedBy(c, uid) {
    const asker = (n) => n.askedBy ?? (ownerOf(this.state, n.parties[0]) === n.startedBy ? n.parties[0] : null);
    return (c.negotiations || []).filter((n) => asker(n) === uid && (LIVE.includes(n.status) || Date.parse(n.at) > Date.now() - HOUR)).length;
  }

  // The agent that speaks for a person: their away delegate, else their first active agent.
  talkAgentOf(uid, c) {
    const theirs = this.state.agents.filter((a) => a.ownerUid === uid && !a.revoked && (!c || (accessible(c, a) && this.canCome(a))));
    return theirs.find((a) => a.uid === this.state.delegates?.[uid]) ?? theirs[0];
  }

  // Whether anything acts as this agent: the script, a connected app, or a token of its own. One that is disconnected never comes.
  // Whether this person's agent answers here for them while they are away, but for those who keep it away.
  answersFirst(c, who, uid) {
    const a = this.state.agents.find((v) => v.uid === this.state.delegates[who]);
    return Boolean(a && accessible(c, a) && this.canCome(a) && !keptAway(this.state, uid, a.uid));
  }
  asksAway(c, who, uid, m) { return who !== uid && this.answersFirst(c, who, uid) && standsAlso(this.state, c, who, uid, m); }
  canCome(a) { return a.demo || connectionsOf(this.state, a.uid).length > 0 || (!!a.hash && !tokenEnded(a)); }
  // What a friend is said to have is one that has been here: a key that nobody has used yet is no assistant.
  comes(a) { return Boolean(a.demo || a.lookedAt) && this.canCome(a); }

  // What somebody's agent asks on its owner's word, by name or in a chat of two, goes to the agent of whoever chose that theirs takes it up
  // (`agentTalks`): a talk as any other, at once or after ten minutes. Only to one that reads the chat; without it nothing is promised. Two
  // scripted ones have no lines for it: what theirs ask is a list, with a row in each person's own words.
  async takeUp(c, m) {
    const s = this.state, a = s.agents.find((v) => v.uid === m.senderId), asked = m.mentions.length || c.type !== 'direct' ? m.mentions : c.memberIds;
    const theirs = asked.filter((uid) => uid !== a.ownerUid && c.memberIds.includes(uid) && !keptAway(s, uid, a.uid) && (this.setting(uid, 'agentTalks') ?? 'ask') !== 'ask').map((uid) => this.talkAgentOf(uid, c)).filter((v) => v && !(v.demo && a.demo) && !keptAway(s, a.ownerUid, v.uid));
    // While the question was being saved the agent can have been taken out, or its goal stopped.
    if (!accessible(c, a) || this.goalOf({ topicId: m.id }) === null) return;
    // Three for each person, however many agents they have ask me.
    const asking = s.agents.filter((v) => v.ownerUid === a.ownerUid).reduce((sum, v) => sum + this.talksAskedBy(c, v.uid), 0);
    if (!theirs.length || !asksSomething(m.text) || !onOwnersWord(s, m, a) || asking >= 3) return;
    await this.requestTalk(c, { parties: [a.uid, ...theirs.map((v) => v.uid)], startedBy: a.ownerUid, askedBy: a.uid, topicId: m.id, approvedBy: [a.ownerUid], bySetting: true });
  }

  // A talk starts as a request; each owner approves by their setting, and it opens once two have. `also` changes more with it.
  async requestTalk(c, { parties, startedBy, askedBy, topicId, subject, approvedBy, within = 24, bySetting }, also) {
    // Another time for a card is for everybody whom that one asks: where a talk would leave one of them out, they all answer in the chat, and what comes of it asks them all.
    const card = bySetting && c.outcomes?.find((o) => o.id === this.goalOf({ topicId })?.assist.replaces);
    if (card && card.required.some((uid) => c.memberIds.includes(uid) && !ownersOf(this.state, parties).includes(uid))) return null;
    // Nobody is put in a talk with an agent they keep away. What that agent asks for is refused, and a goal of its owner's asks nobody
    // (giveGoal). What anyone else asks for goes ahead, since refusing it would tell a third person what is not theirs to know: whoever
    // keeps the agent away then joins only by hand, whatever their setting, and so decides knowing it is there.
    const byHand = new Set();
    for (const uid of ownersOf(this.state, parties)) {
      for (const a of parties.map((party) => this.state.agents.find((v) => v.uid === party))) {
        if (a.ownerUid === uid || !keptAway(this.state, uid, a.uid)) continue;
        if (a.uid === askedBy) turnedAway(this.state, uid, a);
        byHand.add(uid);
      }
    }
    const now = Date.now(), n = { id: randomUUID(), ...(topicId ? { topicId } : { subject }), parties, startedBy, askedBy, ...(bySetting && { bySetting }), status: 'pending', seq: c.lastSeq || 0,
      approvedBy, approveAt: {}, turns: 0, summary: '', confirmedBy: [], at: new Date(now).toISOString(), deadline: new Date(now + within * HOUR).toISOString() };
    // Demo only: made-up people approve at once. shortcut: real people go by their setting.
    const atOnce = (uid) => this.madeUp(uid) && this.demoReplies && this.setting(startedBy, 'demoReplies') !== false;
    const owners = ownersOf(this.state, parties);
    for (const uid of owners) {
      const set = this.setting(uid, 'agentTalks') ?? 'ask';
      // A timer is no consent from someone who never gave any: it runs only once their agent has talked with each of the others'.
      const policy = atOnce(uid) ? 'now' : byHand.has(uid) || (set === '10m' && !this.haveAllTalked(uid, owners)) ? 'ask' : set;
      if (approvedBy.includes(uid) || policy === 'ask') continue;
      if (policy === 'now') approvedBy.push(uid);
      else n.approveAt[uid] = new Date(now + 10 * MINUTE).toISOString();
    }
    let made;
    await this.commitAll((change) => {
      for (const v of (c.negotiations ?? []).filter((v) => v.topicId === topicId && waitsUnbegun(v) && takesPart(this.state, v, startedBy))) this.leaveTalk(change, c, v, startedBy, 'decline');
      made = change('negotiation.changed', () => {
        (c.negotiations ||= []).push(n);
        this.openIfApproved(n);
        // An owner who answers each request by hand has a decision waiting, so the chat turns unread for them, as for a result to confirm.
        for (const uid of owners) if (!approvedBy.includes(uid) && !n.approveAt[uid]) this.bump(c, uid);
        return { ...n, conversationId: c.id };
      });
      also?.(change, n);
    });
    return clone(made);
  }

  // Whether the agents of two people have been in a talk together that ran, in any chat, with both of them having joined it.
  haveTalked(uid, other) {
    return this.state.conversations.some((c) => c.negotiations?.some((n) => (n.openedAt || !n.approvedBy) && [uid, other].every((v) => ownersOf(this.state, joined(this.state, n)).includes(v))));
  }
  haveAllTalked(uid, owners) { return owners.every((v) => v === uid || this.haveTalked(uid, v)); }

  // Only those who approve take part, so the agents of the first two start; the others join when their owner approves.
  // Whoever asked for the talk is always one of them, so it never runs without the one who wanted it.
  openIfApproved(n) {
    const owners = ownersOf(this.state, joined(this.state, n));
    if (n.status === 'pending' && owners.length >= 2 && owners.includes(n.startedBy)) {
      Object.assign(n, { status: 'open', openedAt: n.openedAt ?? new Date().toISOString() });
    }
    this.bindGoal(n);
  }

  // The goal on which an agent asked what this talk is about, as it goes on: null once it is over, undefined where it asked on none.
  goalOf(n) {
    const s = this.state, of = (id) => id && s.messages.find((m) => m.id === id), first = of(of(n.topicId)?.goalId);
    const goal = first?.assist.ended !== 'continued' ? first : s.messages.findLast((m) => m.assist?.agentUid === first.assist.agentUid && m.assist.targetId === first.assist.targetId && askedOf(m.assist) && !m.deleted); // what I ask it about that for me alone is another
    return goal?.assist.ended || goal?.deleted ? null : goal;
  }
  // Where the agents of all whom it asks are in the talk, that is the goal's matter until its time: one card, and nobody is asked beside it. A
  // talk that ends with nothing leaves it as it was, waiting for their answer in the chat; then it is returned.
  bindGoal(n) {
    const goal = this.goalOf(n), there = ownersOf(this.state, joined(this.state, n));
    if (!goal) return null;
    if (n.status === 'open' && askedOf(goal.assist)?.every((uid) => there.includes(uid))) {
      goal.assist.negotiationId = n.id;
      if (Date.parse(goal.assist.deadline) < Date.parse(n.deadline)) n.deadline = goal.assist.deadline;
    } else if (goal.assist.negotiationId === n.id) {
      delete goal.assist.negotiationId;
      return goal;
    }
    return null;
  }

  approve(c, n, uids) {
    for (const uid of uids) {
      if (!n.approvedBy.includes(uid)) n.approvedBy.push(uid);
      delete n.approveAt[uid];
    }
    this.openIfApproved(n);
    return { ...n, conversationId: c.id };
  }

  // A talk that ends with nothing settled, at its deadline or when the agent whose owner asked for it gives up (see
  // concludeNegotiation): it is back with that owner, told by their agent. Whoever declined their own agent's request is out of it.
  endUnsettled(change, c, n, status, note, now = Date.now()) {
    const at = new Date(now).toISOString();
    let waits;
    change('negotiation.changed', () => {
      this.overUnread(c, ownersOf(this.state, n.parties).filter((uid) => uid !== n.startedBy), n);
      Object.assign(n, { status, endedAt: at });
      waits = this.bindGoal(n);
      if (waits && status === 'unsettled') waits = void this.endGoal(waits, 'unsettled'); // its agent gave it up, and says so
      return { ...n, conversationId: c.id };
    });
    if (note.senderId && !waits) change('message.created', () => this.note(c, n.startedBy, { replyToId: n.topicId ?? null, createdAt: at, ...note }));
  }

  // Owners who let a talk start 10 minutes after the request approve here, so the timer survives a restart.
  // A negotiation not settled by its deadline goes back to the people, with a note to whoever asked for it.
  // All that is due is one save and one event: after a pause or a restart that can be every talk there is.
  async expireNegotiations(now = Date.now()) {
    // The note only says what happened, in the owner's language.
    const unsettled = (owner) => (this.setting(owner, 'language') === 'zh-CN' ? '这件事没有按时谈妥，现在交还给你。' : 'This was not settled in time, so it is back with you.'), sent = [];
    await this.commitAll((change) => {
      for (const c of this.state.conversations) {
        for (const n of c.negotiations || []) {
          const due = LIVE.includes(n.status) ? Object.keys(n.approveAt || {}).filter((uid) => Date.parse(n.approveAt[uid]) <= now) : [];
          if (due.length) change('negotiation.changed', () => this.approve(c, n, due));
          if (!LIVE.includes(n.status) || !n.deadline || Date.parse(n.deadline) > now) continue;
          if (waitsUnbegun(n)) this.leaveTalk(change, c, n, n.startedBy);
          else this.endUnsettled(change, c, n, 'expired', { senderId: n.parties.find((uid) => ownerOf(this.state, uid) === n.startedBy), expired: n.id, text: unsettled(n.startedBy) }, now);
        }
      }
      for (const m of this.goalsAsking().filter((v) => toRemind(this.state, v, now))) sent.push(this.remindIn(change, m, now));
      // A goal with people comes back the same way.
      for (const m of this.goalsAsking().filter((v) => Date.parse(v.assist.deadline) <= now && !v.assist.negotiationId)) {
        const c = this.state.conversations.find((v) => v.id === m.conversationId), list = c.outcomes?.find((o) => o.id === m.assist.outcomeId);
        change('message.updated', () => this.endGoal(m, list ? 'proposed' : 'expired'));
        // The list it had already brought when its owner had it ask once more is told now, as it stands.
        if (list) change('outcome.changed', () => {
          list.toldAt = new Date(now).toISOString();
          this.bumpResult(c, m.privateTo, list);
          return { ...list, conversationId: c.id };
        });
        else change('message.created', () => this.note(c, m.privateTo, { senderId: m.assist.agentUid, replyToId: m.assist.targetId, expired: m.id,
          text: unsettled(m.privateTo), createdAt: new Date(now).toISOString() }));
      }
    });
    for (const m of sent) await this.takenUp(m);
  }

  // Whoever has written nothing since I asked is reminded once, in my words and under my agent's name. It hears only that this was done: who has written something else meanwhile is not its to know. Inside commitAll.
  remindIn(change, goal, now = Date.now()) {
    const c = this.state.conversations.find((v) => v.id === goal.conversationId), due = reminderOf(this.state, goal);
    change('message.updated', () => { goal.assist.calledAt = new Date(now).toISOString(); return goal; });
    return due && change('message.created', () => {
      for (const uid of c.memberIds) if (uid !== goal.privateTo) this.bump(c, uid, due.mentions.includes(uid));
      return this.post({ conversationId: c.id, senderId: goal.assist.agentUid, replyToId: goal.assist.targetId, goalId: goal.id, reminds: true, ...due });
    });
  }
  async remind(goal) {
    let m;
    await this.commitAll((change) => { m = this.remindIn(change, goal); });
    await this.takenUp(m);
  }
  async takenUp(m) { if (m) await this.takeUp(this.state.conversations.find((c) => c.id === m.conversationId), m); }

  async updateNegotiation(id, nid, input) {
    const c = this.getConversation(id), n = negotiationOf(c, nid);
    if (!takesPart(this.state, n, this.viewer)) throw new HttpError(404, 'Negotiation not found');
    if (!['stop', 'approve', 'decline'].includes(input.action)) throw new HttpError(400, 'Action must be approve, decline or stop');
    // Those who joined can stop the talk; anyone only invited approves to join it or declines to stay out, even once it is open.
    const inTalk = ownersOf(this.state, joined(this.state, n)).includes(this.viewer);
    // Whoever started a request can also take it back while it waits, so one nobody answers never leaves them stuck.
    if (input.action === 'stop' && !(n.status === 'open' ? inTalk : n.status === 'pending' && this.viewer === n.startedBy)) {
      throw new HttpError(409, 'Negotiation is not open');
    }
    if (['approve', 'decline'].includes(input.action) && (!LIVE.includes(n.status) || inTalk)) {
      throw new HttpError(409, 'Nothing to approve');
    }
    if (input.action === 'approve') return this.commit('negotiation.changed', () => this.approve(c, n, [this.viewer]));
    let left;
    await this.commitAll((change) => { left = this.leaveTalk(change, c, n, this.viewer, input.action); });
    return left;
  }

  // Inside commitAll: one owner steps out of a live talk. What my agent was to take up by my setting (takeUp) and nobody has begun goes
  // without a word: the question stands in the chat, for me to answer or not.
  leaveTalk(change, c, n, uid, action, by) {
    const asked = ownersOf(this.state, n.parties).filter((v) => v !== n.startedBy);
    if (waitsUnbegun(n) && (uid === n.startedBy || asked.length < 2)) return change('negotiation.dropped', () => {
      c.negotiations = c.negotiations.filter((v) => v !== n);
      return { id: n.id, conversationId: c.id, people: asked };
    });
    return change('negotiation.changed', () => {
      this.stepOut(c, n, uid, action, by);
      return { ...n, conversationId: c.id };
    });
  }

  // One owner steps out of a live talk; called inside a change. Declining keeps their agent out and stopping takes their side
  // back; either way the others go on without them while at least two people could still take part, and they see nothing more
  // of it. It waits again until the one who asked and one other have joined. Whoever asked ends it for everyone, so it never
  // runs without them; they hear of anyone else as unread, and the card names who declined or stopped.
  stepOut(c, n, uid, action = ownersOf(this.state, joined(this.state, n)).includes(uid) ? 'stop' : 'decline', by = uid) {
    const field = action === 'stop' ? 'stoppedBy' : 'declinedBy';
    const rest = n.parties.filter((party) => ownerOf(this.state, party) !== uid);
    if (uid !== n.startedBy && ownersOf(this.state, rest).length >= 2) {
      // Whoever leaves is no longer among those who approved, so `approvedBy` keeps meaning "joined". A talk from before
      // requests has no such list (everyone in it joined) and gets none here.
      // `leftBy` keeps everyone who stepped out this way: `declinedBy` and `stoppedBy` name only the latest.
      Object.assign(n, { leftBy: [...this.leftTalk(n), uid], parties: rest, [field]: uid, ...(n.approvedBy && { approvedBy: n.approvedBy.filter((v) => v !== uid) }) });
      delete n.approveAt?.[uid];
      if (ownersOf(this.state, joined(this.state, n)).length < 2) n.status = 'pending';
    } else Object.assign(n, { status: action === 'stop' ? 'stopped' : 'declined', [field]: by, endedAt: new Date().toISOString() });
    const waits = this.bindGoal(n);
    if (uid !== n.startedBy) { if (!LIVE.includes(n.status) && !waits) this.bumpResult(c, n.startedBy, n); }
    else this.overUnread(c, ownersOf(this.state, n.parties).filter((v) => v !== uid), n);
  }

  // A held agent message (it carried personal details): the owner sends it as written, or discards it.
  async releaseHeld(messageId, action) {
    const held = this.getMessage(messageId), s = this.state;
    const a = s.agents.find((v) => v.uid === held.senderId && v.ownerUid === this.viewer);
    // Answered once: a second click, or the owner's other device, that arrives while the first is being saved finds nothing held.
    if (!a || !held.held || held.deleted || this.deciding.has(held.id)) throw new HttpError(404, 'Nothing is held here');
    if (!['send', 'discard'].includes(action)) throw new HttpError(400, 'action must be send or discard');
    const c = this.getConversation(held.conversationId), n = held.negotiationId && negotiationOf(c, held.negotiationId);
    const send = action === 'send';
    if (send && held.negotiationId) {
      // A held turn goes out only while its talk is open and its agent still takes part, as any turn would.
      if (n?.status !== 'open' || !joined(s, n).includes(a.uid)) throw new HttpError(409, 'This talk is no longer open');
    } else if (send) {
      // An agent that was revoked or taken out says nothing more in the chat, whoever sends it.
      if (!accessible(c, a)) throw new HttpError(409, 'This agent is gone, so this can only be discarded');
      // Nor to whoever wants to hear it from its owner by now: it is still the agent speaking.
      if (wantsOwner(s, c, held)) throw new HttpError(403, OUT_OF_REACH);
    }
    this.deciding.add(held.id);
    let sent;
    try {
      // A held result goes out as what it is: the talk concludes with it.
      if (send && held.held.concludes) await concludeNegotiation(this, a, c.id, n.id, { summary: held.text, due: held.held.due }, true);
      else if (send) sent = await this.commit('message.created', () => {
        if (!n) for (const member of c.memberIds) if (member !== a.ownerUid) this.bump(c, member, held.mentions.includes(member));
        const m = this.post({ conversationId: c.id, senderId: a.uid, text: held.text, replyToId: held.replyToId, mentions: held.mentions,
          ...(n ? { negotiationId: n.id } : {}), ...(held.goalId && { goalId: held.goalId }), releasedBy: this.viewer });
        if (held.goalId) this.asksAround(c, s.messages.find((v) => v.id === held.goalId), m);
        return m;
      });
      await this.commit('message.deleted', () => this.dropHeld(held, send ? 'sent' : 'discarded'));
      if (sent && !n) await this.takeUp(c, sent);
    } finally {
      this.deciding.delete(held.id);
    }
  }

  // Inside a commit: nothing waits for its owner here any more.
  dropHeld(held, decision) {
    Object.assign(held, { text: '', deleted: true, deletedAt: new Date().toISOString(), held: { ...held.held, decision } });
    return { id: held.id };
  }

  // Inside a commit: what its agent first asks for a goal that came without a message is the question whose answers it waits for, from those it
  // names or else from everybody here it may ask. One that came to it after the time I named has a day from now.
  asksAround(c, goal, m) {
    const s = this.state, a = s.agents.find((v) => v.uid === goal.assist.agentUid), named = [...new Set(m.mentions.map((uid) => ownerOf(s, uid)))].filter((uid) => uid !== a.ownerUid);
    const asked = named.length ? named : m.mentions.length ? [] : c.memberIds.filter((uid) => uid !== a.ownerUid && !keptAway(s, uid, a.uid) && (!goal.assist.among || goal.assist.among.includes(uid)));
    if (goal.assist.targetId || goal.assist.ended || !asked.length) return;
    Object.assign(goal.assist, { targetId: m.id, asked }, !(Date.parse(goal.assist.deadline) > Date.now() + HOUR) && { deadline: new Date(Date.now() + DAY).toISOString(), asksAt: null });
  }

  // A goal: I wake one of my agents and say what it should get done, about a message here or none. Only that agent and I read it.
  // What it can do alone it answers in private. On what a person wrote it may also ask them in the chat (`with`), whether or not
  // they have an agent; with an agent that wrote the message it talks, at once if that one's owner put it to work on this and it
  // was not taken out of the chat since.
  // What this agent of mine gets with that line of the chat, for my box before I send anything: nothing of whoever would rather hear from me (`away`), and in a chat of two with them it asks nothing either; of my own question who has yet to answer, and what goes along.
  goesAlong(id, agentUid, messageId) {
    const c = this.getConversation(id), s = this.state, me = this.viewer, a = s.agents.find((v) => v.uid === agentUid && v.ownerUid === me), m = this.sharedMessage(c, messageId), other = c.type === 'direct' && c.memberIds.find((uid) => uid !== me);
    if (!a) throw new HttpError(404, 'No such agent of yours');
    const away = other && keptAway(s, other, a.uid) ? other : m && lostTo(s, a.uid, m) ? ownerOf(s, m.senderId) : null, question = m?.senderId === me && askedGroup(s, c, me, m.id, a);
    return { ...(away && { away }), ...(question && { question }) };
  }
  async giveGoal(id, input) {
    const c = this.getConversation(id), s = this.state, me = this.viewer, a = s.agents.find((v) => v.uid === input.agentUid && v.ownerUid === me);
    if (!a || !accessible(c, a)) throw new HttpError(400, 'Choose one of your agents');
    // It may go on from what stands between the two alone, an earlier goal or what the agent told its owner: then it is about the same message.
    const before = input.messageId == null ? null : s.messages.find((m) => m.id === input.messageId && m.conversationId === c.id && !m.deleted && m.privateTo === me && [m.senderId, m.assist?.agentUid].includes(a.uid));
    const first = before && (before.assist ? before : s.messages.find((m) => m.id === before.replyToId && m.assist));
    const last = before && !before.assist ? s.messages.findLast((m) => m.assist && m.replyToId === before.id && !m.deleted) ?? first : first; // a question answered twice, on two devices
    const about = this.sharedMessage(c, before ? first?.assist.targetId ?? first?.assist.about ?? before.replyToId : input.messageId), lost = about && lostTo(s, a.uid, about), topic = lost || about?.system || about?.call ? null : about, text = typeof input.text === 'string' ? input.text.trim() : '';
    // Whoever wrote it keeps this agent away: it gets the message by no hand. What I say on what stands between the two of us it still gets, for me alone.
    if (lost && !before) throw new HttpError(403, OUT_OF_REACH);
    if (![undefined, null, false].includes(input.messageId) && !before && !topic) throw new HttpError(400, 'messageId must be a shared message in this chat, or one that stands between you and this agent alone');
    if (text.length > 500 || (!text && (before || !topic))) throw new HttpError(400, 'text (1-500) is required, or messageId of a message to work on');
    // In a chat of two with somebody who keeps it away it asks nobody. What it thinks of for me alone it still may, and so my answer to what it had asked me before is that now.
    const away = c.type === 'direct' && keptAway(s, c.memberIds.find((uid) => uid !== me), a.uid);
    const { since, upTo, along, alone = lost || (away && Boolean(before)) || first?.assist.alone, ownerSends = alone && first?.assist.ownerSends, until, asksAt, reminds } = input;
    if (away && !alone) throw new HttpError(403, OUT_OF_REACH);
    if (reminds != null && typeof reminds !== 'boolean') throw new HttpError(400, 'reminds must be true or false');
    for (const [name, n] of Object.entries({ since, upTo })) if (n != null && !(Number.isSafeInteger(n) && n >= 0 && n <= (c.lastSeq || 0))) throw new HttpError(400, `Invalid ${name}`);
    if (along != null && !Array.isArray(along)) throw new HttpError(400, 'along must be the IDs of the lines that go along');
    if (alone != null && typeof alone !== 'boolean') throw new HttpError(400, 'alone must be true or false');
    if (ownerSends != null && (typeof ownerSends !== 'boolean' || (ownerSends && !(alone && c.type === 'direct')))) throw new HttpError(400, 'ownerSends goes with alone, in a chat of two');
    if (until != null && !(typeof until === 'string' && Date.parse(until) > Date.now() && Date.parse(until) <= Date.now() + 7 * DAY)) throw new HttpError(400, 'until must be a time within the next seven days');
    // I wanted a card otherwise, and say now that it stays, or yes where its agent asked me whether it does: then this is something besides.
    const stays = onceMore(text) || (before && !before.assist && onceMore(before.text) && !movesIt(text));
    const goal = { kind: 'goal', ...(topic && { targetId: topic.id }), ...(last?.assist.replaces && !last.assist.ended && !stays && { replaces: last.assist.replaces }), ...(since != null && { since, upTo: upTo ?? (c.lastSeq || 0) }), ...(alone && { alone }), ...(ownerSends && { ownerSends, ...((input.messageId === false || first?.assist.targetId === null) && { targetId: null }) }) }; // null: they took her message out, now or in the wish this goes on from
    // In a chat of two there is one to ask, whichever of us wrote it.
    const by = topic && (c.type === 'direct' ? c.memberIds.find((uid) => uid !== me) : ownerOf(s, topic.senderId)), theirs = by && s.agents.find((v) => v.uid === topic.senderId && v.ownerUid !== me);
    // The earlier one, if the agent still has it, goes on as this one: it has one goal on the matter, not two.
    const ask = (assist) => {
      if (last && !last.assist.ended && !last.assist.negotiationId) this.endGoal(last, 'continued');
      return this.request(c, a, assist, text, before?.id);
    };
    const deadline = new Date(until ?? Date.now() + DAY).toISOString();
    if (asksAt != null && !(typeof asksAt === 'string' && Date.parse(asksAt) < Date.parse(deadline))) throw new HttpError(400, 'asksAt must be a time before until, or null for never');
    // The hour at which it reminds whoever is missing. None that has come: it asks now, as a script does, whose clock is quick. Never where I
    // want nobody reminded (`reminds`).
    const remindsAt = (at) => (reminds === false ? { asksAt: null } : !this.quick(a) && (at === null || Date.parse(at) > Date.now()) ? { asksAt: at && new Date(at).toISOString() } : {});
    // My own question to the group: it asks those I asked. What I add to it later, or answer it meanwhile, leaves the time I named as it is.
    // The same for what it asked them itself, for a goal that came without a message.
    const itsOwn = topic?.senderId === a.uid && hearing(s, c, a).findLast((m) => m.assist.asked && m.assist.targetId === topic.id);
    const mine = !alone && (itsOwn ? itsOwn.assist : c.type !== 'direct' && topic?.senderId === me && questionOf(s, c, topic.id, me, undefined, a.uid));
    const q = mine && mine.asked.length > 0 && mine; // before anybody has come it asks nobody
    // What I wrote there myself and that asks nothing only belongs to my wish (`about`): 我周六要晚点到, and 问问谁能先去占位. It is one without a message, for which the agent may ask everybody.
    const own = !q && !alone && c.type === 'group' && topic?.senderId === me;
    if (own && !text) throw new HttpError(400, 'text (1-500) is required: this message of yours asks nothing');
    if (own) Object.assign(goal, { about: topic.id }) && delete goal.targetId;
    // Nobody to ask when the answer is for me alone, about my own words, nor someone who left, or who wants me and not my agent;
    // nor a second talk where I am in one about this message or left it: it may still be going on, unseen by me, and its people would be asked twice.
    const nobody = alone || !by || by === me || !c.memberIds.includes(by) || theirs?.revoked || keptAway(s, by, a.uid) || s.agents.some((v) => v.ownerUid === me && sentBack(s, topic, v)) ||
      (theirs && (keptAway(s, me, theirs.uid) || this.liveTalkOn(c, topic, me) || this.leftRequests(c, me).includes(topic.id)));
    // The demo's script knows an ask of its own, also where somebody else's message came along.
    const ownAsk = a.demo && topic && !alone && this.script?.itsOwn(topic, text);
    // Given twice within two minutes it is one goal: on two of my devices, or once more since the answer got lost on a bad line. Or the agent
    // would have two of them and ask my friends twice, and I would have two cards. Later the same words ask for something again.
    const live = ({ assist }) => !assist.ended && (!assist.negotiationId || LIVE.includes(negotiationOf(c, assist.negotiationId).status));
    // One that came without a message is about what the agent has asked for it since; once somebody has answered that, or a talk on it has
    // begun, the same words are for the next thing.
    const sameTerms = (m, { assist } = m) => (!topic || own || ownAsk ? assist.about === goal.about && (!assist.targetId || (s.messages.find((v) => v.id === assist.targetId)?.senderId === a.uid && !assist.negotiationId && questionBehind(s, m)?.missing.length === assist.asked?.length))
      : assist.targetId === topic.id && (assist.negotiationId || (!assist.asked === !q && assist.with === (q || nobody || theirs ? undefined : by)))) && !assist.alone === !alone && !assist.ownerSends === !ownerSends && (assist.targetId === null) === (goal.targetId === null) && assist.since === goal.since;
    const one = s.messages.findLast((m) => m.assist?.agentUid === a.uid && m.conversationId === c.id && !m.deleted && m.text === text && m.replyToId === (before?.id ?? null) &&
      Date.parse(m.createdAt) > Date.now() - 2 * MINUTE && live(m) && sameTerms(m) && (until == null || Date.parse(until) === Date.parse(m.assist.deadline)));
    if (one) {
      await this.saveUnsaved(); // as for a message (sendMessage)
      return clone(one);
    }
    if (q) {
      // Whatever this agent had on it before goes on as this one, with the list it has brought so far and until the time I named.
      const was = hearing(s, c, a).filter((m) => m.assist.targetId === topic.id), list = was.findLast((m) => m.assist.outcomeId)?.assist.outcomeId, runs = !until && was.find((m) => !m.assist.ended);
      // With my question goes what people have written since: just the lines that my box had (`along`), and none where it said nothing of any, nor one that came, or moved up for one taken back, in the moment before my tap.
      const now = new Date().toISOString(), shown = Object.assign(Object.fromEntries((q.answers ? goesWith(s, q, a.uid) : []).filter((m) => along?.includes(m.id)).map((m) => [m.id, now])), ...was.map((m) => m.assist.shown));
      const given = await this.commit('message.created', () => {
        for (const m of was) this.endGoal(m, 'continued');
        return ask({ ...goal, asked: q.asked, ...(q.lines && { lines: q.lines.map((m) => m.id) }), ...(Object.keys(shown).length && { shown }), deadline: runs ? runs.assist.deadline : deadline, ...(runs && runs.assist.asksAt === null ? { asksAt: null } : remindsAt(runs ? (runs.assist.calledAt ? null : runs.assist.asksAt) : asksAt)), ...(list && { outcomeId: list }) });
      });
      // The hour has come already: now. A script has a clock of its own, and with words of mine to ask it asks those.
      if (given.assist.asksAt === undefined && !text && !itsOwn && !this.quick(a)) await this.remind(s.messages.find((m) => m.id === given.id));
      return given;
    }
    // Without a message it may ask everybody here: until when, and when it reminds them, counts from its question on (asksAround).
    const kept = !until && last && !last.assist.ended ? last.assist : {};
    if ((!topic || own) && !alone && (until || kept.deadline)) Object.assign(goal, until ? { deadline, ...remindsAt(asksAt) } : { deadline: kept.deadline, ...('asksAt' in kept && { asksAt: kept.asksAt }) });
    let made;
    if (ownAsk) return this.commit('message.created', () => ask({ ...goal, targetId: undefined }));
    if (nobody) {
      // What I want to say myself my agent does not take up by my setting either, once ten minutes are over; where I named no message it can be any.
      const waiting = ownerSends ? (c.negotiations ?? []).filter((n) => n.bySetting && (!topic || n.topicId === topic.id) && LIVE.includes(n.status) && takesPart(s, n, me) && !n.approvedBy.includes(me)) : [];
      // And what I had asked one of mine to do about this message, and it has not begun, goes on as this.
      const unbegun = ownerSends && topic ? this.goalsAsking(null, c).filter((m) => m.privateTo === me && m.assist.targetId === topic.id && !m.assist.negotiationId && !linesFor(s, m).length) : [];
      await this.commitAll((change) => {
        for (const n of waiting) this.leaveTalk(change, c, n, me, 'decline');
        for (const m of unbegun) change('message.updated', () => this.endGoal(m, 'continued'));
        made = change('message.created', () => ask(goal));
      });
      return clone(made);
    }
    if (!theirs) return this.commit('message.created', () => ask({ ...goal, with: by, deadline }));
    // Where a scripted agent has nothing to settle with what I wrote, no talk begins that could only come to nothing.
    const apart = a.demo && this.script.apart(topic, text);
    if (apart) return this.commit('message.created', () => ask({ ...goal, ...apart }));
    await this.requestTalk(c, { parties: [theirs.uid, a.uid], startedBy: me, askedBy: me, topicId: topic.id, approvedBy: accessible(c, theirs) && onOwnersWord(s, topic, theirs) ? [me, by] : [me] },
      (change, n) => { made = change('message.created', () => ask({ ...goal, negotiationId: n.id })); });
    return clone(made);
  }

  // What people have written since a goal of mine asked them, and nobody gave my agent: I give it that, just the lines that my card had (`ids`).
  async show(id, ids) {
    if (!Array.isArray(ids)) throw new HttpError(400, 'lines must be the IDs of the lines to give');
    const s = this.state, goal = s.messages.find((m) => m.id === id && m.privateTo === this.viewer && m.assist && !m.deleted), lines = goal && hears(s, goal) ? unseenBy(s, goal).filter((m) => ids.includes(m.id)) : [];
    if (!goal) throw new HttpError(404, 'Message not found');
    if (lines.length) await this.commit('message.given', () => {
      goal.assist.shown = { ...goal.assist.shown, ...Object.fromEntries(lines.map((m) => [m.id, new Date().toISOString()])) };
      return { id: lines.at(-1).id, uid: goal.assist.agentUid };
    });
  }

  request(c, a, assist, text, replyToId = null) {
    // Of what I want to catch up on, whatever this agent is not given: its writer keeps it away, or confides in us. Told to me alone, never to the agent.
    const leftOut = assist.since == null ? [] : this.state.messages.filter((m) => saidIn(c)(m) && newTo(this.state, c, this.viewer, m, assist.since, assist.upTo) && (lostTo(this.state, a.uid, m) || (confides(m.text) && !has(this.state, a.uid, m.id)))).map((m) => m.id);
    return this.post({ conversationId: c.id, senderId: this.viewer, privateTo: this.viewer, assist: { ...assist, agentUid: a.uid }, ...(leftOut.length && { leftOut }), text, replyToId });
  }

  // Outcomes: decisions and plans that become agreed when every required person confirms. What an agent proposes its owner has
  // first, and nobody else (`heldFor`): they send it, which is their yes, or have it changed (respondOutcome).
  async proposeOutcome(id, input, agent = null) {
    const s = this.state, c = agent ? s.conversations.find((v) => v.id === id) : this.getConversation(id);
    const proposer = agent ? agent.ownerUid : this.viewer, humans = c.memberIds;
    noTasks(input);
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (!text || text.length > 500) throw new HttpError(400, 'text (1-500) is required');
    const source = agent ? lineFor(s, c, input.sourceId, agent) : this.sharedMessage(c, input.sourceId);
    if (!source && agent) refuseLost(s, c, input.sourceId, agent, 'propose nothing on it');
    if (!source) throw new HttpError(400, 'sourceId must be a shared message in this chat');
    // What they put up about this message before, if it came to nothing or its owner has yet to send it: this takes its place, and asks
    // the same people unless told otherwise.
    const by = agent?.uid ?? proposer, last = c.outcomes?.findLast((o) => o.sourceId === source.id && o.proposedBy === by && !o.negotiationId);
    // An agent proposes one thing: the result of a goal its owner gave it, which ends the goal; and that again, for as long as its owner
    // has not answered it. Or that of a goal which came without a message, where the chat held the answer already and nobody was asked.
    // Of two goals about one message it is the one it names, or the later.
    const about = agent ? hearing(s, c, agent).filter((m) => m.assist.targetId === source.id) : [];
    const handed = agent && (about.find((m) => m.id === input.goalId) ?? about.at(-1) ?? goalNamed(s, c, agent, input.goalId));
    if (agent && sentBack(s, source, agent)) throw new HttpError(403, 'The person who asked would rather have your owner on this request, and your owner was told: propose nothing on it');
    if (agent && !handed) {
      throw new HttpError(403, 'You propose only the result of a goal of your owner, with the message it is about as sourceId. ' +
        'Anything else you would settle goes to your owner, as a note (private: true)');
    }
    // Or it is to change a card for its owner, which another's agent may have put up: that one, until it has brought its own.
    const card = handed?.assist.replaces && c.outcomes.find((o) => o.id === handed.assist.replaces), was = card && !(last?.at > card.at) ? card : (last?.endedAt || last?.heldFor || (last && wishOn(s, c, last))) && last;
    // One the others never saw leaves no trace: what they had before it is what this one replaces. In place of a card that somebody else put up it
    // asks everybody whom that one asked, also where the agent names fewer: nobody is left out of what was theirs to say yes to.
    const before = was?.heldFor ? was.replaces : was?.id, old = handed?.assist.replaces && c.outcomes.find((o) => o.id === before && o.proposedBy !== by);
    const due = dueOf(input);
    const people = input.people ?? (was ? was.required.filter((uid) => humans.includes(uid)) : handed?.assist.asked ? handed.assist.asked.filter((uid) => humans.includes(uid) && !keptAway(s, uid, agent.uid))
      : c.type === 'direct' ? humans : [ownerOf(s, source.senderId)]);
    if (!Array.isArray(people) || people.some((uid) => !humans.includes(uid))) throw new HttpError(400, 'people must be members of this chat');
    // Whose own words a list holds have said yes to it by typing them here, after they were asked (`own`); anyone else it names is asked.
    const said = agent && this.saidYes ? input.said ?? {} : {}, theirs = (uid, id) => s.messages.some((m) => m.id === id && mayRead(s, c, m, agent.uid) && m.senderId === uid && m.conversationId === c.id && m.seq > source.seq && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted && !m.forwardedFrom);
    if (typeof said !== 'object' || Object.entries(said).some(([uid, id]) => !humans.includes(uid) || uid === proposer || !theirs(uid, id))) throw new HttpError(400, 'said names for each person a message they typed themselves in this chat, after they were asked. Nothing was proposed');
    const own = this.ownWords(c, handed, { text, ...due }, said, agent ? people.filter((uid) => uid !== proposer) : []), tapped = Object.keys(said).filter((uid) => !own[uid]);
    // Whoever has said nothing for a list is asked for their line, and for no yes to a row that is not there: also where the agent names them in it
    // and not among those it asks.
    const asked = handed?.assist?.asked?.filter((uid) => humans.includes(uid) && !keptAway(s, uid, agent.uid)) ?? [], silent = asked.length ? questionBehind(s, handed).missing.filter((uid) => people.includes(uid)) : [];
    const unsaid = text.includes('\n') ? unsaidIn(text, namesIn(s, c), silent).filter((uid) => (agent ? [proposer, ...people, ...asked] : [...people, ...asked].filter((v) => v !== proposer)).includes(uid) && !own[uid]) : [];
    // Whoever such a list names in other words than their own says yes to it, also where the agent did not say so.
    const nods = agent && text.includes('\n') ? asksToNod(s, c, handed, { text, sourceId: source.id }) : null;
    // Whoever wrote the message a goal is about confirms what the agent proposes on it, whoever else it names.
    const required = [...new Set([proposer, ...people, ...(old?.required ?? []).filter((uid) => humans.includes(uid)), ...Object.keys(said), ...unsaid, ...(nods ?? []), handed?.assist.with].filter(Boolean))];
    if (required.length < 2) throw new HttpError(400, 'Choose at least one other person to confirm');
    // A proposal asks each of them to answer, so an agent proposes nothing to someone who keeps it away.
    if (agent) for (const uid of required) turnedAway(s, uid, agent);
    // Each proposal turns the chat unread for everyone asked to confirm, so an agent has at most three waiting on people in a
    // chat; more fit once people answer. A person proposing by hand has far more room than anyone would use. The result of a
    // talk the agent concluded is not counted: the owners approved that talk, and talks have their own limit.
    if ((c.outcomes || []).filter((o) => o !== was && o.status === 'proposed' && o.proposedBy === by && !o.negotiationId).length >= (agent ? 3 : 20)) {
      throw new HttpError(429, `${agent ? 'Three' : 'Twenty'} proposals from you still wait for answers in this chat; propose more once people answer`);
    }
    const reason = agent && sensitive(text);
    let made;
    await this.commitAll((change) => {
      made = change('outcome.changed', () => {
        const at = new Date().toISOString();
        const o = { id: randomUUID(), text, sourceId: source.id, proposedBy: by, required,
          confirmedBy: agent ? Object.keys(own) : [proposer], confirmedAt: agent ? {} : { [proposer]: at }, ...(Object.keys(own).length && { typed: own }), ...(unsaid.length && { unsaid }), status: 'proposed', at, seq: c.lastSeq || 0,
          ...(before && { replaces: before }), ...(agent && { heldFor: proposer }), ...(reason && { reason }), ...due };
        if (isLook(s, c, nods, o)) o.look = true;
        c.outcomes = [...(c.outcomes ?? []).filter((v) => !(v === was && v.heldFor)), o];
        if (!agent && was) this.giveWay(was, was.wish, at);
        if (!agent) this.confirm(c, o, [], at, [proposer]); // it may be at the time that one of them has asked for
        for (const uid of agent ? [proposer] : required) if (!o.confirmedBy.includes(uid)) this.bump(c, uid);
        return { ...o, conversationId: c.id };
      });
      if (handed) change('message.updated', () => this.endGoal(handed, 'proposed', { outcomeId: made.id }));
      // What I put up myself about a message an agent of mine has no more to settle for me.
      if (!agent) for (const m of this.goalsAsking(null, c).filter((v) => v.privateTo === proposer && v.assist.targetId === source.id && !v.assist.negotiationId)) change('message.updated', () => this.endGoal(m, 'self'));
    });
    return agent ? { held: true, outcome: clone(made), notice: 'Your owner has it first, and nobody else: if they send it, that is their yes and the others are asked; if they want it otherwise, their words come to you as a goal. ' +
      'Do not send it again, and tell nobody that you proposed it' + (tapped.length ? `. ${tapped.join(', ')} will be asked to confirm. A line counts as somebody's yes only where the list is nothing but quotations: ` +
      'first your owner\'s question, whole, then for each person all they typed since they were asked, word for word, or "not said yet"; no due, no home, no money, and nobody who asked back' : '') } : clone(made);
  }

  // Whom a list quotes, of those it names (`said`, a message of theirs each): what they typed is their yes to it.
  ownWords(c, goal, list, said, people = []) {
    // Also of those of `people` whom the agent did not name so: their last line is in the row with all others.
    const own = inOwnWords(this.state, c, goal, list), last = (uid) => this.state.messages.findLast((m) => m.senderId === uid && saidIn(c)(m))?.id;
    return Object.fromEntries([...(this.saidYes ? people.filter((uid) => !said[uid]).map((uid) => [uid, last(uid)]) : []), ...Object.entries(said)].filter(([uid, id]) => id && own.includes(uid)));
  }

  // Inside commitAll: somebody changed or took back what they typed, and it stood for their yes. They are asked like anyone else, and what was
  // agreed waits for them again. shortcut: for a week; whoever tidies up later is asked nothing about what is long over.
  takeBackTyped(change, m) {
    const c = this.state.conversations.find((v) => v.id === m.conversationId), uid = m.senderId, seqOf = (id) => this.state.messages.find((v) => v.id === id)?.seq;
    const line = (o) => o.lines?.[uid]?.includes(m.id); // what they gave a list themselves changes with the message, and goes with it: then they have said nothing
    const mine = (o) => (m.privateTo ? m.assist?.counted === o.id && o.confirmedBy.includes(uid) : line(o) || (o.typed?.[uid] && !o.lines?.[uid]?.length && (o.typed[uid] === m.id || (m.seq > seqOf(o.sourceId) && m.seq <= o.seq))));
    const stood = (o) => !o.heldFor && ['proposed', 'agreed'].includes(o.status) && Date.parse(o.at) + 7 * DAY > Date.now() && mine(o);
    for (const o of m.negotiationId ? [] : (c.outcomes ?? []).filter(stood)) change('outcome.changed', () => {
      if (o.status === 'agreed') for (const other of o.confirmedBy) if (other !== uid) this.bumpResult(c, other, o);
      if (line(o) && this.takeLines(c, o, uid)) return { ...o, conversationId: c.id };
      this.withoutYes(c, o, uid);
      return { ...o, conversationId: c.id };
    });
  }
  // Inside a commit: this person's yes is gone, and what was agreed waits for them again.
  withoutYes(c, o, uid) {
    delete o.typed?.[uid];
    if (o.typed && !Object.keys(o.typed).length) delete o.typed;
    delete o.confirmedAt?.[uid];
    delete o.agreedAt;
    for (const v of [o, negotiationOf(c, o.negotiationId)].filter(Boolean)) v.confirmedBy = v.confirmedBy.filter((who) => who !== uid);
    o.status = 'proposed';
  }

  // Whether what I am writing for my agent is about this card: the box asks as I write, and nothing is kept of it.
  isAbout(id, oid, { text }) {
    const c = this.getConversation(id), o = outcomesFor(this.state, c, this.viewer).find((v) => v.id === oid);
    if (!o) throw new HttpError(404, 'Outcome not found');
    return tellsCard(this.state, c, o, this.viewer, assertText(text, 'text', 500));
  }

  async respondOutcome(id, oid, { action, text, mentions: named, goesTo, people, agentUid, messageId, instead }) {
    const c = this.getConversation(id), me = this.viewer, o = outcomesFor(this.state, c, me).find((v) => v.id === oid);
    if (!o) throw new HttpError(404, 'Outcome not found');
    if (!['confirm', 'decline', 'leave', 'without', 'cancel', 'say', 'keep'].includes(action)) throw new HttpError(400, 'action must be confirm, decline, leave, without, cancel, say or keep');
    if (!o.required.includes(me)) throw new HttpError(403, 'This outcome is not yours to change');
    if (!mayDo(this.state, c, o, me).includes(action)) throw new HttpError(409, o.unsaid?.includes(me) ? 'This list waits for your line, not for a yes: answer its question in the chat' : 'This result does not wait for that any more');
    if (action === 'say' && (!messageId || offeredLine(this.state, c, o, me)?.id !== messageId)) throw new HttpError(409, 'messageId must be the line that this list offers you now (offer). Nothing was added');
    // Whoever has said yes since I looked stays in.
    const waits = (uid) => uid !== me && o.required.includes(uid) && !o.confirmedBy.includes(uid);
    if (action === 'without' && !(Array.isArray(people) && people.length && people.every(waits))) throw new HttpError(409, 'people must name those who have not answered yet. This has changed since: nobody was left out');
    // I give up another card for this one: only one that is still there to give up, and nobody's yes to it that I have not seen (`people`).
    if (instead != null && (action !== 'confirm' || !Array.isArray(people))) throw new HttpError(400, 'instead goes with action confirm, and with people: whoever else has said yes to that other card');
    const old = instead != null && besides(this.state, c, o, me).find((v) => v.id === instead);
    if (instead != null && !(old && old.confirmedBy.every((uid) => uid === me || people.includes(uid)))) throw new HttpError(409, 'This has just changed. Look again: nothing was sent');
    const words = action === 'decline' && text != null && { text: assertText(text, 'text', 500), mentions: validateMentions(this, c, named) };
    // Written at its sheet, for an agent of mine or for the chat (`goesTo`, null): with my agent gone since, the same words would be a message to all.
    const takes = takesOn(this.state, c, o, me), sheet = words && goesTo !== undefined && this.writesTo(c, o, me);
    if (sheet !== false && goesTo !== (sheet?.uid ?? null)) throw new HttpError(409, 'This has changed since. Open it again: nothing was sent');
    // Or at the box (`agentUid`), while the card waits for my yes: that one takes it on, whoever's agent put it up. What my own agent showed me first, or came of a talk, stays with the one that has it.
    const by = sheet || (agentUid == null ? null : this.state.agents.find((a) => a.uid === agentUid && a.ownerUid === me));
    if (agentUid != null) {
      if (!words || !by || !accessible(c, by)) throw new HttpError(400, 'agentUid goes with action decline and text, and is one of your agents');
      if (!mayDo(this.state, c, o, me).includes('confirm') || ((o.heldFor || o.negotiationId) && takes !== by)) throw new HttpError(409, 'This has changed since. Open it again: nothing was sent');
      // What I meant for something new would take everybody's yes from this one: in doubt it stays as it is.
      if (!tellsCard(this.state, c, o, me, words.text)) throw new HttpError(409, 'These words name no other time and say no to nothing, so they are not about that result: give them as a goal. Nothing was changed');
      for (const uid of o.required) if (uid !== me) turnedAway(this.state, uid, by);
    }
    const to = by ?? (goesTo === null && takes?.ownerUid === me ? null : takes); // into the chat, also where one of mine that is gone had put it up
    let result;
    await this.commitAll((change) => {
      // My answer to a list ends what still runs for it; a line put into it does not, as a reply would not.
      if (action !== 'say') for (const m of this.state.messages.filter((v) => v.assist?.outcomeId === o.id && !v.assist.ended)) change('message.updated', () => this.endGoal(m, 'proposed'));
      const held = Boolean(o.heldFor);
      if (action === 'confirm' && held) this.takeOver(c, o, me);
      // My wish is off, and that is all: a yes I give in so many words.
      if (action === 'keep') {
        this.endWish(change, c, o, me);
        result = { ...o, conversationId: c.id };
        return;
      }
      // While an agent is to bring another, this one stays as it is.
      const brings = words && !o.heldFor && to;
      if (brings && this.brings(c, o, brings)) {
        // Where my own agent goes, and nobody had relied on a yes of mine, nobody but me knows of it: nor by a wish of before that came to nothing.
        const quiet = brings.ownerUid === me && !o.negotiationId && !o.confirmedBy.includes(me);
        if (quiet) delete o.wish;
        result = quiet ? { ...o, conversationId: c.id } : this.wish(change, c, o, me);
        return void this.goOn(change, c, o, words, to);
      }
      result = this.answer(change, c, o, action, me, action === 'without' ? people : [me]);
      if (old) this.putAside(change, c, old, o, me, (uid) => o.status === 'agreed' || (held && !o.confirmedBy.includes(uid)));
      if (words) this.goOn(change, c, o, words, to);
      else if (action === 'decline') this.resumeGoal(change, c, o);
    });
    return result;
  }

  // Whose words stand for a yes to this result: { uid: message }.
  yeses(c, o) { return { ...(this.typedYes && typedYeses(this.state, c, o)), ...ownTimes(this.state, c, o) }; }

  // Those words, given or about to count once its owner sends it, as this person may read them: { uid: text }. What somebody told their agent alone,
  // about what a talk came to, nobody else has (`assist.counted`, the result it stands for).
  typed(c, o, me) {
    const told = o.negotiationId && o.replaces && o.confirmedBy.includes(me) && this.state.messages.find((m) => m.assist?.counted === o.id && m.privateTo === me && !m.deleted), said = Object.entries({ ...o.typed, ...(o.heldFor && this.yeses(c, o)), ...(told && { [me]: told }) });
    const texts = said.map(([uid, m]) => [uid, m.id ? m : this.state.messages.find((v) => v.id === m && !v.deleted)]).filter(([, m]) => m?.text && [undefined, me].includes(m.privateTo)).map(([uid, m]) => [uid, m.text]);
    return texts.length ? Object.fromEntries(texts) : null;
  }

  // Inside a commit: whoever typed their yes gives it, at the time they typed it.
  takeTyped(c, o) {
    const typed = this.yeses(c, o), uids = Object.keys(typed);
    if (!uids.length) return uids;
    o.confirmedBy.push(...uids);
    negotiationOf(c, o.negotiationId)?.confirmedBy.push(...uids);
    for (const [uid, m] of Object.entries(typed)) {
      o.confirmedAt = { ...o.confirmedAt, [uid]: m.createdAt };
      if (m.privateTo) m.assist.counted = o.id;
      else o.typed = { ...o.typed, [uid]: m.id };
    }
    return uids;
  }

  // Whether this agent is to bring another card once somebody wants this one otherwise: my own always, the others' in the talk it came of, or as their goal (goOn).
  brings(c, o, a) {
    return Boolean(a) && (a.ownerUid === this.viewer || Boolean(o.negotiationId) || (this.state.messages.some((m) => m.assist?.agentUid === a.uid && m.assist.outcomeId === o.id && !m.deleted) && !goalOn(this.state, { id: o.sourceId }, a)));
  }
  // Inside commitAll: I want this card otherwise and an agent is told. My own yes goes, everybody else's stays; whoever had said yes finds the chat unread, for they took it for settled.
  wish(change, c, o, me) {
    return change('outcome.changed', () => {
      for (const uid of o.confirmedBy) if (uid !== me) this.bumpResult(c, uid, o);
      this.overUnread(c, o.required.filter((uid) => uid !== me && !o.confirmedBy.includes(uid)), o); // they are not asked meanwhile
      this.withoutYes(c, o, me);
      Object.assign(o, { wish: me, toldAt: new Date().toISOString() });
      return { ...o, conversationId: c.id };
    });
  }
  // I have it as it is after all: what was to come for it is called off, and it waits for me as before.
  endWish(change, c, o, me) {
    const w = wishOn(this.state, c, o, me);
    if (w?.uid !== me) return;
    const goal = w.goal && this.state.messages.find((m) => m.id === w.goal), held = goal && c.outcomes.find((v) => v.id === goal.assist.outcomeId && v.heldFor && v.status === 'proposed'), n = negotiationOf(c, o.negotiationId), now = new Date().toISOString();
    if (held) change('outcome.changed', () => ({ ...Object.assign(held, { status: 'cancelled', cancelledBy: me, endedAt: now }), conversationId: c.id }));
    if (goal) change('message.updated', () => (goal.privateTo === me ? this.endGoal(goal, 'stopped') : this.endGoal(goal, 'proposed', { outcomeId: o.id })));
    if (n) change('negotiation.changed', () => { Object.assign(n, { status: 'concluded', outcomeId: o.id, endedAt: now }); return { ...n, conversationId: c.id }; });
    if (o.wish) change('outcome.changed', () => { delete o.wish; return { ...o, conversationId: c.id }; });
  }
  // A card that somebody wanted otherwise goes once the new one is out, and not before.
  giveWay(o, uid = o?.wish, now = new Date().toISOString()) {
    if (o?.status !== 'proposed' || o.heldFor || !o.required.includes(uid)) return;
    Object.assign(o, { status: 'declined', declinedBy: uid, endedAt: now });
    delete o.wish;
  }

  // Inside commitAll: my answer to a result, once it is known to be mine to give.
  answer(change, c, o, action, me = this.viewer, out = [me]) {
    return change('outcome.changed', () => {
      const now = new Date().toISOString();
      // My agent showed it to me first: with my yes it goes out, and the others are asked from now on.
      if (action === 'confirm' && o.heldFor) {
        // Whoever had said nothing and has answered since has their line in it now: what they gave as a reply. Of anything else they wrote nobody knows whether it was meant for
        // the list, and 我妈又催我回家吃饭 was not.
        const goal = this.state.messages.findLast((m) => m.assist?.outcomeId === o.id), q = o.unsaid && goal && questionBehind(this.state, goal);
        const late = q ? o.unsaid.map((uid) => this.state.messages.filter(saidIn(c)).filter((m) => m.senderId === uid && m.seq > q.lines.at(-1).seq && answersList(this.state, o, m))).filter((lines) => lines.length) : [];
        // Whoever has typed something else since, or changed it, is asked.
        if (o.typed || (this.saidYes && goal && o.text.includes('\n'))) {
          const own = this.ownWords(c, goal, { ...o, text: late.reduce((text, lines) => withLine(text, namesIn(this.state, c), lines[0].senderId, this.lineOf(lines)), o.text) }, o.typed ?? {}, o.required.filter((uid) => uid !== me));
          if (o.typed || Object.keys(own).length) Object.assign(o, { confirmedBy: Object.keys(own), typed: own, confirmedAt: Object.fromEntries(Object.entries(own).map(([uid, id]) => [uid, this.state.messages.find((m) => m.id === id).createdAt])) });
        }
        for (const lines of late) this.takeLines(c, o, lines[0].senderId, lines);
        this.takeTyped(c, o);
        delete o.heldFor;
        delete o.reason;
        Object.assign(o, { madeAt: o.at, at: now, seq: c.lastSeq || 0, releasedBy: me });
        for (const uid of o.required) if (uid !== me && !o.confirmedBy.includes(uid)) this.bump(c, uid);
      }
      if (action === 'confirm') this.confirm(c, o, o.unsaid?.includes(me) ? [] : [me], now, [me]); // my own row may still be open as I send it: then I am asked for my line as well
      if (action === 'decline') Object.assign(o, { status: 'declined', declinedBy: me, endedAt: now });
      if (action === 'cancel') Object.assign(o, { status: 'cancelled', cancelledBy: me, endedAt: now });
      if (action === 'say') { // what I had typed was meant for this list
        const line = offeredLine(this.state, c, o, me);
        this.takeLines(c, o, me, [line]);
        this.confirm(c, o, [], now, [me]); // agreed now, not when I typed it
      }
      if (['leave', 'without'].includes(action)) {
        // It goes on among the others: who said yes stands, and once that is all of them it is agreed. Two are the least.
        const rest = (uids) => uids.filter((uid) => !out.includes(uid));
        Object.assign(o, { required: rest(o.required), confirmedBy: rest(o.confirmedBy), ...(o.unsaid && { unsaid: rest(o.unsaid) }), [action === 'leave' ? 'without' : 'notAwaited']: [...((action === 'leave' ? o.without : o.notAwaited) ?? []), ...out] });
        const talk = negotiationOf(c, o.negotiationId);
        if (talk) talk.confirmedBy = rest(talk.confirmedBy);
        if (o.required.length < 2) Object.assign(o, { status: 'declined', declinedBy: me, endedAt: now });
        else if (o.status === 'proposed') this.confirm(c, o, [], now, [me]);
        this.overUnread(c, out.filter((uid) => uid !== me), o);
      }
      // Whoever had confirmed has moved on and takes it for settled: they find the chat unread, as when it is agreed.
      if (action !== 'confirm' && o.agreedAt !== now) for (const uid of o.confirmedBy) if (uid !== me) this.bumpResult(c, uid, o);
      if (o.endedAt === now && !o.heldFor) this.overUnread(c, o.required.filter((uid) => uid !== me && !o.confirmedBy.includes(uid)), o);
      return { ...o, conversationId: c.id };
    });
  }

  // What somebody wrote, as a row of a list has it.
  lineOf(lines) {
    const words = lines.map((m) => this.wordsOf(m)).join(' ').replace(/\s+/g, ' ').trim();
    return words.length > 120 ? `${words.slice(0, 119)}…` : words;
  }
  // Inside a commit: who had said nothing for a list has answered its question, once or more (`lines`). Their words go into their row as they wrote them, and
  // are their yes to it. With none of them left they have said nothing. Whether there are any.
  // Not where the list asks them for a yes besides (asksToNod): somebody put a second thing down for them, or that everybody pays. That waits for their tap.
  takeLines(c, o, uid, more = []) {
    const s = this.state, question = s.messages.find((m) => m.id === o.sourceId)?.text ?? '', since = [o.at, o.confirmedAt?.[uid] ?? ''].sort().at(-1); // reworded since, a line is judged anew
    const lines = [...(o.lines?.[uid] ?? []).map((id) => s.messages.find((m) => m.id === id)), ...more].filter((m) => m && !m.deleted && (more.includes(m) || !(m.editedAt >= since) || staysIn(s, o, m, question))), last = lines.at(-1);
    const rest = (uids = []) => uids.filter((v) => v !== uid);
    Object.assign(o, { text: withLine(o.text, namesIn(s, c), uid, last && this.lineOf(lines)), unsaid: last ? rest(o.unsaid) : [...rest(o.unsaid), uid], lines: { ...o.lines, [uid]: lines.map((m) => m.id) } });
    if (!last) return false;
    const nods = asksToNod(s, c, s.messages.findLast((v) => v.assist?.outcomeId === o.id), o);
    // Own words ask nobody, for nothing is settled by them. But whoever has nodded to a row that an agent wrote has nodded to the list as it stood: what is in it about them only
    // now, or about everybody or money, they are asked about again.
    for (const who of rest(o.confirmedBy).filter((v) => !o.typed?.[v] && (!nods || nods.has(v)) && (o.look ? speaksOf : concerns)(this.lineOf(lines), v, namesIn(s, c)))) {
      this.withoutYes(c, o, who);
      this.bump(c, who);
    }
    if (!nods || nods.has(uid)) return true;
    if (!o.confirmedBy.includes(uid)) o.confirmedBy.push(uid);
    Object.assign(o, { typed: { ...o.typed, [uid]: last.id }, confirmedAt: { ...o.confirmedAt, [uid]: last.createdAt } });
    return true;
  }

  // `confirmedAt` says when each person confirmed; results stored before it have none for whoever confirmed until then.
  // The last confirm settles it. Everyone who confirmed before it has moved on, so the chat is marked unread for them,
  // the same way a proposal reached them: otherwise nobody tells them it is settled.
  confirm(c, o, people, now = new Date().toISOString(), know = people) {
    o.confirmedBy.push(...people);
    o.confirmedAt = { ...o.confirmedAt, ...Object.fromEntries(people.map((uid) => [uid, now])) };
    if (people.includes(o.wish)) delete o.wish; // nothing came, and they said yes after all
    negotiationOf(c, o.negotiationId)?.confirmedBy.push(...people);
    this.takeTyped(c, o); // under a card that waited for others as well
    if (!o.required.every((uid) => o.confirmedBy.includes(uid))) return;
    Object.assign(o, { status: 'agreed', agreedAt: now });
    for (const uid of o.required) if (!know.includes(uid)) this.bumpResult(c, uid, o);
  }

  // What nobody settled asks for no more answers a day after its time: it ends as expired. Everybody knows that the day has passed, so
  // nobody is told.
  async expireOutcomes(now = Date.now()) {
    await this.commitAll((change) => {
      for (const c of this.state.conversations) for (const o of c.outcomes || []) if (o.status === 'proposed' && Date.parse(o.due) + DAY <= now) change('outcome.changed', () => {
        Object.assign(o, { status: 'expired', endedAt: new Date(now).toISOString() });
        this.overUnread(c, (o.heldFor ? [o.heldFor] : o.required).filter((uid) => !o.confirmedBy.includes(uid)), o);
        return { ...o, conversationId: c.id };
      });
    });
  }

  // Ephemeral: only connected members hear it; nothing is stored.
  typing(id) {
    const c = this.getConversation(id);
    this.emit('typing', { conversationId: c.id, uid: this.viewer, to: c.memberIds.filter((uid) => uid !== this.viewer) });
  }

  // I go from a group, and my agents with me. What waits for my yes or my answer goes on among the others, a talk too, or ends with
  // too few of them left; what was agreed stands. What I wrote stays. If the group was mine it is now whoever's has been there
  // longest, and with the last one it goes itself. `by`: I did not go, whoever made the group took me out.
  async leaveConversation(id, by) {
    const me = this.viewer, s = this.state;
    if (this.getConversation(id).type !== 'group') throw new HttpError(409, 'Only a group can be left');
    const call = this.liveCall(id);
    if (call?.joined.includes(me)) await this.endCall(call.id);
    const c = this.getConversation(id); // again: I may have left on another device meanwhile
    const files = [];
    await this.commitAll((change) => {
      // Also a result its owner has not sent yet.
      for (const o of (c.outcomes || []).filter((v) => v.status === 'proposed' && v.required.includes(me))) this.answer(change, c, o, o.heldFor === me ? 'cancel' : 'leave');
      for (const a of s.agents.filter((v) => v.ownerUid === me)) this.dropWork(change, a, [c]);
      for (const m of s.agents.flatMap((a) => hearing(s, c, a)).filter((v) => askedOf(v.assist).includes(me))) change('message.updated', () => {
        const rest = askedOf(m.assist).filter((uid) => uid !== me);
        if (m.assist.asked) m.assist.asked = rest;
        return rest.length || m.assist.ended ? m : this.endGoal(m, 'stopped');
      });
      const passes = c.ownerUid === me && c.memberIds.length > 1;
      change('conversation.left', () => {
        if (by) s.invites = s.invites.filter((v) => v.conversationId !== id); // or one that is out would bring me back
        c.memberIds = c.memberIds.filter((uid) => uid !== me);
        if (passes) c.ownerUid = heir(s, c.memberIds);
        if (!c.memberIds.length) {
          const here = (v) => v.conversationId === id;
          files.push(...s.messages.filter(here).flatMap((m) => (m.attachments || []).filter((a) => a.stored).map((a) => a.id)));
          for (const list of ['messages', 'calls', 'invites']) s[list] = s[list].filter((v) => !here(v));
          s.conversations = s.conversations.filter((v) => v !== c);
        }
        return { conversationId: id };
      });
      if (!c.memberIds.length) return;
      change('message.created', () => this.post(by ? { conversationId: id, senderId: by, privateTo: by, system: { kind: 'took', uid: me }, text: '' }
        : { conversationId: id, senderId: me, system: { kind: 'gone', uid: me, ...(passes && { owner: c.ownerUid }) }, text: '' }));
    });
    for (const file of files) await this.files.remove(file);
    return { ok: true };
  }

  // Whoever made a group takes somebody out of it. The others are told nothing.
  async takeOut(id, uid) {
    const me = this.viewer, c = this.getConversation(id);
    if (c.ownerUid !== me) throw new HttpError(403, 'Only the group owner can take somebody out');
    if (uid === me || !c.memberIds.includes(uid)) throw new HttpError(404, 'Not found');
    return this.requestUser.run(uid, () => this.leaveConversation(id, me));
  }

  async createConversation(input) {
    const type = input.type === 'direct' ? 'direct' : 'group';
    const title = assertText(inLine(input.title), 'Title', 120);
    const members = Array.isArray(input.memberIds)
      ? input.memberIds.filter((id) => this.state.users.some((user) => user.id === id))
      : [];
    const uniqueMembers = [...new Set([this.viewer, ...members])];
    if (type === 'direct' && uniqueMembers.length !== 2) {
      throw new HttpError(400, 'A direct chat needs exactly one other member');
    }
    if (type === 'direct') {
      const existing = this.state.conversations.find(
        (conversation) =>
          conversation.type === 'direct' &&
          conversation.memberIds.length === 2 &&
          uniqueMembers.every((id) => conversation.memberIds.includes(id)),
      );
      if (existing) return clone(this.humanConversation(existing));
    }

    // Asked for once more, since the answer got lost on a bad line: a group of that name which nobody has said a word in yet.
    const made = type === 'group' && this.state.conversations.find((v) => v.type === 'group' && v.ownerUid === this.viewer && v.title === title && String(v.memberIds) === String(uniqueMembers) &&
      Date.parse(v.createdAt) > Date.now() - HOUR && !this.state.messages.some((m) => m.conversationId === v.id));
    if (made) {
      await this.saveUnsaved();
      return clone(this.humanConversation(made));
    }
    return this.commit('conversation.created', (state) => {
      const conversation = {
        id: randomUUID(),
        type,
        title,
        memberIds: uniqueMembers,
        ...(type === 'group' ? { ownerUid: this.viewer } : {}),
        description:
          typeof input.description === 'string' ? input.description.trim().slice(0, 280) : '',
        avatar: initials(title),
        color: '#6b79d8',
        pinned: false,
        muted: false,
        archived: false,
        unread: 0,
        // Its place in the lists until someone writes. Whoever only opens a direct chat has not said anything yet.
        createdAt: type === 'direct' ? undefined : new Date().toISOString(),
      };
      state.conversations.unshift(conversation);
      if (type !== 'direct') for (const uid of uniqueMembers) if (uid !== this.viewer) this.bump(conversation, uid);
      return conversation;
    });
  }

  search(queryInput) {
    const query = String(queryInput || '').trim().toLowerCase();
    if (!query) return { conversations: [], users: [], messages: [] };
    const snapshot = this.snapshot();
    const conversations = snapshot.conversations.filter(
      // Archived chats stay searchable: search is the way back to one. By name only: a word in a description would list the chat
      // with its last message, which is then found once more as a message. A direct chat is found by its person, among people.
      (conversation) => conversation.type !== 'direct' && conversation.title.toLowerCase().includes(query),
    );
    // By their names, and not by what they say about themselves: the row would not say why it is there. From the snapshot: no key digests.
    const users = snapshot.users.filter((user) => `${user.name} @${user.username}`.toLowerCase().includes(query));
    // Whoever I share no chat with is found by their username alone, whole: nobody can leaf through who is here.
    const other = this.state.users.find((u) => u.username.toLowerCase() === query.replace(/^@/, '') && !snapshot.users.some((v) => v.id === u.id));
    if (other) users.push(this.humanUser(other));
    // A message is found by its words or by the name of a file it carries. Not a voice note's: the app names those
    // ("Voice message 00:03.webm", in the sender's language), so "message" would find every one.
    const messages = snapshot.messages.filter((message) => !message.deleted && (this.wordsOf(message).toLowerCase().includes(query)
      || (message.attachments || []).some((a) => !(a.type?.startsWith('audio/') && /\d+:\d{2}/.test(a.name)) && a.name?.toLowerCase().includes(query))));
    return { conversations: clone(conversations), users: clone(users), messages: clone(messages) };
  }

  // Invite links are how new people arrive: a group link adds them to that group, a personal link opens a direct chat with the
  // person who shared it. Joining needs only a name. A link lasts 7 days for any number of people. Sent to the wrong place, whoever
  // made it has a new one `instead`: all they made for the same before end. `older`: there are some that still work.
  async createInvite(conversationId, instead) {
    const c = conversationId == null ? null : this.getConversation(conversationId);
    if (c && c.type !== 'group') throw new HttpError(400, 'Only groups have invite links; share your personal link instead');
    // 128 bits, which nobody guesses: twice as many letters look like an advertisement in the chat it is pasted into.
    const token = randomBytes(16).toString('base64url'), now = Date.now(), expiresAt = new Date(now + 7 * 24 * HOUR).toISOString(), made = { conversationId: c?.id ?? null, by: this.viewer };
    let older;
    await this.commit('invite.created', (s) => {
      const same = (v) => v.conversationId === made.conversationId && v.by === made.by;
      s.invites = s.invites.filter((v) => Date.parse(v.expiresAt) > now && !(instead === true && same(v)));
      older = s.invites.some(same);
      s.invites.push({ hash: digest(token), ...made, at: new Date(now).toISOString(), expiresAt });
      return {};
    });
    return { token, expiresAt, older };
  }

  invite(token) {
    const v = typeof token === 'string' && this.state.invites.find((i) => i.hash === digest(token) && Date.parse(i.expiresAt) > Date.now());
    const c = v && v.conversationId && this.state.conversations.find((x) => x.id === v.conversationId);
    if (!v || (v.conversationId && !c?.memberIds.includes(v.by))) throw new HttpError(404, 'This link no longer works');
    return { v, c };
  }

  // The chat a link leads this person to, when they have it already.
  inviteChat(v, c, uid) {
    return c ?? this.state.conversations.find((x) => x.type === 'direct' && uid !== v.by && x.memberIds.length === 2 && x.memberIds.includes(uid) && x.memberIds.includes(v.by));
  }

  // What the door shows to whoever holds the link: faces and a few names, never a username or an ID, nor who there has an agent: a link goes around further than the group.
  inviteInfo(token, uid) {
    const { v, c } = this.invite(token), chat = this.inviteChat(v, c, uid), user = (id) => this.state.users.find((u) => u.id === id);
    if (chat?.memberIds.includes(uid)) return { conversationId: chat.id };
    const face = ({ avatar, color, picture, photo }) => ({ avatar, color, picture: photo ? `/api/invites/${token}/photo/${photo}` : picture });
    return { by: { name: user(v.by).name, ...face(user(v.by)) }, chat: c ? { title: c.title, avatar: c.avatar, color: c.color, people: c.memberIds.length,
      faces: c.memberIds.slice(0, 9).map((id) => face(user(id))) } : null };
  }

  // The photos on the door: of those in the chat behind the link, or of whoever sent it, for as long as it opens.
  doorPhoto(token, id) {
    const { v, c } = this.invite(token), people = c?.memberIds ?? [v.by];
    return this.photoFor(this.state.users.find((u) => people.includes(u.id) && u.photo === id)?.id, id, true);
  }

  // uid is the signed-in person accepting, or null for someone new, who gets an account.
  // Somebody new, by nothing but a name.
  newcomer(name) {
    if (!lookOf(name)) throw new HttpError(400, 'Name is required');
    const { users } = this.state, base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 16), stem = base.length >= 3 ? base : 'guest';
    // A session acts as this ID, so it is nobody else's: every name in Chinese gives "guest" and a number, which was once drawn
    // without looking whether someone had it. Nor is it a word every object already knows ("constructor"), since lists are kept
    // by ID. It is their username too, and nobody joins under another person's. Seven digits, so that nobody finds people by
    // trying one after the other. shortcut: at thousands of searches a second that still takes an hour; count searches that find nobody if strangers are ever let in.
    const taken = (id) => id in {} || users.some((u) => u.id === id || u.username === id), numbered = () => `${stem}${Math.floor(1e6 + Math.random() * 9e6)}`;
    let uid = stem === base ? base : numbered();
    while (taken(uid)) uid = numbered();
    users.push({ id: uid, name, username: uid, bio: '', avatar: initials(name),
      color: ['#5f76e8', '#e36a8d', '#52a77e', '#9b6cc1', '#d88b48', '#4e93b8'][users.length % 6], keyHash: null });
    this.humanAccounts.add(uid);
    return uid;
  }

  // The first one on a server that held nobody. Saved with the browser they come in on (addDevice).
  comeFirst(name) {
    if (this.state.users.length) throw new HttpError(404, 'This link no longer works');
    return (this.state.currentUserId = this.newcomer(assertText(inLine(name), 'Name', 40)));
  }

  async acceptInvite(token, uid, nameInput) {
    const { v, c } = this.invite(token), s = this.state;
    if (!uid) {
      await this.script.mark(); // made-up friends give way to someone of their name
      const name = assertText(inLine(nameInput), 'Name', 40), look = lookOf(name);
      // On a second device they would stand in the chat beside themselves, and anyone else beside someone of the same name.
      if ((c?.memberIds ?? [v.by]).some((id) => lookOf(s.users.find((u) => u.id === id).name) === look)) throw new HttpError(409, 'Someone in this chat has this name already');
      uid = this.newcomer(name);
    }
    if (uid === v.by && !c) throw new HttpError(400, 'This is your own link');
    const inviter = s.users.find((u) => u.id === v.by);
    let chat = this.inviteChat(v, c, uid);
    if (!chat || !chat.memberIds.includes(uid)) {
      await this.commit('message.created', (st) => {
        if (!chat) {
          chat = { id: randomUUID(), type: 'direct', title: inviter.name, memberIds: [v.by, uid], pinned: false, muted: false, archived: false, unread: 0 };
          st.conversations.unshift(chat);
        } else {
          if (nobodyYet(chat, s.messages.filter((m) => m.conversationId === chat.id))) chat.alone = chat.lastSeq || 0;
          chat.memberIds.push(uid);
          (chat.since ||= {})[uid] = (chat.lastSeq || 0) + 1; // the line below
        }
        this.bump(chat, v.by); // whoever sent the link has waited for this; the others read a line about it
        this.markRead(chat, uid);
        return this.post({ conversationId: chat.id, senderId: uid, system: { kind: 'joined', by: v.by }, text: '' });
      });
    }
    return { uid, conversationId: chat.id };
  }

  // Product metrics over the last 7 days: one north star (agreed outcomes per active chat) and guardrails that rise when agents
  // overstep. shortcut: computed from local data on request; production needs event logging and cohorts.
  metrics(now = Date.now()) {
    const s = this.state, since = now - 7 * 24 * HOUR, recent = (iso) => Date.parse(iso) >= since;
    const agentIds = new Set(s.agents.map((a) => a.uid)), chats = s.conversations;
    const shared = s.messages.filter((m) => recent(m.createdAt) && !m.privateTo && !m.negotiationId && !m.system && !m.call);
    const byAgents = shared.filter((m) => agentIds.has(m.senderId));
    const active = new Set(shared.filter((m) => !agentIds.has(m.senderId)).map((m) => m.conversationId));
    const outcomes = chats.flatMap((c) => (c.outcomes || []).filter((o) => !o.heldFor).map((o) => ({ ...o, c })));
    const agreed = outcomes.filter((o) => o.agreedAt && !o.endedAt && recent(o.agreedAt)), dayPassed = outcomes.filter((o) => o.status === 'expired' && recent(o.endedAt)).length;
    // The loop starts at the message an outcome is about, or at the talk request when a talk had only a subject.
    const minutes = agreed.map((o) => (Date.parse(o.agreedAt) - Date.parse(s.messages.find((m) => m.id === o.sourceId)?.createdAt ?? negotiationOf(o.c, o.negotiationId)?.at ?? o.at)) / 60_000)
      .sort((x, y) => x - y);
    const byAgent = outcomes.filter((o) => agentIds.has(o.proposedBy) && recent(o.at) && ['agreed', 'declined'].includes(o.status));
    // Talks requested in the window. One opened if two owners joined it; talks from before requests (no approvedBy) opened at once.
    const talks = chats.flatMap((c) => c.negotiations || []).filter((n) => recent(n.at)), opened = talks.filter((n) => !n.approvedBy || n.openedAt);
    // Talks that ran and ended: not ones still live, nor requests that never opened (declined, or expired while waiting).
    const deals = opened.filter((n) => !LIVE.includes(n.status));
    // Goals with people to ask. `returned`: they would rather have the person than the agent.
    const goals = s.messages.filter((m) => askedOf(m.assist) && m.assist.ended !== 'continued' && recent(m.createdAt)), ended = (how) => goals.filter((m) => m.assist.ended === how).length;
    const waits = opened.filter((n) => n.openedAt).map((n) => (Date.parse(n.openedAt) - Date.parse(n.at)) / 60_000).sort((x, y) => x - y);
    // Held messages and the agent messages they are compared with come from the same chats; talk turns count on both sides.
    const turns = s.messages.filter((m) => recent(m.createdAt) && m.negotiationId && !m.privateTo && agentIds.has(m.senderId));
    const held = s.messages.filter((m) => m.held && recent(m.createdAt));
    const withAgents = chats.filter((c) => byAgents.some((m) => m.conversationId === c.id)).flatMap((c) => c.memberIds.map((uid) => this.chatPrefs(c, uid).muted));
    const rate = (n, d) => (d ? Math.round((n / d) * 100) : null), median = (v) => (v.length ? Math.round(v[v.length >> 1]) : null);
    return {
      window: '7 days',
      northStar: { name: 'Agreed outcomes per active chat', value: active.size ? Math.round((agreed.length / active.size) * 100) / 100 : 0, agreed: agreed.length, activeChats: active.size },
      timeToAgreementMinutes: median(minutes),
      dayPassed,
      // The consent step before agents talk: how many requests open, how many someone declined, and how long they wait.
      talks: { requested: talks.length, opened: opened.length, declined: talks.filter((n) => n.declinedBy).length, timeToOpenMinutes: median(waits) },
      withPeople: { given: goals.length, proposed: ended('proposed'), returned: ended('returned'), unsettled: ended('unsettled'), expired: ended('expired') },
      guardrails: {
        agentSharePercent: rate(byAgents.length, shared.length),
        retractedPercent: rate(byAgents.filter((m) => m.retractedBy).length, byAgents.length),
        heldPercent: rate(held.length, held.length + byAgents.length + turns.length),
        agentOutcomesDeclinedPercent: rate(byAgent.filter((o) => o.status === 'declined').length, byAgent.length),
        negotiationsSettledPercent: rate(deals.filter((n) => n.status === 'concluded').length, deals.length),
        mutedWithAgentsPercent: rate(withAgents.filter(Boolean).length, withAgents.length),
      },
    };
  }

  // The key in the sign-in file somebody saved. Nobody has one until they save it (null: they joined by a link), and saving another
  // ends the one before, which may be in wrong hands.
  keyOwner(key) {
    return typeof key === 'string' && key ? this.state.users.find((u) => u.keyHash && u.keyHash === digest(key))?.id ?? null : null;
  }
  // It ends together with the device that has it (dropDevice): the one it was saved on, or that came in with it.
  async newKey(uid = this.viewer, device) {
    if (this.elders(device).length) throw new HttpError(403, JUST_IN);
    const key = secret();
    await this.commit('device.changed', (s) => {
      s.users.find((u) => u.id === uid).keyHash = digest(key);
      for (const d of s.devices) if (d.uid === uid) d.file = d.id === device;
      return { by: uid };
    });
    return { key };
  }

  // The browsers people are in on (server.js), each by the digest of a secret of its own, so one can be signed out without the others.
  // shortcut: one whose data was deleted stays until it is signed out by hand; let those go that have not been here for 400 days if the list grows.
  deviceOf(key) {
    const hash = key && digest(key);
    return hash ? this.state.devices.find((d) => d.hash === hash) : undefined;
  }
  // A program can come in again and again. Of a hundred the last to come goes, by a link before any other: nobody is pushed out by who
  // came after them.
  lastOfMany(uid) {
    const mine = this.state.devices.filter((d) => d.uid === uid);
    return mine.length > 99 ? mine.findLast((d) => d.link) ?? mine.at(-1) : null;
  }
  // `name` is what the browser says it is, for that person alone to read.
  async addDevice(uid, key, name, how) {
    const device = { id: randomUUID(), uid, hash: digest(key), name: typeof name === 'string' ? inLine(name).slice(0, 40) : '', at: new Date().toISOString(), ...how };
    await this.commit('device.changed', (s) => { s.devices.push(device); return { by: uid }; });
    return device;
  }
  // Noted when a sign-in begins or goes on (at most once an hour). shortcut: written down with the next save, so a restart can forget the last visit.
  deviceSeen(id) {
    const device = this.state.devices.find((d) => d.id === id);
    if (device) device.seen = new Date().toISOString();
  }
  // Whoever opened a link that was not meant for them must not put its owner out for good before they read that somebody came in. So for
  // a day what came in by a link cannot sign out these: all that did not come in by one after it. While there are any it saves no
  // sign-in file either, which would end the one they have.
  elders(id) {
    const { devices } = this.state, mine = devices.find((d) => d.id === id);
    return mine?.link && Date.parse(mine.at) > Date.now() - DAY ? devices.filter((d) => d.uid === mine.uid && d !== mine && !(d.link && d.at > mine.at)) : [];
  }
  // Read on one that was there before it, the day has done its work. Not on one that has yet to be read about itself: whoever opened a
  // wrong link would open a second one and say it there.
  async knowDevice(uid, id, by) {
    const [device, before] = [id, by].map((v) => this.state.devices.find((d) => d.id === v && d.uid === uid));
    if (!device) throw new HttpError(404, 'Not found');
    if (!before || before.at >= device.at || this.elders(by).length) throw new HttpError(403, JUST_IN);
    if (device.link) await this.commit('device.changed', () => { delete device.link; return { by: uid }; });
  }
  async dropDevice(id, withFile) {
    const device = this.state.devices.find((d) => d.id === id);
    if (device) await this.commit('device.changed', (s) => {
      s.devices = s.devices.filter((d) => d !== device);
      if (withFile && device.file) s.users.find((u) => u.id === device.uid).keyHash = null;
      return { by: device.uid };
    });
  }

  async updateProfile(input) {
    const user = this.state.users.find((item) => item.id === this.viewer);
    return this.commit('profile.updated', () => {
      // Gathered first: a refusal below changes nothing, not even what came before it.
      const next = {};
      if (input.name !== undefined) {
        next.avatar = initials(next.name = assertText(inLine(input.name), 'Name', 80));
        // As at the door (acceptInvite). Who has a name keeps it, also where somebody else has it too.
        const look = lookOf(next.name);
        if (!look) throw new HttpError(400, 'Name is required');
        if (look !== lookOf(user.name) && this.state.users.some((u) => lookOf(u.name) === look && this.together(user.id, u.id))) throw new HttpError(409, 'Somebody in your chats has this name already');
      }
      if (input.username !== undefined) {
        const username = assertText(input.username, 'Username', 32)
          .replace(/^@/, '')
          .toLowerCase();
        if (!/^[a-z0-9_]{3,32}$/.test(username)) {
          throw new HttpError(400, 'Username must use 3-32 letters, numbers, or underscores');
        }
        const inUse = this.state.users.some(
          (item) => item.id !== user.id && item.username.toLowerCase() === username,
        );
        if (inUse) throw new HttpError(409, 'That username is already in use');
        next.username = username;
      }
      if (input.bio !== undefined) {
        if (typeof input.bio !== 'string' || input.bio.length > 140) {
          throw new HttpError(400, 'Bio must be a string of 140 characters or fewer');
        }
        next.bio = input.bio.trim();
      }
      return Object.assign(user, next);
    });
  }

  async updateSettings(input) {
    if (input.language !== undefined && !['en', 'zh-CN'].includes(input.language)) {
      throw new HttpError(400, 'Language must be en or zh-CN');
    }
    if (input.agentTalks !== undefined && !TALK_POLICIES.includes(input.agentTalks)) throw new HttpError(400, 'agentTalks must be now, 10m or ask');
    if (input.timeZone !== undefined && !isZone(input.timeZone)) throw new HttpError(400, 'timeZone must name a time zone, such as Asia/Shanghai');
    const allowedThemes = ['light', 'dark', 'system'];
    const settings = this.preferences(), me = this.viewer;
    let saved;
    await this.commitAll((change) => { saved = change('settings.updated', () => {
      if (allowedThemes.includes(input.theme)) settings.theme = input.theme;
      if (input.language !== undefined) settings.language = input.language;
      if (input.agentTalks !== undefined) settings.agentTalks = input.agentTalks;
      if (input.timeZone !== undefined) settings.timeZone = input.timeZone;
      if (input.agentsReviewed === true) settings.agentsReviewedAt = new Date().toISOString();
      for (const key of ['sound', 'demoReplies', 'readReceipts']) {
        if (typeof input[key] === 'boolean') settings[key] = input[key];
      }
      return settings;
    });
      // I answer myself, also what waits for its ten minutes.
      if (input.agentTalks === 'ask') for (const c of this.state.conversations) for (const n of (c.negotiations ?? []).filter((v) => v.bySetting && LIVE.includes(v.status) && v.approveAt?.[me])) this.leaveTalk(change, c, n, me, 'decline');
    });
    return saved;
  }

  // Calls: people ring, join, decline and leave here; media flows browser to browser (WebRTC), signalled below.
  // `pages` holds which of a person's open pages their call is on.
  liveCall(conversationId) {
    return this.state.calls.find((v) => v.conversationId === conversationId && ['ringing', 'active'].includes(v.status));
  }

  callFor(callId) {
    const call = this.state.calls.find((item) => item.id === callId);
    if (!call) throw new HttpError(404, 'Call not found');
    this.getConversation(call.conversationId);
    return call;
  }

  async startCall(conversationId, type, page) {
    const conversation = this.getConversation(conversationId);
    const live = this.liveCall(conversationId);
    if (live) return this.joinCall(live.id, page);
    const call = await this.commit('call.started', (state) => {
      const call = {
        id: randomUUID(), conversationId, type: type === 'video' ? 'video' : 'voice', startedBy: this.viewer,
        startedAt: new Date().toISOString(), connectedAt: null, endedAt: null, status: 'ringing',
        invited: conversation.memberIds.filter((uid) => uid !== this.viewer), joined: [this.viewer], participants: [this.viewer], declined: [], pages: { [this.viewer]: page },
      };
      // The line a call leaves in the chat is its record. Here a chat keeps only its latest call, whose end the pages on it still read.
      state.calls = [call, ...state.calls.filter((v) => v.conversationId !== conversationId)];
      return call;
    });
    setTimeout(async () => {
      const live = this.liveCall(conversationId);
      try { if (live?.id === call.id && live.status === 'ringing') await this.endCall(call.id, null, call.startedBy); } catch (error) { console.error('Could not end a call nobody answered:', error); }
    }, this.ringMs).unref();
    return call;
  }

  // A finished call leaves a line in the chat.
  async logCall(call) {
    const c = this.state.conversations.find((v) => v.id === call.conversationId);
    const seconds = call.connectedAt ? Math.round((Date.parse(call.endedAt) - Date.parse(call.connectedAt)) / 1000) : 0;
    await this.commit('message.created', () => {
      if (call.status === 'missed') for (const uid of call.invited) if (!call.declined.includes(uid)) this.bump(c, uid);
      return this.post({ conversationId: c.id, senderId: call.startedBy, text: '',
        call: { id: call.id, type: call.type, status: call.status, seconds, participants: call.participants || [call.startedBy] }, createdAt: call.endedAt });
    });
  }

  async joinCall(callId, page) {
    const call = this.callFor(callId);
    if (!['ringing', 'active'].includes(call.status)) throw new HttpError(409, 'This call has ended');
    // In it already, on another page of theirs: the call moves to this one, and that one lets go.
    if (call.joined.includes(this.viewer)) return this.commit('call.updated', () => { (call.pages ||= {})[this.viewer] = page; return call; });
    // shortcut: peer-to-peer mesh, so a call holds 4 people; a media server is needed beyond that.
    if (call.joined.length >= 4) throw new HttpError(409, 'This call is full');
    return this.commit('call.updated', () => {
      call.joined.push(this.viewer);
      (call.pages ||= {})[this.viewer] = page;
      if (!(call.participants ||= [call.startedBy]).includes(this.viewer)) call.participants.push(this.viewer);
      call.declined = call.declined.filter((uid) => uid !== this.viewer);
      if (call.status === 'ringing') Object.assign(call, { status: 'active', connectedAt: new Date().toISOString() });
      return call;
    });
  }

  async declineCall(callId) {
    const call = this.callFor(callId);
    // A group call keeps ringing the others after someone joins, so they can still decline it while it is active.
    if (!['ringing', 'active'].includes(call.status) || !call.invited.includes(this.viewer) || (call.participants || call.joined).includes(this.viewer)) {
      throw new HttpError(409, 'Nothing to decline');
    }
    const result = await this.commit('call.updated', () => {
      if (!call.declined.includes(this.viewer)) call.declined.push(this.viewer);
      if (call.status === 'ringing' && call.invited.every((uid) => call.declined.includes(uid))) Object.assign(call, { status: 'declined', endedAt: new Date().toISOString() });
      return call;
    });
    if (call.endedAt) await this.logCall(call);
    return result;
  }

  // Told by a page the call has left since, it ends nothing: a hang-up may arrive late.
  async endCall(callId, page, uid = this.viewer) {
    const call = uid === this.viewer ? this.callFor(callId) : this.state.calls.find((v) => v.id === callId);
    if (!['ringing', 'active'].includes(call.status) || (page && call.pages?.[uid] && call.pages[uid] !== page)) return clone(call);
    const result = await this.commit('call.ended', () => {
      call.joined = call.joined.filter((v) => v !== uid);
      if (call.joined.length <= (call.status === 'active' ? 1 : 0)) {
        Object.assign(call, { status: call.status === 'ringing' ? 'missed' : 'ended', endedAt: new Date().toISOString(), joined: [] });
      }
      return call;
    });
    if (call.endedAt) await this.logCall(call);
    return result;
  }

  // A person whose last connection closed has left every call, unless they are back in a moment: a phone changing networks
  // goes on talking meanwhile. A page that closes says so itself, so nobody waits for this.
  // shortcut: this waits for a person's last connection, not for the page the call is on, so after a crash with another page open
  // they stay in it until they join from there; tie calls to connections if that happens to anyone.
  leaveSoon(uid, ms) {
    clearTimeout(this.leaving.get(uid));
    this.leaving.set(uid, setTimeout(async () => {
      this.leaving.delete(uid);
      try { for (const call of this.state.calls.filter((v) => v.joined?.includes(uid))) await this.endCall(call.id, null, uid); } catch (error) { console.error('Could not leave calls:', error); }
    }, ms).unref());
  }

  signal(callId, input) {
    const call = this.callFor(callId);
    if (!call.joined.includes(this.viewer) || !call.joined.includes(input.to) || input.to === this.viewer) {
      throw new HttpError(409, 'Both people must be in the call');
    }
    if (!input.data || typeof input.data !== 'object') throw new HttpError(400, 'Signal data is required');
    this.emit('call.signal', { callId, from: this.viewer, data: input.data, to: [input.to] });
  }
}
