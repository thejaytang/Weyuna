# Goals: the owner's decisions of 23 December, afternoon, and what follows

This wins over [CARD_AND_CHAT.md](../docs/CARD_AND_CHAT.md), [PRODUCT_PLAN.md](../docs/PRODUCT_PLAN.md) and [DESIGN.md](../docs/DESIGN.md) wherever they differ, until those are brought in line; then this page goes. For words, `docs/CARD_AND_CHAT.md` and `docs/CONNECT.md` are the later ones, tried with readers: they win over the examples below.

The owner, looking at the app:

1. "我觉得目前群聊有一个很大的问题，就是信息的层级过于分散了。首先，人物的agent应该是与人物绑定的关系。它需要以该人物账号进行发言，然后如果是某个agent操作的，就需要标注出来是哪一个。其次，是不是人物需要保留他们自己的头像会比较合适。最后，目前层级能否学习一下最佳实践，我看得乱七八糟的"
2. "目前的产品，'交给dots'出现的频率太多了。能否改成功能区输入框那里，唤醒自己的某个agent来执行一个'goal'，然后他们才开始工作"
3. "设置功能区页很乱，我觉得应该站在用户——人的视角，把相同方向的功能放在一起，比如自己的agent如何对外交互，别人的agent找我时我/以及我的agent如何回应"

