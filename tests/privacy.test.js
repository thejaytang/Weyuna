import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { demoNote, shelfText } from '../src/agents.js';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// Alpine Weekend has four members. Mia handed Leo's request to her agent dots, and Leo's agent muse settled it with dots:
// Mia and Leo take part in that conversation between agents. Ava and Sora do not, and neither do their agents.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };
const TURNS = ['m-trip-n1', 'm-trip-n2', 'm-trip-n3'];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = {};
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = Object.assign((path, method, body) => send(`/api${path}`, method, body, { cookie }), { cookie });
  }
  const token = async (owner, uid) => (await (await people[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  const agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` });
  let id = 0;
  const mcp = async (secret, name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call',
    params: { name, arguments: args } }, { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result;
  const state = async (client) => (await client('/bootstrap')).json();
  const trip = async (client) => (await state(client)).conversations.find((c) => c.id === 'chat-trip');
  // An open hand-off between dots and muse, set up directly so these tests do not depend on how a negotiation starts.
  const open = (nid = 'n-live', parties = ['leo/muse', 'mia/dots']) => {
    const c = store.state.conversations.find((v) => v.id === 'chat-trip'), at = new Date().toISOString();
    c.negotiations.push({ id: nid, topicId: 'm-trip-pay', parties, startedBy: 'mia', status: 'open', turns: 0, summary: '', confirmedBy: [],
      at, deadline: new Date(Date.now() + 3_600_000).toISOString() });
    return nid;
  };
  return { store, base, send, token, agent, mcp, state, trip, open, ...people };
}

// Sora's own agent, let into Alpine Weekend by Ava, who owns the group. Returns its token.
async function soraAgent(f) {
  const { token } = await (await f.sora('/agents', 'POST', { action: 'create', name: 'kit' })).json();
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' })).status, 200);
  return token;
}

// Live updates as one person's browser receives them: it loads, then opens its stream saying the count it loaded with. The
// array holds each snapshot it is sent; `heard` names every event of any kind that reaches it once the stream is open.
async function listen(t, f, client) {
  const events = Object.assign([], { heard: [] }), controller = new AbortController();
  t.after(() => controller.abort());
  let ready = false;
  fetch(`${f.base}/api/events?after=${(await f.state(client)).sync.n}`, { headers: { cookie: client.cookie }, signal: controller.signal }).then(async (response) => {
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
        const [name, data] = buffer.slice(0, end).split('\n');
        if (name === 'event: ready') ready = true;
        else if (name.startsWith('event: ')) events.heard.push(name.slice(7));
        if (name === 'event: state') events.push(JSON.parse(data.slice(6)));
      }
    }
  }).catch(() => {});
  await until(() => ready);
  return events;
}

// Everything an agent is sent after its owner declined, stopped their side or was left out at the end of a talk: one notice per
// talk that it is out, checked and taken out here, so the rest can be searched for any other trace. check_inbox moves past a
// notice, so it shows it once.
async function told(f, agent, secret, cursor, nids, again = false) {
  const sync = await (await agent(`/sync?cursor=${cursor}`)).json(), inbox = (await f.mcp(secret, 'check_inbox')).structuredContent;
  const out = nids.map((id) => ({ type: 'negotiation.changed', conversationId: 'chat-trip', negotiation: { id, you: 'out' } }));
  assert.deepEqual([sync.events, inbox.waiting.filter((e) => e.negotiation)], [out, again ? [] : out]);
  return [{ ...sync, events: [] }, { ...inbox, waiting: inbox.waiting.filter((e) => !e.negotiation) }, await (await agent('/conversations/chat-trip/messages?limit=100')).json()];
}

async function until(check) {
  for (let i = 0; i < 300 && !check(); i++) await wait(10);
  assert.ok(check());
}

test('people who take no part in an agents\' conversation get nothing of it; the people taking part keep all of it', async (t) => {
  const f = await fixture(t);
  for (const outsider of [f.ava, f.sora]) {
    const s = await f.state(outsider), c = s.conversations.find((v) => v.id === 'chat-trip'), text = JSON.stringify(s);
    assert.deepEqual([c.negotiations, c.outcomes], [[], []]);
    assert.ok(!s.messages.some((m) => m.negotiationId));
    for (const trace of ['n-trip', 'o-trip', ...TURNS, 'move her seat', 'Mia takes the 10:05']) assert.ok(!text.includes(trace), trace);
    assert.ok(!(await (await outsider('/search?q=10:05')).json()).messages.some((m) => m.negotiationId));
    // A turn is not found by its id either: not to react to, save, forward or reply to.
    for (const [path, body] of [['/messages/m-trip-n1/reactions', { emoji: '👍' }], ['/messages/m-trip-n1/save'],
      ['/messages/m-trip-n1/forward', { conversationId: 'chat-trip' }], ['/conversations/chat-trip/messages', { text: 'Re', replyToId: 'm-trip-n1' }]]) {
      assert.equal((await outsider(path, 'POST', body)).status, 404, path);
    }
    assert.equal((await outsider('/conversations/chat-trip/outcomes/o-trip', 'PATCH', { action: 'confirm' })).status, 404);
    assert.equal((await outsider('/conversations/chat-trip/negotiations/n-trip', 'PATCH', { action: 'confirm' })).status, 404);
  }
  for (const member of [f.mia, f.leo]) {
    const s = await f.state(member), c = s.conversations.find((v) => v.id === 'chat-trip');
    assert.deepEqual([c.negotiations.map((n) => n.id), c.outcomes.map((o) => o.id)], [['n-trip'], ['o-trip']]);
    assert.deepEqual(s.messages.filter((m) => m.negotiationId === 'n-trip').map((m) => m.id), TURNS);
    assert.ok((await (await member('/search?q=10:05')).json()).messages.some((m) => m.id === 'm-trip-n1'));
  }
  assert.equal((await f.mia('/messages/m-trip-n1/save', 'POST')).status, 200);

  // Any number of agents may talk; each one's owner takes part. Ava's agent joins a three-way talk, so Ava sees that one.
  await f.ava('/agents', 'POST', { action: 'create', name: 'pip' });
  f.open('n-three', ['leo/muse', 'mia/dots', 'ava/pip']);
  assert.deepEqual((await f.trip(f.ava)).negotiations.map((n) => n.id), ['n-three']);
  assert.deepEqual((await f.trip(f.mia)).negotiations.map((n) => n.id), ['n-trip', 'n-three']);
  assert.deepEqual((await f.trip(f.sora)).negotiations, []);
});

test('a live hand-off reaches only the people taking part: its turns over live updates, its outcome and the unread it raises', async (t) => {
  const f = await fixture(t);
  const nid = f.open();
  const dots = f.agent(await f.token('mia', 'mia/dots'));
  // Sora and Ava are in the chat and outside the talk. Each stream first hears who came online: itself and whoever follows.
  const toSora = await listen(t, f, f.sora), toAva = await listen(t, f, f.ava), toMia = await listen(t, f, f.mia);
  await until(() => toSora.heard.length === 3 && toAva.heard.length === 2);
  const said = await dots('/conversations/chat-trip/messages', 'POST', { text: 'Mia can pay the share on Thursday.', clientMessageId: 't1', negotiationId: nid });
  assert.equal(said.status, 201);
  const turn = (await said.json()).message.id;
  await until(() => toMia.some((e) => e.type === 'message.created' && e.payload?.id === turn));
  // Something everyone sees, so Sora's stream has caught up past the turn.
  const shared = (await (await f.ava('/conversations/chat-trip/messages', 'POST', { text: 'Packing list is up.' })).json()).message.id;
  await until(() => toSora.some((e) => e.payload?.id === shared));
  assert.ok(!JSON.stringify(toSora).includes(turn) && !JSON.stringify(toSora).includes('pay the share'));

  const unread = async () => Promise.all([f.sora, f.ava, f.mia, f.leo].map(async (client) => (await f.trip(client)).unread));
  const before = await unread();
  assert.equal((await dots(`/conversations/chat-trip/negotiations/${nid}/conclude`, 'POST', { summary: 'Mia pays her share on Thursday.' })).status, 200);
  // Concluding raises unread for Mia and Leo, who take part, and for nobody else.
  assert.deepEqual((await unread()).map((n, i) => n - before[i]), [0, 0, 1, 1]);
  for (const outsider of [f.sora, f.ava]) {
    const c = await f.trip(outsider);
    assert.ok(!c.negotiations.length && !c.outcomes.some((o) => o.negotiationId === nid));
  }
  const settled = await f.trip(f.leo);
  assert.equal(settled.outcomes.find((o) => o.negotiationId === nid).text, 'Mia pays her share on Thursday.');

  // The outsiders' streams stayed silent through all of it, the turn, the conclusion and the unread it raised: no snapshot,
  // nothing that says something happened. All they were sent is the two messages the whole chat reads.
  const last = (await (await f.ava('/conversations/chat-trip/messages', 'POST', { text: 'See you there.' })).json()).message.id;
  await until(() => [toSora, toAva, toMia].every((stream) => stream.some((e) => e.payload?.id === last)));
  assert.deepEqual([toSora.heard.slice(3), toSora.map((e) => e.payload?.id)], [['state', 'state'], [shared, last]]);
  assert.deepEqual([toAva.heard.slice(2), toAva.map((e) => e.payload?.id)], [['state', 'state'], [shared, last]]);
  // Mia, who takes part, was sent each step.
  assert.deepEqual(toMia.map((e) => e.payload?.id ?? e.type), [turn, shared, 'refresh', last]);
});

test('the agent of someone taking no part gets nothing of it: history, outcomes, the negotiation, check-ins and the MCP tools', async (t) => {
  const f = await fixture(t);
  const kitToken = await soraAgent(f), museToken = await f.token('leo', 'leo/muse');
  const kit = f.agent(kitToken), muse = f.agent(museToken), dots = f.agent(await f.token('mia', 'mia/dots'));
  const cursors = await Promise.all([kit, muse].map(async (a) => (await (await a('/sync')).json()).nextCursor));
  await f.mcp(kitToken, 'check_inbox');

  const nid = f.open();
  const turn = (await (await dots('/conversations/chat-trip/messages', 'POST', { text: 'Mia can pay on Thursday.', clientMessageId: 't1', negotiationId: nid })).json()).message.id;
  // Mia confirms the plan Leo already confirmed, so it is agreed and every agent in the chat hears about outcomes.
  assert.equal((await f.mia('/conversations/chat-trip/outcomes/o-trip', 'PATCH', { action: 'confirm' })).status, 200);

  const history = await (await kit('/conversations/chat-trip/messages?limit=100')).json();
  assert.ok(history.messages.length && !history.messages.some((m) => m.negotiationId));
  assert.deepEqual((await (await kit('/conversations/chat-trip/outcomes')).json()).outcomes, []);
  assert.equal((await kit('/conversations/chat-trip/negotiations/n-trip')).status, 404);
  const events = (await (await kit(`/sync?cursor=${cursors[0]}`)).json()).events;
  assert.ok(!events.some((e) => e.message?.negotiationId || e.outcome || e.negotiation));

  const read = (await f.mcp(kitToken, 'read_messages', { chatId: 'chat-trip', limit: 100 })).structuredContent;
  assert.ok(read.messages.length && !read.messages.some((m) => m.negotiationId || m.outcomes));
  assert.deepEqual((await f.mcp(kitToken, 'read_outcomes', { chatId: 'chat-trip' })).structuredContent.outcomes, []);
  assert.equal((await f.mcp(kitToken, 'read_negotiation', { chatId: 'chat-trip', negotiationId: 'n-trip' })).isError, true);
  const inbox = JSON.stringify(await f.mcp(kitToken, 'check_inbox'));
  for (const trace of [turn, 'pay on Thursday', 'o-trip', nid]) assert.ok(!inbox.includes(trace), trace);

  // Leo's agent took part, so it reads all of it.
  assert.ok((await (await muse('/conversations/chat-trip/messages?limit=100')).json()).messages.some((m) => m.id === turn));
  assert.deepEqual((await (await muse('/conversations/chat-trip/outcomes')).json()).outcomes.map((o) => o.id), ['o-trip']);
  assert.ok((await (await muse(`/sync?cursor=${cursors[1]}`)).json()).events.some((e) => e.outcome?.id === 'o-trip'));
  const { messages } = (await f.mcp(museToken, 'read_messages', { chatId: 'chat-trip', limit: 100 })).structuredContent;
  assert.ok(messages.some((m) => m.id === turn));
  // What came of a message stands on it, with its status now.
  assert.deepEqual(messages.flatMap((m) => (m.outcomes || []).map((o) => [m.id, o.id, o.status])), [['m-trip-ask', 'o-trip', 'agreed']]);
});

test('a talk an agent asks for is hidden from those taking no part while it is pending, and after it is declined', async (t) => {
  const f = await fixture(t);
  const kitToken = await soraAgent(f), kit = f.agent(kitToken), museToken = await f.token('leo', 'leo/muse');
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const cursor = (await (await kit('/sync')).json()).nextCursor;
  const asked = (await f.mcp(museToken, 'request_talk', { chatId: 'chat-trip', people: ['mia'], topic: 'Who brings the sauna towels' })).structuredContent.negotiation;
  assert.deepEqual([asked.status, asked.topic, asked.parties.map((p) => p.uid)], ['pending', null, ['leo/muse', 'mia/dots']]);
  const hidden = async () => {
    for (const outsider of [f.ava, f.sora]) {
      const s = await f.state(outsider);
      assert.ok(!JSON.stringify(s).includes(asked.id) && !JSON.stringify(s).includes('sauna towels'));
      assert.equal((await outsider(`/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'decline' })).status, 404);
    }
    const seen = JSON.stringify([await (await kit(`/sync?cursor=${cursor}`)).json(), await f.mcp(kitToken, 'check_inbox')]);
    assert.ok(!seen.includes(asked.id) && !seen.includes('sauna towels'));
  };
  await hidden();
  assert.equal((await f.trip(f.mia)).negotiations.find((n) => n.id === asked.id).status, 'pending');
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'decline' })).status, 200);
  await hidden();
  assert.equal((await f.trip(f.leo)).negotiations.find((n) => n.id === asked.id).status, 'declined');
});

