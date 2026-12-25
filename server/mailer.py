#!/usr/bin/env python3
"""Booking mailer for cosmicvikings.com. Standard library only.

Listens on 127.0.0.1:8787 behind Nginx (/api/book) and sends each form
submission to the reservations mailbox over Microsoft 365 SMTP.
The password is supplied by systemd (LoadCredential), never stored in code.
"""
import html, json, os, re, smtplib, ssl, sys, time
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


def s(v, n=300):
    return html.escape(" ".join(str(v if v is not None else "").split())[:n])


def num(v):
    try:
        return f"{int(float(v)):,}"
    except (TypeError, ValueError):
        return s(v, 20)


def booking_html(d):
    rows = [("Date", "Thursday 31 December 2026"), ("Time slot", s(d.get("slot"))),
            ("Package", s(d.get("package"))), ("Guests", num(d.get("guests"))),
            ("Name", s(d.get("name"))), ("Mobile", s(d.get("mobile"))), ("Email", s(d.get("email")))]
    if d.get("notes"):
        rows.append(("Notes", s(d.get("notes"), 500)))
    tr = "".join(
        f'<tr><td style="padding:9px 0;color:#8a8f98;font-size:13px;width:110px;border-bottom:1px solid #eee">{k}</td>'
        f'<td style="padding:9px 0;color:#16161d;font-size:15px;font-weight:600;border-bottom:1px solid #eee">{v}</td></tr>'
        for k, v in rows)
    cell = '<td style="padding:14px;text-align:center"><div style="font-size:11px;color:#8a8f98">{}</div><div style="font-size:18px;font-weight:800;color:{}">AED {}</div></td>'
    money = (cell.format("TOTAL", "#16161d", num(d.get("total")))
             + cell.format("DEPOSIT (50%)", "#e0197d", num(d.get("deposit")))
             + cell.format("BALANCE AT VENUE", "#16161d", num(d.get("balance"))))
    return f"""<!doctype html><html><body style="margin:0;background:#f3f1f7;font-family:Segoe UI,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#1b1038;padding:26px 28px;color:#fff">
<div style="font-size:12px;letter-spacing:2px;color:#ff4fa3;font-weight:700">NEW BOOKING REQUEST</div>
<div style="font-size:24px;font-weight:800;margin-top:6px">Sips 'N' Taps, New Year's Eve</div>
<div style="font-size:14px;color:#cfc8e8;margin-top:4px">Courtyard by Marriott &middot; 31 December 2026</div></td></tr>
<tr><td style="padding:22px 28px 6px"><table width="100%" cellpadding="0" cellspacing="0">{tr}</table></td></tr>
<tr><td style="padding:14px 28px"><table width="100%" cellpadding="0" cellspacing="0" style="background:#faf7ff;border-radius:10px"><tr>{money}</tr></table></td></tr>
<tr><td style="padding:4px 28px 24px;font-size:13px;color:#555">
<b style="color:#b45309">Deposit not paid yet.</b> The guest has just tapped Reserve my table and is going to the payment page. Match the payment in N-Genius before confirming the table.<br><br>
Reply to this email to reach the guest directly.</td></tr>
</table></td></tr></table></body></html>"""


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
    if data["form"] == "booking" and data.get("slot"):
        msg.add_alternative(booking_html(data), subtype="html")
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
