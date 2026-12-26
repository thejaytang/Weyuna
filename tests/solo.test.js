import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store, asAgent, asTool, hand, letWrite, woken } from './world.js';
import { createApp } from '../server.js';

// Most people have no agent. When one of them asks me, my agent settles it with the person: it asks them in the chat, they
// answer as they answer anyone, and it proposes a result both confirm. Ava has no agent; Mia's dots and duvet are in their
// direct chat (chat-mia) and in Product Studio (chat-studio, with Noah, Nina and Leo), and in neither is Leo's muse. dots is
// written to only in answer or for a goal.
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
  f.agent = (secret) => asAgent(store, secret, (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${secret}` }));
  let id = 0;
  f.mcp = asTool(store, async (secret, name, args = {}) => (await (await send('/mcp', 'POST', { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${secret}` })).json()).result);
  // A token of its own makes a seeded agent a real client: nothing scripted answers for it.
  f.token = async (owner, uid) => (await (await f[owner]('/agents', 'POST', { action: 'rotate', uid })).json()).token;
  f.say = async (who, text, mentions, chat = 'chat-mia', extra = {}) =>
    (await (await f[who](`/conversations/${chat}/messages`, 'POST', { text, mentions, ...extra })).json()).message;
  f.give = (who, messageId, agentUid = 'mia/dots', chat = 'chat-mia') => f[who](`/conversations/${chat}/goals`, 'POST', { messageId, agentUid });
  f.stop = (messageId) => f.mia(`/messages/${f.requestFor(messageId).id}`, 'DELETE');
  f.view = async (who) => (await f[who]('/bootstrap')).json();
  f.live = (mid) => store.state.messages.find((m) => m.id === mid);
  f.requestFor = (mid) => store.state.messages.findLast((m) => m.assist?.targetId === mid);
  return f;
}

const post = (client, chat, body) => client(`/conversations/${chat}/messages`, 'POST', body);
const error = async (r) => (await r.json()).error;

test('my agent answers exactly the message its goal is about, one question at a time, and proposes only its result', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), duvet = f.agent(await f.token('mia', 'mia/duvet'));
  const other = await f.say('ava', 'Mia, did you see the build?', ['mia']);
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  // Before the goal dots does not know that there is such a message, nor that Mia has this chat.
  assert.equal((await post(dots, 'chat-mia', { text: 'When on Friday?', replyToId: ask.id, clientMessageId: 'early' })).status, 404);
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Review on Friday.', sourceId: ask.id })).status, 404);
  assert.equal((await f.give('mia', ask.id)).status, 201);

  // It asks under the request, as itself, where Ava reads it.
  const q = await post(dots, 'chat-mia', { text: 'Which time on Friday suits you, Ava?', replyToId: ask.id, mentions: ['ava'], clientMessageId: 'q1' });
  const question = (await q.json()).message;
  assert.deepEqual([q.status, question.sender.uid, question.sender.type, question.replyToId, question.private], [201, 'mia/dots', 'agent', ask.id, undefined]);
  const seen = (await f.view('ava')).messages.find((m) => m.id === question.id);
  assert.deepEqual([seen.senderId, seen.text, seen.mentions, seen.privateTo], ['mia/dots', 'Which time on Friday suits you, Ava?', ['ava'], undefined]);
  // Nothing else: not another message of Ava's, not the chat at large, not another chat, and not Mia's other agent.
  for (const [client, chat, body, status] of [[dots, 'chat-mia', { text: 'And the build?', replyToId: other.id }, 403], [dots, 'chat-mia', { text: 'Hello both' }, 403],
    [dots, 'chat-studio', { text: 'Hello all', replyToId: 'm-studio-1' }, 404], [duvet, 'chat-mia', { text: 'I can help too.', replyToId: ask.id }, 404]]) {
    assert.equal((await post(client, chat, { ...body, clientMessageId: body.text })).status, status, body.text);
  }
  // It asked, so it waits: no second message on the request until Ava has written.
  const again = await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' });
  assert.equal(again.status, 409);
  assert.match(await error(again), /Wait for it/);
  // Nor for another goal of its owner: an agent asks and waits, whatever else it may write.
  const { id: goalId } = await woken(f.store, 'mia/dots', 'chat-mia');
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, goalId, clientMessageId: 'q2s' })).status, 409);
  await f.mia(`/messages/${goalId}`, 'DELETE');
  // Stopping and handing it off again gets no second question in either.
  assert.equal((await f.stop(ask.id)).status, 200);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q3' })).status, 403);
  assert.equal((await f.give('mia', ask.id)).status, 201);
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q4' })).status, 409);

  // Ava answers as she answers anyone. A reply to the agent reaches it as a mention, which it may answer as before.
  const answer = await f.say('ava', 'Friday at 10 works.', [], 'chat-mia', { replyToId: question.id });
  assert.equal(f.live(answer.id).delivery['mia/dots'], 'mentioned');
  assert.equal((await post(dots, 'chat-mia', { text: 'Thanks, I will put that to you both.', replyToId: answer.id, clientMessageId: 'thanks' })).status, 201);
  // It proposes the result on the request and nowhere else, whomever it names: to Mia first, then Ava, and nothing counts until both confirm.
  const propose = (sourceId, extra = {}) => dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Review moves to Friday at 10.', sourceId, ...extra });
  assert.equal((await propose(other.id)).status, 400); // it does not have that one
  const p = await propose(ask.id, { people: ['mia'] }), plan = (await p.json()).outcome;
  assert.deepEqual([p.status, plan.proposedBy, [...plan.required].sort(), plan.confirmedBy, plan.status], [202, 'mia/dots', ['ava', 'mia'], [], 'proposed']);
  // The proposal ends the goal: dots has no more to say on it.
  assert.deepEqual([f.requestFor(ask.id).assist.ended, f.requestFor(ask.id).assist.outcomeId], ['proposed', plan.id]);
  assert.equal((await post(dots, 'chat-mia', { text: 'One more thing.', replyToId: ask.id, clientMessageId: 'late' })).status, 403);
  // It can only bring Mia another one in its place, until she has answered.
  const better = (await (await propose(ask.id, { text: 'Review moves to Friday at 10, in the big room.' })).json()).outcome;
  assert.deepEqual([better.required, f.requestFor(ask.id).assist.outcomeId, f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.map((o) => o.id)], [plan.required, better.id, [better.id]]);
  for (const who of ['mia', 'ava']) {
    assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1).status, 'proposed');
    assert.equal((await f[who](`/conversations/chat-mia/outcomes/${better.id}`, 'PATCH', { action: 'confirm' })).status, 200);
    assert.equal((await propose(ask.id)).status, 403);
  }
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1).status, 'agreed');
});