test('a hidden turn moves no number someone outside the talk sees: the chat\'s count, later message numbers, read positions', async (t) => {
  const f = await fixture(t);
  const kit = f.agent(await soraAgent(f)), muse = f.agent(await f.token('leo', 'leo/muse'));
  const numbers = async (client) => (await f.state(client)).messages.filter((m) => m.conversationId === 'chat-trip').map((m) => m.seq);
  const count = (await f.trip(f.sora)).lastSeq;
  // Sora reads 1, 2, 3, ... with no gap where the seeded turns were.
  assert.deepEqual(await numbers(f.sora), Array.from({ length: count }, (_, i) => i + 1));

  const dots = f.agent(await f.token('mia', 'mia/dots')), nid = f.open();
  const turn = (await (await dots('/conversations/chat-trip/messages', 'POST', { text: 'Mia pays on Thursday.', clientMessageId: 't1', negotiationId: nid })).json()).message;
  assert.equal(turn.seq, count);
  assert.equal((await f.trip(f.sora)).lastSeq, count);
  await f.mia('/conversations/chat-trip', 'PATCH', { read: true });
  assert.equal((await f.trip(f.sora)).reads.mia, count);
  const next = (await (await f.ava('/conversations/chat-trip/messages', 'POST', { text: 'Sauna at six.' })).json()).message;
  assert.equal(next.seq, count + 1);
  assert.deepEqual(await numbers(f.sora), Array.from({ length: count + 1 }, (_, i) => i + 1));
  const seen = (await (await kit('/conversations/chat-trip/messages?limit=100')).json()).messages.map((m) => m.seq);
  assert.deepEqual(seen.slice(-2), [count, count + 1]);

  // Leo's agent reads the turns too, and paging back never splits a number shared by a message and its turns.
  const pages = [];
  for (let before = ''; ;) {
    const page = await (await muse(`/conversations/chat-trip/messages?limit=2${before}`)).json();
    pages.unshift(...page.messages.map((m) => m.id));
    if (!page.hasMore) break;
    before = `&before=${page.nextCursor}`;
  }
  const all = (await muse('/conversations/chat-trip/messages?limit=100').then((r) => r.json())).messages.map((m) => m.id);
  assert.deepEqual(pages, all);
  assert.ok(all.includes(turn.id) && all.includes('m-trip-n1'));
});

