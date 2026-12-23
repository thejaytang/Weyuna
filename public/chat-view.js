import { t, language } from './i18n.js';

// What someone is called in a sentence: the first word of their name that is one, so "🌿 Ava" is Ava.
export const firstName = (name) => name.split(' ').find((word) => /[\p{L}\p{N}]/u.test(word)) ?? name;

// How long ago, in the largest unit that fits: 刚刚, 5 分钟前, 2 小时前, 3 天前. Intl writes the Chinese without the space the interface has.
export function agoText(iso, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000), [n, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  return n < 1 ? t('just now') : new Intl.RelativeTimeFormat(language).format(-n, unit).replace(/^\d+(?=\p{Script=Han})/u, '$& ');
}

// Whom the @ list offers: the people of this chat, by name (the username only tells two of the same name apart), and my own agents, which
// it never leaves out. Nobody calls another one's agent.
export function mentionChoices(chat, users, viewer, query, mine = []) {
  const q = query.toLowerCase(), people = users.filter((u) => u.id !== viewer && chat.memberIds.includes(u.id));
  const row = (uid, label, note, keys, other) => ({ uid, label, note, rank: keys.includes(q) ? 0 : keys.some((s) => s.startsWith(q)) ? 1 + other : keys.some((s) => s.includes(q)) ? 2 + other : null });
  const own = mine.map((uid) => row(uid, uid.split('/')[1], t('Your agent'), [uid.split('/')[1], uid], 2)).filter((r) => r.rank !== null);
  const all = [...people.map((u) => row(u.id, u.name, people.some((v) => v !== u && v.name === u.name) ? `@${u.username}` : '', [u.name, u.username, u.id].map((s) => s.toLowerCase()), 0))
    .filter((r) => r.rank !== null), ...own].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, language));
  const shown = [...own, ...all.filter((r) => !own.includes(r))].slice(0, 6);
  return { rows: all.filter((r) => shown.includes(r)), total: all.length };
}

// A web address goes to the first space, or to punctuation as Chinese writes it, which follows without one. An @ in one mentions nobody, nor
// does one in the path after a host written without its "https://", or in an e-mail address.
const PART = '[^\\s\\u3000-\\u303f\\uff01\\uff08\\uff09\\uff0c\\uff1a\\uff1b\\uff1f\\u201c\\u201d]';
const ADDRESS = `https?://${PART}+`, AT = `(?<![a-z0-9._%+@-]|\\.[a-z]{2,}(?::\\d+)?/${PART}{0,200})@`;
const UID = '[a-z0-9_]+(?:/[a-z0-9_-]+)?', ENDS_IN_ADDRESS = new RegExp(`${ADDRESS}$`, 'i'), TYPED = new RegExp(`${AT}([\\p{L}\\p{M}\\p{N}_/-]*)$`, 'iu');

// The mention the caret is in. What follows the caret belongs to it only as far as a UID goes, and not right after the "@": put in
// front of words already there, it took them along.
export function mentionAt(value, caret) {
  const match = TYPED.exec(value.slice(0, caret));
  if (!match || ENDS_IN_ADDRESS.test(value.slice(0, match.index))) return null;
  return { start: caret - match[1].length - 1, end: caret + (match[1] ? /^[a-z0-9_/-]*/.exec(value.slice(caret))[0].length : 0), query: match[1] };
}

// A mention is kept by ID, as agents need it, and read and written by name ("@Leo Martin", "@Leo's muse"): the ID of someone
// whose name is in Chinese is "guest" and a number.
const MENTIONED = new RegExp(`${ADDRESS}|${AT}(${UID})`, 'gi');
export const withNames = (text, mentions = [], nameOf) => text.replace(MENTIONED, (all, uid) => (mentions.includes(uid) ? `@${nameOf(uid)}` : all));

// A name without the remark in brackets at its end, as a made-up friend's has one.
export const bareName = (name) => name.replace(/\s*[(（][^()（）]*[)）]$/, '');

