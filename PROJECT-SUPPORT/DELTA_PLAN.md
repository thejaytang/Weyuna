# Plan: the server sends each person only what changed

Proposal for the owner to decide. Steps 1 and 2 are built (rounds 243-244). **Round 344 took away most of the reason for 3 to 6:** the stream is
compressed as one, so an event costs about a hundred bytes instead of the whole view. What is left is the server's and the app's time
per event, and the save. Recommended: leave 3 to 6 until a real store reaches about 10,000 messages (20,000 before the measurement of 2026-12-23: with ten people reading, a message then takes 0.7 to 0.9 s). Lines cited are at 99301c9. Why: with photos stored as files (rounds
192-194) and a long chat drawn only where it is near (this wave), what HISTORY.md row 147 leaves is that every event sends
every connected person everything they can see. The measuring scripts are kept outside the repo.

## 1. Today

- **A change** goes through `commit` (src/store.js 685-692): change the state in memory, journal it for agents
  (`recordChange`), save, then `emit`. `persist` (674-683) serialises the whole state, indented, and overwrites the one file.
- **An event** is answered by `createEventStream` (server.js 146-181): for each connected person it builds
  `store.snapshot(uid)`, once however many devices they have (`statePerPerson`, 144), and writes it to each device, whether
  or not the change concerns them. Only `typing` and `call.signal` go to named people (157-161). Opening or closing the app
  is an event too (`presence`, 171 and 179), so a start fetches the snapshot from `/api/bootstrap` (338-340, the same
  function) and receives it again over its own connection; that second copy is all that refreshes a device after a reconnect.
- **A snapshot** (`snapshot`, 651-672) scans every message in the store, works out a typical reply time for each agent the
  person can see by scanning every message again (`typicalReply`, src/agents.js 699-705), and deep-copies the result
  (`clone`) before the stream serialises it. So its cost has a floor set by the store, not by what the person can see.
- **The app** replaces `app.data` with each event's state (public/app.js 1584), indexes every message again (`indexed`,
  265-278) and redraws the list, header, open chat and details (1586-1601). A message that arrives in the chat on screen
  is answered with `read: true` (1610-1617), one more event for everyone: a message k people read on screen is 1 + k
  events. Ten actions fetch `/api/bootstrap` again after their own request (1263, 1537, 1876, 2247, 2655, 3104, 3309,
  3439, 3550, 3702), and a lost connection fetches it only to see whether the answer is 401 (1625).
- **Agents** already get changes, not snapshots: `recordChange` (src/agents.js 187-229) keeps the last 1,024 with who may
  read each, and `delta` (231-264) checks again on delivery. This plan leaves all of it alone.

**Measured** on generated stores of 100 people (half with an agent; the busiest is in the largest chat and half the
groups), with real event streams, one device per person (a second device of the same person adds bytes, not work).
Times are the best of five or seven runs on a shared machine, at e33a5d2; the code measured has not changed since.

| Messages in the store | State file, one save | Busiest person: can see; one event | Median person: one event |
|---|---|---|---|
| 2,000 in 150 chats | 1.6 MB, 23 ms | 1,047 messages in 37 chats; 351 KB, 5 ms | 31 KB |
| 20,000 in 400 chats | 8.3 MB, 86 ms | 9,341 in 89 chats; 2.7 MB, 57 ms | 140 KB |
| 100,000 in 1,000 chats | 38 MB, 469 ms | 29,759 in 195 chats; 8.4 MB, 324 ms | 754 KB |

| One event: server time, bytes sent in all | 5 connected | 20 connected | 100 connected |
|---|---|---|---|
| 2,000 messages | 17 ms, 0.6 MB | 41 ms, 1.1 MB | 109 ms, 3.7 MB |
| 20,000 messages | 110 ms, 4.5 MB | 244 ms, 6.6 MB | 927 ms, 18.7 MB |
| 100,000 messages | 654 ms, 12.7 MB | 1,334 ms, 24.4 MB | 5,490 ms, 89.6 MB |

The event is one message between two people; the five include those two. A read receipt and someone opening or closing the
app measured about the same. A stored change adds its save on top. The server is one thread and answers nobody while it works.

**What breaks first:** the server's time per event. It reaches 0.1 s at 20,000 messages with 5 people connected, or at
2,000 with 100, and a message three people read on screen is four events: about 1 s of server time per message at 20,000
messages with 20 connected, as row 147 found. Second, bytes: the busiest person receives 2.7 MB per event at 20,000
messages, also for changes they cannot see. Third, the save: 86 ms at 20,000 and 469 ms at 100,000 for every change, and
not safe (section 5). Then memory: what devices have not taken yet waits in the server, up to 89.6 MB for each event.

