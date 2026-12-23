import { escapeHtml, firstName, mentionAt, mentionChoices, mentionsIn, richText, speakerView, withNames } from './chat-view.js';
import { bindShell, language, listNames, setLanguage, t, zh } from './i18n.js';
import { PLATFORMS, browserOf, installSteps, platformOf, shortcut } from './platform.js';
import { Voice } from './voice.js';

const refreshShell = bindShell(document.body);

// ?platform= previews another system's conventions (the devices page uses it).
const askedPlatform = new URLSearchParams(location.search).get('platform');
const platform = PLATFORMS.includes(askedPlatform) ? askedPlatform : platformOf(navigator.userAgent, navigator.maxTouchPoints);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
document.documentElement.dataset.platform = platform;
// Until the account's language arrives, the boot line follows the device, as the sign-in page does; the interface language is left as is.
if (navigator.language?.startsWith('zh')) document.querySelector('#boot-screen span').firstChild.data = zh['Opening your chats...'];

const iconPaths = {
  chat: '<path d="M12 4a8.5 8 0 0 0-7.3 12.1L3.5 20l4.1-1.15A8.5 8 0 1 0 12 4Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.7 19.7 0 0 1-8.59-3.05 19.4 19.4 0 0 1-6-6A19.7 19.7 0 0 1 2.18 4.3 2 2 0 0 1 4.17 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.69 2.8a2 2 0 0 1-.45 2.11L8.14 9.9a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.33 1.84.56 2.8.69A2 2 0 0 1 22 16.92Z"/>',
  bookmark: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M10.6 4.9L10.8 2.5L13.2 2.5L13.4 4.9L16 6L17.9 4.4L19.6 6.1L18 8L19.1 10.6L21.5 10.8L21.5 13.2L19.1 13.4L18 16L19.6 17.9L17.9 19.6L16 18L13.4 19.1L13.2 21.5L10.8 21.5L10.6 19.1L8 18L6.1 19.6L4.4 17.9L6 16L4.9 13.4L2.5 13.2L2.5 10.8L4.9 10.6L6 8L4.4 6.1L6.1 4.4L8 6z"/>',
  compose: '<path d="M20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5"/><path d="M18.4 3.6a2 2 0 0 1 2.9 2.9L13 14.8l-3.8.9.9-3.8Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  'arrow-left': '<path d="m15 18-6-6 6-6"/>',
  video: '<path d="M15 10 21 6v12l-6-4"/><rect x="3" y="5" width="12" height="14" rx="2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  paperclip: '<path d="m21.44 11.05-8.49 8.49a6 6 0 0 1-8.49-8.49l8.49-8.49a4 4 0 0 1 5.66 5.66l-8.5 8.49a2 2 0 0 1-2.83-2.83l7.79-7.78"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  pin: '<path d="M12 17v5M5 17h14M7 3h10l-2 6 3 4H6l3-4Z"/>',
  'volume-off': '<path d="M11 5 6 9H2v6h4l5 4Z"/><path d="m23 9-6 6M17 9l6 6"/>',
  archive: '<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/>',
  x: '<path d="m18 6-12 12M6 6l12 12"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-up': '<path d="m6 15 6-6 6 6"/>',
  reply: '<path d="m9 17-5-5 5-5"/><path d="M20 18a7 7 0 0 0-7-7H4"/>',
  forward: '<path d="m14 5 7 7-7 7v-4C8 15 5 17 3 20c0-8 5-12 11-11Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  agent: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M9.5 10.8v2.4M14.5 10.8v2.4"/>',
  'check-double': '<path d="m3 12 4 4L17 6M9 12l4 4 8-10"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.07.07l3-3A5 5 0 0 0 13 3L11.3 4.7M14 11a5 5 0 0 0-7.07-.07l-3 3A5 5 0 0 0 11 21l1.7-1.7"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  alert: '<path d="M10.3 3.6 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  waves: '<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>',
  channel: '<path d="M4 10a8 8 0 0 1 13.66-5.66L20 6.68M20 14a8 8 0 0 1-13.66 5.66L4 17.32"/><path d="M20 3v4h-4M4 21v-4h4"/><circle cx="12" cy="12" r="3"/>',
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
  chatAvatar: element('chat-avatar'),
  chatTitle: element('chat-title'),
  chatStatus: element('chat-status'),
  messageFlow: element('message-flow'),
  messageScroller: element('message-scroller'),
  messageInput: element('message-input'),
  messageForm: element('message-form'),
  sendButton: element('send-button'),
  pinnedStrip: element('pinned-strip'),
  pinnedPreview: element('pinned-preview'),
  typing: element('typing-indicator'),
  typingName: element('typing-name'),
  replyBanner: element('reply-banner'),
  replyName: element('reply-name'),
  replyText: element('reply-text'),
  attachmentPreview: element('attachment-preview'),
  outbox: element('outbox'),
  fileInput: element('file-input'),
  emojiTray: element('emoji-tray'),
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
  expandedNegotiations: new Set(),
  catchup: null,
  skipPops: 0,
  goBack: 0,
  declinedCalls: new Set(),
  data: null,
  activeConversationId: null,
  filter: 'all',
  search: '',
  searchResults: { conversations: [], messages: [], users: [] },
  messageSearch: '',
  replyToId: null,
  editingMessageId: null,
  attachment: null,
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
  const a = app.data.agents.find((v) => v.uid === id);
  return a && { id, name: a.displayName, ownerUid: a.ownerUid, avatar: a.displayName[0].toUpperCase(), color: userById(a.ownerUid)?.color, type: 'agent' };
}

// Whose an account is: an agent's ID names its owner, and a person is their own.
const ownerOf = (uid) => uid.split('/')[0];

// An agent goes by its owner's name: "Mia's dots", or just "dots" when it is mine. Its ID says both, so an agent I never met
// (one whose message someone forwarded here, or that left my chats) is named too.
function agentLabel(uid) {
  const [owner, name] = uid.split('/');
  return !name ? uid : owner === app.data.currentUserId ? name : t("{owner}'s {name}", { owner: firstName(personName(owner)), name });
}

// An agent's name, which opens its profile.
const profileLink = (uid, name = agentLabel(uid)) => `<button class="author-link" data-agent-profile="${escapeHtml(uid)}">${escapeHtml(name)}</button>`;
// A mention as it is read, and a message's words with its mentions read so.
const mentionName = (uid) => (uid.includes('/') ? agentLabel(uid) : personName(uid));
const wordsOf = (message) => withNames(message.text, message.negotiationId ? inTalk(message) : message.mentions, mentionName);
// A turn in a talk names anyone of that talk, without mentioning them to the chat.
const inTalk = ({ conversationId, negotiationId }) => (conversationById(conversationId)?.negotiations.find((n) => n.id === negotiationId)?.parties ?? []).flatMap((uid) => [uid, ownerOf(uid)]);
// Everyone I can mention here, for what I write. An edit keeps the mentions the message had, also of someone who has left, and adds none:
// the others here still count for whether a name is one person's.
// A name I picked goes on counting if its owner takes another while I write, unless someone else here goes by it now.
const namesPicked = new Map();
const mentionable = (c, edited) => [...new Set([...(edited?.mentions || []), ...(c.type === 'channel' ? [] : [...c.memberIds.filter((uid) => uid !== app.data.currentUserId), ...(c.openAgents || [])])])]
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

// People (never agents) whose read position has reached this message.
function readState(message) {
  // Whoever shares no read receipts has no entry in `reads`, so nothing is said of them.
  const c = conversationById(message.conversationId), others = c.memberIds.filter((uid) => uid !== ownerOf(message.senderId) && uid in (c.reads ?? {}));
  const read = others.filter((uid) => c.reads[uid] >= message.seq);
  return { others, read, all: others.length > 0 && read.length === others.length };
}

// Availability notes lapse on their own; the server also drops them, but a page can sit open past `until`.
function activeStatus(user) {
  const st = user?.status;
  return st && (!st.until || Date.parse(st.until) > Date.now()) ? st : null;
}

function statusText(st) {
  if (!st) return '';
  const until = st.until && formatMoment(st.until);
  return until ? t('{text} · until {time}', { text: st.text, time: until }) : st.text;
}

// Before its first reply there is no time to promise, so nothing is said.
function replySpeed(a) {
  const ms = a.typicalReplyMs;
  const speed = ms == null ? '' : ms < 60_000 ? t('Usually replies within a minute')
    : ms < 3_600_000 ? t('Usually replies within {count} min', { count: Math.ceil(ms / 60_000) }) : t('Usually replies within {count} h', { count: Math.ceil(ms / 3_600_000) });
  return [!a.online && t('Not connected'), speed].filter(Boolean).join(' · ');
}

// For a direct chat: the other person's note, and who answers for them while they are away. Who answers comes first:
// a narrow header cuts the end, and that is the part a person can act on.
function presenceLine(c) {
  if (c.type !== 'direct') return null;
  const other = userById(c.memberIds.find((uid) => uid !== app.data.currentUserId));
  if (!other) return null;
  const st = activeStatus(other);
  const base = st ? statusText(st) : t(other.online ? 'online' : 'offline');
  const delegate = app.data.agents.find((a) => a.ownerUid === other.id && a.delegate && a.online && c.openAgents?.includes(a.uid)); // one that is gone answers nobody
  return delegate && (!other.online || st?.busy) ? [t('{name} answers for now', { name: agentLabel(delegate.uid) }), base, replySpeed(delegate)].filter(Boolean).join(' · ') : base;
}

// One wording per tier wherever it shows (My agents, the consent page, the profile), so it speaks of the owner, not of "you".
const TIER_ABILITIES = { reply: 'Answers only when someone asks it', speak: 'Answers, and speaks up on its own', contact: 'Speaks up, and contacts people its owner knows' };

// The agents I keep away in a chat, which only I am sent: `chatId` where I asked for the owner in person, none for a block.
const keptIn = (c) => app.data.agentBlocks.filter((h) => !h.chatId || h.chatId === c.id);

const chatsRead = (uid) => app.data.conversations.filter((c) => c.openAgents?.includes(uid)).map((c) => conversationView(c).title);

function openAgentProfile(uid) {
  const a = app.data.agents.find((v) => v.uid === uid);
  if (!a) return;
  const owner = personName(a.ownerUid), own = a.ownerUid === app.data.currentUserId;
  // Someone else's agent that I meet in the chat on screen (it reads the chat, wrote in it, or is in a talk of mine there):
  // I can ask for its owner instead, here, where every mention of the agent leads; and take that back in the same place.
  const c = !own && !onContactsPage() && activeConversation();
  const here = c && chatOnScreen(c.id) && c.type !== 'channel' && c.memberIds.includes(a.ownerUid) && (c.openAgents?.includes(uid)
    || c.negotiations.some((n) => n.parties.includes(uid)) || conversationMessages(c.id).some((m) => m.senderId === uid && !m.privateTo)) ? c : null;
  const first = firstName(owner), blocked = app.data.agentBlocks.find((h) => h.uid === uid && !h.chatId),
    asked = here && app.data.agentBlocks.find((h) => h.chatId === here.id && ownerOf(h.uid) === a.ownerUid);
  const stopped = (blocked || asked)?.stopped ? `<p class="dialog-subtitle">${escapeHtml(t("Your agent's talk with it was stopped."))}</p>` : '';
  const person = blocked ? `<p class="dialog-subtitle">${escapeHtml(t('You blocked {who}. It cannot answer or mention you in any chat.', { who: agentLabel(uid) }))}</p>${stopped}
      <div class="dialog-actions"><button class="secondary-button" type="button" data-unblock="${escapeHtml(uid)}">${t('Undo')}</button></div>`
    : asked ? `<p class="dialog-subtitle">${escapeHtml(t('You asked for {name}, who has been told. Until {name} writes in this chat, no agent of theirs can answer or mention you here.', { name: first }))}</p>${stopped}
      <div class="dialog-actions"><button class="secondary-button" type="button" data-ask-owner="${escapeHtml(uid)}" data-chat="${escapeHtml(here.id)}" data-undo>${t('Undo')}</button></div>`
    : `<p class="dialog-subtitle">${escapeHtml(t('{name} answers for what it says and can retract it.', { name: owner }))}</p>
      ${here && !a.revoked ? `<div class="dialog-actions"><button class="secondary-button" type="button" data-ask-owner="${escapeHtml(uid)}" data-chat="${escapeHtml(here.id)}">${escapeHtml(t('Ask for {name}', { name: first }))}</button></div>` : ''}`;
  // My own agent speaks of me as "you"; who answers for an agent is news only to other people.
  const abilities = [TIER_ABILITIES[a.tier],
    a.delegate && (own ? t('Answers for you while you are away') : t('Answers for {name} while they are away', { name: owner }))].filter(Boolean);
  openDialog(`${own ? `<span class="dialog-kicker">${t('Your agent')}</span>` : ''}
    <h2>${escapeHtml(agentLabel(uid))}</h2>
    <p class="dialog-subtitle">${escapeHtml([uid, a.revoked ? t('Removed') : replySpeed(a), a.demo && t('Scripted demo')].filter(Boolean).join(' · '))}</p>
    ${a.revoked ? '' : `<h3>${t('What it can do')}</h3><ul class="agent-abilities">${abilities.map((v) => `<li>${escapeHtml(t(v))}</li>`).join('')}</ul>
    <h3>${t('Chats it is in with you')}</h3><p>${chatsRead(uid).map(escapeHtml).join(' · ') || t('None')}</p>`}
    ${own ? '' : person}`, () => openAgentProfile(uid));
}

function shortByline(message) {
  const who = speaker(message);
  return who.role && who.mine ? `${who.role} ${who.name}` : who.name;
}

// In a list of people, "offline" on every row tells nobody anything; only someone online is called out.
function handleLine(user) {
  return `@${user.username}${user.online ? ` · ${t('online')}` : ''}`;
}

function conversationById(id) {
  return app.data.conversations.find((conversation) => conversation.id === id);
}

// Messages by ID, by chat (oldest first) and the IDs answered, built once per update. The client never changes
// app.data.messages in place: every update replaces app.data, so a new array, or a new length, means a rebuild.
let messageIndex = { list: null, size: -1 };
function indexed() {
  const list = app.data.messages;
  if (messageIndex.list === list && messageIndex.size === list.length) return messageIndex;
  const byId = new Map(), byChat = new Map(), answered = new Set(), handed = new Map(), settles = new Map();
  // The same order as sorting each chat on its own: a stable sort by time.
  for (const [, m] of list.map((v) => [Date.parse(v.createdAt), v]).sort((a, b) => a[0] - b[0])) {
    byId.set(m.id, m);
    if (!byChat.has(m.conversationId)) byChat.set(m.conversationId, []);
    byChat.get(m.conversationId).push(m);
    if (m.replyToId) answered.add(m.replyToId);
    // My requests to my agent to settle a message with whoever asked (only I am sent them): the latest for each message, and all in a chat.
    if (m.assist?.kind === 'settle') {
      handed.set(m.assist.targetId, m.assist);
      settles.set(m.conversationId, [...(settles.get(m.conversationId) || []), m]);
    }
  }
  return (messageIndex = { list, size: list.length, byId, byChat, answered, handed, settles, asks: new Map() });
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
      color: other?.color || conversation.color,
      online: Boolean(other?.online),
      status: t(other?.online ? 'online' : 'offline'),
      user: other,
    };
  }
  return {
    title: conversation.title,
    initials: conversation.avatar || conversation.title.slice(0, 2).toUpperCase(),
    color: conversation.color || '#6877df',
    online: false,
    status:
      conversation.type === 'channel'
        ? t('{count} subscribers', { count: formatNumber(conversation.subscribers || conversation.memberIds.length) })
        : t('{count} members', { count: conversation.memberIds.length }),
  };
}

function avatarMarkup(view) {
  const initials = escapeHtml(view.avatar || view.initials || view.name?.slice(0, 2) || '?');
  const color = safeColor(view.color);
  const online = view.online ? '<span class="avatar-online"></span>' : '';
  // Initials only repeat the name beside them, so screen readers skip them.
  return `<span class="avatar${view.ownerUid ? ' is-agent' : ''}" style="--avatar-color:${color}" aria-hidden="true">${initials}${online}</span>`;
}

