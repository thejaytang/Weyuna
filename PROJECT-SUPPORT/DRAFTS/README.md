# Drafts of changes

Each patch is a working draft for one row of [the decisions as they stood](../MILESTONES.md#open-decisions-as-they-stood), made to fit round 379. None of them is in the product yet. [The plan of 23 December 2026](../../docs/PRODUCT_PLAN.md#8-open-decisions) takes them all, with two exceptions: of **Contacts** only the rule of who is listed, and **Push when closed** waits for the owner. They apply together, and the unit tests pass with all of them (425 of 425) and with each one alone, tried in a fresh clone. With the first four applied on round 359 all 183 walk-throughs pass (2,888 checks on 2026-12-23); with **Contacts** and **No channels**, those that touch Contacts or a channel fail only where they expect what these drafts take away.

An independent review on 2026-12-23 found twelve faults in the first four, all mended here: the worst were an agent that still read ended talks after its owner had left the group, a chat that an older version could not open after someone had left, and a ring that a closed device did not show. The tests now fail for each of 22 ways to break the four on purpose; the review's own checks in a browser were run again.

A second review the same day found seven faults in the last four. Mended: two renewals at the same moment still ended a connection, the server stopped when a tab closed after a reset of the demo, a false "lost its connection" while the same app was still connected, an agent's ID in place of its name after leaving a group, numbers after a Chinese name that could be tried one after the other, and words about "your only key" for people whose server keeps the file. Left as it is: a restart within the minute forgets a renewal's answer.

| Patch | What it does | Still to do once approved |
|---|---|---|
| `CALL_OFF.patch` | **Call off** on an agreed result, for anyone who confirmed it | a walk-through |
| `LEAVE_GROUP.patch` | **Leave group** in a group's menu | a walk-through |
| `PLAN_REMINDER_AND_CALENDAR.patch` | A private reminder an hour before an agreed plan, and **Add to calendar**. Two decisions, in separate parts of one patch | a walk-through |
| `PUSH_WHEN_CLOSED.patch` | A device with notifications on is told that something waits while Weyuna is closed | a real browser's push service, an installed iPhone app. Known: a line swiped away comes back with the next one while its chat is unread |
| `CONTACTS.patch` | **Contacts** lists the people I share a chat with; anyone else is found by their whole username. A chat still names people who left it or whose message was forwarded into it | the walk-throughs that expect everyone |
| `NO_CHANNELS.patch` | The kind **Channel** is gone; a saved one becomes a group of its first member, with everyone who was in it. The demo keeps Design Dispatch as a group and loses Weyuna Updates | the walk-throughs that open a channel. Consequence: agents and hand-offs become possible in what was a channel, each let in as in any group |
| `RENEW_AGAIN.patch` | An app that lost the answer to a token renewal asks again within a minute and gets the same answer; a connection that ends says so in **My agents** | a walk-through. Known: the answer is kept in memory only, so a restart within that minute still ends the connection |
| `KEEP_SIGN_IN_FILES.patch` | An installed server keeps its sign-in files from one start to the next, and a browser signed in with one stays signed in | nothing |

Apply one with `git am -3 PROJECT-SUPPORT/DRAFTS/<name>`, in the order of the table; **Leave group** needs **Call off** first, the others stand alone. Delete the patch when its decision is made, either way.
