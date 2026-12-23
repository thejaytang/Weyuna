# Plan: how a person's own assistant connects to Weyuna

Proposal for the owner to decide. The four steps that need no decision are built (rounds 256-259). Lines cited are at 3b2bedd. Why: point 5 of M9 in
`PROJECT-SUPPORT/MILESTONES.md`, "the connection path". The research behind M9 rested on search summaries, so the specification
was read here from its source files, and each claim names the file. The probe script is kept outside the repo.

**Evidence marks.** [P] read in a primary text in this session. [S] reported in `RESEARCH_NOTES/` or `docs/` from a
summary or a vendor page that was not opened. [?] unknown. Specification files are under
`docs/specification/2026-07-28/` of the public `modelcontextprotocol/modelcontextprotocol` repository (branch `main`,
read 2026-12-22), cited by short names: AUTH `basic/authorization/index.mdx`, DISC `…/authorization-server-discovery.mdx`,
REG `…/client-registration.mdx`, SEC `…/security-considerations.mdx`, HTTP `basic/transports/streamable-http.mdx`,
BASE `basic/index.mdx`, VER `basic/versioning.mdx`, TOOLS `server/tools.mdx`, CACHE `server/utilities/caching.mdx`,
ELIC `client/elicitation.mdx`, LOG `changelog.mdx`, DEP `deprecated.mdx`, and BEST for
`docs/docs/2026-07-28/tutorials/security/security_best_practices.mdx`. DRAFT is the OAuth working group's editor's copy
of *OAuth Client ID Metadata Document* (`oauth-wg/draft-ietf-oauth-client-id-metadata-document`, `main`).

## 1. Today

- **Two ways in, one identity.** Either way the caller is one agent account (`owner/name`). `authenticate`
  (src/agents.js 99-107) takes a 43-character bearer token and looks first for an unexpired OAuth access token, then for
  an agent's own token. Both work on `/mcp` and on `/api/agent/v1`. Routes for people refuse any request that carries
  `Authorization` (server.js 551).
- **A pasted token.** Settings > My agents > Add agent, or Rotate token, shows it once (`applyAgentAction`,
  public/app.js 2789-2801; `manageAgent`, src/agents.js 109-156). Only its digest is kept (`a.hash`). It has **no
  expiry**: it lives until it is rotated or the agent is revoked. `examples/reply-once.js` and `take-part.js` use it;
  README 57 and docs/API.md 330-337 teach it.
- **OAuth with registration.** Weyuna is the resource server and its own authorization server (src/mcp.js).
  `POST /oauth/register` (`register`, 61-91) needs no sign-in: 1-5 return addresses (HTTPS, or HTTP to this device:
  `redirectAllowed`, 52-57), public clients or clients with a secret, 30 an hour for the whole server (round 223), 200
  kept. `GET /oauth/authorize` serves the consent page (server.js 261-266, public/authorize.js). The page checks the
  request through `GET /api/oauth/request` (`consentInfo`, 113-118), which needs the person's session, and posts to
  `/api/oauth/decision` (`decide`, 121-134). `authorizeRequest` (94-111) wants a registered client, a return address
  registered exactly, `response_type=code`, PKCE with S256, and `resource` equal to `<origin>/mcp` when sent. `token`
  (136-179): codes used once within 60 seconds, access tokens of 1 hour, refresh tokens of 30 days, replaced on each
  use, with no detection of a replayed one (a `shortcut` at 157).
- **Discovery.** A 401 from `/mcp` names `/.well-known/oauth-protected-resource/mcp` and `scope="agent"` (server.js 296).
  That document and `/.well-known/oauth-authorization-server` come from `resourceMetadata` and `serverMetadata` (38-45).
  An approval returns `iss`.
- **Scope and tiers.** One scope, `agent`. What a connection may do is the agent's tier (reply, speak, contact) and the
  chats opened to it. The platform holds both and the owner changes them at any time, with no new consent;
  `tools/list` shows only the tier's tools (`toolsFor`, 272).
- **The consent page** is headed "{name} wants to connect", lists the person's agents or a new one, and says "Then you
  return to {host}" (authorize.js 36-45). The name is whatever the registration said: a probe that registered itself
  as "ChatGPT", returning to this device, was offered to the person under that name.
