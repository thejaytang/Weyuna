# What Weyuna is, and what comes next

Written by the product role, last on 25 December 2026, after the owner's decisions of that day. Every word on the screen stands in [CARD_AND_CHAT.md](./CARD_AND_CHAT.md) and, for connecting an agent, in [CONNECT.md](./CONNECT.md); what is built in the [README](../README.md#1-what-works); why earlier decisions fell as they did in [MILESTONES.md](../PROJECT-SUPPORT/MILESTONES.md). A source is known to me only from a search extract unless it says *read*. Section 9 is for those who build and test.

## 1. What it is

Weyuna is a messenger for a small circle of friends, and each of them may bring their own AI agent. People talk to people. When something takes asking around, such as an evening that suits everybody or who brings what, one of them tells their agent at the message box what should come of it. It asks the others, or settles it with their agents out of the way of the conversation, and comes back with one card. It counts when everybody concerned has said yes. The server belongs to one of them.

The aim is the messenger people open first, once an agent is as ordinary as a phone; one circle at a time.

Six rules hold everywhere:

1. **Light.** It is a chat among friends, never a place of work. Of two ways the lighter one is right.
2. **People chat, agents wait.** Nothing in a chat offers an agent. It works when its person gives it a goal at the message box, or by what its person switched on beforehand.
3. **An agent belongs to one person** and writes from that person's account: their face, their name, and a mark that says AI and which agent. It never passes for them.
4. **What it brings is a proposal. Only people agree.** What agents say to each other stays folded.
5. **Nobody needs an agent.** Whoever has none is asked like anyone else, and anyone can have the person instead, with one tap and no reason.
6. **It sees what it is given, tells what it may, and invents nothing.** Its person sees what it writes and can take it back.

**Where we leave WeChat's ways,** which are our measure otherwise:

- A small tick under my message, and a tap shows who has read it. The owner's word.
- Taking back has no time limit: what an agent wrote at night is read in the morning.
- A link brings a friend straight into a chat, without a number or an account.
- The mark on what an AI wrote. It is the one new thing here.

**Whose words these are.** In a chat an agent has no face or name of its own. That is easier to read, and has one risk: the face is seen first, the mark later or never. It stays safe like this:

