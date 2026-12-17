#!/usr/bin/env python3
"""Cosmic Vikings admin service: staff login, text/image edits, uploads, history.

Standard library only. Listens on 127.0.0.1 behind Nginx (/admin-api/).

Run the service:   admin.py serve --site /var/www/cosmicvikings --data /var/lib/cosmicvikings-admin
Manage staff:      admin.py adduser NAME | passwd NAME | deluser NAME | users  (same --data)
Local testing:     admin.py serve --site . --data ./.admin-data --dev --port 8124
                   (--dev also serves the website files and allows http cookies)

What it writes (and nothing else):
  <site>/content/site.js   the published edits, loaded by every page
  <site>/uploads/*         images staff uploaded
  <data>/...               users, version history, activity log, chat settings and the
                           Langflow API key (never web-visible, the key is never sent to any browser)
"""
import argparse
import getpass
import hashlib
import hmac
import http.server
import ipaddress
import json
import os
import re
import secrets
import socket
import socketserver
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

MAX_JSON = 1_000_000
MAX_IMAGE = 8_000_000
SESSION_IDLE = 8 * 3600
SESSION_MAX = 12 * 3600
HISTORY_KEEP = 60
KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{1,90}$")
SRC_RE = re.compile(r"^(uploads|photos|assets|media)/[A-Za-z0-9._/-]+$")
USER_RE = re.compile(r"^[A-Za-z0-9._-]{2,32}$")
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
IMAGE_TYPES = [(b"\xff\xd8\xff", "jpg"), (b"\x89PNG\r\n\x1a\n", "png"), (b"GIF8", "gif")]

LOCK = threading.Lock()
SESSIONS = {}          # sha256(token) -> dict(user, csrf, born, seen)
FAILS = {}             # ip or user -> [timestamps]
CFG = {}
CHAT_RATE = {}         # visitor ip -> request timestamps
CHAT_DAY = {"day": "", "n": 0}
CHAT_LOCK = threading.Lock()
CHAT_SLOTS = threading.BoundedSemaphore(6)   # at most 6 questions waiting on Langflow at once
DEFAULT_CHAT = {
    "enabled": False,
    "runUrl": "",
    "name": "Cosmic assistant",
    "greeting": "Hi! I can help with opening hours, menus and bookings. What would you like to know?",
    "suggestions": ["Opening hours", "Where are you?", "Menus", "Book a table"],
    "dailyLimit": 500,
    "icon": "bubble",
    "color": "#f3efe6",
    "iconColor": "#f4436c",
}
CHAT_ICONS = ("bubble", "sparkle", "headset", "help")
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


# ---------------------------------------------------------------- helpers
def now():
    return int(time.time())


def atomic_write(path, data, mode=0o644):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{secrets.token_hex(4)}.tmp")
    tmp.write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))
    os.chmod(tmp, mode)
    os.replace(tmp, path)


def read_json(path, default):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def hash_pw(password, salt=None, iters=240_000):
    salt = salt or secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), iters).hex()
    return {"salt": salt, "hash": h, "iter": iters}


def check_pw(rec, password):
    if not rec:
        hash_pw("x", "00" * 16)  # keep timing similar for unknown users
        return False
    h = hash_pw(password, rec["salt"], rec["iter"])["hash"]
    return hmac.compare_digest(h, rec["hash"])


def audit(user, what):
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} {user} {what}\n"
    with LOCK, open(CFG["data"] / "activity.log", "a", encoding="utf-8") as f:
        f.write(line)


def too_many(key):
    t = now()
    FAILS[key] = [x for x in FAILS.get(key, []) if t - x < 900]
    return len(FAILS[key]) >= 8


# ---------------------------------------------------------------- content
def content_path():
    return CFG["site"] / "content" / "site.js"


def load_content():
    p = CFG["data"] / "content.json"
    c = read_json(p, None)
    if c is None:
        c = {"rev": 0, "text": {}, "img": {}}
    c.setdefault("text", {}), c.setdefault("img", {}), c.setdefault("rev", 0)
    return c