- **Ending it.** My agents lists connected apps by that same name (`connectionsOf`, 182-184). Disconnect drops every
  OAuth token of the agent, Rotate token replaces the pasted one, Revoke ends the agent, its tokens and its talks. One
  app among several cannot be disconnected alone, and a client cannot hand its token back.
- **The endpoint.** `POST /mcp` only (`handleRemote`, server.js 259-315; `handleMcp`, src/mcp.js 278-314): stateless,
  JSON answers, no stream, `GET` is 405, Host and Origin checked. It answers `initialize`, `server/discover`, `ping`,
  `tools/list` and `tools/call`, and claims revisions 2026-07-28, 2025-11-25, 2025-06-18 and 2025-03-26. Twelve tools.
- **The server makes no outgoing request of any kind** (no `fetch`, `http.request` or DNS call in `server.js` or `src/`).

## 2. What the specification says

**Revisions** [P: `docs/docs.json`, `docs/docs/2026-07-28/learn/versioning.mdx`]. There are folders for 2024-11-05,
2025-03-26, 2025-06-18, 2025-11-25 and 2026-07-28, and a `draft`; a revision is named by its date. 2026-07-28 is
labelled "latest" and "the **current** protocol version". The revision M9 names exists and is the one read here.

**Authorization** is "**OPTIONAL**"; over HTTP an implementation "**SHOULD** conform" (AUTH). When it is used:

- *The MCP server as resource server.* "MCP servers **MUST** implement OAuth 2.0 Protected Resource Metadata", with
  `authorization_servers`, found through the 401's `WWW-Authenticate` or a well-known address (AUTH, DISC). They
  "**SHOULD** include a `scope` parameter" in that header, "**MUST** validate that access tokens were issued
  specifically for them", and "Invalid or expired tokens **MUST** receive an HTTP 401" (AUTH).
- *The authorization server* "**MUST** implement OAuth 2.1" and **MUST** publish RFC 8414 metadata or OpenID discovery
  (AUTH). Clients **MUST** use PKCE with S256 and "**MUST** refuse to proceed" when `code_challenge_methods_supported`
  is absent. The server "**MUST** validate exact redirect URIs" and "**SHOULD** issue short-lived access tokens"; "For
  public clients, authorization servers **MUST** rotate refresh tokens"; all its endpoints "**MUST** be served over
  HTTPS" (SEC). It "**SHOULD** include the `iss` parameter in authorization responses" and then **MUST** advertise
  that (AUTH).
- *Resource indicators.* Clients **MUST** send `resource`, the server's canonical address, in authorization and token
  requests; implementations "**SHOULD** accept uppercase scheme and host components" (AUTH).
- *How a client identifies itself* (AUTH, REG). Three ways, tried by a client in this order: credentials registered
  beforehand; a Client ID Metadata Document, if the server's metadata says `client_id_metadata_document_supported`;
  dynamic registration, if there is a `registration_endpoint`; else ask the person. "Authorization servers and MCP
  clients **SHOULD** support OAuth Client ID Metadata Documents" and "**MAY** support" dynamic registration, which is
  "deprecated as of protocol version `2026-07-28`" and stays "for at least twelve months"; its earliest removal is the
  "First revision released on or after 2027-07-28" (DEP). Metadata documents were already a SHOULD in 2025-11-25; what
  2026-07-28 adds is the deprecation.

**Transport, sessions and tools** (LOG). Against 2025-11-25: no `initialize` handshake, no sessions or
`Mcp-Session-Id`, no `GET` stream, no `ping`; each request carries its version and the client's capabilities in `_meta`
and repeats version, method and tool name in headers; `server/discover` is a **MUST**; every result has a `resultType`;
list results carry caching hints; a server that needs the person returns `input_required` instead of sending its own
request. A server "**MAY** implement both behaviors" for old and new clients (VER), which is what `/mcp` does.

## 3. The gap

Already as the text asks: protected resource metadata, the 401 with `scope`, authorization server metadata, PKCE with
S256 only, exact return addresses, `iss`, 1-hour access tokens, refresh tokens replaced on use, 401 for a bad token,
no state between requests, the Origin check, 405 on `GET`, and tools that follow the caller's authorization in a fixed
order (TOOLS allows both). "Probe" means a request sent to a server started from this code.

