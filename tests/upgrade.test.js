import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';
import { agentSend, concludeNegotiation, joined, mayDo, readNegotiation, upgrade } from '../src/agents.js';

// State files saved by older versions, made by each version's own code with tests/fixtures/generate.mjs.
// Files with an agent journal keep their message numbers on load, gaps included; only a file without one is numbered.
const JOURNAL_FILES = ['state-before-consent.json', 'state-before-join.json', 'state-before-numbering.json', 'state-before-removals.json'];

async function load(t, name) {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-upgrade-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json');
  await copyFile(new URL(`./fixtures/${name}`, import.meta.url), dataFile);
  const raw = JSON.parse(await readFile(dataFile, 'utf8'));
  const store = new Store({ dataFile, demoReplies: false });
  await store.init();
  return { raw, store, dataFile, s: store.state, as: (uid, fn) => store.requestUser.run(uid, fn) };
}

const ids = (list) => list.map((v) => v.id).sort();
const chatOf = (s, id) => s.conversations.find((c) => c.id === id);
const ownersOf = (s, n) => [...new Set(n.parties.map((uid) => s.agents.find((a) => a.uid === uid)?.ownerUid))];
const unreadOf = (s, c, uid) => (uid === s.currentUserId ? c.unread : c.preferences?.[uid]?.unread) ?? 0;
// "Read by" for a message: the other members whose read position reaches its number.
const readBy = (c, m) => c.memberIds.filter((uid) => uid !== m.senderId && (c.reads?.[uid] ?? 0) >= m.seq).sort();
const openTalk = (s) => chatOf(s, 'chat-trip').negotiations.find((n) => n.topicId === 'm-trip-pay' && n.status === 'open');
const rejects = (promise, status) => assert.rejects(promise, (e) => e.status === status);

