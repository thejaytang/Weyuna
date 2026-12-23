import { must } from './walk.mjs';

export default {
  n: 4, title: 'Two agents talk in the group: nothing of it reaches a friend who takes no part', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'leo', lang === 'zh' ? '试摆哪天方便' : 'Which day for the try-out?', 20]] }),
  async run({ me, friend, agent, step, zh }) {
    const dots = agent('mia/dots'), muse = agent('leo/muse'), leo = friend('leo'), others = [friend('sora'), friend('ava')];
    const inTheTalk = zh ? '米粒周四六点以后都行，周五要早点走' : 'Mia is free from six on Thursday and leaves early on Friday', back = zh ? '阿乐周四七点可以' : 'Leo can do Thursday at seven';
    const secret = zh ? /周五要早点走|周四七点可以/ : /leaves early on Friday|can do Thursday at seven/;
    let talk;
    await step('I ask my agent to find a day with Leo', async () => { await me.open('stall'); await me.wake(zh ? '和阿乐的 Agent 约个试摆的时间' : "Find a day for the try-out with Leo's agent"); await dots.goal(); });
    await step('my agent asks for a talk; Leo lets theirs join, and so do I', async () => { talk = (await dots.call('request_talk', { chatId: 'stall', people: ['leo'], topic: zh ? '试摆哪天' : 'A day for the try-out' })).negotiation; const n = (await leo.all()).conversations.find((c) => c.id === 'stall').negotiations?.find((v) => v.id === talk.id); if (n?.status === 'pending') await leo.ask('PATCH', `/api/conversations/stall/negotiations/${talk.id}`, { action: 'approve' }); await me.tap('letIt', { agent: 'dots' }); await me.page.waitForTimeout(400); });
    await step('the two talk', async () => { await dots.call('send_message', { chatId: 'stall', text: inTheTalk, negotiationId: talk.id }); await muse.call('send_message', { chatId: 'stall', text: back, negotiationId: talk.id }); });
    await step('neither of the two who take no part comes across it', async () => { await me.page.waitForTimeout(500); for (const f of others) must(!await f.comesAcross(secret), `${f.uid} can read what the agents say to each other`); });
    await step('in the chat I see one card with the newest line, not their whole talk', async () => { await me.sees(back); await me.seesNot(inTheTalk); });
    await step('nor after they come back later', async () => { for (const uid of ['sora', 'ava']) { const again = await friend(uid).all(); must(!secret.test(JSON.stringify(again)), `${uid} finds it when they open the app again`); } });
  },
};
