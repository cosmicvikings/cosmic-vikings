#!/usr/bin/env bash
# One-time setup of the booking mailer on the VM. Run as:  sudo bash /tmp/cv-setup.sh
# Safe to run again, for example after the mailbox password changes.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
REPO=/home/azureuser/projects/algomotive
WEB=/var/www/cosmicvikings
MAILBOX=purchase@cosmicvikings.com
RECIPIENT=reservations@cosmicvikings.com
git_() { sudo -u azureuser git -C "$REPO" "$@"; }

echo "1/5 Checking the Nginx site..."
files=$(grep -lE "root[[:space:]]+$WEB;" /etc/nginx/sites-enabled/* || true)
[ "$(printf '%s\n' "$files" | grep -c .)" = 1 ] || { echo "STOP: expected exactly one Nginx file with root $WEB. Found: $files"; exit 1; }
conf=$(readlink -f "$files")
grep -qE '^[[:space:]]*location / \{' "$conf" || { echo "STOP: no 'location / {' in $conf"; exit 1; }
if ! systemctl is-active --quiet cosmicvikings-mail && ss -tln | grep -q ':8787 '; then
  echo "STOP: port 8787 is already used by another program."; exit 1
fi

echo "2/5 Testing the mailbox login..."
read -rsp "Password for $MAILBOX (nothing shows while you type): " PW </dev/tty; echo
printf '%s' "$PW" | python3 -c '
import smtplib, ssl, sys
try:
    s = smtplib.SMTP("smtp.office365.com", 587, timeout=20)
    s.starttls(context=ssl.create_default_context())
    s.login(sys.argv[1], sys.stdin.read())
    s.quit()
except Exception as e:
    sys.exit("Microsoft refused the login or could not be reached:\n  " + str(e))
' "$MAILBOX" || { echo "STOP: nothing was changed."; exit 1; }
echo "    Login works."

echo "3/5 Installing the mail service..."
umask 077
mkdir -p /etc/cosmicvikings-mail
printf '%s' "$PW" > /etc/cosmicvikings-mail/password
unset PW
umask 022
mkdir -p /opt/cosmicvikings-mail
git_ show origin/main:server/mailer.py > /opt/cosmicvikings-mail/mailer.py
cat > /etc/systemd/system/cosmicvikings-mail.service <<'UNIT'
[Unit]
Description=Cosmic Vikings booking mailer
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 /opt/cosmicvikings-mail/mailer.py
LoadCredential=smtp:/etc/cosmicvikings-mail/password
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --quiet cosmicvikings-mail
systemctl restart cosmicvikings-mail
sleep 2
systemctl is-active --quiet cosmicvikings-mail || { echo "STOP: the service did not start:"; journalctl -u cosmicvikings-mail -n 20 --no-pager; exit 1; }

echo "4/5 Connecting it to Nginx..."
cat > /etc/nginx/snippets/cosmicvikings-mail.conf <<'SNIP'
location = /api/book {
    limit_except POST { deny all; }
    client_max_body_size 32k;
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header X-Real-IP $remote_addr;
}
SNIP
if ! grep -q 'snippets/cosmicvikings-mail.conf' "$conf"; then
  backup=/root/cosmicvikings-nginx-before-mail-$(date +%F-%H%M%S)
  cp -a "$conf" "$backup"
  sed -i -E 's|^([[:space:]]*)location / \{|\1include snippets/cosmicvikings-mail.conf;\n&|' "$conf"
  if ! nginx -t; then
    cp -a "$backup" "$conf"
    echo "STOP: Nginx did not accept the change. Your old config has been put back."; exit 1
  fi
fi
nginx -t
systemctl reload nginx

echo "5/5 Updating the website..."
cp -a "$WEB" "/home/azureuser/cosmicvikings-backup-$(date +%F-%H%M%S)"
git_ archive origin/main | tar -x --no-same-owner -C "$WEB"

echo
echo "DONE. Open https://cosmicvikings.com, make a test booking with 'Send by email',"
echo "and check $RECIPIENT."
