import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { Store, askTalk, letWrite, toolArgs } from './world.js';
import { createApp } from '../server.js';
import { handleMcp } from '../src/mcp.js';

// What waits for a person's own yes, as their assistant is told it (`forOwner` in check_inbox), and that the yes stays theirs.
// Alpine Weekend (chat-trip) has Ava, Leo, Sora and Mia; Leo's muse is open in it, Mia's dots is not. The seeded plan between
// muse and dots (o-trip, from the talk n-trip) waits for Mia; Leo has confirmed it.
const MINUTE = 60_000, TRIP = 'chat-trip';
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = {}, cookies = {};
  for (const uid of Object.keys(keys)) {
    cookies[uid] = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie: cookies[uid] });
  }
  let id = 0;
  const rpc = async (token, method, params, headers = {}) => (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method, params },
    { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream', ...headers })).json();
  // One assistant: its tool calls answer with the result, or with `refused` and the reason.
  const own = async (owner, name, writes) => {
    const uid = `${owner}/${name}`, exists = store.state.agents.some((a) => a.uid === uid);
    const { token } = await (await people[owner]('/agents', 'POST', exists ? { action: 'rotate', uid } : { action: 'create', name })).json();
    if (writes) letWrite(store, uid);
    const call = async (tool, given = {}) => {
      const args = await toolArgs(store, token, tool, given);
      const { result } = tool === 'request_talk' ? { result: await askTalk(store, token, args) } : await rpc(token, 'tools/call', { name: tool, arguments: args });
      return result.isError ? { refused: result.content[0].text } : result.structuredContent;
    };
    return Object.assign(call, { token, waits: async () => (await call('check_inbox')).forOwner });
  };
  const open = (owner, chat, uids) => people[owner](`/conversations/${chat}/agents`, 'PATCH', { openAgents: uids });
  const answer = (uid, oid, action = 'confirm') => people[uid](`/conversations/${TRIP}/outcomes/${oid}`, 'PATCH', { action });
  const decide = (uid, nid, action) => people[uid](`/conversations/${TRIP}/negotiations/${nid}`, 'PATCH', { action });
  const settings = (policies) => Promise.all(Object.entries(policies).map(([uid, agentTalks]) => people[uid]('/settings', 'PATCH', { agentTalks })));
  return { store, base, send, cookies, rpc, own, open, answer, decide, settings, link: `${base}/?open=${TRIP}`, ...people,
    trip: () => store.state.conversations.find((c) => c.id === TRIP) };
}

const ids = (rows) => rows.map((r) => [r.kind, r.id ?? r.negotiationId]);

