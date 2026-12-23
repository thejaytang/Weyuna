import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { agentSend, authenticate, concludeNegotiation, gave, manageAgent, openDirect } from '../src/agents.js';
import { decide, register, token } from '../src/mcp.js';
import { Store } from './world.js';
import { createApp } from '../server.js';

// An event goes only to the people it concerns (src/changes.js). The rule these tests hold every kind of change to:
// whoever is sent no snapshot holds one that the change did not alter, and whoever is sent only a person's row needs
// nothing more than that row. Each person has a real stream, opened the way the app opens it; the changes are made through
// the store, as the routes and the agents' API make them. `exactly` names who must be sent a snapshot where it matters
// that nobody else learns anything happened: a talk, its turns and its result, and what only its owner sees.
const PEOPLE = ['ava', 'mia', 'noah', 'sora', 'leo', 'nina'];
const TRIP = ['ava', 'leo', 'mia', 'sora'], STUDIO = ['ava', 'leo', 'mia', 'nina', 'noah'];
// Every kind of change these tests made, for the last test to hold against the kinds the server can make.
const made = new Set();

async function world(t, options = {}) {
  const store = new Store({ demoReplies: false, ...options });
  const loginKeys = Object.fromEntries(PEOPLE.map((uid) => [uid, uid.padEnd(43, '-')]));
  const server = await createApp({ store, loginKeys });
  store.subscribe((event) => { for (const change of event.type === 'batch' ? event.payload.changes : [event]) made.add(change.type); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const controller = new AbortController();
  t.after(() => { controller.abort(); server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`, streams = new Map();
  const until = async (done, what = 'the streams to catch up') => {
    for (let i = 0; i < 2000; i++) { if (done()) return; await new Promise((resolve) => setTimeout(resolve, 5)); }
    assert.fail(`Timed out waiting for ${what}`);
  };
  // A device: it loads, then opens its stream saying the count it loaded with.
  const connect = async (uid, key = loginKeys[uid], signal = controller.signal) => {
    const cookie = (await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }) }))
      .headers.get('set-cookie').split(';')[0];
    const loaded = await (await fetch(`${base}/api/bootstrap`, { headers: { cookie } })).json();
    const device = { states: [], rows: [], mark: 0, ready: false };
    fetch(`${base}/api/events?after=${loaded.sync.n}`, { headers: { cookie }, signal }).then(async (response) => {
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
          const [name, data] = buffer.slice(0, end).split('\n');
          if (name === 'event: ready') device.ready = true;
          if (name === 'event: state') device.states.push(JSON.parse(data.slice(6)).type);
          if (name === 'event: user') device.rows.push(JSON.parse(data.slice(6)));
          if (name === 'event: typing') device.mark = JSON.parse(data.slice(6)).mark;
        }
      }
    }).catch(() => {});
    await until(() => device.ready, `${uid} to connect`);
    return device;
  };
  for (const uid of PEOPLE) streams.set(uid, await connect(uid));
  // An event only these streams get, sent after everything else: once it has arrived, so has all that came before it.
  let marks = 0;
  const flush = async () => {
    // A change is told once it is saved, and in a turn of its own (see commitAll): a mark sent before that would overtake it.
    await store.writeQueue;
    await new Promise(setImmediate);
    await store.telling;
    const mark = ++marks;
    store.emit('typing', { mark, to: [...streams.keys()] });
    await until(() => [...streams.values()].every((device) => device.mark === mark));
  };
  const views = () => new Map([...streams.keys()].map((uid) => {
    const { users, currentUserId, ...rest } = store.snapshot(uid), view = JSON.stringify({ users, currentUserId, ...rest }), said = JSON.stringify(rest);
    // Whoever is named in what someone gets has a row there, or the page would show an ID.
    for (const { id } of store.state.users) if (said.includes(`"${id}"`) || said.includes(`"${id}/`)) assert.ok(users.some((u) => u.id === id), `${uid} reads of ${id} and has no name for them`);
    // So has an agent whose message or result stands there with its name and its owner's face: without the row the page draws nothing at all.
    for (const { senderId } of [...rest.messages, ...rest.conversations.flatMap((c) => c.outcomes.map((o) => ({ senderId: o.proposedBy })))]) {
      assert.ok(!senderId.includes('/') || rest.agents.some((a) => a.uid === senderId), `${uid} is sent something of ${senderId} and has no row for it`);
    }
    return [uid, view];
  }));
  const withRows = (view, rows) => {
    if (!rows.length) return view;
    const state = JSON.parse(view);
    for (const row of rows) {
      const at = state.users.findIndex((u) => u.id === row.id);
      state.users.splice(at < 0 ? state.users.length : at, at < 0 ? 0 : 1, row);
    }
    return JSON.stringify(state);
  };
  // Where two snapshots part, for a failure to say more than "not equal".
  const differs = (was, now) => {
    const [a, b] = [JSON.parse(was), JSON.parse(now)];
    return Object.keys({ ...a, ...b }).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key])).map((key) => {
      if (!Array.isArray(a[key]) || !Array.isArray(b[key])) return key;
      const id = (v) => v.id ?? v.uid, old = new Map(a[key].map((v) => [id(v), JSON.stringify(v)]));
      return `${key}: ${[...b[key].filter((v) => old.get(id(v)) !== JSON.stringify(v)).map(id), ...a[key].map(id).filter((v) => !b[key].some((w) => id(w) === v))].join(', ')}`;
    }).join('; ');
  };

  // Makes one change and holds every stream to the rule. Returns what each person was sent.
  const step = async (label, change, { exactly, rows, settle, nothing = false } = {}) => {
    await flush();
    const before = views();
    for (const device of streams.values()) Object.assign(device, { states: [], rows: [] });
    const result = await change();
    if (settle) await until(settle, `${label} to settle`);
    await flush();
    const after = views(), sent = [...streams].filter(([, device]) => device.states.length).map(([uid]) => uid).sort();
    for (const [uid, device] of streams) {
      if (device.states.length || !before.has(uid)) continue;
      const held = withRows(before.get(uid), device.rows);
      assert.ok(held === after.get(uid), `${label}: ${uid} was sent no snapshot, so theirs must be as it was, but this changed: ${held === after.get(uid) || differs(held, after.get(uid))}`);
      if (rows) assert.deepEqual(device.rows.map((row) => row.id), rows.filter((id) => store.holds(uid, id)), `${label}: the rows ${uid} was sent`);
    }
    if (exactly) assert.deepEqual(sent, [...exactly].sort(), `${label}: who is sent a snapshot`);
    // A step that changed nothing for anyone would prove nothing, unless that is what it is here to show.
    assert.equal([...before].every(([uid, view]) => view === after.get(uid)), nothing, `${label}: ${nothing ? 'changes nothing anyone holds' : 'changes what someone holds'}`);
    return { result, sent, types: Object.fromEntries([...streams].map(([uid, device]) => [uid, device.states])) };
  };
  const as = (uid, action) => store.requestUser.run(uid, action);
  const agent = (uid) => store.state.agents.find((a) => a.uid === uid), chat = (id) => store.state.conversations.find((c) => c.id === id);
  let sends = 0;
  const say = (uid, chatId, input) => agentSend(store, agent(uid), chat(chatId), { clientMessageId: `c${++sends}`, ...input });
  return { store, base, streams, connect, flush, step, as, agent, chat, say, until };
}

