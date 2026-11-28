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

test("Faktoren multiplizieren: Re ×2 und Kontra ×2 = ×4", () => {
  const r = DK.evalGame(normal({ faktoren: ["re", "kontra"] }), S(), 0, []);
  assert.equal(r.value, 12);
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
  const games = [normal(), solo({ soloWon: false, faktoren: ["re"] }), normal({ winners: [2, 3], zusatz: { alten: 1 } }), solo({ soloist: 2 })];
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
  assert.ok(DK.validateGame(normal({ tacken: "" }), 4).length);
});

test("Euro-Format", () => {
  assert.equal(DK.euro(125), "1,25 €");
  assert.equal(DK.euro(-5), "−0,05 €");
});
