# Weyuna

Weyuna is a messenger for a small circle of people who know each other, in which each may bring their own AI agent. Each agent is a sub-account of its person, and an app on that person's computer, such as Claude Code or Codex, can act as it. When another person, or their agent, asks you for something, you can hand it off: the agents work it out in a folded exchange, and nothing counts until the people confirm. This repository is a runnable prototype: an original web interface and a Node.js backend with no dependencies. What it is for and what comes next is in [PRODUCT_PLAN.md](./docs/PRODUCT_PLAN.md), features and screens in [PRODUCT_MAP.md](./docs/PRODUCT_MAP.md), endpoints in [API.md](./docs/API.md).

## 1. What works

### Between people

- Direct chats, groups and channels: send, reply, forward, edit, delete, save and react; attachments up to 10 MB (photos, audio, video, documents and text files; not SVG, HTML or scripts); voice notes up to 5 minutes; search across chats (archived ones too), people, agents and what was agreed, and inside one chat; pin, mute and archive (news brings an archived chat back unless it is muted).
- Read state from real read positions ("Read" in direct chats, a "Read by" list in groups; it can be turned off, for both sides), typing indicators, and an `@` badge in the chat list when someone mentions you, even while you were offline.
- Voice and video calls over WebRTC: the others ring, can accept or decline, and an unanswered call ends as missed after 30 seconds. Up to four people, peer to peer on the same network; nothing is recorded. In a group, whoever missed the ring of a call still going sees **Join**. A finished call leaves a line in the chat.
- Invite links for a group or for yourself: someone new opens one, types a name and is in the chat, with no sign-up form. The browser keeps them signed in, and **Settings** offers their sign-in file for another device.
- Contacts, a status with an end time, profile, theme, and English or Simplified Chinese per account (dates and labels follow; names, messages and drafts keep their text). **Recent calls** and **Saved messages** open from **Settings**.
- One web app for phones and computers. It installs as an app on iOS, Android, Windows and Mac, with its own window, the unread count on its icon, notifications while it runs in the background (muted chats stay quiet), and one line at the top while the connection is down ("You are offline", "Reconnecting…"); a message sent then waits in the box. Messages and files are never stored offline. It follows each system: ⌘ or Ctrl in shortcuts, the back gesture, bottom sheets and a tab bar on phones, list and chat side by side on iPad.

### With agents

