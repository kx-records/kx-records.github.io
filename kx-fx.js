/* =====================================================================
   KX Records — effects engine (no dependencies)
   - 3D canvas stage: warp starfield + rotating wireframe polyhedra
   - timeline HUD (timecode follows scroll)
   - slat-wipe page + section transitions  (window.kxNavigate)
   - 3D tilt cards, scroll reveal, text scramble, magnetic buttons
   Safe by design: if anything here throws, the site still works.
   ===================================================================== */
(() => {
  "use strict";
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

  /* ------------------------------------------------------------------
     Injected chrome: canvas stage, cursor glow, HUD, transition overlay
     ------------------------------------------------------------------ */
  document.body.insertAdjacentHTML("afterbegin", `
    <canvas class="kx-stage" aria-hidden="true"></canvas>
    <div class="kx-glow" aria-hidden="true"></div>
    <div class="hud" role="presentation">
      <span>TL <b class="kx-tc">00:00:00:00</b> / <b class="kx-pct">0%</b></span>
      <span class="hud-link">LINK <a href="https://discord.gg/sShKFWy4z3" target="_blank" rel="noopener">discord.gg/sShKFWy4z3</a></span>
      <span class="hud-live"><i></i>Signal live</span>
      <div class="hud-bar"><i></i></div>
    </div>`);
  const overlay = document.createElement("div");
  overlay.className = "kx-transition";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = Array.from({ length: 8 }, () => '<div class="kx-slat"></div>').join("") +
    '<div class="kx-tr-center"><div class="kx-tr-kx">KX</div><div class="kx-tr-label"></div><div class="kx-tr-count"></div></div>';
  document.body.appendChild(overlay);

  const slats = $$(".kx-slat", overlay);
  const center = $(".kx-tr-center", overlay);
  const trLabel = $(".kx-tr-label", overlay);
  const trCount = $(".kx-tr-count", overlay);
  const hudTc = $(".kx-tc");
  const hudPct = $(".kx-pct");
  const hudBar = $(".hud-bar i");

  /* ------------------------------------------------------------------
     Transitions
     ------------------------------------------------------------------ */
  function slatAnim(dir, dur = 420, stagger = 40) {
    overlay.style.visibility = "visible";
    const frames = dir === "in"
      ? [{ transform: "scaleY(0)", transformOrigin: "top" }, { transform: "scaleY(1)", transformOrigin: "top" }]
      : [{ transform: "scaleY(1)", transformOrigin: "bottom" }, { transform: "scaleY(0)", transformOrigin: "bottom" }];
    const anims = slats.map((s, i) => {
      if (s._a) s._a.cancel();
      s._a = s.animate(frames, { duration: dur, delay: i * stagger, easing: "cubic-bezier(.76,0,.24,1)", fill: "both" });
      return s._a.finished;
    });
    return Promise.all(anims);
  }
  function showCenter(on, label = "", count = "") {
    trLabel.textContent = label;
    trCount.textContent = count;
    center.animate([{ opacity: on ? 0 : 1 }, { opacity: on ? 1 : 0 }], { duration: 220, fill: "both" });
  }
  function resetOverlay() {
    overlay.classList.remove("is-covered");
    slats.forEach((s) => { if (s._a) { s._a.cancel(); s._a = null; } });
    overlay.style.visibility = "";
  }
  const cover = (label, dur, stagger) => { showCenter(true, label); return slatAnim("in", dur, stagger); };
  const reveal = async (dur, stagger) => {
    showCenter(false);
    await slatAnim("out", dur, stagger);
    resetOverlay();
  };

  let navigating = false;
  window.kxNavigate = (url, label) => {
    if (navigating) return;
    navigating = true;
    if (reduce) { location.assign(url); return; }
    try { sessionStorage.setItem("kx-nav", "1"); } catch (e) {}
    cover(label ? "→ " + label : "", 380, 36).then(() => location.assign(url));
    setTimeout(() => location.assign(url), 1600); // failsafe
  };
  // coming back via the browser's back button restores the page from cache
  addEventListener("pageshow", (e) => {
    if (e.persisted) { navigating = false; jumping = false; try { sessionStorage.removeItem("kx-nav"); } catch (_) {} reveal(300, 20); }
  });

  let jumping = false;
  async function sectionJump(target, hash) {
    const label = (target.dataset.label || target.id || "top").toUpperCase();
    const go = () => {
      if (target === document.body || hash === "#top") scrollTo({ top: 0, behavior: "instant" });
      else target.scrollIntoView({ behavior: "instant", block: "start" });
      history.pushState(null, "", hash === "#top" ? location.pathname + location.search : hash);
    };
    if (reduce || jumping) { go(); return; }
    jumping = true;
    try {
      await cover("// " + label, 260, 26);
      go();
      await nextFrame();
      await reveal(320, 26);
    } finally { jumping = false; resetOverlay(); }
  }

  const labelFor = (url) => {
    if (/dashboard/i.test(url.pathname)) return "Dashboard";
    if (/admin\.html$/i.test(url.pathname)) return "Control room";
    if (url.pathname === "/" || /index\.html$/.test(url.pathname)) return "Home";
    return "";
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    let url;
    try { url = new URL(a.href, location.href); } catch (_) { return; }
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
    if (url.pathname === location.pathname && url.search === location.search) {
      if (!url.hash) return;
      const t = url.hash === "#top" ? document.body : document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!t) return;
      e.preventDefault();
      sectionJump(t, url.hash);
      return;
    }
    if (/\.(mp3|wav|m4a|zip|pdf)$/i.test(url.pathname)) return;
    e.preventDefault();
    window.kxNavigate(url.href, labelFor(url));
  });

  // Arrival: boot intro on first visit, or reveal after a navigation wipe.
  (async function arrive() {
    const booting = root.classList.contains("kx-booting");
    const arriving = root.classList.contains("kx-arriving");
    if (!booting && !arriving) return;
    overlay.classList.add("is-covered");
    root.classList.remove("kx-booting", "kx-arriving");
    try { sessionStorage.removeItem("kx-nav"); } catch (_) {}
    await nextFrame();
    if (booting) {
      center.style.opacity = "1";
      trLabel.textContent = "Initializing signal";
      const t0 = performance.now(), dur = 1050;
      await new Promise((done) => {
        (function tick(now) {
          const p = clamp((now - t0) / dur, 0, 1);
          trCount.textContent = String(Math.round(p * p * (3 - 2 * p) * 100)).padStart(3, "0") + " / 100";
          p < 1 ? requestAnimationFrame(tick) : done();
        })(t0);
      });
      await sleep(120);
    }
    await reveal(520, 55);
  })();

  /* ------------------------------------------------------------------
     Scroll state → HUD timecode + progress bar
     ------------------------------------------------------------------ */
  let scrollY = 0, lastY = 0, scrollVel = 0, progress = 0;
  function readScroll() {
    scrollY = window.scrollY || 0;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    progress = clamp(scrollY / max, 0, 1);
    const frames = Math.floor(progress * 90 * 24); // 90s virtual timeline @ 24fps
    const pad = (n) => String(n).padStart(2, "0");
    hudTc.textContent = `${pad(Math.floor(frames / 86400))}:${pad(Math.floor(frames / 1440) % 60)}:${pad(Math.floor(frames / 24) % 60)}:${pad(frames % 24)}`;
    hudPct.textContent = Math.round(progress * 100) + "%";
    hudBar.style.setProperty("--p", progress.toFixed(4));
  }
  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("resize", readScroll);
  readScroll();

  /* ------------------------------------------------------------------
     Pointer
     ------------------------------------------------------------------ */
  let mx = 0, my = 0, px = 0, py = 0, gx = innerWidth / 2, gy = innerHeight / 2, gtx = gx, gty = gy;
  const glow = $(".kx-glow");
  if (finePointer) {
    addEventListener("pointermove", (e) => {
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
      gtx = e.clientX; gty = e.clientY;
      glow.classList.add("is-on");
    }, { passive: true });
    document.addEventListener("pointerleave", () => glow.classList.remove("is-on"));
  }

  /* ------------------------------------------------------------------
     3D stage (canvas 2D, software perspective)
     ------------------------------------------------------------------ */
  const canvas = $(".kx-stage");
  const ctx = canvas.getContext("2d");
  const logo3d = $(".logo3d");
  let W = 0, H = 0, DPR = 1;
  const small = () => innerWidth < 700;

  const stars = [];
  const spawn = (randomZ) => ({
    x: (Math.random() - 0.5) * 2.6, y: (Math.random() - 0.5) * 2.6, z: randomZ ? Math.random() : 1,
    c: Math.random() < 0.16 ? "94,242,255" : Math.random() < 0.42 ? "186,145,255" : "255,255,255",
  });
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.75);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const want = small() ? 100 : 230;
    while (stars.length < want) stars.push(spawn(true));
    stars.length = want;
    if (reduce) draw(0);
  }

  // icosahedron + octahedron geometry
  const phi = (1 + Math.sqrt(5)) / 2;
  const ico = [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]];
  const icoEdges = [];
  for (let i = 0; i < ico.length; i++) for (let j = i + 1; j < ico.length; j++) {
    const d = Math.hypot(ico[i][0] - ico[j][0], ico[i][1] - ico[j][1], ico[i][2] - ico[j][2]);
    if (Math.abs(d - 2) < 0.01) icoEdges.push([i, j]);
  }
  const icoV = ico.map((v) => { const l = Math.hypot(...v); return v.map((n) => n / l); });
  const octV = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const octEdges = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (i >> 1 !== j >> 1) octEdges.push([i, j]);
  const ring = Array.from({ length: 150 }, (_, i) => { const a = (i / 150) * Math.PI * 2; return [Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75]; });

  function project(v, ax, ay, scale, cx, cy) {
    let [x, y, z] = v;
    let c = Math.cos(ay), s = Math.sin(ay);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(ax); s = Math.sin(ax);
    [y, z] = [y * c - z * s, y * s + z * c];
    const k = 3.4 / (3.4 + z);
    return { x: cx + x * scale * k, y: cy + y * scale * k, z, k };
  }
  function wire(verts, edges, ax, ay, scale, cx, cy, rgb, alpha, glowPx) {
    const pts = verts.map((v) => project(v, ax, ay, scale, cx, cy));
    ctx.lineWidth = 1;
    ctx.shadowBlur = glowPx; ctx.shadowColor = `rgba(${rgb},.9)`;
    for (const [i, j] of edges) {
      const a = pts[i], b = pts[j];
      const depth = clamp(0.55 - (a.z + b.z) * 0.18, 0.12, 1);
      ctx.strokeStyle = `rgba(${rgb},${(alpha * depth).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const p of pts) {
      ctx.fillStyle = `rgba(255,255,255,${(alpha * clamp(0.7 - p.z * 0.2, 0.2, 1)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 * p.k, 0, 6.2832); ctx.fill();
    }
  }

  let t = 0, warp = 0, last = performance.now();
  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const cx0 = W / 2 + px * 22, cy0 = H / 2 + py * 16;
    const f = Math.min(W, H) * 0.62 + W * 0.22;

    // warp starfield
    const speed = (0.07 + warp * 0.55) * dt;
    for (const s of stars) {
      s.z -= speed;
      if (s.z < 0.04) { Object.assign(s, spawn(false)); continue; }
      const k1 = 1 / s.z;
      const sx = cx0 + s.x * k1 * f * 0.22, sy = cy0 + s.y * k1 * f * 0.22;
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) { Object.assign(s, spawn(false)); continue; }
      const tail = clamp(speed * 40 * k1, 0, 60);
      const dx = sx - cx0, dy = sy - cy0, dl = Math.hypot(dx, dy) || 1;
      const a = clamp(1 - s.z, 0.05, 1) * 0.85;
      ctx.strokeStyle = `rgba(${s.c},${a.toFixed(3)})`;
      ctx.lineWidth = 0.5 + (1 - s.z) * 1.3;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - (dx / dl) * tail, sy - (dy / dl) * tail); ctx.stroke();
    }

    // wireframe objects — fade + drift as the page scrolls past the hero
    const fade = clamp(1 - scrollY / (H * 0.85), 0, 1);
    const alpha = 0.1 + fade * 0.5;
    const size = Math.min(W, H) * (small() ? 0.3 : 0.36) * (0.8 + fade * 0.2);
    const ox = cx0 + (1 - fade) * (small() ? 0 : W * 0.28);
    const oy = H * 0.47 - scrollY * 0.18 + py * 10;
    const ay = t * 0.28 + px * 0.9, ax = t * 0.17 + py * 0.6;
    wire(icoV, icoEdges, ax, ay, size, ox, oy, "186,145,255", alpha, 14);
    wire(octV, octEdges, -ax * 1.4, -ay * 1.6, size * 0.52, ox, oy, "94,242,255", alpha * 0.9, 10);
    // orbit ring
    const rp = ring.map((v) => project(v, 1.15 + py * 0.2, t * 0.4, size * 0.9, ox, oy));
    for (const p of rp) {
      ctx.fillStyle = `rgba(94,242,255,${(alpha * clamp(0.6 - p.z * 0.18, 0.08, 1)).toFixed(3)})`;
      ctx.fillRect(p.x, p.y, 1.6 * p.k, 1.6 * p.k);
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    scrollVel = lerp(scrollVel, scrollY - lastY, 0.18); lastY = scrollY;
    warp = lerp(warp, clamp(Math.abs(scrollVel) / 38, 0, 3), 0.07);
    px = lerp(px, mx, 0.06); py = lerp(py, my, 0.06);
    gx = lerp(gx, gtx, 0.12); gy = lerp(gy, gty, 0.12);
    if (finePointer) glow.style.transform = `translate3d(${gx}px,${gy}px,0)`;
    if (logo3d && scrollY < innerHeight) {
      logo3d.style.setProperty("--ry", (px * 22).toFixed(2) + "deg");
      logo3d.style.setProperty("--rx", (-py * 16).toFixed(2) + "deg");
    }
    draw(dt);
    requestAnimationFrame(frame);
  }
  addEventListener("resize", resize);
  resize();
  if (!reduce) requestAnimationFrame(frame);

  /* ------------------------------------------------------------------
     Reveal on scroll + text scramble
     ------------------------------------------------------------------ */
  function scramble(el) {
    if (reduce) return;
    const final = el.dataset.final || el.textContent;
    el.dataset.final = final;
    const chars = "▒░<>/\\[]{}=+*^?#01";
    let n = 0;
    (function tick() {
      el.textContent = Array.from(final).map((c, i) => (c === " " || i < (n / 20) * final.length ? c : chars[(Math.random() * chars.length) | 0])).join("");
      if (n++ < 20) setTimeout(tick, 28); else el.textContent = final;
    })();
  }
  const revealEls = $$("[data-reveal]");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        en.target.classList.add("is-visible");
        $$("[data-scramble]", en.target).concat(en.target.matches("[data-scramble]") ? [en.target] : []).forEach(scramble);
        io.unobserve(en.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    revealEls.forEach((el, i) => { if (!el.style.getPropertyValue("--d") && el.dataset.d) el.style.setProperty("--d", el.dataset.d + "s"); io.observe(el); });
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* ------------------------------------------------------------------
     3D tilt + magnetic buttons
     ------------------------------------------------------------------ */
  if (finePointer && !reduce) {
    $$(".tilt").forEach((el) => {
      const max = parseFloat(el.dataset.tilt || "12");
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.classList.add("is-tilting");
        el.style.setProperty("--ry", ((x - 0.5) * max).toFixed(2) + "deg");
        el.style.setProperty("--rx", ((0.5 - y) * max).toFixed(2) + "deg");
        el.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
        el.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
      });
      el.addEventListener("pointerleave", () => {
        el.classList.remove("is-tilting");
        el.style.setProperty("--ry", "0deg"); el.style.setProperty("--rx", "0deg");
      });
    });
    $$(".magnetic").forEach((b) => {
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect();
        b.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.14).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.22).toFixed(1)}px`;
      });
      b.addEventListener("pointerleave", () => { b.style.translate = ""; });
    });
  }

  /* ------------------------------------------------------------------
     Site status: maintenance screen, announcement bar, admin shortcut.
     Display only — the server enforces maintenance, blocks and admin access.
     ------------------------------------------------------------------ */
  (async function siteStatus() {
    if (/admin\.html$/i.test(location.pathname)) return;
    const API = String(window.KX_API_BASE_URL || "").replace(/\/$/, "");
    const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    let status, me = {};
    try {
      const r = await fetch(API + "/api/site-status", { credentials: "include", cache: "no-store" });
      const body = await r.json().catch(() => ({}));
      if (r.status === 403 && body.blocked) { wall("Access restricted", body.error || "Access from your network has been restricted.", false); return; }
      if (!r.ok) return;
      status = body;
      me = await fetch(API + "/api/me", { credentials: "include", cache: "no-store" }).then((x) => x.json()).catch(() => ({}));
    } catch (_) { return; } // server asleep/unreachable: never block the site on this

    // Admin shortcut (button only appears for the admin account; the server re-checks every request).
    if (me.isAdmin) {
      const host = $(".dashboard-actions") || $(".nav-links");
      if (host && !$("[data-kx-admin]", host)) {
        const a = document.createElement("a");
        a.href = "admin.html"; a.setAttribute("data-kx-admin", "");
        a.textContent = "Admin";
        if (host.classList.contains("dashboard-actions")) { a.className = "button button-outline button-small"; host.insertBefore(a, host.firstChild); }
        else host.appendChild(a);
      }
      if (status.maintenance) {
        const pill = document.createElement("div");
        pill.className = "kx-maint-pill";
        pill.innerHTML = '<i></i> Maintenance ON — only you can use the site. <a href="admin.html">Control room</a>';
        document.body.appendChild(pill);
      }
    }

    if (status.maintenance && !me.isAdmin) {
      wall("Down for maintenance", status.message || "We'll be back shortly.", true);
      return;
    }

    if (status.announcement && !sessionStorage.getItem("kx-ann-" + status.announcement.length + status.announcement.slice(0, 12))) {
      const key = "kx-ann-" + status.announcement.length + status.announcement.slice(0, 12);
      const bar = document.createElement("div");
      bar.className = "kx-announce";
      bar.setAttribute("role", "status");
      bar.innerHTML = '<span class="open-dot" aria-hidden="true"></span><span>' + esc(status.announcement) + '</span><button type="button" aria-label="Dismiss">×</button>';
      $("button", bar).addEventListener("click", () => { try { sessionStorage.setItem(key, "1"); } catch (_) {} bar.remove(); });
      document.body.appendChild(bar);
    }

    function wall(title, message, allowStaff) {
      const el = document.createElement("div");
      el.className = "kx-wall";
      el.setAttribute("role", "alertdialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-labelledby", "kx-wall-title");
      el.innerHTML =
        '<div class="kx-wall-card">' +
        '<div class="kx-wall-kx" aria-hidden="true">KX</div>' +
        '<p class="eyebrow"><span class="open-dot" aria-hidden="true"></span> ' + (allowStaff ? "Signal paused" : "Access restricted") + '</p>' +
        '<h2 id="kx-wall-title">' + esc(title) + '</h2>' +
        '<p class="kx-wall-msg">' + esc(message) + '</p>' +
        (allowStaff
          ? '<button class="kx-wall-staff" type="button">Admin sign-in</button>' +
            '<form class="kx-wall-form" hidden><input name="email" type="email" placeholder="Email" autocomplete="email" required>' +
            '<input name="password" type="password" placeholder="Password" autocomplete="current-password" required>' +
            '<button class="button" type="submit">Sign in</button><p class="kx-wall-err" role="status"></p></form>'
          : "") +
        '</div>';
      document.body.appendChild(el);
      document.body.style.overflow = "hidden";
      if (!allowStaff) return;
      const form = $(".kx-wall-form", el);
      $(".kx-wall-staff", el).addEventListener("click", (e) => { e.currentTarget.hidden = true; form.hidden = false; $("input", form).focus(); });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const err = $(".kx-wall-err", form), btn = $("button", form);
        btn.disabled = true; err.textContent = "";
        try {
          const r = await fetch(API + "/api/login", {
            method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: form.email.value, password: form.password.value })
          });
          const body = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(r.status === 503 ? "Only the site admin can sign in right now." : body.error || "Sign-in failed.");
          location.reload();
        } catch (error) { err.textContent = error.message; btn.disabled = false; }
      });
    }
  })();

  /* ------------------------------------------------------------------
     Copy-to-clipboard buttons
     ------------------------------------------------------------------ */
  $$("[data-copy]").forEach((btn) => {
    const original = btn.innerHTML;
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copy;
      try { await navigator.clipboard.writeText(text); }
      catch (_) {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (__) {}
        ta.remove();
      }
      btn.textContent = "Copied ✓";
      setTimeout(() => { btn.innerHTML = original; }, 1600);
    });
  });
})();
