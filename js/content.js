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
    if (ev.data.type === "cv-focus") {
      document.querySelectorAll(".cv-focus").forEach(function (n) { n.classList.remove("cv-focus"); });
      var el = document.querySelector('[data-e="' + ev.data.key + '"],[data-i="' + ev.data.key + '"]');
      if (el) { el.classList.add("cv-focus"); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
    }
  });
  document.addEventListener("click", function (ev) {
    ev.preventDefault();
    ev.stopPropagation();
    var el = ev.target.closest("[data-e],[data-i]");
    if (el) send({ type: "cv-pick", key: el.getAttribute("data-e") || el.getAttribute("data-i") });
  }, true);
  document.addEventListener("submit", function (ev) { ev.preventDefault(); }, true);
  send({ type: "cv-ready" });
})();
