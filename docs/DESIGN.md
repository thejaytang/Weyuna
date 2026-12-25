# How Weyuna looks, and why

This page settles arguments about the interface. If a change goes against it, change the page first. What the app does is in the [product plan](./PRODUCT_PLAN.md), its words are in [CARD_AND_CHAT.md](./CARD_AND_CHAT.md).

**The test:** show someone a screen for two seconds. It has to say "a chat with friends", never "something for work". On a computer it is a sibling of WeChat on a Mac: not a phone made wide, not an office tool.

## Five rules

1. **A chat is people talking.** What they wrote has the space. Nothing in the stream offers an agent; the box is the only way to one.
2. **An agent has no face and no name of its own.** It stands under its person's face, and what it writes begins with **AI · muse** beside the name. That is never left out. In one line: *Leo's AI: …*
3. **One matter is one card, in the chat it belongs to.** While my agent works only I see it, then everyone it concerns has the same one.
4. **Words to tap stand only where the next step is mine**, two at most: the other way in ink on the left, the way on in green on the right. Else a grey line says how things stand.
5. **Green is mine or can be tapped. Red calls me or says that something failed.** No other colour means anything, and none is ever the only sign.

## Who wrote it

| | Ground | Side |
|---|---|---|
| I | light green | right |
| Anyone else | white | left |
| An agent for its person | none, in a thin line | its person's |
| Seen only by me: my agent's question or work, the goal I write | none, in a dashed line | right |

A face beside every message; the name once in a run, and only in groups. The time stands alone in the middle, after a pause of five minutes. ✓ has arrived, ✓✓ everyone has read; a tap says who has, and which agents. Who has not, and who is online, is said nowhere.

A mark beside a person's name says something about that person: with **AI** beside it, readers took a friend for a bot. So above an agent's line **AI · muse** is right, beside a group's name **AI** says that agents read there, and in a chat of two the same sign stands at the right edge.

## The card

A title, its day in grey, **one sentence with the names** that says how things stand, and at the end the words to tap; no hairline, no bar. What has changed, and that a no I typed was not taken up, is part of that sentence. Two things stand only in its sheet: who can see the card, which on its face kept readers from telling the others, and what the agents said on the way. If the result is a list, its rows are in ink: they are the content. What my yes sets going is said there too, unless its own word says it (*Send to everyone*). A tap opens the rest as a sheet.

- **It waits:** dashed; it says for whom and until when: *Sora and Ava are missing, you hear …* No clock, no bar. When the time has come it offers what can be done now.
- **My agent asks:** the question, *Only you see this*, each ready answer as a green row, and last the way to answer in my own words.
- **It needs everyone's yes:** white. Agreed, it shrinks to its title and who said yes.

## Colour, type, space

Colours, sizes and corners are variables at the top of `public/styles.css`, for light and for dark; nothing else writes its own.

- **Grounds:** `--bg` the page, `--surface` bars, `--row` rows, `--surface-raised` bubbles, cards and what opens, `--fill` a quiet button or field.
- **Words:** `--text` what is said, `--text-soft` what explains it, `--text-faint` hints (not on a fill): 4.5:1 or more. An edge that alone shows a field is `--field-edge`, 3:1.
- **Type:** 400, and 500 for a title or a button; no bold, no capitals. 17 a title, 15 to read (17 on a phone), 13 and 12 what explains. Written `calc(15 * var(--px))`, it follows the size set on the device; check at 130 %.
- **Space:** 4 to 8 inside a thing, 12 or 16 between two, 24 between groups. A gap parts before a line does, a line before a box does. No box in a box.
- **Corners:** 4 a quote, 6 faces, bubbles and fields, 8 buttons and menus, 12 what opens over the page. Only what floats has a shadow.
- **Filled green:** once in a view at most (*Send*, *Create group*, *Join the group*), never on a card.

## What it is made of

| | |
|---|---|
| **Row** | anything in a list: a face or sign, a word, what it is set to, an arrow if it opens. New is a red dot with a number on the picture |
| **Head** | the name in the middle, back on the left, ··· on the right. The letters AI in a rounded square: an agent reads here |
| **Tab** at the right edge | leads to what is out of view and waits for me or is new. Takes no height |
| **Strip** above the messages | only what has to be answered before one reads on: a call without me, an agent that wants to read here |
| **Line in the middle** | what happened, once and for everybody: who came, whose agent is in and reads from here on. A tap on that one opens the agents here |
| **Box** | one field; AI makes it a dashed one for a goal, in the same place, that begins with my agent's name as a friend's does, @dots. Under it one row says who sees it, and in a chat of two each of the two ways says what comes of it. The rest is behind +, on a computer open above the field |
| **Menu** of a message | press and hold, or right-click; one ··· for the keyboard and for whoever does not know. It never covers its message |
| **Sheet** | one task or one list: from the bottom edge on a phone, in the middle on a computer |
| **Photo** | on the whole screen, on black, and all of it closes it |
| **Voice message** | a bubble with its waves and seconds, as wide as it is long; a red dot until I have heard it. A tap plays it, another stops it |
| **Question** (`ask()`) | only before what cannot be taken back; it says what is lost. Never the browser's own |
| **Notice** (toast) | only what cannot be seen where it happened |

On a computer: three columns, from 1181 px a fourth for what a chat is about. Messages end at 540 px. The box has its full height from the start, so nothing in it jumps.

## Moving, touching, hearing

- What opens moves from where it comes, in 240 ms; a press answers in 140 ms. What I read never moves by itself. With reduced motion only the end is shown.
- 44 px for a finger, with room around what looks smaller. What lights up under a mouse does not on touch.
- Everything works by keyboard, a green ring shows where I am. Every sign has a name, and what a card says is said aloud when it changes. *To be built:* Enter on a chat leads to its box, as a click does, and Esc in the empty box back to its row; a message in another chat is said once until I open it, 小雅发来了消息 / New message from Ava, never what it says; and after 你已离线 also 又连上了 / Connected again.
- In forced colours grounds and shadows are gone: bubbles, cards, buttons and everything that floats get an edge.

## Borrowed

From WeChat, known from use: faces, the time in the middle, press and hold, one grey line for a quote, the card of a chat history. Its habits, not its icons, its green or its sounds. From others:

- The agent's name beside its person's: [Telegram's bots](https://core.telegram.org/bots/inline), Gmail's [sent by](https://workspaceupdates.googleblog.com/2020/01/sender-attribution-controls-gmail.html). Ours cannot be turned off.
- An answer quotes its message in the one stream, no room beside it: [Messages on iPhone](https://support.apple.com/guide/iphone/send-and-reply-to-messages-iph82fb73ba3/ios).
- One place for all that waits, a tap leads to the next: [WhatsApp's pinned messages](https://faq.whatsapp.com/294619079641794), as a tab and not as a banner.
- What was agreed is found behind the chat's name: [WhatsApp's events](https://faq.whatsapp.com/930455606659572).

## Not done

No label for a kind of thing, no glow that means "clever", no sentence where the order or the name would do, no "she" or "he" about anyone, no library, font or picture from outside.
