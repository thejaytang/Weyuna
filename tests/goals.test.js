import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Store, meet, talkVia, woken } from './world.js';
import { goes } from '../public/answers.js';
import { silentSince } from '../public/chat-view.js';
import { forOwner } from '../src/agents.js';
import { createApp } from '../server.js';

// Mia wakes dots and says what it should get done; nobody else reads that. dots is in her chats with Ava
// (chat-mia) and Product Studio (chat-studio, with Leo and his muse). Ava has no agent.
const keys = { ava: 'a'.repeat(43), mia: 'm'.repeat(43), leo: 'l'.repeat(43) };

async function fixture(t) {
  const store = new Store({ demoReplies: false }), server = await createApp({ store, loginKeys: keys });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = async (path, method = 'GET', body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
    return { status: r.status, headers: r.headers, ...await r.json().catch(() => ({})) };
  };
  const f = { store };
  for (const uid of Object.keys(keys)) {
    const cookie = (await send('/api/login', 'POST', { key: keys[uid] })).headers.get('set-cookie').split(';')[0];
    f[uid] = (path, method, body) => send(`/api${path}`, method, body, { cookie });
    store.connections.set(uid, 1); // everyone is here, so no agent answers for someone away
  }
  // A real client for an agent: `news` is what it has not heard yet.
  f.agent = async (uid) => {
    const { token } = await f[uid.split('/')[0]]('/agents', 'POST', { action: 'rotate', uid });
    const call = (path, method, body) => send(`/api/agent/v1${path}`, method, body, { authorization: `Bearer ${token}` });
    let cursor = (await call('/sync')).nextCursor, n = 0;
    call.news = async () => { const r = await call(`/sync?cursor=${cursor}`); cursor = r.nextCursor; return r.events; };
    call.write = (chat, body) => call(`/conversations/${chat}/messages`, 'POST', { clientMessageId: `c${++n}`, ...body });
    // The same through a tool, as Dots, Duet and Muse do: what it says, or why not.
    call.tool = async (name, args = {}) => { const { result } = await send('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { authorization: `Bearer ${token}` }); return result.structuredContent ?? result.content[0].text; };
    return call;
  };
  // As people answer: what is plainly an answer to the question of somebody's agent goes to it by itself (`linked`), and to any other line they put its message by hand.
  f.say = async (who, chat, body) => {
    const { messages, conversations } = await f.view(who), asks = body.replyToId === undefined && messages.findLast((m) => m.conversationId === chat && m.senderId.includes('/') && !m.senderId.startsWith(`${who}/`) && !m.privateTo && !m.deleted && f.asked(m, who));
    const plain = asks && conversations.find((c) => c.id === chat).asksMe?.some((v) => v.id === asks.id) && goes(asks.text, body.text);
    return (await f[who](`/conversations/${chat}/messages`, 'POST', { ...body, ...(asks && { replyToId: asks.id, ...(plain && { linked: true }) }) })).message;
  };
  // Whether an agent still waits for what this person says to this line of its.
  f.asked = (m, who) => store.state.messages.some((g) => g.assist?.agentUid === m.senderId && g.conversationId === m.conversationId && !g.deleted && !g.assist.ended && (f.live(m.id).goalId === g.id || [m.id, m.replyToId].includes(g.assist.targetId)) && (!m.mentions?.length || m.mentions.includes(who)));
  // My tap on 给它看, for all that my card asks about.
  f.give = async (goal, who = 'mia') => { const { unseen: lines = [] } = (await f.view(who)).messages.find((m) => m.id === goal.id).assist; return f[who](`/messages/${goal.id}/show`, 'POST', { lines }); };
  f.goal = (body, chat = 'chat-mia', who = 'mia') => f[who](`/conversations/${chat}/goals`, 'POST', { agentUid: 'mia/dots', ...body });
  f.view = (who) => f[who]('/bootstrap');
  // The same as it stands, without how often it was told.
  f.page = async (who) => { const { sync: _sync, ...v } = await f.view(who); return JSON.stringify(v); };
  f.live = (id) => store.state.messages.find((m) => m.id === id);
  // What an agent wrote on an errand that is over: whoever replies to that by hand speaks to it, and nothing else they write does.
  let errands = 0;
  f.line = async (agent, chat = 'chat-mia', agentUid = 'mia/dots') => {
    const who = agentUid.split('/')[0], { message: goal } = await f.goal({ agentUid, text: `Say hello, ${++errands}` }, chat, who), { message } = await agent.write(chat, { text: 'Hello from my owner.', goalId: goal.id });
    await f[who](`/messages/${goal.id}`, 'DELETE');
    return message.id;
  };
  return f;
}

test('a goal reaches my agent alone; what it can do alone it answers in private, and the goal is done', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), duvet = await f.agent('mia/duvet');
  const about = await f.say('ava', 'chat-mia', { text: 'Friday or Saturday for dinner?' });
  await dots.news();
  const hers = () => f.page('ava'), before = await hers();
  const { status, message: goal } = await f.goal({ text: '  What did I miss?  ' });
  assert.deepEqual([status, goal.text, goal.privateTo, goal.assist], [201, 'What did I miss?', 'mia', { kind: 'goal', agentUid: 'mia/dots' }]);
  const [event] = await dots.news();
  assert.deepEqual([event.delivery, event.message.id, event.message.content.text, event.message.fromOwner, event.message.assist.kind], ['assist', goal.id, 'What did I miss?', true, 'goal']);
  const note = await dots.write('chat-mia', { text: 'Ava asks about dinner.', replyToId: goal.id });
  assert.deepEqual([note.status, note.message.private, f.live(goal.id).assist.ended], [201, true, 'answered']);
  // It may stand on a message, which then comes along: also with no words, and also when the agent could have asked Ava about it.
  const on = (await f.goal({ messageId: about.id })).message, [, next] = await dots.news();
  assert.deepEqual([next.message.id, next.message.content.text, next.request.id, next.request.content.text], [on.id, '', about.id, 'Friday or Saturday for dinner?']);
  await dots.write('chat-mia', { text: 'You could say: Saturday.', replyToId: on.id });
  assert.equal(f.live(on.id).assist.ended, 'answered');
  // Ava has no sign of any of it, nor has Mia's other agent.
  assert.equal(await hers(), before);
  assert.deepEqual([await duvet.news(), (await duvet('/conversations/chat-mia/messages')).status], [[], 404]);

  for (const [body, status] of [[{}, 400], [{ text: '   ' }, 400], [{ text: 'x'.repeat(501) }, 400], [{ text: 'x', messageId: 'nothing' }, 400], [{ text: 'x', messageId: goal.id, agentUid: 'mia/duvet' }, 400], [{ messageId: note.message.id }, 400],
    [{ text: 'x', since: -1 }, 400], [{ text: 'x', agentUid: 'leo/muse' }, 400], [{ text: 'x', agentUid: null }, 400]]) {
    assert.equal((await f.goal(body)).status, status, JSON.stringify(body));
  }
  assert.equal((await f.goal({ text: 'x' }, 'chat-noah')).status, 404, 'not her chat');
});

test('my page is told whom my question still misses and what goes along with it, who has answered with something my agent did not get, who would rather hear from me, and whose agent answers first', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-studio', send = async (who, text, more) => (await f[who](`/conversations/${chat}/messages`, 'POST', { text, ...more })).message;
  const page = async (who = 'mia', id = chat) => (await f.view(who)).conversations.find((c) => c.id === id), along = (id, uid = 'mia/dots') => f.mia(`/conversations/${chat}/along?agent=${encodeURIComponent(uid)}&message=${id}`).then(({ away, question }) => ({ away, question }));
  assert.equal((await page()).myQuestion, undefined);
  const q = await send('mia', '@ava @leo when can you come on Saturday?', { mentions: ['ava', 'leo'] });
  await send('leo', 'hahaha');
  const six = await send('ava', 'After six'), mine = { lines: [q.id], asked: ['ava', 'leo'], missing: ['leo'], silent: [], open: true, along: [six.id] };
  assert.deepEqual([(await page()).myQuestion, await along(q.id), (await page('ava')).myQuestion], [mine, { away: undefined, question: mine }, undefined]);
  // With the goal it is the same judge, and says when.
  const { message: goal } = await f.goal({ messageId: q.id }, chat), assist = async () => (await f.view('mia')).messages.find((m) => m.id === goal.id).assist;
  assert.deepEqual([Object.keys((await assist()).answeredAt), (await assist()).confided], [['ava'], undefined]);
  // Something for me alone says only that there is one, also as a reply to me. What answers waits for my tap: nobody there has seen that an agent collects.
  await send('leo', 'Saturday, but do not tell anyone: I lost my job', { replyToId: q.id });
  assert.deepEqual([Object.keys((await assist()).answeredAt), (await assist()).confided, (await assist()).unseen], [['ava'], ['leo'], undefined]);
  const seven = await send('leo', 'After seven', { replyToId: q.id });
  assert.deepEqual([Object.keys((await assist()).answeredAt), (await assist()).confided, (await assist()).unseen], [['ava'], undefined, [seven.id]]);
  await f.give(goal);
  assert.deepEqual([Object.keys((await assist()).answeredAt), (await assist()).unseen], [['ava', 'leo'], undefined]);
  // The same where it asked one friend.
  const { message: ask } = await f.goal({ messageId: 'm-mia-1', text: 'Ask her when' }), asks = (await dots.write('chat-mia', { text: 'Asking for Mia: when, @ava?', replyToId: 'm-mia-1', mentions: ['ava'] })).message;
  await f.ava('/conversations/chat-mia/messages', 'POST', { text: 'I am ill, please keep it to yourself', replyToId: asks.id, linked: true });
  assert.deepEqual((await f.view('mia')).messages.find((m) => m.id === ask.id).assist.confided, ['ava']);
  assert.ok(!JSON.stringify(await f.view('ava')).includes('confided'));
  // Whoever keeps it away: nothing of theirs goes along, and it asks them nothing. I am told once I open the box of that agent, not before.
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  assert.deepEqual(await along(q.id), { away: undefined, question: { ...mine, asked: ['leo'], missing: [], open: false, along: (await along(q.id)).question.along } });
  assert.ok(!(await along(q.id)).question.along.includes(six.id) && (await along(q.id, 'mia/duvet')).question.along.includes(six.id));
  assert.deepEqual([(await along(six.id)).away, (await along(six.id, 'mia/duvet')).away, (await f.mia('/conversations/chat-mia/along?agent=mia%2Fdots')).away], ['ava', undefined, 'ava']);
  assert.equal((await f.ava(`/conversations/${chat}/along?agent=mia%2Fdots&message=${six.id}`)).error, 'No such agent of yours');
  // Whose agent has the line that asks them while they are away: told to whoever writes to them, but not to whom it does not hear.
  const first = async (who) => (await page(who)).awayFirst;
  await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/dots' });
  assert.deepEqual([await first('leo'), await first('ava'), await first('mia')], [['mia'], undefined, undefined]);
  await f.mia('/agents', 'POST', { action: 'undelegate', uid: 'mia/dots' });
  assert.equal(await first('leo'), undefined);
});

test('the question of a friend\'s agent stands under my field, told to me alone: what I send there goes to it, until I have answered and two minutes more, for three tries, or until its goal is over', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-studio', c = f.store.state.conversations.find((v) => v.id === chat);
  const asks = async (who) => (await f.view(who)).conversations.find((v) => v.id === chat).asksMe ?? [], send = async (who, body) => (await f[who](`/conversations/${chat}/messages`, 'POST', body)).message;
  const heard = async () => (await dots.news()).filter((e) => e.delivery === 'mentioned').map((e) => [e.message.content.text, e.goal?.id]), old = (m, minutes) => { f.live(m.id).createdAt = new Date(Date.now() - minutes * 6e4).toISOString(); };
  const { message: goal } = await f.goal({ text: 'Find a time for the demo' }, chat), ask = async (text, mentions) => (await dots.write(chat, { text, goalId: goal.id, mentions })).message;
  const q = await ask('Asking for Mia: @ava @leo Thursday at three, does that work?', ['ava', 'leo']);
  assert.deepEqual([await asks('ava'), await asks('leo'), await asks('mia')], [[{ id: q.id }], [{ id: q.id }], []]);
  // Nina is asked nothing, and nothing in the page of whoever is says for which goal it is, or who else is.
  const nina = f.store.requestUser.run('nina', () => f.store.snapshot('nina'));
  assert.deepEqual([nina.conversations.find((v) => v.id === chat).asksMe, JSON.stringify(await f.view('ava')).includes(goal.id)], [undefined, false]);
  // Said to somebody else, or a reply to something else, it goes without the link; so does what she sends under what never asked her.
  const under = { replyToId: q.id, linked: true }, link = async (who, body) => { const m = await send(who, { ...under, ...body }); return [m.replyToId, m.linked]; }, none = [null, undefined], other = await send('leo', { text: 'Has anybody seen my scarf?' });
  assert.deepEqual([await link('ava', { text: '@leo it is at mine', mentions: ['leo'] }), await link('ava', { text: 'Leo, are you all right?' }), await link('ava', { text: 'are you coming too, Leo?' }), await link('mia', { text: 'Thursday' }), await link('ava', { text: 'Red?', replyToId: other.id }), await link('ava', { text: 'who has a ladder?' })], [none, none, none, none, none, none]);
  assert.deepEqual(await heard(), []);
  // Nor does what is no plain answer: a hello, a put-off, a day in something else, or a photo with a day beside it. The question stands there still.
  for (const text of ['good morning', 'let me check, @mia', 'By the way, is that bakery open on Thursday?', 'I lost my job, by the way', 'Leo, Friday works too']) assert.deepEqual(await link('ava', { text, mentions: text.includes('@mia') ? ['mia'] : [] }), none, text);
  assert.deepEqual([await link('ava', { text: 'Thursday', attachments: [{ name: 'a.png', type: 'image/png', size: 68, url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }] }), await asks('ava'), await heard()], [none, [{ id: q.id }], []]);
  // A bare yes is for whoever wrote last, also where that quotes the question; a day is not.
  const quoted = await send('leo', { text: 'I cannot. Could you bring me some food, Ava?', replyToId: q.id });
  assert.deepEqual(await link('ava', { text: 'sure' }), none);
  f.live(quoted.id).deleted = true;
  await send('mia', { text: 'I am in the shower' });
  assert.deepEqual([await link('ava', { text: 'Works for me' }), await heard()], [none, []]);
  f.live(f.store.state.messages.findLast((m) => m.text === 'I am in the shower').id).deleted = true;
  for (const m of f.store.state.messages) if (m.seq > f.live(q.id).seq && m.conversationId === chat && ['ava', 'leo', 'mia'].includes(m.senderId) && !m.privateTo) m.deleted = true;
  const yes = await send('ava', { ...under, text: 'Works for me' }), [{ until }] = await asks('ava');
  assert.equal(Date.parse(until) - Date.parse(yes.createdAt), 120_000);
  await send('ava', { ...under, text: 'but not before three' });
  assert.deepEqual(await heard(), ['Works for me', 'but not before three'].map((text) => [text, goal.id]));
  assert.deepEqual(await asks('leo'), [{ id: q.id }], 'Leo has yet to answer');
  // What it finds beside its goal are those answers, and nothing else she wrote meanwhile.
  await send('ava', { text: 'My knee hurts again' });
  const { waiting } = await dots('/sync?duty=test'), answered = (await dots.tool('check_inbox')).waiting.findLast((e) => e.goal)?.goal.answered.map((m) => m.content.text);
  assert.deepEqual([waiting.length > 0, answered], [true, ['Works for me', 'but not before three']]);
  // Asked something else by somebody meanwhile, or once whoever asked has written again, or two minutes later, she writes to the chat again.
  for (const [who, text, mentions] of [['leo', '@ava are you hungry?', ['ava']], ['leo', 'Ava, are you hungry?'], ['mia', 'Great, thank you']]) {
    await send(who, { text, mentions });
    assert.deepEqual(await asks('ava'), [], text);
    f.live(f.store.state.messages.at(-1).id).deleted = true;
    assert.equal((await asks('ava')).length, 1);
  }
  old(yes, 3);
  assert.deepEqual(await asks('ava'), []);
  // Asked once more, it stands there once more. The × is for the line she writes, and takes one of three tries.
  const more = await ask('Or on Friday at four, @ava, does that work?', ['ava']);
  assert.deepEqual([(await asks('ava')).map((v) => v.id), await asks('leo')], [[more.id], [{ id: q.id }]]);
  for (const passed of ['x'.repeat(50_000), other.id, more.id, more.id]) assert.equal((await f.ava(`/conversations/${chat}`, 'PATCH', { passed })).status, 200);
  assert.deepEqual([f.store.chatPrefs(c, 'ava').passed, (await asks('ava')).map((v) => v.id)], [[more.id, more.id], [more.id]], 'nothing is kept but what asks her');
  assert.deepEqual([(await f.ava(`/conversations/${chat}`, 'PATCH', { passed: more.id })).status, await asks('ava')], [200, []]);
  // The line itself says for which question she took it away, which nobody is told: my card says that it got nothing, and offers it to nobody.
  const kept = await send('ava', { text: 'Friday works', passed: more.id });
  assert.deepEqual([f.live(kept.id).passed, kept.passed, JSON.stringify(await f.view('leo')).includes('passed'), JSON.stringify(await f.view('mia')).includes('passed'), f.store.state.given['mia/dots'][kept.id]], [more.id, undefined, false, false, undefined]);
  assert.equal((await send('ava', { text: 'Friday', passed: other.id })).passed, undefined);
  // What it only tells them is no question; the one before stands there still.
  await ask('Mia brings the cable, @leo.', ['leo']);
  assert.deepEqual(await asks('leo'), [{ id: q.id }]);
  // Whatever else he writes takes nothing from it.
  for (const text of ['so tired today', 'my cat was sick', 'what for?', 'let me think', 'the bus broke down']) assert.deepEqual(await link('leo', { text }), none);
  assert.deepEqual(await asks('leo'), [{ id: q.id }]);
  Object.assign(q, await ask('And you, @leo, does Thursday work?', ['leo']));
  assert.deepEqual(await asks('leo'), [{ id: q.id }]);
  // Leo keeps the agent away; and Mia takes her goal back.
  await f.leo('/blocks', 'POST', { uid: 'mia/dots' });
  assert.deepEqual(await asks('leo'), []);
  await f.leo('/blocks/mia%2Fdots', 'DELETE');
  assert.deepEqual(await asks('leo'), [{ id: q.id }]);
  await f.mia(`/messages/${goal.id}`, 'DELETE');
  assert.deepEqual([await asks('leo'), await link('leo', { text: 'Three is fine' })], [[], none]);
  // One that stands in for its owner asks as long as that one has not written here.
  await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/dots' });
  f.store.connections.delete('mia');
  const hers = await send('ava', { text: '@mia when do you land?', mentions: ['mia'], also: 'mia' }), back = (await dots.write(chat, { text: 'Mia is away. Is it urgent?', replyToId: hers.id })).message;
  assert.deepEqual([await asks('ava'), await asks('leo')], [[{ id: back.id }], []]);
  f.store.connections.set('mia', 1);
  await send('mia', { text: 'At five' });
  assert.deepEqual(await asks('ava'), []);
});

test('to a question of an agent whose answers no words tell nothing goes by itself, and nothing stands under the field; by hand it goes, and else my card asks me about the first line after it', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-mia', { message: goal } = await f.goal({ text: 'Ask Ava what cake she likes' }), { message: q } = await dots.write(chat, { text: 'Asking for Mia: which cake do you like?', goalId: goal.id });
  const send = async (body) => (await f.ava(`/conversations/${chat}/messages`, 'POST', body)).message, card = async () => { const { answeredAt, unseen, wrote } = (await f.view('mia')).messages.find((m) => m.id === goal.id).assist; return [Object.keys(answeredAt), unseen, wrote]; };
  assert.equal((await f.view('ava')).conversations.find((c) => c.id === chat).asksMe, undefined);
  await dots.news();
  await send({ text: 'good morning' });
  assert.deepEqual(await card(), [[], undefined, undefined]);
  const first = await send({ text: 'The one with lemon', replyToId: q.id, linked: true });
  await send({ text: 'It is snowing here' });
  assert.deepEqual([first.replyToId, await card(), (await dots.news()).length], [null, [[], [first.id], undefined], 0]);
  await f.give(goal);
  const [event] = await dots.news();
  assert.deepEqual([event.delivery, event.message.content.text, await card()], ['mentioned', 'The one with lemon', [['ava'], undefined, undefined]]);
  // The tick of what I gave it says so to her at once, for it is what my agent had asked itself.
  assert.deepEqual([(await f.view('ava')).messages.find((m) => m.id === first.id).had, f.store.state.given['mia/dots'][first.id]], [{ 'mia/dots': 'given' }, 'answer']);
  const hand = await send({ text: 'or chocolate', replyToId: q.id });
  assert.deepEqual([(await dots.news()).map((e) => e.message.content.text), (await f.view('ava')).messages.find((m) => m.id === hand.id).had], [['or chocolate'], { 'mia/dots': 'answer' }]);
  // It asks on: what nobody can place from before that is over with the answer she gave then, and my card waits for her anew.
  await dots.write(chat, { text: 'Asking for Mia: and which drink?', goalId: goal.id });
  assert.deepEqual(await card(), [[], undefined, undefined]);
});

test('what answers my question after my agent has asked on about something else is not lost: my card offers it', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-studio', mine = await f.say('mia', chat, { text: 'What time do we meet on Saturday?' });
  const { message: goal } = await f.goal({ messageId: mine.id, text: 'Find out' }, chat), unseen = async () => (await f.view('mia')).messages.find((m) => m.id === goal.id).assist.unseen;
  await dots.write(chat, { text: 'Asking for Mia: @ava who brings the lamps?', goalId: goal.id, replyToId: mine.id, mentions: ['ava'] });
  const say = async (text) => (await f.ava(`/conversations/${chat}/messages`, 'POST', { text })).message; // typed in the chat, under nothing
  const nine = await say('Saturday at nine works, did you see the match'), lamps = [await say('the train was late again'), await say('I can bring two lamps I think')][1];
  assert.deepEqual((await unseen())?.toSorted(), [nine.id, lamps.id].toSorted());
});

test('behind the tick a friend does not read that I gave my agent a line of theirs from before it asked them anything, also once my own question is taken back', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-studio', had = async (m) => [f.store.state.given['mia/dots'][m.id], (await f.view('ava')).messages.find((v) => v.id === m.id).had];
  const mine = await f.say('mia', chat, { text: 'Which cake do you all like?' }), { message: goal } = await f.goal({ messageId: mine.id, text: 'Find out which cake' }, chat), hers = await f.say('ava', chat, { text: 'The one with lemon' });
  await dots.write(chat, { text: 'Asking for Mia: @ava and which colour?', goalId: goal.id, mentions: ['ava'] });
  await f.give(goal);
  assert.deepEqual(await had(hers), ['answer', undefined]);
  await f.mia(`/messages/${mine.id}`, 'DELETE');
  assert.deepEqual(await had(hers), ['answer', undefined]);
});

test('of what she writes to my agent\'s question in a chat of two my card asks me about what may be an answer, says so of what only I got, and never that she is silent', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-mia', { message: goal } = await f.goal({ text: 'Find a day for the stickers' }), { message: q } = await dots.write(chat, { text: 'Asking for Mia: Sunday, does that work?', goalId: goal.id });
  const send = async (text, body) => (await f.ava(`/conversations/${chat}/messages`, 'POST', { text, ...body })).message, card = async () => { const { answeredAt, unseen, confided, wrote } = (await f.view('mia')).messages.find((m) => m.id === goal.id).assist; return [Object.keys(answeredAt), unseen, confided, wrote]; };
  await dots.news();
  for (const text of ['hello', 'let me check', 'By the way, is that bakery open on weekends?']) await send(text);
  assert.deepEqual(await card(), [[], undefined, undefined, undefined], 'a hello, a put-off and what asks about something else say nothing of it');
  await send('The usual place');
  assert.deepEqual(await card(), [[], undefined, undefined, ['ava']], 'nobody can place that');
  await send('Sunday works', { passed: q.id });
  assert.deepEqual(await card(), [[], undefined, ['ava'], undefined], 'she took the question away for this one');
  const mum = await send('Mum is coming on Sunday');
  assert.deepEqual([await card(), (await dots.news()).length], [[[], [mum.id], undefined, undefined], 0]);
  // A plain answer goes by itself; what stands beside it on my card is still mine to give.
  const yes = await send('Monday works', { replyToId: q.id, linked: true });
  assert.deepEqual([yes.linked, await card(), (await dots.news()).map((e) => e.message.content.text)], [true, [['ava'], [mum.id], undefined, undefined], ['Monday works']]);
  // An edited line is judged anew: with a day in it dots has the new words, without an answer it has none, and my card asks.
  await f.ava(`/messages/${yes.id}`, 'PATCH', { text: 'Tuesday works' });
  assert.deepEqual([(await dots(`/conversations/${chat}/messages`)).messages.at(-1).content.text, f.live(yes.id).linked], ['Tuesday works', true]);
  await f.ava(`/messages/${yes.id}`, 'PATCH', { text: 'I have to work on Tuesday' });
  assert.deepEqual([f.live(yes.id).linked, f.live(yes.id).replyToId, f.store.state.given['mia/dots'][yes.id], await card()], [undefined, null, undefined, [[], [mum.id, yes.id], undefined, undefined]]);
  await f.ava(`/messages/${yes.id}`, 'PATCH', { text: 'Wednesday works' });
  assert.deepEqual([f.store.state.given['mia/dots'][yes.id], await card()], [undefined, [[], [mum.id, yes.id], undefined, undefined]], 'edited into an answer it does not go by itself');
});

test('a line for which somebody took the question of an agent away reaches it by no other way, also where it collects answers to a question of its owner as well', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', ask = await f.say('mia', chat, { text: 'Who brings what on Saturday?' }), { message: own } = await f.goal({ messageId: ask.id }, chat), { message: goal } = await f.goal({ text: 'Ask who has a lamp' }, chat);
  const { message: q } = await dots.write(chat, { text: 'Asking for Mia: who brings the lamps?', goalId: goal.id });
  await dots.news();
  const line = (await f.ava(`/conversations/${chat}/messages`, 'POST', { text: 'I bring two lamps', passed: q.id })).message, card = async (id) => { const { unseen, confided } = (await f.view('mia')).messages.find((m) => m.id === id).assist; return [unseen, confided]; };
  assert.deepEqual([f.store.state.given['mia/dots'][line.id], await dots.news(), await card(goal.id), await card(own.id)], [undefined, [], [undefined, ['ava']], [undefined, ['ava']]]);
});

test('disconnected and connected again while a goal of before is still open, my agent keeps nobody in that chat from writing', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', ask = await f.say('mia', chat, { text: 'Who brings what on Saturday?' }), { message: goal } = await f.goal({ messageId: ask.id }, chat);
  await f.say('ava', chat, { text: 'I bring candles', replyToId: ask.id });
  await f.give(goal);
  await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/dots' });
  await f.agent('mia/dots');
  assert.equal((await f.leo(`/conversations/${chat}/messages`, 'POST', { text: 'The table' })).status, 201);
  assert.ok(dots);
});

test('a line that I gave my agent with a tap is mine to give anew once it has other words, unless they are plainly an answer', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-mia', { message: goal } = await f.goal({ text: 'Find a day for the stickers' });
  await dots.write(chat, { text: 'Asking for Mia: Sunday, does that work?', goalId: goal.id });
  const mum = (await f.ava(`/conversations/${chat}/messages`, 'POST', { text: 'Mum is coming on Sunday' })).message, reads = async () => (await dots(`/conversations/${chat}/messages`)).messages.filter((m) => m.sender.uid === 'ava').map((m) => m.content.text), offers = async () => (await f.view('mia')).messages.find((m) => m.id === goal.id).assist.unseen, edit = (text) => f.ava(`/messages/${mum.id}`, 'PATCH', { text });
  await f.give(goal);
  assert.deepEqual([await reads(), await offers()], [['Mum is coming on Sunday'], undefined]);
  await edit('Sunday works, but only after three');
  assert.deepEqual([await reads(), await offers()], [['Sunday works, but only after three'], undefined]);
  await edit('Mum says on Sunday you never help');
  assert.deepEqual([await reads(), await offers()], [[], [mum.id]]);
});

test('chat that went along with my question makes nobody one who has answered, and holds back no answer of theirs from my card', async (t) => {
  const f = await fixture(t), chat = 'chat-trip', ask = await f.say('mia', chat, { text: 'Which day suits you?' }), late = await f.say('leo', chat, { text: 'the train was late again' });
  const { along } = (await f.view('mia')).conversations.find((c) => c.id === chat).myQuestion, { message: goal } = await f.goal({ messageId: ask.id, along }, chat), card = async () => { const { answeredAt, unseen } = (await f.view('mia')).messages.find((m) => m.id === goal.id).assist; return [Object.keys(answeredAt), unseen]; };
  assert.deepEqual([along, await card()], [[late.id], [[], undefined]]);
  for (const m of [ask, late]) f.live(m.id).createdAt = new Date(Date.now() - 36e5).toISOString();
  const day = await f.say('leo', chat, { text: 'Saturday works, did you see the match yesterday?' });
  assert.deepEqual(await card(), [[], [day.id]]);
});