## 2. Proposed protocol, for people only

- **One rule, one set of builders.** Lift the test at src/store.js 655-656 into one function, `visibleTo`, and the row
  builders out of `snapshot` (user, agent, `humanConversation`, `humanMessage`). `snapshot(uid)` stays "the view of
  everything"; a change is "the view of the items one commit touched", made by the same code at the moment it is sent.
- **Who a change concerns.** A new src/changes.js, called from `commit` beside `recordChange`: from the commit's type and
  result it gives the items touched (message, chat, user, agent and call IDs) and the people concerned (table in section 3).
  A type it does not know concerns everyone and tells them to load again, which is today's behaviour.
- **A number per person.** The server keeps, in memory only, a counter for each person and the last 200 changes that
  concerned them, as IDs and never as content. It is not one number for the whole server: that would tell everyone how much
  happens elsewhere, which the agents' cursor (`u<n>`, src/agents.js 238 and 263) does today.
- **Start.** `/api/bootstrap` as now, plus `sync: { n }`; then `GET /api/events?after=<n>`.
- **An event** is `event: change`, `id: <n>`, with whole items as this person sees them now, never patches of fields:
  `{ n, messages, gone, conversations, users, agents, calls, settings, delegate, notify }`, each present only when it has
  something. `gone` lists the IDs of messages the person held and may no longer read. Whole items make applying a change
  "replace by ID"; one made a moment late (`commit` awaits the save before `emit`, so another change can land between) or
  delivered twice still gives the right result.
- **The app** applies it with a pure function, `applyChange(data, change)`, in a new public/sync.js (tested in Node, as
  public/chat-view.js is): replace by ID, drop `gone`, update the message index in place, and redraw the open chat only
  when one of its messages or its row changed.
- **Missing something.** The app expects `n` to be the last one plus 1, ignores one it already has, and treats a gap as a
  resync. On a reconnect the browser itself sends back the last `id` (`Last-Event-ID`). The server answers with one
  `change` holding the present view of everything touched since, or with `event: resync` when it cannot (older than its
  200, the server restarted, another person signed in on this browser); the app then fetches `/api/bootstrap` and opens
  the stream again. A reconnect that missed nothing costs nothing.
- **Own actions.** A POST answers with the caller's `n` after its change, and the app waits until it has applied that number
  instead of fetching `/api/bootstrap` (the ten places in section 1).
- **Values that change with time, not with an event:** an agent's online dot (60 s after it was last seen, `isOnline`,
  544-548), a status past its `until` (`statusOf`, 551-554), a request link that expires. Today any snapshot refreshes
  them. A change carries the time and the app applies the rule.
- **`/api/bootstrap`** stays the one full view, for a start and a resync; section 4 makes it smaller.

**Reuse the agents' journal, or a second mechanism?** Recommended: a second, smaller one (about 90 lines) that shares the
journal's rule and functions (`mayRead`, `takesPart`, `outcomesFor`; checked again on delivery, as `delta` does at 242-243)
but not its storage. Reasons: (1) the journal keeps content, one agent-shaped copy of each message (`messageView`) for all
agents, while a person's view differs per person (unread, read positions, saved, which talks) and must be made on delivery,
so IDs are enough; (2) people need about ten more kinds of change (read positions, reactions, saved, pins, presence,
profile, settings, calls, new chats, agent rows), and read positions alone come once per reader per message: in the journal
they would push agents' events out of its 1,024 places several times sooner, and an agent that checks in rarely would meet
"Cursor expired" (410) much earlier, which changes the agents' API in practice; (3) the journal is saved in the state file
(once full, 0.5 MB of every save, a third of the file at 2,000 messages) and counts for the whole server, while people's
sessions end at every restart (server.js 475-476), so nothing of theirs needs saving and no upgrade test is touched.

## 3. Privacy

What `snapshot` enforces today because it builds each view from scratch: only chats I am a member of, and only their
messages and calls (653-655, 671); a `privateTo` message only for its owner, and not once deleted (655); a talk's turns,
the talk and its result only for people taking part (`mayRead` 656, `takesPart` 647, `outcomesFor` 648); in a chat's row
only my own pin, mute, archive, unread and mentions (642-643) and read positions only where receipts are mutual (645-646);
`savedBy` only me (588); agents only if I own or may meet them, with `connections` and `links` only for the owner and never
a token digest or inbox cursor (658-667); people without `keyHash` (661); no `signature` or `clientMessageId` (587); a
file as a URL whose bytes `fileFor` (628-639) checks on every use. The change protocol keeps each rule by calling the same
functions for a subset of IDs, so a change cannot carry what a snapshot would not. What is new is deciding who is sent
anything at all, and telling someone that something they held is gone:

