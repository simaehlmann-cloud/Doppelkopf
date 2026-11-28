const test = require("node:test");
const assert = require("node:assert/strict");
const DK = require("../www/logic.js");

const S = () => DK.normalizeSettings({});
const normal = (o) => Object.assign({ kind: "normal", active: [0, 1, 2, 3], winners: [0, 1], tacken: 3, zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [] }, o);
const solo = (o) => Object.assign({ kind: "solo", active: [0, 1, 2, 3], soloist: 0, soloWon: true, tacken: 3, zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [] }, o);
const session = (games, players = ["A", "B", "C", "D"], settings = {}) => ({ players, startDealer: 0, settings, games });
const sum = (arr) => arr.reduce((a, b) => a + b, 0);

test("Normalspiel: Gewinner +, Verlierer −, Summe null", () => {
  const r = DK.evalGame(normal(), S(), 0, []);
  assert.deepEqual(r.scores, { 0: 3, 1: 3, 2: -3, 3: -3 });
});

test("Zusatztacken und freie Zusatztacken zählen zum Grundwert", () => {
  const r = DK.evalGame(normal({ zusatz: { fuchs: 2, karlchen: 1 }, zusatzFrei: -1 }), S(), 0, []);
  assert.equal(r.base, 3 + 2 + 1 - 1);
});

test("Verdoppeln: Gegenansage ×2, Sub ×4, In ×8, danach Schluss", () => {
  assert.equal(DK.evalGame(normal({ dopplungen: 0 }), S(), 0, []).value, 3);
  assert.equal(DK.evalGame(normal({ dopplungen: 1 }), S(), 0, []).value, 6);
  assert.equal(DK.evalGame(normal({ dopplungen: 2 }), S(), 0, []).value, 12);
  assert.equal(DK.evalGame(normal({ dopplungen: 3 }), S(), 0, []).value, 24);
  assert.equal(DK.evalGame(normal({ dopplungen: 5 }), S(), 0, []).value, 24);
});

test("Ohne In bzw. ohne Sub und In endet das Verdoppeln früher", () => {
  assert.equal(DK.evalGame(normal({ dopplungen: 3 }), DK.normalizeSettings({ inErlaubt: false }), 0, []).value, 12);
  assert.equal(DK.evalGame(normal({ dopplungen: 3 }), DK.normalizeSettings({ inErlaubt: false, subErlaubt: false }), 0, []).value, 6);
  assert.deepEqual(DK.dopplungsStufen(DK.normalizeSettings({ subErlaubt: false })), ["Gegenansage", "In"]);
});

test("Eigene Faktoren multiplizieren zusätzlich", () => {
  const St = DK.normalizeSettings({ faktoren: [{ id: "x", name: "Schweinchen", mult: 2, on: true }] });
  assert.equal(DK.evalGame(normal({ dopplungen: 1, faktoren: ["x"] }), St, 0, []).value, 12);
});

test("Standard: 10 Cent pro Tacken, keine vorgegebenen Faktoren", () => {
  assert.equal(S().tackenCent, 10);
  assert.deepEqual(S().faktoren, []);
});