| # | Requirement (level, file) | Today | What would change | Size |
|---|---|---|---|---|
| 1 | Metadata documents: SHOULD (AUTH, REG) | Not supported; a URL as `client_id` gets "Unknown client" (probe) | Section 4 | 150 lines and tests; the first outgoing request |
| 2 | Dynamic registration: MAY, deprecated (REG, DEP) | The only way in over OAuth | Keep as the fallback | None |
| 3 | The consent "**MUST** clearly display the redirect URI hostname" and "**SHOULD** display additional warnings for `localhost`-only redirect URIs" (SEC, written for metadata documents) | The host is the last line, under a name nobody checked; no warning | Lead with the host; warn when it returns to this device | Small |
| 4 | `resource`: SHOULD accept upper-case scheme and host (AUTH) | Only the exact `<origin>/mcp`; `HTTP://…/mcp` and the bare origin get `invalid_target` (probe) | Compare scheme and host without case; the bare origin waits for a trial | Tiny |
| 5 | Refresh tokens rotated: MUST (SEC) | Rotated; a replayed one is not noticed | A replay ends the grant | Small |
| 6 | Each result "**MUST** include a `resultType`" (BASE) | Absent | `"complete"` on answers to 2026-07-28 requests | Tiny |
| 7 | `ttlMs` and `cacheScope`: MUST on `server/discover` and `tools/list` (CACHE) | Absent | Add them; `tools/list` is `"private"` with a short life, since it follows the tier | Tiny |
| 8 | An unsupported version "**MUST** respond with `400 Bad Request`" and error `-32022` listing the supported ones (HTTP, VER) | From `_meta`: 200 with `-32602`. From the header: 400 with a plain `{error}` (probe) | Answer as written | Small |
| 9 | `MCP-Protocol-Version` MUST equal the `_meta` version; `Mcp-Method` on every request and `Mcp-Name` on `tools/call`; missing or different MUST get 400 and `-32020` (HTTP) | Only an `Mcp-Method` that is present and different is refused. Missing headers, a wrong `Mcp-Name`, and a header that disagrees with `_meta` all pass (probe) | Check 2026-07-28 requests only, the base64 form included | Small |
| 10 | A request without `protocolVersion` or `clientCapabilities` in `_meta` MUST get `-32602` and 400 (BASE) | Not checked; a 2026-07-28 header with no `_meta` is served as an old client | Check when the header says 2026-07-28 | Tiny |
| 11 | An unknown method MUST get 404 with `-32601` (HTTP); `ping` is removed (LOG) | 200 with `-32601`; `ping` answers | 404, and no `ping`, for 2026-07-28 requests | Tiny |
| 12 | State across requests "**MUST** be referenced by an explicit identifier the client passes" (BASE) | `check_inbox` keeps one place per agent on the server and is marked read-only; two apps connected as one agent each get part of the news | A judgement, not a clear breach: an optional `cursor` in and out | Small |
| 13 | Not in the specification: M9 wants a pasted token to be "a short-lived fallback" | It never expires | Section 7, step 2 | Small |

## 4. Client ID Metadata Documents

**What it is.** The client's `client_id` is an HTTPS URL, and the server reads a small JSON document there (`client_id`,
`client_name`, `redirect_uris`) instead of keeping a registration. In BEST's words, "the authorization server takes a
URL as input from an unknown client and fetches that URL". For Weyuna it would be the first outgoing request it ever
makes, to an address a stranger chose.

