# Plan: store photos and files as files, not inside messages

Built in rounds 192-194 with the recommended answers to section 11; the optional agent fetch route was not built. Where
the code is more precise than the plan: a waiting upload sent by someone else, or in another chat, answers 400; the 11th
waiting upload answers 429; there is no route to drop a waiting upload: it is removed after an hour, and a restart drops
it, since waiting uploads are kept in memory. Lines cited are at 808a307. Why: PROJECT_STATE row 147 found that the
first thing to break is a photo stored inside its message (50 photos make one event cost each member 17 MB).

## 1. Today

- **Created** only by people, in the browser. `handleAttachment` (public/app.js 2597-2620) refuses files over 3 MB and types
  outside `image|audio|video|application/*`, then reads the file with `FileReader.readAsDataURL`. A voice note
  (`stopRecording`, 2646-2660) becomes a data URL named `.webm` the same way, with no size check, only a five-minute cap (2641).
  One attachment per message from the UI; the API takes up to five.
- **Validated** in `sendMessage` (src/store.js 594-631): at most 5; a name of 1-255 characters; a `url` that starts with
  `data:image|audio|video|application/`; a declared `size` of at most 3,500,000. The server trusts the declared `size` and
  `type`: a 4.4 MB data URL declared as `size: 1` is accepted, and so are `type: "text/html"` on an image, SVG and
  `application/xhtml+xml` data URLs (checked by a probe). The real ceiling is the 5 MB JSON body (`readJson`, server.js 44).
  docs/API.md 113 says "3.5 MB encoded input"; that is not what the code checks.
- **Stored** inside the message as `{ id, name, type, size, kind: 'upload', url: 'data:...' }` in the one state file, which
  `persist` rewrites whole on every change (src/store.js 558-566).
- **Sent** to people inside every snapshot: `snapshot` (535-555) and `humanMessage` (521) keep `url`, and every event sends
  each person a full snapshot (server.js 108-114). `/api/bootstrap` carries every photo as well. A forward copies the data URL
  under a new attachment ID (store.js 805-808), so the bytes are duplicated. A deletion empties `attachments` (754).
- **Rendered** by `attachmentMarkup` (public/app.js 662-686). It draws only `/assets/` URLs or data URLs of PNG, JPEG, WebP
  and GIF images, audio, video and `application/*`. Images become `<img>`, audio `<audio controls>`, video and
  `application/*` a download link; an SVG data URL draws nothing. It shows in the message bubble (1056-1058), the composer
  preview (1304-1315), the list and notification preview text ("Photo", "Voice message" or the name, 458-466) and Shared
  media in the details panel (1336-1363). Avatars are initials only; there are no other uploaded images. The only seeded
  attachment is `/assets/onboarding-preview.svg` (store.js 188-196), a public asset (a download link in the bubble).
- **Agents** never send attachments: `agentSend`, private notes, held messages, expiry notes and reminders all create
  messages without any. Agents see only `{ id, name, type, size }` and `content.type: "media"` (`messageView`,
  src/agents.js 168-172); no route serves the bytes to them (docs/API.md 329). `releaseHeld` copies text only (1118-1135).

## 2. Proposed storage

A `files/` folder beside the state file (`<WEYUNA_DATA_DIR>/files/`, mode 0700, files 0600 like `persist`); a store without
`dataFile` (tests, walk-throughs) keeps the bytes in memory behind the same three calls, `put`, `get` and `remove`, in a new
src/files.js. Each file is named by its attachment's `id`, a server-made `randomUUID()` checked against `/^[0-9a-f-]{36}$/`
before it touches a path: never the user's file name or a path from a request. A forward copies the bytes under the copy's
new ID, so a file belongs to exactly one message (no reference counts). The message keeps `{ id, name, type, size, stored:
true }`, with `size` measured and `type` decided by the server (section 3); clients get
`url: /api/messages/<messageId>/files/<id>`, computed in `humanMessage` and never stored.

## 3. Routes

- **Upload:** `POST /api/conversations/:id/files`. The body is the raw bytes (no JSON, no base64, so no 33% overhead), the
  file's type goes in `content-type` and its name in `x-file-name` (percent-encoded; stored as display text only, with
  control characters removed). It needs a signed-in member of that chat. It returns `201 { id, name, type, size }` and records
  a pending upload owned by the uploader. Then `sendMessage` takes `attachments: [{ id }]`, accepted only from the person who
  uploaded it, in that chat, once. A pending upload not sent within an hour is removed, and a person has at most 10 pending.
  `readBody` returns a string today, so a `readBytes` variant is needed.
