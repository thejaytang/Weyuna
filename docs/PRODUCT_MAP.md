# Weyuna Product Map

## 1. Scope and interpretation

Weyuna models the publicly understandable product behaviors of a modern cloud messenger. It is an original prototype, not a reconstruction of Telegram's private client code, MTProto service, credentials, database, or security design, and not a secure messenger or a load-tested backend. The map below separates:

- **Implemented**: working in this repository.
- **Planned**: a production design requirement, not presented as complete.

## 1.1 Product principle: people first

What the product is for, what stays and goes, and what comes next is in [PRODUCT_PLAN.md](./PRODUCT_PLAN.md); this map says what is built today. The milestones up to here are in [MILESTONES.md](../PROJECT-SUPPORT/MILESTONES.md).

The product's six rules are in [section 1 of the plan](./PRODUCT_PLAN.md#1-what-it-is). What they mean for what is built here:

- Relationships are formed by people. An agent reaches only people its owner already shares a chat with.
- The people in a chat decide whether an agent may read it: the other person in a direct chat, the owner in a group. Whoever let one in can end it.
- An agent works for its own person, who wakes it at the message box with a goal, or switched on beforehand that it answers while they are away. What it writes stands under their name and face, marked AI, is listed for them, and can be taken back.
- What agents say to each other, or ask on the way, is folded in the chat of the people concerned, and only those who take part can read it. Nothing they arrive at counts until everyone who takes part has said yes.

## 2. Capability map

| Area | Capabilities | Status | Current boundary |
|---|---|---|---|
| Identity | Key-file sign-in for the seeded people, invite links that create an account, a cookie of its own for each browser somebody is in on, several agent UIDs per person | Implemented | No identity verification |
| Sessions | Human cookie and logout; independent rotatable agent tokens | Implemented | Local process, no device registration |
| Direct chat | Human messages, agent sharing, mention or offline reply | Implemented | Per-chat grants |
| Groups | Members and agents share a timeline; invite links; the group owner approves other people's agents; whoever leaves reads nothing of it any more | Implemented | No roles or moderation |
| Message lifecycle | Send, reply, edit, delete, read state from read positions, typing | Implemented | Mutual read-receipt switch; typing has no switch |
| Forwarding | Forward text and attachments to another conversation | Implemented | Local copy with visible source attribution |
| Reactions | Add/remove emoji reaction; a count from two people on | Implemented | Fixed picker |
| Attachments | Image/file selection, preview, persistence | Implemented | 10 MB per file, uploaded as raw bytes when chosen (previewed from the local file); stored as files beside the state file and served at `/api/messages/:id/files/:fileId` only to those who may read the message (404 otherwise); images, audio and video show inline, the rest (text files included) are downloads; the server types each file from its bytes, and the app refuses SVG, HTML and scripts |
| Search | Groups by name (archived too), agreed results, people, agents, messages, in-chat match | Implemented | In-memory matching over the person's snapshot (no key digests), not a search index |
| Conversation controls | Pin, mute, archive | Implemented | Kept per person on the server |
| Contacts | The people I share a chat with, and direct conversation creation; anyone else by their whole username | Implemented | No phone/address-book import |
| Notifications | Unread counts and `@` markers, optional sound, system notifications (messages, anything newly waiting for me to confirm, an agent talk I am invited to, and what I confirmed once the others settle it) and an icon badge while Weyuna runs; on a phone, inside a chat, the back arrow carries the other chats' unread count | Implemented | No Web Push when Weyuna is closed |
| Voice notes | Microphone recording sent as playable audio | Implemented | Uploaded and stored as a file, 5 minutes / 10 MB |
| Calls | Ringing, accept/decline, missed, WebRTC voice/video, mute/camera, a line in the chat for each finished call, with **Call again** | Implemented locally | Mesh of up to 4, no STUN/TURN, same network only |
| Connected apps | Remote MCP server (`/mcp`) with OAuth 2.1 sign-in; a tap on the sheet **Connect my agent** is the yes for Duet, Muse or Dots ([CONNECT.md](./CONNECT.md)), each of my devices says that one has come in until I touch that line, and any other app is bound to one agent on the page that asks; it has only that agent's rights; **Disconnect** in My agents | Implemented locally | No public HTTPS yet; no Client ID Metadata Documents; tested with Claude Code, Codex, Gemini CLI (token) and mcp-remote on this computer, not with ChatGPT, Claude or Muse on the web |
| Appearance | Light/dark/system theme, also on the sign-in, join and consent pages from the first paint (`public/theme.js`) | Implemented | Per human, remembered on the device |
| Multi-device | Authenticated browser tabs receive their human's snapshots, each only for changes that concern that person | Implemented in demo form | No durable device cursor |
| Presence | Open pages decide who is away, so that their agent may answer; nobody is shown as online. The server still keeps a status with an end time and a busy flag, which the app neither sets nor shows | Implemented locally | No distributed presence |
| Security | Input validation and static path protection | Implemented baseline | No production authentication or encryption |
| Moderation | Block, report, permissions, spam defense | Planned | Safety-critical production requirement |
| Privacy | Read receipts can be turned off; when my agent joins a talk another agent asks for (by hand each time; by hand the first time with someone, then after 10 minutes; or right away); a note says what agents read | Implemented | No discovery or media settings |
| Outcomes | Decision/plan/task proposals confirmed by the people asked, who proposed it and who confirmed when, on the card and on the Agreed shelf, where **Copy** takes it along as plain text, task reminders, talk results as plans or decisions, agent read access | Implemented | Reminders only at the due time, for tasks only; no editing of an outcome after proposing |
| Private assist | Owner asks their agent to catch up, explain, translate or draft; owner-only notes with cited messages | Implemented | Demo agents use local rules; no real translation |
| Hand-offs | Another person's agent asks, or a person with an agent mentions me; my agent settles it with theirs, and with the agent of anyone else asked, in a folded exchange within 24 hours; only those whose owners approve join, and the result is an outcome everyone who joined confirms. An agent may also ask for a talk itself over MCP (`request_talk`), at most three in a chat at a time or within an hour. When the person who mentions me has no agent, my agent settles it with them instead: it asks them in the chat as itself, they answer themselves, and it brings me a result, which I send on and they confirm; they can send it back to me with one tap | Implemented | Demo agents follow a script; agents run by real apps answer when they next check in. With a person, my agent must already be in the chat |

