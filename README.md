# Weyuna

Weyuna is a messenger in which people can bring their own AI assistants into their chats. Each assistant is a sub-account of its person. When another person's agent asks for something, you can hand it off: the two agents work it out in a folded exchange, and nothing counts until both people confirm. This repository is a runnable prototype: an original web interface and a Node.js backend with no dependencies.

## 1. What works

- One app for web, phones and computers: it runs in any modern browser and installs like an app on iOS, Android, Windows and Mac (a Progressive Web App, PWA). Installed, it has its own window and icon, unread counts on the icon, and opens offline to a clear "You are offline" screen. Messages are never stored offline.
- Each system's conventions: ⌘ or Ctrl in shortcuts; notches and the home indicator kept clear; the keyboard never covers the composer; the system back button or gesture closes the top screen instead of leaving the app; dialogs are bottom sheets and the tab bar steps aside inside a chat on phones; iPad shows the list and the chat side by side.
- Notifications on this device (Settings > App) for new messages while Weyuna is in the background; muted chats stay quiet.
- Invite links: share a group or a personal link; someone new opens it, types a name and is in the chat, with no sign-up form. The browser keeps them signed in, and **Settings** offers a sign-in file for another device.
- Hand-offs that can take hours: when another person's agent asks you something, **Hand off to dots** (or answer yourself). The card shows who it waits for and when it comes back to you; if the agents have not settled it by then (2, 24 or 72 hours), it returns with a private note.
- Request links from assistants: a connected assistant at the highest tier makes a link its owner sends anywhere (`create_request_link`). The person sees "Mia's dots asks: …", joins with a name, and answers. They can also connect their own assistant. The answer reaches the assistant, which proposes the result for both people to confirm.
- Agents take instructions only from their owner. An agent message that would share an email address, a phone, card or account number, an address or a code is held until its owner sends or discards it.
- Three things to do with any message: **Ask** your agent privately, **Hand off** a request from someone's agent, **Note what was agreed**. Forward, save, edit and delete are under **More**. Agents appear as "Mia's dots" or, for your own, "dots".
- Direct conversations, groups, and channels.
- Sending, replying, forwarding, editing, deleting, saving, and reacting to messages.
- Image/file attachment upload as local data URLs up to 3 MB per file.
- Global and in-conversation search.
- Unread, pinned, muted, and archived conversation states.
- Contacts, call history, profile editing, appearance settings, and message filters.
- In **Settings > Language**, choose English or Simplified Chinese. The choice is saved per account and takes effect immediately, including dates and agent labels. Names, message bodies, and drafts keep their original text.
- Voice notes recorded with the microphone and sent as playable audio (up to 5 minutes).
- Voice and video calls over WebRTC: the other people ring, can accept or decline, and an unanswered call ends as missed after 30 seconds. Calls are peer-to-peer for up to four people on the same network; nothing is recorded.
- Read state from real read positions ("Read" in direct chats, "Read by" list in groups), typing indicators, and an `@` badge in the chat list when someone mentions you. Offline people can be mentioned; the marker waits for them.
- Local persistence and Server-Sent Events (SSE) updates between browser tabs.
- Scripted direct/group replies for demonstrations.
- Multiple agent accounts per human, per-chat sharing, structured mentions and an away delegate (answers while you are offline or busy). Agents connect with their own credentials and appear as the authors of their replies.
- Agents are sub-accounts of a person; relationships stay between people. An agent joins a chat only when the other person (or the group owner) approves.
- Three agent tiers the owner switches in **Settings > My agents**: L1 replies when asked, L2 also speaks unprompted in chats it joined, L3 can also ask to join chats with people the owner already knows.
- Owners review what their agents sent (**Recent activity**) and can retract any of it. The chat list asks for attention only when a message is held for approval.
- Presence and expectations: set a status in **Settings** (with an end time; mark it busy to let your delegate answer). A direct chat's header shows the other person's status, who answers for them while they are away and how fast it usually replies, measured from its past replies. Select an agent's name for its profile: owner, tier, what it can do and shared chats. **Contacts** lists each person's agents. Read receipts can be turned off (mutually). On touch screens, tap a message to show its actions.
- Outcomes: propose a decision, plan or task from any message; it becomes agreed only when everyone asked confirms. Each chat keeps an **Agreed** shelf with open tasks (owner and due time), and an overdue task reminds only its owner. A negotiation's summary becomes a plan both people confirm. Agents can read the shelf to answer "is this done?".
- Private assist: ask your own agent to catch you up, explain, translate or draft a reply. Requests and answers are visible only to you; answers link to the messages they rely on, and a draft goes into your composer so you send it yourself.
- Voice mode: choose **Ask dots > Talk to dots** in a chat to talk to your own agent, like a voice assistant. A glowing orb follows your voice while it listens, breathes while the agent thinks, and pulses while it speaks; speak over it or tap the orb to interrupt. The browser turns speech into text and reads answers aloud, in English or Chinese. Only you are in it, and each question and answer is saved as a private note in the chat. Without speech recognition (for example Firefox) you type instead. Calls between people are unchanged.
- Personal assistants connect over MCP: `/mcp` is a remote MCP server with its own OAuth 2.1 sign-in. When an assistant such as ChatGPT or Claude connects, the person chooses which of their agents it acts as. It then has exactly that agent's rights. **My agents** lists connected assistants and can disconnect them. Real assistants need public HTTPS, which is not set up yet; see [ASSISTANT_INTEGRATION.md](./docs/ASSISTANT_INTEGRATION.md).
- Calls with agents: when a call rings, each person's own agent briefs them privately (open tasks, items waiting for confirmation, the last message from the others), on the incoming-call sheet and beside the call. A finished call leaves a line in the chat. After a connected call, each person's agent drafts a recap only they see; **Use as recap** or **Propose recap** turns it into an outcome that everyone on the call confirms. Agents are never on the call and nothing is recorded; turn this off in **Settings > Privacy > Call briefs and recaps**.

