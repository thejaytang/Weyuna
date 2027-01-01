import { must } from './walk.mjs';

export default {
  n: 17, title: 'An evening of two: send, reply, edit, take back, forward', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['ava', 'ava', lang === 'zh' ? '贴纸我画完了' : 'The stickers are done', 30]] }),
  async run({ me, friend, step, zh, word }) {
    const ava = friend('ava'), first = zh ? '太好了 明天看' : 'Great, let me see them tomorrow', wrong = zh ? '几点剪' : 'What time tomorow', right = zh ? '几点见' : 'What time tomorrow';
    await step('I open the chat and write', async () => { await me.open('ava'); await me.say(first); await me.sees(first); });
    await step('it reaches Ava once, and as mine', async () => { const got = (await ava.messages('ava')).filter((m) => m.text === first); must(got.length === 1 && got[0].senderId === 'mia', `Ava has it ${got.length} times`); });
    await step('Ava answers, and I see it at once', async () => { await ava.say('ava', zh ? '好呀' : 'Sure'); await me.sees(zh ? '好呀' : 'Sure', 1500); });
    await step('I answer that very message', async () => { await me.menu(zh ? '好呀' : 'Sure', 'reply'); await me.say(wrong); await me.sees(wrong); const last = (await ava.messages('ava')).at(-1); must(last.replyToId, 'Ava cannot see what I answered'); });
    await step('I mend a slip of the pen', async () => { await me.menu(wrong, 'edit'); await me.write(right); await me.tap('send').catch(() => me.page.keyboard.press('Enter')); await me.sees(right); must((await ava.messages('ava')).at(-1).text === right, 'Ava still reads the slip'); });
    await step('I pass it on to Leo', async () => { await me.menu(right, 'forward'); const row = me.page.getByRole('dialog').getByText(word('leo')).last(); await (me.phone ? row.tap() : row.click()); await me.page.waitForTimeout(500); must((await friend('leo').messages('leo')).some((m) => m.text === right), 'Leo did not get it'); });
    await step('I go back to Ava, take it back, and it is gone for both', async () => { await me.open('ava'); await me.menu(right, 'takeBack'); await me.page.waitForTimeout(400); const dialog = me.page.getByRole('dialog'); if (await dialog.isVisible().catch(() => false)) await me.tap('takeBack'); await me.page.waitForTimeout(500); must(!(await ava.messages('ava')).some((m) => m.text === right), 'Ava can still read it'); });
  },
};
