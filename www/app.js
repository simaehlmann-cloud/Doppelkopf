/* Kreuzdame – Oberfläche, Speicher und Gerätefunktionen */
(function () {
  "use strict";
  const DK = window.DK;
  const APP_VERSION = "2.14.2";
  const LS_KEY = "kreuzdame.v2";
  const BK_KEY = "kreuzdame.sicherungen";
  const TRASH_DAYS = 30;
  const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

  /* ---------- Gerät (Capacitor in der App, sonst Browser) ---------- */
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = (name) => (Cap && Cap.Plugins ? Cap.Plugins[name] : null);

  /* ---------- Daten ---------- */
  let DATA = emptyData();
  function emptyData() {
    return { version: 2, players: [], defaults: DK.defaultSettings(), sessions: {}, trash: [], lastExport: 0, view: { block: "laufend" } };
  }
  function normalize(d) {
    const out = Object.assign(emptyData(), d || {});
    out.players = Array.isArray(out.players) ? out.players.filter((p) => p && p.id && p.name) : [];
    for (const p of out.players) {
      if (typeof p.foto !== "string" || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(p.foto)) delete p.foto;
      p.nick = typeof p.nick === "string" ? p.nick.slice(0, 30) : "";
      p.info = typeof p.info === "string" ? p.info.slice(0, 500) : "";
      if (p.hidden !== true) delete p.hidden; // aus dem Spielerpool genommen (alte Abende bleiben)
    }
    for (const p of out.players) if (!(p.color >= 0 && p.color < NCOL)) p.color = freeColor(out.players.filter((x) => x !== p && x.color >= 0).map((x) => x.color));
    out.defaults = DK.normalizeSettings(out.defaults);
    out.sessions = out.sessions && typeof out.sessions === "object" ? out.sessions : {};
    // Papierkorb: Einträge älter als 30 Tage verschwinden endgültig
    const limit = Date.now() - TRASH_DAYS * 86400000;
    out.trash = Array.isArray(out.trash) ? out.trash.filter((t) => t && t.ts > limit && (t.type === "game" || t.type === "session")) : [];
    out.lastExport = Number(out.lastExport) || 0;
    out.view = { block: out.view && out.view.block === "einzel" ? "einzel" : "laufend" };
    out.migr = Array.isArray(out.migr) ? out.migr.filter((x) => typeof x === "string") : [];
    for (const s of Object.values(out.sessions)) {
      s.settings = DK.normalizeSettings(s.settings);
      s.games = Array.isArray(s.games) ? s.games : [];
      s.bockExtra = Array.isArray(s.bockExtra) ? s.bockExtra : [];
      s.sitz = Array.isArray(s.sitz) ? s.sitz.filter((c) => c && DK.validOrder(c.order, (s.players || []).length)) : [];
      s.playerIds = Array.isArray(s.playerIds) ? s.playerIds : [];
      // Ältere oder importierte Abende: fehlende Spieler-IDs nachtragen
      if (s.playerIds.length !== (s.players || []).length) {
        s.playerIds = (s.players || []).map((name) => ensurePlayer(out, name).id);
      }
    }
    return out;
  }
  /* ---------- Spielerfarben ---------- */
  const NCOL = 6;
  const COLOR_NAMES = ["Salbei", "Himmelblau", "Sand", "Rosé", "Flieder", "Grau"];
  /** Die am wenigsten benutzte Farbe (bei Gleichstand die erste). */
  function freeColor(used) {
    const cnt = Array(NCOL).fill(0);
    for (const c of used) if (c >= 0 && c < NCOL) cnt[c]++;
    return cnt.indexOf(Math.min(...cnt));
  }
  /** Farben für eine Tischrunde: jeder behält seine Farbe, doppelte weichen auf eine freie aus. */
  function tableColors(wanted) {
    const taken = [];
    return wanted.map((c) => {
      const col = c >= 0 && !taken.includes(c) ? c : freeColor(taken.concat(wanted.filter((x) => x >= 0 && !taken.includes(x))));
      taken.push(col);
      return col;
    });
  }
  function playerColor(id) {
    const p = DATA.players.find((x) => x.id === id);
    return p && p.color >= 0 ? p.color : -1;
  }
  function sessionColors(s) {
    return tableColors(s.playerIds.map(playerColor));
  }
  function neuColors() {
    return tableColors(neu.players.map((n) => { const p = DATA.players.find((x) => x.name.toLowerCase() === n.toLowerCase()); return p && p.color >= 0 ? p.color : -1; }));
  }
  const pc = (c) => `--pc:var(--pc${c});--pi:var(--pi${c})`;
  /** Rundes Profilbild oder „+“ als Knopf zum Profil. */
  function avatar(id, cls, link) {
    const p = DATA.players.find((x) => x.id === id);
    if (!p) return "";
    const inner = p.foto ? `<img src="${p.foto}" alt="">` : `<span aria-hidden="true">+</span>`;
    const st = pc(p.color >= 0 ? p.color : 0);
    return link === false
      ? (p.foto ? `<span class="av ${cls || ""}" style="${st}">${inner}</span>` : "")
      : `<a class="av ${cls || ""} ${p.foto ? "" : "leer"}" style="${st}" href="#spieler-${esc(p.id)}" aria-label="Profil von ${esc(p.name)}">${inner}</a>`;
  }

  function ensurePlayer(d, name, color) {
    const n = String(name).trim();
    let p = d.players.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (!p) {
      p = { id: DK.uid(), name: n, color: color >= 0 ? color : freeColor(d.players.map((x) => x.color)) };
      d.players.push(p);
    }
    return p;
  }
  function playerName(s, i) {
    const id = s.playerIds[i];
    const p = DATA.players.find((x) => x.id === id);
    return p ? p.name : s.players[i];
  }
  function names(s) {
    return s.players.map((_, i) => playerName(s, i));
  }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        DATA = normalize(JSON.parse(raw));
        migrateKontraAlten(raw);
      } else {
        DATA.migr = ["kontraAlten"];
        if (isNative) nativeRestorePending = true;
      }
    } catch (e) {
      DATA = emptyData();
      toast("Gespeicherte Daten konnten nicht gelesen werden. Unter Einstellungen → Sicherung findest du ältere Stände.");
    }
  }
  /**
   * Version 2.12: Kontra tippt „Gegen die Alten“ nicht mehr automatisch an.
   * Einmalig: Schalter überall aus und bei gespeicherten Kontra-Spielen „Gegen die Alten“ entfernen.
   * Vorher wird der alte Stand im Gerät gesichert; „Rückgängig“ holt die Spiele zurück.
   */
  function migrateKontraAlten(raw) {
    if (DATA.migr.includes("kontraAlten")) return;
    try { localStorage.setItem(LS_KEY + ".vor-2.12", raw); } catch (e) { /* Speicher knapp: Snapshots bleiben */ }
    const off = () => {
      DATA.defaults.kontraAlten = false;
      for (const s of Object.values(DATA.sessions)) s.settings.kontraAlten = false;
    };
    let n = 0;
    for (const s of Object.values(DATA.sessions)) {
      for (const g of s.games) {
        if (g && g.partei === "kontra" && g.zusatz && g.zusatz.alten > 0) { delete g.zusatz.alten; n++; }
      }
    }
    off();
    DATA.migr.push("kontraAlten");
    save({ snapshot: true });
    if (n) {
      setTimeout(() => toast(`${n} Kontra-${n === 1 ? "Spiel" : "Spiele"} ohne „Gegen die Alten“ neu gerechnet.`, {
        label: "Rückgängig",
        ms: 15000,
        run: () => {
          DATA = normalize(JSON.parse(raw));
          off();
          DATA.migr.push("kontraAlten");
          save({ snapshot: true });
          render();
          toast("Spiele wiederhergestellt. Kontra tippt künftig trotzdem nichts automatisch an.");
        },
      }), 300);
    }
  }
  let lastSnapshot = 0;
  function save(opts) {
    const json = JSON.stringify(DATA);
    try {
      localStorage.setItem(LS_KEY, json);
    } catch (e) {
      // Speicher voll: automatische Sicherungen im Gerät opfern, damit der aktuelle Stand sicher ist.
      try {
        localStorage.removeItem(BK_KEY);
        localStorage.setItem(LS_KEY, json);
        toast("Der Gerätespeicher ist knapp. Speichere bitte eine Sicherungsdatei.");
      } catch (e2) {
        toast("Speichern fehlgeschlagen. Bitte sofort eine Sicherungsdatei speichern.");
      }
    }
    const now = Date.now();
    if ((opts && opts.snapshot) || now - lastSnapshot > 10 * 60 * 1000) {
      lastSnapshot = now;
      snapshot();
    }
  }
  /**
   * iOS darf den Webspeicher der App bei Platzmangel leeren. Ist er beim Start leer, holt die App
   * den Stand aus der Sicherungsdatei im App-Ordner zurück. Bis das geprüft ist, wird die Datei nicht überschrieben.
   */
  let nativeRestorePending = false;
  async function nativeRestore() {
    const fs = plugin("Filesystem");
    if (!nativeRestorePending || !fs) { nativeRestorePending = false; return; }
    try {
      const r = await fs.readFile({ path: "kreuzdame-sicherung.json", directory: "DATA", encoding: "utf8" });
      const text = typeof r.data === "string" ? r.data : "";
      const v = JSON.parse(text);
      const had = Object.keys(DATA.sessions).length || DATA.players.length;
      if (!had && v && v.sessions && (Object.keys(v.sessions).length || (v.players || []).length)) {
        DATA = normalize(v);
        nativeRestorePending = false;
        migrateKontraAlten(text);
        save({ snapshot: true });
        render();
        toast("Eure Daten wurden aus der Sicherungsdatei der App wiederhergestellt.");
        return;
      }
    } catch (e) {
      /* keine Sicherungsdatei: neue Installation */
    }
    nativeRestorePending = false;
  }
  /** Automatische Sicherung: die letzten 10 Stände im Gerät, in der App zusätzlich als Datei. */
  function snapshot() {
    const json = JSON.stringify(DATA);
    try {
      const list = JSON.parse(localStorage.getItem(BK_KEY) || "[]");
      list.unshift({ ts: Date.now(), games: countGames(), data: json });
      while (list.length > 10) list.pop();
      // Passt es nicht mehr in den Speicher, fallen die ältesten Sicherungen weg.
      for (;;) {
        try { localStorage.setItem(BK_KEY, JSON.stringify(list)); break; }
        catch (e) { if (list.length <= 1) { localStorage.removeItem(BK_KEY); break; } list.pop(); }
      }
    } catch (e) {
      /* Sicherung im Gerät überspringen */
    }
    const fs = plugin("Filesystem");
    if (isNative && fs && !nativeRestorePending) {
      fs.writeFile({ path: "kreuzdame-sicherung.json", data: json, directory: "DATA", encoding: "utf8" }).catch(() => {});
    }
  }
  function countGames() {
    return Object.values(DATA.sessions).reduce((a, s) => a + (s.demo ? 0 : s.games.length), 0);
  }
  function backups() {
    try {
      return JSON.parse(localStorage.getItem(BK_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }

  /* ---------- Hilfen ---------- */
  const $ = (s) => document.querySelector(s);
  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const sgn = (n) => (n > 0 ? "+" + fmtN(n) : n < 0 ? "−" + fmtN(Math.abs(n)) : "0");
  const fmtN = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
  const cls = (n) => (n > 0 ? "pos" : n < 0 ? "neg" : "");
  const euro = DK.euro;
  const fmtDate = (ts) => new Date(ts).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const plural = (n, one, many) => (n === 1 ? one : many);
  /** Liest eine Zahl wie "-1,50", "−3" oder "12". Leer oder ungültig = 0. */
  function parseNum(v) {
    const n = Number(String(v ?? "").trim().replace(/\s/g, "").replace("−", "-").replace(",", "."));
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  const fmtVal = (v, unit) => (unit === "euro" ? euro(Math.round(v * 100)) : sgn(v));
  function flipSign(str) {
    const t = String(str || "").trim();
    if (!t) return "-";
    return t.startsWith("-") || t.startsWith("−") ? t.slice(1) : "-" + t;
  }
  /** Eingabefelder für Startwerte. prefix trennt "neu" und "abend". */
  function startInputs(prefix, unit, labels, vals) {
    return `<div class="seg" role="group" aria-label="Einheit"><button data-act="${prefix}-unit" data-v="tacken" aria-pressed="${unit !== "euro"}">in Tacken</button><button data-act="${prefix}-unit" data-v="euro" aria-pressed="${unit === "euro"}">in Euro</button></div>
      <div class="listed">${labels.map((nm, i) => `<div class="lrow" style="grid-template-columns:minmax(0,1fr) 110px auto"><label for="${prefix}-sv-${i}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}</label>
        <input class="input numin" id="${prefix}-sv-${i}" data-sv="${prefix}" data-i="${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(vals[i] ?? "")}">
        <button class="iconbtn" data-act="${prefix}-sign" data-i="${i}" aria-label="Vorzeichen von ${esc(nm)} umdrehen">±</button></div>`).join("")}</div>
      <p class="small muted" id="${prefix}-svsum">${startSumText(unit, vals, labels.length)}</p>`;
  }
  function startSumText(unit, vals, n) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += parseNum(vals[i]);
    sum = Math.round(sum * 100) / 100;
    return sum === 0 ? "Summe 0: passt." : `Achtung: Die Summe ist ${fmtVal(sum, unit)}, normalerweise ist sie 0. Bitte prüfen (mit ± drehst du das Vorzeichen).`;
  }

  let toastTimer;
  function toast(text, action) {
    let el = $(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ""}`;
    if (action) el.querySelector("button").onclick = () => { el.remove(); action.run(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), action ? action.ms || 6000 : 2600);
  }

  /* ---------- Routing ---------- */
  let route = "start", routeArg = null, tab = "stand", armed = null, startEdit = null, sitzEdit = null;
  function parseHash() {
    const h = (location.hash || "").replace(/^#/, "");
    if (h.startsWith("abend-")) { route = "abend"; routeArg = h.slice(6); }
    else if (h.startsWith("spieler-")) { route = "spieler"; routeArg = h.slice(8); }
    else if (["start", "neu", "einstellungen", "statistik"].includes(h)) { route = h; routeArg = null; }
    else { route = "start"; routeArg = null; }
  }
  function go(h) {
    if (location.hash === "#" + h) { parseHash(); render(); } else location.hash = h;
  }
  window.addEventListener("hashchange", () => {
    parseHash();
    closeSheet(true);
    tab = "stand";
    armed = null;
    startEdit = null;
    sitzEdit = null;
    render();
    window.scrollTo(0, 0);
  });
  const current = () => (route === "abend" ? DATA.sessions[routeArg] : null);

  function render() {
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const on = a.dataset.nav === route || ((route === "neu" || route === "abend") && a.dataset.nav === "start");
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    const app = $("#app");
    if (route === "neu") app.innerHTML = viewNeu();
    else if (route === "einstellungen") app.innerHTML = viewEinstellungen();
    else if (route === "statistik") app.innerHTML = viewStatistik();
    else if (route === "spieler") app.innerHTML = viewSpieler(routeArg);
    else if (route === "abend") { const s = current(); app.innerHTML = s ? viewAbend(s) : viewMissing(); }
    else app.innerHTML = viewStart();
    renderSheet();
    updateWakeLock();
    measureBars();
  }
  /** Höhe der festen Leisten als CSS-Variablen, damit Reiter und Tabellenköpfe darunter andocken. */
  function measureBars() {
    const root = document.documentElement.style;
    const top = $(".top"), tb = $(".tabbar");
    if (top) root.setProperty("--toph", top.offsetHeight + "px");
    root.setProperty("--tabh", tb ? tb.offsetHeight + "px" : "0px");
    // Lange Tabellen scrollen in sich. Sie dürfen nur so hoch sein, dass ihr Kopf auch ganz unten
    // auf der Seite noch unter den festen Leisten sichtbar bleibt.
    const bars = (top ? top.offsetHeight : 0) + (tb ? tb.offsetHeight : 0);
    document.querySelectorAll(".pad.scrolly").forEach((el) => {
      el.style.maxHeight = "";
      const below = document.documentElement.scrollHeight - (el.getBoundingClientRect().bottom + window.scrollY);
      el.style.maxHeight = Math.max(240, window.innerHeight - bars - Math.max(0, below) - 12) + "px";
      const ges = el.querySelector("tr.gesamt");
      el.style.setProperty("--gesh", (ges ? ges.offsetHeight : 0) + "px");
    });
  }
  window.addEventListener("resize", measureBars);
  function viewMissing() {
    return `<main class="wrap"><div class="empty"><h2>Diesen Abend gibt es nicht mehr</h2><p class="muted">Vielleicht wurde er gelöscht.</p><a class="btn primary" href="#start">Zur Startseite</a></div></main>`;
  }

  /* ---------- Bildschirm wach halten ---------- */
  let wakeSentinel = null, wakeWanted = false;
  async function updateWakeLock() {
    const s = current();
    const want = !!(s && !s.closed && s.settings.wachHalten && document.visibilityState === "visible");
    if (want === wakeWanted && (!want || wakeSentinel || isNative)) return;
    wakeWanted = want;
    try {
      const ka = plugin("KeepAwake");
      if (isNative && ka) { want ? await ka.keepAwake() : await ka.allowSleep(); return; }
      if (want && navigator.wakeLock) {
        wakeSentinel = await navigator.wakeLock.request("screen");
        wakeSentinel.addEventListener("release", () => { wakeSentinel = null; wakeWanted = false; });
      } else if (!want && wakeSentinel) {
        await wakeSentinel.release();
        wakeSentinel = null;
      }
    } catch (e) {
      wakeSentinel = null; // Nicht unterstützt oder abgelehnt: dann eben nicht.
    }
  }
  document.addEventListener("visibilitychange", () => { wakeWanted = false; wakeSentinel = null; updateWakeLock(); });

  /* ---------- Teilen, Kopieren, Datei ---------- */
  async function shareText(title, text) {
    const sh = plugin("Share");
    try {
      if (isNative && sh) { await sh.share({ title, text, dialogTitle: title }); return; }
      if (navigator.share) { await navigator.share({ title, text }); return; }
    } catch (e) {
      if (e && (e.name === "AbortError" || /cancel/i.test(String(e.message)))) return;
    }
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("In die Zwischenablage kopiert");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
      ta.remove();
      toast(ok ? "In die Zwischenablage kopiert" : "Kopieren geht hier leider nicht");
    }
  }
  async function exportFile() {
    const json = JSON.stringify(DATA, null, 1);
    const name = `kreuzdame-${new Date().toISOString().slice(0, 10)}.json`;
    const fs = plugin("Filesystem"), sh = plugin("Share");
    try {
      if (isNative && fs && sh) {
        const w = await fs.writeFile({ path: name, data: json, directory: "CACHE", encoding: "utf8" });
        await sh.share({ title: "Kreuzdame-Sicherung", files: [w.uri], dialogTitle: "Sicherung speichern" });
        markExported();
        return;
      }
      const blob = new Blob([json], { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [new File([blob], name)] })) {
        await navigator.share({ files: [new File([blob], name, { type: "application/json" })], title: "Kreuzdame-Sicherung" });
        markExported();
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast("Sicherung wird heruntergeladen");
      markExported();
    } catch (e) {
      if (e && (e.name === "AbortError" || /cancel/i.test(String(e.message)))) return;
      copyText(json);
      toast("Teilen ging nicht. Die Sicherung ist in der Zwischenablage: in eine Notiz oder Nachricht einfügen.");
    }
  }
  function markExported() {
    DATA.lastExport = Date.now();
    save();
    render();
  }
  /** Gibt es Änderungen, die noch in keiner Sicherungsdatei stecken? */
  function backupState() {
    const real = Object.values(DATA.sessions).filter((s) => !s.demo && s.games.length);
    if (!real.length) return null;
    const lastChange = Math.max(...real.map((s) => s.updated || s.created));
    const days = DATA.lastExport ? Math.floor((Date.now() - DATA.lastExport) / 86400000) : null;
    const unsaved = lastChange > DATA.lastExport;
    // Noch nie gesichert: erst mahnen, wenn ein Abend beendet ist oder die Daten älter als einen Tag sind.
    const oldest = Math.min(...real.map((s) => s.created));
    const due = DATA.lastExport ? days >= 7 : real.some((s) => s.closed) || Date.now() - oldest > 86400000;
    return { never: !DATA.lastExport, days, unsaved, warn: unsaved && due };
  }
  function agoText(days) {
    return days === 0 ? "heute" : days === 1 ? "gestern" : `vor ${days} Tagen`;
  }
  /* ---------- Papierkorb ---------- */
  function toTrash(entry) {
    entry.id = DK.uid();
    entry.ts = Date.now();
    DATA.trash.unshift(entry);
    return entry.id;
  }
  function takeFromTrash(id) {
    const i = DATA.trash.findIndex((t) => t.id === id);
    return i < 0 ? null : DATA.trash.splice(i, 1)[0];
  }
  function restoreEntry(t) {
    if (t.type === "session") {
      DATA.sessions[t.session.id] = t.session;
      return true;
    }
    const s = DATA.sessions[t.sessionId];
    if (!s) return false;
    const idx = Math.min(t.index, s.games.length);
    s.games.splice(idx, 0, t.game);
    s.bockExtra = s.bockExtra.map((e) => (e.afterGame >= idx ? Object.assign({}, e, { afterGame: e.afterGame + 1 }) : e));
    const shifted = t.sitzShift || [];
    s.sitz = (s.sitz || []).map((c) => (shifted.includes(c.id) ? Object.assign({}, c, { beforeGame: c.beforeGame + 1 }) : c));
    s.updated = Date.now();
    return true;
  }
  function restoreFromTrash(id) {
    const t = DATA.trash.find((x) => x.id === id);
    if (!t) return;
    if (!restoreEntry(t)) { toast("Der Abend dazu ist auch gelöscht. Hol zuerst den Abend zurück."); return; }
    takeFromTrash(id);
    save();
    render();
    toast(t.type === "session" ? "Abend wiederhergestellt" : `Spiel wiederhergestellt in „${DATA.sessions[t.sessionId].name}“`);
  }
  function importJSON(text) {
    let v;
    try { v = JSON.parse(text); } catch (e) { toast("Die Datei ist keine Kreuzdame-Sicherung."); return; }
    if (!v || typeof v !== "object" || !v.sessions) { toast("Die Datei ist keine Kreuzdame-Sicherung."); return; }
    snapshot(); // alten Stand vorher sichern
    DATA = normalize(v);
    save({ snapshot: true });
    render();
    toast("Sicherung übernommen. Der alte Stand liegt in den Sicherungen.");
  }

  /* ---------- Karten-Grafik ---------- */
  function cardSVG(rank, suit, red) {
    const c = red ? "#c2342a" : "#16201c";
    const g = { club: "♣", heart: "♥", diamond: "♦", spade: "♠" }[suit];
    const corner = `<text x="11" y="27" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="22" fill="${c}">${rank}</text><text x="12" y="47" font-size="18" fill="${c}">${g}</text>`;
    return `<svg viewBox="0 0 118 170" aria-hidden="true"><rect x="1" y="1" width="116" height="168" rx="10" fill="#fbfcfb" stroke="#cfd8d3"/>${corner}<g transform="rotate(180 59 85)">${corner}</g><rect x="26" y="36" width="66" height="98" rx="6" fill="none" stroke="${c}" stroke-opacity=".25"/><text x="59" y="104" text-anchor="middle" font-size="52" fill="${c}">${g}</text></svg>`;
  }

  /* ---------- Startseite ---------- */
  const sortedSessions = () => Object.values(DATA.sessions).sort((a, b) => (b.updated || b.created) - (a.updated || a.created));

  function allTime() {
    const m = {};
    for (const s of Object.values(DATA.sessions)) {
      if (s.demo) continue;
      const rp = DK.replay(s);
      const bal = DK.money(rp);
      s.playerIds.forEach((id, i) => {
        const e = (m[id] = m[id] || { id, name: playerName(s, i), pts: 0, cents: 0, abende: 0, games: 0, won: 0, solos: 0, solosWon: 0 });
        e.pts += rp.totals[i];
        e.cents += bal[i];
        e.abende++;
      });
      s.games.forEach((g, gi) => {
        const r = rp.results[gi];
        for (const p of g.active || []) {
          const e = m[s.playerIds[p]];
          if (!e) continue;
          e.games++;
          const won = g.kind === "direkt" ? (r.scores[p] || 0) > 0 : g.kind === "solo" ? (p === g.soloist ? g.soloWon : !g.soloWon) : (g.winners || []).includes(p);
          if (won) e.won++;
          if (g.kind === "solo" && p === g.soloist) { e.solos++; if (g.soloWon) e.solosWon++; }
        }
        void r;
      });
    }
    return Object.values(m).sort((a, b) => b.cents - a.cents || b.pts - a.pts);
  }

  let showAllSessions = false;
  function viewStart() {
    const ss = sortedSessions();
    const open = ss.find((s) => !s.closed && !s.demo);
    const top = allTime().slice(0, 6);
    let h = `<section class="hero"><div class="wrap">
      <div><h1>Auf geht’s zur nächsten <em>DOKO-Runde</em></h1>
      <p class="lead">Gewinner antippen, Tacken eintragen, fertig. Bock, Geber und Abrechnung zählt Kreuzdame mit.</p>
      <div class="ctas">${open ? `<a class="btn gold" href="#abend-${esc(open.id)}">Weiterspielen: ${esc(open.name)}</a><a class="btn ghost-light" href="#neu">Neuer Abend</a>` : `<a class="btn gold" href="#neu">Neuen Spielabend starten</a>`}</div></div>
      <div class="fan">${cardSVG("D", "club")}${cardSVG("10", "heart", true)}${cardSVG("A", "diamond", true)}</div>
    </div></section><main class="wrap">`;
    const bs = backupState();
    if (bs && bs.warn) h += `<div class="banner"><span><b>${bs.never ? "Noch keine Sicherung gespeichert." : `Letzte Sicherung ${agoText(bs.days)}.`}</b> Speichere eine Sicherungsdatei, damit eure Spielstände auch bei Handyverlust erhalten bleiben.</span><button class="btn small" data-act="export">Jetzt sichern</button></div>`;
    h += `<section><div class="sec-head"><h2>Spielabende</h2>${ss.length ? `<a class="linkbtn" href="#neu">Neuer Abend</a>` : ""}</div>`;
    if (!ss.length) {
      h += `<div class="empty"><h3>Noch kein Abend eingetragen</h3><p class="muted">Leg einen Abend an, wählt eure Regeln, und los geht’s. Oder schau dir zuerst einen Beispielabend an.</p><div class="row"><a class="btn primary" href="#neu">Ersten Abend anlegen</a><button class="btn" data-act="demo">Beispielabend ansehen</button></div></div>`;
    } else {
      h += `<div class="sessions">` + (showAllSessions ? ss : ss.slice(0, 15)).map((s) => {
        const d = new Date(s.created);
        const rp = DK.replay(s);
        const nm = names(s);
        let lead = null;
        rp.totals.forEach((v, i) => { if (!lead || v > lead[0]) lead = [v, i]; });
        return `<a class="srow" href="#abend-${esc(s.id)}"><div class="date"><b>${d.getDate()}</b><span>${MON[d.getMonth()]}</span></div>
        <div style="min-width:0"><div class="row" style="gap:6px"><b>${esc(s.name)}</b>${s.demo ? `<span class="pill demo">Beispiel</span>` : ""}${!s.closed && !s.demo ? `<span class="pill live">läuft</span>` : ""}${rp.next.level && !s.closed ? `<span class="pill bock">${DK.BOCK_NAMES[rp.next.level]}</span>` : ""}</div>
        <div class="who">${s.games.length} ${plural(s.games.length, "Spiel", "Spiele")} · ${nm.map(esc).join(", ")}</div></div>
        <div class="num small ${cls(lead ? lead[0] : 0)}">${lead && s.games.length ? esc(nm[lead[1]]) + " " + sgn(lead[0]) : ""}</div></a>`;
      }).join("") + `</div>`;
      if (ss.length > 15 && !showAllSessions) h += `<button class="btn small" style="align-self:flex-start" data-act="show-all">Alle ${ss.length} Abende anzeigen</button>`;
    }
    h += `</section>`;
    if (top.length) {
      h += `<section><div class="sec-head"><h2>Ewige Tabelle</h2><a class="linkbtn" href="#statistik">Alle Zahlen</a></div><div class="leader">` +
        top.map((p, i) => `<div class="lcard tint" style="${pc(Math.max(0, playerColor(p.id)))}"><span class="rank">${i + 1}.</span><span class="nm">${avatar(p.id, "sm")}${esc(p.name)}</span><span class="pt ${cls(p.cents)}">${euro(p.cents)}</span><span class="small muted">${p.abende} ${plural(p.abende, "Abend", "Abende")} · ${p.games ? Math.round((p.won / p.games) * 100) : 0} % gewonnen</span></div>`).join("") + `</div></section>`;
    }
    h += `<section><h2>Eure Regeln</h2><div class="panel" style="display:flex;flex-direction:column;gap:10px"><p class="muted">${esc(rulesSummary(DATA.defaults))}</p><div><a class="btn small" href="#einstellungen">Regeln anpassen</a></div></div></section>`;
    h += `<section><div class="teaser"><span class="suit" aria-hidden="true">♠</span><div><h3>Skat kommt später dazu</h3><p class="muted small">Eure Spieler und Abende bleiben dabei erhalten.</p></div></div></section></main>`;
    return h;
  }

  /** Kurzer Satz zum Höchstbetrag, z. B. „Höchstbetrag 5,00 € pro Spiel (Solist bis 15,00 €)“. */
  function limitText(S) {
    if (!S.limitEuro) return "kein Höchstbetrag";
    const L = Math.round(S.limitEuro * 100);
    return S.limitModus === "spiel" ? `Höchstbetrag ${euro(L)} pro Spiel (${S.aussetzerImSolo ? "Solist je Gegenspieler" : "Solist bis " + euro(L * 3)})` : `Höchstbetrag ${euro(L)} pro Abend`;
  }

  /** Namen der Regeln, die sich zwischen zwei Regelsätzen unterscheiden. */
  const RULE_NAMES = {
    tackenCent: "Cent pro Tacken", limitEuro: "Höchstbetrag", limitModus: "Höchstbetrag", schreibweise: "Schreibweise",
    soloModus: "Wert eines Solos", aussetzerImSolo: "Aussetzer im Solo", subErlaubt: "Sub/In", inErlaubt: "Sub/In",
    schwarzWertung: "Schwarz", schwarzBock: "Schwarz", kontraAlten: "Gegen die Alten", faktoren: "Faktoren", zusatz: "Zusatztacken",
  };
  function ruleDiffs(a, b) {
    const out = [];
    for (const k of Object.keys(b)) {
      if (k === "notiz" || k === "wachHalten") continue;
      if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
      const n = RULE_NAMES[k] || (k.startsWith("bock") ? "Bock" : k.startsWith("pflicht") ? "Pflichtsolo" : "Tisch");
      if (!out.includes(n)) out.push(n);
    }
    return out;
  }
  /** Übernimmt die abweichenden Standardregeln in einen Abend (Notiz und Bildschirm-Einstellung bleiben). */
  function defaultsToSession(s) {
    const S = DK.normalizeSettings(s.settings);
    for (const k of Object.keys(DATA.defaults)) if (k !== "notiz" && k !== "wachHalten") S[k] = JSON.parse(JSON.stringify(DATA.defaults[k]));
    s.settings = S;
    s.updated = Date.now();
    save({ snapshot: true });
  }

  function rulesSummary(S) {
    const p = [];
    p.push(S.tackenCent ? `${fmtN(S.tackenCent)} Cent pro Tacken` : "ohne Geld");
    if (S.tackenCent) p.push(limitText(S));
    p.push("Verdoppeln bis " + DK.dopplungsStufen(S).slice(-1)[0] + " (×" + Math.pow(2, DK.dopplungsStufen(S).length) + ")");
    const f = S.faktoren.filter((x) => x.on).map((x) => `${x.name} ×${fmtN(Number(x.mult))}`);
    if (f.length) p.push(f.join(", "));
    p.push(S.bock ? `Bock bis ${DK.BOCK_NAMES[S.bockMax]}` : "ohne Bock");
    p.push(S.soloModus === "doppelt" ? "Solo zählt doppelt" : "Solist ×3");
    if (S.schreibweise === "nurGewinner") p.push("nur Gewinner schreiben");
    if (S.pflichtsolo) p.push(`${S.pflichtAnzahl} Pflichtsolo`);
    p.push(S.aussetzen === "geber" ? "Geber setzt aus" : "Aussetzer von Hand");
    return p.join(" · ");
  }

  /* ---------- Neuer Abend ---------- */
  let neu = null;
  function initNeu() {
    const last = sortedSessions().find((s) => !s.demo);
    neu = {
      name: "Spielabend " + new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long" }),
      players: last ? names(last) : [],
      startDealer: 0,
      newName: "",
      startUnit: "tacken",
      startVals: {}, // nach Name, weil sich die Reihenfolge noch ändern kann
    };
  }
  function viewNeu() {
    if (!neu) initNeu();
    const n = neu.players.length;
    const known = DATA.players.filter((p) => !p.hidden && !neu.players.some((x) => x.toLowerCase() === p.name.toLowerCase()));
    let h = `<main class="wrap"><section><h2>Neuer Spielabend</h2>
      <div class="field"><label class="label" for="neu-name">Name</label><input class="input" id="neu-name" data-neu="name" value="${esc(neu.name)}" maxlength="60"></div></section>
      <section><div class="sec-head"><h3>Wer spielt mit?</h3><span class="small muted">${n} von 4 bis 6 · in Sitzreihenfolge</span></div>`;
    if (n) {
      const cols = neuColors();
      h += `<div class="seats">` + neu.players.map((p, i) => `<div class="seat tint" style="${pc(cols[i])}"><span class="n">${i + 1}</span><b>${esc(p)}</b>
        <button class="iconbtn" data-act="neu-dealer" data-i="${i}" aria-pressed="${neu.startDealer === i}" aria-label="${esc(p)} gibt zuerst">G</button>
        <button class="iconbtn" data-act="neu-up" data-i="${i}" aria-label="${esc(p)} nach oben" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="iconbtn" data-act="neu-del" data-i="${i}" aria-label="${esc(p)} entfernen">✕</button></div>`).join("") +
        `</div><p class="small muted">„G“ markiert, wer das erste Spiel gibt. Die Reihenfolge ist die Sitzordnung im Uhrzeigersinn.</p>`;
    }
    h += `<form class="addform" data-form="addplayer"><input class="input" id="neu-new" placeholder="Name eintippen" maxlength="24" value="${esc(neu.newName)}" data-neu="newName" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit" ${n >= 6 ? "disabled" : ""}>Hinzufügen</button></form>`;
    if (known.length && n < 6) h += `<div class="chips">` + known.map((p) => `<button class="chip pick" data-act="neu-add" data-name="${esc(p.name)}">${avatar(p.id, "sm", false) || `<span class="plus" aria-hidden="true">+</span>`}${esc(p.name)}</button>`).join("") + `</div>`;
    if (n) {
      const vals = neu.players.map((p) => neu.startVals[p.toLowerCase()] ?? "");
      const has = vals.some((v) => parseNum(v) !== 0);
      h += `<details ${has || neu.startOpen ? "open" : ""}><summary>Startwerte von vorherigen Abenden (optional)</summary><div class="field" style="margin-top:10px"><p class="small muted">Für einen Abend, der weitergeht: Trag den bisherigen Stand pro Spieler ein. Er zählt im Gesamtstand und in der Abrechnung mit.</p>${startInputs("neu", neu.startUnit, neu.players, vals)}</div></details>`;
    }
    h += `</section><section><h3>Regeln</h3><p class="small muted">${esc(rulesSummary(DATA.defaults))}</p><p class="small muted">Das sind deine Standardregeln. Du kannst sie für diesen Abend später im Reiter „Regeln“ ändern.</p></section>
      <section>${n < 4 ? `<p class="err">Es fehlen noch ${4 - n} ${plural(4 - n, "Spieler", "Spieler")}.</p>` : ""}<button class="btn primary block" data-act="neu-start" ${n < 4 || n > 6 ? "disabled" : ""}>Abend starten</button></section></main>`;
    return h;
  }
  function addPlayer(name) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 24);
    if (!name) return;
    if (neu.players.some((p) => p.toLowerCase() === name.toLowerCase())) { toast(name + " sitzt schon am Tisch"); return; }
    if (neu.players.length >= 6) { toast("Mehr als 6 Spieler gehen nicht"); return; }
    neu.players.push(name);
    neu.newName = "";
  }
  function startAbend() {
    const cols = neuColors();
    const ids = neu.players.map((n, i) => ensurePlayer(DATA, n, cols[i]).id);
    for (const p of DATA.players) if (ids.includes(p.id)) delete p.hidden; // wer wieder mitspielt, ist wieder im Pool
    const s = {
      id: DK.uid(), name: neu.name.trim() || "Spielabend", created: Date.now(), updated: Date.now(),
      players: neu.players.map((n) => ensurePlayer(DATA, n).name), playerIds: ids, startDealer: neu.startDealer,
      settings: JSON.parse(JSON.stringify(DATA.defaults)), games: [], bockExtra: [], closed: false,
    };
    const vals = neu.players.map((p) => parseNum(neu.startVals[p.toLowerCase()]));
    if (vals.some((v) => v !== 0)) s.start = { unit: neu.startUnit, values: vals };
    DATA.sessions[s.id] = s;
    save();
    neu = null;
    go("abend-" + s.id);
  }

  /** Bock-Leiste: ein Kästchen pro kommendem Bockspiel, Farbe nach Stufe. */
  function bockBar(S, q) {
    if (!S.bock || !q || !q.some((x) => x > 0)) return "";
    const total = q.filter((x) => x > 0).length;
    const per = {};
    for (const x of q) if (x > 0) per[x] = (per[x] || 0) + 1;
    const txt = Object.keys(per).map(Number).sort((a, b) => b - a).map((l) => `${per[l]} × ${DK.BOCK_NAMES[l] || "Bock"}`).join(", ");
    return `<div class="bockbar" role="img" aria-label="Noch ${total} Bockspiele: ${esc(txt)}"><div class="boxes">${q.map((x, k) => `<span class="bx l${Math.min(x, 3)} ${k === 0 ? "now" : ""}">${x >= 2 ? x : ""}</span>`).join("")}</div>
      <span class="btxt">Noch <b>${total}</b> ${plural(total, "Bockspiel", "Bockspiele")}: ${esc(txt)}</span></div>`;
  }

  /* ---------- Abend ---------- */
  function viewAbend(s) {
    const rp = DK.replay(s), S = rp.S, n = s.players.length, nx = rp.next, nm = names(s);
    let h = `<div class="ehead"><div class="wrap"><div class="sec-head"><h1>${esc(s.name)}</h1>${s.demo ? `<span class="pill demo" style="color:var(--felt-ink)">Beispiel</span>` : ""}</div><div class="status">`;
    if (s.closed) h += `<span class="st"><b>Abgeschlossen</b> · ${fmtDate(s.created)}</span>`;
    else {
      h += `<span class="st">Runde <b>${nx.round}${S.geplanteRunden ? " von " + S.geplanteRunden : ""}</b> · Spiel <b>${nx.inRound}</b></span>`;
      if (S.showDealer) h += `<span class="st">Geber <b>${esc(nm[nx.dealer])}</b></span>`;
      if (n > 4) h += `<span class="st">Setzt aus <b>${nx.sitting ? nx.sitting.map((i) => esc(nm[i])).join(", ") : "von Hand wählen"}</b></span>`;
      if (nx.level) h += `<span class="st bock">Nächstes Spiel <b>${DK.BOCK_NAMES[nx.level]} ×${fmtN(Math.pow(S.bockMult, nx.level))}</b></span>`;
    }
    h += `</div>${!s.closed ? bockBar(S, nx.queue) : ""}</div></div><div class="tabbar"><div class="wrap"><div class="tabs" role="tablist">` +
      [["stand", "Stand"], ["spiele", `Spiele (${s.games.length})`], ["abrechnung", "Abrechnung"], ["regeln", "Regeln"]]
        .map(([k, l]) => `<button role="tab" data-act="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join("") +
      `</div></div></div><main class="wrap">`;
    if (tab === "stand") h += tabStand(s, rp, nm);
    else if (tab === "spiele") h += tabSpiele(s, rp, nm);
    else if (tab === "abrechnung") h += tabAbrechnung(s, rp, nm);
    else h += tabRegeln(s);
    h += `</main>`;
    if (!s.closed) h += `<button class="btn primary fab" data-act="new-game">+ Spiel eintragen</button>`;
    return h;
  }

  /** Was angezeigt wird: mit oder ohne Übertrag (die Abrechnung rechnet immer mit Übertrag). */
  function shown(s, rp) {
    const hide = !!s.hideStart && rp.start.any;
    const totals = hide ? rp.totals.map((t, i) => t - rp.start.tacken[i]) : rp.totals;
    const bal = hide ? DK.balances(totals, rp.S, null) : DK.money(rp);
    return { hide, totals, bal, off: hide ? rp.start.tacken : rp.totals.map(() => 0) };
  }

  function tabStand(s, rp, nm) {
    const S = rp.S, nx = rp.next;
    const sh = shown(s, rp), bal = sh.bal, tot = sh.totals;
    const order = nm.map((_, i) => i).sort((a, b) => tot[b] - tot[a]);
    const cols = sessionColors(s);
    const leader = s.games.length && tot[order[0]] > 0 && tot[order[0]] > tot[order[1]] ? order[0] : -1;
    let h = "";
    if (!s.closed && nx.lastRound) h += `<div class="banner"><span><b>Letzte Runde!</b> Noch ${nx.gamesLeftInRound} ${plural(nx.gamesLeftInRound, "Spiel", "Spiele")}, dann ist die geplante Rundenzahl erreicht.</span></div>`;
    if (!s.closed && nx.plannedDone) h += `<div class="banner"><span><b>Geplante Runden geschafft.</b> Zeit für die Abrechnung.</span><button class="btn small" data-act="close">Abend beenden</button></div>`;
    h += `<section><div class="board">` + order.map((i) => {
      const out = !s.closed && nx.sitting && nx.sitting.includes(i);
      return `<div class="pcard tint ${out ? "out" : ""} ${i === leader ? "lead" : ""}" style="${pc(cols[i])}"><span class="nm">${avatar(s.playerIds[i], "sm")}<span>${esc(nm[i])}</span>${i === leader ? `<span class="crown" title="Führt">♣</span>` : ""}${!s.closed && S.showDealer && nx.dealer === i ? `<span class="badge geber">Geber</span>` : ""}${out && nx.dealer !== i ? `<span class="badge">setzt aus</span>` : ""}</span>
        <span class="pt ${cls(tot[i])}">${sgn(tot[i])}</span>${S.tackenCent ? `<span class="eur">${euro(bal[i])}</span>` : ""}</div>`;
    }).join("") + `</div>${S.tackenCent && s.games.length ? `<p class="small muted">Euro: Abend gesamt${S.limitEuro ? ` · ${esc(limitText(S))}` : ""}.</p>` : ""}${sh.hide ? `<p class="small muted">Nur dieser Abend. Der Übertrag ist ausgeblendet, zählt in der Abrechnung aber mit.</p>` : ""}</section>`;
    if (!s.games.length) {
      h += `<div class="empty"><h3>Das erste Spiel wartet</h3><p class="muted">Tippe auf „Spiel eintragen“, wähle die Gewinner und trage die Tacken ein. Den Rest rechnet die App.</p></div>`;
    } else {
      const gi = s.games.length - 1, g = s.games[gi], r = rp.results[gi];
      h += `<section><div class="sec-head"><h3>Letztes Spiel</h3><button class="linkbtn" data-act="edit-game" data-i="${gi}">Ändern</button></div>
        <div class="panel" style="display:flex;flex-direction:column;gap:6px"><div><b>${esc(gameTitle(g, nm))}</b>${g.kind === "direkt" ? "" : ` · <span class="num">${fmtN(r.base)} Tacken${r.mult !== 1 ? " × " + fmtN(r.mult) : ""}</span>`}</div>
        <div class="small muted">${(g.active || []).map((p) => `${esc(nm[p])} <span class="num ${cls(r.scores[p])}">${sgn(r.scores[p] || 0)}</span>`).join(" · ")}</div>
        ${r.capped && r.capped.length ? `<div class="small" style="color:var(--gold);font-weight:600">${capText(r, S, nm)}</div>` : ""}
        ${r.triggers.length ? `<div class="small" style="color:var(--gold);font-weight:700">Bockrunde: ${esc(r.triggers.join(", "))}</div>` : ""}</div></section>`;
    }
    {
      const st = rp.start;
      if (startEdit) {
        h += `<section class="panel" style="gap:12px"><h3>Startwerte von vorherigen Abenden</h3><p class="small muted">Der bisherige Stand pro Spieler. Er zählt im Gesamtstand und in der Abrechnung mit.</p>${startInputs("abend", startEdit.unit, nm, startEdit.vals)}
          <div class="row"><button class="btn" data-act="start-cancel">Abbrechen</button><button class="btn primary" data-act="start-save">Speichern</button></div></section>`;
      } else if (st.any) {
        h += `<section><div class="sec-head"><h3>Übertrag von vorherigen Abenden</h3><span class="row" style="gap:12px"><button class="linkbtn" data-act="start-toggle">${s.hideStart ? "Einblenden" : "Ausblenden"}</button><button class="linkbtn" data-act="start-edit">Ändern</button></span></div><p class="small muted">${nm.map((p, i) => `${esc(p)} ${fmtVal(st.values[i], st.unit)}`).join(" · ")}</p></section>`;
      } else if (!s.closed) {
        h += `<section><button class="btn small" style="align-self:flex-start" data-act="start-edit">Startwerte von vorherigen Abenden eintragen</button></section>`;
      }
    }
    if (S.pflichtsolo) {
      const po = DK.pflichtOffen(s);
      h += `<section><h3>Pflichtsoli</h3><div class="chips">${nm.map((p, i) => `<span class="chip static">${esc(p)} <span class="num ${po[i] ? "neg" : "pos"}">${po[i] ? po[i] + " offen" : "erledigt"}</span></span>`).join("")}</div></section>`;
    }
    if (S.bock && !s.closed) {
      const q = nx.queue;
      h += `<section><div class="sec-head"><h3>Bock</h3><div class="row" style="justify-content:flex-end">${q.some((x) => x > 0) ? `<button class="btn small" data-act="bock-del">Bockrunde streichen</button>` : ""}<button class="btn small" data-act="bock-add">Bockrunde von Hand</button></div></div>
        <p class="small muted">${q.some((x) => x > 0) ? `Kommende Spiele: ${q.map((x) => (x ? "×" + fmtN(Math.pow(S.bockMult, x)) : "×1")).join(" · ")}` : "Gerade keine Bockrunde offen."}</p>
        ${s.bockExtra.length ? `<button class="linkbtn small" style="align-self:flex-start" data-act="bock-undo">${s.bockExtra[s.bockExtra.length - 1].minus ? "Gestrichene Bockrunde zurückholen" : "Letzte Bockrunde von Hand zurücknehmen"}</button>` : ""}</section>`;
    }
    h += `<section><div class="row">${s.closed ? `<button class="btn" data-act="reopen">Abend wieder öffnen</button>` : `<button class="btn" data-act="close">Abend beenden</button>`}
      <button class="btn danger ${armed === "del-session" ? "armed" : ""}" data-act="del-session">${armed === "del-session" ? "Wirklich löschen?" : "Abend löschen"}</button></div></section>`;
    return h;
  }

  /** Hinweis, wenn das Limit pro Spiel gegriffen hat. */
  function capText(r, S, nm) {
    const L = euro(S.limitEuro * 100);
    if (r.direkt) return `Limit ${L} pro Spiel: ${r.capped.map((p) => esc(nm[p])).join(", ")} ${r.capped.length === 1 ? "zahlt" : "zahlen"} nur ${L}, die Gewinne sind anteilig gekürzt.`;
    return `Limit ${L} pro Spiel: gekürzt auf ${L} je Spieler${r.solo ? `, der Solist ${euro(S.limitEuro * 100 * (Object.keys(r.scores).length - 1))}` : ""}.`;
  }

  function gameTitle(g, nm) {
    if (g.kind === "direkt") return `Direkt eingetragen${g.unit === "euro" ? " (in Euro)" : ""}`;
    if (g.kind === "solo") return `Solo ${nm[g.soloist] || "?"} ${g.soloWon ? "gewonnen" : "verloren"}${g.pflicht ? " (Pflicht)" : ""}`;
    if (!(g.winners || []).length) return "Nullspiel ohne Gewinner";
    return "Gewinner: " + (g.winners || []).map((p) => nm[p]).join(" & ") + (g.partei ? ` (${g.partei === "re" ? "Re" : "Kontra"})` : "");
  }

  function tabSpiele(s, rp, nm) {
    const scols = sessionColors(s);
    if (!s.games.length && !rp.start.any) return `<div class="empty"><h3>Noch keine Spiele</h3><p class="muted">Hier entsteht der Spielblock: jede Zeile ein Spiel, jede Spalte ein Spieler.</p></div>`;
    const sh = shown(s, rp), lauf = DATA.view.block !== "einzel";
    let h = `<section><div class="row" style="justify-content:space-between;gap:10px"><div class="seg" role="group" aria-label="Anzeige im Spielblock" style="flex:1 1 220px"><button data-act="block-view" data-v="laufend" aria-pressed="${lauf}">Laufender Stand</button><button data-act="block-view" data-v="einzel" aria-pressed="${!lauf}">Einzelwerte</button></div>${rp.start.any ? `<label class="chk"><input type="checkbox" data-act="start-toggle" ${s.hideStart ? "" : "checked"}> Übertrag zeigen</label>` : ""}</div>
      <p class="small muted">Tippe auf ein Spiel, um es zu ändern oder zu löschen. Ein dicker Strich trennt die Runden.</p><div class="pad scrolly stickycols"><table><thead><tr><th>#</th><th>Spiel</th>${nm.map((p, i) => `<th class="pth" style="${pc(scols[i])}">${avatar(s.playerIds[i], "xs", false)}${esc(p)}</th>`).join("")}</tr></thead><tbody>`;
    if (rp.start.any && !sh.hide) {
      h += `<tr class="roundend"><td class="num muted">–</td><td><div>Übertrag</div><div class="gtype">${rp.start.unit === "euro" ? "in Euro" : "frühere Abende"}</div></td>${rp.start.values.map((v) => `<td class="v ${cls(v)}">${fmtVal(v, rp.start.unit)}</td>`).join("")}</tr>`;
    }
    rp.results.forEach((r, i) => {
      const g = s.games[i];
      h += `<tr data-act="edit-game" data-i="${i}" class="${r.roundEnd ? "roundend" : ""} ${r.level ? "bl" + Math.min(r.level, 3) : ""}"><td class="num muted">${i + 1}</td><td><div>${g.kind === "direkt" ? "Direkt" : `${g.kind === "solo" ? "Solo" : r.base === 0 ? "Nullspiel" : "Normal"} <span class="num">${fmtN(r.base)}</span>`}${r.mult !== 1 ? ` <span class="mult">×${fmtN(r.mult)}</span>` : ""}</div><div class="gtype">${[g.partei ? (g.partei === "re" ? "Re" : "Kontra") : "", g.schwarz ? "schwarz" : "", r.capped && r.capped.length ? "Limit" : "", r.triggers.length ? "löst Bock aus" : g.kind === "solo" ? (g.soloWon ? "gewonnen" : "verloren") : ""].filter(Boolean).join(" · ")}</div></td>` +
        nm.map((_, pi) => {
          const v = r.scores[pi];
          if (!lauf) return v === undefined ? `<td class="v tie">·</td>` : `<td class="v ${cls(v)}">${sgn(v)}</td>`;
          const c = r.cum[pi] - sh.off[pi];
          return `<td class="v run"><b class="${cls(c)}">${sgn(c)}</b><small class="${v === undefined ? "muted" : cls(v)}">${v === undefined ? "setzt aus" : sgn(v)}</small></td>`;
        }).join("") + `</tr>`;
    });
    h += `<tr class="sumrow"><td></td><td><b>${lauf ? "Stand" : "Summe"}</b></td>${sh.totals.map((v) => `<td class="sum ${cls(v)}">${sgn(v)}</td>`).join("")}</tr>`;
    if (rp.S.tackenCent) {
      const ges = DK.money(rp), cap = DK.capped(rp);
      h += `<tr class="gesamt"><td></td><td><b>Gesamt €</b>${sh.hide ? `<div class="gtype">inkl. Übertrag</div>` : ""}</td>${ges.map((v, i) => `<td class="sum ${cls(v)}">${v > 0 ? "+" : ""}${euro(v).replace(" €", "")}${cap.includes(i) ? `<small class="muted">Limit</small>` : ""}</td>`).join("")}</tr>`;
    }
    h += `</tbody></table></div></section>`;
    return h;
  }

  function resultText(s, rp, nm) {
    const bal = DK.money(rp);
    const order = nm.map((_, i) => i).sort((a, b) => bal[b] - bal[a]);
    let t = `${s.name} (${fmtDate(s.created)})\n` + order.map((i) => `${nm[i]}: ${sgn(rp.totals[i])} Tacken${rp.S.tackenCent ? ", " + euro(bal[i]) : ""}`).join("\n");
    const tr = DK.transfers(bal);
    if (rp.S.tackenCent && tr.length) t += "\n\nWer zahlt wem:\n" + tr.map(([a, b, x]) => `${nm[a]} → ${nm[b]}: ${euro(x)}`).join("\n");
    return t + "\n\nGeschrieben mit Kreuzdame";
  }

  function tabAbrechnung(s, rp, nm) {
    const acols = sessionColors(s), capN = DK.capped(rp);
    const S = rp.S, bal = DK.money(rp);
    const stat = nm.map(() => ({ g: 0, w: 0, so: 0, sw: 0 }));
    s.games.forEach((g, gi) => {
      for (const p of g.active || []) {
        stat[p].g++;
        const won = g.kind === "direkt" ? (rp.results[gi].scores[p] || 0) > 0 : g.kind === "solo" ? (p === g.soloist ? g.soloWon : !g.soloWon) : (g.winners || []).includes(p);
        if (won) stat[p].w++;
        if (g.kind === "solo" && p === g.soloist) { stat[p].so++; if (g.soloWon) stat[p].sw++; }
      }
    });
    const rk = reKontra([s]);
    let h = `<section><h3>Punkte und Geld</h3><div class="pad scrolly"><table><thead><tr><th>Spieler</th><th></th><th>Tacken</th>${S.tackenCent ? "<th>Betrag</th>" : ""}<th>Gewonnen</th><th>Soli</th></tr></thead><tbody>`;
    nm.map((_, i) => i).sort((a, b) => bal[b] - bal[a]).forEach((i) => {
      h += `<tr><td><span class="pn" style="${pc(acols[i])}">${esc(nm[i])}</span></td><td></td><td class="v ${cls(rp.totals[i])}">${sgn(rp.totals[i])}</td>${S.tackenCent ? `<td class="v ${cls(bal[i])}">${euro(bal[i])}</td>` : ""}<td class="v">${stat[i].w} / ${stat[i].g}</td><td class="v">${stat[i].sw} / ${stat[i].so}</td></tr>`;
    });
    h += `</tbody></table></div>${rk.re + rk.kontra ? `<p class="small muted">Re gewonnen: <b>${rk.re}</b> · Kontra gewonnen: <b>${rk.kontra}</b></p>` : ""}${rp.start.any ? `<p class="small muted">Inklusive Übertrag von vorherigen Abenden (${rp.start.unit === "euro" ? "in Euro" : "in Tacken"})${s.hideStart ? ", auch wenn er im Stand ausgeblendet ist" : ""}.</p>` : ""}${S.schreibweise === "nurGewinner" ? `<p class="small muted">Es wurden nur Gewinner-Tacken geschrieben. Der Betrag rechnet gegen den Durchschnitt der Runde.</p>` : ""}</section>`;
    if (S.tackenCent) {
      const tr = DK.transfers(bal);
      h += `<section><h3>Wer zahlt wem?</h3>${tr.length ? `<div class="transfers">${tr.map(([a, b, x]) => `<div class="tr"><b class="pn" style="${pc(acols[a])}">${esc(nm[a])}</b><span class="muted">zahlt an</span><b class="pn" style="${pc(acols[b])}">${esc(nm[b])}</b><span class="amt">${euro(x)}</span></div>`).join("")}</div>` : `<p class="muted">Alle stehen auf null. Niemand muss zahlen.</p>`}
        <p class="small muted">${fmtN(S.tackenCent)} Cent pro Tacken.${S.limitEuro ? ` Höchstbetrag ${euro(S.limitEuro * 100)} pro ${S.limitModus === "spiel" ? "Spiel" : "Abend"}.` : ""}</p>${capN.length ? `<p class="small" style="color:var(--gold);font-weight:600">Limit erreicht: ${capN.map((i) => esc(nm[i])).join(", ")} ${capN.length === 1 ? "zahlt" : "zahlen"} nur ${euro(S.limitEuro * 100)}. Die Gewinne sind anteilig gekürzt.</p>` : ""}</section>`;
    }
    if (s.closed && !s.demo && (DATA.lastExport || 0) < (s.updated || 0)) {
      h += `<div class="banner"><span><b>Abend beendet.</b> Jetzt eine Sicherung speichern? Ein Tipp, dann z. B. per WhatsApp an dich selbst schicken.</span><button class="btn small" data-act="export">Sicherung speichern</button></div>`;
    }
    h += `<section><div class="row"><button class="btn primary" data-act="share">Ergebnis teilen</button><button class="btn" data-act="copy">Kopieren</button></div></section>`;
    return h;
  }

  function sitzSection(s) {
    if (s.closed) return "";
    const rp = DK.replay(s), nm = names(s), nG = s.games.length;
    if (!sitzEdit) {
      const o = rp.next.order;
      return `<section><div class="sec-head"><h3>Sitzordnung</h3><button class="linkbtn" data-act="sitz-edit">Ändern</button></div>
        <p class="small muted">${o.map((i, k) => `${k + 1}. ${esc(nm[i])}${i === rp.next.dealer ? " (gibt als Nächstes)" : ""}`).join(" · ")}</p></section>`;
    }
    const o = sitzEdit.order, cols = sessionColors(s);
    return `<section class="panel" style="gap:12px"><h3>Sitzordnung ändern</h3>
      <div class="seats">${o.map((i, k) => `<div class="seat tint" style="${pc(cols[i])}"><span class="n">${k + 1}</span><b>${esc(nm[i])}</b>
        <button class="iconbtn" data-act="sitz-dealer" data-p="${i}" aria-pressed="${sitzEdit.dealer === i}" aria-label="${esc(nm[i])} gibt als Nächstes">G</button>
        <button class="iconbtn" data-act="sitz-up" data-k="${k}" aria-label="${esc(nm[i])} nach oben" ${k === 0 ? "disabled" : ""}>↑</button></div>`).join("")}</div>
      <p class="small muted">Reihenfolge im Uhrzeigersinn. „G“ markiert, wer ${nG ? "das nächste Spiel" : "das erste Spiel"} gibt.${nG ? ` Die neue Sitzordnung gilt ab Spiel ${nG + 1}. Die bisherigen Spiele bleiben, wie sie sind.` : ""}</p>
      <div class="row"><button class="btn primary small" data-act="sitz-save">Übernehmen</button><button class="btn small" data-act="sitz-cancel">Abbrechen</button></div></section>`;
  }
  function saveSitz(s) {
    const rp = DK.replay(s), { order, dealer } = sitzEdit;
    sitzEdit = null;
    const same = order.every((x, k) => x === rp.next.order[k]) && dealer === rp.next.dealer;
    if (same) { render(); return; }
    const inTrash = DATA.trash.some((t) => t.type === "game" && t.sessionId === s.id);
    if (!s.games.length && !inTrash) {
      // Noch kein Spiel: Spieler einfach umsortieren, als hätte man den Abend so angelegt
      s.players = order.map((i) => s.players[i]);
      s.playerIds = order.map((i) => s.playerIds[i]);
      if (s.start) s.start = Object.assign({}, s.start, { values: order.map((i) => (s.start.values || [])[i] || 0) });
      s.startDealer = order.indexOf(dealer);
      s.sitz = [];
    } else {
      const B = s.games.length;
      s.sitz = (s.sitz || []).filter((c) => c.beforeGame !== B).concat({ id: DK.uid(), beforeGame: B, order: order.slice(), dealer });
    }
    startEdit = null;
    s.updated = Date.now();
    save({ snapshot: true });
    render();
    toast(s.games.length ? `Neue Sitzordnung gilt ab Spiel ${s.games.length + 1}` : "Sitzordnung geändert");
  }

  function tabRegeln(s) {
    const S = DK.normalizeSettings(s.settings), diff = ruleDiffs(S, DK.normalizeSettings(DATA.defaults));
    return sitzSection(s) + `<section><div class="panel"><b>${esc(S.tackenCent ? limitText(S) : "Ohne Geld, kein Höchstbetrag")}</b></div>
      <div class="note">Diese Regeln gelten nur für diesen Abend. Wenn du etwas änderst, rechnet die App alle bisherigen Spiele neu.${diff.length ? ` Deine Standardregeln weichen ab bei: ${esc(diff.join(", "))}.` : ""}</div>
      <div class="row"><button class="btn small" data-act="rules-from-default">Meine Standardregeln übernehmen</button><button class="btn small" data-act="rules-to-default">Als Standard speichern</button></div></section>` + settingsForm(s.settings, "abend");
  }

  /* ---------- Einstellungen ---------- */
  const SEL = {
    aussetzen: [["geber", "Der Geber (bei 6 Spielern: Geber und Gegenüber)"], ["manuell", "Bei jedem Spiel von Hand wählen"]],
    soloModus: [["standard", "Solist ×3, jeder Gegner ×1"], ["doppelt", "Solo zählt doppelt (Spielwert ×2, dann ×3)"]],
    schreibweise: [["nullsumme", "Gewinner plus, Verlierer minus"], ["nurGewinner", "Nur Gewinner schreiben, Abrechnung gegen den Durchschnitt"]],
    bockGegenansage: [["kontra", "nur wenn Kontra gewinnt"], ["immer", "immer"], ["aus", "nie"]],
    bockProSpiel: [["eine", "zusammen nur eine Bockrunde"], ["jeder", "je Auslöser eine Bockrunde"]],
    bockModus: [["stapeln", "Überlagern: Bock auf Bock wird Doppelbock"], ["anhaengen", "Hinten anhängen: es bleibt beim einfachen Bock"]],
    limitModus: [["spiel", "pro Spiel"], ["abend", "pro Abend"]],
    schwarzWertung: [["x2", "Spielwert ×2"], ["plus1", "+1 Tacken"], ["nichts", "Nichts extra"]],
    bockMax: [["1", "Bock"], ["2", "Doppelbock"], ["3", "Dreifachbock"], ["4", "Vierfachbock"]],
  };
  function sw(scope, key, val, label, hint) {
    const id = `s-${scope}-${key}`;
    return `<div class="srule"><div class="txt"><label for="${id}">${label}</label>${hint ? `<div class="hint">${hint}</div>` : ""}</div><span class="switch"><input type="checkbox" id="${id}" data-set="${key}" data-scope="${scope}" ${val ? "checked" : ""}><span></span></span></div>`;
  }
  function sel(scope, key, val, label, hint) {
    const id = `s-${scope}-${key}`;
    return `<div class="srule wide"><div class="txt"><label for="${id}">${label}</label>${hint ? `<div class="hint">${hint}</div>` : ""}</div><select class="input" id="${id}" data-set="${key}" data-scope="${scope}">${SEL[key].map(([k, l]) => `<option value="${k}" ${String(val) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
  }
  function numf(scope, key, val, label, hint, step) {
    const id = `s-${scope}-${key}`;
    return `<div class="srule"><div class="txt"><label for="${id}">${label}</label>${hint ? `<div class="hint">${hint}</div>` : ""}</div><input class="input numin" style="width:96px" type="text" inputmode="decimal" id="${id}" data-set="${key}" data-scope="${scope}" data-num="1" value="${esc(fmtN(Number(val)))}" ${step ? `data-step="${step}"` : ""}></div>`;
  }
  function listEditor(scope, key, items, valKey, valLabel, addLabel) {
    return `<div class="srule wide"><div class="listed">${items.map((it, i) => `<div class="lrow ${valKey ? "" : "noval"}">
        <input class="input" aria-label="Name" data-list="${key}" data-i="${i}" data-f="name" data-scope="${scope}" value="${esc(it.name)}" maxlength="40">
        ${valKey ? `<input class="input numin" aria-label="${valLabel}" inputmode="decimal" data-list="${key}" data-i="${i}" data-f="${valKey}" data-scope="${scope}" value="${esc(valKey === "mult" ? "×" + fmtN(Number(it.mult)) : fmtN(Number(it[valKey])))}">` : ""}
        <span class="switch" title="Anzeigen"><input type="checkbox" aria-label="${esc(it.name)} verwenden" data-list="${key}" data-i="${i}" data-f="on" data-scope="${scope}" ${it.on ? "checked" : ""}><span></span></span>
        <button class="iconbtn" data-act="list-del" data-list="${key}" data-i="${i}" data-scope="${scope}" aria-label="${esc(it.name)} löschen">✕</button></div>`).join("")}
      <button class="btn small" style="align-self:flex-start" data-act="list-add" data-list="${key}" data-scope="${scope}">+ ${addLabel}</button></div></div>`;
  }
  function settingsForm(S, scope) {
    let h = `<section class="sgroup"><header><h3>Tisch und Geber</h3></header>
      ${sw(scope, "showDealer", S.showDealer, "Anzeigen, wer gibt und mischt", "Rückt nach jedem Spiel reihum weiter.")}
      ${sel(scope, "aussetzen", S.aussetzen, "Wer setzt aus, wenn mehr als 4 am Tisch sind?")}
      ${numf(scope, "geplanteRunden", S.geplanteRunden, "Geplante Runden pro Abend", "0 heißt offen. Eine Runde ist vorbei, wenn jeder einmal gegeben hat. Die App sagt die letzte Runde an.")}
      ${sw(scope, "wachHalten", S.wachHalten, "Bildschirm bleibt an, solange der Abend läuft")}
    </section>
    <section class="sgroup"><header><h3>Tacken und Geld</h3></header>
      ${numf(scope, "tackenCent", S.tackenCent, "Cent pro Tacken", "0 schaltet die Umrechnung in Euro aus.")}
      ${numf(scope, "limitEuro", S.limitEuro, "Höchstbetrag (€)", "Niemand zahlt mehr. Die Gewinner bekommen dann anteilig weniger. 0 = kein Limit.")}
      ${sel(scope, "limitModus", S.limitModus, "Höchstbetrag gilt", "Pro Spiel: Jeder zahlt oder bekommt je Spiel höchstens diesen Betrag, der Solist bis zum Dreifachen. Pro Abend: Niemand zahlt am Ende mehr.")}
      ${sel(scope, "schreibweise", S.schreibweise, "Wie wird geschrieben?")}
      ${sel(scope, "soloModus", S.soloModus, "Wert eines Solos")}
      ${sw(scope, "aussetzerImSolo", S.aussetzerImSolo, "Aussetzer zahlt beim Solo mit", "Er zählt dann als weiterer Gegenspieler, der Solist bekommt bzw. zahlt das Vierfache.")}
    </section>
    <section class="sgroup"><header><h3>Ansagen und Verdoppeln</h3><p class="small muted">Ihr spielt mit Pflichtansage: Ein einfaches Re oder Kontra zählt nicht. Re auf Kontra (oder Kontra auf Re) verdoppelt, danach kann noch Sub und zuletzt In kommen. Beispiel: 3 Tacken mit Sub ergibt 12.</p></header>
      ${sw(scope, "subErlaubt", S.subErlaubt, "„Sub“ erlaubt (nochmal ×2)")}
      ${sw(scope, "inErlaubt", S.inErlaubt, "„In“ erlaubt (nochmal ×2, danach ist Schluss)")}
      ${sel(scope, "schwarzWertung", S.schwarzWertung, "Schwarz (Verlierer ohne Stich) zählt", "Beim Eintragen gibt es dafür den Knopf „Schwarz“.")}
      ${sw(scope, "schwarzBock", S.schwarzBock, "Schwarz löst eine Bockrunde aus")}
      ${sw(scope, "kontraAlten", S.kontraAlten, "Kontra gewinnt: „Gegen die Alten“ mitzählen", "Wenn an: Beim Eintragen wird es automatisch angetippt, sobald du „Kontra“ wählst. Von Hand antippen geht immer.")}
    </section>
    <section class="sgroup"><header><h3>Eigene Faktoren</h3><p class="small muted">Für weitere Hausregeln, die den Spielwert vervielfachen. Werden beim Eintragen angetippt.</p></header>
      ${listEditor(scope, "faktoren", S.faktoren, "mult", "Faktor", "Faktor hinzufügen")}
    </section>
    <section class="sgroup"><header><h3>Zusatztacken</h3><p class="small muted">Werden beim Eintragen angetippt und zum Spielwert addiert. Der Wert sagt, wie viele Tacken ein Antippen bringt.</p></header>
      ${listEditor(scope, "zusatz", S.zusatz, "tacken", "Tacken", "Begriff hinzufügen")}
    </section>
    <section class="sgroup"><header><h3>Bockrunden</h3></header>
      ${sw(scope, "bock", S.bock, "Mit Bockrunden spielen", "Eine Bockrunde hat so viele Spiele, wie Spieler am Tisch sitzen.")}
      ${numf(scope, "bockMult", S.bockMult, "Faktor pro Bock-Stufe", "Üblich ist ×2: Bock ×2, Doppelbock ×4.")}
      ${sel(scope, "bockMax", S.bockMax, "Höchste Stufe")}
      ${sel(scope, "bockModus", S.bockModus, "Neue Bockrunde während einer Bockrunde")}
      ${sel(scope, "bockProSpiel", S.bockProSpiel, "Mehrere Auslöser in einem Spiel", "Zum Beispiel Herz-Fehl geht durch und Solo verloren im selben Spiel.")}
      <div class="srule wide"><div class="txt"><b>Erkennt die App selbst</b></div></div>
      ${sw(scope, "bockAuto.soloVerloren", S.bockAuto.soloVerloren, DK.AUTO_TRIGGERS.soloVerloren)}
      ${sel(scope, "bockGegenansage", S.bockGegenansage, "Gegenansage löst Bock aus", "Gegenansage heißt: beim Eintragen mindestens einmal ×2 gedrückt. „Kontra gewinnt“ greift, wenn der Kontra-Knopf gewählt ist.")}
      ${sw(scope, "bockAuto.nullTacken", S.bockAuto.nullTacken, DK.AUTO_TRIGGERS.nullTacken)}
      <div class="srule wide"><div class="txt"><b>Zum Antippen beim Eintragen</b><div class="hint">Eigene Auslöser, z. B. „Herz-Fehl geht durch“.</div></div></div>
      ${listEditor(scope, "bockEigene", S.bockEigene, null, null, "Auslöser hinzufügen")}
    </section>
    <section class="sgroup"><header><h3>Pflichtsolo</h3></header>
      ${sw(scope, "pflichtsolo", S.pflichtsolo, "Mit Pflichtsolo spielen", "Die App zeigt an, wer sein Pflichtsolo noch spielen muss.")}
      ${numf(scope, "pflichtAnzahl", S.pflichtAnzahl, "Pflichtsoli pro Spieler und Abend")}
      ${sw(scope, "pflichtGeberBleibt", S.pflichtGeberBleibt, "Nach einem Pflichtsolo gibt derselbe Geber noch einmal")}
    </section>
    <section class="sgroup"><header><h3>Hausregeln-Notiz</h3><p class="small muted">Für alles, was die App nicht rechnen muss, z. B. „Zweite Herz-Zehn sticht die erste“.</p></header>
      <div class="srule wide"><textarea class="input" style="font-family:var(--f-body);font-size:16px" data-set="notiz" data-scope="${scope}" aria-label="Hausregeln-Notiz" maxlength="2000">${esc(S.notiz)}</textarea></div>
    </section>`;
    return h;
  }

  function viewEinstellungen() {
    const bks = backups();
    const pool = DATA.players.filter((p) => !p.hidden), gone = DATA.players.filter((p) => p.hidden);
    const D = DK.normalizeSettings(DATA.defaults);
    // Nur der zuletzt gespielte offene Abend, damit alte, nie beendete Abende nicht stören
    const offen = Object.values(DATA.sessions).filter((s) => !s.closed && !s.demo).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 1).map((s) => ({ s, diff: ruleDiffs(DK.normalizeSettings(s.settings), D) })).filter((x) => x.diff.length);
    return `<main class="wrap"><section><h2>Einstellungen</h2><p class="muted">Diese Regeln gelten für jeden neuen Abend. Einen laufenden Abend änderst du in seinem Reiter „Regeln“.</p></section>
      ${offen.map(({ s, diff }) => `<div class="banner"><span>Der laufende Abend <b>${esc(s.name)}</b> rechnet noch mit anderen Regeln (${esc(diff.join(", "))}).</span><button class="btn small" data-act="defaults-to-session" data-id="${esc(s.id)}">Auch für diesen Abend übernehmen</button></div>`).join("")}
      ${settingsForm(DATA.defaults, "default")}
      <section class="sgroup"><header><h3>Spieler</h3><p class="small muted">Umbenennen ändert den Namen in allen Abenden und in der Statistik. Tippe auf den Farbpunkt, um die Farbe eines Spielers zu wechseln. ✕ löscht einen Spieler. Hat er schon mitgespielt, wird er nur aus dem Pool genommen.</p></header>
        <div class="srule wide"><div class="listed">${pool.length ? pool.map((p) => `<div class="lrow noval" style="grid-template-columns:auto auto 1fr auto">${avatar(p.id, "sm")}<button class="swatch" style="${pc(p.color)}" data-act="player-color" data-id="${esc(p.id)}" aria-label="Farbe von ${esc(p.name)}: ${COLOR_NAMES[p.color]}. Tippen für die nächste Farbe" title="${COLOR_NAMES[p.color]}"></button><input class="input" aria-label="Name von ${esc(p.name)}" data-player="${esc(p.id)}" value="${esc(p.name)}" maxlength="24">${playerInUse(p.id) ? `<button class="iconbtn" data-act="player-hide" data-id="${esc(p.id)}" aria-label="${esc(p.name)} aus dem Pool nehmen" title="Aus dem Pool nehmen">✕</button>` : `<button class="iconbtn" data-act="player-del" data-id="${esc(p.id)}" aria-label="${esc(p.name)} löschen" title="Löschen">✕</button>`}</div>`).join("") : `<p class="small muted">Noch keine Spieler. Sie kommen beim ersten Abend dazu.</p>`}</div></div>
        ${gone.length ? `<div class="srule wide"><div class="txt"><b>Aus dem Pool genommen</b><div class="hint">Erscheinen nicht mehr bei „Neuer Spielabend“. Alte Abende und Statistik bleiben.</div></div><div class="listed">${gone.map((p) => `<div class="lrow noval" style="grid-template-columns:auto 1fr auto">${avatar(p.id, "sm")}<span class="muted">${esc(p.name)}</span><button class="btn small" data-act="player-unhide" data-id="${esc(p.id)}">Zurückholen</button></div>`).join("")}</div></div>` : ""}
      </section>
      <section class="sgroup"><header><h3>Sicherung</h3><p class="small muted">Die Daten liegen nur auf diesem Gerät. Die App legt automatisch Sicherungen an, aber die liegen am selben Ort. Gegen Handyverlust oder gelöschte Browserdaten hilft nur eine Sicherungsdatei, z. B. in Google Drive, iCloud oder per WhatsApp an dich selbst.</p>
        <p class="small"><b>Letzte Sicherungsdatei:</b> ${DATA.lastExport ? agoText(Math.floor((Date.now() - DATA.lastExport) / 86400000)) + " (" + fmtDate(DATA.lastExport) + ")" : "noch nie"}${persistInfo ? ` · <b>Dauerhafter Speicher:</b> ${persistInfo}` : ""}</p></header>
        <div class="srule wide"><div class="row"><button class="btn small primary" data-act="export">Sicherungsdatei speichern</button><label class="btn small" for="imp-file">Sicherungsdatei laden</label><input type="file" id="imp-file" accept="application/json,.json" hidden></div></div>
        <div class="srule wide"><details><summary>Automatische Sicherungen (${bks.length})</summary><div class="listed" style="margin-top:8px">${bks.length ? bks.map((b, i) => `<div class="row" style="justify-content:space-between"><span class="small">${new Date(b.ts).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${b.games} Spiele</span><button class="btn small" data-act="restore" data-i="${i}">Wiederherstellen</button></div>`).join("") : `<p class="small muted">Noch keine.</p>`}</div></details></div>
      </section>
      <section class="sgroup"><header><h3>Papierkorb</h3><p class="small muted">Gelöschte Spiele und Abende bleiben ${TRASH_DAYS} Tage hier und lassen sich zurückholen.</p></header>
        <div class="srule wide"><div class="listed">${DATA.trash.length ? DATA.trash.map((t) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small" style="min-width:0">${t.type === "session" ? `Abend „${esc(t.session.name)}“ (${t.session.games.length} Spiele)` : `Spiel ${t.index + 1} aus „${esc(t.sessionName || "")}“`}<br><span class="muted">gelöscht ${agoText(Math.floor((Date.now() - t.ts) / 86400000))}</span></span><button class="btn small" data-act="trash-restore" data-id="${esc(t.id)}">Zurückholen</button></div>`).join("") : `<p class="small muted">Leer.</p>`}</div></div>
      </section>
      <p class="small muted">Kreuzdame ${APP_VERSION}${isNative ? " · App" : " · Browser"}</p></main>`;
  }
  function playerInUse(id) {
    return Object.values(DATA.sessions).some((s) => s.playerIds.includes(id)) ||
      DATA.trash.some((t) => t.type === "session" && t.session && (t.session.playerIds || []).includes(id));
  }
  function scopeSettings(scope) {
    if (scope === "abend") { const s = current(); return s ? s.settings : null; }
    return DATA.defaults;
  }
  function touchScope(scope) {
    if (scope === "abend") { const s = current(); if (s) s.updated = Date.now(); }
    save();
  }

  /* ---------- Statistik ---------- */
  /** Wie oft hat Re bzw. Kontra gewonnen (nur Spiele, bei denen die Partei angetippt wurde)? */
  function reKontra(list) {
    const c = { re: 0, kontra: 0 };
    for (const s of list) for (const g of s.games) if (g.kind === "normal" && (g.partei === "re" || g.partei === "kontra")) c[g.partei]++;
    return c;
  }
  function viewStatistik() {
    const t = allTime();
    if (!t.length) return `<main class="wrap"><section><h2>Statistik</h2><div class="empty"><p class="muted">Sobald ihr einen Abend gespielt habt, steht hier, wer über alle Abende vorne liegt. Beispielabende zählen nicht mit.</p><a class="btn primary" href="#neu">Abend anlegen</a></div></section></main>`;
    return `<main class="wrap"><section><h2>Statistik über alle Abende</h2><p class="small muted">Beispielabende zählen nicht mit.</p>
      <div class="pad scrolly"><table><thead><tr><th>Spieler</th><th></th><th>Geld</th><th>Tacken</th><th>Abende</th><th>Spiele</th><th>Gewonnen</th><th>Soli</th></tr></thead><tbody>` +
      t.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td></td><td class="v ${cls(p.cents)}">${euro(p.cents)}</td><td class="v ${cls(p.pts)}">${sgn(p.pts)}</td><td class="v">${p.abende}</td><td class="v">${p.games}</td><td class="v">${p.games ? Math.round((p.won / p.games) * 100) : 0} %</td><td class="v">${p.solosWon} / ${p.solos}</td></tr>`).join("") +
      `</tbody></table></div>${(() => { const rk = reKontra(Object.values(DATA.sessions).filter((x) => !x.demo)); const n = rk.re + rk.kontra; return n ? `<p class="small muted" style="margin-top:10px">Re gegen Kontra (wo angetippt): Re gewann <b>${rk.re}</b> ${plural(rk.re, "Mal", "Mal")} (${Math.round((rk.re / n) * 100)} %), Kontra <b>${rk.kontra}</b> ${plural(rk.kontra, "Mal", "Mal")} (${Math.round((rk.kontra / n) * 100)} %).</p>` : ""; })()}</section></main>`;
  }

  /* ---------- Spielerprofil ---------- */
  function viewSpieler(id) {
    const p = DATA.players.find((x) => x.id === id);
    if (!p) return `<main class="wrap"><div class="empty"><h2>Diesen Spieler gibt es nicht mehr</h2><a class="btn primary" href="#start">Zur Startseite</a></div></main>`;
    const t = allTime().find((x) => x.id === id);
    const st = pc(p.color >= 0 ? p.color : 0);
    let h = `<main class="wrap"><section><button class="linkbtn" style="align-self:flex-start" data-act="back">← Zurück</button></section>
      <section class="profil tint" style="${st}"><div class="pfoto">${p.foto ? `<img src="${p.foto}" alt="Profilbild von ${esc(p.name)}">` : `<span aria-hidden="true">${esc(p.name.slice(0, 1).toUpperCase())}</span>`}</div>
        <div style="min-width:0"><h2>${esc(p.name)}</h2>${p.nick ? `<p class="muted">„${esc(p.nick)}“</p>` : ""}</div></section>
      <section><div class="row"><label class="btn small" for="pf-file">${p.foto ? "Anderes Bild" : "Bild hinzufügen"}</label><input id="pf-file" type="file" accept="image/*" data-prof-foto="${esc(p.id)}" hidden>${p.foto ? `<button class="btn small" data-act="prof-foto-del" data-id="${esc(p.id)}">Bild entfernen</button>` : ""}</div>
        <p class="small muted">Foto aufnehmen oder aus der Galerie wählen. Es wird quadratisch zugeschnitten und verkleinert und bleibt nur auf diesem Gerät.</p></section>
      <section><div class="field"><label class="label" for="pf-nick">Spitzname</label><input class="input" id="pf-nick" data-prof="nick" data-id="${esc(p.id)}" maxlength="30" value="${esc(p.nick || "")}" autocomplete="off"></div>
        <div class="field"><label class="label" for="pf-info">Infos</label><textarea class="input" id="pf-info" data-prof="info" data-id="${esc(p.id)}" maxlength="500" style="font-family:var(--f-body);min-height:90px" placeholder="z. B. spielt gern Damensolo">${esc(p.info || "")}</textarea></div></section>`;
    if (t && t.games) {
      h += `<section><h3>Über alle Abende</h3><div class="pstats">
        <div><b class="${cls(t.cents)}">${euro(t.cents)}</b><span>Geld</span></div>
        <div><b>${t.abende}</b><span>${plural(t.abende, "Abend", "Abende")}</span></div>
        <div><b>${t.games}</b><span>Spiele</span></div>
        <div><b>${Math.round((t.won / t.games) * 100)} %</b><span>gewonnen</span></div>
        <div><b>${t.solosWon} / ${t.solos}</b><span>Soli gewonnen</span></div>
        <div><b class="${cls(t.pts)}">${sgn(t.pts)}</b><span>Tacken</span></div></div><p class="small muted">Beispielabende zählen nicht mit.</p></section>`;
    } else h += `<section><p class="muted">Noch keine Spiele. Die Zahlen erscheinen nach dem ersten Abend.</p></section>`;
    return h + `</main>`;
  }
  /** Bild quadratisch zuschneiden und auf 160 px verkleinern. */
  function loadFoto(file, done) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const N = 160, c = document.createElement("canvas");
        c.width = c.height = N;
        const k = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, N, N);
        done(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => toast("Das Bild konnte nicht gelesen werden.");
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  }

  /* ---------- Spiel eintragen ---------- */
  let draft = null;
  function newDraft(s, editIndex) {
    if (editIndex != null) {
      const g = JSON.parse(JSON.stringify(s.games[editIndex]));
      const dvals = {};
      if (g.kind === "direkt") for (const [p, v] of Object.entries(g.direkt || {})) dvals[p] = String(v).replace(".", ",");
      return Object.assign({ zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [], dopplungen: 0, winners: [], soloWon: null, soloist: null, tacken: "" }, g, { editIndex, tacken: g.tacken == null ? "" : String(g.tacken), dvals, dunit: g.unit || "tacken", dbock: !!g.bock, altenAuto: g.partei === "kontra" && (g.zusatz || {}).alten === 1 });
    }
    const rp = DK.replay(s), n = s.players.length;
    let active;
    if (rp.next.sitting) active = s.players.map((_, i) => i).filter((i) => !rp.next.sitting.includes(i));
    else {
      const prev = s.games[s.games.length - 1];
      active = prev && n > 4 ? prev.active.slice() : s.players.map((_, i) => i).filter((i) => n === 4 || i !== rp.next.dealer).slice(0, 4);
    }
    return { kind: "normal", soloWon: null, soloist: null, winners: [], active, tacken: "", zusatz: {}, zusatzFrei: 0, faktoren: [], dopplungen: 0, bockHand: [], pflicht: false, editIndex: null, dvals: {}, dunit: "tacken" };
  }
  function openSheet(editIndex) {
    const s = current();
    if (!s) return;
    draft = newDraft(s, editIndex);
    armed = null;
    renderSheet();
    document.body.style.overflow = "hidden";
    const first = $("#sheet .inner");
    if (first) first.scrollTop = 0;
  }
  function closeSheet(silent) {
    draft = null;
    document.body.style.overflow = "";
    if (!silent) renderSheet();
  }
  function draftGame() {
    const g = JSON.parse(JSON.stringify(draft));
    delete g.editIndex;
    if (g.kind === "direkt") {
      const direkt = {};
      for (const p of g.active) { const v = parseNum(g.dvals[p]); if (v) direkt[p] = v; }
      const dg = { kind: "direkt", active: g.active, direkt, unit: g.dunit === "euro" ? "euro" : "tacken" };
      if (g.dbock) dg.bock = true;
      return dg;
    }
    delete g.dvals; delete g.dunit; delete g.altenAuto; delete g.dbock;
    if (!g.schwarz) delete g.schwarz;
    if (g.kind !== "normal" || !g.partei || !(g.winners || []).length) delete g.partei;
    g.tacken = String(g.tacken).trim() === "" ? "" : Math.round(Number(String(g.tacken).replace(",", ".")) || 0);
    if (g.kind === "solo") { delete g.winners; } else { delete g.soloist; delete g.soloWon; g.pflicht = false; }
    for (const k of Object.keys(g.zusatz)) if (!g.zusatz[k]) delete g.zusatz[k];
    return g;
  }
  function draftLevel(s) {
    const games = draft.editIndex != null ? s.games.slice(0, draft.editIndex) : s.games;
    const extra = s.bockExtra.filter((e) => e.afterGame < games.length - 0);
    return DK.replay(Object.assign({}, s, { games, bockExtra: extra })).next.level;
  }
  function renderSheet() {
    const root = $("#sheet");
    const s = current();
    if (!draft || !s) { root.innerHTML = ""; return; }
    const S = DK.normalizeSettings(s.settings), nm = names(s), n = nm.length, d = draft, dcols = sessionColors(s);
    const solo = d.kind === "solo", direkt = d.kind === "direkt";
    const level = draftLevel(s);
    let h = `<div class="sheet" data-act="sheet-bg"><div class="inner" role="dialog" aria-modal="true" aria-labelledby="sh-t"><div class="wrap">
      <header><h2 id="sh-t">${d.editIndex != null ? `Spiel ${d.editIndex + 1} ändern` : `Spiel ${s.games.length + 1} eintragen`}</h2><button class="iconbtn" data-act="close-sheet" aria-label="Schließen">✕</button></header>
      <div class="seg big" role="group" aria-label="Spielart"><button data-act="d-kind" data-v="normal" aria-pressed="${!solo && !direkt}">Normalspiel</button><button data-act="d-kind" data-v="solo" aria-pressed="${solo}">Solo</button><button data-act="d-kind" data-v="direkt" aria-pressed="${direkt}">Direkt</button></div>`;
    if (n > 4) {
      h += `<details ${S.aussetzen === "manuell" || d.active.length !== 4 ? "open" : ""}><summary>Am Tisch: ${d.active.map((i) => esc(nm[i])).join(", ")}</summary><div class="chips" style="margin-top:10px">${nm.map((p, i) => `<button class="chip pchip" style="${pc(dcols[i])}" data-act="d-active" data-i="${i}" aria-pressed="${d.active.includes(i)}">${esc(p)}</button>`).join("")}</div></details>`;
    }
    if (direkt) {
      const unit = d.dunit === "euro" && S.tackenCent ? "euro" : "tacken";
      h += `<section><span class="label">Beträge direkt eintragen</span>
        ${S.tackenCent ? `<div class="seg" role="group" aria-label="Einheit"><button data-act="dv-unit" data-v="tacken" aria-pressed="${unit === "tacken"}">in Tacken</button><button data-act="dv-unit" data-v="euro" aria-pressed="${unit === "euro"}">in Euro</button></div>` : ""}
        <div class="listed">${d.active.map((i) => `<div class="lrow" style="grid-template-columns:minmax(0,1fr) 110px auto"><label for="dv-${i}" class="pn" style="${pc(dcols[i])};justify-self:start">${esc(nm[i])}</label>
          <input class="input numin" id="dv-${i}" data-dv="${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(d.dvals[i] ?? "")}">
          <button class="iconbtn" data-act="dv-sign" data-i="${i}" aria-label="Vorzeichen von ${esc(nm[i])} umdrehen">±</button></div>`).join("")}</div>
        <p class="small muted" id="dv-sum"></p>
        <p class="small muted">Was du hier einträgst, gilt genau so. Bock, Verdoppeln und Faktoren werden nicht angerechnet.</p>
        ${S.bock ? `<label class="row" style="justify-content:space-between"><span>Löst Bock aus</span><span class="switch"><input type="checkbox" data-d="dbock" ${d.dbock ? "checked" : ""}><span></span></span></label>` : ""}</section>`;
    } else if (solo) {
      h += `<section><span class="label">Ergebnis</span><div class="seg" role="group" aria-label="Solo gewonnen oder verloren"><button data-act="d-solowon" data-v="1" aria-pressed="${d.soloWon === true}">Gewonnen</button><button data-act="d-solowon" data-v="0" aria-pressed="${d.soloWon === false}">Verloren</button></div></section>
        <section><span class="label">Wer hat das Solo gespielt?</span><div class="chips">${d.active.map((i) => `<button class="chip win pchip" style="${pc(dcols[i])}" data-act="d-soloist" data-i="${i}" aria-pressed="${d.soloist === i}">${esc(nm[i])}</button>`).join("")}</div>
        ${S.pflichtsolo ? `<label class="row" style="justify-content:space-between"><span>Pflichtsolo${S.pflichtGeberBleibt ? " (Geber gibt danach noch einmal)" : ""}</span><span class="switch"><input type="checkbox" data-d="pflicht" ${d.pflicht ? "checked" : ""}><span></span></span></label>` : ""}</section>`;
    } else {
      h += `<section><span class="label">Welche Partei hat gewonnen?</span><div class="seg" role="group" aria-label="Re oder Kontra"><button data-act="d-partei" data-v="re" aria-pressed="${d.partei === "re"}">Re</button><button data-act="d-partei" data-v="kontra" aria-pressed="${d.partei === "kontra"}">Kontra</button></div></section>
        <section><span class="label">Wer hat gewonnen?</span><div class="chips">${d.active.map((i) => `<button class="chip win pchip" style="${pc(dcols[i])}" data-act="d-winner" data-i="${i}" aria-pressed="${d.winners.includes(i)}">${esc(nm[i])}</button>`).join("")}</div></section>`;
    }
    if (!direkt) {
    h += `<section><label class="label" for="d-tacken">Tacken</label><div class="stepper"><button data-act="d-tstep" data-v="-1" aria-label="Ein Tacken weniger">−</button><input class="input" id="d-tacken" data-d="tacken" type="text" inputmode="numeric" value="${esc(d.tacken)}" placeholder="0" autocomplete="off"><button data-act="d-tstep" data-v="1" aria-label="Ein Tacken mehr">+</button></div>
      <div class="chips">${[1, 2, 3, 4, 5, 6, 8].map((v) => `<button class="chip" data-act="d-tset" data-v="${v}" aria-pressed="${String(d.tacken) === String(v)}">${v}</button>`).join("")}<button class="chip" data-act="d-tset" data-v="0" aria-pressed="${String(d.tacken) === "0"}">Nullspiel</button></div></section>`;
    const stufen = DK.dopplungsStufen(S), dop = Math.min(d.dopplungen || 0, stufen.length);
    h += `<section><span class="label">Verdoppelt?</span><div class="dopp"><button class="iconbtn" data-act="d-dopp" data-v="-1" aria-label="Eine Verdoppelung zurück" ${dop ? "" : "disabled"}>−</button>
      <button class="btn ${dop ? "gold" : ""} dopp-x2" data-act="d-dopp" data-v="1" ${dop >= stufen.length ? "disabled" : ""}>×2<span class="small">${dop < stufen.length ? esc(stufen[dop]) : "Schluss"}</span></button>
      <span class="dopp-state"><b class="num">×${Math.pow(2, dop)}</b><span class="small muted">${dop ? esc(stufen.slice(0, dop).join(" → ")) : "nicht verdoppelt"}</span></span></div>
      <p class="small muted">Pflichtansage: ein einfaches Re oder Kontra zählt nicht. Jeder Druck verdoppelt: ${esc(stufen.join(", dann "))}.</p></section>`;
    const swEff = [S.schwarzWertung === "x2" ? "×2" : S.schwarzWertung === "plus1" ? "+1" : "", S.bock && S.schwarzBock ? "Bock" : ""].filter(Boolean).join(" · ");
    h += `<section><span class="label">Schwarz gespielt?</span><div class="chips"><button class="chip" data-act="d-schwarz" aria-pressed="${!!d.schwarz}">Schwarz${swEff ? ` <span class="cnt">${esc(swEff)}</span>` : ""}</button></div><p class="small muted">Die Verlierer haben keinen Stich gemacht.</p></section>`;
    const zs = S.zusatz.filter((z) => z.on);
    h += `<section><span class="label">Zusatztacken</span>`;
    if (zs.length) h += `<div class="chips">${zs.map((z) => { const c = d.zusatz[z.id] || 0; return `<button class="chip" data-act="d-zus" data-id="${esc(z.id)}" aria-pressed="${c > 0}">${esc(z.name)}${Number(z.tacken) !== 1 ? ` (${fmtN(Number(z.tacken))})` : ""}${c > 1 ? ` <span class="cnt">${c}</span>` : ""}</button>`; }).join("")}</div>
      ${Object.values(d.zusatz).some((c) => c > 0) ? `<p class="small muted">Nochmal antippen zählt eins mehr. <button class="linkbtn" data-act="d-zus-reset">Zurücksetzen</button></p>` : ""}`;
    h += `<div class="row" style="justify-content:space-between"><span>Weitere Zusatztacken</span><span class="mini"><button data-act="d-free" data-v="-1" aria-label="Weniger">−</button><span>${sgn(d.zusatzFrei)}</span><button data-act="d-free" data-v="1" aria-label="Mehr">+</button></span></div></section>`;
    const fs = S.faktoren.filter((f) => f.on);
    if (fs.length || level) {
      h += `<section><span class="label">${fs.length ? "Weitere Faktoren" : "Bock"}</span><div class="chips">${fs.map((f) => `<button class="chip" data-act="d-fak" data-id="${esc(f.id)}" aria-pressed="${d.faktoren.includes(f.id)}">${esc(f.name)} ×${fmtN(Number(f.mult))}</button>`).join("")}
        ${level ? `<span class="chip static" style="background:var(--gold);border-color:var(--gold);color:var(--gold-ink)">${DK.BOCK_NAMES[level]} ×${fmtN(Math.pow(S.bockMult, level))}</span>` : ""}</div></section>`;
    }
    if (S.bock) {
      const own = S.bockEigene.filter((b) => b.on);
      h += `<section><span class="label">Löst dieses Spiel eine Bockrunde aus?</span><div class="chips">${own.map((b) => `<button class="chip" data-act="d-bock" data-id="${esc(b.id)}" aria-pressed="${d.bockHand.includes(b.id)}">${esc(b.name)}</button>`).join("")}<button class="chip" data-act="d-bock" data-id="hand" aria-pressed="${d.bockHand.includes("hand")}">Ja, von Hand</button></div>
        <p class="small muted" id="d-auto"></p></section>`;
    }
    }
    h += `<div class="footer"><div class="preview" id="d-prev"></div><div class="row">${d.editIndex != null ? `<button class="btn danger" data-act="del-game">Löschen</button>` : ""}<button class="btn" data-act="close-sheet">Abbrechen</button><button class="btn primary" style="flex:1" data-act="save-game" id="d-save">Speichern</button></div></div>
      </div></div></div>`;
    const keep = root.querySelector(".inner") ? root.querySelector(".inner").scrollTop : 0;
    root.innerHTML = h;
    const inner = root.querySelector(".inner");
    if (inner) inner.scrollTop = keep;
    updatePreview();
  }
  function updatePreview() {
    const s = current();
    const el = $("#d-prev");
    if (!s || !el || !draft) return;
    const nm = names(s);
    const g = draftGame();
    const S = DK.normalizeSettings(s.settings);
    const probs = DK.validateGame(g, nm.length, S);
    const sv = $("#d-save");
    if (sv) sv.disabled = probs.length > 0;
    const level = draftLevel(s);
    const sitting = nm.map((_, i) => i).filter((i) => !g.active.includes(i));
    const r = DK.evalGame(g, S, level, sitting);
    const t = S.bock ? DK.bockTriggers(Object.assign({}, g, { bockHand: [] }), S, r) : [];
    const auto = $("#d-auto");
    if (auto) auto.textContent = t.length ? "Automatisch erkannt: " + t.join(", ") : "";
    const raw = Object.assign({}, r.scores);
    DK.capGame(r, S, nm.length);
    const capNote = r.capped.length ? `<div class="small" style="color:var(--gold);font-weight:600">${capText(r, S, nm)}</div>` : "";
    if (g.kind === "direkt") {
      const sum = Math.round(g.active.reduce((a, p) => a + (raw[p] || 0), 0) * 100) / 100;
      const se = $("#dv-sum");
      if (se) se.textContent = sum === 0 ? "Summe 0: passt." : `Achtung: Summe ${sgn(sum)} Tacken, sollte 0 sein. Speichern geht trotzdem.`;
    }
    if (probs.length) { el.innerHTML = `<div class="err">${esc(probs[0])}</div>`; return; }
    const cent = S.tackenCent;
    if (g.kind === "direkt") {
      el.innerHTML = `<div class="small">${g.active.map((p) => `${esc(nm[p])} <b class="num ${cls(r.scores[p] || 0)}">${sgn(r.scores[p] || 0)}</b>${cent ? ` <span class="muted num">(${euro((r.scores[p] || 0) * cent)})</span>` : ""}`).join(" · ")}</div>${capNote}`;
      return;
    }
    const parts = r.parts.map((p) => `${p.label} ×${fmtN(p.mult)}`).join(" · ");
    const nullNote = r.base === 0 ? `<div class="small" style="font-weight:600">Nullspiel, 0 Tacken${S.bock && S.bockAuto.nullTacken ? ", löst Bock aus" : ""}${String(g.tacken).trim() === "" ? ". Das leere Feld zählt als 0." : ""}</div>` : "";
    el.innerHTML = `${nullNote}<div class="big"><b>${fmtN(r.base)} Tacken${r.mult !== 1 ? ` × ${fmtN(r.mult)} = ${fmtN(r.value)}` : ""}</b>${cent ? `<span class="num small ${r.capped.length ? "" : "muted"}">${r.capped.length ? `<b>${euro(Math.round(S.limitEuro * 100))}</b>` : euro(Math.abs(r.value) * cent)} ${g.kind === "solo" ? "je Gegenspieler" : "je Spieler"}${r.capped.length ? ` (Limit, ohne wären es ${euro(Math.abs(r.value) * cent)})` : ""}</span>` : ""}</div>
      ${parts ? `<div class="small muted">${esc(parts)}</div>` : ""}
      <div class="small">${g.active.map((p) => `${esc(nm[p])} <b class="num ${cls(r.scores[p] || 0)}">${sgn(r.scores[p] || 0)}</b>`).join(" · ")}</div>${capNote}`;
  }
  function saveGame() {
    const s = current();
    if (!s || !draft) return;
    const g = draftGame();
    if (DK.validateGame(g, s.players.length, DK.normalizeSettings(s.settings)).length) return;
    if (g.kind !== "direkt" && g.tacken === "") g.tacken = 0;
    const idx = draft.editIndex;
    if (idx != null) s.games[idx] = g; else s.games.push(g);
    s.updated = Date.now();
    save();
    closeSheet();
    render();
    const rp = DK.replay(s);
    const r = rp.results[idx != null ? idx : rp.results.length - 1];
    toast(idx != null ? "Geändert. Alles ist neu gerechnet." : r && r.triggers.length ? "Gespeichert. Bockrunde kommt!" : "Gespeichert");
  }
  function deleteGame(s, idx) {
    const removed = s.games.splice(idx, 1)[0];
    s.bockExtra = s.bockExtra.map((e) => (e.afterGame >= idx ? Object.assign({}, e, { afterGame: e.afterGame - 1 }) : e));
    // Sitzordnungs-Wechsel nach dem gelöschten Spiel rücken eins nach vorne (und beim Zurückholen wieder zurück)
    const sitzShift = [];
    s.sitz = (s.sitz || []).map((c) => (c.beforeGame > idx ? (sitzShift.push(c.id), Object.assign({}, c, { beforeGame: c.beforeGame - 1 })) : c));
    s.updated = Date.now();
    const tid = toTrash({ type: "game", sessionId: s.id, sessionName: s.name, index: idx, game: removed, sitzShift });
    save({ snapshot: true });
    closeSheet();
    render();
    toast(`Spiel ${idx + 1} gelöscht (liegt 30 Tage im Papierkorb)`, { label: "Rückgängig", run: () => restoreFromTrash(tid) });
  }

  /* ---------- Beispielabend ---------- */
  function makeDemo() {
    const P = ["Anna", "Ben", "Clara", "David", "Emil"];
    const ids = P.map(() => DK.uid());
    const s = { id: DK.uid(), name: "Beispielabend", demo: true, created: Date.now(), updated: Date.now(), players: P, playerIds: ids, startDealer: 0, settings: JSON.parse(JSON.stringify(DATA.defaults)), games: [], bockExtra: [], closed: false };
    const plan = [
      { kind: "normal", w: [1, 2], tacken: 2, zusatz: { fuchs: 1 } },
      { kind: "normal", w: [0, 3], tacken: 1, dopplungen: 1 },
      { kind: "solo", so: 3, won: false, tacken: 3 },
      { kind: "normal", w: [1, 4], tacken: 2 },
      { kind: "normal", w: [0, 2], tacken: 4, dopplungen: 2, zusatz: { karlchen: 1 } },
      { kind: "normal", w: [2, 4], tacken: 1, bockHand: ["herzfehl"] },
      { kind: "solo", so: 0, won: true, tacken: 3 },
      { kind: "normal", w: [3, 4], tacken: 2, zusatz: { doppelkopf: 1 } },
    ];
    for (const o of plan) {
      const rp = DK.replay(s);
      const sit = rp.next.sitting || [];
      const active = P.map((_, i) => i).filter((i) => !sit.includes(i));
      const pick = (want, k) => { const r = want.filter((x) => active.includes(x)); for (const a of active) if (r.length < k && !r.includes(a)) r.push(a); return r; };
      const base = { active, tacken: o.tacken, zusatz: o.zusatz || {}, zusatzFrei: 0, faktoren: [], dopplungen: o.dopplungen || 0, bockHand: o.bockHand || [] };
      if (o.kind === "solo") s.games.push(Object.assign(base, { kind: "solo", soloist: pick([o.so], 1)[0], soloWon: o.won, pflicht: false }));
      else s.games.push(Object.assign(base, { kind: "normal", winners: pick(o.w, 2) }));
    }
    DATA.sessions[s.id] = s;
    save();
    go("abend-" + s.id);
  }

  /* ---------- Ereignisse ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act;
    const s = current();
    if (a === "sheet-bg") { if (e.target === el) closeSheet(); return; }
    if (a !== "del-session" && armed) armed = null;
    const d = draft;
    switch (a) {
      case "demo": makeDemo(); break;
      case "show-all": showAllSessions = true; render(); break;
      case "neu-add": addPlayer(el.dataset.name); render(); break;
      case "neu-del": { const i = +el.dataset.i; neu.players.splice(i, 1); if (neu.startDealer === i) neu.startDealer = 0; else if (neu.startDealer > i) neu.startDealer--; render(); break; }
      case "neu-up": { const i = +el.dataset.i; if (i > 0) { [neu.players[i - 1], neu.players[i]] = [neu.players[i], neu.players[i - 1]]; if (neu.startDealer === i) neu.startDealer = i - 1; else if (neu.startDealer === i - 1) neu.startDealer = i; } render(); break; }
      case "neu-dealer": neu.startDealer = +el.dataset.i; render(); break;
      case "neu-start": startAbend(); break;
      case "neu-unit": neu.startUnit = el.dataset.v; neu.startOpen = true; render(); break;
      case "neu-sign": { const k = neu.players[+el.dataset.i].toLowerCase(); neu.startVals[k] = flipSign(neu.startVals[k]); neu.startOpen = true; render(); break; }
      case "start-edit": { const st = DK.startValues(s); startEdit = { unit: st.unit, vals: st.values.map((v) => (v ? String(v).replace(".", ",") : "")) }; render(); break; }
      case "start-cancel": startEdit = null; render(); break;
      case "abend-unit": startEdit.unit = el.dataset.v; render(); break;
      case "abend-sign": startEdit.vals[+el.dataset.i] = flipSign(startEdit.vals[+el.dataset.i]); render(); break;
      case "start-save": {
        const vals = s.players.map((_, i) => parseNum(startEdit.vals[i]));
        if (vals.some((v) => v !== 0)) s.start = { unit: startEdit.unit, values: vals }; else delete s.start;
        startEdit = null; s.updated = Date.now(); save(); render(); toast("Startwerte gespeichert"); break;
      }
      case "block-view": DATA.view.block = el.dataset.v === "einzel" ? "einzel" : "laufend"; save(); render(); break;
      case "start-toggle": s.hideStart = !s.hideStart; save(); render(); break;
      case "sitz-edit": { const rp = DK.replay(s); sitzEdit = { order: rp.next.order.slice(), dealer: rp.next.dealer }; render(); break; }
      case "sitz-cancel": sitzEdit = null; render(); break;
      case "sitz-up": { const k = +el.dataset.k, o = sitzEdit.order; if (k > 0) [o[k - 1], o[k]] = [o[k], o[k - 1]]; render(); break; }
      case "sitz-dealer": sitzEdit.dealer = +el.dataset.p; render(); break;
      case "sitz-save": saveSitz(s); break;
      case "tab": tab = el.dataset.tab; render(); break;
      case "new-game": openSheet(null); break;
      case "edit-game": openSheet(+el.dataset.i); break;
      case "close-sheet": closeSheet(); break;
      case "close": s.closed = true; s.updated = Date.now(); save({ snapshot: true }); tab = "abrechnung"; render(); toast("Abend beendet. Hier ist die Abrechnung."); break;
      case "reopen": s.closed = false; save(); render(); break;
      case "del-session":
        if (armed === "del-session") {
          delete DATA.sessions[s.id];
          const tid = toTrash({ type: "session", session: s });
          save({ snapshot: true });
          armed = null;
          go("start");
          toast("Abend gelöscht (liegt 30 Tage im Papierkorb)", { label: "Rückgängig", run: () => restoreFromTrash(tid) });
        } else { armed = "del-session"; render(); }
        break;
      case "bock-add": s.bockExtra.push({ afterGame: s.games.length - 1 }); s.updated = Date.now(); save(); render(); toast("Bockrunde hinzugefügt"); break;
      case "bock-del": {
        const e = { afterGame: s.games.length - 1, minus: true };
        s.bockExtra.push(e); s.updated = Date.now(); save(); render();
        toast("Bockrunde gestrichen", { label: "Rückgängig", run: () => { const i = s.bockExtra.indexOf(e); if (i >= 0) s.bockExtra.splice(i, 1); save(); render(); } });
        break;
      }
      case "bock-undo": s.bockExtra.pop(); s.updated = Date.now(); save(); render(); break;
      case "share": { const rp = DK.replay(s); shareText(s.name, resultText(s, rp, names(s))); break; }
      case "copy": { const rp = DK.replay(s); copyText(resultText(s, rp, names(s))); break; }
      case "rules-from-default": defaultsToSession(s); render(); toast("Standardregeln übernommen"); break;
      case "rules-to-default": DATA.defaults = JSON.parse(JSON.stringify(s.settings)); save(); toast("Als Standard gespeichert"); break;
      case "list-add": {
        const S = scopeSettings(el.dataset.scope), k = el.dataset.list;
        const item = { id: DK.uid(), name: k === "faktoren" ? "Neuer Faktor" : k === "zusatz" ? "Neuer Begriff" : "Neuer Auslöser", on: true };
        if (k === "faktoren") item.mult = 2;
        if (k === "zusatz") item.tacken = 1;
        S[k].push(item);
        touchScope(el.dataset.scope);
        render();
        const inp = document.querySelector(`[data-list="${k}"][data-i="${S[k].length - 1}"][data-f="name"]`);
        if (inp) { inp.focus(); inp.select(); }
        break;
      }
      case "list-del": { const S = scopeSettings(el.dataset.scope); S[el.dataset.list].splice(+el.dataset.i, 1); touchScope(el.dataset.scope); render(); break; }
      case "player-color": {
        const p = DATA.players.find((x) => x.id === el.dataset.id);
        if (p) {
          // nächste Farbe, die noch niemand hat (wenn möglich)
          const used = DATA.players.filter((x) => x !== p).map((x) => x.color);
          let c = (p.color + 1) % NCOL;
          for (let k = 0; k < NCOL - 1 && used.includes(c); k++) c = (c + 1) % NCOL;
          p.color = c; save(); render();
        }
        break;
      }
      case "back": if (history.length > 1) history.back(); else go("start"); break;
      case "prof-foto-del": { const p = DATA.players.find((x) => x.id === el.dataset.id); if (p) { delete p.foto; save(); render(); toast("Bild entfernt"); } break; }
      case "player-del": DATA.players = DATA.players.filter((p) => p.id !== el.dataset.id); save(); render(); break;
      case "player-hide": case "player-unhide": {
        const p = DATA.players.find((x) => x.id === el.dataset.id);
        if (!p) break;
        const hide = a === "player-hide";
        if (hide) p.hidden = true; else delete p.hidden;
        save(); render();
        if (hide) toast(`${p.name} ist aus dem Pool genommen.`, { label: "Rückgängig", run: () => { delete p.hidden; save(); render(); } });
        else toast(`${p.name} ist wieder im Pool.`);
        break;
      }
      case "export": exportFile(); break;
      case "defaults-to-session": {
        const t = DATA.sessions[el.dataset.id];
        if (!t) break;
        defaultsToSession(t); render(); toast(`Übernommen. „${t.name}“ ist neu gerechnet.`);
        break;
      }
      case "trash-restore": restoreFromTrash(el.dataset.id); break;
      case "restore": { const b = backups()[+el.dataset.i]; if (b) importJSON(b.data); break; }
      // Eingabe-Blatt
      case "d-kind": d.kind = el.dataset.v; renderSheet(); break;
      case "d-schwarz": d.schwarz = !d.schwarz; renderSheet(); break;
      case "d-partei": {
        const v = d.partei === el.dataset.v ? null : el.dataset.v;
        d.partei = v;
        const S2 = DK.normalizeSettings(s.settings);
        const alten = S2.zusatz.find((z) => z.id === "alten" && z.on);
        if (alten && S2.kontraAlten) {
          if (v === "kontra" && !(d.zusatz.alten > 0)) { d.zusatz.alten = 1; d.altenAuto = true; }
          else if (v !== "kontra" && d.altenAuto) { delete d.zusatz.alten; d.altenAuto = false; }
        }
        renderSheet();
        break;
      }
      case "dv-unit": d.dunit = el.dataset.v; renderSheet(); break;
      case "dv-sign": { const i = +el.dataset.i; d.dvals[i] = flipSign(d.dvals[i]); renderSheet(); break; }
      case "d-solowon": d.soloWon = el.dataset.v === "1"; renderSheet(); break;
      case "d-soloist": d.soloist = +el.dataset.i; renderSheet(); break;
      case "d-winner": { const i = +el.dataset.i; if (d.winners.includes(i)) d.winners = d.winners.filter((x) => x !== i); else { d.winners.push(i); if (d.winners.length > 2) d.winners.shift(); } renderSheet(); break; }
      case "d-active": {
        const i = +el.dataset.i;
        if (d.active.includes(i)) { d.active = d.active.filter((x) => x !== i); d.winners = d.winners.filter((x) => x !== i); if (d.soloist === i) d.soloist = null; }
        else if (d.active.length < 4) d.active = d.active.concat(i).sort((x, y) => x - y);
        else toast("Es spielen immer genau 4");
        renderSheet();
        break;
      }
      case "d-tstep": { const v = Math.max(0, (Math.round(Number(d.tacken)) || 0) + +el.dataset.v); d.tacken = String(v); renderSheet(); break; }
      case "d-tset": d.tacken = el.dataset.v; renderSheet(); break;
      case "d-zus": { const id = el.dataset.id; d.zusatz[id] = Math.min(9, (d.zusatz[id] || 0) + 1); renderSheet(); break; }
      case "d-zus-reset": d.zusatz = {}; renderSheet(); break;
      case "d-free": d.zusatzFrei = Math.max(-20, Math.min(20, (d.zusatzFrei || 0) + +el.dataset.v)); renderSheet(); break;
      case "d-dopp": { const max = DK.dopplungsStufen(DK.normalizeSettings(s.settings)).length; d.dopplungen = Math.max(0, Math.min(max, (d.dopplungen || 0) + +el.dataset.v)); renderSheet(); break; }
      case "d-fak": { const id = el.dataset.id; d.faktoren = d.faktoren.includes(id) ? d.faktoren.filter((x) => x !== id) : d.faktoren.concat(id); renderSheet(); break; }
      case "d-bock": { const id = el.dataset.id; d.bockHand = d.bockHand.includes(id) ? d.bockHand.filter((x) => x !== id) : d.bockHand.concat(id); renderSheet(); break; }
      case "save-game": saveGame(); break;
      case "del-game": deleteGame(s, d.editIndex); break;
    }
  });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.neu) { neu[el.dataset.neu] = el.value; return; }
    if (el.dataset.prof) { const p = DATA.players.find((x) => x.id === el.dataset.id); if (p) { p[el.dataset.prof] = el.value; save(); } return; }
    if (el.dataset.sv) {
      const i = +el.dataset.i;
      let unit, vals, n;
      if (el.dataset.sv === "neu") { neu.startVals[neu.players[i].toLowerCase()] = el.value; unit = neu.startUnit; vals = neu.players.map((p) => neu.startVals[p.toLowerCase()]); n = neu.players.length; }
      else if (startEdit) { startEdit.vals[i] = el.value; unit = startEdit.unit; vals = startEdit.vals; n = current().players.length; }
      const sumEl = document.getElementById(el.dataset.sv + "-svsum");
      if (sumEl && vals) sumEl.textContent = startSumText(unit, vals, n);
      return;
    }
    if (el.dataset.dv != null && draft) { draft.dvals[+el.dataset.dv] = el.value; updatePreview(); return; }
    if (el.dataset.d === "tacken") { draft.tacken = el.value.replace(/[^0-9]/g, "").slice(0, 4); if (el.value !== draft.tacken) el.value = draft.tacken; updatePreview(); document.querySelectorAll('[data-act="d-tset"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === draft.tacken))); }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "imp-file" && el.files && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => importJSON(String(fr.result));
      fr.readAsText(el.files[0]);
      el.value = "";
      return;
    }
    if (el.dataset.d === "pflicht") { draft.pflicht = el.checked; updatePreview(); return; }
    if (el.dataset.profFoto && el.files && el.files[0]) {
      const p = DATA.players.find((x) => x.id === el.dataset.profFoto);
      if (p) loadFoto(el.files[0], (url) => { p.foto = url; save(); render(); toast("Bild gespeichert"); });
      return;
    }
    if (el.dataset.d === "dbock") { draft.dbock = el.checked; updatePreview(); return; }
    if (el.dataset.player) {
      const p = DATA.players.find((x) => x.id === el.dataset.player);
      const v = el.value.trim().replace(/\s+/g, " ").slice(0, 24);
      if (!p) return;
      if (!v || DATA.players.some((x) => x.id !== p.id && x.name.toLowerCase() === v.toLowerCase())) { el.value = p.name; toast(v ? "Diesen Namen gibt es schon" : "Der Name darf nicht leer sein"); return; }
      p.name = v;
      save();
      toast("Umbenannt");
      return;
    }
    if (el.dataset.list) {
      const S = scopeSettings(el.dataset.scope);
      const it = S && S[el.dataset.list][+el.dataset.i];
      if (!it) return;
      const f = el.dataset.f;
      if (f === "on") it.on = el.checked;
      else if (f === "name") it.name = el.value.trim().slice(0, 40) || it.name;
      else {
        const n = Number(el.value.replace("×", "").replace(",", ".").trim());
        if (isFinite(n) && n > 0 && n <= 100) it[f] = n;
        else if (f === "tacken" && isFinite(n) && n < 0 && n >= -100) it[f] = n;
        else toast("Bitte eine Zahl eintragen");
      }
      touchScope(el.dataset.scope);
      render();
      return;
    }
    if (el.dataset.set && el.dataset.scope) {
      const S = scopeSettings(el.dataset.scope);
      if (!S) return;
      const key = el.dataset.set;
      let v;
      if (el.type === "checkbox") v = el.checked;
      else if (el.dataset.num) { v = Number(el.value.replace(",", ".")); if (!isFinite(v) || v < 0) { toast("Bitte eine Zahl eintragen"); render(); return; } }
      else v = el.value;
      if (key.includes(".")) { const [a, b] = key.split("."); S[a][b] = v; } else S[key] = v;
      Object.assign(S, DK.normalizeSettings(S));
      touchScope(el.dataset.scope);
      if (key !== "notiz") render();
    }
  });

  document.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.dataset.form === "addplayer") {
      addPlayer($("#neu-new").value);
      render();
      setTimeout(() => { const i = $("#neu-new"); if (i) i.focus(); }, 0);
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && draft) closeSheet(); });

  // Android-Zurück-Taste: erst das Eingabe-Blatt schließen
  const appPlugin = plugin("App");
  if (isNative && appPlugin && appPlugin.addListener) {
    appPlugin.addListener("backButton", () => {
      if (draft) closeSheet();
      else if (route !== "start") history.back();
      else appPlugin.exitApp();
    });
  }

  /* ---------- Dauerhafter Speicher ---------- */
  let persistInfo = "";
  async function requestPersist() {
    if (isNative) return; // In der App gehört der Speicher der App, das System räumt ihn nicht auf.
    try {
      if (!navigator.storage || !navigator.storage.persist) return;
      let ok = await navigator.storage.persisted();
      if (!ok) ok = await navigator.storage.persist();
      persistInfo = ok ? "aktiv" : "vom Browser nicht zugesagt. Zum Startbildschirm hinzufügen hilft.";
      if (route === "einstellungen") render();
    } catch (e) {
      /* nicht unterstützt */
    }
  }

  /* ---------- Offline (nur Browser) ---------- */
  if (!isNative && "serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  load();
  parseHash();
  render();
  requestPersist();
  nativeRestore();
})();
