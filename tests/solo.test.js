import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/store.js';
import { createApp } from '../server.js';

// Most people have no agent. When one of them asks me, my agent settles it with the person: it asks them in the chat, they
// answer as they answer anyone, and it proposes a result both confirm. Ava has no agent; Mia's dots and duvet are in their
// direct chat (chat-mia) and in Product Studio (chat-studio, with Noah, Nina and Leo), and in neither is Leo's muse. dots is
// at tier reply throughout unless a test says otherwise.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43), noah: 'n'.repeat(43) };
const HOUR = 3_600_000;

async function fixture(t, store = new Store({ demoReplies: false })) {
  const server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method = 'GET', body, headers = {}) => fetch(base + path, { method,
    headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const f = { store, send };
  // Mia is here. While she is away her delegate, dots, may answer for her: another rule, which one test below turns on.
  store.connections.set('mia', 1);
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    f[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie });
  }
  f.agent = (secret) => (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` });
  let id = 0;
  f.mcp = async (secret, name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result;
  // A token of its own makes a seeded agent a real client: nothing scripted answers for it.
  f.token = async (owner, uid) => (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  f.say = async (who, text, mentions, chat = 'chat-mia', extra = {}) =>
    (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, mentions, ...extra })).json()).message;
  f.handOff = (who, messageId, agentUid = 'mia/dots', chat = 'chat-mia', extra = {}) => f[who](`/conversations/${chat}/negotiations`, 'POST', { messageId, agentUid, ...extra });
  f.back = (who, messageId) => f[who](`/messages/${messageId}/handoff`, 'DELETE');
  f.view = async (who) => (await f[who]('/bootstrap')).json();
  f.live = (mid) => store.state.messages.find((m) => m.id === mid);
  f.requestFor = (mid) => store.state.messages.findLast((m) => m.assist?.kind === 'settle' && m.assist.targetId === mid);
  return f;
}

const post = (client, chat, body) => client(`/conversations/${chat}/messages`, 'POST', body);
const error = async (r) => (await r.json()).error;

test('a request from someone with no agent is handed to mine, which is asked to settle it with them; with an agent it is still a talk', async (t) => {
  const f = await fixture(t);
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  const r = await f.handOff('mia', ask.id), body = await r.json();
  // No talk: there is nobody for dots to talk with. Mia's owner-only request to dots says what to do and with whom.
  assert.equal(r.status, 201);
  assert.equal(body.negotiation, undefined);
  assert.deepEqual([body.message.privateTo, body.message.assist.kind, body.message.assist.agentUid, body.message.assist.targetId, body.message.assist.with],
    ['mia', 'settle', 'mia/dots', ask.id, 'ava']);
  const hours = (Date.parse(body.message.assist.deadline) - Date.now()) / HOUR;
  assert.ok(hours > 23.9 && hours <= 24, `24 hours by default: ${hours}`);
  assert.ok(!f.store.state.conversations.find((c) => c.id === 'chat-mia').negotiations?.length);
  // Everyone in the chat reads who has the request; only Mia has the request to her agent.
  const [ava, mia] = [await f.view('ava'), await f.view('mia')];
  assert.equal(ava.messages.find((m) => m.id === ask.id).handedTo, 'mia/dots');
  assert.equal(mia.messages.find((m) => m.id === ask.id).handedTo, 'mia/dots');
  assert.ok(mia.messages.some((m) => m.id === body.message.id) && !ava.messages.some((m) => m.assist));
  assert.ok(!JSON.stringify(ava).includes('Settle this with'));

  // Leo has muse, so his request is still a talk between the two agents.
  const leos = await f.say('leo', 'Mia, can you take the release notes?', ['mia'], 'chat-studio');
  const talk = (await (await f.handOff('mia', leos.id, 'mia/dots', 'chat-studio')).json()).negotiation;
  assert.deepEqual([talk.parties, f.live(leos.id).handedTo], [['leo/muse', 'mia/dots'], undefined]);

  // Not a request to me from someone else: a reply, my own message, one that asks nobody or someone else.
  const mine = await f.say('mia', 'Ava, and the slides?', ['ava']);
  const reply = await f.say('ava', 'Mia, and Monday?', ['mia'], 'chat-mia', { replyToId: 'm-mia-1' });
  const plain = await f.say('ava', 'The review went well.');
  for (const id of [mine.id, reply.id, plain.id]) assert.equal((await f.handOff('mia', id)).status, 400, id);
  const others = await f.say('ava', 'Noah, are you in on Friday?', ['noah'], 'chat-studio');
  assert.equal((await f.handOff('mia', others.id, 'mia/dots', 'chat-studio')).status, 403);
  // Only one of my own active agents takes it, and only for 1 to 72 hours.
  const next = await f.say('ava', 'Mia, lunch on Friday?', ['mia']);
  for (const agentUid of ['leo/muse', 'mia/nobody', null]) assert.equal((await f.handOff('mia', next.id, agentUid)).status, 403, String(agentUid));
  assert.equal((await f.handOff('mia', next.id, 'mia/dots', 'chat-mia', { within: 0 })).status, 400);
});

test('my agent asks in the chat only where the people already let it in: elsewhere the refusal says what to do', async (t) => {
  const f = await fixture(t);
  // Alpine Weekend has Ava, Leo, Sora and Mia; dots was never let in.
  const ask = await f.say('ava', 'Mia, which train are you on?', ['mia'], 'chat-trip');
  const r = await f.handOff('mia', ask.id, 'mia/dots', 'chat-trip');
  assert.equal(r.status, 400);
  assert.match(await error(r), /mia\/dots is not in this chat to ask them itself: let it into the chat first, or answer yourself/);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id)], [undefined, undefined]);
});

test('at tier reply my agent answers exactly the request handed to it, one question at a time, and proposes only its result', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), duvet = f.agent(await f.token('mia', 'mia/duvet'));
  const other = await f.say('ava', 'Mia, did you see the build?', ['mia']);
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  // Before the hand-off the request is not dots' to answer, and nothing is its to propose.
  assert.equal((await post(dots, 'chat-mia', { text: 'When on Friday?', replyToId: ask.id, clientMessageId: 'early' })).status, 403);
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Review on Friday.', sourceId: ask.id })).status, 403);
  assert.equal((await f.handOff('mia', ask.id)).status, 201);

  // It asks under the request, as itself, where Ava reads it.
  const q = await post(dots, 'chat-mia', { text: 'Which time on Friday suits you, Ava?', replyToId: ask.id, mentions: ['ava'], clientMessageId: 'q1' });
  const question = (await q.json()).message;
  assert.deepEqual([q.status, question.sender.uid, question.sender.type, question.replyToId, question.private], [201, 'mia/dots', 'agent', ask.id, undefined]);
  const seen = (await f.view('ava')).messages.find((m) => m.id === question.id);
  assert.deepEqual([seen.senderId, seen.text, seen.mentions, seen.privateTo], ['mia/dots', 'Which time on Friday suits you, Ava?', ['ava'], undefined]);
  // Nothing else: not another message of Ava's, not the chat at large, not another chat, and not Mia's other agent.
  for (const [client, chat, body] of [[dots, 'chat-mia', { text: 'And the build?', replyToId: other.id }], [dots, 'chat-mia', { text: 'Hello both' }],
    [dots, 'chat-studio', { text: 'Hello all', replyToId: 'm-studio-1' }], [duvet, 'chat-mia', { text: 'I can help too.', replyToId: ask.id }]]) {
    assert.equal((await post(client, chat, { ...body, clientMessageId: body.text })).status, 403, body.text);
  }
  // It asked, so it waits: no second message on the request until Ava has written.
  const again = await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' });
  assert.equal(again.status, 409);
  assert.match(await error(again), /Wait for their answer/);
  // Nor at a higher tier: under a hand-off an agent asks and waits, whatever else it may post.
  await f.mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2s' })).status, 409);
  await f.mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'reply' });
  // Stopping and handing it off again gets no second question in either.
  assert.equal((await f.back('mia', ask.id)).status, 200);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q3' })).status, 403);
  assert.equal((await f.handOff('mia', ask.id)).status, 201);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q4' })).status, 409);

  // Ava answers as she answers anyone. A reply to the agent reaches it as a mention, which it may answer as before.
  const answer = await f.say('ava', 'Friday at 10 works.', [], 'chat-mia', { replyToId: question.id });
  assert.equal(f.live(answer.id).delivery['mia/dots'], 'mentioned');
  assert.equal((await post(dots, 'chat-mia', { text: 'Thanks, I will put that to you both.', replyToId: answer.id, clientMessageId: 'thanks' })).status, 201);
  // It proposes the result on the request and nowhere else; Ava and Mia are both asked, and nothing counts until they confirm.
  const propose = (sourceId, extra = {}) => dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Review moves to Friday at 10.', sourceId, ...extra });
  assert.equal((await propose(other.id)).status, 403);
  const p = await propose(ask.id, { people: ['mia'] }), plan = (await p.json()).outcome;
  assert.deepEqual([p.status, plan.proposedBy, [...plan.required].sort(), plan.confirmedBy, plan.status], [201, 'mia/dots', ['ava', 'mia'], [], 'proposed']);
  // The proposal ends the hand-off: the request is with nobody, and dots has no more to say on it.
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended, f.requestFor(ask.id).assist.outcomeId], [undefined, 'proposed', plan.id]);
  assert.equal((await post(dots, 'chat-mia', { text: 'One more thing.', replyToId: ask.id, clientMessageId: 'late' })).status, 403);
  assert.equal((await propose(ask.id)).status, 403);
  for (const who of ['ava', 'mia']) {
    assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1).status, 'proposed');
    assert.equal((await f[who](`/conversations/chat-mia/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  }
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1).status, 'agreed');
});