test('messages, reads and settings reach the chat, or only me', async (t) => {
  const { store, step, as } = await world(t);
  const { result: hello } = await step('a message in a group', () => as('ava', () => store.sendMessage('chat-trip', { text: 'Who brings the map?' })), { exactly: TRIP });
  await step('a message in a direct chat', () => as('noah', () => store.sendMessage('chat-noah', { text: 'Lunch?' })), { exactly: ['ava', 'noah'] });
  await step('an edit', () => as('ava', () => store.editMessage(hello.id, 'Who brings the paper map?')), { exactly: TRIP });
  await step('a reaction', () => as('sora', () => store.toggleReaction(hello.id, '👍')), { exactly: TRIP });
  await step('a forward reaches the chat it lands in', () => as('ava', () => store.forwardMessage(hello.id, 'chat-sora')), { exactly: ['ava', 'sora'] });

  await step('reading moves my position for everyone who shares theirs', () => as('mia', () => store.updateConversation('chat-trip', { read: true })), { exactly: TRIP });
  await step('reading again moves nothing', () => as('mia', () => store.updateConversation('chat-trip', { read: true })), { exactly: ['mia'], nothing: true });
  await step('a pin is mine alone', () => as('mia', () => store.updateConversation('chat-trip', { pinned: true })), { exactly: ['mia'] });
  await step('so are mute and archive', () => as('mia', () => store.updateConversation('chat-trip', { muted: true, archived: true })), { exactly: ['mia'] });

  // Sora shares chats with everyone but Noah.
  const aroundSora = ['ava', 'leo', 'mia', 'nina', 'sora'];
  await step('a theme is mine alone', () => as('sora', () => store.updateSettings({ theme: 'dark' })), { exactly: ['sora'] });
  await step('read receipts off hides positions in every chat I am in', () => as('sora', () => store.updateSettings({ readReceipts: false })), { exactly: aroundSora });
  await as('ava', () => store.sendMessage('chat-trip', { text: 'One more thing.' }));
  await step('a read reaches only those who still share', () => as('leo', () => store.updateConversation('chat-trip', { read: true })), { exactly: ['ava', 'leo', 'mia'] });
  await step('and a read by someone who shares nothing reaches only them', () => as('sora', () => store.updateConversation('chat-trip', { read: true })), { exactly: ['sora'] });
  const muse = store.state.agents.find((v) => v.uid === 'leo/muse');
  await step('what an agent has read as well', async () => gave(store, muse, hello), { exactly: ['ava', 'leo', 'mia'] });
  await step('read receipts back on', () => as('sora', () => store.updateSettings({ readReceipts: true })), { exactly: aroundSora });
  await step('then an agent that reads shows to everyone', async () => gave(store, muse, store.state.messages.at(-1)), { exactly: TRIP });
  await step('given again it is nothing new', async () => gave(store, muse, store.state.messages.at(-1)), { exactly: [], nothing: true });

  await step('a deleted message', () => as('ava', () => store.deleteMessage(hello.id)), { exactly: TRIP });
  await step('a new group', () => as('noah', () => store.createConversation({ type: 'group', title: 'Climbing', memberIds: ['nina', 'leo'] })), { exactly: ['leo', 'nina', 'noah'] });
});

test('a profile, a status and coming or going send whoever knows them one row and nobody a snapshot', async (t) => {
  const { store, streams, connect, step, as } = await world(t);
  await step('a profile', () => as('nina', () => store.updateProfile({ bio: 'Frontend, and bread.' })), { exactly: [], rows: ['nina'] });
  await step('a status', () => as('mia', () => store.updateProfile({ status: { text: 'In calls', busy: true } })), { exactly: [], rows: ['mia'] });

  // Someone new joins the group by its link: the group gets the line, and nobody else hears of the new person.
  const { token: link } = await as('ava', () => store.createInvite('chat-trip'));
  await step('a new person joins by a group link', () => store.acceptInvite(link, null, 'Casey Lin'), { exactly: TRIP, rows: ['caseylin'] });
  // Their first device: the group, Casey included, gets the row that says they are online. Nobody gets a snapshot, the new
  // device neither: its page has just loaded.
  const controller = new AbortController();
  await step('someone comes in on another device', () => store.addDevice('ava', 'a secret', 'iPhone'), { exactly: ['ava'] });
  const { key } = await store.newKey('caseylin');
  await step('someone comes online', async () => { streams.set('caseylin', await connect('caseylin', key, controller.signal)); }, { exactly: [], rows: ['caseylin'] });
  const device = streams.get('caseylin');
  assert.deepEqual([device.states, device.rows.map((row) => [row.id, row.online])], [[], [['caseylin', true]]]);
  streams.delete('caseylin');
  await step('and goes', () => controller.abort(), { exactly: [], rows: ['caseylin'], settle: () => !store.connections.get('caseylin') });

  await step('someone here already opens a person\'s own link', async () => {
    const { token: mine } = await as('noah', () => store.createInvite(null));
    await store.acceptInvite(mine, 'sora');
  }, { exactly: ['noah', 'sora'], rows: [] });
});

