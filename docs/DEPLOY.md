# Running Weyuna on a VM

`deploy/install.sh` installs Weyuna as a service on a Linux VM with systemd and Node.js 20 or newer. It does not use Docker. HTTPS comes from one of two front doors, and the address you pass decides which:

| Front door | Who can reach it | Good for | Address |
|---|---|---|---|
| **Tailscale** (private) | Only devices signed in to your tailnet | Real phones and computers: installing the app, notifications, the microphone | `https://<vm-name>.<tailnet>.ts.net` |
| **Caddy** (public) | Anyone on the internet | Connecting real agents (dots, Duet, Muse), whose apps call from their providers' clouds | `https://<your-domain>` |

Start private. Open the public door only for a planned test window, then close it.

## 1. What the install does

- Copies the app to `/opt/weyuna` (replaced on every run) and keeps data in `/var/lib/weyuna` (`weyuna-state.json`, the `files/` folder of photos, voice notes and files, and the sign-in files), owned by a `weyuna` system user, mode 700.
- Writes `/etc/weyuna.env` and the `weyuna` systemd service. Weyuna listens on `127.0.0.1:3000` only, so the front door is the only way in.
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

4. Install Tailscale on your phone and computer, sign in to the same tailnet, and open the address.

Do not run `tailscale funnel` for this: Funnel puts the service on the internet.

**With the made-up friends,** to spend some days there before anybody real does, begin it with `--friends`:

```bash
sudo deploy/install.sh https://<vm-name>.<tailnet>.ts.net --friends
```

What they do is in the [README](../README.md#2-run). It stays such a server, also when a later run leaves the word out. One that was begun without them keeps its people: to begin anew, move `/var/lib/weyuna` away first. On your own computer `npm run friends` does the same; there `tailscale serve --bg 3000` and `WEYUNA_PUBLIC_URL=https://<computer>.<tailnet>.ts.net npm run friends` open it to your phone.

## 3. Public, with Caddy (only when you decide to)

1. Point a DNS record (A or AAAA) for your domain at the VM, and open ports 80 and 443 in the VM's firewall.
2. Install Node.js 20+ and Caddy.
3. Run:

```bash
sudo deploy/install.sh https://<your-domain>
```

4. Add `https://<your-domain>/mcp` as a connector in the app (ChatGPT, Claude or Muse; see [ASSISTANT_INTEGRATION.md](./ASSISTANT_INTEGRATION.md)).

To close the public door, delete `/etc/caddy/weyuna.caddy`, remove its `import` line from `/etc/caddy/Caddyfile`, and run `sudo systemctl reload caddy`.

## 4. Signing in

You sign in with a file that the server writes when it starts: `mia-3000.key`, and without `--friends` also `ava-3000.key`. It stays the same when the server restarts; delete it and restart to get a new key.

```bash
sudo ls /var/lib/weyuna/
```

Copy it to your computer, for example with `scp`, and choose it on the sign-in screen. You stay signed in when the server restarts. Delete the copy afterwards.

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
- Apps register themselves without a sign-in (`POST /oauth/register`), at most 30 an hour for the whole server. Anyone who can reach the server can use that up, and connecting a new app then waits up to an hour; apps already connected are not affected.
- Not end-to-end encrypted. Whoever runs the VM can read every chat.
- What a person receives is compressed as one, their contacts' messages beside their own. Someone who writes to a person and can also watch the encrypted traffic to their device could test guesses about their other messages by its size. Fine among people who know each other; before strangers can join, turn the stream's compression off (`createEventStream` in `server.js`).
- The install was tested in a container with systemd, Tailscale and Caddy stubbed out. A real Caddy with the site file the script writes was run in front of the server on one machine (a certificate of its own, not one from the internet): signing in with the file, messages, a ringing call and an agent's MCP call work in Chromium, Firefox and WebKitGTK. The service and its front doors have not run on a real VM yet.
