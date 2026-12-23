# Project State

Updated 2026-12-23, round 432. What was done before is in [PROJECT-SUPPORT/HISTORY.md](./PROJECT-SUPPORT/HISTORY.md).

## 1. Where it stands

**A complete prototype that runs on one computer. No real person has used it yet, and nothing is released.** The work is on branch `claude/gifted-rubin-y70fsp`, draft pull request 3.

| Part | State |
|---|---|
| Between people: direct chats, groups, search, files, voice notes, calls; English and Chinese; computer and phone layouts | Built |
| Agents: each belongs to a person, reads only the chats that let it, answers while its owner is away, and settles things with other agents or with people. Nothing counts until the people confirm | Built |
| A real agent joins over MCP with its owner's consent | Built, tried with one model family |
| Simulated use: 500 automated tests and about 215 browser walk-throughs | Tests pass; most walk-throughs are older than the new look, see section 5 |
| A real phone, notifications, a screen reader, a server of its own | Not tried |
| Real people | Not tried |

To see it, see [README](./README.md#2-run): `npm run demo`, or `npm run demo:phone` for a phone beside the computer. [PROJECT-SUPPORT/PAGE](./PROJECT-SUPPORT/PAGE/README.md) makes it one page that opens anywhere without a server.

## 2. Now

The owner looked at the app on 2026-12-23 and gave these directions, which come before the rest of the [product plan](./docs/PRODUCT_PLAN.md). The brief that everyone works from is [GOALS.md](./PROJECT-SUPPORT/GOALS.md).

The owner chose a picture of the new Weyuna ("put this version into the product quickly, I like this style"), so that picture comes first. Each part goes to the owner's page as soon as it is ready.

| Part of the picture | State | Who |
|---|---|---|
| Colours, faces as photographs, the chat list, Contacts | On the owner's page (rounds 404 to 409) | |
| The message box: **+** for photo, file and calls; **AI**, where a person wakes one of their agents with a goal. Nothing under the messages offers an agent any more | On the owner's page (411, 412); taking the old offers out of the server follows | Development |
| The chat: one writer is one face and one name, with **AI · muse** beside it when an agent wrote (the owner's wording); one small tab for what is new; everything about the chat on one page behind ··· | On the owner's page (414). On a computer it fills the window like a desktop messenger (432); next: one menu for a message there | Design |
| One light card for each goal, in eight states | On the owner's page: a result that waits for a yes and what was agreed (417); at work, a question back, words held back, no luck and "only for me" (419); **Another time** goes on until everyone has said yes anew (422). What my agent brings I see first and send on (429). What I asked a group and somebody has not answered is a goal at one tap, and ends at the time I choose (432). Next: the card says for whom it waits, and what to do when the time has come | Development |
| A tap on the read tick shows who has read it and, apart from them, which agents; never who has not | On the owner's page (421) | |
| 我 / Me: a page of one's own, and settings by direction: how my agent acts toward others, how I and my agent respond when another's comes | On the owner's page (414, 417), with one's own photograph and username (418). The door for a friend who comes by a link is in (424; the owner's page has no links). Whoever came in stays in, also after the server restarts (431), and comes in on a second device by a link that works once (432). Next: whoever joins reads from then on, and leaving a group | A helper |
| The demo's people are friends (a stall at the market, a birthday, a ski weekend) and no work group, with three scenes to try | On the owner's page (416); what the message box suggests, a time that suits everyone, now works there too (430); the fourth scene (who brings what) is next | The second developer |
| Connecting one's own agent with a tap: OpenAI's Dots, Claude's Duet, Meta's Muse and at first no other (the owner's word) | The tap is the yes, nothing is asked afterwards (412), one sheet leads to all three (415), and a line says so the moment one is in (417). It counts as ready once it has looked in, and on the owner's page a stand-in connects with the same taps (423). None of the three has connected for real, see decision 1 ([words](./docs/CONNECT.md), [facts](./PROJECT-SUPPORT/CONNECT.md)) | A helper |

Testing asks readers who have never seen it. On a scale from 0, "just like friends on WeChat", to 10, "just like Feishu", this morning's group chat got 6.3, the picture's 3.5, and a group with only people in it 1.1.

Behind these, as planned: one card for each goal (development), the words and the rules on trust (product), and people who have never seen it (testing). A program that starts Claude Code or Codex on the person's computer when something waits was built and is parked (`f553bdb`), since only the three connect at first. Voice mode is gone, on the owner's word (406); voice messages and calls stay. Then the owner's first half hour, and their week with an agent of their own ([section 7 of the plan](./docs/PRODUCT_PLAN.md#7-the-first-trial)).

For that week there is now a server to keep with the made-up friends on it, `npm run friends` (425). One thing stands in the way that no code settles: in three evenings played by language models, friends who have an agent wished 97 times that somebody would do something for them and never woke theirs; only the friend who always organises would have. Five ways to remind them at the message box moved nothing. Put into a moment of their own they did hand over: asked three times already (19 of 20), about to drive (16), going to sleep (12), nothing else to do (0). So the app teaches that moment in two places and offers nothing more. In four slow days, played five times with the friends apart, that example alone brought seven goals, and sixteen came once the organiser's own unanswered question came along at one tap; so that is built (432). Whether real friends do the same is what the first circle has to show.

## 3. Decisions for the owner

Decided on 2026-12-23:

- **The owner tries Weyuna alone first,** before anyone is invited: on the page with made-up friends, where their own Claude can play the others, then on their own computer and phone with their own agent. The order of the steps above follows from that.
- **Then friends the owner makes projects with,** as one circle for two weeks. What has to be ready before they come is at the end of [section 9 of the plan](./docs/PRODUCT_PLAN.md#9-when-a-step-is-done).

- **Friends, not work** ("more like WeChat, light is enough"). So Contacts stays the second tab, as in WeChat, and what was agreed lives behind the chat's menu.

Open:

1. **A door for agents.** Dots, Duet and Muse live in their companies' clouds and can only open an https address on the internet. The chats can stay in the private network: agents need `/mcp`, `/oauth/` and `/.well-known/`, nothing else. Until the owner decides, connecting is built and tried against stand-ins.
2. **Which plan and country is the owner's Claude billed in?** Duet needs a paid plan in one of 153 countries; mainland China, Hong Kong, the EEA, the UK and Switzerland are not among them. Else the first agent of their own is Muse (free) or Dots.
3. **Are words my agent wrote and I sent myself marked as AI?** Recommended: no, who speaks decides. What an agent sends is always marked.
4. **May the server wake a closed phone** with an empty call through Google, Apple, Mozilla or Microsoft? Recommended: yes.

The plan settles the other open points: calling off what was agreed, a reminder and **Add to calendar**, leaving a group. Their [drafts](./PROJECT-SUPPORT/DRAFTS/README.md) go in with the step they belong to.

## 4. Known limits

- Checked in Chromium with emulated phones; the main journeys once each in Firefox 162 and WebKitGTK 2.52 (Safari's engine, not Safari). VoiceOver, NVDA, real notifications, an iPhone and real calls between devices are untried.
- Agents were tried with one model family: about 120 agents in 110 runs. ChatGPT, Claude and Gemini on the web have not connected.
- One process and one JSON file. Measured on 2026-12-23: the owner's week and ten people for two weeks (about 3,000 messages) arrive within 0.1 s; at 10,000 messages it is 0.3 to 0.4 s, at 36,000 more than a second. Before 10,000 the server has to send only what changed ([DELTA_PLAN.md](./PROJECT-SUPPORT/DELTA_PLAN.md), steps 3 to 5).
- Many heavy reads by one person at the same moment (search, long histories) slow the others down; there is no limit per person.
- Asked in my own words what I missed, an agent may read only the last page of a busy chat and call it all; **Catch up on N new** does not have this.
- A video that loads later than 1.8 s after a jump can still move its target.

## 5. Last full check

213 walk-throughs with 3246 checks on round 387. Three did not pass: one real fault, mended in round 388, and two scripts that expected the old behaviour, adapted. Of these, 169 ran again on round 390 (2799 checks): one fault, mended in round 392, and one that passes only when run alone. None since the new look began (404): each part is looked at and tried by itself, and the full check follows when the picture is built. `npm test`: 507 of 507 on round 432, and 56 checks on the one-page version, on a phone.