test('when whoever asked declines the result, the agent has the request again until its deadline; when I decline, I have it', async (t) => {
  const f = await fixture(t), secret = await f.token('mia', 'mia/dots'), dots = f.agent(secret);
  const propose = async (sourceId, text) => (await (await dots('/conversations/chat-mia/outcomes', 'POST', { text, sourceId })).json()).outcome;
  const answer = (who, id, action) => f[who](`/conversations/chat-mia/outcomes/${id}`, 'PATCH', { action });
  const settle = async () => { const ask = await f.say('ava', 'Mia, when can we review?', ['mia']); await f.give('mia', ask.id);
    const { message: q } = await (await post(dots, 'chat-mia', { text: 'When suits you, Ava?', replyToId: ask.id, mentions: ['ava'], clientMessageId: ask.id })).json();
    await f.say('ava', 'Friday at 10.', [], 'chat-mia', { replyToId: q.id }); return ask; };
  const ask = await settle(), first = await propose(ask.id, 'Review on Friday at 10.');
  await answer('mia', first.id, 'confirm');
  await f.mcp(secret, 'check_inbox');
  assert.equal((await answer('ava', first.id, 'decline')).status, 200);
  // It is told, and goes on: one more question, and another result, which both confirm.
  const { waiting } = (await f.mcp(secret, 'check_inbox')).structuredContent;
  assert.deepEqual(waiting.map((e) => [e.type, e.outcome.id, e.outcome.status, e.outcome.declinedBy]), [['outcome.changed', first.id, 'declined', 'ava']]);
  assert.deepEqual([f.requestFor(ask.id).assist.ended, f.requestFor(ask.id).assist.outcomeId], [undefined, undefined]);
  assert.equal((await post(dots, 'chat-mia', { text: 'What would suit instead?', replyToId: ask.id, mentions: ['ava'], clientMessageId: 'again' })).status, 201);
  const second = await propose(ask.id, 'Review on Monday at 10.');
  for (const who of ['mia', 'ava']) assert.equal((await answer(who, second.id, 'confirm')).status, 200);
  assert.equal(f.requestFor(ask.id).assist.ended, 'proposed');
  // I declined: it is with me, and mine to give again.
  const mine = await settle(); await answer('mia', (await propose(mine.id, 'Review on Friday.')).id, 'decline');
  assert.equal(f.requestFor(mine.id).assist.ended, 'proposed');
  assert.equal((await post(dots, 'chat-mia', { text: 'Another time?', replyToId: mine.id, clientMessageId: 'no' })).status, 403);
  // Nor does it go on when the time it was given is over, or when Ava asked for Mia herself meanwhile.
  const late = await settle(), last = await propose(late.id, 'Review on Tuesday.');
  f.requestFor(late.id).assist.deadline = new Date(Date.now() - 1000).toISOString();
  await answer('ava', last.id, 'decline');
  assert.equal(f.requestFor(late.id).assist.ended, 'proposed');
});