test('agents: letting them in reaches the chat, managing one reaches the chats its owner is in, a link nobody', async (t) => {
  const { store, step, as, agent, say } = await world(t);
  // Sora shares chats with everyone but Noah.
  const aroundSora = ['ava', 'leo', 'mia', 'nina', 'sora'];
  await step('a new agent', () => manageAgent(store, 'sora', { action: 'create', name: 'kit' }), { exactly: aroundSora });
  for (const body of [{ action: 'tier', tier: 'contact' }, { action: 'delegate' }, { action: 'undelegate' }, { action: 'rotate' }]) {
    await step(`an agent's ${body.action}`, () => manageAgent(store, 'sora', { uid: 'sora/kit', ...body }), { exactly: aroundSora, nothing: body.action === 'rotate' });
  }
  await step('a request to join a group', () => as('sora', () => store.setAccess('chat-trip', { openAgents: ['sora/kit'] })), { exactly: TRIP });
  const { types: came } = await step('the group\'s owner lets it in', () => as('ava', () => store.answerRequest('chat-trip', { uid: 'sora/kit', decision: 'accept' })), { exactly: TRIP });
  assert.deepEqual([store.state.messages.at(-1).system, came.ava, came.sora], [{ kind: 'reads', uid: 'sora/kit' }, ['refresh'], ['refresh']]);
  // An owner takes an agent out: the chat gets the change and the line it leaves in one event, and nothing rings for it.
  const { types: gone } = await step('an agent taken out of a chat leaves a line there', () => as('mia', () => store.setAccess('chat-studio', { openAgents: ['mia/dots'] })), { exactly: STUDIO });
  assert.deepEqual([store.state.messages.at(-1).system, gone.ava, gone.mia], [{ kind: 'left', uid: 'mia/duvet' }, ['refresh'], ['refresh']]);
  await step('an agent opens a direct chat', () => openDirect(store, agent('sora/kit'), { peerUid: 'mia', note: 'About the trip' }), { exactly: ['mia', 'sora'] });
  const direct = store.state.conversations.find((c) => c.type === 'direct' && c.memberIds.includes('sora') && c.memberIds.includes('mia'));
  await step('and is turned away', () => as('mia', () => store.answerRequest(direct.id, { uid: 'sora/kit', decision: 'block' })), { exactly: ['mia', 'sora'] });

  await step('an invite link', () => as('ava', () => store.createInvite('chat-trip')), { exactly: [], nothing: true });

  // dots is also open in Product Studio, and the people there are told nothing of what it does here.
  const { result: asked } = await step('a mention of an agent', () => as('ava', () => store.sendMessage('chat-mia', { text: 'dots, is Mia free at 3?', mentions: ['mia/dots'] })), { exactly: ['ava', 'mia'] });
  await step('the agent\'s reply', () => say('mia/dots', 'chat-mia', { text: 'She is.', replyToId: asked.id }), { exactly: ['ava', 'mia'] });

  // An app connects to an agent: only the owner lists connected apps. Registering and renewing show to nobody.
  const origin = 'http://127.0.0.1', verifier = 'v'.repeat(43);
  const { result: client } = await step('an app registers', () => register(store, { redirect_uris: ['http://127.0.0.1/cb'] }), { exactly: [], nothing: true });
  const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: 'http://127.0.0.1/cb', response_type: 'code', state: 's',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
  const code = async (owner, agentUid) => new URL((await decide(store, owner, { query, approve: true, agentUid }, origin)).redirect).searchParams.get('code');
  const kitCode = await code('sora', 'sora/kit');
  const exchange = (body) => token(store, new URLSearchParams({ client_id: client.client_id, ...body }).toString(), undefined, origin);
  const { result: grant } = await step('the app connects', () => exchange({ grant_type: 'authorization_code', code: kitCode, code_verifier: verifier }), { exactly: ['sora'] });
  await step('and renews', () => exchange({ grant_type: 'refresh_token', refresh_token: grant.refresh_token }), { exactly: [], nothing: true });
  // Mia shares a chat with everyone: Product Studio holds all but Sora, and Alpine Weekend holds Sora.
  const { result: duvetCode } = await step('connecting a scripted agent ends its script', () => code('mia', 'mia/duvet'), { exactly: PEOPLE });
  // A refresh token that comes back after it was replaced ends its connection, which only its owner lists.
  const first = await exchange({ grant_type: 'authorization_code', code: duvetCode, code_verifier: verifier });
  authenticate(store, `Bearer ${(await exchange({ grant_type: 'refresh_token', refresh_token: first.refresh_token })).access_token}`);
  for (const v of store.state.oauth.tokens) if (v.replacedAt) v.replacedAt = new Date(Date.now() - 61_000).toISOString();
  await step('a used refresh token comes back', () => exchange({ grant_type: 'refresh_token', refresh_token: first.refresh_token }).catch((error) => error), { exactly: ['mia'] });

  // What an agent put up stays in the chat after it was taken out, also for those who meet it nowhere else.
  const { result: { outcome } } = await step('an agent proposes', () => store.proposeOutcome('chat-trip', { kind: 'plan', text: 'Leave at 8', sourceId: 'm-trip-1', people: ['ava'] }, agent('sora/kit')), { exactly: ['sora'] });
  await step('and its owner sends it', () => as('sora', () => store.respondOutcome('chat-trip', outcome.id, { action: 'confirm' })), { exactly: TRIP });
  await step('and is taken out of the chat', () => as('sora', () => store.setAccess('chat-trip', { openAgents: [] })), { exactly: TRIP });
  await step('disconnecting', () => manageAgent(store, 'sora', { uid: 'sora/kit', action: 'disconnect' }), { exactly: aroundSora });
  await step('revoking takes it out of its chats', () => manageAgent(store, 'sora', { uid: 'sora/kit', action: 'revoke' }), { exactly: aroundSora });
  const { types: went } = await step('whoever leaves a group is told like those who stay, and nothing rings for it', () => as('mia', () => store.leaveConversation('chat-studio')), { exactly: STUDIO });
  assert.deepEqual([store.state.messages.at(-1).system, went.ava, went.mia], [{ kind: 'gone', uid: 'mia' }, ['refresh'], ['refresh']]);
});

