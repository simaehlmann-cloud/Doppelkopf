/*
 * Kreuzdame – Rechenkern „Schnelles Spiel“
 * Pro Spiel trägt man nur die Beträge je Spieler ein, die App zählt zusammen.
 * Optional zählen Bockspiele mehrfach. Reine Funktionen, läuft im Browser (globalThis.QS) und in Node.
 *
 * Abend:  { game: "schnell", players, settings, games, bockExtra }
 * Spiel:  { kind: "schnell", active: [alle], werte: { spielerIndex: Zahl }, bock: null | 0..4, ausloeser: bool }
 *         bock = null: Bock-Stufe automatisch aus der Bockrunde, sonst von Hand gesetzt.
 * Einheit: "punkte" (mit Cent pro Punkt umgerechnet) oder "euro" (Beträge direkt in Euro).
 */
(function (root) {
  "use strict";

  const BOCK_NAMES = ["", "Bock", "Doppelbock", "Dreifachbock", "Vierfachbock"];
  const MIN_SPIELER = 2;
  const MAX_SPIELER = 8;

  function defaultSettings() {
    return {
      einheit: "punkte", // punkte | euro – wird beim Anlegen festgelegt
      centProPunkt: 10,
      bock: true,
      bockMult: 2,
      bockMax: 2,
      bockLaenge: 0, // Spiele pro Bockrunde, 0 = so viele wie Spieler
      // Felder, die die Oberfläche bei jeder Spielart erwartet
      showDealer: false,
      wachHalten: true,
      notiz: "",
    };
  }

  function num(v, min, max, fallback) {
    const n = Number(String(v).replace(",", "."));
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeSettings(s) {
    const d = defaultSettings();
    const out = Object.assign({}, d, s || {});
    if (!["punkte", "euro"].includes(out.einheit)) out.einheit = "punkte";
    out.centProPunkt = num(out.centProPunkt, 0, 1000, d.centProPunkt);
    out.bock = out.bock !== false;
    out.bockMult = num(out.bockMult, 1, 10, 2);
    out.bockMax = Math.round(num(out.bockMax, 1, 4, 2));
    out.bockLaenge = Math.round(num(out.bockLaenge, 0, 20, 0));
    out.showDealer = false;
    out.wachHalten = out.wachHalten !== false;
    out.notiz = typeof out.notiz === "string" ? out.notiz : "";
    // Für Anzeigen, die bei allen Spielarten gleich sind: Cent je Einheit (Euro-Beträge zählen in Cent)
    out.tackenCent = out.einheit === "euro" ? 1 : out.centProPunkt;
    out.limitEuro = 0;
    out.limitModus = "abend";
    return out;
  }

  const round2 = (v) => Math.round(v * 100) / 100;

  /** Eingetragener Betrag in der Rechen-Einheit: Punkte bleiben Punkte, Euro werden zu Cent. */
  function rechenwert(v, S) {
    const n = Number(v) || 0;
    return S.einheit === "euro" ? Math.round(n * 100) : round2(n);
  }

  /** Bewertet ein Spiel bei gegebener Bock-Stufe. */
  function evalGame(g, S, level) {
    const lv = S.bock ? Math.max(0, Math.min(level || 0, S.bockMax)) : 0;
    const mult = lv ? Math.pow(S.bockMult, lv) : 1;
    const scores = {};
    let base = 0;
    for (const p of g.active || []) {
      const v = rechenwert((g.werte || {})[p], S);
      base += Math.abs(v);
      scores[p] = S.einheit === "euro" ? Math.round(v * mult) : round2(v * mult);
    }
    const parts = lv ? [{ label: BOCK_NAMES[lv] || "Bock", mult }] : [];
    return { base, mult, value: 0, parts, scores, solo: false, schnell: true, level: lv };
  }

  function bockTriggers(g, S) {
    return S.bock && g.ausloeser ? ["von Hand"] : [];
  }

  function addBockRound(queue, n) {
    for (let k = 0; k < n; k++) queue[k] = (queue[k] || 0) + 1;
  }
  function removeBockRound(queue, n) {
    for (let k = 0; k < n && k < queue.length; k++) if (queue[k] > 0) queue[k]--;
    while (queue.length && !queue[queue.length - 1]) queue.pop();
  }

  /** Startwerte gibt es beim schnellen Spiel nicht; die Form passt zu den anderen Spielarten. */
  function startValues(session) {
    const n = session.players.length;
    const z = Array.from({ length: n }, () => 0);
    return { unit: "tacken", values: z.slice(), tacken: z.slice(), cents: z.slice(), any: false };
  }

  function replay(session) {
    const S = normalizeSettings(session.settings);
    const n = session.players.length;
    const len = S.bockLaenge || n;
    const queue = [];
    const totals = Array.from({ length: n }, () => 0);
    const results = [];
    const extra = session.bockExtra || [];
    const pushExtra = (gi) => {
      for (const e of extra) if (e.afterGame === gi) (e.minus ? removeBockRound : addBockRound)(queue, len);
    };
    if (S.bock) pushExtra(-1);
    session.games.forEach((g, gi) => {
      const auto = queue.length ? queue.shift() : 0;
      const autoLevel = S.bock ? Math.min(auto, S.bockMax) : 0;
      const hand = g.bock === null || g.bock === undefined ? null : Math.round(Number(g.bock));
      const level = S.bock ? (hand === null || !isFinite(hand) ? autoLevel : Math.max(0, Math.min(hand, S.bockMax))) : 0;
      const r = evalGame(g, S, level);
      r.autoLevel = autoLevel;
      r.level = level;
      r.round = 1;
      r.inRound = gi + 1;
      r.roundEnd = false;
      r.sitting = [];
      r.capped = [];
      r.triggers = bockTriggers(g, S);
      r.bockRounds = r.triggers.length ? 1 : 0;
      if (r.bockRounds) addBockRound(queue, len);
      for (const [p, v] of Object.entries(r.scores)) totals[p] = S.einheit === "euro" ? totals[p] + v : round2(totals[p] + v);
      r.cum = totals.slice();
      results.push(r);
      if (S.bock) pushExtra(gi);
    });
    const nextLevel = S.bock ? Math.min(queue[0] || 0, S.bockMax) : 0;
    return {
      S,
      schnell: true,
      results,
      totals,
      start: startValues(session),
      next: {
        dealer: -1,
        sitting: [],
        order: Array.from({ length: n }, (_, i) => i),
        round: 1,
        inRound: session.games.length + 1,
        level: nextLevel,
        queue: S.bock ? queue.map((x) => Math.min(x, S.bockMax)) : [],
        gamesLeftInRound: 0,
        lastRound: false,
        plannedDone: false,
      },
    };
  }

  /**
   * Geld in Cent je Spieler. Gerechnet wird gegen den Durchschnitt: Ist die Summe 0, ändert das nichts;
   * trägt die Runde nur Gewinne (oder nur Verluste) ein, kommt trotzdem eine faire Abrechnung heraus.
   * Gerundet wird so, dass die Summe genau 0 Cent ist.
   */
  function balances(totals, S) {
    const cent = S.einheit === "euro" ? 1 : Number(S.centProPunkt) || 0;
    const n = totals.length || 1;
    const avg = totals.reduce((a, b) => a + b, 0) / n;
    const raw = totals.map((t) => (t - avg) * cent);
    const out = raw.map((v) => Math.round(v));
    let diff = -out.reduce((a, b) => a + b, 0);
    // Rundungscent dort ausgleichen, wo die Rundung am meisten verschoben hat
    const rem = raw.map((v, i) => v - out[i]);
    const idx = rem.map((_, i) => i).sort((a, b) => (diff > 0 ? rem[b] - rem[a] : rem[a] - rem[b]));
    for (let k = 0; diff !== 0 && k < idx.length * 2; k++) {
      const step = diff > 0 ? 1 : -1;
      out[idx[k % idx.length]] += step;
      diff -= step;
    }
    return out.map((v) => v || 0);
  }
  function money(rp) {
    return balances(rp.totals, rp.S);
  }
  function capped() {
    return [];
  }

  /** Summe der eingetragenen Beträge (in der Eingabe-Einheit). */
  function summe(g) {
    return round2((g.active || []).reduce((a, p) => a + (Number((g.werte || {})[p]) || 0), 0));
  }

  function validateGame(g, nPlayers) {
    const p = [];
    const act = g.active || [];
    if (act.length !== nPlayers) p.push("Alle Spieler müssen dabei sein.");
    const vals = act.map((x) => Number((g.werte || {})[x]) || 0);
    if (!vals.some((v) => v !== 0)) p.push("Trage mindestens einen Betrag ein.");
    if (vals.some((v) => !isFinite(v) || Math.abs(v) > 1e6)) p.push("Ein Betrag ist zu groß.");
    return p;
  }

  const api = {
    BOCK_NAMES, MIN_SPIELER, MAX_SPIELER, defaultSettings, normalizeSettings, evalGame, bockTriggers, replay,
    balances, money, capped, startValues, validateGame, summe, rechenwert,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.QS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
