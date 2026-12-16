/* Cosmic Vikings site script.
   1. contact details from config  2. night sky + Viking helmet (home)
   3. photo galleries  4. menu QR codes  5. forms: booking, events, feedback */
{
  const cfg = window.CV_CONFIG || {};
  const digits = v => String(v || "").replace(/\D/g, "");
  const WA = digits(cfg.whatsapp);
  const MAIL = String(cfg.email || "").trim();
  const KEY = String(cfg.web3formsKey || "").trim();
  const ENDPOINT = String(cfg.formEndpoint || "").trim();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pageVenue = document.body.dataset.venue || "";
  /* WhatsApp number for an outlet: exact outlet, then venue name, then the main number */
  const waFor = outlet => {
    const map = cfg.venueWhatsapp || {};
    const venue = String(outlet || "").split(",")[0].trim();
    return digits(map[outlet]) || digits(map[venue]) || WA;
  };
  const waUrl = (num, text) => `https://wa.me/${num}${text ? "?text=" + encodeURIComponent(text) : ""}`;
  const venueName = slug => { const o = document.querySelector(`option[data-venue="${slug}"]`); return o ? o.value.split(",")[0] : "Cosmic Vikings"; };

  /* ---------- 1. contact details from config ---------- */
  const vals = { whatsapp: WA, email: MAIL, contact: WA || MAIL };
  document.querySelectorAll("[data-if]").forEach(el => { if (!vals[el.dataset.if]) el.hidden = true; });
  document.querySelectorAll("[data-wa-text]").forEach(el => { el.textContent = WA ? "+" + WA : ""; });
  document.querySelectorAll("[data-mail-text]").forEach(el => { el.textContent = MAIL; });
  document.querySelectorAll("[data-mail-link]").forEach(el => { el.href = "mailto:" + MAIL; });
  document.querySelectorAll("[data-wa-link]").forEach(el => {
    const name = pageVenue ? venueName(pageVenue) : "Cosmic Vikings";
    el.href = waUrl(waFor(name), `Hi, I have a question about ${name}.`);
  });

  /* ---------- interactive night sky (home page hero) ----------
     Stars are pre-drawn glow sprites in three colour temperatures, layered
     by depth for parallax. Near the cursor they brighten, drift away and link
     up like a constellation. Shooting stars fly by on their own, and a click
     or tap launches one. Pauses when the hero is off screen. */
  const sky = document.getElementById("sky");
  if (sky) {
    const hero = sky.parentElement;
    const ctx = sky.getContext("2d");
    const TINTS = [[255, 248, 236], [226, 236, 255], [255, 226, 176]];
    const R = 160;
    let W = 0, H = 0, dpr = 1, stars = [], shots = [], sparks = [], raf = 0, visible = true, last = 0, nextShot = 0;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: false };

    /* soft round glow sprite, 64px, white core fading out */
    const sprite = ([r, g, b]) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(.12, `rgba(${r},${g},${b},.95)`);
      gr.addColorStop(.32, `rgba(${r},${g},${b},.28)`);
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      return c;
    };
    /* four-point lens flare for the brightest stars */
    const flare = ([r, g, b]) => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const x = c.getContext("2d");
      for (const [w, h] of [[128, 2], [2, 128]]) {
        const gr = w > h ? x.createLinearGradient(0, 0, 128, 0) : x.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0, `rgba(${r},${g},${b},0)`); gr.addColorStop(.5, `rgba(${r},${g},${b},.9)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        x.fillStyle = gr; x.fillRect((128 - w) / 2, (128 - h) / 2, w, h);
      }
      return c;
    };
    const GLOW = TINTS.map(sprite), FLARE = TINTS.map(flare);

    /* Viking helmet constellation, built from parts in a 0..1 box:
       dome with brow band and rivets, centre and side ridges, spectacle eye
       guards, nose guard, cheek guards and two tapered, ribbed horns. */
    const HP = [], HE = [], BIG = new Set(), RIV = new Set();
    const P = (x, y) => (HP.push([x, y]), HP.length - 1);
    const chain = ids => { for (let i = 0; i < ids.length - 1; i++) HE.push([ids[i], ids[i + 1]]); };
    const pair = pts => [pts.map(([x, y]) => P(x, y)), pts.map(([x, y]) => P(1 - x, y))];
    {
      const top = P(.5, .25);
      const [dl, dr] = pair([[.255, .70], [.255, .605], [.27, .50], [.305, .41], [.355, .335], [.42, .28]]);
      chain([...dl, top, ...dr.slice().reverse()]);
      /* brow band with rivets */
      const [bl, br] = pair([[.33, .61], [.415, .615]]);
      const bc = P(.5, .617);
      chain([dl[1], bl[0], bl[1], bc, br[1], br[0], dr[1]]);
      [[.295, .612], [.372, .614], [.457, .617]].forEach(([x, y]) => { RIV.add(P(x, y)); RIV.add(P(1 - x, y)); });
      /* ridges */
      const mid = P(.5, .43);
      chain([top, mid, bc]);
      const [sl, sr] = pair([[.395, .445]]);
      chain([dl[5], sl[0], bl[1]]); chain([dr[5], sr[0], br[1]]);
      [[.5, .34], [.5, .52]].forEach(([x, y]) => RIV.add(P(x, y)));
      /* brim */
      const [ml, mr] = pair([[.37, .705]]);
      const mc = P(.5, .712);
      chain([dl[0], ml[0], mc, mr[0], dr[0]]);
      /* spectacle eye guards */
      const [el, er] = pair([[.335, .765], [.37, .815], [.43, .822], [.475, .775]]);
      chain([ml[0], ...el, mc]); chain([mr[0], ...er, mc]);
      /* nose guard */
      const n1 = P(.5, .80), n2 = P(.5, .885), [tl, tr] = pair([[.482, .9]]);
      chain([mc, n1, n2]); chain([tl[0], n2, tr[0]]);
      /* cheek guards */
      const [cl, cr] = pair([[.235, .80], [.262, .895], [.312, .875]]);
      chain([dl[0], ...cl, el[0]]); chain([dr[0], ...cr, er[0]]);
      /* horns: centre line with tapering width, outer and inner edges, rib lines */
      const C = [[.262, .535], [.185, .505], [.125, .44], [.088, .345], [.08, .24], [.093, .14], [.122, .055]];
      const Wd = [.042, .038, .033, .026, .019, .011, 0];
      const horn = flip => {
        const outer = [], inner = [];
        C.forEach(([x, y], i) => {
          const [ax, ay] = C[Math.max(0, i - 1)], [bx, by] = C[Math.min(C.length - 1, i + 1)];
          let tx = bx - ax, ty = by - ay; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
          const w = Wd[i], f = (px, py) => P(flip ? 1 - px : px, py);
          if (!w) { const tip = f(x, y); outer.push(tip); inner.push(tip); BIG.add(tip); return; }
          outer.push(f(x - ty * w, y + tx * w)); inner.push(f(x + ty * w, y - tx * w));
        });
        chain(outer); chain(inner);
        [0, 2, 4].forEach(i => HE.push([outer[i], inner[i]]));
      };
      horn(false); horn(true);
      [top, n2, dl[0], dr[0]].forEach(i => BIG.add(i));
    }
    let helm = { x: 0, y: 0, s: 0, a: 1 }, born = 0;
    const placeHelmet = () => {
      if (W < 760) { const s = Math.min(W * .5, 230); helm = { x: W - s - 12, y: 70, s, a: .55 }; }
      else { const s = Math.min(W * .3, H * .74, 480); helm = { x: W * .79 - s / 2, y: H * .43 - s / 2, s, a: 1 }; }
    };
    const drawHelmet = (t, cx, cy) => {
      const prog = still ? 1 : Math.min(1, (t - born) / 2600), e = 1 - (1 - prog) ** 3;
      const pts = HP.map(([x, y]) => [helm.x + x * helm.s - cx * 28, helm.y + y * helm.s - cy * 20]);
      let near = 0;
      if (ptr.on) { const hx = helm.x + helm.s / 2, hy = helm.y + helm.s / 2; near = Math.max(0, 1 - Math.hypot(ptr.x - hx, ptr.y - hy) / (helm.s * .9)); }
      ctx.lineWidth = 1; ctx.lineCap = "round"; ctx.strokeStyle = "rgb(214,226,255)";
      HE.forEach(([i, j], n) => {
        const local = Math.min(1, Math.max(0, e * HE.length * 1.1 - n));
        if (!local) return;
        const [x1, y1] = pts[i], [x2, y2] = pts[j];
        ctx.globalAlpha = (.3 + near * .4) * helm.a;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + (x2 - x1) * local, y1 + (y2 - y1) * local); ctx.stroke();
      });
      pts.forEach(([x, y], i) => {
        const tw = .75 + .25 * Math.sin(t * .0016 + i * 1.7), big = BIG.has(i), riv = RIV.has(i);
        const a = Math.min(1, (big ? .95 : riv ? .55 : .75) * tw * e + near * .3) * helm.a;
        const k2 = helm.s / 420;
        draw(GLOW[riv ? 2 : i % 6 === 0 ? 1 : 0], x, y, (big ? 13 : riv ? 5 : 8) * (1 + near * .5) * Math.max(.7, k2), a);
        if (big) draw(FLARE[0], x, y, 34 * (1 + near * .6) * Math.max(.7, k2), a * .55);
      });
    };
    const draw = (img, x, y, size, a) => { ctx.globalAlpha = a; ctx.drawImage(img, x - size / 2, y - size / 2, size, size); };

    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = sky.clientWidth; H = sky.clientHeight;
      sky.width = Math.round(W * dpr); sky.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      placeHelmet();
      const n = Math.min(650, Math.round(W * H / 2000));
      stars = Array.from({ length: n }, () => {
        const z = Math.random() ** 2.2 * .95 + .05;          /* depth: most stars far and faint */
        const t = Math.random();
        return {
          x: Math.random() * W, y: Math.random() * H, z,
          s: 1.6 + z * 7,                                    /* sprite size in px */
          tint: t < .62 ? 0 : t < .9 ? 1 : 2,
          bright: z > .82 && Math.random() < .5,
          p: Math.random() * 6.283, f1: .4 + Math.random() * 1.2, f2: 1.7 + Math.random() * 2.5,
          dx: 0, dy: 0, glow: 0
        };
      });
    };

    const shoot = (x, y, ang) => {
      ang = ang ?? (Math.random() < .5 ? .25 : .75) * Math.PI + (Math.random() - .5) * .35;
      const sp = 10 + Math.random() * 8;
      shots.push({ x: x ?? Math.random() * W, y: y ?? Math.random() * H * .4, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        life: 1, len: 140 + Math.random() * 140, tint: Math.random() < .7 ? 0 : 1 });
    };
    const burst = (x, y) => {
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * 6.283, s = .8 + Math.random() * 3.4;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, tint: i % 3 });
      }
    };

    const frame = t => {
      const k = Math.min(3, (t - (last || t)) / 16.7); last = t;
      ptr.x += (ptr.tx - ptr.x) * .2 * k; ptr.y += (ptr.ty - ptr.y) * .2 * k;
      const cx = ptr.on ? (ptr.x - W / 2) / W : 0, cy = ptr.on ? (ptr.y - H / 2) / H : 0;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      /* faint light following the cursor */
      if (ptr.on) {
        const g = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, R * 1.3);
        g.addColorStop(0, "rgba(160,180,255,.10)"); g.addColorStop(1, "rgba(160,180,255,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(ptr.x - R * 1.3, ptr.y - R * 1.3, R * 2.6, R * 2.6);
      }

      const near = [];
      for (const s of stars) {
        let px = s.x - cx * 46 * s.z + s.dx, py = s.y - cy * 34 * s.z + s.dy, target = 0;
        if (ptr.on) {
          const ddx = px - ptr.x, ddy = py - ptr.y, d = Math.hypot(ddx, ddy);
          if (d < R) {
            target = (1 - d / R) ** 1.5;
            const push = target * 14 * s.z;
            s.dx += (ddx / (d || 1) * push - s.dx) * .1 * k;
            s.dy += (ddy / (d || 1) * push - s.dy) * .1 * k;
            if (s.z > .3) near.push({ x: px, y: py, d, z: s.z });
          }
        }
        if (!target) { s.dx *= 1 - .04 * k; s.dy *= 1 - .04 * k; }
        s.glow += (target - s.glow) * .14 * k;
        const tw = .55 + .3 * Math.sin(s.p + t * .001 * s.f1) + .15 * Math.sin(s.p * 2 + t * .001 * s.f2);
        const a = Math.min(1, (.25 + s.z * .75) * tw + s.glow * .9);
        const sz = s.s * (1 + s.glow * 1.4);
        draw(GLOW[s.tint], px, py, sz, a);
        if (s.bright || s.glow > .35) draw(FLARE[s.tint], px, py, sz * (2.4 + s.glow * 2), a * (s.bright ? .55 : s.glow * .6));
      }

      drawHelmet(t, cx, cy);

      /* constellation: cursor to nearest stars, then star to star */
      if (near.length) {
        near.sort((a, b) => a.d - b.d);
        const pick = near.slice(0, 7);
        ctx.lineWidth = .9; ctx.lineCap = "round";
        pick.forEach((s, i) => {
          const a = (1 - s.d / R) * .6;
          const g = ctx.createLinearGradient(ptr.x, ptr.y, s.x, s.y);
          g.addColorStop(0, "rgba(243,239,230,0)"); g.addColorStop(1, `rgba(243,239,230,${a})`);
          ctx.globalAlpha = 1; ctx.strokeStyle = g;
          ctx.beginPath(); ctx.moveTo(ptr.x, ptr.y); ctx.lineTo(s.x, s.y); ctx.stroke();
          const n = pick[i + 1];
          if (n) { ctx.strokeStyle = `rgba(243,239,230,${a * .45})`; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(n.x, n.y); ctx.stroke(); }
        });
      }

      /* shooting stars: tapered glowing tail with a bright head */
      if (!still && t > nextShot) { shoot(); nextShot = t + 2400 + Math.random() * 4600; }
      shots = shots.filter(s => s.life > 0 && s.x > -400 && s.x < W + 400 && s.y < H + 400);
      for (const s of shots) {
        s.x += s.vx * k; s.y += s.vy * k; s.life -= .008 * k;
        const sp = Math.hypot(s.vx, s.vy), ux = s.vx / sp, uy = s.vy / sp, a = Math.min(1, s.life * 1.8);
        const [r, g, b] = TINTS[s.tint];
        for (const [w, l, o] of [[5, .45, .18], [2.2, .8, .5], [1, 1, 1]]) {
          const tx = s.x - ux * s.len * l, ty = s.y - uy * s.len * l;
          const gr = ctx.createLinearGradient(s.x, s.y, tx, ty);
          gr.addColorStop(0, `rgba(${r},${g},${b},${o})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.globalAlpha = a; ctx.strokeStyle = gr; ctx.lineWidth = w; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
        }
        draw(GLOW[s.tint], s.x, s.y, 22, a);
        draw(FLARE[s.tint], s.x, s.y, 40, a * .5);
      }

      sparks = sparks.filter(p => p.life > 0);
      for (const p of sparks) {
        p.x += p.vx * k; p.y += p.vy * k; p.vx *= .955; p.vy *= .955; p.life -= .022 * k;
        draw(GLOW[p.tint], p.x, p.y, 3 + p.life * 7, p.life);
      }

      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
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
    hero.addEventListener("pointerleave", () => { ptr.on = false; });
    hero.addEventListener("pointerdown", e => {
      if (e.target.closest("a,button")) return;
      const [x, y] = local(e);
      burst(x, y);
      if (!still) shoot(x, y, Math.atan2(H * .9 - y, (x < W / 2 ? W : 0) - x));
      else frame(performance.now());
    });

    const ro = new ResizeObserver(() => { size(); if (still) frame(performance.now()); });
    ro.observe(sky);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !still) start(); });
    io.observe(hero);
    size();
    born = performance.now();
    if (still) frame(performance.now()); else start();
  }

  /* ---------- 3. photo carousels: auto-advance, swipe, buttons, dots ----------
     Moves every 3.5 s while on screen. Any touch, swipe, button or hover pauses
     it, and it picks up again a few seconds after the guest lets go. */
  document.querySelectorAll(".gal-band").forEach(band => {
    const gal = band.querySelector(".gal"), items = [...gal.children], dots = band.querySelector(".gdots");
    if (!items.length) return;
    let idx = 0, onScreen = false, hold = 0, hover = false;
    const pad = () => parseFloat(getComputedStyle(gal).paddingLeft) || 0;
    const go = (i, smooth = true) => {
      idx = (i + items.length) % items.length;
      gal.scrollTo({ left: items[idx].offsetLeft - pad(), behavior: smooth && !still ? "smooth" : "auto" });
    };
    const pauseFor = ms => { hold = Date.now() + ms; };
    if (dots) {
      dots.innerHTML = items.map(() => "<i></i>").join("");
    }
    const mark = () => {
      const x = gal.scrollLeft + pad();
      let best = 0, d = Infinity;
      items.forEach((it, i) => { const dd = Math.abs(it.offsetLeft - x); if (dd < d) { d = dd; best = i; } });
      idx = best;
      if (dots) [...dots.children].forEach((dot, i) => dot.classList.toggle("on", i === idx));
    };
    let raf = 0;
    gal.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mark); }, { passive: true });
    band.querySelectorAll(".gbtn").forEach(b => b.addEventListener("click", () => { pauseFor(8000); go(idx + Number(b.dataset.dir)); }));
    ["pointerdown", "touchstart", "wheel", "focusin"].forEach(ev => gal.addEventListener(ev, () => pauseFor(6000), { passive: true }));
    gal.addEventListener("mouseenter", () => { hover = true; });
    gal.addEventListener("mouseleave", () => { hover = false; pauseFor(1500); });
    gal.addEventListener("keydown", e => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); pauseFor(8000); go(idx + (e.key === "ArrowRight" ? 1 : -1)); }
    });
    new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; }, { threshold: .4 }).observe(gal);
    mark();
    if (!still) setInterval(() => {
      if (!onScreen || hover || Date.now() < hold || document.hidden) return;
      const atEnd = gal.scrollLeft + gal.clientWidth >= gal.scrollWidth - 4;
      go(atEnd ? 0 : idx + 1);
    }, 3500);
  });

  /* ---------- 4. menu QR codes: drawn live, pointing at the public site address ---------- */
  /* On the live site (GitHub address or the venue's own domain) codes use that address,
     so once a domain is connected the QR opens the PDF on it directly. Anywhere else
     (previews, local copies) they fall back to cfg.siteUrl. */
  const live = /^https?:$/.test(location.protocol) && !/claude|localhost|127\.0\.0\.1/.test(location.hostname);
  const SITE = live ? location.href : String(cfg.siteUrl || location.href);
  document.querySelectorAll("[data-qr]").forEach(el => {
    const url = new URL(el.dataset.qr, SITE).href;
    const btn = el.parentElement.querySelector("a.btn");
    if (btn) btn.href = url;
    if (!window.qrcode) return;
    const q = qrcode(0, "M"); q.addData(url); q.make();
    el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  });

  /* location cards: building photo first, Google map on tap */
  document.querySelectorAll(".lmedia").forEach(box => {
    box.querySelectorAll(".ltab").forEach(tab => tab.addEventListener("click", () => {
      const map = tab.dataset.show === "map";
      let frame = box.querySelector("iframe");
      if (map && !frame) {
        frame = document.createElement("iframe");
        frame.src = box.dataset.map; frame.title = box.dataset.title; frame.loading = "lazy";
        frame.referrerPolicy = "no-referrer-when-downgrade"; frame.allowFullscreen = true;
        box.insertBefore(frame, box.querySelector(".ltabs"));
      }
      box.classList.toggle("showmap", map);
      box.querySelectorAll(".ltab").forEach(t => t.setAttribute("aria-pressed", String(t === tab)));
    }));
  });

  /* ---------- round clock for every time field ----------
     The native field becomes a read-only box that opens a clock face:
     hour, then minutes (quarter hours), with AM / PM. Value reads "8:30 PM". */
  const timeFields = document.querySelectorAll('input[type="time"]');
  if (timeFields.length && window.HTMLDialogElement) {
    const ck = document.createElement("dialog");
    ck.className = "clock";
    ck.setAttribute("aria-label", "Choose a time");
    ck.innerHTML = '<div class="ck-head"><button type="button" data-mode="h" aria-label="Hour"></button><span>:</span><button type="button" data-mode="m" aria-label="Minutes"></button>'
      + '<div class="ck-ap"><button type="button" data-ap="AM">AM</button><button type="button" data-ap="PM">PM</button></div></div>'
      + '<div class="ck-face"><i class="ck-hand"></i><i class="ck-pin"></i><div class="ck-nums"></div></div>'
      + '<div class="ck-act"><button type="button" data-ck="clear">Clear</button><button type="button" data-ck="cancel">Cancel</button><button type="button" data-ck="ok">OK</button></div>';
    document.body.appendChild(ck);
    const nums = ck.querySelector(".ck-nums"), hand = ck.querySelector(".ck-hand");
    let field = null, h = 8, m = 0, ap = "PM", mode = "h";
    const two = n => String(n).padStart(2, "0");
    const draw = focus => {
      const list = mode === "h" ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 15, 30, 45];
      const cur = mode === "h" ? h : m;
      nums.innerHTML = list.map((v, i) => {
        const a = i / list.length * 2 * Math.PI;
        return '<button type="button" data-v="' + v + '" aria-pressed="' + (v === cur) + '" style="left:' + (50 + 39 * Math.sin(a)).toFixed(2) + '%;top:' + (50 - 39 * Math.cos(a)).toFixed(2) + '%">' + (mode === "h" ? v : two(v)) + '</button>';
      }).join("");
      hand.style.transform = "rotate(" + (mode === "h" ? h % 12 * 30 : m * 6) + "deg)";
      ck.querySelector('[data-mode="h"]').textContent = h;
      ck.querySelector('[data-mode="m"]').textContent = two(m);
      ck.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
      ck.querySelectorAll("[data-ap]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.ap === ap)));
      if (focus) nums.querySelector('[aria-pressed="true"]')?.focus();
    };
    ck.addEventListener("click", e => {
      if (e.target === ck) { ck.close(); return; }
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.v !== undefined) {
        if (mode === "h") { h = Number(b.dataset.v); mode = "m"; } else m = Number(b.dataset.v);
        draw(true);
      } else if (b.dataset.mode) { mode = b.dataset.mode; draw(); }
      else if (b.dataset.ap) { ap = b.dataset.ap; draw(); }
      else {
        if (b.dataset.ck === "ok") field.value = h + ":" + two(m) + " " + ap;
        if (b.dataset.ck === "clear") field.value = "";
        ck.close();
      }
    });
    const open = el => {
      field = el;
      const p = /^(\d+):(\d+) (AM|PM)$/.exec(el.value);
      [h, m, ap] = p ? [Number(p[1]), Number(p[2]), p[3]] : [8, 0, "PM"];
      mode = "h"; draw(); ck.showModal(); draw(true);
    };
    timeFields.forEach(el => {
      el.type = "text"; el.readOnly = true; el.removeAttribute("step");
      el.placeholder = "Select time"; el.inputMode = "none";
      el.classList.add("ck-input"); el.setAttribute("aria-haspopup", "dialog");
      el.addEventListener("click", () => open(el));
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(el); } });
    });
  }

  /* ---------- 5. forms ----------
     Every form sends the same way:
       Email:    to cfg.formEndpoint (any JSON form service or your own server) if set,
                 else Web3Forms with cfg.web3formsKey, else the guest's mail app.
       WhatsApp: opens a chat with the outlet's number, message already written. */
  const today = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const pretty = iso => new Date(iso + "T00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const LABEL = { booking: "Table booking", enquiry: "Event enquiry", feedback: "Feedback" };
  const NAMES = { outlet: "Outlet", occasion: "Occasion", date: "Date", visit: "Date of visit", time: "Time", guests: "Guests", budget: "Budget per person",
    name: "Name", company: "Company", mobile: "Mobile", email: "Email", contact: "Contact", notes: "Notes", details: "Details",
    overall: "Overall", food: "Food and drinks", service: "Service", atmosphere: "Atmosphere", liked: "Enjoyed", improve: "Could be better", callback: "Wants a call back" };

  const prefill = (form, slug) => {
    const sel = form.querySelector('select[name="outlet"]');
    const opt = slug && sel && sel.querySelector(`option[data-venue="${slug}"]`);
    if (opt) sel.value = opt.value;
  };

  /* name, mobile and email are remembered on the guest's own device (not for feedback, which can be anonymous) */
  const KEEP = ["name", "mobile", "email"], STORE = "cv-guest";
  const remembered = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (_) { return {}; } };
  const remember = (type, data) => {
    if (type === "feedback") return;
    const g = remembered();
    KEEP.forEach(k => { if (data[k]) g[k] = data[k]; });
    try { localStorage.setItem(STORE, JSON.stringify(g)); } catch (_) {}
  };
  const fillGuest = form => {
    if (form.dataset.form === "feedback") return;
    const g = remembered();
    KEEP.forEach(k => { const el = form.querySelector(`input[name="${k}"]`); if (el && !el.value && typeof g[k] === "string") el.value = g[k]; });
  };

  const collect = (form, via) => {
    const f = new FormData(form), data = {};
    for (const [k, v] of f.entries()) { const t = String(v).trim(); if (t && k !== "botcheck") data[k] = t; }
    const missing = [...form.querySelectorAll("[required]")].filter(el => {
      /* on WhatsApp the team already sees the guest's name and number */
      if (via === "whatsapp" && form.dataset.form !== "feedback" && (el.name === "name" || el.name === "mobile")) return false;
      if (el.type === "radio") return !form.querySelector(`input[name="${el.name}"]:checked`);
      return !String(el.value).trim();
    }).map(el => (el.closest("fieldset")?.querySelector("legend") || el.closest("label"))?.firstChild?.textContent.trim().toLowerCase());
    if (missing.length) return { error: "Please fill in: " + [...new Set(missing)].join(", ") + "." };
    for (const el of form.querySelectorAll('input[type="email"]')) if (el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value)) return { error: "That email address doesn't look right." };
    const dateEl = form.querySelector('input[type="date"]');
    if (dateEl && dateEl.value) {
      if (dateEl.hasAttribute("data-past") ? dateEl.value > today() : dateEl.value < today()) return { error: dateEl.hasAttribute("data-past") ? "The visit date can't be in the future." : "Pick today or a later date." };
    }
    for (const k of ["date", "visit"]) if (data[k]) data[k] = pretty(data[k]);
    for (const k of ["overall", "food", "service", "atmosphere"]) if (data[k]) data[k] = `${data[k]}/5`;
    const type = form.dataset.form;
    const lines = [LABEL[type] + " from the website", ...Object.entries(data).map(([k, v]) => `${NAMES[k] || k}: ${v}`)];
    const subject = type === "feedback"
      ? `Feedback: ${data.outlet}, ${data.overall || ""} overall`
      : type === "enquiry"
        ? `Event enquiry: ${data.occasion}, ${data.outlet}, ${data.date}, ${data.guests} guests`
        : `Table booking: ${data.outlet}, ${data.date}, ${data.time}, ${data.guests} guests`;
    return { type, data, text: lines.join("\n"), subject, bot: f.get("botcheck") };
  };

  const sendEmail = async m => {
    const body = { form: m.type, subject: m.subject, ...m.data, message: m.text };
    if (ENDPOINT) {
      const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error("endpoint");
      return;
    }
    const r = await fetch("https://api.web3forms.com/submit", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ access_key: KEY, from_name: "Cosmic Vikings website", ...(m.data.email ? { replyto: m.data.email } : {}), botcheck: "", ...body })
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.success) throw new Error(out.message || "web3forms");
  };
  const mailto = m => `mailto:${MAIL}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.text)}`;

  const THANKS = {
    booking: d => `Request sent to ${d.outlet}. The team will confirm on ${d.mobile}.`,
    enquiry: d => `Thanks ${(d.name || "").split(" ")[0]}. The events team will get back to you about your ${d.occasion.toLowerCase()} soon.`,
    feedback: () => "Thank you. Your feedback has gone to the managers."
  };

  document.querySelectorAll("form[data-form]").forEach(form => {
    const err = form.querySelector(".err"), act = form.querySelector(".fact"), done = form.querySelector(".fdone");
    const msg = form.querySelector(".fmsg"), go = form.querySelector(".fgo");
    fillGuest(form);
    form.querySelectorAll("[data-today]").forEach(el => { if (el.hasAttribute("data-past")) el.max = today(); else el.min = today(); el.value = today(); });
    const reset = () => { act.hidden = false; done.hidden = true; err.textContent = ""; };
    const show = (text, href, label) => {
      msg.textContent = text;
      if (href) { go.href = href; go.textContent = label; go.hidden = false; } else go.hidden = true;
      act.hidden = true; done.hidden = false; (href ? go : done.querySelector(".fagain")).focus();
    };
    form.querySelector(".fagain").addEventListener("click", () => {
      const outlet = form.querySelector('select[name="outlet"]')?.value;
      form.reset(); form.querySelectorAll("[data-today]").forEach(el => { el.value = today(); });
      if (outlet) form.querySelector('select[name="outlet"]').value = outlet;
      fillGuest(form);
      reset();
    });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const via = (e.submitter && e.submitter.dataset.via) || "email";
      const m = collect(form, via);
      if (m.error) { err.textContent = m.error; return; }
      err.textContent = "";
      if (!m.bot) remember(m.type, m.data);
      if (m.bot) { show(THANKS[m.type](m.data)); return; }
      if (via === "whatsapp") {
        const url = waUrl(waFor(m.data.outlet), m.text);
        /* phones go straight to the app in the same tab; desktops get a new tab */
        const touch = matchMedia("(pointer: coarse)").matches;
        let w = null;
        if (touch) { show("Press send in WhatsApp and the team will reply.", url, "Open WhatsApp"); location.href = url; return; }
        try { w = window.open(url, "_blank"); if (w) w.opener = null; } catch (_) {}
        show(w ? "WhatsApp opened with your message. Press send there and the team will reply." : "Your message is ready. Tap below to open WhatsApp and press send.", url, "Open WhatsApp");
        return;
      }
      if (!ENDPOINT && !KEY) { show("Your message is ready. Tap below to send it from your email app.", mailto(m), "Open email"); return; }
      const btn = e.submitter, label = btn.textContent;
      btn.disabled = true; btn.textContent = "Sending…";
      try { await sendEmail(m); show(THANKS[m.type](m.data)); }
      catch (_) { show("We couldn't send that automatically. Tap below to send it from your email app instead.", mailto(m), "Open email"); }
      finally { btn.disabled = false; btn.textContent = label; }
    });
    /* events and feedback pages: #venue-slug in the address picks the outlet */
    if (form.dataset.form !== "booking") prefill(form, location.hash.slice(1));
  });

  /* booking dialog: opened by any [data-book] button, outlet picked from the page */
  const dlg = document.getElementById("book");
  if (dlg) {
    const form = dlg.querySelector("form"), sel = form.querySelector('select[name="outlet"]');
    const open = btn => {
      form.querySelector(".fact").hidden = false; form.querySelector(".fdone").hidden = true; form.querySelector(".err").textContent = "";
      if (btn && btn.dataset.outlet) sel.value = btn.dataset.outlet; else prefill(form, pageVenue);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    };
    const close = () => { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); };
    document.querySelectorAll("[data-book]").forEach(b => b.addEventListener("click", () => open(b)));
    dlg.querySelector("[data-close]").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    if (location.hash === "#book") open();
  }
}
