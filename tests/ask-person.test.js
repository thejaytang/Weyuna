import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from './world.js';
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
  f.agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` });
  let id = 0;
  f.mcp = async (secret, name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result;
  f.create = async (owner, name) => (await (await f[owner]('/agents', 'POST', { action: 'create', name })).json()).token;
  f.token = async (owner, uid, tier) => {
    if (tier) await f[owner]('/agents', 'POST', { action: 'tier', uid, tier });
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
    assert.deepEqual([line?.senderId, line?.system.uid, line?.text, more.length], ['mia', 'mia/dots', "Mia Laurent's dots no longer reads this chat.", 0], `${who} sees one line`);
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
  assert.deepEqual([seen.system, seen.sender.uid], [{ kind: 'left', uid: 'mia/dots' }, 'mia']);
  // It is the chat's line, not a request from dots: nobody can hand it to an agent.
  const line = f.lines(await f.view('leo'), 'chat-studio')[0];
  assert.equal((await f.leo('/conversations/chat-studio/negotiations', 'POST', { messageId: line.id, agentUid: 'leo/muse' })).status, 400);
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
  for (const who of ['ava', 'leo', 'sora']) assert.deepEqual(await lines(who, 'chat-trip'), [['sora', 'sora/kit', "Sora Kim's kit can now read this chat."]], who);
  assert.deepEqual([await lines('noah', 'chat-trip'), f.unread('leo', 'chat-trip') - unread.leo], [[], 0]);
  // The group's owner needs nobody's approval for their own agent: the line comes with it.
  await f.create('ava', 'echo');
  await f.ava('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['ava/echo'] });
  assert.equal((await lines('leo', 'chat-trip')).length, 2);
});

test('in a chat of two the line comes when the other person agrees, once for both, whoever asked: its owner, or the agent itself', async (t) => {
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
  // One that may write to people opens the chat itself.
  const dots = f.agent(await f.token('mia', 'mia/dots', 'contact')), { conversationId: id } = await (await dots('/direct', 'POST', { peerUid: 'noah' })).json();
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
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots', 'speak')), muse = f.agent(await f.token('leo', 'leo/muse', 'speak'));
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
  assert.deepEqual([line.senderId, line.system, line.text, more.length], ['ava', { kind: 'left', uid: 'mia/dots' }, "Ava Chen no longer lets Mia Laurent's dots read this chat.", 0]);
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
    ["Casey Lin joined with Ava Chen's invite link.", true]);
});

// --- Ask for the person -----------------------------------------------------------------------------------------------

const ask = (f, who, chat, uid, undo) => f[who](`/conversations/${chat}/ask`, 'POST', { uid, ...(undo && { undo: true }) });
const kept = async (f, who) => (await f.view(who)).agentBlocks;
const PAUSED = /^Ava Chen asked for your owner in person in this chat\. Until your owner writes there, or Ava Chen takes it back, you cannot .+ Tell your owner$/;
let sends = 0;
const post = (agent, chat, body) => agent(`/conversations/${chat}/messages`, 'POST', { clientMessageId: `s${++sends}`, ...body });

test('asking for the person keeps that agent away from the asker in that chat, tells its owner alone, and nobody else learns of it', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots', 'speak'));
  await f.create('ava', 'pip');
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pip'] });
  const pip = f.agent(await f.token('ava', 'ava/pip', 'speak'));
  const fromPip = (await (await post(pip, 'chat-studio', { text: 'Ava is free after three.' })).json()).message;
  const secret = (await (await f.ava('/conversations/chat-studio/assist', 'POST', { agentUid: 'ava/pip', kind: 'ask', text: 'What did I miss?' })).json()).message;
  const others = () => ['leo', 'noah', 'nina', 'sora'].map((uid) => JSON.stringify(f.store.snapshot(uid)));
  const hidden = await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400);
  const before = others(), unread = f.unread('mia', 'chat-studio'), mentions = f.store.chatPrefs(f.chat('chat-studio'), 'mia').mentions || 0;

  assert.equal((await ask(f, 'ava', 'chat-studio', 'mia/dots')).status, 200);
  assert.deepEqual(await kept(f, 'ava'), [{ uid: 'mia/dots', chatId: 'chat-studio' }]);
  // Its owner is told in that chat, by a note only she reads, which counts as unread and as a mention. Asking twice adds nothing.
  await ask(f, 'ava', 'chat-studio', 'mia/dots');
  const notes = (await f.view('mia')).messages.filter((m) => m.asked);
  assert.deepEqual(notes.map((m) => [m.conversationId, m.senderId, m.privateTo, m.asked, m.text]),
    [['chat-studio', 'mia/dots', 'mia', 'ava', 'Ava Chen asked for you in person. Until you write in this chat yourself, no agent of yours will answer or mention Ava Chen here.']]);
  assert.deepEqual([f.unread('mia', 'chat-studio') - unread, f.store.chatPrefs(f.chat('chat-studio'), 'mia').mentions - mentions], [1, 1]);
  // Nobody else in the group holds anything new: not the note, not the pause, and the asker does not see the note either.
  assert.deepEqual(others(), before);
  assert.deepEqual([(await f.view('ava')).messages.filter((m) => m.asked), (await f.view('mia')).agentBlocks], [[], []]);

  // What Ava writes asks nothing of dots, even a mention; an answer to her, to her agent, or a mention of either is refused.
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const mention = await f.say('ava', 'chat-studio', 'dots, when is Mia free?', { mentions: ['mia/dots'] });
  const event = (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message?.id === mention.id);
  assert.equal(event.delivery, 'context');
  for (const body of [{ text: 'At three.', replyToId: mention.id }, { text: 'At three.', replyToId: 'm-studio-3' }, { text: 'Ava, at three.', mentions: ['ava'] },
    { text: 'Noted.', replyToId: fromPip.id }, { text: 'pip, at three.', mentions: ['ava/pip'] }]) {
    assert.match(await text(await post(dots, 'chat-studio', body), 403), PAUSED);
  }
  assert.match(await text(await dots('/conversations/chat-studio/outcomes', 'POST', { kind: 'plan', text: 'Meet at three', sourceId: 'm-studio-3' }), 403), PAUSED);
  // A message dots cannot read is refused exactly as before, so the refusal never tells it who wrote one.
  assert.equal(await text(await post(dots, 'chat-studio', { text: 'About that.', replyToId: secret.id }), 400), hidden);

  // Toward everyone else, and toward its owner, it goes on as before; and it is kept away in this chat only.
  for (const body of [{ text: 'Notes are in the doc.' }, { text: 'Thanks, Leo.', replyToId: 'm-studio-4' }, { text: 'Leo, noted.', mentions: ['leo'] },
    { text: 'Ava asked when you are free.', replyToId: mention.id, private: true }]) {
    assert.equal((await post(dots, 'chat-studio', body)).status, 201, JSON.stringify(body));
  }
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', { kind: 'plan', text: 'Ship on Friday', sourceId: 'm-studio-4' })).status, 202);
  const direct = await f.say('ava', 'chat-mia', 'dots, and tomorrow?', { mentions: ['mia/dots'] });
  assert.equal((await post(dots, 'chat-mia', { text: 'Tomorrow at ten.', replyToId: direct.id })).status, 201);
});

test('only an agent the person meets in the chat can be asked about, and the answer is the same for one that does not exist', async (t) => {
  const f = await fixture(t);
  const refusals = [];
  // Leo's muse does not read Product Studio, a made-up agent is nowhere, and my own agent is mine to manage.
  for (const [who, chat, uid] of [['ava', 'chat-studio', 'leo/muse'], ['ava', 'chat-studio', 'leo/ghost'], ['mia', 'chat-studio', 'mia/dots'], ['sora', 'chat-studio', 'mia/dots'], ['ava', 'chat-design', 'mia/dots']]) {
    const response = await ask(f, who, chat, uid);
    refusals.push(response.status === 404 && (await response.json()).error);
  }
  assert.deepEqual(new Set(refusals.slice(0, 3)), new Set(['No such agent in this chat']));
  assert.deepEqual(refusals.slice(3), ['Chat not found', 'No such agent in this chat']);
  assert.equal(f.store.state.agentBlocks, undefined);
});

test('the pause ends, and the owner\'s note goes, when the owner writes in that chat themselves or the asker takes it back', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots'));
  const answers = async () => {
    const m = await f.say('ava', 'chat-studio', 'dots, any news?', { mentions: ['mia/dots'] });
    return (await post(dots, 'chat-studio', { text: 'None yet.', replyToId: m.id })).status;
  };
  await ask(f, 'ava', 'chat-studio', 'mia/dots');
  assert.equal(await answers(), 403);
  // Not by what the owner does elsewhere, nor by asking her own agent something in private.
  await f.say('mia', 'chat-mia', 'On my way.');
  await f.mia('/conversations/chat-studio/assist', 'POST', { agentUid: 'mia/dots', kind: 'catchup' });
  const note = (await f.view('mia')).messages.find((m) => m.asked), cursor = (await (await dots('/sync')).json()).nextCursor;
  assert.deepEqual([await answers(), (await kept(f, 'ava')).length, !!note], [403, 1, true]);

  // Her message is announced as one; the note, which said "Until you write in this chat", goes with it, for her agent too.
  await f.say('mia', 'chat-studio', 'I am here, Ava.');
  assert.deepEqual([await kept(f, 'ava'), await answers(), (await f.view('mia')).messages.filter((m) => m.asked)], [[], 201, []]);
  const events = (await (await dots(`/sync?cursor=${cursor}`)).json()).events;
  assert.ok(events.some((e) => e.type === 'message.deleted' && e.message.id === note.id));

  // Asked again and taken back: the agent answers again, and the owner's note is gone with it.
  await ask(f, 'ava', 'chat-studio', 'mia/dots');
  assert.equal((await f.view('mia')).messages.filter((m) => m.asked).length, 1);
  assert.equal((await ask(f, 'ava', 'chat-studio', 'mia/dots', true)).status, 200);
  assert.deepEqual([await kept(f, 'ava'), (await f.view('mia')).messages.filter((m) => m.asked), await answers()], [[], [], 201]);
  // Taking back what was never asked changes nothing.
  assert.equal((await ask(f, 'ava', 'chat-studio', 'mia/dots', true)).status, 200);

  // A message the owner forwards into the chat is her writing there too.
  await ask(f, 'ava', 'chat-studio', 'mia/dots');
  await f.mia('/messages/m-mia-1/forward', 'POST', { conversationId: 'chat-studio' });
  assert.deepEqual([await kept(f, 'ava'), (await f.view('mia')).messages.filter((m) => m.asked)], [[], []]);

  // Each person who asked is answered by the one message, and a note she dismissed herself is not in the way.
  await ask(f, 'ava', 'chat-studio', 'mia/dots');
  await ask(f, 'leo', 'chat-studio', 'mia/dots');
  const [first] = (await f.view('mia')).messages.filter((m) => m.asked);
  assert.equal((await f.mia(`/messages/${first.id}`, 'DELETE')).status, 200);
  await f.say('mia', 'chat-studio', 'Here for you both.');
  assert.deepEqual([await kept(f, 'ava'), await kept(f, 'leo'), (await f.view('mia')).messages.filter((m) => m.asked)], [[], [], []]);
});

test('a paused agent does not answer for its absent owner either, says nothing in a direct chat, and a scripted one behaves the same', async (t) => {
  const f = await fixture(t);
  const dots = f.agent(await f.token('mia', 'mia/dots'));
  // Mia is away and dots answers for her: a question from Ava in their direct chat is its to answer.
  const told = async (cursor, m) => (await (await dots(`/sync?cursor=${cursor}`)).json()).events.find((e) => e.message?.id === m.id).delivery;
  const cursor = (await (await dots('/sync')).json()).nextCursor;
  const first = await f.say('ava', 'chat-mia', 'Are we still on for 14:30?');
  assert.equal(await told(cursor, first), 'delegation_candidate');
  assert.equal((await post(dots, 'chat-mia', { text: 'Mia is away; she said yes this morning.', replyToId: first.id })).status, 201);
  await ask(f, 'ava', 'chat-mia', 'mia/dots');
  const second = await f.say('ava', 'chat-mia', 'And where?');
  // Nor is the earlier question its to answer any more.
  assert.deepEqual([await told(cursor, second), await told(cursor, first)], ['context', 'context']);
  assert.match(await text(await post(dots, 'chat-mia', { text: 'In the studio.', replyToId: second.id }), 403), PAUSED);
  // Allowed to speak unprompted, it still has nobody but Ava to speak to here.
  await f.mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  assert.match(await text(await post(dots, 'chat-mia', { text: 'One more thing.' }), 403), PAUSED);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava asked where.', private: true })).status, 201);

  // The demo's scripted agent: it answers for its absent owner until they are asked for, and not after.
  const store = new Store({ demoReplies: true, replyDelay: 5 });
  const said = () => store.state.messages.filter((m) => m.senderId === 'mia/dots' && m.conversationId === 'chat-mia' && !m.privateTo).length;
  const question = () => store.requestUser.run('ava', () => store.sendMessage('chat-mia', { text: 'Are you in?' }));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
  await question(); await settle();
  assert.equal(said(), 1);
  await store.requestUser.run('ava', () => store.askForOwner('chat-mia', { uid: 'mia/dots' }));
  await question(); await settle();
  assert.equal(said(), 1);
});

test('no talk puts a paused agent across from the asker: its side is refused, the asker cannot hand its request off, and a talk a third person asks for waits for the asker by hand', async (t) => {
  const f = await fixture(t);
  await f.create('sora', 'kit');
  await f.sora('/conversations/chat-trip/agents', 'PATCH', { openAgents: ['sora/kit'] });
  await f.ava('/conversations/chat-trip/request', 'PATCH', { uid: 'sora/kit', decision: 'accept' });
  const muse = await f.token('leo', 'leo/muse', 'speak'), kit = await f.token('sora', 'sora/kit', 'speak');
  for (const uid of ['mia', 'leo', 'sora']) await f[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const talks = () => f.chat('chat-trip').negotiations.filter((n) => n.id !== 'n-trip');
  const talk = (r) => r.structuredContent.negotiation;

  // A talk already going on with it: asking for the person is also leaving that talk, as Stop would.
  const live = (await (await f.mia('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-pay', agentUid: 'mia/dots' })).json()).negotiation;
  assert.equal(live.status, 'open');
  const three = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who drives?' }));
  assert.deepEqual([three.status, three.joined], ['open', ['sora/kit', 'mia/dots', 'leo/muse']]);
  await f.say('mia', 'chat-trip', 'Leo, can you book the taxi?', { mentions: ['leo'] });
  const mine = f.store.state.messages.at(-1);
  assert.equal((await ask(f, 'mia', 'chat-trip', 'leo/muse')).status, 200);
  assert.deepEqual(talks().map((n) => [n.status, n.stoppedBy, n.parties]),
    [['stopped', 'mia', ['leo/muse', 'mia/dots']], ['open', 'mia', ['sora/kit', 'leo/muse']]]);

  // The agent asks her to a talk: refused, in words for its owner. Asking someone else is as before.
  const refusal = await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'sora'], topic: 'The cabin keys' });
  assert.deepEqual([refusal.isError, /^Mia Laurent asked for your owner in person in this chat\./.test(refusal.content[0].text)], [true, true]);
  assert.equal((await f.mcp(muse, 'request_talk', { chatId: 'chat-trip', people: ['sora'], topic: 'The cabin keys' })).isError, false);
  // Its owner hands her request to it: refused, and he is told to answer himself.
  assert.equal(await text(await f.leo('/conversations/chat-trip/negotiations', 'POST', { messageId: mine.id, agentUid: 'leo/muse' }), 403),
    'They asked for you in person, or blocked your agent, so it cannot take this. Answer it yourself.');
  // She hands a request of that agent to her own: refused until she takes the asking back.
  f.store.state.messages.push({ id: 'm-trip-keys', conversationId: 'chat-trip', senderId: 'leo/muse', text: 'Who takes the cabin keys?', replyToId: null, mentions: ['mia'],
    createdAt: new Date().toISOString(), status: 'delivered', seq: f.chat('chat-trip').lastSeq });
  assert.match(await text(await f.mia('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-keys', agentUid: 'mia/dots' }), 409), /^You asked for the owner of this agent in person/);

  // Sora's kit asks both to a talk. Nothing is refused, so Sora learns nothing; Mia, whose setting would join her at once,
  // is asked by hand instead, as anyone who answers by hand is. Joining is then her own choice, and the agents talk.
  const unread = f.unread('mia', 'chat-trip'), before = talks().length;
  const asked = talk(await f.mcp(kit, 'request_talk', { chatId: 'chat-trip', people: ['mia', 'leo'], topic: 'Who cooks?' }));
  assert.deepEqual([talks().length - before, asked.status, asked.joined, asked.approveAt, f.unread('mia', 'chat-trip') - unread],
    [1, 'open', ['sora/kit', 'leo/muse'], undefined, 1]);
  assert.equal((await f.mia(`/conversations/chat-trip/negotiations/${asked.id}`, 'PATCH', { action: 'approve' })).status, 200);
  assert.equal((await post(f.agent(muse), 'chat-trip', { negotiationId: asked.id, text: 'Leo cooks on Saturday.' })).status, 201);

  // Taken back, the hand-off goes through.
  await ask(f, 'mia', 'chat-trip', 'leo/muse', true);
  assert.equal((await f.mia('/conversations/chat-trip/negotiations', 'POST', { messageId: 'm-trip-keys', agentUid: 'mia/dots' })).status, 201);
});

test('a block holds in every chat and in talks, ends the talks going on, is only its maker\'s to undo, and undoing it lets the owner ask again', async (t) => {
  const f = await fixture(t);
  await f.create('ava', 'echo');
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/echo'] });
  const dots = await f.token('mia', 'mia/dots', 'speak');
  for (const uid of ['ava', 'mia', 'leo']) await f[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const talkWith = (topic) => f.mcp(dots, 'request_talk', { chatId: 'chat-studio', people: ['ava'], topic });
  const mention = () => post(f.agent(dots), 'chat-studio', { text: 'Ava, a question', mentions: ['ava'] });
  const live = (await talkWith('The release date')).structuredContent.negotiation;
  assert.equal(live.status, 'open');
  // Mia takes dots out of her chat with Ava and asks to let it back in; Ava blocks it there.
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: [] });
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal((await f.ava('/conversations/chat-mia/request', 'PATCH', { uid: 'mia/dots', decision: 'block' })).status, 200);
  assert.deepEqual((await f.view('ava')).agentBlocks, [{ uid: 'mia/dots', stopped: true }], 'and her entry says a talk was stopped by it');
  const after = f.chat('chat-studio').negotiations.find((n) => n.id === live.id);
  assert.deepEqual([after.status, after.stoppedBy], ['stopped', 'ava'], 'the talk in another chat ended with it');

  // In that other chat, which it still reads: no mention, no talk, no hand-off of Ava's request to it.
  assert.match(await text(await mention(), 403), /^Ava Chen has blocked you\./);
  const refusal = await talkWith('The release date, again');
  assert.deepEqual([refusal.isError, /^Ava Chen has blocked you\./.test(refusal.content[0].text)], [true, true]);
  const hers = await f.say('ava', 'chat-studio', 'Mia, can you take the notes?', { mentions: ['mia'] });
  await text(await f.mia('/conversations/chat-studio/negotiations', 'POST', { messageId: hers.id, agentUid: 'mia/dots' }), 403);
  // Mia writing in the chat ends an asking for her, not a block; and nobody else can undo Ava's.
  await f.say('mia', 'chat-mia', 'Sorry about that.');
  assert.equal((await f.leo('/blocks/mia%2Fdots', 'DELETE')).status, 200);
  assert.equal((await mention()).status, 403);

  const request = () => f.chat('chat-mia').agentRequests.find((r) => r.uid === 'mia/dots').status;
  assert.equal(request(), 'blocked');
  assert.equal((await f.ava('/blocks/mia%2Fdots', 'DELETE')).status, 200);
  assert.deepEqual([(await f.view('ava')).agentBlocks, request()], [[], 'declined']);
  assert.equal((await mention()).status, 201);
  assert.equal((await talkWith('The release date, at last')).isError, false);
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/dots'] });
  assert.equal(request(), 'pending');

  // A block saved before lists named chats is a bare UID, and is undone the same way.
  f.store.state.agentBlocks.ava = ['mia/dots'];
  assert.equal((await mention()).status, 403);
  await f.ava('/blocks/mia%2Fdots', 'DELETE');
  assert.equal((await mention()).status, 201);
});
