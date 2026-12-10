/* Cosmic Vikings site script: interactive night sky + table booking (WhatsApp and email). */
{
  const cfg = window.CV_CONFIG || {};
  const digits = v => String(v || "").replace(/\D/g, "");
  const WA = digits(cfg.whatsapp);
  const MAIL = String(cfg.email || "").trim();
  const KEY = String(cfg.web3formsKey || "").trim();
  const IG = String(cfg.instagram || "").replace(/^@/, "").trim();
  const waFor = venue => digits((cfg.venueWhatsapp || {})[venue]) || WA;
  const waUrl = (num, text) => `https://wa.me/${num}${text ? "?text=" + encodeURIComponent(text) : ""}`;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- contact details from config ---------- */
  const vals = { whatsapp: WA, email: MAIL, instagram: IG };
  document.querySelectorAll("[data-if]").forEach(el => { if (!vals[el.dataset.if]) el.hidden = true; });
  document.querySelectorAll("[data-wa-text]").forEach(el => { el.textContent = WA ? "+" + WA : ""; });
  document.querySelectorAll("[data-mail-text]").forEach(el => { el.textContent = MAIL; });
  document.querySelectorAll("[data-ig-text]").forEach(el => { el.textContent = IG ? "@" + IG : ""; });
  document.querySelectorAll("[data-mail-link]").forEach(el => { el.href = "mailto:" + MAIL; });
  document.querySelectorAll("[data-ig-link]").forEach(el => { el.href = "https://instagram.com/" + IG; });
  const pageVenue = document.body.dataset.venue || "";
  document.querySelectorAll("[data-wa-link]").forEach(el => {
    el.href = waUrl(waFor(pageVenue), `Hi, I have a question about ${pageVenue || "Cosmic Vikings"}.`);
  });

  /* ---------- interactive night sky (hub hero) ---------- */
  const sky = document.getElementById("sky");
  if (sky) {
    const hero = sky.parentElement;
    const ctx = sky.getContext("2d");
    let W = 0, H = 0, stars = [], shots = [], sparks = [], raf = 0, visible = true, last = 0, nextShot = 0;
    const ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: false };
    const R = 150;

    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = sky.clientWidth; H = sky.clientHeight;
      sky.width = W * dpr; sky.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(520, Math.round(W * H / 2400));
      stars = Array.from({ length: n }, () => {
        const z = Math.random() ** 2 * .9 + .1;
        return { x: Math.random() * W, y: Math.random() * H, z, r: .3 + z * 1.4, p: Math.random() * 6.28,
          tw: .6 + Math.random() * 1.6, dx: 0, dy: 0, glow: 0 };
      });
    };

    const shoot = (x, y, dir) => {
      const ang = dir ?? (Math.random() < .5 ? Math.PI * (.15 + Math.random() * .2) : Math.PI * (.65 + Math.random() * .2));
      const sp = 9 + Math.random() * 7;
      shots.push({ x: x ?? Math.random() * W, y: y ?? Math.random() * H * .45, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, len: 120 + Math.random() * 120 });
    };

    const burst = (x, y) => {
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * 6.28, s = 1 + Math.random() * 3.2;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1 });
      }
    };

    const frame = t => {
      const dt = Math.min(48, t - (last || t)); last = t;
      const k = dt / 16.7;
      ptr.x += (ptr.tx - ptr.x) * .18 * k; ptr.y += (ptr.ty - ptr.y) * .18 * k;
      const cx = (ptr.on ? ptr.x - W / 2 : 0) / W, cy = (ptr.on ? ptr.y - H / 2 : 0) / H;
      ctx.clearRect(0, 0, W, H);

      const near = [];
      for (const s of stars) {
        const px = s.x - cx * 40 * s.z + s.dx, py = s.y - cy * 30 * s.z + s.dy;
        let target = 0;
        if (ptr.on) {
          const ddx = px - ptr.x, ddy = py - ptr.y, d = Math.hypot(ddx, ddy);
          if (d < R) {
            target = 1 - d / R;
            const push = target * 10 * s.z;
            s.dx += (ddx / (d || 1) * push - s.dx) * .08 * k;
            s.dy += (ddy / (d || 1) * push - s.dy) * .08 * k;
            if (s.z > .35) near.push({ x: px, y: py, d });
          }
        }
        if (target === 0) { s.dx *= 1 - .05 * k; s.dy *= 1 - .05 * k; }
        s.glow += (target - s.glow) * .15 * k;
        const tw = .45 + .55 * Math.abs(Math.sin(s.p + t * .001 * s.tw));
        const a = Math.min(1, tw * (.35 + s.z * .65) + s.glow * .8);
        const r = s.r * (1 + s.glow * 1.6);
        ctx.globalAlpha = a; ctx.fillStyle = "#f3efe6";
        ctx.beginPath(); ctx.arc(px, py, r, 0, 6.283); ctx.fill();
        if (s.glow > .15) {
          ctx.globalAlpha = s.glow * .25; ctx.beginPath(); ctx.arc(px, py, r * 4, 0, 6.283); ctx.fill();
        }
      }

      /* constellation lines from the pointer to the closest stars */
      if (near.length) {
        near.sort((a, b) => a.d - b.d);
        const pick = near.slice(0, 6);
        ctx.lineWidth = .8; ctx.strokeStyle = "#f3efe6";
        pick.forEach((s, i) => {
          ctx.globalAlpha = (1 - s.d / R) * .55;
          ctx.beginPath(); ctx.moveTo(ptr.x, ptr.y); ctx.lineTo(s.x, s.y); ctx.stroke();
          const n = pick[i + 1];
          if (n) { ctx.globalAlpha *= .5; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(n.x, n.y); ctx.stroke(); }
        });
      }

      /* shooting stars */
      if (!still && t > nextShot) { shoot(); nextShot = t + 2200 + Math.random() * 4200; }
      shots = shots.filter(s => s.life > 0 && s.x > -300 && s.x < W + 300 && s.y < H + 300);
      for (const s of shots) {
        s.x += s.vx * k; s.y += s.vy * k; s.life -= .009 * k;
        const sp = Math.hypot(s.vx, s.vy), tx = s.x - s.vx / sp * s.len, ty = s.y - s.vy / sp * s.len;
        const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
        g.addColorStop(0, "rgba(255,250,235,1)"); g.addColorStop(1, "rgba(255,250,235,0)");
        ctx.globalAlpha = Math.min(1, s.life * 1.6); ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s.x, s.y, 1.8, 0, 6.283); ctx.fill();
      }
      sparks = sparks.filter(p => p.life > 0);
      for (const p of sparks) {
        p.x += p.vx * k; p.y += p.vy * k; p.vx *= .96; p.vy *= .96; p.life -= .025 * k;
        ctx.globalAlpha = p.life; ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.3, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (visible && !still) raf = requestAnimationFrame(frame);
    };

    const start = () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); };
    const local = e => { const r = sky.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    hero.addEventListener("pointermove", e => {
      const [x, y] = local(e);
      if (!ptr.on) { ptr.x = x; ptr.y = y; }
      ptr.tx = x; ptr.ty = y; ptr.on = true;
      if (still) frame(performance.now());
    });
    hero.addEventListener("pointerleave", () => { ptr.on = false; ptr.tx = ptr.ty = -9999; });
    hero.addEventListener("pointerdown", e => {
      if (e.target.closest("a,button")) return;
      const [x, y] = local(e);
      burst(x, y);
      if (!still) {
        const ang = Math.atan2(H * .9 - y, (x < W / 2 ? W : 0) - x);
        shoot(x, y, ang);
      } else frame(performance.now());
    });

    const ro = new ResizeObserver(() => { size(); if (still) frame(performance.now()); });
    ro.observe(sky);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !still) start(); });
    io.observe(hero);
    size();
    if (still) frame(performance.now()); else start();
  }

  /* ---------- table booking ---------- */
  const dlg = document.getElementById("book");
  if (dlg) {
    const form = document.getElementById("bform");
    const err = document.getElementById("berr");
    const act = document.getElementById("bact");
    const done = document.getElementById("bdone");
    const msg = document.getElementById("bmsg");
    const go = document.getElementById("golink");
    const mailBtn = document.getElementById("bmail");
    const venueSel = document.getElementById("bvenue");
    const dateIn = document.getElementById("bdate");

    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const reset = () => { act.hidden = false; done.hidden = true; err.textContent = ""; go.hidden = false; };
    const open = () => {
      if (pageVenue) venueSel.value = pageVenue;
      dateIn.min = today();
      if (!dateIn.value) dateIn.value = today();
      reset();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    };
    const close = () => { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); };

    document.querySelectorAll("[data-book]").forEach(b => b.addEventListener("click", open));
    dlg.querySelector("[data-close]").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    document.getElementById("bagain").addEventListener("click", () => { form.reset(); if (pageVenue) venueSel.value = pageVenue; dateIn.value = today(); reset(); });
    if (location.hash === "#book") open();

    const collect = () => {
      const f = new FormData(form);
      const get = k => String(f.get(k) || "").trim();
      const need = { venue: "venue", date: "date", time: "time", guests: "guests", name: "name", phone: "mobile" };
      const miss = Object.keys(need).filter(k => !get(k)).map(k => need[k]);
      if (miss.length) { err.textContent = "Please fill in: " + miss.join(", ") + "."; return null; }
      if (get("date") < today()) { err.textContent = "Pick today or a later date."; return null; }
      const em = get("email");
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { err.textContent = "That email doesn't look right."; return null; }
      err.textContent = "";
      const day = new Date(get("date") + "T00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      const d = { venue: get("venue"), date: get("date"), day, time: get("time"), guests: get("guests"), name: get("name"), phone: get("phone"), email: em, notes: get("notes"), bot: f.get("botcheck") };
      const lines = ["Table booking request", `Venue: ${d.venue}`, `Date: ${d.day}`, `Time: ${d.time}`, `Guests: ${d.guests}`, `Name: ${d.name}`, `Mobile: ${d.phone}`];
      if (d.email) lines.push(`Email: ${d.email}`);
      if (d.notes) lines.push(`Notes: ${d.notes}`);
      d.text = lines.join("\n");
      d.subject = `Table booking: ${d.venue}, ${d.day}, ${d.time}, ${d.guests} guests`;
      return d;
    };

    const show = (text, href, label) => {
      msg.textContent = text;
      if (href) { go.href = href; go.textContent = label; go.hidden = false; } else go.hidden = true;
      act.hidden = true; done.hidden = false;
      (href ? go : document.getElementById("bagain")).focus();
    };

    /* WhatsApp: opens a chat with the venue, message already written */
    form.addEventListener("submit", e => {
      e.preventDefault();
      const d = collect(); if (!d) return;
      const url = waUrl(waFor(d.venue), d.text);
      let w = null;
      try { w = window.open(url, "_blank"); if (w) w.opener = null; } catch (_) {}
      show(w ? "WhatsApp opened with your request. Press send there and the team will confirm."
             : "Your request is ready. Tap below to open WhatsApp and press send.", url, "Open WhatsApp");
    });

    /* Email: sends straight to the inbox via Web3Forms, falls back to the guest's mail app */
    const mailto = d => `mailto:${MAIL}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.text)}`;
    mailBtn.addEventListener("click", async () => {
      const d = collect(); if (!d) return;
      if (d.bot) { show("Thanks. Your request has been sent."); return; }
      if (!KEY) { show("Your request is ready. Tap below to send it from your email app.", mailto(d), "Open email"); return; }
      mailBtn.disabled = true; mailBtn.textContent = "Sending…";
      try {
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: KEY, subject: d.subject, from_name: "Cosmic Vikings website",
            ...(d.email ? { replyto: d.email } : {}),
            venue: d.venue, date: d.day, time: d.time, guests: d.guests, name: d.name, mobile: d.phone,
            email: d.email || "not given", notes: d.notes || "none", botcheck: ""
          })
        });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.success) show(`Request sent to ${d.venue}. The team will confirm on ${d.phone}.`);
        else throw new Error(out.message || "send failed");
      } catch (_) {
        show("We couldn't send that automatically. Tap below to send it from your email app instead.", mailto(d), "Open email");
      } finally {
        mailBtn.disabled = false; mailBtn.textContent = "Send by email instead";
      }
    });
  }
}
