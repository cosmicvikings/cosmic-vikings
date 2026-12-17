/* Cosmic Vikings site editor. Talks to /admin-api/ (server/admin.py). No libraries. */
(function () {
  "use strict";
  var PAGES = [
    ["index.html", "Home"], ["cosmic-kitchen.html", "Cosmic Kitchen"], ["sips-n-taps.html", "Sips 'N' Taps"],
    ["caf-de-caf.html", "Caf-De-Caf"], ["the-lounge.html", "The Lounge by Cosmic"],
    ["enquire.html", "Events and private bookings"], ["feedback.html", "Feedback"]
  ];
  var $ = function (id) { return document.getElementById(id); };
  var csrf = "", user = "";
  var server = { rev: 0, text: {}, img: {} };   // what is live now
  var draft = { text: {}, img: {} };            // what the editor is changing
  var items = [];                               // fields of the page on screen
  var page = PAGES[0][0], frame = $("frame"), frameReady = false, openState = {}, previewTimer = 0;

  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  function sameContent(a, b) { return JSON.stringify(sortObj(a.text)) === JSON.stringify(sortObj(b.text)) && JSON.stringify(sortObj(a.img)) === JSON.stringify(sortObj(b.img)); }
  function sortObj(o) { var r = {}; Object.keys(o || {}).sort().forEach(function (k) { r[k] = o[k]; }); return r; }

  var toastTimer;
  function toast(msg, bad) {
    var t = $("toast");
    t.textContent = msg; t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = "toast"; }, bad ? 6000 : 3200);
  }

  /* ---------------------------------------------------------------- server calls */
  function api(method, path, body, headers) {
    var opt = { method: method, credentials: "same-origin", headers: Object.assign({ "X-CV-CSRF": csrf }, headers || {}) };
    if (body !== undefined) {
      if (body instanceof Blob) opt.body = body;
      else { opt.body = JSON.stringify(body); opt.headers["Content-Type"] = "application/json"; }
    }
    return fetch("/admin-api/" + path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && path !== "login" && !$("app").hidden) { showLogin("Your session ended. Please sign in again."); }
        if (!r.ok) { var e = new Error(data.error || "Something went wrong."); e.status = r.status; e.data = data; throw e; }
        return data;
      });
    });
  }

  /* ---------------------------------------------------------------- sign in / out */
  function showLogin(msg) {
    $("app").hidden = true; $("login").hidden = false; $("lErr").textContent = msg || "";
    $("lPass").value = ""; (($("lUser").value ? $("lPass") : $("lUser"))).focus();
  }
  $("loginForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    $("lBtn").disabled = true; $("lErr").textContent = "";
    api("POST", "login", { user: $("lUser").value, password: $("lPass").value }).then(function (d) {
      csrf = d.csrf; user = d.user; start();
    }).catch(function (e) { $("lErr").textContent = e.message; }).then(function () { $("lBtn").disabled = false; });
  });
  $("outBtn").addEventListener("click", function () {
    if (isDirty() && !confirm("You have changes that are not published. Sign out and lose them?")) return;
    api("POST", "logout", {}).catch(function () {}).then(function () { draft = clone(server); showLogin(""); });
  });

  function start() {
    $("login").hidden = true; $("app").hidden = false; $("who").textContent = user;
    api("GET", "content").then(function (c) {
      server = c; draft = { text: clone(c.text), img: clone(c.img) };
      var sel = $("pageSel");
      if (!sel.options.length) PAGES.forEach(function (p) { sel.appendChild(h("option", { value: p[0], text: p[1] })); });
      loadPage(sel.value || PAGES[0][0]);
      updateState();
    }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------------------------------------------------------------- reading a page */
  function norm(s) { return s.replace(/\s+/g, " ").replace(/ ?\n ?/g, "\n").trim(); }
  function textOf(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll("br").forEach(function (b) { b.replaceWith("\n"); });
    return norm(c.textContent.replace(/\n/g, "\u0001")).replace(/\u0001/g, "\n").replace(/ ?\n ?/g, "\n");
  }
  var TEXT_LABELS = { tkind: "Small label", tname: "Name", tline: "Short description", when: "Time of day", pk: "Small label", pt: "Card title", pl: "Card text", lede: "Intro text", lact: "Note", fh: "Footer heading", fmark: "Company name", legal: "Copyright line", num: "Value" };
  function labelFor(el) {
    var t = el.tagName.toLowerCase(), cls = (el.getAttribute("class") || "").split(/\s+/), i;
    for (i = 0; i < cls.length; i++) if (TEXT_LABELS[cls[i]] && !(t === "td" && cls[i] === "num")) return TEXT_LABELS[cls[i]];
    if (t === "h1") return "Main title";
    if (t === "h2") return "Section heading";
    if (t === "h3" || t === "h4") return "Sub-heading";
    if (t === "figcaption") return "Photo caption";
    if (t === "td" || t === "th") {
      var row = el.closest("tr"), first = row && row.children[0];
      if (first && first !== el) return "Table: " + textOf(first).slice(0, 40);
      return "Table cell";
    }
    if (t === "a") return el.classList.contains("btn") ? "Button text" : "Link text";
    if (t === "li") return "List item";
    if (t === "p") return "Paragraph";
    return "Text";
  }
  function sectionOf(el) {
    var s = el.closest("section,footer,main");
    if (!s) return { id: "main", title: "Page" };
    var id = s.tagName === "FOOTER" ? "footer" : (s.id || (s.className || "").split(/\s+/).join("-") || "section");
    var title = s.getAttribute("aria-label");
    if (s.tagName === "FOOTER") title = "Footer";
    if (!title) { var hd = s.querySelector("h1,h2"); title = hd ? textOf(hd).replace(/\n/g, " ") : ""; }
    var NICE = { hero: "Top of the page", plan: "Events and feedback cards", visit: "Find us", day: "Morning to late", about: "About", menu: "Menu", info: "Locations and hours", also: "Other venues" };
    var cls = (s.className || "").split(/\s+/);
    if (cls.indexOf("hero") >= 0 || cls.indexOf("vhero") >= 0) title = "Top of the page";
    if (!title) for (var c = 0; c < cls.length; c++) if (NICE[cls[c]]) { title = NICE[cls[c]]; break; }
    if (!title) title = "Section";
    return { id: id, title: title.length > 54 ? title.slice(0, 52) + "…" : title };
  }
  function readPage(html) {
    var doc = new DOMParser().parseFromString(html, "text/html"), out = [];
    doc.querySelectorAll("[data-e],img[data-i]").forEach(function (el) {
      var sec = sectionOf(el), isImg = el.tagName === "IMG", key = el.getAttribute(isImg ? "data-i" : "data-e");
      out.push(isImg ? { key: key, img: true, sec: sec, label: "Photo: " + (el.getAttribute("alt") || "no description").slice(0, 50),
        src: el.getAttribute("src"), alt: el.getAttribute("alt") || "", w: +el.getAttribute("width") || 0, hgt: +el.getAttribute("height") || 0 }
        : { key: key, sec: sec, label: labelFor(el), orig: textOf(el) });
    });
    return out;
  }
  function loadPage(file) {
    page = file; frameReady = false; $("pageSel").value = file;
    $("fields").replaceChildren(h("p", { class: "none", text: "Loading…" }));
    fetch("../" + file, { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (html) {
      items = readPage(html); openState = {}; render();
      frame.src = "../" + file + "?cvpreview";
    }).catch(function () { $("fields").replaceChildren(h("p", { class: "none", text: "Could not load this page." })); });
  }
  $("pageSel").addEventListener("change", function () {
    loadPage(this.value);
  });

  /* ---------------------------------------------------------------- the field list */
  function curText(f) { return Object.prototype.hasOwnProperty.call(draft.text, f.key) ? draft.text[f.key] : f.orig; }
  function curImg(f) { return draft.img[f.key] || { src: f.src, alt: f.alt }; }
  function changed(f) { return f.img ? !!draft.img[f.key] : Object.prototype.hasOwnProperty.call(draft.text, f.key); }
  function rowsFor(v) { return Math.min(8, Math.max(1, Math.ceil(v.length / 44) + (v.match(/\n/g) || []).length)); }

  function render() {
    var box = $("fields"), side = $("side"), top = side.scrollTop, groups = [], map = {};
    items.forEach(function (f) {
      var g = map[f.sec.id];
      if (!g) { g = map[f.sec.id] = { id: f.sec.id, title: f.sec.title, list: [] }; groups.push(g); }
      g.list.push(f);
    });
    box.replaceChildren();
    if (!groups.length) box.appendChild(h("p", { class: "none", text: "Nothing on this page can be edited yet." }));
    groups.forEach(function (g, gi) {
      var det = h("details", { class: "sec", "data-sec": g.id });
      if (openState[g.id] === undefined) openState[g.id] = gi === 0;
      det.open = openState[g.id];
      det.addEventListener("toggle", function () { openState[g.id] = det.open; });
      det.appendChild(h("summary", {}, g.title, h("span", { class: "n", text: g.list.length + (g.list.length === 1 ? " item" : " items") })));
      var body = h("div", { class: "body" });
      g.list.forEach(function (f) { body.appendChild(f.img ? imageField(f) : textField(f)); });
      det.appendChild(body);
      box.appendChild(det);
    });
    side.scrollTop = top;
    applySearch();
  }

  function labelRow(f, el) {
    var rs = h("button", { class: "rs", type: "button", text: "Put back original", onclick: function () {
      if (f.img) delete draft.img[f.key]; else delete draft.text[f.key];
      var fresh = f.img ? imageField(f) : textField(f); el.replaceWith(fresh); touched();
    } });
    rs.hidden = !changed(f);
    return h("div", { class: "fl" }, h("span", { text: f.label }), rs);
  }
  function mark(el, f) {
    el.classList.toggle("chg", changed(f));
    var rs = el.querySelector(".rs"); if (rs) rs.hidden = !changed(f);
  }

  function textField(f) {
    var el = h("div", { class: "f", "data-key": f.key, "data-find": (f.label + " " + f.orig).toLowerCase() });
    var ta = h("textarea", { rows: rowsFor(curText(f)), "aria-label": f.label, maxlength: 3000 });
    ta.value = curText(f);
    ta.addEventListener("input", function () {
      ta.rows = rowsFor(ta.value);
      var v = ta.value.replace(/\r/g, "");
      if (v === f.orig) delete draft.text[f.key]; else draft.text[f.key] = v;
      mark(el, f); touched();
    });
    ta.addEventListener("focus", function () { toFrame({ type: "cv-focus", key: f.key }); });
    el.appendChild(labelRow(f, el)); el.appendChild(ta); mark(el, f);
    return el;
  }

  function imageField(f) {
    var el = h("div", { class: "f", "data-key": f.key, "data-find": (f.label + " " + f.alt).toLowerCase() });
    var cur = curImg(f);
    var thumb = h("img", { class: "thumb", src: "../" + cur.src, alt: "" });
    var alt = h("textarea", { rows: 1, maxlength: 300, "aria-label": "Description of the photo (for people who cannot see it)" });
    alt.value = cur.alt;
    function setDraft(src, text) {
      if (src === f.src && text === f.alt) delete draft.img[f.key]; else draft.img[f.key] = { src: src, alt: text };
      mark(el, f); touched();
    }
    alt.addEventListener("input", function () { setDraft(curImg(f).src, alt.value); });
    alt.addEventListener("focus", function () { toFrame({ type: "cv-focus", key: f.key }); });
    function use(src) { thumb.src = "../" + src; setDraft(src, alt.value); }
    var file = h("input", { type: "file", accept: "image/*", hidden: true });
    file.addEventListener("change", function () { if (file.files[0]) upload(file.files[0], btnUp, use); file.value = ""; });
    var btnUp = h("button", { class: "btn ghost", type: "button", text: "Upload a new photo", onclick: function () { file.click(); } });
    var shape = f.w && f.hgt ? (f.w / f.hgt > 1.2 ? "wide (landscape)" : f.w / f.hgt < 0.85 ? "tall (portrait)" : "square-ish") : "";
    el.appendChild(labelRow(f, el));
    el.appendChild(h("div", { class: "imgrow" }, thumb, h("div", {},
      h("div", { class: "imgbtns" }, btnUp, h("button", { class: "btn ghost", type: "button", text: "Pick from library", onclick: function () { library(use); } }), file),
      h("label", {}, h("span", { class: "hint", text: "Photo description (read aloud for blind visitors, also helps Google)" }), alt),
      shape ? h("p", { class: "hint", text: "Works best with a " + shape + " photo like this one." }) : null)));
    mark(el, f);
    return el;
  }

  function applySearch() {
    var q = $("search").value.trim().toLowerCase();
    document.querySelectorAll("#fields .sec").forEach(function (sec) {
      var any = false;
      sec.querySelectorAll(".f").forEach(function (f) {
        var ta = f.querySelector("textarea"), hay = (f.getAttribute("data-find") || "") + " " + (ta ? ta.value.toLowerCase() : "");
        var show = !q || hay.indexOf(q) >= 0; f.hidden = !show; any = any || show;
      });
      sec.hidden = !any;
      if (q && any) sec.open = true;
    });
  }
  $("search").addEventListener("input", applySearch);

  /* ---------------------------------------------------------------- preview */
  function toFrame(msg) { if (frame.contentWindow && frameReady) frame.contentWindow.postMessage(msg, location.origin); }
  function sendDraft() { toFrame({ type: "cv-preview", content: { text: draft.text, img: draft.img } }); }
  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || ev.source !== frame.contentWindow || !ev.data) return;
    if (ev.data.type === "cv-ready") { frameReady = true; sendDraft(); }
    if (ev.data.type === "cv-pick") pick(ev.data.key);
  });
  function pick(key) {
    var el = document.querySelector('#fields .f[data-key="' + key.replace(/"/g, "") + '"]');
    if (!el) return;
    var sec = el.closest(".sec"); sec.hidden = false; sec.open = true; el.hidden = false;
    document.querySelectorAll("#fields .pick").forEach(function (n) { n.classList.remove("pick"); });
    el.classList.add("pick"); el.scrollIntoView({ block: "center", behavior: "smooth" });
    var t = el.querySelector("textarea"); if (t) t.focus({ preventScroll: true });
    setTimeout(function () { el.classList.remove("pick"); }, 2500);
  }
  document.querySelectorAll(".seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".seg button").forEach(function (x) { x.classList.toggle("on", x === b); });
      frame.style.width = b.getAttribute("data-w");
    });
  });

  /* ---------------------------------------------------------------- unsaved changes, publish */
  function isDirty() { return !sameContent(draft, server); }
  function counts() {
    var t = 0, i = 0;
    Object.keys(Object.assign({}, draft.text, server.text)).forEach(function (k) { if (draft.text[k] !== server.text[k]) t++; });
    Object.keys(Object.assign({}, draft.img, server.img)).forEach(function (k) { if (JSON.stringify(draft.img[k]) !== JSON.stringify(server.img[k])) i++; });
    return [t, i];
  }
  function updateState() {
    var d = isDirty(), c = counts(), s = $("state");
    $("pubBtn").disabled = !d; $("discardBtn").disabled = !d;
    if (d) { s.className = "state dirty"; s.textContent = "Not published yet: " + c[0] + " text" + (c[0] === 1 ? "" : "s") + ", " + c[1] + " photo" + (c[1] === 1 ? "" : "s") + " changed"; }
    else { s.className = "state ok"; s.textContent = "Everything shown is live on the website"; }
  }
  function touched() { updateState(); clearTimeout(previewTimer); previewTimer = setTimeout(sendDraft, 120); }
  window.addEventListener("beforeunload", function (ev) { if (!$("app").hidden && isDirty()) { ev.preventDefault(); ev.returnValue = ""; } });

  $("pubBtn").addEventListener("click", function () {
    var btn = this; btn.disabled = true; btn.textContent = "Publishing…";
    api("PUT", "content", { rev: server.rev, text: draft.text, img: draft.img }).then(function (c) {
      server = c; draft = { text: clone(c.text), img: clone(c.img) }; toast("Published. The website is updated.");
    }).catch(function (e) {
      if (e.status === 409 && e.data.content) {
        // Someone else published first: keep my edits on top of their version.
        var theirs = e.data.content, mine = { text: clone(theirs.text), img: clone(theirs.img) };
        Object.keys(Object.assign({}, draft.text, server.text)).forEach(function (k) {
          if (draft.text[k] === server.text[k]) return;
          if (k in draft.text) mine.text[k] = draft.text[k]; else delete mine.text[k];
        });
        Object.keys(Object.assign({}, draft.img, server.img)).forEach(function (k) {
          if (JSON.stringify(draft.img[k]) === JSON.stringify(server.img[k])) return;
          if (k in draft.img) mine.img[k] = draft.img[k]; else delete mine.img[k];
        });
        server = theirs; draft = mine;
        toast("Someone else published while you were editing. Their changes are included; your edits are still here. Press Publish again.", true);
      } else toast(e.message, true);
    }).then(function () { btn.textContent = "Publish"; render(); updateState(); sendDraft(); });
  });
  $("discardBtn").addEventListener("click", function () {
    if (!confirm("Throw away everything you changed since the last Publish?")) return;
    draft = { text: clone(server.text), img: clone(server.img) }; render(); updateState(); sendDraft();
  });

  /* ---------------------------------------------------------------- photos */
  function resize(file) {
    if (!/^image\//.test(file.type)) return Promise.reject(new Error("Please choose a photo (JPG, PNG or WebP)."));
    return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { throw new Error("That photo could not be opened. Try a JPG or PNG."); }).then(function (bmp) {
      var max = 2000, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      function enc(type, q) { return new Promise(function (res) { c.toBlob(res, type, q); }); }
      return enc("image/webp", 0.85).then(function (b) { return b && b.type === "image/webp" ? b : enc("image/jpeg", 0.88); }).then(function (b) {
        return b.size > 7.5e6 ? enc("image/jpeg", 0.7) : b;
      });
    });
  }
  function upload(file, btn, done) {
    var old = btn.textContent; btn.disabled = true; btn.textContent = "Uploading…";
    resize(file).then(function (blob) { return api("POST", "upload", blob, { "Content-Type": blob.type }); })
      .then(function (r) { done(r.src); toast("Photo added. Press Publish when you are happy."); })
      .catch(function (e) { toast(e.message, true); })
      .then(function () { btn.disabled = false; btn.textContent = old; });
  }
  function library(done) {
    var dlg = $("libDlg"), body = $("libBody");
    body.replaceChildren(h("p", { class: "none", text: "Loading…" })); dlg.showModal();
    api("GET", "library").then(function (r) {
      body.replaceChildren();
      [["Uploaded by the team", r.uploads], ["Website photos", r.photos]].forEach(function (g) {
        if (!g[1].length) return;
        body.appendChild(h("h3", { text: g[0] }));
        g[1].forEach(function (src) {
          body.appendChild(h("button", { type: "button", "aria-label": src, onclick: function () { dlg.close(); done(src); } }, h("img", { src: "../" + src, alt: "", loading: "lazy" })));
        });
      });
    }).catch(function (e) { dlg.close(); toast(e.message, true); });
  }

  /* ---------------------------------------------------------------- history */
  $("histBtn").addEventListener("click", function () {
    var dlg = $("histDlg"), list = $("histList");
    list.replaceChildren(h("li", { text: "Loading…" })); dlg.showModal();
    api("GET", "history").then(function (r) {
      list.replaceChildren();
      if (!r.items.length) list.appendChild(h("li", { text: "Nothing published yet." }));
      r.items.forEach(function (it, i) {
        var when = new Date(it.ts * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
        list.appendChild(h("li", {}, h("div", {}, h("b", { text: when }), h("small", { text: it.user + " · " + it.texts + " text" + (it.texts === 1 ? "" : "s") + ", " + it.images + " photo" + (it.images === 1 ? "" : "s") + " changed" + (i === 0 ? " · latest" : "") })),
          i === 0 ? null : h("button", { class: "btn ghost", type: "button", text: "Restore", onclick: function () {
            var warn = isDirty() ? "\n\nYour unpublished changes will be lost." : "";
            if (!confirm("Put the website back to how it was on " + when + "?" + warn)) return;
            api("POST", "restore", { id: it.id }).then(function (c) {
              server = c; draft = { text: clone(c.text), img: clone(c.img) }; dlg.close(); render(); updateState(); sendDraft(); toast("Restored. The website is updated.");
            }).catch(function (e) { toast(e.message, true); });
          } })));
      });
    }).catch(function (e) { dlg.close(); toast(e.message, true); });
  });
  document.querySelectorAll("dialog [data-close]").forEach(function (b) { b.addEventListener("click", function () { b.closest("dialog").close(); }); });
  document.querySelectorAll("dialog").forEach(function (d) { d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); });

  /* ---------------------------------------------------------------- change password */
  $("pwBtn").addEventListener("click", function () {
    $("pwForm").reset(); $("pwErr").textContent = ""; $("pwDlg").showModal(); $("pwCur").focus();
  });
  $("pwForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("pwErr"), a = $("pwNew").value;
    err.textContent = "";
    if (a.length < 10) { err.textContent = "The new password needs at least 10 characters."; return; }
    if (a !== $("pwNew2").value) { err.textContent = "The two new passwords are not the same."; return; }
    $("pwSave").disabled = true;
    api("POST", "password", { current: $("pwCur").value, new: a }).then(function () {
      $("pwDlg").close(); $("pwForm").reset(); toast("Password changed.");
    }).catch(function (e) { err.textContent = e.message; }).then(function () { $("pwSave").disabled = false; });
  });

  /* ---------------------------------------------------------------- go */
  api("GET", "me").then(function (d) { csrf = d.csrf; user = d.user; start(); }).catch(function () { showLogin(""); });
})();