- **Limits and types:** 413 over the size limit (open question 1), 400 for an empty body. The server decides the type from
  the first bytes, not the header: PNG, JPEG, GIF and WebP images; WebM, Ogg, MP4/M4A and MP3 audio; MP4 and WebM video;
  PDF. Anything else, SVG and HTML included, is kept as `application/octet-stream` and offered only as a download.
- **Fetch:** `GET /api/messages/:messageId/files/:fileId`, under `/api` because the session cookie has `Path=/api`
  (server.js 411); the browser sends it with `<img>` and `<audio>` requests. Anything the caller may not read answers 404,
  never 403, so the answer reveals nothing. Headers: `content-type` from the allowlist; `x-content-type-options: nosniff`;
  `content-security-policy: default-src 'none'; sandbox`, so nothing in a file runs as a page even if opened;
  `content-disposition: inline` for images, audio and video, `attachment` for the rest, with `filename*=UTF-8''<encoded>`;
  `cache-control: private, no-cache` with `etag: "<fileId>"`, so every use asks again and access is checked again (a 304
  has no body; browsers normally reuse an image already in the page, so a redraw does not refetch it).
- **Ranges:** `accept-ranges: bytes`; one `Range: bytes=a-b` answers `206` with `content-range` (Safari needs it for media).
- **Agents, only if the owner says yes (question 3):** `GET /api/agent/v1/conversations/:id/messages/:mid/files/:fid`.

## 4. Access rule

One method, `Store.fileFor(messageId, fileId)` for the signed-in person, used by the fetch route. It calls `getMessage`, which
already combines the member check (`getConversation`), the `privateTo` check and `mayRead` (`takesPart` on current parties),
then requires the message not deleted and the file listed in that message's `attachments`, so a file asked for through a
message it does not belong to is a 404. For agents: `(accessible(c, a) || party(n, a)) && agentSees(s, c, m, a)`, as for
history and `read_negotiation`. Case by case:
- **Chat members only:** anyone else gets 404, including someone signed in who shares only other chats.
- **`privateTo` notes and held messages:** only their owner. None carries a file today; if agents ever attach files,
  `releaseHeld` must copy them (bytes under a new ID) and keep its talk check.
- **Talk turns:** only the owners of the talk's current `parties` and their agents. None carries a file today.
- **Someone who declined, stopped or was left out at the end:** no longer in `parties`, so 404 at once, also for files
  fetched before; a copy their browser holds is revalidated on next use and refused.
- **Deleted message:** 404, and the file is removed (section 7).
- **Forwarded copy:** readable by those who can read the copy, in its chat. Forwarding needs read access to the original
  (`forwardMessage` uses `getMessage`) and refuses turns; deleting the original leaves the copy.
- **Someone who left the chat:** there is no way to leave today (`memberIds` only grows); the rule reads current
  membership, so leaving, once built, ends access at once.

## 5. Service worker and offline

public/sw.js caches the app shell (line 4) and any same-origin GET whose path ends in `.html`, `.js`, `.css`, `.svg`,
`.png` or `.webmanifest` (line 5), network first (17-27). `/api` answers are skipped only because their paths have no such
ending: a file URL ending in `.png` would sit in Cache Storage and be served offline after access ended. So file URLs carry
no extension, and `isShell` returns false for any path under `/api/` as well. Nothing private is cached for offline use;
offline a photo is unavailable, as the message list already is (the client keeps no copy of the snapshot).

## 6. Migration of saved data URLs

On load, in `init` after `upgrade` (store.js 446), each attachment whose `url` starts with `data:` is converted: decode the
base64, write `files/<id>.tmp` and rename it to `files/<id>` (atomic); once all are written, drop `url`, set `stored: true`,
the measured `size` and the sniffed `type`, and `persist` once. Idempotent: an attachment already `stored` is skipped, and
rewriting an ID writes the same bytes. Safe to interrupt: before the persist the state still has its data URLs and the next
start redoes the work; after it, all is done. `/assets/` URLs (the seed) are left alone. Startup then removes any `files/*`
or `*.tmp` that no message lists.

