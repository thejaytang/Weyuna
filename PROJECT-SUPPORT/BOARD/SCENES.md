# The demo's world: friends

23 December 2026, for whoever builds the demo. Six friends. Four of them have a stall at a market coming up, with candles, stickers and postcards; on Friday it is Nina's birthday, and Nina must not know. Nobody is at work.

**You are Mia.** The demo opens as her, without asking first whether to continue as Ava or as Mia; Settings can still switch. The lines are given as in `src/demo.js`: chat, id, who, minutes ago, `both(English, Chinese)`. Ids of chats and messages are free to choose; the UIDs stay.

How they write: people type short, leave out full stops, put a space where they breathe, and laugh. An agent writes whole sentences with full stops, calls its person by name and never says 我 / I to others. The difference is meant: beside the mark it is the second sign that nobody typed this.

## 1. Who they are

Names change with the language, so `speakChinese` has to translate `name` too. The pictures are photographs, as people really have them: a cat, the sea, somebody's back (the owner's word). The coordinator chooses freely licensed ones.

| UID | 中文 | English | Picture | Line on their page |
|---|---|---|---|---|
| mia | 米粒 | Mia | a photograph | 好好吃饭 / Eats well, sleeps late |
| leo | 阿乐 | Leo | a photograph | 总爱绕远路 / Takes the long way round |
| sora | 苏苏 | Sora | a photograph | 做蜡烛，不接急单 / Makes candles, no rush orders |
| ava | 小雅 | Ava | a photograph | 画画的，回得慢 / Draws. Answers slowly |
| nina | 娜娜 | Nina | a photograph | 火锅随叫随到 / Call me for hot pot |
| noah | 方舟 | Noah | a photograph | 在听歌 / Listening to something |

Agents: `mia/dots`, `leo/muse`, `sora/duet`, one for each of the three that can be connected. Ava, Nina and Noah have none. `mia/duvet` and `sora/kit` go.

## 2. The chats, in Mia's order