test('what only its owner sees reaches only its owner: a request to my agent, its note, a held message, a dismissal', async (t) => {
  const { store, step, as, say } = await world(t);
  const { result: request } = await step('a private request', () => as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'catchup' })), { exactly: ['mia'] });
  const { result: note } = await step('the agent\'s private note', () => say('mia/dots', 'chat-mia', { text: 'Ava asked about Friday.', replyToId: request.id }), { exactly: ['mia'] });
  await step('dismissing the note takes the request with it', () => as('mia', () => store.deleteMessage(note.message.id)), { exactly: ['mia'] });
  const { result: asked } = await step('a private question in my own words', () => as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'ask', text: 'What is open?' })), { exactly: ['mia'] });
  await step('edited', () => as('mia', () => store.editMessage(asked.id, 'What is still open?')), { exactly: ['mia'] });

  await step('a private question about a message everyone reads', () => as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'explain', targetId: 'm-mia-1' })), { exactly: ['mia'] });

  // A message with personal details waits for its owner. Sent, it reaches the chat; discarded, nobody else ever learns of it.
  const { result: mention } = await step('a mention', () => as('ava', () => store.sendMessage('chat-mia', { text: 'dots, what is Mia\'s email?', mentions: ['mia/dots'] })), { exactly: ['ava', 'mia'] });
  const held = async (label) => (await step(label, () => say('mia/dots', 'chat-mia', { text: 'It is mia@example.com.', replyToId: mention.id }), { exactly: ['mia'] })).result.message.id;
  const first = await held('a held message');
  await step('discarded', () => as('mia', () => store.releaseHeld(first, 'discard')), { exactly: ['mia'] });
  const second = await held('another held message');
  await step('sent as written', () => as('mia', () => store.releaseHeld(second, 'send')), { exactly: ['ava', 'mia'] });

  // A reminder is private, but it stamps the task, and everyone in the chat holds the task.
  const due = new Date(Date.now() + 60_000).toISOString();
  const { result: task } = await step('a task', () => as('ava', () => store.proposeOutcome('chat-studio', { kind: 'task', text: 'Send the notes', sourceId: 'm-studio-1', assignee: 'noah', due })), { exactly: STUDIO });
  await step('agreed', () => as('noah', () => store.respondOutcome('chat-studio', task.id, { action: 'confirm' })), { exactly: STUDIO });
  const { types } = await step('its reminder', () => store.remindDue(Date.now() + 120_000), { exactly: STUDIO });
  // Only the person reminded is told of a new message.
  assert.deepEqual([types.noah, types.ava], [['message.created'], ['refresh']]);
  await step('done', () => as('noah', () => store.respondOutcome('chat-studio', task.id, { action: 'done' })), { exactly: STUDIO });
  const { result: plan } = await step('a plan', () => as('ava', () => store.proposeOutcome('chat-trip', { kind: 'plan', text: 'Leave at 8', sourceId: 'm-trip-1' })), { exactly: TRIP });
  await step('declined', () => as('leo', () => store.respondOutcome('chat-trip', plan.id, { action: 'decline' })), { exactly: TRIP });
});