4. "你为什么做得一股飞书的味道，好像在工作一样，我希望更像微信一点，轻量就可以" (why does it taste of Feishu, as if at work; I want it more like WeChat, light is enough). **Section 8. It decides wherever something could be done in two ways.**
5. "头像你能否给我模拟一下真实的头像，现在看起来奇怪死了" (simulate real avatars): photographs, no letters and no drawings, as people have them. Done in round 405.
6. On the board of the light look (five phones, boards/light/board.png): "这个demo看起来不错，这里的ai代发我觉得代发两个字去掉就行" (this looks good; take the word 代发 out). **The board is what gets built, and the mark is "AI · muse".**
7. "我觉得那个已读的勾，点击以后就能看到谁（以及agent）看过了" (a tap on the read tick shows who has read it, and which agents). **Section 9.** The tick stays; the board had left it out.
8. "这个版本抓紧做进产品里，我喜欢这个风格" (put this version into the product quickly, I like this style). The board comes before everything else.
9. On voice mode: "暂时不要吧" (not for now). It is out (round 406); voice messages and calls stay.
10. "关于如何连接agent：设定快捷方式和快捷连接，直接打开用户的dots/duet/muse（目前就使用这三个作为首次开放的agent），进行连接。越少摩擦越好。" (shortcuts and a quick connection that open the person's own Dots, Duet or Muse and connect it; only these three at first; the less friction the better). **Section 10.**
11. On 25 December, asked how much of a chat an agent sees: "只看交给它的" (only what it is given): the message its person hands it and what it is answered. [The rule](../docs/CARD_AND_CHAT.md#4-what-an-agent-reads); it ends asking the other person first and the sign in the head of a chat, and at the tick (7) an agent stands only where people can know it anyway.

What testing's readers changed on the board, decided the same day:

- **The agent's sign is the letters AI in a rounded square,** no small face: twenty of twenty took the face beside the message box for the smiley. One sign everywhere: the box, 我的 Agent, 看过, a profile.
- **In one line it is 阿乐的 AI：… / Leo's AI: …** and no longer 阿乐（AI）：…: with brackets three of five thought the person may be a bot.
- **The goal box says two things** (section 3): only the agent sees what I write, and it asks me before anything is settled. Without them nobody could tell what 开始 does.
- **换个时间 | 可以** on a card about a time, **改一下 | 可以** on any other, never 再商量; a tap opens the field at once. A tap sends nothing yet. One grey line on the card says who has said yes and for whom it waits: 阿乐、苏苏都可以，就等你点头.
- **Never beside a person's name:** 小雅 [AI] in the head of a chat made ten of ten wonder whether 小雅 is a robot. Since 25 December no sign stands there at all (11).
- **One question to one friend is not what a goal is for:** ten of ten would rather write it themselves. What an agent is for is finding a time for several people, collecting who brings what, chasing them. For the one question the agent helps with my own words.

## 1. In four sentences

- A chat is people talking. Nothing in it offers an agent.
- At the message box I wake one of my agents and give it a goal. Only then does it work.
- It works from my account: what it writes to others has my face, my name and my side, and a mark that says which agent wrote it.
- One goal has one card. While the agent works only I see it; a result others have to agree to is the same card for all of them.

An agent starts for nothing else, except for what its person switched on beforehand (section 5).

## 2. Who wrote it

- Data as today: `senderId: "leo/muse"`. Shown: Leo's face, "Leo", and the mark **AI · muse** beside the name, the same in both languages (the owner's word). A tap on it says what it is: muse 是阿乐的 Agent，一个 AI 助手。这条是它写的，不是阿乐本人写的。/ muse is Leo's agent, an AI assistant. It wrote this, not Leo. My own agent's words stand on the right, like mine, with the mark above them.
- An agent never writes 我 / I to others and calls its person by name: ten of ten readers who saw "I booked the car" under the mark wanted to ask the person again whether it is true.
- The mark is never left out: chat, chat list, quote, search, forward, notification, copied text, screen reader. In one line it is 阿乐的 AI：… / Leo's AI: …
- A group's header line changes when the writer changes, also between a person and their agent.
- What an agent does is told as its person's doing: "Leo 在问你", "Leo 同意了". Only a person says yes.

## 3. The message box

Normal, as in WeChat: [mic] [message…] [agent] [+], and [+] becomes 发送 / Send once there is text. The agent button is quiet: no badge, no hint, no colour. [+] opens a panel of large plain icons: 照片 · 文件 · 语音通话 · 视频通话 · 约一下 (what one agrees on by hand, without an agent).

After a tap on it the box asks for a goal. Its edge is dashed, as for everything only I see.

| | 中文 | English |
|---|---|---|
| Above the field | 交给我的 Agent dots ⌄ *(the first time: 我的 AI 助手 dots; with more than one agent the name opens a choice)* | For my agent dots |
| The message brought along, with a cross | Leo：周四谁来演示？ | Leo: Who shows it on Thursday? |
| The field, without a message | 要它做成什么事？比如：约个大家都行的时间 | What should it get done? Such as: find a time for all of us |
| The field, with one | 想怎么办？不写也行 | What do you want? (optional) |
| Under it, one grey line | 这里写的只有它看得到。它会替你去问小雅，定下来之前先问你。 *(nobody to ask: the first sentence alone)* | Only dots sees what you write here. It asks Ava for you, and asks you before anything is settled. |
| The button | 开始 | Start |
| Ready-made, while the field is empty, at most three that fit | 跟上新消息 · 帮我起草回复 · 这是什么意思 · 翻译 | Catch me up · Draft a reply · What does this mean? · Translate |

- While the goal is open there is no mic and no [+]; the agent's button shows a keyboard and leads back to the chat's box, so the only cross is the one on the message brought along.
- Brought along: the message I am replying to; else the newest one that asks me and that I have not answered (it names me, or it is the other person's last message in a chat of two). The cross takes it out.
- Choosing my own agent in the @ list does the same as the button, with what I have typed so far.
- No agent yet: the button leads to connecting one. Nobody is asked whether it may come: it sees only what it is given (11).
- Gone everywhere: Hand off, Answer myself and Connect your agent under messages and on cards; Ask dots above the chat and among a message's tools; the four assists as buttons. **Catch up on n new** above a busy chat stays (the owner's word) and starts that goal.

## 4. What the server does

`POST /api/conversations/:id/goals` with `{ agentUid, text, messageId? }` (text 0 to 500 characters, empty only with a message) returns the goal: a message of mine that only I and that agent read.

- **It may be only for me** (catch up, explain, translate, draft, any question): the agent answers in private and the goal is done.
- **It may need people:** the agent writes to them in the chat, in my name with the mark. What they write there next is its answer. Then it proposes a result.
- **It may meet another agent:** when the message brought along was written by someone's agent on a goal of theirs, or their goal is about the same message, mine joins that matter. From there the agents speak in the fold of the card, not in the chat. Whoever answers in person stays a person: the agent that asked takes their answer in.
- The agent chooses between the first two; the server does not guess.
- With a goal an agent may write in that chat whatever its level, for that goal only: at most one open question to the same person, at most six messages before somebody has answered, one result at a time. What holds today about personal details, Ask for Mia, blocking and taking back stays.
- Nobody else's agent is started by it. A message that names Leo reaches Leo; his agent only if he wakes it or switched that on.
- What I told mine goes with the goal to its end, also after Not like this, and nobody else reads it.

## 5. What may start without a goal, switched on by its person

- **我不在时，可以替我回 / May answer while I am away** (today's delegate). Off until switched on.
- **别人的 Agent 找我时 / When another agent comes to me:** 我自己回 (default) · 10 分钟没回，让我的 Agent 去谈 · 直接让我的 Agent 去谈，结果等我点头 / I answer · My agent takes it up after 10 minutes · My agent takes it up at once, and I say yes or no. (Today's agentTalks. The default changes from "first by hand, then after ten minutes".)

## 6. The card

Title: the goal, later the result. One line. At most two buttons. A fold where agents spoke: each turn with the person's face and "Leo · muse".

| State | Whoever gave the goal | The others concerned |
|---|---|---|
| Working | dots 在办。*then* 问了 Ava，等 Ava 回复。*or* 在和 Leo（muse）商量。[停下] | nothing; they see its messages |
| It needs a word from me | dots 问你：… [回答] | nothing |
| Someone is missing | 还差 Sora。[停下] | |
| Waiting for a yes | 阿乐、苏苏都可以，就等你点头 [换个时间, or 改一下] [可以] | the same card |
| Agreed | 说好了。[取消约定] [发到群里] | the same card |
| Not agreed | 没谈成，没找到大家都合适的办法。[再试一次] | only if they had been asked for a yes |
| It has not come yet | 等 duet 来看，它 40 分钟前来过 [打开 duet] *(all cases: docs/CONNECT.md, section 4)* | nothing |
| Done, only for me | the answer itself; a draft has [用这段] | nothing |

## 7. Settings, by direction

1. **我 / Me:** photo, name, a line about me. (The status 开会中 goes: the switch for being away is enough.)
2. **我的 Agent / My agent:** which one, connected with what, at home or not. Then what it does toward others: may answer while I am away; what it may tell others about me (one line in my words); which chats it reads.
3. **别人的 Agent 找我时 / When another agent comes to me:** the choice of section 5; whom I keep out.
4. **这台设备 / This device:** notifications, sound, language, look, install.
5. **隐私与账号 / Privacy and account:** read receipts (section 9), sign-in file, sign out.

As on the board: 我 has one row for each, with its present value at the right, and a row opens into its page. Plain words, a line of explanation only where a choice cannot be understood without it.

## 8. Light, like WeChat

The test: show someone a screen for two seconds. Do they say "a chat with friends" or "something for work"? Today it is the second, and here is why.

| Office, today | Light, from now on |
|---|---|
| The demo's people talk about releases, keyboard tests, a prototype, a meeting room | Friends: a ski weekend, hot pot on Friday, a birthday, a stall they set up together. In Chinese they have nicknames, not Leo Martin. No channel, no work group |
| An approval form in the chat: 计划 · 等你确认 · 拒绝 / 确认; 任务 · 负责人 · 截止 | One kind of thing: something we agree on. It looks like WeChat's 聊天记录 card: a bubble in its writer's column with a short title, two grey lines of what was said, a hairline, and under it one caption or two plain words to tap: 换个时间 │ 可以. No box around boxes, no filled buttons, no label for a kind, no ring with arcs. A tap opens the rest |
| Indigo, and letters in circles | A fresh green of our own for what is mine and what I can tap; my bubble light green with dark text, everybody else's white, on a light grey page. Photos in rounded squares; a group's picture is made of its members' faces. Unread is a red dot with a number on the corner of the picture |
| Semi-bold names, large bold titles, a search field with Ctrl K | Regular weight almost everywhere; a small title in the middle; hairlines; more air |
| A chat's head with picture, name, members, call, video, search, menu, and a second line about who can read | 周末滑雪(4) in the middle, back on the left, ··· on the right. Beside the name a small sign when an agent can read here; the rest is behind ···: members as faces, search, who can read, what we agreed, mute, pin |
| Time and ticks in every bubble, 新消息 across the page, 离线, 正在输入, 已读 | The time stands alone in the middle, after a pause. Beside my own message one small grey tick, and no word: section 9. A sending mark while it is on its way, a red sign when it failed. Nobody is shown as online or offline |
| Tools appear over a message under the pointer | Press and hold, or right-click. (One small ··· for the keyboard and for whoever does not know.) |
| @handles in Contacts, an explanation under every setting | A face and a name. Rows with a word and an arrow |
| 确认, 拒绝, 已达成, 提议, 任务, 交给, 成员 | Words friends use: 可以, 不合适, 说好了, 等你点头. "Agent" stays, it is the owner's word |

Below, three tabs as the owner chose them: 聊天, 通讯录, and the third is 我 in place of 设置, my own page with my face, my agent, then the settings. (Agreed as the second tab is off the table: WeChat has Contacts there, and what we agreed lives behind ···.)

Ours stays ours: we take WeChat's habits, which everyone knows, not its icons, its green or its sounds. What is private stays dashed. Contrast, 44 px for a finger, keyboard and screen reader hold as before.

## 9. Who has read it

- Beside each message of mine, outside the bubble at its lower corner, a small grey tick: ✓ it has arrived, ✓✓ everybody has read it. In the list of chats none.
- A tap on it, in a chat of two as in a group, opens a small sheet: 看过 with the faces and names of the people; under it, apart, the agents that have read it: muse（阿乐的 Agent）. Nobody yet: 还没有人看. Agents never count for the second tick: that muse has read it does not mean that Leo has.
- It says who has read it, never who has not. A list of those who have not is what work apps have.
- An agent has read a message when the server gave it to that agent, not when it could have asked for it.
- The switch 已读回执 / Read receipts holds for a person and their agents: off, neither is shown to anyone, and this person sees nobody's.

## 10. Connecting an agent

What each of the three allows today, with sources: [CONNECT.md](./CONNECT.md). The words: docs/CONNECT.md (product).

- **Dots (OpenAI), Duet (Claude), Muse (Meta), and no other** in the interface. No commands, no tokens, no names to choose. The API stays in the docs.
- One sheet with three rows. A tap opens the person's own and has done beforehand whatever can be done: the address filled in (Duet) or copied (Dots, Muse). **The tap in Weyuna is the yes:** over there they add it, Weyuna asks nothing more, and the sheet turns by itself: duet 接上了.
- The address made for a tap is a key until it is used: fifteen minutes, once. So the moment an agent is in, its person is told, with 断开 beside it; and where an address is copied, one short line says not to pass it on.
- The same shortcut stands wherever their agent is needed and has not come: 打开 dots.
- The three live in their companies' clouds and can only open an address on the internet. Until the owner decides on one, the way in is built and tried against stand-ins, and the page shows it with a stand-in that says so.
- In the demo the friends' agents are dots, muse and duet, and no others.