// Leo asks his agent muse a question only he sees, muse answers him privately, and a message of muse's that carries a phone
// number is held for Leo to send or discard: three notes only Leo reads, in a chat of four.
async function privateNotes(f) {
  const museToken = await f.token('leo', 'leo/muse'), muse = f.agent(museToken);
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const count = (await f.trip(f.sora)).lastSeq, unread = async () => (await f.trip(f.leo)).unread, before = await unread();
  const say = async (body) => (await (await muse('/conversations/chat-trip/messages', 'POST', body)).json()).message;
  const asked = (await (await f.leo('/conversations/chat-trip/assist', 'POST', { agentUid: 'leo/muse', kind: 'ask', text: 'Who still owes for the cabin?' })).json()).message;
  const answer = await say({ text: 'Mia and Sora still owe.', clientMessageId: 'p1', replyToId: asked.id });
  const afterAnswer = await unread();
  const held = await say({ text: 'The cabin owner is on +44 20 7946 0958.', clientMessageId: 'p2' });
  return { muse, count, notes: [asked, answer, held], unread: [before, afterAnswer, await unread()] };
}

test('a note only its owner sees moves no number others in the chat see: the chat\'s count, later message numbers, read positions', async (t) => {
  const f = await fixture(t), { count, notes } = await privateNotes(f);
  assert.deepEqual(notes.map((m) => [m.seq, m.private ?? !!m.privateTo]), [[count, true], [count, true], [count, true]]);
  assert.equal((await f.trip(f.sora)).lastSeq, count);
  await f.leo('/conversations/chat-trip', 'PATCH', { read: true });
  assert.equal((await f.trip(f.sora)).reads.leo, count);
  const next = (await (await f.ava('/conversations/chat-trip/messages', 'POST', { text: 'Paid mine.' })).json()).message;
  assert.equal(next.seq, count + 1);
  const numbers = (await f.state(f.sora)).messages.filter((m) => m.conversationId === 'chat-trip').map((m) => m.seq).sort((x, y) => x - y);
  assert.deepEqual(numbers, Array.from({ length: count + 1 }, (_, i) => i + 1));
});

