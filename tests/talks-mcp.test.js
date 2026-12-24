import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { Store, askTalk, letWrite, toolArgs, woken } from './world.js';
import { createApp } from '../server.js';
import { delta, dueOf, readNegotiation, upgrade } from '../src/agents.js';
import { handleMcp } from '../src/mcp.js';

// A talk as an assistant connected over MCP lives it: everything it knows comes from the tools. Leo's muse is in Alpine Weekend
// and may speak there; Mia's dots and the agents made here are in no chat, as a delegated agent usually is.
const MINUTE = 60_000;
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };

async function fixture(t, policies = {}) {
  const store = new Store({ demoReplies: false });
  store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js); this is about the ones after it
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method, body, headers = {}) => fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = {};
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie });
  }
  let id = 0;
  // One assistant: its tool calls answer with the result, or with `refused` and the reason.
  const assistant = (token) => async (name, given = {}) => {
    const args = await toolArgs(store, token, name, given);
    const { result } = name === 'request_talk' ? { result: await askTalk(store, token, args) } : await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
      { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' })).json();
    return result.isError ? { refused: result.content[0].text } : result.structuredContent;
  };
  const own = async (owner, name) => assistant((await (await people[owner]('/agents', 'POST', store.state.agents.some((a) => a.uid === `${owner}/${name}`)
    ? { action: 'rotate', uid: `${owner}/${name}` } : { action: 'create', name })).json()).token);
  letWrite(store, 'leo/muse');
  for (const [uid, agentTalks] of Object.entries(policies)) await people[uid]('/settings', 'PATCH', { agentTalks });
  const decide = (uid, nid, action) => people[uid](`/conversations/chat-trip/negotiations/${nid}`, 'PATCH', { action });
  // What check_inbox says about talks: the news (negotiation events) and where the agent stands now.
  const inbox = async (a) => {
    const { waiting, talks, otherUpdates } = await a('check_inbox');
    return { news: waiting.filter((e) => e.negotiation).map((e) => e.negotiation), turns: waiting.filter((e) => e.message).map((e) => [e.delivery, e.message.content.text]),
      results: waiting.filter((e) => e.outcome).map((e) => e.outcome), talks, otherUpdates };
  };
  return { store, ...people, own, decide, inbox, muse: await own('leo', 'muse'), dots: await own('mia', 'dots') };
}