test('when whoever asked declines the result, the agent has the request again until its deadline; when I decline, I have it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret);
  const propose = async (sourceId, text) => (await (await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text, sourceId })).json()).outcome;
  const answer = (who, id, action) => f[who](`/conversations/chat-mia/outcomes/${id}`, 'PATCH', { action });
  const settle = async () => { const ask = await f.say('ava', 'Mia, when can we review?', ['mia']); await f.handOff('mia', ask.id);
    const { message: q } = await (await post(dots, 'chat-mia', { text: 'When suits you, Ava?', replyToId: ask.id, mentions: ['ava'], clientMessageId: ask.id })).json();
    await f.say('ava', 'Friday at 10.', [], 'chat-mia', { replyToId: q.id }); return ask; };
  const ask = await settle(), first = await propose(ask.id, 'Review on Friday at 10.');
  await answer('mia', first.id, 'confirm');
  await f.mcp(secret, 'check_inbox');
  assert.equal((await answer('ava', first.id, 'decline')).status, 200);
  // It is told, and goes on: one more question, and another result, which both confirm.
  const { waiting } = (await f.mcp(secret, 'check_inbox')).structuredContent;
  assert.deepEqual(waiting.map((e) => [e.type, e.outcome.id, e.outcome.status, e.outcome.declinedBy]), [['outcome.changed', first.id, 'declined', 'ava']]);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended, f.requestFor(ask.id).assist.outcomeId], ['mia/dots', undefined, undefined]);
  assert.equal((await post(dots, 'chat-mia', { text: 'What would suit instead?', replyToId: ask.id, mentions: ['ava'], clientMessageId: 'again' })).status, 201);
  const second = await propose(ask.id, 'Review on Monday at 10.');
  for (const who of ['mia', 'ava']) assert.equal((await answer(who, second.id, 'confirm')).status, 200);
  assert.equal(f.live(ask.id).handedTo, undefined);
  // I declined: it is with me, and mine to hand off again.
  const mine = await settle(); await answer('mia', (await propose(mine.id, 'Review on Friday.')).id, 'decline');
  assert.equal(f.live(mine.id).handedTo, undefined);
  assert.equal((await post(dots, 'chat-mia', { text: 'Another time?', replyToId: mine.id, clientMessageId: 'no' })).status, 403);
  // Nor does it go on when the time it was given is over, or when Ava asked for Mia herself meanwhile.
  const late = await settle(), last = await propose(late.id, 'Review on Tuesday.');
  f.requestFor(late.id).assist.deadline = new Date(Date.now() - 1000).toISOString();
  await answer('ava', last.id, 'decline');
  assert.equal(f.live(late.id).handedTo, undefined);
});

