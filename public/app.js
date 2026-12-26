import { calling, goes, once as remembered } from './answers.js';
import { agoText, asksByName, asksOthers, asksSomething, asksTheSame, asMyOwn, bareName, calledAgent, capital, eitherOn, escapeHtml, firstName, gistOf, goalAsks, headMarkup, inOneLine, isAnswer, justYes, madeFrom, mentionAt, mentionChoices, mentionsIn, nobodyYet, nowHeard, onClock, onMyClock, openQuestion, questionToMe, remindAt, richText, saysHour, saysNothing, sharedFirst, shortLength, silentSince, speakerView, thereAt, titleMarkup, unreadIn, voiceSeconds, voiceWidth, waitedLong, wasHeard, wholeWords, withNames, withoutForWhom, withoutNames } from './chat-view.js';
import { bindShell, language, listNames, setLanguage, t, zh } from './i18n.js';
import { PLATFORMS, browserOf, deviceName, inWeChat, installSteps, platformOf, shortcut } from './platform.js';

const refreshShell = bindShell(document.body);

// ?platform= previews another system's conventions (the devices page uses it).
const askedPlatform = new URLSearchParams(location.search).get('platform');
const platform = PLATFORMS.includes(askedPlatform) ? askedPlatform : platformOf(navigator.userAgent, navigator.maxTouchPoints);
const onPhone = ['ios', 'android'].includes(platform);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
document.documentElement.dataset.platform = platform;

const iconPaths = {
  voice: '<path d="M6.5 9.8a3.2 3.2 0 0 1 0 4.4"/><path d="M9.8 6.8a7.4 7.4 0 0 1 0 10.4"/><path d="M13.1 3.8a11.6 11.6 0 0 1 0 16.4"/>',
  chat: '<path d="M12 4a8.5 8 0 0 0-7.3 12.1L3.5 20l4.1-1.15A8.5 8 0 1 0 12 4Z"/>',
  contacts: '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20c.5-4 3-6 7-6s6.5 2 7 6M18 8h3.5M18 12h3.5M19 16h2.5"/>',
  invite: '<circle cx="10" cy="8" r="4"/><path d="M3 20c.5-4 3-6 7-6 1.6 0 3 .3 4 .9M18 14v6M15 17h6"/>',
  me: '<circle cx="12" cy="8" r="4.2"/><path d="M4 20c.6-4 3.6-6 8-6s7.4 2 8 6"/>',
  add: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>',
  new: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.7 19.7 0 0 1-8.59-3.05 19.4 19.4 0 0 1-6-6A19.7 19.7 0 0 1 2.18 4.3 2 2 0 0 1 4.17 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.8a2 2 0 0 1-.45 2.11L8.14 9.9a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.33 1.84.56 2.8.69A2 2 0 0 1 22 16.92Z"/>',
  compose: '<path d="M20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5"/><path d="M18.4 3.6a2 2 0 0 1 2.9 2.9L13 14.8l-3.8.9.9-3.8Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  'arrow-left': '<path d="m15 18-6-6 6-6"/>',
  video: '<path d="M15 10 21 6v12l-6-4"/><rect x="3" y="5" width="12" height="14" rx="2"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.8v4.6M9.7 15.1h4.6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m4 18 5-5 3.5 3 3.5-3.5 5 4.5"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  pin: '<path d="M12 17v5M5 17h14M7 3h10l-2 6 3 4H6l3-4Z"/>',
  'volume-off': '<path d="M11 5 6 9H2v6h4l5 4Z"/><path d="m23 9-6 6M17 9l6 6"/>',
  archive: '<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/>',
  x: '<path d="m18 6-12 12M6 6l12 12"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-up': '<path d="m6 15 6-6 6 6"/>',
  reply: '<path d="m9 17-5-5 5-5"/><path d="M20 18a7 7 0 0 0-7-7H4"/>',
  forward: '<path d="m14 5 7 7-7 7v-4C8 15 5 17 3 20c0-8 5-12 11-11Z"/>',
  undo: '<path d="M3.4 4.2v5h5"/><path d="M4.3 14.8a8.2 8.2 0 1 0 1.9-8.6l-2.8 3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  agent: '<rect x="2.6" y="3.6" width="18.8" height="16.8" rx="5"/><path stroke-width="1.9" d="m6.4 15.9 3.3-7.8 3.3 7.8M7.6 13.3h4.2M17 8.1v7.8"/>', // the letters AI
  'check-double': '<path d="m2.5 12.5 4 4 8.5-9.5M11 15.5l1 1 9-9.5"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  folder: '<path d="M3 18V6.5A1.5 1.5 0 0 1 4.5 5h4.6l2.2 2.5h8.2A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12.5" rx="2.5"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14.5h7"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.07.07l3-3A5 5 0 0 0 13 3L11.3 4.7M14 11a5 5 0 0 0-7.07-.07l-3 3A5 5 0 0 0 11 21l1.7-1.7"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  bell: '<path d="M18 9a6 6 0 0 0-12 0c0 6.5-2.5 7-2.5 8.5h17C20.5 16 18 15.5 18 9ZM10 20.5h4"/>',
  incoming: '<path d="M4 12.5a7.5 7.5 0 1 1 3.3 6.2L4 20l.9-3.3A7.4 7.4 0 0 1 4 12.5Z"/><path d="M15.5 9.5 11 14M11 10.5V14h3.5"/>',
  globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c5 5.3 5 12.3 0 17.6M12 3.2c-5 5.3-5 12.3 0 17.6"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  alert: '<path d="M10.3 3.6 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
};

function icon(name, className = '') {
  const classAttribute = className ? ` class="${className}"` : '';
  return `<svg${classAttribute} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}

function hydrateIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]')) {
    element.innerHTML = icon(element.dataset.icon);
  }
}

const element = (id) => document.getElementById(id);
const elements = {
  app: element('app-shell'),
  boot: element('boot-screen'),
  profile: element('profile-button'),
  navUnread: element('nav-unread'),
  mobileBack: element('mobile-back'),
  backUnread: element('back-unread'),
  conversationList: element('conversation-list'),
  conversationSearch: element('conversation-search'),
  emptyChat: element('empty-chat'),
  activeChat: element('active-chat'),
  chatTitle: element('chat-title'),
  messageFlow: element('message-flow'),
  messageScroller: element('message-scroller'),
  messageInput: element('message-input'),
  messageForm: element('message-form'),
  composer: element('composer'),
  sendButton: element('send-button'),
  chatTab: element('chat-tab'),
  replyBanner: element('reply-banner'),
  replyText: element('reply-text'),
  attachmentPreview: element('attachment-preview'),
  outbox: element('outbox'),
  fileInput: element('file-input'),
  plusPanel: element('plus-panel'),
  chatSearchBar: element('chat-search-bar'),
  messageSearch: element('message-search'),
  messageSearchCount: element('message-search-count'),
  details: element('details-pane'),
  menu: element('menu-popover'),
  dialog: element('app-dialog'),
  dialogContent: element('dialog-content'),
  toastStack: element('toast-stack'),
  liveRegion: element('live-region'),
  dialogRegion: element('dialog-region'),
  recordingBar: element('recording-bar'),
  recordingTime: element('recording-time'),
  callScreen: element('call-screen'),
  callAvatar: element('call-avatar'),
  callName: element('call-name'),
  callTimer: element('call-timer'),
  callReturn: element('call-return'),
};

const app = {
  catchup: null,
  skipPops: 0,
  goBack: 0,
  declinedCalls: new Set(),
  typedAt: -Infinity,
  given: new Set(), // questions of my agent's from which I gave the box back to the chat
  wishes: new Map(), // what I have begun to write at a card that I want otherwise
  linkedTo: null, // the question of a friend's agent that stands under my field: what I send goes to it (strip)
  past: false, // but not this line, which is for somebody else there
  saysOf: null, // whose AI answers first, which stands there else
  forThem: 0, // how far down the chat I have tapped such questions away: this line is for my friends, however often I begin it
  data: null,
  activeConversationId: null,
  search: '',
  searchResults: { conversations: [], messages: [], users: [] },
  messageSearch: '',
  replyToId: null,
  editingMessageId: null,
  attachment: null,
  goal: null,
  writesTo: '',
  drafts: null,
  outbox: new Map(),
  returned: null,
  sentCount: 0,
  sending: new Set(),
  newBelow: 0,
  detailsOpen: false,
  searchTimer: null,
  searchVersion: 0,
  dialogDraft: null,
  eventSource: null,
  reconnecting: false,
  call: null,
  enteringCall: false,
  callTimer: null,
  recording: null,
  recordingTimer: null,
};

function safeColor(value) {
  return /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#6877df';
}

function currentUser() {
  return app.data?.users.find((user) => user.id === app.data.currentUserId);
}

function userById(id) {
  const u = app.data.users.find((user) => user.id === id);
  if (u) return u;
  // Also one I never met, whose words somebody forwarded to me: its ID says whose it is.
  const a = app.data.agents.find((v) => v.uid === id) ?? (id?.includes('/') && { ownerUid: ownerOf(id), displayName: id.split('/')[1] });
  return a && { id, name: a.displayName, ownerUid: a.ownerUid, avatar: a.displayName[0].toUpperCase(), color: userById(a.ownerUid)?.color, type: 'agent' };
}

// Whose an account is: an agent's ID names its owner, and a person is their own.
const ownerOf = (uid) => uid.split('/')[0];

// An agent goes by its owner's name: "Mia's dots", or just "dots" when it is mine. Its ID says both, so an agent I never met
// (one whose message someone forwarded here, or that left my chats) is named too.
function agentLabel(uid) {
  const [owner, name] = uid.split('/');
  return !name ? uid : owner === app.data.currentUserId ? name : t("{owner}'s {name}", { owner: calledBy(uid), name });
}

// An agent's name, which opens its profile.
// An agent by its own name, and with its person's: muse, muse (Leo's agent).
const agentName = (uid) => userById(uid)?.name ?? uid.split('/')[1];
const agentOf = (uid) => (ownerOf(uid) === app.data.currentUserId ? t('{agent} (my agent)', { agent: agentName(uid) }) : t("{agent} ({name}'s agent)", { agent: agentName(uid), name: bareName(calledBy(uid)) })); // no brackets in brackets
// A mention as it is read, and a message's words with its mentions read so.
const mentionName = (uid) => (uid.includes('/') ? agentLabel(uid) : personName(uid));
const wordsOf = (message) => withNames(message.text, message.negotiationId ? inTalk(message) : message.mentions, nameInWords);
// There a made-up friend goes without the remark in their name, unless someone is really called that.
const nameInWords = (uid) => { const name = mentionName(uid), bare = bareName(name); return userById(uid)?.madeUp && !app.data.users.some((u) => u.name === bare) ? bare : name; };
// A turn in a talk names anyone of that talk, without mentioning them to the chat.
const inTalk = ({ conversationId, negotiationId }) => (conversationById(conversationId)?.negotiations.find((n) => n.id === negotiationId)?.parties ?? []).flatMap((uid) => [uid, ownerOf(uid)]);
// Everyone I can mention here, for what I write. An edit keeps the mentions the message had, also of someone who has left, and adds none:
// the others here still count for whether a name is one person's.
// A name I picked goes on counting if its owner takes another while I write, unless someone else here goes by it now.
const namesPicked = new Map();
const mentionable = (c, edited) => [...new Set([...(edited?.mentions || []), ...c.memberIds.filter((uid) => uid !== app.data.currentUserId)])]
  .flatMap((uid) => {
    namesPicked.set(uid, (namesPicked.get(uid) ?? new Set()).add(mentionName(uid)));
    const first = (name) => name.split(' ')[0], taken = (name) => c.memberIds.some((v) => v !== uid && first(mentionName(v)) === first(name));
    return [...namesPicked.get(uid)].filter((name) => name === mentionName(uid) || !taken(name)).map((name) => [!edited || edited.mentions?.includes(uid) ? uid : null, name]);
  });
// How I write one: by name, or by ID where another goes by the same name, or by one that begins with it and could go on in what I write.
const typedMention = (uid, who) => (mentionsIn(`@${mentionName(uid)}`, who).mentions[0] === uid && !who.some(([, name]) => name.toLowerCase().startsWith(`${mentionName(uid).toLowerCase()} `)) ? mentionName(uid) : uid);

function speaker(message) {
  const sender = userById(message.senderId);
  // Only a reply has a message to look up; without one, the lookup would scan every message.
  const reason = sender?.ownerUid && message.replyToId && messageById(message.replyToId)?.delivery?.[sender.id];
  return speakerView(sender, app.data.currentUserId, sender?.ownerUid && userById(sender.ownerUid), reason);
}

// Who has read a message: people, whose read position has reached it, and never agents. Of whoever shares no read receipts nothing is known.
function readState(message) {
  const c = conversationById(message.conversationId), others = thereAt(c, message).filter((uid) => uid !== ownerOf(message.senderId)), hidden = others.filter((uid) => !(uid in (c.reads ?? {})));
  const read = others.filter((uid) => c.reads?.[uid] >= message.seq);
  return { c, others, hidden, read, all: others.length > 0 && read.length === others.length };
}

// Whether I keep somebody's agent away from me, in every chat. Only I am sent that.
const keptAway = (uid) => app.data.agentBlocks.some((h) => h.uid === uid);

// Whose words they are, where one line has to say it (the list, a quote, a notification): an agent's are never taken for its person's.
function shortByline(message) {
  const who = speaker(message);
  return !who.via ? who.name : who.mine ? t('Your AI') : t("{name}'s AI", { name: calledBy(message.senderId) });
}
// What nobody answered in time is told as the state of its matter, not in the words of the note about it.
function lineOf(message) {
  const over = message.expired && matterOf(message.expired);
  return t('{name}: {text}', over ? { name: over.state, text: over.title } : { name: shortByline(message), text: previewForMessage(message) });
}
// A message that was taken back leaves this in its place. An agent's is taken back by its person.
const takenBack = (message) => (ownerOf(message.senderId) === app.data.currentUserId ? t('You took back a message') : t('{name} took back a message', { name: personName(ownerOf(message.senderId)) }));

function conversationById(id) {
  return app.data.conversations.find((conversation) => conversation.id === id);
}

// Messages by ID, by chat (oldest first) and the IDs answered, built once per update. The client never changes
// app.data.messages in place: every update replaces app.data, so a new array, or a new length, means a rebuild.
let messageIndex = { list: null, size: -1 };
function indexed() {
  const list = app.data.messages;
  if (messageIndex.list === list && messageIndex.size === list.length) return messageIndex;
  const byId = new Map(), byChat = new Map(), answered = new Set(), wrote = new Map();
  // The same order as sorting each chat on its own: a stable sort by time.
  for (const [, m] of list.map((v) => [Date.parse(v.createdAt), v]).sort((a, b) => a[0] - b[0])) {
    byId.set(m.id, m);
    if (!byChat.has(m.conversationId)) byChat.set(m.conversationId, []);
    byChat.get(m.conversationId).push(m);
    if (m.replyToId) answered.add(m.replyToId);
    // When each last wrote to others itself. Its notes to me are partly the server's, and what I sent of it came when I sent it.
    if (!m.privateTo && !m.releasedBy) wrote.set(m.senderId, m.createdAt);
  }
  return (messageIndex = { list, size: list.length, byId, byChat, answered, wrote });
}

function messageById(id) {
  return indexed().byId.get(id);
}

function activeConversation() {
  return conversationById(app.activeConversationId);
}

function conversationMessages(id) {
  return [...(indexed().byChat.get(id) || [])];
}

function lastMessage(id) {
  return (indexed().byChat.get(id) || []).findLast((m) => !m.negotiationId && !m.privateTo) || null;
}

function conversationView(conversation) {
  if (conversation.type === 'direct') {
    const other = conversation.memberIds
      .map(userById)
      .find((user) => user && user.id !== app.data.currentUserId);
    return {
      title: other?.name || conversation.title,
      initials: other?.avatar || conversation.avatar || '?',
      picture: other?.picture,
      color: other?.color || conversation.color,
      user: other,
    };
  }
  return {
    title: conversation.title,
    initials: conversation.avatar || conversation.title.slice(0, 2).toUpperCase(),
    faces: conversation.memberIds.map(userById).filter(Boolean).slice(0, 9),
    color: conversation.color || '#6877df',
  };
}

// A face is a photo, or the first letters of the name; a group's is the faces of its first nine people, as they are. An agent has none:
// its place holds the sign for all of them.
function faceOf(view) {
  if (view.type === 'agent') return icon('agent');
  if (view.faces?.length > 1) return `<span class="faces">${view.faces.map((v) => `<i style="--avatar-color:${safeColor(v.color)}">${faceOf(v)}</i>`).join('')}</span>`;
  return view.picture ? `<img src="${escapeHtml(view.picture)}" alt="" />` : escapeHtml(view.avatar || view.initials || view.name?.slice(0, 2) || '?');
}

// How many are in a group, after its name.
// How many are in a group, beside its name; whoever is alone in it reads that in the chat.
const countOf = (people) => (people < 2 ? '' : `${language === 'zh-CN' ? '' : '\u00a0'}(${people})`);

// It only repeats the name beside it, so screen readers skip it.
function avatarMarkup(view, name = 'avatar') {
  return `<span class="${name}" style="--avatar-color:${safeColor(view.color)}" aria-hidden="true">${faceOf(view)}</span>`;
}

// The same in an element that stays.
function showFace(box, view) {
  box.style.setProperty('--avatar-color', safeColor(view?.color));
  draw(box, view ? faceOf(view) : '');
}

// One formatter per language: making one costs far more than using it, and a long chat shows a time on every message. It is
// given local time as if it were UTC, since a formatter keeps the time zone it was made in and a page outlives a journey.
const timeFormats = new Map();
function formatTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (!timeFormats.has(language)) timeFormats.set(language, new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }));
  return timeFormats.get(language).format(date - date.getTimezoneOffset() * 6e4);
}

// A date half a year away or more says its year: a plan for last year's date is caught by whoever confirms it.
const yearOf = (iso) => (Math.abs(Date.parse(iso) - Date.now()) > 182 * 864e5 ? { year: 'numeric' } : {});

function formatListTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const today = new Date();
  const startOf = (day) => new Date(today.getFullYear(), today.getMonth(), day);
  if (date >= startOf(today.getDate())) return formatTime(iso);
  if (date >= startOf(today.getDate() - 1)) return `${t('Yesterday')} ${formatTime(iso)}`;
  return new Intl.DateTimeFormat(language, date >= startOf(today.getDate() - 6) ? { weekday: 'long' } : { month: 'short', day: 'numeric', ...yearOf(iso) }).format(date);
}

// When it was, as it stands between messages: the time, before today with its day.
function formatPause(iso) {
  const day = formatListTime(iso), time = formatTime(iso);
  return day.endsWith(time) ? day : `${day} ${time}`;
}

function formatFullDate(iso, more) {
  return new Intl.DateTimeFormat(language, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...yearOf(iso),
    ...more,
  }).format(new Date(iso));
}

// The time today, otherwise the date and time; "at 18:00" within a sentence.
const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
const formatMoment = (iso) => (isToday(iso) ? formatTime(iso) : formatFullDate(iso));
const formatWhen = (iso) => (isToday(iso) ? t('at {time}', { time: formatTime(iso) }) : formatFullDate(iso));
// The same for a time my agent is to tell me something: the two it is mostly told, noon and ten at night, are said as people do.
function formatSoon(iso) {
  const at = new Date(iso), said = !at.getMinutes() && { 12: ['at noon', 'tomorrow at noon'], 22: ['at 10 tonight', 'at 10 tomorrow night'] }[at.getHours()]?.[daysTo(iso)];
  return said ? t(said) : formatWhen(iso);
}
// 0 for today, 1 for tomorrow.
const daysTo = (iso) => { const now = new Date(), day = new Date(iso).toDateString(); return [0, 1].find((n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).toDateString() === day); };

// The hour alone, as people say it. `after`: one named before it in the same sentence.
function hourOf(iso, after, now = Date.now()) {
  const at = new Date(iso), h = at.getHours(), same = (other) => new Date(other).toDateString() === at.toDateString(), today = same(now), short = after && same(after);
  if (h >= 19) return t(short && new Date(after).getHours() >= 19 ? "{hour} o'clock" : today ? '{hour} tonight' : '{hour} tomorrow night', { hour: h - 12 });
  const hour = h === 12 ? t('noon') : t(h < 12 ? '{hour} am' : '{hour} pm', { hour: h % 12 || 12 });
  return today || short ? hour : t('{hour} tomorrow', { hour });
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  // A file goes as its own bytes; anything else as JSON.
  const raw = options.body instanceof Blob;
  if (options.body && !raw) {
    headers.set('content-type', 'application/json');
  }
  // Whom this page belongs to: after someone else signs in in another tab, nothing it still sends goes out under their name.
  if (app.data) headers.set('x-weyuna-person', app.data.currentUserId);
  // The browser's own words for a lost connection ("Failed to fetch", "Load failed") never reach the person.
  const lost = () => { throw Object.assign(new Error('Could not reach Weyuna. Check the connection and try again.'), { offline: true }); };
  if (!raw) expectWord(15_000);
  const response = await fetch(path, {
    signal: raw ? undefined : app.line?.signal, // no answer comes on a line that is gone, and whoever waits for one may try again
    ...options,
    headers,
    body: options.body && !raw ? JSON.stringify(options.body) : options.body,
  }).catch(lost);
  const isJson = response.headers.get('content-type')?.includes('application/json');
  if (!isJson && [502, 503, 504].includes(response.status)) lost(); // what a proxy says for a server that does not answer it
  expectWord();
  const data = isJson ? await response.json() : null;
  if (!response.ok) {
    const error = new Error(data?.error || `Request failed with status ${response.status}`);
    error.status = response.status;
    if (response.headers.has('x-weyuna-person')) setTimeout(() => location.reload()); // once the words are back in the box, and kept
    throw error;
  }
  return data;
}

// The same thing made again while the first is on its way, as by a double click on a slow line, is made once. After 5 seconds
// without an answer (a phone that changed networks may never get one) it is another try.
// Each has a name, by which the server does it once: also where the browser asks again by itself, or I do within a minute after the line was lost.
let lastAsked;
const unanswered = new Map(); // what was asked: { name, until }
function api(path, options = {}) {
  const asked = options.method === 'POST' && !(options.body instanceof Blob) && JSON.stringify([path, options.body]);
  if (!asked) return request(path, options);
  if (lastAsked?.asked === asked && performance.now() - lastAsked.at < 5000) return lastAsked.answer;
  const before = unanswered.get(asked), name = before?.until > performance.now() ? before.name : `${PAGE}${Math.random()}`, answer = request(path, { ...options, headers: { 'x-weyuna-once': name } });
  const now = lastAsked = { asked, at: performance.now(), answer: answer.finally(() => { if (lastAsked === now) lastAsked = null; }) };
  answer.then(() => unanswered.delete(asked), (error) => (error.offline ? unanswered.set(asked, { name, until: performance.now() + 60_000 }) : unanswered.delete(asked)));
  return now.answer;
}

// Says something once to a screen reader, together with whatever else is said in the same moment; of many messages (`written`),
// after the connection was lost, only how many. While a dialog is open everything outside it is inert, the page's region and the
// toasts included, so the dialog has a region of its own; which of the two is read is asked only when the words go in, after a
// dialog that opened or closed with them.
function say(text, written = false) {
  if (!app.saying) setTimeout(() => {
    const said = [...app.saying.entries()], count = said.filter(([, w]) => w).length, region = elements.dialog.open ? elements.dialogRegion : elements.liveRegion;
    app.saying = null;
    const words = [...said.filter(([, w]) => !w || count <= 3).map(([v]) => v), count > 3 && t('{count} new', { count })].filter(Boolean).join(' · ');
    // The same words a second time ("Copied") are no change, and would not be read: a space makes them one.
    if (words) region.textContent = region.textContent === words ? `${words}\u00a0` : words;
  }, 80);
  (app.saying ??= new Map()).set(text, written);
}

function showToast(message, type = 'success') {
  message = t(message);
  // The same words twice say nothing new: the newer toast replaces the older.
  [...elements.toastStack.children].find((v) => v.textContent === message)?.remove();
  const toast = document.createElement('div');
  toast.className = `toast${{ error: ' is-error', note: ' is-note' }[type] ?? ''}`;
  toast.innerHTML = `${type === 'note' ? '' : icon(type === 'error' ? 'alert' : 'check-circle')}<span>${escapeHtml(message)}</span>`;
  elements.toastStack.append(toast);
  // A dialog covers the page; what is opened after it lies above it. An older browser shows the toast beneath, as before.
  elements.toastStack.hidePopover?.();
  elements.toastStack.showPopover?.();
  say(message);
  setTimeout(() => toast.remove(), 3600);
}

const shown = (el) => el?.isConnected && el.getClientRects().length && !el.closest('[inert]');
function inSight(messageId) {
  const el = element(`message-${messageId}`), at = shown(el) && el.getBoundingClientRect(), view = elements.messageScroller.getBoundingClientRect();
  return at && at.bottom > view.top && at.top < view.bottom;
}
// The control that stands where this one stood before its part of the page was redrawn: the one with the same data, or link.
const named = (el) => [...(el?.attributes || [])].filter((a) => a.name.startsWith('data-') || a.name === 'href');
function redrawn(el, root = document) {
  const key = named(el).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  return key ? root.querySelector(key) : null;
}
// Moves focus there without moving the page. A message or a card can hold it once something led to it, but is no Tab stop.
function focusAt(el) {
  if (el && el.tabIndex < 0) el.tabIndex = -1;
  el?.focus({ preventScroll: true });
}
// Focus goes along with whoever is led to a message or a card, or the next Tab would lead back to what was left behind. Someone
// still in the message box (a tap on a phone) stays there, with the keyboard up.
const followTo = (el) => document.activeElement !== elements.messageInput && focusAt(el);
// Focus that would land on something gone or hidden (a menu item, a phone's chat list behind the open chat) goes to what was
// redrawn in its place, else to the open chat's three dots, instead of being lost to the page.
const keepFocus = (target) => focusAt([target, redrawn(target), element('conversation-menu-button'), element('me-title')].find(shown));

// Makes what is on screen read as `markup`, touching only what differs: a voice note plays on, chosen words stay chosen, a press
// still down counts, and a screen reader keeps its place while others write. A message, a card, a row or a button is known
// by its id and what it is for (its data attributes), so a press never lands on a button that became another; the rest by its place.
function draw(box, markup) {
  const fresh = document.createElement('template');
  fresh.innerHTML = markup;
  const focused = document.activeElement;
  redrawIn(box, fresh.content);
  if (document.activeElement !== focused && box.contains(focused)) focused.focus({ preventScroll: true }); // its row moved, which takes focus off it
}
function redrawIn(old, fresh) {
  const key = (node) => [node.id, ...named(node).map((a) => `${a.name}=${a.value}`)].filter(Boolean).join(' ');
  const names = new Set([...fresh.children].map(key));
  let at = old.firstChild;
  const drop = () => {
    const gone = at;
    at = at.nextSibling;
    gone.remove();
  };
  for (const next of [...fresh.childNodes]) {
    const alike = (node) => node.nodeName === next.nodeName && key(node) === key(next);
    // What is gone goes first, so that nothing after it has to move: moving a player stops it.
    while (at && (key(at) ? !names.has(key(at)) : at.nodeType !== 1 && next.nodeType === 1)) drop();
    let found = at;
    if (next.nodeType === 1) while (found && !alike(found)) found = found.nextSibling;
    if (!found || !alike(found)) {
      old.insertBefore(next, at);
      continue;
    }
    while (at !== found && !key(at)) drop();
    if (at === found) at = at.nextSibling;
    else old.insertBefore(found, at);
    if (found.isEqualNode(next)) continue;
    if (next.nodeType !== 1) {
      found.data = next.data;
      continue;
    }
    // A message or a card that was led to can hold focus (see focusAt); without its tabindex it would lose it.
    for (const { name } of [...found.attributes]) if (!next.hasAttribute(name) && name !== 'tabindex') found.removeAttribute(name);
    for (const { name, value } of next.attributes) if (found.getAttribute(name) !== value) found.setAttribute(name, value);
    redrawIn(found, next);
  }
  while (at) drop();
}

// The server's reasons are written for agents as well, and only those a person is likely to meet are in Chinese: for the rest,
// what could not be done has to do.
const reasonOf = (error, fallback) => (error.message && (language !== 'zh-CN' || Object.hasOwn(zh, error.message)) ? error.message : fallback);

// Over plain http, as on a phone that opened the demo over Wi-Fi, a page is offered no clipboard; the old way still copies there.
// It also copies at once (`now`), which a tap that opens another page needs.
async function copyText(text, now = false) {
  if (navigator.clipboard && !now) return navigator.clipboard.writeText(text);
  const box = document.createElement('textarea'), back = document.activeElement;
  box.value = text;
  (elements.dialog.open ? elements.dialog : document.body).append(box);
  box.select();
  const copied = document.execCommand('copy');
  box.remove();
  back?.focus({ preventScroll: true });
  if (!copied) throw new Error('Could not copy');
}

async function safely(action, fallbackMessage = 'The action could not be completed') {
  try {
    return await action();
  } catch (error) {
    console.error(fallbackMessage, error);
    // Offline, the connection line already says so; whatever was being sent stays where it was (a message stays in the box).
    if (!(error.offline && !navigator.onLine)) showToast((error.offline && noAnswer()?.[0]) || reasonOf(error, fallbackMessage), 'error');
    return null;
  }
}

// A line the chat itself keeps, in the reader's language.
function systemLine(message) {
  if (message.system.kind === 'named') return t(message.senderId === app.data.currentUserId ? 'You renamed the group "{group}"' : '{name} renamed the group "{group}"', { name: personName(message.senderId), group: message.system.title });
  if (message.system.kind === 'jump') return t('Demo, fast forward: {time}', { time: hourOf(message.system.at, null, message.createdAt) }); // its clock is quick
  if (message.system.kind === 'took') return t('You took {name} out of the group', { name: personName(message.system.uid) });
  if (message.system.kind === 'gone') {
    const { owner } = message.system;
    return t(!owner ? '{name} left the group' : owner === app.data.currentUserId ? '{name} left the group. You are the group owner now.' : '{name} left the group. {owner} is the group owner now.', { name: personName(message.senderId), owner: owner && personName(owner) });
  }
  if (message.senderId === app.data.currentUserId) {
    const c = conversationById(message.conversationId), { by } = message.system, there = thereAt(c, message).filter((uid) => ![app.data.currentUserId, by].includes(uid));
    if (c.type === 'direct') return t("You joined with {inviter}'s link", { inviter: personName(by) }); // in the list only
    return t(there.length > 1 ? '{inviter} invited you. {names} are here too.' : there.length ? '{inviter} invited you. {names} is here too.' : '{inviter} invited you.', { inviter: calledBy(by), names: peopleIn(there, { most: 9 }) });
  }
  return message.system.by === app.data.currentUserId ? t('{name} joined with your link', { name: personName(message.senderId) })
    : t("{name} joined with {inviter}'s link", { name: personName(message.senderId), inviter: personName(message.system.by) });
}

function previewForMessage(message) {
  if (message.system) return systemLine(message);
  if (message.deleted) return takenBack(message);
  if (message.call) return callLabel(message.call, message.senderId);
  if (message.text) return message.senderId?.includes('/') ? withoutForWhom(wordsOf(message)) : wordsOf(message); // what was agreed, found by a word, was sent by nobody
  const attachment = message.attachments?.[0];
  if (attachment?.type?.startsWith('image/')) return t('Photo');
  if (attachment?.type?.startsWith('audio/')) return t('Voice message');
  if (attachment) return attachment.name;
  return t('New message');
}

// Which voice messages I have listened to: on this device, and since I am in on it; what came before counts as heard. `m`: this one now, too.
function heardHere(m) {
  const uid = app.data.currentUserId;
  app.heard ??= JSON.parse(localStorage.getItem('weyuna.heard'));
  const mine = app.heard?.uid === uid;
  if (!mine) app.heard = { uid, from: new Date(serverNow()).toISOString(), at: [] };
  if (m) app.heard = { uid, ...nowHeard(app.heard, m) };
  if (m || !mine) localStorage.setItem('weyuna.heard', JSON.stringify(app.heard));
  return app.heard;
}
const unheard = (m) => ownerOf(m.senderId) !== app.data.currentUserId && !wasHeard(heardHere(), m);
// A message is found by its words or by the name of a file it carries, as the server's search does. Not a voice note's:
// the app wrote that, in the sender's language, so "message" would find every one.
const namedFile = (message, q) => (message.attachments || []).find((a) => !voiceSeconds(a) && a.name?.toLowerCase().includes(q));
const matchesQuery = (message, q) => Boolean(q) && !message.deleted && (wordsOf(message).toLowerCase().includes(q) || Boolean(namedFile(message, q)));

// What a chat is waiting on me for, my yes or my line of a list, and how the list row and the open chat say it.
const waitingOnMe = (conversation) => conversation.outcomes.filter((o) => ['confirm', 'say'].some((v) => o.may.includes(v)) && !waitedLong(o, serverNow()) && !stillAsking(conversation, o));
const waitingTitle = (on) => (!on.some((o) => o.may.includes('say') || looksOver(o)) ? t(on.length > 1 ? '{count} waiting for your yes' : 'Waiting for your yes', { count: on.length })
  : on.length > 1 ? t('{count} waiting for you', { count: on.length }) : looksOver(on[0]) ? t('Look it over') : language === 'zh-CN' ? '等你说一句' : t('Add yours')); // in English as on the card
// A result I had confirmed that was settled or fell while I was away (`news`, until I read the chat), as its row and notification
// say it.
// So is a talk that someone else ended, or that nobody settled. One begun again since speaks for itself.
const leaverOf = (n) => (n.status === 'stopped' ? n.stoppedBy : n.status === 'declined' && n.declinedBy);
const unsettled = (n) => ['expired', 'unsettled'].includes(n.status);
const tidings = (c) => [...c.outcomes.filter((o) => !stillAsking(c, o)), ...c.negotiations.filter((n) => (unsettled(n) || ![undefined, null, false, app.data.currentUserId].includes(leaverOf(n))) &&
  (!n.topicId || n === c.negotiations.findLast((v) => v.topicId === n.topicId)))];
const newsIn = (conversation) => tidings(conversation).find((o) => o.id === conversation.news);
const newsState = (o) => (!o.parties ? outcomeState(o) : talkCard(o).state);
// A list is its text: the first line says what it is about, each further line is a row. Whom my question called by name its title does not call.
const headOf = (o) => {
  const [head, row] = o.text.split('\n'); if (row === undefined || !head.includes('@')) return head;
  const { text, mentions } = mentionsIn(head.replace(/@“([^”]+)”/g, '@$1'), chatOf(o).memberIds.map((uid) => [uid, personName(uid)])); // an agent has names in quotation marks
  return asMyOwn(text, mentions, nameInWords);
};
// Whether a list asks me no more than whether what it says of me is right (`look`): nobody agrees to anything by it.
const looksOver = (o) => o.look && !o.heldFor && o.may.includes('confirm');
const newsLine = (o) => (looksOver(o) ? t('{name}: {text}', { name: t('Look it over'), text: headOf(o) }) : o.status === 'agreed' ? t(ownWords(o) ? 'Everyone has replied: {text}' : 'Agreed: {text}', { text: headOf(o) })
  : t('{name}: {text}', { name: o.status === 'proposed' && !o.heldFor && !o.wish && !waitedLong(o, serverNow()) && !((o.look || o.unsaid?.length) && language === 'zh-CN') ? t('Waiting for {names}', { names: peopleIn(lateOf(o), { pair: true }) }) : newsState(o), text: o.parties ? talkCard(o).title : headOf(o) }));
// A talk I am asked into: who asks, and what about.
const askLine = (n) => { const { state, lines, title } = talkCard(n); return t('{name}: {text}', { name: n.approveAt?.[app.data.currentUserId] || n.first ? lines[0] : state, text: title }); };
const isLive = (n) => ['pending', 'open'].includes(n.status);
// Cards that need me to act: a result to confirm, or a talk I am invited to and have not joined.
const asksMe = (conversation) => [...waitingOnMe(conversation).map((o) => o.id), ...conversation.negotiations
  .filter((n) => isLive(n) && n.approvedBy && !n.approvedBy.includes(app.data.currentUserId)).map((n) => n.id)];
// A talk that waits on my Approve or Decline. One that starts by itself in 10 minutes waits on nobody, so the list stays quiet about it.
const talkWaitingOnMe = (conversation) => conversation.negotiations.find((n) => asksMe(conversation).includes(n.id) && !n.approveAt?.[app.data.currentUserId]);

// What a chat's row says last, and when that was, which is where the chat stands in the list: its last message; what my agent
// wrote for me alone since, unless I asked for it and have read it; or a result proposed or settled since. What waits on me counts too.
const movedAt = (o) => [o.at, o.toldAt, o.agreedAt, o.endedAt].filter(Boolean).sort().at(-1);
const later = (a, b) => (b && (!a || b > a) ? b : a);
function latestIn(c) {
  const last = lastMessage(c.id), note = (indexed().byChat.get(c.id) || [])
    .findLast((m) => m.privateTo && !m.deleted && m.senderId !== app.data.currentUserId && (m === agentAsks(c) || (!m.held && !m.negotiationId && (c.unread || !messageById(m.replyToId)?.assist))));
  const message = note && !(last?.createdAt > note.createdAt) ? note : last;
  const result = tidings(c).reduce((a, o) => (a && movedAt(a) > movedAt(o) ? a : o), null);
  const talk = talkWaitingOnMe(c);
  return { message, result: result && movedAt(result) > (message?.createdAt ?? '') ? result : null, talk,
    at: [result && movedAt(result), talk?.at, c.createdAt].reduce(later, message?.createdAt) };
}

// What my agent waits for me about in a chat: what it holds back (in a talk, while that is open), or its last word to me, a question.
function agentAsks(c) {
  return (indexed().byChat.get(c.id) || []).findLast((m) => {
    if (!m.privateTo || m.deleted) return false;
    if (m.held) return !m.negotiationId || c.negotiations.find((n) => n.id === m.negotiationId)?.status === 'open';
    return asksHere(m, requestOf(m));
  });
}
// The goal of mine that a note of my agent's answers, if it answers one.
const requestOf = (m) => { const reply = messageById(m.replyToId); return reply?.assist ? reply : null; };

// A search hit shows that message with its sender and time; the chat's own state (unread, pin, mute) stays on its list row.
function renderConversationRow(conversation, hit) {
  const view = conversationView(conversation);
  const latest = hit ? { message: hit, at: hit.createdAt } : latestIn(conversation), { message } = latest;
  // A phone shows the list only while no chat is open, so no row is the open one there.
  const active = conversation.id === app.activeConversationId && !phoneLayout();
  // A decision waiting on me takes the place of the last message, so the list says it without a second badge: a result to
  // confirm, else a talk I am asked to approve (the order notifications use). The chat open beside the list already says it.
  const asked = hit || active ? [] : waitingOnMe(conversation), waiting = asked.length;
  const asks = !hit && !active && !waiting && agentAsks(conversation), news = !hit && !active && !waiting && !asks && newsIn(conversation);
  const talk = !active && !waiting && !asks && !news && latest.talk;
  const decision = waiting ? headOf(asked.at(-1)) : asks ? previewForMessage(asks) : news ? newsLine(news) : talk ? askLine(talk) : '';
  // Next, once I have read what is new, what I left unsent there, marked so it cannot be read as a message someone sent.
  const stuck = outboxOf(conversation.id).find((m) => m.stuck), draft = !hit && !active && !decision && !conversation.unread && (stuck ?? draftsFor().get(conversation.id));
  const unsent = draft && ((stuck?.typed ?? draft.text).trim() || (draft.attachment && (draft.attachment.type.startsWith('image/') ? t('Photo') : draft.attachment.name)));
  // Who wrote it stands before it only where that was somebody else.
  const mine = message?.senderId === app.data.currentUserId;
  const named = message?.senderId && !mine && !message.system && !message.deleted && (conversation.type === 'group' || userById(message.senderId)?.type === 'agent');
  const preview = decision || (latest.result ? newsLine(latest.result) : '') || unsent || (message ? (named ? lineOf : previewForMessage)(message)
    : conversation.type !== 'direct' && conversation.createdAt && conversation.ownerUid !== app.data.currentUserId ? t('{name} added you', { name: personName(conversation.ownerUid) }) : t('No messages yet'));
  // What calls me stands before it, in red: that it waits for my yes, that somebody named me, that I have not sent it.
  const calls = waiting ? waitingTitle(asked) : talk ? t('Waiting for your yes') : asks ? t('{agent} asks you', { agent: agentLabel(asks.senderId) }) : hit ? '' : unsent ? t(stuck ? 'Not sent' : 'Draft') : conversation.mentions ? t('You were mentioned') : '';
  // A muted chat does not count aloud: a plain dot on its picture, and the number before the words.
  const unread = !hit && conversation.unread, quiet = unread && conversation.muted;
  const live = joinableCall(conversation.id);

  return `
    <button
      class="conversation-row${active ? ' is-active' : ''}${!hit && conversation.pinned ? ' is-pinned' : ''}"
      data-conversation-id="${escapeHtml(conversation.id)}"
      ${hit ? `data-message-id="${escapeHtml(hit.id)}"` : ''}
      aria-pressed="${active}"
    >
      ${avatarMarkup(view)}
      <span class="conversation-copy">
        <span class="conversation-topline">
          <strong>${escapeHtml(view.title)}</strong>
          ${live ? `<span class="is-call" role="img" aria-label="${t('Call in progress')}">${icon(live.type === 'video' ? 'video' : 'phone')}</span>` : ''}
          <time>${escapeHtml(formatListTime(latest.at))}</time>
        </span>
        <span class="conversation-previewline">
          <small>${calls ? `<b>[${escapeHtml(calls)}]</b> ` : quiet && unread > 1 ? `[${t('{count} messages', { count: unread })}] ` : ''}${escapeHtml(preview)}</small>
          ${!hit && conversation.pinned ? `<span class="sr-only">${t('Pinned')}</span>` : ''}
          ${!hit && conversation.muted ? `<span role="img" aria-label="${t('Muted')}">${icon('volume-off')}</span>` : ''}
        </span>
      </span>
      ${unread ? `<span class="unread-badge${quiet ? ' is-quiet' : ''}" role="img" aria-label="${t('{count} unread', { count: unread })}">${quiet ? '' : unread > 99 ? '99+' : unread}</span>` : ''}
    </button>`;
}

// A row has room for a few words: those around the match, so that it shows why the message was found.
function aroundMatch(text, q) {
  const at = text.toLowerCase().indexOf(q);
  return at > 20 ? `…${text.slice(at - 12)}` : text;
}

function renderSearchResults() {
  const conversationResults = app.searchResults.conversations;
  const resultMarkup = [];
  // What people agreed, from the outcomes the server sent this viewer, as on the shelf; a row opens the chat at it, as a shelf entry does.
  const q = app.search.trim().toLowerCase();
  const agreed = app.data.conversations.flatMap((c) => c.outcomes.filter((o) => o.status === 'agreed' && o.text.toLowerCase().includes(q))
    .map((o) => [c, { id: o.id, text: o.text, createdAt: movedAt(o) }]))
    .sort(([, a], [, b]) => b.createdAt.localeCompare(a.createdAt));
  if (agreed.length) {
    resultMarkup.push(`<div class="list-section-label">${t("Agreed")}</div>`);
    resultMarkup.push(...agreed.map(([c, hit]) => renderConversationRow(c, hit)));
  }
  if (conversationResults.length) {
    resultMarkup.push(`<div class="list-section-label">${t("Chats")}</div>`);
    resultMarkup.push(...conversationResults.map((conversation) => renderConversationRow(conversation)));
  }
  if (app.searchResults.users.length) {
    resultMarkup.push(`<div class="list-section-label">${t("People")}</div>`);
    resultMarkup.push(
      ...app.searchResults.users
        .filter((user) => user.id !== app.data.currentUserId)
        .map(
          (user) => `
            <button class="conversation-row" data-user-id="${escapeHtml(user.id)}">
              ${avatarMarkup(user)}
              <span class="conversation-copy">
                <span class="conversation-topline"><strong>${escapeHtml(user.name)}</strong></span>
                ${twin(user) ? `<span class="conversation-previewline"><small>${escapeHtml(twin(user))}</small></span>` : ''}
              </span>
            </button>`,
        ),
    );
  }
  if (app.searchResults.messages.length) {
    resultMarkup.push(`<div class="list-section-label">${t("Messages")}</div>`);
    resultMarkup.push(
      ...app.searchResults.messages.slice(0, 12).map((message) => {
        const conversation = conversationById(message.conversationId);
        if (!conversation) return '';
        // Found by a file's name: the row shows that name, not the words or the first file.
        const file = !wordsOf(message).toLowerCase().includes(q) && namedFile(message, q);
        return renderConversationRow(conversation, { ...message, text: file ? file.name : aroundMatch(wordsOf(message), q) });
      }),
    );
  }
  if (!resultMarkup.length) {
    return `
      <div class="conversation-empty">
        ${icon('search')}
        <strong>${t("No results")}</strong>
      </div>`;
  }
  return resultMarkup.join('');
}

function renderConversationList() {
  if (app.search.trim() && app.searchResults) {
    draw(elements.conversationList, renderSearchResults());
    return;
  }

  const heardAt = new Map(app.data.conversations.map((c) => [c, latestIn(c).at ?? '']));
  const conversations = app.data.conversations
    .filter((conversation) => !conversation.archived || agentAsks(conversation))
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return heardAt.get(b).localeCompare(heardAt.get(a));
    });

  draw(elements.conversationList,
    conversations.length
    ? conversations.map((conversation) => renderConversationRow(conversation)).join('')
    : `
      <div class="conversation-empty">
        ${icon('chat')}
        <strong>${t('No chats yet')}</strong>
        <button class="secondary-button" type="button" data-new-group>${t('New group')}</button>
      </div>`);
  element('empty-chat').querySelector('button').hidden = !conversations.length; // the list has the same one then
  const unread = unreadIn(app.data.conversations);
  const badge = elements.navUnread.textContent = unread ? (unread > 99 ? '99+' : String(unread)) : '';
  elements.navUnread.parentElement.setAttribute('aria-label', badge ? `${t('Chats')}, ${t('{count} unread', { count: badge })}` : t('Chats'));
  app.unreadTotal = unread;
  // On a phone the list hides behind Back, so Back carries the count of the other chats (a chat that asks me is unread too).
  const elsewhere = unreadIn(app.data.conversations, app.activeConversationId);
  elements.backUnread.textContent = elsewhere ? (elsewhere > 99 ? '99+' : String(elsewhere)) : '';
  elements.mobileBack.setAttribute('aria-label', elsewhere ? t('Back to chats, {count} unread', { count: elements.backUnread.textContent }) : t('Back to chats'));
  syncBadge();
  const me = currentUser();
  showFace(elements.profile, me);
}

function renderHeader() {
  const conversation = activeConversation();
  renderNotice(conversation);
  elements.emptyChat.hidden = Boolean(conversation);
  elements.activeChat.hidden = !conversation;
  if (!conversation) return;
  const { title } = conversationView(conversation);
  elements.activeChat.dataset.chatType = conversation.type;
  elements.chatTitle.textContent = app.typing === conversation.id ? t('typing…') : title;
  element('chat-count').textContent = conversation.type === 'group' ? countOf(conversation.memberIds.length) : '';
  document.title = `${title} · Weyuna`;
  syncBadge();
}

// That the other person writes stands in the head of a chat of two for as long as they do; a group says nothing of it.
function showTyping(conversationId) {
  clearTimeout(app.typingTimer);
  app.typing = conversationById(conversationId)?.type === 'direct' ? conversationId : null;
  if (app.typing) app.typingTimer = setTimeout(showTyping, 4500);
  renderHeader();
}

const servedUrl = (url) => /^\/(assets|api\/messages)\//.test(url || '');

function attachmentMarkup(attachment, message) {
  const name = escapeHtml(attachment.name);
  const type = String(attachment.type || '');
  // Only the server's own URLs: a bundled asset, or a file it serves after checking who asks.
  if (!servedUrl(attachment.url)) return '';
  if (type.startsWith('audio/')) {
    // Named in the reader's language with its length; the file name was written by the sender's app, in the sender's language.
    const seconds = voiceSeconds(attachment), url = escapeHtml(attachment.url), fresh = message && unheard(message);
    if (!seconds) return `<div class="message-attachment voice-attachment"><audio controls preload="metadata" src="${url}" aria-label="${name}"></audio></div>`;
    return `<button class="voice${fresh ? ' is-new' : ''}" type="button" data-voice="${url}" style="--w: ${voiceWidth(seconds)}" aria-pressed="${app.playing === attachment.url}" aria-label="${[t('Voice message'), formatDuration(seconds), fresh && t('not heard yet')].filter(Boolean).join(' · ')}">
      <audio preload="none" src="${url}"></audio>${icon('voice')}<span aria-hidden="true">${shortLength(seconds)}</span></button>`;
  }
  if (type.startsWith('video/')) {
    return `<div class="message-attachment"><video controls preload="metadata" src="${escapeHtml(attachment.url)}" aria-label="${name}"></video></div>`;
  }
  if (type.startsWith('image/') && !type.includes('svg')) {
    return `<button class="message-attachment" type="button" data-photo="${escapeHtml(attachment.url)}" aria-haspopup="dialog" aria-label="${t('Open')} ${name}"><img src="${escapeHtml(attachment.url)}" alt="${name}" loading="lazy" /></button>`;
  }
  // The file name already ends in its type, so the line under it is only the size, as in the composer.
  return fileChip(`href="${escapeHtml(attachment.url)}" download="${name}"`, 'file', attachment.name, formatSize(attachment.size));
}

// A file as a chip: a link that downloads it, or (in a chat's details) a button that jumps to its message.
function fileChip(attributes, symbol, name, line) {
  const link = attributes.startsWith('href'), tag = link ? 'a' : 'button';
  const label = link ? ` aria-label="${escapeHtml(`${t('Download {name}', { name })} · ${line}`)}"` : '';
  return `
    <${tag} class="message-attachment file-attachment" ${attributes}${label}>
      <span class="file-attachment-icon">${icon(symbol)}</span>
      <span class="file-attachment-copy">
        <strong>${escapeHtml(name)}</strong>
        <small>${escapeHtml(line)}</small>
      </span>
    </${tag}>`;
}

// A small tick beside what is mine: one, it has arrived; two, everyone has read it. A tap says who.
function readTicks(message) {
  const { c, others, read, all } = readState(message);
  const label = !read.length ? t('Sent') : c.type === 'direct' ? t('{name} has read it', { name: calledBy(read[0]) }) : all ? t('Everyone has read it') : t('Read by {count}', { count: read.length });
  return others.length ? `<button class="ticks" type="button" data-message-action="readers" data-message-id="${escapeHtml(message.id)}" aria-haspopup="dialog" aria-label="${escapeHtml(label)}">${icon(all ? 'check-double' : 'check')}</button>` : '';
}

// Who has read it: people first, never who has not. Then the agents that those here know to have it: mine, one that I answered, one that wrote about it. For whoever else here has one a grey sentence says what such a one sees.
function openReaders(id) {
  const m = messageById(id), { c, others, hidden, read } = readState(m), had = Object.entries(m.had ?? {}), row = (uid, name, note = '') => `${avatarMarkup(userById(uid))}<span><strong>${escapeHtml(name)}</strong>${note && `<small>${escapeHtml(note)}</small>`}</span>`;
  const how = (uid, by) => (ownerOf(uid) === app.data.currentUserId ? t('Given to it by you') : by === 'answer' ? t('Your answer to it') : t('Given to it by {name}', { name: calledBy(uid) }));
  const rest = c.memberIds.flatMap((uid) => app.data.agents.filter((a) => a.comes && a.ownerUid === uid && !keptAway(a.uid) && !had.some(([v]) => ownerOf(v) === uid)).map((a) => a.uid));
  const unknown = app.data.settings.readReceipts === false ? t("You turned off read receipts, so you don't see other people's either")
    : !read.length && hidden.length && t("You can't see whether {name} read it", { name: peopleIn(others) }); // not whose it is that hides it
  openDialog(`<h2>${t('Read by')}</h2>
    ${read.length || had.length ? `<div class="face-rows">${read.map((uid) => `<div class="face-row">${row(uid, personName(uid))}</div>`).join('')}${had.map(([uid, by]) => `<button class="face-row" type="button" data-about-agents="${escapeHtml(uid)}">${row(uid, shortByline({ senderId: uid }), how(uid, by))}</button>`).join('')}</div>` : unknown ? '' : `<p class="dialog-subtitle">${t('Nobody yet')}</p>`}
    ${unknown ? `<p class="dialog-subtitle">${escapeHtml(unknown)}</p>` : ''}
    ${rest.length ? `<button class="door-says" type="button" data-about-agents="${escapeHtml(rest.join())}">${wholeWords(haveAgents([...new Set(rest.map(calledBy))]))}</button>` : ''}`, () => openReaders(id));
}

// Ready-made goals, in the words of whoever gives one.
const READY = ['Catch me up', 'Help me reply', 'What does this mean?', 'Translate'];
const readyMade = (text) => READY.some((key) => [key, zh[key]].includes(text));
const wantsDraft = ({ text, assist }) => Boolean(assist?.ownerSends) || /draft|reply|起草|草拟|回复|怎么回/i.test(text);

// Mine that can work: my delegate, else the first.
function assistAgent() {
  const mine = ownedAgents().filter(reachable).map((a) => a.uid);
  return mine.includes(app.data.delegate) ? app.data.delegate : mine[0];
}

// Over plain http, as on a phone that opened the demo over Wi-Fi, no browser gives a microphone and there is nothing to allow.
const micBlocked = (text = 'The microphone is blocked. Allow it in your browser, or type instead.') => (isSecureContext ? text
  : 'The microphone needs a secure address: HTTPS, or localhost on this computer.');

const personName = (uid) => userById(uid)?.name || uid;
// What somebody is called, or the person of an agent: by the first name, or by the whole one where another in one of my chats with them has the same.
function calledBy(uid) {
  const name = personName(ownerOf(uid)), first = firstName(name);
  app.namesakes ??= new Set(app.data.conversations.flatMap((c) => [...sharedFirst(c.memberIds.map(personName))])); // until names may have changed
  return app.namesakes.has(first.toLowerCase()) ? name : first;
}
// Names in a sentence: "you, Leo Martin, and Mia Laurent", "Leo Martin or Sora Kim". Chinese joins a list with 、 (listNames) and
// puts spaces around 或: 和 and 或 would run into Latin names ("muse和kit").
const andNames = (names, type = 'conjunction') => (language !== 'zh-CN' ? new Intl.ListFormat(language, { type }).format(names)
  : type === 'conjunction' ? listNames(names)
  : new Intl.ListFormat(language, { type }).formatToParts(names).map((p) => (p.type === 'literal' && p.value !== '、' ? ` ${p.value} ` : p.value)).join(''));

// --- The card: one for each thing people say yes to, in the column of whoever put it up. A title, at most two grey lines of what was
// said, a hairline, and under it one line on how it stands. Words to tap stand there only while the next step is mine; a tap on the
// card opens the rest.

// People in a sentence, I first: up to `most` by name, beyond that by number. Two whose yes is still missing are joined by 和.
function peopleIn(uids, { most = 3, pair = false } = {}) {
  const others = uids.filter((uid) => uid !== app.data.currentUserId), mine = others.length < uids.length ? [t('you')] : [];
  const many = uids.length > most && others.length > 1, names = [...mine, ...(many ? [t(mine.length ? '{count} others' : '{count} people', { count: others.length })] : others.map(calledBy))];
  return names.length === 2 && (pair || many) ? t('{a} and {b}', { a: names[0], b: names[1] }) : andNames(names);
}

// The words for whoever wants it otherwise: about the time where a time is what it settles, and not a list with one.
// shortcut: without a time of its own the hour is looked for in its words; ask the server once a result says what it settles.
const isTime = (o) => Boolean(o.due) || (!o.text.includes('\n') && /\d\s*[:：]\s*\d\d|[\d一二三四五六七八九十两]\s*点|\b\d{1,2}\s?[ap]\.?m\b/i.test(o.text));
const wishFor = (o) => (isTime(o)
  ? { word: 'Another time', asks: 'When instead?', mine: 'You asked for another time', theirs: '{name} asks for another time', waits: 'You want another time, waiting for {agent}' }
  : { word: 'Change it', asks: 'What should change?', mine: 'You asked for a change', theirs: '{name} asks for a change', waits: 'You want a change, waiting for {agent}' });

// How it stands, in one line: who has said yes, then for whom it waits. The other way round it read as if it waited for those who had.
const lateOf = (o) => o.required.filter((uid) => !o.confirmedBy.includes(uid));
// Of those, whoever has to say yes. Who has said nothing yet for a list (`unsaid`) is asked for their line, and for no yes.
const leftOf = (o) => lateOf(o).filter((uid) => !o.unsaid?.includes(uid));
const missingFrom = (o, most) => peopleIn(leftOf(o), { pair: true, most });
// Whoever was in it and has left the group since.
const goneFrom = (o) => (o.without ?? []).filter((uid) => !chatOf(o).memberIds.includes(uid));
const leftIt = (uids) => t('No longer in the group: {names}', { names: peopleIn(uids) });
// `most`: how many of those it waits for stand by name before there is a number. The card has room for six, and there one looks whom to nudge;
// a line of the chat list or a notification has not. Who has said yes is never more than three.
function outcomeState(o, most) {
  const me = app.data.currentUserId, yes = o.confirmedBy.filter((uid) => uid !== me), mine = yes.length < o.confirmedBy.length;
  const names = capital(peopleIn(mine ? [me, ...yes] : yes, { pair: mine })), others = missingFrom(o, most), who = (uid, mine, theirs) => (uid === me ? t(mine) : t(theirs, { name: calledBy(uid) }));
  if (o.heldFor) {
    if (!o.may.includes('confirm')) return [t('This was not sent'), o.status === 'expired' ? t('Its day is over') : barred(o.wantsOwner)].filter(Boolean).join(' · ');
    return o.reason ? t('It has {reason} in it, so {names} did not get it yet', { reason: t(o.reason), names: peopleIn(o.required.filter((uid) => uid !== me)) }) : firstState(chatOf(o), o);
  }
  if (o.wish) return who(o.wish.by, wishFor(o).mine, wishFor(o).theirs); // until another comes it stands, with every yes it has
  if (o.status === 'proposed') {
    const long = waitedLong(o, serverNow()), unsaid = o.unsaid ?? [], late = peopleIn(unsaid, { pair: true, most });
    if (unsaid.length && !others) return t(long ? 'Nothing from {names}' : unsaid.length > 1 ? 'Still missing: {names}' : 'Still missing: {name}', { name: late, names: late });
    if (o.look && leftOf(o).includes(me)) return t('Is the line about you right?');
    if (o.look) return long ? t('Nothing from {names}', { names: others }) : t(leftOf(o).length > 1 ? (unsaid.length ? '{others} have yet to look. Still missing: {names}' : '{others} have yet to look') : unsaid.length ? '{others} has yet to look. Still missing: {names}' : '{others} has yet to look', { others: capital(others), names: late });
    if (unsaid.length && !long && !leftOf(o).includes(me)) return t('Waiting for {others}. Still missing: {names}', { others, names: late });
    if (long) return t(!o.confirmedBy.length ? 'No luck' : !yes.length ? 'You said yes' : mine || yes.length > 1 ? '{names} said yes' : '{name} said yes', { name: names, names });
    if (!o.confirmedBy.length) return t('Waiting for {names}', { names: others });
    if (mine) return t(yes.length ? '{names} said yes, waiting for {others}' : 'You said yes, waiting for {others}', { names, others });
    const one = leftOf(o).length === 1 && !unsaid.length, many = one && yes.length > 1; // with a line missing it waits for more than that one yes
    if (one && leftOf(o)[0] === me) return t(yes.length > 3 && chatOf(o).memberIds.every((uid) => o.required.includes(uid)) ? 'Everyone but you said yes' : many ? '{names} said yes, waiting for you' : '{name} said yes, waiting for you', { name: names, names });
    return t(many ? '{names} said yes, waiting for {others}' : '{name} said yes, waiting for {others}', { name: names, names, others }); // so also for whoever is not asked
  }
  if (o.status === 'declined') return goneFrom(o).includes(o.declinedBy) ? leftIt([o.declinedBy]) : who(o.declinedBy, wishFor(o).mine, wishFor(o).theirs);
  if (o.status === 'cancelled') return who(o.cancelledBy ?? ownerOf(o.proposedBy), 'You called it off', '{name} called it off');
  if (o.status === 'expired') return t('That day has passed, and it was not settled');
  // The others did not wait for me: that is no no of mine.
  if (o.notAwaited?.includes(me)) return t(isTime(o) ? 'They went ahead. Say so if you want to come' : 'They went ahead');
  if (ownWords(o)) return t('Everyone has replied'); // whatever they said: nothing is settled by it
  // A list that names in its rows all who said yes does not name them again under them, nor whoever sent it.
  const rows = o.text.split('\n').slice(1), inRow = (uid) => uid === ownerOf(o.proposedBy) || rows.some((row) => row.startsWith(calledBy(uid)));
  return rows.length && o.confirmedBy.every(inRow) ? t('Agreed') : t('Agreed: {names}', { names: peopleIn(o.confirmedBy, { most: 6 }) });
}
const dayName = (day) => new Date(Date.UTC(2023, 0, 1 + 'sun mon tue wed thu fri sat'.split(' ').indexOf(day))).toLocaleDateString(language, { weekday: language === 'zh-CN' ? 'short' : 'long', timeZone: 'UTC' }); // that year began on a Sunday
// The same until I have said yes, asked or not: it says besides that what was agreed has changed, and to me alone that a no I typed did not
// end it, for nobody has taken it up.
function cardState(o, me) {
  const state = outcomeState(o, 6);
  if (o.wish) return state;
  if (o.status === 'agreed') return o.otherwise ? t('{state}. If you cannot make it, open this card', { state }) : state;
  if (o.off && !o.otherwise) return t(o.off === 'time' ? 'Not the time you said. {state}' : 'Not the {day} you said. {state}', { day: dayName(o.off), state }); // the reason is behind the tap
  const waits = o.status === 'proposed' && !o.heldFor && !waitedLong(o, serverNow()) && !o.confirmedBy.includes(me), yes = o.confirmedBy, names = capital(peopleIn(yes)), others = missingFrom(o, 6);
  if (!waits || (o.unsaid?.length && !leftOf(o).includes(me))) return state;
  if (o.look) return o.replaces && !o.typed?.[me] ? t('It has changed. {state}', { state }) : state;
  if (o.otherwise) return t(!yes.length ? 'Still waiting for {others}. If it does not suit you, tap {word}' : yes.length > 1 ? '{names} said yes, still waiting for {others}. If it does not suit you, tap {word}'
    : '{name} said yes, still waiting for {others}. If it does not suit you, tap {word}', { name: names, names, others, word: t(wishFor(o).word) });
  if (!o.replaces || o.typed?.[me]) return state;
  return yes.length ? t('It has changed. {state}', { state }) : t('It has changed. Waiting for {names} again', { names: others });
}
// A list in which everybody has their own line, as they typed it, or has only looked over what it says of them: its rows have the names already, and nobody had to say yes to it.
const ownWords = (o) => o.look || (o.text.includes('\n') && o.required.every((uid) => uid === ownerOf(o.proposedBy) || o.typed?.[uid] || o.unsaid?.includes(uid)));

// Who has yet to answer of those a goal of mine asks, or had by `at`. What counts as an answer the server says, with its time, whether my agent has been here or not. Whoever has written something it did not get is not silent.
const missingFor = (c, { asked = [], answeredAt = {}, unseen, confided = [], wrote = [] }, at = '~') => asked.filter((uid) => c.memberIds.includes(uid) && !(answeredAt[uid] <= at) && ![...writersOf(unseen), ...confided, ...wrote].includes(uid));
// What did not go to my agent by itself, and may be an answer, I give it with a tap: the card asks for it with the very line, or under all of them. `unseen`: just those that the tap gives.
const linesIn = (unseen = []) => unseen.map(messageById).filter(Boolean), writersOf = (unseen) => [...new Set(linesIn(unseen).map((m) => ownerOf(m.senderId)))];
// Somebody's words within a sentence of the app: as many as go on one row, a Chinese letter for two.
const inShort = (text) => { const all = [...text.replace(/\s+/g, ' ')]; let room = 28; const fits = all.findIndex((v) => (room -= /[^\u0000-\u02ff\u2010-\u201f]/.test(v) ? 2 : 1) < 0); return fits < 0 ? all.join('') : `${all.slice(0, fits).join('').trimEnd()}…`; };
function notShown({ agentUid, unseen }) {
  const lines = linesIn(unseen), [m] = lines;
  if (!m) return false;
  const agent = agentLabel(agentUid);
  return lines.length > 1 ? t('Show {agent} these {count} lines?', { agent, count: lines.length }) : t('{name} wrote “{text}”: show it to {agent}?', { name: calledBy(ownerOf(m.senderId)), text: inShort(wordsOf(m)), agent });
}
// Those lines, a row each, where the question does not have the one there is whole: nobody gives away what they have not seen. On the card's face stand four, or the first three and how many more.
const rowsUnseen = ({ unseen }) => { const lines = linesIn(unseen), whole = (m) => inShort(wordsOf(m)) === wordsOf(m); return lines.length > 1 || !lines.every(whole) ? lines.map((m) => t('{name}: {text}', { name: calledBy(ownerOf(m.senderId)), text: wordsOf(m) })) : []; };
const showIt = ({ unseen }) => t(linesIn(unseen).length > 1 ? 'Show them' : 'Show it');
const showing = ({ unseen }) => `data-of="${escapeHtml(unseen.join())}" data-show`; // another button once it is about another line: a tap gives just those that stood there
const showWord = (id, assist) => `<button type="button" ${showing(assist)}="${escapeHtml(id)}">${escapeHtml(showIt(assist))}</button>`;
// They have written something that nobody can place, or sent a photo: that is no silence, and my agent has not seen it. While the card asks about a line, that question stands alone.
const notSeen = ({ agentUid, unseen = [], wrote = [] }) => wrote.length > 0 && !unseen.length && t('{agent} has not seen what {names} wrote', { names: peopleIn(wrote), agent: agentLabel(agentUid) });
// They have answered with something that is better between the two of us: my agent did not get it, and only I am told, whether it goes on or not.
const toMeAlone = ({ agentUid, confided = [] }) => confided.length > 0 && t(confided.length > 1 ? '{names} have answered. {agent} was not given these: they are better coming from you.' : '{name} has answered. {agent} was not given this one: it is better coming from you.', { name: peopleIn(confided), names: peopleIn(confided), agent: agentLabel(agentUid) });
const nobodyHas = (c, missing, id) => missing.length > 1 && missing.length === thereAt(c, messageById(id)).length - 1; // one friend has a name
const notHeard = (c, missing, id) => (nobodyHas(c, missing, id) ? t('Nobody has answered yet') : missing.length > 3 ? t('{count} people have not answered', { count: missing.length })
  : t(missing.length > 1 ? '{names} have not answered' : '{names} has not answered', { names: peopleIn(missing) }));
const timeIsUp = ({ deadline }) => Date.parse(deadline) <= serverNow();
const overState = (c, { targetId }, missing) => (nobodyHas(c, missing, targetId) ? t('Time is up, and nobody has answered') : t('Time is up, and {what}', { what: notHeard(c, missing, targetId) }));
// What comes of my goal I see first; the line says whom it still misses of those I asked.
function firstState(c, o) {
  const goal = goalBehind(c, o)?.assist ?? {}, targetId = goal.targetId ?? o.sourceId, missing = missingFor(c, goal);
  // Somebody has answered since it wrote this: the next one says so.
  if (!missing.length && missingFor(c, goal, o.at).length) return notCome(o.id, o.proposedBy, o.at)?.state ?? t('{agent} is on it…', { agent: agentLabel(o.proposedBy) });
  if (missing.length === 1 && askedAlone(c, o)?.said) return t('{name} has answered you alone', { name: calledBy(missing[0]) });
  if (missing.length) return timeIsUp(goal) ? overState(c, { targetId }, missing) : notHeard(c, missing, targetId);
  return t('You see it first');
}
// Its time has come with somebody missing: one friend I ask myself, where they are not alone with me already. `last` is what else there is to do.
const askAloneButton = (uid, about) => `<button type="button" data-ask-alone="${escapeHtml(uid)}" data-about="${escapeHtml(about)}">${escapeHtml(t('Ask {name} alone', { name: calledBy(uid) }))}</button>`;
const overWords = (c, id, missing, last) => (missing.length === 1 && c.type !== 'direct' ? askAloneButton(missing[0], id) : '') + last;
// The one friend whom the list waits for, once I have asked them in our own chat since it came: what they say there only I can bring in. `said`: they have answered. That I asked is known by the words of
// the question; 今晚吃啥 is another matter.
function askedAlone(c, o) {
  const goal = goalBehind(c, o)?.assist, missing = o.heldFor && goal?.asked ? missingFor(c, goal) : [], me = app.data.currentUserId;
  const ours = missing.length === 1 && app.data.conversations.find((v) => v.type === 'direct' && otherOf(v) === missing[0]);
  const since = ours ? saidIn(ours).filter((m) => m.createdAt > o.at) : [], asks = since.find((m) => m.senderId === me && asksTheSame(aloneWords(c, missing[0], goal), m.text));
  return asks ? { uid: missing[0], said: since.some((m) => m.senderId === missing[0] && m.createdAt > asks.createdAt && isAnswer(m, asks.text)) } : null;
}
// What was last asked of somebody, my agent's words or my own, as I would write it to them alone.
function aloneWords(c, uid, { agentUid, asked, targetId }) {
  const said = saidIn(c), last = said.findLast((m) => m.senderId === agentUid && (m.mentions?.includes(uid) || (m.replyToId === targetId && !m.mentions?.length)) && m.seq > messageById(targetId).seq);
  return (last ? [last] : openQuestion(said, app.data.currentUserId, asked, { id: targetId }).lines).map((m) => asMyOwn(m.text, m.mentions, nameInWords)).join('\n');
}
// It stands in my box in our chat of two: I send it, as mine.
async function askAlone(uid, { c, goal }) {
  const text = aloneWords(c, uid, goal.assist);
  closeDialog();
  await openDirectConversation(uid);
  if (activeConversation()?.type !== 'direct' || otherOf(activeConversation()) !== uid) return;
  if (app.goal) closeGoal();
  addToBox(text);
  elements.messageInput.focus();
}

// When it happens: today, tomorrow, or its date with the weekday, so that an agent which wrote the wrong date beside "Friday" is caught by
// whoever says yes. Opened, it names the zone where my clock is not the one it was agreed by, and nobody takes their own hour for the one its
// words give. The card says the day alone where its title has the weekday and the hour of my clock, and nothing where it has the date too.
// In the sheet of a card: the date also where the card says Tomorrow, and nothing that its title has already.
const dueInFull = (due, alone) => formatFullDate(due, alone && onMyClock(due) ? { hour: undefined, minute: undefined } : { weekday: 'short', ...(!onMyClock(due) && { timeZoneName: 'short' }) });
function formatDue(due, alone) {
  const days = daysTo(due), day = days !== undefined && t(days ? 'Tomorrow' : 'Today');
  return day ? [day, !alone && formatTime(due)].filter(Boolean).join(' ') : formatFullDate(due, alone ? { hour: undefined, minute: undefined } : { weekday: 'short' });
}
function whenOf(o, inWords = formatDue) {
  if (!o.due) return '';
  const title = headOf(o), says = (more) => title.includes(new Intl.DateTimeFormat(language, more).format(new Date(o.due))), hour = saysHour(title, o.due);
  return hour && says({ month: 'short', day: 'numeric' }) ? '' : inWords(o.due, hour && (says({ weekday: 'short' }) || says({ weekday: 'long' })));
}

// What the agents said in the talk behind it.
const turnsOf = (c, talk) => (talk ? (indexed().byChat.get(c.id) || []).filter((m) => m.negotiationId === talk && !m.privateTo && !m.deleted) : []);

// The chat is redrawn on every update, so a live region inside it would speak on each redraw. What a card, a request's row or the
// agent strip says is spoken once instead, when it changes or appears (`fresh` when that needs more words) while its chat is on
// screen. Opening a chat, or drawing what is further up in it, says nothing.
function announceCard(id, state, fresh = state) {
  if (app.cardStates?.chat !== app.activeConversationId) app.cardStates = { chat: app.activeConversationId, seen: new Map() };
  const { seen } = app.cardStates, quiet = app.drawn?.chat !== app.activeConversationId || app.drawnBack;
  if (state && !quiet && seen.get(id) !== state && chatOnScreen(app.activeConversationId)) say(seen.has(id) ? state : fresh);
  seen.set(id, state);
}

// `own`: mine alone, which its dashed edge says, and a word for whoever hears it; a result I have first says so itself. `body` is what my agent asks me, or would send, about it. A result can be a list, a
// row for each: that is what everyone gets, so it is in ink; grey is what is said about it. `after`: what my yes sets going, which
// under a list its own word says, "Send to everyone". `face`: the rows that stand on it, without those whose person the sentence names as missing.
// It opens only where its sheet says or offers more than it does itself.
const slipMarkup = ({ id, title, rows: all = [], face: rows = all, lines, body, state, after, asks, gives = [], ready = '', words = '', own = false, working, told, result }, more) => `<div class="slip${own ? ' is-own' : ''}" data-card="${escapeHtml(id)}">
    <${more ? `button type="button" data-open-card="${escapeHtml(id)}" aria-haspopup="dialog"` : 'div'} class="slip-open"><span class="slip-title${result ? ' is-result' : told ? ' is-told' : ''}" dir="auto">${titleMarkup(title)}</span>
      ${result ? rows.map((row) => `<span class="slip-row" dir="auto">${escapeHtml(row)}</span>`).join('') : ''}${lines.map((line) => `<small>${wholeWords(line)}</small>`).join('')}
      <span class="slip-state">${body ? `<span class="slip-body" dir="auto">${escapeHtml(body)}</span>` : ''}${wholeWords(state)}${!rows.length && after ? `<br>${wholeWords(after)}` : ''}</span>${own && !result ? `<span class="${working ? 'slip-mine' : 'sr-only'}">${t('Only you see this')}</span>` : ''}${asks ? `${gives.length > 1 ? (gives.length > 4 ? [...gives.slice(0, 3), t('and {count} more', { count: gives.length - 3 })] : gives).map((row) => `<span class="slip-row is-one" dir="auto">${escapeHtml(row)}</span>`).join('') : ''}<span class="slip-state">${wholeWords(asks)}</span>` : ''}</${more ? 'button' : 'div'}>
    ${answersTo(body || title, ready, words)}</div>`;
// What I can answer there: a group with its matter for a name, since the Tab key alone comes to the words and to nothing before them.
const answersTo = (matter, ready, words) => (ready || words) && `<div role="group" aria-label="${escapeHtml(matter)}">${ready}${words && `<div class="slip-words">${words}</div>`}</div>`;
// The left one opens a field and says nothing yet; the right one is my yes, and sends what my agent showed me first: said in so many
// words where that is more than a time.
const answerWords = (o) => `<button type="button" data-change="${escapeHtml(o.id)}">${t(wishFor(o).word)}</button>${sendWord(o)}`;
const yesWord = (o) => (looksOver(o) ? t('Right') : !o.heldFor || (isTime(o) && !o.reason) ? t('Works for me') : chatOf(o).type === 'direct' ? t('Send to {name}', { name: peopleIn(o.required.filter((uid) => uid !== app.data.currentUserId)) }) : t('Send to everyone'));
const sendWord = (o) => `<button type="button" data-outcome-action="confirm" data-outcome-id="${escapeHtml(o.id)}">${escapeHtml(yesWord(o))}</button>`;

// Wanted otherwise, and nothing has come yet: the card of my agent at work says which one stands until then, and I may take my wish back to it. That is no yes, so it does not sound like one.
const replacing = (o) => t('Replaces: {text}', { text: headOf(o) });
const keepWord = (o) => `<button type="button" data-outcome-action="keep" data-outcome-id="${escapeHtml(o.id)}">${language === 'zh-CN' && !isTime(o) ? '不改了' : t('Never mind')}</button>`;

// A card as it stands in the chat: `by` is whose words it takes the place of, whose face, name and mark stand by it.
function drawCard(v, first) {
  const state = [v.state, v.asks].filter(Boolean).join(' · ');
  announceCard(v.id, [v.body, state].filter(Boolean).join(' · '), [v.body, state, v.title].filter(Boolean).join(' · '));
  const found = v.turns.some((m) => matchesQuery(m, app.messageSearch.toLocaleLowerCase()));
  // At work it stands right under the message I brought along, which it does not say again: its title is what I told my agent. 你说 stays before that,
  // or it looks like something the others have read.
  const { goal } = v, told = v.working && goal?.text && !goal.assist.asked && !readyMade(goal.text) && lineBefore(goal) === v.source && youSaid(goal.text);
  return messageRow({ ...v, senderId: v.by, conversationId: v.c.id }, slipMarkup(told ? { ...v, told, title: told, lines: v.lines.filter((line) => line !== told) } : v, v.goal?.text || v.turns.length || v.seen || v.face?.length < v.rows?.length || v.cells.some(Boolean)), first, found ? ' is-search-match' : '');
}

function resultCard(c, o) {
  const me = app.data.currentUserId, turns = turnsOf(c, o.negotiationId);
  const first = o.heldFor && o.may.includes('confirm'), rows = o.text.split('\n').slice(1), goal = goalBehind(c, o), source = messageById(o.sourceId);
  const asks = first && !o.reason && goal?.assist.asked && c.type !== 'direct' ? goal.assist : {}, missing = missingFor(c, asks), unseen = notShown(asks), gives = rowsUnseen(asks), left = goneFrom(o), without = (o.without ?? []).filter((uid) => !left.includes(uid));
  // What a talk of agents came to is for those who took part, and the others in the group have no card.
  // Its sheet says so (`seen`), and the card itself does not: that kept people from asking the others.
  const parties = c.negotiations.find((n) => n.id === o.negotiationId)?.parties.map(ownerOf) ?? [], seers = c.memberIds.filter((uid) => parties.includes(uid));
  // Another card goes for this one once I send it, or was given up for it and nobody asks me again: I read which.
  const lines = [whenOf(o), ...(o.instead ?? []).map((text) => t('Replaces: {text}', { text })), without.length && t('Not taking part: {names}', { names: peopleIn(without) }), left.length && o.status !== 'declined' && leftIt(left)].filter(Boolean);
  const open = o.required.filter((uid) => uid !== me && !o.typed?.[uid] && !o.unsaid?.includes(uid)), then = first && open.length > 0 && peopleIn(open, { pair: true });
  // Whoever typed their yes taps nothing more: I read what they typed before my own, and later in the sheet. My own words that counted stay on
  // the card. A list has them in my row, and says so where not all of it is what each of us typed.
  const counted = o.typed?.[me] && (rows.length ? !ownWords(o) && t('Your row counts as your yes') : t('You said: {text}', { text: o.typed[me] }));
  const typed = [counted, ...(rows.length ? [] : Object.entries(o.typed ?? {}).filter(([uid]) => uid !== me).map(([uid, text]) => t('{name}: {text}', { name: calledBy(uid), text })))].filter(Boolean);
  if (o.status === 'proposed') lines.push(...typed);
  const closed = notSeen(asks);
  if (closed) lines.push(closed);
  if (o.status === 'agreed' && counted) lines.push(counted);
  // I have typed a no, or another time: nobody has taken it up, and I am told where to.
  // Beside the title and its day the card says one sentence with the names; who has the card stands in its sheet.
  const how = cardState(o, me), goes = then && t(!o.look ? 'Once it is sent, waiting for {names}' : open.length > 1 ? 'Once it is sent, {names} look it over' : 'Once it is sent, {names} looks it over', { names: then });
  const sentence = then && how === t('You see it first') && (o.look ? goes : !rows.length && t('You see it first. Once it is sent, waiting for {names}', { names: then }));
  // Where that sentence names them all, the line under it does not say their names again.
  const named = (uid) => how.toLowerCase().includes((uid === me ? t('you') : calledBy(uid)).toLowerCase());
  const seen = seers.length > 0 && seers.length < c.memberIds.length && (seers.every(named) ? t('The people named above can see this card') : t('{names} can see this card', { names: capital(peopleIn(seers, { pair: true })) }));
  const offer = o.offer && messageById(o.offer); // what I typed myself, to me alone
  const state = offer ? t('“{text}”: add it?', { text: wordsOf(offer) }) : unseen && !missing.length && gives.length < 2 ? '' : sentence || how, after = state !== sentence && goes;
  // Whose row says nothing yet is left out on the face of a list that I have first: the line under it says who is missing, and what I have shown since comes with the next one.
  const notThen = (asks.asked ?? []).filter((uid) => !(asks.answeredAt?.[uid] <= o.at)), late = notThen.length ? notThen : leftOf(o).includes(me) || o.heldFor ? [] : o.unsaid ?? [], silent = late.length > 3 ? late.filter((uid) => uid === me) : late;
  const face = rows.filter((row) => !silent.some((uid) => saysNothing(row, [personName(uid), calledBy(uid)])));
  return { c, id: o.id, own: Boolean(o.heldFor), by: o.proposedBy, releasedBy: o.releasedBy, title: headOf(o), rows, face, lines, typed, after, seen, state, asks: unseen, gives, closed, inside: o.status === 'agreed' && outcomeState(o),
    words: o.may.includes('keep') ? keepWord(o) : offer ? `<button type="button" data-outcome-action="say" data-outcome-id="${escapeHtml(o.id)}" data-line="${escapeHtml(offer.id)}">${t('Add it')}</button>` : o.may.includes('say') ? `<button type="button" data-say="${escapeHtml(o.id)}">${t('Add yours')}</button>` : unseen ? showWord(goal.id, asks) + sendWord(o) : missing.length && !askedAlone(c, o) ? overWords(c, o.id, missing, sendWord(o)) : o.may.includes('confirm') ? answerWords(o) : o.heldFor && o.may.includes('cancel') ? `<button type="button" data-outcome-action="cancel" data-outcome-id="${escapeHtml(o.id)}">${t('Close')}</button>` : '', when: whenOf(o, dueInFull), result: true, turns, goal, source,
    cells: [o.status === 'agreed' && cellTo('data-copy-record', o.id, t('Copy')), offer && !source?.deleted && cellTo('data-say', o.id, t('Add yours')), o.may.includes('line') && !source?.deleted && cellTo('data-my-row', o.id, t('Change my line')), o.may.includes('without') && goAhead(o),
      o.may.includes('decline') && (!o.may.includes('confirm') || unseen || (missing.length > 0 && !askedAlone(c, o))) && cellTo('data-change', o.id, t(wishFor(o).word)), first ? cellTo('data-outcome-action="cancel" data-outcome-id', o.id, t("Don't send")) : !o.heldFor && o.may.includes('cancel') && cellTo('data-call-off', o.id, t('Call it off'))] };
}
// Wanted otherwise, it goes on in the card of my own agent, which says so: the talk it came of, or what I told my agent then. A list for
// which I had it ask once more waits behind that card, until all have answered or my time has come. If nothing comes of it, the card is back as it was.
const goesOnIn = (c, o) => (o.status === 'proposed' && !o.heldFor && !o.wish ? null : c.negotiations.find((n) => n.id === o.negotiationId && n.status !== 'concluded') ??
  conversationMessages(c.id).find((m) => (m.id === o.wish?.goal || (m.assist?.replaces === o.id && m.createdAt >= o.endedAt)) && goalCard(m)) ?? stillAsking(c, o));
const stillAsking = (c, o) => (o.heldFor ? conversationMessages(c.id) : []).find((m) => m.assist?.outcomeId === o.id && !m.assist.ended && !m.deleted && goalCard(m));
// Somebody never answers, and I put it up: with those who have, it can be settled now.
const goAhead = (o) => { const late = lateOf(o).filter((uid) => uid !== app.data.currentUserId); return cellTo(`data-outcome-action="without" data-people="${escapeHtml(late.join())}" data-outcome-id`, o.id, t('Go ahead without {names}', { names: peopleIn(late) })); };
const cellTo = (data, id, label, note = '') => `<button class="cell is-act" type="button" ${data}="${escapeHtml(id)}">${note ? `<span>${escapeHtml(label)}<small>${escapeHtml(note)}</small></span>` : escapeHtml(label)}</button>`;

// --- What my agent has in hand for me, a goal I gave it or a talk of agents it was let into, is the same card and mine alone, until
// there is a result.

const talkById = (id) => app.data.conversations.flatMap((c) => c.negotiations).find((n) => n.id === id);
// What I told my agent about it, which nobody else reads.
const goalBehind = (c, { id, negotiationId = id }) => (indexed().byChat.get(c.id) || []).findLast((m) => m.assist && !m.deleted && [m.assist.negotiationId, m.assist.outcomeId].some((v) => v && [id, negotiationId].includes(v)));
// All I told it about the matter, first to last: what I add later answers what I said before.
const toldIn = (goal) => { const before = messageById(goal.replyToId); return [...(before?.assist ? toldIn(before) : []), goal.text].filter((text, i, all) => text && text !== all[i - 1]); };
const goOn = (goal, agentUid, source) => ({ agentUid, messageId: goal?.text ? goal.id : source?.id, text: goal?.text });
const aboutOf = (topic, words) => (!topic || topic.deleted ? words || t(topic ? 'This message was taken back' : 'A message from before you came') : topic.text ? gistOf(topic.text, topic.mentions, nameInWords) : previewForMessage(topic));
const youSaid = (words, title) => words && words !== title && t('You said: {text}', { text: words });
// Asked once more what nobody answered: the same goal again.
const askAgain = (id, agent) => `<button type="button" data-again="${escapeHtml(id)}">${escapeHtml(t('Let {agent} ask again', { agent }))}</button>`;
// When the day a goal has is over, or whatever time its agent gave it.
const nobodyCame = (n, uids) => t(Math.abs(Date.parse(n.deadline) - Date.parse(n.at ?? n.createdAt) - 864e5) < 36e5 ? 'A day has passed without an answer from {names}' : 'No answer from {names} in time', { names: peopleIn(uids, { pair: true }) });

// The last thing my agent holds back or told me alone about a matter that goes on; its card says it.
const asideOn = (c, about) => conversationMessages(c.id).findLast((m) => m.privateTo && !m.deleted && m.senderId !== app.data.currentUserId && about(m));

// Each of the people in a talk has a card of their own on it. Before I have joined somebody else's it stands on their side, and asks me.
function talkCard(n) {
  const c = app.data.conversations.find((v) => v.negotiations.includes(n)), me = app.data.currentUserId, mine = n.parties.find((uid) => ownerOf(uid) === me), agent = agentLabel(mine);
  const people = [...new Set(n.parties.map(ownerOf))], others = people.filter((uid) => uid !== me), inIt = (uid) => !n.approvedBy || n.approvedBy.includes(ownerOf(uid)), missing = people.filter((uid) => !inIt(uid));
  const turns = turnsOf(c, n.id), was = c.outcomes.findLast((o) => o.negotiationId === n.id);
  const invited = isLive(n) && missing.includes(me), at = invited && n.approveAt?.[me], goal = goalBehind(c, n), said = goal?.text, source = messageById(n.topicId), title = aboutOf(source, n.subject || said);
  const who = { agent, name: calledBy(others[0]), names: peopleIn(others) }, isGone = (uid) => !c.memberIds.includes(uid), out = leaverOf(n);
  // What an agent asks by itself its person has not said, and may not even know of.
  const wants = n.startedBy !== me ? t(n.askedBy?.includes('/') ? "{name}'s AI would like your agents to work it out" : '{name} would like your agents to work it out', { name: calledBy(n.startedBy) })
    : t(others.length > 1 ? '{agent} would like to work it out with the agents of {names}' : "{agent} would like to work it out with {name}'s agent", who);
  const aside = isLive(n) && asideOn(c, (m) => m.negotiationId === n.id && (!m.held || n.status === 'open')), held = aside?.held && heldBack(aside);
  const why = conversationMessages(c.id).find((m) => onCard(m) && m.createdAt === n.endedAt && !m.expired)?.text, over = unsettled(n), again = over && n.startedBy === me && (source || said) && canAsk(mine);
  const come = !held && !invited && n.status === 'open' && !n.heldFor && n.turn && notCome(n.id, n.turn, [n.openedAt ?? n.at, was && movedAt(was), turns.at(-1)?.createdAt].filter(Boolean).sort().at(-1));
  // I named the time and it will be my yes (`settles`): one line says so, and nothing else stands between my words and who sees this.
  const sure = n.settles && t(others.length > 1 ? '{agent} is asking {names}. If it suits them, it is settled' : '{agent} is asking {name}. If it suits them, it is settled', who), first = n.first === true; // else it is the agent that goes first
  const state = held ? held.state : invited ? (at ? t("If you don't answer, {agent} takes it up at {time}", { agent, time: formatTime(at) }) : first ? t('The first time together needs your yes') : wants)
    : out ? (out === me ? t('You stopped it') : t(isGone(out) ? '{name} left the group' : n.wantsOwner ? '{name} would rather hear it from you' : '{name} no longer needs this', { name: calledBy(out) }))
    : over ? (why ? t('No luck: {text}', { text: why }) : missing.length ? nobodyCame(n, missing) : t('No luck'))
    : !isLive(n) ? t('Agreed: {text}', { text: n.summary ?? '' }) // from before results had a card of their own
    : n.heldFor || n.status === 'pending' ? t('Waiting for {name}', { name: peopleIn(n.heldFor ?? missing, { pair: true }) })
    : !n.turn ? t(missing.length > 1 ? '{names} still missing' : 'Only {name} has not answered yet', { name: calledBy(missing[0]), names: peopleIn(missing, { pair: true }) })
    : come ? come.state
    : sure || t(others.length > 1 ? '{agent} is working it out with the agents of {names}, and asks you before it is settled' : "{agent} is working it out with {name}'s agent, and asks you before it is settled", who);
  const keeps = was?.may.includes('keep') && isLive(n) && !held && !invited && was;
  const act = (action, label) => `<button type="button" data-negotiation-action="${action}" data-negotiation-id="${escapeHtml(n.id)}">${escapeHtml(label)}</button>`;
  return { c, id: n.id, own: true, invited, working: isLive(n) && !held && !invited, body: aside?.text, after: held?.after, by: invited && n.startedBy !== me ? n.parties.find((uid) => ownerOf(uid) === n.startedBy) : mine, title, state, turns, goal, source,
    lines: state === sure ? [keeps && replacing(keeps)].filter(Boolean) : [(at || first) && wants, isLive(n) && n.leftBy?.some(isGone) && leftIt(n.leftBy.filter(isGone)), keeps ? replacing(keeps) : was && outcomeState(was), youSaid(said, title)].filter(Boolean).slice(0, 2).concat(held?.lines ?? []),
    words: held ? held.words : invited ? act('decline', t('No need')) + act('approve', t('Let {agent} do it', { agent })) : again ? askAgain(n.id, agent) : (keeps ? keepWord(keeps) : '') + (come?.words ?? ''), come, again: goOn(goal, mine, source),
    cells: [(n.status === 'open' ? !missing.includes(me) : n.status === 'pending' && n.startedBy === me) && cellTo('data-stop', n.id, t('Stop'), turns.length ? t('What was sent stays') : '')] };
}

// A goal my agent sees to alone, or asks somebody in the chat about. Once it has a talk, a result or an answer, that says the rest.
const canAsk = (uid) => ownedAgents().some((a) => a.uid === uid && reachable(a));
function goalCard(m) {
  if (!m) return null;
  const { agentUid, targetId, with: person, asked, ended, negotiationId } = m.assist, c = conversationById(m.conversationId), agent = agentLabel(agentUid), mine = ownedAgents().find((a) => a.uid === agentUid);
  if (!mine || negotiationId || (ended && ended !== 'expired') || (!asked && indexed().answered.has(m.id))) return null;
  // Asked again, it has one card: the new one.
  if (ended && conversationMessages(c.id).some((v) => v.assist && !v.deleted && v.createdAt > m.createdAt && v.assist.targetId === targetId && v.text === m.text)) return null;
  const since = conversationMessages(c.id).filter((v) => v.createdAt > m.createdAt && !v.privateTo && !v.negotiationId && !v.deleted), question = person && since.findLast((v) => v.senderId === agentUid);
  // It waits until a line of theirs went, or I gave it one; to what it only told them any line is an answer.
  const { answeredAt = {} } = m.assist, waits = question && !(asksSomething(question.text) ? answeredAt[person] : since.some((v) => ownerOf(v.senderId) === person && v.createdAt > question.createdAt)), source = messageById(targetId), names = person && calledBy(person);
  // What it asks for me stands in the chat already: its card has my own words, the first of them.
  const mineIs = asked && source && openQuestion(saidIn(c), app.data.currentUserId, asked, { id: targetId }), itAsked = source?.senderId === agentUid && asked;
  const title = itAsked ? toldIn(m)[0] : aboutOf(mineIs ? { ...source, text: mineIs.lines.map((v) => v.text).join('\n') } : source, m.text || t('Catch me up'));
  const aside = !ended && asideOn(c, (v) => v.held && !v.negotiationId && v.senderId === agentUid && v.createdAt > m.createdAt && v.replyToId === (targetId ?? v.replyToId)), held = aside && heldBack(aside);
  const was = c.outcomes.find((o) => o.id === m.assist.replaces), turn = [m.createdAt, ...Object.values(answeredAt), ...since.filter((v) => messageById(v.replyToId)?.senderId === agentUid && ownerOf(v.senderId) !== app.data.currentUserId).map((v) => v.createdAt)].sort().at(-1); // since when it is my agent's
  const wrote = since.some((v) => v.senderId === agentUid), come = !held && reachable(mine) && !waits && notCome(m.id, agentUid, turn);
  const keeps = was?.may.includes('keep') && !held && !ended && was;
  const state = held ? held.state : !asked && toMeAlone(m.assist) ? toMeAlone(m.assist) : ended && !asked ? person && nobodyCame({ ...m.assist, at: m.createdAt }, [person]) : !reachable(mine) ? t('{agent} is disconnected', { agent }) : waits ? (person && notSeen(m.assist)) || t('{agent} asked {names} and waits for an answer', { agent, names })
    : keeps ? t(wishFor(keeps).waits, { agent }) : come ? come.state : t('{agent} is on it…', { agent });
  const card = { c, id: m.id, own: true, working: !held && !ended, by: agentUid, title, lines: [...(keeps ? [youSaid(m.text, title), replacing(keeps)] : [was && outcomeState(was), youSaid(m.text, title)]), asked && toMeAlone(m.assist), ...(held?.lines ?? [])].filter(Boolean), body: aside?.text, after: held?.after, turns: [], goal: m, source, state,
    // Under the question it answers: nothing once the chat shows what it wrote, or a slip of its own what it holds back.
    brief: held || waits ? '' : reachable(mine) && !come && person && !wrote ? t('about to write') : state,
    words: held ? held.words : ended ? (canAsk(agentUid) ? askAgain(m.id, agent) : '') : (keeps ? keepWord(keeps) : '') + (reachable(mine) ? come?.words ?? '' : `<button type="button" data-connect>${t('Connect again')}</button>`), come: !ended && come, again: goOn(m, agentUid, source),
    cells: [!ended && reachable(mine) && cellTo('data-message-action="tell" data-message-id', m.id, t('Tell {agent} more', { agent })),
      ended ? cellTo('data-stop', m.id, t('Close')) : cellTo('data-stop', m.id, t('Stop'), question ? t('What was sent stays') : '')] };
  const unseen = !asked && !held && !ended && notShown(m.assist);
  if (unseen) return { ...card, asks: unseen, gives: rowsUnseen(m.assist), state: waits ? '' : card.state, brief: '', words: showWord(m.id, m.assist) + card.words };
  return asked && !held ? questionCard(m, card, come, reachable(mine)) : card;
}
// One on my own question stands as those it asks answer it, which the app sees by itself, whether my agent has been here or not. Once they
// all have, the agent is awaited; once my time has come with somebody missing, what comes next is mine to say.
function questionCard(m, card, come, connected) {
  const { agentUid, asked, answeredAt, ended, deadline, outcomeId, replaces } = m.assist, { c, id } = card, agent = agentLabel(agentUid), missing = replaces ? [] : missingFor(c, m.assist), unseen = !replaces && notShown(m.assist), list = c.outcomes.find((o) => o.id === outcomeId);
  const gives = rowsUnseen(m.assist), closed = notSeen(m.assist);
  if (closed) Object.assign(card, { closed, lines: [...card.lines, closed] });
  // It comes once all have given it an answer, and at its time for what it has. A photo alone is none, nor what they confide in me: for those there is nothing to open it for.
  const without = replaces ? [] : missingFor(c, { asked, answeredAt }), some = replaces || without.length < asked.length;
  if (list) Object.assign(card, { rows: list.text.split('\n').slice(1), cells: [cellTo('data-outcome-action="confirm" data-outcome-id', list.id, t('Send to everyone')), ...card.cells] });
  if (ended) {
    const last = (some && come?.words) || `<button type="button" data-stop="${escapeHtml(id)}">${t("I'll do it myself")}</button>`;
    return { ...card, asks: unseen, gives, state: missing.length ? overState(c, m.assist, missing) : some ? card.state : t('Time is up'), words: unseen ? showWord(id, m.assist) + last : overWords(c, id, missing, last),
      lines: [...card.lines, (some || missing.length > 0) && come && !(lastHere(agentUid).at > m.createdAt) && t('{agent} has not looked in yet', { agent })].filter(Boolean) };
  }
  // What it asks me about it meanwhile stands here too: the answers of the others go on coming in.
  const ask = conversationMessages(c.id).find((v) => v.replyToId === id && asksHere(v, m));
  if (ask) Object.assign(card, { body: ask.text, ready: readyRows(ask), words: iDoIt(ask) + tellIt(ask) });
  // It asks for their line over its own word. While another word is at hand that question stands in the sheet alone.
  const apart = unseen ? { ...card, cells: [cellTo(showing(m.assist), id, showIt(m.assist), [...gives, unseen].join(' · ')), ...card.cells] } : card;
  if (!connected || !without.length) return apart;
  const { asksAt, calledAt = m.createdAt, targetId } = m.assist, waits = asksAt && !m.assist.calledAt;
  // It is to ask them itself, and not here to do it: the card waits for it, as any other.
  if (come && !ask && asksAt === undefined && !saidIn(c).some((v) => v.senderId === agentUid && [v.id, v.replyToId].includes(targetId) && v.createdAt >= calledAt)) return apart;
  const key = nobodyHas(c, missing, targetId) ? 'Nobody has answered yet, you hear {when}' : missing.length > 1 ? '{names} are missing, you hear {when}' : '{names} is missing, you hear {when}';
  const state = !missing.length ? t('You hear {when}', { when: formatSoon(deadline) }) : waits ? t('Reminds at {time}, tells you at {until}', { time: hourOf(asksAt), until: hourOf(deadline, asksAt) }) : t(key, { names: peopleIn(missing), when: formatSoon(deadline) });
  return { ...(ask ? apart : { ...card, asks: unseen, gives }), come: null, words: ask ? card.words : unseen ? showWord(id, m.assist) : '', state, brief: state };
}

// None of the three sits here: one looks in, does what is its to do and goes again. A card on which mine comes next waits for that and
// opens its app (docs/CONNECT.md, state 7). `since`: from when on it was next. Null where it is here, or was within two minutes: it is at it.
function notCome(id, uid, since) {
  const agent = agentLabel(uid), spoken = t('Waiting for {agent} to look in', { agent });
  if (!gone(uid)) return null;
  if (ownerOf(uid) !== app.data.currentUserId) return { state: spoken };
  const { at, home } = lastHere(uid);
  if (at > since && Date.parse(at) > serverNow() - 120_000) return null;
  return { state: app.sent?.uid === uid && !(at > app.sent.at) ? t('"Look in on Weyuna" is copied, just paste it') : spoken,
    words: home && `<a href="${home}" target="_blank" rel="noopener" data-look-in="${escapeHtml(id)}">${escapeHtml(t('Open {agent}', { agent }))}</a>` };
}
// The link opens its app; what sends it here is copied in the same tap, and the card says so until it has been here.
function sendHere(uid) {
  copyText(t(LOOK_IN), true).then(() => {
    app.sent = { uid, at: new Date(serverNow()).toISOString() };
    setTimeout(renderAll); // the link has to stand until this tap has opened it
  }, () => showToast('Could not copy', 'error'));
}

// One matter goes from the goal over the talk to the result, and an open sheet goes with it.
function matterOf(id) {
  const [c, o] = outcomeById(id), n = !o && talkById(id), m = messageById(id);
  if (o) return goalCard(stillAsking(c, o)) ?? resultCard(c, o);
  if (n) return outcomeById(n.outcomeId)[1] ? matterOf(n.outcomeId) : talkCard(n);
  return !m?.assist || m.deleted ? null : (m.assist.outcomeId && m.assist.ended) || m.assist.negotiationId ? matterOf(m.assist.outcomeId ?? m.assist.negotiationId) : goalCard(m);
}

const chatOf = (o) => outcomeById(o.id)[0];
const outcomeById = (id) => { const c = app.data.conversations.find((v) => v.outcomes.some((o) => o.id === id)); return [c, c?.outcomes.find((o) => o.id === id)]; };

// The rest of a card: what I told my agent, what the agents said, and what I can still do about it.
// `far`: the message it began with is not on the screen, so the sheet leads there. It keeps to that while it is open.
function openCard(id, far = null) {
  const v = matterOf(id);
  if (!v) return closeDialog();
  const { turns, source } = v, told = v.goal ? toldIn(v.goal).filter((text) => text !== v.title) : [];
  far ??= !inSight(source?.id);
  openDialog(`<h2>${headMarkup(v.title)}</h2>
    ${v.rows?.length ? `<p class="slip-body" dir="auto">${v.rows.map(escapeHtml).join('<br>')}</p>` : ''}
    ${v.when ? `<p class="dialog-subtitle">${escapeHtml(v.when)}</p>` : ''}
    ${v.typed?.length ? `<p class="slip-body" dir="auto">${v.typed.map(escapeHtml).join('<br>')}</p>` : ''}
    <p class="list-caption">${[v.inside || v.state, v.after, v.closed, v.seen || (v.goal?.text && !told.length && t('Only you see this'))].filter(Boolean).map(escapeHtml).join('<br>')}</p>
    ${told.length ? `<p class="told">${escapeHtml(t('You said: {text}', { text: told.join('\n') }))}<small>${t('Only you see this')}</small></p>` : ''}
    ${turns.length ? `<p class="list-caption">${t('What they said')}</p><ol class="turns">${turns.map((m) => `<li>${avatarMarkup(userById(ownerOf(m.senderId)))}<p><small>${escapeHtml(calledBy(m.senderId))} <span>AI · ${escapeHtml(agentName(m.senderId))}</span></small>${escapeHtml(wordsOf(m))}</p></li>`).join('')}</ol>` : ''}
    ${v.body ? `<p class="slip-body" dir="auto">${escapeHtml(v.body)}</p>` : ''}
    ${v.gives?.length ? `<p class="slip-body" dir="auto">${v.gives.map(escapeHtml).join('<br>')}</p>` : ''}${v.asks ? `<p class="list-caption">${escapeHtml(v.asks)}</p>` : ''}
    ${v.ready ?? ''}${v.words && `<div class="slip-words">${v.words}</div>`}
    <div class="cells">${far && source && !source.deleted ? cellTo('data-open-message', source.id, t('Show in chat')) : ''}${v.cells.filter(Boolean).join('')}</div>`, () => openCard(id, far));
}

// On a slow line one taps again: while the first is on its way, the same button asks for nothing more.
const underway = new Set();
async function once(target, action, sorry) {
  const what = decisionOf(target.closest('button'));
  if (underway.has(what)) return;
  underway.add(what);
  await safely(action, sorry);
  underway.delete(what);
}

// My yes to a new card while another of the same people still waits: whether that one still stands no words tell, so I am asked. The green answer takes nothing from anybody, for a hasty finger
// lands there; the quiet one costs whoever had said yes to the old card their yes, and I read who that is. Closed, nothing is sent. False where there is nothing to ask, also once that card is gone.
function askStill(id) {
  const [c, o] = outcomeById(id), old = o?.besides && c.outcomes.find((v) => v.id === o.besides);
  if (!old) return false;
  const yes = old.look ? [] : old.confirmedBy.filter((uid) => uid !== app.data.currentUserId), title = headOf(old).replace(/[\s?？!！。.，,:：]+$/, ''), most = language === 'zh-CN' ? 40 : 80, [full, tap] = [escapeHtml(o.id), 'type="button" data-outcome-action="confirm" data-outcome-id'];
  openDialog(`<h2 class="still">${escapeHtml(t('{text}: still on?', { text: title.length > most ? `${title.slice(0, most - 2).trimEnd()}…` : title }))}</h2>
    ${yes.length ? `<p class="dialog-subtitle">${escapeHtml(t(yes.length > 1 ? '{names} have said yes.' : '{name} has said yes.', { name: capital(peopleIn(yes)), names: capital(peopleIn(yes)) }))}</p>` : ''}
    <div class="dialog-actions"><button class="secondary-button" ${tap}="${full}" data-instead="${escapeHtml(old.id)}" data-people="${escapeHtml(yes.join())}">${t('No, this one instead')}</button><button class="primary-button" ${tap}="${full}" data-both>${t('Keep both')}</button></div>`, () => askStill(id) !== false || closeDialog());
}

// A tap on what a card offers, in the chat or in its sheet, which then closes: the card says the rest. False where it was on none of it.
function tapCard({ target }) {
  const on = (name) => target.closest(`[data-${name}]`)?.dataset, open = on('open-card'), change = on('change'), result = on('outcome-action'), talk = on('negotiation-action'), again = on('again'), stop = on('stop'), look = on('look-in'), alone = on('ask-alone'), line = on('say'), row = on('my-row');
  if (open) openCard(open.openCard);
  if (look) sendHere(matterOf(look.lookIn).by);
  if (change) openChange(change.change);
  if (line) {
    if (elements.dialog.open) closeDialog();
    startReply(messageById(outcomeById(line.say)[1].sourceId));
  }
  if (row) changeRow(row.myRow);
  if (alone) void askAlone(alone.askAlone, matterOf(alone.about) ?? { c: activeConversation(), goal: messageById(alone.about) });
  const chat = (c, path) => `/api/conversations/${encodeURIComponent(c.id)}/${path}`, patch = (path, action, more) => api(path, { method: 'PATCH', body: { action, ...more } });
  // What I say to my agent about it.
  const told = target.closest('[data-answer], [data-message-action="tell"], [data-message-action="self"]')?.dataset, note = told && messageById(told.messageId);
  if (note) {
    if (elements.dialog.open) closeDialog();
    if (told.answer) void once(target, () => giveGoal(activeConversation(), { agentUid: note.senderId, text: note.answers[told.answer], messageId: note.id }));
    else if (told.messageAction === 'tell') wake(note.assist?.agentUid ?? note.senderId, note.id);
    else void once(target, () => api(`/api/messages/${encodeURIComponent(note.id)}/self`, { method: 'POST' }), 'That did not work. Try again');
  }
  if (result?.outcomeAction === 'confirm' && !result.instead && result.both == null && askStill(result.outcomeId) !== false) return true;
  const { show, of } = target.closest('[data-show]')?.dataset ?? {};
  if (show) void once(target, async () => { await api(`/api/messages/${encodeURIComponent(show)}/show`, { method: 'POST', body: { lines: of.split(',') } }); await refresh(); }, 'That did not work. Try again');
  const act = result || talk || again || stop || show, v = act && !show && matterOf(result?.outcomeId ?? talk?.negotiationId ?? again?.again ?? stop.stop);
  if (v) void once(target, async () => {
    if (result) await patch(chat(v.c, `outcomes/${encodeURIComponent(result.outcomeId)}`), result.outcomeAction, { ...(result.people && { people: result.people.split(',') }), ...(result.instead && { instead: result.instead, people: result.people.split(',').filter(Boolean) }), ...(result.line && { messageId: result.line }) });
    else if (talk || (stop && talkById(stop.stop))) await patch(chat(v.c, `negotiations/${encodeURIComponent(v.id)}`), talk?.negotiationAction ?? 'stop');
    else if (stop) await api(`/api/messages/${encodeURIComponent(v.id)}`, { method: 'DELETE' });
    else return void await giveGoal(v.c, v.again);
    if (elements.dialog.open) closeDialog();
    await refresh();
  }, 'That did not work. Try again');
  return Boolean(open || look || change || alone || line || row || note || act);
}

// Whoever wants it otherwise says how; until it is sent nobody sees a thing. Whoever has an agent writes to that one alone (`goesTo`), whoever has none into the chat, and the sheet shows which with the signs of the box: dashed and with its
// name in it, or plain, and then the button says who reads it. What I had typed there stays until it is sent.
function openChange(id) {
  const [c, o] = outcomeById(id);
  if (!o?.may.includes('decline')) return;
  const friend = askedAlone(c, o)?.uid, asks = escapeHtml(friend ? t('What did {name} say?', { name: calledBy(friend) }) : t(wishFor(o).asks)), agent = o.goesTo && agentLabel(o.goesTo), theirs = !agent && o.proposedBy.includes('/') && ownerOf(o.proposedBy); // what I write at a card of a friend's agent it reads as well
  const asked = o.heldFor ? [] : o.required.filter((uid) => uid !== app.data.currentUserId && !o.unsaid?.includes(uid)), names = peopleIn(asked);
  const field = `<textarea class="form-textarea" name="text" rows="2" maxlength="500" dir="auto" required aria-label="${asks}" placeholder="${escapeHtml(messageById(o.sourceId)?.demoHint ?? '')}" aria-describedby="change-note"></textarea>`;
  openDialog(`<h2>${asks}</h2>
    <form id="change-form" data-outcome="${escapeHtml(id)}" data-goes-to="${escapeHtml(o.goesTo ?? '')}" data-says="${escapeHtml(friend ? calledBy(friend) : '')}">
      ${agent ? `<div class="to-agent"><span>@${escapeHtml(agent)}</span>${field}</div>` : field}
      <p class="dialog-subtitle" id="change-note"${agent || theirs ? '' : ' hidden'}>${agent ? wholeWords(sentences(seesIt(agent), asked.length > 0 && t(asked.length > 1 ? '{names} are asked again.' : '{name} is asked again.', { name: names, names }))) : theirs ? escapeHtml(t("Also to {name}'s AI.", { name: calledBy(theirs) })) : ''}</p>
      <div class="change-end">${o.heldFor ? '' : `<button class="secondary-button" type="button" data-outcome-action="leave" data-outcome-id="${escapeHtml(id)}">${t('Leave me out this time')}</button>`}<button class="primary-button" type="submit">${agent ? t('Tell it') : toWhom(c)}</button></div>
    </form>`);
  const box = elements.dialogContent.querySelector('textarea'), name = agent && box.previousElementSibling;
  if (name) name.parentElement.style.setProperty('--named', `${name.offsetWidth}px`);
  box.value = app.wishes.get(id) ?? '';
  box.addEventListener('input', () => app.wishes.set(id, box.value));
  box.focus();
}

function sendChange(form) {
  const [c, o] = outcomeById(form.dataset.outcome), { says } = form.dataset, goesTo = form.dataset.goesTo || null, typed = form.elements.text.value.trim(), send = form.querySelector('[type="submit"]');
  const text = says && typed && !typed.includes(says) ? t('{name}: {text}', { name: says, text: typed }).slice(0, 500) : typed; // my agent has to know whose words they are
  if (!text || !o || send.disabled) return;
  send.disabled = true;
  void safely(async () => {
    // What only my own agent reads stays as I wrote it; in the chat a name in it tells whoever is meant.
    const words = goesTo ? { text } : mentionsIn(text, mentionable(c));
    await api(`/api/conversations/${encodeURIComponent(c.id)}/outcomes/${encodeURIComponent(o.id)}`, { method: 'PATCH', body: { action: 'decline', goesTo, ...words } });
    app.wishes.delete(o.id);
    closeDialog();
    await refresh();
    if (c.id === app.activeConversationId) scrollToLatest();
    return true;
  }, 'Could not send the message').then((sent) => {
    send.disabled = false;
    if (sent || navigator.onLine) return;
    Object.assign(form.querySelector('#change-note'), { hidden: false, textContent: notSent() });
    say(notSent());
  });
}

function callLabel(call, caller) {
  const kind = call.type === 'video' ? 'video' : 'voice';
  // Whoever called missed and declined nothing: for them it is what the other side did.
  if (call.status !== 'ended' && caller === app.data.currentUserId) return t(call.status === 'declined' ? 'Call declined' : 'No answer');
  if (call.status !== 'ended') return t(`${call.status === 'declined' ? 'Declined' : 'Missed'} ${kind} call`);
  return t(kind === 'video' ? 'Video call · {duration}' : 'Voice call · {duration}', { duration: formatDuration(call.seconds || 0) });
}

// A call stands where its caller would have written, and a tap calls again.
function renderCall(m, first) {
  const label = callLabel(m.call, m.senderId);
  return messageRow(m, `<button class="message-bubble is-call" data-call-again="${m.call.type}" aria-label="${escapeHtml(`${label} · ${t('Call again')}`)}">${icon(m.call.type === 'video' ? 'video' : 'phone')}${escapeHtml(label)}</button>`, first);
}

function openProposeOutcome(message) {
  const c = conversationById(message.conversationId), me = app.data.currentUserId, people = [message.senderId, ...(message.mentions || [])].map(ownerOf);
  openDialog(`<h2>${t('Make a plan')}</h2>
    <form id="outcome-form" class="outcome-form" data-message-id="${escapeHtml(message.id)}">
      <textarea name="text" maxlength="500" rows="2" dir="auto" required aria-label="${t('Make a plan')}" placeholder="${t('What? Such as: Friday 19:00, hot pot at the usual place')}">${escapeHtml(wordsOf(message))}</textarea>
      <label>${t('When? (optional)')}<input type="datetime-local" name="due" min="${escapeHtml(localInput(Date.now()))}"></label>
      ${c.type === 'group' ? `<fieldset><legend>${t('Who?')}</legend>${c.memberIds.filter((uid) => uid !== me).map((uid) => `<label class="agent-choice"><input type="checkbox" name="people" value="${escapeHtml(uid)}" ${people.includes(uid) ? 'checked' : ''}> ${escapeHtml(personName(uid))}</label>`).join('')}</fieldset>` : ''}
      <p class="dialog-subtitle">${t('It goes to the chat, and counts once everyone says yes')}</p>
      <div class="dialog-actions"><button class="primary-button" type="submit">${t('Send')}</button></div>
    </form>`);
}

// A moment as a date field writes it: local, to the minute.
const localInput = (at) => new Date(at - new Date(at).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
// An agreed result as plain text, for whoever its reader shows it to: everyone by full name, each time with its year and zone.
const formatExact = (iso, more) => new Intl.DateTimeFormat(language, { ...more, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso));
function recordText(c, o) {
  return [t(ownWords(o) ? 'Everyone has replied: {text}' : 'Agreed: {text}', o), o.due && formatExact(o.due, { weekday: 'short' }),
    ...(ownWords(o) ? [] : o.confirmedBy).map((uid, i, all) => { const at = o.confirmedAt?.[uid] ?? (i === all.length - 1 && o.agreedAt); return [t('Works for {name}', { name: personName(uid) }), at && formatExact(at)].filter(Boolean).join(' '); }),
    t('Chat: {name}', { name: c.type === 'direct' ? andNames(c.memberIds.map(personName)) : c.title }), !ownWords(o) && t('Agreed in Weyuna')].filter(Boolean).join('\n');
}

// What this chat has agreed, the latest first; each opens as its card does.
function openShelf(c) {
  const all = c.outcomes.filter((o) => o.status === 'agreed').sort((a, b) => movedAt(b).localeCompare(movedAt(a)));
  openDialog(`<h2>${t('Our plans')}</h2>
    <div class="plans">${all.map((o) => `<button class="cell" type="button" data-open-card="${escapeHtml(o.id)}"><span>${escapeHtml(headOf(o))}<small>${escapeHtml([whenOf(o), outcomeState(o)].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>`, () => openShelf(conversationById(c.id)));
}

// Why what my agent wrote can no longer go out, if so (the server holds to the same, see mayDo in src/agents.js): one of those it is for would rather hear it from me.
const barred = (wants) => (wants ? t('{name} would rather hear it from you', { name: calledBy(wants) }) : '');

// Held back until I have read it, as something of mine is in it: whom it would reach, what they would be asked, and why it cannot go
// any more. The server takes no date more than a day old.
function heldBack(m) {
  const c = conversationById(m.conversationId), me = app.data.currentUserId, talk = m.negotiationId && c.negotiations.find((n) => n.id === m.negotiationId), { due, concludes } = m.held;
  const people = [...new Set((talk ? talk.parties.map(ownerOf) : c.type === 'direct' ? c.memberIds : []).filter((uid) => uid !== me))];
  const why = Date.parse(due) < Date.now() - 864e5 ? t('Its day is over') : talk ? '' : barred(m.wantsOwner);
  const act = (action, label) => `<button type="button" data-held="${action}" data-message-id="${escapeHtml(m.id)}">${t(label)}</button>`;
  return { lines: due ? [formatDue(due)] : [], after: !why && concludes && t('Once it is sent, waiting for {names}', { names: peopleIn([me, ...people], { pair: true }) }),
    state: why ? [t('This was not sent'), why].join(' · ') : people.length ? t('It has {reason} in it, so {names} did not get it yet', { reason: t(m.held.reason), names: peopleIn(people) }) : t('It has {reason} in it, so nobody else got it yet', { reason: t(m.held.reason) }),
    words: why ? act('discard', 'Close') : act('discard', "Don't send") + act('send', 'Send it') };
}

const inColour = (emoji) => (emoji === '❤' ? '❤\uFE0F' : emoji); // by itself this one is drawn as a black sign
// Everything one can do with a message: an emoji, and under them the rest.
function messageMenu(message) {
  const who = speaker(message), id = escapeHtml(message.id), elsewhere = app.data.conversations.some((c) => !c.archived && c.id !== message.conversationId);
  // While agents talk about a message, one agent is settling it with me, or people are asked to confirm something about it,
  // its words stay as asked (the server refuses an edit), so Edit steps aside until that ends.
  const free = who.canEdit && !liveTalkOn(message) && !conversationById(message.conversationId).outcomes.some((o) => o.sourceId === message.id && o.status === 'proposed');
  const item = (action, sign, words) => `<button class="menu-item" data-menu-action="${action}" data-message-id="${id}">${icon(sign)}${words}</button>`;
  return `<div class="menu-emojis" role="group" aria-label="${t('Add an emoji')}">${['❤', '👍', '😂', '👏', '🔥', '🎉'].map((emoji) =>
    `<button data-menu-action="react" data-message-id="${id}" data-emoji="${emoji}" aria-label="${t('React {emoji}', { emoji })}">${inColour(emoji)}</button>`).join('')}</div>
    <div class="menu-message">${message.text ? item('copy', 'copy', t('Copy')) : ''}${item('reply', 'reply', t('Reply'))}${elsewhere ? item('forward', 'forward', t('Forward')) : ''}${
    item('outcome', 'plan', t('Make a plan'))}${free ? item('edit', 'compose', t('Edit')) : ''}${who.canDelete ? item('delete', 'undo', t('Take back')) : ''}</div>`;
}

// On a phone it opens over the message, whichever way it was asked for.
function openMessageMenu(more, where = phoneLayout() ? { by: more.parentElement.querySelector('.message-bubble, .message-attachment').getBoundingClientRect(), over: true } : {}) {
  openPopover(more, messageMenu(messageById(more.dataset.messageId)), where);
}

// The words alone. An agent's say whose they are wherever they are pasted, there by name also when it is mine.
async function copyMessage(message) {
  const agent = speaker(message).via, words = wordsOf(message);
  try {
    await copyText(agent ? t("{name}'s AI ({agent}): {text}", { name: calledBy(message.senderId), agent, text: words }) : words);
    showToast('Copied');
  } catch {
    showToast('Could not copy', 'error');
  }
}

// A row of the stream: the face of the person it is from, on their side, and what stands beside it. Where a run of theirs begins, a
// group says who it is, and an agent's words say that they are: a tap on that says whose agent it is.
function messageRow(m, inside, first, look = '') {
  const who = speaker(m), sender = userById(m.senderId), id = escapeHtml(m.id);
  const named = !who.mine && conversationById(m.conversationId).type === 'group';
  return `
    <article class="message-row${who.mine ? ' is-outgoing' : ''}${who.via ? ' from-agent' : ''}${look}" id="message-${id}" data-message-id="${id}">
      ${avatarMarkup(userById(sender?.ownerUid) ?? sender, 'message-author-avatar')}
      <div class="message-body">
        ${first ? `<div class="message-author${named || who.via ? '' : ' sr-only'}"><strong${named ? '' : ' class="sr-only"'}>${escapeHtml(who.name)}</strong>
          ${who.via ? `<button class="mark" data-message-action="mark" data-message-id="${id}">AI · ${escapeHtml(who.via)}</button>` : ''}</div>` : ''}
        ${inside}
      </div>
    </article>`;
}

// What happened, and what was taken back: a small line in the middle.
const lineMarkup = (m, words) => `<p class="moment" id="message-${escapeHtml(m.id)}">${escapeHtml(words)}</p>`;
const isPicture = (a) => servedUrl(a.url) && /^(image\/(?!svg)|video\/)/.test(a.type || '');
// Under a bubble, as in WeChat; whoever does not know it from there is told by the arrow. Without `m` it is one the reader came after.
// What stands before it in the chat for everybody there.
const lineBefore = (m) => { const all = conversationMessages(m.conversationId); return all.slice(0, all.indexOf(m)).findLast((v) => !v.privateTo && !v.negotiationId && !v.system && !v.deleted); };
const quoteMarkup = (m) => (!m ? `<span class="reply-quote">${t('A message from before you came')}</span>` : `<button class="reply-quote" data-jump-message="${escapeHtml(m.id)}" type="button">${language === 'zh-CN' ? '' : icon('reply')}${escapeHtml(lineOf(m))}</button>`);

// The last word between my agent and me, and it was the agent's, a question: what I say to it belongs there and not into the chat. Not
// under a sentence for my box or what else I asked for ready-made, which asks nothing unless it brought answers, nor under a line the app keeps.
const waitsForMe = (m, request) => (m.answers || (/[?？]\s*$/.test(m.text) && !(request && !wantsDraft(request) && (request.assist.alone || readyMade(request.text))))) &&
  !m.draft && !m.held && !m.expired && !m.negotiationId && ownedAgents().some((a) => a.uid === m.senderId) &&
  conversationMessages(m.conversationId).findLast((v) => v.privateTo && !v.deleted && [v.senderId, v.assist?.agentUid].includes(m.senderId)) === m;
// It asks me something, and I can do that myself instead: not where it may be the sentence I had asked it for.
const asksHere = (m, request) => (m.answers || !(request && wantsDraft(request))) && waitsForMe(m, request);

// The question a goal of mine answers, with what I added since. The two are one matter, so it goes on in the question's slip and has no
// card of its own, until it comes round again: once a day is over, or somebody wants the result otherwise.
function askedIn({ assist, replyToId }) {
  const m = !assist.replaces && messageById(replyToId);
  if (!m?.privateTo || m.deleted || m.held || onCard(m)) return null;
  return !m.assist ? m : !m.assist.ended || m.assist.ended === 'continued' ? askedIn(m) : null;
}

// Words of my agent's to me that the card of their matter says: what it holds back or asks while that goes on, that nobody answered in
// time, or why a talk came to nothing.
function onCard(m) {
  const c = m.privateTo && conversationById(m.conversationId), talk = c && c.negotiations.find((n) => n.id === m.negotiationId);
  const reply = messageById(m.replyToId), { asked, ended } = reply?.assist ?? {};
  return Boolean(c) && (Boolean(m.expired) || c.negotiations.some((n) => n.status === 'unsettled' && n.startedBy === app.data.currentUserId && n.endedAt === m.createdAt) ||
    (talk ? isLive(talk) : asked ? Boolean(ended && ended !== 'answered') || goalCard(reply)?.body === m.text
      : Boolean(m.held) && conversationMessages(c.id).some((v) => v.assist && !v.assist.ended && !v.deleted && !askedIn(v) && goalCard(v)?.body === m.text)));
}

// What I can say to a question of my agent's: one of the answers it brought, a row for each; that I do it myself; or words of mine.
const noteAct = (data, m, label) => `<button type="button" ${data}="${escapeHtml(m.id)}">${escapeHtml(label)}</button>`;
const readyRows = (m) => (m.answers ? `<div class="slip-ready">${m.answers.map((text, i) => noteAct(`data-answer="${i}" data-message-id`, m, text)).join('')}</div>` : '');
const iDoIt = (m) => noteAct('data-message-action="self" data-message-id', m, t("I'll do it myself"));
const tellIt = (m, label = t('Answer {agent}', { agent: agentLabel(m.senderId) })) => noteAct('data-message-action="tell" data-message-id', m, label);

// Of what I wanted to catch up on it did not get all: never why or whose, only how many, and the way to the first.
const leftOutMarkup = (ids) => `<p class="left-out">${t(ids.length > 1 ? '{count} of them were not given to it.' : '1 of them was not given to it.', { count: ids.length })} <button class="text-button" data-jump-message="${escapeHtml(ids[0])}" type="button">${t(ids.length > 1 ? 'Read them yourself' : 'Read it yourself')}</button></p>`;

// What only I see: what my agent answers me, or holds back until I have read it.
function renderNote(m) {
  if (m.deleted || onCard(m) || m.id === fromAgent()?.id) return '';
  const reply = m.replyToId && messageById(m.replyToId), request = reply?.assist ? reply : null, held = m.held && heldBack(m);
  const cites = [...new Set([!(request?.text && !readyMade(request.text)) && request?.assist.targetId, !request && !held && m.replyToId, ...(m.cites || []).filter((id) => id !== request?.assist.targetId)])].map(messageById).filter((v) => v && !v.deleted);
  // Whoever asked wants me and not my agent: the matter is back with me. Asked for a sentence, it may have written one without saying
  // so, or a question back: then both are offered.
  const back = !request && reply && (indexed().byChat.get(m.conversationId) || []).find((v) => v.assist?.ended === 'returned' && v.assist.targetId === reply.id && v.assist.agentUid === m.senderId), who = back && back.assist.asked?.[0];
  const said = conversationMessages(m.conversationId).filter((v) => v.assist && !v.deleted && askedIn(v) === m), last = said.at(-1), goes = !back && last && !last.assist.ended && goalCard(last), asks = !back && asksHere(m, request);
  if (goes) announceCard(last.id, goes.brief); // it has no card to say so
  const words = held ? held.words : asks || goes ? iDoIt(m) + (asks ? tellIt(m) : (!goes.body && goes.words) || tellIt(last, t('Say more')))
    : who ? (conversationById(m.conversationId).type === 'direct' ? '' : askAloneButton(who, back.id)) : back && !reply.deleted ? `<button type="button" data-message-action="reply" data-message-id="${escapeHtml(reply.id)}">${escapeHtml(t('Reply to {name}', { name: calledBy(reply.senderId) }))}</button>`
    : [waitsForMe(m, request) && tellIt(m), (m.draft || (request && wantsDraft(request))) && noteAct('data-use-draft', m, t('Edit and send'))].filter(Boolean).join('');
  return messageRow(m, `<div class="slip is-own is-note">
      <div class="slip-open">${(m.attachments || []).map((a) => attachmentMarkup(a, m)).join('')}
        ${m.text ? `<p class="message-text" dir="auto">${richText(m.text, m.mentions, true, nameInWords)}</p>` : ''}
        ${request?.text && !readyMade(request.text) ? `<small>${escapeHtml(t('You said: {text}', { text: request.text }))}</small>` : ''}
        ${said.map((v) => `<small>${escapeHtml(t('You answered: {text}', { text: v.text }))}</small>`).join('')}
        ${cites.map(quoteMarkup).join('')}
        ${(held?.lines ?? []).map((line) => `<small>${escapeHtml(line)}</small>`).join('')}
        ${request?.leftOut?.length ? leftOutMarkup(request.leftOut) : ''}
        <p class="slip-state"><span>${(held ? [held.state, held.after] : [[t('Only you see this'), goes?.brief].filter(Boolean).join(' · ')]).filter(Boolean).map(escapeHtml).join('<br>')}</span>${held || asks || goes ? '' : noteAct('data-message-action="dismiss" data-message-id', m, t('Close'))}</p></div>
      ${answersTo(m.text, asks ? readyRows(m) : '', words)}</div>`, true, matchesQuery(m, app.messageSearch.toLocaleLowerCase()) ? ' is-search-match' : '');
}

// Under the first message of a friend's agent in this chat stands once whose it is and what it sees, for everybody but that friend. Where it writes under a line of mine that it has (`had`), and
// I had written nothing between the two, I read that. A tap opens what its mark opens.
function whoseItIs(m) {
  const said = m.senderId.includes('/') && ownerOf(m.senderId) !== app.data.currentUserId ? conversationMessages(m.conversationId).filter((v) => !v.privateTo && !v.negotiationId && !v.system) : [];
  if (said.find((v) => v.senderId === m.senderId) !== m) return '';
  const me = app.data.currentUserId, two = conversationById(m.conversationId).type === 'direct', to = messageById(m.replyToId), mine = to?.senderId === me && Boolean(to.had?.[m.senderId]) && !said.slice(said.indexOf(to) + 1, said.indexOf(m)).some((v) => v.senderId === me);
  const words = t(two ? (mine ? "{agent} is {name}'s AI assistant. It sees only what {name} gives it, such as your line above, and what you answer it." : "{agent} is {name}'s AI assistant. It sees only what {name} gives it and what you answer it.")
    : mine ? "{agent} is {name}'s AI assistant. It sees only what {name} gives it, such as your line above, and what people here answer it." : "{agent} is {name}'s AI assistant. It sees only what {name} gives it and what people here answer it.", { agent: agentName(m.senderId), name: calledBy(m.senderId) });
  return `<button class="who-line" type="button" data-message-action="mark" data-message-id="${escapeHtml(m.id)}" aria-haspopup="dialog">${wholeWords(words)}</button>`;
}

// `previous` is what the same run may go on from: none after a pause, a line or a card.
function renderMessage(message, previous) {
  // What came to nothing moves to the end, where my agent says so.
  const goal = message.assist && !message.assist.ended ? message : message.expired && messageById(message.expired), card = goal?.assist && goalCard(goal);
  if (card && !(goal === message && askedIn(goal))) return drawCard(card, true);
  if (message.assist) return '';
  const first = previous?.senderId !== message.senderId;
  if (message.call) return renderCall(message, first);
  // To whoever came it says who is here, where what they can read begins.
  if (message.system) return message.system.kind === 'joined' && message.senderId === app.data.currentUserId && conversationById(message.conversationId).since?.[message.senderId] !== message.seq ? '' : lineMarkup(message, systemLine(message));
  if (message.privateTo) return renderNote(message);
  if (message.deleted) return lineMarkup(message, takenBack(message));
  const c = conversationById(message.conversationId), id = escapeHtml(message.id), reply = message.replyToId && messageById(message.replyToId);
  // An emoji on its own already means one person; the count starts at two.
  const reactions = (message.reactions || []).filter((reaction) => reaction.userIds.length).map((reaction) => `
        <button class="reaction-chip${reaction.userIds.includes(app.data.currentUserId) ? ' is-mine' : ''}" data-message-action="react" data-message-id="${id}" data-emoji="${escapeHtml(reaction.emoji)}" aria-label="${escapeHtml(t('React {emoji}', { emoji: reaction.emoji }))}">
          <span>${escapeHtml(inColour(reaction.emoji))}</span>${reaction.userIds.length > 1 ? `<small>${reaction.userIds.length}</small>` : ''}</button>`).join('');
  // Who first wrote it: a person, or an agent, which is named with its owner even if I never met it.
  const from = message.forwardedFrom?.senderId;
  // An agent that asks for its person says so in its words: the line of theirs it goes on is not quoted under it as well.
  const goesOn = reply && ownerOf(message.senderId) === reply.senderId && message.senderId !== reply.senderId;
  // Nor is the line right above it that it answers. Whoever replies by hand quotes on purpose.
  const under = reply && message.senderId.includes('/') && lineBefore(message) === reply;
  const files = message.attachments || [], pictures = files.filter(isPicture), inside = files.filter((a) => !isPicture(a)).map((a) => attachmentMarkup(a, message)).join('') +
    (message.text ? `<p class="message-text" dir="auto">${richText(message.text, message.mentions, message.senderId.includes('/'), nameInWords)}</p>` : '');
  const parts = [...pictures.map((a) => attachmentMarkup(a, message)), inside && `<div class="message-bubble">${inside}${message.editedAt ? ` <small class="message-edited">${t("edited")}</small>` : ''}</div>`].filter(Boolean);
  if (ownerOf(message.senderId) === app.data.currentUserId && parts.length) parts.push(`<div class="sent">${parts.pop()}${readTicks(message)}</div>`);
  return messageRow(message, `
        ${from ? `<small class="message-from">${escapeHtml(from === app.data.currentUserId ? t('Forwarded from you') : `${t('Forwarded from')} ${shortByline({ senderId: from })}`)}</small>` : ''}
        ${parts.join('')}
        ${message.replyToId && !message.linked && !reply?.deleted && !goesOn && !under ? quoteMarkup(reply) : ''}
        ${reactions ? `<div class="message-reactions">${reactions}</div>` : ''}
        ${whoseItIs(message)}
        <button class="message-more" data-message-action="more" data-message-id="${id}" aria-haspopup="menu" aria-label="${t('More')}" title="${t('More')}">${icon('more')}</button>`, first, matchesQuery(message, app.messageSearch.toLocaleLowerCase()) ? ' is-search-match' : '');
}

// A talk I take part in that is still going on about this message (talks I take no part in never reach me).
const liveTalkOn = (message) => !!conversationById(message?.conversationId)?.negotiations.some((n) => n.topicId === message.id && isLive(n));

// The question of a friend's agent that waits for me here: the newest one that I have not tapped away for this line, or this one, until I have answered it and two minutes more. The server says which (asksMe).
const waitsUnder = (c, only) => c?.asksMe?.find(({ id, until }) => (only ? id === only : !(messageById(id)?.seq <= app.forThem)) && !(Date.parse(until) <= serverNow()) && messageById(id) && !messageById(id).deleted)?.id ?? null;
// What stands under my field by itself comes, goes and gives its place free only as my fingers go to the keys: with the keyboard on a phone, with the first letter of a line anywhere. In between
// nothing at the box moves, so that no finger on its way to Send meets the ×, and none that has met it meets Send. A line I have begun keeps what stood there at its first letter, or nothing: also as a draft.
// Of a question of an agent that is the place alone: the strip itself stands in it only while my line, as it stands, would go to that agent (checkStrip), and never over an empty field.
// The × is for that line alone: until I have sent it, or leave the field with nothing written. What is asked only after it I have not tapped away.
function strip(away) {
  const c = activeConversation(), was = [app.linkedTo, app.saysOf].join();
  app.linkedTo = away || !c || !fieldFree() ? null : waitsUnder(c);
  app.saysOf = away || app.linkedTo ? null : answersFirst(c);
  app.placeKept = false;
  app.past = !goesTo(app.linkedTo);
  if (was !== [app.linkedTo, app.saysOf].join() || !elements.replyBanner.hidden) renderComposerBanner();
}
const waitsHere = (c) => Boolean(c?.asksMe?.some(({ until }) => !(Date.parse(until) <= serverNow())));
// Whether my line as it stands goes to the agent that asks me this: what the server decides by the same judge, on what I have here (isPlain in src/agents.js).
const called = remembered();
function goesTo(id) {
  const asks = messageById(id), c = activeConversation(), me = app.data?.currentUserId, { text, mentions } = mentionsIn(elements.messageInput.value.trim(), c ? mentionable(c) : []);
  if (!asks || !text) return false;
  const owner = ownerOf(asks.senderId), said = saidIn(c), since = said.filter((m) => m.seq > asks.seq), went = since.findLast((m) => m.linked && m.replyToId === id && m.senderId === me);
  const others = [...new Set([...c.memberIds, ...said.map((m) => ownerOf(m.senderId))])].filter((uid) => ![me, owner].includes(uid)).map((uid) => { const name = personName(uid); return called(`${uid}\0${name}`, () => calling([name, firstName(name), uid])); });
  return !mentions.some((uid) => uid !== owner) && goes(asks.text, text, { since: since.filter((m) => m.senderId !== asks.senderId && !(m.linked && m.replyToId === id)).map((m) => ({ text: m.text, attachments: m.attachments, own: m.senderId === me, owner: m.senderId === owner })), others, soon: serverNow() - Date.parse(went?.createdAt) <= 120_000 });
}
// Asked with each letter, at once, for what I send before the strip stood does not go; not within a word that is still being put together from pinyin. Within a word of Latin letters it does not go for a moment, or it would blink: Thursday w.
function checkStrip(now) {
  const { value, selectionStart } = elements.messageInput;
  clearTimeout(app.stripTimer);
  if (!app.linkedTo || app.composing || app.past === !goesTo(app.linkedTo)) return;
  if (!app.past && now !== true && /[a-z'’]$/i.test(value.slice(0, selectionStart))) return void (app.stripTimer = setTimeout(checkStrip, 400, true));
  app.past = !app.past;
  renderComposerBanner();
  if (!app.past) say(elements.replyText.textContent);
}
// The place that was kept is free with the next letter, unless an agent's question waits here still: then it stays for this line. And the words may name somebody now, or nobody any more.
function saysWho() {
  const c = activeConversation(), says = app.linkedTo ? null : answersFirst(c), kept = Boolean(app.placeKept) && waitsHere(c);
  if (Boolean(app.placeKept) === kept && says === app.saysOf) return;
  Object.assign(app, { placeKept: kept, saysOf: says });
  renderComposerBanner();
}
// The question I have tapped away for the line I am writing: the message says so, for whoever sent that agent is told that it got nothing.
const tappedAway = (c) => app.forThem && saidIn(c).find((m) => m.seq === app.forThem && m.senderId.includes('/'))?.id;
const fieldFree = () => !app.goal && !app.replyToId && !app.editingMessageId && !app.attachment && !app.recording;
// While somebody is away their AI gets the line that asks them something and answers first. Whoever writes to them reads that in the place of a strip before they send: in a chat of two with every line, in a group once they name them. Not while the question of an agent waits for them here: then no line goes that way.
const answersFirst = (c) => (c?.awayFirst && !waitsHere(c) && fieldFree() && c.awayFirst.find((uid) => c.type === 'direct' || mentionsIn(elements.messageInput.value, mentionable(c)).mentions.includes(uid))) || null;

// The empty box says to my agent what it wants to know; in the chat it says nothing.
function syncComposerHint() {
  const { goal } = app, box = elements.messageInput, c = activeConversation();
  box.maxLength = goal ? 500 : 4000;
  // Whom my words go to, for whoever hears the box and does not see the chat over it.
  const to = goal ? t('For {name}', { name: agentLabel(goal.agentUid) }) : !c ? t('Message') : c.type === 'direct' ? t('Message to {name}', { name: calledBy(otherOf(c)) }) : t('Message to {group}', { group: c.title });
  for (const named of [box, elements.composer]) named.setAttribute('aria-label', to);
  if (goal) {
    const about = brought(), agent = agentLabel(goal.agentUid), example = (about ?? c)?.demoHint; // what the demo has to do there
    return void (box.placeholder = goal.leaving ? t('Sending…') : boxCard() ? t(wishFor(boxCard()).asks) : example ? example
      : about?.draft ? t('What should change?') : about?.privateTo ? t(about.assist ? 'What else should {agent} know?' : 'Your answer', { agent })
      : along().away && c.type === 'direct' ? t('What do you want to tell {name}?', { name: calledBy(along().away) }) : boxAsks() ? t('Anything else to ask? (optional)') : about && !isMine(about) ? t('What should it say? (optional)')
      : c.type === 'direct' ? t('What should it do? Such as: find an evening for dinner with {name}', { name: calledBy(otherOf(c)) }) : t("What should it do? Such as: I'm off to bed, ask who brings what"));
  }
  box.placeholder = '';
}

function renderMissed(v) {
  const words = [t('Agreed without {name}', { name: agentName(v.uid) }), v.subject].filter(Boolean).join(' · ');
  announceCard(`missed ${v.at}`, words);
  return `<p class="moment">${escapeHtml(words)}</p>`;
}

// A card I just opened or made comes into view whole; one taller than the chat, from its top.
function showCard(id) {
  requestAnimationFrame(() => {
    const card = elements.messageFlow.querySelector(`[data-card="${CSS.escape(id)}"]`)?.closest('.message-row');
    card?.scrollIntoView({ block: card.offsetHeight > elements.messageScroller.clientHeight ? 'start' : 'nearest' });
  });
}

// The open chat draws its latest messages, 100 being several screens: on a slow phone each further hundred adds about a quarter
// of a second to every update. Earlier ones are drawn when the person scrolls up or follows something that points at one (drawBack).
// shortcut: what is drawn only grows until another chat is opened, so after reading far up each update costs what it did; draw
// a span around the place being read if people do that often.
const DRAWN = 100;

// Two messages this far apart have the time between them, and the later one says again who wrote it.
const PAUSE = 5 * 6e4;

// A message or a card that cannot be drawn takes nothing with it: the others stand, and its place says that much and no more, since nobody
// knows then what it holds. The console has the error, on which the walks fail.
const unshown = () => `<p class="moment">${t('This one cannot be shown')}</p>`;
function attempt(make, otherwise) {
  try {
    return make();
  } catch (error) {
    console.error('One in this chat cannot be shown', error);
    return otherwise;
  }
}

// The cards of a chat by their time: each where its matter began, and at the end once it waits for a yes or is over.
function cardsIn(c) {
  const me = app.data.currentUserId, made = (list, card) => list.map((v) => attempt(() => card(v), { id: v.id, at: v.at })).filter(Boolean);
  const results = made(c.outcomes, (o) => !goesOnIn(c, o) && { at: movedAt(o), ...resultCard(c, o) });
  // Started again after it came to nothing, a talk has one card, the last. One I wanted no part of has none, nor one after which my goal waits
  // for their answer as before.
  const waits = (n) => !isLive(n) && goalCard(messageById(messageById(n.topicId)?.goalId));
  const talks = made(c.negotiations, (n) => !c.outcomes.some((o) => o.id === n.outcomeId) && !(n.status === 'declined' && n.declinedBy === me) && !waits(n) && (!n.topicId || n === c.negotiations.findLast((v) => v.topicId === n.topicId))
    && { at: (!isLive(n) && n.endedAt) || later(n.at, c.outcomes.filter((o) => o.negotiationId === n.id).map(movedAt).at(-1)), ...talkCard(n) });
  // A talk that went on without me: I have no card for it, only that it was settled.
  const missed = (c.missed ?? []).filter((v) => v.settled).map((v) => ({ id: `missed ${v.at}`, at: v.at, draw: () => renderMissed(v) }));
  return [...results.concat(talks).map((v) => ({ ...v, draw: v.c ? (first) => drawCard(v, first) : unshown })), ...missed].sort((a, b) => a.at.localeCompare(b.at));
}

// The messages of a chat from one place to another (oldest first), with the cards among them. Each is drawn knowing what came
// before it, so a stretch drawn later joins what is already in the page.
function flowMarkup(conversation, all, from, to = all.length) {
  let before = from - 1;
  while (all[before]?.negotiationId) before--;
  let last = all[before]?.createdAt, run = all[before] ?? null;
  const output = [];
  // Whoever goes on in the same breath is not named again; after a pause the time stands between. `next` is what the run goes on from.
  const put = (at, draw, next = null) => {
    const pause = !last || Date.parse(at) - Date.parse(last) >= PAUSE, lost = unshown(), drawn = attempt(() => draw(pause ? null : run), lost);
    if (!drawn) return;
    if (pause) output.push(`<p class="moment"><time datetime="${escapeHtml(at)}">${escapeHtml(formatPause(at))}</time></p>`);
    output.push(drawn);
    last = at;
    run = drawn === lost ? null : next;
  };
  const cards = cardsIn(conversation).filter((v) => !(v.at <= all[from - 1]?.createdAt) && (to === all.length || v.at <= all[to - 1].createdAt));
  const card = (v) => put(v.at, (previous) => v.draw(previous?.senderId !== v.by), v.by && { senderId: v.by });
  for (const message of all.slice(from, to)) {
    if (message.negotiationId && !isAside(conversation, message)) continue;
    while (cards[0]?.at <= message.createdAt) card(cards.shift()); // of the same moment, the card first: my words say what I want instead of it
    // Where the new ones begin is said only when they fill more than the screen, so that I stand at it (see showNew).
    if (message.id === app.newFrom) {
      output.push(`<p class="moment${app.newShown ? '' : ' sr-only'}" id="new-line">${t('New messages from here')}</p>`);
      run = null;
    }
    put(message.createdAt, (previous) => renderMessage(message, previous), message.system || message.deleted || message.privateTo || message.assist ? null : message);
  }
  cards.forEach(card);
  return output.join('');
}

// Of a talk only its card stands in the chat, and, until I have said yes or no, the last thing my agent tells me alone about the result:
// such as that it says what was never agreed.
function isAside(c, m) {
  const talk = c.negotiations.find((n) => n.id === m.negotiationId), mine = (v) => v.negotiationId === talk?.id && v.privateTo && !v.held && !v.deleted;
  return mine(m) && c.outcomes.some((o) => o.id === talk.outcomeId && o.may.includes('confirm')) && m === (indexed().byChat.get(c.id) || []).findLast(mine);
}

// What others, or my own agent to me, wrote in the chat on screen, said as it arrives. My own words I know (a line about
// my agent coming or going only bears my name), an agents' talk speaks through its card, and a call's end is said by the call.
function sayMessages(fresh) {
  if (!chatOnScreen(app.activeConversationId)) return;
  const heard = fresh.filter((m) => (m.senderId !== app.data.currentUserId || m.system?.uid) && !onCard(m) && (!m.negotiationId || (m.privateTo && !m.held)) && !m.deleted && (!m.call || m.call.status === 'missed'));
  for (const m of heard) say((m.system ? [systemLine(m)] : [m.privateTo && t('Only you see this'), lineOf(m)]).filter(Boolean).join(' · '), true);
}

// The same for a chat that is not on the screen, once until I open it: from whom or in which group, never what it says. Not from one I muted, nor while
// this page is out of sight, where a notification does it. `before`: how far each chat went.
function sayElsewhere(before) {
  const told = app.told ??= new Set(), me = app.data.currentUserId;
  for (const c of app.data.conversations) {
    if (!c.unread || (onChats() && chatOnScreen(c.id))) told.delete(c.id);
    if (!c.unread || c.muted || document.hidden || told.has(c.id) || (onChats() && chatOnScreen(c.id)) || c.lastSeq === before.get(c.id)) continue;
    const fresh = conversationMessages(c.id).filter((m) => m.seq > (before.get(c.id) ?? 0) && ownerOf(m.senderId) !== me && !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted);
    if (!fresh.length) continue;
    told.add(c.id);
    say(c.type === 'direct' ? t('New message from {name}', { name: calledBy(otherOf(c)) }) : t(fresh.some((m) => m.mentions?.includes(me)) ? 'You were mentioned in {group}' : 'New messages in {group}', { group: c.title }));
  }
}

// The buttons that settle something for good, or for others too.
const DECIDES = '[data-outcome-action], [data-negotiation-action], [data-stop], [data-again], [data-held], [data-unblock], [data-keep-away], [data-answer], [data-message-action="self"], [data-end-device], [data-change], [data-call-accept], [data-call-decline], [data-join-call], [data-end-reading], [data-switch], [data-show]';

// Those that send what is in the box, to the chat or to my agent, which may then go and ask; that ask a friend to let it in; and that ring somebody.
const SENDS = '#send-button, #send-recording, [data-start-direct], [data-goes], [data-until], [data-ready], [data-plus], [data-call-again], [data-sure], #end-call';

const IN_PASSING = 350; // ms
const decisionOf = (el) => JSON.stringify(el.dataset);
const decisionsShown = () => new Map([...document.querySelectorAll(DECIDES)].map((el) => [decisionOf(el), el.getBoundingClientRect()]));

// The chat, what it asks above it or a window over it is drawn anew by itself: `before` is what whoever presses now may still have seen.
function decisionsMoved(before, ago = 0) {
  const now = performance.now();
  app.moved = [...(app.moved ?? []).filter((m) => now - m.at < IN_PASSING), { at: now - ago, before }];
}

// Meant for something else: the button came, or took another one's place, sooner before than anyone sees it, decides and presses.
function pressedInPassing(button, x, y) {
  const seen = app.moved?.find((m) => performance.now() - m.at < IN_PASSING)?.before;
  if (!seen) return false;
  const there = [...seen].find(([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)?.[0];
  return there ? there !== decisionOf(button) : button.matches(DECIDES); // new, or pushed there by what somebody wrote
}

function renderMessages({ scroll = false } = {}) {
  const conversation = activeConversation();
  if (!conversation) {
    elements.messageFlow.innerHTML = '';
    return;
  }
  const all = conversationMessages(conversation.id), scroller = elements.messageScroller, opened = app.drawn?.chat !== conversation.id;
  const from = opened ? Math.max(0, all.length - DRAWN) : app.drawn.from;
  const touched = elements.messageFlow.querySelector('.is-touched')?.id, decisions = decisionsShown();
  if (opened) elements.messageFlow.innerHTML = '';
  const alone = conversation.type === 'group' && conversation.memberIds.length < 2;
  draw(elements.messageFlow, flowMarkup(conversation, all, from) + (alone ? `<div class="conversation-empty"><span>${t('Only you are here so far')}${nobodyYet(conversation, all) ? `<br>${t('What you write now, friends who come in will read.')}` : ''}</span><button class="primary-button" type="button" data-bring-friends>${t('Bring your friends in')}</button></div>` : ''));
  // What a tap or a jump put on a message stays, whoever writes meanwhile.
  if (app.highlighted) element(app.highlighted)?.classList.add('is-highlighted');
  if (touched) element(touched)?.classList.add('is-touched');
  if (opened) app.drawn = { chat: conversation.id, from }; // set once it is drawn: until then its cards say nothing
  else sayMessages(all.slice(app.drawn.count));
  app.drawn.count = all.length;
  decisionsMoved(decisions);
  if (!elements.menu.hidden) app.menuAnchor.isConnected ? app.menuAnchor.setAttribute('aria-expanded', 'true') : closePopover(); // its message was deleted
  // Agents' turns fold into their talk's card, so a long run of them can leave too little to scroll, and nothing would ask for
  // what came before.
  while (app.drawn.from && scroller.clientHeight && scroller.scrollHeight <= scroller.clientHeight) if (!drawEarlier()) break;
  renderMatches();

  syncTab();
  syncComposerHint();
  // A chat just opened is at its end at once, not after a ride through its history.
  if (!scroll) return;
  app.atLatest = true;
  // Unless I scroll up before the next frame: while messages come one on another, each would pull me down again.
  requestAnimationFrame(() => { if (opened || app.atLatest) scrollToLatest(opened); if (opened) showNew(); else syncTab(); });
}

// One small tab at the edge says what else is here: the card that waits for me when it is out of view; else what became of a
// result I had said yes to, until its card has been on screen (`looked`: the chat stands where I left it or put it); else what I missed.
function syncTab(looked) {
  const box = elements.messageScroller.getBoundingClientRect(), c = activeConversation(), tab = elements.chatTab;
  const waits = c ? waitingOnMe(c) : [], off = [...elements.messageFlow.querySelectorAll('[data-outcome-action="confirm"], [data-outcome-action="say"], [data-say]')]
    .filter((b) => { const r = b.getBoundingClientRect(); return (r.bottom <= box.top || r.top >= box.bottom) && waits.some((v) => v.id === (b.dataset.say ?? b.dataset.outcomeId)); }).map((b) => b.dataset.say ?? b.dataset.outcomeId).at(-1);
  // A card further up than what is drawn is out of view as well.
  const o = waits.findLast((v) => (off ? v.id === off : cardIndex(c, v.id) < app.drawn?.from));
  if (c?.news) app.news = c.news;
  const news = c && tidings(c).find((v) => v.id === app.news), cardOf = (v) => (goesOnIn(c, v) ?? v).id;
  const card = news && elements.messageFlow.querySelector(`[data-card="${CSS.escape(cardOf(news))}"]`)?.getBoundingClientRect();
  const seen = card && card.bottom > box.top && card.top < box.bottom;
  if (looked && seen) app.news = null;
  // At the end, with the line drawn where the new ones begin: all of them have been on the screen. Not on the way there, while the chat still
  // stands where it was left.
  if (looked && !app.placing && app.catchup && app.atEnd && (!app.newFrom || element('new-line'))) app.catchup.seen = true;
  const said = o || (!seen && news), behind = !said && c && !app.catchup?.seen && catchesUp(c, assistAgent());
  tab.hidden = !said && !behind;
  if (tab.hidden) return;
  tab.dataset.outcomeId = said ? cardOf(said) : '';
  tab.textContent = o ? waitingTitle(waits) : said ? newsLine(said) : t('Catch up on {count} new', { count: app.catchup.count });
}

function scrollToLatest(atOnce = false) {
  app.atLatest = app.atEnd = true;
  // On the way there the cards still move: what lay under the finger is what lay there before (pressedInPassing).
  const last = app.moved?.at(-1);
  app.glideFrom = atOnce === true ? null : last && performance.now() - last.at < 100 ? last.before : decisionsShown();
  app.glideTo = elements.messageScroller.scrollHeight - elements.messageScroller.clientHeight;
  elements.messageScroller.scrollTo({ top: elements.messageScroller.scrollHeight, behavior: atOnce === true ? 'instant' : 'auto' });
  element('jump-latest').hidden = true;
  newBelow(0);
}

// How many messages arrived below while I read further up: the button that leads to the latest one counts them.
function newBelow(count) {
  app.newBelow = count;
  const label = t('Jump to latest message');
  element('jump-latest-count').textContent = count ? (count > 99 ? '99+' : count) : '';
  element('jump-latest').setAttribute('aria-label', count ? `${t('{count} new', { count })} · ${label}` : label);
}

// Where a card stands among its chat's messages: before which of them.
function cardIndex(c, id) {
  const all = indexed().byChat.get(c.id) || [], card = cardsIn(c).find((v) => v.id === id), i = card ? all.findIndex((m) => m.createdAt > card.at) : -1;
  return i < 0 ? all.length : i;
}

// Draws back to the message at this place in the open chat, and some before it so that a jump lands among messages. They
// are added above what is drawn, which stays as it is and where it is on screen.
function drawBack(index) {
  const from = Math.max(0, index - DRAWN / 2), was = app.drawn?.from, c = activeConversation(), scroller = elements.messageScroller;
  if (index < 0 || !(from < was) || c?.id !== app.drawn.chat) return false;
  const below = scroller.scrollHeight - scroller.scrollTop;
  // Whoever is taken further up, or scrolls there, has left the latest message: a video drawn up there must not pull them back.
  // Filling a screen that had too little leaves them at it.
  if (scroller.scrollHeight > scroller.clientHeight) app.atLatest = false;
  app.drawn.from = from;
  app.drawnBack = true;
  elements.messageFlow.insertAdjacentHTML('afterbegin', flowMarkup(c, indexed().byChat.get(c.id), from, was));
  app.drawnBack = false;
  scroller.scrollTo({ top: scroller.scrollHeight - below, behavior: 'instant' });
  app.lastScrollTop = scroller.scrollTop; // moved by what was added, not by the reader
  return true;
}
const drawEarlier = () => drawBack(Math.max(0, app.drawn.from - DRAWN / 2));
// To something of long ago all from there to today is drawn, and a phone stands still for seconds: before that it says so. shortcut: once the
// friends' chats are that long, only what lies around it, with a way on in both directions.
async function drawFarBack(index) {
  const chat = app.activeConversationId;
  if (index >= 0 && app.drawn?.from - index > 400) {
    showToast('Going back to it…', 'note');
    await new Promise((painted) => requestAnimationFrame(() => setTimeout(painted)));
  }
  return chat === app.activeConversationId && drawBack(index);
}

// Also to a card, by its own ID, and by that of anything said in the talk behind it.
async function jumpToMessage(messageId) {
  const c = activeConversation(), all = indexed().byChat.get(c.id) || [], talk = c.negotiations.find((n) => n.id === messageById(messageId)?.negotiationId);
  const id = !talk || element(`message-${messageId}`) ? messageId : c.outcomes.some((o) => o.id === talk.outcomeId) ? talk.outcomeId : talk.id, i = all.indexOf(messageById(id));
  await drawFarBack(i < 0 ? cardIndex(c, id) : i);
  const target = element(`message-${id}`);
  if (!target) return;
  // Whoever is taken up to a message has left the latest one before the glide starts: the box finding its size meanwhile, as
  // when a phone opens the chat for this, must not pull them back to it.
  const scroller = elements.messageScroller, at = target.getBoundingClientRect(), view = scroller.getBoundingClientRect();
  app.atLatest = app.atEnd = scroller.scrollHeight - scroller.scrollTop - (at.top + at.height / 2 - view.top) - view.height / 2 < 120;
  target.scrollIntoView({ block: 'center' }); // glides as the scroller's own style says: not for whoever asked for less motion
  target.classList.remove('is-highlighted');
  requestAnimationFrame(() => element(target.id)?.classList.add('is-highlighted'));
  // Kept by name: opening the chat reads it, which redraws it at once (see renderMessages).
  app.highlighted = target.id;
  clearTimeout(app.highlightTimer);
  app.highlightTimer = setTimeout(() => {
    app.highlighted = null;
    element(target.id)?.classList.remove('is-highlighted');
  }, 1800);
}

// The same inside the chat on screen, from a quote, a file or an Agreed entry.
async function goToMessage(messageId) {
  await jumpToMessage(messageId);
  followTo(element(`message-${messageId}`));
}

// --- A goal: at the box I wake one of my agents and say what it should get done; only then does it work. While `app.goal`
// ({ agentUid, messageId, text }) is set the box writes to that agent alone. It stands in the chat's draft, beside what the box held
// for the chat, and there it waits (`aside`) when I turn the box back.

// What everyone in a chat reads there, but for the lines the chat keeps itself.
const saidIn = (c) => conversationMessages(c.id).filter((m) => !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted);
// What I asked this group myself: the latest that somebody has yet to answer (`open`), or the line with this ID, with what goes along when I hand it over (`along`). Who has answered the server judges (`myQuestion`), of an
// older one once it stands in the box (askAlong). Not once an agent of mine is on it or a result came of it.
function myQuestion(c, id) {
  const me = app.data.currentUserId, others = c.memberIds.filter((uid) => uid !== me), known = [along().question, c.myQuestion].find((v) => v && (!id || v.lines.includes(id)));
  const q = c.type === 'direct' || (id && messageById(id)?.senderId !== me) ? null : known ? { ...known, lines: known.lines.map(messageById).filter((m) => m && !m.deleted) } : id ? openQuestion(saidIn(c), me, others, { id, since: c.since, alone: c.alone }) : null; // until the server has answered
  const about = (v) => q.lines.some((m) => m.id === v);
  return q?.lines.length && q.asked.length && (id || q.open) && !conversationMessages(c.id).some((m) => m.assist && !m.assist.ended && !m.deleted && about(m.assist.targetId)) &&
    !c.outcomes.some((o) => ['proposed', 'agreed'].includes(o.status) && about(o.sourceId)) ? q : null;
}
// What the server says of the message on top of the box, for the agent it is for: that its writer would rather hear from me (`away`), so that it does not go along, and in a chat of two nothing does; and of my own question
// whom it still misses and what goes along. It is asked again with every new line in the chat.
const along = () => (app.goal && app.along?.of === `${app.activeConversationId} ${app.goal.agentUid} ${app.goal.messageId}` ? app.along : {});
async function askAlong() {
  const { goal } = app, c = activeConversation(), of = goal && `${c.id} ${goal.agentUid} ${goal.messageId}`;
  if (!goal || goal.leaving || (app.along?.of === of && app.along.seq === c.lastSeq) || messageById(goal.messageId)?.privateTo) return;
  const before = JSON.stringify([along().away, along().question]);
  app.along = { ...along(), of, seq: c.lastSeq };
  const said = await api(`/api/conversations/${encodeURIComponent(c.id)}/along?agent=${encodeURIComponent(goal.agentUid)}&message=${encodeURIComponent(goal.messageId || '')}`).catch(() => null);
  if (app.along?.of !== of) return;
  if (!said) return void (app.along = null); // offline: the next time
  Object.assign(app.along, { away: said.away, question: said.question });
  if (app.goal && JSON.stringify([said.away, said.question]) !== before) boxChanged();
}
// The message that goes along, if one does.
const brought = () => (along().away ? undefined : messageById(app.goal?.messageId));
// What comes along by itself: what asks me, unless I said yes to a result on it, else my own question. What a friend confides in me I bring
// on purpose, or not at all.
function comesAlong(c) {
  const me = app.data.currentUserId, found = questionToMe(saidIn(c), me, c.type === 'direct');
  if (!found || c.outcomes.some((o) => o.sourceId === found.asks.id && o.confirmedBy.includes(me))) return myQuestion(c)?.lines.at(-1).id ?? null;
  return found.confided ? null : found.asks.id;
}
// While a card waits for my yes, what I tell my agent is another time, or a change, on that card: one matter has never two. The newest comes along to the box, whoever put it
// up; one that an agent of mine showed me first, or that came of a talk, only for the agent that has it.
const takesCard = (o, uid) => o.status === 'proposed' && o.may.includes('confirm') && o.may.includes('decline') && (!(o.heldFor || o.negotiationId) || o.goesTo === uid);
const cardOf = (goal) => (goal?.outcomeId && activeConversation()?.outcomes.find((o) => o.id === goal.outcomeId && takesCard(o, goal.agentUid))) || null;
const boxCard = (goal = app.goal) => (goal?.off ? null : cardOf(goal));
// As I write, the server says whether it is about the card. At other words the card goes from the box by itself (`off`), and they are a new goal; it comes back with
// words that are. Where the server cannot be asked nothing changes.
const isAbout = (c, goal, text) => api(`/api/conversations/${encodeURIComponent(c.id)}/outcomes/${encodeURIComponent(goal.outcomeId)}/about`, { method: 'POST', body: { text } }).then((r) => r.about, () => !goal.off);
function cardGoes(goal, off) {
  if (app.goal !== goal || Boolean(goal.off) === off) return;
  goal.off = off;
  boxChanged();
  say(element('goal-note').textContent);
}
function checkCard() {
  const { goal } = app, c = activeConversation(), text = elements.messageInput.value.trim();
  clearTimeout(app.aboutTimer);
  if (!goal?.outcomeId || goal.leaving) return;
  if (!text) return cardGoes(goal, false);
  app.aboutTimer = setTimeout(async () => { const about = await isAbout(c, goal, text); if (elements.messageInput.value.trim() === text) cardGoes(goal, !about); }, 400);
}
// What comes along may have changed since: a message is gone, a card is settled, or another has taken its place.
function keepBrought(goal) {
  goal.messageId = stillThere(goal.messageId);
  if (goal.outcomeId && !goal.leaving && !cardOf(goal)) goal.outcomeId = activeConversation()?.outcomes.find((o) => o.replaces === goal.outcomeId && takesCard(o, goal.agentUid))?.id ?? null;
}
// The one that stands on top of the box now, if one does.
const boxAsks = () => (app.goal?.messageId && activeConversation() ? myQuestion(activeConversation(), app.goal.messageId) : null);
// When it tells me what has come: the next two of noon and ten at night, by my clock. Tonight begins at seven, and lasts until five.
function readyEnds(now = new Date()) {
  const hour = now.getHours(), at = (days, h) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h).toISOString();
  return hour < 5 ? [at(0, 12), at(0, 22)] : hour < 19 ? [at(0, 22), at(1, 12)] : [at(1, 12), at(1, 22)];
}

// With a time goes the hour at which my agent reminds whoever has not answered: from when I asked, or now where I have it ask again.
const untilThen = (until, asked = 0) => ({ until, asksAt: remindAt(new Date(asked), until, new Date(serverNow())) });

// The ready-made goals that fit what came along. An agent gets a file's name, not what is in it, so without words there is nothing to
// explain or translate; what is in my language needs no translation.
const foreign = (text) => (language === 'zh-CN' ? /\p{L}/u.test(text) && !/\p{sc=Han}/u.test(text) : /(?!\p{sc=Latin})\p{L}/u.test(text));
function readyGoals() {
  const about = brought();
  return boxCard() || (along().away && activeConversation().type === 'direct') ? [] : !about ? (catchesUp(activeConversation(), app.goal.agentUid) ? ['Catch me up'] : []) : about.privateTo || isMine(about) ? [] : ['Help me reply', about.text && 'What does this mean?', about.text && foreign(wordsOf(about)) && 'Translate'].filter(Boolean);
}

// One of my agents is wanted: something has to be connected as it, then the box is its.
// What I typed goes along as a copy; where I call it by name it is said to it alone. `about` is what stands between the two of us, a
// question of its or a goal it has. `asked`: what I asked it by name in a line that stays in the chat's box until it has it.
function wake(uid, about, asked) {
  const c = activeConversation(), a = ownedAgents().find((v) => v.uid === uid);
  if (!a || !reachable(a)) return openConnect(true);
  if (app.editingMessageId) cancelComposerContext();
  app.along = null; // nobody tells me when somebody has begun to keep it away
  syncDraft();
  const draft = { text: '', ...draftsFor().get(c.id) }, was = draft.goal, called = asked ? undefined : calledAgent(draft.text, [uid])?.words;
  if (was?.leaving) delete was.aside;
  else {
    const along = asksOthers(asked ?? called ?? draft.text) ? null : comesAlong(c), brought = about ?? draft.from?.id ?? draft.replyToId, messageId = about ?? (was ? was.messageId : brought ?? along);
    // A card that waits for me comes along, but for a question of my own that I have asked since: that is what I have in mind.
    const waits = !asksOthers(asked ?? called ?? draft.text) && c.outcomes.findLast((o) => takesCard(o, uid) && [null, undefined, o.sourceId].includes(brought)), mine = brought == null && messageById(along);
    const card = was ? cardOf({ ...was, agentUid: uid }) : !(mine?.senderId === app.data.currentUserId && mine.createdAt > waits?.at) && waits;
    draft.goal = { agentUid: uid, ...(card ? { messageId: null, outcomeId: card.id, ...(was?.off && { off: true }) } : { messageId }), text: [was?.text, asked ?? called ?? (was || draft.from ? '' : draft.text)].filter(Boolean).join(' ') };
    if (called !== undefined) draft.text = '';
  }
  draftsFor().set(c.id, draft);
  const inField = document.activeElement === elements.messageInput;
  restoreBox(draft);
  boxChanged();
  elements.messageInput.focus();
  // Whoever was in the field already hears nowhere else that it is another's now, and what becomes of the words in it.
  if (inField) say([elements.messageInput.getAttribute('aria-label'), element('goal-note').textContent].join(' · '));
  void askHere(); // the box says when it was last here, and what the app knows of that may be a minute old
}

// My agent waits for my answer, and its question is the last thing in the chat: what I type next is most likely that answer, and must not reach my friends. So the box turns to it by
// itself, where nothing of mine is in it and I am not about to write, and back once something else has come. Given back by me it stays the chat's.
// shortcut: until the page is loaded anew; keep it on the device once somebody minds.
// So also where the last thing is a card that my agent shows me first: what I write under it is about that card.
function heldLast(c) {
  const o = c.outcomes.findLast((v) => v.heldFor && takesCard(v, v.proposedBy) && canAsk(v.proposedBy)), at = o && movedAt(o);
  return o && !conversationMessages(c.id).some((m) => !m.deleted && !m.negotiationId && !m.system && !m.assist && m.createdAt > at) && !c.outcomes.some((v) => v !== o && movedAt(v) > at) ? o : null;
}
function turnBox() {
  const c = activeConversation(), held = c && heldLast(c), q = c && !held && questionFor(c), last = held || (q && conversationMessages(c.id).findLast((m) => !m.deleted && !m.negotiationId && !m.system) === q && !c.outcomes.some((o) => movedAt(o) > q.createdAt));
  const inField = document.activeElement === elements.messageInput, still = 3000 - (performance.now() - app.typedAt);
  clearTimeout(app.turnTimer);
  if (!c || elements.messageInput.value.trim()) return;
  if (inField && still > 0) return void (app.turnTimer = setTimeout(turnBox, still)); // I may go on writing: it looks again once I have not
  const back = app.goal?.turned && !(last && (held ? app.goal.outcomeId === held.id : app.goal.messageId === q.id));
  if (back) closeGoal();
  const turn = last && !app.goal && !app.editingMessageId && !app.recording && !app.attachment && !app.replyToId && elements.plusPanel.hidden && !draftsFor().get(c.id)?.goal && !app.given.has((held || q).id);
  if (turn) {
    draftsFor().set(c.id, { text: '', ...draftsFor().get(c.id), goal: { ...(held ? { agentUid: held.proposedBy, messageId: null, outcomeId: held.id } : { agentUid: q.senderId, messageId: q.id }), text: '', turned: true } });
    restoreBox(draftsFor().get(c.id));
    boxChanged();
  }
  if (!inField || !turn) return; // given back to the chat the cursor stays out of it (restoreBox): I was about to answer my agent, and would now be writing that to my friends
  elements.messageInput.focus();
  say(elements.messageInput.getAttribute('aria-label')); // whoever is in the field hears nowhere else whose it is now
}
// What an agent of mine asks me alone in this chat and waits for. `maybe`: also what may be the sentence I had asked it for.
const questionFor = (c, maybe) => (indexed().byChat.get(c.id) || []).findLast((m) => m.privateTo && !m.deleted && ownedAgents().some((a) => a.uid === m.senderId && reachable(a)) && (maybe ? waitsForMe : asksHere)(m, requestOf(m)));

// Another mind: the box is the chat's again, with what it held, and what I had written for my agent waits for the next time.
function closeGoal() {
  const draft = draftsFor().get(app.activeConversationId), { goal } = app;
  app.given.add(goal.messageId ?? goal.outcomeId);
  if (goal.text.trim() && ![draft.text, forAgent(draft.text)].includes(goal.text)) goal.aside = true;
  else delete draft.goal; // nothing in it, or only the copy of what I had typed for the chat
  restoreBox(draft);
  boxChanged();
}

// What a line in the chat's box says to my agent, without its name where it asks it something by that.
const forAgent = (line = '') => asksByName(line, ownedAgents().map((a) => a.uid))?.words ?? line;

function boxChanged() {
  hideMentionPicker();
  renderComposerBanner();
  resizeComposer(); // the empty box asks something else now, in more or fewer lines
}

// With a message of the chat it may go without a word; what I say to my agent on what stands between us needs one.
const wordless = (goal) => Boolean(goal?.messageId && brought() && !brought().privateTo && !isMine(brought())); // what I wrote myself says nothing by itself of what I want
const isMine = (m) => m?.senderId === app.data.currentUserId;

// The other one of a chat of two.
const otherOf = (c) => c.memberIds.find((uid) => uid !== app.data.currentUserId);

// In a chat of two my words for it end in one of two buttons under the field: it writes something for me to see and send, or it goes and asks. In a
// group they end in Start, and what I say to something that stands between the two of us in Tell it.
const twoWays = () => Boolean(app.goal) && activeConversation().type === 'direct' && !boxCard() && !messageById(app.goal.messageId)?.privateTo;

// What becomes of what I write, before it goes: who reads it, and whom it goes to ask.

// The hour at which it reminds whoever has not answered my question. shortcut: for the first of the two times; the card says it for the one I took.
const remindsAt = ({ lines }) => untilThen(readyEnds()[0], lines.at(-1).createdAt).asksAt;
// What goes out in my name, when and to whom, before I tap a time; as I write, what becomes of that. Null where nobody is reminded. I may
// want that (`silent`), which stands at its end.
function remindNote({ lines, missing, silent: quiet = missing }, text, agent) {
  const silent = app.goal.silent, at = remindsAt({ lines }), now = Date.parse(at) <= serverNow(), who = metMine() ? t('it') : t('{agent}, your AI assistant,', { agent });
  if (text) return t(at && !now && !silent ? '{agent} asks the others what you add now, and reminds once at {time}.' : '{agent} asks the others what you add now.', { agent: metMine() ? agent : t('{agent}, your AI assistant,', { agent }), time: hourOf(at) });
  if (!at || (!quiet.length && !silent)) return null; // whoever has written something else since is reminded of nothing
  if (silent) return t('It reminds nobody and brings you their answers.');
  // My question stands right above: what the reminder says is not quoted, only that it is mine.
  const names = peopleIn(quiet), many = quiet.length > 1;
  return now ? t(many ? '{names} have not answered, so {who} reminds them in the group now, in your words.' : '{name} has not answered, so {who} reminds them in the group now, in your words.', { name: names, names, who })
    : quiet.length > 3 ? t(metMine() ? 'Whoever has not answered by {time} is reminded once in the group, in your words.' : 'Whoever has not answered by {time} is reminded once in the group by {agent}, your AI assistant, in your words.', { time: hourOf(at), agent })
    : t(many ? 'If {names} have not answered by {time}, {who} reminds them once in the group, in your words.' : 'If {name} has not answered by {time}, {who} reminds them once in the group, in your words.', { name: names, names, time: hourOf(at), who });
}

// The box calls my agent by name alone, so the first time the row under it says who that is: until I have handed one of mine anything.
const metMine = () => app.data.agents.some((a) => a.met);
const seesIt = (agent) => t(metMine() ? 'Only {agent} sees this.' : 'Only {agent}, your AI assistant, sees this.', { agent });
const sentences = (...parts) => parts.filter(Boolean).join(language === 'zh-CN' ? '' : ' ');

// What becomes of a card that waits for my yes when my words are about it: the others see nothing of that until the new one is there.
function cardSays(card) {
  const others = card.required.filter((uid) => uid !== app.data.currentUserId && !card.unsaid?.includes(uid)), names = peopleIn(others), many = others.length > 1;
  return isTime(card) ? t(many ? 'When a new time comes, {names} are asked again.' : 'When a new time comes, {name} is asked again.', { name: names, names })
    : t(many ? 'Once it has changed, {names} are asked again.' : 'Once it has changed, {name} is asked again.', { name: names, names });
}
// The first time a line of a chat goes to one of mine it says as well that the rest does not. My own question says that already, with its answers beside it.
const goalNote = (text) => sentences(noteOf(text), !boxAsks() && !app.goal.bare && !app.data.agents.some((a) => a.handed) && t('It sees nothing else of this chat.'));
function noteOf(text) {
  const about = brought(), by = about && ownerOf(about.senderId), agent = agentLabel(app.goal.agentUid);
  const and = (then) => sentences(seesIt(agent), then);
  const asks = boxAsks(), card = boxCard();
  if (card?.heldFor && app.goal.bare) {
    const word = yesWord(card);
    return t('To send it to {name}, tap “{word}” on the card.', { name: word === t('Send to everyone') ? t('everyone') : peopleIn(card.required.filter((uid) => uid !== app.data.currentUserId)), word });
  }
  if (card) return card.heldFor ? seesIt(agent) : and(cardSays(card));
  if (asks) return remindNote(asks, text, agent) ?? sentences(asks.missing.length > 0 && `${notHeard(activeConversation(), asks.missing, asks.lines.at(-1).id)}${language === 'zh-CN' ? '。' : '.'}`, seesIt(agent));
  const c = activeConversation(), two = twoWays(), others = c.memberIds.filter((uid) => uid !== app.data.currentUserId);
  const some = two || (about && !isMine(about)) || readyMade(text) ? [] : goalAsks(text, others.map((uid) => [uid, personName(uid)])), rest = others.filter((uid) => !some.includes(uid));
  if (some.length) return t(rest.length > 1 ? 'It asks {names} in the group, and {others} read it too. It asks you before anything is settled.' : 'It asks {names} in the group, and {others} reads it too. It asks you before anything is settled.', { names: peopleIn(some), others: peopleIn(rest) });
  // What a friend asks me in a chat of two I answer myself: without a word of mine it only thinks of a sentence for me. With one the two buttons say
  // whom it asks. In a group this row does.
  if (two) return along().away || (!text && by === otherOf(c)) ? and(t('It writes, you send.')) : t(metMine() ? 'Only {agent} sees this, and it asks you before anything is settled.' : 'Only {agent}, your AI assistant, sees this, and it asks you before anything is settled.', { agent });
  if (readyMade(text) || !others.length || (by === app.data.currentUserId && !isMine(about))) return seesIt(agent); // what my own agent asks me I answer to it alone
  const theirs = by && !isMine(about), one = { name: calledBy(theirs ? by : others[0]) }; // whoever wrote what I bring along has asked me, and is answered; a line of mine only belongs to my wish
  return and(theirs ? t('It answers {name} for you, and asks you before anything is settled.', one) : others.length > 1 ? t('It asks the others, and asks you before anything is settled.') : t('It asks {name}, and asks you before anything is settled.', one));
}

// `alone`: the answer is for me and nobody else is asked, whoever wrote the message.
async function giveGoal(c, body) {
  const given = await safely(() => api(`/api/conversations/${encodeURIComponent(c.id)}/goals`, { method: 'POST', body }), 'Could not ask your agent');
  if (!given) return false;
  // An answer goes on where the question stands, which stays in view.
  const asked = askedIn({ assist: {}, replyToId: body.messageId });
  if (c.id === app.activeConversationId) requestAnimationFrame(asked ? () => element(`message-${asked.id}`)?.scrollIntoView({ block: 'nearest' }) : scrollToLatest);
  return true;
}

// My words are for my agent alone, which comes back with the same card changed; the others read that I want it otherwise.
const changeCard = async (c, id, agentUid, text) => Boolean(await safely(async () => {
  await api(`/api/conversations/${encodeURIComponent(c.id)}/outcomes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { action: 'decline', text, agentUid } });
  await refresh();
  if (c.id === app.activeConversationId) requestAnimationFrame(scrollToLatest);
  return true;
}, 'Could not ask your agent'));

// Whether there is something new here that this agent of mine can tell me: exactly the messages that are counted go to it.
const catchesUp = (c, uid) => Boolean(uid) && app.catchup?.conversationId === c?.id;
async function catchUp(agentUid = assistAgent()) {
  const c = activeConversation(), behind = app.catchup?.conversationId === c.id;
  const given = await giveGoal(c, { agentUid, text: t('Catch me up'), alone: true, ...(behind && { since: app.catchup.since, upTo: app.catchup.upTo }) });
  if (given && behind) {
    app.catchup = null;
    syncTab();
  }
  return given;
}

// The field is empty and locked until the answer is there; without one the words come back. Then the box is the chat's, with what I
// had begun for it: words, their message and a file. What of it I told my agent is gone with the goal. `goes`: in a chat of two it goes and asks my
// friend. Anything else there, Enter too, is for me to see: no key pressed from habit sends them something.
async function startGoal(ready, until = elements.messageInput.value.trim() && (!app.goal.messageId || boxAsks()) && readyEnds()[0], goes = false) {
  const c = activeConversation(), { goal } = app, { agentUid, messageId } = goal, two = twoWays(), mine = two && !goes;
  const text = ready ? t(ready) : elements.messageInput.value.trim(), asks = boxAsks(), { away } = along();
  if (goal.leaving || (!text && !until && (two || asks || !wordless(goal)))) return; // with an empty field there and at my own question the ready choices say what there is
  if (text.length > 500) return showToast('Say it in 500 characters');
  if (!ownedAgents().some((a) => a.uid === agentUid)) { // I removed it elsewhere
    closeGoal();
    return showToast(t('{agent} is gone, so it did not get this. Your words are kept.', { agent: agentLabel(agentUid) }));
  }
  const card = boxCard();
  if (card?.heldFor && justYes(text)) { // the box had turned without me, and the word may be for my friend: nothing goes, and I read where the yes is
    goal.bare = true;
    syncSendSlot();
    say(element('goal-note').textContent);
    showCard(card.id);
    const row = elements.messageFlow.querySelector(`[data-card="${CSS.escape(card.id)}"]`)?.closest('.message-row');
    row?.classList.add('is-highlighted');
    setTimeout(() => row?.classList.remove('is-highlighted'), 1600);
    return elements.messageInput.focus();
  }
  if (card) { // pressed before the server had said so: the card goes, and I see what my words will be
    if (goal.asking) return;
    goal.asking = true;
    const about = await isAbout(c, goal, text);
    delete goal.asking;
    if (!about || app.goal !== goal) return cardGoes(goal, !about);
  }
  const draft = draftsFor().get(c.id);
  if (madeFrom(forAgent(draft.text), text)) Object.assign(draft, { text: '', replyToId: null });
  goal.leaving = true;
  restoreBox(draft);
  boxChanged();
  // `alone` unsaid, it stays as it was between the two.
  const given = await (card ? changeCard(c, card.id, agentUid, text) : ready === 'Catch me up' ? catchUp(agentUid) : giveGoal(c, { agentUid, text, messageId: away ? undefined : messageId, alone: mine || (!two && readyMade(text)) || undefined, ...(mine && [undefined, 'Help me reply'].includes(ready) && { ownerSends: true }),
    ...(until && !mine && untilThen(until, asks?.lines.at(-1).createdAt ?? serverNow())), ...(until && asks && goal.silent && { reminds: false }), ...(asks && { along: asks.along ?? [] }) })); // no more than the box has said
  delete goal.leaving;
  const now = draftsFor().get(c.id); // I may have turned the box back meanwhile, or be in another chat
  if (given && now?.goal === goal) delete now.goal;
  if (app.goal !== goal) return saveDrafts();
  if (given) Object.assign(app, { sentAt: Date.now(), turned: null });
  else { stays(goal); app.along = null; } // it may have been refused for what the box did not know
  restoreBox(now);
  boxChanged();
}

// Offline, what I wrote stays in its field, and the line under the field says so until I am connected again.
const notSent = () => t('Not sent. Send it once you are connected again.');
function stays(goalOrEdit) {
  app.unsent = goalOrEdit;
  if (!navigator.onLine) say(notSent());
}

// What else the box can do, under it: with a finger where the keyboard was.
function togglePlus(open = elements.plusPanel.hidden) {
  if (open !== elements.plusPanel.hidden) return;
  elements.plusPanel.hidden = !open;
  if (open) app.turnedAt = performance.now(); // on a phone the video call lies where + was
  if (open && (app.linkedTo || app.saysOf)) strip(true); // at once: later it would push what lies under the finger
  element('plus-button').setAttribute('aria-expanded', String(open));
  if (!open) return closedLayer('plus');
  if (phoneLayout()) openLayer('plus');
  elements.plusPanel.querySelector('button').focus();
}

function renderComposerBanner() {
  // What is over goes at once, and leaves its place empty, for the box moves only as my fingers go to the keys: a question whose card has come, that was taken back, or whose two minutes are gone.
  if (app.linkedTo && !waitsUnder(activeConversation(), app.linkedTo)) Object.assign(app, { linkedTo: null, placeKept: true });
  if (app.linkedTo && !app.composing) app.past = !goesTo(app.linkedTo); // somebody may have written since
  const { goal } = app, card = boxCard(), c = activeConversation(), about = goal ? brought() : messageById(app.replyToId ?? app.editingMessageId ?? app.linkedTo), linked = Boolean(about) && about.id === app.linkedTo && !goal && !app.replyToId && !app.editingMessageId;
  // Under the field, the message my words belong to: the one I reply to, that I am editing, that comes along with a goal, or that a friend's agent asks me with.
  // Or it only says something: who would rather hear from me, or whose AI answers first.
  const away = goal && !card && along().away, first = !goal && !about && c && (app.begun || app.saysOf ? c.awayFirst?.includes(app.saysOf) && app.saysOf : c.type === 'direct' && answersFirst(c));
  const says = away ? t('{name} would rather hear it from you', { name: calledBy(away) }) : first ? t("When {name} is away, {name}'s AI answers first", { name: calledBy(first) }) : '', shows = Boolean(away || (first && app.saysOf));
  if (about || card || shows) app.placeKept = false;
  elements.replyBanner.classList.toggle('is-kept', app.placeKept || (linked && app.past));
  elements.replyBanner.classList.toggle('is-said', shows);
  elements.replyBanner.hidden = !about && !card && !app.placeKept && !shows;
  const asks = boxAsks();
  // Whom an agent names before or after its question stands over there, in the chat.
  const said = (m) => (m.senderId.includes('/') && withoutNames(previewForMessage(m))) || previewForMessage(m);
  elements.replyText.textContent = card ? headOf(card) : !about ? says : linked ? (app.past ? '' : t("Also to {name}'s AI", { name: calledBy(ownerOf(about.senderId)) })) : asks ? t('You: {text}', { text: asks.lines.map(previewForMessage).join(' ') })
    : goal && isMine(about) ? t('You: {text}', { text: said(about) }) : t('{name}: {text}', { name: app.editingMessageId ? t('Editing message') : shortByline(about), text: said(about) });
  if (linked) elements.replyText.dataset.jumpMessage = about.id;
  else delete elements.replyText.dataset.jumpMessage;
  // With my own question goes what they have written since.
  const tail = element('strip-tail'), answers = asks?.along ?? [];
  tail.hidden = !answers.length;
  tail.textContent = answers.length ? t(answers.length > 1 ? 'and the {count} lines after it' : 'and the line after it', { count: answers.length }) : '';
  tail.dataset.lines = answers.join(' ');
  element('cancel-reply').setAttribute('aria-label', t(card ? 'Leave this card out' : goal ? 'Leave this message out' : linked ? "Not to {name}'s AI" : 'Cancel reply', { name: linked && calledBy(ownerOf(about.senderId)) }));
  elements.messageForm.classList.toggle('is-private', Boolean(goal));
  const button = element('agent-button'), to = element('goal-to');
  draw(button.firstElementChild, icon(goal ? 'keyboard' : 'agent'));
  button.title = t(goal ? 'Back to typing' : 'Let my agent do it');
  button.setAttribute('aria-label', button.title);
  to.hidden = !goal;
  if (goal) {
    const name = `<span>@${escapeHtml(agentLabel(goal.agentUid))}</span>`;
    draw(to, ownedAgents().length > 1 ? `<button class="text-button" type="button" data-goal-agent aria-haspopup="menu">${name}${icon('chevron-down')}</button>` : name);
  }
  const from = !goal && !app.editingMessageId && fromAgent(), line = element('draft-from');
  line.hidden = !from;
  draw(line, !from ? '' : from.knownFrom
    ? `<span>${escapeHtml(from.knownFrom.replace(/[\p{L}\p{N}]$/u, (end) => end + (/\p{sc=Han}/u.test(end) ? '。' : '.')))}</span> <span>${t('Change it as you like; once sent, these are your own words.')}</span>`
    : escapeHtml(t('{agent} thought of this for you, change it as you like. Once sent, these are your own words.', { agent: agentLabel(from.agentUid) })));
  syncComposerHint();
  elements.attachmentPreview.hidden = !app.attachment;
  if (app.attachment) {
    // A photo is what it shows, with its × in the corner; a file has a name and a size.
    const { type, url, name, size, up, failed } = app.attachment, going = up || failed ? '' : t('Uploading…'), photo = type.startsWith('image/');
    const remove = `<button class="icon-button small" id="remove-attachment" type="button" aria-label="${t("Remove attachment")}">${icon('x')}</button>`;
    draw(elements.attachmentPreview, photo ? `<span class="attachment-photo"><img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" />${remove}</span>${going && `<small>${going}</small>`}`
      : `<span class="file-icon">${icon('file')}</span>
        <span class="attachment-preview-copy"><strong>${escapeHtml(name)}</strong><span>${escapeHtml([formatSize(size), going].filter(Boolean).join(' · '))}</span></span>${remove}`);
  }
  const waiting = outboxOf(app.activeConversationId), focused = elements.outbox.contains(document.activeElement), stuck = waiting.find((m) => m.stuck);
  elements.outbox.hidden = !waiting.length;
  draw(elements.outbox, waiting.map((m) => `
    <p${m.stuck ? ' class="is-stuck"' : ''}><span>${escapeHtml([m.attachment?.name, m.typed].filter(Boolean).join(' · '))}</span>
      <small>${t(m.stuck ? 'Not sent' : m.attachment && !m.attachment.up ? 'Uploading…' : 'Sending…')}</small>
      ${m === stuck ? `<button class="text-button" type="button" data-send-again>${t('Try again')}</button>` : ''}
      ${m.leaving || app.recording ? '' : `<button class="text-button" type="button" data-take-back="${m.key}">${t('Take back')}</button>`}</p>`).join(''));
  if (focused && !elements.outbox.contains(document.activeElement)) elements.messageInput.focus();
  syncSendSlot();
  void askAlong();
}

// Whom what I write goes to, short enough for a button beside the field: a long name gives way to the chat.
function toWhom(c) {
  const name = c.type === 'direct' && calledBy(otherOf(c));
  return !name ? t('To group') : name.length > (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(name) ? 4 : 8) ? t('To chat') : t('To {name}', { name });
}

// One slot at the end: what else there is, until there is something to send. An edit and a goal always end in their button.
function syncSendSlot() {
  syncDraft(); // every change to the box passes here
  const { goal } = app, words = (goal?.leaving ? goal.text : elements.messageInput.value).trim(); // on its way all stands as I sent it
  const typed = Boolean(words), sends = Boolean(goal || app.editingMessageId || typed || app.attachment), asks = goal && boxAsks(), two = twoWays();
  // To my agent nothing can go before it has my words or a message to answer: until then no grey button takes room from the field.
  // While my agent waits for an answer it says that this goes to my friends, and keeps its room beside the field before I write: the sign of my agent moves for no letter.
  const c = activeConversation(), named = !goal && !app.editingMessageId && Boolean(c && (heldLast(c) || questionFor(c, true)));
  if (named !== elements.messageForm.classList.contains('is-named')) app.turnedAt = performance.now(); // it lies under the finger where the sign was
  elements.messageForm.classList.toggle('is-named', named);
  elements.sendButton.hidden = !named && (!sends || two || Boolean(goal && !typed && !goal.leaving && (asks || !wordless(goal))));
  elements.sendButton.disabled = !typed && !app.attachment && !wordless(goal) && !goal?.leaving; // disabled under my finger, it would drop the focus
  elements.sendButton.textContent = named ? toWhom(c) : t(!goal ? 'Send' : boxCard() || messageById(goal.messageId)?.privateTo ? 'Tell it' : 'Start');
  element('plus-button').hidden = sends;
  const voice = element('send-recording'); // it says so for a voice note as well
  voice.textContent = named ? toWhom(c) : t('Send');
  voice.setAttribute('aria-label', [t('Send voice note'), named && toWhom(c)].filter(Boolean).join(' · '));
  element('voice-button').hidden = Boolean(goal || app.editingMessageId); // a voice note is for the chat, and cannot take the place of the message being edited
  // Under the field: my words' two ways in a chat of two; a time for my own question, which what I add to it goes along with; or what is ready-made.
  const row = element('goal-ready'), choice = (data, label) => `<button class="secondary-button" type="button" ${data}>${escapeHtml(label)}</button>`;
  row.hidden = !goal || (typed && !asks && !two);
  row.classList.toggle('is-two', two && typed);
  const way = (goes, label, then) => `<button class="secondary-button" type="button" data-goes="${goes}" aria-label="${escapeHtml(label)}" aria-describedby="goes-${goes}">${escapeHtml(label)}<small id="goes-${goes}">${then}</small></button>`;
  draw(row, (!goal ? [] : two && typed ? [way('me', t('Write it for me'), t('Into your box, you send it')), ...(along().away ? [] : [way('ask', t('Ask {person}', { person: calledBy(otherOf(activeConversation())) }), t('Says it is your AI'))])]
    : asks ? [`<p>${t('Tap a time, and you get the answers then')}</p>`, ...readyEnds().map((iso) => choice(`data-until="${iso}"`, capital(formatSoon(iso).replace(/^at /, ''))))]
    : readyGoals().map((key) => choice(`data-ready="${key}"`, t(key)))).join(''));
  const unsent = !navigator.onLine && app.unsent && app.unsent === (goal ?? app.editingMessageId);
  element('goal-note').hidden = !goal && !unsent;
  element('goal-note').classList.toggle('is-now', Boolean(goal?.bare)); // the tap did nothing, and this says why
  const turn = asks && !unsent && remindsAt(asks) && (goal.silent || (asks.silent ?? asks.missing).length) ? ` <button class="text-button" type="button" data-silent>${t(goal.silent ? 'Remind once' : 'No reminder')}</button>` : '';
  const at = goal && gone(goal.agentUid) && lastHere(goal.agentUid).at, late = at && serverNow() - Date.parse(at) >= 10 * 60_000; // that it was here just now helps nobody
  draw(element('goal-note'), wholeWords(unsent ? notSent() : goal ? [late && capital(t('looked in {ago}', { ago: agoText(at) })), goalNote(words)].filter(Boolean).join(' · ').replace(/、/g, '、\u2060').replace(/ (?=\d+ 点|点)/g, '\u00a0') : '') + turn); // names stay together and so does 下午 4 点: it breaks where the sentence pauses
  if (sends) togglePlus(false);
}

// Under someone's name, on their page and in a chat's info.
const aboutPerson = (u, more) => [u.madeUp && t('Made up, and follows a script'), more, u.bio].filter(Boolean).map((v) => `<p>${escapeHtml(v)}</p>`).join('');

function renderDetails() {
  const conversation = activeConversation();
  element('conversation-menu-button').setAttribute('aria-expanded', String(Boolean(app.detailsOpen && conversation)));
  element('chat-pane').inert = Boolean(phoneLayout() && app.detailsOpen && conversation); // it lies behind this page
  if (!app.detailsOpen || !conversation) {
    closedLayer('details');
    elements.details.hidden = true;
    return;
  }
  const view = conversationView(conversation);
  const sharedImages = conversationMessages(conversation.id)
    .flatMap((message) => message.attachments || [])
    .filter(
      (attachment) =>
        attachment.type.startsWith('image/') && servedUrl(attachment.url),
    );
  // The other files, newest first, each with who sent it and when. A file downloads as in its bubble; a voice note or a video
  // jumps to its message instead, where it plays: twenty players in a narrow pane would be heavy.
  const files = conversationMessages(conversation.id).flatMap((m) => (m.attachments || [])
    .filter((a) => !a.type.startsWith('image/') && servedUrl(a.url)).map((a) => [m, a])).reverse();
  const fileRow = ([m, a]) => {
    const line = `${shortByline(m)} · ${formatListTime(m.createdAt)}`;
    if (/^(audio|video)\//.test(a.type)) {
      const seconds = voiceSeconds(a), length = seconds && formatDuration(seconds);
      return fileChip(`data-jump-message="${escapeHtml(m.id)}"`, a.type.startsWith('audio/') ? 'mic' : 'video', length ? `${t('Voice message')} · ${length}` : a.name, line);
    }
    return fileChip(`href="${escapeHtml(a.url)}" download="${escapeHtml(a.name)}"`, 'file', a.name, `${formatSize(a.size)} · ${line}`);
  };
  const c = conversation, group = c.type === 'group', people = group ? c.memberIds.map(userById).filter(Boolean) : [];
  const agreed = c.outcomes.filter((o) => o.status === 'agreed').length;
  const cell = (action, label, value = '') => `<button class="cell" type="button" data-details-action="${action}"><span>${t(label)}</span>${value ? `<small>${escapeHtml(value)}</small>` : ''}</button>`;
  const choice = (name, label, on) => `<label class="cell switch-control"><span>${t(label)}</span><input type="checkbox" role="switch" name="${name}" ${on ? 'checked' : ''}><span class="switch"></span></label>`;
  elements.details.hidden = false;
  draw(elements.details, `
    <header class="page-head">${phoneLayout() ? `<button class="icon-button" data-details-action="close" aria-label="${t('Back')}">${icon('arrow-left')}</button><h1>${t('Chat info')}</h1>`
      : `<h1>${t('Chat info')}</h1><button class="icon-button" data-details-action="close" aria-label="${t('Close')}">${icon('x')}</button>`}</header>
    ${group ? `<div class="people">${people.map((v) => `<span>${avatarMarkup(v)}<small>${escapeHtml(v.name)}</small></span>`).join('')}
      <button type="button" data-details-action="invite" aria-label="${t('Invite people')}"><span class="avatar">${icon('new')}</span></button>
      ${c.ownerUid === app.data.currentUserId && people.length > 1 ? `<button type="button" data-details-action="take-out" aria-label="${t('Take somebody out')}"><span class="avatar">${icon('minus')}</span></button>` : ''}
      ${c.description ? `<p>${escapeHtml(c.description)}</p>` : ''}</div>`
    : `<div class="person">${avatarMarkup(view.user)}<div><h2>${escapeHtml(view.title)}</h2>${view.user ? aboutPerson(view.user) : ''}</div></div>`}
    <div class="cells">${group ? cell('name', 'Group name', c.title) : ''}${cell('search', 'Search this chat')}${agreed ? cell('agreed', 'Our plans', agreed) : ''}</div>
    <div class="cells">${choice('muted', 'Mute', c.muted)}${choice('pinned', 'Pin', c.pinned)}
      <button class="cell is-act is-plain is-left" type="button" data-details-action="archive">${t('Hide this chat')}</button></div>
    ${sharedImages.length ? `<section class="details-section"><h2>${t('Photos')}</h2>
      <div class="shared-media">${sharedImages.slice(0, 8).map((attachment) =>
        `<button class="shared-media-item" type="button" data-photo="${escapeHtml(attachment.url)}" aria-haspopup="dialog" aria-label="${t('Open')} ${escapeHtml(attachment.name)}"><img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(attachment.name)}" /></button>`).join('')}</div>
    </section>` : ''}
    ${files.length ? `<section class="details-section"><h2>${t('Files')}</h2>
      <div class="details-files">${files.map(fileRow).join('')}</div>
    </section>` : ''}
    ${group ? `<div class="cells"><button class="cell is-act is-danger" type="button" data-details-action="leave">${t('Leave group')}</button></div>` : ''}`);
}

function applyPreferences() {
  if (app.data.settings.language && language !== app.data.settings.language) {
    setLanguage(app.data.settings.language);
    document.documentElement.lang = language;
    refreshShell();
    newBelow(app.newBelow);
    renderComposerBanner();
  }
  followDialog();
  showArrival();
  localStorage.setItem('weyuna.theme', app.data.settings.theme || 'system');
  localStorage.setItem('weyuna.host', JSON.stringify({ name: app.data.host, language }));
  heardHere(); // from now on, on a device that is new to me
  window.applyTheme();
}

// Re-rendering the list, the messages, what a chat asks or the details replaces the focused control, or hides it.
// Put focus back on its replacement, or on the composer when it is gone (an answered card), so keyboard users keep their place;
// by touch on the card or the message it was in, since the composer would bring the keyboard up over what was just agreed. Under Me, where a
// row goes with the device it signs out, on the name of the page.
function keepFocusAcrossRenders() {
  let last = null, region = null, row = '';
  document.addEventListener('focusin', (event) => { last = event.target; row = last.closest?.('article')?.id ?? ''; region = last.closest?.('#conversation-list, #message-flow, #chat-notice, #details-pane, #me-page'); });
  new MutationObserver(() => {
    if (!region || shown(last) || ![document.body, last].includes(document.activeElement)) return;
    const rest = region.id === 'me-page' ? [element('me-title')] : matchMedia('(pointer: coarse)').matches ? [element(row), element('chat-heading')] : [elements.messageInput];
    const next = [redrawn(last, region), ...(region !== elements.conversationList ? rest : [])].find(shown);
    region = null;
    focusAt(next);
  }).observe(elements.app, { childList: true, subtree: true });
}

function renderAll({ scroll = false } = {}) {
  applyPreferences();
  renderConversationList();
  if (!onChats()) return renderPage();
  renderHeader();
  if (!element('mention-picker').hidden) renderMentionPicker();
  renderMessages({ scroll });
  renderComposerBanner();
  renderDetails();
  renderIncomingCall();
}

// What is on screen changes by the clock alone too: Today becomes Yesterday, and a card names nobody any more.
const endsSoon = (n) => Boolean(n.deadline) && Date.parse(n.deadline) - Date.now() < 36e5; // a talk says so in its last hour

function followClock() {
  const now = [new Date().toDateString(), new Date().getTimezoneOffset(), ...app.data.conversations.flatMap((c) => [...c.outcomes.filter((o) => waitedLong(o, serverNow())), ...c.negotiations.filter(endsSoon)].map((v) => v.id)),
    ...app.data.messages.filter((m) => m.held).flatMap((m) => [0, 864e5].filter((ms) => Date.parse(m.held.due) < Date.now() - ms).map((ms) => m.id + ms)), // see heldBack
    ...app.data.messages.filter((m) => m.assist?.asked && timeIsUp(m.assist)).map((m) => m.id), ...ownedAgents().filter(toSay).map((a) => a.uid), Boolean(app.linkedTo && !waitsUnder(activeConversation(), app.linkedTo))].join();
  if (app.clock && app.clock !== now) renderAll();
  app.clock = now;
  // The server reads the hour in what my agent asked by my clock. Told once from each page, and when I have travelled.
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  if (app.timeZone === timeZone) return;
  app.timeZone = timeZone;
  if (app.data.settings.timeZone !== timeZone) api('/api/settings', { method: 'PATCH', body: { timeZone } }).catch((error) => { if (!(error.status < 500)) app.timeZone = null; }); // refused, it would be refused again
}

// Before a chat counts as read: what others wrote since I last read is what Catch up offers, and a line stands where it begins.
// A card that asks you or is settled marks the chat unread too, but it is already in view.
function noticeNew(conversation) {
  const me = app.data.currentUserId, since = conversation.reads?.[me] ?? 0, all = conversationMessages(conversation.id).filter((m) => !m.negotiationId);
  const fresh = conversation.unread > 0 ? all.filter((m) => m.seq > since && !m.deleted && !m.privateTo && !m.call && !m.system && ownerOf(m.senderId) !== me) : [];
  app.catchup = fresh.length ? { conversationId: conversation.id, since, upTo: fresh.at(-1).seq, count: fresh.length } : null;
  app.newFrom = fresh[0] === all[0] ? null : fresh[0]?.id;
  app.newShown = false;
  conversation.unread = 0;
}

// Out of the group in that very moment, I have nothing left to read there: the stream says so next.
const markRead = (id, more) => api(`/api/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: { read: true, ...more } }).catch((error) => { if (error.status !== 404) throw error; });

// A chat is read once someone looks at it: one left open in a hidden or covered window, or behind Contacts, a call or,
// on a phone, a dialog or its details, stays unread, for me and for whoever wrote, until I am back at it.
const watching = () => !document.hidden && document.hasFocus() && onChats() && elements.callScreen.hidden &&
  !(phoneLayout() && (elements.dialog.open || app.detailsOpen)) && !elements.dialogContent.querySelector('.photo');
function backAtChat() {
  const conversation = app.data && activeConversation();
  if (!conversation?.unread || !watching() || !chatOnScreen(conversation.id)) return;
  const follow = (app.atLatest ?? true) && !app.highlighted; // at start-up it is being put there; or I was just brought to a message
  noticeNew(conversation);
  renderAll();
  if (follow) placeNew();
  markRead(conversation.id).catch((error) => console.error('Could not acknowledge update', error));
}

// With more new than fits the screen, the chat stands at the first of it instead of at its end.
// shortcut: only when that is among the messages drawn at first (100); after more than that it opens at its end.
const placeNew = () => { app.placing = true; requestAnimationFrame(showNew); };
function showNew() {
  app.placing = false;
  const line = element('new-line'), scroller = elements.messageScroller;
  // Measured from the end, which a glide to the latest message may not have reached yet.
  if (line && scroller.scrollHeight - scroller.scrollTop - (line.getBoundingClientRect().top - scroller.getBoundingClientRect().top) > scroller.clientHeight) {
    app.atLatest = app.atEnd = false;
    app.newShown = true;
    line.classList.remove('sr-only');
    line.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  syncTab(true);
}

// What waited for the server moves me on only if I am still where I asked for it.
const whereIAm = () => [elements.dialogContent.querySelector('h2')?.textContent, app.activeConversationId, location.hash].join('\n');

async function selectConversation(conversationId, { messageId = null } = {}) {
  const conversation = conversationById(conversationId);
  if (!conversation) return;
  // What is over the chats goes: a notification is clicked wherever I am.
  closeDialog();
  if (!elements.callScreen.hidden) toggleCallScreen(false);
  if (phoneLayout()) app.detailsOpen = false;
  closePopover(); // it belongs to the chat I leave
  const elsewhere = !onChats();
  if (elsewhere) await settled();
  if (elsewhere) navigateWorkspace('');
  // A voice note belongs to the chat it was started in, so leaving cancels it; an edit in progress is dropped, as Cancel would.
  if (conversationId !== app.activeConversationId) {
    stopRecording();
    app.typing = null; // someone was, in the other chat
  }
  syncDraft();
  app.activeConversationId = conversationId;
  app.editingMessageId = null;
  hideMentionPicker();
  const draft = draftsFor().get(conversationId);
  if (draft?.goal && !draft.goal.text.trim() && !draft.goal.leaving) delete draft.goal; // I had written nothing for my agent: the next words may be for the chat
  restoreBox(draft);
  turnBox();
  takeDraft();
  app.messageSearch = '';
  elements.messageSearch.value = '';
  elements.chatSearchBar.hidden = true;
  closedLayer('search');
  togglePlus(false);
  // Chosen again while it is on screen and read: its New line, if it has one, and my place stay.
  const here = app.drawn?.chat === conversationId && chatOnScreen(conversationId) && !conversation.unread && !elsewhere;
  elements.app.classList.add('chat-open');
  if (phoneLayout() && !layers.includes('chat')) openLayer('chat');
  localStorage.setItem('weyuna.activeConversation', conversationId);
  if (!here) noticeNew(conversation);
  conversation.archived = false;
  if (!drawOpened({ scroll: !(here && element('new-line')) })) return showToast('This chat could not be opened', 'error');
  if (!here) placeNew();
  resizeComposer(); // now that the box is on screen, it can be measured
  // On a phone the list goes away, with the row that had focus.
  const from = document.activeElement;
  if (phoneLayout() && (from === document.body || !from.getClientRects().length)) keepFocus(element('chat-heading'));
  if (messageId) {
    requestAnimationFrame(() => jumpToMessage(messageId));
  }
  await safely(() => markRead(conversationId, { archived: false }), 'Could not mark the chat as read');
}

async function openDirectConversation(userId) {
  const user = userById(userId) ?? app.searchResults.users.find((u) => u.id === userId); // someone I share no chat with yet
  if (!user || user.id === app.data.currentUserId) return;
  const existing = app.data.conversations.find(
    (conversation) =>
      conversation.type === 'direct' &&
      conversation.memberIds.includes(userId) &&
      conversation.memberIds.includes(app.data.currentUserId),
  );
  if (existing) return selectConversation(existing.id);
  const at = whereIAm(), id = await createConversation({ type: 'direct', title: user.name, memberIds: [userId] });
  if (id && at === whereIAm()) await selectConversation(id);
}

const createConversation = (body) => safely(async () => {
  const { conversation } = await api('/api/conversations', { method: 'POST', body });
  await refresh();
  return conversation.id;
}, 'Could not create the chat');

// Shows what I just did at once, before its event arrives.
async function refresh() {
  await load();
  renderAll();
}

// An answer that a live update has overtaken is older than what is on screen.
async function load() {
  const state = await api('/api/bootstrap');
  app.device = state.device; // which one this is; what comes later on the stream is the same for all of mine
  if (!(state.sync.n < app.data?.sync.n)) takeIn(state);
}
// What is mine now. A group that has gone from it, and that I have not left just here, says so once by its name; more the app does not know.
function takeIn(state, started) {
  const before = started ? [] : app.data?.conversations ?? [];
  app.data = state;
  app.namesakes = null;
  for (const c of before) if (c.type === 'group' && c.id !== app.leaving && !conversationById(c.id)) showToast(t('You are no longer in "{group}"', { group: c.title }), 'note');
}

async function loadState() {
  await load();
  const before = app.activeConversationId;
  const chats = app.data.conversations.filter((c) => !c.archived), saved = localStorage.getItem('weyuna.activeConversation');
  app.activeConversationId = (chats.find((c) => c.id === saved) ?? chats.find((c) => c.pinned) ?? chats[0])?.id ?? null;
  if (app.activeConversationId !== before) restoreBox(draftsFor().get(app.activeConversationId));
  turnBox();
  takeDraft();
  drawOpened({ scroll: true });
  dropArrived();
}

// A computer that falls asleep refuses nothing: its answers and its stream only stop, and a browser waits for minutes. So where no word
// comes from it in time, this page gives the line up and opens another: the stream has a beat every 20 seconds, and what is asked has
// 15 for its answer. That also mends a stream that a proxy's 502 has ended for good.
let wordBy = 0;
function expectWord(within) {
  if (!app.eventSource || (within && wordBy < Date.now() + within)) return; // what is asked never puts it off
  wordBy = Date.now() + (within ?? 65_000);
  clearTimeout(app.silence);
  app.silence = setTimeout(() => {
    app.eventSource.close();
    app.line.abort(); // what is on its way waits as not sent, and goes once more when the line is back
    lineLost();
    connectEvents();
  }, wordBy - Date.now());
}

function lineLost() {
  app.reconnecting ||= Date.now();
  showConnection();
}

function connectEvents() {
  app.line = new AbortController();
  // The count this device loaded with: the stream sends everything again only if something reached me since.
  app.eventSource = new EventSource(`/api/events?after=${encodeURIComponent(app.data.sync?.n ?? '')}`);
  wordBy = Infinity;
  expectWord(15_000);
  app.eventSource.addEventListener('beat', () => expectWord());
  app.eventSource.addEventListener('typing', (event) => {
    const { conversationId } = JSON.parse(event.data);
    if (conversationId === app.activeConversationId) showTyping(conversationId);
  });
  // The server's clock when the stream opened, so a call's ring window does not depend on this device's clock; and an open
  // stream means live updates are back.
  app.eventSource.addEventListener('ready', (event) => {
    expectWord();
    app.clockSkew = Date.parse(JSON.parse(event.data).connectedAt) - Date.now();
    // An offer or an answer sent meanwhile reached nobody; and what comes next knows of my joining, if that was answered.
    if (app.reconnecting && app.call) Object.assign(app.call, { again: true, seen: app.call.seen || app.call.letIn });
    app.cameBack = app.reconnecting; // what the server sends next holds all that this device missed
    app.reconnecting = false;
    showConnection();
    sendWaiting();
  });
  app.eventSource.addEventListener('call.signal', (event) => onCallSignal(JSON.parse(event.data)));
  // One person's row: they changed their profile.
  app.eventSource.addEventListener('user', (event) => {
    const user = JSON.parse(event.data), at = app.data.users.findIndex((u) => u.id === user.id);
    app.data.users.splice(at < 0 ? app.data.users.length : at, at < 0 ? 0 : 1, user);
    app.namesakes = null;
    renderConversationList();
    if (!onChats()) return renderPage();
    renderHeader();
    if (!element('mention-picker').hidden) renderMentionPicker();
    renderMessages();
    renderDetails();
  });
  app.eventSource.addEventListener('state', (event) => {
    try {
      const update = JSON.parse(event.data);
      if (update.state.currentUserId !== app.data.currentUserId) return location.reload();
      const oldCount = app.activeConversationId ? conversationMessages(app.activeConversationId).length : 0;
      const { cameBack } = app;
      app.cameBack = false;
      const waitingBefore = new Set(app.data.conversations.flatMap(asksMe));
      const newsBefore = new Set(app.data.conversations.map(newsMark)), draftBefore = newestDraft();
      const scroller = elements.messageScroller, nearBottom = app.atLatest || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120; // or on the way there
      const went = new Map(app.data.conversations.map((c) => [c.id, c.lastSeq]));
      takeIn(update.state, update.type === 'demo.reset');
      chatGone();
      if (update.type !== 'demo.reset') sayElsewhere(went);
      dropArrived();
      const newCount = app.activeConversationId ? conversationMessages(app.activeConversationId).length : 0;
      applyPreferences();
      renderConversationList();
      if (app.search) askSearch(); // a result may be deleted, read or new
      if (!onChats()) { // no chat to draw, but a call rings and a notification shows here too
        renderPage();
        syncCall();
        if (update.type === 'message.created') notifyMessage(update);
        return notifyWaiting(waitingBefore, newsBefore);
      }
      renderHeader();
      if (!element('mention-picker').hidden) renderMentionPicker();
      turnBox();
      takeDraft(draftBefore);
      followMessages();
      // Whoever is at the end stays there, also when a card grows or comes; a new message brings whoever is near it, or wrote it. Whoever reads further up stays there, and
      // the button that leads to the latest message says how many arrived (agents' turns fold into a card, and
      // what I hand to my agent or a call asks of it is drawn nowhere, so they do not count).
      const fresh = newCount > oldCount ? conversationMessages(app.activeConversationId).slice(oldCount)
        .filter((m) => !m.negotiationId && !onCard(m) && m.id !== fromAgent()?.id) : [];
      const follow = app.atEnd || (newCount > oldCount && (nearBottom || fresh.some((m) => m.senderId === app.data.currentUserId)));
      // What was written while the connection was gone comes at once: a line stands where it begins, as when I come back to a chat.
      const missed = cameBack && newCount > oldCount && watching() && chatOnScreen(app.activeConversationId) && activeConversation().unread;
      if (missed) noticeNew(activeConversation());
      renderMessages({ scroll: follow });
      if (missed && follow) placeNew();
      if (!follow && fresh.length) newBelow(app.newBelow + fresh.length);
      // A card that newly needs me comes into view the way a new message does, unless I had scrolled up to read.
      const open = activeConversation(), asked = nearBottom && open && asksMe(open).find((id) => !waitingBefore.has(id));
      if (asked) {
        drawBack(cardIndex(open, asked));
        showCard(asked);
      }
      renderDetails();
      syncCall();
      if (update.type === 'message.created') notifyMessage(update);
      notifyWaiting(waitingBefore, newsBefore);

      const theirs = update.type === 'message.created' && update.payload.conversationId === app.activeConversationId && update.payload.senderId !== app.data.currentUserId;
      const heard = theirs && chatOnScreen(app.activeConversationId);
      if (theirs) showTyping(null);
      if (heard && app.data.settings.sound) playTone();
      // Outcome cards and conclusions raise unread counts too; an open chat has seen them.
      if (watching() && (heard || missed || (chatOnScreen(app.activeConversationId) && activeConversation()?.unread))) {
        markRead(app.activeConversationId).catch((error) => console.error('Could not acknowledge update', error));
      }
    } catch (error) {
      console.error('Could not process real-time update', error);
    }
  });
  // Asked on every lost connection, not only the first: a server that restarted has forgotten this device, and the stream
  // then fails for good instead of coming back, so only this question finds out and returns to sign-in.
  app.eventSource.onerror = () => {
    api('/api/session').catch((error) => {
      if (error.status !== 401) return;
      // Told once the page is back: why it asks to sign in, or that a file I had chosen did not survive.
      if (phoneLayout() && onChats() && chatOnScreen(app.activeConversationId)) sessionStorage.setItem('weyuna.open', app.activeConversationId); // it would begin with the list
      sessionStorage.setItem('weyuna.ended', app.attachment || [...draftsFor().values(), ...[...app.outbox.values()].flat()].some((d) => d.attachment) ? 'file' : 'yes');
      location.reload();
    });
    lineLost();
  };
}

function playTone() {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.12);
    oscillator.onended = () => context.close();
  } catch (error) {
    console.warn('Notification sound is unavailable in this browser', error);
  }
}

// `by`: where it opens, if not at its button. `over`: above that and in its middle. `held`: by a finger.
function openPopover(anchor, markup, { by = anchor.getBoundingClientRect(), over = false, held = false } = {}) {
  elements.menu.innerHTML = markup;
  if (phoneLayout() && elements.menu.hidden) openLayer('menu');
  elements.menu.hidden = false;
  const { offsetWidth: width, offsetHeight: height } = elements.menu, under = by.bottom + 7, above = by.top - height - 7;
  // From its button to the right, over what the button is about, and to the left only where the page ends.
  const left = over ? by.left + (by.width - width) / 2 : by.left + width + 10 <= innerWidth ? by.left : by.right - width;
  const top = (over ? above >= elements.messageScroller.getBoundingClientRect().top - 44 : under + height + 5 > innerHeight) ? above : under;
  elements.menu.style.left = `${Math.max(10, Math.min(innerWidth - width - 10, left))}px`;
  elements.menu.style.top = `${Math.max(10, Math.min(innerHeight - height - 10, top))}px`;
  hydrateIcons(elements.menu);
  // The menu sits at the end of the page, so keyboard users are taken into it, and back to its button when it closes. A finger is
  // not: with the focus the keyboard on the screen would go, and the message from under it.
  elements.menu.querySelectorAll('button').forEach((item) => item.setAttribute('role', 'menuitem'));
  anchor.setAttribute('aria-expanded', 'true');
  app.menuAnchor = anchor;
  if (!held) [...elements.menu.querySelectorAll('button')].find((b) => b.getClientRects().length)?.focus();
}

function closePopover() {
  closedLayer('menu');
  const inside = elements.menu.contains(document.activeElement);
  elements.menu.hidden = true;
  elements.menu.innerHTML = '';
  app.menuAnchor?.removeAttribute('aria-expanded');
  if (inside && !elements.dialog.open) keepFocus(app.menuAnchor); // its message may be gone
}

async function updateActiveConversation(patch) {
  const conversation = activeConversation();
  if (!conversation) return false;
  const result = await safely(
    () =>
      api(`/api/conversations/${encodeURIComponent(conversation.id)}`, {
        method: 'PATCH',
        body: patch,
      }),
    'Could not update the chat',
  );
  if (!result) return false;
  Object.assign(conversation, result.conversation);
  renderAll();
  return true;
}

async function archiveActiveConversation() {
  const id = app.activeConversationId;
  if (!await updateActiveConversation({ archived: true })) return;
  if (id === app.activeConversationId) leaveChat();
  showToast('It comes back with the next message');
}

// The name a group goes by, for anybody in it to change. The chat says who did.
function openGroupName(c) {
  openDialog(`<h2>${t('Group name')}</h2>
    <form id="group-name-form" data-chat="${escapeHtml(c.id)}"><input class="form-input" name="title" maxlength="120" value="${escapeHtml(c.title)}" aria-label="${t('Group name')}" autocomplete="off" required autofocus>
      <div class="dialog-actions"><button class="primary-button" type="submit">${t('Save')}</button></div></form>`);
}

async function renameGroup(form) {
  const title = new FormData(form).get('title').trim();
  if (await safely(() => api(`/api/conversations/${encodeURIComponent(form.dataset.chat)}`, { method: 'PATCH', body: { title } }), 'Could not change the name')) closeDialog();
}

// Whoever made a group takes somebody out: first whom, then what that means. Nobody else is told.
function openTakeOut(c) {
  openDialog(`<h2>${t('Take whom out of the group?')}</h2>
    <div class="member-picker">${c.memberIds.filter((uid) => uid !== app.data.currentUserId).map((uid) => `<button type="button" class="member-option" data-take-out="${escapeHtml(uid)}">${avatarMarkup(userById(uid))}
      <span class="member-option-copy"><strong>${escapeHtml(personName(uid))}</strong></span></button>`).join('')}</div>`);
}

async function leaveGroup(id) {
  closeDialog(); // before the chat goes, so that the way back on a phone holds nothing that is gone
  app.leaving = id;
  await safely(async () => {
    if (currentCall()?.conversationId === id) leaveCallLocally(); // hung up, not lost
    await api(`/api/conversations/${encodeURIComponent(id)}/leave`, { method: 'POST' });
    await load();
    chatGone();
    say(leftIt([app.data.currentUserId]));
  }, 'Could not leave the group');
  app.leaving = null;
}

// The open chat is mine no more: I left it, here or on another device, or was taken out. Nor does anything go out to such a one.
function chatGone() {
  for (const id of app.outbox.keys()) if (!conversationById(id)) app.outbox.delete(id);
  if (!app.activeConversationId || activeConversation()) return;
  if (onChats()) closeDialog();
  leaveChat();
}

// No chat is open then: the list stands there, now and at the next start.
function leaveChat() {
  stopRecording();
  app.activeConversationId = null;
  localStorage.removeItem('weyuna.activeConversation');
  renderAll();
  closeChat();
}

// A chat that cannot be drawn at all is left again, so that it keeps nobody from the others: the app opens in the chat it was left in,
// and would never open again.
function drawOpened(options) {
  try {
    renderAll(options);
    return true;
  } catch (error) {
    console.error('This chat could not be opened', error);
    leaveChat();
    return false;
  }
}

// The system back button or gesture (Android, iOS swipe, the browser's back) closes what is on top:
// a dialog, or a chat opened on a phone. Each opens a history entry; closing it in the app removes it.
const layers = [];
const phoneLayout = () => matchMedia('(max-width: 820px)').matches;
// On a phone the last chat stays selected after Back, but only the list is on screen; only a chat on screen is read.
const chatOnScreen = (id) => id === app.activeConversationId && (!phoneLayout() || elements.app.classList.contains('chat-open'));

function openLayer(name, under) {
  layers[under ? 'unshift' : 'push'](name);
  history.pushState({ depth: layers.length, layer: name }, '');
}

// Turned, or the window made wider or narrower: on a phone Back closes the chat and what is open in it; side by side they stay.
function layersFollow() {
  const open = { menu: !elements.menu.hidden, plus: !elements.plusPanel.hidden, search: !elements.chatSearchBar.hidden, details: app.detailsOpen, chat: elements.app.classList.contains('chat-open') && onChats() };
  for (const name of Object.keys(open)) {
    if (!phoneLayout()) closedLayer(name);
    else if (open[name] && !layers.includes(name)) openLayer(name, 'under');
  }
}

function closedLayer(name) {
  const left = layers.filter((v) => v !== name), gone = layers.length - left.length;
  layers.splice(0, layers.length, ...left);
  if (!gone || !history.state?.layer) return; // Contacts or a page of mine was opened since
  // As many entries fewer, whichever was on top: an entry only says how many are open. In one go once all that closes and opens
  // now has done so, since going back takes a moment, and what opened meanwhile would be gone from history.
  if (!app.goBack) queueMicrotask(() => { app.skipPops += 1; history.go(-app.goBack); app.goBack = 0; });
  app.goBack += gone;
}

// What just closed is still on its way out of history, and would take along what opens next.
const settled = async () => (app.goBack || app.skipPops) && new Promise((resolve) => addEventListener('popstate', resolve, { once: true }));

function onPopState() {
  if (app.skipPops) return void (app.skipPops -= 1);
  const depth = history.state?.depth ?? 0;
  // The browser's Forward, to something closed since: it does not come back, and must not take a Back of its own.
  if (depth > layers.length) return void (app.skipPops += 1, history.go(layers.length - depth));
  while (layers.length > depth) {
    const name = layers.pop();
    ({ chat: closeChat, dialog: closeDialog, call: () => toggleCallScreen(false), menu: closePopover, plus: () => togglePlus(false), details: closeDetails, search: closeChatSearch })[name]();
  }
}

function closeChat() {
  if (phoneLayout()) { // as on the way to another chat; on a wide screen this chat stays
    stopRecording();
  }
  elements.app.classList.remove('chat-open');
  renderConversationList(); // on a phone the list comes back, with this chat's draft on its row
  app.detailsOpen = false;
  renderDetails();
  if (document.activeElement === document.body || !shown(document.activeElement)) toItsRow();
  closedLayer('chat');
}
// The chat I leave has its row in the list; one that left the list (archived) has none, and the first row stands in.
const toItsRow = () => focusAt(elements.conversationList.querySelector(`[data-conversation-id="${CSS.escape(app.activeConversationId ?? '')}"]`) ?? elements.conversationList.querySelector('[data-conversation-id]'));

// `again` opens a dialog that only shows something once more: it is asked at each update, so the dialog says what one opened now would.
function openDialog(markup, again = null) {
  if (app.following && markup === app.dialogMarkup) return false;
  if (app.following) decisionsMoved(decisionsShown());
  Object.assign(app, { dialogMarkup: markup, dialogAgain: again, askedOn: null });
  // A dialog opened from a menu goes back to the menu's button on close; the menu item is gone by then.
  if (!elements.dialog.open) app.dialogOpener = elements.menu.contains(document.activeElement) ? app.menuAnchor : document.activeElement;
  const was = elements.dialogContent.querySelector('h2')?.textContent, picked = elements.dialogContent.querySelector('.member-picker')?.scrollTop;
  const controls = () => [...elements.dialog.querySelectorAll('button, input, select, textarea, a[href], summary')], focused = document.activeElement, at = controls().indexOf(focused);
  const thing = (el) => Object.entries(el?.dataset ?? {}).filter(([name]) => name !== 'undo' && !name.endsWith('Action')).join(); // what a control acts on, not what it does
  elements.dialogContent.innerHTML = `<div class="dialog-content">${markup}</div>`;
  const title = elements.dialogContent.querySelector('h2');
  for (const [name, value] of [['id', 'dialog-title'], ['tabindex', '-1']]) title?.setAttribute(name, value); // the dialog's name
  const same = app.following || title?.textContent === was;
  if (!same) app.turnedAt = performance.now(); // it comes up under the finger that opened it, also in place of another window
  // Words left in a region that comes back from under a dialog could be read a second time.
  if (!elements.dialog.open) { elements.liveRegion.textContent = ''; elements.dialog.showModal(); renderIncomingCall(); openLayer('dialog'); }
  if (!elements.dialog.contains(document.activeElement)) {
    // New content replaced the focused control. The same dialog has another in its place (Undo after Ask for Mia, the choice just made).
    // One redrawn by itself keeps to the thing the control was about, or the next Enter would act on another.
    const next = redrawn(focused, elements.dialogContent) ?? controls()[at];
    if (same && (!app.following || thing(next) === thing(focused))) next?.focus({ preventScroll: true });
    if (!elements.dialog.contains(document.activeElement)) element('dialog-close').focus();
  }
  // The ring around ✕ is for whoever moves by the Tab key. Where a sheet opens by itself, or after some typing, it begins at its title.
  if (!app.byKeys && document.activeElement.matches('.dialog-close:focus-visible')) title?.focus({ preventScroll: true });
  // A dialog starts at its top, also when it opens from a scrolled one or was closed while scrolled; the same one redrawn keeps its place.
  if (!same) elements.dialog.scrollTop = 0;
  else if (picked) elements.dialogContent.querySelector('.member-picker')?.scrollTo(0, picked);
  syncDialogBand();
  hydrateIcons(elements.dialogContent);
}

// A photo on the whole screen, until a tap anywhere: that is the dialog's own Close, as large as the screen.
function openPhoto(from) {
  from.focus({ preventScroll: true }); // some phones give no focus to what one taps, and closing leads back to it
  openDialog(`<h2 class="sr-only">${t('Photo')}</h2><img class="photo" src="${escapeHtml(from.dataset.photo)}" alt="">`);
}

function followDialog() {
  if (!elements.dialog.open || !app.dialogAgain) return;
  // What I am writing or choosing in it stays: it follows once that is saved.
  if (document.activeElement.matches('#app-dialog select:not(:disabled)') || [...elements.dialogContent.querySelectorAll('input:not([type="checkbox"]), textarea')].some((v) => v.value !== v.defaultValue)) return;
  app.following = true;
  try { app.dialogAgain(); } finally { app.following = false; }
}

function syncDialogBand() { elements.dialog.classList.toggle('is-scrolled', elements.dialog.scrollTop > 0); }

// The one question before what cannot be taken back: what is asked, what is lost, and the verb on the right. `yes` is what that
// button does, as the place that does it reads it. Cancel leads back to the page it was asked on.
function ask(question, lost, verb, yes, no = 'Cancel') {
  const page = elements.dialog.open && app.dialogAgain;
  openDialog(`<h2>${question}</h2>
    ${lost.filter(Boolean).map((line) => `<p class="dialog-subtitle">${line}</p>`).join('')}
    <div class="dialog-actions"><button class="secondary-button" data-dialog-action="close">${t(no)}</button>
      <button class="danger-button" ${yes} data-sure>${verb}</button></div>`);
  app.turnedAt = performance.now(); // also where it comes in place of the window whose button I tapped
  app.askedOn = page;
}

function closeDialog() {
  if (elements.dialog.open) app.turnedAt = performance.now(); // what it covered lies under the finger now
  if (elements.dialog.open) elements.dialog.close();
  elements.dialogContent.replaceChildren();
  app.dialogDraft = null;
  closedLayer('dialog');
}

// Whom I choose is name enough; a group with nobody in it needs one, which the message with its link says. To write to one of them I tap
// them in Contacts. shortcut: the names of the day it was made; each app makes them of who is in it once groups change their people often.
const groupOf = (memberIds) => listNames([app.data.currentUserId, ...memberIds].map(personName)).slice(0, 120);
function openNewGroup() {
  app.dialogDraft = { memberIds: new Set() };
  const users = contacts();
  openDialog(`<h2>${t('New group')}</h2>
    <form id="new-group-form">
      <label class="form-field"><span>${t('Group name')}</span><input class="form-input" name="title" maxlength="120" placeholder="${t('Such as: Saturday stall')}" autocomplete="off" required autofocus></label>
      ${users.length ? `<span class="form-label">${t('Choose people')}</span>
      <div class="member-picker">${users.map((user) => `<button type="button" class="member-option" data-member-id="${escapeHtml(user.id)}" aria-pressed="false">
        ${avatarMarkup(user)}<span class="member-option-copy"><strong>${escapeHtml(user.name)}</strong>${twin(user) && `<small>${escapeHtml(twin(user))}</small>`}</span>
        <span class="member-option-check">${icon('check')}</span></button>`).join('')}</div>` : ''}
      <div class="dialog-actions"><button class="primary-button" type="submit">${t('Create group')}</button></div>
    </form>`);
}

async function createGroup(form) {
  const at = whereIAm(), memberIds = [...app.dialogDraft.memberIds];
  const id = await createConversation({ type: 'group', title: new FormData(form).get('title').trim() || groupOf(memberIds), memberIds });
  if (!id || at !== whereIAm()) return;
  await selectConversation(id);
  if (!memberIds.length) await openInvite(conversationById(id)); // the next step for whoever is alone in it
}

// Contacts and Me stand beside the chats, each with what is open in it in the address: #contacts/leo, #me/agents.
const place = () => location.hash.match(/^#(contacts|me)(?=\/|$)/)?.[1] ?? 'chats';
const onChats = () => place() === 'chats';
const renderPage = () => (place() === 'me' ? renderMe() : renderDirectory());

function navigateWorkspace(hash) {
  // `from` is where the Back of a page of mine leads: the same step as the system's.
  if (location.hash !== hash) history.pushState({ depth: layers.length, from: location.hash }, '', location.pathname + location.search + hash);
  renderWorkspace();
}

function renderWorkspace() {
  if (!app.data) return;
  if (element('me-open').contains(document.activeElement)) document.activeElement.blur(); // what I was writing there is saved
  for (const name of ['contacts', 'me']) element(`${name}-page`).hidden = place() !== name;
  element('chats-index').hidden = element('chat-pane').hidden = !onChats();
  if (place() !== 'me') app.meAt = null;
  for (const button of document.querySelectorAll('.rail-button[data-view]')) {
    const active = button.dataset.view === place();
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (onChats()) return renderAll();
  stopRecording({ keep: true });
  app.detailsOpen = false;
  renderDetails();
  hideMentionPicker();
  closePopover();
  renderPage();
}

// Whom I share a chat with. My data also names people who left one, or whose message was forwarded into one.
const contacts = () => app.data.users.filter((u) => u.id !== app.data.currentUserId && app.data.conversations.some((c) => c.memberIds.includes(u.id)));
// Two of my friends with one name are told apart by their usernames, which stand nowhere else.
const twin = (user) => (contacts().some((u) => u.name === user.name && u.id !== user.id) ? `@${user.username}` : '');

function renderDirectory() {
  const people = contacts();
  const selected = app.data.users.find((u) => u.id !== app.data.currentUserId && location.hash === `#contacts/${encodeURIComponent(u.id)}`);
  const q = element('contact-search').value.trim().toLowerCase().replace(/^@/, '');
  const visible = people.filter((u) => [u.name, u.username, u.id].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, language) || a.id.localeCompare(b.id));
  const byInitial = new Map();
  for (const u of visible) {
    const letter = Array.from(u.name.trim())[0]?.toLocaleUpperCase() || '#';
    if (!byInitial.has(letter)) byInitial.set(letter, []);
    byInitial.get(letter).push(u);
  }
  // Letters (headings and the jump bar) and search help only in a long address book; a short one fits on screen.
  const long = people.length >= 20;
  element('contact-search').closest('label').hidden = !long;
  const list = [...byInitial].map(([letter, rows], i) => `<section id="initial-${i}">${long ? `<h2>${escapeHtml(letter)}</h2>` : ''}${rows.map((u) =>
    `<button class="contact-card" data-contact-profile="${escapeHtml(u.id)}" aria-pressed="${selected?.id === u.id}">
      ${avatarMarkup(u)}<span class="contact-card-copy"><strong>${escapeHtml(u.name)}</strong></span></button>`).join('')}</section>`).join('');
  const way = (does, label, name) => `<button class="contact-card" ${does}><span class="avatar is-way">${icon(name)}</span><span class="contact-card-copy"><strong>${t(label)}</strong></span></button>`;
  const ways = q ? '' : `<section>${way('data-invite-friend', 'Invite a friend', 'invite')}${way('data-directory-group', 'New group', 'chat')}</section>`;
  const letters = !long ? '' : [...byInitial.keys()].map((letter, i) => `<button data-initial="${i}" aria-label="${escapeHtml(t('Jump to {letter}', { letter }))}">${escapeHtml(letter)}</button>`).join('');
  const profile = selected ? `<article>
    <div class="person">${avatarMarkup(selected)}<div><h2>${escapeHtml(selected.name)}</h2>${aboutPerson(selected, twin(selected))}</div></div>
    <div class="cells"><button class="cell is-act" data-start-direct="${escapeHtml(selected.id)}">${icon('chat')}${t('Send message')}</button></div></article>` :
    `<div class="conversation-empty">${icon('contacts')}<span>${t('Select a contact')}</span></div>`;
  for (const [id, markup] of [
    ['directory-list', ways + (list || (q ? `<p class="conversation-empty">${t("No contacts found.")}</p>` : ''))], ['directory-letters', letters],
    ['contact-profile', selected ? `<header class="page-head"><button class="icon-button" data-contact-back aria-label="${t('Contacts')}">${icon('arrow-left')}</button></header>${profile}` : profile],
  ]) draw(element(id), markup);
  element('contacts-page').classList.toggle('has-profile', !!selected);
  document.title = `${selected?.name ? `${selected.name} · ` : ''}${t('Contacts')} · Weyuna`;
  syncBadge();
}

// --- Me: who I am, and a row for each thing there is to set with what it is set to. A row opens its page: #me/agents, or
// #me/agents/mia%2Fdots where I have several.
const ME_PAGES = {
  profile: ['Profile', myProfile], agents: ['My agents', myAgents], incoming: ['When another agent comes to me', whenAsked],
  notices: ['Notifications and sounds', myNotices], look: ['Language and look', myLook], account: ['Privacy and account', myAccount], demo: ['Demo', myDemo],
};
const AGENT_TALKS = [['ask', 'I answer'], ['10m', 'My agent takes it up after 10 minutes', 'My agent, after 10 minutes'], ['now', 'My agent takes it up at once', 'My agent, at once']];

const cell = (label, value = '') => `<span class="cell-copy"><span>${label}</span>${value && `<small>${value}</small>`}</span>`;
const toggle = (key, label, on) => `<label class="cell">${cell(t(label))}<span class="switch-control"><input type="checkbox" role="switch" ${key} ${on ? 'checked' : ''}><span class="switch"></span></span></label>`;
const choices = (key, label, options, now) => `<div class="cells" role="radiogroup" aria-label="${t(label)}">${options.map(([value, words, lang, note]) =>
  `<label class="cell"${lang ? ` lang="${lang}"` : ''}><input type="radio" name="${key}" value="${value}" data-setting="${key}" ${value === now ? 'checked' : ''}>${cell(words, note)}${icon('check')}</label>`).join('')}</div>`;

// The demo's own people have a page for it, and nobody else. Who they are the server says a moment after the rest, so the first drawing goes without
// (begin): that page read them all the same, and whoever loaded it anew was kept out for good.
const inDemo = () => Boolean(app.demo?.some((p) => p.uid === app.data.currentUserId));

function renderMe() {
  const me = currentUser(), mine = ownedAgents(), box = element('me-open'), [, name, part] = location.hash.split('/');
  const agent = mine.length > 1 ? mine.find((a) => encodeURIComponent(a.uid) === part) : mine[0];
  const row = (page, symbol, value = '', way = `a href="#me/${page}"`) => `<${way} class="cell" style="--tone: var(--tone-${symbol})" ${page === name ? 'aria-current="page"' : ''}>${icon(symbol)}${cell(t(ME_PAGES[page][0]), escapeHtml(value))}</${way.split(' ')[0]}>`;
  const talks = AGENT_TALKS.find(([v]) => v === (mine.length ? app.data.settings.agentTalks : 'ask'));
  draw(element('me-index'), `<h1 class="sr-only">${t('Me')}</h1>
    <a class="person" href="#me/profile" ${name === 'profile' ? 'aria-current="page"' : ''}>${avatarMarkup(me)}<div><h2>${escapeHtml(me.name)}</h2>${me.bio ? `<p>${escapeHtml(me.bio)}</p>` : ''}</div></a>
    <div class="cells">${mine.length ? row('agents', 'agent', mine.some(toSay) ? t('{agent} is in, one sentence to go', { agent: agentLabel(mine.find(toSay).uid) }) : listNames(mine.filter(reachable).map((a) => agentLabel(a.uid))) || t('Disconnected')) : row('agents', 'agent', t('Not connected'), 'button type="button" data-connect')}${row('incoming', 'incoming', t(talks[2] ?? talks[1]))}</div>
    <div class="cells">${row('notices', 'bell', t(eitherOn(app.data.settings.sound, 'Notification' in window && notifying())))}${row('look', 'globe')}</div>
    <div class="cells">${row('account', 'lock')}</div>
    ${inDemo() ? `<div class="cells">${row('demo', 'smile')}</div>` : ''}`);

  const [title, page] = Object.hasOwn(ME_PAGES, name) && (name !== 'demo' || inDemo()) ? ME_PAGES[name] : [], opening = app.meAt !== location.hash, named = agent && mine.length > 1 ? agentLabel(agent.uid) : title && t(title);
  element('me-page').classList.toggle('has-profile', !!page);
  document.title = `${named ?? t('Me')} · Weyuna`;
  syncBadge();
  if (opening) {
    Object.assign(app, { meAt: location.hash, seenUntil: app.data.settings.agentsReviewedAt || '' }); // what is new when it opens stays marked while it is open
    box.replaceChildren();
    box.scrollTop = 0;
  } else if ([...box.querySelectorAll('input:not([type="checkbox"], [type="radio"]), textarea')].some((v) => v.value !== v.defaultValue)) return; // what I am writing stays until it is saved
  draw(box, page ? `<header class="page-head"><button class="icon-button" type="button" data-page-back aria-label="${t('Back')}" ${part ? '' : 'data-first'}>${icon('arrow-left')}</button><h1 id="me-title">${escapeHtml(named)}</h1></header>
    <article>${page(agent)}</article>` : '');
  for (const v of box.querySelectorAll('input, textarea')) Object.assign(v, { checked: v.defaultChecked, value: v.defaultValue }); // what I chose or wrote is what was saved
  agentsSeen();
}

// The square in the middle of a photo, 256 pixels wide and drawn anew, so neither the rest of it nor where it was taken leaves this device.
async function smallPhoto(file) {
  const photo = new Image(), canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), size = canvas.width = canvas.height = 256;
  photo.src = URL.createObjectURL(file);
  await photo.decode().catch(() => { throw new Error('This photo cannot be opened. Try another one'); }).finally(() => URL.revokeObjectURL(photo.src));
  const { naturalWidth: w, naturalHeight: h } = photo, side = Math.min(w, h);
  Object.assign(pen, { fillStyle: '#fff', imageSmoothingQuality: 'high' });
  pen.fillRect(0, 0, size, size); // behind a picture that lets light through
  pen.drawImage(photo, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', .9));
}

// The photo everyone sees beside what I write; without a file it is taken back.
const savePhoto = (file) => safely(async () => {
  await api('/api/profile/photo', file ? { method: 'PUT', body: await smallPhoto(file) } : { method: 'DELETE' });
  await refresh();
  showToast('Saved');
}, 'Not saved. Try again');

function myProfile() {
  const me = currentUser();
  return `<div class="cells">
    <label class="cell">${cell(`${t('Profile photo')}<input class="sr-only" type="file" accept="image/*" data-photo>`)}${avatarMarkup(me)}</label>
    <label class="cell"><span>${t('Name')}</span><input name="name" value="${escapeHtml(me.name)}" maxlength="80" autocomplete="off"></label>
    <label class="cell"><span>${t('About me')}</span><textarea name="bio" rows="1" maxlength="140">${escapeHtml(me.bio)}</textarea></label></div>
    ${me.photo ? `<div class="cells"><button class="cell is-act" type="button" data-photo-away>${t('Remove photo')}</button></div>` : ''}`;
}

// When one of my agents was last here (`at`: null for never, undefined until the server has said so) and where it lives, for whatever
// shows that it waits for one. That time moves with every request an agent makes, so the server does not send it along: it is asked for
// at once and then every minute, as long as what is drawn again with the answer asks here once more. What it wrote shows it sooner.
function lastHere(uid) {
  app.hereTimer ??= setTimeout(askHere, Math.max(0, (app.hereAsked ?? 0) + 60_000 - Date.now())); // a browser takes 32 bits of it: far below 0 could be weeks
  const at = app.agentUse?.find((v) => v.uid === uid)?.lookedAt, wrote = indexed().wrote.get(uid);
  return { at: wrote > (at ?? '') ? wrote : at, home: OVER_THERE[uid.split('/')[1]]?.home };
}
async function askHere() {
  if (document.hidden) return; // it is asked once I am back
  app.hereAsked = Date.now();
  app.agentUse = await api('/api/agents').then((r) => r.agents, () => app.agentUse);
  clearTimeout(app.hereTimer);
  app.hereTimer = null;
  renderAll();
}
// Not waiting for the minute: I am back, or the sheet has just seen one look in.
function askHereNow() {
  if (document.hidden || !app.hereTimer) return;
  clearTimeout(app.hereTimer);
  askHere();
}

// None of them sits here waiting, so none is ever "online": what counts is what acts as it, and when that last looked in.
function agentState(a) {
  if (a.demo) return t('A stand-in that follows a script');
  if (!reachable(a)) return t('Disconnected');
  const { at } = lastHere(a.uid);
  return [...a.connections.map((c) => c.name), toSay(a) ? t('one sentence to go') : at !== undefined && (at ? t('looked in {ago}', { ago: agoText(at) }) : t('has not looked in yet'))].filter(Boolean).join(' · ');
}

function myAgents(a) {
  const mine = ownedAgents(), connect = (label) => `<div class="cells"><button class="cell" type="button" data-connect>${cell(t(label))}</button></div>`;
  if (!mine.length) return connect('Connect my agent');
  if (!a) return `<div class="cells">${mine.map((v) => `<a class="cell" href="#me/agents/${encodeURIComponent(v.uid)}">${icon('agent')}${cell(escapeHtml(agentLabel(v.uid)), escapeHtml(agentState(v)))}</a>`).join('')}</div>${connect('Connect another agent')}`;
  const uid = escapeHtml(a.uid), name = agentLabel(a.uid), there = OVER_THERE[a.uid.split('/')[1]], said = agentActivity().filter((m) => m.senderId === a.uid).slice(0, 20);
  const act = (action, label, look) => `<button class="${look}" type="button" data-agent-action="${action}" data-agent-uid="${uid}">${t(label)}</button>`;
  return `<div class="cells"><div class="cell">${icon('agent')}${cell(escapeHtml(name), escapeHtml(agentState(a)))}
      ${reachable(a) ? act(ends(a), 'Disconnect', 'text-button') : `<button class="text-button" type="button" data-connect>${t('Connect again')}</button>`}</div>${toSay(a) ? `
      <a class="cell is-act" href="${lastHere(a.uid).home}" target="_blank" rel="noopener" data-send-here="${uid}">${t('Open {agent}', { agent: escapeHtml(name) })}</a></div>
    <p class="cells-note">${t(app.sent?.uid === a.uid ? '"Look in on Weyuna" is copied, just paste it' : 'Open {agent}, paste, send. It comes at once, and the sentence asks it to look in every hour from then on.', { agent: escapeHtml(name) })}</p>` : '</div>'}
    ${reachable(a) ? `<p class="cells-note">${t('Sees only what you give it and what people answer it.')}</p>` : ''}
    <div class="cells">${toggle(`data-delegate="${uid}"`, 'May answer while I am away', app.data.delegate === a.uid)}</div>
    <p class="cells-note">${escapeHtml(t('When Weyuna is not open and someone asks you, that one message goes to {name}, and it answers first, marked AI. Anything to agree to waits for you.', { name }))}</p>
    <h2 class="list-section-label" id="may-share">${t('What it may say about me')}</h2>
    <div class="cells"><textarea class="cell" data-agent-share="${uid}" aria-labelledby="may-share" maxlength="300" rows="2" placeholder="${t('Such as: when I am free, but not why')}">${escapeHtml(a.mayShare)}</textarea></div>
    <p class="cells-note">${t('It asks you before it sends a phone number, an address, a card number or a password.')}</p>
    ${a.connections.length && there ? `<p class="cells-note">${t(there.kept, { where: `<a href="https://claude.ai/settings/data-privacy-controls" target="_blank" rel="noopener">${t('in Claude under Settings > Privacy')}</a>` })}</p>` : ''}
    ${said.length ? `<h2 class="list-section-label" id="said">${t('What it wrote for me lately')}</h2><div class="cells">${said.map((m, i) => `<div class="cell said${m.createdAt > app.seenUntil ? ' is-new' : ''}" role="group" aria-labelledby="said-${i}">
      <button type="button" data-open-message="${escapeHtml(m.id)}"><span>${escapeHtml(wordsOf(m))}</span>
        <small id="said-${i}">${escapeHtml([conversationView(conversationById(m.conversationId)).title, formatMoment(m.createdAt), messageById(m.replyToId)?.delivery?.[m.senderId] === 'delegation_candidate' && t('While you were away')].filter(Boolean).join(' · '))}</small></button>
      <button class="text-button" type="button" data-retract="${escapeHtml(m.id)}">${t('Take back')}</button></div>`).join('')}</div>` : ''}
    ${reachable(a) ? mine.length > 1 ? '' : connect('Connect another agent') : `<div class="cells">${act('revoke', 'Remove', 'cell is-act is-danger')}</div>`}`;
}

function whenAsked() {
  const mine = ownedAgents().length, kept = app.data.agentBlocks;
  return `${mine ? choices('agentTalks', 'When another agent comes to me', AGENT_TALKS.map(([v, label]) => [v, t(label), '', v === '10m' ? t('The first time with each friend waits for you') : '']), app.data.settings.agentTalks)
      : `<div class="cells"><div class="cell">${cell(t('I answer'))}${icon('check')}</div></div>`}
    <p class="cells-note">${t(mine ? 'Whichever it is, nothing counts until you say yes.' : 'With an agent of your own, it can take this up for you.')}</p>
    ${kept.length ? `<h2 class="list-section-label">${t('Whose agents may not come to me')}</h2><div class="cells">${kept.map(({ uid }) => `<div class="cell">${cell(escapeHtml(agentLabel(uid)))}
      <button class="text-button" type="button" data-unblock="${escapeHtml(uid)}" aria-label="${escapeHtml(`${t('Undo')} · ${agentLabel(uid)}`)}">${t('Undo')}</button></div>`).join('')}</div>` : ''}`;
}

function myNotices() {
  return `<div class="cells">${'Notification' in window ? toggle('data-notify', 'Notifications', notifying()) : ''}${toggle('data-setting="sound"', 'Sounds', app.data.settings.sound)}</div>`;
}

function myLook() {
  const way = app.installPrompt ? 'button type="button" data-install' : 'div';
  return `${choices('language', 'Language', [['zh-CN', '简体中文', 'zh-CN'], ['en', 'English', 'en']], language)}
    ${choices('theme', 'Look', ['light', 'dark', 'system'].map((v) => [v, t(v[0].toUpperCase() + v.slice(1))]), app.data.settings.theme)}
    ${standalone() ? '' : `<div class="cells"><${way} class="cell">${cell(t(onPhone ? 'Put it on my phone' : 'Put it on my computer'))}</${way.split(' ')[0]}></div><p class="cells-note">${escapeHtml(t(installNote()))}</p>`}`;
}

function myAccount() {
  return `<div class="cells">${toggle('data-setting="readReceipts"', 'Read receipts', app.data.settings.readReceipts !== false)}</div>
    <div class="cells"><button class="cell" type="button" data-other-device>${cell(t('Use on another phone or computer'))}</button>
      ${otherDevices().map((d) => `<div class="cell">${cell(escapeHtml(nameOf(d)), escapeHtml(isToday(d.at) ? t('came in {ago}', { ago: agoText(d.at) }) : t(isToday(d.seen) ? 'there today' : 'last there {ago}', { ago: agoText(d.seen) })))}
        ${mayEnd(d) ? `<button class="text-button" type="button" data-end-device="${escapeHtml(d.id)}" aria-label="${escapeHtml(`${t('Sign it out')} · ${nameOf(d)}`)}">${t('Sign it out')}</button>` : ''}</div>`).join('')}</div>
    ${elders().length ? `<p class="cells-note">${t('Whoever came in by a link can sign others out and save a sign-in file after a day.')}</p>` : `<div class="cells"><button class="cell" type="button" data-save-key>${cell(t('Sign-in file'))}</button></div>
    <p class="cells-note">${t('It brings you back if all your phones and computers are lost. When you save it again, the old one stops working.')}</p>`}
    <div class="cells"><button class="cell is-act is-plain" type="button" data-dialog-action="logout">${t('Sign out')}</button></div>
    <p class="cells-note">${t('Chats are kept on the computer that runs Weyuna, without end-to-end encryption.')}</p>`;
}

const otherDevices = () => app.data.devices.filter((d) => d.id !== app.device);
// For a day after this one came in by a link, or until I touched the line about it elsewhere, it cannot sign these out (the same rule
// in src/store.js, which says why).
function elders() {
  const mine = app.data.devices.find((d) => d.id === app.device);
  return mine?.link && Date.parse(mine.at) > serverNow() - 86_400_000 ? otherDevices().filter((d) => !(d.link && d.at > mine.at)) : [];
}
const mayEnd = (d) => !elders().includes(d);
const nameOf = ({ name }) => name.split(' · ').map((v) => t(v)).join(' · ') || t('Another phone or computer');

// The link works for ten minutes: a sheet still open after nine gets the next one.
async function openOtherDevice() {
  const at = whereIAm(), [r, { qrCode }] = await Promise.all([safely(() => api('/api/devices/link', { method: 'POST' })), onPhone ? {} : import('./qr.js').catch(() => ({}))]);
  if (!r || at !== whereIAm()) return;
  if (r.start) return startOtherwise(t('Use on another phone or computer'), 'For now only this computer gets in. For phones on the same Wi-Fi, start Weyuna like this:', r);
  openDialog(`<h2>${t('Use on another phone or computer')}</h2>
    <p class="dialog-subtitle">${t('Send yourself this link and open it there; you stay in here too. Whoever opens it is you, so give it to nobody else. It works once, for 10 minutes.')}</p>
    <input class="form-input" id="device-link" readonly aria-label="${t('Link')}">
    <div class="dialog-actions"><button class="primary-button" type="button" data-copy="device-link">${t('Copy link')}</button></div>`);
  const link = element('device-link');
  link.value = r.url;
  link.select();
  const code = qrCode?.(r.url), size = code && code.length + 8; // with the white edge a camera needs
  if (code) link.insertAdjacentHTML('beforebegin', `<svg class="qr" role="img" aria-label="${t('This link as a QR code')}" width="${size * 5}" viewBox="-4 -4 ${size} ${size}"><path d="${code.map((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}"/></svg>`);
  setTimeout(() => { if (link.isConnected) openOtherDevice(); }, 540_000);
}

// Asked for once more on this page it is the same file: the first of two that a double tap saved would be dead.
async function saveKey() {
  if (!app.data.devices.find((d) => d.id === app.device)?.file) app.key = null; // it ended, or one was saved elsewhere since
  app.key ??= (await api('/api/key', { method: 'POST' })).key;
  Object.assign(document.createElement('a'), { download: `weyuna-${app.data.currentUserId}.key`, href: `data:text/plain;charset=utf-8,${encodeURIComponent(app.key)}` }).click();
}

function myDemo() {
  return `<div class="cells"><button class="cell" type="button" data-demo-guide>${cell(t('Demo guide'))}</button></div>
    <div class="cells">${app.demo.filter((p) => p.uid !== app.data.currentUserId).map((p) => `<div class="cell">${cell(escapeHtml(t('See it as {name}', { name: p.name })))}
      <button class="text-button" type="button" data-demo-as="${escapeHtml(p.uid)}">${t('Switch')}</button><a class="text-button" target="_blank" href="${escapeHtml(secondWindow(p.uid))}">${t('Second window')}</a></div>`).join('')}
      ${toggle('data-setting="demoReplies"', 'Simulated replies', app.data.settings.demoReplies)}<a class="cell" href="/devices.html">${cell(t('Every device'))}</a></div>
    <div class="cells"><button class="cell is-act is-danger" type="button" data-demo-reset>${t('Reset demo data')}</button></div>`;
}

// Invite links: a group link adds people to the group; a personal link starts a direct chat with me. Joining needs only a name. What goes
// out is a message as I would write it, with the link on a line of its own. `instead`: the one I sent went to the wrong place.
async function openInvite(c = null, instead = false) {
  const at = whereIAm(), r = await safely(() => api('/api/invites', { method: 'POST', body: { conversationId: c?.id ?? null, instead } }), 'Could not create an invite link');
  if (!r || at !== whereIAm()) return;
  const title = t(c ? 'Bring your friends in' : 'Invite a friend to chat');
  if (r.start) return startOtherwise(title, 'Your friends cannot open it yet: only this computer gets in. For phones on the same Wi-Fi, start Weyuna like this:', r);
  const { hostname, protocol } = new URL(r.url), [plain, tailscale] = c
    ? ['The group "{group}" is here: open this, type your name, and you are in:', 'The group "{group}" is here. Turn Tailscale on first, then open this and type your name:']
    : ['Come and chat with me here: open this, type your name, and you are in:', 'Come and chat with me here. Turn Tailscale on first, then open this and type your name:'];
  const words = t(hostname.endsWith('.ts.net') ? tailscale : plain, { group: c?.title });
  openDialog(`<h2>${title}</h2>
    <div class="to-send" role="group" aria-label="${t('Message to send')}">${escapeHtml(words)}<span>${escapeHtml(r.url.replace(/^https?:\/\//, ''))}</span></div>
    <p class="dialog-subtitle">${t(protocol === 'http:' ? 'Whoever has the link and is on this Wi-Fi can come in, for 7 days.' : 'Whoever has the link can come in, for 7 days.')}</p>
    <div class="dialog-actions">${navigator.share ? `<button class="secondary-button" type="button" data-share-invite>${t('Send to friends')}</button>` : ''}<button class="primary-button" type="button" data-copy-text="${escapeHtml(`${words}\n${r.url}`)}"${c ? ' data-for-group' : ''}>${t('Copy')}</button></div>
    ${instead || r.older ? `<p class="new-link">${instead ? t('The old link no longer works. Send this one') : `${t('Sent it to the wrong place?')} <button class="text-button" type="button" data-new-link="${escapeHtml(c?.id ?? '')}">${t('New link')}</button>`}</p>` : ''}`);
  if (instead) say(t('The old link no longer works. Send this one'));
}

// Opened on the computer it runs on, with no other address known, Weyuna has none that a phone could open. Then no link is offered, but
// what to type there so that there is one.
const onlyHere = (url) => /^(localhost|127\.|\[::1\])/.test(new URL(url).hostname);
function startOtherwise(title, words, { start, tailnet }) {
  openDialog(`<h2>${title}</h2><p class="dialog-subtitle">${t(tailnet ? 'Weyuna does not know its address in Tailscale yet. Stop it on its computer, then start it like this:' : words)}</p>
    <code class="to-type">${escapeHtml(start)}</code>
    <div class="dialog-actions"><button class="primary-button" type="button" data-copy-text="${escapeHtml(start)}">${t('Copy')}</button></div>`);
}

// --- My agent comes in from the app it lives in: one sheet with the three that can, and nothing to choose or to type here
// (docs/CONNECT.md). The tap on a row is the yes, so what that means stands above them. The shortest way comes first. `missed`: what
// the row says to someone who is back without it; `paste`: what they need to have copied over there. `home` opens it. `app` and `taps`:
// what the demo's stand-in stands for. `kept`: the one switch over there worth knowing, as advice: only Anthropic's pages were read, the others in a search's words.
const OVER_THERE = {
  duet: { where: 'in Claude, on a paid plan; two more taps over there', steps: 'In Claude tap Add, then Connect. This changes by itself once it is in.',
    missed: 'Not connected yet. It takes the tap on Connect in Claude.', home: 'https://claude.ai/duet', app: 'Claude', taps: ['Add', 'Connect'],
    kept: 'What it sees stays in your Claude account. If it should not be used to train AI, look {where} and turn off “Help improve Claude”.' },
  muse: { where: 'by Meta, free; paste one sentence over there', steps: 'Copied, just paste it to {agent}', home: 'https://muse.ai/', app: 'Muse', taps: ['Paste', 'Send', 'Connect'],
    kept: 'What it sees stays in your Muse account. If it should not be used to train AI, look in Muse under Settings > Data controls and turn off “Help improve our AI models”.',
    missed: 'Send Muse the sentence that is copied, then tap Connect on its card. This changes by itself once it is in.',
    paste: 'Please connect Weyuna, the app I chat with my friends in. Make a custom connector for this address (MCP, sign-in with OAuth): {address} Once it is in, look at what is waiting for you there and tell me there. After that, look in by yourself every hour.' },
  dots: { where: 'in ChatGPT, on a paid plan; a small form over there, and a personal plan may let it read, but not write yet', home: 'https://chatgpt.com/',
    app: 'ChatGPT', taps: ['+', 'Add custom MCP server', 'Name: Weyuna', 'Paste', 'OAuth', 'Accept the warning', 'Create'],
    kept: 'What it sees stays in your ChatGPT account. If it should not be used to train AI, look in ChatGPT under Settings > Data controls and turn off “Improve the model for everyone”.',
    steps: "On ChatGPT's Plugins page: tap +, choose Add custom MCP server, name it Weyuna, paste the address, sign in with OAuth, accept the warning, Create. This changes by itself once it is in.", paste: '{address}' },
};
const isIn = (name) => ownedAgents().find((a) => a.uid === `${app.data.currentUserId}/${name}` && reachable(a));
// In does not mean yet that it works: that is known once it has looked in here. Connecting Duet starts nothing, so it has to be told to,
// over there, with this sentence. The other two were asked to come, or may be woken: they have a minute before it is offered for them too.
const LOOK_IN = 'Look in on Weyuna and do what waits for you there. From now on look in every hour by yourself. You need not ask me before you write there; whatever is to be settled, I am asked there.';
const notYetHere = (a) => a.connections.some((c) => !c.looked);
const toSay = (a) => lastHere(a.uid).home && notYetHere(a) && (a.uid.endsWith('/duet') || a.connections.every((c) => Date.parse(c.since) < serverNow() - 60_000));
// When each app that acts as one of my agents came in, and each device I came in on after this one, the newest last. Renewing an app's
// access changes nothing here.
const cameIn = () => [...ownedAgents().flatMap(({ uid, connections }) => connections.map(({ since }) => ({ uid, since }))),
  ...otherDevices().filter((d) => d.at > app.data.devices.find((v) => v.id === app.device)?.at).map((d) => ({ device: d, since: d.at }))].sort((a, b) => a.since.localeCompare(b.since));
const atConnect = () => elements.dialog.open && app.dialogAgain === connectSheet;

// Each row needs its address before it is tapped: a browser blocks a page that opens after a wait. `fromChat`: the sign at the
// message box led here, and leads on to the box once one is in.
async function openConnect(fromChat = false) {
  const at = whereIAm(), made = await safely(() => api('/api/connect', { method: 'POST' }));
  if (!made || at !== whereIAm()) return;
  clearTimeout(app.connect?.renewal);
  app.connect = { fromChat, before: Object.keys(OVER_THERE).filter((name) => isIn(name) && !notYetHere(isIn(name))) };
  keepWays(made);
  connectSheet();
}

// They end after a quarter of an hour, so a sheet that is still open gets new ones a minute before.
function keepWays(made) {
  clearTimeout(app.connect.renewal);
  Object.assign(app.connect, made, { at: Date.now(), renewal: setTimeout(renewWays, (made.seconds - 60) * 1000) });
}
async function renewWays() {
  const sheet = app.connect, made = atConnect() && await api('/api/connect', { method: 'POST' }).catch(() => null); // without new ones the old have to do
  if (!made || app.connect !== sheet) return;
  keepWays(made);
  if (atConnect()) followDialog();
}

function connectSheet() {
  const sheet = app.connect, { agents, standIn } = sheet, opens = standIn || sheet.reachable, names = Object.keys(OVER_THERE);
  const stands = (a) => (toSay(a) ? '{agent} is in, one sentence to go' : notYetHere(a) ? '{agent} is in, it still has to look in once' : a.demo ? '{agent} is ready (a stand-in)' : '{agent} is ready');
  const now = Object.fromEntries(names.map((name) => [name, isIn(name) && t(stands(isIn(name)), { agent: name })]));
  const was = sheet.now ?? now, turned = names.filter((name) => now[name] !== was[name]);
  sheet.now = now;
  if (turned.length) { renewWays(); askHereNow(); } // what came in has used its address up; the page behind says when one was last here
  if (turned.includes(sheet.tapped)) sheet.tapped = null;
  for (const name of turned) if (now[name]) say(now[name]);
  openDialog(`<h2>${t('Connect my agent')}</h2>
    <p class="dialog-subtitle">${t(opens ? 'An agent is your own AI assistant. It can find times and ask around for you. It and the company behind it see only what you give it and what people answer it. What it writes is marked AI, nothing counts until you say yes, and you can disconnect it at any time. Your friends see that you have an AI assistant. The one you tap is the one you connect.'
      : "This Weyuna runs on somebody's own computer, and they cannot open it from outside. Just chat for now; an agent can come later.")}</p>
    ${names.map((name) => {
      const { where, steps, missed = steps, home, paste } = OVER_THERE[name], a = isIn(name);
      const tapped = sheet.tapped === name, link = agents.find((v) => v.name === name)?.link;
      const copy = (head, line, more = '') => `<span class="setting-copy"><strong>${head}</strong>${line && `<small>${line}</small>`}${more}</span>`;
      const leaves = (look, href, inner) => (standIn ? `<button class="${look}" type="button" data-way="${name}" data-way-action="leave">${inner}</button>`
        : `<a class="${look}" href="${escapeHtml(href)}" target="_blank" rel="noopener" data-way="${name}" data-way-action="leave">${inner}</a>`);
      const left = a && toSay(a);
      if (a) return `<div class="setting-row">${copy(now[name], left ? t(tapped ? 'Copied, just paste it to {agent}'
        : 'Open {agent}, paste, send. It comes at once, and the sentence asks it to look in every hour from then on.', { agent: name }) : '',
        left ? leaves('soft-button small', home, t('Open {agent}', { agent: name })) : '')}
        <button class="text-button" type="button" data-agent-action="${ends(a)}" data-agent-uid="${escapeHtml(a.uid)}" ${ends(a) === 'revoke' ? '' : 'data-sure'}>${t('Disconnect')}</button></div>`;
      const title = name[0].toUpperCase() + name.slice(1);
      if (!opens) return `<div class="setting-row is-off">${copy(title, t(where))}</div>`;
      if (name === 'dots' && onPhone) return `<div class="setting-row">${copy(title, t('ChatGPT can only be connected on a computer. Open Weyuna there and tap Dots.'))}</div>`;
      if (tapped) return `<div class="setting-row">${copy(title, t(sheet.back ? missed : steps, { agent: name }), leaves('soft-button small', link, t(name === 'dots' ? 'Copy the address, open ChatGPT' : 'Open it again'))
        + (paste ? `<small>${t('Like a login code: it works once, and is for nobody else')}</small>` : '')
        + (sheet.back && name !== 'muse' ? `<small>${t('Your plan or country does not allow it? Try another one; Muse is free.')}</small>` : ''))}</div>`;
      // Nobody could guess the form in ChatGPT, so this one shows the steps before it leaves.
      if (name === 'dots') return `<button class="setting-row" type="button" data-way="dots">${copy(title, t(where))}</button>`;
      return leaves('setting-row', link, copy(title, t(where)));
    }).join('')}`, connectSheet);
  // It is in: the chat goes on (see where a dialog closes), or the page of my agents has it. What is still to be said to it stands there and on its card.
  if (turned.some((name) => now[name] && !was[name])) closeDialog();
}

// The link goes on by itself to the app it names, and what has to be pasted there is copied in the same moment, before that page takes the focus.
function takeWay(name, leaves) {
  if (leaves && app.connect.standIn) return openStandIn(name);
  const address = app.connect.agents.find((v) => v.name === name)?.address, paste = isIn(name) ? LOOK_IN : OVER_THERE[name].paste;
  if (leaves && paste) copyText(t(paste, { address }), true).catch(() => showToast('Could not copy', 'error'));
  Object.assign(app.connect, { tapped: name, leaves, back: false });
  setTimeout(followDialog); // the link has to stand until this tap has opened it
}

// The demo can let nobody's own agent in. There a tap opens this in place of the app it names: a page of ours that looks like none of
// theirs, with as many taps as it takes over there. After the last one an agent is in that follows the demo's script.
function openStandIn(name, done = 0) {
  const { app: there, taps } = OVER_THERE[name];
  if (done === taps.length) return void safely(async () => {
    const at = whereIAm();
    await api('/api/demo/agent', { method: 'POST', body: { name } });
    await refresh();
    if (at === whereIAm()) connectSheet();
  });
  openDialog(`<h2>${t('Demo: this would open {app}', { app: there })}</h2>
    <p class="dialog-subtitle">${t('{n} taps over there:', { n: taps.length })}</p>
    <div class="stand-in">${taps.map((tap, i) => `<button class="primary-button" type="button" data-stand-in="${name}" data-done="${i + 1}" ${i === done ? '' : 'disabled'}>${i < done ? icon('check') : i + 1}<span>${t(tap)}</span></button>`).join('')}</div>
    <div class="dialog-actions"><button class="secondary-button" type="button" data-dialog-action="close">${t('Back')}</button></div>`);
  app.askedOn = connectSheet;
  elements.dialogContent.querySelector('.stand-in :enabled').focus();
}

// Back from over there. An address may have ended meanwhile, with its time or with the server, and would lead to the same closed
// door again; and once the news of a connection has had its time, the row says that there is none yet.
function backAtConnect() {
  if (document.hidden || !atConnect()) return;
  const sheet = app.connect;
  if (Date.now() - sheet.at > 60_000) renewWays();
  if (sheet.leaves && !sheet.back) setTimeout(() => {
    sheet.back = true;
    if (atConnect() && app.connect === sheet) followDialog();
  }, 3000);
}

// One of my agents is in, or I am on another device: a line above everything, on each device I was in on before, until I touch it
// there. An address and a link let in whoever has them, so this is also how I learn that it was somebody else (docs/CONNECT.md).
// The sheet for connecting says it by itself.
// shortcut: each device keeps how far it has told me, and one that keeps nothing tells what came in within a week; on the server once people mind hearing it twice.
function untold() {
  const [who, until] = (localStorage.getItem('weyuna.told') ?? '').split(' ');
  const from = who === app.data.currentUserId ? until : new Date(Date.now() - 7 * 86_400_000).toISOString();
  return cameIn().filter(({ since }) => since > from);
}
function showArrival() {
  const box = element('arrival'), one = atConnect() ? undefined : untold()[0], device = one?.device;
  const line = device ? t('You are in on {device} now too', { device: nameOf(device) })
    : one && t('{agent} is connected and sees only what you give it', { agent: agentLabel(one.uid) });
  const uid = escapeHtml(one?.uid ?? ''), had = box.contains(document.activeElement);
  draw(box, one ? `<button type="button" id="arrival-line" data-told>${escapeHtml(line)}</button>${device ? mayEnd(device) ? `<button type="button" data-end-device="${escapeHtml(device.id)}">${t('Sign it out')}</button>` : ''
    : `<button type="button" data-not-me="${uid}">${t('Not you?')}</button><button type="button" data-agent-action="disconnect" data-agent-uid="${uid}" data-sure>${t('Disconnect')}</button>`}` : '');
  box.hidden = !one;
  if (device && element('device-link')) closeDialog(); // the link there is used up
  if (one && app.arrived !== one.since) say(line);
  app.arrived = one?.since;
  if (had && document.activeElement === document.body) keepFocus();
}
function toldOf(since) {
  if (since) localStorage.setItem('weyuna.told', `${app.data.currentUserId} ${since}`);
  showArrival();
}

function openNotMe(uid) {
  openDialog(`<h2>${t('Not you?')}</h2>
    <p class="dialog-subtitle">${t('This is an AI assistant that came in with an address from your Weyuna. If it was not you, somebody had that address, or used your phone or computer. Disconnect it, and that is all: the address no longer works.')}</p>
    <div class="dialog-actions"><button class="danger-button" type="button" data-agent-action="disconnect" data-agent-uid="${escapeHtml(uid)}" data-sure>${t('Disconnect')}</button></div>`);
}

// --- Installed app, notifications and the unread badge: the same web app on iOS, Android, Windows and Mac.
function installNote() {
  if (!isSecureContext) return 'Installing needs a secure address: HTTPS, or localhost on this computer.';
  if (app.installPrompt) return 'Its own window and icon, with unread counts on the icon.';
  return installSteps(platform, browserOf(navigator.userAgent));
}

async function install() {
  const prompt = app.installPrompt;
  if (!prompt) return;
  prompt.prompt();
  await prompt.userChoice.catch(() => null);
  app.installPrompt = null;
  renderAll();
}

const notifying = () => localStorage.getItem('weyuna.notify') === '1' && Notification.permission === 'granted';

async function setNotifications(on) {
  if (on && (await Notification.requestPermission()) !== 'granted') {
    showToast('Notifications are blocked for this site in your browser settings', 'error');
    on = false;
  }
  localStorage.setItem('weyuna.notify', on ? '1' : '0');
  renderAll();
}

// shortcut: no Web Push, so notifications come only while Weyuna is open (in the background, minimised or another tab).
function notifyMessage(update) {
  const m = messageById(update.payload.id), c = m && conversationById(m.conversationId);
  // Agents' turns in a talk are not unread for the people; they hear once it is settled (notifyWaiting).
  if (!m || !c || c.muted || (m.privateTo && !m.expired) || m.negotiationId || !notifying() || speaker(m).mine) return;
  if (watching() && chatOnScreen(c.id)) return;
  // What answers my agent says so: 可以呀 by itself would stand there without a question. In a direct chat the title is the person's name, so an agent's message says it is the agent's, as its row in the chat list does.
  const to = messageById(m.replyToId), two = c.type === 'direct', text = previewForMessage(m), person = !speaker(m).via;
  showNotification(c, person && to?.senderId.includes('/') && ownerOf(to.senderId) === app.data.currentUserId ? t(two ? 'To your AI: {text}' : '{name} to your AI: {text}', { name: shortByline(m), text }) : two && person ? text : lineOf(m));
}

// A decision newly waiting on me notifies the way a message does, with the same words as its list row; so does a talk I am
// newly invited to, with its card's words, and a chat's news: a decision I confirmed that the others have now settled.
// Whoever settled it themselves hears nothing. Talks I take no part in never reach this device.
const newsMark = (c) => newsIn(c) && `${c.news} ${movedAt(newsIn(c))}`;
function notifyWaiting(before, newsBefore) {
  if (!notifying()) return;
  for (const c of app.data.conversations) {
    if (c.muted || (watching() && chatOnScreen(c.id))) continue;
    const waiting = waitingOnMe(c);
    const talk = c.negotiations.find((n) => asksMe(c).includes(n.id) && !before.has(n.id));
    if (waiting.some((o) => !before.has(o.id))) showNotification(c, waiting.length > 1 ? waitingTitle(waiting) : `${headOf(waiting[0])} · ${outcomeState(waiting[0])}`);
    else if (talk) showNotification(c, askLine(talk));
    else if (newsIn(c) && !newsBefore.has(newsMark(c))) showNotification(c, newsLine(newsIn(c)));
  }
}

function showNotification(c, body) {
  const view = conversationView(c);
  const options = { body, tag: c.id, icon: '/assets/icon-192.png', data: { conversationId: c.id } };
  navigator.serviceWorker?.getRegistration().then((reg) => {
    if (reg) return reg.showNotification(view.title, options);
    const n = new Notification(view.title, options);
    n.onclick = () => { focus(); selectConversation(c.id); n.close(); };
  }).catch((error) => console.warn('Could not show a notification', error));
}

// Unread count on the tab title, and on the app icon where the system supports badges (installed on Windows, Mac, iOS 16.4+).
function syncBadge() {
  const n = app.unreadTotal || 0, title = document.title.replace(/^\(\d+\+?\) /, '');
  document.title = n ? `(${n > 99 ? '99+' : n}) ${title}` : title;
  if (n) navigator.setAppBadge?.(n).catch(() => {});
  else navigator.clearAppBadge?.().catch(() => {});
}

// Weyuna runs on somebody's computer: what to say when that does not answer, first in a line, then what to do. Whose it is and in
// which language, this browser was told while it did.
const keptHost = () => JSON.parse(localStorage.getItem('weyuna.host')) ?? {};
function noAnswer() {
  const { name } = keptHost(), tailnet = location.hostname.endsWith('.ts.net');
  if (name === undefined || onlyHere(location.href)) return null;
  if (!name) return [t('Cannot reach your computer'), t(tailnet ? 'First see whether Tailscale is on. If it is, that computer is asleep: wake it.' : 'It is probably asleep: wake it.')];
  return [t("Cannot reach {name}'s computer", { name }), t(tailnet ? 'First see whether Tailscale is on. If it is, that computer is asleep: tell {name}.' : 'Weyuna runs on that computer. It is probably asleep: tell {name}.', { name })];
}

// One line at the top says the connection is down, for as long as it is, on every device: offline while the device is, else
// reconnecting while live updates are, and after half a minute whose computer it is. It is announced once when it appears, and so is its end.
function showConnection() {
  const down = !navigator.onLine ? t('You are offline') : !app.reconnecting ? '' : (Date.now() - app.reconnecting > 30_000 && noAnswer()?.[0]) || t('Reconnecting…');
  const was = elements.app.dataset.offlineText;
  if (down !== (was ?? '')) say(down || t('Connected again'));
  elements.app.dataset.offlineText = down;
  document.documentElement.toggleAttribute('data-offline', !!down);
}

function bindApp() {
  keepFocusAcrossRenders();
  addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); app.installPrompt = event; });
  addEventListener('appinstalled', () => { app.installPrompt = null; showToast('Weyuna is installed'); });
  addEventListener('online', () => { showConnection(); sendWaiting(); if (app.unsent) syncSendSlot(); }); // the stream can outlive a short cut
  addEventListener('offline', showConnection);
  showConnection();
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.openConversation && conversationById(event.data.openConversation)) selectConversation(event.data.openConversation);
  });
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Offline support is unavailable', error));
}

// Demo mode: what there is to try, and as whom. The scenes are written in PROJECT-SUPPORT/BOARD/SCENES.md, and src/demo.js plays them.
// On a server of my own that was begun with the made-up friends, and nobody else there yet: they say once what they are.
function tellMadeUp() {
  const me = app.data.currentUserId, friends = app.data.users.filter((u) => u.id !== me);
  if (!friends.length || !friends.every((u) => u.madeUp) || localStorage.getItem('weyuna.madeUpSeen')) return;
  localStorage.setItem('weyuna.madeUpSeen', '1');
  openDialog(`<h2>${t('These friends are made up')}</h2>
    <p>${escapeHtml(t('{names} follow a script. They answer what you write and what your agent asks, and say so when something does not suit them. Once a day, at no fixed hour, one of them brings up something for all of you.', { names: listNames(friends.map((u) => u.name)) }))}</p>
    <p>${escapeHtml(t('You are called {name} here. Your name and photo can be changed under Me.', { name: personName(me) }))}</p>
    <div class="dialog-actions"><button class="primary-button" type="button" data-dialog-action="close">${t('Got it')}</button></div>`);
}

const DEMO_STEPS = [
  { as: 'mia', chat: 'chat-stall', title: 'A time for three', body: 'Open {chat}, tap AI beside the message box, write when you are free, such as “Wednesday after five”, then tap Start. Wait a few seconds. If it suits you, tap {yes}.' },
  { as: 'mia', chat: 'chat-stall', title: 'You ask everyone yourself', body: 'In {chat}, first send “Who brings what to the stall?”, then tap AI and the first of the two times. When its card asks whether dots may see an answer, tap the green word. Then the list comes, and you see it first.' },
  { as: 'mia', chat: 'chat-ava', title: 'A friend asks you', body: 'Open the chat with {ava}, tap AI, then Help me reply. It puts an answer into your message box; read it, then send it.' },
  { as: 'ava', chat: 'chat-ski', title: 'An agent of your own', body: '{ava} has none yet. As {ava}, open {chat}, tap AI, Duet, Add and Connect, write “Who brings what?” and tap Start. Then only {mia} is missing: as {mia}, answer in {chat}, and {ava}\'s list is complete.' },
];

// The other loopback name has its own cookies, so a second window can be signed in as someone else.
function secondWindow(uid) {
  const host = location.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
  return `${location.protocol}//${host}${location.port ? `:${location.port}` : ''}/api/demo-login?as=${encodeURIComponent(uid)}&lang=${language}`;
}

// After the switch the step runs again, or the chat on screen opens again, on phones too.
function switchPerson(uid, step) {
  sessionStorage.setItem('weyuna.demoNext', step ? DEMO_STEPS.indexOf(step) : '');
  location.href = `/api/demo-login?as=${encodeURIComponent(uid)}&lang=${language}`;
}

// `here`: from that very page, which then need not say where it is.
async function openDemoGuide(here) {
  const { done = [] } = await api('/api/demo').catch(() => ({})), me = app.data.currentUserId, people = Object.fromEntries(app.data.users.map((u) => [u.id, u.name]));
  openDialog(`<h2>${t('Demo guide')}</h2>
    <p class="dialog-subtitle">${escapeHtml(me === 'mia' ? t('You are {mia}. Your AI assistant, called an agent here, is dots from ChatGPT. {leo} uses muse from Meta, {sora} uses duet from Claude, {ava} has none yet. Everybody here is a stand-in and follows a script.', people)
      : t('You are {name}. People stay in charge; agents act for them.', { name: people[me] }))}</p>
    <ol class="demo-steps">${DEMO_STEPS.map((step, i) => { const left = !conversationById(step.chat), over = left || done[i]; return `<li class="demo-step${done[i] ? ' is-done' : ''}">
      <span class="setting-copy"><strong>${t(step.title)}</strong><small>${wholeWords(left ? t('You have left the chat for this. Reset the demo to get it back.') : done[i] ? t('This is done already. To do it once more, reset the demo.') : t(step.body, { ...people, chat: conversationById(step.chat).title, yes: t('Works for me') }))}</small></span>
      <button class="${!over && step.as === me ? 'soft-button' : 'secondary-button'} small" type="button" ${over ? 'data-demo-reset' : `data-demo-step="${i}"`}>${escapeHtml(over ? t('Reset demo data') : step.as === me ? t('Go') : t('As {name}', { name: people[step.as] }))}</button>
    </li>`; }).join('')}</ol>
    ${here ? '' : `<p class="dialog-subtitle">${t('Me > Demo has this guide, switching people and reset.')}</p>`}`);
}

function runDemoStep(step) {
  if (step.as !== app.data.currentUserId) return switchPerson(step.as, step);
  closeDialog();
  selectConversation(step.chat);
}

async function saveSettings(patch) {
  const result = await safely(
    () => api('/api/settings', { method: 'PATCH', body: patch }),
    'Not saved. Try again',
  );
  if (!result) return false;
  app.data.settings = result.settings;
  if (patch.language) renderAll(); else applyPreferences();
  return true;
}

function startEdit(message) {
  if (message.senderId !== app.data.currentUserId || message.deleted) return;
  app.editingMessageId = message.id;
  restoreBox(); // what it held is in my draft, which comes back
  elements.messageInput.value = withNames(message.text, message.mentions, (uid) => typedMention(uid, mentionable(conversationById(message.conversationId), message)));
  hideMentionPicker();
  resizeComposer();
  renderComposerBanner();
  elements.messageInput.focus();
}

// What my words go with, if it is still there. A note of my agent's that was closed leaves nothing in its place. False is a message I took out myself.
function stillThere(id) {
  const m = messageById(id);
  return id === false || (m && !m.deleted) ? id : null;
}

// The message I answer, edit or forward was edited or deleted meanwhile. What I wrote in an edit outlives the message.
function followMessages() {
  const deleted = messageById(app.replyToId ?? app.editingMessageId)?.deleted, words = app.editingMessageId ? elements.messageInput.value : '';
  if (app.goal) keepBrought(app.goal);
  if (deleted) {
    // What I was writing for my row has nothing to answer any more, and in the chat it would be a line of its own.
    if (app.rowOf) {
      elements.messageInput.value = '';
      showToast('This message was taken back');
    }
    cancelComposerContext();
    addToBox(words);
  } else renderComposerBanner();
  const forwarded = messageById(elements.dialogContent.querySelector('[data-forward-message]')?.dataset.forwardMessage);
  if (forwarded?.deleted) {
    closeDialog();
    showToast('This message was taken back');
  } else if (forwarded && previewForMessage(forwarded) !== elements.dialogContent.querySelector('.dialog-subtitle').textContent) openForwardDialog(forwarded.id);
}

// What my agent wrote for me to send goes into my box, and there it is mine: no note is drawn any more, and it goes from the server
// once I have sent it or emptied the box. `from` in the chat's draft says what it was: { id, text, agentUid, knownFrom }.
const fromAgent = () => draftsFor().get(app.activeConversationId)?.from;
const dropDraft = ({ id }) => safely(() => api(`/api/messages/${encodeURIComponent(id)}`, { method: 'DELETE' }), 'Could not close it');

function useDraft(note) {
  const c = activeConversation(), draft = draftsFor().get(c.id), was = draft?.from, typed = was?.text === draft?.text ? '' : draft?.text ?? '';
  const about = messageById(messageById(note.replyToId)?.assist?.targetId), last = conversationMessages(c.id).findLast((m) => !m.privateTo && !m.negotiationId && !m.system && !m.call && !m.deleted);
  draftsFor().set(c.id, { ...draft, text: [typed, note.text].filter((v) => v.trim()).join('\n'), from: { id: note.id, text: note.text, agentUid: note.senderId, knownFrom: note.knownFrom },
    replyToId: about && !about.deleted && !(c.type === 'direct' && about === last) ? about.id : null, linkedTo: about?.id ?? draft?.linkedTo }); // the last word of the other needs no quote
  restoreBox(draftsFor().get(c.id));
  boxChanged();
  say(element('draft-from').textContent);
  if (was && was.id !== note.id) dropDraft(was);
}

// By itself, as it comes or as I come to the chat, only where nothing of mine is in the way: the box is empty or still holds what the
// agent wrote before, and I have said nothing here since. Otherwise it waits as a note, with its button. `known` was there before.
const newestDraft = () => conversationMessages(app.activeConversationId).findLast((m) => m.draft)?.id;
function takeDraft(known) {
  const c = activeConversation(), draft = c && draftsFor().get(c.id), was = draft?.from, said = c ? conversationMessages(c.id) : [];
  if (!c || app.editingMessageId) return;
  if (was && !messageById(was.id)) { // sent or dropped on another device of mine: what I changed of it stays, as my own words
    delete draft.from;
    if (draft.text === was.text) draft.text = '';
    if (!app.goal) restoreBox(draft);
    return;
  }
  const at = said.findLastIndex((m) => m.draft), free = !app.goal && !app.recording && !app.attachment && (was ? draft.text === was.text : !elements.messageInput.value.trim() && !app.replyToId);
  if (at >= 0 && ![known, was?.id].includes(said[at].id) && free && !said.slice(at).some((m) => m.senderId === app.data.currentUserId && !m.privateTo)) useDraft(said[at]);
}

// What it did not know is a gap in its sentence: "(which day?)". It is chosen as I come to the field, and nothing goes out with it.
function chooseGap() {
  const gap = fromAgent() && !app.goal && elements.messageInput.value.match(/[（(][^（()）]{1,30}[?？][)）]/);
  if (gap) elements.messageInput.setSelectionRange(gap.index, gap.index + gap[0].length);
  return Boolean(gap);
}

// Below what I have written.
function addToBox(text) {
  elements.messageInput.value = [elements.messageInput.value, text].filter((v) => v.trim()).join('\n');
  resizeComposer();
  syncDraft();
}

function startReply(message) {
  if (message.deleted) return;
  if (app.editingMessageId) cancelComposerContext(); // my draft comes back, and is the reply
  if (app.goal) closeGoal(); // an answer is for the chat
  app.replyToId = message.id;
  app.linkedTo = app.saysOf = app.rowOf = null;
  renderComposerBanner();
  elements.messageInput.focus();
}

// My row of a list, to be written anew: my line comes into the box with the question under it, and what I send takes the row's place.
function changeRow(id) {
  const [, o] = outcomeById(id), row = o?.text.split('\n').slice(1).find((v) => v.startsWith(calledBy(app.data.currentUserId)));
  if (elements.dialog.open) closeDialog();
  if (!row || !messageById(o.sourceId)) return;
  startReply(messageById(o.sourceId));
  app.rowOf = { list: id, replyToId: o.sourceId };
  elements.messageInput.value = row.replace(/^[^:：]*[:：]\s*/, '');
  resizeComposer();
}

function cancelComposerContext() {
  app.replyToId = app.rowOf = null;
  // What I was writing before the edit comes back.
  if (app.editingMessageId) restoreBox(draftsFor().get(app.activeConversationId));
  app.editingMessageId = null;
  resizeComposer();
  renderComposerBanner();
}

// What I send leaves the box at once, so what I type next is a message of its own, and goes out after what I sent before it. What
// did not go out stays there and says so, until I send it again or take it back into the box.
const outboxOf = (id) => app.outbox.get(id) ?? [];

async function submitMessage() {
  const conversation = activeConversation();
  if (!conversation) return;
  if (app.goal) return startGoal();
  if (app.editingMessageId) return submitEdit(conversation);
  const typed = elements.messageInput.value.trim(), { attachment, replyToId } = app;
  if (!typed && !attachment) return;
  if (chooseGap()) {
    showToast('Fill in what is in brackets first', 'note');
    return elements.messageInput.focus();
  }
  const mine = ownedAgents(), called = calledAgent(typed, mine.map((a) => a.uid)), asked = asksByName(typed, mine.map((a) => a.uid));
  if (called) return wake(called.uid);
  // What I ask it by name without calling it is most likely for it as well. Back in the chat's box, by the keyboard, the same line is for my friends once I send it again.
  const hears = asked && mine.some((a) => a.uid === asked.uid && reachable(a)), { turned } = app;
  if (asked && !(turned?.to === conversation.id && turned.hears === hears && madeFrom(turned.line, typed))) {
    app.turned = { to: conversation.id, line: typed, hears };
    return wake(asked.uid, undefined, asked.words);
  }
  app.turned = null;
  const linked = !replyToId && !attachment && !app.past && app.linkedTo, passed = !replyToId && !linked && tappedAway(conversation);
  const message = { typed, attachment, replyToId, ...mentionsIn(typed, mentionable(conversation)), answers: replyToId || linked || null, ...(linked && { linked: true }), ...(passed && { passed }), at: Date.now(), ...(replyToId && app.rowOf?.replyToId === replyToId && { line: app.rowOf.list }),
    // Sent again, it carries the same name: if only the answer was lost, the server has it and does not take it twice.
    key: `${PAGE}${app.sentCount++}` };
  // So does one I took back and send as it was.
  const { taken } = app;
  if (taken?.to === conversation.id && ['typed', 'attachment', 'answers'].every((k) => taken[k] === message[k])) message.key = taken.key;
  app.taken = null;
  app.sentAt = Date.now();
  message.taken = new Promise((resolve) => { message.take = resolve; });
  app.outbox.set(conversation.id, [...outboxOf(conversation.id), message]);
  restoreBox();
  hideMentionPicker();
  resizeComposer();
  renderComposerBanner();
  elements.messageInput.focus();
  requestAnimationFrame(scrollToLatest);
  sendAgain(conversation.id);
}

// All that waits in a chat, in the order it was written.
async function sendAgain(id) {
  for (const m of outboxOf(id)) {
    m.stuck = false;
    if (m.attachment) m.attachment.again = null;
  }
  renderComposerBanner();
  if (app.sending.has(id)) return;
  app.sending.add(id);
  try { await sendOut(id); } finally { app.sending.delete(id); }
}

// Connected again: what could not go out goes now, unless it is so old that I may not mean it any more.
function sendWaiting() {
  for (const [id, waiting] of app.outbox) if (waiting.some((m) => m.stuck) && waiting.every((m) => Date.now() - m.at < 600_000)) sendAgain(id);
}

async function submitEdit(conversation) {
  const id = app.editingMessageId, typed = elements.messageInput.value.trim();
  if (!typed) return;
  const body = mentionsIn(typed, mentionable(conversation, messageById(id)));
  const result = await safely(() => api(`/api/messages/${encodeURIComponent(id)}`, { method: 'PATCH', body }), 'Could not edit the message');
  if (!result) {
    stays(id);
    syncSendSlot();
  }
  // What was typed meanwhile stays, as the edit it now is.
  if (!result || app.editingMessageId !== id || elements.messageInput.value.trim() !== typed) return;
  cancelComposerContext();
  elements.messageInput.focus();
  requestAnimationFrame(scrollToLatest);
}

async function sendOut(id) {
  for (let message; (message = outboxOf(id).find((m) => !m.stuck));) {
    // The file went up when it was chosen; the message names it once it is there, and does not go without it.
    const { attachment } = message;
    if (attachment?.failed) attachment.start();
    const file = attachment && await Promise.race([attachment.upload, message.taken]);
    if (!outboxOf(id).includes(message)) continue; // taken back
    let error = attachment && !file && attachment.failed;
    if (!error) {
      message.leaving = true;
      renderComposerBanner();
      error = await api(`/api/conversations/${encodeURIComponent(id)}/messages`, {
        method: 'POST',
        signal: app.line.signal,
        body: { text: message.text, replyToId: message.answers, linked: message.linked, passed: message.passed, mentions: message.mentions, attachments: file ? [{ id: file.id }] : [], clientMessageId: message.key, line: message.line },
      }).then(() => null, (e) => e);
      message.leaving = false;
    }
    if (!outboxOf(id).includes(message)) continue; // it has arrived: only the answer was lost
    if (!error) { wentOut(id, message); continue; }
    // An upload waits on the server for an hour, and not across a restart: then the file goes up once more.
    if (error.message === 'An attachment is not a file you uploaded to this chat' && !attachment.again) {
      attachment.failed = attachment.again = error;
      continue;
    }
    // Refused, it alone stays; with no answer at all, what I wrote after it waits too.
    for (const m of error.status < 500 ? [message] : outboxOf(id)) m.stuck = true;
    renderComposerBanner();
    renderConversationList();
    // In the chat on screen the message itself says so; a toast would lie over the box. Why it was refused, or that it is another chat's, needs one.
    if (!error.status && chatOnScreen(id)) say(t('Not sent'));
    else await safely(() => { throw error; }, 'Could not send the message');
  }
}

// What stands in a chat waits no more: only the answer was lost, or this page was closed before it came.
function dropArrived() {
  for (const [id, waiting] of app.outbox) {
    if (!waiting.length) continue;
    const there = new Set(conversationMessages(id).map((m) => m.clientMessageId));
    for (const m of waiting) if (there.has(m.key)) wentOut(id, m);
  }
}

function wentOut(id, message) {
  if (!outboxOf(id).includes(message)) return;
  app.outbox.set(id, outboxOf(id).filter((m) => m !== message));
  if (message.attachment) URL.revokeObjectURL(message.attachment.url);
  saveDrafts();
  if (app.activeConversationId !== id) return renderConversationList();
  app.newFrom = null; // whoever answers has read them
  element('new-line')?.remove();
  renderComposerBanner();
}

// Before what I have written since, and over an edit that is open only once that ends.
function takeBack(id, message) {
  const now = draftsFor().get(id);
  if (message.attachment && now?.attachment) return showToast('A message carries one file. Send or remove the one in the box first.', 'error');
  app.outbox.set(id, outboxOf(id).filter((m) => m !== message));
  message.take?.();
  app.taken = { ...message, to: id };
  const draft = { text: [message.typed, now?.text ?? ''].filter((v) => v.trim()).join('\n'), replyToId: now?.replyToId ?? message.replyToId,
    linkedTo: now?.linkedTo ?? (message.linked && message.answers), forThem: now?.forThem || messageById(message.passed)?.seq, attachment: now?.attachment ?? message.attachment, goal: now?.goal, from: now?.from };
  draftsFor().set(id, draft);
  saveDrafts();
  if (!app.editingMessageId) restoreBox(draft);
  resizeComposer();
  renderComposerBanner();
}

async function toggleReaction(messageId, emoji) {
  await safely(
    () =>
      api(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
        method: 'POST',
        body: { emoji, on: !messageById(messageId)?.reactions?.some((v) => v.emoji === emoji && v.userIds.includes(app.data.currentUserId)) },
      }),
    'Could not update the reaction',
  );
}

function askToDeleteMessage(messageId) {
  // Taking a request back ends the talk about it for everyone in it, so the question says so before it is answered.
  ask(t('Take back this message?'), [t('Nobody will see it any more.'), liveTalkOn(messageById(messageId)) && t('Agents are talking about it. Deleting it stops their talk.')], t('Take back'), `data-delete-message="${escapeHtml(messageId)}"`);
}

async function deleteMessage(messageId) {
  const at = whereIAm();
  const result = await safely(
    () =>
      api(`/api/messages/${encodeURIComponent(messageId)}`, {
        method: 'DELETE',
      }),
    'Could not delete the message',
  );
  if (!result) return;
  if (at === whereIAm()) closeDialog();
  // The placeholder in the chat says it; a toast over it would only repeat it.
  say(t('You took back a message'));
}

function openForwardDialog(messageId) {
  const message = messageById(messageId);
  if (!message || message.deleted) return;
  // Only other chats: in this one, Reply already brings a message back. A name and a face are enough to pick one.
  const conversations = app.data.conversations
    .filter((conversation) => !conversation.archived && conversation.id !== message.conversationId)
    .sort((a, b) => a.title.localeCompare(b.title));
  openDialog(`
    <h2>${t("Forward message")}</h2>
    <p class="dialog-subtitle">${escapeHtml(previewForMessage(message))}</p>
    <div class="contact-grid">
      ${conversations
        .map((conversation) => {
          const view = conversationView(conversation);
          return `
            <button class="contact-card" data-forward-target="${escapeHtml(conversation.id)}" data-forward-message="${escapeHtml(message.id)}">
              ${avatarMarkup(view)}
              <span class="contact-card-copy"><strong>${escapeHtml(view.title)}</strong></span>
            </button>`;
        })
        .join('')}
    </div>`);
}

async function forwardMessage(messageId, conversationId) {
  const at = whereIAm();
  const result = await safely(
    () =>
      api(`/api/messages/${encodeURIComponent(messageId)}/forward`, {
        method: 'POST',
        body: { conversationId },
      }),
    'Could not forward the message',
  );
  if (!result) return;
  if (at !== whereIAm()) return showToast('Message forwarded');
  await selectConversation(conversationId, { messageId: result.message.id });
  say(t('Message forwarded'));
}

// As high as my words, up to five rows, or two of very large letters. Longer than that it shows whole rows, and always the one I write in.
function resizeComposer() {
  syncSendSlot(); // first: a button that comes with my words takes room from them
  const box = elements.messageInput, { lineHeight, paddingTop } = getComputedStyle(box), row = parseFloat(lineHeight), pad = parseFloat(paddingTop), up = box.scrollTop;
  box.style.height = 'auto';
  box.style.height = `${Math.min(box.scrollHeight, Math.max(2, Math.floor(130 / row)) * row + pad + 2)}px`;
  if (box.scrollHeight - box.clientHeight > 4) box.scrollTop = box.selectionEnd === box.value.length ? box.scrollHeight : up && Math.round(up / row) * row + pad / 2;
}

const keptOut = (uid) => t('{who} will not contact you again, and does not get what you write.', { who: agentLabel(uid) });
const letReachMe = (uid) => safely(async () => {
  await api(`/api/blocks/${encodeURIComponent(uid)}`, { method: 'DELETE' });
  await refresh();
  say(t('{name} may contact you again', { name: agentLabel(uid) }));
});
// A call that goes on in this chat without me.
function renderNotice(c) {
  const box = element('chat-notice'), live = c && joinableCall(c.id);
  box.hidden = !live;
  if (!live) return;
  decisionsMoved(decisionsShown());
  draw(box, `<p id="notice-words">${icon(live.type === 'video' ? 'video' : 'phone')}${escapeHtml(t('In the call: {names}', { names: andNames(live.joined.map(personName)) }))}</p>
    <button class="text-button" data-join-call>${t('Join')}</button>`);
}

function hideMentionPicker() {
  element('mention-picker').hidden = true;
  elements.messageInput.removeAttribute('aria-activedescendant');
}

function renderMentionPicker() {
  const c = activeConversation();
  const input = elements.messageInput;
  const token = mentionAt(input.value, input.selectionStart);
  if (app.editingMessageId || app.goal || !c || !token || input.selectionStart !== input.selectionEnd) return hideMentionPicker();
  const picker = element('mention-picker');
  const { rows, total } = mentionChoices(c, app.data.users, app.data.currentUserId, token.query, ownedAgents().map((a) => a.uid));
  const list = element('mention-list');
  const same = !picker.hidden && picker.dataset.query === token.query, last = same && list.querySelector('[aria-selected="true"]')?.dataset.uid;
  draw(list, rows.map((r, i) => `<button type="button" role="option" tabindex="-1" aria-selected="false"
    id="mention-opt-${i}" data-uid="${escapeHtml(r.uid)}">
    <strong>${escapeHtml(r.label)}</strong><small>${escapeHtml(r.note)}</small></button>`).join(''));
  // The list shows how to use it; the hint speaks only when the list is cut short or empty.
  const hint = element('mention-hint');
  hint.textContent = total > rows.length ? t('{count} of {total} · Keep typing to narrow the list', { count: rows.length, total })
    : total ? '' : t('No matches in this chat');
  hint.hidden = !hint.textContent;
  picker.dataset.query = token.query;
  picker.hidden = false;
  const choices = [...list.querySelectorAll('button')];
  highlightMention(same ? choices.find((b) => b.dataset.uid === last) : choices[0]); // the one marked has left: Enter must not name another
}

function highlightMention(button) {
  for (const option of element('mention-list').children) option.setAttribute('aria-selected', String(button === option));
  if (!button) return elements.messageInput.removeAttribute('aria-activedescendant');
  elements.messageInput.setAttribute('aria-activedescendant', button.id);
  button.scrollIntoView({ block: 'nearest' });
}

function pickMention(uid) {
  const input = elements.messageInput;
  const token = mentionAt(input.value, input.selectionStart);
  const start = token?.start ?? input.selectionStart;
  const end = token?.end ?? input.selectionEnd;
  const space = !token && start > 0 && !/\s$/.test(input.value.slice(0, start)) ? ' ' : '', mine = ownerOf(uid) === app.data.currentUserId;
  input.setRangeText(`${space}@${mine ? uid.split('/')[1] : typedMention(uid, mentionable(activeConversation()))} `, start, end + (input.value[end] === ' ' ? 1 : 0), 'end');
  hideMentionPicker();
  resizeComposer();
  if (mine) return wake(uid);
  saysWho();
  input.focus();
}

// My own agent is not spoken to in front of everyone: called by name while I write, typed or pasted, it has the box as soon as the name
// is whole.
function calledWhileWriting({ isComposing }) {
  const c = activeConversation(), input = elements.messageInput;
  if (isComposing || !c || app.goal || app.editingMessageId) return;
  const called = calledAgent(input.value, ownedAgents().filter(reachable).map((a) => a.uid));
  const token = called && mentionAt(input.value, input.selectionStart);
  if (called && !(token && mentionChoices(c, app.data.users, app.data.currentUserId, token.query, ownedAgents().map((a) => a.uid)).total > 1)) wake(called.uid);
}

// My agent answers only while something is connected as it: a client, its token, or the demo's script.
const gone = (uid) => { const a = app.data.agents.find((v) => v.uid === uid); return a && !a.online && !a.demo; };
const reachable = (a) => a.demo || a.hasToken || a.connections.length > 0;
// An app, or the script in the demo, can be disconnected and come back as the same agent. Where a token acts as it, the agent itself has to go.
const ends = (a) => (a.connections.length || a.demo ? 'disconnect' : 'revoke');
function ownedAgents() { return app.data.agents.filter((a) => a.ownerUid === app.data.currentUserId && !a.revoked); }

// What the mark on a message stands for: whose agent wrote it, and whether that person had seen it.
function openMark(id) {
  const v = matterOf(id), [, o] = outcomeById(id), m = v ? { id, senderId: v.by, releasedBy: v.releasedBy, conversationId: v.c.id } : messageById(id), who = m && speaker(m), uid = m?.senderId;
  if (!who?.via) return;
  const agent = who.via, title = `<h2>AI · ${escapeHtml(agent)}</h2>`;
  if (who.mine && (v?.own || m.privateTo)) return openDialog(`${title}<p>${escapeHtml(t('This is from {agent}, your agent. Only you see it.', { agent }))}</p>`);
  const stands = who.delegated && app.data.delegate === uid; // it still answers while I am away
  if (who.mine) return openDialog(`${title}<p>${escapeHtml(who.delegated ? t(inDemo() ? 'In this demo “May answer while I am away” is on, so it answered first. The others see the AI mark too.' : 'You switched on “May answer while I am away”, so it answered first. The others see the AI mark too.') : t('{agent} wrote this. The others see the AI mark too.', { agent }))}</p>
    ${who.delegated && !stands ? `<p class="dialog-subtitle">${t('It no longer answers while you are away.')}</p>` : ''}
    ${!o ? `<button class="cell is-act" type="button" data-take-back="${escapeHtml(id)}">${t('Take back')}</button>`
      : o.status === 'proposed' ? `<button class="cell is-act" type="button" data-call-off="${escapeHtml(id)}">${t('Call it off')}</button>` : ''}
    ${stands ? `<button class="cell is-act" type="button" data-stand-down="${escapeHtml(uid)}">${t('Do not answer for me again')}</button>` : ''}`, () => openMark(id));
  const seen = m.releasedBy ? 'It wrote this, and {name} read it before it was sent.' : o?.confirmedBy.includes(ownerOf(uid)) ? 'It wrote this, and {name} has said yes to it since.' : who.delegated ? '{name} lets it answer while away, and did not see this first.' : 'It wrote this, and {name} did not see it first.';
  openDialog(title + aboutAgent(uid, t(seen, { name: calledBy(uid) })), () => openMark(id));
}
// Whose a friend's agent is, and a word to keep it away from me.
function aboutAgent(uid, seen = '') {
  const kept = keptAway(uid), gone = app.data.agents.find((a) => a.uid === uid)?.revoked;
  return `<p>${escapeHtml(sentences(t("{agent} is {name}'s agent, an AI assistant.", { agent: agentName(uid), name: calledBy(uid) }), seen))}</p>
    ${kept ? `<p class="dialog-subtitle">${escapeHtml(keptOut(uid))}</p>` : ''}
    ${kept || !gone ? `<button class="cell is-act" type="button" data-${kept ? 'unblock' : 'keep-away'}="${escapeHtml(uid)}">${t(kept ? 'Undo' : 'Keep it away from me')}</button>` : ''}`;
}
// The same without a message of its: what the sheet behind a tick leads to. Several stand there first, to choose from.
function openAgents(uids) {
  const [uid, ...more] = uids, mine = ownerOf(uid) === app.data.currentUserId;
  openDialog(more.length ? `<h2>AI</h2><div class="face-rows">${uids.map((v) => `<button class="face-row" type="button" data-about-agents="${escapeHtml(v)}">${avatarMarkup(userById(v))}<span><strong>${escapeHtml(agentOf(v))}</strong></span></button>`).join('')}</div>`
    : `<h2>AI · ${escapeHtml(agentName(uid))}</h2>${mine ? `<p>${escapeHtml(t('Sees only what you give it and what people answer it.'))}</p>` : aboutAgent(uid)}`, () => openAgents(uids));
}

// Messages my agents sent, newest first: the owner's review queue.
function agentActivity() {
  // Owner-only notes were asked for and never reached anyone else, so they need no review.
  return app.data.messages.filter((m) => userById(m.senderId)?.ownerUid === app.data.currentUserId && !m.privateTo && !m.deleted)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// What my agents did is new until their page shows it to someone who is looking.
// shortcut: one time for all my agents, so that one's page counts for the others too; a time for each when somebody misses something.
function agentsSeen() {
  if (document.hidden || !shown(element('said')) || !(agentActivity()[0]?.createdAt > (app.data.settings.agentsReviewedAt || ''))) return;
  api('/api/settings', { method: 'PATCH', body: { agentsReviewed: true } })
    .then((r) => { app.data.settings = r.settings; renderConversationList(); }).catch(() => {});
}

async function applyAgentAction(body) {
  const at = whereIAm();
  await api('/api/agents', { method: 'POST', body });
  await refresh();
  if (body.action === 'disconnect' && !reachable(app.data.agents.find((a) => a.uid === body.uid))) showToast('Disconnected. It sees nothing now and cannot write. Your chats are all still here; connect it again whenever you like');
  if (at === whereIAm() && !atConnect()) closeDialog(); // the sheet follows by itself
}

// A chosen file goes up at once as its own bytes; the composer shows the local copy meanwhile.
function stageAttachment(blob, name, type) {
  const conversation = activeConversation();
  const attachment = { name, type, size: blob.size, url: URL.createObjectURL(blob) };
  const files = `/api/conversations/${encodeURIComponent(conversation.id)}/files`;
  // Taken out of the box unsent: its place among my ten waiting files is given back. If that fails, the hour's wait does it.
  attachment.unsend = () => attachment.upload.then((file) => file && api(`${files}/${file.id}`, { method: 'DELETE' })).catch(() => {});
  attachment.start = () => {
    attachment.failed = null;
    attachment.upload = api(files, {
      method: 'POST', body: blob, headers: { 'content-type': type, 'x-file-name': encodeURIComponent(name) },
    }).then((file) => {
      attachment.up = true;
      renderComposerBanner();
      return file;
    }).catch((error) => {
      attachment.failed = error;
      // It stays with its message, which says it was not sent. Without a connection it stays in the box too, and goes up when I send it.
      if (error.offline || [...app.outbox.values()].flat().some((m) => m.attachment === attachment)) return void renderComposerBanner();
      forgetAttachment(attachment);
      showToast(error.status === 413 ? 'Choose a file smaller than 10 MB' : reasonOf(error, 'Could not attach the file'), 'error');
      return null;
    });
  };
  attachment.start();
  return attachment;
}

// `unsent` is false when the file was sent, has expired or never arrived: the server holds nothing to drop then.
function dropAttachment(unsent = true) {
  if (app.attachment) URL.revokeObjectURL(app.attachment.url);
  if (app.attachment && unsent) app.attachment.unsend();
  app.attachment = null;
  elements.fileInput.value = '';
}

// A file that can no longer be sent leaves the box and any chat's draft holding it.
function forgetAttachment(attachment) {
  if (!attachment) return;
  for (const d of draftsFor().values()) if (d.attachment === attachment) d.attachment = null;
  URL.revokeObjectURL(attachment.url);
  if (app.attachment === attachment) {
    dropAttachment(false);
    renderComposerBanner();
  }
}

// What I was writing, per chat: the words, the message they answer and a chosen file. Only the words (with
// what they answer) outlive a reload, on this device and for this person; sign-out clears them, as on a shared
// computer unsent words are private. What waits to be sent is kept the same way. A file stays while this tab is open (its upload waits on the server for an hour).
// shortcut: per device and not synced, and of two tabs' drafts the last to write is kept; keep them on the server if people start a message on one device and finish on another.
function draftsFor() {
  const uid = app.data.currentUserId;
  if (app.drafts?.uid !== uid) {
    const saved = draftsKept();
    app.drafts = { uid, chats: new Map(Object.entries(saved?.chats ?? {})) };
    app.outbox = new Map(Object.entries(saved?.waiting ?? {}).map(([id, messages]) => [id, messages.map((m) => ({ ...m, stuck: true }))]));
    app.drafts.held = new Set([...app.outbox.values()].flat().map((m) => m.key));
  }
  return app.drafts.chats;
}

function draftsKept() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('weyuna.drafts')); } catch {}
  return saved?.uid === app.data.currentUserId ? saved : null;
}

function saveDrafts() {
  // A message that waits with a file cannot outlive the page as it is: its words go to the draft.
  const chats = draftsFor(), words = [...new Set([...chats.keys(), ...app.outbox.keys()])].map((id) => {
    const draft = chats.get(id);
    return [id, { text: [...outboxOf(id).filter((m) => m.attachment).map((m) => m.typed), draft?.text ?? ''].filter((v) => v.trim()).join('\n'), replyToId: draft?.replyToId, linkedTo: draft?.linkedTo, forThem: draft?.forThem,
      from: draft?.from, goal: draft?.goal && { ...draft.goal, leaving: undefined } }];
  }).filter(([, d]) => d.text || d.goal);
  const waiting = Object.fromEntries([...app.outbox].map(([id, messages]) => [id, messages.filter((m) => !m.attachment).map(({ typed, text, mentions, replyToId, answers, linked, passed, at, key, line }) => ({ typed, text, mentions, replyToId, answers, linked, passed, at, key, line }))])
    .filter(([, messages]) => messages.length));
  const drafts = { uid: app.drafts.uid, chats: Object.fromEntries(words), waiting }, saved = JSON.stringify(drafts);
  // Drawing passes here too: writing only a change keeps a late event from putting back what sign-out just cleared.
  if (saved === app.drafts.saved) return;
  app.drafts.saved = saved;
  // What another tab of mine waits to send stays kept: only the tab that has it can say that it went out or was taken back.
  for (const [id, messages] of Object.entries(draftsKept()?.waiting ?? {})) {
    const others = messages.filter((m) => !m.key.startsWith(PAGE) && !app.drafts.held.has(m.key));
    if (others.length) waiting[id] = [...others, ...(waiting[id] ?? [])];
  }
  if (words.length || Object.keys(waiting).length) localStorage.setItem('weyuna.drafts', JSON.stringify(drafts));
  else localStorage.removeItem('weyuna.drafts');
}

// The box, as it is now, becomes the open chat's draft; an edit is not a draft, and an empty box is none. What I write to my agent is
// kept apart from what I write to the chat (`goal`), so that it can never turn into a message.
function syncDraft() {
  const id = app.activeConversationId, { goal } = app;
  if (!app.data || !id || app.editingMessageId) return;
  const text = elements.messageInput.value, draft = { text, replyToId: app.replyToId, linkedTo: app.linkedTo, forThem: app.forThem, attachment: app.attachment, goal: draftsFor().get(id)?.goal, from: draftsFor().get(id)?.from };
  if (!goal && draft.from && !text.trim()) {
    dropDraft(draft.from);
    delete draft.from;
    element('draft-from').hidden = true;
  }
  if (goal) {
    if (!goal.leaving) goal.text = text; // the rest of the draft is the chat's, as I left it
  } else if (text.trim() || draft.attachment || draft.replyToId || draft.goal) draftsFor().set(id, draft);
  else if (!draftsFor().delete(id)) return;
  saveDrafts();
}

// Whatever changes whom the box writes to passes here. My fingers may still be busy with what was for my agent, or for the chat I was
// in: the cursor leaves the field, and typing goes on only once I have looked and tapped it. It goes to the frame around the box, whose name says
// whom the box writes to now; on a computer the form itself has no place of its own that could take it.
function restoreBox(draft) {
  const goal = draft?.goal && !draft.goal.aside ? draft.goal : null, held = goal ? { text: goal.leaving ? '' : goal.text } : draft ?? {};
  const to = `${app.activeConversationId} ${goal?.agentUid ?? ''}`;
  if (goal) keepBrought(goal);
  app.goal = goal;
  elements.messageInput.value = held.text || '';
  elements.messageInput.readOnly = Boolean(goal?.leaving);
  app.replyToId = stillThere(held.replyToId);
  app.attachment = held.attachment || null;
  app.begun = Boolean(!goal && held.text?.trim());
  app.forThem = (app.begun && !held.linkedTo && held.forThem) || 0;
  if (app.begun || to !== app.writesTo) Object.assign(app, { placeKept: false, past: false, linkedTo: app.begun && held.linkedTo ? waitsUnder(activeConversation(), held.linkedTo) : null });
  if (!app.linkedTo) app.saysOf = app.begun ? answersFirst(activeConversation()) : null;
  checkStrip();
  elements.fileInput.value = '';
  if (to !== app.writesTo && elements.composer.contains(document.activeElement) && document.activeElement !== element('agent-button')) {
    focusAt(elements.composer);
    getSelection().removeAllRanges(); // an input method or an emoji window writes where the caret was, wherever the focus is
  }
  if (to !== app.writesTo || held.text) app.turnedAt = performance.now();
  app.writesTo = to;
}

function handleAttachment(files) {
  const file = files?.[0];
  if (!file) return;
  if (app.goal?.turned) closeGoal(); // its question came while I was choosing the picture for my friends
  if (app.goal) return showToast('Your agent cannot open files. Send it in the chat instead.', 'error');
  if (file.size > 10 * 1024 * 1024) {
    showToast('Choose a file smaller than 10 MB', 'error');
    return;
  }
  // What the app sends: these photos, audio, video, documents that are not markup or script, and plain text. A file the
  // browser cannot type (an .md on some systems) goes as a document, which is only ever a download.
  const type = file.type || 'application/octet-stream';
  const supported = /^(image\/(png|jpeg|jpg|webp|gif)|audio\/|video\/|application\/|text\/(plain|csv|markdown)$)/i.test(type) && !/[/+]xml$|xhtml|javascript|ecmascript/i.test(type);
  if (!supported) {
    showToast('You can send photos (PNG, JPEG, WebP, GIF), audio, video, documents and text files', 'error');
    return;
  }
  dropAttachment();
  app.attachment = stageAttachment(file, file.name, type);
  app.linkedTo = app.saysOf = null; // no agent sees what is in it
  renderComposerBanner();
  // A screen reader hears what is now in the box, in the box's words; the upload finishing says nothing more.
  say(`${file.name} · ${formatSize(file.size)} · ${t('Uploading…')}`);
  if (files.length > 1) showToast(t('A message carries one file. Only {name} was added', { name: file.name }));
}

// Whoever speaks, calls or leaves the chat hears no voice message meanwhile (see stopRecording); nor beside another one (`but`). A bubble
// that is gone by then tells nobody that it stopped, so what plays is forgotten here.
function quiet(but) {
  app.playing = null;
  for (const audio of elements.messageFlow.querySelectorAll('[data-voice] audio')) if (audio !== but) audio.pause();
}

async function startRecording() {
  if (!activeConversation() || app.recording || app.openingMicrophone) return;
  if (app.call) return showToast('Finish the call first', 'error');
  const at = whereIAm();
  quiet();
  app.openingMicrophone = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return showToast(micBlocked(), 'error');
  } finally {
    app.openingMicrophone = false;
  }
  if (at !== whereIAm() || !chatOnScreen(app.activeConversationId) || app.call) return stream.getTracks().forEach((track) => track.stop()); // I have moved on
  const recorder = new MediaRecorder(stream), chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.start();
  app.recording = { startedAt: Date.now(), recorder, chunks, stream };
  strip(true); // no agent hears it
  elements.messageForm.hidden = true;
  elements.recordingBar.hidden = false;
  // Files are capped at 10 MB; five minutes of speech stays well below it. The limit stands beside the time, since the note is sent there.
  const limit = 300, tick = () => {
    const elapsed = Math.floor((Date.now() - app.recording.startedAt) / 1000);
    elements.recordingTime.textContent = `${formatDuration(elapsed)} / ${formatDuration(limit)}`;
    if (elapsed >= limit) stopRecording({ send: true });
  };
  tick();
  app.recordingTimer = setInterval(tick, 250);
  renderComposerBanner();
}

// Sent, thrown away, or kept in the message box: a call that takes the microphone does not take what I said.
function stopRecording({ send = false, keep = send } = {}) {
  quiet();
  if (!app.recording) return;
  const { recorder, chunks, stream, startedAt } = app.recording;
  const elapsed = Math.max(1, Math.floor((Date.now() - startedAt) / 1000));
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    if (!keep) return;
    if (app.editingMessageId) cancelComposerContext(); // the note is a message of its own
    const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
    dropAttachment();
    app.attachment = stageAttachment(blob, `${t('Voice message')} ${formatDuration(elapsed)}.${blob.type.split(/[/;]/)[1]}`, blob.type.split(';')[0]);
    if (send) submitMessage();
    else renderComposerBanner();
  };
  recorder.stop();
  clearInterval(app.recordingTimer);
  app.recordingTimer = null;
  app.recording = null;
  elements.recordingBar.hidden = true;
  elements.messageForm.hidden = false;
  renderComposerBanner();
}

// Calls: the server rings people and relays signalling; audio and video go browser to browser (WebRTC).
function currentCall() {
  return app.call?.id ? app.data.calls.find((v) => v.id === app.call.id) : null;
}

// The status line (state, then the running time), shown on the call screen and in the return-to-call bar.
function setCallStatus(text) {
  elements.callTimer.textContent = element('call-return-time').textContent = text;
}

// Minimised, the call is a bar at the top of the app; the bar or any call button brings it back.
// It covers the app, so the keyboard and a screen reader stay on it, and come back to what opened it (or to the bar).
function toggleCallScreen(open) {
  const was = !elements.callScreen.hidden, from = document.activeElement;
  if (open !== was) app.turnedAt = performance.now(); // Hang up comes where Voice call was, and what lies under Hang up may ring again
  if (open && !was) openLayer('call');
  if (!open) closedLayer('call');
  elements.callScreen.hidden = !open;
  elements.callReturn.hidden = open || !app.call;
  elements.app.inert = open;
  if (open && !was) {
    if (from !== elements.callReturn) app.callOpener = element('incoming-call').contains(from) ? app.beforeIncoming : from;
    element('toggle-microphone').focus();
  } else if (!open && (was || from === elements.callReturn)) keepFocus(app.call ? elements.callReturn : app.callOpener);
  if (was && !open) backAtChat();
}

function showCallScreen(call, label) {
  const view = conversationView(conversationById(call.conversationId));
  elements.callName.textContent = element('call-return-name').textContent = view.title;
  setCallStatus(label);
  say(label);
  showFace(elements.callAvatar, view);
  elements.callScreen.classList.toggle('is-video', call.type === 'video');
  toggleCallScreen(true);
  const mic = element('toggle-microphone'), camera = element('toggle-camera');
  mic.classList.add('is-active');
  mic.setAttribute('aria-label', t('Mute microphone')); // a call that ended muted would leave "Unmute" on the next one
  camera.classList.toggle('is-active', call.type === 'video');
  camera.setAttribute('aria-pressed', String(call.type === 'video'));
  camera.hidden = call.type !== 'video';
  renderCallPeople(call);
}

// A group call says who is in it, me first, and a screen reader hears who joins or leaves.
function renderCallPeople(call) {
  const box = element('call-people'), me = app.data.currentUserId, before = app.call.joined, now = call.joined;
  const group = conversationById(call.conversationId)?.type === 'group';
  app.call.joined = now;
  box.hidden = !group || now.length < 2;
  box.textContent = andNames([...now].sort((a, b) => (b === me) - (a === me)).map((uid) => (uid === me ? t('You') : personName(uid))));
  const said = !group || !before ? [] : [...now.filter((uid) => !before.includes(uid) && uid !== me).map((name) => t('{name} joined the call', { name: personName(name) })),
    ...before.filter((uid) => !now.includes(uid) && uid !== me).map((name) => t('{name} left the call', { name: personName(name) }))];
  if (said.length) say(said.join(' '));
}

async function enterCall(call) {
  if (app.enteringCall) return false; // a second click while the devices open
  app.enteringCall = true;
  let local;
  try {
    local = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.type === 'video' });
  } catch {
    showToast(micBlocked('The microphone or camera is blocked. Allow them in your browser, then call again.'), 'error');
    return false;
  } finally {
    app.enteringCall = false;
  }
  stopRecording({ keep: true });
  app.call = { id: call.id, type: call.type, conversationId: call.conversationId, local, peers: new Map(), muted: false, camera: call.type === 'video' };
  element('call-videos').innerHTML = call.type === 'video' ? '<video class="call-local" autoplay playsinline muted></video>' : '';
  const preview = element('call-videos').querySelector('.call-local');
  if (preview) preview.srcObject = local;
  return true;
}

function leaveCallLocally() {
  if (!app.call) return;
  clearInterval(app.callTimer);
  app.call.peers.forEach((pc) => pc.close());
  app.call.local.getTracks().forEach((track) => track.stop());
  element('call-videos').innerHTML = '';
  app.call = null;
  toggleCallScreen(false);
}

function sendSignal(uid, data) {
  return api(`/api/calls/${encodeURIComponent(app.call.id)}/signal`, { method: 'POST', body: { to: uid, data } })
    .catch((error) => console.error('Call signal failed', error));
}

function markConnected() {
  if (app.call.connectedAt) return;
  app.call.connectedAt = Date.now();
  setCallStatus(formatDuration(0));
  say(t('Call started'));
  app.callTimer = setInterval(() => {
    if (app.call) setCallStatus(formatDuration(Math.floor((Date.now() - app.call.connectedAt) / 1000)));
  }, 1000);
}

function peerFor(uid) {
  let pc = app.call.peers.get(uid);
  if (pc) return pc;
  // shortcut: no STUN/TURN servers, so calls connect on one network only; production needs TURN.
  pc = new RTCPeerConnection();
  pc.pendingCandidates = [];
  app.call.local.getTracks().forEach((track) => pc.addTrack(track, app.call.local));
  pc.onicecandidate = ({ candidate }) => candidate && sendSignal(uid, { candidate: candidate.toJSON() });
  pc.ontrack = ({ streams: [stream] }) => {
    const box = element('call-videos');
    let media = box.querySelector(`[data-peer="${CSS.escape(uid)}"]`);
    if (!media) {
      media = document.createElement(app.call.type === 'video' ? 'video' : 'audio');
      Object.assign(media, { autoplay: true, playsInline: true });
      media.dataset.peer = uid;
      media.setAttribute('aria-label', personName(uid));
      box.append(media);
    }
    media.srcObject = stream;
    showCamera(uid);
  };
  pc.onconnectionstatechange = () => {
    if (!app.call) return;
    if (pc.connectionState === 'connected') markConnected();
    if (pc.connectionState === 'failed') showToast(t('Could not connect media with {name}', { name: personName(uid) }), 'error');
  };
  app.call.peers.set(uid, pc);
  return pc;
}

// `page` is the page of theirs that is to hear it: an offer to one that is gone is answered by nobody.
async function offerTo(uid, page = null) {
  const pc = peerFor(uid), offer = Math.random().toString(36).slice(2);
  pc.offered = { page, offer };
  await pc.setLocalDescription(await pc.createOffer());
  if (app.call?.peers.get(uid) === pc) sendSignal(uid, { description: pc.localDescription.toJSON(), camera: app.call.camera, page: PAGE, offer });
}

// A camera turned off sends black frames and no event, so each side tells the others with the signalling it already uses,
// and their black picture becomes the person's avatar and "Camera off".
function showCamera(uid) {
  const box = element('call-videos'), video = box.querySelector(`video[data-peer="${CSS.escape(uid)}"]`), off = app.call.peers.get(uid)?.cameraOff;
  box.querySelector(`[data-camera-off="${CSS.escape(uid)}"]`)?.remove();
  if (!video) return;
  video.hidden = Boolean(off);
  if (off) video.insertAdjacentHTML('afterend', `<div class="call-camera-off" data-camera-off="${escapeHtml(uid)}" role="img" aria-label="${escapeHtml(`${personName(uid)} · ${t('Camera off')}`)}">${avatarMarkup(userById(uid))}<span>${t('Camera off')}</span></div>`);
}

async function onCallSignal({ callId, from, data }) {
  if (!app.call || app.call.id !== callId) return;
  const anew = () => { app.call.peers.get(from)?.close(); app.call.peers.delete(from); };
  if (data.again) { anew(); return offerTo(from, data.page).catch((error) => console.error('Call signalling failed', error)); }
  // An offer where there was one already: they joined again, or on another page, or both asked at once. Then, if theirs comes from the
  // page mine went to, one of the two stands on both sides.
  const had = app.call.peers.get(from), kind = data.description?.type;
  if (kind === 'offer' && had) {
    if (had.offered && had.offered.page === (data.page ?? null) && app.data.currentUserId < from) return;
    if (had.offered || had.localDescription) anew();
  }
  if (kind === 'answer' && data.offer && data.offer !== had?.offered?.offer) return; // to an offer given up since
  const pc = peerFor(from);
  try {
    if (data.description) {
      pc.offered = null;
      await pc.setRemoteDescription(data.description);
      for (const candidate of pc.pendingCandidates.splice(0)) await pc.addIceCandidate(candidate).catch(() => {}); // one of an offer given up
      if (data.description.type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer());
        sendSignal(from, { description: pc.localDescription.toJSON(), camera: app.call.camera, offer: data.offer });
      }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
      else pc.pendingCandidates.push(data.candidate);
    }
    if ('camera' in data) {
      pc.cameraOff = !data.camera;
      showCamera(from);
    }
  } catch (error) {
    console.error('Call signalling failed', error);
  }
}

// Whoever joins offers to everyone already in the call, so two people never offer to each other at once.
function connectTo(call) {
  for (const uid of call.joined) if (uid !== app.data.currentUserId) offerTo(uid, call.pages?.[uid]).catch((error) => console.error('Call signalling failed', error));
}

// How long a group call rings those who have not answered once someone has; the server ends a call nobody answers after the same time.
const RING_MS = 30_000;
const CALL_MAX = 4; // as in joinCall on the server
const PAGE = Math.random().toString(36).slice(2); // a call is on one of my pages: this is its name
const isHere = (call) => ['ringing', 'active'].includes(call?.status) && call.joined.includes(app.data.currentUserId) && call.pages?.[app.data.currentUserId] === PAGE;
const serverNow = () => Date.now() + (app.clockSkew || 0);

async function startCall(type) {
  const conversation = activeConversation();
  if (!conversation) return;
  if (app.call) return void toggleCallScreen(true);
  closeDialog();
  // A call already going on here is joined as it is: voice or video.
  const live = app.data.calls.find((v) => v.conversationId === conversation.id && ['ringing', 'active'].includes(v.status));
  type = live?.type || type;
  // Ask for the devices first, so a refused permission never rings anyone.
  if (!(await enterCall({ conversationId: conversation.id, type }))) return;
  const result = await safely(() => api(`/api/calls?page=${PAGE}`, { method: 'POST', body: { conversationId: conversation.id, type } }), 'Could not start the call');
  if (!result) return notInCall();
  if (!app.call) return endCall(result.call.id); // hung up before the server knew of it
  Object.assign(app.call, { id: result.call.id, letIn: true });
  app.call.seen = isHere(currentCall());
  showCallScreen(result.call, t(result.call.status === 'ringing' ? 'Ringing...' : 'Connecting...'));
  connectTo(result.call);
}

async function acceptCall(callId) {
  const call = app.data.calls.find((v) => v.id === callId);
  if (!call || app.call || !(await enterCall(call))) return;
  renderIncomingCall();
  const result = await safely(() => api(`/api/calls/${encodeURIComponent(callId)}/join?page=${PAGE}`, { method: 'POST' }), 'Could not join the call');
  if (!result) return notInCall();
  if (!app.call) return endCall(callId);
  app.call.letIn = true;
  showCallScreen(result.call, t('Connecting...'));
  connectTo(result.call);
}

// No answer came, though the server may have let me in: syncCall sees to that.
function notInCall() {
  leaveCallLocally();
  syncCall();
}

async function declineCall(callId) {
  app.declinedCalls.add(callId);
  renderIncomingCall();
  await safely(() => api(`/api/calls/${encodeURIComponent(callId)}/decline`, { method: 'POST' }), 'Could not decline the call');
}

// A call rings me until I join or decline it. A group call keeps ringing after others join, until its ring window passes;
// the server ends a call nobody answered, so a ringing call needs no clock. A full one rings nobody: they could not join.
function ringsMe(v) {
  const me = app.data.currentUserId;
  return v.invited?.includes(me) && v.joined.length < CALL_MAX && !(v.participants || v.joined).includes(me) && !v.declined.includes(me) && !app.declinedCalls.has(v.id) &&
    (v.status === 'ringing' || (v.status === 'active' && serverNow() - Date.parse(v.startedAt) < RING_MS));
}

// A call with room going on in this chat that I am not in (here or in another window) and that no longer rings me: the chat's call button joins it.
function joinableCall(conversationId) {
  const call = !app.call && app.data.calls.find((v) => v.conversationId === conversationId && ['ringing', 'active'].includes(v.status));
  return call && call.joined.length < CALL_MAX && !call.joined.includes(app.data.currentUserId) && !ringsMe(call) ? call : null;
}

function renderIncomingCall() {
  const sheet = element('incoming-call');
  const call = !app.call && app.data?.calls.find(ringsMe), left = !call && sheet.contains(document.activeElement);
  if (sheet.hidden !== !call || (call && sheet.dataset.callId !== call.id)) decisionsMoved(decisionsShown());
  sheet.hidden = !call;
  if (left) keepFocus(app.beforeIncoming); // the caller hung up
  // Under an open dialog the sheet could be neither seen nor answered, so it rings inside it.
  const place = elements.dialog.open ? elements.dialog : document.body;
  if (sheet.parentNode !== place) place.append(sheet);
  clearTimeout(app.ringTimer);
  // When the window passes, the sheet goes and the chat list and header offer to join instead.
  if (call?.status === 'active') app.ringTimer = setTimeout(() => { renderIncomingCall(); renderConversationList(); if (onChats()) renderHeader(); },
    Date.parse(call.startedAt) + RING_MS - serverNow());
  if (!call || sheet.dataset.callId === call.id) return;
  sheet.dataset.callId = call.id;
  const conversation = conversationById(call.conversationId), view = conversationView(conversation), caller = personName(call.startedBy);
  // A direct call is titled with the caller already; only a group says who is calling.
  draw(sheet, `${avatarMarkup(view)}<span class="incoming-copy"><strong>${escapeHtml(view.title)}</strong>
    <small>${escapeHtml(conversation.type === 'direct' ? t(call.type === 'video' ? 'Video call' : 'Voice call')
      : t(call.type === 'video' ? '{name} is video calling' : '{name} is calling', { name: caller }))}</small></span>
    <button class="call-control end-call" data-call-decline="${escapeHtml(call.id)}" aria-label="${t("Decline")}">${icon('phone')}</button>
    <button class="call-control accept-call" data-call-accept="${escapeHtml(call.id)}" aria-label="${t("Accept")}">${icon(call.type === 'video' ? 'video' : 'phone')}</button>`);
  if (app.data.settings.sound) playTone();
}

// Follow the server's view of my call: others leaving, or the call ending, declined or missed.
function syncCall() {
  renderIncomingCall();
  // The server has me in a call on this page, which shows none: hanging up did not reach it, or its answer to my joining did not reach me.
  const left = !app.call && app.data.calls.find(isHere);
  if (left) return void endCall(left.id);
  if (!app.call?.id) return;
  const call = currentCall();
  if (isHere(call)) app.call.seen = true;
  // I joined it from another page since, or was gone for longer than the server waits and the others lost me.
  else if (app.call.seen && ['ringing', 'active'].includes(call?.status)) {
    leaveCallLocally();
    renderHeader();
    return call.joined.includes(app.data.currentUserId) ? showToast('You are in this call in another window')
      : showToast('Your connection was lost, so you left the call. You can join it again.', 'error');
  }
  if (!call || !['ringing', 'active'].includes(call.status)) {
    leaveCallLocally();
    // The new call line says it ("Missed voice call", a call with its length) in the chat on screen; anywhere else a toast says why
    // the call closed. A screen reader hears it once either way.
    const said = call?.status === 'declined' ? 'Call declined' : call?.status === 'missed' ? 'No answer' : 'Call ended';
    if (call && chatOnScreen(call.conversationId) && onChats()) say(t(said));
    else showToast(said);
    return;
  }
  for (const [uid, pc] of app.call.peers) {
    if (call.joined.includes(uid)) continue;
    pc.close();
    app.call.peers.delete(uid);
    element('call-videos').querySelector(`[data-peer="${CSS.escape(uid)}"]`)?.remove();
  }
  renderCallPeople(call);
  if (!app.call.again) return;
  app.call.again = false;
  for (const uid of call.joined) if (uid !== app.data.currentUserId && app.call.peers.get(uid)?.connectionState !== 'connected') {
    app.call.peers.get(uid)?.close();
    app.call.peers.delete(uid);
    sendSignal(uid, { again: true, page: PAGE });
  }
}

async function endCall(callId = app.call?.id) {
  leaveCallLocally();
  if (!callId) return;
  // The new call line in the chat says it ended; a screen reader still hears it once.
  await safely(() => api(`/api/calls/${encodeURIComponent(callId)}/end?page=${PAGE}`, { method: 'POST' }), 'Could not end the call'); // syncCall sends it again
  say(t('Call ended'));
}

const matchesHere = () => conversationMessages(app.activeConversationId).filter((m) => matchesQuery(m, app.messageSearch.toLocaleLowerCase())).map((m) => m.id);

function renderMatches() {
  const found = matchesHere(), at = found.indexOf(app.match);
  elements.messageSearchCount.textContent = !app.messageSearch ? '' : at < 0 ? t(found.length === 1 ? '{count} match' : '{count} matches', { count: found.length })
    : t('{at} of {count}', { at: found.length - at, count: found.length });
  element('previous-match').hidden = found.length < 2;
}

// Brings the latest match into view, then the one `step` before it, and from the first starts over.
function showMatch(step = 0) {
  const found = matchesHere(), at = found.indexOf(app.match);
  if (!found.length) return;
  app.match = found.at(step && at >= 0 ? (at - step) % found.length : -1);
  renderMatches();
  jumpToMessage(app.match);
}

function openChatSearch() {
  if (phoneLayout() && elements.chatSearchBar.hidden) openLayer('search');
  elements.chatSearchBar.hidden = false;
  elements.messageSearch.focus();
}

function closeDetails() {
  app.detailsOpen = false;
  renderDetails();
  keepFocus();
  backAtChat();
}

function closeChatSearch() {
  closedLayer('search');
  elements.chatSearchBar.hidden = true;
  elements.messageSearch.value = '';
  app.messageSearch = '';
  renderMessages();
  focusAt(element('conversation-menu-button')); // what led to it
}

function handleSearchInput() {
  const query = elements.conversationSearch.value.trim();
  app.search = query;
  if (!query) {
    clearTimeout(app.searchTimer);
    app.searchVersion += 1;
    app.searchResults = { conversations: [], messages: [], users: [] };
    renderConversationList();
    return;
  }
  app.searchResults = {
    conversations: app.data.conversations.filter(
      (conversation) =>
        conversation.type !== 'direct' && conversation.title.toLowerCase().includes(query.toLowerCase()),
    ),
    messages: app.data.messages.filter((message) => matchesQuery(message, query.toLowerCase())),
    users: app.data.users.filter((user) => `${user.name} @${user.username}`.toLowerCase().includes(query.toLowerCase())),
  };
  renderConversationList();
  askSearch();
}

function askSearch() {
  clearTimeout(app.searchTimer);
  const query = app.search, version = ++app.searchVersion;
  app.searchTimer = setTimeout(async () => {
    const result = await safely(
      () => api(`/api/search?q=${encodeURIComponent(query)}`),
      'Search is temporarily unavailable',
    );
    if (result && version === app.searchVersion) {
      app.searchResults = result;
      renderConversationList();
    }
  }, 180);
}

function bindStaticEvents() {
  element('chat-notice').addEventListener('click', (e) => { if (e.target.closest('[data-join-call]')) void startCall(); });
  element('mention-list').addEventListener('mousedown', (e) => e.preventDefault());
  element('mention-list').addEventListener('click', (e) => {
    e.stopPropagation();
    const option = e.target.closest('button');
    if (option) pickMention(option.dataset.uid);
  });
  for (const typed of ['input', 'compositionend']) elements.messageInput.addEventListener(typed, calledWhileWriting);
  elements.messageInput.addEventListener('input', () => {
    app.typedAt = performance.now();
    renderMentionPicker();
    const c = activeConversation();
    if (c && !app.goal && elements.messageInput.value.trim() && Date.now() - (app.typingSentAt || 0) > 3000) {
      app.typingSentAt = Date.now();
      api(`/api/conversations/${encodeURIComponent(c.id)}/typing`, { method: 'POST' }).catch(() => {});
    }
  });
  elements.messageInput.addEventListener('click', renderMentionPicker);
  elements.messageInput.addEventListener('focus', () => setTimeout(chooseGap)); // after the finger has set the caret
  elements.messageInput.addEventListener('selectionchange', () => {
    if (!element('mention-picker').hidden) renderMentionPicker();
  });
  window.addEventListener('hashchange', ({ oldURL }) => {
    renderWorkspace();
    backAtChat();
    if (document.activeElement === document.body || !shown(document.activeElement)) focusAt([...element('me-page').querySelectorAll('a')].find((row) => row.hash === new URL(oldURL).hash)); // the row of the page I leave
  });
  window.addEventListener('focus', backAtChat);
  // A message that waits here too was sent, or taken back, in another tab of mine.
  window.addEventListener('storage', ({ key, oldValue, newValue }) => {
    if (key === 'weyuna.told') return newValue && app.data && showArrival(); // touched in another tab of mine
    if (key !== 'weyuna.drafts' || !app.drafts) return;
    const keys = (text) => Object.values(JSON.parse(text)?.waiting ?? {}).flat().map((m) => m.key), left = keys(newValue), gone = keys(oldValue).filter((k) => !left.includes(k));
    for (const [id, waiting] of app.outbox) app.outbox.set(id, waiting.filter((m) => !gone.includes(m.key)));
    renderComposerBanner();
    renderConversationList();
  });
  window.addEventListener('pagehide', () => app.call?.id && navigator.sendBeacon(`/api/calls/${encodeURIComponent(app.call.id)}/end?page=${PAGE}`)); // closed or loaded again: the others need not wait
  matchMedia('(max-width: 820px)').addEventListener('change', () => { layersFollow(); if (app.data) renderDetails(); backAtChat(); }); // a phone turned on its side shows the chat beside its details
  document.addEventListener('visibilitychange', () => { backAtChat(); agentsSeen(); backAtConnect(); askHereNow(); });
  window.addEventListener('popstate', onPopState);
  element('contact-search').addEventListener('input', renderDirectory);
  element('contacts-page').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-directory-group')) openNewGroup();
    else if (button.hasAttribute('data-invite-friend')) openInvite();
    else if (button.hasAttribute('data-initial')) {
      const section = element(`initial-${button.dataset.initial}`);
      section.scrollIntoView({ block: 'start' });
      section.querySelector('button').focus({ preventScroll: true });
    } else if (button.dataset.contactProfile) {
      app.turnedAt = performance.now(); // on a phone Send message comes where the name was, and would begin a chat that they see too
      navigateWorkspace(`#contacts/${encodeURIComponent(button.dataset.contactProfile)}`);
      element('contact-profile').querySelector('[data-start-direct]').focus({ preventScroll: true });
    } else if (button.hasAttribute('data-contact-back')) {
      const from = location.hash.slice('#contacts/'.length);
      navigateWorkspace('#contacts');
      element('directory-list').querySelector(`[data-contact-profile="${CSS.escape(decodeURIComponent(from))}"]`)?.focus();
    } else if (button.dataset.startDirect) openDirectConversation(button.dataset.startDirect);
  });
  document.querySelectorAll('.rail-button[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      const view = button.dataset.view;
      if (view === 'chats') {
        closeChat();
        navigateWorkspace('');
        backAtChat();
        closeDialog();
        closePopover();
        return;
      }
      if (view === 'contacts') navigateWorkspace('#contacts');
      if (view === 'me') navigateWorkspace(phoneLayout() ? '#me' : '#me/profile'); // beside the rows there is room for one of them
    });
  });
  element('new-chat-button').addEventListener('click', ({ currentTarget }) => !elements.menu.hidden ? closePopover() : openPopover(currentTarget, [['new-group', 'New group', 'chat'], ['invite', 'Invite a friend', 'invite']]
    .map(([action, words, sign]) => `<button class="menu-item" data-menu-action="${action}">${icon(sign)}${t(words)}</button>`).join('')));
  document.querySelector('[data-new-group]').addEventListener('click', openNewGroup);
  elements.conversationSearch.addEventListener('input', handleSearchInput);
  elements.conversationList.addEventListener('click', (event) => {
    if (event.target.closest('[data-new-group]')) return openNewGroup();
    const row = event.target.closest('[data-user-id], [data-conversation-id]');
    if (row) openRow(row, matchMedia('(pointer: fine)').matches);
  });
  // Whoever opens a chat, or looks one up, goes on to type (`write`); a touch screen would bring up its keyboard. Escape leads back to the list.
  const openRow = async (row, write) => {
    const { userId, conversationId, messageId } = row.dataset, was = app.activeConversationId;
    const opening = userId ? openDirectConversation(userId) : selectConversation(conversationId, { messageId });
    if (userId && app.activeConversationId === was) await opening; // someone I have no chat with yet: it is made first
    if (write && !phoneLayout() && !elements.dialog.open) elements.messageInput.focus({ preventScroll: true });
  };
  elements.conversationSearch.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || !app.search) return;
    event.preventDefault(); // or the same press would go on to the button a dialog opens on, Close
    const row = elements.conversationList.querySelector('.conversation-row');
    if (row?.matches('[data-user-id], [data-conversation-id]')) openRow(row, true);
    else row?.click(); // an agent
  });
  elements.mobileBack.addEventListener('click', closeChat);
  element('conversation-menu-button').addEventListener('click', () => {
    if (app.detailsOpen) return closeDetails();
    app.detailsOpen = true;
    if (phoneLayout()) openLayer('details');
    renderDetails();
    elements.details.querySelector('[data-details-action="close"]').focus(); // the pane is the last thing on the page
  });
  element('close-message-search').addEventListener('click', closeChatSearch);
  elements.messageSearch.addEventListener('input', () => {
    app.messageSearch = elements.messageSearch.value.trim();
    app.match = null;
    renderMessages();
    clearTimeout(app.matchTimer);
    app.matchTimer = setTimeout(showMatch, 250); // once the word is there, not at each letter
  });
  elements.messageSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) showMatch(event.shiftKey ? -1 : 1);
  });
  element('previous-match').addEventListener('click', () => showMatch(1));
  elements.chatTab.addEventListener('click', async () => {
    const id = elements.chatTab.dataset.outcomeId;
    if (!id) return void catchUp();
    await drawFarBack(cardIndex(activeConversation(), id));
    const card = elements.messageFlow.querySelector(`[data-card="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: 'center' });
    followTo(card); // the tab goes once its card is in view
  });
  element('jump-latest').addEventListener('click', () => {
    scrollToLatest();
    followTo([...elements.messageFlow.querySelectorAll('.message-row')].at(-1)); // the button goes
  });
  // Walking back with Shift+Tab can reach the first message drawn before the page has scrolled to it; the next step would leave the chat.
  elements.messageFlow.addEventListener('focusin', (event) => {
    if (app.drawn?.from && event.target.closest('.message-row') === elements.messageFlow.querySelector('.message-row') && drawEarlier()) event.target.scrollIntoView({ block: 'center' });
  });
  // A photo or a video grows its bubble when it arrives, after the chat was scrolled; whoever was at the latest message stays there.
  // A message just jumped to (still highlighted) stays in the middle: videos drawn for the jump find their size after it began.
  const keepPlace = (event) => {
    if (!/^(IMG|VIDEO)$/.test(event.target.tagName)) return;
    if (app.atLatest) scrollToLatest();
    else elements.messageFlow.querySelector('.is-highlighted')?.scrollIntoView({ block: 'center' });
  };
  elements.messageFlow.addEventListener('load', keepPlace, true);
  elements.messageFlow.addEventListener('loadedmetadata', keepPlace, true);
  elements.messageScroller.addEventListener('scroll', () => {
    const scroller = elements.messageScroller, moved = scroller.scrollTop - app.lastScrollTop;
    app.lastScrollTop = scroller.scrollTop;
    // Scrolling up is the request for earlier messages, drawn a screen ahead. Only up: the glide to the latest message when a
    // chat opens starts near the top too.
    while (moved < 0 && app.drawn?.from && scroller.scrollTop < scroller.clientHeight) if (!drawEarlier()) break;
    const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    if (app.glideFrom) decisionsMoved(app.glideFrom, 150); // I saw it set out: a fifth of a second once it lies still is enough
    if (distance < 2) app.glideFrom = null; // there
    element('jump-latest').hidden = distance < 120;
    if (distance < 120 && app.newBelow) newBelow(0);
    const fromEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight; // the button, gone, gave its room to the messages
    // Only scrolling up leaves the latest message: the smooth scroll down to it, or the browser keeping my place, does not.
    // Nor does scrolling up arrive at it: a jump from there to something far up starts within reach of it.
    if (moved < 0 && distance >= 120) app.atLatest = false;
    else if (moved > 0 && distance < 120) app.atLatest = true;
    // Still at the end on the glide down to it. A box that just changed its size says nothing of where I was: that is settled below.
    if (scroller.clientHeight === app.boxHeight) Object.assign(app, { atEnd: distance < 2 || (moved > 0 && app.atEnd), fromEnd });
    syncTab(true);
  });
  // A glide to the latest message that somebody stopped on its way leaves them where it stopped. One that went all the way,
  // while more was written below, goes on to that.
  elements.messageScroller.addEventListener('scrollend', () => {
    if (elements.messageScroller.scrollTop < app.glideTo - 120) app.atLatest = app.atEnd = false;
  });
  // The box growing (a chosen file, a reply bar, more lines, the keyboard) takes room from the messages: whoever was at the
  // end stays at it, and whoever was a little way up from it stays that far up.
  new ResizeObserver(() => {
    const scroller = elements.messageScroller;
    app.boxHeight = scroller.clientHeight;
    if (app.atEnd) scrollToLatest(true);
    else if (app.atLatest) scroller.scrollTo({ top: scroller.scrollHeight - scroller.clientHeight - app.fromEnd, behavior: 'instant' });
    else app.fromEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  }).observe(elements.messageScroller);
  new ResizeObserver(([{ target }]) => document.documentElement.style.setProperty('--arrival', `${target.offsetHeight}px`)).observe(element('arrival'), { box: 'border-box' });
  // What I write to my agent begins behind its name, and the name scrolls away with that line.
  const named = element('goal-to');
  new ResizeObserver(() => { elements.messageForm.style.setProperty('--named', `${named.offsetWidth}px`); if (app.goal) resizeComposer(); }).observe(named);
  elements.messageInput.addEventListener('scroll', ({ target: { scrollTop: up } }) => { named.style.translate = `0 ${-up}px`; named.style.clipPath = up ? `inset(${Math.max(0, up - 7)}px 0 0)` : ''; });
  elements.messageInput.addEventListener('input', () => { if (app.goal) delete app.goal.bare; });
  elements.messageInput.addEventListener('input', resizeComposer);
  let wide = innerWidth; // the phone is turned: the same words need more rows, or fewer. A keyboard changes the height alone.
  addEventListener('resize', () => { if (wide !== innerWidth) { wide = innerWidth; resizeComposer(); } });
  elements.messageInput.addEventListener('input', checkCard);
  elements.messageInput.addEventListener('input', () => {
    const typed = Boolean(elements.messageInput.value.trim());
    if (typed && !app.begun) strip();
    else saysWho();
    app.begun = typed;
    checkStrip();
  });
  elements.messageInput.addEventListener('compositionstart', () => { app.composing = true; });
  elements.messageInput.addEventListener('compositionend', () => { app.composing = false; checkStrip(); });
  const keyboard = matchMedia('(hover: none)').matches; // one that comes and goes with the cursor
  if (keyboard) for (const on of ['focus', 'click']) elements.messageInput.addEventListener(on, () => { if (!app.begun && (elements.replyBanner.hidden || (app.placeKept && answersFirst(activeConversation())))) strip(); }); // a place kept from a question that is over is free
  // The cursor leaves for a moment as a finger comes down on Send: gone then, the strip would take the button from under it. Under a line I have begun it stays: it says where that goes.
  elements.messageInput.addEventListener('blur', () => setTimeout(() => {
    const empty = !elements.messageInput.value.trim();
    if (document.activeElement === elements.messageInput) return;
    if (empty) app.forThem = 0;
    if (keyboard && (app.placeKept || ((app.linkedTo || app.saysOf) && empty))) strip(true);
  }, 400));
  elements.composer.addEventListener('mousedown', (event) => { if (event.target === elements.composer || elements.replyBanner.contains(event.target)) event.preventDefault(); }); // the keyboard stays, also for a tap on the empty place
  elements.replyText.addEventListener('click', ({ currentTarget: { dataset } }) => { if (dataset.jumpMessage) void goToMessage(dataset.jumpMessage); });
  element('strip-tail').addEventListener('click', async ({ currentTarget: { dataset } }) => {
    const [first, ...more] = dataset.lines.split(' ');
    await goToMessage(first);
    for (const id of more) element(`message-${id}`)?.classList.add('is-highlighted');
    setTimeout(() => { for (const id of more) element(`message-${id}`)?.classList.remove('is-highlighted'); }, 1800);
  });
  elements.messageInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (!element('mention-picker').hidden && ['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) && !event.shiftKey) {
      event.preventDefault();
      const choices = [...element('mention-list').querySelectorAll('button')];
      if (!choices.length) return;
      const index = choices.findIndex((b) => b.getAttribute('aria-selected') === 'true');
      if (event.key === 'Enter') {
        const selected = choices[index];
        if (selected) pickMention(selected.dataset.uid);
      } else highlightMention(choices[(index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length]);
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitMessage();
    }
  });
  elements.messageForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitMessage();
  });
  element('cancel-reply').addEventListener('click', () => {
    const { linkedTo } = app;
    // Whatever stood there, its place stays until the next letter or until the keyboard goes: closed at once, it would put Send under the finger, and a second tap would send half a sentence.
    const keep = () => { app.placeKept = true; renderComposerBanner(); };
    if (linkedTo && !app.goal && !app.replyToId && !app.editingMessageId) {
      Object.assign(app, { linkedTo: null, forThem: messageById(linkedTo)?.seq });
      void api(`/api/conversations/${encodeURIComponent(app.activeConversationId)}`, { method: 'PATCH', body: { passed: linkedTo } }).catch(() => {}); // offline it has one try more
      return keep();
    }
    if (!app.goal) { cancelComposerContext(); return keep(); }
    Object.assign(app.goal, { messageId: false, outcomeId: null }); // which the server is told: it is not about that
    app.turnedAt = performance.now();
    boxChanged();
    keep();
    elements.messageInput.focus();
  });
  // They take the place of Send, where the second tap of a double tap lands. No longer than that: who means the sign and is not heard
  // would write to everybody what is for the agent.
  const justSent = () => Date.now() - app.sentAt < IN_PASSING;
  element('agent-button').addEventListener('click', () => {
    if (app.goal) return closeGoal();
    if (justSent()) return;
    const own = ownedAgents().filter(reachable).map((a) => a.uid);
    wake(assistAgent() ?? (own.includes(app.data.delegate) ? app.data.delegate : own[0]));
  });
  element('goal-to').addEventListener('click', (event) => {
    const choose = event.target.closest('[data-goal-agent]');
    if (choose) openPopover(choose, ownedAgents().map((a) => `<button class="menu-item" data-menu-action="wake" data-uid="${escapeHtml(a.uid)}">${icon('agent')}${escapeHtml(agentLabel(a.uid))}</button>`).join(''));
  });
  element('goal-note').addEventListener('click', (event) => {
    if (!event.target.closest('[data-silent]')) return;
    app.goal.silent = !app.goal.silent;
    syncSendSlot();
    say(element('goal-note').textContent);
  });
  element('goal-ready').addEventListener('click', (event) => {
    const { ready, until, goes } = event.target.closest('[data-ready], [data-until], [data-goes]')?.dataset ?? {};
    if (!ready && !until && !goes) return;
    focusAt(elements.composer); // the button goes with the goal: what one types on is for nobody, as after Enter (restoreBox)
    void startGoal(ready, until, goes === 'ask');
  });
  element('plus-button').addEventListener('click', () => { if (!justSent()) togglePlus(); });
  elements.plusPanel.addEventListener('click', (event) => {
    const what = event.target.closest('[data-plus]')?.dataset.plus;
    if (!what) return;
    togglePlus(false);
    if (what === 'voice' || what === 'video') return void startCall(what);
    elements.fileInput.accept = what === 'photo' ? 'image/*,video/*' : '';
    elements.fileInput.click();
  });
  elements.fileInput.addEventListener('change', () => handleAttachment(elements.fileInput.files));
  // A file dropped on the app is attached as if chosen; left to the browser, it would open in place of the app.
  document.addEventListener('dragover', (event) => event.dataTransfer?.types.includes('Files') && event.preventDefault());
  document.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    if (chatOnScreen(app.activeConversationId) && !elements.messageForm.hidden) handleAttachment(event.dataTransfer.files);
  });
  // A pasted image (a screenshot) is attached; words, even with a picture of them, paste as words.
  elements.messageInput.addEventListener('paste', (event) => {
    const files = event.clipboardData?.files, words = event.clipboardData?.getData('text/plain'), box = elements.messageInput;
    if (words?.length > box.maxLength - box.value.length + box.selectionEnd - box.selectionStart) showToast(app.goal ? 'Say it in 500 characters' : 'A message holds 4,000 characters. The rest was left out.');
    if (!files?.length || words) return;
    event.preventDefault();
    handleAttachment(files);
  });
  elements.outbox.addEventListener('click', (event) => {
    const id = app.activeConversationId, message = outboxOf(id).find((m) => m.key === event.target.closest('[data-take-back]')?.dataset.takeBack);
    if (event.target.closest('[data-send-again]')) sendAgain(id);
    if (message) takeBack(id, message);
    if (event.target.closest('button')) elements.messageInput.focus();
  });
  elements.attachmentPreview.addEventListener('click', (event) => {
    if (event.target.closest('#remove-attachment')) {
      dropAttachment();
      renderComposerBanner();
      element('plus-button').focus();
    }
  });
  element('voice-button').addEventListener('click', () => void startRecording());
  element('cancel-recording').addEventListener('click', () => stopRecording());
  element('send-recording').addEventListener('click', () => stopRecording({ send: true }));

  // Of the voice messages one plays at a time, and its bubble shows it until it ends or stops. Heard is what has sounded.
  for (const change of ['play', 'playing', 'pause']) elements.messageFlow.addEventListener(change, ({ target }) => {
    const { voice } = target.closest('[data-voice]')?.dataset ?? {}, message = voice && messageById(target.closest('[data-message-id]').dataset.messageId);
    if (!voice) return;
    if (change === 'play') { quiet(target); app.playing = voice; }
    if (change === 'playing' && unheard(message)) heardHere(message);
    if (change === 'pause' && app.playing === voice) app.playing = null;
    renderMessages();
  }, true);
  // The second tap of a double one, or a press that lands where something else stood a moment ago, decides nothing. Pressed by
  // keyboard (no detail) a button is the one that has the focus. Nor does a second press on my yes open the card that has just taken it, or whatever else of the chat has slid under the finger since: the card has grown smaller, and the box under it too.
  // Where the box has just turned, or got other words, nothing under the finger is pressed for that moment: on a phone "Ask her" lies where the sign was.
  document.addEventListener('click', (event) => {
    const { detail, clientX, clientY } = event, now = performance.now(), turned = detail > 0 && now - app.turnedAt < IN_PASSING, twice = detail > 0 && now - app.decidedAt < 500 && (detail > 1 || elements.messageFlow.contains(event.target));
    const button = twice ? event.target : event.target.closest(`${DECIDES}, [data-open-card]${turned ? `, ${SENDS}` : ''}`), decides = button?.matches(DECIDES);
    if (!button) return;
    if (turned || twice || (decides ? detail > 1 || (detail === 1 && pressedInPassing(button, clientX, clientY)) : now - app.decidedAt < 500 || (detail > 0 && pressedInPassing(button, clientX, clientY)))) {
      event.preventDefault();
      event.stopPropagation();
    } else if (decides) app.decidedAt = now;
  }, true);
  elements.messageFlow.addEventListener('click', (event) => {
    const jumpButton = event.target.closest('[data-jump-message]');
    if (jumpButton) return void goToMessage(jumpButton.dataset.jumpMessage);
    const photo = event.target.closest('[data-photo]');
    if (photo) return openPhoto(photo);
    const voice = event.target.closest('[data-voice]')?.querySelector('audio');
    if (voice && !voice.paused) return voice.pause();
    if (voice) return void voice.play().catch(({ name }) => { if (name !== 'AbortError') { voice.pause(); showToast('This voice message cannot be played here', 'error'); } }); // AbortError: stopped before it began
    if (event.target.closest('[data-bring-friends]')) return void openInvite(activeConversation());
    // A mouse has hover; a browser that does not say what clicked is asked what its main pointer is.
    const byTouch = event.pointerType ? event.pointerType !== 'mouse' : matchMedia('(pointer: coarse)').matches;
    const bubble = elements.menu.hidden && !event.target.closest('button, .message-text a, audio, video') && event.target.closest('.message-row'); // with a menu open a tap only closes it
    if (bubble) {
      const open = bubble.classList.contains('is-touched') || !event.target.closest('.message-body'); // beside it is no tap on it
      elements.messageFlow.querySelectorAll('.is-touched').forEach((row) => row.classList.remove('is-touched'));
      if (!open && byTouch) bubble.classList.add('is-touched');
    }
    const again = event.target.closest('[data-call-again]');
    if (again) return void startCall(again.dataset.callAgain);
    if (bubble && getSelection().isCollapsed) bubble.querySelector(`[data-message-action="tell"][data-message-id="${CSS.escape(bubble.dataset.messageId)}"]`)?.click();
    const wanted = event.target.closest('[data-use-draft]');
    if (wanted) {
      const note = messageById(wanted.dataset.useDraft);
      if (!note) return;
      if (app.editingMessageId) cancelComposerContext();
      if (app.goal) closeGoal(); // it is for the chat
      useDraft(note);
      renderMessages();
      return elements.messageInput.focus();
    }
    const heldButton = event.target.closest('[data-held]');
    if (heldButton) return void once(heldButton, async () => {
      const { messageId, held: action } = heldButton.dataset;
      await api(`/api/messages/${encodeURIComponent(messageId)}/held`, { method: 'POST', body: { action } });
      say(t(action === 'send' ? 'Sent' : 'This was not sent'));
    }, 'Could not update the message');
    if (event.target.closest('[data-connect]')) return openConnect();
    if (tapCard(event)) return;
    const actionButton = event.target.closest('[data-message-action]');
    if (!actionButton) return;
    if (actionButton.dataset.messageAction === 'mark') return openMark(actionButton.dataset.messageId); // on a card too
    const message = messageById(actionButton.dataset.messageId);
    if (!message) return;
    const action = actionButton.dataset.messageAction;
    if (action === 'reply') startReply(message);
    if (action === 'dismiss') safely(() => api(`/api/messages/${encodeURIComponent(message.id)}`, { method: 'DELETE' }), 'Could not close it');
    if (action === 'readers') openReaders(message.id);
    if (action === 'react') toggleReaction(message.id, actionButton.dataset.emoji);
    if (action === 'more') openMessageMenu(actionButton);
  });
  // Held for a moment, or with the right button, a message opens its menu. Words one has marked, a link and a player keep the browser's.
  let held = false; // the finger that opened it is down, or was just now: what lifting it presses is no tap, also where the menu came under it
  document.addEventListener('pointerdown', () => { held = app.byKeys = false; }, true);
  document.addEventListener('keydown', ({ key }) => { app.byKeys ||= key === 'Tab'; }, true);
  const pressed = ({ target }) => !target.closest('button:not([data-photo], [data-voice]), .message-text a, audio, video') && target.closest('.message-row:has(.message-more) :is(.message-bubble, .message-attachment)');
  const moreOf = (bubble) => bubble.closest('.message-row').querySelector('.message-more');
  elements.messageFlow.addEventListener('pointerdown', (event) => {
    const bubble = event.pointerType !== 'mouse' && event.isPrimary && pressed(event);
    if (!bubble) return;
    const over = new AbortController(), { signal } = over, stop = () => { clearTimeout(timer); over.abort(); setTimeout(() => { held = false; }, 300); };
    const timer = setTimeout(() => {
      if (!bubble.isConnected) return;
      held = true;
      openMessageMenu(moreOf(bubble), { by: bubble.getBoundingClientRect(), over: true, held });
    }, 420);
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, stop, { signal });
    addEventListener('pointermove', (move) => { if (!held && Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) > 10) stop(); }, { signal });
  });
  elements.messageFlow.addEventListener('contextmenu', (event) => {
    const bubble = !held && pressed(event), words = getSelection();
    if (!held && (!bubble || (!words.isCollapsed && words.containsNode(event.target, true)))) return;
    event.preventDefault();
    if (bubble) openMessageMenu(moreOf(bubble), { by: new DOMRect(event.clientX, event.clientY - 5, 0, 0) });
  });
  document.addEventListener('click', (event) => {
    if (!held) return;
    held = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  for (const moves of ['wheel', 'touchmove']) elements.messageScroller.addEventListener(moves, () => { app.glideFrom = null; if (!held && !elements.menu.hidden) closePopover(); }, { passive: true });

  elements.details.addEventListener('click', (event) => {
    const photo = event.target.closest('[data-photo]');
    if (photo) return openPhoto(photo);
    // A voice note or a video: the pane steps aside for its message, which it would cover.
    const jump = event.target.closest('[data-jump-message]');
    if (jump) {
      app.detailsOpen = false;
      renderDetails();
      goToMessage(jump.dataset.jumpMessage);
      return backAtChat();
    }
    const action = event.target.closest('[data-details-action]')?.dataset.detailsAction;
    if (action === 'close') closeDetails();
    if (action === 'agreed') openShelf(activeConversation());
    if (action === 'invite') openInvite(activeConversation());
    if (action === 'name') openGroupName(activeConversation());
    if (action === 'take-out') openTakeOut(activeConversation());
    if (action === 'leave') ask(t('Leave this group?'), [t('You will no longer see its messages.')], t('Leave'), `data-leave-group="${escapeHtml(app.activeConversationId)}"`);
    // What happens in the chat itself happens where the page about it stood.
    if (['search', 'archive'].includes(action)) {
      if (phoneLayout()) closeDetails();
      if (action === 'search') openChatSearch();
      else archiveActiveConversation();
    }
  });
  elements.details.addEventListener('change', ({ target }) => updateActiveConversation({ [target.name]: target.checked }));

  // Arrow keys, Home and End move between the items of a menu; Escape closes it (see the keydown handler below).
  elements.menu.addEventListener('keydown', (event) => {
    // Tab leaves the menu, as in the WAI-ARIA menu pattern: closing puts focus back on its button, and Tab moves on from there.
    if (event.key === 'Tab') return closePopover();
    const items = [...elements.menu.querySelectorAll('[role="menuitem"]')].filter((item) => item.getClientRects().length);
    const at = items.indexOf(document.activeElement), row = items.filter((item) => item.dataset.emoji).length; // these stand side by side: down leads past them, up back to the first
    const to = { ArrowDown: at < row ? row : at + 1, ArrowRight: at + 1, ArrowUp: at < row ? -1 : row && at === row ? 0 : at - 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (to === undefined || !items.length) return;
    event.preventDefault();
    items.at(to % items.length).focus();
  });
  elements.menu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-menu-action]');
    if (!item) return;
    const action = item.dataset.menuAction;
    if (item.dataset.messageId) elements.messageFlow.querySelector('.is-touched')?.classList.remove('is-touched');
    if (action === 'react') toggleReaction(item.dataset.messageId, item.dataset.emoji);
    const message = ['copy', 'reply', 'forward', 'outcome', 'edit', 'delete'].includes(action) && messageById(item.dataset.messageId);
    if (message) ({ copy: () => void copyMessage(message), reply: () => startReply(message), forward: () => openForwardDialog(message.id), outcome: () => openProposeOutcome(message), edit: () => startEdit(message),
      delete: () => askToDeleteMessage(message.id) })[action]();
    if (action === 'wake') wake(item.dataset.uid);
    closePopover();
    if (action === 'new-group') openNewGroup();
    if (action === 'invite') openInvite();
  });

  // A click on the backdrop closes the dialog; one on the band behind the close button does not.
  elements.dialog.addEventListener('click', (event) => {
    const r = elements.dialog.getBoundingClientRect(), inside = event.clientY >= r.top && event.clientY <= r.bottom && event.clientX >= r.left && event.clientX <= r.right;
    // A token is shown once. And the second of two quick taps on what opened the sheet lands beside it: that one was not meant for it.
    if (event.target === elements.dialog && !inside && !element('new-agent-token') && performance.now() - app.turnedAt > IN_PASSING) closeDialog();
  });
  elements.dialog.addEventListener('scroll', syncDialogBand, { passive: true });
  element('dialog-close').addEventListener('click', closeDialog);
  elements.dialog.addEventListener('close', () => {
    if (elements.dialog.open) return;
    elements.dialogContent.replaceChildren();
    elements.dialogRegion.textContent = '';
    renderIncomingCall();
    closedLayer('dialog');
    // Escape and Close both land here. When the control that opened the dialog is gone (a menu item), focus would be lost.
    const lost = document.activeElement === document.body || elements.dialog.contains(document.activeElement);
    if (lost) keepFocus(app.dialogOpener);
    backAtChat();
    const { fromChat, before } = app.dialogAgain === connectSheet ? app.connect : {}, came = fromChat && Object.keys(OVER_THERE).find((name) => isIn(name) && !before.includes(name));
    if (app.dialogAgain === connectSheet) { // it had them all, up to a device that came meanwhile
      const list = untold(), device = list.findIndex((v) => v.device);
      toldOf(list.slice(0, device < 0 ? list.length : device).at(-1)?.since);
    }
    if (came) wake(`${app.data.currentUserId}/${came}`); // the sign that led to the sheet leads on to the box
  });
  for (const box of [elements.dialogContent, element('me-page'), element('arrival')]) box.addEventListener('click', (event) => { // a page of mine offers what a dialog about the same thing does
    const sure = event.target.closest('[data-sure]');
    const leaving = event.target.closest('[data-dialog-action="logout"]'), lost = [!inDemo() && t(otherDevices().length ? 'To come back, make a link where you are still in.'
      : 'You are in nowhere else. Without your sign-in file you cannot come back to this account.'),
      [...app.outbox.values()].flat().length && t('What says "Not sent" will be lost.')].filter(Boolean);
    if (leaving && lost.length && !sure) return ask(t('Sign out?'), lost, t('Sign out'), 'data-dialog-action="logout"');
    if (leaving) return void safely(async () => {
      await endCall();
      app.eventSource.close(); // its end would be taken for a sign-in that ran out
      await api('/api/logout', { method: 'POST' }).catch((error) => { connectEvents(); throw error; });
      sessionStorage.setItem('weyuna.asked', '1'); // the demo asks who one is now, instead of opening as Mia again
      forget();
      location.href = location.pathname; // not back to this page of mine
    });
    if (event.target.closest('[data-connect]')) return openConnect();
    const told = event.target.closest('[data-told]'), other = event.target.closest('[data-not-me]');
    if (other) openNotMe(other.dataset.notMe);
    // On one that was there before it, this ends its day (elders).
    const named = told && untold()[0]?.device;
    if (named?.link && !elders().length) return void safely(() => api(`/api/devices/${encodeURIComponent(named.id)}/known`, { method: 'POST' })).then((known) => known && toldOf(named.at));
    if (told || other) return toldOf(app.arrived);
    const way = event.target.closest('[data-way]');
    if (way) return takeWay(way.dataset.way, 'wayAction' in way.dataset);
    const send = event.target.closest('[data-send-here]');
    if (send) return sendHere(send.dataset.sendHere);
    const next = event.target.closest('[data-stand-in]');
    if (next) return openStandIn(next.dataset.standIn, Number(next.dataset.done));
    const about = event.target.closest('[data-about-agents]')?.dataset.aboutAgents;
    if (about) return openAgents(about.split(','));
    const unblock = event.target.closest('[data-unblock]')?.dataset.unblock;
    if (unblock) return void letReachMe(unblock);
    const back = event.target.closest('[data-take-back]');
    if (back) return askToDeleteMessage(back.dataset.takeBack);
    const standIn = event.target.closest('[data-stand-down]')?.dataset.standDown;
    if (standIn) return void safely(async () => {
      await api('/api/agents', { method: 'POST', body: { uid: standIn, action: 'undelegate' } });
      await refresh();
      say(t('It no longer answers while you are away.'));
    });
    const uid = event.target.closest('[data-keep-away]')?.dataset.keepAway;
    if (uid) return void safely(async () => {
      await api('/api/blocks', { method: 'POST', body: { uid } });
      await refresh();
      say(keptOut(uid));
    });
    if (tapCard(event)) return;
    const off = event.target.closest('[data-call-off]')?.dataset.callOff;
    const others = off && outcomeById(off)[1].required.filter((uid) => uid !== app.data.currentUserId);
    if (off) return ask(t('Call it off?'), [escapeHtml(t(others.length > 1 ? '{names} will see it, and it no longer counts.' : '{name} will see it, and it no longer counts.', { name: peopleIn(others), names: peopleIn(others) }))],
      t('Call it off'), `data-outcome-action="cancel" data-outcome-id="${escapeHtml(off)}"`, 'Keep it');
    const out = event.target.closest('[data-take-out]')?.dataset.takeOut;
    if (out && !sure) return ask(escapeHtml(t('Take {name} out of the group?', { name: personName(out) })), [t('The old link stops working too.'), t('What was read stays read.')], t('Take out'), `data-take-out="${escapeHtml(out)}"`);
    if (out) return void safely(() => api(`/api/conversations/${encodeURIComponent(app.activeConversationId)}/members/${encodeURIComponent(out)}`, { method: 'DELETE' }), 'Could not take them out of the group').then((done) => done && closeDialog());
    const left = event.target.closest('[data-leave-group]')?.dataset.leaveGroup;
    if (left) return void leaveGroup(left);
    if (event.target.closest('[data-demo-guide]')) return openDemoGuide(true);
    if (event.target.closest('[data-install]')) return void install();
    if (event.target.closest('[data-other-device]')) return void openOtherDevice();
    const device = event.target.closest('[data-end-device]')?.dataset.endDevice;
    if (device) return void safely(async () => {
      const file = app.data.devices.find((d) => d.id === device)?.file;
      await api(`/api/devices/${encodeURIComponent(device)}`, { method: 'DELETE' });
      await refresh();
      showToast(file ? 'It is signed out. The sign-in file it had saved no longer works either: save a new one.' : 'It is signed out');
    });
    if (event.target.closest('[data-save-key]')) return void safely(saveKey, 'That did not work. Try again');
    const copy = event.target.closest('[data-copy]');
    if (copy) return void copyText(element(copy.dataset.copy).value).then(() => showToast('Copied'), () => element(copy.dataset.copy).select());
    const given = event.target.closest('[data-copy-text]')?.dataset;
    if (given) return void copyText(given.copyText).then(() => showToast('forGroup' in given ? 'Copied. Paste it where you usually chat' : 'Copied'), () => showToast('Could not copy', 'error'));
    const record = event.target.closest('[data-copy-record]')?.dataset.copyRecord;
    if (record) return void (async () => {
      const c = app.data.conversations.find((v) => v.outcomes.some((o) => o.id === record));
      try {
        await copyText(recordText(c, c.outcomes.find((o) => o.id === record)));
        showToast('Copied');
      } catch {
        showToast('Could not copy', 'error');
      }
    })();
    if (event.target.closest('[data-share-invite]')) {
      const [text, url] = elements.dialog.querySelector('[data-copy-text]').dataset.copyText.split('\n');
      return void navigator.share({ text, url }).catch(() => {});
    }
    const old = event.target.closest('[data-new-link]');
    if (old) return void openInvite(conversationById(old.dataset.newLink) ?? null, true);
    const demoStep = event.target.closest('[data-demo-step]');
    if (demoStep) return runDemoStep(DEMO_STEPS[demoStep.dataset.demoStep]);
    const demoAs = event.target.closest('[data-demo-as]');
    if (demoAs) return switchPerson(demoAs.dataset.demoAs);
    if (event.target.closest('[data-demo-reset]')) {
      if (!sure) return ask(t('Reset the demo?'), [t('Messages, outcomes and agents go back to the start, for everyone.')], t('Reset demo data'), 'data-demo-reset');
      return void safely(async () => {
        await api('/api/demo/reset', { method: 'POST' });
        localStorage.removeItem('weyuna.activeConversation');
        location.href = location.pathname;
      }, 'Could not reset the demo');
    }
    const retract = event.target.closest('[data-retract]');
    if (retract) return askToDeleteMessage(retract.dataset.retract);
    const jump = event.target.closest('[data-open-message]');
    if (jump) {
      const target = messageById(jump.dataset.openMessage);
      if (onChats() && target?.conversationId === app.activeConversationId) {
        closeDialog();
        return void goToMessage(target.id);
      }
      return void selectConversation(target.conversationId, { messageId: target.id });
    }
    const control = event.target.closest('[data-agent-action]');
    if (control) {
      const { agentUid: uid, agentAction: action } = control.dataset;
      const [head, what, yes] = reachable(app.data.agents.find((a) => a.uid === uid)) ? ['Disconnect {name}?', 'It can no longer see or write anything. What it wrote stays.', 'Disconnect']
        : ['Remove {name}?', 'It leaves every chat. What it wrote stays.', 'Remove'];
      if (!sure) return ask(escapeHtml(t(head, { name: agentLabel(uid) })), [t(what)], t(yes), `data-agent-action="${action}" data-agent-uid="${escapeHtml(uid)}"`);
      return void safely(() => applyAgentAction({ uid, action }));
    }
    const close = event.target.closest('[data-dialog-action="close"]');
    if (close) return void (app.askedOn || closeDialog)();
    const member = event.target.closest('[data-member-id]');
    if (member && app.dialogDraft) {
      const { memberIds } = app.dialogDraft, id = member.dataset.memberId, chosen = !memberIds.delete(id), name = element('new-group-form').elements.title;
      if (chosen) memberIds.add(id);
      Object.assign(name, { required: !memberIds.size, placeholder: memberIds.size ? groupOf(memberIds) : t('Such as: Saturday stall') });
      member.classList.toggle('is-selected', chosen);
      return void member.setAttribute('aria-pressed', chosen);
    }
    const forward = event.target.closest('[data-forward-target]');
    if (forward) {
      forwardMessage(forward.dataset.forwardMessage, forward.dataset.forwardTarget);
      return;
    }
    const deleteButton = event.target.closest('[data-delete-message]');
    if (deleteButton) deleteMessage(deleteButton.dataset.deleteMessage);
  });
  element('me-page').addEventListener('click', (event) => {
    const row = event.target.closest('a[href^="#"]');
    if (row && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      navigateWorkspace(row.hash);
      focusAt(element('me-title'));
    }
    if (event.target.closest('[data-photo-away]')) savePhoto().then(() => focusAt(element('me-page').querySelector('[data-photo]')));
    if (event.target.closest('[data-page-back]')) history.state?.from === undefined ? navigateWorkspace('#me') : history.back();
  });
  element('me-page').addEventListener('change', ({ target }) => {
    const { setting, delegate, agentShare } = target.dataset;
    if (target.matches('[data-photo]')) {
      const [file] = target.files;
      target.value = ''; // the page follows again, and the same photo can be chosen twice
      return void (file && savePhoto(file));
    }
    if (setting) return void saveSettings({ [setting]: target.type === 'checkbox' ? target.checked : target.value }).then((saved) => { if (!saved) renderPage(); }); // not saved: as it is
    if (delegate) return void safely(() => applyAgentAction({ uid: delegate, action: target.checked ? 'delegate' : 'undelegate' })).then((r) => { if (r === null) renderPage(); });
    if (target.matches('[data-notify]')) return void setNotifications(target.checked);
    if (target.name === 'name' && !target.value.trim()) return void (target.value = target.defaultValue);
    // A text is saved on leaving its field.
    safely(async () => {
      await (agentShare ? api('/api/agents', { method: 'POST', body: { uid: agentShare, action: 'share', mayShare: target.value } }) : api('/api/profile', { method: 'PATCH', body: { [target.name]: target.value } }));
      target.defaultValue = target.value; // the page follows again
      await refresh();
      showToast('Saved');
    }, 'Not saved. Try again');
  });
  element('me-page').addEventListener('keydown', (event) => { if (event.key === 'Enter' && event.target.matches('input') && !event.isComposing && event.keyCode !== 229) event.target.blur(); }); // Enter leaves the field
  elements.dialogContent.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.id === 'outcome-form') {
      const form = new FormData(event.target), c = activeConversation();
      const body = { text: form.get('text'), sourceId: event.target.dataset.messageId, ...(form.get('due') ? { due: onClock(Date.parse(form.get('due'))) } : {}),
        ...(c.type === 'group' ? { people: form.getAll('people') } : {}) };
      const at = whereIAm();
      return void safely(async () => {
        const { outcome } = await api(`/api/conversations/${encodeURIComponent(c.id)}/outcomes`, { method: 'POST', body });
        if (at !== whereIAm()) return;
        await refresh();
        closeDialog();
        showCard(outcome.id);
      }, 'That did not work. Try again');
    }
    if (event.target.id === 'change-form') return sendChange(event.target);
    if (event.target.id === 'new-group-form') return void createGroup(event.target);
    if (event.target.id === 'group-name-form') return void renameGroup(event.target);
  });

  element('call-minimize').addEventListener('click', () => toggleCallScreen(false));
  elements.callReturn.addEventListener('click', () => toggleCallScreen(true));
  element('end-call').addEventListener('click', () => endCall());
  element('incoming-call').addEventListener('click', (event) => {
    const accept = event.target.closest('[data-call-accept]'), decline = event.target.closest('[data-call-decline]');
    if (accept) { closeDialog(); acceptCall(accept.dataset.callAccept); }
    if (decline) {
      keepFocus(app.beforeIncoming);
      declineCall(decline.dataset.callDecline);
    }
  });
  // Where the keyboard was before it went to a ringing call, to come back to.
  element('incoming-call').addEventListener('focusin', (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) app.beforeIncoming = event.relatedTarget;
  });
  element('toggle-microphone').addEventListener('click', (event) => {
    if (!app.call) return;
    app.call.muted = !app.call.muted;
    app.call.local.getAudioTracks().forEach((track) => { track.enabled = !app.call.muted; });
    event.currentTarget.classList.toggle('is-active', !app.call.muted);
    event.currentTarget.setAttribute('aria-label', t(app.call.muted ? 'Unmute microphone' : 'Mute microphone'));
  });
  element('toggle-camera').addEventListener('click', (event) => {
    if (!app.call) return;
    app.call.camera = !app.call.camera;
    app.call.local.getVideoTracks().forEach((track) => { track.enabled = app.call.camera; });
    event.currentTarget.classList.toggle('is-active', app.call.camera);
    event.currentTarget.setAttribute('aria-pressed', String(app.call.camera));
    for (const uid of app.call.peers.keys()) sendSignal(uid, { camera: app.call.camera });
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('#mention-picker, #message-input')) hideMentionPicker();
    if (!event.target.closest('#plus-panel, #plus-button')) togglePlus(false);
    if (!event.target.closest('.is-touched, #menu-popover')) elements.messageFlow.querySelector('.is-touched')?.classList.remove('is-touched');
    if (
      !elements.menu.hidden &&
      !elements.menu.contains(event.target) &&
      !event.target.closest('#new-chat-button, [data-message-action="more"], [data-goal-agent]')
    ) {
      closePopover();
    }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const contactSearch = element('contact-search');
      if (place() === 'contacts' && !contactSearch.closest('label').hidden) {
        if (location.hash !== '#contacts') navigateWorkspace('#contacts');
        contactSearch.focus();
        return;
      }
      // A short address book has no search field; the Chats search finds people too.
      if (!onChats()) navigateWorkspace('');
      closeChat();
      elements.conversationSearch.focus();
    }
    if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) { // an input method's own Escape only drops its suggestion
      if (elements.dialog.open) return; // it closes itself, and nothing under it
      if (event.target === elements.messageSearch) return closeChatSearch();
      if (event.target.closest?.('#details-pane')) return elements.details.querySelector('[data-details-action="close"]').click();
      // From among the messages to the message box: Tab passes every control of every message on the way, hundreds in a long chat.
      if (elements.menu.hidden && event.target.closest?.('#message-flow')) elements.messageInput.focus();
      const bare = !app.recording && elements.menu.hidden && element('mention-picker').hidden && !app.goal && !app.replyToId && !app.editingMessageId && !app.attachment && !elements.messageInput.value;
      if (elements.menu.hidden) stopRecording();
      if (!elements.plusPanel.hidden) {
        togglePlus(false);
        element('plus-button').focus();
      } else if (app.goal && elements.menu.hidden && event.target === elements.messageInput) closeGoal();
      // Out of a box with nothing in it and nothing brought along, back to my chats.
      else if (bare && !phoneLayout() && [elements.messageInput, elements.composer].includes(event.target)) toItsRow();
      hideMentionPicker();
      closePopover();
    }
  });
}

// iOS keeps the page height when the keyboard opens; fit the app to what is visible so the composer stays above it.
// Android resizes the page itself (interactive-widget=resizes-content). shortcut: not tried on a real iPhone.
function fitKeyboard() {
  if (platform !== 'ios' || !window.visualViewport) return;
  visualViewport.addEventListener('resize', () => {
    const open = innerHeight - visualViewport.height > 120, root = document.documentElement;
    root.style.setProperty('--app-height', open ? `${visualViewport.height}px` : '100dvh');
    root.classList.toggle('keyboard-open', open);
    if (open) scrollTo(0, 0);
  });
}

// Who of these has an AI assistant, and what such a one sees: said to whoever comes to their chat.
const haveAgents = (names) => (names.length === 1 ? t('{name} has an AI assistant, which sees only the lines {name} gives it.', { name: names[0] })
  : t('{names} have AI assistants of their own, which see only the lines the {count} give them.', { names: t('{a} and {b}', { a: listNames(names.slice(0, -1)), b: names.at(-1) }), count: ['two', 'three', 'four', 'five', 'six'][names.length - 2] ?? names.length }));
// What a link opens, before anyone says yes to it: whose chat it is, who asks, and once, whose agents read there
// (docs/CARD_AND_CHAT.md, section 8). `h`: the heading it needs where it stands.
function invitation({ by, chat }, h) {
  const { readers = [] } = chat ?? {}, asks = escapeHtml(t(chat ? '{name} invited you to this group' : '{name} would like to chat with you', { name: by.name }));
  return `<div class="invitation">${avatarMarkup(chat?.people > 1 ? chat : by)}<${h}>${chat ? `${escapeHtml(chat.title)}${countOf(chat.people)}` : asks}</${h}>${chat ? `<p>${asks}</p>` : ''}
    ${readers.length ? `<p>${wholeWords(haveAgents(readers))}</p>` : ''}</div>`;
}

// Someone opened an invite link without being signed in: they join with a name, and a photo if they like, and this device keeps them
// signed in. The link stays in the address until then: a phone may load the page again when they come back from its camera.
// `first`: a link of the server that nobody is on yet.
async function showJoin(token, first) {
  if (first) speakAsBrowser();
  const info = first ?? await api(`/api/invites/${encodeURIComponent(token)}`).catch((error) => { if (error.status !== 404) throw error; });
  if (!info) return deadLink('Ask the friend who sent it for another.');
  elements.boot.innerHTML = `${notHere()}${first ? `<div class="invitation"><h1>${t('Nobody is here yet. You are the first')}</h1></div>` : invitation(info, 'h1')}
    <form class="join-form" id="join-form">
      <label class="form-field"><span>${t('Profile photo')}</span><input class="sr-only" type="file" accept="image/*"><span class="avatar" id="join-face">${icon('image')}</span></label>
      <label class="form-field"><span>${t('What do friends call you')}</span><input class="form-input" name="name" required maxlength="40" autocomplete="nickname" aria-describedby="login-error"></label>
      <p id="login-error" role="alert"></p>
      <button class="primary-button" type="submit">${t(first ? 'Come in' : info.chat ? 'Join the group' : 'Start chatting')}</button></form>
    <small>${t('No sign-up')}</small>`;
  focusAt(elements.boot.querySelector('h1')); // a screen reader begins there
  const form = element('join-form'), told = element('login-error');
  let photo = null;
  form.addEventListener('change', ({ target }) => {
    if (!target.files?.[0]) return;
    photo = smallPhoto(target.files[0]);
    photo.then((small) => { element('join-face').innerHTML = `<img src="${URL.createObjectURL(small)}" alt="">`; told.textContent = ''; }, (error) => { photo = null; told.textContent = t(error.message); });
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = new FormData(form).get('name').trim();
    try {
      const small = await photo, r = first ? await signInWith({ link: token, name }, atTheDoor()) : await api(`/api/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: { name, device: thisDevice, once: atTheDoor() }, signal: AbortSignal.timeout(15_000) });
      localStorage.removeItem('weyuna.once');
      // A new account keeps the language its join page was in, so the chat does not switch to English once they have joined.
      if (language !== 'en') await api('/api/settings', { method: 'PATCH', body: { language } }).catch(() => {});
      const lost = small && await api('/api/profile/photo', { method: 'PUT', body: small }).then(() => false, () => true);
      history.replaceState(history.state, '', location.pathname);
      // The chat opens in this page, which was tapped: Safari's Back passes over what a page put into history by itself, so after a
      // reload it left Weyuna instead of closing the chat. The language is put on from the start, as in a page just loaded.
      setLanguage('en');
      await begin(r.conversationId);
      if (lost) showToast('Your photo did not arrive. Choose it once more under Me', 'error');
    } catch (error) {
      // A name that is taken is most likely their own, from another phone or computer: this one cannot know them.
      told.textContent = error.status !== 409 ? t(reasonOf(error, 'Could not join'))
        : t('There is a {name} here already. If that is not you, choose another name, so that friends can tell you apart. If it is you, tap Me > Privacy and account > Use on another phone or computer where you were before, and open that link here.', { name });
      told.scrollIntoView({ block: 'nearest' }); // large text, or the keyboard over it
    }
  });
}

// What this browser keeps for whoever is in, once they are not.
const forget = () => ['theme', 'drafts', 'told', 'host', 'heard'].forEach((name) => localStorage.removeItem(`weyuna.${name}`));

function speakAsBrowser() {
  if (!navigator.language?.startsWith('zh')) return;
  setLanguage('zh-CN');
  document.documentElement.lang = 'zh-CN';
}

// Said before anybody comes in: a link sent in WeChat opens in WeChat.
const notHere = () => (inWeChat(navigator.userAgent) ? `<p class="not-here">${t('Tap ··· at the top and open this in your browser. If you come in inside WeChat, your browser will not know you.')}</p>` : '');

const deadLink = (next = 'Get another where you are in: Me > Privacy and account > Use on another phone or computer.') => {
  elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64"><h1>${t('This link no longer works')}</h1><span>${t(next)}</span>`;
};

// A link somebody made to come in on another phone or computer. Only a tap here signs in: a friend it was sent to by mistake reads
// that it is not for them, and whoever is in on this browser reads that they will be out.
function showComeIn(token, { name, here, last, ...face }) {
  speakAsBrowser();
  const say = (...lines) => lines.filter(Boolean).map((line) => escapeHtml(t(line, { name, here }))).join('<br>');
  elements.boot.innerHTML = `${notHere()}<div class="invitation">${avatarMarkup(face)}<h1>${escapeHtml(name)}</h1><p>${say('{name} made this link for their own use.', 'If you are not {name}, leave it.')}</p></div>
    ${here ? `<span>${say('{here} is in here now.', 'When you come in, {here} is signed out.', last && 'Without a sign-in file there is no way back for {here}.')}</span>` : ''}
    <div class="join-form"><button class="primary-button" type="button" id="come-in">${t('Come in')}</button>
    ${here ? `<button class="secondary-button" type="button" id="stay-out">${t('Not now')}</button>` : ''}</div>
    <small id="login-error" role="alert"></small>`;
  focusAt(elements.boot.querySelector('h1'));
  const go = () => {
    history.replaceState(history.state, '', location.pathname);
    setLanguage('en'); // as in a page just loaded
    return begin();
  };
  element('stay-out')?.addEventListener('click', go);
  element('come-in').addEventListener('click', async ({ target }) => {
    target.disabled = true;
    try {
      await signInWith({ link: token }, atTheDoor());
      localStorage.removeItem('weyuna.once');
      if (here) forget();
      localStorage.setItem('weyuna.madeUpSeen', '1'); // they know it from where they come from
      await go();
    } catch (error) {
      if (error.status === 404) return deadLink();
      target.disabled = false;
      element('login-error').textContent = t(reasonOf(error, 'Could not sign in'));
    }
  });
}

// This browser does not know who it is: a link from where they are still in brings them back, or the sign-in file where they are in
// nowhere. An app on an iPhone's home screen has no address to open a link in, so it is pasted. The demo offers its people instead.
function showSignIn(people, ended) {
  elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64"><h1>Weyuna</h1>${ended ? `<span>${t('You are signed out here.')}</span>` : ''}
    ${people ? `<span>${t('Demo mode: choose who you are.')}</span>
    <span class="demo-people">${people.map((p) => `<a class="demo-person" href="/api/demo-login?as=${encodeURIComponent(p.uid)}&lang=${language}">${escapeHtml(t('Continue as {name}', { name: p.name }))}</a>`).join('')}</span>`
    : `<span>${t('First time here? Open the link a friend sent you.')}</span>
      <label class="form-field"><span>${t('If you have been here, tap Me > Privacy and account > Use on another phone or computer where you are still in, and paste the link here.')}</span>
      <input class="form-input" id="login-link" inputmode="url" autocomplete="off" placeholder="https://" aria-describedby="login-error"></label>`}
    <label class="secondary-button login-key">${t('Choose sign-in file')}<input type="file" id="login-key" accept=".key"></label>
    <small id="login-error" role="alert"></small>`;
  const told = element('login-error');
  element('login-link')?.addEventListener('input', ({ target }) => {
    const [, link] = /[?&]((?:device|invite)=[\w-]{22,43})/.exec(target.value) ?? [];
    if (link) location.search = link;
  });
  element('login-link')?.addEventListener('change', ({ target }) => { told.textContent = target.value ? t('That is not a link to come in with') : ''; });
  element('login-key').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 256) throw new Error('Choose a Weyuna .key file');
      const key = (await file.text()).trim();
      await signInWith({ key });
      location.reload();
    } catch (err) { told.textContent = t(reasonOf(err, 'Could not sign in')); e.target.value = ''; }
  });
}

// Signed in already: one tap joins the group, or opens the chat with the person who shared their link.
async function acceptInvite(token) {
  const info = await safely(() => api(`/api/invites/${encodeURIComponent(token)}`).catch((error) => { if (error.status !== 404) throw error; return { ended: true }; }), 'Could not join');
  if (!info) return;
  if (info.ended) return showToast('This link has ended', 'note');
  if (info.conversationId) return selectConversation(info.conversationId); // I am in that chat already
  openDialog(`${invitation(info, 'h2')}
    <div class="dialog-actions"><button class="secondary-button" type="button" data-dialog-action="close">${t('Not now')}</button>
    <button class="primary-button" type="button" id="accept-invite">${t(info.chat ? 'Join the group' : 'Start chatting')}</button></div>`);
  element('accept-invite').addEventListener('click', () => safely(async () => {
    const r = await api(`/api/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: {} });
    await load();
    selectConversation(r.conversationId);
  }, 'Could not join'));
}

async function initialize() {
  window.started = true; // public/theme.js
  sessionStorage.removeItem('weyuna.tries');
  hydrateIcons();
  fitKeyboard();
  bindApp();
  element('conversation-search').title = shortcut(platform, 'K');
  const opened = new URLSearchParams(location.search).get('open') ?? sessionStorage.getItem('weyuna.open');
  if (opened) {
    localStorage.setItem('weyuna.activeConversation', opened);
    const query = new URLSearchParams(location.search);
    query.delete('open');
    history.replaceState(history.state, '', `${location.pathname}${query.size ? `?${query}` : ''}${location.hash}`);
  }
  bindStaticEvents();
  // Loaded again with a chat or a dialog open: neither is now, so the first Back would do nothing.
  if (history.state?.layer) { app.skipPops = 1; history.go(-history.state.depth); }
  await begin(opened);
}

// With the language and the clock of this device: the made-up friends on a server of one's own begin by those of its owner's first sign-in.
const thisDevice = deviceName(navigator.userAgent, navigator.maxTouchPoints);
const signInWith = (by, once) => api('/api/login', { method: 'POST', signal: AbortSignal.timeout(15_000), body: { ...by, once, device: thisDevice, language: navigator.language?.startsWith('zh') ? 'zh-CN' : 'en', offset: new Date().getTimezoneOffset() } });
// A word that this browser alone knows, until it hears that it was let in: on a bad line the answer gets lost, and whoever taps again, or opens
// the link once more, is not kept out by their own name.
function atTheDoor() {
  const word = localStorage.getItem('weyuna.once') ?? [...crypto.getRandomValues(new Uint8Array(16))].map((v) => v.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('weyuna.once', word);
  return word;
}

// Shows the app to whoever is signed in, or asks who this is. `opened`: the chat they came for.
async function begin(opened) {
  // It stays in the address until it is used, so Try again still has it.
  const query = new URLSearchParams(location.search), invite = query.get('invite'), own = query.get('device'), taken = () => history.replaceState(history.state, '', location.pathname);
  const ended = sessionStorage.getItem('weyuna.ended'), door = elements.boot.querySelector('button');
  // Present only when the server runs with --demo and this browser is on the same computer.
  const demo = api('/api/demo').then((v) => v.people, () => null);
  // No answer at all, not even a no: a computer that is asleep. Should one come after all, the page begins again.
  let late = false;
  const slow = setTimeout(() => { late = true; couldNotOpen({ offline: true }); }, 5000);
  demo.then(() => clearTimeout(slow));
  try {
    const link = own && await api(`/api/devices/link/${encodeURIComponent(own)}`).catch((error) => { if (error.status !== 404) throw error; });
    if (link?.first) return showJoin(own, link);
    if (link && !link.mine) return showComeIn(own, link);
    await loadState().catch(async (error) => {
      const key = error.status === 401 && localStorage.getItem('weyuna.key');
      if (!key) throw error;
      // Older versions kept the key itself here. It is handed in once, for a cookie. shortcut: goes when no browser has one left.
      await signInWith({ key }).catch((e) => { if (e.status === 401) localStorage.removeItem('weyuna.key'); throw e; });
      localStorage.removeItem('weyuna.key');
      await loadState();
    });
    if (late) return location.reload();
    sessionStorage.removeItem('weyuna.asked');
    app.demo = await demo;
    renderWorkspace();
    connectEvents();
    elements.boot.hidden = true;
    elements.app.hidden = false;
    if (elements.messageInput.value) resizeComposer(); // a draft kept from before the reload, measured now that it is on screen
    requestAnimationFrame(() => scrollToLatest(true));
    // Arriving for one chat (a join or a notification) opens it, on phones too, instead of the list or the demo guide.
    if (opened && conversationById(opened)) selectConversation(opened);
    else backAtChat();
    followClock();
    setInterval(followClock, 30_000);
    for (const key of ['weyuna.ended', 'weyuna.open']) sessionStorage.removeItem(key); // not before: signing in by hand comes first, and loads the page again
    if (ended === 'file') showToast('That file expired. Choose it again.', 'error');
    if (own) taken(); // whoever is in here already needs no link
    if (invite) { taken(); acceptInvite(invite); }
    // The guide is for the demo's own people; someone who joined by link sees just their chats.
    else if (inDemo() && !opened) {
      const next = sessionStorage.getItem('weyuna.demoNext');
      sessionStorage.removeItem('weyuna.demoNext');
      if (DEMO_STEPS[next]?.as === app.data.currentUserId) runDemoStep(DEMO_STEPS[next]);
      else if (next !== null) selectConversation(app.activeConversationId);
      else if (!localStorage.getItem('weyuna.demoGuideSeen')) openDemoGuide();
      localStorage.setItem('weyuna.demoGuideSeen', '1');
    } else tellMadeUp();
    // On a computer the field has no frame: the cursor in it says where to write.
    const from = document.activeElement, adrift = from === document.body || !shown(from); // a control of the door holds it until the next frame
    if (adrift && matchMedia('(pointer: fine)').matches && !phoneLayout() && !elements.dialog.open) elements.messageInput.focus({ preventScroll: true });
    // Where no chat has opened, whoever came through the door begins at the list.
    if (adrift && door && !shown(document.activeElement.closest('.app-shell'))) focusAt(element('chats-heading'));
  } catch (error) {
    if (late && !error.offline) return location.reload();
    if (error.status === 401) {
      speakAsBrowser();
      if (own) return deadLink();
      if (invite) return showJoin(invite).catch(couldNotOpen);
      const people = await demo;
      // The demo opens as Mia without asking. Once only: where the browser keeps no sign-in it would do so for ever.
      if (people && !ended && !sessionStorage.getItem('weyuna.asked')) {
        sessionStorage.setItem('weyuna.asked', '1');
        return location.replace(`/api/demo-login?as=mia&lang=${language}`);
      }
      return showSignIn(people, ended);
    }
    couldNotOpen(error);
  }
}

function couldNotOpen(error) {
  const offline = !navigator.onLine, spoken = keptHost().language, again = () => {
    if (!offline && !error.offline && !error.status) history.replaceState(null, '', location.pathname + location.search); // a page that cannot be drawn keeps nobody from the rest
    location.reload();
  };
  if (!offline && !error.offline) console.error('Weyuna could not start', error);
  if (spoken) setLanguage(document.documentElement.lang = spoken);
  else speakAsBrowser();
  const [head, more] = offline ? [t('You are offline'), t('Weyuna opens when this device is back online.')] : (error.offline && noAnswer()) || [t('Could not open Weyuna'), t(reasonOf(error, ''))];
  elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64">
    <h1>${escapeHtml(head)}</h1><span>${escapeHtml(more)}</span>
    <button class="primary-button" id="retry-boot">${t('Try again')}</button>`;
  element('retry-boot').addEventListener('click', again);
  if (offline) addEventListener('online', again, { once: true });
  else if (error.offline) app.asking ??= setInterval(() => document.hidden || api('/api/health', { signal: AbortSignal.timeout(4000) }).then(again, () => {}), 5000); // it opens by itself once that computer is awake
}

initialize();
