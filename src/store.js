import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { connectionsOf } from './mcp.js';
import { FILE_ID, Files, typeOf } from './files.js';
import { firstName, withNames } from '../public/chat-view.js';
import { concerned } from './changes.js';
import { inZh, seedInZh } from './demo-zh.js';
import { ASSIST_KINDS, DAY, OUTCOME_KINDS, accessible, actor, agentSend, awaited, digest, secret, approverOf, concludeNegotiation, hold, sensitive, demoNegotiation, demoNote, demoPartnerTurn, demoSettled, dueOf, joined, mayRead, negotiationOf, outcomesFor, ownerOf, ownersOf, recordChange, replyDelays, requestJoin, sentBack, shelfText, takesPart, tierOf, tokenEnded, turnIn, typicalReply, upgrade, validateMentions, keptAway, keptBy, turnedAway } from './agents.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// When another agent asks to talk with yours: start right away, 10 minutes after the request unless you decline, or ask you.
const TALK_POLICIES = ['now', '10m', 'ask'];
// A talk is requested (pending) until two owners approve; it is live until it ends.
export const LIVE = ['pending', 'open'];
// The line a call leaves is stored as the caller's message, but it is the chat's record of the call, and a recap is proposed
// on it: nobody edits or deletes it, the caller included.
const CALL_RECORD = "A call's line is its record in the chat. It cannot be edited or deleted.";
// So is a line the chat itself keeps (who joined by a link, an agent that no longer reads the chat): it is stored as a message
// of whoever it is about, and neither they nor the owner of an agent it names may reword it or take it away.
const CHAT_RECORD = "This line is the chat's own record. It cannot be edited or deleted.";
const LEFT_TALK = 'You declined, left or did not join the talk about this request, so you cannot hand it off again. You can still answer it yourself.';
// A hand-off that would put an agent across from someone who keeps it away (see keptAway in src/agents.js): to that agent's
// owner, and to the person who keeps it away.
const ASKED_FOR_YOU = 'They asked for you in person, or blocked your agent, so it cannot take this. Answer it yourself.';
const KEPT_AWAY = 'You asked for the owner of this agent in person, or blocked it, so it takes no talk with yours. Undo that on its profile first.';

function at(hoursAgo, minutesAgo = 0) {
  return new Date(Date.now() - hoursAgo * HOUR - minutesAgo * MINUTE).toISOString();
}

function makeSeed() {
  return {
    version: 1,
    currentUserId: 'ava',
    updatedAt: new Date().toISOString(),
    users: [
      {
        id: 'ava',
        name: 'Ava Chen',
        username: 'avachen',
        bio: 'Designing useful things. Oslo, CET.',
        avatar: 'AC',
        color: '#5f76e8',
        online: true,
      },
      {
        id: 'mia',
        name: 'Mia Laurent',
        username: 'mialaurent',
        bio: 'Product, coffee, and cities.',
        avatar: 'ML',
        color: '#e36a8d',
        online: true,
      },
      {
        id: 'noah',
        name: 'Noah Williams',
        username: 'noahw',
        bio: 'Building quiet software.',
        avatar: 'NW',
        color: '#52a77e',
        online: false,
      },
      {
        id: 'sora',
        name: 'Sora Kim',
        username: 'sorakim',
        bio: 'Research, music, tiny notebooks.',
        avatar: 'SK',
        color: '#9b6cc1',
        online: false,
      },
      {
        id: 'leo',
        name: 'Leo Martin',
        username: 'leomartin',
        bio: 'Always taking the scenic route.',
        avatar: 'LM',
        color: '#d88b48',
        online: true,
      },
      {
        id: 'nina',
        name: 'Nina Petrov',
        username: 'ninap',
        bio: 'Frontend engineer.',
        avatar: 'NP',
        color: '#4e93b8',
        online: false,
      },
    ],
    conversations: [
      {
        id: 'chat-mia',
        type: 'direct',
        title: 'Mia Laurent',
        memberIds: ['ava', 'mia'],
        pinned: true,
        muted: false,
        archived: false,
        unread: 2,
      },
      {
        id: 'chat-studio',
        type: 'group',
        title: 'Product Studio',
        description: 'Weekly product critique, notes, and release coordination.',
        memberIds: ['ava', 'mia', 'noah', 'nina', 'leo'],
        avatar: 'PS',
        color: '#7665d8',
        pinned: true,
        muted: false,
        archived: false,
        unread: 4,
        // Leo's question mentions Mia and is new to her.
        preferences: { mia: { pinned: false, muted: false, archived: false, unread: 1, mentions: 1 } },
      },
      {
        id: 'channel-design',
        type: 'channel',
        title: 'Design Dispatch',
        description: 'Curated notes on product craft and interface design.',
        memberIds: ['ava', 'mia', 'sora', 'nina'],
        avatar: 'DD',
        color: '#e1a74b',
        pinned: false,
        muted: false,
        archived: false,
        unread: 1,
        subscribers: 2840,
      },
      {
        id: 'chat-noah',
        type: 'direct',
        title: 'Noah Williams',
        memberIds: ['ava', 'noah'],
        pinned: false,
        muted: false,
        archived: false,
        unread: 0,
      },
      {
        id: 'chat-trip',
        type: 'group',
        title: 'Alpine Weekend',
        description: 'Train times, cabins, and the all-important packing list.',
        memberIds: ['ava', 'leo', 'sora', 'mia'],
        avatar: 'AW',
        color: '#439b8b',
        pinned: false,
        muted: true,
        archived: false,
        unread: 0,
      },
      {
        id: 'chat-sora',
        type: 'direct',
        title: 'Sora Kim',
        memberIds: ['ava', 'sora'],
        pinned: false,
        muted: false,
        archived: false,
        unread: 0,
      },
      {
        id: 'channel-updates',
        type: 'channel',
        title: 'Weyuna Updates',
        description: 'A simulated product update channel.',
        memberIds: ['ava', 'noah', 'nina'],
        avatar: 'WU',
        color: '#4e7fd5',
        pinned: false,
        muted: true,
        archived: false,
        unread: 0,
        subscribers: 12400,
      },
    ],
    messages: [
      {
        id: 'm-mia-1',
        conversationId: 'chat-mia',
        senderId: 'mia',
        text: 'Morning! I finished the new onboarding flow.',
        createdAt: at(1, 28),
      },
      {
        id: 'm-mia-2',
        conversationId: 'chat-mia',
        senderId: 'mia',
        text: 'It now has a much calmer first screen. Sending you a preview.',
        createdAt: at(1, 27),
        attachments: [
          {
            id: 'a-preview',
            name: 'onboarding-preview.svg',
            type: 'image/svg+xml',
            size: 2460,
            kind: 'generated',
            url: '/assets/onboarding-preview.svg',
          },
        ],
      },
      {
        id: 'm-mia-3',
        conversationId: 'chat-mia',
        senderId: 'ava',
        text: 'Love this direction. The hierarchy feels clearer already.',
        createdAt: at(1, 16),
        reactions: [{ emoji: '👏', userIds: ['mia'] }],
      },
      {
        id: 'm-mia-4',
        conversationId: 'chat-mia',
        senderId: 'mia',
        text: 'Want to review the final interaction at 14:30?',
        createdAt: at(0, 19),
      },
      {
        id: 'm-mia-5',
        conversationId: 'chat-mia',
        senderId: 'mia',
        text: 'I added notes directly to the prototype as well.',
        createdAt: at(0, 17),
      },
      {
        id: 'm-studio-1',
        conversationId: 'chat-studio',
        senderId: 'noah',
        text: 'Ship room is open. Drop your release blockers here.',
        createdAt: at(3, 42),
      },
      {
        id: 'm-studio-2',
        conversationId: 'chat-studio',
        senderId: 'nina',
        text: 'The responsive shell is merged. Keyboard navigation needs one more pass.',
        createdAt: at(3, 14),
        reactions: [{ emoji: '🚀', userIds: ['ava', 'leo'] }],
      },
      {
        id: 'm-studio-3',
        conversationId: 'chat-studio',
        senderId: 'ava',
        text: 'I can take the navigation pass after lunch.',
        createdAt: at(2, 55),
        savedBy: ['ava'],
      },
      {
        id: 'm-studio-4',
        conversationId: 'chat-studio',
        senderId: 'leo',
        text: 'Preview build is live. The compact mode is especially nice.',
        createdAt: at(0, 38),
        replyToId: 'm-studio-2',
      },
      // Nina has no agent, as most people: handed to dots, it asks Nina itself.
      {
        id: 'm-studio-nina',
        conversationId: 'chat-studio',
        senderId: 'nina',
        text: 'Mia, the keyboard test needs a second pair of eyes. When could you look at it with me?',
        mentions: ['mia'],
        createdAt: at(0, 34),
      },
      // Leo asks Mia himself, and he has an agent to speak for him, so Mia can hand this to dots: the demo's person-to-person request.
      {
        id: 'm-studio-ask',
        conversationId: 'chat-studio',
        senderId: 'leo',
        text: 'Mia, can we go over the release notes together before we ship? When suits you?',
        mentions: ['mia'],
        createdAt: at(0, 30),
      },
      {
        id: 'm-design-1',
        conversationId: 'channel-design',
        senderId: 'sora',
        text: 'THE QUIET INTERFACE',
        createdAt: at(5),
      },
      {
        id: 'm-design-2',
        conversationId: 'channel-design',
        senderId: 'sora',
        text: 'Good interfaces do not compete with the work. They keep the next step obvious, preserve context, and get out of the way.',
        createdAt: at(5),
        reactions: [
          { emoji: '❤', userIds: ['ava', 'mia', 'nina'] },
          { emoji: '🔥', userIds: ['leo'] },
        ],
        savedBy: ['ava'],
      },
      {
        id: 'm-noah-1',
        conversationId: 'chat-noah',
        senderId: 'noah',
        text: 'I pushed a small performance fix. The timeline loads much faster now.',
        createdAt: at(24),
      },
      {
        id: 'm-noah-2',
        conversationId: 'chat-noah',
        senderId: 'ava',
        text: 'Excellent. I will test it against the large account fixture.',
        createdAt: at(23),
      },
      {
        id: 'm-trip-1',
        conversationId: 'chat-trip',
        senderId: 'leo',
        text: 'Cabin is booked! Train leaves Central at 08:42.',
        createdAt: at(28),
        reactions: [{ emoji: '🎉', userIds: ['ava', 'sora', 'mia'] }],
      },
      {
        id: 'm-trip-2',
        conversationId: 'chat-trip',
        senderId: 'sora',
        text: 'I can bring a thermos and the folding map.',
        createdAt: at(27),
      },
      {
        id: 'm-sora-1',
        conversationId: 'chat-sora',
        senderId: 'sora',
        text: 'Sending you the interview synthesis when I get back.',
        createdAt: at(49),
      },
      {
        id: 'm-sora-2',
        conversationId: 'chat-sora',
        senderId: 'ava',
        text: 'Perfect, no rush. Thank you!',
        createdAt: at(48),
      },
      {
        id: 'm-updates-1',
        conversationId: 'channel-updates',
        senderId: 'noah',
        text: 'Weyuna 0.1 ships with conversations, search, groups, channels, reactions, attachments, settings, and calls.',
        createdAt: at(72),
      },
    ],
    settings: {
      theme: 'light',
      sound: true,
      demoReplies: true,
    },
    calls: [
      {
        id: 'call-1',
        conversationId: 'chat-noah',
        type: 'voice',
        startedAt: at(30),
        connectedAt: at(30),
        endedAt: at(30, -8),
        status: 'ended',
      },
    ],
  };
}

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

// Every attachment the state lists as stored, so its file is kept.
const storedIds = (state) => new Set(state.messages.flatMap((m) => (m.attachments || []).filter((v) => v.stored).map((v) => v.id)));

// Names and titles stand inside sentences of the app and of other people: they break no line and turn no text around.
const inLine = (v) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ') : v);

// What stands in an avatar: the first letter of the first two words, or the first two of a single one. Whole characters: half an emoji is none.
const initials = (name) => {
  const letters = (word) => Array.from(new Intl.Segmenter().segment(word), (v) => v.segment), [one, two] = name.trim().split(/\s+/);
  return (two ? letters(one)[0] + letters(two)[0] : letters(one).slice(0, 2).join('')).toUpperCase();
};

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

// Each person's read position is the highest message seq they have seen. Agents never have one.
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