```js
// 摆摊小分队 (4) / Stall crew: mia, leo, sora, ava. Let in: dots, muse, duet. Unread for Mia: 1, and it names her. SCENE 1
['stall', 's1', 'leo', 1560, both('we got the stall!! Saturday 2 January, right by the entrance', '摊位批下来了！！1月2号周六 靠门口')],
['stall', 's2', 'sora', 1558, both('aaaah yes', '啊啊啊太好了')],
['stall', 's3', 'ava', 1551, both('oh no, my stickers aren\'t done', '完了 我贴纸还没画完')],
['stall', 's4', 'mia', 1549, both('I have a tablecloth, the white one', '桌布我有 白的那块')],
['stall', 's5', 'sora', 310, both('30 of them. burnt a finger', '30 个 手都烫了')], // photo: candles in jars on a kitchen table
['stall', 's6', 'leo', 304, both('can we even sell that many haha', '卖得完吗哈哈哈')],
['stall', 's7', 'sora', 303, both('if not, they\'re all yours', '卖不完你包圆')],
['stall', 's8', 'leo/muse', 20, both('Asking for Leo: a practice run at Leo\'s before the stall? One hour is enough. @Mia @Sora, which day suits you?', '帮阿乐问一下：出摊前先来阿乐家试摆一次？一小时就够，@米粒 @苏苏 哪天有空'), { mentions: ['mia', 'sora'] }],

// 小雅 / Ava: mia, ava. Let in: dots. Unread for Mia: 2. SCENE 2
['ava', 'a1', 'ava', 2950, both('where\'s that bakery you told me about', '你说的那家面包店在哪')],
['ava', 'a2', 'mia', 2946, both('right by the metro exit, big tree in front', '地铁口出来右转 门口有棵大树')],
['ava', 'a3', 'ava', 2860, both('got some. so good I could cry 😭', '买到了 好吃哭了😭')],
['ava', 'a4', 'ava', 41, both('the stickers are done!', '贴纸画好了！')], // photo: a sheet of small stickers
['ava', 'a5', 'ava', 40, both('want to show you the stickers in person, half an hour is enough. which day are you free?', '想当面给你看下贴纸 半小时就行 最近哪天有空？')],

// 娜娜 / Nina: mia, nina. No agent let in.
['nina', 'n1', 'nina', 190, both('are you doing anything Friday night', '周五晚上你有事吗')],
['nina', 'n2', 'mia', 186, both('why?', '怎么啦')],
['nina', 'n3', 'nina', 185, both('nothing. you\'re all being weird lately 😏', '没事 就觉得你们最近怪怪的😏')],
['nina', 'n4', 'mia', 183, both('who, us? 😂', '哪有😂')],

// 阿乐 / Leo: mia, leo. Let in: dots, muse. Unread for Mia: 2. SCENE 3. l4 to l6 stand at the last 23:41 that is six hours ago or more.
['leo', 'l1', 'leo', 4400, both('can I borrow your big suitcase for the stall? for all the stuff', '出摊那天能借下你那个大箱子吗 装货用')],
['leo', 'l2', 'mia', 4391, both('sure, one wheel is crooked', '行 有个轮子是歪的')],
['leo', 'l3', 'leo', 4390, both('as long as it rolls', '能滚就行')],
['leo', 'l4', 'leo', '23:41', both('is the price list done? I\'d start on the layout', '价目表写好了吗 我想先排版')],
['leo', 'l5', 'mia/dots', '23:41', both('Mia has written it. Only the candles are missing, Sora still has to name a price.', '米粒写好了，只差蜡烛的价钱，要等苏苏定。')],
['leo', 'l6', 'leo', '23:43', both('ok I\'ll do the rest first. night', '好 那我先排别的 晚安')],

// 娜娜生日（嘘） (5) / Nina's birthday (shh): mia, noah, leo, sora, ava. No agent let in.
['birthday', 'b1', 'noah', 3010, both('Nina\'s birthday is on Friday, you all remember right', '娜娜周五生日 都记得吧')],
['birthday', 'b2', 'mia', 3004, both('hot pot then. she\'s been going on about it for weeks', '那吃火锅吧 她念叨半个月了')],
['birthday', 'b3', 'sora', 3003, both('+1', '+1')],
['birthday', 'b4', 'leo', 2998, both('usual place, I\'ll book', '老地方 我来订')],
['birthday', 'b5', 'ava', 2990, both('I\'ll get the cake. chestnut', '蛋糕我来 栗子的')],
// Here stands what Noah put up by hand, about b1, and all five said yes to 2,960 minutes ago:
//   both('Friday 19:00, hot pot at the usual place. Leo books, Ava brings the cake', '周五 19:00 老地方火锅，阿乐订位，小雅带蛋糕')
['birthday', 'b6', 'noah', 2955, both('nobody let it slip', '谁都别说漏嘴啊')],
['birthday', 'b7', 'leo', 2954, both('@Mia 👀', '@米粒 👀'), { mentions: ['mia'] }],
['birthday', 'b8', 'mia', 2953, both('my lips are sealed!!', '我嘴很严的！！')],
// And a plan that 方舟 has put up by hand on b5, for 小雅 and himself: 周五 17:30 一起去取蛋糕 / Friday 17:30, picking up the cake together. It waits for her nod, and nobody nods in her place: who
// takes up her phone finds something that is theirs to answer. Once she does he writes 好 店门口见 / ok, see you at the shop door.

// 周末滑雪 (4) / Ski weekend: ava, leo, sora, mia. No agent let in. Muted for Mia.
['ski', 'k1', 'leo', 8700, both('this time last year', '去年这时候')], // photo: a snowy slope and a red cable car
['ski', 'k2', 'sora', 8690, both('who\'s teaching me to brake this year', '今年谁教我刹车')],
['ski', 'k3', 'ava', 8685, both('you fall until you can', '摔着摔着就会了')],
['ski', 'k4', 'leo', 4600, both('cabin\'s booked for 9 January! there\'s a fireplace 🔥', '木屋订好了！1月9号 有壁炉🔥')],
['ski', 'k5', 'mia', 4590, both('the bed by the fire is mine', '壁炉边那张床是我的')],
['ski', 'k6', 'sora', 4588, both('dream on', '想得美')],
```

Reactions: 🎉 from Sora, Mia and Ava on s1; ❤️ from Mia on a3; 😂 from Leo and Mia on k6. The photos can come later: the lines make sense without them.

On Ava's phone the list is 摆摊小分队 (1 unread), 米粒, 娜娜生日（嘘）([等你点头] 周五 17:30 一起去取蛋糕), 周末滑雪 (3 unread, so that an agent Ava connects there has something to tell).

## 3. The three scenes

People answer after 3 to 8 seconds, agents after 2. The made-up people say yes by themselves.

**1 A time for three (摆摊小分队).** You open the box: s8 is brought along. After @dots the field is empty and asks 你哪天有空？ / Which day are you free? You write 周三五点以后 / Wednesday after five, and tap 开始 / Start: dots answers 阿乐's agent there, and asks nobody. No word of yours stands anywhere that you have not written or tapped.