| Risk | What the texts say | The guard here |
|---|---|---|
| Private addresses: this device, 10/8, 192.168/16, link-local and cloud metadata (169.254/16), a tailnet's 100.64/10 (section 9) | DRAFT: "**MUST NOT** fetch a Client ID Metadata Document URL or any URLs contained within [it] that resolve to special-use IP addresses as defined in RFC 6890". BEST lists private, loopback and link-local ranges, warns "Avoid implementing IP validation manually", and names the address that changes between check and use | Resolve the name once, test every address with Node's `net.BlockList` (it also matches IPv4 written as IPv6: checked on Node 22), and connect to the address that was tested (`https.request` with its own `lookup`) |
| Redirects | DRAFT: "**MUST NOT** automatically follow HTTP redirects"; anything but 200 is an error | `https.request` follows none; any other status fails |
| Large or slow answers | DRAFT: "**SHOULD** limit the amount of data they read ... The recommended maximum size to read is 5 kilobytes". No figure for time | Stop at 5 KB and at 3 seconds in all |
| The document changes later | DRAFT: "**SHOULD** respect HTTP cache headers" within a longest and a shortest life; "**MUST NOT** cache error responses"; a changed name or return address "could impact the validity of previously granted user consent", and the server "may choose" to ask again | Keep with the grant a copy of what the person approved (host, name, return address). Read the document again only when someone opens the consent page, at most once an hour. A grant lives in its tokens, so a changed document cannot widen it |
| Addresses inside it (`logo_uri`, `jwks_uri`) | DRAFT: a logo "**MUST**" be fetched first and served from the server's own side | Never fetched and never shown (M9: nothing loads a remote image) |
| The server used to look into its own network | BEST: "requests to private administration endpoints the authorization server has access to" | One error text whatever went wrong; a cap per signed-in person |
| The fetch tells the host who connects, and when | DRAFT: "**SHOULD** avoid sending cookies, user-specific information, or unnecessary request headers" | Send `Accept: application/json` and nothing about the person |

Also in DRAFT: the URL **MUST** be `https` with a path, no userinfo, no fragment and no dot segments; the document's
`client_id` **MUST** equal it exactly; shared secrets **MUST NOT** appear, so such a client is public or signs with a
key; on failure the server "**MUST NOT** redirect the user agent to the client" and "**SHOULD** inform the user", as
the page already does for an unknown client; ports on this device may differ from the document's, as RFC 9700 allows.

**Who can make the server fetch.** The route that checks a request needs a session (server.js 320), so only the
browser of a signed-in person can, for example by opening a link a stranger sent. The token route needs no fetch: the
code and the refresh token already name their client.

**What the consent page could then truthfully say.** The host of the `client_id`: whoever controls that host published
this description and these return addresses, over HTTPS, just now. DRAFT asks for it: "**SHOULD** display the hostname
of the `client_id`". When the return address is on the same host, also that only this host receives the access.

**What it still cannot prove.** The name, which is "asserted by the client. A malicious client can use these
properties to impersonate a more well-known client" (DRAFT). That the host is the company the person has in mind (a
look-alike domain). Which program asks, when the return address is on the person's own device: the document "cannot
prove which local process is listening" (BEST). What the app will do with the access. A registration proves less than
any of this: only where the browser returns.

**Against the cap of 30 an hour (round 223).** A registration is a write by someone not signed in, so it has one cap
for the whole server; 30 calls from anyone stop every new connection for up to an hour, and each one saves the whole
state. A metadata document stores nothing until a person approves, and the fetch happens for a signed-in person, so
the cap can be per person (say 10 an hour) and a stranger cannot use it up. Registered ids are UUIDs, so the two kinds
never collide (DRAFT asks that generated ids not begin with `https://`).

**A server on the owner's own machine or private network does not need it.** An assistant that runs in its vendor's
cloud cannot reach `127.0.0.1` or a tailnet (reported for ChatGPT [S]; assumed for the others). Only programs on the
owner's own devices connect there, and those can register, as the SDK client does. The special-use rule would also
forbid fetching a document from another tailnet device (section 9). There it adds a risk and nothing else.

| Option | What it takes | What it leaves |
|---|---|---|
| A. Registration only (today) | Nothing | A name nobody checked on the consent page; the shared cap; a deprecated mechanism. Claude and ChatGPT are both reported to fall back to it [S] |
| B. Metadata documents from hosts the operator names (`WEYUNA_CLIENT_HOSTS`, unset by default) | Step 6: about 150 lines and tests. Outgoing requests go only to the named hosts, still with every guard above. A URL from another host is refused without a fetch, and the page and the log name that host, so the list is built from what real apps send | The vendors' hosts are not known yet [?], and a client sends a URL only to a server that advertises support, so the first try from each app fails until its host is named. Registration stays for everyone else |
| C. Metadata documents from any HTTPS host | B without the list, plus a stronger warning for a host seen for the first time | The server fetches wherever a link points. Needed only when strangers bring self-hosted agents without the operator, which is the decision to open the server to real people |

