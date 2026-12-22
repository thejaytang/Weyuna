import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// The defences that hold whatever an agent does: untrusted text never meets private context with something sent or shown
// on its own. Leo's muse and Mia's dots talk in Alpine Weekend (chat-trip); Ava and Sora are in the chat and in no talk.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), sora: 's'.repeat(43) };
const PHONE = '+44 20 7946 0958', ADDRESS = '12 Baker Street';

async function fixture(t) {
  const store = new Store({ demoReplies: false });
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const people = {};
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    people[uid] = async (path, method, body) => {
      const r = await send(`/api${path}`, method, body, { cookie });
      return { ...(await r.json().catch(() => ({}))), status: r.status };
    };
  }
  // An agent's own client: the agent API, and the MCP tools with the same token.
  let id = 0;
  const agent = async (owner, uid) => {
    const { token } = await people[owner]('/agents', 'POST', { action: 'rotate', uid }), auth = { authorization: `Bearer ${token}` };
    const api = async (path, method, body) => {
      const r = await send(`/api/agent/v1${path}`, method, body, auth);
      return { ...(await r.json()), status: r.status };
    };
    const tool = async (name, args = {}) => {
      const { result } = await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
        { ...auth, accept: 'application/json, text/event-stream' })).json();
      return result.isError ? { refused: result.content[0].text } : result.structuredContent;
    };
    return { api, tool, turn: (nid, text, key = text) => api('/conversations/chat-trip/messages', 'POST', { text, clientMessageId: key, negotiationId: nid }),
      read: (nid) => api(`/conversations/chat-trip/negotiations/${nid}`), conclude: (nid, body) => api(`/conversations/chat-trip/negotiations/${nid}/conclude`, 'POST', body) };
  };
  await people.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'speak' });
  for (const uid of ['leo', 'mia']) await people[uid]('/settings', 'PATCH', { agentTalks: 'now' });
  const muse = await agent('leo', 'leo/muse'), dots = await agent('mia', 'mia/dots');
  // Everything a person is sent: their snapshot, as text to search for what must not be there, and one talk in it.
  const sees = async (uid) => JSON.stringify(await people[uid]('/bootstrap'));
  const card = async (uid, nid) => (await people[uid]('/bootstrap')).conversations.find((c) => c.id === 'chat-trip').negotiations?.find((n) => n.id === nid);
  const talk = async (topic = 'The taxi to the cabin') => (await muse.tool('request_talk', { chatId: 'chat-trip', people: ['mia'], topic })).negotiation;
  return { store, send, ...people, muse, dots, sees, card, talk };
}

const held = (f, nid) => f.store.state.messages.filter((m) => m.negotiationId === nid && m.held && !m.deleted);

