const test = require("node:test");
const assert = require("node:assert/strict");
const SK = require("../www/skat.js");

const S = (o) => SK.normalizeSettings(o || {});
const spiel = (o) => Object.assign({ kind: "spiel", active: [0, 1, 2], declarer: 0, typ: "kreuz", spitzen: 1, won: true }, o);
const session = (games, players = ["A", "B", "C"], settings = {}) => ({ game: "skat", players, startDealer: 0, settings, games });
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test("Spielwerte nach Skatordnung", () => {
  const w = (o) => SK.spielwert(spiel(o), S()).wert;
  assert.equal(w({ typ: "kreuz", spitzen: 1 }), 24); // mit 1, Spiel 2 × 12
  assert.equal(w({ typ: "pik", spitzen: 2, hand: true }), 44); // mit 2, Spiel 3, Hand 4 × 11
  assert.equal(w({ typ: "grand", spitzen: 4, hand: true, schneider: true }), 24 * 7);
  assert.equal(w({ typ: "herz", spitzen: 1, schwarz: true }), 10 * 4); // Schwarz zählt Schneider mit
  assert.equal(w({ typ: "karo", spitzen: 1, hand: true, schneiderAngesagt: true }), 9 * 5);
  assert.equal(w({ typ: "kreuz", spitzen: 1, hand: true, ouvert: true }), 12 * 8); // ouvert = Schwarz angesagt
  assert.equal(w({ typ: "null" }), 23);
  assert.equal(w({ typ: "null", hand: true }), 35);
  assert.equal(w({ typ: "null", ouvert: true }), 46);
  assert.equal(w({ typ: "null", ouvert: true, hand: true }), 59);
  assert.equal(SK.spielwert(spiel({ typ: "grand", spitzen: 1 }), S({ grandWert: 20 })).wert, 40);
});

test("Überreizt: verloren, Wert auf das nächste Vielfache des Grundwerts", () => {
  const sw = SK.spielwert(spiel({ typ: "karo", spitzen: 1, won: true, reiz: 23 }), S());
  assert.equal(sw.ueberreizt, true);
  assert.equal(sw.won, false);
  assert.equal(sw.wert, 27);
  const nl = SK.spielwert(spiel({ typ: "null", won: true, reiz: 24 }), S());
  assert.equal(nl.wert, 35);
  assert.equal(SK.spielwert(spiel({ typ: "karo", spitzen: 1, reiz: 23 }), S({ ueberreizt: false })).ueberreizt, false);
});

test("Liste nach Seeger-Fabian: gewonnen +Wert+50, verloren −2×Wert−50, Gegner 40", () => {
  let r = SK.evalGame(spiel(), S(), 0, [], 3);
  assert.deepEqual(r.scores, { 0: 74, 1: 0, 2: 0 });
  r = SK.evalGame(spiel({ won: false }), S(), 0, [], 3);
  assert.deepEqual(r.scores, { 0: -98, 1: 40, 2: 40 });
});

test("Seeger-Fabian ab 4 Spielern: alle anderen bekommen 30, auch der Aussetzer", () => {
  const r = SK.evalGame(spiel({ won: false, active: [1, 2, 3], declarer: 1 }), S(), 0, [0], 4);
  assert.deepEqual(r.scores, { 0: 30, 1: -98, 2: 30, 3: 30 });
});

test("Ohne Seeger-Fabian und verloren einfach", () => {
  const r = SK.evalGame(spiel({ won: false }), S({ seegerFabian: false, verlorenFaktor: 1 }), 0, [], 3);
  assert.deepEqual(r.scores, { 0: -24, 1: 0, 2: 0 });
  const h = SK.evalGame(spiel({ won: false, hand: true }), S({ seegerFabian: false, handVerlorenEinfach: true }), 0, [], 3);
  assert.equal(h.scores[0], -36);
});

test("Kasse: Alleinspieler kassiert von jedem Gegner, Aussetzer zahlen mit (einstellbar)", () => {
  let r = SK.evalGame(spiel({ active: [1, 2, 3], declarer: 1 }), S({ zahlweise: "kasse" }), 0, [0], 4);
  assert.deepEqual(r.scores, { 0: -24, 1: 72, 2: -24, 3: -24 });
  assert.equal(sum(r.scores), 0);
  r = SK.evalGame(spiel({ active: [1, 2, 3], declarer: 1, won: false }), S({ zahlweise: "kasse", aussetzerZahlen: false }), 0, [0], 4);
  assert.deepEqual(r.scores, { 1: -96, 2: 48, 3: 48 });
});