test('the owner of a private note finds it as before: where it sits, what it adds to unread, catch-up, and their agent\'s history', async (t) => {
  const f = await fixture(t), { muse, notes, unread } = await privateNotes(f), ids = notes.map((m) => m.id);
  // An answer adds nothing to unread; a held message does, so Leo sends or discards it.
  assert.deepEqual([unread[1] - unread[0], unread[2] - unread[1]], [0, 1]);
  const mine = (await f.state(f.leo)).messages.filter((m) => m.conversationId === 'chat-trip')
    .sort((x, y) => Date.parse(x.createdAt) - Date.parse(y.createdAt));
  assert.deepEqual(mine.slice(-3).map((m) => [m.id, m.privateTo]), ids.map((id) => [id, 'leo']));
  assert.ok(mine.at(-1).held && !mine.at(-4).privateTo);
  // Leo reads the chat; Ava writes. Catch-up offers him only her message, counted from his read position, as before.
  await f.leo('/conversations/chat-trip', 'PATCH', { read: true });
  const next = (await (await f.ava('/conversations/chat-trip/messages', 'POST', { text: 'Paid mine.' })).json()).message;
  const s = await f.state(f.leo), since = s.conversations.find((c) => c.id === 'chat-trip').reads.leo;
  const fresh = s.messages.filter((m) => m.conversationId === 'chat-trip' && m.seq > since && !m.privateTo && !m.negotiationId && m.senderId !== 'leo');
  assert.deepEqual(fresh.map((m) => m.id), [next.id]);
  assert.equal((await f.leo('/conversations/chat-trip/assist', 'POST', { agentUid: 'leo/muse', kind: 'catchup', since })).status, 201);
  // muse reads Leo's question as his, its own answer and held message after it, then Ava's message; paging keeps that order.
  const all = (await (await muse('/conversations/chat-trip/messages?limit=100')).json()).messages;
  assert.deepEqual(all.slice(-5, -1).map((m) => [m.id, m.fromOwner]), [[ids[0], true], [ids[1], false], [ids[2], false], [next.id, false]]);
  const pages = [];
  for (let before = ''; ;) {
    const page = await (await muse(`/conversations/chat-trip/messages?limit=2${before}`)).json();
    pages.unshift(...page.messages.map((m) => m.id));
    if (!page.hasMore) break;
    before = `&before=${page.nextCursor}`;
  }
  assert.deepEqual(pages, all.map((m) => m.id));
});