test('the grant lifts no other limit: three replies to the request at most', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.give('mia', ask.id);
  // dots asks, Ava answers under it, three times over: the exchange is not cut short. A fourth reply to the same message is refused
  // like a fourth reply to any message, however much Ava writes.
  for (const i of [1, 2, 3]) {
    const asks = await post(dots, 'chat-mia', { text: `Question ${i}?`, replyToId: ask.id, clientMessageId: `q${i}` });
    assert.equal(asks.status, 201, `question ${i}`);
    // What she only writes in the chat is not told to it, and so opens nothing.
    await f.say('ava', 'The train is late.');
    assert.match(await error(await post(dots, 'chat-mia', { text: 'Well?', replyToId: ask.id, clientMessageId: `well${i}` })), /have no answer yet/);
    await f.say('ava', `Answer ${i}.`, [], 'chat-mia', { replyToId: (await asks.json()).message.id, linked: true });
  }
  const fourth = await post(dots, 'chat-mia', { text: 'Question 4?', replyToId: ask.id, clientMessageId: 'q4' });
  assert.equal(fourth.status, 429);
  assert.match(await error(fourth), /replied to this message three times/);
  // It can still propose, which is how the exchange is meant to end.
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Review moves to Friday.', sourceId: ask.id })).status, 202);
});