test("Kontra und Re verdoppeln, Bock auch", () => {
  assert.equal(SK.evalGame(spiel({ kontra: 1 }), S({ seegerFabian: false }), 0, [], 3).scores[0], 48);
  assert.equal(SK.evalGame(spiel({ kontra: 2 }), S({ seegerFabian: false }), 0, [], 3).scores[0], 96);
  assert.equal(SK.evalGame(spiel({ kontra: 2 }), S({ seegerFabian: false, kontraRe: false }), 0, [], 3).scores[0], 24);
  assert.equal(SK.evalGame(spiel(), S({ seegerFabian: false, bock: true }), 1, [], 3).scores[0], 48);
});

test("Ramsch: Verlierer bekommt seine Augen minus, Jungfrau und Schieben verdoppeln", () => {
  const R = S({ ramsch: true });
  let r = SK.evalGame({ kind: "ramsch", active: [0, 1, 2], verlierer: 2, augen: 61 }, R, 0, [], 3);
  assert.deepEqual(r.scores, { 0: 0, 1: 0, 2: -61 });
  r = SK.evalGame({ kind: "ramsch", active: [0, 1, 2], verlierer: 2, augen: 61, jungfrau: 1, geschoben: 2 }, R, 0, [], 3);
  assert.equal(r.scores[2], -61 * 8);
  r = SK.evalGame({ kind: "ramsch", active: [0, 1, 2], durchmarsch: 1 }, R, 0, [], 3);
  assert.deepEqual(r.scores, { 0: 0, 1: 120, 2: 0 });
  r = SK.evalGame({ kind: "ramsch", active: [0, 1, 2], verlierer: 0, augen: 50 }, S({ ramsch: true, ramschWertung: "fest", zahlweise: "kasse" }), 0, [], 3);
  assert.deepEqual(r.scores, { 0: -40, 1: 20, 2: 20 });
});

test("Geber und Aussetzer bei 3 bis 7 Spielern", () => {
  assert.deepEqual(SK.sitOut(0, 3, S()), []);
  assert.deepEqual(SK.sitOut(0, 4, S()), [0]);
  assert.deepEqual(SK.tableFor(0, 5), [1, 2, 3]);
  assert.deepEqual(SK.sitOut(0, 5, S()), [0, 4]);
  assert.deepEqual(SK.sitOut(5, 7, S()), [2, 3, 4, 5]);
  assert.equal(SK.sitOut(0, 5, S({ aussetzen: "manuell" })), null);
  const rp = SK.replay(session([spiel({ active: [1, 2, 3], declarer: 1 })], ["A", "B", "C", "D"]));
  assert.equal(rp.next.dealer, 1);
  assert.deepEqual(rp.next.sitting, [1]);
  assert.deepEqual(rp.next.table, [0, 2, 3]);
});

test("Bockrunde nach Kontra: so viele Spiele wie Spieler", () => {
  const games = [spiel({ kontra: 1 }), spiel(), spiel(), spiel(), spiel()];
  const rp = SK.replay(session(games, ["A", "B", "C"], { bock: true, seegerFabian: false }));
  assert.deepEqual(rp.results[0].triggers, ["Kontra gegeben"]);
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1, 1, 0]);
  assert.equal(rp.results[1].scores[0], 48);
});

test("Eingepasst verbraucht kein Bockspiel", () => {
  const games = [spiel({ kontra: 1 }), { kind: "eingepasst", active: [0, 1, 2] }, spiel(), spiel(), spiel(), spiel()];
  const rp = SK.replay(session(games, ["A", "B", "C"], { bock: true }));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 0, 1, 1, 1, 0]);
});

test("Eingepasst zählt 0 und der Geber rückt weiter", () => {
  const rp = SK.replay(session([{ kind: "eingepasst", active: [0, 1, 2] }]));
  assert.deepEqual(rp.totals, [0, 0, 0]);
  assert.equal(rp.next.dealer, 1);
});

