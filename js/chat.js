/* Cosmic Vikings: "Chat with us" assistant.
   Only runs when the admin area has turned the chat on (content/site.js sets CV_CONTENT.chat.enabled).
   Otherwise the green WhatsApp corner button stays exactly as it is.
   By default it answers from the facts on this website (hours, places, menus, booking), with no outside service.
   If the admin has also connected Langflow (cfg.ai), questions go to /api/chat on our own server, which adds the
   secret key; if that ever fails the built-in answers take over. No key or secret is ever in this file or the browser. */
(function () {
  "use strict";
  var cfg = window.CV_CONTENT && window.CV_CONTENT.chat;
  var fab = document.querySelector("a.fab");
  if (!cfg || !cfg.enabled || !fab) return;

  var WA = fab.href, NAME = cfg.name || "Cosmic assistant";
  var KEY_LOG = "cv-chat-log", KEY_SID = "cv-chat-sid";
  var store = (function () { try { sessionStorage.setItem("cv-t", "1"); sessionStorage.removeItem("cv-t"); return sessionStorage; } catch (e) { return { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }; } })();
  var sid = store.getItem(KEY_SID);
  if (!sid) { sid = "w" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); store.setItem(KEY_SID, sid); }
  var log = [], busy = false;
  try { log = JSON.parse(store.getItem(KEY_LOG) || "[]").slice(-40); } catch (e) { log = []; }

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var SVG_NS = "http://www.w3.org/2000/svg";
  function icon(path, size) {
    var s = document.createElementNS(SVG_NS, "svg"), p = document.createElementNS(SVG_NS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("aria-hidden", "true");
    p.setAttribute("fill", "currentColor"); p.setAttribute("d", path); s.appendChild(p); return s;
  }
  var ICONS = {
    bubble: null,
    sparkle: "M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z",
    headset: "M12 1a9 9 0 00-9 9v7a3 3 0 003 3h3v-8H5v-2a7 7 0 0114 0v2h-4v8h4v1h-6v2h6a3 3 0 003-3V10a9 9 0 00-9-9z",
    help: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"
  };
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var ICON_CHAT = "M12 3C6.5 3 2 6.9 2 11.7c0 2.5 1.2 4.7 3.2 6.3L4.5 21l3.6-1.6c1.2.4 2.5.6 3.9.6 5.5 0 10-3.9 10-8.7S17.5 3 12 3zm-4 9.5a1.3 1.3 0 110-2.6 1.3 1.3 0 010 2.6zm4 0a1.3 1.3 0 110-2.6 1.3 1.3 0 010 2.6zm4 0a1.3 1.3 0 110-2.6 1.3 1.3 0 010 2.6z";
  var ICON_SEND = "M3.4 20.4l17.5-7.5a1 1 0 000-1.8L3.4 3.6a1 1 0 00-1.4 1.2L4 11l9 1-9 1-2 6.2a1 1 0 001.4 1.2z";

  /* the corner button: same place as the WhatsApp one, now opens the chat */
  var btn = h("button", "fab chat-fab");
  btn.type = "button";
  btn.setAttribute("aria-label", "Chat with us"); btn.title = "Chat with us";
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "cvchat");
  btn.appendChild(icon(ICONS[cfg.icon] || ICON_CHAT, 28));
  var bg = HEX.test(cfg.color || "") ? cfg.color : "#f3efe6", fg = HEX.test(cfg.iconColor || "") ? cfg.iconColor : "#f4436c";
  btn.style.setProperty("--cvc-bg", bg); btn.style.setProperty("--cvc-fg", fg);
  fab.replaceWith(btn);

  /* the chat window */
  var panel = h("section", "cvc");
  panel.id = "cvchat"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Chat with " + NAME);
  var head = h("header", "cvc-h"), who = h("div", "cvc-who");
  who.appendChild(h("b", "", NAME)); who.appendChild(h("span", "", cfg.ai ? "AI assistant · replies in seconds" : "Quick answers about Cosmic Vikings"));
  var wa = h("a", "cvc-wa", "WhatsApp"); wa.href = WA; wa.target = "_blank"; wa.rel = "noopener";
  var close = h("button", "cvc-x", "×"); close.type = "button"; close.setAttribute("aria-label", "Close chat");
  head.append(who, wa, close);
  var box = h("div", "cvc-log"); box.setAttribute("role", "log"); box.setAttribute("aria-live", "polite");
  var chips = h("div", "cvc-chips");
  var form = h("form", "cvc-form"), ta = h("textarea"); ta.rows = 1; ta.maxLength = 500; ta.placeholder = "Type your question"; ta.setAttribute("aria-label", "Your message");
  var send = h("button", "cvc-send"); send.type = "submit"; send.setAttribute("aria-label", "Send"); send.appendChild(icon(ICON_SEND, 20));
  form.append(ta, send);
  var note = h("p", "cvc-note");
  note.append(cfg.ai ? "Answers come from an AI and may be wrong. For a booking use " : "Not sure? The team is one tap away. For a booking use ");
  var bk = h("button", "cvc-link", "Book a table"); bk.type = "button"; note.append(bk, " or WhatsApp.");
  panel.append(head, box, chips, form, note);
  panel.style.setProperty("--cvc-fg", fg);
  document.body.appendChild(panel);

  /* safe rendering: plain text, **bold**, https links, "- " bullets. Never innerHTML. */
  var TOKEN = /(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>)\]]+)/g;
  function inline(parent, text) {
    var last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      var t = m[0], a;
      if (t.indexOf("**") === 0) { a = h("strong", "", t.slice(2, -2)); }
      else {
        var md = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(t);
        a = h("a", "", md ? md[1] : t); a.href = md ? md[2] : t; a.target = "_blank"; a.rel = "noopener noreferrer";
      }
      parent.appendChild(a); last = m.index + t.length;
    }
    if (last < text.length) parent.append(text.slice(last));
  }
  function bubble(role, text, extra) {
    var b = h("div", "cvc-m " + (role === "u" ? "u" : "b"));
    String(text).split("\n").forEach(function (line) {
      if (!line.trim()) return;
      var bullet = /^\s*[-*•]\s+(.*)$/.exec(line), row = h("div", bullet ? "li" : "");
      inline(row, bullet ? bullet[1] : line); b.appendChild(row);
    });
    if (extra) b.appendChild(extra);
    box.appendChild(b); box.scrollTop = box.scrollHeight;
    return b;
  }
  function actsNode(acts) {
    if (!acts || !acts.length) return null;
    var w = h("div", "cvc-acts");
    acts.forEach(function (x) {
      var e;
      if (x.book) { e = h("button", "cvc-chip", x.l); e.type = "button"; e.addEventListener("click", function () { var b = document.querySelector(".top [data-book], [data-book]"); if (b) { shut(); b.click(); } }); }
      else { e = h("a", "cvc-chip", x.l); e.href = x.href; if (x.ext) { e.target = "_blank"; e.rel = "noopener"; } }
      w.appendChild(e);
    });
    return w;
  }
  function remember(role, text, acts) { log.push({ r: role, t: text, a: acts || undefined }); log = log.slice(-40); store.setItem(KEY_LOG, JSON.stringify(log)); }
  function waButton() { var a = h("a", "cvc-wabtn", "Chat on WhatsApp"); a.href = WA; a.target = "_blank"; a.rel = "noopener"; return a; }

  function setChips() {
    chips.replaceChildren();
    (cfg.suggestions || []).slice(0, 4).forEach(function (q) {
      var c = h("button", "cvc-chip", q); c.type = "button";
      c.addEventListener("click", function () { ask(q); }); chips.appendChild(c);
    });
  }
  function typing() { var t = h("div", "cvc-m b typing"); t.setAttribute("aria-label", "Typing"); t.append(h("i"), h("i"), h("i")); box.appendChild(t); box.scrollTop = box.scrollHeight; return t; }

  /* ---- built-in answers: facts copied from the pages of this website, no outside service ---- */
  var HOTEL_WTC = "Courtyard by Marriott World Trade Centre, Al Hassabi Street, Jumeirah Garden City, Dubai";
  var HOTEL_BAR = "Courtyard by Marriott Al Barsha, Al Barsha Road, behind Mall of the Emirates, Dubai";
  var VENUES = {
    kitchen: { name: "Cosmic Kitchen", page: "cosmic-kitchen.html", re: /kitchen|restaurant|breakfast|lunch|dinner|curry|curries|tandoor|steak|pasta|seafood/,
      about: "International dining, open around the clock: Indian curries and tandoor grills, pasta, steaks and seafood.",
      hours: "Open 24 hours, every day, at both World Trade Centre and Al Barsha.", where: "World Trade Centre and Al Barsha" },
    sips: { name: "Sips 'N' Taps", page: "sips-n-taps.html", re: /sips|taps|sports? bar|match|football|cricket|f1|formula|darts|draught|cocktail|game/,
      about: "Our sports bar: live football, cricket and F1 on big screens, darts, draught on tap and cocktails.",
      hours: "Weekdays 12:30 pm to 2 am, weekends 12:30 pm to 3 am.", where: "World Trade Centre only" },
    cafe: { name: "Caf-De-Caf", page: "caf-de-caf.html", re: /caf-de-caf|cafe|caf\b|coffee|bakes?|deli|latte|espresso|pastry/,
      about: "Specialty coffee, fresh bakes and light bites in the hotel lobby.",
      hours: "The opening hours are still to be confirmed, please ask the team.", where: "World Trade Centre only" },
    lounge: { name: "The Lounge by Cosmic", page: "the-lounge.html", re: /lounge|shisha|hookah|sheesha|terrace|pool table|skyline/,
      about: "Premium shisha, a full bar and an open-air terrace with the city skyline, plus a pool table.",
      hours: "Every day 12 pm to 3 am.", where: "World Trade Centre only" }
  };
  var ORDER = ["kitchen", "sips", "cafe", "lounge"];
  function norm(s) { return " " + String(s).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim() + " "; }
  function venueIn(q) {
    var n = norm(q).replace(/sips 'n' taps/g, "sips");
    for (var i = 0; i < ORDER.length; i++) if (VENUES[ORDER[i]].re.test(n)) return VENUES[ORDER[i]];
    return null;
  }
  var CFG = window.CV_CONFIG || {};
  function waLink(q) { return (WA.split("?")[0]) + "?text=" + encodeURIComponent(q ? "Hi, I have a question: " + q : "Hi, I have a question"); }
  var A_BOOK = { l: "Book a table", book: true };
  function A_WA(q) { return { l: "Ask on WhatsApp", href: waLink(q), ext: true }; }
  function A_MAIL(q) { return { l: "Email us", href: "mailto:" + (CFG.email || "reservations@cosmicvikings.com") + "?subject=" + encodeURIComponent("Question from the website") + "&body=" + encodeURIComponent(q || ""), ext: true }; }
  function venuePage(v) { return { l: v.name + " page", href: v.page }; }
  function handoff(q, lead) {
    return { t: (lead || "I don't have that detail here, and I don't want to guess.") + " Our team can answer it quickly:", a: [A_WA(q), A_MAIL(q)] };
  }

  function localAnswer(q) {
    var n = norm(q), v = venueIn(q), barsha = /barsha|mall of the emirates|moe\b/.test(n), wtc = /world trade|wtc|jumeirah garden|hassabi/.test(n);
    var has = function (re) { return re.test(n); };
    if (has(/^ (hi|hello|hey|hiya|salam|good (morning|afternoon|evening)|yo)\b/) && n.split(" ").length < 6)
      return { t: "Hello! I can help with opening hours, locations, menus, bookings and events. What would you like to know?" };
    if (has(/\b(thanks|thank you|thx|cheers)\b/)) return { t: "You're welcome! Anything else I can help with?" };
    if (has(/\b(human|person|staff|manager|someone|agent|call me|phone|call|contact|reach|whatsapp|email|e-mail|speak to|talk to)\b/) && !has(/\b(book|reserv)/))
      return { t: "You can reach the team on WhatsApp (" + "+" + (CFG.whatsapp || "971525523152") + ") or by email at " + (CFG.email || "reservations@cosmicvikings.com") + ".", a: [A_WA(""), A_MAIL("")] };
    if (has(/\b(book|booking|reserve|reservation|table|seat)\b/))
      return { t: (v ? "Happy to help you book " + v.name + "." : "Happy to help you book a table.") + " Pick the outlet, day and time in the booking form and it goes straight to the team on WhatsApp or email.", a: [A_BOOK, A_WA("I would like to book a table")] };
    if (v === VENUES.sips && has(/\b(tonight|today|fixture|fixtures|schedule|which match|what match|showing|playing)\b/))
      return handoff(q, "We show live football, cricket and F1, but I can't see tonight's fixtures here.");
    if (has(/\b(event|events|private|party|birthday|corporate|group|function|celebrat|anniversary|engagement|screening)\b/))
      return { t: "We host corporate lunches, birthdays, private parties and match screenings at any outlet. Send the basics and the events team will come back with options.", a: [{ l: "Send an event enquiry", href: "enquire.html" }, A_WA("I am planning an event")] };
    if (has(/\b(feedback|complain|complaint|review|suggestion|experience)\b/))
      return { t: "We would like to hear how it went. It takes a minute and goes straight to the managers.", a: [{ l: "Give feedback", href: "feedback.html" }] };
    if (has(/\b(menu|menus|food|eat|drink|drinks|dishes|cuisine|serve|serves|serving|vegetarian|vegan|halal|price|prices|cost|how much|offer|offers|deal|deals)\b/)) {
      if (has(/\b(price|prices|cost|how much|offer|offers|deal|deals|halal|vegetarian|vegan)\b/)) return handoff(q, "Prices, offers and dietary details change, so I can't promise them here.");
      if (v && v !== VENUES.kitchen) return { t: v.name + ": " + v.about + " The menu is on its page.", a: [venuePage(v), A_BOOK] };
      return { t: "Cosmic Kitchen serves breakfast, lunch, dinner and everything in between, from Indian curries and tandoor grills to pasta, steaks and seafood. Sips 'N' Taps has game-day eats and cocktails, and Caf-De-Caf has coffee and light bites.", a: [{ l: "Food menu (PDF)", href: "menus/cosmic-kitchen-food-menu.pdf" }, { l: "Drinks menu (PDF)", href: "menus/cosmic-kitchen-drinks-menu.pdf" }, { l: "Other menus", href: "sips-n-taps.html#menu" }] };
    }
    if (has(/\b(open|opens|opening|close|closes|closing|hours|timing|timings|time|late|24|until|till|what time|when)\b/)) {
      if (v) {
        var extra = "";
        if (v === VENUES.sips && has(/weekend|friday|saturday|sunday/)) extra = "";
        return { t: "**" + v.name + "** (" + v.where + "): " + v.hours, a: [venuePage(v), A_BOOK] };
      }
      return { t: "Opening hours:\n- **Cosmic Kitchen**: open 24 hours (World Trade Centre and Al Barsha)\n- **Sips 'N' Taps**: weekdays 12:30 pm to 2 am, weekends to 3 am\n- **The Lounge by Cosmic**: 12 pm to 3 am\n- **Caf-De-Caf**: hours to be confirmed", a: [A_BOOK] };
    }
    if (has(/\b(where|address|location|locations|find|directions|direction|map|how to get|near|located|hotel|marriott|metro)\b/) || barsha || wtc) {
      if (barsha && !wtc) return { t: "**Al Barsha** (Cosmic Kitchen only): " + HOTEL_BAR + ".", a: [{ l: "Directions", href: "cosmic-kitchen.html#branches" }] };
      if (wtc && !barsha) return { t: "**World Trade Centre**: " + HOTEL_WTC + ". All four outlets are here.", a: [{ l: "Directions", href: "index.html#visit" }] };
      if (v && v !== VENUES.kitchen) return { t: "**" + v.name + "** is at " + v.where.toLowerCase() + ": " + HOTEL_WTC + ".", a: [venuePage(v)] };
      return { t: "We are in two Courtyard by Marriott hotels in Dubai:\n- **World Trade Centre**: Al Hassabi Street, Jumeirah Garden City (Cosmic Kitchen, Sips 'N' Taps, Caf-De-Caf, The Lounge)\n- **Al Barsha**: Al Barsha Road, behind Mall of the Emirates (Cosmic Kitchen)", a: [{ l: "See maps and directions", href: "index.html#visit" }] };
    }
    if (v) return { t: "**" + v.name + "**: " + v.about + " " + v.hours, a: [venuePage(v), A_BOOK] };
    if (has(/\b(outlets?|venues?|restaurants?|places|what do you have|options|about|who are you|tell me)\b/))
      return { t: "Cosmic Vikings has four outlets across two Courtyard by Marriott hotels in Dubai:\n- **Cosmic Kitchen**: international dining, open 24 hours\n- **Sips 'N' Taps**: sports bar with big screens and cold taps\n- **Caf-De-Caf**: specialty coffee and quick bites\n- **The Lounge by Cosmic**: shisha, a full bar and city views", a: [A_BOOK] };
    return handoff(q);
  }

  function sayLocal(text, t) {
    var r = localAnswer(text);
    setTimeout(function () { t.remove(); bubble("b", r.t, actsNode(r.a)); remember("b", r.t, r.a); busy = false; send.disabled = false; ta.focus(); }, 450);
  }
  function ask(text) {
    text = String(text || "").trim();
    if (!text || busy) return;
    busy = true; ta.value = ""; grow(); send.disabled = true; chips.replaceChildren();
    bubble("u", text); remember("u", text);
    var t = typing();
    if (!cfg.ai) { sayLocal(text, t); return; }
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 60000), fell = false;
    fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, session: sid }), signal: ctl.signal })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.reply) { t.remove(); bubble("b", res.d.reply); remember("b", res.d.reply); }
        else { fell = true; sayLocal(text, t); }
      })
      .catch(function () { fell = true; sayLocal(text, t); })
      .then(function () { clearTimeout(timer); if (!fell) { busy = false; send.disabled = false; ta.focus(); } });
  }

  function grow() { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px"; ta.style.overflowY = ta.scrollHeight > 120 ? "auto" : "hidden"; }
  ta.addEventListener("input", grow);
  ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(ta.value); } });
  form.addEventListener("submit", function (e) { e.preventDefault(); ask(ta.value); });

  var started = false;
  function start() {
    if (started) return; started = true;
    if (log.length) log.forEach(function (m) { bubble(m.r, m.t, actsNode(m.a)); });
    else { bubble("b", cfg.greeting || "Hi! How can I help?"); setChips(); }
  }
  function open() {
    start(); panel.hidden = false; btn.hidden = true; btn.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("cvc-open"); box.scrollTop = box.scrollHeight;
    setTimeout(function () { ta.focus({ preventScroll: true }); }, 30);
  }
  function shut() {
    panel.hidden = true; btn.hidden = false; btn.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("cvc-open"); btn.focus({ preventScroll: true });
  }
  btn.addEventListener("click", open);
  close.addEventListener("click", shut);
  panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); shut(); } });
  bk.addEventListener("click", function () {
    var b = document.querySelector(".top [data-book], [data-book]");
    if (b) { shut(); b.click(); }
  });
})();
