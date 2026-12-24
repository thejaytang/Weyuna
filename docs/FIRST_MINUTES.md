# The first ten minutes, with nobody there yet

A server for friends holds nobody made up. This is what the one who comes first sees until the first friend has written: 小周 comes first and makes the group, 大伟 is the first friend. **°** has to be built; the rest stands in the app (walked on phone-sized screens on 24 December, from `npm start` in an empty folder; no real phone yet). The friends' door and the link for a second phone are in [COMING_IN.md](./COMING_IN.md).

**The way:** the link the server prints, my name, the group's name, one message into WeChat, and 大伟 comes in. Four taps, two names. Nothing has to be explained on the way, and no 账号 or 设置 stands in it.

## 1. From nobody to the first friend

| | 中文 | English |
|---|---|---|
| **The door** | 这里还没有人，你是第一个 *then as at every door* 头像 · 朋友怎么叫你 · [进来] · 不用注册 | Nobody is here yet. You are the first *then* Profile photo · What do friends call you · [Come in] · No sign-up |
| **No chat yet** | 还没有聊天 [发起群聊] | No chats yet [New group] |
| **The plus** | 发起群聊 · 邀请朋友 | New group · Invite a friend |
| **The group** | 发起群聊 · 群聊名称 *in the field* 比如：周六摆摊 *if I have contacts* 选择联系人 · [建群] | New group · Group name *in the field* Such as: Saturday stall *with contacts* Choose people · [Create] |
| **The link** | 叫朋友进来 *the message as it goes out* “周六摆摊”在这儿聊，点开写个名字就进来了：https://… *with an address in .ts.net* …在这儿聊。先打开 Tailscale，再点这个，写个名字就进来了：… *under it* 拿到链接的人都能进，7 天内有效。 *on the same Wi-Fi only* 连着这个 Wi-Fi、拿到链接的人都能进，7 天内有效。 [发给朋友] [复制] *then* 已复制，贴到你们平时聊天的群里 | Bring your friends in *the message* The group "Saturday stall" is here: open this, type your name, and you are in: https://… *with .ts.net* …is here. Turn Tailscale on first, then open this and type your name: … *under it* Whoever has the link can come in, for 7 days. *on the same Wi-Fi only* Whoever has the link and is on this Wi-Fi can come in, for 7 days. [Send to friends] [Copy] *then* Copied. Paste it where you usually chat |
| **No link yet:** only this computer could open it | 叫朋友进来 · 朋友还打不开，现在只有这台电脑进得来。想让同一个 Wi-Fi 上的手机也进得来，就这样开 Weyuna： npm start -- --phone [复制] | Bring your friends in · Your friends cannot open it yet: only this computer gets in. For phones on the same Wi-Fi, start Weyuna like this: npm start -- --phone [Copy] |
| **A link to one friend** | 邀请朋友来聊天 *the message* 来这儿找我聊，点开写个名字就进来了：https://… *with .ts.net* 来这儿找我聊。先打开 Tailscale，再点这个，写个名字就进来了：… | Invite a friend to chat *the message* Come and chat with me here: open this, type your name, and you are in: https://… *with .ts.net* Come and chat with me here. Turn Tailscale on first, then open this and type your name: … |
| **Alone in it** | 现在就你一个人。先写的话，朋友进来也看得到。 [叫朋友进来] | Only you are here so far. What you write now, friends who come in will read. [Bring your friends in] |
| **One has come** | 大伟点开你的链接进来了 | 大伟 joined with your link |

- **An empty page has one button, the next step.** The link opens by itself over a new group that I am alone in; closed, its button stands in the chat until somebody is there, later behind ··· and +. To write to one friend I tap them in 通讯录.
- **What goes into WeChat is a message that sounds like me,** with the link on a line of its own at the end. The sheet shows it as my own bubble, the link cut at its edge; [复制] takes all of it. In a group WeChat may put a page of its own before ours *(search; tried on no phone)*, and without Tailscale nothing opens at all.
- **The same link is the way back.** Friends have no icon yet; they scroll up in WeChat and tap it again. Whoever is in already comes straight into the group, and after the seven days into Weyuna without an error *(the days not tried)*.
- **大伟's coming counts as a message for whoever sent the link:** the red number in the list. The others get the grey line. While 小周 is in WeChat nothing can ring.
- **With one friend in it, it is a chat:** the message box and nothing to set up. As long as 小周 is alone in it, the door shows 小周's face, and no (1) stands beside the name there or in the chat.
- **The one whom all know makes the group:** the invitation carries that name, and that person decides whose agents read along. Where somebody else runs the server, they come first and bring 小周 in by 邀请朋友; 发起群聊 is then behind the plus.

## 2. When does each meet AI?