test('a turn with personal details waits for its owner inside the talk: the other side sees none of it, the talk waits for that owner, and the agent adds nothing until they decide', async (t) => {
  const f = await fixture(t), { muse, dots } = f, n = await f.talk();
  assert.equal((await dots.turn(n.id, 'Mia can share a taxi from the station.')).status, 201);
  assert.equal((await muse.read(n.id)).negotiation.waitingFor, 'leo/muse');
  const deadline = (await f.card('leo', n.id)).deadline;

  const first = await muse.turn(n.id, `The driver is on ${PHONE}.`, 'h1');
  assert.deepEqual([first.status, first.held, first.message.held.reason], [201, true, 'a phone number']);
  assert.match(first.notice, /do not send it again/);
  assert.match(first.notice, /waitingFor names them/);
  // Mia, her agent, and the two who take no part read nothing of it by any route.
  for (const uid of ['mia', 'ava', 'sora']) assert.ok(!(await f.sees(uid)).includes('7946'), uid);
  assert.equal((await f.mia('/search?q=driver')).messages.length, 0);
  const theirs = await dots.read(n.id);
  assert.ok(!JSON.stringify([theirs, await dots.api('/sync?cursor=u0'), await dots.tool('check_inbox')]).includes('7946'));
  assert.deepEqual(theirs.messages.map((m) => m.sender.uid), ['mia/dots']);
  // The line that says who is waited for names Leo, for the people's card and for both agents.
  assert.deepEqual([(await f.card('mia', n.id)).heldFor, (await f.card('leo', n.id)).heldFor], [['leo'], ['leo']]);
  assert.deepEqual([theirs.negotiation.waitingFor, (await muse.read(n.id)).negotiation.waitingFor], ['leo', 'leo']);
  assert.equal((await muse.tool('check_inbox')).talks[0].waitingFor, 'leo');
  // Leo, and the agent that wrote it, read it as held; it is no turn yet, and the deadline runs on as it was.
  const mine = (await f.leo('/bootstrap')).messages.find((m) => m.id === first.message.id);
  assert.deepEqual([mine.privateTo, mine.held, mine.negotiationId], ['leo', { reason: 'a phone number' }, n.id]);
  assert.deepEqual((await muse.read(n.id)).messages.at(-1).held, { reason: 'a phone number' });
  assert.equal((await f.card('leo', n.id)).deadline, deadline);

  // The agent cannot send it again or add a turn after it; the same request again is the same held turn.
  for (const text of [`The driver is on ${PHONE}.`, 'Shall we say 14:00?']) {
    const again = await muse.turn(n.id, text, `again:${text}`);
    assert.equal(again.status, 409);
    assert.match(again.error, /held for your owner.*Send nothing more/);
  }
  assert.deepEqual(await muse.turn(n.id, `The driver is on ${PHONE}.`, 'h1').then((r) => [r.status, r.replay, r.held]), [200, true, true]);
  assert.equal(held(f, n.id).length, 1);
  // The other agent is not blocked by it.
  assert.equal((await dots.turn(n.id, 'Mia arrives at 13:40.')).status, 201);
  assert.equal((await dots.read(n.id)).negotiation.waitingFor, 'leo');

  // Discarded: nobody else ever saw it, the talk waits for muse's turn again, and muse is told and may send a new one.
  assert.equal((await f.leo(`/messages/${first.message.id}/held`, 'POST', { action: 'discard' })).status, 200);
  assert.equal((await f.card('mia', n.id)).heldFor, undefined);
  assert.equal((await dots.read(n.id)).negotiation.waitingFor, 'leo/muse');
  const told = (await muse.tool('check_inbox')).waiting.filter((e) => e.type === 'message.deleted');
  assert.deepEqual(told.map((e) => [e.message.id, e.message.content, e.message.held.decision]), [[first.message.id, null, 'discarded']]);
  assert.ok(!(await f.sees('mia')).includes('7946'));

  // Held again and sent this time: now Mia and her agent read it, as muse's turn that Leo released, and the turn moves on.
  const second = await muse.turn(n.id, `Leo will call the driver on ${PHONE}.`, 'h2');
  assert.equal(second.held, true);
  assert.equal((await f.leo(`/messages/${second.message.id}/held`, 'POST', { action: 'send' })).status, 200);
  const sent = (await f.mia('/bootstrap')).messages.find((m) => m.text.includes('7946'));
  assert.deepEqual([sent.senderId, sent.releasedBy, sent.negotiationId, sent.privateTo], ['leo/muse', 'leo', n.id, undefined]);
  const after = await dots.read(n.id);
  assert.deepEqual([after.negotiation.waitingFor, after.messages.at(-1).content.text], ['mia/dots', `Leo will call the driver on ${PHONE}.`]);
  assert.deepEqual((await muse.tool('check_inbox')).waiting.filter((e) => e.type === 'message.deleted').map((e) => e.message.held.decision), ['sent']);
  assert.equal((await muse.turn(n.id, 'Is 14:00 fine?')).status, 201);
});

test('the result an agent concludes a talk with passes through the hold: the talk stays open and waits for its owner, who sends it as the result or discards it', async (t) => {
  const f = await fixture(t), { muse, dots } = f, n = await f.talk();
  await dots.turn(n.id, 'Where shall they meet?');
  const result = await muse.conclude(n.id, { summary: `They meet at ${ADDRESS} at 19:00.`, kind: 'decision' });
  assert.deepEqual([result.status, result.held, result.negotiation.status, result.negotiation.waitingFor, result.message.held],
    [202, true, 'open', 'leo', { reason: 'a street address', concludes: 'decision' }]);
  assert.match(result.notice, /do not send it again/);
  // No card exists and Mia's side reads nothing of it; her card says the talk waits for Leo.
  assert.ok(!(await f.sees('mia')).includes('Baker'));
  assert.ok(!JSON.stringify([await dots.read(n.id), await dots.api('/sync?cursor=u0')]).includes('Baker'));
  assert.deepEqual([(await f.card('mia', n.id)).status, (await f.card('mia', n.id)).heldFor, (await f.card('mia', n.id)).outcomeId], ['open', ['leo'], undefined]);
  // While it waits the agent neither concludes with details again nor takes a turn; a result without them still ends the talk.
  assert.equal((await muse.conclude(n.id, { summary: `At ${ADDRESS}, then.` })).status, 409);
  assert.equal((await muse.turn(n.id, 'One more thing.')).status, 409);

  // Discarding leaves the talk open, as it was.
  assert.equal((await f.leo(`/messages/${result.message.id}/held`, 'POST', { action: 'discard' })).status, 200);
  assert.deepEqual([(await f.card('mia', n.id)).status, (await dots.read(n.id)).negotiation.waitingFor], ['open', 'leo/muse']);

  // Sending it concludes the talk with it: a decision both owners confirm, proposed by the agent.
  const again = await muse.conclude(n.id, { summary: `They meet at ${ADDRESS} at 19:00.`, kind: 'decision' });
  assert.equal((await f.mia(`/messages/${again.message.id}/held`, 'POST', { action: 'send' })).status, 404, 'only its owner releases it');
  assert.equal((await f.leo(`/messages/${again.message.id}/held`, 'POST', { action: 'send' })).status, 200);
  const done = await dots.read(n.id);
  assert.deepEqual([done.negotiation.status, done.outcome.kind, done.outcome.text, done.outcome.proposedBy, done.outcome.required, done.outcome.confirmedBy],
    ['concluded', 'decision', `They meet at ${ADDRESS} at 19:00.`, 'leo/muse', ['leo', 'mia'], []]);
  assert.equal(held(f, n.id).length, 0);
});

