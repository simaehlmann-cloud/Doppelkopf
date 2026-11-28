/*
 * Kreuzdame – Vollversion und Gratisabend
 * Reine Funktionen ohne Zugriff auf DOM oder Speicher (globalThis.KL, in Node per require).
 *
 * Die Lizenz liegt getrennt von den Spieldaten (eigener Speicherplatz, nie in Sicherungsdateien),
 * damit weder Löschen noch das Einspielen einer Sicherung den Gratisabend zurücksetzt.
 *
 * Lizenz: { v: 1, created, bestand, voll, probe: { sessionId, start } | null, maxSeen }
 *  - bestand: Es gab schon gespielte Abende, bevor es die Vollversion gab: alles bleibt frei.
 *  - voll:    Vollversion im Store gekauft (oder wiederhergestellt).
 *  - probe:   Der eine Gratisabend. Einmal vergeben, wird er nie wieder frei.
 *  - maxSeen: Spätester Zeitpunkt, den die App gesehen hat (gegen Zurückstellen der Uhr).
 */
(function (root) {
  "use strict";

  const PROBE_STUNDEN = 12;
  const PROBE_MS = PROBE_STUNDEN * 3600 * 1000;
  const UHR_TOLERANZ = 10 * 60 * 1000;
  const PREIS = "3,99 €";

  /** Gibt es echte, gespielte Abende (keine Beispielabende)? */
  function hatEchteSpiele(data) {
    const ss = data && data.sessions && typeof data.sessions === "object" ? Object.values(data.sessions) : [];
    return ss.some((s) => s && !s.demo && Array.isArray(s.games) && s.games.length > 0);
  }

  /** Neue Lizenz beim allerersten Start dieser Version. */
  function neu(data, now) {
    return { v: 1, created: now, bestand: hatEchteSpiele(data), voll: false, probe: null, maxSeen: now };
  }

  /** Prüft gelesene Daten. Unbrauchbares ergibt null. */
  function normalize(l) {
    if (!l || typeof l !== "object" || l.v !== 1) return null;
    const ts = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : 0);
    const out = { v: 1, created: ts(l.created), bestand: l.bestand === true, voll: l.voll === true, probe: null, maxSeen: ts(l.maxSeen) };
    if (l.probe && typeof l.probe === "object" && typeof l.probe.sessionId === "string" && ts(l.probe.start)) {
      out.probe = { sessionId: l.probe.sessionId, start: ts(l.probe.start) };
    }
    return out;
  }

  /**
   * Führt zwei Stände zusammen (Webspeicher und Datei der App). Was einmal freigeschaltet oder
   * verbraucht ist, bleibt es: voll und bestand gelten, wenn einer davon es sagt, der Gratisabend
   * ist der früher begonnene.
   */
  function merge(a, b) {
    a = normalize(a);
    b = normalize(b);
    if (!a) return b;
    if (!b) return a;
    const probe = !a.probe ? b.probe : !b.probe ? a.probe : a.probe.start <= b.probe.start ? a.probe : b.probe;
    const created = Math.min(a.created || Infinity, b.created || Infinity);
    return {
      v: 1,
      created: isFinite(created) ? created : 0,
      bestand: a.bestand || b.bestand,
      voll: a.voll || b.voll,
      probe: probe ? Object.assign({}, probe) : null,
      maxSeen: Math.max(a.maxSeen, b.maxSeen),
    };
  }

  /** Merkt sich die späteste gesehene Zeit. Liefert true, wenn sich etwas geändert hat. */
  function touch(l, now) {
    if (now > l.maxSeen) { l.maxSeen = now; return true; }
    return false;
  }

  /** Wurde die Uhr des Geräts zurückgestellt? */
  function uhrZurueck(l, now) {
    return now + UHR_TOLERANZ < l.maxSeen || (!!l.probe && now + UHR_TOLERANZ < l.probe.start);
  }

  /** Ist alles frei? aktiv = false (Browser) heißt: Es gibt keinen Kauf, also ist alles frei. */
  function istVoll(l, aktiv) {
    return !aktiv || !!(l && (l.voll || l.bestand));
  }

  /**
   * Darf an diesem Abend etwas eingetragen oder geändert werden?
   * Liefert null (ja) oder den Grund:
   *  "beispiel"   – Beispielabend, nur zum Ansehen
   *  "kauf"       – der Gratisabend ist schon für einen anderen Abend verbraucht
   *  "beendet"    – der Gratisabend ist beendet
   *  "abgelaufen" – der Gratisabend läuft seit mehr als 12 Stunden (oder die Uhr wurde zurückgestellt)
   * Ein Abend ohne Gratisabend darf zum Gratisabend werden (das passiert beim ersten gespeicherten Spiel).
   */
  function sperre(l, s, now, aktiv) {
    if (istVoll(l, aktiv)) return null;
    if (!l || !s) return "kauf";
    if (s.demo) return "beispiel";
    if (!l.probe) return null;
    if (l.probe.sessionId !== s.id) return "kauf";
    if (s.closed) return "beendet";
    if (uhrZurueck(l, now) || now - l.probe.start > PROBE_MS) return "abgelaufen";
    return null;
  }

  /** Vergibt den Gratisabend an diesen Abend, falls er noch frei ist. Liefert true, wenn er jetzt beginnt. */
  function probeStarten(l, s, now, aktiv) {
    if (istVoll(l, aktiv) || !l || !s || s.demo || l.probe) return false;
    l.probe = { sessionId: s.id, start: now };
    touch(l, now);
    return true;
  }

  /** Ist dieser Abend der laufende Gratisabend (ohne Vollversion)? */
  function istProbe(l, s, aktiv) {
    return !istVoll(l, aktiv) && !!(l && l.probe && s && l.probe.sessionId === s.id);
  }

  /** Restzeit des Gratisabends in Millisekunden (0, wenn vorbei oder keiner läuft). */
  function restMs(l, now) {
    if (!l || !l.probe || uhrZurueck(l, now)) return 0;
    return Math.max(0, l.probe.start + PROBE_MS - now);
  }

  const api = { PROBE_STUNDEN, PROBE_MS, UHR_TOLERANZ, PREIS, hatEchteSpiele, neu, normalize, merge, touch, uhrZurueck, istVoll, sperre, probeStarten, istProbe, restMs };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.KL = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
