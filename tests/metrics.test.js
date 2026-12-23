import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';

const MINUTE = 60_000;
const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString();

// The seeded Alpine Weekend has one talk from before requests existed (no approvedBy): it opened at once and concluded.
function setup() {
  const store = new Store({ demoReplies: false });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  let n = 0;
  const talk = (fields) => {
    const t = { id: `n-test-${++n}`, subject: 'Cabin chores', parties: ['leo/muse', 'mia/dots'], startedBy: 'leo', status: 'open', approvedBy: ['leo', 'mia'],
      approveAt: {}, turns: 0, summary: '', confirmedBy: [], at: ago(60), ...fields };
    c.negotiations.push(t);
    return t;
  };
  return { store, c, talk, metrics: () => store.metrics() };
}

test('metrics: a request that never opened is not a failed talk; one that opened and then lost its people is', () => {
  const { talk, metrics } = setup();
  assert.equal(metrics().guardrails.negotiationsSettledPercent, 100);
  // Nobody approved before the deadline: it never ran.
  talk({ status: 'expired', approvedBy: ['leo'], endedAt: ago(1) });
  assert.equal(metrics().guardrails.negotiationsSettledPercent, 100);
  // It opened, Sora stopped her side and it went back to waiting: still live, so not counted yet; once it expires, it ran and did not settle.
  const back = talk({ status: 'pending', openedAt: ago(50), stoppedBy: 'sora', parties: ['leo/muse'] });
  assert.equal(metrics().guardrails.negotiationsSettledPercent, 100);
  back.status = 'expired';
  assert.equal(metrics().guardrails.negotiationsSettledPercent, 50);
  // A talk of three where one person declined and the other two settled counts once, as settled.
  talk({ status: 'concluded', openedAt: ago(55), declinedBy: 'sora', parties: ['leo/muse', 'mia/dots'] });
  assert.equal(metrics().guardrails.negotiationsSettledPercent, 67);
});

test('metrics: the time to agreement of a talk with only a subject starts at its request', () => {
  const { c, talk, metrics } = setup();
  const n = talk({ status: 'concluded', at: ago(120), openedAt: ago(110), endedAt: ago(30), outcomeId: 'o-test' });
  c.outcomes.push({ id: 'o-test', kind: 'plan', text: 'Leo brings the firewood', negotiationId: n.id, proposedBy: 'leo/muse', required: ['leo', 'mia'],
    confirmedBy: ['leo', 'mia'], status: 'agreed', at: ago(30), agreedAt: ago(10) });
  assert.equal(metrics().timeToAgreementMinutes, 110);
});

test('metrics: held talk turns are compared with all agent messages, turns included; turns never count as chat messages', () => {
  const { store, metrics } = setup();
  const say = (fields) => store.state.messages.push({ id: `m-test-${store.state.messages.length}`, conversationId: 'chat-trip', text: 'x', mentions: [],
    attachments: [], reactions: [], createdAt: ago(5), status: 'delivered', ...fields });
  store.state.messages = [];
  say({ senderId: 'leo' });
  say({ senderId: 'leo/muse' });
  assert.deepEqual([metrics().guardrails.agentSharePercent, metrics().guardrails.heldPercent], [50, 0]);
  // A turn sent in a talk, and one held because it carried personal details: hidden from the chat, so its share stays the same.
  say({ senderId: 'leo/muse', negotiationId: 'n-trip' });
  say({ senderId: 'mia/dots', negotiationId: 'n-trip', privateTo: 'mia', held: { reason: 'an email address' } });
  assert.deepEqual([metrics().guardrails.agentSharePercent, metrics().guardrails.heldPercent], [50, 33]);
});

test('metrics: of the talks requested, how many opened, how many someone declined, and how long they waited to open', () => {
  const { c, talk, metrics } = setup();
  c.negotiations = [];
  talk({ at: ago(60), openedAt: ago(60) });
  talk({ at: ago(100), openedAt: ago(90), status: 'concluded' });
  talk({ at: ago(200), openedAt: ago(155), status: 'stopped', stoppedBy: 'leo' });
  talk({ at: ago(30), status: 'declined', declinedBy: 'mia', approvedBy: ['leo'] });
  talk({ at: ago(5), status: 'pending', approvedBy: ['leo'] });
  talk({ at: ago(8 * 24 * 60), openedAt: ago(8 * 24 * 60) });
  assert.deepEqual(metrics().talks, { requested: 5, opened: 3, declined: 1, timeToOpenMinutes: 10 });
});

test('metrics: requests handed to an agent with a person who has none, and how each ended; one still open counts only as handed', () => {
  const { store, metrics } = setup();
  assert.deepEqual(metrics().withPeople, { handed: 0, proposed: 0, returned: 0, unsettled: 0, expired: 0 });
  const handed = (ended, minutes = 30) => store.state.messages.push({ id: `h-${store.state.messages.length}`, conversationId: 'chat-mia', senderId: 'mia', privateTo: 'mia', text: 'Settle this',
    mentions: [], attachments: [], reactions: [], createdAt: ago(minutes), status: 'delivered', assist: { kind: 'settle', agentUid: 'mia/dots', targetId: 'm-1', with: 'ava', ...(ended && { ended }) } });
  handed(); handed('proposed'); handed('proposed'); handed('returned'); handed('expired'); handed('stopped'); handed('proposed', 8 * 24 * 60);
  assert.deepEqual(metrics().withPeople, { handed: 6, proposed: 2, returned: 1, unsettled: 0, expired: 1 });
  // They are the owner's private word to an agent, so they never count as chat messages.
  assert.equal(metrics().talks.requested, 1);
});

test('metrics: a talk that goes back to waiting and opens again keeps the time it first opened', () => {
  const { store, talk } = setup();
  const n = talk({ status: 'pending', at: ago(40), openedAt: ago(30) }), first = n.openedAt;
  store.openIfApproved(n);
  assert.deepEqual([n.status, n.openedAt], ['open', first]);
});

test('metrics: only counts, percentages and minutes, never text, names or ids from talks', () => {
  const { c, talk, metrics } = setup();
  talk({ subject: 'Secret plan', status: 'concluded', openedAt: ago(50), summary: 'Leo pays', declinedBy: 'sora' });
  c.outcomes.push({ id: 'o-hidden', kind: 'plan', text: 'Leo pays', negotiationId: 'n-test-1', proposedBy: 'leo/muse', required: ['leo', 'mia'],
    confirmedBy: ['leo', 'mia'], status: 'agreed', at: ago(20), agreedAt: ago(10) });
  const m = metrics(), values = [];
  (function walk(v) { if (v && typeof v === 'object') Object.values(v).forEach(walk); else values.push(v); })(m);
  assert.deepEqual(values.filter((v) => typeof v === 'string'), ['7 days', 'Agreed outcomes per active chat']);
  assert.ok(values.every((v) => v === null || typeof v === 'number' || typeof v === 'string'));
  assert.doesNotMatch(JSON.stringify(m), /Secret|Leo|leo|sora|n-test|o-hidden|n-trip/);
});