test('what is held when its talk ends can no longer be sent, and a result without details concludes at once', async (t) => {
  const f = await fixture(t), { muse, dots } = f, n = await f.talk();
  const waiting = await muse.conclude(n.id, { summary: `Meet at ${ADDRESS}.` });
  assert.equal(waiting.held, true);
  const plain = await dots.conclude(n.id, { summary: 'They meet at the station at 19:00.' });
  assert.deepEqual([plain.status, plain.held, plain.negotiation.status], [200, undefined, 'concluded']);
  assert.equal((await f.leo(`/messages/${waiting.message.id}/held`, 'POST', { action: 'send' })).status, 409);
  assert.equal((await f.card('leo', n.id)).heldFor, undefined);
  assert.ok(!(await f.sees('mia')).includes('Baker'));
});

test('an outcome an agent proposes passes through the hold: no card exists until its owner sends it, one such proposal at a time', async (t) => {
  const f = await fixture(t), { muse } = f;
  const body = { kind: 'plan', text: `Dinner at ${ADDRESS} on Friday at 19:00.`, sourceId: 'm-trip-ask', people: ['mia'], due: '2027-01-08T19:00:00.000Z' };
  const proposed = await muse.api('/conversations/chat-trip/outcomes', 'POST', body);
  assert.deepEqual([proposed.status, proposed.held, proposed.outcome, proposed.message.held.reason, proposed.message.held.proposes.kind], [202, true, undefined, 'a street address', 'plan']);
  assert.match(proposed.notice, /do not send it again/);
  for (const uid of ['mia', 'ava', 'sora']) assert.ok(!(await f.sees(uid)).includes('Baker'), uid);
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-trip').outcomes.length, 1);
  // The same through the MCP tool: a second one is refused while the first waits; a proposal without details is a card at once.
  assert.match((await muse.tool('propose_outcome', { chatId: 'chat-trip', ...body })).refused, /held for your owner/);
  assert.equal((await muse.tool('propose_outcome', { chatId: 'chat-trip', ...body, text: 'Dinner on Friday at 19:00.' })).outcome.status, 'proposed');
  // Leo reads it as a note of his own, quoting the message it is about; sending it proposes it as the agent's, for both to confirm.
  const mine = (await f.leo('/bootstrap')).messages.find((m) => m.id === proposed.message.id);
  assert.deepEqual([mine.privateTo, mine.replyToId, mine.senderId], ['leo', 'm-trip-ask', 'leo/muse']);
  assert.equal((await f.leo(`/messages/${proposed.message.id}/held`, 'POST', { action: 'send' })).status, 200);
  const o = (await f.mia('/bootstrap')).conversations.find((c) => c.id === 'chat-trip').outcomes.find((v) => v.text.includes('Baker'));
  assert.deepEqual([o.kind, o.proposedBy, o.required, o.confirmedBy, o.due, o.status], ['plan', 'leo/muse', ['leo', 'mia'], [], '2027-01-08T19:00:00.000Z', 'proposed']);
  // The MCP tool answers a held proposal in the same shape.
  const viaTool = await muse.tool('propose_outcome', { chatId: 'chat-trip', kind: 'decision', text: `Call ${PHONE} to book.`, sourceId: 'm-trip-ask', people: ['mia'] });
  assert.deepEqual([viaTool.held, viaTool.outcome, viaTool.message.held.proposes.kind], [true, undefined, 'decision']);
  assert.equal((await f.leo(`/messages/${viaTool.message.id}/held`, 'POST', { action: 'discard' })).status, 200);
  assert.ok(!(await f.sees('mia')).includes('7946'));
});

test('text an agent shows people before anyone approved anything carries no personal details: a talk topic and a join note are refused', async (t) => {
  const f = await fixture(t), { muse } = f;
  const asked = await muse.tool('request_talk', { chatId: 'chat-trip', people: ['mia'], topic: `Ring Leo on ${PHONE}` });
  assert.match(asked.refused, /The topic contains a phone number; leave it out/);
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.length, 1);
  await f.leo('/agents', 'POST', { action: 'tier', uid: 'leo/muse', tier: 'contact' });
  const direct = await muse.api('/direct', 'POST', { peerUid: 'sora', note: 'Write to leo@example.com' });
  assert.deepEqual([direct.status, direct.error], [400, 'The note contains an email address; leave it out, or let your owner share it themselves']);
  assert.equal((await muse.api('/direct', 'POST', { peerUid: 'sora', note: 'About the cabin keys' })).status, 200);
});
