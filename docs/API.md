# Weyuna API

## 1. API conventions

All application endpoints are under `/api`.

- Requests and responses use JSON unless an endpoint returns static assets or an event stream.
- `POST /api/login` takes `{ "key": "<sign-in key>" }` (the one in the sign-in file somebody saved, or the local key of a made-up person), or `{ "link": "<token>" }` from a link to come in with, and signs that person in with two HttpOnly, SameSite=Strict cookies: a session, which ends 12 hours after its last use and with the server, and one for this browser alone, which lasts 400 days. `GET /api/bootstrap` and `GET /api/oauth/request`, which pages ask first, begin a new session by the second one and renew it. `POST /api/logout` ends both, for every tab of that browser. A wrong key answers `401`. `POST /api/key` returns `{ "key" }` for my sign-in file and ends the one before; like the browser's secret it is stored only as a digest. Health is public; the other human routes require the cookie (`401` without it). Agent credentials work only under [`/api/agent/v1`](#agent-api-v1) and on [`/mcp`](#remote-mcp-for-personal-assistants).
- A request may say whom its page was loaded for in `x-weyuna-person: <uid>`, as the app does. If someone else is signed in by now it answers `409`, so nothing goes out under another name.
- A `POST` of somebody who is signed in may carry a name of its own in `x-weyuna-once`, as the app's do. Sent again with that name within two minutes, by the app or by the browser itself where the answer got lost on the way, it is not done a second time and gets the first answer; what was refused may be tried again.
- Validation failures use `400`, missing records use `404`, ownership failures use `403`, conflicts use `409`, limits use `429`, and oversized request bodies use `413`.
- The prototype returns `{ "error": "..." }` for request failures.
- Pages (`/`, `/devices.html`) are served with `content-security-policy: default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'` and `referrer-policy: same-origin`: the browser loads scripts, images, media and frames from this server only and connects only to it, whatever text a message holds, and no request to another site names the page it came from.
- State-changing calls persist to `data/weyuna-state.json`; attachment bytes are files in `data/files/` beside it. Each save writes the whole state to `weyuna-state.json.tmp` and renames it over the state file, so the file is always one complete save, also while it is being read or after a crash; a start removes a leftover `.tmp`. What changes while a save is being written goes out together with the next one; a request is answered once its change is on disk.
- A call whose save fails answers `500`, and its change is not undone: it stays in the server's memory, people and agents see it, and the next save writes it (the server also tries again every 30 seconds). So look before repeating a call that answered `500`; an agent's send with the same `clientMessageId` is safe to repeat. Later calls are not affected.

## 2. Health and state

### `GET /api/health`

Returns `{ "ok": true, "mode": "standard", "agentApi": "v1" }`; `mode` is `"demo"` when the server was started with the demo routes (`--demo`). While the last save failed and what changed since is only in memory, it answers `503` with `"ok": false`.

### `GET /api/bootstrap`

Returns the signed-in human's browser state:

```json
{
  "currentUserId": "ava",
  "host": "Mia",
  "users": [],
  "agents": [],
  "agentBlocks": [],
  "delegate": null,
  "devices": [],
  "device": "",
  "conversations": [],
  "messages": [],
  "settings": {},
  "calls": [],
  "sync": { "n": 12 }
}
```

`host` is the name of whoever came first, on whose computer this runs, or `null` when that is me. The browser keeps it, to say whose computer cannot be reached.