function formatNumber(value) {
  return new Intl.NumberFormat(language, { notation: value >= 10_000 ? 'compact' : 'standard' }).format(value);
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
  if (date >= startOf(today.getDate() - 1)) return t('Yesterday');
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', ...yearOf(iso) }).format(date);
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

function formatDay(iso) {
  const date = new Date(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return t('Today');
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return t('Yesterday');
  return new Intl.DateTimeFormat(language, { weekday: 'long', month: 'long', day: 'numeric', ...yearOf(iso) }).format(date);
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
  const response = await fetch(path, {
    ...options,
    headers,
    body: options.body && !raw ? JSON.stringify(options.body) : options.body,
  }).catch(() => { throw Object.assign(new Error('Could not reach Weyuna. Check the connection and try again.'), { offline: true }); });
  const isJson = response.headers.get('content-type')?.includes('application/json');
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
let lastAsked;
function api(path, options = {}) {
  const asked = options.method === 'POST' && !(options.body instanceof Blob) && JSON.stringify([path, options.body]);
  if (!asked) return request(path, options);
  if (lastAsked?.asked === asked && performance.now() - lastAsked.at < 5000) return lastAsked.answer;
  const now = lastAsked = { asked, at: performance.now(), answer: request(path, options).finally(() => { if (lastAsked === now) lastAsked = null; }) };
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
  toast.className = `toast${type === 'error' ? ' is-error' : ''}`;
  toast.innerHTML = `${icon(type === 'error' ? 'alert' : 'check-circle')}<span>${escapeHtml(message)}</span>`;
  elements.toastStack.append(toast);
  // A dialog covers the page; what is opened after it lies above it. An older browser shows the toast beneath, as before.
  elements.toastStack.hidePopover?.();
  elements.toastStack.showPopover?.();
  say(message);
  setTimeout(() => toast.remove(), 3600);
}

const shown = (el) => el?.isConnected && el.getClientRects().length && !el.closest('[inert]');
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
// redrawn in its place, else to the open chat's name, instead of being lost to the page.
const keepFocus = (target) => focusAt([target, redrawn(target), element('chat-identity')].find(shown));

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

async function safely(action, fallbackMessage = 'The action could not be completed') {
  try {
    return await action();
  } catch (error) {
    console.error(fallbackMessage, error);
    // Offline, the connection line already says so; whatever was being sent stays where it was (a message stays in the box).
    if (!(error.offline && !navigator.onLine)) showToast(reasonOf(error, fallbackMessage), 'error');
    return null;
  }
}

// A line the chat itself keeps, in the reader's language.
function systemLine(message) {
  if (message.system.kind !== 'joined') return t(message.system.kind === 'reads' ? '{name} can now read this chat' : '{name} no longer reads this chat', { name: agentLabel(message.system.uid) });
  if (message.senderId === app.data.currentUserId) return t("You joined with {inviter}'s invite link", { inviter: personName(message.system.by) }); // in the list only
  return message.system.by === app.data.currentUserId ? t('{name} joined with your invite link', { name: personName(message.senderId) })
    : t("{name} joined with {inviter}'s invite link", { name: personName(message.senderId), inviter: personName(message.system.by) });
}

function previewForMessage(message) {
  if (message.system) return systemLine(message);
  if (message.deleted) return message.retractedBy ? t('Retracted by {name}', { name: personName(message.retractedBy) }) : t('Message deleted');
  if (message.call) return callLabel(message.call, message.senderId);
  if (message.text) return wordsOf(message);
  const attachment = message.attachments?.[0];
  if (attachment?.type?.startsWith('image/')) return t('Photo');
  if (attachment?.type?.startsWith('audio/')) return t('Voice message');
  if (attachment) return attachment.name;
  return t('New message');
}

// The length in a recorded voice note's name ("Voice message 00:03.webm"); an audio file someone chose has its own name and none.
const voiceLengths = new Map(); // by address, once a file has said its own (see the loadedmetadata listener)
const voiceLength = (a) => voiceLengths.get(a.url) || (a.type?.startsWith('audio/') && a.name?.match(/\d+:\d{2}/)?.[0]) || '';
// A message is found by its words or by the name of a file it carries, as the server's search does. Not a voice note's:
// the app wrote that, in the sender's language, so "message" would find every one.
const namedFile = (message, q) => (message.attachments || []).find((a) => !voiceLength(a) && a.name?.toLowerCase().includes(q));
const matchesQuery = (message, q) => Boolean(q) && !message.deleted && !message.reminder && (wordsOf(message).toLowerCase().includes(q) || Boolean(namedFile(message, q)));

// What a chat is waiting on me to confirm, and how the list row and the open chat say it.
const waitingOnMe = (conversation) => conversation.outcomes.filter((o) =>
  o.status === 'proposed' && o.required.includes(app.data.currentUserId) && !o.confirmedBy.includes(app.data.currentUserId));
const waitingTitle = (count) => t(count > 1 ? '{count} waiting for you to confirm' : 'Waiting for you to confirm', { count });
// A result I had confirmed that was settled, fell or was done while I was away, or my task whose time has come (`news`, until I
// read the chat), as its row and notification say it.
// So is a talk that someone else declined, stopped or left, or that nobody settled. One that was handed off again since speaks for itself.
const leaverOf = (n) => (n.status === 'stopped' ? n.stoppedBy : n.status === 'declined' ? n.declinedBy : isLive(n) && n.leftBy?.at(-1));
const unsettled = (n) => ['expired', 'unsettled'].includes(n.status);
const tidings = ({ outcomes, negotiations }) => [...outcomes, ...negotiations.filter((n) => (unsettled(n) || ![undefined, null, false, app.data.currentUserId].includes(leaverOf(n))) &&
  (!n.topicId || n === negotiations.findLast((v) => v.topicId === n.topicId)))];
const newsIn = (conversation) => tidings(conversation).find((o) => o.id === conversation.news);
const newsState = (o) => (unsettled(o) && o.parties ? t('Not settled') : o.parties ? t(o.status === 'stopped' ? 'Stopped by {name}' : leaverOf(o) === o.declinedBy ? 'Declined by {name}' : '{name} left', { name: personName(leaverOf(o)) }) : outcomeState(o));
const newsAbout = (o) => (o.parties ? (messageById(o.topicId) ? previewForMessage(messageById(o.topicId)) : talkRequest(o)) : o.text);
const reminded = (o) => o.status === 'agreed' && o.assignee === app.data.currentUserId && o.remindedAt;
const newsLine = (o) => (reminded(o) ? t('Reminder: {text}', o) : o.status === 'agreed' ? t('Agreed: {text}', o) : o.status === 'declined' ? t('Declined by {name}: {text}', { name: personName(o.declinedBy), text: newsAbout(o) })
  : `${newsState(o)}: ${newsAbout(o)}`);
const isLive = (n) => ['pending', 'open'].includes(n.status);
// Cards that need me to act: a result to confirm, or a talk I am invited to and have not joined.
const asksMe = (conversation) => [...waitingOnMe(conversation).map((o) => o.id), ...conversation.negotiations
  .filter((n) => isLive(n) && n.approvedBy && !n.approvedBy.includes(app.data.currentUserId)).map((n) => n.id)];
// A talk that waits on my Approve or Decline. One that starts by itself in 10 minutes waits on nobody, so the list stays quiet about it.
const talkWaitingOnMe = (conversation) => conversation.negotiations.find((n) => asksMe(conversation).includes(n.id) && !n.approveAt?.[app.data.currentUserId]);

// What a chat's row says last, and when that was, which is where the chat stands in the list: its last message; what my agent
// wrote for me alone since, unless I asked for it and have read it; or a result proposed or settled since. What waits on me counts too.
const movedAt = (o) => [o.at, o.agreedAt, o.endedAt, o.doneAt, reminded(o)].filter(Boolean).sort().at(-1);
const later = (a, b) => (b && (!a || b > a) ? b : a);
function latestIn(c) {
  const last = lastMessage(c.id), note = (indexed().byChat.get(c.id) || [])
    .findLast((m) => m.privateTo && (c.unread || !messageById(m.replyToId)?.assist) && !m.held && !m.deleted && !m.negotiationId && m.senderId !== app.data.currentUserId);
  const message = note && !(last?.createdAt > note.createdAt) ? note : last;
  const result = tidings(c).reduce((a, o) => (a && movedAt(a) > movedAt(o) ? a : o), null);
  const joins = c.agentRequests?.find((r) => r.status === 'pending' && r.approver === app.data.currentUserId), talk = talkWaitingOnMe(c);
  return { message, result: result && movedAt(result) > (message?.createdAt ?? '') ? result : null, joins, talk,
    at: [result && movedAt(result), joins?.at ?? (message ? null : c.agentRequests?.at(-1)?.at), talk?.at, c.createdAt].reduce(later, message?.createdAt) };
}

// A search hit shows that message with its sender and time; the chat's own state (unread, pin, mute) stays on its list row.
function renderConversationRow(conversation, hit) {
  const view = conversationView(conversation);
  const latest = hit ? { message: hit, at: hit.createdAt } : latestIn(conversation), { message } = latest;
  // A phone shows the list only while no chat is open, so no row is the open one there.
  const active = conversation.id === app.activeConversationId && !phoneLayout();
  // A decision waiting on me takes the place of the last message, so the list says it without a second badge: a result to
  // confirm, else a talk I am asked to approve (the order notifications use). The chat open beside the list already says it.
  const asked = hit || active ? [] : waitingOnMe(conversation), waiting = asked.length;
  // Then an agent that asks to join and waits for my approval; nobody else can let it in.
  const news = !hit && !active && !waiting && newsIn(conversation);
  const joins = !active && !waiting && !news && latest.joins;
  const talk = !active && !waiting && !news && !joins && latest.talk;
  // A talk that started without me still waits on me to join late; the row says so, as its card does, not that it is only asked for.
  const decision = waiting ? waitingTitle(waiting) : news ? newsLine(news) : joins ? t('{name} wants to join', { name: agentLabel(joins.uid) }) : !talk ? '' : talk.status === 'open'
    ? t('{names} can still join', { names: andNames(talk.parties.filter((uid) => ownerOf(uid) === app.data.currentUserId).map(agentLabel)) })
    : talkRequest(talk);
  // Next, once I have read what is new, what I left unsent there, marked so it cannot be read as a message someone sent.
  const stuck = outboxOf(conversation.id).find((m) => m.stuck), draft = !hit && !active && !decision && !conversation.unread && (stuck ?? draftsFor().get(conversation.id));
  const unsent = draft && ((stuck?.typed ?? draft.text).trim() || (draft.attachment && (draft.attachment.type.startsWith('image/') ? t('Photo') : draft.attachment.name)));
  // My own message is marked by its read tick, so it needs no "You:" as well.
  const mine = !decision && !unsent && !latest.result && !message?.system && message?.senderId === app.data.currentUserId;
  const senderPrefix = message?.senderId && !mine && !message.system && (conversation.type === 'group' || userById(message.senderId)?.type === 'agent')
    ? `${shortByline(message)}: ` : '';
  const preview = decision || (latest.result ? newsLine(latest.result) : '') || `${senderPrefix}${message ? previewForMessage(message)
    : conversation.type !== 'direct' && conversation.createdAt && conversation.ownerUid !== app.data.currentUserId ? t('{name} added you', { name: personName(conversation.ownerUid) }) : t('No messages yet')}`;
  const about = asked.at(-1) ?? (news || (!decision && !unsent && latest.result));
  const metaTime = formatListTime(latest.at);
  const live = joinableCall(conversation.id);
  const kindIcon = conversation.type === 'channel' ? icon('channel', 'conversation-kind-icon')
    : live ? `<span class="is-call" role="img" aria-label="${t('Call in progress')}">${icon(live.type === 'video' ? 'video' : 'phone')}</span>` : '';
  const muted = !hit && conversation.muted ? `<span role="img" aria-label="${t('Muted')}">${icon('volume-off')}</span>` : '';
  const pin = !hit && conversation.pinned ? `<span role="img" aria-label="${t('Pinned')}">${icon('pin')}</span>` : '';
  const read = mine && readState(message).all;
  const outgoingCheck = mine && !message.call ? `<span role="img" aria-label="${t(read ? 'Read' : 'Sent')}">${icon(read ? 'check-double' : 'check')}</span>` : '';

  return `
    <button
      class="conversation-row${active ? ' is-active' : ''}"
      data-conversation-id="${escapeHtml(conversation.id)}"
      ${hit ? `data-message-id="${escapeHtml(hit.id)}"` : ''}
      aria-pressed="${active}"
    >
      ${avatarMarkup(view)}
      <span class="conversation-copy">
        <span class="conversation-topline">
          <strong>${escapeHtml(view.title)}</strong>
          <span class="conversation-kind">${kindIcon}</span>
          <time>${escapeHtml(metaTime)}</time>
        </span>
        <span class="conversation-previewline">
          ${outgoingCheck}${about ? ringMarkup(about) : ''}${unsent ? `<small><b class="is-draft">${t(stuck ? 'Not sent:' : 'Draft:')}</b> ${escapeHtml(unsent)}</small>`
            : `<small${decision ? ' class="is-waiting"' : ''}>${escapeHtml(preview)}</small>`}
          <span class="conversation-indicators">
            ${muted}${pin}
            ${!hit && conversation.mentions ? `<span class="mention-badge" role="img" aria-label="${t("You were mentioned")}">@</span>` : ''}
            ${!hit && conversation.unread ? `<span class="unread-badge" role="img" aria-label="${t('{count} unread', { count: conversation.unread })}">${conversation.unread > 99 ? '99+' : conversation.unread}</span>` : ''}
          </span>
        </span>
      </span>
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
  const agreed = app.data.conversations.flatMap((c) => c.outcomes.filter((o) => ['agreed', 'done'].includes(o.status) && o.text.toLowerCase().includes(q))
    .map((o) => [c, { id: o.sourceId, text: t('{kind}: {state}', { kind: t(OUTCOME_LABELS[o.kind]), state: o.text }), createdAt: settledAt(o) }]))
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
                <span class="conversation-previewline"><small>${escapeHtml(handleLine(user))}</small></span>
              </span>
            </button>`,
        ),
    );
  }
  // Agents the viewer already meets (their own, and those in their chats), by the name people see or by UID; a row opens the profile.
  const agents = app.data.agents.filter((a) => !a.revoked && `${agentLabel(a.uid)} ${a.uid}`.toLowerCase().includes(q));
  if (agents.length) {
    resultMarkup.push(`<div class="list-section-label">${t("Agents")}</div>`);
    resultMarkup.push(...agents.map((a) => `
      <button class="conversation-row" data-agent-profile="${escapeHtml(a.uid)}">
        ${avatarMarkup(userById(a.uid))}
        <span class="conversation-copy">
          <span class="conversation-topline"><strong>${escapeHtml(agentLabel(a.uid))}</strong></span>
          <span class="conversation-previewline"><small>${escapeHtml(a.uid)}</small></span>
        </span>
      </button>`));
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

  // Filters help only once the list is long; a short list shows everything.
  const tabs = document.querySelector('.filter-tabs');
  tabs.hidden = app.data.conversations.filter((c) => !c.archived).length < 6;
  if (tabs.hidden && app.filter !== 'all') return void tabs.querySelector('[data-filter="all"]').click();

  const heardAt = new Map(app.data.conversations.map((c) => [c, latestIn(c).at ?? '']));
  const conversations = app.data.conversations
    .filter((conversation) => !conversation.archived)
    .filter((conversation) => {
      if (app.filter === 'unread') return conversation.unread > 0;
      if (app.filter === 'groups') return ['group', 'channel'].includes(conversation.type);
      return true;
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return heardAt.get(b).localeCompare(heardAt.get(a));
    });

  // Interrupt only for a decision: a message one of my agents is holding for my approval. Everything else waits in My agents.
  // On a computer the chat open beside the list already shows its held messages, so only other chats count.
  // What is held in a talk waits only while the talk is open: once it ended there is nothing left to send.
  const held = app.data.messages.filter((m) => m.held && !m.deleted && ownerOf(m.senderId) === app.data.currentUserId &&
    (!m.negotiationId || conversationById(m.conversationId)?.negotiations.find((n) => n.id === m.negotiationId)?.status === 'open') &&
    (phoneLayout() || m.conversationId !== app.activeConversationId));
  draw(elements.conversationList, (held.length ? `<button class="agent-review" data-review-held="${escapeHtml(held[0].id)}">
      ${escapeHtml(t(held.length === 1 ? '{count} message from your agent needs your approval' : '{count} messages from your agents need your approval', { count: held.length }))}</button>` : '') +
    (conversations.length
    ? conversations.map((conversation) => renderConversationRow(conversation)).join('')
    : `
      <div class="conversation-empty">
        ${icon('chat')}
        <strong>${t("Nothing here yet")}</strong>
      </div>`));
  // The badge counts only chats the list shows; an archived chat stays out of sight until I open it again.
  const unread = app.data.conversations.reduce((total, conversation) => total + (conversation.archived ? 0 : conversation.unread || 0), 0);
  const badge = elements.navUnread.textContent = unread ? (unread > 99 ? '99+' : String(unread)) : '';
  elements.navUnread.parentElement.setAttribute('aria-label', badge ? `${t('Chats')}, ${t('{count} unread', { count: badge })}` : t('Chats'));
  app.unreadTotal = unread;
  // On a phone the list hides behind Back, so Back carries the count of the other chats (a chat that asks me is unread too).
  const elsewhere = unread - (app.data.conversations.find((c) => c.id === app.activeConversationId && !c.archived)?.unread || 0);
  elements.backUnread.textContent = elsewhere ? (elsewhere > 99 ? '99+' : String(elsewhere)) : '';
  elements.mobileBack.setAttribute('aria-label', elsewhere ? t('Back to chats, {count} unread', { count: elements.backUnread.textContent }) : t('Back to chats'));
  syncBadge();
  const me = currentUser();
  elements.profile.textContent = me?.avatar || 'ME';
  elements.profile.style.setProperty('--avatar-color', safeColor(me?.color));
}

function renderHeader() {
  const conversation = activeConversation();
  renderAgentStrip(conversation);
  elements.emptyChat.hidden = Boolean(conversation);
  elements.activeChat.hidden = !conversation;
  if (!conversation) return;
  const view = conversationView(conversation);
  elements.activeChat.dataset.chatType = conversation.type;
  elements.chatAvatar.style.setProperty('--avatar-color', safeColor(view.color));
  elements.chatAvatar.textContent = view.initials;
  if (view.online) {
    const online = document.createElement('span');
    online.className = 'avatar-online';
    elements.chatAvatar.append(online);
  }
  elements.chatTitle.textContent = view.title;
  const live = joinableCall(conversation.id), voice = element('voice-call-button');
  // A group call I could join says who is in it, where the member count was.
  elements.chatStatus.textContent = presenceLine(conversation) ?? (live ? t('In the call: {names}', { names: andNames(live.joined.map(personName)) }) : view.status);
  document.title = `${view.title} · Weyuna`;
  syncBadge();

  // A call I can join here: the call button reads Join (it joins as the call is) and the video button steps aside.
  voice.disabled = element('video-call-button').disabled = conversation.type === 'channel';
  element('video-call-button').hidden = Boolean(live);
  // The call ended under a finger on its way to Join: that press is not a wish to ring everyone.
  if (!live && voice.classList.contains('is-join')) app.joinEnded = Date.now();
  voice.classList.toggle('is-join', Boolean(live));
  voice.setAttribute('aria-label', t(live ? 'Join the call in progress' : 'Start voice call'));
}

const servedUrl = (url) => /^\/(assets|api\/messages)\//.test(url || '');

function attachmentMarkup(attachment) {
  const name = escapeHtml(attachment.name);
  const type = String(attachment.type || '');
  // Only the server's own URLs: a bundled asset, or a file it serves after checking who asks.
  if (!servedUrl(attachment.url)) return '';
  if (type.startsWith('audio/')) {
    // Named in the reader's language with its length; the file name was written by the sender's app, in the sender's language.
    // The length is the name's until the file's own is known (see the loadedmetadata listener).
    const length = voiceLength(attachment);
    const label = length ? `${t('Voice message')} · ${length}` : attachment.name;
    return `<div class="message-attachment voice-attachment"><audio controls preload="metadata" src="${escapeHtml(attachment.url)}" aria-label="${escapeHtml(label)}"${length ? ' data-voice-note' : ''}></audio></div>`;
  }
  if (type.startsWith('video/')) {
    return `<div class="message-attachment"><video controls preload="metadata" src="${escapeHtml(attachment.url)}" aria-label="${name}"></video></div>`;
  }
  if (type.startsWith('image/') && !type.includes('svg')) {
    return `<a class="message-attachment" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener noreferrer" aria-label="${t('Open')} ${name}"><img src="${escapeHtml(attachment.url)}" alt="${name}" loading="lazy" /></a>`;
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

function readTicks(message) {
  const state = readState(message), c = conversationById(message.conversationId);
  const label = t(state.all ? 'Read' : 'Sent');
  const ticks = icon(state.all ? 'check-double' : 'check');
  return c.type === 'group'
    ? `<button class="read-ticks" data-message-action="readers" data-message-id="${escapeHtml(message.id)}" aria-label="${escapeHtml(t('Read by {count} of {total}', { count: state.read.length, total: state.others.length }))}">${ticks}</button>`
    : `<span class="read-ticks" role="img" aria-label="${label}">${ticks}</span>`;
}

function openReaders(id) {
  const { others, read } = readState(messageById(id)), name = (uid) => escapeHtml(personName(uid));
  const unread = others.filter((uid) => !read.includes(uid));
  // "Not yet" only when it is some of them: with nobody or everyone it would repeat the line above.
  openDialog(`<h2>${t("Read by")}</h2>
    <p>${listNames(read.map(name)) || t(app.data.settings.readReceipts === false ? 'You turned off read receipts, so you do not see who has read.' : 'Nobody yet')}</p>
    ${read.length && unread.length ? `<h3>${t("Not yet")}</h3><p>${listNames(unread.map(name))}</p>` : ''}
    <p class="dialog-subtitle">${t("Agents reading a chat never count as read.")} ${t("People who turned off read receipts are not shown.")}</p>`, () => openReaders(id));
}

// assist.voice only tells the agent its answer is read aloud; questions typed in voice mode carry it too, so the line does not say "by voice".
const ASSIST_ASKED = { ask: 'You asked {uid}', catchup: 'You asked {uid} to catch you up', explain: 'You asked {uid} to explain', translate: 'You asked {uid} to translate', draft: 'You asked {uid} to draft a reply' };
const ASSIST_ACTIONS = { explain: 'Explain', translate: 'Translate', draft: 'Draft a reply' };

// shortcut: uses my delegate if open here, else my first open agent; add a chooser when people keep several assistants in one chat.
function assistAgent(c) {
  const mine = ownedAgents().filter((a) => c?.openAgents?.includes(a.uid) && reachable(a)).map((a) => a.uid);
  return mine.includes(app.data.delegate) ? app.data.delegate : mine[0];
}

// Once answered, the private note names the agent, says only I see it, shows what it was about and dismisses both;
// the request line stays only for a question in my own words.
function renderAssistRequest(m) {
  const about = m.assist.targetId ?? m.assist.sourceId, target = about && messageById(about), answered = indexed().answered.has(m.id), agent = ownedAgents().find((a) => a.uid === m.assist.agentUid);
  if (answered ? m.assist.kind !== 'ask' : !agent) return ''; // a revoked agent answers nothing more
  return `<div class="assist-request" id="message-${escapeHtml(m.id)}">${icon('lock')}
    <span>${escapeHtml(t(ASSIST_ASKED[m.assist.kind], { uid: agentLabel(m.assist.agentUid) }))}${answered ? '' : ` · ${t(reachable(agent) ? 'waiting' : 'not connected')}`}</span>
    ${m.assist.kind === 'ask' ? `<span class="assist-question" title="${escapeHtml(m.text)}">${escapeHtml(m.text)}</span>` : ''}
    ${target ? `<button class="assist-target" data-jump-message="${escapeHtml(target.id)}">${escapeHtml(previewForMessage(target))}</button>` : ''}
    ${answered ? '' : `<button class="icon-button small" data-message-action="dismiss" data-message-id="${escapeHtml(m.id)}" aria-label="${t('Dismiss')}">${icon('x')}</button>`}
  </div>`;
}

async function requestAssist(kind, targetId) {
  const c = activeConversation(), since = kind === 'catchup' && app.catchup?.conversationId === c.id ? app.catchup.since : undefined;
  const done = await safely(() => api(`/api/conversations/${encodeURIComponent(c.id)}/assist`,
    { method: 'POST', body: { agentUid: assistAgent(c), kind, targetId, since } }), 'Could not ask your agent');
  if (done && kind === 'catchup') { app.catchup = null; renderAgentStrip(c); }
}

// Voice mode: talk to one of my agents. What I say and what it answers are private notes in this chat.
function openVoice() {
  const c = activeConversation(), uid = assistAgent(c);
  if (!uid || app.voice) return;
  if (app.call) return showToast('Finish the call first', 'error');
  stopRecording({ keep: true });
  closePopover();
  closeDialog();
  const agent = app.data.agents.find((a) => a.uid === uid), screen = element('voice-screen'), name = agentLabel(uid);
  // One way out: the red End button (or Escape, or Back). A chevron at the top would read as the call screen's minimize.
  screen.innerHTML = `<header class="voice-top">${avatarMarkup(userById(uid))}
      <span class="voice-who"><strong>${escapeHtml(name)}</strong><small>${icon('lock')}${escapeHtml(agent?.online || agent?.demo
        ? t('Only you hear this. It is saved as private notes in this chat.') : t('{uid} is not connected, so answers may take a while.', { uid: name }))}</small></span></header>
    <button class="voice-orb" data-voice="orb"></button>
    <p class="voice-state" id="voice-state" aria-live="polite"></p>
    <div class="voice-captions" id="voice-captions" aria-live="polite"></div>
    <form class="voice-type" id="voice-type" hidden><input id="voice-input" maxlength="500" autocomplete="off" aria-label="${escapeHtml(t('Ask {uid} anything', { uid: name }))}"
      placeholder="${escapeHtml(t('Ask {uid} anything', { uid: name }))}"><button class="primary-button" type="submit">${t('Ask')}</button></form>
    <div class="voice-controls">
      <button class="call-control is-active" data-voice="mic">${icon('mic')}</button>
      <button class="call-control" data-voice="type" aria-label="${t('Type instead')}">${icon('compose')}</button>
      <button class="call-control voice-end" data-voice="end" aria-label="${t('End voice mode')}">${icon('x')}</button>
    </div>
    <p class="simulation-note">${escapeHtml(t('Your browser turns speech into text and reads answers aloud; some browsers use an online service for this.'))}</p>`;
  screen.hidden = false;
  openLayer('voice');
  const v = app.voice = { conversationId: c.id, agentUid: uid, waitingFor: null, you: '', agent: '', notice: '' };
  v.session = new Voice({ lang: language === 'zh-CN' ? 'zh-CN' : 'en-US', on: {
    state: renderVoiceState,
    heard: (text, final) => { if (final) voiceAsk(text); else { v.you = text; renderVoiceCaptions(); } },
    level: (x) => screen.style.setProperty('--level', x.toFixed(3)),
    error: (code) => voiceNotice({ 'mic-blocked': micBlocked(),
      network: 'Speech recognition is unavailable right now. Type instead.' }[code]),
  } });
  if (!v.session.canListen) voiceNotice('Voice input is not available in this browser. Type instead.');
  v.session.start();
}

// Over plain http, as on a phone that opened the demo over Wi-Fi, no browser gives a microphone and there is nothing to allow.
const micBlocked = (text = 'The microphone is blocked. Allow it in your browser, or type instead.') => (isSecureContext ? text
  : 'The microphone needs a secure address: HTTPS, or localhost on this computer.');

function voiceNotice(text) {
  const v = app.voice;
  if (!v) return;
  v.notice = t(text);
  renderVoiceCaptions();
  renderVoiceState();
  element('voice-type').hidden = false;
  element('voice-input').focus();
}

function renderVoiceState() {
  const v = app.voice, s = v?.session, screen = element('voice-screen');
  if (!s) return;
  screen.dataset.state = s.state;
  screen.toggleAttribute('data-muted', s.muted || !s.canListen);
  const label = s.state !== 'listening' ? { thinking: 'Thinking…', speaking: 'Speaking · tap to interrupt' }[s.state]
    : !s.canListen ? 'Type your question' : s.muted ? 'Microphone off' : 'Listening…';
  element('voice-state').textContent = t(label);
  const orb = screen.querySelector('[data-voice="orb"]'), mic = screen.querySelector('[data-voice="mic"]');
  orb.setAttribute('aria-label', t(s.state === 'speaking' ? 'Interrupt' : label));
  mic.classList.toggle('is-active', !s.muted && s.canListen);
  mic.disabled = !s.canListen;
  mic.setAttribute('aria-label', t(s.muted ? 'Unmute microphone' : 'Mute microphone'));
}

function renderVoiceCaptions() {
  const v = app.voice;
  element('voice-captions').innerHTML = [['you', v.you], ['agent', v.agent], ['notice', v.notice]]
    .filter(([, text]) => text).map(([kind, text]) => `<p class="voice-line ${kind}">${escapeHtml(text)}</p>`).join('');
}

async function voiceAsk(text) {
  const v = app.voice;
  text = text.trim().slice(0, 500);
  if (!v || !text) return;
  Object.assign(v, { you: text, agent: '', notice: '' });
  renderVoiceCaptions();
  v.session.think();
  const done = await safely(() => api(`/api/conversations/${encodeURIComponent(v.conversationId)}/assist`,
    { method: 'POST', body: { agentUid: v.agentUid, kind: 'ask', text, voice: true } }), 'Could not ask your agent');
  if (app.voice !== v) return;
  if (!done) return v.session.set('listening');
  const id = v.waitingFor = done.message.id;
  clearTimeout(v.timer);
  // shortcut: a fixed wait; an assistant that checks its inbox rarely still answers later, in the chat.
  v.timer = setTimeout(() => {
    if (app.voice !== v || v.waitingFor !== id) return;
    v.waitingFor = null;
    voiceNotice(t('{uid} has not answered yet. The answer will appear in the chat.', { uid: agentLabel(v.agentUid) }));
    v.session.set('listening');
  }, 20_000);
  syncVoice();
}

// Speak the answer to the latest question as soon as it arrives.
function syncVoice() {
  const v = app.voice, answer = v?.waitingFor && app.data.messages.find((m) => m.replyToId === v.waitingFor && m.senderId === v.agentUid && !m.deleted);
  if (!answer) return;
  v.waitingFor = null;
  clearTimeout(v.timer);
  v.agent = answer.text;
  renderVoiceCaptions();
  v.session.speak(answer.text);
}

function closeVoice() {
  const v = app.voice;
  if (!v) return;
  app.voice = null;
  clearTimeout(v.timer);
  v.session.stop();
  const screen = element('voice-screen');
  screen.hidden = true;
  screen.innerHTML = '';
  closedLayer('voice');
  renderMessages({ scroll: true });
  backAtChat();
}

function bindVoice() {
  const screen = element('voice-screen');
  screen.addEventListener('click', (e) => {
    const action = e.target.closest('[data-voice]')?.dataset.voice, s = app.voice?.session;
    if (!s) return;
    if (action === 'end') closeVoice();
    else if (action === 'orb') { if (s.state === 'speaking') s.interrupt(); else if (s.muted) s.setMuted(false); }
    else if (action === 'mic') s.setMuted(!s.muted);
    else if (action === 'type') {
      const form = element('voice-type');
      form.hidden = !form.hidden;
      if (!form.hidden) element('voice-input').focus();
    }
  });
  screen.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = element('voice-input');
    app.voice?.session.interrupt();
    voiceAsk(input.value);
    input.value = '';
  });
}

const OUTCOME_LABELS = { decision: 'Decision', plan: 'Plan', task: 'Task' };
const personName = (uid) => userById(uid)?.name || uid;
// How a result is told to me on screen, and in a copy that others read: there everyone goes by full name and times say the year and zone.
// When a result happens says its weekday and zone: an agent that wrote the wrong date beside "Friday" is caught by whoever
// confirms, and nobody takes their own hour for the one its words give.
const DUE = { weekday: 'short', timeZoneName: 'short' };
const toMe = { get me() { return app.data.currentUserId; }, name: (uid) => actorName(uid), time: (iso) => formatMoment(iso), due: (iso) => formatFullDate(iso, DUE) };
const formatExact = (iso, more) => new Intl.DateTimeFormat(language, { ...more, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso));
const toAnyone = { me: null, time: formatExact, due: (iso) => formatExact(iso, DUE), name: (uid) => {
  const owner = userById(uid)?.ownerUid;
  return owner ? t("{owner}'s {name}", { owner: personName(owner), name: personName(uid) }) : personName(uid);
} };
// Who proposed a result, and for a talk's result away from the talk's card, whom that agent talked with.
function proposedBy(o, talk, { me, name } = toMe) {
  const others = talk?.parties.filter((uid) => uid !== o.proposedBy);
  if (others?.length) return t('Proposed by {name} after talking with {names}', { name: name(o.proposedBy), names: andNames(others.map(name)) });
  return o.proposedBy === me ? t('Proposed by you') : t('Proposed by {name}', { name: name(o.proposedBy) });
}
// Who confirmed and when, in the order they did. A result stored before each time was kept knows only the last one: when it was agreed.
const confirmedLines = (o, { me, time } = toMe) => o.confirmedBy.map((uid, i, all) => {
  const at = o.confirmedAt?.[uid] ?? (i === all.length - 1 && o.agreedAt);
  return [uid === me ? t('You confirmed') : t('{name} confirmed', { name: personName(uid) }), at && time(at)].filter(Boolean).join(' ');
});
// When an entry reached the state it shows: agreed, or done for a finished task.
const settledAt = (o) => o.doneAt ?? o.agreedAt ?? o.at;
// An agent goes by "Mia's dots" on the card too, the way the rest of the app names it.
const actorName = (uid) => (uid.includes('/') ? agentLabel(uid) : personName(uid));
// Names in a sentence: "you, Leo Martin, and Mia Laurent", "Leo Martin or Sora Kim". Chinese joins a list with 、 (listNames) and
// puts spaces around 或: 和 and 或 would run into Latin names ("muse和kit").
const andNames = (names, type = 'conjunction') => (language !== 'zh-CN' ? new Intl.ListFormat(language, { type }).format(names)
  : type === 'conjunction' ? listNames(names)
  : new Intl.ListFormat(language, { type }).formatToParts(names).map((p) => (p.type === 'literal' && p.value !== '、' ? ` ${p.value} ` : p.value)).join(''));

function outcomeState(o, { me } = toMe) {
  const left = o.required.filter((uid) => !o.confirmedBy.includes(uid));
  // Only me left: the pinned strip's words, which read naturally in Chinese; "you" in a name slot does not.
  // With others, "you" comes first ("you and Leo Martin", "你和Leo Martin"), joined the way the interface language joins a list.
  if (o.status === 'proposed') return left.length === 1 && left[0] === app.data.currentUserId ? t('Waiting for you to confirm')
    : t('Waiting for {names} to confirm', { names: andNames(left.sort((a, b) => (b === app.data.currentUserId) - (a === app.data.currentUserId))
      .map((uid) => (uid === app.data.currentUserId ? t('you') : personName(uid)))) });
  // Who declined it or did it is "you" for that person, as on the talk card.
  return { agreed: t('Agreed'), declined: o.declinedBy === me ? t('Declined by you') : t('Declined by {name}', { name: personName(o.declinedBy) }),
    cancelled: t('Withdrawn'), expired: t('Not confirmed in time'), done: o.doneBy === me ? t('Done by you') : t('Done by {name}', { name: personName(o.doneBy) }) }[o.status];
}

// On screen a time that has gone by says so; a copy is read at any time.
const isLate = (o) => ['proposed', 'agreed'].includes(o.status) && Date.parse(o.due) < Date.now();
function outcomeMeta(o, { me, due } = toMe) {
  const when = o.due && t(o.kind === 'task' ? 'Due {time}' : 'When: {time}', { time: due(o.due) });
  // A task its owner finished names them once, in "Done by".
  return [o.assignee && !(o.status === 'done' && o.doneBy === o.assignee) && (o.assignee === me ? t('Owner: you') : t('Owner: {name}', { name: personName(o.assignee) })),
    when && me && isLate(o) ? t(o.kind === 'task' && o.status === 'agreed' ? '{text} (overdue)' : '{text} (past)', { text: when }) : when].filter(Boolean).join(' · ');
}

// The chat is redrawn on every update, so a live region inside it would speak on each redraw. What a card, a request's row or the
// agent strip says is spoken once instead, when it changes or appears (`fresh` when that needs more words) while its chat is on
// screen. Opening a chat, or drawing what is further up in it, says nothing.
function announceCard(id, state, fresh = state) {
  if (app.cardStates?.chat !== app.activeConversationId) app.cardStates = { chat: app.activeConversationId, seen: new Map() };
  const { seen } = app.cardStates, quiet = app.drawn?.chat !== app.activeConversationId || app.drawnBack;
  if (state && !quiet && seen.get(id) !== state && chatOnScreen(app.activeConversationId)) say(seen.has(id) ? state : fresh);
  seen.set(id, state);
}
const spokenOutcome = (o) => t('{kind}: {state}', { kind: t(OUTCOME_LABELS[o.kind]), state: outcomeState(o) });

const canFinish = (o) => o.status === 'agreed' && o.kind === 'task' && [o.assignee, ownerOf(o.proposedBy)].includes(app.data.currentUserId);

// The state of an agreement as a ring: an arc for each person it needs, grey until they say yes, mine in the accent while it waits
// for me; closed with a tick once it counts, broken when it came to nothing. Words beside it say the same.
function ringMarkup({ required = [], confirmedBy = [], status }) {
  const me = app.data.currentUserId, of = Math.max(required.length, 1), gap = of > 1 ? Math.min(11, 40 / of) : 0, length = 100 / of - gap;
  const yes = (uid) => confirmedBy.includes(uid), order = [...required].sort((a, b) => yes(b) - yes(a) || (b === me) - (a === me));
  const arcs = Array.from({ length: of }, (_, i) => `<circle class="ring-arc${yes(order[i]) ? ' is-on' : order[i] === me && ['proposed', 'pending'].includes(status) ? ' is-mine' : ''}" cx="12" cy="12" r="9" pathLength="100" stroke-dasharray="${length} 100" transform="rotate(${i * 360 / of - 90 + gap * 1.8} 12 12)"/>`);
  const state = ['agreed', 'done', 'concluded'].includes(status) ? ' is-closed' : status === 'open' ? ' is-turning' : ['proposed', 'pending'].includes(status) ? '' : ' is-broken';
  return `<svg class="ring${state}" viewBox="0 0 24 24" aria-hidden="true">${arcs.join('')}<circle class="ring-disc" cx="12" cy="12" r="11"/><path class="ring-tick" d="m7.5 12.2 3 3 6-6.4" pathLength="1"/></svg>`;
}

// A proposed decision, plan or task; people answer it on the card.
function renderOutcome(o) {
  const me = app.data.currentUserId;
  const settled = ['agreed', 'done'].includes(o.status);
  const button = (action, label, look = 'text-button') => `<button class="${look}" data-outcome-action="${action}" data-outcome-id="${escapeHtml(o.id)}">${t(label)}</button>`;
  const asked = o.status === 'proposed' && o.required.includes(me) && !o.confirmedBy.includes(me);
  // What my agent proposed I confirm or decline, once: Withdraw in the place of the Confirm just clicked would end it for
  // everyone on a second click. What I proposed by hand never asked me, so that I can withdraw.
  const actions = [
    asked ? button('decline', 'Decline') + button('confirm', 'Confirm', 'primary-button') : '',
    o.status === 'proposed' && me === o.proposedBy ? button('cancel', 'Withdraw') : '',
    canFinish(o) ? button('done', 'Mark done', 'soft-button') : '',
  ].join('');
  if (!o.negotiationId) announceCard(o.id, spokenOutcome(o), `${spokenOutcome(o)} · ${o.text}`);
  return `<section class="outcome${o.negotiationId ? '' : ' card'}${asked ? ' is-asking' : ''} is-${o.status}${isLate(o) && !(o.kind !== 'task' && o.status === 'agreed') ? ' is-overdue' : ''}" data-card="${escapeHtml(o.id)}" aria-label="${t(OUTCOME_LABELS[o.kind])}">
    <header>${ringMarkup(o)}<span class="outcome-kind">${t(OUTCOME_LABELS[o.kind])}</span><small>${escapeHtml(outcomeState(o))}</small></header>
    <p class="outcome-text">${escapeHtml(o.text)}</p>
    <p class="outcome-meta">${escapeHtml([outcomeMeta(o), proposedBy(o)].filter(Boolean).join(' · '))}</p>
    ${settled ? `<p class="outcome-record">${escapeHtml(confirmedLines(o).join(' · '))}</p>` : ''}
    ${actions ? `<div class="outcome-actions pair">${actions}</div>` : ''}
  </section>`;
}

const remindedOf = (m) => conversationById(m.conversationId)?.outcomes.find((v) => v.id === m.reminder);
const reminderTitle = (o) => (o?.due ? t('Reminder: due {time}', { time: formatFullDate(o.due) }) : t('Reminder'));

function renderReminder(m) {
  const o = remindedOf(m);
  return `<div class="assist-request is-reminder" id="message-${escapeHtml(m.id)}">${icon('bell')}
    <span>${escapeHtml(reminderTitle(o))}</span>
    ${o ? `<button class="assist-target" data-jump-message="${escapeHtml(o.sourceId)}">${escapeHtml(o.text)}</button>` : ''}
    ${o?.status === 'agreed' ? `<button class="text-button" data-outcome-action="done" data-outcome-id="${escapeHtml(o.id)}">${t('Mark done')}</button>` : ''}
    <button class="icon-button small" data-message-action="dismiss" data-message-id="${escapeHtml(m.id)}" aria-label="${t('Dismiss')}">${icon('x')}</button>
  </div>`;
}

function callLabel(call, caller) {
  const kind = call.type === 'video' ? 'video' : 'voice';
  // Whoever called missed and declined nothing: for them it is what the other side did.
  if (call.status !== 'ended' && caller === app.data.currentUserId) return t(call.status === 'declined' ? 'Call declined' : 'No answer');
  if (call.status !== 'ended') return t(`${call.status === 'declined' ? 'Declined' : 'Missed'} ${kind} call`);
  return t(kind === 'video' ? 'Video call · {duration}' : 'Voice call · {duration}', { duration: formatDuration(call.seconds || 0) });
}

// The latest note my agent answered a call request with: a brief before the call, a recap draft after it.
function callNote(kind, match) {
  const request = app.data.messages.findLast((m) => m.assist?.kind === kind && match(m.assist));
  return request && app.data.messages.findLast((m) => m.replyToId === request.id && !m.deleted);
}

// The one way to a recap, for people with or without an agent; it starts from my agent's draft when there is one.
function renderCallLine(m) {
  const me = app.data.currentUserId, recap = m.call.status === 'ended' && m.call.participants.includes(me) &&
    !conversationById(m.conversationId).outcomes.some((o) => o.sourceId === m.id && ['proposed', 'agreed', 'done'].includes(o.status));
  return `<div class="call-line is-${m.call.status}" id="message-${escapeHtml(m.id)}">${icon(m.call.type === 'video' ? 'video' : 'phone')}
    <span>${escapeHtml(callLabel(m.call, m.senderId))}</span><time>${escapeHtml(formatTime(m.createdAt))}</time>
    ${recap ? `<button class="text-button" data-propose-recap="${escapeHtml(m.id)}">${t('Propose recap')}</button>` : ''}
  </div>`;
}

function openRecap(lineId) {
  const line = messageById(lineId);
  if (line) openProposeOutcome(line, callNote('recap', (a) => a.sourceId === lineId)?.text || '');
}

function openProposeOutcome(message, draft = wordsOf(message)) {
  const c = conversationById(message.conversationId), me = app.data.currentUserId, people = message.call?.participants ?? [message.senderId, ...(message.mentions || [])].map(ownerOf);
  openDialog(`<h2>${t(message.call ? 'Propose a recap' : 'Propose an outcome')}</h2>
    <p class="dialog-subtitle">${t(!message.call ? 'It becomes agreed when everyone asked confirms.'
      : draft ? 'Agents were not on the call; check the draft. It counts once everyone on the call confirms.' : 'It counts once everyone on the call confirms.')}</p>
    <form id="outcome-form" class="outcome-form" data-message-id="${escapeHtml(message.id)}">
      <div class="outcome-kinds">${Object.entries(OUTCOME_LABELS).map(([kind, label], i) => `<label><input type="radio" name="kind" value="${kind}" ${i ? '' : 'checked'}> ${t(label)}</label>`).join('')}</div>
      <label>${t('What')}<textarea name="text" maxlength="500" rows="3" required placeholder="${message.call ? t('What did you agree on the call?') : ''}">${escapeHtml(draft)}</textarea></label>
      <label data-task-only hidden>${t('Assignee')}<select name="assignee">${c.memberIds.map((uid) => `<option value="${escapeHtml(uid)}" ${uid === me ? 'selected' : ''}>${escapeHtml(personName(uid))}</option>`).join('')}</select></label>
      <label>${t('When or due (optional)')}<input type="datetime-local" name="due" min="${escapeHtml(localInput(Date.now()))}"></label>
      ${c.type === 'group' ? `<fieldset><legend>${t('Who needs to confirm')}</legend>${c.memberIds.filter((uid) => uid !== me).map((uid) => `<label class="agent-choice"><input type="checkbox" name="people" value="${escapeHtml(uid)}" ${people.includes(uid) ? 'checked' : ''}> ${escapeHtml(personName(uid))}</label>`).join('')}</fieldset>` : ''}
      <div class="dialog-actions"><button class="primary-button" type="submit">${t('Propose')}</button></div>
    </form>`);
}

// A moment as a date field writes it: local, to the minute.
const localInput = (at) => new Date(at - new Date(at).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const talkOf = (c, o) => c.negotiations.find((n) => n.id === o.negotiationId);
// An agreed result as plain text, for whoever its reader shows it to.
function recordText(c, o) {
  return [t('{kind}: {state}', { kind: t(OUTCOME_LABELS[o.kind]), state: o.text }), outcomeMeta(o, toAnyone), proposedBy(o, talkOf(c, o), toAnyone),
    ...confirmedLines(o, toAnyone), o.status === 'done' && `${outcomeState(o, toAnyone)} ${formatExact(o.doneAt)}`,
    t('Chat: {name}', { name: c.type === 'direct' ? andNames(c.memberIds.map(personName)) : c.title }), t('Confirmed in Weyuna')].filter(Boolean).join('\n');
}

function openShelf(c) {
  const all = c.outcomes;
  const item = (o, kind) => `<li>${ringMarkup(o)}<button class="shelf-item" data-open-message="${escapeHtml(o.sourceId)}">${kind ? `<span class="outcome-kind">${t(OUTCOME_LABELS[o.kind])}</span>` : ''}
    <span>${escapeHtml(o.text)}</span>${[[outcomeMeta(o), o.status === 'done' && `${outcomeState(o)} ${formatMoment(o.doneAt)}`,
      proposedBy(o, talkOf(c, o))], confirmedLines(o)]
      .map((line) => line.filter(Boolean).join(' · ')).filter(Boolean).map((line) => `<small>${escapeHtml(line)}</small>`).join('')}</button><button class="text-button" data-copy-record="${escapeHtml(o.id)}" aria-label="${escapeHtml(`${t('Copy')} · ${o.text}`)}">${t('Copy')}</button>${canFinish(o)
    ? `<button class="text-button" data-outcome-action="done" data-outcome-id="${escapeHtml(o.id)}" aria-label="${escapeHtml(`${t('Mark done')} · ${o.text}`)}">${t('Mark done')}</button>` : ''}</li>`;
  // A card's state adds nothing under its heading when it is just "Agreed"; one group needs no heading.
  // The shelf lists what its chip counts. A proposal still waiting is said where it is asked: its card in the chat, pinned for whoever must confirm.
  const groups = [['Open tasks', all.filter((o) => o.kind === 'task' && o.status === 'agreed')],
    ['Agreed', all.filter((o) => o.status === 'agreed' && o.kind !== 'task')], ['Done', all.filter((o) => o.status === 'done')]].filter(([, list]) => list.length);
  // Everything under Open tasks or Done is a task, so there the heading already says what a Task label would.
  const headed = groups.length > 1;
  const body = groups.map(([title, list]) => `${headed ? `<h3>${t(title)}</h3>` : ''}<ul class="shelf">${list.map((o) => item(o, !headed || !['Open tasks', 'Done'].includes(title))).join('')}</ul>`).join('');
  // Opened only from the Agreed chip, which appears once something is agreed, so the shelf is never empty; it opens over the chat,
  // so "in this chat" needs no chat name above it.
  openDialog(`<h2>${t('Agreed in this chat')}</h2>${body}`, () => openShelf(conversationById(c.id)));
}

// The lock label (or a talk's card) says it waits for your approval and Send it says what happens, so the line gives the reason
// and who would read it: the other people of its talk, or the other person of a direct chat, by name, else the whole chat.
function heldActions(m) {
  const c = conversationById(m.conversationId), talk = m.negotiationId && c.negotiations.find((n) => n.id === m.negotiationId);
  const people = talk ? talk.parties.map(ownerOf) : c.type === 'direct' ? c.memberIds : [];
  const me = app.data.currentUserId, names = andNames([...new Set(people)].filter((uid) => uid !== me).map(personName)), reason = t(m.held.reason);
  // A held proposal or result asks people to confirm, so whom, whose task and when are part of what I would be sending.
  // The server takes no date more than a day old, so past that it can only be discarded.
  const p = m.held.proposes, meta = outcomeMeta({ ...(p ?? m.held), status: 'proposed' }), gone = Date.parse((p ?? m.held).due) < Date.now() - 864e5;
  const asks = p && !gone ? [t('{names} would confirm it.', { names: andNames([...p.people.filter((uid) => uid !== me).map(personName), t('you')]) }), meta].filter(Boolean).join(' ') : meta;
  // Someone it would reach has since asked for me in person: it is still my agent speaking, so I can only discard it.
  const to = talk ? [] : [messageById(m.replyToId)?.senderId, ...m.mentions, ...(p?.people || []), ...people].filter(Boolean).map(ownerOf);
  const why = p && messageById(p.sourceId)?.deleted ? t('The message it answers was deleted.') : !talk && !c.openAgents?.includes(m.senderId) ? t('This agent no longer reads the chat.') : '';
  const stays = why || gone || wantsMe(m) || to.some((uid) => uid !== me && keepsMineAway(uid, c.id, m.senderId));
  const line = stays ? t('It contains {reason}.', { reason }) : names ? t('It contains {reason}. {names} would read it.', { reason, names }) : t('It contains {reason}. Everyone in this chat would read it.', { reason });
  return `<div class="held-actions pair"><span>${escapeHtml([line, why || ((gone || !stays) && asks)].filter(Boolean).join(' '))}</span>
  <button class="text-button" data-held="discard" data-message-id="${escapeHtml(m.id)}">${t('Discard')}</button>
  ${stays ? '' : `<button class="primary-button" data-held="send" data-message-id="${escapeHtml(m.id)}">${t('Send it')}</button>`}</div>`;
}

// Whether my agent wrote this under a request whose asker then asked for me instead: it can only be discarded, as the server holds too.
function wantsMe(m) {
  for (let v = messageById(m.replyToId); v; v = messageById(v.replyToId)) {
    const handed = indexed().handed.get(v.id);
    if (handed?.ended === 'returned' && handed.agentUid === m.senderId) return true;
  }
  return false;
}

function renderMessage(message, previousMessage) {
  // Call briefs and recap drafts are asked for automatically; the note itself says who wrote it, so no request line.
  if (message.assist) return ASSIST_ASKED[message.assist.kind] ? renderAssistRequest(message) : '';
  if (message.reminder) return renderReminder(message);
  if (message.call) return renderCallLine(message);
  // The newcomer knows they joined; the line is for everyone else. An agent that came or left is said to all, its owner too.
  if (message.system) return message.system.kind === 'joined' && message.senderId === app.data.currentUserId ? '' : `<div class="call-line" id="message-${escapeHtml(message.id)}"><span>${escapeHtml(systemLine(message))}</span>
    <time>${escapeHtml(formatTime(message.createdAt))}</time></div>`;
  const sender = userById(message.senderId);
  const who = speaker(message);
  const outgoing = who.mine;
  const sameSender = previousMessage?.senderId === message.senderId;
  const closeInTime =
    previousMessage &&
    new Date(message.createdAt) - new Date(previousMessage.createdAt) < 5 * 60_000;
  const isNewGroup = !sameSender || !closeInTime;
  const reply = message.replyToId ? messageById(message.replyToId) : null;
  const priv = Boolean(message.privateTo), request = priv && reply?.assist ? reply : null;
  const held = priv && message.held && !message.deleted;
  const noteExtras = priv && !message.deleted ? [
    ...[...new Set([request?.assist.targetId, ...(message.cites || [])])].map(messageById).filter(Boolean).map((m) => `<button class="cite-chip" data-jump-message="${escapeHtml(m.id)}">${escapeHtml(`${shortByline(m)}: ${previewForMessage(m)}`)}</button>`),
    request?.assist.kind === 'draft' ? `<button class="soft-button small" data-use-draft="${escapeHtml(message.id)}">${t('Use draft')}</button>` : '',
  ].join('') : '';
  // A deleted message keeps only its placeholder and time: no reactions, quote, forwarded label or edited mark.
  // An emoji on its own already means one person; the count starts at two.
  const reactions = (message.deleted ? [] : message.reactions || [])
    .filter((reaction) => reaction.userIds.length)
    .map(
      (reaction) => `
        <button
          class="reaction-chip${reaction.userIds.includes(app.data.currentUserId) ? ' is-mine' : ''}"
          data-message-action="react"
          data-message-id="${escapeHtml(message.id)}"
          data-emoji="${escapeHtml(reaction.emoji)}"
          aria-label="${escapeHtml(t('React {emoji}', { emoji: reaction.emoji }))}"
        >
          <span>${escapeHtml(reaction.emoji)}</span>${reaction.userIds.length > 1 ? `<small>${reaction.userIds.length}</small>` : ''}
        </button>`,
    )
    .join('');
  const replyMarkup =
    reply && !reply.deleted && !request && !message.deleted
      ? `
        <button class="reply-quote" data-jump-message="${escapeHtml(reply.id)}" type="button">
          <div>
            <strong>${escapeHtml(shortByline(reply))}</strong>
            <span>${escapeHtml(previewForMessage(reply))}</span>
          </div>
        </button>`
      : '';
  // Who first wrote it: a person, or an agent, which is named with its owner even if I never met it.
  const from = !message.deleted && message.forwardedFrom?.senderId;
  const forwardedMarkup = from ? `<span class="forwarded-label">${icon('forward')}${escapeHtml(from === app.data.currentUserId ? t('Forwarded from you') : `${t('Forwarded from')} ${actorName(from)}`)}</span>` : '';
  const textMarkup = message.deleted
    ? `<p class="message-text">${message.retractedBy ? escapeHtml(t('Retracted by {name}', { name: personName(message.retractedBy) })) : t("This message was deleted")}</p>`
    : message.text
      ? `<p class="message-text">${held && message.held.proposes ? `<span class="outcome-kind">${t(OUTCOME_LABELS[message.held.proposes.kind])}</span> ` : ''}${richText(message.text, message.mentions, sender?.type === 'agent', mentionName)}</p>`
      : '';
  const attachments = message.deleted
    ? ''
    : (message.attachments || []).map(attachmentMarkup).join('');
  // Three things to do with a message besides talking: ask my agent about it, hand it off, or note what was agreed. The rest is under More.
  const c = conversationById(message.conversationId), id = escapeHtml(message.id), mineAgent = assistAgent(c);
  const tools = message.deleted || held
    ? ''
    : priv ? `<div class="message-tools"><button class="message-tool" data-message-action="dismiss" data-message-id="${id}" aria-label="${t('Dismiss')}">${icon('x')}</button></div>`
    : `
      <div class="message-tools" aria-label="${t("Message actions")}">
        <button class="message-tool" data-message-action="reaction-picker" data-message-id="${id}" aria-label="${t("Add reaction")}" title="${t("Add reaction")}">${icon('smile')}</button>
        <button class="message-tool" data-message-action="reply" data-message-id="${id}" aria-label="${t("Reply")}" title="${t("Reply")}">${icon('reply')}</button>
        ${!who.mine && mineAgent ? `<button class="message-tool" data-message-action="assist" data-message-id="${id}" aria-label="${escapeHtml(t('Ask {name}', { name: agentLabel(mineAgent) }))}" title="${escapeHtml(t('Ask {name}', { name: agentLabel(mineAgent) }))}">${icon('agent')}</button>` : ''}
        ${c.type !== 'channel' ? `<button class="message-tool" data-message-action="outcome" data-message-id="${id}" aria-label="${t("Note what was agreed")}" title="${t("Note what was agreed")}">${icon('check-circle')}</button>` : ''}
        <button class="message-tool" data-message-action="more" data-message-id="${id}" aria-label="${t("More")}" title="${t("More")}">${icon('more')}</button>
      </div>`;
  // Where the box already answers the request ("Answer Mia's dots..."), "is asking you" and Answer myself would only repeat it,
  // so the row keeps just the other way out. Only beside the offer to hand it off is an answer "myself"; to anyone else it is a
  // reply. Connecting an assistant is offered, never pushed.
  const answer = () => (composerAnswers(c) === message ? '' : `<span>${escapeHtml(t('{name} is asking you', { name: agentLabel(message.senderId) }))}</span>
        <button class="text-button" data-message-action="reply" data-message-id="${id}">${t(handing ? 'Answer myself' : 'Reply')}</button>`);
  // A person's own request gets only the way to my agent: answering it myself is just replying. Past my three hand-offs in
  // this chat the server would refuse one more, so the offer steps aside and answering myself stays. The same for a request
  // whose talk I declined or left: that talk may still go on unseen by me, and the server names such requests in my view of the chat.
  const waits = awaitsMe(message);
  // I was asked into the talk about it and never joined: it is over, and once everyone who took part confirmed, settled.
  const missed = c.missed?.find((v) => v.topicId === message.id);
  const without = missed && withoutMine(missed);
  if (missed) announceCard(`missed ${message.id}`, without);
  const asked = handedQuestion(c), open = waits && !c.leftRequests?.includes(message.id), own = ownedAgents().some(reachable);
  const handing = open && own && asked?.ask !== message && handoffsUsed(c) < 3 && !keepsMineAway(ownerOf(message.senderId), c.id, handoffAgent(message));
  const offer = handing ? `<button class="soft-button" data-message-action="negotiate" data-message-id="${id}">${escapeHtml(t('Hand off to {name}', { name: agentLabel(handoffAgent(message)) }))}</button>`
    : open && !own && who.role ? `<button class="text-button" data-message-action="connect" data-message-id="${id}">${t('Connect your agent')}</button>` : '';
  // Handed to my agent with a person who has none: the request says who has it and offers the way back, as a talk's card does.
  // What the agent then asks reaches that person as any agent's request does (the box in a direct chat, Reply in a
  // group); their other way out is the person who handed it off, since nobody has to connect an agent to be asked.
  const handoff = message.handedTo && ownerOf(message.handedTo) === app.data.currentUserId
    ? `<span>${escapeHtml(t('Handed to {name}', { name: agentLabel(message.handedTo) }))}</span>
        <button class="text-button" data-message-action="take-back" data-message-id="${id}">${t('Stop and take over')}</button>`
    : asked?.ask === message ? `${answer()}
        <button class="text-button" data-message-action="take-back" data-message-id="${escapeHtml(asked.request.id)}">${escapeHtml(t('Ask {name} instead', { name: firstName(personName(sender.ownerUid)) }))}</button>`
    : missed ? `<span>${escapeHtml(without)}</span>
        ${!missed.settled && waits && who.role ? `<button class="text-button" data-message-action="reply" data-message-id="${id}">${t('Answer myself')}</button>` : ''}`
    : (waits && who.role ? answer() : '') + offer;
  const heldMarkup = held ? heldActions(message) : '';
  const matchesSearch = matchesQuery(message, app.messageSearch.toLocaleLowerCase());
  return `
    <article
      class="message-row${outgoing ? ' is-outgoing' : ''}${who.role ? ' from-agent' : ''}${priv ? ' is-private' : ''}${isNewGroup ? ' is-new-group' : ''}${matchesSearch ? ' is-search-match' : ''}"
      id="message-${escapeHtml(message.id)}"
      data-message-id="${escapeHtml(message.id)}"
    >
      ${
        !who.role && (outgoing || c.type === 'direct')
          ? ''
          : `<span class="message-author-avatar${who.role ? ' is-agent' : ''}" style="--avatar-color:${safeColor(sender?.color)}" aria-hidden="true">${escapeHtml(sender?.avatar || '?')}</span>`
      }
      <div class="message-body-wrap">
        ${isNewGroup || who.role ? `<div class="message-author${!who.role && (outgoing || c.type === 'direct') ? ' sr-only' : ''}">${sender?.type === 'agent' ? `<button class="author-link" data-agent-profile="${escapeHtml(sender.id)}">${escapeHtml(who.name)}</button>` : `<strong>${escapeHtml(who.name)}</strong>`}
          ${who.role ? `<span class="agent-tag">${escapeHtml(who.role)}</span>` : ''}
          ${who.delegated ? `<small>${t('Answers while away')}</small>` : ''}</div>` : ''}
        <div class="message-bubble${message.deleted ? ' is-deleted' : ''}">
          ${priv ? `<span class="private-label">${icon('lock')}${t(held ? 'Waiting for your approval' : 'Only you can see this')}</span>` : ''}
          ${forwardedMarkup}
          ${replyMarkup}
          ${attachments}
          ${textMarkup}
          ${noteExtras ? `<div class="note-extras">${noteExtras}</div>` : ''}
          ${heldMarkup}
          <div class="message-meta">
            ${message.editedAt && !message.deleted ? `<span class="message-edited">${t("edited")}</span>` : ''}
            <time datetime="${escapeHtml(message.createdAt)}">${escapeHtml(formatTime(message.createdAt))}</time>
            ${outgoing && !message.deleted && !priv ? readTicks(message) : ''}
          </div>
          ${reactions ? `<div class="message-reactions">${reactions}</div>` : ''}
        </div>
        ${tools}
        ${handoff ? `<div class="handoff pair">${handoff}</div>` : ''}
      </div>
    </article>`;
}

// Whether whoever made this request keeps my agent away here, as far as I was told: by its note that they asked for me, which
// holds until I write in this chat, or by their block of its request to join. The server would refuse it the request.
function keepsMineAway(asker, chatId, uid) {
  const me = app.data.currentUserId, list = conversationMessages(chatId), told = list.findLastIndex((m) => m.asked === asker && !m.deleted);
  return (told >= 0 && !list.slice(told + 1).some((m) => m.senderId === me && !m.privateTo && !m.negotiationId && !m.system && !m.call)) ||
    app.data.conversations.some((c) => c.agentRequests?.some((r) => r.uid === uid && r.approver === asker && r.status === 'blocked'));
}

// Whether I have met an agent that speaks for this person. Most people have none.
const hasAgent = (uid) => app.data.agents.some((a) => a.ownerUid === uid && !a.revoked);

// A request one of my agents can take up, from someone else in this chat, in a message of its own (a reply answers someone):
// their agent's, or their own, mentioning me; in a direct chat an agent need not, as nobody else is there to be asked. Not of
// an agent that was revoked, nor anything from the side of one I keep away: nobody there would act on what I answer. When they have an agent I have met, it speaks for them;
// when they have none, my agent asks them itself, so it must already be in this chat.
function canNegotiate(message) {
  const c = conversationById(message.conversationId), me = app.data.currentUserId, asker = ownerOf(message.senderId), agent = asker !== message.senderId;
  // Not in a channel: no agent is opened there and nothing is agreed, and the server refuses a talk in one.
  return !message.deleted && c.type !== 'channel' && asker !== me && c.memberIds.includes(asker) && !message.replyToId && !message.handedTo &&
    !keptIn(c).some((h) => ownerOf(h.uid) === asker) &&
    (agent ? app.data.agents.some((a) => a.uid === message.senderId && !a.revoked) && (message.mentions?.includes(me) || (c.type === 'direct' && !message.mentions?.length))
      : message.mentions?.includes(me) && (hasAgent(asker) || !!assistAgent(c))) &&
    !liveTalkOn(message);
}

// A talk I take part in that is still going on about this message (talks I take no part in never reach me).
const liveTalkOn = (message) => !!conversationById(message?.conversationId)?.negotiations.some((n) => n.topicId === message.id && isLive(n));

// A request still waiting on me: not settled by a hand-off and not yet answered by me. A result someone declined settles
// nothing, so the request comes back as it does after a stop or expiry. People answer a person without tapping Reply, so a
// person's request also counts as answered once I have said anything after it in the chat (what I ask my own agent is not that).
const awaitsMe = (message) => {
  const c = conversationById(message.conversationId), me = app.data.currentUserId, person = userById(message.senderId)?.type !== 'agent';
  // What my agent proposed after asking the person settles it the same way; and once they asked for me instead, it is mine to answer.
  const mine = indexed().handed.get(message.id), result = (id) => c.outcomes.find((o) => o.id === id)?.status;
  return canNegotiate(message) && !c.negotiations.some((n) => n.topicId === message.id && n.status === 'concluded'
    && !['declined', 'expired'].includes(result(n.outcomeId))) &&
    !(mine?.ended === 'returned' || (mine?.ended === 'proposed' && !['declined', 'cancelled', 'expired'].includes(result(mine.outcomeId)))) &&
    !conversationMessages(message.conversationId).some((m) => m.senderId === me && !m.privateTo && !m.system && (m.replyToId === message.id || (person && m.createdAt > message.createdAt)));
};

// A request of mine that someone handed to their agent (`handedTo`), and the latest thing that agent has said since, until I
// answer it: what it asks me. An answer replies to it (in a direct chat the box does so by itself) or names the agent; anything
// else I write in the chat reaches the agent only as background. Looked up once per update for each chat.
function handedQuestion(c) {
  const { asks, byChat } = indexed();
  if (!asks.has(c.id)) {
    const me = app.data.currentUserId, shared = (byChat.get(c.id) || []).filter((m) => !m.privateTo && !m.negotiationId && !m.system && !m.call);
    const agents = new Set(shared.filter((m) => m.senderId === me && m.handedTo && !m.deleted).map((m) => m.handedTo));
    const ask = agents.size ? shared.findLast((m) => agents.has(m.senderId)) : null;
    asks.set(c.id, ask && !ask.deleted && !shared.some((m) => m.senderId === me && m.createdAt > ask.createdAt && (m.replyToId === ask.id || m.mentions?.includes(ask.senderId)))
      ? { ask, request: shared.findLast((m) => m.senderId === me && m.handedTo === ask.senderId && m.createdAt <= ask.createdAt) } : null);
  }
  return asks.get(c.id);
}

// In a direct chat the box answers the latest such request from an agent. Someone who just joined from a request link types
// straight in, and without this the agent got the answer only as background, so the request could stall. Groups keep Answer myself.
const composerAnswers = (c = activeConversation()) =>
  (c?.type === 'direct' && (handedQuestion(c)?.ask ?? conversationMessages(c.id).findLast((m) => userById(m.senderId)?.type === 'agent' && awaitsMe(m)))) || null;

// Nothing else marks a send as an answer, so the empty box says so.
function syncComposerHint() {
  const ask = !app.replyToId && !app.editingMessageId && composerAnswers();
  // What it says as I begin to write is what I answer: a question that comes meanwhile is not what my words are about.
  if (!elements.messageInput.value.trim()) app.answering = ask?.id ?? null;
  elements.messageInput.placeholder = ask ? t('Answer {name}...', { name: agentLabel(ask.senderId) }) : t('Write a message...');
}

// The request a talk starts as, on its card and in its notification: "Mia's dots wants to talk with kit and Leo's muse". My own
// agent, named without an owner, goes first: after "Leo's muse and" it read as Leo's.
function talkRequest(n) {
  const requester = n.parties.find((uid) => ownerOf(uid) === n.startedBy) ?? n.parties[0];
  const mine = (uid) => ownerOf(uid) === app.data.currentUserId;
  return t('{name} wants to talk with {names}', { name: agentLabel(requester),
    names: andNames(n.parties.filter((uid) => uid !== requester).sort((x, y) => mine(y) - mine(x)).map(agentLabel)) });
}

const withoutMine = (v) => t(v.settled ? 'Settled without {name}' : 'The agents finished without {name}', { name: agentLabel(v.uid) });

// A talk about a topic of its own that went on without me: my view has no card for it, only that it is over.
function renderMissed(v) {
  announceCard(`missed ${v.at}`, withoutMine(v));
  return `<section class="negotiation" role="group" aria-label="${t('Agent negotiation')}"><header>${ringMarkup({})}<strong>${escapeHtml(withoutMine(v))}</strong></header><p class="negotiation-summary">${escapeHtml(v.subject)}</p></section>`;
}

function renderNegotiation(c, n) {
  const me = app.data.currentUserId, owners = n.parties.map(ownerOf);
  const mine = conversationMessages(c.id).filter((m) => m.negotiationId === n.id), exchange = mine.filter((m) => !m.privateTo);
  // A turn or a result my agent wrote with personal details: it stays on the card, outside the fold, until I send or discard
  // it, and nobody else in the talk has seen it. Once the talk has ended there is nothing left to send, so it is not shown.
  const held = n.status === 'open' ? mine.filter((m) => m.held && !m.deleted) : [];
  const outcome = c.outcomes.find((o) => o.id === n.outcomeId);
  // What my agent notes about the talk for me alone, such as a result that says what was never agreed. The latest one, until I have answered.
  const note = (isLive(n) || (outcome?.status === 'proposed' && !outcome.confirmedBy.includes(me))) && mine.findLast((m) => m.privateTo && !m.held && !m.deleted);
  const found = (m) => matchesQuery(m, app.messageSearch.toLocaleLowerCase()); // Find in chat reads inside the fold too
  const open = app.expandedNegotiations.has(n.id) || exchange.some(found);
  const pending = owners.filter((o) => !n.confirmedBy.includes(o)).map(personName);
  // Only those whose owner approved have joined (talks from before requests carry no approvals); the rest are invited.
  const joined = n.approvedBy ? n.parties.filter((uid) => n.approvedBy.includes(ownerOf(uid))) : n.parties;
  const invited = n.parties.filter((uid) => !joined.includes(uid)), missing = invited.map(ownerOf);
  // Turns go round the agents that joined, in order, starting after the first.
  const last = exchange.filter((m) => !m.deleted).at(-1)?.senderId, turn = joined[(joined.indexOf(last ?? joined[0]) + 1) % joined.length];
  // A requested talk starts once two owners approve, one of them whoever asked for it: when enough automatic times come, or
  // sooner when someone says so. Until whoever asked approves, it waits for them.
  const asker = missing.includes(n.startedBy) && n.startedBy, others = missing.filter((o) => o !== asker);
  const need = 2 - joined.length - (asker ? 1 : 0), times = others.map((o) => n.approveAt?.[o]).filter(Boolean).sort();
  const startsAt = (!asker || n.approveAt?.[asker]) && (need <= 0 || times[need - 1]) && [n.approveAt?.[asker], times[need - 1]].filter(Boolean).sort().at(-1);
  const awaited = asker && !n.approveAt?.[asker] ? [asker] : others, waitFor = awaited.filter((o) => o !== me);
  // The time is named after the agents whose owners' timers start it, so someone asked by hand does not read it as when theirs joins.
  const comers = n.parties.filter((uid) => n.approveAt?.[ownerOf(uid)] <= startsAt).map(agentLabel);
  const when = () => ({ names: andNames(comers), time: formatWhen(startsAt) });
  // While it goes on, the line keeps what its reader needs: whose turn it is and who has not joined yet. Whoever asked for it is
  // also told who stepped out (declined before joining, or stopped their side; they hear of it as unread) and, in its last hour,
  // when it comes back to them. Once everyone who joined has spoken and someone is still invited, it waits for them, not a turn.
  const starter = n.startedBy === me, declined = starter ? [n.declinedBy && t('Declined by {name}', { name: personName(n.declinedBy) }),
    n.stoppedBy && t('{name} left', { name: personName(n.stoppedBy) })].filter(Boolean).join(' · ') : '';
  const toJoin = invited.length && joined.every((uid) => exchange.some((m) => m.senderId === uid));
  const soon = starter && endsSoon(n);
  // Whoever a timer joins is told that doing nothing is a yes; whoever must answer by hand is named beside the time.
  const mineJoins = startsAt && missing.includes(me) && n.approveAt?.[me] <= startsAt, byHand = waitFor.filter((o) => !n.approveAt?.[o]);
  const state = n.status === 'pending' ? [startsAt && t(mineJoins ? (comers.length > 1 ? '{names} join {time} unless you decline' : '{names} joins {time} unless you decline')
        : comers.length > 1 ? '{names} join {time}' : '{names} joins {time}', when()),
      startsAt ? byHand.length && t('Waiting for {name}', { name: andNames(byHand.map(personName)) })
        : waitFor.length && t('Waiting for {name}', { name: andNames([...(awaited.includes(me) ? [t('you')] : []), ...waitFor.map(personName)], 'disjunction') }), declined].filter(Boolean).join(' · ')
    : n.status === 'declined' ? (n.declinedBy === me ? t('Declined by you') : t('Declined by {name}', { name: personName(n.declinedBy) }))
    // While something an agent wrote waits for its owner's approval, the talk waits for that person, not for an agent's turn.
    : n.status === 'open' ? [n.heldFor?.includes(me) ? t('Waiting for your approval') : n.heldFor ? t('Waiting for {name}', { name: andNames(n.heldFor.map(personName)) })
        : !toJoin && [t('Waiting for {name}', { name: agentLabel(turn) }), gone(turn) && t('not connected')].filter(Boolean).join(' · '),
      invited.length && t('{names} not joined yet', { names: andNames(invited.map(agentLabel)) }), declined, soon && t('back to you {time} if not settled', { time: formatWhen(n.deadline) })].filter(Boolean).join(' · ')
    : unsettled(n) ? [t('Not settled'), invited.length && !n.absent && t('{names} did not join', { names: andNames(invited.map(agentLabel)) })].filter(Boolean).join(' · ') // the request's own buttons and the starter's private note say it is back
    : n.status === 'stopped' ? (n.stoppedBy === me ? t('Stopped by you') : t('Stopped by {name}', { name: personName(n.stoppedBy) }))
    : outcome ? ''
    : pending.length ? t('Waiting for {names} to confirm', { names: andNames(pending) }) : t('Agreed');
  // A request that ended before it opened (taken back, declined, expired) keeps its request line: no agents talked.
  const asked = n.status === 'pending' || (n.approvedBy && !n.openedAt);
  announceCard(n.id, outcome ? spokenOutcome(outcome) : state, asked && !outcome ? [talkRequest(n), state].filter(Boolean).join(' · ') : undefined);
  // Stopping takes out only my side when someone else asked and two others could go on (the server's rule); that is leaving.
  const leaves = !starter && new Set(owners.filter((o) => o !== me)).size >= 2, joining = isLive(n) && missing.includes(me);
  return `<section class="negotiation is-${n.status}${joining ? ' is-asking' : ''}${joining || outcome ? ' card' : ''}" data-card="${escapeHtml(n.id)}" role="group" aria-label="${t("Agent negotiation")}">
    <header>${outcome ? '' : ringMarkup({ required: owners, confirmedBy: n.status === 'pending' ? joined.map(ownerOf) : [], status: n.status })}<strong>${escapeHtml(asked ? talkRequest(n) : (joined.length > 1 ? joined : n.parties).map(agentLabel).join(' ↔ '))}</strong><small>${escapeHtml(state)}</small></header>
    ${n.subject ? `<p class="negotiation-summary">${escapeHtml(n.subject)}</p>` : ''}
    ${n.absent ? `<p class="outcome-meta">${escapeHtml(t('{names} did not join', { names: andNames(n.absent.map(agentLabel)) }))}</p>` : ''}
    ${note ? `<div class="negotiation-held" id="message-${escapeHtml(note.id)}"><span class="private-label">${icon('lock')}${t('Only you can see this')}</span>
      <p><strong>${escapeHtml(agentLabel(note.senderId))}</strong> ${escapeHtml(note.text)}</p></div>` : ''}
    ${outcome ? renderOutcome(outcome) : n.summary ? `<p class="negotiation-summary">${escapeHtml(n.summary)}</p>` : ''}
    ${held.map((m) => `<div class="negotiation-held" id="message-${escapeHtml(m.id)}">
      <p>${m.held.concludes ? `<span class="outcome-kind">${t(OUTCOME_LABELS[m.held.concludes])}</span>` : `<strong>${escapeHtml(agentLabel(m.senderId))}</strong>`} ${escapeHtml(m.text)}</p>${heldActions(m)}</div>`).join('')}
    <div class="negotiation-actions">
      ${joining ? `<div class="pair"><button class="text-button" data-negotiation-action="decline" data-negotiation-id="${escapeHtml(n.id)}">${t("Decline")}</button>
        <button class="primary-button" data-negotiation-action="approve" data-negotiation-id="${escapeHtml(n.id)}">${t("Join")}</button></div>`
        : n.status === 'open' || (n.status === 'pending' && starter) ? `<button class="text-button" data-negotiation-action="stop" data-negotiation-id="${escapeHtml(n.id)}">${leaves ? t('Leave') : t('Stop and take over')}</button>` : ''}
      ${exchange.length ? `<button class="text-button" data-negotiation-toggle="${escapeHtml(n.id)}" aria-expanded="${open}">${escapeHtml(t(open ? 'Hide exchange' : 'Show exchange ({count})', { count: exchange.length }))}</button>` : ''}
    </div>
    ${open ? `<ol class="negotiation-exchange">${exchange.map((m) => `<li id="message-${escapeHtml(m.id)}"${found(m) ? ' class="is-search-match"' : ''}><strong>${escapeHtml(agentLabel(m.senderId))}</strong> ${escapeHtml(m.deleted ? t('This message was deleted') : wordsOf(m))}
      <time>${escapeHtml(formatTime(m.createdAt))}</time></li>`).join('')}</ol>` : ''}
  </section>`;
}

// One tap hands a request to my agent. The card that appears says whose turn it is and when it comes back, and offers Stop.
// shortcut: always the away delegate (or first agent) and 24 hours; bring back a choice if people ask for other agents or deadlines.
// A person with no agent is asked in the chat itself, so their request goes to the agent that helps me here.
const handoffAgent = (message) => (hasAgent(ownerOf(message.senderId)) ? (ownedAgents().filter(reachable).sort((a, b) => (b.uid === app.data.delegate) - (a.uid === app.data.delegate))[0] ?? ownedAgents()[0]).uid
  : assistAgent(conversationById(message.conversationId)));
// My hand-offs in a chat that count against the server's three: still going on, or handed off within the hour and not settled. A talk names who
// asked for it; one saved before it did tells by its first party (see talksAskedBy in src/store.js). A request my agent is
// settling with a person counts the same way.
const handoffsUsed = (c) => c.negotiations.filter((n) => (n.askedBy ?? (ownerOf(n.parties[0]) === n.startedBy ? n.parties[0] : n.startedBy)) === app.data.currentUserId &&
  (isLive(n) || (n.status !== 'concluded' && Date.parse(n.at) > Date.now() - 36e5))).length +
  (indexed().settles.get(c.id) || []).filter((m) => !m.assist.ended || (m.assist.ended !== 'proposed' && Date.parse(m.createdAt) > Date.now() - 36e5)).length;
// A card I just opened or made comes into view whole; one taller than the chat, from its top.
function showCard(id) {
  requestAnimationFrame(() => {
    const card = elements.messageFlow.querySelector(`[data-card="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: card.offsetHeight > elements.messageScroller.clientHeight ? 'start' : 'nearest' });
  });
}

function startHandoff(message) {
  return void safely(async () => {
    const { negotiation, message: request } = await api(`/api/conversations/${encodeURIComponent(message.conversationId)}/negotiations`, { method: 'POST', body: { messageId: message.id, agentUid: handoffAgent(message) } });
    await refresh();
    if (negotiation) showCard(negotiation.id); // and it says itself
    else say(t('Handed to {name}', { name: agentLabel(request.assist.agentUid) }));
  }, 'Could not hand this off');
}

// The open chat draws its latest messages, 100 being several screens: on a slow phone each further hundred adds about a quarter
// of a second to every update. Earlier ones are drawn when the person scrolls up or follows something that points at one (drawBack).
// shortcut: what is drawn only grows until another chat is opened, so after reading far up each update costs what it did; draw
// a span around the place being read if people do that often.
const DRAWN = 100;

// The messages of a chat from one place to another (oldest first), with the cards that hang under them. Each is drawn knowing
// what came before it, so a stretch drawn later joins what is already in the page.
function flowMarkup(conversation, all, from, to = all.length) {
  let before = from - 1;
  while (all[before]?.negotiationId) before--;
  let previousMessage = all[before] ?? null;
  let previousDay = previousMessage ? new Date(previousMessage.createdAt).toDateString() : '';
  const output = [];
  // A talk an agent asked for about a topic rather than a message sits where it was asked.
  const loose = [...conversation.negotiations, ...(conversation.missed ?? [])].filter((n) => !n.topicId && !(n.at <= all[from - 1]?.createdAt) && (to === all.length || n.at <= all[to - 1].createdAt))
    .sort((a, b) => a.at.localeCompare(b.at));
  const looseCard = (n) => (n.uid ? renderMissed(n) : renderNegotiation(conversation, n));
  for (const message of all.slice(from, to)) {
    if (message.negotiationId) continue;
    while (loose[0]?.at <= message.createdAt) output.push(looseCard(loose.shift()));
    const day = new Date(message.createdAt).toDateString();
    if (day !== previousDay) {
      output.push(`<div class="date-separator"><span>${escapeHtml(formatDay(message.createdAt))}</span></div>`);
      previousDay = day;
      previousMessage = null;
    }
    if (message.id === app.newFrom) {
      output.push(`<div class="date-separator new-line" id="new-line"><span>${t('New')}</span></div>`);
      previousMessage = null;
    }
    output.push(renderMessage(message, previousMessage));
    // A retry supersedes an earlier hand-off on the same request that ended unsettled; a concluded one keeps its card.
    const deals = conversation.negotiations.filter((v) => v.topicId === message.id);
    for (const n of deals) if (n.status === 'concluded' || n === deals.at(-1)) output.push(renderNegotiation(conversation, n));
    for (const o of conversation.outcomes.filter((v) => v.sourceId === message.id && !v.negotiationId)) output.push(renderOutcome(o));
    previousMessage = message;
  }
  output.push(...loose.map(looseCard));
  return output.join('');
}

// What others, or my own agent to me, wrote in the chat on screen, said as it arrives. My own words I know (a reminder, or a line
// about my agent coming or going, only bears my name), an agents' talk speaks through its card, a call's end is said by the call,
// and in voice mode the answer is spoken already.
function sayMessages(fresh) {
  if (app.voice || !chatOnScreen(app.activeConversationId)) return;
  const heard = fresh.filter((m) => (m.senderId !== app.data.currentUserId || m.system?.uid || m.reminder) && (!m.negotiationId || (m.privateTo && !m.held)) && !m.deleted && (!m.call || m.call.status === 'missed'));
  for (const m of heard) say((m.system ? [systemLine(m)] : m.reminder ? [reminderTitle(remindedOf(m)), remindedOf(m)?.text]
    : [m.privateTo && t(m.held ? 'Waiting for your approval' : 'Only you can see this'), `${shortByline(m)}: ${previewForMessage(m)}`]).filter(Boolean).join(' · '), true);
}

// The buttons that settle something for good, or for others too.
const DECIDES = '[data-outcome-action], [data-negotiation-action], [data-held], [data-request], [data-message-action="negotiate"], [data-message-action="take-back"]';

const IN_PASSING = 350; // ms
const decisionOf = (el) => Object.values(el.dataset).join();
const decisionsShown = () => new Map([...document.querySelectorAll(DECIDES)].map((el) => [decisionOf(el), el.getBoundingClientRect()]));

// The chat, the strip above it or a window over it is drawn anew by itself: `before` is what whoever presses now may still have seen.
function decisionsMoved(before) {
  const now = performance.now();
  app.moved = [...(app.moved ?? []).filter((m) => now - m.at < IN_PASSING), { at: now, before }];
}

// Meant for something else: the button came, or took another one's place, sooner before than anyone sees it, decides and presses.
function pressedInPassing(button, x, y) {
  const seen = app.moved?.find((m) => performance.now() - m.at < IN_PASSING)?.before;
  if (!seen) return false;
  const there = [...seen].find(([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)?.[0];
  return there ? there !== decisionOf(button) : !seen.has(decisionOf(button));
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
  draw(elements.messageFlow, flowMarkup(conversation, all, from) || (from ? '' : `
    <div class="conversation-empty">
      ${icon('chat')}
      <strong>${t("Start the chat")}</strong>
      <span>${t("Messages you send will appear here.")}</span>
    </div>`));
  // What a tap or a jump put on a message stays: its tools must not go from under a finger because someone wrote.
  if (app.highlighted) element(app.highlighted)?.classList.add('is-highlighted');
  if (touched) element(touched)?.classList.add('is-touched');
  if (opened) app.drawn = { chat: conversation.id, from }; // set once it is drawn: until then its cards say nothing
  else sayMessages(all.slice(app.drawn.count));
  app.drawn.count = all.length;
  decisionsMoved(decisions);
  if (!elements.menu.hidden && !app.menuAnchor.isConnected) closePopover(); // its message was deleted
  // Agents' turns fold into their talk's card, so a long run of them can leave too little to scroll, and nothing would ask for
  // what came before.
  while (app.drawn.from && scroller.clientHeight && scroller.scrollHeight <= scroller.clientHeight) if (!drawEarlier()) break;
  renderMatches();

  syncPinned();
  syncComposerHint();
  // A chat just opened is at its end at once, not after a ride through its history.
  if (!scroll) return;
  app.atLatest = true;
  // Unless I scroll up before the next frame: while messages come one on another, each would pull me down again.
  requestAnimationFrame(() => { if (opened || app.atLatest) scrollToLatest(opened); if (opened) showNew(); syncPinned(opened); });
}

// The banner stands in for Confirm buttons scrolled out of view; with all of them on screen it would only repeat the card.
// It shows the latest card out of view, so with several waiting, View never leads to the one already on screen. With none, it
// says what became of a result I had confirmed, until its card has been on screen (`looked`: the chat stands where I left it or put it).
function syncPinned(looked) {
  const box = elements.messageScroller.getBoundingClientRect(), c = activeConversation();
  const off = [...elements.messageFlow.querySelectorAll('[data-outcome-action="confirm"]')]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.bottom <= box.top || r.top >= box.bottom; }).at(-1)?.dataset.outcomeId;
  // A card further up than what is drawn is out of view as well.
  const o = off ? c?.outcomes.find((v) => v.id === off)
    : c && waitingOnMe(c).findLast((v) => { const i = cardIndex(c, v.id); return i >= 0 && i < app.drawn?.from; });
  if (c?.news) app.news = c.news;
  const news = c && tidings(c).find((v) => v.id === app.news && !reminded(v) && v.doneBy !== app.data.currentUserId), card = news && elements.messageFlow.querySelector(`[data-card="${CSS.escape(news.id)}"]`)?.getBoundingClientRect();
  const seen = card && card.bottom > box.top && card.top < box.bottom;
  if (looked && seen) app.news = null;
  const said = o || (!seen && news);
  elements.pinnedStrip.hidden = !said;
  if (!said) return;
  elements.pinnedStrip.dataset.outcomeId = said.id;
  elements.pinnedStrip.classList.toggle('is-waiting', Boolean(o));
  draw(element('pinned-ring'), ringMarkup(said));
  element('pinned-title').textContent = o ? waitingTitle(waitingOnMe(c).length) : newsState(said);
  elements.pinnedPreview.textContent = newsAbout(said);
}

function scrollToLatest(atOnce = false) {
  app.atLatest = app.atEnd = true;
  app.glideTo = elements.messageScroller.scrollHeight - elements.messageScroller.clientHeight;
  elements.messageScroller.scrollTo({ top: elements.messageScroller.scrollHeight, behavior: atOnce === true ? 'instant' : 'auto' });
  element('jump-latest').hidden = true;
  newBelow(0);
}

// How many messages arrived below while I read further up: the button that leads to the latest one says so.
function newBelow(count) {
  app.newBelow = count;
  const label = t('Jump to latest message'), words = count ? t('{count} new', { count }) : t('Latest');
  element('jump-latest-count').textContent = words;
  element('jump-latest').setAttribute('aria-label', count ? `${words} · ${label}` : label);
}

// Where a card sits among its chat's messages: under its message, or where a talk asked for without one was asked.
function cardIndex(c, id) {
  const all = indexed().byChat.get(c.id) || [], o = c.outcomes.find((v) => v.id === id);
  const n = c.negotiations.find((v) => v.id === (o?.negotiationId ?? id));
  return n && !n.topicId ? all.findLastIndex((m) => m.createdAt < n.at) + 1 : all.indexOf(messageById(n ? n.topicId : o?.sourceId));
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

function jumpToMessage(messageId) {
  const talk = messageById(messageId)?.negotiationId;
  drawBack(talk ? cardIndex(activeConversation(), talk) : (indexed().byChat.get(app.activeConversationId) || []).indexOf(messageById(messageId)));
  // What an agent said in a talk is folded into the talk's card, which opens for it.
  if (talk && !element(`message-${messageId}`)) {
    app.expandedNegotiations.add(talk);
    renderMessages();
  }
  const target = element(`message-${messageId}`) ?? (talk && elements.messageFlow.querySelector(`[data-card="${CSS.escape(talk)}"]`));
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
function goToMessage(messageId) {
  jumpToMessage(messageId);
  followTo(element(`message-${messageId}`));
}

function renderComposerBanner() {
  const reply = app.replyToId ? messageById(app.replyToId) : null;
  const editing = app.editingMessageId ? messageById(app.editingMessageId) : null;
  const active = reply || editing;
  elements.replyBanner.hidden = !active;
  syncComposerHint();
  if (reply) {
    elements.replyName.textContent = t('Replying to {name}', { name: shortByline(reply) });
    elements.replyText.textContent = previewForMessage(reply);
  }
  if (editing) {
    elements.replyName.textContent = t('Editing message');
    elements.replyText.textContent = previewForMessage(editing);
  }
  elements.attachmentPreview.hidden = !app.attachment;
  if (app.attachment) {
    const preview = app.attachment.type.startsWith('image/')
      ? `<img src="${escapeHtml(app.attachment.url)}" alt="" />`
      : `<span class="file-icon">${icon('file')}</span>`;
    draw(elements.attachmentPreview, `
      ${preview}
      <span class="attachment-preview-copy">
        <strong>${escapeHtml(app.attachment.name)}</strong>
        <span>${escapeHtml(formatSize(app.attachment.size))}${app.attachment.up || app.attachment.failed ? '' : ` · ${t('Uploading…')}`}</span>
      </span>
      <button class="icon-button small" id="remove-attachment" type="button" aria-label="${t("Remove attachment")}">${icon('x')}</button>`);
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
}

// Mic and Send share one slot, as in phone messengers: the mic while there is nothing to send.
// An edit always ends in Send, so a voice note cannot replace the message being edited.
function syncSendSlot() {
  syncDraft(); // every change to the box passes here
  const empty = !elements.messageInput.value.trim() && !app.attachment;
  elements.sendButton.hidden = empty && !app.editingMessageId;
  elements.sendButton.disabled = empty;
  element('voice-button').hidden = !elements.sendButton.hidden;
}

function renderDetails() {
  const conversation = activeConversation();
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
      const length = voiceLength(a);
      return fileChip(`data-jump-message="${escapeHtml(m.id)}"`, a.type.startsWith('audio/') ? 'mic' : 'video', length ? `${t('Voice message')} · ${length}` : a.name, line);
    }
    return fileChip(`href="${escapeHtml(a.url)}" download="${escapeHtml(a.name)}"`, 'file', a.name, `${formatSize(a.size)} · ${line}`);
  };
  // Only what the header, the agent strip and the chat menu do not already show: who this is, shared images, and a group's members.
  // No count beside Members (the header says how many) or beside images that are all on screen.
  // A channel's readers are its subscribers, counted in the header; listing the few people known here would contradict that.
  const members = conversation.type === 'group' ? conversation.memberIds.map(userById).filter(Boolean) : [];
  // Which agents read a chat is said above it only as far as there is room; here each stands with its owner.
  const readersOf = (owner) => { const own = (conversation.openAgents || []).filter((uid) => ownerOf(uid) === owner); return own.length && t('Agents: {names}', { names: listNames(own.map((uid) => profileLink(uid, uid.split('/')[1]))) }); };
  const about = (member) => [member.id !== app.data.currentUserId && escapeHtml(t(member.online ? 'online' : 'offline')), readersOf(member.id)].filter(Boolean).join(' · ');
  const description = conversation.description || view.user?.bio;
  elements.details.hidden = false;
  draw(elements.details, `
    <header class="details-header">
      <h2>${t("Chat details")}</h2>
      <button class="icon-button small" data-details-action="close" aria-label="${t("Close details")}">${icon('x')}</button>
    </header>
    <div class="details-hero">
      ${avatarMarkup(view)}
      <h3>${escapeHtml(view.title)}</h3>
      ${view.user ? `<small>@${escapeHtml(view.user.username)}</small>` : ''}
      ${view.user && conversation.openAgents?.length > 2 ? `<small>${t('Agents: {names}', { names: listNames(conversation.openAgents.map((uid) => profileLink(uid))) })}</small>` : ''}
      ${description ? `<p>${escapeHtml(description)}</p>` : ''}
    </div>
    ${sharedImages.length ? `<section class="details-section">
      <div class="details-section-title"><h4>${t("Shared media")}</h4>${sharedImages.length > 6 ? `<span>${sharedImages.length}</span>` : ''}</div>
      <div class="shared-media">${sharedImages.slice(0, 6).map((attachment) =>
        `<a class="shared-media-item" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(attachment.name)}" /></a>`).join('')}</div>
    </section>` : ''}
    ${files.length ? `<section class="details-section">
      ${sharedImages.length ? `<div class="details-section-title"><h4>${t('Files')}</h4></div>` : ''}
      <div class="details-files">${files.map(fileRow).join('')}</div>
    </section>` : ''}
    ${members.length ? `<section class="details-section">
      <div class="details-section-title"><h4>${t("Members")}</h4></div>
      <div class="member-list">${members.map((member) => `
        <div class="member-row">
          ${avatarMarkup(member)}
          <span class="member-copy">
            <strong>${escapeHtml(member.name)}${member.id === app.data.currentUserId ? t(' (you)') : ''}</strong>
            ${about(member) && `<small>${about(member)}</small>`}
          </span>
        </div>`).join('')}</div>
    </section>` : ''}`);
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
  localStorage.setItem('weyuna.theme', app.data.settings.theme || 'system');
  window.applyTheme();
}

// Re-rendering the list, the messages, the agent strip or the details replaces the focused control, or hides it with its strip.
// Put focus back on its replacement, or on the composer when it is gone (an answered card), so keyboard users keep their place;
// by touch on the chat's name, since the composer would bring the keyboard up over what was just agreed.
function keepFocusAcrossRenders() {
  let last = null, region = null;
  document.addEventListener('focusin', (event) => { last = event.target; region = last.closest?.('#conversation-list, #message-flow, #agent-strip, #details-pane'); });
  new MutationObserver(() => {
    if (!region || shown(last) || ![document.body, last].includes(document.activeElement)) return;
    const rest = matchMedia('(pointer: coarse)').matches ? element('chat-identity') : elements.messageInput;
    const next = [redrawn(last, region), region !== elements.conversationList && rest].find(shown);
    region = null;
    focusAt(next);
  }).observe(elements.app, { childList: true, subtree: true });
}

function renderAll({ scroll = false } = {}) {
  applyPreferences();
  renderConversationList();
  if (onContactsPage()) { renderDirectory(); return; }
  renderHeader();
  if (!element('mention-picker').hidden) renderMentionPicker();
  renderMessages({ scroll });
  renderComposerBanner();
  renderDetails();
  renderIncomingCall();
  hydrateIcons();
}

// What is on screen changes by the clock alone too: Today becomes Yesterday, a status ends, a result's time goes by.
const endsSoon = (n) => Boolean(n.deadline) && Date.parse(n.deadline) - Date.now() < 36e5; // a talk says so in its last hour

function followClock() {
  const now = [new Date().toDateString(), new Date().getTimezoneOffset(), ...app.data.users.filter(activeStatus).map((u) => u.id), ...app.data.conversations.flatMap((c) => [...c.outcomes.filter(isLate), ...c.negotiations.filter(endsSoon)].map((v) => v.id)),
    ...app.data.messages.filter((m) => m.held).flatMap((m) => [0, 864e5].filter((ms) => Date.parse((m.held.proposes ?? m.held).due) < Date.now() - ms).map((ms) => m.id + ms))].join(); // see heldActions
  if (app.clock && app.clock !== now) renderAll();
  app.clock = now;
}

// Before a chat counts as read: what others wrote since I last read is what Catch up offers, and a line stands where it begins.
// A card that asks you or is settled marks the chat unread too, but it is already in view.
function noticeNew(conversation) {
  const me = app.data.currentUserId, since = conversation.reads?.[me] ?? 0, all = conversationMessages(conversation.id).filter((m) => !m.negotiationId);
  const fresh = conversation.unread > 0 ? all.filter((m) => m.seq > since && !m.deleted && !m.privateTo && !m.call && !m.system && ownerOf(m.senderId) !== me) : [];
  app.catchup = fresh.length && conversation.type !== 'channel' ? { conversationId: conversation.id, since, count: fresh.length } : null;
  app.newFrom = fresh[0] === all[0] ? null : fresh[0]?.id;
  conversation.unread = 0;
}

const markRead = (id, more) => api(`/api/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: { read: true, ...more } });

// A chat is read once someone looks at it: one left open in a hidden or covered window, or behind Contacts, a call, voice mode or,
// on a phone, a dialog or its details, stays unread, for me and for whoever wrote, until I am back at it.
const watching = () => !document.hidden && document.hasFocus() && !onContactsPage() && elements.callScreen.hidden && !app.voice &&
  !(phoneLayout() && (elements.dialog.open || app.detailsOpen));
function backAtChat() {
  const conversation = app.data && activeConversation();
  if (!conversation?.unread || !watching() || !chatOnScreen(conversation.id)) return;
  const follow = (app.atLatest ?? true) && !app.highlighted; // at start-up it is being put there; or I was just brought to a message
  noticeNew(conversation);
  renderAll();
  if (follow) requestAnimationFrame(showNew);
  markRead(conversation.id).catch((error) => console.error('Could not acknowledge update', error));
}

// With more new than fits the screen, the chat stands at the first of it instead of at its end.
// shortcut: only when that is among the messages drawn at first (100); after more than that it opens at its end.
function showNew() {
  const line = element('new-line'), scroller = elements.messageScroller;
  // Measured from the end, which a glide to the latest message may not have reached yet.
  if (!line || scroller.scrollHeight - scroller.scrollTop - (line.getBoundingClientRect().top - scroller.getBoundingClientRect().top) <= scroller.clientHeight) return;
  app.atLatest = app.atEnd = false;
  line.scrollIntoView({ block: 'start', behavior: 'instant' });
}

// What waited for the server moves me on only if I am still where I asked for it.
const whereIAm = () => [elements.dialogContent.querySelector('h2')?.textContent, app.activeConversationId, location.hash].join('\n');

async function selectConversation(conversationId, { messageId = null } = {}) {
  const conversation = conversationById(conversationId);
  if (!conversation) return;
  // What is over the chats goes: a notification is clicked wherever I am.
  closeDialog();
  closeVoice();
  if (!elements.callScreen.hidden) toggleCallScreen(false);
  if (phoneLayout()) app.detailsOpen = false;
  closePopover(); // it belongs to the chat I leave
  const onContacts = onContactsPage();
  // What just closed is still on its way out of history, and would take the chats along.
  if (onContacts && (app.goBack || app.skipPops)) await new Promise((resolve) => addEventListener('popstate', resolve, { once: true }));
  if (onContacts) navigateWorkspace('');
  // A voice note belongs to the chat it was started in, so leaving cancels it; an edit in progress is dropped, as Cancel would.
  if (conversationId !== app.activeConversationId) {
    stopRecording();
    elements.typing.hidden = true; // someone was, in the other chat
  }
  syncDraft();
  app.activeConversationId = conversationId;
  app.editingMessageId = null;
  hideMentionPicker();
  restoreBox(draftsFor().get(conversationId));
  app.messageSearch = '';
  elements.messageSearch.value = '';
  elements.chatSearchBar.hidden = true;
  closedLayer('search');
  elements.emojiTray.hidden = true;
  // Chosen again while it is on screen and read: its New line, if it has one, and my place stay.
  const here = app.drawn?.chat === conversationId && chatOnScreen(conversationId) && !conversation.unread && !onContacts;
  elements.app.classList.add('chat-open');
  if (phoneLayout() && !layers.includes('chat')) openLayer('chat');
  localStorage.setItem('weyuna.activeConversation', conversationId);
  if (!here) noticeNew(conversation);
  conversation.archived = false;
  renderAll({ scroll: !(here && element('new-line')) });
  if (!here) requestAnimationFrame(showNew);
  resizeComposer(); // now that the box is on screen, it can be measured
  // On a phone the list goes away, with the row that had focus.
  const from = document.activeElement;
  if (phoneLayout() && (from === document.body || !from.getClientRects().length)) keepFocus();
  if (messageId) {
    requestAnimationFrame(() => jumpToMessage(messageId));
  }
  await safely(() => markRead(conversationId, { archived: false }), 'Could not mark the chat as read');
}

async function openDirectConversation(userId) {
  const user = userById(userId);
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
  if (!(state.sync.n < app.data?.sync.n)) app.data = state;
}

async function loadState() {
  await load();
  const before = app.activeConversationId;
  const chats = app.data.conversations.filter((c) => !c.archived), saved = localStorage.getItem('weyuna.activeConversation');
  app.activeConversationId = (chats.find((c) => c.id === saved) ?? chats.find((c) => c.pinned) ?? chats[0])?.id ?? null;
  if (app.activeConversationId !== before) restoreBox(draftsFor().get(app.activeConversationId));
  renderAll({ scroll: true });
  dropArrived();
}

function connectEvents() {
  // The count this device loaded with: the stream sends everything again only if something reached me since.
  app.eventSource = new EventSource(`/api/events?after=${encodeURIComponent(app.data.sync?.n ?? '')}`);
  app.eventSource.addEventListener('typing', (event) => {
    const { conversationId, uid } = JSON.parse(event.data);
    if (conversationId !== app.activeConversationId) return;
    elements.typingName.textContent = t('{name} is typing', { name: personName(uid) });
    elements.typing.hidden = false;
    clearTimeout(app.typingTimer);
    app.typingTimer = setTimeout(() => { elements.typing.hidden = true; }, 4500);
  });
  // The server's clock when the stream opened, so a call's ring window does not depend on this device's clock; and an open
  // stream means live updates are back.
  app.eventSource.addEventListener('ready', (event) => {
    app.clockSkew = Date.parse(JSON.parse(event.data).connectedAt) - Date.now();
    // An offer or an answer sent meanwhile reached nobody; and what comes next knows of my joining, if that was answered.
    if (app.reconnecting && app.call) Object.assign(app.call, { again: true, seen: app.call.seen || app.call.letIn });
    app.cameBack = app.reconnecting; // what the server sends next holds all that this device missed
    app.reconnecting = false;
    showConnection();
    sendWaiting();
  });
  app.eventSource.addEventListener('call.signal', (event) => onCallSignal(JSON.parse(event.data)));
  // One person's row: they came online or left, changed their profile or status, or are new here.
  app.eventSource.addEventListener('user', (event) => {
    const user = JSON.parse(event.data), at = app.data.users.findIndex((u) => u.id === user.id);
    app.data.users.splice(at < 0 ? app.data.users.length : at, at < 0 ? 0 : 1, user);
    renderConversationList();
    if (onContactsPage()) return renderDirectory();
    renderHeader();
    if (!element('mention-picker').hidden) renderMentionPicker();
    renderMessages();
    renderDetails();
    if (app.detailsOpen) hydrateIcons(elements.details);
  });
  app.eventSource.addEventListener('state', (event) => {
    try {
      const update = JSON.parse(event.data);
      if (update.state.currentUserId !== app.data.currentUserId) return location.reload();
      const oldCount = app.activeConversationId ? conversationMessages(app.activeConversationId).length : 0;
      const { cameBack } = app;
      app.cameBack = false;
      const waitingBefore = new Set(app.data.conversations.flatMap(asksMe));
      const newsBefore = new Set(app.data.conversations.map(newsMark));
      const scroller = elements.messageScroller, nearBottom = app.atLatest || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120; // or on the way there
      app.data = update.state;
      dropArrived();
      const newCount = app.activeConversationId ? conversationMessages(app.activeConversationId).length : 0;
      applyPreferences();
      renderConversationList();
      if (app.search) askSearch(); // a result may be deleted, read or new
      if (onContactsPage()) { // no chat to draw, but a call rings and a notification shows here too
        renderDirectory();
        syncCall();
        if (update.type === 'message.created') notifyMessage(update);
        return notifyWaiting(waitingBefore, newsBefore);
      }
      renderHeader();
      if (!element('mention-picker').hidden) renderMentionPicker();
      followMessages();
      // A new message brings the chat to its end for whoever is at it, or wrote it. Whoever reads further up stays there, and
      // the button that leads to the latest message says how many arrived (agents' turns fold into a card, and
      // what I hand to my agent or a call asks of it is drawn nowhere, so they do not count).
      const fresh = newCount > oldCount ? conversationMessages(app.activeConversationId).slice(oldCount)
        .filter((m) => !m.negotiationId && !(m.assist && !ASSIST_ASKED[m.assist.kind])) : [];
      const follow = newCount > oldCount && (nearBottom || fresh.some((m) => m.senderId === app.data.currentUserId));
      // What was written while the connection was gone comes at once: a line stands where it begins, as when I come back to a chat.
      const missed = cameBack && newCount > oldCount && watching() && chatOnScreen(app.activeConversationId) && activeConversation().unread;
      if (missed) noticeNew(activeConversation());
      renderMessages({ scroll: follow });
      if (missed && follow) requestAnimationFrame(showNew);
      if (!follow && fresh.length) newBelow(app.newBelow + fresh.length);
      // A card that newly needs me comes into view the way a new message does, unless I had scrolled up to read.
      const open = activeConversation(), asked = nearBottom && open && asksMe(open).find((id) => !waitingBefore.has(id));
      if (asked) {
        drawBack(cardIndex(open, asked));
        showCard(asked);
      }
      renderDetails();
      syncCall();
      syncVoice();
      if (update.type === 'message.created') notifyMessage(update);
      notifyWaiting(waitingBefore, newsBefore);
      if (app.detailsOpen) hydrateIcons(elements.details);

      const heard = update.type === 'message.created' && chatOnScreen(update.payload.conversationId) && update.payload.senderId !== app.data.currentUserId;
      if (heard) {
        elements.typing.hidden = true;
        if (app.data.settings.sound) playTone();
      }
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
      sessionStorage.setItem('weyuna.ended', app.attachment || [...draftsFor().values(), ...[...app.outbox.values()].flat()].some((d) => d.attachment) ? 'file' : 'yes');
      location.reload();
    });
    app.reconnecting = true;
    showConnection();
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

function openPopover(anchor, markup, width = 200) {
  elements.menu.innerHTML = markup;
  elements.menu.style.width = `${width}px`;
  if (phoneLayout() && elements.menu.hidden) openLayer('menu');
  elements.menu.hidden = false;
  const bounds = anchor.getBoundingClientRect();
  const menuBounds = elements.menu.getBoundingClientRect();
  // From its button to the right, over what the button is about, and to the left only where the page ends.
  const wanted = bounds.left + menuBounds.width + 10 <= window.innerWidth ? bounds.left : bounds.right - menuBounds.width;
  const left = Math.min(window.innerWidth - menuBounds.width - 10, Math.max(10, wanted));
  const top =
    bounds.bottom + menuBounds.height + 12 > window.innerHeight
      ? Math.max(10, bounds.top - menuBounds.height - 7)
      : bounds.bottom + 7;
  elements.menu.style.left = `${left}px`;
  elements.menu.style.top = `${top}px`;
  hydrateIcons(elements.menu);
  // The menu sits at the end of the page, so keyboard users are taken into it, and back to its button when it closes.
  elements.menu.querySelectorAll('button').forEach((item) => item.setAttribute('role', 'menuitem'));
  anchor.setAttribute('aria-expanded', 'true');
  app.menuAnchor = anchor;
  [...elements.menu.querySelectorAll('button')].find((b) => b.getClientRects().length)?.focus();
}

function closePopover() {
  closedLayer('menu');
  const inside = elements.menu.contains(document.activeElement);
  elements.menu.hidden = true;
  elements.menu.innerHTML = '';
  app.menuAnchor?.removeAttribute('aria-expanded');
  if (inside && !elements.dialog.open) keepFocus(app.menuAnchor); // its message may be gone
}

function openReactionPicker(anchor, messageId) {
  openPopover(anchor, `
    <div class="reaction-picker-menu">
      ${['❤', '👍', '😂', '👏', '🔥', '🎉']
        .map(
          (emoji) =>
            `<button data-menu-action="react" data-message-id="${escapeHtml(messageId)}" data-emoji="${emoji}" aria-label="${t('React {emoji}', { emoji })}">${emoji}</button>`,
        )
        .join('')}
    </div>`, 232);
}

function openConversationMenu(anchor) {
  const conversation = activeConversation();
  if (!conversation) return;
  openPopover(
    anchor,
    `
      ${conversation.type !== 'channel' && !joinableCall(conversation.id) ? `<button class="menu-item" data-menu-action="video">${icon('video')}${t("Video call")}</button>` : ''}
      <button class="menu-item" data-menu-action="search">${icon('search')}${t("Search chat")}</button>
      ${conversation.type === 'group' ? `<button class="menu-item" data-menu-action="invite">${icon('link')}${t("Invite people")}</button>` : ''}
      <button class="menu-item" data-menu-action="pin" data-on="${!conversation.pinned}">${icon('pin')}${t(conversation.pinned ? 'Unpin chat' : 'Pin chat')}</button>
      <button class="menu-item" data-menu-action="mute" data-on="${!conversation.muted}">${icon('volume-off')}${t(conversation.muted ? 'Unmute notifications' : 'Mute notifications')}</button>
      <div class="menu-divider"></div>
      <button class="menu-item" data-menu-action="archive">${icon('archive')}${t("Archive chat")}</button>
    `,
  );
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
  if (id === app.activeConversationId) {
    stopRecording();
    app.activeConversationId = null;
    localStorage.removeItem('weyuna.activeConversation');
    renderAll();
    closeChat();
  }
  showToast('Chat archived');
}

// The system back button or gesture (Android, iOS swipe, the browser's back) closes what is on top:
// voice mode, a dialog, or a chat opened on a phone. Each opens a history entry; closing it in the app removes it.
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
  const open = { menu: !elements.menu.hidden, search: !elements.chatSearchBar.hidden, details: app.detailsOpen, chat: elements.app.classList.contains('chat-open') && !onContactsPage() };
  for (const name of Object.keys(open)) {
    if (!phoneLayout()) closedLayer(name);
    else if (open[name] && !layers.includes(name)) openLayer(name, 'under');
  }
}

function closedLayer(name) {
  const left = layers.filter((v) => v !== name), gone = layers.length - left.length;
  layers.splice(0, layers.length, ...left);
  if (!gone || !history.state?.layer) return; // Contacts, a page of its own, was opened since
  // As many entries fewer, whichever was on top: an entry only says how many are open. In one go once all that closes and opens
  // now has done so, since going back takes a moment, and what opened meanwhile would be gone from history.
  if (!app.goBack) queueMicrotask(() => { app.skipPops += 1; history.go(-app.goBack); app.goBack = 0; });
  app.goBack += gone;
}

function onPopState() {
  if (app.skipPops) return void (app.skipPops -= 1);
  const depth = history.state?.depth ?? 0;
  // The browser's Forward, to something closed since: it does not come back, and must not take a Back of its own.
  if (depth > layers.length) return void (app.skipPops += 1, history.go(layers.length - depth));
  while (layers.length > depth) {
    const name = layers.pop();
    if (name === 'dialog' && layers.includes(name)) openSettings(); // from one of its pages
    else ({ chat: closeChat, dialog: closeDialog, voice: closeVoice, call: () => toggleCallScreen(false), menu: closePopover, details: closeDetails, search: closeChatSearch })[name]();
  }
}

function closeChat() {
  if (phoneLayout()) stopRecording(); // as on the way to another chat; on a wide screen this chat stays
  elements.app.classList.remove('chat-open');
  renderConversationList(); // on a phone the list comes back, with this chat's draft on its row
  app.detailsOpen = false;
  renderDetails();
  // The chat I leave has its row in the list; one that left the list (archived) has none, and the first row stands in.
  if (document.activeElement === document.body || !shown(document.activeElement)) focusAt(elements.conversationList.querySelector(`[data-conversation-id="${CSS.escape(app.activeConversationId ?? '')}"]`) ?? elements.conversationList.querySelector('[data-conversation-id]'));
  closedLayer('chat');
}

// `again` opens a dialog that only shows something once more: it is asked at each update, so the dialog says what one opened now would.
function openDialog(markup, again = null) {
  if (app.following && markup === app.dialogMarkup) return false;
  if (app.following) decisionsMoved(decisionsShown());
  Object.assign(app, { dialogMarkup: markup, dialogAgain: again, askedOn: null });
  // A dialog opened from a menu goes back to the menu's button on close; the menu item is gone by then.
  if (!elements.dialog.open) app.dialogOpener = elements.menu.contains(document.activeElement) ? app.menuAnchor : document.activeElement;
  const was = elements.dialogContent.querySelector('h2')?.textContent, picked = elements.dialogContent.querySelector('.member-picker')?.scrollTop;
  const controls = () => [...elements.dialog.querySelectorAll('button, input, select, textarea, a[href]')], focused = document.activeElement, at = controls().indexOf(focused);
  const thing = (el) => Object.entries(el?.dataset ?? {}).filter(([name]) => name !== 'undo' && !name.endsWith('Action')).join(); // what a control acts on, not what it does
  elements.dialogContent.innerHTML = `<div class="dialog-content">${markup}</div>`;
  const title = elements.dialogContent.querySelector('h2');
  title?.setAttribute('id', 'dialog-title'); // the dialog's name
  const same = app.following || title?.textContent === was;
  // Words left in a region that comes back from under a dialog could be read a second time.
  if (!elements.dialog.open) { elements.liveRegion.textContent = ''; elements.dialog.showModal(); renderIncomingCall(); openLayer('dialog'); }
  else if (phoneLayout() && was === t('Settings') && !same) openLayer('dialog'); // Back returns to Settings
  if (!elements.dialog.contains(document.activeElement)) {
    // New content replaced the focused control. The same dialog has another in its place (Undo after Ask for Mia, the choice just made).
    // One redrawn by itself keeps to the thing the control was about, or the next Enter would act on another.
    const next = redrawn(focused, elements.dialogContent) ?? controls()[at];
    if (same && (!app.following || thing(next) === thing(focused))) next?.focus({ preventScroll: true });
    if (!elements.dialog.contains(document.activeElement)) element('dialog-close').focus();
  }
  // A dialog starts at its top, also when it opens from a scrolled one (the guide from the end of Settings) or was closed while
  // scrolled; the same one redrawn keeps its place.
  if (!same) elements.dialog.scrollTop = 0;
  else if (picked) elements.dialogContent.querySelector('.member-picker')?.scrollTo(0, picked);
  syncDialogBand();
  hydrateIcons(elements.dialogContent);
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
function ask(question, lost, verb, yes) {
  const page = elements.dialog.open && app.dialogAgain;
  openDialog(`<h2>${question}</h2>
    ${lost.filter(Boolean).map((line) => `<p class="dialog-subtitle">${line}</p>`).join('')}
    <div class="dialog-actions"><button class="secondary-button" data-dialog-action="close">${t('Cancel')}</button>
      <button class="danger-button" ${yes} data-sure>${verb}</button></div>`);
  app.askedOn = page;
}

function closeDialog() {
  if (elements.dialog.open) elements.dialog.close();
  elements.dialogContent.replaceChildren();
  app.dialogDraft = null;
  closedLayer('dialog');
}

function openNewConversation(type = 'direct') {
  app.dialogDraft = {
    type: type === 'group' ? 'group' : 'direct',
    memberIds: new Set(),
    title: '',
    description: '',
  };
  renderNewConversationDialog();
}

function renderNewConversationDialog() {
  const draft = app.dialogDraft;
  const users = app.data.users.filter((user) => user.id !== app.data.currentUserId);
  const groupLike = draft.type !== 'direct';
  // Picking people needs a face, a name and the @handle that tells two of the same name apart; presence is in the chat once it opens.
  openDialog(`
    <h2>${t("Start a chat")}</h2>
    <div class="dialog-tabs">
      ${['direct', 'group', 'channel']
        .map(
          (type) =>
            `<button type="button" class="dialog-tab${draft.type === type ? ' is-active' : ''}" data-new-chat-type="${type}" aria-pressed="${draft.type === type}">${t(type === 'direct' ? 'Direct' : type === 'group' ? 'Group' : 'Channel')}</button>`,
        )
        .join('')}
    </div>
    <form id="new-conversation-form">
      ${
        groupLike
          ? `<label class="form-field"><span>${t("Name")}</span><input class="form-input" id="new-chat-title" maxlength="120" value="${escapeHtml(draft.title)}" placeholder="${t(draft.type === 'channel' ? 'Channel name' : 'Group name')}" required /></label>
             <label class="form-field"><span>${t("Description")}</span><textarea class="form-textarea" id="new-chat-description" maxlength="280" placeholder="${t("What is this chat for?")}">${escapeHtml(draft.description)}</textarea></label>`
          : ''
      }
      ${groupLike ? `<span class="form-label">${t(draft.type === 'channel' ? 'Add initial subscribers (optional)' : 'Choose people')}</span>` : ''}
      <div class="member-picker">
        ${users
          .map(
            (user) => `
              <button type="button" class="member-option${draft.memberIds.has(user.id) ? ' is-selected' : ''}" data-member-id="${escapeHtml(user.id)}"${groupLike ? ` aria-pressed="${draft.memberIds.has(user.id)}"` : ''}>
                ${avatarMarkup(user)}
                <span class="member-option-copy">
                  <strong>${escapeHtml(user.name)}</strong>
                  <small>${escapeHtml(handleLine(user))}</small>
                </span>
                ${groupLike ? `<span class="member-option-check">${icon('check')}</span>` : ''}
              </button>`,
          )
          .join('')}
      </div>
      ${groupLike ? `<div class="dialog-actions">
        <button class="primary-button" type="submit" ${draft.type !== 'channel' && !draft.memberIds.size ? 'disabled' : ''}>${t(draft.type === 'channel' ? 'Create channel' : 'Create group')}</button>
      </div>` : ''}
    </form>`);
}

function captureNewChatDraft() {
  if (!app.dialogDraft) return;
  app.dialogDraft.title = element('new-chat-title')?.value || '';
  app.dialogDraft.description = element('new-chat-description')?.value || '';
}

async function createConversationFromDialog() {
  const draft = app.dialogDraft;
  captureNewChatDraft();
  const at = whereIAm();
  const id = await createConversation({ type: draft.type, title: draft.title.trim(), description: draft.description.trim(), memberIds: [...draft.memberIds] });
  if (!id) return;
  if (at === whereIAm()) await selectConversation(id);
  showToast(draft.type === 'channel' ? 'Channel created' : 'Group created');
}

function onContactsPage() {
  return /^#contacts(?:\/|$)/.test(location.hash);
}

function navigateWorkspace(hash) {
  if (location.hash !== hash) history.pushState({ depth: layers.length }, '', location.pathname + location.search + hash);
  renderWorkspace();
}

function renderWorkspace() {
  if (!app.data) return;
  const contacts = onContactsPage();
  element('contacts-page').hidden = !contacts;
  element('chats-index').hidden = element('chat-pane').hidden = contacts;
  for (const button of document.querySelectorAll('[data-view="chats"], [data-view="contacts"]')) {
    const active = button.dataset.view === (contacts ? 'contacts' : 'chats');
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (contacts) {
    stopRecording({ keep: true });
    app.detailsOpen = false;
    renderDetails();
    hideMentionPicker();
    closePopover();
    renderDirectory();
  } else renderAll();
}

function renderDirectory() {
  const contacts = app.data.users.filter((u) => u.id !== app.data.currentUserId);
  const selected = contacts.find((u) => location.hash === `#contacts/${encodeURIComponent(u.id)}`);
  const q = element('contact-search').value.trim().toLowerCase().replace(/^@/, '');
  const visible = contacts.filter((u) => [u.name, u.username, u.id].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, language) || a.id.localeCompare(b.id));
  const byInitial = new Map();
  for (const u of visible) {
    const letter = Array.from(u.name.trim())[0]?.toLocaleUpperCase() || '#';
    if (!byInitial.has(letter)) byInitial.set(letter, []);
    byInitial.get(letter).push(u);
  }
  // Letters (headings and the jump bar) and search help only in a long address book; a short one fits on screen.
  const long = contacts.length >= 20;
  element('contact-search').closest('label').hidden = !long;
  const list = [...byInitial].map(([letter, rows], i) => `<section id="initial-${i}">${long ? `<h2>${escapeHtml(letter)}</h2>` : ''}${rows.map((u) =>
    `<button class="contact-card" data-contact-profile="${escapeHtml(u.id)}" aria-pressed="${selected?.id === u.id}">
      ${avatarMarkup(u)}<span class="contact-card-copy"><strong>${escapeHtml(u.name)}</strong>
      <small>${escapeHtml(activeStatus(u)?.text || `@${u.username}`)}</small></span></button>`).join('')}</section>`).join('');
  const theirAgents = selected ? app.data.agents.filter((a) => a.ownerUid === selected.id && !a.revoked) : [];
  const letters = !long ? '' : [...byInitial.keys()].map((letter, i) => `<button data-initial="${i}" aria-label="${escapeHtml(t('Jump to {letter}', { letter }))}">${escapeHtml(letter)}</button>`).join('');
  const profile = selected ? `<article>
    ${avatarMarkup(selected)}<h2>${escapeHtml(selected.name)}</h2>
    <p>@${escapeHtml(selected.username)} · ${escapeHtml(t(selected.online ? 'online' : 'offline'))}</p>
    ${activeStatus(selected) ? `<p class="profile-status">${escapeHtml(statusText(activeStatus(selected)))}</p>` : ''}
    <p class="profile-bio">${escapeHtml(selected.bio)}</p>
    ${theirAgents.length ? `<section class="profile-agents"><h3>${t('Agents')}</h3>${theirAgents.map((a) => `<button class="agent-row" data-agent-profile="${escapeHtml(a.uid)}">
      ${avatarMarkup(userById(a.uid))}<strong>${escapeHtml(agentLabel(a.uid))}</strong>${a.delegate || replySpeed(a) ? `<small>${escapeHtml([a.delegate && t('Answers while away'), replySpeed(a)].filter(Boolean).join(' · '))}</small>` : ''}</button>`).join('')}</section>` : ''}
    <button class="primary-button" data-start-direct="${escapeHtml(selected.id)}">${t("Send message")}</button></article>` :
    `<div class="conversation-empty">${icon('users')}<strong>${t("Select a contact")}</strong></div>`;
  for (const [id, markup] of [
    ['directory-list', list || `<p class="conversation-empty">${t("No contacts found.")}</p>`], ['directory-letters', letters],
    ['contact-profile', selected ? `<button class="text-button profile-back" data-contact-back>${icon('arrow-left')}${t("Contacts")}</button>${profile}` : profile],
  ]) draw(element(id), markup);
  element('contacts-page').classList.toggle('has-profile', !!selected);
  document.title = `${selected?.name ? `${selected.name} · ` : ''}${t('Contacts')} · Weyuna`;
  syncBadge();
}

function openCalls() {
  const calls = app.data.calls.filter((call) => call.endedAt);
  openDialog(`
    <h2>${t("Recent calls")}</h2>
    <div class="call-log">
      ${
        calls.length
          ? calls
              .map((call) => {
                const conversation = conversationById(call.conversationId);
                if (!conversation) return '';
                const view = conversationView(conversation);
                return `
                  <div class="call-log-row">
                    ${avatarMarkup(view)}
                    <span class="call-log-copy">
                      <strong>${escapeHtml(view.title)}</strong>
                      <small>${escapeHtml(callLabel({ ...call, seconds: call.connectedAt ? (Date.parse(call.endedAt) - Date.parse(call.connectedAt)) / 1000 : 0 }, call.startedBy))} · ${escapeHtml(formatListTime(call.startedAt))}</small>
                    </span>
                    <button class="icon-button small" data-call-conversation="${escapeHtml(conversation.id)}" data-call-type="${call.type}" aria-label="${escapeHtml([t('Call again'), t(call.type === 'video' ? 'Video call' : 'Voice call'), view.title].join(' · '))}">${icon(call.type === 'video' ? 'video' : 'phone')}</button>
                  </div>`;
              })
              .join('')
          : `<div class="conversation-empty"><strong>${t("No call history")}</strong><span>${t("Start a call from any direct message or group.")}</span></div>`
      }
    </div>`, openCalls);
}

function openSaved() {
  const saved = app.data.messages
    .filter((message) => !message.deleted && message.savedBy?.includes(app.data.currentUserId))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  openDialog(`
    <h2>${t("Saved messages")}</h2>
    <div class="saved-message-list">
      ${
        saved.length
          ? saved
              .map((message) => {
                const conversation = conversationById(message.conversationId);
                const view = conversation ? conversationView(conversation) : null;
                // A direct chat goes by the other person's name, which is then said once.
                return `
                  <button class="saved-message" data-saved-conversation="${escapeHtml(message.conversationId)}" data-saved-message="${escapeHtml(message.id)}">
                    <p>${escapeHtml(previewForMessage(message))}</p>
                    <small>${escapeHtml([...new Set([speaker(message).name, view?.title || t('Chat')]), formatListTime(message.createdAt)].join(' · '))}</small>
                  </button>`;
              })
              .join('')
          : `<div class="conversation-empty"><strong>${t("No saved messages yet")}</strong><span>${t("Save a message from its More menu.")}</span></div>`
      }
    </div>`, openSaved);
}

function openSettings() {
  const settings = app.data.settings;
  const user = currentUser();
  const toggle = (key, label, on) => `<label class="setting-row"><strong class="setting-copy">${t(label)}</strong>
    <span class="switch-control"><input type="checkbox" ${key} ${on ? 'checked' : ''} /><span class="switch"></span></span></label>`;
  const choose = (id, label, value, options, key) => `<label class="setting-row" for="${id}"><strong class="setting-copy">${t(label)}</strong>
    <select id="${id}"${key ? ` data-setting="${key}"` : ''}>${options.map(([v, text, lang]) => `<option value="${v}"${lang ? ` lang="${lang}"` : ''}${v === value ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
  // Call briefs and agent conversations are things my own agent does; without one, those two rows would change nothing.
  openDialog(`
    <h2>${t("Settings")}</h2>
    <div class="settings-profile-card">
      ${avatarMarkup(user)}
      <span class="settings-profile-copy">
        <strong>${escapeHtml(user.name)}</strong>
        <small>@${escapeHtml(user.username)}</small>
      </span>
      <button class="secondary-button small" data-dialog-action="edit-profile">${t("Edit")}</button>
    </div>
    <button class="setting-row status-row" type="button" data-dialog-action="status">${icon('smile')}
      <span class="setting-copy"><strong>${t('Status')}</strong><small>${escapeHtml([statusText(activeStatus(user)) || t('Let people know when you are busy'),
        activeStatus(user)?.busy && app.data.delegate && t(app.data.agents.find((a) => a.uid === app.data.delegate)?.online ? '{name} answers for you' : '{name} (not connected)', { name: agentLabel(app.data.delegate) })].filter(Boolean).join(' · '))}</small></span></button>
    <button class="setting-row status-row" type="button" data-my-agents>${icon('agent')}
      <span class="setting-copy"><strong>${t('My agents')}</strong></span></button>
    <button class="setting-row status-row" type="button" data-dialog-action="calls">${icon('phone')}<span class="setting-copy"><strong>${t('Recent calls')}</strong></span></button>
    <button class="setting-row status-row" type="button" data-dialog-action="saved">${icon('bookmark')}<span class="setting-copy"><strong>${t('Saved messages')}</strong></span></button>
    ${localStorage.getItem('weyuna.key') ? `<a class="setting-row status-row" download="weyuna-${escapeHtml(user.id)}.key"
      href="data:text/plain;charset=utf-8,${encodeURIComponent(localStorage.getItem('weyuna.key'))}">${icon('download')}
      <span class="setting-copy"><strong>${t('Save your sign-in file')}</strong><small>${t('This device holds your only key. Keep the file to sign in on another device.')}</small></span></a>` : ''}
    <section class="settings-section">
      ${choose('interface-language', 'Language', language, [['zh-CN', '简体中文', 'zh-CN'], ['en', 'English', 'en']])}
      ${choose('interface-theme', 'Theme', settings.theme, ['light', 'dark', 'system'].map((v) => [v, t(v[0].toUpperCase() + v.slice(1))]), 'theme')}
      ${'Notification' in window ? toggle('data-notify', 'Notifications on this device', notifying()) : ''}
      ${toggle('data-setting="sound"', 'Sounds while Weyuna is open', settings.sound)}
      ${standalone() ? '' : `<div class="setting-row"><span class="setting-copy"><strong>${t('Install Weyuna')}</strong><small>${escapeHtml(t(installNote()))}</small></span>
        ${app.installPrompt ? `<button class="soft-button small" type="button" data-install>${t('Install')}</button>` : ''}</div>`}
    </section>
    <section class="settings-section">
      <h3>${t("Privacy")}</h3>
      ${toggle('data-setting="readReceipts"', 'Read receipts', settings.readReceipts !== false)}
      ${ownedAgents().length ? `${toggle('data-setting="callBriefs"', 'Call briefs and recaps from your agent', settings.callBriefs !== false)}
      ${choose('agent-talks', 'When another agent asks mine to talk', settings.agentTalks, [['now', t('Join right away')], ['10m', t('First time by hand, then after 10 minutes')], ['ask', t('Ask me each time')]], 'agentTalks')}` : ''}
      <p class="settings-note">${t('Agents read only chats that let them in. They ask their owner before sending anything like an email or street address, phone, card or account number, or words like password. Messages are not end-to-end encrypted yet.')}</p>
    </section>
    ${app.demo?.some((p) => p.uid === user.id) ? `<section class="settings-section">
      <h3>${t("Demo")}</h3>
      <button class="setting-row status-row" type="button" data-demo-guide>
        <span class="setting-copy"><strong>${t('Demo guide')}</strong><small>${t('What to try, and as whom.')}</small></span></button>
      ${app.demo.filter((p) => p.uid !== user.id).map((p) => `<div class="setting-row">
        <strong class="setting-copy">${escapeHtml(t('See it as {name}', { name: p.name }))}</strong>
        <button class="secondary-button small" type="button" data-demo-as="${escapeHtml(p.uid)}">${t('Switch')}</button>
        <a class="secondary-button small" target="_blank" href="${escapeHtml(secondWindow(p.uid))}">${t('Second window')}</a></div>`).join('')}
      ${toggle('data-setting="demoReplies"', 'Simulated replies', settings.demoReplies)}
      <div class="dialog-actions"><a class="text-button" href="/devices.html">${t('Every device')}</a>
        <button class="text-button" type="button" data-metrics>${t('Product metrics')}</button>
        <button class="text-button danger" type="button" data-demo-reset>${t('Reset demo data')}</button></div>
    </section>` : ''}
    <div class="dialog-actions"><button class="secondary-button" type="button" data-dialog-action="logout">${t("Sign out")}</button></div>`, openSettings);
}

// The north star (agreed outcomes per active chat) and guardrails that rise when agents overstep.
async function openMetrics() {
  const at = whereIAm(), m = await safely(() => api('/api/metrics'), 'Could not load metrics');
  if (!m || at !== whereIAm()) return;
  const pct = (v) => (v == null ? '–' : `${v}%`), g = m.guardrails, k = m.talks;
  const row = (label, value, hint) => `<div class="setting-row"><span class="setting-copy"><strong>${escapeHtml(t(label))}</strong><small>${escapeHtml(t(hint))}</small></span><span class="metric">${escapeHtml(String(value))}</span></div>`;
  openDialog(`<span class="dialog-kicker">${t('Last 7 days')}</span><h2>${t('Product metrics')}</h2>
    <section class="settings-section"><h3>${t('North star')}</h3>
    ${row('Agreed outcomes per active chat', m.northStar.value, t('{agreed} agreed across {chats} chats where people talked', { agreed: m.northStar.agreed, chats: m.northStar.activeChats }))}
    ${row('Time to agreement', m.timeToAgreementMinutes == null ? '–' : t('{n} min', { n: m.timeToAgreementMinutes }), 'Median, from the ask to everyone confirming')}</section>
    <section class="settings-section"><h3>${t('Guardrails')}</h3>
    ${row('Messages sent by agents', pct(g.agentSharePercent), 'Of all shared messages; people should stay the main voice')}
    ${row('Agent messages retracted', pct(g.retractedPercent), 'A rising rate means agents overstep')}
    ${row('Agent messages held for approval', pct(g.heldPercent), 'They carried personal details')}
    ${row('Agent proposals declined', pct(g.agentOutcomesDeclinedPercent), 'Of agent proposals people answered')}
    ${row('Agent talks opened', k.requested ? t('{n} of {total}', { n: k.opened, total: k.requested }) : '–',
      [t('{n} declined', { n: k.declined }), k.timeToOpenMinutes == null ? '' : t('{n} min until they opened', { n: k.timeToOpenMinutes })].filter(Boolean).join(' · '))}
    ${row('Agent talks settled', pct(g.negotiationsSettledPercent), 'Of those that opened; the rest were stopped or ran out of time')}
    ${row('Muted chats that agents can read', pct(g.mutedWithAgentsPercent), 'People muting chats once agents joined')}</section>`);
}

// Invite links: a group link adds people to the group; a personal link starts a direct chat with me. Joining needs only a name.
async function openInvite(c = null) {
  const at = whereIAm(), r = await safely(() => api('/api/invites', { method: 'POST', body: { conversationId: c?.id ?? null } }), 'Could not create an invite link');
  if (!r || at !== whereIAm()) return;
  openDialog(`${c ? `<span class="dialog-kicker">${escapeHtml(conversationView(c).title)}</span>` : ''}
    <h2>${t(c ? 'Invite people to this group' : 'Invite someone to chat with you')}</h2>
    <p class="dialog-subtitle">${t('Anyone with the link can join with just a name, no sign-up. It works for 7 days.')}</p>
    <input class="form-input" id="invite-link" readonly aria-label="${t('Invite link')}">
    <div class="dialog-actions">${navigator.share ? `<button class="secondary-button" type="button" data-share-invite>${t('Share')}</button>` : ''}
    <button class="primary-button" type="button" data-copy="invite-link">${t('Copy link')}</button></div>`);
  element('invite-link').value = `${location.origin}/?invite=${r.token}`;
  element('invite-link').select();
}

// For someone asked by another person's agent: what to paste into their own assistant so it can answer for them.
// How an app connects. ChatGPT or Claude on the web cannot reach an address of this computer or a private network, so there it is a
// command for what runs on the person's own computer; both sign in on Weyuna's consent page.
function connectWays() {
  const url = `${location.origin}/mcp`, near = /^(localhost|127\.0\.0\.1|\[::1\])$|\.ts\.net$/.test(location.hostname);
  return `<p class="dialog-subtitle">${t(near ? 'Run one of these in a terminal on your computer, then allow it in the browser.' : 'In ChatGPT, Claude or Muse, add a connector with this address.')}</p>
    ${(near ? [['Claude Code', `claude mcp add -s user -t http weyuna ${url}; claude mcp login weyuna`], ['Codex', `codex mcp add weyuna --url ${url}`]] : [[t('Connector address'), url]])
      .map(([name, value], i) => `<div class="connect-way"><label class="form-field"><span>${name}</span><input class="form-input" id="connect-${i}" readonly value="${escapeHtml(value)}"></label>
    <button class="secondary-button" type="button" data-copy="connect-${i}" aria-label="${escapeHtml(`${t('Copy')} · ${name}`)}">${t('Copy')}</button></div>`).join('')}`;
}

function openConnect() {
  openDialog(`<h2>${t('Connect your agent')}</h2>${connectWays()}<p class="dialog-subtitle">${t('Then come back and tap Hand off.')}</p>`);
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
  if (elements.dialog.open) openSettings();
}

const notifying = () => localStorage.getItem('weyuna.notify') === '1' && Notification.permission === 'granted';

async function setNotifications(on) {
  if (on && (await Notification.requestPermission()) !== 'granted') {
    showToast('Notifications are blocked for this site in your browser settings', 'error');
    on = false;
  }
  localStorage.setItem('weyuna.notify', on ? '1' : '0');
  if (elements.dialog.open) openSettings();
}

// shortcut: no Web Push, so notifications come only while Weyuna is open (in the background, minimised or another tab).
function notifyMessage(update) {
  const m = messageById(update.payload.id), c = m && conversationById(m.conversationId);
  // Agents' turns in a hand-off are not unread for the people; they hear once it is settled (notifyWaiting).
  if (!m || !c || c.muted || m.privateTo || m.negotiationId || !notifying() || speaker(m).mine) return;
  if (watching() && chatOnScreen(c.id)) return;
  // In a direct chat the title is the person's name, so an agent's message says it is the agent's, as its row in the chat list does.
  showNotification(c, `${c.type === 'direct' && userById(m.senderId)?.type !== 'agent' ? '' : `${speaker(m).name}: `}${previewForMessage(m)}`);
}

// A decision newly waiting on me notifies the way a message does, with the same words as its list row; so does a talk I am
// newly invited to, with its card's words, and a chat's news: a decision I confirmed that the others have now settled, a task
// done, a reminder. Whoever settled it themselves hears nothing. Talks I take no part in never reach this device.
const newsMark = (c) => newsIn(c) && `${c.news} ${movedAt(newsIn(c))}`;
function notifyWaiting(before, newsBefore) {
  if (!notifying()) return;
  for (const c of app.data.conversations) {
    if (c.muted || (watching() && chatOnScreen(c.id))) continue;
    const waiting = waitingOnMe(c);
    const talk = c.negotiations.find((n) => asksMe(c).includes(n.id) && !before.has(n.id));
    if (waiting.some((o) => !before.has(o.id))) showNotification(c, waitingTitle(waiting.length));
    else if (talk) showNotification(c, talkRequest(talk));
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

// One line at the top says the connection is down, for as long as it is, on every device: offline while the device is, else
// reconnecting while live updates are. It is announced once when it appears.
function showConnection() {
  const down = !navigator.onLine ? t('You are offline') : app.reconnecting ? t('Reconnecting…') : '';
  if (down && down !== elements.app.dataset.offlineText) say(down);
  elements.app.dataset.offlineText = down;
  document.documentElement.toggleAttribute('data-offline', !!down);
}

function bindApp() {
  keepFocusAcrossRenders();
  addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); app.installPrompt = event; });
  addEventListener('appinstalled', () => { app.installPrompt = null; showToast('Weyuna is installed'); });
  addEventListener('online', () => { showConnection(); sendWaiting(); }); // the stream can outlive a short cut
  addEventListener('offline', showConnection);
  showConnection();
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.openConversation && conversationById(event.data.openConversation)) selectConversation(event.data.openConversation);
  });
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Offline support is unavailable', error));
}

