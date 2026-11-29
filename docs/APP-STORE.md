# Kreuzdame in den App Store bringen (Xcode 27)

Diese Anleitung führt dich vom Repository bis zur Einreichung bei Apple. Signieren und Hochladen geht entweder **ohne Mac über GitHub Actions** (empfohlen, siehe [TESTFLIGHT.md](TESTFLIGHT.md)) oder auf einem Mac mit Xcode (unten).

## Was schon vorbereitet ist

- **Bundle-ID:** `de.simaehlmann.kreuzdame`, Anzeigename „Kreuzdame“, ab iOS 15.
- **Version:** kommt automatisch aus `package.json` (z. B. 2.14.0 → Build 21400). `npm run sync` überträgt sie ins Xcode-Projekt.
- **Kamera- und Foto-Hinweis** (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`) für die Profilbilder.
- **Datenschutz-Manifest** `ios/App/App/PrivacyInfo.xcprivacy`: kein Tracking, keine erhobenen Daten.
- **Export-Hinweis** `ITSAppUsesNonExemptEncryption = NO`: Die Frage nach Verschlüsselung bei jedem Upload entfällt.
- **Prüfung und Upload auf GitHub** („iOS-Projekt prüfen und hochladen“): Bei Änderungen wird das iOS-Projekt mit Xcode 27 gebaut. Per Knopf „Run workflow“ wird signiert und nach TestFlight hochgeladen, siehe [TESTFLIGHT.md](TESTFLIGHT.md).
- **App-Icon und Startbild** liegen in `ios/App/App/Assets.xcassets`.

## Einmalig einrichten

1. **Apple-Developer-Konto** anlegen: <https://developer.apple.com/programs/> (99 € pro Jahr). Die Freischaltung kann ein bis zwei Tage dauern.
2. **Mac mit Xcode 27** aus dem Mac App Store. Einmal öffnen, die Zusatzkomponenten installieren und unter *Xcode → Settings → Accounts* deine Apple-ID hinzufügen.
3. **Node.js 22** installieren: <https://nodejs.org>.
4. **App in App Store Connect anlegen:** <https://appstoreconnect.apple.com> → *Apps* → *+* → *Neue App*.
   - Plattform iOS, Name „Kreuzdame“ (falls vergeben, z. B. „Kreuzdame – Doppelkopf-Block“), Sprache Deutsch.
   - Bundle-ID `de.simaehlmann.kreuzdame` auswählen. Falls sie nicht in der Liste steht, vorher unter <https://developer.apple.com/account/resources/identifiers> anlegen.
   - SKU: z. B. `kreuzdame`.

## Bei jeder neuen Version

Im Terminal auf dem Mac:

```bash
git clone https://github.com/simaehlmann-cloud/Doppelkopf.git   # nur beim ersten Mal
cd Doppelkopf
git pull
npm ci
npm run sync        # Version + Web-Dateien ins iOS- und Android-Projekt
npm run ios         # öffnet das Projekt in Xcode
```

In Xcode:

1. Links das Projekt **App** anklicken → Ziel **App** → Reiter **Signing & Capabilities**.
2. **Automatically manage signing** einschalten und bei **Team** dein Developer-Konto wählen.
3. Oben als Ziel **Any iOS Device (arm64)** wählen.
4. Menü **Product → Archive**. Nach dem Bauen öffnet sich der Organizer.
5. **Distribute App → App Store Connect → Upload**, dann die Vorschläge bestätigen.
6. Vor dem ersten Upload einmalig: **+ Capability → In-App Purchase** (für die Vollversion, siehe [VOLLVERSION.md](VOLLVERSION.md)).
7. Nach etwa 10 bis 30 Minuten erscheint der Build in App Store Connect unter *TestFlight*. Dort kannst du ihn erst selbst auf dem iPhone testen (TestFlight-App).

## Store-Eintrag (App Store Connect → App → Version)

**Untertitel** (max. 30 Zeichen): `Der Spielblock für Doppelkopf`

**Beschreibung:**

> Kreuzdame ist der Spielblock für eure Doppelkopf-Runde. Gewinner antippen, Tacken eintragen, fertig: Die App rechnet Bock und Doppelbock, Gegenansage, Sub und In, Soli und Schwarz und zeigt am Ende, wer wem wie viel zahlt.
>
> • Laufender Stand wie auf dem Papierblock, mit Übertrag von früheren Abenden
> • Bockrunden mit Anzeige, wie viele Bockspiele noch offen sind
> • Höchstbetrag pro Spiel oder pro Abend
> • Spielerprofile mit Foto, Statistik über alle Abende
> • Eure Hausregeln: eigene Faktoren, Zusatztacken und Bock-Auslöser
> • Für 4 bis 6 Spieler, Geber und Aussetzer werden mitgezählt
>
> • Schnelles Spiel: Namen eintragen, Beträge eingeben, fertig, für jedes Spiel
>
> Ein Abend ist gratis. Die Vollversion ist ein Einmalkauf ohne Abo.
>
> Alle Daten bleiben auf deinem Gerät. Kein Konto, keine Werbung, kein Tracking.

**Schlüsselwörter** (max. 100 Zeichen): `Doppelkopf,Doko,Spielblock,Kartenspiel,Bock,Tacken,Abrechnung,Skat,Punkte,Block`

**Kategorie:** Spiele → Karten (oder Dienstprogramme). **Altersfreigabe:** Fragebogen überall „Nein“ → 4+. Das Glücksspiel-Thema betrifft nur echte Geldeinsätze in der App, die es nicht gibt.

**App-Datenschutz:** „Es werden keine Daten erhoben.“ Für die **Datenschutzrichtlinie** verlangt Apple eine URL: <https://simaehlmann-cloud.github.io/Doppelkopf/datenschutz.html>. Das Impressum liegt unter <https://simaehlmann-cloud.github.io/Doppelkopf/impressum.html> (z. B. als Support- bzw. Marketing-URL oder in der App-Beschreibung). Beide Seiten zeigt die App auch selbst unter Hilfe und Einstellungen.

**Bildschirmfotos:** mindestens drei Bilder für das 6,9-Zoll-iPhone (1320 × 2868), z. B. Stand, Spielblock und Abrechnung. Am einfachsten im Simulator „iPhone 17 Pro Max“ mit *⌘S* aufnehmen.

**Hinweis für die Prüfung:** „Die App ist ein Punkteblock für das Kartenspiel Doppelkopf. Es gibt kein Konto und keine Geldeinsätze in der App. Zum Ausprobieren auf der Startseite ‚Beispielabend ansehen‘ antippen. Ein eigener Abend ist gratis, danach schaltet der Einmalkauf ‚Vollversion‘ alles frei (Einstellungen → Vollversion, dort auch ‚Käufe wiederherstellen‘).“

**In-App-Kauf:** Die Vollversion muss in App Store Connect angelegt und mit der Version eingereicht werden. Schritt für Schritt in [VOLLVERSION.md](VOLLVERSION.md).

Dann **Zur Prüfung einreichen**. Die Prüfung dauert meist ein bis drei Tage.

## Wenn etwas schiefgeht

- **„No account for team“ / Signierfehler:** In Xcode unter *Settings → Accounts* anmelden und das Team erneut wählen.
- **Build-Nummer schon benutzt:** Die App-Version in `package.json` erhöhen und `npm run sync` erneut ausführen.
- **Ablehnung wegen fehlender Funktion (Richtlinie 4.2):** Im Prüfhinweis auf die Offline-Nutzung, die Statistik und die Sicherungsdatei hinweisen.
