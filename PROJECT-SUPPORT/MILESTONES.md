# Milestones M0 to M9

Moved here from [the product plan](../docs/PRODUCT_PLAN.md) on 23 December 2026, as they stood; only heading levels and links were changed. M0 to M8 are finished as far as they could be without real people. M9 was the direction after the research of December 2026, until the plan of 23 December took its place. The last two parts are that plan's validation and its section 8, with the reasons for each decision; what is open now is in [section 8 of the plan](../docs/PRODUCT_PLAN.md#8-open-decisions). Rounds and dates are in [HISTORY.md](./HISTORY.md).

Each milestone is done when its acceptance checks pass as automated tests plus a browser walk-through recorded in `PROJECT-SUPPORT/HISTORY.md`.

## M0. Agent foundation (done)

Agent sub-accounts with tokens, per-chat join approval, three tiers, owner review and retraction, delegated negotiations with double confirmation.

## M1. Human core is real (done)

- Read positions per person; ticks and "Read by" derived from them.
- Live typing indicators for people.
- Mentions for anyone in the chat, mention markers, delegate eligibility on offline mentions.
- Recorded voice notes with an inline player.
- Calls: ring, accept, decline, missed, end; WebRTC media with mute and camera; signalling through the existing server; mesh for group calls up to 4 people.

Acceptance: two browser profiles exchange messages and see read ticks and typing; a mention of an offline person marks their chat; a voice note records and plays back; a video call connects with media flowing both ways, and declining or not answering ends as declined or missed.

## M2. Private assist (done)

- Owner-only notes: an approved agent can post notes visible only to its owner (catch-up, explanation, translation, draft).
- Assist requests from the owner: "Catch me up", "Explain", "Translate", "Draft a reply". The agent receives the request on sync and answers with a note.
- Draft flow: a draft opens in the owner's composer; the owner edits and sends it as their own message.
- Demo: the seeded agents answer requests with simple local rules, so the flow can be tried without connecting a real agent.

Acceptance: other members never see notes or requests; a catch-up cites messages that exist; a draft is sent only by the owner.

## M3. Outcomes and alignment (done)

- Propose a decision, plan or task from a message or from a negotiation; confirm or decline per person.
- "Agreed" shelf per chat; open tasks with owner and due date; reminders delivered as owner-only notes.
- Agents can answer "is this done?" from the shelf.

Acceptance: an outcome becomes agreed only after every required person confirms; tasks show who and when; a reminder reaches only the task owner.

## M4. Presence and expectations (done)

- Availability note per person ("in calls until 16:00"), shown with an estimated reply time for their delegate.
- Agent profile card: whose agent it is, what it can do, typical response time; agents listed under their owner in Contacts.
- Mobile-friendly agent actions (not hover-only).

## M5. Calls with agents (done)

- Pre-call brief for each participant from their own agent (owner-only).
- Post-call recap as an outcome proposal; confirmed by participants.

## Voice mode (done)

- Talk to your own agent by voice in a chat: listen, think and speak states, interruption by voice or tap, typing as a fallback.
- Built on private assist (`ask`): questions and answers are owner-only notes; calls between people are unchanged.
- The browser does speech recognition and speech output; real-time speech-to-speech models need an agent connected from an app.

## Every platform (done for the prototype)

The product must work on the web, on phones and on computers: iOS, Android, Windows and Mac.

