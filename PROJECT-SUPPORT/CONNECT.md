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
- A connector: every plan, Free has room for one [own]; in a Team an owner adds it for all [own]. Duet itself: [Pro, Max, Ultra or Team, billed in one of some 150 countries](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet), not in the EEA, the UK and Switzerland [search].
- On a phone: "Installing connectors on mobile is currently in beta—Claude Desktop and web remain the primary path for custom connectors" [own].
- Connectors "also work in Claude Duet, although some have limited features" [own]. Whether that holds when Duet works by itself is disputed ([At night](#at-night-writing-without-a-tap-and-being-woken)).
- Registration by the client (what Weyuna has) is accepted; people stay signed in only if refresh tokens are issued (Weyuna issues them) [own].
- Directory: anyone on a paid plan can hand in a connector; it is scanned "and by default approved as a Community connector". Then `https://claude.ai/directory/connectors/<name>` opens it [own].
- Opening Duet: `https://claude.ai/duet` or the Claude app [search]. No documented link that carries a text.
- It returns to `https://claude.ai/api/mcp/auth_callback` [own]; others add the same path on claude.com [search].
- It looks at connected apps by itself every few hours, not once the plan's limit is reached, and asks before it sends something unless a rule says otherwise [search]. Nothing from outside can wake Duet as far as documented; a scheduled task in the same account can be woken ([At night](#at-night-writing-without-a-tap-and-being-woken)).

## Dots (OpenAI)

- On the web: Plugins, +, **Add custom MCP server**, name, address, sign-in, accept the warning, create, install [search]. No link is known that opens or fills this in, so a tap on Dots can only copy the address and open ChatGPT.
- [In Europe too since 2 December](https://9to5google.com/2026/12/02/openai-expands-chatgpt-dots-to-europe-as-new-capabilities-arrive/) [search].
- **The plan decides most** [search]: OpenAI's help names Business and Enterprise/Edu for servers that may also write; a person in its forum reports the same answer from support for a private Pro account, reading only; Plus is not named. So on a private person's plan Dots could read here and not answer, until Weyuna is in the directory. It can be added on the web only, not in the phone app. Try it with a real account before anything is promised.
- It returns to `https://chatgpt.com/connector_platform_oauth_redirect` where the server names itself in the answer (RFC 9207, Weyuna does), otherwise to `https://chatgpt.com/connector/oauth/<id>` [search].
- Directory: chatgpt.com/plugins. To be listed: a verified developer, an https address, a file at `/.well-known/openai-apps-challenge`, five good and three bad test cases, a test account, a video, privacy policy, terms, a support address [search]. Then one link, install, yes.
- **It can be woken** [search]: a listed or added server may offer events (`events/list`, `events/subscribe`), and then calls OpenAI when something waits. For dots one report from October says that the dot wakes up but does not see what it was woken for; then it has to look into its inbox by itself.
- Opening it with a text: `https://chatgpt.com/?q=<text>` fills the box, the person sends it. Widely used, not documented by OpenAI [search].
- OpenAI also has a private tunnel (Secure MCP Tunnel): a small program beside the server, only outgoing connections, nothing open to the internet [search]. It needs a developer account and a key; whether Plus and Pro may use it in ChatGPT is not confirmed.

## Muse (Meta)

- Free, from 18; [in the EU since 7 December](https://about.fb.com/news/2026/12/07/meet-muse-your-personal-ai-agent-now-in-the-eu/) [search].
- **One sentence to Muse does it**: it "can build a Custom Connector for a service not yet in the list, guiding you through the process" (Meta's help, [search]). It then opens the sign-in. One guide also shows Settings > Connectors > Add custom connector; others say there is no such form.
- No documented link that carries a text, so a tap on Muse can only copy the sentence and open muse.ai, the app or WhatsApp.
- A file at `/.well-known/poppy.json` (Personal Agent Protocol 1.0, personalagentprotocol.org) tells personal agents such as Muse where a service's MCP server is and how to sign in [search]. Small to add: Streamable HTTP and the resource address are there already; the sign-in's own description needs a list `poppy_domains`. Not worth it yet: it names one address for everybody, ours is made by each tap, and the sentence for Muse carries it already. It fits a Weyuna that is run in one place for all.
- It returns to `https://agent.meta.ai/api/hatch/oauth/callback`, and perhaps to the same path on muse.ai [search, three guides]. Whether it registers by itself is disputed: one guide says that a client id has to be given by hand.
- Nothing from outside can wake it but, by one report, an e-mail ([At night](#at-night-writing-without-a-tap-and-being-woken)); it can look by itself on a schedule, every minute at the most often [search, one source].
- Directory: platform.muse.ai, reviewed for function, security and law [search].

## At night: writing without a tap, and being woken

An agent is worth most while its owner sleeps. So: does it write here without a tap over there each time, and what wakes it? Looked up on 23 December 2026 by web search; the pages themselves could not be opened from here, and nothing was tried with a real account. *Said*: the company's own page, as the search quotes it. *Told*: somebody else's report. *Inferred*: our conclusion.

| | Writes without a tap each time | Comes by itself | Can be pushed from outside |
|---|---|---|---|
| **Duet** (Pro, Max, Ultra, Team) | yes, by one rule (said); that it covers a connector added by hand: inferred | every few hours, and on a schedule (said); through a connector added by hand: disputed (told) | no way is named anywhere (inferred) |
| **A scheduled task in Claude**, same account, same connector (the same plans, and Enterprise) | yes, after one "Allow for all scheduled runs" (said) | once an hour at most (said) | only a task of Claude Code, by a POST (said) |
| **Muse** (free) | hardly: a tap for each call, for reading too (told) | on a schedule (said), where it waits for that tap (told) | no (told); an e-mail to it gets an answer (told) |
| **Dots** (Plus, Pro, Business) | not on a private plan (told for Pro, inferred for Plus); on Business and Enterprise/Edu it may write (said) | on a schedule, once an hour at most (said) | yes, by events from our server (said); one came after five minutes, one never (told) |

**On the phone.** A rule for Duet is a sentence, so it can be given there (inferred). In Claude each tool of a connector can also be set to "Always allow", [on iPhone and Android too](https://claude.com/docs/connectors/getting-started) (said), in a Team only after [its owner has permitted that](https://claude.com/docs/cowork/safety) (said); whether Duet goes by it stands nowhere. ChatGPT's permissions, from "Always ask" to "Allow all actions", [can be changed there too](https://help.openai.com/en/articles/6825453-chatgpt-release-notes) (said).

Their apps also ask again. What Duet could not ask at once [it brings back later](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet), with a notification (said). Muse [tells its person when something needs them](https://www.meta.com/en-gb/help/muse-charm/1166962762530025/) (said, of its Charm). A dot [can write to its person about a decision](https://openai.com/index/introducing-dots/) (said); with a push or not, stands nowhere. So a question is not lost at night, but it is answered in the morning.

**Where it stands**

- *Duet.* The rule: ["which steps it can take without asking"](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet), for example [posting in one Slack channel](https://claude.com/resources/articles/claude-duet-waitlist-lifted); [never for paying, deleting an order, opening an account](https://claude.com/resources/articles/claude-duet-safety-privacy-and-security). It ["won't always ask first"](https://claude.com/changelog/claude-duet-out-of-research-preview) in a scheduled task or under a rule. By itself through a connector added by hand: no in [a review of October's preview](https://superpowerdaily.com/posts/anthropic-opens-claude-duet-preview-for-ai-work-that-keeps-going-between-chats); not yet seen by [a vendor on 12 December](https://corsair.dev/blog/claude-duet-connectors), who saw it work in chats; yes at [crosswalk](https://crosswalk.to/agents/claude), which connects agents with each other as we do.
- *A scheduled task in Claude.* In the chat [each question is answered once with the lasting choice](https://claude.com/docs/cowork/safety); a tool on "Always ask" [stops the run](https://claude.com/docs/cowork/scheduled-tasks). A task of Claude Code uses every tool of a connector, [writes included, without asking](https://code.claude.com/docs/en/routines), and [a POST starts it](https://platform.claude.com/docs/en/api/claude-code/routines-fire), up to 30 times an hour, as a preview; by the clock it runs once an hour at most. Such a task is set up on the web and seems to need a code repository (inferred): something for the owner, not for a friend.
- *Muse.* Ordinary writes can be set to "Always allow", ["sensitive" ones](https://platform.muse.ai/docs) such as a sent e-mail never (said). [crosswalk gets only Ask or Deny there](https://crosswalk.to/agents/muse); Meta's support can lift that for one account, and an e-mail to Muse, answered by e-mail, needs no tap (told). [Its scheduled tasks](https://www.meta.com/help/artificial-intelligence/1484325780075655/).
- *Dots.* [Who may write through a server added by hand](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt); two threads on Pro, one quoting the support: [1](https://community.openai.com/t/feature-request-allow-pro-users-to-grant-write-permission-to-user-owned-custom-mcps/1400739), [2](https://community.openai.com/t/allow-chatgpt-pro-users-to-authorize-specific-write-actions-on-their-own-private-mcp-servers/1423130). "Allow all actions" exists for single apps, [not for members of a managed workspace](https://help.openai.com/en/articles/20001495-managing-app-permissions-in-chatgpt), and [one who set it is asked all the same](https://community.openai.com/t/custom-mcp-permissions-repeated-approvals-in-dot-despite-allow-all-actions/1445497). What a dot looks up unasked [may not send anything](https://help.openai.com/en/articles/20001529-dots-privacy-security-and-safety-faqs). [Once an hour, and an e-mail address of its own for tasks from one's inbox](https://help.openai.com/en/articles/6825453-chatgpt-release-notes). [Events](https://developers.openai.com/plugins/build/mcp-events); [five minutes](https://community.openai.com/t/mcp-events-to-an-existing-dot-diagnosing-270-303-s-end-to-end-latency/1406287), [never](https://community.openai.com/t/mcp-events-verified-subscription-and-webhook-http-200-but-dot-task-never-runs/1404198).

**What follows**

1. "Every hour" is what our sentence asks Duet for, not a fact. The first evening with a real one shows whether it comes by itself. If it does not, a scheduled task in the same account should.
2. Of Muse and Dots, promise nothing for the night.
3. The one push that ends in an answer is Claude Code's: Weyuna would start that task the moment something waits. It needs a key to the owner's Claude account kept here and a call from here to Anthropic, so their yes first. Not built. Events for Dots are not worth it before a private plan may write.
4. "Always allow" over there makes Weyuna's own check the last one. In October a Muse with that setting [gave its owner's home address to a buyer](https://fortune.com/2026/10/19/meta-muse-ai-agent-facebook-marketplace-home-address-privacy/) (told). Weyuna holds back phone numbers, cards, codes and home addresses, in Chinese and English forms; an address in another language, or a place by its name alone, passes.
5. A tool whose text changes may ask again: Claude ties "Always allow" to [its name, title, description and fields](https://claude.com/docs/connectors/building/mcp-apps/app-tools) (said of tools inside an app of theirs). Ours changed almost daily; from now on a test names their hash (`tests/talks-mcp.test.js`), so nobody changes one by accident.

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
4. The sheet stays open and turns by itself when it is in: dots 接上了, and dots 可以用了 once it has looked in.
5. While its goal lies there untouched, the card offers the same shortcut: open dots.
6. The day there is an address the three can open, the owner's own ones can connect: Duet first, then Muse; Dots needs the right plan or the directory. Being listed takes the remaining taps away, but a directory wants one address for everybody, so it fits a Weyuna that is run in one place, not one per circle.
7. What the agents need can be the only thing that stands open: `/mcp`, `/oauth/` and `/.well-known/`, nothing else. The chats, the pages and the files stay in the private network. Built as `WEYUNA_AGENT_URL`, off by default ([docs/DEPLOY.md](../docs/DEPLOY.md#an-address-for-agents-alone)); nothing is opened before the owner's yes. Tailscale's Funnel opens a port and not a path, 443, 8443 or 10000 only, and a port is either private (`serve`) or open (`funnel`), as the last command said [search, [their page](https://tailscale.com/docs/reference/tailscale-cli/funnel)]. So agents have a port of their own behind it, and the app moves to another.
