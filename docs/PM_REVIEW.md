# Product Review and Simulated Tests (2026-12-10)

A product-manager review of the prototype after M0-M6, the changes made in response, and how they were tested. No real people took part: every test is a scripted simulation in a browser. It was written on 2026-12-10; later rounds changed several of the changes it lists (the guide has six steps, and a hand-off starts in one tap with the 24-hour default), and `PROJECT_STATE.md` has the current state.

## 1. Verdict

The direction holds: a messenger where each person's own agent helps them coordinate, and people keep the relationships and the final say. The prototype was a feature-complete proof of concept, not yet a product someone could adopt. It had no way for a new person to arrive, it led with features other messengers already have, and it assumed agents answer within seconds.

The response narrows the product to one wedge: **small groups and pairs coordinating something concrete** (a trip, a shared cost, a meeting). The loop that has to work is: a request arrives, the person hands it off, the two agents settle it, both people confirm, and the result is kept.

## 2. Findings and status

### 2.1 P0: blocks adoption

| Finding | Change | Status |
|---|---|---|
| No cold start: no sign-up, invites or contacts; only seeded demo people could use it | Invite links for a group or for a direct chat. A new person opens the link, types a name and is in the chat; a key in the browser keeps the device signed in, and **Settings** offers a sign-in file to move it. Everyone sees "Kai joined with Ava's invite link" | Done (local) |
| The differentiator came last: the demo guide reached negotiation at step 6 of 9 | Guide reordered to ten steps that start with confirming what two agents settled, then a live hand-off, then inviting a friend. The seed includes a fresh request (Leo's agent asking Mia about the cabin share) to hand off | Done |
| Real assistants connect pull-only over MCP, so a hand-off may take hours, but the UI assumed seconds | A hand-off now has a deadline (2, 24 or 72 hours; default 24). The card shows who it waits for and when it comes back. If nothing is settled by then it expires and the owner's agent returns it with a private note and **Hand off** again | Done |
| No defence against prompt injection between agents | Agents are told which messages are their owner's instructions (`fromOwner`) and that everything else is information. An agent message that contains a phone or card number, an email, an address, a password or a code is held for the owner's approval instead of being posted | Done (pattern-based) |

### 2.2 P1: costs trust or clarity

| Finding | Change | Status |
|---|---|---|
| Too many concepts per message (up to 7 actions on my own message, 13 overall) | Three verbs on every message: **Ask** (my agent, privately), **Hand off** (when another person's agent asks), **Note what was agreed**. Forward, save, edit and delete moved to **More** | Done |
| The voice-mode waveform sat next to the call buttons and read as a call | Voice moved into the **Ask** menu as **Talk to {agent}** | Done |
| Agent IDs such as `mia/dots` were shown as names | Agents are shown as "Mia's dots", or "dots" when they are mine. IDs remain in profiles and the API | Done |
| The review banner asked owners to review every agent message | The banner appears only when a message is held for approval. **Recent activity** still lists everything | Done |
| Prototype language in the UI ("Simulated replies", "Prototype mode", "Connected to local demo", "Demo workspace", tier codes L1-L3) and a pinned message hardcoded to one chat | Removed or moved to a **Demo** section that only demo people see. Tiers are described in plain words. The pinned strip now shows outcomes waiting for my confirmation, in any chat | Done |

### 2.3 P2: needed before a public launch

| Item | Status |
|---|---|
| Real accounts (email or phone verification, recovery, rate limits) | Open. New accounts have one cap for the whole server, 30 an hour |
| Web Push when Weyuna is closed; native shells for the stores | Open |
| End-to-end encryption | Open. Agents must read a chat to help in it, so a chat cannot be end-to-end encrypted and readable by a server-side agent at once. Settings > Privacy now says what agents can read and that this version is not end-to-end encrypted. See [PRODUCT_PLAN.md](./PRODUCT_PLAN.md#8-open-decisions) |
| Metrics | Done (local): a north star and guardrails, computed on request (Section 3.4) |
| Business model | Covered in the separate business review in the conversation, not in this repository |

## 3. Simulated tests

### 3.1 Method

- **Unit and scenario tests** (`node --test`): 52 tests, 7 of them new in `tests/coordination.test.js` (sensitive patterns, holding and releasing, `fromOwner`, deadlines and expiry, the demo negotiation runner, invites, metrics).
- **Browser walk-throughs** with Playwright in headless Chromium: ten scripts (m1-m10), each driving two to four people in separate browser contexts against a fresh server. m1-m9 are the earlier milestone walk-throughs, updated where the UI changed on purpose; m10 is new.
- **m10 personas.** The people from the review do their core task, with the previous build (`f5b7423`) run side by side for the comparison:
  - Ava (organiser) invites a friend to the trip group;
  - Kai (new, on a phone, never used Weyuna) joins from the link;
  - Mia (busy, on a phone) hands off Leo's agent's request and confirms the result;
  - an agent that tries to post a card number in a group;
  - a hand-off nobody finishes in time;
  - a person whose browser is set to Chinese opens an invite.

### 3.2 Results

| Measure | Before | After |
|---|---|---|
| Actions on someone else's message | 6 | 5 |
| Actions on my own message | 7 | 4 |
| Controls in the agent strip | 5 | 4 |
| Buttons in the chat header | 5 | 4 |
| Agent IDs shown as names in the trip chat | 5 | 0 |
| Prototype or tier jargon on screen | 7 terms | none |
| New person: actions from opening a link to a first message | not possible | 4 (about 2.3 s scripted) |
| Busy person on a phone: taps from a request to an agreed decision | could not finish: demo agents did not negotiate | 3 |

Other checks in m10 that passed: the held message is visible only to its owner and never reaches the chat when discarded; the owner is interrupted only for that message; an expired hand-off says so and offers **Hand off** again; the join page follows a Chinese browser; a person who joined by link sees no demo guide or demo controls; no page errors.

Totals: `npm run check` passes, 52 of 52 tests pass, and the walk-throughs pass 180 checks (m1 9, m2 10, m3 12, m4 12, m5 19, m6 6, m7 25, m8 27, m9 33, m10 27).

### 3.3 Problems the simulation found and fixed

1. On a phone, a person who joined by link landed on the chat list instead of the chat. The join now opens the chat it was for.
2. The demo guide opened for a person who joined by link. It now opens only for the seeded demo people.
3. A newcomer's shelf button read "Agreed (0)" while proposals existed. It now reads "Proposed (n)" until something is agreed.
4. On a phone, the agent strip cut off its **Agents** button. The descriptive text now gives way to the actions on small screens.

### 3.4 Metrics

`GET /api/metrics` (local demo only) returns, over the last 7 days:

- **North star: agreed outcomes per active chat.** An active chat is one where people wrote. It counts coordination that ended in something both sides confirmed, not messages or time spent.
- **Time to agreement** (median minutes from the source message to agreement).
- **Guardrails**, which should stay low or steady while the north star rises: the share of messages written by agents, retracted agent messages, held messages, agent outcomes declined by people, hand-offs that settled rather than expired or stopped, and people who muted chats where agents are open.

### 3.5 Limits

- No real person used it. Scripted people do not hesitate, misread or give up, so the tap counts are lower bounds and say nothing about comprehension or trust.
- Chromium only, with phone emulation; no real iOS or Android devices.
- The demo agents follow scripts; real assistants may be slower, wordier or ignore the `fromOwner` rule.
- The sensitive-content check is a list of patterns, not a classifier: amounts of money and links pass, and unusual formats may slip through.
- Metrics are computed from local data on request; there is no event log or cohort analysis.