Test (tests/upgrade.test.js): none of agent h's four fixtures has a data URL (only the seeded `/assets/` SVG), so add
`state-with-data-urls.json`, written by tests/fixtures/generate.mjs (a new `files` mode) with the last version before this
change: a photo, a voice note, a forwarded copy of the photo and a deleted message. Assert: no `data:` left and a smaller
state file; each file's bytes equal the decoded data URL; the copy has its own file and the deleted message none; a second
load changes neither state nor files; a load interrupted before the persist (a throwing `persist`) completes on the next
one; the fetch route serves Mia 200 and Noah 404.

## 7. Deletion

Removed: a message's files when it is deleted or retracted (after the commit, ignoring a missing file); a pending upload
after an hour; the whole `files/` folder on demo reset; unreferenced files at startup. Kept on purpose: files that someone
can no longer read while others still can (a talk they left, a chat they leave later); a forwarded copy after its original
is deleted; a held message's files until the owner sends or discards it.

## 8. What it does not solve

Events still send each person a full snapshot of text, reactions and outcomes, the open chat is still drawn whole and the
state file still rewritten on every save, only far smaller (row 147, items 2 to 5). Separate changes, as are thumbnails.

## 9. Tests and walk-throughs

- tests/files.test.js: upload, send and fetch by a member (bytes, headers, a 206 for a range); 401 with no session, 403
  with an agent token on `/api`, 404 for Noah from another chat; another chat's file by its ID, and a real file ID through a
  message it does not belong to, both 404; path tricks in IDs (`../weyuna-state.json`, `%2e%2e%2f`, an absolute path, a NUL)
  404, and in names (`../../x`, CR/LF, quotes) kept as display text with well-formed headers; oversized uploads 413; HTML
  declared as PNG, SVG and `application/javascript` served only as downloads; my pending upload sent by someone else 400;
  the 11th pending upload refused; a file on a hidden turn (state injected): parties 200, Ava 404, 404 after the party
  stops; a `privateTo` note's file only for its owner; a deleted message's file 404 and gone from disk; a forwarded copy
  that survives deletion of the original.
- tests/abuse.test.js: the file fetch added to `personAttempts` and `agentAttempts`. Walk-through `me-files.mjs` (desktop
  and iPhone 13, English and Chinese): send a photo with `setInputFiles` and see it in the bubble and in Shared media; a
  voice note loads its duration through range requests; Noah's `fetch` gets 404; `caches` holds no `/api` entry; the event
  after a photo carries no `data:`. Re-run the shared ones that send or show attachments: m1, ma-message, ma-sendslot,
  md-signin, mi-details, and ma-forward.

## 10. Size of the work

About 290 lines of product code: src/files.js, new (store, sniff, about 80); src/store.js (`fileFor`, `sendMessage`,
forward, delete, reset, migration, about 90); server.js (upload, fetch with ranges, `readBytes`, about 60); public/app.js
(upload on pick, object-URL preview, render by `url`, about 40); public/sw.js (1); docs/API.md (15). Tests and the fixture
add about 300. Commits, in order; 1 and 2 can ship on their own:
1. The service-worker guard: one line and a test, safe today.
2. Server-side storage, the fetch route and the migration. `sendMessage` still accepts a data URL but stores it as a file at
   once, and the client only learns to draw `/api/...` URLs (`attachmentMarkup`, Shared media). This alone takes photos out
   of the state file and out of every event, the breakpoint in row 147, without changing how clients send.
3. The upload route, with the client sending raw bytes (larger files, no base64).
4. Optional: the agent fetch route.

## 11. Open questions for the owner

1. **Size limit per file?** Recommend 10 MB: a phone photo is often 3-6 MB. Today 3 MB in the app, about 3.7 MB at the server.
2. **Migrate old data URLs at once on start, or lazily?** Recommend at once: one pass, simple to test, the file shrinks now.
3. **Should agents read file bytes?** Recommend not in the first build; they keep `{ id, name, type, size }`; add it later.
4. **Which types show inline?** Recommend images, audio and video; the rest download-only; SVG and HTML never inline.
5. **Cache policy?** Recommend `private, no-cache` with an ETag: access checked on every use; a `max-age` outlives access.
6. **Forward by copying bytes or sharing them?** Recommend copying: no reference counts, and deletion is per message.
7. **A per-person storage quota?** Recommend none at first beyond the cap on pending uploads; measure first.
