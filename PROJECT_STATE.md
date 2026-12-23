# Project State

Updated 2026-12-23, round 405. What was done before is in [PROJECT-SUPPORT/HISTORY.md](./PROJECT-SUPPORT/HISTORY.md).

## 1. Where it stands

**A complete prototype that runs on one computer. No real person has used it yet, and nothing is released.** The work is on branch `claude/gifted-rubin-y70fsp`, draft pull request 3.

| Part | State |
|---|---|
| Between people: direct chats, groups, search, files, voice notes, calls; English and Chinese; computer and phone layouts | Built |
| Agents: each belongs to a person, reads only the chats that let it, answers while its owner is away, and settles things with other agents or with people. Nothing counts until the people confirm | Built |
| A real agent joins over MCP with its owner's consent | Built, tried with one model family |
| Simulated use: 446 automated tests and about 215 browser walk-throughs | Passing, see section 5 |
| A real phone, notifications, a screen reader, a server of its own | Not tried |
| Real people | Not tried |

To see it, see [README](./README.md#2-run): `npm run demo`, or `npm run demo:phone` for a phone beside the computer. [PROJECT-SUPPORT/PAGE](./PROJECT-SUPPORT/PAGE/README.md) makes it one page that opens anywhere without a server.

## 2. Now

The owner looked at the app on 2026-12-23 and gave these directions, which come before the rest of the [product plan](./docs/PRODUCT_PLAN.md). The brief that everyone works from is [GOALS.md](./PROJECT-SUPPORT/GOALS.md).

| The owner's idea | What is being made of it | Who | Done when |
|---|---|---|---|
| It tastes of Feishu, as if at work; more like WeChat, light is enough | A new look and other words: friends instead of a work group, faces, white and green bubbles on a light page, one light card in place of an approval form, no presence. **The owner saw the picture of it and likes it; it is being built** | All: design the look, product the words, the second developer the demo's friends | Shown a screen for two seconds, people say "a chat with friends" |
| The faces look strange: simulate real ones | Photographs instead of letters, a group's picture made of its members' faces, an agent with its person's face. **Done** (round 405) | | |
| A tap on the read tick shows who has read it, and which agents | A small tick beside my own messages; a sheet with people, and agents apart from them; never who has not read it ([GOALS.md](./PROJECT-SUPPORT/GOALS.md), section 9) | Development (which agents really have), design (the sheet) | An agent that has read it is never taken for its person |
| Group chats are scattered: an agent belongs to its person and speaks from their account, marked; people keep their own faces; learn from the best | One writer is one face and one name, with **AI · muse** beside it when an agent wrote (the owner's wording); one bar on top, one pill, one left edge; a photo of one's own | Design, with development for the photo | A first reader says of every message who wrote it, person or agent, and finds nothing twice |
| **Hand off to dots** is everywhere: wake one of my agents at the message box, with a goal, and only then does it work | The offers under messages go. A quiet button at the box opens a goal, and a message can be brought along | Development | No agent is offered in the stream, and none starts without its person |
| Settings are a jumble: order them from the person's view, by direction | Me; how my agent acts toward others; how I and my agent respond when another's comes to me; this device; privacy and account | Design | Someone finds each setting at the first try |
| The four roles work, the coordinator sorts and assigns | This table | All | |

Behind these, as planned: one card for each goal (development), an agent that is home while its computer is awake (a second developer; the server's part is in, round 402), the words and the rules on trust (product), and people who have never seen it (testing). Then the owner's first half hour, and their week with an agent of their own ([section 7 of the plan](./docs/PRODUCT_PLAN.md#7-the-first-trial)).

Done today: what the plan takes out (round 400), the tester's first twelve faults but two (401), one look for everything ([DESIGN.md](./docs/DESIGN.md), 403).

Known to stand in the way of that week: on a server started with `npm start` the made-up friends let no agent in and write English.

## 3. Decisions for the owner

Decided on 2026-12-23:

- **The owner tries Weyuna alone first,** before anyone is invited: on the page with made-up friends, where their own Claude can play the others, then on their own computer and phone with their own agent. The order of the steps above follows from that.
- **Then friends the owner makes projects with,** as one circle for two weeks. What has to be ready before they come is at the end of [section 9 of the plan](./docs/PRODUCT_PLAN.md#9-when-a-step-is-done).

- **Friends, not work** ("more like WeChat, light is enough"). So Contacts stays the second tab, as in WeChat, and what was agreed lives behind the chat's menu.

Open:

1. **May the server wake a closed phone** with an empty call through Google, Apple, Mozilla or Microsoft? Recommended: yes.
2. **Voice mode** goes? Recommended: yes. The owner chose it on 10 December.

The plan settles the other open points: calling off what was agreed, a reminder and **Add to calendar**, leaving a group. Their [drafts](./PROJECT-SUPPORT/DRAFTS/README.md) go in with the step they belong to.

## 4. Known limits

- Checked in Chromium with emulated phones; the main journeys once each in Firefox 162 and WebKitGTK 2.52 (Safari's engine, not Safari). VoiceOver, NVDA, real notifications, an iPhone and real calls between devices are untried.
- Agents were tried with one model family: about 120 agents in 110 runs. ChatGPT, Claude and Gemini on the web have not connected.
- One process and one JSON file. Measured on 2026-12-23: the owner's week and ten people for two weeks (about 3,000 messages) arrive within 0.1 s; at 10,000 messages it is 0.3 to 0.4 s, at 36,000 more than a second. Before 10,000 the server has to send only what changed ([DELTA_PLAN.md](./PROJECT-SUPPORT/DELTA_PLAN.md), steps 3 to 5).
- Asked in my own words what I missed, an agent may read only the last page of a busy chat and call it all; **Catch up on N new** does not have this.
- A video that loads later than 1.8 s after a jump can still move its target.

## 5. Last full check

213 walk-throughs with 3246 checks on round 387. Three did not pass: one real fault, mended in round 388, and two scripts that expected the old behaviour, adapted. Of these, 169 ran again on round 390 (2799 checks): one fault, mended in round 392, and one that passes only when run alone. `npm test`: 440 of 440 on round 403.
