import { must } from './walk.mjs';

export default {
  n: 26, title: "Who has read it: a friend's agent does not count as the friend, one that never came is not there, and who turned it off is not named", home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'], sora: ['duet'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, agent, step, also, zh, word }) {
    const muse = agent('leo/muse'), when = zh ? '周六几点集合' : 'What time do we meet on Saturday?', more = zh ? '我带桌布' : 'I bring the tablecloth';
    // What the sheet behind the tick of my last message says.
    const behindTheTick = async () => { const tick = me.page.getByRole('button', { name: new RegExp(`${word('sent')}|${word('seenBy')}`, 'i') }).last(); await tick.click(); await me.page.waitForTimeout(500); const text = (await me.page.getByRole('dialog').last().innerText()).replace(/\s+/g, ' '); await me.tap('close'); await me.page.waitForTimeout(300); const [people, agents = ''] = text.split(word('theirAgents')); return { text, people, agents }; };
    let leo;
    await step('I write to the group; behind the tick it says that nobody has read it yet', async () => { await me.open('stall'); await me.say(when); await me.page.waitForTimeout(300); must((await behindTheTick()).text.includes(word('nobodyRead')), 'It does not say that nobody has read it'); });
    await step("Leo's agent reads it before Leo does: it is named as an agent, and Leo is not", async () => { await muse.call('read_messages', { chatId: 'stall' }); await me.page.waitForTimeout(500); const { people, agents } = await behindTheTick(); must(agents.includes('muse'), "Leo's agent is not named"); must(!people.includes(word('leo')), 'Leo is named as having read it, though only their agent has'); });
    await step('Leo reads it: now both are there, and the agent of Sora, let in but never here, is not', async () => { leo = await also('leo'); await leo.open('stall'); await leo.page.waitForTimeout(700); const { people, agents, text } = await behindTheTick(); must(people.includes(word('leo')), 'Leo is not named'); must(agents.includes('muse'), "Leo's agent is not named"); must(!text.includes('duet') && !people.includes(word('sora')), `Somebody is named who has not read it: ${text}`); });
    await step('Leo turns it off under Me: of what I write from then on I cannot see who has read it, nor who it is that hides it', async () => { await leo.home(); await leo.tab('aboutMe'); await leo.page.getByRole('link', { name: word('privacy') }).click(); await leo.page.getByRole('switch', { name: word('receipts') }).click(); await leo.page.waitForTimeout(400); await me.say(more); await leo.tab('chats'); await leo.open('stall'); await leo.sees(more); await muse.call('read_messages', { chatId: 'stall' }); await me.page.waitForTimeout(600); const { text } = await behindTheTick(); must(!text.includes('muse') && text.includes(word('cannotSee')), `Behind the tick it says: ${text}`); must(['leo', 'sora', 'ava'].every((uid) => text.includes(word(uid))), `It tells me who has turned it off: ${text}`); });
  },
};
