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

Alle Texte (Name, Untertitel, Beschreibung, Schlüsselwörter, Prüfhinweis, Kategorie, Altersfreigabe, Datenschutz) stehen fertig zum Kopieren in [store/TEXTE.md](../store/TEXTE.md). Bildschirmfotos und App-Vorschauvideos liegen in [store/](../store/README.md), die Klick-für-Klick-Anleitung für beide Stores in [store/ANLEITUNG.md](../store/ANLEITUNG.md).

**In-App-Kauf:** Die Vollversion muss in App Store Connect angelegt und mit der Version eingereicht werden. Schritt für Schritt in [VOLLVERSION.md](VOLLVERSION.md).

Dann **Zur Prüfung einreichen**. Die Prüfung dauert meist ein bis drei Tage.

## Wenn etwas schiefgeht

- **„No account for team“ / Signierfehler:** In Xcode unter *Settings → Accounts* anmelden und das Team erneut wählen.
- **Build-Nummer schon benutzt:** Die App-Version in `package.json` erhöhen und `npm run sync` erneut ausführen.
- **Ablehnung wegen fehlender Funktion (Richtlinie 4.2):** Im Prüfhinweis auf die Offline-Nutzung, die Statistik und die Sicherungsdatei hinweisen.