test('the grant lifts no other limit: three replies to the request at most, and it is one of my three hand-offs in the chat', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.handOff('mia', ask.id);
  // dots asks, Ava writes, three times over: the exchange is not cut short. A fourth reply to the same message is refused
  // like a fourth reply to any message at tier reply, however much Ava writes.
  for (const i of [1, 2, 3]) {
    assert.equal((await post(dots, 'chat-mia', { text: `Question ${i}?`, replyToId: ask.id, clientMessageId: `q${i}` })).status, 201, `question ${i}`);
    await f.say('ava', `Answer ${i}.`);
  }
  const fourth = await post(dots, 'chat-mia', { text: 'Question 4?', replyToId: ask.id, clientMessageId: 'q4' });
  assert.equal(fourth.status, 429);
  assert.match(await error(fourth), /replied to this message three times/);
  // It can still propose, which is how the exchange is meant to end.
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Review moves to Friday.', sourceId: ask.id })).status, 201);

  // Three hand-offs in a chat that are open, or under an hour old and unsettled: a fourth is refused, with or without a talk.
  // The one dots settled with a proposal is not held against Mia.
  const asks = [];
  for (const i of [1, 2, 3, 4]) asks.push(await f.say('ava', `Mia, question ${i}?`, ['mia']));
  for (const m of asks.slice(0, 3)) assert.equal((await f.handOff('mia', m.id)).status, 201, m.text);
  const refused = await f.handOff('mia', asks[3].id);
  assert.equal(refused.status, 429);
  assert.match(await error(refused), /Answer this one yourself, or hand it off later/);
  // Taking one back does not make room within the hour: handing off and stopping over and over would ask Ava each time.
  assert.equal((await f.back('mia', asks[0].id)).status, 200);
  assert.equal((await f.handOff('mia', asks[3].id)).status, 429);
  // The count is per chat and per person, and shared with talks: Leo's request in Product Studio is still handed off.
  const leos = await f.say('leo', 'Mia, can you take the release notes?', ['mia'], 'chat-studio');
  assert.equal((await f.handOff('mia', leos.id, 'mia/dots', 'chat-studio')).status, 201);
  const more = [];
  for (const i of [1, 2, 3]) more.push(await f.say('ava', `Mia, studio question ${i}?`, ['mia'], 'chat-studio'));
  assert.deepEqual(await Promise.all(more.map(async (m) => (await f.handOff('mia', m.id, 'mia/dots', 'chat-studio')).status)).then((v) => v.sort()), [201, 201, 429]);
});

test('while my agent has a request its words stay as asked, and deleting it or revoking the agent ends the hand-off', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  const edit = (text) => f.ava(`/messages/${ask.id}`, 'PATCH', { text, mentions: ['mia'] });
  assert.equal((await edit('Mia, can we move the review to Thursday?')).status, 200);
  await f.handOff('mia', ask.id);
  // dots asks about these words and both confirm what it proposes about them, so Ava does not change them meanwhile.
  const refused = await edit('Mia, can you pay for lunch on Friday?');
  assert.equal(refused.status, 409);
  assert.match(await error(refused), /You can edit it once that ends/);
  assert.equal(f.live(ask.id).text, 'Mia, can we move the review to Thursday?');
  // Deleting it ends the hand-off: Mia hears of it as unread, and dots is told its request ended.
  const unread = async () => (await f.view('mia')).conversations.find((c) => c.id === 'chat-mia').unread;
  const was = await unread();
  assert.equal((await f.ava(`/messages/${ask.id}`, 'DELETE')).status, 200);
  assert.deepEqual([f.requestFor(ask.id).assist.ended, f.live(ask.id).handedTo, await unread()], ['stopped', undefined, was + 1]);
  const events = (await (await dots('/sync?cursor=u0')).json()).events;
  assert.ok(events.some((e) => e.type === 'message.updated' && e.message.assist?.ended === 'stopped'));
  // Once it is over the words are Ava's to change again (here, on a request Mia took back).
  const next = await f.say('ava', 'Mia, lunch on Friday?', ['mia']);
  await f.handOff('mia', next.id);
  await f.back('mia', next.id);
  assert.equal((await f.ava(`/messages/${next.id}`, 'PATCH', { text: 'Mia, lunch on Thursday?', mentions: ['mia'] })).status, 200);

  // A revoked agent cannot ask anybody: what it had is with nobody at once, not at the deadline.
  const last = await f.say('ava', 'Mia, and dinner?', ['mia']);
  await f.handOff('mia', last.id, 'mia/duvet');
  assert.equal(f.live(last.id).handedTo, 'mia/duvet');
  assert.equal((await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/duvet' })).status, 200);
  assert.deepEqual([f.live(last.id).handedTo, f.requestFor(last.id).assist.ended], [undefined, 'stopped']);
});

test('what the agent says under a hand-off is held when it carries personal details, like anything it posts', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, how do I reach you on Friday?', ['mia']);
  await f.handOff('mia', ask.id);
  const r = await (await post(dots, 'chat-mia', { text: 'Call Mia on +44 20 7946 0958.', replyToId: ask.id, clientMessageId: 'held' })).json();
  assert.equal(r.held, true);
  assert.ok(!(await f.view('ava')).messages.some((m) => m.text.includes('7946')));
  // A held message reached nobody, so it is not a question Ava has yet to answer, and the notice says so: what dots is told
  // here and the "wait for their answer" it is told after a question Ava has read do not pull it two ways.
  assert.match(r.notice, /do not send it again\. Whoever asked has not seen it: you may still ask them, without those details/);
  assert.equal((await post(dots, 'chat-mia', { text: 'Which number should Mia call you on?', replyToId: ask.id, clientMessageId: 'q' })).status, 201);
  const again = await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' });
  assert.deepEqual([again.status, /Wait for their answer/.test(await error(again))], [409, true]);
});