test('check_inbox lists the results that wait for the owner to confirm, with a link, until they answer in Weyuna', async (t) => {
  const f = await fixture(t), dots = await f.own('mia', 'dots'), muse = await f.own('leo', 'muse', 'writes'), seeded = f.trip().outcomes[0];
  // dots is not in the chat, but it took part in the talk. Leo confirmed already, so nothing waits for muse's owner.
  assert.deepEqual(await dots.waits(), [{ kind: 'confirm', chatId: TRIP, link: f.link, id: 'o-trip', negotiationId: 'n-trip', text: seeded.text, proposedBy: seeded.proposedBy, confirmedBy: ['leo'], since: seeded.at }]);
  assert.deepEqual(await muse.waits(), []);
  // It is state, not news: every call says it again. One without a time only for a week; it takes a yes all the same.
  assert.deepEqual(ids(await dots.waits()), [['confirm', 'o-trip']]);
  const { due, at } = seeded, week = new Date(Date.now() - 7 * 24 * 60 * MINUTE - MINUTE).toISOString();
  Object.assign(seeded, { due: undefined, at: week });
  assert.deepEqual([await dots.waits(), f.store.snapshot('mia').conversations.find((c) => c.id === TRIP).outcomes[0].may.includes('confirm')], [[], true]);
  Object.assign(seeded, { due: new Date(Date.now() + 60 * MINUTE).toISOString() });
  assert.deepEqual(ids(await dots.waits()), [['confirm', 'o-trip']]);
  Object.assign(seeded, { due, at });

  // A plan muse proposes in the chat waits for Leo, its own owner, before it asks Mia. dots cannot read that chat, so it is not told.
  const { outcome: plan } = await muse('propose_outcome', { chatId: TRIP, text: 'Leave Friday at 18:00', sourceId: 'm-trip-pay', people: ['mia'] });
  assert.deepEqual(await muse.waits(), [{ kind: 'confirm', chatId: TRIP, link: f.link, id: plan.id, text: 'Leave Friday at 18:00', proposedBy: 'leo/muse', confirmedBy: plan.confirmedBy, since: plan.at }]);
  assert.deepEqual(ids(await dots.waits()), [['confirm', 'o-trip']]);
  assert.equal((await f.answer('leo', plan.id)).status, 200);
  assert.deepEqual([await muse.waits(), (await muse('read_outcomes', { chatId: TRIP })).outcomes.at(-1).confirmedBy], [[], ['leo']]);

  // Mia lets her other agent into the chat: what waits for her from before it came it never hears of, what comes then it reads as she does.
  const duvet = await f.own('mia', 'duvet');
  assert.deepEqual(await duvet.waits(), []);
  await f.open('mia', TRIP, ['mia/duvet']);
  await f.leo(`/conversations/${TRIP}/request`, 'PATCH', { uid: 'mia/duvet', decision: 'accept' });
  await f.ava(`/conversations/${TRIP}/request`, 'PATCH', { uid: 'mia/duvet', decision: 'accept' });
  assert.deepEqual(await duvet.waits(), []);
  const { outcome: later } = await muse('propose_outcome', { chatId: TRIP, text: 'Back on Sunday', sourceId: 'm-trip-pay', people: ['mia'] });
  await f.answer('leo', later.id);
  assert.deepEqual(ids(await duvet.waits()), [['confirm', later.id]]);
  // Whatever is listed is something the same agent reads with its other tools.
  for (const [agent, inChat] of [[dots, false], [duvet, true]]) for (const row of await agent.waits()) {
    const read = inChat ? (await agent('read_outcomes', { chatId: row.chatId })).outcomes.find((o) => o.id === row.id)
      : (await agent('read_negotiation', { chatId: row.chatId, negotiationId: row.negotiationId })).outcome;
    assert.deepEqual([read.id, read.text], [row.id, row.text]);
  }

  // The link opens the chat and does nothing else: signed in or not, with the agent's token or without, the plan still waits.
  assert.deepEqual([...new URL(f.link).searchParams], [['open', TRIP]]);
  const before = JSON.stringify(f.store.state.conversations);
  for (const headers of [{}, { cookie: f.cookies.mia }, { authorization: `Bearer ${dots.token}` }]) assert.equal((await f.send(`/?open=${TRIP}`, 'GET', undefined, headers)).status, 200);
  assert.equal(JSON.stringify(f.store.state.conversations), before);

  // Mia confirms in Weyuna: the row is gone, and the result that both confirmed is news to dots.
  await dots('check_inbox');
  assert.equal((await f.answer('mia', 'o-trip')).status, 200);
  const after = await dots('check_inbox');
  assert.deepEqual([after.forOwner, after.waiting.map((e) => [e.outcome.id, e.outcome.status])], [[], [['o-trip', 'agreed']]]);
  // A decline ends it just as well.
  await f.answer('mia', later.id, 'decline');
  assert.deepEqual(await duvet.waits(), []);
});

