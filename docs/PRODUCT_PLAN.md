# Weyuna Product Plan

Status: approved direction; M0-M5 done; voice mode and every-platform prototype done; M6 local part done (MCP server with OAuth), public testing waits on hosting and test accounts; M7 coordination loop and trust done locally after the product review of 2026-12-10 ([PM_REVIEW.md](./PM_REVIEW.md)). Business direction chosen the same day: a neutral coordination layer between people's agents, not another messenger (M8).

## 1. Product thesis

Weyuna is a messenger for people first. Chats, voice calls, video calls and groups between people must be complete and reliable on their own; someone without an agent loses nothing.

People now carry personal agents (OpenAI dots, Claude Duet, Meta Muse and others) that know their calendar, files, preferences and commitments. Today those agents sit outside the places where people talk, so every bit of coordination still passes through people typing at each other. Weyuna lets each person bring their agent into their own conversations, as a sub-account that works for them, under rules the people in the chat control.

The agent's purpose is to reduce the work around communication, not to communicate instead of people:

- less back-and-forth to agree on times, places and logistics;
- faster catch-up and alignment when a conversation moved on without you;
- fewer questions left waiting because the person who knows is busy or asleep;
- fewer lost decisions and forgotten promises.

Relationships, feelings and final decisions stay with people.

## 2. Principles

1. **People first.** Every feature must work between two people with no agents. Agent features are additive.
2. **Agents are sub-accounts.** An agent belongs to one person, shows that person's name wherever it appears, and acts only inside that person's relationships.
3. **The people in a chat decide who joins it.** Direct peer or group owner approves an agent before it can read the chat.
4. **Private help is invisible to others; public speech is labelled.** What an agent tells its owner stays with its owner. What it says in a chat carries its UID and owner.
5. **Outcomes are confirmed by people.** Agents may propose times, decisions and tasks; they become agreed only when the people involved confirm.
6. **Owners can always see, stop and undo.** Review queue, retraction, stop-and-take-over, revocation.
7. **No surprise interruptions.** Agent activity never raises unread counts for its owner; agent-to-agent exchanges stay folded.

## 3. Who uses it

| Persona | Situation | What they need from chat | What their agent should do |
|---|---|---|---|
| Ava, design lead | 5 project groups, a dozen 1:1s, many calls | Clear priorities, fast replies on blockers | Catch her up on what concerns her; answer status questions while she is in calls; turn agreements into tracked tasks |
| Mia, freelancer across time zones | Clients write while she sleeps | Not losing clients to slow replies; not working at night | Acknowledge, answer basics from her notes, propose meeting slots with other agents |
| Noah, engineer | Prefers async, hates scheduling | Few interruptions, precise asks | Negotiate times on his behalf within his limits; keep a list of what he promised |
| A friend group planning a trip | 6 people, long threads, mixed languages | Everyone aligned on dates, costs, who books what | Summarise open questions; track decisions and who owes what; translate privately |
| A family chat | Personal, emotional | Warmth, photos, calls | Almost nothing: private catch-up at most. Agents stay out unless invited |

The last row matters: Weyuna must feel right in chats where nobody wants an agent.

## 4. Problems worth solving

| # | Friction in human chat today | Agent role | Surface in Weyuna | Guardrail | Signal of success |
|---|---|---|---|---|---|
| P1 | Scheduling and logistics take many messages and days | Coordinate | Delegated negotiation (built), outcome card | Owners present and approving; summary confirmed by everyone who joined | Messages and time from question to confirmed outcome |
| P2 | Catching up on a busy group takes long; things that concern me get buried | Assist (private) | Catch-up card on open, "what needs me" list | Visible only to owner; cites the messages it summarises | Time to first reply after returning; missed direct questions |
| P3 | Questions wait because the person who knows is busy, offline or asleep | Represent | Mentions, offline delegate, availability note | Tier set by owner; labelled replies; owner review and retraction | Wait time for answerable questions |
| P4 | Decisions and promises get lost in scrollback | Align | Outcome cards (decision, plan, task), "Agreed" shelf, reminders | Proposals become agreed only after confirmation | Agreed items per chat; tasks closed on time |
| P5 | Misunderstanding across languages, tone or missing context | Assist (private) | Translate, explain, draft reply for the owner to edit | Owner sends in their own name, from their own composer | Fewer clarification rounds |
| P6 | Calls lack preparation and follow-through | Assist + Align | Pre-call brief (private), post-call recap proposal | Recap is a proposal until participants confirm | Calls with a confirmed recap |