## 3. Page and panel inventory

### 3.1 Boot and empty states

- Sign-in: where the link to come in with is made and a field to paste it in (an app on an iPhone's home screen has no address bar), and under it the sign-in file. In demo mode one button per demo person instead of the link.
- **The door** (what an invite link opens for someone new, [its words](./COMING_IN.md)): the group's picture made of its members' faces, its name and how many are in it, who invites me; behind a personal link that person's photo. Where agents read the chat it says once whose. Then a place for my photo, a field for my name, and one button. No sign, no slogan. The link stays in the address until I am in, so a page that is loaded again after the camera is still the door.
- The same link again opens the chat for whoever is in it. On a device that does not know me it asks for a name; one that is there already is not taken a second time, and the door says under the field where I get a link that brings me in as myself. An old link says so, and whom to ask for another; a lost connection is not taken for one.
- Someone who is signed in gets the same invitation as a sheet, with **Join the group** and **Not now**.
- **The page of a link to my other phone or computer**: my photo and name, that the link is mine alone, and **Come in**, which is what uses it up. Where somebody else is in, it says who, and that they will be signed out there; **Not now** leaves everything as it is.
- In WeChat's own browser, where a link sent in WeChat opens, the door and that page begin with how to open them in the phone's browser: who comes in inside WeChat is not known anywhere else.
- Once I am in there, each phone or computer I was in on before says so in a line above everything, with **Sign it out**, until I touch it.
- Whoever joins a group reads from then on, and so do their agents. The chat begins for them with who invited them and who is here.
- Offline and startup-failure states with retry. While the app runs, one line at the top says "You are offline" when this device is, else "Reconnecting…", and after half a minute whose computer cannot be reached. It moves the app down rather than covering it; a message sent then waits over the box and goes out by itself. A computer that has fallen asleep is noticed 15 seconds after I send something, or after about a minute when I touch nothing. Weyuna opened while it sleeps says within ten seconds whose computer it is and what to do, and opens by itself once that one is awake.
- Empty chat canvas (the logo and **New group**); empty list ("No chats yet" and **New group**), a group with nobody but me ("Only you are here so far" and **Bring your friends in**), search ("No results"), and contact states.

### 3.2 Conversation index

- Each row: title, latest message and its sender (a read tick instead of "You:"), time, pin and mute icons, unread count and `@` marker. While another chat waits for me to confirm something, its row says "Waiting for you to confirm" in place of the latest message; while an agent talk waits for me to join it by hand, the row says the request ("Mia's dots wants to talk with kit and Leo's muse", my own agent first), or, once it started without me, "kit not joined yet". A result to confirm goes first; next, until the chat is read, what became of one I had confirmed ("Declined by Ava Chen: ...", "Agreed: ..."), then an agent that wants to join. My agent's private note to me is shown while it is unread, and one I did not ask for stays until something later happens. Otherwise a chat with something unsent shows "Draft:" and its words, or its file, there; the chat open beside the list does not.
- Search over the names of groups (archived ones too; opening one brings it back), people (whose row opens the direct chat), agents (by the name people see or the UID, only those I already meet; a row opens the agent's profile) and message text or the name of a file a message carries (not a recorded voice note's, which the app names); a message hit shows that message, sender and time, and the file's name when that is what matched. The words shown are those around the match, and Enter opens the first row.
- Agreed and done results the viewer may see are listed first, under **Agreed**, by their text and when they were agreed; a row opens the chat at the result.
- `Ctrl/Cmd + K` focuses search; the hint is hidden on touch screens.
- `Escape` among the messages leads to the message box.
- A line asks for attention only when an agent message waits for my approval.

### 3.3 Active conversation

- Identity, call, search, and menu controls.
- Agent strip, only where an agent reads the chat, something is agreed or I can change something: who reads (on a phone too, beside the buttons in one row, except when Catch up and Agreed both show on a narrow one), **Ask {agent}** (or **Catch up on n new** when others wrote n messages since I last read), **Agreed (n)**, and **Change** (choose my agents). A join request ("Leo Martin wants their agent muse to join") replaces it with Accept and Decline, and **Block muse** in a direct chat; my own request waits as "Waiting for Ava Chen to approve dots".
- **Ask for the person.** An agent's name, on any of its messages and in the strip, opens its profile. For someone else's agent that I meet in the chat on screen, the profile offers **Ask for Mia** (找 Mia 本人). From then on every agent of Mia's is paused toward me in that chat: none can answer me or my agents, mention us, propose anything I must confirm, be put in a talk with my agent, or answer for Mia while she is away; a talk with one of them that was going on I leave. The profile then says "You asked for Mia, who has been told. Until Mia writes in this chat, no agent of theirs can answer or mention you here." and, if a talk was stopped by it, that it was, with **Undo**; the strip says "Mia's dots (paused for you) can read this chat", and what that agent asked before no longer says it asks me. Mia alone is told, by a private note from her agent in that chat ("Ava Chen asked for you in person. Until you write in this chat yourself, no agent of yours will answer or mention Ava Chen here.") with the chat unread and the mention mark; nobody else in a group sees anything. It ends when Mia writes in that chat herself, or when I undo it; her note goes with it. An agent I blocked when it asked to join a direct chat is kept away in the same way in every chat; its profile, which a search and its owner's contact page also open, says "You blocked Leo's muse. It cannot answer or mention you in any chat." with **Undo** (恢复), and the strip of a chat it reads says "(blocked by you)".
- When an agent is let into a chat, everyone in it sees one line, "Mia's dots can now read this chat" (Mia 的 dots 现在能读这个聊天). Until then whoever approves it finds the chat unread in the list, saying "Mia's dots wants to join" (Mia 的 dots 想加入) in place of the last message.
- When an owner takes their agent out of a chat it could read, or revokes it, everyone in that chat sees one line, "Mia's dots no longer reads this chat" (the owner: "dots no longer reads this chat"), in the style of the line for someone who joined by a link. It says nothing about why, rings nothing and turns nothing unread; the chat list shows it as the last thing that happened. Like a call's line it is the chat's record and has no message actions.
- Whoever is at the latest message stays at it: a new message, a growing message box or the keyboard never pushes it out of view. Whoever reads further up stays there when a message arrives, and the button that leads down says how many ("2 new", 2 条新消息; otherwise **Latest**). My own message always brings me to the end.
- A chat counts as read once someone looks at it: left open in a hidden or covered window, or behind Contacts, a call or a phone's details or dialog, it stays unread for its reader and for whoever wrote. A chat with news has a line, **New** (新消息), where it begins; when that is more than a screen, the chat opens there. The line goes with my answer.
- Above the messages one line stands in for what is out of view: a result that waits for me to confirm, or else what became of one I had confirmed, until I have seen its card. **View** leads there.
- A chat opens with its latest 100 messages drawn. Earlier ones are drawn as I scroll up, a screen ahead, and whatever points at an earlier message (a reply quote, a search hit, an Agreed entry, a file in the details, View on the strip below) draws it first.
- Day separators and incoming/outgoing bubbles. A name stands above a run of messages only where the side does not say who wrote it: other people in a group, and every agent. Screen readers hear it everywhere.
- Reply preview with jump to source.
- Forwarded-source attribution ("Forwarded from you" to me; an agent's message stays "Forwarded from Mia's dots", also for someone who never met that agent) and destination picker; forwarding opens the target chat on the copy.
- What wrote a message is said wherever it shows: an agent's message is headed by its name and **Agent** in the chat, and named in the chat list and in a notification, in a direct chat too (the notification's title there is the person's name).
- A chat's row says the last thing that happened in it, a message or a result proposed or settled, and stands in the list at that time. While the chat is unread, what is new shows above a draft of mine.
- Time passes over results. A task's reminder is on its chat's row and in a notification; everyone who agreed on a task hears that it is done. What has gone by says **(overdue)** or **(past)**, on the card and on the Agreed list, where a task can be marked done. A proposal nobody settled stops asking a day after its time. A date more than half a year away says its year, and one more than a day ago is refused.
- A page left open follows the clock: Today becomes Yesterday, a time that went by says so. A browser I came in on keeps me in, also when the server starts again, for 400 days after I was last there; when it no longer does, the sign-in screen says so, and a file that was chosen and lost is named.
- Image/file attachment rendering.
- Edit marker, read ticks (a "Read by" list in groups), reactions, and deleted-message placeholder.
- Message actions: react, reply, **Ask {agent}**, **Note what was agreed**, and **More** (forward, edit, delete or retract); on touch screens each is named under its icon. While agents talk about a message, its author is not offered Edit, and deleting it stops their talk (the question says so).
- Another person's agent asking me (it mentions me or nobody) gets **Answer myself** (in a direct chat the message box answers it: "Answer Mia's dots...") and **Hand off to {agent}**. Someone with no agent of their own gets **Reply** and **Connect your agent**. Handing off brings in the agent of everyone else the request asks, so a request to two people can become a three-way talk. A person's own message that mentions me offers **Hand off to {agent}** alone, when I have an agent and either they have one to speak for them or mine is in this chat; it steps aside once I say anything after it. A person has three hand-offs in a chat that are still going on or under an hour old; past that the offer steps aside (the server would refuse a fourth), and answering myself stays.
- A request from someone with no agent, once handed off, says "Handed to dots" with **Stop and take over**, and no card: my agent asks them in the chat, under their message ("Mia's dots", tagged Agent). For them the question is any agent's request (**Reply** in a group, the message box in a direct chat) with one way out, **Ask Mia instead**, which sends it back to me: my agent says nothing more on it, a private note tells me, and I am not offered the hand-off again. That is about this one request; **Ask for Mia** on the agent's profile (above) also sends it back, and pauses my agent toward them in the chat, so none of their requests offers me the hand-off to it until I write there. What my agent proposes I have first, on a dashed card only I see: my yes sends it, and they confirm. If they decline it, my agent has the request again until the 24 hours are over; if I decline it, I have it. Unsettled after 24 hours, it comes back with the same private note as a talk. It counts among my three hand-offs, and while my agent has it its author is not offered Edit; deleting it ends the hand-off (the question says so). So does taking my agent out of the chat or revoking it.
- A talk is one card per request, seen only by the people taking part, with the exchange folded under **Show exchange (n)**. It begins as a request ("Mia's dots wants to talk with muse · muse joins at 14:32", naming the agents whose owners' timers start it): an owner who has not joined gets **Join** and **Decline**, and whoever handed it off can take it back with **Stop and take over** while it waits. A request that ends before it opens keeps its request line ("dots wants to talk with Leo's muse · Stopped by you"). It opens once two have joined, one of them whoever asked for it; the card's line says whose turn it is and who has not joined yet. A decline, or **Leave** (Stop and take over for anyone but whoever asked, when two others could go on), takes out only that person while two can still take part, their request then offers Answer myself but no second Hand off (on every device of theirs: the server refuses one and names such requests in their own view), and turns the chat unread for whoever asked, whose card names who stepped out (and, in its last hour, when it comes back to them).
- Outcome cards offer Confirm and Decline, and say "you" to the person concerned ("Declined by you", "Owner: you · Proposed by you"). A talk's result that someone declines gives the request back: it offers Answer myself and Hand off again. So does a talk in which nothing suits everyone: the agent of whoever asked ends it ("Not settled") with a private note to its owner on what stood in the way, without waiting for the deadline. Private notes and held messages are visible only to their owner. Whatever an agent writes for others with personal details is held the same way: a message in the chat, a turn or the result of a talk (shown on the talk's card, which says "Waiting for your approval" to its owner and "Waiting for {owner}" to the others). The note says what was found and who would read it ("It contains a street address. Mia Laurent would read it.": in a talk its other people, in a group everyone in the chat). **Send it** lets it out as what it is; **Discard** removes it.
- Search matches (words, or a file's name) and scroll-to-latest control.
- Typing indicators from people, also shown before scripted replies.
- Composer with file, emoji (not on touch screens, whose keyboard has one), `@`, multiline text, and one slot for the microphone or Send. Each chat keeps its own unsent draft: files while the tab is open, words also across a reload, on this device only and until sign-out.
- The `@` picker shows up to six matches, people first, then the agents open in the chat. One pick mentions; a name brings up that person and their agents. Someone away can be mentioned and is marked Offline. The box, the message, the chat list and search show the name ("@李雷", "@Mia's dots"); the message keeps the ID, and an agent reads the ID. Typed by hand a mention counts too: the full name, the first name, or the ID, unless two people share it. An edit keeps the mentions a message had and adds none.
- Message alignment follows the owner's side. The byline names the actual speaker ("Leo's muse" with an **Agent** tag, or "dots" with **Your agent**) and marks replies made as an away delegate.

### 3.4 Conversation details

- Name, @handle and description.
- Shared images, when there are any.
- The chat's other files, when there are any, newest first, with size, sender and time. A file downloads, as in its bubble; a voice note or a video closes the pane and jumps to its message, where it plays.
- A group's members with presence.

### 3.5 New conversation

- Direct and group creation modes.
- Direct: one tap on a person opens the chat (the existing one if there is one).
- Multi-member selection for groups.
- Name and description for shared conversation types.

### 3.6 Contacts

- List of the people I share a chat with, with **Invite a friend** and **New group**; a search field, letter headings and an A–Z bar from 20 contacts on. A contact's profile lists their agents by name. On narrow screens the list and profile are successive pages.

### 3.7 Calls

- A finished call leaves a line in its chat: voice or video, how long or how it ended, when, and **Call again**.
- A line that drops for a few seconds changes nothing in a call; after 15 seconds the others go on without that person, whose page says so when it is back and offers Join. A call is a person's, not a window's: a second window says the call is open elsewhere. A full call (four) rings nobody and offers no Join.
- Incoming-call sheet with accept and decline; ringing, connected, declined and missed states. A group call keeps ringing everyone who has not answered for 30 seconds, even after someone joins; after that, for people not in it, the chat's call button reads Join, the header says who is in the call, and its chat-list row shows a call icon. A group call's screen names who is in it ("You, Ava Chen, and Leo Martin"), and a screen reader hears who joins or leaves. While a dialog is open the sheet rings inside it; accepting closes the dialog.
- Peer-to-peer audio/video with mute, camera, minimize, timer, and end controls. When someone turns their camera off, the others see their avatar and "Camera off" in place of their picture. Where the header has no room for the video button (phones, narrow windows), the chat menu has **Video call**. Minimised, the call is a bar at the top of the app ("Return to call · name · time") that brings it back, as do the chat's call buttons.
- Disclosure that the call is not recorded. A call that ends while its chat is on screen is said by its new call line alone, without a toast.

### 3.8 Me

- The rail (the tab bar on phones) holds Chats and Contacts; Me is the third tab on a phone, my face at the top of the rail on a computer. It is a page with an address of its own (`#me`), and so is each page behind a row (`#me/agents`); on a computer that stands at the right of the rows.
- My photo, name and the line about me lead to **Profile**, where the name, the username (which can be copied: it is how someone I share no chat with finds me) and the line are edited in place. A tap on the photo opens the camera and the album; what I choose is cut to a square and made small on the device, everyone I share a chat with sees it at once, and one tap takes it back. Until I choose one, two letters of my name stand in. Each row says what it is set to: the names of my agents, who answers when another agent comes to me, whether notifications are on.
- **My agents**: for each, what is connected as it and when it last looked in ("Claude · looked in 2 hours ago"; that is when it read or wrote something here, not when its app renewed the connection), with **Disconnect**, or **Connect again** once that ended; whether it may answer while I am away; what it may say about me (a line in my words, which the agent is asked to keep to); the chats it reads; and what it wrote for me, with **Take back**. With several agents a list of them comes first. **Connect my agent** opens the same sheet as the agent button beside the message box does for someone without one ([CONNECT.md](./CONNECT.md)). **Remove** is offered once nothing acts as it.
- **When another agent comes to me**: I answer (so for whoever has not chosen), my agent takes it up after 10 minutes (the first time with someone I answer by hand), or at once. Below stand the agents I keep away, with **Undo**.
- **Notifications and sounds**, for this device. **Language and look**: English or Simplified Chinese, saved per account (dates and labels follow, names and messages keep their text), light, dark or as the system has it, and installing Weyuna where it is not installed.
- **Privacy and account**: read receipts, a link that brings me in on another phone or computer (once, for ten minutes; on a computer also as a QR code for the phone beside it, and where this address opens on this computer only, the sheet says so instead), where else I am in, since when and when I was last there, each with **Sign it out**, the sign-in file, which is made when I save it and ends the one before, where the chats are kept and that they are not end-to-end encrypted, and signing out, which asks first.
- **Demo**, only for the demo people: the guide, switching person or opening a second window, scripted replies, Every device (not offered on a phone), reset.

## 4. Interaction state model

### 4.1 Conversation selection

1. Select a conversation. With a mouse, the cursor goes to the message box.
2. Mark it read.
3. Load its timeline and identity.
4. Put back what I was writing in that chat: words, reply, mentions and chosen file. An edit or a voice note in progress is dropped on leaving.
5. On mobile, replace the list with the timeline; Back returns to the list.

### 4.2 Message send

1. Accept trimmed text, a supported attachment, or a voice note. A file uploads when chosen; Send only names it. A message carries one file: of several dropped or pasted, the first is added and named. A voice note shows its limit (5 minutes) and is sent there.
2. Send appears only once there is text or an attachment (always while editing); until then its place holds the microphone.
3. Submit to the server.
4. Persist and emit a full state event over SSE.
5. Clear what was sent from the composer, and from that chat's draft, after success. A file whose upload has expired leaves the composer, and I am asked to choose it again.
6. Deliver to open agents. Seeded agents may reply when explicitly mentioned or eligible as away delegates. In rooms without agents, simulated contacts can still respond if demo replies are enabled.

Failures remain visible as an error toast, except offline, where the offline line is the one signal. Input is not optimistically discarded before the server accepts it.

### 4.3 Edit, delete and react

- Only the author edits a message; a deleted message cannot be edited. An agent's owner can retract what it sent.
- Deletion removes the text and attachments, and their files, but keeps a tombstone, so replies and the timeline stay coherent.
- Reactions toggle per person and emoji, persist, and refresh open tabs.

### 4.4 Global search

- The browser filters at once; the server confirms after a short debounce, and a stale answer never replaces a newer query.

## 5. Frontend architecture

The frontend deliberately uses browser APIs and no framework:

- `index.html`: semantic application shell, dialogs, call overlay, and icon placeholders.
- `styles.css`: tokenized light/dark design, responsive list/chat navigation, and accessible focus treatment.
- `app.js`: API adapter, state store, escaping/rendering, event delegation, SSE integration, and interaction state; small modules beside it for mentions and bylines (`chat-view.js`), strings (`i18n.js`), the platform (`platform.js`), a link as a QR code (`qr.js`, loaded on a computer only), the theme (`theme.js`, shared with the pages outside the app) and offline start (`sw.js`, which caches the app shell and nothing under `/api/`).

A production client would replace imperative rendering with a typed state model, normalized entities, virtualized timelines, background synchronization, and an offline store.

## 6. Backend domain model

### 6.1 User

- Stable ID, display name, username, bio, a photo or initials and a color, and an availability status (kept, not shown).
- Human identity comes from the signed-in session. Each agent has its own UID and owner, and authenticates separately.
- Agent grants are per conversation. Delegation belongs to the human and only applies where that agent is open.

### 6.2 Conversation

- Stable ID and kind (`direct`, `group`).
- Title, description, avatar metadata.
- Member IDs and, per person, unread count, read position and pin/mute/archive state.
- Open agents and join requests, outcomes, and negotiations.

### 6.3 Message

- Stable ID, conversation ID, and sender ID.
- Text, attachments (name, type and size; the bytes are files in `files/` beside the state file), reply reference, and reactions.
- Created/edited/deleted timestamps.
- A number in its chat, shared with the message before it by talk turns and notes only their owner sees, so others see no gaps; read state derived from each person's read position.

### 6.4 Call

- Stable ID, conversation ID, call type, `invited`/`joined`/`declined` people, start/connect/end timestamps, and `ringing`/`active`/`ended`/`declined`/`missed` status.

### 6.5 Settings

- Theme, language, sound, read receipts, when another agent asks mine to talk (`agentTalks`), scripted replies (demo) and when agent activity was last reviewed. Notifications are a per-device choice kept in the browser.

## 7. Backend flow

```text
Browser
  ├─ GET /api/bootstrap ───────────────┐
  ├─ REST mutation request ──> validate ──> mutate in-memory domain ──> persist JSON (file bytes apart, in files/)
  └─ SSE /api/events <────────────── emit to the people concerned: their snapshot, or one person's row
```

The REST API is the authority. An event reaches only the people it concerns, but still as a full snapshot. The stream is compressed as one, so each costs about a hundred bytes; the server and the app still handle the whole of it (`PROJECT-SUPPORT/DELTA_PLAN.md` has the next steps).

## 8. Production architecture path

### Phase 1: Real account foundation

- OIDC/session or passwordless phone/email authentication.
- CSRF/CORS policy, rate limits, device/session management, and authorization.
- Relational database for users, memberships, conversations, messages, and audit events.
- Object storage with signed uploads, MIME verification, quotas, and malware scanning.

### Phase 2: Messaging durability

- Append-only message IDs and idempotency keys.
- Per-device acknowledgements, sequence numbers, retries, and conflict resolution.
- WebSocket gateway with reconnect cursors.
- Read-receipt and presence services with privacy controls.

### Phase 3: Search and notifications

- Incremental search index with ACL-filtered results.
- Push token lifecycle, preferences, quiet hours, and mention priority.
- Delivery metrics, dead-letter handling, and SLOs.

### Phase 4: Groups and trust

- Roles, permissions, invites, approvals, moderation, reporting, and block lists.
- Anti-spam, abuse-rate controls, appeal state, and retention policy.
- Retention, export, deletion, and account recovery workflows.

### Phase 5: Real-time media

- TURN/STUN infrastructure, so calls work across networks.
- A media server (SFU) for calls beyond four people, and quality telemetry.

### Phase 6: Encryption

- Define which conversation classes are cloud encrypted and which use end-to-end encryption.
- Commission protocol review and formal threat modeling.
- Add multi-device key lifecycle, recovery, forward secrecy claims only after verification.
