/* Kreuzdame – Oberfläche, Speicher und Gerätefunktionen */
(function () {
  "use strict";
  const DK = window.DK;
  const SK = window.SK;
  const QS = window.QS;
  const KL = window.KL;
  const APP_VERSION = "3.3.0";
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
    return { version: 2, players: [], defaults: DK.defaultSettings(), skatDefaults: SK.defaultSettings(), schnellDefaults: QS.defaultSettings(), vorlagen: [], sessions: {}, trash: [], lastExport: 0, view: { block: "laufend" } };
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
    out.skatDefaults = SK.normalizeSettings(out.skatDefaults);
    out.schnellDefaults = QS.normalizeSettings(out.schnellDefaults);
    // Regelvorlagen (ab 3.3): benannte Regelsätze für Doppelkopf und Skat
    out.vorlagen = (Array.isArray(out.vorlagen) ? out.vorlagen : []).filter((v) => v && typeof v === "object" && v.id && typeof v.name === "string" && (v.game === "doppelkopf" || v.game === "skat"))
      .map((v) => ({ id: String(v.id), name: v.name.slice(0, 40) || "Vorlage", game: v.game, ts: Number(v.ts) || 0, settings: (v.game === "skat" ? SK : DK).normalizeSettings(v.settings) }));
    out.sessions = out.sessions && typeof out.sessions === "object" && !Array.isArray(out.sessions) ? out.sessions : {};
    // Kaputte Abende (z. B. aus einer beschädigten Datei) würden die ganze App lahmlegen.
    // Sie werden nicht gelöscht, sondern beiseitegelegt und bleiben in Sicherungsdateien erhalten.
    out.defekt = Array.isArray(out.defekt) ? out.defekt : [];
    for (const [id, s] of Object.entries(out.sessions)) {
      if (!s || typeof s !== "object" || !Array.isArray(s.players) || !s.players.length || s.players.some((x) => typeof x !== "string")) {
        out.defekt.push({ id, data: s });
        delete out.sessions[id];
        continue;
      }
      if (!s.id) s.id = id;
    }
    // Papierkorb: Einträge älter als 30 Tage verschwinden endgültig
    const limit = Date.now() - TRASH_DAYS * 86400000;
    out.trash = Array.isArray(out.trash) ? out.trash.filter((t) => t && t.ts > limit && (t.type === "game" || t.type === "session")) : [];
    out.lastExport = Number(out.lastExport) || 0;
    out.view = { block: out.view && out.view.block === "einzel" ? "einzel" : "laufend" };
    out.migr = Array.isArray(out.migr) ? out.migr.filter((x) => typeof x === "string") : [];
    for (const s of Object.values(out.sessions)) {
      if (s.game !== "skat" && s.game !== "schnell") delete s.game;
      s.settings = kernel(s).normalizeSettings(s.settings);
      s.games = Array.isArray(s.games) ? s.games.filter((g) => g && typeof g === "object") : [];
      for (const g of s.games) if (!Array.isArray(g.active)) g.active = [];
      if (!(s.startDealer >= 0 && s.startDealer < s.players.length)) s.startDealer = 0;
      s.bockExtra = Array.isArray(s.bockExtra) ? s.bockExtra : [];
      // Passive Spieler und Vorab-Abrechnungen (ab 3.3)
      const np = (s.players || []).length;
      s.passiv = Array.isArray(s.passiv) ? s.passiv.filter((e) => e && Number.isInteger(e.p) && e.p >= 0 && e.p < np && Number.isInteger(e.beforeGame) && e.beforeGame >= 0) : [];
      const okP = (x) => Number.isInteger(x) && x >= 0 && x < np;
      s.abgerechnet = Array.isArray(s.abgerechnet) ? s.abgerechnet.filter((a) => a && okP(a.p) && Array.isArray(a.zahlungen)) : [];
      for (const a of s.abgerechnet) a.zahlungen = a.zahlungen.filter((z) => Array.isArray(z) && okP(z[0]) && okP(z[1]) && z[0] !== z[1] && Number.isInteger(z[2]) && z[2] > 0);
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

  /* ---------- Doppelkopf, Skat oder schnelles Spiel ---------- */
  const isSkat = (s) => !!(s && s.game === "skat");
  const isSchnell = (s) => !!(s && s.game === "schnell");
  /** "doppelkopf", "skat" oder "schnell" */
  const gameOf = (s) => (isSkat(s) ? "skat" : isSchnell(s) ? "schnell" : "doppelkopf");
  const kernel = (s) => (isSkat(s) ? SK : isSchnell(s) ? QS : DK);
  const replayOf = (s) => kernel(s).replay(s);
  const rpKernel = (rp) => (rp.skat ? SK : rp.schnell ? QS : DK);
  const moneyOf = (rp) => rpKernel(rp).money(rp);
  const cappedOf = (rp) => rpKernel(rp).capped(rp);
  // Mit passiven Spielern rechnet der Kern relativ (rel); ohne Übertrag wird dessen Anteil abgezogen.
  const balancesOf = (rp, totals, cents) => rpKernel(rp).balances(totals, rp.S, cents, rp.rel && (cents ? rp.rel : rp.rel.map((v, i) => v - rp.relStart[i])));
  /** Was am Ende noch zu zahlen ist: Endstand minus Vorab-Abrechnungen. */
  const offenOf = (s, rp) => DK.nachVorab(moneyOf(rp), s);
  /** Mindestzahl aktiver Spieler am Tisch. */
  const minAktiv = (s) => (isSkat(s) ? 3 : 4);
  /** Schnelles Spiel in Euro: Die Stände sind Cent und werden als Euro angezeigt. */
  const isEuroSchnell = (s) => isSchnell(s) && QS.normalizeSettings(s.settings).einheit === "euro";
  /** Einheit der Punkte: Doppelkopf zählt Tacken, Skat und schnelles Spiel Punkte. */
  const unitOf = (s) => (isEuroSchnell(s) ? "Euro" : isSkat(s) || isSchnell(s) ? "Punkte" : "Tacken");
  /** Ein Stand mit Vorzeichen, beim schnellen Spiel in Euro als „+1,30“. */
  const fmtPt = (s, v) => (isEuroSchnell(s) ? (v > 0 ? "+" : "") + euro(v).replace(" €", "") : sgn(v));
  const GAME_NAMES = { doppelkopf: "Doppelkopf", skat: "Skat", schnell: "Schnelles Spiel" };

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        DATA = normalize(JSON.parse(raw));
        migrateKontraAlten(raw);
        migrateGeklopft();
      } else {
        DATA.migr = ["kontraAlten", "geklopft"];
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
  /**
   * Version 3.3: Neues Zusatztacken „Geklopft“. Einmalig in die Standardregeln und in laufende Doppelkopf-Abende
   * aufnehmen. Es ändert keinen Spielwert, weil noch kein Spiel es angetippt hat.
   */
  function migrateGeklopft() {
    if (DATA.migr.includes("geklopft")) return;
    const add = (S) => {
      if (!S || !Array.isArray(S.zusatz) || S.zusatz.some((z) => z && (z.id === "geklopft" || /geklopft/i.test(z.name || "")))) return;
      S.zusatz.push({ id: "geklopft", name: "Geklopft", tacken: 1, on: true });
    };
    add(DATA.defaults);
    for (const s of Object.values(DATA.sessions)) if (!s.closed && !s.game) add(s.settings);
    DATA.migr.push("geklopft");
    save();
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
  /* ---------- Vollversion und Gratisabend ---------- */
  // Nur die Apps aus dem Play Store und App Store verkaufen die Vollversion. Im Browser ist alles frei.
  // Die Lizenz liegt getrennt von den Spieldaten: nicht in Sicherungsdateien, nicht im Papierkorb,
  // und eine eingespielte Sicherung kann sie nicht zurücksetzen. Die Regeln stehen in lizenz.js.
  const KAUF_AKTIV = isNative;
  const LIC_KEY = "kreuzdame.lizenz";
  const LIC_FILE = "kreuzdame-lizenz.json";
  let LIC = null;
  function licInit() {
    let l = null;
    try { l = KL.normalize(JSON.parse(localStorage.getItem(LIC_KEY) || "null")); } catch (e) { l = null; }
    // Allererster Start dieser Version: Wer schon Abende gespielt hat, behält alles (Bestandsschutz).
    if (!l) l = KL.neu(DATA, Date.now());
    LIC = l;
    KL.touch(LIC, Date.now());
    licSave();
    licFileMerge();
  }
  function licSave() {
    const json = JSON.stringify(LIC);
    try { localStorage.setItem(LIC_KEY, json); } catch (e) { /* Speicher voll: die Datei der App hält den Stand */ }
    const fs = plugin("Filesystem");
    if (isNative && fs) fs.writeFile({ path: LIC_FILE, data: json, directory: "DATA", encoding: "utf8" }).catch(() => {});
  }
  /** Die App hat zusätzlich eine Datei. Hat iOS den Webspeicher geleert, kommt der Stand von dort zurück. */
  async function licFileMerge() {
    const fs = plugin("Filesystem");
    if (!isNative || !fs) return;
    try {
      const r = await fs.readFile({ path: LIC_FILE, directory: "DATA", encoding: "utf8" });
      const m = KL.merge(LIC, JSON.parse(typeof r.data === "string" ? r.data : "null"));
      if (m && JSON.stringify(m) !== JSON.stringify(LIC)) { LIC = m; licSave(); render(); }
    } catch (e) {
      /* noch keine Datei */
    }
  }
  /** Gesperrt? null oder der Grund (siehe KL.sperre). Merkt sich dabei die Uhrzeit gegen Zurückstellen. */
  function lockOf(s) {
    if (!LIC) return null;
    const now = Date.now();
    if (KL.touch(LIC, now) && now - (lockOf.saved || 0) > 60000) { lockOf.saved = now; licSave(); }
    return KL.sperre(LIC, s, now, KAUF_AKTIV);
  }
  /** Prüft vor einer Änderung am Abend. true = gesperrt (dann ist schon die Kaufseite offen). */
  function guard(s) {
    const why = s ? lockOf(s) : null;
    if (why) kaufZeigen(why);
    return !!why;
  }
  const LOCK_TEXT = {
    beispiel: "Den Beispielabend kannst du ansehen. Selbst eintragen geht in deinem Gratisabend oder mit der Vollversion.",
    kauf: "Dein Gratisabend ist schon genutzt. Für weitere Abende und Spiele brauchst du die Vollversion.",
    beendet: "Dein Gratisabend ist beendet. Die Abrechnung bleibt sichtbar. Für weitere Spiele brauchst du die Vollversion.",
    abgelaufen: `Dein Gratisabend ist vorbei (${KL.PROBE_STUNDEN} Stunden ab dem ersten Spiel). Die Abrechnung bleibt sichtbar. Für weitere Spiele brauchst du die Vollversion.`,
  };
  let kaufGrund = null;
  function kaufZeigen(why) {
    kaufGrund = why || null;
    closeSheet(true);
    document.body.style.overflow = "";
    go("vollversion");
  }
  function restText(ms) {
    const min = Math.ceil(ms / 60000), h = Math.floor(min / 60), m = min % 60;
    return h ? `${h} Std.${m ? " " + m + " Min." : ""}` : `${m} Min.`;
  }
  /** Hinweis oben im Abend: Gratisabend läuft oder ist vorbei. */
  function kaufAbendBanner(s) {
    if (!KAUF_AKTIV) return "";
    const why = lockOf(s);
    if (why) return `<div class="banner"><span>${esc(LOCK_TEXT[why])}</span><button class="btn small gold" data-act="kauf-zeigen">Vollversion ${esc(kauf.preis || KL.PREIS)}</button></div>`;
    if (KL.istProbe(LIC, s, KAUF_AKTIV) && !s.closed) {
      return `<div class="banner"><span><b>Gratisabend:</b> noch ${restText(KL.restMs(LIC, Date.now()))} übrig. Danach und nach dem Beenden geht es nur mit der Vollversion weiter.</span><button class="btn small" data-act="kauf-zeigen">Mehr</button></div>`;
    }
    return "";
  }
  /** Hinweis beim Anlegen, wenn der Gratisabend schon vergeben ist. */
  function kaufNeuBanner() {
    if (KL.istVoll(LIC, KAUF_AKTIV) || !LIC.probe) return "";
    return `<div class="banner"><span>Dein Gratisabend ist schon vergeben. Einen neuen Abend gibt es mit der Vollversion.</span><button class="btn small gold" data-act="kauf-zeigen">Vollversion</button></div>`;
  }

  /* Kauf im Store: Google Play Billing bzw. Apple StoreKit über das Plugin capacitor-plugin-cdv-purchase */
  const PRODUKT = "kreuzdame_vollversion";
  const kauf = { bereit: false, preis: "", status: "", busy: false, laden: null, platform: null };
  function ladeSkript(src) {
    return new Promise((res, rej) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = res;
      el.onerror = () => rej(new Error(src));
      document.head.appendChild(el);
    });
  }
  function kaufInit() {
    if (!KAUF_AKTIV) return Promise.resolve();
    if (kauf.laden) return kauf.laden;
    kauf.laden = (async () => {
      try {
        if (!window.CdvPurchase) {
          await ladeSkript("vendor/cdv-purchase/capacitor-plugin.js");
          await ladeSkript("vendor/cdv-purchase/store.js");
        }
        const C = window.CdvPurchase;
        if (!C || !C.store) throw new Error("Kauf-Modul fehlt");
        const st = C.store;
        st.verbosity = C.LogLevel.WARNING;
        kauf.platform = Cap.getPlatform() === "ios" ? C.Platform.APPLE_APPSTORE : C.Platform.GOOGLE_PLAY;
        st.register([{ id: PRODUKT, type: C.ProductType.NON_CONSUMABLE, platform: kauf.platform }]);
        st.when()
          .productUpdated(() => kaufUpdate())
          .receiptUpdated(() => kaufUpdate())
          .approved((t) => t.verify())
          .verified((r) => r.finish())
          .finished(() => kaufUpdate());
        st.error((e) => {
          if (e && e.code === C.ErrorCode.PAYMENT_CANCELLED) return;
          kauf.status = "Der Store meldet: " + ((e && e.message) || "unbekannter Fehler");
          if (route === "vollversion") render();
        });
        await st.initialize([kauf.platform]);
        kauf.bereit = true;
        kaufUpdate();
      } catch (e) {
        kauf.status = "Der Store ist gerade nicht erreichbar. Ist die App aus dem Play Store bzw. App Store installiert?";
      }
      if (route === "vollversion") render();
    })();
    return kauf.laden;
  }
  /** Übernimmt, was der Store sagt. Ein Kauf schaltet frei; nichts hier nimmt die Freischaltung wieder weg. */
  function kaufUpdate() {
    const C = window.CdvPurchase;
    const p = C && C.store ? C.store.get(PRODUKT, kauf.platform) : null;
    if (p && p.pricing && p.pricing.price) kauf.preis = p.pricing.price;
    if (p && p.owned && !LIC.voll) {
      LIC.voll = true;
      licSave();
      kauf.busy = false;
      render();
      toast("Vollversion freigeschaltet. Danke!");
      return;
    }
    if (route === "vollversion") render();
  }
  async function kaufen() {
    await kaufInit();
    const C = window.CdvPurchase;
    const p = C && C.store ? C.store.get(PRODUKT, kauf.platform) : null;
    const offer = p && p.getOffer();
    if (!offer) { toast("Die Vollversion ist im Store gerade nicht verfügbar. Bitte später nochmal."); return; }
    kauf.busy = true;
    render();
    const err = await C.store.order(offer);
    kauf.busy = false;
    if (err && err.code !== C.ErrorCode.PAYMENT_CANCELLED) toast("Kauf hat nicht geklappt: " + (err.message || "unbekannter Fehler"));
    kaufUpdate();
    render();
  }
  async function kaufWiederherstellen() {
    await kaufInit();
    const C = window.CdvPurchase;
    if (!C || !C.store || !kauf.bereit) { toast("Der Store ist gerade nicht erreichbar."); return; }
    kauf.busy = true;
    render();
    await C.store.restorePurchases();
    kauf.busy = false;
    kaufUpdate();
    render();
    if (!LIC.voll) toast("Kein Kauf gefunden. Bist du mit demselben Konto angemeldet wie beim Kauf?");
  }
  function viewVollversion() {
    let h = `<main class="wrap"><section><button class="linkbtn" style="align-self:flex-start" data-act="back">← Zurück</button><h2>Vollversion</h2></section>`;
    if (!KAUF_AKTIV) return h + `<section><p class="muted">Im Browser ist Kreuzdame komplett kostenlos. Die Vollversion gibt es nur in den Apps aus dem Play Store und App Store.</p></section></main>`;
    if (LIC.voll || LIC.bestand) {
      return h + `<section class="panel"><b>Vollversion aktiv.</b><p class="muted">${LIC.voll ? "Danke für deinen Kauf! Alle Abende, Skat und schnelle Spiele sind frei." : "Ihr habt Kreuzdame schon genutzt, bevor es die Vollversion gab. Deshalb bleibt auf diesem Gerät alles frei."}</p></section></main>`;
    }
    const probeS = LIC.probe ? DATA.sessions[LIC.probe.sessionId] || (DATA.trash.find((t) => t.type === "session" && t.session && t.session.id === LIC.probe.sessionId) || {}).session : null;
    const rest = KL.restMs(LIC, Date.now());
    const probeText = !LIC.probe ? "Ein Abend ist gratis: Doppelkopf, Skat oder ein schnelles Spiel. Er beginnt mit dem ersten gespeicherten Spiel und läuft " + KL.PROBE_STUNDEN + " Stunden oder bis ihr ihn beendet."
      : probeS && !probeS.closed && rest > 0 ? `Dein Gratisabend „${esc(probeS.name)}“ läuft noch ${restText(rest)}.`
      : "Dein Gratisabend ist genutzt.";
    h += `${kaufGrund && LOCK_TEXT[kaufGrund] ? `<div class="banner"><span>${esc(LOCK_TEXT[kaufGrund])}</span></div>` : ""}
      <section class="panel" style="gap:10px"><p>${probeText}</p>
        <ul class="steps"><li>Unbegrenzt viele Abende mit Doppelkopf, Skat und schnellem Spiel</li><li>Einmal zahlen, kein Abo</li><li>Mit demselben Store-Konto auf einem neuen Handy wiederherstellbar</li><li>Abende, die schon eingetragen sind, bleiben immer sichtbar</li></ul>
        <button class="btn gold block" data-act="kauf-kaufen" ${kauf.busy ? "disabled" : ""}>${kauf.busy ? "Einen Moment …" : `Vollversion kaufen: ${esc(kauf.preis || KL.PREIS)}`}</button>
        <button class="btn block" data-act="kauf-restore" ${kauf.busy ? "disabled" : ""}>Käufe wiederherstellen</button>
        ${kauf.status ? `<p class="small muted">${esc(kauf.status)}</p>` : !kauf.bereit ? `<p class="small muted">Verbindung zum Store …</p>` : ""}
        <p class="small muted">Bezahlt wird über ${Cap && Cap.getPlatform && Cap.getPlatform() === "ios" ? "Apple" : "Google Play"}. Kreuzdame selbst sieht keine Zahlungsdaten.</p></section></main>`;
    return h;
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
  function startInputs(prefix, unit, labels, vals, word) {
    return `<div class="seg" role="group" aria-label="Einheit"><button data-act="${prefix}-unit" data-v="tacken" aria-pressed="${unit !== "euro"}">in ${word || "Tacken"}</button><button data-act="${prefix}-unit" data-v="euro" aria-pressed="${unit === "euro"}">in Euro</button></div>
      <div class="listed">${labels.map((nm, i) => `<div class="lrow" style="grid-template-columns:minmax(0,1fr) 110px auto"><label for="${prefix}-sv-${i}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}</label>
        <input class="input numin" id="${prefix}-sv-${i}" data-sv="${prefix}" data-i="${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(vals[i] ?? "")}">
        <button class="iconbtn" data-act="${prefix}-sign" data-i="${i}" aria-label="Vorzeichen von ${esc(nm)} umdrehen">±</button></div>`).join("")}</div>
      <p class="small muted" id="${prefix}-svsum">${word === "Punkte" ? "Bei Skat muss die Summe nicht 0 sein." : startSumText(unit, vals, labels.length)}</p>`;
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
    else if (["start", "neu", "einstellungen", "statistik", "hilfe", "datenschutz", "impressum", "vollversion"].includes(h)) { route = h; routeArg = null; }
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

  let rendering = false;
  function render() {
    // Ein Feld, das beim Neuzeichnen den Fokus verliert, löst „change“ und damit ein zweites render() aus.
    // Darum vorher den Fokus lösen und ein verschachteltes render() überspringen.
    if (rendering) return;
    rendering = true;
    try {
      const fa = document.activeElement;
      if (fa && fa !== document.body && $("#app").contains(fa) && /^(INPUT|TEXTAREA|SELECT)$/.test(fa.tagName)) fa.blur();
      renderNow();
    } finally {
      rendering = false;
    }
  }
  function renderNow() {
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const on = a.dataset.nav === route || ((route === "neu" || route === "abend") && a.dataset.nav === "start") || ((route === "datenschutz" || route === "impressum") && a.dataset.nav === "hilfe");
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    const app = $("#app");
    if (route === "neu") app.innerHTML = viewNeu();
    else if (route === "einstellungen") app.innerHTML = viewEinstellungen();
    else if (route === "statistik") app.innerHTML = viewStatistik();
    else if (route === "spieler") app.innerHTML = viewSpieler(routeArg);
    else if (route === "hilfe") app.innerHTML = window.KD_HILFE ? window.KD_HILFE.html(APP_VERSION) : viewMissing();
    else if (route === "datenschutz" || route === "impressum") { app.innerHTML = viewLegal(route); fillLegal(route); }
    else if (route === "abend") { const s = current(); app.innerHTML = s ? viewAbend(s) : viewMissing(); }
    else if (route === "vollversion") { app.innerHTML = viewVollversion(); kaufInit(); }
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
  /* ---------- Datenschutz und Impressum ---------- */
  // Die Texte stehen einmal als eigene Seiten (www/datenschutz.html, www/impressum.html), damit sie
  // auch als Adresse im App Store taugen. Die App zeigt deren Inhalt in ihrem eigenen Rahmen.
  const legalCache = {};
  function viewLegal(kind) {
    return `<main class="wrap legal"><section><button class="linkbtn" style="align-self:flex-start" data-act="back">← Zurück</button></section><section id="legal-body">${legalCache[kind] || `<p class="muted">Wird geladen …</p>`}</section></main>`;
  }
  async function fillLegal(kind) {
    if (legalCache[kind]) return;
    const file = kind + ".html";
    try {
      const res = await fetch(file);
      if (!res.ok) throw new Error(String(res.status));
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      const main = doc.querySelector("main");
      if (!main) throw new Error("leer");
      main.querySelectorAll(".links, script, style").forEach((x) => x.remove());
      legalCache[kind] = main.innerHTML;
    } catch (e) {
      legalCache[kind] = "";
      const el = $("#legal-body");
      if (el && route === kind) el.innerHTML = `<p class="muted">Die Seite konnte gerade nicht geladen werden.</p><a class="btn small" href="${file}" target="_blank" rel="noopener">Im Browser öffnen</a>`;
      return;
    }
    const el = $("#legal-body");
    if (el && route === kind) el.innerHTML = legalCache[kind];
  }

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
  /** Zeichnet den Spielblock (laufender Stand) mit Gesamt und „Wer zahlt wem“ als Bild. */
  function blockCanvas(s) {
    const rp = replayOf(s), nm = names(s), n = nm.length, sh = shown(s, rp), cols = sessionColors(s), F = (v) => fmtPt(s, v);
    const css = getComputedStyle(document.documentElement), c = (k, d) => css.getPropertyValue(k).trim() || d;
    const C = { bg: c("--card", "#fff"), ink: c("--ink", "#16201c"), muted: c("--muted", "#5a6a63"), line: c("--line", "#d6dfda"), felt: c("--felt", "#15473e"), feltInk: c("--felt-ink", "#eef6f2"), pos: c("--pos", "#1d7a4c"), neg: c("--neg", "#b3352b"), gold: c("--gold", "#c9902a") };
    const money = rp.S.tackenCent && !isEuroSchnell(s), ges = money ? moneyOf(rp) : null, tr = money ? DK.transfers(offenOf(s, rp)) : [];
    const colW = 96, artW = 170, numW = 34, rowH = 30, pad = 16, headH = 64, thH = 34;
    const W = pad * 2 + numW + artW + colW * n;
    const rows = rp.results.length + (rp.start.any && !sh.hide ? 1 : 0);
    const H = headH + thH + rowH * (rows + 1 + (money ? 1 : 0)) + (tr.length ? 38 + tr.length * 24 : 0) + pad * 2;
    const k = 2, cv = document.createElement("canvas");
    cv.width = W * k; cv.height = H * k;
    const x = cv.getContext("2d");
    x.scale(k, k);
    const body = css.getPropertyValue("--f-body") || "sans-serif", numF = css.getPropertyValue("--f-num") || "monospace";
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    x.fillStyle = C.felt; x.fillRect(0, 0, W, headH);
    x.fillStyle = C.feltInk; x.font = `700 20px ${body}`; x.textBaseline = "middle";
    x.fillText(s.name, pad, 24);
    x.font = `400 13px ${body}`;
    x.fillText(`${fmtDate(s.created)} · ${s.games.length} ${plural(s.games.length, "Spiel", "Spiele")} · ${isSkat(s) ? "Skat" : isSchnell(s) ? "Schnelles Spiel" : "Doppelkopf"} · Kreuzdame`, pad, 46);
    let y = headH;
    const cellX = (i) => pad + numW + artW + colW * i;
    const right = (t, i, yy, color, font) => { x.fillStyle = color; x.font = font; x.textAlign = "right"; x.fillText(t, cellX(i) + colW - 8, yy); x.textAlign = "left"; };
    const fit = (t, w) => { if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
    x.font = `700 13px ${body}`;
    nm.forEach((p, i) => { x.fillStyle = c("--pi" + cols[i], C.ink); x.textAlign = "right"; x.fillText(fit(p, colW - 12), cellX(i) + colW - 8, y + thH / 2); x.textAlign = "left"; });
    x.fillStyle = C.muted; x.fillText("#", pad, y + thH / 2); x.fillText("Spiel", pad + numW, y + thH / 2);
    y += thH;
    const hline = (yy, w) => { x.strokeStyle = C.line; x.lineWidth = w || 1; x.beginPath(); x.moveTo(pad, yy); x.lineTo(W - pad, yy); x.stroke(); };
    hline(y);
    const valColor = (v) => (v > 0 ? C.pos : v < 0 ? C.neg : C.muted);
    if (rp.start.any && !sh.hide) {
      x.fillStyle = C.muted; x.font = `400 13px ${body}`; x.fillText("–", pad, y + rowH / 2); x.fillText("Übertrag", pad + numW, y + rowH / 2);
      rp.start.values.forEach((v, i) => right(fmtVal(v, rp.start.unit), i, y + rowH / 2, valColor(v), `500 13px ${numF}`));
      y += rowH; hline(y);
    }
    rp.results.forEach((r, gi) => {
      if (r.level || r.ramschRunde) { x.fillStyle = C.gold; x.globalAlpha = 0.14; x.fillRect(pad, y, W - 2 * pad, rowH); x.globalAlpha = 1; }
      const art = rowArt(s, rp, s.games[gi], r, nm);
      const txt = art.top.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/\s+/g, " ").trim();
      x.fillStyle = C.muted; x.font = `400 12px ${numF}`; x.fillText(String(gi + 1), pad, y + rowH / 2);
      x.fillStyle = C.ink; x.font = `500 13px ${body}`; x.fillText(fit(txt, artW - 8), pad + numW, y + rowH / 2);
      nm.forEach((_, i) => {
        const cum = r.cum[i] - sh.off[i], out = r.scores[i] === undefined;
        right(F(cum), i, y + rowH / 2, out ? C.muted : valColor(cum), `${out ? 400 : 600} 13px ${numF}`);
      });
      y += rowH;
      hline(y, r.roundEnd ? 2 : 1);
    });
    x.fillStyle = C.ink; x.font = `700 14px ${body}`; x.fillText("Stand", pad + numW, y + rowH / 2);
    sh.totals.forEach((v, i) => right(F(v), i, y + rowH / 2, valColor(v), `700 14px ${numF}`));
    y += rowH;
    if (money) {
      hline(y);
      x.fillStyle = C.ink; x.font = `700 14px ${body}`; x.fillText("Gesamt €", pad + numW, y + rowH / 2);
      ges.forEach((v, i) => right((v > 0 ? "+" : "") + euro(v).replace(" €", ""), i, y + rowH / 2, valColor(v), `700 14px ${numF}`));
      y += rowH;
    }
    if (tr.length) {
      y += 14;
      x.fillStyle = C.ink; x.font = `700 14px ${body}`; x.fillText((s.abgerechnet || []).length ? "Wer zahlt wem? (noch offen, ohne Vorab-Zahlungen)" : "Wer zahlt wem?", pad, y + 10);
      y += 24;
      x.font = `400 13px ${body}`;
      for (const [a, b, v] of tr) { x.fillStyle = C.ink; x.fillText(`${nm[a]} zahlt an ${nm[b]}: ${euro(v)}`, pad, y + 8); y += 24; }
    }
    return cv;
  }
  async function shareImage(s) {
    const name = `kreuzdame-${(s.name || "abend").toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "abend"}.png`;
    let cv;
    try { cv = blockCanvas(s); } catch (e) { toast("Das Bild ließ sich nicht erstellen."); return; }
    const fs = plugin("Filesystem"), sh = plugin("Share");
    try {
      if (isNative && fs && sh) {
        const data = cv.toDataURL("image/png").split(",")[1];
        const w = await fs.writeFile({ path: name, data, directory: "CACHE" });
        await sh.share({ title: s.name, files: [w.uri], dialogTitle: "Spielblock teilen" });
        return;
      }
      const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: s.name }); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast("Bild wird heruntergeladen");
    } catch (e) {
      if (e && (e.name === "AbortError" || /cancel/i.test(String(e.message)))) return;
      toast("Teilen ging nicht.");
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
    s.passiv = (s.passiv || []).map((c) => (shifted.includes(c.id) ? Object.assign({}, c, { beforeGame: c.beforeGame + 1 }) : c));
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

  /** Ewige Tabelle für eine Spielart ("doppelkopf" oder "skat"). Bei Skat zählen als "Soli" die Alleinspiele. */
  function allTime(game) {
    const m = {};
    for (const s of Object.values(DATA.sessions)) {
      if (s.demo || gameOf(s) !== game) continue;
      const rp = replayOf(s);
      const bal = moneyOf(rp);
      s.playerIds.forEach((id, i) => {
        const e = (m[id] = m[id] || { id, name: playerName(s, i), pts: 0, cents: 0, abende: 0, games: 0, won: 0, solos: 0, solosWon: 0, best: null, top: 0 });
        e.pts += rp.totals[i];
        e.cents += bal[i];
        e.abende++;
        if (s.games.length && (e.best == null || bal[i] > e.best)) e.best = bal[i];
      });
      s.games.forEach((g, gi) => {
        const r = rp.results[gi];
        for (const p of g.active || []) {
          const e = m[s.playerIds[p]];
          if (!e) continue;
          const st = gameStat(g, r, p);
          if (st.counts) e.games++;
          if (st.won) e.won++;
          if (st.solo) { e.solos++; if (st.soloWon) e.solosWon++; }
          // Höchstes gewonnenes Spiel als Alleinspieler bzw. Solist (Spielwert mit allen Faktoren)
          if (st.soloWon && Math.abs(r.value || 0) > e.top) e.top = Math.abs(r.value || 0);
        }
      });
    }
    return Object.values(m).sort((a, b) => b.cents - a.cents || b.pts - a.pts);
  }

  /**
   * Ein Spiel aus Sicht eines Spielers: zählt es, gewonnen, Solo bzw. Alleinspiel?
   * Skat: Gegenspieler gewinnen, wenn der Alleinspieler verliert. Ramsch und Eingepasst zählen nicht.
   */
  function gameStat(g, r, p) {
    if (!r) return { counts: false };
    if (g.kind === "direkt" || g.kind === "schnell") return { counts: true, won: (r.scores[p] || 0) > 0 };
    if (r.kind === "spiel") {
      const solo = p === g.declarer;
      return { counts: true, won: solo ? r.won : !r.won, solo, soloWon: solo && r.won };
    }
    if (r.kind === "ramsch" || r.kind === "eingepasst") return { counts: false };
    if (g.kind === "solo") return { counts: true, won: p === g.soloist ? g.soloWon : !g.soloWon, solo: p === g.soloist, soloWon: p === g.soloist && g.soloWon };
    return { counts: true, won: (g.winners || []).includes(p) };
  }

  /** Kleine Bestenliste (Startseite). */
  function leaderCards(top) {
    return `<div class="leader">` + top.map((p, i) => `<div class="lcard tint" style="${pc(Math.max(0, playerColor(p.id)))}"><span class="rank">${i + 1}.</span><span class="nm">${avatar(p.id, "sm")}${esc(p.name)}</span><span class="pt ${cls(p.cents)}">${euro(p.cents)}</span><span class="small muted">${p.abende} ${plural(p.abende, "Abend", "Abende")} · ${p.games ? Math.round((p.won / p.games) * 100) : 0} % gewonnen</span></div>`).join("") + `</div>`;
  }

  let showAllSessions = false;
  function viewStart() {
    const ss = sortedSessions();
    const open = ss.find((s) => !s.closed && !s.demo);
    const top = allTime("doppelkopf").slice(0, 6), topSkat = allTime("skat").slice(0, 6);
    let h = `<section class="hero"><div class="wrap">
      <div><h1>Auf geht’s zur nächsten <em>DOKO-Runde</em></h1>
      <p class="lead">Gewinner antippen, Tacken eintragen, fertig. Bock, Geber und Abrechnung zählt Kreuzdame mit.</p>
      <div class="ctas">${open ? `<a class="btn gold" href="#abend-${esc(open.id)}">Weiterspielen: ${esc(open.name)}</a><a class="btn ghost-light" href="#neu">Neuer Abend</a>` : `<a class="btn gold" href="#neu">Neuen Spielabend starten</a>`}<button class="btn ghost-light" data-act="neu-schnell">Schnelles Spiel</button></div></div>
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
        const rp = replayOf(s);
        const nm = names(s);
        let lead = null;
        rp.totals.forEach((v, i) => { if (!lead || v > lead[0]) lead = [v, i]; });
        return `<a class="srow" href="#abend-${esc(s.id)}"><div class="date"><b>${d.getDate()}</b><span>${MON[d.getMonth()]}</span></div>
        <div style="min-width:0"><div class="row" style="gap:6px"><b>${esc(s.name)}</b>${isSkat(s) ? `<span class="pill skat">Skat</span>` : isSchnell(s) ? `<span class="pill skat">Schnell</span>` : ""}${s.demo ? `<span class="pill demo">Beispiel</span>` : ""}${!s.closed && !s.demo ? `<span class="pill live">läuft</span>` : ""}${rp.next.level && !s.closed ? `<span class="pill bock">${DK.BOCK_NAMES[rp.next.level]}</span>` : ""}</div>
        <div class="who">${s.games.length} ${plural(s.games.length, "Spiel", "Spiele")} · ${nm.map(esc).join(", ")}</div></div>
        <div class="num small ${cls(lead ? lead[0] : 0)}">${lead && s.games.length ? esc(nm[lead[1]]) + " " + fmtPt(s, lead[0]) : ""}</div></a>`;
      }).join("") + `</div>`;
      if (ss.length > 15 && !showAllSessions) h += `<button class="btn small" style="align-self:flex-start" data-act="show-all">Alle ${ss.length} Abende anzeigen</button>`;
    }
    h += `</section>`;
    if (top.length) h += `<section><div class="sec-head"><h2>Ewige Tabelle${topSkat.length ? " Doppelkopf" : ""}</h2><a class="linkbtn" href="#statistik">Alle Zahlen</a></div>${leaderCards(top)}</section>`;
    if (topSkat.length) h += `<section><div class="sec-head"><h2>Ewige Tabelle Skat</h2>${top.length ? "" : `<a class="linkbtn" href="#statistik">Alle Zahlen</a>`}</div>${leaderCards(topSkat)}</section>`;
    h += `<section><h2>Eure Regeln</h2><div class="panel" style="display:flex;flex-direction:column;gap:10px"><p class="muted"><b>Doppelkopf:</b> ${esc(rulesSummary(DATA.defaults))}</p><p class="muted"><b>Skat:</b> ${esc(skatRulesSummary(DATA.skatDefaults))}</p><div><a class="btn small" href="#einstellungen">Regeln anpassen</a></div></div></section>`;
    h += `<section><a class="teaser" href="#hilfe"><span class="suit" aria-hidden="true">♠</span><div><h3>Regeln nachlesen</h3><p class="muted small">Doppelkopf und Skat kurz erklärt, mit Spielwert-Tabelle und Anleitung zur App.</p></div></a></section></main>`;
    return h;
  }

  /** Kurzer Satz zum Höchstbetrag, z. B. „Höchstbetrag 5,00 € pro Spiel (Solist bis 15,00 €)“. */
  /** Gekürzter Spielwert pro Spieler, wenn das Limit pro Spiel gegriffen hat (sonst null). */
  function cappedValue(r) {
    if (!r || r.direkt || !r.capFactor || !(r.capped && r.capped.length)) return null;
    return Math.round(Math.abs(Number(r.value) || 0) * r.capFactor * 100) / 100;
  }
  function limitText(S) {
    if (!S.limitEuro) return "kein Höchstbetrag";
    const L = Math.round(S.limitEuro * 100);
    if ("centProPunkt" in S) return S.limitModus === "spiel" ? `Höchstbetrag ${euro(L)} pro Spiel je Gegenspieler` : `Höchstbetrag ${euro(L)} pro Abend`;
    return S.limitModus === "spiel" ? `Höchstbetrag ${euro(L)} pro Spiel (${S.aussetzerImSolo ? "Solist je Gegenspieler" : "Solist bis " + euro(L * 3)})` : `Höchstbetrag ${euro(L)} pro Abend`;
  }

  /** Namen der Regeln, die sich zwischen zwei Regelsätzen unterscheiden. */
  const RULE_NAMES = {
    tackenCent: "Cent pro Tacken", limitEuro: "Höchstbetrag", limitModus: "Höchstbetrag", schreibweise: "Schreibweise",
    soloFaktor: "Wert eines Solos", pflichtansage: "Pflichtansage", aussetzerImSolo: "Aussetzer im Solo", subErlaubt: "Sub/In", inErlaubt: "Sub/In",
    schwarzWertung: "Schwarz", schwarzBock: "Schwarz", kontraAlten: "Gegen die Alten", faktoren: "Faktoren", zusatz: "Zusatztacken",
    // Skat
    centProPunkt: "Cent pro Punkt", zahlweise: "Abrechnung", abrechnung: "Abrechnung", aussetzerZahlen: "Abrechnung",
    seegerFabian: "Seeger-Fabian", sfGewonnen: "Seeger-Fabian", sfVerloren: "Seeger-Fabian", sfGegner3: "Seeger-Fabian", sfGegner4: "Seeger-Fabian",
    verlorenFaktor: "Verloren", handVerlorenEinfach: "Verloren", grandWert: "Grand", ueberreizt: "Überreizt", kontraRe: "Kontra/Re",
    ramsch: "Ramsch", ramschWertung: "Ramsch", ramschFest: "Ramsch", jungfrau: "Ramsch", schieben: "Ramsch", durchmarschWert: "Ramsch",
  };
  function ruleDiffs(a, b) {
    const out = [];
    for (const k of Object.keys(b)) {
      if (k === "notiz" || k === "wachHalten") continue;
      // Skat: tackenCent ist nur ein abgeleiteter Name für die Anzeige
      if ("centProPunkt" in b && k === "tackenCent") continue;
      if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
      const n = RULE_NAMES[k] || (k.startsWith("bock") ? "Bock" : k.startsWith("pflicht") ? "Pflichtsolo" : "Tisch");
      if (!out.includes(n)) out.push(n);
    }
    return out;
  }
  /** Übernimmt die abweichenden Standardregeln in einen Abend (Notiz und Bildschirm-Einstellung bleiben). */
  function defaultsToSession(s) {
    const K = kernel(s), D = isSkat(s) ? DATA.skatDefaults : DATA.defaults;
    const S = K.normalizeSettings(s.settings);
    for (const k of Object.keys(D)) if (k !== "notiz" && k !== "wachHalten") S[k] = JSON.parse(JSON.stringify(D[k]));
    s.settings = S;
    s.updated = Date.now();
    save({ snapshot: true });
  }

  function rulesSummary(S) {
    const p = [];
    p.push(S.tackenCent ? `${fmtN(S.tackenCent)} Cent pro Tacken` : "ohne Geld");
    if (S.tackenCent) p.push(limitText(S));
    if (S.pflichtansage === false) p.push("ohne Pflichtansage");
    p.push("Verdoppeln bis " + DK.dopplungsStufen(S).slice(-1)[0] + " (×" + Math.pow(2, DK.dopplungsStufen(S).length) + ")");
    const f = S.faktoren.filter((x) => x.on).map((x) => `${x.name} ×${fmtN(Number(x.mult))}`);
    if (f.length) p.push(f.join(", "));
    p.push(S.bock ? `Bock bis ${DK.BOCK_NAMES[S.bockMax]}` : "ohne Bock");
    p.push(soloText(S));
    if (S.schreibweise === "nurGewinner") p.push("nur Gewinner schreiben");
    if (S.pflichtsolo) p.push(`${S.pflichtAnzahl} Pflichtsolo`);
    p.push(S.aussetzen === "geber" ? "Geber setzt aus" : "Aussetzer von Hand");
    return p.join(" · ");
  }
  function soloText(S) {
    const f = Number(S.soloFaktor) || 1;
    return f === 1 ? "Solist ×3" : f === 2 ? "Solo zählt doppelt" : `Solo ×${fmtN(f)}`;
  }
  function schnellRulesSummary(S) {
    S = QS.normalizeSettings(S);
    const p = [];
    p.push(S.einheit === "euro" ? "Beträge in Euro" : S.centProPunkt ? `Punkte, ${fmtN(S.centProPunkt)} Cent pro Punkt` : "Punkte ohne Geld");
    p.push(S.bock ? `Bock ×${fmtN(S.bockMult)} bis ${QS.BOCK_NAMES[S.bockMax]}, Bockrunde ${S.bockLaenge ? S.bockLaenge + " Spiele" : "so lang wie Spieler"}` : "ohne Bock");
    p.push("abgerechnet gegen den Durchschnitt");
    return p.join(" · ");
  }
  function skatRulesSummary(S) {
    const p = [];
    p.push(S.centProPunkt ? `${fmtN(S.centProPunkt)} Cent pro Punkt` : "ohne Geld");
    p.push(S.zahlweise === "kasse" ? "Alleinspieler kassiert von jedem" : S.seegerFabian ? "Liste nach Seeger-Fabian" : "Liste");
    p.push(S.verlorenFaktor === 2 ? "verloren doppelt" : "verloren einfach");
    if (S.kontraRe) p.push("Kontra und Re");
    p.push(S.ramsch ? "mit Ramsch" : "ohne Ramsch");
    p.push(!S.bock ? "ohne Bock" : S.bockArt === "ramsch" ? "Ramschrunden" : S.bockArt === "beides" ? `Ramschrunden ×${fmtN(S.bockMult)}` : `Bock bis ${DK.BOCK_NAMES[S.bockMax]}`);
    if (S.centProPunkt && S.limitEuro) p.push(limitText(S));
    return p.join(" · ");
  }

  /* ---------- Regelvorlagen ---------- */
  const HAUS_NAME = { doppelkopf: "Unsere Hausregeln", skat: "Grundeinstellung" };
  const MAX_VORLAGEN = 30;
  /** Alle Vorlagen einer Spielart: zuerst die fest eingebaute zum Zurücksetzen, dann die eigenen. */
  function vorlagenFor(game) {
    const K = game === "skat" ? SK : DK;
    return [{ id: "haus", name: HAUS_NAME[game], game, fest: true, settings: K.defaultSettings() }].concat(DATA.vorlagen.filter((v) => v.game === game));
  }
  const findVorlage = (game, id) => vorlagenFor(game).find((v) => v.id === id) || null;
  /** Gleiche Regeln? Notiz und Bildschirm-Einstellung zählen nicht. */
  const sameRules = (K, a, b) => !ruleDiffs(K.normalizeSettings(a), K.normalizeSettings(b)).length;
  /** Regeln aus einer Vorlage. Notiz und Bildschirm-Einstellung kommen aus keep, wenn angegeben. */
  function vorlageSettings(v, keep) {
    const S = JSON.parse(JSON.stringify(v.settings));
    if (keep) { S.wachHalten = keep.wachHalten; S.notiz = keep.notiz; }
    return (v.game === "skat" ? SK : DK).normalizeSettings(S);
  }
  function vorlageForm(scope) {
    return `<form class="addform" data-form="vorlage" data-scope="${scope}"><input class="input" name="vname" placeholder="Name der Vorlage" maxlength="40" autocomplete="off" enterkeyhint="done" aria-label="Name der neuen Vorlage"><button class="btn" type="submit">Als Vorlage speichern</button></form>`;
  }
  function vorlagenSection(game) {
    const K = game === "skat" ? SK : DK, D = game === "skat" ? DATA.skatDefaults : DATA.defaults;
    const rows = vorlagenFor(game).map((v) => {
      const aktiv = sameRules(K, v.settings, D), ak = "vl-del-" + v.id;
      return `<div class="lrow vrow">${v.fest ? `<span><b>${esc(v.name)}</b><span class="hint">Fest eingebaut, zum Zurücksetzen</span></span>` : `<input class="input" aria-label="Name der Vorlage ${esc(v.name)}" data-vorlage="${esc(v.id)}" value="${esc(v.name)}" maxlength="40">`}
        ${aktiv ? `<span class="badge">Standard</span>` : `<button class="btn small" data-act="vl-default" data-id="${esc(v.id)}" data-game="${game}">Laden</button>`}
        ${v.fest ? `<span></span>` : `<button class="btn small ${armed === ak ? "armed" : ""}" data-act="vl-del" data-arm="${ak}" data-id="${esc(v.id)}" aria-label="${esc(v.name)} löschen">${armed === ak ? "Löschen?" : "✕"}</button>`}</div>`;
    }).join("");
    return `<section class="sgroup"><header><h3>Regelvorlagen</h3><p class="small muted">Speichere eure Regeln unter einem Namen, z. B. „Stammtisch“ oder „Familie“. Beim neuen Abend wählst du, mit welcher Vorlage ihr spielt. „Laden“ macht eine Vorlage zu deinem Standard. Gleicher Name überschreibt die Vorlage.</p></header>
      <div class="srule wide"><div class="listed">${rows}</div></div>
      <div class="srule wide">${vorlageForm(game === "skat" ? "skat" : "default")}</div></section>`;
  }
  /** Speichert Regeln als Vorlage. Gibt es den Namen schon, wird die Vorlage aktualisiert. */
  function saveVorlage(game, settings, name) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name) { toast("Gib der Vorlage einen Namen."); return false; }
    if (name.toLowerCase() === HAUS_NAME[game].toLowerCase()) { toast(`„${HAUS_NAME[game]}“ ist fest eingebaut. Nimm einen anderen Namen.`); return false; }
    const K = game === "skat" ? SK : DK, S = K.normalizeSettings(JSON.parse(JSON.stringify(settings)));
    const ex = DATA.vorlagen.find((v) => v.game === game && v.name.toLowerCase() === name.toLowerCase());
    if (ex) {
      const old = ex.settings;
      ex.settings = S; ex.ts = Date.now();
      save(); render();
      toast(`Vorlage „${ex.name}“ aktualisiert`, { label: "Rückgängig", run: () => { ex.settings = old; save(); render(); } });
      return true;
    }
    if (DATA.vorlagen.filter((v) => v.game === game).length >= MAX_VORLAGEN) { toast(`Mehr als ${MAX_VORLAGEN} Vorlagen gehen nicht. Lösch zuerst eine.`); return false; }
    const v = { id: DK.uid(), name, game, ts: Date.now(), settings: S };
    DATA.vorlagen.push(v);
    save(); render();
    toast(`Vorlage „${name}“ gespeichert`);
    return true;
  }

  /* ---------- Neuer Abend ---------- */
  let neu = null;
  function initNeu(game) {
    const last = sortedSessions().find((s) => !s.demo);
    const QD = QS.normalizeSettings(DATA.schnellDefaults);
    neu = {
      game: game || (isSkat(last) ? "skat" : "doppelkopf"),
      einheit: QD.einheit,
      cent: fmtN(QD.centProPunkt),
      name: (game === "schnell" ? "Schnelles Spiel " : "Spielabend ") + new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long" }),
      players: last ? names(last) : [],
      startDealer: 0,
      newName: "",
      startUnit: "tacken",
      startVals: {}, // nach Name, weil sich die Reihenfolge noch ändern kann
      vorlage: "", // leer = Standardregeln, sonst id einer Regelvorlage
    };
  }
  /** Wie viele Spieler gehen bei dieser Spielart? */
  const neuRange = () => (neu.game === "skat" ? [SK.MIN_SPIELER, SK.MAX_SPIELER] : neu.game === "schnell" ? [QS.MIN_SPIELER, QS.MAX_SPIELER] : [4, 6]);
  function viewNeu() {
    if (!neu) initNeu();
    const n = neu.players.length, [lo, hi] = neuRange(), skat = neu.game === "skat", schnell = neu.game === "schnell";
    const known = DATA.players.filter((p) => !p.hidden && !neu.players.some((x) => x.toLowerCase() === p.name.toLowerCase()));
    let h = `<main class="wrap">${kaufNeuBanner()}<section><h2>${schnell ? "Schnelles Spiel" : "Neuer Spielabend"}</h2>
      <div class="seg big" role="group" aria-label="Was wird gespielt?"><button data-act="neu-game" data-v="doppelkopf" aria-pressed="${neu.game === "doppelkopf"}">Doppelkopf</button><button data-act="neu-game" data-v="skat" aria-pressed="${skat}">Skat</button><button data-act="neu-game" data-v="schnell" aria-pressed="${schnell}">Schnell</button></div>
      ${schnell ? `<p class="small muted">Namen eintragen, pro Spiel nur die Beträge eingeben, die App zählt zusammen. Ohne Regeln, Geber und Spielwert, für jedes Spiel.</p>` : ""}
      <div class="field"><label class="label" for="neu-name">Name</label><input class="input" id="neu-name" data-neu="name" value="${esc(neu.name)}" maxlength="60"></div></section>
      <section><div class="sec-head"><h3>Wer spielt mit?</h3><span class="small muted">${n} von ${lo} bis ${hi}${schnell ? "" : " · in Sitzreihenfolge"}</span></div>${skat && n > 3 ? `<p class="small muted">Am Tisch spielen immer drei: die drei links vom Geber. Der Geber und alle weiteren setzen aus.</p>` : ""}`;
    if (n) {
      const cols = neuColors();
      h += `<div class="seats">` + neu.players.map((p, i) => `<div class="seat tint" style="${pc(cols[i])}"><span class="n">${i + 1}</span><b>${esc(p)}</b>
        ${schnell ? "" : `<button class="iconbtn" data-act="neu-dealer" data-i="${i}" aria-pressed="${neu.startDealer === i}" aria-label="${esc(p)} gibt zuerst">G</button>`}
        <button class="iconbtn" data-act="neu-up" data-i="${i}" aria-label="${esc(p)} nach oben" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="iconbtn" data-act="neu-del" data-i="${i}" aria-label="${esc(p)} entfernen">✕</button></div>`).join("") +
        `</div>${schnell ? "" : `<p class="small muted">„G“ markiert, wer das erste Spiel gibt. Die Reihenfolge ist die Sitzordnung im Uhrzeigersinn.</p>`}`;
    }
    h += `<form class="addform" data-form="addplayer"><input class="input" id="neu-new" placeholder="Name eintippen" maxlength="24" value="${esc(neu.newName)}" data-neu="newName" autocomplete="off" enterkeyhint="done"><button class="btn" type="submit" ${n >= hi ? "disabled" : ""}>Hinzufügen</button></form>`;
    if (known.length && n < hi) h += `<div class="chips">` + known.map((p) => `<button class="chip pick" data-act="neu-add" data-name="${esc(p.name)}">${avatar(p.id, "sm", false) || `<span class="plus" aria-hidden="true">+</span>`}${esc(p.name)}</button>`).join("") + `</div>`;
    if (n && !schnell) {
      const vals = neu.players.map((p) => neu.startVals[p.toLowerCase()] ?? "");
      const has = vals.some((v) => parseNum(v) !== 0);
      h += `<details ${has || neu.startOpen ? "open" : ""}><summary>Startwerte von vorherigen Abenden (optional)</summary><div class="field" style="margin-top:10px"><p class="small muted">Für einen Abend, der weitergeht: Trag den bisherigen Stand pro Spieler ein. Er zählt im Gesamtstand und in der Abrechnung mit.</p>${startInputs("neu", neu.startUnit, neu.players, vals, skat ? "Punkte" : "Tacken")}</div></details>`;
    }
    if (schnell) {
      h += `</section><section><h3>Was tragt ihr ein?</h3><div class="seg" role="group" aria-label="Einheit"><button data-act="neu-einheit" data-v="punkte" aria-pressed="${neu.einheit !== "euro"}">Punkte</button><button data-act="neu-einheit" data-v="euro" aria-pressed="${neu.einheit === "euro"}">Euro-Beträge</button></div>
        ${neu.einheit === "euro" ? `<p class="small muted">Ihr tragt pro Spiel direkt Euro ein, z. B. 0,50. Die Einheit lässt sich später nicht mehr ändern.</p>` : `<div class="srule"><div class="txt"><label for="neu-cent">Cent pro Punkt</label><div class="hint">0 heißt ohne Geld.</div></div><input class="input numin" style="width:96px" id="neu-cent" data-neu="cent" inputmode="decimal" autocomplete="off" value="${esc(neu.cent)}"></div><p class="small muted">Die Einheit lässt sich später nicht mehr ändern, der Cent-Wert schon.</p>`}`;
    }
    const vl = schnell ? null : findVorlage(neu.game, neu.vorlage), NS = schnell ? null : neuSettings();
    const vsel = schnell ? "" : `<div class="field"><label class="label" for="neu-vorlage">Regeln für diesen Abend</label><select class="input" id="neu-vorlage" data-neu="vorlage"><option value="" ${vl ? "" : "selected"}>Meine Standardregeln</option>${vorlagenFor(neu.game).map((v) => `<option value="${esc(v.id)}" ${vl && vl.id === v.id ? "selected" : ""}>Vorlage: ${esc(v.name)}</option>`).join("")}</select></div>`;
    h += `</section><section><h3>Regeln</h3>${vsel}<p class="small muted">${esc(schnell ? schnellRulesSummary(Object.assign({}, DATA.schnellDefaults, { einheit: neu.einheit, centProPunkt: parseNum(neu.cent) })) : skat ? skatRulesSummary(NS) : rulesSummary(NS))}</p><p class="small muted">${schnell ? "Bock stellst du später im Reiter „Regeln“ ein." : `${vl ? `Das ist die Vorlage „${esc(vl.name)}“.` : `Das sind deine Standardregeln für ${skat ? "Skat" : "Doppelkopf"}.`} Du kannst sie für diesen Abend später im Reiter „Regeln“ ändern. Vorlagen legst du in den Einstellungen an.`}</p></section>
      <section>${n < lo ? `<p class="err">Es fehlen noch ${lo - n} Spieler.</p>` : n > hi ? `<p class="err">${GAME_NAMES[neu.game]} geht mit höchstens ${hi} Spielern. Nimm ${n - hi} vom Tisch.</p>` : ""}<button class="btn primary block" data-act="neu-start" ${n < lo || n > hi ? "disabled" : ""}>${schnell ? "Spiel starten" : "Abend starten"}</button></section></main>`;
    return h;
  }
  /** Regeln für den neuen Abend: gewählte Vorlage oder Standard. */
  function neuSettings() {
    const D = neu.game === "skat" ? DATA.skatDefaults : DATA.defaults;
    const v = findVorlage(neu.game, neu.vorlage);
    return v ? vorlageSettings(v, { wachHalten: D.wachHalten, notiz: v.settings.notiz }) : JSON.parse(JSON.stringify(D));
  }
  function addPlayer(name) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 24);
    if (!name) return;
    if (neu.players.some((p) => p.toLowerCase() === name.toLowerCase())) { toast(name + " sitzt schon am Tisch"); return; }
    const hi = neuRange()[1];
    if (neu.players.length >= hi) { toast(`Mehr als ${hi} Spieler gehen bei ${GAME_NAMES[neu.game]} nicht`); return; }
    neu.players.push(name);
    neu.newName = "";
  }
  function startAbend() {
    const cols = neuColors();
    const ids = neu.players.map((n, i) => ensurePlayer(DATA, n, cols[i]).id);
    for (const p of DATA.players) if (ids.includes(p.id)) delete p.hidden; // wer wieder mitspielt, ist wieder im Pool
    const schnell = neu.game === "schnell";
    if (schnell) {
      // Die Wahl merken: das nächste schnelle Spiel startet genauso
      DATA.schnellDefaults = QS.normalizeSettings(Object.assign({}, DATA.schnellDefaults, { einheit: neu.einheit === "euro" ? "euro" : "punkte", centProPunkt: parseNum(neu.cent) }));
    }
    const s = {
      id: DK.uid(), name: neu.name.trim() || (schnell ? "Schnelles Spiel" : "Spielabend"), created: Date.now(), updated: Date.now(),
      players: neu.players.map((n) => ensurePlayer(DATA, n).name), playerIds: ids, startDealer: schnell ? 0 : neu.startDealer,
      settings: schnell ? JSON.parse(JSON.stringify(DATA.schnellDefaults)) : neuSettings(), games: [], bockExtra: [], passiv: [], abgerechnet: [], closed: false,
    };
    if (neu.game !== "doppelkopf") s.game = neu.game;
    const [lo, hi] = neuRange();
    if (s.players.length < lo || s.players.length > hi) return;
    const vals = neu.players.map((p) => parseNum(neu.startVals[p.toLowerCase()]));
    if (!schnell && vals.some((v) => v !== 0)) s.start = { unit: neu.startUnit, values: vals };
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
    const rp = replayOf(s), S = rp.S, n = s.players.length, nx = rp.next, nm = names(s);
    const schnell = isSchnell(s);
    let h = `<div class="ehead"><div class="wrap"><div class="sec-head"><h1>${esc(s.name)}</h1>${isSkat(s) ? `<span class="pill skat">Skat</span>` : schnell ? `<span class="pill skat">Schnell</span>` : ""}${s.demo ? `<span class="pill demo" style="color:var(--felt-ink)">Beispiel</span>` : ""}</div><div class="status">`;
    if (s.closed) h += `<span class="st"><b>Abgeschlossen</b> · ${fmtDate(s.created)}</span>`;
    else if (schnell) {
      h += `<span class="st">Spiel <b>${s.games.length + 1}</b></span>`;
      if (nx.level) h += `<span class="st bock">Nächstes Spiel <b>${QS.BOCK_NAMES[nx.level]} ×${fmtN(Math.pow(S.bockMult, nx.level))}</b></span>`;
    } else {
      h += `<span class="st">Runde <b>${nx.round}${S.geplanteRunden ? " von " + S.geplanteRunden : ""}</b> · Spiel <b>${nx.inRound}</b></span>`;
      if (S.showDealer) h += `<span class="st">Geber <b>${esc(nm[nx.dealer])}</b></span>`;
      if (n - nx.passiv.length > minAktiv(s)) h += `<span class="st">Setzt aus <b>${nx.sitting ? nx.sitting.map((i) => esc(nm[i])).join(", ") : "von Hand wählen"}</b></span>`;
      if (nx.passiv.length) h += `<span class="st">Aufgehört <b>${nx.passiv.map((i) => esc(nm[i])).join(", ")}</b></span>`;
      if (nx.level) h += `<span class="st bock">Nächstes Spiel <b>${DK.BOCK_NAMES[nx.level]} ×${fmtN(Math.pow(S.bockMult, nx.level))}</b></span>`;
      if (nx.ramschRunde) h += `<span class="st bock">Nächstes Spiel <b>Ramschrunde</b></span>`;
      const diff = ruleDiffs(S, kernel(s).normalizeSettings(isSkat(s) ? DATA.skatDefaults : DATA.defaults));
      if (diff.length && !s.demo) h += `<button class="st linkbtn" data-act="tab" data-tab="regeln">Eigene Regeln: <b>${esc(diff.join(", "))}</b></button>`;
    }
    h += `</div>${!s.closed ? bockBar(S, nx.queue) : ""}</div></div><div class="tabbar"><div class="wrap"><div class="tabs" role="tablist">` +
      [["stand", "Stand"], ["spiele", `Spiele (${s.games.length})`], ["abrechnung", "Abrechnung"], ["regeln", "Regeln"]]
        .map(([k, l]) => `<button role="tab" data-act="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join("") +
      `</div></div></div><main class="wrap">`;
    if (tab === "stand") h += tabStand(s, rp, nm);
    else if (tab === "spiele") h += tabSpiele(s, rp, nm);
    else if (tab === "abrechnung") h += tabAbrechnung(s, rp, nm);
    else h += schnell ? tabRegelnSchnell(s) : tabRegeln(s);
    h += `</main>`;
    if (!s.closed) h += lockOf(s) ? `<button class="btn gold fab" data-act="kauf-zeigen">Weiter mit der Vollversion</button>` : `<button class="btn primary fab" data-act="new-game">+ Spiel eintragen</button>`;
    return h;
  }

  /** Was angezeigt wird: mit oder ohne Übertrag (die Abrechnung rechnet immer mit Übertrag). */
  function shown(s, rp) {
    const hide = !!s.hideStart && rp.start.any;
    const totals = hide ? rp.totals.map((t, i) => t - rp.start.tacken[i]) : rp.totals;
    const bal = hide ? balancesOf(rp, totals, null) : moneyOf(rp);
    return { hide, totals, bal, off: hide ? rp.start.tacken : rp.totals.map(() => 0) };
  }

  /** Verlaufskurve: laufender Stand je Spieler über alle Spiele (wie auf der Liste, nur als Linie). */
  function verlauf(s, rp, nm, sh) {
    const n = nm.length, cols = sessionColors(s), off = sh.off;
    const pts = [nm.map((_, i) => (rp.start.tacken[i] || 0) - off[i])].concat(rp.results.map((r) => r.cum.map((v, i) => v - off[i])));
    let lo = 0, hi = 0;
    for (const row of pts) for (const v of row) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi === lo) hi = lo + 1;
    const W = 320, H = 150, P = 6, X = (k) => P + (k * (W - 2 * P)) / (pts.length - 1), Y = (v) => P + ((hi - v) * (H - 2 * P)) / (hi - lo);
    const lines = nm.map((_, i) => `<polyline fill="none" stroke="var(--pi${cols[i]})" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts.map((row, k) => `${X(k).toFixed(1)},${Y(row[i]).toFixed(1)}`).join(" ")}"/>`).join("");
    const zero = `<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>`;
    const legend = nm.map((p, i) => `<span class="lg"><i style="background:var(--pi${cols[i]})"></i>${esc(p)}</span>`).join("");
    return `<section><details class="verlauf" open><summary><h3 style="display:inline">Verlauf</h3></summary>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Verlauf des Stands über ${rp.results.length} Spiele">${zero}${lines}</svg>
      <div class="legend small">${legend}</div><p class="small muted">${esc(unitOf(s))} nach jedem Spiel${sh.hide ? ", ohne Übertrag" : rp.start.any ? ", mit Übertrag" : ""}. Oben ${fmtN(hi)}, unten ${fmtN(lo)}.</p></details></section>`;
  }
  function tabStand(s, rp, nm) {
    const S = rp.S, nx = rp.next;
    const sh = shown(s, rp), bal = sh.bal, tot = sh.totals;
    const order = nm.map((_, i) => i).sort((a, b) => tot[b] - tot[a]);
    const cols = sessionColors(s);
    const leader = s.games.length && tot[order[0]] > 0 && tot[order[0]] > tot[order[1]] ? order[0] : -1;
    const schnell = isSchnell(s), euroMode = isEuroSchnell(s), F = (v) => fmtPt(s, v), locked = !!lockOf(s);
    let h = kaufAbendBanner(s);
    if (!s.closed && nx.lastRound) h += `<div class="banner"><span><b>Letzte Runde!</b> Noch ${nx.gamesLeftInRound} ${plural(nx.gamesLeftInRound, "Spiel", "Spiele")}, dann ist die geplante Rundenzahl erreicht.</span></div>`;
    if (!s.closed && nx.plannedDone) h += `<div class="banner"><span><b>Geplante Runden geschafft.</b> Zeit für die Abrechnung.</span><button class="btn small" data-act="close">Abend beenden</button></div>`;
    h += `<section><div class="board">` + order.map((i) => {
      const gone = !s.closed && (nx.passiv || []).includes(i), out = gone || (!s.closed && nx.sitting && nx.sitting.includes(i));
      return `<div class="pcard tint ${out ? "out" : ""} ${i === leader ? "lead" : ""}" style="${pc(cols[i])}"><span class="nm">${avatar(s.playerIds[i], "sm")}<span>${esc(nm[i])}</span>${i === leader ? `<span class="crown" title="Führt">♣</span>` : ""}${!s.closed && S.showDealer && nx.dealer === i ? `<span class="badge geber">Geber</span>` : ""}${gone ? `<span class="badge">hat aufgehört</span>` : out && nx.dealer !== i ? `<span class="badge">setzt aus</span>` : ""}</span>
        <span class="pt ${cls(tot[i])}">${F(tot[i])}${euroMode ? " €" : ""}</span>${S.tackenCent && !euroMode ? `<span class="eur">${euro(bal[i])}</span>` : ""}</div>`;
    }).join("") + `</div>${S.tackenCent && s.games.length && !schnell ? `<p class="small muted">Euro: Abend gesamt${S.limitEuro ? ` · ${esc(limitText(S))}` : ""}.</p>` : ""}${schnell && s.games.length && QS.summe({ active: tot.map((_, i) => i), werte: tot }) !== 0 ? `<p class="small muted">Die Summe ist nicht 0. Abgerechnet wird gegen den Durchschnitt${S.tackenCent && !euroMode ? " (Euro-Beträge oben)" : ""}.</p>` : ""}${sh.hide ? `<p class="small muted">Nur dieser Abend. Der Übertrag ist ausgeblendet, zählt in der Abrechnung aber mit.</p>` : ""}</section>`;
    if (s.games.length >= 2) h += verlauf(s, rp, nm, sh);
    if (!s.games.length) {
      h += `<div class="empty"><h3>Das erste Spiel wartet</h3><p class="muted">${schnell ? "Tippe auf „Spiel eintragen“ und trag für jeden den Betrag ein, mit ± für Minus. Die App zählt zusammen." : isSkat(s) ? "Tippe auf „Spiel eintragen“, wähle Alleinspieler, Spiel und Ergebnis. Den Spielwert rechnet die App." : "Tippe auf „Spiel eintragen“, wähle die Gewinner und trage die Tacken ein. Den Rest rechnet die App."}</p></div>`;
    } else {
      const gi = s.games.length - 1, g = s.games[gi], r = rp.results[gi];
      h += `<section><div class="sec-head"><h3>Letztes Spiel</h3>${locked ? "" : `<button class="linkbtn" data-act="edit-game" data-i="${gi}">Ändern</button>`}</div>
        <div class="panel" style="display:flex;flex-direction:column;gap:6px"><div><b>${esc(gameTitle(g, nm, r, gi))}</b>${g.kind === "direkt" || g.kind === "eingepasst" || g.kind === "schnell" ? (r.mult !== 1 ? ` · <span class="num">${esc(QS.BOCK_NAMES[r.level] || "Bock")} ×${fmtN(r.mult)}</span>` : "") : ` · <span class="num">${fmtN(r.base)} ${r.kind === "ramsch" ? "Augen" : unitOf(s)}${r.mult !== 1 ? " × " + fmtN(r.mult) : ""}${cappedValue(r) != null ? `, gekürzt auf ${fmtN(cappedValue(r))} (${euro(Math.round(S.limitEuro * 100))})` : ""}</span>`}</div>
        <div class="small muted">${Object.keys(r.scores).map(Number).sort((a, b) => a - b).map((p) => `${esc(nm[p])} <span class="num ${cls(r.scores[p])}">${F(r.scores[p] || 0)}</span>`).join(" · ")}</div>
        ${r.capped && r.capped.length ? `<div class="small" style="color:var(--gold);font-weight:600">${capText(r, S, nm)}</div>` : ""}
        ${r.triggers.length ? `<div class="small" style="color:var(--gold);font-weight:700">Bockrunde: ${esc(r.triggers.join(", "))}</div>` : ""}</div></section>`;
    }
    if (!schnell) {
      const st = rp.start;
      if (startEdit) {
        h += `<section class="panel" style="gap:12px"><h3>Startwerte von vorherigen Abenden</h3><p class="small muted">Der bisherige Stand pro Spieler. Er zählt im Gesamtstand und in der Abrechnung mit.</p>${startInputs("abend", startEdit.unit, nm, startEdit.vals, unitOf(s))}
          <div class="row"><button class="btn" data-act="start-cancel">Abbrechen</button><button class="btn primary" data-act="start-save">Speichern</button></div></section>`;
      } else if (st.any) {
        h += `<section><div class="sec-head"><h3>Übertrag von vorherigen Abenden</h3><span class="row" style="gap:12px"><button class="linkbtn" data-act="start-toggle">${s.hideStart ? "Einblenden" : "Ausblenden"}</button><button class="linkbtn" data-act="start-edit">Ändern</button></span></div><p class="small muted">${nm.map((p, i) => `${esc(p)} ${fmtVal(st.values[i], st.unit)}`).join(" · ")}</p></section>`;
      } else if (!s.closed && !locked) {
        h += `<section><button class="btn small" style="align-self:flex-start" data-act="start-edit">Startwerte von vorherigen Abenden eintragen</button></section>`;
      }
    }
    if (S.pflichtsolo) {
      const po = DK.pflichtOffen(s);
      h += `<section><h3>Pflichtsoli</h3><div class="chips">${nm.map((p, i) => `<span class="chip static">${esc(p)} <span class="num ${po[i] ? "neg" : "pos"}">${po[i] ? po[i] + " offen" : "erledigt"}</span></span>`).join("")}</div></section>`;
    }
    if (S.bock && !s.closed && !locked) {
      const q = nx.queue;
      h += `<section><div class="sec-head"><h3>Bock</h3><div class="row" style="justify-content:flex-end">${q.some((x) => x > 0) ? `<button class="btn small" data-act="bock-del">Bockrunde streichen</button>` : ""}<button class="btn small" data-act="bock-add">Bockrunde von Hand</button></div></div>
        <p class="small muted">${q.some((x) => x > 0) ? `Kommende Spiele: ${q.map((x) => (!x ? "×1" : S.bockArt === "ramsch" ? "Ramsch" : S.bockArt === "beides" ? "Ramsch ×" + fmtN(Math.pow(S.bockMult, x)) : "×" + fmtN(Math.pow(S.bockMult, x)))).join(" · ")}` : "Gerade keine Bockrunde offen."}</p>
        ${s.bockExtra.length ? `<button class="linkbtn small" style="align-self:flex-start" data-act="bock-undo">${s.bockExtra[s.bockExtra.length - 1].minus ? "Gestrichene Bockrunde zurückholen" : "Letzte Bockrunde von Hand zurücknehmen"}</button>` : ""}</section>`;
    }
    const wort = schnell ? "Spiel" : "Abend", probe = !s.closed && KL.istProbe(LIC, s, KAUF_AKTIV);
    h += `<section><div class="row">${s.closed ? (lockOf(s) ? "" : `<button class="btn" data-act="reopen">${wort} wieder öffnen</button>`) : `<button class="btn ${armed === "close" ? "armed" : ""}" data-act="close">${armed === "close" ? "Wirklich beenden? Danach geht es nur mit der Vollversion weiter" : wort + " beenden"}</button>`}
      <button class="btn danger ${armed === "del-session" ? "armed" : ""}" data-act="del-session">${armed === "del-session" ? "Wirklich löschen?" : wort + " löschen"}</button></div>${probe ? `<p class="small muted">Das ist dein Gratisabend. Löschen gibt ihn nicht wieder frei.</p>` : ""}</section>`;
    return h;
  }

  /** Hinweis, wenn das Limit pro Spiel gegriffen hat. */
  function capText(r, S, nm) {
    const L = euro(S.limitEuro * 100);
    if (r.direkt) return `Limit ${L} pro Spiel: ${r.capped.map((p) => esc(nm[p])).join(", ")} ${r.capped.length === 1 ? "zahlt" : "zahlen"} nur ${L}, die Gewinne sind anteilig gekürzt.`;
    if (r.kind === "spiel" || r.kind === "ramsch") return `Limit ${L} pro Spiel: Spielwert gekürzt, je Gegenspieler höchstens ${L}.`;
    return `Limit ${L} pro Spiel: gekürzt auf ${L} je Spieler${r.solo ? `, der Solist ${euro(S.limitEuro * 100 * (Object.keys(r.scores).length - 1))}` : ""}.`;
  }

  function gameTitle(g, nm, r, gi) {
    if (g.kind === "schnell") return gi != null ? `Spiel ${gi + 1}` : "Spiel";
    if (g.kind === "direkt") return `Direkt eingetragen${g.unit === "euro" ? " (in Euro)" : ""}`;
    if (g.kind === "eingepasst") return "Eingepasst";
    if (g.kind === "ramsch") return r && r.durchmarsch != null ? `Ramsch: Durchmarsch von ${nm[r.durchmarsch] || "?"}` : `Ramsch: ${nm[g.verlierer] || "?"} verliert`;
    if (g.kind === "spiel") return `${nm[g.declarer] || "?"}: ${SK.gameName(g)} ${r && r.ueberreizt ? "überreizt" : r ? (r.won ? "gewonnen" : "verloren") : ""}`.trim();
    if (g.kind === "solo") return `${g.soloArt ? soloArtName(g.soloArt) : "Solo"} ${nm[g.soloist] || "?"} ${g.soloWon ? "gewonnen" : "verloren"}${g.pflicht ? " (Pflicht)" : ""}`;
    if (!(g.winners || []).length) return "Nullspiel ohne Gewinner";
    return "Gewinner: " + (g.winners || []).map((p) => nm[p]).join(" & ") + (g.partei ? ` (${g.partei === "re" ? "Re" : "Kontra"})` : "");
  }

  /** Kurzbeschreibung einer Zeile im Spielblock: oben Art und Wert (HTML), darunter Stichworte. */
  function rowArt(s, rp, g, r, nm) {
    return isSchnell(s) ? { top: `Spiel${r.mult !== 1 ? ` <span class="mult">×${fmtN(r.mult)}</span>` : ""}`, sub: [r.level ? QS.BOCK_NAMES[r.level] : "", r.triggers.length ? "löst Bock aus" : ""] } : isSkat(s) ? skatRowText(g, r, nm) : { top: `${g.kind === "direkt" ? "Direkt" : `${g.kind === "solo" ? (g.soloArt ? esc(soloArtName(g.soloArt)) : "Solo") : r.base === 0 ? "Nullspiel" : "Normal"} <span class="num">${fmtN(r.base)}</span>`}${r.mult !== 1 ? ` <span class="mult">×${fmtN(r.mult)}</span>` : ""}${cappedValue(r) != null ? ` <span class="num">→ ${fmtN(cappedValue(r))}</span>` : ""}`, sub: [g.partei ? (g.partei === "re" ? "Re" : "Kontra") : "", g.schwarz ? "schwarz" : "", r.capped && r.capped.length ? `Limit ${euro(Math.round(rp.S.limitEuro * 100))}` : "", r.triggers.length ? "löst Bock aus" : g.kind === "solo" ? (g.soloWon ? "gewonnen" : "verloren") : ""] };
  }
  function tabSpiele(s, rp, nm) {
    const scols = sessionColors(s);
    if (!s.games.length && !rp.start.any) return `<div class="empty"><h3>Noch keine Spiele</h3><p class="muted">Hier entsteht der Spielblock: jede Zeile ein Spiel, jede Spalte ein Spieler.</p></div>`;
    const sh = shown(s, rp), lauf = DATA.view.block !== "einzel", F = (v) => fmtPt(s, v), locked = !!lockOf(s);
    let h = `<section><div class="row" style="justify-content:space-between;gap:10px"><div class="seg" role="group" aria-label="Anzeige im Spielblock" style="flex:1 1 220px"><button data-act="block-view" data-v="laufend" aria-pressed="${lauf}">Laufender Stand</button><button data-act="block-view" data-v="einzel" aria-pressed="${!lauf}">Einzelwerte</button></div>${rp.start.any ? `<label class="chk"><input type="checkbox" data-act="start-toggle" ${s.hideStart ? "" : "checked"}> Übertrag zeigen</label>` : ""}</div>
      <p class="small muted">${locked ? "Nur zum Ansehen." : `Tippe auf ein Spiel, um es zu ändern oder zu löschen.${isSchnell(s) ? "" : " Ein dicker Strich trennt die Runden."}`}</p><div class="pad scrolly stickycols"><table><thead><tr><th>#</th><th>Spiel</th>${nm.map((p, i) => `<th class="pth" style="${pc(scols[i])}">${avatar(s.playerIds[i], "xs", false)}${esc(p)}</th>`).join("")}</tr></thead><tbody>`;
    if (rp.start.any && !sh.hide) {
      h += `<tr class="roundend"><td class="num muted">–</td><td><div>Übertrag</div><div class="gtype">${rp.start.unit === "euro" ? "in Euro" : "frühere Abende"}</div></td>${rp.start.values.map((v) => `<td class="v ${cls(v)}">${fmtVal(v, rp.start.unit)}</td>`).join("")}</tr>`;
    }
    rp.results.forEach((r, i) => {
      const g = s.games[i];
      const art = rowArt(s, rp, g, r, nm);
      h += `<tr ${locked ? "" : `data-act="edit-game" data-i="${i}"`} class="${r.roundEnd ? "roundend" : ""} ${r.level ? "bl" + Math.min(r.level, 3) : ""}"><td class="num muted">${i + 1}</td><td><div>${art.top}</div><div class="gtype">${art.sub.filter(Boolean).map(esc).join(" · ")}</div></td>` +
        nm.map((_, pi) => {
          const v = r.scores[pi];
          if (!lauf) return v === undefined ? `<td class="v tie">·</td>` : `<td class="v ${cls(v)}">${F(v)}</td>`;
          const c = r.cum[pi] - sh.off[pi];
          return `<td class="v run"><b class="${cls(c)}">${F(c)}</b><small class="${v === undefined ? "muted" : cls(v)}">${v === undefined ? (r.passiv && r.passiv.includes(pi) ? "aufgehört" : "setzt aus") : F(v)}</small></td>`;
        }).join("") + `</tr>`;
    });
    h += `<tr class="sumrow"><td></td><td><b>${lauf ? "Stand" : "Summe"}</b></td>${sh.totals.map((v) => `<td class="sum ${cls(v)}">${F(v)}</td>`).join("")}</tr>`;
    if (rp.S.tackenCent && !isEuroSchnell(s)) {
      const ges = moneyOf(rp), cap = cappedOf(rp);
      h += `<tr class="gesamt"><td></td><td><b>Gesamt €</b>${sh.hide ? `<div class="gtype">inkl. Übertrag</div>` : ""}</td>${ges.map((v, i) => `<td class="sum ${cls(v)}">${v > 0 ? "+" : ""}${euro(v).replace(" €", "")}${cap.includes(i) ? `<small class="muted">Limit</small>` : ""}</td>`).join("")}</tr>`;
    }
    h += `</tbody></table></div>${s.games.length ? `<div class="row" style="margin-top:10px"><button class="btn small" data-act="share-img">Spielblock als Bild teilen</button></div>` : ""}</section>`;
    return h;
  }

  /** Zeile im Skat-Spielblock: Spiel und Wert oben, Alleinspieler und Ergebnis darunter. */
  function skatRowText(g, r, nm) {
    const mult = r.mult !== 1 ? ` <span class="mult">×${fmtN(r.mult)}</span>` : "";
    const trig = r.triggers.length ? "löst Bock aus" : "";
    if (g.kind === "direkt") return { top: "Direkt", sub: [trig] };
    if (g.kind === "eingepasst") return { top: "Eingepasst", sub: [trig] };
    const rr = r.ramschRunde ? "Ramschrunde" : "";
    const lim = r.capped && r.capped.length ? "Limit" : "";
    if (g.kind === "ramsch") return { top: `Ramsch <span class="num">${fmtN(r.base)}</span>${mult}${cappedValue(r) != null ? ` <span class="num">→ ${fmtN(cappedValue(r))}</span>` : ""}`, sub: [r.durchmarsch != null ? `Durchmarsch ${nm[r.durchmarsch]}` : `${nm[g.verlierer] || "?"} verliert`, rr, lim, trig] };
    return { top: `${esc(SK.gameName(g))} <span class="num">${fmtN(r.base)}</span>${mult}${cappedValue(r) != null ? ` <span class="num">→ ${fmtN(cappedValue(r))}</span>` : ""}`, sub: [nm[g.declarer] || "?", r.ueberreizt ? "überreizt" : r.won ? "gewonnen" : "verloren", rr, lim, trig] };
  }

  function resultText(s, rp, nm) {
    const bal = moneyOf(rp);
    const order = nm.map((_, i) => i).sort((a, b) => bal[b] - bal[a]);
    const euroMode = isEuroSchnell(s);
    let t = `${s.name} (${fmtDate(s.created)})\n` + order.map((i) => `${nm[i]}: ${euroMode ? euro(bal[i]) : `${sgn(rp.totals[i])} ${unitOf(s)}${rp.S.tackenCent ? ", " + euro(bal[i]) : ""}`}`).join("\n");
    const tr = DK.transfers(offenOf(s, rp)), vorab = [].concat(...(s.abgerechnet || []).map((x) => x.zahlungen));
    if (rp.S.tackenCent && vorab.length) t += "\n\nSchon vorab bezahlt:\n" + vorab.map(([a, b, x]) => `${nm[a]} → ${nm[b]}: ${euro(x)}`).join("\n");
    if (rp.S.tackenCent && tr.length) t += `\n\nWer zahlt wem${vorab.length ? " (noch offen)" : ""}:\n` + tr.map(([a, b, x]) => `${nm[a]} → ${nm[b]}: ${euro(x)}`).join("\n");
    return t + "\n\nGeschrieben mit Kreuzdame";
  }

  function tabAbrechnung(s, rp, nm) {
    const acols = sessionColors(s), capN = cappedOf(rp);
    const S = rp.S, bal = moneyOf(rp);
    const stat = nm.map(() => ({ g: 0, w: 0, so: 0, sw: 0 }));
    s.games.forEach((g, gi) => {
      for (const p of g.active || []) {
        const st = gameStat(g, rp.results[gi], p);
        if (st.counts) stat[p].g++;
        if (st.won) stat[p].w++;
        if (st.solo) { stat[p].so++; if (st.soloWon) stat[p].sw++; }
      }
    });
    const rk = reKontra([s]), skat = isSkat(s), schnell = isSchnell(s), euroMode = isEuroSchnell(s);
    // Gratisabend: „Wer zahlt wem“ gibt es erst, wenn der Abend beendet ist
    if (!s.closed && KL.istProbe(LIC, s, KAUF_AKTIV)) {
      return `<section><div class="empty"><h3>Abrechnung nach dem Beenden</h3><p class="muted">Beim Gratisabend zeigt die App „Wer zahlt wem“, sobald ihr ${schnell ? "das Spiel" : "den Abend"} beendet. Danach geht es nur mit der Vollversion weiter.</p><button class="btn primary" data-act="close">${schnell ? "Spiel" : "Abend"} beenden</button></div></section>`;
    }
    let h = `<section><h3>${euroMode ? "Geld" : "Punkte und Geld"}</h3><div class="pad scrolly"><table><thead><tr><th>Spieler</th><th></th>${euroMode ? "" : `<th>${unitOf(s)}</th>`}${S.tackenCent ? "<th>Betrag</th>" : ""}<th>Gewonnen</th>${schnell ? "" : `<th>${skat ? "Allein&shy;spiele" : "Soli"}</th>`}</tr></thead><tbody>`;
    nm.map((_, i) => i).sort((a, b) => bal[b] - bal[a]).forEach((i) => {
      h += `<tr><td><span class="pn" style="${pc(acols[i])}">${esc(nm[i])}</span></td><td></td>${euroMode ? "" : `<td class="v ${cls(rp.totals[i])}">${sgn(rp.totals[i])}</td>`}${S.tackenCent ? `<td class="v ${cls(bal[i])}">${euro(bal[i])}</td>` : ""}<td class="v">${stat[i].w} / ${stat[i].g}</td>${schnell ? "" : `<td class="v">${stat[i].sw} / ${stat[i].so}</td>`}</tr>`;
    });
    h += `</tbody></table></div>${rk.re + rk.kontra ? `<p class="small muted">Re gewonnen: <b>${rk.re}</b> · Kontra gewonnen: <b>${rk.kontra}</b></p>` : ""}${rp.start.any ? `<p class="small muted">Inklusive Übertrag von vorherigen Abenden (${rp.start.unit === "euro" ? "in Euro" : "in " + unitOf(s)})${s.hideStart ? ", auch wenn er im Stand ausgeblendet ist" : ""}.</p>` : ""}${schnell ? `<p class="small muted">Abgerechnet wird gegen den Durchschnitt: Ist die Summe aller Stände 0, zahlt jeder genau seinen Stand.</p>` : ""}${!skat && !schnell && S.schreibweise === "nurGewinner" ? `<p class="small muted">Es wurden nur Gewinner-Tacken geschrieben. Der Betrag rechnet gegen den Durchschnitt der Runde.</p>` : ""}${skat ? `<p class="small muted">${S.zahlweise === "kasse" ? "Der Alleinspieler hat bei jedem Spiel von jedem Gegner kassiert bzw. an jeden gezahlt." : S.abrechnung === "differenz" ? "Abrechnung wie auf der Skatliste: Jeder zahlt jedem die Differenz der Punkte." : "Abrechnung gegen den Durchschnitt der Runde."} „Gewonnen“ zählt Spiele als Alleinspieler und Gegenspieler, ohne Ramsch.</p>` : ""}</section>`;
    if (S.tackenCent) {
      const tr = DK.transfers(offenOf(s, rp)), vorab = s.abgerechnet || [];
      if (vorab.length) h += `<section><h3>Schon vorab bezahlt</h3><div class="transfers">${vorab.map((x) => x.zahlungen.map(([a, b, c]) => `<div class="tr"><b class="pn" style="${pc(acols[a])}">${esc(nm[a])}</b><span class="muted">hat bezahlt an</span><b class="pn" style="${pc(acols[b])}">${esc(nm[b])}</b><span class="amt">${euro(c)}</span></div>`).join("")).join("")}</div><p class="small muted">Beim Aufhören abgerechnet. Diese Beträge sind unten schon abgezogen.</p></section>`;
      h += `<section><h3>${vorab.length ? "Wer zahlt wem? (noch offen)" : "Wer zahlt wem?"}</h3>${tr.length ? `<div class="transfers">${tr.map(([a, b, x]) => `<div class="tr"><b class="pn" style="${pc(acols[a])}">${esc(nm[a])}</b><span class="muted">zahlt an</span><b class="pn" style="${pc(acols[b])}">${esc(nm[b])}</b><span class="amt">${euro(x)}</span></div>`).join("")}</div>` : `<p class="muted">${vorab.length ? "Alles ist bezahlt." : "Alle stehen auf null. Niemand muss zahlen."}</p>`}
        <p class="small muted">${euroMode ? "Beträge in Euro eingetragen." : `${fmtN(S.tackenCent)} Cent pro ${skat || schnell ? "Punkt" : "Tacken"}.`}${S.limitEuro ? ` Höchstbetrag ${euro(S.limitEuro * 100)} pro ${S.limitModus === "spiel" ? "Spiel" : "Abend"}.` : ""}</p>${capN.length ? `<p class="small" style="color:var(--gold);font-weight:600">Limit erreicht: ${capN.map((i) => esc(nm[i])).join(", ")} ${capN.length === 1 ? "zahlt" : "zahlen"} nur ${euro(S.limitEuro * 100)}. Die Gewinne sind anteilig gekürzt.</p>` : ""}</section>`;
    }
    if (s.closed && !s.demo && (DATA.lastExport || 0) < (s.updated || 0)) {
      h += `<div class="banner"><span><b>${schnell ? "Spiel" : "Abend"} beendet.</b> Jetzt eine Sicherung speichern? Ein Tipp, dann z. B. per WhatsApp an dich selbst schicken.</span><button class="btn small" data-act="export">Sicherung speichern</button></div>`;
    }
    h += `<section><div class="row"><button class="btn primary" data-act="share">Ergebnis teilen</button><button class="btn" data-act="share-img">Als Bild</button><button class="btn" data-act="copy">Kopieren</button></div></section>`;
    return h;
  }

  function sitzSection(s) {
    if (s.closed) return "";
    const rp = replayOf(s), nm = names(s), nG = s.games.length;
    if (!sitzEdit) {
      const o = rp.next.order;
      return `<section><div class="sec-head"><h3>Sitzordnung</h3><button class="linkbtn" data-act="sitz-edit">Ändern</button></div>
        <p class="small muted">${o.map((i, k) => `${k + 1}. ${esc(nm[i])}${i === rp.next.dealer ? " (gibt als Nächstes)" : rp.next.passiv.includes(i) ? " (hat aufgehört)" : ""}`).join(" · ")}</p></section>`;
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
    const rp = replayOf(s), { order, dealer } = sitzEdit;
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
      // Passive Spieler und Vorab-Abrechnungen zeigen auf die neue Reihenfolge
      const ni = (x) => order.indexOf(x);
      s.passiv = (s.passiv || []).map((e) => Object.assign({}, e, { p: ni(e.p) }));
      s.abgerechnet = (s.abgerechnet || []).map((x) => Object.assign({}, x, { p: ni(x.p), zahlungen: x.zahlungen.map(([f, t, c]) => [ni(f), ni(t), c]) }));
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
    const K = kernel(s), S = K.normalizeSettings(s.settings), diff = ruleDiffs(S, K.normalizeSettings(isSkat(s) ? DATA.skatDefaults : DATA.defaults));
    return sitzSection(s) + `<section><div class="panel"><b>${esc(S.tackenCent ? limitText(S) : "Ohne Geld, kein Höchstbetrag")}</b></div>
      <div class="note">Diese Regeln gelten nur für diesen Abend. Wenn du etwas änderst, rechnet die App alle bisherigen Spiele neu.${diff.length ? ` Deine Standardregeln weichen ab bei: ${esc(diff.join(", "))}.` : ""}</div>
      <div class="row"><button class="btn small ${armed === "rules-from-default" ? "armed" : ""}" data-act="rules-from-default">${armed === "rules-from-default" ? "Wirklich? Alle Spiele werden neu gerechnet" : "Meine Standardregeln übernehmen"}</button><button class="btn small" data-act="rules-to-default">Als Standard speichern</button></div>
      ${vorlagenAbend(s)}</section>` + passivSection(s) + (isSkat(s) ? skatSettingsForm(s.settings, "abend") : settingsForm(s.settings, "abend"));
  }

  /** Ältere oder Beispielabende haben die Listen für passive Spieler noch nicht. */
  function ensurePv(s) {
    if (!Array.isArray(s.passiv)) s.passiv = [];
    if (!Array.isArray(s.abgerechnet)) s.abgerechnet = [];
  }
  /** Text einer Zahlung, z. B. „Anna zahlt 1,20 € an Ben“. */
  const zahlText = (nm, z) => `${esc(nm[z[0]])} zahlt ${euro(z[2])} an ${esc(nm[z[1]])}`;
  /**
   * Wer hört auf? Bei mehr Spielern als nötig kann jemand ab dem nächsten Spiel passiv werden.
   * Passive Spieler geben nicht, setzen nicht reihum aus und lassen sich vorab abrechnen.
   */
  function passivSection(s) {
    const n = s.players.length, min = minAktiv(s);
    if (isSchnell(s) || s.closed || n <= min) return "";
    ensurePv(s);
    const rp = replayOf(s), nm = names(s), P = rp.next.passiv, nA = n - P.length;
    const money = !!rp.S.tackenCent, probe = KL.istProbe(LIC, s, KAUF_AKTIV), locked = !!lockOf(s);
    const offen = money ? offenOf(s, rp) : null, cols = sessionColors(s);
    const rows = nm.map((name, i) => {
      const pas = P.includes(i), abr = s.abgerechnet.filter((x) => x.p === i), ak = "pv-abr-" + i;
      let btn = "";
      if (!locked) btn = pas ? `<button class="btn small" data-act="pv-ein" data-p="${i}">Wieder dabei</button>` : `<button class="btn small" data-act="pv-aus" data-p="${i}" ${nA <= min ? "disabled" : ""}>Hört auf</button>`;
      const info = [];
      if (pas) info.push("hat aufgehört");
      for (const x of abr) info.push(`Vorab abgerechnet: ${x.zahlungen.length ? x.zahlungen.map((z) => zahlText(nm, z)).join(", ") : "nichts offen"}${locked ? "" : ` <button class="linkbtn small" data-act="pv-undo" data-id="${esc(x.id)}">Zurücknehmen</button>`}`);
      let act = "";
      if (pas && money && !locked) {
        const o = offen[i];
        if (o) {
          if (probe) info.push(`${abr.length ? "Noch offen" : "Stand"}: <b class="num ${cls(o)}">${euro(o)}</b>. Abrechnen geht beim Gratisabend erst nach dem Beenden.`);
          else {
            info.push(`${abr.length ? "Seit der Abrechnung noch offen" : "Stand"}: <b class="num ${cls(o)}">${euro(o)}</b>`);
            if (armed === ak) info.push(`<b>${DK.vorabZahlungen(offen, i).map((z) => zahlText(nm, z)).join(", ")}.</b> Das zieht die App am Ende von der Abrechnung ab.`);
            act = `<button class="btn small ${armed === ak ? "armed" : "primary"}" data-act="pv-abr" data-arm="${ak}" data-p="${i}">${armed === ak ? "Ja, abrechnen" : "Jetzt abrechnen"}</button>`;
          }
        } else if (!abr.length) info.push("Nichts offen.");
      }
      return `<div class="pvrow ${pas ? "out" : ""}"><span class="pn" style="${pc(cols[i])}">${esc(name)}</span><span class="row" style="gap:6px;justify-content:flex-end">${act}${btn}</span>${info.length ? `<div class="small muted pvinfo">${info.join("<br>")}</div>` : ""}</div>`;
    }).join("");
    return `<section><h3>Wer spielt noch mit?</h3><p class="small muted">Wer früher geht, bekommt „Hört auf“. Ab dem nächsten Spiel geht es ohne diese Person weiter: Sie gibt nicht mehr und wird beim Aussetzen übersprungen. Am Tisch bleiben mindestens ${min}.${money ? " „Jetzt abrechnen“ zahlt den Stand gleich aus, die App zieht das am Ende von der Abrechnung ab." : ""}</p>
      <div class="listed">${rows}</div></section>`;
  }

  /** Im Reiter „Regeln“: eine Vorlage für diesen Abend laden oder seine Regeln als Vorlage speichern. */
  function vorlagenAbend(s) {
    const game = gameOf(s), K = kernel(s), S = K.normalizeSettings(s.settings);
    const open = String(armed || "").startsWith("vl-session-");
    return `<details ${open ? "open" : ""}><summary>Regelvorlagen</summary><div class="listed" style="margin-top:8px">
      ${vorlagenFor(game).map((v) => { const ak = "vl-session-" + v.id, same = sameRules(K, v.settings, S);
        return `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small" style="min-width:0">${esc(v.name)}</span>${same ? `<span class="badge">gilt gerade</span>` : `<button class="btn small ${armed === ak ? "armed" : ""}" data-act="vl-session" data-arm="${ak}" data-id="${esc(v.id)}">${armed === ak ? "Wirklich? Alle Spiele werden neu gerechnet" : "Für diesen Abend laden"}</button>`}</div>`; }).join("")}
      ${vorlageForm("abend")}</div></details>`;
  }

  /** Reiter „Regeln“ beim schnellen Spiel: nur Geld und Bock. */
  function tabRegelnSchnell(s) {
    const S = QS.normalizeSettings(s.settings), sc = "abend";
    let h = `<section><div class="panel"><b>${esc(schnellRulesSummary(S))}</b></div>
      <div class="note">Diese Regeln gelten nur für dieses Spiel. Wenn du etwas änderst, rechnet die App alle Einträge neu. Die Einheit (${S.einheit === "euro" ? "Euro-Beträge" : "Punkte"}) steht fest.</div></section>`;
    if (lockOf(s)) return h + `<p class="small muted">Ohne Vollversion lassen sich die Regeln hier nicht mehr ändern.</p>`;
    h += `<section class="sgroup"><header><h3>Geld</h3></header>${S.einheit === "euro" ? `<div class="srule wide"><p class="small muted">Ihr tragt die Beträge direkt in Euro ein.</p></div>` : numf(sc, "centProPunkt", S.centProPunkt, "Cent pro Punkt", "0 schaltet die Umrechnung in Euro aus.")}</section>
      <section class="sgroup"><header><h3>Bock</h3></header>
        ${sw(sc, "bock", S.bock, "Mit Bock spielen", "Beim Eintragen macht „löst Bockrunde aus“ die nächsten Spiele mehr wert. Die Stufe eines einzelnen Spiels lässt sich auch von Hand setzen.")}
        ${S.bock ? numf(sc, "bockMult", S.bockMult, "Faktor pro Bock-Stufe", "Üblich ist ×2: Bock ×2, Doppelbock ×4.") + sel(sc, "bockMax", S.bockMax, "Höchste Stufe") + numf(sc, "bockLaenge", S.bockLaenge, "Spiele pro Bockrunde", "0 heißt so viele wie Spieler.") : ""}
      </section>
      <section><div class="row"><button class="btn small" data-act="rules-to-default">Als Standard für schnelle Spiele merken</button></div></section>`;
    return h;
  }

  /* ---------- Einstellungen ---------- */
  const SEL = {
    aussetzen: [["geber", "Der Geber (bei 6 Spielern: Geber und Gegenüber)"], ["manuell", "Bei jedem Spiel von Hand wählen"]],
    schreibweise: [["nullsumme", "Gewinner plus, Verlierer minus"], ["nurGewinner", "Nur Gewinner schreiben, Abrechnung gegen den Durchschnitt"]],
    bockGegenansage: [["kontra", "nur wenn Kontra gewinnt"], ["immer", "immer"], ["aus", "nie"]],
    bockProSpiel: [["eine", "zusammen nur eine Bockrunde"], ["jeder", "je Auslöser eine Bockrunde"]],
    bockModus: [["stapeln", "Überlagern: Bock auf Bock wird Doppelbock"], ["anhaengen", "Hinten anhängen: es bleibt beim einfachen Bock"]],
    limitModus: [["spiel", "pro Spiel"], ["abend", "pro Abend"]],
    schwarzWertung: [["x2", "Spielwert ×2"], ["plus1", "+1 Tacken"], ["nichts", "Nichts extra"]],
    bockMax: [["1", "Bock"], ["2", "Doppelbock"], ["3", "Dreifachbock"], ["4", "Vierfachbock"]],
    // Skat
    skAussetzen: [["geber", "Automatisch: Geber und wer nicht links von ihm sitzt"], ["manuell", "Bei jedem Spiel von Hand wählen"]],
    zahlweise: [["liste", "Skatliste: nur der Alleinspieler schreibt"], ["kasse", "Alleinspieler kassiert von jedem Gegner (bzw. zahlt an jeden)"]],
    abrechnung: [["differenz", "Jeder zahlt jedem die Differenz"], ["durchschnitt", "Gegen den Durchschnitt der Runde"]],
    verlorenFaktor: [["2", "doppelt"], ["1", "einfach"]],
    grandWert: [["24", "24 (heute üblich)"], ["20", "20 (alte Regel)"]],
    ramschWertung: [["augen", "Verlierer bekommt seine Augen minus"], ["fest", "Fester Wert"]],
    bockArt: [["bock", "Bockrunde: alle Spiele zählen mehr"], ["ramsch", "Ramschrunde statt Bockrunde"], ["beides", "Ramschrunde, und Ramsch zählt mehr"]],
  };
  function sw(scope, key, val, label, hint) {
    const id = `s-${scope}-${key}`;
    return `<div class="srule"><div class="txt"><label for="${id}">${label}</label>${hint ? `<div class="hint">${hint}</div>` : ""}</div><span class="switch"><input type="checkbox" id="${id}" data-set="${key}" data-scope="${scope}" ${val ? "checked" : ""}><span></span></span></div>`;
  }
  function sel(scope, key, val, label, hint, opts) {
    const id = `s-${scope}-${key}`;
    return `<div class="srule wide"><div class="txt"><label for="${id}">${label}</label>${hint ? `<div class="hint">${hint}</div>` : ""}</div><select class="input" id="${id}" data-set="${key}" data-scope="${scope}">${(opts || SEL[key]).map(([k, l]) => `<option value="${k}" ${String(val) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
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
      ${S.limitEuro ? sel(scope, "limitModus", S.limitModus, "Höchstbetrag gilt", "Pro Spiel: Jeder zahlt oder bekommt je Spiel höchstens diesen Betrag, der Solist bis zum Dreifachen. Pro Abend: Niemand zahlt am Ende mehr.") : ""}
      ${sel(scope, "schreibweise", S.schreibweise, "Wie wird geschrieben?")}
      ${numf(scope, "soloFaktor", S.soloFaktor, "Faktor für ein Solo", `×1: Jeder Gegner zahlt den Spielwert, der Solist bekommt das Dreifache. ×2: Solo zählt doppelt. Gerade: ${esc(soloText(S))}${Number(S.soloFaktor) === 1 ? "" : ", der Solist bekommt das " + fmtN(3 * S.soloFaktor) + "-Fache"}.`)}
      ${sw(scope, "aussetzerImSolo", S.aussetzerImSolo, "Aussetzer zahlt beim Solo mit", "Er zählt dann als weiterer Gegenspieler, der Solist bekommt bzw. zahlt das Vierfache.")}
    </section>
    <section class="sgroup"><header><h3>Ansagen und Verdoppeln</h3><p class="small muted">${S.pflichtansage === false ? "Ohne Pflichtansage: Schon ein Re oder Kontra verdoppelt." : "Ihr spielt mit Pflichtansage: Ein einfaches Re oder Kontra zählt nicht, erst Re auf Kontra (oder Kontra auf Re) verdoppelt."} Jeder Druck auf ×2 beim Eintragen ist eine Stufe: ${esc(DK.dopplungsStufen(S).map((st, k) => `${st} ×${Math.pow(2, k + 1)}`).join(", "))}.</p></header>
      ${sw(scope, "pflichtansage", S.pflichtansage !== false, "Pflichtansage", "An: Ein einfaches Re oder Kontra zählt nicht, erst die Gegenansage verdoppelt. Aus: Jede Ansage verdoppelt.")}      ${sw(scope, "subErlaubt", S.subErlaubt, "„Sub“ erlaubt (nochmal ×2)")}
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
      ${S.bock ? `${numf(scope, "bockMult", S.bockMult, "Faktor pro Bock-Stufe", "Üblich ist ×2: Bock ×2, Doppelbock ×4.")}
      ${sel(scope, "bockMax", S.bockMax, "Höchste Stufe")}
      ${sel(scope, "bockModus", S.bockModus, "Neue Bockrunde während einer Bockrunde")}
      ${sel(scope, "bockProSpiel", S.bockProSpiel, "Mehrere Auslöser in einem Spiel", "Zum Beispiel Herz-Fehl geht durch und Solo verloren im selben Spiel.")}
      <div class="srule wide"><div class="txt"><b>Erkennt die App selbst</b></div></div>
      ${sw(scope, "bockAuto.soloVerloren", S.bockAuto.soloVerloren, DK.AUTO_TRIGGERS.soloVerloren)}
      ${sel(scope, "bockGegenansage", S.bockGegenansage, "Gegenansage löst Bock aus", `Gegenansage heißt: beim Eintragen mindestens ${S.pflichtansage === false ? "zweimal" : "einmal"} ×2 gedrückt. „Kontra gewinnt“ greift, wenn der Kontra-Knopf gewählt ist.`)}
      ${sw(scope, "bockAuto.nullTacken", S.bockAuto.nullTacken, DK.AUTO_TRIGGERS.nullTacken)}
      <div class="srule wide"><div class="txt"><b>Zum Antippen beim Eintragen</b><div class="hint">Eigene Auslöser, z. B. „Herz-Fehl geht durch“.</div></div></div>
      ${listEditor(scope, "bockEigene", S.bockEigene, null, null, "Auslöser hinzufügen")}` : ""}
    </section>
    <section class="sgroup"><header><h3>Pflichtsolo</h3></header>
      ${sw(scope, "pflichtsolo", S.pflichtsolo, "Mit Pflichtsolo spielen", "Die App zeigt an, wer sein Pflichtsolo noch spielen muss.")}
      ${S.pflichtsolo ? numf(scope, "pflichtAnzahl", S.pflichtAnzahl, "Pflichtsoli pro Spieler und Abend") + sw(scope, "pflichtGeberBleibt", S.pflichtGeberBleibt, "Nach einem Pflichtsolo gibt derselbe Geber noch einmal") : ""}
    </section>
    <section class="sgroup"><header><h3>Hausregeln-Notiz</h3><p class="small muted">Für alles, was die App nicht rechnen muss, z. B. „Zweite Herz-Zehn sticht die erste“.</p></header>
      <div class="srule wide"><textarea class="input" style="font-family:var(--f-body);font-size:16px" data-set="notiz" data-scope="${scope}" aria-label="Hausregeln-Notiz" maxlength="2000">${esc(S.notiz)}</textarea></div>
    </section>`;
    return h;
  }

  /** Skat-Regeln. scope "skat" = Standard für neue Skat-Abende, "abend" = laufender Abend. */
  function skatSettingsForm(S, scope) {
    return `<section class="sgroup"><header><h3>Tisch und Geber</h3><p class="small muted">Am Tisch spielen immer drei. Bei 4 bis 7 Spielern setzt der Geber aus und alle, die nicht zu den drei links von ihm gehören.</p></header>
      ${sw(scope, "showDealer", S.showDealer, "Anzeigen, wer gibt", "Rückt nach jedem Spiel reihum weiter.")}
      ${sel(scope, "aussetzen", S.aussetzen, "Wer setzt aus, wenn mehr als 3 am Tisch sind?", "", SEL.skAussetzen)}
      ${numf(scope, "geplanteRunden", S.geplanteRunden, "Geplante Runden pro Abend", "0 heißt offen. Eine Runde ist vorbei, wenn jeder einmal gegeben hat.")}
      ${sw(scope, "wachHalten", S.wachHalten, "Bildschirm bleibt an, solange der Abend läuft")}
    </section>
    <section class="sgroup"><header><h3>Punkte und Geld</h3></header>
      ${numf(scope, "centProPunkt", S.centProPunkt, "Cent pro Punkt", "0 schaltet die Umrechnung in Euro aus. Üblich sind 0,1 bis 1 Cent.")}
      ${sel(scope, "zahlweise", S.zahlweise, "Wie wird geschrieben?")}
      ${S.zahlweise === "liste" ? sel(scope, "abrechnung", S.abrechnung, "Abrechnung am Ende", "Differenz: Wer 100 Punkte vor einem anderen liegt, bekommt von ihm 100 × Cent. Durchschnitt: halb so viel bei 3 Spielern.") : sw(scope, "aussetzerZahlen", S.aussetzerZahlen, "Aussetzer zahlen und kassieren mit", "Wer gerade aussetzt, zählt als weiterer Gegenspieler.")}
      ${numf(scope, "limitEuro", S.limitEuro, "Höchstbetrag (€)", "0 = kein Limit.")}
      ${S.limitEuro ? sel(scope, "limitModus", S.limitModus, "Höchstbetrag gilt", S.limitModus === "spiel" ? "Pro Spiel zahlt oder bekommt jeder Gegenspieler höchstens diesen Betrag. Der Spielwert wird gekürzt, Seeger-Fabian-Punkte bleiben." : "Niemand zahlt am Ende mehr. Die Gewinner bekommen dann anteilig weniger.") : ""}
    </section>
    <section class="sgroup"><header><h3>Wertung</h3></header>
      ${sel(scope, "verlorenFaktor", String(S.verlorenFaktor), "Verlorenes Spiel zählt")}
      ${sw(scope, "handVerlorenEinfach", S.handVerlorenEinfach, "Verlorenes Handspiel nur einfach", "Alte Regel aus manchen Runden.")}
      ${S.zahlweise === "liste" ? `${sw(scope, "seegerFabian", S.seegerFabian, "Seeger-Fabian-Wertung", "Wie im Turnier: Zum Spielwert kommen Punkte für Sieg oder Niederlage, und die Gegenspieler bekommen bei verlorenem Spiel etwas gutgeschrieben.")}
      ${S.seegerFabian ? `${numf(scope, "sfGewonnen", S.sfGewonnen, "Gewonnenes Spiel: plus")}${numf(scope, "sfVerloren", S.sfVerloren, "Verlorenes Spiel: minus")}${numf(scope, "sfGegner3", S.sfGegner3, "Gegenspieler bei 3 Spielern je", "Wenn der Alleinspieler verliert.")}${numf(scope, "sfGegner4", S.sfGegner4, "Alle anderen ab 4 Spielern je", "Auch wer aussetzt.")}` : ""}` : ""}
      ${sel(scope, "grandWert", String(S.grandWert), "Grundwert Grand")}
      ${sw(scope, "ueberreizt", S.ueberreizt, "Reizwert eintragen und Überreizen erkennen", "Ist das Spiel weniger wert als gereizt, gilt es als verloren, mindestens mit dem Reizwert.")}
      ${sw(scope, "kontraRe", S.kontraRe, "Mit Kontra und Re", "Kontra verdoppelt, Re verdoppelt noch einmal.")}
    </section>
    <section class="sgroup"><header><h3>Ramsch</h3><p class="small muted">Wenn alle passen, wird Ramsch gespielt: Jeder spielt für sich, wer die meisten Augen hat, verliert.</p></header>
      ${sw(scope, "ramsch", S.ramsch, "Mit Ramsch spielen", "Aus: Wenn alle passen, wird „Eingepasst“ eingetragen und neu gegeben.")}
      ${S.ramsch ? `${sel(scope, "ramschWertung", S.ramschWertung, "Wertung des Verlierers")}
      ${S.ramschWertung === "fest" ? numf(scope, "ramschFest", S.ramschFest, "Fester Wert für den Verlierer") : ""}
      ${sw(scope, "jungfrau", S.jungfrau, "Jungfrau verdoppelt", "Wer keinen Stich macht.")}
      ${sw(scope, "schieben", S.schieben, "Schieben verdoppelt", "Wer den Skat nicht aufnimmt, schiebt ihn weiter.")}
      ${numf(scope, "durchmarschWert", S.durchmarschWert, "Durchmarsch bringt", "Einer macht alle Stiche.")}` : ""}
    </section>
    <section class="sgroup"><header><h3>Bockrunden</h3></header>
      ${sw(scope, "bock", S.bock, "Mit Bockrunden spielen", "Eine Bockrunde hat so viele Spiele, wie Spieler am Tisch sitzen. Im Bock zählt jedes Spiel doppelt.")}
      ${S.bock ? `${numf(scope, "bockMult", S.bockMult, "Faktor pro Bock-Stufe")}
      ${sel(scope, "bockMax", S.bockMax, "Höchste Stufe")}
      ${sel(scope, "bockModus", S.bockModus, "Neue Bockrunde während einer Bockrunde")}
      ${sel(scope, "bockProSpiel", S.bockProSpiel, "Mehrere Auslöser in einem Spiel")}
      ${sel(scope, "bockArt", S.bockArt, "Was wird in der Runde gespielt?", "Ramschrunde: Jeder gibt einmal, es wird Ramsch gespielt (geht auch, wenn Ramsch sonst aus ist). Ein Grand Hand oder anderes Spiel lässt sich trotzdem eintragen.")}
      <div class="srule wide"><div class="txt"><b>Erkennt die App selbst</b></div></div>
      ${sw(scope, "bockAuto.kontra", S.bockAuto.kontra, SK.AUTO_TRIGGERS.kontra)}
      ${sw(scope, "bockAuto.grandHand", S.bockAuto.grandHand, SK.AUTO_TRIGGERS.grandHand)}
      ${sw(scope, "bockAuto.schneiderVerloren", S.bockAuto.schneiderVerloren, SK.AUTO_TRIGGERS.schneiderVerloren)}
      ${sw(scope, "bockAuto.eingepasst", S.bockAuto.eingepasst, SK.AUTO_TRIGGERS.eingepasst)}
      <div class="srule wide"><div class="txt"><b>Zum Antippen beim Eintragen</b><div class="hint">Eigene Auslöser, z. B. „60:60“ oder „Grand ouvert“.</div></div></div>
      ${listEditor(scope, "bockEigene", S.bockEigene, null, null, "Auslöser hinzufügen")}` : ""}
    </section>
    <section class="sgroup"><header><h3>Hausregeln-Notiz</h3></header>
      <div class="srule wide"><textarea class="input" style="font-family:var(--f-body);font-size:16px" data-set="notiz" data-scope="${scope}" aria-label="Hausregeln-Notiz" maxlength="2000">${esc(S.notiz)}</textarea></div>
    </section>`;
  }

  let setGame = "doppelkopf";
  function viewEinstellungen() {
    const bks = backups();
    const pool = DATA.players.filter((p) => !p.hidden), gone = DATA.players.filter((p) => p.hidden);
    const skat = setGame === "skat", K = skat ? SK : DK;
    const D = K.normalizeSettings(skat ? DATA.skatDefaults : DATA.defaults);
    // Nur der zuletzt gespielte offene Abend dieser Spielart, damit alte, nie beendete Abende nicht stören
    const offen = Object.values(DATA.sessions).filter((s) => !s.closed && !s.demo && isSkat(s) === skat).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 1).map((s) => ({ s, diff: ruleDiffs(K.normalizeSettings(s.settings), D) })).filter((x) => x.diff.length);
    return `<main class="wrap"><section><h2>Einstellungen</h2><p class="muted">Diese Regeln gelten für jeden neuen Abend. Einen laufenden Abend änderst du in seinem Reiter „Regeln“.</p>
      <div class="seg big" role="group" aria-label="Regeln für"><button data-act="set-game" data-v="doppelkopf" aria-pressed="${!skat}">Doppelkopf</button><button data-act="set-game" data-v="skat" aria-pressed="${skat}">Skat</button></div></section>
      ${offen.map(({ s, diff }) => `<div class="banner"><span>Der laufende Abend <b>${esc(s.name)}</b> rechnet noch mit anderen Regeln (${esc(diff.join(", "))}).</span><button class="btn small" data-act="defaults-to-session" data-id="${esc(s.id)}">Auch für diesen Abend übernehmen</button></div>`).join("")}
      ${vorlagenSection(skat ? "skat" : "doppelkopf")}
      ${skat ? skatSettingsForm(DATA.skatDefaults, "skat") : settingsForm(DATA.defaults, "default")}
      <section class="sgroup"><header><h3>Spieler</h3><p class="small muted">Umbenennen ändert den Namen in allen Abenden und in der Statistik. Tippe auf den Farbpunkt, um die Farbe eines Spielers zu wechseln. ✕ löscht einen Spieler. Hat er schon mitgespielt, wird er nur aus dem Pool genommen.</p></header>
        <div class="srule wide"><div class="listed">${pool.length ? pool.map((p) => `<div class="lrow noval" style="grid-template-columns:auto auto 1fr auto">${avatar(p.id, "sm")}<button class="swatch" style="${pc(p.color)}" data-act="player-color" data-id="${esc(p.id)}" aria-label="Farbe von ${esc(p.name)}: ${COLOR_NAMES[p.color]}. Tippen für die nächste Farbe" title="${COLOR_NAMES[p.color]}"></button><input class="input" aria-label="Name von ${esc(p.name)}" data-player="${esc(p.id)}" value="${esc(p.name)}" maxlength="24">${playerInUse(p.id) ? `<button class="iconbtn" data-act="player-hide" data-id="${esc(p.id)}" aria-label="${esc(p.name)} aus dem Pool nehmen" title="Aus dem Pool nehmen">✕</button>` : `<button class="iconbtn" data-act="player-del" data-id="${esc(p.id)}" aria-label="${esc(p.name)} löschen" title="Löschen">✕</button>`}</div>`).join("") : `<p class="small muted">Noch keine Spieler. Sie kommen beim ersten Abend dazu.</p>`}</div></div>
        ${gone.length ? `<div class="srule wide"><div class="txt"><b>Aus dem Pool genommen</b><div class="hint">Erscheinen nicht mehr bei „Neuer Spielabend“. Alte Abende und Statistik bleiben.</div></div><div class="listed">${gone.map((p) => `<div class="lrow noval" style="grid-template-columns:auto 1fr auto">${avatar(p.id, "sm")}<span class="muted">${esc(p.name)}</span><button class="btn small" data-act="player-unhide" data-id="${esc(p.id)}">Zurückholen</button></div>`).join("")}</div></div>` : ""}
      </section>
      <section class="sgroup"><header><h3>Sicherung</h3><p class="small muted">Die Daten liegen nur auf diesem Gerät. Die App legt automatisch Sicherungen an, aber die liegen am selben Ort. Gegen Handyverlust oder gelöschte Browserdaten hilft nur eine Sicherungsdatei, z. B. in Google Drive, iCloud oder per WhatsApp an dich selbst.</p>
        <p class="small"><b>Letzte Sicherungsdatei:</b> ${DATA.lastExport ? agoText(Math.floor((Date.now() - DATA.lastExport) / 86400000)) + " (" + fmtDate(DATA.lastExport) + ")" : "noch nie"}${persistInfo ? ` · <b>Dauerhafter Speicher:</b> ${persistInfo}` : ""}</p></header>
        <div class="srule wide"><div class="row"><button class="btn small primary" data-act="export">Sicherungsdatei speichern</button><label class="btn small" for="imp-file">Sicherungsdatei laden</label><input type="file" id="imp-file" accept="application/json,.json" hidden></div></div>
        <div class="srule wide"><details ${String(armed).startsWith("restore-") ? "open" : ""}><summary>Automatische Sicherungen (${bks.length})</summary><div class="listed" style="margin-top:8px">${bks.length ? bks.map((b, i) => `<div class="row" style="justify-content:space-between"><span class="small">${new Date(b.ts).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${b.games} Spiele</span><button class="btn small ${armed === "restore-" + i ? "armed" : ""}" data-act="restore" data-i="${i}">${armed === "restore-" + i ? "Wirklich ersetzen?" : "Wiederherstellen"}</button></div>`).join("") : `<p class="small muted">Noch keine.</p>`}</div></details></div>
      </section>
      <section class="sgroup"><header><h3>Papierkorb</h3><p class="small muted">Gelöschte Spiele und Abende bleiben ${TRASH_DAYS} Tage hier und lassen sich zurückholen.</p></header>
        <div class="srule wide"><div class="listed">${DATA.trash.length ? DATA.trash.map((t) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small" style="min-width:0">${t.type === "session" ? `Abend „${esc(t.session.name)}“ (${t.session.games.length} Spiele)` : `Spiel ${t.index + 1} aus „${esc(t.sessionName || "")}“`}<br><span class="muted">gelöscht ${agoText(Math.floor((Date.now() - t.ts) / 86400000))}</span></span><button class="btn small" data-act="trash-restore" data-id="${esc(t.id)}">Zurückholen</button></div>`).join("") : `<p class="small muted">Leer.</p>`}</div></div>
      </section>
      ${KAUF_AKTIV ? `<section class="sgroup"><header><h3>Vollversion</h3></header><div class="srule wide"><p class="small">${LIC.voll ? "<b>Aktiv.</b> Danke für deinen Kauf!" : LIC.bestand ? "<b>Aktiv.</b> Ihr habt schon vor der Vollversion gespielt, deshalb bleibt alles frei." : LIC.probe ? "Gratisabend genutzt." : "Ein Abend ist gratis."}</p><div class="row"><a class="btn small" href="#vollversion">${LIC.voll || LIC.bestand ? "Details" : "Vollversion " + esc(kauf.preis || KL.PREIS)}</a>${LIC.voll ? "" : `<button class="btn small" data-act="kauf-restore">Käufe wiederherstellen</button>`}</div></div></section>` : ""}
      <section class="sgroup"><header><h3>Hilfe und Rechtliches</h3></header><div class="srule wide"><div class="row"><a class="btn small" href="#hilfe">Anleitung und Spielregeln</a><a class="btn small" href="#datenschutz">Datenschutz</a><a class="btn small" href="#impressum">Impressum</a></div></div></section>
      <p class="small muted">Kreuzdame ${APP_VERSION}${isNative ? " · App" : " · Browser"}</p></main>`;
  }
  function playerInUse(id) {
    return Object.values(DATA.sessions).some((s) => s.playerIds.includes(id)) ||
      DATA.trash.some((t) => t.type === "session" && t.session && (t.session.playerIds || []).includes(id));
  }
  function scopeSettings(scope) {
    if (scope === "abend") { const s = current(); return s ? s.settings : null; }
    if (scope === "skat") return DATA.skatDefaults;
    return DATA.defaults;
  }
  /** Der passende Rechenkern für einen Einstellungsbereich. */
  function scopeKernel(scope) {
    if (scope === "abend") return kernel(current());
    return scope === "skat" ? SK : DK;
  }
  function touchScope(scope) {
    if (scope === "abend") { const s = current(); if (s) s.updated = Date.now(); }
    save();
  }
  /** Der zuletzt gespielte offene Abend dieser Spielart (alte, nie beendete Abende zählen nicht). */
  function offenerAbend(skat) {
    return Object.values(DATA.sessions).filter((s) => !s.closed && !s.demo && !isSchnell(s) && isSkat(s) === skat).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0] || null;
  }
  /** Nach einer Änderung der Standardregeln: Läuft ein Abend mit anderem Wert, gleich fragen, ob er ihn auch bekommt. */
  function askForSession(scope, key) {
    if (scope !== "default" && scope !== "skat") return;
    const skat = scope === "skat", s = offenerAbend(skat);
    if (!s) return;
    const K = skat ? SK : DK, D = K.normalizeSettings(skat ? DATA.skatDefaults : DATA.defaults), S = K.normalizeSettings(s.settings);
    if (JSON.stringify(S[key]) === JSON.stringify(D[key])) return;
    toast(`Gilt ab dem nächsten Abend. Der laufende Abend „${s.name}“ hat noch die alte Regel.`, { label: "Auch dort", ms: 9000, run: () => {
      if (guard(s)) return;
      const old = s.settings;
      s.settings = Object.assign({}, S, { [key]: JSON.parse(JSON.stringify(D[key])) });
      // Höchstbetrag und Art des Höchstbetrags gehören zusammen
      if (key === "limitEuro" || key === "limitModus") { s.settings.limitEuro = D.limitEuro; s.settings.limitModus = D.limitModus; }
      s.settings = K.normalizeSettings(s.settings);
      s.updated = Date.now();
      save({ snapshot: true });
      render();
      toast(`Für „${s.name}“ übernommen, alle Spiele neu gerechnet`, { label: "Rückgängig", run: () => { s.settings = old; s.updated = Date.now(); save(); render(); } });
    } });
  }

  /* ---------- Statistik ---------- */
  /** Wie oft hat Re bzw. Kontra gewonnen (nur Spiele, bei denen die Partei angetippt wurde)? */
  function reKontra(list) {
    const c = { re: 0, kontra: 0 };
    for (const s of list) for (const g of s.games) if (g.kind === "normal" && (g.partei === "re" || g.partei === "kontra")) c[g.partei]++;
    return c;
  }
  function statTable(t, skat) {
    return `<div class="pad scrolly"><table><thead><tr><th>Spieler</th><th></th><th>Geld</th><th>${skat ? "Punkte" : "Tacken"}</th><th>Abende</th><th>Spiele</th><th>Gewonnen</th><th>${skat ? "Allein&shy;spiele" : "Soli"}</th><th>Bester Abend</th><th>${skat ? "Höchstes Spiel" : "Höchstes Solo"}</th></tr></thead><tbody>` +
      t.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td></td><td class="v ${cls(p.cents)}">${euro(p.cents)}</td><td class="v ${cls(p.pts)}">${sgn(p.pts)}</td><td class="v">${p.abende}</td><td class="v">${p.games}</td><td class="v">${p.games ? Math.round((p.won / p.games) * 100) : 0} %</td><td class="v">${p.solosWon} / ${p.solos}</td><td class="v ${cls(p.best || 0)}">${p.best == null ? "–" : euro(p.best)}</td><td class="v">${p.top ? fmtN(p.top) : "–"}</td></tr>`).join("") +
      `</tbody></table></div>`;
  }
  /** Wie oft wurde welche Art gespielt und gewonnen? Doppelkopf: Solo-Arten, Skat: Spielarten. */
  function artenStat(game) {
    const m = new Map();
    const add = (k, won) => { const e = m.get(k) || { n: 0, won: 0 }; e.n++; if (won) e.won++; m.set(k, e); };
    for (const s of Object.values(DATA.sessions)) {
      if (s.demo || gameOf(s) !== game) continue;
      const rp = game === "skat" ? replayOf(s) : null;
      s.games.forEach((g, gi) => {
        if (game === "skat") {
          const r = rp.results[gi];
          if (g.kind === "spiel" && SK.TYP_NAMES[g.typ]) add(SK.TYP_NAMES[g.typ] + (g.hand ? " Hand" : ""), r && r.won);
          else if (g.kind === "ramsch") add("Ramsch", false);
          else if (g.kind === "eingepasst") add("Eingepasst", false);
        } else if (g.kind === "solo") add(g.soloArt ? soloArtName(g.soloArt) : "ohne Angabe", g.soloWon);
      });
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }
  function artenTable(game) {
    const a = artenStat(game);
    if (!a.length) return "";
    const skat = game === "skat", noWin = (k) => k === "Ramsch" || k === "Eingepasst";
    return `<h3 style="margin-top:14px">${skat ? "Spielarten" : "Soli nach Art"}</h3><div class="pad scrolly"><table><thead><tr><th>${skat ? "Spiel" : "Solo"}</th><th>Anzahl</th><th>Gewonnen</th></tr></thead><tbody>` +
      a.map(([k, e]) => `<tr><td>${esc(k)}</td><td class="v">${e.n}</td><td class="v">${noWin(k) ? "–" : Math.round((e.won / e.n) * 100) + " %"}</td></tr>`).join("") + `</tbody></table></div>`;
  }
  function viewStatistik() {
    const t = allTime("doppelkopf"), ts = allTime("skat");
    if (!t.length && !ts.length) return `<main class="wrap"><section><h2>Statistik</h2><div class="empty"><p class="muted">Sobald ihr einen Abend gespielt habt, steht hier, wer über alle Abende vorne liegt. Beispielabende zählen nicht mit.</p><a class="btn primary" href="#neu">Abend anlegen</a></div></section></main>`;
    const skatPart = ts.length ? `<section><h2>Skat über alle Abende</h2>${statTable(ts, true)}<p class="small muted" style="margin-top:10px">Gewonnen zählt Spiele als Alleinspieler und als Gegenspieler, ohne Ramsch und Eingepasst. Höchstes Spiel: gewonnen als Alleinspieler, mit allen Faktoren.</p>${artenTable("skat")}</section>` : "";
    if (!t.length) return `<main class="wrap">${skatPart}</main>`;
    return `<main class="wrap"><section><h2>${ts.length ? "Doppelkopf" : "Statistik"} über alle Abende</h2><p class="small muted">Beispielabende zählen nicht mit.</p>
      ${statTable(t, false)}${(() => { const rk = reKontra(Object.values(DATA.sessions).filter((x) => !x.demo)); const n = rk.re + rk.kontra; return n ? `<p class="small muted" style="margin-top:10px">Re gegen Kontra (wo angetippt): Re gewann <b>${rk.re}</b> Mal (${Math.round((rk.re / n) * 100)} %), Kontra <b>${rk.kontra}</b> Mal (${Math.round((rk.kontra / n) * 100)} %).</p>` : ""; })()}${artenTable("doppelkopf")}</section>${skatPart}</main>`;
  }

  /* ---------- Spielerprofil ---------- */
  function viewSpieler(id) {
    const p = DATA.players.find((x) => x.id === id);
    if (!p) return `<main class="wrap"><div class="empty"><h2>Diesen Spieler gibt es nicht mehr</h2><a class="btn primary" href="#start">Zur Startseite</a></div></main>`;
    const t = allTime("doppelkopf").find((x) => x.id === id), tSkat = allTime("skat").find((x) => x.id === id);
    const st = pc(p.color >= 0 ? p.color : 0);
    let h = `<main class="wrap"><section><button class="linkbtn" style="align-self:flex-start" data-act="back">← Zurück</button></section>
      <section class="profil tint" style="${st}"><div class="pfoto">${p.foto ? `<button class="pfoto-btn" data-act="foto-gross" data-id="${esc(p.id)}" aria-label="Profilbild von ${esc(p.name)} groß anzeigen"><img src="${p.foto}" alt=""></button>` : `<span aria-hidden="true">${esc(p.name.slice(0, 1).toUpperCase())}</span>`}</div>
        <div style="min-width:0"><h2>${esc(p.name)}</h2>${p.nick ? `<p class="muted">„${esc(p.nick)}“</p>` : ""}</div></section>
      <section><div class="row"><label class="btn small" for="pf-file">${p.foto ? "Anderes Bild" : "Bild hinzufügen"}</label><input id="pf-file" type="file" accept="image/*" data-prof-foto="${esc(p.id)}" hidden>${p.foto ? `<button class="btn small" data-act="prof-foto-del" data-id="${esc(p.id)}">Bild entfernen</button>` : ""}</div>
        <p class="small muted">Foto aufnehmen oder aus der Galerie wählen. Es wird quadratisch zugeschnitten und verkleinert und bleibt nur auf diesem Gerät.</p></section>
      <section><div class="field"><label class="label" for="pf-nick">Spitzname</label><input class="input" id="pf-nick" data-prof="nick" data-id="${esc(p.id)}" maxlength="30" value="${esc(p.nick || "")}" autocomplete="off"></div>
        <div class="field"><label class="label" for="pf-info">Infos</label><textarea class="input" id="pf-info" data-prof="info" data-id="${esc(p.id)}" maxlength="500" style="font-family:var(--f-body);min-height:90px" placeholder="z. B. spielt gern Damensolo">${esc(p.info || "")}</textarea></div></section>`;
    const block = (x, title, skat) => `<section><h3>${title}</h3><div class="pstats">
        <div><b class="${cls(x.cents)}">${euro(x.cents)}</b><span>Geld</span></div>
        <div><b>${x.abende}</b><span>${plural(x.abende, "Abend", "Abende")}</span></div>
        <div><b>${x.games}</b><span>Spiele</span></div>
        <div><b>${x.games ? Math.round((x.won / x.games) * 100) : 0} %</b><span>gewonnen</span></div>
        <div><b>${x.solosWon} / ${x.solos}</b><span>${skat ? "Alleinspiele gewonnen" : "Soli gewonnen"}</span></div>
        <div><b class="${cls(x.pts)}">${sgn(x.pts)}</b><span>${skat ? "Punkte" : "Tacken"}</span></div></div></section>`;
    const hasDk = t && t.abende, hasSkat = tSkat && tSkat.abende;
    if (hasDk) h += block(t, hasSkat ? "Doppelkopf über alle Abende" : "Über alle Abende", false);
    if (hasSkat) h += block(tSkat, "Skat über alle Abende", true);
    if (hasDk || hasSkat) h += `<section><p class="small muted">Beispielabende zählen nicht mit.</p></section>`;
    else h += `<section><p class="muted">Noch keine Spiele. Die Zahlen erscheinen nach dem ersten Abend.</p></section>`;
    return h + `</main>`;
  }
  /** Bild quadratisch zuschneiden und auf 160 px verkleinern. */
  /** Profilbild bildschirmfüllend zeigen. Tippen oder Escape schließt. */
  function fotoGross(id) {
    const p = DATA.players.find((x) => x.id === id);
    if (!p || !p.foto) return;
    const ov = document.createElement("div");
    ov.className = "lightbox";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "Profilbild von " + p.name);
    ov.innerHTML = `<button class="iconbtn lb-x" aria-label="Schließen">✕</button><img src="${p.foto}" alt="Profilbild von ${esc(p.name)}"><div class="lb-name">${esc(p.name)}${p.nick ? ` · „${esc(p.nick)}“` : ""}</div>`;
    const close = () => { ov.remove(); document.removeEventListener("keydown", key); document.body.style.overflow = ""; };
    const key = (e) => { if (e.key === "Escape") close(); };
    ov.addEventListener("click", (e) => { e.stopPropagation(); close(); });
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    document.body.appendChild(ov);
    ov.querySelector(".lb-x").focus();
  }
  function loadFoto(file, done) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        // 320 px: scharf genug für die Großansicht, klein genug für die Sicherungen im Gerät
        const N = 320, c = document.createElement("canvas");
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
  let draft = null, draftOrig = "";
  /** Daneben tippen oder Escape schließt nur, wenn noch nichts eingegeben wurde. */
  function closeSheetSoft() {
    if (draft && JSON.stringify(draft) !== draftOrig) { toast("Zum Verwerfen auf „Abbrechen“ tippen."); return; }
    closeSheet();
  }
  const SOLO_ARTEN = [["damen", "Damen"], ["buben", "Buben"], ["fleischlos", "Fleischlos"], ["farbe", "Farbsolo"], ["hochzeit", "Stille Hochzeit"]];
  const soloArtName = (k) => (SOLO_ARTEN.find((x) => x[0] === k) || [k, ""])[1];
  /** Tacken aus dem Rechner: 1 fürs Gewinnen, je 1 für keine 90/60/30 und je 1 für jede Absage. */
  const calcTacken = (c) => 1 + (c.stufe || 0) + (c.ans || 0);
  function newDraft(s, editIndex) {
    if (isSkat(s)) return newSkatDraft(s, editIndex);
    if (isSchnell(s)) {
      const active = s.players.map((_, i) => i);
      if (editIndex == null) return { kind: "schnell", active, qvals: {}, bock: null, ausloeser: false, editIndex: null };
      const g = s.games[editIndex], qvals = {};
      for (const [p, v] of Object.entries(g.werte || {})) if (v) qvals[p] = String(v).replace(".", ",");
      return { kind: "schnell", active, qvals, bock: g.bock == null ? null : g.bock, ausloeser: !!g.ausloeser, editIndex };
    }
    if (editIndex != null) {
      const g = JSON.parse(JSON.stringify(s.games[editIndex]));
      const dvals = {};
      if (g.kind === "direkt") for (const [p, v] of Object.entries(g.direkt || {})) dvals[p] = String(v).replace(".", ",");
      return Object.assign({ zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [], dopplungen: 0, winners: [], soloWon: null, soloist: null, tacken: "" }, g, { editIndex, tacken: g.tacken == null ? "" : String(g.tacken), dvals, dunit: g.unit || "tacken", dbock: !!g.bock, altenAuto: g.partei === "kontra" && (g.zusatz || {}).alten === 1 });
    }
    const rp = replayOf(s), n = s.players.length, P = rp.next.passiv, frei = s.players.map((_, i) => i).filter((i) => !P.includes(i));
    let active;
    if (rp.next.sitting) active = frei.filter((i) => !rp.next.sitting.includes(i));
    else {
      const prev = s.games[s.games.length - 1];
      active = prev && frei.length > 4 ? prev.active.filter((i) => !P.includes(i)) : frei.filter((i) => frei.length === 4 || i !== rp.next.dealer).slice(0, 4);
      // Hat jemand vom letzten Tisch aufgehört: mit den Nächsten auffüllen, möglichst nicht mit dem Geber
      for (const i of frei.filter((x) => x !== rp.next.dealer).concat(rp.next.dealer)) if (active.length < 4 && !active.includes(i)) active.push(i);
      active.sort((x, y) => x - y);
    }
    return { kind: "normal", soloWon: null, soloist: null, winners: [], active, tacken: "", zusatz: {}, zusatzFrei: 0, faktoren: [], dopplungen: 0, bockHand: [], pflicht: false, editIndex: null, dvals: {}, dunit: "tacken" };
  }
  function openSheet(editIndex) {
    const s = current();
    if (!s) return;
    draft = newDraft(s, editIndex);
    draftOrig = JSON.stringify(draft);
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
    if (isSkat(current())) return skatDraftGame(draft);
    if (isSchnell(current())) {
      const werte = {};
      for (const p of draft.active) { const v = parseNum(draft.qvals[p]); if (v) werte[p] = v; }
      const g = { kind: "schnell", active: draft.active.slice(), werte, bock: draft.bock == null ? null : draft.bock };
      if (draft.ausloeser) g.ausloeser = true;
      return g;
    }
    const g = JSON.parse(JSON.stringify(draft));
    delete g.editIndex;
    if (g.kind === "direkt") {
      const direkt = {};
      for (const p of g.active) { const v = parseNum(g.dvals[p]); if (v) direkt[p] = v; }
      const dg = { kind: "direkt", active: g.active, direkt, unit: g.dunit === "euro" ? "euro" : "tacken" };
      if (g.dbock) dg.bock = true;
      return dg;
    }
    delete g.dvals; delete g.dunit; delete g.altenAuto; delete g.dbock; delete g.calc;
    if (g.kind !== "solo" || !g.soloArt) delete g.soloArt;
    if (!g.schwarz) delete g.schwarz;
    if (g.kind !== "normal" || !g.partei || !(g.winners || []).length) delete g.partei;
    g.tacken = String(g.tacken).trim() === "" ? "" : Math.round(Number(String(g.tacken).replace(",", ".")) || 0);
    if (g.kind === "solo") { delete g.winners; } else { delete g.soloist; delete g.soloWon; g.pflicht = false; }
    for (const k of Object.keys(g.zusatz)) if (!g.zusatz[k]) delete g.zusatz[k];
    return g;
  }
  /** Wer ist beim Spiel im Eingabe-Blatt passiv (hat aufgehört)? */
  function draftPassiv(s) {
    return DK.passivAt(s, draft && draft.editIndex != null ? draft.editIndex : s.games.length);
  }
  function draftLevel(s) {
    const games = draft.editIndex != null ? s.games.slice(0, draft.editIndex) : s.games;
    const extra = s.bockExtra.filter((e) => e.afterGame < games.length - 0);
    return replayOf(Object.assign({}, s, { games, bockExtra: extra })).next.level;
  }
  function renderSheet() {
    const root = $("#sheet");
    const s = current();
    if (!draft || !s) { root.innerHTML = ""; return; }
    if (isSchnell(s)) { renderSheetSchnell(root, s); return; }
    const skat = isSkat(s), tableSize = skat ? 3 : 4;
    const S = kernel(s).normalizeSettings(s.settings), nm = names(s), n = nm.length, d = draft, dcols = sessionColors(s);
    const solo = d.kind === "solo", direkt = d.kind === "direkt";
    const level = draftLevel(s);
    let h = `<div class="sheet" data-act="sheet-bg"><div class="inner" role="dialog" aria-modal="true" aria-labelledby="sh-t"><div class="wrap">
      <header><h2 id="sh-t">${d.editIndex != null ? `Spiel ${d.editIndex + 1} ändern` : `Spiel ${s.games.length + 1} eintragen`}</h2><button class="iconbtn" data-act="close-sheet" aria-label="Schließen">✕</button></header>
      ${skat ? skatKindSeg(d, S) : `<div class="seg big" role="group" aria-label="Spielart"><button data-act="d-kind" data-v="normal" aria-pressed="${!solo && !direkt}">Normalspiel</button><button data-act="d-kind" data-v="solo" aria-pressed="${solo}">Solo</button><button data-act="d-kind" data-v="direkt" aria-pressed="${direkt}">Direkt</button></div>`}`;
    const pas = draftPassiv(s);
    if (n - pas.length > tableSize) {
      h += `<details ${S.aussetzen === "manuell" || d.active.length !== tableSize ? "open" : ""}><summary>Am Tisch: ${d.active.map((i) => esc(nm[i])).join(", ")}</summary><div class="chips" style="margin-top:10px">${nm.map((p, i) => pas.includes(i) ? "" : `<button class="chip pchip" style="${pc(dcols[i])}" data-act="d-active" data-i="${i}" aria-pressed="${d.active.includes(i)}">${esc(p)}</button>`).join("")}</div></details>`;
    }
    if (skat) {
      h += skatSheetBody(s, S, nm, d, dcols, level);
    } else {
    if (direkt) {
      h += direktSection(S, d, nm, dcols, "Tacken");
    } else if (solo) {
      h += `<section><span class="label">Ergebnis</span><div class="seg" role="group" aria-label="Solo gewonnen oder verloren"><button data-act="d-solowon" data-v="1" aria-pressed="${d.soloWon === true}">Gewonnen</button><button data-act="d-solowon" data-v="0" aria-pressed="${d.soloWon === false}">Verloren</button></div></section>
        <section><span class="label">Wer hat das Solo gespielt?</span><div class="chips">${d.active.map((i) => `<button class="chip win pchip" style="${pc(dcols[i])}" data-act="d-soloist" data-i="${i}" aria-pressed="${d.soloist === i}">${esc(nm[i])}</button>`).join("")}</div></section>
        <section><span class="label">Welches Solo? <span class="okhint">freiwillig, für die Statistik</span></span><div class="chips">${SOLO_ARTEN.map(([k, l]) => `<button class="chip" data-act="d-soloart" data-v="${k}" aria-pressed="${d.soloArt === k}">${l}</button>`).join("")}</div>
        ${S.pflichtsolo ? `<label class="row" style="justify-content:space-between"><span>Pflichtsolo${S.pflichtGeberBleibt ? " (Geber gibt danach noch einmal)" : ""}</span><span class="switch"><input type="checkbox" data-d="pflicht" ${d.pflicht ? "checked" : ""}><span></span></span></label>` : ""}</section>`;
    } else {
      h += `<section><span class="label">Welche Partei hat gewonnen?${DK.parteiNoetig(d, S) ? ` <span class="${d.partei ? "okhint" : "need"}">Pflicht, weil verdoppelt</span>` : ""}</span><div class="seg" role="group" aria-label="Re oder Kontra"><button data-act="d-partei" data-v="re" aria-pressed="${d.partei === "re"}">Re</button><button data-act="d-partei" data-v="kontra" aria-pressed="${d.partei === "kontra"}">Kontra</button></div></section>
        <section><span class="label">Wer hat gewonnen?</span><div class="chips">${d.active.map((i) => `<button class="chip win pchip" style="${pc(dcols[i])}" data-act="d-winner" data-i="${i}" aria-pressed="${d.winners.includes(i)}">${esc(nm[i])}</button>`).join("")}</div></section>`;
    }
    if (!direkt) {
    h += `<section><label class="label" for="d-tacken">Tacken</label><div class="stepper"><button data-act="d-tstep" data-v="-1" aria-label="Ein Tacken weniger">−</button><input class="input" id="d-tacken" data-d="tacken" type="text" inputmode="numeric" value="${esc(d.tacken)}" placeholder="0" autocomplete="off"><button data-act="d-tstep" data-v="1" aria-label="Ein Tacken mehr">+</button></div>
      <div class="chips">${[1, 2, 3, 4, 5, 6, 8].map((v) => `<button class="chip" data-act="d-tset" data-v="${v}" aria-pressed="${String(d.tacken) === String(v)}">${v}</button>`).join("")}<button class="chip" data-act="d-tset" data-v="0" aria-pressed="${String(d.tacken) === "0"}">Nullspiel</button></div>
      <details class="calc" ${d.calc ? "open" : ""}><summary>Tacken zählen lassen</summary>${(() => { const c = d.calc || { stufe: 0, ans: 0 }; const st = [[1, "keine 90"], [2, "keine 60"], [3, "keine 30"]]; return `<p class="small muted">Gewonnen zählt 1. Tippe an, was die Verlierer nicht geschafft haben und was abgesagt war. Sonderpunkte und „Gegen die Alten“ kommen unten dazu, Schwarz über den Schwarz-Knopf.</p>
        <span class="label">Verlierer hatten</span><div class="chips">${st.map(([v, l]) => `<button class="chip" data-act="d-calc" data-k="stufe" data-v="${v}" aria-pressed="${c.stufe >= v}">${l}</button>`).join("")}</div>
        <span class="label">Abgesagt</span><div class="chips">${st.map(([v, l]) => `<button class="chip" data-act="d-calc" data-k="ans" data-v="${v}" aria-pressed="${c.ans >= v}">${l}</button>`).join("")}</div>
        <p class="small"><b>${d.calc ? `= ${calcTacken(c)} ${plural(calcTacken(c), "Tacken", "Tacken")}` : "Noch nichts angetippt."}</b></p>`; })()}</details></section>`;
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
    }
    h += `<div class="footer"><div class="preview" id="d-prev"></div><div class="row">${d.editIndex != null ? `<button class="btn danger" data-act="del-game">Löschen</button>` : ""}<button class="btn" data-act="close-sheet">Abbrechen</button><button class="btn primary" style="flex:1" data-act="save-game" id="d-save">Speichern</button></div></div>
      </div></div></div>`;
    const keep = root.querySelector(".inner") ? root.querySelector(".inner").scrollTop : 0;
    root.innerHTML = h;
    const inner = root.querySelector(".inner");
    if (inner) inner.scrollTop = keep;
    updatePreview();
  }
  /** Eingabe beim schnellen Spiel: Betrag je Spieler, Bock-Stufe, Bock-Auslöser. */
  function renderSheetSchnell(root, s) {
    const S = QS.normalizeSettings(s.settings), nm = names(s), d = draft, dcols = sessionColors(s);
    const euroMode = S.einheit === "euro", auto = draftLevel(s);
    let h = `<div class="sheet" data-act="sheet-bg"><div class="inner" role="dialog" aria-modal="true" aria-labelledby="sh-t"><div class="wrap">
      <header><h2 id="sh-t">${d.editIndex != null ? `Spiel ${d.editIndex + 1} ändern` : `Spiel ${s.games.length + 1} eintragen`}</h2><button class="iconbtn" data-act="close-sheet" aria-label="Schließen">✕</button></header>
      <section><span class="label">${euroMode ? "Beträge in Euro" : "Punkte"} je Spieler</span>
        <div class="listed">${d.active.map((i) => `<div class="lrow" style="grid-template-columns:minmax(0,1fr) 110px auto"><label for="qv-${i}" class="pn" style="${pc(dcols[i])};justify-self:start">${esc(nm[i])}</label>
          <input class="input numin" id="qv-${i}" data-qv="${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(d.qvals[i] ?? "")}">
          <button class="iconbtn" data-act="qv-sign" data-i="${i}" aria-label="Vorzeichen von ${esc(nm[i])} umdrehen">±</button></div>`).join("")}</div>
        <p class="small muted" id="qv-sum"></p>
        <div class="row"><button class="btn small" data-act="qv-rest">Leeres Feld ausgleichen</button></div>
        <p class="small muted">Mit ± drehst du das Vorzeichen. „Ausgleichen“ füllt das eine leere Feld so, dass die Summe 0 ist.</p></section>`;
    if (S.bock) {
      const opts = [["auto", `Automatisch${auto ? ": " + QS.BOCK_NAMES[auto] : ""}`], ["0", "Kein Bock"]];
      for (let l = 1; l <= S.bockMax; l++) opts.push([String(l), `${QS.BOCK_NAMES[l]} ×${fmtN(Math.pow(S.bockMult, l))}`]);
      const cur = d.bock == null ? "auto" : String(d.bock);
      h += `<section><span class="label">Bock bei diesem Spiel</span><div class="chips">${opts.map(([v, l]) => `<button class="chip" data-act="q-bock" data-v="${v}" aria-pressed="${cur === v}">${esc(l)}</button>`).join("")}</div>
        <label class="row" style="justify-content:space-between"><span>Löst eine Bockrunde aus</span><span class="switch"><input type="checkbox" data-d="qausl" ${d.ausloeser ? "checked" : ""}><span></span></span></label>
        <p class="small muted">Eine Bockrunde hat ${S.bockLaenge || nm.length} Spiele. „Automatisch“ nimmt die Stufe aus der laufenden Bockrunde.</p></section>`;
    }
    h += `<div class="footer"><div class="preview" id="d-prev"></div><div class="row">${d.editIndex != null ? `<button class="btn danger" data-act="del-game">Löschen</button>` : ""}<button class="btn" data-act="close-sheet">Abbrechen</button><button class="btn primary" style="flex:1" data-act="save-game" id="d-save">Speichern</button></div></div>
      </div></div></div>`;
    const keep = root.querySelector(".inner") ? root.querySelector(".inner").scrollTop : 0;
    root.innerHTML = h;
    const inner = root.querySelector(".inner");
    if (inner) inner.scrollTop = keep;
    updatePreview();
  }
  function schnellPreview(s, el) {
    const nm = names(s), S = QS.normalizeSettings(s.settings), g = draftGame(), euroMode = S.einheit === "euro";
    const probs = QS.validateGame(g, nm.length);
    const sv = $("#d-save");
    if (sv) sv.disabled = probs.length > 0;
    const sum = QS.summe(g), se = $("#qv-sum");
    if (se) se.textContent = sum === 0 ? "Summe 0: passt." : `Summe ${euroMode ? euro(Math.round(sum * 100)) : sgn(sum)}. Das geht auch, abgerechnet wird dann gegen den Durchschnitt.`;
    if (probs.length) { el.innerHTML = `<div class="err">${esc(probs[0])}</div>`; return; }
    const level = g.bock == null ? draftLevel(s) : g.bock;
    const r = QS.evalGame(g, S, level);
    const cent = !euroMode && S.centProPunkt;
    el.innerHTML = `${r.mult !== 1 ? `<div class="small" style="color:var(--gold);font-weight:700">${esc(QS.BOCK_NAMES[r.level] || "Bock")}: alles ×${fmtN(r.mult)}</div>` : ""}${g.ausloeser && S.bock ? `<div class="small" style="font-weight:600">Danach kommt eine Bockrunde.</div>` : ""}
      <div class="small">${g.active.map((p) => `${esc(nm[p])} <b class="num ${cls(r.scores[p] || 0)}">${fmtPt(s, r.scores[p] || 0)}${euroMode ? " €" : ""}</b>${cent ? ` <span class="muted num">(${euro((r.scores[p] || 0) * cent)})</span>` : ""}`).join(" · ")}</div>`;
  }
  /** Füllt genau ein leeres Feld so, dass die Summe 0 ist. */
  function schnellRest() {
    const leer = draft.active.filter((p) => String(draft.qvals[p] ?? "").trim() === "");
    if (leer.length !== 1) { toast(leer.length ? "Lass genau ein Feld leer, dann füllt die App es aus." : "Lass ein Feld leer, dann füllt die App es aus."); return; }
    const rest = -draft.active.reduce((a, p) => a + parseNum(draft.qvals[p]), 0);
    draft.qvals[leer[0]] = String(Math.round(rest * 100) / 100).replace(".", ",");
    renderSheet();
  }

  /** Eingabe „Direkt“: Beträge pro Spieler (Doppelkopf und Skat). */
  function direktSection(S, d, nm, dcols, word) {
    const unit = d.dunit === "euro" && S.tackenCent ? "euro" : "tacken";
    return `<section><span class="label">Beträge direkt eintragen</span>
        ${S.tackenCent ? `<div class="seg" role="group" aria-label="Einheit"><button data-act="dv-unit" data-v="tacken" aria-pressed="${unit === "tacken"}">in ${word}</button><button data-act="dv-unit" data-v="euro" aria-pressed="${unit === "euro"}">in Euro</button></div>` : ""}
        <div class="listed">${d.active.map((i) => `<div class="lrow" style="grid-template-columns:minmax(0,1fr) 110px auto"><label for="dv-${i}" class="pn" style="${pc(dcols[i])};justify-self:start">${esc(nm[i])}</label>
          <input class="input numin" id="dv-${i}" data-dv="${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(d.dvals[i] ?? "")}">
          <button class="iconbtn" data-act="dv-sign" data-i="${i}" aria-label="Vorzeichen von ${esc(nm[i])} umdrehen">±</button></div>`).join("")}</div>
        <p class="small muted" id="dv-sum"></p>
        <p class="small muted">Was du hier einträgst, gilt genau so. Bock${word === "Tacken" ? ", Verdoppeln und Faktoren werden" : " und Kontra werden"} nicht angerechnet.</p>
        ${S.bock ? `<label class="row" style="justify-content:space-between"><span>Löst Bock aus</span><span class="switch"><input type="checkbox" data-d="dbock" ${d.dbock ? "checked" : ""}><span></span></span></label>` : ""}</section>`;
  }

  /* ---------- Skat eintragen ---------- */
  function skatKindSeg(d, S) {
    const kinds = [["spiel", "Spiel"]].concat(S.ramsch || (S.bock && S.bockArt !== "bock") ? [["ramsch", "Ramsch"]] : [], [["eingepasst", "Eingepasst"], ["direkt", "Direkt"]]);
    return `<div class="seg big" role="group" aria-label="Spielart">${kinds.map(([k, l]) => `<button data-act="k-kind" data-v="${k}" aria-pressed="${d.kind === k}">${l}</button>`).join("")}</div>`;
  }
  const SUITS = [["karo", "♦", true], ["herz", "♥", true], ["pik", "♠", false], ["kreuz", "♣", false]];
  function skatSheetBody(s, S, nm, d, dcols, level) {
    let h = "";
    if (S.bock && S.bockArt === "beides" && d.kind !== "ramsch") level = 0;
    if (d.editIndex == null && replayOf(s).next.ramschRunde) h += `<div class="banner"><span><b>Ramschrunde.</b> Wer trotzdem ein Spiel ansagt, tippt oben auf „Spiel“.</span></div>`;
    const pchips = (act, sel) => `<div class="chips">${d.active.map((i) => `<button class="chip win pchip" style="${pc(dcols[i])}" data-act="${act}" data-i="${i}" aria-pressed="${sel(i)}">${esc(nm[i])}</button>`).join("")}</div>`;
    const bockChip = level ? `<span class="chip static" style="background:var(--gold);border-color:var(--gold);color:var(--gold-ink)">${DK.BOCK_NAMES[level]} ×${fmtN(Math.pow(S.bockMult, level))}</span>` : "";
    if (d.kind === "direkt") h += direktSection(S, d, nm, dcols, "Punkte");
    else if (d.kind === "eingepasst") h += `<section><p class="muted">Alle haben gepasst. Das Spiel zählt 0, der nächste gibt.${S.bock && S.bockAuto.eingepasst ? " Es löst eine Bockrunde aus." : ""}</p></section>`;
    else if (d.kind === "ramsch") {
      h += `<section><span class="label">Durchmarsch? (einer hat alle Stiche)</span>${pchips("k-dm", (i) => d.durchmarsch === i)}</section>`;
      if (d.durchmarsch == null) {
        h += `<section><span class="label">Wer hat verloren (die meisten Augen)?</span>${pchips("k-verl", (i) => d.verlierer === i)}</section>`;
        if (S.ramschWertung === "augen") h += `<section><label class="label" for="k-augen">Augen des Verlierers</label><input class="input numin" id="k-augen" data-k="augen" inputmode="numeric" autocomplete="off" placeholder="z. B. 72" value="${esc(d.augen)}" style="max-width:140px"></section>`;
      }
      const step = (act, v, label, max) => `<div class="row" style="justify-content:space-between"><span>${label}</span><span class="mini"><button data-act="${act}" data-v="-1" aria-label="Weniger" ${v ? "" : "disabled"}>−</button><span>${v}</span><button data-act="${act}" data-v="1" aria-label="Mehr" ${v >= max ? "disabled" : ""}>+</button></span></div>`;
      if (S.jungfrau || S.schieben || level) h += `<section><span class="label">Verdoppelt?</span>${S.jungfrau ? step("k-jf", d.jungfrau || 0, "Jungfrau (keinen Stich gemacht)", 2) : ""}${S.schieben ? step("k-sb", d.geschoben || 0, "Wie oft geschoben?", 3) : ""}${level ? `<div class="chips">${bockChip}</div>` : ""}</section>`;
    } else {
      const nul = d.typ === "null", grand = d.typ === "grand";
      h += `<section><span class="label">Wer hat gespielt?</span>${pchips("k-decl", (i) => d.declarer === i)}</section>`;
      h += `<section><span class="label">Was wurde gespielt?</span><div class="chips">${SUITS.map(([k, sym, red]) => `<button class="chip suit" data-act="k-typ" data-v="${k}" aria-pressed="${d.typ === k}"><span class="sym ${red ? "red" : ""}" aria-hidden="true">${sym}</span>${SK.TYP_NAMES[k]} <span class="cnt">${SK.GRUND[k]}</span></button>`).join("")}
        <button class="chip" data-act="k-typ" data-v="grand" aria-pressed="${grand}">Grand <span class="cnt">${S.grandWert}</span></button><button class="chip" data-act="k-typ" data-v="null" aria-pressed="${nul}">Null</button></div></section>`;
      if (d.typ && !nul) {
        const max = grand ? 4 : 11;
        h += `<section><span class="label">Spitzen (Buben in Folge)</span><div class="row" style="gap:10px"><div class="seg" role="group" aria-label="Mit oder ohne" style="flex:0 1 180px"><button data-act="k-mit" data-v="1" aria-pressed="${d.mit !== false}">mit</button><button data-act="k-mit" data-v="0" aria-pressed="${d.mit === false}">ohne</button></div>
          <span class="mini"><button data-act="k-sp" data-v="-1" aria-label="Eine Spitze weniger" ${d.spitzen > 1 ? "" : "disabled"}>−</button><span>${d.spitzen}</span><button data-act="k-sp" data-v="1" aria-label="Eine Spitze mehr" ${d.spitzen < max ? "" : "disabled"}>+</button></span></div>
          <p class="small muted">Mit 1: der Kreuz-Bube ist dabei. Ohne 2: Kreuz- und Pik-Bube fehlen.</p></section>`;
      }
      if (d.typ) {
        const flags = nul ? [["hand", "Hand"], ["ouvert", "Ouvert"]] : [["hand", "Hand"], ["schneider", "Schneider"], ["schwarz", "Schwarz"], ["schneiderAngesagt", "Schneider angesagt"], ["schwarzAngesagt", "Schwarz angesagt"], ["ouvert", "Ouvert"]];
        h += `<section><span class="label">Dazu</span><div class="chips">${flags.map(([k, l]) => `<button class="chip" data-act="k-flag" data-f="${k}" aria-pressed="${!!d[k]}">${l}</button>`).join("")}</div>${nul ? "" : `<p class="small muted">Ansagen und ouvert gehen nur aus der Hand. Schneider heißt: höchstens 30 Augen für die Verlierer (auch wenn der Alleinspieler im Schneider bleibt).</p>`}</section>`;
      }
      h += `<section><span class="label">Ergebnis</span><div class="seg" role="group" aria-label="Gewonnen oder verloren"><button data-act="k-won" data-v="1" aria-pressed="${d.won === true}">Gewonnen</button><button data-act="k-won" data-v="0" aria-pressed="${d.won === false}">Verloren</button></div></section>`;
      if (S.ueberreizt) h += `<section><label class="label" for="k-reiz">Gereizt bis (freiwillig)</label><input class="input numin" id="k-reiz" data-k="reiz" inputmode="numeric" autocomplete="off" placeholder="z. B. 18" value="${esc(d.reiz)}" style="max-width:140px"><div class="chips" style="margin-top:8px">${SK.REIZWERTE.map((v) => `<button class="chip" data-act="k-reiz" data-v="${v}" aria-pressed="${String(d.reiz) === String(v)}">${v}</button>`).join("")}</div><p class="small muted">Ist das Spiel weniger wert als gereizt, ist es überreizt und verloren.</p></section>`;
      if (S.kontraRe || level) h += `<section><span class="label">${S.kontraRe ? "Kontra?" : "Bock"}</span>${S.kontraRe ? `<div class="seg" role="group" aria-label="Kontra und Re"><button data-act="k-kontra" data-v="0" aria-pressed="${!d.kontra}">Kein</button><button data-act="k-kontra" data-v="1" aria-pressed="${d.kontra === 1}">Kontra ×2</button><button data-act="k-kontra" data-v="2" aria-pressed="${d.kontra === 2}">Re ×4</button></div>` : ""}${level ? `<div class="chips" style="margin-top:8px">${bockChip}</div>` : ""}</section>`;
    }
    if (S.bock && d.kind !== "direkt") {
      const own = S.bockEigene.filter((b) => b.on);
      h += `<section><span class="label">Löst dieses Spiel eine Bockrunde aus?</span><div class="chips">${own.map((b) => `<button class="chip" data-act="d-bock" data-id="${esc(b.id)}" aria-pressed="${d.bockHand.includes(b.id)}">${esc(b.name)}</button>`).join("")}<button class="chip" data-act="d-bock" data-id="hand" aria-pressed="${d.bockHand.includes("hand")}">Ja, von Hand</button></div>
        <p class="small muted" id="d-auto"></p></section>`;
    }
    return h;
  }
  function newSkatDraft(s, editIndex) {
    const base = { kind: "spiel", declarer: null, typ: null, spitzen: 1, mit: true, won: null, reiz: "", kontra: 0, bockHand: [], verlierer: null, augen: "", jungfrau: 0, geschoben: 0, durchmarsch: null, editIndex: null, dvals: {}, dunit: "tacken" };
    if (editIndex != null) {
      const g = JSON.parse(JSON.stringify(s.games[editIndex]));
      const dvals = {};
      if (g.kind === "direkt") for (const [p, v] of Object.entries(g.direkt || {})) dvals[p] = String(v).replace(".", ",");
      return Object.assign(base, g, { editIndex, dvals, dunit: g.unit || "tacken", dbock: !!g.bock, reiz: g.reiz ? String(g.reiz) : "", augen: g.augen == null ? "" : String(g.augen), bockHand: g.bockHand || [] });
    }
    const rp = replayOf(s);
    const prev = s.games[s.games.length - 1];
    base.active = rp.next.sitting ? rp.next.table.slice() : prev && prev.active.length === 3 && !prev.active.some((i) => rp.next.passiv.includes(i)) ? prev.active.slice() : rp.next.table.slice();
    if (rp.next.ramschRunde) base.kind = "ramsch";
    return base;
  }
  function skatDraftGame(d) {
    const g = JSON.parse(JSON.stringify(d));
    if (g.kind === "direkt") {
      const direkt = {};
      for (const p of g.active) { const v = parseNum(g.dvals[p]); if (v) direkt[p] = v; }
      const dg = { kind: "direkt", active: g.active, direkt, unit: g.dunit === "euro" ? "euro" : "tacken" };
      if (g.dbock) dg.bock = true;
      return dg;
    }
    const out = { kind: g.kind, active: g.active };
    if ((g.bockHand || []).length) out.bockHand = g.bockHand;
    if (g.kind === "eingepasst") return out;
    if (g.kind === "ramsch") {
      if (g.durchmarsch != null) out.durchmarsch = g.durchmarsch;
      else {
        out.verlierer = g.verlierer;
        const a = String(g.augen ?? "").trim();
        out.augen = a === "" ? "" : Number(a);
      }
      if (g.jungfrau) out.jungfrau = g.jungfrau;
      if (g.geschoben) out.geschoben = g.geschoben;
      return out;
    }
    Object.assign(out, { declarer: g.declarer, typ: g.typ });
    if (typeof g.won === "boolean") out.won = g.won;
    const flags = g.typ === "null" ? ["hand", "ouvert"] : ["hand", "schneider", "schneiderAngesagt", "schwarz", "schwarzAngesagt", "ouvert"];
    for (const f of flags) if (g[f]) out[f] = true;
    if (g.typ && g.typ !== "null") { out.spitzen = g.spitzen; if (g.mit === false) out.mit = false; }
    const reiz = Math.round(Number(String(g.reiz ?? "").trim()) || 0);
    if (reiz > 0) out.reiz = reiz;
    if (g.kontra) out.kontra = g.kontra;
    return out;
  }
  function skatPreview(s, el) {
    const nm = names(s), S = SK.normalizeSettings(s.settings), g = skatDraftGame(draft);
    const probs = SK.validateGame(g, nm.length, S);
    const sv = $("#d-save");
    if (sv) sv.disabled = probs.length > 0;
    let level = draftLevel(s);
    if (S.bock && S.bockArt === "beides" && g.kind !== "ramsch") level = 0;
    const pas = draftPassiv(s), sitting = nm.map((_, i) => i).filter((i) => !g.active.includes(i) && !pas.includes(i));
    const r = SK.evalGame(g, S, level, sitting, nm.length - pas.length);
    SK.capGame(r, S);
    const capNote = r.capped && r.capped.length ? `<div class="small" style="color:var(--gold);font-weight:600">${capText(r, S, nm)}</div>` : "";
    const t = S.bock ? SK.bockTriggers(Object.assign({}, g, { bockHand: [] }), S, r) : [];
    const auto = $("#d-auto");
    if (auto) auto.textContent = t.length ? "Automatisch erkannt: " + t.join(", ") : "";
    if (g.kind === "direkt") {
      const se = $("#dv-sum");
      const sum = Math.round(g.active.reduce((a, p) => a + (r.scores[p] || 0), 0) * 100) / 100;
      if (se) se.textContent = S.zahlweise === "kasse" ? (sum === 0 ? "Summe 0: passt." : `Achtung: Summe ${sgn(sum)}, bei „kassiert von jedem“ sollte sie 0 sein.`) : "";
    }
    if (probs.length) { el.innerHTML = `<div class="err">${esc(probs[0])}</div>`; return; }
    const cent = S.centProPunkt;
    const who = `<div class="small">${Object.keys(r.scores).map(Number).sort((a, b) => a - b).map((p) => `${esc(nm[p])} <b class="num ${cls(r.scores[p] || 0)}">${sgn(r.scores[p] || 0)}</b>`).join(" · ")}</div>`;
    if (g.kind === "direkt" || g.kind === "eingepasst") { el.innerHTML = g.kind === "eingepasst" ? `<div class="small">Eingepasst: 0 Punkte, der nächste gibt.</div>` : who; return; }
    const parts = r.parts.map((p) => `${p.label} ×${fmtN(p.mult)}`).join(" · ");
    let line;
    if (g.kind === "ramsch") line = `${r.durchmarsch != null ? "Durchmarsch" : S.ramschWertung === "augen" ? "Ramsch " + fmtN(r.base) + " Augen" : "Ramsch"}${r.mult !== 1 ? ` × ${fmtN(r.mult)} = ${fmtN(r.value)}` : ` = ${fmtN(r.value)}`}`;
    else line = `${esc(SK.gameName(g))}: ${g.typ === "null" ? "" : `${r.stufen} × ${r.grund} = `}${fmtN(r.base)}${r.mult !== 1 ? ` × ${fmtN(r.mult)} = ${fmtN(r.value)}` : ""}`;
    const detail = g.kind === "spiel" && g.typ !== "null" ? `<div class="small muted">Stufen: ${esc(r.teile.join(" + "))}</div>` : "";
    const ue = r.ueberreizt ? `<div class="small" style="color:var(--neg);font-weight:600">Überreizt: gereizt bis ${g.reiz}, das Spiel zählt als verloren mit ${fmtN(r.base)}.</div>` : "";
    const sf = r.sf ? `<div class="small muted">Seeger-Fabian: ${r.sf > 0 ? "+" : "−"}${Math.abs(r.sf)}${!r.won ? ", Gegenspieler bekommen etwas gutgeschrieben" : ""}.</div>` : "";
    el.innerHTML = `${ue}<div class="big"><b>${line}</b>${cent && r.value && S.zahlweise === "kasse" ? `<span class="num small muted">${euro(Math.abs(r.value) * cent)} je Gegenspieler</span>` : ""}</div>${detail}${parts ? `<div class="small muted">${esc(parts)}</div>` : ""}${sf}${who}${capNote}`;
  }

  function updatePreview() {
    const s = current();
    const el = $("#d-prev");
    if (!s || !el || !draft) return;
    if (isSkat(s)) { skatPreview(s, el); return; }
    if (isSchnell(s)) { schnellPreview(s, el); return; }
    const nm = names(s);
    const g = draftGame();
    const S = DK.normalizeSettings(s.settings);
    const probs = DK.validateGame(g, nm.length, S);
    const sv = $("#d-save");
    if (sv) sv.disabled = probs.length > 0;
    const level = draftLevel(s);
    const pas = draftPassiv(s), sitting = nm.map((_, i) => i).filter((i) => !g.active.includes(i) && !pas.includes(i));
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
    const K = kernel(s), KS = K.normalizeSettings(s.settings);
    if (K.validateGame(g, s.players.length, KS).length) return;
    // Gratisabend: abgelaufen oder schon vergeben, dann wird nichts gespeichert
    const why = lockOf(s);
    if (why) { closeSheet(); kaufZeigen(why); return; }
    const probeNeu = KL.probeStarten(LIC, s, Date.now(), KAUF_AKTIV);
    if (probeNeu) licSave();
    if (!isSkat(s) && !isSchnell(s) && g.kind !== "direkt" && g.tacken === "") g.tacken = 0;
    // Überreizt: das Ergebnis steht fest, auch wenn „gewonnen“ angetippt war
    if (isSkat(s) && g.kind === "spiel" && SK.spielwert(g, KS).ueberreizt) g.won = false;
    const idx = draft.editIndex;
    const before = idx != null ? s.games[idx] : null;
    if (idx != null) s.games[idx] = g; else s.games.push(g);
    s.updated = Date.now();
    save();
    closeSheet();
    render();
    const rp = replayOf(s);
    const r = rp.results[idx != null ? idx : rp.results.length - 1];
    if (probeNeu) toast(`Gespeichert. Dein Gratisabend läuft jetzt, ${KL.PROBE_STUNDEN} Stunden lang oder bis ihr ihn beendet.`, { label: "OK", ms: 9000, run: () => {} });
    else toast(idx != null ? "Geändert. Alles ist neu gerechnet." : r && r.triggers.length ? "Gespeichert. Bockrunde kommt!" : "Gespeichert", { label: "Rückgängig", run: () => undoSave(s, g, before) });
  }
  /** Nimmt das gerade gespeicherte Spiel zurück (neues Spiel weg, geändertes Spiel wie vorher). */
  function undoSave(s, g, before) {
    const i = s.games.indexOf(g);
    if (i < 0) return;
    if (before) s.games[i] = before;
    else {
      s.games.splice(i, 1);
      s.bockExtra = (s.bockExtra || []).filter((e) => e.afterGame < i);
    }
    s.updated = Date.now();
    save();
    render();
    toast(before ? "Änderung zurückgenommen" : "Spiel zurückgenommen");
  }
  function deleteGame(s, idx) {
    const why = lockOf(s);
    if (why) { closeSheet(); kaufZeigen(why); return; }
    const removed = s.games.splice(idx, 1)[0];
    s.bockExtra = s.bockExtra.map((e) => (e.afterGame >= idx ? Object.assign({}, e, { afterGame: e.afterGame - 1 }) : e));
    // Sitzordnungs-Wechsel nach dem gelöschten Spiel rücken eins nach vorne (und beim Zurückholen wieder zurück)
    const sitzShift = [];
    s.sitz = (s.sitz || []).map((c) => (c.beforeGame > idx ? (sitzShift.push(c.id), Object.assign({}, c, { beforeGame: c.beforeGame - 1 })) : c));
    s.passiv = (s.passiv || []).map((c) => (c.beforeGame > idx ? (sitzShift.push(c.id), Object.assign({}, c, { beforeGame: c.beforeGame - 1 })) : c));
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
      const rp = replayOf(s);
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
    const jump = e.target.closest("[data-jump]");
    if (jump) {
      e.preventDefault();
      const t = document.getElementById(jump.dataset.jump);
      if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act;
    const s = current();
    if (a === "sheet-bg") { if (e.target === el) closeSheetSoft(); return; }
    if (armed && a !== armed && el.dataset.arm !== armed && !(a === "restore" && armed === "restore-" + el.dataset.i)) armed = null;
    const d = draft;
    // Änderungen an einem gesperrten Abend (Gratisabend vorbei, Beispielabend ohne Vollversion) führen zur Kaufseite
    const AENDERT_ABEND = ["new-game", "edit-game", "save-game", "del-game", "reopen", "start-edit", "start-save", "bock-add", "bock-del", "bock-undo", "sitz-edit", "sitz-save", "rules-from-default", "vl-session", "pv-aus", "pv-ein", "pv-abr", "pv-undo"];
    if (route === "abend" && s && (AENDERT_ABEND.includes(a) || ((a === "list-add" || a === "list-del") && el.dataset.scope === "abend")) && guard(s)) return;
    if (a === "defaults-to-session" && guard(DATA.sessions[el.dataset.id])) return;
    if (s && a.startsWith("pv-")) ensurePv(s);
    switch (a) {
      case "demo": makeDemo(); break;
      case "neu-schnell": initNeu("schnell"); go("neu"); break;
      case "neu-einheit": neu.einheit = el.dataset.v === "euro" ? "euro" : "punkte"; render(); break;
      case "kauf-zeigen": kaufZeigen(s ? lockOf(s) : null); break;
      case "kauf-kaufen": kaufen(); break;
      case "kauf-restore": kaufWiederherstellen(); break;
      case "qv-sign": { const i = +el.dataset.i; d.qvals[i] = flipSign(d.qvals[i]); renderSheet(); break; }
      case "qv-rest": schnellRest(); break;
      case "q-bock": d.bock = el.dataset.v === "auto" ? null : +el.dataset.v; renderSheet(); break;
      case "show-all": showAllSessions = true; render(); break;
      case "neu-add": addPlayer(el.dataset.name); render(); break;
      case "neu-del": { const i = +el.dataset.i; neu.players.splice(i, 1); if (neu.startDealer === i) neu.startDealer = 0; else if (neu.startDealer > i) neu.startDealer--; render(); break; }
      case "neu-up": { const i = +el.dataset.i; if (i > 0) { [neu.players[i - 1], neu.players[i]] = [neu.players[i], neu.players[i - 1]]; if (neu.startDealer === i) neu.startDealer = i - 1; else if (neu.startDealer === i - 1) neu.startDealer = i; } render(); break; }
      case "neu-dealer": neu.startDealer = +el.dataset.i; render(); break;
      case "neu-start": if (!KL.istVoll(LIC, KAUF_AKTIV) && LIC.probe) { kaufZeigen("kauf"); break; } startAbend(); break;
      case "neu-game": neu.game = ["skat", "schnell"].includes(el.dataset.v) ? el.dataset.v : "doppelkopf"; neu.vorlage = ""; render(); break;
      case "set-game": setGame = el.dataset.v === "skat" ? "skat" : "doppelkopf"; render(); break;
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
      case "sitz-edit": { const rp = replayOf(s); sitzEdit = { order: rp.next.order.slice(), dealer: rp.next.dealer }; render(); break; }
      case "sitz-cancel": sitzEdit = null; render(); break;
      case "sitz-up": { const k = +el.dataset.k, o = sitzEdit.order; if (k > 0) [o[k - 1], o[k]] = [o[k], o[k - 1]]; render(); break; }
      case "sitz-dealer": sitzEdit.dealer = +el.dataset.p; render(); break;
      case "sitz-save": saveSitz(s); break;
      case "tab": tab = el.dataset.tab; render(); break;
      case "new-game": openSheet(null); break;
      case "edit-game": openSheet(+el.dataset.i); break;
      case "close-sheet": closeSheet(); break;
      case "close":
        // Den Gratisabend zu beenden ist endgültig: erst nachfragen
        if (KL.istProbe(LIC, s, KAUF_AKTIV) && armed !== "close") { armed = "close"; tab = "stand"; render(); break; }
        armed = null;
        s.closed = true; s.updated = Date.now(); save({ snapshot: true }); tab = "abrechnung"; render(); toast(`${isSchnell(s) ? "Spiel" : "Abend"} beendet. Hier ist die Abrechnung.`); break;
      case "reopen": s.closed = false; s.updated = Date.now(); save(); render(); break;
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
      case "share-img": shareImage(s); break;
      case "share": { const rp = replayOf(s); shareText(s.name, resultText(s, rp, names(s))); break; }
      case "copy": { const rp = replayOf(s); copyText(resultText(s, rp, names(s))); break; }
      case "rules-from-default": {
        if (armed !== "rules-from-default") { armed = "rules-from-default"; render(); break; }
        armed = null;
        const old = s.settings;
        defaultsToSession(s);
        render();
        toast("Standardregeln übernommen, alle Spiele neu gerechnet", { label: "Rückgängig", run: () => { s.settings = old; touchScope("abend"); render(); } });
        break;
      }
      case "rules-to-default": {
        const key = isSkat(s) ? "skatDefaults" : isSchnell(s) ? "schnellDefaults" : "defaults", old = DATA[key];
        DATA[key] = JSON.parse(JSON.stringify(s.settings));
        save();
        toast(`Als Standard für ${isSchnell(s) ? "schnelle Spiele" : GAME_NAMES[gameOf(s)]} gespeichert`, { label: "Rückgängig", run: () => { DATA[key] = old; save(); render(); } });
        break;
      }
      case "vl-default": {
        const game = el.dataset.game === "skat" ? "skat" : "doppelkopf", v = findVorlage(game, el.dataset.id);
        if (!v) break;
        const key = game === "skat" ? "skatDefaults" : "defaults", old = DATA[key];
        DATA[key] = vorlageSettings(v, { wachHalten: old.wachHalten, notiz: v.settings.notiz });
        save(); render();
        toast(`„${v.name}“ ist jetzt dein Standard für neue ${GAME_NAMES[game]}-Abende`, { label: "Rückgängig", run: () => { DATA[key] = old; save(); render(); } });
        break;
      }
      case "vl-del": {
        const ak = el.dataset.arm;
        if (armed !== ak) { armed = ak; render(); break; }
        armed = null;
        const k = DATA.vorlagen.findIndex((v) => v.id === el.dataset.id);
        if (k < 0) break;
        const [v] = DATA.vorlagen.splice(k, 1);
        save(); render();
        toast(`Vorlage „${v.name}“ gelöscht`, { label: "Rückgängig", run: () => { DATA.vorlagen.splice(Math.min(k, DATA.vorlagen.length), 0, v); save(); render(); } });
        break;
      }
      case "vl-session": {
        const v = findVorlage(gameOf(s), el.dataset.id);
        if (!v) break;
        const ak = el.dataset.arm;
        if (armed !== ak) { armed = ak; render(); break; }
        armed = null;
        const old = s.settings;
        s.settings = vorlageSettings(v, kernel(s).normalizeSettings(old));
        s.updated = Date.now();
        save({ snapshot: true }); render();
        toast(`Vorlage „${v.name}“ gilt jetzt für diesen Abend, alle Spiele neu gerechnet`, { label: "Rückgängig", run: () => { s.settings = old; touchScope("abend"); render(); } });
        break;
      }
      case "pv-aus": case "pv-ein": {
        const p = +el.dataset.p, aktiv = a === "pv-ein", B = s.games.length, nm = names(s);
        if (!(p >= 0 && p < s.players.length)) break;
        const P = DK.passivAt(s);
        if (!aktiv && s.players.length - P.length - 1 < minAktiv(s)) { toast(`Es müssen mindestens ${minAktiv(s)} weiterspielen.`); break; }
        const old = s.passiv.slice();
        // Vor demselben Spiel hebt sich Hin und Zurück auf
        let k = -1;
        s.passiv.forEach((e, j) => { if (e.p === p && e.beforeGame === B) k = j; });
        if (k >= 0 && !!s.passiv[k].aktiv !== aktiv) s.passiv.splice(k, 1);
        else s.passiv.push({ id: DK.uid(), p, beforeGame: B, aktiv });
        s.updated = Date.now();
        save({ snapshot: true }); render();
        toast(aktiv ? `${nm[p]} ist ab Spiel ${B + 1} wieder dabei` : `${nm[p]} hat aufgehört und spielt ab Spiel ${B + 1} nicht mehr mit`, { label: "Rückgängig", run: () => { s.passiv = old; s.updated = Date.now(); save(); render(); } });
        break;
      }
      case "pv-abr": {
        const p = +el.dataset.p, ak = el.dataset.arm;
        if (KL.istProbe(LIC, s, KAUF_AKTIV)) { toast("Beim Gratisabend geht das Abrechnen erst nach dem Beenden."); break; }
        if (armed !== ak) { armed = ak; render(); break; }
        armed = null;
        const rp = replayOf(s), z = DK.vorabZahlungen(offenOf(s, rp), p);
        if (!z.length) { render(); toast("Da ist nichts offen."); break; }
        const x = { id: DK.uid(), p, ts: Date.now(), nach: s.games.length, zahlungen: z };
        s.abgerechnet.push(x);
        s.updated = Date.now();
        save({ snapshot: true }); render();
        toast(`${names(s)[p]} ist abgerechnet`, { label: "Rückgängig", run: () => { s.abgerechnet = s.abgerechnet.filter((y) => y !== x); s.updated = Date.now(); save(); render(); } });
        break;
      }
      case "pv-undo": {
        const k = s.abgerechnet.findIndex((x) => x.id === el.dataset.id);
        if (k < 0) break;
        const [x] = s.abgerechnet.splice(k, 1);
        s.updated = Date.now();
        save({ snapshot: true }); render();
        toast("Vorab-Abrechnung zurückgenommen", { label: "Rückgängig", run: () => { s.abgerechnet.splice(Math.min(k, s.abgerechnet.length), 0, x); save(); render(); } });
        break;
      }
      case "list-add": {
        const S = scopeSettings(el.dataset.scope), k = el.dataset.list;
        const item = { id: DK.uid(), name: k === "faktoren" ? "Neuer Faktor" : k === "zusatz" ? "Neuer Begriff" : "Neuer Auslöser", on: true };
        if (k === "faktoren") item.mult = 2;
        if (k === "zusatz") item.tacken = 1;
        S[k].push(item);
        touchScope(el.dataset.scope);
        render();
        askForSession(el.dataset.scope, k);
        const inp = document.querySelector(`[data-list="${k}"][data-i="${S[k].length - 1}"][data-f="name"]`);
        if (inp) { inp.focus(); inp.select(); }
        break;
      }
      case "list-del": { const S = scopeSettings(el.dataset.scope); S[el.dataset.list].splice(+el.dataset.i, 1); touchScope(el.dataset.scope); render(); askForSession(el.dataset.scope, el.dataset.list); break; }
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
      case "foto-gross": fotoGross(el.dataset.id); break;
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
      case "restore": {
        // Ersetzt den ganzen Stand: erst nachfragen
        const key = "restore-" + el.dataset.i;
        if (armed !== key) { armed = key; render(); toast("Der aktuelle Stand wird ersetzt. Er landet vorher selbst in den Sicherungen."); break; }
        armed = null;
        const b = backups()[+el.dataset.i];
        if (b) importJSON(b.data);
        break;
      }
      // Eingabe-Blatt
      case "d-kind": d.kind = el.dataset.v; renderSheet(); break;
      case "d-schwarz": d.schwarz = !d.schwarz; renderSheet(); break;
      case "d-soloart": d.soloArt = d.soloArt === el.dataset.v ? null : el.dataset.v; renderSheet(); break;
      case "d-calc": {
        const c = (d.calc = d.calc || { stufe: 0, ans: 0 }), k = el.dataset.k, v = +el.dataset.v;
        c[k] = c[k] === v ? v - 1 : v; // nochmal tippen nimmt die Stufe zurück
        if (c.ans > c.stufe && k === "stufe") c.ans = c.stufe;
        d.tacken = String(calcTacken(c));
        renderSheet();
        break;
      }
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
        const i = +el.dataset.i, size = isSkat(s) ? 3 : 4;
        if (!d.active.includes(i) && draftPassiv(s).includes(i)) { toast(`${names(s)[i]} hat aufgehört.`); break; }
        if (d.active.includes(i)) {
          d.active = d.active.filter((x) => x !== i);
          if (d.winners) d.winners = d.winners.filter((x) => x !== i);
          for (const k of ["soloist", "declarer", "verlierer", "durchmarsch"]) if (d[k] === i) d[k] = null;
        }
        else if (d.active.length < size) d.active = d.active.concat(i).sort((x, y) => x - y);
        else toast(`Es spielen immer genau ${size}. Nimm zuerst jemanden heraus.`);
        renderSheet();
        break;
      }
      case "d-tstep": { const v = Math.max(0, (Math.round(Number(d.tacken)) || 0) + +el.dataset.v); d.tacken = String(v); d.calc = null; renderSheet(); break; }
      case "d-tset": d.tacken = el.dataset.v; d.calc = null; renderSheet(); break;
      case "d-zus": { const id = el.dataset.id; d.zusatz[id] = Math.min(9, (d.zusatz[id] || 0) + 1); renderSheet(); break; }
      case "d-zus-reset": d.zusatz = {}; renderSheet(); break;
      case "d-free": d.zusatzFrei = Math.max(-20, Math.min(20, (d.zusatzFrei || 0) + +el.dataset.v)); renderSheet(); break;
      case "d-dopp": { const max = DK.dopplungsStufen(DK.normalizeSettings(s.settings)).length; d.dopplungen = Math.max(0, Math.min(max, (d.dopplungen || 0) + +el.dataset.v)); renderSheet(); break; }
      case "d-fak": { const id = el.dataset.id; d.faktoren = d.faktoren.includes(id) ? d.faktoren.filter((x) => x !== id) : d.faktoren.concat(id); renderSheet(); break; }
      case "d-bock": { const id = el.dataset.id; d.bockHand = d.bockHand.includes(id) ? d.bockHand.filter((x) => x !== id) : d.bockHand.concat(id); renderSheet(); break; }
      // Skat eintragen
      case "k-kind": d.kind = el.dataset.v; renderSheet(); break;
      case "k-decl": d.declarer = +el.dataset.i; renderSheet(); break;
      case "k-typ": {
        d.typ = el.dataset.v;
        if (d.typ === "grand") d.spitzen = Math.min(d.spitzen || 1, 4);
        if (d.typ === "null") for (const f of ["schneider", "schneiderAngesagt", "schwarz", "schwarzAngesagt"]) d[f] = false;
        renderSheet();
        break;
      }
      case "k-mit": d.mit = el.dataset.v === "1"; renderSheet(); break;
      case "k-sp": d.spitzen = Math.max(1, Math.min(d.typ === "grand" ? 4 : 11, (d.spitzen || 1) + +el.dataset.v)); renderSheet(); break;
      case "k-flag": {
        const f = el.dataset.f, on = !d[f], nul = d.typ === "null";
        d[f] = on;
        if (!nul) {
          // Ansagen und ouvert gibt es nur aus der Hand; Schwarz schließt Schneider ein
          if (on && ["schneiderAngesagt", "schwarzAngesagt", "ouvert"].includes(f)) d.hand = true;
          if (on && f === "schwarzAngesagt") d.schneiderAngesagt = true;
          if (on && f === "schwarz") d.schneider = true;
          if (!on && f === "hand") d.schneiderAngesagt = d.schwarzAngesagt = d.ouvert = false;
          if (!on && f === "schneider") d.schwarz = false;
          if (!on && f === "schneiderAngesagt") d.schwarzAngesagt = d.ouvert = false;
          if (!on && f === "schwarzAngesagt") d.ouvert = false;
          if (on && f === "ouvert") d.schneiderAngesagt = d.schwarzAngesagt = true;
        }
        renderSheet();
        break;
      }
      case "k-won": d.won = el.dataset.v === "1"; renderSheet(); break;
      case "k-reiz": d.reiz = String(d.reiz) === el.dataset.v ? "" : el.dataset.v; renderSheet(); break;
      case "k-kontra": d.kontra = +el.dataset.v; renderSheet(); break;
      case "k-verl": d.verlierer = +el.dataset.i; renderSheet(); break;
      case "k-dm": { const i = +el.dataset.i; d.durchmarsch = d.durchmarsch === i ? null : i; renderSheet(); break; }
      case "k-jf": d.jungfrau = Math.max(0, Math.min(2, (d.jungfrau || 0) + +el.dataset.v)); renderSheet(); break;
      case "k-sb": d.geschoben = Math.max(0, Math.min(3, (d.geschoben || 0) + +el.dataset.v)); renderSheet(); break;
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
      const skatCtx = el.dataset.sv === "neu" ? neu.game === "skat" : isSkat(current());
      if (sumEl && vals && !skatCtx) sumEl.textContent = startSumText(unit, vals, n);
      return;
    }
    if (el.dataset.k && draft) {
      const v = el.value.replace(/[^0-9]/g, "").slice(0, 3);
      if (el.value !== v) el.value = v;
      draft[el.dataset.k] = v;
      updatePreview();
      return;
    }
    if (el.dataset.dv != null && draft) { draft.dvals[+el.dataset.dv] = el.value; updatePreview(); return; }
    if (el.dataset.qv != null && draft) { draft.qvals[+el.dataset.qv] = el.value; updatePreview(); return; }
    if (el.dataset.d === "tacken") { draft.calc = null; draft.tacken = el.value.replace(/[^0-9]/g, "").slice(0, 4); if (el.value !== draft.tacken) el.value = draft.tacken; updatePreview(); document.querySelectorAll('[data-act="d-tset"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === draft.tacken))); }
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
    if (el.dataset.d === "qausl") { draft.ausloeser = el.checked; updatePreview(); return; }
    if (el.dataset.neu === "vorlage" && neu) { neu.vorlage = el.value; render(); return; }
    if (el.dataset.vorlage) {
      const v = DATA.vorlagen.find((x) => x.id === el.dataset.vorlage);
      if (!v) return;
      const name = el.value.trim().replace(/\s+/g, " ").slice(0, 40);
      const dup = DATA.vorlagen.some((x) => x !== v && x.game === v.game && x.name.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === HAUS_NAME[v.game].toLowerCase();
      if (!name || dup) { el.value = v.name; toast(name ? "Diesen Namen gibt es schon" : "Der Name darf nicht leer sein"); return; }
      v.name = name;
      save();
      toast("Umbenannt");
      return;
    }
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
      askForSession(el.dataset.scope, el.dataset.list);
      return;
    }
    if ((el.dataset.set || el.dataset.list) && el.dataset.scope === "abend" && guard(current())) return;
    if (el.dataset.set && el.dataset.scope) {
      const S = scopeSettings(el.dataset.scope);
      if (!S) return;
      const key = el.dataset.set;
      let v;
      if (el.type === "checkbox") v = el.checked;
      else if (el.dataset.num) { v = Number(el.value.replace(",", ".")); if (!isFinite(v) || v < 0) { toast("Bitte eine Zahl eintragen"); render(); return; } }
      else v = el.value;
      if (key.includes(".")) { const [a, b] = key.split("."); S[a][b] = v; } else S[key] = v;
      Object.assign(S, scopeKernel(el.dataset.scope).normalizeSettings(S));
      touchScope(el.dataset.scope);
      if (key !== "notiz") render();
      if (key !== "notiz" && key !== "wachHalten") askForSession(el.dataset.scope, key.split(".")[0]);
    }
  });

  document.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.dataset.form === "vorlage") {
      const scope = e.target.dataset.scope, inp = e.target.querySelector("input");
      const S = scopeSettings(scope);
      if (!S) return;
      const game = scope === "abend" ? gameOf(current()) : scope === "skat" ? "skat" : "doppelkopf";
      if (game === "schnell") return;
      saveVorlage(game, S, inp ? inp.value : "");
      return;
    }
    if (e.target.dataset.form === "addplayer") {
      addPlayer($("#neu-new").value);
      render();
      setTimeout(() => { const i = $("#neu-new"); if (i) i.focus(); }, 0);
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && draft) closeSheetSoft(); });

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
  licInit();
  parseHash();
  render();
  requestPersist();
  nativeRestore();
  // Ohne Vollversion den Store im Hintergrund fragen: Preis laden, Käufe von früher erkennen
  if (KAUF_AKTIV && !LIC.voll && !LIC.bestand) setTimeout(kaufInit, 1500);
})();