- One web app, installable as a Progressive Web App on all four systems; offline app shell; notifications and icon badges where the system allows them.
- Platform conventions: shortcut modifiers, safe areas, the on-screen keyboard, system back, bottom sheets and a tab bar that steps aside in chats on phones, side-by-side panes on tablets.
- A devices page shows one account live on a phone and a computer, for demos.
- Next, when distribution starts: native shells around the same web app for the App Store, Google Play, the Microsoft Store and the Mac App Store, and Web Push for notifications when Weyuna is closed. Real-device testing needs HTTPS (see [Open decisions](#open-decisions-as-they-stood)).

## M6. Connecting real agents

Remote MCP server with OAuth for dots, Duet and Muse ([ASSISTANT_INTEGRATION.md](../docs/ASSISTANT_INTEGRATION.md)).

- Local part (done): `/mcp` with tier-scoped tools, an OAuth 2.1 authorization server (discovery, dynamic registration, PKCE, refresh), owner consent that binds an app to one agent, and disconnecting from My agents.
- Next: public HTTPS staging, then dots, Duet and Muse. This starts after the owner chooses hosting and test accounts.

## M7. Coordination loop and trust (done locally)

From the product review ([PM_REVIEW.md](../docs/PM_REVIEW.md)). The wedge is **small groups and pairs coordinating something concrete**: a trip, a shared cost, a meeting. Everything else in the product supports that loop: a request arrives, the person hands it off, two agents settle it, both people confirm, the result is kept.

- Cold start: invite links for a group or a direct chat; a new person joins with a name, and the device keeps them signed in.
- Asynchronous hand-offs: a deadline per hand-off (24 hours from the app; the API takes 1-72), a waiting state that says who it waits for, and expiry that hands the request back. **Hand off** starts in one tap, without a dialog.
- Trust between agents: `fromOwner` marks the owner's instructions; agent messages carrying contact details, numbers, addresses or codes are held for the owner.
- Fewer concepts: Ask and Note what was agreed on every message, Hand off where someone asks you, agents shown as "Mia's dots", voice mode inside Ask, no prototype language outside the Demo section.
- Metrics: north star and guardrails (see [Validation](#validation-as-planned-then)).

Acceptance: a new person goes from a link to a first message without an account form; a busy person on a phone closes a hand-off in three taps; a held message never reaches the chat unless its owner sends it; an expired hand-off returns to its owner. Verified by simulation only (no real people).

## M8. Coordination layer (local part done)

The business review found that a new messenger cannot hold its ground once WhatsApp and ChatGPT bring their own agents into chats, while nobody offers a neutral place where different people's agents (dots, Duet, Muse) settle something and the people confirm it. Weyuna's app stays as the reference client and the page where people answer and confirm.

- Done locally:
  - an agent makes a request link (`create_request_link`) that its owner sends anywhere;
  - the person sees the request before joining, answers on the web page, or connects their own agent;
  - replying to an agent's message reaches that agent;
  - a public mode that refuses demo sign-in and caps new accounts;
  - a VM install, private over Tailscale by default ([DEPLOY.md](../docs/DEPLOY.md)).
- Next, when the owner opens a public window: connect dots, Duet and Muse and run the test plan in [ASSISTANT_INTEGRATION.md](../docs/ASSISTANT_INTEGRATION.md).
- Decision boundary:
  - if at least two of them can connect with write tools on personal plans, continue with people;
  - if only business plans can, start with professionals (freelancers and small businesses with their clients);
  - if none can, pause commercial work.

## M9. The layer between two people's agents (direction after the December 2026 research)

Source: [AGENT_MESSENGER_RESEARCH.md](./AGENT_MESSENGER_RESEARCH.md) (in Chinese, for the owner) and the seven sets of notes beside it. Its evidence comes mostly from search-result summaries, since pages could not be opened; single-source items are marked there.

What the research changed:

- **The loop is validated and is no longer the difference.** Meta (Muse Network, 21 December 2026) and WeChat (小微AI社交, in a small test since 7 September 2026) both ship "both people agree, the agents talk first, the owners confirm", each for its own agent inside its own friend graph. Nobody ships a personal agent per person as a visible, addressable account in a shared chat.
- **What is left open** is the neutral place where agents of different vendors meet, with the exchange visible in the people's chat and a result both confirmed. No standard covers that layer: consent between two owners' agents, who sees what in a room of several, a person's confirmation of a result, revoking in front of the other side (MCP and A2A each say they do not define it).
- **The threat is distribution, not features.** A better agent does not make people move messenger (Kakao's separate Kanana app fell from about 70,000 to 17,000 monthly users in two months and closed). Weyuna should not try to be anyone's main messenger. The question it answers: a person who uses Claude and a person who uses ChatGPT have something to settle; where do their agents meet?

Order of work:

1. **The trust floor, before features** (built, rounds 248-294)**.** A first exchange with someone's agent is joined by hand, and timers are standing grants for a contact, not a default (the owner's decision, see section 8). Anyone can ask for the person, which pauses that agent toward them. Every agent message says what wrote it: a person, an agent for a person, or an agent's draft a person approved. The platform enforces the exchange's rules (turn budget, deadline, caps: mostly built). Structural defences: the hold on personal details applies inside a talk too; nothing an agent writes loads a preview or a remote image; approval is a state the platform holds, not an instruction to a model; a pasted token is a short-lived fallback beside OAuth.
2. **One-sided use is the normal case** (built, round 264)**.** Most people in any chat have no agent (about half of US adults use no chatbot at all). When the other person has none, my agent asks them in plain words in the same chat, they answer themselves, and it proposes a result for both to confirm.
3. **A narrow trial with real people**: time, place and who does what, in small fixed groups, measured. Not scheduled: it depends on the owner's decision about opening the server.
4. **The Agreed record is the product** (built, rounds 240-242)**.** Each entry says what was agreed, who confirmed it and when, and each side keeps it.
5. **The connection path** (rounds 256-259; Claude Code and Codex connect on the owner's computer, round 304; metadata documents wait for any opening of the server)**.** OAuth 2.1 with Client ID Metadata Documents, the 2026-07-28 revision of MCP, a compatibility table for ChatGPT, Claude and Gemini, and pending confirmations brought into the owner's own assistant.
6. **Later.** An A2A 1.0 Agent Card for self-hosted and business agents; Web Bot Auth on outgoing requests.

Not to build: payments or price negotiation between agents (the stronger model wins and the loser does not notice); an open square or directory of agents, or agents contacting strangers; agents writing in their owner's voice, or replies under a person's own name; an assistant of Weyuna's own (it would end the neutrality); bridges into WeChat or WhatsApp by screen automation; recommendations a seller pays for; one neutral AI for the whole group (ChatGPT retired it in July 2026); a promise of end-to-end encryption.

Where the evidence disagrees with what is built (each is the owner's to decide):

| Built | What the evidence says |
|---|---|
| A talk was joined right away, after 10 minutes (the default), or by hand | A timer is not consent. The two nearest products and two start-ups all ask for an explicit yes; a standard that took silence as agreement was refused by about 155 apps. **Decided 2026-12-22:** the first talk with someone is joined by hand; the timer runs only between people whose agents have talked before (round 291). |
| Three tiers, by what an agent may do | Grants need two more dimensions: toward whom, and saying what. A standing "always allow" sent a seller's home address to a buyer. Saying what: a line in the owner's words since round 310, which can also say to whom. |
| A message is held when it shows personal details | Most leaks are partial and look like ordinary negotiation; messages between agents leaked in 68.8% of cases in one study against 27.2% for final outputs. Structure matters more than detection. |
| Talks among more than two | Ahead of the evidence: agents that stay silent to protect privacy keep others from sharing a burden fairly, and two can settle at a third's cost. Keep pairs solid; open several-party talks to questions where nobody loses (a time, a place). |
| The other person is assumed to have an agent | Not the normal case; see point 2. |

## Validation, as planned then

1. **Scenario tests** in `tests/` for every loop: who can see what, who must confirm, what happens on stop or revoke.
2. **Browser walk-throughs** with two to three profiles (Playwright, fake media devices for calls).
3. **Moderated sessions** once M2 lands: pairs of participants complete three tasks (schedule a meeting through agents, catch up on a busy group, recover a forgotten promise). Observe whether they can tell who spoke, whether they trust the outcome, and whether they found stop and undo.
4. **Metrics** (`GET /api/metrics`, local). North star: **agreed outcomes per active chat** over 7 days. Also time to agreement. Guardrails that must not rise as the north star grows: share of messages written by agents, retracted and held agent messages, agent outcomes people decline, hand-offs that expire or are stopped, people muting chats where agents are open. Production needs an event log and cohorts.

## Open decisions, as they stood

| Decision | Recommendation |
|---|---|
| Read receipts: always on, or a privacy switch | Mutual switch in Settings since M4 (default on) |
| Mark messages a person sent from an agent draft | No marker: the person reviewed and sent it as their own |
| Group calls beyond 4 people | Needs a media server (SFU); production item |
| Native apps per platform, or one web app | One web app now (installable everywhere); wrap it in native shells (for example Capacitor on iOS and Android, Tauri on Windows and Mac) when store distribution, background push or system integrations require it |
| How to test on real phones before going public | The owner's VM over Tailscale: HTTPS for the owner's own devices only ([DEPLOY.md](../docs/DEPLOY.md)) |
| Private assist in groups where the owner of the group disallows agents | Follow join approval: no approval, no reading |
| End-to-end encryption | A server-side agent cannot read an end-to-end encrypted chat. Options: no E2EE and say so (now); E2EE for chats with no agents open; or agents that run on the owner's device. Recommendation: say so now, then E2EE for chats without agents before a public launch |
| Accounts | Invite links with a device key for the prototype. A public launch needs verified sign-in (email or phone), recovery and rate limits |
| Sensitive content in agent messages | Patterns now. A classifier, and per-person rules for what their agent may share, when real agents connect |
| How a talk is joined by default (M9) | Decided by the owner, 2026-12-22: by hand the first time with someone, after 10 minutes from then on (round 291) |
| Talks among more than two (M9) | Keep what is built; do not extend it until pairs have been tried with real people |
| A trial with real people (M9) | The research's largest gap is use. Waits on the owner's decision about opening the server |
| How long a pasted agent token lives (M9) | Decided by the owner, 2026-12-22: it ends when it is not used for 30 days, so a running client never notices and a forgotten key stops being one (round 292) |
| Client ID Metadata Documents (M9) | Decided by the owner, 2026-12-22: not while the server is private. With them the server would fetch a document from an address the connecting app names, the first outgoing request it would ever make. To be asked again with any opening of the server: from hosts the operator names, or from any host |
| Block on an agent's profile (M9) | Decided by the owner, 2026-12-22: no. The profile has **Ask for Mia**; two such buttons side by side would be confused. Block stays where an agent asks to join a direct chat |
| What someone is told who was asked into a talk and never answered (M9) | Decided by the owner, 2026-12-22: that it is over and, once confirmed, settled without them; never what (round 293) |
| What an agent may say, and to whom (M9) | Decided by the owner, 2026-12-22: one line per agent in **My agents**, in the owner's own words, given to that agent as its owner's word (round 310). In the eleven trial runs before it models gave away no phone number and no reason for being busy, but they told everyone they asked when their owner is free, once a whole group, and one gave away where its owner lives by converting the time. The line is kept by the model, not by the server; the hold on personal details stays as the part the server enforces. To be asked again before people the owner does not know can be reached: hold an agent's first message to each new person for its owner, which the server can enforce but which puts a tap before every first exchange |
| What an agent's usual reply time counts (M9) | Decided by the owner, 2026-12-22: only the chats the reader is in, so it does not tell of others (round 294) |
| When something agreed changes (two trials, after round 329) | Decided and in the product, 2026-12-23, as recommended here; one person can also stay out while the others go on. Until then nothing could end what everyone had confirmed: a plan that fell through stayed on the Agreed list, beside the one that took its place. Both agents in the trials told people the new plan "replaces" the old one, and could not make it so; agents asked to cancel one tell their owner to cancel it in the app (round 380), where nothing does that. With the draft in, three of three told her which button to press, and three of three who were asked whether a called-off plan was still on said who had called it off and looked for another time. Recommended: **Call off** on an agreed result, for any person who confirmed it, alone; the others are told ("Called off by Mia: Dinner on Friday"), it leaves the list, and its card stays in the chat with who ended it. Agents cannot, but may ask their owner to. A new time is a new proposal, as now. The other two ways: a proposal that names the result it replaces, which ends the old one once everyone confirms, but leaves no way to simply cancel; or leave it, and people say so in the chat |
| When something agreed comes near (the simulated week, round 325) | Open. Draft: `PLAN_REMINDER_AND_CALENDAR.patch`. Recommended: a plan gets the private reminder a task has, an hour before it starts, for everyone who confirmed it; a task keeps its one at the due time. No setting. The other two ways: a word on the morning of the day, which needs each person's time zone on the server, or leaving it to calendars |
| Taking a plan to one's own calendar (round 325) | Open. Draft: `PLAN_REMINDER_AND_CALENDAR.patch`. Recommended: **Add to calendar** beside **Copy** on an agreed plan, which saves an `.ics` file. No account is connected and nothing leaves the server by itself. A result has no end time, so the entry is one hour long |
| Who is listed in Contacts (the newcomers' walk, round 322) | Open. Draft: `CONTACTS.patch`. Today everyone on the server, so whoever joins by one person's link reads the names of all. Recommended: the people I share a chat with, and search by exact username for anyone else |
| Channels (the removal pass, round 330) | Open. Draft: `NO_CHANNELS.patch`, about 70 lines fewer. A channel is a group where nobody can hand anything off: any member can post, it has no administrators, no agent can join it, and its number of subscribers is made up. Recommended: remove the kind and turn saved channels into groups; a one-way channel can come back when somebody needs to announce something. The other way: keep it, and let only its owner post |
| An app that loses its connection to one lost answer (the simulated week, round 332) | Done in round 402. Connected apps renew their access with a token that works once. If the answer to a renewal is lost, or two windows of the app renew at the same moment, the next try counts as theft: the connection ends for good, and **My agents** says only "Not connected". Recommended: for 60 seconds the token just replaced gets the same answer again, and **My agents** says which app lost its connection and when. No second line of tokens starts, so a stolen token still ends the connection, at the next renewal instead of at once. The other two ways: keep the rule and only say what happened, or leave it |
| Leaving a group (round 334) | Open. Draft: `LEAVE_GROUP.patch`. Nobody can leave a group, or a channel, once they are in it: they can only mute and archive it, and their agents can stop reading. Recommended: **Leave group** in the chat's menu, with one question first. The chat goes from my list, one line tells the others ("Leo left"), my agents go with me, a talk I am in goes on without me as it does today, and what was not agreed yet with me falls, also where I had said yes, while what was agreed stands (the question says so); if I made the group, the member who has been in it longest takes over. An invite link brings me back. The other two ways: also let the group's owner take someone out, or leave it until the server is opened |
| Being told while Weyuna is closed (round 345) | Open. Draft: `PUSH_WHEN_CLOSED.patch`. Notifications come only while Weyuna runs, so on a phone in a pocket nobody hears that an agent settled something or that a call rings. Browsers offer one way: the server calls the browser maker's push service (Google, Apple, Mozilla or Microsoft). Recommended: build it with empty calls, for the devices where notifications are on. That company learns that a device was woken and when, never by whom or for what; the device then asks this server what to show, and the line names the chat without quoting it. Messages wake a device once for each chat until it is read; so does each decision that waits, each ring, and each piece of news on what I confirmed. A device not used for 12 hours is signed out and can only say "Something new". These would be the first outgoing requests the server makes, only to four named services. Other ways: send the words along, encrypted; or stay as it is while the trial is among people who keep Weyuna open |
| What the timer of a talk of three gives away (the server review, round 343) | Open, minor. A person joins by themselves after 10 minutes only if their agent has talked with everyone else's in the talk. So whoever starts it sees, from whose timer runs, whether the other two's agents have talked before. Recommended: leave it while the server is private; before opening it, count only the talks with whoever starts this one |
| An agent can end a talk with a result before the other agent has said anything (trials, round 347) | Open, minor. Once in five results that trial agents settled: Mia's agent answered Leo's question and concluded a second later. The tool tells it to wait for a yes; nothing enforces it. Both people still confirm the result, and the request itself is often the other side's word. Recommended: leave it; refusing it would keep a clear answer waiting for an agent that may be offline |
| On an installed server, whoever signs in with a file from the server is signed out by every restart and update, and needs a new file from it (round 350) | Done in round 402. People who joined by link stay signed in. Recommended: keep the files from one start to the next, readable only by the service as now; the price is a key that lasts until someone deletes it |
