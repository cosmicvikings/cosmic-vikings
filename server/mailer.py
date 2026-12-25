#!/usr/bin/env python3
"""Booking mailer for cosmicvikings.com. Standard library only.

Listens on 127.0.0.1:8787 behind Nginx (/api/book) and sends each form
submission to the reservations mailbox over Microsoft 365 SMTP.
The password is supplied by systemd (LoadCredential), never stored in code.
"""
import json, os, re, smtplib, ssl, sys, time
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "smtp.office365.com", 587
MAILBOX = "purchase@cosmicvikings.com"   # sender (SMTP login)
RECIPIENT = "reservations@cosmicvikings.com"   # receives the forms
LISTEN = ("127.0.0.1", 8787)
FORMS = {"booking", "enquiry", "feedback"}
MAX_BODY = 20_000
PER_IP, TOTAL, WINDOW = 6, 120, 3600
_hits = {}


def password():
    with open(os.path.join(os.environ["CREDENTIALS_DIRECTORY"], "smtp"), encoding="utf-8") as f:
        return f.read().rstrip("\r\n")


def connect(pw):
    s = smtplib.SMTP(HOST, PORT, timeout=20)
    s.starttls(context=ssl.create_default_context())
    s.login(MAILBOX, pw)
    return s


def allowed(ip, now):
    for k in list(_hits):
        _hits[k] = [t for t in _hits[k] if now - t < WINDOW]
        if not _hits[k]:
            del _hits[k]
    if len(_hits.get(ip, ())) >= PER_IP or sum(map(len, _hits.values())) >= TOTAL:
        return False
    _hits.setdefault(ip, []).append(now)
    return True


def build(data):
    if not isinstance(data, dict) or data.get("form") not in FORMS:
        raise ValueError("form")
    text = data.get("message")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("message")
    msg = EmailMessage()
    msg["From"] = f"Cosmic Vikings website <{MAILBOX}>"
    msg["To"] = RECIPIENT
    subject = " ".join(str(data.get("subject") or "Website form").split())
    msg["Subject"] = subject[:200]
    reply = str(data.get("email") or "")
    if len(reply) < 255 and re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", reply):
        msg["Reply-To"] = reply
    msg.set_content(text)
    return msg


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def reply(self, code, ok):
        body = json.dumps({"success": ok}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if not 0 < n <= MAX_BODY or "application/json" not in (self.headers.get("Content-Type") or ""):
                raise ValueError("request")
            msg = build(json.loads(self.rfile.read(n)))
        except ValueError:
            return self.reply(400, False)
        if not allowed(self.headers.get("X-Real-IP") or self.client_address[0], time.time()):
            return self.reply(429, False)
        try:
            with connect(password()) as s:
                s.send_message(msg)
        except Exception as e:
            print(f"send failed: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
            return self.reply(502, False)
        self.reply(200, True)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(LISTEN, Handler).serve_forever()