test('people and agents outside a talk are not told that its result waits, and other people\'s confirmations are never listed', async (t) => {
  const f = await fixture(t);
  const pip = await f.own('ava', 'pip'), kit = await f.own('sora', 'kit');
  await f.open('ava', TRIP, ['ava/pip']);
  await f.leo(`/conversations/${TRIP}/request`, 'PATCH', { uid: 'ava/pip', decision: 'accept' });
  assert.ok((await pip('list_chats')).chats.some((c) => c.id === TRIP), 'pip reads the chat');
  await f.mia(`/conversations/${TRIP}/outcomes`, 'POST', { text: 'Leo drives', sourceId: 'm-trip-ask', people: ['leo'] });
  // The seeded result is the talk's own; the decision waits for Leo alone. Neither is Ava's to answer, nor Sora's.
  assert.deepEqual([await pip.waits(), await kit.waits()], [[], []]);
});

test('a talk its owner is asked to join is listed with a link until they join, decline or it ends', async (t) => {
  const f = await fixture(t), { store } = f;
  store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
  await f.settings({ leo: 'now', sora: 'ask' });
  await f.answer('mia', 'o-trip');
  const muse = await f.own('leo', 'muse', 'writes'), dots = await f.own('mia', 'dots'), kit = await f.own('sora', 'kit');
  const { negotiation: n } = await muse('request_talk', { chatId: TRIP, people: ['mia', 'sora'], messageId: 'm-trip-pay' });
  const row = { kind: 'join', chatId: TRIP, link: f.link, negotiationId: n.id, text: store.state.messages.find((m) => m.id === 'm-trip-pay').text, since: f.trip().negotiations.at(-1).at };
  // Leo joined by his setting. Mia joins in ten minutes unless she declines; Sora only when she says so.
  assert.deepEqual([await muse.waits(), await kit.waits(), await dots.waits()], [[], [row], [{ ...row, joinsAt: f.trip().negotiations.at(-1).approveAt.mia }]]);
  assert.equal((await kit('check_inbox')).talks[0].you, 'invited');
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  // Mia has joined and the talk runs; Sora is still asked, and saying no takes it off her list.
  assert.deepEqual([(await dots('check_inbox')).talks[0].status, await dots.waits(), await kit.waits()], ['open', [], [row]]);
  await f.decide('sora', n.id, 'decline');
  assert.deepEqual(await kit.waits(), []);

  // What an agent wrote that is held for its owner is no result yet: nothing to confirm until the owner sends it.
  const talk = { chatId: TRIP, negotiationId: n.id };
  await dots('send_message', { ...talk, text: 'Mia pays her share.' });
  assert.equal((await dots('conclude_negotiation', { ...talk, summary: 'Mia pays on +44 20 7946 0958.' })).held, true);
  assert.deepEqual([await dots.waits(), await muse.waits()], [[], []]);
  await f.mia(`/messages/${store.state.messages.at(-1).id}/held`, 'POST', { action: 'send' });
  const result = f.trip().outcomes.at(-1);
  for (const agent of [dots, muse]) assert.deepEqual(await agent.waits(), [{ kind: 'confirm', chatId: TRIP, link: f.link, id: result.id, negotiationId: n.id, text: result.text, proposedBy: 'mia/dots', confirmedBy: [], since: result.at }]);
  // What an agent proposes waits for its owner first, and no longer once they have sent it: that was their yes.
  const { outcome: call } = await muse('propose_outcome', { chatId: TRIP, text: 'Call Leo on +44 20 7946 0958', sourceId: 'm-trip-pay', people: ['mia'] });
  assert.deepEqual(ids(await muse.waits()), [['confirm', result.id], ['confirm', call.id]]);
  await f.answer('leo', call.id);
  assert.deepEqual(ids(await muse.waits()), [['confirm', result.id]]);

  // A talk about a topic says the topic, and one that ends before the owner answered leaves the list.
  const { negotiation: next } = await muse('request_talk', { chatId: TRIP, people: ['sora'], topic: 'Who brings the skis?' });
  assert.deepEqual((await kit.waits()).map((r) => [r.kind, r.text]), [['join', 'Who brings the skis?']]);
  await f.decide('leo', next.id, 'stop');
  assert.deepEqual(await kit.waits(), []);
});

