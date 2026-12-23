# Drafts waiting for a decision

Each patch is a working draft of an open row in section 8 of [the product plan](../../docs/PRODUCT_PLAN.md), made to fit round 343. None of them is in the product. The four apply together, and the unit tests pass with all of them (360 of 360).

| Patch | What it does | Still to do once approved |
|---|---|---|
| `CALL_OFF.patch` | **Call off** on an agreed result, for anyone who confirmed it | a walk-through; the MCP texts |
| `LEAVE_GROUP.patch` | **Leave group** in a group's menu | API docs; a walk-through; the same for channels, if they stay |
| `PLAN_REMINDER_AND_CALENDAR.patch` | A private reminder an hour before an agreed plan, and **Add to calendar**. Two decisions, in separate parts of one patch | API docs; a walk-through |
| `PUSH_WHEN_CLOSED.patch` | A device with notifications on is told that something waits while Weyuna is closed | a real browser's push service, an installed iPhone app; API docs |

Apply one with `git am -3 PROJECT-SUPPORT/DRAFTS/<name>`. Delete the patch when its decision is made, either way.
