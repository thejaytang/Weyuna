# Drafts of changes

Each patch is a working draft for one row of [the decisions as they stood](../MILESTONES.md#open-decisions-as-they-stood), made to fit round 379. None of them is in the product yet. [The plan of 23 December 2026](../../docs/PRODUCT_PLAN.md#8-open-decisions) takes them all, except that **Push when closed** waits for the owner. On that round they applied together, the unit tests passed with all of them and with each one alone, and with the first four on round 359 all 183 walk-throughs passed. The code has changed since: they stop at conflicts, to be solved as each goes in. **Call off** is in, as a part of what anyone can do about a result.

An independent review on 2026-12-23 found twelve faults in the first four, all mended here: the worst were an agent that still read ended talks after its owner had left the group, a chat that an older version could not open after someone had left, and a ring that a closed device did not show. The tests now fail for each of 22 ways to break the four on purpose; the review's own checks in a browser were run again.

A second review the same day found seven faults in the last four. Mended: two renewals at the same moment still ended a connection, the server stopped when a tab closed after a reset of the demo, a false "lost its connection" while the same app was still connected, an agent's ID in place of its name after leaving a group, numbers after a Chinese name that could be tried one after the other, and words about "your only key" for people whose server keeps the file.

| Patch | What it does | Still to do once approved |
|---|---|---|
| `PLAN_REMINDER_AND_CALENDAR.patch` | A private reminder an hour before an agreed plan, and **Add to calendar**. Two decisions, in separate parts of one patch | a walk-through |
| `PUSH_WHEN_CLOSED.patch` | A device with notifications on is told that something waits while Weyuna is closed | a real browser's push service, an installed iPhone app. Known: a line swiped away comes back with the next one while its chat is unread |
| `BOX_LIGHTER.patch` | The box for my agent a little lighter: no heading, @dots in the field, one grey row, and under each button what it does (放进输入框，你来发 / 会说是 AI 帮你问的). Drawn and built by design on 24 December 2026, read by an independent reviewer: in about 2,100 random steps no word typed for an agent reached a chat. Readers (language models, ten per picture) could say where the draft lands and who sends it, ten of ten; with today's box none of ten | the owner's word, since the box is a screen of the board they chose; then product's sentence for a group, which the patch does not have yet: the grey row goes on saying whom the agent asks (只有 dots 看得到。它去问大家，定下来之前先问你。; with a message brought along 它去问阿乐; where nobody is asked 只有 dots 看得到。 alone); a full play |
| `PRESS_UNDER_THE_FINGER.patch` | 可以 on a card that a friend's line pushes up under my finger within a moment no longer counts as my yes. One line, by the reviewer on 24 December 2026 | a full play first: it tightens a rule tuned in round 385 and could make walks fail at random |

Apply one with `git am -3 PROJECT-SUPPORT/DRAFTS/<name>`. Delete the patch when its decision is made, either way.

The two of 24 December 2026 are plain diffs made on round 481: `git apply PROJECT-SUPPORT/DRAFTS/<name>`.
