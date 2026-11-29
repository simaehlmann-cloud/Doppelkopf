// Version 3.3: Regeln abschaltbar (Pflichtansage, Solo-Faktor), Zusatztacken „Geklopft“,
// passive Spieler (hört auf) und Vorab-Abrechnung.
const test = require("node:test");
const assert = require("node:assert/strict");
const DK = require("../www/logic.js");
const SK = require("../www/skat.js");

const normal = (o) => Object.assign({ kind: "normal", active: [0, 1, 2, 3], winners: [0, 1], tacken: 3, zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [] }, o);
const solo = (o) => Object.assign({ kind: "solo", active: [0, 1, 2, 3], soloist: 0, soloWon: true, tacken: 3, zusatz: {}, zusatzFrei: 0, faktoren: [], bockHand: [] }, o);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const P5 = ["A", "B", "C", "D", "E"];
const dk = (games, settings = {}, extra = {}) => Object.assign({ players: P5.slice(), startDealer: 0, settings, games }, extra);

test("Solo-Faktor: alte Einstellung „Solo zählt doppelt“ wird zu Faktor 2", () => {
  assert.equal(DK.normalizeSettings({ soloModus: "doppelt" }).soloFaktor, 2);
  assert.equal(DK.normalizeSettings({ soloModus: "standard" }).soloFaktor, 1);
  assert.equal(DK.normalizeSettings({}).soloFaktor, 1);
  assert.equal("soloModus" in DK.normalizeSettings({ soloModus: "doppelt" }), false);
  // Ein neuer Wert gewinnt gegen den alten Schalter
  assert.equal(DK.normalizeSettings({ soloModus: "doppelt", soloFaktor: 3 }).soloFaktor, 3);
});

test("Solo-Faktor 3: Spielwert ×3, Solist bekommt das Neunfache", () => {
  const r = DK.evalGame(solo(), DK.normalizeSettings({ soloFaktor: 3 }), 0, []);
  assert.deepEqual(r.scores, { 0: 27, 1: -9, 2: -9, 3: -9 });
  assert.equal(r.parts.find((p) => p.label === "Solo ×3").mult, 3);
  // Normalspiele bleiben unberührt
  assert.deepEqual(DK.evalGame(normal(), DK.normalizeSettings({ soloFaktor: 3 }), 0, []).scores, { 0: 3, 1: 3, 2: -3, 3: -3 });
});

test("Pflichtansage aus: schon Re oder Kontra verdoppelt, Gegenansage erst beim zweiten ×2", () => {
  const S = DK.normalizeSettings({ pflichtansage: false, bockGegenansage: "immer" });
  assert.deepEqual(DK.dopplungsStufen(S), ["Re/Kontra", "Gegenansage", "Sub", "In"]);
  const r1 = DK.evalGame(normal({ dopplungen: 1 }), S, 0, []);
  assert.equal(r1.value, 6);
  assert.equal(DK.bockTriggers(normal({ dopplungen: 1 }), S, r1).length, 0);
  const r2 = DK.evalGame(normal({ dopplungen: 2 }), S, 0, []);
  assert.equal(r2.value, 12);
  assert.ok(DK.bockTriggers(normal({ dopplungen: 2 }), S, r2).length > 0);
  // Höchstens vier Stufen (×16)
  assert.equal(DK.evalGame(normal({ dopplungen: 9 }), S, 0, []).value, 48);
  // Re oder Kontra muss erst ab der Gegenansage angetippt werden
  const K = DK.normalizeSettings({ pflichtansage: false });
  assert.equal(DK.parteiNoetig(normal({ dopplungen: 1 }), K), false);
  assert.equal(DK.parteiNoetig(normal({ dopplungen: 2 }), K), true);
});

test("Pflichtansage an (Standard): verhält sich wie bisher", () => {
  const S = DK.normalizeSettings({});
  assert.equal(S.pflichtansage, true);
  assert.deepEqual(DK.dopplungsStufen(S), ["Gegenansage", "Sub", "In"]);
  assert.equal(DK.evalGame(normal({ dopplungen: 1 }), S, 0, []).value, 6);
});

test("Zusatztacken „Geklopft“ ist in den Hausregeln", () => {
  const z = DK.defaultSettings().zusatz.find((x) => x.id === "geklopft");
  assert.ok(z && z.on && z.tacken === 1 && z.name === "Geklopft");
  assert.equal(DK.evalGame(normal({ zusatz: { geklopft: 1 } }), DK.normalizeSettings({}), 0, []).base, 4);
});