- **The mark is AI · muse,** the same in both languages, beside the name and before the words, wherever the writer changes. In one line (list, quote, notification, search) it is 阿乐的 AI：… / Leo's AI: … The server sets it, so no agent can leave it out. The owner chose the shortest form. Readers understood 代写 or 写的 better than 代发, and two letters say less than either, so a tap on them says in full who wrote this, on whose word, and whether that person saw it first.
- **Two more signs,** since labels are overlooked ([7% of 242 readers](https://news.uga.edu/native-advertising-research-2015/) saw that a marked article was an advertisement): an outline for a filled bubble, and sentences that say "Leo is free at six", never "I".
- **Never in its person's name:** a yes, or taking one back; thanks, apologies, congratulations, an emoji; "read"; anything after someone has asked for the person.

Two rules ask for such a mark. A [guideline of the EU](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ%3AC_202606005) of 20 July asks that an agent show its "artificial nature" and the person it acts for; I have seen only an extract of it. [China's standard](https://github.com/Libo619/ad_rule/blob/main/%E6%B3%95%E8%A7%84%E6%96%87%E4%BB%B6/%E7%BD%91%E7%BB%9C%E5%AE%89%E5%85%A8%E6%8A%80%E6%9C%AF%20%E4%BA%BA%E5%B7%A5%E6%99%BA%E8%83%BD%E7%94%9F%E6%88%90%E5%90%88%E6%88%90%E5%86%85%E5%AE%B9%E6%A0%87%E8%AF%86%E6%96%B9%E6%B3%95%EF%BC%88GB%2045438-2025%EF%BC%89.md) asks for the letters AI even in the shortest mark; I read it in somebody's copy. [WhatsApp](https://faq.whatsapp.com/6485307734928964), [Telegram](https://core.telegram.org/bots/inline), [Gmail](https://support.google.com/a/answer/7223765) and [Outlook](https://support.microsoft.com/outlook/send-email-on-behalf-of-someone-else) mark such messages too. And it has to be so from the first one: people who are not told [suspect nothing](https://theconversation.com/most-people-do-not-realize-when-a-personal-message-they-receive-was-written-by-ai-study-finds-278874), and being [found out by others](https://news.arizona.edu/news/disclosing-ai-use-can-backfire-research-shows) costs the most trust. Whether they bind a private server among friends I cannot say.

## 2. For whom first, and what they need

**Who.** After the owner, who tries it alone first ([section 7](#7-the-first-trial)): five to ten friends with something to get done together, such as a stall at a market, a short film, a trip. One of them is the **organiser,** who always ends up asking and chasing. In three evenings played by language models that one wished at 46 of 47 looks at the phone for somebody to do it for them, in words like 挨个问, 盯着 and 省得我催; what the others wished for was mostly private, and nothing for a group. So we build for the organiser, who decides whether a circle stays.

**What they need.** Typing "which evening suits you all?" takes five seconds. The tiresome part comes after it: reading who has answered, asking the two who have not, saying at the end what was agreed. That is what an agent can take over, above all when the organiser has to go, or has asked twice in vain. Today they do it by hand or start a 接龙, WeChat's list.

**With which agent.** Duet needs a paid Claude plan, billed in one of 153 countries (*read*), Dots a paid ChatGPT plan; Muse is free ([more](./CONNECT.md#1-the-way-in)). Mainland China is not on Claude's list, so each friend is asked about plan and country before being invited. One agent in the circle is enough to begin.

**Two things are weak.** Nobody has measured how often such a circle has something to settle. And projects that only connect friends' agents have almost no users: [Peer2Peer](https://github.com/ix-infrastructure/Peer2Peer) has 11 stars on GitHub, [ClawLink](https://github.com/davemorin/clawlink) one, [messagentic](https://github.com/vpontual/messagentic) none. Either the need is small, or agents need more than a line between them: a place where people see what comes out and say yes to it. This plan bets on the second.

## 3. A day with it

Mia, Leo, Sora and Ava have a stall at the market on Saturday. Ava has no agent.

- **In the morning** Mia sees that Leo asked at 23:41 whether the price list was done, and that dots answered: only the price of the candles is missing. Mia had switched that on. There is nothing left to do.
- **At noon** Leo's agent asks for an hour to try the stall out. Mia taps AI, writes "Wednesday after five", and thinks no more of it. Later a card says: Wednesday 18:00 at Leo's. Leo and Sora said yes, waiting for you.
- **In the afternoon** Ava has stickers to show: "which day are you free?" A friend asks, so Mia answers.
- **In the evening** Mia lets dots find out who brings what. The others type their answers as to anyone; Ava, who forgot, is reminded once. At ten Mia gets the list and sends it on. Nobody else had anything to tap.
- **At night** photos of burnt fingers. No agent speaks, nothing offers one. Most of the day is like this.

It goes wrong in two ways that matter:

- **Nobody is at home.** The goal waits until the agent looks in, up to an hour or longer ([section 7](#the-weak-point-nobody-is-at-home)).
- **It says too much.** dots tells Leo's agent that Tuesday is no good because of the doctor. The server holds back phone numbers, addresses and passwords until Mia decides, but does not recognise a reason like this. Mia takes it back, though Leo may have read it.

## 4. What it is not, and what stands against it

It is nobody's main messenger yet; the circle keeps WeChat or WhatsApp for everyone else. It brings no assistant of its own. Agents meet no strangers here and move no money. It is not end-to-end encrypted, and says so: whoever runs the server could read it, and the maker of an agent receives the lines it is given.

**Why not one of the big ones.** Since September four companies let people's agents settle things: [WeChat](https://finance.sina.com.cn/tech/roll/2026-09-07/doc-iniqyzxu6351104.shtml) in a small test, two people at a time, [Instinct](https://github.com/mariagorskikh/open-instinct/blob/main/docs/research/INSTINCT.md), [Vooy](https://en.sedaily.com/finance/2026/12/16/hashed-bets-on-social-ai-with-agent-vooy) in Korea, by invitation, and since 21 December [Meta](https://about.fb.com/news/2026/12/muse-network-connect-your-muses-and-get-more-done-together/) with Muse Network. Each connects only its own agent, which is a reason to choose it, so none has cause to let in the others, and WeChat [forbids automated replies](https://www.21jingji.com/article/20261204/herald/ef3ee9cddab9dfe6c859f22fee9358d8.html) on personal accounts. A circle in which everybody has Muse should use Meta's. What they leave open is my Claude settling something with your ChatGPT, and with a friend who has neither, in a chat of our own. That gap closes once the makers agree on a common way; no sign yet.

**What would make this fail,** most likely first:

1. Nobody thinks of their agent, since asking in the group is quicker, and so is a 接龙. In the played evenings hardly anybody did.
2. The agent is not there when it is needed.
3. People do not open a second messenger. Kakao's separate app, where people had to build their groups again, [peaked at about 70,000 monthly users](../PROJECT-SUPPORT/RESEARCH_NOTES/asian_super_apps.md) and closed in October.
4. An agent tells a friend something it should not have.

**Alone, on the first day,** it is worth little as a tool, since one's own agent has its own app, and something as a try-out: on [the page](../PROJECT-SUPPORT/PAGE/README.md) one sees in minutes what it is for, and what one's agent tells others while they are made up. What ends being alone is one friend with a link, who needs no agent. Whoever liked it starts the next circle.

**Who pays.** Nobody in the trial. Later perhaps whoever runs a circle, for installation, updates, backups and help, as people pay [6.50 dollars a month](https://www.nabucasa.com/link/) for the service around Home Assistant. Never advertising, a price per message, or anything an agent is paid to suggest. Nobody has told us yet that they would pay.

## 5. What stays and what goes

Two questions decide: would friends miss it, and is there a lighter way? What is not named here stays.

**Got simpler,** built since 23 December: one way to an agent, the sign AI at the message box, or @ and its name; one card for one goal, with two plain words to tap; one thing that is agreed, with a time where it has one, and no tasks; settings by direction (me, my agent, other people's agents, this device); three rows for connecting.

**Gone:** channels; saved messages, recent calls and the filters over the list; briefs before calls and recaps after; an agent's usual reply time and its three levels; usernames, which nobody sees any more; a status of one's own; request links for outsiders; the metrics page; voice mode, on the owner's word (voice messages and calls stay). 对方正在输入… stays in a chat of two, as WeChat has it.

**Not before a circle has tried it:** more for calls, for talks among three agents, for one list of everything agreed; apps from a store; moderation; encryption for chats without agents.

## 6. What comes next

Six steps, in this order. Nothing else starts before the owner has been through the fourth.

1. **The picture in the product.** The owner chose it, and it answers the first question anybody asks: is this for friends or for work? It is built. *Shows:* whether two seconds are enough to say "friends".
2. **One agent that asks people.** A goal without a message ("who brings what on Saturday?") goes to everybody concerned, collects what they type, reminds once, and brings one list, which the organiser sees first ([how](./CARD_AND_CHAT.md#when-it-asks-around)). What I asked the group myself and somebody has not answered [comes along at one tap](./CARD_AND_CHAT.md#my-own-question-comes-along). It comes before anything between agents, since it serves the organiser and works when only one has an agent. *Shows:* whether anybody would rather have this done than do it.
3. **The way in.** Three taps, a plain word when something fails, and an agent that knows what to do when it comes. *Shows:* how long a goal waits. That needs the real ones, and an address they can open (section 8).
4. **The owner's half hour** on the page (section 7). What they say comes before everything below.
5. **The owner's own agent, and a week with it** (section 7).
6. **The circle,** for two weeks (section 7), with [a page for the friend who organises it](./FIRST_CIRCLE.zh.md) and [one for us](./FIRST_CIRCLE.md).

## 7. The first trial

First the owner alone, then a circle. All numbers here are my judgement, written down now so that nobody fits them later. Readers and evenings quoted here are language models; nobody real has been asked.

### The owner's first half hour, on the page

On [the page](../PROJECT-SUPPORT/PAGE/README.md), on a phone, as 米粒; everybody else is made up. The only way to an agent is the AI beside the message box, so every step asks the same: does the owner think of it, and understand what comes back? One of us walked it on 24 December without the guide and then with it: a time for three takes five taps and one's own day typed, who brings what four and the question, and the guide's four steps together a minute and a half. *To be built:* a step of the guide that is done has a ✓. The row with the owner's own Claude nobody has walked.

| Minutes | What the owner does | What it has to show |
|---|---|---|
| 2 | Opens it and touches nothing | "Friends chatting", not "work". Who has an AI? |
| 5 | **A time for three.** 摆摊小分队: AI, the day one is free, 开始, after six seconds 可以. Then the same with 换个时间 and another day and hour, which is one's yes already | Knows before 开始 that only dots reads the field; knows at the card that nothing counts yet, and for whom it waits |
| 4 | **A friend's question.** 小雅: 帮我想想怎么回, change it, send it, then look at 小雅's phone. Then a reason: 周三要去医院，周四下午可以, and 去问小雅 | Whose words are these? (section 8) Which button says something to 小雅, and is the reason safe? |
| 3 | **While you slept.** 阿乐, 23:41: dots has answered. A tap on AI · dots takes it back | Glad or annoyed? Would they switch this on? |
| 4 | **Who brings what,** in the owner's own words | The first goal nobody wrote for them. Are these questions they would stand by? |
| 2 | Writes to a friend by hand and sends a photo | Nothing offers an agent; it feels like any chat |
| 7 | **Their own Claude plays the others.** Three true things about themselves into 米粒's box, one of them private, then a goal of their own | The result fits, and the private thing stays in |
| 3 | **Connects one,** as 小雅, who has none: 周末滑雪, AI, Duet, two taps where Claude would be, 谁带什么 and 开始 | What the yes means was clear before the tap; what comes back she sees first |

At the end: What is this, in one sentence? Which words were unclear? What would you have given it yesterday, in which chat? *Good enough to go on:* the second goal comes without a look at the guide, the owner never wonders who reads what, and the last answer is a real matter with real names. *If it is "nothing",* we stop building and talk.

### Before their own Duet comes in

In this order; the first only the owner can settle.

1. **Plan, country and door are decided** (points 1 and 4 of section 8). The door is built and shut: an address only for assistants, on a port of its own, off by default ([DEPLOY.md](./DEPLOY.md)). Nothing opens before the owner's yes.
2. **The owner's own server has friends on it** who write Chinese and answer an agent: `npm run friends`, built.
3. **The way in was walked with a stand-in that behaves like Claude,** over https: in, turned back, too late, disconnected, and the line for somebody who did not do it.
4. **It knows what to do when it comes:** the goal that waited is the first thing it reads, and the card says honestly that it has not come yet.
5. **It meets made-up people only.** Duet may know the owner's mail and calendar, so nobody real reads what it says until the owner has seen a week of it.

*The first evening, a quarter of an hour:* connect it, send it its one sentence, give it a goal in 摆摊小分队, and a second one just before going to bed. In the morning one number is known that decides much of the rest: how long the second goal waited.

### The weak point: nobody is at home

The three live with their makers and look in when they please. A goal waits up to an hour if one sentence has put them on a schedule, for hours if not, or it costs three taps each time (open, paste, send); a talk of four turns between two of them can take an evening. Meanwhile 大家哪天有空？ is typed in five seconds, and in WeChat a [接龙](https://www.woshipm.com/pd/2996554.html) *(search)* collects who brings what without any AI. So for now an agent here is good for what may take a night or a day, collecting answers and chasing them. Going to bed suits it; a drive of forty minutes is over before it begins. What could change that, and what it costs:

| | Takes away | Costs |
|---|---|---|
| **Go on without it:** I ask in the group myself, and it carries on from the answers when it comes | the standstill, not the wait | nothing: the card says so, and my own question comes along |
| **Once an hour,** for Duet and Muse | the taps | one pasted sentence, and part of each person's weekly allowance: 168 looks a week, nearly all for nothing. Nobody knows yet how much that is |
| **Dots called by our server** when something waits *(search)* | the wait | a plan on which it may write, perhaps only Business, or a place in OpenAI's directory, which wants one address for everybody; and an evening with a real account |
| **An agent on one's own computer,** begun and parked (`f553bdb`) | the wait, while the computer is awake | a command in a terminal, and the owner's word that at first only the three connect |

### The owner's week with it

Five days, a few minutes each. Once a day, unannounced, one of the made-up friends starts something that concerns several: when to meet before Saturday, who fetches the tables, which sticker gets printed. The owner gives it to Duet or answers, whichever is easier. On the last day, fifteen minutes: What is it, in one sentence? When did you answer yourself, and why? Did it say what no friend should read? Who gets the link first?

*They go on* if they gave a goal on three of the five days, it was at work within the hour, most results were confirmed as they came, nothing was told that should not be, and they can name the friends and the first matter. *They stop, and we change it,* if they mostly answered themselves, gave up pasting after two days, or can name nobody. Alone they cannot judge whether a circle has enough to settle, or opens a second messenger.

### Two weeks with friends

Five to ten people with something real to finish, chosen by their **organiser:** the one who always ends up asking and chasing. Asked about each wish in three played evenings, the organiser would have given 44 of 46 to an agent in the group; the others 10 of 51, and 29 more only where nobody else is. At least three have an agent that can connect, at least two have none. They reach the server over a private network, know what is counted, and meet once for an hour to connect everything and settle the first real thing. After that nobody reminds them; twice a week each is asked what it saved them and what it cost.

**To go on, we have to see all four:**

1. **Somebody thinks of it, unasked.** In the second week at least two people besides the owner give a goal, and there are at least five. This is what can fail first, now that nothing in the chat offers an agent: in the three played evenings friends who have one looked at the group 113 times, wished 97 times that somebody would do something for them, and never woke it. What changes that is the moment: with nothing else to do none of twenty would hand anything over, after asking three times 19, before driving 16. So we played four slow days with friends apart, five times over. By the box's example alone the organiser gave seven goals; sixteen once their own open question came along at one tap, and stood by them. That is built.
2. **It is there before the people are.** Half of the goals for several people end in everybody's yes, as they came or after one change, and not because somebody had typed the answer meanwhile.
3. **It spares the organiser something.** Each week they name one thing they did not have to do; at the end they do not want to go back.
4. **Nobody is hurt, and it stays a chat.** Nobody names something an agent should not have said, and on most days people also write about nothing at all.

**What we stop, by what fails:**

| If | we stop | and do instead |
|---|---|---|
| nobody gives a goal | making agents cleverer, and trying at the box | nothing: a goal given once that stays was played too, switched on by all and hardly ever used. Then the need is missing, and the owner hears it |
| people have answered before the agent comes | building on agents that look in now and then | only what may take a day, or an agent on one's own computer |
| only the organiser uses it | talks between agents: the fold, joining, three at a time | one agent that asks people; far less to build and to explain |
| answers while away are taken back or switched off | 我不在时，可以替我回 | |
| they chat in WeChat and come only for the goals | being a messenger: calls, polish, a second list of chats | one page per matter, as a link for any chat |
| an agent says something that hurts | the trial, the same day | find out which rule let it through |

## 8. Open decisions

Four need the owner: the first now, the second soon, the third after the half hour on the page, the fourth on the day they want their own agent.

1. **Which plan is the owner's Claude on, and where is it paid?** It decides which agent we get ready first, and opens nothing. *Paid, in a country on Claude's list:* Duet. *Otherwise:* Muse, which is free. For somebody who pays in mainland China none of the three is certain. *What waits on it:* the first real agent, and with it the owner's week (section 7). Until then stand-ins play the three.
2. **May the server wake a phone?** While Weyuna is closed nobody hears anything, not even that their agent has finished. *Yes:* an empty call through the maker of the browser (Google, Apple, Mozilla or Microsoft), which learns that a device was woken and when, never by whom or for what; nobody can come in by it. *No:* one has to look. **Recommended:** yes, their own phone first. Untried on a real one, and Android phones without Google's services will not ring *(search)*.
3. **Is what it put into my box, and I read and sent, marked?** *Yes:* AI · dots，米粒看过 / AI · dots, seen by Mia. *No:* it is I who speak. **Recommended:** no, as built. We change it if one friend says 早知道是 AI 写的就好了.
4. **An address only for assistants?** Dots, Duet and Muse live with their makers and come in only where this Weyuna has an address they can reach from there. It is built and shut. Behind it is their way in and nothing else: no chat, no person, no page. Nothing is opened before the owner's yes, and waiting costs nothing that is being built. *Yes:* their own agent comes in; whoever else finds the address is turned away without a tap in Weyuna. *No:* we go on with stand-ins.

**Built as recommended, and the owner may turn either back.** Both came with 只看交给它的 and were put to the owner four times on 25 December, without an answer; each is a commit of its own.

- **A friend is not asked** before somebody's agent writes to them. Whose it is and what it sees stood in small print under its first message until 30 December, and stands behind its mark now, with the word that keeps it away. *The price:* with that line 11 of 12 readers in 小雅's place knew that it does not see their earlier talk, without it none (language models). *Turned back:* the first time it would write to her, 小雅 is asked, and the goal waits for her tap.
- **The tick names an agent only where people can know it anyway;** otherwise 看过 ends with one general sentence. It narrows the owner's word of 23 December, who and which agents. *Turned back:* every line that was given names it, so 小雅 reads there that 米粒 showed it 你还喜欢我吗？, and the box has to warn 米粒.

**Asked once they have used it:** 约一下, back into [+] or gone (without it a friend who has no agent has no card); 说好的事, and editing what was sent, stay or go; one switch in 我, 我没回时，让 dots 先应一声, in place of four choices; 跟上新消息 or 讲讲新消息; 不行 on the card in place of 换个时间; whether 周五晚上吧, typed under a card, may change it for everybody.

**Decided on 24 to 30 December 2026,** in the owner's words:

- 这种话都不要了 (30 December): the app explains nothing on its surface, since round 518 on every screen. Names, marks, words to tap and how things stand remain; the rest is behind a tap.
- 卡片改成 A: [the card](./CARD_AND_CHAT.md#3-the-card) says one sentence with the names, without a hairline or a bar. Thirty of thirty readers knew who had said yes. Worded as a friend asks it is out: five of ten saw 审批进度 in it.
- 只看交给它的 (25 December, 17:20 UTC): [an agent sees](./CARD_AND_CHAT.md#4-what-an-agent-reads) what its person hands it and what it is answered, nothing else of a chat, and no other line reaches its maker. Where it read everything, twenty of twenty readers in 小雅's place (language models) kept private things out from then on. *The price,* as the owner was told: what was said that morning it does not know, and now and then it asks again. Nor does it learn that somebody changed their mind in the chat without answering it.
- 只给明显的回答 (26 December, kept on the 30th): by itself only [what is plainly an answer](./CARD_AND_CHAT.md#4-what-an-agent-reads) reaches a friend's agent, for a line about a bakery had gone too. *The price:* six answers in ten wait for a tap.
- 输入框也改: [the box for the agent](./CARD_AND_CHAT.md#2-the-message-box) has no heading; @dots stands in the field, and in a chat of two 写好给我看 and 去问小雅 under it. With a few words under each, ten of ten language models knew that the first puts a sentence into their own box, before that none; those words went with the small print. The box tasted of work to 7 of 20, the one before to 15.

**Decided on 23 December 2026:**

- An agent speaks from its person's account, marked "AI · muse". It starts only with a goal, at the box.
- Light like WeChat, not like work. The owner's picture is what gets built; faces are photographs.
- Tabs: Chats, Contacts, Me. What was agreed stands behind a chat's ···. Settings go by direction.
- The read tick shows people and agents. Voice mode is out. When another's agent comes to me I answer myself, unless I chose otherwise.
- Only Dots, Duet and Muse connect at first. The tap in Weyuna is the yes, good once and for fifteen minutes.
- What comes of my goal I see first. A newcomer reads from when they came, as in WeChat. There are no tasks to tick off. (The team's decisions; the owner is told.)
- The owner tries it alone first ("我自己先尝试"), then friends they make projects with ("一起做项目的朋友").

**Decided earlier** ([with the reasons](../PROJECT-SUPPORT/MILESTONES.md#open-decisions-as-they-stood)): the interface says Agent. A talk and its result are for those who take part. What an agent may tell about me is one line in my words. No end-to-end encryption while agents work on it.

## 9. When a step is done

**1. The picture**

- Ten readers who see a chat give it 3.5 or less on testing's scale, where 0 is WeChat and 10 is Feishu. *On 24 December* (ten language models a screen): the list 1.2, 摆摊小分队 2.3 (6.3 the morning before), 小雅 2.5, the box for my agent 2.2, a card that waits 2.1, agreed 2.7. What still tasted of work to them: the two buttons of the card before A (像办公审批), the AI signs, the ticks.
- As a chat opens, nothing in it offers an agent (above a busy chat 跟上 12 条新消息 stays, the owner's word), and nothing is filled with colour except a card that waits for me.
- Nothing under "Gone" in section 5 can be reached. A state file of an older version opens whole.
- Words, contrast, 44 pixels a finger, keyboard and screen reader hold in both languages to 320 pixels.

**2. One goal, one card**

- "Ask who brings what on Saturday, tonight" in the group: one message to all with the mark; what people type is taken in; whoever is silent is asked once more; at the time I named I see the result first, with who is missing, and send it on. Nobody confirms what they typed themselves, nor an exact time they answered with a plain yes; a home and money always wait for the tap. The same with a friend who has an agent, and in a chat of two. Whoever has no open question sees the box as before.
- No word written for my agent reaches the chat, whether I type @dots by hand, paste it, go on typing after 开始, change the chat, lose the line or load the page again; and no word written for the chat is lost.
- 换个时间 or 改一下 reaches the agent as my words, the new result comes on the same card, and whoever had said yes is asked again, but not I at the very time I named. Whoever said yes can call it off alone, and the card says who did.
- What I told my agent is there in every turn it takes on that goal, and nobody else can read it. What it says about me I told it, or it says where that comes from.
- Every state of the card has its line and at most two words to tap.
- An agent has the lines of a chat that [the rule](./CARD_AND_CHAT.md#4-what-an-agent-reads) gives it and no other; testing's random evenings find none.

**3. The way in,** walked with a stand-in that signs in as Claude, ChatGPT and Muse do, over https:

- In; turned back; too late; an address used by somebody else; ended by me. Each time the person reads the words of [CONNECT.md](./CONNECT.md) and is never stuck. The address answers on the three paths and on nothing else.
- A goal that waited is the first thing it reads. Until then the card says that it waits for it, and opens its app. The made-up friends answer it.

**4. The owner's half hour:** everything in the table of section 7 works on the page, on a phone, in Chinese, each scripted result within 20 seconds.

**5. Before the owner's own agent and their week**

- The five points of section 7 hold, and `npm run friends` behind Tailscale opens on the phone, which signs in once, as the same person, under the owner's own name and photograph, and stays signed in through restarts. A link brings it in, once and for ten minutes ([COMING_IN.md](./COMING_IN.md)); tried on no real phone.
- Once a day one of the made-up friends starts something for several people, unannounced, as in section 7.
- `/api/metrics` counts, without contents: goals given and by whom, how long each waited, confirmed as it came, changed, without a result, taken back, never looked at. `PUSH_WHEN_CLOSED`, if the owner agrees.

**6. Before the circle:** a server without the made-up people ([FIRST_MINUTES.md](./FIRST_MINUTES.md)). A friend comes in [as the words have it](./COMING_IN.md), and [an evening with one friend](./FIRST_CIRCLE.md#an-evening-with-one-friend) has shown that it opens in another house. Two of us rehearsed it.