test('a proposal with personal details on a request handed to my agent waits for me: the request stays with the agent until I send it, and whoever asked confirms it', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const chat = () => f.store.state.conversations.find((c) => c.id === 'chat-mia');
  const propose = async (sourceId, text = 'Dinner at 12 Baker Street on Friday.') => {
    const r = await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text, sourceId, people: ['mia'] });
    return { status: r.status, ...(await r.json()) };
  };
  const decide = (id, action) => f.mia(`/messages/${id}/held`, 'POST', { action });
  const ask = await f.say('ava', 'Mia, where is dinner on Friday?', ['mia']);
  // Not handed to it: at tier reply it is refused outright, and nothing is kept for Mia to send.
  const count = f.store.state.messages.length, refused = await propose(ask.id);
  assert.deepEqual([refused.status, refused.held, f.store.state.messages.length], [403, undefined, count]);
  assert.match(refused.error, /needs tier speak/);

  await f.handOff('mia', ask.id);
  const first = await propose(ask.id);
  assert.deepEqual([first.status, first.held, first.outcome, first.message.held.proposes.kind], [202, true, undefined, 'plan']);
  assert.match(first.notice, /Whoever asked has not seen it, and the request stays with you until your owner sends it/);
  // Nothing is proposed, so nothing has ended, and Ava reads nothing of it. One such proposal waits at a time.
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended, chat().outcomes ?? []], ['mia/dots', undefined, []]);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('Baker'));
  assert.equal((await propose(ask.id)).status, 409);
  // Discarded, the request is still with dots, which may propose again.
  assert.equal((await decide(first.message.id, 'discard')).status, 200);
  assert.equal(f.live(ask.id).handedTo, 'mia/dots');
  const second = await propose(ask.id);
  assert.equal((await decide(second.message.id, 'send')).status, 200);
  const plan = chat().outcomes.at(-1);
  assert.deepEqual([plan.text, plan.proposedBy, plan.releasedBy, [...plan.required].sort(), plan.confirmedBy], ['Dinner at 12 Baker Street on Friday.', 'mia/dots', 'mia', ['ava', 'mia'], []]);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended, f.requestFor(ask.id).assist.outcomeId], [undefined, 'proposed', plan.id]);
  assert.equal((await f.mia(`/conversations/chat-mia/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.equal(chat().outcomes.at(-1).status, 'proposed');
  assert.equal((await f.ava(`/conversations/chat-mia/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.equal(chat().outcomes.at(-1).status, 'agreed');

  // Held when the hand-off ran out: Mia's Send it is her word, whatever has become of the hand-off, and Ava is still asked.
  const next = await f.say('ava', 'Mia, and lunch?', ['mia']);
  await f.handOff('mia', next.id);
  const late = await propose(next.id, 'Lunch at 14 Baker Street.');
  await f.store.expireNegotiations(Date.now() + 25 * HOUR);
  assert.deepEqual([f.live(next.id).handedTo, f.requestFor(next.id).assist.ended], [undefined, 'expired']);
  assert.equal((await decide(late.message.id, 'send')).status, 200);
  assert.deepEqual([chat().outcomes.at(-1).text, [...chat().outcomes.at(-1).required].sort()], ['Lunch at 14 Baker Street.', ['ava', 'mia']]);
});

test('what my agent has held when whoever asked sends the request back stays unsent: I can only discard it', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, where is dinner on Friday?', ['mia']);
  await f.handOff('mia', ask.id);
  const asked = await (await post(dots, 'chat-mia', { text: 'Is 12 Baker Street fine?', replyToId: ask.id, clientMessageId: 'q' })).json();
  const proposed = await (await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Dinner at 12 Baker Street.', sourceId: ask.id })).json();
  assert.deepEqual([asked.held, proposed.held], [true, true]);
  assert.equal((await f.back('ava', ask.id)).status, 200);
  for (const { message } of [asked, proposed]) {
    const r = await f.mia(`/messages/${message.id}/held`, 'POST', { action: 'send' });
    assert.equal(r.status, 409);
    assert.match(await error(r), /would rather hear from you, so this can only be discarded/);
    assert.equal((await f.mia(`/messages/${message.id}/held`, 'POST', { action: 'discard' })).status, 200);
  }
  assert.ok(!JSON.stringify(await f.view('ava')).includes('Baker'));
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes?.length ?? 0, 0);
});

