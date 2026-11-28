/*
 * Kreuzdame – Rechenkern
 * Reine Funktionen ohne Zugriff auf DOM oder Speicher.
 * Läuft im Browser (globalThis.DK) und in Node (require) für die Tests.
 */
(function (root) {
  "use strict";

  const BOCK_NAMES = ["", "Bock", "Doppelbock", "Dreifachbock", "Vierfachbock"];

  /** Eingebaute Bock-Auslöser, die die App selbst erkennt. */
  const AUTO_TRIGGERS = {
    soloVerloren: "Solo verloren",
    gegenansage: "Gegenansage (mindestens ×2)",
    nullTacken: "Spiel mit 0 Tacken",
  };

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function defaultSettings() {
    return {
      // Tisch
      showDealer: true,
      aussetzen: "geber", // geber | manuell
      geplanteRunden: 0,
      pflichtsolo: false,
      pflichtAnzahl: 1,
      pflichtGeberBleibt: true,
      // Wertung
      tackenCent: 10,
      soloModus: "standard", // standard (×3) | doppelt (Spielwert ×2, dann ×3)
      schreibweise: "nullsumme", // nullsumme | nurGewinner
      aussetzerImSolo: false, // Aussetzer zählt im Solo als Gegenspieler
      // Pflichtansage: einfaches Re/Kontra zählt nicht. Gegenansage ×2, dann Sub ×2, dann In ×2.
      subErlaubt: true,
      inErlaubt: true,
      faktoren: [], // eigene Faktoren, z. B. { id, name: "Schweinchen", mult: 2, on: true }
      zusatz: [
        { id: "fuchs", name: "Fuchs gefangen", tacken: 1, on: true },
        { id: "doppelkopf", name: "Voller (Doppelkopf)", tacken: 1, on: true },
        { id: "karlchen", name: "Karlchen", tacken: 1, on: true },
        { id: "alten", name: "Gegen die Alten", tacken: 1, on: true },
      ],
      // Bock
      bock: true,
      bockMult: 2,
      bockMax: 2,
      bockModus: "stapeln", // stapeln | anhaengen
      bockAuto: { soloVerloren: true, gegenansage: true, nullTacken: true },
      bockEigene: [{ id: "herzfehl", name: "Herz-Fehl geht durch", on: true }],
      // Sonstiges
      wachHalten: true,
      notiz: "",
    };
  }

  /** Füllt fehlende Felder auf, ohne vorhandene Listen zu überschreiben. */
  function normalizeSettings(s) {
    const d = defaultSettings();
    const out = Object.assign({}, d, s || {});
    out.bockAuto = Object.assign({}, d.bockAuto, (s && s.bockAuto) || {});
    // Version 2.0 hieß der Auslöser noch "reKontra"
    if (s && s.bockAuto && "reKontra" in s.bockAuto && !("gegenansage" in s.bockAuto)) out.bockAuto.gegenansage = !!s.bockAuto.reKontra;
    delete out.bockAuto.reKontra;
    for (const k of ["faktoren", "zusatz", "bockEigene"]) {
      if (!Array.isArray(out[k])) out[k] = d[k];
    }
    // Version 2.0 hatte "Re angesagt ×2" und "Kontra angesagt ×2" als Faktoren; das macht jetzt der ×2-Knopf.
    out.faktoren = out.faktoren.filter((f) => !(f && (f.id === "re" || f.id === "kontra")));
    out.tackenCent = num(out.tackenCent, 0, 1000, d.tackenCent);
    out.bockMult = num(out.bockMult, 1, 10, 2);
    out.bockMax = Math.round(num(out.bockMax, 1, 4, 2));
    out.geplanteRunden = Math.round(num(out.geplanteRunden, 0, 99, 0));
    out.pflichtAnzahl = Math.round(num(out.pflichtAnzahl, 1, 9, 1));
    return out;
  }

  function num(v, min, max, fallback) {
    const n = Number(String(v).replace(",", "."));
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  /** Wer setzt aus? null = von Hand wählen. */
  function sitOut(dealer, n, S, order) {
    if (n <= 4) return [];
    if (S.aussetzen === "manuell") return null;
    if (n === 5) return [dealer];
    if (n === 6) {
      const o = order || [0, 1, 2, 3, 4, 5];
      return [dealer, o[(o.indexOf(dealer) + 3) % 6]];
    }
    return null;
  }

  /** Stufen der Verdoppelung, die in dieser Runde erlaubt sind. */
  function dopplungsStufen(S) {
    const st = ["Gegenansage"];
    if (S.subErlaubt) st.push("Sub");
    if (S.inErlaubt) st.push("In");
    return st;
  }
  /** Anzahl der gültigen Verdoppelungen eines Spiels (begrenzt durch die Einstellungen). */
  function dopplungen(g, S) {
    const d = Math.round(Number(g.dopplungen) || 0);
    return Math.max(0, Math.min(d, dopplungsStufen(S).length));
  }

  /** Grundwert eines Spiels in Tacken (vor Faktoren). */
  function baseTacken(g, S) {
    let b = Math.round(Number(g.tacken) || 0) + Math.round(Number(g.zusatzFrei) || 0);
    const ex = g.zusatz || {};
    for (const z of S.zusatz) {
      const c = Math.round(Number(ex[z.id]) || 0);
      if (c) b += c * (Number(z.tacken) || 0);
    }
    return b;
  }

  /**
   * Bewertet ein Spiel.
   * g: { kind: "normal"|"solo", active:[i…], winners:[i,i] (normal), soloist:i, soloWon:bool,
   *      tacken, zusatz:{id:anzahl}, zusatzFrei, faktoren:[id], bockHand:[id], pflicht }
   * sitting: Indizes der Aussetzer dieses Spiels.
   * level: Bock-Stufe (0 = kein Bock).
   */
  function evalGame(g, S, level, sitting) {
    const base = baseTacken(g, S);
    const parts = [];
    let mult = 1;
    const dop = dopplungen(g, S);
    if (dop > 0) {
      const m = Math.pow(2, dop);
      mult *= m;
      parts.push({ label: dopplungsStufen(S).slice(0, dop).join(", "), mult: m });
    }
    for (const f of S.faktoren) {
      if ((g.faktoren || []).includes(f.id)) {
        const m = Number(f.mult) || 1;
        mult *= m;
        parts.push({ label: f.name, mult: m });
      }
    }
    if (level > 0) {
      const m = Math.pow(Number(S.bockMult) || 2, level);
      mult *= m;
      parts.push({ label: BOCK_NAMES[level] || "Bock ×" + level, mult: m });
    }
    const solo = g.kind === "solo";
    if (solo && S.soloModus === "doppelt") {
      mult *= 2;
      parts.push({ label: "Solo zählt doppelt", mult: 2 });
    }
    const value = base * mult;
    const scores = {};
    const active = g.active || [];
    const nurGewinner = S.schreibweise === "nurGewinner";

    if (solo) {
      let opponents = active.filter((p) => p !== g.soloist);
      if (S.aussetzerImSolo && sitting && sitting.length) opponents = opponents.concat(sitting);
      const k = opponents.length;
      const sign = g.soloWon ? 1 : -1;
      if (nurGewinner) {
        if (g.soloWon) scores[g.soloist] = k * value;
        else scores[g.soloist] = 0;
        for (const p of opponents) scores[p] = g.soloWon ? 0 : value;
      } else {
        scores[g.soloist] = sign * k * value;
        for (const p of opponents) scores[p] = -sign * value;
      }
    } else {
      const winners = g.winners || [];
      for (const p of active) {
        const won = winners.includes(p);
        scores[p] = nurGewinner ? (won ? value : 0) : won ? value : -value;
      }
    }
    return { base, mult, value, parts, scores, solo };
  }

  /** Welche Bock-Auslöser hat dieses Spiel? Liefert Namen. */
  function bockTriggers(g, S, r) {
    const t = [];
    const a = S.bockAuto || {};
    if (a.soloVerloren && g.kind === "solo" && !g.soloWon) t.push(AUTO_TRIGGERS.soloVerloren);
    if (a.gegenansage && dopplungen(g, S) > 0) t.push(AUTO_TRIGGERS.gegenansage);
    if (a.nullTacken && r.base === 0) t.push(AUTO_TRIGGERS.nullTacken);
    for (const id of g.bockHand || []) {
      const e = S.bockEigene.find((x) => x.id === id);
      t.push(e ? e.name : id === "hand" ? "von Hand" : "Bock");
    }
    return t;
  }

  /** Streicht eine offene Bockrunde (die nächsten n Spiele verlieren eine Bock-Stufe). */
  function removeBockRound(queue, n, S) {
    if (S.bockModus === "anhaengen") {
      const first = queue.findIndex((x) => x > 0);
      if (first >= 0) queue.splice(first, n);
    } else {
      for (let k = 0; k < n && k < queue.length; k++) if (queue[k] > 0) queue[k]--;
    }
    while (queue.length && !queue[queue.length - 1]) queue.pop();
  }

  /** Fügt eine Bockrunde von n Spielen in die Warteschlange ein. */
  function addBockRound(queue, n, S) {
    if (S.bockModus === "anhaengen") {
      for (let k = 0; k < n; k++) queue.push(1);
    } else {
      for (let k = 0; k < n; k++) queue[k] = (queue[k] || 0) + 1;
    }
  }

  /**
   * Spielt einen Abend von vorne durch und liefert alle Ergebnisse.
   * Weil alles aus der Liste der Spiele berechnet wird, wirken Korrekturen sofort auf alles Spätere.
   */
  function replay(session) {
    const S = normalizeSettings(session.settings);
    const n = session.players.length;
    let dealer = session.startDealer || 0;
    let order = Array.from({ length: n }, (_, i) => i); // Sitzordnung im Uhrzeigersinn (Spieler-Indizes)
    let adv = 0;
    // Sitzordnung von Hand geändert: [{beforeGame, order, dealer}] gilt ab diesem Spiel
    const sitz = (session.sitz || []).filter((c) => validOrder(c.order, n)).slice().sort((a, b) => a.beforeGame - b.beforeGame);
    const applySitz = (gi, last) => {
      for (const c of sitz) {
        if (c.beforeGame === gi || (last && c.beforeGame > gi)) {
          order = c.order.slice();
          if (c.dealer >= 0 && c.dealer < n) dealer = c.dealer;
        }
      }
    };
    const queue = [];
    const st = startValues(session);
    const totals = st.tacken.slice();
    const results = [];
    const extraBock = session.bockExtra || []; // [{afterGame: index}] von Hand nachgetragen

    const pushExtra = (gi) => {
      for (const e of extraBock) if (e.afterGame === gi) (e.minus ? removeBockRound : addBockRound)(queue, n, S);
    };
    pushExtra(-1);

    session.games.forEach((g, gi) => {
      applySitz(gi);
      const raw = queue.length ? queue.shift() : 0;
      const level = S.bock ? Math.min(raw, S.bockMax) : 0;
      const sitting = session.players.map((_, i) => i).filter((i) => !(g.active || []).includes(i));
      const r = evalGame(g, S, level, sitting);
      r.level = level;
      r.dealer = dealer;
      r.sitting = sitting;
      r.round = Math.floor(adv / n) + 1;
      r.inRound = (adv % n) + 1;
      r.triggers = S.bock ? bockTriggers(g, S, r) : [];
      if (S.bock) for (let k = 0; k < r.triggers.length; k++) addBockRound(queue, n, S);
      const advance = !(g.pflicht && S.pflichtGeberBleibt);
      r.advance = advance;
      if (advance) {
        dealer = order[(order.indexOf(dealer) + 1) % n];
        adv++;
      }
      r.roundEnd = advance && adv % n === 0;
      for (const [p, v] of Object.entries(r.scores)) totals[p] += v;
      r.cum = totals.slice();
      results.push(r);
      if (S.bock) pushExtra(gi);
    });

    applySitz(session.games.length, true);
    const nextLevel = S.bock ? Math.min(queue[0] || 0, S.bockMax) : 0;
    const planned = S.geplanteRunden;
    const round = Math.floor(adv / n) + 1;
    return {
      S,
      results,
      totals,
      start: st,
      next: {
        dealer,
        sitting: sitOut(dealer, n, S, order),
        order: order.slice(),
        round,
        inRound: (adv % n) + 1,
        level: nextLevel,
        queue: S.bock ? queue.map((x) => Math.min(x, S.bockMax)) : [],
        gamesLeftInRound: n - (adv % n),
        lastRound: planned > 0 && round === planned,
        plannedDone: planned > 0 && round > planned,
      },
    };
  }

  /** Ist das eine gültige Sitzordnung (jeder Spieler genau einmal)? */
  function validOrder(o, n) {
    if (!Array.isArray(o) || o.length !== n) return false;
    const seen = new Set(o);
    return seen.size === n && o.every((x) => Number.isInteger(x) && x >= 0 && x < n);
  }

  /**
   * Startwerte (Übertrag von früheren Abenden).
   * session.start = { unit: "tacken" | "euro", values: [Zahl je Spieler] }
   * Tacken zählen in den Punkten, Euro direkt im Geld.
   */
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

  /** Geldbeträge in Cent je Spieler. Bei "nur Gewinner" gegen den Durchschnitt. Euro-Startwerte kommen dazu. */
  function balances(totals, S, startCents) {
    const cent = Number(S.tackenCent) || 0;
    const add = (i) => (startCents ? startCents[i] || 0 : 0);
    if (S.schreibweise === "nurGewinner") {
      const avg = totals.reduce((a, b) => a + b, 0) / (totals.length || 1);
      return totals.map((t, i) => (t - avg) * cent + add(i));
    }
    return totals.map((t, i) => t * cent + add(i));
  }
  /** Geld eines durchgerechneten Abends (inklusive Übertrag). */
  function money(rp) {
    return balances(rp.totals, rp.S, rp.start.cents);
  }

  /** Möglichst wenige Zahlungen, damit alle ausgeglichen sind. Eingabe in Cent. */
  function transfers(bal) {
    const debt = [], cred = [];
    bal.forEach((v, i) => {
      v = Math.round(v);
      if (v < 0) debt.push([i, -v]);
      else if (v > 0) cred.push([i, v]);
    });
    // Rundungsreste ausgleichen, damit Summen exakt passen
    const sd = debt.reduce((a, d) => a + d[1], 0), sc = cred.reduce((a, c) => a + c[1], 0);
    if (sd !== sc && debt.length && cred.length) {
      if (sd > sc) debt.sort((a, b) => b[1] - a[1])[0][1] -= sd - sc;
      else cred.sort((a, b) => b[1] - a[1])[0][1] -= sc - sd;
    }
    debt.sort((a, b) => b[1] - a[1]);
    cred.sort((a, b) => b[1] - a[1]);
    const out = [];
    let i = 0, j = 0;
    while (i < debt.length && j < cred.length) {
      const x = Math.min(debt[i][1], cred[j][1]);
      if (x > 0) out.push([debt[i][0], cred[j][0], x]);
      debt[i][1] -= x;
      cred[j][1] -= x;
      if (debt[i][1] <= 0) i++;
      if (cred[j][1] <= 0) j++;
    }
    return out;
  }

  function pflichtOffen(session) {
    const S = normalizeSettings(session.settings);
    const done = session.players.map(() => 0);
    for (const g of session.games) if (g.kind === "solo" && g.pflicht) done[g.soloist]++;
    return done.map((d) => Math.max(0, S.pflichtAnzahl - d));
  }

  /** Prüft eine Eingabe. Liefert eine Liste verständlicher Probleme. */
  function validateGame(g, nPlayers) {
    const p = [];
    const act = g.active || [];
    if (act.length !== 4) p.push(`Wähle genau 4 Spieler am Tisch (gerade ${act.length}).`);
    if (g.kind === "solo") {
      if (typeof g.soloWon !== "boolean") p.push("Hat der Solist gewonnen oder verloren?");
      if (!act.includes(g.soloist)) p.push("Wer hat das Solo gespielt?");
    } else {
      const w = (g.winners || []).filter((x) => act.includes(x));
      if (w.length !== 2) p.push("Tippe die zwei Gewinner an.");
    }
    if (!isFinite(Number(g.tacken)) || String(g.tacken).trim() === "") p.push("Trage die Tacken ein.");
    return p;
  }

  function euro(cents) {
    const v = Math.round(cents);
    const a = Math.abs(v);
    return (v < 0 ? "−" : "") + Math.floor(a / 100) + "," + String(a % 100).padStart(2, "0") + " €";
  }

  const api = {
    BOCK_NAMES, AUTO_TRIGGERS, uid, dopplungsStufen, dopplungen, defaultSettings, normalizeSettings, sitOut, validOrder, baseTacken,
    evalGame, bockTriggers, replay, balances, money, startValues, transfers, pflichtOffen, validateGame, euro,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DK = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