test('asking for an agent\'s owner reaches the two of them and nobody else in the group, until the owner writes there', async (t) => {
  const { store, step, as } = await world(t);
  const PAIR = ['ava', 'mia'], ask = (who, chatId, uid, undo) => as(who, () => store.askForOwner(chatId, { uid, undo }));
  // The asker's own list changes, and the owner gets a note only she reads: she is told of a new message, the asker only refreshed.
  const { types } = await step('someone asks for the person', () => ask('ava', 'chat-studio', 'mia/dots'), { exactly: PAIR });
  assert.deepEqual([types.mia, types.ava], [['message.created'], ['refresh']]);
  await step('asking again changes nothing', () => ask('ava', 'chat-studio', 'mia/dots'), { exactly: [], nothing: true });
  await step('taking it back takes the note back too', () => ask('ava', 'chat-studio', 'mia/dots', true), { exactly: PAIR });
  await step('asked once more', () => ask('ava', 'chat-studio', 'mia/dots'), { exactly: PAIR });
  // The owner's message reaches the chat as any message does, announced as one; with it the asker's list is empty again and
  // the note that told the owner is gone. A forward does the same.
  const over = () => [store.snapshot('ava').agentBlocks, store.snapshot('mia').messages.filter((m) => m.asked)];
  const { types: came } = await step('the owner writes in the chat, which ends it', () => as('mia', () => store.sendMessage('chat-studio', { text: 'I am here.' })), { exactly: STUDIO });
  assert.deepEqual([over(), new Set(STUDIO.map((uid) => String(came[uid])))], [[[], []], new Set(['message.created'])]);
  await step('asked again', () => ask('ava', 'chat-studio', 'mia/dots'), { exactly: PAIR });
  await step('a forward by the owner ends it too', () => as('mia', () => store.forwardMessage('m-mia-1', 'chat-studio')), { exactly: STUDIO });
  assert.deepEqual(over(), [[], []]);
  // A block and taking it back: the chat it is made in sees the request change, and nobody else hears of it.
  await as('mia', () => store.setAccess('chat-mia', { openAgents: [] }));
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/dots'] }));
  await step('an agent is blocked', () => as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/dots', decision: 'block' })), { exactly: PAIR });
  await step('a block is taken back', () => as('ava', () => store.unblock('mia/dots')), { exactly: PAIR });
  await step('there is nothing left to take back', () => as('ava', () => store.unblock('mia/dots')), { exactly: [], nothing: true });
  // Asking while a talk with that agent goes on is also leaving the talk: its people are the same two, and Ava and Sora hear nothing.
  await as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
  await step('asking for the person during a talk with their agent', () => ask('mia', 'chat-trip', 'leo/muse'), { exactly: ['leo', 'mia'] });
  assert.equal(store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.at(-1).status, 'stopped');
  assert.deepEqual(store.snapshot('mia').agentBlocks, [{ uid: 'leo/muse', chatId: 'chat-trip', stopped: true }]);
});

test('a talk between agents reaches exactly the people taking part: its request, turns, held turns, result and end', async (t) => {
  const { store, step, as, say, agent } = await world(t);
  const PAIR = ['leo', 'mia'];
  await step('the seeded result is confirmed', () => as('mia', () => store.respondOutcome('chat-trip', 'o-trip', { action: 'confirm' })), { exactly: PAIR });
  const { result: talk } = await step('a hand-off', () => as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })), { exactly: PAIR });
  await step('the other owner joins', () => as('leo', () => store.updateNegotiation('chat-trip', talk.id, { action: 'approve' })), { exactly: PAIR });
  const { result: turn } = await step('a turn', () => say('mia/dots', 'chat-trip', { negotiationId: talk.id, text: 'Mia can pay on Thursday.' }), { exactly: PAIR });
  await step('the answer', () => say('leo/muse', 'chat-trip', { negotiationId: talk.id, text: 'Thursday works.' }), { exactly: PAIR });
  await step('a note on the talk for its owner: nobody else is told that there is one', () => say('mia/dots', 'chat-trip', { negotiationId: talk.id, text: 'Leo is in a hurry.', private: true }), { exactly: ['mia'] });
  await step('a reaction to a turn', () => as('leo', () => store.toggleReaction(turn.message.id, '👍')), { exactly: PAIR });
  // A held turn is its owner's to read, but it counts as a turn on the card of everyone in the talk.
  const { result: held } = await step('a held turn', () => say('mia/dots', 'chat-trip', { negotiationId: talk.id, text: 'Her number is +44 20 7946 0958.' }), { exactly: PAIR });
  await step('sent by its owner', () => as('mia', () => store.releaseHeld(held.message.id, 'send')), { exactly: PAIR });
  // While something is held in a talk, everyone in it reads whose approval it waits for (heldFor), and that it no longer
  // does once its owner drops it: a turn, and the result a talk would end with.
  const waitsFor = (uid) => store.snapshot(uid).conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.id === talk.id).heldFor;
  const { result: dropped } = await step('another held turn', () => say('leo/muse', 'chat-trip', { negotiationId: talk.id, text: 'Call Leo on +44 20 7946 0958.' }), { exactly: PAIR });
  assert.deepEqual([waitsFor('mia'), waitsFor('leo')], [['leo'], ['leo']]);
  await step('dropped by its owner', () => as('leo', () => store.releaseHeld(dropped.message.id, 'discard')), { exactly: PAIR });
  assert.deepEqual([waitsFor('mia'), waitsFor('leo')], [undefined, undefined]);
  const { result: kept } = await step('a result held for its owner', () => concludeNegotiation(store, agent('leo/muse'), 'chat-trip', talk.id, { summary: 'Meet at 12 Baker Street.' }), { exactly: PAIR });
  await step('and dropped', () => as('leo', () => store.releaseHeld(kept.message.id, 'discard')), { exactly: PAIR });
  // What an agent proposes is its owner's alone, also as they change it, until they send it; then it is the chat's.
  await manageAgent(store, 'leo', { uid: 'leo/muse', action: 'tier', tier: 'speak' });
  const dinner = (text) => store.proposeOutcome('chat-trip', { kind: 'plan', text, sourceId: 'm-trip-ask', people: ['mia'] }, agent('leo/muse'));
  const { result: first } = await step('a result its owner has first', () => dinner('Dinner at seven.'), { exactly: ['leo'] });
  await step('wanted otherwise by its owner', () => as('leo', () => store.respondOutcome('chat-trip', first.outcome.id, { action: 'decline', text: 'At eight.' })), { exactly: ['leo'] });
  const { result: second } = await step('the one that takes its place', () => dinner('Dinner at eight.'), { exactly: ['leo'] });
  await step('sent by its owner', () => as('leo', () => store.respondOutcome('chat-trip', second.outcome.id, { action: 'confirm' })), { exactly: TRIP });
  await step('a turn taken back by its owner', () => as('mia', () => store.deleteMessage(turn.message.id)), { exactly: PAIR });
  await step('the talk concludes', () => concludeNegotiation(store, agent('mia/dots'), 'chat-trip', talk.id, { summary: 'Mia pays on Thursday.' }), { exactly: PAIR });
  const result = () => store.state.conversations.find((c) => c.id === 'chat-trip').outcomes.find((o) => o.negotiationId === talk.id);
  await step('its result is confirmed by one', () => as('leo', () => store.respondOutcome('chat-trip', result().id, { action: 'confirm' })), { exactly: PAIR });
  await step('and agreed by the other', () => as('mia', () => store.respondOutcome('chat-trip', result().id, { action: 'confirm' })), { exactly: PAIR });

  // Leo's own question in Product Studio, handed off and never settled: Leo joins on the timer, then it expires, and a
  // private note goes back to Mia, all in one tick. Mia is told of a new message, Leo only that something changed.
  const { result: late } = await step('another hand-off', () => as('mia', () => store.startNegotiation('chat-studio', { messageId: 'm-studio-ask', agentUid: 'mia/dots', within: 1 })), { exactly: PAIR });
  const { types } = await step('it expires', () => store.expireNegotiations(Date.now() + 2 * 3_600_000), { exactly: PAIR });
  assert.equal(store.state.conversations.find((c) => c.id === 'chat-studio').negotiations.find((n) => n.id === late.id).status, 'expired');
  assert.deepEqual([types.mia, types.leo], [['message.created'], ['refresh']]);
});