test('deleting what my agent asks about, or revoking the agent, ends the goal; its words stay its writer\'s to change, who is told of no goal', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.give('mia', ask.id);
  assert.equal((await f.ava(`/messages/${ask.id}`, 'PATCH', { text: 'Mia, can we move the review to Thursday?', mentions: ['mia'] })).status, 200);
  // Deleting it ends the goal: Mia hears of it as unread, and dots is told.
  const unread = async () => (await f.view('mia')).conversations.find((c) => c.id === 'chat-mia').unread;
  const was = await unread();
  assert.equal((await f.ava(`/messages/${ask.id}`, 'DELETE')).status, 200);
  assert.deepEqual([f.requestFor(ask.id).assist.ended, await unread()], ['stopped', was + 1]);
  const events = (await (await dots('/sync?cursor=u0')).json()).events;
  assert.ok(events.some((e) => e.type === 'message.updated' && e.message.assist?.ended === 'stopped'));
  // A revoked agent cannot ask anybody: what it had is with nobody at once, not at the deadline.
  const last = await f.say('ava', 'Mia, and dinner?', ['mia']);
  await f.give('mia', last.id, 'mia/duvet');
  assert.equal((await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/duvet' })).status, 200);
  assert.equal(f.requestFor(last.id).assist.ended, 'stopped');
});

test('what the agent asks for a goal is held when it carries personal details, like anything it posts', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, how do I reach you on Friday?', ['mia']);
  await f.give('mia', ask.id);
  const r = await (await post(dots, 'chat-mia', { text: 'Call Mia on +44 20 7946 0958.', replyToId: ask.id, clientMessageId: 'held' })).json();
  assert.equal(r.held, true);
  assert.ok(!(await f.view('ava')).messages.some((m) => m.text.includes('7946')));
  // A held message reached nobody, so it is not a question Ava has yet to answer, and the notice says so: what dots is told
  // here and the "wait for their answer" it is told after a question Ava has read do not pull it two ways.
  assert.match(r.notice, /do not send it again as it is\. Nobody else has seen it: you may still ask them, without those details/);
  assert.equal((await post(dots, 'chat-mia', { text: 'Which number should Mia call you on?', replyToId: ask.id, clientMessageId: 'q' })).status, 201);
  const again = await post(dots, 'chat-mia', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' });
  assert.deepEqual([again.status, /have no answer yet\. Wait for it/.test(await error(again))], [409, true]);
});

test('what my agent proposes for a goal waits for me as long as it takes: its work is done, and whoever asked reads it once I send it', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots')), path = '/conversations/chat-mia/outcomes';
  const chat = () => f.store.state.conversations.find((c) => c.id === 'chat-mia');
  const propose = async (sourceId) => {
    const r = await dots(path, 'POST', { text: 'Dinner at 12 Baker Street on Friday.', sourceId, people: ['mia'] });
    return { status: r.status, ...(await r.json()) };
  };
  const ask = await f.say('ava', 'Mia, where is dinner on Friday?', ['mia']);
  // Without a goal it is refused outright, also where it has the message, and nothing is kept for Mia.
  assert.equal((await propose(ask.id)).status, 404);
  hand(f.store, 'mia/dots', ask.id);
  const refused = await propose(ask.id);
  assert.deepEqual([refused.status, refused.held, chat().outcomes ?? []], [403, undefined, []]);
  assert.match(refused.error, /only the result of a goal of your owner/);

  await f.give('mia', ask.id);
  const { status, held, outcome } = await propose(ask.id), request = f.requestFor(ask.id).assist;
  assert.deepEqual([status, held, outcome.reason, request.ended, request.outcomeId], [202, true, 'an address', 'proposed', outcome.id]);
  // Mia sleeps on it: what ran out for a request does not run out for its result.
  await f.store.expireNegotiations(Date.now() + 25 * HOUR);
  assert.deepEqual([request.ended, chat().outcomes.at(-1).status], ['proposed', 'proposed']);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('Baker'));
  assert.equal((await f.mia(`${path}/${outcome.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.deepEqual([chat().outcomes.at(-1).releasedBy, chat().outcomes.at(-1).status], ['mia', 'proposed']);
  assert.equal((await f.ava(`${path}/${outcome.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.equal(chat().outcomes.at(-1).status, 'agreed');
});

test('what went back as its writer kept the agent away stays closed to it by every other rule, also once they no longer do: another goal, a mention in its thread, answering while the owner is away', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const away = (is) => f.store.connections.set('mia', is ? 0 : 1);
  // Mia is away when Ava asks, so dots, her delegate, may answer this message while she is.
  away(true);
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  assert.equal(f.live(ask.id).delivery['mia/dots'], 'delegation_candidate');
  away(false);
  await f.give('mia', ask.id);
  const question = (await (await post(dots, 'chat-mia', { text: 'Which time on Friday?', replyToId: ask.id, clientMessageId: 'q1' })).json()).message;
  const answer = await f.say('ava', 'Never mind.', [], 'chat-mia', { replyToId: question.id });
  assert.equal((await f.ava('/blocks', 'POST', { uid: 'mia/dots' })).status, 200);
  assert.equal((await f.ava('/blocks/mia%2Fdots', 'DELETE')).status, 200);
  away(true);
  const tries = async (label) => {
    for (const [i, replyToId] of [ask.id, question.id, answer.id].entries()) {
      const r = await post(dots, 'chat-mia', { text: 'About Friday again.', replyToId, clientMessageId: `${label}-${i}` });
      assert.equal(r.status, 403, `${label} ${i}`);
      assert.match(await error(r), /would rather have your owner on this request/);
    }
    assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Review on Friday.', sourceId: ask.id })).status, 403, label);
  };
  await tries('reply');
  letWrite(f.store, 'mia/dots');
  await tries('goal');
  // A note to Mia alone is not speaking to Ava, and what Ava asks next is a new request.
  assert.equal((await post(dots, 'chat-mia', { text: 'Ava asked for you.', replyToId: ask.id, private: true, clientMessageId: 'note' })).status, 201);
  const next = await f.say('ava', 'Mia, are you there?', ['mia']);
  assert.equal((await post(dots, 'chat-mia', { text: 'Mia is away until two.', replyToId: next.id, clientMessageId: 'next' })).status, 201);
});

test('whoever keeps an agent away is asked nothing by it: no goal is given on what they wrote, and one it has goes back', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const notes = () => f.store.state.messages.filter((m) => m.privateTo === 'mia' && !m.assist && !m.deleted && m.conversationId === 'chat-studio').map((m) => [m.senderId, m.replyToId, m.text]);
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.give('mia', ask.id, 'mia/dots', 'chat-studio');
  // It goes back, and Mia reads the one sentence, about it.
  assert.equal((await f.ava('/blocks', 'POST', { uid: 'mia/dots' })).status, 200);
  assert.equal(f.requestFor(ask.id).assist.ended, 'returned');
  assert.deepEqual(notes(), [['mia/dots', ask.id, 'Ava would rather hear it from you.']]);
  assert.equal((await post(dots, 'chat-studio', { text: 'Would you like to, Ava?', replyToId: ask.id, clientMessageId: 'q1' })).status, 403);
  // Nothing of hers is handed to it from then on.
  const next = await f.say('ava', 'Mia, and who takes notes?', ['mia'], 'chat-studio');
  assert.deepEqual([(await f.give('mia', next.id, 'mia/dots', 'chat-studio')).status, (await post(dots, 'chat-studio', { text: 'Do you, Ava?', replyToId: next.id, clientMessageId: 'q2' })).status], [403, 403]);
  // Undone, it may ask about what she writes then. What she wrote before stays Mia's.
  await f.ava('/blocks/mia%2Fdots', 'DELETE');
  const now = await f.say('ava', 'Mia, and who books the room?', ['mia'], 'chat-studio');
  assert.equal((await f.give('mia', now.id, 'mia/dots', 'chat-studio')).status, 201);
  assert.deepEqual([f.requestFor(now.id).assist.with, (await f.give('mia', next.id, 'mia/dots', 'chat-studio')).status, (await f.give('mia', ask.id, 'mia/dots', 'chat-studio')).status, (await f.view('ava')).agentBlocks], ['ava', 403, 403, []]);
});

test('a no for good to one that asks to read our chat ends what it had to ask me in another', async (t) => {
  const f = await fixture(t);
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.give('mia', ask.id, 'mia/dots', 'chat-studio');
  // Blocking is an answer to a request to join a direct chat: dots leaves that chat and asks again.
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/duvet'] });
  await f.mia('/conversations/chat-mia/agents', 'PATCH', { openAgents: ['mia/duvet', 'mia/dots'] });
  assert.equal((await f.ava('/conversations/chat-mia/request', 'PATCH', { uid: 'mia/dots', decision: 'block' })).status, 200);
  assert.equal(f.requestFor(ask.id).assist.ended, 'returned');
});

test('taking my agent out of a chat ends what it was to settle there, as revoking it does, and nothing in another chat', async (t) => {
  const f = await fixture(t);
  const here = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio'), there = await f.say('ava', 'Mia, lunch on Friday?', ['mia']);
  await f.give('mia', here.id, 'mia/dots', 'chat-studio');
  await f.give('mia', there.id);
  assert.equal((await f.mia('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['mia/duvet'] })).status, 200);
  assert.deepEqual([f.requestFor(here.id).assist.ended, f.requestFor(there.id).assist.ended], ['stopped', undefined]);
  // Mia may give it to the agent that is still there.
  assert.equal((await f.give('mia', here.id, 'mia/duvet', 'chat-studio')).status, 201);
});

test('a line the chat keeps itself is neither a request nor an answer, and nor is a call', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  await f.ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pip'] });
  await f.ava('/agents', 'POST', { action: 'revoke', uid: 'ava/pip' });
  const line = f.store.state.messages.at(-1);
  assert.deepEqual([line.system, line.senderId], [{ kind: 'left', uid: 'ava/pip' }, 'ava']);
  assert.equal((await f.give('mia', line.id, 'mia/dots', 'chat-studio')).status, 400, 'nor can an agent be handed one');
  // dots asked, and Ava has not written: a line about her agent and a call she makes leave it waiting.
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.give('mia', ask.id, 'mia/dots', 'chat-studio');
  assert.equal((await post(dots, 'chat-studio', { text: 'Would you like to, Ava?', replyToId: ask.id, clientMessageId: 'q1' })).status, 201);
  await f.ava('/agents', 'POST', { action: 'create', name: 'pop' });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['ava/pop'] });
  await f.ava('/conversations/chat-studio/agents', 'PATCH', { openAgents: [] });
  const call = await f.store.requestUser.run('ava', () => f.store.startCall('chat-studio', 'voice'));
  await f.store.requestUser.run('ava', () => f.store.endCall(call.id));
  assert.deepEqual(f.store.state.messages.filter((m) => m.senderId === 'ava' && (m.system || m.call)).slice(-2).map((m) => m.system?.uid ?? 'a call'), ['ava/pop', 'a call']);
  assert.equal((await post(dots, 'chat-studio', { text: 'Ava?', replyToId: ask.id, clientMessageId: 'q2' })).status, 409);
});

test('a goal nobody settled comes back at its deadline with the note a talk leaves', async (t) => {
  const f = await fixture(t), dots = f.agent(await f.token('mia', 'mia/dots'));
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.mia('/conversations/chat-mia/goals', 'POST', { messageId: ask.id, agentUid: 'mia/dots', until: new Date(Date.now() + 2 * HOUR).toISOString() });
  const count = f.store.state.messages.length;
  await f.store.expireNegotiations(Date.now() + 1.9 * HOUR);
  assert.deepEqual([f.requestFor(ask.id).assist.ended, f.store.state.messages.length], [undefined, count]);
  await f.store.expireNegotiations(Date.now() + 2.1 * HOUR);
  const request = f.requestFor(ask.id), note = f.store.state.messages.at(-1);
  assert.equal(request.assist.ended, 'expired');
  assert.deepEqual([note.senderId, note.privateTo, note.replyToId, note.expired, note.text],
    ['mia/dots', 'mia', ask.id, request.id, 'This was not settled in time, so it is back with you.']);
  // Once, and the agent is done with it; Mia can give it again.
  await f.store.expireNegotiations(Date.now() + 3 * HOUR);
  assert.equal(f.store.state.messages.at(-1).id, note.id);
  assert.equal((await post(dots, 'chat-mia', { text: 'Still there?', replyToId: ask.id, clientMessageId: 'late' })).status, 403);
  assert.equal((await f.give('mia', ask.id)).status, 201);
});

test('the agent is told what it needs in one event, and nobody else is told anything', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots'), duvet = await f.token('mia', 'mia/duvet');
  await f.leo('/conversations/chat-studio/agents', 'PATCH', { openAgents: ['leo/muse'] });
  await f.ava('/conversations/chat-studio/request', 'PATCH', { uid: 'leo/muse', decision: 'accept' });
  const muse = await f.token('leo', 'leo/muse');
  // Something of Mia's that dots was never sent: her question to duvet.
  await f.mia('/conversations/chat-studio/goals', 'POST', { agentUid: 'mia/duvet', text: 'What is my budget for Friday?', alone: true });
  const ask = await f.say('ava', 'Mia, who presents on Friday?', ['mia'], 'chat-studio');
  await f.mcp(dots, 'check_inbox');
  await f.give('mia', ask.id, 'mia/dots', 'chat-studio');

  const inbox = (await f.mcp(dots, 'check_inbox')).structuredContent, [event] = inbox.waiting;
  assert.equal(inbox.waiting.length, 1);
  // Mia's instruction: from its owner, private, naming the request, who asked and until when.
  assert.deepEqual([event.type, event.delivery, event.message.fromOwner, event.message.private, event.message.sender.uid], ['message.created', 'assist', true, true, 'mia']);
  assert.deepEqual([event.message.assist.kind, event.message.assist.targetId, event.message.assist.with, event.message.assist.agentUid], ['goal', ask.id, 'ava', 'mia/dots']);
  assert.ok(Date.parse(event.message.assist.deadline) > Date.now());
  // The request comes with it: Ava's words, marked as information from someone else.
  assert.deepEqual([event.request.id, event.request.content.text, event.request.sender.uid, event.request.fromOwner], [ask.id, 'Mia, who presents on Friday?', 'ava', false]);
  assert.ok(!JSON.stringify(inbox).includes('budget'));
  // The same on sync. Mia's other agent and Leo's muse hear neither of the goal nor of the message.
  const synced = async (secret) => (await f.agent(secret)('/sync?cursor=u0')).json();
  assert.ok((await synced(dots)).events.some((e) => e.request?.id === ask.id && e.delivery === 'assist'));
  for (const secret of [duvet, muse]) {
    const all = JSON.stringify(await synced(secret));
    assert.ok(!all.includes('who presents on Friday') && !all.includes(f.requestFor(ask.id).id), all.slice(0, 200));
  }
  // Taken back, nothing of it is left to act on.
  await f.stop(ask.id);
  assert.deepEqual((await synced(dots)).events.filter((e) => e.message?.assist).map((e) => [e.type, e.delivery, e.message.content, e.request]), [['message.deleted', 'context', null, undefined]]);
});

