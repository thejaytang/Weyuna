import { t, language } from './i18n.js';

// Only open accounts in this room are candidates, even when searching for an exact UID.
export function mentionChoices(chat, users, viewer, query) {
  const members = new Set(chat.memberIds);
  const accounts = new Map();
  for (const uid of chat.openAgents || []) {
    const owner = uid.split('/')[0];
    if (!accounts.has(owner)) accounts.set(owner, []);
    accounts.get(owner).push(uid);
  }
  const q = query.toLowerCase();
  const scope = q.includes('/') ? q.slice(0, q.indexOf('/')) : null;
  const rows = [];
  for (const u of users) {
    if (!members.has(u.id) || (scope !== null && scope !== u.id)) continue;
    const agents = accounts.get(u.id) || [];
    const self = u.id === viewer;
    const keys = [u.name, u.username, u.id].map((s) => s.toLowerCase());
    const match = keys.some((s) => s.includes(q));
    if (scope === null && match && (!self || agents.length)) {
      rows.push({ uid: u.id, branch: !!agents.length, label: self ? u.name + t(' (you)') : u.name,
        note: [`@${u.id}`, u.status?.text, agents.length ? t(agents.length === 1 ? '{count} agent ›' : '{count} agents ›', { count: agents.length }) : !u.status && !u.online && t('Offline')].filter(Boolean).join(' · '),
        rank: keys.includes(q) ? 0 : keys.some((s) => s.startsWith(q)) ? 1 : 2 });
    }
    if (scope !== null && q === `${u.id}/` && !self) {
      // Agents' rows say whose agent they are, so a person's row needs no label of its own.
      rows.push({ uid: u.id, label: u.name, note: [`@${u.id}`, u.status?.text || (!u.online && t('Offline'))].filter(Boolean).join(' · '), rank: 0 });
    }
    if (!q) continue;
    for (const uid of agents) {
      const short = uid.slice(u.id.length + 1);
      if (scope === null ? !short.includes(q) : !short.includes(q.slice(scope.length + 1))) continue;
      rows.push({ uid, label: uid, note: self ? t('Your agent') : t("{owner}'s agent", { owner: u.name }), rank: short === q || uid === q ? 0 : 2 });
    }
  }
  rows.sort((a, b) => Number(!!a.disabled) - Number(!!b.disabled) || a.rank - b.rank || a.label.localeCompare(b.label, language));
  return { rows: rows.slice(0, 6), total: rows.length, scope };
}

export function mentionAt(value, caret) {
  const match = /(?<![a-zA-Z0-9._%+@-])@([\p{L}\p{M}\p{N}_/-]*)$/u.exec(value.slice(0, caret));
  if (!match) return null;
  return { start: caret - match[1].length - 1, end: caret + /^[\p{L}\p{M}\p{N}_/-]*/u.exec(value.slice(caret))[0].length, query: match[1] };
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
export function richText(text, mentions = [], byAgent = false) {
  const value = String(text || '');
  const token = /(https?:\/\/[^\s]+|(?<![a-z0-9._%+@-])@[a-z0-9_]+(?:\/[a-z0-9_-]+)?)/gi;
  let output = '';
  let cursor = 0;
  for (const match of value.matchAll(token)) {
    output += escapeHtml(value.slice(cursor, match.index));
    const candidate = match[0];
    if (candidate.startsWith('@')) {
      output += mentions.includes(candidate.slice(1)) ? `<span class="mention">${escapeHtml(candidate)}</span>` : escapeHtml(candidate);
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