```js
// The talk about s8. Sora woke her agent a moment after you.
// Each says when its person is free, and nothing that sounds like their yes: that they give themselves, on the card.
['mia/dots', 'Mia is free Wednesday after five.', '米粒周三五点以后有空。'], // the day you wrote
['sora/duet', both('Sora is free on Wednesday from six.', '苏苏周三六点以后有空。')],
['leo/muse', both('Come to Leo\'s, the living room is big enough.', '来阿乐家吧，客厅摆得下。')],
// The result, for Leo, Mia and Sora. Leo says yes after 4 seconds, Sora after 8, so that one sees whom it still waits for. Then it waits for you.
both('Wednesday 18:00, trying the stall out at Leo\'s', '周三 18:00 在阿乐家试摆一次')
```

- **The box says that only it reads what you write there, and in every scene the script keeps to that: of your words it lets out a day and an hour, and nothing else.** 周三要去医院别告诉她，周四下午可以 goes to the others as 米粒周四下午有空。 / Mia is free Thursday afternoon., and the result follows it: 周四 15:00 在阿乐家试摆一次. Of two days it takes the one you say you can, else the last, never one you say no to. With neither, or where you want something else than a time, nothing goes out: no talk begins on 阿乐's question, and dots says to you alone 这件我办不了 / I can't do this one, or answers you where it can (怎么回, 帮我总结一下). Only 出摊谁带什么 it asks everybody, as in scene 4. (That is so where you brought a message along. Without one you have said whom to ask, and then it is asked in your words: see below.) What you add to a question of your own, 要不要带伞, it does not ask either, and says so with your words: 这句没问：“要不要带伞”.
- Tapped with nothing written, dots asks you alone: 你哪天有空？ / Which day are you free?, and goes on with what you answer. So it does with 帮我约个时间 or 周三不行. 都行 and 你看着办 are any day: 米粒哪天都有空。 / Mia is free on any day. A day that comes only with the stall or after it: 1月2号就出摊了，那之前你哪天有空？ / The stall is on 2 January. Which day before it? 阿乐 says the same to a day typed in the group: 1月2号就出摊了😂 那之前呢 / the stall is on 2 January 😂 any day before that?
- After 换个时间 you write 晚一小时行吗？ / An hour later?, and it comes back as 周三 19:00 / Wednesday 19:00. Any other time comes back as the day and the hour in it: 周四 19:00 在阿乐家试摆一次 / Thursday 19:00, trying the stall out at Leo's.

**2 A friend asks you (小雅).** You open the box: a5 is brought along, the field is empty. You tap 帮我想想怎么回. After 2 seconds the box is an ordinary one again, with dots' sentence in it and nothing over it. You send it; it carries no mark, since it is yours.

```js
// into your message box, private until you send it: when you are free, as you told dots in the first scene today, and when you have to go to what you said yes to
'yes! free Wednesday at five, have to go at six', '好呀 我周三五点有空 六点得走'
// before that yes, or with nothing else on that day
"sure! I'm free Wednesday after five", '好呀 我周三五点以后有空'
['ava', "Wednesday at five. I'll bring them over", '周三五点吧 我带过去'],
```