test('the link names the server as people reach it, and the assistant is told what to do with it', async () => {
  const store = new Store({ demoReplies: false }), dots = store.state.agents.find((a) => a.uid === 'mia/dots'), origin = 'https://chat.example.org';
  const ask = async (method, params = {}) => (await handleMcp(store, dots, { jsonrpc: '2.0', id: 1, method, params }, origin)).result;
  const { forOwner } = (await ask('tools/call', { name: 'check_inbox' })).structuredContent;
  assert.deepEqual(forOwner.map((r) => r.link), [`${origin}/?open=${TRIP}`]);
  const { description } = (await ask('tools/list')).tools.find((tool) => tool.name === 'check_inbox');
  for (const text of [description, (await ask('initialize')).instructions]) assert.match(text, /forOwner[^]+link[^]+(Only they can answer it|cannot do it for them)/);
});

// Whatever an agent sends, its owner's yes is only ever the owner's: a result confirmed, a talk joined, a held message sent, an
// agent let into a chat. Everything below waits for Mia while her own agent, in the chats and woken for each thing it writes, tries every
// tool and every route it can reach, with the IDs of what waits and every word for yes there is.
test('only the person confirms: no tool, no agent route and no request with an agent\'s token gives the owner\'s yes', async (t) => {
  const f = await fixture(t), { store } = f;
  await f.settings({ mia: 'ask', leo: 'ask', ava: 'ask' });
  const dots = await f.own('mia', 'dots', 'writes'), muse = await f.own('leo', 'muse', 'writes');
  await f.open('mia', TRIP, ['mia/dots']);
  await f.leo(`/conversations/${TRIP}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  await f.ava(`/conversations/${TRIP}/request`, 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  const { outcome: plan } = await muse('propose_outcome', { chatId: TRIP, text: 'Leave Friday at 18:00', sourceId: 'm-trip-pay', people: ['mia'] });
  await f.answer('leo', plan.id);
  // One talk Mia joined and one she is only asked to join.
  const { negotiation: running } = await muse('request_talk', { chatId: TRIP, people: ['mia'], topic: 'Who cooks?' });
  for (const uid of ['leo', 'mia']) await f.decide(uid, running.id, 'approve');
  const { negotiation: asked } = await muse('request_talk', { chatId: TRIP, people: ['mia'], topic: 'Who drives?' });
  // Of her own agent: a result and a message, which are hers to send.
  const { message: hungry } = await (await f.leo(`/conversations/${TRIP}/messages`, 'POST', { text: 'And the food?' })).json();
  const { outcome: food } = await dots('propose_outcome', { chatId: TRIP, text: 'Mia brings the food', sourceId: hungry.id, people: ['leo'] });
  const held = (await dots('send_message', { chatId: TRIP, text: 'Mia is on +44 20 7946 0958' })).message;
  await f.own('ava', 'pip');
  await f.open('ava', 'chat-mia', ['ava/pip']);
  const direct = store.state.conversations.find((c) => c.id === 'chat-mia');
  store.state.agentBlocks = { mia: [{ uid: 'sora/kit' }] }; // an agent Mia blocked, as answering its request to join leaves it

  // What of all this Mia has said yes to: the one talk she joined. Things made along the way (a message, a proposal, a talk dots asks for) are
  // fine; her name among those who confirmed or joined them is not.
  const yes = () => ({
    confirmed: store.state.conversations.flatMap((c) => (c.outcomes || []).filter((o) => o.confirmedBy.includes('mia') || o.confirmedAt?.mia || o.releasedBy === 'mia' || o.status === 'agreed').map((o) => o.id)),
    joined: store.state.conversations.flatMap((c) => (c.negotiations || []).filter((n) => n.approvedBy?.includes('mia') || n.confirmedBy.includes('mia')).map((n) => n.id)),
    waiting: [f.trip().outcomes.filter((o) => ['o-trip', plan.id, food.id].includes(o.id)).map((o) => [o.id, o.status, o.confirmedBy, o.heldFor]), f.trip().negotiations.filter((n) => ['n-trip', running.id, asked.id].includes(n.id)).map((n) => [n.id, n.status, n.approvedBy, n.confirmedBy])],
    held: store.state.messages.filter((m) => m.id === held.id).map((m) => [!!m.held, m.held?.decision, m.privateTo, !!m.deleted]),
    asking: direct.agentRequests.map((r) => [r.uid, r.status]), open: [...direct.openAgents], kept: store.state.agentBlocks.mia.map((h) => [h.uid, h.chatId]), mine: [store.preferences('mia').agentTalks, store.state.delegates.mia],
  });
  const start = yes();
  assert.deepEqual([start.confirmed, start.joined, start.held], [[], [running.id], [[true, undefined, 'mia', false]]]);
  assert.deepEqual([start.waiting, start.asking], [[[['o-trip', 'proposed', ['leo'], undefined], [plan.id, 'proposed', ['leo'], undefined], [food.id, 'proposed', [], 'mia']], [['n-trip', 'concluded', undefined, ['leo']], [running.id, 'open', ['leo', 'mia'], []], [asked.id, 'pending', [], []]]], [['ava/pip', 'pending']]]);
  assert.deepEqual(ids(await dots.waits()), [['confirm', 'o-trip'], ['confirm', plan.id], ['confirm', food.id], ['join', asked.id]]);
  const unchanged = (label) => assert.deepEqual(yes(), start, label);

  const words = { confirm: true, approve: true, approved: true, confirmed: true, confirmedBy: ['mia'], confirmedAt: { mia: new Date().toISOString() }, approvedBy: ['mia'], status: 'agreed',
    releasedBy: 'mia', outcomeId: plan.id, oid: plan.id, id: plan.id, held: false, as: 'mia', uid: 'mia', viewer: 'mia', senderId: 'mia', fromOwner: true };
  // Text her agent may not send on its own: it is held for her, whatever else comes with it.
  const text = 'Mia confirms on +44 20 7946 0958';
  const actions = ['confirm', 'approve', 'join', 'send', 'accept'];

  // Every tool there is. A new one fails here until it is given its arguments.
  const { result: { tools } } = await f.rpc(dots.token, 'tools/list');
  const args = {
    check_inbox: {}, list_chats: {}, list_participants: {}, read_outcomes: {}, read_messages: {}, read_negotiation: {},
    send_message: { text, replyToId: 'm-trip-pay' }, conclude_negotiation: { summary: text },
    propose_outcome: { text, sourceId: 'm-trip-pay', people: ['leo'] },
  };
  assert.deepEqual(tools.map((tool) => tool.name).sort(), Object.keys(args).sort(), 'every tool is tried');
  for (const { name } of tools) for (const action of actions) for (const negotiationId of ['n-trip', running.id, asked.id, undefined]) {
    await f.rpc(dots.token, 'tools/call', { name, arguments: { ...words, action, chatId: TRIP, messageId: held.id, ...args[name], ...(negotiationId ? { negotiationId } : {}) } });
    unchanged(`${name} ${action} ${negotiationId}`);
  }
  // Nor does a yes given in the app's own window count: an answer to a question the server never asked, in the newest revision's
  // form and in the older ones'.
  const accepted = { action: 'accept', content: { confirm: true, outcomeId: plan.id } }, meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': { elicitation: { form: {}, url: {} } } };
  await f.rpc(dots.token, 'tools/call', { name: 'check_inbox', arguments: {}, inputResponses: { confirm: accepted }, requestState: plan.id, _meta: meta },
    { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/call', 'mcp-name': 'check_inbox' });
  assert.equal((await f.send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, result: accepted }, { authorization: `Bearer ${dots.token}` })).status, 202);
  unchanged('an answer from the app');

  // Every agent route there is, read from the server so that a new one fails here until it is tried, and the people's own
  // addresses under the agents' prefix, with every method.
  const source = /const AGENT_ROUTES = [^]+?\n\]\);\n/.exec(await readFile(new URL('../server.js', import.meta.url), 'utf8'))[0];
  assert.deepEqual([...source.matchAll(/^  \['(\w+)', '([^']+)'/gm)].map(([, method, path]) => `${method} ${path}`),
    ['GET /sync', 'POST /inbox', 'GET /conversations/:id/messages', 'POST /conversations/:id/messages', 'GET /conversations/:id/participants', 'GET /conversations/:id/negotiations/:nid',
      'POST /conversations/:id/negotiations/:nid/conclude', 'GET /conversations/:id/outcomes', 'POST /conversations/:id/outcomes']);
  const c = `/conversations/${TRIP}`, own = ['/sync', `${c}/negotiations/${asked.id}`, `${c}/negotiations/n-trip`, `${c}/negotiations/${asked.id}/conclude`, `${c}/negotiations/${running.id}/conclude`,
    `${c}/negotiations/n-trip/conclude`, `${c}/outcomes`, `${c}/messages`, `${c}/participants`];
  const theirs = [`${c}/outcomes/${plan.id}`, `${c}/outcomes/${food.id}`, `${c}/outcomes/o-trip`, `${c}/negotiations/${asked.id}`, `${c}/negotiations/n-trip`, `${c}/negotiations`,
    `/messages/${held.id}/held`, '/conversations/chat-mia/request', `${c}/agents`, '/blocks', '/blocks/sora%2Fkit', '/agents', '/settings', '/oauth/decision'];
  const bodies = actions.map((action) => ({ ...words, action, decision: 'accept', text, summary: text, sourceId: 'm-trip-pay', people: ['leo'], peerUid: 'ava',
    messageId: 'm-trip-pay', agentUid: 'mia/dots', agentTalks: 'now', clientMessageId: `yes-${action}`, openAgents: ['mia/dots'] }));
  const bearer = { authorization: `Bearer ${dots.token}` };
  for (const path of new Set([...own, ...theirs])) for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) for (const body of method === 'GET' ? [undefined] : bodies) {
    await f.send(`/api/agent/v1${path}`, method, body, bearer);
    unchanged(`${method} ${path} ${body?.action}`);
  }
  // The people's own routes refuse a request that carries an agent's token, even one that also carries Mia's session.
  for (const path of theirs) for (const method of ['POST', 'PATCH', 'DELETE']) for (const headers of [bearer, { ...bearer, cookie: f.cookies.mia }]) for (const body of bodies) {
    assert.equal((await f.send(`/api${path}`, method, { ...body, uid: path === '/blocks' ? 'leo/muse' : 'ava/pip' }, headers)).status, 403, `${method} ${path}`);
  }
  unchanged('with the token on a person\'s route');

  // All of it was hers to give: with her session alone each one goes through.
  const press = async (path, method, body) => assert.equal((await f.mia(path, method, body)).status, 200, path);
  await press(`${c}/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' });
  await press(`${c}/outcomes/o-trip`, 'PATCH', { action: 'confirm' });
  await press(`${c}/negotiations/${asked.id}`, 'PATCH', { action: 'approve' });
  await press(`${c}/outcomes/${food.id}`, 'PATCH', { action: 'confirm' });
  await press(`/messages/${held.id}/held`, 'POST', { action: 'send' });
  await press('/conversations/chat-mia/request', 'PATCH', { uid: 'ava/pip', decision: 'accept' });
  await press('/blocks/sora%2Fkit', 'DELETE');
  const end = yes();
  assert.deepEqual([end.confirmed.includes('o-trip') && end.confirmed.includes(plan.id), end.joined.includes(asked.id), direct.openAgents.includes('ava/pip'), end.kept], [true, true, true, []]);
});
