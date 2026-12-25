# Before the first circle comes

For us: what has to be ready, in this order; each point waits for the one above it. What the friend who organises the circle gets to read is [FIRST_CIRCLE.zh.md](./FIRST_CIRCLE.zh.md), which holds only once points 4 to 8 are done and my own question [comes along at one tap](./CARD_AND_CHAT.md#my-own-question-comes-along). It speaks as the owner and promises three things in their name: not to read along, to delete everything afterwards, to be there when something breaks. So the owner reads it, and changes it, before it goes to anybody. What we have to see in the two weeks, and when we stop, is in [section 7 of the plan](./PRODUCT_PLAN.md#two-weeks-with-friends).

**Not before this is built:** the owner decided on 25 December 2026 that an agent sees only what it is given (只看交给它的). The friend's page already says so (谁的助手都看不到整个聊天), and until the round that builds it is out, that sentence is not true: an agent still reads a chat from when it was let in. Do not hand the page out before then. [PROJECT_STATE.md](../PROJECT_STATE.md) says when it is built.

1. **The owner has had their week** with an agent of their own and can name the organiser and the first matter. If not, nobody is invited.
2. **The organiser has a need.** Ask before anything else: what were the last three things you had to chase your friends for? Is there something you want to finish together within two weeks? Without good answers we look for somebody else; a circle that comes to do us a favour tells us nothing.
3. **We know who can bring an agent:** which of the three, which plan, paid in which country. At least three with one, at least two without. If only the organiser has one, that is still a trial. Claude's list leaves out mainland China, Hong Kong, the EEA, the UK and Switzerland; about the other two we know too little and look it up for each friend.
4. **The owner has decided** three things: the address for agents (without it no friend can bring one), waking phones (without it everybody has to keep Weyuna open), and whose words they are.
5. **A server of its own is running,** without the made-up people: `npm start` in an empty folder, and what is seen there first is in [FIRST_MINUTES.md](./FIRST_MINUTES.md). The organiser makes the group and sends its link, so that the invitation carries a name everybody knows. Its computer does not sleep for two weeks and is backed up every night. Friends reach it over https, since voice messages, calls, notifications and installing the app need it, and through Tailscale: one link shares this one computer with all of them, and each needs an account there *(known from a search only)*. They install it before the hour, not in it. The same Wi-Fi without https is enough for an evening at one table. *Check:* [an evening with one friend](#an-evening-with-one-friend), below. *Not known:* whether mainland China's App Store has Tailscale.
6. **A stranger gets in without us,** as [COMING_IN.md](./COMING_IN.md) has it: from the link to the first message in a minute, on an iPhone and on an Android phone, with a photograph of their own, and without reading what was written before.
7. **Each agent that is coming was in once, for real,** and somebody other than us connected it. The page says honestly how long it takes until one looks in.
8. **We count without reading.** `/api/metrics` holds what section 9 of the plan names, and no contents. Deleting everything was tried once.
9. **Two of us have rehearsed the first hour** with the friend's page, two real phones and a clock. What takes longer than its minutes is mended or left out.
10. **One of us can be reached** for two weeks, in the friends' old chat. Updates only at night and after a backup. When it is down we say so there, before they ask.

**The two weeks.** The hour together; nobody who has an agent leaves it without one goal that went well, and the organiser goes home with a real question asked in the group. On days 3, 7 and 10 each gets two questions: what did it spare you, what did it cost you? On day 14 twenty minutes together: would you go back, and what would you miss? The same evening we decide by the tables of the plan: go on, change, or stop.

## An evening with one friend

For the owner, phone in hand, hence in Chinese; before point 5 and before anybody else is asked. It answers one question: does it open in another house, and does the friend come back the next day? What is said here about Tailscale and WeChat is known from searches only; this evening is the first try.

**前一天，你一个人，在电脑前**

1. 电脑插着电，装好 Tailscale，登录。在它网页后台的 DNS 那一页，打开 MagicDNS 和 HTTPS 证书。
2. 终端里两行：`tailscale serve --bg 3000`，再 `WEYUNA_PUBLIC_URL=https://电脑名.网络名.ts.net npm start`。窗口别关，电脑别睡。它打出一个链接，在电脑上点开，写名字，进来。
3. 你的手机也装 Tailscale，登录同一个账号，**关掉 Wi-Fi，用流量。** 电脑上点我 > 隐私与账号 > 在另一台手机或电脑上用，手机扫那个码。**手机上进得来，再约朋友。**
4. 在 Tailscale 后台点这台电脑的 Share，复制链接。这是给朋友的**第一个链接**，管连得上；第二个是 Weyuna 自己的。

**当晚，半小时，边打电话边做**

| 分钟 | 你 | 朋友 | 做对了会看到 |
|---|---|---|---|
| 0 | 帮我试个东西，要先装个小软件，十分钟 | 装 Tailscale，用自己的 Apple 或 Google 账号登录 | Tailscale 里有个开关 |
| 5 | 发第一个链接 | 点开，接受；打开开关，手机问要不要加 VPN，点允许 | 列表里多了你的电脑 |
| 10 | Weyuna 里点 ＋，邀请朋友，发第二个链接 | 点右上角 ···，用浏览器打开 | 你的头像，和“想和你聊天” |
| 12 | 等着 | 写个名字，点“开始聊天” | 你这边多了一个聊天 |
| 13 | 随便聊，发张照片，点自己那句旁边的勾 | 随便聊 | 两个勾，点开是朋友的名字 |
| 20 | 问三句，只记原话，不解释：这是什么？你会拿它跟谁聊？哪里别扭？ | 说 | |
| 28 | 看着 | 关掉网页，从微信里再点一次第二个链接 | 直接回到聊天，不用再写名字 |

AI 今晚不碰。先看它当个聊天软件站不站得住。

**打不开的时候。** 先用你自己的手机，关掉 Wi-Fi 试一次：你也打不开，毛病在电脑；你打得开，毛病在朋友那边。

| 朋友看到 | 多半是 | 怎么办 |
|---|---|---|
| 转半天，打不开 | Tailscale 没开，或者别的 VPN 占着，手机上一次只能开一个 | 关掉别的，打开 Tailscale |
| 你也打不开 | 电脑睡了，或者那个窗口关了 | 叫醒它，第 2 步的两行再来一遍 |
| Tailscale 里没有你的电脑 | 第一个链接没点接受，或者登录了另一个账号 | 再点一次第一个链接 |
| 应用商店里找不到 Tailscale | 那个地区没有 | 别折腾，改天坐到一起，用同一个 Wi-Fi：电脑上改用 `npm start -- --phone`，你用它打出来的链接进来，再邀请朋友（不能通话，也没有语音和通知） |
| 微信里一片白，或者“已停止访问” | 微信不让开 | 复制链接，贴到浏览器里 |
| 这个链接不能用了 | 过了 7 天 | 再发一个 |
| 又要写名字 | 上次是在微信里进来的，浏览器不认得 | 在微信里打开，我 > 隐私与账号 > 在另一台手机或电脑上用，再用浏览器开那个链接 |

**过了十五分钟还没进来，就别修了。** 说声改天，请朋友截个图。人家是来帮忙的，不是来修电脑的。

**第二天晚上**发一句：昨天那个还打得开吗？自己打得开，就可以约那帮朋友了；打不开，或者懒得开，先弄明白为什么。