for (const name of JOURNAL_FILES) {
  test(`${name}: every person, chat and message is kept, with the numbers, read positions and unread counts it had`, async (t) => {
    const { raw, s } = await load(t, name);
    assert.deepEqual(ids(s.users), ids(raw.users));
    assert.deepEqual(ids(s.conversations), ids(raw.conversations));
    assert.deepEqual(ids(s.messages), ids(raw.messages));
    for (const m of raw.messages) {
      const now = s.messages.find((v) => v.id === m.id);
      assert.equal(now.seq, m.seq, m.id);
      assert.equal(now.text, m.assist?.kind === 'recap' ? '' : m.text, m.id);
    }
    for (const old of raw.conversations) {
      const c = chatOf(s, old.id), numbers = s.messages.filter((m) => m.conversationId === c.id).map((m) => m.seq);
      assert.equal(c.lastSeq, old.lastSeq, c.id);
      assert.equal(c.lastSeq, Math.max(0, ...numbers), c.id);
      assert.deepEqual(c.reads, old.reads, c.id);
      // A channel is a group now, with everyone who was in it, and its first member lets agents in.
      if (old.type === 'channel') assert.deepEqual([c.type, c.ownerUid, c.memberIds, 'subscribers' in c], ['group', old.memberIds[0], old.memberIds, false]);
      for (const uid of c.memberIds) assert.equal(unreadOf(s, c, uid), unreadOf(raw, old, uid), `${c.id} ${uid}`);
    }
  });

  test(`${name}: each person's view keeps the same unread counts and "Read by"`, async (t) => {
    const { raw, store, s } = await load(t, name);
    for (const old of raw.conversations) {
      for (const uid of old.memberIds) {
        const view = store.snapshot(uid), c = view.conversations.find((v) => v.id === old.id);
        assert.equal(c.unread, unreadOf(raw, old, uid), `${old.id} ${uid}`);
        for (const m of view.messages.filter((v) => v.conversationId === old.id && v.senderId === uid)) {
          assert.deepEqual(readBy(c, m), readBy(old, raw.messages.find((v) => v.id === m.id)), `${m.id} for ${uid}`);
        }
      }
    }
    assert.equal(s.conversations.length, raw.conversations.length);
  });

  test(`${name}: new messages number after the old gaps; turns and private notes share the number before them`, async (t) => {
    const { raw, store, s, as } = await load(t, name);
    const trip = chatOf(s, 'chat-trip'), last = chatOf(raw, 'chat-trip').lastSeq, n = openTalk(s);
    const sora = unreadOf(s, trip, 'sora');
    const shared = await as('ava', () => store.sendMessage('chat-trip', { text: 'Bring towels.' }));
    assert.equal(shared.seq, last + 1);
    const turn = await agentSend(store, s.agents.find((a) => a.uid === 'mia/dots'), trip, { negotiationId: n.id, text: 'Thursday it is.', clientMessageId: 'up-1' });
    assert.equal(s.messages.find((m) => m.id === turn.message.id).seq, last + 1);
    assert.equal(trip.lastSeq, last + 1);
    assert.equal(unreadOf(s, trip, 'sora'), sora + 1);
    await as('mia', () => store.updateConversation('chat-trip', { read: true }));
    assert.equal(trip.reads.mia, last + 1);

    const direct = chatOf(s, 'chat-mia'), before = direct.lastSeq;
    const note = await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', text: 'Anything new?', alone: true }));
    assert.equal(note.seq, before);
    assert.equal((await as('ava', () => store.sendMessage('chat-mia', { text: 'Done.' }))).seq, before + 1);
  });

  test(`${name}: talks, their turns and their outcomes reach only the people taking part`, async (t) => {
    const { store, s } = await load(t, name);
    const trip = chatOf(s, 'chat-trip');
    for (const uid of trip.memberIds) {
      const view = store.snapshot(uid), c = view.conversations.find((v) => v.id === 'chat-trip');
      for (const n of trip.negotiations) {
        const part = ownersOf(s, n).includes(uid);
        assert.equal(c.negotiations.some((v) => v.id === n.id), part, `${uid} and talk ${n.id}`);
        for (const m of s.messages.filter((v) => v.negotiationId === n.id)) {
          assert.equal(view.messages.some((v) => v.id === m.id), part, `${uid} and turn ${m.id}`);
        }
      }
      // The seeded plan both confirmed is still agreed, on the Agreed shelf of Leo and Mia only.
      const plan = c.outcomes.find((o) => o.id === 'o-trip');
      assert.equal(plan?.status, ['leo', 'mia'].includes(uid) ? 'agreed' : undefined, uid);
    }
  });

  test(`${name}: an old open talk counts as joined, goes on, concludes and is confirmed`, async (t) => {
    const { store, s, as } = await load(t, name);
    const trip = chatOf(s, 'chat-trip'), n = openTalk(s), agent = (uid) => s.agents.find((a) => a.uid === uid);
    assert.deepEqual(joined(s, n), n.parties);
    // An assistant reading it sees both owners as joined, as the people's app does.
    assert.deepEqual(readNegotiation(store, agent('leo/muse'), 'chat-trip', n.id).negotiation.approvedBy.sort(), ['leo', 'mia']);
    await rejects(as('leo', () => store.updateNegotiation('chat-trip', n.id, { action: 'approve' })), 409);
    await agentSend(store, agent('leo/muse'), trip, { negotiationId: n.id, text: 'Leo agrees.', clientMessageId: 'up-2' });
    await concludeNegotiation(store, agent('mia/dots'), 'chat-trip', n.id, { summary: 'Mia pays her share on Thursday.' });
    const o = trip.outcomes.find((v) => v.id === n.outcomeId);
    assert.deepEqual([...o.required].sort(), ['leo', 'mia']);
    for (const uid of ['leo', 'mia']) await as(uid, () => store.respondOutcome('chat-trip', o.id, { action: 'confirm' }));
    assert.equal(o.status, 'agreed');
  });

  test(`${name}: an old open talk can still be stopped`, async (t) => {
    const { store, s, as } = await load(t, name);
    const n = openTalk(s);
    await as('leo', () => store.updateNegotiation('chat-trip', n.id, { action: 'stop' }));
    assert.equal(n.status, 'stopped');
  });

  test(`${name}: settings get their defaults, loading again changes nothing, and a save reloads as it was`, async (t) => {
    const { store, dataFile, as } = await load(t, name);
    // These versions wrote "10m" down for whoever had not chosen, so it says nothing: they answer themselves. From here on it is a choice, and stays.
    for (const uid of ['ava', 'mia', 'leo', 'sora']) {
      const p = store.preferences(uid);
      assert.deepEqual([p.agentTalks, p.readReceipts, p.language], ['ask', true, 'en'], uid);
    }
    await as('leo', () => store.updateSettings({ agentTalks: '10m' }));
    const again = structuredClone(store.state);
    upgrade(again);
    assert.deepEqual(again, store.state);

    await store.persist();
    const second = new Store({ dataFile, demoReplies: false });
    await second.init();
    assert.deepEqual(second.state, store.state);
    const sent = await second.sendMessage('chat-sora', { text: 'Saved after the update.' });
    const third = new Store({ dataFile, demoReplies: false });
    await third.init();
    assert.equal(third.state.messages.find((m) => m.id === sent.id)?.seq, sent.seq);
  });
}