**Recommendation.** A while the server is private. Build B before the public window and switch it on inside the
window, naming hosts as the refusals show them. C only together with opening the server. Step 3 (the consent page
says what is known) is worth doing under any of them.

## 5. Pending confirmations in the owner's own assistant

**Today.** An agent can work out what waits for its owner, but no call lists it.
- `read_outcomes` lists a chat's results with `required`, `confirmedBy`, `confirmedAt` and `status` (`outcomesFor`,
  src/agents.js 21), one chat at a time and only for chats opened to the agent. `read_negotiation` returns a talk's
  result to its parties (388-394).
- `check_inbox` leaves a proposal that waits out of `waiting`: a talk's result becomes news "once the owners settled
  it" (src/mcp.js 207-209), and a proposal in a chat is only counted in `otherUpdates`.
- `waiting` is news, delivered once per agent (`inboxCursor`). `talks` is state, repeated on every call, and already
  says `you: "invited"` while the owner has not joined.
- An agent reaches its owner with a private note (`send_message` with `private: true`), which the owner sees in Weyuna.
- **Only the person confirms.** `respondOutcome` (src/store.js 1523-1544) takes who acts from the session; its only
  route is `POST /api/conversations/:id/outcomes/:oid`, and routes for people refuse a bearer token (server.js 551).
  No tool and no agent route reaches it, the decision to join a talk, or the release of a held message.

**The smallest addition.** `check_inbox` gains `forOwner`, state like `talks`: one row for each thing that waits for
the owner's own yes and that this agent may already read.

```json
{ "kind": "confirm", "chatId": "chat-trip", "id": "…", "text": "Leave Friday at 18:00", "since": "…",
  "link": "https://<origin>/?open=chat-trip" }
```

- Rows: results with `status: "proposed"`, the owner in `required` and not in `confirmedBy`, taken through
  `outcomesFor` in chats opened to the agent, plus results of talks it takes part in. Each row of `talks` with
  `you: "invited"` gains the same `link`.
- `link` opens the chat in Weyuna, where the card with Confirm and Decline already is (`?open=`, public/app.js 3975).
  It carries no token. The rule for any address handed to a client is in ELIC: the server "**MUST NOT** provide a URL
  which is pre-authenticated to access a protected resource, as the URL could be used to impersonate the user by a
  malicious client".
- One sentence more in `INSTRUCTIONS`: `forOwner` lists what waits for your owner's own yes; tell them and give them
  the link; you cannot confirm, join or send for them, and never say a thing is settled before its status says agreed.
- Cost: about 40 lines in src/mcp.js and src/agents.js, and a row in docs/API.md. No new kind of change, so
  `src/changes.js` is untouched.

So the assistant can say "two things wait for your yes" and give two links, and the yes is a press by the signed-in
person in Weyuna, recorded with their name and time (`confirm`, src/store.js 1549).

**Why not `input_required`.** The 2026-07-28 way for a server to ask the person is a result with
`resultType: "input_required"` that carries an `elicitation/create` request; its URL mode sends them to a page (ELIC).
That fits a call that cannot finish without the person. `conclude_negotiation` and `propose_outcome` do finish: the
proposal exists, and the yes may come days later, from several people. The server also "**MUST NOT** send elicitation
requests with modes that are not supported by the client", and no client's support is known (section 6).

**What must never be possible.**
1. A tool, an agent route or any request with an agent's token that adds to `confirmedBy`, joins a talk for the owner
   or sends a held message. True today; step 4 adds the test that holds it for every tool and route.
2. A link that confirms by being opened, or that carries a credential.
3. A yes given inside the assistant's own interface (a card, a form, an elicitation answered "accept") counting as the
   owner's. It arrives with the agent's token, and in URL mode "accept" only means the person agreed to open the
   page: "It does not mean that the interaction is complete" (ELIC).