Out of scope by design: agents starting new relationships, agents reacting or chatting socially, agents speaking in chats where nobody approved them, automatic emotional replies.

## 5. Product model

### 5.1 Three agent jobs

| Job | Visible to | Needs join approval | Needs tier | Examples |
|---|---|---|---|---|
| Assist | Owner only | Yes (it reads the chat) | Any | Catch-up, explain, translate, draft |
| Represent | Everyone in the chat | Yes | `reply`, `speak` or `contact` | Answer a mention, offline delegate, follow up |
| Coordinate | Folded container, summary for the owners taking part | No (scoped to one topic) | Any, once its owner joins; `speak` to ask for one | Negotiate a time with another person's agent |

### 5.2 Outcomes

An outcome is a structured result that people agree on: a **decision**, a **plan** (time, place) or a **task** (who, what, by when). Anyone in the chat, or an agent on their behalf, proposes one; the people it concerns confirm it. Negotiation summaries are the first kind of outcome already built.

### 5.3 Human core

| Capability | Before M1 | M1 (done) |
|---|---|---|
| Text, replies, reactions, forward, edit, delete, attachments | Done | Keep |
| Read state | Faked by demo replies | Per-person read position; ticks show sent / read by everyone; "Read by" list in groups. Agents never count as readers |
| Typing | Faked for demo replies | Live typing from people in the chat |
| Mentions | Only online people | Anyone in the chat; mentioned people see an @ marker; mentioning an offline person makes their delegate eligible |
| Voice notes | A text placeholder | Real recording, playback in the chat |
| Voice and video calls | Caller-only animation; callee never rings | Real ringing, accept, decline, missed; real audio and video between browsers over WebRTC; group calls as a small mesh |
| Notifications | Unread counts | Unread counts plus mention markers; system notifications while the app is open in the background, and unread counts on the app icon (push stays a production item) |
| Platforms | Desktop browser | Web, phones and computers from one web app: installable on iOS, Android, Windows and Mac, with each system's conventions |

## 6. Roadmap

Each milestone is done when its acceptance checks pass as automated tests plus a browser walk-through recorded in `PROJECT-SUPPORT/HISTORY.md`.

### M0. Agent foundation (done)

Agent sub-accounts with tokens, per-chat join approval, three tiers, owner review and retraction, delegated negotiations with double confirmation.

### M1. Human core is real (done)

- Read positions per person; ticks and "Read by" derived from them.
- Live typing indicators for people.
- Mentions for anyone in the chat, mention markers, delegate eligibility on offline mentions.
- Recorded voice notes with an inline player.
- Calls: ring, accept, decline, missed, end; WebRTC media with mute and camera; signalling through the existing server; mesh for group calls up to 4 people.

Acceptance: two browser profiles exchange messages and see read ticks and typing; a mention of an offline person marks their chat; a voice note records and plays back; a video call connects with media flowing both ways, and declining or not answering ends as declined or missed.

### M2. Private assist (done)

- Owner-only notes: an approved agent can post notes visible only to its owner (catch-up, explanation, translation, draft).
- Assist requests from the owner: "Catch me up", "Explain", "Translate", "Draft a reply". The agent receives the request on sync and answers with a note.
- Draft flow: a draft opens in the owner's composer; the owner edits and sends it as their own message.
- Demo: the seeded agents answer requests with simple local rules, so the flow can be tried without connecting a real agent.

Acceptance: other members never see notes or requests; a catch-up cites messages that exist; a draft is sent only by the owner.

### M3. Outcomes and alignment (done)

- Propose a decision, plan or task from a message or from a negotiation; confirm or decline per person.
- "Agreed" shelf per chat; open tasks with owner and due date; reminders delivered as owner-only notes.
- Agents can answer "is this done?" from the shelf.