test("passivAt: hört auf, steigt wieder ein, Reihenfolge zählt", () => {
  const s = dk([], {}, { passiv: [{ id: "a", p: 4, beforeGame: 2, aktiv: false }, { id: "b", p: 4, beforeGame: 5, aktiv: true }, { id: "c", p: 1, beforeGame: 5, aktiv: false }] });
  assert.deepEqual(DK.passivAt(s, 0), []);
  assert.deepEqual(DK.passivAt(s, 2), [4]);
  assert.deepEqual(DK.passivAt(s, 4), [4]);
  assert.deepEqual(DK.passivAt(s, 5), [1]);
  assert.deepEqual(DK.passivAt(s), [1]);
  // Kaputte Einträge werden ignoriert
  assert.deepEqual(DK.passivAt(dk([], {}, { passiv: [{ p: 9, beforeGame: 0 }, null, { p: 1, beforeGame: -1 }] })), []);
});

test("Doppelkopf zu fünft, einer hört auf: Geber überspringt ihn, keiner setzt mehr aus", () => {
  // Startgeber A (0). Spiel 1: A gibt und setzt aus. Danach hört E (4) auf.
  const g1 = normal({ active: [1, 2, 3, 4], winners: [1, 2] });
  const s = dk([g1], {}, { passiv: [{ id: "x", p: 4, beforeGame: 1, aktiv: false }] });
  let rp = DK.replay(s);
  assert.equal(rp.next.dealer, 1);
  assert.deepEqual(rp.next.sitting, []);
  assert.deepEqual(rp.next.passiv, [4]);
  // Vier weitere Spiele: B, C, D, A geben; E nie
  const games = [g1];
  for (let k = 0; k < 4; k++) games.push(normal({ active: [0, 1, 2, 3], winners: [0, 1] }));
  rp = DK.replay(dk(games, {}, { passiv: s.passiv }));
  assert.deepEqual(rp.results.map((r) => r.dealer), [0, 1, 2, 3, 0]);
  assert.deepEqual(rp.results.slice(1).map((r) => r.sitting), [[], [], [], []]);
  assert.deepEqual(rp.results[2].passiv, [4]);
  assert.equal(rp.next.dealer, 1);
  // E bleibt bei seinem Stand von Spiel 1
  assert.equal(rp.totals[4], -3);
  assert.equal(sum(rp.totals), 0);
});

test("Passiver Geber: der Nächste gibt", () => {
  // Nach Spiel 1 wäre B (1) Geber. B hört auf, also gibt C.
  const s = dk([normal({ active: [1, 2, 3, 4], winners: [1, 2] })], {}, { passiv: [{ id: "x", p: 1, beforeGame: 1, aktiv: false }] });
  const rp = DK.replay(s);
  assert.equal(rp.next.dealer, 2);
});

test("Runden: mit weniger Spielern ist eine Runde kürzer", () => {
  const games = [normal({ active: [1, 2, 3, 4] })];
  for (let k = 0; k < 5; k++) games.push(normal({ active: [0, 1, 2, 3] }));
  const rp = DK.replay(dk(games, {}, { passiv: [{ id: "x", p: 4, beforeGame: 1, aktiv: false }] }));
  assert.deepEqual(rp.results.map((r) => [r.round, r.inRound]), [[1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 2]]);
  assert.equal(rp.results[3].roundEnd, true);
});

test("Ohne passive Spieler ändert sich nichts an Runden und Geld", () => {
  const games = [];
  for (let k = 0; k < 7; k++) games.push(normal());
  const rp = DK.replay(dk(games, { aussetzen: "manuell" }));
  assert.equal(rp.rel, undefined);
  assert.deepEqual(rp.results.map((r) => r.round), [1, 1, 1, 1, 1, 2, 2]);
  assert.equal(rp.next.inRound, 3);
});

test("Bockrunde hat so viele Spiele, wie noch mitspielen", () => {
  // E hört nach Spiel 1 auf, Spiel 2 löst Bock aus (Solo verloren): 4 Bockspiele, nicht 5
  const games = [normal({ active: [1, 2, 3, 4] }), solo({ soloWon: false })];
  const rp = DK.replay(dk(games, {}, { passiv: [{ id: "x", p: 4, beforeGame: 1, aktiv: false }] }));
  assert.equal(rp.next.queue.length, 4);
});

test("Nur Gewinner schreiben: Wer aufgehört hat, rechnet später nicht mehr gegen den Durchschnitt", () => {
  const S = { schreibweise: "nurGewinner", tackenCent: 10 };
  const g1 = normal({ active: [1, 2, 3, 4], winners: [1, 2] });
  const later = normal({ active: [0, 1, 2, 3], winners: [0, 1], tacken: 5 });
  const pv = { passiv: [{ id: "x", p: 4, beforeGame: 1, aktiv: false }] };
  const m1 = DK.money(DK.replay(dk([g1], S, pv)));
  const m2 = DK.money(DK.replay(dk([g1, later, later], S, pv)));
  assert.equal(m2[4], m1[4]);
  assert.equal(Math.round(sum(m2)), 0);
});