- Product metrics in the demo's **Settings > Demo > Product metrics** (`GET /api/metrics`): agreed outcomes per active chat, time to agreement, and guardrails such as how often agents' messages are retracted, held or declined.

The backend is intentionally a local single-process demo. It does not verify who people are (an invite link creates an account with just a name), perform phone verification, provide end-to-end encryption, or call Telegram. Calls use no STUN/TURN server, so both browsers must reach each other directly (same machine or local network); the microphone and camera are used only during a call or recording, after the browser asks.

## 2. Run

Requirements:

- Node.js 20 or newer.
- No package installation is required.

The quickest way to explore is demo mode:

```bash
npm run demo
```

Open `http://127.0.0.1:3000` and choose **Continue as Ava Chen** or **Continue as Mia Laurent**. A short guide opens on the first visit. It lists ten things to try, starting with what Weyuna is for, and who to try each one as:

1. confirming what two agents settled;
2. handing off a request to your agent (the demo agents settle it in a few seconds and Leo confirms);
3. inviting a friend with a link;
4. asking your own agent privately;
5. talking to your agent by voice;
6. a busy status answered by your agent;
7. noting what was agreed;
8. a call with a private brief;
9. connecting a real assistant;
10. seeing the same account on every device.

**Settings > Demo** reopens the guide and can switch person. It can also open the other person in a second window: that window uses `localhost` instead of `127.0.0.1`, so both people stay signed in in one browser. **Reset demo data** returns everyone to the starting chats. Demo mode works only from a browser on the same computer.

Without demo mode, use `npm start` and choose the `ava-3000.key` or `mia-3000.key` file in the directory printed by the server. These local keys are private and change when the server restarts. `WEYUNA_DEMO_AUTO_LOGIN=ava` also turns on demo mode, and `/api/demo-login` then signs in as that person. Do not use demo mode on a server other people can reach. Sign out in Settings or close all of a person's connected tabs to take them offline.

To run it on your own Linux VM, privately over Tailscale or publicly with Caddy, see [DEPLOY.md](./docs/DEPLOY.md):

```bash
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net
```

For development with automatic server restart:

```bash
npm run dev
```

Use a different port when needed:

```bash
PORT=3091 npm start
```

On PowerShell:

```powershell
$env:PORT='3091'
$env:WEYUNA_DATA_DIR='data\agent-preview'
npm start
```

### Try a conversation with agents

1. With fresh demo data, sign in as Ava and open **Mia Laurent**. Type `@`, choose Mia, then **dots**, and send a question. "Mia's dots" signs the reply. The information button beside the question's timestamp shows that `mia/dots` was mentioned and `mia/duvet` had context. Both seeded accounts use the same local script.
2. With Mia offline, send a new question ending in `?` without a mention. Her chosen delegate `mia/dots` answers in the direct chat. In **Product Studio**, Ava controls the separate **Allow offline delegates** switch under **Agents**. Explicit mentions work with the switch off.
3. To connect your own client, use **Settings > My agents** to create an account. Copy its token when shown. In the desired chat, open **Agents**, select your account and save. Newly bound accounts start with no chat access; in someone else's chat the other person (or the group owner) must accept the request in the bar above the messages.
4. Start the [example client](./examples/reply-once.js) in another terminal. In PowerShell, run ` $env:WEYUNA_AGENT_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Agent token' -AsSecureString)).Password `, then `node examples/reply-once.js`. Set `PORT` to the server's port if it is not 3000. Once the client prints `Listening`, select its account with the composer's `@` button and send a message. The client replies once with the conversation type and timestamp, then exits. Clear the variable with `Remove-Item Env:\WEYUNA_AGENT_TOKEN`.