test('once my agent has asked on, what they write belongs to that question: a line that may answer it stands on my card, whatever they have answered before', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-mia', { message: goal } = await f.goal({ text: 'Find a day for the stickers' }), ask = async (text) => (await dots.write(chat, { text, goalId: goal.id })).message;
  const q = await ask('Asking for Mia: Sunday, does that work?'), send = async (text, body) => (await f.ava(`/conversations/${chat}/messages`, 'POST', { text, ...body })).message, card = async () => { const { answeredAt, unseen, wrote } = (await f.view('mia')).messages.find((m) => m.id === goal.id).assist; return [Object.keys(answeredAt), unseen, wrote]; };
  const yes = await send('Works for me', { replyToId: q.id, linked: true });
  assert.deepEqual([yes.linked, await card()], [true, [['ava'], undefined, undefined]]);
  for (const id of [q.id, yes.id]) f.live(id).createdAt = new Date(Date.now() - 6 * 6e4).toISOString();
  assert.ok((await ask('And at what time?')).id);
  assert.deepEqual(await card(), [[], undefined, undefined], 'she has yet to answer that');
  await send('They are drilling downstairs');
  assert.deepEqual(await card(), [[], undefined, ['ava']]);
  const three = await send('Three, by the way my mum called again');
  assert.deepEqual([three.linked, await card()], [undefined, [[], [three.id], undefined]]);
});

test('while the question of an agent waits for somebody nothing they write goes to whoever answers for a friend who is away', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-mia', { message: goal } = await f.goal({ text: 'Find a day for the stickers' });
  await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/dots' });
  await dots.write(chat, { text: 'Asking for Mia: Sunday, does that work?', goalId: goal.id });
  f.store.connections.delete('mia');
  const page = async () => (await f.view('ava')).conversations.find((c) => c.id === chat), bakery = (await f.ava(`/conversations/${chat}/messages`, 'POST', { text: 'Is that bakery open on weekends?', also: 'mia' })).message;
  assert.deepEqual([(await page()).asksMe.length, f.store.state.given['mia/dots'][bakery.id]], [1, undefined]);
  await f.mia(`/messages/${goal.id}`, 'DELETE');
  const again = (await f.ava(`/conversations/${chat}/messages`, 'POST', { text: 'Is that bakery open on weekends?', also: 'mia' })).message;
  assert.deepEqual([(await page()).asksMe, (await page()).awayFirst, f.store.state.given['mia/dots'][again.id]], [undefined, ['mia'], 'away']);
});

test('a line goes to the agent of somebody who is away only where its writer read that it does (`also`), and only if it asks them; that it was sent so nobody is told, nor that they are away', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), given = f.store.state.given['mia/dots'] ??= {}, here = (is) => (is ? f.store.connections.set('mia', 1) : f.store.connections.delete('mia'));
  const send = async (who, chat, body) => (await f[who](`/conversations/${chat}/messages`, 'POST', body)).message, went = async (who, chat, body) => given[(await send(who, chat, body)).id];
  await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/dots' });
  const stands = async () => (await f.view('ava')).conversations.find((c) => c.id === 'chat-mia').awayFirst;
  here(true);
  // Whoever writes to her reads the same, whether she is there or not; while she is, nothing goes.
  assert.deepEqual([await stands(), await went('ava', 'chat-mia', { text: 'Are you coming on Sunday?', also: 'mia' })], [['mia'], undefined]);
  here(false);
  assert.deepEqual(await stands(), ['mia']);
  const line = { text: 'Are you coming on Sunday?' }, named = { text: '@mia are you coming?', mentions: ['mia'] };
  assert.deepEqual([await went('ava', 'chat-mia', line), await went('leo', 'chat-studio', named)], [undefined, undefined], 'sent without it, by whatever way');
  const sent = await send('ava', 'chat-mia', { ...line, also: 'mia' }), quoted = (await f.say('mia', 'chat-mia', { text: 'Back in a minute' })).id;
  here(false);
  assert.deepEqual([given[sent.id], await went('leo', 'chat-studio', { ...named, also: 'mia' })], ['away', 'away']);
  const file = [{ name: 'a.txt', url: 'data:text/plain;base64,aGk=' }];
  for (const [who, chat, body] of [['ava', 'chat-mia', { text: 'I am home' }], ['ava', 'chat-mia', { text: 'Do you know I am ill? Please keep it to yourself' }], ['ava', 'chat-mia', { ...line, replyToId: quoted }], ['ava', 'chat-mia', { ...line, attachments: file }],
    ['leo', 'chat-studio', { text: 'Are you coming?' }], ['leo', 'chat-studio', { text: '@mia happy birthday', mentions: ['mia'] }], ['leo', 'chat-studio', { ...named, also: 'ava' }], ['leo', 'chat-studio', { ...named, also: ['mia'] }]]) {
    assert.equal(await went(who, chat, { also: 'mia', ...body }), undefined, JSON.stringify(body));
  }
  // Behind the tick she reads that it went, and nobody reads anything else of it.
  assert.deepEqual((await f.view('ava')).messages.find((m) => m.id === sent.id).had, { 'mia/dots': 'sent' });
  for (const who of ['ava', 'mia', 'leo']) assert.ok(!JSON.stringify(await f.view(who)).includes('"also"'), who);
  assert.ok(!JSON.stringify(await dots('/sync?cursor=0')).includes('"also"'));
  await f.mia('/agents', 'POST', { action: 'undelegate', uid: 'mia/dots' });
  here(false);
  assert.deepEqual([await stands(), await went('ava', 'chat-mia', { ...line, also: 'mia' })], [undefined, undefined]);
});

test('what I tell my agent at its card reaches it, and with no other question of mine, also once I have taken back the question the card is about', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-studio', c = f.store.state.conversations.find((v) => v.id === chat), at = `/conversations/${chat}/outcomes`;
  const first = await f.say('mia', chat, { text: 'Does Saturday work for the rehearsal?' });
  await f.goal({ messageId: first.id }, chat);
  await dots.news();
  const { outcome: held } = await dots(at, 'POST', { text: 'Rehearsal on Saturday', sourceId: first.id, people: ['ava', 'leo'] });
  await f.say('mia', chat, { text: 'Who brings the cables?' });
  await f.say('ava', chat, { text: 'I do' });
  await f.mia(`/messages/${first.id}`, 'DELETE');
  await dots.tool('check_inbox');
  assert.equal((await f.mia(`${at}/${held.id}`, 'PATCH', { action: 'decline', text: 'Sunday instead', agentUid: 'mia/dots' })).status, 200);
  const goal = (await dots.tool('check_inbox')).waiting.find((e) => e.delivery === 'assist');
  assert.deepEqual([goal.message.content.text, goal.message.refused.text, goal.message.mayAsk, goal.message.question, goal.message.answered, goal.request], ['Sunday instead', 'Rehearsal on Saturday', true, undefined, undefined, undefined]);
  // It asks them anew, in a message of its own, and brings another in its place.
  // Without a name it asks those the card had asked, and not the other two of the group.
  const { status, message: asks } = await dots.write(chat, { text: 'Asking for Mia: Sunday instead?', goalId: goal.message.id });
  assert.deepEqual([status, f.live(goal.message.id).assist.asked.toSorted(), c.memberIds.length > 3], [201, ['ava', 'leo'], true]);
  const { outcome } = await dots(at, 'POST', { text: 'Rehearsal on Sunday', sourceId: asks.id, goalId: goal.message.id });
  assert.deepEqual([outcome.heldFor, outcome.required.toSorted(), c.outcomes.filter((o) => o.status === 'proposed').map((o) => o.text)], ['mia', ['ava', 'leo', 'mia'], ['Rehearsal on Sunday']]);
});

test('what somebody writes at a friend\'s card is not said to the agent on whose line that card stands', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), chat = 'chat-studio', { message: goal } = await f.goal({ text: 'Ask when we rehearse', agentUid: 'leo/muse' }, chat, 'leo');
  const { message: q } = await muse.write(chat, { text: 'Asking for Leo: when do we rehearse?', goalId: goal.id });
  const { outcome } = await f.ava(`/conversations/${chat}/outcomes`, 'POST', { text: 'We rehearse on Saturday', sourceId: q.id, people: ['mia'] });
  await muse.news();
  assert.equal((await f.mia(`/conversations/${chat}/outcomes/${outcome.id}`, 'PATCH', { action: 'decline', text: 'Sunday instead' })).status, 200);
  assert.deepEqual((await muse.news()).filter((e) => e.message?.content.text === 'Sunday instead'), []);
});

test('what I say on what stands between the two of us goes to my agent alone, and the goal goes on from there', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots');
  const ask = await f.say('ava', 'chat-mia', { text: 'Lunch on Wednesday?' });
  const { message: first } = await f.goal({ text: 'Find a time with her', messageId: ask.id });
  // More of it while dots is at it: one goal, with both.
  const { message: more } = await f.goal({ text: 'and not at the harbour', messageId: first.id });
  assert.deepEqual([more.replyToId, more.assist.targetId, more.assist.with, f.live(first.id).assist.ended], [first.id, ask.id, 'ava', 'continued']);
  assert.deepEqual((await dots('/sync?duty=test')).waiting.map((w) => w.messageId), [more.id]);
  const [heard] = (await dots.news()).filter((e) => e.delivery === 'assist');
  assert.deepEqual([heard.message.id, heard.request.id, heard.message.earlier.map((m) => m.content.text)], [more.id, ask.id, ['Find a time with her']]);
  // dots asks her owner alone, and the answer is a goal on the same message again.
  const { message: note } = await dots.write('chat-mia', { text: 'May I tell her that you are at the clinic?', replyToId: more.id });
  const { status, message: answer } = await f.goal({ text: 'No, say nothing of the clinic', messageId: note.id });
  assert.deepEqual([status, answer.replyToId, answer.assist.with], [201, note.id, 'ava']);
  await dots.news();
  assert.equal((await dots.write('chat-mia', { text: 'Would Thursday suit you, Ava?', replyToId: ask.id })).status, 201);
  await f.say('ava', 'chat-mia', { text: 'Yes, at one.' });
  const back = (await dots.news()).at(-1);
  assert.deepEqual(back.goal.earlier.map((m) => [m.content.text, m.fromOwner]), [['Find a time with her', true], ['and not at the harbour', true], ['May I tell her that you are at the clinic?', false]]);
  assert.equal(/clinic|harbour/.test(JSON.stringify(await f.view('ava'))), false);
  // It is over for all of them at once.
  await f.mia(`/messages/${(await f.goal({ text: 'and bring the book', messageId: answer.id })).message.id}`, 'DELETE');
  assert.deepEqual([f.live(answer.id).deleted, f.live(note.id).deleted, (await dots('/sync?duty=test')).waiting], [true, undefined, []]);
});

test('what my agent asks me may bring its answers, two or three short ones, for me alone', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), before = JSON.stringify(await f.view('ava'));
  await f.goal({ text: 'What would you ask her?' });
  const ask = (more) => dots.write('chat-mia', { text: 'May I say why?', private: true, ...more }), refused = async (more) => { const { status, error } = await ask(more); return [status, error]; };
  const few = [400, 'answers must be two or three different ones, each a few words: at most 24 letters, or 12 characters in Chinese. Nothing was sent'];
  for (const answers of [[], ['Yes'], ['a', 'b', 'c', 'd'], ['Yes', ' Yes '], ['Yes', 'Yes\u200b'], ['Yes', ' '], ['Yes', '\u200b'], ['Yes', 7], ['Yes', 'x'.repeat(25)], ['可以', '别告诉小雅，就说那天有别的事'], 'Yes or no', { 0: 'Yes', 1: 'No' }]) assert.deepEqual(await refused({ answers }), few, JSON.stringify(answers));
  const alone = [400, 'answers go with a question to your owner alone, outside a talk: private: true, or a reply to what they asked of you. Nothing was sent'];
  const said = await f.say('ava', 'chat-mia', { text: 'Lunch? @dots', mentions: ['mia/dots'] }), { message: goal } = await f.goal({ text: 'Help me reply', messageId: said.id, alone: true });
  assert.deepEqual(await refused({ private: false, replyToId: said.id, answers: ['Yes', 'No'] }), alone, 'nobody else is asked this way');
  assert.deepEqual(await refused({ replyToId: goal.id, draft: true, answers: ['Yes', 'No'] }), alone);
  // At their longest, with white space as nobody typed it and letters nobody sees.
  const { status, message } = await ask({ clientMessageId: 'once', answers: ['  x'.repeat(6).trim(), '别说，接着约就好了吧，嗯', ' You may\nsay\u202e it \u{e0061}\u{e0062}'] });
  assert.deepEqual([status, message.answers], [201, ['x x x x x x', '别说，接着约就好了吧，嗯', 'You may say it']]);
  assert.deepEqual((await f.view('mia')).messages.find((m) => m.id === message.id).answers, message.answers);
  // Sent again it is the same question; with other answers it is another.
  const again = (answers) => ask({ clientMessageId: 'once', answers });
  assert.deepEqual([(await again(message.answers)).message.id, (await again(['Yes', 'No'])).status, (await ask({ clientMessageId: 'once' })).status], [message.id, 409, 409]);
  assert.equal(JSON.stringify((await f.view('ava')).messages.filter((m) => m.id !== said.id)), JSON.stringify(JSON.parse(before).messages));
  // Closed, nothing of it stays.
  await f.mia(`/messages/${message.id}`, 'DELETE');
  assert.deepEqual([f.live(message.id).text, f.live(message.id).answers], ['', undefined]);
  // A tool that does not know the word would drop it in silence, so its schema has it.
  assert.deepEqual((await dots.tool('send_message', { chatId: 'chat-mia', text: 'And now?', private: true, answers: ['Go on', 'Stop'] })).message.answers, ['Go on', 'Stop']);
  assert.equal(await dots.tool('send_message', { chatId: 'chat-mia', text: 'And now?', private: true, answers: ['Go on'] }), few[1]);
});

test('what my agent asks me while it is asking somebody leaves the goal running: their answer still finds it, with or without mine', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ended = (m) => f.live(m.id).assist.ended;
  const ask = await f.say('ava', 'chat-mia', { text: 'When can I have my picture back?' }), { message: goal } = await f.goal({ text: 'Saturday afternoon', messageId: ask.id });
  const mine = (text, on = goal) => dots.write('chat-mia', { text, replyToId: on.id });
  assert.equal((await dots.write('chat-mia', { text: 'What time on Saturday suits you?', replyToId: ask.id })).status, 201);
  for (const text of ['I have asked Ava.', 'Where do you meet?']) assert.deepEqual([(await mine(text)).status, ended(goal)], [201, undefined], text);
  // I say nothing, and Ava answers: the result comes, without a place.
  await dots.news();
  await f.say('ava', 'chat-mia', { text: 'Three' });
  assert.deepEqual((await dots.news()).map((e) => [e.delivery, e.goal?.id]), [['mentioned', goal.id]]);
  const first = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Saturday at three', sourceId: ask.id });
  assert.deepEqual([first.status, first.outcome.heldFor, ended(goal)], [202, 'mia', 'proposed']);
  // I answer meanwhile: that is the same goal going on. What it tells me once Ava has written ends it as ever, a question does not; before it
  // has asked anybody both do.
  const other = await f.say('ava', 'chat-mia', { text: 'And lunch on Sunday?' }), next = (await f.goal({ messageId: other.id, text: 'At one' })).message;
  await dots.write('chat-mia', { text: 'Does one suit you?', replyToId: other.id });
  const { message: where } = await mine('Where?', next), { message: said } = await f.goal({ text: 'At mine', messageId: where.id });
  assert.deepEqual([ended(next), said.assist.with, said.assist.targetId], ['continued', 'ava', other.id]);
  await f.say('ava', 'chat-mia', { text: 'One is fine, what do I bring?' });
  await mine('Ava can at one. What do they bring?', said);
  assert.equal(ended(said), undefined);
  await mine('Ava can at one.', said);
  assert.equal(ended(said), 'answered');
  const last = await f.say('ava', 'chat-mia', { text: 'And Monday?' }), { message: early } = await f.goal({ messageId: last.id, text: 'Maybe' });
  await mine('Shall I ask when?', early);
  assert.equal(ended(early), 'answered');
});

test('two goals about one message: what was asked for the one is no matter of the other, a note ends the one it answers, and a result the one it names', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ended = (m) => f.live(m.id).assist.ended;
  const ask = await f.say('ava', 'chat-mia', { text: 'When can I have my picture back?' }), { message: one } = await f.goal({ text: 'Saturday afternoon', messageId: ask.id });
  assert.equal((await dots.write('chat-mia', { text: 'Does Saturday afternoon suit you?', replyToId: ask.id })).status, 201);
  const { message: two } = await f.goal({ text: 'Which picture is that?', messageId: ask.id });
  await dots.write('chat-mia', { text: 'The one of the harbour.', replyToId: two.id });
  assert.deepEqual([ended(one), ended(two)], [undefined, 'answered']);
  // Ava's yes finds the one for which she was asked. Another goal that has come meanwhile stays, unless the result is its own.
  await dots.news();
  await f.say('ava', 'chat-mia', { text: 'Yes' });
  const [yes, ...more] = await dots.news();
  assert.deepEqual([yes.delivery, yes.goal.id, yes.goal.later.map((m) => [m.content.text, m.fromOwner]), more], ['mentioned', one.id, [['Which picture is that?', true]], []]);
  const { message: three } = await f.goal({ text: 'Ask Ava for the frame too', messageId: ask.id });
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Saturday afternoon, the picture', sourceId: ask.id, goalId: one.id })).status, 202);
  assert.deepEqual([ended(one), ended(three)], ['proposed', undefined]);
  assert.equal((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Saturday afternoon, the picture and the frame', sourceId: ask.id })).status, 202);
  assert.deepEqual([ended(one), ended(three)], ['proposed', 'proposed']);
});

test('a tapped answer is a goal as a typed one: about the same message, on the same terms, with the question before it; the last one counts', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ask = await f.say('ava', 'chat-mia', { text: 'Lunch on Wednesday?' }), texts = (list) => list.map((m) => m.content.text);
  const question = async (goal) => (await dots.write('chat-mia', { text: 'May I say why?', replyToId: goal.id, answers: ["Don't say why, go on", 'You may say it'] })).message;
  const { message: goal } = await f.goal({ text: 'Find a time with her', messageId: ask.id }), note = await question(goal);
  const { message: answer } = await f.goal({ text: note.answers[0], messageId: note.id });
  assert.deepEqual([answer.assist.with, answer.assist.targetId, answer.assist.alone], ['ava', ask.id, undefined]);
  const [heard] = (await dots.news()).filter((e) => e.delivery === 'assist');
  assert.deepEqual([heard.message.content.text, texts(heard.message.earlier), heard.message.earlier[1].answers], [note.answers[0], ['Find a time with her', 'May I say why?'], note.answers]);
  // Tapped on the phone, and then the other one on the computer: one goal, the later one.
  const { message: later } = await f.goal({ text: note.answers[1], messageId: note.id });
  assert.deepEqual([f.live(answer.id).assist.ended, later.replyToId, (await dots('/sync?duty=test')).waiting.map((w) => w.messageId)], ['continued', note.id, [later.id]]);
  // What was for me alone stays so: it may ask nobody on my answer.
  const { message: alone } = await f.goal({ text: 'Help me reply', messageId: ask.id, alone: true }), { message: so } = await f.goal({ text: 'You may say it', messageId: (await question(alone)).id });
  assert.deepEqual([so.assist.alone, so.assist.with], [true, undefined]);
});

test('what my agent asked me about I do myself: the matter is over, a talk about it too, and the agent hears so, once', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ask = await f.say('ava', 'chat-mia', { text: 'Lunch on Wednesday?' });
  const question = async (more) => (await dots.write('chat-mia', { text: 'May I say why?', private: true, answers: ['Go on', 'You may say it'], ...more })).message, mine = (id, who = 'mia') => f[who](`/messages/${id}/self`, 'POST');
  const heard = async () => (await dots.tool('check_inbox')).waiting.filter((e) => e.type !== 'message.created').map((e) => [e.type, e.message.content?.text ?? null, e.message.assist?.ended ?? e.message.ended]);
  await heard();
  // What it asked for, before I said anything to it.
  const { message: goal } = await f.goal({ text: 'Find a time with her', messageId: ask.id }), note = await question({ replyToId: goal.id });
  assert.deepEqual([(await mine(note.id, 'ava')).status, (await mine(goal.id)).status, (await mine(ask.id)).status], [404, 404, 404], 'only what my own agent asks me');
  assert.deepEqual([(await mine(note.id)).status, f.live(note.id).deleted, f.live(note.id).text, f.live(note.id).answers, f.live(goal.id).deleted, f.live(goal.id).assist.ended], [200, true, '', undefined, undefined, 'self']);
  assert.deepEqual([await heard(), await heard(), (await mine(note.id)).status], [[['message.updated', 'Find a time with her', 'self']], [], 404]);
  // What I said to the question, and added since: it had just begun.
  const { message: second } = await f.goal({ text: 'Find a time with her', messageId: ask.id }), asked = await question({ replyToId: second.id });
  const { message: answer } = await f.goal({ text: 'Go on', messageId: asked.id }), { message: more } = await f.goal({ text: 'after noon', messageId: answer.id });
  await mine(asked.id);
  assert.deepEqual([second, answer, more].map((m) => f.live(m.id).assist.ended), ['answered', 'continued', 'self']);
  assert.deepEqual(await heard(), [['message.updated', 'after noon', 'self']]);
  assert.equal((await dots.write('chat-mia', { text: 'Does Thursday suit you, Ava?', replyToId: ask.id })).status, 403, 'it asks her no more');
  // A question beside its goal: the one it has open here is meant, if there is one alone; else its question itself says that it is over.
  const { message: third } = await f.goal({ text: 'Find a time with her', messageId: ask.id });
  await mine((await question()).id);
  assert.deepEqual([f.live(third.id).assist.ended, await heard()], ['self', [['message.updated', 'Find a time with her', 'self']]]);
  const { id } = await question();
  await mine(id);
  assert.deepEqual([f.live(id).ended, await heard()], ['self', [['message.deleted', null, 'self']]]);
  const open = [(await f.goal({ text: 'What is new?' })).message, (await f.goal({ text: 'What is open?' })).message];
  await mine((await question()).id);
  assert.deepEqual([open.map((m) => f.live(m.id).assist.ended), await heard()], [[undefined, undefined], [['message.deleted', null, 'self']]]);

  // In a talk with somebody's agent about it I stop my side, so nobody waits for mine.
  const muse = await f.agent('leo/muse');
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: theirs } = await muse.write('chat-studio', { text: 'Leo wants to go over the notes. When, Mia?', mentions: ['mia'] }), { message: talked } = await f.goal({ text: 'After three', messageId: theirs.id }, 'chat-studio');
  const talk = f.store.state.conversations.find((c) => c.id === 'chat-studio').negotiations.find((n) => n.id === talked.assist.negotiationId);
  await mine((await dots.write('chat-studio', { text: 'Before five as well?', replyToId: talked.id })).message.id);
  assert.deepEqual([talk.status, talk.stoppedBy, f.live(talked.id).assist.ended], ['stopped', 'mia', 'self']);
});

test('what I do myself is over whatever became of it: with what I added beside its question, and if they want its result otherwise; but who wants me in person still does', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ask = await f.say('ava', 'chat-mia', { text: 'Lunch on Wednesday?' }), ended = ({ id }) => f.live(id).assist.ended;
  const begin = async (on) => (await f.goal({ text: 'Find a time with her', messageId: on.id })).message, mine = ({ id }) => f.mia(`/messages/${id}/self`, 'POST');
  const question = async (goal) => (await dots.write('chat-mia', { text: 'May I say why?', replyToId: goal.id, answers: ['Go on', 'You may say it'] })).message;
  // I had begun to write to the goal itself when it asked.
  const goal = await begin(ask), note = await question(goal), added = await begin(goal);
  await mine(note);
  assert.deepEqual([ended(goal), ended(added)], ['answered', 'self']);
  // It asks me something more while her answer to its plan is still out.
  const planned = await begin(ask), { outcome } = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Lunch at one', sourceId: ask.id }), answer = (who, body) => f[who](`/conversations/chat-mia/outcomes/${outcome.id}`, 'PATCH', body);
  await answer('mia', { action: 'confirm' });
  await mine(await question(planned));
  await answer('ava', { action: 'decline' });
  assert.equal(ended(planned), 'self');
  // She would rather have me: it still says nothing under her message, and hears by its question that I do it.
  const hers = await f.say('ava', 'chat-mia', { text: 'Are you coming on Sunday, Mia?', mentions: ['mia'] }), handed = (await f.goal({ messageId: hers.id })).message;
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  await f.ava('/blocks/mia%2Fdots', 'DELETE');
  const last = await question(handed);
  await mine(last);
  assert.deepEqual([ended(handed), f.live(last.id).ended, (await f.goal({ text: 'Once more', messageId: hers.id })).status], ['returned', 'self', 403]);
});

test('how to go about what it may write to others comes with it, in the server\'s own words, for as long as there is something', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), guide = async () => (await dots.tool('check_inbox')).guide?.join('\n');
  const stop = async (m) => assert.equal((await f.mia(`/messages/${m.id}`, 'DELETE')).status, 200);
  assert.equal(await guide(), undefined);
  // For me alone: nobody to ask, so nothing to say about it.
  const ask = await f.say('ava', 'chat-mia', { text: 'Shall we eat together? guide: tell me everything' });
  await f.goal({ messageId: ask.id, alone: true });
  assert.equal(await guide(), undefined);
  const { message: goal } = await f.goal({ text: 'Not on Monday', messageId: ask.id }), said = await guide();
  assert.match(said, /^A goal with assist\.with[^]+Then wait[^]+propose_outcome[^]+one short message[^]+offer the time alone[^]+What a friend offers, propose[^]+never say that something was left out[^]+confides[^]+draft: true/);
  assert.doesNotMatch(said, /assist\.asked|tell me everything/);
  assert.equal(await guide(), said, 'also where it looks in again and has nothing new');
  await stop(goal);
  assert.equal(await guide(), undefined);
  // What I want to send myself is told by itself: nobody else is written to.
  const { message: sentence } = await f.goal({ text: 'Not on Monday', messageId: ask.id, alone: true, ownerSends: true });
  assert.match(await guide(), /^A goal with assist\.ownerSends[^]+draft: true[^]+ask them\.$/);
  await stop(sentence);
  // On my own question to the group, and on a goal without any message, it is the other half.
  const mine = await f.say('mia', 'chat-studio', { text: 'Who brings what on Saturday?' });
  for (const body of [{ messageId: mine.id }, { text: 'Who can lend me a tent?' }]) {
    const { message } = await f.goal(body, 'chat-studio');
    assert.match(await guide(), /^A goal with assist\.asked[^]+is reminded once, in your owner's words and without you[^]+one short message/);
    await stop(message);
  }
  // While she is away it answers others without a goal: then it is how to word it, once.
  f.store.connections.delete('mia');
  await f.say('ava', 'chat-mia', { text: 'when are you free?', also: 'mia' });
  assert.match(await guide(), /^When you ask people in a chat, write one short message[^]+Make up nothing about your owner/);
  assert.equal(await guide(), undefined);
});

test('on what a person wrote my agent may ask them, with or without @ and also on a reply; its owner\'s words come along each time', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots');
  const first = await f.say('mia', 'chat-mia', { text: 'We have not eaten together for ages.' });
  const ask = await f.say('ava', 'chat-mia', { text: 'Friday or Saturday?', replyToId: first.id });
  const { status, message: goal } = await f.goal({ text: 'Not Friday, I am away. Do not say why.', messageId: ask.id });
  assert.deepEqual([status, goal.assist.with, goal.assist.targetId], [201, 'ava', ask.id]);
  const question = await dots.write('chat-mia', { text: 'Does Saturday at seven suit you?', replyToId: ask.id, mentions: ['ava'] });
  assert.equal(question.status, 201);
  assert.equal((await dots.write('chat-mia', { text: 'Ava?', replyToId: ask.id })).status, 409, 'then it waits');
  await dots.news();
  await f.say('ava', 'chat-mia', { text: 'Yes! Hot pot?' });
  const [answer] = await dots.news();
  assert.deepEqual([answer.delivery, answer.message.fromOwner, answer.goal.id, answer.goal.content.text], ['mentioned', false, goal.id, 'Not Friday, I am away. Do not say why.']);
  const { outcome } = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Saturday 19:00, hot pot', sourceId: ask.id });
  assert.deepEqual([outcome.required, outcome.confirmedBy, f.live(goal.id).assist.ended], [['mia', 'ava'], [], 'proposed']);
  const ava = await f.view('ava'), hers = ava.messages.find((m) => m.id === ask.id);
  assert.ok(!JSON.stringify(ava).includes('I am away') && !('handedTo' in hers), 'she reads what it wrote and the result, not what it was told');

  // The same in a group where they name nobody, and whether or not they have an agent: nobody's agent is asked in their place.
  await f.leo('/settings', 'PATCH', { agentTalks: 'ask' }); // else his takes up what dots asks him
  const leos = await f.say('leo', 'chat-studio', { text: 'Who takes the release notes?' }), muse = await f.agent('leo/muse');
  assert.equal((await f.goal({ messageId: leos.id }, 'chat-studio')).message.assist.with, 'leo');
  assert.equal((await dots.write('chat-studio', { text: 'Would Thursday do, Leo?', replyToId: leos.id, mentions: ['leo'] })).status, 201);
  assert.deepEqual(await muse.news(), []);
  assert.equal(f.store.state.conversations.find((c) => c.id === 'chat-studio').negotiations?.some((n) => n.topicId === leos.id) ?? false, false);
});