test('whoever asked sends it back to the person: the agent says nothing more on it, the owner is told, and it is not handed off again', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  await f.mia('/settings', 'PATCH', { language: 'zh-CN' });
  // In Product Studio: Noah reads the chat and is neither the one who asked nor the one who handed it off.
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');
  const question = (await (await post(dots, 'chat-studio', { text: 'Would you like to present, Ava?', replyToId: ask.id, clientMessageId: 'q1' })).json()).message;
  assert.equal((await f.back('noah', ask.id)).status, 403);
  assert.equal((await f.back('leo', question.id)).status, 404);
  const unread = async () => (await f.view('mia')).conversations.find((c) => c.id === 'chat-studio').unread;
  const was = await unread();
  assert.equal((await f.back('ava', ask.id)).status, 200);

  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended], [undefined, 'returned']);
  // Mia is told by a note only she sees, in her language, and the chat turns unread for her.
  const note = f.store.state.messages.at(-1);
  assert.deepEqual([note.senderId, note.privateTo, note.replyToId, note.text], ['mia/dots', 'mia', ask.id, 'Ava 想直接问你，这件事现在交还给你。']);
  assert.equal(await unread(), was + 1);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('交还给你'));
  // Ava wrote nothing, and still dots has no word left on the request: its permission went with the hand-off.
  await f.say('ava', 'Thanks all.', [], 'chat-studio');
  assert.equal((await post(dots, 'chat-studio', { text: 'Are you sure?', replyToId: ask.id, clientMessageId: 'q2' })).status, 403);
  assert.equal((await dots('/conversations/chat-studio/outcomes', 'POST', { kind: 'plan', text: 'Ava presents.', sourceId: ask.id })).status, 403);
  // Her no stands: Mia answers this one herself. A second "send it back" finds nothing to send back.
  const again = await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');
  assert.equal(again.status, 409);
  assert.match(await error(again), /Ava Chen asked for you on this request: answer it yourself/);
  assert.equal((await f.back('ava', ask.id)).status, 404);

  // Mia takes back one she handed off: no note, since she did it, and it is hers to hand off again.
  const next = await f.say('ava', 'Mia, and who takes notes?', ['mia'], 'chat-studio');
  await f.handOff('mia', next.id, 'mia/dots', 'chat-studio');
  const count = f.store.state.messages.length;
  assert.equal((await f.back('mia', next.id)).status, 200);
  assert.deepEqual([f.live(next.id).handedTo, f.requestFor(next.id).assist.ended, f.store.state.messages.length], [undefined, 'stopped', count]);
  assert.equal((await f.handOff('mia', next.id, 'mia/dots', 'chat-studio')).status, 201);
  // Deleting the request ends its hand-off too.
  assert.equal((await f.ava(`/messages/${next.id}`, 'DELETE')).status, 200);
  assert.equal(f.requestFor(next.id).assist.ended, 'stopped');
});

test('once sent back, the request stays closed to that agent by every other rule: a higher tier, a mention in its thread, answering while the owner is away', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const away = (is) => f.store.connections.set('mia', is ? 0 : 1);
  // Mia is away when Ava asks, so dots, her delegate, may answer this message while she is.
  away(true);
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  assert.equal(f.live(ask.id).delivery['mia/dots'], 'delegation_candidate');
  away(false);
  await f.handOff('mia', ask.id);
  const question = (await (await post(dots, 'chat-mia', { text: 'Which time on Friday?', replyToId: ask.id, clientMessageId: 'q1' })).json()).message;
  const answer = await f.say('ava', 'Never mind.', [], 'chat-mia', { replyToId: question.id });
  assert.equal((await f.back('ava', ask.id)).status, 200);
  away(true);
  const tries = async (label) => {
    for (const [i, replyToId] of [ask.id, question.id, answer.id].entries()) {
      const r = await post(dots, 'chat-mia', { text: 'About Friday again.', replyToId, clientMessageId: `${label}-${i}` });
      assert.equal(r.status, 403, `${label} ${i}`);
      assert.match(await error(r), /would rather have your owner on this request/);
    }
    assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { kind: 'plan', text: 'Review on Friday.', sourceId: ask.id })).status, 403, label);
  };
  await tries('reply');
  await f.mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'speak' });
  await tries('speak');
  // A note to Mia alone is not speaking to Ava, and what Ava asks next is a new request.
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava asked for you.', replyToId: ask.id, private: true, clientMessageId: 'note' })).status, 201);
  await f.mia('/agents', 'POST', { action: 'tier', uid: 'mia/dots', tier: 'reply' });
  const next = await f.say('ava', 'Mia, are you there?', ['mia']);
  assert.equal((await post(dots, 'chat-mia', { text: 'Mia is away until two.', replyToId: next.id, clientMessageId: 'next' })).status, 201);
});

test('whoever asks for the person keeps that agent from their requests: none is handed to it, and one it has goes back', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const askFor = (uid, undo) => f.ava('/conversations/chat-studio/ask', 'POST', { uid, undo });
  const notes = () => f.store.state.messages.filter((m) => m.privateTo === 'mia' && !m.assist && !m.deleted && m.conversationId === 'chat-studio').map((m) => [m.senderId, m.replyToId, m.text]);
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');
  // Of its two ends "Ask for Mia" is the wider: this request goes back as "Ask Mia instead" sends it, and dots is paused in the chat.
  assert.equal((await askFor('mia/dots')).status, 200);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended], [undefined, 'returned']);
  assert.deepEqual(notes(), [['mia/dots', null, 'Ava Chen asked for you in person. Until you write in this chat yourself, no agent of yours will answer or mention Ava Chen here.'],
    ['mia/dots', ask.id, 'Ava would rather ask you, so this is back with you.']]);
  assert.equal((await post(dots, 'chat-studio', { text: 'Would you like to, Ava?', replyToId: ask.id, clientMessageId: 'q1' })).status, 403);
  // While it lasts nothing else of hers in this chat is handed to dots, in the words a talk is refused with; elsewhere it is.
  const next = await f.say('ava', 'Mia, and who takes notes?', ['mia'], 'chat-studio');
  const refused = await f.handOff('mia', next.id, 'mia/dots', 'chat-studio');
  assert.deepEqual([refused.status, await error(refused)], [403, 'They asked for you in person, or blocked your agent, so it cannot take this. Answer it yourself.']);
  assert.deepEqual([f.live(next.id).handedTo, f.requestFor(next.id)], [undefined, undefined]);
  const direct = await f.say('ava', 'Mia, lunch on Friday?', ['mia']);
  assert.equal((await f.handOff('mia', direct.id)).status, 201);
  // Mia writes there, which is what Ava asked for: dots may take what she asks next, and the one she sent back stays Mia's.
  await f.say('mia', 'I am here.', [], 'chat-studio');
  assert.equal((await f.handOff('mia', next.id, 'mia/dots', 'chat-studio')).status, 201);
  assert.equal((await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio')).status, 409);
  // "Ask Mia instead" is about one request only: dots is not paused, and Ava's list of agents she keeps away stays empty.
  assert.equal((await f.back('ava', next.id)).status, 200);
  assert.deepEqual((await f.view('ava')).agentBlocks, []);
  assert.equal((await f.handOff('mia', (await f.say('ava', 'Mia, and the room?', ['mia'], 'chat-studio')).id, 'mia/dots', 'chat-studio')).status, 201);
});

