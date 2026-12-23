# Drafts waiting for a decision

Each patch is a working draft of an open row in section 8 of [the product plan](../../docs/PRODUCT_PLAN.md), made to fit round 352. None of them is in the product. They apply together, and the unit tests pass with all of them (366 of 366).

An independent review on 2026-12-23 found twelve faults in the first four, all mended here: the worst were an agent that still read ended talks after its owner had left the group, a chat that an older version could not open after someone had left, and a ring that a closed device did not show. The tests now fail for each of 22 ways to break the four on purpose; the review's own checks in a browser were run again.

| Patch | What it does | Still to do once approved |
|---|---|---|
| `CALL_OFF.patch` | **Call off** on an agreed result, for anyone who confirmed it | a walk-through; the MCP texts |
| `LEAVE_GROUP.patch` | **Leave group** in a group's menu | API docs; a walk-through; the same for channels, if they stay |
| `PLAN_REMINDER_AND_CALENDAR.patch` | A private reminder an hour before an agreed plan, and **Add to calendar**. Two decisions, in separate parts of one patch | API docs; a walk-through |
| `PUSH_WHEN_CLOSED.patch` | A device with notifications on is told that something waits while Weyuna is closed | a real browser's push service, an installed iPhone app; API docs. Known: a line swiped away comes back with the next one while its chat is unread |
| `CONTACTS.patch` | **Contacts** lists the people I share a chat with; anyone else is found by their whole username. A chat still names people who left it or whose message was forwarded into it | an independent review; API docs; the walk-throughs that expect everyone |

Apply one with `git am -3 PROJECT-SUPPORT/DRAFTS/<name>`, in the order of the table; **Leave group** needs **Call off** first, the others stand alone. Delete the patch when its decision is made, either way.