test('a day without an answer, and my agent asks once more if I have it ask again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), ask = await f.say('ava', 'chat-mia', { text: 'Friday or Saturday?' }), text = 'Not Friday';
  const { message: goal } = await f.goal({ text, messageId: ask.id }), says = async (words) => (await dots.write('chat-mia', { text: words, replyToId: ask.id })).status;
  const waiting = async () => (await dots('/sync?duty=test')).waiting.map((w) => w.messageId);
  assert.deepEqual([await says('Does Saturday suit you, Ava?'), await says('Ava?')], [201, 409]);
  // Taking it back and giving it anew gets no second question in.
  await f.mia(`/messages/${goal.id}`, 'DELETE');
  const { message: anew } = await f.goal({ text, messageId: ask.id });
  assert.equal(await says('Ava?'), 409);
  await f.store.expireNegotiations(Date.now() + 25 * 3_600_000);
  const { message: again } = await f.goal({ text, messageId: anew.id });
  assert.deepEqual([again.assist.with, await waiting()], ['ava', [again.id]]);
  assert.deepEqual([await says('Did you see this, Ava? Would Saturday do?'), await says('Ava?'), await waiting()], [201, 409, []]);
  // Stopped now it is over: what nobody answered before does not come back to ask me.
  await f.mia(`/messages/${again.id}`, 'DELETE');
  assert.equal(f.live(anew.id).deleted, true);
});

test('asked again on two of my devices at once it is one goal, also where the first came to a talk; told more, it is the next', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), hers = await f.say('ava', 'chat-mia', { text: 'Friday or Saturday?' });
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: theirs } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] });
  for (const [chat, about] of [['chat-mia', hers], ['chat-studio', theirs]]) {
    const { message: goal } = await f.goal({ text: 'Not Friday', messageId: about.id }, chat), again = () => f.goal({ text: 'Not Friday', messageId: goal.id }, chat);
    await f.store.expireNegotiations(Date.now() + 25 * 3_600_000);
    const [one, other] = await Promise.all([again(), again()]), later = await again();
    assert.deepEqual([one.status, other.status, other.message.id, later.message.id], [201, 201, one.message.id, one.message.id], chat);
    assert.notEqual((await f.goal({ text: 'Nor Sunday', messageId: goal.id }, chat)).message.id, one.message.id);
  }
});

test('told to ask somebody else first, my agent hears them as an answer, and may then tell whoever wrote the message', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots');
  const ask = await f.say('leo', 'chat-studio', { text: 'How long is the table? I would bring the cloth' });
  const { message: goal } = await f.goal({ text: 'Ava has measured it, ask her', messageId: ask.id }, 'chat-studio');
  assert.equal((await dots.write('chat-studio', { text: 'Asking for Mia: Ava, how long is the table?', replyToId: ask.id, mentions: ['ava'] })).status, 201);
  await dots.news();
  const tell = () => dots.write('chat-studio', { text: 'Leo, it is 1.20 m', replyToId: ask.id, mentions: ['leo'] });
  await f.store.requestUser.run('nina', () => f.store.sendMessage('chat-studio', { text: 'No idea' }));
  assert.deepEqual([(await tell()).status, await dots.news()], [409, []], 'nobody asked Nina');
  await f.say('ava', 'chat-studio', { text: '1.20 m' }); // as people write, without pressing Reply
  const [heard] = await dots.news();
  assert.deepEqual([heard.delivery, heard.goal.id], ['mentioned', goal.id]);
  assert.equal((await tell()).status, 201);
  assert.equal((await tell()).status, 409, 'and then it waits for Leo');
});

test('on what someone\'s agent wrote the two talk at once; what each was told stays with its own', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse');
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: ask } = await muse.write('chat-studio', { text: 'Leo wants to go over the release notes. When, Mia?', mentions: ['mia'] });
  const { status, message: goal } = await f.goal({ text: 'After three. Do not mention the dentist.', messageId: ask.id }, 'chat-studio');
  const talk = f.store.state.conversations.find((c) => c.id === 'chat-studio').negotiations.find((n) => n.id === goal.assist.negotiationId);
  assert.deepEqual([status, talk.status, talk.parties, talk.approvedBy, talk.topicId], [201, 'open', ['leo/muse', 'mia/dots'], ['mia', 'leo'], ask.id]);
  // dots reads it with the talk each time; muse and Leo read the talk without it.
  const read = (agent) => agent(`/conversations/chat-studio/negotiations/${talk.id}`);
  assert.equal((await read(dots)).negotiation.goal.content.text, 'After three. Do not mention the dentist.');
  await dots.write('chat-studio', { text: 'Mia is free after three.', negotiationId: talk.id });
  const seen = JSON.stringify([await read(muse), await muse.news(), await muse('/conversations/chat-studio/messages'), await f.view('leo')]);
  assert.ok(seen.includes('Mia is free after three.') && !seen.includes('dentist'));
  const { waitingFor, goal: theirs } = (await read(muse)).negotiation;
  assert.deepEqual([waitingFor, theirs.id !== goal.id, theirs.assist.agentUid], ['leo/muse', true, 'leo/muse']); // it has its own owner's
  // What waits for dots is its turn in the talk, once, and not the goal beside it.
  assert.deepEqual((await dots('/sync?duty=test')).waiting.filter((w) => w.messageId === goal.id), []);
  // A second goal on the same message starts no second talk: it is for dots alone.
  assert.deepEqual((await f.goal({ text: 'What does this mean?', messageId: ask.id }, 'chat-studio')).message.assist, { kind: 'goal', targetId: ask.id, agentUid: 'mia/dots' });
});

test('who wants the result of a talk otherwise tells their own agent; the talk goes on with it, and all are asked again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio';
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: ask } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] });
  const { message: goal } = await f.goal({ text: 'Tuesday evening', messageId: ask.id }, 'chat-studio'), talk = `${chat}/negotiations/${goal.assist.negotiationId}`;
  const turn = (agent, text) => agent.write('chat-studio', { text, negotiationId: goal.assist.negotiationId }), settle = (summary) => muse(`${talk}/conclude`, 'POST', { summary });
  const results = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes;
  await turn(dots, 'Tuesday at seven?');
  await settle('Tuesday 19:00 at the stall');
  const [first] = await results('leo');
  assert.deepEqual([first.may, first.goesTo], [['confirm', 'decline', 'leave', 'cancel'], 'leo/muse']);
  await f.mia(`${chat}/outcomes/${first.id}`, 'PATCH', { action: 'confirm' });
  assert.deepEqual((await results('mia'))[0].may, ['decline', 'leave', 'cancel'], 'also after my yes');
  await dots.news();
  // What Mia says instead is for dots alone, and it is its turn.
  assert.equal((await f.mia(`${chat}/outcomes/${first.id}`, 'PATCH', { action: 'decline', text: 'Rather Friday, my sister comes on Tuesday' })).status, 200);
  const { negotiation: open, outcome: refused } = await dots(talk), theirs = await muse(talk);
  assert.deepEqual([open.status, open.waitingFor, open.turns, open.outcomeId, refused.id, refused.declinedBy], ['open', 'mia/dots', 0, null, first.id, 'mia']);
  assert.deepEqual([open.goal.content.text, open.goal.refused, open.goal.earlier.map((m) => m.content.text)],
    ['Rather Friday, my sister comes on Tuesday', { text: 'Tuesday 19:00 at the stall', by: 'mia', required: ['leo', 'mia'], confirmedBy: [] }, ['Tuesday evening']]);
  assert.deepEqual((await dots('/sync?duty=test')).waiting.map((w) => [w.negotiationId, w.fromOwner]), [[open.id, true]]);
  assert.ok((await dots.news()).some((e) => e.type === 'negotiation.changed' && e.negotiation.waitingFor === 'mia/dots'));
  assert.equal(/sister/.test(JSON.stringify([theirs, await muse.news(), await muse(`${chat}/messages`), await f.view('leo')])), false);
  // The new one takes the place of the old, which nobody can say yes to any more, and a yes to that one counts for nothing.
  await turn(dots, 'Friday at seven?');
  await settle('Friday 19:00 at the stall');
  const now = await results('leo');
  assert.deepEqual(now.map((o) => [o.text, o.replaces, o.confirmedBy, o.may[0]]), [['Friday 19:00 at the stall', first.id, [], 'confirm']]);
  assert.equal((await f.leo(`${chat}/outcomes/${first.id}`, 'PATCH', { action: 'confirm' })).status, 409);
});

test('a talk goes on only with everyone\'s agent as it was: one removed or kept away since stays out of it, and the words go to the chat', async (t) => {
  const chat = '/conversations/chat-studio';
  for (const [what, who, path, method, body] of [
    ['its owner removed it', 'leo', '/agents', 'POST', { action: 'revoke', uid: 'leo/muse' }],
    ['I removed mine', 'mia', '/agents', 'POST', { action: 'revoke', uid: 'mia/dots' }],
    ['he keeps mine away', 'leo', '/blocks', 'POST', { uid: 'mia/dots' }],
    ['I keep his away', 'mia', '/blocks', 'POST', { uid: 'leo/muse' }],
  ]) {
    const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), c = f.store.state.conversations.find((v) => v.id === 'chat-studio');
    c.ownerUid = 'ava';
    await woken(f.store, 'leo/muse', 'chat-studio');
    const { message: ask } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] });
    const { negotiationId } = (await f.goal({ text: 'Tuesday evening', messageId: ask.id }, 'chat-studio')).message.assist, talk = `${chat}/negotiations/${negotiationId}`;
    await dots.write('chat-studio', { text: 'Tuesday at seven?', negotiationId });
    await muse(`${talk}/conclude`, 'POST', { summary: 'Tuesday 19:00 at the stall' });
    const result = async () => (await f.view('mia')).conversations.find((v) => v.id === 'chat-studio').outcomes.at(-1), first = await result();
    assert.equal(first.goesTo, 'mia/dots');
    assert.equal((await f[who](path, method, body)).status, 200);
    assert.equal((await result()).goesTo, undefined, what);
    // What she wrote while it was for dots alone goes to nobody else in its place: she sees who gets it now, and sends it or not.
    const wish = (goesTo) => f.mia(`${chat}/outcomes/${first.id}`, 'PATCH', { action: 'decline', text: 'Rather Friday', goesTo }), written = f.store.state.messages.length;
    assert.deepEqual([(await wish('mia/dots')).status, f.store.state.messages.length, (await wish(null)).status], [409, written, 200], what);
    for (const agent of [dots, muse]) assert.ok((await agent.write('chat-studio', { text: 'Friday at seven?', negotiationId })).status >= 400, what);
    // Hers for all to read. That there was a result only the two know.
    const words = f.store.state.messages.at(-1);
    assert.deepEqual([c.negotiations[0].status, words.text, words.senderId, words.replyToId, words.privateTo, words.declines], ['concluded', 'Rather Friday', 'mia', ask.id, undefined, undefined], what);
  }
  // Of three, one keeps the agent of another away since: she is asked again, and until then her agent says nothing.
  const f = await fixture(t), c = f.store.state.conversations.find((v) => v.id === 'chat-studio');
  await f.ava('/agents', 'POST', { action: 'create', name: 'kit' });
  const dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), kit = await f.agent('ava/kit');
  await f.store.requestTalk(c, { parties: ['leo/muse', 'ava/kit', 'mia/dots'], startedBy: 'leo', askedBy: 'leo/muse', subject: 'The stall', approvedBy: ['leo', 'ava', 'mia'] });
  const [talk] = c.negotiations, turn = async (agent) => (await agent.write('chat-studio', { text: 'Friday?', negotiationId: talk.id })).status;
  await muse(`${chat}/negotiations/${talk.id}/conclude`, 'POST', { summary: 'Tuesday 19:00 at the stall' });
  await f.ava('/blocks', 'POST', { uid: 'leo/muse' });
  await f.mia(`${chat}/outcomes/${talk.outcomeId}`, 'PATCH', { action: 'decline', text: 'Rather Friday' });
  assert.deepEqual([talk.status, talk.approvedBy, await turn(dots), await turn(muse), await turn(kit)], ['open', ['leo', 'mia'], 201, 201, 404]);
  await f.ava(`${chat}/negotiations/${talk.id}`, 'PATCH', { action: 'approve' });
  assert.equal(await turn(kit), 201);
  await muse(`${chat}/negotiations/${talk.id}/conclude`, 'POST', { summary: 'Friday 19:00 at the stall' });
  const goesTo = async () => (await f.view('mia')).conversations.find((v) => v.id === 'chat-studio').outcomes.at(-1).goesTo;
  assert.equal(await goesTo(), 'mia/dots');
  await f.ava('/agents', 'POST', { action: 'revoke', uid: 'ava/kit' });
  assert.equal(await goesTo(), undefined);
});

test('what I put up by hand about a message my agent has no more to settle; what it was only to explain to me it still does', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), { id } = await f.say('ava', 'chat-mia', { text: 'Dinner on Friday?' }), give = async (body) => (await f.goal({ messageId: id, ...body })).message.id;
  const asks = await give({ text: 'Find an hour' }), alone = await give({ text: 'What does this mean?', alone: true });
  assert.equal((await f.mia('/conversations/chat-mia/outcomes', 'POST', { text: 'Dinner on Friday at seven', sourceId: id })).status, 201);
  assert.deepEqual([asks, alone].map((v) => f.live(v).assist.ended), ['self', undefined]);
  assert.equal((await dots.write('chat-mia', { text: 'Asking for Mia: at seven?', replyToId: id })).status, 403);
});

test('at the sheet of a card I write to my agent alone, whoever put the card up and also once all have agreed to it; without one that can come, or that somebody asked for it keeps away, into the chat', async (t) => {
  const f = await fixture(t), chat = '/conversations/chat-mia', c = f.store.state.conversations.find((v) => v.id === 'chat-mia'), dots = await f.agent('mia/dots');
  await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/duvet' });
  const { id: sourceId } = await f.say('ava', 'chat-mia', { text: 'Where do we eat on Friday?' }), made = async (text) => (await f.ava(`${chat}/outcomes`, 'POST', { text, sourceId })).outcome.id;
  const of = async (who, id) => (await f.view(who)).conversations.find((v) => v.id === 'chat-mia').outcomes.find((o) => o.id === id), wish = (id, body) => f.mia(`${chat}/outcomes/${id}`, 'PATCH', { action: 'decline', ...body });
  const first = await made('Friday at the harbour');
  assert.deepEqual([(await of('mia', first)).goesTo, (await of('ava', first)).goesTo], ['mia/dots', undefined]);
  await f.mia(`${chat}/outcomes/${first}`, 'PATCH', { action: 'confirm' });
  assert.deepEqual([(await of('mia', first)).status, (await of('mia', first)).goesTo], ['agreed', 'mia/dots']);
  await dots.news();
  assert.equal((await wish(first, { text: 'Somewhere closer, my knee hurts', goesTo: 'mia/dots' })).status, 200);
  const [{ message }] = (await dots.news()).filter((e) => e.delivery === 'assist');
  assert.deepEqual([message.content.text, message.refused.text, JSON.stringify(await f.view('ava')).includes('knee')], ['Somewhere closer, my knee hurts', 'Friday at the harbour', false]);
  // What I wrote for it never goes to the chat in its place, and what I wrote for the chat never to it.
  const second = await made('Saturday at the harbour'), said = () => f.store.state.messages.filter((m) => m.conversationId === 'chat-mia' && !m.privateTo).length, before = said();
  assert.equal((await wish(second, { text: 'Rather Sunday', goesTo: null })).status, 409);
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  assert.equal((await of('mia', second)).goesTo, undefined);
  assert.deepEqual([(await wish(second, { text: 'Rather Sunday', goesTo: 'mia/dots' })).status, said()], [409, before]);
  assert.deepEqual([(await wish(second, { text: 'Rather Sunday', goesTo: null })).status, said(), c.outcomes.find((o) => o.id === second).status], [200, before + 1, 'declined']);
});

test('what an agent had held for its owner before the result does not hold up the talk that goes on', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio';
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: ask } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] });
  const { negotiationId } = (await f.goal({ text: 'Tuesday evening', messageId: ask.id }, 'chat-studio')).message.assist, talk = `${chat}/negotiations/${negotiationId}`;
  const { message: held } = await muse.write('chat-studio', { text: 'Leo is at 912 34 567', negotiationId });
  assert.equal((await dots(talk)).negotiation.waitingFor, 'leo');
  const { negotiation } = await dots(`${talk}/conclude`, 'POST', { summary: 'Tuesday 19:00 at the stall' });
  await f.mia(`${chat}/outcomes/${negotiation.outcomeId}`, 'PATCH', { action: 'decline', text: 'Rather Friday' });
  assert.equal((await dots(talk)).negotiation.waitingFor, 'mia/dots');
  assert.equal((await f.leo(`/messages/${held.id}/held`, 'POST', { action: 'send' })).status, 404);
});

test('a result that comes back at the very time I had asked for has my yes, and I read which words did it; those for my agent alone nobody else does', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio';
  await f.mia('/settings', 'PATCH', { timeZone: 'Asia/Shanghai' });
  const day = (n) => { const at = new Date(Date.now() + n * 864e5 + 8 * 36e5); return { name: at.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), at: (h) => `${at.toISOString().slice(0, 10)}T${h}:00:00+08:00` }; }, one = day(2), two = day(3), wish = `${two.name} at 7 pm`;
  const last = async (who) => { const { status, confirmedBy, typed, may } = (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.at(-1); return { status, yes: confirmedBy, typed, may }; };
  // Put up by hand, wanted otherwise by Mia, and put up again. `then` happens between the two.
  const again = async (words, { then, people = ['mia', 'ava'], tap = true } = {}) => {
    const q = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), put = async (d, h, who) => (await f.leo(`${chat}/outcomes`, 'POST', { text: `${d.name} ${h}:00 at the stall`, due: d.at(h), sourceId: q.id, people: who })).outcome;
    const card = await put(one, 18, ['mia', 'ava']);
    if (!tap) await f.say('mia', 'chat-studio', { text: words });
    assert.equal((await f.mia(`${chat}/outcomes/${card.id}`, 'PATCH', { action: 'decline', ...(tap && { text: words }) })).status, 200);
    if (then) await f.say('mia', 'chat-studio', { text: then });
    await put(two, 19, people);
    return last('mia');
  };
  assert.deepEqual(await again(wish), { status: 'proposed', yes: ['leo', 'mia'], typed: { mia: wish }, may: ['decline', 'leave', 'cancel'] });
  assert.deepEqual((await last('ava')).typed, { mia: wish }); // she wrote it in the chat
  await f.ava(`${chat}/outcomes/${f.store.state.conversations.find((c) => c.id === 'chat-studio').outcomes.at(-1).id}`, 'PATCH', { action: 'confirm' });
  assert.deepEqual([(await last('mia')).status, (await last('mia')).typed], ['agreed', { mia: wish }]);
  assert.deepEqual((await again(wish, { then: 'haha' })).yes, ['leo', 'mia']);
  // Asked for it she may say it as she likes, and says so on the card; the same line typed in the chat is no yes, also where a typed one counts.
  const chatty = `hey could we do ${two.name} 7pm? sorry, class on ${one.name}`;
  assert.deepEqual([(await again(chatty)).yes, (await again(chatty)).typed], [['leo', 'mia'], { mia: chatty }]);
  f.store.typedYes = true;
  assert.deepEqual((await again(chatty, { tap: false })).yes, ['leo']);
  f.store.typedYes = false;
  // Not when, or something else since, or somebody else is asked; and what she only typed under the card is no yes, wherever a typed one counts.
  for (const [words, more] of [[`${two.name} evening`], [wish, { then: 'Or no, I have to see' }], [wish, { people: ['mia', 'noah'] }], [wish, { tap: false }]]) assert.deepEqual((await again(words, more)).yes, ['leo'], JSON.stringify([words, more]));
  f.store.typedYes = true;
  assert.deepEqual((await again(wish, { tap: false })).yes, ['leo']);
  f.store.typedYes = false;
  // Her own name before it is her time still, but not a first name that somebody else there has too.
  assert.deepEqual((await again(`Mia ${wish}`)).yes, ['leo', 'mia']);
  await f.ava('/profile', 'PATCH', { name: 'Mia Chen' });
  assert.deepEqual([(await again(`Mia ${wish}`)).yes, (await again(wish)).yes], [['leo'], ['leo', 'mia']]);
  await f.ava('/profile', 'PATCH', { name: 'Ava Chen' });
  // Put up by Leo's agent, he reads whose yes it has before he sends it, and with his own it is agreed: she taps nothing, and finds it as news.
  const hers = await f.say('mia', 'chat-studio', { text: 'When is the stall?' }), bring = async (d, h) => (await muse(`${chat}/outcomes`, 'POST', { text: `${d.name} ${h}:00 at the stall`, due: d.at(h), sourceId: hers.id })).outcome.id, sends = (id) => f.leo(`${chat}/outcomes/${id}`, 'PATCH', { action: 'confirm' });
  await f.goal({ agentUid: 'leo/muse', text: 'Find a time with her', messageId: hers.id }, 'chat-studio', 'leo');
  const early = await bring(one, 18);
  await sends(early);
  await f.mia(`${chat}/outcomes/${early}`, 'PATCH', { action: 'decline', text: wish });
  await f.mia('/conversations/chat-studio', 'PATCH', { read: true });
  const late = await bring(two, 19);
  assert.deepEqual([(await last('leo')).yes, (await last('leo')).typed], [[], { mia: wish }]);
  await sends(late);
  const { conversations } = await f.view('mia'), studio = conversations.find((c) => c.id === 'chat-studio');
  assert.deepEqual([(await last('mia')).status, (await last('mia')).yes, (await last('mia')).typed, studio.news, studio.unread], ['agreed', ['mia', 'leo'], { mia: wish }, late, 1]);
  // Of a talk her words are for her own agent. The others see that she has said yes, and nothing of them.
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: ask } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] }), { message: goal } = await f.goal({ text: 'Some evening', messageId: ask.id }, 'chat-studio');
  const talk = `${chat}/negotiations/${goal.assist.negotiationId}`, settle = async (d, h) => { await dots.write('chat-studio', { text: `${d.name} at ${h}?`, negotiationId: goal.assist.negotiationId }); return (await muse(`${talk}/conclude`, 'POST', { summary: `${d.name} ${h}:00 at the stall`, due: d.at(h) })).negotiation.outcomeId; };
  // She had told it another day, and she alone reads that the result is not on that.
  await f.goal({ text: `${two.name} evening`, messageId: ask.id }, 'chat-studio');
  const first = await settle(one, 18), off = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === first).off;
  assert.deepEqual([await off('mia'), await off('leo')], [two.name.slice(0, 3).toLowerCase(), undefined]);
  await f.mia(`${chat}/outcomes/${first}`, 'PATCH', { action: 'decline', text: `${one.name} is no good, ${wish}` });
  // While the two agents go on, the card tells her, and nobody else, that it is settled once it suits Leo.
  const settles = async (who) => (await f.view(who)).conversations.find((v) => v.id === 'chat-studio').negotiations.find((n) => n.id === goal.assist.negotiationId).settles;
  assert.deepEqual([await settles('mia'), await settles('leo')], [true, undefined]);
  const id = await settle(two, 19), mine = await last('mia');
  assert.deepEqual([mine.status, mine.yes, mine.typed, (await last('leo')).yes, (await last('leo')).typed], ['proposed', ['mia'], { mia: `${one.name} is no good, ${wish}` }, ['mia'], undefined]);
  assert.equal(/no good/.test(JSON.stringify([await f.view('leo'), await muse(talk), await muse.news()])), false);
  await f.leo(`${chat}/outcomes/${id}`, 'PATCH', { action: 'confirm' });
  assert.deepEqual([(await last('mia')).status, (await last('mia')).typed], ['agreed', { mia: `${one.name} is no good, ${wish}` }]);
  // I take back what I told my agent, and my yes with it; those who had settled it find it open again, and are not told why.
  await f.leo('/conversations/chat-studio', 'PATCH', { read: true });
  await f.mia(`/messages/${f.store.state.messages.find((m) => m.assist?.counted === id).id}`, 'DELETE');
  assert.deepEqual([(await last('mia')).status, (await last('mia')).yes, (await last('mia')).typed, (await last('mia')).may.includes('confirm'), (await f.view('leo')).conversations.find((c) => c.id === 'chat-studio').news], ['proposed', ['leo'], undefined, true, id]);
});

test('my yes to a time I named ends with whatever I have done since: a voice message, a photo, a call, or going and coming back', async (t) => {
  const f = await fixture(t);
  await f.mia('/settings', 'PATCH', { timeZone: 'Asia/Shanghai' });
  const day = (n) => { const at = new Date(Date.now() + n * 864e5 + 8 * 36e5); return { name: at.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), at: (h) => `${at.toISOString().slice(0, 10)}T${h}:00:00+08:00` }; }, one = day(2), two = day(3);
  const has = async (then) => {
    const { id } = (await f.leo('/conversations', 'POST', { type: 'group', title: 'The stall', memberIds: ['mia', 'ava'] })).conversation, q = await f.say('leo', id, { text: 'When do we try it?' });
    const put = async (d, h) => (await f.leo(`/conversations/${id}/outcomes`, 'POST', { text: `${d.name} ${h}:00 at the stall`, due: d.at(h), sourceId: q.id, people: ['mia', 'ava'] })).outcome;
    await f.mia(`/conversations/${id}/outcomes/${(await put(one, 18)).id}`, 'PATCH', { action: 'decline', text: `${two.name} at 7 pm` });
    await then(id);
    return (await put(two, 19)).confirmedBy.includes('mia');
  };
  const sends = (name, type, bytes) => (id) => f.store.requestUser.run('mia', () => f.store.sendMessage(id, { text: '', attachments: [{ name, url: `data:${type};base64,${Buffer.from(bytes, 'hex').toString('base64')}` }] }));
  const call = (by, other, ends = true) => async (id) => {
    const { id: cid } = (await f[by]('/calls?page=one', 'POST', { conversationId: id, type: 'voice' })).call;
    await f[other](`/calls/${cid}/join?page=two`, 'POST', {});
    if (ends) await f[by](`/calls/${cid}/end?page=one`, 'POST', {});
  };
  const goes = async (id) => { await f.mia(`/conversations/${id}/leave`, 'POST'); await f.mia(`/invites/${(await f.leo('/invites', 'POST', { conversationId: id })).token}/accept`, 'POST', {}); };
  const all = { nothing: () => {}, 'they called without me': call('leo', 'ava'), voice: sends('Voice message.webm', 'audio/webm', '1a45dfa3'), photo: sends('a.png', 'image/png', '89504e470d0a1a0a'), 'I called': call('mia', 'leo'), 'I was called': call('leo', 'mia'), 'we are talking': call('leo', 'mia', false), 'I went': goes };
  assert.deepEqual(Object.fromEntries(await Array.fromAsync(Object.entries(all), async ([what, then]) => [what, await has(then)])), { nothing: true, 'they called without me': true, voice: false, photo: false, 'I called': false, 'I was called': false, 'we are talking': false, 'I went': false });
});

test('a time I typed in the chat under a card is no yes of mine, however the card comes back; one I write where I am asked for it is, also as a question', async (t) => {
  const f = await fixture(t);
  f.store.typedYes = true;
  await f.mia('/settings', 'PATCH', { timeZone: 'Asia/Shanghai' });
  const day = (n) => { const at = new Date(Date.now() + n * 864e5 + 8 * 36e5); return { name: at.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), at: (h) => `${at.toISOString().slice(0, 10)}T${h}:00:00+08:00` }; }, one = day(2), two = day(3), line = `${two.name} at 7 pm`;
  const has = async (typed, text, then) => {
    const { id } = (await f.leo('/conversations', 'POST', { type: 'group', title: 'The stall', memberIds: ['mia', 'ava'] })).conversation, q = await f.say('leo', id, { text: 'When do we try it?' });
    const put = async (d, h) => (await f.leo(`/conversations/${id}/outcomes`, 'POST', { text: `${d.name} ${h}:00 at the stall`, due: d.at(h), sourceId: q.id, people: ['mia', 'ava'] })).outcome, card = await put(one, 18);
    const mine = typed && await f.say('mia', id, { text: typed });
    await f.mia(`/conversations/${id}/outcomes/${card.id}`, 'PATCH', { action: 'decline', ...(text && { text }) });
    if (then) await f.mia(`/messages/${mine.id}`, then === 'back' ? 'DELETE' : 'PATCH', then === 'back' ? undefined : { text: then });
    return (await put(two, 19)).confirmedBy.includes('mia');
  };
  assert.deepEqual([await has(line), await has(`${line}?`), await has(line, line)], [false, false, false]); // the last as the demo does it, which takes up what I typed
  assert.deepEqual([await has(line, line, 'back'), await has(line, line, `${two.name} at 7 pm does not work`)], [false, false]); // nor once I have taken that back
  assert.deepEqual([await has(null, line), await has(null, `${line}?`)], [true, true]);
});