test('someone who declines or never joins gets nothing further, and their agent gets nothing it was sent before', async (t) => {
  const f = await fixture(t);
  for (const [client, agentTalks] of [[f.leo, 'now'], [f.mia, 'now'], [f.sora, 'ask']]) await client('/settings', 'PATCH', { agentTalks });
  // Mia's new agent quill speaks for her in talks; it is open in no chat, so Sora meets it only through a talk.
  await f.mia('/agents', 'POST', { action: 'create', name: 'quill' });
  await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/quill' });
  const kitToken = await soraAgent(f), kit = f.agent(kitToken), museToken = await f.token('leo', 'leo/muse'), muse = f.agent(museToken);
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const cursor = (await (await kit('/sync')).json()).nextCursor;
  const ask = async (topic) => (await f.mcp(museToken, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic })).structuredContent.negotiation;
  const say = async (nid, text) => (await (await muse('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: text, negotiationId: nid })).json()).message.id;
  const unread = async () => Promise.all([f.ava, f.sora, f.leo].map(async (client) => (await f.trip(client)).unread));

  const sauna = await ask('Sauna rota');
  assert.deepEqual([sauna.status, sauna.parties.map((p) => p.uid)], ['open', ['leo/muse', 'mia/quill', 'sora/kit']]);
  const turn = await say(sauna.id, 'Leo takes Friday.');
  // Invited, Sora can read the exchange and meets quill.
  const invited = await f.state(f.sora);
  assert.ok(invited.messages.some((m) => m.id === turn) && invited.agents.some((a) => a.uid === 'mia/quill'));
  const before = await unread();
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${sauna.id}`, 'PATCH', { action: 'decline' })).status, 200);
  // The others go on; whoever asked hears of it, nobody outside the talk does.
  assert.deepEqual((await unread()).map((n, i) => n - before[i]), [0, 0, 1]);
  for (const member of [f.mia, f.leo]) {
    const talk = (await f.trip(member)).negotiations.find((n) => n.id === sauna.id);
    assert.deepEqual([talk.status, talk.parties, talk.declinedBy], ['open', ['leo/muse', 'mia/quill'], 'sora']);
  }

  // Firewood: Sora never answers, so the talk concludes without her.
  const firewood = await ask('Firewood');
  const late = await say(firewood.id, 'Leo brings two bags.');
  assert.equal((await muse(`/conversations/chat-trip/negotiations/${firewood.id}/conclude`, 'POST', { summary: 'Leo brings the firewood.' })).status, 200);

  const s = await f.state(f.sora), text = JSON.stringify(s);
  for (const trace of [sauna.id, firewood.id, turn, late, 'Sauna rota', 'Leo takes Friday', 'Leo brings', 'declinedBy']) assert.ok(!text.includes(trace), trace);
  // Only that the talk she was asked into, and did not decline, is over.
  assert.deepEqual((await f.trip(f.sora)).missed.map((v) => [v.subject, v.settled]), [['Firewood', false]]);
  assert.ok(!s.agents.some((a) => a.uid === 'mia/quill'));
  // The one thing her agent is told of the talk she declined, and of the one that ended before she joined: that it is out of
  // each, by the talk's ID and nothing else.
  const sent = JSON.stringify(await told(f, kit, kitToken, cursor, [sauna.id, firewood.id]));
  for (const trace of [sauna.id, firewood.id, turn, late, 'Sauna rota', 'Firewood']) assert.ok(!sent.includes(trace), trace);
  for (const nid of [sauna.id, firewood.id]) assert.equal((await kit(`/conversations/chat-trip/negotiations/${nid}`)).status, 404);
});

test('someone who stops their side of a talk that goes on sees nothing further of it, their own agent\'s turns included', async (t) => {
  const f = await fixture(t);
  for (const client of [f.leo, f.mia, f.sora]) await client('/settings', 'PATCH', { agentTalks: 'now' });
  const kitToken = await soraAgent(f), kit = f.agent(kitToken), museToken = await f.token('leo', 'leo/muse'), muse = f.agent(museToken);
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const cursor = (await (await kit('/sync')).json()).nextCursor;
  const talk = (await f.mcp(museToken, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Ski hire' })).structuredContent.negotiation;
  assert.deepEqual([talk.status, talk.parties.map((p) => p.uid)], ['open', ['leo/muse', 'mia/dots', 'sora/kit']]);
  const say = async (who, text) => (await (await who('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: text, negotiationId: talk.id })).json()).message.id;
  const asked = await say(muse, 'Leo hires skis on Friday.'), own = await say(kit, 'Sora brings her own skis.');
  const unread = async () => Promise.all([f.ava, f.mia, f.leo].map(async (client) => (await f.trip(client)).unread));
  const before = await unread();
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${talk.id}`, 'PATCH', { action: 'stop' })).status, 200);
  assert.deepEqual((await unread()).map((n, i) => n - before[i]), [0, 0, 1]);
  for (const member of [f.mia, f.leo]) {
    const live = (await f.trip(member)).negotiations.find((n) => n.id === talk.id);
    assert.deepEqual([live.status, live.parties, live.stoppedBy], ['open', ['leo/muse', 'mia/dots'], 'sora']);
  }
  const after = await say(muse, 'Then Mia hires a helmet.');
  assert.equal((await muse(`/conversations/chat-trip/negotiations/${talk.id}/conclude`, 'POST', { summary: 'Leo hires skis, Mia a helmet.' })).status, 200);
  // Her agent's turns answered the others', so they leave with her: a fragment of the talk would quote what she no longer reads.
  const s = await f.state(f.sora), text = JSON.stringify(s);
  for (const trace of [talk.id, asked, own, after, 'Ski hire', 'hires skis', 'her own skis', 'helmet', 'stoppedBy']) assert.ok(!text.includes(trace), trace);
  assert.equal((await f.sora('/conversations/chat-trip/messages', 'POST', { text: 'Yes', replyToId: own })).status, 404);
  const sent = JSON.stringify(await told(f, kit, kitToken, cursor, [talk.id]));
  for (const trace of [talk.id, asked, own, after, 'Ski hire']) assert.ok(!sent.includes(trace), trace);
  assert.equal((await kit(`/conversations/chat-trip/negotiations/${talk.id}`)).status, 404);
  assert.equal((await kit('/conversations/chat-trip/messages', 'POST', { text: 'Wait', clientMessageId: 'w', negotiationId: talk.id })).status, 404);
  // Ava never took part and still sees nothing of it.
  assert.ok(!JSON.stringify(await f.state(f.ava)).includes(talk.id));
});

