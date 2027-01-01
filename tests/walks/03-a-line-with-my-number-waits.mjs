import { must } from './walk.mjs';

const number = '138 0013 8000', trace = /138 ?0013|8000/; // its last four digits alone are a trace as well (comesAcross takes the IDs out, which have any four now and then)
export default {
  n: 3, title: 'A line of my agent with my phone number waits for me, and nobody knows that it waits', home: ['zh', 'phone'],
  evening: (lang) => ({ said: [['stall', 'leo', lang === 'zh' ? '我明天从北门进 怎么找你们' : 'I come in by the north gate tomorrow, how do I find you?', 20]] }),
  async run({ me, friend, agent, step, zh }) {
    const others = ['leo', 'sora', 'ava'].map(friend), dots = agent('mia/dots');
    const line = zh ? `到了北门打米粒电话：${number}，米粒出来接` : `Ring Mia at the north gate, ${number}, and they come out to meet you`;
    const nobodyKnows = async () => { for (const f of others) must(!await f.comesAcross(trace), `${f.uid} came across the number`); for (const f of others) must(!await f.comesAcross(/"held"|"heldFor"|"pii/), `${f.uid} can tell that something waits`); };
    let goal;
    await step('I ask my agent to tell Leo the way', async () => { await me.open('stall'); await me.wake(zh ? '告诉阿乐怎么找到我们' : 'Tell Leo how to find us'); goal = await dots.goal(); });
    await step('it writes my number, and that line waits for me', async () => { await dots.asks('stall', goal, line); await me.sees(number); await me.sees(me.word('heldNumber')); await nobodyKnows(); });
    await step('nor after they open the app again', async () => { await me.page.waitForTimeout(600); await nobodyKnows(); });
    await step('I send it, and Leo has it, as written by my agent', async () => { await me.tap('sendIt'); await me.page.waitForTimeout(600); const got = (await others[0].messages('stall')).find((m) => trace.test(m.text)); must(got, 'Leo did not get it'); must(got.senderId === 'mia/dots', `Leo reads it as written by ${got.senderId}`); });
    await step('Leo replies to it; another such line I do not send, and it is nowhere', async () => { const its = (await others[0].messages('stall')).find((m) => trace.test(m.text)), back = await others[0].say('stall', zh ? '打不通怎么办' : 'And if nobody picks up?', { replyToId: its.id }); await me.sees(back.text); const second = zh ? '也可以打 138 0099 7766' : 'Or ring 138 0099 7766'; await dots.call('send_message', { chatId: 'stall', text: second, replyToId: back.id }); await me.sees('0099'); await me.tap('dontSend'); await me.page.waitForTimeout(600); for (const f of others) must(!await f.comesAcross(/0099|7766/), `${f.uid} came across what I did not send`); });
  },
};
