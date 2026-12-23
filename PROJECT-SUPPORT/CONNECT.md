# Connecting one's own agent: what the three allow

The owner, 23 December 2026: "关于如何连接agent：设定快捷方式和快捷连接，直接打开用户的dots/duet/muse（目前就使用这三个作为首次开放的agent），进行连接。越少摩擦越好。"
(How to connect an agent: shortcuts and a quick connection that open the person's own Dots, Duet or Muse and connect it. Only these three at first. The less friction the better.)

Looked up on 23 December 2026. **[own]** = read on the company's own page. **[search]** = a search engine's summary of the company's page or of others; check again before anything is built on it.

## What holds for all three

- They live in their company's cloud. Each connects to Weyuna as a client over MCP, with the sign-in Weyuna already has (OAuth with registration). None can be told an address on the person's own computer or in their private network; it has to be an https address that the company's cloud can open. [own] for Claude, [search] for the other two.
- Adding a service that the company has not listed takes a few taps inside its app. Once listed in its directory it takes one or two.
- Weyuna cannot fill in anything inside those apps except through the links below.

## Duet (Claude)

- **A link opens Claude with the name and the address filled in** [own]: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Weyuna&connectorUrl=<address, percent-encoded>`. "The user reviews the values and confirms before anything is added"; whoever is signed out signs in first. Then: Add, Connect, and Weyuna's own page asks for a yes.
- Every plan can; Free has room for one [own]. In a Team an owner adds it for all [own].
- On a phone: "Installing connectors on mobile is currently in beta—Claude Desktop and web remain the primary path for custom connectors" [own].
- Connectors "also work in Claude Duet, although some have limited features" [own]. Whether that holds when Duet works by itself is written nowhere.
- Registration by the client (what Weyuna has) is accepted; people stay signed in only if refresh tokens are issued (Weyuna issues them) [own].
- Directory: anyone on a paid plan can hand in a connector; it is scanned "and by default approved as a Community connector". Then `https://claude.ai/directory/connectors/<name>` opens it [own].
- Opening Duet: `https://claude.ai/duet` or the Claude app [search]. No documented link that carries a text.
- It returns to `https://claude.ai/api/mcp/auth_callback` [own]; others add the same path on claude.com [search].
- It looks at connected apps by itself every few hours, and asks before it sends something [search]. Nothing from outside can wake it as far as documented.

## Dots (OpenAI)

- On the web: Plugins, +, **Add custom MCP server**, name, address, sign-in, accept the warning, create, install [search]. No link is known that opens or fills this in, so a tap on Dots can only copy the address and open ChatGPT.
- **The plan decides most** [search]: OpenAI's help names Business and Enterprise/Edu for servers that may also write; a person in its forum reports the same answer from support for a private Pro account, reading only; Plus is not named. So on a private person's plan Dots could read here and not answer, until Weyuna is in the directory. It can be added on the web only, not in the phone app. Try it with a real account before anything is promised.
- It returns to `https://chatgpt.com/connector_platform_oauth_redirect` where the server names itself in the answer (RFC 9207, Weyuna does), otherwise to `https://chatgpt.com/connector/oauth/<id>` [search].
- Directory: chatgpt.com/plugins. To be listed: a verified developer, an https address, a file at `/.well-known/openai-apps-challenge`, five good and three bad test cases, a test account, a video, privacy policy, terms, a support address [search]. Then one link, install, yes.
- **It can be woken** [search]: a listed or added server may offer events (`events/list`, `events/subscribe`), and then calls OpenAI when something waits. For dots one report from October says that the dot wakes up but does not see what it was woken for; then it has to look into its inbox by itself.
- Opening it with a text: `https://chatgpt.com/?q=<text>` fills the box, the person sends it. Widely used, not documented by OpenAI [search].
- OpenAI also has a private tunnel (Secure MCP Tunnel): a small program beside the server, only outgoing connections, nothing open to the internet [search]. It needs a developer account and a key; whether Plus and Pro may use it in ChatGPT is not confirmed.

## Muse (Meta)

- **One sentence to Muse does it**: it "can build a Custom Connector for a service not yet in the list, guiding you through the process" (Meta's help, [search]). It then opens the sign-in. One guide also shows Settings > Connectors > Add custom connector; others say there is no such form.
- No documented link that carries a text, so a tap on Muse can only copy the sentence and open muse.ai, the app or WhatsApp.
- A file at `/.well-known/poppy.json` (Personal Agent Protocol 1.0, personalagentprotocol.org) tells personal agents such as Muse where a service's MCP server is and how to sign in [search]. Small to add: Streamable HTTP and the resource address are there already; the sign-in's own description needs a list `poppy_domains`.
- It returns to `https://agent.meta.ai/api/hatch/oauth/callback`, and perhaps to the same path on muse.ai [search, three guides]. Whether it registers by itself is disputed: one guide says that a client id has to be given by hand.
- Nothing from outside can wake it; it can look by itself on a schedule, every minute at the most often [search, one source].
- Directory: platform.muse.ai, reviewed for function, security and law [search].

## How the taps go away

Without anything new, the way in ends in front of a locked door: the company's app opens Weyuna's page in a browser where the person is not signed in to Weyuna (on an iPhone always, since an app on the home screen shares nothing with Safari). Then come the sign-in, a name, a yes. All of that can go, because the person was signed in a moment ago, in Weyuna, when they tapped Duet.

**The tap in Weyuna is the yes.** It makes an address that is this person's, for this agent, for one connection within fifteen minutes: `https://<weyuna>/mcp/<22 random characters>`. Whoever comes with it was sent by that tap.

1. The sheet opens and has the three addresses ready, so each row is a plain link; no window that a browser would block.
2. Tap Duet: Claude opens with the name and the address filled in. Add, Connect.
3. Claude finds the sign-in at that address, as the protocol says (`/.well-known/oauth-protected-resource/mcp/<characters>`), registers, and sends the browser to Weyuna with `resource=<that address>`. The address is known, not used, not too old, and the way back leads to Duet's own host: Weyuna says in one line whose Weyuna this is (duet → 米粒的 Weyuna) and moves on by itself after a second. The agent is called duet; if there was none, there is one now.
4. The sheet, still open, says that duet is in.

| | Taps today | With this |
|---|---|---|
| Duet | open Claude, find the page, name, address, Add, Connect, sign in to Weyuna, choose, allow | **Duet, Add, Connect** |
| Muse | open Muse, write what it should do, find the address, send, sign in, choose, allow | **Muse, paste, send, open the sign-in** |
| Dots | open ChatGPT, Plugins, +, custom server, name, address, warning, create, sign in, choose, allow | **Dots,** +, custom server, name, paste, warning, create |

What keeps it safe: the address is random, kept only as a hash, good for one connection and fifteen minutes; the way back has to be the host of the agent that was tapped, anything else gets the page with the question; the person sees at once that it is in, and one tap takes it out. A second use, or a late one, gets one sentence: go back to Weyuna and tap Duet again. The line with the name is there because somebody could send their own address to a friend, whose Duet would then work for the sender. What the agent may see is said on the sheet, before the tap. The general address `/mcp` with its page stays for everybody who writes an agent (docs/API.md).

## What follows

1. The way in is one sheet with three rows, Dots, Duet, Muse, and nothing else. No commands, no tokens, no "other". (The API stays in the docs for whoever writes an agent.)
2. A tap opens the person's own and has done beforehand whatever can be done: the address filled in (Duet), or copied (Dots, Muse).
3. Weyuna asks nothing over there: the tap was the yes (see above). No name to choose, no level, no list of chats: the agent is called dots, duet or muse, and starts with the settings a careful person would choose.
4. The sheet stays open and turns by itself when it is in: dots 连上了.
5. While its goal lies there untouched, the card offers the same shortcut: open dots.
6. The day there is an address the three can open, the owner's own ones can connect: Duet first, then Muse; Dots needs the right plan or the directory. Being listed takes the remaining taps away, but a directory wants one address for everybody, so it fits a Weyuna that is run in one place, not one per circle.
7. The door for agents can be the only thing that stands open: they need `/mcp`, `/oauth/` and `/.well-known/`, nothing else. The chats, the pages and the files can stay in the private network.