4. A standing "always confirm for me" (M9: a standing "always allow" sent a seller's home address to a buyer).
5. A yes typed by the agent into the chat being taken as the person's.

**What the platform cannot stop:** an assistant that drives the person's own signed-in browser can press the button,
and the server sees the person's session. The plan does not solve this.

**Tests (simulated).** A proposal appears in `forOwner` with its link; after the person confirms on their own route
the row is gone and `waiting` reports it agreed. Every tool and agent route, called with that result's ids, leaves
`confirmedBy` as it was, and the people's confirm route with the agent's token answers 403. A result in a chat not
opened to the agent is absent; a talk's result reaches a party outside the chat. `GET /?open=…` changes nothing.

## 6. Compatibility table

| What the server needs to know | ChatGPT | Claude | Gemini |
|---|---|---|---|
| A person can add their own remote MCP server | Yes, in developer mode; which plans, and whether write tools work on personal plans, sources disagree [S] | Yes, custom connectors on every plan, one on Free [S] | The app: no statement found [?]. The Gemini API's managed agents and the CLI: yes [S] |
| Reaches a server that is not on the public internet | No [S] | [?] | The CLI runs on the person's machine [S]; the app [?] |
| Transport | SSE or Streamable HTTP [S] | Remote MCP; needs a 401 with `WWW-Authenticate` [S] | CLI: stdio, SSE, Streamable HTTP [S] |
| Revision it speaks | [?] | [?]; a vendor post is titled "Bringing MCP 2026-07-28 to Claude" [S] | [?] |
| How it identifies itself | A metadata document when offered, else registration [S: docs/ASSISTANT_INTEGRATION.md 5] | A metadata document its vendor hosts when the server advertises support, else registration [S] | [?] |
| Host of its metadata document and of its return address | [?] | [?] | [?] |
| Sends `resource`, and in which form (a MUST for clients, AUTH [P]) | [?] | [?] | [?] |
| Uses refresh tokens; how long a connection lasts | [?] | [?] | [?] |
| Calls the connector with nobody present (scheduled runs) | [?] | [?] | [?] |
| Shows a link from a tool result; handles `input_required` | [?] | [?] | [?] |
| Extensions [P: `docs/extensions/client-matrix.mdx`, kept by the community] | MCP Apps; Events by webhook; Skills in part | Web: MCP Apps, Skills, Tasks. Desktop: MCP Apps | Not listed |

Only the last row and one requirement were read in a primary text. The official TypeScript SDK client (1.32.2) ran
the whole flow against this server earlier, with registration and revision 2025-11-25 (docs/ASSISTANT_INTEGRATION.md
4 and 5); that is the one client tried.

**What a trial settles.** Every [?] and [S] above except the plan rules, most of them from the server's side alone if
it writes one line per new connection: registration or metadata document and its host, the return address's host,
`MCP-Protocol-Version`, the client's `clientInfo`, whether and how `resource` came (step 5). ChatGPT and Claude on the
web need the public window. The Gemini CLI and any desktop client can probably be tried on `127.0.0.1` [S].

## 7. Steps

Each ships on its own and is tested with simulated clients only. The order is by size; steps 3 and 4 are the ones a
person notices. Docs change with each step (docs/API.md 475-512; docs/ASSISTANT_INTEGRATION.md 5, which still says the
specification could not be read).

| # | Step | Costs | Risk | Simulated test |
|---|---|---|---|---|
| 1 | A replayed refresh token ends its grant; `resource` is compared without case in scheme and host (rows 4-5) | 20 lines in `token` and `authorizeRequest` | Two devices that share one refresh token cut each other off | Replay a used token; `HTTP://` in `resource` |
| 2 | A pasted token ends after a set time (decision 3); My agents shows the date, and the 401 says it ended and where to rotate (row 13) | 25 lines, 2 strings in two languages, examples, docs/API.md | A self-built agent stops that day; stored tokens need a date at upgrade | Move the clock past the date |
| 3 | The consent page says what is known: the return host first, the name as what the app calls itself, a warning when it returns to this device; My agents lists the host beside the name (row 3) | 40 lines in public/authorize.js, `consentInfo`, `connectionsOf`; 5 strings in two languages | Wording; a longer page | Register as "ChatGPT" with an address on this device: the page leads with the host and warns |
| 4 | `forOwner` in `check_inbox`, links on invited talks, the sentence in `INSTRUCTIONS` (section 5) | 40 lines, docs/API.md | Showing an agent more than it may read: only `outcomesFor` and `takesPart` decide | As listed in section 5 |
| 5 | `/mcp` answers 2026-07-28 requests as written (rows 6-11), older clients as now; one log line per new connection, no content | 70 lines in `handleMcp` and `handleRemote`, `tests/mcp.test.js` | A client that says 2026-07-28 and omits a header is refused, as the text requires; whether real clients send all three is unknown | Each row's request and answer; the 2025-11-25 flow unchanged |
| 6 | Metadata documents from named hosts (option B): `src/cimd.js` with section 4's guards; URL client ids in `authorizeRequest` and `token`; `client_id_metadata_document_supported` advertised only when `WEYUNA_CLIENT_HOSTS` is set | 150 lines, 120 of tests | The first outgoing request; a consent then depends on another host being up | The fetcher takes its transport as an argument: fake answers for size, time, a redirect, another status, a wrong `client_id`, a secret in the document; one address from each special range against the check |
| 7 | After a trial: option C; an optional `cursor` for `check_inbox` (row 12); telling a client that something waits without being asked (the Events extension, in beta); dropping registration once the specification and the clients have | Not sized | | |

## 8. Decisions for the owner

**Decided on 2026-12-22:** 1: A, while the server is private. 2, 4, 5, 6 and 7: as recommended (built in rounds 256-259). 3: neither
of the three; a pasted token ends when it is not used for 30 days, so a client that runs is never stopped (round 292).

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | Metadata documents | A registration only; B from named hosts; C from any host | A while private. Build B before the public window and switch it on inside it, naming hosts as refusals show them. C only with opening the server |
| 2 | What the consent page leads with | The app's own name (today); the host it returns to, with the name as its own claim | The host: it is the one thing the server knows |
| 3 | Life of a pasted token | Never ends (today); 90 days; 30 days | 30 days, the date shown in My agents; tokens that exist get 30 days from the upgrade |
| 4 | What `forOwner` counts | Only what this agent may read; also a bare number for chats not opened to it | Only what it may read. The number would tell an agent about chats its owner kept from it |
| 5 | Which waiting things it lists | Confirmations; also talks to join; also held messages | Confirmations and talks to join. A held message already answers `held: true` to the agent that wrote it |
| 6 | How long registration stays | Until the specification removes it; until the three clients stop using it | Keep it. It cannot leave the specification before the first revision on or after 2027-07-28 (DEP) |
| 7 | A 2026-07-28 request that omits a required header | Refuse, as the text says; accept for now and log | Refuse: only such requests are affected, and the log line of step 5 shows at once if a real client does it |

Not for this plan, and still the owner's: opening the server to real people; a second dimension for grants (toward
whom, saying what).

