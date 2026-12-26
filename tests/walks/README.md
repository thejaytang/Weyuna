# Walks

A walk is one errand of one person, played in a real browser on a server of its own: open the chat, wake my agent, read
what came back, say yes. It fails only on what a person would notice, and says it in their words. `npm test` does not run
them; they need a browser and take some seconds each.

    npm run walks                      all of them, each in the setting it is at home in
    npm run walks -- 3 10              by number
    npm run walks -- 10 --en           in English (or --zh), --phone or --computer
    npm run walks -- 10 --steps        taps and seconds for every step
    npm run walks -- 10 --pictures DIR a picture after every step, and one of the moment it went wrong

Nearly all are at home on a phone. A computer has another box, other buttons and a keyboard, so before an update play at
least 1, 9, 19, 25 and 30 there as well (`npm run walks -- 1 9 19 25 30 --en --computer`, a minute and a half). All of them take
about eight minutes in one setting.

Playwright is not a dependency of Weyuna. The runner takes it from this project if it is there, otherwise from the
global folder (`npm install -g playwright`, then `npx playwright install chromium`). `WALKS_TREE=/another/checkout` plays
them against the code of another checkout.

## What is where

- `NN-what-it-is-about.mjs`: one walk. `n`, `title`, `home` (language and device), `evening` (who has which agent, what was
  said before it begins, `typed: true` if a yes that somebody types counts; or `nobody: true` for a server that nobody is on
  yet, with `wifi: true` one that phones on the same Wi-Fi can open, `web: true` one with addresses that agents can reach,
  `demo: true` for the demo) and `run`. `only: 'phone'` or `'computer'` for what the other does not have. With `clock: 15` it begins at three in
  the afternoon, and `later(minutes)` moves the server's clock and every screen's. With `days: [1, 4]` as well it is played twice, on the next Monday
  and on the next Thursday.
- `words.mjs`: every word a walk taps or looks for, once, Chinese and English. A word that changes in the app changes here.
- `walk.mjs`: the one helper. The person at the screen is `me`; friends act through the server like someone at their own
  phone; agents are scripts that speak MCP and do what the walk says, with no more freedom than one that was just connected.
  At a computer `me` types with keys, to where the cursor stands, and sends with Enter; on a phone the finger is on the box.
  `server.stop()` is the power cut, `server.start()` the computer coming back. The microphone is a beep every second.
  `visitor({ time, wide })` opens the page that the owner shares (`PROJECT-SUPPORT/PAGE`, built from this checkout; run `npm install`
  there once) on any day at any hour, on one phone or with both side by side: `mia` and `ava` are the two phones, `quick(8)` lets eight
  seconds pass at once, `soon` waits as long as a person would. That page is Chinese, so such a walk has `speaks: 'zh'`.

## Rules for a new walk

1. Find things by their role and their words, as a person or a screen reader does. No class, no id.
2. Do things in the order a person would, and wait as they would: nobody presses what came up only just now.
3. Fail on what a person would notice, and say who saw what: "Ava has the result before I sent it".
4. Whoever must not learn something is checked in both ways: what their app would show now, and everything that was ever
   sent to it (`friend.comesAcross`).
5. One browser at a time.
6. A walk that notices nothing is worth nothing: break the app on purpose in a copy, in one line that could happen, and play
   the walk against it with `WALKS_TREE`. If it still says ok, it is not looking.

The four friends are Mia (the one at the screen), Leo, Sora and Ava, in Chinese 米粒、阿乐、苏苏、小雅. They plan a stall.
