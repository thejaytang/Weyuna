import { t, language } from './i18n.js';

// Only open accounts in this room are candidates, even when searching for an exact UID. People first, then agents: whoever
// picks a person mentions them, and a name brings up that person's agents with them.
// `offline`: my agents nothing is connected to.
export function mentionChoices(chat, users, viewer, query, offline = []) {
  const q = query.toLowerCase(), members = new Set(chat.memberIds), rows = [];
  for (const u of users) {
    if (!members.has(u.id)) continue;
    const self = u.id === viewer, keys = [u.name, u.username, u.id].map((s) => s.toLowerCase()), match = keys.some((s) => s.includes(q));
    if (match && !self) {
      rows.push({ uid: u.id, label: u.name, note: [`@${u.id}`, u.status?.text || (!u.online && t('Offline'))].filter(Boolean).join(' · '),
        rank: keys.includes(q) ? 0 : keys.some((s) => s.startsWith(q)) ? 1 : 2 });
    }
    for (const uid of chat.openAgents || []) {
      const [owner, short] = uid.split('/');
      if (owner !== u.id || !(match || (q.includes('/') ? uid.startsWith(q) : short.includes(q)))) continue;
      rows.push({ uid, label: self ? short : t("{owner}'s {name}", { owner: u.name.split(' ')[0], name: short }),
        note: [`@${uid}`, self && t('Your agent'), self && offline.includes(uid) && t('not connected')].filter(Boolean).join(' · '), rank: short === q || uid === q ? 0 : 3 });
    }
  }
  rows.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, language));
  return { rows: rows.slice(0, 6), total: rows.length };
}

// The mention the caret is in. What follows the caret belongs to it only as far as a UID goes, and not right after the "@": put in
// front of words already there, it took them along.
export function mentionAt(value, caret) {
  const match = /(?<![a-zA-Z0-9._%+@-])@([\p{L}\p{M}\p{N}_/-]*)$/u.exec(value.slice(0, caret));
  if (!match) return null;
  return { start: caret - match[1].length - 1, end: caret + (match[1] ? /^[a-z0-9_/-]*/.exec(value.slice(caret))[0].length : 0), query: match[1] };
}

// A mention is kept by ID, as agents need it, and read and written by name ("@Leo Martin", "@Leo's muse"): the ID of someone
// whose name is in Chinese is "guest" and a number.
export const withNames = (text, mentions = [], nameOf) => text.replace(/https?:\/\/\S+|(?<![a-z0-9._%+@-])@([a-z0-9_]+(?:\/[a-z0-9_-]+)?)/gi, (all, uid) => (mentions.includes(uid) ? `@${nameOf(uid)}` : all));

// What was written, by ID, and whom it mentions, picked from the list or typed: `who` holds [uid, name] of everyone here who can be
// mentioned. A person's first name will do. A name two of them share mentions nobody, and an ID is never someone else's name.
export function mentionsIn(text, who) {
  const keys = new Map(), mentions = new Set();
  for (const [uid, name] of who) {
    const names = uid.includes('/') ? [name] : [name, name.split(' ')[0]];
    for (const key of new Set(names.map((v) => v.toLowerCase()))) keys.set(key, keys.has(key) ? null : uid);
  }
  for (const [uid] of who) keys.set(uid, uid);
  if (!keys.size) return { text, mentions: [] };
  const any = [...keys.keys()].sort((a, b) => b.length - a.length).map((v) => v.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('|');
  const words = text.replace(new RegExp(`https?://\\S+|(?<![a-z0-9._%+@-])@(${any})(?![\\p{sc=Latin}\\p{N}_/-]|\\.[a-z0-9])`, 'giu'), (all, key) => {
    const uid = keys.get(key?.toLowerCase()); // none in an address, which may hold an @ of its own
    if (uid) mentions.add(uid);
    return uid ? `@${uid}` : all;
  });
  return { text: words, mentions: [...mentions] };
}

export function speakerView(sender, viewer, owner, delivery) {
  const agent = sender?.type === 'agent';
  const mine = agent ? sender.ownerUid === viewer : sender?.id === viewer;
  // Another person's agent goes by its owner's first name ("Leo's muse"), as it does everywhere else in the app.
  const name = agent && !mine ? t("{owner}'s {name}", { owner: (owner?.name || sender.ownerUid).split(' ')[0], name: sender.name })
    : !agent && mine ? t('You') : sender?.name || t('Unknown');
  const role = agent ? t(mine ? 'Your agent' : 'Agent') : '';
  return { name, role, mine, delegated: agent && delivery === 'delegation_candidate', canEdit: !agent && mine, canDelete: mine };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
}

// A message's text as HTML: the text itself, mentions, and web addresses as links. Nothing else is ever made from it (no
// image, preview or embed), so drawing a message asks no other server for anything. A link shows the address as it was
// written, opens in a new tab and tells the site neither where it was clicked nor which window opened it.
// What an agent wrote may repeat an address someone else gave it, so there an address is a link only when the host it shows
// is the host it opens: not with a name and password before the host, nor a host written in look-alike letters or as a number.
export function richText(text, mentions = [], byAgent = false, nameOf = (uid) => uid) {
  // An agent may write a name where it was to write the ID.
  const value = mentions.length ? mentionsIn(text, mentions.map((uid) => [uid, nameOf(uid)])).text : String(text || '');
  const token = /(https?:\/\/[^\s]+|(?<![a-z0-9._%+@-])@[a-z0-9_]+(?:\/[a-z0-9_-]+)?)/gi;
  let output = '';
  let cursor = 0;
  for (const match of value.matchAll(token)) {
    output += escapeHtml(value.slice(cursor, match.index));
    const candidate = match[0];
    if (candidate.startsWith('@')) {
      output += mentions.includes(candidate.slice(1)) ? `<span class="mention">@${escapeHtml(nameOf(candidate.slice(1)))}</span>` : escapeHtml(candidate);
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
