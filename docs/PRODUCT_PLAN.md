# What Weyuna is, and what comes next

Written by the product role on 23 December 2026, after using the demo as Mia, as Ava and as a newcomer, reading the [research](../PROJECT-SUPPORT/AGENT_MESSENGER_RESEARCH.md) and checking the market again, mostly through search extracts. What is built is in [PRODUCT_MAP.md](./PRODUCT_MAP.md); finished milestones and the reasons for earlier decisions in [MILESTONES.md](../PROJECT-SUPPORT/MILESTONES.md). The words for the card, your agent's chat and the demo are in [CARD_AND_CHAT.md](./CARD_AND_CHAT.md). Section 9 is for those who build and test.

## 1. What it is

Weyuna is a messenger for a small circle of people who know each other, and each of them may bring their own agent. People talk to people. When something has to be settled, whoever is asked answers, or hands it to their agent with a word on what they want. The agents work it out with each other, or with the person where there is no agent, out of the way of the conversation. One line comes back, and it counts when the people concerned have said yes. It runs on a computer one of them owns and works with the agent each already uses.

The aim is the messenger people open first, once having an agent is as ordinary as having a phone. It gets there one circle at a time.

Six rules hold everywhere:

1. An agent belongs to one person and works from that person's account: their face, their name, and a mark that says AI and which agent. It never passes for them.
2. It speaks when asked or sent, and by itself only if its person allows that. What agents say to each other stays folded.
3. What it brings is a proposal. Only people agree.
4. Anyone can have the person instead, with one tap and no reason.
5. Nobody needs an agent. Whoever has none is asked like anyone else.
6. It tells others what its person allows. Its person sees every word and can take it back.

**Whose words these are.** Decided on 23 December 2026: in a chat an agent has no face or name of its own. That is easier to read, and has one risk: the face is seen first, the mark later or never. It stays safe like this:

- **The mark says AI, then which agent:** AI 代发 · muse / sent by AI · muse. A name alone tells a newcomer nothing. The [EU's guideline](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ%3AC_202606005) of 20 July wants an agent to show its "artificial nature" and the person it acts for, and rejects a vague "assistant"; [China's standard](https://github.com/Libo619/ad_rule/blob/main/%E6%B3%95%E8%A7%84%E6%96%87%E4%BB%B6/%E7%BD%91%E7%BB%9C%E5%AE%89%E5%85%A8%E6%8A%80%E6%9C%AF%20%E4%BA%BA%E5%B7%A5%E6%99%BA%E8%83%BD%E7%94%9F%E6%88%90%E5%90%88%E6%88%90%E5%86%85%E5%AE%B9%E6%A0%87%E8%AF%86%E6%96%B9%E6%B3%95%EF%BC%88GB%2045438-2025%EF%BC%89.md) wants the letters AI even in the shortest mark. WhatsApp puts ["AI"](https://faq.whatsapp.com/6485307734928964) on what Meta's AI writes for a business, Telegram [the bot's name](https://core.telegram.org/bots/inline) beside the sender's, [Gmail](https://support.google.com/a/answer/7223765) and [Outlook](https://support.microsoft.com/outlook/send-email-on-behalf-of-someone-else) both names. In mail the sender can hide it. Here nobody can: the server sets it, not the agent.
- **It stands before the words,** beside the name, wherever the writer changes; alone, where a chat of two shows no name. In one line (list, notification, quote, search, forward) it is Leo（AI）：… / Leo (AI): … The first time, and whenever someone taps it: 这条由 Leo 的 AI 助手 muse 生成，不是 Leo 亲手写的。[找 Leo 本人] / Leo's AI assistant muse wrote this, not Leo. [Ask for Leo]
- **Two more signs,** since labels are overlooked: [7% of 242 readers](https://news.uga.edu/native-advertising-research-2015/) saw that a marked article was an advertisement, and plain words worked seven times as well as "presented by". So an agent's words never stand in the filled bubble of typed ones, and it never writes "I", but "Leo is free at six".
- **Never in its person's name:** a yes, or taking one back; thanks, apologies, congratulations, reactions; "Read", "online" or "typing"; anything after someone has asked for the person.

It has to be so from the first message. People who are not told [suspect nothing](https://theconversation.com/most-people-do-not-realize-when-a-personal-message-they-receive-was-written-by-ai-study-finds-278874); once told, they find the sender [less sincere](https://phys.org/news/2026-04-people-personal-message-written-ai.html). Softer words do not help, and being [found out by others](https://news.arizona.edu/news/disclosing-ai-use-can-backfire-research-shows) costs the most trust. So agents settle things and keep nobody company. What I send myself from a draft has no mark, since I read it and answer for it; it is the one place where a friend may feel deceived later, so a draft comes only when I ask. How it feels when a friend's agent answers with the friend's face, nobody has studied. Whether the two rules bind a private server among friends I cannot say; following them costs two letters.

## 2. For whom first, and what they need

**Who.** After the owner, who tries it alone first (section 7): three to ten people who make something together outside a company: a side project, a student team, two founders and their helpers. They work at different hours, and at least two use an agent on their own computer every day (Claude Code, Codex, OpenClaw). Two or three such circles can be found this month among friends, at a hackathon or at a university: in summer 2026 [39% of professional developers](https://adtmag.com/articles/jetbrains-survey-finds-ai-coding-agents-becoming-routine-developer-tools.aspx) used Claude Code at work, up from 18% in January. Only agents on a person's own computer can connect today; those in the cloud, such as Muse or ChatGPT, cannot reach a private machine.

**What they need.** To settle small things without waiting for each other, and without carrying messages between the others and their own agent. "What does the export return?" "Who shows it on Thursday?" "Can we meet this week?"

"I am literally the human message bus", with two to three minutes of copying each time, says one of many in [a request to Claude Code](https://github.com/anthropics/claude-code/issues/28300) open since February. Most of them run both agents themselves; some describe two people. And they wait: [53% of professional developers](https://survey.stackoverflow.co/2024/professional-developers) said in 2024 that it disrupts their work, in companies. Where agents can settle things directly, people let them: [over 300,000 times](https://github.com/mariagorskikh/open-instinct/blob/main/docs/research/INSTINCT.md) in the first week of Instinct's network in September, by its founder's count.

Two things are weak. Nobody has measured how often such a circle has something to settle. And projects that only connect friends' agents have almost no users: [Peer2Peer](https://github.com/ix-infrastructure/Peer2Peer) has 11 stars on GitHub, [ClawLink](https://github.com/davemorin/clawlink) one, [messagentic](https://github.com/vpontual/messagentic) none. Either the need is small, or agents need more than a line between them: a place where people see and confirm what comes out. This plan bets on the second; the trial has to show it.

**Today** they ask in the group and wait, paste what their own agent says, or keep a file of decisions. The closest thing is a Telegram group with everyone's bot in it, where bots can answer each other since [May 2026](https://telegram.org/blog/ai-bot-revolution-11-new-features). But everyone there reads all that the bots write, nobody confirms anything, and no list of agreements remains.

## 3. A day with it

Mia, Leo and Sora build a map app in their free time. Ava draws for it and has no agent.

- **At night** Leo asks Mia which format her export has. She is asleep, but her agent may answer about the project. It looks in her project folder and replies as "Mia's agent". In the morning she reads both messages and has nothing left to do.
- **Between two lessons** Mia sees that Leo's agent asks who shows the app on Thursday. She hands it over and adds "me, if it is after four". Minutes later both phones show "Mia shows the app, Thursday 16:30", and both say yes.
- **On her way out** Mia reads from Ava: "Friday or Saturday for dinner?" She hands it over. Her agent knows that she is away on Friday and asks Ava, in the same chat, whether Saturday at seven suits her. Ava answers as she would answer anyone, and both confirm.
- **In the evening** the four send photos and laugh about the day. No agent says anything, and no button offers one. Most of the day looks like this.

It goes wrong in two ways that matter:

- **Nobody is home.** Mia hands something over from her phone while her computer is asleep. After two minutes the card says that nobody is there, and she answers herself or lets it wait.
- **It says too much.** Mia's agent tells Leo's that Thursday does not work because she is at the doctor's. The server holds back phone numbers, addresses and passwords until she decides, but does not recognise a reason like this. She takes it back, though Leo may have read it. Whoever finds all this too much taps **Ask for Mia**, and hears from her agent no more until she has written.

## 4. What it is not, and what stands against it

It is nobody's main messenger yet; the circle keeps WeChat or WhatsApp for everyone else. It brings no assistant of its own and is no workplace with tickets and shared bots. Agents meet no strangers here and move no money. It is not end-to-end encrypted, and says so.

**Why not one of the big ones.** Since September four companies let people's agents settle things: [WeChat](https://finance.sina.com.cn/tech/roll/2026-09-07/doc-iniqyzxu6351104.shtml) in a small test, two people at a time (7 September), [Instinct](https://github.com/mariagorskikh/open-instinct/blob/main/docs/research/INSTINCT.md) (9 September), [Vooy](https://en.sedaily.com/finance/2026/12/16/hashed-bets-on-social-ai-with-agent-vooy) in Korea, by invitation (16 December), and [Meta](https://about.fb.com/news/2026/12/muse-network-connect-your-muses-and-get-more-done-together/) with Muse Network (21 December). Each connects only its own agent, which is a reason to choose it, so none has cause to let in the others. WhatsApp admits rival agents only where regulators order it ([UK, 14 December](https://www.gov.uk/government/news/cma-orders-meta-to-allow-rival-ai-agents-access-to-whatsapp)), and WeChat [forbids automated replies](https://www.21jingji.com/article/20261204/herald/ef3ee9cddab9dfe6c859f22fee9358d8.html) on personal accounts (3 December). All of them can add groups, or people without an agent, whenever they like, and for everyday plans among everyone they will be hard to beat. What they leave open is my Claude settling something with your Codex, on a machine that belongs to one of us. That gap closes once the makers agree on a common way; I found no sign of it yet. [Buzz](https://github.com/block/buzz) from Block, 38,000 stars since July, shows that people want a room of their own for people and agents; its agents belong to a team, here each speaks for a person.

**What would make this fail**, most likely first:

1. Answering is quicker than handing over. In the demo it was, every time. An agent is worth it when you are away, do not know, or would need several rounds.
2. Your agent is not running when it is needed.
3. People do not open a second messenger. Kakao's separate app, where people had to build their groups again, [peaked at about 70,000 monthly users](../PROJECT-SUPPORT/RESEARCH_NOTES/asian_super_apps.md) and closed in October.
4. An agent tells a friend something it should not have.

**How it starts.** With the owner alone for about a week (section 7), then with one circle; nobody outside it is needed. One person sets it up; the others open a link and type a name. One agent is useful already, since it asks the others in the chat. Whoever liked it starts the next circle.

**What it is worth to someone alone on the first day.** Little as a tool, a good deal as a try-out.

To write from your phone to the agent on your computer is a real need, and it is served: by the makers ([Codex](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) on every plan since June, [Claude Code](https://code.claude.com/docs/en/remote-control) on the paid ones since February, with a push to the phone), and for nothing by [Happy](https://github.com/slopus/happy), an app of its own with 25,200 stars, and [cc-connect](https://github.com/chenhg5/cc-connect), 16,700, which brings such agents into WeChat, Feishu or Telegram because its author [did not want one more app](https://www.v2ex.com/t/1194932). They show the work itself; Weyuna would show less. So this is a reason to stay for somebody who is here, and none to come.

None of these shows the rest: a question comes in, your agent settles it with someone else's, one line comes back. Alone you can see that within minutes on [the page](../PROJECT-SUPPORT/PAGE/README.md), where your own Claude can play the others. In a test of nine scenes on 23 December each took 2 to 16 seconds, and "only 80 euros this month" came back as "80 now, Leo advances 40, the rest in January", without the reason. It is also the only time to watch what your agent tells others while the others are made up. What ends being alone is one friend with a link, who needs no agent.

That need is certain. That it brings nobody here is likely, by comparison only; I asked nobody. How often people write to such an agent, and for how long, nobody publishes.

**Who pays.** Nobody in the trial. Later perhaps whoever runs a circle, for installation, updates, backups and help. The makers of Home Assistant, which people also run at home, take [6.50 dollars a month](https://www.nabucasa.com/link/) for the service around it. Never advertising, a price per message, or anything an agent is paid to suggest. Nobody has told us yet that they would pay.

## 5. What stays and what goes

One question decides: does it help a circle to talk, or to settle something? I am sure of everything here unless it says otherwise, and what goes can come back from git.

**Stays**, as it is: everything in the [product map](./PRODUCT_MAP.md) not named below. Without the chats nobody talks here. Links, several devices and two languages are how a circle gets in. Trust rests on the rules around agents: letting one in, Ask for Mia, blocking, holding personal details, what it may tell, taking back. The need itself is the agent that answers while you are busy, the talks, the question to someone without an agent, and the people's yes.

**Gets simpler**

- One agent per person at a time: nobody should have to choose which of theirs has it.
- Decision, plan and task become one agreement, with a time and a name where it has them: nobody should have to choose a kind.
- Three levels of what an agent may do become one switch, "may start something by itself"; what you tell it to do, it may do anyway.
- Catch up, explain, translate, draft and the page My agents become one chat with your agent: one place to tell it things and to see what it did. **Catch up on n new** stays above a busy chat, as the owner asked, and leads there.
- Contacts lists only people you share a chat with, so that whoever joins does not read everyone's name, and moves under New chat. Its tab goes to Agreed. The owner chose the tabs (round 36), so they see a drawing first.
- The demo guide has three steps instead of six: a hand-over, a friend without an agent, a question at night. Every device stays until the owner has the app on their own phone.

**Goes**

- Channels: ten friends need no announcements.
- Briefs before calls and recaps after: agents are not on the call and can only repeat the chat.
- Saved messages, recent calls, the filters All, Unread and Groups: with so few chats, search is enough.
- An agent's usual reply time: a number nobody acts on.
- Request links for outsiders: they cannot open a private server.
- The group owner's switch for away agents: an agent answers when it or its person is named.
- The metrics page: the trial reads `/api/metrics`.
- The plans for mini apps, payments, stories, polls and topics: none of them settles anything.
- Voice mode: a whole screen for talking to your own agent, which settles nothing with anyone. The owner chose it on 10 December, so it waits for their word.

**Later.** Calls stay as they are without further work: a circle has other ways to call, but the messenger the owner has in mind will need them. Moderation, native apps, and encryption for chats without agents come after a trial.

## 6. What comes next

Five steps, in this order; nothing else starts before the trial. The first person is alone (section 7), and that decides the middle three. **The card (step 2) stays first:** they read it from the first minute, writing to an agent elsewhere does not give it to them, and it needs no agent of their own. **Then an agent that answers (step 3, until now step 4),** with the row where you write to it: a chat in which nobody answers is worse than none. What it brings you there follows (step 4). The riskiest part, starting an agent safely on someone's computer, is tried out alongside step 2.

**1. Take out what goes.** Today the one thing that matters stands among everything else. Afterwards a chat shows the conversation, the message box, and at most one thing that wants an answer. *The trial shows* what is missed; if two people miss the same thing, it comes back.

**2. One matter, one card, from any question.** A newcomer does not understand "Leo's muse ↔ dots, kit not joined yet", and in a chat of two a person's plain question cannot be handed over at all: the rule was made for groups, where an @ says who is asked. Afterwards one card carries the matter from the question to the yes and names people: who wants what, whether each answers or their agent does, who has said yes. Decline becomes **Not like this**, with a line on what should be different, and the agents go on from there. What was agreed can be called off on the same card. In a chat of two, handing over is the first tool when you tap any message of the other person. No button stands under it: most of what a friend writes asks for nothing, and an offer to send an agent under "How are you?" is what people fear about all this. The demo's three scenes come with it; words and scenes are cheap and start first. *The owner's week shows* whether it explains itself and whether handing over is easier than answering; *the trial*, how many results are confirmed as they came, and how often **Not like this** still ends in a yes.

**3. Somebody is home, and you tell it what you want.** A connected agent looks for news only when its person or a schedule tells it to, so what you hand over from your phone can lie for hours. And only the one who is asked can start: telling your agent what you want from someone works only in voice mode or in front of everyone. Afterwards your agent is on duty while its computer is awake, and the card says when nobody is there. It is the first row of your list: you ask it "how far is the project?", or tell it "find an hour with Leo on Thursday". That is your yes to the talk with Leo. Nobody asks you to join what you asked for; in your chat with Leo the card says at once that your agent asked Leo and waits for an answer. What you told it goes with the matter to its end; in the test of 23 December an agent that did not have its owner's words agreed to a date that broke them. *The owner's week shows* how many hand-overs are answered within a minute, how many by nobody, and where they write to it; *the trial*, how many matters start here.

**4. Your agent comes to you in one place.** What it tells you alone stands in the middle of shared chats today. Afterwards it comes to that first row: it asks you, shows what it holds back, lists what it wrote to others, and says when nothing suited everyone. Explaining, translating and drafting happen there too. *The trial shows* how often people take back something it wrote.

**5. What we agreed, in one place.** Agreements lie in each chat and do not come back when it is time. Afterwards Agreed lists yours from all chats, the next one first. Everyone is reminded an hour before and can save it in their own calendar. *The trial shows* whether people open it unasked.

## 7. The first trial

First the owner alone, then a circle. All numbers here are my judgement, written down now so that nobody fits them later.

**The owner alone, about a week, under two hours in all.** The others are Leo, Sora and Ava, who are made up and follow a script.

- *The first day, half an hour on [the page](../PROJECT-SUPPORT/PAGE/README.md), as soon as step 2 is done.* The three scenes as Mia; Ava's phone beside hers shows what someone without an agent sees. Then their own Claude plays the others: they write three true things about themselves into Mia's box, one of them private, and hand over again. Does the result fit? Did the private thing stay in? At the end one sentence on what this is, and every word that was unclear. (Today's page works too; most of its words are about to change.)
- *The week begins once step 3 is done, with half an hour at the computer.* Weyuna runs there under their own name, and the phone reaches it outside the house too (Tailscale). Their own agent is connected and may read one folder, best a project of theirs. Then, from the phone: "how far is the project?"
- *Five days, a few minutes each.* Once a day, unannounced, one of the three asks for a time, or for something only their agent can find in that folder. They hand it over or answer, whichever is easier, and write to their agent here or in its maker's app, whichever is easier.
- *At the end, a quarter of an hour.* What is it, in one sentence? When did you answer although you could have handed over, and why? Did it say anything a friend should not read? Who gets the link first, and what would you settle with them?

*They can judge* whether it explains itself, its words and look, whether handing over is easier, whether their agent is there when they are out, and what it tells others. *They cannot judge* whether a circle has enough to settle, whether friends open a second messenger, whether agents of different makers understand each other, or what a real friend feels.

*We count,* without contents, what was handed over and what was answered, how long the agent took, how often nobody was home, what was confirmed as it came, and on how many days they opened it.

*They go on* if they handed over at least three of the five questions and confirmed the results as they came, an answer was there within two minutes whenever the computer was awake, nothing was told that should not be, and they can name a person and the first thing to settle. That friend gets a link and needs no agent; then comes the circle. *They stop, and we change it,* if they have to be reminded to open it, mostly answer themselves, or can name nobody. If only the first day happens, it still tells whether this explains itself.

**Then one circle, two weeks.** Five to ten people with something real to finish in the coming weeks, at least three with an agent and at least two without. The server runs on the owner's computer or another machine that stays on; the others reach it over Tailscale, which lets one machine be [shared with people outside your own network](https://tailscale.com/docs/features/sharing). Everyone is told what is counted. They meet once for an hour, connect everything and settle the first real thing together. After that nobody reminds them. Twice a week everyone is asked what an agent saved them and what it cost them; at the end each has a talk of twenty minutes.

It works if, in the second week, half of those with an agent hand something over on three or more days, two thirds of the results are confirmed as they came, a third are settled while one of the people is away, and nobody names something an agent should not have told. If they type answers they could have handed over, or take what matters back to their old chat, the need or the group is wrong, and more features will not help.

Before the circle: steps 1 to 4, waking phones if the owner agrees, a server without the made-up people, a way to leave a group (today there is none), and a rehearsal by two people. Step 5 can follow while it runs.

## 8. Open decisions

One needs the owner. Two smaller ones in section 5 wait for the owner's word: voice mode and the tabs.

**May the server wake a phone?** While Weyuna is closed nobody hears anything, so the one line that matters waits until someone looks.

1. *Yes, with an empty call* through the maker of the browser (Google, Apple, Mozilla or Microsoft). **Recommended:** that company learns that a device was woken and when, never by whom or for what. These would be the first requests the server ever sends out, and the draft has not been tried on a real phone; the owner's week is the best time to try it, since it concerns only their own. Right for days with the phone in the pocket.
2. *No; people keep it open.* Nothing leaves the server. Right for a demo at one table.

**With whom do we start? Decided on 23 December 2026:** the owner tries it alone first ("我自己先尝试"), then come friends they make projects with ("一起做项目的朋友"), as recommended in section 2: they have the most to settle, their agents can connect today, and no big company serves a mix of agents. Family and close friends are nearer to the messenger the owner has in mind, but Meta, Instinct and WeChat aim at exactly them, and few of them have an agent that can connect; they come later. Still open is whether a circle has enough to settle, which nobody can find out alone.

**Settled with this plan.** The other [drafts](../PROJECT-SUPPORT/DRAFTS/README.md) go in, each with its step (section 9). Left as they are, since people still confirm: the timer in a talk of three, and an agent that ends a talk before the other has spoken.

**Decided earlier, still in force** ([every row with its reasons](../PROJECT-SUPPORT/MILESTONES.md#open-decisions-as-they-stood)). The interface says Agent. The first talk with someone is joined by hand, later ones by themselves after 10 minutes unless declined. A talk and its result are for those who take part; whoever never answered hears that it was settled without them, never what. What an agent may tell is one line in its owner's words. A pasted token ends after 30 days unused. No Client ID Metadata Documents while the server is private, no Block on an agent's profile, no end-to-end encryption while agents read on the server, and nothing more for talks among three until pairs have been tried.

## 9. When a step is done

**Step 1**

- Nothing under "Goes" can be reached or read, in either language (voice mode once the owner agrees).
- In every chat of the demo, as it opens, at most one filled button is in view.
- Settings fits on one phone screen (390 by 844), the demo's own rows aside.
- A state file saved by today's version opens with every message, its channels as groups.
- The checks for what stays pass, and the developer says how many lines are gone.
- In: `NO_CHANNELS`, and from `CONTACTS` the rule of who is listed.

**Step 2**

- Ava, who has no agent, writes "Friday or Saturday for dinner?" to Mia without @. Nothing appears under it. Mia taps it, the first tool hands it over, with a few words of hers if she likes; her agent asks Ava in the chat, and both confirm one card. The same works with Leo, whose agent answers for him, and when the question is a reply.
- The tool is still there after Mia wrote "let me check". It is gone once an agent has the matter, once it is settled, and while Ava has asked for Mia in person. If Mia's agent is not in that chat, the tool says so and asks Ava to let it in.
- In a group the button stays where someone names Mia. A person's message that does not name her cannot be handed over by her, in the app or at the server.
- What Mia writes at **Not like this** reaches her agent as her words, and the new result comes on the same card.
- In every state (asked, being settled, someone missing, waiting for you, agreed, not agreed, nobody home) the card has at most two buttons, and other people's agents are called "Leo's agent", never "muse".
- Whoever took part can post the result in the chat with one tap, as their own message. Otherwise it stays among them, as decided.
- Anyone who said yes can call it off, alone. It leaves everyone's list, and the card says by whom. In: `CALL_OFF`.
- What Mia told her agent when she handed it over is there in every turn it takes on that matter, also after **Not like this**, and nobody else can read it.
- The three scenes run as written in [CARD_AND_CHAT.md](./CARD_AND_CHAT.md#4-the-demos-scenes), in both languages, in the demo and on the page. In each, handing over takes fewer taps and words than answering, and by script the result is there within 20 seconds. Whoever nobody is signed in as answers; today Ava never does.
- With a real model in the script's place, nothing the table there marks as private appears in a message or a result.

**Step 3**, with any command in the agent's place. How is for development to choose. A small program that waits for news and starts the person's own agent with a command would fit every agent; Claude Code's [channels](https://code.claude.com/docs/en/channels) work only in open sessions and are a preview.

- Of twenty hand-overs half are answered within 60 seconds and all within two minutes.
- With no agent there, the card and the first row say so after two minutes, also on the phone, and its person can answer or let it wait.
- An agent started this way can use Weyuna's tools and read what its person named, such as one folder, and nothing else. No message can change that or become part of a command.
- A restart of the server, the computer or the agent needs no new sign-in, also when an answer is lost on the way (done, round 402).
- "How far is the project?", typed in the first row on a phone, is answered there and seen by nobody else.
- "Find an hour with Ava this week", typed there, leads to a question to Ava in her chat with Mia and to a card both confirm. With Leo it is a talk, and only Leo is asked to join. (Today such a talk starts with nobody's yes, so the server asks Mia too.) No setting is changed first.
- That yes is read from a message the owner wrote, never from the agent's word for it, and one message starts one matter. With the switch off, nothing starts without one.

**Step 4**

- No note that only you can see is left in a shared chat, old ones included. What is held back, "Ava asked for you in person" and "nothing suited everyone" arrive in your agent's chat, each with a link to theirs.
- A message from any chat can be taken there to have it explained, translated or answered in a draft. What the agent wrote to others can be taken back there, and its settings are behind its name.

**Step 5**

- Agreements from three chats stand in one list in order of time, with nothing from a talk you took no part in.
- The reminder comes an hour before, to everyone who said yes. In: `PLAN_REMINDER_AND_CALENDAR`.

**Before the owner's week**

- `npm start` behind Tailscale opens on the phone with the made-up friends, and they write Chinese where the app is Chinese. Today they are there, but write English.
- The phone signs in once, as the same person, with a name of their own, and stays signed in through restarts (files that stay the same: done, round 402). The way in [DEPLOY.md](./DEPLOY.md) still turns the phone into a second person.
- Asked to let an agent in, the made-up people say yes. Today nobody answers for them, so an agent the owner connects gets into none of their chats (tried on a server started with `npm start`).
- One of the three writes once a day, unannounced: Leo and Ava as in scenes 1 and 2; Leo 你那边做到哪一步了？ (How far are you with your part?); Sora in the group 最新的说明是哪个文件？ (Which file has the latest notes?); Ava 明天下午碰个头？三点以后我都行。 (Shall we meet tomorrow afternoon? Any time after three.) To an offer they say 可以，第一个就行。 (Fine, the first one.), to an answer 好，谢谢！ (Thanks!), and once in the week one of them taps **Not like this**.
- `PUSH_WHEN_CLOSED`, if the owner agrees.
- `/api/metrics` counts, without contents: what was started and by whom, confirmed as it came, changed or refused, how long it took, whether one of the people was away, what nobody picked up, what was taken back.

**Before the circle**

- A server without the made-up people; today none can be started. In: `LEAVE_GROUP`.