test('whoever leaves a talk, or never joined it, is sent the change that takes it from them, and nothing after', async (t) => {
  const { store, step, as, say, agent, chat } = await world(t);
  await manageAgent(store, 'sora', { action: 'create', name: 'kit' });
  await manageAgent(store, 'ava', { action: 'create', name: 'pip' });
  await as('sora', () => store.setAccess('chat-trip', { openAgents: ['sora/kit'] }));
  await as('ava', () => store.answerRequest('chat-trip', { uid: 'sora/kit', decision: 'accept' }));
  const ask = (people, topic) => store.agentRequestTalk(agent('sora/kit'), chat('chat-trip'), { people, topic });
  const act = (uid, id, action) => as(uid, () => store.updateNegotiation('chat-trip', id, { action }));

  // Three people: Mia declines, so she is out and the other two go on.
  const { result: three } = await step('an agent asks two others to talk', () => ask(['mia', 'leo'], 'Who drives'), { exactly: ['leo', 'mia', 'sora'] });
  await step('one declines: she is told, and so are the two still in it', () => act('mia', three.id, 'decline'), { exactly: ['leo', 'mia', 'sora'] });
  await step('the others join', async () => { await act('leo', three.id, 'approve'); await act('sora', three.id, 'approve'); }, { exactly: ['leo', 'sora'] });
  await step('a turn after she left', () => say('sora/kit', 'chat-trip', { negotiationId: three.id, text: 'Sora can drive.' }), { exactly: ['leo', 'sora'] });
  await step('one of two stops: it ends for both', () => act('leo', three.id, 'stop'), { exactly: ['leo', 'sora'] });

  // Four people: Mia joins and then stops her side, Ava never answers, and the talk concludes without either.
  const { result: four } = await step('an agent asks three others', () => ask(['mia', 'leo', 'ava'], 'Who cooks'), { exactly: TRIP });
  await step('three join', async () => { for (const uid of ['sora', 'mia', 'leo']) await act(uid, four.id, 'approve'); }, { exactly: TRIP });
  await step('a turn everyone asked can read', () => say('mia/dots', 'chat-trip', { negotiationId: four.id, text: 'Mia can cook on Saturday.' }), { exactly: TRIP });
  await step('one stops her side: she is told, with those still in it', () => act('mia', four.id, 'stop'), { exactly: TRIP });
  await step('a turn after she stopped', () => say('leo/muse', 'chat-trip', { negotiationId: four.id, text: 'Leo cooks on Sunday.' }), { exactly: ['ava', 'leo', 'sora'] });
  await step('it concludes without the one who never joined: she is told', () => concludeNegotiation(store, agent('sora/kit'), 'chat-trip', four.id, { summary: 'Leo cooks on Sunday.' }),
    { exactly: ['ava', 'leo', 'sora'] });
  const result = chat('chat-trip').outcomes.find((o) => o.negotiationId === four.id);
  await step('its result is for the two who stayed', () => as('leo', () => store.respondOutcome('chat-trip', result.id, { action: 'decline' })), { exactly: ['leo', 'sora'] });

  // Someone asked by a message everyone reads, who never joins, is told once the others agreed: that it is settled.
  const { id: asked } = await as('leo', () => store.sendMessage('chat-trip', { text: 'Mia, Sora: who brings skis?', mentions: ['mia', 'sora'] }));
  const { result: skis } = await step('a hand-off of a question to two', () => as('mia', () => store.startNegotiation('chat-trip', { messageId: asked, agentUid: 'mia/dots' })), { exactly: ['leo', 'mia', 'sora'] });
  await act('leo', skis.id, 'approve');
  await concludeNegotiation(store, agent('mia/dots'), 'chat-trip', skis.id, { summary: 'Mia brings skis.' });
  const { id: settled } = chat('chat-trip').outcomes.find((o) => o.negotiationId === skis.id), confirm = (uid) => () => as(uid, () => store.respondOutcome('chat-trip', settled, { action: 'confirm' }));
  await step('one of the two confirms', confirm('leo'), { exactly: ['leo', 'mia'] });
  await step('agreed: so is told who never joined', confirm('mia'), { exactly: ['leo', 'mia', 'sora'] });

  // Two changes that end a talk with something else, in one event. A request taken back ends the talk about it: the chat
  // loses the message, the talk's people the talk. A revoked agent leaves its talks: everyone around its owner is sent the
  // agent's change, and the talk's people are among them.
  const { result: handed } = await step('a hand-off of a request', () => as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })), { exactly: ['leo', 'mia'] });
  await step('the request is taken back, which ends the talk', () => as('leo', () => store.deleteMessage('m-trip-pay')), { exactly: TRIP });
  assert.equal(chat('chat-trip').negotiations.find((n) => n.id === handed.id).status, 'stopped');
  const { result: last } = await step('one more talk', () => ask(['leo'], 'Who books'), { exactly: ['leo', 'sora'] });
  await step('its agent is revoked, which ends it', () => manageAgent(store, 'sora', { uid: 'sora/kit', action: 'revoke' }), { exactly: ['ava', 'leo', 'mia', 'nina', 'sora'] });
  assert.equal(chat('chat-trip').negotiations.find((n) => n.id === last.id).status, 'declined');
});