export class Store {
  constructor({ dataFile, demoReplies = true, replyDelay = 900 } = {}) {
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
    this.state = makeSeed();
    upgrade(this.state, true);
    seedReads(this.state);
    this.humanAccounts = new Set(['ava', 'mia']);
    // Demo only: seeded people a demo step brought in to be played by the person running the demo (see demoThreeWay).
    this.demoGuests = new Set();
    this.requestUser = new AsyncLocalStorage();
    this.connections = new Map();
    this.leaving = new Map(); // people whose last connection closed a moment ago: uid -> the timer that takes them out of their calls
    this.graceMs = 15_000; // how long a dropped line may be gone before that happens
    this.ringMs = 30_000; // how long a call nobody answers rings
    this.lastAgentSeen = new Map();
    this.listeners = new Set();
    this.answering = new Set(); // demo only: talks in which a scripted agent is about to take its turn
    if (demoReplies) this.subscribe(() => this.demoPartner());
    // How many events have reached everyone, and each person alone, since this server started (see emit).
    this.reached = { all: 0, own: new Map() };
    this.writeQueue = Promise.resolve();
    this.unsaved = false;
    this.initialized = false;
    setInterval(() => this.prunePending(), 60_000).unref();
    setInterval(() => this.saveUnsaved().catch((e) => console.error('Save:', e)), 30_000).unref();
    setInterval(() => this.remindDue().then(() => this.expireNegotiations()).catch((e) => console.error('Reminders:', e)), 30_000).unref();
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

  // Demo mode only: back to the seed, so a walk-through can start over. Agent tokens and assistant grants go too.
  async reset() {
    this.state = makeSeed();
    upgrade(this.state, true);
    seedReads(this.state);
    this.oauthCodes?.clear();
    this.lastAgentSeen.clear();
    for (const uid of this.demoGuests) this.humanAccounts.delete(uid);
    this.demoGuests.clear();
    this.pending.clear();
    await this.files.clear();
    await this.persist();
    this.emit('demo.reset');
  }

  // Demo mode only: whoever opens it in Chinese finds it in Chinese. shortcut: one way; reset it from an English window to go back.
  async demoInZh() {
    if (!seedInZh(this.state)) return;
    for (const { id } of this.state.users) this.preferences(id).language = 'zh-CN';
    for (const c of this.state.conversations) if (c.avatar) c.avatar = initials(c.title);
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

  // One person's row changed outside any commit (they came or went, or are new): every device gets that row.
  announce(uid) { this.emit('presence', null, { people: new Set(), rows: [uid] }); }

  get viewer() { return this.requestUser.getStore() ?? this.state.currentUserId; }

  isOnline(uid) {
    const a = this.state.agents.find((v) => v.uid === uid);
    return a ? !a.revoked && (a.demo || Date.now() - (this.lastAgentSeen.get(uid) || 0) < 60_000)
      : (this.connections.get(uid) || 0) > 0;
  }

  // An availability note lapses at its `until`; a busy note lets the person's delegate answer while they are online.
  statusOf(uid) {
    const st = this.state.users.find((u) => u.id === uid)?.status;
    return st && (!st.until || Date.parse(st.until) > Date.now()) ? st : null;
  }

  isAway(uid) { return !this.isOnline(uid) || !!this.statusOf(uid)?.busy; }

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

  // Inside a change: this person is asked something that can be taken back and asked again (`what`: to let an agent in, to come
  // in person). It adds to their unread once until they have read the chat; repeating it would raise the count without end and
  // leave nothing there to read.
  bumpOnce(c, uid, what, mentioned) {
    const prefs = this.chatPrefs(c, uid);
    if (prefs.asked?.includes(what) && prefs.unread) return;
    this.bump(c, uid, mentioned);
    prefs.asked = [...(prefs.asked || []), what];
  }
  // Taken back before they read it: nothing of it is left to find, so it counts no more.
  unbump(c, uid, what, mentioned) {
    const prefs = this.chatPrefs(c, uid);
    if (!prefs.asked?.includes(what) || !prefs.unread) return;
    prefs.asked = prefs.asked.filter((v) => v !== what);
    prefs.unread--;
    if (mentioned && prefs.mentions) prefs.mentions--;
  }
  // Inside a change: these agents do not ask to come in any more.
  dropRequests(c, dropped) {
    if (!c.agentRequests?.some(dropped)) return;
    for (const r of c.agentRequests) if (r.status === 'pending' && dropped(r)) this.unbump(c, r.approver, r.uid);
    c.agentRequests = c.agentRequests.filter((r) => !dropped(r));
  }
  // They have read the chat, or written in it.
  markRead(c, uid, upTo = c.lastSeq || 0) {
    Object.assign(this.chatPrefs(c, uid), { unread: 0, mentions: 0, news: undefined, asked: undefined });
    (c.reads ||= {})[uid] = upTo;
  }

  // Inside a change: a new message, with what every message has.
  post(fields) {
    const m = { id: randomUUID(), replyToId: null, mentions: [], attachments: [], reactions: [], createdAt: new Date().toISOString(), ...fields };
    this.state.messages.push(m);
    return m;
  }

  // Inside a change: a note only this person sees, which turns the chat unread for them; like a mention, and once (bumpOnce),
  // when it is something they are asked.
  note(c, owner, fields, asked) {
    if (asked) this.bumpOnce(c, owner, asked, true);
    else this.bump(c, owner);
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
      (this.state.preferences[uid] ||= { theme: 'light', sound: true, demoReplies: true });
    settings.language ??= 'en';
    settings.readReceipts ??= true;
    settings.callBriefs ??= true;
    settings.agentTalks ??= '10m';
    return settings;
  }

  // A person's saved setting, read without creating their preferences.
  setting(uid, key) { return (uid === this.state.currentUserId ? this.state.settings : this.state.preferences?.[uid])?.[key]; }

  // A stored file is fetched by URL, which is computed here and never saved: the route checks access on every use.
  // What each agent made of a message (`delivery`) is not for the chat: "context" on one that mentions an agent would tell
  // everyone that its sender keeps that agent away. Only an answer they can read says that it was given for an absent owner.
  // The name its sender gave it is theirs: so their app knows that what it waits to send has arrived.
  humanMessage({ signature, clientMessageId, delivery, ...m }, uid = this.viewer, answeredBy = []) {
    const away = answeredBy.filter((a) => delivery?.[a] === 'delegation_candidate');
    return { ...m, ...(clientMessageId && m.senderId === uid && { clientMessageId }), ...(away.length && { delivery: Object.fromEntries(away.map((a) => [a, delivery[a]])) }), savedBy: (m.savedBy || []).filter((id) => id === uid),
      attachments: (m.attachments || []).map((a) => a.stored ? { ...a, url: `/api/messages/${m.id}/files/${a.id}` } : a) };
  }

  // A message as the viewer reads it, with its mentions by name (mentionName in public/app.js).
  wordsOf(m) {
    const talk = m.negotiationId && negotiationOf(this.state.conversations.find((c) => c.id === m.conversationId), m.negotiationId);
    return withNames(m.text, talk ? talk.parties.flatMap((uid) => [uid, ownerOf(this.state, uid)]) : m.mentions, (uid) => {
      const [owner, agent] = uid.split('/'), name = actor(this.state, owner).displayName;
      return !agent ? name : owner === this.viewer ? agent : `${firstName(name)}${this.setting(this.viewer, 'language') === 'zh-CN' ? ' 的 ' : "'s "}${agent}`;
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

  // A person's row as everyone gets it: never the digest of their key, and presence as it is now.
  humanUser({ keyHash, ...u }) {
    return { ...u, status: this.statusOf(u.id), simulated: !this.humanAccounts.has(u.id), online: this.isOnline(u.id) };
  }

  humanConversation(c, uid = this.viewer) {
    // The marks of one person, whom an old state calls the current user, are kept on the chat itself (chatPrefs). They come off
    // before the rest is shared: their value is replaced below, but where they stand in it would still tell when they appeared.
    const { preferences, negotiations, outcomes, pinned: _pinned, muted: _muted, archived: _archived, unread: _unread, mentions: _mentions, news: _news, asked: _asked, reads: _reads, ...shared } = c;
    const { pinned, muted, archived, unread, mentions = 0, news } = this.chatPrefs(c, uid);
    // Who shares no receipts, or everyone when this person shares none, has no entry: 0 is someone who has read nothing.
    const reads = Object.fromEntries(c.memberIds.filter((id) => id === uid || (this.sharesReads(id) && this.sharesReads(uid))).map((id) => [id, c.reads?.[id] ?? 0]));
    // Whoever stepped out of a talk sees no more of it, so their own view names the requests concerned: the app then offers
    // them no second hand-off, on any device. Nobody else's view carries it.
    const left = this.leftRequests(c, uid);
    // Someone asked into a talk that went on without them is told that it is over and, once everyone confirmed, settled: never what.
    const missed = (negotiations || []).filter((n) => ownersOf(this.state, n.absent ?? []).includes(uid)).map((n) => ({ ...(n.topicId ? { topicId: n.topicId } : { subject: n.subject, at: n.at }),
      uid: n.absent.find((v) => ownerOf(this.state, v) === uid), settled: ['agreed', 'done'].includes(outcomes?.find((o) => o.id === n.outcomeId)?.status) }));
    // The two lists are always there, empty or not: a list that appeared with a chat's first talk, or with its result, would
    // tell someone outside the talk that it began.
    // heldFor: the owners an open talk waits for, while something their agent wrote is held for their approval.
    const waits = (n) => { const heldFor = awaited(this.state, n); return heldFor.length ? { ...n, heldFor } : n; };
    return { ...shared, negotiations: (negotiations || []).filter((n) => takesPart(this.state, n, uid)).map(waits), outcomes: outcomesFor(this.state, c, uid),
      ...(left.length && { leftRequests: left }), ...(missed.length && { missed }), reads, pinned, muted, archived, unread, mentions, ...(news && { news }) };
  }

  // Built to be serialised at once: it shares objects with the state, so a caller that keeps or changes what it gets copies
  // it first. `replyTimes` lets one event go through an agent's answers once, however many people can see the agent.
  snapshot(uid = this.viewer, replyTimes = new Map()) {
    const s = this.state;
    const typical = (id) => typicalReply((replyTimes.has(id) ? replyTimes : replyTimes.set(id, replyDelays(s, id))).get(id), chats);
    const conversations = s.conversations.filter((c) => c.memberIds.includes(uid));
    const chats = new Map(conversations.map((c) => [c.id, c]));
    const messages = s.messages.filter((m) => chats.has(m.conversationId) && (!m.privateTo || (m.privateTo === uid && !m.deleted)) &&
      mayRead(s, chats.get(m.conversationId), m, uid));
    const answers = new Map();
    for (const m of messages) if (m.replyToId && m.senderId.includes('/')) answers.set(m.replyToId, [...(answers.get(m.replyToId) ?? []), m.senderId]);
    // Agents I may meet: senders I can read, agents open in my chats, and the parties of talks I take part in.
    // The agents I keep away are mine alone to see; I hold a row for each, so I can always open it and undo that.
    const kept = keptBy(s, uid).map(({ uid, chatId, stopped }) => ({ uid, ...(chatId && { chatId }), ...(stopped && { stopped }) }));
    const used = new Set([...messages.map((m) => m.senderId), ...kept.map((h) => h.uid), ...conversations.flatMap((c) => [...(c.openAgents || []),
      ...(c.negotiations || []).filter((n) => takesPart(s, n, uid)).flatMap((n) => n.parties)])]);
    return { currentUserId: uid, users: s.users.map((u) => this.humanUser(u)), agentBlocks: kept,
      agents: s.agents.filter((a) => a.ownerUid === uid || used.has(a.uid)).map((a) => ({
        ...actor(s, a.uid), tier: tierOf(a), demo: !!a.demo, revoked: a.revoked, online: this.isOnline(a.uid),
        delegate: s.delegates[a.ownerUid] === a.uid, typicalReplyMs: typical(a.uid),
        // Whether the agent has a token of its own (one its owner copied), which an app connected over OAuth does not need.
        ...(a.ownerUid === uid && a.hash && !tokenEnded(a) ? { hasToken: true } : {}),
        ...(a.ownerUid === uid ? { mayShare: a.mayShare || '', connections: connectionsOf(s, a.uid), links: (s.invites || []).filter((v) => v.ask?.agentUid === a.uid && !v.usedBy && Date.parse(v.expiresAt) > Date.now())
          .map((v) => ({ id: v.hash, text: v.ask.text, expiresAt: v.expiresAt })) } : {}),
      })),
      delegate: s.delegates[uid] || null,
      conversations: conversations.map((c) => this.humanConversation(c, uid)),
      messages: messages.map((m) => this.humanMessage(m, uid, answers.get(m.id))),
      calls: s.calls.filter((v) => chats.has(v.conversationId)), settings: this.preferences(uid) };
  }

  // Saves run one at a time and each writes the whole state. One that fails rejects for whoever asked for it and for
  // nobody after: what it could not write stays in memory and the next save writes it too.
  // The state is written beside the state file and renamed over it, so a reader, or a start after a crash, finds the last
  // whole save and never part of one. As for attachments (src/files.js), whatever has the temporary name is removed first
  // and the write only makes a new file, so a link left there is never followed. It is flushed to the disk before the
  // rename: after a power cut the name must not point at a file whose bytes never arrived.
  async persist() {
    if (!this.dataFile) return;
    const file = this.dataFile, tmp = `${file}.tmp`;
    const payload = `${JSON.stringify(this.state, null, 2)}\n`;
    const save = this.writeQueue.then(async () => {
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
    collect((type, mutate) => {
      const who = concerned(this, type);
      const payload = mutate(this.state);
      recordChange(this, type, payload);
      changes.push({ type, payload });
      concerns.push(who(payload));
      return payload;
    });
    if (!changes.length) return;
    const to = concerns.includes(null) ? null
      : { people: new Set(concerns.flatMap((v) => [...v.people])), rows: [...new Set(concerns.flatMap((v) => v.rows))] };
    this.state.updatedAt = new Date().toISOString();
    // A change cannot be taken back once made: agents read it from the journal and every later save holds it. So when
    // its save fails people are still told of it, and the caller hears that it is not on disk yet.
    try {
      await this.persist();
    } finally {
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

  // A message the whole chat reads: a turn or a private note would hand its text to whoever is pointed at it.
  sharedMessage(c, id) { return this.state.messages.find((m) => m.id === id && m.conversationId === c.id && !m.deleted && !m.privateTo && !m.negotiationId); }

  async sendMessage(conversationId, input) {
    const conversation = this.getConversation(conversationId);
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    const attachments = Array.isArray(input.attachments) ? input.attachments : [];

    // The app names what it sends: asked again after an answer that got lost, the message it made is the answer.
    const { clientMessageId } = input;
    if (clientMessageId !== undefined && (typeof clientMessageId !== 'string' || !clientMessageId || clientMessageId.length > 128)) throw new HttpError(400, 'clientMessageId must be text of up to 128 characters');
    const sent = clientMessageId && this.state.messages.findLast((m) => m.clientMessageId === clientMessageId && m.senderId === this.viewer && m.conversationId === conversationId);
    if (sent) return sent;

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
        return { id, name, type, size, kind: 'upload', stored: true };
      }
      const name = assertText(attachment?.name, `attachment ${index + 1} name`, 255);
      if (typeof attachment.url !== 'string' || !attachment.url) {
        throw new HttpError(400, `attachment ${index + 1} URL is required`);
      }
      const { type, bytes } = readDataUrl(attachment.url, `attachment ${index + 1}`);
      return { id: randomUUID(), name, type: typeOf(bytes, type), size: bytes.length, kind: 'upload', stored: true, bytes };
    });
    for (const p of uploads) this.pending.delete(p.id);
    // Written before the message exists; a file whose message never does is removed at the next start.
    for (const a of cleanAttachments.filter((v) => v.bytes)) {
      await this.files.put(a.id, a.bytes);
      delete a.bytes;
    }

    const message = await this.commitWritten('message.created', conversation, () => {
      for (const id of conversation.memberIds) {
        if (id !== this.viewer) this.bump(conversation, id, mentions.includes(id));
      }
      this.chatPrefs(conversation).archived = false;
      this.markRead(conversation, this.viewer, (conversation.lastSeq || 0) + 1); // the number recordChange gives this message right after
      return this.post({ conversationId, senderId: this.viewer, mentions, text, attachments: cleanAttachments, replyToId: input.replyToId || null, clientMessageId });
    });

    if (this.demoReplies && this.preferences().demoReplies && conversation.openAgents?.length) {
      for (const a of this.state.agents.filter((v) => v.demo && accessible(conversation, v))) {
        const reason = message.delivery?.[a.uid];
        if (reason !== 'mentioned' && !(reason === 'delegation_candidate' && /[?？]/.test(message.text))) continue;
        const timer = setTimeout(() => {
          if (!a.demo || a.revoked) return;
          // What it asked about a request handed to it has an answer: it proposes that, for the people to confirm.
          const handed = reason === 'mentioned' && message.text && this.handOffsOf(a, conversation).findLast((m) => m.assist.with === message.senderId);
          if (handed) {
            return void this.proposeOutcome(conversation.id, demoSettled(this.state, handed, message), a)
              .catch((e) => { if (![403, 409, 429].includes(e.status)) console.error('Demo agent:', e); });
          }
          // The byline already names the agent; who else could read the message is not chat content. It writes in its owner's language.
          const owner = actor(this.state, a.ownerUid).displayName, zh = this.setting(a.ownerUid, 'language') === 'zh-CN';
          agentSend(this, a, conversation, { text: reason === 'mentioned' && /\b(done|agreed|status|tasks?)\b/i.test(message.text)
            ? shelfText(this.state, conversation)
            : reason === 'mentioned'
            ? (zh ? '收到。你提到了我，所以我读了这条消息。' : 'Got it. I read this because you mentioned me.')
            : zh ? `${owner} 现在不方便回复，我先接下你的问题。` : `${owner} cannot answer right now; I picked up your question.`,
          clientMessageId: `demo:${message.id}`, replyToId: message.id }).catch((e) => {
            if (e.status !== 403 && e.status !== 404) console.error('Demo agent:', e);
          });
        }, this.replyDelay);
        timer.unref();
      }
    } else if (this.demoReplies && this.preferences().demoReplies && !mentions.length) {
      this.scheduleDemoReply(conversation, message);
    }
    return message;
  }

  scheduleDemoReply(conversation, previousMessage) {
    if (!['direct', 'group'].includes(conversation.type)) return;
    const otherId = conversation.memberIds.find((id) => id !== this.viewer && !this.humanAccounts.has(id));
    if (!otherId) return;
    const timer = setTimeout(async () => {
      const candidate = this.state.conversations.find((item) => item.id === conversation.id);
      if (!candidate) return;
      const outgoing = this.state.messages.find((item) => item.id === previousMessage.id);
      if (outgoing) (candidate.reads ||= {})[otherId] = outgoing.seq;

      const replies = [
        'Got it. I will take a closer look.',
        'That works for me. Thanks for the update!',
        'Nice. Let us keep the next step small and clear.',
        'I am on it. I will send you a note shortly.',
      ];
      const response = replies[previousMessage.text.length % replies.length];
      try {
        await this.commit('message.created', () => {
          this.bump(candidate);
          candidate.reads[otherId] = (candidate.lastSeq || 0) + 1;
          return this.post({ conversationId: conversation.id, senderId: otherId, scripted: true, text: this.setting(otherId, 'language') === 'zh-CN' ? inZh(response) : response });
        });
      } catch (error) {
        console.error('Could not persist simulated reply:', error);
      }
    }, this.replyDelay);
    timer.unref?.();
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
    // The same while one agent is settling it with its sender: that agent asks about these words, and both confirm what it
    // proposes about them. `handedTo` is on the message for the whole chat, so the refusal tells nothing new.
    if (message.handedTo) throw new HttpError(409, 'An agent is settling this message with you. You can edit it once that ends.');
    // And while people are asked to confirm something about it: a yes to twelve euros is no yes to what the message says after.
    // Only for someone who may read that result, for the same reason as above.
    if (outcomesFor(this.state, this.getConversation(message.conversationId), this.viewer).some((o) => o.sourceId === message.id && o.status === 'proposed')) {
      throw new HttpError(409, 'People are asked to confirm something about this message. You can edit it once they have answered.');
    }
    if (mentions !== undefined && (!Array.isArray(mentions) || mentions.some((id) => !message.mentions?.includes(id)))) {
      throw new HttpError(400, 'Send a new message to mention another participant');
    }
    return this.commit('message.updated', () => {
      message.text = text;
      if (mentions) message.mentions = [...new Set(mentions)];
      message.editedAt = new Date().toISOString();
      return message;
    });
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
    // Dismissing an owner-only note also dismisses the assist request it answered.
    const request = message.privateTo && this.state.messages.find((m) => m.id === message.replyToId && m.assist && m.assist.kind !== 'settle');
    const files = [message, request].filter(Boolean).flatMap((m) => (m.attachments || []).filter((a) => a.stored).map((a) => a.id));
    const c = this.getConversation(message.conversationId);
    // A request an agent is settling with whoever asked is with nobody once it is gone, and deleting the hand-off itself takes it back.
    const handed = message.assist?.kind === 'settle' && !message.assist.ended ? message : this.handOff(message);
    await this.commitAll((change) => {
      change('message.deleted', () => {
        if (handed === message) this.endHandOff(handed, 'stopped');
        for (const m of [message, request].filter(Boolean)) {
          if (ownAgent && m === message) m.retractedBy = this.viewer;
          m.text = '';
          m.attachments = [];
          m.deleted = true;
          m.deletedAt = new Date().toISOString();
        }
        return { id: message.id };
      });
      // A request that is gone leaves the agents nothing to settle, so every talk still live on it ends for everyone, as when
      // whoever started it stops it. It names whoever deleted the request, and whoever started it hears of it as unread.
      for (const n of (c.negotiations || []).filter((v) => v.topicId === message.id && LIVE.includes(v.status))) {
        change('negotiation.changed', () => {
          Object.assign(n, { status: 'stopped', stoppedBy: this.viewer, endedAt: message.deletedAt });
          if (this.viewer !== n.startedBy) this.bumpResult(c, n.startedBy, n);
          this.overUnread(c, ownersOf(this.state, n.parties).filter((uid) => uid !== this.viewer), n);
          return { ...n, conversationId: c.id };
        });
      }
      // The same for the one agent asking its sender about it: its owner hears of it as unread, and the agent that it ended.
      if (handed && handed !== message) change('message.updated', () => {
        this.bump(c, handed.privateTo);
        return this.endHandOff(handed, 'stopped');
      });
    });
    for (const id of files) await this.files.remove(id);
    return { id: message.id };
  }

  async toggleReaction(messageId, emojiInput) {
    const emoji = assertText(emojiInput, 'Emoji', 16);
    const message = this.getMessage(messageId);
    if (message.deleted) throw new HttpError(409, 'Deleted messages cannot receive reactions');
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

  async toggleSaved(messageId, saved) {
    const message = this.getMessage(messageId);
    if (saved !== undefined && typeof saved !== 'boolean') throw new HttpError(400, 'saved must be true or false');
    if (message.deleted) throw new HttpError(409, 'Deleted messages cannot be saved');
    return this.commit('message.saved', () => {
      message.savedBy ||= [];
      const others = message.savedBy.filter((uid) => uid !== this.viewer);
      message.savedBy = saved ?? others.length === message.savedBy.length ? [...others, this.viewer] : others;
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
    return this.commitWritten('message.forwarded', conversation, () => {
      this.markRead(conversation, this.viewer, (conversation.lastSeq || 0) + 1);
      this.chatPrefs(conversation).archived = false;
      for (const uid of conversation.memberIds) if (uid !== this.viewer) this.bump(conversation, uid);
      return this.post({ conversationId, senderId: this.viewer, text: words.length > 4000 ? original.text : words, attachments,
        forwardedFrom: { messageId: original.id, conversationId: original.conversationId, senderId: original.senderId } });
    });
  }

  async updateConversation(conversationId, input) {
    const conversation = this.getConversation(conversationId);
    const prefs = this.chatPrefs(conversation);
    return this.commit('conversation.updated', () => {
      if (input.read === true) this.markRead(conversation, this.viewer);
      for (const key of ['pinned', 'muted', 'archived']) {
        if (typeof input[key] === 'boolean') prefs[key] = input[key];
      }
      return this.humanConversation(conversation);
    });
  }

  async answerRequest(id, input) {
    const c = this.getConversation(id);
    const req = c.agentRequests?.find((r) => r.uid === input.uid && r.status === 'pending' && r.approver === this.viewer);
    if (!req) throw new HttpError(404, 'No pending agent request');
    if (!['accept', 'decline', 'block'].includes(input.decision) || (input.decision === 'block' && c.type !== 'direct')) {
      throw new HttpError(400, 'Decision must be accept or decline, or block in a direct chat');
    }
    const s = this.state, me = this.viewer, block = input.decision === 'block';
    let result;
    await this.commitAll((change) => {
      result = change('access.changed', () => {
        if (input.decision === 'accept') {
          c.agentRequests = c.agentRequests.filter((r) => r !== req);
          c.openAgents = [...new Set([...(c.openAgents || []), req.uid])];
        } else {
          req.status = block ? 'blocked' : 'declined';
          if (block) (s.agentBlocks ||= {})[me] = [...keptBy(s, me), { uid: req.uid }];
        }
        return { conversationId: id, audience: [req.uid] };
      });
      if (input.decision === 'accept') change('message.created', () => this.accessLine(c, s.agents.find((a) => a.uid === req.uid), 'reads'));
      // A block holds in every chat, so also in the talks already going on with that agent.
      if (block) this.leaveTalksWith(change, me, s.agents.find((a) => a.uid === req.uid), s.conversations.filter((v) => v.memberIds.includes(me)));
    });
    return clone(result);
  }

  // Taking a block back. The request it was made on then reads as declined, so the agent's owner sees they may ask again.
  // The answer is the same when there was none: it is the person's own list.
  async unblock(uid) {
    const s = this.state, me = this.viewer;
    if (!keptBy(s, me).some((h) => h.uid === uid && !h.chatId)) return;
    await this.commitAll((change) => {
      change('block.changed', () => {
        s.agentBlocks[me] = keptBy(s, me).filter((h) => h.uid !== uid || h.chatId);
        return { by: me };
      });
      for (const c of s.conversations) {
        const req = c.agentRequests?.find((r) => r.uid === uid && r.approver === me && r.status === 'blocked');
        if (req) change('access.changed', () => { req.status = 'declined'; return { conversationId: c.id, audience: [uid] }; });
      }
    });
  }

  // Ask for the person: someone in a chat wants an agent's owner, not the agent. From then on they keep the agent away in
  // this chat (keptAway in src/agents.js says what that refuses) until its owner writes here or they take it back. Only the
  // two of them learn of it: the owner by a note in the agent's name that only they see, which turns the chat unread like
  // a mention, and which goes again once they write here or the asking is taken back.
  async askForOwner(id, input) {
    const c = this.getConversation(id), s = this.state, me = this.viewer;
    // Only an agent this person meets in this chat (it reads the chat, wrote something they can read here, or is in a talk
    // of theirs here), so the answer never tells them whether an agent they cannot see exists.
    const a = c.type !== 'channel' && s.agents.find((v) => v.uid === input.uid && v.ownerUid !== me && c.memberIds.includes(v.ownerUid));
    const met = a && (c.openAgents?.includes(a.uid) || c.negotiations?.some((n) => n.parties.includes(a.uid) && takesPart(s, n, me))
      || s.messages.some((m) => m.conversationId === c.id && m.senderId === a.uid && !m.privateTo && mayRead(s, c, m, me)));
    const asked = met && keptBy(s, me).find((h) => h.chatId === c.id && ownerOf(s, h.uid) === a.ownerUid);
    if (!met || (a.revoked && !asked)) throw new HttpError(404, 'No such agent in this chat');
    if (input.undo === true) {
      if (asked) await this.commitAll((change) => {
        change('block.changed', () => {
          s.agentBlocks[me] = keptBy(s, me).filter((h) => !(h.uid === asked.uid && h.chatId === c.id));
          this.unbump(c, a.ownerUid, `${me} asks for ${asked.uid}`, true);
          return { by: me };
        });
        this.dropAskNote(change, asked);
      });
      return;
    }
    if (keptAway(s, me, a, c)) return;
    const noteId = randomUUID(), name = actor(s, me).displayName;
    await this.commitAll((change) => {
      change('block.changed', () => {
        (s.agentBlocks ||= {})[me] = [...keptBy(s, me), { uid: a.uid, chatId: c.id, noteId }];
        return { by: me };
      });
      // In the owner's language, as the note that a talk came back to them is.
      change('message.created', () => this.note(c, a.ownerUid, { id: noteId, senderId: a.uid, asked: me,
        text: this.setting(a.ownerUid, 'language') === 'zh-CN' ? `${name} 想找你本人。在你亲自在这个聊天里发言之前，你的 Agent 都不会在这里回复或提到 ${name}。`
          : `${name} asked for you in person. Until you write in this chat yourself, no agent of yours will answer or mention ${name} here.` }, `${me} asks for ${a.uid}`));
      for (const theirs of s.agents.filter((v) => v.ownerUid === a.ownerUid && !v.revoked)) this.leaveTalksWith(change, me, theirs, [c]);
    });
  }

  // Whoever starts keeping an agent away also leaves the talks still going on with it in the chats that covers. Their entry for
  // the agent then says that one was stopped, for its profile to tell them. A request of theirs that the agent was to settle
  // with them goes back to its owner, as when they ask for that person on it. Called inside commitAll.
  leaveTalksWith(change, uid, a, chats) {
    for (const c of chats) {
      for (const m of this.handOffsOf(a, c).filter((v) => v.assist.with === uid)) this.sendBack(change, m);
      for (const n of (c.negotiations || []).filter((v) => LIVE.includes(v.status) && v.parties.includes(a.uid) && takesPart(this.state, v, uid))) {
        change('negotiation.changed', () => {
          this.stepOut(c, n, uid);
          keptAway(this.state, uid, a, c).stopped = true;
          return { ...n, conversationId: c.id };
        });
      }
    }
  }

  // A message I write in a chat, or forward into it. My writing there is what whoever asked for me in person wanted, so with
  // the same save my agents are no longer kept away in it, and the notes that told me I was asked for go. A block names no
  // chat and stays.
  async commitWritten(type, c, mutate) {
    let message;
    await this.commitAll((change) => {
      const asked = [];
      message = change(type, (s) => {
        const written = mutate(s);
        for (const [by, kept] of Object.entries(s.agentBlocks || {})) {
          asked.push(...kept.filter((h) => h.chatId === c.id && h.uid.startsWith(`${this.viewer}/`)));
          s.agentBlocks[by] = kept.filter((h) => !asked.includes(h));
        }
        return written;
      });
      for (const h of asked) this.dropAskNote(change, h);
    });
    return clone(message);
  }

  // The note that told an owner someone asked for them, once that no longer holds. They may have dismissed it already.
  dropAskNote(change, { noteId }) {
    const note = this.state.messages.find((m) => m.id === noteId && !m.deleted);
    if (note) change('message.deleted', () => {
      Object.assign(note, { text: '', deleted: true, deletedAt: new Date().toISOString() });
      return { id: note.id };
    });
  }

  async startNegotiation(id, input) {
    const c = this.getConversation(id), s = this.state;
    // A person can mention someone in a channel, where no agent is ever opened and nothing is agreed; nothing there is handed off.
    if (c.type === 'channel') throw new HttpError(400, 'Agents are supported in direct chats and groups');
    const topic = this.sharedMessage(c, input.messageId);
    // Someone a person's request does not ask is refused before the asker's agent is looked for, so the answer does not tell
    // them whether the asker has one.
    const asksOthers = !!topic?.mentions?.length && !topic.mentions.includes(this.viewer);
    const personal = topic && !topic.replyToId && topic.senderId !== this.viewer && c.memberIds.includes(topic.senderId);
    if (personal && asksOthers) throw new HttpError(403, 'This request asks someone else');
    // A request comes from another person's agent, or from a person who mentions whoever they ask; their own agent then speaks
    // for them, so a person with no agent is answered by people.
    const theirs = topic && (s.agents.find((a) => a.uid === topic.senderId && !a.revoked) ?? (topic.mentions?.length ? this.talkAgentOf(topic.senderId) : undefined));
    // Most people have no agent. Nobody speaks for one who asks me, so my agent takes their request up with them (handToAgent).
    const solo = !theirs && personal && topic.mentions?.includes(this.viewer);
    // Both people must be in the chat: an agent only negotiates where its owner can watch and step in. A reply answers someone,
    // so only a message of its own is a request.
    if (!solo && (!theirs || topic.replyToId || theirs.ownerUid === this.viewer || !c.memberIds.includes(theirs.ownerUid))) {
      throw new HttpError(400, "Choose a message from another person's agent, or from a person who mentions you");
    }
    // A request is handed off by someone it asks: it mentions them, or an agent's request mentions nobody and so asks everyone.
    // The app offers Hand off on the same terms.
    if (asksOthers) throw new HttpError(403, 'This request asks someone else');
    const mine = s.agents.find((a) => a.uid === input.agentUid && a.ownerUid === this.viewer && !a.revoked);
    if (!mine) throw new HttpError(403, 'Choose one of your own active agents');
    if (this.liveTalkOn(c, topic, this.viewer)) throw new HttpError(409, 'A negotiation is already open for this message');
    // One agent at a time asks a person about their request; `handedTo` is on the message, so this tells nobody anything new.
    if (topic.handedTo) throw new HttpError(409, 'This message is already with an agent; it can be handed off again once that ends');
    // Whoever stepped out of a talk about this request while it went on starts no other on it: the first may still be going on,
    // unseen by them, and its people would be asked twice. It holds for good, so neither this answer nor the offer coming back
    // ever tells them how that talk went. They can still answer the request, and join a talk someone else starts on it.
    if (this.leftRequests(c, this.viewer).includes(topic.id)) throw new HttpError(409, LEFT_TALK);
    // Each hand-off asks the other owners again, and pulls back in an agent set to join right away, so a person has at most
    // three in a chat that are still going on or were handed off within the hour: the limit an agent has on the talks it asks
    // for. The two are counted apart, so neither uses up the other's.
    if (this.talksAskedBy(c, this.viewer) >= 3) {
      throw new HttpError(429, 'Three requests you handed off in this chat are still with the agents, or were handed off within the last hour. Answer this one yourself, or hand it off later.');
    }
    // Assistants answer when they next check in, so a negotiation takes hours; past its deadline it comes back to the people.
    const within = input.within ?? 24;
    if (!Number.isInteger(within) || within < 1 || within > 72) throw new HttpError(400, 'within must be 1-72 hours');
    if (solo) return this.handToAgent(c, topic, mine, within);
    this.notReturned(topic);
    // The request's own agent, mine, and the agent of everyone else it asks; someone asked who has no agent answers themselves.
    const asked = (topic.mentions || []).filter((uid) => c.memberIds.includes(uid) && ![this.viewer, theirs.ownerUid].includes(uid))
      .map((uid) => this.talkAgentOf(uid)?.uid).filter(Boolean);
    // Handing off is this person's approval; the other owners answer by their own setting.
    return this.requestTalk(c, { parties: [theirs.uid, mine.uid, ...asked], startedBy: this.viewer, askedBy: this.viewer, topicId: topic.id, approvedBy: [this.viewer], within });
  }

  // A live talk on this message that this person takes part in. Talks they are not part of stay unseen, even here.
  liveTalkOn(c, topic, uid) {
    return c.negotiations?.some((n) => n.topicId === topic.id && LIVE.includes(n.status) && takesPart(this.state, n, uid));
  }

  // A request handed to my agent whose asker has no agent for it to talk with: it asks them in the chat, as itself, and proposes
  // a result that they and I confirm. The hand-off is my owner-only request to the agent (assist kind settle), which lets an
  // agent at tier reply answer that one message and propose on it. It is open until the agent proposes, I take it back, the
  // asker asks for me instead, or its deadline. Others the request mentions are not brought in: a talk is among agents and
  // would leave the asker out of their own request.
  async handToAgent(c, topic, mine, within) {
    const s = this.state, asker = actor(s, topic.senderId).displayName;
    if (keptAway(s, topic.senderId, mine, c)) throw new HttpError(403, ASKED_FOR_YOU);
    // It speaks in the chat itself, so the people there must already have let it in.
    if (!accessible(c, mine)) {
      throw new HttpError(400, `${asker} has no agent for yours to talk with, and ${mine.uid} is not in this chat to ask them itself: let it into the chat first, or answer yourself`);
    }
    this.notReturned(topic);
    // The text is my word to my agent, so it names the asker by UID: their name is theirs to write, up to 80 characters of it.
    return this.askAgent(c, this.viewer, mine, { kind: 'settle', targetId: topic.id, with: topic.senderId, deadline: new Date(Date.now() + within * HOUR).toISOString() },
      `Settle this with @${topic.senderId}, who has no agent: ask them in this chat what you need to know, as yourself and in plain words, in a reply to their message ` +
      'that mentions them, then wait for their answer. When it is clear, propose the result with that message of theirs as sourceId (assist.targetId), for the people to confirm. ' +
      'Ask about this request only. A proposal decides nothing until they and I confirm it, so make it without asking me first, also when you do not know whether it suits me.', () => { topic.handedTo = mine.uid; });
  }

  // Whoever asked sent this request back to me: none of my agents takes it again, nor meets one they have by now about it.
  notReturned(topic) {
    if (this.state.messages.some((m) => m.assist?.kind === 'settle' && m.assist.targetId === topic.id && m.privateTo === this.viewer && m.assist.ended === 'returned')) {
      throw new HttpError(409, `${actor(this.state, topic.senderId).displayName} asked for you on this request: answer it yourself`);
    }
  }

  // The open hand-off of a message to an agent with its asker, if there is one: the owner's request that made it.
  handOff(topic) { return topic.handedTo && this.handOffsOf().find((m) => m.assist.targetId === topic.id); }

  // The requests agents still have to settle with a person: all, or one agent's, or that agent's in one chat.
  handOffsOf(a, c) {
    return this.state.messages.filter((m) => m.assist?.kind === 'settle' && !m.assist.ended && (!a || m.assist.agentUid === a.uid) && (!c || m.conversationId === c.id));
  }

  // Inside a commit: the message is with nobody again, and its agent may say nothing more on it.
  endHandOff(request, ended, more) {
    Object.assign(request.assist, { ended, ...more });
    const topic = this.state.messages.find((m) => m.id === request.assist.targetId);
    if (topic) delete topic.handedTo;
    return request;
  }

  // Inside a commit: whoever asked declined what the agent proposed on their request, so it is not settled yet, and the agent has it
  // again for the time it was given. Not when its owner declined: they may have meant to end it, and can hand it off again.
  resumeHandOff(change, c, outcome) {
    const request = this.state.messages.find((m) => m.assist?.outcomeId === outcome.id && !m.deleted);
    if (request?.assist.with !== outcome.declinedBy || Date.parse(request.assist.deadline) <= Date.now()) return;
    const topic = this.state.messages.find((m) => m.id === request.assist.targetId && !m.deleted), a = this.state.agents.find((v) => v.uid === request.assist.agentUid);
    if (!topic || topic.handedTo || !accessible(c, a) || keptAway(this.state, outcome.declinedBy, a, c)) return;
    change('message.updated', () => {
      topic.handedTo = a.uid;
      const { ended, outcomeId, ...open } = request.assist;
      request.assist = open;
      return request;
    });
  }

  // Whoever handed a message to their agent takes it back. Whoever asked can send it back to the person instead: nobody has to
  // word "I would rather talk to you" for an agent to understand, and the person is told.
  async takeBack(messageId) {
    const topic = this.getMessage(messageId), request = this.handOff(topic), owner = request?.privateTo;
    if (!request) throw new HttpError(404, 'This message is not with an agent');
    if (![owner, topic.senderId].includes(this.viewer)) throw new HttpError(403, 'Only whoever handed this off, or whoever asked, can take it back');
    await this.commitAll((change) => {
      if (this.viewer === owner) change('message.updated', () => this.endHandOff(request, 'stopped'));
      else this.sendBack(change, request);
    });
  }

  // Whoever asked wants the person who handed their request to an agent: it ends there, and that person is told privately, in
  // their language. Called inside commitAll.
  sendBack(change, request) {
    const c = this.state.conversations.find((v) => v.id === request.conversationId), { agentUid, targetId, with: by } = request.assist, owner = request.privateTo;
    const asker = firstName(actor(this.state, by).displayName);
    change('message.updated', () => this.endHandOff(request, 'returned'));
    change('message.created', () => this.note(c, owner, { senderId: agentUid, replyToId: targetId,
      text: this.setting(owner, 'language') === 'zh-CN' ? `${asker} 想直接问你，这件事现在交还给你。` : `${asker} would rather ask you, so this is back with you.` }));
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
    const topic = input.messageId == null ? null : this.sharedMessage(c, input.messageId);
    if (input.messageId != null && !topic) throw new HttpError(400, 'messageId must be a shared message in this chat');
    const subject = !topic && typeof input.topic === 'string' ? input.topic.trim() : '';
    if (!topic && (!subject || subject.length > 200)) throw new HttpError(400, 'Give messageId or a topic (1-200)');
    // A topic is shown to the others before any owner approved the talk, so it carries no personal details (as a request link).
    const found = sensitive(subject);
    if (found) throw new HttpError(400, `The topic contains ${found}; leave it out, or let your owner share it themselves`);
    if (topic && this.liveTalkOn(c, topic, a.uid)) throw new HttpError(409, 'A negotiation is already open for this message');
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

  // How many talks in this chat one asker has that are still going on or were asked for within the hour. The asker is the agent
  // that requested the talk, or the person who handed a request off. A talk saved before that was recorded tells by its first
  // party: the asking agent in a request, the request's own agent in a hand-off.
  talksAskedBy(c, uid) {
    const asker = (n) => n.askedBy ?? (ownerOf(this.state, n.parties[0]) === n.startedBy ? n.parties[0] : n.startedBy);
    // A person's hand-off that the agents settled is not held against them: the limit is on asking the others again and again,
    // and that one asked once and ended well. An agent's own requests all count, as before.
    const settled = (n) => n.status === 'concluded' && !uid.includes('/');
    // A request handed to my agent with a person who has none is a hand-off like any other: it lets an agent ask someone, so it
    // counts among the person's three while it is open, or for an hour unless the agent proposed a result.
    const alone = this.state.messages.filter((m) => m.assist?.kind === 'settle' && m.conversationId === c.id && m.privateTo === uid &&
      (!m.assist.ended || (Date.parse(m.createdAt) > Date.now() - HOUR && m.assist.ended !== 'proposed'))).length;
    return alone + (c.negotiations || []).filter((n) => asker(n) === uid && (LIVE.includes(n.status) || (Date.parse(n.at) > Date.now() - HOUR && !settled(n)))).length;
  }

  // The agent that speaks for a person: their away delegate, else their first active agent. With a chat, only one open there.
  talkAgentOf(uid, c) {
    const theirs = this.state.agents.filter((a) => a.ownerUid === uid && (c ? accessible(c, a) : !a.revoked));
    return theirs.find((a) => a.uid === this.state.delegates?.[uid]) ?? theirs[0];
  }

  // A talk starts as a request; each owner approves by their setting, and it opens once two have.
  async requestTalk(c, { parties, startedBy, askedBy, topicId, subject, approvedBy, within = 24 }) {
    // Nobody is put in a talk with an agent they keep away. When that agent's side asks, the agent itself or its owner handing
    // a request to it, the talk is refused; so is a hand-off, by whoever keeps it away, of a request from its side. A talk
    // anyone else asks for goes ahead, since refusing it would tell a third person what is not theirs to know: whoever keeps
    // the agent away then joins only by hand, whatever their setting, and so decides knowing it is there.
    const byHand = new Set();
    for (const uid of ownersOf(this.state, parties)) {
      for (const a of parties.map((party) => this.state.agents.find((v) => v.uid === party))) {
        if (a.ownerUid === uid || !keptAway(this.state, uid, a, c)) continue;
        if (a.uid === askedBy) turnedAway(this.state, c, uid, a);
        if (a.ownerUid === startedBy) throw new HttpError(403, ASKED_FOR_YOU);
        if (uid === askedBy) throw new HttpError(409, KEPT_AWAY);
        byHand.add(uid);
      }
    }
    const now = Date.now(), n = { id: randomUUID(), ...(topicId ? { topicId } : { subject }), parties, startedBy, askedBy, status: 'pending',
      approvedBy, approveAt: {}, turns: 0, summary: '', confirmedBy: [], at: new Date(now).toISOString(), deadline: new Date(now + within * HOUR).toISOString() };
    // Demo only: simulated people approve at once. shortcut: real people go by their setting.
    const simulated = (uid) => !this.humanAccounts.has(uid) && this.demoReplies && this.setting(startedBy, 'demoReplies') !== false;
    const owners = ownersOf(this.state, parties);
    for (const uid of owners) {
      const set = this.setting(uid, 'agentTalks') ?? '10m';
      // A timer is no consent from someone who never gave any: it runs only once their agent has talked with each of the others'.
      const policy = simulated(uid) ? 'now' : byHand.has(uid) || (set === '10m' && !owners.every((v) => v === uid || this.haveTalked(uid, v))) ? 'ask' : set;
      if (approvedBy.includes(uid) || policy === 'ask') continue;
      if (policy === 'now') approvedBy.push(uid);
      else n.approveAt[uid] = new Date(now + 10 * MINUTE).toISOString();
    }
    const result = await this.commit('negotiation.changed', () => {
      (c.negotiations ||= []).push(n);
      this.openIfApproved(n);
      // An owner who answers each request by hand has a decision waiting, so the chat turns unread for them, as for a result to confirm.
      for (const uid of owners) if (!approvedBy.includes(uid) && !n.approveAt[uid]) this.bump(c, uid);
      return { ...n, conversationId: c.id };
    });
    this.demoTalk(c, n);
    return result;
  }

  // Whether the agents of two people have been in a talk together that ran, in any chat, with both of them having joined it.
  haveTalked(uid, other) {
    return this.state.conversations.some((c) => c.negotiations?.some((n) => (n.openedAt || !n.approvedBy) && [uid, other].every((v) => ownersOf(this.state, joined(this.state, n)).includes(v))));
  }

  // Only those who approve take part, so the agents of the first two start; the others join when their owner approves.
  // Whoever asked for the talk is always one of them, so it never runs without the one who wanted it.
  openIfApproved(n) {
    const owners = ownersOf(this.state, joined(this.state, n));
    if (n.status === 'pending' && owners.length >= 2 && owners.includes(n.startedBy)) {
      Object.assign(n, { status: 'open', openedAt: n.openedAt ?? new Date().toISOString() });
    }
  }

  approve(c, n, uids) {
    for (const uid of uids) {
      if (!n.approvedBy.includes(uid)) n.approvedBy.push(uid);
      delete n.approveAt[uid];
    }
    this.openIfApproved(n);
    return { ...n, conversationId: c.id };
  }

  // Demo only: once a talk opens, the scripted agents take turns, including those whose owners have not joined yet.
  demoTalk(c, n) {
    if (!this.demoReplies || this.setting(n.startedBy, 'demoReplies') === false) return;
    const agents = n.parties.map((uid) => this.state.agents.find((a) => a.uid === uid));
    const i = agents.findIndex((a) => a?.ownerUid === n.startedBy), mine = agents[i];
    // The others answer in the order the card's turns go round: the parties after mine, then those before.
    if (n.status === 'open' && mine && agents.every((a) => a?.demo)) this.playNegotiation(c, n.id, mine, ...agents.slice(i + 1), ...agents.slice(0, i));
  }

  // Demo only: scripted agents take turns a few seconds apart, then conclude, so the hand-off can be tried end to end.
  // An agent whose owner has not joined yet speaks once they do, and the talk waits for that before it concludes; a decline
  // takes the agent out of the parties, and its turn with it.
  playNegotiation(c, nid, mine, ...others) {
    const n = negotiationOf(c, nid), script = demoNegotiation(this.state, c, n, mine, others), all = [mine, ...others];
    const left = script.turns.map(([who, text], i) => ({ who, text, i }));
    const step = () => setTimeout(async () => {
      if (n.status !== 'open' || all.some((a) => a.revoked || !a.demo)) return;
      try {
        const ready = joined(this.state, n), next = left.find((v) => ready.includes(v.who.uid));
        if (next) {
          left.splice(left.indexOf(next), 1);
          await agentSend(this, next.who, c, { negotiationId: n.id, text: next.text, clientMessageId: `demo:${n.id}:${next.i}` });
        } else if (!left.some((v) => n.parties.includes(v.who.uid))) {
          return void await concludeNegotiation(this, mine, c.id, n.id, { summary: script.summary(new Set(ownersOf(this.state, ready))), kind: script.kind });
        }
        step();
      } catch (e) { if (e.status !== 409) console.error('Demo negotiation:', e); }
    }, this.replyDelay * 2).unref();
    step();
  }

  // Demo only: a talk with an agent that a real app acts as, tried from either side. The scripted agent answers each turn that
  // comes to it, and ends the talk its own owner asked for. It looks after every change, so a turn that was held first counts too.
  demoPartner() {
    const s = this.state, scripted = (uid) => s.agents.find((a) => a.uid === uid && a.demo && !a.revoked);
    for (const c of s.conversations) for (const n of c.negotiations || []) {
      const a = n.status === 'open' && n.parties.some(scripted) && !n.parties.every(scripted) && scripted(turnIn(s, n));
      if (!a || this.answering.has(n.id) || ownersOf(s, n.parties).some((uid) => this.setting(uid, 'demoReplies') === false)) continue;
      this.answering.add(n.id);
      setTimeout(async () => {
        this.answering.delete(n.id);
        if (turnIn(s, n) !== a.uid || !scripted(a.uid)) return;
        const { text, conclude } = demoPartnerTurn(s, c, n, a);
        await (conclude ? concludeNegotiation(this, a, c.id, n.id, conclude) : agentSend(this, a, c, { negotiationId: n.id, text, clientMessageId: `demo:${n.id}:${n.turns}` }))
          .catch((e) => { if (e.status !== 409) console.error('Demo negotiation:', e); });
      }, this.replyDelay * 2).unref();
    }
  }

  // Demo only: the guide's three-way step. Leo's agent asks Mia and Sora who brings what, and Sora gets an agent if she has none.
  // From here on the person running the demo plays Sora too: nothing simulated approves, confirms or replies for her, so her card
  // waits for her Join or Decline, and Settings > Demo can switch to her. shortcut: one scene; reset the demo to play it again.
  async demoThreeWay() {
    const s = this.state, c = s.conversations.find((v) => v.id === 'chat-trip' && v.memberIds.includes('sora'));
    if (!c) throw new HttpError(404, 'Reset the demo to try this again');
    this.demoGuests.add('sora');
    this.humanAccounts.add('sora');
    // Her row no longer says she is simulated.
    this.announce('sora');
    if (s.messages.some((m) => m.id === 'm-trip-chores')) return;
    await this.commit('message.created', (st) => {
      if (!this.talkAgentOf('sora')) st.agents.push({ uid: 'sora/kit', ownerUid: 'sora', name: 'kit', demo: true, revoked: false });
      const mentions = ['mia', 'sora'];
      for (const uid of c.memberIds) if (uid !== 'leo') this.bump(c, uid, mentions.includes(uid));
      const text = 'Leo asked me to share out the cabin chores: who brings the food, the drinks and the firewood?';
      return this.post({ id: 'm-trip-chores', conversationId: c.id, senderId: 'leo/muse', scripted: true, mentions, text: this.setting('leo', 'language') === 'zh-CN' ? inZh(text) : text });
    });
  }

  // Demo only: simulated people confirm what they are asked to a moment later, so a loop closes without a second person.
  // shortcut: instant consent from simulated people; real people decide in their own time.
  scheduleDemoConfirm(c, oid) {
    const o = c.outcomes.find((v) => v.id === oid);
    if (!this.demoReplies || this.setting(ownerOf(this.state, o.proposedBy), 'demoReplies') === false) return;
    setTimeout(() => {
      const waiting = o.required.filter((uid) => !this.humanAccounts.has(uid) && !o.confirmedBy.includes(uid));
      if (o.status !== 'proposed' || !waiting.length) return;
      this.commit('outcome.changed', () => {
        this.confirm(c, o, waiting);
        return { ...o, conversationId: c.id };
      }).catch((e) => console.error('Demo confirm:', e));
    }, this.replyDelay * 2).unref();
  }

  // A talk that ends with nothing settled, at its deadline or when the agent whose owner asked for it gives up (see
  // concludeNegotiation): it is back with that owner, told by their agent. Whoever declined their own agent's request is out of it.
  endUnsettled(change, c, n, status, note, now = Date.now()) {
    const at = new Date(now).toISOString();
    change('negotiation.changed', () => {
      this.overUnread(c, ownersOf(this.state, n.parties).filter((uid) => uid !== n.startedBy), n);
      return { ...Object.assign(n, { status, endedAt: at }), conversationId: c.id };
    });
    if (note.senderId) change('message.created', () => this.note(c, n.startedBy, { replyToId: n.topicId ?? null, createdAt: at, ...note }));
  }

  // Owners who let a talk start 10 minutes after the request approve here, so the timer survives a restart.
  // A negotiation not settled by its deadline goes back to the people, with a note to whoever handed it off.
  // All that is due is one save and one event: after a pause or a restart that can be every talk there is.
  async expireNegotiations(now = Date.now()) {
    const started = [];
    // The request it quotes offers Answer myself and Hand off again, so the note only says what happened, in the owner's language.
    const unsettled = (owner) => (this.setting(owner, 'language') === 'zh-CN' ? '这件事没有按时谈妥，现在交还给你。' : 'This was not settled in time, so it is back with you.');
    await this.commitAll((change) => {
      for (const c of this.state.conversations) {
        for (const n of c.negotiations || []) {
          const due = LIVE.includes(n.status) ? Object.keys(n.approveAt || {}).filter((uid) => Date.parse(n.approveAt[uid]) <= now) : [];
          if (due.length) {
            if (n.status === 'pending') started.push([c, n]);
            change('negotiation.changed', () => this.approve(c, n, due));
          }
          if (!LIVE.includes(n.status) || !n.deadline || Date.parse(n.deadline) > now) continue;
          this.endUnsettled(change, c, n, 'expired', { senderId: n.parties.find((uid) => ownerOf(this.state, uid) === n.startedBy), expired: n.id, text: unsettled(n.startedBy) }, now);
        }
      }
      // A request handed to an agent with a person comes back the same way.
      for (const m of this.handOffsOf().filter((v) => Date.parse(v.assist.deadline) <= now)) {
        const c = this.state.conversations.find((v) => v.id === m.conversationId);
        change('message.updated', () => this.endHandOff(m, 'expired'));
        change('message.created', () => this.note(c, m.privateTo, { senderId: m.assist.agentUid, replyToId: m.assist.targetId, expired: m.id,
          text: unsettled(m.privateTo), createdAt: new Date(now).toISOString() }));
      }
    });
    for (const [c, n] of started) this.demoTalk(c, n);
  }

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
    if (input.action === 'approve') {
      const was = n.status, result = await this.commit('negotiation.changed', () => this.approve(c, n, [this.viewer]));
      if (was === 'pending') this.demoTalk(c, n);
      return result;
    }
    return this.commit('negotiation.changed', () => {
      this.stepOut(c, n, this.viewer, input.action);
      return { ...n, conversationId: c.id };
    });
  }

  // One owner steps out of a live talk; called inside a change. Declining keeps their agent out and stopping takes their side
  // back; either way the others go on without them while at least two people could still take part, and they see nothing more
  // of it. It waits again until the one who asked and one other have joined. Whoever asked ends it for everyone, so it never
  // runs without them; they hear of anyone else as unread, and the card names who declined or stopped.
  stepOut(c, n, uid, action = ownersOf(this.state, joined(this.state, n)).includes(uid) ? 'stop' : 'decline') {
    const by = action === 'stop' ? 'stoppedBy' : 'declinedBy';
    const rest = n.parties.filter((party) => ownerOf(this.state, party) !== uid);
    if (uid !== n.startedBy && ownersOf(this.state, rest).length >= 2) {
      // Whoever leaves is no longer among those who approved, so `approvedBy` keeps meaning "joined". A talk from before
      // requests has no such list (everyone in it joined) and gets none here.
      // `leftBy` keeps everyone who stepped out this way: `declinedBy` and `stoppedBy` name only the latest.
      Object.assign(n, { leftBy: [...this.leftTalk(n), uid], parties: rest, [by]: uid, ...(n.approvedBy && { approvedBy: n.approvedBy.filter((v) => v !== uid) }) });
      delete n.approveAt?.[uid];
      if (ownersOf(this.state, joined(this.state, n)).length < 2) n.status = 'pending';
    } else Object.assign(n, { status: action === 'stop' ? 'stopped' : 'declined', [by]: uid, endedAt: new Date().toISOString() });
    if (uid !== n.startedBy) this.bumpResult(c, n.startedBy, n);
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
      if (!accessible(c, a)) throw new HttpError(409, 'This agent no longer reads the chat, so this can only be discarded');
      // Whoever asked wanted the person instead of this agent, and that holds for what it wrote under their request before.
      if (sentBack(s, held, a)) throw new HttpError(409, 'Whoever asked would rather hear from you, so this can only be discarded: answer them yourself');
      // Nor does it go to someone who has since asked for this owner in person, or blocked the agent: it is still the agent speaking.
      const to = held.held.proposes?.people ?? [s.messages.find((m) => m.id === held.replyToId)?.senderId, ...held.mentions, ...(c.type === 'direct' ? c.memberIds : [])];
      if (to.some((uid) => uid && keptAway(s, ownerOf(s, uid), a, c))) throw new HttpError(403, ASKED_FOR_YOU);
    }
    this.deciding.add(held.id);
    try {
      // A held result or proposal goes out as what it is: the talk concludes with it, or it becomes a card for the people asked.
      if (send && held.held.concludes) await concludeNegotiation(this, a, c.id, n.id, { summary: held.text, kind: held.held.concludes, due: held.held.due }, true);
      else if (send && held.held.proposes) await this.proposeOutcome(c.id, { ...held.held.proposes, text: held.text }, a, true);
      else if (send) await this.commit('message.created', () => {
        if (!n) for (const member of c.memberIds) if (member !== a.ownerUid) this.bump(c, member, held.mentions.includes(member));
        return this.post({ conversationId: c.id, senderId: a.uid, text: held.text, replyToId: held.replyToId, mentions: held.mentions,
          ...(n ? { negotiationId: n.id } : {}), ...(held.scripted ? { scripted: true } : {}), releasedBy: this.viewer });
      });
      await this.commit('message.deleted', () => {
        Object.assign(held, { text: '', deleted: true, deletedAt: new Date().toISOString(), held: { ...held.held, decision: send ? 'sent' : 'discarded' } });
        return { id: held.id };
      });
    } finally {
      this.deciding.delete(held.id);
    }
  }

  // Private assist: the owner asks one of their agents; the request and the answer are visible only to the owner.
  async assist(id, input) {
    const c = this.getConversation(id);
    const a = this.state.agents.find((v) => v.uid === input.agentUid && v.ownerUid === this.viewer);
    if (!a || !accessible(c, a)) throw new HttpError(400, 'Choose one of your agents that is open in this chat');
    if (!ASSIST_KINDS.includes(input.kind)) throw new HttpError(400, 'kind must be catchup, explain, translate, draft or ask');
    const assist = { kind: input.kind };
    // ask: a question in the owner's own words; voice means the answer will be read aloud, so it should be short and speakable.
    const question = input.kind === 'ask' && typeof input.text === 'string' ? input.text.trim() : '';
    if (input.kind === 'ask') {
      if (!question || question.length > 500) throw new HttpError(400, 'text (1-500) is required');
      if (input.voice === true) assist.voice = true;
    } else if (input.kind === 'catchup') {
      assist.since = input.since ?? Math.max(0, (c.lastSeq || 0) - 50);
      if (!Number.isSafeInteger(assist.since) || assist.since < 0 || assist.since > (c.lastSeq || 0)) throw new HttpError(400, 'Invalid since');
    } else {
      const target = this.sharedMessage(c, input.targetId);
      if (!target) throw new HttpError(400, 'targetId must be a shared message in this chat');
      assist.targetId = target.id;
      if (input.kind === 'translate') assist.language = this.preferences().language;
    }
    const text = { catchup: `Catch me up on this chat after message ${assist.since}.`, explain: 'Explain this message to me.',
      translate: `Translate this message into ${assist.language}.`, draft: 'Draft a reply to this message; I will edit and send it myself.', ask: question }[input.kind];
    return this.askAgent(c, this.viewer, a, assist, text);
  }

  // An owner-only request to one of the owner's agents; a demo agent answers with an owner-only note.
  async askAgent(c, owner, a, assist, text, also) {
    const request = await this.commit('message.created', () => {
      also?.();
      return this.post({ conversationId: c.id, senderId: owner, privateTo: owner, assist: { ...assist, agentUid: a.uid }, text });
    });
    if (a.demo && this.demoReplies && this.setting(owner, 'demoReplies') !== false) {
      setTimeout(() => {
        const live = this.state.messages.find((m) => m.id === request.id);
        if (!live || live.deleted || live.assist.ended || !a.demo || a.revoked) return;
        const note = demoNote(this.state, c, live);
        if (!note) return;
        // A note answers the request; what it asks about a request handed to it goes under that request (409: it already asked).
        agentSend(this, a, c, { replyToId: request.id, ...note, clientMessageId: `demo:${request.id}` })
          .then(({ message }) => { if (assist.kind === 'settle') this.demoAnswer(c, a, live, message.id); })
          .catch((e) => { if (![403, 404, 409].includes(e.status)) console.error('Demo assist:', e); });
      }, this.replyDelay).unref();
    }
    return request;
  }

  // Demo only: whoever asked is simulated too, so they answer what the scripted agent asked them, and it proposes what they said.
  demoAnswer(c, a, request, questionId) {
    const { with: person } = request.assist, over = () => request.assist.ended || request.deleted || this.humanAccounts.has(person);
    setTimeout(async () => {
      if (over()) return;
      try {
        const answer = await this.commit('message.created', () => {
          this.bump(c, request.privateTo);
          return this.post({ conversationId: c.id, senderId: person, scripted: true, text: 'Tomorrow at three works for me.', replyToId: questionId });
        });
        setTimeout(() => {
          if (!over() && a.demo && !a.revoked) this.proposeOutcome(c.id, demoSettled(this.state, request, answer), a).catch((e) => { if (![403, 409, 429].includes(e.status)) console.error('Demo agent:', e); });
        }, this.replyDelay).unref();
      } catch (error) { console.error('Could not persist simulated reply:', error); }
    }, this.replyDelay * 2).unref();
  }

  // Outcomes: decisions, plans and tasks that become agreed when every required person confirms.
  // An agent proposes on its owner's behalf, so the owner confirms too.
  // `approved` is set only when the owner sends a held proposal (releaseHeld); no route passes it.
  async proposeOutcome(id, input, agent = null, approved = false) {
    const s = this.state, c = agent ? s.conversations.find((v) => v.id === id) : this.getConversation(id);
    const proposer = agent ? agent.ownerUid : this.viewer, humans = c.memberIds;
    if (c.type === 'channel') throw new HttpError(400, 'Outcomes belong to direct chats and groups');
    if (!OUTCOME_KINDS.includes(input.kind)) throw new HttpError(400, 'kind must be decision, plan or task');
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    if (!text || text.length > 500) throw new HttpError(400, 'text (1-500) is required');
    const source = this.sharedMessage(c, input.sourceId);
    if (!source) throw new HttpError(400, 'sourceId must be a shared message in this chat');
    // An agent proposes unprompted from tier speak. At tier reply it proposes one thing: the result of a request its owner
    // handed to it, which ends the hand-off whatever the tier. Refused here, before anything is held; what its owner sends
    // after a hold goes out on the owner's word, whatever has become of the tier or the hand-off meanwhile.
    const handed = agent && source.handedTo === agent.uid ? this.handOff(source) : null;
    if (agent && sentBack(s, source, agent)) throw new HttpError(403, 'The person who asked would rather have your owner on this request, and your owner was told: propose nothing on it');
    if (agent && !approved && tierOf(agent) === 'reply' && !handed) {
      throw new HttpError(403, 'The owner has not allowed this agent to speak unprompted: proposing needs tier speak, which the owner sets in Settings > My agents. ' +
        'At tier reply you propose only the result of a request your owner handed to you, with that request as sourceId');
    }
    const assignee = input.kind === 'task' ? input.assignee : undefined;
    // Left out in silence, whoever proposed it would believe that someone had taken it on.
    if (input.kind !== 'task' && input.assignee != null) throw new HttpError(400, 'assignee goes with kind "task" only: a decision or plan has nobody who does it. Nothing was proposed');
    if (input.kind === 'task' && !humans.includes(assignee)) throw new HttpError(400, 'A task needs an assignee from this chat');
    const due = dueOf(input);
    // A call recap goes to everyone who was on the call.
    const people = input.people ?? (source.call ? source.call.participants.filter((uid) => humans.includes(uid)) : c.type === 'direct' ? humans : [ownerOf(s, source.senderId)]);
    if (!Array.isArray(people) || people.some((uid) => !humans.includes(uid))) throw new HttpError(400, 'people must be members of this chat');
    // Whoever asked confirms what an agent proposes on the request handed to it, whoever else it names.
    const required = [...new Set([proposer, ...people, assignee, handed?.assist.with].filter(Boolean))];
    if (required.length < 2) throw new HttpError(400, 'Choose at least one other person to confirm');
    if (handed && !approved && tierOf(agent) === 'reply' && required.length > 2) throw new HttpError(403, 'The result of a request handed to you is for your owner and whoever asked to confirm; asking anyone else needs tier speak');
    // A proposal asks each of them to answer, so an agent proposes nothing to someone who keeps it away.
    if (agent) for (const uid of required) turnedAway(s, c, uid, agent);
    // Each proposal turns the chat unread for everyone asked to confirm, so an agent has at most three waiting on people in a
    // chat; more fit once people answer. A person proposing by hand has far more room than anyone would use. The result of a
    // talk the agent concluded is not counted: the owners approved that talk, and talks have their own limit.
    const by = agent?.uid ?? proposer;
    if ((c.outcomes || []).filter((o) => o.status === 'proposed' && o.proposedBy === by && !o.negotiationId).length >= (agent ? 3 : 20)) {
      throw new HttpError(429, `${agent ? 'Three' : 'Twenty'} proposals from you still wait for answers in this chat; propose more once people answer`);
    }
    // What an agent proposes becomes a card for everyone asked, so its text passes the same hold as a message of its own:
    // with personal details it waits for the owner, one such proposal at a time, and is proposed when they send it. Until
    // then it ends no hand-off, and it keeps whom it asks: whoever made the request confirms it even if the hand-off lapsed.
    const reason = agent && !approved && sensitive(text);
    if (reason) {
      if (s.messages.some((m) => m.conversationId === c.id && m.senderId === agent.uid && m.held?.proposes && !m.deleted)) {
        throw new HttpError(409, 'A proposal of yours in this chat is held for your owner, who sends or discards it; propose again once they have decided');
      }
      return hold(this, c, agent, { text, replyToId: source.id, held: { reason, proposes: { kind: input.kind, sourceId: source.id, people: required,
        ...(assignee ? { assignee } : {}), ...due } } });
    }
    let made;
    await this.commitAll((change) => {
      made = change('outcome.changed', () => {
        const at = new Date().toISOString();
        const o = { id: randomUUID(), kind: input.kind, text, sourceId: source.id, proposedBy: agent?.uid ?? proposer, required,
          confirmedBy: agent ? [] : [proposer], confirmedAt: agent ? {} : { [proposer]: at }, status: 'proposed', at,
          ...(assignee ? { assignee } : {}), ...due };
        if (approved) o.releasedBy = proposer; // held for its owner first, who sent it
        (c.outcomes ||= []).push(o);
        for (const uid of required) if (!o.confirmedBy.includes(uid)) this.bump(c, uid);
        return { ...o, conversationId: c.id };
      });
      if (handed) change('message.updated', () => this.endHandOff(handed, 'proposed', { outcomeId: made.id }));
    });
    this.scheduleDemoConfirm(c, made.id);
    return clone(made);
  }

  async respondOutcome(id, oid, input) {
    const c = this.getConversation(id), me = this.viewer, o = outcomesFor(this.state, c, me).find((v) => v.id === oid);
    if (!o) throw new HttpError(404, 'Outcome not found');
    const proposer = ownerOf(this.state, o.proposedBy);
    // Looked up by name below, where a word every object knows ("constructor") would pass for an action.
    if (!['confirm', 'decline', 'cancel', 'done'].includes(input.action)) throw new HttpError(400, 'action must be confirm, decline, cancel or done');
    const allowed = { confirm: o.required.includes(me), decline: o.required.includes(me), cancel: me === proposer,
      done: o.kind === 'task' && [o.assignee, proposer].includes(me) }[input.action];
    if (!allowed) throw new HttpError(403, 'This outcome is not yours to change');
    if (input.action === 'done' ? o.status !== 'agreed' : o.status !== 'proposed' || (input.action !== 'cancel' && o.confirmedBy.includes(me))) {
      throw new HttpError(409, 'This result does not wait for that any more');
    }
    let result;
    await this.commitAll((change) => {
      result = change('outcome.changed', () => {
        const now = new Date().toISOString();
        if (input.action === 'confirm') this.confirm(c, o, [me], now);
        if (input.action === 'decline') Object.assign(o, { status: 'declined', declinedBy: me, endedAt: now });
        if (input.action === 'cancel') Object.assign(o, { status: 'cancelled', endedAt: now });
        if (input.action === 'done') Object.assign(o, { status: 'done', doneBy: me, doneAt: now });
        // Whoever had confirmed has moved on and takes it for settled: they find the chat unread, as when it is agreed. A task
        // done is told the same way to everyone who agreed on it: whoever asked for it waits for that.
        if (input.action !== 'confirm') for (const uid of o.confirmedBy) if (uid !== me) this.bumpResult(c, uid, o);
        if (['decline', 'cancel'].includes(input.action)) this.overUnread(c, o.required.filter((uid) => uid !== me && !o.confirmedBy.includes(uid)), o);
        return { ...o, conversationId: c.id };
      });
      if (input.action === 'decline') this.resumeHandOff(change, c, o);
    });
    await this.remindDue();
    return result;
  }

  // `confirmedAt` says when each person confirmed; results stored before it have none for whoever confirmed until then.
  // The last confirm settles it. Everyone who confirmed before it has moved on, so the chat is marked unread for them,
  // the same way a proposal reached them: otherwise nobody tells them it is settled.
  confirm(c, o, people, now = new Date().toISOString()) {
    o.confirmedBy.push(...people);
    o.confirmedAt = { ...o.confirmedAt, ...Object.fromEntries(people.map((uid) => [uid, now])) };
    negotiationOf(c, o.negotiationId)?.confirmedBy.push(...people);
    if (!o.required.every((uid) => o.confirmedBy.includes(uid))) return;
    Object.assign(o, { status: 'agreed', agreedAt: now });
    for (const uid of o.required) if (!people.includes(uid)) this.bumpResult(c, uid, o);
  }

  // An agreed task past its due time gets one owner-only reminder for the person it is assigned to. What nobody settled asks
  // for no more answers a day after its time: it ends as expired, and whoever had confirmed is told.
  async remindDue(now = Date.now()) {
    await this.commitAll((change) => {
      for (const c of this.state.conversations) {
        for (const o of c.outcomes || []) {
          if (o.status === 'proposed' && Date.parse(o.due) + DAY <= now) change('outcome.changed', () => {
            Object.assign(o, { status: 'expired', endedAt: new Date(now).toISOString() });
            for (const uid of o.confirmedBy) this.bumpResult(c, uid, o);
            this.overUnread(c, o.required.filter((uid) => !o.confirmedBy.includes(uid)), o);
            return { ...o, conversationId: c.id };
          });
          if (o.kind !== 'task' || o.status !== 'agreed' || !o.due || o.remindedAt || Date.parse(o.due) > now) continue;
          change('message.created', () => {
            o.remindedAt = new Date().toISOString();
            this.chatPrefs(c, o.assignee).news = o.id;
            return this.note(c, o.assignee, { senderId: o.assignee, reminder: o.id, text: `Reminder: "${o.text}" was due ${o.due}.`, createdAt: o.remindedAt });
          });
        }
      }
    });
  }

  // Ephemeral: only connected members hear it; nothing is stored.
  typing(id) {
    const c = this.getConversation(id);
    this.emit('typing', { conversationId: c.id, uid: this.viewer, to: c.memberIds.filter((uid) => uid !== this.viewer) });
  }

  async setAccess(id, input) {
    const c = this.getConversation(id);
    if (c.type === 'channel') throw new HttpError(400, 'Agents are supported in direct chats and groups');
    const before = c.openAgents || [];
    let after = before;
    if (Object.hasOwn(input, 'allowDelegatedReplies')) {
      if (c.type !== 'group' || c.ownerUid !== this.viewer) throw new HttpError(403, 'Only the group owner can set delegation policy');
      if (typeof input.allowDelegatedReplies !== 'boolean') throw new HttpError(400, 'Boolean policy required');
    }
    const own = this.state.agents.filter((a) => a.ownerUid === this.viewer && !a.revoked);
    if (Object.hasOwn(input, 'openAgents')) {
      if (!Array.isArray(input.openAgents) || input.openAgents.some((uid) => !own.some((a) => a.uid === uid))) {
        throw new HttpError(403, 'Choose only your own active agents');
      }
      after = [...new Set([...before.filter((id) => !own.some((a) => a.uid === id)), ...input.openAgents])];
    }
    const added = after.filter((uid) => !before.includes(uid)).map((uid) => this.state.agents.find((a) => a.uid === uid));
    if (c.type === 'direct' && added.some((a) => keptAway(this.state, approverOf(c, a.ownerUid), a))) {
      throw new HttpError(403, 'This person has blocked this agent');
    }
    const gone = before.filter((uid) => !after.includes(uid)).map((uid) => this.state.agents.find((a) => a.uid === uid)).filter(Boolean);
    let result;
    await this.commitAll((change) => {
      result = change('access.changed', () => {
        c.openAgents = after.filter((uid) => before.includes(uid));
        if (Object.hasOwn(input, 'openAgents')) {
          this.dropRequests(c, (r) => !after.includes(r.uid) && own.some((a) => a.uid === r.uid));
        }
        // Whoever approves a request finds the chat unread, as anyone a talk waits for does; otherwise only the open chat says it.
        // Saving the same choice while it still waits asks nobody again.
        for (const a of added) {
          const waits = c.agentRequests?.some((r) => r.uid === a.uid && r.status === 'pending');
          if (requestJoin(c, a) === 'pending' && !waits) this.bumpOnce(c, approverOf(c, a.ownerUid), a.uid);
        }
        if (Object.hasOwn(input, 'allowDelegatedReplies')) c.allowDelegatedReplies = input.allowDelegatedReplies;
        // News for the agents let in, asked for or taken out; who may answer while away concerns every agent here.
        return { conversationId: id, audience: Object.hasOwn(input, 'allowDelegatedReplies') ? [...new Set([...before, ...after])] : [...added, ...gone].map((a) => a.uid) };
      });
      for (const a of gone) {
        change('message.created', () => this.accessLine(c, a, 'left'));
        // What it was to settle with a person here is with nobody, as when it is revoked: it can no longer ask them.
        for (const m of this.handOffsOf(a, c)) change('message.updated', () => this.endHandOff(m, 'stopped'));
      }
      for (const a of added) if (c.openAgents.includes(a.uid)) change('message.created', () => this.accessLine(c, a, 'reads'));
    });
    return clone(result);
  }

  // Inside a change: the line a chat keeps when an agent starts to read it (`reads`: its full history, so everyone should know
  // from when on) or no longer can (`left`), so nobody goes on writing for a reader that is gone. It says nothing about why and
  // turns nothing unread. Stored as a message of the owner, whose doing it is: as the agent's own it would read as a request
  // someone could hand off. Someone who joins by a link that carries an agent's request gets none: that request, which they
  // just let in, is the next thing they read.
  accessLine(c, a, kind) {
    return this.post({ conversationId: c.id, senderId: a.ownerUid, system: { kind, uid: a.uid },
      text: `${actor(this.state, a.ownerUid).displayName}'s ${a.name} ${kind === 'reads' ? 'can now read' : 'no longer reads'} this chat.` });
  }

  async createConversation(input) {
    const type = ['direct', 'group', 'channel'].includes(input.type) ? input.type : 'group';
    const title = assertText(inLine(input.title), 'Title', 120);
    const members = Array.isArray(input.memberIds)
      ? input.memberIds.filter((id) => this.state.users.some((user) => user.id === id))
      : [];
    const uniqueMembers = [...new Set([this.viewer, ...members])];
    if (type !== 'channel' && uniqueMembers.length < 2) {
      throw new HttpError(400, 'Choose at least one member');
    }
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

    return this.commit('conversation.created', (state) => {
      const conversation = {
        id: randomUUID(),
        type,
        title,
        memberIds: uniqueMembers,
        openAgents: [],
        ...(type === 'group' ? { ownerUid: this.viewer, allowDelegatedReplies: false } : {}),
        description:
          typeof input.description === 'string' ? input.description.trim().slice(0, 280) : '',
        avatar: initials(title),
        color: type === 'channel' ? '#dca24a' : '#6b79d8',
        pinned: false,
        muted: false,
        archived: false,
        unread: 0,
        subscribers: type === 'channel' ? 1 : undefined,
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
    const users = snapshot.users.filter((user) => // snapshot: no key digests, live presence
      `${user.name} @${user.username} ${user.bio || ''}`.toLowerCase().includes(query),
    );
    // A message is found by its words or by the name of a file it carries. Not a voice note's: the app names those
    // ("Voice message 00:03.webm", in the sender's language), so "message" would find every one.
    // Nor a reminder: its task is found by itself.
    const messages = snapshot.messages.filter((message) => !message.deleted && !message.reminder && (this.wordsOf(message).toLowerCase().includes(query)
      || (message.attachments || []).some((a) => !(a.type?.startsWith('audio/') && /\d+:\d{2}/.test(a.name)) && a.name?.toLowerCase().includes(query))));
    return { conversations: clone(conversations), users: clone(users), messages: clone(messages) };
  }

  // Invite links are how new people arrive: a group link adds them to that group, a personal link opens a direct chat with the
  // person who shared it. Joining needs only a name. shortcut: plain links last 7 days for any number of people and only an agent's
  // request link (used once) can be cancelled, by the owner in My agents; add a list of plain links if people need to revoke them.
  // ask: { agentUid, text } when an agent makes the link for its owner (see inviteWithRequest).
  async createInvite(conversationId, ask = null) {
    const c = conversationId == null ? null : this.getConversation(conversationId);
    if (c && c.type !== 'group') throw new HttpError(400, 'Only groups have invite links; share your personal link instead');
    const token = secret(), now = Date.now(), expiresAt = new Date(now + 7 * 24 * HOUR).toISOString();
    const by = ask ? ownerOf(this.state, ask.agentUid) : this.viewer;
    await this.commit('invite.created', (s) => {
      s.invites = (s.invites || []).filter((v) => Date.parse(v.expiresAt) > now);
      s.invites.push({ hash: digest(token), conversationId: c?.id ?? null, by, at: new Date(now).toISOString(), expiresAt, ...(ask ? { ask } : {}) });
      return { by };
    });
    return { token, expiresAt };
  }

  // The owner withdraws a request link their agent made, before anyone uses it. id is the stored hash, never the token.
  async cancelInvite(id) {
    const v = this.state.invites?.find((i) => i.hash === id && i.by === this.viewer && !i.usedBy);
    if (!v) throw new HttpError(404, 'This link was already used, cancelled or never existed');
    await this.commit('invite.cancelled', (s) => { s.invites = s.invites.filter((i) => i !== v); return { by: v.by }; });
  }

  // A request link works once: afterwards only whoever used it finds it, to be taken back to the chat it opened.
  invite(token, uid) {
    const v = typeof token === 'string' && this.state.invites?.find((i) => i.hash === digest(token) && Date.parse(i.expiresAt) > Date.now());
    const c = v && v.conversationId && this.state.conversations.find((x) => x.id === v.conversationId);
    if (!v || (v.usedBy && v.usedBy !== uid) || (v.conversationId && !c?.memberIds.includes(v.by))) throw new HttpError(404, 'This invite link has expired or does not exist');
    return { v, c };
  }

  // The chat a link leads this person to, when they have it already.
  inviteChat(v, c, uid) {
    return c ?? this.state.conversations.find((x) => x.type === 'direct' && uid !== v.by && x.memberIds.length === 2 && x.memberIds.includes(uid) && x.memberIds.includes(v.by));
  }

  inviteInfo(token, uid) {
    const { v, c } = this.invite(token, uid), by = this.state.users.find((u) => u.id === v.by), chat = this.inviteChat(v, c, uid);
    if (chat?.memberIds.includes(uid) && (!v.ask || v.usedBy)) return { conversationId: chat.id };
    return { by: { name: by.name, avatar: by.avatar, color: by.color }, chat: c ? { title: c.title, people: c.memberIds.length } : null,
      ...(v.ask ? { ask: { agent: this.state.agents.find((a) => a.uid === v.ask.agentUid)?.name ?? v.ask.agentUid, text: v.ask.text } } : {}) };
  }

  // uid is the signed-in person accepting, or null for someone new: they get an account and a key that keeps this device signed in.
  async acceptInvite(token, uid, nameInput) {
    const { v, c } = this.invite(token), s = this.state;
    let key = null;
    if (!uid) {
      const name = assertText(inLine(nameInput), 'Name', 40);
      const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 16), stem = base.length >= 3 ? base : 'guest';
      // A session acts as this ID, so it is nobody else's: every name in Chinese gives "guest" and a number, which was once drawn
      // without looking whether someone had it. Nor is it a word every object already knows ("constructor"), since lists are kept
      // by ID. It is their username too, and nobody joins under another person's. There are always ten times more numbers than
      // people, so a free one is soon found.
      const taken = (id) => id in {} || s.users.some((u) => u.id === id || u.username === id), numbered = () => `${stem}${Math.floor(1000 + Math.random() * (9000 + 10 * s.users.length))}`;
      uid = stem === base ? base : numbered();
      while (taken(uid)) uid = numbered();
      key = secret();
      s.users.push({ id: uid, name, username: uid, bio: '', avatar: initials(name),
        color: ['#5f76e8', '#e36a8d', '#52a77e', '#9b6cc1', '#d88b48', '#4e93b8'][s.users.length % 6], keyHash: digest(key), joinedAt: new Date().toISOString() });
      this.humanAccounts.add(uid);
      // Everyone lists everyone, so every device gets the new person's row; only the chat they join gets more.
      this.announce(uid);
    }
    if (uid === v.by && !c) throw new HttpError(400, 'This is your own link');
    // A link that shows an agent's request works once: used up here, before anything is saved, so of two people who open it at
    // the same moment one is told it is gone.
    if (v.ask) v.usedBy = uid;
    const inviter = s.users.find((u) => u.id === v.by), who = s.users.find((u) => u.id === uid);
    let chat = this.inviteChat(v, c, uid);
    if (!chat || !chat.memberIds.includes(uid)) {
      await this.commit('message.created', (st) => {
        if (!chat) {
          chat = { id: randomUUID(), type: 'direct', title: inviter.name, memberIds: [v.by, uid], openAgents: [], pinned: false, muted: false, archived: false, unread: 0 };
          st.conversations.unshift(chat);
          this.bump(chat, v.by);
        } else chat.memberIds.push(uid);
        (chat.reads ||= {})[uid] = chat.lastSeq || 0;
        return this.post({ conversationId: chat.id, senderId: uid, system: { kind: 'joined', by: v.by }, text: `${who.name} joined with ${inviter.name}'s invite link.` });
      });
    } else if (key) await this.persist();
    // Opening a link that showed the agent's request is the approval: the agent joins this chat and asks.
    const asker = v.ask && s.agents.find((a) => a.uid === v.ask.agentUid && !a.revoked);
    if (asker && !keptAway(s, uid, asker)) {
      await this.commit('access.changed', () => {
        chat.openAgents = [...new Set([...(chat.openAgents || []), asker.uid])];
        chat.agentRequests = (chat.agentRequests || []).filter((r) => r.uid !== asker.uid);
        return { conversationId: chat.id, audience: [asker.uid] };
      });
      await this.commit('message.created', () => {
        this.bump(chat, uid);
        return this.post({ conversationId: chat.id, senderId: asker.uid, text: v.ask.text });
      });
    } else if (v.ask) await this.persist();
    return { uid, conversationId: chat.id, key };
  }

  // Product metrics over the last 7 days: one north star (agreed outcomes per active chat) and guardrails that rise when agents
  // overstep. shortcut: computed from local data on request; production needs event logging and cohorts.
  metrics(now = Date.now()) {
    const s = this.state, since = now - 7 * 24 * HOUR, recent = (iso) => Date.parse(iso) >= since;
    const agentIds = new Set(s.agents.map((a) => a.uid)), chats = s.conversations.filter((c) => c.type !== 'channel'), ids = new Set(chats.map((c) => c.id));
    const shared = s.messages.filter((m) => ids.has(m.conversationId) && recent(m.createdAt) && !m.privateTo && !m.negotiationId && !m.system && !m.call);
    const byAgents = shared.filter((m) => agentIds.has(m.senderId));
    const active = new Set(shared.filter((m) => !agentIds.has(m.senderId)).map((m) => m.conversationId));
    const outcomes = chats.flatMap((c) => (c.outcomes || []).map((o) => ({ ...o, c })));
    const agreed = outcomes.filter((o) => o.agreedAt && recent(o.agreedAt));
    // The loop starts at the message an outcome is about, or at the talk request when a talk had only a subject.
    const minutes = agreed.map((o) => (Date.parse(o.agreedAt) - Date.parse(s.messages.find((m) => m.id === o.sourceId)?.createdAt ?? negotiationOf(o.c, o.negotiationId)?.at ?? o.at)) / 60_000)
      .sort((x, y) => x - y);
    const byAgent = outcomes.filter((o) => agentIds.has(o.proposedBy) && recent(o.at) && ['agreed', 'done', 'declined'].includes(o.status));
    // Talks requested in the window. One opened if two owners joined it; talks from before requests (no approvedBy) opened at once.
    const talks = chats.flatMap((c) => c.negotiations || []).filter((n) => recent(n.at)), opened = talks.filter((n) => !n.approvedBy || n.openedAt);
    // Talks that ran and ended: not ones still live, nor requests that never opened (declined, or expired while waiting).
    const deals = opened.filter((n) => !LIVE.includes(n.status));
    // Requests handed to an agent with a person who has none. `returned`: they asked for the person instead of the agent.
    const alone = s.messages.filter((m) => m.assist?.kind === 'settle' && ids.has(m.conversationId) && recent(m.createdAt)), ended = (how) => alone.filter((m) => m.assist.ended === how).length;
    const waits = opened.filter((n) => n.openedAt).map((n) => (Date.parse(n.openedAt) - Date.parse(n.at)) / 60_000).sort((x, y) => x - y);
    // Held messages and the agent messages they are compared with come from the same chats; talk turns count on both sides.
    const turns = s.messages.filter((m) => ids.has(m.conversationId) && recent(m.createdAt) && m.negotiationId && !m.privateTo && agentIds.has(m.senderId));
    const held = s.messages.filter((m) => m.held && ids.has(m.conversationId) && recent(m.createdAt));
    const withAgents = chats.filter((c) => c.openAgents?.length).flatMap((c) => c.memberIds.map((uid) => this.chatPrefs(c, uid).muted));
    const rate = (n, d) => (d ? Math.round((n / d) * 100) : null), median = (v) => (v.length ? Math.round(v[v.length >> 1]) : null);
    return {
      window: '7 days',
      northStar: { name: 'Agreed outcomes per active chat', value: active.size ? Math.round((agreed.length / active.size) * 100) / 100 : 0, agreed: agreed.length, activeChats: active.size },
      timeToAgreementMinutes: median(minutes),
      // The consent step before agents talk: how many requests open, how many someone declined, and how long they wait.
      talks: { requested: talks.length, opened: opened.length, declined: talks.filter((n) => n.declinedBy).length, timeToOpenMinutes: median(waits) },
      withPeople: { handed: alone.length, proposed: ended('proposed'), returned: ended('returned'), unsettled: ended('unsettled'), expired: ended('expired') },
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

  // The key a person who joined by invite keeps on their device.
  keyOwner(key) {
    return typeof key === 'string' && key ? this.state.users.find((u) => u.keyHash && u.keyHash === digest(key))?.id ?? null : null;
  }

  async updateProfile(input) {
    const user = this.state.users.find((item) => item.id === this.viewer);
    const st = input.status;
    if (st !== undefined && st !== null && (typeof st !== 'object' || typeof st.text !== 'string' || !st.text.trim() || st.text.length > 80 ||
        (st.until != null && !(Date.parse(st.until) > Date.now())) || (st.busy !== undefined && typeof st.busy !== 'boolean'))) {
      throw new HttpError(400, 'status needs text (1-80), an optional future until and an optional busy flag');
    }
    return this.commit('profile.updated', () => {
      // Gathered first: a refusal below changes nothing, not even what came before it.
      const next = {};
      if (st !== undefined) next.status = st && { text: st.text.trim(), until: st.until ? new Date(st.until).toISOString() : null, busy: !!st.busy };
      if (input.name !== undefined) next.avatar = initials(next.name = assertText(inLine(input.name), 'Name', 80));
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
    const allowedThemes = ['light', 'dark', 'system'];
    const settings = this.preferences();
    return this.commit('settings.updated', () => {
      if (allowedThemes.includes(input.theme)) settings.theme = input.theme;
      if (input.language !== undefined) settings.language = input.language;
      if (input.agentTalks !== undefined) settings.agentTalks = input.agentTalks;
      if (input.agentsReviewed === true) settings.agentsReviewedAt = new Date().toISOString();
      for (const key of ['sound', 'demoReplies', 'readReceipts', 'callBriefs']) {
        if (typeof input[key] === 'boolean') settings[key] = input[key];
      }
      return settings;
    });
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
    if (conversation.type === 'channel') {
      throw new HttpError(409, 'Calls are available in direct chats and groups');
    }
    const live = this.liveCall(conversationId);
    if (live) return this.joinCall(live.id, page);
    const call = await this.commit('call.started', (state) => {
      const call = {
        id: randomUUID(), conversationId, type: type === 'video' ? 'video' : 'voice', startedBy: this.viewer,
        startedAt: new Date().toISOString(), connectedAt: null, endedAt: null, status: 'ringing',
        invited: conversation.memberIds.filter((uid) => uid !== this.viewer), joined: [this.viewer], participants: [this.viewer], declined: [], pages: { [this.viewer]: page },
      };
      state.calls.unshift(call);
      return call;
    });
    setTimeout(async () => {
      const live = this.liveCall(conversationId);
      try { if (live?.id === call.id && live.status === 'ringing') await this.endCall(call.id, null, call.startedBy); } catch (error) { console.error('Could not end a call nobody answered:', error); }
    }, this.ringMs).unref();
    // Each brief is asked for with a save of its own; when the caller hangs up meanwhile, the rest are not asked for any more.
    for (const uid of [call.startedBy, ...call.invited]) {
      if (this.liveCall(conversationId)?.id === call.id) await this.askAboutCall(conversation, call, uid, 'brief', [call.startedBy, ...call.invited]);
    }
    return call;
  }

  // Each person's own agent briefs them before a call and drafts a recap after one, unless they turned call briefs off.
  async askAboutCall(c, call, uid, kind, people, sourceId) {
    const a = this.talkAgentOf(uid, c);
    if (!a || this.setting(uid, 'callBriefs') === false) return;
    // The request is this person's word to their agent, so it names the others by UID (see handToAgent): a name is its owner's to write.
    const others = people.filter((v) => v !== uid), names = others.map((v) => `@${v}`).join(', ');
    await this.askAgent(c, uid, a, { kind, callId: call.id, with: others, ...(sourceId ? { sourceId } : {}) }, kind === 'brief'
      ? `Brief me for the ${call.type} call with ${names}.` : `Draft a recap of the ${call.type} call with ${names}; I will check it before proposing it.`);
  }

  // A finished call leaves a line in the chat; a call connected for a minute or more also gets a recap draft for each person on it.
  // A recap counts in whole minutes, and a shorter call (a dropped line, a quick hello) has settled nothing to recap.
  async logCall(call) {
    const c = this.state.conversations.find((v) => v.id === call.conversationId);
    const seconds = call.connectedAt ? Math.round((Date.parse(call.endedAt) - Date.parse(call.connectedAt)) / 1000) : 0;
    const participants = call.participants || [call.startedBy];
    let line;
    await this.commitAll((change) => {
      line = change('message.created', () => {
        if (call.status === 'missed') for (const uid of call.invited) if (!call.declined.includes(uid)) this.bump(c, uid);
        return this.post({ conversationId: c.id, senderId: call.startedBy, text: '', call: { id: call.id, type: call.type, status: call.status, seconds, participants }, createdAt: call.endedAt });
      });
      // A brief is for the call: over, or never answered, "about to call" is no longer true. One still being written does not come.
      const briefs = this.state.messages.filter((m) => m.assist?.kind === 'brief' && m.assist.callId === call.id && !m.deleted).map((m) => m.id);
      for (const m of this.state.messages.filter((v) => !v.deleted && (briefs.includes(v.id) || (v.privateTo && briefs.includes(v.replyToId))))) {
        change('message.deleted', () => { Object.assign(m, { text: '', deleted: true, deletedAt: call.endedAt }); return { id: m.id }; });
      }
    });
    if (call.status === 'ended' && seconds >= 60) for (const uid of participants) await this.askAboutCall(c, call, uid, 'recap', participants, line.id);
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
