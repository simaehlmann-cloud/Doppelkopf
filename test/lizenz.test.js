const test = require("node:test");
const assert = require("node:assert/strict");
const KL = require("../www/lizenz.js");

const H = 3600 * 1000;
const T0 = Date.UTC(2026, 10, 28, 18, 0, 0);
const abend = (id, o) => Object.assign({ id, games: [], closed: false }, o);
const daten = (sessions) => ({ sessions: Object.fromEntries(sessions.map((s) => [s.id, s])) });

test("Neue Installation: kein Bestand, Gratisabend frei", () => {
  const l = KL.neu(daten([]), T0);
  assert.equal(l.bestand, false);
  assert.equal(l.voll, false);
  assert.equal(l.probe, null);
  assert.equal(KL.sperre(l, abend("a"), T0, true), null);
});

test("Bestandsschutz: wer schon echte Abende gespielt hat, behält alles", () => {
  const l = KL.neu(daten([abend("a", { games: [{}] })]), T0);
  assert.equal(l.bestand, true);
  assert.equal(KL.sperre(l, abend("b", { games: [{}] }), T0 + 100 * H, true), null);
  // Beispielabende zählen nicht als Bestand
  assert.equal(KL.neu(daten([abend("d", { demo: true, games: [{}] })]), T0).bestand, false);
});

test("Browser (kein Kauf aktiv): nie gesperrt", () => {
  const l = KL.neu(daten([]), T0);
  l.probe = { sessionId: "x", start: T0 - 100 * H };
  assert.equal(KL.sperre(l, abend("y"), T0, false), null);
  assert.equal(KL.sperre(l, abend("d", { demo: true }), T0, false), null);
});

test("Gratisabend: erster gespeicherter Abend, danach ist jeder andere gesperrt", () => {
  const l = KL.neu(daten([]), T0);
  const a = abend("a"), b = abend("b");
  assert.equal(KL.probeStarten(l, a, T0, true), true);
  assert.equal(KL.probeStarten(l, b, T0, true), false, "nur ein Gratisabend");
  assert.equal(KL.sperre(l, a, T0 + 2 * H, true), null);
  assert.equal(KL.sperre(l, b, T0 + 2 * H, true), "kauf");
  assert.equal(KL.istProbe(l, a, true), true);
});

test("Abbrechen, Löschen, neu anlegen: der Gratisabend bleibt verbraucht", () => {
  const l = KL.neu(daten([]), T0);
  KL.probeStarten(l, abend("a"), T0, true);
  // Abend a gelöscht, neuer Abend c angelegt
  assert.equal(KL.sperre(l, abend("c"), T0 + 1000, true), "kauf");
  // Auch ein leerer neuer Abend kann nicht zum Gratisabend werden
  assert.equal(KL.probeStarten(l, abend("c"), T0 + 1000, true), false);
});

test("Beenden ist endgültig, Wiederöffnen hilft nicht", () => {
  const l = KL.neu(daten([]), T0);
  const a = abend("a");
  KL.probeStarten(l, a, T0, true);
  a.closed = true;
  assert.equal(KL.sperre(l, a, T0 + H, true), "beendet");
  a.closed = false; // „wieder öffnen“ wird in der App gesperrt; selbst wenn: Zeitgrenze gilt weiter
  assert.equal(KL.sperre(l, a, T0 + 13 * H, true), "abgelaufen");
});

test("12-Stunden-Grenze", () => {
  const l = KL.neu(daten([]), T0);
  const a = abend("a");
  KL.probeStarten(l, a, T0, true);
  assert.equal(KL.sperre(l, a, T0 + 12 * H - 1, true), null);
  assert.equal(KL.sperre(l, a, T0 + 12 * H + 1, true), "abgelaufen");
  assert.equal(KL.restMs(l, T0 + 11 * H), H);
  assert.equal(KL.restMs(l, T0 + 13 * H), 0);
});

test("Uhr zurückstellen verlängert den Gratisabend nicht", () => {
  const l = KL.neu(daten([]), T0);
  const a = abend("a");
  KL.probeStarten(l, a, T0, true);
  KL.touch(l, T0 + 20 * H); // App hat schon „morgen“ gesehen
  assert.equal(KL.sperre(l, a, T0 + 2 * H, true), "abgelaufen");
  // Uhr vor den Beginn gestellt
  const l2 = KL.neu(daten([]), T0);
  KL.probeStarten(l2, a, T0, true);
  assert.equal(KL.sperre(l2, a, T0 - 2 * H, true), "abgelaufen");
  // Kleine Abweichungen (Zeitabgleich) sind erlaubt
  assert.equal(KL.sperre(l2, a, T0 - 60 * 1000, true), null);
});

test("Beispielabend: ansehen ja, eintragen nur mit Vollversion", () => {
  const l = KL.neu(daten([]), T0);
  assert.equal(KL.sperre(l, abend("d", { demo: true }), T0, true), "beispiel");
  assert.equal(KL.probeStarten(l, abend("d", { demo: true }), T0, true), false);
  l.voll = true;
  assert.equal(KL.sperre(l, abend("d", { demo: true }), T0, true), null);
});

test("Vollversion schaltet alles frei", () => {
  const l = KL.neu(daten([]), T0);
  KL.probeStarten(l, abend("a"), T0, true);
  l.voll = true;
  assert.equal(KL.sperre(l, abend("b"), T0 + 100 * H, true), null);
  assert.equal(KL.sperre(l, abend("a", { closed: true }), T0 + 100 * H, true), null);
  assert.equal(KL.istProbe(l, abend("a"), true), false);
});

test("Zusammenführen: verbraucht bleibt verbraucht, gekauft bleibt gekauft", () => {
  const alt = KL.neu(daten([]), T0);
  KL.probeStarten(alt, abend("a"), T0, true);
  const frisch = KL.neu(daten([]), T0 + 5 * H); // z. B. Webspeicher geleert, Datei der App noch da
  const m = KL.merge(frisch, alt);
  assert.deepEqual(m.probe, { sessionId: "a", start: T0 });
  assert.equal(m.created, T0);
  const gekauft = Object.assign(KL.neu(daten([]), T0), { voll: true });
  assert.equal(KL.merge(alt, gekauft).voll, true);
  assert.equal(KL.merge(null, alt).probe.sessionId, "a");
  assert.equal(KL.merge(alt, { v: 2 }).probe.sessionId, "a");
});

test("Kaputte oder fremde Daten werden nicht übernommen", () => {
  assert.equal(KL.normalize(null), null);
  assert.equal(KL.normalize({ v: 1, voll: "ja", bestand: 1, probe: { sessionId: 3, start: "x" } }).voll, false);
  assert.equal(KL.normalize({ v: 1, voll: "ja", bestand: 1, probe: { sessionId: 3, start: "x" } }).probe, null);
});

test("Kauf-Plugin: kopierte Browser-Dateien passen zur Version in package.json", () => {
  const fs = require("fs");
  const path = require("path");
  const root = path.join(__dirname, "..");
  const want = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies["capacitor-plugin-cdv-purchase"];
  const have = fs.readFileSync(path.join(root, "www/vendor/cdv-purchase/VERSION"), "utf8").trim();
  assert.equal(have, want, "nach einem Plugin-Update: node scripts/vendor-purchase.js");
  assert.ok(fs.statSync(path.join(root, "www/vendor/cdv-purchase/store.js")).size > 100000);
});
