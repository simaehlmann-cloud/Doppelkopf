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
    gegenansage: "Gegenansage",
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
      limitEuro: 0, // Höchstbetrag, den jemand zahlt (0 = kein Limit)
      limitModus: "spiel", // spiel | abend – gilt der Höchstbetrag pro Spiel oder für den ganzen Abend
      soloFaktor: 1, // Spielwert eines Solos ×1 (Solist ×3, jeder Gegner ×1), ×2 = „Solo zählt doppelt“ …
      schreibweise: "nullsumme", // nullsumme | nurGewinner
      aussetzerImSolo: false, // Aussetzer zählt im Solo als Gegenspieler
      // Pflichtansage: einfaches Re/Kontra zählt nicht. Gegenansage ×2, dann Sub ×2, dann In ×2.
      // Ohne Pflichtansage verdoppelt schon Re oder Kontra, die Gegenansage verdoppelt noch einmal.
      pflichtansage: true,
      subErlaubt: true,
      inErlaubt: true,
      kontraAlten: false, // Kontra tippt „Gegen die Alten“ automatisch an
      schwarzWertung: "x2", // x2 | plus1 | nichts – was "Schwarz" (Verlierer ohne Stich) bewirkt
      schwarzBock: false, // Schwarz löst eine Bockrunde aus // Kontra gewinnt → "Gegen die Alten" wird beim Eintragen automatisch angetippt
      faktoren: [], // eigene Faktoren, z. B. { id, name: "Schweinchen", mult: 2, on: true }
      zusatz: [
        { id: "fuchs", name: "Fuchs gefangen", tacken: 1, on: true },
        { id: "doppelkopf", name: "Voller (Doppelkopf)", tacken: 1, on: true },
        { id: "karlchen", name: "Karlchen", tacken: 1, on: true },
        { id: "alten", name: "Gegen die Alten", tacken: 1, on: true },
        { id: "geklopft", name: "Geklopft", tacken: 1, on: true },
      ],
      // Bock
      bock: true,
      bockMult: 2,
      bockMax: 2,
      bockModus: "stapeln", // stapeln | anhaengen
      bockAuto: { soloVerloren: true, nullTacken: true },
      bockGegenansage: "kontra", // kontra | immer | aus – Gegenansage löst Bock aus (bei "kontra" nur, wenn Kontra gewinnt)
      bockProSpiel: "eine", // eine | jeder – höchstens eine Bockrunde pro Spiel oder eine je Auslöser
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
    // Bis 2.10 war Gegenansage ein Schalter (Standard an, löste immer aus). Ab 2.11: Standard nur wenn Kontra gewinnt.
    if (!["kontra", "immer", "aus"].includes(s && s.bockGegenansage)) out.bockGegenansage = out.bockAuto.gegenansage === false ? "aus" : "kontra";
    delete out.bockAuto.gegenansage;
    if (!["eine", "jeder"].includes(out.bockProSpiel)) out.bockProSpiel = "eine";
    for (const k of ["faktoren", "zusatz", "bockEigene"]) {
      if (!Array.isArray(out[k])) out[k] = d[k];
    }
    // Version 2.0 hatte "Re angesagt ×2" und "Kontra angesagt ×2" als Faktoren; das macht jetzt der ×2-Knopf.
    out.faktoren = out.faktoren.filter((f) => !(f && (f.id === "re" || f.id === "kontra")));
    out.tackenCent = num(out.tackenCent, 0, 1000, d.tackenCent);
    out.limitEuro = num(out.limitEuro, 0, 100000, 0);
    if (!["spiel", "abend"].includes(out.limitModus)) out.limitModus = "spiel";
    if (!["x2", "plus1", "nichts"].includes(out.schwarzWertung)) out.schwarzWertung = "x2";
    out.bockMult = num(out.bockMult, 1, 10, 2);
    out.bockMax = Math.round(num(out.bockMax, 1, 4, 2));
    out.geplanteRunden = Math.round(num(out.geplanteRunden, 0, 99, 0));
    out.pflichtAnzahl = Math.round(num(out.pflichtAnzahl, 1, 9, 1));
    // Bis 3.2: soloModus "doppelt" (Spielwert ×2). Ab 3.3 ist der Faktor frei wählbar.
    if (!(s && "soloFaktor" in s)) out.soloFaktor = s && s.soloModus === "doppelt" ? 2 : 1;
    out.soloFaktor = Number(out.soloFaktor) > 0 ? num(out.soloFaktor, 0.5, 10, 1) : 1;
    delete out.soloModus;
    out.pflichtansage = out.pflichtansage !== false;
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
      const o = order && order.length === 6 ? order : [0, 1, 2, 3, 4, 5];
      return [dealer, o[(o.indexOf(dealer) + 3) % 6]];
    }
    return null;
  }

  /** Stufen der Verdoppelung, die in dieser Runde erlaubt sind. */
  function dopplungsStufen(S) {
    const st = S.pflichtansage === false ? ["Re/Kontra", "Gegenansage"] : ["Gegenansage"];
    if (S.subErlaubt) st.push("Sub");
    if (S.inErlaubt) st.push("In");
    return st;
  }
  /** Ab wie vielen Verdoppelungen gab es eine Gegenansage? Mit Pflichtansage ab der ersten. */
  const gegenStufe = (S) => (S.pflichtansage === false ? 2 : 1);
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
    if (g.schwarz && S.schwarzWertung === "plus1") b += 1;
    return b;
  }

  /**
   * Bewertet ein Spiel.
   * g: { kind: "normal"|"solo", active:[i…], winners:[i,i] (normal), soloist:i, soloWon:bool,
   *      tacken, zusatz:{id:anzahl}, zusatzFrei, faktoren:[id], bockHand:[id], pflicht }
   * sitting: Indizes der Aussetzer dieses Spiels.
   * level: Bock-Stufe (0 = kein Bock).
   */
  /** Direkt eingetragene Werte (Tacken oder Euro) in Tacken je Spieler. */
  function direktScores(g, S) {
    const scores = {};
    const cent = Number(S.tackenCent) || 0;
    const f = g.unit === "euro" && cent ? 100 / cent : 1;
    for (const p of g.active || []) {
      const v = Number((g.direkt || {})[p]) || 0;
      scores[p] = Math.round(v * f * 100) / 100;
    }
    return scores;
  }

  function evalGame(g, S, level, sitting) {
    if (g.kind === "direkt") {
      // Direkt eingetragen: gilt genau so, ohne Bock, Verdoppeln oder Faktoren
      return { base: 0, mult: 1, value: 0, parts: [], scores: direktScores(g, S), solo: false, direkt: true };
    }
    const base = baseTacken(g, S);
    const parts = [];
    let mult = 1;
    if (g.schwarz && S.schwarzWertung === "x2") {
      mult *= 2;
      parts.push({ label: "Schwarz", mult: 2 });
    }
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
    const sf = Number(S.soloFaktor) || 1;
    if (solo && sf !== 1) {
      mult *= sf;
      parts.push({ label: sf === 2 ? "Solo zählt doppelt" : "Solo ×" + String(sf).replace(".", ","), mult: sf });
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
        scores[p] = (nurGewinner ? (won ? value : 0) : won ? value : -value) || 0;
      }
    }
    return { base, mult, value, parts, scores, solo };
  }

  /** Welche Bock-Auslöser hat dieses Spiel? Liefert Namen. */
  function bockTriggers(g, S, r) {
    const t = [];
    if (g.kind === "direkt") return g.bock ? ["Direkt eingetragen, von Hand"] : t;
    if (g.schwarz && S.schwarzBock) t.push("Schwarz");
    const a = S.bockAuto || {};
    if (a.soloVerloren && g.kind === "solo" && !g.soloWon) t.push(AUTO_TRIGGERS.soloVerloren);
    if (dopplungen(g, S) >= gegenStufe(S)) {
      if (S.bockGegenansage === "immer") t.push(AUTO_TRIGGERS.gegenansage);
      else if (S.bockGegenansage === "kontra" && g.kind !== "solo" && g.partei === "kontra") t.push("Gegenansage, Kontra gewinnt");
    }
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
  /**
   * Passive Spieler: Wer im Laufe des Abends aufhört, wird ab einem Spiel passiv gesetzt (und kann wieder einsteigen).
   * session.passiv = [{ id, p, beforeGame, aktiv }] – gilt ab Spiel beforeGame (0-basiert), in der Reihenfolge der Liste.
   */
  function passivEvents(session, n) {
    const ev = Array.isArray(session.passiv) ? session.passiv : [];
    return ev.filter((e) => e && Number.isInteger(e.p) && e.p >= 0 && e.p < n && Number.isInteger(e.beforeGame) && e.beforeGame >= 0)
      .map((e, k) => ({ e, k })).sort((a, b) => a.e.beforeGame - b.e.beforeGame || a.k - b.k).map((x) => x.e);
  }
  /** Wer ist vor Spiel gi passiv? gi = Infinity für das nächste Spiel (alle Änderungen). Liefert ein Set. */
  function passivSet(ev, gi) {
    const P = new Set();
    for (const e of ev) {
      if (e.beforeGame > gi) break;
      if (e.aktiv) P.delete(e.p);
      else P.add(e.p);
    }
    return P;
  }
  function passivAt(session, gi) {
    const ev = passivEvents(session, session.players.length);
    return [...passivSet(ev, gi == null ? Infinity : gi)].sort((a, b) => a - b);
  }
  /** Nächster nicht passiver Spieler in der Sitzordnung nach d (d selbst, wenn sonst keiner da ist). */
  function nextActive(order, d, P) {
    const n = order.length, k = order.indexOf(d);
    for (let s = 1; s <= n; s++) {
      const c = order[(k + s) % n];
      if (!P.has(c)) return c;
    }
    return d;
  }
  /**
   * Rotation, Runden und Anwesenheit für replay (Doppelkopf und Skat gleich).
   * Ohne passive Spieler verhält sich alles wie vorher: Geber rückt reihum, eine Runde hat n Spiele.
   */
  function tableTracker(session, n) {
    const ev = passivEvents(session, n);
    let dealer = session.startDealer || 0;
    let order = Array.from({ length: n }, (_, i) => i);
    const sitz = (session.sitz || []).filter((c) => validOrder(c.order, n)).slice().sort((a, b) => a.beforeGame - b.beforeGame);
    const T = {
      any: ev.length > 0,
      P: new Set(),
      round: 1,
      pos: 0,
      get dealer() { return dealer; },
      get order() { return order; },
      get nA() { return n - T.P.size; },
      activeOrder: () => order.filter((i) => !T.P.has(i)),
      /** Vor Spiel gi (last: vor dem nächsten, noch nicht gespielten Spiel). */
      at(gi, last) {
        for (const c of sitz) {
          if (c.beforeGame === gi || (last && c.beforeGame > gi)) {
            order = c.order.slice();
            if (c.dealer >= 0 && c.dealer < n) dealer = c.dealer;
          }
        }
        T.P = passivSet(ev, last ? Infinity : gi);
        if (T.P.has(dealer)) dealer = nextActive(order, dealer, T.P);
        if (T.pos >= T.nA) { T.round++; T.pos = 0; } // weniger Spieler: die Runde ist schon voll
      },
      /** Nach einem Spiel: Geber weiter. Liefert true, wenn die Runde damit zu Ende ist. */
      advance() {
        dealer = nextActive(order, dealer, T.P);
        T.pos++;
        if (T.pos >= T.nA) { T.round++; T.pos = 0; return true; }
        return false;
      },
    };
    return T;
  }

  /**
   * Spielt einen Abend von vorne durch und liefert alle Ergebnisse.
   * Weil alles aus der Liste der Spiele berechnet wird, wirken Korrekturen sofort auf alles Spätere.
   */
  function replay(session) {
    const S = normalizeSettings(session.settings);
    const n = session.players.length;
    const T = tableTracker(session, n);
    const queue = [];
    const st = startValues(session);
    const totals = st.tacken.slice();
    const results = [];
    const extraBock = session.bockExtra || []; // [{afterGame: index}] von Hand nachgetragen
    // Mit passiven Spielern: Geld wird je Spiel nur unter den Anwesenden verrechnet (rel, in Tacken)
    const nurG = S.schreibweise === "nurGewinner";
    const relStart = nurG ? st.tacken.map((t) => t - st.tacken.reduce((a, b) => a + b, 0) / (n || 1)) : st.tacken.slice();
    const rel = relStart.slice();

    const pushExtra = (gi) => {
      for (const e of extraBock) if (e.afterGame === gi) (e.minus ? removeBockRound : addBockRound)(queue, T.nA, S);
    };
    T.at(0);
    pushExtra(-1);

    session.games.forEach((g, gi) => {
      T.at(gi);
      const P = T.P;
      const raw = queue.length ? queue.shift() : 0;
      const level = S.bock ? Math.min(raw, S.bockMax) : 0;
      const sitting = session.players.map((_, i) => i).filter((i) => !(g.active || []).includes(i) && !P.has(i));
      const r = evalGame(g, S, level, sitting);
      r.level = level;
      r.dealer = T.dealer;
      r.sitting = sitting;
      r.passiv = [...P].sort((a, b) => a - b);
      r.round = T.round;
      r.inRound = T.pos + 1;
      r.triggers = S.bock ? bockTriggers(g, S, r) : [];
      capGame(r, S, T.nA);
      r.bockRounds = S.bock ? (S.bockProSpiel === "jeder" ? r.triggers.length : Math.min(1, r.triggers.length)) : 0;
      for (let k = 0; k < r.bockRounds; k++) addBockRound(queue, T.nA, S);
      const advance = !(g.pflicht && S.pflichtGeberBleibt);
      r.advance = advance;
      r.roundEnd = advance ? T.advance() : false;
      for (const [p, v] of Object.entries(r.scores)) totals[p] += v;
      if (T.any) {
        const pres = session.players.map((_, i) => i).filter((i) => !P.has(i));
        const avg = nurG ? pres.reduce((a, i) => a + (r.scores[i] || 0), 0) / (pres.length || 1) : 0;
        for (const i of pres) rel[i] += (r.scores[i] || 0) - avg;
      }
      r.cum = totals.slice();
      results.push(r);
      if (S.bock) pushExtra(gi);
    });

    T.at(session.games.length, true);
    const nextLevel = S.bock ? Math.min(queue[0] || 0, S.bockMax) : 0;
    const planned = S.geplanteRunden;
    const round = T.round;
    return {
      S,
      results,
      totals,
      start: st,
      rel: T.any ? rel : undefined,
      relStart: T.any ? relStart : undefined,
      next: {
        dealer: T.dealer,
        sitting: sitOut(T.dealer, T.nA, S, T.activeOrder()),
        passiv: [...T.P].sort((a, b) => a - b),
        order: T.order.slice(),
        round,
        inRound: T.pos + 1,
        level: nextLevel,
        queue: S.bock ? queue.map((x) => Math.min(x, S.bockMax)) : [],
        gamesLeftInRound: T.nA - T.pos,
        lastRound: planned > 0 && round === planned,
        plannedDone: planned > 0 && round > planned,
      },
    };
  }

  /**
   * Höchstbetrag pro Spiel: Der Spielwert je Spieler (was ein Gegenspieler zahlt oder bekommt) ist gedeckelt,
   * umgerechnet in Tacken. Alle Beträge des Spiels werden im selben Verhältnis gekürzt, ein Solist
   * zahlt oder bekommt also höchstens das Limit mal Zahl der Gegenspieler.
   * Direkt eingetragene Spiele haben keinen Spielwert: Dort zahlt niemand mehr als das Limit.
   * Setzt r.capped (Spieler, die abgeben und gekürzt wurden), r.uncapped und r.capFactor.
   */
  function capGame(r, S, n) {
    r.capped = [];
    const cent = Number(S.tackenCent) || 0;
    const L = Number(S.limitEuro) || 0;
    if (!L || !cent || S.limitModus !== "spiel") return;
    const Lt = (L * 100) / cent;
    const keys = Object.keys(r.scores).map(Number);
    const round2 = (v) => Math.round(v * 100) / 100;
    if (!r.direkt) {
      const v = Math.abs(Number(r.value) || 0);
      if (v <= Lt + 1e-9) return;
      const f = Lt / v;
      r.uncapped = Object.assign({}, r.scores);
      const payers = S.schreibweise === "nurGewinner" ? keys.filter((p) => !r.scores[p]) : keys.filter((p) => r.scores[p] < 0);
      for (const p of keys) r.scores[p] = round2(r.scores[p] * f);
      r.capped = payers;
      r.capFactor = f;
      return;
    }
    // Direkt: Verluste je Spieler deckeln, Gewinner anteilig kürzen (bei "nur Gewinner" gegen den Durchschnitt)
    const avg = S.schreibweise === "nurGewinner" ? keys.reduce((a, p) => a + r.scores[p], 0) / (n || 1) : 0;
    const z = {};
    for (const p of keys) z[p] = r.scores[p] - avg;
    let cut = 0;
    const capped = [];
    for (const p of keys) if (z[p] < -Lt - 1e-9) { cut += -Lt - z[p]; z[p] = -Lt; capped.push(p); }
    if (!cut) return;
    const W = keys.reduce((a, p) => a + (z[p] > 0 ? z[p] : 0), 0);
    if (W <= 0) return;
    r.uncapped = Object.assign({}, r.scores);
    for (const p of keys) {
      if (z[p] > 0) z[p] -= (cut * z[p]) / W;
      r.scores[p] = round2(z[p] + avg);
    }
    r.capped = capped;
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
  function balances(totals, S, startCents, rel) {
    const cent = Number(S.tackenCent) || 0;
    const add = (i) => (startCents ? startCents[i] || 0 : 0);
    // Mit passiven Spielern: je Spiel nur unter den Anwesenden verrechnet (siehe replay)
    if (rel) return rel.map((t, i) => t * cent + add(i));
    if (S.schreibweise === "nurGewinner") {
      const avg = totals.reduce((a, b) => a + b, 0) / (totals.length || 1);
      return totals.map((t, i) => (t - avg) * cent + add(i));
    }
    return totals.map((t, i) => t * cent + add(i));
  }
  /** Geld eines durchgerechneten Abends (inklusive Übertrag). */
  function money(rp) {
    const b = balances(rp.totals, rp.S, rp.start.cents, rp.rel);
    return rp.S.limitModus === "spiel" ? b.map((v) => Math.round(v)) : capBalances(b, rp.S);
  }

  /**
   * Höchstbetrag pro Abend: niemand zahlt mehr als das Limit.
   * Was dadurch fehlt, wird bei den Gewinnern im Verhältnis ihrer Gewinne abgezogen.
   */
  function capBalances(bal, S) {
    const L = Math.round((Number(S.limitEuro) || 0) * 100);
    const out = bal.map((v) => Math.round(v));
    if (!L) return out;
    let cut = 0;
    for (let i = 0; i < out.length; i++) if (out[i] < -L) { cut += -L - out[i]; out[i] = -L; }
    if (!cut) return out;
    const W = out.reduce((a, v) => a + (v > 0 ? v : 0), 0);
    if (W <= 0) return out;
    const target = out.reduce((a, v) => a + v, 0) - cut;
    const res = out.map((v) => (v > 0 ? Math.round(v - (cut * v) / W) : v));
    // Rundungscent beim größten Gewinner ausgleichen, damit die Summe stimmt
    const diff = target - res.reduce((a, v) => a + v, 0);
    if (diff) { let k = 0; res.forEach((v, i) => { if (v > res[k]) k = i; }); res[k] += diff; }
    return res;
  }
  /** Wer hat das Limit erreicht? */
  function capped(rp) {
    const L = Math.round((Number(rp.S.limitEuro) || 0) * 100);
    if (!L || rp.S.limitModus === "spiel") return [];
    return balances(rp.totals, rp.S, rp.start.cents, rp.rel).map((v, i) => (Math.round(v) < -L ? i : -1)).filter((i) => i >= 0);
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

  /**
   * Vorab abgerechnet: session.abgerechnet = [{ id, p, ts, nach, zahlungen: [[von, an, cent]] }].
   * Bereits gezahlte Beträge werden vom Endstand abgezogen, damit am Ende nur noch der Rest offen ist.
   */
  function nachVorab(bal, session) {
    const out = bal.map((v) => Math.round(v));
    for (const a of (session && session.abgerechnet) || []) {
      for (const z of (a && a.zahlungen) || []) {
        const [f, t, c] = z;
        if (out[f] == null || out[t] == null || !(c > 0)) continue;
        out[f] += c;
        out[t] -= c;
      }
    }
    return out;
  }
  /** Zahlungen, mit denen Spieler p jetzt ausgeglichen ist (bal schon nach früheren Vorab-Zahlungen). */
  function vorabZahlungen(bal, p) {
    return transfers(bal).filter((z) => z[0] === p || z[1] === p);
  }

  function pflichtOffen(session) {
    const S = normalizeSettings(session.settings);
    const done = session.players.map(() => 0);
    for (const g of session.games) if (g.kind === "solo" && g.pflicht) done[g.soloist]++;
    return done.map((d) => Math.max(0, S.pflichtAnzahl - d));
  }

  /** Prüft eine Eingabe. Liefert eine Liste verständlicher Probleme. */
  /** Ausdrücklich als 0 eingetragenes Spiel ohne Zusatztacken (ohne S: nur das Tacken-Feld). */
  function isNullspiel(g, S) {
    if (g.kind === "direkt" || g.tacken == null || String(g.tacken).trim() === "" || Number(g.tacken) !== 0) return false;
    return S ? baseTacken(g, S) === 0 : !g.zusatzFrei && !Object.values(g.zusatz || {}).some((c) => c);
  }

  /** Muss beim Normalspiel Re oder Kontra angetippt werden? Ja, wenn verdoppelt wurde und nur ein Kontra-Sieg Bock gibt. */
  function parteiNoetig(g, S) {
    return g.kind === "normal" && !!S.bock && S.bockGegenansage === "kontra" && dopplungen(g, S) >= gegenStufe(S);
  }

  /** Prüft ein Spiel. Leeres Tacken-Feld zählt als 0. S (Regeln) wird für das Nullspiel ohne Gewinner gebraucht. */
  function validateGame(g, nPlayers, S) {
    const p = [];
    const act = g.active || [];
    if (act.length !== 4) p.push(`Wähle genau 4 Spieler am Tisch (gerade ${act.length}).`);
    if (g.kind === "direkt") {
      const vals = act.map((x) => Number((g.direkt || {})[x]) || 0);
      if (!vals.some((v) => v !== 0)) p.push("Trage mindestens einen Betrag ein.");
      return p;
    }
    const t = g.tacken == null ? "" : String(g.tacken).trim();
    if (t !== "" && !isFinite(Number(t))) p.push("Trage die Tacken als Zahl ein.");
    if (g.kind === "solo") {
      if (typeof g.soloWon !== "boolean") p.push("Hat der Solist gewonnen oder verloren?");
      if (!act.includes(g.soloist)) p.push("Wer hat das Solo gespielt?");
    } else {
      const w = (g.winners || []).filter((x) => act.includes(x));
      // Nullspiel: ausdrücklich 0 Tacken und keine Zusatztacken, dann braucht es keine Gewinner
      if (w.length !== 2 && !(w.length === 0 && isNullspiel(g, S))) p.push(S ? "Tippe die zwei Gewinner an oder „Nullspiel“." : "Tippe die zwei Gewinner an.");
      // Gegenansage: Ob Re oder Kontra gewonnen hat, entscheidet über die Bockrunde. Darum dann Pflicht.
      if (w.length === 2 && S && parteiNoetig(g, S) && g.partei !== "re" && g.partei !== "kontra") p.push("Verdoppelt: Hat Re oder Kontra gewonnen? Davon hängt die Bockrunde ab.");
    }
    return p;
  }

  function euro(cents) {
    const v = Math.round(cents);
    const a = Math.abs(v);
    return (v < 0 ? "−" : "") + Math.floor(a / 100) + "," + String(a % 100).padStart(2, "0") + " €";
  }

  const api = {
    BOCK_NAMES, AUTO_TRIGGERS, uid, gegenStufe, passivEvents, passivSet, passivAt, nextActive, tableTracker, nachVorab, vorabZahlungen, dopplungsStufen, dopplungen, defaultSettings, normalizeSettings, sitOut, validOrder, baseTacken, capBalances, capped, capGame, direktScores,
    evalGame, bockTriggers, replay, balances, money, startValues, transfers, pflichtOffen, validateGame, isNullspiel, parteiNoetig, euro,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DK = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