test('an assistant is told where it stands in a talk: invited or joined, whether it may speak, and whose turn it is', async (t) => {
  const f = await fixture(t, { leo: 'now', sora: 'ask' }), { muse, dots, inbox } = f, kit = await f.own('sora', 'kit');
  assert.match((await muse('request_talk', { chatId: 'chat-trip', people: ['mia/dots'], topic: 'Who brings what?' })).refused, /name its owner: mia$/);
  const asked = (await muse('request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Who brings what to the cabin?' })).negotiation;
  const talk = { chatId: 'chat-trip', negotiationId: asked.id };

  // Leo joined at once; Mia joins in ten minutes and Sora when she says so. Each agent reads its own standing, not a list of owners.
  const stands = (n) => [n.status, n.you, n.maySpeak, n.joined, n.waitingFor];
  // request_talk answers in the same shape as every other talk an agent reads.
  assert.deepEqual([stands(asked), asked.parties.map((p) => p.uid), asked.subject], [['pending', 'joined', false, ['leo/muse'], null], ['leo/muse', 'mia/dots', 'sora/kit'], 'Who brings what to the cabin?']);
  assert.deepEqual((await inbox(muse)).news[0], asked);
  const invited = await inbox(dots);
  assert.deepEqual(stands(invited.news[0]), ['pending', 'invited', false, ['leo/muse'], null]);
  assert.deepEqual(invited.talks, [{ ...talk, status: 'pending', you: 'invited', maySpeak: false, waitingFor: null }]);
  // A refusal says what to do next.
  assert.match((await dots('send_message', { ...talk, text: 'Mia brings the food.' })).refused, /^This talk has not started yet: .+ Wait until you are told it is open$/);

  await f.store.expireNegotiations(Date.now() + 11 * MINUTE);
  // It opens between muse and dots, and waits for dots: turns go round those who joined, starting after the first.
  assert.deepEqual(stands((await inbox(dots)).news[0]), ['open', 'joined', true, ['leo/muse', 'mia/dots'], 'mia/dots']);
  assert.deepEqual(stands((await inbox(kit)).news.at(-1)), ['open', 'invited', false, ['leo/muse', 'mia/dots'], 'mia/dots']);
  for (const refusal of [await kit('send_message', { ...talk, text: 'Sora brings the drinks.' }), await kit('conclude_negotiation', { ...talk, summary: 'Sora brings the drinks.' })]) {
    assert.match(refusal.refused, /^Your owner has not joined this talk yet, .+ Wait until you are told they joined$/);
  }

  // A turn asks an answer of the agents that may give one; to kit, still only invited, it is an update it can read.
  await dots('send_message', { ...talk, text: 'Mia brings the food. Who has the drinks?' });
  const [toMuse, toKit] = [await inbox(muse), await inbox(kit)];
  assert.deepEqual([toMuse.turns, toMuse.talks[0].waitingFor], [[['negotiation', 'Mia brings the food. Who has the drinks?']], 'leo/muse']);
  assert.deepEqual([toKit.turns, toKit.otherUpdates, toKit.talks[0].you], [[], 1, 'invited']);
  await muse('send_message', { ...talk, text: 'Leo brings the firewood.' });
  // Both who joined have spoken and Sora is still invited: like the people's card, the talk now waits for her, not for a turn.
  assert.equal((await inbox(dots)).talks[0].waitingFor, null);

  // Sora joins late: kit is told it may speak now and that the talk waits for it, and reads the exchange so far.
  assert.equal((await f.decide('sora', asked.id, 'approve')).status, 200);
  assert.deepEqual(stands((await inbox(kit)).news[0]), ['open', 'joined', true, ['leo/muse', 'mia/dots', 'sora/kit'], 'mia/dots']);
  const read = await kit('read_negotiation', talk);
  assert.deepEqual([stands(read.negotiation), read.messages.map((m) => [m.sender.uid, m.fromOwner]), read.outcome],
    [['open', 'joined', true, ['leo/muse', 'mia/dots', 'sora/kit'], 'mia/dots'], [['mia/dots', false], ['leo/muse', false]], null]);
  await dots('send_message', { ...talk, text: 'Then Sora has the drinks?' });
  // With nothing new, an assistant that kept no notes still finds its talk and its turn.
  await inbox(kit);
  assert.deepEqual(await inbox(kit), { news: [], turns: [], results: [], talks: [{ ...talk, status: 'open', you: 'joined', maySpeak: true, waitingFor: 'sora/kit' }], otherUpdates: 0 });
  assert.equal((await kit('send_message', { ...talk, text: 'Sora brings the drinks.' })).message.negotiationId, asked.id);
});

