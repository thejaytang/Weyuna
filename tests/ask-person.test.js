import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store, asAgent, asTool, askTalk, letWrite, talkVia } from './world.js';
import { createApp } from '../server.js';

// What a person can do about someone else's agent, and what they are shown when it goes. Each test fails without its rule.
// Seeded: Mia's dots and duvet read her chat with Ava (chat-mia) and Product Studio (chat-studio: Ava, Mia, Noah, Nina, Leo);
// Leo's muse reads Alpine Weekend (chat-trip: Ava, Leo, Sora, Mia).
const keys = Object.fromEntries(['ava', 'mia', 'leo', 'sora', 'noah', 'nina'].map((uid) => [uid, uid.padEnd(43, '-')]));

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const f = { store, base, send };
  f.login = async (key) => {
    const cookie = (await send('/api/login', 'POST', { key })).headers.get('set-cookie').split(';')[0];
    return (path, method, body) => send(`/api${path}`, method, body, { cookie });
  };
  for (const uid of Object.keys(keys)) f[uid] = await f.login(keys[uid]);
  f.agent = (secret) => asAgent(store, secret, (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` }));
  let id = 0;
  f.mcp = asTool(store, async (secret, name, args = {}) => (name === 'request_talk' ? askTalk(store, secret, args) : (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result));
  f.create = async (owner, name) => (await (await f[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  f.token = async (owner, uid, writes) => {
    if (writes) letWrite(store, uid);
    return (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  };
  f.view = async (who) => (await f[who]('/bootstrap')).json();
  f.chat = (cid) => store.state.conversations.find((c) => c.id === cid);
  f.say = async (who, chat, text, extra = {}) => (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, ...extra })).json()).message;
  f.lines = (view, cid) => view.messages.filter((m) => m.conversationId === cid && m.system?.kind === 'left');
  f.unread = (uid, cid) => store.chatPrefs(f.chat(cid), uid).unread;
  return f;
}

const text = async (response, status) => { assert.equal(response.status, status); return (await response.json()).error; };

test('an owner who takes their agent out of a chat leaves one line there, for that chat alone, and nothing where it only asked to join', async (t) => {
  const f = await fixture(t);
  const unread = f.unread('ava', 'chat-studio');
  assert.equal((await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] })).status, 200);
  for (const who of ['ava', 'leo', 'mia']) {
    const [line, ...more] = f.lines(await f.view(who), 'chat-studio');
    assert.deepEqual([line?.senderId, line?.system.uid, line?.text, more.length], ['mia', 'mia/dots', '', 0], `${who} sees one line`);
  }
  // Nothing about why, nothing unread, and no line in the chat it still reads, nor for whoever is not in that chat.
  assert.equal(f.unread('ava', 'chat-studio'), unread);
  assert.deepEqual([f.lines(await f.view('ava'), 'chat-mia'), (await f.view('sora')).messages.filter((m) => m.system?.kind === 'left')], [[], []]);
  // Saving the same list again says nothing more.
  await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] });
  assert.equal(f.lines(await f.view('ava'), 'chat-studio').length, 1);

  // An agent that only asked to join was never open there: withdrawing the request leaves no line.
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal(f.chat('chat-trip').agentRequests.find((r) => r.uid === 'mia/dots').status, 'pending');
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: [] });
  assert.deepEqual(f.lines(await f.view('ava'), 'chat-trip'), []);

  // The agent still in the chat reads the line as the chat's own, not as something to answer.
  const duvet = f.agent(await f.token('mia', 'mia/duvet'));
  const seen = (await (await duvet('/conversations/chat-studio/messages')).json()).messages.at(-1);
  assert.deepEqual([seen.system, seen.sender.uid, seen.content.text], [{ kind: 'left', uid: 'mia/dots' }, 'mia', "Mia Laurent's dots no longer reads this chat."]);
});

test('an agent that starts to read a chat is said there once, when it is let in, and whoever lets it in finds the chat unread', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  const lines = async (who, cid) => (await f.view(who)).messages.filter((m) => m.conversationId === cid && m.system?.kind === 'reads').map((m) => [m.senderId, m.system.uid, m.text]);
  const unread = Object.fromEntries(['ava', 'leo', 'sora'].map((uid) => [uid, f.unread(uid, 'chat-trip')]));
  // Asking says nothing in the chat; only Ava, who approves for this group, has something waiting.
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.deepEqual([await lines('leo', 'chat-trip'), ...['ava', 'leo', 'sora'].map((uid) => f.unread(uid, 'chat-trip') - unread[uid])], [[], 1, 0, 0]);
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  assert.equal(f.unread('ava', 'chat-trip') - unread.ava, 1, 'saving the same choice again asks nobody again');
  // Turned down: still nothing. Let in: one line for everyone in the chat, nothing unread for it, and none for others.
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'decline' });
  assert.deepEqual(await lines('leo', 'chat-trip'), []);
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: [] });
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' });
  for (const who of ['ava', 'leo', 'sora']) assert.deepEqual(await lines(who, 'chat-trip'), [['sora', 'sora/kit', '']], who);
  assert.deepEqual([await lines('noah', 'chat-trip'), f.unread('leo', 'chat-trip') - unread.leo], [[], 0]);
  // The group's owner needs nobody's approval for their own agent: the line comes with it.
  await f.create('ava', 'echo');
  await f.ava('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['ava/echo'] });
  assert.equal((await lines('leo', 'chat-trip')).length, 2);
});

test('in a chat of two the line comes when the other person agrees, once for both, whichever chat it is', async (t) => {
  const f = await fixture(t), lines = async (who, cid) => (await f.view(who)).messages.filter((m) => m.conversationId === cid && m.system?.kind === 'reads').map((m) => [m.senderId, m.system.uid]);
  const open = () => f.sora('/conversations/chat-sora/agents', 'PATCH', { openAgents: ['sora/kit'] }), yes = (who, cid, uid) => f[who](`/conversations/${cid}/request`, 'PATCH', { uid, decision: 'accept' });
  await f.create('sora', 'kit');
  await open();
  assert.deepEqual(await lines('ava', 'chat-sora'), []);
  assert.equal((await yes('ava', 'chat-sora', 'sora/kit')).status, 200);
  // A second yes finds nothing to answer, and the same choice saved again changes nothing.
  assert.equal((await yes('ava', 'chat-sora', 'sora/kit')).status, 404);
  await open();
  for (const who of ['ava', 'sora']) assert.deepEqual(await lines(who, 'chat-sora'), [['sora', 'sora/kit']], who);
  // The same in one that Mia starts for it.
  const { id } = (await (await f.mia('/conversations', 'POST', { type: 'direct', title: 'Noah', memberIds: ['noah'] })).json()).conversation;
  await f.mia(`/conversations/${id}/agents`, 'PATCH', { openAgents: ['mia/dots'] });
  assert.deepEqual(await lines('noah', id), []);
  assert.equal((await yes('noah', id, 'mia/dots')).status, 200);
  for (const who of ['noah', 'mia']) assert.deepEqual(await lines(who, id), [['mia', 'mia/dots']], who);
});

test('revoking an agent leaves the line in each chat it could read, and the revoked agent is told nothing', async (t) => {
  const f = await fixture(t);
  const journal = f.store.state.agentJournal.length;
  assert.equal((await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/dots' })).status, 200);
  const ava = await f.view('ava');
  assert.deepEqual(['chat-mia', 'chat-studio', 'chat-trip'].map((cid) => f.lines(ava, cid).length), [1, 1, 0]);
  // Leo is in Product Studio only; Sora in neither chat.
  assert.deepEqual([f.lines(await f.view('leo'), 'chat-studio').length, f.lines(await f.view('leo'), 'chat-mia').length], [1, 0]);
  assert.deepEqual((await f.view('sora')).messages.filter((m) => m.system), []);
  // Each line is journaled for the agents still in that chat, never for the one that left.
  const lines = f.store.state.agentJournal.slice(journal).filter((e) => f.store.state.messages.find((m) => m.id === e.messageId)?.system);
  assert.deepEqual(lines.map((e) => e.audience), [['mia/duvet'], ['mia/duvet']]);
});

test('whoever let an agent into a chat can take it out again: it reads nothing more, what it had open there ends, and its owner is told', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes')), muse = f.agent(await f.token('leo', 'leo/muse', 'writes'));
  const out = (who, cid, uid) => f[who](`/conversations/${cid}/agents`, 'PATCH', { remove: [uid] });
  // Two people: Ava let dots in. It is about to ask her something for Mia.
  const dinner = await f.say('ava', 'chat-mia', 'Dinner on Friday?');
  const { message: goal } = await (await f.mia('/conversations/chat-mia/goals', 'POST', { agentUid: 'mia/dots', messageId: dinner.id })).json();
  const { nextCursor } = await (await dots('/sync')).json(), unread = f.unread('mia', 'chat-mia'), own = f.unread('ava', 'chat-mia');
  assert.equal((await out('ava', 'chat-mia', 'mia/dots')).status, 200);
  await f.say('ava', 'chat-mia', 'Only for Mia.');
  assert.equal((await dots('/conversations/chat-mia/messages')).status, 404);
  const { events } = await (await dots(`/sync?cursor=${nextCursor}`)).json();
  assert.ok(events.some((e) => e.type === 'access.changed') && !JSON.stringify(events).includes('Only for Mia.'));
  assert.equal(f.store.state.messages.find((m) => m.id === goal.id).assist.ended, 'stopped');
  const [line, ...more] = f.lines(await f.view('mia'), 'chat-mia');
  assert.deepEqual([line.senderId, line.system, line.text, more.length], ['ava', { kind: 'left', uid: 'mia/dots' }, '', 0]);
  assert.deepEqual([f.unread('mia', 'chat-mia'), f.unread('ava', 'chat-mia')], [unread + 2, own]); // the line and Ava's message
  assert.deepEqual(f.chat('chat-mia').openAgents, ['mia/duvet']);
  // Once it is out, taking it out changes nothing; and back in it comes only with Ava's yes.
  assert.equal((await out('ava', 'chat-mia', 'mia/dots')).status, 200);
  assert.equal(f.lines(await f.view('mia'), 'chat-mia').length, 1);
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots', 'mia/duvet'] });
  assert.deepEqual([f.chat('chat-mia').openAgents, f.chat('chat-mia').agentRequests[0].approver], [['mia/duvet'], 'ava']);

  // A group: whoever made it decides, for everybody's agents, and no one else. A talk the agent is in there ends as when its owner takes it out.
  await f.leo('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['leo/muse'] });
  await f.ava('/conversations/chat-studio/request', 'PATCH', { uid: 'leo/muse', decision: 'accept' });
  const { message: asked } = await (await muse('/conversations/chat-studio/messages', 'POST', { clientMessageId: 'm1', text: 'When is Mia free?', mentions: ['mia'] })).json();
  const { message: mine } = await (await f.mia('/conversations/chat-studio/goals', 'POST', { agentUid: 'mia/dots', messageId: asked.id })).json();
  const talk = f.chat('chat-studio').negotiations.find((n) => n.id === mine.assist.negotiationId);
  assert.equal(talk.status, 'open');
  assert.equal((await out('noah', 'chat-studio', 'leo/muse')).status, 403);
  assert.equal((await out('mia', 'chat-studio', 'leo/muse')).status, 403);
  assert.equal((await out('sora', 'chat-studio', 'leo/muse')).status, 404); // not her chat
  assert.equal(talk.status, 'open');
  assert.equal((await out('ava', 'chat-studio', 'leo/muse')).status, 200);
  assert.deepEqual([talk.status, talk.stoppedBy, f.chat('chat-studio').openAgents.includes('leo/muse')], ['stopped', 'ava', false]);
  assert.equal((await muse('/conversations/chat-studio/messages')).status, 404);
});

test("a line the chat keeps is a record: nobody edits or deletes it, not the newcomer it names nor the owner of the agent that left", async (t) => {
  const f = await fixture(t);
  const { token } = await (await f.ava('/invites', 'POST', { conversationId: 'chat-trip' })).json();
  await f.send(`/api/invites/${token}/accept`, 'POST', { name: 'Casey Lin' });
  const casey = await f.login((await f.store.newKey('caseylin')).key);
  const line = (await f.view('ava')).messages.find((m) => m.system?.kind === 'joined');
  assert.equal(line.senderId, 'caseylin');
  assert.match(await text(await casey(`/messages/${line.id}`, 'PATCH', { text: 'Casey was here all along.' }), 400), /chat's own record/);
  assert.match(await text(await casey(`/messages/${line.id}`, 'DELETE'), 400), /cannot be edited or deleted/);

  await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: [] });
  const left = f.lines(await f.view('mia'), 'chat-studio');
  assert.deepEqual(left.map((m) => m.system.uid).sort(), ['mia/dots', 'mia/duvet']);
  // An owner may delete what they wrote and retract what their agent said; this is neither.
  assert.match(await text(await f.mia(`/messages/${left[0].id}`, 'DELETE'), 400), /chat's own record/);
  assert.equal((await f.mia(`/messages/${left[0].id}`, 'PATCH', { text: 'x' })).status, 400);
  const now = await f.view('ava');
  assert.deepEqual([now.messages.find((m) => m.id === line.id).text, f.lines(now, 'chat-studio').every((m) => !m.deleted && !m.editedAt)],
    ['', true]);
});

test('a line the chat keeps is stored without words: each app says it in its own language, and an agent reads it in English, with the names of today', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), c = f.chat('chat-studio'), from = c.lastSeq;
  for (const [senderId, system] of [['noah', { kind: 'joined', by: 'ava' }], ['leo', { kind: 'reads', uid: 'leo/muse' }], ['leo', { kind: 'left', uid: 'leo/muse' }], ['ava', { kind: 'left', uid: 'leo/muse' }], ['ava', { kind: 'named', title: 'Studio "2"' }], ['ava', { kind: 'gone', uid: 'ava' }], ['mia', { kind: 'took', uid: 'noah' }]]) {
    await f.store.commit('message.created', () => f.store.post({ conversationId: c.id, senderId, system, text: '' }));
  }
  await f.ava('/profile', 'PATCH', { name: 'Ava C' });
  assert.deepEqual((await (await dots('/conversations/chat-studio/messages')).json()).messages.filter((m) => m.seq > from).map((m) => m.content.text), ["Noah Williams joined with Ava C's invite link.", "Leo Martin's muse can now read this chat.",
    "Leo Martin's muse no longer reads this chat.", "Ava C no longer lets Leo Martin's muse read this chat.", 'Ava C renamed the group "Studio "2"".', 'Ava C left the group.', 'Mia Laurent took Noah Williams out of the group.']);
  assert.deepEqual([...new Set((await f.view('leo')).messages.filter((m) => m.system).map((m) => m.text))], ['']);
});

// --- Keep an agent away from me ----------------------------------------------------------------------------------------

const keep = (f, who, uid) => f[who]('/blocks', 'POST', { uid });
const undo = (f, who, uid) => f[who](`/blocks/${encodeURIComponent(uid)}`, 'DELETE');
const kept = async (f, who) => (await f.view(who)).agentBlocks.map((h) => h.uid);
const WANTS_OWNER = /^Ava Chen would rather hear it from your owner\. .+ Tell your owner$/;
let sends = 0;
const post = (agent, chat, body) => agent(`/conversations/${chat}/messages`, 'POST', { clientMessageId: `s${++sends}`, ...body });

test('an agent I keep away reaches me in no chat until I undo it, and toward everybody else it goes on as before', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots', 'writes')), duvet = f.agent(await f.token('mia', 'mia/duvet', 'writes'));
  await f.create('ava', 'pip');
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pip'] });
  const pip = f.agent(await f.token('ava', 'ava/pip', 'writes'));
  const fromPip = (await (await post(pip, 'chat-studio', { text: 'Ava is free after three.' })).json()).message;
  const secret = (await (await f.ava('/conversations/chat-studio/goals', 'POST', { agentUid: 'ava/pip', text: 'What did I miss?', alone: true })).json()).message;
  const hidden = await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400);

  assert.equal((await keep(f, 'ava', 'mia/dots')).status, 200);
  await keep(f, 'ava', 'mia/dots'); // twice, on two devices, is once
  assert.deepEqual(await kept(f, 'ava'), ['mia/dots']);

  // What Ava writes does not reach dots, even where it names it; an answer to her, to her agent, or a mention of either is refused.
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const mention = await f.say('ava', 'chat-studio', 'dots, when is Mia free?', { mentions: ['mia/dots'] });
  assert.equal((await (await dots(`/sync?cursor=${cursor}`)).json()).events.some((e) => e.message?.id === mention.id), false);
  for (const body of [{ text: 'At three.', replyToId: mention.id }, { text: 'At three.', replyToId: 'm-studio-3' }, { text: 'Ava, at three.', mentions: ['ava'] },
    { text: 'Noted.', replyToId: fromPip.id }, { text: 'pip, at three.', mentions: ['ava/pip'] }]) {
    assert.match(await text(await post(dots, 'chat-studio', body), 403), WANTS_OWNER);
  }
  assert.match(await text(await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Meet at three', sourceId: 'm-studio-3' }), 403), WANTS_OWNER);
  // A message dots cannot read is refused exactly as before, so the refusal never tells it who wrote one.
  assert.equal(await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400), hidden);
  // In the chat of two, where she is the only one to hear it, it says nothing at all; what Mia writes there herself changes nothing of it.
  const direct = await f.say('ava', 'chat-mia', 'dots, and tomorrow?', { mentions: ['mia/dots'] });
  await f.say('mia', 'chat-mia', 'Tomorrow at ten.');
  for (const body of [{ text: 'At ten.', replyToId: direct.id }, { text: 'One more thing.' }]) assert.match(await text(await post(dots, 'chat-mia', body), 403), WANTS_OWNER);

  // Toward everyone else, and toward its owner, it goes on as before. So does another agent of hers, toward Ava too.
  for (const body of [{ text: 'Notes are in the doc.' }, { text: 'Thanks, Leo.', replyToId: 'm-studio-4' }, { text: 'Leo, noted.', mentions: ['leo'] },
    { text: 'Ava asked when you are free.', replyToId: mention.id, private: true }]) {
    assert.equal((await post(dots, 'chat-studio', body)).status, 201, JSON.stringify(body));
  }
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Ship on Friday', sourceId: 'm-studio-4' })).status, 202);
  assert.equal((await post(duvet, 'chat-studio', { text: 'Ava, the room is free.', mentions: ['ava'] })).status, 201);

  // Nobody undoes it for her; once she does, it reaches her again.
  assert.equal((await undo(f, 'leo', 'mia/dots')).status, 200);
  assert.deepEqual([await kept(f, 'ava'), (await post(dots, 'chat-mia', { text: 'And now?' })).status], [['mia/dots'], 403]);
  await undo(f, 'ava', 'mia/dots');
  assert.deepEqual([await kept(f, 'ava'), (await post(dots, 'chat-mia', { text: 'And now?' })).status], [[], 201]);
});

// Everything an agent can get out of here, by every route and tool, with all that happened from the first event on.
async function allOf(f, secret, cid, nid) {
  const dots = f.agent(secret), a = f.store.state.agents.find((v) => v.uid === 'mia/dots'), json = async (path) => (await dots(path)).json(), tool = async (name, args) => (await f.mcp(secret, name, args)).structuredContent;
  a.inboxCursor = 0;
  return JSON.stringify([await json('/sync?cursor=u0'), await tool('check_inbox'), await json(`/conversations/${cid}/messages`), await tool('read_messages', { chatId: cid }), await json(`/conversations/${cid}/outcomes`), await tool('read_outcomes', { chatId: cid }),
    ...(nid ? [await json(`/conversations/${cid}/negotiations/${nid}`), await tool('read_negotiation', { chatId: cid, negotiationId: nid })] : [])]);
}

test('what somebody who keeps an agent away has written is lost to it by every route: their lines, a copy that was forwarded, their cards, their row on a card of somebody else, and the talk they were in; once they let it back, only what they write then comes to it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots', 'writes'), dots = f.agent(secret), day = new Date(Date.now() + 2 * 864e5).toISOString(), has = async (nid) => [...new Set((await allOf(f, secret, 'chat-trip', nid)).match(/HERS-\w+/g))].sort();
  Object.assign(f.chat('chat-trip'), { openAgents: [...new Set([...f.chat('chat-trip').openAgents, 'mia/dots'])] });
  // Leo writes, puts up a card, is a row on a list of Ava's, had a talk with dots through his muse, and Sora passes on a line of his.
  const talk = f.chat('chat-trip').negotiations.find((n) => n.id === 'n-trip');
  f.store.state.messages.find((m) => m.id === talk.topicId).text = 'HERS-topic which train?';
  f.store.state.messages.find((m) => m.id === 'm-trip-n2').text = 'HERS-turn one seat moves';
  assert.equal(f.store.state.messages.find((m) => m.id === talk.topicId).senderId.split('/')[0], 'leo');
  const line = await f.say('leo', 'chat-trip', 'HERS-line my back hurts again'), asks = await f.say('leo', 'chat-trip', 'HERS-asks @dots when is Mia free?', { mentions: ['mia/dots'] });
  assert.equal((await f.leo('/conversations/chat-trip/outcomes', 'POST', { text: 'HERS-card we meet at nine', due: day, sourceId: asks.id, people: ['mia', 'sora'] })).status, 201);
  const q = await f.say('ava', 'chat-trip', 'Who brings what?');
  assert.equal((await f.ava('/conversations/chat-trip/outcomes', 'POST', { text: 'Who brings what?\nLeo: HERS-row the table\nSora: her lamp\nLeo and Sora: HERS-shared the bread', sourceId: q.id, people: ['mia', 'sora', 'leo'] })).status, 201);
  assert.equal((await f.sora(`/messages/${line.id}/forward`, 'POST', { conversationId: 'chat-trip' })).status, 201);
  assert.deepEqual(await has('n-trip'), ['HERS-asks', 'HERS-card', 'HERS-line', 'HERS-row', 'HERS-shared', 'HERS-topic', 'HERS-turn'], 'all of it reads so far');
  assert.equal((await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: line.id, agentUid: 'mia/dots', alone: true })).status, 201);

  assert.equal((await keep(f, 'leo', 'mia/dots')).status, 200);
  assert.deepEqual(await has('n-trip'), []);
  // The row keeps his name, and Sora's her words.
  assert.match(await allOf(f, secret, 'chat-trip'), /Leo: …\\nSora: her lamp/);
  // Nor what he writes while it holds, not even handed over; the others read it all, Mia's other agent and she herself too.
  const later = await f.say('leo', 'chat-trip', 'HERS-later I stay at home');
  assert.deepEqual([await has(), (await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: later.id, agentUid: 'mia/dots' })).status, JSON.stringify(await f.view('mia')).includes('HERS-later')], [[], 403, true]);
  await undo(f, 'leo', 'mia/dots');
  assert.deepEqual(await has('n-trip'), [], 'what he wrote until then stays lost to it');
  // Also in a copy that somebody makes of it now.
  const passes = async (m) => assert.equal((await f.sora(`/messages/${m.id}/forward`, 'POST', { conversationId: 'chat-trip' })).status, 201);
  await passes(line);
  assert.deepEqual(await has('n-trip'), []);
  const now = await f.say('leo', 'chat-trip', 'HERS-now I come after all');
  await passes(now);
  assert.deepEqual([await has('n-trip'), (await f.mia('/conversations/chat-trip/goals', 'POST', { messageId: now.id, agentUid: 'mia/dots' })).status], [['HERS-now'], 201]);
  assert.equal((await dots(`/conversations/chat-trip/messages`, 'POST', { text: 'About that.', replyToId: line.id, clientMessageId: 'old' })).status, 400);
});

test('a line that was passed on, and passed on again, goes back to the one who wrote it: they keep the agent away, and it reads neither copy', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), c = f.chat('chat-trip'), reads = async () => /HERS/.test(await allOf(f, secret, 'chat-trip'));
  c.openAgents = [...new Set([...c.openAgents, 'mia/dots'])];
  const passes = async (who, m) => { const r = await f[who](`/messages/${m.id}/forward`, 'POST', { conversationId: 'chat-trip' }); assert.equal(r.status, 201); return (await r.json()).message; };
  const again = await passes('ava', await passes('sora', await f.say('leo', 'chat-trip', 'HERS my back hurts again')));
  assert.equal(await reads(), true);
  await keep(f, 'leo', 'mia/dots');
  assert.equal(await reads(), false);
  await undo(f, 'leo', 'mia/dots');
  await passes('sora', again);
  assert.equal(await reads(), false, 'what he wrote until then stays lost, in a copy of today as well');
});

test('a row of whoever keeps the agent away has their name alone in whatever form it was written, and everything else on the card stays', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), c = f.chat('chat-trip'), day = new Date(Date.now() + 2 * 864e5).toISOString();
  c.openAgents = [...new Set([...c.openAgents, 'mia/dots'])];
  await keep(f, 'leo', 'mia/dots');
  const q = await f.say('ava', 'chat-trip', 'Who brings what?');
  for (const [card, reads] of [['Leo: the table and two chairs', 'Leo: …'], ['Who brings what?\nLeo: the table\n  and two chairs\nSora: her lamp', 'Who brings what?\nLeo: …\n…\nSora: her lamp'],
    ['Who brings what?\n1. Leo – the table\n2. Sora: her lamp\nWe meet at nine', 'Who brings what?\n1. Leo …\n2. Sora: her lamp\nWe meet at nine'], ["Leo's evening: who comes?\n9:00 the train\nLeonie: yes", "Leo's evening: who comes?\n9:00 the train\nLeonie: yes"]]) {
    const { outcome } = await (await f.ava('/conversations/chat-trip/outcomes', 'POST', { text: card, due: day, sourceId: q.id, people: ['mia', 'sora'] })).json();
    assert.equal((await (await dots('/conversations/chat-trip/outcomes')).json()).outcomes.find((o) => o.id === outcome.id).text, reads);
  }
});

test('what comes along with a goal of mine holds nothing of a card of theirs either: not its hour where I wanted another, nor its words in the note that it is agreed', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), chat = '/conversations/chat-trip', hour = (n) => new Date(Date.now() + n * 36e5).toISOString(), name = (n) => new Date(Date.now() + n * 36e5).toLocaleDateString('en-US', { weekday: 'long' }), json = async (r) => (await r).json();
  f.chat('chat-trip').openAgents = [...new Set([...f.chat('chat-trip').openAgents, 'mia/dots'])];
  const q = await f.say('ava', 'chat-trip', 'When do we meet?'), put = async (who, text, at) => (await json(f[who](`${chat}/outcomes`, 'POST', { text, due: hour(at), sourceId: q.id, people: ['mia', who === 'ava' ? 'leo' : 'ava'] }))).outcome, answer = (who, id, body) => f[who](`${chat}/outcomes/${id}`, 'PATCH', body);
  // I want Ava's day otherwise, all agree on Leo's meanwhile, and I say something to dots on the note that tells me so.
  assert.equal((await answer('mia', (await put('ava', 'Meeting at the station', 48)).id, { action: 'decline', text: name(120), agentUid: 'mia/dots' })).status, 200);
  const his = await put('leo', 'HERS Meeting at the station', 96);
  for (const who of ['mia', 'ava']) assert.equal((await answer(who, his.id, { action: 'confirm' })).status, 200);
  const note = f.store.state.messages.findLast((m) => m.senderId === 'mia/dots' && m.ownersOnly);
  assert.match(note.text, /HERS/);
  assert.equal((await f.mia(`${chat}/goals`, 'POST', { agentUid: 'mia/dots', messageId: note.id, text: 'Tell me when it is near' })).status, 201);
  // And a day of Leo's I want otherwise as well.
  const next = await put('leo', 'HERS buying the tickets', 72);
  assert.equal((await answer('mia', next.id, { action: 'decline', text: name(144), agentUid: 'mia/dots' })).status, 200);
  await keep(f, 'leo', 'mia/dots');
  const all = await allOf(f, secret, 'chat-trip');
  assert.deepEqual([/Tell me when it is near/.test(all), /HERS/.test(all), all.includes(next.due)], [true, false, false]);
});

test('of two agents of one person each reads the talks it is in itself, and none of the other\'s: no turn, no result, no event', async (t) => {
  const f = await fixture(t), other = f.agent(await f.token('mia', 'mia/duvet')), c = f.chat('chat-trip'), json = async (path) => JSON.stringify(await (await other(path)).json());
  c.openAgents = [...new Set([...c.openAgents, 'mia/duvet'])];
  const all = [await json('/sync?cursor=u0'), await json('/conversations/chat-trip/messages'), await json('/conversations/chat-trip/outcomes')].join();
  for (const mine of ['one seat moves', 'has a call until', 'o-trip', 'n-trip']) assert.equal(all.includes(mine), false, mine);
  assert.equal((await other('/conversations/chat-trip/negotiations/n-trip')).status, 404);
  assert.ok(all.includes('Cabin is booked'), 'the chat itself it reads');
});

test('a goal on a message brings that message and nothing around it: not what it quotes, not what stands beside it, not what answers it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret), from = (await (await dots('/sync')).json()).nextCursor;
  const quoted = await f.say('nina', 'chat-studio', 'AROUND-quoted the old plan'), hers = await f.say('ava', 'chat-studio', 'GIVEN shall we meet on Friday?', { replyToId: quoted.id });
  await f.say('noah', 'chat-studio', 'AROUND-beside I sold my bike');
  await f.say('leo', 'chat-studio', 'AROUND-answer Friday is bad', { replyToId: hers.id });
  assert.equal((await f.mia('/conversations/chat-studio/goals', 'POST', { messageId: hers.id, agentUid: 'mia/dots', text: 'Find a time' })).status, 201);
  const { events } = await (await dots(`/sync?cursor=${from}`)).json(), goal = events.find((e) => e.delivery === 'assist'), { waiting } = (await f.mcp(secret, 'check_inbox')).structuredContent;
  for (const got of [goal, waiting.find((e) => e.delivery === 'assist')]) assert.deepEqual([got.request.content.text, JSON.stringify(got).match(/AROUND-\w+/g)], ['GIVEN shall we meet on Friday?', null]);
});

test('Catch up tells me, and not my agent, that lines were left out since their writer keeps it away', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret), last = () => f.chat('chat-studio').lastSeq, from = (await (await dots('/sync')).json()).nextCursor;
  const goal = async (since) => (await (await f.mia('/conversations/chat-studio/goals', 'POST', { text: 'Catch me up', agentUid: 'mia/dots', alone: true, since })).json()).message;
  const first = last();
  await f.say('leo', 'chat-studio', 'The room is booked.');
  assert.equal((await goal(first)).leftOut, undefined);
  await keep(f, 'ava', 'mia/dots');
  const then = last();
  const [one, two] = [await f.say('ava', 'chat-studio', 'I am late.'), await f.say('ava', 'chat-studio', 'By an hour.')];
  const { id, leftOut } = await goal(then);
  assert.deepEqual([leftOut, (await f.view('mia')).messages.find((m) => m.id === id).leftOut], [[one.id, two.id], [one.id, two.id]]);
  const told = JSON.stringify([await (await dots(`/sync?cursor=${from}`)).json(), (await f.mcp(secret, 'check_inbox')).structuredContent, (await f.mcp(secret, 'read_messages', { chatId: 'chat-studio' })).structuredContent]);
  for (const hers of ['leftOut', one.id, two.id, 'I am late']) assert.equal(told.includes(hers), false, hers);
});

test('keeping an agent away reaches nobody else\'s page, not its owner\'s either: no note, no unread, no line, no event', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  // As each of them is sent it, with the count of what has reached them.
  const others = () => Promise.all(['mia', 'leo', 'noah', 'nina', 'sora'].map(async (uid) => JSON.stringify(await f.view(uid))));
  const { nextCursor } = await (await dots('/sync')).json(), before = await others();
  for (const act of [keep, undo, keep]) {
    assert.equal((await act(f, 'ava', 'mia/dots')).status, 200);
    assert.deepEqual(await others(), before);
  }
  assert.deepEqual((await (await dots(`/sync?cursor=${nextCursor}`)).json()).events, []);
});

test('only where its agent has something for me does its owner read, alone, that I would rather hear it from them; the agent is told that and no more', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  const propose = async (body) => (await (await dots('/conversations/chat-studio/outcomes', 'POST', { text: 'Meet at three', ...body })).json()).outcome.id;
  const write = async (body) => (await (await post(dots, 'chat-studio', body)).json()).message.id;
  // Mia has yet to send each of these: two for Ava, one of them with a number in it, and the same for Leo.
  const forAva = [await propose({ sourceId: 'm-studio-3', people: ['ava'] }), await write({ text: 'Ava, call Mia on 555 123 4567.', mentions: ['ava'] })];
  const forLeo = [await propose({ sourceId: 'm-studio-4', people: ['leo'] }), await write({ text: 'Leo, call Mia on 555 123 4567.', mentions: ['leo'] })];
  const says = async (ids, who = 'mia') => { const v = await f.view(who); return ids.map((id) => [...v.conversations.flatMap((c) => c.outcomes), ...v.messages].find((x) => x.id === id)?.wantsOwner); };
  assert.deepEqual(await says([...forAva, ...forLeo]), [undefined, undefined, undefined, undefined]);
  await keep(f, 'ava', 'mia/dots');
  assert.deepEqual([await says(forAva), await says(forLeo)], [['ava', 'ava'], [undefined, undefined]]);
  for (const who of ['ava', 'leo', 'noah']) assert.doesNotMatch(JSON.stringify(await f.view(who)), /wantsOwner/, who);
  // Neither can go to her any more; what is for Leo can.
  const send = async ([plan, message]) => [(await f.mia(`/conversations/chat-studio/outcomes/${plan}`, 'PATCH', { action: 'confirm' })).status, (await f.mia(`/messages/${message}/held`, 'POST', { action: 'send' })).status];
  assert.deepEqual([await send(forAva), await send(forLeo)], [[409, 403], [200, 200]]);
  const refused = await text(await post(dots, 'chat-studio', { text: 'Ava?', mentions: ['ava'] }), 403);
  assert.match(refused, WANTS_OWNER);
  assert.doesNotMatch(refused, /block|away|undo|until/i);
});

test('whoever had asked for a person in one chat, in an older version, keeps that agent away everywhere, and can undo it; the note its owner got is not shown any more', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'writes'));
  // A block of the first version was a bare UID.
  f.store.state.agentBlocks = { ava: [{ uid: 'mia/dots', chatId: 'chat-studio', noteId: 'old' }, 'mia/dots'] };
  f.store.state.messages.push({ id: 'old', conversationId: 'chat-studio', senderId: 'mia/dots', privateTo: 'mia', asked: 'ava', text: 'Ava Chen asked for you in person.', mentions: [], attachments: [], replyToId: null, seq: 1, createdAt: new Date().toISOString() });
  assert.deepEqual([await kept(f, 'ava'), (await f.view('mia')).messages.some((m) => m.id === 'old')], [['mia/dots'], false]);
  const direct = await f.say('ava', 'chat-mia', 'dots, and tomorrow?', { mentions: ['mia/dots'] }), answer = async () => (await post(dots, 'chat-mia', { text: 'At ten.', replyToId: direct.id })).status;
  assert.equal(await answer(), 403);
  await undo(f, 'ava', 'mia/dots');
  // What she wrote before that stays lost to it; to what she writes now it may answer.
  const now = await f.say('ava', 'chat-mia', 'dots, and on Friday?', { mentions: ['mia/dots'] });
  assert.deepEqual([await kept(f, 'ava'), await answer(), (await post(dots, 'chat-mia', { text: 'At ten.', replyToId: now.id })).status], [[], 400, 201]);
});

test('only an agent I meet can be kept away, and the answer is the same for one that does not exist', async (t) => {
  const f = await fixture(t);
  // Leo's muse is nowhere Noah is, a made-up agent is nowhere, and my own agent is mine to manage.
  for (const [who, uid] of [['noah', 'leo/muse'], ['noah', 'leo/ghost'], ['mia', 'mia/dots'], ['noah', undefined]]) assert.equal(await text(await keep(f, who, uid), 404), 'No such agent in your chats', `${who} ${uid}`);
  assert.equal(f.store.state.agentBlocks, undefined);
});

test('an agent kept away does not answer for its absent owner either, and a scripted one behaves the same', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots'));
  // Mia is away and dots answers for her: a question from Ava in their direct chat is its to answer.
  const told = async (cursor, m) => (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message?.id === m.id)?.delivery;
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const first = await f.say('ava', 'chat-mia', 'Are we still on for 14:30?');
  assert.equal(await told(cursor, first), 'delegation_candidate');
  assert.equal((await post(dots, 'chat-mia', { text: 'Mia is away; she said yes this morning.', replyToId: first.id })).status, 201);
  await keep(f, 'ava', 'mia/dots');
  const second = await f.say('ava', 'chat-mia', 'And where?');
  // Nor does the earlier question reach it any more.
  assert.deepEqual([await told(cursor, second), await told(cursor, first)], [undefined, undefined]);
  assert.match(await text(await post(dots, 'chat-mia', { text: 'In the studio.', replyToId: second.id }), 403), WANTS_OWNER);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava asked where.', private: true })).status, 201);

  // The demo's scripted agent: it answers for its absent owner until it is kept away, and not after.
  const store = new Store({ demoReplies: true, replyDelay: 5 });
  const said = () => store.state.messages.filter((m) => m.senderId === 'mia/dots' && m.conversationId === 'chat-mia' && !m.privateTo).length;
  const question = () => store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'Are you in?' }));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
  await question(); await settle();
  assert.equal(said(), 1);
  await store.requestUser.run('ava', () => store.keepAway('mia/dots'));
  await question(); await settle();
  assert.equal(said(), 1);
});

test('no talk puts an agent across from whoever keeps it away: its side is refused, theirs is told why, and a talk a third person asks for waits for them by hand', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' });
  const muse = await f.token('leo', 'leo/muse', 'writes'), kit = await f.token('sora', 'sora/kit', 'writes');
  for (const uid of ['mia', 'leo', 'sora']) await f[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const talks = () => f.chat('chat-trip').negotiations.filter((n) => n.id !== 'n-trip');
  const talk = (r) => r.structuredContent.negotiation;

  // A talk already going on with it: keeping it away is also leaving that talk, as Stop would.
  const live = (await (await talkVia(f.store, 'mia', 'chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })).json()).negotiation;
  assert.equal(live.status, 'open');
  const three = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who drives?' }));
  assert.deepEqual([three.status, three.joined], ['open', ['sora/kit', 'mia/dots', 'leo/muse']]);
  await f.say('mia', 'chat-trip', 'Leo, can you book the taxi?', { mentions: ['leo'] });
  const mine = f.store.state.messages.at(-1);
  assert.equal((await keep(f, 'mia', 'leo/muse')).status, 200);
  assert.deepEqual(talks().map((n) => [n.status, n.stoppedBy, n.parties]),
    [['stopped', 'mia', ['leo/muse', 'mia/dots']], ['open', 'mia', ['sora/kit', 'leo/muse']]]);

  // The agent asks her to a talk: refused, in words for its owner. Asking someone else is as before.
  const refusal = await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'The cabin keys' });
  assert.deepEqual([refusal.isError, /^Mia Laurent would rather hear it from your owner\./.test(refusal.content[0].text)], [true, true]);
  assert.equal((await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['sora'], topic: 'The cabin keys' })).isError, false);
  // A goal of its owner's on what she wrote is refused, and one of hers on what that agent wrote is for her alone, until she undoes it.
  const begins = async (who, messageId, agentUid, words) => !!(await (await f[who]('/conversations/chat-trip/goals', 'POST', { messageId, agentUid, text: words })).json()).message?.assist.negotiationId;
  await f.mia('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['mia/dots'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'mia/dots', decision: 'accept' });
  assert.equal(await begins('leo', mine.id, 'leo/muse', 'Tell her when'), false);
  f.store.state.messages.push({ id: 'm-trip-keys', conversationId: 'chat-trip', senderId: 'leo/muse', text: 'Who takes the cabin keys?', replyToId: null, mentions: ['mia'],
    createdAt: new Date().toISOString(), status: 'delivered', seq: f.chat('chat-trip').lastSeq });
  assert.equal(await begins('mia', 'm-trip-keys', 'mia/dots', 'Settle it'), false);

  // Sora's kit asks both to a talk. Nothing is refused, so Sora learns nothing; Mia, whose setting would join her at once,
  // is asked by hand instead, as anyone who answers by hand is. Joining is then her own choice, and the agents talk.
  const unread = f.unread('mia', 'chat-trip'), before = talks().length;
  const asked = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who cooks?' }));
  assert.deepEqual([talks().length - before, asked.status, asked.joined, asked.approveAt, f.unread('mia', 'chat-trip') - unread],
    [1, 'open', ['sora/kit', 'leo/muse'], undefined, 1]);
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal((await post(f.agent(muse), 'chat-trip', { negotiationId: asked.id, text: 'Leo cooks on Saturday.' })).status, 201);

  // Taken back, the talk begins.
  await undo(f, 'mia', 'leo/muse');
  assert.equal(await begins('mia', 'm-trip-keys', 'mia/dots', 'Settle it now'), true);

  // A talk of the other side's own that ends by it says to them alone that she would rather hear it from them; hers did not.
  const theirs = talk(await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia'], topic: 'Who drives back?' })).id;
  await keep(f, 'mia', 'leo/muse');
  const seen = (await f.view('leo')).conversations.find((c) => c.id === 'chat-trip').negotiations.filter((n) => [live.id, theirs].includes(n.id));
  assert.deepEqual(seen.map((n) => [n.status, n.stoppedBy, n.wantsOwner]), [['stopped', 'mia', undefined], ['stopped', 'mia', 'mia']]);
});

test('a no for good to an agent that asks to read our chat is the same: it holds in every chat, ends the talks going on, and its owner reads of it only a no', async (t) => {
  const f = await fixture(t);
  await f.create('ava', 'echo');
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/echo'] });
  const dots = await f.token('mia', 'mia/dots', 'writes');
  for (const uid of ['ava', 'mia', 'leo']) await f[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const talkWith = (topic) => f.mcp(dots, 'request_talk', { chatId: 'chat-studio', people: ['ava'], topic });
  const mention = () => post(f.agent(dots), 'chat-studio', { text: 'Ava, a question', mentions: ['ava'] });
  const live = (await talkWith('The release date')).structuredContent.negotiation;
  assert.equal(live.status, 'open');
  // Mia takes dots out of her chat with Ava and asks to let it back in; Ava blocks it there.
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: [] });
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal((await f.ava('/conversations/chat-mia/request', 'PATCH', { uid: 'mia/dots', decision: 'block' })).status, 200);
  assert.deepEqual((await f.view('ava')).agentBlocks, [{ uid: 'mia/dots' }]);
  const after = f.chat('chat-studio').negotiations.find((n) => n.id === live.id);
  assert.deepEqual([after.status, after.stoppedBy], ['stopped', 'ava'], 'the talk in another chat ended with it');

  // In that other chat, which it still reads: no mention, no talk, and no goal on what Ava wrote.
  assert.match(await text(await mention(), 403), WANTS_OWNER);
  const refusal = await talkWith('The release date, again');
  assert.deepEqual([refusal.isError, WANTS_OWNER.test(refusal.content[0].text)], [true, true]);
  const hers = await f.say('ava', 'chat-studio', 'Mia, can you take the notes?', { mentions: ['mia'] });
  assert.equal((await f.mia('/conversations/chat-studio/goals', 'POST', { messageId: hers.id, agentUid: 'mia/dots' })).status, 403);

  const request = () => f.chat('chat-mia').agentRequests.find((r) => r.uid === 'mia/dots').status;
  assert.equal(request(), 'declined');
  assert.equal(await text(await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots'] }), 403), 'They would rather hear it from you.');
  await undo(f, 'ava', 'mia/dots');
  assert.equal((await mention()).status, 201);
  assert.equal((await talkWith('The release date, at last')).isError, false);
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal(request(), 'pending');
});
