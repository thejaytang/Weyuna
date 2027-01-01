# The app as one page

The demo without a server, for looking at Weyuna on any phone or computer: the real server and the real app, bundled so that both run inside one page. Two phones (Mia and Ava) and Mia's computer share the server in the page, so what one sends arrives on the other. Closing the page forgets everything.

Build it with Node.js 20 or newer. The three packages are for building only; the product itself has no dependencies.

```bash
cd PROJECT-SUPPORT/PAGE && npm install && npm run build
```

The page is then in `PROJECT-SUPPORT/PAGE/out/`. Serve that folder with any static server, or publish its files together. `node build.mjs <checkout> <out>` builds another version of the code.

- `build.mjs` bundles; it stops when a text it replaces is no longer there.
- `outer.html`, `outer.js` and `steps.html` are the page around the phones. On a narrow screen only the switch between the two, each with their face, stands over the phone; its dot is there only while something waits for the one who is out of sight, and that one is away meanwhile; the steps, Claude and starting over need a wide one, and loading the page anew starts over as well. Whose the photographs are is read in the app, 我 > 语言和外观 > 照片作者, a row that `build.mjs` adds. No sentence is added to it that explains how the product or the demo works: the owner's word of 30 December.
- `cast.js` lets the viewer's own Claude answer for the others instead of the demo's script, where the page may ask it (on claude.ai, after the viewer's yes). Each agent acts only through the tools a real one has, and knows what the page's two boxes say; the friends answer as people.
- `shims/node.js` stands in for Node.js, `shims/boot.js` for the browser's network, storage, address and history.

Connecting an agent is there with a stand-in: a tap on Duet opens a small page of ours in place of Claude, and the agent that comes in follows the script. Calls, voice, notifications, installing, invite links and a second device need the real server, so the page does not offer them: `npm run demo`, or `npm run demo:phone` for a phone beside the computer.