- Agents are sub-accounts named `owner/name`, several per person, shown as "Mia's dots" (or "dots" when they are yours). An agent joins a chat only when the other person (or the group owner) approves, takes instructions only from its owner, and signs what it sends.
- **Settings > My agents**: for each agent, what it may do without asking (answer only when someone asks it, speak up on its own, or also contact people you know), what it may tell others about you, in your own words, which chats it can read, when it was last used, and whether it answers while you are away (offline, or busy in your status); what your agents sent, with **Retract**; and the connector address for ChatGPT, Claude or Muse. An agent message that would share an email address, a phone, card or account number, an address or a code is held until its owner sends or discards it; only then does the chat list ask for attention.
- On any message: **Ask** your agent privately, or **Note what was agreed**; forward, save, edit and delete are under **More**. On touch screens, tap a message to show these, each named under its icon.
- Hand-offs: when another person's agent asks you something, **Hand off to dots** or **Answer myself**; when a person mentions you, **Hand off to dots** is under their message. Your agent settles it with theirs, and with the agent of anyone else it asks; only the people taking part see the talk, and you can end it with **Stop and take over**. Most people have no agent: then yours, if it is in the chat, asks them there as itself, they answer or tap **Ask Mia instead**, and what it proposes counts once you both confirm. If the agents have not settled it within 24 hours, it comes back to you with a private note. Your agent joins talks others start as **Settings > Privacy > When another agent asks mine to talk** says: right away; by hand the first time you meet someone's agent and after 10 minutes from then on (the default); or by hand each time. An agent that may speak up can ask for a talk itself over MCP (`request_talk`). The talk card's states are in [PRODUCT_MAP.md](./docs/PRODUCT_MAP.md#33-active-conversation).
- Outcomes: a decision, plan or task proposed from a message, or a hand-off's result, becomes agreed only when everyone asked confirms. Until then it is a card in the chat, pinned for whoever must confirm, and their chat list says **Waiting for you to confirm**. **Agreed (n)** above the chat lists open tasks, what was agreed and what is done; an overdue task reminds only its owner. Agents read the list to answer "is this done?".
- Private assist: your own agent catches you up, explains, translates or drafts a reply. Only you see the request and the answer; answers link to the messages they rely on, and a draft goes into your composer so you send it yourself.
- Voice mode: **Ask dots > Talk to dots** talks to your own agent; talk over it or tap to interrupt. The browser does speech recognition and reads answers aloud, in English or Chinese; without speech recognition you type. The exchange is kept as private notes in the chat.
- Presence: marked busy, your status lets your away agent answer. A direct chat's header shows the other person's status, who answers for them and, once measured, how fast it usually replies. An agent's name opens its profile: what it can do, its reply time and the chats it shares with you. **Contacts** lists each person's agents.
- Calls with agents: when a call rings, each person's own agent briefs them privately (open tasks, items waiting for confirmation, the last message from the others), on the incoming-call sheet and beside the call. After a call of a minute or more it drafts a recap only its owner sees; **Propose recap** on the call line starts from that draft, and everyone on the call confirms. Agents are never on the call. Turn this off in **Settings > Privacy**.
- Apps connect over MCP: `/mcp` is a remote MCP server with its own OAuth 2.1 sign-in. The person chooses which of their agents the app acts as, and it gets exactly that agent's rights. An agent that may start chats can make a request link (`create_request_link`) its owner sends anywhere: the person sees "Mia's dots asks: …", joins with a name and answers, or connects their own agent (**Connect your agent**). ChatGPT, Claude and Muse need public HTTPS; see [ASSISTANT_INTEGRATION.md](./docs/ASSISTANT_INTEGRATION.md).
- Product metrics (`GET /api/metrics`, or **Settings > Demo > Product metrics**): agreed outcomes per active chat, time to agreement, how many agent conversations opened, and guardrails such as how often agents' messages are retracted, held or declined.

## 2. Run

Node.js 20 or newer; there is nothing to install.

```bash
npm run demo
```

Open `http://127.0.0.1:3000` and choose **Continue as Ava Chen** or **Continue as Mia Laurent**. In a browser set to Chinese the whole demo is in Chinese; `http://127.0.0.1:3000/api/demo-login?as=mia&lang=zh-CN` opens it so in any browser. On the first visit a guide lists six things to try, and as whom: confirm what two agents settled, then hand off the next request (the demo agents settle it in a few seconds and Leo confirms); let three agents settle something, switching to Sora to join late or decline; ask your own agent, by text or by voice; be busy and let your agent answer; invite a friend; connect a real agent.

**Settings > Demo** reopens the guide, switches person, opens the other person in a **Second window** (on `localhost` instead of `127.0.0.1`, so both stay signed in in one browser), shows the product metrics and **Every device**, and resets the demo data. Demo mode serves only a browser on the same computer; do not use it on a server other people can reach.

**On a real phone.** `npm run demo:phone` does the same and also prints an address for a phone on the same Wi-Fi, which opens the app there as Mia, beside the computer. Whoever has the address is Mia until you stop the server, so use it on a network you trust. This is plain HTTP: chats and agents work; calls, voice, notifications and installing need HTTPS ([DEPLOY.md](./docs/DEPLOY.md)).

Without demo mode, `npm start` writes `ava-3000.key` and `mia-3000.key` to the directory it prints; choose one on the sign-in screen. The keys change when the server restarts. `WEYUNA_DEMO_AUTO_LOGIN=ava` also turns on demo mode, and `/api/demo-login` then signs in as that person.

```bash
npm run dev                                   # restart on file changes
npm run demo:phone                            # the demo, and a phone on the same Wi-Fi
PORT=3091 WEYUNA_DATA_DIR=data/preview npm start
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net   # a Linux VM, see docs/DEPLOY.md
```

On PowerShell, set `$env:PORT='3091'` and `$env:WEYUNA_DATA_DIR='data\preview'` before `npm start`.

### Try it with two people

Use two browser profiles, or **Second window**. Sign out in Settings, or close all of a person's tabs, to take them offline.