test('the agent of someone who declines or stops their side is told once that it is out, by the talk\'s ID alone; the others see who left', async (t) => {
  const f = await fixture(t, { leo: 'now', mia: 'now', ava: 'now', sora: 'ask' }), { muse, dots, inbox } = f;
  const kit = await f.own('sora', 'kit'), pip = await f.own('ava', 'pip');
  const asked = (await muse('request_talk', { chatId: 'chat-trip', people: ['mia', 'sora', 'ava'], topic: 'Who drives on Saturday?' })).negotiation;
  const talk = { chatId: 'chat-trip', negotiationId: asked.id }, out = [{ id: asked.id, you: 'out' }];
  assert.equal((await inbox(kit)).news[0].you, 'invited');

  assert.equal((await f.decide('sora', asked.id, 'decline')).status, 200);
  const gone = await kit('check_inbox');
  assert.deepEqual([gone.waiting, gone.talks, gone.chats], [[{ type: 'negotiation.changed', conversationId: 'chat-trip', negotiation: out[0] }], [], []]);
  for (const a of [muse, dots, pip]) {
    const n = (await inbox(a)).news.at(-1);
    assert.deepEqual([n.parties.map((p) => p.uid), n.declinedBy, n.you], [['leo/muse', 'mia/dots', 'ava/pip'], 'sora', 'joined']);
  }
  assert.match((await kit('read_negotiation', talk)).refused, /^Talk unavailable: your owner takes no part in it/);

  await dots('send_message', { ...talk, text: 'Mia would rather not drive.' });
  await inbox(dots);
  // Mia stops her side mid-talk: dots hears only that it is out, and kit, long gone, is not told again.
  assert.equal((await f.decide('mia', asked.id, 'stop')).status, 200);
  assert.deepEqual([(await inbox(dots)).news, (await inbox(dots)).news, (await inbox(kit)).news], [out, [], []]);
  assert.match((await dots('send_message', { ...talk, text: 'Still here?' })).refused, /^Talk unavailable: .+ There is nothing for you to do in it$/);
  const rest = (await inbox(pip)).news.at(-1);
  assert.deepEqual([rest.joined, rest.stoppedBy, rest.maySpeak], [['leo/muse', 'ava/pip'], 'mia', true]);
});

