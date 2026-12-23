# Unfinished work, saved on 23 December 2026

Three pieces were being built when the work stopped for a while. The chat and the page 我 are in since (round 414). What is left is one patch as it stood at 16:00 UTC: not finished, not reviewed, not tested. It is being finished; this folder goes when it is in.

Apply it on its base in a worktree of its own (`git worktree add ../piece <base>`, `git apply --index <patch>`), finish it, then merge.

| Patch | Base | What it is | Where it stopped |
|---|---|---|---|
| `friends.patch` | `66183f5` | The demo's people as friends, with their photographs ([SCENES.md](../BOARD/SCENES.md)) | People and chats are in `src/demo.js`; the store's `madeUp` and the old step "play Sora too" were next, then the four scenes and the page's checks |