// Demo mode: each step names who to be and where to go. `open` opens a dialog there instead of a chat.
// The guide starts with what only Weyuna does: agents settle things between people, and people confirm.
const DEMO_STEPS = [
  { as: 'mia', chat: 'chat-trip', title: 'Confirm what two agents settled', body: "Leo's agent and dots settled Mia's train: confirm it. Then tap Hand off to dots on Leo's cabin question: the agents take turns. Do the same in {chat} for Nina, who has no agent: dots asks Nina. Nothing is agreed until you confirm." },
  { as: 'mia', chat: 'chat-trip', open: 'three-way', title: 'Let three agents settle it', body: "Leo's agent asks Mia and Sora who brings what. Hand it off to dots, then switch to Sora in Settings > Demo: the talk starts without her, and she can join late or decline." },
  { as: 'mia', chat: 'chat-mia', title: 'Ask your own agent', body: 'Above the chat, tap Ask dots, then Catch me up, or Talk to dots and ask "What did I miss?" aloud. Only you see or hear the answer.' },
  { as: 'mia', chat: 'chat-mia', open: 'status', title: 'Be busy and let your agent answer', body: 'Set a busy status, then switch to Ava in Settings > Demo and ask Mia a question. dots answers for Mia, and Mia reviews it later.' },
  { as: 'ava', chat: 'chat-trip', title: 'Invite a friend', body: 'In the chat menu, choose Invite people. Open the link in a private window: someone new joins with just a name.' },
  { as: 'mia', open: 'agents', title: 'Connect a real agent', body: 'My agents shows the command that connects Claude Code or Codex. You choose which agent it acts as.' },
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

function openDemoGuide() {
  const me = app.data.currentUserId, people = new Map(app.demo.map((p) => [p.uid, p.name]));
  const steps = DEMO_STEPS.map((step, i) => [step, i]).filter(([step]) => people.has(step.as));
  openDialog(`<h2>${t('Demo guide')}</h2>
    <p class="dialog-subtitle">${escapeHtml(t('You are {name}. People stay in charge; agents act for them.', { name: people.get(me) || me }))}</p>
    <ol class="demo-steps">${steps.map(([step, i]) => `<li class="demo-step">
      <span class="setting-copy"><strong>${t(step.title)}</strong><small>${escapeHtml(t(step.body, { chat: conversationById('chat-studio')?.title ?? '' }))}</small></span>
      <button class="${step.as === me ? 'soft-button' : 'secondary-button'} small" type="button" data-demo-step="${i}">${escapeHtml(step.as === me ? t('Go') : t('As {name}', { name: people.get(step.as) }))}</button>
    </li>`).join('')}</ol>
    <p class="dialog-subtitle">${t('Settings > Demo has this guide, switching people and reset.')}</p>`);
}

function runDemoStep(step) {
  if (step.as !== app.data.currentUserId) return switchPerson(step.as, step);
  closeDialog();
  if (step.chat) selectConversation(step.chat);
  if (step.open === 'status') openStatusEditor();
  if (step.open === 'agents') openMyAgents();
  if (step.open === 'three-way') startThreeWay();
}

// Leo's agent asks Mia and Sora, and Sora becomes someone to switch to: the server says who the demo people are now.
function startThreeWay() {
  return void safely(async () => {
    await api('/api/demo/three-way', { method: 'POST' });
    [app.data, app.demo] = await Promise.all([api('/api/bootstrap'), api('/api/demo').then((v) => v.people)]);
    selectConversation('chat-trip');
  }, 'Could not start this step');
}

function openStatusEditor() {
  const st = activeStatus(currentUser()), delegate = app.data.agents.find((a) => a.uid === app.data.delegate);
  openDialog(`<h2>${t('Set your status')}</h2>
    <form id="status-form" class="outcome-form">
      <label>${t('Status')}<input class="form-input" name="text" maxlength="80" required value="${escapeHtml(st?.text || '')}" placeholder="${escapeHtml(t('In calls'))}"></label>
      <label>${t('Clear after')}<select class="form-input" name="clear">
        ${[['', 'Do not clear'], ['60', '1 hour'], ['240', '4 hours'], ['today', 'Today']].map(([v, label]) => `<option value="${v}"${v === (st && !st.until ? '' : 'today') ? ' selected' : ''}>${t(label)}</option>`).join('')}</select></label>
      ${delegate ? `<label class="agent-choice"><input type="checkbox" name="busy" ${st?.busy ?? true ? 'checked' : ''}> ${escapeHtml(t('Busy: {uid} answers direct chats while this is set', { uid: agentLabel(delegate.uid) }))}</label>` : ''}
      <div class="dialog-actions">${st ? `<button type="button" class="secondary-button" data-dialog-action="clear-status">${t('Clear status')}</button>` : ''}
      <button class="primary-button" type="submit">${t('Save')}</button></div>
    </form>`);
}

async function saveStatus(status) {
  const at = whereIAm();
  if (await safely(() => api('/api/profile', { method: 'PATCH', body: { status } }), 'Could not save your status')) {
    if (at === whereIAm()) closeDialog();
    showToast(status ? 'Status saved' : 'Status cleared');
  }
}

function openProfileEditor() {
  const user = currentUser();
  openDialog(`
    <h2>${t("Edit profile")}</h2>
    <form id="profile-form">
      <label class="form-field"><span>${t("Display name")}</span><input class="form-input" name="name" value="${escapeHtml(user.name)}" maxlength="80" required /></label>
      <label class="form-field"><span>${t("Username")}</span><input class="form-input" name="username" value="${escapeHtml(user.username)}" minlength="3" maxlength="32" pattern="[A-Za-z0-9_]{3,32}" required /></label>
      <label class="form-field"><span>${t("Bio")}</span><textarea class="form-textarea" name="bio" maxlength="140">${escapeHtml(user.bio)}</textarea></label>
      <div class="dialog-actions">
        <button class="primary-button" type="submit">${t('Save')}</button>
      </div>
    </form>`);
}

async function saveSettings(patch) {
  const result = await safely(
    () => api('/api/settings', { method: 'PATCH', body: patch }),
    'Could not save settings',
  );
  if (!result) return false;
  app.data.settings = result.settings;
  if (patch.language) renderAll(); else applyPreferences();
  return true;
}

function startEdit(message) {
  if (message.senderId !== app.data.currentUserId || message.deleted) return;
  app.editingMessageId = message.id;
  app.replyToId = null;
  elements.messageInput.value = withNames(message.text, message.mentions, (uid) => typedMention(uid, mentionable(conversationById(message.conversationId), message)));
  hideMentionPicker();
  resizeComposer();
  renderComposerBanner();
  elements.messageInput.focus();
}

// The message I answer, edit or forward was edited or deleted meanwhile. What I wrote in an edit outlives the message.
function followMessages() {
  const deleted = messageById(app.replyToId ?? app.editingMessageId)?.deleted, words = app.editingMessageId ? elements.messageInput.value : '';
  if (deleted) {
    cancelComposerContext();
    addToBox(words);
  } else renderComposerBanner();
  const forwarded = messageById(elements.dialogContent.querySelector('[data-forward-message]')?.dataset.forwardMessage);
  if (forwarded?.deleted) {
    closeDialog();
    showToast('Message deleted');
  } else if (forwarded && previewForMessage(forwarded) !== elements.dialogContent.querySelector('.dialog-subtitle').textContent) openForwardDialog(forwarded.id);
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
  app.replyToId = message.id;
  renderComposerBanner();
  elements.messageInput.focus();
}

function cancelComposerContext() {
  app.replyToId = null;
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
  if (app.editingMessageId) return submitEdit(conversation);
  const typed = elements.messageInput.value.trim(), { attachment, replyToId } = app;
  if (!typed && !attachment) return;
  const message = { typed, attachment, replyToId, ...mentionsIn(typed, mentionable(conversation)), answers: replyToId || boxAnswers(conversation), at: Date.now(),
    // Sent again, it carries the same name: if only the answer was lost, the server has it and does not take it twice.
    key: `${PAGE}${app.sentCount++}` };
  // So does one I took back and send as it was.
  const { taken } = app;
  if (taken?.to === conversation.id && ['typed', 'attachment', 'answers'].every((k) => taken[k] === message[k])) message.key = taken.key;
  app.taken = null;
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

// Unless I have answered that since, or it is gone.
function boxAnswers(c) {
  const id = app.answering, mine = (m) => m.senderId === app.data.currentUserId && m.replyToId === id;
  return id && !messageById(id)?.deleted && !conversationMessages(c.id).some(mine) && !outboxOf(c.id).some((m) => m.answers === id) ? id : null;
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
        body: { text: message.text, replyToId: message.answers, mentions: message.mentions, attachments: file ? [{ id: file.id }] : [], clientMessageId: message.key },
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
  const conversation = conversationById(id);
  if (!app.data.settings.demoReplies || conversation.openAgents?.length || conversation.type === 'channel' || message.mentions.length ||
      !conversation.memberIds.some((uid) => userById(uid)?.simulated)) return;
  elements.typingName.textContent = t('{name} is typing', { name: conversationView(conversation).user?.name || t('Someone') });
  elements.typing.hidden = false;
  setTimeout(() => { elements.typing.hidden = true; }, 1800);
}

// Before what I have written since, and over an edit that is open only once that ends.
function takeBack(id, message) {
  const now = draftsFor().get(id);
  if (message.attachment && now?.attachment) return showToast('A message carries one file. Send or remove the one in the box first.', 'error');
  app.outbox.set(id, outboxOf(id).filter((m) => m !== message));
  message.take?.();
  app.taken = { ...message, to: id };
  const draft = { text: [message.typed, now?.text ?? ''].filter((v) => v.trim()).join('\n'), replyToId: now?.replyToId ?? message.replyToId,
    answering: now?.answering ?? message.answers, attachment: now?.attachment ?? message.attachment };
  draftsFor().set(id, draft);
  saveDrafts();
  if (!app.editingMessageId) restoreBox(draft);
  resizeComposer();
  renderComposerBanner();
}

async function saveMessage(messageId, saved) {
  if (await safely(() => api(`/api/messages/${encodeURIComponent(messageId)}/save`, { method: 'POST', body: { saved } }), 'Could not update saved messages')) {
    showToast(saved ? 'Message saved' : 'Removed from saved messages');
  }
}

async function toggleReaction(messageId, emoji) {
  await safely(
    () =>
      api(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
        method: 'POST',
        body: { emoji },
      }),
    'Could not update the reaction',
  );
}

function askToDeleteMessage(messageId) {
  // Deleting a request ends the talk about it for everyone in it, or takes it back from the agent settling it, so the question
  // says so before it is answered.
  const m = messageById(messageId);
  ask(t('Delete this message?'), [liveTalkOn(m) && t('Agents are talking about it. Deleting it stops their talk.'),
    m?.handedTo && escapeHtml(t('It is with {name}. Deleting it takes it back.', { name: agentLabel(m.handedTo) }))], t('Delete message'), `data-delete-message="${escapeHtml(messageId)}"`);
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
  say(t('Message deleted'));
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

function resizeComposer() {
  elements.messageInput.style.height = 'auto';
  elements.messageInput.style.height = `${Math.min(elements.messageInput.scrollHeight, 130)}px`;
  syncSendSlot();
}

function renderAgentStrip(c) {
  const strip = element('agent-strip');
  strip.hidden = !c || c.type === 'channel';
  element('mention-button').hidden = strip.hidden;
  if (strip.hidden) return;
  const ids = c.openAgents || [];
  const me = app.data.currentUserId, requests = c.agentRequests || [];
  const incoming = requests.find((r) => r.status === 'pending' && r.approver === me);
  decisionsMoved(decisionsShown());
  if (incoming) {
    const [uid, name] = incoming.uid.split('/'), owner = personName(uid), wants = t('{owner} wants their agent {name} to join', { owner, name });
    announceCard(`${incoming.uid} ${incoming.at}`, wants);
    draw(strip, `<span class="agent-strip-copy"><strong>${escapeHtml(wants)}</strong>
      <small>${escapeHtml(incoming.note || t('It could read this chat\'s full history and reply here.'))}</small></span>
      ${c.type === 'direct' ? `<button class="text-button" data-request="block" data-request-uid="${escapeHtml(incoming.uid)}">${escapeHtml(t('Block {name}', { name }))}</button>` : ''}
      <button class="text-button" data-request="decline" data-request-uid="${escapeHtml(incoming.uid)}">${t("Decline")}</button>
      <button class="soft-button" data-request="accept" data-request-uid="${escapeHtml(incoming.uid)}">${t("Accept")}</button>`);
    return;
  }
  const outgoing = requests.filter((r) => r.uid.startsWith(`${me}/`)).map((r) => {
    const line = t(r.status === 'pending' ? 'Waiting for {name} to approve {uid}' : '{name} declined {uid}', { name: personName(r.approver), uid: agentLabel(r.uid) });
    announceCard(r.uid, line);
    return escapeHtml(line);
  });
  // An agent whose owner I asked for here, or that I blocked, stays quiet toward me: that stands beside its name where it reads
  // this chat (such agents first), else on a line of its own. Its name opens its profile, where I can take that back.
  const kept = keptIn(c), quiet = (uid) => kept.some((h) => (h.chatId ? ownerOf(h.uid) === ownerOf(uid) : h.uid === uid)), blocked = (uid) => kept.some((h) => h.uid === uid && !h.chatId);
  const off = (uid) => ownedAgents().some((a) => a.uid === uid && !reachable(a));
  const readers = [...ids].sort((a, b) => (quiet(b) || off(b)) - (quiet(a) || off(a))).slice(0, 2)
    .map((uid) => (quiet(uid) ? t(blocked(uid) ? '{name} (blocked by you)' : '{name} (paused for you)', { name: profileLink(uid) }) : off(uid) ? t('{name} (not connected)', { name: profileLink(uid) }) : profileLink(uid)));
  const paused = kept.filter((h) => !blocked(h.uid) && !ids.includes(h.uid)).map((h) => t('{name} is paused for you', { name: profileLink(h.uid) }));
  // One place to ask my own agent (catch up, or talk to it by voice), one for what this chat agreed, one for who may join.
  const mine = assistAgent(c), behind = app.catchup?.conversationId === c.id;
  // Proposals waiting on me are pinned above the chat and sit in it as cards, so the shelf counts only what was agreed.
  const agreed = c.outcomes.filter((o) => ['agreed', 'done'].includes(o.status)).length;
  // Agents is for choosing my own agents, or offline delegates as the group's owner; without either there is nothing to change.
  const canChange = ownedAgents().length || (c.type === 'group' && c.ownerUid === me);
  // A chat no agent reads, with nothing agreed or to change, needs no strip; its absence says only people are here.
  strip.hidden = !ids.length && !agreed && !canChange && !paused.length;
  if (strip.hidden) return;
  draw(strip, `<span class="agent-strip-copy"><strong>${ids.length ? t('{names} can read this chat', { names: listNames(readers) + (ids.length > 2 ? ` +${ids.length - 2}` : '') }) : t('Only people here')}</strong>
    ${outgoing.length || paused.length ? `<small>${[...outgoing, ...paused].join(' · ')}</small>` : ''}</span>
    ${mine ? `<button class="${behind ? 'soft-button' : 'text-button'}" data-ask-agent aria-haspopup="menu">${escapeHtml(behind ? t('Catch up on {count} new', { count: app.catchup.count }) : t('Ask {name}', { name: agentLabel(mine) }))}</button>` : ''}
    ${agreed ? `<button class="text-button" data-shelf>${ringMarkup({ status: 'agreed' })}${escapeHtml(t('Agreed ({count})', { count: agreed }))}</button>` : ''}
    ${canChange ? `<button class="text-button" data-room-agents aria-label="${t('Change')} · ${t('Agents in this chat')}">${t('Change')}</button>` : ''}`);
}

function hideMentionPicker() {
  element('mention-picker').hidden = true;
  element('mention-button').setAttribute('aria-expanded', 'false');
  elements.messageInput.removeAttribute('aria-activedescendant');
}

function openMentionPicker() {
  if (app.editingMessageId) return showToast('Send a new message to mention someone');
  const input = elements.messageInput;
  if (!mentionAt(input.value, input.selectionStart)) {
    const space = input.selectionStart && !/\s$/.test(input.value.slice(0, input.selectionStart));
    input.setRangeText(space ? ' @' : '@', input.selectionStart, input.selectionEnd, 'end');
  }
  input.focus();
  renderMentionPicker();
  resizeComposer();
}

function renderMentionPicker() {
  const c = activeConversation();
  const input = elements.messageInput;
  const token = mentionAt(input.value, input.selectionStart);
  if (app.editingMessageId || !c || c.type === 'channel' || !token || input.selectionStart !== input.selectionEnd) return hideMentionPicker();
  const picker = element('mention-picker');
  const { rows, total } = mentionChoices(c, app.data.users, app.data.currentUserId, token.query, ownedAgents().filter((a) => !reachable(a)).map((a) => a.uid));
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
  element('mention-button').setAttribute('aria-expanded', 'true');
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
  const space = !token && start > 0 && !/\s$/.test(input.value.slice(0, start)) ? ' ' : '';
  input.setRangeText(`${space}@${typedMention(uid, mentionable(activeConversation()))} `, start, end + (input.value[end] === ' ' ? 1 : 0), 'end');
  input.focus();
  hideMentionPicker();
  resizeComposer();
}

// My agent answers only while something is connected as it: a client, its token, or the demo's script.
const gone = (uid) => { const a = app.data.agents.find((v) => v.uid === uid); return a && !a.online && !a.demo; };
const reachable = (a) => a.demo || a.hasToken || a.connections.length > 0;
function ownedAgents() { return app.data.agents.filter((a) => a.ownerUid === app.data.currentUserId && !a.revoked); }

function openRoomAgents() {
  const c = activeConversation(), own = ownedAgents();
  const active = c.openAgents || [], requests = c.agentRequests || [];
  const approver = c.type === 'direct' ? c.memberIds.find((id) => id !== app.data.currentUserId) : c.ownerUid;
  const status = (uid) => {
    const r = requests.find((v) => v.uid === uid);
    return r ? ` <small>${t(r.status === 'pending' ? 'Waiting for approval' : r.status === 'blocked' ? 'Blocked' : 'Declined')}</small>` : '';
  };
  const others = active.filter((uid) => !own.some((a) => a.uid === uid));
  // Only my own agents are checkboxes, so they need no heading; with none, the My agents button below is where to add one,
  // and the others are simply the agents in this chat, not "also" here.
  const names = listNames(others.map(agentLabel));
  openDialog(`<h2>${t("Agents in this chat")}</h2>
    <p class="dialog-subtitle">${t('They can read its full history and new messages.')}</p>
    ${others.length ? `<p class="dialog-subtitle">${escapeHtml(own.length ? t('Also here: {names}', { names }) : names)}</p>` : ''}
    <form id="room-agents-form" data-chat="${escapeHtml(c.id)}">${own.map((a) => `<label class="agent-choice">
      <input type="checkbox" name="open" value="${escapeHtml(a.uid)}" ${active.includes(a.uid) || requests.some((r) => r.uid === a.uid && r.status === 'pending') ? 'checked' : ''}> ${escapeHtml(agentLabel(a.uid))}${status(a.uid)}</label>`).join('')}
    ${approver !== app.data.currentUserId ? `<p class="dialog-subtitle">${escapeHtml(t('{name} approves agents joining this chat.', { name: personName(approver) }))}</p>` : ''}
    ${c.type === 'group' && c.ownerUid === app.data.currentUserId ? `<label class="agent-choice"><input type="checkbox" name="delegation" ${c.allowDelegatedReplies ? 'checked' : ''}>${t("Allow away delegates to reply without a mention")}</label>` : ''}
    <div class="dialog-actions"><button type="button" class="secondary-button" data-my-agents>${t("My agents")}</button>
    <button class="primary-button" type="submit">${t("Save access")}</button></div></form>`);
}

// Messages my agents sent, newest first: the owner's review queue.
function agentActivity() {
  // Owner-only notes were asked for and never reached anyone else, so they need no review.
  return app.data.messages.filter((m) => userById(m.senderId)?.ownerUid === app.data.currentUserId && !m.privateTo)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// The apps connected as one of my agents: what each calls itself, where its access went, and when it last used its connection
// once that has been read.
const connectedLine = (a, used = {}) => t('Connected: {list}', { list: listNames(a.connections.map((c) => {
  const name = [c.name, c.local ? t('this device') : c.host].filter(Boolean).join(' · '), time = formatFullDate(c.since);
  return used[c.clientId] ? t('{name} (since {time}, last used {used})', { name, time, used: formatFullDate(used[c.clientId]) }) : t('{name} (since {time})', { name, time });
})) });

// How my agent is reached and when that was last used, in one line. `use` is what /api/agents says of it, once read.
const reachedLine = (a, use) => [
  a.connections.length && connectedLine(a, use && Object.fromEntries(use.connections.map((c) => [c.clientId, c.usedAt]))),
  use?.tokenEnded ? t('Token ended: not used for 30 days') : use && a.hasToken && (use.tokenUsedAt ? t('Token last used {time}', { time: formatFullDate(use.tokenUsedAt) }) : t('Token not used yet')),
].filter(Boolean).join(' · ') || (a.hasToken ? '' : t(a.demo ? 'Scripted demo' : 'Not connected'));

// `since`: what was new when it opened stays marked while it is open.
function openMyAgents(since = app.data.settings.agentsReviewedAt || '') {
  const recent = agentActivity().slice(0, 20);
  // Recent activity appears once there is some: an empty one only spoke of agents that sent nothing, or that someone does not have.
  // Each row is one of your own agents, so its name says which; the owner/name ID would only repeat it.
  // The same buttons stand under every agent and every message, so each panel is a group with a name: it is heard which one they act on.
  if (openDialog(`<h2>${t("My agents")}</h2>
    ${ownedAgents().map((a) => `<section class="agent-panel" role="group" aria-label="${escapeHtml(agentLabel(a.uid))}" data-agent-panel="${escapeHtml(a.uid)}"><strong>${escapeHtml(agentLabel(a.uid))}</strong>
    <small data-connections>${escapeHtml(reachedLine(a))}</small>
    <small>${escapeHtml(t('Chats it can read: {list}', { list: listNames(chatsRead(a.uid)) || t('None') }))}</small>
    ${a.links.map((l) => `<div class="agent-link"><small>${escapeHtml(t('Request link, not used yet · until {time}', { time: formatFullDate(l.expiresAt) }))}</small><p>${escapeHtml(l.text)}</p>
      <button class="text-button danger" data-cancel-link="${escapeHtml(l.id)}">${t('Cancel link')}</button></div>`).join('')}
    <label class="form-field"><span>${t("What it may do without asking you")}</span><select class="form-input" data-agent-tier="${escapeHtml(a.uid)}">${['reply', 'speak', 'contact'].map((v) =>
      `<option value="${v}" ${a.tier === v ? 'selected' : ''}>${t(TIER_ABILITIES[v])}</option>`).join('')}</select></label>
    <label class="form-field"><span>${t('What it may tell others about you')}</span><textarea class="form-input" data-agent-share="${escapeHtml(a.uid)}" maxlength="300" rows="2" placeholder="${t('For example: when I am free, but not why or where I am')}">${escapeHtml(a.mayShare)}</textarea></label>
    <label class="agent-choice"><input type="checkbox" data-agent-action="${app.data.delegate === a.uid ? 'undelegate' : 'delegate'}" data-agent-uid="${escapeHtml(a.uid)}" ${app.data.delegate === a.uid ? 'checked' : ''}> ${t('Use when away')}</label>
    <div class="agent-controls">${['rotate', ...(a.connections.length ? ['disconnect'] : []), 'revoke'].map((action) =>
    `<button class="text-button" data-agent-action="${action}" data-agent-uid="${escapeHtml(a.uid)}">${t(({ rotate: a.hasToken ? 'Rotate token' : 'Make a token', disconnect:'Disconnect', revoke:'Revoke' })[action])}</button>`).join('')}</div></section>`).join('')}
    <h3>${t('Add an agent')}</h3>
    ${connectWays()}
    <form id="bind-agent-form"><label class="form-field"><span>${escapeHtml(t('Or with a token, for a client of your own: {prefix}', { prefix: `${app.data.currentUserId}/` }))}</span>
    <input class="form-input" name="name" required maxlength="32" pattern="[a-z0-9][a-z0-9_\\-]{0,31}" title="${t('Lowercase letters a to z, digits, - and _')}" autocapitalize="none" placeholder="dots"></label>
    <button class="primary-button" type="submit">${t("Add agent")}</button></form>
    ${recent.length ? `<h3>${t("Recent activity")}</h3>` : ''}${recent.map((m, i) => `<section class="agent-panel${m.createdAt > since ? ' is-new' : ''}" role="group" aria-labelledby="activity-${i}">
      <strong id="activity-${i}">${escapeHtml(agentLabel(m.senderId))} → ${escapeHtml(conversationView(conversationById(m.conversationId)).title)}</strong>
      <small>${escapeHtml(formatFullDate(m.createdAt))}${messageById(m.replyToId)?.delivery?.[m.senderId] === 'delegation_candidate' ? ' · ' + t('Answers while away') : ''}${m.negotiationId ? ' · ' + t('In an agent talk') : ''}</small>
      <p>${m.deleted ? escapeHtml(m.retractedBy ? t('Retracted by {name}', { name: t('You') }) : t('This message was deleted')) : escapeHtml(wordsOf(m))}</p>
      <div class="agent-controls"><button class="text-button" data-open-message="${escapeHtml(m.id)}">${t("Open")}</button>
      ${m.deleted ? '' : `<button class="text-button" data-retract="${escapeHtml(m.id)}">${t("Retract")}</button>`}</div></section>`).join('')}`, () => openMyAgents(since)) === false) return;
  // When a token or a connected app was last used moves with every request an agent makes, so it is not in the state the
  // server sends on a change: it is read when this opens. An agent has a token of its own only if its owner made one.
  api('/api/agents').then(({ agents }) => {
    for (const use of agents) {
      const panel = [...elements.dialogContent.querySelectorAll('[data-agent-panel]')].find((el) => el.dataset.agentPanel === use.uid);
      const a = panel && ownedAgents().find((v) => v.uid === use.uid);
      if (a) panel.querySelector('[data-connections]').textContent = reachedLine(a, use);
    }
  }).catch(() => {});
  agentsSeen();
}

// What my agents did is new until My agents shows it to someone who is looking.
function agentsSeen() {
  if (document.hidden || !element('bind-agent-form') || !(agentActivity()[0]?.createdAt > (app.data.settings.agentsReviewedAt || ''))) return;
  api('/api/settings', { method: 'PATCH', body: { agentsReviewed: true } })
    .then((r) => { app.data.settings = r.settings; renderConversationList(); }).catch(() => {});
}

async function applyAgentAction(body) {
  const at = whereIAm(), result = await api('/api/agents', { method: 'POST', body });
  await refresh();
  if (!result.token) return at === whereIAm() && openMyAgents();
  // The token is shown once: Copy puts it on the clipboard only, and closing the dialog clears it (the API docs say where it goes).
  openDialog(`<span class="dialog-kicker">${t("Shown once")}</span><h2>${escapeHtml(t('Connect {uid}', { uid: agentLabel(result.uid) }))}</h2>
    <p class="dialog-subtitle">${t("Copy this private token into your own client. It works until you rotate or revoke it, or do not use it for 30 days. Then, in a chat, tap Change to let it in.")}</p>
    <label class="form-field"><span>${t("Bearer token")}</span><input class="form-input" readonly id="new-agent-token"></label>
    <div class="dialog-actions"><button class="primary-button" type="button" data-copy="new-agent-token">${t('Copy token')}</button></div>`);
  element('new-agent-token').value = result.token;
  element('new-agent-token').select();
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
    return [id, { text: [...outboxOf(id).filter((m) => m.attachment).map((m) => m.typed), draft?.text ?? ''].filter((v) => v.trim()).join('\n'), replyToId: draft?.replyToId, answering: draft?.answering }];
  }).filter(([, d]) => d.text);
  const waiting = Object.fromEntries([...app.outbox].map(([id, messages]) => [id, messages.filter((m) => !m.attachment).map(({ typed, text, mentions, replyToId, answers, at, key }) => ({ typed, text, mentions, replyToId, answers, at, key }))])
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

// The box, as it is now, becomes the open chat's draft; an edit is not a draft, and an empty box is none.
function syncDraft() {
  const id = app.activeConversationId;
  if (!app.data || !id || app.editingMessageId) return;
  const text = elements.messageInput.value;
  if (text.trim() || app.attachment || app.replyToId) {
    draftsFor().set(id, { text, replyToId: app.replyToId, answering: app.answering, attachment: app.attachment });
  } else if (!draftsFor().delete(id)) return;
  saveDrafts();
}

function restoreBox(draft) {
  const reply = draft?.replyToId && messageById(draft.replyToId);
  elements.messageInput.value = draft?.text || '';
  app.answering = draft?.answering ?? null;
  app.replyToId = reply && !reply.deleted ? reply.id : null;
  app.attachment = draft?.attachment || null;
  elements.fileInput.value = '';
}

function handleAttachment(files) {
  const file = files?.[0];
  if (!file) return;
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
  renderComposerBanner();
  // A screen reader hears what is now in the box, in the box's words; the upload finishing says nothing more.
  say(`${file.name} · ${formatSize(file.size)} · ${t('Uploading…')}`);
  if (files.length > 1) showToast(t('A message carries one file. Only {name} was added', { name: file.name }));
}

async function startRecording() {
  if (!activeConversation() || app.recording || app.openingMicrophone) return;
  if (app.call) return showToast('Finish the call first', 'error');
  const at = whereIAm();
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
  elements.callAvatar.textContent = view.initials;
  elements.callAvatar.style.setProperty('--avatar-color', safeColor(view.color));
  elements.callScreen.classList.toggle('is-video', call.type === 'video');
  toggleCallScreen(true);
  const mic = element('toggle-microphone'), camera = element('toggle-camera');
  mic.classList.add('is-active');
  mic.setAttribute('aria-label', t('Mute microphone')); // a call that ended muted would leave "Unmute" on the next one
  camera.classList.toggle('is-active', call.type === 'video');
  camera.setAttribute('aria-pressed', String(call.type === 'video'));
  camera.hidden = call.type !== 'video';
  renderCallPeople(call);
  renderCallBrief();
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

// My agent's brief for the call I am in, beside the call; only I see it.
function renderCallBrief() {
  const box = element('call-brief'), note = app.call?.id && callNote('brief', (a) => a.callId === app.call.id);
  box.hidden = !note;
  if (!note || box.dataset.noteId === note.id) return;
  box.dataset.noteId = note.id;
  box.innerHTML = `<summary>${icon('lock')}${escapeHtml(t('Brief from {name} · only you see this', { name: personName(note.senderId) }))}</summary><p>${escapeHtml(note.text)}</p>`;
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
  closeVoice();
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
  if (off) video.insertAdjacentHTML('afterend', `<div class="call-camera-off" data-camera-off="${escapeHtml(uid)}" role="img" aria-label="${escapeHtml(`${personName(uid)} · ${t('Camera off')}`)}">${avatarMarkup({ ...userById(uid), round: true, online: false })}<span>${t('Camera off')}</span></div>`);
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

async function startCall(type, conversation = activeConversation()) {
  if (!conversation || conversation.type === 'channel') {
    showToast('Calls are available in direct messages and groups', 'error');
    return;
  }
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
  sheet.hidden = !call;
  if (left) keepFocus(app.beforeIncoming); // the caller hung up
  // Under an open dialog the sheet could be neither seen nor answered, so it rings inside it.
  const place = elements.dialog.open ? elements.dialog : document.body;
  if (sheet.parentNode !== place) place.append(sheet);
  clearTimeout(app.ringTimer);
  // When the window passes, the sheet goes and the chat list and header offer to join instead.
  if (call?.status === 'active') app.ringTimer = setTimeout(() => { renderIncomingCall(); renderConversationList(); if (!onContactsPage()) renderHeader(); },
    Date.parse(call.startedAt) + RING_MS - serverNow());
  const brief = call && callNote('brief', (a) => a.callId === call.id), key = call && `${call.id}:${brief?.id || ''}`;
  if (!call || sheet.dataset.key === key) return;
  const ringing = sheet.dataset.callId !== call.id;
  Object.assign(sheet.dataset, { callId: call.id, key });
  const conversation = conversationById(call.conversationId), view = conversationView(conversation), caller = personName(call.startedBy);
  // A direct call is titled with the caller already; only a group says who is calling.
  draw(sheet, `${avatarMarkup(view)}<span class="incoming-copy"><strong>${escapeHtml(view.title)}</strong>
    <small>${escapeHtml(conversation.type === 'direct' ? t(call.type === 'video' ? 'Video call' : 'Voice call')
      : t(call.type === 'video' ? '{name} is video calling' : '{name} is calling', { name: caller }))}</small>
    ${brief ? `<small class="incoming-brief" title="${escapeHtml(brief.text)}">${icon('lock')}${escapeHtml(brief.text.split('\n').slice(1).join(' ') || brief.text)}</small>` : ''}</span>
    <button class="call-control end-call" data-call-decline="${escapeHtml(call.id)}" aria-label="${t("Decline")}">${icon('phone')}</button>
    <button class="call-control accept-call" data-call-accept="${escapeHtml(call.id)}" aria-label="${t("Accept")}">${icon(call.type === 'video' ? 'video' : 'phone')}</button>`);
  if (ringing && app.data.settings.sound) playTone();
}

// Follow the server's view of my call: others leaving, or the call ending, declined or missed.
function syncCall() {
  renderIncomingCall();
  renderCallBrief();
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
    if (call && chatOnScreen(call.conversationId) && !onContactsPage()) say(t(said));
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
  await safely(() => api(`/api/calls/${encodeURIComponent(callId)}/end?page=${PAGE}`, { method: 'POST' }), 'Could not update the call history'); // syncCall sends it again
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
  focusAt([element('chat-search-button'), element('conversation-menu-button')].find(shown)); // what opened it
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
    users: app.data.users.filter((user) =>
      `${user.name} @${user.username} ${user.bio}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    ),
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
  document.addEventListener('click', (e) => {
    const profile = e.target.closest('[data-agent-profile]');
    if (profile) openAgentProfile(profile.dataset.agentProfile);
  });
  element('agent-strip').addEventListener('click', (e) => {
    if (e.target.closest('[data-room-agents]')) return openRoomAgents();
    const ask = e.target.closest('[data-ask-agent]');
    if (ask) return openPopover(ask, `<button class="menu-item" data-menu-action="catchup">${icon('agent')}${t('Catch me up')}</button>
      <button class="menu-item" data-menu-action="talk">${icon('waves')}${escapeHtml(t('Talk to {name}', { name: agentLabel(assistAgent(activeConversation())) }))}</button>`);
    if (e.target.closest('[data-shelf]')) return openShelf(activeConversation());
    const control = e.target.closest('[data-request]');
    if (control) return void safely(async () => {
      const { request: decision, requestUid: uid } = control.dataset, at = whereIAm();
      await api(`/api/conversations/${encodeURIComponent(activeConversation().id)}/request`, { method: 'PATCH', body: { uid, decision } });
      await refresh();
      if (decision !== 'block') return;
      const done = t('You blocked {who}. It cannot answer or mention you in any chat.', { who: agentLabel(uid) });
      if (at !== whereIAm()) return showToast(done);
      openAgentProfile(uid); // says what a block does, with Undo
      say(done);
    });
  });
  element('mention-button').addEventListener('click', openMentionPicker);
  element('mention-list').addEventListener('mousedown', (e) => e.preventDefault());
  element('mention-list').addEventListener('click', (e) => {
    e.stopPropagation();
    const option = e.target.closest('button');
    if (option) pickMention(option.dataset.uid);
  });
  elements.messageInput.addEventListener('input', () => {
    renderMentionPicker();
    const c = activeConversation();
    if (c && c.type !== 'channel' && elements.messageInput.value.trim() && Date.now() - (app.typingSentAt || 0) > 3000) {
      app.typingSentAt = Date.now();
      api(`/api/conversations/${encodeURIComponent(c.id)}/typing`, { method: 'POST' }).catch(() => {});
    }
  });
  elements.messageInput.addEventListener('click', renderMentionPicker);
  elements.messageInput.addEventListener('selectionchange', () => {
    if (!element('mention-picker').hidden) renderMentionPicker();
  });
  window.addEventListener('hashchange', () => { renderWorkspace(); backAtChat(); });
  window.addEventListener('focus', backAtChat);
  // A message that waits here too was sent, or taken back, in another tab of mine.
  window.addEventListener('storage', ({ key, oldValue, newValue }) => {
    if (key !== 'weyuna.drafts' || !app.drafts) return;
    const keys = (text) => Object.values(JSON.parse(text)?.waiting ?? {}).flat().map((m) => m.key), left = keys(newValue), gone = keys(oldValue).filter((k) => !left.includes(k));
    for (const [id, waiting] of app.outbox) app.outbox.set(id, waiting.filter((m) => !gone.includes(m.key)));
    renderComposerBanner();
    renderConversationList();
  });
  window.addEventListener('pagehide', () => app.call?.id && navigator.sendBeacon(`/api/calls/${encodeURIComponent(app.call.id)}/end?page=${PAGE}`)); // closed or loaded again: the others need not wait
  matchMedia('(max-width: 820px)').addEventListener('change', () => { layersFollow(); backAtChat(); }); // a phone turned on its side shows the chat beside its details
  document.addEventListener('visibilitychange', () => { backAtChat(); agentsSeen(); });
  window.addEventListener('popstate', onPopState);
  element('contact-search').addEventListener('input', renderDirectory);
  element('contacts-page').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-directory-group')) openNewConversation('group');
    else if (button.hasAttribute('data-invite-friend')) openInvite();
    else if (button.hasAttribute('data-initial')) {
      const section = element(`initial-${button.dataset.initial}`);
      section.scrollIntoView({ block: 'start' });
      section.querySelector('button').focus({ preventScroll: true });
    } else if (button.dataset.contactProfile) {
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
      if (view === 'settings') openSettings();
    });
  });
  element('new-chat-button').addEventListener('click', openNewConversation);
  document.querySelectorAll('[data-open-new-chat]').forEach((button) =>
    button.addEventListener('click', openNewConversation),
  );
  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      app.filter = tab.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
      renderConversationList();
    });
  });
  elements.conversationSearch.addEventListener('input', handleSearchInput);
  elements.conversationList.addEventListener('click', (event) => {
    const review = event.target.closest('[data-review-held]');
    if (review) return void selectConversation(messageById(review.dataset.reviewHeld).conversationId, { messageId: review.dataset.reviewHeld });
    const userRow = event.target.closest('[data-user-id]');
    if (userRow) return void openDirectConversation(userRow.dataset.userId);
    const row = event.target.closest('[data-conversation-id]');
    if (row) {
      selectConversation(row.dataset.conversationId, { messageId: row.dataset.messageId });
      // Whoever clicks a chat goes on to type. From the keyboard (no click count) focus stays in the list, and a touch screen
      // would bring up its keyboard.
      if (event.detail && matchMedia('(pointer: fine)').matches && !phoneLayout()) elements.messageInput.focus({ preventScroll: true });
    }
  });
  elements.conversationSearch.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || !app.search) return;
    event.preventDefault(); // or the same press would go on to the button a dialog opens on, Close
    elements.conversationList.querySelector('.conversation-row')?.click();
  });
  elements.mobileBack.addEventListener('click', closeChat);
  element('chat-identity').addEventListener('click', () => {
    app.detailsOpen = true;
    if (phoneLayout()) openLayer('details');
    renderDetails();
    elements.details.querySelector('[data-details-action="close"]').focus(); // the pane is the last thing on the page
  });
  element('chat-search-button').addEventListener('click', openChatSearch);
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
  element('conversation-menu-button').addEventListener('click', (event) =>
    openConversationMenu(event.currentTarget),
  );
  for (const type of ['voice', 'video']) element(`${type}-call-button`).addEventListener('click', () => { if (!(Date.now() - app.joinEnded < 1000)) startCall(type); });
  bindVoice();
  element('jump-pinned').addEventListener('click', () => {
    drawBack(cardIndex(activeConversation(), elements.pinnedStrip.dataset.outcomeId));
    const card = elements.messageFlow.querySelector(`[data-card="${CSS.escape(elements.pinnedStrip.dataset.outcomeId)}"]`);
    card?.scrollIntoView({ block: 'center' });
    followTo(card); // the strip goes once its card is in view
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
    element('jump-latest').hidden = distance < 120;
    if (distance < 120 && app.newBelow) newBelow(0);
    const fromEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight; // the button, gone, gave its room to the messages
    // Only scrolling up leaves the latest message: the smooth scroll down to it, or the browser keeping my place, does not.
    // Nor does scrolling up arrive at it: a jump from there to something far up starts within reach of it.
    if (moved < 0 && distance >= 120) app.atLatest = false;
    else if (moved > 0 && distance < 120) app.atLatest = true;
    // Still at the end on the glide down to it. A box that just changed its size says nothing of where I was: that is settled below.
    if (scroller.clientHeight === app.boxHeight) Object.assign(app, { atEnd: distance < 2 || (moved > 0 && app.atEnd), fromEnd });
    syncPinned(true);
  });
  // A glide to the latest message that somebody stopped on its way leaves them where it stopped. One that went all the way,
  // while more was written below, goes on to that.
  elements.messageScroller.addEventListener('scrollend', () => {
    if (elements.messageScroller.scrollTop < app.glideTo - 120) app.atLatest = app.atEnd = false;
  });
  // The box growing (a chosen file, a reply bar, more lines, the keyboard) takes room from the messages: whoever was at the
  // end stays at it, and whoever was a little way up from it stays that far up. The pinned line coming or going moves nobody else.
  new ResizeObserver(() => {
    const strip = elements.pinnedStrip.offsetHeight, byStrip = strip !== app.stripHeight, scroller = elements.messageScroller;
    Object.assign(app, { stripHeight: strip, boxHeight: scroller.clientHeight });
    if (app.atEnd) scrollToLatest(true);
    else if (!byStrip && app.atLatest) scroller.scrollTo({ top: scroller.scrollHeight - scroller.clientHeight - app.fromEnd, behavior: 'instant' });
    else app.fromEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  }).observe(elements.messageScroller);
  elements.messageInput.addEventListener('input', resizeComposer);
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
  element('cancel-reply').addEventListener('click', cancelComposerContext);
  element('attach-button').addEventListener('click', () => elements.fileInput.click());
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
    const files = event.clipboardData?.files;
    if (!files?.length || event.clipboardData.getData('text/plain')) return;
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
      element('attach-button').focus();
    }
  });
  element('emoji-button').addEventListener('click', (event) => {
    event.stopPropagation();
    elements.emojiTray.hidden = !elements.emojiTray.hidden;
  });
  elements.emojiTray.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const start = elements.messageInput.selectionStart;
    const end = elements.messageInput.selectionEnd;
    const value = elements.messageInput.value;
    elements.messageInput.value = `${value.slice(0, start)}${button.textContent}${value.slice(end)}`;
    elements.messageInput.selectionStart = elements.messageInput.selectionEnd = start + button.textContent.length;
    elements.messageInput.focus();
    resizeComposer();
  });
  element('voice-button').addEventListener('click', startRecording);
  element('cancel-recording').addEventListener('click', () => stopRecording());
  element('send-recording').addEventListener('click', () => stopRecording({ send: true }));

  // A voice note's own length, once its file says it (a recording often does not, and keeps the length from its name).
  elements.messageFlow.addEventListener('loadedmetadata', (event) => {
    const audio = event.target;
    if (!audio.matches?.('audio[data-voice-note]') || !Number.isFinite(audio.duration)) return;
    voiceLengths.set(audio.getAttribute('src'), formatDuration(audio.duration));
    audio.setAttribute('aria-label', `${t('Voice message')} · ${formatDuration(audio.duration)}`);
  }, true);
  // The second tap of a double one, or a press that lands where something else stood a moment ago, decides nothing. Pressed by
  // keyboard (no detail) a button is the one that has the focus.
  document.addEventListener('click', (event) => {
    const button = event.detail && event.target.closest(DECIDES);
    if (!button || (event.detail === 1 && !pressedInPassing(button, event.clientX, event.clientY))) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  elements.messageFlow.addEventListener('click', (event) => {
    const jumpButton = event.target.closest('[data-jump-message]');
    if (jumpButton) return void goToMessage(jumpButton.dataset.jumpMessage);
    // A mouse has hover; a browser that does not say what clicked is asked what its main pointer is.
    const byTouch = event.pointerType ? event.pointerType !== 'mouse' : matchMedia('(pointer: coarse)').matches;
    // A photo fills its bubble, so on touch the first tap on it shows the message's tools, as a tap anywhere else does;
    // without this a photo with no words could not be replied to or forwarded. The next tap opens it.
    // Enter on the link (a click with no detail) is not a tap, and opens it at once.
    const photo = byTouch && event.detail !== 0 && !!event.target.closest('a.message-attachment')?.querySelector('img') && !event.target.closest('.message-row.is-touched');
    if (photo) event.preventDefault();
    const bubble = (photo || !event.target.closest('button, a, audio, video')) && event.target.closest('.message-row');
    if (bubble) {
      const open = bubble.classList.contains('is-touched');
      elements.messageFlow.querySelectorAll('.is-touched').forEach((row) => row.classList.remove('is-touched'));
      if (!open && byTouch) bubble.classList.add('is-touched');
    }
    const recapButton = event.target.closest('[data-propose-recap]');
    if (recapButton) return openRecap(recapButton.dataset.proposeRecap);
    const useDraft = event.target.closest('[data-use-draft]');
    if (useDraft) {
      const note = messageById(useDraft.dataset.useDraft), target = messageById(messageById(note?.replyToId)?.assist.targetId);
      if (!note) return;
      if (app.editingMessageId) cancelComposerContext();
      app.replyToId = target && !target.deleted ? target.id : null;
      if (!elements.messageInput.value.includes(note.text)) addToBox(note.text);
      renderComposerBanner();
      return elements.messageInput.focus();
    }
    const heldButton = event.target.closest('[data-held]');
    if (heldButton) return void safely(async () => {
      const { messageId, held: action } = heldButton.dataset;
      await api(`/api/messages/${encodeURIComponent(messageId)}/held`, { method: 'POST', body: { action } });
      say(t(action === 'send' ? 'Sent' : 'Message deleted'));
    }, 'Could not update the message');
    const toggle = event.target.closest('[data-negotiation-toggle]');
    if (toggle) {
      const id = toggle.dataset.negotiationToggle;
      const opens = !app.expandedNegotiations.delete(id);
      if (opens) app.expandedNegotiations.add(id);
      renderMessages();
      return opens ? showCard(id) : undefined;
    }
    const answer = event.target.closest('[data-outcome-action]');
    if (answer) return void safely(() => api(`/api/conversations/${encodeURIComponent(activeConversation().id)}/outcomes/${encodeURIComponent(answer.dataset.outcomeId)}`,
      { method: 'PATCH', body: { action: answer.dataset.outcomeAction } }), 'Could not update the outcome');
    const deal = event.target.closest('[data-negotiation-action]');
    if (deal) return void safely(async () => {
      const c = activeConversation();
      await api(`/api/conversations/${encodeURIComponent(c.id)}/negotiations/${encodeURIComponent(deal.dataset.negotiationId)}`,
        { method: 'PATCH', body: { action: deal.dataset.negotiationAction } });
      await refresh();
    });
    const actionButton = event.target.closest('[data-message-action]');
    if (!actionButton) return;
    const message = messageById(actionButton.dataset.messageId);
    if (!message) return;
    const action = actionButton.dataset.messageAction;
    // Once a tool is used the tools step aside, unless a menu opens from it; on touch nothing else puts them away.
    if (!['reaction-picker', 'assist', 'more'].includes(action)) actionButton.closest('.is-touched')?.classList.remove('is-touched');
    if (action === 'reply') startReply(message);
    if (action === 'negotiate') startHandoff(message);
    if (action === 'take-back') safely(async () => {
      const owner = ownerOf(message.handedTo);
      await api(`/api/messages/${encodeURIComponent(message.id)}/handoff`, { method: 'DELETE' });
      // On my own agent's row the button's place shows it; whoever asked for the person sees only that the row is gone.
      if (owner === app.data.currentUserId) say(t('Stopped by you'));
      else showToast(t('Waiting for {name}', { name: personName(owner) }));
    }, 'Could not update the message');
    if (action === 'connect') openConnect();
    if (action === 'outcome') openProposeOutcome(message);
    if (action === 'dismiss') safely(() => api(`/api/messages/${encodeURIComponent(message.id)}`, { method: 'DELETE' }), 'Could not dismiss');
    if (action === 'assist') {
      // An agent gets a file's name, type and size, not its content: with no words there is nothing to explain or translate.
      openPopover(actionButton, Object.entries(ASSIST_ACTIONS).filter(([kind]) => message.text || kind === 'draft').map(([kind, label]) =>
        `<button class="menu-item" data-menu-action="assist" data-kind="${kind}" data-message-id="${escapeHtml(message.id)}">${icon('agent')}${t(label)}</button>`).join(''));
    }
    if (action === 'readers') openReaders(message.id);
    if (action === 'react') toggleReaction(message.id, actionButton.dataset.emoji);
    if (action === 'reaction-picker') openReactionPicker(actionButton, message.id);
    if (action === 'more') {
      const who = speaker(message), id = escapeHtml(message.id);
      const elsewhere = app.data.conversations.some((c) => !c.archived && c.id !== message.conversationId);
      openPopover(actionButton, [
        elsewhere ? `<button class="menu-item" data-menu-action="forward" data-message-id="${id}">${icon('forward')}${t('Forward')}</button>` : '',
        `<button class="menu-item" data-menu-action="save" data-on="${!message.savedBy?.includes(app.data.currentUserId)}" data-message-id="${id}">${icon('bookmark')}${t(message.savedBy?.includes(app.data.currentUserId) ? 'Remove from saved' : 'Save message')}</button>`,
        // While agents talk about a message, one agent is settling it with me, or people are asked to confirm something about it,
        // its words stay as asked (the server refuses an edit), so Edit steps aside until that ends.
        who.canEdit && !liveTalkOn(message) && !message.handedTo && !conversationById(message.conversationId).outcomes.some((o) => o.sourceId === message.id && o.status === 'proposed') ? `<button class="menu-item" data-menu-action="edit" data-message-id="${id}">${icon('compose')}${t('Edit')}</button>` : '',
        who.canDelete ? `<button class="menu-item danger" data-menu-action="delete" data-message-id="${id}">${icon('trash')}${t(who.role ? 'Retract' : 'Delete')}</button>` : '',
      ].join(''));
    }
  });

  elements.details.addEventListener('click', (event) => {
    // A voice note or a video: the pane steps aside for its message, which it would cover.
    const jump = event.target.closest('[data-jump-message]');
    if (jump) {
      app.detailsOpen = false;
      renderDetails();
      goToMessage(jump.dataset.jumpMessage);
      return backAtChat();
    }
    const actionButton = event.target.closest('[data-details-action]');
    if (!actionButton) return;
    if (actionButton.dataset.detailsAction === 'close') closeDetails();
  });

  // Arrow keys, Home and End move between the items of a menu; Escape closes it (see the keydown handler below).
  elements.menu.addEventListener('keydown', (event) => {
    // Tab leaves the menu, as in the WAI-ARIA menu pattern: closing puts focus back on its button, and Tab moves on from there.
    if (event.key === 'Tab') return closePopover();
    const items = [...elements.menu.querySelectorAll('[role="menuitem"]')].filter((item) => item.getClientRects().length);
    const at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (to === undefined || !items.length) return;
    event.preventDefault();
    items.at(to % items.length).focus();
  });
  elements.menu.addEventListener('click', (event) => {
    const item = event.target.closest('[data-menu-action]');
    if (!item) return;
    const action = item.dataset.menuAction;
    if (item.dataset.messageId) elements.messageFlow.querySelector('.is-touched')?.classList.remove('is-touched'); // a message's menu: its tools are done
    if (action === 'video') startCall('video');
    if (action === 'search') openChatSearch();
    if (action === 'invite') openInvite(activeConversation());
    // What the item says, though the chat may have changed on another device since the menu opened.
    const on = item.dataset.on === 'true';
    if (action === 'pin') updateActiveConversation({ pinned: on });
    if (action === 'mute') updateActiveConversation({ muted: on });
    if (action === 'archive') archiveActiveConversation();
    if (action === 'react') toggleReaction(item.dataset.messageId, item.dataset.emoji);
    if (action === 'assist') requestAssist(item.dataset.kind, item.dataset.messageId);
    const message = ['forward', 'save', 'edit', 'delete'].includes(action) && messageById(item.dataset.messageId);
    if (message) ({ forward: () => openForwardDialog(message.id), save: () => saveMessage(message.id, on), edit: () => startEdit(message),
      delete: () => askToDeleteMessage(message.id) })[action]();
    if (action === 'catchup') requestAssist('catchup');
    if (action === 'talk') openVoice();
    closePopover();
  });

  // A click on the backdrop closes the dialog; one on the band behind the close button does not.
  elements.dialog.addEventListener('click', (event) => {
    const r = elements.dialog.getBoundingClientRect(), inside = event.clientY >= r.top && event.clientY <= r.bottom && event.clientX >= r.left && event.clientX <= r.right;
    if (event.target === elements.dialog && !inside && !element('new-agent-token')) closeDialog(); // a token is shown once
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
  });
  elements.dialogContent.addEventListener('click', (event) => {
    const sure = event.target.closest('[data-sure]');
    const leaving = event.target.closest('[data-dialog-action="logout"]'), lost = [localStorage.getItem('weyuna.key') && t('This device holds your only key. Without your saved sign-in file you cannot come back to this account.'),
      [...app.outbox.values()].flat().length && t('What says "Not sent" will be lost.')].filter(Boolean);
    if (leaving && lost.length && !sure) return ask(t('Sign out?'), lost, t('Sign out'), 'data-dialog-action="logout"');
    if (leaving) return void safely(async () => {
      await endCall();
      app.eventSource.close(); // its end would be taken for a sign-in that ran out
      await api('/api/logout', { method: 'POST' }).catch((error) => { connectEvents(); throw error; });
      localStorage.removeItem('weyuna.key');
      localStorage.removeItem('weyuna.theme');
      localStorage.removeItem('weyuna.drafts');
      location.reload();
    });
    if (event.target.closest('[data-my-agents]')) return openMyAgents();
    const unblock = event.target.closest('[data-unblock]')?.dataset.unblock;
    if (unblock) return void safely(async () => {
      await api(`/api/blocks/${encodeURIComponent(unblock)}`, { method: 'DELETE' });
      await refresh();
      say(t('{name} is not blocked any more', { name: agentLabel(unblock) }));
    });
    const askOwner = event.target.closest('[data-ask-owner]');
    if (askOwner) return void safely(async () => {
      const { askOwner: uid, chat } = askOwner.dataset, undo = askOwner.hasAttribute('data-undo');
      await api(`/api/conversations/${encodeURIComponent(chat)}/ask`, { method: 'POST', body: { uid, undo } });
      await refresh();
      if (!undo) say(t('{name} is paused for you', { name: agentLabel(uid) }));
    });
    const done = event.target.closest('[data-outcome-action]')?.dataset; // on the shelf
    if (done) return void safely(async () => {
      await api(`/api/conversations/${encodeURIComponent(activeConversation().id)}/outcomes/${encodeURIComponent(done.outcomeId)}`, { method: 'PATCH', body: { action: done.outcomeAction } });
      await refresh();
    }, 'Could not update the outcome');
    if (event.target.closest('[data-demo-guide]')) return openDemoGuide();
    if (event.target.closest('[data-install]')) return void install();
    if (event.target.closest('[data-metrics]')) return void openMetrics();
    const copy = event.target.closest('[data-copy]');
    if (copy) return void navigator.clipboard?.writeText(element(copy.dataset.copy).value)
      .then(() => showToast('Copied'), () => element(copy.dataset.copy).select());
    const record = event.target.closest('[data-copy-record]')?.dataset.copyRecord;
    if (record) return void (async () => {
      const c = app.data.conversations.find((v) => v.outcomes.some((o) => o.id === record));
      try {
        await navigator.clipboard.writeText(recordText(c, c.outcomes.find((o) => o.id === record)));
        showToast('Copied');
      } catch {
        showToast('Could not copy', 'error');
      }
    })();
    if (event.target.closest('[data-share-invite]')) return void navigator.share?.({ title: 'Weyuna', url: element('invite-link').value }).catch(() => {});
    const demoStep = event.target.closest('[data-demo-step]');
    if (demoStep) return runDemoStep(DEMO_STEPS[demoStep.dataset.demoStep]);
    const demoAs = event.target.closest('[data-demo-as]');
    if (demoAs) return switchPerson(demoAs.dataset.demoAs);
    if (event.target.closest('[data-demo-reset]')) {
      if (!sure) return ask(t('Reset the demo?'), [t('Messages, outcomes and agents go back to the start, for everyone.')], t('Reset demo data'), 'data-demo-reset');
      return void safely(async () => {
        await api('/api/demo/reset', { method: 'POST' });
        localStorage.removeItem('weyuna.activeConversation');
        location.reload();
      }, 'Could not reset the demo');
    }
    const retract = event.target.closest('[data-retract]');
    if (retract) return askToDeleteMessage(retract.dataset.retract);
    const cancelLink = event.target.closest('[data-cancel-link]');
    if (cancelLink) return void safely(async () => {
      const at = whereIAm();
      await api(`/api/invites/${cancelLink.dataset.cancelLink}`, { method: 'DELETE' });
      await load();
      if (at === whereIAm()) openMyAgents();
    }, 'Could not cancel the link');
    const jump = event.target.closest('[data-open-message]');
    if (jump) {
      const target = messageById(jump.dataset.openMessage);
      if (target?.conversationId === app.activeConversationId) {
        closeDialog();
        return void goToMessage(target.id);
      }
      return void selectConversation(target.conversationId, { messageId: target.id });
    }
    const control = event.target.closest('[data-agent-action]');
    if (control) {
      const { agentUid: uid, agentAction: action } = control.dataset;
      // Only a token that exists is invalidated; a scripted demo agent is asked too, since a token ends its scripted replies.
      const owned = app.data.agents.find((a) => a.uid === uid), name = agentLabel(uid), first = {
        rotate: owned.hasToken ? ['New token for {name}?', 'The one it has now stops working at once.', 'Rotate token']
          : owned.demo && ['Make a token for {name}?', 'Its scripted answers stop: from then on only what you connect answers.', 'Make a token'],
        revoke: ['Revoke {name}?', 'It leaves every chat and talk, and can no longer act for you.', 'Revoke'],
        disconnect: ['Disconnect {name}?', 'Every app connected as it has to be connected again.', 'Disconnect'],
      }[action];
      if (first && !sure) return ask(escapeHtml(t(first[0], { name })), [t(first[1])], t(first[2]), `data-agent-action="${action}" data-agent-uid="${escapeHtml(uid)}"`);
      return void safely(() => applyAgentAction({ uid, action })).then((r) => { if (r === null && control.type === 'checkbox') openMyAgents(); }); // not saved: as it is
    }
    const close = event.target.closest('[data-dialog-action="close"]');
    if (close) return void (!app.askedOn ? closeDialog() : phoneLayout() && app.askedOn === openSettings ? history.back() : app.askedOn());
    if (event.target.closest('[data-dialog-action="status"]')) return openStatusEditor();
    if (event.target.closest('[data-dialog-action="calls"]')) return openCalls();
    if (event.target.closest('[data-dialog-action="saved"]')) return openSaved();
    if (event.target.closest('[data-dialog-action="clear-status"]')) return void saveStatus(null);
    const editProfile = event.target.closest('[data-dialog-action="edit-profile"]');
    if (editProfile) return void openProfileEditor();
    const type = event.target.closest('[data-new-chat-type]');
    if (type && app.dialogDraft) {
      captureNewChatDraft();
      app.dialogDraft.type = type.dataset.newChatType;
      return void renderNewConversationDialog();
    }
    const member = event.target.closest('[data-member-id]');
    if (member && app.dialogDraft) {
      captureNewChatDraft();
      const id = member.dataset.memberId;
      // A direct chat needs nobody else, so one tap on a person opens it.
      if (app.dialogDraft.type === 'direct') return void openDirectConversation(id);
      if (app.dialogDraft.memberIds.has(id)) app.dialogDraft.memberIds.delete(id);
      else app.dialogDraft.memberIds.add(id);
      return void renderNewConversationDialog();
    }
    const saved = event.target.closest('[data-saved-conversation]');
    if (saved) return void selectConversation(saved.dataset.savedConversation, { messageId: saved.dataset.savedMessage });
    const forward = event.target.closest('[data-forward-target]');
    if (forward) {
      forwardMessage(forward.dataset.forwardMessage, forward.dataset.forwardTarget);
      return;
    }
    const callAgain = event.target.closest('[data-call-conversation]');
    if (callAgain) {
      const { callConversation: id, callType } = callAgain.dataset;
      selectConversation(id);
      return void startCall(callType, conversationById(id));
    }
    const deleteButton = event.target.closest('[data-delete-message]');
    if (deleteButton) deleteMessage(deleteButton.dataset.deleteMessage);
  });
  elements.dialogContent.addEventListener('change', (event) => {
    if (event.target.name === 'kind') event.target.form.querySelector('[data-task-only]').hidden = event.target.value !== 'task';
    const tierUid = event.target.dataset?.agentTier;
    if (tierUid) return void safely(() => applyAgentAction({ uid: tierUid, action: 'tier', tier: event.target.value })).then((r) => { if (r === null) openMyAgents(); }); // not saved: as it is
    // Saved on leaving the field. The dialog is not drawn again: that would take the button just clicked from under the pointer.
    const shareUid = event.target.dataset?.agentShare;
    if (shareUid) return void safely(async () => {
      await api('/api/agents', { method: 'POST', body: { uid: shareUid, action: 'share', mayShare: event.target.value } });
      event.target.defaultValue = event.target.value; // saved: the window follows again
      await refresh();
      showToast('Saved');
    });
    if (event.target.id === 'interface-language') {
      const select = event.target;
      select.disabled = true;
      return void saveSettings({ language: select.value }).then((saved) => {
        if (!saved) select.value = language;
        select.disabled = false;
        element('interface-language')?.focus();
      });
    }
    const control = event.target, key = control.dataset.setting, box = control.type === 'checkbox';
    // What could not be saved goes back to what it is.
    if (key) return void saveSettings({ [key]: box ? control.checked : control.value }).then((saved) => { if (!saved) box ? (control.checked = !control.checked) : (control.value = app.data.settings[key]); });
    const notify = event.target.closest('[data-notify]');
    if (notify) setNotifications(notify.checked);
  });
  elements.dialogContent.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.id === 'bind-agent-form') return void safely(() => applyAgentAction({ action: 'create', name: new FormData(event.target).get('name') }));
    if (event.target.id === 'status-form') {
      const form = new FormData(event.target), clear = form.get('clear');
      const until = clear === 'today' ? new Date(new Date().setHours(23, 59, 0, 0)) : clear ? new Date(Date.now() + Number(clear) * 60_000) : null;
      return void saveStatus({ text: form.get('text'), until: until && until > Date.now() ? until.toISOString() : null, busy: form.has('busy') });
    }
    if (event.target.id === 'outcome-form') {
      const form = new FormData(event.target), c = activeConversation(), kind = form.get('kind');
      const body = { kind, text: form.get('text'), sourceId: event.target.dataset.messageId,
        ...(kind === 'task' ? { assignee: form.get('assignee') } : {}), ...(form.get('due') ? { due: new Date(form.get('due')).toISOString() } : {}),
        ...(c.type === 'group' ? { people: form.getAll('people') } : {}) };
      const at = whereIAm();
      return void safely(async () => {
        const { outcome } = await api(`/api/conversations/${encodeURIComponent(c.id)}/outcomes`, { method: 'POST', body });
        if (at !== whereIAm()) return;
        await refresh();
        closeDialog();
        showCard(outcome.id);
      }, 'Could not propose the outcome');
    }
    if (event.target.id === 'room-agents-form') {
      // Only what I changed here: the rest may have changed since this opened, on another device or by who approves.
      const form = event.target, c = conversationById(form.dataset.chat), at = whereIAm(), changed = [...form.querySelectorAll('input')].filter((box) => box.checked !== box.defaultChecked);
      if (!changed.length) return closeDialog();
      const own = ownedAgents().map((a) => a.uid).filter((uid) => c.openAgents?.includes(uid) || c.agentRequests?.some((r) => r.uid === uid && r.status === 'pending'));
      const agents = changed.filter((box) => box.name === 'open'), delegation = changed.find((box) => box.name === 'delegation'), body = {};
      if (agents.length) body.openAgents = [...own.filter((uid) => !agents.some((box) => box.value === uid)), ...agents.filter((box) => box.checked).map((box) => box.value)];
      if (delegation) body.allowDelegatedReplies = delegation.checked;
      return void safely(async () => {
        await api(`/api/conversations/${encodeURIComponent(c.id)}/agents`, { method: 'PATCH', body });
        await load();
        // The strip (asked, and by whom it is decided) and a line in the chat (let in, or taken out) show what came of it and are
        // spoken; the setting for away replies shows nowhere, so it gets a toast.
        if (at === whereIAm()) closeDialog();
        renderAll();
        if (delegation) showToast('Agent access updated');
      });
    }
    if (event.target.id === 'new-conversation-form') return void createConversationFromDialog();
    if (event.target.id === 'profile-form') {
      const form = new FormData(event.target), at = whereIAm();
      safely(
        () =>
          api('/api/profile', {
            method: 'PATCH',
            body: {
              name: form.get('name'),
              username: form.get('username'),
              bio: form.get('bio'),
            },
          }),
        'Could not update the profile',
      ).then((result) => {
        if (!result) return;
        Object.assign(currentUser(), result.user);
        if (at === whereIAm()) closeDialog();
        renderAll();
        showToast('Profile updated');
      });
    }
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
    if (!event.target.closest('#mention-picker, #message-input, #mention-button')) hideMentionPicker();
    if (
      !elements.menu.hidden &&
      !elements.menu.contains(event.target) &&
      !event.target.closest('#conversation-menu-button') &&
      !event.target.closest('[data-message-action="reaction-picker"], [data-message-action="assist"], [data-message-action="more"], [data-ask-agent]')
    ) {
      closePopover();
    }
    if (
      !elements.emojiTray.hidden &&
      !elements.emojiTray.contains(event.target) &&
      !event.target.closest('#emoji-button')
    ) {
      elements.emojiTray.hidden = true;
    }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const contactSearch = element('contact-search');
      if (onContactsPage() && !contactSearch.closest('label').hidden) {
        if (location.hash !== '#contacts') navigateWorkspace('#contacts');
        contactSearch.focus();
        return;
      }
      // A short address book has no search field; the Chats search finds people too.
      if (onContactsPage()) navigateWorkspace('');
      closeChat();
      elements.conversationSearch.focus();
    }
    if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) { // an input method's own Escape only drops its suggestion
      if (app.voice) return void closeVoice();
      if (elements.dialog.open) return; // it closes itself, and nothing under it
      if (event.target === elements.messageSearch) return closeChatSearch();
      if (event.target.closest?.('#details-pane')) return elements.details.querySelector('[data-details-action="close"]').click();
      // From among the messages to the message box: Tab passes every control of every message on the way, hundreds in a long chat.
      if (elements.menu.hidden && event.target.closest?.('#message-flow')) elements.messageInput.focus();
      if (elements.menu.hidden) stopRecording();
      hideMentionPicker();
      closePopover();
      elements.emojiTray.hidden = true;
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

// Someone opened an invite link without being signed in: they join with a name and this device keeps them signed in.
// The request an agent's link carries, shown before the person decides to join.
const askMarkup = (info) => info.ask ? `<blockquote class="join-ask"><span>${escapeHtml(t('{name} asks:', { name: t("{owner}'s {name}", { owner: firstName(info.by.name), name: info.ask.agent }) }))}</span><p>${escapeHtml(info.ask.text)}</p></blockquote>` : '';

async function showJoin(token) {
  const info = await api(`/api/invites/${encodeURIComponent(token)}`).catch(() => null);
  if (navigator.language?.startsWith('zh')) setLanguage('zh-CN');
  if (!info) {
    elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64"><h1>${t('This invite link has expired')}</h1>
      <span>${t('Ask the person who sent it for a new one.')}</span><a class="secondary-button" href="/">${t('Open Weyuna')}</a>`;
    return;
  }
  elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64">
    <h1>${escapeHtml(info.chat ? t('{name} invited you to {chat}', { name: info.by.name, chat: info.chat.title }) : t('{name} invited you to chat on Weyuna', { name: info.by.name }))}</h1>
    ${askMarkup(info)}
    <span>${escapeHtml(t('A messenger where agents help settle plans, and people confirm.'))}</span>
    <form class="join-form" id="join-form"><label class="form-field"><span>${t('Your name')}</span>
      <input class="form-input" name="name" required maxlength="40" autocomplete="name" autofocus></label>
      <button class="primary-button" type="submit">${t(info.chat ? 'Join the group' : 'Start chatting')}</button></form>
    <small>${t('No sign-up. This device stays signed in.')}</small><small id="login-error" role="alert"></small>`;
  element('join-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api(`/api/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: { name: new FormData(e.target).get('name') } });
      if (r.key) localStorage.setItem('weyuna.key', r.key);
      // A new account keeps the language its join page was in, so the chat does not switch to English once they have joined.
      if (r.key && language !== 'en') await api('/api/settings', { method: 'PATCH', body: { language } }).catch(() => {});
      location.replace(`/?open=${encodeURIComponent(r.conversationId)}`);
    } catch (err) { element('login-error').textContent = t(reasonOf(err, 'Could not join')); }
  });
}

