import { createHash, randomBytes } from 'node:crypto'; import { must } from './walk.mjs';

// What the other side does with an address, step by step as an app does that speaks MCP over OAuth. Nothing leaves this computer: what would go to claude.ai is answered here.
const BACK = 'https://claude.ai/api/mcp/auth_callback', JSON_TYPE = { 'content-type': 'application/json' };
async function comesIn(page, server, address) {
  const ask = (url, more) => fetch(server.inside(url), more), refused = await ask(address, { method: 'POST', headers: JSON_TYPE, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
  const about = await (await ask(/resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate'))[1])).json(), how = await (await ask(`${about.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  const app = await (await ask(how.registration_endpoint, { method: 'POST', headers: JSON_TYPE, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [BACK] }) })).json(), proof = randomBytes(32).toString('base64url');
  await page.goto(`${how.authorization_endpoint}?${new URLSearchParams({ response_type: 'code', client_id: app.client_id, redirect_uri: BACK, state: 's', resource: about.resource, code_challenge: createHash('sha256').update(proof).digest('base64url'), code_challenge_method: 'S256' })}`);
  const said = await page.locator('body').innerText(); if (!await page.waitForURL(`${BACK}?**`, { timeout: 4000 }).then(() => true, () => false)) return { said };
  const got = await (await ask(how.token_endpoint, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(page.url()).searchParams.get('code') ?? '', code_verifier: proof, client_id: app.client_id, resource: about.resource }) })).json();
  const call = async (name, args = {}) => { const r = await (await ask(address, { method: 'POST', headers: { ...JSON_TYPE, accept: 'application/json, text/event-stream', authorization: `Bearer ${got.access_token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json(); if (!r.result || r.result.isError) throw new Error(JSON.stringify(r).slice(0, 200)); return JSON.parse(r.result.content[0].text); };
  return { said, call };
}

export default {
  n: 28, title: 'I connect my own agent: a tap here, a yes over there, and it takes my goal; the same address lets nobody in twice, and people\'s pages are not to be had where agents come in', home: ['zh', 'phone'],
  evening: (lang) => ({ web: true, agents: {}, said: [['stall', 'sora', lang === 'zh' ? '试摆哪天呀' : 'Which day for the try-out?', 20]] }),
  async run({ me, server, friend, step, zh, word }) {
    const phone = me.page.context(), goal = zh ? '约个试摆的时间' : 'Find a time for the try-out', asked = zh ? '帮米粒问一下：周四晚上六点，行吗？' : 'Asking for Mia: Thursday at 6 pm, all right?'; let there, address, duet;
    await phone.route(/^https:\/\/(claude|chatgpt|muse)\./, (route) => route.fulfill({ contentType: 'text/html', body: '<title>over there</title>over there' }));
    await phone.route(/^https:\/\/agents\.weyuna\.example\//, async (route) => route.fulfill({ response: await route.fetch({ url: server.inside(route.request().url()) }) }));
    await step('I have no agent yet: the sign at the box tells me what one is, and names three', async () => { await me.open('stall'); await me.tap('agent'); await me.sees(word('connectMine')); for (const name of ['Duet', 'Muse', 'Dots']) await me.sees(name); });
    await step('I tap Duet: Claude opens with the address filled in, and here it says what is left to do there', async () => { const row = me.page.getByRole('link', { name: /^Duet/ }); [there] = await Promise.all([phone.waitForEvent('page'), me.phone ? row.tap() : row.click()]); me.taps += 1; await there.waitForLoadState(); must(new URL(there.url()).host === 'claude.ai', `It opens ${there.url()}`); address = decodeURIComponent(there.url()).match(/https:\/\/agents\.weyuna\.example\/mcp\/[\w-]{22}/)?.[0]; must(address, `No address in ${there.url()}`); await me.sees(word('overThere')); });
    await step('I say yes over there: here the sheet goes, and says that Duet is in', async () => { duet = await comesIn(there, server, address); must(duet.call, `Over there it says: ${duet.said}`); await me.hears(/duet/); await me.seesNot(word('connectMine'), 1500); });
    await step('it reads nothing here until I let it: I am asked, and say yes', async () => { must((await duet.call('list_chats')).chats?.length === 0, 'It has chats before I let it into one'); await me.page.bringToFront(); await me.tap('letRead'); await me.field(word('forAgent', { name: 'duet' })).waitFor({ state: 'visible' }); });
    await step('the box is for it now: I give it my goal, and it asks the others in my name', async () => { await duet.call('check_inbox'); await me.field(word('forAgent', { name: 'duet' })).fill(goal); await me.tap('start'); let mine; for (const until = Date.now() + 5000; !(mine = (await duet.call('check_inbox')).waiting.find((w) => w.message?.content.text === goal));) { must(Date.now() < until, 'My goal does not reach it'); await me.page.waitForTimeout(200); } await duet.call('send_message', { chatId: 'stall', text: asked, goalId: mine.message.id }); await me.sees(asked); must((await friend('leo').messages('stall')).some((m) => m.text === asked && m.senderId === 'mia/duet'), 'Leo did not get it'); });
    await step('somebody who has the same address later finds the door shut', async () => { const again = await comesIn(there, server, address); must(!again.call, 'The address lets a second one in'); });
    await step('where agents come in there is no page for people, not even for me', async () => { const cookies = (await phone.cookies()).map((c) => `${c.name}=${c.value}`).join('; '); must(cookies, 'I am not signed in at all'); for (const path of ['/', '/api/bootstrap', '/api/session', '/app.js']) { const r = await fetch(server.inside(`https://agents.weyuna.example${path}`), { headers: { cookie: cookies } }); must(r.status === 404, `${path} answers ${r.status}`); } });
  },
};