test('state-before-removals.json: an invite link shared before still works', async (t) => {
  const { store } = await load(t, 'state-before-removals.json');
  assert.equal(store.inviteInfo('link-0').chat.title, 'Product Studio');
  assert.throws(() => store.inviteInfo('link-1'), { status: 404 }); // an agent's request to someone outside: nothing answers it now
});

test('state-before-removals.json: what an agent wrote about a call stays its owner\'s note; what nothing reads any more goes', async (t) => {
  const { raw, store, s } = await load(t, 'state-before-removals.json');
  const recaps = raw.messages.filter((m) => m.assist?.kind === 'recap').map((m) => m.id), note = raw.messages.find((m) => recaps.includes(m.replyToId));
  assert.equal(recaps.length, 2);
  const mine = store.snapshot('mia').messages;
  assert.deepEqual(mine.filter((m) => recaps.includes(m.id)), []);
  assert.deepEqual([mine.find((m) => m.id === note.id).text, mine.filter((m) => m.call).length], [note.text, 2]);
  assert.deepEqual([raw.calls.length > 0, s.calls], [true, []]);
  s.users[0].status = { text: 'In calls', busy: true };
  s.messages.push({ ...s.messages[0], id: 'line', senderId: 'ava', system: { kind: 'joined', by: 'mia' }, text: "Ava Chen joined with Mia Laurent's invite link." });
  upgrade(s);
  assert.deepEqual(['status' in s.users[0], s.messages.at(-1).text], [false, '']);
  for (const gone of ['callBriefs', 'savedBy', 'allowDelegatedReplies', '"tier"']) assert.deepEqual([JSON.stringify(raw).includes(gone), JSON.stringify(s).includes(gone)], [true, false], gone);
});

test('what an agent had proposed and its owner had yet to send, a note to them before, is a result only they have; the goal it came of is over', async () => {
  const store = new Store({ demoReplies: false }), s = store.state, as = (uid, work) => store.requestUser.run(uid, work);
  const ask = await as('ava', () => store.sendMessage('chat-mia', { text: 'Where is dinner on Friday?' }));
  const goal = await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', messageId: ask.id, text: 'At mine' }));
  s.messages.push({ ...s.messages.at(-1), id: 'old', senderId: 'mia/dots', text: 'Dinner at 12 Baker Street.', assist: undefined, replyToId: ask.id, privateTo: 'mia',
    held: { reason: 'a street address', proposes: { sourceId: ask.id, people: ['mia', 'ava'], due: '2099-01-09T19:00:00.000Z' } } });
  upgrade(s);
  upgrade(s); // and only once
  const mine = store.snapshot('mia'), [result] = mine.conversations.find((c) => c.id === 'chat-mia').outcomes;
  assert.deepEqual([result.id, result.text, result.due, result.reason, result.may, mine.messages.some((m) => m.id === 'old')], ['old', 'Dinner at 12 Baker Street.', '2099-01-09T19:00:00.000Z', 'a street address', ['confirm', 'decline', 'cancel'], false]);
  assert.deepEqual([s.messages.find((m) => m.id === goal.id).assist.ended, s.messages.find((m) => m.id === goal.id).assist.outcomeId], ['proposed', 'old']);
  assert.ok(!JSON.stringify(store.snapshot('ava')).includes('Baker'));
  assert.equal((await as('mia', () => store.respondOutcome('chat-mia', 'old', { action: 'confirm' }))).confirmedBy[0], 'mia');
});

test('state-before-join.json: an old request still starts on its approval time, and a declined one stays declined', async (t) => {
  const { store, s } = await load(t, 'state-before-join.json');
  const talks = chatOf(s, 'chat-trip').negotiations, waiting = talks.find((n) => n.status === 'pending');
  assert.equal(talks.find((n) => n.status === 'declined').declinedBy, 'mia');
  await store.expireNegotiations(Date.parse(waiting.at) + 11 * 60_000);
  assert.equal(waiting.status, 'open');
});

test('state-before-numbering.json: someone who stopped a three-way talk sees nothing of it, their own agent\'s turn included', async (t) => {
  const { store, s } = await load(t, 'state-before-numbering.json');
  const n = chatOf(s, 'chat-trip').negotiations.find((v) => v.stoppedBy === 'sora');
  assert.deepEqual(ownersOf(s, n).sort(), ['leo', 'mia']);
  // Saved when a leaver stayed listed among those who approved: the stale entry counts for nothing, since only parties join.
  assert.deepEqual([n.approvedBy.includes('sora'), joined(s, n)], [true, ['leo/muse', 'mia/dots']]);
  const turn = s.messages.find((m) => m.negotiationId === n.id && m.senderId === 'sora/kit');
  assert.ok(turn);
  assert.equal(store.snapshot('sora').messages.some((m) => m.id === turn.id), false);
  assert.equal(store.snapshot('mia').messages.some((m) => m.id === turn.id), true);
});

