import { must } from './walk.mjs';

// A card waits for my yes, and I tell my agent something. Whatever it takes my words for, nobody's yes is gone, and nobody reads of it, before
// something better stands in its place.
export default {
  n: 58, title: "What I tell my agent while a card waits for my yes takes nobody's yes away, be it an errand or a wish for another day: the old card goes when the new one comes, or when I say that it is off", home: ['zh', 'phone'], clock: 15.1,
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['stall', 'sora', lang === 'zh' ? '蜡烛做好了' : 'The candles are done', 60]] }),
  async run({ me, friend, agent, also, step, zh, word }) {
    const { page } = me, leo = friend('leo'), dots = agent('mia/dots'), box = me.field(word('forAgent', { name: 'dots' })), wants = word('wantsOther', { name: word('mia') }); let ask, sora;
    const next = (weekday) => { const d = new Date(); d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7 || 7)); d.setHours(19, 0, 0, 0); return d.toISOString(); }, thursday = (what) => `${zh ? '周四' : 'Thursday'} 19:00${zh ? ' ' : ', '}${what}`, sunday = (what) => `${zh ? '周日' : 'Sunday'} 19:00${zh ? ' ' : ', '}${what}`;
    const [stall, buying, photos] = zh ? ['试摆一次', '去进货', '拍照'] : ['trying the stall out', 'buying the things', 'taking the photos'];
    // The cards on this matter that still wait, or are agreed, as Sora has them, and who has said yes to each.
    const has = async () => (await friend('sora').all()).conversations.find((c) => c.id === 'stall').outcomes.filter((o) => o.at > ask.createdAt && ['proposed', 'agreed'].includes(o.status)).map((o) => `${o.text} (${o.status}: ${o.confirmedBy.toSorted().join(' ')})`);
    const only = async (when, card) => { for (const until = Date.now() + 3000; ;) { const now = (await has()).join(', '); if (now === card) return; must(Date.now() < until, `${when} Sora has ${now || 'no card'}, and not ${card}`); await page.waitForTimeout(100); } };
    const put = async (question, what, more = []) => { ask = await leo.say('stall', question); await leo.ask('POST', '/api/conversations/stall/outcomes', { text: thursday(what), due: next(4), sourceId: ask.id, people: ['mia', 'sora', ...more] }); await friend('sora').answer(); await me.sees(thursday(what)); await only('At first', `${thursday(what)} (proposed: leo sora)`); };
    // I say it to dots with the card at the box, as it comes along. Answers its goal, and whether my words were taken for the card.
    const tell = async (words) => { await me.tap('agent'); await box.fill(words); await page.waitForTimeout(900); const heard = await page.getByRole('button', { name: word('tellIt'), exact: true }).isVisible(); await me.tap(heard ? 'tellIt' : 'askGroup'); const goal = await dots.goal(); must(goal.content.text === words, `dots has "${goal.content.text}"`); return { goal, heard }; };
    const brings = (what, goal) => dots.call('propose_outcome', { chatId: 'stall', text: sunday(what), due: next(0), sourceId: ask.id, goalId: goal.id, people: ['leo', 'sora'] });
    await step('I give dots an errand of mine: whatever it takes that for, the card waits on with both yeses; once the errand is done, the card asks me as before', async () => {
      sora = await also('sora'); await sora.open('stall'); await me.open('stall'); await put(zh ? '哪天试摆？' : 'When do we try the stall out?', stall, ['ava']); const done = zh ? '挂好了，周六上午十点' : 'I will ask you tonight';
      const { goal } = await tell(zh ? '帮我挂个牙医号，周六上午的' : 'ooh not sure yet, ask me tonight'); await page.waitForTimeout(500); await only('After an errand', `${thursday(stall)} (proposed: leo sora)`); await sora.sees(thursday(stall)); await sora.seesNot(wants);
      await dots.call('send_message', { chatId: 'stall', text: done, replyToId: goal.id }); await me.sees(done); await me.sees(word('works')); await me.seesNot(zh ? /不是你说的/ : /Not the .+ you said/); await only('Once the errand is done', `${thursday(stall)} (proposed: leo sora)`);
    });
    await step('I want another day: the others come across nothing of that, every yes stays, and Ava, who has not answered yet, says yes meanwhile; one tap takes my wish back, the card asks me as before, and with my yes it is agreed', async () => {
      const wish = zh ? '周日吧' : 'Sunday instead'; await tell(wish); await me.sees(word('wishWaits', { agent: 'dots' })); await only('Once I want another day', `${thursday(stall)} (proposed: leo sora)`); await sora.sees(thursday(stall)); await sora.seesNot(wants);
      for (const uid of ['leo', 'sora', 'ava']) must(!await friend(uid).comesAcross(new RegExp(wish)), `${uid} came across what I told dots`); await friend('ava').answer(); await only('Once Ava says yes', `${thursday(stall)} (proposed: ava leo sora)`); await me.sees(word('wishWaits', { agent: 'dots' }));
      await me.tap('takeWishBack'); await me.sees(word('works')); await only('Once I took my wish back', `${thursday(stall)} (proposed: ava leo sora)`); await me.tap('works'); await only('Once I say yes', `${thursday(stall)} (agreed: ava leo mia sora)`); await me.sees(word('agreed')); await sora.sees(word('agreed'));
    });
    await step('the next matter, and dots brings Sunday: I have it first, and Sora the old one with both yeses; as I send it, the old one goes, and one is left', async () => {
      await put(zh ? '那哪天去进货？' : 'And when do we buy the things?', buying); const { goal } = await tell(zh ? '周日吧' : 'Sunday instead'); await brings(buying, goal); await me.sees(sunday(buying)); await me.sees(word('replaces', { text: thursday(buying) })); await only('Before I send it', `${thursday(buying)} (proposed: leo sora)`); await sora.seesNot(sunday(buying));
      await me.tap('works'); await sora.sees(sunday(buying)); await sora.seesNot(thursday(buying)); await only('Once I sent it', `${sunday(buying)} (proposed: mia)`);
    });
    const yes = async (what) => { await me.look(); await page.locator('.slip', { hasText: what }).getByRole('button', { name: word('works'), exact: true }).click(); }; // of two cards that wait, this one
    await step('the last matter, and I say it in a roundabout way that nobody takes for the card: my agent asks them itself and brings Sunday; as I send that I am asked whether the old one still stands; no, and Sora has one card and not two', async () => {
      await put(zh ? '照片哪天拍？' : 'And the photos?', photos); const { goal, heard } = await tell(zh ? '帮我跟他们说改周日吧' : 'is Sunday any good for them instead'); must(!heard, 'It was taken for the card'); await only('After the roundabout wish', `${thursday(photos)} (proposed: leo sora)`);
      const { message } = await dots.asks('stall', goal, zh ? '帮米粒问一下：照片周日晚上七点拍，行吗？' : 'Asking for Mia: the photos on Sunday at seven, all right?'); await dots.call('propose_outcome', { chatId: 'stall', text: sunday(photos), due: next(0), sourceId: message.id, goalId: goal.id, people: ['leo', 'sora'] }); await me.sees(sunday(photos)); await yes(sunday(photos));
      await me.sees(word('stillOn', { text: thursday(photos) })); await only('While I am asked', `${thursday(photos)} (proposed: leo sora)`); await me.tap('thisInstead');
      await sora.sees(sunday(photos)); await sora.seesNot(thursday(photos)); await only('Once I sent the other day', `${sunday(photos)} (proposed: mia)`);
    });
    await step('Leo puts up two days himself, and Sora says yes to both: my yes asks about the first. Closed, nothing is sent; both, and each stands with every yes; this one instead, and it is settled at once, and Sora reads for what it stands', async () => {
      const walk = zh ? '去散步' : 'a walk', film = zh ? '看电影' : 'the film', two = async (what) => { await put(zh ? `哪天${what}？` : `Which day for ${what}?`, what); await leo.ask('POST', '/api/conversations/stall/outcomes', { text: sunday(what), due: next(0), sourceId: ask.id, people: ['mia', 'sora'] }); await friend('sora').answer(); await me.sees(sunday(what)); await yes(sunday(what)); await me.sees(word('stillOn', { text: thursday(what) })); };
      const old = (what) => `${thursday(what)} (proposed: leo sora)`; await two(walk); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await only('Once I closed it', `${old(walk)}, ${sunday(walk)} (proposed: leo sora)`);
      await yes(sunday(walk)); await me.tap('keepBoth'); await only('With both', `${old(walk)}, ${sunday(walk)} (agreed: leo mia sora)`); await sora.sees(thursday(walk));
      await two(film); await me.tap('thisInstead'); await only('With this one instead', `${sunday(film)} (agreed: leo mia sora)`); await sora.sees(word('replaces', { text: thursday(film) }));
    });
  },
};
