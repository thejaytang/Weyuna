import { must } from './walk.mjs'; import { comesIn, load } from './35-what-older-versions-saved.mjs';

// The day from which agents no longer read whole chats, as people find it who had let one in, refused one, taken one out, or were still being asked (made with the version before it,
// tests/fixtures/generate.mjs). Nothing of all that may stand there any more: no line that one came in or cannot read, no question, no mark at a chat for one. Whoever had said no to
// one finds it among those that may not come to them. What the agents themselves come across that day is in tests/given.test.js.
export default {
  n: 65, title: 'The day of the switch: nothing stands in the chats any more about letting agents in, no question for it waits, and whoever had said no to one finds it among those that may not come to them', home: ['zh', 'phone'],
  async run(stage) {
    const { me, server, step, zh, word } = stage, { page } = me, OLD = /进来了，|看不到这个聊天|不让.{0,20}看这|让.{0,20}看这个聊天|想看这个聊天|还等.{0,20}同意|等.{0,20}同意|sees the messages here|read this chat|let .{0,20} in\b|who agrees/i;
    // One of them comes in, with the language of this walk. What stands in their list of chats for one of these, and in the chat itself.
    const as = async (uid) => { await comesIn(stage, uid); await page.request.patch(`${server.base}/api/settings`, { data: { language: zh ? 'zh-CN' : 'en' } }); await page.goto(server.base); await page.waitForTimeout(500); }, row = async (id) => { const it = page.locator(`#conversation-list [data-conversation-id="${id}"]`); await it.waitFor({ state: 'visible' }); return `${await it.innerText()} ${await it.getAttribute('aria-label') ?? ''}`.replace(/\s+/g, ' '); };
    const chat = async (id, says) => { await page.goto(`${server.base}/?open=${id}`); await me.sees(says); const all = (await page.locator('body').innerText()).replace(/\s+/g, ' '); must(!OLD.test(all), `It still says "${OLD.exec(all)?.[0]}"`); for (const key of ['letRead', 'agentsHere']) must(!await page.getByRole('button', { name: word(key), exact: true }).isVisible(), `"${word(key)}" is still there`); };
    await load(stage, 'state-before-only-given.json');
    await step('Mia: in her list of chats stands what was said last with Ava, and not that an agent was sent out; the chat has what the two wrote, and no line about any agent', async () => { await as('mia'); const at = await row('chat-mia'); must(at.includes('line of Mia to Ava') && !OLD.test(at), `In the list stands "${at}"`); await chat('chat-mia', 'line of Mia to Ava'); });
    await step('she taps the sign of her agents there: the box is for one at once, and nobody is asked', async () => { await me.tap('agent'); await page.waitForTimeout(500); must(!await page.getByRole('button', { name: word('askFriend', { name: 'Ava' }), exact: true }).isVisible() && !OLD.test((await page.locator('body').innerText()).replace(/\s+/g, ' ')), 'She is told that Ava has to agree'); await me.sees('@d'); });
    await step("Sora, who had not answered whether Ava's agent may read: no mark at that chat for it, and no question in it", async () => { await as('sora'); const at = await row('chat-sora'); must(!OLD.test(at) && !/未读|unread|(^| )1( |$)/i.test(at), `In the list stands "${at}"`); await chat('chat-sora', /^Perfect, no rush\. Thank you!/); });
    await step('Ava: their agent waits for nobody there; and the one of Mia that they had refused is among those that may not come to them, with a tap to undo that', async () => { await as('ava'); await chat('chat-sora', /^Perfect, no rush\. Thank you!/); await me.home(); await me.tab('aboutMe'); await me.press(zh ? '别人的 Agent 找我时' : 'When another agent comes to me'); await me.sees(/dots/); await me.sees(word('undo')); });
  },
};