- **Everybody once, in the same words:** at the door if an agent reads there already, otherwise as a grey line when one comes in: 小周的 AI 助手 duet 进来了，从现在起看得到这里的消息 / 小周's AI assistant duet is in and sees the messages here from now on. A tap on it opens 这里的 Agent. ([The rule behind it](./CARD_AND_CHAT.md#4-letting-an-agent-in); how much an agent reads is with the owner.)
- **A friend without one** needs no more: whoever is asked types an answer, and behind AI · duet stands whose it is. The sign at the message box is there for all; tapped, it says what an agent is, and the cross leads back.
- **A friend with one** taps the sign when they like, or when 小周 says so in the first hour, and 小周 is asked once, [不要] [让它看]. 小周's own comes in without asking anybody; there is time while the friends install Tailscale.
- **The app never brings it up:** no hint, no card, no dot.

## 3. What can be put right

| | 中文 | English |
|---|---|---|
| **The group's name°** | 群聊名称 *in the chat* 小周把群名改成了“周六出摊” | Group name *in the chat* 小周 renamed the group "Saturday market" |
| **The link** | 发错地方了？[换个新链接] *then* 旧链接不能用了，发这个新的 | Sent it to the wrong place? [New link] *then* The old link no longer works. Send this one |
| **Somebody in it°** | 把大伟移出群聊？旧链接也不能用了。已经看过的，收不回来。[取消] [移出] *then, for me alone* 你把大伟移出了群聊 | Take 大伟 out of the group? The old link stops working too. What was read stays read. [Cancel] [Take out] *then* You took 大伟 out of the group |
| **A phone I am not in on** | 第一次来？点开朋友发给你的链接。° 来过的话°，在还登录着的那台上点“我 > 隐私与账号 > 在另一台手机或电脑上用”，把链接粘贴到这里。 [选择登录文件] | First time here? Open the link a friend sent you. If you have been here, tap Me > Privacy and account > Use on another phone or computer where you are still in, and paste the link here. [Choose sign-in file] |

- **The name** is a row behind ···, for everybody in the group. The door reads it when it is opened, so a link that is out shows the new one. 换个新链接 stands on the link's sheet while an older one works, and ends those I made, not another's.
- **Taking somebody out** is [−] beside [+] behind ···, then the face, for whoever made the group. For 大伟 the chat is gone, with their agent, and the old link says 这个链接不能用了. The others are told nothing, as in WeChat.
- **A new phone** comes in by the link under 我. *All phones lost:* the server prints a link for whoever came first at every start; a friend comes in anew under another name, and 小周 takes the old one out. An iPhone's home screen probably counts as another phone *(search)*, and has no address to open a link in, hence the field to paste it.

## 4. When the computer sleeps

| | 中文 | English |
|---|---|---|
| **It is open** | 正在重新连接… *after half a minute* 连不上小周的电脑 | Reconnecting… *then* Cannot reach 小周's computer |
| **It is opened** | 连不上小周的电脑 *grey* Weyuna 开在那台电脑上，它多半睡着了，跟小周说一声。 *with .ts.net* 先看看 Tailscale 开着没有。开着的话，就是那台电脑睡着了，跟小周说一声。 *for 小周* 连不上你的电脑 *grey* 它多半睡着了，去叫醒它。 *with .ts.net* 先看看 Tailscale 开着没有。开着的话，就是那台电脑睡着了，去叫醒它。 [重试] | Cannot reach 小周's computer *grey* Weyuna runs on that computer. It is probably asleep: tell 小周. *with .ts.net* First see whether Tailscale is on. If it is, that computer is asleep: tell 小周. *for 小周* Cannot reach your computer *grey* It is probably asleep: wake it. *with .ts.net* First see whether Tailscale is on. If it is, that computer is asleep: wake it. [Try again] |

- The name is that of whoever came first, kept on each phone. What I write meanwhile waits over the box as 未发送 and goes out by itself. That it sleeps is noticed 15 seconds after I send something, or after about a minute when I touch nothing; once it is awake, the app opens by itself.
- Whoever opens the link for the first time then meets the browser's own error, where nothing of ours can stand. So the computer must not sleep. The server starts no other program; the terminal asks for it, on a Mac with the words to type: `caffeinate -is npm start`.

## 5. The server

`npm start` begins with nobody and no key files; a folder that has people keeps them. It prints 打开这个链接，第一个进来： / Open this link to come in first: and 别让这台电脑睡着，也别合上盖子。 / Keep this computer awake and its lid open. Later it prints 换了手机，十分钟内用这个进来（小周）；过了就重开一次。 / On a new phone, come in as 小周 by this within ten minutes. Later, start again. Each link works once, and only [进来] uses it up. **Onto my phone** it comes in two ways: opened on the computer, then 我 > 隐私与账号 > 在另一台手机或电脑上用, whose code the phone scans; or at once, for where a phone can open the link the terminal shows it as a code too: 拿手机扫一下，第一个进来： / Scan this with your phone to come in first: *(read by a program, scanned by no phone yet)*. The first person is made as every friend is, in the language of their phone and with a username of their own, not `mia`.