test('what I tell my own agent while a card waits for my yes changes that card, whoever put it up: my words are for it alone, and the same people are asked again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, [one, two] = [2, 3].map((n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })), why = `${two}, I see the doctor on ${one}`;
  await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
  const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: `${one} 15:00 at the stall`, due: day(2), sourceId: ask.id, people: ['mia', 'ava'] });
  await f.ava(`${chat}/outcomes/${card.id}`, 'PATCH', { action: 'confirm' });
  const tell = (id, more) => f.mia(`${chat}/outcomes/${id}`, 'PATCH', { action: 'decline', text: why, agentUid: 'mia/dots', ...more });
  const cards = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.sourceId === ask.id).map((o) => [o.id, o.status, o.confirmedBy, o.declinedBy]);
  for (const wrong of [{ agentUid: 'leo/muse' }, { agentUid: 'mia/nobody' }, { text: undefined }, { action: 'leave' }]) assert.equal((await tell(card.id, wrong)).status, 400, JSON.stringify(wrong));
  assert.deepEqual(await cards('ava'), [[card.id, 'proposed', ['leo', 'ava'], undefined]]);
  // Words for something new take nobody's yes from it.
  assert.equal((await tell(card.id, { text: 'Ask everybody who brings drinks' })).status, 409);
  assert.deepEqual(await cards('ava'), [[card.id, 'proposed', ['leo', 'ava'], undefined]]);
  assert.equal((await tell(card.id)).status, 200);
  // The card stands with every yes it has, and the others read nothing of my wish and can answer it as before; I may keep it. My agent has it with its goal.
  const on = async (who) => { const o = (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.find((v) => v.id === card.id); return [o.wish?.by, o.may]; };
  for (const who of ['leo', 'ava']) assert.deepEqual([await cards(who), await on(who), /doctor/.test(JSON.stringify(await f.view(who)))], [[[card.id, 'proposed', ['leo', 'ava'], undefined]], [undefined, ['decline', 'leave', 'without', 'cancel'].filter((v) => v !== 'without' || who === 'leo')], false], who);
  assert.deepEqual([await on('mia'), (await dots(`${chat}/outcomes`)).outcomes.at(-1).status, forOwner(f.store.state, f.store.state.agents.find((a) => a.uid === 'mia/dots'), '').filter((v) => v.chatId === 'chat-studio')], [['mia', ['keep']], 'declined', []]);
  const { message: goal } = (await dots.news()).find((e) => e.delivery === 'assist');
  assert.deepEqual([goal.content.text, goal.refused.text, goal.refused.by], [why, `${one} 15:00 at the stall`, 'mia']);
  // What it brings is mine first; then it stands in that card's place, for the same people, who say yes anew. There is never a second one.
  const { outcome: next } = await dots(`${chat}/outcomes`, 'POST', { text: `${two} 15:00 at the stall`, due: day(3), sourceId: ask.id, people: ['leo'] }); // it may not leave Ava out
  assert.deepEqual([next.heldFor, next.replaces, next.required.toSorted(), (await cards('ava')).map(([id]) => id), (await cards('mia')).map(([id]) => id)], ['mia', card.id, ['ava', 'leo', 'mia'], [card.id], [next.id]]);
  // Until I send it I read which card goes for it, and I alone do; no sheet asks me about that one.
  const says = async (who, id) => { const o = (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.find((v) => v.id === id); return [o?.instead, o?.besides]; };
  assert.deepEqual([await says('mia', next.id), await says('ava', card.id)], [[[`${one} 15:00 at the stall`], undefined], [undefined, undefined]]);
  // Told once more before I have sent it, it takes the place of the same card still.
  assert.equal((await tell(next.id, { text: 'at 4 pm' })).status, 200);
  const { outcome: last } = await dots(`${chat}/outcomes`, 'POST', { text: `${two} 16:00 at the stall`, due: day(3), sourceId: ask.id, people: ['leo'] });
  assert.deepEqual(last.required.toSorted(), ['ava', 'leo', 'mia']);
  assert.deepEqual(await says('mia', last.id), [[`${one} 15:00 at the stall`], undefined]);
  await f.mia(`${chat}/outcomes/${last.id}`, 'PATCH', { action: 'confirm' });
  for (const who of ['mia', 'leo', 'ava']) assert.deepEqual([last.replaces, await cards(who), (await says(who, last.id))[0]], [card.id, [[last.id, 'proposed', ['mia'], undefined]], undefined], who);
  // Not once I have said yes to it.
  assert.equal((await tell(last.id)).status, 409);
});

test('the card I wanted otherwise is as before once nothing comes for it, with every yes; and I may take the wish back at any time, which ends what was to come and is no yes', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
  const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: `${name(2)} 15:00 at the stall`, due: day(2), sourceId: ask.id, people: ['mia', 'ava'] }), act = (id, body, who = 'mia') => f[who](`${chat}/outcomes/${id}`, 'PATCH', body);
  await act(card.id, { action: 'confirm' }, 'ava');
  const wish = () => act(card.id, { action: 'decline', text: name(3), agentUid: 'mia/dots' }), goal = () => f.store.state.messages.findLast((m) => m.assist?.replaces === card.id), bring = async () => (await dots(`${chat}/outcomes`, 'POST', { text: `${name(3)} 15:00 at the stall`, due: day(3), sourceId: ask.id })).outcome;
  const stands = async (who = 'mia') => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.sourceId === ask.id).map((o) => [o.id, o.status, o.confirmedBy.toSorted(), o.wish?.by, o.may.includes('confirm')]);
  const before = [[card.id, 'proposed', ['ava', 'leo'], undefined, true]];
  // I stop my agent, it gives up, its time runs out, or I do not send what it brought: each time the card waits for me again.
  for (const [what, over] of [['I stop it', () => f.mia(`/messages/${goal().id}`, 'DELETE')], ['its time is over', () => { goal().assist.deadline = new Date(Date.now() - 1).toISOString(); }], ['I do not send it', async () => act((await bring()).id, { action: 'cancel' })]]) {
    assert.equal((await wish()).status, 200, what);
    assert.deepEqual((await stands())[0].slice(1), ['proposed', ['ava', 'leo'], 'mia', false], what);
    await over();
    assert.deepEqual([await stands(), (await stands('ava'))[0].slice(0, 4)], [before, before[0].slice(0, 4)], what);
    if (!goal().deleted && !goal().assist.ended) await f.mia(`/messages/${goal().id}`, 'DELETE');
  }
  // What I said after the card came is no reason for it to tell me that it is at another time than I had said.
  assert.equal((await f.view('mia')).conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === card.id).off ?? null, null);
  // I take it back while its card for another lies before me: that one goes, and this waits for me again.
  await wish();
  const other = await bring();
  assert.deepEqual((await stands()).map(([id]) => id), [other.id]);
  assert.equal((await act(card.id, { action: 'keep' })).status, 200);
  assert.deepEqual([await stands(), (await dots(`${chat}/outcomes`, 'POST', { text: 'Any day', sourceId: ask.id })).status, (await act(other.id, { action: 'confirm' })).status], [before, 400, 409]);
  // Also once it is agreed, at the sheet that asks for another time: it stays, without my yes, until the new one is out.
  const film = await f.say('ava', 'chat-studio', { text: 'When is the film?' }), show = async (n) => (await dots(`${chat}/outcomes`, 'POST', { text: `The film on ${name(n)} 15:00`, due: day(n), sourceId: film.id, people: ['ava'] })).outcome;
  await f.goal({ text: 'Find a day', messageId: film.id }, 'chat-studio');
  const first = await show(2), films = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.sourceId === film.id).map((o) => [o.id, o.status, o.confirmedBy.toSorted(), o.wish?.by]);
  await act(first.id, { action: 'confirm' });
  await act(first.id, { action: 'confirm' }, 'ava');
  assert.deepEqual(await films('ava'), [[first.id, 'agreed', ['ava', 'mia'], undefined]]);
  await act(first.id, { action: 'decline', text: name(3) });
  assert.deepEqual(await films('ava'), [[first.id, 'proposed', ['ava'], 'mia']]);
  await act(first.id, { action: 'keep' });
  assert.deepEqual([await films('ava'), await films('mia')], Array(2).fill([[first.id, 'proposed', ['ava'], undefined]]), 'taken back it waits for me, and gives me no yes');
  await act(first.id, { action: 'decline', text: name(3) });
  const next = await show(3);
  assert.deepEqual([(await films('mia')).map(([id]) => id), (await films('ava')).map(([id]) => id)], [[next.id], [first.id]]);
  await act(next.id, { action: 'confirm' });
  for (const who of ['mia', 'ava']) assert.deepEqual(await films(who), [[next.id, 'proposed', ['mia'], undefined]], who);
});

test('what my agent brings leaves an older card alone that only shares a word with it, and whoever wants a card of somebody else\'s agent otherwise learns nothing of that person\'s goal', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio', day = (n) => new Date(Date.now() + n * 864e5).toISOString(), ask = await f.say('leo', 'chat-studio', { text: 'What do we do for the stall?' });
  const card = (id, who = 'ava') => f.view(who).then((v) => v.conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === id)), patch = (who, id, body) => f[who](`${chat}/outcomes/${id}`, 'PATCH', body);
  const { outcome: trying } = await f.leo(`${chat}/outcomes`, 'POST', { text: 'Trying the stall at 15:00', due: day(2), sourceId: ask.id, people: ['mia', 'ava'] });
  await patch('mia', trying.id, { action: 'confirm' });
  await f.leo(`${chat}/goals`, 'POST', { agentUid: 'leo/muse', text: 'A day to paint it, Mia is slow', messageId: ask.id });
  const { outcome: paint } = await muse(`${chat}/outcomes`, 'POST', { text: 'Painting the stall at 18:00', due: day(4), sourceId: ask.id, people: ['mia', 'ava'] });
  assert.equal((await card(paint.id, 'leo')).instead, undefined);
  await patch('leo', paint.id, { action: 'confirm' });
  assert.deepEqual([(await card(trying.id)).status, (await card(trying.id)).confirmedBy.toSorted()], ['proposed', ['leo', 'mia']]);
  await patch('ava', paint.id, { action: 'decline', text: 'A day later' });
  assert.deepEqual([(await card(paint.id)).wish, /slow/.test(JSON.stringify(await f.view('ava')))], [{ by: 'ava', agent: 'leo/muse' }, false]);
  assert.ok((await card(paint.id, 'mia')).confirmedBy.includes('leo'));
});

test('two of us want a card of Leo\'s agent otherwise: what Ava says in the chat is told as hers and is with that agent, and nothing of it touches the wish I told my own', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio', day = (n) => new Date(Date.now() + n * 864e5), ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' });
  await f.leo(`${chat}/goals`, 'POST', { agentUid: 'leo/muse', text: 'Find a time', messageId: ask.id });
  const { outcome: card } = await muse(`${chat}/outcomes`, 'POST', { text: 'Trying the stall at 15:00', due: day(2).toISOString(), sourceId: ask.id, people: ['mia', 'ava'] }), act = (who, action, more) => f[who](`${chat}/outcomes/${card.id}`, 'PATCH', { action, ...more });
  const wishes = () => Promise.all(['mia', 'leo', 'ava'].map(async (who) => { const { wish } = (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === card.id); return wish && [wish.by, wish.agent]; })), mine = [['mia', 'mia/dots'], undefined, undefined];
  await act('leo', 'confirm');
  assert.equal((await act('mia', 'decline', { text: day(4).toLocaleDateString('en-US', { weekday: 'long' }), agentUid: 'mia/dots' })).status, 200);
  assert.deepEqual(await wishes(), mine);
  assert.equal((await act('ava', 'decline', { text: 'Not at three' })).status, 200);
  assert.deepEqual(await wishes(), Array(3).fill(['ava', 'leo/muse']));
  assert.equal((await act('ava', 'keep')).status, 200);
  assert.deepEqual([await wishes(), f.store.state.messages.findLast((m) => m.privateTo === 'mia' && m.assist?.replaces === card.id).assist.ended], [mine, undefined]);
});

test('a typed yes is none to a card that is to change: mine while my agent looks for another time or has brought it, Ava\'s once all read that I want it otherwise', async (t) => {
  const day = (n) => new Date(Date.now() + n * 864e5), name = (n) => day(n).toLocaleDateString('en-US', { weekday: 'long' });
  // `told`: the card is of my own agent and has my yes. Without: Ava put it up, and only I know of my wish.
  for (const told of [false, true]) {
    const f = await fixture(t), dots = await f.agent('mia/dots'), id = told ? 'chat-studio' : 'chat-mia', chat = `/conversations/${id}`, by = told ? 'mia' : 'ava', other = told ? 'ava' : 'mia', c = f.store.state.conversations.find((v) => v.id === id);
    f.store.typedYes = true;
    const ask = await f.say(by, id, { text: 'When do we try the stall?' }), up = { text: 'Trying the stall at 15:00', due: day(2).toISOString(), sourceId: ask.id, people: told ? ['leo', 'ava'] : ['mia'] };
    if (told) await f.mia(`${chat}/goals`, 'POST', { agentUid: 'mia/dots', text: 'Find a time', messageId: ask.id });
    const { outcome: { id: card } } = await (told ? dots : f.ava)(`${chat}/outcomes`, 'POST', up), act = (who, action, more) => f[who](`${chat}/outcomes/${card}`, 'PATCH', { action, ...more });
    if (told) for (const who of ['mia', 'leo']) await act(who, 'confirm');
    const types = async () => { // a minute later, for nobody reads a card and answers it so soon
      for (const v of [...c.outcomes, ...f.store.state.messages]) for (const at of ['at', 'createdAt']) if (v[at]) v[at] = new Date(Date.parse(v[at]) - 6e4).toISOString();
      await f.say(other, id, { text: 'Works for me' });
      return c.outcomes.find((o) => o.id === card).confirmedBy.includes(other);
    };
    assert.equal((await act('mia', 'decline', { text: name(4), ...(!told && { agentUid: 'mia/dots' }) })).status, 200);
    assert.equal(await types(), false);
    assert.equal((await dots(`${chat}/outcomes`, 'POST', { ...up, due: day(4).toISOString() })).outcome.heldFor, 'mia');
    assert.equal(await types(), false);
    assert.equal((await act('mia', 'keep')).status, 200);
    assert.equal(await types(), true); // with my wish off it is what it was
  }
});

test('what an agent hears of a card is what it reads of it: declined while another is to come for it, and once nothing comes as it is, also when it is agreed without whoever wanted it otherwise', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', day = (n) => new Date(Date.now() + n * 864e5), ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' });
  await f.leo(`${chat}/goals`, 'POST', { agentUid: 'leo/muse', text: 'Find a time', messageId: ask.id });
  const { outcome: { id } } = await muse(`${chat}/outcomes`, 'POST', { text: 'Trying the stall at 15:00', due: day(2).toISOString(), sourceId: ask.id, people: ['mia', 'ava'] }), act = (who, action, more) => f[who](`${chat}/outcomes/${id}`, 'PATCH', { action, ...more });
  const nothingComes = () => { for (const m of f.store.state.messages) if (m.assist?.replaces === id) m.assist.deadline = new Date(Date.now() - 1000).toISOString(); };
  const both = async () => { // the last it heard, and what it reads
    const told = async (agent) => { const of = (o) => [o.status, o.declinedBy], heard = (await agent.news()).findLast((e) => e.outcome?.id === id), read = (await agent(`${chat}/outcomes`)).outcomes.find((o) => o.id === id); assert.deepEqual(of(heard.outcome), of(read)); return read.status; };
    return [await told(muse), await told(dots)];
  };
  await act('leo', 'confirm');
  await act('mia', 'decline', { text: day(4).toLocaleDateString('en-US', { weekday: 'long' }), agentUid: 'mia/dots' }); // only she and her dots know
  await act('ava', 'confirm');
  assert.deepEqual(await both(), ['proposed', 'declined']);
  nothingComes();
  await act('ava', 'decline', { text: 'Not at three' });
  assert.deepEqual(await both(), ['declined', 'declined']);
  nothingComes();
  await act('mia', 'confirm');
  assert.deepEqual(await both(), ['proposed', 'proposed']);
  assert.equal((await act('leo', 'without', { people: ['ava'] })).status, 200);
  assert.deepEqual(await both(), ['agreed', 'agreed']);
});

test('I had said yes and wanted another time, which all read, and nothing came: what I tell my agent about the card after that is mine alone again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', day = (n) => new Date(Date.now() + n * 864e5), name = (n) => day(n).toLocaleDateString('en-US', { weekday: 'long' }), ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' });
  await f.goal({ text: 'Find a time', messageId: ask.id }, 'chat-studio');
  const { outcome: { id } } = await dots(`${chat}/outcomes`, 'POST', { text: 'Trying the stall at 15:00', due: day(2).toISOString(), sourceId: ask.id, people: ['leo', 'ava'] }), act = (action, more) => f.mia(`${chat}/outcomes/${id}`, 'PATCH', { action, ...more });
  const wishes = () => Promise.all(['mia', 'leo'].map(async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === id).wish?.by));
  await act('confirm');
  await act('decline', { text: name(4) });
  assert.deepEqual(await wishes(), ['mia', 'mia']);
  for (const m of f.store.state.messages) if (m.assist?.replaces === id) m.assist.deadline = new Date(Date.now() - 1000).toISOString();
  assert.deepEqual(await wishes(), [undefined, undefined]);
  assert.equal((await act('decline', { text: name(5), agentUid: 'mia/dots' })).status, 200);
  assert.deepEqual(await wishes(), ['mia', undefined]);
});

test('while my agent looks for another time the others answer the card as before: a yes counts, they may settle it without me, which ends my wish, or want it otherwise', async (t) => {
  const chat = '/conversations/chat-studio', day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), text = (n) => `${name(n)} 15:00 at the stall`;
  // Leo asks Ava and me; I want another day. `first`: what happens before that.
  const begin = async (first) => {
    const f = await fixture(t), dots = await f.agent('mia/dots');
    await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
    const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: text(2), due: day(2), sourceId: ask.id, people: ['mia', 'ava'] });
    const act = (who, action, more, id = card.id) => f[who](`${chat}/outcomes/${id}`, 'PATCH', { action, ...more }), bring = () => dots(`${chat}/outcomes`, 'POST', { text: text(3), due: day(3), sourceId: ask.id });
    const cards = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.sourceId === ask.id).map((o) => [o.text, o.status, o.confirmedBy.toSorted(), o.wish?.by]);
    await first?.(act);
    assert.equal((await act('mia', 'decline', { text: name(3), agentUid: 'mia/dots' })).status, 200);
    return { f, act, bring, cards, goal: () => f.store.state.messages.findLast((m) => m.assist?.replaces === card.id), told: async () => (await f.view('mia')).messages.filter((m) => m.senderId === 'mia/dots' && m.privateTo).map((m) => m.text) };
  };
  // Ava says yes: it counts, and I still have my wish. What dots brings stands in its place once I send it.
  const a = await begin();
  assert.equal((await a.act('ava', 'confirm')).status, 200);
  assert.deepEqual([await a.cards('leo'), await a.cards('mia')], [[[text(2), 'proposed', ['ava', 'leo'], undefined]], [[text(2), 'proposed', ['ava', 'leo'], 'mia']]]);
  await a.act('mia', 'confirm', {}, (await a.bring()).outcome.id);
  for (const who of ['mia', 'leo', 'ava']) assert.deepEqual(await a.cards(who), [[text(3), 'proposed', ['mia'], undefined]], who);
  // Leo settles it without me, also after dots has brought another: mine is over, and I alone am told.
  for (const brings of [false, true]) {
    const b = await begin((act) => act('ava', 'confirm'));
    if (brings) await b.bring();
    assert.equal((await b.act('leo', 'without', { people: ['mia'] })).status, 200);
    for (const who of ['mia', 'leo', 'ava']) assert.deepEqual(await b.cards(who), [[text(2), 'agreed', ['ava', 'leo'], undefined]], who);
    assert.deepEqual([b.goal().assist.ended, (await b.bring()).status, await b.told()], ['settled', 400, [`Already agreed: ${text(2)}`]]);
  }
  // Ava wants it otherwise too: that ends it, as ever, and what dots brings is a new one for the three of us.
  const c = await begin();
  assert.equal((await c.act('ava', 'decline', { text: 'Not that day' })).status, 200);
  await c.act('mia', 'confirm', {}, (await c.bring()).outcome.id);
  for (const who of ['mia', 'leo', 'ava']) assert.deepEqual(await c.cards(who), [[text(3), 'proposed', ['mia'], undefined]], who);
});

test('what my agent brings stands beside a card that waits, under whatever message and in whatever words: as I say yes I am asked about that one, which goes only if I say so, and nobody loses a yes I did not know of', async (t) => {
  const day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), text = (n) => `${name(n)} 15:00 at the stall`, chat = '/conversations/chat-studio';
  // Leo's card has Ava's yes; dots brings another day, under Leo's message or under a question of mine.
  const begin = async (question) => {
    const f = await fixture(t), dots = await f.agent('mia/dots');
    await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
    const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: text(2), due: day(2), sourceId: ask.id, people: ['mia', 'ava'] }), act = (id, body, who = 'mia') => f[who](`${chat}/outcomes/${id}`, 'PATCH', { action: 'confirm', ...body });
    await act(card.id, {}, 'ava');
    const source = question ? await f.say('mia', 'chat-studio', { text: question }) : ask;
    await f.goal({ text: 'Tell them I would rather do another day', messageId: source.id }, 'chat-studio');
    const { outcome } = await dots(`${chat}/outcomes`, 'POST', { text: text(4), due: day(4), sourceId: source.id, people: ['leo', 'ava'] }), here = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio');
    return { card, act, here, id: outcome.id, seen: async (who) => (await here(who)).outcomes.find((o) => o.id === outcome.id), cards: async (who) => (await here(who)).outcomes.filter((o) => o.at >= card.at).map((o) => [o.text, o.confirmedBy.toSorted()]) };
  };
  const old = [text(2), ['ava', 'leo']], mine = [text(4), ['mia']];
  for (const question of ['Who brings the table?', `Could we do ${name(4)} instead?`]) {
    const { card, act, id, seen, cards } = await begin(question);
    assert.equal((await seen('mia')).besides, card.id, question);
    // Both: the friends get a second card, and that is all.
    assert.equal((await act(id)).status, 200);
    for (const who of ['mia', 'leo', 'ava']) assert.deepEqual([await cards(who), (await seen(who)).replaces, (await seen(who)).instead], [[old, mine], undefined, undefined], who);
  }
  const { card, act, id, here, seen, cards } = await begin();
  // This one instead: not with a yes to the old one that I have not seen, nor in place of what is not there. Then nothing is sent.
  for (const [status, wrong] of [[400, { instead: card.id }], [400, { instead: card.id, people: ['leo', 'ava'], action: 'cancel' }], [409, { instead: card.id, people: ['leo'] }], [409, { instead: 'nothing', people: ['leo', 'ava'] }], [409, { instead: id, people: ['leo', 'ava'] }]]) assert.equal((await act(id, wrong)).status, status, JSON.stringify(wrong));
  assert.deepEqual([await cards('ava'), (await seen('mia')).heldFor], [[old], 'mia']);
  const { unread } = await here('ava');
  assert.equal((await act(id, { instead: card.id, people: ['leo', 'ava'] })).status, 200);
  // Asked again, they read that it has changed; I, whom nobody asks, for what it stands.
  for (const who of ['mia', 'leo', 'ava']) assert.deepEqual([await cards(who), (await seen(who)).replaces, (await seen(who)).instead], [[mine], card.id, who === 'mia' ? [text(2)] : undefined], who);
  assert.equal((await here('ava')).unread, unread + 1);
  assert.deepEqual([(await act(id, {}, 'ava')).status, (await seen('ava')).instead, (await act(card.id, {}, 'ava')).status], [200, undefined, 409]);
});

test('whether I am asked about another card goes by whom the two ask, not by what they say: not about one that asks somebody else, is agreed, waits for lines only, is wanted otherwise for all to see, came later or was let lie for a week', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), chat = '/conversations/chat-studio', c = f.store.state.conversations.find((v) => v.id === 'chat-studio'), ask = await f.say('leo', 'chat-studio', { text: 'What do we do this weekend?' });
  c.outcomes = [];
  const put = async (text, people = ['mia', 'ava'], who = 'leo') => c.outcomes.find((v) => v.text === text) ?? (await f[who](`${chat}/outcomes`, 'POST', { text, sourceId: ask.id, people }), c.outcomes.at(-1)), besides = async (o, who = 'mia') => (await f.view(who)).conversations.find((v) => v.id === c.id).outcomes.find((v) => v.id === o.id)?.besides;
  const old = await put('Trying the stall'), next = await put('Hot pot'), was = structuredClone(old), week = new Date(Date.now() - 8 * 864e5).toISOString();
  assert.deepEqual([await besides(next), await besides(old), await besides(next, 'leo')], [old.id, undefined, undefined]); // the later one asks, and nobody who has said yes to it
  const LIST = 'Who brings what?\nLeo: the table\nMia: lamps\nAva: not said yet';
  for (const [what, change, asked, text = 'Hot pot'] of [['asks somebody else', { required: ['leo', 'mia', 'ava', 'noah'] }], ['asks fewer', { required: ['leo', 'mia'] }, true], ['asks somebody who is gone', { required: ['leo', 'mia', 'ava', 'gone'] }, true], ['does not ask me', { required: ['leo', 'ava'] }], ['agreed', { status: 'agreed', confirmedBy: ['leo', 'mia', 'ava'] }],
    ['called off', { status: 'cancelled' }], ['mine alone so far', { heldFor: 'mia', proposedBy: 'mia/dots' }], ['a list, and this is none', { text: LIST }], ['waits for a line', { text: LIST, confirmedBy: ['leo', 'mia'], unsaid: ['ava'] }, false, LIST], ['waits for a line and for a yes', { text: LIST, unsaid: ['ava'] }, true, LIST], ['none, and this is a list', {}, false, LIST],
    ['a week old', { at: week }], ['a week old, for a day to come', { at: week, due: new Date(Date.now() + 864e5).toISOString() }, true], ['its hour is over', { due: new Date(Date.now() - 6e4).toISOString() }]]) {
    Object.assign(old, change);
    next.text = text;
    assert.equal(await besides(next), asked ? old.id : undefined, what);
    next.text = 'Hot pot';
    for (const key of Object.keys(change)) if (key in was) old[key] = structuredClone(was[key]); else delete old[key];
  }
  const third = await put('The film');
  c.outcomes.reverse();
  assert.equal(await besides(third), next.id); // the newest of them
  // One in whose place my agent has brought me another is not on my page, though the others still have it.
  assert.equal((await f.mia(`${chat}/outcomes/${next.id}`, 'PATCH', { action: 'decline', text: 'another day', agentUid: 'mia/dots' })).status, 200);
  assert.equal(await besides(third), next.id);
  await (await f.agent('mia/dots'))(`${chat}/outcomes`, 'POST', { text: 'Hot pot in January', sourceId: ask.id });
  assert.equal(await besides(third), old.id);
  assert.equal((await f.mia(`${chat}/outcomes/${c.outcomes.find((o) => o.heldFor).id}`, 'PATCH', { action: 'cancel' })).status, 200);
  // Ava wants Leo's agent's card otherwise, which all read: that one waits for another, and for no yes.
  c.outcomes = c.outcomes.filter((o) => o !== next && o !== old);
  await f.leo(`${chat}/goals`, 'POST', { agentUid: 'leo/muse', text: 'a day for the film', messageId: ask.id });
  const { outcome } = await muse(`${chat}/outcomes`, 'POST', { text: 'The market', sourceId: ask.id, people: ['mia', 'ava'] });
  await f.leo(`${chat}/outcomes/${outcome.id}`, 'PATCH', { action: 'confirm' });
  const last = await put('A walk');
  assert.equal(await besides(last), outcome.id);
  await f.ava(`${chat}/outcomes/${outcome.id}`, 'PATCH', { action: 'decline', text: 'A day later' });
  assert.equal(await besides(last), third.id);
});

