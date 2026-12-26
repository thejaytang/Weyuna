// Writes a state file the way an older version of Weyuna saved it, using that version's own code, after a little activity.
// Not a test: tests/upgrade.test.js loads its output. To remake a fixture, outside the repository:
//   git archive <commit> src package.json | tar -x -C <dir>
//   node tests/fixtures/generate.mjs <dir> tests/fixtures/<file> [seed|declined|threeway|files|removals|letin]
// state-pre-agents.json: 01b2e94 with `seed` (first export makeSeed in <dir>/src/store.js; that version's upgrade() exists to
// bring such files forward). state-before-consent.json: 15b2dea. state-before-join.json: d30eb86 with `declined`.
// state-before-numbering.json: fbc5c0c with `threeway`. state-with-data-urls.json: f4dde19 with `files`.
// state-before-removals.json: dc0fe63 with `removals`, for what step 1 of docs/PRODUCT_PLAN.md took out.
// state-before-only-given.json: d0337c8 with `letin` (archive tests as well), the last version in which agents were let into a chat; tests/given.test.js opens it.
import { createHash } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';

const [dir, out, extra] = process.argv.slice(2);
const save = (state) => {
  // Token digests are not needed to load a file; keep no credential material in the repository.
  // An agent of `letin` stays connected, with a key that tests/given.test.js knows: its UID and zeros.
  for (const a of state.agents || []) if (extra === 'letin') Object.assign(a, { hash: createHash('sha256').update(a.uid.replace('/', '-').padEnd(43, '0')).digest('hex'), tokenMadeAt: new Date().toISOString() }); else delete a.hash;
  for (const u of state.users) delete u.keyHash;
  delete state.oauth;
  // The links of tests/upgrade.test.js, which knows their tokens: link-0, link-1...
  if (extra === 'removals') state.invites.forEach((v, i) => Object.assign(v, { hash: createHash('sha256').update(`link-${i}`).digest('hex'), expiresAt: '2999-01-01T00:00:00.000Z' }));
  else delete state.invites;
  return writeFile(out, `${JSON.stringify(state, null, 2)}\n`);
};

if (extra === 'seed') {
  const { makeSeed } = await import(`${dir}/src/store.js`);
  await save(makeSeed());
  process.exit(0);
}

// Agents that read whole chats, and every kind of no to one: refused, never again, taken out, taken out and let in once more, still waiting for an answer. Two goals are open as the
// new version comes. Every line says what it is, so the test finds it wherever it turns up.
if (extra === 'letin') {
  const { Store } = await import(`${dir}/tests/world.js`), { manageAgent } = await import(`${dir}/src/agents.js`), store = new Store({ demoReplies: false }), s = store.state, as = (uid, fn) => store.requestUser.run(uid, fn), trip = 'chat-trip';
  const say = (uid, id, text, more) => as(uid, () => store.sendMessage(id, { text, ...more })), goal = (uid, id, agentUid, messageId, text) => as(uid, () => store.giveGoal(id, { agentUid, messageId, text })), into = (uid, id, openAgents) => as(uid, () => store.setAccess(id, { openAgents }));
  const answer = (uid, id, agent, decision) => as(uid, () => store.answerRequest(id, { uid: agent, decision })), out = (uid, id, agent) => as(uid, () => store.setAccess(id, { remove: [agent] })), read = (uid, id) => as(uid, () => store.updateConversation(id, { read: true }));
  await manageAgent(store, 'ava', { action: 'create', name: 'kit' }); for (const c of s.conversations) c.openAgents = c.id === trip ? ['mia/dots', 'leo/muse'] : [];
  await say('sora', trip, 'old line of Sora in the group'); await say('leo', trip, 'old line of Leo in the group');
  const train = await say('sora', trip, 'given to dots: which train do we take?'); await goal('mia', trip, 'mia/dots', train.id, 'Mia to dots: ask which one'); await say('leo', trip, 'line of Leo in between');
  const lamps = await say('leo', trip, 'given to muse: who brings the lamps?'); await goal('leo', trip, 'leo/muse', lamps.id); await say('sora', trip, 'answer for muse: two lamps from me', { replyToId: lamps.id }); await say('mia', trip, 'line of Mia in between');
  await say('ava', 'chat-mia', 'line of Ava to Mia'); for (const last of [false, true]) { await into('mia', 'chat-mia', ['mia/duvet']); await answer('ava', 'chat-mia', 'mia/duvet', 'accept'); if (!last) await out('ava', 'chat-mia', 'mia/duvet'); }
  await into('ava', 'chat-mia', ['ava/kit']); await answer('mia', 'chat-mia', 'ava/kit', 'accept'); await say('mia', 'chat-mia', 'line of Mia to Ava'); await out('mia', 'chat-mia', 'ava/kit'); await into('mia', 'chat-mia', ['mia/duvet', 'mia/dots']); await answer('ava', 'chat-mia', 'mia/dots', 'decline');
  await into('ava', 'chat-noah', ['ava/kit']); await answer('noah', 'chat-noah', 'ava/kit', 'block'); await read('sora', 'chat-sora'); await into('ava', 'chat-sora', ['ava/kit']);
  await save(s); process.exit(0);
}