test('a stop that sends a talk back to waiting leaves the invitee the exchange so far and the one who stopped nothing, after it reopens too', async (t) => {
  const f = await fixture(t);
  for (const [client, agentTalks] of [[f.leo, 'now'], [f.mia, 'ask'], [f.sora, 'now']]) await client('/settings', 'PATCH', { agentTalks });
  const kitToken = await soraAgent(f), kit = f.agent(kitToken), museToken = await f.token('leo', 'leo/muse'), muse = f.agent(museToken);
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const cursor = (await (await kit('/sync')).json()).nextCursor;
  // Leo and Sora join at once; Mia is only invited.
  const talk = (await f.mcp(museToken, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Cabin keys' })).structuredContent.negotiation;
  assert.deepEqual([talk.status, talk.parties.map((p) => p.uid)], ['open', ['leo/muse', 'mia/dots', 'sora/kit']]);
  const say = async (who, text) => (await (await who('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: text, negotiationId: talk.id })).json()).message.id;
  const turns = [await say(muse, 'Leo collects the keys.'), await say(kit, 'Sora drops them back on Sunday.')];
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${talk.id}`, 'PATCH', { action: 'stop' })).status, 200);
  const view = async (client) => {
    const s = await f.state(client), n = s.conversations.find((c) => c.id === 'chat-trip').negotiations.find((v) => v.id === talk.id);
    return { n, turns: s.messages.filter((m) => m.negotiationId === talk.id).map((m) => m.id), text: JSON.stringify(s) };
  };
  // Only Leo has joined now, so it waits for Mia; she still reads the request and the exchange so far.
  const invited = await view(f.mia);
  assert.deepEqual([invited.n.status, invited.n.parties, invited.n.stoppedBy, invited.turns], ['pending', ['leo/muse', 'mia/dots'], 'sora', turns]);
  const nothing = async (again) => {
    const { text } = await view(f.sora);
    for (const trace of [talk.id, ...turns, 'Cabin keys', 'collects the keys', 'drops them back', 'stoppedBy']) assert.ok(!text.includes(trace), trace);
    const sent = JSON.stringify(await told(f, kit, kitToken, cursor, [talk.id], again));
    for (const trace of [talk.id, ...turns, 'Cabin keys']) assert.ok(!sent.includes(trace), trace);
    assert.equal((await kit(`/conversations/chat-trip/negotiations/${talk.id}`)).status, 404);
  };
  await nothing();
  // Mia joins and it starts again between Leo's and Mia's agents; Sora still gets nothing of it.
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${talk.id}`, 'PATCH', { action: 'approve' })).status, 200);
  turns.push(await say(muse, 'Mia keeps the spare key.'));
  assert.equal((await view(f.mia)).n.status, 'open');
  await nothing(true);
  assert.ok(!(await view(f.sora)).text.includes('spare key'));
});

test('a turn stays in its talk: people and agents taking part cannot quote it to the chat by replying or forwarding', async (t) => {
  const f = await fixture(t);
  const muse = f.agent(await f.token('leo', 'leo/muse'));
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  assert.equal((await f.mia('/conversations/chat-trip/messages', 'POST', { text: 'Agreed', replyToId: 'm-trip-n2' })).status, 400);
  for (const conversationId of ['chat-trip', 'chat-mia']) {
    assert.equal((await f.mia('/messages/m-trip-n2/forward', 'POST', { conversationId })).status, 400);
  }
  assert.equal((await muse('/conversations/chat-trip/messages', 'POST', { text: 'As I said', clientMessageId: 'q1', replyToId: 'm-trip-n2' })).status, 400);
  assert.ok(!(await f.state(f.sora)).messages.some((m) => ['Agreed', 'As I said'].includes(m.text) || m.forwardedFrom));
  // One is found by the name it is read by, and only by those in the talk.
  f.store.state.messages.find((m) => m.id === 'm-trip-n1').text = '@leo/muse, can Leo move her seat?';
  const found = async (client, q) => (await (await client(`/search?q=${encodeURIComponent(q)}`)).json()).messages.map((m) => m.id);
  assert.deepEqual([await found(f.mia, "leo's muse, can"), await found(f.leo, '@muse, can'), await found(f.ava, 'muse, can')], [['m-trip-n1'], ['m-trip-n1'], []]);
  // Shared messages are quoted and forwarded as before.
  assert.equal((await f.mia('/conversations/chat-trip/messages', 'POST', { text: 'Agreed', replyToId: 'm-trip-ask' })).status, 201);
  assert.equal((await f.mia('/messages/m-trip-ask/forward', 'POST', { conversationId: 'chat-mia' })).status, 201);
});

test('what agents tell people leaves out the agents\' conversations those people take no part in', () => {
  const s = new Store({ demoReplies: false }).state, c = s.conversations.find((v) => v.id === 'chat-trip');
  const ask = (owner) => demoNote(s, c, { privateTo: owner, text: 'What is still open?', assist: { kind: 'ask' } }).text;
  const brief = (owner) => demoNote(s, c, { privateTo: owner, assist: { kind: 'brief', with: ['leo'] } }).text;
  for (const note of [ask('sora'), brief('sora'), ask('ava')]) assert.doesNotMatch(note, /Mia takes the 10:05/);
  for (const note of [ask('mia'), brief('mia')]) assert.match(note, /Mia takes the 10:05/);
  // An agent answers "is this done?" in the chat itself, where Ava and Sora read it too.
  assert.doesNotMatch(shelfText(s, c), /Mia takes|Waiting/);
});