test("Gegenansage: Standard nur wenn Kontra gewinnt, alte Schalter werden übernommen", () => {
  // Standard: Gegenansage ohne Partei oder mit Re-Sieg löst nichts aus
  let rp = DK.replay(session([normal({ dopplungen: 1 }), normal({ dopplungen: 1, partei: "re" }), normal()]));
  assert.deepEqual(rp.results[0].triggers, []);
  assert.deepEqual(rp.results[1].triggers, []);
  assert.equal(rp.results[2].level, 0);
  // Kontra gewinnt mit Gegenansage: Bock
  rp = DK.replay(session([normal({ dopplungen: 1, partei: "kontra" }), normal()]));
  assert.deepEqual(rp.results[0].triggers, ["Gegenansage, Kontra gewinnt"]);
  assert.equal(rp.results[1].level, 1);
  // Kontra ohne Gegenansage: nichts
  assert.deepEqual(DK.replay(session([normal({ partei: "kontra" })])).results[0].triggers, []);
  // "immer" wie früher
  rp = DK.replay(session([normal({ dopplungen: 1 }), normal()], undefined, { bockGegenansage: "immer" }));
  assert.deepEqual(rp.results[0].triggers, ["Gegenansage"]);
  // Migration: alter Schalter aus bleibt aus, an wird zum neuen Standard
  assert.equal(DK.normalizeSettings({ bockAuto: { reKontra: false } }).bockGegenansage, "aus");
  assert.equal(DK.normalizeSettings({ bockAuto: { gegenansage: false } }).bockGegenansage, "aus");
  assert.equal(DK.normalizeSettings({ bockAuto: { gegenansage: true } }).bockGegenansage, "kontra");
  assert.equal(DK.normalizeSettings({}).bockGegenansage, "kontra");
  assert.equal(DK.replay(session([normal({ dopplungen: 1, partei: "kontra" })], undefined, { bockGegenansage: "aus" })).results[0].triggers.length, 0);
});

test("Mehrere Auslöser in einem Spiel: Standard nur eine Bockrunde", () => {
  const g = () => ({ kind: "solo", soloist: 0, soloWon: false, tacken: 0, active: [0, 1, 2, 3], bockHand: ["herzfehl"] });
  let rp = DK.replay(session([g(), normal(), normal(), normal(), normal()]));
  assert.equal(rp.results[0].triggers.length, 3); // Solo verloren, 0 Tacken, Herz-Fehl
  assert.equal(rp.results[0].bockRounds, 1);
  assert.deepEqual(rp.results.slice(1).map((r) => r.level), [1, 1, 1, 1]);
  assert.deepEqual(rp.next.queue, []);
  rp = DK.replay(session([g(), normal()], undefined, { bockProSpiel: "jeder" }));
  assert.equal(rp.results[0].bockRounds, 3);
  assert.equal(rp.results[1].level, 2); // gedeckelt auf bockMax 2 (Doppelbock)
});

test("Solo gewonnen: Solist ×3, Gegner je −1", () => {
  const r = DK.evalGame(solo(), S(), 0, [4]);
  assert.deepEqual(r.scores, { 0: 9, 1: -3, 2: -3, 3: -3 });
});

test("Solo verloren dreht die Vorzeichen", () => {
  const r = DK.evalGame(solo({ soloWon: false }), S(), 0, []);
  assert.deepEqual(r.scores, { 0: -9, 1: 3, 2: 3, 3: 3 });
});

test("Solo zählt doppelt", () => {
  const r = DK.evalGame(solo(), DK.normalizeSettings({ soloModus: "doppelt" }), 0, []);
  assert.equal(r.scores[0], 18);
});

test("Aussetzer zählt im Solo als Gegenspieler", () => {
  const r = DK.evalGame(solo(), DK.normalizeSettings({ aussetzerImSolo: true }), 0, [4]);
  assert.equal(r.scores[0], 12);
  assert.equal(r.scores[4], -3);
  assert.equal(sum(Object.values(r.scores)), 0);
});

test("Nur Gewinner schreiben: Verlierer bekommen 0, Abrechnung gegen den Durchschnitt", () => {
  const St = DK.normalizeSettings({ schreibweise: "nurGewinner", tackenCent: 10 });
  const r = DK.evalGame(normal(), St, 0, []);
  assert.deepEqual(r.scores, { 0: 3, 1: 3, 2: 0, 3: 0 });
  const bal = DK.balances([3, 3, 0, 0], St);
  assert.deepEqual(bal, [15, 15, -15, -15]);
});

test("5 Spieler: Geber setzt aus und rückt weiter", () => {
  assert.deepEqual(DK.sitOut(0, 5, S()), [0]);
  assert.deepEqual(DK.sitOut(2, 6, S()), [2, 5]);
  assert.equal(DK.sitOut(0, 5, DK.normalizeSettings({ aussetzen: "manuell" })), null);
});