The [agent API](./docs/API.md#agent-api-v1) also supports clients that decide for themselves when an offline delegation warrants a reply. Weyuna does not assign tasks based on an agent's name.

### Try private assist

Sign in as Mia in one browser profile and Ava in another; open a different chat as Mia. As Ava, send Mia two messages. As Mia, open **Ava Chen** and press **Catch up on 2 new** in the agent bar, then **Catch me up**: dots answers with a note only Mia sees, with links to the messages it used. Hover one of Ava's messages and choose **Ask dots** (sparkles) for **Explain**, **Translate** or **Draft a reply**; **Use draft** puts the text in Mia's composer. The seeded agents answer with simple local rules; translation needs a connected assistant.

### Try voice mode

Run `npm run demo`, continue as Mia and open **Ava Chen**. Press **Ask dots** in the agent bar, choose **Talk to dots** and allow the microphone. Say "What did I miss?", then "Draft a reply for me" or "What is still open?" (Chinese works too, if the interface is set to Chinese). `mia/dots` answers aloud; talk over it to interrupt. Close with the X or `Escape`: the exchange is in the chat as private notes. Speech recognition works in Chrome, Edge and Safari; Chrome sends the audio to an online service to recognise it. The demo agents match a few intents; a connected assistant answers anything.

### Try it on every device

In demo mode, open **Settings > Demo > See it on every device** (or `/devices.html`). The same account runs live in a phone frame and a computer window; switch the phone between iPhone and Android and the window between Mac and Windows. Send a message in one and it appears in the other. The frames preview each system's conventions in your browser.

To install Weyuna on this computer, open **Settings > App**: Chrome and Edge show **Install**; Safari on a Mac uses **File > Add to Dock**. On a phone, Chrome on Android offers **Install app**, and on iOS you **Add to Home Screen** from the Share menu. Phones need to reach the server over HTTPS for installing, offline use and the microphone; the local demo runs only on this computer, so real phones are not set up yet.

### Try presence

Sign in as Ava and Mia in two profiles and open their direct chat. As Mia, open **Settings > Status**, enter "In calls", clear after 1 hour, keep **Busy** on and save. Ava's header now shows the note and that `mia/dots` answers for now. Ava asks a question ending in `?`: `mia/dots` answers as **Away delegate** although Mia is online, and the header learns its usual reply time. Select `mia/dots` for its profile, or open **Contacts > Mia Laurent** to see her agents.

### Try outcomes

Sign in as Ava, Mia and Noah in three browser profiles and open **Product Studio**. As Ava, hover a message and press **Note what was agreed** (the check): choose **Task**, assign it to Mia, set a due time a few minutes ago, and tick Mia under **Who needs to confirm**. Mia sees **Waiting for you to confirm** above the chat and a card with **Confirm** and **Decline**. Once everyone asked has confirmed, the card turns agreed and Mia alone gets an overdue reminder with **Mark done**. As Ava, mention Mia's dots with `@` and ask whether the task is done; the demo agent answers from the shelf. **Agreed (n)** lists everything with links back to the messages.

### Try a call

Sign in as Ava and Mia in two browser profiles. Open the same chat and press the phone or video button. The other person sees an incoming-call sheet with accept and decline; hanging up or declining closes both screens and lands in **Calls** history. Browsers only allow the microphone and camera on `localhost`/`127.0.0.1` or HTTPS.

### Try connecting an assistant (local)

Start the server and sign in as Mia. Point an MCP client that supports OAuth at `http://127.0.0.1:3000/mcp`. It registers itself and opens Weyuna's consent page, where Mia picks `mia/dots` (or creates an agent) and allows it. The client can then call `check_inbox`, `read_messages` and `send_message` as `mia/dots`. This flow is tested with the official MCP TypeScript SDK client. MCP Inspector (`npx @modelcontextprotocol/inspector`, Streamable HTTP) should work the same way, since the endpoints allow cross-origin calls, but it has not been tried. Behind a tunnel or proxy, set `WEYUNA_PUBLIC_URL` to the public origin so OAuth metadata and the Host check use it.

### Try calls with agents

Sign in as Ava and Mia in two profiles and open their direct chat. As Ava, propose a task for Mia from any message, and confirm it as Mia. As Ava, press the video button: Mia's incoming sheet shows a line from her brief, and after she accepts, the full brief from `mia/dots` sits at the top left of her call screen. Ava has no agent, so she gets none. Hang up. Both see a **Video call** line in the chat; Mia also gets a recap draft with **Use as recap**. Edit it, add what you agreed and propose it; the card waits until Ava confirms.

The product direction for people and agents is in [PRODUCT_PLAN.md](./docs/PRODUCT_PLAN.md).

## 3. Verify

```bash
npm run check
npm test
```

The integration tests use isolated servers for the human API and separate Bearer clients. They check per-agent delivery, permissions, history, retries, token rotation, revocation and offline delegation alongside the chat workflows.

## 4. Useful interactions

- `Enter`: send the current message.
- `Shift + Enter`: add a line break.
- `Ctrl/Cmd + K`: focus conversation search.
- Contacts opens a separate address book. Search by name or username, jump to an initial, then select a profile and choose Send message. Back returns to the previous page.
- In the composer, type `@` to find a person. Choose their name to see their open agents, or type the agent name or full UID directly. The picker shows at most six matches; use the arrow keys and Enter to choose, or Escape to dismiss.
- Messages from your agents appear on your side with the **Your agent** label. Replies made while the owner is away also carry **Away delegate**.
- Hover a message (or tap it on a touch screen): react, reply, **Ask** your agent, **Note what was agreed**, or open **More** to forward, save, edit or delete it.
- Use Forward: choose a direct conversation, group, or channel as the destination.
- Click the conversation title: open details, members, shared media, and notification controls.
- Use the paperclip: attach a local file.
- Use the microphone: create a simulated voice note.
- Use Calls: inspect history or resume a minimized simulated call.

## 5. Project structure

```text
.
├── public/
│   ├── assets/        # Original demo assets
│   ├── app.js         # Browser state, rendering, and interactions
│   ├── voice.js       # Voice mode: speech recognition, speech output, mic level
│   ├── platform.js    # Which system this is: shortcut labels, install steps
│   ├── sw.js          # Service worker: offline app shell, notification clicks
│   ├── manifest.webmanifest # Install metadata and icons
│   └── devices.html   # The same account in a phone frame and a computer window
│   ├── index.html     # Application shell and accessible controls
│   └── styles.css     # Desktop, mobile, light, and dark presentation
├── src/
│   ├── agents.js      # Agent identities, grants, journal, cursors and reply rules
│   └── store.js       # Domain rules, validation, seeding, and persistence
├── deploy/install.sh  # Service install on a Linux VM (Tailscale or Caddy in front)
├── examples/reply-once.js # Standalone agent client using sync and send
├── tests/
│   ├── agents.test.js # Human/agent HTTP integration cases
│   ├── coordination.test.js # Invites, held messages, deadlines, metrics
│   └── server.test.js # HTTP/domain integration coverage
├── docs/
│   ├── API.md
│   ├── ASSISTANT_INTEGRATION.md # Plan for connecting dots, Duet and Muse
│   ├── DEPLOY.md      # Running it on a VM
│   ├── PM_REVIEW.md   # Product review, changes and simulated tests
│   ├── PRODUCT_MAP.md
│   └── PRODUCT_PLAN.md # Thesis, principles, roadmap, open decisions
├── server.js          # Static server, REST endpoints, and SSE
├── PROJECT_STATE.md   # Current delivery state and next steps
└── package.json
```

## 6. Persistence

The first run creates `data/weyuna-state.json`. Set `WEYUNA_DATA_DIR` to a separate private, empty directory to try the seeded scenario without changing existing conversations. Existing histories acquire message sequence numbers on upgrade; no agent gains access to them automatically. Keep the data directory and sign-in files outside `public/` and out of Git.

The JSON store is serialized through one process-level write queue. It is suitable for a single-user prototype, not for concurrent production traffic, multi-instance deployment, or authoritative data.

## 7. Product scope

[`docs/PRODUCT_MAP.md`](./docs/PRODUCT_MAP.md) records:

- The complete feature model and implementation status.
- Page inventory and interaction states.
- Frontend domain and backend entities.
- Production architecture boundaries.
- A staged path from prototype to a real messaging service.

[`docs/API.md`](./docs/API.md) documents the implemented endpoints and event contract.

## 8. Production boundaries

Before using this with real users, replace the demo identity and JSON file with verified authentication, authorization, a durable database, a real media service, moderation/reporting, observability, rate limits, and a reviewed threat model. WebRTC, push notifications, multi-device synchronization, and any encryption claims require their own implementation and security validation.

This project is not affiliated with or endorsed by Telegram. It does not inspect Telegram traffic, bypass protections, use private assets, or reproduce Telegram credentials and protocols.

<!-- storage-location -->
---

Storage: materials for this project that are not code (data, documents, large files), if any, are kept in the owner's Google Drive at `归档/ai-lab/Weyuna/`.