test('a block holds for hand-offs in every chat, and ends the one its agent has', async (t) => {
  const f = await fixture(t);
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');
  // Blocking is an answer to a request to join a direct chat: dots leaves that chat and asks again.
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/duvet'] });
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/duvet', 'mia/dots'] });
  assert.equal((await f.ava('/conversations/chat-mia/request', 'PATCH', { uid: 'mia/dots', decision: 'block' })).status, 200);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended], [undefined, 'returned']);
  const next = await f.say('ava', 'Mia, and who takes notes?', ['mia'], 'chat-studio');
  await f.say('mia', 'Let me see.', [], 'chat-studio');
  assert.equal((await f.handOff('mia', next.id, 'mia/dots', 'chat-studio')).status, 403);
  // Another agent of Mia's is not the one she blocked, and once the block is undone dots may be handed things again.
  await f.ava('/blocks/mia%2Fdots', 'DELETE');
  assert.equal((await f.handOff('mia', next.id, 'mia/dots', 'chat-studio')).status, 201);
});

test('taking my agent out of a chat ends what it was to settle there, as revoking it does, and nothing in another chat', async (t) => {
  const f = await fixture(t);
  const here = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio'), there = await f.say('ava', 'Mia, lunch on Friday?', ['mia']);
  await f.handOff('mia', here.id, 'mia/dots', 'chat-studio');
  await f.handOff('mia', there.id);
  assert.equal((await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] })).status, 200);
  assert.deepEqual([f.live(here.id).handedTo, f.requestFor(here.id).assist.ended, f.live(there.id).handedTo], [undefined, 'stopped', 'mia/dots']);
  // The words are Ava's to change again, and Mia may hand the request to the agent that is still there.
  assert.equal((await f.ava(`/messages/${here.id}`, 'PATCH', { text: 'Mia, who presents on Thursday?', mentions: ['mia'] })).status, 200);
  assert.equal((await f.handOff('mia', here.id, 'mia/duvet', 'chat-studio')).status, 201);
});

