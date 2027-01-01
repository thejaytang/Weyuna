# Weyuna

Weyuna is a messenger for a small circle of people who know each other, in which each may bring their own AI agent: Claude's Duet, Meta's Muse or OpenAI's Dots. People chat. When something takes asking around, one of them gives their agent a goal at the message box; it writes from that person's account, marked AI, asks the others or their agents, and nothing counts until the people have said yes. This repository is a runnable prototype: an original web interface and a Node.js backend with no dependencies. What it is for and what comes next is in [PRODUCT_PLAN.md](./docs/PRODUCT_PLAN.md), every word on the screen in [CARD_AND_CHAT.md](./docs/CARD_AND_CHAT.md), endpoints in [API.md](./docs/API.md).

## 1. What works

### Between people

- **Chats** of two and in groups: write, reply, forward, copy, react, edit, take back; photos, files up to 10 MB (not SVG, HTML or scripts), voice messages up to 5 minutes. Pin, mute and hide a chat: a muted one counts in no number, and news brings a hidden one back unless it is muted. Search finds chats (hidden ones too), people, what was agreed and messages, and looks through one chat.
- **Who has read it:** ✓ it has arrived, ✓✓ everybody has read it. A tap says who, and names an agent only where people can know it anyway. It can be turned off, for both sides. Nobody is shown as online.
- **Calls,** voice and video, up to four people, peer to peer on the same network; nothing is recorded. An unanswered one ends after 30 seconds, and in a group whoever missed the ring sees **Join**. A line that drops for a few seconds changes nothing; after 15 seconds the others go on without that person. A finished call leaves a line in the chat.
- **Coming in** takes a link and a name, no sign-up ([its words](./docs/COMING_IN.md)). Whoever joins a group reads from then on, and can leave it. **Me > Privacy and account** brings a second phone or computer in, signs one out from afar, and saves a sign-in file for when all of them are lost.
- **One web app for phones and computers,** in English or Simplified Chinese, light or dark. It installs on iOS, Android, Windows and Mac, notifies while it runs in the background, and follows each system: ⌘ or Ctrl, the back gesture, sheets and tabs on a phone, list and chat side by side on a wide screen.
- **Small rules that hold:** What I am reading never moves: at the latest message I stay at the latest, further up I stay there, and a button says how many are new. A chat counts as read only while somebody looks at it, not in a hidden window or behind another page, and one with news opens where the news begins. Each chat keeps what I had begun to write. Without a connection what I send waits over the box and goes out by itself; messages and files are never stored offline. When the computer that runs Weyuna sleeps, the app says so and whose it is.

### With agents