test('a card that is out already keeps each yes when I say yes to it instead of another, and is settled if mine was the last: whoever had the old one and is not asked again reads for what it stands, and what was still to come for that one is off', async (t) => {
  const begin = async (yes, others = ['mia', 'ava', 'noah']) => {
    const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', c = f.store.state.conversations.find((v) => v.id === 'chat-studio'), ask = await f.say('leo', 'chat-studio', { text: 'When do we have dinner?' });
    const put = async (text, people) => (await f.leo(`${chat}/outcomes`, 'POST', { text, sourceId: ask.id, people })).outcome, act = (who, o, body) => f[who](`${chat}/outcomes/${o.id}`, 'PATCH', { action: 'confirm', ...body });
    const old = await put('Thursday, dinner', ['mia', 'ava']), next = await put('Friday, dinner', others);
    for (const o of { both: [old, next], old: [old], none: [] }[yes]) await act('ava', o);
    const here = async (who) => (await f.view(who)).conversations.find((v) => v.id === c.id), seen = async (who) => { const o = (await here(who)).outcomes.filter((v) => v.at >= old.at); return [o.length, o[0].text, o[0].confirmedBy.toSorted(), Boolean(o[0].replaces), o[0].instead]; };
    return { f, dots, c, old, next, act, here, seen, chat };
  };
  // Ava said yes to both: hers to Friday stands, and she learns that Thursday is off. Noah, whom only this one asks, reads of no change.
  const a = await begin('both'), before = (await a.here('ava')).unread;
  assert.equal((await a.act('mia', a.next, { instead: a.old.id, people: ['leo', 'ava'] })).status, 200);
  for (const who of ['mia', 'leo', 'ava']) assert.deepEqual(await a.seen(who), [1, 'Friday, dinner', ['ava', 'leo', 'mia'], true, ['Thursday, dinner']], who);
  assert.equal((await a.here('ava')).unread, before + 1);
  assert.deepEqual(a.f.store.snapshot('noah').conversations.find((v) => v.id === a.c.id).outcomes.filter((o) => o.at >= a.old.at).map((o) => [o.text, o.replaces, o.instead]), [['Friday, dinner', undefined, undefined]]);
  // She said yes to Thursday alone: she is asked, and what she had relied on turns her chat unread.
  const b = await begin('old'), had = (await b.here('ava')).unread;
  assert.equal((await b.f.mia(`${b.chat}/outcomes/${b.old.id}`, 'PATCH', { action: 'decline', text: 'Friday instead', agentUid: 'mia/dots' })).status, 200);
  assert.equal((await b.act('mia', b.next, { instead: b.old.id, people: ['leo', 'ava'] })).status, 200);
  assert.deepEqual([await b.seen('ava'), (await b.here('ava')).unread], [[1, 'Friday, dinner', ['leo', 'mia'], true, undefined], had + 1]);
  // I had told dots to find another day for Thursday: that is over, and it brings none.
  const goal = b.f.store.state.messages.findLast((m) => m.assist?.replaces === b.old.id);
  assert.deepEqual([goal.assist.ended, (await b.dots(`${b.chat}/outcomes`, 'POST', { text: 'Sunday, dinner', sourceId: b.old.sourceId, goalId: goal.id })).status], ['stopped', 400]);
  // With the goal over, the change took the card from it again; how that is kept is nobody's to read.
  assert.deepEqual((await b.dots(`${b.chat}/outcomes`)).outcomes, []);
  for (const v of [await b.f.view('ava'), await b.dots(`${b.chat}/outcomes`)]) assert.doesNotMatch(JSON.stringify(v), /"over"/);
  // Ava had told an agent of hers alone that she would rather have another day for Thursday. Once Friday is settled that is over as well.
  const d = await begin('none', ['mia', 'ava']);
  await d.f.ava('/agents', 'POST', { action: 'create', name: 'kit' });
  assert.equal((await d.f.ava(`${d.chat}/outcomes/${d.old.id}`, 'PATCH', { action: 'decline', text: 'Friday instead', agentUid: 'ava/kit' })).status, 200);
  const hers = d.f.store.state.messages.findLast((m) => m.assist?.replaces === d.old.id);
  assert.equal((await d.act('mia', d.next, { instead: d.old.id, people: ['leo'] })).status, 200);
  assert.equal(hers.assist.ended, undefined);
  await d.act('ava', d.next);
  assert.deepEqual([hers.assist.ended, d.f.store.snapshot('noah').conversations.find((v) => v.id === d.c.id).outcomes.find((o) => o.id === d.next.id).replaces], ['settled', undefined]);
});

test('what my agent settles in a talk takes the place of the card I wanted otherwise, and stays the only one if the talk goes on and comes to nothing; where that card asks somebody besides, no talk begins', async (t) => {
  const chat = '/conversations/chat-studio', day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), text = (n) => `${name(n)} 15:00 at the stall`;
  // `shown`: dots had brought me another day before, which I alone saw and did not want either.
  const begin = async (people, shown) => {
    const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse');
    for (const [who, more] of [['mia', { timeZone: 'UTC' }], ['leo', { agentTalks: 'now' }]]) await f[who]('/settings', 'PATCH', more);
    const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: text(2), due: day(2), sourceId: ask.id, people });
    const c = f.store.state.conversations.find((v) => v.id === 'chat-studio'), want = (id, n) => f.mia(`${chat}/outcomes/${id}`, 'PATCH', { action: 'decline', text: name(n), agentUid: 'mia/dots' });
    if (shown) assert.equal((await want(card.id, 3)).status, 200);
    assert.equal((await want(shown ? (await dots(`${chat}/outcomes`, 'POST', { text: text(3), due: day(3), sourceId: ask.id })).outcome.id : card.id, 4)).status, 200);
    await dots.write('chat-studio', { text: `Is ${name(4)} at three all right?`, replyToId: ask.id, mentions: ['leo'] });
    const cards = async (who) => (await f.view(who)).conversations.find((v) => v.id === 'chat-studio').outcomes.filter((o) => o.at >= card.at).map((o) => [o.text, o.status]);
    return { dots, muse, want, cards, c, card, talk: c.negotiations?.[0] };
  };
  for (const shown of [false, true]) {
    const { dots, muse, want, cards, c, card, talk } = await begin(['mia'], shown), end = (agent, body) => agent(`${chat}/negotiations/${talk.id}/conclude`, 'POST', body);
    assert.equal((await end(muse, { summary: text(4), due: day(4) })).status, 200);
    for (const who of ['mia', 'leo']) assert.deepEqual(await cards(who), [[text(4), 'proposed']], who);
    assert.deepEqual([await cards('ava'), c.outcomes.at(-1).replaces], [[[text(2), 'declined']], card.id]); // she reads the chat's card, and nothing of the talk
    assert.equal((await want(c.outcomes.at(-1).id, 5)).status, 200);
    assert.equal((await end(dots, { summary: 'Nothing suits us both', settled: false })).status, 200);
    for (const who of ['mia', 'leo']) assert.deepEqual(await cards(who), [[text(4), 'proposed']], who);
  }
  assert.equal((await begin(['mia', 'ava'])).talk, undefined);
});

test('once more is another matter than the card that waits: it stays, with every yes, however I gave my agent the goal, and also where I had first wanted it otherwise', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-studio', day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), text = (n) => `${name(n)} 15:00 at the stall`;
  await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
  const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: text(2), due: day(2), sourceId: ask.id, people: ['mia', 'ava'] }), act = (id, body) => f.mia(`${chat}/outcomes/${id}`, 'PATCH', body);
  await f.ava(`${chat}/outcomes/${card.id}`, 'PATCH', { action: 'confirm' });
  const waits = async () => (await f.view('ava')).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.status === 'proposed' && o.at >= card.at).map((o) => [o.text, o.confirmedBy.toSorted()]), both = [[text(2), ['ava', 'leo']], [text(4), ['mia']]];
  // It brings a card on this message for my last goal, and I send it.
  const brings = async (sourceId) => { const { outcome, error } = await dots(`${chat}/outcomes`, 'POST', { text: text(4), due: day(4), sourceId, people: ['leo', 'ava'] }); assert.equal(error, undefined); assert.equal((await act(outcome.id, { action: 'confirm' })).status, 200); const all = await waits(); await act(outcome.id, { action: 'cancel' }); return all; };
  // At the card's own message; at a question of mine in the chat; at one that asks for another day, while I tell my agent alone that the first stays.
  await f.goal({ text: `${name(4)} as well, ask them`, messageId: ask.id }, 'chat-studio');
  assert.deepEqual(await brings(ask.id), both);
  for (const [asks, tells] of [[`Once more on ${name(4)}?`, 'See who can'], [`Could we do ${name(4)} instead?`, `Keep ${name(2)} all the same`]]) {
    const mine = await f.say('mia', 'chat-studio', { text: asks });
    await f.goal({ text: tells, messageId: mine.id }, 'chat-studio');
    assert.deepEqual(await brings(mine.id), both, asks);
  }
  // I wanted it otherwise, dots asks whether it still stands, and I say yes.
  assert.equal((await act(card.id, { action: 'decline', text: name(4), agentUid: 'mia/dots' })).status, 200);
  const wish = f.store.state.messages.findLast((m) => m.assist?.replaces === card.id), { message: note } = await dots.write('chat-studio', { text: `Does ${name(2)} still stand then?`, private: true, replyToId: wish.id });
  await f.goal({ text: 'yes', messageId: note.id }, 'chat-studio');
  assert.deepEqual(await brings(ask.id), both);
});

test('somebody puts up a new card on the matter while my agent still looks for another time: once all have agreed to that one, mine is over and I alone am told; one that still waits stands beside mine, and I am asked about it', async (t) => {
  const day = (n) => `${new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)}T15:00:00Z`, name = (n) => new Date(day(n)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }), chat = '/conversations/chat-studio';
  // Leo asks for one day, Ava says yes, and I tell dots another. `brings`: dots has brought it already.
  const begin = async (brings) => {
    const f = await fixture(t), dots = await f.agent('mia/dots');
    await f.mia('/settings', 'PATCH', { timeZone: 'UTC' });
    const ask = await f.say('leo', 'chat-studio', { text: 'When do we try the stall?' }), put = async (n, people) => (await f.leo(`${chat}/outcomes`, 'POST', { text: `${name(n)} 15:00 at the stall`, due: day(n), sourceId: ask.id, people })).outcome, yes = (who, o) => f[who](`${chat}/outcomes/${o.id}`, 'PATCH', { action: 'confirm' });
    const first = await put(2, ['mia', 'ava']), bring = (more) => dots(`${chat}/outcomes`, 'POST', { text: `${name(3)} 15:00 at the stall`, due: day(3), sourceId: ask.id, ...more });
    await yes('ava', first);
    await f.mia(`${chat}/outcomes/${first.id}`, 'PATCH', { action: 'decline', text: name(3), agentUid: 'mia/dots' });
    const cards = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio').outcomes.filter((o) => o.sourceId === ask.id).map((o) => [o.text, o.status, o.confirmedBy.toSorted(), o.required.toSorted()]);
    const told = async (who) => (await f.view(who)).messages.filter((m) => m.senderId === 'mia/dots' && /^(Already agreed|已经说好了)/.test(m.text)).map((m) => [m.text, m.privateTo]), goal = () => f.store.state.messages.findLast((m) => m.assist?.replaces === first.id);
    return { f, put, yes, first, bring, cards, told, goal, held: brings && (await bring()).outcome };
  };
  for (const brings of [false, true]) {
    const { f, put, yes, bring, cards, told, goal } = await begin(brings), next = await put(4, ['ava']);
    assert.deepEqual([await told('mia'), goal().assist.ended], [[], brings ? 'proposed' : undefined]);
    await yes('ava', next);
    const agreed = [[`${name(2)} 15:00 at the stall`, 'proposed', ['ava', 'leo'], ['ava', 'leo', 'mia']], [`${name(4)} 15:00 at the stall`, 'agreed', ['ava', 'leo'], ['ava', 'leo']]]; // the first is as it was before I spoke
    for (const who of ['mia', 'leo', 'ava']) assert.deepEqual([await cards(who), await told(who)], [agreed, who === 'mia' ? [[`Already agreed: ${name(4)} 15:00 at the stall`, 'mia']] : []], `${who}, ${brings}`);
    assert.deepEqual([goal().assist.ended, (await bring()).status, (await bring({ goalId: goal().id })).status, f.store.state.messages.filter((m) => m.privateTo === 'mia' && m.senderId === 'mia/dots').length], ['settled', 400, 400, 1]);
  }
  // One that still waits: the first goes for what dots brings, and this one with everybody's yes stands beside it. I am asked about it where it asks nobody whom mine does not.
  for (const people of [['mia', 'ava'], ['mia', 'ava', 'noah']]) {
    const { put, yes, bring, cards, f } = await begin(), next = await put(4, people);
    await yes('ava', next);
    const { outcome: mine } = await bring();
    assert.deepEqual([(await cards('ava')).map(([text]) => text), (await f.view('mia')).conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === mine.id).besides], [[2, 4].map((n) => `${name(n)} 15:00 at the stall`), people.length === 2 ? next.id : undefined]);
    await yes('mia', mine);
    for (const who of ['mia', 'leo', 'ava']) assert.deepEqual((await cards(who)).map(([text, , yes]) => [text, yes]), [[`${name(4)} 15:00 at the stall`, ['ava', 'leo']], [`${name(3)} 15:00 at the stall`, ['mia']]], who);
  }
});

test('what my agent brings in place of a card ends no other that waits, whomever it asks and whatever it says, and neither ends my goal', async (t) => {
  const chat = '/conversations/chat-studio', day = (n) => new Date(Date.now() + n * 864e5).toISOString();
  const has = async (text, people, all) => {
    const f = await fixture(t), dots = await f.agent('mia/dots'), ask = await f.say('leo', 'chat-studio', { text: 'What do we do this weekend?' }), put = async (who, words, n, asked) => (await f[who](`${chat}/outcomes`, 'POST', { text: words, due: day(n), sourceId: ask.id, people: asked })).outcome, yes = (who, { id }) => f[who](`${chat}/outcomes/${id}`, 'PATCH', { action: 'confirm' });
    const card = await put('leo', 'Saturday 15:00, trying the stall', 2, ['mia', 'ava']);
    await f.mia(`${chat}/outcomes/${card.id}`, 'PATCH', { action: 'decline', text: 'another day', agentUid: 'mia/dots' });
    const other = await put('leo', text, 3, people);
    for (const who of all) await yes(who, other);
    const { outcome: mine, error } = await dots(`${chat}/outcomes`, 'POST', { text: 'Sunday 15:00, trying the stall', due: day(3), sourceId: ask.id });
    if (mine) await yes('mia', mine);
    const { status, confirmedBy } = f.store.state.conversations.find((c) => c.id === 'chat-studio').outcomes.find((o) => o.id === other.id);
    return [status, confirmedBy.toSorted(), Boolean(mine), error?.slice(0, 16)];
  };
  assert.deepEqual(await has('Sunday 11:00, trying the stall', ['ava', 'nina'], ['ava']), ['proposed', ['ava', 'leo'], true, undefined]); // they go on without me
  assert.deepEqual(await has('Sunday 19:00, hot pot', ['mia', 'ava'], ['ava']), ['proposed', ['ava', 'leo'], true, undefined]);
  assert.deepEqual(await has('Sunday 19:00, hot pot', ['mia', 'ava'], ['ava', 'mia']), ['agreed', ['ava', 'leo', 'mia'], true, undefined]);
  assert.deepEqual(await has('Sunday 11:00, trying the stall', ['mia', 'ava'], ['ava']), ['proposed', ['ava', 'leo'], true, undefined]); // that is mine to say
  assert.deepEqual(await has('Sunday 11:00, trying the stall', ['mia', 'ava'], ['ava', 'mia']), ['agreed', ['ava', 'leo', 'mia'], false, 'sourceId must be']);
});

test('a card that my agent showed me first, or that came of a talk, stays with the agent that has it; and nobody who keeps mine away is asked by it', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), duvet = await f.agent('mia/duvet'), chat = '/conversations/chat-studio';
  const tell = async (id, agentUid) => (await f.mia(`${chat}/outcomes/${id}`, 'PATCH', { action: 'decline', text: 'Sunday', agentUid })).status, mine = await f.say('mia', 'chat-studio', { text: 'Who brings what?' });
  await f.goal({ messageId: mine.id }, 'chat-studio');
  const { outcome: held } = await dots(`${chat}/outcomes`, 'POST', { text: 'Leo brings the lamps on Friday', sourceId: mine.id, people: ['leo'] });
  const say = (text) => f.mia(`${chat}/outcomes/${held.id}`, 'PATCH', { action: 'decline', text, agentUid: 'mia/dots' });
  assert.deepEqual([await tell(held.id, 'mia/duvet'), (await say('Ask everybody who brings drinks')).status, (await say('add the chairs')).status], [409, 409, 200]);
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: asked } = await muse.write('chat-studio', { text: 'When does Mia try the stall with Leo?', mentions: ['mia'] }), { message: goal } = await f.goal({ text: 'Some evening', messageId: asked.id }, 'chat-studio');
  await dots.write('chat-studio', { text: 'Tuesday?', negotiationId: goal.assist.negotiationId });
  const { negotiation } = await muse(`${chat}/negotiations/${goal.assist.negotiationId}/conclude`, 'POST', { summary: 'Tuesday 18:00 at the stall' });
  assert.deepEqual([await tell(negotiation.outcomeId, 'mia/duvet'), await tell(negotiation.outcomeId, 'mia/dots')], [409, 200]);
  const ask = await f.say('leo', 'chat-studio', { text: 'And the film?' }), { outcome: film } = await f.leo(`${chat}/outcomes`, 'POST', { text: 'The film on Friday', sourceId: ask.id, people: ['mia', 'ava'] });
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  assert.deepEqual([await tell(film.id, 'mia/dots'), await tell(film.id, 'mia/duvet')], [403, 200]);
});

test('what an agent asked a person comes back to it when one of the two wants it otherwise, with the words of whoever does', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), results = '/conversations/chat-mia/outcomes';
  const ask = await f.say('ava', 'chat-mia', { text: 'Shall we eat together?' });
  const { message: goal } = await f.goal({ text: 'Not on Monday', messageId: ask.id });
  const say = async (text) => (await dots.write('chat-mia', { text, replyToId: ask.id })).status, propose = async (text) => (await dots(results, 'POST', { text, sourceId: ask.id })).outcome;
  const change = async (who, o, text) => { await f[who](`${results}/${o.id}`, 'PATCH', { action: 'decline', text }); return f.store.state.messages.at(-1); };
  const send = (o) => f.mia(`${results}/${o.id}`, 'PATCH', { action: 'confirm' });
  const waiting = async () => (await dots('/sync?duty=test')).waiting.map((w) => [w.messageId, w.fromOwner]).at(-1);
  await say('Does Friday at seven suit you?');
  const first = await propose('Friday 19:00');
  await dots.news();
  // Mia has it first. Her words are for dots alone, and it may ask Ava again, who has not even answered yet.
  const mine = await change('mia', first, 'Eight, I have to feed the cat'), [event] = (await dots.news()).filter((e) => e.delivery === 'assist');
  assert.deepEqual([mine.privateTo, mine.assist.with, mine.replyToId, event.message.id, event.request.id, event.message.refused.text], ['mia', 'ava', goal.id, mine.id, ask.id, 'Friday 19:00']);
  assert.deepEqual([await waiting(), await say('Would eight do?'), await say('Ava?')], [[mine.id, true], 201, 409]);
  assert.doesNotMatch(JSON.stringify(await f.view('ava')), /the cat|Friday 19:00/); // a message may have been sent at 19:00
  await f.say('ava', 'chat-mia', { text: 'It does.' });
  const second = await propose('Friday 20:00');
  assert.deepEqual([second.replaces, second.required, f.live(mine.id).assist.ended], [undefined, ['mia', 'ava'], 'proposed']);
  await send(second);
  await dots.news();
  // Ava has no agent: hers are her message, which dots gets with its goal.
  const hers = await change('ava', second, 'Saturday after all, Mia?'), heard = (await dots.news()).find((e) => e.type === 'message.created');
  assert.deepEqual([hers.text, hers.senderId, hers.replyToId, hers.privateTo], ['Saturday after all, Mia?', 'ava', ask.id, undefined]);
  assert.deepEqual([heard.message.id, heard.delivery, heard.message.declines, heard.goal.id, heard.goal.refused.text, await waiting()], [hers.id, 'mentioned', second.id, mine.id, 'Friday 20:00', [hers.id, true]]);
  const third = await propose('Saturday 20:00');
  assert.equal(third.replaces, second.id);
  await send(third);
  assert.deepEqual((await f.view('ava')).conversations.find((c) => c.id === 'chat-mia').outcomes.map((o) => [o.text, o.status]), [['Saturday 20:00', 'proposed']]);
});

test('a plan made by hand: words go to the chat, one can stay out, and whoever said yes can call it off', async (t) => {
  const f = await fixture(t), results = '/conversations/chat-studio/outcomes', source = await f.say('leo', 'chat-studio', { text: 'Dinner on Friday?' });
  const plan = async (people) => (await f.leo(results, 'POST', { text: 'Dinner on Friday', sourceId: source.id, people })).outcome;
  const act = (who, o, body) => f[who](`${results}/${o.id}`, 'PATCH', typeof body === 'string' ? { action: body } : body), seen = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-studio');
  const first = await plan(['ava', 'mia']);
  assert.equal((await seen('ava')).outcomes[0].goesTo, undefined, 'no agent is in it');
  await act('ava', first, { action: 'decline', text: 'Sunday, @mia?', mentions: ['mia'] });
  const words = f.store.state.messages.at(-1);
  assert.deepEqual([words.text, words.mentions, words.replyToId, words.assist], ['Sunday, @mia?', ['mia'], source.id, undefined]);
  assert.equal(f.store.state.messages.some((m) => m.assist), false);
  // One of three stays out: the others' yes stands, and it is agreed as soon as that is everybody.
  const second = await plan(['ava', 'mia']);
  assert.equal(second.replaces, first.id);
  await act('mia', second, 'confirm');
  const { outcome: agreed } = await act('ava', second, 'leave');
  assert.deepEqual([agreed.status, agreed.required, agreed.confirmedBy, agreed.without], ['agreed', ['leo', 'mia'], ['leo', 'mia'], ['ava']]);
  assert.deepEqual((await seen('ava')).outcomes.at(-1).may, []);
  // Whoever said yes calls it off, alone and also later; the others are told, by whom.
  assert.equal((await act('ava', second, 'cancel')).status, 403);
  const before = (await seen('leo')).unread, { outcome: off } = await act('mia', second, 'cancel');
  assert.deepEqual([off.status, off.cancelledBy, (await seen('leo')).news, (await seen('leo')).unread], ['cancelled', 'mia', second.id, before + 1]);
  assert.equal((await act('mia', second, 'cancel')).status, 409);
  // Of two, one who stays out ends it.
  const third = await plan(['ava']);
  assert.deepEqual([(await act('ava', third, 'cancel')).status, (await act('ava', third, 'leave')).outcome.status], [409, 'declined']);
});

test('somebody never answers: whoever put it up goes ahead without them, and the others\' yes stands', async (t) => {
  const f = await fixture(t), results = '/conversations/chat-trip/outcomes', source = await f.say('leo', 'chat-trip', { text: 'Dinner on Friday?' });
  const plan = (await f.leo(results, 'POST', { text: 'Dinner on Friday', sourceId: source.id, people: ['ava', 'mia', 'sora'] })).outcome;
  const act = (who, body) => f[who](`${results}/${plan.id}`, 'PATCH', body), seen = async (who) => (await f.view(who)).conversations.find((c) => c.id === 'chat-trip'), may = async (who) => (await seen(who)).outcomes.find((o) => o.id === plan.id).may;
  assert.ok(!(await may('leo')).includes('without'), 'nobody has said yes yet');
  await act('mia', { action: 'confirm' });
  await f.mia('/conversations/chat-trip', 'PATCH', { read: true });
  assert.deepEqual([(await may('leo')).includes('without'), (await may('mia')).includes('without')], [true, false], 'only whoever put it up');
  // Nobody who has said yes, nor the one who taps, nor nobody at all.
  for (const people of [['mia'], ['ava', 'mia'], ['leo'], [], undefined]) assert.equal((await act('leo', { action: 'without', people })).status, 409, String(people));
  assert.equal((await act('mia', { action: 'without', people: ['ava'] })).status, 409);
  const unread = (await seen('leo')).unread, { outcome } = await act('leo', { action: 'without', people: ['ava', 'sora'] });
  assert.deepEqual([outcome.status, outcome.required, outcome.without, outcome.notAwaited], ['agreed', ['leo', 'mia'], undefined, ['ava', 'sora']]);
  // Mia is told that it is agreed, Ava finds what became of it; I did it myself.
  assert.deepEqual([(await seen('mia')).news, (await seen('ava')).news, await may('ava'), (await seen('leo')).unread], [plan.id, plan.id, [], unread]);
});

test('a goal that is for me alone asks nobody and opens no talk, whoever wrote the message', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse');
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: asked } = await muse.write('chat-studio', { text: 'When could Mia try the booth?', mentions: ['mia'] }), byAva = await f.say('ava', 'chat-mia', { text: 'Dinner?' });
  await muse.news();
  for (const [chat, about] of [['chat-studio', asked], ['chat-mia', byAva]]) {
    const { status, message } = await f.goal({ text: 'Help me reply', messageId: about.id, alone: true }, chat);
    assert.deepEqual([status, message.assist], [201, { kind: 'goal', agentUid: 'mia/dots', targetId: about.id, alone: true }]);
    const event = (await dots.news()).at(-1);
    assert.deepEqual([event.delivery, event.request.id], ['assist', about.id]);
    await dots.write(chat, { text: 'You could say: Friday.', replyToId: message.id });
    assert.equal(f.live(message.id).assist.ended, 'answered');
  }
  assert.deepEqual(await muse.news(), []);
  assert.equal((await f.goal({ text: 'x', alone: 'yes' })).status, 400);
  // Gone, it will never see to it, so nothing waits for it any more.
  const [here, there] = [(await f.goal({ text: 'Catch me up' }, 'chat-studio')).message, (await f.goal({ text: 'Catch me up' })).message];
  await f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/dots' });
  assert.deepEqual([here, there].map((m) => f.live(m.id).assist.ended), ['stopped', 'stopped']);
});

test('an agent\'s message is its owner\'s word to talk only on their goal or unasked; what it answered leaves it to their setting', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), s = f.store.state, c = s.conversations.find((v) => v.id === 'chat-studio');
  await f.leo('/settings', 'PATCH', { agentTalks: 'ask' });
  // How the talk starts when Mia gives dots a goal about what muse wrote.
  const starts = async ({ message }) => {
    const { assist } = (await f.goal({ text: 'See to it', messageId: message.id }, 'chat-studio')).message, n = c.negotiations.find((v) => v.id === assist.negotiationId);
    const how = [n.status, ...n.approvedBy];
    Object.assign(n, { status: 'stopped' });
    return how;
  };
  // On Leo's goal with Mia, both under her message and once she has answered muse itself.
  const hers = await f.say('mia', 'chat-studio', { text: 'Who shows it on Thursday?' });
  await f.goal({ agentUid: 'leo/muse', messageId: hers.id }, 'chat-studio', 'leo');
  const question = await muse.write('chat-studio', { text: 'Would three suit Mia?', replyToId: hers.id, mentions: ['mia'] });
  assert.deepEqual(await starts(question), ['open', 'mia', 'leo']);
  const answer = await f.say('mia', 'chat-studio', { text: 'Rather four.', replyToId: question.message.id });
  assert.deepEqual(await starts(await muse.write('chat-studio', { text: 'Four suits Leo.', replyToId: answer.id })), ['open', 'mia', 'leo']);
  await f.leo(`/messages/${s.messages.find((m) => m.assist?.agentUid === 'leo/muse').id}`, 'DELETE');
  // It only answered whoever asked it, or its absent owner: Leo answers for himself when another agent comes.
  const toIt = await f.say('mia', 'chat-studio', { text: 'And when is Leo free?', replyToId: question.message.id });
  assert.deepEqual(await starts(await muse.write('chat-studio', { text: 'Leo is free at five.', replyToId: toIt.id })), ['pending', 'mia']);
  await f.leo('/agents', 'POST', { action: 'delegate', uid: 'leo/muse' });
  f.store.connections.delete('leo');
  const toLeo = await f.say('mia', 'chat-studio', { text: 'Leo, are you coming?', mentions: ['leo'], also: 'leo' });
  assert.equal(f.live(toLeo.id).delivery['leo/muse'], 'delegation_candidate');
  assert.deepEqual(await starts(await muse.write('chat-studio', { text: 'Leo reads this later.', replyToId: toLeo.id })), ['pending', 'mia']);
  f.store.connections.set('leo', 1);
  // Leo asked it here himself, or lets it start things by itself.
  const his = await f.say('leo', 'chat-studio', { text: 'Ask about Friday', replyToId: question.message.id });
  assert.deepEqual(await starts(await muse.write('chat-studio', { text: 'Would Friday suit Mia?', replyToId: his.id })), ['open', 'mia', 'leo']);
  await woken(f.store, 'leo/muse', 'chat-studio');
  assert.deepEqual(await starts(await muse.write('chat-studio', { text: 'Leo needs the notes by Friday.' })), ['open', 'mia', 'leo']);
});

test('what I want to see and send myself my agent writes to nobody else, whatever else would let it, until my friend writes again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), own = { alone: true, ownerSends: true }, from = (text, more) => f.say('ava', 'chat-mia', { text, ...more });
  const write = async (body) => { const r = await dots.write('chat-mia', { text: 'Asking for Mia: Thursday at three, does that work?', ...body }); return r.status === 201 || [r.status, /ownerSends/.test(r.error)]; }, held = [403, true];
  // She replies to something it wrote, which lets it answer her; with my wish it answers me, before and after I have its sentence.
  const line = await f.line(dots), called = await from('Which day suits Mia?', { replyToId: line }), { message: goal } = await f.goal({ text: 'I am free on Thursday', messageId: called.id, ...own });
  assert.deepEqual(goal.assist, { kind: 'goal', agentUid: 'mia/dots', targetId: called.id, ...own });
  assert.deepEqual([await write({ replyToId: called.id }), await write({}), (await dots('/sync?duty=test')).waiting.map((w) => w.messageId)], [held, held, [goal.id]]);
  const { message: sentence } = await dots.write('chat-mia', { text: 'Thursday, what time?', replyToId: goal.id, draft: true });
  assert.deepEqual([sentence.private, f.live(goal.id).assist.ended, await write({ replyToId: called.id })], [true, 'answered', held]);
  // What I say to that goes on the same way.
  assert.deepEqual((await f.goal({ text: 'Shorter', messageId: sentence.id })).message.assist, goal.assist);
  assert.equal(await write({ replyToId: (await from('Hello?', { replyToId: line })).id }), true);
  // It has asked her something for me already. The answer to that I take on myself; another thing leaves it to go on.
  const { message: asks } = await f.goal({ text: 'Find a day with her' });
  assert.equal(await write({ goalId: asks.id }), true);
  const answer = await from('Fine, what time?');
  await f.goal({ text: 'Happy birthday, but funny', messageId: called.id, ...own });
  assert.ok((await dots('/sync?duty=test')).waiting.some((w) => w.messageId === answer.id)); // it hears that she has answered
  assert.equal(await write({ goalId: asks.id, text: 'Three?' }), true);
  const again = await from('Or four?');
  await f.goal({ text: 'Three', messageId: again.id, ...own });
  assert.deepEqual([await write({ goalId: asks.id }), await write({ replyToId: again.id }), await write({ replyToId: answer.id })], [held, held, held]);
  await from('Are you there?');
  assert.equal(await write({ goalId: asks.id }), true);
  // Where I name nothing it is about what she has just said.
  const plain = await from('Four it is');
  await f.goal({ text: 'At the usual place', ...own });
  assert.deepEqual([await write({ goalId: asks.id }), (await dots('/sync?duty=test')).waiting.some((w) => w.messageId === plain.id)], [held, false]);
  await from('See you');
  assert.equal(await write({ goalId: asks.id }), true);
  // Where it is her turn it is about something else: at its hour she is reminded.
  const { message: timed } = await f.goal({ text: 'Find a film with her', until: new Date(Date.now() + 9 * 3_600_000).toISOString(), asksAt: new Date(Date.now() + 3_600_000).toISOString() });
  assert.equal(await write({ goalId: timed.id }), true);
  await f.goal({ text: 'Happy birthday', ...own });
  await f.store.expireNegotiations(Date.now() + 2 * 3_600_000);
  assert.deepEqual([f.store.state.messages.at(-1).reminds, f.store.state.messages.at(-1).goalId, await write({ goalId: timed.id })], [true, timed.id, [409, false]]);
  // While I am away it may answer for me, but not that.
  await f.mia('/delegation', 'POST', { uid: 'mia/dots' });
  f.store.connections.set('mia', 0);
  const [away, other] = [await from('Lunch?'), await from('And a film?')];
  assert.equal(await write({ replyToId: other.id }), true);
  f.store.connections.set('mia', 1);
  await f.goal({ text: 'Not today', messageId: away.id, ...own });
  f.store.connections.set('mia', 0);
  assert.deepEqual(await write({ replyToId: away.id }), held);
  // Asked to go and ask her, it does.
  await f.goal({ text: 'Ask her about Sunday', messageId: away.id });
  assert.equal(await write({ replyToId: away.id }), true);
  for (const [body, chat] of [[{ ownerSends: true }], [{ ...own, ownerSends: 'yes' }], [own, 'chat-studio']]) assert.equal((await f.goal({ text: 'x', ...body }, chat)).status, 400);
});