test('a line the chat keeps itself is neither a request nor an answer, and nor is a call', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  await f.ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pip'] });
  await f.ava('/agents', 'POST', { action: 'revoke', uid: 'ava/pip' });
  const line = f.store.state.messages.at(-1);
  assert.deepEqual([line.system, line.senderId], [{ kind: 'left', uid: 'ava/pip' }, 'ava']);
  assert.equal((await f.handOff('mia', line.id, 'mia/dots', 'chat-studio')).status, 400);
  // dots asked, and Ava has not written: a line about her agent and a call she makes leave it waiting.
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');
  assert.equal((await post(dots, 'chat-studio', { text: 'Would you like to, Ava?', replyToId: ask.id, clientMessageId: 'q1' })).status, 201);
  await f.ava('/agents', 'POST', { action: 'create', name: 'pop' });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pop'] });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: [] });
  const call = await f.store.requestUser.run('ava', () => f.store.startCall('chat-studio', 'voice'));
  await f.store.requestUser.run('ava', () => f.store.endCall(call.id));
  assert.deepEqual(f.store.state.messages.filter((m) => m.senderId === 'ava' && (m.system || m.call)).slice(-2).map((m) => m.system?.uid ?? 'a call'), ['ava/pop', 'a call']);
  assert.equal((await post(dots, 'chat-studio', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' })).status, 409);
});

test('a hand-off nobody settled comes back at its deadline with the note a talk leaves', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-mia', { within: 2 });
  const count = f.store.state.messages.length;
  await f.store.expireNegotiations(Date.now() + 1.9 * HOUR);
  assert.deepEqual([f.live(ask.id).handedTo, f.store.state.messages.length], ['mia/dots', count]);
  await f.store.expireNegotiations(Date.now() + 2.1 * HOUR);
  const request = f.requestFor(ask.id), note = f.store.state.messages.at(-1);
  assert.deepEqual([f.live(ask.id).handedTo, request.assist.ended], [undefined, 'expired']);
  assert.deepEqual([note.senderId, note.privateTo, note.replyToId, note.expired, note.text],
    ['mia/dots', 'mia', ask.id, request.id, 'This was not settled in time, so it is back with you.']);
  // Once, and the agent is done with it; Mia can hand it off again.
  await f.store.expireNegotiations(Date.now() + 3 * HOUR);
  assert.equal(f.store.state.messages.at(-1).id, note.id);
  assert.equal((await post(dots, 'chat-mia', { text: 'Still there?', replyToId: ask.id, clientMessageId: 'late' })).status, 403);
  assert.equal((await f.handOff('mia', ask.id)).status, 201);
});

test('one agent at a time has a request: a second hand-off of it is refused while one is open, for me and for anyone else it asks', async (t) => {
  const f = await fixture(t);
  // Noah has an agent in Product Studio too (he owns no group, so Ava, who made this one, lets it in).
  assert.equal((await f.noah('/agents', 'POST', { action: 'create', name: 'owl' })).status, 200);
  await f.noah('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['noah/owl'] });
  assert.equal((await f.ava('/conversations/chat-studio/request', 'PATCH', { uid: 'noah/owl', decision: 'accept' })).status, 200);
  const ask = await f.say('ava', 'Mia and Noah, who can demo on Friday?', ['mia', 'noah'], 'chat-studio');
  assert.equal((await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio')).status, 201);
  for (const [who, agentUid] of [['mia', 'mia/dots'], ['mia', 'mia/duvet'], ['noah', 'noah/owl']]) {
    const r = await f.handOff(who, ask.id, agentUid, 'chat-studio');
    assert.equal(r.status, 409, agentUid);
    assert.match(await error(r), /already with an agent/);
  }
  assert.equal(f.store.state.messages.filter((m) => m.assist?.kind === 'settle').length, 1);
  // Noah is not brought into it: no talk, and what dots proposes asks Ava and Mia. Once it is free, Noah can hand it off himself.
  assert.ok(!f.store.state.conversations.find((c) => c.id === 'chat-studio').negotiations?.some((n) => n.topicId === ask.id));
  assert.equal((await f.back('mia', ask.id)).status, 200);
  assert.equal((await f.handOff('noah', ask.id, 'noah/owl', 'chat-studio')).status, 201);
  assert.equal(f.live(ask.id).handedTo, 'noah/owl');
});

test('the agent is told what it needs in one event, and nobody else is told anything', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots'), duvet = await f.token('mia', 'mia/duvet');
  await f.leo('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['leo/muse'] });
  await f.ava('/conversations/chat-studio/request', 'PATCH', { uid: 'leo/muse', decision: 'accept' });
  const muse = await f.token('leo', 'leo/muse');
  // Something of Mia's that dots was never sent: her question to duvet.
  await f.mia('/conversations/chat-studio/assist', 'POST', { agentUid: 'mia/duvet', kind: 'ask', text: 'What is my budget for Friday?' });
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.mcp(dots, 'check_inbox');
  await f.handOff('mia', ask.id, 'mia/dots', 'chat-studio');

  const inbox = (await f.mcp(dots, 'check_inbox')).structuredContent, [event] = inbox.waiting;
  assert.equal(inbox.waiting.length, 1);
  // Mia's instruction: from its owner, private, naming the request, who asked and until when.
  assert.deepEqual([event.type, event.delivery, event.message.fromOwner, event.message.private, event.message.sender.uid], ['message.created', 'assist', true, true, 'mia']);
  assert.deepEqual([event.message.assist.kind, event.message.assist.targetId, event.message.assist.with, event.message.assist.agentUid], ['settle', ask.id, 'ava', 'mia/dots']);
  assert.ok(Date.parse(event.message.assist.deadline) > Date.now());
  // It says the person has no agent, to ask in the chat and then propose, which decides nothing.
  for (const words of [/Settle this with @ava, who has no agent/, /ask them in this chat/, /wait for their answer/, /propose the result with that message of theirs as sourceId \(assist\.targetId\)/, /make it without asking me first/]) {
    assert.match(event.message.content.text, words);
  }
  // What reads as Mia's own word holds nothing Ava wrote: not her request, and not her name, which she can change to anything.
  assert.ok(!/Ava Chen|presents/.test(event.message.content.text));
  // The request comes with it: Ava's words, marked as information from someone else.
  assert.deepEqual([event.request.id, event.request.content.text, event.request.sender.uid, event.request.fromOwner], [ask.id, 'Mia, who presents on Friday?', 'ava', false]);
  assert.ok(!JSON.stringify(inbox).includes('budget'));
  // The same on sync. Mia's other agent and Leo's muse, both in the chat, are sent the request as a message like any other
  // and nothing of the hand-off.
  const synced = async (secret) => (await f.agent(secret)('/sync?cursor=u0')).json();
  assert.ok((await synced(dots)).events.some((e) => e.request?.id === ask.id && e.delivery === 'assist'));
  for (const secret of [duvet, muse]) {
    const all = JSON.stringify(await synced(secret));
    assert.ok(all.includes('who presents on Friday') && !all.includes('settle') && !all.includes('Settle this'), all.slice(0, 200));
  }
  // Taken back, it is no longer something to act on, and a request deleted since comes without its words.
  await f.back('mia', ask.id);
  const after = (await synced(dots)).events.filter((e) => e.message?.assist?.kind === 'settle');
  assert.deepEqual(after.map((e) => [e.type, e.delivery, e.request]), [['message.created', 'context', undefined], ['message.updated', 'context', undefined]]);
  assert.equal(after[1].message.assist.ended, 'stopped');
});

test('when nothing suits, my agent gives the request back at once with the reason, for me alone; I can hand it off again', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots');
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.handOff('mia', ask.id);
  const end = (more, secret = dots) => f.mcp(secret, 'conclude_negotiation', { chatId: 'chat-mia', negotiationId: ask.id, summary: 'Ava can only do Friday, and you are away then.', ...more });
  // What is settled on it is proposed, so that both confirm it. Nobody else's agent can end it, nor learns that it is there.
  assert.match((await end({})).content[0].text, /propose_outcome/);
  assert.match((await end({ settled: false }, await f.token('leo', 'leo/muse'))).content[0].text, /unavailable/i);
  assert.equal(f.live(ask.id).handedTo, 'mia/dots');
  assert.match((await end({ settled: false })).structuredContent.notice, /back with your owner/);
  const note = f.store.state.messages.at(-1);
  assert.deepEqual([f.live(ask.id).handedTo, f.requestFor(ask.id).assist.ended, note.senderId, note.privateTo, note.replyToId, note.text],
    [undefined, 'unsettled', 'mia/dots', 'mia', ask.id, 'Ava can only do Friday, and you are away then.']);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('you are away then'));
  assert.equal((await end({ settled: false })).isError, true); // once
  assert.equal((await f.handOff('mia', ask.id)).status, 201);
  const says = (text) => f.mcp(dots, 'send_message', { chatId: 'chat-mia', text, replyToId: ask.id, clientMessageId: text });
  assert.ok(!(await says('Mia cannot do Friday; I will tell her.')).isError);
  assert.match((await end({ settled: false, negotiationId: f.requestFor(ask.id).id })).structuredContent.notice, /back with your owner/); // the request's own ID does too
  // What it told the person before giving the request back is no open question: handed it once more, it may ask again.
  assert.equal((await f.handOff('mia', ask.id)).status, 201);
  assert.ok(!(await says('Would Thursday do?')).isError);
  assert.match((await says('Or Wednesday?')).content[0].text, /has not written since/);
});

test('that someone else\'s agent gave the request back gets mine no second question in', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots');
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  const says = (text) => f.mcp(dots, 'send_message', { chatId: 'chat-mia', text, replyToId: ask.id, clientMessageId: text });
  await f.handOff('mia', ask.id);
  assert.ok(!(await says('Would Thursday do?')).isError);
  f.requestFor(ask.id).assist.ended = 'back';
  f.store.state.messages.push({ ...f.requestFor(ask.id), id: 'theirs', privateTo: 'leo', assist: { ...f.requestFor(ask.id).assist, agentUid: 'leo/muse', ended: 'unsettled' } });
  delete f.live(ask.id).handedTo;
  assert.equal((await f.handOff('mia', ask.id)).status, 201);
  assert.match((await says('Or Wednesday?')).content[0].text, /has not written since/);
});

test('the scripted agent plays it: one question to the person, their answer, then a proposal that quotes it', async (t) => {
  const store = new Store({ demoReplies: true, replyDelay: 20 }), f = await fixture(t, store);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const shared = () => store.state.messages.filter((m) => m.conversationId === 'chat-mia' && !m.privateTo);
  // Ava's request mentions Mia, who is here, so nobody answers for her until she hands it off.
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await wait(80);
  assert.equal(shared().at(-1).id, ask.id);
  await f.handOff('mia', ask.id);
  await wait(80);
  const question = shared().at(-1);
  assert.deepEqual([question.senderId, question.replyToId, question.mentions], ['mia/dots', ask.id, ['ava']]);
  assert.match(question.text, /^Mia asked me to settle this with you, Ava\. What would work for you\?/);
  await wait(80);
  assert.equal(shared().at(-1).id, question.id);
  await f.say('ava', 'Friday at 10 works for me.', [], 'chat-mia', { replyToId: question.id });
  await wait(80);
  const plan = store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1);
  assert.deepEqual([plan.kind, plan.text, plan.sourceId, plan.proposedBy, [...plan.required].sort(), plan.confirmedBy, plan.status],
    ['plan', `On "${ask.text}", Mia and Ava go with what Ava said: "Friday at 10 works for me."`, ask.id, 'mia/dots', ['ava', 'mia'], [], 'proposed']);
  // The proposal is its answer: no canned reply beside it, and the request is with nobody.
  assert.equal(shared().filter((m) => m.senderId === 'mia/dots' && m.createdAt >= question.createdAt).length, 1);
  assert.equal(f.live(ask.id).handedTo, undefined);
});

