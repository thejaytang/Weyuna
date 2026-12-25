import { must } from './walk.mjs';

export default {
  n: 5, title: 'Who may read, and from when: an agent from when Ava lets it in, and Leo, who left and came back by a link', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, open: { ava: [] }, said: [['ava', 'ava', lang === 'zh' ? '跟你说个事 我下个月要搬走了' : 'Something to tell you: I move away next month', 300], ['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, step, also, zh, word }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), leo = friend('leo'), sora = friend('sora'), before = zh ? /要搬走了/ : /move away/, after = zh ? '周四下午来帮我搬书吗' : 'Will you help me carry books on Thursday?', gone = zh ? '这句它看不到了' : 'This one it no longer sees';
    const reads = async (one, chatId) => { const r = await one.call('read_messages', { chatId }).catch((e) => e); return r instanceof Error ? null : JSON.stringify(r); };
    let ava;
    await step('my agent cannot read our chat; I ask Ava to let it in', async () => { must(await reads(dots, 'ava') === null, 'My agent reads our chat although nobody let it in'); await me.open('ava'); await me.tap('agent'); await me.tap('askFriend', { name: word('ava') }); });
    await step('Ava says no: they read that I can see it until they leave the chat, also when they have written; I read it, and ask once more', async () => {
      const no = word('iSaidNo', { agent: 'dots', name: word('mia') }); ava = await also('ava'); await ava.open('mia'); await ava.tap('notIn'); await ava.sees(no); await me.sees(word('theySaidNo', { agent: 'dots', name: word('ava') }));
      await ava.say(zh ? '先不用啦' : 'Not now, sorry'); await ava.sees(no); await ava.open('mia'); await ava.seesNot(no); await me.tap('agent'); await me.tap('askFriend', { name: word('ava') });
    });
    await step('Ava is asked again, and says yes; both of us read that it came in', async () => { must(await reads(dots, 'ava') === null, 'My agent reads it before Ava said yes'); await ava.tap('letRead'); await ava.sees(word('cameIn')); await me.sees(word('cameIn')); });
    await step('it reads what is written from now on, and nothing of before', async () => { await friend('ava').say('ava', after); const now = await reads(dots, 'ava'); must(now?.includes(after), 'My agent cannot read what Ava writes now'); must(!before.test(now), 'My agent reads what Ava told me before it came'); must(!before.test(JSON.stringify(await dots.inbox())), 'My agent has it in its inbox'); });
    await step('Ava takes it out again: from then on it reads nothing', async () => { await ava.tap('agentsHere'); await ava.tap('takeOut', { agent: 'dots', name: word('mia') }); await ava.page.waitForTimeout(500); await friend('ava').say('ava', gone); must(await reads(dots, 'ava') === null, 'My agent still reads our chat'); must(!JSON.stringify(await dots.inbox()).includes(gone), 'My agent has it in its inbox'); });
    await step("I stop Leo's agent in my group with two taps: my own, whose switch comes up in that place, goes on reading", async () => {
      await me.open('stall'); const size = me.page.viewportSize(); await me.page.setViewportSize({ width: 1280, height: 900 }); /* there the window is in the middle, and its rows move up */ await me.page.evaluate(() => document.getElementById('chat-agents').click()); const stop = me.page.locator('[data-end-reading="leo/muse"]'); await stop.waitFor(); await me.page.waitForTimeout(500); const r = await stop.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      await (me.phone ? me.page.touchscreen.tap(x, y) : me.page.mouse.click(x, y)); await stop.waitFor({ state: 'detached' }); await (me.phone ? me.page.touchscreen.tap(x, y) : me.page.mouse.click(x, y)); await me.page.waitForTimeout(700);
      must(await reads(muse, 'stall') === null, "Leo's agent still reads the group"); must(await reads(dots, 'stall') !== null, 'My own agent is out as well'); await me.page.keyboard.press('Escape'); await me.page.setViewportSize(size); await me.page.waitForTimeout(400);
    });
    await step('Leo leaves the group: neither they nor their agent come across what is written then', async () => { await leo.ask('POST', '/api/conversations/stall/leave'); await sora.say('stall', zh ? '趁阿乐不在 说说生日的事' : 'While Leo is away: the birthday'); await me.page.waitForTimeout(300); must(!await leo.comesAcross(zh ? /生日的事/ : /the birthday/), 'Leo came across it'); must(await reads(muse, 'stall') === null, "Leo's agent still reads the group"); });
    await step('Leo comes back by a link: they read from then on, and what was written meanwhile stays unread', async () => { const link = await sora.ask('POST', '/api/invites', { conversationId: 'stall' }); await leo.ask('POST', `/api/invites/${link.token}/accept`, {}); const hello = zh ? '欢迎回来' : 'Welcome back'; await sora.say('stall', hello); const now = (await leo.messages('stall')).map((m) => m.text); must(now.includes(hello), 'Leo cannot read what is written now'); must(!await leo.comesAcross(zh ? /生日的事/ : /the birthday/), 'Leo came across what was written while they were away'); });
  },
};
