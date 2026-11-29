/*
 * Kreuzdame – Rechenkern für Skat
 * Reine Funktionen ohne Zugriff auf DOM oder Speicher, wie logic.js (Doppelkopf).
 * Läuft im Browser (globalThis.SK) und in Node (require) für die Tests.
 *
 * Ein Skat-Abend ist ein Abend mit session.game === "skat". Am Tisch spielen immer drei,
 * bei 4 bis 7 Spielern setzen die übrigen aus (der Geber und, wer nicht rechts von ihm sitzt).
 */
(function (root) {
  "use strict";
  const DK = root.DK || (typeof require === "function" ? require("./logic.js") : null);

  const GRUND = { karo: 9, herz: 10, pik: 11, kreuz: 12, grand: 24 };
  const TYP_NAMES = { karo: "Karo", herz: "Herz", pik: "Pik", kreuz: "Kreuz", grand: "Grand", null: "Null" };
  const NULL_WERTE = [23, 35, 46, 59]; // Null, Null Hand, Null ouvert, Null ouvert Hand
  const BOCK_NAMES = ["", "Bock", "Doppelbock", "Dreifachbock", "Vierfachbock"];
  const AUTO_TRIGGERS = {
    kontra: "Kontra gegeben",
    grandHand: "Grand Hand",
    schneiderVerloren: "Spiel mit Schneider verloren",
    eingepasst: "Eingepasst",
  };
  const MIN_SPIELER = 3, MAX_SPIELER = 7;
  /** Übliche Reizwerte zum Antippen. */
  const REIZWERTE = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72];

  function defaultSettings() {
    return {
      // Tisch
      showDealer: true,
      aussetzen: "geber", // geber | manuell
      geplanteRunden: 0,
      wachHalten: true,
      // Geld
      centProPunkt: 1,
      limitEuro: 0, // Höchstbetrag (0 = kein Limit)
      limitModus: "abend", // abend | spiel – pro Spiel: je Gegenspieler höchstens das Limit
      zahlweise: "liste", // liste (nur der Alleinspieler schreibt) | kasse (Alleinspieler kassiert von jedem Gegner)
      abrechnung: "differenz", // differenz (jeder zahlt jedem die Differenz) | durchschnitt (gegen den Durchschnitt)
      aussetzerZahlen: true, // bei "kasse": Aussetzer zahlen und kassieren mit
      // Wertung
      seegerFabian: true, // +50 gewonnen, −50 verloren, Gegenspieler bekommen 40 (3 Spieler) bzw. 30 (ab 4)
      sfGewonnen: 50,
      sfVerloren: 50,
      sfGegner3: 40,
      sfGegner4: 30,
      verlorenFaktor: 2, // verlorenes Spiel zählt doppelt
      handVerlorenEinfach: false, // verlorenes Handspiel zählt nur einfach
      grandWert: 24,
      ueberreizt: true, // Reizwert eintragen können, Überreizen erkennen
      kontraRe: true, // Kontra ×2, Re ×4
      // Ramsch
      ramsch: false,
      ramschWertung: "augen", // augen (Verlierer bekommt seine Augen minus) | fest
      ramschFest: 20,
      jungfrau: true, // wer keinen Stich macht, verdoppelt
      schieben: true, // jedes Schieben verdoppelt
      durchmarschWert: 120,
      // Bock
      bock: false,
      bockMult: 2,
      bockMax: 2,
      bockModus: "stapeln", // stapeln | anhaengen
      bockArt: "bock", // bock (Spiele zählen mehr) | ramsch (Ramschrunde statt Bockrunde) | beides (Ramschrunde, Ramsch zählt mehr)
      bockProSpiel: "eine", // eine | jeder
      bockAuto: { kontra: true, grandHand: false, schneiderVerloren: false, eingepasst: false },
      bockEigene: [{ id: "spaltarsch", name: "60:60 (Spaltarsch)", on: true }],
      notiz: "",
    };
  }

  function num(v, min, max, fallback) {
    const n = Number(String(v).replace(",", "."));
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);

  /** Füllt fehlende Felder auf, ohne vorhandene Listen zu überschreiben. */
  function normalizeSettings(s) {
    const d = defaultSettings();
    const out = Object.assign({}, d, s && typeof s === "object" ? s : {});
    out.bockAuto = Object.assign({}, d.bockAuto, (s && s.bockAuto) || {});
    if (!Array.isArray(out.bockEigene)) out.bockEigene = d.bockEigene;
    out.bockEigene = out.bockEigene.filter((x) => x && x.id && typeof x.name === "string");
    out.aussetzen = oneOf(out.aussetzen, ["geber", "manuell"], "geber");
    out.zahlweise = oneOf(out.zahlweise, ["liste", "kasse"], "liste");
    out.abrechnung = oneOf(out.abrechnung, ["differenz", "durchschnitt"], "differenz");
    out.ramschWertung = oneOf(out.ramschWertung, ["augen", "fest"], "augen");
    out.bockModus = oneOf(out.bockModus, ["stapeln", "anhaengen"], "stapeln");
    out.bockProSpiel = oneOf(out.bockProSpiel, ["eine", "jeder"], "eine");
    out.bockArt = oneOf(out.bockArt, ["bock", "ramsch", "beides"], "bock");
    out.limitModus = oneOf(out.limitModus, ["abend", "spiel"], "abend");
    out.centProPunkt = num(out.centProPunkt, 0, 1000, d.centProPunkt);
    out.limitEuro = num(out.limitEuro, 0, 100000, 0);
    out.verlorenFaktor = Number(out.verlorenFaktor) === 1 ? 1 : 2;
    out.grandWert = Number(out.grandWert) === 20 ? 20 : 24;
    for (const k of ["sfGewonnen", "sfVerloren", "sfGegner3", "sfGegner4"]) out[k] = Math.round(num(out[k], 0, 500, d[k]));
    out.ramschFest = Math.round(num(out.ramschFest, 0, 1000, d.ramschFest));
    out.durchmarschWert = Math.round(num(out.durchmarschWert, 0, 1000, d.durchmarschWert));
    out.bockMult = num(out.bockMult, 1, 10, 2);
    out.bockMax = Math.round(num(out.bockMax, 1, 4, 2));
    out.geplanteRunden = Math.round(num(out.geplanteRunden, 0, 99, 0));
    for (const k of ["showDealer", "wachHalten", "aussetzerZahlen", "seegerFabian", "handVerlorenEinfach", "ueberreizt", "kontraRe", "ramsch", "jungfrau", "schieben", "bock"]) out[k] = !!out[k];
    out.notiz = typeof out.notiz === "string" ? out.notiz.slice(0, 2000) : "";
    // Gleiche Namen wie bei Doppelkopf, damit Stand, Spielblock und Abrechnung beides anzeigen können
    out.tackenCent = out.centProPunkt;
    return out;
  }

  /** Die drei Spieler am Tisch, wenn der Geber gibt: die drei links von ihm. Bei 3 Spielern alle. */
  function tableFor(dealer, n, order) {
    const o = order || Array.from({ length: n }, (_, i) => i);
    if (n <= 3) return o.slice().sort((a, b) => a - b);
    const k = o.indexOf(dealer);
    return [1, 2, 3].map((x) => o[(k + x) % n]).sort((a, b) => a - b);
  }
  /** Wer setzt aus? null = von Hand wählen. */
  function sitOut(dealer, n, S, order) {
    if (n <= 3) return [];
    if (S.aussetzen === "manuell") return null;
    const o = order && order.length === n ? order : Array.from({ length: n }, (_, i) => i);
    const t = tableFor(dealer, n, o);
    return o.filter((i) => !t.includes(i)).sort((a, b) => a - b);
  }

  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

  /**
   * Spielwert eines Spiels (Farbspiel, Grand oder Null) vor Verloren-Faktor, Kontra und Bock.
   * Liefert { wert, grund, stufen, won, ueberreizt, teile }.
   */
  function spielwert(g, S) {
    const typ = g.typ;
    let won = g.won === true;
    if (typ === "null") {
      const idx = (g.hand ? 1 : 0) + (g.ouvert ? 2 : 0);
      let wert = NULL_WERTE[idx];
      const teile = ["Null" + (g.ouvert ? " ouvert" : "") + (g.hand ? " Hand" : "")];
      let ueberreizt = false;
      const reiz = Math.round(Number(g.reiz) || 0);
      if (S.ueberreizt && reiz > wert) {
        ueberreizt = true;
        won = false;
        wert = NULL_WERTE.find((v) => v >= reiz) || reiz;
      }
      return { wert, grund: wert, stufen: 1, won, ueberreizt, teile };
    }
    const grund = typ === "grand" ? S.grandWert : GRUND[typ] || 0;
    const sp = clampInt(g.spitzen, 1, typ === "grand" ? 4 : 11);
    const schwarzAng = !!(g.schwarzAngesagt || g.ouvert);
    const schneiderAng = !!(g.schneiderAngesagt || schwarzAng);
    const schwarz = !!g.schwarz;
    const schneider = !!(g.schneider || schwarz);
    const teile = [`${g.mit === false ? "ohne" : "mit"} ${sp}`, "Spiel 1"];
    let stufen = sp + 1;
    if (g.hand) { stufen++; teile.push("Hand 1"); }
    if (schneider || schneiderAng) { stufen++; teile.push("Schneider 1"); }
    if (schneiderAng) { stufen++; teile.push("angesagt 1"); }
    if (schwarz || schwarzAng) { stufen++; teile.push("Schwarz 1"); }
    if (schwarzAng) { stufen++; teile.push("angesagt 1"); }
    if (g.ouvert) { stufen++; teile.push("ouvert 1"); }
    let wert = grund * stufen;
    let ueberreizt = false;
    const reiz = Math.round(Number(g.reiz) || 0);
    if (S.ueberreizt && reiz > wert && grund) {
      ueberreizt = true;
      won = false;
      wert = Math.ceil(reiz / grund) * grund;
    }
    return { wert, grund, stufen, won, ueberreizt, teile };
  }

  /** Direkt eingetragene Werte (Punkte oder Euro) in Punkten je Spieler. */
  function direktScores(g, S) {
    const scores = {};
    const cent = Number(S.centProPunkt) || 0;
    const f = g.unit === "euro" && cent ? 100 / cent : 1;
    for (const p of g.active || []) {
      const v = Number((g.direkt || {})[p]) || 0;
      scores[p] = Math.round(v * f * 100) / 100;
    }
    return scores;
  }

  /**
   * Bewertet ein Spiel.
   * g.kind: "spiel" | "ramsch" | "eingepasst" | "direkt"
   * spiel:  { active:[3], declarer, typ, spitzen, mit, hand, schneider, schneiderAngesagt, schwarz,
   *           schwarzAngesagt, ouvert, won, reiz, kontra (0|1|2), bockHand:[id] }
   * ramsch: { active:[3], verlierer, augen, jungfrau (0–2), geschoben (0–3), durchmarsch (Spieler oder null) }
   * n: Spieler am ganzen Tisch (für Seeger-Fabian 40 oder 30), sitting: Aussetzer.
   */
  function evalGame(g, S, level, sitting, n) {
    const active = g.active || [];
    const scores = {};
    const parts = [];
    const bockM = level > 0 ? Math.pow(Number(S.bockMult) || 2, level) : 1;
    const bockPart = () => { if (level > 0) parts.push({ label: BOCK_NAMES[level] || "Bock", mult: bockM }); };
    if (g.kind === "direkt") return { kind: "direkt", direkt: true, base: 0, mult: 1, value: 0, parts, scores: direktScores(g, S) };
    if (g.kind === "eingepasst") {
      for (const p of active) scores[p] = 0;
      return { kind: "eingepasst", base: 0, mult: 1, value: 0, parts, scores };
    }
    const kasse = S.zahlweise === "kasse";
    if (g.kind === "ramsch") {
      let mult = 1;
      const jf = S.jungfrau ? clampInt(g.jungfrau, 0, 2) : 0;
      const sb = S.schieben ? clampInt(g.geschoben, 0, 3) : 0;
      if (jf) { mult *= Math.pow(2, jf); parts.push({ label: jf === 1 ? "Jungfrau" : "2× Jungfrau", mult: Math.pow(2, jf) }); }
      if (sb) { mult *= Math.pow(2, sb); parts.push({ label: sb === 1 ? "geschoben" : `${sb}× geschoben`, mult: Math.pow(2, sb) }); }
      bockPart();
      mult *= bockM;
      const dm = active.includes(g.durchmarsch) ? g.durchmarsch : null;
      if (dm != null) {
        const value = S.durchmarschWert * mult;
        for (const p of active) scores[p] = 0;
        if (kasse) { for (const p of active) if (p !== dm) scores[p] = -value; scores[dm] = value * (active.length - 1); }
        else scores[dm] = value;
        return { kind: "ramsch", base: S.durchmarschWert, mult, value, parts, scores, durchmarsch: dm, declarer: dm, won: true };
      }
      const base = S.ramschWertung === "fest" ? S.ramschFest : clampInt(g.augen, 0, 120);
      const value = base * mult;
      const v = g.verlierer;
      for (const p of active) scores[p] = 0;
      if (active.includes(v)) {
        if (kasse) { for (const p of active) if (p !== v) scores[p] = value; scores[v] = -value * (active.length - 1); }
        else scores[v] = -value;
      }
      return { kind: "ramsch", base, mult, value, parts, scores, declarer: v, won: false };
    }
    // Farbspiel, Grand, Null
    const sw = spielwert(g, S);
    let mult = 1;
    if (!sw.won) {
      const f = S.handVerlorenEinfach && g.hand ? 1 : S.verlorenFaktor;
      if (f !== 1) { mult *= f; parts.push({ label: "verloren", mult: f }); }
    }
    const k = S.kontraRe ? clampInt(g.kontra, 0, 2) : 0;
    if (k) { mult *= Math.pow(2, k); parts.push({ label: k === 1 ? "Kontra" : "Kontra und Re", mult: Math.pow(2, k) }); }
    bockPart();
    mult *= bockM;
    const value = sw.wert * mult;
    const d = g.declarer;
    for (const p of active) scores[p] = 0;
    let sf = null;
    const sfScores = {};
    if (kasse) {
      let opp = active.filter((p) => p !== d);
      if (S.aussetzerZahlen && sitting && sitting.length) opp = opp.concat(sitting);
      for (const p of opp) scores[p] = sw.won ? -value : value;
      scores[d] = (sw.won ? 1 : -1) * value * opp.length;
    } else {
      if (S.seegerFabian) {
        sf = sw.won ? S.sfGewonnen : -S.sfVerloren;
        scores[d] = (sw.won ? value : -value) + sf;
        sfScores[d] = sf;
        if (!sw.won) {
          const nAll = n || active.length;
          const bonus = nAll <= 3 ? S.sfGegner3 : S.sfGegner4;
          const others = nAll <= 3 ? active.filter((p) => p !== d) : Array.from({ length: nAll }, (_, i) => i).filter((p) => p !== d);
          for (const p of others) { scores[p] = (scores[p] || 0) + bonus; sfScores[p] = bonus; }
        }
      } else scores[d] = sw.won ? value : -value;
    }
    return { kind: "spiel", base: sw.wert, mult, value, parts, scores, sfScores, declarer: d, won: sw.won, ueberreizt: sw.ueberreizt, teile: sw.teile, grund: sw.grund, stufen: sw.stufen, sf };
  }

  /** Welche Bock-Auslöser hat dieses Spiel? Liefert Namen. */
  function bockTriggers(g, S, r) {
    const t = [];
    if (g.kind === "direkt") return g.bock ? ["Direkt eingetragen, von Hand"] : t;
    const a = S.bockAuto || {};
    if (g.kind === "eingepasst" && a.eingepasst) t.push(AUTO_TRIGGERS.eingepasst);
    if (g.kind === "spiel") {
      if (a.kontra && S.kontraRe && clampInt(g.kontra, 0, 2) > 0) t.push(AUTO_TRIGGERS.kontra);
      if (a.grandHand && g.typ === "grand" && g.hand) t.push(AUTO_TRIGGERS.grandHand);
      if (a.schneiderVerloren && r && !r.won && (g.schneider || g.schwarz)) t.push(AUTO_TRIGGERS.schneiderVerloren);
    }
    for (const id of g.bockHand || []) {
      const e = S.bockEigene.find((x) => x.id === id);
      t.push(e ? e.name : id === "hand" ? "von Hand" : "Bock");
    }
    return t;
  }

  function addBockRound(queue, n, S) {
    if (S.bockModus === "anhaengen") for (let k = 0; k < n; k++) queue.push(1);
    else for (let k = 0; k < n; k++) queue[k] = (queue[k] || 0) + 1;
  }
  function removeBockRound(queue, n, S) {
    if (S.bockModus === "anhaengen") {
      const first = queue.findIndex((x) => x > 0);
      if (first >= 0) queue.splice(first, n);
    } else for (let k = 0; k < n && k < queue.length; k++) if (queue[k] > 0) queue[k]--;
    while (queue.length && !queue[queue.length - 1]) queue.pop();
  }

  function validOrder(o, n) {
    if (!Array.isArray(o) || o.length !== n) return false;
    return new Set(o).size === n && o.every((x) => Number.isInteger(x) && x >= 0 && x < n);
  }

  /** Startwerte (Übertrag). unit "punkte" (auch altes "tacken") oder "euro". */
  function startValues(session) {
    const n = session.players.length;
    const st = session.start || {};
    const vals = Array.from({ length: n }, (_, i) => Number((st.values || [])[i]) || 0);
    const euro = st.unit === "euro";
    return {
      unit: euro ? "euro" : "tacken",
      values: vals,
      tacken: euro ? vals.map(() => 0) : vals,
      cents: euro ? vals.map((v) => Math.round(v * 100)) : vals.map(() => 0),
      any: vals.some((v) => v !== 0),
    };
  }

  /** Spielt einen Skat-Abend von vorne durch. Gleiche Form wie DK.replay, damit die Oberfläche beides zeigen kann. */
  function replay(session) {
    const S = normalizeSettings(session.settings);
    const n = session.players.length;
    const T = DK.tableTracker(session, n);
    const queue = [];
    const st = startValues(session);
    const totals = st.tacken.slice();
    const results = [];
    const extraBock = session.bockExtra || [];
    // Mit passiven Spielern: Geld wird je Spiel nur unter den Anwesenden verrechnet (rel, in Punkten)
    const relOf = (vals, idx) => {
      const m = idx.length || 1, sum = idx.reduce((a, i) => a + (vals[i] || 0), 0);
      return idx.map((i) => (S.zahlweise === "kasse" ? vals[i] || 0 : S.abrechnung === "durchschnitt" ? (vals[i] || 0) - sum / m : m * (vals[i] || 0) - sum));
    };
    const alle = session.players.map((_, i) => i);
    const relStart = relOf(st.tacken, alle);
    const rel = relStart.slice();
    const pushExtra = (gi) => {
      for (const e of extraBock) if (e.afterGame === gi) (e.minus ? removeBockRound : addBockRound)(queue, T.nA, S);
    };
    T.at(0);
    if (S.bock) pushExtra(-1);
    session.games.forEach((g, gi) => {
      T.at(gi);
      const P = T.P;
      // Eingepasst: Es wird neu gegeben, das Bockspiel bleibt für das nächste richtige Spiel.
      const raw = g.kind === "eingepasst" ? 0 : queue.length ? queue.shift() : 0;
      const counts = g.kind === "spiel" || g.kind === "ramsch";
      const level = S.bock && counts ? Math.min(raw, S.bockMax) : 0;
      // Ramschrunde statt Bockrunde: Das Spiel ist ein Ramschspiel, zählt aber nur bei „beides“ mehr
      const ramschRunde = S.bock && S.bockArt !== "bock" && g.kind !== "eingepasst" && raw > 0;
      const multLevel = S.bockArt === "ramsch" ? 0 : S.bockArt === "beides" && g.kind !== "ramsch" ? 0 : level;
      const sitting = alle.filter((i) => !(g.active || []).includes(i) && !P.has(i));
      const r = evalGame(g, S, multLevel, sitting, T.nA);
      r.level = multLevel;
      r.ramschRunde = ramschRunde;
      r.dealer = T.dealer;
      r.sitting = sitting;
      r.passiv = [...P].sort((a, b) => a - b);
      r.round = T.round;
      r.inRound = T.pos + 1;
      r.triggers = S.bock ? bockTriggers(g, S, r) : [];
      capGame(r, S);
      r.bockRounds = S.bock ? (S.bockProSpiel === "jeder" ? r.triggers.length : Math.min(1, r.triggers.length)) : 0;
      for (let k = 0; k < r.bockRounds; k++) addBockRound(queue, T.nA, S);
      r.advance = true;
      r.roundEnd = T.advance();
      for (const [p, v] of Object.entries(r.scores)) totals[p] += v;
      if (T.any) {
        const pres = alle.filter((i) => !P.has(i));
        relOf(r.scores, pres).forEach((v, k) => (rel[pres[k]] += v));
      }
      r.cum = totals.slice();
      results.push(r);
      if (S.bock) pushExtra(gi);
    });
    T.at(session.games.length, true);
    const planned = S.geplanteRunden;
    const round = T.round;
    const ao = T.activeOrder();
    return {
      skat: true,
      S,
      results,
      totals,
      start: st,
      rel: T.any ? rel : undefined,
      relStart: T.any ? relStart : undefined,
      next: {
        dealer: T.dealer,
        sitting: sitOut(T.dealer, T.nA, S, ao),
        table: tableFor(T.dealer, T.nA, ao),
        passiv: [...T.P].sort((a, b) => a - b),
        order: T.order.slice(),
        round,
        inRound: T.pos + 1,
        level: S.bock && S.bockArt !== "ramsch" ? Math.min(queue[0] || 0, S.bockMax) : 0,
        ramschRunde: S.bock && S.bockArt !== "bock" && (queue[0] || 0) > 0,
        queue: S.bock ? queue.map((x) => Math.min(x, S.bockMax)) : [],
        gamesLeftInRound: T.nA - T.pos,
        lastRound: planned > 0 && round === planned,
        plannedDone: planned > 0 && round > planned,
      },
    };
  }

  /**
   * Höchstbetrag pro Spiel: Ein Gegenspieler zahlt oder bekommt in einem Spiel höchstens das Limit.
   * Gekürzt wird der Spielwert; die festen Seeger-Fabian-Punkte bleiben. Setzt r.capped, r.uncapped, r.capFactor.
   */
  function capGame(r, S) {
    r.capped = [];
    const cent = Number(S.centProPunkt) || 0, L = Number(S.limitEuro) || 0;
    if (!L || !cent || S.limitModus !== "spiel" || r.direkt) return;
    const Lp = (L * 100) / cent, v = Math.abs(Number(r.value) || 0);
    if (v <= Lp + 1e-9) return;
    const f = Lp / v, sf = r.sfScores || {};
    r.uncapped = Object.assign({}, r.scores);
    for (const p of Object.keys(r.scores)) {
      const fix = sf[p] || 0;
      r.scores[p] = Math.round(((r.scores[p] - fix) * f + fix) * 100) / 100;
    }
    r.capFactor = f;
    // Wer zahlt: bei Gewinn (oder Durchmarsch) die anderen, sonst der Alleinspieler bzw. der Ramsch-Verlierer
    const keys = Object.keys(r.scores).map(Number), d = r.declarer;
    r.capped = r.won ? keys.filter((p) => p !== d) : keys.includes(d) ? [d] : [];
  }

  /** Geld in Cent je Spieler ohne Limit. */
  function balances(totals, S, startCents, rel) {
    const cent = Number(S.centProPunkt) || 0;
    const add = (i) => (startCents ? startCents[i] || 0 : 0);
    // Mit passiven Spielern: je Spiel nur unter den Anwesenden verrechnet (siehe replay)
    if (rel) return rel.map((t, i) => t * cent + add(i));
    const n = totals.length || 1;
    const T = totals.reduce((a, b) => a + b, 0);
    if (S.zahlweise === "kasse") return totals.map((t, i) => t * cent + add(i));
    if (S.abrechnung === "durchschnitt") return totals.map((t, i) => (t - T / n) * cent + add(i));
    // Jeder zahlt jedem die Differenz: Summe über alle anderen (t − t_j) = n·t − Summe
    return totals.map((t, i) => (n * t - T) * cent + add(i));
  }
  /** Auf Cent runden, ohne dass die Summe durch Rundung von der echten Summe abweicht (Rest beim Größten). */
  function roundCents(b) {
    const out = b.map((v) => Math.round(v));
    const diff = Math.round(b.reduce((a, v) => a + v, 0)) - out.reduce((a, v) => a + v, 0);
    if (diff && out.length) { let k = 0; out.forEach((v, i) => { if (Math.abs(v) > Math.abs(out[k])) k = i; }); out[k] += diff; }
    return out;
  }
  function money(rp) {
    const b = roundCents(balances(rp.totals, rp.S, rp.start.cents, rp.rel));
    return rp.S.limitModus === "spiel" ? b : DK.capBalances(b, rp.S);
  }
  function capped(rp) {
    const L = Math.round((Number(rp.S.limitEuro) || 0) * 100);
    if (!L || rp.S.limitModus === "spiel") return [];
    return balances(rp.totals, rp.S, rp.start.cents, rp.rel).map((v, i) => (Math.round(v) < -L ? i : -1)).filter((i) => i >= 0);
  }

  /** Prüft ein Spiel. Liefert eine Liste verständlicher Probleme. */
  function validateGame(g, nPlayers, S) {
    const p = [];
    const act = g.active || [];
    if (act.length !== 3) p.push(`Wähle genau 3 Spieler am Tisch (gerade ${act.length}).`);
    if (g.kind === "direkt") {
      if (!act.some((x) => Number((g.direkt || {})[x]) || 0)) p.push("Trage mindestens einen Betrag ein.");
      return p;
    }
    if (g.kind === "eingepasst") return p;
    if (g.kind === "ramsch") {
      if (!S.ramsch && !(S.bock && S.bockArt !== "bock")) p.push("Ramsch ist in den Regeln ausgeschaltet.");
      if (act.includes(g.durchmarsch)) return p;
      if (!act.includes(g.verlierer)) p.push("Wer hat den Ramsch verloren (die meisten Augen)?");
      if (S.ramschWertung === "augen") {
        const a = Number(g.augen);
        if (g.augen === "" || g.augen == null || !isFinite(a) || a < 0 || a > 120) p.push("Trag die Augen des Verlierers ein (0 bis 120).");
      }
      return p;
    }
    if (g.kind !== "spiel") { p.push("Wähle die Spielart."); return p; }
    if (!act.includes(g.declarer)) p.push("Wer war Alleinspieler?");
    if (!TYP_NAMES[g.typ]) p.push("Welches Spiel: Karo, Herz, Pik, Kreuz, Grand oder Null?");
    const sw = TYP_NAMES[g.typ] ? spielwert(g, S) : null;
    if (typeof g.won !== "boolean" && !(sw && sw.ueberreizt)) p.push("Gewonnen oder verloren?");
    if (g.typ && g.typ !== "null") {
      const sp = Number(g.spitzen);
      const max = g.typ === "grand" ? 4 : 11;
      if (!Number.isInteger(sp) || sp < 1 || sp > max) p.push(`Spitzen: mit oder ohne 1 bis ${max}.`);
      if ((g.schneiderAngesagt || g.schwarzAngesagt || g.ouvert) && !g.hand) p.push("Ansagen und ouvert gibt es nur bei Handspielen.");
    }
    return p;
  }

  /** Kurzer Titel eines Spiels, z. B. "Grand Hand", "Kreuz", "Null ouvert". */
  function gameName(g) {
    if (g.kind === "ramsch") return g.durchmarsch != null && g.durchmarsch !== "" ? "Ramsch, Durchmarsch" : "Ramsch";
    if (g.kind === "eingepasst") return "Eingepasst";
    if (g.kind === "direkt") return "Direkt";
    const t = TYP_NAMES[g.typ] || "?";
    if (g.typ === "null") return `Null${g.ouvert ? " ouvert" : ""}${g.hand ? " Hand" : ""}`;
    const extra = [g.hand ? "Hand" : "", g.ouvert ? "ouvert" : "", g.schwarzAngesagt ? "Schwarz angesagt" : g.schneiderAngesagt ? "Schneider angesagt" : ""].filter(Boolean);
    return [t].concat(extra).join(" ");
  }

  const api = {
    GRUND, TYP_NAMES, NULL_WERTE, REIZWERTE, BOCK_NAMES, AUTO_TRIGGERS, MIN_SPIELER, MAX_SPIELER,
    defaultSettings, normalizeSettings, tableFor, sitOut, spielwert, evalGame, bockTriggers, replay,
    balances, money, capped, capGame, startValues, validateGame, gameName,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SK = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