test('state-pre-agents.json: a file from before agents is numbered once, in time order, and nobody gains unread messages', async (t) => {
  const { raw, store, s, dataFile } = await load(t, 'state-pre-agents.json');
  assert.deepEqual(ids(s.users), ids(raw.users));
  assert.deepEqual(ids(s.messages), ids(raw.messages));
  assert.deepEqual([s.agents, s.agentJournal], [[], []]);
  for (const old of raw.conversations) {
    const c = chatOf(s, old.id);
    const list = s.messages.filter((m) => m.conversationId === c.id).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    assert.deepEqual(list.map((m) => m.seq), list.map((_, i) => i + 1), c.id);
    assert.equal(c.lastSeq, list.length);
    if (c.type === 'group') assert.equal(c.ownerUid, c.memberIds[0]);
    // The one person this version knew keeps their unread count; nobody else gains one.
    for (const uid of c.memberIds) {
      const view = store.snapshot(uid).conversations.find((v) => v.id === c.id);
      assert.equal(view.unread, uid === raw.currentUserId ? old.unread : 0, `${c.id} ${uid}`);
      assert.equal(c.reads[uid], Math.max(0, c.lastSeq - view.unread), `${c.id} ${uid}`);
    }
    // A message this version showed as read is read by everyone else in the chat.
    for (const m of list.filter((v) => v.senderId === raw.currentUserId && v.status === 'read')) {
      assert.deepEqual(readBy(c, m), c.memberIds.filter((uid) => uid !== m.senderId).sort(), m.id);
    }
  }
  assert.equal(store.preferences('ava').agentTalks, 'ask');
  const next = await store.sendMessage('chat-mia', { text: 'Back again.' });
  assert.equal(next.seq, raw.messages.filter((m) => m.conversationId === 'chat-mia').length + 1);

  // Saved with a journal now, it loads again unchanged (compared as saved: JSON drops undefined fields).
  await store.persist();
  const second = new Store({ dataFile, demoReplies: false });
  await second.init();
  assert.deepEqual(second.state, JSON.parse(JSON.stringify(store.state)));
});

// Before files, each attachment lived inside its message as a data URL: a photo, a voice note, a forwarded copy of the photo,
// and a deleted message whose photo had already been emptied out.
test('state-with-data-urls.json: each data URL becomes its own file at once, safely and only once', async (t) => {
  const fixture = new URL('./fixtures/state-with-data-urls.json', import.meta.url);
  const { raw, store, dataFile, s } = await load(t, 'state-with-data-urls.json');
  const filesDir = join(dataFile, '..', 'files'), saved = await readFile(dataFile, 'utf8');
  assert.ok(!saved.includes('data:'));
  assert.ok(saved.length < (await stat(fixture)).size);
  const before = raw.messages.filter((m) => m.attachments?.some((a) => a.url?.startsWith('data:')));
  assert.equal(before.length, 3);
  for (const old of before) {
    const [was] = old.attachments, [now] = s.messages.find((m) => m.id === old.id).attachments;
    const bytes = Buffer.from(was.url.split(',')[1], 'base64');
    assert.deepEqual([now.id, now.name, now.stored, now.url, now.size], [was.id, was.name, true, undefined, bytes.length]);
    assert.deepEqual(await readFile(join(filesDir, now.id)), bytes);
  }
  const types = before.map((old) => s.messages.find((m) => m.id === old.id).attachments[0].type).sort();
  assert.deepEqual(types, ['audio/webm', 'image/png', 'image/png']);
  const copy = s.messages.find((m) => m.forwardedFrom);
  assert.notEqual(copy.attachments[0].id, s.messages.find((m) => m.id === copy.forwardedFrom.messageId).attachments[0].id);
  assert.ok(s.messages.some((m) => m.deleted && !m.attachments.length));
  const files = (await readdir(filesDir)).sort();
  assert.equal(files.length, 3);

  // A second start changes neither the state nor the files.
  const again = new Store({ dataFile, demoReplies: false });
  await again.init();
  await again.writeQueue;
  assert.equal(await readFile(dataFile, 'utf8'), saved);
  assert.deepEqual((await readdir(filesDir)).sort(), files);

  // The fetch route serves the migrated photo to Mia, who is in that chat, and not to Noah.
  const photo = before.find((m) => m.attachments[0].name === 'cabin.png' && m.conversationId === 'chat-mia');
  const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), noah: 'n'.repeat(43) };
  const server = await createApp({ store: again, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const as = async (uid) => {
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: keys[uid] }) });
    return fetch(`${base}/api/messages/${photo.id}/files/${photo.attachments[0].id}`, { headers: { cookie: login.headers.get('set-cookie').split(';')[0] } });
  };
  assert.equal((await as('mia')).status, 200);
  assert.equal((await as('noah')).status, 404);
});