def publish(content):
    """Write the data file and the public script. Caller holds LOCK."""
    atomic_write(CFG["data"] / "content.json", json.dumps(content, ensure_ascii=False, indent=1), 0o600)
    public = {"text": content["text"], "img": content["img"], "chat": public_chat(), "maint": public_maint()}
    js = json.dumps(public, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    atomic_write(content_path(), f"/* written by the admin area: do not edit by hand */\nwindow.CV_CONTENT={js};\n")


def validate(body):
    text, img = body.get("text"), body.get("img")
    if not isinstance(text, dict) or not isinstance(img, dict):
        raise ValueError("Bad content format.")
    if len(text) > 1500 or len(img) > 400:
        raise ValueError("Too many changes in one go.")
    clean_t, clean_i = {}, {}
    for k, v in text.items():
        if not KEY_RE.match(k) or not isinstance(v, str):
            raise ValueError("Bad text entry.")
        if len(v) > 3000:
            raise ValueError("One of the texts is too long (limit 3000 characters).")
        clean_t[k] = CTRL_RE.sub("", v.replace("\r\n", "\n").replace("\r", "\n"))
    for k, v in img.items():
        if not KEY_RE.match(k) or not isinstance(v, dict):
            raise ValueError("Bad image entry.")
        src, alt = v.get("src"), v.get("alt", "")
        if not isinstance(src, str) or not SRC_RE.match(src) or ".." in src:
            raise ValueError("Bad image address.")
        if not (CFG["site"] / src).is_file():
            raise ValueError(f"Image not found: {src}")
        if not isinstance(alt, str) or len(alt) > 300:
            raise ValueError("Image description is too long (limit 300 characters).")
        clean_i[k] = {"src": src, "alt": CTRL_RE.sub("", alt)}
    return clean_t, clean_i


def summarize(old, new):
    t = sum(1 for k in set(old["text"]) | set(new["text"]) if old["text"].get(k) != new["text"].get(k))
    i = sum(1 for k in set(old["img"]) | set(new["img"]) if old["img"].get(k) != new["img"].get(k))
    return t, i


def snapshot(content, user, t, i):
    hist = CFG["data"] / "history"
    hist.mkdir(parents=True, exist_ok=True)
    sid = f"{now()}-{content['rev']}"
    atomic_write(hist / f"{sid}.json", json.dumps({"id": sid, "ts": now(), "user": user, "texts": t, "images": i,
                                                   "text": content["text"], "img": content["img"]}), 0o600)
    for old in sorted(hist.glob("*.json"))[:-HISTORY_KEEP]:
        old.unlink(missing_ok=True)


def history_list():
    out = []
    for p in sorted((CFG["data"] / "history").glob("*.json"), reverse=True):
        h = read_json(p, None)
        if h:
            out.append({k: h.get(k) for k in ("id", "ts", "user", "texts", "images")})
    return out


# ---------------------------------------------------------------- chat settings and relay
def settings_path():
    return CFG["data"] / "settings.json"


def key_path():
    return CFG["data"] / "langflow.key"


def load_chat():
    c = dict(DEFAULT_CHAT)
    c.update((read_json(settings_path(), {}) or {}).get("chat", {}))
    return c


DEFAULT_MAINT = {
    "on": False,
    "title": "We are updating our website",
    "message": "Our website is getting a refresh and will be back shortly. In the meantime you can reach the team on WhatsApp or by email.",
}


def maint_path():
    return CFG["data"] / "maintenance.json"


def load_maint():
    m = dict(DEFAULT_MAINT)
    m.update(read_json(maint_path(), {}) or {})
    m["on"] = bool(m.get("on"))
    return m


def public_maint():
    m = load_maint()
    return {"on": m["on"], "title": m["title"], "message": m["message"]}


def validate_maint(body):
    title = CTRL_RE.sub("", str(body.get("title", "")).strip())
    message = CTRL_RE.sub("", str(body.get("message", "")).strip().replace("\r\n", "\n"))
    if not title or len(title) > 80:
        raise ValueError("Give the notice a short title (up to 80 characters).")
    if not message or len(message) > 600:
        raise ValueError("Write a short message (up to 600 characters).")
    return {"on": bool(body.get("on")), "title": title, "message": message}


def read_key():
    try:
        return key_path().read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def public_chat():
    """The only chat facts a visitor's browser ever receives: no URL, no key."""
    c = load_chat()
    if not c["enabled"]:
        return {"enabled": False}
    # "ai" only says whether the optional Langflow connection is ready; without it the page answers by itself
    return {"enabled": True, "ai": bool(c["runUrl"] and read_key()), "name": c["name"], "greeting": c["greeting"], "suggestions": c["suggestions"],
            "icon": c["icon"], "color": c["color"], "iconColor": c["iconColor"]}


def check_url(url):
    """Only https to a public address (http://127.0.0.1 is allowed in --dev for local testing)."""
    u = urllib.parse.urlparse(url)
    if u.username or u.password or not u.hostname:
        raise ValueError("The Langflow address looks wrong.")
    if u.scheme == "http" and CFG["dev"] and u.hostname in ("127.0.0.1", "localhost"):
        return
    if u.scheme != "https":
        raise ValueError("The Langflow address must start with https://")
    try:
        infos = socket.getaddrinfo(u.hostname, u.port or 443, proto=socket.IPPROTO_TCP)
    except OSError:
        raise ValueError("That Langflow address could not be found.")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        inner = ip
        if ip.version == 6 and ip.ipv4_mapped:
            inner = ip.ipv4_mapped
        elif ip in ipaddress.ip_network("64:ff9b::/96"):      # NAT64: the real address is in the last 32 bits
            inner = ipaddress.ip_address(int(ip) & 0xFFFFFFFF)
        if not (ip.is_global and inner.is_global) or ip.is_multicast:
            raise ValueError("The Langflow address must be a public website address.")


def clean_key(raw):
    """People paste keys from terminals, curl commands and web pages. Tidy the paste instead of refusing it:
    drop a leading 'x-api-key:' label, quote marks, spaces, line breaks and invisible characters."""
    k = str(raw or "")
    k = re.sub(r"[\u200b-\u200f\u2028-\u202f\u2060\ufeff\u00a0]", "", k)
    k = re.sub(r"^\s*(?:--header\s+)?[\"']?\s*x-api-key\s*[:=]\s*", "", k, flags=re.I)
    k = re.sub(r"[\s\"'`\u2018\u2019\u201c\u201d]", "", k)
    if not k:
        return ""
    if len(k) > 500:
        raise ValueError("That is too long to be an API key. Paste only the key itself.")
    if not re.fullmatch(r"[\x21-\x7e]+", k):
        raise ValueError("The API key contains characters that a key cannot have. Copy it again from Langflow.")
    return k


def validate_chat(body):
    c = body.get("chat")
    if not isinstance(c, dict):
        raise ValueError("Bad settings.")
    out = {}
    out["enabled"] = bool(c.get("enabled"))
    url = str(c.get("runUrl", "")).strip().split("?", 1)[0].rstrip("/")
    if url:
        if len(url) > 400:
            raise ValueError("The Langflow address is too long.")
        check_url(url)
    out["runUrl"] = url
    name = CTRL_RE.sub("", str(c.get("name", "")).strip())
    greeting = CTRL_RE.sub("", str(c.get("greeting", "")).strip().replace("\r\n", "\n"))
    if not name or len(name) > 40:
        raise ValueError("Give the assistant a name of up to 40 characters.")
    if not greeting or len(greeting) > 400:
        raise ValueError("The greeting must be 1 to 400 characters.")
    out["name"], out["greeting"] = name, greeting
    out["icon"] = str(c.get("icon", "bubble"))
    if out["icon"] not in CHAT_ICONS:
        raise ValueError("Pick one of the icons shown.")
    for k, label in (("color", "button"), ("iconColor", "icon")):
        v = str(c.get(k, DEFAULT_CHAT[k])).strip()
        if not HEX_RE.match(v):
            raise ValueError(f"The {label} colour is not valid. Use the colour picker.")
        out[k] = v.lower()
    sug = c.get("suggestions", [])
    if not isinstance(sug, list) or len(sug) > 4:
        raise ValueError("Use up to 4 suggested questions.")
    out["suggestions"] = [CTRL_RE.sub("", str(x).strip())[:60] for x in sug if str(x).strip()]
    try:
        out["dailyLimit"] = max(10, min(5000, int(c.get("dailyLimit", 500))))
    except (TypeError, ValueError):
        raise ValueError("The daily limit must be a number.")
    key = clean_key(body.get("apiKey"))               # empty = leave the saved key as it is
    will_have_key = bool(key) or (bool(read_key()) and not body.get("clearKey"))
    return out, key


EXTRACT_PATHS = [
    ("outputs", 0, "outputs", 0, "results", "message", "text"),
    ("outputs", 0, "outputs", 0, "results", "message", "data", "text"),
    ("outputs", 0, "outputs", 0, "outputs", "message", "message"),
    ("outputs", 0, "outputs", 0, "artifacts", "message"),
    ("outputs", 0, "outputs", 0, "messages", 0, "message"),
]


def extract_reply(j):
    for path in EXTRACT_PATHS:
        cur = j
        try:
            for step in path:
                cur = cur[step]
        except (KeyError, IndexError, TypeError):
            continue
        if isinstance(cur, str) and cur.strip():
            return cur.strip()
    return None


def ask_langflow(message, session):
    """Returns (reply, None) or (None, reason). The key is read here and goes nowhere else."""
    c, key = load_chat(), read_key()
    if not c["runUrl"] or not key:
        return None, "Chat is not set up yet (address or API key missing)."
    try:
        check_url(c["runUrl"])
    except ValueError as e:
        return None, str(e)
    payload = json.dumps({"output_type": "chat", "input_type": "chat", "input_value": message, "session_id": session}).encode()
    req = urllib.request.Request(c["runUrl"] + "?stream=false", data=payload, method="POST", headers={
        "Content-Type": "application/json", "x-api-key": key, "User-Agent": "cosmicvikings-chat/1"})
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            raw = r.read(1_000_000)
    except urllib.error.HTTPError as e:
        try:
            body = e.read(400).decode("utf-8", "replace")
        except OSError:
            body = ""
        if e.code in (401, 403) and body.lstrip().lower().startswith("<"):
            return None, ("A web gateway in front of Langflow (nginx / sign-in page) blocked the call before Langflow saw the key. "
                          "This is not a key problem. Ask whoever runs that Langflow server to let the path /api/v1/run/ through the gateway.")
        hint = {401: "Langflow refused the API key (401).", 403: "Langflow refused the API key (403).", 404: "Langflow could not find that flow (404). Check the address.",
                422: "Langflow did not accept the request (422). Check the flow.", 429: "Langflow says too many requests (429)."}.get(e.code, f"Langflow answered with an error ({e.code}).")
        return None, hint
    except (urllib.error.URLError, socket.timeout, TimeoutError, OSError) as e:
        return None, "Could not reach Langflow (it may be down or slow)."
    try:
        reply = extract_reply(json.loads(raw.decode("utf-8", "replace")))
    except ValueError:
        reply = None
    if not reply:
        return None, "Langflow answered, but in a shape this site does not understand."
    return reply[:4000], None


def chat_allowed(ip, limit):
    """Per-visitor and whole-site limits. Returns an error text or None."""
    t = now()
    day = time.strftime("%Y-%m-%d")
    with CHAT_LOCK:
        hits = [x for x in CHAT_RATE.get(ip, []) if t - x < 3600]
        if len([x for x in hits if t - x < 60]) >= 10 or len(hits) >= 60:
            CHAT_RATE[ip] = hits
            return "You are sending messages very quickly. Please wait a minute."
        if CHAT_DAY["day"] != day:
            CHAT_DAY.update(day=day, n=0)
        if CHAT_DAY["n"] >= limit:
            return "The assistant has reached its limit for today. Please use WhatsApp, and we will help you there."
        hits.append(t)
        CHAT_RATE[ip] = hits
        CHAT_DAY["n"] += 1
        if len(CHAT_RATE) > 5000:
            CHAT_RATE.clear()
    return None


# ---------------------------------------------------------------- http
class Handler(http.server.SimpleHTTPRequestHandler):
    server_version = "cv-admin"
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(CFG["site"]), **k)

    def log_message(self, fmt, *args):
        if CFG.get("verbose"):
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    # ---- plumbing
    def ip(self):
        return self.headers.get("X-Real-IP") or self.client_address[0]

    def send_json(self, code, obj, cookie=None):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def body(self, limit):
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = -1
        if n < 0 or n > limit:
            self.close_connection = True
            raise OverflowError
        return self.rfile.read(n) if n else b""

    def cookie_for(self, token, max_age):
        secure = "" if CFG["dev"] else "; Secure"
        return f"cvadmin={token}; HttpOnly; SameSite=Strict; Path=/admin-api/; Max-Age={max_age}{secure}"

    def session(self):
        raw = self.headers.get("Cookie", "")
        m = re.search(r"(?:^|;\s*)cvadmin=([A-Za-z0-9_-]{20,80})", raw)
        if not m:
            return None
        key = hashlib.sha256(m.group(1).encode()).hexdigest()
        s = SESSIONS.get(key)
        t = now()
        if not s or t - s["seen"] > SESSION_IDLE or t - s["born"] > SESSION_MAX:
            SESSIONS.pop(key, None)
            return None
        s["seen"] = t
        s["key"] = key
        return s

    def same_origin(self):
        origin = self.headers.get("Origin")
        if not origin:
            return True
        host = self.headers.get("Host", "")
        return re.sub(r"^https?://", "", origin) == host

    # ---- routing
    def do_GET(self):
        if self.path.startswith("/admin-api/"):
            return self.api("GET")
        if CFG["dev"]:
            return super().do_GET()
        self.send_json(404, {"error": "Not found"})

    def do_HEAD(self):
        if CFG["dev"] and not self.path.startswith("/admin-api/"):
            return super().do_HEAD()
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        self.api("POST")

    def do_PUT(self):
        self.api("PUT")

    def end_headers(self):
        if CFG["dev"]:
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def api(self, method):
        path = self.path.split("?", 1)[0].rstrip("/")
        try:
            return self.route(method, path)
        except OverflowError:
            return self.send_json(413, {"error": "That file is too big."})
        except ValueError as e:
            return self.send_json(400, {"error": str(e)})
        except Exception as e:  # never leak internals
            sys.stderr.write(f"error on {method} {path}: {e!r}\n")
            return self.send_json(500, {"error": "Something went wrong on the server. Please try again."})

    def route(self, method, path):
        if not self.same_origin():
            return self.send_json(403, {"error": "Blocked."})
        if method == "POST" and path == "/admin-api/login":
            return self.login()
        if method == "POST" and path == "/api/chat":
            return self.chat_public()
        s = self.session()
        if not s:
            return self.send_json(401, {"error": "Please sign in."})
        if method != "GET" and self.headers.get("X-CV-CSRF") != s["csrf"]:
            return self.send_json(403, {"error": "Session check failed. Reload the page."})
        user = s["user"]
        if method == "GET" and path == "/admin-api/me":
            return self.send_json(200, {"user": user, "csrf": s["csrf"]})
        if method == "POST" and path == "/admin-api/logout":
            SESSIONS.pop(s["key"], None)
            return self.send_json(200, {"ok": True}, self.cookie_for("", 0))
        if method == "GET" and path == "/admin-api/content":
            with LOCK:
                return self.send_json(200, load_content())
        if method == "PUT" and path == "/admin-api/content":
            return self.save(user)
        if method == "GET" and path == "/admin-api/history":
            return self.send_json(200, {"items": history_list()})
        if method == "GET" and path == "/admin-api/settings":
            return self.settings_get()
        if method == "PUT" and path == "/admin-api/settings":
            return self.settings_put(user)
        if method == "GET" and path == "/admin-api/maintenance":
            return self.send_json(200, load_maint())
        if method == "PUT" and path == "/admin-api/maintenance":
            return self.maint_put(user)
        if method == "POST" and path == "/admin-api/chat-test":
            return self.chat_test(user)
        if method == "POST" and path == "/admin-api/password":
            return self.change_password(s)
        if method == "POST" and path == "/admin-api/restore":
            return self.restore(user)
        if method == "GET" and path == "/admin-api/library":
            return self.library()
        if method == "POST" and path == "/admin-api/upload":
            return self.upload(user)
        self.send_json(404, {"error": "Not found"})

    # ---- actions
    def login(self):
        ip = self.ip()
        data = json.loads(self.body(4096) or b"{}")
        name, pw = str(data.get("user", "")).strip(), str(data.get("password", ""))
        if too_many("ip:" + ip) or too_many("u:" + name.lower()):
            return self.send_json(429, {"error": "Too many attempts. Please wait 15 minutes and try again."})
        users = read_json(CFG["data"] / "users.json", {})
        rec = users.get(name.lower()) if USER_RE.match(name) else None
        if not check_pw(rec, pw):
            FAILS.setdefault("ip:" + ip, []).append(now())
            FAILS.setdefault("u:" + name.lower(), []).append(now())
            audit(name or "?", f"login failed from {ip}")
            time.sleep(0.6)
            return self.send_json(401, {"error": "Wrong name or password."})
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(24)
        SESSIONS[hashlib.sha256(token.encode()).hexdigest()] = {"user": rec.get("display", name), "login": name.lower(), "csrf": csrf, "born": now(), "seen": now()}
        audit(name, f"login from {ip}")
        self.send_json(200, {"user": rec.get("display", name), "csrf": csrf}, self.cookie_for(token, SESSION_MAX))

    def save(self, user):
        body = json.loads(self.body(MAX_JSON))
        text, img = validate(body)
        with LOCK:
            cur = load_content()
            if body.get("rev") != cur["rev"]:
                return self.send_json(409, {"error": "Someone else published changes while you were editing. Reload to see them, then make your change again.", "content": cur})
            new = {"rev": cur["rev"] + 1, "text": text, "img": img}
            t, i = summarize(cur, new)
            publish(new)
            snapshot(new, user, t, i)
        audit(user, f"published rev {new['rev']} ({t} texts, {i} images)")
        self.send_json(200, new)

    def restore(self, user):
        hid = str(json.loads(self.body(4096)).get("id", ""))
        if not re.match(r"^[0-9]+-[0-9]+$", hid):
            raise ValueError("Bad version.")
        h = read_json(CFG["data"] / "history" / f"{hid}.json", None)
        if not h:
            raise ValueError("That version is no longer stored.")
        text, img = validate(h)
        with LOCK:
            cur = load_content()
            new = {"rev": cur["rev"] + 1, "text": text, "img": img}
            t, i = summarize(cur, new)
            publish(new)
            snapshot(new, user + " (restored)", t, i)
        audit(user, f"restored {hid} as rev {new['rev']}")
        self.send_json(200, new)

    def change_password(self, s):
        data = json.loads(self.body(4096) or b"{}")
        cur, new = str(data.get("current", "")), str(data.get("new", ""))
        key = "u:" + s["login"]
        if too_many(key):
            return self.send_json(429, {"error": "Too many attempts. Please wait 15 minutes and try again."})
        with LOCK:
            users = read_json(users_file(), {})
            rec = users.get(s["login"])
            ok = check_pw(rec, cur)
            problem = None
            if not ok:
                FAILS.setdefault(key, []).append(now())
            elif len(new) < 10:
                problem = "The new password must have at least 10 characters."
            elif len(new) > 200:
                problem = "That password is too long."
            elif new == cur:
                problem = "The new password must be different from the old one."
            else:
                rec.update(hash_pw(new))
                atomic_write(users_file(), json.dumps(users, indent=1), 0o600)
        # (audit() takes the same lock, so it must run after the block above)
        if not ok:
            audit(s["user"], "password change refused (wrong current password)")
            return self.send_json(400, {"error": "Your current password is not right."})
        if problem:
            return self.send_json(400, {"error": problem})
        # sign this person out everywhere else
        for k in [k for k, v in SESSIONS.items() if v.get("login") == s["login"] and k != s["key"]]:
            SESSIONS.pop(k, None)
        audit(s["user"], "changed own password")
        self.send_json(200, {"ok": True})

    def settings_view(self):
        c = load_chat()
        key = read_key()
        with CHAT_LOCK:
            used = CHAT_DAY["n"] if CHAT_DAY["day"] == time.strftime("%Y-%m-%d") else 0
        return {"chat": c, "keySaved": bool(key), "keyHint": key[-4:] if len(key) >= 12 else "", "usedToday": used}

    def settings_get(self):
        self.send_json(200, self.settings_view())

    def settings_put(self, user):
        body = json.loads(self.body(MAX_JSON))
        chat, key = validate_chat(body)
        clear = bool(body.get("clearKey"))
        with LOCK:
            atomic_write(settings_path(), json.dumps({"chat": chat}, indent=1), 0o600)
            if clear:
                key_path().unlink(missing_ok=True)
            elif key:
                atomic_write(key_path(), key, 0o600)
            publish(load_content())
        audit(user, f"chat settings saved (chat {'on' if chat['enabled'] else 'off'}" + (", API key replaced" if key and not clear else "") + (", API key removed" if clear else "") + ")")
        self.send_json(200, self.settings_view())

    def maint_put(self, user):
        m = validate_maint(json.loads(self.body(MAX_JSON)))
        with LOCK:
            atomic_write(maint_path(), json.dumps(m, indent=1), 0o600)
            publish(load_content())
        audit(user, "website notice " + ("SWITCHED ON (visitors see the under-construction page)" if m["on"] else "switched off (website is open)"))
        self.send_json(200, m)

    def chat_test(self, user):
        t0 = time.time()
        reply, err = ask_langflow("hello", "cv-admin-test-" + secrets.token_hex(6))
        audit(user, "chat test " + ("worked" if reply else "failed: " + err))
        if err:
            return self.send_json(200, {"ok": False, "error": err})
        self.send_json(200, {"ok": True, "reply": reply[:600], "ms": int((time.time() - t0) * 1000)})

    def chat_public(self):
        data = json.loads(self.body(4096) or b"{}")
        msg = CTRL_RE.sub("", str(data.get("message", ""))).strip()
        sid = str(data.get("session", ""))
        if not msg:
            raise ValueError("Please type a message.")
        if len(msg) > 500:
            raise ValueError("That message is too long. Please keep it under 500 characters.")
        if not public_chat().get("enabled"):
            return self.send_json(503, {"error": "The assistant is not available right now.", "fallback": True})
        if not re.match(r"^[A-Za-z0-9_-]{8,64}$", sid):
            sid = secrets.token_urlsafe(12)
        err = chat_allowed(self.ip(), load_chat()["dailyLimit"])
        if err:
            return self.send_json(429, {"error": err, "fallback": True})
        if not CHAT_SLOTS.acquire(timeout=5):
            return self.send_json(503, {"error": "The assistant is busy. Please try again in a moment.", "fallback": True})
        try:
            reply, why = ask_langflow(msg, "cv-" + sid)
        finally:
            CHAT_SLOTS.release()
        if why:
            sys.stderr.write(f"chat relay problem: {why}\n")
            return self.send_json(503, {"error": "Sorry, I could not answer just now.", "fallback": True})
        self.send_json(200, {"reply": reply})

    def library(self):
        def listing(folder):
            d = CFG["site"] / folder
            files = [p for p in d.glob("*") if p.is_file() and p.suffix.lower() in (".webp", ".jpg", ".jpeg", ".png", ".gif")] if d.is_dir() else []
            return [f"{folder}/{p.name}" for p in sorted(files, key=lambda p: -p.stat().st_mtime)]
        self.send_json(200, {"uploads": listing("uploads"), "photos": listing("photos")})

    def upload(self, user):
        data = self.body(MAX_IMAGE)
        if len(data) < 200:
            raise ValueError("That file looks empty.")
        ext = next((e for sig, e in IMAGE_TYPES if data.startswith(sig)), None)
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            ext = "webp"
        if not ext:
            raise ValueError("Please choose a JPG, PNG or WebP photo.")
        name = f"{secrets.token_hex(8)}.{ext}"
        atomic_write(CFG["site"] / "uploads" / name, data)
        audit(user, f"uploaded {name} ({len(data) // 1024} KB)")
        self.send_json(200, {"src": f"uploads/{name}"})


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