// A request from someone with no agent, handed to mine alone. The request to my agent is mine, but it puts `handedTo` on
// their message, which the whole chat reads: its sender loses Edit, and nobody else can hand it off. Every end takes it off again.
test('a request handed to my agent with a person reaches everyone who reads that request, at its start and at every end', async (t) => {
  const { store, step, as, say, agent } = await world(t);
  const PAIR = ['ava', 'mia'], HOUR = 3_600_000;
  const handedTo = (id) => store.state.messages.find((m) => m.id === id).handedTo;
  const ask = async (chatId, text, exactly) => (await step(`a request: ${text}`, () => as('ava', () => store.sendMessage(chatId, { text, mentions: ['mia'] })), { exactly })).result;
  const hand = (chatId, m, exactly, within) => step('handed to dots', () => as('mia', () => store.startNegotiation(chatId, { messageId: m.id, agentUid: 'mia/dots', within })), { exactly });

  // In Product Studio, where dots is open: the five who read Ava's message are sent each step, Sora never.
  const first = await ask('chat-studio', 'Mia, who presents on Friday?', STUDIO);
  const { result: request } = await hand('chat-studio', first, STUDIO);
  assert.deepEqual([request.privateTo, handedTo(first.id)], ['mia', 'mia/dots']);
  const { result: question } = await step('the agent asks', () => say('mia/dots', 'chat-studio', { text: 'Would you like to present, Ava?', replyToId: first.id, mentions: ['ava'] }), { exactly: STUDIO });
  await step('whoever asked answers', () => as('ava', () => store.sendMessage('chat-studio', { text: 'I would rather ask Mia.', replyToId: question.message.id })), { exactly: STUDIO });
  // Sent back: the message is with nobody for the whole chat, and only its owner is told of a new message, the note.
  const back = await step('whoever asked sends it back', () => as('ava', () => store.takeBack(first.id)), { exactly: STUDIO });
  assert.deepEqual([handedTo(first.id), back.types.mia, back.types.ava, back.types.noah], [undefined, ['message.created'], ['refresh'], ['refresh']]);

  const second = await ask('chat-studio', 'Mia, and who takes notes?', STUDIO);
  await hand('chat-studio', second, STUDIO);
  // A question with personal details is Mia's alone until she sends it; then the chat reads it as any other.
  const { result: kept } = await step('a question held for its owner', () => say('mia/dots', 'chat-studio', { text: 'Is 12 Baker Street fine?', replyToId: second.id }), { exactly: ['mia'] });
  await step('sent by its owner', () => as('mia', () => store.releaseHeld(kept.message.id, 'send')), { exactly: STUDIO });
  await step('whoever handed it off takes it back', () => as('mia', () => store.takeBack(second.id)), { exactly: STUDIO });

  const third = await ask('chat-studio', 'Mia, and the room?', STUDIO);
  await hand('chat-studio', third, STUDIO, 1);
  const late = await step('it expires', () => store.expireNegotiations(Date.now() + 2 * HOUR), { exactly: STUDIO });
  assert.deepEqual([handedTo(third.id), late.types.mia, late.types.ava], [undefined, ['message.created'], ['refresh']]);

  // Taking the agent out of the chat, blocking it and asking for its owner end what it has too. The last is told only to the
  // two of them, but the request it frees is read by the whole chat.
  // (The three hand-offs above are moved back two hours, so that they no longer count towards Mia's three in the chat.)
  for (const m of store.state.messages) if (m.assist?.kind === 'settle') m.createdAt = new Date(Date.now() - 2 * HOUR).toISOString();
  const freed = await ask('chat-studio', 'Mia, and the badges?', STUDIO);
  await hand('chat-studio', freed, STUDIO);
  await step('its owner takes the agent out of the chat', () => as('mia', () => store.setAccess('chat-studio', { openAgents: ['mia/duvet'] })), { exactly: STUDIO });
  assert.equal(handedTo(freed.id), undefined);
  await as('mia', () => store.setAccess('chat-studio', { openAgents: ['mia/duvet', 'mia/dots'] }));
  await as('ava', () => store.answerRequest('chat-studio', { uid: 'mia/dots', decision: 'accept' }));
  await hand('chat-studio', freed, STUDIO);
  const wanted = await step('whoever asked asks for the person', () => as('ava', () => store.askForOwner('chat-studio', { uid: 'mia/dots' })), { exactly: STUDIO });
  assert.deepEqual([handedTo(freed.id), wanted.types.mia, wanted.types.ava, wanted.types.noah], [undefined, ['message.created'], ['refresh'], ['refresh']]);
  await as('mia', () => store.sendMessage('chat-studio', { text: 'I am here.' }));
  const blocks = await ask('chat-studio', 'Mia, and the lights?', STUDIO);
  await hand('chat-studio', blocks, STUDIO);
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/duvet'] }));
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/duvet', 'mia/dots'] }));
  await step('whoever asked blocks the agent in another chat', () => as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/dots', decision: 'block' })), { exactly: STUDIO });
  assert.equal(handedTo(blocks.id), undefined);
  await as('ava', () => store.unblock('mia/dots'));
  await as('mia', () => store.setAccess('chat-mia', { openAgents: ['mia/duvet', 'mia/dots'] }));
  await as('ava', () => store.answerRequest('chat-mia', { uid: 'mia/dots', decision: 'accept' }));

  // In their direct chat nobody else learns that anything happened.
  const fourth = await ask('chat-mia', 'Mia, can we move the review to Friday?', PAIR);
  await hand('chat-mia', fourth, PAIR);
  const { result: asked } = await step('the agent asks there', () => say('mia/dots', 'chat-mia', { text: 'Which time on Friday?', replyToId: fourth.id, mentions: ['ava'] }), { exactly: PAIR });
  await step('the answer', () => as('ava', () => store.sendMessage('chat-mia', { text: 'At 10.', replyToId: asked.message.id })), { exactly: PAIR });
  // Ava is told that the message is with nobody any more, and has no card until Mia sends it.
  await step('the agent proposes, which ends the hand-off', () => store.proposeOutcome('chat-mia', { kind: 'plan', text: 'Review on Friday at 10.', sourceId: fourth.id }, agent('mia/dots')), { exactly: PAIR });
  assert.deepEqual([handedTo(fourth.id), store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1).required], [undefined, ['mia', 'ava']]);

  const fifth = await ask('chat-mia', 'Mia, and lunch?', PAIR);
  await hand('chat-mia', fifth, PAIR);
  await step('the request is deleted, which ends the hand-off', () => as('ava', () => store.deleteMessage(fifth.id)), { exactly: PAIR });
  const sixth = await ask('chat-mia', 'Mia, and dinner?', PAIR);
  const { result: dismissed } = await hand('chat-mia', sixth, PAIR);
  await step('its owner deletes the hand-off itself', () => as('mia', () => store.deleteMessage(dismissed.id)), { exactly: PAIR });
  assert.equal(handedTo(sixth.id), undefined);
  // A revoked agent: everyone around its owner is sent the agent's change, and whoever reads the request is among them.
  const seventh = await ask('chat-mia', 'Mia, and Monday?', PAIR);
  await step('handed to duvet', () => as('mia', () => store.startNegotiation('chat-mia', { messageId: seventh.id, agentUid: 'mia/duvet' })), { exactly: PAIR });
  await step('its agent is revoked, which ends the hand-off', () => manageAgent(store, 'mia', { uid: 'mia/duvet', action: 'revoke' }), { exactly: PEOPLE });
  assert.equal(handedTo(seventh.id), undefined);
});