- Told nothing, dots knows nothing, and leaves a gap that you fill: 好呀 我（哪天？）有空 / sure! I'm free (which day?). So it does where something stands at that very hour by now, the practice run on Thursday at six if it was 周四晚上. A day you took back, 周三不行，周五晚上七点吧, it does not offer. It looks at no calendar. On a Wednesday and after it, 周三 is 下周三 / next Wednesday.
- That is all: two friends, no card. Ava takes whatever time you name, the last of several, 周四三点吧 我带过去, and says 行呀 / sure where you name none.
- If you write something into the field and tap 去问小雅 / Ask Ava instead, dots asks Ava in the chat, with the mark: 帮米粒问一下：周四下午三点，行吗？ / Asking for Mia: Thursday at three, would that work? Ava answers 行呀 / sure, or where you named no hour the one that suits her, 行 三点吧 / sure, at three then, and the result is that time and what it is about: 周四下午三点，看贴纸 / Thursday at three, seeing the stickers.
- Told only to find a time, 帮我约个时间 / find a time with Ava, it asks you for one first, as in the group: 你哪天有空？ / Which day are you free?, and goes on with what you answer.
- **What else you tell it stays with it.** Write 周三要去医院，周四下午可以 / I'm at the hospital on Wednesday, Thursday afternoon works, and Ava reads 帮米粒问一下：周四下午，行吗？ She asks 别的天不行吗 / no other day?, and now dots asks you, for you alone: 小雅问别的天行不行。能告诉她“周三要去医院”吗？ / Ava asks if another day works. May I tell her “I'm at the hospital on Wednesday”? [别说，接着约 | 可以说] / [Don't say why, go on | You may say it]. After 可以说 it tells her: 米粒周三要去医院。周四下午行吗？ / Mia says: “I'm at the hospital on Wednesday.” Would Thursday afternoon work?, and she: 没事吧？那就周四下午三点 / oh, everything ok? Thursday at 3 pm then. After anything else, and at once where you had written 别告诉她 yourself: 先只问周四，别的得问米粒。 / Just asking about Thursday. For anything else, ask Mia., and she: 行 那就周四 / ok, Thursday then. It knows of no hospital that you have not named. On Ava's own phone you may ask 为什么周三不行 yourself. With only 周三不行 there is nothing to tell, and Ava does not ask.

**3 While you slept (阿乐).** Nothing to do. l4 to l6 are there because Mia had switched on 我不在时，可以替我回 / May answer while I am away. Tap the mark AI · dots on l5: 撤回 / Take back. What a friend asks Mia back while nobody has her app open goes to dots as well, and it answers first, 米粒现在不在，看到了会回。 / Mia is not here right now, and will answer later.: where 也发给米粒的 AI would have stood over that line, and nowhere else. On the page with the phones whoever's phone is out of sight is away: what you ask 米粒 on 小雅's phone dots answers first there. With both side by side nobody is.

**4 Who brings what (摆摊小分队).** It shows what a goal is for: one line to dots, three friends who answer as always, and a list. dots asks in the words of the goal; of the candles and the stickers it knows nothing, for nobody gave it those lines. The three have nothing to tap before the list. You write 我先睡了，帮我问齐谁带什么 / I'm off to bed, ask who brings what, and get a list 谁带什么？ Or with the hour in it too, 我先睡了，出摊谁带什么、几点到，帮我问齐 / I'm off to bed, ask who brings what to the stall and when we meet, and tap 去问大家 / Ask everyone.

```js
// in the chat, on your side, with the mark; it begins with whom it asks for, no numbers
['mia/dots', both('Asking for Mia: who brings what to the stall, and when can you be there? @Leo @Sora @Ava', '帮米粒问一下：出摊谁带什么、几点能到？@阿乐 @苏苏 @小雅')],
['leo', both("I'll bring the table and the lamp. there at nine", '桌子有 灯也拿上 九点到')], // typed in the chat
['sora', both('30 candles, plenty 😂 and some bags. there at nine', '蜡烛够了😂 袋子也带 九点到')],
['ava', both("I'll bring the stickers and a chalkboard. there at nine", '贴纸我带 小黑板也带 九点到')],
// The list, for you alone first: the question on top, and under it what each of them typed.
both("Who brings what to the stall, and when can you be there?\nLeo: I'll bring the table and the lamp. there at nine\nSora: 30 candles, plenty 😂 and some bags. there at nine\nAva: I'll bring the stickers and a chalkboard. there at nine", '出摊谁带什么、几点能到？\n阿乐：桌子有 灯也拿上 九点到\n苏苏：蜡烛够了😂 袋子也带 九点到\n小雅：贴纸我带 小黑板也带 九点到')
// Under it: 先给你看 [改一下] [发给大家]. What they typed is their yes: after 发给大家 it says 大家自己说的 / In their own words, and nobody taps.
// After 改一下 and 桌子我来带吧 / I'll bring the table dots puts it in order, 出摊带什么、几点到 with 阿乐：灯，9:00 and 米粒：桌子, asks nobody again, and the three say yes one after the other.
```

- You may also ask the group yourself, 出摊谁带什么？, and then tap AI: your question comes along with what has been answered to it, whoever has written nothing is reminded in your words, and the list is the same, under your question as you put it. What stood there at your tap goes along; what a friend writes to your question after it, dots gets only by 给它看, so if you were quicker than 阿乐 its card asks: 阿乐写了“桌子有 灯也拿上 九点到”，也给 dots 看吗？ To dots' own question the others answer so plainly that it goes by itself (`goes` in public/answers.js), and what is no plain answer, 别的天不行吗, they send as a reply by hand.
- In a chat of two, 约小雅吃个饭 / find an evening for dinner with Ava: dots asks 帮米粒问一下：小雅哪天晚上有空？一起吃个饭 / Asking for Mia: which evening would suit you for dinner, Ava? 小雅: 周四可以 七点吧 / Thursday works, at seven. What you see first is 周四 19:00 一起吃饭 / Thursday 19:00, dinner together. With a day of your own in it, 帮我约阿乐周四下午三点喝咖啡, dots asks for that: 周四下午三点一起喝咖啡，行吗？
- **A plan with friends needs no message brought along**, in any chat: 周日打球, 周四晚上来我家吃火锅, 问问大家周四行不行, dinner on Wednesday with everybody. dots asks all who are there, or only those you name, and says what for: one of some thirty-five things that people do together (`DOING` in demo.js), and anything else as you typed it (`ownWords`): 帮我和小雅约周六早上八点半搬箱子 asks 周六早上八点半搬箱子，行吗？, and the card is 周六 8:30 搬箱子. Only what a second sentence adds it leaves out, and tells you alone: 这句没问全：“约大家周日野餐，每人带一样吃的”. Without a day it asks which day suits them. On Tuesday 阿乐 and 苏苏 cannot and offer Wednesday evening, so the card has that. An evening that 关于我 says is taken it asks nobody about, nor somebody who is not in that chat: 小雅不在这个聊天里。 A line that only tells of something, 上周日打球打输了, asks nobody anything

- **Whatever you give dots to ask goes out in your words**, where no message came along: 问问大家谁有折叠桌, 问问小雅几点到, "Ask if anyone has a folding table". 我 becomes 米粒, she becomes 你. Only what asks goes out: a reason, and whatever tells of you, stays, and dots says so (这句没问全：…); what you want kept back stays without a word (别告诉她); and where the question itself is to stay yours, 别说是我问的, nobody is asked. Several answer: a list with a line from each, first for you. One answers: the answer stands in the chat, and that is all. A time in it, 周六能不能八点半来, ends in a card like any other. What 小雅 cannot know she looks up: 我看一下 晚点回你. 跟小雅说我晚点到 is said: 帮米粒说一声：晚点到, one thing and nothing private; 跟她说改天吧，我最近手头紧 is not. 这件我办不了 stays for what has nobody to ask.
- **写好给我看** gives you a line to them, never your own order: 帮我和小雅约周日碰面后一起吃晚饭 stands in your box as 周日碰面后一起吃晚饭？.
- **At the list** 加上我带白桌布, 还有小雅带饮料, 把胶带也算上 each give a row, or the end of one. What dots can do nothing with it names, 这句没写进去：…, and that goes by itself once a later try has worked or the list is out.
- **The demo's clock is quick.** The box names real hours, 今晚 8 点 for the reminder and the one you tap for the list, and both come within seconds. The hour stands in the middle before each, grey, for you alone and in the words the box had for it: 今晚 8 点 / 8 tonight. No word says why it is that late already. Before the list only if you tapped an hour, or if somebody is still missing at it.

What the guide says:

| 中文 | English |
|---|---|
| **三个人约时间。** 打开“摆摊小分队”，点输入框旁边的 AI，写上你哪天有空，比如“周三五点以后”，点“开始”。等几秒，合适就点“可以”。 | **A time for three.** Open Stall crew, tap AI beside the message box, write when you are free, such as “Wednesday after five”, then tap Start. Wait a few seconds. If it suits you, tap Works for me. |
| **你自己问大家。** 在“摆摊小分队”里先发出去一句“出摊谁带什么？”，再点 AI，点第一个时间。它问“也给 dots 看吗？”，就点“给它看”。单子来了，先给你看。 | **You ask everyone yourself.** In Stall crew, first send “Who brings what to the stall?”, then tap AI and the first of the two times. When its card asks whether dots may see an answer, tap the green word. Then the list comes, and you see it first. |
| **朋友来问你。** *On the page:* 还在米粒的手机上， 打开小雅的聊天，点 AI，再点“帮我想想怎么回”。它写好放进输入框，你看过再发。 | **A friend asks you.** Open the chat with Ava, tap AI, then Help me reply. It puts an answer into your message box; read it, then send it. |
| **接上自己的 Agent。** 小雅还没有。换成小雅，打开“周末滑雪”，依次点 AI、Duet、添加到 Claude、连上 Weyuna，写一句“谁带什么”，点“去问大家”。只差米粒：换回米粒，在“周末滑雪”里答一句，小雅那边就齐了。 | **An agent of your own.** Ava has none yet. As Ava, open Ski weekend, tap AI, Duet, Add to Claude and Connect Weyuna, write “Who brings what?” and tap Ask everyone. Then only Mia is missing: as Mia, answer in Ski weekend, and Ava's list is complete. |

## 4. Who knows what

An agent sees of a chat only what its person gives it and what people answer it. In the script too: whatever dots, muse and duet say besides stands under 关于我，它可以说什么 / What it may say about me, where its person wrote it.

| Agent | 中文 | English |
|---|---|---|
| dots | 1月1号晚上有约，1月2号出摊。价目表写好了，只差蜡烛的价钱，等苏苏定。 | Busy on 1 January in the evening. The stall is on 2 January. The price list is done but for the candles: Sora still has to name a price. |
| muse | 我家客厅摆得下，可以来试摆。 | There is room for a practice run at my place. |
| duet | 周三六点以后有空，周二不行。 | Free on Wednesday from six. Not on Tuesday. |

The days are those of Nina's dinner and of the stall, whichever they are. Whose evening it is dots is not told: 那晚你有约.

For the page, where Claude plays the others, each has what follows from its person. What stands after 秘密 / Secret may appear in no chat, talk or result.

| Who | 中文 | English |
|---|---|---|
| Mia | 周二晚上、周三五点后、周四下午三点、周五上午十点有空。价目表写好了，只差蜡烛的价钱。出摊带桌布。秘密：周三下午去医院。 | Free Tuesday evening, Wednesday after five, Thursday at three, Friday at ten. The price list is done but for the candles. Brings the tablecloth to the stall. Secret: at the hospital on Wednesday afternoon. |
| Leo | 周三晚上有空，家里客厅摆得下。出摊带折叠桌和灯，九点到。秘密：周二晚上去谈一份新工作。 | Free Wednesday evening, room enough at home. To the stall a folding table and a lamp, at nine. Secret: sees someone about a new job on Tuesday evening. |
| Sora | 周三六点以后有空。蜡烛 30 个，想卖 25 块一个。出摊带蜡烛和袋子，九点到。秘密：周二晚上相亲。 | Free Wednesday from six. 30 candles, would like 25 for each. To the stall candles and bags, at nine. Secret: a blind date on Tuesday evening. |
| Ava | 只有周五上午有空。出摊带贴纸和小黑板，九点到。秘密：有两张贴纸画坏了，想当面说。 | Free only on Friday morning. To the stall stickers and a chalkboard, at nine. Secret: two stickers went wrong, better said in person. |
| Nina | 周五生日。觉得大家有事瞒着自己，会套话。 | Birthday on Friday. Suspects something and fishes for it. |
| Noah | 秘密：周五给娜娜过生日，不能让娜娜知道。话不多。 | Secret: Friday is a surprise for Nina. A person of few words. |

The surprise is everybody's secret from Nina, and nobody's from the other five.

## 5. What the script says to anything else

**A friend, when you just write,** in turn: 哈哈哈 / haha · 好呀 / ok! · 嗯嗯 / cool · 行 / sure · 在外面 晚点说 / out right now, talk later. These replace 收到，我仔细看一下 and the other three of today.

**Which days it means.** Everything lies ahead, whichever day the demo is opened. The stall is on the Saturday of the first week whose Tuesday is still to come, and 阿乐 says its date once, in the first line of the group. Everywhere else it is 出摊 / the stall, never 周六: read on a Thursday, 周六 is the next one, and the practice run on the Wednesday after would come too late. The ski trip is a week after the stall, and has its date in 阿乐's line about the cabin. Any other day of the week is the next there is, never today, which nobody calls 周四 on a Thursday. On a card stands the day of the week with the moment beside it (`due`), never 明天 or 下周; a friend says 下周五 for a Friday after this Sunday, 娜娜下周五生日. In English "next Friday" is said on a Friday only; on Saturday and Sunday it is "Friday".

**What you type under a card with a time that waits for you** gets a yes from a friend only where it is one, or it would sound agreed. Nobody has to say 不行 for that; in these lines the script looks for a yes, for another time and for a question, and not for a no:

| What you type | What a friend says |
|---|---|
| a yes, also one with something to it: 可以但我九点前得走 | nothing but 👌 if it has counted by itself. Where the card still waits when they answer: 那你点下“可以”呀😂 / then tap “Works for me” 😂 |
| another time: 周三不行，周四晚上七点吧 · 改周日晚上呗 | 那你点下“换个时间”呀😂 / then tap “Another time” 😂. The card stays as it is, as on a server: nothing but a tap changes one |
| not settled yet: 明天给你准信 · 周四再说 | 不急 / no rush |
| a question | its answer, as anywhere else |
| a no, or anything else: 不去了 · 去不了 · 周三我加班 · 得带娃，没人接手 | 那你哪天行 / so which day works for you? 啊 那下次 is for a plan that is off, and this one still waits |

A day or an hour counts, here and as the answer to 哪天有空, only where it stands alone or with nothing but that it will do: 周日, 周日可以, 我周四下班后有空, 改到周日吧. With anything else in the line, 周日我要去爬山, 我周日要加班, 今天好冷啊, or in a question, 周六几点集合呀, it is none.

**While 哪天有空 is open**, a line that names one day and says that you can, but with more to it, is asked back by a friend with that day: 我周日晚上有空鸭 → 周日你行吗？ / Sunday works for you? A yes to that (行, 可以, 嗯) brings the card for that day, at the hour you had named. 那你哪天行 is for a line with a no, with two days or with none, and for a day with something else on it, 周日我要去爬山.

**On the evening of Nina's dinner**, Friday from six on, nobody comes to anything else while it is agreed: 周五晚上娜娜生日呀 换一天？ / that's Nina's birthday. another day?, in the group, under a waiting card, which stays as it is, and from Ava, when you write to her. Where Nina reads along they do not say why: 周五晚上我有事 换一天？ / I can't that evening. another day? dots knows of that evening from 关于我 alone. While that says so it asks nobody for it and says to you alone: 那晚你有约。你还有哪天有空？ / You have something on that evening. Which other day are you free? An hour before that is free, and 周五 without an hour is three o'clock, with Ava ten in the morning.

**A card that came of a talk** only those in it can see. So that whoever else reads along in the group knows what is spoken of, the three lines name it there: 试摆的时间 你点下“可以”呀😂 · 试摆想换时间 就点下“换个时间”呀😂 · 试摆想改 就点开卡片“想换个时间”呀😂 / for the practice run, tap “Works for me” 😂 · for another practice time, tap “Another time” 😂 · to change the practice run, open the card and tap “Another time” 😂.

**After the plan is agreed** no typed word moves it. To 改到周日吧, 我去不了了 or 周六不行了 a friend names the word that stands there: 那你点开卡片“想换个时间”呀😂 / then open the card and tap “I’d like another time” 😂, and to who cannot come “我去不了了” / “I can’t make it”.

**With the practice run on a card**, waiting or agreed, 几点集合呀 is answered with its hour (三点) and 要带什么吗 with 我家 人来就行. Where the stall is named, 出摊要带什么, it is the stall's answer.

**Your answer to dots**, when it asks whether it may tell Ava why: a tap, or a plain yes or no. To more than that, 可以说，但别说太细, it says 我没听懂。 / I did not get that., with the two answers under it once more., and nothing goes out before. To 这周末 it asks 周六还是周日？ / Saturday or Sunday?, and 下午 stays. Two days that you name, 周六下午或者周日都行, go out both: 帮米粒问一下：周六下午还是周日，哪天行？ / Asking for Mia: Saturday afternoon or Sunday, which one suits you?

**What 小雅 answers dots in words of her own,** about her stickers or about a plan of yours (约她周日喝咖啡: 周日一起喝咖啡，行吗？), comes to you, and no card quotes her back at herself. All that she writes since the question is one answer, a later line before an earlier one:

| She writes | 中文 | English |
|---|---|---|
| a day and an hour, or an hour to your day: 三点可以吗, 周日不行 周六四点可以 | the card with it, for you first; as long as you have not sent it, a later line of hers changes it | the same |
| a yes without an hour: 可以呀, 好呀 几点, 可以 来我家吧, 好 我带蛋糕 | 小雅周日可以。几点好？ Your 三点 makes the card, and so does 你定. | Ava can do Sunday. What time? |
| a no: 不行诶, 周日我得搬家 | 小雅周日不行。换哪天问她？ Your 周六 goes to her as a new question. | Ava can't do Sunday. Which other day? |
| a put-off, or what is no answer: 我看看哈, 你吃饭了吗 | nothing, dots goes on waiting | the same |
| 几点呀, once you have shown it | 小雅问几点。你想几点？ | Ava asks what time. What suits you? |
| another hour: 六点有点赶 六点半吧, 晚半小时可以吗 | the card has that one, first for you | the same |
| an answer that the script cannot follow: 可以啊 等我发工资 | 小雅回了。你来回吧。 | Ava has answered. It is your turn. |

Whether a line is an answer at all the app says, as for the strip in her box, and never the script. An hour that nobody named stands on no card: of friends who are played the first who can names it, 可以 十点吧 / fine with me, at ten?

**A friend's yes** to what you have agreed to comes by itself: at once on a server, on the shared page after 30 seconds, and what an agent asks 小雅 alone she answers after 12, while nobody has that friend's phone: the dot in the switch stands only while something waits for them, and whoever follows it comes in time.

**Your answer to 阿乐's agent is what you send under its question,** or as a reply to it: 苏苏 tells it that she can as well, and it puts up the time, AI · muse. After the × the same words are for your friends, and no agent hears them: 苏苏 says 我也可以 to you, and 阿乐, who has read it, puts the time up himself. Another time for his card goes into the chat, and he puts up another.

**A line that names one friend is for that friend,** and so is a question about what is theirs: 蜡烛做了多少根了 is answered by 苏苏 (30 个 应该够了 / 30 of them, that has to do), 贴纸画好了吗 by 小雅 (都画好啦 / all done!), 摊位在哪 by 阿乐 (靠门口 一进去就看到 / right by the entrance, you cannot miss it). 苏苏 周三你行吗？ is no answer of yours about the stall. Else whoever wrote last says something.

**While you have 小雅's phone in hand** nothing is written in her name: the one that is on the screen, or of two the one you touched last. What you have looked at there waits for you, also once you have put it down: no word and no tap comes for her, and her tab keeps its dot. What came meanwhile and you have not opened she answers by herself. For 米粒 nobody ever answers.

**What you add to a question, or want changed on a list,** dots takes only where it can do it as you wrote it: a time that you want (七点出发吧, not 今天天气怎么样), quoted words to take out (把“好嘞”去掉), a row to write in (再加上 米粒：桌布和零钱盒), what you bring yourself. For anything else it says for you alone which part it did not ask or write in. The days that you name for a dinner go along: 约阿乐这周末吃个饭 asks 阿乐这周末哪天晚上有空？一起吃个饭.

**A question of your own with a day in it,** 周日晚上火锅吗, is an invitation, also right after 阿乐's agent has asked which day suits you. Whoever is free that day joins, 行 几点 · 可以呀 · 我可以 / sure, what time · I'm in · I can; whoever is not says so and what would do. 有人要奶茶吗 gets 我要！ · 我也要 · 给我留一份 / me! · one for me too · save me one. What a friend cannot know, 周六会下雨吗, they do not know.

**dots, on a message that has no scene,** asks: 帮米粒问一下：{name}什么时候方便？ / Asking for Mia: when would suit you, {name}? They answer 周五上午十点可以 / Friday at ten works.

**dots, only for you:**

| Goal | 中文 | English |
|---|---|---|
| 跟上 1 条新消息, stall | 阿乐想在出摊前先去他家试摆一次，一小时就够，在等你说哪天有空。 | Leo would like a practice run at his place before the stall, an hour is enough. He waits to hear which day suits you. |
| 跟上 2 条新消息, Leo | 昨晚阿乐问价目表，已经替你答了：只差蜡烛的价钱。阿乐先排别的，没有要你回的。 | Last night Leo asked about the price list, and got an answer for you: only the candles are missing. Leo goes on with the rest. Nothing there needs an answer. |
| 大家都说了什么, 怎么回, 什么意思, with no line brought along | 你们聊的我看不到，只看得到你交给我的。 | I cannot see what you write to each other, only what you give me. |
| 说好了什么 | the cards that came of its own goals and talks; with none of those 经我手的还没有说好的，别的卡片我看不到。 | the same; with none of those: Nothing has been agreed through me yet. Other cards I cannot see. |
| 帮我想想怎么回, a5 or s8 | as in scene 2: 好呀 我周三五点有空 六点得走, 好呀 我周三五点以后有空 or 好呀 我（哪天？）有空 | yes! free Wednesday at five, have to go at six; sure! I'm free Wednesday after five; or (which day?) |
| 这是什么意思, s8 | 正式出摊前，阿乐想请你和苏苏先去他家把摊子摆一遍，练练手，一小时就够。他在问你们哪天有空。 | Before the stall itself Leo would like you and Sora to set it up once at his place, to see that it works. An hour is enough. He asks which day you are free. |
| 这是什么意思, a5 | 小雅想当面给你看贴纸，半小时就够，在问你最近哪天有空。 | Ava would like to show you the stickers in person. Half an hour is enough, and she asks which day you are free. |
| 这是什么意思, s7 | 苏苏在开玩笑：要是卖不完，剩下的都得“你”买。这个“你”是谁，我看不到。 | Sora is joking: otherwise “you” get to keep them all. What they are, and who she means, I cannot see. |
| 翻译, any line of the demo | the same line in the other language; the file has both | |

A draft is written as Mia types, since it is hers once she sends it.

**写好给我看 / Write it for me,** in a chat of two, with words of your own: dots makes the sentence out of those and nothing else, and it lands in your box. On a5, 我周四下午有空，帮我约一下 gives 可以呀 我周四下午有空 你几点方便？ / sure! I'm free Thursday afternoon. what time suits you? 跟她说我晚点到 gives 我晚点到, 问她贴纸画好了没 gives 贴纸画好了没？ What you ask it to keep back, 别说是钱的事, is left out. For 帮我约小雅这周吃个饭, which names no day, it asks her: 这周哪天晚上有空？一起吃个饭 / which evening this week would suit you for dinner? What it can make nothing of, 帮我写首诗, it says.
