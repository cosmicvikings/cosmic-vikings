#!/usr/bin/env python3
"""Mark the text and images staff may change in the admin area.

Adds  data-e="page.section.N"  to every plain-text element (headings, paragraphs,
captions, table cells, short labels) and  data-i="page.section.N"  to every <img>
in the page body. Nothing else in the HTML changes.

Safe to run again after you add new text or photos: existing keys are kept and
only new elements get new numbers.

    py tools/tag-editable.py            # tag every page
    py tools/tag-editable.py --check    # report only, change nothing
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["index", "cosmic-kitchen", "sips-n-taps", "caf-de-caf", "the-lounge", "enquire", "feedback"]

TEXT_TAGS = {"h1", "h2", "h3", "h4", "p", "li", "td", "figcaption", "span", "a", "strong", "em", "small", "div", "time", "dt", "dd", "blockquote", "th"}
SKIP_INSIDE = {"header", "dialog", "script", "style", "noscript", "svg", "nav", "select", "textarea", "button", "label", "form", "template"}
SKIP_ATTRS = {"data-wa-text", "data-mail-text", "data-today", "data-if", "data-book", "aria-hidden", "hidden"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
KEY_RE = re.compile(r'data-(?:e|i)="([a-z0-9._-]+)"')


def section_name(tag, attrs):
    a = dict(attrs)
    if tag == "footer":
        return "footer"
    if tag == "main":
        return "main"
    cls = (a.get("class") or "").split()
    return (a.get("id") or (cls[-1] if cls and cls[0] == "band" and len(cls) > 1 else cls[0] if cls else "") or "section").lower()


class Scan(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.lines = [0]
        for ln in src.split("\n"):
            self.lines.append(self.lines[-1] + len(ln) + 1)
        self.stack, self.found, self.sections = [], [], []

    def off(self):
        l, c = self.getpos()
        return self.lines[l - 1] + c

    def handle_starttag(self, tag, attrs):
        raw = self.get_starttag_text()
        names = {k for k, _ in attrs}
        if self.stack and tag != "br":
            self.stack[-1]["kids"] = True
        if tag == "img":
            src = dict(attrs).get("src") or ""
            if not src.startswith("data:") and not self.blocked() and "data-i" not in names:
                self.found.append(("i", self.off(), tag, self.sec()))
            return
        if tag in VOID:
            return
        if tag in ("section", "main", "footer", "header"):
            self.sections.append(section_name(tag, attrs))
        self.stack.append({"tag": tag, "attrs": attrs, "names": names, "kids": False, "text": "", "off": self.off(), "has_e": "data-e" in names})

    def handle_data(self, data):
        if self.stack:
            self.stack[-1]["text"] += data

    def handle_entityref(self, name):
        self.handle_data("&")

    def handle_charref(self, name):
        self.handle_data("&")

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        while self.stack and self.stack[-1]["tag"] != tag:
            self.stack.pop()
        if not self.stack:
            return
        e = self.stack.pop()
        if tag in ("section", "main", "footer", "header") and self.sections:
            self.sections.pop()
        if (e["tag"] in TEXT_TAGS and not e["kids"] and not e["has_e"] and not (e["names"] & SKIP_ATTRS)
                and not self.blocked() and re.search(r"[A-Za-z0-9À-ɏ]{2}", e["text"])):
            self.found.append(("e", e["off"], e["tag"], self.sec_for_close()))

    def blocked(self):
        return any(s["tag"] in SKIP_INSIDE or (s["names"] & {"aria-hidden", "hidden", "data-if"}) for s in self.stack)

    def sec(self):
        return self.sections[-1] if self.sections else "main"

    sec_for_close = sec


def process(page, write):
    path = ROOT / f"{page}.html"
    src = path.read_text(encoding="utf-8")
    counters = {}
    for k in KEY_RE.findall(src):
        parts = k.split(".")
        if len(parts) >= 3 and parts[-1].isdigit():
            bucket = ".".join(parts[:-1])
            counters[bucket] = max(counters.get(bucket, 0), int(parts[-1]))
    scan = Scan(src)
    scan.feed(src)
    scan.close()
    inserts = []
    for kind, off, tag, sec in scan.found:
        sec = re.sub(r"[^a-z0-9-]", "", sec) or "main"
        bucket = f"{page}.{sec}" + (".img" if kind == "i" else "")
        counters[bucket] = counters.get(bucket, 0) + 1
        attr = "data-e" if kind == "e" else "data-i"
        pos = off + 1 + len(tag)
        assert src[off] == "<" and src[off + 1:pos].lower() == tag, (page, off, tag)
        inserts.append((pos, f' {attr}="{bucket}.{counters[bucket]}"'))
    if write and inserts:
        out = src
        for pos, text in sorted(inserts, reverse=True):
            out = out[:pos] + text + out[pos:]
        path.write_text(out, encoding="utf-8", newline="")
    return len(inserts), len(KEY_RE.findall(src))


if __name__ == "__main__":
    write = "--check" not in sys.argv
    for p in PAGES:
        new, old = process(p, write)
        print(f"{p + '.html':22} already tagged: {old:3}   {'added' if write else 'would add'}: {new}")
