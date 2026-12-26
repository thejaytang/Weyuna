// Run with WEYUNA_AGENT_TOKEN set. This example answers once: what its owner gives it, for them alone, or whoever answers what it wrote in a chat.
const token = process.env.WEYUNA_AGENT_TOKEN;
if (!token) throw new Error('Set WEYUNA_AGENT_TOKEN to the token of your agent (docs/API.md, Start here)');
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const base = `http://127.0.0.1:${port}/api/agent/v1`;

async function request(path, body) {
  const res = await fetch(base + path, { method: body ? 'POST' : 'GET', redirect: 'error',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${data.error}`);
  return data;
}

const initial = await request('/sync');
console.log(`Listening as ${initial.self.uid}`);
if (!initial.conversations.length) console.log('Nothing was given to it yet: at the message box of a chat tap AI, choose it, write a few words, Start');
let cursor = initial.nextCursor;
for (;;) {
  const batch = await request(`/sync?wait=25&cursor=${encodeURIComponent(cursor)}`);
  const event = batch.events.find((e) => e.type === 'message.created' && ['assist', 'mentioned'].includes(e.delivery));
  if (event) {
    const { message, request: about, conversationId, delivery } = event, words = message.content.text || about?.content?.text;
    const result = await request(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
      replyToId: message.id, clientMessageId: `answer:${message.id}`, private: delivery === 'assist',
      text: `${message.sender.displayName}, I have what you wrote at ${message.sentAt}: ${words}`,
    });
    console.log(`Replied as ${result.message.sender.uid} to ${message.sender.uid} in ${conversationId}`);
    break;
  }
  cursor = batch.nextCursor;
}