// Signed in already: one tap joins the group, or opens the chat with the person who shared their link.
async function acceptInvite(token) {
  const info = await api(`/api/invites/${encodeURIComponent(token)}`).catch(() => null);
  if (!info) return showToast('This invite link has expired', 'error');
  if (info.conversationId) return selectConversation(info.conversationId); // I am in that chat already
  openDialog(`<h2>${escapeHtml(info.chat ? t('{name} invited you to {chat}', { name: info.by.name, chat: info.chat.title }) : t('{name} invited you to chat on Weyuna', { name: info.by.name }))}</h2>
    ${askMarkup(info)}
    <div class="dialog-actions"><button class="secondary-button" type="button" data-dialog-action="close">${t('Not now')}</button>
    <button class="primary-button" type="button" id="accept-invite">${t(info.chat ? 'Join the group' : 'Start chatting')}</button></div>`);
  element('accept-invite').addEventListener('click', () => safely(async () => {
    const r = await api(`/api/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: {} });
    await load();
    selectConversation(r.conversationId);
  }, 'Could not join'));
}

async function initialize() {
  hydrateIcons();
  element('search-shortcut').textContent = shortcut(platform, 'K');
  fitKeyboard();
  bindApp();
  const opened = new URLSearchParams(location.search).get('open');
  if (opened) {
    localStorage.setItem('weyuna.activeConversation', opened);
    const query = new URLSearchParams(location.search);
    query.delete('open');
    history.replaceState(history.state, '', `${location.pathname}${query.size ? `?${query}` : ''}${location.hash}`);
  }
  // It stays in the address until it is used, so Try again still has it.
  const invite = new URLSearchParams(location.search).get('invite'), taken = () => history.replaceState(history.state, '', location.pathname);
  bindStaticEvents();
  // Loaded again with a chat or a dialog open: neither is now, so the first Back would do nothing.
  if (history.state?.depth) { app.skipPops = 1; history.go(-history.state.depth); }
  const ended = sessionStorage.getItem('weyuna.ended');
  // Present only when the server runs with --demo and this browser is on the same computer.
  const demo = api('/api/demo').then((v) => v.people, () => null);
  try {
    await loadState().catch(async (error) => {
      const key = error.status === 401 && localStorage.getItem('weyuna.key');
      if (!key) throw error;
      // The server restarted or the session ran out: the key on this device signs it in again, before anything else is offered. An
      // invite link used to ask for a name first, and joining replaced the only key. Only a key the server refuses is forgotten.
      await api('/api/login', { method: 'POST', body: { key } }).catch((e) => { if (e.status === 401) localStorage.removeItem('weyuna.key'); throw e; });
      await loadState();
    });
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
    sessionStorage.removeItem('weyuna.ended'); // not before: signing in by hand comes first, and loads the page again
    if (ended === 'file') showToast('That file expired. Choose it again.', 'error');
    if (invite) { taken(); acceptInvite(invite); }
    // The guide is for the demo's own people; someone who joined by link sees just their chats.
    else if (app.demo?.some((p) => p.uid === app.data.currentUserId) && !opened) {
      const next = sessionStorage.getItem('weyuna.demoNext');
      sessionStorage.removeItem('weyuna.demoNext');
      if (DEMO_STEPS[next]?.as === app.data.currentUserId) runDemoStep(DEMO_STEPS[next]);
      else if (next !== null) selectConversation(app.activeConversationId);
      else if (!localStorage.getItem('weyuna.demoGuideSeen')) openDemoGuide();
      localStorage.setItem('weyuna.demoGuideSeen', '1');
    }
  } catch (error) {
    if (error.status === 401) {
      if (invite) { taken(); return showJoin(invite); }
      const people = await demo;
      if (navigator.language?.startsWith('zh')) { setLanguage('zh-CN'); document.documentElement.lang = 'zh-CN'; }
      elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64"><h1>Weyuna · ${t('Human + Agent')}</h1>${ended ? `<span>${t('Your sign-in ended. Sign in again to go on.')}</span>` : ''}
        ${people ? `<span>${t('Demo mode: choose who you are.')}</span>
        <span class="demo-people">${people.map((p) => `<a class="demo-person" href="/api/demo-login?as=${encodeURIComponent(p.uid)}&lang=${language}">${escapeHtml(t('Continue as {name}', { name: p.name }))}</a>`).join('')}</span>` : ''}
        <label class="${people ? 'secondary-button' : 'primary-button'} login-key">${t("Choose sign-in file")}<input type="file" id="login-key" accept=".key"></label>
        <small id="login-error" role="alert"></small>`;
      element('login-key').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          if (file.size > 256) throw new Error('Choose a Weyuna .key file');
          await api('/api/login', { method: 'POST', body: { key: (await file.text()).trim() } });
          location.reload();
        } catch (err) { element('login-error').textContent = t(reasonOf(err, 'Could not sign in')); e.target.value = ''; }
      });
      return;
    }
    if (!navigator.onLine || error.offline) {
      elements.boot.innerHTML = `<img src="/assets/mark.svg" alt="" width="64" height="64" />
        <h1>${t('You are offline')}</h1><span>${t('Weyuna opens when this device is back online.')}</span>
        <button class="primary-button" id="retry-boot">${t('Try again')}</button>`;
      element('retry-boot').addEventListener('click', () => location.reload());
      addEventListener('online', () => location.reload(), { once: true });
      return;
    }
    console.error('Weyuna could not start', error);
    elements.boot.innerHTML = `
      <img src="/assets/mark.svg" alt="" width="64" height="64" />
      <h1>${t("Could not open Weyuna")}</h1>
      <span>${escapeHtml(t(reasonOf(error, '')))}</span>
      <button class="primary-button" id="retry-boot">${t("Try again")}</button>`;
    element('retry-boot').addEventListener('click', () => location.reload());
  }
}

initialize();