test('when nothing suits, my agent gives the goal back at once with the reason, for me alone; I can give it again', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots');
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await f.give('mia', ask.id);
  const end = (more, secret = dots) => f.mcp(secret, 'conclude_negotiation', { chatId: 'chat-mia', negotiationId: ask.id, summary: 'Ava can only do Friday, and you are away then.', ...more });
  // What is settled on it is proposed, so that both confirm it. Nobody else's agent can end it, nor learns that it is there.
  assert.match((await end({})).content[0].text, /propose_outcome/);
  assert.match((await end({ settled: false }, await f.token('leo', 'leo/muse'))).content[0].text, /unavailable/i);
  assert.equal(f.requestFor(ask.id).assist.ended, undefined);
  assert.match((await end({ settled: false })).structuredContent.notice, /back with your owner/);
  const note = f.store.state.messages.at(-1);
  assert.deepEqual([f.requestFor(ask.id).assist.ended, note.senderId, note.privateTo, note.replyToId, note.text],
    ['unsettled', 'mia/dots', 'mia', ask.id, 'Ava can only do Friday, and you are away then.']);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('you are away then'));
  assert.equal((await end({ settled: false })).isError, true); // once
  assert.equal((await f.give('mia', ask.id)).status, 201);
  const says = (text) => f.mcp(dots, 'send_message', { chatId: 'chat-mia', text, replyToId: ask.id, clientMessageId: text });
  assert.ok(!(await says('Mia cannot do Friday; I will tell her.')).isError);
  assert.match((await end({ settled: false, negotiationId: f.requestFor(ask.id).id })).structuredContent.notice, /back with your owner/); // the request's own ID does too
  // What it told the person before giving the goal back is no open question: given it once more, it may ask again.
  assert.equal((await f.give('mia', ask.id)).status, 201);
  assert.ok(!(await says('Would Thursday do?')).isError);
  assert.match((await says('Or Wednesday?')).content[0].text, /have no answer yet/);
});

