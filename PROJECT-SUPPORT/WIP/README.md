# Unfinished work, saved on 23 December 2026

The week's allowance ended at 16:00 UTC while five pieces were being built. Each patch is one piece as it stood: not finished, not reviewed, not tested. This folder goes when they are in.

Apply one on its base in a worktree of its own (`git worktree add ../piece <base>`, `git apply --index <patch>`), finish it, then merge.

| Patch | Base | What it is | Where it stopped |
|---|---|---|---|
| `chat.patch` | `d9f990f` | The chat as on the [picture](../BOARD/README.md): head, faces on both sides, bubbles, AI · muse, times, the sign's tap | Drawing is rewritten; the dialogs' handlers, words and styles were next. Then the tick with 看过, the card, the small tab for what is new |
| `me.patch` | `66183f5` | The page 我 and the settings by direction | The page itself matches the picture. The pages behind its rows stay hidden: an id selector outranks the rule that hides them |
| `friends.patch` | `66183f5` | The demo's people as friends, with their photographs ([SCENES.md](../BOARD/SCENES.md)) | People and chats are in `src/demo.js`; the store's `madeUp` and the old step "play Sora too" were next, then the four scenes and the page's checks |
| `let-out.patch` | `84f553d` | 这里的 Agent: one row for each agent, and whoever let one in can take it out | In the middle. Then: a goal without a message may ask people, the card's data in eight states, the goal carried on the message |
| `connect.patch` | `e331b2b` | One tap connects Dots, Duet or Muse ([CONNECT.md](../CONNECT.md), words in [docs/CONNECT.md](../../docs/CONNECT.md)) | The server's part has begun, no tests yet. Then the sheet, a door for agents only, the stand-in for the owner's page |

Testing had found four ways in which words typed for one's own agent end up in the chat, and had not written them down yet: look for them first when it goes on (typing while the box turns, another chat opened meanwhile).
