# Running Weyuna on a VM

`deploy/install.sh` installs Weyuna as a service on a Linux VM with systemd and Node.js 20 or newer. It does not use Docker. HTTPS comes from one of two front doors, and the address you pass decides which:

| Front door | Who can reach it | Good for | Address |
|---|---|---|---|
| **Tailscale** (private) | Only devices signed in to your tailnet | Real phones and computers: installing the app, notifications, the microphone | `https://<vm-name>.<tailnet>.ts.net` |
| **Caddy** (public) | Anyone on the internet | Connecting real agents (dots, Duet, Muse), whose apps call from their providers' clouds | `https://<your-domain>` |

Start private. Dots, Duet and Muse can have [an address of their own](#an-address-for-agents-alone) while the chats stay in the tailnet. Open the public door only for a planned test window, then close it.

## 1. What the install does

- Copies the app to `/opt/weyuna` (replaced on every run) and keeps data in `/var/lib/weyuna` (`weyuna-state.json`, the `files/` folder of photos, voice notes and files, and with `--friends` the sign-in file), owned by a `weyuna` system user, mode 700.
- Writes `/etc/weyuna.env` and the `weyuna` systemd service. Weyuna listens on `127.0.0.1:3000` only, so the front door is the only way in. With `--agents` it also listens on `127.0.0.1:3001`, for agents alone.
- With `WEYUNA_PUBLIC_URL` set, the server:
  - refuses demo mode;
  - sends cookies with `Secure`;
  - accepts browser writes only from that origin;
  - names that address in its OAuth metadata;
  - allows at most 30 new people per hour through invite links.
- Private: runs `tailscale serve --bg 3000`. Public: writes `/etc/caddy/weyuna.caddy`, adds `import /etc/caddy/weyuna.caddy` to the Caddyfile (other sites are kept) and reloads Caddy, which gets the certificate itself.

## 2. Private, with Tailscale

1. On the VM: install Node.js 20+, install Tailscale and run `sudo tailscale up`.
2. In the Tailscale admin console, under DNS, turn on MagicDNS and HTTPS certificates.
3. From a copy of this repository on the VM:

```bash
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net
```

4. Install Tailscale on your phone and computer, and sign in to the same tailnet.
5. Open the link in the server's log and type your name: you are the first (section 4).

Do not run `tailscale funnel` for this: Funnel puts the service on the internet.

**With the made-up friends,** to spend some days there before anybody real does, begin it with `--friends`:

```bash
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net --friends
```

What they do is in the [README](../README.md#2-run). It stays such a server, also when a later run leaves the word out. One that was begun without them keeps its people: to begin anew, move `/var/lib/weyuna` away first. On your own computer `npm run friends` does the same; there `tailscale serve --bg 3000` and `WEYUNA_PUBLIC_URL=https://<computer>.<tailnet>.ts.net npm run friends` open it to your phone, and with `npm start` in place of `npm run friends` it begins with nobody. It can be reached only while that computer is awake: put `caffeinate -is` before `npm` on a Mac, and leave its lid open.

### An address for agents alone

Dots, Duet and Muse call from their companies' clouds, which are not in your tailnet. They can come in at an address of their own that is open to the internet and has nothing behind it but their way in, while the chats stay where they are. The app moves to port 8443 for this, and agents get the address without a port:

```bash
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net:8443 --agents=https://<vm-name>.<tailnet>.ts.net
```

1. This opens nothing yet. Open the app at its new address and see that it is there.
2. In the admin console allow Funnel for this machine (the node attribute `funnel`).
3. **Only when you decide to:** `sudo tailscale funnel --bg --https=443 3001`. From now on anyone on the internet can reach the agents' address.
4. See for yourself what is open, from a phone with Tailscale switched off: `https://<vm-name>.<tailnet>.ts.net` says `{"error":"Not found"}`, and the same with `:8443` does not open.
5. In Weyuna open **Me > My agents** and tap Dots, Duet or Muse.

To close it, `sudo tailscale funnel --https=443 off`. Agents cannot come from then on. What a tap gave them stays good for 30 days, so opening it again is enough. To have the app back at the address without a port, run the install with that address and without `--agents`.

- **Never lead that address to port 3000.** Port 3001 answers `/mcp`, `/oauth/…` and `/.well-known/oauth-…`, and `404` to everything else. Port 3000 is the whole app. (It gives a request that names the agents' address no more than port 3001 does, but a proxy can leave that name out.)
- **What strangers find there** is a sign-in that lets nobody in without a tap in Weyuna. They can use up the 30 registrations an hour (section 6) and the 500 connections that port takes at once: agents then wait, and people notice nothing.
- **The move to 8443 costs something once:** an app installed from the old address has to be installed again, and links that were sent before lead to nothing. Funnel can use ports 443, 8443 and 10000 only, and one port is either private or open, as the last `serve` or `funnel` for it said ([Tailscale](https://tailscale.com/docs/reference/tailscale-cli/funnel)). Agents have 443 because nobody has tried whether their clouds open an address with a port.
- **Any other HTTPS proxy** will do as well: `--agents=https://agents.<your-domain>`, and that name leads to `127.0.0.1:3001`. Where the two addresses differ in nothing but the port, the proxy has to pass on the `Host` header with its port.
- **On your own computer,** with no install: `tailscale serve --bg --https=8443 3000`, then `WEYUNA_PUBLIC_URL=https://<computer>.<tailnet>.ts.net:8443 WEYUNA_AGENT_URL=https://<computer>.<tailnet>.ts.net npm run friends` (or `npm start`). Steps 1 to 5 are the same from there on.

## 3. Public, with Caddy (only when you decide to)

**Not in use.** The owner has decided that the server stays private for now. The way in use is the one over Tailscale, and what has to be ready before friends come by it is in [FIRST_CIRCLE.md](./FIRST_CIRCLE.md).

1. Point a DNS record (A or AAAA) for your domain at the VM, and open ports 80 and 443 in the VM's firewall.
2. Install Node.js 20+ and Caddy.
3. Run:

```bash
sudo deploy/install.sh https://<your-domain>
```

4. In Weyuna open **Me > My agents** and tap Dots, Duet or Muse.

To close the public door, delete `/etc/caddy/weyuna.caddy`, remove its `import` line from `/etc/caddy/Caddyfile`, and run `sudo systemctl reload caddy`.

## 4. Signing in

Whoever comes first opens the link that the server prints when it starts, and types a name:

```bash
journalctl -u weyuna -o cat | grep device= | tail -1
```

It works once. Every later start prints another one, for the same person, which ends after ten minutes: with it you come in again if you have lost every phone and computer you were in on (`sudo systemctl restart weyuna` prints a new one). The first one waits until it is used, and whoever can read the log can use it before you do, so open it soon after the install. Your devices are told when a later one was used. You stay signed in when the server restarts.

**With `--friends`** you sign in with a file instead, `/var/lib/weyuna/mia-3000.key`. Copy it to your computer, for example with `scp`, choose it on the sign-in screen, and delete the copy afterwards. The file stays the same when the server restarts; delete it and restart to get a new key. A server from before this page changed keeps its people and their files.

For your phone, open **Me > Privacy and account > Use on another phone or computer** on the computer and point the phone's camera at the code there, or send yourself the link. Open it in the phone's own browser within 10 minutes and tap **Come in**: you are the same person on both. (Tried in phone-sized browsers, not on a real phone.)

A link from **Contacts > Invite a friend** is for somebody else: whoever opens it becomes a person of their own, and stays signed in on that device.

## 5. Running it

| Task | Command |
|---|---|
| Logs | `journalctl -u weyuna -f` |
| Is it well? | `curl -s localhost:3000/api/health`: `"ok":true`, or `503` and `"ok":false` while it cannot save |
| Update to the repository's current code | `git pull`, then run the same install command again |
| Stop | `sudo systemctl disable --now weyuna` |
| Back up | Copy `/var/lib/weyuna/weyuna-state.json` and `/var/lib/weyuna/files/` together while the service is stopped |

## 6. Limits

- One process and a JSON file: fine for a handful of testers, not for real traffic.
- If the disk stops taking writes (full, or the wrong owner), a request that changes something answers 500 and the log shows the error. The change stays in memory and is written once a save works again; the server tries every 30 seconds and logs `Save:` while it cannot. Mend the disk before restarting: a restart loses what was not saved.
- One server to a data folder: a second one on the same folder says so and stops, instead of overwriting what the first one saves.
- Accounts from invite links are not verified, and the cap on new people is one limit for the whole server.
- Apps register themselves without a sign-in (`POST /oauth/register`), at most 30 an hour for the whole server. Anyone who can reach the server, or the address for agents alone, can use that up, and connecting a new app then waits up to an hour; apps already connected are not affected.
- Not end-to-end encrypted. Whoever runs the VM can read every chat.
- What a person receives is compressed as one, their contacts' messages beside their own. Someone who writes to a person and can also watch the encrypted traffic to their device could test guesses about their other messages by its size. Fine among people who know each other; before strangers can join, turn the stream's compression off (`createEventStream` in `server.js`).
- The install was tested in a container with systemd, Tailscale and Caddy stubbed out. A real Caddy with the site file the script writes was run in front of the server on one machine (a certificate of its own, not one from the internet): signing in with a file, messages, a ringing call and an agent's MCP call work in Chromium, Firefox and WebKitGTK. `--agents` was tried with the same stand-ins, and the server behind both addresses in Chromium with stand-ins for the three agents; no real Funnel has led to it, and no real agent has come in that way. The service and its front doors have not run on a real VM yet.
