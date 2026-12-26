import { must } from './walk.mjs';

// My agent asks a friend for me in our own chat. Her answer rings on my phone as one to it, for by itself it would stand there without a question. And when she keeps it away while it has something to ask her,
// it does not go on waiting: that comes back to me at once, and what is left for my agent is to write for me. Nobody tells me when she lets it again; the box asks each time I turn to it.
export default {
  n: 67, title: 'A friend keeps my agent away while it has an errand with her: that comes back to me at once, and it can only write for me; once she lets it again the box offers the rest again, and her answer to it had rung as one', home: ['zh', 'phone'],
  evening: (lang) => ({ agents: { mia: ['dots'] }, said: [['ava', 'ava', lang === 'zh' ? '睡了吗' : 'Asleep?', 60], ['sora', 'sora', lang === 'zh' ? '在吗' : 'You there?', 50]] }),
  async run({ me, friend, agent, step, zh, word }) {
    const { page } = me, dots = agent('mia/dots'), ava = friend('ava'), hers = zh ? '可以呀' : 'Sure', name = word('ava'), box = me.field(word('forAgent', { name: 'dots' })), asks = page.getByRole('button', { name: word('goAsk', { name }), exact: true });
    await step('dots asks her for me, and I look at another chat as she answers: my phone says that this is an answer to my AI', async () => {
      await page.evaluate(() => { localStorage.setItem('weyuna.notify', '1'); globalThis.rang = []; globalThis.Notification = class { static permission = 'granted'; static requestPermission = async () => 'granted'; constructor(title, { body }) { globalThis.rang.push(`${title}: ${body}`); } }; Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => undefined, addEventListener() {} }, configurable: true }); });
      await me.open('ava'); await me.wake(zh ? '问问小雅周四有没有空' : 'ask her whether Thursday suits her', 'ava'); await dots.asks('ava', await dots.goal(), zh ? '帮米粒问一下：小雅周四有空吗？' : 'Asking for Mia: would Thursday suit you?'); await me.open('sora'); await ava.say('ava', hers); let rang; for (const until = Date.now() + 4000; !(rang = await page.evaluate(() => globalThis.rang)).length && Date.now() < until;) await page.waitForTimeout(100);
      must(rang.length === 1 && rang[0].includes(word('toYourAI', { text: hers })), `My phone says "${rang.join(' | ')}"`); await friend('sora').say('sora', zh ? '看到了吗' : 'Seen it?'); await page.waitForTimeout(500); must((await page.evaluate(() => globalThis.rang)).length === 1, 'It rings for the chat that I am looking at');
    });
    await step('I send it off once more, and before it has looked in she keeps it away: I read at once that she would rather hear it from me, and it has nothing to ask her any more', async () => {
      await me.open('ava'); await me.wake(zh ? '再问问她几点方便' : 'and at what time', 'ava'); await me.sees(word('waitsForIt')); await ava.ask('POST', '/api/blocks', { uid: 'mia/dots' }); await me.sees(word('fromYou', { name })); await me.seesNot(word('waitsForIt'));
      const waits = (await dots.inbox()).waiting.filter((w) => w.message?.assist && !w.message.assist.ended); must(!waits.length, `dots is still to do ${JSON.stringify(waits.map((w) => w.message.content.text))}`); must(!JSON.stringify(await dots.call('read_messages', { chatId: 'ava' }).catch((e) => e.message)).includes(hers), 'dots still has her answer');
    });
    await step('I turn to my agent all the same: it says so there too, and offers to write for me and not to ask her; I send her what it wrote', async () => {
      await me.tap('agent'); await me.sees(word('fromYou', { name })); await box.fill(zh ? '问她几点方便，客气点' : 'ask her at what time, kindly'); await me.sees(word('writeIt')); must(!await asks.count(), 'It offers to go and ask her'); await me.tap('writeIt'); const goal = await dots.goal(), text = zh ? '周四几点方便呀' : 'What time on Thursday would be good for you?'; await dots.call('send_message', { chatId: 'ava', text, replyToId: goal.id, private: true, draft: true }); // it stands in my own field, to change and to send
      for (const until = Date.now() + 4000; !(await me.field().inputValue().catch(() => '')).includes(text) && Date.now() < until;) await page.waitForTimeout(100); await me.tap('send'); await page.waitForTimeout(400); const got = (await ava.messages('ava')).at(-1); must(got.text === text && got.senderId === 'mia', `Ava has "${got.text}" from ${got.senderId}`);
    });
    await step('she lets it again, and nobody tells me: the next time I turn to it, it offers to ask her as before', async () => { await ava.ask('DELETE', '/api/blocks/mia%2Fdots'); await page.waitForTimeout(300); await me.tap('agent'); await box.fill(zh ? '问她要不要带伞' : 'ask her about an umbrella'); await asks.waitFor({ state: 'visible', timeout: 4000 }).catch(() => { throw new Error('It still offers only to write for me'); }); });
  },
};