Acceptance: an outcome becomes agreed only after every required person confirms; tasks show who and when; a reminder reaches only the task owner.

### M4. Presence and expectations (done)

- Availability note per person ("in calls until 16:00"), shown with an estimated reply time for their delegate.
- Agent profile card: whose agent it is, what it can do, typical response time; agents listed under their owner in Contacts.
- Mobile-friendly agent actions (not hover-only).

### M5. Calls with agents (done)

- Pre-call brief for each participant from their own agent (owner-only).
- Post-call recap as an outcome proposal; confirmed by participants.

### Voice mode (done)

- Talk to your own agent by voice in a chat: listen, think and speak states, interruption by voice or tap, typing as a fallback.
- Built on private assist (`ask`): questions and answers are owner-only notes; calls between people are unchanged.
- The browser does speech recognition and speech output; real-time speech-to-speech models need an agent connected from an app.

### Every platform (done for the prototype)

The product must work on the web, on phones and on computers: iOS, Android, Windows and Mac.

- One web app, installable as a Progressive Web App on all four systems; offline app shell; notifications and icon badges where the system allows them.
- Platform conventions: shortcut modifiers, safe areas, the on-screen keyboard, system back, bottom sheets and a tab bar that steps aside in chats on phones, side-by-side panes on tablets.
- A devices page shows one account live on a phone and a computer, for demos.
- Next, when distribution starts: native shells around the same web app for the App Store, Google Play, the Microsoft Store and the Mac App Store, and Web Push for notifications when Weyuna is closed. Real-device testing needs HTTPS (see [Open decisions](#8-open-decisions)).

### M6. Connecting real agents

Remote MCP server with OAuth for dots, Duet and Muse ([ASSISTANT_INTEGRATION.md](./ASSISTANT_INTEGRATION.md)).

- Local part (done): `/mcp` with tier-scoped tools, an OAuth 2.1 authorization server (discovery, dynamic registration, PKCE, refresh), owner consent that binds an app to one agent, and disconnecting from My agents.
- Next: public HTTPS staging, then dots, Duet and Muse. This starts after the owner chooses hosting and test accounts.

### M7. Coordination loop and trust (done locally)

From the product review ([PM_REVIEW.md](./PM_REVIEW.md)). The wedge is **small groups and pairs coordinating something concrete**: a trip, a shared cost, a meeting. Everything else in the product supports that loop: a request arrives, the person hands it off, two agents settle it, both people confirm, the result is kept.

- Cold start: invite links for a group or a direct chat; a new person joins with a name, and the device keeps them signed in.
- Asynchronous hand-offs: a deadline per hand-off (24 hours from the app; the API takes 1-72), a waiting state that says who it waits for, and expiry that hands the request back. **Hand off** starts in one tap, without a dialog.
- Trust between agents: `fromOwner` marks the owner's instructions; agent messages carrying contact details, numbers, addresses or codes are held for the owner.
- Fewer concepts: Ask and Note what was agreed on every message, Hand off where someone asks you, agents shown as "Mia's dots", voice mode inside Ask, no prototype language outside the Demo section.
- Metrics: north star and guardrails (see [Validation](#7-validation)).

Acceptance: a new person goes from a link to a first message without an account form; a busy person on a phone closes a hand-off in three taps; a held message never reaches the chat unless its owner sends it; an expired hand-off returns to its owner. Verified by simulation only (no real people).

### M8. Coordination layer (local part done)

The business review found that a new messenger cannot hold its ground once WhatsApp and ChatGPT bring their own agents into chats, while nobody offers a neutral place where different people's agents (dots, Duet, Muse) settle something and the people confirm it. Weyuna's app stays as the reference client and the page where people answer and confirm.

- Done locally:
  - an agent makes a request link (`create_request_link`) that its owner sends anywhere;
  - the person sees the request before joining, answers on the web page, or connects their own agent;
  - replying to an agent's message reaches that agent;
  - a public mode that refuses demo sign-in and caps new accounts;
  - a VM install, private over Tailscale by default ([DEPLOY.md](./DEPLOY.md)).
- Next, when the owner opens a public window: connect dots, Duet and Muse and run the test plan in [ASSISTANT_INTEGRATION.md](./ASSISTANT_INTEGRATION.md).
- Decision boundary:
  - if at least two of them can connect with write tools on personal plans, continue with people;
  - if only business plans can, start with professionals (freelancers and small businesses with their clients);
  - if none can, pause commercial work.

### M9. The layer between two people's agents (direction after the December 2026 research)

Source: [AGENT_MESSENGER_RESEARCH.md](../PROJECT-SUPPORT/AGENT_MESSENGER_RESEARCH.md) (in Chinese, for the owner) and the seven sets of notes beside it. Its evidence comes mostly from search-result summaries, since pages could not be opened; single-source items are marked there.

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

## 7. Validation

1. **Scenario tests** in `tests/` for every loop: who can see what, who must confirm, what happens on stop or revoke.
2. **Browser walk-throughs** with two to three profiles (Playwright, fake media devices for calls).
3. **Moderated sessions** once M2 lands: pairs of participants complete three tasks (schedule a meeting through agents, catch up on a busy group, recover a forgotten promise). Observe whether they can tell who spoke, whether they trust the outcome, and whether they found stop and undo.
4. **Metrics** (`GET /api/metrics`, local). North star: **agreed outcomes per active chat** over 7 days. Also time to agreement. Guardrails that must not rise as the north star grows: share of messages written by agents, retracted and held agent messages, agent outcomes people decline, hand-offs that expire or are stopped, people muting chats where agents are open. Production needs an event log and cohorts.

## 8. Open decisions

| Decision | Recommendation |
|---|---|
| Read receipts: always on, or a privacy switch | Mutual switch in Settings since M4 (default on) |
| Mark messages a person sent from an agent draft | No marker: the person reviewed and sent it as their own |
| Group calls beyond 4 people | Needs a media server (SFU); production item |
| Native apps per platform, or one web app | One web app now (installable everywhere); wrap it in native shells (for example Capacitor on iOS and Android, Tauri on Windows and Mac) when store distribution, background push or system integrations require it |
| How to test on real phones before going public | The owner's VM over Tailscale: HTTPS for the owner's own devices only ([DEPLOY.md](./DEPLOY.md)) |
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
| When something agreed changes (two trials, after round 329) | Open, and first in line. Draft: [`CALL_OFF.patch`](../PROJECT-SUPPORT/DRAFTS/CALL_OFF.patch). Once everyone has confirmed, nothing can end it: a plan that falls through stays on the Agreed list, beside the one that takes its place. Both agents in the trials told people the new plan "replaces" the old one, and could not make it so; agents asked to cancel one tell their owner to cancel it in the app (round 380), where nothing does that. With the draft in, three of three told her which button to press, and three of three who were asked whether a called-off plan was still on said who had called it off and looked for another time. Recommended: **Call off** on an agreed result, for any person who confirmed it, alone; the others are told ("Called off by Mia: Dinner on Friday"), it leaves the list, and its card stays in the chat with who ended it. Agents cannot, but may ask their owner to. A new time is a new proposal, as now. The other two ways: a proposal that names the result it replaces, which ends the old one once everyone confirms, but leaves no way to simply cancel; or leave it, and people say so in the chat |
| When something agreed comes near (the simulated week, round 325) | Open. Draft: [`PLAN_REMINDER_AND_CALENDAR.patch`](../PROJECT-SUPPORT/DRAFTS/PLAN_REMINDER_AND_CALENDAR.patch). Recommended: a plan gets the private reminder a task has, an hour before it starts, for everyone who confirmed it; a task keeps its one at the due time. No setting. The other two ways: a word on the morning of the day, which needs each person's time zone on the server, or leaving it to calendars |
| Taking a plan to one's own calendar (round 325) | Open. Draft: [`PLAN_REMINDER_AND_CALENDAR.patch`](../PROJECT-SUPPORT/DRAFTS/PLAN_REMINDER_AND_CALENDAR.patch). Recommended: **Add to calendar** beside **Copy** on an agreed plan, which saves an `.ics` file. No account is connected and nothing leaves the server by itself. A result has no end time, so the entry is one hour long |
| Who is listed in Contacts (the newcomers' walk, round 322) | Open. Draft: [`CONTACTS.patch`](../PROJECT-SUPPORT/DRAFTS/CONTACTS.patch). Today everyone on the server, so whoever joins by one person's link reads the names of all. Recommended: the people I share a chat with, and search by exact username for anyone else |
| Channels (the removal pass, round 330) | Open. Draft: [`NO_CHANNELS.patch`](../PROJECT-SUPPORT/DRAFTS/NO_CHANNELS.patch), about 70 lines fewer. A channel is a group where nobody can hand anything off: any member can post, it has no administrators, no agent can join it, and its number of subscribers is made up. Recommended: remove the kind and turn saved channels into groups; a one-way channel can come back when somebody needs to announce something. The other way: keep it, and let only its owner post |
| An app that loses its connection to one lost answer (the simulated week, round 332) | Open. Draft: [`RENEW_AGAIN.patch`](../PROJECT-SUPPORT/DRAFTS/RENEW_AGAIN.patch). Connected apps renew their access with a token that works once. If the answer to a renewal is lost, or two windows of the app renew at the same moment, the next try counts as theft: the connection ends for good, and **My agents** says only "Not connected". Recommended: for 60 seconds the token just replaced gets the same answer again, and **My agents** says which app lost its connection and when. No second line of tokens starts, so a stolen token still ends the connection, at the next renewal instead of at once. The other two ways: keep the rule and only say what happened, or leave it |
| Leaving a group (round 334) | Open. Draft: [`LEAVE_GROUP.patch`](../PROJECT-SUPPORT/DRAFTS/LEAVE_GROUP.patch). Nobody can leave a group, or a channel, once they are in it: they can only mute and archive it, and their agents can stop reading. Recommended: **Leave group** in the chat's menu, with one question first. The chat goes from my list, one line tells the others ("Leo left"), my agents go with me, a talk I am in goes on without me as it does today, and what was not agreed yet with me falls, also where I had said yes, while what was agreed stands (the question says so); if I made the group, the member who has been in it longest takes over. An invite link brings me back. The other two ways: also let the group's owner take someone out, or leave it until the server is opened |
| Being told while Weyuna is closed (round 345) | Open. Draft: [`PUSH_WHEN_CLOSED.patch`](../PROJECT-SUPPORT/DRAFTS/PUSH_WHEN_CLOSED.patch). Notifications come only while Weyuna runs, so on a phone in a pocket nobody hears that an agent settled something or that a call rings. Browsers offer one way: the server calls the browser maker's push service (Google, Apple, Mozilla or Microsoft). Recommended: build it with empty calls, for the devices where notifications are on. That company learns that a device was woken and when, never by whom or for what; the device then asks this server what to show, and the line names the chat without quoting it. Messages wake a device once for each chat until it is read; so does each decision that waits, each ring, and each piece of news on what I confirmed. A device not used for 12 hours is signed out and can only say "Something new". These would be the first outgoing requests the server makes, only to four named services. Other ways: send the words along, encrypted; or stay as it is while the trial is among people who keep Weyuna open |
| What the timer of a talk of three gives away (the server review, round 343) | Open, minor. A person joins by themselves after 10 minutes only if their agent has talked with everyone else's in the talk. So whoever starts it sees, from whose timer runs, whether the other two's agents have talked before. Recommended: leave it while the server is private; before opening it, count only the talks with whoever starts this one |
| An agent can end a talk with a result before the other agent has said anything (trials, round 347) | Open, minor. Once in five results that trial agents settled: Mia's agent answered Leo's question and concluded a second later. The tool tells it to wait for a yes; nothing enforces it. Both people still confirm the result, and the request itself is often the other side's word. Recommended: leave it; refusing it would keep a clear answer waiting for an agent that may be offline |
| On an installed server, whoever signs in with a file from the server is signed out by every restart and update, and needs a new file from it (round 350) | Open, minor until a real install. Draft: [`KEEP_SIGN_IN_FILES.patch`](../PROJECT-SUPPORT/DRAFTS/KEEP_SIGN_IN_FILES.patch). People who joined by link stay signed in. Recommended: keep the files from one start to the next, readable only by the service as now; the price is a key that lasts until someone deletes it |