test("Verlorenes Solo löst eine Bockrunde für die nächsten 4 Spiele aus", () => {
  const games = [solo({ soloWon: false }), normal(), normal(), normal(), normal(), normal()];
  const rp = DK.replay(session(games));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1, 1, 1, 0]);
  assert.equal(rp.results[1].scores[0], 6);
});

test("Bock auf Bock wird Doppelbock (Überlagern)", () => {
  const games = [solo({ soloWon: false }), solo({ soloWon: false }), normal(), normal(), normal(), normal()];
  const rp = DK.replay(session(games));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 2, 2, 2, 1]);
});

test("Anhängen statt Überlagern bleibt bei ×2", () => {
  const games = [solo({ soloWon: false }), solo({ soloWon: false }), normal(), normal(), normal(), normal(), normal(), normal(), normal(), normal()];
  const rp = DK.replay(session(games, undefined, { bockModus: "anhaengen" }));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1, 1, 1, 1, 1, 1, 1, 0]);
});

test("Höchste Bock-Stufe wird begrenzt", () => {
  const games = [solo({ soloWon: false }), solo({ soloWon: false }), solo({ soloWon: false }), normal()];
  const rp = DK.replay(session(games, undefined, { bockMax: 1 }));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1, 1]);
});

test("Eigener Auslöser (Herz-Fehl) und Bockrunde von Hand", () => {
  const rp = DK.replay(session([normal({ bockHand: ["herzfehl"] }), normal()]));
  assert.deepEqual(rp.results[0].triggers, ["Herz-Fehl geht durch"]);
  assert.equal(rp.results[1].level, 1);
  const s2 = session([normal(), normal()]);
  s2.bockExtra = [{ afterGame: 0 }];
  assert.equal(DK.replay(s2).results[1].level, 1);
});

test("Ohne Bock in den Einstellungen gibt es keine Bockrunden", () => {
  const rp = DK.replay(session([solo({ soloWon: false }), normal()], undefined, { bock: false }));
  assert.equal(rp.results[1].level, 0);
});

test("Pflichtsolo: Geber gibt noch einmal", () => {
  const rp = DK.replay(session([solo({ pflicht: true }), normal()]));
  assert.equal(rp.results[0].dealer, 0);
  assert.equal(rp.results[1].dealer, 0);
  assert.equal(rp.next.dealer, 1);
  assert.deepEqual(DK.pflichtOffen(session([solo({ pflicht: true })])), [0, 1, 1, 1]);
});

test("Summe aller Punkte ist bei Nullsumme immer null", () => {
  const games = [normal(), solo({ soloWon: false, dopplungen: 2 }), normal({ winners: [2, 3], zusatz: { alten: 1 } }), solo({ soloist: 2 })];
  const rp = DK.replay(session(games));
  assert.equal(sum(rp.totals), 0);
});

test("Letzte Runde wird erkannt", () => {
  const games = Array.from({ length: 4 }, () => normal());
  const rp = DK.replay(session(games, undefined, { geplanteRunden: 2 }));
  assert.equal(rp.next.round, 2);
  assert.equal(rp.next.lastRound, true);
  const rp2 = DK.replay(session(Array.from({ length: 8 }, () => normal()), undefined, { geplanteRunden: 2 }));
  assert.equal(rp2.next.plannedDone, true);
});

test("Zahlungen gleichen sich exakt aus", () => {
  const tr = DK.transfers([500, -200, -300, 0]);
  assert.deepEqual(tr, [[2, 0, 300], [1, 0, 200]]);
  const tr2 = DK.transfers([33.4, 33.3, -33.3, -33.4]);
  const paid = tr2.reduce((a, t) => a + t[2], 0);
  assert.equal(paid, 66);
});

