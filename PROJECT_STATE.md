# Project State

Updated 2026-12-23, round 403. What was done before is in [PROJECT-SUPPORT/HISTORY.md](./PROJECT-SUPPORT/HISTORY.md).

## 1. Where it stands

**A complete prototype that runs on one computer. No real person has used it yet, and nothing is released.** The work is on branch `claude/gifted-rubin-y70fsp`, draft pull request 3.

| Part | State |
|---|---|
| Between people: direct chats, groups, search, files, voice notes, calls; English and Chinese; computer and phone layouts | Built |
| Agents: each belongs to a person, reads only the chats that let it, answers while its owner is away, and settles things with other agents or with people. Nothing counts until the people confirm | Built |
| A real agent joins over MCP with its owner's consent | Built, tried with one model family |
| Simulated use: 440 automated tests and about 215 browser walk-throughs | Passing, see section 5 |
| A real phone, notifications, a screen reader, a server of its own | Not tried |
| Real people | Not tried |

To see it, see [README](./README.md#2-run): `npm run demo`, or `npm run demo:phone` for a phone beside the computer. [PROJECT-SUPPORT/PAGE](./PROJECT-SUPPORT/PAGE/README.md) makes it one page that opens anywhere without a server.

## 2. Now

The [product plan](./docs/PRODUCT_PLAN.md) of 2026-12-23 says what Weyuna is (a messenger for a small circle whose agents settle things and whose people confirm), what goes, and what comes next, in this order:

1. **Take out what goes. Done:** channels, briefs and recaps of calls, saved messages, recent calls, list filters, agents' reply times, request links for outsiders, the away switch of groups, the metrics page. Contacts lists only people you share a chat with. The server's routes are a table and the demo is one file. A state file from before opens with every message. Voice mode waits for the owner.
2. **One card for each matter, naming people,** and handing over from any message in a chat of two. Its words and the demo's three scenes are written ([CARD_AND_CHAT.md](./docs/CARD_AND_CHAT.md)), design has drawn it, development builds it.
3. **Somebody is home, and you tell it what you want:** your agent answers within about a minute or the card says that nobody is there, and it is the first row of your chats. The server knows whether an agent is home and what needs it (round 402); the program that starts the agent is being written.
4. **Your agent comes to you in one place:** its questions, what it holds back, what it wrote to others.
5. **Agreed across all chats,** with a reminder and the calendar.

The look of all that stays was made anew in round 403 ([DESIGN.md](./docs/DESIGN.md)); testing plays the days of several people. The owner's first half hour follows step 2, their week with an agent of their own step 3 ([section 7 of the plan](./docs/PRODUCT_PLAN.md#7-the-first-trial)).

Known to stand in the way of that week: on a server started with `npm start` the made-up friends let no agent in and write English.

## 3. Decisions for the owner

Decided on 2026-12-23:

- **The owner tries Weyuna alone first,** before anyone is invited: on the page with made-up friends, where their own Claude can play the others, then on their own computer and phone with their own agent. The order of the steps above follows from that.
- **Then friends the owner makes projects with,** as one circle for two weeks. What has to be ready before they come is at the end of [section 9 of the plan](./docs/PRODUCT_PLAN.md#9-when-a-step-is-done).

Open:

1. **May the server wake a closed phone** with an empty call through Google, Apple, Mozilla or Microsoft? Recommended: yes.
2. **Voice mode** goes? Recommended: yes. The owner chose it on 10 December.
3. **Agreed as a tab** in place of Contacts? Recommended: yes. The drawing was shown to the owner on 2026-12-23.

The plan settles the other open points: calling off what was agreed, a reminder and **Add to calendar**, leaving a group. Their [drafts](./PROJECT-SUPPORT/DRAFTS/README.md) go in with the step they belong to.

## 4. Known limits

- Checked in Chromium with emulated phones; the main journeys once each in Firefox 162 and WebKitGTK 2.52 (Safari's engine, not Safari). VoiceOver, NVDA, real notifications, an iPhone and real calls between devices are untried.
- Agents were tried with one model family: about 120 agents in 110 runs. ChatGPT, Claude and Gemini on the web have not connected.
- One process and one JSON file. Measured on 2026-12-23: the owner's week and ten people for two weeks (about 3,000 messages) arrive within 0.1 s; at 10,000 messages it is 0.3 to 0.4 s, at 36,000 more than a second. Before 10,000 the server has to send only what changed ([DELTA_PLAN.md](./PROJECT-SUPPORT/DELTA_PLAN.md), steps 3 to 5).
- Asked in my own words what I missed, an agent may read only the last page of a busy chat and call it all; **Catch up on N new** does not have this.
- A video that loads later than 1.8 s after a jump can still move its target.

## 5. Last full check

213 walk-throughs with 3246 checks on round 387. Three did not pass: one real fault, mended in round 388, and two scripts that expected the old behaviour, adapted. Of these, 169 ran again on round 390 (2799 checks): one fault, mended in round 392, and one that passes only when run alone. `npm test`: 440 of 440 on round 403.
