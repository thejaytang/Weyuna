# The app as one page

The demo without a server, for looking at Weyuna on any phone or computer: the real server and the real app, bundled so that both run inside one page. Two phones (Mia and Ava) and Mia's computer share the server in the page, so what one sends arrives on the other. Closing the page forgets everything.

Build it with Node.js 20 or newer. The three packages are for building only; the product itself has no dependencies.

```bash
cd PROJECT-SUPPORT/PAGE && npm install && npm run build
```

The page is then in `PROJECT-SUPPORT/PAGE/out/`. Serve that folder with any static server, or publish its files together. `node build.mjs <checkout> <out>` builds another version of the code.

- `build.mjs` bundles; it stops when a text it replaces is no longer there.
- `outer.html`, `outer.js` and `steps.html` are the page around the phones.
- `shims/node.js` stands in for Node.js, `shims/boot.js` for the browser's network, storage, address and history.

Calls, voice, notifications, installing, invite links and connecting a real agent need the real server: `npm run demo`, or `npm run demo:phone` for a phone beside the computer.