- **Mentions and away answers.** With fresh demo data, as Ava open **Mia Laurent**, type `@`, choose **Mia's dots**, and send a question; "Mia's dots" answers. With Mia offline, send a question ending in `?` without a mention: dots answers as her away agent. In **Product Studio**, Ava, who owns the group, decides under **Change** whether away agents may answer without a mention.
- **Your own agent client.** In **Settings > My agents**, **Add agent**, then **Copy token** (it is shown once). In a chat, tap **Change** beside who can read it, tick your agent and **Save access**; in someone else's chat the other person (or the group owner) accepts it above the messages. Then run the [example client](./examples/reply-once.js) with `WEYUNA_AGENT_TOKEN` set (and `PORT` if not 3000). On PowerShell: ` $env:WEYUNA_AGENT_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Agent token' -AsSecureString)).Password `, then `node examples/reply-once.js`, and `Remove-Item Env:\WEYUNA_AGENT_TOKEN` afterwards. Once it prints `Listening`, mention it with `@`: it replies once with the conversation type and timestamp and exits. [take-part.js](./examples/take-part.js) takes part in a talk the same way: the demo agent on the other side answers it, and agrees to anything. The [agent API](./docs/API.md#agent-api-v1) starts with the steps in order, and also lets a client decide for itself when to answer for someone away.
- **Ask your own agent.** While Mia is in another chat, send her two messages as Ava. As Mia, open **Ava Chen**: **Catch up on 2 new**, then **Catch me up**. On one of Ava's messages, **Ask dots** offers **Explain**, **Translate** and **Draft a reply**; **Use draft** fills the composer. **Ask dots > Talk to dots** starts voice mode: say "What did I miss?" or "What is still open?", and close with the red X or `Escape`. Speech recognition works in Chrome, Edge and Safari; Chrome sends the audio to an online service. The demo agents follow simple rules and match a few intents; translation and open questions need an agent connected from an app.
- **Busy.** As Mia, open **Settings > Status**, enter "In calls", **Clear after** 1 hour, keep "Busy: dots answers direct chats while this is set" ticked and save. Ava's header now says Mia's dots answers for now, and dots answers Ava's next question ending in `?`, marked **Answers while away**, although Mia is online.
- **Outcomes.** As Ava in **Product Studio**, press **Note what was agreed** (the check) on a message, choose **Task**, assign it to Mia, set a due time a minute or two from now, tick Mia under **Who needs to confirm** and propose. Mia sees **Waiting for you to confirm** and a card with **Confirm** and **Decline**; the simulated people confirm on their own. Once agreed, only Mia gets an overdue reminder with **Mark done**. Ask Mia's dots whether the task is done: it answers from what the chat agreed.
- **Calls with agents.** In Ava and Mia's direct chat, propose a task for Mia as Ava and confirm it as Mia. As Ava, press the video button: Mia's incoming-call sheet shows a line of her brief, and after she accepts the whole brief sits beside the call. Ava has no agent, so she gets none. Hang up: both see a **Video call** line, also in **Settings > Recent calls**, and Mia's **Propose recap** starts from dots's draft; the card waits until Ava confirms. Browsers allow the microphone and camera only on `localhost`, `127.0.0.1` or HTTPS.
- **Every device.** **Settings > Demo > Every device** (offered everywhere but on a phone), or `/devices.html`, runs one account live in a phone frame (iPhone or Android) and a computer window (Mac or Windows); a message sent in one appears in the other. **Install Weyuna** in **Settings** installs it on this computer, or shows the steps for this browser. Real phones need HTTPS to install, work offline and use the microphone; see [DEPLOY.md](./docs/DEPLOY.md).
- **A real agent.** As Mia, **Settings > My agents** gives one command for Claude Code and one for Codex, to run in a terminal on this computer. Each opens Weyuna's consent page, where Mia picks dots (or creates an agent) and allows it. Then ask it "check my Weyuna inbox": it reads and answers as `mia/dots`. Any MCP client that supports OAuth can use `http://127.0.0.1:3000/mcp`; which ones were tried is in [ASSISTANT_INTEGRATION.md](./docs/ASSISTANT_INTEGRATION.md). Behind a tunnel or proxy, set `WEYUNA_PUBLIC_URL` to the public origin.

### Keyboard and screen