test('state-with-data-urls.json: a start stopped before its save leaves the data URLs, and the next start finishes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-upgrade-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json');
  await copyFile(new URL('./fixtures/state-with-data-urls.json', import.meta.url), dataFile);
  const stopped = new Store({ dataFile, demoReplies: false });
  stopped.persist = async () => { throw new Error('power cut'); };
  await assert.rejects(stopped.init(), /power cut/);
  assert.ok((await readFile(dataFile, 'utf8')).includes('data:'));
  const next = new Store({ dataFile, demoReplies: false });
  await next.init();
  await next.writeQueue;
  assert.ok(!(await readFile(dataFile, 'utf8')).includes('data:'));
  assert.equal((await readdir(join(dir, 'files'))).length, 3);
});

test('of a time when agents were let into a chat, a no stands until its own person has let the agent in after it; a yes of whoever had owned the group before is not theirs', () => {
  const line = (n, conversationId, senderId, system) => ({ id: `let-${n}`, conversationId, senderId, system, text: '', seq: n, createdAt: new Date(Date.now() + n * 60_000).toISOString() });
  const kept = (...later) => {
    const s = new Store({ demoReplies: false }).state, chat = (id) => s.conversations.find((c) => c.id === id);
    chat('chat-studio').openAgents = ['leo/muse'];
    chat('chat-studio').ownerUid = chat('chat-trip').ownerUid = 'ava';
    s.messages.push(line(1, 'chat-trip', 'ava', { kind: 'left', uid: 'leo/muse' }), ...later);
    upgrade(s);
    assert.equal(chat('chat-studio').openAgents, undefined);
    return (s.agentBlocks?.ava ?? []).map((h) => h.uid);
  }, yes = line(3, 'chat-studio', 'leo', { kind: 'reads', uid: 'leo/muse' }), passed = (n) => line(n, 'chat-studio', 'mia', { kind: 'gone', uid: 'mia', owner: 'ava' });
  assert.deepEqual([kept(), kept(yes), kept(yes, passed(4)), kept(passed(2), yes)], [['leo/muse'], [], ['leo/muse'], []]);
});

test('tasks of a state from before open like any result: what was agreed or done stands, what waited waits, and nothing of them is lost', () => {
  const task = (id, more) => ({ id, kind: 'task', text: `Send ${id}`, sourceId: 'm1', proposedBy: 'ava', assignee: 'mia', required: ['ava', 'mia'], confirmedBy: ['ava', 'mia'], ...more });
  const state = { users: [{ id: 'ava' }, { id: 'mia' }], agents: [], calls: [], agentJournal: [], agentCursor: 0, settings: {}, conversations: [{ id: 'c', type: 'direct', memberIds: ['ava', 'mia'],
    outcomes: [task('done', { status: 'done', doneBy: 'mia', doneAt: 'x', remindedAt: 'x' }), task('agreed', { status: 'agreed' }), task('asked', { status: 'proposed', confirmedBy: ['ava'] })] }],
  messages: [{ id: 'm1', conversationId: 'c', senderId: 'ava', text: 'Who sends it?', seq: 1 }, { id: 'm2', conversationId: 'c', senderId: 'mia', privateTo: 'mia', reminder: 'done', text: 'Reminder: "Send done" was due x.', seq: 1 }] };
  upgrade(state);
  const [c] = state.conversations;
  assert.deepEqual(c.outcomes.map((o) => [o.kind, o.status, o.was, o.assignee, o.doneBy]), [[undefined, 'agreed', 'task done', 'mia', 'mia'], [undefined, 'agreed', 'task', 'mia', undefined], [undefined, 'proposed', 'task', 'mia', undefined]]);
  assert.deepEqual(mayDo(state, c, c.outcomes[2], 'mia'), ['confirm', 'decline', 'leave']);
  assert.equal(state.messages[1].text, 'Reminder: "Send done" was due x.');
});