| What happens | Who is sent something | What |
|---|---|---|
| A shared message is sent, forwarded in, edited, reacted to | each member of the chat | the message; their own row (unread, mentions); the agent's row if an agent sent it |
| A shared message is deleted or retracted | each member | the message as it now is: `deleted`, no text, no attachments; its files already answer 404 |
| A turn in a talk | the owners of the talk's parties as they are now | the turn and their row; nobody else is sent anything |
| A private request, note, held message or reminder | its owner | the message; their row if unread rose |
| A private note is dismissed; a held message is sent or discarded | its owner | `gone` with its ID; a sent one then reaches members as a new message |
| Someone declines or stops their side while the talk goes on, or is left out when it concludes | that person | their row, which no longer lists the talk or its result, and `gone` with the turns they could read until then, their own agent's included |
| | those still in the talk | their row, with the talk as it now is |
| A talk is asked for, joined, concluded, confirmed or expires | the owners of its parties | their row |
| A result is proposed, confirmed, declined, cancelled or done | members; for a talk's result, only the talk's people | their row |
| Someone joins a group by link | the newcomer | `resync`: the chat and all its shared history, as today (after step 5 only the row; messages load on opening) |
| | the other members | their row and the "joined" line |
| I read a chat | me, on every device; members with whom receipts are mutual | my row; their row with my position |
| I pin, mute, archive or save | me | my row, or the message with my `savedBy` |
| Agents let in or out, a request to join answered | members | their row and the agents' rows |
| An agent is added, changed, revoked, connected, or gets a link | its owner; whoever may meet it | the full row; the public row |
| Profile, status, online | everyone (the People page lists everyone today) | the person's row |
| Settings | me; for read receipts, also members of my chats | settings; rows with positions added or removed |
| A call rings, is joined, ends | members of its chat | the call |
| Demo reset; a type the code does not know | everyone | `resync` |

- **Counters.** Unread and mentions exist only in a person's own row and rise only for what that person can see: a turn
  raises nobody's (src/agents.js 463-469), a conclusion only those in the talk (393), a held message only its owner (464).
  A turn or private note takes no message number and does not move the chat's count (196). The new number `n` is per person
  and moves only when that person is sent something, so it says nothing about hidden activity.
- **After the fact.** A message becomes readable later only when someone joins a chat, and unreadable only when someone
  leaves a talk or their private note is dismissed (rows above); nobody can leave a chat today (`memberIds` only grows).
- **What ends.** Today every snapshot carries `updatedAt`, the time of the last change anywhere on the server (660), and
  arrives at the moment of every change, so anyone connected can tell when something happened in chats and talks they are
  not in. With changes, a person not concerned is sent nothing. The app does not read `updatedAt`; drop it.
- **What cannot be undone.** `gone` removes a message from the app's memory and screen when it arrives, or at the resync if
  the device was away; what a screen already showed was shown. The same is true today.
- **Still the owner's to decide,** and unchanged here: whether a group member outside a talk sees that a request was
  settled. Today they are sent nothing about it.

## 4. Loading history

A device does not need every message of every chat: recommended is, at start, the rows, each chat's newest message for the
list, the messages that cards waiting on me point at, and the newest 50 of the chat that opens; then 50 more of a chat when
it is opened or scrolled up. For the busiest person a start falls from 2.7 MB to 0.11 MB at 20,000 messages and from 8.4 MB
to 0.23 MB at 100,000; a page of 50 is about 15 KB. It needs `GET /api/conversations/:id/messages` with `before` (a page;
each page includes the messages it quotes) or `around` (a message with 25 either side), both through `visibleTo`. Effects:
- **Search:** the list filters what the app holds at once and the server's answer replaces it 180 ms later (public/app.js
  3050-3087), so results stay complete; a result the app does not hold opens with `around`. `search` must stop building a
  whole snapshot per query (src/store.js 1517). The bar that filters the open chat has to ask the server too.
- **Saved messages** (`openSaved`, 1981) filters the messages held: it needs `GET /api/saved`.
- **The Agreed shelf** (`openShelf`, 1009) reads results from the chat's row and stays complete; each item jumps to its
  source message.
