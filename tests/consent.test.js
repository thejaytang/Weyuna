import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './world.js';
import { createApp } from '../server.js';
import { joined } from '../src/agents.js';

const MINUTE = 60_000;
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };

// Leo signs in here, so he is a real person: nobody approves for him.
async function fixture(t, store = new Store({ demoReplies: false }), demo = false) {
  const server = await createApp({ store, demo, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const human = async (uid) => {
    const cookie = (await call('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => call(`/api${path}`, method, body, { cookie });
  };
  const ava = await human('ava'), mia = await human('mia'), leo = await human('leo'), sora = await human('sora');
  const token = async (owner, uid, tier) => {
    const { token } = await (await owner('/agents', 'POST', { action: 'rotate', uid })).json();
    if (tier) await owner('/agents', 'POST', { action: 'tier', uid, tier });
    return token;
  };
  const agent = (t) => (path, method, body) => call(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${t}` });
  let id = 0;
  const mcp = async (t, name, args) => (await (await call('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { authorization: `Bearer ${t}`, accept: 'application/json, text/event-stream' })).json());
  const handOff = (body = {}) => mia('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-pay', agentUid: 'mia/dots', ...body });
  const talk = (nid) => store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.id === nid);
  const decide = (client, nid, action) => client(`/conversations/chat-trip/negotiations/${nid}`, 'PATCH', { action });
  // Leo's muse may speak in Alpine Weekend; ask() posts a new request from it.
  const ask = async (text, mentions) => {
    await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
    const muse = agent(await token(leo, 'leo/muse'));
    return (await (await muse('/conversations/chat-trip/messages', 'POST', { text, mentions, clientMessageId: text })).json()).message;
  };
  return { store, call, ava, mia, leo, sora, token, agent, mcp, handOff, talk, decide, ask };
}

test('each person sets when agent conversations start; whoever has not chosen answers themselves, and no timer runs', async (t) => {
  const { store, leo, handOff } = await fixture(t);
  delete store.state.preferences.leo;
  const settings = async () => (await (await leo('/bootstrap')).json()).settings;
  assert.equal((await settings()).agentTalks, 'ask');
  assert.deepEqual((await (await handOff()).json()).negotiation.approveAt, {});
  for (const agentTalks of ['later', '5m', null, true]) assert.equal((await leo('/settings', 'PATCH', { agentTalks })).status, 400);
  for (const agentTalks of ['ask', 'now', '10m']) {
    assert.equal((await (await leo('/settings', 'PATCH', { agentTalks })).json()).settings.agentTalks, agentTalks);
  }
});

test('a hand-off is a request: it opens when the other owner approves, or 10 minutes later if they chose that, and the timer survives a restart', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-consent-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json');
  const store = new Store({ demoReplies: false, dataFile });
  const { mia, token, agent, handOff, talk } = await fixture(t, store);
  const started = await handOff();
  assert.equal(started.status, 201);
  const { negotiation: n } = await started.json();
  // Mia's tap is her approval; Leo has chosen the ten minutes, so his side starts that long after the request.
  assert.deepEqual([n.status, n.approvedBy, Object.keys(n.approveAt)], ['pending', ['mia'], ['leo']]);
  assert.ok(Math.abs(Date.parse(n.approveAt.leo) - Date.now() - 10 * MINUTE) < MINUTE);
  assert.equal((await handOff()).status, 409);
  const dots = agent(await token(mia, 'mia/dots'));
  const say = () => dots('/conversations/chat-trip/messages', 'POST', { text: 'Shared pot?', negotiationId: n.id, clientMessageId: `t${Math.random()}` });
  // An agent writing before the talk starts is told just that.
  for (const response of [await say(), await dots(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Shared pot.' })]) {
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /^This talk has not started yet/);
  }

  await store.expireNegotiations(Date.now() + 9 * MINUTE);
  assert.equal(talk(n.id).status, 'pending');
  // A restart keeps the due time: a fresh store reading the same file approves it when it is due.
  await store.writeQueue;
  const restarted = new Store({ demoReplies: false, dataFile });
  await restarted.init();
  await restarted.expireNegotiations(Date.now() + 11 * MINUTE);
  const reopened = restarted.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((v) => v.id === n.id);
  assert.deepEqual([reopened.status, reopened.approvedBy], ['open', ['mia', 'leo']]);
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  assert.equal(talk(n.id).status, 'open');
  assert.equal((await say()).status, 201);
});

test('"right away" opens at once; "ask me" waits for the owner, who approves or declines; others cannot decide', async (t) => {
  const { store, mia, leo, ava, token, agent, handOff, talk, decide } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const first = (await (await handOff()).json()).negotiation;
  assert.equal(first.status, 'open');
  await decide(mia, first.id, 'stop');

  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const asked = (await (await handOff()).json()).negotiation;
  assert.deepEqual([asked.status, asked.approveAt], ['pending', {}]);
  await store.expireNegotiations(Date.now() + 60 * MINUTE);
  assert.equal(talk(asked.id).status, 'pending');
  assert.equal((await decide(ava, asked.id, 'approve')).status, 404);
  assert.equal((await decide(mia, asked.id, 'approve')).status, 409);
  assert.equal((await decide(leo, asked.id, 'maybe')).status, 400);
  assert.equal((await decide(leo, asked.id, 'approve')).status, 200);
  assert.equal(talk(asked.id).status, 'open');
  assert.equal((await decide(leo, asked.id, 'approve')).status, 409);
  assert.equal((await decide(leo, asked.id, 'decline')).status, 409);
  await decide(leo, asked.id, 'stop');

  const declined = (await (await handOff()).json()).negotiation;
  assert.equal((await decide(leo, declined.id, 'decline')).status, 200);
  assert.deepEqual([talk(declined.id).status, talk(declined.id).declinedBy], ['declined', 'leo']);
  const dots = agent(await token(mia, 'mia/dots'));
  assert.equal((await dots('/conversations/chat-trip/messages', 'POST', { text: 'Hi', negotiationId: declined.id, clientMessageId: 'd' })).status, 409);
  // A declined request can be handed off again. It is Mia's fourth here, and three within the hour is her limit, so the first is
  // moved back to over an hour ago.
  talk(first.id).at = new Date(Date.now() - 61 * MINUTE).toISOString();
  assert.equal((await handOff()).status, 201);
});

test('a request nobody approved before its deadline comes back to the person who made it', async (t) => {
  const { store, leo, handOff, talk } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const { negotiation: n } = await (await handOff({ within: 1 })).json();
  await store.expireNegotiations(Date.now() + 2 * 60 * MINUTE);
  assert.equal(talk(n.id).status, 'expired');
  assert.ok(store.state.messages.some((m) => m.expired === n.id && m.privateTo === 'mia'));
});

test('the agent of whoever asked gives a talk back when nothing suits everyone; no other agent can', async (t) => {
  const { store, mia, leo, handOff, talk, token, mcp } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const { negotiation: n } = await (await handOff()).json();
  const dots = await token(mia, 'mia/dots'), muse = await token(leo, 'leo/muse');
  const end = (key, summary) => mcp(key, 'conclude_negotiation', { chatId: 'chat-trip', negotiationId: n.id, summary, settled: false });
  assert.match((await end(muse, 'Leo cannot.')).result.content[0].text, /Only the agent of whoever asked/);
  assert.equal(talk(n.id).status, 'open');
  const { negotiation, notice } = (await end(dots, 'Leo is free on Wednesday only, you on Thursday only.')).result.structuredContent;
  assert.equal(negotiation.status, 'unsettled');
  assert.match(notice, /your owner has your summary/);
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  assert.ok(!c.outcomes?.some((o) => o.negotiationId === n.id), 'nothing is proposed');
  const note = store.state.messages.findLast((m) => m.privateTo);
  assert.deepEqual([note.senderId, note.privateTo, note.replyToId, note.text], ['mia/dots', 'mia', 'm-trip-pay', 'Leo is free on Wednesday only, you on Thursday only.']);
  const seen = async (client) => JSON.stringify(await (await client('/bootstrap')).json());
  assert.ok((await seen(mia)).includes('you on Thursday only') && !(await seen(leo)).includes('you on Thursday only'), 'only Mia reads why');
  assert.match((await end(dots, 'Again.')).result.content[0].text, /has ended/);
  assert.equal((await handOff()).status, 201, 'and she may hand it off again');
});

test('the settled-talks guardrail counts talks that ran, not requests still waiting or declined', async (t) => {
  const { ava, leo, handOff, decide } = await fixture(t, new Store({ demoReplies: false }), true);
  const settled = async () => (await (await ava('/metrics')).json()).guardrails.negotiationsSettledPercent;
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const { negotiation: n } = await (await handOff()).json();
  assert.equal(await settled(), 100);
  await decide(leo, n.id, 'decline');
  assert.equal(await settled(), 100);
});

test('an agent that may speak requests a talk over MCP with people in its chat; it opens once two owners approve, and the others join later', async (t) => {
  const { store, ava, mia, leo, token, mcp, talk, decide } = await fixture(t);
  const muse = await token(leo, 'leo/muse', 'reply');
  const request = (args) => mcp(muse, 'request_talk', { chatId: 'chat-trip', ...args });
  assert.equal((await request({ people: ['mia'], topic: 'Train times' })).error.code, -32602);
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const refused = async (args) => (await request(args)).result.isError;
  assert.ok(await refused({ people: ['leo'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['nina'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['ava'], topic: 'Train times' }));
  assert.ok(await refused({ people: ['mia'], messageId: 'm-mia-1' }));
  assert.ok(await refused({ people: ['mia'] }));
  assert.ok(await refused({ people: [] }));
  assert.equal((await mcp(muse, 'request_talk', { chatId: 'chat-mia', people: ['mia'], topic: 'x' })).result.isError, true);

  // The requesting agent's owner decides too: Leo and Mia both keep the 10-minute default.
  const one = (await request({ people: ['mia'], topic: 'Who books the train?' })).result.structuredContent.negotiation;
  assert.deepEqual([one.status, one.parties.map((p) => p.uid), one.startedBy, one.subject, one.approvedBy, Object.keys(one.approveAt).sort()],
    ['pending', ['leo/muse', 'mia/dots'], 'leo', 'Who books the train?', [], ['leo', 'mia']]);
  assert.ok(!(await refused({ people: ['mia'], messageId: 'm-trip-pay' })));
  assert.ok(await refused({ people: ['mia'], messageId: 'm-trip-pay' }));

  await ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  await ava('/settings', 'PATCH', { agentTalks: 'now' });
  await mia('/settings', 'PATCH', { agentTalks: 'ask' });
  const three = (await request({ people: ['mia', 'ava'], topic: 'Cabin chores' })).result.structuredContent.negotiation;
  assert.deepEqual([three.status, three.parties.map((p) => p.uid), three.approvedBy.sort()], ['open', ['leo/muse', 'mia/dots', 'ava/pip'], ['ava', 'leo']]);
  assert.equal((await decide(mia, three.id, 'approve')).status, 200);
  assert.deepEqual([talk(three.id).status, talk(three.id).approvedBy.sort()], ['open', ['ava', 'leo', 'mia']]);
  assert.ok(store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.length >= 3);
});

test('a hand-off includes the agent of everyone the request asks; it opens once two have joined, and the others join when they approve', async (t) => {
  const { store, ava, mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  // Ava is asked too, but has no agent: she is left out and answers herself.
  const request = await ask('Who brings what to the cabin?', ['mia', 'sora', 'ava']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  // Mia and Leo have joined, so their agents start; Sora keeps the default and joins 10 minutes after the request.
  assert.deepEqual([n.parties, n.approvedBy.sort(), Object.keys(n.approveAt), n.status], [['leo/muse', 'mia/dots', 'sora/kit'], ['leo', 'mia'], ['sora'], 'open']);
  assert.equal((await decide(ava, n.id, 'approve')).status, 404);
  // Sora can name every agent in a talk she takes part in, even ones never let into the chat; Ava learns of none of them.
  const agents = async (client) => (await (await client('/bootstrap')).json()).agents.map((a) => a.uid);
  assert.ok((await agents(sora)).includes('mia/dots') && !(await agents(ava)).includes('sora/kit'));

  const dots = agent(await token(mia, 'mia/dots')), kit = agent(await token(sora, 'sora/kit'));
  const say = (a, text) => a('/conversations/chat-trip/messages', 'POST', { text, negotiationId: n.id, clientMessageId: text });
  assert.equal((await say(dots, 'Mia brings food. Leo?')).status, 201);
  // Sora sees the exchange so far, so she can decide whether to join; her kit waits until she has.
  const turns = async (client) => (await (await client('/bootstrap')).json()).messages.filter((m) => m.negotiationId === n.id).map((m) => m.text);
  assert.deepEqual(await turns(sora), ['Mia brings food. Leo?']);
  assert.equal((await say(kit, 'Sora brings drinks.')).status, 409);
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  assert.deepEqual([talk(n.id).status, talk(n.id).approvedBy.sort()], ['open', ['leo', 'mia', 'sora']]);
  assert.equal((await say(kit, 'Sora brings drinks.')).status, 201);

  await dots(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Mia brings food, Sora drinks, Leo firewood.' });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), o = c.outcomes.find((v) => v.id === talk(n.id).outcomeId);
  assert.deepEqual(o.required, ['leo', 'mia', 'sora']);
  const unread = () => ['leo', 'mia', 'sora'].map((uid) => store.chatPrefs(c, uid).unread);
  for (const client of [leo, mia]) await client(`/conversations/chat-trip/outcomes/${o.id}`, 'PATCH', { action: 'confirm' });
  assert.equal(o.status, 'proposed');
  const before = unread();
  await sora(`/conversations/chat-trip/outcomes/${o.id}`, 'PATCH', { action: 'confirm' });
  // Sora settled it; Leo and Mia confirmed earlier and moved on, so the chat turns unread for them.
  assert.deepEqual([o.status, unread()], ['agreed', [before[0] + 1, before[1] + 1, before[2]]]);
  // Their own view names the result until they read the chat; Sora, who settled it, and a chat read since have none.
  const news = async (client) => (await (await client('/bootstrap')).json()).conversations.find((v) => v.id === 'chat-trip').news;
  assert.deepEqual([await news(leo), await news(mia), await news(sora)], [o.id, o.id, undefined]);
  await leo('/conversations/chat-trip', 'PATCH', { read: true });
  assert.deepEqual([await news(leo), await news(mia)], [undefined, o.id]);
});

test('declining keeps only my agent out: the talk goes on with the others, and I see nothing more of it', async (t) => {
  const { mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  const kit = agent(await token(sora, 'sora/kit'));
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const request = await ask('Who drives on Saturday?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.equal(n.status, 'open');
  // Only those who joined can stop it.
  assert.equal((await decide(sora, n.id, 'stop')).status, 409);
  assert.equal((await decide(sora, n.id, 'decline')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).parties, talk(n.id).approveAt], ['open', ['leo/muse', 'mia/dots'], {}]);
  assert.ok(!JSON.stringify(await (await sora('/bootstrap')).json()).includes(n.id));
  assert.equal((await kit(`/conversations/chat-trip/negotiations/${n.id}`)).status, 404);
  assert.equal((await decide(sora, n.id, 'approve')).status, 404);
  // Those who joined do not decline; they stop the talk.
  assert.equal((await decide(leo, n.id, 'decline')).status, 409);
});

test('a request ends as declined only when fewer than two people could still take part', async (t) => {
  const { mia, leo, sora, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  for (const client of [leo, sora]) await client('/settings', 'PATCH', { agentTalks: 'ask' });
  const request = await ask('Who brings the board games?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.equal((await decide(leo, n.id, 'decline')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).parties], ['pending', ['mia/dots', 'sora/kit']]);
  assert.ok(!JSON.stringify(await (await leo('/bootstrap')).json()).includes(n.id));
  assert.equal((await decide(sora, n.id, 'decline')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).declinedBy], ['declined', 'sora']);
  for (const client of [mia, sora]) {
    const trip = (await (await client('/bootstrap')).json()).conversations.find((c) => c.id === 'chat-trip');
    assert.equal(trip.negotiations.find((v) => v.id === n.id).status, 'declined');
  }
});

test('concluding leaves out anyone still only invited: the result is for those who joined, and their invitation ends', async (t) => {
  const { store, mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const request = await ask('Who books the sauna?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  const dots = agent(await token(mia, 'mia/dots'));
  assert.equal((await dots(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Mia books the sauna.' })).status, 200);
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), o = c.outcomes.find((v) => v.id === talk(n.id).outcomeId);
  assert.deepEqual([o.required, talk(n.id).parties, talk(n.id).approveAt], [['leo', 'mia'], ['leo/muse', 'mia/dots'], {}]);
  // Sora never joined: she sees neither the talk nor its result, and her 10 minutes passing changes nothing.
  const seen = JSON.stringify(await (await sora('/bootstrap')).json());
  assert.ok(!seen.includes(n.id) && !seen.includes('Mia books the sauna.'));
  assert.equal((await decide(sora, n.id, 'approve')).status, 404);
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  assert.deepEqual(talk(n.id).approvedBy.sort(), ['leo', 'mia']);
});

test('a talk an agent asks for never runs without its owner: it waits for them, and their decline withdraws it', async (t) => {
  const { store, mia, leo, ava, token, mcp, talk, decide } = await fixture(t);
  const muse = await token(leo, 'leo/muse');
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  await ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  for (const client of [mia, ava]) await client('/settings', 'PATCH', { agentTalks: 'now' });
  const request = async (topic) => (await mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'ava'], topic })).result.structuredContent.negotiation;
  // Mia and Ava agreed at once, but Leo, whose agent asked, has not: it waits for him.
  const asked = await request('Cabin chores');
  assert.deepEqual([asked.status, asked.approvedBy.sort()], ['pending', ['ava', 'mia']]);
  assert.equal((await decide(leo, asked.id, 'approve')).status, 200);
  assert.equal(talk(asked.id).status, 'open');
  // Declining his own agent's request withdraws it, however many would still take part; nothing comes back to him.
  const again = await request('Sauna times');
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), before = store.chatPrefs(c, 'leo').unread;
  assert.equal((await decide(leo, again.id, 'decline')).status, 200);
  assert.deepEqual([talk(again.id).status, talk(again.id).declinedBy, store.chatPrefs(c, 'leo').unread], ['declined', 'leo', before]);
});

test('whoever asked for a talk hears of a decline as unread, whether the others go on or it ends; nobody else does', async (t) => {
  const { store, mia, leo, sora, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  for (const client of [leo, sora]) await client('/settings', 'PATCH', { agentTalks: 'ask' });
  const request = await ask('Who brings the sledges?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  const c = store.state.conversations.find((v) => v.id === 'chat-trip');
  const unread = () => ['mia', 'ava', 'leo', 'sora'].map((uid) => store.chatPrefs(c, uid).unread);
  const before = unread();
  await decide(leo, n.id, 'decline');
  // The talk goes on between Mia and Sora, and names who declined.
  assert.deepEqual([talk(n.id).status, talk(n.id).declinedBy, unread()], ['pending', 'leo', [before[0] + 1, before[1], before[2], before[3]]]);
  await decide(sora, n.id, 'decline');
  assert.deepEqual([talk(n.id).status, talk(n.id).declinedBy, unread()], ['declined', 'sora', [before[0] + 2, before[1], before[2], before[3]]]);
});

test('four people: two open it, a third joins by timer, the fourth declines, and the result needs exactly the three who joined', async (t) => {
  const { store, ava, mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
  for (const [client, name] of [[sora, 'kit'], [ava, 'pip']]) await client('/agents', 'POST', { action: 'create', name });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  await ava('/settings', 'PATCH', { agentTalks: 'ask' });
  const request = await ask('Who does what on Saturday?', ['mia', 'sora', 'ava']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.deepEqual([n.status, n.parties, n.approvedBy.sort(), Object.keys(n.approveAt)],
    ['open', ['leo/muse', 'mia/dots', 'sora/kit', 'ava/pip'], ['leo', 'mia'], ['sora']]);
  const [dots, kit, pip] = await Promise.all([[mia, 'mia/dots'], [sora, 'sora/kit'], [ava, 'ava/pip']].map(async ([owner, uid]) => agent(await token(owner, uid))));
  const say = (a, text) => a('/conversations/chat-trip/messages', 'POST', { text, negotiationId: n.id, clientMessageId: text });
  assert.equal((await say(dots, 'Mia cooks on Saturday.')).status, 201);
  assert.deepEqual([(await say(kit, 'Sora cleans.')).status, (await say(pip, 'Ava drives.')).status], [409, 409]);
  await store.expireNegotiations(Date.now() + 11 * MINUTE);
  assert.equal((await say(kit, 'Sora cleans.')).status, 201);
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), unread = store.chatPrefs(c, 'mia').unread;
  assert.equal((await decide(ava, n.id, 'decline')).status, 200);
  // The others go on in the order they were asked, the turns going round them; Mia, who handed it off, hears of the decline.
  assert.deepEqual([talk(n.id).status, joined(store.state, talk(n.id)), store.chatPrefs(c, 'mia').unread],
    ['open', ['leo/muse', 'mia/dots', 'sora/kit'], unread + 1]);
  assert.equal((await say(pip, 'Ava drives.')).status, 404);
  assert.equal((await kit(`/conversations/chat-trip/negotiations/${n.id}/conclude`, 'POST', { summary: 'Mia cooks, Sora cleans, Leo gets firewood.' })).status, 200);
  assert.deepEqual(c.outcomes.find((o) => o.id === talk(n.id).outcomeId).required, ['leo', 'mia', 'sora']);
  const seen = JSON.stringify(await (await ava('/bootstrap')).json());
  for (const trace of [n.id, 'Mia cooks on Saturday.', 'Sora cleans.', 'Leo gets firewood', 'sora/kit']) assert.ok(!seen.includes(trace), trace);
});

test('stopping a two-party talk ends it, as before; whoever handed it off hears of it as unread', async (t) => {
  const { store, mia, leo, handOff, talk, decide } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  const { negotiation: n } = await (await handOff()).json();
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), before = ['mia', 'leo'].map((uid) => store.chatPrefs(c, uid).unread);
  assert.equal((await decide(leo, n.id, 'stop')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).stoppedBy, talk(n.id).parties, ['mia', 'leo'].map((uid) => store.chatPrefs(c, uid).unread)],
    ['stopped', 'leo', ['leo/muse', 'mia/dots'], [before[0] + 1, before[1]]]);
});

test('in a talk of three, someone other than whoever asked who stops takes back only their own side; the others go on', async (t) => {
  const { store, mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  for (const client of [leo, sora]) await client('/settings', 'PATCH', { agentTalks: 'now' });
  const request = await ask('Who brings the sledges?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.deepEqual([n.status, n.approvedBy.sort()], ['open', ['leo', 'mia', 'sora']]);
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), unread = () => ['mia', 'leo'].map((uid) => store.chatPrefs(c, uid).unread);
  const before = unread();
  assert.equal((await decide(sora, n.id, 'stop')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).parties, talk(n.id).stoppedBy, unread()], ['open', ['leo/muse', 'mia/dots'], 'sora', [before[0] + 1, before[1]]]);
  // She is no longer among those who approved either, so that list still names exactly who has joined.
  assert.deepEqual(talk(n.id).approvedBy.sort(), ['leo', 'mia']);
  // Sora is out, the same as someone who declined: she sees nothing more of it, and her agent can no longer speak in it.
  assert.ok(!JSON.stringify(await (await sora('/bootstrap')).json()).includes(n.id));
  const say = async (owner, uid) => (await agent(await token(owner, uid))('/conversations/chat-trip/messages', 'POST', { text: 'Still here', negotiationId: n.id, clientMessageId: uid })).status;
  assert.deepEqual([await say(sora, 'sora/kit'), await say(mia, 'mia/dots')], [404, 201]);
});

test('whoever asked for a talk ends it for everyone when they stop, however many are still in it', async (t) => {
  const { ava, mia, leo, sora, ask, talk, decide } = await fixture(t);
  for (const [client, name] of [[sora, 'kit'], [ava, 'pip']]) await client('/agents', 'POST', { action: 'create', name });
  for (const client of [leo, sora, ava]) await client('/settings', 'PATCH', { agentTalks: 'now' });
  const request = await ask('Who cooks on Sunday?', ['mia', 'sora', 'ava']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.equal((await decide(ava, n.id, 'stop')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).parties], ['open', ['leo/muse', 'mia/dots', 'sora/kit']]);
  assert.equal((await decide(mia, n.id, 'stop')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).stoppedBy], ['stopped', 'mia']);
  for (const client of [leo, sora]) {
    const trip = (await (await client('/bootstrap')).json()).conversations.find((v) => v.id === 'chat-trip');
    assert.equal(trip.negotiations.find((v) => v.id === n.id).status, 'stopped');
  }
});

test('when someone stops and fewer than two have joined, the talk waits again for those still invited', async (t) => {
  const { mia, leo, sora, token, agent, ask, talk, decide } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  await leo('/settings', 'PATCH', { agentTalks: 'now' });
  await sora('/settings', 'PATCH', { agentTalks: 'ask' });
  const request = await ask('Who books the restaurant?', ['mia', 'sora']);
  const { negotiation: n } = await (await mia('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid: 'mia/dots' })).json();
  assert.equal(n.status, 'open');
  assert.equal((await decide(leo, n.id, 'stop')).status, 200);
  // Only Mia has joined, and Sora may still: it waits for her, as any request does.
  assert.deepEqual([talk(n.id).status, talk(n.id).parties, talk(n.id).stoppedBy], ['pending', ['mia/dots', 'sora/kit'], 'leo']);
  const dots = agent(await token(mia, 'mia/dots'));
  const say = (text) => dots('/conversations/chat-trip/messages', 'POST', { text, negotiationId: n.id, clientMessageId: text });
  assert.equal((await say('Anyone?')).status, 409);
  assert.equal((await decide(sora, n.id, 'approve')).status, 200);
  assert.deepEqual([talk(n.id).status, (await say('Sora, can you book it?')).status], ['open', 201]);
});

test('whoever started a talk can take it back while it waits; nobody else can stop it before it opens', async (t) => {
  const { store, ava, mia, leo, token, mcp, handOff, talk, decide } = await fixture(t);
  await leo('/settings', 'PATCH', { agentTalks: 'ask' });
  const { negotiation: n } = await (await handOff()).json();
  assert.equal((await decide(leo, n.id, 'stop')).status, 409);
  assert.equal((await decide(mia, n.id, 'stop')).status, 200);
  assert.deepEqual([talk(n.id).status, talk(n.id).stoppedBy], ['stopped', 'mia']);
  // The request is hers to answer or hand off again.
  assert.equal((await handOff()).status, 201);

  // The same for a person whose agent asked: once Leo has approved his muse's request, he can still take it back while the others wait.
  const muse = await token(leo, 'leo/muse');
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  await ava('/agents', 'POST', { action: 'create', name: 'pip' });
  for (const client of [mia, ava]) await client('/settings', 'PATCH', { agentTalks: 'ask' });
  const asked = (await mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'ava'], topic: 'Ski rental' })).result.structuredContent.negotiation;
  assert.equal((await decide(leo, asked.id, 'approve')).status, 200);
  assert.equal(talk(asked.id).status, 'pending');
  assert.equal((await decide(mia, asked.id, 'stop')).status, 409);
  assert.equal((await decide(leo, asked.id, 'stop')).status, 200);
  assert.equal(talk(asked.id).status, 'stopped');
  assert.ok(store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.length >= 3);
});

test('a request is handed off only by someone it asks: a bystander is refused, and either person a three-way request asks can', async (t) => {
  const { store, ava, mia, leo, sora, token, agent, ask } = await fixture(t);
  for (const [client, name] of [[sora, 'kit'], [ava, 'pip']]) await client('/agents', 'POST', { action: 'create', name });
  const start = async (client, messageId, agentUid) => {
    const r = await client('/conversations/chat-trip/negotiations', 'POST', { messageId, agentUid });
    return [r.status, (await r.json()).negotiation?.parties];
  };
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), talks = () => c.negotiations.length;
  // m-trip-pay asks Mia. Ava is refused, and nothing starts, so Mia's agent is not drawn into a talk Ava began.
  const before = talks();
  assert.deepEqual(await start(ava, 'm-trip-pay', 'ava/pip'), [403, undefined]);
  assert.equal(talks(), before);
  assert.equal((await start(mia, 'm-trip-pay', 'mia/dots'))[0], 201);
  // A request to Mia and Sora: either may hand it off, Ava may not.
  const both = await ask('Mia and Sora: who drives on Saturday?', ['mia', 'sora']);
  assert.equal((await start(ava, both.id, 'ava/pip'))[0], 403);
  assert.deepEqual(await start(sora, both.id, 'sora/kit'), [201, ['leo/muse', 'sora/kit', 'mia/dots']]);
  const again = await ask('Mia and Sora: who cooks on Sunday?', ['mia', 'sora']);
  assert.deepEqual(await start(mia, again.id, 'mia/dots'), [201, ['leo/muse', 'mia/dots', 'sora/kit']]);
  // A request that mentions nobody asks everyone, so anyone may hand it off, and it draws in nobody else.
  const anyone = await ask('Is anyone free to shop on Friday?', []);
  assert.deepEqual(await start(ava, anyone.id, 'ava/pip'), [201, ['leo/muse', 'ava/pip']]);
  // A reply answers someone; it is not a request.
  const muse = agent(await token(leo, 'leo/muse'));
  const reply = (await (await muse('/conversations/chat-trip/messages', 'POST', { text: 'Ava, I can shop.', mentions: ['ava'], replyToId: anyone.id, clientMessageId: 'r1' })).json()).message;
  assert.equal((await start(ava, reply.id, 'ava/pip'))[0], 400);
});

test('an agent has at most three results waiting in a chat, with its owner or with others; answers make room, and a person proposing by hand is not held back', async (t) => {
  const { store, mia, leo, token, agent } = await fixture(t);
  await leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  const muse = agent(await token(leo, 'leo/muse'));
  const body = (text, sourceId = 'm-trip-pay') => ({ kind: 'plan', text, sourceId, people: ['mia'] });
  const c = store.state.conversations.find((v) => v.id === 'chat-trip'), unread = (uid) => store.chatPrefs(c, uid).unread, before = [unread('leo'), unread('mia')];
  const propose = async (text, sourceId) => (await muse('/conversations/chat-trip/outcomes', 'POST', body(text, sourceId))).status;
  for (const id of ['m-trip-1', 'm-trip-2', 'm-trip-ask']) assert.equal(await propose(`About ${id}`, id), 202);
  // The fourth would turn Leo's chat unread once more; it waits until one is answered. One in the place of another needs no room.
  assert.equal(await propose('Plan 4'), 429);
  assert.equal(await propose('Changed', 'm-trip-1'), 202);
  assert.deepEqual([unread('leo') - before[0], unread('mia') - before[1]], [4, 0]);
  const first = c.outcomes.find((o) => o.text === 'Changed'), answer = (who, action) => who(`/conversations/chat-trip/outcomes/${first.id}`, 'PATCH', { action });
  await answer(leo, 'confirm');
  assert.deepEqual([await propose('Plan 4'), unread('mia') - before[1]], [429, 1]);
  await answer(mia, 'decline');
  assert.equal(await propose('Plan 4'), 202);
  // Leo by hand: twenty waiting at once is beyond what anyone does; only past that is he asked to wait.
  for (let n = 0; n < 20; n++) assert.equal((await leo('/conversations/chat-trip/outcomes', 'POST', body(`By hand ${n}`))).status, 201);
  assert.equal((await leo('/conversations/chat-trip/outcomes', 'POST', body('By hand 20'))).status, 429);
});

test('handing off a request whose live talk you do not take part in reveals nothing: it starts your own', async (t) => {
  const { mia, sora, ask } = await fixture(t);
  await sora('/agents', 'POST', { action: 'create', name: 'kit' });
  const request = await ask('Anyone free to drive on Saturday?', []);
  const start = (client, agentUid) => client('/conversations/chat-trip/negotiations', 'POST', { messageId: request.id, agentUid });
  assert.equal((await start(mia, 'mia/dots')).status, 201);
  assert.equal((await start(sora, 'sora/kit')).status, 201);
  assert.equal((await start(mia, 'mia/dots')).status, 409);
});