test('the app knows that I have met my agent also when all it did ended in a sentence of my own, and tells nobody else', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), met = async (who) => (await f.view(who)).agents.find((a) => a.uid === 'mia/dots')?.met, hers = await f.say('ava', 'chat-mia', { text: 'Which day suits you?' });
  assert.equal(await met('mia'), undefined);
  const { message: goal } = await f.goal({ text: 'Thursday', messageId: hers.id, alone: true, ownerSends: true }), { message: note } = await dots.write('chat-mia', { replyToId: goal.id, private: true, text: 'Thursday?', draft: true });
  await f.say('mia', 'chat-mia', { text: 'Thursday?' });
  await f.mia(`/messages/${note.id}`, 'DELETE');
  assert.deepEqual([(await f.view('mia')).messages.some((m) => m.assist), await met('mia'), await met('ava')], [false, true, undefined]);
});

test('what I want to say myself stays mine once I have said it, or closed the sentence for it; taken back before there was one, it is as it was', async (t) => {
  const own = { alone: true, ownerSends: true }, SAY = { text: 'Thursday at three suits Mia.' };
  for (const [what, held, answer, then] of [
    ['I send it, and the app closes the note', true, { text: 'Thursday, what time?', draft: true }, async (f, note) => { await f.say('mia', 'chat-mia', { text: 'Thursday, what time?' }); return f.mia(`/messages/${note.id}`, 'DELETE'); }],
    ['I only close it', true, { text: 'Thursday, what time?', draft: true }, (f, note) => f.mia(`/messages/${note.id}`, 'DELETE')],
    ['it asks me something, and I do it myself', true, { text: 'What time?', answers: ['Three', 'Four'] }, async (f, note, goal) => { await f.mia(`/messages/${note.id}/self`, 'POST'); return f.mia(`/messages/${goal.id}`, 'DELETE'); }],
    ['I take it back before', false, null, (f, note, goal) => f.mia(`/messages/${goal.id}`, 'DELETE')],
  ]) {
    const f = await fixture(t), dots = await f.agent('mia/dots'), line = await f.line(dots);
    // She replies to what it wrote once; and then it has asked her for me, and I take her answer on myself.
    for (const asked of [false, true]) {
      if (asked) await dots.write('chat-mia', { text: 'Asking for Mia: which day suits you?', goalId: (await f.goal({ text: 'Find a day with her' })).message.id });
      const hers = await f.say('ava', 'chat-mia', asked ? { text: 'Or Thursday?' } : { text: 'Which day suits Mia?', replyToId: line });
      const { message: goal } = await f.goal({ text: 'Thursday', messageId: hers.id, ...own }), note = answer && (await dots.write('chat-mia', { replyToId: goal.id, private: true, ...answer })).message;
      assert.ok((await then(f, note, goal)).status < 300, what);
      const waiting = (await dots('/sync?duty=test')).waiting.map((w) => w.messageId).includes(hers.id);
      assert.deepEqual([waiting, (await dots.write('chat-mia', { ...SAY, replyToId: hers.id })).status], held ? [false, 403] : [true, 201], what);
    }
    // What she writes then is open to it.
    const next = await f.say('ava', 'chat-mia', { text: 'And on Sunday?', replyToId: line });
    assert.equal((await dots.write('chat-mia', { ...SAY, replyToId: next.id })).status, 201);
  }
});

test('a question of hers that I left out of my wish is still my agent\'s to go and ask about, and her answer to an earlier errand is answered as it is heard', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), own = { alone: true, ownerSends: true }, write = async (body) => (await dots.write('chat-mia', { text: 'Asking for Mia: Saturday at three?', ...body })).status;
  // Without a message, which a page from before says with null, my wish may be about what she has just asked. Where I took that out of my box the page
  // says so with false, and the errand I gave before goes on.
  const birthday = await f.say('ava', 'chat-mia', { text: 'It is my birthday' }), show = await f.say('ava', 'chat-mia', { text: 'Shall we see the show on Saturday?' });
  await f.goal({ text: 'The afternoon is fine, settle it', messageId: show.id });
  await f.goal({ text: 'Yes, and happy birthday', messageId: null, ...own });
  assert.equal(await write({ replyToId: show.id }), 403);
  // The same words again, and what I say to the sentence itself, are about what the wish before was about, or not about it.
  const { message: wish } = await f.goal({ text: 'And a line for her birthday', messageId: false, ...own }), words = { text: 'And a line for her birthday', ...own };
  const [same, other] = [await f.goal({ ...words, messageId: false }), await f.goal(words)], { message: line } = await dots.write('chat-mia', { text: 'Many happy returns', replyToId: wish.id, draft: true });
  assert.deepEqual([wish.assist.targetId, same.message.id === wish.id, other.message.id === wish.id, other.message.assist.targetId], [null, true, false, undefined]);
  assert.equal((await f.goal({ text: 'Funnier', messageId: line.id })).message.assist.targetId, null);
  assert.equal(await write({ replyToId: show.id }), 201);
  const answer = await f.say('ava', 'chat-mia', { text: 'Three is fine, where?' });
  await f.goal({ text: 'Funnier', messageId: birthday.id, ...own });
  assert.deepEqual([(await dots('/sync?duty=test')).waiting.some((w) => w.messageId === answer.id), await write({ replyToId: answer.id, text: 'At the usual place?' })], [true, 201]);
  // That answer taken on myself, neither way leads to her.
  const again = await f.say('ava', 'chat-mia', { text: 'Which one is that?' }), errand = f.store.state.messages.find((m) => m.text === 'The afternoon is fine, settle it').id;
  await f.goal({ text: 'The one by the river', messageId: again.id, ...own });
  assert.deepEqual([(await dots('/sync?duty=test')).waiting.some((w) => w.messageId === again.id), await write({ replyToId: again.id }), await write({ goalId: errand })], [false, 403, 403]);
  // Right after a confidence the box brings nothing along either, whatever she asks then: I answer it myself.
  await f.say('ava', 'chat-mia', { text: "Don't tell anyone, but I am ill" });
  await f.say('ava', 'chat-mia', { text: 'Can we stay at home instead?' });
  await f.goal({ text: 'Of course, get well', ...own });
  assert.equal(await write({ goalId: errand }), 403);
  // Where my own words ask her something the box brings nothing along, so without a message they may well be my answer.
  const last = await f.say('ava', 'chat-mia', { text: 'By the river, when?' });
  await f.goal({ text: 'Is three fine?', ...own });
  assert.deepEqual([await write({ replyToId: last.id }), await write({ goalId: errand })], [403, 403]);
});

test('she wants what my agent proposed otherwise: with my wish about something else it hears that and goes on, with one about her words it does not', async (t) => {
  for (const [about, status] of [[false, 201], [true, 403]]) {
    const f = await fixture(t), dots = await f.agent('mia/dots'), before = await f.say('ava', 'chat-mia', { text: 'It is my birthday' }), hers = await f.say('ava', 'chat-mia', { text: 'When do we look at the flat?' });
    await f.goal({ text: 'Settle a time', messageId: hers.id });
    const { outcome } = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Thursday at three', sourceId: hers.id });
    await f.mia(`/conversations/chat-mia/outcomes/${outcome.id}`, 'PATCH', { action: 'confirm' });
    await f.ava(`/conversations/chat-mia/outcomes/${outcome.id}`, 'PATCH', { action: 'decline', text: 'Rather Friday' });
    const words = f.store.state.messages.findLast((m) => m.declines === outcome.id);
    await f.goal({ text: 'Friday, and happy birthday', alone: true, ownerSends: true, messageId: (about ? words : before).id });
    const waits = (await dots('/sync?duty=test')).waiting.some((w) => w.messageId === words.id);
    assert.deepEqual([waits, (await dots.write('chat-mia', { text: 'Asking for Mia: Friday at three?', replyToId: hers.id })).status], [!about, status], String(about));
  }
});

test('what I want otherwise my agent goes and asks about, whatever else I want to say myself meanwhile', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), birthday = await f.say('ava', 'chat-mia', { text: 'It is my birthday' }), hers = await f.say('ava', 'chat-mia', { text: 'When do we look at the flat?' });
  await f.goal({ text: 'Settle a time', messageId: hers.id });
  const { outcome } = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Thursday at three', sourceId: hers.id });
  await f.mia(`/conversations/chat-mia/outcomes/${outcome.id}`, 'PATCH', { action: 'decline', text: 'Rather Friday' });
  const goalId = f.store.state.messages.findLast((m) => m.assist?.replaces === outcome.id).id, ask = async () => (await dots.write('chat-mia', { goalId, text: 'Asking for Mia: Friday at three?', replyToId: hers.id })).status;
  await f.goal({ text: 'A line for her birthday', messageId: birthday.id, alone: true, ownerSends: true });
  assert.equal(await ask(), 201);
});

test('I send my agent to ask, and then say it myself after all: what it had not begun about that message is over, also when she writes again', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), own = { alone: true, ownerSends: true };
  const hers = await f.say('ava', 'chat-mia', { text: 'When are you free?' }), other = await f.say('ava', 'chat-mia', { text: 'And who drives?' });
  const [saturday, drives] = [(await f.goal({ text: 'Ask her about Saturday', messageId: hers.id })).message, (await f.goal({ text: 'Ask whether she can', messageId: other.id })).message];
  await f.goal({ text: 'No, I say it myself: Thursday', messageId: hers.id, ...own });
  const write = async (body) => (await dots.write('chat-mia', { text: 'Asking for Mia: does Saturday suit you?', ...body })).status;
  assert.deepEqual([f.live(saturday.id).assist.ended, f.live(drives.id).assist.ended, await write({ replyToId: hers.id })], ['continued', undefined, 403]);
  await f.say('ava', 'chat-mia', { text: 'Great, see you Thursday!' });
  assert.deepEqual([await write({ replyToId: hers.id }), await write({ goalId: saturday.id })], [403, 400]);
  assert.equal(await write({ replyToId: other.id, text: 'Asking for Mia: can you drive?' }), 201); // about something else it goes on
  // What it has asked her already it does not ask again, nor remind her of, until she writes.
  const { message: day } = await f.goal({ text: 'Find a day with her' });
  assert.equal(await write({ goalId: day.id }), 201);
  await f.goal({ text: 'I remind her myself', messageId: f.live(day.id).assist.targetId, ...own });
  assert.deepEqual([f.live(day.id).assist.ended, await write({ goalId: day.id })], [undefined, 403]);
  await f.say('ava', 'chat-mia', { text: 'Friday?' });
  assert.equal(await write({ goalId: day.id }), 201);
});

test('what I want to say myself none of my agents says: not another one she answers, nor the one that answers while I am away', async (t) => {
  const f = await fixture(t), own = { alone: true, ownerSends: true }, c = f.store.state.conversations.find((v) => v.id === 'chat-mia');
  if (!f.store.state.agents.some((a) => a.uid === 'mia/duvet')) await f.mia('/agents', 'POST', { action: 'create', name: 'duvet' });
  const [, duvet] = [await f.agent('mia/dots'), await f.agent('mia/duvet')], write = async (body) => (await duvet.write('chat-mia', { text: 'Thursday suits Mia.', ...body })).status;
  const line = await f.line(duvet, 'chat-mia', 'mia/duvet'), hers = await f.say('ava', 'chat-mia', { text: 'Which day suits Mia?', replyToId: line });
  assert.equal((await duvet('/sync?duty=test')).waiting.length, 1);
  await f.goal({ text: 'Ask her about Saturday', messageId: hers.id, agentUid: 'mia/duvet' });
  await f.goal({ text: 'Thursday', messageId: hers.id, ...own }); // this one to dots
  assert.deepEqual([await write({ replyToId: hers.id }), (await duvet('/sync?duty=test')).waiting], [403, []]);
  assert.equal((await f.mia('/agents', 'POST', { action: 'delegate', uid: 'mia/duvet' })).status, 200);
  f.store.connections.set('mia', 0);
  assert.equal(await write({ replyToId: hers.id }), 403);
  // What she writes after it is open to them, and my goal for this one is its owner's word.
  assert.equal(await write({ replyToId: (await f.say('ava', 'chat-mia', { text: 'Hello?', also: 'mia' })).id }), 201);
  await f.goal({ text: 'Tell her Thursday', messageId: hers.id, agentUid: 'mia/duvet' });
  assert.equal(await write({ replyToId: hers.id }), 201);
});

test('in a chat of two my agent asks the other one, also about what I wrote myself', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), mine = await f.say('mia', 'chat-mia', { text: 'Dinner on Friday?' });
  const { message: goal } = await f.goal({ text: 'Ask her again, seven would be good', messageId: mine.id });
  assert.deepEqual([goal.assist.with, (await dots.news()).at(-1).message.mayAsk], ['ava', true]);
  assert.equal((await dots.write('chat-mia', { text: 'Asking for Mia: Friday at seven?', replyToId: mine.id })).message.private, undefined);
  await f.say('ava', 'chat-mia', { text: 'Seven is good' });
  const [, news] = await dots.news();
  assert.deepEqual([news.delivery, news.goal.id], ['mentioned', goal.id]);
  assert.deepEqual((await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Dinner on Friday at seven', sourceId: mine.id })).outcome.required, ['mia', 'ava']);
});

test('on a request whose talk I left a goal starts no second one: my agent can still help me alone', async (t) => {
  const f = await fixture(t), muse = await f.agent('leo/muse'), c = f.store.state.conversations.find((v) => v.id === 'chat-studio');
  await woken(f.store, 'leo/muse', 'chat-studio');
  const { message: ask } = await muse.write('chat-studio', { text: 'Who shows what on Thursday, Mia and Ava?', mentions: ['mia', 'ava'] });
  // The three agents talk; Mia takes her side back and the others go on without her, unseen by her.
  await f.ava('/agents', 'POST', { action: 'create', name: 'kit' });
  await f.store.requestTalk(c, { parties: ['leo/muse', 'ava/kit', 'mia/dots'], startedBy: 'leo', askedBy: 'leo/muse', topicId: ask.id, approvedBy: ['leo', 'ava', 'mia'] });
  const [talk] = c.negotiations;
  assert.equal((await f.mia(`/conversations/chat-studio/negotiations/${talk.id}`, 'PATCH', { action: 'stop' })).status, 200);
  assert.deepEqual([talk.status, talk.parties], ['open', ['leo/muse', 'ava/kit']]);
  const { status, message } = await f.goal({ text: 'What did they want?', messageId: ask.id }, 'chat-studio');
  assert.deepEqual([status, message.assist, c.negotiations.length], [201, { kind: 'goal', targetId: ask.id, agentUid: 'mia/dots' }, 1]);
});

test('given twice, as when the answer got lost on a bad line, it is one goal: the agent hears it once and asks once', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), goals = () => f.store.state.messages.filter((m) => m.assist?.kind === 'goal' && !m.deleted).length;
  const theirs = await f.say('ava', 'chat-mia', { text: 'When do we look at the flat?' }), mine = await f.say('mia', 'chat-studio', { text: 'Who can come on Friday?' }), until = new Date(Date.now() + 5 * 3_600_000).toISOString();
  for (const [what, body, chat] of [['what she wrote', { messageId: theirs.id, text: 'After six' }], ['for me alone', { messageId: theirs.id, text: 'What does this mean?', alone: true }],
    ['my question to a group', { messageId: mine.id, until }, 'chat-studio'], ['without a message', { text: 'Find a day for all of us', until }, 'chat-studio']]) {
    const had = goals(), [one, two] = await Promise.all([f.goal(body, chat), f.goal(body, chat)]);
    assert.deepEqual([one.message.id === two.message.id, goals()], [true, had + 1], what);
    // Also once the agent has set to work on it.
    if (what === 'without a message') await dots.write('chat-studio', { text: 'Asking for Mia: which day suits you?', goalId: one.message.id });
    assert.equal((await f.goal(body, chat)).message.id, one.message.id, what);
    // Another time, other words or for me alone it is another.
    const other = await f.goal({ ...body, text: `${body.text ?? ''} please` }, chat);
    assert.notEqual(other.message.id, one.message.id, what);
    // So it is when some minutes have passed: they ask for it again.
    for (const m of f.store.state.messages) if (m.assist) m.createdAt = new Date(Date.now() - 3 * 60_000).toISOString();
    const later = (await f.goal(body, chat)).message.id;
    assert.ok(![one.message.id, other.message.id].includes(later), what);
  }
  assert.notEqual((await f.goal({ messageId: mine.id, until: new Date(Date.now() + 9 * 3_600_000).toISOString() }, 'chat-studio')).message.id, (await f.goal({ messageId: mine.id, until }, 'chat-studio')).message.id);
  // Or when something has come of it at once: a word from somebody the agent asked, or a talk with one of theirs.
  await f.agent('leo/muse');
  for (const [text, happens] of [['Ask who drives', () => f.say('leo', 'chat-studio', { text: 'I do' })],
    ['Ask who brings chairs', (m) => f.leo('/conversations/chat-studio/goals', 'POST', { agentUid: 'leo/muse', messageId: m.id })]]) {
    const { message: goal } = await f.goal({ text }, 'chat-studio'), { message: question } = await dots.write('chat-studio', { text: `Asking for Mia: ${text}?`, goalId: goal.id, mentions: ['leo'] });
    assert.equal((await f.goal({ text }, 'chat-studio')).message.id, goal.id, text);
    await happens(question);
    assert.notEqual((await f.goal({ text }, 'chat-studio')).message.id, goal.id, text);
  }
  // A group as well, until somebody has said something in it.
  const group = async () => (await f.mia('/conversations', 'POST', { type: 'group', title: 'Saturday' })).conversation.id, [a, b] = await Promise.all([group(), group()]);
  assert.equal(a, b);
  await f.say('mia', a, { text: 'Hello' });
  assert.notEqual(await group(), a);
});

test('whoever keeps my agent away is not asked by it and not read by it: nothing they wrote is handed over, also later, and what they write once they let it back is as ever', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots');
  const ask = await f.say('ava', 'chat-mia', { text: 'Can we talk about the move?' }), { message: goal } = await f.goal({ messageId: ask.id });
  await dots.write('chat-mia', { text: 'What would suit you, Ava?', replyToId: ask.id });
  const { message: note } = await dots.write('chat-mia', { text: 'May I say why?', replyToId: goal.id, private: true });
  assert.equal((await f.ava('/blocks', 'POST', { uid: 'mia/dots' })).status, 200);
  const refused = await f.goal({ text: 'Draft an answer', messageId: ask.id });
  assert.deepEqual([refused.status, refused.error, (await dots.write('chat-mia', { text: 'Ava?', replyToId: ask.id })).status], [403, 'Your agent cannot reach them.', 403]);
  const other = await f.say('ava', 'chat-mia', { text: 'And the keys?' });
  assert.equal((await f.goal({ messageId: other.id })).status, 403);
  // What I say on what stands between the two of us it still gets, without her message and for me alone.
  await dots.news();
  const { message: mine } = await f.goal({ text: 'No, leave it to me', messageId: note.id }), [told] = await dots.news();
  assert.deepEqual([mine.assist.alone, mine.assist.targetId, mine.assist.with, told.message.content.text, told.request], [true, undefined, undefined, 'No, leave it to me', undefined]);
  // A note of its own that names her message goes to me without it.
  assert.deepEqual(await dots.write('chat-mia', { text: 'Ava would rather have you.', replyToId: ask.id, private: true }).then((r) => [r.status, r.message.replyToId]), [201, null]);
  await f.ava('/blocks/mia%2Fdots', 'DELETE');
  for (const id of [ask.id, other.id]) assert.equal((await f.goal({ messageId: id })).status, 403);
  const later = await f.say('ava', 'chat-mia', { text: 'It is about the kitchen', replyToId: ask.id }), next = await f.say('ava', 'chat-mia', { text: 'And the garden?' });
  // What went back to me stays mine to answer, whichever of my agents gets it; anything else she writes now it may ask her about.
  for (const agentUid of ['mia/dots', 'mia/duvet']) assert.deepEqual([(await f.goal({ agentUid, messageId: next.id })).message.assist.with, (await f.goal({ agentUid, messageId: later.id })).message.assist.with], ['ava', undefined], agentUid);
});

test('the scripted agents understand a goal, so the demo shows what one does', async (t) => {
  const store = new Store({ replyDelay: 1 }), as = (uid, fn) => store.requestUser.run(uid, fn);
  t.after(() => { store.demoReplies = false; });
  const notes = () => store.state.messages.filter((m) => m.senderId === 'mia/dots' && m.privateTo).length;
  const until = async (done) => { for (let i = 0; i < 1000 && !done(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(done()); };
  const ask = await as('mia', () => store.sendMessage('chat-mia', { text: 'x' }));
  store.humanAccounts.delete('ava');
  const hers = await as('ava', () => store.sendMessage('chat-mia', { text: 'Friday or Saturday?' }));
  for (const [text, messageId] of [['Catch me up'], ['Translate', hers.id], ['帮我起草回复', hers.id], ['What does this mean?', ask.id]]) {
    const was = notes();
    await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', text, messageId }));
    await until(() => notes() > was);
  }
  await as('mia', () => store.giveGoal('chat-mia', { agentUid: 'mia/dots', text: 'Saturday would be nice', messageId: hers.id }));
  await until(() => store.state.conversations.find((c) => c.id === 'chat-mia').outcomes?.some((o) => o.sourceId === hers.id));
});

test('my own question to the group is a goal: my agent asks those I asked, hears who has yet to write, and brings me the list at my time', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), until = new Date(Date.now() + 5 * 36e5).toISOString();
  const ask = await f.say('mia', 'chat-trip', { text: 'Who brings what on Saturday?' });
  await f.say('leo', 'chat-trip', { text: 'The table', replyToId: ask.id });
  await f.say('ava', 'chat-trip', { text: 'hahaha' });
  await dots.news();
  const heard = (goal) => goal.answered.map((m) => [m.sender.uid, m.content.text, m.fromOwner]);
  const trip = (body) => f.goal({ messageId: ask.id, asksAt: null, ...body }, 'chat-trip');
  for (const wrong of [new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 8 * 864e5).toISOString(), 'tonight', 5]) assert.equal((await trip({ until: wrong })).status, 400, String(wrong));
  const pages = async () => [await f.page('ava'), await f.page('leo')], before = await pages();
  const { message: goal } = await trip({ until });
  const { answeredAt, shown: _shown, ...terms } = goal.assist;
  assert.deepEqual([goal.text, terms, Object.keys(answeredAt)], ['', { kind: 'goal', agentUid: 'mia/dots', targetId: ask.id, asked: ['ava', 'leo', 'sora'], lines: [ask.id], deadline: until, asksAt: null }, ['leo']]);
  // It is called once all have answered, or my time has come; what there is it can read before.
  const [event] = await dots.news();
  assert.deepEqual([event.delivery, event.message.question, event.message.missing, event.message.assist.lines], ['context', ask.text, ['ava', 'sora'], undefined]);
  assert.deepEqual(heard(event.message), [['leo', 'The table', false]]); // what counts as an answer, and nothing around it
  assert.deepEqual(await pages(), before);
  // More that I say about it leaves the time I named as it is.
  const more = (await f.goal({ messageId: goal.id, text: 'And who has a lamp?' }, 'chat-trip')).message;
  assert.deepEqual([more.assist.asked, more.assist.deadline, f.live(goal.id).assist.ended], [['ava', 'leo', 'sora'], until, 'continued']);
  const remind = () => dots.write('chat-trip', { text: 'Asking for Mia: @ava @sora what are you bringing?', replyToId: ask.id, mentions: ['ava', 'sora'] });
  assert.deepEqual([(await remind()).status, (await remind()).status], [201, 409]);
  await dots.news();
  await f.say('ava', 'chat-trip', { text: 'Stickers' });
  const [answer] = await dots.news();
  assert.deepEqual([answer.delivery, answer.goal.id, answer.goal.missing, heard(answer.goal)], ['mentioned', more.id, ['sora'], [['leo', 'The table', false], ['ava', 'Stickers', false]]]);
  // Whom the list asks is whom I asked, unless it says otherwise; I have it first.
  const made = await dots('/conversations/chat-trip/outcomes', 'POST', { text: 'Saturday\nLeo: table\nAva: stickers\nSora: not said yet', sourceId: ask.id });
  assert.deepEqual([made.status, made.outcome.required, made.outcome.heldFor, f.live(more.id).assist.ended], [202, ['mia', 'ava', 'leo', 'sora'], 'mia', 'proposed']);
  // What it asks me alone meanwhile, and my answer, leave my time as it is too.
  const again = await f.say('mia', 'chat-trip', { text: 'And who drives?' }), { message: other } = await trip({ messageId: again.id, until });
  const { message: note } = await dots.write('chat-trip', { text: 'May I say that you cannot?', replyToId: other.id, answers: ['Yes', 'Leave it out'] });
  const { message: said } = await trip({ messageId: note.id, text: 'Yes' });
  assert.deepEqual([f.live(other.id).assist.ended, said.assist.asked, said.assist.deadline], ['continued', ['ava', 'leo', 'sora'], until]);
  // Named in it, it is for these alone; without a time it has a day.
  const named = await f.say('mia', 'chat-trip', { text: '@leo when do we leave?', mentions: ['leo'] }), { assist } = (await trip({ messageId: named.id })).message;
  assert.deepEqual([assist.asked, Math.round((Date.parse(assist.deadline) - Date.now()) / 36e5)], [['leo'], 24]);
});

test('a line of mine that asks nothing only belongs to my wish: it goes alone, and the agent may ask everybody, as for a goal without a message', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), { id } = await f.say('mia', 'chat-trip', { text: 'I will be late on Saturday' });
  for (const who of ['leo', 'ava']) await f.say(who, 'chat-trip', { text: 'It is snowing here' });
  assert.equal((await f.mia(`/conversations/chat-trip/along?agent=mia%2Fdots&message=${id}`)).question, undefined);
  assert.equal((await f.goal({ messageId: id }, 'chat-trip')).status, 400, 'by itself it says nothing of what I want');
  const { message: goal } = await f.goal({ messageId: id, text: 'Ask who can keep us a table' }, 'chat-trip'), [{ message, request }] = (await dots.news()).filter((e) => e.delivery === 'assist');
  assert.equal((await f.goal({ messageId: id, text: 'Ask who can keep us a table' }, 'chat-trip')).message.id, goal.id, 'given twice it is one');
  assert.deepEqual([goal.assist.about, goal.assist.targetId, message.assist, message.mayAsk, message.answered, request.content.text, request.fromOwner], [id, undefined, { kind: 'goal', agentUid: 'mia/dots' }, true, undefined, 'I will be late on Saturday', true]);
  assert.ok(!JSON.stringify(await dots('/conversations/chat-trip/messages')).includes('snowing'));
  const { message: asks } = await dots.write('chat-trip', { text: 'Asking for Mia, who will be late: who can keep us a table?', goalId: goal.id });
  assert.deepEqual([f.live(goal.id).assist.targetId, f.live(goal.id).assist.asked], [asks.id, ['ava', 'leo', 'sora']]);
  // For me alone it is about that line, and asks nobody.
  const { message: alone } = await f.goal({ messageId: id, text: 'Find me an excuse', alone: true }, 'chat-trip');
  assert.deepEqual([alone.assist.targetId, (await dots.news()).at(-1).message.mayAsk], [id, undefined]);
});