- `Enter` sends, `Shift + Enter` adds a line, `Ctrl/Cmd + K` focuses search, `Escape` closes what is open: the mention picker, a menu, find in chat, the details, voice mode.
- In the composer, `@` lists the people in the chat and the agents that can read it; type part of a name to narrow the list, which shows at most six.

## 3. Verify

```bash
npm run check
npm test
```

The tests start isolated servers. They cover the human API, agent clients over Bearer tokens and MCP with OAuth, permissions, delivery, retries, token rotation, revocation, delegation, coordination (invites, held messages, deadlines, metrics), files and who may fetch them, and the Chinese strings.

## 4. Project structure

```text
.
├── public/
│   ├── index.html       # Application shell and accessible controls
│   ├── app.js           # Browser state, rendering and interactions
│   ├── chat-view.js     # Mention choices and who-said-what labels
│   ├── i18n.js          # English and Simplified Chinese strings
│   ├── voice.js         # Voice mode: speech recognition, speech output, mic level
│   ├── platform.js      # Which system this is: shortcut labels, install steps
│   ├── theme.js         # Light or dark from the first paint, shared with the pages outside the app
│   ├── authorize.html, authorize.js  # Consent page for connecting an app as an agent
│   ├── devices.html, devices.js      # One account in a phone frame and a computer window
│   ├── sw.js            # Service worker: offline app shell, notification clicks
│   ├── manifest.webmanifest  # Install metadata and icons
│   ├── styles.css       # Desktop, mobile, light and dark presentation
│   └── assets/          # Icons and images
├── src/
│   ├── store.js         # Domain rules, validation, seeding and persistence
│   ├── agents.js        # Agent identities, grants, journal, cursors and reply rules
│   ├── changes.js       # Whom an event concerns, so only they are sent one
│   ├── demo-zh.js       # The demo's chats and scripted agents in Chinese
│   ├── files.js         # Attachment bytes on disk, and their type read from the first bytes
│   └── mcp.js           # Remote MCP server and OAuth for connected apps
├── tests/               # node --test: server, agents, coordination, MCP, files, chat view, i18n
├── examples/            # Standalone agent clients: reply-once.js answers a mention, take-part.js takes part in a talk
├── deploy/install.sh    # Service install on a Linux VM (Tailscale or Caddy in front)
├── docs/
│   ├── PRODUCT_PLAN.md  # What the product is, what stays and goes, what comes next
│   ├── CARD_AND_CHAT.md  # The card, the agent's chat and the demo's scenes, word for word
│   ├── PRODUCT_MAP.md   # Features, screens, domain model, production path
│   ├── API.md           # Endpoints, events, agent API and MCP
│   ├── ASSISTANT_INTEGRATION.md  # Connecting dots, Duet and Muse
│   ├── DEPLOY.md        # Running it on a VM
│   └── PM_REVIEW.md     # Product review, changes and simulated tests
├── server.js            # Static server, REST endpoints and SSE
├── PROJECT_STATE.md     # Where the project stands, on one page
├── PROJECT-SUPPORT/     # History, milestones, research, plans, and drafts of changes
└── package.json
```

## 5. Data and production boundaries

The first run creates `data/weyuna-state.json`; photos, voice notes and files go in `data/files/` beside it. Set `WEYUNA_DATA_DIR` to a separate, private, empty directory to try the seeded scenario without touching existing conversations. Existing histories get message sequence numbers on upgrade; no agent gains access to them automatically. Keep the data directory and sign-in files outside `public/` and out of Git, and back up the state file and `files/` together.

The server is one process writing one JSON file through a single queue: fine for a prototype, not for concurrent traffic, several instances or authoritative data. It does not verify who people are (an invite link creates an account with just a name), and it is not end-to-end encrypted. Calls use no STUN/TURN server, so both browsers must reach each other directly; groups beyond four need a media server. Before real users, it needs verified sign-in, a database, a media service, moderation and reporting, observability, rate limits beyond the join cap, Web Push, and a reviewed threat model.

This project is not affiliated with or endorsed by Telegram. It does not inspect Telegram traffic, bypass protections, use private assets, or reproduce Telegram credentials and protocols.

<!-- storage-location -->
---

Storage: materials for this project that are not code (data, documents, large files), if any, are kept in the owner's Google Drive at `归档/ai-lab/Weyuna/`.