test("Abrechnung: Differenz, Durchschnitt und Kasse gehen jeweils auf null auf", () => {
  const rp = SK.replay(session([spiel(), spiel({ declarer: 1, won: false })]));
  // A: +74 +40, B: −98, C: +40
  assert.deepEqual(rp.totals, [114, -98, 40]);
  const cent = (o) => SK.money(Object.assign({}, rp, { S: S(o) }));
  assert.deepEqual(cent({}), [3 * 114 - 56, 3 * -98 - 56, 3 * 40 - 56]);
  assert.equal(cent({}).reduce((a, b) => a + b, 0), 0);
  const avg = cent({ abrechnung: "durchschnitt" });
  assert.equal(avg.reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(cent({ limitEuro: 1 }).filter((v) => v < -100), []);
});

test("Prüfung der Eingabe", () => {
  assert.deepEqual(SK.validateGame(spiel(), 3, S()), []);
  assert.ok(SK.validateGame(spiel({ won: undefined }), 3, S()).length);
  assert.deepEqual(SK.validateGame(spiel({ won: undefined, typ: "karo", reiz: 30 }), 3, S()), []); // überreizt: Ergebnis steht fest
  assert.ok(SK.validateGame(spiel({ spitzen: 5, typ: "grand" }), 3, S()).length);
  assert.ok(SK.validateGame(spiel({ schneiderAngesagt: true }), 3, S()).length);
  assert.ok(SK.validateGame(spiel({ active: [0, 1] }), 3, S()).length);
  assert.ok(SK.validateGame({ kind: "ramsch", active: [0, 1, 2], verlierer: 0, augen: 50 }, 3, S()).length); // Ramsch aus
  assert.deepEqual(SK.validateGame({ kind: "ramsch", active: [0, 1, 2], verlierer: 0, augen: 50 }, 3, S({ ramsch: true })), []);
});

test("Einstellungen werden aufgefüllt und begrenzt", () => {
  const s = SK.normalizeSettings({ zahlweise: "quatsch", centProPunkt: "2,5", bockAuto: { grandHand: true } });
  assert.equal(s.zahlweise, "liste");
  assert.equal(s.centProPunkt, 2.5);
  assert.equal(s.bockAuto.grandHand, true);
  assert.equal(s.bockAuto.kontra, true);
  assert.equal(SK.normalizeSettings(null).centProPunkt, 1);
});

test("3.2: Höchstbetrag pro Spiel kürzt den Spielwert, Seeger-Fabian bleibt", () => {
  // Grand Hand mit 4: 24 × 6 = 144, verloren ×2 = 288 Punkte, 1 Cent → 2,88 €; Limit 1 € → 100 Punkte je Gegner
  const st = { limitEuro: 1, limitModus: "spiel", centProPunkt: 1 };
  const rp = SK.replay(session([spiel({ typ: "grand", spitzen: 4, hand: true, won: false })], ["A", "B", "C"], st));
  const r = rp.results[0];
  assert.equal(r.value, 288);
  assert.deepEqual(r.capped, [0]); // der Alleinspieler zahlt
  assert.equal(r.scores[0], -100 - 50);
  assert.equal(r.scores[1], 40);
  assert.equal(SK.money(rp).reduce((a, b) => a + b, 0), 0);
  // pro Abend (Standard) lässt die Einzelspiele in Ruhe
  const rp2 = SK.replay(session([spiel({ typ: "grand", spitzen: 4, hand: true, won: false })], ["A", "B", "C"], { limitEuro: 1 }));
  assert.equal(rp2.results[0].scores[0], -288 - 50);
  assert.equal(rp2.S.limitModus, "abend");
  // Kasse: je Gegner höchstens das Limit
  const rp3 = SK.replay(session([spiel({ typ: "grand", spitzen: 4, hand: true, won: true })], ["A", "B", "C"], Object.assign({ zahlweise: "kasse" }, st)));
  assert.deepEqual(rp3.results[0].scores, { 0: 200, 1: -100, 2: -100 });
});

test("3.2: Ramschrunde statt Bockrunde", () => {
  const st = { bock: true, bockArt: "ramsch", ramsch: false };
  const games = [spiel({ kontra: 1 }), { kind: "ramsch", active: [0, 1, 2], verlierer: 1, augen: 70 }, spiel({ declarer: 2, active: [0, 1, 2] })];
  const rp = SK.replay(session(games, ["A", "B", "C"], st));
  assert.equal(rp.results[1].ramschRunde, true);
  assert.equal(rp.results[1].level, 0); // zählt nicht doppelt
  assert.equal(rp.results[1].scores[1], -70);
  assert.equal(rp.results[2].ramschRunde, true);
  assert.equal(rp.next.ramschRunde, true); // Runde hat 3 Spiele, eines kommt noch
  assert.deepEqual(SK.validateGame(games[1], 3, rp.S), []); // Ramsch geht in der Ramschrunde, auch wenn Ramsch sonst aus ist
  // beides: Ramsch zählt doppelt, ein normales Spiel in der Runde nicht
  const rp2 = SK.replay(session(games, ["A", "B", "C"], Object.assign({}, st, { bockArt: "beides" })));
  assert.equal(rp2.results[1].scores[1], -140);
  assert.equal(rp2.results[2].level, 0);
  // Standard bleibt Bock
  assert.equal(SK.normalizeSettings({}).bockArt, "bock");
});
