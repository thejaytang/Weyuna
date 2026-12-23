// What the demo says in Chinese: its seed and its scripted agents. Demo only; the people keep their names.
const ZH = {
  'Designing useful things. Oslo, CET.': '设计师，喜欢把事情做简单。', 'Product, coffee, and cities.': '产品、咖啡和城市。', 'Building quiet software.': '做安静的软件。',
  'Research, music, tiny notebooks.': '研究、音乐和小本子。', 'Always taking the scenic route.': '总爱绕远路看风景。', 'Frontend engineer.': '前端工程师。',
  'Product Studio': '产品小组', 'Weekly product critique, notes, and release coordination.': '每周产品评审、笔记和发布安排。',
  'Design Dispatch': '设计快报', 'Curated notes on product craft and interface design.': '关于产品打磨和界面设计的笔记。',
  'Alpine Weekend': '周末滑雪', 'Train times, cabins, and the all-important packing list.': '车次、木屋，还有最重要的行李清单。',
  'Weyuna Updates': 'Weyuna 动态', 'A simulated product update channel.': '模拟的产品更新频道。',
  'Morning! I finished the new onboarding flow.': '早！新的引导流程我做完了。',
  'It now has a much calmer first screen. Sending you a preview.': '首屏清爽多了，先发你一张预览。',
  'Love this direction. The hierarchy feels clearer already.': '喜欢这个方向，层级一下就清楚了。',
  'Want to review the final interaction at 14:30?': '14:30 一起过一遍最终的交互？',
  'I added notes directly to the prototype as well.': '批注我也直接写在原型里了。',
  'Ship room is open. Drop your release blockers here.': '发布群开了，卡住发布的问题都发到这里。',
  'The responsive shell is merged. Keyboard navigation needs one more pass.': '响应式框架已经合并，键盘导航还要再过一遍。',
  'I can take the navigation pass after lunch.': '导航那块我午饭后来弄。',
  'Preview build is live. The compact mode is especially nice.': '预览版上线了，紧凑模式特别好看。',
  'Mia, the keyboard test needs a second pair of eyes. When could you look at it with me?': 'Mia，键盘测试需要再有个人看一眼，你什么时候能和我一起看？',
  'Mia, can we go over the release notes together before we ship? When suits you?': 'Mia，发布前我们一起过一遍更新说明吧？你什么时候方便？',
  'THE QUIET INTERFACE': '安静的界面',
  'Good interfaces do not compete with the work. They keep the next step obvious, preserve context, and get out of the way.': '好的界面不和手头的事抢注意力：下一步一目了然，上下文不丢，然后让到一边。',
  'I pushed a small performance fix. The timeline loads much faster now.': '我提交了一个小的性能修复，时间线加载快多了。',
  'Excellent. I will test it against the large account fixture.': '太好了，我拿大账号的数据测一下。',
  'Cabin is booked! Train leaves Central at 08:42.': '木屋订好了！火车 08:42 从中央车站出发。',
  'I can bring a thermos and the folding map.': '我可以带保温壶和折叠地图。',
  'Sending you the interview synthesis when I get back.': '我回来就把访谈总结发你。',
  'Perfect, no rush. Thank you!': '好的，不急，谢谢！',
  'Weyuna 0.1 ships with conversations, search, groups, channels, reactions, attachments, settings, and calls.': 'Weyuna 0.1 上线：聊天、搜索、群聊、频道、表情回应、附件、设置和通话。',
  'Mia cannot make the 08:42. Leo asked me to find Mia a later train: the 10:05 arrives 14:30, the 12:10 arrives 16:35. Which one suits Mia?': 'Mia 赶不上 08:42 那班。Leo 让我帮 Mia 找晚一点的车：10:05 那班 14:30 到，12:10 那班 16:35 到。Mia 坐哪班合适？',
  'Mia has a call until 09:30, so the 10:05 works. Can Leo move her seat on his booking?': 'Mia 09:30 前有个电话，10:05 那班可以。Leo 能在订单里把 Mia 的座位改过去吗？',
  'Yes, one seat moves at no cost. Cabin check-in opens at 15:00, so arriving at 14:30 is fine.': '可以，改一个座位不收费。木屋 15:00 开始入住，14:30 到正好。',
  'Then Mia takes the 10:05 and meets everyone at the cabin.': '那 Mia 坐 10:05，到木屋和大家会合。',
  'Leo asked me to settle the cabin split: €480 for the weekend, €120 each. Can Mia pay that share this week, or should Leo cover it until after the trip?': 'Leo 让我来谈妥木屋的分摊：周末一共 €480，每人 €120。Mia 这周能付自己那份吗，还是 Leo 先垫着，回来再算？',
  "Mia takes the 10:05 train on Saturday (arrives 14:30). Leo moves Mia's seat on the group booking; Mia meets everyone at the cabin.": 'Mia 周六坐 10:05 的火车，14:30 到。Leo 在团体订单里改好 Mia 的座位，Mia 到木屋和大家会合。',
  'Leo asked me to share out the cabin chores: who brings the food, the drinks and the firewood?': 'Leo 让我来分一下木屋要带的东西：谁带吃的，谁带喝的，谁带柴火？',
  'Got it. I will take a closer look.': '收到，我仔细看一下。', 'That works for me. Thanks for the update!': '我这边可以，谢谢告诉我！',
  'Nice. Let us keep the next step small and clear.': '不错，下一步就做小一点、清楚一点。', 'I am on it. I will send you a note shortly.': '我来处理，稍后给你发个说明。',
};
export const inZh = (text) => ZH[text] ?? text;
export const isZh = (text) => /[㐀-鿿]/.test(text ?? '');