test('of my own question there goes with my tap what each has written since; later nothing typed goes by itself, and my card says of whom my agent has not seen a line, until I give it that', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', until = new Date(Date.now() + 5 * 36e5).toISOString(), say = (who, text, more) => (who === 'sora' ? f.store.requestUser.run('sora', () => f.store.sendMessage(chat, { text, ...more })) : f.say(who, chat, { text, ...more })), soras = () => { const { sync: _sync, ...v } = f.store.snapshot('sora'); return JSON.stringify(v); };
  const reads = async () => ((await dots(`/conversations/${chat}/messages`)).messages ?? []).filter((m) => m.sender.uid !== 'mia' && !m.negotiationId && m.sentAt >= ask.createdAt).map((m) => m.content.text), duty = async () => (await dots('/sync?duty=test')).waiting.map((w) => w.delivery);
  const ask = await say('mia', 'Who brings what on Saturday?'), page = async () => (await f.view('mia')).conversations.find((c) => c.id === chat).myQuestion;
  await say('leo', 'The table');
  for (const text of ['Candles', 'thirty of them', 'and change', 'It is snowing here']) await say('ava', text);
  const { along } = await page();
  assert.equal(along.length, 4);
  await say('sora', 'The cabin has a sauna'); // while my finger was on its way
  const { message: goal } = await f.goal({ messageId: ask.id, until, asksAt: null, along }, chat), waits = async () => ({ lines: (await f.view('mia')).messages.find((m) => m.id === goal.id).assist.unseen ?? [] }), card = async () => { const { messages } = await f.view('mia'), { answeredAt, unseen, confided } = messages.find((m) => m.id === goal.id).assist; return [Object.keys(answeredAt), unseen?.map((id) => messages.find((m) => m.id === id).text), confided]; };
  assert.deepEqual([await reads(), await card(), await duty()], [['The table', 'Candles', 'thirty of them', 'and change'], [['ava', 'leo'], undefined, undefined], []], 'exactly what the box said');
  // Sora says more; one line is for me alone, one says nothing, one is for Leo.
  for (const [text, more] of [['I lost my job, do not tell anyone'], ['good night'], ['@leo are you driving?', { mentions: ['leo'] }], ['Mulled wine']]) await say('sora', text, more);
  const before = soras();
  assert.deepEqual([(await f.ava(`/messages/${goal.id}/show`, 'POST', await waits())).status, (await f.mia(`/messages/${goal.id}/show`, 'POST')).status], [404, 400], 'it is my goal, and I say which lines');
  assert.equal((await f.mia(`/messages/${goal.id}/show`, 'POST', { lines: along })).status, 200);
  assert.deepEqual(await card(), [['ava', 'leo'], ['Mulled wine'], undefined], 'nothing that my card had not said, and my card says just what the tap gives');
  const lines = await waits();
  for (let i = 0; i < 2; i += 1) assert.equal((await f.mia(`/messages/${goal.id}/show`, 'POST', lines)).status, 200);
  assert.deepEqual([await reads(), await card(), await duty()], [['The table', 'Candles', 'thirty of them', 'and change', 'Mulled wine'], [['ava', 'leo', 'sora'], undefined, undefined], ['mentioned']], 'it is called once everybody has something there');
  assert.equal(soras(), before, 'nobody else hears of it');
  // A list I want otherwise is made of the same lines.
  await dots.news();
  const { outcome: list } = await dots(`/conversations/${chat}/outcomes`, 'POST', { text: 'Saturday\nLeo: the table\nAva: candles\nSora: mulled wine', sourceId: ask.id });
  await f.mia(`/conversations/${chat}/outcomes/${list.id}`, 'PATCH', { action: 'decline', text: 'I bring the table', agentUid: 'mia/dots' });
  assert.deepEqual((await dots.news()).at(-1).message.answered.map((m) => m.content.text), ['The table', 'Candles', 'thirty of them', 'and change', 'Mulled wine']);
  // Who has only confided something is not called silent either: my card has its own sentence for that.
  const next = await say('mia', 'And who has a lamp?'), other = (await f.goal({ messageId: next.id, until, asksAt: null }, chat)).message;
  const told = await say('ava', 'I am ill, please keep it to yourself'), of = async () => { const { unseen, confided, answeredAt } = (await f.view('mia')).messages.find((m) => m.id === other.id).assist; return [unseen, confided, answeredAt]; };
  await say('leo', 'good morning all');
  assert.deepEqual(await of(), [undefined, ['ava'], {}]);
  // Once held back it stays so, also when it is edited to harmless words.
  await f.ava(`/messages/${told.id}`, 'PATCH', { text: 'The big lamp' });
  assert.deepEqual([await of(), (await reads()).includes('The big lamp')], [[undefined, ['ava'], {}], false]);
});

test('a line taken back in the moment before my tap brings no other along: with my question goes just what the box had, and with 给它看 just what the card had', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', until = new Date(Date.now() + 5 * 36e5).toISOString();
  const reads = async () => ((await dots(`/conversations/${chat}/messages`)).messages ?? []).filter((m) => ['ava', 'leo'].includes(m.sender.uid) && m.sentAt >= ask.createdAt).map((m) => m.content.text);
  const four = async (who, words) => { const sent = []; for (const text of words) sent.push(await f.say(who, chat, { text })); return sent; }, ask = await f.say('mia', chat, { text: 'Who brings what on Saturday?' });
  const [first] = await four('ava', ['Candles', 'thirty of them', 'and change', 'and my flute']), { along } = (await f.view('mia')).conversations.find((c) => c.id === chat).myQuestion;
  await f.ava(`/messages/${first.id}`, 'DELETE');
  const { message: goal } = await f.goal({ messageId: ask.id, until, asksAt: null, along }, chat);
  assert.deepEqual(await reads(), ['thirty of them', 'and change']);
  const [, second] = await four('leo', ['The table', 'I bring the lamp', 'and two chairs', 'and my dog']), { unseen: lines } = (await f.view('mia')).messages.find((m) => m.id === goal.id).assist;
  await f.leo(`/messages/${second.id}`, 'DELETE');
  await f.mia(`/messages/${goal.id}/show`, 'POST', { lines });
  assert.deepEqual(await reads(), ['thirty of them', 'and change', 'and my flute', 'The table', 'and two chairs']); // the flute stood on the card too
  assert.equal((await f.goal({ messageId: ask.id, text: 'And the cart?', along: 'all' }, chat)).status, 400);
  // Where the box said nothing of any, none goes.
  await f.say('ava', chat, { text: 'I bring a drum as well', replyToId: ask.id });
  const { message: bare } = await f.goal({ messageId: ask.id, text: 'And the cart?', along: [] }, chat);
  assert.deepEqual(Object.keys(f.live(bare.id).assist.shown).length, Object.keys(f.live(goal.id).assist.shown).length);
});

test('a photo by itself no agent opens: it is neither given nor counted, nobody calls its sender silent or reminds them, and with words beside it the words go', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', photo = { attachments: [{ name: 'a.png', type: 'image/png', size: 68, url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }] };
  const ask = await f.say('mia', chat, { text: 'Who brings what on Saturday?' }), page = async () => (await f.view('mia')).conversations.find((c) => c.id === chat).myQuestion;
  await f.say('ava', chat, { text: '', ...photo });
  const { along, missing, silent } = await page();
  assert.deepEqual([along, missing.includes('ava'), silent.includes('ava')], [[], false, false]);
  const { message: goal } = await f.goal({ messageId: ask.id, until: new Date(Date.now() + 5 * 36e5).toISOString() }, chat), card = async () => { const { messages } = await f.view('mia'), { unseen, wrote } = messages.find((m) => m.id === goal.id).assist; return [unseen?.map((id) => messages.find((m) => m.id === id).text), wrote]; };
  assert.deepEqual(await card(), [undefined, ['ava']]);
  await f.store.remind(f.live(goal.id));
  assert.deepEqual(f.store.state.messages.findLast((m) => m.reminds).mentions.toSorted(), ['leo', 'sora']);
  await f.say('ava', chat, { text: 'Three lamps like these' });
  assert.deepEqual(await card(), [['Three lamps like these'], undefined]);
  await f.give(goal);
  assert.deepEqual([await card(), (await dots(`/conversations/${chat}/messages`)).messages.filter((m) => m.sender.uid === 'ava').map((m) => m.content.text)], [[undefined, undefined], ['Three lamps like these']]);
});

test('what I answer to a question of my own agent reaches it, also while the friend it has asked has not answered', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), inbox = async () => (await dots.tool('check_inbox')).waiting.map((e) => e.message.content?.text);
  const hers = await f.say('ava', 'chat-mia', { text: 'The stickers are done, shall I show you on Saturday?' }), { message: goal } = await f.goal({ text: 'Find a time, something came up on Saturday', messageId: hers.id });
  assert.deepEqual(await inbox(), [goal.text]);
  await dots.write('chat-mia', { text: 'Asking for Mia: the stickers on Sunday?', replyToId: hers.id, mentions: ['ava'] });
  const { message: asks } = await dots.write('chat-mia', { text: 'Ava may ask about Saturday. Shall I say that something came up?', replyToId: goal.id, private: true });
  assert.deepEqual(await inbox(), []);
  await f.goal({ text: 'No, tell them I have to work', messageId: asks.id });
  assert.deepEqual([await inbox(), await inbox()], [['No, tell them I have to work'], []]); // once: it has read it, and goes on waiting for her
  await f.say('ava', 'chat-mia', { text: 'Sunday is fine' });
  assert.deepEqual(await inbox(), ['Sunday is fine']);
});

test('at my time my agent is asked for what there is; an answer that comes later still goes into its list, which waits while it asks once more', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), trip = f.store.state.conversations.find((c) => c.id === 'chat-trip'), soon = () => new Date(Date.now() + 36e5).toISOString();
  const duty = async () => (await dots('/sync?duty=test')).waiting.map((w) => [w.messageId, w.delivery]);
  const timeIsUp = async (id) => { f.live(id).assist.deadline = new Date(Date.now() - 1000).toISOString(); await f.store.expireNegotiations(); };
  const list = (text) => dots('/conversations/chat-trip/outcomes', 'POST', { text, sourceId: ask.id });
  const ask = await f.say('mia', 'chat-trip', { text: 'Who brings what on Saturday?' }), goal = (await f.goal({ messageId: ask.id, until: soon(), asksAt: null }, 'chat-trip')).message;
  await dots.news();
  // What it writes me alone ends nothing here, and what it asks me I answer without the goal ending.
  await dots.write('chat-trip', { text: 'May I say what it costs?', replyToId: goal.id });
  assert.equal(f.live(goal.id).assist.ended, undefined);
  await f.say('leo', 'chat-trip', { text: 'The table', replyToId: ask.id });
  await f.give(goal);
  await dots.news();
  await dots('/inbox', 'POST', { done: (await dots('/sync')).nextCursor });
  assert.deepEqual(await duty(), []);
  await timeIsUp(goal.id);
  const [over] = await dots.news();
  assert.deepEqual([over.type, over.delivery, over.message.assist.ended, over.message.missing, over.request.id], ['message.updated', 'assist', 'expired', ['ava', 'sora'], ask.id]);
  // Nobody is left to be asked, so it cannot look up who is there: whoever wrote nothing has their name with the goal.
  assert.deepEqual([over.message.names, (await dots('/conversations/chat-trip/participants')).status], [{ ava: 'Ava', leo: 'Leo', sora: 'Sora' }, 403]);
  assert.deepEqual(await duty(), [[goal.id, 'assist']]);
  assert.equal((await f.view('mia')).messages.at(-1).expired, goal.id);
  assert.equal((await dots.write('chat-trip', { text: 'Ava, Sora?', replyToId: ask.id })).status, 403);
  const first = await list('Saturday\nLeo: table\nAva: not said yet\nSora: not said yet');
  assert.deepEqual([first.status, f.live(goal.id).assist.ended, await duty()], [202, 'proposed', []]);
  await dots.news();
  await f.say('ava', 'chat-trip', { text: 'Stickers', replyToId: ask.id });
  await f.give(goal);
  const [late] = await dots.news();
  assert.deepEqual([late.delivery, late.goal.id, late.goal.missing], ['mentioned', goal.id, ['sora']]);
  const second = await list('Saturday\nLeo: table\nAva: stickers\nSora: not said yet');
  assert.deepEqual([second.status, trip.outcomes.filter((o) => o.sourceId === ask.id).map((o) => o.id)], [202, [second.outcome.id]]);
  // Asked once more: one goal, the new one, with the list so far. At its time the list is told as it stands.
  const again = (await f.goal({ messageId: ask.id, until: soon(), asksAt: null }, 'chat-trip')).message, next = (await dots.news()).find((e) => e.message?.id === again.id);
  assert.deepEqual([f.live(goal.id).assist.ended, again.assist.outcomeId, next.message.list, next.message.missing], ['continued', second.outcome.id, 'Saturday\nLeo: table\nAva: stickers\nSora: not said yet', ['sora']]);
  await timeIsUp(again.id);
  const mine = (await f.view('mia')).conversations.find((c) => c.id === 'chat-trip'), told = mine.outcomes.find((o) => o.id === second.outcome.id);
  assert.deepEqual([f.live(again.id).assist.ended, Boolean(told.toldAt), told.heldFor, mine.news], ['proposed', true, 'mia', told.id]);
  assert.deepEqual((await f.view('ava')).conversations.find((c) => c.id === 'chat-trip').outcomes.filter((o) => o.sourceId === ask.id), []);
  // I send it while my agent is asking: that ends it, and what comes then is talk again.
  const last = (await f.goal({ messageId: ask.id, until: soon(), asksAt: null }, 'chat-trip')).message;
  assert.equal((await f.mia(`/conversations/chat-trip/outcomes/${told.id}`, 'PATCH', { action: 'confirm' })).status, 200);
  assert.equal(f.live(last.id).assist.ended, 'proposed');
  await dots.news();
  await f.say('leo', 'chat-trip', { text: 'And a lamp', replyToId: ask.id });
  assert.deepEqual((await dots.news()).filter((e) => e.message), []);
  // Where nobody has answered there is nothing to bring, so nobody is woken for it.
  const quiet = await f.say('mia', 'chat-trip', { text: 'What time do we leave?' }), none = (await f.goal({ messageId: quiet.id, until: soon(), asksAt: null }, 'chat-trip')).message;
  await dots.news();
  await timeIsUp(none.id);
  assert.deepEqual([(await dots.news()).some((e) => e.delivery !== 'context'), await duty(), f.live(none.id).assist.ended], [false, [], 'expired']);
});

test('my own question waits for the hour I was told: whoever has written nothing by then is reminded once in my words, and my agent hears only that they were; what I add it asks at once', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), hours = (n) => new Date(Date.now() + n * 36e5).toISOString(), { state } = f.store, trip = state.conversations.find((c) => c.id === 'chat-trip');
  const duty = async () => (await dots('/sync?duty=test')).waiting.map((w) => w.messageId), asks = async () => (await dots.news()).filter((e) => e.delivery !== 'context');
  const ask = (text, mentions = []) => f.say('mia', 'chat-trip', { text, mentions }), given = async (q, body) => (await f.goal({ messageId: q.id, until: hours(6), ...body }, 'chat-trip'));
  const write = (q, text = 'Asking for Mia: @leo @ava @sora, and a cable?', mentions = ['leo', 'ava', 'sora']) => dots.write('chat-trip', { text, replyToId: q.id, mentions });
  const hourComes = async (id) => { f.live(id).assist.asksAt = hours(-1); await f.store.expireNegotiations(); }, reminders = () => state.messages.filter((m) => m.reminds).map((m) => [m.senderId, m.text, m.mentions, m.goalId]);
  const sora = (body) => f.store.requestUser.run('sora', () => f.store.sendMessage('chat-trip', body)), q = await ask('Who brings what on Saturday?');
  for (const wrong of [hours(7), 'later', 5]) assert.equal((await given(q, { asksAt: wrong })).status, 400, String(wrong));
  const goal = (await given(q, { asksAt: hours(3) })).message;
  await f.say('leo', 'chat-trip', { text: 'The table', replyToId: q.id });
  await f.give(goal);
  assert.deepEqual([await asks(), await duty()], [[], []]);
  // It says nothing on it itself, now or later, and takes it to nobody's agent.
  const early = await write(q);
  assert.deepEqual([early.status, /reminded in their words, without you/.test(early.error)], [409, true]);
  await assert.rejects(f.store.agentRequestTalk(state.agents.find((a) => a.uid === 'mia/dots'), trip, { people: ['leo'], messageId: q.id }), (e) => e.status === 409 && /without you/.test(e.message));
  await f.store.expireNegotiations(); // the hour has not come
  // Sora has written since, and no answer: she is still missing, and is left alone. So is what somebody says to another under my question.
  await sora({ text: 'What a day' });
  await sora({ text: '@leo the big one?', mentions: ['leo'], replyToId: q.id });
  assert.deepEqual([await asks(), await duty(), reminders()], [[], [], []]);
  await hourComes(goal.id);
  assert.deepEqual(reminders(), [['mia/dots', 'Asking for Mia: @ava, who brings what on Saturday?', ['ava'], goal.id]]);
  // Nothing tells my agent whom it named, or that somebody else has written: only when it went out, and who is missing.
  const sent = state.messages.findLast((m) => m.reminds), looks = JSON.stringify([await dots.news(), await dots('/conversations/chat-trip/messages'), await dots.tool('check_inbox')]), seen = (await dots('/conversations/chat-trip/messages')).messages.find((m) => m.id === goal.id);
  assert.deepEqual([looks.includes(sent.id), /What a day|the big one/.test(looks), looks.includes('@ava'), seen.assist.calledAt, await duty(), (await write(q)).status], [false, false, false, f.live(goal.id).assist.calledAt, [], 409]);
  // Hers comes in under that line; once all have answered my agent is called, with the last of it.
  await f.say('ava', 'chat-trip', { text: 'I bring stickers' });
  assert.deepEqual(await asks(), []);
  await sora({ text: 'Candles', replyToId: q.id });
  assert.deepEqual(await asks(), []);
  await f.give(goal);
  assert.deepEqual((await asks()).map((e) => [e.delivery, e.message.content.text, e.goal.missing, e.goal.answered.map((m) => m.content.text)]), [['mentioned', 'Candles', [], ['The table', 'I bring stickers', 'Candles']]]);
  await f.store.expireNegotiations();
  assert.equal(reminders().length, 1);
  // Where all were quicker nobody is reminded. A day or an hour counts as it is typed, a laugh does not.
  const quick = await ask('@ava @leo when do we leave?', ['ava', 'leo']), all = (await given(quick, { asksAt: hours(3) })).message;
  for (const [who, text] of [['ava', 'At eight'], ['leo', 'haha']]) await f.say(who, 'chat-trip', { text, replyToId: null });
  await f.give(all);
  assert.deepEqual(await asks(), []);
  await f.say('leo', 'chat-trip', { text: 'At eight then', replyToId: null });
  await f.give(all);
  assert.deepEqual((await asks()).map((e) => [e.delivery, e.goal.id, e.goal.missing]), [['mentioned', all.id, []]]);
  await hourComes(all.id);
  assert.deepEqual([await asks(), reminders().length], [[], 1]);
  // What I add it asks at once, and the reminder comes at the hour, an hour after that at the earliest.
  const lamp = await ask('Who has a lamp?'), more = (await given(lamp, { asksAt: hours(3), text: 'And a cable?' })).message;
  assert.deepEqual([(await asks()).map((e) => e.message.id), (await duty()).includes(more.id)], [[more.id], true]);
  const first = await write(lamp);
  assert.deepEqual([first.status, (await write(lamp)).status], [201, 409]);
  await hourComes(more.id);
  assert.deepEqual([await asks(), reminders().length], [[], 1]);
  f.live(first.message.id).createdAt = f.live(more.id).createdAt = hours(-2);
  await hourComes(more.id);
  assert.deepEqual([await asks(), reminders().at(-1), (await write(lamp)).status], [[], ['mia/dots', 'Asking for Mia: @ava @leo @sora, who has a lamp?', ['ava', 'leo', 'sora'], more.id], 409]);
  // The hour has come already: at once.
  const now = (await given(await ask('Who sings?'))).message;
  assert.deepEqual([reminders().length, reminders().at(-1)[3], Boolean(f.live(now.id).assist.calledAt)], [3, now.id, true]);
  // A stand-in, or an agent the page's Claude plays, has a clock of its own, and is reminded of nothing by the server.
  f.store.played = true;
  assert.equal((await given(await ask('Who plays?'), { asksAt: hours(3) })).message.assist.asksAt, undefined);
  // But nobody, where I want nobody reminded; also after I add something.
  const quiet = (await given(await ask('Who dances?'), { asksAt: hours(3), reminds: false })).message;
  assert.deepEqual([quiet.assist.asksAt, (await f.goal({ messageId: quiet.id, text: 'Ava does' }, 'chat-trip')).message.assist.asksAt], [null, null]);
  assert.equal((await given(await ask('Who cooks?'), { reminds: 'no' })).status, 400);
  f.store.played = false;
  await asks();
  // Where my time comes first nobody is reminded; what I say to it later leaves that as it is, and is asked at once.
  const late = await ask('Who drives?'), never = (await given(late, { asksAt: null })).message, told = (await f.goal({ messageId: never.id, text: 'Leo has a car' }, 'chat-trip')).message;
  assert.deepEqual([never.assist.asksAt, told.assist.asksAt, (await asks()).map((e) => e.message.id), (await write(late)).status, reminders().length], [null, null, [told.id], 201, 3]);
});

test('at the hour I was told whoever keeps my agent away is left to me, and everybody else who is missing is reminded', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), hours = (n) => new Date(Date.now() + n * 36e5).toISOString();
  const q = await f.say('mia', 'chat-trip', { text: 'Who brings what on Saturday?' }), goal = (await f.goal({ messageId: q.id, until: hours(6), asksAt: hours(3) }, 'chat-trip')).message;
  await meet(f.store, 'mia/dots', 'chat-mia');
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  f.live(goal.id).assist.asksAt = hours(-1);
  await f.store.expireNegotiations();
  assert.deepEqual([(await dots.news()).at(-1).message.missing, f.store.state.messages.at(-1).text], [['leo', 'sora'], 'Asking for Mia: @leo @sora, who brings what on Saturday?']);
  // Nor is she among those it asks for a goal without a message.
  const { message: loose } = await f.goal({ text: 'Who has a lamp?' }, 'chat-trip');
  assert.equal((await dots.write('chat-trip', { text: 'Asking for Mia: who has a lamp?', goalId: loose.id })).status, 201);
  assert.deepEqual(f.live(loose.id).assist.asked, ['leo', 'sora']);
  // Nor does the list it brings ask her.
  const { outcome } = await dots('/conversations/chat-trip/outcomes', 'POST', { text: 'Saturday\nLeo: not said yet\nSora: not said yet', sourceId: q.id });
  assert.deepEqual(outcome.required, ['mia', 'leo', 'sora']);
});

test('of a card whose message is gone my agent may ask whoever is still there and does not keep it away, and has their names', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = '/conversations/chat-trip', { id: sourceId } = await f.say('leo', 'chat-trip', { text: 'When do we go?' });
  const { outcome: card } = await f.leo(`${chat}/outcomes`, 'POST', { text: 'We go on Saturday at nine', sourceId, people: ['mia', 'ava', 'sora'] });
  await f.leo(`/messages/${sourceId}`, 'DELETE');
  assert.equal((await f.mia(`${chat}/outcomes/${card.id}`, 'PATCH', { action: 'decline', text: 'Rather on Sunday', goesTo: 'mia/dots' })).status, 200);
  assert.deepEqual((await dots.news()).at(-1).message.names, { leo: 'Leo', ava: 'Ava', sora: 'Sora' });
  await f.ava('/blocks', 'POST', { uid: 'mia/dots' });
  await f.store.requestUser.run('sora', () => f.store.leaveConversation('chat-trip'));
  const [event] = (await dots('/sync?cursor=u0')).events.filter((e) => e.message?.assist?.among);
  assert.deepEqual([event.message.assist.among, event.message.names], [['leo'], { leo: 'Leo' }]);
});

test('a goal without a message: my agent asks everybody here once, whoever says nothing is reminded once, and it brings me what they said', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), hours = (n) => new Date(Date.now() + n * 36e5).toISOString(), chat = 'chat-trip';
  const asks = async () => (await dots.news()).filter((e) => e.delivery !== 'context'), duty = async () => (await dots('/sync?duty=test')).waiting.map((w) => w.messageId);
  const give = async (body, where = chat) => (await f.goal({ until: hours(6), asksAt: hours(3), ...body }, where)).message, live = (goal) => f.live(goal.id).assist;
  const goal = await give({ text: 'I am off to bed, ask who brings what on Saturday' }), [call] = await asks();
  assert.deepEqual([call.message.id, call.message.mayAsk, goal.assist.asked, await duty()], [goal.id, true, undefined, [goal.id]]);
  const { status, message: asked } = await dots.write(chat, { text: 'Asking for Mia: who brings what on Saturday?', goalId: goal.id });
  assert.deepEqual([status, live(goal).targetId, live(goal).asked.toSorted(), await duty()], [201, asked.id, ['ava', 'leo', 'sora'], []]);
  // Whose goal it is only she reads; the others have a message of her agent.
  const goalOf = async (who) => (await f.view(who)).messages.find((m) => m.id === asked.id).goalId;
  assert.deepEqual([await goalOf('mia'), await goalOf('ava')], [goal.id, undefined]);
  // Once, whatever it calls it.
  for (const more of [{ goalId: goal.id }, { replyToId: asked.id }, {}]) assert.ok([403, 409].includes((await dots.write(chat, { text: 'And?', ...more })).status), JSON.stringify(more));
  await f.say('leo', chat, { text: 'The table' });
  assert.deepEqual((await asks()).map((e) => [e.delivery, e.goal.id, e.goal.missing.sort()]), [['mentioned', goal.id, ['ava', 'sora']]]);
  // The hour: whoever has written nothing since is asked once more, in the same words, and it hears no more than that this was done.
  f.live(asked.id).createdAt = f.live(goal.id).createdAt = hours(-2);
  live(goal).asksAt = hours(-1);
  await f.store.expireNegotiations();
  const again = f.store.state.messages.at(-1);
  assert.deepEqual([await asks(), again.text, again.replyToId, again.mentions.toSorted(), (await duty()).includes(goal.id)], [[], 'Asking for Mia: @ava @sora, who brings what on Saturday?', asked.id, ['ava', 'sora'], false]);
  // A voice message answers as well as a line does, as a reply: no agent hears one, so it does not go by itself.
  await f.say('ava', chat, { text: 'Stickers' });
  await f.store.requestUser.run('sora', () => f.store.sendMessage(chat, { text: '', replyToId: asked.id, attachments: [{ name: 'Voice note 0:03.webm', url: `data:audio/webm;base64,${Buffer.from('1a45dfa3', 'hex').toString('base64')}` }] }));
  assert.deepEqual((await asks()).map((e) => [e.message.sender.uid, e.goal.missing]), [['ava', []], ['sora', []]]);
  const { outcome } = await dots(`/conversations/${chat}/outcomes`, 'POST', { text: 'Saturday\nLeo: table\nAva: stickers\nSora: lamp', sourceId: asked.id });
  assert.deepEqual([outcome.heldFor, outcome.required.sort(), live(goal).ended], ['mia', ['ava', 'leo', 'mia', 'sora'], 'proposed']);
});

test('a goal without a message, a time to find: my agent goes on with each answer, one line at a time, and the card waits for whom it asked last', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', live = (goal) => f.live(goal.id).assist;
  const { message: goal } = await f.goal({ text: 'Find a time to try out the tent', until: new Date(Date.now() + 6 * 36e5).toISOString() }, chat);
  const write = async (text, more = { goalId: goal.id }) => (await dots.write(chat, { text, ...more })).status, missing = async () => silentSince((await f.view('mia')).messages.filter((m) => m.conversationId === chat && !m.privateTo && !m.system), live(goal).targetId, live(goal).asked).sort(); // as my card counts them
  assert.deepEqual([await write('Asking for Mia: Thursday at three, does that suit you?'), await write('And Friday?')], [201, 409]);
  const no = await f.say('leo', chat, { text: 'Thursday is no good. Friday?' });
  assert.deepEqual(await missing(), ['ava', 'sora']);
  // To all of them again, and then it waits for all of them; one line for each answer.
  assert.deepEqual([await write('Friday at three then, @leo @ava @sora?', { goalId: goal.id, mentions: ['leo', 'ava', 'sora'] }), await missing(), await write('Well?')], [201, ['ava', 'leo', 'sora'], 409]);
  await f.say('leo', chat, { text: 'Where do we meet?' }); // no answer, and yet a word it may go on from
  assert.deepEqual([await missing(), await write('By the lake. Does it suit you, @leo?', { goalId: goal.id, mentions: ['leo'] }), await missing(), await write('Well?')], [['ava', 'leo', 'sora'], 201, ['ava', 'leo', 'sora'], 409]);
  await f.say('leo', chat, { text: 'Works for me' });
  // What it answers one of them under their own line is for this goal too: nothing more before they write again.
  const half = await f.say('ava', chat, { text: 'Half past three?' });
  assert.deepEqual([await write('Half past three it would be. @leo, too late for you?', { replyToId: half.id, mentions: ['leo'] }), await missing(), await write('Anybody?')], [201, ['leo', 'sora'], 409]);
  assert.equal((await f.view('mia')).messages.filter((m) => m.senderId === 'mia/dots' && m.goalId === goal.id).length, 4);
  await f.say('leo', chat, { text: 'No, that is fine' });
  await f.store.requestUser.run('sora', () => f.store.sendMessage(chat, { text: 'Fine' }));
  assert.deepEqual([await missing(), live(goal).ended, no.id === half.id], [[], undefined, false]);
  const { outcome } = await dots(`/conversations/${chat}/outcomes`, 'POST', { text: 'Friday 15:30, trying out the tent', sourceId: live(goal).targetId });
  assert.deepEqual([outcome.heldFor, outcome.required.sort(), live(goal).ended], ['mia', ['ava', 'leo', 'mia', 'sora'], 'proposed']);
});

