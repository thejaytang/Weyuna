// The page without a server: the viewer's own Claude plays everyone else, through the tools any agent has. Here rules stand in for it.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import { createApp } from '../server.js';
import { Store } from '../src/store.js';

register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.replace(/^weyuna\\//, '${new URL('..', import.meta.url)}'), c);`)}`);
const { enter, KNOWN } = await import('../PROJECT-SUPPORT/PAGE/cast.js');

async function stage(t, answer) {
  const store = new Store({}), prompts = [], told = [], script = store.scheduleDemoReply;
  await createApp({ demo: true, store });
  const leave = await enter(store, { json: async (prompt) => { prompts.push(prompt); return answer(prompt); } }, { known: (uid) => KNOWN[uid], tell: (v) => told.push(v) });
  t.after(leave);
  await store.requestUser.run('mia', () => store.startNegotiation('chat-trip', { messageId: 'm-trip-pay', agentUid: 'mia/dots' }));
  const talk = () => store.state.conversations.find((c) => c.id === 'chat-trip').negotiations.find((n) => n.topicId === 'm-trip-pay');
  for (let i = 0; i < 100 && talk().status === 'open'; i += 1) await new Promise((r) => setTimeout(r, 20));
  return { store, prompts, told, talk: talk(), leave, script };
}

test('two agents settle what was handed over, and neither is told what the other knows', async (t) => {
  const { store, prompts, talk } = await stage(t, (p) => (p.startsWith('You are dots') && p.includes('\nLeo Martin\'s agent muse: ') ? { do: 'settle', text: 'Mia pays €120 on Thursday.' } : { do: 'turn', text: 'Thursday?' }));
  assert.equal(talk.status, 'concluded');
  const [result] = store.state.conversations.find((c) => c.id === 'chat-trip').outcomes.filter((o) => o.text === 'Mia pays €120 on Thursday.');
  assert.equal(result.status, 'proposed'); // the people still say yes
  const [dots, muse] = ['dots', 'muse'].map((name) => prompts.filter((p) => p.startsWith(`You are ${name}`)));
  assert.ok(dots.length && muse.length);
  assert.ok(dots.every((p) => p.includes(KNOWN.mia) && !p.includes(KNOWN.leo)) && muse.every((p) => p.includes(KNOWN.leo) && !p.includes(KNOWN.mia)));
});

test('without an answer from Claude the request comes back, and leaving brings the script back', async (t) => {
  const { store, told, talk, leave, script } = await stage(t, () => { throw { code: 'rate_limited' }; });
  assert.notEqual(talk.status, 'open');
  assert.ok(told.some((v) => v.error === 'rate_limited'));
  await leave();
  assert.equal(store.scheduleDemoReply, script);
  assert.ok(store.state.agents.filter((a) => !a.revoked).every((a) => a.demo));
});

test('agents that never agree are stopped', async (t) => {
  const { prompts, talk } = await stage(t, () => ({ do: 'turn', text: 'And another thing.' }));
  assert.notEqual(talk.status, 'open');
  assert.ok(prompts.length <= 14, `${prompts.length} calls`);
});
