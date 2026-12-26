#!/usr/bin/env bash
# Installs or updates Weyuna as a service on a Linux VM with systemd. Weyuna listens on 127.0.0.1 only;
# HTTPS in front of it comes from Tailscale (private: only your own devices) or Caddy (public). Run from the repository:
#   sudo deploy/install.sh https://vm-name.your-tailnet.ts.net    # private
#   sudo deploy/install.sh https://chat.example.com               # public: needs a DNS record and ports 80 and 443
# With --friends after the address the server begins with the made-up friends. Later runs need not repeat it.
# With --agents=https://… Dots, Duet and Muse come in at an address of their own, so that people's can stay private. That opens nothing
# yet: the command that does is printed at the end. Later runs have to repeat it.
# See docs/DEPLOY.md.
set -euo pipefail

url="${1:-}" friends="" agents="" good=true state=/var/lib/weyuna/weyuna-state.json address='^https://[a-z0-9.-]+(:[0-9]+)?$'
for option in "${@:2}"; do case "$option" in
  --friends) friends=--friends ;;
  --agents=*) agents="${option#*=}"; [[ "$agents" =~ $address && "$agents" != "$url" ]] || good=false ;;
  *) good=false ;;
esac; done
[[ "$url" =~ $address ]] && $good || { echo "Usage: sudo $0 https://<address> [--friends] [--agents=https://<another address>]   (lowercase, no path, no trailing slash)"; exit 1; }
[[ $EUID -eq 0 ]] || { echo "Run it with sudo."; exit 1; }
node="$(command -v node || true)"
[[ -n "$node" ]] && "$node" -e 'process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)' \
  || { echo "Weyuna needs Node.js 20 or newer: https://nodejs.org/en/download"; exit 1; }
[[ -z "$friends" || ! -e $state ]] || grep -q '"friends":' $state || { echo "The server here was begun without the made-up friends. To begin anew with them, move /var/lib/weyuna away first."; exit 1; }
private=false; [[ "$url" =~ \.ts\.net(:|$) ]] && private=true
if $private; then command -v tailscale >/dev/null || { echo "Install Tailscale first: https://tailscale.com/download/linux"; exit 1; }
else command -v caddy >/dev/null || { echo "Install Caddy first: https://caddyserver.com/docs/install"; exit 1; }; fi

# Code in /opt/weyuna (replaced on every run), data in /var/lib/weyuna (kept).
repo="$(cd "$(dirname "$0")/.." && pwd)"
id weyuna >/dev/null 2>&1 || useradd --system --home-dir /var/lib/weyuna --shell /usr/sbin/nologin weyuna
install -d -o weyuna -g weyuna -m 700 /var/lib/weyuna
rm -rf /opt/weyuna && install -d /opt/weyuna
cp -r "$repo/server.js" "$repo/package.json" "$repo/src" "$repo/public" /opt/weyuna/

cat > /etc/weyuna.env <<EOF
WEYUNA_PUBLIC_URL=$url
WEYUNA_AGENT_URL=$agents
WEYUNA_DATA_DIR=/var/lib/weyuna
HOST=127.0.0.1
PORT=3000
EOF
cat > /etc/systemd/system/weyuna.service <<EOF
[Unit]
Description=Weyuna
After=network-online.target
Wants=network-online.target

[Service]
User=weyuna
WorkingDirectory=/opt/weyuna
EnvironmentFile=/etc/weyuna.env
ExecStart=$node server.js $friends
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=/var/lib/weyuna
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable weyuna
systemctl restart weyuna

if $private; then
  # HTTPS for devices in your tailnet only. Never lead "tailscale funnel" to port 3000: that puts everything on the internet.
  port="${url##*[!0-9]}"
  tailscale serve --bg ${port:+--https=$port} 3000
else
  # A site file of its own, so an existing Caddyfile is kept.
  printf '%s {\n\treverse_proxy 127.0.0.1:3000\n}\n' "${url#https://}" > /etc/caddy/weyuna.caddy
  grep -qx 'import /etc/caddy/weyuna.caddy' /etc/caddy/Caddyfile 2>/dev/null || echo 'import /etc/caddy/weyuna.caddy' >> /etc/caddy/Caddyfile
  systemctl reload caddy
fi

echo "Weyuna runs at $url"
echo "To come in, open the link the server prints: journalctl -u weyuna -o cat | grep device= | tail -1"
echo "With the made-up friends it is a file instead: sudo ls /var/lib/weyuna/*.key"
if [[ -n "$agents" ]]; then
  echo "Agents get $agents, which leads nowhere yet. Lead it to port 3001 here, never to port 3000: from then on it is open to the internet, with nothing behind it but their way in."
  port="${agents##*[!0-9]}"; port="${port:-443}"
  if [[ "$agents" =~ \.ts\.net(:|$) ]]; then echo "  To open it: sudo tailscale funnel --bg --https=$port 3001     To close it: sudo tailscale funnel --https=$port off"; fi
fi