test("Skat-Liste (Differenz) zu viert: Wer aufhört, zahlt später nichts mehr", () => {
  const S = { centProPunkt: 1 };
  const players = ["A", "B", "C", "D"];
  const g1 = { kind: "spiel", active: [1, 2, 3], declarer: 1, typ: "kreuz", spitzen: 1, won: true };
  const g2 = { kind: "spiel", active: [0, 1, 2], declarer: 0, typ: "grand", spitzen: 1, won: true };
  const pv = [{ id: "x", p: 3, beforeGame: 1, aktiv: false }];
  const rp1 = SK.replay({ game: "skat", players, startDealer: 0, settings: S, games: [g1], passiv: pv });
  const rp2 = SK.replay({ game: "skat", players, startDealer: 0, settings: S, games: [g1, g2, g2], passiv: pv });
  const m1 = SK.money(rp1), m2 = SK.money(rp2);
  assert.equal(m2[3], m1[3]);
  assert.equal(sum(m2), 0);
  // Ohne Passiv-Eintrag zahlt D die Differenz zu A mit
  const m3 = SK.money(SK.replay({ game: "skat", players, startDealer: 0, settings: S, games: [g1, g2, g2] }));
  assert.ok(m3[3] < m2[3]);
  // Am Tisch: nach D's Abschied sitzen nur noch drei, niemand setzt aus
  assert.deepEqual(rp2.next.sitting, []);
  assert.equal(rp2.next.table.length, 3);
  assert.ok(!rp2.next.table.includes(3));
});

test("Skat zu fünft, einer hört auf: Tisch und Aussetzer nur unter den übrigen vier", () => {
  const players = ["A", "B", "C", "D", "E"];
  const g = { kind: "eingepasst", active: [1, 2, 3] };
  const rp = SK.replay({ game: "skat", players, startDealer: 0, settings: {}, games: [g], passiv: [{ id: "x", p: 2, beforeGame: 1, aktiv: false }] });
  // Geber ist B (1); am Tisch die drei links von B unter A, B, D, E: D, E, A
  assert.equal(rp.next.dealer, 1);
  assert.deepEqual(rp.next.table, [0, 3, 4]);
  assert.deepEqual(rp.next.sitting, [1]);
});

test("Vorab abrechnen: Zahlungen gleichen den Spieler aus, der Rest bleibt für die anderen", () => {
  const bal = [500, 200, -100, -150, -450];
  const z = DK.vorabZahlungen(bal, 4);
  assert.equal(sum(z.map((x) => x[2])), 450);
  assert.ok(z.every((x) => x[0] === 4));
  const session = { abgerechnet: [{ id: "a", p: 4, zahlungen: z }] };
  const rest = DK.nachVorab(bal, session);
  assert.equal(rest[4], 0);
  assert.equal(sum(rest), 0);
  // Danach ändert sich der Stand der anderen: E bleibt ausgeglichen
  const later = [300, 400, -100, -150, -450];
  const r2 = DK.nachVorab(later, session);
  assert.equal(r2[4], 0);
  assert.equal(sum(r2), 0);
  const tr = DK.transfers(r2);
  assert.ok(tr.every((x) => x[0] !== 4 && x[1] !== 4));
  // Gewinner, die aufhören, bekommen ausgezahlt
  const zw = DK.vorabZahlungen(bal, 0);
  assert.ok(zw.every((x) => x[1] === 0));
  assert.equal(sum(zw.map((x) => x[2])), 500);
  // Kaputte Zahlungen werden ignoriert
  assert.deepEqual(DK.nachVorab([100, -100], { abgerechnet: [{ zahlungen: [[0, 5, 10], [1, 0, -3]] }] }), [100, -100]);
});

test("Wieder dabei: nach dem Einstieg gibt und spielt der Spieler wieder mit", () => {
  const games = [normal({ active: [1, 2, 3, 4] }), normal({ active: [0, 1, 2, 3] })];
  const s = dk(games, {}, { passiv: [{ id: "x", p: 4, beforeGame: 1, aktiv: false }, { id: "y", p: 4, beforeGame: 2, aktiv: true }] });
  const rp = DK.replay(s);
  assert.deepEqual(rp.next.passiv, []);
  // Spiel 2 gab B, jetzt C; zu fünft setzt der Geber aus
  assert.equal(rp.next.dealer, 2);
  assert.deepEqual(rp.next.sitting, [2]);
});
