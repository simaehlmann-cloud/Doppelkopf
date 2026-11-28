# Vollversion (In-App-Kauf 3,99 €) einrichten

Kreuzdame verkauft in den Store-Apps eine **Vollversion als Einmalkauf** (kein Abo). Im Browser bleibt alles kostenlos.

## So funktioniert es in der App

- **Ein Abend ist gratis** (Doppelkopf, Skat oder schnelles Spiel). Er beginnt mit dem ersten gespeicherten Spiel und läuft **12 Stunden** oder bis er beendet wird.
- Danach ist der Abend **schreibgeschützt**: Stand, Spielblock und Abrechnung bleiben sichtbar, Eintragen, Ändern, Löschen von Spielen, Wiederöffnen, Regeln, Bock und Sitzordnung führen zur Kaufseite.
- **Nicht umgehbar durch:** Abbrechen, Zurück, Löschen (Papierkorb), neuen Abend anlegen, Wiederöffnen, Uhr zurückstellen, Sicherungsdatei einspielen. Der Gratisabend ist in einem eigenen Speicher vermerkt (`kreuzdame.lizenz` plus Datei `kreuzdame-lizenz.json` im App-Ordner), nicht in den Spieldaten.
- **Beispielabend:** ansehen ja, eintragen nur mit Vollversion.
- **Bestandsschutz:** Wer beim ersten Start von Version 3.1 schon echte Abende mit Spielen hatte, bekommt alles frei (betrifft die bisherigen Test-APKs).
- **Grenze ohne Server:** Wer die App komplett deinstalliert (oder in Android die App-Daten löscht), bekommt einen neuen Gratisabend. Ein gekaufter Zugang kommt über „Käufe wiederherstellen“ zurück.
- Die Regeln stehen in `www/lizenz.js` und sind in `test/lizenz.test.js` geprüft.

Technik: Plugin [`capacitor-plugin-cdv-purchase`](https://github.com/j3k0/cordova-plugin-purchase) (Google Play Billing 9, StoreKit 2), ohne eigenen Server. Die Browser-Dateien des Plugins liegen in `www/vendor/cdv-purchase/` (nach einem Plugin-Update `node scripts/vendor-purchase.js` ausführen).

**Produkt-ID in beiden Stores: `kreuzdame_vollversion`** (genau so, sonst findet die App das Produkt nicht).

## Google Play

1. Entwicklerkonto in der [Play Console](https://play.google.com/console) (einmalig 25 $). Unter *Einrichtung → Zahlungsprofil* ein Händlerkonto anlegen (nötig für Verkäufe).
2. App anlegen (Paketname `de.simaehlmann.kreuzdame`), eine signierte Version (`.aab`) in den Track **Interner Test** hochladen. Erst danach lassen sich Produkte anlegen.
3. *Monetarisieren → Produkte → In-App-Produkte → Produkt erstellen*:
   - Produkt-ID `kreuzdame_vollversion`, Name „Vollversion“, Beschreibung z. B. „Unbegrenzt viele Abende“.
   - Preis 3,99 € (Google rechnet andere Länder um), **Aktivieren**.
4. *Einrichtung → Lizenztests*: deine Google-Adresse eintragen. Testkäufe kosten dann nichts.
5. Testen: Über den Link des internen Tests die App **aus dem Play Store** installieren. Mit der direkt installierten Test-APK von GitHub funktioniert der Kauf nicht (andere Signatur).

## Apple App Store

1. In App Store Connect unter *Verträge* die **Paid Apps Agreement** unterschreiben, Bank- und Steuerdaten eintragen.
2. In Xcode: Ziel **App** → *Signing & Capabilities* → **+ Capability → In-App Purchase**.
3. App Store Connect → App → *Monetarisierung → In-App-Käufe → +*:
   - Typ **Nicht-verbrauchbar**, Referenzname „Vollversion“, Produkt-ID `kreuzdame_vollversion`.
   - Preis 3,99 €, deutsche Lokalisierung (Anzeigename „Vollversion“, Beschreibung „Unbegrenzt viele Abende“), einen Screenshot der Kaufseite für die Prüfung.
4. Den In-App-Kauf **zusammen mit der App-Version** zur Prüfung einreichen (Abschnitt „In-App-Käufe“ auf der Versionsseite).
5. Testen: In TestFlight wird nicht abgebucht. Alternativ ein Sandbox-Konto unter *Benutzer und Zugriff → Sandbox*.

**Hinweis für die Prüfung (Apple):** „Ein Abend ist gratis. Danach schaltet der Einmalkauf ‚Vollversion‘ (Einstellungen → Vollversion oder beim nächsten Abend) alles frei. ‚Käufe wiederherstellen‘ steht auf derselben Seite.“

## Die Test-APK von GitHub

Die APK aus GitHub Actions enthält den Kauf auch, kann aber nicht über Google Play bezahlen. Wer sie schon vor Version 3.1 benutzt hat, behält durch den Bestandsschutz alles. Auf einem neuen Handy gibt es mit ihr nur den Gratisabend.