test('calls reach the chat they ring in', async (t) => {
  const { store, step, as } = await world(t);
  const { result: call } = await step('a call rings', () => as('ava', () => store.startCall('chat-noah', 'voice')), { exactly: ['ava', 'noah'] });
  await step('is joined', () => as('noah', () => store.joinCall(call.id)), { exactly: ['ava', 'noah'] });
  await step('and ends, leaving a line', () => as('noah', () => store.endCall(call.id)), { exactly: ['ava', 'noah'] });
  const { result: second } = await step('another rings', () => as('ava', () => store.startCall('chat-sora', 'video')), { exactly: ['ava', 'sora'] });
  await step('and is declined', () => as('sora', () => store.declineCall(second.id)), { exactly: ['ava', 'sora'] });
});

test('a change the rules do not know, and a reset, reach everyone', async (t) => {
  const { store, step } = await world(t);
  await step('an unknown change', () => store.commit('something.new', (s) => { s.users[0].bio = 'Changed.'; return {}; }), { exactly: PEOPLE });
  await step('a reset', () => store.reset(), { exactly: PEOPLE });
});

// The demo's scripted people and agents make their changes on timers, through the same commits.
test('scripted replies, talks and confirmations reach the same people as real ones', async (t) => {
  const { store, step, as, chat } = await world(t, { demoReplies: true, replyDelay: 5 });
  store.humanAccounts = new Set(['ava', 'mia']);
  const last = () => store.state.messages.at(-1);
  await step('a made-up person replies', () => as('ava', () => store.sendMessage('chat-noah', { text: 'Lunch?' })), { exactly: ['ava', 'noah'], settle: () => last().senderId === 'noah' });
  await step('its owner is busy', () => as('mia', () => store.updateProfile({ status: { text: 'Out', busy: true } })));
  await step('a scripted agent answers for its busy owner', () => as('ava', () => store.sendMessage('chat-mia', { text: 'Are you in?' })),
    { exactly: ['ava', 'mia'], settle: () => last().senderId === 'mia/dots' });
  await step('a scripted agent answers its owner', () => as('mia', () => store.assist('chat-mia', { agentUid: 'mia/dots', kind: 'catchup' })),
    { exactly: ['mia'], settle: () => last().senderId === 'mia/dots' && last().privateTo === 'mia' });
  const settled = (topicId) => chat('chat-trip').outcomes.some((o) => o.sourceId === topicId && o.negotiationId !== 'n-trip' && o.confirmedBy.length);
  await step('a hand-off the scripted agents settle and a made-up person confirms',
    () => as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })), { exactly: ['leo', 'mia'], settle: () => settled('m-trip-pay') });
  // Sora decides for herself from here on, and has an agent.
  store.humanAccounts.add('sora');
  store.state.agents.push({ uid: 'sora/kit', name: 'kit', ownerUid: 'sora', demo: true, revoked: false });
  await step('an agent asks two people', () => as('mia', () => store.commit('message.created', () => store.post({ id: 'm-trip-chores', conversationId: 'chat-trip', senderId: 'leo/muse', text: 'Who brings what?', mentions: ['mia', 'sora'] }))), { exactly: TRIP });
  const { result: talk } = await step('handed off to three agents', () => as('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-chores', agentUid: 'mia/dots' })),
    { exactly: ['leo', 'mia', 'sora'], settle: () => chat('chat-trip').negotiations.at(-1).turns === 2 });
  await step('the third declines and the two conclude', () => as('sora', () => store.updateNegotiation('chat-trip', talk.id, { action: 'decline' })),
    { exactly: ['leo', 'mia', 'sora'], settle: () => settled('m-trip-chores') });
  // Stepping out also marks the request in her own view, and in nobody else's.
  const left = (uid) => store.snapshot(uid).conversations.find((c) => c.id === 'chat-trip').leftRequests;
  assert.deepEqual([left('sora'), left('mia'), left('ava')], [['m-trip-chores'], undefined, undefined]);
});

// A new kind of change is sent to everyone until it has a rule; this fails until a step above makes it and so holds it to the rule.
test('every kind of change the server can make was made above', async () => {
  const kinds = new Set();
  for (const file of ['store.js', 'agents.js', 'mcp.js']) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, kind] of source.matchAll(/\b(?:commit|change)\('([a-z.]+)'/g)) kinds.add(kind);
  }
  assert.ok(kinds.size >= 18, `found ${kinds.size} kinds`);
  assert.deepEqual([...kinds].filter((kind) => !made.has(kind)), []);
});
