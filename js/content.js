/* Cosmic Vikings: shows the text and images staff changed in the admin area.
   content/site.js (written by the admin, never by hand) sets window.CV_CONTENT:
     { text: { "index.hero.2": "New wording" }, img: { "index.venues.img.1": { src: "uploads/abc.webp", alt: "..." } } }
   Anything not listed keeps the wording and photo written in the page itself.
   Also powers the live preview inside /admin/ (same-origin pages only). */
(function () {
  "use strict";
  var SAFE_SRC = /^(uploads|photos|assets|media)\/[A-Za-z0-9._\/-]+$/;

  function setText(el, value) {
    while (el.firstChild) el.removeChild(el.firstChild);
    String(value).split("\n").forEach(function (line, i) {
      if (i) el.appendChild(document.createElement("br"));
      el.appendChild(document.createTextNode(line));
    });
  }

  function apply(c) {
    c = c || {};
    var text = c.text || {}, img = c.img || {};
    document.querySelectorAll("[data-e]").forEach(function (el) {
      var k = el.getAttribute("data-e");
      if (el.__cvOrig === undefined) {
        if (!Object.prototype.hasOwnProperty.call(text, k)) return;
        el.__cvOrig = el.innerHTML;
      }
      if (Object.prototype.hasOwnProperty.call(text, k) && typeof text[k] === "string") setText(el, text[k]);
      else el.innerHTML = el.__cvOrig;
    });
    document.querySelectorAll("img[data-i]").forEach(function (el) {
      var k = el.getAttribute("data-i"), v = img[k];
      if (el.__cvOrig === undefined) {
        if (!v) return;
        el.__cvOrig = { src: el.getAttribute("src"), alt: el.getAttribute("alt") || "" };
      }
      var o = el.__cvOrig;
      if (v && typeof v.src === "string" && SAFE_SRC.test(v.src) && v.src.indexOf("..") < 0) {
        el.removeAttribute("srcset");
        el.setAttribute("src", v.src);
      } else el.setAttribute("src", o.src);
      el.setAttribute("alt", v && typeof v.alt === "string" ? v.alt : o.alt);
    });
  }

  apply(window.CV_CONTENT);

  /* "Under construction" notice, switched on and off in the admin (Website status).
     Never shown inside the admin preview, nor in a tab opened with ?cvstaff. */
  (function () {
    var m = window.CV_CONTENT && window.CV_CONTENT.maint;
    var inPreview = window.parent !== window && /[?&]cvpreview\b/.test(location.search);
    var force = inPreview && /[?&]cvnotice\b/.test(location.search);      /* the small preview inside Website status */
    if (!m || (!m.on && !force)) return;
    var staff = false;
    try { if (/[?&]cvstaff\b/.test(location.search)) sessionStorage.setItem("cv-staff", "1"); staff = sessionStorage.getItem("cv-staff") === "1"; } catch (e) {}
    if (!force && (inPreview || staff)) return;
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function build() {
      var cfg = window.CV_CONFIG || {}, wa = String(cfg.whatsapp || "").replace(/\D/g, ""), mail = cfg.email || "";
      var o = el("section", "cv-maint"); o.setAttribute("role", "alert");
      var box = el("div", "cv-maint-in");
      var brand = el("div", "cv-maint-brand"); brand.append(el("b", "", "Cosmic Vikings"), el("span", "", "Restaurants Management, Dubai"));
      box.append(brand, el("h1", "", m.title || "We are updating our website"));
      var msg = el("div", "cv-maint-msg");
      function fill(text) { msg.replaceChildren(); String(text || "").split("\n").forEach(function (line) { if (line.trim()) msg.append(el("p", "", line)); }); }
      fill(m.message); box.append(msg);
      window.__cvNotice = function (t, x) { box.querySelector("h1").textContent = t || ""; fill(x); };
      var acts = el("div", "cv-maint-acts");
      if (wa) { var a = el("a", "btn big", "Message us on WhatsApp"); a.href = "https://wa.me/" + wa; a.rel = "noopener"; acts.append(a); }
      if (mail) { var b = el("a", "btn big ghost", mail); b.href = "mailto:" + mail; acts.append(b); }
      box.append(acts); o.append(box);
      document.documentElement.classList.add("cv-maint-on");
      document.body.append(o);
      Array.prototype.forEach.call(document.body.children, function (n) { if (n !== o && n.tagName !== "SCRIPT") n.inert = true; });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();   /* after config.js has loaded */
  })();

  /* Live preview inside the admin area */
  if (window.parent === window || !/[?&]cvpreview\b/.test(location.search)) return;
  var st = document.createElement("style");
  st.textContent = "canvas{pointer-events:none!important}[data-e],img[data-i]{pointer-events:auto!important;cursor:pointer!important}[data-e]:hover,img[data-i]:hover{outline:2px dashed #f4436c;outline-offset:3px}" +
    ".cv-focus{outline:3px solid #f4436c!important;outline-offset:4px;border-radius:4px}";
  document.head.appendChild(st);
  function send(m) { window.parent.postMessage(m, location.origin); }
  window.addEventListener("message", function (ev) {
    if (ev.origin !== location.origin || !ev.data) return;
    if (ev.data.type === "cv-preview") apply(ev.data.content);
    if (ev.data.type === "cv-notice" && window.__cvNotice) window.__cvNotice(String(ev.data.title || ""), String(ev.data.message || ""));
    if (ev.data.type === "cv-focus") {
      document.querySelectorAll(".cv-focus").forEach(function (n) { n.classList.remove("cv-focus"); });
      var el = document.querySelector('[data-e="' + ev.data.key + '"],[data-i="' + ev.data.key + '"]');
      if (el) { el.classList.add("cv-focus"); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
    }
  });
  document.addEventListener("click", function (ev) {
    /* let staff try the chat in the preview; links inside it must not navigate the preview away */
    if (ev.target.closest && ev.target.closest("#cvchat, .chat-fab")) { if (ev.target.closest("a")) ev.preventDefault(); return; }
    ev.preventDefault();
    ev.stopPropagation();
    var el = ev.target.closest("[data-e],[data-i]");
    if (el) send({ type: "cv-pick", key: el.getAttribute("data-e") || el.getAttribute("data-i") });
  }, true);
  document.addEventListener("submit", function (ev) { ev.preventDefault(); }, true);
  send({ type: "cv-ready" });
})();
