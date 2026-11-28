const test = require("node:test");
const assert = require("node:assert/strict");
const QS = require("../www/schnell.js");

const all = (n) => Array.from({ length: n }, (_, i) => i);
const spiel = (werte, o) => Object.assign({ kind: "schnell", active: all(Object.keys(werte).length), werte, bock: null }, o);
const abend = (games, settings = {}, players = ["A", "B", "C", "D"], extra = []) => ({ game: "schnell", players, settings, games, bockExtra: extra });
const sum = (a) => a.reduce((x, y) => x + y, 0);

test("Beträge werden aufaddiert", () => {
  const rp = QS.replay(abend([spiel({ 0: 3, 1: 3, 2: -3, 3: -3 }), spiel({ 0: -1, 1: 2, 2: -1, 3: 0 })]));
  assert.deepEqual(rp.totals, [2, 5, -4, -3]);
  assert.deepEqual(rp.results[1].cum, [2, 5, -4, -3]);
});

test("Bock: Auslöser macht die nächsten Spiele (so viele wie Spieler) doppelt", () => {
  const g = [spiel({ 0: 1, 1: 1, 2: -1, 3: -1 }, { ausloeser: true })];
  for (let k = 0; k < 5; k++) g.push(spiel({ 0: 1, 1: 1, 2: -1, 3: -1 }));
  const rp = QS.replay(abend(g));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1, 1, 1, 0]);
  assert.deepEqual(rp.totals, [1 + 8 + 1, 10, -10, -10]);
});

test("Bock von Hand überschreibt die automatische Stufe", () => {
  const rp = QS.replay(abend([spiel({ 0: 2, 1: -2 }, { bock: 1 }), spiel({ 0: 2, 1: -2 }, { bock: 2 })], {}, ["A", "B"]));
  assert.deepEqual(rp.results.map((r) => r.level), [1, 2]);
  assert.deepEqual(rp.totals, [12, -12]);
  // Bock aus in den Regeln: nichts wird vervielfacht
  const aus = QS.replay(abend([spiel({ 0: 2, 1: -2 }, { bock: 2, ausloeser: true })], { bock: false }, ["A", "B"]));
  assert.deepEqual(aus.totals, [2, -2]);
  assert.equal(aus.next.level, 0);
});

test("Bock-Stufe ist durch bockMax begrenzt, Doppelbock stapelt", () => {
  const g = [spiel({ 0: 1, 1: -1 }, { ausloeser: true }), spiel({ 0: 1, 1: -1 }, { ausloeser: true }), spiel({ 0: 1, 1: -1 })];
  const rp = QS.replay(abend(g, {}, ["A", "B"]));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 2]);
  const hand = QS.replay(abend([spiel({ 0: 1, 1: -1 }, { bock: 4 })], { bockMax: 2 }, ["A", "B"]));
  assert.equal(hand.results[0].level, 2);
});

test("Bockrunde von Hand und gestrichen", () => {
  const g = [spiel({ 0: 1, 1: -1 }), spiel({ 0: 1, 1: -1 }), spiel({ 0: 1, 1: -1 })];
  const rp = QS.replay(abend(g, {}, ["A", "B"], [{ afterGame: 0 }]));
  assert.deepEqual(rp.results.map((r) => r.level), [0, 1, 1]);
  const weg = QS.replay(abend(g, {}, ["A", "B"], [{ afterGame: 0 }, { afterGame: 0, minus: true }]));
  assert.deepEqual(weg.results.map((r) => r.level), [0, 0, 0]);
});

test("Geld: Punkte mal Cent, Summe immer genau 0", () => {
  const rp = QS.replay(abend([spiel({ 0: 7, 1: 0, 2: -3, 3: -4 })], { centProPunkt: 10 }));
  assert.deepEqual(QS.money(rp), [70, 0, -30, -40]);
  // Nur Gewinner eingetragen: gegen den Durchschnitt, trotzdem Summe 0
  const nurPlus = QS.replay(abend([spiel({ 0: 5, 1: 0, 2: 0 })], { centProPunkt: 10 }, ["A", "B", "C"]));
  const m = QS.money(nurPlus);
  assert.equal(sum(m), 0);
  assert.ok(m[0] >= 33 && m[0] <= 34 && m[1] < 0 && m[2] < 0);
});

test("Geld: Euro-Beträge direkt, Cent-genau", () => {
  const rp = QS.replay(abend([spiel({ 0: 1.5, 1: -0.5, 2: -1 }), spiel({ 0: -0.1, 1: 0.1, 2: 0 }, { bock: 1 })], { einheit: "euro" }, ["A", "B", "C"]));
  assert.deepEqual(rp.totals, [130, -30, -100]);
  assert.deepEqual(QS.money(rp), [130, -30, -100]);
});

test("Ohne Geld (0 Cent) stehen alle bei 0 Euro", () => {
  const rp = QS.replay(abend([spiel({ 0: 3, 1: -3 })], { centProPunkt: 0 }, ["A", "B"]));
  assert.deepEqual(QS.money(rp), [0, 0]);
});

test("Rundung: viele Spieler, krumme Durchschnitte, Summe bleibt 0", () => {
  for (let n = 2; n <= 8; n++) {
    const werte = {};
    for (let i = 0; i < n; i++) werte[i] = ((i * 7) % 5) - 1.3;
    const rp = QS.replay(abend([spiel(werte)], { centProPunkt: 3 }, all(n).map(String)));
    assert.equal(sum(QS.money(rp)), 0, `n=${n}`);
  }
});

test("Prüfung: mindestens ein Betrag, alle Spieler dabei", () => {
  assert.equal(QS.validateGame(spiel({ 0: 0, 1: 0 }), 2).length, 1);
  assert.equal(QS.validateGame(spiel({ 0: 1, 1: -1 }), 2).length, 0);
  assert.equal(QS.validateGame(spiel({ 0: 1, 1: -1 }), 3).length, 1);
  assert.equal(QS.summe(spiel({ 0: 1.25, 1: -1 })), 0.25);
});

test("Einstellungen werden aufgeräumt", () => {
  const S = QS.normalizeSettings({ einheit: "dollar", centProPunkt: "-5", bockMax: 9, bockLaenge: "x" });
  assert.equal(S.einheit, "punkte");
  assert.equal(S.centProPunkt, 0);
  assert.equal(S.bockMax, 4);
  assert.equal(S.bockLaenge, 0);
  assert.equal(QS.normalizeSettings({ einheit: "euro" }).tackenCent, 1);
});