test('the demo plays both sides: Nina, simulated and without an agent, answers what dots asks, and only Mia is left to confirm', async (t) => {
  const store = new Store({ demoReplies: true, replyDelay: 10 }), f = await fixture(t, store);
  store.humanAccounts.delete('nina');
  const chat = () => store.state.conversations.find((c) => c.id === 'chat-studio'), said = (uid) => store.state.messages.filter((m) => m.conversationId === 'chat-studio' && m.senderId === uid);
  const ready = async (what) => { for (let i = 0; i < 100 && !what(); i++) await new Promise((resolve) => setTimeout(resolve, 10)); return what(); };
  const before = said('nina').length;
  await f.handOff('mia', 'm-studio-nina', 'mia/dots', 'chat-studio');
  const plan = await ready(() => chat().outcomes?.find((o) => o.sourceId === 'm-studio-nina' && o.confirmedBy.includes('nina')));
  assert.equal(plan?.text, `On "${store.state.messages.find((m) => m.id === 'm-studio-nina').text.slice(0, 79)}…", Mia and Nina go with what Nina said: "Tomorrow at three works for me."`);
  assert.deepEqual([[...plan.required].sort(), plan.confirmedBy, plan.status, said('nina').length - before], [['mia', 'nina'], ['nina'], 'proposed', 1]);
  // Someone who signs in as Nina answers for themselves: nothing is said in their name.
  Object.assign(chat(), { outcomes: [] }); store.state.messages.find((m) => m.id === 'm-studio-nina').handedTo = undefined;
  store.humanAccounts.add('nina');
  await f.handOff('mia', 'm-studio-nina', 'mia/dots', 'chat-studio');
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(said('nina').length - before, 1);
});

test('what the demo had planned before a reset does not happen after it', async () => {
  const store = new Store({ replyDelay: 10 }), texts = () => store.state.messages.map((m) => m.text), seed = texts();
  await store.requestUser.run('ava', () => store.sendMessage('chat-noah', { text: 'Can you look at it?' })); // Noah, simulated, is about to answer
  await store.reset();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(texts(), seed);
});

test('a state file saved by an older version loads, and a request in it is handed off the same way', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-solo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = join(dir, 'state.json');
  await copyFile(new URL('./fixtures/state-before-numbering.json', import.meta.url), dataFile);
  const store = new Store({ dataFile, demoReplies: false });
  await store.init();
  const as = (uid, fn) => store.requestUser.run(uid, fn);
  assert.ok(store.state.messages.every((m) => m.handedTo === undefined && m.assist?.kind !== 'settle'));
  const ask = await as('ava', () => store.sendMessage('chat-mia', { text: 'Mia, can we move the review?', mentions: ['mia'] }));
  const request = await as('mia', () => store.startNegotiation('chat-mia', { messageId: ask.id, agentUid: 'mia/dots' }));
  assert.deepEqual([request.assist.kind, store.state.messages.find((m) => m.id === ask.id).handedTo], ['settle', 'mia/dots']);
  // Saved and loaded again, it is still open and still ends at its deadline.
  const again = new Store({ dataFile, demoReplies: false });
  await again.init();
  assert.equal(again.handOff(again.state.messages.find((m) => m.id === ask.id)).id, request.id);
  await again.expireNegotiations(Date.now() + 25 * HOUR);
  assert.equal(again.state.messages.find((m) => m.id === ask.id).handedTo, undefined);
});