- **An agent belongs to one person** and writes from their account: their face, their name, and the mark **AI · dots**, which nobody can switch off. It takes instructions only from its person, who sees all it wrote and can take it back. One person may have several.
- **A goal starts it.** **AI** beside the message box, or `@` and its name, turns the box to my agent; what I write there only it reads. It asks the others in the chat, or works it out with their agents, and what comes of it I see first. It counts once everybody asked has said yes. What the agents said to each other only the people taking part can read, and each can stop it. What I asked a group myself comes along at one tap, and whoever is missing is reminded once.
- **For me alone** it catches me up, explains, translates, or puts a reply into my message box, which I send myself.
- **What it reads:** only what I hand it, and what people answer it ([the rule](./docs/CARD_AND_CHAT.md#4-what-an-agent-reads)): the message I bring along, what is plainly an answer to its question, the unread messages when it catches me up. Where a friend's line may be an answer and is not plainly one, I am asked. Nothing else of a chat reaches it or its maker. Nobody has to let it in; behind the mark AI on what it writes stand whose it is and what it sees, and one tap there keeps it away.
- **What it may say:** a message with an email address, a phone, card or account number, a home address or a code waits until its owner sends it. What it may tell about me is one line in my words.
- **Me > My agents** connects one (Duet, Muse or Dots, [word for word](./docs/CONNECT.md)), says when it last looked in, and lets it answer while I am away. **Me > When another agent comes to me** says who answers: I, or my agent, after ten minutes or at once. Somebody else's agent I can keep away from me.
- **Apps connect over MCP:** `/mcp` is a remote MCP server with its own OAuth 2.1 sign-in. An app acts as exactly one agent, with that agent's rights ([ASSISTANT_INTEGRATION.md](./docs/ASSISTANT_INTEGRATION.md)).
- **Counting:** `GET /api/metrics` (in the demo) has numbers only: goals, agreed results, time to agreement, and how often agents' messages are taken back, held or declined.

## 2. Run

Node.js 20 or newer; there is nothing to install.

```bash
npm run demo
```

Open `http://127.0.0.1:3000`: you are Mia. Four friends have a stall at a market coming up; on Friday it is Nina's birthday, and Nina must not know what the others are up to. The guide behind **Me > Demo** says what to try: three of you find a time through your agents, a friend asks you something and your agent puts an answer into your message box, and what it answered while you slept. In a browser set to Chinese all of it is in Chinese; `http://127.0.0.1:3000/api/demo-login?as=mia&lang=zh-CN` opens it so in any browser. The friends are made up and follow a script, and so do the three agents: your dots, Leo's muse and Sora's duet.

**Me > Demo** opens the guide, switches person, opens the other person in a **Second window** (on `localhost` instead of `127.0.0.1`, so both stay signed in in one browser), shows **Every device**, and resets the demo data. Demo mode serves only a browser on the same computer; do not use it on a server other people can reach.

**On a real phone.** `npm run demo:phone` does the same and also prints an address for a phone on the same Wi-Fi, which opens the app there as Mia, beside the computer. Whoever has the address is Mia until you stop the server, so use it on a network you trust. This is plain HTTP: chats and agents work; calls, voice, notifications and installing need HTTPS ([DEPLOY.md](./docs/DEPLOY.md)).

**A server of your own, with the made-up friends.** `npm run friends` starts one to keep. It asks who you are, goes on where it was after a restart, and can stand behind Tailscale, for your phone ([DEPLOY.md](./docs/DEPLOY.md)). Choose the file it names, `mia-3000.key`, on the sign-in screen: you are Mia, and **Me** changes name and photo. At the first sign-in the friends begin, in Chinese if your browser is. They follow a script, and the app says so: they answer you and your agent, say no to a day that does not suit them, and once a day, at no fixed hour, one of them starts something for several of you. When somebody real joins by your link, the friends carry it in their names from then on. All this is kept in `data/friends`, and the demo in `data/demo`.

**A server for you and your friends.** `npm start` begins with nobody and prints a link. Open it and type your name: you are the first. **New group** asks for nothing but a name, and the link that opens over the new group brings your friends in. The printed link works once; every later start prints another one, which brings you in on a new phone within ten minutes. Friends can reach the server only while the computer is awake: on a Mac start it with `caffeinate -is npm start`. For phones on the same Wi-Fi, start it with `npm start -- --phone`: the printed link and those made in the app then have an address they can open, and the terminal also shows the printed one as a code for the phone's camera (no phone has scanned one from a terminal yet). That is plain HTTP, so there are no calls, voice messages or notifications; use it on a network you trust. For friends elsewhere see [DEPLOY.md](./docs/DEPLOY.md). A folder that has people already keeps them, with their sign-in files: to begin with nobody there, set `WEYUNA_DATA_DIR` to an empty one.

`WEYUNA_DEMO_AUTO_LOGIN=ava npm start` turns on demo mode, and `/api/demo-login` then signs in as that person.

```bash
npm run dev                                   # restart on file changes
npm run demo:phone                            # the demo, and a phone on the same Wi-Fi
npm run friends                               # a server of your own, with the made-up friends
npm start                                     # a server for you and your friends; it begins with nobody
PORT=3091 WEYUNA_DATA_DIR=data/preview npm start
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net   # a Linux VM, see docs/DEPLOY.md
```

On PowerShell, set `$env:PORT='3091'` and `$env:WEYUNA_DATA_DIR='data\preview'` before `npm start`.

### Try it with two people

Use two browser profiles, or **Second window**. Someone is away once they signed out (**Me > Privacy and account**) or closed all their tabs.

- **Away answers.** With Mia away, ask them something as Ava. While **Also to Mia's AI** stands under your line, it goes to dots too, and dots says that they will see it later. In a group the line has to mention them. **Me > My agents** switches that off.
- **Your own agent client.** One request from a signed-in page makes an agent and its token ([Start here](./docs/API.md#agent-api-v1), step 1). It has nothing until you give it something. Run the [example client](./examples/reply-once.js) with `WEYUNA_AGENT_TOKEN` set (and `PORT` if not 3000). On PowerShell: ` $env:WEYUNA_AGENT_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Agent token' -AsSecureString)).Password `, then `node examples/reply-once.js`, and `Remove-Item Env:\WEYUNA_AGENT_TOKEN` afterwards. Once it prints `Listening`, give it a goal: **AI** at the message box of any chat, its name, a few words, **Start**. It answers you alone, once, with the kind of chat and the time, and exits. [take-part.js](./examples/take-part.js) takes part in a talk the same way: the demo agent on the other side answers it, and agrees to anything. The [agent API](./docs/API.md#agent-api-v1) starts with the steps in order, and also lets a client decide for itself when to answer for someone away.
- **What your agent does for you alone.** At the message box tap **AI**. Where somebody waits for your answer their message comes along, and it offers **Help me reply** and **What does this mean?**; what you write there instead is a goal. The scripted agents follow simple rules and match a few intents; translation and open questions need an agent connected from an app.
- **A plan by hand.** Hold a message (right-click on a computer), choose **Make a plan**, say what and, if you like, when and who, and send it. The card stands in the chat until everyone named has said **Works for me**; the made-up friends do so by themselves. What was agreed is under **Our plans** in the chat's info.
- **Calls.** In Ava and Mia's direct chat, press the video button as Ava and accept on Mia's incoming-call sheet. Hang up: both see **Video call** with its length, and a tap on it calls again. Browsers allow the microphone and camera only on `localhost`, `127.0.0.1` or HTTPS.
- **Every device.** **Me > Demo > Every device** (offered everywhere but on a phone), or `/devices.html`, runs one account live in a phone frame (iPhone or Android) and a computer window (Mac or Windows); a message sent in one appears in the other. **Put it on my computer**, under **Me > Language and look**, installs it or shows the steps for this browser. Real phones need HTTPS to install, work offline and use the microphone; see [DEPLOY.md](./docs/DEPLOY.md).
- **A real agent.** Duet, Dots and Muse live in their companies' clouds and cannot open an address of this computer; [an address for them alone](./docs/DEPLOY.md#an-address-for-agents-alone) lets them in while the chats stay private. Claude Code and Codex can: [one command each](./docs/ASSISTANT_INTEGRATION.md#2-design), run in a terminal here. Each opens Weyuna's consent page, where Mia picks dots (or creates an agent) and allows it. Then ask it "check my Weyuna inbox": it reads and answers as `mia/dots`. Any MCP client that supports OAuth can use `http://127.0.0.1:3000/mcp`; which ones were tried is in [ASSISTANT_INTEGRATION.md](./docs/ASSISTANT_INTEGRATION.md). Behind a tunnel or proxy, set `WEYUNA_PUBLIC_URL` to the public origin.

### Keyboard and screen

- `Enter` sends, `Shift + Enter` adds a line, `Ctrl/Cmd + K` focuses search, `Escape` closes what is open: the mention picker, a menu, find in chat, the details.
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
│   ├── answers.js       # What is plainly an answer to an agent's question: one judge for the page and the server
│   ├── chat-view.js     # Mention choices and who-said-what labels
│   ├── i18n.js          # English and Simplified Chinese strings
│   ├── platform.js      # Which system this is: shortcut labels, install steps
│   ├── qr.js            # A link as a QR code, on a computer for the phone beside it
│   ├── theme.js         # Light or dark from the first paint, shared with the pages outside the app
│   ├── authorize.html, authorize.js  # Consent page for connecting an app as an agent
│   ├── devices.html, devices.js      # One account in a phone frame and a computer window
│   ├── sw.js            # Service worker: offline app shell, notification clicks
│   ├── manifest.webmanifest  # Install metadata and icons
│   ├── styles.css       # Desktop, mobile, light and dark presentation
│   └── assets/          # Icons and images
├── src/
│   ├── store.js         # Domain rules, validation and persistence
│   ├── agents.js        # Agent identities, grants, journal, cursors and reply rules
│   ├── changes.js       # Whom an event concerns, so only they are sent one
│   ├── demo.js          # The demo: its people, chats and texts, and what its made-up people and scripted agents do
│   ├── files.js         # Attachment bytes on disk, and their type read from the first bytes
│   └── mcp.js           # Remote MCP server and OAuth for connected apps
├── tests/               # node --test: server, agents, coordination, MCP, files, chat view, i18n
├── examples/            # Standalone agent clients: reply-once.js answers its owner once, take-part.js takes part in a talk
├── deploy/install.sh    # Service install on a Linux VM: over Tailscale, the way in use (docs/FIRST_CIRCLE.md). The server
│                        #   stays private for now, as its owner decided; the public door with Caddy is there and shut
├── docs/
│   ├── PRODUCT_PLAN.md  # What the product is, what stays and goes, what comes next
│   ├── CARD_AND_CHAT.md  # The message box, the card and the settings, word for word
│   ├── CONNECT.md       # Connecting Duet, Muse or Dots, word for word
│   ├── DESIGN.md        # How it looks and moves
│   ├── FIRST_CIRCLE.md, FIRST_CIRCLE.zh.md  # The first friends: what has to be ready, and what their organiser reads
│   ├── COMING_IN.md, FIRST_MINUTES.md  # The way in: a friend, a second phone, and whoever comes first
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

The first run of `npm start` creates `data/weyuna-state.json`; photos, voice notes and files go in `data/files/` beside it. The demo has a folder of its own, `data/demo`, and `npm run friends` has `data/friends`. Set `WEYUNA_DATA_DIR` to a separate, private, empty directory to try something without touching existing conversations. Existing histories get message sequence numbers on upgrade; no agent gains access to them automatically. Keep the data directory and sign-in files outside `public/` and out of Git, and back up the state file and `files/` together.

The server is one process writing one JSON file through a single queue: fine for a prototype, not for concurrent traffic, several instances or authoritative data. It does not verify who people are (an invite link creates an account with just a name), and it is not end-to-end encrypted. Calls use no STUN/TURN server, so both browsers must reach each other directly; groups beyond four need a media server. Before real users, it needs verified sign-in, a database, a media service, moderation and reporting, observability, rate limits beyond the join cap, Web Push, and a reviewed threat model.

This project is not affiliated with or endorsed by Telegram. It does not inspect Telegram traffic, bypass protections, use private assets, or reproduce Telegram credentials and protocols.

<!-- storage-location -->
---

Storage: materials for this project that are not code (data, documents, large files), if any, are kept in the owner's Google Drive at `归档/ai-lab/Weyuna/`.