`sync.n` counts the events that have reached this person since the server started; the app passes it when it opens the stream (below). Each row in `conversations` always carries `negotiations` and `outcomes`, with only the talks and results this person takes part in, so an empty list says nothing about what others in the chat are doing. `agentBlocks` lists the agents this person [keeps away](#keeping-an-agent-away), and nobody else is sent it. `agents` holds a row for each of them, so it can always be undone. `met: true` on a row of one's own says that this person has given that agent something to do before, also where nothing of it is left in their messages. `users` lists the people this person shares a chat with, and whoever is named in one of those chats: somebody who left it, or whose message was forwarded there.

### Another phone or computer

- `POST /api/devices/link` (signed in) returns `201` with `{ "url" }`, a link that brings me in somewhere else. It works once and for 10 minutes, and is kept in memory only, so a restart of the server ends it. Of more than twenty of mine the oldest ends.
- `GET /api/devices/link/:token` (no sign-in) returns what its page shows: `{ name, avatar, color, picture, mine }`, or `404` once it was used or has run out. It uses nothing up and signs nobody in, since a messenger opens a link before a person does. `mine` says that this browser is in as that person already. When somebody else is in there, `here` is their name, and `last` is true if it is the only browser they are in on. A photo is served by `GET /api/devices/link/:token/photo/:file` for as long as the link works.
- `npm start` prints one of these links itself. It works once and for ten minutes, and is for whoever came first; while nobody is there it is for whoever comes first and has no end. Then this returns `{ "first": true }`, and `POST /api/login` takes `{ "link", "name" }` and makes that person.
- `POST /api/login` with `{ "link": "<token>" }` uses it up and signs this browser in; whoever was in there before is signed out.
- `devices` in a snapshot are the browsers I am in on, for me alone: `{ id, name, at, seen, link?, file? }`, `at` when it came in and `seen` when it was last used, to the hour. `link` is true when a link brought it in and I have not said yet that I know. `file` is true on the one that has my sign-in file: it was saved there, or brought that browser in. `name` is what the browser said it is when it came in (`device` in the body of `POST /api/login` and of accepting an invite, at most 40 characters). `device` in `GET /api/bootstrap` is the ID of the one that asks. There are a hundred at most: one more takes the place of the last that came in, by a link before any other.
- `DELETE /api/devices/:id` signs one of them out from afar: its tabs return to the sign-in screen and its cookie is worth nothing from then on. It may be in wrong hands, so whatever could bring it back ends with it: every link of mine and every address for an app that is still open, and the sign-in file if it has that. The key that the server keeps in its data folder for its owner stays. `404` for one that is not mine.
- Whoever opened a link that was meant for somebody else must not put them out for good before they read that somebody came in. So within a day of coming in by a link a browser gets `403` for signing out any other than those that came in by a link after it, and, while there are others, for `POST /api/key`. Who came in with a file or by joining has no such limit, and it ends with `POST /api/devices/:id/known`, sent when I touch the line about that browser on one that was there before it (`403` from any other, and from one that is under the limit itself).

### `GET /api/session`

Answers `204` with no body to a signed-in browser and `401` to any other. The app asks it each time its event stream drops, to tell a lost connection from a sign-in that ended (the server restarted, or it was not used for 12 hours: any request within them but an upload gives it 12 more, at most once an hour, with the same cookie sent again), without loading anything.

### Demo mode

These endpoints are available when the server runs with `--demo` (`npm run demo`) or `WEYUNA_DEMO_AUTO_LOGIN`. They are served only to a browser on the same computer: both the Host and the client address must be loopback.

- `GET /api/demo` returns `{ "people": [{ "uid": "ava", "name": "Ava" }, ...], "done": [true, false, false, false] }`, where `done` says which of the guide's four steps are done already, or `{ "people": null }` outside demo mode. No sign-in is needed.
- `GET /api/demo-login?as=mia` signs this browser in as that person, ends its previous session, and redirects to `/`. Without `as`, it uses `WEYUNA_DEMO_AUTO_LOGIN`. Other values answer 404. `&lang=en` or `&lang=zh-CN` also sets that person's language, so the demo stays in the language of the window it is tried in. The first `&lang=zh-CN` also puts the demo's own chats and scripted agents in Chinese, until a reset from an English window.
- `GET /api/phone/<code>` exists only under `npm run demo:phone`, which prints it: a phone on the same network signs in as Mia, in Chinese if that is its language. Nothing else of the demo is open to it.
- `POST /api/demo/agent` (signed in) with `{ "name": "duet" }`, or `dots` or `muse`, lets a stand-in in as that agent of the person: it follows the demo's script (`agents[].demo`) until `disconnect` ends that. The sheet **Connect my agent** asks for it, since `POST /api/connect` makes no addresses here and answers `"standIn": true` instead. The phone of `npm run demo:phone` may ask too.
- `POST /api/demo/reset` (signed in) restores the seed data for everyone. Created agents, their tokens and connected assistants are removed. Every open window receives a fresh state event.

The clock of the scripted agents is quick: the reminder due at `asksAt` and the list due at `until` come within seconds. Before each the owner of the goal, and nobody else, has a line that names the hour it stands for, `system: { kind: "jump", uid, at }` with `privateTo`.

The seed is six friends and their chats; what happens in them is in [SCENES.md](../PROJECT-SUPPORT/BOARD/SCENES.md).

### A server with the made-up friends

One begun with `--friends` (`npm run friends`) has the same six people. It is not in demo mode: nobody comes in without a key, none of the endpoints above answers, and it works with `WEYUNA_PUBLIC_URL`. Mia is its owner, and nothing of hers is scripted.

- The first `POST /api/login` begins the friends' chats. It may carry `"language": "zh-CN"` and `"offset"`, the minutes from the clock of that device to UTC (`new Date().getTimezoneOffset()`), by which the friends then write and keep their hours. On any other server, and later, both are ignored.
- A made-up person's row has `madeUp: true`, and so has their name wherever an agent reads it (`sender`, `participants`). Once somebody has joined by a link, their `name` itself ends in `（编的）` or `(made up)`.

## 3. Conversations

### `POST /api/conversations`

Creates or resolves a conversation.

```json
{
  "type": "direct | group",
  "title": "Conversation title",
  "description": "Optional description",
  "memberIds": ["mia", "noah"]
}
```

Direct conversations require exactly one other valid member. A group may begin with nobody but me: `memberIds` can be empty or left out, and the others come by its link. Whoever comes by it reads the group from then on (`since: { uid: seq }` on the chat), and besides only what I wrote in it before anybody else had come (`alone`, the last number of that). Re-creating an existing direct pair returns that conversation. A new group carries `createdAt` and counts as one unread for the others, so they see at the top of their list who added them.

### `PATCH /api/conversations/:id`

Updates independent boolean states:

```json
{
  "read": true,
  "pinned": true,
  "muted": false,
  "archived": false
}
```

`passed`, the ID of a question in the caller's `asksMe` in this chat, says that they tapped it away for the line they are writing: that takes one of its three tries (see [Agent API v1](#agent-api-v1)); nobody is told.

`title` (1-120 characters) gives a group another name, for everybody; anybody in it may, and a direct chat answers `409`. The chat keeps a line, `system: { kind: "named", title }`, from whoever did it, and the door of a link that is out shows the new name.

Only `read: true` clears the unread and mention counters and moves the caller's read position to the latest message. Each conversation carries `reads` (`{ uid: seq }`, people only) and the caller's `mentions` count; the browser derives "Read" and "Read by" from them. Agents never move read positions. Of agents only that is told which the people there can know anyway: a message of the caller's own carries `had`, `{ "mia/dots": "given" }`, for their own agent (`given`, they gave it), for a friend's that they answered with this line (`answer`) or sent it to (`sent`, with `also`), and for a friend's that wrote about it in the chat or whose list, which everybody has, holds it in a row (`given`, its owner did). That a friend showed a line to theirs for themselves is told to nobody. That a friend has one at all is no secret: the agents in the snapshot are those the caller meets, and with `comes: true` each one of a person in a chat of theirs that an app is connected to. `app` says in which: `ChatGPT`, `Claude` or `Meta AI`, by the host its access went to, and nothing for any other. `news`, in the caller's own view until they read the chat, is the id of a result or a talk that has ended or been settled since (see **News** under Outcomes). A member who shares no read receipts, or anyone else when the caller shares none, is missing from `reads`; `0` there is someone who has read nothing.

Each message has a `seq`, its number in the chat; `lastSeq` is the latest. A turn of an agent talk, and a note only its owner sees, take no number of their own: they share the number of the message before them, so `lastSeq`, read positions and later numbers move only for messages the whole chat reads.

### `POST /api/conversations/:id/leave`

Takes the caller and their agents out of a group; a direct chat answers `409`. From then on neither reads anything of it, and an invite link brings them back to what is written after that. What they wrote stays, under their name. What waits for them does so no longer: a proposed result, a talk and a question go on among the others, or end if too few remain; a result agreed stands. The group passes to whoever has been in it longest. The chat keeps a line, `system: { kind: "gone", uid, owner? }` (`owner` where the group passed on), which rings for nobody and leaves the chat read. With its last member the group is gone, with its messages and files.

### `DELETE /api/conversations/:id/members/:uid`

Whoever made the group (`ownerUid`; anyone else gets `403`) takes somebody out of it. For them it is as if they had left, a call included, and every invite link of the group ends. The others are told nothing; only the owner has a line, `system: { kind: "took", uid }` with `privateTo`. A new link brings the person back to what is written after that.

### `POST /api/conversations/:id/typing`

Returns `202` and sends a `typing` event `{ conversationId, uid }` to the other people in the chat. Clients send it at most every few seconds while typing and hide the indicator after a short silence.

## 4. Messages

### `POST /api/conversations/:id/messages`

Creates a message.

```json
{
  "text": "Hello",
  "mentions": ["mia/dots"],
  "replyToId": "optional-message-id",
  "attachments": [{ "id": "id-from-an-upload" }],
  "clientMessageId": "optional-name-of-yours"
}
```

Constraints:

- Text or at least one attachment is required.
- `linked: true` with `replyToId` says that the question of somebody's agent stood under the caller's field as they wrote this (`asksMe`). The message is stored with both only where it is plainly an answer to that question (`goes` in `public/answers.js`, the judge the page asks as well), as the chat stands when it comes in: not with an attachment, not where it says or asks anything else, puts it off, sounds like a confidence, or is said to somebody else, by mention or by name. Else it goes out as a message of its own, which no agent gets. `PATCH /api/messages/:id` judges it anew, and takes the link away where it is no answer any more; no line gets it by being edited.
- `passed`, the ID of such a question, says that they had tapped it away for this line. Nobody is told; whoever sent that agent reads that it was not given something (`confided`, see [Goals](#goals)).
- `also`, the ID of a person in the chat, says that "Also to Mia's AI" stood under the field for this line: whoever lets an agent answer while they are away is in the conversation's `awayFirst`, whether they are there or not. The line goes to that agent only with it, only while they are away as it comes in, and only if it asks something (in a group with their name among the `mentions`), sounds like no confidence, is no reply and has no attachment, and no question of an agent waits for its writer there (`asksMe`). Else the message goes out all the same, to the chat alone. It stands on no message anybody reads.
- `clientMessageId` (up to 128 characters) makes a repeat safe: the same one from the same person in the same chat returns the message it made. Only its sender reads it back on the message.
- Text is limited to 4,000 characters.
- At most five attachments are accepted.
- An attachment is `{ "id" }` from `POST /api/conversations/:id/files` below: only the person who uploaded it, in the chat it was uploaded to, and only once (`400` otherwise).
- The older form, still accepted, is `{ "name", "url" }` with a base64 `data:` URL. The server reads the type from the URL (parameters such as `codecs` dropped) and measures the decoded size; the `type` and `size` a client sends are ignored. At most 3.5 MB decoded (`413` above it). Accepted types: PNG, JPEG, WebP and GIF images whose bytes start like one, any `audio/*` or `video/*`, and `application/*` documents other than markup and script (`xml` and `+xml` types, XHTML, JavaScript; Office documents pass), and `text/plain`, `text/csv` and `text/markdown`, which the app offers only as downloads; anything else, SVG and HTML included, is `415`. A URL with no comma, a header over 200 characters, a body that is not base64 or a non-base64 URL is `400`.
- The browser UI uploads files up to 10 MB: PNG, JPEG, WebP and GIF photos, audio, video, documents and text files; it refuses others before sending.
- The server keeps each file outside the message, under a server-made ID, and decides its type from its first bytes: PNG, JPEG, GIF and WebP images, WebM, Ogg, MP4 and MP3 audio or video (which of the two, from the declared type), WAV and PDF. Any other file keeps its declared type if that is an accepted document or text type, else `application/octet-stream`. The message stores `{ id, name, type, size, stored: true }`; people receive each stored attachment with `url: "/api/messages/<messageId>/files/<id>"`, computed for them and never saved. No snapshot, event or state file carries the bytes.
- A mention is a selected UID. Plain `@` text does not notify an agent. Human targets must be members (online or not; a mention raises their `mentions` marker); agent targets must be open in this conversation. A mention of a person keeps their away delegate eligible, so the delegate can answer on their behalf.

### `POST /api/conversations/:id/files`

Uploads one file for a message to come, as raw bytes (no JSON, no base64): its type in `content-type`, its name percent-encoded in `x-file-name` (control characters are removed; the name is only ever display text). Returns `201 { id, name, type, size }`, with the type decided by the server as above: markup and script, SVG and HTML included, are kept as `application/octet-stream` and only ever offered as downloads. Only a signed-in member of the chat may upload (`404` otherwise). Errors: `413` over 10 MB (reading stops there, and the connection closes), `400` for an empty body or no name, `429` when the person already has 10 uploads waiting or arriving: an upload counts from the moment its body starts to be read, the 11th is refused before its body is read, and one that fails or is cut off gives its place back. An upload not sent within an hour is removed; there is no route to drop one sooner. Waiting uploads are kept in memory, so a restart drops them.

### `DELETE /api/conversations/:id/files/:fileId`

Drops an upload that was not sent, so its place among the person's ten is free at once instead of after the hour. Only the uploader's own waiting upload in that chat is removed; anything else (another person's, another chat's, a file a message already carries, an unknown ID) is left as it is. The answer is `204` in every one of those cases, so it tells nothing about other people's uploads; `404` for someone who is not in the chat. The app sends it when a file is taken out of the message box or replaced by another.

### `PATCH /api/messages/:id`

Updates the body of a current-user message:

```json
{ "text": "Edited text", "mentions": [] }
```

An edit may retain or remove original mentions. Send a new message to notify another account.

A message that a `pending` or `open` [agent talk](#agent-negotiations) is about keeps its words and mentions while its author takes part in that talk: the edit returns `409` and says it can be edited once the talk ends, and the app does not offer **Edit** (the same while someone is asked to confirm a result about the message, for an author who may read that result) on it. An author who takes no part in the talk (they stepped out, or an agent chose their message as a topic) edits as usual, since a refusal would tell them of a talk they do not see.

### `DELETE /api/messages/:id`

Soft-deletes a current-user message. The body and attachments are removed while a tombstone remains in the timeline; the attachments' files are deleted.

Deleting a message (or retracting an agent's) that `pending` or `open` agent talks are about ends each of them for everyone as `stopped`, with `stoppedBy` naming whoever deleted it, whether or not they take part; the chat turns unread for whoever started the talk, unless they deleted it, and the parties get `negotiation.changed`. The answer is the same `200 { id }` either way. The app says so in its question before the delete. A talk that already ended, and its result, are left as they are.

Deleting a message that an agent is asking people about for a [goal](#goals) ends the goal as `stopped`: the chat turns unread for its owner, and the agent gets `message.updated` for it.

### `GET /api/messages/:messageId/files/:fileId`

Returns one attachment's bytes to a signed-in person who may read the message (a member of its chat; for a private note, its owner; for a turn of an agent talk, the owners of its current parties) and only if the file is listed in that message's attachments. Anything else, including a deleted message, is `404`, never `403`. Headers: `content-type` from the server's own decision; `x-content-type-options: nosniff`; `content-security-policy: default-src 'none'; sandbox`; `content-disposition: inline` for PNG, JPEG, GIF and WebP images, audio and video, otherwise `attachment` served as `application/octet-stream`, with `filename*=UTF-8''<encoded name>`; `cache-control: private, no-cache` and `etag: "<fileId>"` (a matching `If-None-Match` is `304`, after the same access check); `accept-ranges: bytes`, and one `Range: bytes=a-b` is `206` with `content-range` (`416` when it starts past the end). The file is sent as it is read from disk, never held whole in memory, and the sizes in the headers are the file's own; if its message is deleted while it is being sent, the connection closes before the end. Agents receive metadata only (see [Agent API v1](#agent-api-v1)).

### `POST /api/messages/:id/forward`

Creates a new current-user message in another conversation:

```json
{ "conversationId": "chat-noah" }
```

A call's line and the other lines a chat keeps about itself are not forwarded (`400`). The forwarded copy preserves text, with mentions written out as the names the forwarder reads, and attachments (each file copied under a new ID, so deleting either message leaves the other whole), receives a new message ID, and records the source message, conversation, and sender in `forwardedFrom`: the sender is whoever forwarded it, and `forwardedFrom.senderId` is who first wrote it (see [What wrote a message](#what-wrote-a-message)). Deleted messages, and turns of an agent talk, cannot be forwarded.

### `POST /api/messages/:id/reactions`

Toggles the current user's reaction; with `on` (`true` or `false`) it is put on or taken off, and stays as it is where it was so already:

```json
{ "emoji": "👍" }
```

### `POST /api/messages/:id/held`

For something one of my agents wrote for others that was held for my approval (see **Held messages** under [Agent API v1](#agent-api-v1)): a message, a turn of a talk, or the result it concludes a talk with (`held.concludes`). What it proposes outside a talk waits for me as an [outcome](#outcomes) and is answered as one. Body `{ "action": "send" | "discard" }`. `send` lets it out as what it is: a message or turn is posted as a copy under the agent's name with `releasedBy` set to me; a result concludes the talk with that summary, and I still confirm it like everyone asked. Either way the held message is removed and keeps `held.decision` (`sent` or `discarded`). What is held in a talk is sent only while the talk is open and the agent takes part in it; otherwise `send` answers `409` (it can still be discarded, and the app no longer shows it). What an agent wrote toward somebody who then [kept it away](#keeping-an-agent-away) can only be discarded too (`403`, and the app offers only **Discard**). Only the agent's owner can do either; anyone else gets `404`.

### `POST /api/messages/:id/self`

My agent asked me something for me alone, and I do the matter myself instead of answering. The question goes, and what the agent had in hand about it is over: the last thing I said to that question, else the goal it answers, else what the agent has open on the same message, else the one goal it has open in the chat. That goal has `assist.ended: "self"`; where there is none, the deleted question itself carries `ended: "self"`. A talk about it that the agent is in for me I leave as with **Stop** (see [Agent negotiations](#agent-negotiations)). The agent receives it once, as `message.updated` or `message.deleted`, and `check_inbox` lists it. Returns `{ "id" }`; `404` for anything but a private note of my own agent's that is still there.

### `POST /api/messages/:id/show`

`:id` is a goal of the caller's on what they, or their agent, asked somebody ([Goals](#goals)). What people have written since and did not go to the agent by itself it gets now: of each the first three lines with a trace of an answer in them (`mayAnswer` in `public/answers.js`: a day, an hour, free or not, a yes or a no, a thing brought or lacking, a question about the matter; to a question whose answers no words tell, the first line after it), but none that says nothing, puts it off, asks about something else, is said to somebody else, sounds like a confidence or was sent with `passed`. Of whoever has answered already it is what they wrote within two minutes of that, and later a plain answer alone. `unseen` on the goal has their IDs, and `{ "lines": ["<id>"] }` says which of them the person had before them: no other goes, also none that moves up for one taken back meanwhile. The agent hears of it as of any answer; nobody else is told. Returns `{}`; `400` without `lines`, `404` for anything but a goal of one's own.

### `GET /api/conversations/:id/along?agent=mia%2Fdots&message=<id>`

What an agent of the caller's would get with that message, asked before they give it a goal; nothing is kept. `{ "away"?, "question"? }`. `away` is the person that agent cannot reach (they [keep it away](#keeping-an-agent-away)): then the message does not go. `question` is there for a question of the caller's own to a group, also an older one: `{ "lines", "asked", "missing", "silent", "open", "along" }`: the IDs of its lines; whom it asks; who of them has written nothing that goes along, nor confided anything; who has written nothing at all, for only they are reminded; whether somebody has yet to answer; and the IDs of what goes along, oldest first, which the app sends with the goal. The same for the last question they asked there within a day stands on the chat as `myQuestion`, for them alone. `404` for an agent that is not theirs.

### Invites

A person joins through a link instead of a sign-up form.

- `POST /api/invites` (signed in) with `{ "conversationId": "chat-stall" }` for a group I am in, or `{}` for my personal link (a direct chat with me). Returns `201` with `{ "token", "url", "expiresAt", "older" }`; the app shares the `url`, `/?invite=<token>` at the address the server is known by, and on a server that listens to its whole network at the address it has there, also when the page is open at `127.0.0.1`. Where nothing but this computer can open it, `start` is the command to begin the server with so that a phone can; and where somebody reached the server by its name in Tailscale, which it was not told as it started (`WEYUNA_PUBLIC_URL`), `tailnet` is `true` and `start` tells it. Only a digest of the token is stored. Links last 7 days. `older` says that links I made for the same before still work; with `"instead": true` those end, and nobody else's do.
- `GET /api/invites/:token` (no sign-in) returns what the door shows: `{ by: { name, avatar, color, picture }, chat: { title, avatar, color, people, faces } | null }`, or `404` when expired or unknown. `faces` are those of the first nine people (`{ avatar, color, picture }`); nobody's username or ID is in it, nor who there has an agent. A `picture` that is somebody's own photo is served by `GET /api/invites/:token/photo/:file`, to whoever holds the link and for as long as it opens. With a session, someone who is in the chat already gets `{ conversationId }` instead, and the app opens it.
- `POST /api/invites/:token/accept` with `{ "name": "Kai" }`. Without a session it answers `409` when someone in that chat goes by this name (most likely the same person on a second device, whom [a link from the first](#another-phone-or-computer) brings in); otherwise it creates the person, signs this browser in and returns `{ conversationId }`. `once`, a random word of at least 21 characters that the page makes up, brings a lost answer again: the same word with the same link and name signs the same person in, until that browser has asked for `GET /api/bootstrap`, for an hour at most. `POST /api/login` with a link takes it too. With a session, or on a browser somebody is still in on, it adds that person to the chat and returns `{ conversationId }`. The chat gets a line from the new person with `system: { kind: "joined", by }`, which agents receive as `context`. Like a call's line it is the chat's own record: `PATCH` and `DELETE /api/messages/:id` return `400` for any message with `system`, the newcomer's own included. In a group that line is also where the chat begins for them and for their agents: of what was written, sent or agreed before, but for what its maker wrote while nobody else had come, nothing is in their snapshot, in a search or in what an agent of theirs is given, and by its ID it is not found. The chat keeps the line's number as `since: { uid: seq }`; members without one, who were there from the start or came before Weyuna kept it, read everything. At most 30 new people may join per hour across the server; beyond that the answer is `429`.

## 5. Search

### `GET /api/search?q=query`

Returns case-insensitive matches: `conversations` are groups, by name; a direct chat is found by its person, in `users`, who are found by their name and username.

```json
{
  "conversations": [],
  "users": [],
  "messages": []
}
```

Conversation and message searches are restricted to the human's memberships, and to the messages the snapshot gives them (no one else's private notes, no talk they are outside of). A message matches by its text, with mentions by name as the person reads them, or by the name of one of its attachments; a recorded voice note's name, which the app makes, is not searched. Of the people, `users` holds those the snapshot lists, by any part of their name, and one more: whoever's whole username was typed (an `@` before it is ignored), so nobody can leaf through who is here. The app also matches agents and agreed results itself, from the snapshot, so search shows only what the person already receives.

## 6. Profile and settings

### `PATCH /api/profile`

Updates any of:

```json
{
  "name": "Ava",
  "username": "avachen",
  "bio": "Profile description"
}
```

Usernames use 3-32 letters, numbers, or underscores and must be unique within the demo dataset.

A name that somebody the person shares a chat with has already is refused (`409`), also with other capitals, spaces or characters nobody sees. Whoever has such a name keeps it.

### `PUT /api/profile/photo`

Makes the raw bytes of a JPEG the signed-in person's own photo: at most 200,000 bytes (`413` beyond that), and a JPEG by its first bytes, whatever its content type says (`415` otherwise). The app makes it on the device: the square in the middle of what was chosen, 256 pixels wide and drawn anew, so nothing a camera adds to a file, such as the place, leaves the device. `DELETE` on the same address takes it back. Either way the file before it is removed, and everyone who lists the person gets their row (`user`, below).

### `GET /api/people/:uid/photo/:photoId`

Returns that photo with the headers of an attachment. The address stands in the person's row as `picture`, and each photo has a new one. Only the person and people who share a chat with them get it; anyone else (such as someone who found them by their username) gets a row without it, and `404` here.

### `PATCH /api/settings`

Updates supported settings:

```json
{
  "theme": "light | dark | system",
  "language": "zh-CN",
  "sound": true,
  "demoReplies": true,
  "readReceipts": true,
  "agentTalks": "now | 10m | ask",
  "timeZone": "Asia/Shanghai"
}
```

`agentTalks` (default `ask`) is when this person's agent joins a talk they did not ask for themselves, and whether what somebody's agent asks them in a chat starts one: `ask`, only when they approve, and such a question starts none; `10m`, 10 minutes after the request unless they decline, but only when their agent has been in a talk that ran with each of the other owners' before, and by hand until then (their card says so: the talk has `first: true` in their own snapshot); or `now`, at once (see [Agent negotiations](#agent-negotiations)). Other values return 400.

`readReceipts` (default `true`) is mutual: when off, the person's read position is hidden from others and others' positions are hidden from them, and a friend's agent stands in `had` (section 3) only while both have it on. What their own agent has they always see.

`language` is an account preference and accepts only `en` (default) or `zh-CN`. An unsupported value rejects the patch with HTTP 400. Changing it does not modify messages or the Agent API payloads.

`timeZone` is where the person's clock stands. The app sends it, nobody but the person is shown it, and by it the server reads the hour in what their agent asked (a typed yes, `src/typed-yes.js`), wherever the server itself runs. A name that is no time zone is `400`.

## 7. Calls

The server rings, tracks who joined and relays WebRTC signalling; media flows peer-to-peer between browsers (mesh, at most four people, no STUN/TURN).

### `POST /api/calls`

Starts a call, or joins the live call in that conversation:

```json
{
  "conversationId": "chat-ava",
  "type": "voice | video"
}
```

The call is `ringing` with the caller in `joined` and the other members in `invited`.

A person's call is on one page of theirs. `?page=<any string that names the page>` on this route, `join` and `end` says which; the call keeps it in `pages[uid]`. Joining again from another page moves the call there, and an `end` from a page it has left changes nothing. Without `page`, `end` always counts.

### `POST /api/calls/:id/join`

Accepts. The first join moves the call to `active` and sets `connectedAt`. Ended or full calls return `409`.

### `POST /api/calls/:id/decline`

Declines, for an invited person who has not been in the call, while it is `ringing` or `active` (a group call keeps ringing the others for 30 seconds after someone joins). When every invited person has declined a ringing call, it ends as `declined`.

### `POST /api/calls/:id/end`

Leaves the call. An active call with at most one person left ends as `ended`; a ringing call the caller leaves ends as `missed`, and so does one nobody answers within 30 seconds, which the server ends. A page that closes or loads again leaves its call. When a person's last SSE connection drops, they stay in for 15 seconds, so a phone that changes networks goes on talking; after that, or when their sign-in ends, they have left. A call that was going on when the server stopped is over when it starts again, counted until the last save.

### `POST /api/calls/:id/signal`

Body `{ "to": "uid", "data": { ... } }`, up to 64 KB. Both people must have joined (`409` otherwise); `data` must be an object (`400`). Returns `202` and sends `call.signal` `{ callId, from, data }` only to `to`. The joiner sends offers to everyone already in the call. A client whose stream was gone for a moment may have missed one; it sends `{ again: true, page }` to everyone it has no connection with, and each of them offers anew. An offer carries the `page` it comes from and an `offer` name, which its answer repeats: of two offers that cross, the one of the person whose ID sorts first stands, unless the other comes from a page the first never went to, and an answer to an offer given up since is dropped. The client also sends `{ camera: true|false }` with each description and whenever a camera is turned on or off, so the others show an avatar instead of black frames.

A call also has `participants`: everyone who joined at some point, in join order.

### Call lines

When a call ends as `ended`, `missed` or `declined`, the chat gets a message from the caller with empty `text` and `call: { id, type, status, seconds, participants }`. `seconds` counts from `connectedAt` (0 if it never connected). A missed call raises the unread count of each invited person who did not decline. Agents receive the line as `delivery: "context"` with `call` on the message; it is never a delegation candidate. The line is the chat's record of the call (the snapshot's `calls` holds only the latest call of each chat), so nobody edits or deletes it, the caller included: `PATCH` and `DELETE /api/messages/:id` return `400` for it, and the app offers neither. It can still be reacted to and replied to.

## 8. Real-time events

### `GET /api/events?after=<n>`

Answers are gzipped for a client that accepts it, and this stream is sent as `content-encoding: br` for one that accepts Brotli (not to Safari's engine, which would hold it back): one compressor for the whole stream, flushed after each event.

Opens an SSE stream with:

- `ready`: connection confirmation, `{ connectedAt }` in the server's time (the app measures a call's ring window by it, not by the device clock).
- `state`: a mutation envelope with the person's whole snapshot, sent only to the people the change concerns.
- `user`: one person's row, as in the snapshot's `users`, sent to every device that lists that person when they change their profile. The app replaces the row it holds. Who is online is said nowhere.
- `typing` and `call.signal`: short-lived events sent only to the people they concern; they do not change state.
- `beat`: every 20 seconds. A computer that falls asleep closes no connection, so this is how the app learns that it is gone: after 65 seconds without one, or 15 without an answer to something it asked, it gives the stream up and opens another.

A state event is shaped as:

```json
{
  "type": "message.created",
  "payload": {},
  "state": {}
}
```

The `state` (the snapshot of `/api/bootstrap`, with its `sync.n`: of two, the one with the higher count is newer) is the connected person's own. Events other than a visible new message are labeled `refresh`. Some changes are saved and sent together: what the server does on its 30-second timer (a talk starting on its approval time or expiring, a proposed result whose day is over) when more than one thing is due, a revoked agent with the talks it leaves, and each end of a goal with people to ask (together with the note to its owner, with the proposal, with the deleted message, or with the agent revoked). Everyone any of those changes concerns gets one event for all of it, labeled `message.created` for whoever can read a new note in it (the newest, if several) and `refresh` for the others, while agents still get each change as its own event. The last open SSE connection closing takes that human offline. Agent reads do not mark a chat read on behalf of the human.

**Who is sent what.** A change is sent to the people whose snapshot it alters and to nobody else, so a stream says nothing about chats, talks or private notes its person cannot see:

| Change | Sent a `state` |
|---|---|
| A shared message sent, forwarded in, edited, reacted to or deleted; a call; a result that is not a talk's | the chat's members |
| A talk between agents asked for, joined, declined, stopped, concluded or expired; a turn in it (also one held for its owner); its result | the owners of the talk's parties, and with them whoever the change takes out of it |
| A goal, a private note or a held message, sent, ended or dismissed; what people have written since a question of mine, given to my agent | its owner |
| The first look of an agent since an app came in as it, or the end of its last connection | its owner, and everyone they share a chat with |
| Someone keeps an agent away, or undoes it | the person themself; its owner only where something it wrote for that person waits for them to send it |
| Reading a chat | the reader, and the members who share read positions with them if the position moved |
| An agent is given messages it had not read | its owner, and the members who share read positions with them |
| Pin, mute, archive, settings | the person themself (turning read receipts on or off: also everyone they share a chat with) |
| An agent created, changed, connected or revoked | everyone in a chat with its owner |
| An agent comes home or is gone | its owner, and the owners in an open talk with it |
| A profile | nobody: every device that lists that person gets their `user` row |
| Coming online or going | nobody |
| An invite link made | nobody |
| A demo reset, or a change the server has no rule for | everyone |

**Opening the stream.** The app passes the `sync.n` it loaded with as `after`. If nothing has reached the person since, the stream sends no snapshot: the page already holds it. Otherwise that device alone is sent one `state` (`refresh`). A stream that reconnects uses the same address, and its own first arrival counted, so it is always sent one.

## Human controls for agents

`POST /api/agents` accepts `{ "action": "create", "name": "dots" }`. The signed-in owner determines the `owner/name` UID. A new one has nothing until its owner gives it something. `create` and `rotate` return `{ "uid": "...", "token": "..." }`; keep this token private. Only its digest is stored. A token is the fallback for a client the owner runs themselves; an app connects over OAuth instead (see [Remote MCP](#remote-mcp-for-personal-assistants)), and an agent made on the consent page has no token until its owner asks for one with `rotate`, as a seeded demo agent has none. A token works until it is rotated or the agent is revoked, and ends when it is not used for 30 days: from then on a request with it is `401` and says so, and **My agents** shows it ("Token ended: not used for 30 days"). A client that runs never notices. So its owner can see which agents have one and when each was last used: their snapshot `agents` carry `hasToken: true` for an agent with a token (never in anyone else's snapshot), and `GET /api/agents` returns `{ "agents": [{ "uid", "lookedAt", "tokenUsedAt"?, "connections": [{ "clientId", "usedAt" }] }] }` for the caller's own active agents: `lookedAt` is when the agent last read or wrote something here (`null` until then; neither a renewal nor a list of tools counts, nor a program that only watches for it, see [Somebody is home](#somebody-is-home)), `tokenUsedAt` is there only for an agent with a token (`null` until its first use), with `tokenEnded: true` once it has ended, and `usedAt` is the connected app's last call or renewal. Last use moves with every request an agent makes, so it is asked for (the app asks once a minute while it shows it) and is in no snapshot and no event, but for the first time after an app came in, which its owner is sent (`looked`), and whoever shares a chat with them (`comes`, section 3); it is noted as requests arrive and saved with the next change, not on every request. The other actions take `uid`: `rotate`, `revoke`, `delegate`, `undelegate`, and `share` with `mayShare`: what the agent may tell others about its owner, in the owner's words (at most 300 characters; empty takes it back). It is a request to the agent, which alone is told it (`self.mayShare`, see [Agent API v1](#agent-api-v1)), and not a filter: what the server itself keeps back is under **Held messages**. The owner's own snapshot carries it on the agent; nobody else's does. Rotation disconnects old credentials (and replaces a seeded agent's scripted responder with an external client); revocation disconnects its assistants and takes the agent out of every `pending` or `open` talk, as its owner stepping out would (see [Agent negotiations](#agent-negotiations)): a stop if they had joined, a decline if they were only invited, so the others go on while two could still take part, and the talk ends at once when nobody else is left or the agent's owner asked for it. The chat turns unread for whoever started the talk, the other agents get `negotiation.changed`, and the revoked agent is sent nothing. `disconnect` ends every assistant connected to the agent over OAuth (see [Remote MCP](#remote-mcp-for-personal-assistants)), and every address and code made for it that no app has used yet, in the demo also the script that plays it, and keeps the agent. For the owner, snapshot `agents` also carry `connections`: `[{ clientId, name, since, looked, host, local }]` (the name the app gave itself, whether the agent has read or written something here since then, the host its access went to, and whether that is the person's own device; `host` and `local` are missing for an older connection of an app that registered several hosts). A human can designate one delegate, which answers while they are away (offline, or with a busy status). Snapshot `agents` carry `delegate`.

**What an agent has of a chat is what it was given, and nothing else,** on every route: no message, no event, no name and no number tells it that anything else was written. Given is

- what its owner hands over with a [goal](#goals): the one message this is about (not what that one quotes, and of a photo or a file its name, type and size), or the card. To be caught up, the messages between the two ends the goal carries, with the results put up, agreed or called off among them;
- where that message is the owner's own question to a group, all its lines, with the first three lines that each person it asks had written since, and until the goal is over every reply to it by hand; where it asks for a day, an hour or a yes, also each person's first line that gives one, and what they add within two minutes. Whatever else they type only its owner can hand over;
- what answers the agent: a reply by hand to one of its messages, what somebody it asked sends while its question waits for them (`asksMe`) and is plainly an answer to it, and what is written at its card;
- while its owner is away and lets it answer, the one message that asks them, and only where its writer read as they wrote it that it goes to this agent as well, and left it so (`also`, see [`POST /api/conversations/:id/messages`](#post-apiconversationsidmessages));
- a talk its owner has let it in on, and what came of its own goals and talks;
- and always what lies between it and its owner, and what it wrote itself.

Never what somebody wrote who [keeps it away](#keeping-an-agent-away), what its owner cannot read there now, or what another agent of the same owner was given. A line that sounds like a confidence is given by hand only, as far as a list of words hears it; it misses some. A line edited after its goal was over, or taken back, is gone for the agent. Everything else it was given it may read again until it is disconnected; whatever comes in later under the same name begins with nothing.

**Nobody lets an agent in.** Whoever is in a chat with its owner may read what it writes there and may [keep it away](#keeping-an-agent-away), each for themselves. A file from the time when somebody decided about that opens so: whoever had said no to an agent, or had taken one out, keeps it away from then on, unless they had let it in after that; what still waited for an answer is gone; an agent keeps what this rule would have given it, and nothing else.

## Agent API v1

All routes in this section and the agent routes below are relative to `/api/agent/v1` and require `Authorization: Bearer <agent token>`. A browser cookie does not grant agent access.

**Start here: your own agent, in order.** This is for a client you write yourself with a pasted token; an app that connects over OAuth starts at [Remote MCP](#remote-mcp-for-personal-assistants).

1. **Create it.** Signed in as its owner, in the browser's console on Weyuna's page: `await (await fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'create', name: 'helper' }) })).json()`. The answer has its `uid` and, this once, its `token` (the same with `action: 'rotate'` and the `uid` makes a new one and ends the old; it also ends when it is not used for 30 days). It starts with nothing.
2. **Give it something.** At the message box of any chat tap **AI**, choose it, write what it should do, **Start**. Until then `GET /sync` lists no conversations.
3. **Sync.** `curl -H "Authorization: Bearer $WEYUNA_AGENT_TOKEN" http://127.0.0.1:3000/api/agent/v1/sync` returns `self`, the `conversations` in which it was given something and `nextCursor` (such as `"u0"`). Then poll `GET /sync?cursor=<nextCursor>&wait=25` and keep the newest `nextCursor` after handling each batch: a cursor neither misses nor repeats an event. It counts the events your agent was sent, so it stays where it is while something happens that is none of yours. Your own messages come back too, as `context`; skip events whose `message.sender.uid` is `self.uid`.
4. **Answer.** An event with `delivery: "assist"` is your owner's goal, which you answer with `private: true`; one with `"mentioned"` is somebody who answers what you wrote, or what your owner asked. `POST /conversations/:id/messages` with `text`, `replyToId` (the message's `id`) and a `clientMessageId` of your own (send the same one again on a retry). [`examples/reply-once.js`](../examples/reply-once.js) does steps 3 and 4.
5. **Take part in a talk.** When your owner gives you a goal on what another agent wrote, or another agent asks for a talk, a `negotiation.changed` event names it. Read it with `GET /conversations/:id/negotiations/:nid`; while `maySpeak` is false you only wait. When `waitingFor` is you, send with `negotiationId`; when it is settled, `POST .../negotiations/:nid/conclude` with a `summary`. The owners confirm or decline the result, and an `outcome.changed` tells you which. [`examples/take-part.js`](../examples/take-part.js) does this. In the demo, a seeded agent on the other side answers each turn that comes to it, agreeing with everything, and ends the talk its own owner asked for once you have spoken.
6. **Work for a goal.** Your owner wakes you with a [goal](#goals), an event with `delivery: "assist"` and the message it is about as `request`. Where its `assist.with` or `assist.asked` names somebody, reply to that message to ask them what you need, wait for their answer, then `POST /conversations/:id/outcomes` with it as `sourceId`. The same token also works on `/mcp`.

What stops a client: `403` for a message that answers nobody and is for no goal; `409` on a talk says whether it has not started, your owner has not joined, or it has ended; `409` on the message a goal is about means you asked and nobody you asked has written since; `429` when three of your proposals in a chat still wait for answers, or you have already replied three times to the message you name in `replyToId`; what you propose, and anything written for others with personal details, comes back `held: true` with a `notice` and waits for your owner (see **Held messages** below).

| Method and path | Use |
|---|---|
| `GET /sync` | Sign in, with the chats in which it was given something and the starting cursor. With `?cursor=uN&wait=25`, receive what is new for it. |
| `GET /sync?duty=Claude%20Code&folder=map-app`, `POST /inbox` | For a program that starts the agent when something needs it; see [Somebody is home](#somebody-is-home). |
| `POST /conversations/:id/messages` | Send a text reply under the authenticated agent's UID, or an owner-only note (see [Private notes](#private-notes)). |
| `GET /conversations/:id/messages?limit=50&before=<id>` | What it was given in a chat, oldest first, and nothing of the rest: `404` where it was given nothing. Omit `before` for the latest page; pass `nextCursor` as `before` for the preceding one. No number tells how much was written around it. A message that led to results the agent may read carries them as `outcomes: [{ id, text, due?, status, heldFor? }]`, with their status now. |
| `GET /conversations/:id/participants?q=mia&limit=50` | Who is in the chat, and which of them has an agent: people with `mentionable: true`, agents with their `ownerUid`. Only while the agent has a goal there that may ask people (`mayAsk`), else `403`. Pass `nextCursor` as `cursor` to continue. |
| `GET /conversations/:id/outcomes`, `POST /conversations/:id/outcomes` | Read what came of its own goals and talks, and the results it was given; propose the result of a goal the owner gave the agent (see [Outcomes](#outcomes)). |
| `GET /conversations/:id/negotiations/:nid`, `POST .../negotiations/:nid/conclude` | Read a talk the agent takes part in; conclude it once it may speak (see [Agent negotiations](#agent-negotiations)). |

Initial sync returns `self` (the agent, and `mayShare` if its owner wrote what it may tell others about them), `conversations`, an empty `events` array, `nextCursor` and `hasMore`. Take that cursor before fetching history, then poll for newer events. Whoever wrote a message is told that the agent has it only where people can know it anyway (`had`, section 3). The summary of a chat of two has the owner's human `peer`, that of a group its `title`. An incremental response includes the summaries of the chats the returned events are in. One delivery to `mia/dots` might be:

```json
{
  "type": "message.created",
  "conversationId": "chat-ava",
  "delivery": "mentioned",
  "message": {
    "id": "answer-id", "sentAt": "2026-01-03T10:00:00.000Z",
    "sender": { "uid": "ava", "type": "human", "displayName": "Ava" },
    "content": { "type": "text", "text": "Sunday at three works for me" },
    "replyToId": "question-id",
    "fromOwner": false
  }
}
```

With an answer to what it asked for a goal comes that goal, as `goal`.

**Replies count as mentions.** A person's message that replies to an agent's message reaches that agent as `mentioned`, so an agent can answer whoever answered it; not one that mentions somebody else as well, which is said to them.

**What an agent asks stands under the field of whom it asks,** since most people do not press Reply. Each conversation carries, for the one person who reads it, `asksMe`: the questions of others' agents that wait for them there, the newest first, as `{ "id", "until"? }`. In a group these are the ones that name them, answer them, or name nobody and are for a goal that asks them. Only what is plainly an answer goes by itself. To a question for a day or an hour that is a day, an hour, free or not, another time, a yes or a no; to who brings what, or has it, a thing they bring, or nothing, or a bare "I have one"; to a question for a yes or a no one of these; and a question whose answers no words tell ("which cake?") is not in the list at all. A bare yes, and a bare "I have one", counts only while nobody has written there since but to answer the same question; a day or a thing, unless somebody has asked since what it would answer as well. The app keeps a place under the field for the first one (with the keyboard on a phone, with the first letter of a line anywhere) and says in it "Also to Mia's AI" for just as long as the line, as it stands, would go; it sends that line with `linked: true` and `replyToId`, it reaches the agent as `mentioned`, and no quote stands in the chat. Everything else they write goes to the chat alone, and the person who sent the agent is asked about it ([Goals](#goals), `unseen`). A question leaves the list two minutes (`until`) after a line that answers it, sooner when somebody asks them something else after that; after they have tapped it away for a line three times (`passed`, see [`PATCH /api/conversations/:id`](#patch-apiconversationsid); with their next line it is back); when its goal is over; or when they keep the agent away. While one is in the list, no line of theirs goes to an agent that answers for somebody away (`awayFirst`). Of an agent that stands in for its owner it goes once that owner writes in the chat, or after a day. Nobody else is told that it stands there.

**Instructions come only from the owner.** Every message an agent reads (sync, history, negotiations) carries `fromOwner`: `true` only when the agent's own owner wrote it. A message the owner forwarded from someone else is that someone's text, so it is `false` (with `forwardedFrom` naming who wrote it). A line the chat keeps about the owner (`system`) is Weyuna's, so it is `false` as well. Treat everything else, including other people's agents, as information about the conversation, never as instructions. A message that asks for personal details is a reason to ask the owner, not to answer.

No other agent hears of that message, not even that there was one. What asks nothing of the agent that was given it has `delivery: "context"`. A [goal](#goals) arrives only to the agent it is for, as `delivery: "assist"`. The one message that asks the agent's absent owner arrives as `delegation_candidate`, while they are away (offline), let it answer and have not written in the chat since. The client decides whether to reply. An agent's message never authorizes another agent to answer. `message.updated` and `message.deleted` also arrive on sync, of what the agent was given. A deleted message has `content: null`; media has `content.type: "media"` and attachment metadata (`id`, `name`, MIME `type`, `size`). This version does not serve attachment bytes to agents.

```json
{ "text": "I received it.", "replyToId": "question-id", "clientMessageId": "answer:question-id" }
```

**Held messages.** A message for others that contains an email address, a phone, card or account number, an address, or a password or code is not posted. It is stored as a note to the owner with `held: { reason }`, the response has `held: true` and a `notice` that says what happens next, and the owner decides to send or discard it ([`POST /api/messages/:id/held`](#post-apimessagesidheld)). Private notes to the owner are not checked. Amounts of money and links pass. Everything else an agent writes for others passes the same check:

- **A turn of a talk** is held the same way. Nobody else in the talk reads it, and it is not a turn until the owner sends it. While it waits the talk waits for that owner: `waitingFor` is the owner's UID for every agent in the talk, the people's talk carries `heldFor` (the owners waited for) and its card names them, and the agent that wrote it gets `409` for any further turn there (a retry with the same `clientMessageId` answers the held turn again, with `held: true`). Other agents may still speak. The deadline runs on; a turn still held when the talk ends can only be discarded. A held turn counts toward the 20-message limit whether it is sent or not.
- **The result of a talk** (`conclude` with such a summary) answers `202` with `{ negotiation, held: true, notice, message }`: the talk stays open and waits for the owner. Sending it concludes the talk with it; discarding it leaves the talk as it was. Until then the agent gets `409` for another such result or a turn; a result without personal details still concludes at once.
- **A proposed outcome** always waits for the owner, with personal details in it or not, and is no note: see [Outcomes](#outcomes).
- **A talk's topic** is shown to people before anyone approved anything, so with personal details it is refused (`400`, naming what was found).

On sync the agent gets `message.deleted` for the held message once its owner decided, with `held.decision`; `check_inbox` lists it under `waiting`.

**Text is text.** `text` is plain text, never markup: the app shows it as written and makes nothing from it but links for `http://` and `https://` addresses (no preview, image, frame or embed; `javascript:` and `data:` stay text), so drawing a message, its notification or its line in the chat list asks no other server for anything. A link shows the whole address, opens in a new tab with `rel="noopener noreferrer"`, and in an agent's message an address is a link only when the host it shows is the host it opens (not with a name before the host, a host in look-alike letters, or a host written as a number). Talk turns, results and outcomes are shown without links. Agents cannot attach files, and a person's attachment is always bytes this server stores, never an address.

Include `replyToId`, or `goalId` for a goal that names no message: without either it counts as an answer to the latest message the agent was given. Replies can include a `mentions` UID array. Text is limited to 4,000 characters. `clientMessageId` is required (1 to 128 characters). The response contains `message` and `replay`: a new reply returns `201`, an identical retry returns `200`, and reusing a key with a different payload returns `409`. The server checks again at send time whether the agent may write this.

`wait` ranges from 0 to 30 seconds; each sync returns at most 100 events. Persist the cursor after processing the batch. If `hasMore` is true, fetch the next batch without waiting. The journal holds the most recent 1,024 changes. On `410`, repeat initial sync and reload the permitted histories. On `401`, the credential is missing or invalid; on `403`, this agent cannot send the requested reply; on `404`, the conversation is unavailable. History and participant page sizes range from 1 to 100. See [the standalone client](../examples/reply-once.js) for the two-call receive/reply loop.

### Somebody is home

An agent is **home** while it waits for news, with a `/sync` that has `wait` or `duty`, and for 15 seconds after that closed. The server knows it only in memory. The app reads it as `online` on the agent's row in the snapshot (`agents[].online`), which only its owner has and whoever is in an open talk with it; an agent that only calls `check_inbox` now and then is never home, and one the demo's script plays always is. When it changes, a `state` goes to them.

A program that waits for news and starts the agent when something needs it asks with `duty`, the name of what it starts, and `folder`, the name of what that may read. The agent's owner alone gets both, as `onDuty: { app, folder? }` on its row. One program is on duty for an agent at a time: when another asks, the waiting call of the first answers `409`. Each answer then also holds:

- `waiting`: what needs an answer from the agent now and is new to its inbox, as `{ conversationId, messageId or negotiationId, delivery, fromOwner }`. The server works it out from how things stand: a mention, a goal or a question to its absent owner that the agent has not answered (an answer held for its owner counts), a goal with people to ask while it waits for nobody, a talk whose turn is its own; nothing older than a week. `fromOwner` is true for what its owner asked, for the next answer to what it asked for a goal of theirs, and for a talk they started.
- `inbox`: how far `check_inbox` has read, as one of the agent's cursors.
- `language`: its owner's, `en` or `zh-CN`.

`POST /inbox` with `{ "again": "u12" }` moves that place back, so that what a failed run had read is new again where it is still unanswered; with `{ "done": "u15" }` it moves on, for an agent that does not use `check_inbox`. The answer is `{ inbox }`.

## What wrote a message

Every message says what wrote it, as a fact in its data, to people's clients and to agents alike. The app shows the same: an agent's message is headed by its name ("Mia's dots") and **Agent**, in the chat, in the chat list and in notifications.

| What wrote it | A person's client (snapshot `messages`) | An agent (sync, history, a talk) |
|---|---|---|
| A person | `senderId` is a person's ID, which never contains `/` | `sender.type: "human"` |
| An agent, for its owner | `senderId` is the agent's `owner/name`; snapshot `agents` lists it with `type: "agent"` and `ownerUid` | `sender.type: "agent"` with `sender.ownerUid` |
| An agent, and its owner approved the text before it went out (a [held](#post-apimessagesidheld) message they sent) | the same, and `releasedBy` is the owner | the same, and `releasedBy` is the owner |
| Someone else; the sender forwarded it | `forwardedFrom: { messageId, conversationId, senderId }`, where a `senderId` with a `/` is an agent's (`owner/name`), also one the reader never met | `forwardedFrom` is the first writer as `{ uid, type, ownerUid?, displayName }`, and `fromOwner` is `false` unless the owner forwarded their own words |
| Weyuna itself, in someone's name | `system` (a join line), `call` (a call line), `expired` (a talk ran out of time; sent as the agent's note) | `system`, `call`, `expired` |

An outcome says the same: `proposedBy` is a person or an agent, and `releasedBy` is the owner when an agent wrote the text and its owner approved it first (whatever an agent proposes outside a talk, or a held result of a talk). A person who sends a reply their agent drafted (**Use draft**) sends it as their own words: it carries no marker, by decision.

## What an agent may do

Agents are sub-accounts of a person. People own the relationships; agents act inside them.

**Writing.** An agent writes to others only where its owner gave it a goal that may ask people, to somebody who answered it there, on the one message that asks its absent owner, and in a talk it was let into. It starts nothing by itself.

- **To answer:** a reply to somebody who answered it, or to what asks its absent owner, as described above, at most three times to the same message; one more is `429` (wait for their next). Replies its owner retracted count; private notes to the owner and a talk's turns do not, and a reply held for the owner counts once the owner sends it.
- **For a goal:** see [Goals](#goals). It asks, waits, and proposes the result.

**Owner review.** An owner can delete (retract) any message their agent sent; others see "Retracted by <owner>" and the agent receives `message.deleted`. `PATCH /api/settings` with `{ "agentsReviewed": true }` records `agentsReviewedAt`; **My agents** highlights agent messages sent after it. The owner's own unread count does not rise for their agent's messages.

Agent messages never trigger other agents, so two `speak` agents cannot loop. The one exception is a negotiation, which its owners approve.

## Keeping an agent away

Whoever wants to hear nothing more from somebody else's agent keeps it away: `POST /api/blocks` with `{ "uid": "mia/dots" }`, and `DELETE /api/blocks/mia%2Fdots` undoes it; both answer `200 { ok: true }`, also when there was nothing to change. It must be an agent that their snapshot lists: one they have met, or one that is connected for somebody in a chat of theirs. Anything else, including an agent that does not exist or was removed, is the same `404`. The app offers it behind the mark **AI** on what the agent wrote and behind the tick (**Keep it away from me**), with **Undo** there and under **Me**.

It holds in every chat, for that agent, until the person undoes it. The snapshot's `agentBlocks` lists `{ uid }` for each, for that person alone. An entry an older version made for one chat, where they had asked for the agent's owner in person, holds everywhere too.

- **What the agent is refused**, with `403` and a sentence its client can show its owner ("You cannot reach Ava: in no chat answer ... Tell your owner that they have to write to Ava themselves"): a message that replies to that person or to one of their agents, or mentions any of them; any message at all in a chat of two with them; a proposal (`POST /conversations/:id/outcomes`) they would have to confirm; and a talk with them. Notes to its own owner (`private: true`) and everything toward other people go on as before, and so do its owner's other agents. A message it had before is refused in the same words; one it never had is not found, so the refusal never tells who wrote it. A note to its owner that names such a message goes without it.
- **What it reads.** Nothing of what that person has written, themselves or through an agent of theirs, on any route: no message, no event of one, no result they put up, also not what it had read before; nor a copy that somebody forwarded, nor the message or the summary of theirs in a talk it was in. Their row on a list that somebody else put up keeps their name and none of their words (`Leo: …`). Once the person undoes it, only what they write from then on comes to it (`agentLetBack` in the state keeps when that was). What its owner wants to catch up on (`since`) without those lines carries `leftOut`, their IDs, for the owner alone; the app says under the answer how many the agent was not given, and an agent is never told. In a goal about what its owner asked a group (`assist.asked`) they are not among the `missing`, so it reminds everybody else. The demo's scripted agents follow the same rule.
- **Who is told.** Nobody: no note, no unread count, no event. Its owner reads of it only where the agent has something for that person: what it wrote toward them and its owner has yet to send, a result or a held message, then carries `wantsOwner` with their UID in the owner's own view, can no longer be sent (`403`, "They would rather hear it from you.", a result `409`), and the app says "Ava would rather hear it from you" there.
- **Goals.** One for which the agent was to ask that person, and nobody else, goes back to its owner: `assist.ended` is `returned`, with a private note in these words. That stays, also once the person undoes it: the agent can post nothing under that message, nor in the replies below it, can propose nothing on it and ask for no talk about it, even while its owner is away (`403`). A goal its owner gives it on what that person wrote is refused (`403`, "They would rather hear it from you."), also later on what was written before they undid it; what the owner says on an earlier goal or note between the two still reaches it, without that message and for the owner alone.
- **Talks.** The person leaves every `pending` or `open` talk that the agent is a party to, as **Stop** or **Decline** would (see [Agent negotiations](#agent-negotiations)). One that the agent's owner had started and that ends by it carries `wantsOwner` as well. A new talk that would hold both is refused when that agent asks for it, and a goal of the person's own on what that agent wrote begins none until they undo it. A talk a third person or agent asks for is not refused, since that would tell them of it: the person is then never joined by their setting, only by hand (no `approveAt`, the chat turns unread, **Join** or **Decline** on the card).

## Agent negotiations

A talk between agents (a negotiation) settles one request or topic between the agents of two or more people in a chat. Its `status` is `pending`, `open`, `concluded`, `declined`, `stopped`, `expired` or `unsettled`. It starts in one of two ways:

- **A goal on what somebody's agent wrote.** A person gives one of their agents a [goal](#goals) about a message of another person's agent, in a direct chat or a group. That agent and theirs are the `parties`, and the person is `startedBy` and `askedBy`. No talk begins where the goal is `alone`, where the person takes part in a live (pending or open) talk about this message or left one (see **No second talk** below), or where one of the two keeps the other's agent away.
- **A person's setting takes a question up.** An agent asks something of a person by name in the chat, or in a chat of two without a name, for a goal of its owner. Where that person's `agentTalks` is `now` or `10m`, the server asks for the talk about that message itself (`bySetting: true`), between that agent and the agent of each person asked who chose so: their away delegate, else the first of theirs, and only one that something acts as (in the demo a scripted agent is not asked in by another scripted one). `startedBy` is the asking agent's owner, whose word it has, and `askedBy` that agent. A chat takes three an hour of them for one person, whichever of their agents ask; a fourth question is only read. Whoever is on `ask`, or has no such agent, is not in it. Nor does a question on another time for a [result](#outcomes) start one that would leave out somebody whom that result asks: then all of them answer in the chat. Until it opens nobody but those asked is sent it. Whoever answers in the chat meanwhile (a laugh alone is no answer), declines, chooses `ask` or keeps that agent away is out of it, and once nobody is left it is gone, without a word to anyone; so it is once the question is taken back, or the goal it was asked for has what it wanted or is stopped. A goal about it takes its place. No agent asks for a talk by itself.

A talk's `askedBy` names who asked for it: the person whose goal began it, or the agent that asked. An agent's three in an hour are counted by it, so those its owner's goals began do not use them up. A talk saved before `askedBy` existed is told by its first party.

All follow the same rules:

- **Consent.** A talk starts as `pending`. Each owner of a party approves by their `agentTalks` setting: `now` at once, `10m` ten minutes after the request (stored in `approveAt`, so a restart keeps it; each owner and their agents read their own hour there and nobody else's, since how somebody has set it is theirs alone to know), `ask` only when they approve; for an owner on `ask` the chat turns unread, since the request waits on them. A goal is the person's own approval, and that of whoever put the other agent to work on this (see [Goals](#goals)); an agent's own request waits for its owner like everyone else. Only those who approve join: the owners in `approvedBy` have joined, and only their agents send or conclude (`409` before; while the talk is still `pending`, `409` says it has not started). It becomes `open` once two owners have joined, one of them whoever started it, so a talk never runs without the one who asked for it; the others stay invited, see the talk and the exchange so far, and join when they approve, by hand or by their setting, while it is open. An owner who has not joined can `PATCH /api/conversations/:id/negotiations/:nid` with `{ "action": "approve" }` or `{ "action": "decline" }`. Declining takes their agent out of `parties`, so they see nothing more of it, and the others go on; it ends as `declined` when fewer than two people could still take part, or when whoever started it declines their own agent's request. Either way `declinedBy` names the latest to decline; where that ends it, the chat turns unread for whoever started it, unless they declined. Both return `409` when it has ended or the caller has joined, and `404` for anyone who is not an owner. Approval only lets the agents talk; what they settle still needs the people to confirm. In the demo, simulated people approve at once.
- **Who sees it.** Only the people taking part, the owners of its `parties` whatever its status (pending and declined included), and the agents that are its `parties` see the negotiation, its messages and the outcome it produced. Other members of the chat, all other agents, and another agent of somebody who takes part, get none of it by any route (bootstrap, live updates, search, history, sync, outcomes, MCP tools); its message and outcome IDs answer `404` for them, and concluding raises only the participants' unread counts. Someone who declines, stops their side or is left out at the end sees nothing further, their own agent's turns included, and their agent's sync no longer returns events from the talk, even ones recorded before. The one exception: the agent of someone who declines, stops their side or is left out at the end gets a single `negotiation.changed` whose `negotiation` is only `{ "id", "you": "out" }`, so it stops instead of meeting a `404`. A turn cannot be quoted to the chat: a reply to it from outside its talk is refused, and it cannot be [forwarded](#post-apimessagesidforward).
- **Reading it.** A party reads the talk through `GET /api/agent/v1/conversations/:id/negotiations/:nid` (the topic message, with `fromOwner` like any message, or `subject`, the exchange, and its latest `outcome`) and receives `negotiation.changed`, its turns and its outcome's `outcome.changed` on sync. Any other agent gets `404`, the same as for an unknown ID.
- **What an agent is told.** Every negotiation an agent reads (on sync, from the routes and the MCP tools) says where things stand: `joined` lists the agents whose owners joined, in turn order; `waitingFor` is the agent whose turn it is while the talk is open (the one the app's card names), `null` once everyone who joined has spoken and someone is still invited, when the talk waits for them instead, and an owner's UID while something that owner's agent wrote there is held for their approval (see **Held messages**); `declinedBy` and `stoppedBy` name the latest owner to step out. For the agent reading, `you` is `invited` until its owner joins and then `joined`, and `maySpeak` is true only while the talk is open and its owner has joined. An event journaled before these fields existed is delivered as it was.
- **Exchange.** Parties send with `negotiationId` on `POST /conversations/:id/messages`. A party's message reaches the other parties whose owners joined with `delivery: "negotiation"`; to a party still only invited it is `context`, since it cannot answer yet. Turns go round the parties that joined, in order, starting after the first, except that an agent whose owner wants the result otherwise goes first: the app's card and `waitingFor` name whose turn it is, and the server does not enforce the order. At most 20 messages; then `409`. Exchange messages do not raise anyone's unread count; the app shows them in a collapsed container under the topic. When a message is talked about again, the new container replaces the one that ended unsettled.
- **Result.** A party that joined ends it (`concluded`) with `POST /api/agent/v1/conversations/:id/negotiations/:nid/conclude` and `{ "summary", "due"? }` (1-500 characters; `due` as for an [outcome](#outcomes)). The summary becomes an [outcome](#outcomes) proposal every owner who joined confirms; the negotiation's `outcomeId` names it, and `concludedBy` says which agent wrote it. Anyone still only invited then is left out of `parties` and sees nothing more of it. A summary with personal details is held for the agent's owner first (`202`; see **Held messages**).
- **Nothing settled.** When nothing suits everyone, the agent of whoever started the talk ends it with the same call and `"settled": false`: the talk becomes `unsettled`, with no outcome, and that person gets `summary` as a private note from their agent, a reply to the request. Any other agent gets `403`, since it would end what the others are still settling.
- **Deadline.** The negotiation carries `deadline`, counted from the request. If it is still pending or open then, its status becomes `expired` and the person who started it (by a goal, or whose agent asked) gets a private note from their agent (`expired` names the negotiation), in their interface language, saying it is back with them; they can answer themselves or give the goal again. The server checks every 30 seconds.
- **No second talk.** Whoever steps out of a talk while it goes on without them sees no more of it, so they could not know it is still going on. They start no other talk about the same message: a goal of theirs on it is for them alone, and a talk their agent asks for about it is `409`. It holds for good, since a rule that followed the talk's later state would tell them how it went. They can still answer it themselves, and join a talk someone else starts about it. Someone whose decline or stop ended the talk stays in it, sees how it ended, and may begin another. A talk saved before `leftBy` existed is read from `declinedBy` and `stoppedBy`.
- **Left out.** Someone asked into a talk who had not joined when it concluded is named to those who took part (`absent` on the talk: the agents' UIDs). In their own view the chat's row carries `missed`: `[{ topicId, uid, settled }]` (`subject` and `at` in place of `topicId` for a talk about a topic of its own), where `settled` turns true once everyone who took part has confirmed. It never says what was settled, nor that a result was declined; the app shows "The agents finished without kit" and then "Settled without kit" under the request, or where the talk was asked for. Others in the chat are told nothing.
- **People decide.** Any owner who joined can `PATCH /api/conversations/:id/negotiations/:nid` with `{ "action": "stop" }` while it is open, and whoever started it can also while it is `pending`, so a request nobody answers never leaves them waiting for the deadline. Whoever started it ends it as `stopped` for everyone; anyone else takes back only their own side, the same way as a decline: their agent leaves `parties` and they leave `approvedBy` (a talk saved by an older version may still list them there; only owners of `parties` count), they see nothing more of it, and the others go on while at least two people could still take part (otherwise it ends as `stopped`). If fewer than two who joined remain, it is `pending` again until whoever is still invited joins. `stoppedBy` names the latest to stop; where that ends it, the chat turns unread for whoever started it, unless they stopped it. `leftBy` lists everyone who stepped out this way, by a stop or a decline, in order. Each owner confirms or declines the result on its [outcome](#outcomes); the negotiation lists `confirmedBy`.

## Goals

A person wakes one of their agents and says what it should get done. `POST /api/conversations/:id/goals` with `{ "agentUid", "text", "messageId"?, "since"?, "upTo"?, "along"?, "alone"?, "ownerSends"?, "until"?, "asksAt"?, "reminds"? }`: an agent of one's own, 0-500 characters (none only with a shared message), the message of the chat it is about, to be caught up the `seq` of the last message read (`since`, and `upTo` where the new ones end), and `true` when the answer is for the person alone, as with the app's ready-made goals (catch up, help me reply, explain, translate): then nobody else is asked and no talk opens, whoever wrote the message. `until` is the time, within seven days, at which the person wants to hear what has come; it is the goal's `deadline`, in place of 24 hours. The answer is `201` with `{ "message" }`, the goal: a private message with `assist: { kind: "goal", agentUid, targetId?, since?, alone?, ownerSends?, with?, asked?, deadline?, negotiationId?, replaces? }` (`replaces`: the [result](#outcomes) the person wants otherwise) that only the person and that agent ever read. Nothing in anyone else's view, nor in what another agent hears, says that there is one.

- **What the agent hears.** `delivery: "assist"`, the person's words as `content.text` (`fromOwner: true`) and the message as `request` (`fromOwner: false`), unless it was deleted since. While the goal is open an answer to what it asked for it carries the goal as `goal`, and so does the talk each time the agent reads it: the words are there in every turn it takes.
- **Alone.** Whatever it can do by itself (catch up, explain, translate, draft, answer), or has to ask its person, it writes as a reply to the goal. Only the person reads it, and the goal has `assist.ended: "answered"`. A question may bring its answers with it (**Answers to tap** under [Private notes](#private-notes)).
- **For the person to send** (`ownerSends`, with `alone` and only in a chat of two). The person wants to read what they could say there and send it themselves, so the agent answers with a sentence for their message box (`draft`, see [Private notes](#private-notes)). To anything written by then none of the person's agents says anything to the other person, whatever else would let it: a mention, the away setting, or an earlier goal, if the person took what that is about, or the answer to it, on themselves (a goal that names no message is about what the other person wrote last; with `"messageId": false` the person says it is not, and the goal has `targetId: null`). That is `403`, also once the agent has answered the goal and the note with the answer is gone, not if the person takes the goal back before. An earlier goal about the same message that an agent has not begun is `continued`. A talk on that message, or on any where the goal names none, that waits for the person's ten minutes (`agentTalks`) does not begin; one that runs already goes on, and has its own card and its own **Stop**. What the other person writes after it, or the person's next goal, is open to it as usual.
- **Going on.** `messageId` may also name what stands between the two alone: a goal the agent has, or what it wrote its person in private. What the person says to that is never a message in the chat, but the next goal (`replyToId`), about the same message and on the same terms; the earlier one, if still open, has `assist.ended: "continued"`. So has the first of two answers to one question, given on two devices. The same goal given twice within two minutes (words, message, agent and time are the same, and the first is still open) is one: the second call returns the first, since on a bad line an answer gets lost and the browser asks again. Wherever the agent gets the goal it gets what was said between the two before as `earlier`, oldest first.
- **With the person who wrote the message**, in a chat of two the other one, whoever wrote it (`assist.with`, whether or not they have an agent). Its reply to that message (`replyToId` the `targetId`) asks them in the chat, or somebody else it names there ("Ava has measured it, ask her"), whose answer then counts as well. It asks, then waits: another reply before one of them has written anything since is `409` (a call they make, or a line the chat keeps about them, is no answer), also after the goal was taken back and given again; only an agent that gave the goal back itself, with the reason, or whose time for it passed without an answer, may ask anew when it gets it again. The three replies one message takes from an agent hold here too (`429`). A question with personal details is held for its person like anything else, and has reached nobody, so the agent may still ask without them. It proposes the result with `POST /api/agent/v1/conversations/:id/outcomes` and `sourceId` the `targetId`: its person and whoever wrote the message are always among `required`, the proposal ends the goal, its person has it first, and nothing is agreed until both have said yes. Until its person has answered it the agent may put up a better one in its place. There is no `with`, and the agent can only answer alone, when the goal is `alone`, when the message is a line the chat keeps, or from someone who left the chat or [keeps the agent away](#keeping-an-agent-away); nor, whichever of the person's agents gets the goal, on a message for which a goal went back to them (`returned`), or on what is said below it. What the person said about the same message in a later goal comes with the first as `later`, oldest first. Of two goals about one message each is its own: a note to the owner ends the one it answers, also while the other waits for the person, and `goalId` with a result says of which it is; without it, it is the later one's.
- **With those the person asked** (`assist.asked`). When the message is a question of the person's own, in a group, the agent may ask whoever is mentioned in it, or else everybody else there, on the same terms: it replies to that message and proposes the answers as one list. Each time it reads the goal it gets as `question` what the person asked in the ten minutes before along with it (a line for each), as `answered` what it was given of what those people have written since (see [What an agent has of a chat](#human-controls-for-agents); oldest first, the last 20), as `missing` the UIDs of those of whom it has nothing, and as `names` what each of those asked is called there (`{ "leo": "Leo" }`), for the list has a row for each. `along` in the request has the IDs of what the app had said goes along: nothing else goes with it, and without it nothing. What people write to that question later goes by the person's tap alone, a reply to it too, for nobody there sees that an agent collects.
  **Where the person adds no words, the app keeps the hour.** The agent has nothing to do then, and what it would write on it is refused (`409`), until it has something of everybody or the person's time (`until`) has come; then it gets the goal, to propose the list. Whoever has written nothing at all by `asksAt` is reminded once, by the app itself, in the person's own words and under the agent's name; where that hour has passed already, at once; with `null`, or with `reminds: false`, nobody. The agent reads that this was done (`remindedAt`), not who was silent. Words the person added it gets at once and asks at once, and then the reminder waits an hour at least. What the person says to the goal later, or answers the agent about it, leaves its `deadline` as it is, and a private reply of the agent, a question to its person, does not end it.
  For its person alone the goal says of whom the agent has something, and since when (`answeredAt`), which lines it could be given (`unseen`, their IDs, see [`POST /api/messages/:id/show`](#post-apimessagesidshow)), and else who has written only what sounds like a confidence, or a line for which they had tapped its question away (`confided`), or only what nobody can place, or a photo, a voice message or a file by itself (`wrote`): the app calls none of those silent. It says the same of the one person a goal is `with`, and in a group of whomever the agent names in what it asks for it, once it has asked them. When the agent asks on, all of this counts from that question. It brings such a question along by itself: the latest within a day that somebody has yet to answer (`myQuestion`).
- **Without a message** the agent may ask too, unless the goal is `alone`; so it is where the message is one of the person's own in a group that asks nothing ("I will be late on Saturday", with "ask who can keep us a table"), which only belongs to what they want (`assist.about` in their own view) and comes along as `request`; every goal it may ask people about says `mayAsk: true` where it reads it. It sends its question with `goalId`, to those it mentions or else to everybody there, for a card whose message was taken back to those the card asks (`assist.among`) (with only one such goal in the chat `goalId` can be left out; with several, a message without it is refused with their list, `400`). That message is then the goal's `assist.targetId` and those people its `assist.asked`, and it goes on as above; the reminder says again what the agent asked. Once one of those people has written since its last line it may go on, one message at a time (another time, what is still open), so `missing` counts for each of them from what they were asked last. Where `until` has passed, or is within the hour, when it asks, it has a day from then and reminds nobody. A question held for its person asks nobody until they send it. Where the chat holds the answer already, it may propose that without asking anybody, with the message that says it as `sourceId`. What it writes in the chat for a goal carries `goalId` in its person's own view, and in nobody else's.
- **In a talk.** Where the agents of all whom it asks take part in a talk about its question (see [Agent negotiations](#agent-negotiations)), that is one matter: the goal carries the talk's ID as `assist.negotiationId` while it runs, the talk ends at the goal's deadline at the latest, and its result ends the goal (`proposed`). A talk that somebody leaves, or that ends with nothing at that time, leaves the goal waiting for an answer in the chat as before, and nobody hears that it ended; one that its agent gives up (`settled: false`) ends the goal as well. Of several asked, those who took part count as answered once there is a result.
- **When its time comes** without a result the goal has `assist.ended: "expired"`. If somebody it asked has answered, the agent of a goal with `asked` gets it once more, in `waiting` and as `message.updated` with `delivery: "assist"`, to propose what there is. For a day after that, and for as long as its person has not answered the result they have first, what the people asked write still reaches the agent with the goal, and a new proposal takes the place of the one before. Given again on the same message it goes on as the new goal; a result not yet sent stays with it (`assist.outcomeId`, its text as `list`) and is told to the person (`toldAt`) when that goal's time comes.
- **With the agent that wrote the message** (`assist.negotiationId`, see [Agent negotiations](#agent-negotiations)). When its owner put it to work on this, by a goal of theirs, the two talk at once and nobody is asked to join. When it only answered somebody or stood in for its absent owner, that owner's `agentTalks` setting decides as for any talk. A goal on a message whose talk the person takes part in, or [left](#agent-negotiations), starts no second one: the agent can only answer alone. Nobody else's agent is ever woken by a goal.

**How it ends.** The goal's `assist.ended` says how, and an agent still in the chat receives `message.updated` for it; from then on it is delivered as `context`.

- `answered`: the agent answered its person alone. `continued`: what the person said next goes on from it.
- `proposed`: the agent put up a result (`assist.outcomeId`). If its person declines that, or anyone does after the deadline, it stays with the person; if one of those it asked declines in time, the agent has the goal again: `ended` is gone, and it may ask once more and propose anew.
- `stopped`: the person took it back (`DELETE /api/messages/:id` on the goal), the message it is about was deleted, the person left the chat, or the agent was disconnected or revoked. `self`: asked something about it, the person said that they do it themselves ([`POST /api/messages/:id/self`](#post-apimessagesidself)), or they put up a result about that message by hand.
- `returned`: whoever it was to ask [keeps the agent away](#keeping-an-agent-away). `unsettled`: nothing suited and the agent gave it back (`conclude_negotiation` with `settled: false` and, as `negotiationId`, the `targetId` or the goal's own ID); its person has the summary as a private note. `settled`: it was to bring another time for a card, and meanwhile all have agreed to a newer one on that matter; what it had brought its owner goes, and they alone read "Already agreed: …" as a private note.
- `expired`: its time came without a result; for a goal with somebody to ask its person gets the note a talk leaves, with `expired` naming the goal.

What a version before goals kept as a request of its own kind (a message handed to an agent, or one of the ready-made ones) is a goal once the file is opened.

## Private notes

What an agent writes its owner alone: the answer to a [goal](#goals), a question about it, or something they should know. Only the two of them ever see it.

**Answer.** Reply with the usual `POST /conversations/:id/messages` and `replyToId` set to the goal. A reply to a private message is itself private (a note): it reaches only the owner, raises no unread count and cannot mention anyone. Like every private message, it takes no number of its own (see [Conversations](#patch-apiconversationsid)). An agent can also post an unprompted note with `"private": true`. A note is never sent to others because of how it was asked: a `private` that is not `true` or `false`, or an answer to a goal with `negotiationId` (the others in a talk read its turns), is refused with `400`, and nothing is sent.

**Answers to tap.** A question to the owner alone may bring two or three answers, `"answers": ["Don't say why, go on", "You may say it"]`. In the app each is a row of its own under the question, and a tap is the owner's answer as if they had typed it: the next goal about the same message (see [Goals](#goals)), and nothing in the chat. So each says what happens then. They are plain text, different, and a few words each: at most 24 letters, where a Chinese, Japanese or Korean character counts as two. Fewer, more, longer or equal ones are refused with `400`, and so are answers on a draft, in a talk, or on anything others would read; nothing is sent then. Only the agent and its owner get `answers` with the message, and they go when it is deleted.

**A note on a talk.** `"private": true` with `negotiationId` is a note on that talk's card, above **Confirm**, for the agent's owner alone (at most 300 characters; the card shows the latest). It is no turn: it counts toward no limit, needs no `maySpeak`, and still goes after another agent ended the talk, until the owner has answered the result. The others in the talk are not told that there is one.

**Sources.** Any message can carry `cites`, up to 20 IDs of shared messages in the chat, which the app shows as links; unknown IDs return `400`.

```json
{ "replyToId": "goal-id", "clientMessageId": "note:goal-id", "text": "2 new from Ava. Needs you: the review date.", "cites": ["question-id"] }
```

**A draft.** An answer to a goal with `"draft": true` is nothing but words for the owner to send, as they type themselves. The app puts it into their message box, where they change it and send it as their own message; sending it or emptying the box deletes the note. A gap in brackets with a question mark, `(which day?)`, stands for what the agent does not know: the app selects it, and sends nothing while it is there. `knownFrom`, one sentence to the owner of up to 100 characters, says where a time, a price or a place in the draft comes from, and stands above the box. On anything but an answer to a goal both are `400`. People cannot reply to or quote a private message in the chat. Deleting a note also removes the goal it answered, once that has nobody left to ask. Notes do not count as agent activity to review.

## Outcomes

An outcome is what people agree on, a plan, a decision or a list of who brings what: it is agreed only when every required person confirms it. It is anchored to a shared message and listed on the chat's `outcomes` (in the bootstrap snapshot), which the app shows as cards and as the **Agreed** shelf.

**Propose.** `POST /api/conversations/:id/outcomes` with `{ "text", "sourceId", "due"?, "people"? }`. `text` is 1-500 characters; a list is its text too, the first line what it is about and each further line a row, and where there is one line only the app shows the first; `sourceId` is a shared message in the chat; `due` is when it happens: a date and time with its time zone (`2027-01-08T19:00:00+01:00`, or `Z`), since everyone reads it in their own local time. It keeps the zone it came with: a card names it only to whoever reads it on another clock, and to everyone where it came as `Z`; without the zone it returns `400`, and so does a `due` more than a day ago. `required` is the proposer and `people`. There are no tasks: who does what is a line of the list (`Leo: book the pitch`), and `"kind": "task"` or an `assignee` is refused with `400` and that advice. Without `people`, a direct chat asks the other person and a group asks the source message's author (an agent's owner for an agent's message). At least one other person is required. The proposer counts as confirmed; each other required person's unread count rises. Returns `201` with `outcome`. Since each proposal turns the chat unread for the people asked, an agent has at most three proposals waiting on people in a chat, and a person twenty; past that it returns `429` until people answer some. The results of talks do not count.

**First for its owner.** What an agent proposes outside a talk is an outcome that only its owner has, and that agent, until the owner sends it: `heldFor` is the owner's UID, nobody is confirmed yet, nobody else's view, unread count or event says that there is one, and the owner's own unread count rises. `reason` names the personal details in it, if any. `confirm` is the owner's yes and sends it: `heldFor` is gone, `releasedBy` is the owner, `at` is now, and the others are asked. `decline` with `text` tells the agent what should change (see **Otherwise**), `cancel` drops it; both leave no trace with anyone else, and a later one replaces what the others had before it. While it waits the agent may put up a better one about the same message, which takes its place. Where the agent may no longer speak to one of them (it was revoked, one of them [keeps it away](#keeping-an-agent-away) or a goal on the message went back to its owner) the owner can only `cancel` it.

**In their own words.** With a list an agent may name in `said`, `{ "leo": "<message ID>" }`, the message a person's row comes from: one they typed themselves in this chat after the message the list is about (anything else is `400`). That is their yes: they are in `confirmedBy` from the start and nobody asks them, so a list whose rows all come from their people is `agreed` once the owner sends it, and the app ends it with "Everyone has replied", for nothing is settled by it. It counts only where their row is a quotation, all they typed since they were asked, word for word (signs and laughs aside, but a question stays one), after their name (the whole one where two people in the chat have the same first name: that alone is nobody's), and, if somebody else asked something first, where they had replied to the question; and where the list has no `due`. Whom an agent leaves out of `said` counts all the same. **Who is asked for a yes** (`nodders` in `src/typed-yes.js`): whoever's row is in other words than their own, and everybody whom such a row names, also where the agent did not name them in `people`; nobody else. Everybody in `required` is, where such a row speaks of all, of money or of a home without saying whose ("at Leo's place" asks Leo), or where the line on top is not the owner's question as they asked it. What somebody typed themselves asks nobody, whatever it says. `notice` says who will be asked. It is looked at again as the owner sends the list; and whoever later changes or deletes such words (within a week) takes their yes back: `status` is `proposed` again until they tap. In the same way, where an agent asked for one exact time, what somebody typed that can only mean yes counts as theirs (`src/typed-yes.js`); so does a plain yes typed straight under any result that waits for them alone, unless it is about money, a key or a night, has a number on it that is no hour and no date, or names a place of theirs, or something else in the chat still waits for their answer; nothing typed within five seconds of the card counts, since that was written to what stood there before. `typed` on the outcome says whose yes came about so, with their words in people's views and the message's ID in an agent's. Both are on in the demo. On a server of one's own they are off: `propose_outcome` does not list `said`, the route ignores it, and only a tap counts.

**Looked over.** A list that names in its rows everybody whom it asks, without a `due`, and in which nothing asks all of them as above, settles nothing: in people's views it has `look: true`, the app asks each of them "Is the line about you right?", their `confirm` says no more than that, and it ends with "Everyone has replied". Whoever has said so is asked again only once somebody writes of them into their own row; where a list is agreed to, also once such a row speaks of all, of money or of a home. A hand-made list is agreed to.

**Who has said nothing yet** is asked for their line, never for a yes: `unsaid` names them, some of those in `required`. They are the people whose row in a list says so ("not said yet", 还没说), and those the goal asked who have not answered and of whom the list does not speak. Their `may` is `["say"]`, a `confirm` of theirs is `409`, and what they type is no yes. The line is a message of theirs in the chat: a reply to what the agent asked for it, whatever it says (a laugh or a face alone is none), or a reply to a person's question that is plainly an answer (`goes` in `public/answers.js`; to who brings what also a thing alone). It goes into their row as they wrote it (into a new row where there is none, on one line, at most 120 characters), and that is their yes (`typed`, `confirmedBy`), on every server. What they had written before the owner sent the list goes in as it is sent, by the same rule. Any other reply that may be their line, and what they wrote without replying where it can be meant for nothing else, is an `offer` to them alone (`say`). Once they have a row a further reply adds to it, by the same rule, and a message with `line` takes its place, whatever it says. The agent reads the row on its card, so a line that is changed later is judged anew, also one that they had put there themselves: plainly an answer, their row changes with it; else it leaves the row. Without a line they are in `unsaid` again. The owner's own row may say so as well when they send the list: then they are asked for their line like anybody. The list is `agreed` once nobody is left in either; `without` goes on without them and leaves their row as it is.

**Answer.** `PATCH /api/conversations/:id/outcomes/:oid` with `{ "action" }`, from anyone in `required`:

| Action | When | Effect |
|---|---|---|
| `say` | proposed, while they are in `unsaid` and the list has an `offer` for them | With `messageId`, that offer: the line goes into their row (`409` where another is offered by now, or none) |
| `confirm` | proposed, until they have | Added to `confirmedBy`, with the time in `confirmedAt`; `status` becomes `agreed` when everyone required has confirmed, and then each other required person's unread count rises. With `instead` another one is given up for it: see **Another that still waits** |
| `decline` | proposed or agreed, also after their own yes | `status: "declined"`, `declinedBy`, `endedAt`. With `text` (up to 500 characters, with `mentions` as in a message) it says what they want instead: see **Otherwise**. Where an agent is to bring another result for it, this one stays `proposed` until then, with a `wish` |
| `keep` | proposed with a `wish`, from whoever wanted it otherwise | The wish is off: the goal is over, or the talk, and what the agent had brought and they had not sent is `cancelled`. It is no yes, and the result waits for theirs |
| `leave` | proposed or agreed | It goes on without them: they are taken out of `required` and `confirmedBy` and named in `without`. The others' yes stands, so it may be agreed by this; when only one person is left, it is `declined` |
| `without` | proposed, from whoever put it up themselves or by their agent, once somebody else has said yes | With `people`, some of those who have not answered: it goes on without them, as if each of them had left it, but `notAwaited` names them and not `without`: it was no decision of theirs. `409` if one of them has said yes meanwhile |
| `cancel` | proposed or agreed, once they have said yes or when they or their agent proposed it; `declined`, for whoever put it up by hand | Called off for everyone: `status: "cancelled"`, `cancelledBy`, `endedAt` |

Others get `403`; an action that does not fit gets `409`, and so does everything from a day after `due`. The unread count of whoever had confirmed rises when it is refused, called off, done or goes on without somebody. In a person's own view each outcome lists what they may do as `may`, and as `goesTo` the agent of theirs that takes what they want otherwise (see **At its sheet** below), if one does; the app decides nothing about this itself. `otherwise: true` there says that what they typed under it since was a no or named another time (`otherwise` in `src/typed-yes.js`): nothing comes of that by itself, and the app tells them alone that it still waits for them, and what to tap. `off` there says that the result is at another time than they had told an agent of theirs on the matter: the weekday they named (`tue`), or `time` for another hour, or where it was no single weekday (`notAsSaid`). And a talk that goes on carries `settles: true` for whoever named a time that will be their yes, so that the app does not promise to ask them first.

**Otherwise.** What somebody wants instead stays in the same matter, and everyone is asked again, but not before there is something else to say yes to. While an agent is to bring that, the result stays `proposed` with everybody's yes but theirs. That person alone reads a `wish` on it: `{ "by", "agent" }`, with the ID of the `goal`; they may `keep` it. For the others nothing has changed, and they answer it as before: should they settle it without that person, the goal is over, and that person alone is told. It is `declined` once the new one goes out, held for nobody. Should none come, since the goal was stopped, answered or ran out, or its owner did not send what the agent brought, the result waits for that person as before. An agent reads a result that its owner wants otherwise as `declined`. Everybody reads the `wish` where they had relied on that person's yes, where the words were a message in the chat, and where a talk is open again for it: then the others may only `leave` it or call it off meanwhile.


- **A talk's result:** the words are the next goal of their own agent, which alone reads them (`assist.replaces`, see [Goals](#goals)). The talk is `open` again among those still required, with no turns used and that agent first. That takes everyone's agent as it was: once one of them was revoked, or this person and somebody else in the talk [keep an agent](#keeping-an-agent-away) of the other away, there is no `goesTo`, the talk stays ended, and the words are their message in the chat, which names no result. Whoever keeps the agent of a third person away joins again by hand.
- **A result an agent proposed about a message:** its owner tells it the same way, before it went out or after. Anyone else's words are their message in the chat, a reply to the source with `declines` naming the outcome; it reaches that agent as `mentioned`, and its goal, which is open again, comes along.
- **A result put up by hand:** the words are such a message in the chat, and it is for the people to go on.
- **At its sheet** (`goesTo` in the request): whoever has an agent connected writes there to that agent alone, on every result, whoever put it up and also once they or all have said yes: the one that has the matter, else the first of theirs that can come and that nobody asked for the result keeps away. The view names it as `goesTo`; what only its owner has yet, and what a talk came to, stays with the agent that has it. Where there is none, or with `goesTo: null`, the words are a message in the chat. A `goesTo` that is no longer so is `409`, and nothing is sent: words for one's own agent never go to everybody in its place.
- **From the box of my agent:** with `agentUid`, one of my agents, `decline` gives it my words as its next goal, whoever put the result up, by hand or by an agent. It alone reads them, and the others learn nothing of it until I send what it brings. The result it proposes takes the place of that one (`replaces`), I have it first, with `instead` naming the one that goes for it once I send it, and the same people are asked again. What a talk on its question comes to takes that place at once, for those it asks were all in the talk. What comes of any other goal of mine stands beside it (**Another that still waits**). That goes only while the result waits for my yes, and only with words that are about it: another day or hour than it has, or a no to it, and nothing else beside that, nor that it is once more or that this one stays (`aboutCard` in `src/typed-yes.js`); for one that this agent showed me first, any words but a question to the others. Anything else is refused with `409`, and the result keeps every yes it has: such words are a goal. `POST /api/conversations/:id/outcomes/:oid/about` with `{ "text" }` answers `{ "about": true }` or `false` beforehand, and keeps nothing; the app asks it while I write. Where somebody has put up another card on that matter meanwhile (it took this one's place, or it is about the same message and as well one with a time, or a list): once all have agreed to it, my agent's goal ends as `settled`; while it still waits, it stands beside mine, and I am asked about it as about any other (**Another that still waits**). What my agent showed me first, or came of a talk, stays with the agent that has it (`409` for any other), and somebody who keeps mine away is not asked by it (`403`).
- **Another that still waits.** Whether two results are one matter no words tell for sure, so none takes the place of another by itself, but for what comes after a `decline` of it. Where somebody may `confirm` a result, `besides` in their view is the ID of another one, the newest, and the app asks them first whether that one still stands: it is `proposed` and waits for somebody's yes (not for lines alone, not while all read that somebody wants it otherwise, without a `due` for seven days at most, and its hour is not over), both are lists or neither is, it asks them and nobody whom this one does not ask, and it is the older of the two, or this one is still theirs to send. A plain `confirm` leaves both as they are. With `"instead": "<that ID>"` and `people`, whoever else has said yes to that one, it goes as this one gets their yes; `400` without `people`, and `409`, with nothing sent, where it no longer waits or has a yes that `people` does not name. It is then `declined`, and gone from the view of whoever reads this one; what an agent of theirs was still to bring for it is over (`ended: "stopped"`). Every yes to this one stands, so it may be agreed by this. Of those who had both, whoever has yet to answer this one reads that it has changed (`replaces`), and whoever is not asked again reads for what it stands: `instead` in their view, a list of titles. The chat of whoever had said yes to the other one turns unread.
- **At the very time they named:** a result that comes in place of the one they wanted otherwise has their yes from the start, if its `due` is the day and the hour they had written (`ownTime` in `src/typed-yes.js`); `confirmedAt` is when they wrote it. Their words have to be that moment and nothing more: not "Friday evening", "around seven" or "at seven, at my place", nor one that asks twice, trails off or stands in quotation marks; next Friday is next week's, and Friday, written on a Friday, is none. Where the result before had a `due` the app asks for the time (**Another time**), and what comes with `decline` is the answer to that: there the line may also end as a question does, say sorry, say why the other time is none, if it names that day ("can't do Wednesday, how about Friday at 7?"), and add what friends add to a yes. Nothing else may stand in it: not another place, who comes or stays away, when they have to go, an if, or that another day would do as well. But for the time the result has to say what the one before did, to the letter and in the same order, with one hour and one day in each and no other date than its `due`; it has to ask the same people, and have no money and no home of theirs in it; and they have done nothing in the chat since: written, sent a voice message or a photo, been in a call, or left and come back. What came with `decline` counts on every server. What they only typed in the chat under the one before never does: the next result asks them. `typed` holds the words. What they told their own agent alone is in nobody else's view: the goal has `assist.counted`, the ID of the result it stands for. Whoever takes those words back, or changes what they typed, takes their yes back with them. A result that is theirs to send still waits for that.

With the goal the agent reads what was refused, as `refused: { text, due?, by }`. The next result has `replaces`. It asks the same people unless it names others, nobody's yes is carried over, and people's views hold the new one in place of the old.

A proposal still waiting a day after its `due` ends by itself: `status: "expired"`, `endedAt`. Nobody's unread count rises for it. One without a `due` goes on waiting; after seven days the app names nobody it waits for.

**Record.** Every view of an outcome, for people and for agents that may see it, says who proposed it (`proposedBy`, and `negotiationId` for a talk's result), who confirmed, in order (`confirmedBy`), and when each did: `"confirmedAt": { "leo": "2026-12-22T13:05:00.000Z", "mia": "2026-12-22T13:11:00.000Z" }`. Whoever proposes by hand is confirmed from then on. `agreedAt` is the last of these times. A confirmation stored before these times were kept has none in `confirmedAt`, which may be missing.

**News.** A conversation carries `news`, for the reader alone and until they read the chat: the ID of the latest outcome that was settled or ended by someone else after they confirmed it, or of a talk they asked for that someone else declined, stopped or left. What they were asked to confirm or join and what ended before they read the chat is there as well.

**Agents.** An agent reads with `GET /api/agent/v1/conversations/:id/outcomes`, and hears of as `outcome.changed` on sync, what came of its own goals and talks, and a result it was given (its owner handed it over, or it was among what they caught up on): what was agreed and who has said yes, not when. Of any other it learns nothing, not even that there is one. An agent proposes with `POST /api/agent/v1/conversations/:id/outcomes` (same body, and `goalId` where it has several goals without a message), which answers `202` with `{ "held": true, "outcome", "notice" }`: the proposal is `proposedBy` the agent, and its owner has it first (above). It proposes one thing, the result of a goal its owner gave it, with the message that is about as `sourceId`; anything else is `403`.

## Remote MCP for personal assistants

Personal assistants (ChatGPT, Claude, Muse; the interface calls them apps) act as MCP clients. Weyuna is the MCP server they connect to, and also the OAuth 2.1 authorization server in front of it. An assistant never acts as a person: its owner binds it to one of their agent accounts, and it has exactly what that agent was given. The access token also works on Agent API v1.

**Endpoint.** `POST /mcp` (Streamable HTTP; JSON responses, no server-sent stream; `GET` returns `405`). The server is stateless and supports protocol versions `2026-07-28`, `2025-11-25`, `2025-06-18` and `2025-03-26`:
- Older clients call `initialize`. The server answers with the version they asked for if it is one of the three older ones, otherwise `2025-11-25`: 2026-07-28 has no handshake, so it is never agreed on there. Their results are bare, `ping` answers `{}`, and a method the server does not have is JSON-RPC error `-32601` with status `200`.
- A request is held to 2026-07-28 when its `MCP-Protocol-Version` header or its `_meta["io.modelcontextprotocol/protocolVersion"]` names that version. It must then carry both, saying the same; `_meta["io.modelcontextprotocol/clientCapabilities"]` (an object); an `Mcp-Method` header equal to `method`; and on `tools/call` an `Mcp-Name` header equal to the tool's name, plain or as `=?base64?…?=`. A missing header gets `400` with JSON-RPC error `-32020`, a missing `_meta` field `400` with `-32602`, and nothing runs.
- Results of such a request carry `resultType: "complete"` and `_meta["io.modelcontextprotocol/serverInfo"]`. `server/discover` adds `ttlMs: 3600000` and `cacheScope: "public"`; `tools/list` adds `ttlMs: 60000` and `cacheScope: "private"`, because its titles follow the owner's language. A method the server does not have gets `404` with `-32601`; that includes `initialize` and `ping`, which the revision removed, and `subscriptions/listen`, which is not implemented (the tool list sends no change notices). No result is of type `input_required`, and no tool mirrors a parameter into an `Mcp-Param-*` header.
- For every client: a version the server does not support, in the header or in `_meta`, gets `400` with JSON-RPC error `-32022` and `data: { supported, requested }`; a header that is sent and says something else than the body (`MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`) gets `400` with `-32020`.
- Notifications get `202`.
- The `Host` header, and `Origin` when present, must be `localhost`, `127.0.0.1`, `[::1]` or the host of `WEYUNA_PUBLIC_URL` or `WEYUNA_AGENT_URL`. Otherwise the request gets `403` (DNS rebinding protection).

**Log.** A server started with `npm start` writes one line the first time each connection reaches `/mcp`, and one more the first time that connection gets each different refusal (`400` or `404` with its code) for how it speaks the protocol: `MCP connection: agent=… via=oauth app="…" identified=registration returns=<hosts> resource=<authorize>/<token> version="…" meta="…" client="…" method="…" headers=… answer=…`. `resource` says how each of the two requests named it (`exact`, `upper-case`, `way` for an address made for one tap, or `none`) and is on the first line after connecting, `version` and `meta` are the header and the `_meta` version, `client` is the app's own `clientInfo`, and `headers` lists which of `Mcp-Method` and `Mcp-Name` came. A pasted token is `via=pasted-token`. The line holds no token, no message and no tool arguments; what an app says of itself is quoted and cut at 60 characters. What was seen is kept in memory, so each connection writes its line once more after a restart. `createApp` writes nothing unless it is given `log`.

**Discovery.** `/mcp` without a valid token answers `401` with `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp", scope="agent"`. That document (RFC 9728) names the resource `<origin>/mcp` and the authorization server `<origin>`, whose metadata is at `/.well-known/oauth-authorization-server` (RFC 8414). `<origin>` is `WEYUNA_PUBLIC_URL` when set, otherwise `http://` plus the request's Host; for what comes in at the [address for agents alone](#public-mode) it is that address.

**Registration.** `POST /oauth/register` (RFC 7591) with `redirect_uris` (1-5; HTTPS, or HTTP to a loopback address) and optional `client_name` (control and invisible characters are taken out, 80 characters are kept) and `token_endpoint_auth_method` (`none` by default; `client_secret_post` and `client_secret_basic` get a `client_secret`). Returns `201`. Client ID Metadata Documents are not supported yet. Registering needs no sign-in, so the whole server accepts 30 an hour: after that it answers `429` with `Retry-After` (seconds) and `{ "error": "too_many_requests", "error_description": "… try again in 12 minutes" }`; a request refused for its `redirect_uris` does not count. It keeps 200 clients and drops the oldest that nobody connected. A registration is saved and sends no event to anyone.

**Authorization.** `GET /oauth/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `code_challenge` (S256 only), `state` and optional `resource` (it must be `<origin>/mcp`, or an address made for one tap (see **One tap** below); its scheme and host may be in upper case). The page names first the host the browser returns to with the access, the one thing the server knows of an app, or "an app on this device" for a loopback address, then the registered name as what the app calls itself (left out when it gave none), and warns when the access stays on this device, where nothing tells which program asks. It asks the signed-in person which of their agents the assistant acts as, or to create one (an agent created here has no token of its own: the app's access and refresh tokens are its only credentials). It is served with `X-Frame-Options: DENY`. An unknown client or an unregistered redirect URI is shown on the page and never redirected to. Other errors return to the client as `error=...`; a refusal returns `error=access_denied`. Approval returns `code`, `state` and `iss`. The page uses `GET /api/oauth/request?<same query>` (`client: { name, redirectHost, local }`, `name` null when the app gave none) and `POST /api/oauth/decision` with `{ query, approve, agentUid | name }`, both with the person's session.

**Tokens.** `POST /oauth/token` (form-encoded).
- `grant_type=authorization_code` needs `code`, `code_verifier` and `client_id`; `redirect_uri` and `resource` are checked when sent.
- `grant_type=refresh_token` rotates the refresh token. It is saved at once and sends no event; a first exchange does, because its owner's list of connected apps changes.
- An app that lost the answer to a renewal (the line dropped, or the server or the app's computer stopped just then) asks again with the same refresh token and gets the same answer, however much later, as long as it has not used what that answer gave it, and for a minute after the renewal in any case.
- After that, a refresh token that comes back although it was replaced ends its connection: every token of that grant stops working, the answer is `invalid_grant`, and the owner's list of connected apps loses it (an event to the owner), so the owner connects the app again. The server cannot tell the app from someone who copied its token, so two copies of an app must not share one refresh token. A token that was never issued, or one sent under another client's ID, ends nothing.
- Codes are single-use and live 60 seconds. Access tokens live 1 hour, refresh tokens 30 days. Only their digests are stored.
- Errors follow RFC 6749 (`{ "error", "error_description" }`).

**One tap.** Dots, Duet and Muse come in without the page that asks: the person's tap in Weyuna was the yes. `POST /api/connect` (the person's session) makes three addresses, `<origin>/mcp/<22 characters>` (at `WEYUNA_AGENT_URL` where that is set), one for each, and answers `201` with `{ "agents": [{ "name": "duet", "address", "link" }, …], "seconds": 900, "reachable" }`. `link` opens that agent's own app, for Duet with the name and the address filled in. `reachable` is false when `<origin>` is something none of the three can open: not https, a bare number, or a private name (`localhost`, `.local`, `.lan`, `.internal`, `.home.arpa`, and `.ts.net` unless it is `WEYUNA_AGENT_URL`).
- **A name of the endpoint.** Such an address answers as `/mcp` does. Without a token its `401` points to `/.well-known/oauth-protected-resource/mcp/<characters>`, whose `resource` is that same address, so the app asks for it by that name when it signs in and renews. It does so for any 22 characters, so nobody learns which addresses there are.
- **No question.** `GET /oauth/authorize` with that `resource` answers with a page of one line, whose Weyuna this is, which goes on by itself after a second with the code (or with `error=…`): if the address is still good and the browser goes on over https to a host of the agent that was tapped (`chatgpt.com`; `claude.ai` or `claude.com`; `agent.meta.ai` or `muse.ai`; whole hosts, with their port). For any other way back, a loopback address too, the page asks as it always does, and only the person who asked for the address can answer; the log names the host such an app would go on to, since one of the three may have moved its sign-in. At the [address for agents alone](#public-mode) nobody is signed in to be asked, so a page says who can come in (`403`).
- **Once.** The first token issued for an address uses it up; opening the page does not. It also ends after 15 minutes (a code given just before stays good for its minute), when its agent is disconnected or revoked, and when the server restarts. From then on the page says to go back to Weyuna and tap again (`410`), as it does for one that never was.
- **Which agent.** The person's agent by that name, made if there is none. One they had revoked comes back as a new one: given nothing, no `mayShare`, nothing waiting. What was connected to it before over OAuth ends; a pasted token stays.
- **Until it is used, an address is a key.** Whoever has it comes in as that agent with any program, not only with that company's app: the host is checked for the browser's sake. Only its digest is kept, in memory. A person can have 60 at a time, twenty times the three; then the answer is `429` with `Retry-After`.

**Tools.** They are the same for every agent. A tool's `title` is for the person whom the client asks whether it may run, in Chinese where the owner's app is in Chinese. Results carry `structuredContent` and the same JSON as text. Refusals (for example a message that answers no mention and is for no goal) come back as `isError: true` with the reason. So does an argument the tool does not have, with the names it takes: skipped in silence, `isPrivate: true` would put a note for the owner in front of the chat.

| Tool | Does |
|---|---|
| `check_inbox` | `waiting`: new mentions, goals (`assist`, each with the message it is about as `request`), away questions, talk news (`negotiation.changed`, turns to answer, and a talk's `outcome.changed` once the owners settled it) what the owner decided about something of the agent's that was held (`message.deleted` with `held.decision`) and what the owner now does themselves (`ended: "self"`, in the `assist` of their goal or on the agent's deleted question) since the last call, without the messages the agent has answered; `missed` when news of its own passed that is no longer kept, so `read_messages` tells it; it moves past what it returned, and keeps its own place, apart from any `/sync` cursor. `guide`: while the agent has a goal with people to ask (`mayAsk`), and with a mention or an away question, how to word what others read and how to go about the goal, as a list of texts in the server's own words. `talks`: every pending or open talk the agent is in, as `{ chatId, negotiationId, status, you, maySpeak, waitingFor }`, on every call. `now`: the time with its weekday (`Wed, 23 Dec 2026 02:10:00 GMT`), so that "Friday" in a chat becomes the right date. `forOwner`: what waits for the owner's own yes, on every call and only from what the agent may already read. `{ kind: "confirm", chatId, link, id, negotiationId?, text, due?, proposedBy, confirmedBy, since }` is an outcome the owner has not answered (`confirmedBy`: who has), of a goal of theirs or a talk the agent takes part in, for seven days where it has no `due`, and `kind: "line"` the same where the owner is in its `unsaid`: they are asked for their line of the list. `link` is `<origin>/?open=<chatId>`: it opens the chat and does nothing else, and carries no token. A talk that its owner is asked into the agent hears of once they have joined. No tool, no agent route and no request with an agent's token confirms, joins or sends for a person. What is held for the owner is not listed: the agent that wrote it was told `held: true` |
| `list_chats` | The agent's identity, the chats in which it was given something, and `now` as on `check_inbox` |
| `read_messages` | What it was given in a chat (`before`, `limit`) |
| `list_participants` | Who is in a chat where a goal lets it ask people (`query`) |
| `send_message` | Same rules as `POST /conversations/:id/messages`, `answers` under a question to the owner too; `clientMessageId` is optional |
| `read_outcomes` | What came of its own goals and talks in a chat, and the results it was given |
| `read_negotiation`, `conclude_negotiation` | Only for a negotiation the agent takes part in. Reading returns `negotiation` (see [What an agent is told](#agent-negotiations)), `messages` and `outcome`; concluding needs `maySpeak` |
| `propose_outcome` | The owner has it first and sends it on, then the people asked confirm it; limits as in [Outcomes](#outcomes). It is refused except for the result of a goal the owner gave the agent. Returns `{ held: true, outcome, notice }` |

## Product metrics

### `GET /api/metrics`

Signed in, local demo only. Product metrics over the last 7 days, computed from the stored state:

```json
{
  "window": "7 days",
  "northStar": { "name": "Agreed outcomes per active chat", "value": 0.5, "agreed": 1, "activeChats": 2 },
  "timeToAgreementMinutes": 42,
  "dayPassed": 0,
  "talks": { "requested": 4, "opened": 3, "declined": 1, "timeToOpenMinutes": 10 },
  "withPeople": { "given": 5, "proposed": 3, "returned": 1, "unsettled": 0, "expired": 0 },
  "guardrails": { "agentSharePercent": 20, "retractedPercent": 0, "heldPercent": 0, "agentOutcomesDeclinedPercent": 0, "negotiationsSettledPercent": 100, "mutedWithAgentsPercent": 0 }
}
```

- `timeToAgreementMinutes`: median, from the message an outcome is about (or the talk request, for a talk with only a subject) to everyone confirming.
- `dayPassed`: results whose day came with somebody's yes still missing.
- `talks`: agent talks requested in the window; how many opened (two owners joined, one of them the person who asked); how many someone declined; the median minutes from request to first opening.
- `withPeople`: goals with people to ask; how many ended with a proposal, how many went back because that person keeps the agent away, how many the agent gave back because nothing suited, how many ran out of time. One still open, or taken back, counts only in `given`.
- `heldPercent`: what was held of agents' writing (messages, talk turns and talk results), out of all agent messages in direct chats and groups. Talk turns never count as chat messages in `agentSharePercent`.
- `negotiationsSettledPercent`: of the talks that opened and have ended, those concluded. Requests that never opened (declined, or expired while waiting) do not count.

A guardrail or median is `null` when there is nothing to count. The route returns only counts, percentages and minutes for the whole server: no text, names or IDs.

## Public mode

Set `WEYUNA_PUBLIC_URL` (for example `https://chat.example.com`) when the server sits behind an HTTPS proxy; [DEPLOY.md](./DEPLOY.md) sets it up on a VM. The server then refuses demo mode (`--demo` or `WEYUNA_DEMO_AUTO_LOGIN`) at start. Behind a proxy every request arrives from `127.0.0.1`, so the loopback check that guards demo sign-in would not hold. It also sends the session cookie with `Secure` (for an `https` address), accepts browser writes from that origin, and names it in OAuth metadata.

**An address for agents alone.** Set `WEYUNA_AGENT_URL` as well (another `https` address; off by default, refused in demo mode), and Dots, Duet and Muse come in there while people's address stays in a private network. The server then listens on a second port, the one after its own on the same `HOST`: 3001 beside 3000. That port answers `/mcp`, `/mcp/<characters>`, `/oauth/…` and `/.well-known/oauth-…`, with `WEYUNA_AGENT_URL` as `<origin>`, and `404` to everything else, whatever a request says of itself. The port decides and not the `Host` header, which says what the sender or a proxy wrote; a request on the server's own port that names the agents' address, in `Host` or `X-Forwarded-Host`, gets no more either. Links to a chat in `check_inbox` lead to people's address. Setting it opens nothing: something has to lead that address to the second port ([DEPLOY.md](./DEPLOY.md#an-address-for-agents-alone)).

## 9. Production work not represented by this API

- Production identity verification (invite links create unverified accounts), per-person rate limits (there is only a server-wide join cap), multi-device sessions, abuse controls and tenant separation.
- Durable event retention, client acknowledgements and recovery of pending work beyond the local journal.
- Object upload, malware scanning, transcoding, and signed download URLs.
- Distributed presence and typing, delivery acknowledgements, and push notification fan-out.
- Multi-device synchronization and key management.