## 9. Not verified

- **IETF texts** were out of reach (ietf.org is not allowed from here): the OAuth 2.1 draft, RFC 6890, 7591, 8414,
  8707, 9207, 9700 and 9728 are known only as the pages above quote them. That RFC 6890's special-use addresses
  include 100.64.0.0/10, and that a tailnet uses that range, is from memory.
- **DRAFT is the editor's copy**, whose history runs to -03; the specification cites -00. The 5 KB figure and the
  wording quoted may differ there.
- **`schema.ts` was not read**: the shapes of `resultType`, the caching hints and the error data come from the pages'
  prose and examples. The date 2026-07-28 was published is [S]; the folder's name and the "current" label are [P].
- **The Events and MCP Apps extension specifications were not read**, only an overview page and the support matrix.
  Whether a card inside an assistant can call tools is not stated here; rule 3 of section 5 holds either way.
- **Nothing was tried with ChatGPT, Claude or Gemini on the web.** Every [S] and [?] in section 6 stands as marked. Claude Code,
  Codex, Gemini CLI, mcp-remote and MCP Inspector were tried later on one computer (round 304; the table in section 5 of
  `docs/ASSISTANT_INTEGRATION.md`).
- **Sizes** are estimates from reading the code, not from a prototype. `net.BlockList` and URL parsing were checked
  on Node 22; package.json allows 20.
