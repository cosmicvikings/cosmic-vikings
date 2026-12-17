#!/usr/bin/env bash
# One-time setup of the staff admin area on the VM. Run as:
#   sudo bash admin-setup.sh [branch]        (branch defaults to admin-area; use main once it is merged)
# Safe to run again: it updates the service and the website, and keeps your staff and their edits.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
BRANCH="${1:-admin-area}"
REPO=/home/azureuser/projects/algomotive
WEB=/var/www/cosmicvikings
APP=/opt/cosmicvikings-admin
DATA=/var/lib/cosmicvikings-admin
PORT=8788
git_() { sudo -u azureuser git -C "$REPO" "$@"; }

echo "1/6 Checking the server..."
files=$(grep -lE "root[[:space:]]+$WEB;" /etc/nginx/sites-enabled/* || true)
[ "$(printf '%s\n' "$files" | grep -c .)" = 1 ] || { echo "STOP: expected exactly one Nginx file with root $WEB. Found: $files"; exit 1; }
conf=$(readlink -f "$files")
n=$(grep -cE '^[[:space:]]*location / \{' "$conf" || true)
[ "$n" -ge 1 ] || { echo "STOP: no 'location / {' in $conf"; exit 1; }
if ! systemctl is-active --quiet cosmicvikings-admin && ss -tln | grep -q ":$PORT "; then
  echo "STOP: port $PORT is already used by another program."; exit 1
fi
command -v python3 >/dev/null || { echo "STOP: python3 is missing."; exit 1; }
id www-data >/dev/null

echo "2/6 Getting the latest code from GitHub ($BRANCH)..."
git_ fetch -q origin "$BRANCH"
git_ rev-parse --verify -q "origin/$BRANCH" >/dev/null || { echo "STOP: branch $BRANCH not found on GitHub."; exit 1; }

echo "3/6 Updating the website (a backup is kept first)..."
cp -a "$WEB" "/home/azureuser/cosmicvikings-backup-$(date +%F-%H%M%S)"
git_ archive "origin/$BRANCH" | tar -x --no-same-owner -C "$WEB"
mkdir -p "$WEB/content" "$WEB/uploads" "$DATA"
[ -f "$WEB/content/site.js" ] || printf '/* written by the admin area: do not edit by hand */\nwindow.CV_CONTENT={"text":{},"img":{}};\n' > "$WEB/content/site.js"
chown -R www-data:www-data "$WEB/content" "$WEB/uploads"
chown -R www-data:www-data "$DATA"; chmod 700 "$DATA"
chmod 755 "$WEB/content" "$WEB/uploads"

echo "4/6 Installing the admin service..."
mkdir -p "$APP"
git_ show "origin/$BRANCH:server/admin.py" > "$APP/admin.py"
chmod 755 "$APP/admin.py"
cat > /etc/systemd/system/cosmicvikings-admin.service <<UNIT
[Unit]
Description=Cosmic Vikings staff admin
After=network.target

[Service]
User=www-data
Group=www-data
ExecStart=/usr/bin/python3 $APP/admin.py serve --site $WEB --data $DATA --port $PORT
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$WEB/content $WEB/uploads $DATA
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --quiet cosmicvikings-admin
systemctl restart cosmicvikings-admin
sleep 2
systemctl is-active --quiet cosmicvikings-admin || { echo "STOP: the service did not start:"; journalctl -u cosmicvikings-admin -n 20 --no-pager; exit 1; }

echo "5/6 Connecting it to Nginx..."
cat > /etc/nginx/snippets/cosmicvikings-admin.conf <<'SNIP'
location /admin-api/ {
    client_max_body_size 9m;
    proxy_pass http://127.0.0.1:8788;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 30s;
    add_header Strict-Transport-Security "max-age=31536000" always;
}
location = /api/chat {
    limit_except POST { deny all; }
    client_max_body_size 8k;
    proxy_pass http://127.0.0.1:8788;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 70s;
}
location /admin/ {
    add_header Cache-Control "no-store" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
}
location /content/ {
    add_header Cache-Control "no-cache" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
}
location /uploads/ {
    add_header Cache-Control "public, max-age=2592000, immutable" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
}
SNIP
if ! grep -q 'snippets/cosmicvikings-admin.conf' "$conf"; then
  backup=/root/cosmicvikings-nginx-before-admin-$(date +%F-%H%M%S)
  cp -a "$conf" "$backup"
  # Add the include only to the HTTPS server block (the one with "listen 443").
  python3 - "$conf" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p).read()
inc = "include snippets/cosmicvikings-admin.conf;"
changed = 0
pos = 0
res = ""
for m in re.finditer(r'^[ \t]*server[ \t]*\{', s, re.M):
    start = m.start()
    depth, j = 0, m.end() - 1
    while j < len(s):
        if s[j] == '{': depth += 1
        elif s[j] == '}':
            depth -= 1
            if depth == 0: break
        j += 1
    block = s[start:j + 1]
    if re.search(r'listen\s[^;]*443', block):
        new, n = re.subn(r'^([ \t]*)location / \{', r'\1' + inc + r'\n\1location / {', block, count=1, flags=re.M)
        changed += n
        block = new
    res += s[pos:start] + block
    pos = j + 1
res += s[pos:]
if not changed:
    sys.exit("no HTTPS server block with 'location / {' found")
open(p, "w").write(res)
PY
  if ! nginx -t; then
    cp -a "$backup" "$conf"
    echo "STOP: Nginx did not accept the change. Your old config has been put back."; exit 1
  fi
fi
nginx -t
systemctl reload nginx

echo "6/6 Staff accounts..."
if [ "$(sudo -u www-data python3 "$APP/admin.py" users --data "$DATA")" = "(no users yet)" ]; then
  read -rp "Name for the first staff login (letters/numbers, e.g. maria): " U </dev/tty
  sudo -u www-data python3 "$APP/admin.py" adduser "$U" --data "$DATA" </dev/tty
fi
echo
echo "DONE. Open https://cosmicvikings.com/admin/ and sign in."
echo "To switch the chat on: Chat settings -> paste the Langflow API key -> Save and test connection -> tick \"Show the chat\" -> Save."
echo "Add more staff any time:  sudo -u www-data python3 $APP/admin.py adduser NAME --data $DATA"
