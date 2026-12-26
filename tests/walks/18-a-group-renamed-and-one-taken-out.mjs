import { must } from './walk.mjs';

export default {
  n: 18, title: 'I give the group another name, and take somebody out: from then on nothing of it reaches them, by the old link either', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'], leo: ['muse'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, server, friend, agent, step, also, stranger, zh, word }) {
    const muse = agent('leo/muse'), title = zh ? '周六出摊' : 'Saturday market', mia = word('mia'), name = word('leo'), later = zh ? '那我们三个去看电影' : 'Then the three of us go to the cinema', secret = zh ? /看电影/ : /go to the cinema/;
    let leo, sora, link;
    await step('three phones, the group open on each, and a link that Sora made for it', async () => { leo = await also('leo'); sora = await also('sora'); await leo.open('stall'); await sora.open('stall'); link = `${server.base}${new URL((await friend('sora').ask('POST', '/api/invites', { conversationId: 'stall' })).url).search}`; });
    await step('I give the group another name: both read who did, and it stands above the chat', async () => { await me.open('stall'); await me.tap('info'); await me.page.getByRole('button', { name: new RegExp(`^${word('groupName')}`) }).click(); await me.field(word('groupName')).last().fill(title); await me.tap('save'); for (const one of [leo, sora]) { await one.sees(word('renamedIt', { name: mia, group: title })); await one.sees(title); } });
    await step('I take Leo out, as they open the group once more; I am asked first, and they get one note of it and no error', async () => {
      let arrives; const held = new Promise((r) => { arrives = r; }); await leo.page.route('**/api/conversations/stall', async (r) => { await held; await r.continue(); }); await leo.home(); await leo.press(title); // that they have read it is still on its way
      await me.tap('takeOutOne'); const row = me.page.getByRole('dialog').getByRole('button', { name: new RegExp(name) }).last(); await row.click(); await me.sees(new RegExp(zh ? `把${name}移出群聊` : `Take ${name} out`)); await me.tap('takeOutNow'); await leo.notices(word('outOfIt', { group: title })); arrives(); await me.page.waitForTimeout(500); must(!await leo.page.locator('.toast.is-error').count(), 'Leo gets an error as well'); if (me.phone) await me.tap('backOne'); await me.sees(word('tookOut', { name })); });
    await step('the group is gone from the phone of Leo, who had it open', async () => { await leo.page.waitForTimeout(700); await leo.home(); await leo.seesNot(title); });
    await step('what is written then reaches neither Leo nor their agent', async () => { await friend('sora').say('stall', later); await sora.sees(later); await leo.page.waitForTimeout(500); must(!await friend('leo').comesAcross(secret), 'Leo came across it'); must(!secret.test(JSON.stringify(await muse.inbox())), "Leo's agent has it in its inbox"); const read = await muse.call('read_messages', { chatId: 'stall' }).catch((e) => e); must(!secret.test(read instanceof Error ? read.message : JSON.stringify(read)), "Leo's agent comes across it in the group"); });
    await step('the old link brings nobody in any more, neither Leo, who reads that it has ended, nor a stranger', async () => { await leo.page.goto(link); await leo.notices(word('linkEnded')); await leo.page.waitForTimeout(1000); await leo.seesNot(title); const other = await stranger(); await other.page.goto(link); await other.sees(word('deadLink')); await other.seesNot(title); });
    await step('nobody but me reads that I did it', async () => { await sora.seesNot(new RegExp(zh ? '移出' : 'out of the group')); must(!await friend('ava').comesAcross(/"removed"|"out"/), 'Ava can tell'); });
    await step('a group of friends I choose needs no name from me: it goes by ours, also for Ava', async () => {
      const ours = [mia, word('sora'), word('ava')].join(zh ? '、' : ', '); await me.home(); await me.tap('newChat'); await me.page.getByRole('menuitem', { name: word('newGroup'), exact: true }).click(); await me.tap('create'); // with nobody in it, it asks for a name
      for (const uid of ['sora', 'ava']) await me.page.getByRole('dialog').getByRole('button', { name: new RegExp(word(uid)) }).click();
      await me.tap('create'); await me.sees(new RegExp(ours)); must((await friend('ava').all()).conversations.some((c) => c.title === ours), 'Ava does not have the group under our names');
    });
  },
};