# ---------------------------------------------------------------- commands
def users_file():
    return CFG["data"] / "users.json"


def ask_password(confirm=True):
    pw = getpass.getpass("Password (at least 10 characters; nothing shows while you type): ")
    if len(pw) < 10:
        sys.exit("Too short. Nothing was changed.")
    if confirm and getpass.getpass("Type it again: ") != pw:
        sys.exit("The two passwords differ. Nothing was changed.")
    return pw


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["serve", "adduser", "passwd", "deluser", "users"])
    ap.add_argument("name", nargs="?")
    ap.add_argument("--site", default=".", help="website folder (the Nginx web root)")
    ap.add_argument("--data", required=True, help="private folder for users and history")
    ap.add_argument("--port", type=int, default=8788)
    ap.add_argument("--dev", action="store_true", help="local testing: also serve the website, allow http cookies")
    ap.add_argument("--verbose", action="store_true")
    ap.add_argument("--password-env", help="(testing) read the new password from this environment variable")
    a = ap.parse_args()
    CFG.update(site=Path(a.site).resolve(), data=Path(a.data).resolve(), dev=a.dev, verbose=a.verbose)
    CFG["data"].mkdir(parents=True, exist_ok=True, mode=0o700)
    users = read_json(users_file(), {})

    if a.cmd in ("adduser", "passwd", "deluser") and not (a.name and USER_RE.match(a.name)):
        sys.exit("Give a name of 2 to 32 letters or numbers, for example:  admin.py adduser maria --data ...")
    key = (a.name or "").lower()
    if a.cmd == "adduser":
        if key in users:
            sys.exit("That user already exists. Use passwd to change the password.")
        pw = os.environ[a.password_env] if a.password_env else ask_password()
        users[key] = {**hash_pw(pw), "display": a.name}
        atomic_write(users_file(), json.dumps(users, indent=1), 0o600)
        print(f"Added {a.name}.")
    elif a.cmd == "passwd":
        if key not in users:
            sys.exit("No such user.")
        users[key].update(hash_pw(os.environ[a.password_env] if a.password_env else ask_password()))
        atomic_write(users_file(), json.dumps(users, indent=1), 0o600)
        print(f"Password changed for {a.name}.")
    elif a.cmd == "deluser":
        if users.pop(key, None) is None:
            sys.exit("No such user.")
        atomic_write(users_file(), json.dumps(users, indent=1), 0o600)
        print(f"Removed {a.name}.")
    elif a.cmd == "users":
        print("\n".join(sorted(u.get("display", k) for k, u in users.items())) or "(no users yet)")
    else:
        if not users:
            print("Note: no staff users yet. Add one with:  admin.py adduser NAME --data ...", file=sys.stderr)
        # make sure the public script exists so pages never request a missing file
        with LOCK:
            if not content_path().exists():
                publish(load_content())
        (CFG["site"] / "uploads").mkdir(exist_ok=True)
        srv = Server(("127.0.0.1", a.port), Handler)
        print(f"Admin service on http://127.0.0.1:{a.port}  site={CFG['site']}  data={CFG['data']}", flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
