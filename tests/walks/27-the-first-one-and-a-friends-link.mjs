import { must } from './walk.mjs';

export default {
  n: 27, title: 'A server that nobody is on: I come in first, make a group, and a friend comes in by the link I send', home: ['zh', 'phone'],
  evening: () => ({ nobody: true, wifi: true }), // a link that only this computer could open is not offered for sending
  async run({ me, server, stranger, step, zh, word }) {
    const zhou = zh ? '小周' : 'Zoe', wei = zh ? '大伟' : 'David', group = zh ? '周六摆摊' : 'Saturday stall', hello = zh ? '我来了 桌子放哪' : 'Here I am. Where does the table go?', first = /http\S+device=\S+/.exec(server.log)?.[0];
    let link, friend;
    await step('I open the link the server printed, say what friends call me, and am in', async () => { must(first && !/127\.0\.0\.1|localhost/.test(first), `A phone could not open what the server printed: ${first ?? 'no link'}`); await me.page.goto(first); await me.sees(word('firstHere')); await me.field(word('myName')).fill(zhou); await me.tap('comeIn'); await me.sees(word('newGroup')); });
    await step('I make a group, and a message for my friends stands ready', async () => { await me.tap('newGroup'); await me.field(word('groupName')).fill(group); await me.tap('create'); await me.sees(word('bringThem')); await me.tap('copy'); await me.tap('close').catch(() => {}); await me.field().focus(); await me.page.keyboard.press('Control+V'); const message = await me.field().inputValue(); await me.write(''); link = /http\S+/.exec(message)?.[0]; must(link && message.includes(group), `What I would paste says: ${message}`); });
    await step('a friend opens it on their own phone, reads who asks them to what, writes a name, and is in', async () => { friend = await stranger(); await friend.page.goto(link); await friend.sees(group); await friend.sees(word('invitedYou', { name: zhou })); await friend.field(word('myName')).fill(wei); await friend.tap('join'); await friend.sees(group); });
    await step('I read that they came by my link, they write, and I answer', async () => { await me.sees(word('cameByLink')); await friend.say(hello); await me.sees(hello); const back = zh ? '门口左边' : 'Left of the door'; await me.say(back); await friend.sees(back); });
    await step('the same link leads them straight into the group again', async () => { await friend.page.goto(link); await friend.sees(hello); await friend.seesNot(word('myName')); });
    await step('the link the server printed for me lets nobody else in', async () => { const other = await stranger(); await other.page.goto(first); await other.page.waitForTimeout(1200); await other.seesNot(group); await other.seesNot(word('newGroup')); await other.seesNot(word('firstHere')); });
  },
};
