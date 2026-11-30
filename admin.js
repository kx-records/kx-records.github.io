/* KX Records — admin control room. All permissions are enforced by the server;
   this page only renders what the API allows the admin account to see. */
(() => {
  "use strict";
  const API = String(window.KX_API_BASE_URL || "").replace(/\/$/, "");
  const $ = (s, c = document) => c.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (iso) => new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  let data = null;
  let toastTimer;

  async function api(path, { method = "GET", body } = {}) {
    const response = await fetch(API + path, {
      method, credentials: "include", headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let json = {};
    try { json = await response.json(); } catch (_) {}
    if (!response.ok) { const error = new Error(json.error || "Request failed."); error.status = response.status; throw error; }
    return json;
  }
  function toast(message, isError = false) {
    const el = $("#ad-toast");
    el.textContent = message;
    el.classList.toggle("is-error", isError);
    el.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-on"), 3200);
  }
  const run = async (fn, okMessage) => {
    try { const result = await fn(); if (okMessage) toast(okMessage); await load(); return result; }
    catch (error) { toast(error.message, true); }
  };

  function render() {
    const { settings, stats, users, blocks, log } = data;
    $("#ad-maint-banner").hidden = !settings.maintenance;
    const sw = (id, on) => { const el = $(id); el.setAttribute("aria-checked", String(on)); el.disabled = false; };
    sw("#sw-maintenance", settings.maintenance);
    sw("#sw-registrations", settings.registrationsOpen);
    sw("#sw-submissions", settings.submissionsOpen);
    if (document.activeElement !== $("#ad-message")) $("#ad-message").value = settings.maintenanceMessage;
    if (document.activeElement !== $("#ad-announcement")) $("#ad-announcement").value = settings.announcement;
    $("#ad-yourip").textContent = data.yourIp ? `Your IP: ${data.yourIp}` : "";

    $("#ad-stats").innerHTML = [
      ["Accounts", stats.users], ["Demos", stats.demos], ["Pending", stats.pending], ["Approved", stats.approved], ["Active blocks", stats.blocks]
    ].map(([label, n]) => `<div class="ad-stat"><b>${esc(n)}</b><span>${esc(label)}</span></div>`).join("");

    $("#ad-blocks").innerHTML = blocks.length ? blocks.map((b) => `
      <div class="ad-row is-blocked">
        <div class="ad-main"><b><span class="ad-tag bad">${b.kind === "ip" ? "IP" : "Email"}</span>${esc(b.value)}</b><small>${esc(b.reason || "No reason given")}</small></div>
        <div class="ad-meta">By ${esc(b.createdBy)}<br>${esc(fmt(b.createdAt))}</div>
        <div class="ad-actions"><button class="button button-outline button-small" data-unblock="${esc(b.id)}" type="button">Remove</button></div>
      </div>`).join("") : '<p class="ad-empty">No active blocks.</p>';

    renderUsers();
    $("#ad-log").innerHTML = log.length ? log.map((l) => `<div><span>${esc(fmt(l.at))}</span><span>${esc(l.actor)}</span><span><em>${esc(l.action)}</em></span><span title="${esc(l.ip)}">${esc(l.detail)}</span></div>`).join("") : '<p class="ad-empty">Nothing logged yet.</p>';
  }

  function renderUsers() {
    const q = $("#ad-search").value.trim().toLowerCase();
    const list = data.users.filter((u) => !q || `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q));
    const blockFor = (email) => data.blocks.find((b) => b.kind === "email" && b.value === email.toLowerCase());
    $("#ad-users").innerHTML = list.length ? list.map((u) => {
      const privileged = u.role === "owner" || u.role === "developer";
      const actions = privileged ? '<span class="ad-tag ok">Protected</span>' : `
        <button class="button button-outline button-small" data-signout="${esc(u.id)}" type="button">Sign out</button>
        ${u.blocked ? `<button class="button button-small" data-unblock="${esc((blockFor(u.email) || {}).id)}" type="button">Unblock</button>`
                    : `<button class="button button-outline button-small" data-block-email="${esc(u.email)}" type="button">Block</button>`}`;
      return `<div class="ad-row${u.blocked ? " is-blocked" : ""}">
        <div class="ad-main"><b>${esc(u.name)}${u.blocked ? ' <span class="ad-tag bad">Blocked</span>' : ""}</b><small>${esc(u.email)}</small></div>
        <div class="ad-meta"><span class="ad-tag">${esc(u.role)}</span>${esc(u.demos)} demo${u.demos === 1 ? "" : "s"}<br>Joined ${esc(fmt(u.createdAt))}</div>
        <div class="ad-actions">${actions}</div></div>`;
    }).join("") : '<p class="ad-empty">No accounts match.</p>';
  }

  async function load() { data = await api("/api/admin/overview"); render(); }

  async function setSetting(patch, okMessage) {
    document.querySelectorAll(".ad-switch").forEach((b) => { b.disabled = true; });
    await run(() => api("/api/admin/settings", { method: "PUT", body: patch }), okMessage);
    document.querySelectorAll(".ad-switch").forEach((b) => { b.disabled = false; });
  }

  function bind() {
    $("#sw-maintenance").addEventListener("click", () => {
      const turningOn = data.settings.maintenance === false;
      if (turningOn && !confirm("Turn ON maintenance mode? Visitors will see the maintenance screen and the API will reject everyone except you.")) return;
      setSetting({ maintenance: turningOn }, turningOn ? "Maintenance mode is ON." : "Maintenance mode is OFF — site is live.");
    });
    $("#sw-registrations").addEventListener("click", () => setSetting({ registrationsOpen: !data.settings.registrationsOpen }, "Registration setting saved."));
    $("#sw-submissions").addEventListener("click", () => setSetting({ submissionsOpen: !data.settings.submissionsOpen }, "Submission setting saved."));
    $("#ad-save-message").addEventListener("click", () => setSetting({ maintenanceMessage: $("#ad-message").value }, "Maintenance message saved."));
    $("#ad-save-announcement").addEventListener("click", () => setSetting({ announcement: $("#ad-announcement").value }, "Announcement published."));
    $("#ad-clear-announcement").addEventListener("click", () => { $("#ad-announcement").value = ""; setSetting({ announcement: "" }, "Announcement cleared."); });
    $("#ad-refresh").addEventListener("click", () => run(() => Promise.resolve(), "Refreshed."));
    $("#ad-search").addEventListener("input", () => data && renderUsers());

    $("#ad-kind").addEventListener("change", (e) => {
      $("#ad-value").placeholder = e.target.value === "ip" ? "203.0.113.7 or 203.0.113.0/24" : "person@example.com";
    });
    $("#ad-blockform").addEventListener("submit", async (e) => {
      e.preventDefault();
      const value = $("#ad-value").value.trim();
      if (!value) return;
      const ok = await run(() => api("/api/admin/blocks", { method: "POST", body: { kind: $("#ad-kind").value, value, reason: $("#ad-reason").value } }), "Block added.");
      if (ok !== undefined) { $("#ad-value").value = ""; $("#ad-reason").value = ""; }
    });

    document.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.dataset.unblock) run(() => api(`/api/admin/blocks/${encodeURIComponent(t.dataset.unblock)}`, { method: "DELETE" }), "Block removed.");
      else if (t.dataset.blockEmail) {
        const reason = prompt(`Block ${t.dataset.blockEmail}? Optional reason:`, "");
        if (reason === null) return;
        run(() => api("/api/admin/blocks", { method: "POST", body: { kind: "email", value: t.dataset.blockEmail, reason } }), "User blocked and signed out.");
      } else if (t.dataset.signout) run(() => api(`/api/admin/users/${encodeURIComponent(t.dataset.signout)}/signout`, { method: "POST" }), "User signed out.");
    });
    $("#ad-signout-all").addEventListener("click", () => {
      if (confirm("Sign out every other user right now?")) run(() => api("/api/admin/signout-all", { method: "POST" }), "Everyone else was signed out.");
    });
    $("#logout-button").addEventListener("click", async () => {
      try { await api("/api/logout", { method: "POST" }); } catch (_) {}
      (window.kxNavigate || ((u) => location.assign(u)))("/", "Home");
    });
  }

  (async () => {
    const check = $("#admin-check");
    try {
      const me = await api("/api/me");
      if (!me.user || !me.isAdmin) throw Object.assign(new Error("denied"), { status: 403 });
      $("#session-status").textContent = me.user.email;
      await load();
      check.hidden = true;
      $("#admin-main").hidden = false;
      bind();
    } catch (error) {
      // Not the admin (or the API is unreachable): show nothing about the panel and go home.
      if (error.status === 403 || error.status === 401 || error.message === "denied") {
        check.textContent = "Not found.";
        check.classList.add("is-denied");
        setTimeout(() => location.replace("/"), 900);
      } else {
        check.textContent = error.message || "Could not reach the server. Is it awake?";
        check.classList.add("is-denied");
      }
    }
  })();
})();