- **Jumps:** `jumpToMessage` (1334-1341) does nothing when the message is not on the page. It must load `around`, then
  scroll; drawing only what is near needs the same.
- **Others that read all messages:** the bar for held messages (640), my agents' sent messages (2615), shared photos in
  details (1389), "has this request been answered" (1178) and a talk card's exchange (1203). Each gets its few messages at
  start or a small route.
- **Offline:** nothing changes at start; the app keeps nothing offline today and says so (3772-3779). In an open tab older
  pages cannot load while offline. No copy of messages is kept on the device: it would outlive the right to read them, the
  reason round 192 gave for files.

This is the largest change in the app (ten places read all messages), so it comes last, when starts are heavy; steps 1-4
do not need it.

## 5. The state file

`persist` overwrites the file in place, so a reader or a crash during a save finds a cut-off file, which the next start
refuses (src/store.js 474); the measuring script met this by reading during a save. It also chains each save on the last
(`writeQueue`), so after one failed save every later save fails with the first error: changes stay in memory, the sender
gets a 500, and no event goes out (checked with a probe).
- **(a) Keep one whole file, written safely. Recommended now.** Write a temporary file and rename it (as src/files.js
  does); no indentation (at 100,000 messages 27.5 MB and 232 ms to serialise instead of 38 MB and 340 ms); one save at a
  time, changes that arrive meanwhile sharing the next one; a failed save tried again by the next change. About 20 lines.
  The format is the same, so the five fixtures and "a save reloads as it was" (tests/upgrade.test.js 129) pass as they
  are; two new tests (stopped during a save, a failed save). The cost still grows with the store.
- **(b) Append changes. Later, if saves still hurt.** Each commit appends one line with the stored form of the items it
  touched (0.7 KB and 0.1 ms measured, against 38 MB and 469 ms); the whole file is written every N changes and on a clean
  stop; a start reads the file and replays the lines, dropping a cut-off last one. About 120 lines, and it needs every
  change to name what it touched, which step 2 brings. It is a second thing to load for good, so the upgrade tests grow:
  fixtures with a log, with a cut-off last line, with a log older than its file, and the five old files still loading.
- **(c) Split by chat. Not recommended.** A save then costs the chat (1.3 MB for a chat of 5,000 messages) plus the rest,
  so it still grows; one message touches two files, and a crash between them must be repaired on load; old files need a
  one-way move; a backup becomes a folder. About 200 lines and the most upgrade tests of the three.

## 6. Migration and compatibility

- **People's sessions end at every restart** (sessions in memory, a new cookie name each start: server.js 475-476), so no
  tab keeps a working stream across an upgrade, and a reload fetches the current app first from the network (public/sw.js
  17-29). An old app meets a new server only when that fetch fails and the cached copy runs while `/api` answers.
  (Found on the way: a tab left open over a restart stays on "Reconnecting…" and never returns to sign-in: the app checks
  for 401 only on the first error, public/app.js 1624, when the server is still down. Step 1 mends it.)
- **Old app, new server:** for one release a stream opened without `after` still gets `state` events with full snapshots,
  today's code, and `/api/bootstrap` only gains a field. When step 5 changes what bootstrap holds, the old way goes and
  `CACHE` in public/sw.js gets a new name, so the old copy is dropped.
- **New app, old server** (a rollback): bootstrap has no `sync`, so the app opens the stream without `after` and keeps its
  `state` handler for that one release.
