# Project State

Updated 2026-12-23, round 394. What was done before is in [PROJECT-SUPPORT/HISTORY.md](./PROJECT-SUPPORT/HISTORY.md).

## 1. Where it stands

**A complete prototype that runs on one computer. No real person has used it yet, and nothing is released.** The work is on branch `claude/gifted-rubin-y70fsp`, draft pull request 3.

| Part | State |
|---|---|
| Between people: direct chats, groups, search, files, voice notes, calls; English and Chinese; computer and phone layouts | Built |
| Agents: each belongs to a person, reads only the chats that let it, answers while its owner is away, and settles things with other agents or with people. Nothing counts until the people confirm | Built |
| A real agent joins over MCP with its owner's consent | Built, tried with one model family |
| Simulated use: 420 automated tests and about 215 browser walk-throughs | Passing, see section 5 |
| A real phone, notifications, a screen reader, a server of its own | Not tried |
| Real people | Not tried |

To see it, see [README](./README.md#2-run): `npm run demo`, or `npm run demo:phone` for a phone beside the computer. [PROJECT-SUPPORT/PAGE](./PROJECT-SUPPORT/PAGE/README.md) makes it one page that opens anywhere without a server.

## 2. Now

Since 2026-12-23 four roles work side by side, and each checks what the others bring:

| Role | Task |
|---|---|
| Product | Who it is for, the one need, what it is not, how it can win; judge every feature and every waiting draft |
| Design | Every screen against one short set of principles; close the visual and interaction loops |
| Development | Front and back end together: the same behaviour with less code, then what the others ask for |
| Testing | Stress, functional and interaction tests as simulated people, with numbers and breaking points |

## 3. Decisions for the owner

Each has a recommendation in section 8 of [PRODUCT_PLAN.md](./docs/PRODUCT_PLAN.md); 1 to 6 have drafts in [DRAFTS](./PROJECT-SUPPORT/DRAFTS/README.md). The product role reviews the list first and brings back the one or two that matter most.

1. How an agreed result is called off. Today a plan that falls through stays on the Agreed list.
2. A reminder before a plan, and **Add to calendar**.
3. Leaving a group.
4. Being told while Weyuna is closed.
5. Who is listed in Contacts (today everyone reads everyone's name), and whether channels stay.
6. A minute's grace for an app that lost the answer to a token renewal.
7. A trial with real people.

## 4. Known limits

- Checked in Chromium with emulated phones; the main journeys once each in Firefox 162 and WebKitGTK 2.52 (Safari's engine, not Safari). VoiceOver, NVDA, real notifications, an iPhone and real calls between devices are untried.
- Agents were tried with one model family: about 120 agents in 110 runs. ChatGPT, Claude and Gemini on the web have not connected.
- One process and one JSON file: right for a handful of people, not for real traffic.
- Asked in my own words what I missed, an agent may read only the last page of a busy chat and call it all; **Catch up on N new** does not have this.
- A video that loads later than 1.8 s after a jump can still move its target.

## 5. Last full check

213 walk-throughs with 3246 checks on round 387. Three did not pass: one real fault, mended in round 388, and two scripts that expected the old behaviour, adapted. Of these, 169 ran again on round 390 (2799 checks): one fault, mended in round 392, and one that passes only when run alone. `npm test`: 420 of 420 on round 394.