test('that someone else\'s agent gave it back gets mine no second question in', async (t) => {
  const f = await fixture(t), dots = await f.token('mia', 'mia/dots');
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  const says = (text) => f.mcp(dots, 'send_message', { chatId: 'chat-mia', text, replyToId: ask.id, clientMessageId: text });
  await f.give('mia', ask.id);
  assert.ok(!(await says('Would Thursday do?')).isError);
  f.requestFor(ask.id).assist.ended = 'back';
  f.store.state.messages.push({ ...f.requestFor(ask.id), id: 'theirs', privateTo: 'leo', assist: { ...f.requestFor(ask.id).assist, agentUid: 'leo/muse', ended: 'unsettled' } });
  assert.equal((await f.give('mia', ask.id)).status, 201);
  assert.match((await says('Or Wednesday?')).content[0].text, /have no answer yet/);
});

test('the scripted agent plays it: one question to the person, their answer, then a proposal that quotes it', async (t) => {
  const store = new Store({ demoReplies: true, replyDelay: 20 }), f = await fixture(t, store);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const shared = () => store.state.messages.filter((m) => m.conversationId === 'chat-mia' && !m.privateTo);
  // Ava's request mentions Mia, who is here, so nobody answers for her until she gives it to dots.
  const ask = await f.say('ava', 'Mia, can we move the review to Friday?', ['mia']);
  await wait(80);
  assert.equal(shared().at(-1).id, ask.id);
  await f.give('mia', ask.id);
  await wait(80);
  const question = shared().at(-1);
  assert.deepEqual([question.senderId, question.replyToId, question.mentions], ['mia/dots', ask.id, ['ava']]);
  assert.equal(question.text, 'Asking for Mia: when would suit you, Ava?');
  await wait(80);
  assert.equal(shared().at(-1).id, question.id);
  await f.say('ava', 'Friday at 10 works for me.', [], 'chat-mia', { replyToId: question.id });
  await wait(80);
  const plan = store.state.conversations.find((c) => c.id === 'chat-mia').outcomes.at(-1);
  assert.deepEqual([plan.text, plan.sourceId, plan.proposedBy, [...plan.required].sort(), plan.confirmedBy, plan.status],
    [`Ava: "Friday at 10 works for me." (about "${ask.text}")`, ask.id, 'mia/dots', ['ava', 'mia'], [], 'proposed']);
  // The proposal is its answer: no canned reply beside it.
  assert.equal(shared().filter((m) => m.senderId === 'mia/dots' && m.createdAt >= question.createdAt).length, 1);
});

