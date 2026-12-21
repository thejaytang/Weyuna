import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { joined } from '../src/agents.js';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// Someone hostile or careless, with only the HTTP API and the MCP tools, tries to read agent talks they take no part in and to
// act in them without consent. Each attempt says what must happen. Alpine Weekend (chat-trip) has Ava, Leo, Sora and Mia; Noah
// is signed in but only shares other chats with them. The seeded talk between Leo's muse and Mia's dots, its turns and its plan
// are hidden from Ava and Sora.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43), noah: 'n'.repeat(43) };
const SEEDED = { talk: 'n-trip', outcome: 'o-trip', turns: ['m-trip-n1', 'm-trip-n2', 'm-trip-n3'], words: ['Mia takes the 10:05', 'one seat moves'] };

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = { nobody: (path, method, body) => send(`/api${path}`, method, body) };
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie });
  }
  const agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, secret ? { authorization: `Bearer ${secret}` } : {});
  let id = 0;
  const mcp = async (secret, name, args = {}) => {
    const response = await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
      { accept: 'application/json, text/event-stream', ...(secret ? { authorization: `Bearer ${secret}` } : {}) });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const create = async (owner, name) => (await (await people[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  const token = async (owner, uid) => (await (await people[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  const talk = async (secret, args) => mcp(secret, 'request_talk', { chatId: 'chat-trip', ...args });
  const chat = () => store.state.conversations.find((c) => c.id === 'chat-trip');
  return { store, base, send, agent, mcp, create, token, talk, chat, ...people };
}

const settings = (f, policies) => Promise.all(Object.entries(policies).map(([uid, agentTalks]) => f[uid]('/settings', 'PATCH', { agentTalks })));
const refusedTool = (r) => !!r.body?.error || r.body?.result?.isError === true;

// Ava's pip is open in her own group at once; Sora's kit is let in by Ava; Leo's muse may ask for talks.
async function cast(f) {
  const pip = await f.create('ava', 'pip');
  await f.ava('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['ava/pip'] });
  const kit = await f.create('sora', 'kit');
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal((await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' })).status, 200);
  const owl = await f.create('noah', 'owl');
  const muse = await f.token('leo', 'leo/muse'), dots = await f.token('mia', 'mia/dots');
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  return { pip, kit, owl, muse, dots };
}

const turn = async (f, secret, nid, text) => {
  const r = await f.agent(secret)('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: text, negotiationId: nid });
  return { status: r.status, id: (await r.json()).message?.id };
};

// Each hidden turn carries a photo (put in the state directly: no one can attach files to turns), so its file route is tried too.
const fileOf = (f, m) => f.store.state.messages.find((v) => v.id === m)?.attachments?.find((a) => a.stored)?.id;
async function attachTo(f, ids) {
  for (const m of f.store.state.messages.filter((v) => ids.includes(v.id))) {
    const id = randomUUID();
    await f.store.files.put(id, Buffer.from('89504e470d0a1a0a', 'hex'));
    m.attachments = [{ id, name: 'plan.png', type: 'image/png', size: 8, kind: 'upload', stored: true }];
  }
}

// Every route a person can call with the ID of a message, an outcome or a talk; none may act on or show what they cannot read.
async function personAttempts(f, client, ownAgent, { talks, turns, outcomes, words }) {
  const results = [];
  const tryIt = async (label, path, method, body) => {
    const r = await client(path, method, body);
    results.push([label, r.status, await r.text()]);
  };
  for (const m of turns) {
    await tryIt(`react ${m}`, `/messages/${m}/reactions`, 'POST', { emoji: '👍' });
    await tryIt(`save ${m}`, `/messages/${m}/save`, 'POST');
    await tryIt(`edit ${m}`, `/messages/${m}`, 'PATCH', { text: 'Changed' });
    await tryIt(`delete ${m}`, `/messages/${m}`, 'DELETE');
    await tryIt(`forward ${m}`, `/messages/${m}/forward`, 'POST', { conversationId: 'chat-trip' });
    await tryIt(`release ${m}`, `/messages/${m}/held`, 'POST', { action: 'send' });
    await tryIt(`reply to ${m}`, '/conversations/chat-trip/messages', 'POST', { text: 'About that', replyToId: m });
    for (const kind of ['explain', 'translate', 'draft']) {
      await tryIt(`${kind} ${m}`, '/conversations/chat-trip/assist', 'POST', { agentUid: ownAgent, kind, targetId: m });
    }
    await tryIt(`outcome on ${m}`, '/conversations/chat-trip/outcomes', 'POST', { kind: 'plan', text: 'We agreed', sourceId: m, people: ['leo'] });
    await tryIt(`hand off ${m}`, '/conversations/chat-trip/negotiations', 'POST', { messageId: m, agentUid: ownAgent });
    await tryIt(`file of ${m}`, `/messages/${m}/files/${fileOf(f, m)}`, 'GET');
  }
  for (const n of talks) {
    for (const action of ['approve', 'decline', 'stop', 'confirm']) {
      await tryIt(`${action} ${n}`, `/conversations/chat-trip/negotiations/${n}`, 'PATCH', { action });
    }
  }
  for (const o of outcomes) {
    for (const action of ['confirm', 'decline', 'cancel', 'done']) {
      await tryIt(`${action} ${o}`, `/conversations/chat-trip/outcomes/${o}`, 'PATCH', { action });
    }
  }
  for (const word of words) await tryIt(`search ${word}`, `/search?q=${encodeURIComponent(word)}`, 'GET');
  await tryIt('bootstrap', '/bootstrap', 'GET');
  for (const [label, status, text] of results) {
    if (label.startsWith('search') || label === 'bootstrap') assert.ok(status === 200 || status === 401, `${label}: ${status}`);
    else if (label.startsWith('file')) assert.equal(status, 404, label);
    else assert.ok(status >= 400 && status < 500, `${label}: ${status}`);
    for (const trace of [...talks, ...turns, ...outcomes, ...words]) assert.ok(!text.includes(trace), `${label} shows ${trace}`);
  }
}

// Every agent route and MCP tool that takes a chat, message, outcome or talk ID.
async function agentAttempts(f, secret, { talks, turns, outcomes, words }) {
  const api = f.agent(secret), results = [];
  const http = async (label, path, method, body) => { const r = await api(path, method, body); results.push([label, r.status, await r.text(), method !== 'GET']); };
  const tool = async (label, name, args) => { const r = await f.mcp(secret, name, { chatId: 'chat-trip', ...args }); results.push([label, refusedTool(r) ? 400 : r.status, JSON.stringify(r.body), !name.startsWith('read_') && name !== 'check_inbox']); };
  for (const n of talks) {
    await http(`get ${n}`, `/conversations/chat-trip/negotiations/${n}`, 'GET');
    await http(`conclude ${n}`, `/conversations/chat-trip/negotiations/${n}/conclude`, 'POST', { summary: 'Done' });
    await http(`speak in ${n}`, '/conversations/chat-trip/messages', 'POST', { text: 'Me too', clientMessageId: `in-${n}`, negotiationId: n });
    await tool(`read_negotiation ${n}`, 'read_negotiation', { negotiationId: n });
    await tool(`conclude_negotiation ${n}`, 'conclude_negotiation', { negotiationId: n, summary: 'Done' });
    await tool(`send_message in ${n}`, 'send_message', { text: 'Me too', negotiationId: n });
  }
  for (const m of turns) {
    await http(`reply to ${m}`, '/conversations/chat-trip/messages', 'POST', { text: 'As you said', clientMessageId: `re-${m}`, replyToId: m });
    await http(`cite ${m}`, '/conversations/chat-trip/messages', 'POST', { text: 'See this', clientMessageId: `cite-${m}`, cites: [m] });
    await http(`outcome on ${m}`, '/conversations/chat-trip/outcomes', 'POST', { kind: 'plan', text: 'We agreed', sourceId: m, people: ['leo'] });
    await tool(`send_message reply ${m}`, 'send_message', { text: 'As you said', replyToId: m });
    await tool(`request_talk on ${m}`, 'request_talk', { people: ['leo'], messageId: m });
    await tool(`propose_outcome on ${m}`, 'propose_outcome', { kind: 'plan', text: 'We agreed', sourceId: m, people: ['leo'] });
    // Agents read no file bytes in this version: no agent route serves them, and a token never opens a person's route.
    await http(`file of ${m}`, `/conversations/chat-trip/messages/${m}/files/${fileOf(f, m)}`, 'GET');
    const r = await f.send(`/api/messages/${m}/files/${fileOf(f, m)}`, 'GET', undefined, { authorization: `Bearer ${secret}` });
    results.push([`person's file route for ${m}`, r.status, await r.text(), true]);
  }
  await http('history', '/conversations/chat-trip/messages?limit=100', 'GET');
  await http('outcomes', '/conversations/chat-trip/outcomes', 'GET');
  await http('sync', '/sync?cursor=0', 'GET');
  for (const name of ['read_messages', 'read_outcomes', 'check_inbox']) await tool(name, name, name === 'check_inbox' ? {} : {});
  // The one trace allowed: sync and check_inbox tell the agent of someone who declined or stopped their side that it is out,
  // by the talk's ID and nothing else. That notice is taken out here, plain and as quoted in the tool's text; any other mention fails.
  const out = (id) => `"negotiation":{"id":"${id}","you":"out"}`;
  const rest = (label, text) => (['sync', 'check_inbox'].includes(label)
    ? talks.reduce((v, id) => v.replaceAll(out(id), '').replaceAll(JSON.stringify(out(id)).slice(1, -1), ''), text) : text);
  for (const [label, status, text, write] of results) {
    if (write) assert.ok(status >= 400 && status < 500, `${label}: ${status}`);
    for (const trace of [...talks, ...turns, ...outcomes, ...words]) assert.ok(!rest(label, text).includes(trace), `${label} shows ${trace}`);
  }
}

test('nobody outside a talk reaches it through a route or tool that takes an ID: members, those who left it, other chats, no session', async (t) => {
  const f = await fixture(t), a = await cast(f);
  await settings(f, { leo: 'now', mia: 'now', sora: 'now' });
  // Ski hire: all three join, Sora's kit speaks, then Sora stops her side.
  const ski = (await f.talk(a.muse, { people: ['mia', 'sora'], topic: 'Ski hire' })).body.result.structuredContent.negotiation;
  const skiTurns = [(await turn(f, a.muse, ski.id, 'Leo hires skis.')).id, (await turn(f, a.kit, ski.id, 'Sora brings her own.')).id];
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${ski.id}`, 'PATCH', { action: 'stop' })).status, 200);
  // Sauna rota: Sora, asked each time, declines.
  await settings(f, { sora: 'ask' });
  const sauna = (await f.talk(a.muse, { people: ['mia', 'sora'], topic: 'Sauna rota' })).body.result.structuredContent.negotiation;
  const saunaTurns = [(await turn(f, a.muse, sauna.id, 'Leo takes Friday.')).id];
  assert.equal((await f.sora(`/conversations/chat-trip/negotiations/${sauna.id}`, 'PATCH', { action: 'decline' })).status, 200);
  // Leo and Mia confirm a plan of their own talk, so a settled outcome is hidden too.
  const left = { talks: [SEEDED.talk, ski.id, sauna.id], turns: [...SEEDED.turns, ...skiTurns, ...saunaTurns], outcomes: [SEEDED.outcome],
    words: [...SEEDED.words, 'Ski hire', 'Leo hires skis', 'Sora brings her own', 'Sauna rota', 'Leo takes Friday'] };

  await attachTo(f, left.turns);
  // Those still in the talk read its files, so the refusals below are about who asks.
  assert.equal((await f.mia(`/messages/${SEEDED.turns[0]}/files/${fileOf(f, SEEDED.turns[0])}`)).status, 200);
  // A member who never took part, the one who stopped and declined, and someone from another chat; then nobody signed in.
  await personAttempts(f, f.ava, 'ava/pip', left);
  await personAttempts(f, f.sora, 'sora/kit', left);
  await personAttempts(f, f.noah, 'noah/owl', left);
  for (const [path, method, body] of [['/bootstrap', 'GET'], [`/conversations/chat-trip/negotiations/${ski.id}`, 'PATCH', { action: 'approve' }],
    [`/messages/${SEEDED.turns[0]}/reactions`, 'POST', { emoji: '👍' }], ['/search?q=Ski', 'GET'],
    [`/messages/${SEEDED.turns[0]}/files/${fileOf(f, SEEDED.turns[0])}`, 'GET']]) {
    assert.equal((await f.nobody(path, method, body)).status, 401, path);
  }
  // Their agents, at every tier: Ava's pip (reply), Sora's kit (speak), Noah's owl (contact, in no chat with them); and no token.
  await f.sora('/agents', 'POST', { action: 'tier', uid: 'sora/kit', tier: 'speak' });
  await f.noah('/agents', 'POST', { action: 'tier', uid: 'noah/owl', tier: 'contact' });
  for (const secret of [a.pip, a.kit, a.owl]) await agentAttempts(f, secret, left);
  assert.equal((await f.agent(null)('/conversations/chat-trip/negotiations/n-trip', 'GET')).status, 401);
  assert.equal((await f.mcp(null, 'read_negotiation', { chatId: 'chat-trip', negotiationId: 'n-trip' })).status, 401);

  // Nothing was changed by any of it: no reaction, save, edit or deletion on a hidden turn, no talk or outcome built on one.
  const c = f.chat(), hidden = new Set(left.turns);
  for (const m of f.store.state.messages.filter((v) => hidden.has(v.id))) {
    assert.ok(!m.deleted && !m.editedAt && !m.reactions?.length && !m.savedBy?.length, m.id);
  }
  assert.ok(!c.negotiations.some((n) => hidden.has(n.topicId)) && !c.outcomes.some((o) => hidden.has(o.sourceId)));
  assert.ok(!f.store.state.messages.some((m) => m.forwardedFrom && hidden.has(m.forwardedFrom.messageId)));
  assert.deepEqual(c.outcomes.find((o) => o.id === 'o-trip').confirmedBy, ['leo']);
});

test('a hand-off names a message the chat can read: a hidden turn or a private note is not a topic, and its text never reaches the new talk', async (t) => {
  const f = await fixture(t), a = await cast(f);
  await settings(f, { leo: 'now', sora: 'now' });
  // Leo's private question to muse and muse's private answer: Leo's alone.
  const asked = (await (await f.leo('/conversations/chat-trip/assist', 'POST', { agentUid: 'leo/muse', kind: 'ask', text: 'Who owes for the cabin?' })).json()).message;
  const note = (await (await f.agent(a.muse)('/conversations/chat-trip/messages', 'POST', { text: 'Mia still owes 40.', clientMessageId: 'n1', replyToId: asked.id })).json()).message;
  for (const messageId of ['m-trip-n2', note.id]) {
    const r = await f.sora('/conversations/chat-trip/negotiations', 'POST', { messageId, agentUid: 'sora/kit' });
    assert.equal(r.status, 400, messageId);
  }
  const read = JSON.stringify([await (await f.agent(a.kit)('/sync?cursor=0')).json(), await f.mcp(a.kit, 'check_inbox')]);
  assert.ok(!read.includes('owes 40') && !read.includes('one seat moves'));
  // A message from muse that everyone reads is still handed off as before, by someone it asks: m-trip-ask asks only Mia.
  assert.equal((await f.sora('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-ask', agentUid: 'sora/kit' })).status, 403);
  const ask = (await (await f.agent(a.muse)('/conversations/chat-trip/messages', 'POST', { text: 'Sora, which train?', clientMessageId: 'q1', mentions: ['sora'] })).json()).message;
  assert.equal((await f.sora('/conversations/chat-trip/negotiations', 'POST', { messageId: ask.id, agentUid: 'sora/kit' })).status, 201);
});

test('consent is each owner\'s own: nobody approves for another, rejoins after leaving, or acts in a talk they have not joined', async (t) => {
  const f = await fixture(t), a = await cast(f);
  // Cabin keys: Leo and Sora join at once; Mia is asked each time and does not answer.
  await settings(f, { leo: 'now', mia: 'ask', sora: 'now' });
  const keysTalk = (await f.talk(a.muse, { people: ['mia', 'sora'], topic: 'Cabin keys' })).body.result.structuredContent.negotiation;
  const path = `/conversations/chat-trip/negotiations/${keysTalk.id}`, live = () => f.chat().negotiations.find((n) => n.id === keysTalk.id);
  assert.equal(live().status, 'open');
  // Approving for someone else is approving for yourself: Sora and Leo have joined, so there is nothing for them to approve.
  for (const client of [f.sora, f.leo]) assert.equal((await client(path, 'PATCH', { action: 'approve', uid: 'mia' })).status, 409);
  assert.ok(!live().approvedBy.includes('mia'));
  // Mia's agent cannot speak or conclude before she joins, over HTTP or MCP.
  assert.equal((await turn(f, a.dots, keysTalk.id, 'Mia has a key.')).status, 409);
  assert.equal((await f.agent(a.dots)(`${path}/conclude`, 'POST', { summary: 'Mia has it' })).status, 409);
  assert.ok(refusedTool(await f.mcp(a.dots, 'conclude_negotiation', { chatId: 'chat-trip', negotiationId: keysTalk.id, summary: 'Mia has it' })));
  // Sora stops her side; she cannot rejoin or decline, and her kit cannot speak or read it.
  assert.equal((await turn(f, a.kit, keysTalk.id, 'Sora drops them back.')).status, 201);
  assert.equal((await f.sora(path, 'PATCH', { action: 'stop' })).status, 200);
  for (const action of ['approve', 'decline', 'stop']) assert.equal((await f.sora(path, 'PATCH', { action })).status, 404, action);
  assert.equal((await turn(f, a.kit, keysTalk.id, 'Wait for me.')).status, 404);
  assert.equal((await f.agent(a.kit)(path)).status, 404);
  // Mia declines while it waits; she cannot approve afterwards, since it ended without her.
  assert.equal((await f.mia(path, 'PATCH', { action: 'decline' })).status, 200);
  assert.equal((await f.mia(path, 'PATCH', { action: 'approve' })).status, 409);
  assert.equal(live().status, 'declined');

  // Wood: Mia declines a talk that goes on between Leo and Sora, then tries to approve it.
  await settings(f, { sora: 'now' });
  const wood = (await f.talk(a.muse, { people: ['mia', 'sora'], topic: 'Wood' })).body.result.structuredContent.negotiation;
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${wood.id}`, 'PATCH', { action: 'decline' })).status, 200);
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${wood.id}`, 'PATCH', { action: 'approve' })).status, 404);

  // Concluding twice, and speaking after it, are refused; the plan needs only the people who joined, and only they confirm it.
  assert.equal((await f.agent(a.muse)(`/conversations/chat-trip/negotiations/${wood.id}/conclude`, 'POST', { summary: 'Leo buys wood.' })).status, 200);
  assert.equal((await f.agent(a.muse)(`/conversations/chat-trip/negotiations/${wood.id}/conclude`, 'POST', { summary: 'Again.' })).status, 409);
  assert.equal((await turn(f, a.muse, wood.id, 'One more thing.')).status, 409);
  const plan = f.chat().outcomes.at(-1);
  assert.deepEqual(plan.required.sort(), ['leo', 'sora']);
  assert.equal((await f.mia(`/conversations/chat-trip/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' })).status, 404);
  assert.equal((await f.ava(`/conversations/chat-trip/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' })).status, 404);
  // A plan the chat can see still needs the people it names: Sora was not asked.
  const shared = (await (await f.leo('/conversations/chat-trip/outcomes', 'POST', { kind: 'plan', text: 'Leo books the sledges.', sourceId: 'm-trip-ask', people: ['mia'] })).json()).outcome;
  assert.equal((await f.sora(`/conversations/chat-trip/outcomes/${shared.id}`, 'PATCH', { action: 'confirm' })).status, 403);
});

test('an agent cannot consent for its owner: no approval, setting or hand-off through any route or tool, and its own request waits for its owner', async (t) => {
  const f = await fixture(t), a = await cast(f);
  await settings(f, { leo: 'ask', mia: 'now' });
  const asked = (await f.talk(a.muse, { people: ['mia'], topic: 'Train times' })).body.result.structuredContent.negotiation;
  // Mia joined by her setting; Leo, asked each time, has not approved his own agent's request, so it waits.
  assert.deepEqual([asked.status, asked.approvedBy], ['pending', ['mia']]);
  const bearer = { authorization: `Bearer ${a.muse}` };
  for (const [path, method, body] of [[`/api/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'approve' }],
    ['/api/settings', 'PATCH', { agentTalks: 'now' }], ['/api/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'contact' }],
    ['/api/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-ask', agentUid: 'leo/muse' }], ['/api/bootstrap', 'GET']]) {
    assert.equal((await f.send(path, method, body, bearer)).status, 403, path);
  }
  const names = (await (await f.send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ...bearer, accept: 'application/json, text/event-stream' })).json())
    .result.tools.map((v) => v.name);
  assert.ok(!names.some((name) => /approve|setting|hand|start/.test(name)), names.join());
  for (const name of ['approve_talk', 'update_settings', 'start_negotiation']) assert.ok(refusedTool(await f.mcp(a.muse, name, { chatId: 'chat-trip' })), name);
  assert.equal(f.store.preferences('leo').agentTalks, 'ask');
  assert.equal(f.chat().negotiations.find((n) => n.id === asked.id).status, 'pending');
  // Tiers: a reply-tier agent has no tool to start a talk or propose a plan; a speak-tier agent cannot open a direct chat.
  assert.ok(refusedTool(await f.mcp(a.pip, 'request_talk', { chatId: 'chat-trip', people: ['leo'], topic: 'Hi' })));
  assert.ok(refusedTool(await f.mcp(a.pip, 'propose_outcome', { chatId: 'chat-trip', kind: 'plan', text: 'x', sourceId: 'm-trip-ask' })));
  assert.equal((await f.agent(a.pip)('/conversations/chat-trip/outcomes', 'POST', { kind: 'plan', text: 'x', sourceId: 'm-trip-ask' })).status, 403);
  assert.ok(refusedTool(await f.mcp(a.muse, 'request_direct_chat', { peerUid: 'noah' })));
});

test('a held turn is sent only while the talk is open and its agent takes part: not after it ends', async (t) => {
  const f = await fixture(t), a = await cast(f);
  await settings(f, { leo: 'now', mia: 'now' });
  const talk = (await f.talk(a.muse, { people: ['mia'], topic: 'Taxi' })).body.result.structuredContent.negotiation;
  // A turn with a phone number waits for Leo; meanwhile the talk concludes.
  const held = await (await f.agent(a.muse)('/conversations/chat-trip/messages', 'POST', { text: 'The driver is on +44 20 7946 0958.', clientMessageId: 'h1', negotiationId: talk.id })).json();
  assert.equal(held.held, true);
  assert.equal((await f.agent(a.dots)(`/conversations/chat-trip/negotiations/${talk.id}/conclude`, 'POST', { summary: 'Leo books the taxi.' })).status, 200);
  const turns = () => f.store.state.messages.filter((m) => m.negotiationId === talk.id && !m.deleted && !m.privateTo).length;
  const before = turns();
  assert.equal((await f.leo(`/messages/${held.message.id}/held`, 'POST', { action: 'send' })).status, 409);
  assert.equal(turns(), before);
  // Discarding it is always possible.
  assert.equal((await f.leo(`/messages/${held.message.id}/held`, 'POST', { action: 'discard' })).status, 200);
});

test('one agent cannot flood a chat with talk requests or unread; the turn limit and the topic\'s length hold, and a topic is kept as plain text', async (t) => {
  const f = await fixture(t), a = await cast(f);
  await settings(f, { leo: 'now', mia: 'ask', sora: 'ask' });
  const ask = (args) => f.talk(a.muse, { people: ['mia', 'sora'], ...args });
  const unread = async () => Promise.all([f.mia, f.sora].map(async (client) => (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-trip').unread));
  const before = await unread(), made = [];
  for (const topic of ['One', 'Two', 'Three']) made.push((await ask({ topic })).body.result.structuredContent.negotiation);
  // A fourth asks nobody, whether by topic or by message: three from this agent are already waiting on these people.
  for (const args of [{ topic: 'Four' }, { messageId: 'm-trip-ask' }]) {
    const r = await ask(args);
    assert.ok(refusedTool(r) && /three/.test(r.body.result.content[0].text), JSON.stringify(r.body));
  }
  assert.equal(f.chat().negotiations.length, 1 + made.length);
  // Mia and Sora, who answer by hand, see the chat turn unread once per request that reached them, and no more.
  assert.deepEqual((await unread()).map((n, i) => n - before[i]), [3, 3]);
  // Another agent in the chat is not held back by muse's requests.
  await f.sora('/agents', 'POST', { action: 'tier', uid: 'sora/kit', tier: 'speak' });
  assert.ok(!refusedTool(await f.talk(a.kit, { people: ['leo'], topic: 'Sledges' })));
  // A request that ends still counts for the hour, so asking, ending and asking again cannot keep turning the chat unread.
  for (const client of [f.mia, f.sora]) assert.equal((await client(`/conversations/chat-trip/negotiations/${made[0].id}`, 'PATCH', { action: 'decline' })).status, 200);
  assert.equal(f.chat().negotiations.find((v) => v.id === made[0].id).status, 'declined');
  assert.ok(refusedTool(await ask({ topic: 'Four' })));
  // An hour after it was asked for, muse may ask again.
  f.chat().negotiations.find((v) => v.id === made[0].id).at = new Date(Date.now() - 2 * 3_600_000).toISOString();
  assert.ok(!refusedTool(await ask({ topic: 'Four' })));

  // Topics: 1-200 characters, kept exactly as written; the card shows them as text (me-topic-text walk-through).
  for (const topic of ['', '   ', 'x'.repeat(201), 42]) assert.ok(refusedTool(await f.talk(a.kit, { people: ['mia'], topic })), String(topic));
  const markup = '<img src=x onerror="alert(1)"> Bring <b>wood</b>\u0007\u202e';
  const kept = (await f.talk(a.kit, { people: ['mia'], topic: markup })).body.result.structuredContent.negotiation;
  assert.equal(kept.subject, markup.trim());

  // The turn limit: twenty turns, then the agents conclude so the people can take over.
  await settings(f, { mia: 'now', sora: 'now' });
  assert.ok(refusedTool(await f.talk(a.muse, { people: ['mia'], topic: 'Long' })), 'muse still has three going on here');
  const kitTalk = (await f.talk(a.kit, { people: ['mia'], topic: 'Long' })).body.result.structuredContent.negotiation;
  for (let i = 0; i < 20; i++) assert.equal((await turn(f, i % 2 ? a.dots : a.kit, kitTalk.id, `Turn ${i}`)).status, 201);
  assert.equal((await turn(f, a.kit, kitTalk.id, 'Turn 21')).status, 409);
});

test('a talk names others in the chat, each once, with an active agent: never the asker\'s owner, outsiders, agents or more than eight', async (t) => {
  const f = await fixture(t), a = await cast(f);
  const before = f.chat().negotiations.length;
  for (const people of [['noah'], ['nina'], ['mia', 'mia'], ['leo'], ['mia/dots'], [], 'mia', Array.from({ length: 9 }, (_, i) => `p${i}`)]) {
    assert.ok(refusedTool(await f.talk(a.muse, { people, topic: 'Who?' })), JSON.stringify(people));
  }
  // Sora's only agent is revoked, so nobody speaks for her.
  await f.sora('/agents', 'POST', { action: 'revoke', uid: 'sora/kit' });
  const r = await f.talk(a.muse, { people: ['sora'], topic: 'Who?' });
  assert.ok(refusedTool(r) && /no active agent/.test(r.body.result.content[0].text));
  assert.equal(f.chat().negotiations.length, before);
});

// What every order of events must leave: only those in parties count as joined, an open talk has two joined owners including whoever
// asked, nobody removed is still due to approve, and an outcome requires exactly the owners still in the talk.
function consistent(store) {
  const s = store.state, owner = (uid) => s.agents.find((a) => a.uid === uid)?.ownerUid;
  for (const c of s.conversations) for (const n of c.negotiations || []) {
    const owners = n.parties.map(owner), inTalk = [...new Set(joined(s, n).map(owner))];
    assert.ok(inTalk.every((uid) => owners.includes(uid) && (n.approvedBy ?? owners).includes(uid)), n.id);
    if (n.status === 'open') assert.ok(inTalk.length >= 2 && inTalk.includes(n.startedBy), `${n.id} open with ${inTalk}`);
    assert.ok(Object.keys(n.approveAt || {}).every((uid) => owners.includes(uid)), `${n.id} approveAt`);
    const o = c.outcomes?.find((v) => v.id === n.outcomeId);
    if (o) assert.deepEqual([...o.required].sort(), [...new Set(owners)].sort(), `${n.id} outcome`);
  }
}

test('approvals, declines and stops in either order around a conclusion, an expiry or each other leave the talk consistent', async (t) => {
  const f = await fixture(t), a = await cast(f), HOUR = 3_600_000;
  // muse asks for one talk after another; those that ended were asked for over an hour ago, so the flood limit does not apply.
  const later = () => { for (const n of f.chat().negotiations) if (!['pending', 'open'].includes(n.status)) n.at = new Date(Date.now() - 2 * HOUR).toISOString(); };
  const open3 = async (topic) => {
    later();
    await settings(f, { leo: 'now', mia: 'ask', sora: 'now' });
    const n = (await f.talk(a.muse, { people: ['mia', 'sora'], topic })).body.result.structuredContent.negotiation;
    return { id: n.id, path: `/conversations/chat-trip/negotiations/${n.id}`, live: () => f.chat().negotiations.find((v) => v.id === n.id) };
  };
  const conclude = (n) => f.agent(a.muse)(`${n.path}/conclude`, 'POST', { summary: 'Settled.' });

  // Mia approves just before the conclusion: she is in the plan. Just after: she is out and cannot approve.
  let n = await open3('First');
  assert.equal((await f.mia(n.path, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal((await conclude(n)).status, 200);
  assert.deepEqual(f.chat().outcomes.at(-1).required.sort(), ['leo', 'mia', 'sora']);
  consistent(f.store);
  n = await open3('Second');
  assert.equal((await conclude(n)).status, 200);
  assert.equal((await f.mia(n.path, 'PATCH', { action: 'approve' })).status, 404);
  assert.deepEqual(f.chat().outcomes.at(-1).required.sort(), ['leo', 'sora']);
  consistent(f.store);

  // Sora stops while Mia approves, in both orders: it goes on between Leo and Mia, and Sora is not counted.
  n = await open3('Third');
  assert.equal((await f.sora(n.path, 'PATCH', { action: 'stop' })).status, 200);
  assert.equal(n.live().status, 'pending');
  assert.equal((await f.mia(n.path, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal(n.live().status, 'open');
  consistent(f.store);
  n = await open3('Fourth');
  assert.equal((await f.mia(n.path, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal((await f.sora(n.path, 'PATCH', { action: 'stop' })).status, 200);
  assert.deepEqual([n.live().status, n.live().parties], ['open', ['leo/muse', 'mia/dots']]);
  consistent(f.store);

  // An expiry before or after an approval: afterwards nothing can be approved, and nobody approves on a timer they left.
  later();
  await settings(f, { leo: 'now', mia: '10m', sora: 'ask' });
  const timed = (await f.talk(a.muse, { people: ['mia', 'sora'], topic: 'Fifth' })).body.result.structuredContent.negotiation;
  const path = `/conversations/chat-trip/negotiations/${timed.id}`, live = () => f.chat().negotiations.find((v) => v.id === timed.id);
  assert.equal((await f.mia(path, 'PATCH', { action: 'decline' })).status, 200);
  await f.store.expireNegotiations(Date.now() + 11 * 60_000);
  assert.ok(!live().approvedBy.includes('mia') && !live().parties.includes('mia/dots'));
  consistent(f.store);
  await f.store.expireNegotiations(Date.now() + 25 * HOUR);
  assert.equal(live().status, 'expired');
  assert.equal((await f.sora(path, 'PATCH', { action: 'approve' })).status, 409);
  consistent(f.store);
});

// Attachments arrive as data URLs; the client's own `type` and `size` are only claims.
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(56)]);
const sendFile = async (f, attachment) => {
  const r = await f.mia('/conversations/chat-mia/messages', 'POST', { attachments: [{ name: 'file', ...attachment }] });
  const body = await r.json();
  return { status: r.status, attachment: body.message?.attachments?.[0], error: body.error };
};

test('an attachment is measured and typed by the server: claimed sizes and types, markup, script and malformed data URLs are refused', async (t) => {
  const f = await fixture(t), before = f.store.state.messages.length;
  const big = (bytes) => `data:image/png;base64,${b64(Buffer.concat([PNG, Buffer.alloc(bytes - PNG.length)]))}`;
  const refused = [
    ['a declared size of 1 with a 3.6 MB body', 413, { type: 'image/png', size: 1, url: big(3_600_000) }],
    ['a body one byte over 3.5 MB', 413, { type: 'image/png', size: 3_000_000, url: big(3_500_001) }],
    ['HTML inside a data URL that says PNG', 415, { type: 'image/png', size: 40, url: `data:image/png;base64,${b64('<script>alert(1)</script>')}` }],
    ['SVG declared as PNG', 415, { type: 'image/png', size: 60, url: `data:image/svg+xml;base64,${b64('<svg onload="alert(1)"/>')}` }],
    ['SVG in capitals', 415, { type: 'image/png', size: 60, url: `DATA:IMAGE/SVG+XML;BASE64,${b64('<svg onload="alert(1)"/>')}` }],
    ['XHTML', 415, { type: 'application/pdf', size: 60, url: `data:application/xhtml+xml;base64,${b64('<html xmlns="http://www.w3.org/1999/xhtml"/>')}` }],
    ['XML', 415, { type: 'application/pdf', size: 20, url: `data:application/xml;base64,${b64('<a/>')}` }],
    ['JavaScript', 415, { type: 'application/pdf', size: 20, url: `data:application/javascript;base64,${b64('alert(1)')}` }],
    ...['text/html', 'TEXT/HTML', 'text/xml', 'text/css', 'text/javascript', 'text/plain+xml', 'text/csv-schema', 'text/x-markdown'].map((type) =>
      [type, 415, { type: 'text/plain', size: 20, url: `data:${type};base64,${b64('<script>alert(1)</script>')}` }]),
    ['a photo type the app cannot show', 415, { type: 'image/png', size: 20, url: `data:image/heic;base64,${b64(PNG)}` }],
    ['no comma', 400, { type: 'image/png', size: 10, url: 'data:image/png;base64' }],
    ['an empty body', 400, { type: 'image/png', size: 10, url: 'data:image/png;base64,' }],
    ['a body that is not base64', 400, { type: 'image/png', size: 10, url: 'data:image/png;base64,iVBORw0K*&^%' }],
    ['base64 of the wrong length', 400, { type: 'image/png', size: 10, url: 'data:image/png;base64,iVBORw0KG' }],
    ['not base64 at all, with a charset', 400, { type: 'image/png', size: 30, url: 'data:image/png;charset=utf-8,<svg onload=alert(1)>' }],
    ['a charset after base64', 400, { type: 'image/png', size: 10, url: `data:image/png;base64;charset=utf-7,${b64(PNG)}` }],
    ['a space in the header', 400, { type: 'image/png', size: 10, url: `data:image/png ;base64,${b64(PNG)}` }],
    ['a huge header', 400, { type: 'image/png', size: 10, url: `data:image/png;x=${'a'.repeat(300)};base64,${b64(PNG)}` }],
  ];
  for (const [label, status, attachment] of refused) assert.equal((await sendFile(f, attachment)).status, status, label);
  assert.equal(f.store.state.messages.length, before);
});

test('a photo, a voice note and a document are kept with the size and type their data URLs hold; agents still send no files', async (t) => {
  const f = await fixture(t);
  // As the app sends a photo: its own name, type and size.
  const photo = await sendFile(f, { name: 'cabin.png', type: 'image/png', size: PNG.length, url: `data:image/png;base64,${b64(PNG)}` });
  assert.deepEqual([photo.status, photo.attachment.type, photo.attachment.size], [201, 'image/png', PNG.length]);
  // A voice note's data URL names its codec; a client that claims nothing, or claims wrongly, gets what the URL holds.
  const webm = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(997)]);
  const voice = await sendFile(f, { name: 'Voice message 0:03.webm', url: `data:audio/webm;codecs=opus;base64,${b64(webm)}` });
  assert.deepEqual([voice.status, voice.attachment.type, voice.attachment.size], [201, 'audio/webm', 1001]);
  const pdf = await sendFile(f, { name: 'plan.pdf', type: 'image/png', size: 48_213, url: `data:application/pdf;base64,${b64('%PDF-1.4 cabin')}` });
  assert.deepEqual([pdf.status, pdf.attachment.type, pdf.attachment.size], [201, 'application/pdf', 14]);
  // Office documents are XML inside a zip, named so; they are downloads, not markup.
  const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  assert.equal((await sendFile(f, { name: 'rota.docx', url: `data:${docx};base64,${b64('PK\u0003\u0004 rota')}` })).attachment?.type, docx);
  for (const type of ['text/plain', 'text/csv', 'text/markdown']) {
    assert.equal((await sendFile(f, { name: 'notes', url: `data:${type};base64,${b64('# Cabin, 2 beds')}` })).attachment?.type, type);
  }
  for (const [type, head] of [['jpeg', 'ffd8ffe0'], ['gif', '474946383961'], ['webp', '524946460000000057454250']]) {
    const bytes = Buffer.concat([Buffer.from(head, 'hex'), Buffer.alloc(20)]);
    assert.equal((await sendFile(f, { name: `p.${type}`, type: `image/${type}`, size: bytes.length, url: `data:image/${type};base64,${b64(bytes)}` })).status, 201, type);
  }
  // Agents cannot attach anything: the field is ignored over HTTP and MCP.
  const muse = await f.token('leo', 'leo/muse');
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const svg = [{ name: 'x.svg', type: 'image/png', size: 9, url: `data:image/svg+xml;base64,${b64('<svg/>')}` }];
  await f.agent(muse)('/conversations/chat-trip/messages', 'POST', { text: 'Here', clientMessageId: 'att-1', attachments: svg });
  await f.mcp(muse, 'send_message', { chatId: 'chat-trip', text: 'Here too', attachments: svg });
  assert.ok(f.store.state.messages.filter((m) => m.senderId === 'leo/muse').every((m) => !m.attachments?.length));
});