// Where a name ends: words of these scripts follow it without a space. After any other name a letter or a digit means a longer one.
const UNSPACED = '[\\p{sc=Han}\\p{sc=Hira}\\p{sc=Kana}\\p{sc=Hang}\\p{sc=Thai}\\p{sc=Laoo}\\p{sc=Khmr}\\p{sc=Mymr}]';
const NAME_ENDS = `(?!(?!${UNSPACED})[\\p{L}\\p{M}\\p{N}_@]|[/-](?!${UNSPACED})[\\p{L}\\p{N}]|\\.[a-z0-9])`;

// What was written, by ID, and whom it mentions, picked from the list or typed: `who` holds [uid, name] of everyone here who can be
// mentioned, and [null, name] of those who are here but cannot be. A person's first name will do. A name two of them share mentions nobody,
// and an ID is never someone else's name.
export function mentionsIn(text, who) {
  const keys = new Map(), mentions = new Set(), key = (v) => v.toLowerCase().replaceAll('’', "'"); // a phone types ’
  for (const [uid, name] of who) {
    const names = uid?.includes('/') ? [name] : [name, firstName(name)];
    for (const k of new Set(names.map(key))) keys.set(k, keys.has(k) && keys.get(k) !== uid ? null : uid);
  }
  for (const [uid, name] of who) { // where nobody else is called that
    const k = key(bareName(name));
    if (k && !keys.has(k)) keys.set(k, uid);
  }
  for (const [uid] of who) if (uid) keys.set(uid, uid);
  if (!keys.size || !text.includes('@')) return { text, mentions: [] };
  const any = [...keys.keys()].sort((a, b) => b.length - a.length)
    .map((v) => v.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replaceAll("'", "['’]")).join('|');
  const words = text.replace(new RegExp(`${ADDRESS}|${AT}(${any})(?:(?<=${UNSPACED})|${NAME_ENDS})`, 'giu'), (all, name, at) => {
    const uid = name && keys.get(key(name));
    if (!uid || (mentions.size === 32 && !mentions.has(uid))) return all; // as many as the server takes
    mentions.add(uid);
    // What follows must not read as more of the ID, nor a mention after it as part of an e-mail address.
    return `@${uid}${(uid.includes('/') ? /^[\w@-]/ : /^[\w@]|^\/[\w-]/).test(text.slice(at + all.length)) ? ' ' : ''}`;
  });
  return { text: words, mentions: [...mentions] };
}

// My own agent called by name in what I write: "@dots" wherever it stands, or "dots, …" at the start. The rest is then for it alone;
// "dots 说周六可以" is said to friends.
export function calledAgent(text, uids) {
  for (const uid of uids) {
    const name = uid.split('/')[1], call = [...text.matchAll(new RegExp(`${ADDRESS}|^\\s*${name}\\s*[,，:：]|${AT.slice(0, -1)}[@＠](?:${uid}|${name})${NAME_ENDS}[,，:：]?`, 'giu'))].find(([v]) => !/^http/i.test(v));
    if (call) return { uid, words: [text.slice(0, call.index), text.slice(call.index + call[0].length)].map((v) => v.trim()).filter(Boolean).join(' ') };
  }
  return null;
}

// Whether I made `now` out of `was`: it holds it, or still begins and ends with most of it. Wiped and written anew, it does neither.
export function madeFrom(was, now) {
  was = was.trim();
  let start = 0, end = 0;
  while (start < was.length && was[start] === now[start]) start++;
  while (end < was.length - start && was.at(-1 - end) === now.at(-1 - end)) end++;
  return now.includes(was) || start + end >= was.length / 2;
}

// The agents that have read a message, in a chat as the snapshot gives it: what each was given there is kept as runs of message numbers.
export const agentsWhoRead = (chat, m) => Object.entries(chat.agentReads ?? {})
  .filter(([uid, runs]) => uid !== m.senderId && runs.some(([from, to]) => from <= m.seq && m.seq <= to)).map(([uid]) => uid);

// Whose a message is: always a person's. What one of their agents wrote is theirs too, and `via` is that agent's name.
export function speakerView(sender, viewer, owner, delivery) {
  const agent = sender?.type === 'agent', mine = (agent ? sender.ownerUid : sender?.id) === viewer;
  return { name: mine ? t('You') : (agent ? owner?.name || sender.ownerUid : sender?.name) || t('Unknown'), via: agent ? sender.name : '', mine,
    delegated: agent && delivery === 'delegation_candidate', canEdit: !agent && mine, canDelete: mine };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
}