test("Eingabe-Prüfung", () => {
  assert.equal(DK.validateGame(normal(), 4).length, 0);
  assert.ok(DK.validateGame(normal({ winners: [0] }), 4).length);
  assert.ok(DK.validateGame(solo({ soloWon: undefined }), 4).length);
  assert.deepEqual(DK.validateGame(normal({ tacken: "" }), 4), []); // leeres Feld zählt seit 2.14.1 als 0;
});

test("Euro-Format", () => {
  assert.equal(DK.euro(125), "1,25 €");
  assert.equal(DK.euro(-5), "−0,05 €");
});

test("Alte Re/Kontra-Faktoren aus Version 2.0 werden entfernt", () => {
  const St = DK.normalizeSettings({ faktoren: [{ id: "re", name: "Re angesagt", mult: 2, on: true }, { id: "y", name: "Eigen", mult: 3, on: true }] });
  assert.deepEqual(St.faktoren.map((f) => f.id), ["y"]);
});

test("Startwerte in Tacken zählen im Stand und im Geld", () => {
  const s = session([normal()]);
  s.start = { unit: "tacken", values: [10, -4, -6, 0] };
  const rp = DK.replay(s);
  assert.deepEqual(rp.totals, [13, -1, -9, -3]);
  assert.deepEqual(DK.money(rp), [130, -10, -90, -30]);
  assert.equal(rp.results[0].scores[0], 3);
});

test("Startwerte in Euro zählen nur im Geld", () => {
  const s = session([normal()]);
  s.start = { unit: "euro", values: [1.5, -0.5, -1, 0] };
  const rp = DK.replay(s);
  assert.deepEqual(rp.totals, [3, 3, -3, -3]);
  assert.deepEqual(DK.money(rp), [180, -20, -130, -30]);
  assert.equal(DK.transfers(DK.money(rp)).reduce((a, t) => a + t[2], 0), 180);
});

test("Ohne Startwerte ändert sich nichts", () => {
  const rp = DK.replay(session([normal()]));
  assert.equal(rp.start.any, false);
  assert.deepEqual(DK.money(rp), [30, 30, -30, -30]);
});

test("Sitzordnung ändern: bisherige Geber bleiben, danach neue Reihenfolge", () => {
  const s = session([normal(), normal(), normal()]);
  s.sitz = [{ beforeGame: 2, order: [0, 2, 1, 3], dealer: 2 }];
  const rp = DK.replay(s);
  assert.deepEqual(rp.results.map((r) => r.dealer), [0, 1, 2]);
  assert.equal(rp.next.dealer, 1); // nach 2 kommt in der neuen Ordnung 1
  assert.deepEqual(rp.next.order, [0, 2, 1, 3]);
  assert.deepEqual(rp.totals, [9, 9, -9, -9]); // Punkte unverändert
});

test("Sitzordnung ab dem nächsten Spiel wirkt sofort auf den nächsten Geber", () => {
  const s = session([normal()], ["A", "B", "C", "D", "E"]);
  s.games[0].active = [1, 2, 3, 4];
  s.sitz = [{ beforeGame: 1, order: [0, 3, 1, 2, 4], dealer: 3 }];
  const rp = DK.replay(s);
  assert.equal(rp.next.dealer, 3);
  assert.deepEqual(rp.next.sitting, [3]);
});

test("Bei 6 Spielern setzt der Gegenüber des Gebers laut Sitzordnung aus", () => {
  const s = session([], ["A", "B", "C", "D", "E", "F"]);
  s.sitz = [{ beforeGame: 0, order: [0, 5, 1, 4, 2, 3], dealer: 0 }];
  assert.deepEqual(DK.replay(s).next.sitting, [0, 4]);
});

test("Ungültige Sitzordnung wird ignoriert", () => {
  const s = session([normal()]);
  s.sitz = [{ beforeGame: 1, order: [0, 0, 1, 2], dealer: 3 }];
  assert.equal(DK.replay(s).next.dealer, 1);
  assert.equal(DK.validOrder([3, 1, 0, 2], 4), true);
  assert.equal(DK.validOrder([3, 1, 0], 4), false);
});