- **Agents:** `/api/agent/v1`, `/mcp` and its tools, `agentJournal`, `recordChange`, `delta` and `sync` are not touched,
  and `emit` still fires for every commit (the agents' long poll wakes on it, src/agents.js 288). tests/agents.test.js,
  inbox.test.js, mcp.test.js and talks-mcp.test.js must pass unchanged at every step.
- **Saved data:** steps 1 to 5 keep the state file's format. Docs to update: docs/API.md 19-35 and 271-290,
  docs/PRODUCT_MAP.md 44 and 211-216.

## 7. Steps

Each ships on its own, in this order. "Buys" is for one message between two people with 100 connected, at 20,000 and at
100,000 messages, measured by calling the server's own functions with and without the work the step removes.

| # | Step | Buys | Lines | Tests and walk-throughs |
|---|---|---|---|---|
| 1 | Nothing changes on the wire: serialise a snapshot without deep-copying it first; typical reply times once per event; the 401 check asks a route that carries nothing, on every lost connection; the file written safely (5a) | a third less server time per event from the copy alone (774 to 526 ms; 6.7 to 4.6 s); serialising a save 340 to 232 ms; no cut-off file | 45 | the stream test as it is; the event's bytes equal today's; stopped during a save; a failed save; an open tab returns to sign-in after a restart |
| 2 | Only the people an event concerns get it, still as a snapshot; presence is one person's row for the others (ten lines in the app) and a snapshot only for the device that connected; `updatedAt` goes | 927 ms and 18.7 MB to 74 ms and 4.1 MB; 5.5 s and 89.6 MB to 0.33 s and 10.4 MB (in a group of 8: 0.14 s and 0.7 s) | 100 | new tests/changes.test.js: for every kind of commit and every person, not concerned means their snapshot is unchanged, and the hidden kinds concern exactly the people in section 3; tests/privacy.test.js 118 tightened: an outsider's stream stays silent during a talk; mc-live, md-threeway, mf-decline, mq-taken-back, me-private-talk, mc-calljoin |
| 3 | Change events with a number per person; the app applies them; resync | the same message: 1.3 KB in all, under 2 ms (about 7 KB in a group of 8); the app no longer indexes and redraws for other chats | server 90, app 130 | a replay test: after each of about 40 operations, for each person, applying the change to their copy equals `snapshot`; reconnect with and without a gap; a new walk-through with two browsers, one going offline and back, and no `/api/bootstrap` after the start; the whole suite |
| 4 | No fetch of everything after my own actions | ten actions each stop fetching a start (2.7 MB, 8.4 MB for the busiest person) | 50 | the walk-throughs of those flows: m17-newchat, md-newcomer, m19-delegate, m11-request-link, m-handoff-person, mf-consent, mf-decline, md-threeway |
| 5 | Recent messages at start, older on demand (section 4) | a start: 2.7 to 0.11 MB; 8.4 to 0.23 MB (median person 754 to 38 KB) | server 90, app 220 | the page route against every row of section 3's table; scroll up; jumps from search, Saved, the shelf and a quote (me-search, ml-saved, mf-shelf) |
| 6 | Append changes to the state file (5b), only if saves still hurt | a save: 469 ms and 38 MB to 0.1 ms and 0.7 KB | 120 | the upgrade fixtures of section 5 |

Step 1 needs nothing in the app. Step 2 ships the "who is concerned" logic while people still get whole snapshots, which
forgive a mistake: too wide costs time, too narrow shows as a stale screen. Step 3 then changes only what is carried.

## 8. What it does not solve

- Drawing: the app still redraws a chat that changed; drawing only what is near is separate work (this wave).
- Everything is still held in memory, and many requests still scan every message: `getMessage` (700-705) on each edit,
  reaction and file, `search`, `metrics`, `typicalReply`. That needs messages indexed by ID and by chat.
- A chat's row carries all its talks and results for good (the largest was 13.8 KB) and is sent whole when it changes.
- Everyone still gets every person's profile and presence, and the whole list of people at start (18 KB per 100).
- One process and one thread; notifications while the app is closed; reading or writing while offline; thumbnails.

## 9. Open questions for the owner

1. **Reuse the agents' journal or build the smaller second mechanism?** Recommend the second: the journal would fill with
   read positions and expire agents' cursors sooner, and people's views must be made per person anyway.
2. **How far back may a device catch up without loading again?** Recommend 200 changes per person, in memory: enough for
   a phone asleep for minutes; anything older is one start, which step 5 makes small.
3. **Do steps 1 and 2 now, before deciding the rest?** Recommend yes: about 145 lines, almost none in the app, and one
   event at 100,000 messages with 100 connected goes from 5.5 s to about 0.3 s.
4. **Drop `updatedAt` from what people receive?** Recommend yes: the app does not read it, and it tells everyone when
   anything changed anywhere. docs/API.md 34 lists it.
5. **Keep the old snapshot stream for one release?** Recommend yes: ten lines of today's code protect an old cached app.
6. **Hold only recent messages on the device (step 5)?** Recommend yes, last, once a real person's start passes about
   1 MB (some 3,500 messages they can see): it is the largest change in the app.
7. **Keep messages on the device for offline reading?** Recommend no, as decided for files: a copy outlives access.
8. **The state file?** Recommend (a) now, (b) when a save still passes about 100 ms after (a) (some 30,000 messages),
   never (c). A database built into Node needs Node 22.5 (package.json says 20) and is still marked experimental: not now.
9. **Should everyone keep receiving every person's profile and presence?** Recommend yes for now; limit it to people who
   share a chat when a server holds strangers. After step 3 it is the only change that reaches everyone.