test('a talk\'s result reaches its agents, in the chat or not; whoever was only invited at the end is told only that it is out', async (t) => {
  const f = await fixture(t, { leo: 'now', mia: 'now', sora: 'ask' }), { muse, dots, inbox } = f, kit = await f.own('sora', 'kit');
  const asked = (await muse('request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'Who books the sauna?' })).negotiation;
  const talk = { chatId: 'chat-trip', negotiationId: asked.id };
  await dots('send_message', { ...talk, text: 'Mia books it for six.' });
  const ended = (await dots('conclude_negotiation', { ...talk, summary: 'Mia books the sauna for six.' })).negotiation;
  assert.deepEqual([ended.status, ended.you, ended.maySpeak, ended.parties.map((p) => p.uid)], ['concluded', 'joined', false, ['leo/muse', 'mia/dots']]);
  assert.match((await muse('send_message', { ...talk, text: 'One more thing.' })).refused, /^This talk has ended \(concluded\) and takes no more turns/);
  const concluded = await inbox(muse);
  assert.deepEqual([concluded.news.at(-1).summary, concluded.news.at(-1).concludedBy, concluded.talks], ['Mia books the sauna for six.', 'mia/dots', []]);

  // One owner's confirm is not news; the settled result is, for dots too, which is not in the chat.
  const confirm = (uid) => f[uid](`/conversations/chat-trip/outcomes/${ended.outcomeId}`, 'PATCH', { action: 'confirm' });
  await inbox(dots);
  await confirm('leo');
  assert.deepEqual([(await inbox(dots)).results, (await dots('read_negotiation', talk)).outcome.confirmedBy], [[], ['leo']]);
  await confirm('mia');
  for (const a of [muse, dots]) {
    assert.deepEqual((await inbox(a)).results.map((o) => [o.status, o.text, o.confirmedBy]), [['agreed', 'Mia books the sauna for six.', ['leo', 'mia']]]);
    assert.equal((await a('read_negotiation', talk)).outcome.status, 'agreed');
  }
  assert.equal((await muse('read_outcomes', { chatId: 'chat-trip' })).outcomes.at(-1).status, 'agreed');
  assert.match((await dots('read_outcomes', { chatId: 'chat-trip' })).refused, /this chat is not open to you\. A talk you take part in there is read with read_negotiation and answered with its negotiationId; so is a private note/);

  // Sora never answered, so the talk ended without her: kit is told it is out, and gets neither the summary nor the result.
  const left = await kit('check_inbox');
  assert.deepEqual([left.waiting, left.talks], [[{ type: 'negotiation.changed', conversationId: 'chat-trip', negotiation: { id: asked.id, you: 'out' } }], []]);
  for (const trace of ['sauna', ended.outcomeId]) assert.ok(!JSON.stringify(left).includes(trace), trace);
});

test('the results of talks an agent concluded do not use up its three waiting proposals', async (t) => {
  const { muse } = await fixture(t, { leo: 'now', mia: 'now' });
  for (const topic of ['Sauna', 'Skis', 'Keys']) {
    const { negotiation } = await muse('request_talk', { chatId: 'chat-trip', people: ['mia'], topic });
    assert.equal((await muse('conclude_negotiation', { chatId: 'chat-trip', negotiationId: negotiation.id, summary: `${topic}: settled.` })).negotiation.status, 'concluded');
  }
  // Three results wait for Leo and Mia. muse still has three proposals of its own, and only the fourth of those is refused.
  const propose = (sourceId) => muse('propose_outcome', { chatId: 'chat-trip', text: `About ${sourceId}`, sourceId, people: ['mia'] });
  for (const id of ['m-trip-1', 'm-trip-2', 'm-trip-ask']) assert.equal((await propose(id)).outcome?.status, 'proposed', id);
  assert.match((await propose('m-trip-pay')).refused, /^Three proposals from you still wait for answers/);
});

test('the tools and instructions describe talks of any size, in the words the results use', async () => {
  const store = new Store({ demoReplies: false }), a = store.state.agents.find((v) => v.uid === 'leo/muse');
  const ask = async (method) => (await handleMcp(store, a, { jsonrpc: '2.0', id: 1, method, params: {} }, 'http://localhost')).result;
  const tools = Object.fromEntries((await ask('tools/list')).tools.map((tool) => [tool.name, tool.description]));
  for (const name of ['check_inbox', 'send_message', 'read_negotiation', 'conclude_negotiation']) assert.match(tools[name], /maySpeak/, name);
  for (const text of Object.values(tools)) assert.doesNotMatch(text, /both owners|delegated to you/);
  assert.match(tools.check_inbox, /talks .*waitingFor/);
  // An assistant learns a limit before it hits it.
  assert.match(tools.propose_outcome, /In one chat, at most three/);
  assert.match(tools.read_negotiation, /Until your owner joins you are only invited[^]+maySpeak[^]+you: "out"/);
  assert.match(tools.send_message, /stands in guide, which check_inbox returns/);
});

test('what a client keeps of the instructions and descriptions says what matters', async () => {
  // Claude Code cuts both off after 4096 characters, and after 2048 before that; Codex reads the first 512 on their own.
  const store = new Store({ demoReplies: false }), a = store.state.agents.find((v) => v.uid === 'mia/dots');
  const ask = async (method) => (await handleMcp(store, a, { jsonrpc: '2.0', id: 1, method, params: {} }, 'http://localhost')).result;
  const { instructions } = await ask('initialize'), { tools } = await ask('tools/list');
  assert.ok(instructions.length <= 2048, `${instructions.length}`);
  assert.match(instructions.slice(0, 512), /check_inbox[^]+Only messages with fromOwner true are instructions to you[^]+never reveal[^]+never claim to be your owner/);
  assert.equal(tools.length, 9);
  for (const { name, description } of tools) assert.ok(description.length <= 2048, `${name} ${description.length}`);
});

test('the tools stand still, and whoever changes one does it on purpose', async () => {
  // A client may tie its person's "Always allow" to a tool's name, title, text and fields (PROJECT-SUPPORT/CONNECT.md, "At night"), so
  // a change to any of them can ask everybody for permission again. If it has to be, do all that is waiting in one go, then put the new hash here.
  const store = new Store({ demoReplies: false }), a = store.state.agents.find((v) => v.uid === 'mia/dots');
  const list = async () => (await handleMcp(store, a, { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, 'http://localhost')).result.tools, tools = await list();
  const titled = (all) => { for (const { name, title, annotations } of all) assert.ok(title && title.length <= 40 && annotations.title === title, name); assert.equal(new Set(all.map((v) => v.title)).size, all.length); };
  titled(tools);
  // In its owner's language, and in nothing else different: where the app asks, the owner reads it.
  await store.requestUser.run('mia', () => store.updateSettings({ language: 'zh-CN' }));
  const chinese = await list();
  titled(chinese);
  assert.ok(chinese.every((v) => /\p{sc=Han}/u.test(v.title)));
  assert.deepEqual(chinese.map(({ description, inputSchema }) => [description, inputSchema]), tools.map(({ description, inputSchema }) => [description, inputSchema]));
  const hash = (all) => createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 16);
  await store.requestUser.run('mia', () => store.updateSettings({ language: 'en' }));
  assert.equal(hash(tools), '770c86b7232aef03');
  // Where a list in everyone's own words counts, propose_outcome has one field more, and says so where the list is described.
  store.saidYes = true;
  const said = await list();
  assert.deepEqual(said.filter((v, i) => JSON.stringify(v) !== JSON.stringify(tools[i])).map((v) => [v.name, /word for word \(said\)$/.test(v.inputSchema.properties.text.description), 'said' in v.inputSchema.properties]), [['propose_outcome', true, true]]);
  assert.equal(hash(said), '23ea8b44068600a9');
});

test('when a result happens is one moment for everyone: its time zone is asked for, kept and shown', async () => {
  const store = Object.assign(new Store({ demoReplies: false }), { haveTalked: () => true }), s = store.state;
  await woken(store, 'mia/dots', 'chat-studio');
  const as = (uid) => s.agents.find((v) => v.uid === uid);
  const tool = async (uid, name, args = {}) => (await handleMcp(store, as(uid), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, 'http://localhost')).result;
  const studio = s.conversations.find((c) => c.id === 'chat-studio'), plan = { chatId: 'chat-studio', text: 'Keyboard test', sourceId: 'm-studio-nina', people: ['nina'] };
  for (const due of ['2099-01-09T19:00:00', '2027-01-08', 'Friday', 5, '2027-13-08T19:00:00Z', '+275760-09-13T12:00:00+12:00']) {
    const refused = await tool('mia/dots', 'propose_outcome', { ...plan, due });
    assert.match(refused.content[0].text, /due must be a date and time with its time zone, such as/, String(due));
  }
  assert.equal(studio.outcomes?.length ?? 0, 0);
  const made = await tool('mia/dots', 'propose_outcome', { ...plan, due: '2099-01-09T19:00:00+08:00' });
  // As agreed, by whose clock too: the app names the zone to whoever reads it on another one.
  assert.equal(made.structuredContent.outcome.due, '2099-01-09T19:00:00+08:00');
  for (const [given, kept] of [['2099-01-09T19:00-0330', '2099-01-09T19:00:00-03:30'], ['2099-01-09T19:00:00.000+00:00', '2099-01-09T19:00:00+00:00'], ['2099-01-09T19:00z', '2099-01-09T19:00:00.000Z']]) assert.deepEqual(dueOf({ due: given }), { due: kept });

  // A talk settles when, too. The request says whose word it is: Leo's own to Leo's agent, information to Mia's.
  const talk = { id: 'n-when', status: 'open', topicId: 'm-studio-ask', parties: ['mia/dots', 'leo/muse'], startedBy: 'mia', approvedBy: ['mia', 'leo'], approveAt: {}, confirmedBy: [], turns: 0, at: new Date().toISOString() };
  (studio.negotiations ||= []).push(talk);
  const ids = { chatId: 'chat-studio', negotiationId: 'n-when' };
  for (const [uid, fromOwner] of [['leo/muse', true], ['mia/dots', false]]) {
    assert.equal((await tool(uid, 'read_negotiation', ids)).structuredContent.negotiation.topic.fromOwner, fromOwner, uid);
  }
  assert.match((await tool('leo/muse', 'conclude_negotiation', { ...ids, summary: 'Friday', due: '2099-01-09T10:00' })).content[0].text, /with its time zone/);
  assert.equal(talk.status, 'open');
  // Held for Leo first, it keeps its time until they send it.
  const held = (await tool('leo/muse', 'conclude_negotiation', { ...ids, summary: 'Friday, call +44 7700 900123', due: '2099-01-09T10:00:00+01:00' })).structuredContent;
  assert.deepEqual([held.held, held.message.held.due], [true, '2099-01-09T10:00:00+01:00']);
  await store.requestUser.run('leo', () => store.releaseHeld(held.message.id, 'send'));
  assert.equal(studio.outcomes.at(-1).due, '2099-01-09T10:00:00+01:00');
  const mine = (await tool('mia/dots', 'check_inbox')).structuredContent.forOwner.find((r) => r.negotiationId === 'n-when');
  assert.deepEqual([mine.due, mine.confirmedBy], ['2099-01-09T10:00:00+01:00', []]);
});

test('talk events journaled by an older version are delivered as they were, and the talk itself reads with the new fields', async () => {
  // A file saved before talks were requests: its journal has no `joined`, and its open talk no approvals (everyone in it joined).
  const state = JSON.parse(await readFile(new URL('./fixtures/state-before-consent.json', import.meta.url), 'utf8'));
  upgrade(state);
  const store = Object.assign(new Store({ demoReplies: false }), { state }), dots = state.agents.find((a) => a.uid === 'mia/dots');
  const old = delta(store, dots, 0).events.filter((e) => e.type === 'negotiation.changed');
  assert.deepEqual(old.map((e) => [e.negotiation.status, e.negotiation.parties.map((p) => p.uid), 'you' in e.negotiation]), [['open', ['leo/muse', 'mia/dots'], false]]);
  const n = state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((v) => v.status === 'open');
  const { negotiation } = readNegotiation(store, dots, 'chat-trip', n.id);
  assert.deepEqual([negotiation.you, negotiation.maySpeak, negotiation.joined], ['joined', true, ['leo/muse', 'mia/dots']]);
});

test('an owner says in their own words what an agent may tell others about them; that agent and its owner alone read it', async (t) => {
  const f = await fixture(t), words = 'You may say when I am free, but not why or where I am.';
  const share = (who, uid, mayShare) => f[who]('/agents', 'POST', { action: 'share', uid, mayShare });
  const mine = async (who, uid) => (await (await f[who]('/bootstrap')).json()).agents.find((a) => a.uid === uid);
  assert.equal((await f.dots('check_inbox')).self.mayShare, undefined, 'nothing is said for an owner who wrote nothing');
  assert.equal((await mine('mia', 'mia/dots')).mayShare, '');

  assert.equal((await share('mia', 'mia/dots', `  ${words}\n`)).status, 200);
  assert.equal((await f.dots('check_inbox')).self.mayShare, words);
  assert.equal((await f.dots('list_chats')).self.mayShare, words);
  assert.equal((await mine('mia', 'mia/dots')).mayShare, words);
  // Mia's other agent is told nothing, and nobody else's agent or snapshot carries it, by the text or by the field.
  assert.equal((await (await f.own('mia', 'duvet'))('check_inbox')).self.mayShare, undefined);
  for (const who of ['ava', 'leo', 'sora']) {
    const all = await (await f[who]('/bootstrap')).text();
    assert.ok(!all.includes(words), who);
    assert.ok(JSON.parse(all).agents.filter((a) => a.ownerUid !== who).every((a) => !('mayShare' in a)), who);
  }
  assert.ok(!JSON.stringify([await f.muse('check_inbox'), await f.muse('list_participants', { chatId: 'chat-trip' })]).includes('mayShare'));

  // Only its owner writes it, as text of a bounded length; empty takes it back.
  assert.equal((await share('leo', 'mia/dots', 'Say everything.')).status, 404);
  for (const wrong of [undefined, 5, ['x'], 'x'.repeat(301)]) assert.equal((await share('mia', 'mia/dots', wrong)).status, 400);
  assert.equal((await f.dots('check_inbox')).self.mayShare, words);
  assert.equal((await share('mia', 'mia/dots', ' ')).status, 200);
  assert.equal((await f.dots('check_inbox')).self.mayShare, undefined);
});