test("Bockrunde streichen: Doppelbock wird Bock, einfacher Bock verschwindet", () => {
  const games = [solo({ soloWon: false }), solo({ soloWon: false }), normal(), normal(), normal(), normal()];
  const s = session(games);
  s.bockExtra = [{ afterGame: 1, minus: true }];
  assert.deepEqual(DK.replay(s).results.map((r) => r.level), [0, 1, 1, 1, 1, 0]);
  const s2 = session([solo({ soloWon: false }), normal(), normal()]);
  s2.bockExtra = [{ afterGame: 0, minus: true }];
  const rp2 = DK.replay(s2);
  assert.deepEqual(rp2.results.map((r) => r.level), [0, 0, 0]);
  assert.deepEqual(rp2.next.queue, []);
});

test("Bockrunde streichen beim Anhängen nimmt die nächste Runde weg", () => {
  const s = session([solo({ soloWon: false }), solo({ soloWon: false })], undefined, { bockModus: "anhaengen" });
  s.bockExtra = [{ afterGame: 1, minus: true }];
  const rp = DK.replay(s);
  assert.equal(rp.next.queue.length, 3); // 7 Bockspiele offen, Streichen nimmt 4 weg
  s.bockExtra = [];
  assert.equal(DK.replay(s).next.queue.length, 7);
});

test("Streichen ohne offene Bockrunde ändert nichts", () => {
  const s = session([normal(), normal()]);
  s.bockExtra = [{ afterGame: 0, minus: true }];
  assert.deepEqual(DK.replay(s).results.map((r) => r.level), [0, 0]);
});

test("Direkt eintragen in Tacken: Werte gelten genau so, ohne Bock", () => {
  const d = { kind: "direkt", active: [0, 1, 2, 3], direkt: { 0: 5, 1: -1, 2: -2, 3: -2 }, unit: "tacken" };
  const s = session([solo({ soloWon: false }), d]);
  const rp = DK.replay(s);
  assert.equal(rp.results[1].level, 1); // Bockrunde läuft, zählt aber nicht
  assert.deepEqual(rp.results[1].scores, { 0: 5, 1: -1, 2: -2, 3: -2 });
  assert.deepEqual(rp.results[1].triggers, []);
});

test("Direkt eintragen in Euro wird mit dem Tackenwert umgerechnet", () => {
  const d = { kind: "direkt", active: [0, 1, 2, 3], direkt: { 0: 0.4, 1: -0.4 }, unit: "euro" };
  const rp = DK.replay(session([d]));
  assert.deepEqual(rp.totals, [4, -4, 0, 0]);
  assert.deepEqual(DK.money(rp), [40, -40, 0, 0]);
  assert.deepEqual(DK.validateGame({ kind: "direkt", active: [0, 1, 2, 3], direkt: {} }, 4), ["Trage mindestens einen Betrag ein."]);
});

test("Höchstbetrag: niemand zahlt mehr, Gewinner bekommen anteilig weniger", () => {
  const S = DK.normalizeSettings({ limitEuro: 5, limitModus: "abend" });
  const out = DK.capBalances([900, 300, -730, -470], S);
  assert.deepEqual(out.slice(2), [-500, -470]);
  assert.equal(out.reduce((a, b) => a + b, 0), 0);
  assert.equal(out[0], 900 - Math.round((230 * 900) / 1200));
  const s = session([normal({ tacken: 80 })], undefined, { limitEuro: 5, limitModus: "abend" });
  const rp = DK.replay(s);
  assert.deepEqual(DK.money(rp), [500, 500, -500, -500]);
  assert.deepEqual(DK.capped(rp), [2, 3]);
  assert.deepEqual(DK.capBalances([900, -900], DK.normalizeSettings({})), [900, -900]);
});

