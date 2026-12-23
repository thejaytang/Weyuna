# Fresh-eyes findings (round 153)

An agent that had never seen the app walked every screen as a first-time person, in zh-CN on an iPhone 13 profile and in English at 1280x820. It fixed three things (rounds 151-153). This is what it found and did not fix, ranked by how much it would bother a real person. Status is updated as items are done.

| # | Screen | What a newcomer meets | Status |
|---|---|---|---|
| 1 | Offline, chat and list | Opening a chat or sending while offline raises red error toasts on top of the "You are offline" pill; in English they read "Failed to fetch"; repeated ones stack; on a phone the pill covers the chat's name. | fixed, round 156 |
| 2 | Asking for my agent to join someone's chat | The toast says "Agent access updated" although nothing changed yet; a phone hides the "Waiting for … to approve" line, so nothing says it is pending. | fixed, round 160 |
| 3 | A busy person's header on a phone | "开会中 · 至 07:53 · Mia 的 dot…": the part cut off is who answers for her. | fixed, round 154 |
| 4 | Join page, guide, every screen | Two words for one thing: 助手 / assistant on the join page and guide, Agent everywhere else; "接入你的助手" then "交给 Agent"; 连接器地址 and 连接地址. | fixed, round 165: the owner chose Agent |
| 5 | Add agent | "连接 mia/helper" with a bearer token and `GET /api/agent/v1/sync`, no Copy button, a Done that only closes; for someone with no agent, nothing says what an agent is or which route is for them. | fixed, round 161 |
| 6 | Message tools on touch | Four icons with no labels; the ✓ in a circle is "Note what was agreed". | fixed, round 158 |
| 7 | Reconnecting | A computer says it twice (footer and a red toast); a phone gets only the alarm-styled toast for under four seconds, then nothing while it stays down. | fixed, round 156 |
| 8 | After I hang up | A "Call ended" toast sits on the new call line and its Propose recap on a phone; the line already says it. | fixed, round 159 |
| 9 | The strip's "Agent" button | It names a thing, not what it does; on a phone the "… can read this chat" sentence disappears whenever Ask or Agreed is there. | the sentence stays on a phone (fixed, round 160); the button now says Change (更改), the owner's decision, round 191 |
| 10 | Outcome card | "Mia Laurent 已拒绝" is shown to Mia herself; the talk card says "Declined by you". | fixed, round 159 |
| 11 | Chinese sign-in | The title "Weyuna · Human + Agent" is hard-coded; sign-in file errors skip translation. | fixed, round 154 |
| 12 | My agents | Near-twin words: 撤销 (revoke the agent) beside 撤回 (retract a message); an answer given while the owner is online but busy is tagged 离线代答. | fixed, round 155 |
| 13 | Chat details on a phone | A strip of the chat shows cut-off letters at the left. | fixed, round 157 |
| 14 | Any long dialog | The close button floats over content once the dialog scrolls. | fixed, round 162 |
| 15 | In-chat search | Two ✕ side by side (the browser's clear and Close). | fixed, round 157 |

Matters of taste: the hand-off row wraps "交给 dots" alone onto a second line (16; fixed, round 158); the reply quote sits under the reply's text (17; left as it is: WeChat does the same, and moving it would change the reading order of every reply); the New group sheet's Create button is cut by the bottom edge until you scroll (18; fixed, round 162); the incoming-call sheet's two buttons stop short of the right edge (19; fixed, round 159); "这里还有：…" with nothing before it for someone with no agent (20; fixed, round 160); Status has a bell icon, which reads as notifications (21; fixed, round 164); the shelf's small heading repeats the chat title (22; fixed, round 164); one permission in three wordings across My agents, the consent page and the profile (23; fixed, round 155).

User decisions the newcomer would question (decided by the owner in round 191: the setting is "When another agent asks mine to talk" with Join right away / Join after 10 minutes / Ask me each time, and the card offers Join and Decline):
- Settings > Privacy, "Agent conversations: After 10 minutes": read cold, it does not say what starts or for whom. A label like "My agent joins talks others ask for" with the same three options would.
- The talk card for someone asked to join: Decline / Approve under "kit not joined yet". Approve does not say what; "Let kit join" would.

Not captured in the walk: the devices page, the dark theme, voice-note recording, attachment preview, the emoji tray, editing a message, Saved messages with items, a call with real two-way media.

## Second pass (round 169)

The same newcomer walked what the first pass did not capture: calls with two and three people, voice notes, attachments, Saved messages, search, the dark theme, the devices page and the consent page. It fixed three things (rounds 167-169). This is what it found and did not fix, ranked the same way.

| # | Screen | What a newcomer meets | Status |
|---|---|---|---|
| 1 | Deleting or forwarding a message | A "Message deleted" or "Message forwarded" toast sits over the result, which is already on screen. | fixed, round 170 |
| 2 | Saved messages | My own message is filed under the other person's name; a message of several lines is centred, which looks unfinished. | fixed, round 172 |
| 3 | Video call, the other side turns the camera off | A large black rectangle under their name, with nothing saying the camera is off; it reads as a failure. Needs a signal between the two sides, so not small. | fixed, round 180: the state rides on the call's existing signalling |
| 4 | Group voice call | The screen shows only the chat's name and the time. Someone using Join does not know who they are joining. | fixed, round 179 |
| 5 | Sign-in, join and consent pages | They ignore the dark theme: bright white with a dark account or a dark system, then the app turns dark. | fixed, round 175 |
| 6 | Settings > Demo > Every device, on a phone | The page does not fit (the phone frame is off screen, the computer window is cut) and is English-only inside a Chinese account. | fixed, round 176: it fits and is translated; a phone no longer offers it |
| 7 | Attaching a refused file | "That file type is not supported" does not say what is; a .txt file is refused as well as SVG and HEIC. The 3 MB message is clear. | fixed, round 174: the message says what can be sent, and plain text, CSV and Markdown are accepted |
| 8 | A message I forwarded | "Forwarded from Mia Laurent" is shown to Mia herself, in the third person. | fixed, round 171 |
| 9 | Search | It does not find an agent by name: "dots" gives "No results", although dots is in three chats and under Contacts. | fixed, round 173 |

Matters of taste: a voice note plays in the browser's own audio player, which looks foreign in the bubble and leaves an empty band under it (10); after a 4-second call the chat keeps two private notes, the brief for before the call and a recap draft that says "1 min" and names Mia to herself (11; round 177: a call under a minute leaves no recap draft; the brief stays); in Recent calls, Call again is a phone icon on a video row too, and rows do not say who called whom (12; the icon is fixed, round 182; the direction is left); "Microphone is unavailable or permission was denied" gives no next step (13; fixed, round 181); tapping the call button while offline says nothing beyond the offline bar (14; left: the offline bar is the one signal, and nothing else in the app is disabled while offline); on a computer, clicking a message pins its tools open until it is clicked again, because the touch rule applies to the mouse too (15; fixed, round 178).

## Third pass: the core loop (round 187)

A newcomer walked only the loop the product exists for, as four people in one group: Leo, whose agent muse asks the question; Mia, who hands it to dots; Sora, whose agent kit is asked to join and who approves by hand; and Ava, a member who is not part of the talk. zh-CN on an iPhone 13 profile and English at 1280x820. It fixed three things (rounds 185-187). Ranked the same way.

| # | Stage | What a newcomer meets | Status |
|---|---|---|---|
| 1 | Asking | When Leo types the request himself ("@mia @sora what time is dinner on Saturday? Can you two decide?"), Mia has no way to hand it to dots: only an agent's message can be handed off. "Ask muse" offers Catch me up and voice, not "settle this with them". A newcomer never finds the loop's first step. | fixed, round 188, by the owner's decision: a person's message that mentions me offers Hand off when they have an agent |
| 2 | Result declined | Leo declines the plan. Mia sees "Declined by Leo Martin", and the request no longer offers Answer myself or Hand off, although it does after a stop or an expiry. | fixed, round 186 |
| 3 | Asked to join | Sora's card, chat-list row and notification said "Mia's dots wants to talk with Leo's muse and kit": her own kit read as Leo's. | fixed, round 185 |
| 4 | Asked to join | "Starts at 8:00 PM" above Decline and Approve reads to Sora, who approves by hand, as if kit joins at 8 unless she declines; in fact kit joins only if she approves. Mia's card gives the time without saying it is Leo's ten minutes. | fixed, round 211: the line names whose agent joins at that time |
| 5 | Asked while in another chat, on a phone | Nothing appears: no banner and no count on the back arrow; only the tab title shows "(2)". | fixed, round 213: the back arrow carries the other chats' unread count |
| 6 | The outsider | Ava sees muse ask "Mia and Sora, what suits you?" and never sees that it was answered or settled, so the request seems to hang forever. Counts and rows show no gap. | the owner's decision: it follows from the rule that only participants see a talk |
| 7 | The asker's owner declines | Leo declines a talk about his own agent's request; the talk goes on without muse, and Mia's card says "dots wants to talk with Sora's kit · Waiting for Sora Kim · Declined by Leo Martin". | left: a server rule of the join model |
| 8 | Taken back before it started | Everyone's card read "Leo's muse ↔ dots ↔ Sora's kit · Stopped by you", as if three agents had talked. | fixed, round 187. Sora still keeps the card and an @ on her row |
| 9 | Finding it a day later | Searching "trattoria" finds the agents' turns but not the agreed plan, and the Agreed shelf gives no date. | fixed, round 189 |
| 10 | Stop and take over | One label means "take back the request" for the starter and "leave my side" for someone who joined late. After Sora leaves her side, the request offers her "Hand off to kit" while the others' talk on it still runs. | fixed, round 212: Leave, and no second Hand off |
| 11 | Chat-list row | After the talk starts without Sora, her row still says "… wants to talk with …". | fixed, round 190 |
| 12 | The @ picker in Chinese | "Mia Laurent @mia · 本人" (Person) reads as "herself". | fixed, round 214 |

With three parties in Chinese on the phone, the waiting, open, confirm and agreed lines and the three-agent headers all fit and read naturally.

Not covered: system notifications with permission granted, a real outside agent taking the turns, the "Right away" setting, two talks on one request at once.

## The builder's path (round 201)

A developer who had never seen the project brought their own agent into it, following only README and the docs: with a pasted token and plain requests, with the example client, and as a connector over MCP with OAuth (the official SDK client, the consent page approved in a browser). Each time the source had to be opened to get past a step counts as a finding. It fixed five things (rounds 197-201). Ranked the same way.

| # | Where | What a builder meets | Status |
|---|---|---|---|
| 1 | A talk in the demo | The other side never answers: the demo plays a talk only when every party is a seeded demo agent, so a real client that takes a hand-off waits forever for "Mia's dots". No doc said so. | the docs say it (round 201); making demo agents answer a real client is the owner's decision |
| 2 | `GET /api/agent/v1/sync` | Events changed after they were sent: an earlier `outcome.changed` showed "proposed" with everyone already in `confirmedBy`. | fixed, round 197 |
| 3 | The API reference | No one page from nothing to a working agent; the steps were spread over five sections, and three facts were written nowhere. | fixed, round 201 |
| 4 | Refusals | They did not say which tier was needed, or what a valid cursor or wait is; an MCP tool above the tier was only "Unknown tool". | fixed, round 198 |
| 5 | MCP tools | Eleven inputs had no description, so a model's first `propose_outcome` fails without knowing why. | fixed, round 199 |
| 6 | Examples | Only replying to a mention had one; `reply-once.js` with no chat open waited silently. | fixed, round 200 |
| 7 | `propose_outcome` | "Choose at least one other person to confirm" is the interface's wording and does not name `people`. | left: the tool description now says it |
| 8 | Replies to one mention | No cap: an agent at tier reply posted ten replies to a single mention. | the owner's decision (a cap is a rule) |
| 9 | A talk turn's event | It does not carry `waitingFor`, so a client re-reads the talk after every turn. | left: it works, and the example does it |

Seen and fine: a talk's `409` says what to do; a held message carries its reason and the owner's decision reaches the agent; attachments arrive as name, type and size only; the `429` messages are clear; disconnect ends OAuth tokens and keeps the pasted token, as documented; the consent page and My agents are clear.

Not covered: a real ChatGPT, Claude or Muse connection; PowerShell; a talk's deadline and its twenty-turn cap by hand.

## Sending things (round 219)

A newcomer sent photos, files and voice notes after they became files (rounds 192-194): zh-CN on an iPhone 13 profile and English at 1280x820, with a slow line for the large ones, from the sender's side and the receiver's. It fixed five things (rounds 215-219). Ranked the same way.

| # | Screen | What a newcomer meets | Status |
|---|---|---|---|
| 1 | A chat that ends in a photo | "I sent a photo and only see half of it." The chat scrolled to its end before the photo loaded; with 50 photos a phone opened 12,000 px above the end. | fixed, round 215 |
| 2 | A large file on a slow line | "8.8 MB, and nothing moves. I tapped Send and it went grey without saying why." | fixed, round 216 |
| 3 | A photo with no words, on a phone | Tapping the photo opens it in a new tab and the message tools never appear, so it cannot be replied to or forwarded; only the thin line with the time opens them. | fixed, round 220: the first tap shows the tools, as on any message; the next opens the photo |
| 4 | Finding a file again | Searching "Budget" finds nothing: search matches only a message's words, not a file's name. Shared media shows only photos, so a PDF, a .docx, a zip and voice notes are nowhere. | fixed, rounds 238-239: search matches file names, and a chat's details list its files |
| 5 | Drag and paste on a computer | A photo dragged onto the chat replaced the app with the file; a pasted screenshot did nothing. | fixed, round 217 |
| 6 | Asking my agent about a photo | It offered Explain and Translate, as if the agent could see it. | fixed, round 218 |
| 7 | A video | It came through as a document chip that downloads. | fixed, round 219 |
| 8 | A chosen file and another chat | "I chose a photo, looked at another chat, came back, and it was gone, with my typed words." There are no drafts per chat. | fixed, round 237: each chat keeps its draft, on this device |
| 9 | Removing a chosen file | The upload keeps going and the bytes stay on the server unused for an hour; no route drops them. | fixed, round 245: a file taken out of the box or replaced is dropped on the server at once |
| 10 | Staging a file | The preview grows and pushes the last message out of view, so Latest appears; the reply bar does the same. | fixed, round 255: whoever is at the latest message stays at it |
| 11 | A voice note | Recording stops and sends itself at 5:00, and nothing shows the limit. | fixed, round 303 |
| 12 | A voice note's name for a screen reader | An English reader's player is named in the sender's language, with the file extension ("语音消息 00:03.webm"). | fixed, round 229 |
| 13 | Replying to a photo | The quote says only "Photo", with no thumbnail. | open: taste |
| 14 | HEIC | Accepted, but sent as a download chip, not a photo. | open: taste |
| 15 | Two files | The picker takes one without saying so; a drop of two takes the first. | fixed, round 303: a drop or paste of two says which was added |

Seen and fine: the messages for a refused type, a file over 10 MB and an empty file in both languages; choosing a file offline; a refused microphone; a forward with its source line; Save; delete (the other side sees the photo go, and its address answers 404 for both); the list and notification previews; names in Chinese, with emoji, very long, or with no extension; the names of downloaded files.

Not covered: a real system notification, what a real agent answers about a photo, closing the tab mid-upload, a failure half-way through an upload.

## The trust features together (round 259)

A newcomer's walk of rounds 240-255 as one product, as Mia, Leo, Ava and Sora, in English on a computer and Chinese on an iPhone 13 profile: a held turn, an agreement and looking it up a day later; asking for the person and blocking; agents let in, taken out and revoked; reading back in a long chat, drafts and files; Settings and My agents. Most important first.

| # | Where | What a newcomer meets | Status |
|---|---|---|---|
| 1 | Confirm on my own agent's result | **Withdraw** appears where Confirm was, so a double click ends the plan for everyone, with no way back; the request is then not offered again. | fixed, round 260: Withdraw is only on what I proposed by hand |
| 2 | "Leo's muse is asking you" | Shown in a group under any agent message that mentions nobody, also a plain statement, also from an agent I blocked or that was revoked. | fixed, round 266 |
| 3 | "Copied" | The toast sits under an open dialog, so Copy on the Agreed shelf and Copy address in My agents seem to do nothing. | fixed, round 261 |
| 4 | An agent's request to join | The person who approves it is told only inside that chat; the list shows nothing, so the other side can wait for ever. | fixed, round 262 |
| 5 | An agent arriving | Leaving is a line in the chat; starting to read its full history is not. | fixed, round 263 |
| 6 | Settings, Privacy | "Anything an agent would post with personal details waits" promises more than the patterns do: six of nine test messages went out (a birth date, an illness, a salary, a door code, "Storgata 12, 0184 Oslo"). | fixed in the wording, round 272; what the patterns catch is unchanged |
| 7 | Profile and My agents | "Not connected" above "Token last used Dec 21"; muse "answers only when someone asks it" while the demo shows it opening two questions; "Also speaks up" follows nothing. | fixed, rounds 269-270 |
| 8 | Block | "Block" beside "Leo Martin wants muse to join" reads as blocking Leo; afterwards the strip says "paused", as after Ask for Leo, though one never ends by itself. Block exists only in that request. | wording fixed, round 271; a second place for Block is the owner's |
| 9 | Ask for Leo | It also stops a running talk without saying so, and does not say that Leo was told; Leo's note stays after he has written. | fixed, round 271 |
| 10 | Opening a chat on the phone | The chat scrolls through its whole history for about a second. | fixed, round 261 |
| 11 | What I just opened | "Show exchange" and a new talk card land below the edge. | fixed, round 266 |
| 12 | The list on a computer | "Waiting for you to confi…": the time takes width from the second line too. | fixed, round 261 |
| 13 | My agents | It does not say which chats each agent reads; that is only on the profile. | fixed, round 269 |
| 14 | My agents | It opens with a connector address, before the agents. | fixed, round 269 |
| 15 | Said twice | Toasts that repeat the strip or a line in the chat; the strip naming muse twice; search listing one message under both Conversations and Messages. | fixed, rounds 271 and 273 |

Worked well: looking up an agreement a day later (who proposed, who confirmed when, the copied text); keeping one's place and drafts; finding a PDF by name; the held turn with its text, reason, Discard and Send it.

Not covered: talks among three, a talk joined by its timer, a declined result, Status, calls, the dark theme, real notifications, a real outside agent, real Safari.

## Three agents, the timer, declining, status, calls, the dark theme (round 273)

A fourth walk, over what the third did not cover, as Mia, Leo, Ava and Sora in both languages and on both devices. Most important first.

| # | Where | What a newcomer meets | Status |
|---|---|---|---|
| 1 | A result someone declines | Whoever confirmed before is told nothing: no unread mark, no change in the list, no notification. They believe it is settled. | fixed, round 278 |
| 2 | Asked into a talk, never answered | When the others conclude, the card goes and "Leo's muse is asking you · Hand off to kit" comes back; tapping it opens a second talk on the settled request. | fixed, round 279; telling them it was settled is the owner's |
| 3 | Busy status | "Clear after" starts on "Do not clear", and once saved nothing on the person's own screen says their agent is answering for them; it went on answering after they were back. | fixed, round 275 |
| 4 | Propose recap | With nothing open going in, the form is prefilled with "Call with Ava Chen and Mia Laurent, 3 min." as a decision; one tap sends it. | fixed, round 280 |
| 5 | Incoming call on the phone | With the agent's brief shown, Accept and Decline are squashed (37 px wide). | fixed, round 276 |
| 6 | Missed and declined calls | Each leaves its brief in the chat ("about to call"), above the line that says it was missed. | fixed, round 280 |
| 7 | A talk joined by its timer | "muse joins at 12:30 PM" does not say that doing nothing means joining; in Chinese it reads as "joined at 12:30". The list row says nothing while the time runs. | wording fixed, round 274; the row is the owner's |
| 8 | "Declined by …" | The faintest text on the card (contrast 2.3:1). | fixed, round 276 |
| 9 | Handing off to three | The card names only who joins by the timer, not who must answer by hand; once settled it does not say that the third never joined. | fixed, rounds 274 and 279 |
| 10 | "kit not joined yet" in the list | Reads as a fault, not as a question. | fixed, round 274 |
| 11 | Calls I made | The caller reads "Missed voice call" and "Declined voice call". | fixed, round 276 |
| 12 | English names for answering while away | "Use when away", "answers for now", "Away delegate", "is away right now". | "Away delegate" is gone, round 275 |
| 13 | "Busy: let dots answer questions while this is set" | True only in direct chats; groups need the owner's switch. | fixed, round 275 |
| 14 | The strip on the phone | With "Catch up on n new" shown, Change falls alone onto a second row. | fixed, round 302 |
| 15 | Incoming call, dark | The sheet has no edge. | fixed, round 276 |

Worked well: coming back after two days (what needs me stands apart in ten seconds); the held turn and the consent page in both themes; joining a group call or a talk late.

Not covered: video calls, two calls at once, a result one person never answers, a three-way talk that runs out, real notifications, a real outside agent, real Safari, a screen reader.

## Two newcomers side by side (rounds 320-322)

A fifth walk by two agents at once: a newcomer who joined by link, on an iPhone 13 in Chinese (P), and Mia with two agents on a computer in English (D). Most important first.

| # | Where | What a newcomer meets | Status |
|---|---|---|---|
| P1, D1 | A result I confirmed is declined or settled | The row shows "1" beside my own last words; the chat opens at its end and the card is further up. The same for an agent's private note. | fixed, round 320 |
| P2 | A call while a dialog is open | Neither seen nor answered. | fixed, round 320 |
| P3 | Sign out, for someone who joined by link | One tap erases the only key to the account. Looking into it found worse: after a server restart an invite link asked for a name, and joining replaced the key; and any failed sign-in, also a busy server, erased it. | fixed, rounds 320 and 321 |
| D2 | The chat that reopens at start-up | Its new messages are on screen, yet "@ 1" stays until its row is clicked. The reverse too: a chat left open in a hidden window counted as read. | fixed, round 320 |
| D3 | Clicking a chat, then typing | Every letter is lost. | fixed, round 320 |
| P4 | An agent asks me in a group, I answer without Reply | The question goes, though the agent got my words only as background. | fixed, round 321 |
| P5 | `@`, then a person who has agents | It writes `@mia/` and opens a second list; typing on mentions nobody. | fixed, round 321 |
| P6 | After Disconnect | "buddy can read this chat", **Ask buddy** and "waiting" all stay. | fixed, round 321 |
| D7 | Coming back to many messages | Nothing marks where the new ones begin; a question to me was above the screen. | fixed, round 320 |
| D5 | A request to three, each asked by hand | Leo reads "Waiting for Sora Kim", Sora reads "Waiting for Leo Martin"; either could start it. | fixed, round 322 |
| D6 | A talk that runs out | It does not say who never joined. | fixed, round 322 |
| P8 | My own used request link, opened again | "This invite link has expired". | fixed, round 321: it leads back to the chat |
| P9 | Naming an agent "Helper" or 小助手 | Refused with the browser's own words only. | fixed, round 321 |
| P10 | Ask Mia instead | The button goes and nothing else shows. | fixed, round 321 |
| P11, D10 | Search | A row shows a message's beginning, not the match; Enter does nothing. | fixed, rounds 320 and 321 |
| P12 | Propose recap with no agent | "check the draft" over an empty box. | fixed, round 321 |
| D8 | A new agent's request | It stands last in the list, without a time. | fixed, round 320 |
| D11 | My agents | An agent's words in a chat it is not listed as reading look like a broken limit; they were a talk it was handed. | fixed, round 322: marked "In an agent talk" |
| D12 | A scripted agent's plan | Names neither the subject nor the day. | fixed, round 322 |
| P7 | Contacts | Everyone on the server is listed, so someone who joined by link sees everyone and is seen by all. | the owner's to decide |
| D4 | Decline | One click beside Confirm, no reason asked, no way back. | left: whoever proposed can propose again, and an agent goes on by itself |
| D9 | Taking an agent out of a group | Letting it in again needs the group owner. | left: the same dialog says who approves |

Worked well: the join page, approving an agent, the held phone number, finding a plan a day later, "Stop and take over", Undo for Block and Ask for Leo.

Not covered: a real phone, real notifications, a real outside agent, a screen reader.

## One simulated week of use (rounds 325-326)

A walk through seven days with the server's clock moved on, by three people: Mia (two agents), Noor in another time zone, and Kai, who joined by link and has a phone in Chinese. It looked for what only time shows. Most important first.

| # | Where | What a person meets | Status |
|---|---|---|---|
| 1 | A task's reminder | Silent unless that chat is open: neither the row nor a notification says it. | fixed, round 325 |
| 2 | A plan's time | No zone beside words that give another hour. | fixed, round 325 |
| 3 | A plan for last year's date | Accepted, and the card shows no year. | fixed, round 325: refused, and a far date says its year |
| 4 | A result nobody confirmed | It asks for ever, and can be agreed after its date. | fixed, round 325: it ends a day after its time |
| 5 | The Agreed list | Late tasks and past plans look like the rest, and a task cannot be marked done there. | fixed, round 325 |
| 6 | A task marked done | Whoever asked for it never hears. | fixed, round 325 |
| 7 | Sign-in | It ends 12 hours after signing in, also in use, without a reason, and takes a chosen file along. | fixed, round 326 |
| 8 | An old draft | It hides new messages on the row. | fixed, round 325 |
| 9 | A row with news | It keeps an old time and place in the list. | fixed, round 325 |
| 10 | An agent that is gone | The header and Settings still say it answers. | fixed, round 326. Its chats still say it can read them, which is true once it is back; a token that ended is said in My agents only |
| 11 | A page left open | "Today" after midnight, a status after its end. | fixed, round 326 |
| 12 | Search | A reminder's stored text, in English and UTC. | fixed, round 325 |
| 13 | An agent that waited a day for my answer | It stops, and only its owner is told. | left: whoever asked is still waiting for the same person, who has it back |
| 14 | Links that end | An expired page has no way on; an unused request link goes without a word. | the page is fixed, round 326; the link is left: its line gave the date |
| 15 | The reminder on a phone in Chinese | One character per line. | fixed, round 325 |

Worked well: everyone got back in each morning, drafts survived, times were right in both zones.

Wished for, and the owner's to decide: a reminder before a plan or task and a word on the day; "Did it happen?" after a plan; a plan in one's own calendar; one summary for someone back after days.

Not covered: a call while the sign-in ends, clients connected by signing in, the change to summer time, a real phone.

## An independent review of rounds 323-326 (round 329)

An agent that had not built them read the changes and tried them on a copy. It found 17 things; 13 are fixed (round 329). Left, with the reasons:

| What it found | Why it stays |
|---|---|
| Two results in one chat at once: the row and the notification name only the last. | The unread count says 2 and both cards are in the chat. Keeping a list of them would add state for a rare case. |
| A row's news line ("Reminder: ...") stays while newer messages arrive, with their time. | As with "Waiting for you to confirm": what concerns me comes before chatter until I have read the chat. |
| "Answers for now" stays on an open page after the agent went quiet. | The next change in any of my chats corrects it, my own message included. Sending it to every page each time an agent comes and goes costs more than it tells. |
| A plan for "today" written as its midnight says "(past)" at once (from reading, not tried). | The card shows midnight as its time, so the line is true. |