await rm(out, { force: true });
const { Store } = await import(`${dir}/src/store.js`);
const { agentSend, inviteWithRequest, manageAgent } = await import(`${dir}/src/agents.js`);
const store = new Store({ dataFile: out, demoReplies: false });
await store.init();
const s = store.state, as = (uid, fn) => store.requestUser.run(uid, fn);
const agent = (uid) => s.agents.find((a) => a.uid === uid), trip = s.conversations.find((c) => c.id === 'chat-trip');

// The seeded talk concluded and Leo confirmed its plan; Mia confirms too, so it is agreed.
await as('mia', () => store.respondOutcome('chat-trip', 'o-trip', { action: 'confirm' }));
// Mia hands the cabin split off to dots; where talks need consent, Leo approves, so it is open. Each agent takes a turn.
const n = await as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
if (n.status === 'pending') await as('leo', () => store.updateNegotiation('chat-trip', n.id, { action: 'approve' }));
await agentSend(store, agent('mia/dots'), trip, { negotiationId: n.id, text: 'Mia can pay her share on Thursday.', clientMessageId: 'fx-1' });
await agentSend(store, agent('leo/muse'), trip, { negotiationId: n.id, text: 'Thursday works for Leo.', clientMessageId: 'fx-2' });
// A shared message after the turns, then Mia reads the trip chat; Leo, Sora and the others keep unread messages.
await as('ava', () => store.sendMessage('chat-trip', { text: 'Sauna at six?' }));
await as('mia', () => store.updateConversation('chat-trip', { read: true }));
// A private note in Ava and Mia's chat: Mia asks dots and reads the chat, then Ava writes again, so Mia has 1 unread.
await as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'ask', text: 'What is still open?' }));
await as('mia', () => store.updateConversation('chat-mia', { read: true }));
await as('ava', () => store.sendMessage('chat-mia', { text: 'See you at nine.' }));

if (extra === 'declined') {
  // Leo's muse asks Mia twice: Mia declines one; the other still waits (both owners on the 10-minute default).
  const no = await store.agentRequestTalk(agent('leo/muse'), trip, { people: ['mia'], topic: 'Split the fuel cost?' });
  await as('mia', () => store.updateNegotiation('chat-trip', no.id, { action: 'decline' }));
  await store.agentRequestTalk(agent('leo/muse'), trip, { people: ['mia'], topic: 'Who books the sauna?' });
}
if (extra === 'threeway') {
  // Sora adds an agent; Leo's muse asks Mia and Sora; all three approve; kit speaks, then Sora stops, so the talk goes on
  // between Leo and Mia without Sora (its parties shrink).
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  const three = await store.agentRequestTalk(agent('leo/muse'), trip, { people: ['mia', 'sora'], topic: 'Who books the sauna?' });
  for (const uid of ['leo', 'mia', 'sora']) await as(uid, () => store.updateNegotiation('chat-trip', three.id, { action: 'approve' }));
  await agentSend(store, agent('sora/kit'), trip, { negotiationId: three.id, text: 'Sora can book it.', clientMessageId: 'fx-3' });
  await as('sora', () => store.updateNegotiation('chat-trip', three.id, { action: 'stop' }));
}
if (extra === 'files') {
  // Attachments as that version kept them, inside the message as data URLs: a photo, a voice note, a forwarded copy of the
  // photo, and a photo whose message was then deleted.
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('cabin photo')]).toString('base64');
  const webm = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.from('voice note')]).toString('base64');
  const send = (name, url) => as('mia', () => store.sendMessage('chat-mia', { attachments: [{ name, url }] }));
  const photo = await send('cabin.png', `data:image/png;base64,${png}`);
  await send('Voice message 0:03.webm', `data:audio/webm;codecs=opus;base64,${webm}`);
  await as('mia', () => store.forwardMessage(photo.id, 'chat-trip'));
  const gone = await send('old.png', `data:image/png;base64,${png}`);
  await as('mia', () => store.deleteMessage(gone.id));
}
if (extra === 'removals') {
  await as('sora', () => store.sendMessage('channel-design', { text: 'Issue 12 is out.' }));
  await as('mia', () => store.toggleSaved('m-trip-1'));
  await as('ava', () => store.setAccess('chat-studio', { allowDelegatedReplies: true }));
  await as('sora', () => store.updateSettings({ callBriefs: false }));
  // A link to the group, and one with a request of Mia's agent.
  await as('ava', () => store.createInvite('chat-studio'));
  await manageAgent(store, 'mia', { action: 'tier', uid: 'mia/dots', tier: 'contact' });
  await inviteWithRequest(store, agent('mia/dots'), { text: 'Which day suits you for the walk?' });
  // Two calls of two minutes; Mia's agent has written a recap of the first.
  for (const recap of ['Call with Ava, 2 min. She sends the launch date tonight.', null]) {
    const call = await as('ava', () => store.startCall('chat-mia', 'voice'));
    await as('mia', () => store.joinCall(call.id));
    s.calls.find((v) => v.id === call.id).connectedAt = new Date(Date.now() - 120_000).toISOString();
    await as('ava', () => store.endCall(call.id));
    const asked = s.messages.findLast((m) => m.assist?.kind === 'recap');
    if (recap) await agentSend(store, agent('mia/dots'), s.conversations.find((c) => c.id === 'chat-mia'), { text: recap, replyToId: asked.id, clientMessageId: 'fx-4' });
  }
}
await store.writeQueue;
await save(JSON.parse(await readFile(out, 'utf8')));
process.exit(0);