test("Schwarz: Standard ×2 ohne Bock, einstellbar +1 oder mit Bock", () => {
  const r = DK.evalGame(normal({ tacken: 3, schwarz: true }), S(), 0, []);
  assert.equal(r.value, 6);
  assert.deepEqual(DK.bockTriggers(normal({ schwarz: true }), S(), r), []);
  const S2 = DK.normalizeSettings({ schwarzWertung: "plus1", schwarzBock: true });
  const r2 = DK.evalGame(normal({ tacken: 3, schwarz: true }), S2, 0, []);
  assert.equal(r2.value, 4);
  assert.deepEqual(DK.bockTriggers(normal({ schwarz: true }), S2, r2), ["Schwarz"]);
  assert.equal(DK.evalGame(solo({ tacken: 2, schwarz: true }), S(), 0, []).scores[0], 12);
  assert.equal(DK.normalizeSettings({ schwarzWertung: "quatsch" }).schwarzWertung, "x2");
});

test("Direkt eingetragen mit „Löst Bock aus“ startet eine Bockrunde", () => {
  const d = { kind: "direkt", active: [0, 1, 2, 3], direkt: { 0: 2, 1: -2 }, unit: "tacken", bock: true };
  const rp = DK.replay(session([d, normal(), normal()]));
  assert.equal(rp.results[0].triggers.length, 1);
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1]);
  const rp2 = DK.replay(session([Object.assign({}, d, { bock: false }), normal()]));
  assert.equal(rp2.results[1].level, 0);
});

test("Höchstbetrag pro Spiel: jedes Spiel einzeln gedeckelt, Standard ist pro Spiel", () => {
  assert.equal(DK.normalizeSettings({}).limitModus, "spiel");
  // 10 Cent pro Tacken, Limit 5 € = 50 Tacken pro Spiel
  const s = session([normal({ tacken: 80 }), normal({ tacken: 30 })], undefined, { limitEuro: 5 });
  const rp = DK.replay(s);
  assert.deepEqual(rp.results[0].capped, [2, 3]);
  assert.deepEqual(rp.results[0].scores, { 0: 50, 1: 50, 2: -50, 3: -50 });
  assert.deepEqual(rp.results[1].capped, []);
  assert.deepEqual(rp.totals, [80, 80, -80, -80]);
  assert.deepEqual(DK.money(rp), [800, 800, -800, -800]); // pro Abend wäre bei 5 € Schluss
  assert.deepEqual(DK.capped(rp), []);
  // Solo verloren: jeder Gegner bekommt höchstens 5 €, der Solist zahlt also höchstens 15 €
  const so = session([{ kind: "solo", soloist: 0, soloWon: false, tacken: 60, active: [0, 1, 2, 3] }], undefined, { limitEuro: 5 });
  const r = DK.replay(so).results[0];
  assert.equal(r.value, 60); // 6 € je Gegner, ungekürzt zahlte der Solist 18 €
  assert.deepEqual(r.capped, [0]);
  assert.deepEqual(r.scores, { 0: -150, 1: 50, 2: 50, 3: 50 });
  // Solo gewonnen: Gegner zahlen je höchstens 5 €, Solist bekommt höchstens 15 €
  const sw = DK.replay(session([{ kind: "solo", soloist: 1, soloWon: true, tacken: 60, active: [0, 1, 2, 3] }], undefined, { limitEuro: 5 })).results[0];
  assert.deepEqual(sw.scores, { 0: -50, 1: 150, 2: -50, 3: -50 });
  assert.deepEqual(sw.capped, [0, 2, 3]);
  // Solo unter dem Limit bleibt unverändert
  const sk = DK.replay(session([{ kind: "solo", soloist: 0, soloWon: false, tacken: 40, active: [0, 1, 2, 3] }], undefined, { limitEuro: 5 })).results[0];
  assert.deepEqual(sk.capped, []);
  assert.equal(sk.scores[0], -120); // 12 €: unter 15 €, also ungekürzt
  // ohne Limit bleibt alles unverändert
  assert.deepEqual(DK.replay(session([normal({ tacken: 80 })])).results[0].scores, { 0: 80, 1: 80, 2: -80, 3: -80 });
});

