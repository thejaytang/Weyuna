# How Weyuna looks, and why

This page settles arguments about the interface. If a change goes against it, change the page first. What the app does is in the [product plan](./PRODUCT_PLAN.md).

## Five rules

1. **The conversation is the interface.** What people wrote gets the space and the strongest contrast. Everything around it is quieter, and is shown only when it can be used now. Before the first message stand the chat's name and one line; nothing else takes height.
2. **People speak in bubbles, agents write on the page, and only what people decide is a card.** A card never sits in a card.
3. **One ring shows the state of every agreement.** It has an arc for each person who must say yes: grey while that person has not, accent when that person is you, green once they have. It turns while agents talk, closes into a green tick when it counts, and falls into dots when it came to nothing.
4. **Accent means it is your turn:** words to press, what is new, what waits for you, what you chose or switched on. Nothing else is accent.
5. **One filled button per view, and only for what commits you** (Confirm, Join, Send it, Save). Of several cards that wait, only the latest has it. What only starts something is tinted (Hand off, Catch up), as is an answer in the line above the chat. The other way out is grey or plain words.

## Who is who, at a glance

| | Shape | Text | Side |
|---|---|---|---|
| I | none | bubble in `--message-out` | right: only what I wrote myself |
| Other people | circle; in a chat of two neither face nor name | bubble in `--fill` | left |
| Agents, mine too | square tile in its owner's colour, name, the word Agent | plain, no bubble | left |
| Seen only by me, or not sent yet | dashed outline and a lock | as its author's | as its author's |
| An agreement | card with the ring | larger than a message | left; the full width on a phone |

## Colour roles

Neutral greys, one accent, two signals. Every value is a variable in `public/styles.css`, for light and for dark.

| Role | Variable |
|---|---|
| Page: chat, dialogs' ground | `--bg` |
| Side: rail and list on a computer | `--surface` |
| What floats: card, menu, dialog, toast | `--surface-raised` |
| Quiet fill: others' bubbles, fields without a frame, grey buttons; pressed or chosen | `--fill`, `--fill-strong` |
| Hairline; stronger line, open arc of the ring, dashed outline | `--line`, `--line-strong` |
| Edge of a form field, a switch that is off (3:1) | `--field-edge` |
| Words: what is said, what explains it, times | `--text`, `--text-soft`, `--text-faint` |
| My turn, my choice; tint under it | `--accent`, `--accent-strong`, `--accent-soft` |
| It counts, or someone is here: closed ring, online, accept a call | `--success` |
| It ends or failed: delete, hang up, not sent, overdue | `--danger` |

Agents have no colour of their own. Faces are soft tints (`--avatar-color` mixed with the page), so they mark a person without shouting. Text is at least 4.5:1 on every ground it stands on; colour is never the only sign.

## Type, space, shape

- **Type**: `--type-title` 28 (22 on a computer) for a page, `--type-heading` 20 for a dialog, `--type-name` 16 for a chat or a result, `--type-body` 15 (16 on a phone) for messages, `--type-note` 13 for what explains, `--type-small` 12 for times, 11 only for tab names and counts. Weights 400, 500 and 600. No capitals for emphasis, no italics.
- **Space**: 4, 8, 12, 16, 24, 32. Inside a group 8, between groups 16 or more. A gap separates before a line does, a line before a box does.
- **Corners**: `--radius-s` 8, `--radius-m` 12 (fields, menus' items, quotes), `--radius-l` 18 (bubbles, cards), `--radius-xl` 24 (sheets). Buttons and chips are capsules. What sits in a rounded shape has that radius less its distance to the edge.
- **Height**: the page has no shadows. A card has a hairline. `--shadow-float` is for what hovers over the page (menu, toast, waiting pill), `--shadow-sheet` for dialogs.

## Components

| Component | Use it for |
|---|---|
| **Row** (`.conversation-row`, `.contact-card`, `.setting-row`, `.member-option`) | anything in a list: face or icon, name, one line, one thing at the end. No frame |
| **Card** (`.outcome`, a talk I am asked to join) | a decision, or what was decided: ring and state, the words, at most two answers |
| **Pair** (`.pair`) | two answers to one question, as equal capsules: the other way on the left, the way on at the right |
| **Talk line** (`.negotiation`) | agents talking: ring, names, whose turn; the exchange unfolds under it. No frame |
| **Pill** (`.pinned-strip`, `.jump-latest`) | leads to something out of view. Floats, takes no height |
| **Tools of a message** (`.message-tools`) | above it on a phone, each with its name; beside it with a mouse, so that they cover no other message |
| **Sheet** (`.app-dialog`) | one task or one list. From the bottom on a phone, centred on a computer |
| **Question** (`ask()` in `public/app.js`) | before what cannot be taken back, and only then. Its title is the question, then a line for each thing that is lost, Cancel on the left and the verb on the right as `.danger-button`. Never the browser's own |
| **Toast** (`.toast`) | what cannot be seen where it happened. At the top, never over what was pressed |

Buttons: `.primary-button` commits, `.soft-button` starts, `.secondary-button` is the other way out, `.text-button` leads on, `.danger-button` destroys. The [page around the phones](../PROJECT-SUPPORT/PAGE/README.md) is not the app and looks like a page of its own: warm greys, 12 px corners, dark for the switch that is on.

## Motion

Motion explains what changed, or is left out. A press answers in 140 ms (`--quick`). Something that comes from somewhere (sheet, chat over the list, pill, toast) moves from there in 240 ms (`--slide`). The ring closes in 500 ms, the one moment worth watching. Only an agent at work moves by itself. With reduced motion nothing moves, and the end state says the same.

## On touch and by keyboard

Targets are 44 px on touch, with invisible room around a control that looks smaller. What lights up under a mouse does not on touch, where it would stay lit after a tap. Focus is a 2 px accent ring outside the control. Every icon button has a name; the places in the tab bar show theirs.

## Not done

- No box in a box, no box around a single button, no line beside a gap that already separates.
- No second filled button in a view, no accent for decoration (pins, ticks, icons).
- No colour or glow that means "AI". What an agent did is told by its shape, its name and its words.
- No bar above the messages for one more thing. It goes in the line, in a pill, or in the chat's details.
- No explaining sentence where the right order or name would do.
- No library, font or picture from outside.

## Next

One card for each matter, handing over from a message, and the agent's own chat are drawn and not built. Their words are in [CARD_AND_CHAT.md](./CARD_AND_CHAT.md).