// An agent's question begins with whom it asks for: 帮阿乐问一下：… / Asking for Leo: …. Where that stands beside it anyway, it is left out.
const FOR_WHOM = /^\s*(?:帮[^：:]{1,24}问一下|asking for [^：:]{1,40})[：:]\s*/iu;
export const withoutForWhom = (text) => text.replace(FOR_WHOM, '') || text;
// A message as the title of its matter: neither for whom it is asked nor whom it calls, and no more sentences than say what it is about. A
// name that is part of what it says stays, without its "@".
const CALLED = new RegExp(`(^|[，。；：！？,.;:!?\\n]\\s*)(?:@${UID}[\\s,，、]*(?:(?:和|and )\\s*(?=@))?)+`, 'giu');
export function gistOf(text, mentions = [], nameOf = (uid) => uid) {
  const bare = text.replace(FOR_WHOM, '').replace(CALLED, '$1').replace(MENTIONED, (all, uid) => (mentions.includes(uid) ? nameOf(uid) : all)).replace(/[,，、]\s*(?=[.。!！?？]|$)/gu, '').trim();
  let title = '';
  for (const sentence of bare.match(/.+?(?:[。！？]+|[.!?]+(?=\s|$|\p{sc=Han})|\n|$)/gsu) ?? []) if (title.length + (title.match(/\p{sc=Han}/gu)?.length ?? 0) < 16) title += sentence;
  title = title.trim().replace(/[。.]+$/u, '');
  return (bare === text ? title : title.charAt(0).toUpperCase() + title.slice(1)) || withNames(text, mentions, nameOf);
}

// A name after @ stays on one line, unless it is too long for that.
const mentionMarkup = (name) => `<bdi class="mention${name.length > 10 ? ' is-long' : ''}">@${escapeHtml(name)}</bdi>`;
// A title is often a message with names in it.
export const titleMarkup = (text) => text.split(/@([^\s，。、；：！？,.;:!?]+)/u).map((part, i) => (i % 2 ? mentionMarkup(part) : escapeHtml(part))).join('');

// A message's text as HTML: the text itself, mentions, and web addresses as links. Nothing else is ever made from it (no
// image, preview or embed), so drawing a message asks no other server for anything. A link shows the address as it was
// written, opens in a new tab and tells the site neither where it was clicked nor which window opened it.
// What an agent wrote may repeat an address someone else gave it, so there an address is a link only when the host it shows
// is the host it opens: not with a name and password before the host, nor a host written in look-alike letters or as a number.
export function richText(text, mentions = [], byAgent = false, nameOf = (uid) => uid) {
  // An agent may write a name where it was to write the ID. What a person wrote has the IDs already, and any other @ in it is as they left it.
  const byName = byAgent ? mentions.filter((uid) => !text.includes(`@${uid}`)) : [];
  const value = byName.length ? mentionsIn(text, byName.map((uid) => [uid, nameOf(uid)])).text : String(text || '');
  let output = '';
  let cursor = 0;
  for (const match of value.matchAll(MENTIONED)) {
    output += escapeHtml(value.slice(cursor, match.index));
    const candidate = match[0];
    if (candidate.startsWith('@')) {
      output += mentions.includes(candidate.slice(1)) ? mentionMarkup(nameOf(candidate.slice(1))) : escapeHtml(candidate);
    } else {
      let url = null;
      try { url = new URL(candidate); } catch { /* not an address: shown as the text it is */ }
      const plain = url && !url.username && !url.password && candidate.slice(candidate.indexOf('//') + 2).toLowerCase().startsWith(url.host);
      output += url && ['http:', 'https:'].includes(url.protocol) && (plain || !byAgent)
        ? `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(candidate)}</a>` : escapeHtml(candidate);
    }
    cursor = match.index + candidate.length;
  }
  return output + escapeHtml(value.slice(cursor));
}