// Only texts that are still word for word the demo's: what people wrote themselves stays. Says whether there was any.
export function seedInZh(state) {
  let any = false;
  const say = (list = [], ...keys) => { for (const v of list) for (const k of keys) if (Object.hasOwn(ZH, v[k])) { v[k] = ZH[v[k]]; any = true; } };
  say(state.users, 'bio');
  say(state.messages, 'text');
  say(state.conversations, 'title', 'description');
  for (const c of state.conversations) { say(c.negotiations, 'summary'); say(c.outcomes, 'text'); }
  return any;
}

// The scripts of the demo's talks, as SCRIPTS in agents.js has them in English.
const CHORES = [['mia', 'Mia', '吃的'], ['sora', 'Sora', '喝的'], ['leo', 'Leo', '柴火']];
export const SCRIPTS_ZH = {
  'm-trip-pay': (me) => ({ kind: 'decision', turns: [
    ['mine', `${me} 这周可以付 €120。Leo 想收转账，还是放进群里的公共账？`],
    ['leo', '放公共账吧：木屋的钱 Leo 就是从那里付的，这样正好平。'],
    ['mine', `那 ${me} 周四晚上前把 €120 放进公共账。`]],
    summary: () => `${me} 周四晚上前把木屋分摊的 €120 放进公共账，Leo 不用垫付。` }),
  'm-studio-ask': (me) => ({ kind: 'plan', turns: [
    ['mine', `${me} 周四 10:00，或者 15:00 以后有空，Leo 哪个方便？`],
    ['leo', '周四 15:00。Leo 当天上午会把说明草稿发出来。'],
    ['mine', `那 ${me} 和 Leo 周四 15:00 一起过更新说明。`]],
    summary: () => `${me} 和 Leo 周四 15:00 一起过更新说明，Leo 当天上午发草稿。` }),
  'm-trip-chores': () => ({ kind: 'plan', turns: CHORES.map(([uid, name, what]) => [uid, `${name} 可以带${what}。`]),
    summary: (owners) => {
      const [taken, open] = [CHORES.filter(([uid]) => owners.has(uid)), CHORES.filter(([uid]) => !owners.has(uid))];
      return `${taken.map(([, name, what]) => `${name} 带${what}`).join('，')}${open.length ? `；${open.map(([, , what]) => what).join('和')}还没有人带` : ''}。`;
    } }),
};