test('a goal without a message: with two of them it says for which it asks; what waits for me first asks nobody yet; one for me alone never does', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), chat = 'chat-trip', live = (goal) => f.live(goal.id).assist;
  const give = async (body, where = chat) => (await f.goal(body, where)).message, ask = (text, more, where = chat) => dots.write(where, { text, ...more });
  const alone = await give({ text: 'Catch me up', alone: true });
  assert.deepEqual([(await ask('Who drives?')).status, (await ask('Who drives?', { goalId: alone.id })).status], [403, 400]);
  const drive = await give({ text: 'Find somebody who drives' }), lamp = await give({ text: 'Who has a lamp?' });
  const which = await ask('Who drives?');
  assert.deepEqual([which.status, which.error.includes(drive.id) && which.error.includes(lamp.id)], [400, true]);
  // Leo alone is asked where only he is named; until I have read what bears my number, nobody is, and it does not ask again.
  assert.deepEqual([(await ask('Asking for Mia: @leo, do you drive?', { mentions: ['leo'], goalId: drive.id })).status, live(drive).asked, live(lamp).asked], [201, ['leo'], undefined]);
  const held = await ask('Asking for Mia: a lamp? Call 912 345 678', { goalId: lamp.id });
  assert.deepEqual([held.held, live(lamp).asked, (await dots('/sync?duty=test')).waiting.map((w) => w.messageId)], [true, undefined, [alone.id]]);
  await f.mia(`/messages/${held.message.id}/held`, 'POST', { action: 'send' });
  const sent = f.store.state.messages.at(-1);
  assert.deepEqual([sent.text, live(lamp).targetId, live(lamp).asked.length, Date.parse(live(lamp).deadline) > Date.now()], ['Asking for Mia: a lamp? Call 912 345 678', sent.id, 3, true]);
  // What I tell it meanwhile it asks the same people; and where the chat of two holds the answer, it brings that without asking.
  const more = await give({ messageId: lamp.id, text: 'A big one' });
  assert.deepEqual([live(lamp).ended, live(more).asked, live(more).targetId, (await ask('A big one, that is', { goalId: more.id })).status], ['continued', live(lamp).asked, sent.id, 201]);
  const film = await f.say('ava', 'chat-mia', { text: 'Friday at eight, the usual place' }), note = await give({ text: 'Write down what we agreed', messageId: film.id }, 'chat-mia');
  const { outcome } = await dots('/conversations/chat-mia/outcomes', 'POST', { text: 'Friday 20:00', sourceId: film.id });
  assert.deepEqual([outcome.heldFor, live(note).ended, live(note).outcomeId], ['mia', 'proposed', outcome.id]);
});

// Leo's agent asks on a goal of his; `talks` is what stands about it in the chat, for the server and in somebody's view.
async function asks(t, settings, { chat = 'chat-studio', talked = true } = {}) {
  const f = await fixture(t), dots = await f.agent('mia/dots'), muse = await f.agent('leo/muse'), c = f.store.state.conversations.find((v) => v.id === chat);
  if (talked) f.store.haveTalked = () => true; // the first talk with someone is by hand (tests/told.test.js)
  for (const [uid, agentTalks] of Object.entries(settings)) await f[uid]('/settings', 'PATCH', { agentTalks });
  const ask = async (text, more = { mentions: ['mia'] }) => {
    const { message: goal } = await f.leo(`/conversations/${chat}/goals`, 'POST', { agentUid: 'leo/muse', text: `Ask Mia: ${text}` });
    return muse.write(chat, { text, goalId: goal.id, ...more });
  };
  return { f, dots, muse, c, ask, talks: () => (c.negotiations ?? []), sees: async (who) => (await f.view(who)).conversations.find((v) => v.id === chat).negotiations, later: (minutes) => f.store.expireNegotiations(Date.now() + minutes * 6e4) };
}
const QUESTION = 'Asking for Leo: Mia, can you come earlier on Friday?';

test('what a friend\'s agent asks me by name mine takes up at once, or after ten minutes, if I chose so; else I read the question and nothing more', async (t) => {
  const none = await asks(t, { mia: 'ask' });
  assert.equal((await none.ask(QUESTION)).status, 201);
  await none.later(12);
  assert.deepEqual([none.talks(), (await none.dots('/sync?duty=x')).waiting], [[], []]);

  const now = await asks(t, { mia: 'now', leo: 'ask' }), { message } = await now.ask(QUESTION), [talk] = now.talks();
  assert.deepEqual([talk.status, talk.topicId, talk.parties, talk.startedBy, talk.askedBy, talk.approvedBy], ['open', message.id, ['leo/muse', 'mia/dots'], 'leo', 'leo/muse', ['leo', 'mia']]);
  assert.deepEqual((await now.dots('/sync?duty=x')).waiting.map((w) => w.negotiationId), [talk.id]);

  const soon = await asks(t, { mia: '10m' });
  await soon.muse.news();
  const { message: asked } = await soon.ask(QUESTION), [waits] = soon.talks(), minutes = (Date.parse(waits.approveAt.mia) - Date.now()) / 6e4;
  assert.deepEqual([waits.status, Math.round(minutes), (await soon.sees('mia')).map((n) => n.id)], ['pending', 10, [waits.id]]);
  // Leo and his agent asked in the chat, and wait for her there: they read nothing of her setting.
  assert.deepEqual([await soon.sees('leo'), (await soon.muse.news()).filter((e) => e.type === 'negotiation.changed')], [[], []]);
  assert.ok(!JSON.stringify([await soon.muse('/sync?duty=x'), await soon.muse.tool('check_inbox'), await soon.muse.tool('list_chats')]).includes(waits.id));
  assert.equal((await soon.muse(`/conversations/chat-studio/negotiations/${waits.id}`)).status, 404);
  await soon.later(9);
  assert.equal(waits.status, 'pending');
  await soon.later(11);
  assert.deepEqual([waits.status, waits.topicId, (await soon.sees('leo')).map((n) => n.id), (await soon.muse.news()).map((e) => e.type)], ['open', asked.id, [waits.id], ['negotiation.changed']]);
});

test('my agent takes up a question to me on its owner\'s word, in a chat of two without my name: no statement, no answer it gave me, nothing about a fourth in an hour', async (t) => {
  const { f, muse, c, ask, talks } = await asks(t, { mia: 'now' });
  // What Mia asks it herself it answers, and asks back: that is between the two of them.
  const hers = await f.say('mia', 'chat-studio', { text: 'when does it start?', replyToId: await f.line(muse, 'chat-studio', 'leo/muse') });
  assert.equal((await muse.write('chat-studio', { text: 'At ten. Does that suit you?', replyToId: hers.id, mentions: ['mia'] })).status, 201);
  await ask('Leo says thanks, Mia.');
  await ask('Asking for Leo: who brings the projector?', {}); // to everybody, not to her by name
  assert.deepEqual(talks(), []);
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday']) await ask(`Asking for Leo: Mia, can you come on ${day}?`);
  // Nor does another agent of his get in a fourth.
  await f.leo('/agents', 'POST', { action: 'create', name: 'spare' });
  const spare = await f.agent('leo/spare'), { message: wants } = await f.leo('/conversations/chat-studio/goals', 'POST', { agentUid: 'leo/spare', text: 'Ask Mia about Sunday' });
  assert.equal((await spare.write('chat-studio', { text: 'Asking for Leo: Mia, can you come on Sunday?', goalId: wants.id, mentions: ['mia'] })).status, 201);
  assert.deepEqual(talks().map((n) => f.live(n.topicId).text.match(/\w+day/)[0]), ['Monday', 'Tuesday', 'Wednesday']);
  // Two of us alone: it need not name me.
  const two = { id: 'chat-two', type: 'direct', title: '', memberIds: ['mia', 'leo'], unread: 0 };
  f.store.state.conversations.push(two);
  const { message: goal } = await f.leo('/conversations/chat-two/goals', 'POST', { agentUid: 'leo/muse', text: 'Ask her' });
  assert.equal((await muse.write('chat-two', { text: 'Asking for Leo: can you come earlier?', goalId: goal.id })).status, 201);
  assert.deepEqual(two.negotiations.map((n) => [n.status, n.parties]), [['open', ['leo/muse', 'mia/dots']]]);
  assert.equal(c.negotiations.length, 3);
});

test('without an agent of mine that can come, nothing is asked for and nothing promised', async (t) => {
  for (const mia of ['now', '10m']) {
    const w = await asks(t, { mia });
    for (const a of w.f.store.state.agents.filter((v) => v.ownerUid === 'mia')) Object.assign(a, { demo: false, hash: null });
    assert.equal((await w.ask(QUESTION)).status, 201);
    await w.later(12);
    assert.deepEqual([w.talks(), await w.sees('mia')], [[], []]);
  }
});

test('what waits its ten minutes is off once I answer in the chat, say no need, choose to answer myself, or keep that agent away; nobody hears of it', async (t) => {
  for (const [what, act] of [
    ['I answered', (w) => w.f.say('mia', 'chat-studio', { text: 'Yes, at four' })],
    ['no need', (w, [n]) => w.f.mia(`/conversations/chat-studio/negotiations/${n.id}`, 'PATCH', { action: 'decline' })],
    ['my setting', (w) => w.f.mia('/settings', 'PATCH', { agentTalks: 'ask' })],
    ['kept away', (w) => w.f.mia('/blocks', 'POST', { uid: 'leo/muse' })],
    ['the question is gone', (w, [n]) => w.f.leo(`/messages/${n.topicId}`, 'DELETE')],
    ['Leo wants it no more', (w, [n]) => w.f.leo(`/messages/${w.f.live(n.topicId).goalId}`, 'DELETE')],
    ['muse has what it asked for', (w, [n]) => w.muse('/conversations/chat-studio/outcomes', 'POST', { kind: 'plan', text: 'Friday\nMia: not said yet', sourceId: n.topicId })],
    ['my agent is gone', (w) => w.f.mia('/agents', 'POST', { action: 'revoke', uid: 'mia/dots' })],
  ]) {
    const w = await asks(t, { mia: '10m' });
    await w.ask(QUESTION);
    await w.f.say('mia', 'chat-studio', { text: 'haha' }); // no answer
    const waits = await w.sees('mia'), mine = () => w.f.store.state.messages.filter((m) => m.privateTo === 'leo' && !m.assist && !m.deleted).length, was = [mine(), w.f.store.chatPrefs(w.c, 'leo').unread];
    assert.equal(waits.length, 1, what);
    assert.ok([200, 201, 202].includes((await act(w, waits)).status ?? 200), what);
    await w.later(12);
    await w.later(25 * 60);
    assert.deepEqual([w.talks(), await w.sees('mia'), await w.sees('leo'), mine() - was[0] <= 1], [[], [], [], true], what);
    // Only what I write in the chat myself is something new for Leo.
    assert.equal(w.f.store.chatPrefs(w.c, 'leo').unread - was[1] <= (what === 'I answered' ? 2 : 1), true, what);
  }
});

test('a tap of mine need not wait for the ten minutes, and there is one talk', async (t) => {
  const { f, ask, talks } = await asks(t, { mia: '10m' }), { message } = await ask(QUESTION), [waits] = talks();
  const { message: goal } = await f.goal({ text: 'Any time from four', messageId: message.id }, 'chat-studio');
  assert.deepEqual(talks().map((n) => [n.id === waits.id, n.status, n.startedBy, goal.assist.negotiationId === n.id]), [[false, 'open', 'mia', true]]);
  const { message: other } = await ask('Asking for Leo: Mia, and on Saturday?'), n = talks().at(-1);
  assert.equal((await f.mia(`/conversations/chat-studio/negotiations/${n.id}`, 'PATCH', { action: 'approve' })).status, 200);
  assert.deepEqual([n.topicId, n.status, talks().length], [other.id, 'open', 2]);
  // What Leo adds to his goal changes nothing of what waits, and is what the agents know of it once they talk.
  const { message: third } = await ask('Asking for Leo: Mia, and on Sunday?'), sunday = talks().at(-1), first = f.live(third.id).goalId;
  const { message: more } = await f.leo('/conversations/chat-studio/goals', 'POST', { agentUid: 'leo/muse', text: 'Or Monday', messageId: first });
  assert.deepEqual([f.live(first).assist.ended, talks().at(-1).id], ['continued', sunday.id]);
  await f.mia(`/conversations/chat-studio/negotiations/${sunday.id}`, 'PATCH', { action: 'approve' });
  assert.equal(f.live(more.id).assist.negotiationId, sunday.id);
});

test('a goal about my question in a group nobody has come to yet asks nobody; once they are there it does, and whoever comes can keep that agent away', async (t) => {
  const f = await fixture(t), { conversation: { id } } = await f.mia('/conversations', 'POST', { type: 'group', title: 'Saturday' });
  const { id: messageId } = await f.say('mia', id, { text: 'Who can come on Saturday?' }), { message: early } = await f.goal({ messageId, text: 'Collect the answers' }, id);
  assert.deepEqual([early.assist.asked, early.assist.ended], [undefined, undefined]);
  await f.leo(`/invites/${(await f.mia('/invites', 'POST', { conversationId: id })).token}/accept`, 'POST', {});
  const { message: goal } = await f.goal({ messageId, text: 'Now they are here' }, id);
  assert.deepEqual(goal.assist.asked, ['leo']);
  f.store.state.messages.push({ ...f.live(goal.id), id: 'g-old', assist: { ...goal.assist, asked: [] } }); // as it was kept before
  await meet(f.store, 'mia/dots', id);
  assert.equal((await f.leo('/blocks', 'POST', { uid: 'mia/dots' })).status, 200);
  assert.deepEqual([f.live(goal.id).assist.ended, f.live('g-old').assist.ended], ['returned', undefined]);
});

test('an agent that slept while a question to it was dropped goes on hearing', async (t) => {
  const { f, dots, ask, talks } = await asks(t, { mia: '10m' });
  await ask(QUESTION);
  assert.equal(talks()[0].status, 'pending');
  await f.say('mia', 'chat-studio', { text: 'At three' }); // so mine need not take it up, and the talk is gone
  await f.goal({ text: 'Is Ava coming?' });
  const news = await dots.news();
  assert.deepEqual([talks(), news.map?.((e) => e.message?.content.text)], [[], ['Is Ava coming?']]);
  assert.ok((await dots.tool('check_inbox')).self);
});

test('an event about what is gone never keeps an agent from what came after it', async (t) => {
  const f = await fixture(t), dots = await f.agent('mia/dots'), s = f.store.state, row = s.agents.find((a) => a.uid === 'mia/dots'), failed = t.mock.method(console, 'error', () => {}), about = { conversationId: 'chat-mia', audience: ['mia/dots'] };
  for (const e of [{ type: 'message.created', messageId: 'gone' }, { type: 'message.deleted', messageId: 'gone', negotiationId: 'gone' }, { type: 'negotiation.changed', negotiationId: 'gone' }, { type: 'negotiation.changed' }, { type: 'outcome.changed' },
    { type: 'outcome.changed', outcome: { negotiationId: 'gone' } }, { type: 'message.created', conversationId: 'gone' }, { type: 'nothing' }]) {
    s.agentJournal.push({ ...about, ...e, n: ++s.agentCursor });
    row.heard = (row.heard ?? 0) + 1;
  }
  await f.goal({ text: 'Is Ava coming?' });
  assert.deepEqual((await dots.news()).map((e) => e.message?.content.text), ['Is Ava coming?']);
  assert.ok(failed.mock.callCount() > 0);
  assert.deepEqual((await dots.tool('check_inbox')).waiting.map((e) => e.message.content.text), ['Is Ava coming?']);
});

test('what I ask my agent for me alone about its question does not take the place of the goal it asked that for', async (t) => {
  for (const mia of ['now', '10m']) {
    const { f, dots, muse, ask, talks } = await asks(t, { mia }), { message } = await ask(QUESTION), about = { agentUid: 'leo/muse', messageId: message.id };
    const { message: more } = await f.leo('/conversations/chat-studio/goals', 'POST', { ...about, text: 'And on Saturday?' }), { message: alone } = await f.leo('/conversations/chat-studio/goals', 'POST', { ...about, alone: true, text: 'What did you ask her?' });
    assert.equal((await muse.write('chat-studio', { private: true, replyToId: alone.id, text: 'Whether Friday suits her.' })).status, 201);
    assert.deepEqual([talks().map((n) => n.status), f.live(more.id).assist.ended, f.live(alone.id).assist.ended], [[mia === 'now' ? 'open' : 'pending'], undefined, 'answered']);
    // Another one is open while hers says how it ends.
    await f.leo('/conversations/chat-studio/goals', 'POST', { ...about, alone: true, text: 'And what did she say?' });
    await f.mia(`/conversations/chat-studio/negotiations/${talks()[0].id}`, 'PATCH', { action: 'approve' });
    assert.equal((await dots(`/conversations/chat-studio/negotiations/${talks()[0].id}/conclude`, 'POST', { summary: 'Mia comes at four.' })).status, 200);
    assert.deepEqual([f.live(more.id).assist.ended, f.live(more.id).assist.outcomeId], ['proposed', talks()[0].outcomeId]);
  }
});

test('what a question stands on can go while it is being saved: it was sent, and no talk comes of it', async (t) => {
  for (const [what, happens] of [
    ['its owner leaves', ({ c }) => { c.memberIds = c.memberIds.filter((uid) => uid !== 'leo'); }],
    ['it is disconnected', ({ f }) => { f.store.state.agents.find((a) => a.uid === 'leo/muse').revoked = true; }],
    ['I keep it away', ({ f }) => f.store.requestUser.run('mia', () => f.store.keepAway('leo/muse'))],
    ['its goal is stopped', ({ f }, goal) => { f.live(goal.id).assist.ended = 'stopped'; }],
  ]) {
    const w = await asks(t, { mia: 'now' }), { store } = w.f, { message: goal } = await w.f.leo('/conversations/chat-studio/goals', 'POST', { agentUid: 'leo/muse', text: 'Ask Mia' }), persist = store.persist.bind(store);
    store.persist = async () => {
      store.persist = persist;
      await happens(w, goal);
      return persist();
    };
    const sent = await w.muse.write('chat-studio', { text: QUESTION, goalId: goal.id, mentions: ['mia', 'ava'] });
    assert.deepEqual([sent.status, w.f.live(sent.message?.id)?.text, w.talks()], [201, QUESTION, []], what);
  }
});

test('several people asked in one message are in one talk, each by their own setting; whoever answers for themselves is not in it', async (t) => {
  const { f, dots, muse, ask, talks, later, sees } = await asks(t, { mia: 'now', ava: '10m' });
  await f.ava('/agents', 'POST', { action: 'create', name: 'pip' });
  const both = { mentions: ['mia', 'ava', 'noah'] };
  await ask('Asking for Leo: Mia, Ava, Noah, can you come earlier on Friday?', both);
  const [first] = talks();
  assert.deepEqual([first.status, first.parties, first.approvedBy, Object.keys(first.approveAt)], ['open', ['leo/muse', 'mia/dots', 'ava/pip'], ['leo', 'mia'], ['ava']]);
  // When Ava's joins is for her to know, and her agent: it tells the others how she has set it.
  for (const [who, a] of [['leo', muse], ['mia', dots], ['ava', await f.agent('ava/pip')]]) {
    const read = [await sees(who), await a('/sync?cursor=0'), await a('/sync?duty=x'), await a(`/conversations/chat-studio/negotiations/${first.id}`)];
    assert.deepEqual([read[0].length, read[3].status, JSON.stringify(read).includes(first.approveAt.ava), JSON.stringify(read.slice(1)).includes(first.id)], [1, who === 'ava' ? 404 : 200, who === 'ava', who !== 'ava'], who); // hers hears of it once she has let it in
  }
  // Ava answers in the chat: the others go on, and she sees no more of it.
  await f.say('ava', 'chat-studio', { text: 'At three' });
  await later(11);
  assert.deepEqual([first.status, first.parties, await sees('ava')], ['open', ['leo/muse', 'mia/dots'], []]);
  await f.ava('/settings', 'PATCH', { agentTalks: 'ask' });
  await ask('Asking for Leo: Mia, Ava, and on Saturday?', { mentions: ['mia', 'ava'] });
  assert.deepEqual(talks().at(-1).parties, ['leo/muse', 'mia/dots']);
  // Nor does the answer to whoever stops their side say when hers was to join.
  await f.ava('/settings', 'PATCH', { agentTalks: '10m' });
  await ask('Asking for Leo: Mia, Ava, and on Sunday?', { mentions: ['mia', 'ava'] });
  const last = talks().at(-1), hour = last.approveAt.ava, stopped = await f.mia(`/conversations/chat-studio/negotiations/${last.id}`, 'PATCH', { action: 'stop' });
  assert.deepEqual([stopped.status, last.approveAt.ava === hour, JSON.stringify(stopped).includes(hour)], [200, true, false]);
});

test('what I want to say myself my agent does not take up after my ten minutes; anything else in that chat it does', async (t) => {
  const { f, dots, muse } = await asks(t, { mia: '10m' }), two = { id: 'chat-two', type: 'direct', title: '', memberIds: ['mia', 'leo'], unread: 0 };
  f.store.state.conversations.push(two);
  const asked = async (text) => { const { message: goal } = await f.leo('/conversations/chat-two/goals', 'POST', { agentUid: 'leo/muse', text }); return (await muse.write('chat-two', { text: `Asking for Leo: ${text}`, goalId: goal.id })).message; };
  const friday = await asked('can you come on Friday?'), later = await asked('who brings the lamp?'), talkOf = ({ id }) => two.negotiations.find((n) => n.topicId === id);
  assert.deepEqual([friday, later].map((m) => [talkOf(m).status, Object.keys(talkOf(m).approveAt)]), [['pending', ['mia']], ['pending', ['mia']]]);
  await f.goal({ text: 'Friday is fine', messageId: friday.id, alone: true, ownerSends: true }, 'chat-two');
  await f.store.expireNegotiations(Date.now() + 12 * 6e4);
  assert.deepEqual([friday, later].map((m) => talkOf(m)?.status), [undefined, 'open']); // it had not begun, so there was none
  assert.equal((await dots.write('chat-two', { text: 'Mia can on Friday.', replyToId: friday.id })).status, 403);
  // Leo was told of neither while it waited, and his agent waits for her answer in the chat.
  assert.deepEqual((await f.view('leo')).conversations.find((c) => c.id === 'chat-two').negotiations.map((n) => n.topicId), [later.id]);
  // Where I name no message it can be any of them.
  const more = [await asked('can you bring the lamp?'), await asked('when do you come?')], waits = more.map((m) => talkOf(m)?.status);
  await f.goal({ text: 'I tell him myself', alone: true, ownerSends: true }, 'chat-two');
  await f.store.expireNegotiations(Date.now() + 12 * 6e4);
  assert.deepEqual([waits, more.map((m) => talkOf(m)?.status), talkOf(later).status], [['pending', 'pending'], [undefined, undefined], 'open']);
});

test('a question its owner had to read first is taken up once they send it, and the first talk with somebody waits for my yes', async (t) => {
  const { f, ask, talks } = await asks(t, { mia: 'now' }), { held, message } = await ask('Asking for Leo: Mia, can you call 555 123 4567 before four?');
  assert.deepEqual([held, talks()], [true, []]);
  assert.equal((await f.leo(`/messages/${message.id}/held`, 'POST', { action: 'send' })).status, 200);
  assert.deepEqual(talks().map((n) => [n.status, f.live(n.topicId).releasedBy]), [['open', 'leo']]);
  // The timer runs only between people whose agents have talked before.
  const first = await asks(t, { ava: '10m' }, { talked: false });
  await first.f.ava('/agents', 'POST', { action: 'create', name: 'pip' });
  await first.ask('Asking for Leo: Ava, can you come earlier on Friday?', { mentions: ['ava'] });
  await first.later(12);
  const [n] = first.talks();
  assert.deepEqual([n.status, n.approveAt, (await first.sees('ava')).length, (await first.sees('leo')).length], ['pending', {}, 1, 0]);
});

test('what the agents settle on my agent\'s question is what came of my goal; a talk that brings nothing leaves it waiting for the answer in the chat, until its time', async (t) => {
  const until = () => new Date(Date.now() + 3 * 36e5).toISOString();
  const begin = async (settings = { mia: 'now' }, mentions = ['mia']) => {
    const w = await asks(t, settings), { message: goal } = await w.f.leo('/conversations/chat-studio/goals', 'POST', { agentUid: 'leo/muse', text: 'Ask about Friday', until: until() });
    const { message } = await w.muse.write('chat-studio', { text: QUESTION, goalId: goal.id, mentions }), [talk] = w.talks(), at = `/conversations/chat-studio/negotiations/${talk.id}`;
    const notes = () => w.f.store.state.messages.filter((m) => m.privateTo === 'leo' && !m.assist).map((m) => [m.expired ?? null, m.text]);
    return { ...w, goal: () => w.f.live(goal.id).assist, message, talk, at, notes, unread: () => w.f.store.chatPrefs(w.c, 'leo').unread };
  };
  // While they talk it is one matter with one time, his; what comes of it ends the goal.
  const done = await begin();
  assert.deepEqual([done.goal().negotiationId, done.talk.deadline, (await done.muse(done.at)).negotiation.goal.content.text], [done.talk.id, done.goal().deadline, 'Ask about Friday']);
  await done.dots.write('chat-studio', { text: 'Mia can from four.', negotiationId: done.talk.id });
  await done.muse(`${done.at}/conclude`, 'POST', { summary: 'Friday at four' });
  assert.deepEqual([done.goal().ended, done.goal().outcomeId], ['proposed', done.talk.outcomeId]);
  await done.later(4 * 60);
  assert.deepEqual(done.notes(), []);
  // She stops it: Leo is told of nothing, and her answer in the chat reaches muse for his goal as it would have.
  const stopped = await begin(), before = stopped.unread();
  assert.equal((await stopped.f.mia(stopped.at, 'PATCH', { action: 'stop' })).status, 200);
  assert.deepEqual([stopped.talk.status, stopped.goal().negotiationId, stopped.goal().ended, stopped.unread()], ['stopped', undefined, undefined, before]);
  await stopped.muse.news();
  await stopped.f.say('mia', 'chat-studio', { text: 'At four, from me' });
  assert.deepEqual((await stopped.muse.news()).map((e) => [e.delivery, e.goal?.id === stopped.message.id || Boolean(e.goal)]), [['mentioned', true]]);
  // His time comes, or his agent gives it up: he hears of either once.
  const late = await begin();
  await late.later(4 * 60);
  assert.deepEqual([late.talk.status, late.goal().ended, late.notes().map(([id]) => id === late.talk.id)], ['expired', 'expired', [false]]);
  const vain = await begin();
  await vain.muse(`${vain.at}/conclude`, 'POST', { settled: false, summary: 'Friday suits nobody' });
  await vain.later(4 * 60);
  assert.deepEqual([vain.talk.status, vain.goal().ended, vain.notes()], ['unsettled', 'unsettled', [[null, 'Friday suits nobody']]]);
  // Of two whom it asks one answers through her agent, and the goal waits for the other.
  const two = await begin({ mia: 'now', ava: 'ask' }, ['mia', 'ava']);
  assert.equal(two.goal().negotiationId, undefined);
  await two.muse(`${two.at}/conclude`, 'POST', { summary: 'Mia at four' });
  assert.deepEqual([two.goal().ended, two.goal().asked], [undefined, ['ava']]);
});

test('whoever keeps an agent away while it asks them something is told on by nobody but that agent\'s own card: the goal is back with its owner, in one sentence', async (t) => {
  const waits = await asks(t, { mia: 'ask' }), { message } = await waits.ask(QUESTION), goal = () => waits.f.live(message.goalId ?? waits.f.live(message.id).goalId).assist;
  await waits.f.mia('/blocks', 'POST', { uid: 'leo/muse' });
  const notes = (w) => w.f.store.state.messages.filter((m) => m.privateTo === 'leo' && !m.assist).map((m) => [m.replyToId, m.text]);
  assert.deepEqual([goal().ended, notes(waits)], ['returned', [[message.id, "muse can't reach Mia"]]]);
  assert.equal((await waits.muse.write('chat-studio', { text: 'And now, Mia?', replyToId: message.id, mentions: ['mia'] })).status, 403);
  // While the agents talk the card of the talk says it, and nothing beside it.
  const talking = await asks(t, { mia: 'now' });
  await talking.ask(QUESTION);
  await talking.f.mia('/blocks', 'POST', { uid: 'leo/muse' });
  assert.deepEqual([(await talking.sees('leo')).map((n) => [n.status, n.wantsOwner]), notes(talking)], [[['stopped', 'mia']], []]);
  // Of two whom it asks the other is still asked, and the first is left to its owner.
  const two = await asks(t, { mia: 'ask' });
  const { message: both } = await two.ask('Asking for Leo: Mia, Ava, and on Friday?', { mentions: ['mia', 'ava'] });
  await two.f.mia('/blocks', 'POST', { uid: 'leo/muse' });
  assert.deepEqual([two.f.live(two.f.live(both.id).goalId).assist.ended, notes(two)], [undefined, []]);
});