test("Kontra tippt „Gegen die Alten“ standardmäßig nicht mehr an", () => {
  assert.equal(DK.normalizeSettings({}).kontraAlten, false);
  assert.equal(DK.normalizeSettings({ kontraAlten: true }).kontraAlten, true);
});

test("Nullspiel: leeres Feld zählt als 0, ohne Gewinner nur bei ausdrücklich 0", () => {
  const S = DK.normalizeSettings({});
  const base = { kind: "normal", active: [0, 1, 2, 3], zusatz: {}, zusatzFrei: 0 };
  // zwei Gewinner, leeres Feld: speicherbar
  assert.deepEqual(DK.validateGame(Object.assign({}, base, { winners: [0, 1], tacken: "" }), 4, S), []);
  // keine Gewinner, leeres Feld: nicht speicherbar (sonst wäre ein leeres Formular sofort ein Spiel)
  assert.equal(DK.validateGame(Object.assign({}, base, { winners: [], tacken: "" }), 4, S).length, 1);
  // keine Gewinner, ausdrücklich 0: Nullspiel
  const n0 = Object.assign({}, base, { winners: [], tacken: 0 });
  assert.deepEqual(DK.validateGame(n0, 4, S), []);
  assert.equal(DK.isNullspiel(n0, S), true);
  // mit Zusatztacken ist es kein Nullspiel mehr
  assert.equal(DK.validateGame(Object.assign({}, base, { winners: [], tacken: 0, zusatzFrei: 1 }), 4, S).length, 1);
  // nur ein Gewinner bleibt ein Fehler
  assert.equal(DK.validateGame(Object.assign({}, base, { winners: [0], tacken: 0 }), 4, S).length, 1);
  // Wertung: alle 0 (kein −0), Bock wird ausgelöst
  const rp = DK.replay(session([n0]));
  assert.ok(Object.values(rp.results[0].scores).every((v) => Object.is(v, 0)));
  assert.ok(rp.results[0].triggers.length >= 1);
  assert.deepEqual(rp.totals, [0, 0, 0, 0]);
});

test("3.1.1: Gegenansage braucht Re oder Kontra, sonst ginge die Bockrunde verloren", () => {
  const S = DK.normalizeSettings({});
  const g = { kind: "normal", active: [0, 1, 2, 3], winners: [2, 3], tacken: 3, dopplungen: 1 };
  assert.ok(DK.parteiNoetig(g, S));
  assert.match(DK.validateGame(g, 4, S).join(" "), /Re oder Kontra/);
  assert.deepEqual(DK.validateGame(Object.assign({}, g, { partei: "kontra" }), 4, S), []);
  assert.deepEqual(DK.validateGame(Object.assign({}, g, { partei: "re" }), 4, S), []);
  // ohne Verdoppelung, ohne Bock oder mit „immer“ bleibt es freiwillig
  assert.deepEqual(DK.validateGame(Object.assign({}, g, { dopplungen: 0 }), 4, S), []);
  assert.deepEqual(DK.validateGame(g, 4, DK.normalizeSettings({ bock: false })), []);
  assert.deepEqual(DK.validateGame(g, 4, DK.normalizeSettings({ bockGegenansage: "immer" })), []);
  // Solo und Nullspiel ohne Gewinner brauchen keine Partei
  assert.deepEqual(DK.validateGame({ kind: "solo", active: [0, 1, 2, 3], soloist: 0, soloWon: true, tacken: 2, dopplungen: 1 }, 4, S), []);
  assert.deepEqual(DK.validateGame({ kind: "normal", active: [0, 1, 2, 3], winners: [], tacken: 0, dopplungen: 1 }, 4, S), []);
});
