# Project State

Updated 2027-01-01, round 521. What each round changed is in [HISTORY.md](./PROJECT-SUPPORT/HISTORY.md); what comes in which order, and why, in the [product plan](./docs/PRODUCT_PLAN.md).

## In five lines

1. **Where it is:** it works, and no real person has used it yet. The owner tries it first, alone; on their word the first friend is asked.
2. **What can be tried today:** the private demo page on a phone: the switch 米粒 / 小雅 over the app, and nothing that explains it (the four steps of its guide stand only beside the phones on a computer's width). The friends in it are stand-ins; since round 517 only the word 演示 under my agent says so.
3. **Waiting for the owner's word:** which plan their Claude is on, and where it is paid. Also: whether everybody in a group sees a card that only some are asked about, and whether one tap may hand a group's whole day to the assistant (not built); whether friends may read which company's AI somebody uses (built, and held back on a branch). Decided on 26 December and built in round 516: under an assistant's question, only what is plainly an answer goes to it by itself (只给明显的回答). Its price, counted on lines that language models wrote: fewer than half of the real answers go by themselves (73 of 175), the rest wait for one tap on the asker's card. The owner chose it on a lower estimate, was shown the count, and keeps it (30 December). Decided on 25 December and built in round 510: an AI assistant reads only what it is given (只看交给它的). Decided on 30 December: nothing on a surface explains how the product works (这种话都不要了); the places the owner named were done in round 517, every other screen in round 518 (62 whole sentences are left of 164, and a test keeps them from becoming more). With it went the small line that told a friend what an assistant sees: nobody is asked, and it is read behind the assistant's mark. The read tick names an assistant only where people know it anyway (built as recommended; it can be turned back by itself).
4. **Not known yet:** no real phone, no real friend, no real Claude or ChatGPT has been tried. Everyone who tried it so far was a language model in a person's place.
5. **Next:** the owner's half hour, a week with their own assistant, an evening with the first friend, then the friends they make projects with.

The rest of this page is for whoever builds.

## 1. Stage

**A complete prototype that runs on one computer. No real person has used it yet, and nothing is released.** Its owner tries it first, alone; then one circle of friends they make projects with, for two weeks. The work is on branch `claude/gifted-rubin-y70fsp`, draft pull request 3.

To see it: the owner's private page (made-up friends, opens on a phone), `npm run demo` on a computer, `npm run demo:phone` for a phone beside it, `npm start` for a server of one's own ([README](./README.md#2-run)).

## 2. What stands

| Part | State | Next |
|---|---|---|
| **The look the owner chose:** light, close to WeChat, photographs as faces | In every screen, on phone and computer | |
| **The chat:** one writer is one face and one name, with **AI · muse** beside it where an agent wrote; a tap on the tick shows which people and, apart from them, which agents have read | Built; one menu for a message (433) | |
| **Goals at the message box,** the only way to an agent | Built; the box itself is lighter since round 490 (the owner: 输入框也改), and a private question of my agent turns it to my agent, so that an answer cannot reach the friend (496); my own question that somebody has not answered comes along (432), and my agent asks me with answers to tap (433); a goal without a message asks the others for me (440), and its name at the start of a line is enough to call it (443) | |
| **One card for each goal,** its result first to whoever gave it | Built; says who is missing (434), and the box says before the tap who is reminded, when and how (436); in a list, whoever has said nothing is asked for their line, never for a yes (484); whoever replied has their row, whatever it says, and a list in everybody's own words says 都回了, not 说好了 (493); a list is looked over, not agreed to: only whoever stands there in words not their own is asked 提到你的那行，对吗？, and where somebody is to pay, lend or owe it is agreed to as before (514); a friend's line reaches an agent by itself only where it is plainly an answer, and the card offers the rest: 小雅写了“…”，也给 dots 看吗？ (516) | What people typed themselves counts as their yes in the demo (one time: 443; their row of a list: 441); off on a server of one's own until its owner says. What I tell my agent while a card waits for my yes changes that card; until the new one is there nobody loses a yes or hears of it (495) |
| **Me:** settings by direction, a second phone or computer by a link that works once | Built (432); whoever joins a group reads from then on (434), and a group can be left (436) | |
| **Connecting Dots, Duet or Muse** in a few taps | Built, tried against stand-ins only; an address for them alone is ready and off (434) | See section 4 |
| **A server for friends** | `npm start` begins with nobody and prints a link for whoever comes first (439); `npm run friends` has made-up friends on it | The app says when that computer sleeps (440), friends get a message with the link at its end (446), a group can be renamed and somebody taken out (451). Next: a real evening with one friend ([the first ten minutes](./docs/FIRST_MINUTES.md)) |

## 3. What was learned

All of it from language models that played people. Real friends may differ.

- Readers who had never seen the group chat put it at 6.3 on a scale from 0 "WeChat" to 10 "Feishu" in the morning of 23 December, the owner's picture at 3.5.
- A newcomer who had read nothing walked the pages on 1 January, after every explaining sentence had gone: it knew at once whose assistant had written a line and when something was agreed, did not find out what an assistant can read, and ended a plan for everybody when it only wanted to drop out. Round 521 answers what it found with buttons, marks and states, not with sentences.
- Friends who have an agent do not think of it by themselves, and reminders at the message box moved nothing. They hand something over when they have to go, or have asked twice in vain. So the app teaches that moment in two places and otherwise only brings along the question I asked myself: in four slow days people used that sixteen times, against seven without it. Whether real friends do the same is what the first circle has to show.

## 4. What stands in the way

Open for the owner, with recommendations in [section 8 of the plan](./docs/PRODUCT_PLAN.md#8-open-decisions):

1. **An agent reads only what it is given** (decided by the owner on 25 December: 只看交给它的; built in round 510). Nobody is asked before a friend's agent comes (4ffbcf5, built as product recommends); the small line under its first message that said what it sees went on 30 December with the owner's rule against explaining text, and is read behind the agent's mark. The read tick names an agent only where the people there can know it (5bda4c9, built as product recommends; it can be turned back by itself). Decided on 26 December and built in round 516: while an agent's question stands under a friend's field, only what is plainly an answer goes to the agent by itself, and the asker's card offers the rest (只给明显的回答). Fewer than half of the real answers go by themselves; the owner was shown the count and keeps it (30 December). **No explaining text** (the owner on 30 December): round 517 took it from the places they named, round 518 from every other screen, and round 519 put the strip 也发给{name}的 AI × in the place of the last explaining row on a friend's side. The sheet 接上我的 Agent has one line back by the owner's word of 1 January (看得到：你交给它的，别人回它的; round 520). Still theirs to say: whether the wide demo page loses its line and its four steps. Still the owner's to say: whether everybody in a group sees a card that only some are asked about; whether one tap may hand a group's day to the agent (product's rule 1.7, not built). The rule is in the plan, section 8, and in docs/CARD_AND_CHAT.md.
2. **Which plan is their Claude on, and where is it paid?** It decides whether Duet or Muse is made ready first.
3. **May the server wake a closed phone?** Until then nobody hears anything while Weyuna is closed.
4. **Is a sentence my agent wrote and I sent myself marked as AI?** As built: no.
5. **A door for agents.** The three live with their makers and can only open an https address on the internet. The owner has said not yet, so stand-ins are used.

## 5. Known limits

- Checked in Chromium with emulated phones; the main journeys once each in Firefox 162 and WebKitGTK 2.52 (Safari's engine, not Safari). A real phone, notifications, VoiceOver, NVDA and calls between devices are untried.
- Agents were tried with one model family, about 120 of them in 110 runs. ChatGPT, Claude and Gemini on the web have not connected.
- One process and one JSON file. The owner's week and ten people for two weeks (about 3,000 messages) arrive within 0.1 s; at 10,000 messages it is 0.3 to 0.4 s, at 36,000 more than a second. Before 10,000 the server has to send only what changed ([DELTA_PLAN.md](./PROJECT-SUPPORT/DELTA_PLAN.md)).
- Many heavy reads by one person at the same moment slow the others down.
- Asked in my own words what I missed, an agent may read only the last page of a busy chat and call it all; **Catch up on N new** does not have this.

## 6. Last check

`npm test`: 789 of 789 on round 521, and 68 checks of the main journeys on the one-page version, on an emulated phone. The last full walk is older than the new look: 213 walk-throughs with 3246 checks on round 387, where one real fault was found and mended. Seventy-three for the present app stand in `tests/walks` (`npm run walks`) and run before every update, seven of them also in English at a computer; each fails when the page reports an error of its own in the console, and each notices faults built in on purpose for it.

## 7. Next step

The owner's first half hour on the page ([section 7 of the plan](./docs/PRODUCT_PLAN.md#7-the-first-trial)). What they say comes before everything in the third column above.