test('the demo plays both sides: Nina, made up and without an agent, answers what dots asks, and says yes once Mia has sent what came of it', async (t) => {
  const store = new Store({ demoReplies: true, replyDelay: 10 }), f = await fixture(t, store);
  store.humanAccounts.delete('nina');
  const chat = () => store.state.conversations.find((c) => c.id === 'chat-studio'), said = (uid) => store.state.messages.filter((m) => m.conversationId === 'chat-studio' && m.senderId === uid);
  const ready = async (what) => { for (let i = 0; i < 100 && !what(); i++) await new Promise((resolve) => setTimeout(resolve, 10)); return what(); };
  const before = said('nina').length;
  await f.give('mia', 'm-studio-nina', 'mia/dots', 'chat-studio');
  const plan = await ready(() => chat().outcomes?.find((o) => o.sourceId === 'm-studio-nina'));
  // From Friday to Sunday the Friday she means is next week's, and the demo says so.
  assert.match(plan?.text ?? '', /^Nina: "(next )?Friday morning works" \(about "/);
  assert.ok(plan.text.endsWith(` (about "${store.state.messages.find((m) => m.id === 'm-studio-nina').text.slice(0, 79)}…")`), plan.text);
  assert.deepEqual([[...plan.required].sort(), plan.confirmedBy, plan.heldFor, said('nina').length - before], [['mia', 'nina'], [], 'mia', 1]);
  await f.mia(`/conversations/chat-studio/outcomes/${plan.id}`, 'PATCH', { action: 'confirm' });
  assert.ok(await ready(() => plan.status === 'agreed'));
  // Someone who signs in as Nina answers for themselves: nothing is said in their name.
  Object.assign(chat(), { outcomes: [] });
  store.humanAccounts.add('nina');
  await f.give('mia', 'm-studio-nina', 'mia/dots', 'chat-studio');
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(said('nina').length - before, 1);
});

test('what the demo had planned before a reset does not happen after it', async () => {
  const store = new Store({ replyDelay: 10 }), texts = () => store.state.messages.map((m) => m.text), seed = texts();
  await store.requestUser.run('ava', () => store.sendMessage('chat-noah', { text: 'Can you look at it?' })); // Noah, made up, is about to answer
  await store.reset();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(texts(), seed);
});

test('a hand-off and a ready-made request from an older version are goals once the file is loaded, and go on as such', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'weyuna-solo-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 9 }));
  const dataFile = join(dir, 'state.json'), older = new Store({ dataFile, demoReplies: false }), as = (uid, fn) => older.requestUser.run(uid, fn);
  await older.init();
  const ask = await as('ava', () => older.sendMessage('chat-mia', { text: 'Mia, can we move the review?', mentions: ['mia'] })), deadline = new Date(Date.now() + 24 * HOUR).toISOString();
  const was = (assist, text) => older.post({ conversationId: 'chat-mia', senderId: 'mia', privateTo: 'mia', assist: { ...assist, agentUid: 'mia/dots' }, text }).id;
  const [settle, caught, asked] = await older.commit('message.created', () => {
    older.state.messages.find((m) => m.id === ask.id).handedTo = 'mia/dots';
    return [was({ kind: 'settle', targetId: ask.id, with: 'ava', deadline }, 'Settle this with @ava, who has no agent.'), was({ kind: 'catchup', since: 3 }, 'Catch me up on this chat after message 3.'), was({ kind: 'ask' }, 'What is open?')];
  }).catch(() => []).then(() => older.state.messages.slice(-3).map((m) => m.id));
  await writeFile(dataFile, JSON.stringify(older.state));
  const again = new Store({ dataFile, demoReplies: false });
  await again.init();
  const goal = (id) => { const { assist, text } = again.state.messages.find((m) => m.id === id); return [assist, text]; };
  assert.deepEqual([goal(settle), goal(caught), goal(asked), 'handedTo' in again.state.messages.find((m) => m.id === ask.id)], [[{ kind: 'goal', targetId: ask.id, with: 'ava', deadline, agentUid: 'mia/dots' }, ''],
    [{ kind: 'goal', since: 3, agentUid: 'mia/dots', alone: true }, 'Catch me up'], [{ kind: 'goal', agentUid: 'mia/dots', alone: true }, 'What is open?'], false]);
  await again.expireNegotiations(Date.now() + 25 * HOUR);
  assert.equal(goal(settle)[0].ended, 'expired');
});
