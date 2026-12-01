# Kreuzdame in die Stores bringen: Schritt für Schritt

Diese Anleitung führt durch beide Stores, vom Konto bis zur Freigabe. Was du wo hochlädst, steht jeweils dabei.
Das Bauen der App selbst ist in [docs/APP-STORE.md](../docs/APP-STORE.md) (iPhone) und im [README](../README.md#android-apk) (Android) beschrieben, der In-App-Kauf in [docs/VOLLVERSION.md](../docs/VOLLVERSION.md).

**Was schon fertig im Ordner `store/` liegt**

| Was | Datei(en) | Wofür |
|---|---|---|
| Texte | `TEXTE.md` | beide Stores |
| iPhone-Bildschirmfotos 1320 × 2868 | `screenshots/iphone-6.9/` (10 Stück) | App Store, iPhone 6,9" |
| iPad-Bildschirmfotos 2064 × 2752 | `screenshots/ipad-13/` (10 Stück) | App Store, iPad 13"; auch als Play-Tablet-Bilder nutzbar |
| Handy-Bildschirmfotos 1080 × 1920 | `screenshots/play-handy/` (10 Stück) | Google Play |
| App-Vorschauvideo iPhone 886 × 1920, 23 s | `videos/app-vorschau-iphone-886x1920.mp4` | App Store, iPhone 6,9" |
| App-Vorschauvideo iPad 1200 × 1600, 23 s | `videos/app-vorschau-ipad-1200x1600.mp4` | App Store, iPad 13" |
| Grafik für Play 1024 × 500 | `play/feature-graphic.png` | Google Play, Pflicht |
| App-Symbol 512 × 512 | `play/play-icon-512.png` | Google Play, Pflicht |
| YouTube-Video | `youtube/` | Play-Vorschauvideo (als YouTube-Link) und Werbung, siehe [YOUTUBE.md](YOUTUBE.md) |

Die Bilder und Videos zeigen die echte App (Web-Version im Handy-Format) mit einem Beispielabend. Nach größeren Änderungen an der App erzeugst du sie mit `bash store/tools/make.sh` neu (siehe [README.md](README.md)).

---

## Teil A: Apple App Store

### A1. Einmalig: Konto und Verträge (1 bis 3 Tage Wartezeit)

1. **Apple Developer Program** beitreten: <https://developer.apple.com/programs/enroll/> (99 € pro Jahr). Als Privatperson reicht deine Apple-ID mit Zwei-Faktor-Anmeldung.
2. In **App Store Connect** (<https://appstoreconnect.apple.com>) → **Business** (früher „Verträge, Steuern und Bankdaten“):
   - **Paid Apps Agreement** annehmen.
   - **Bankkonto** und **Steuerformular** (W-8BEN für Deutschland) ausfüllen.
   - Ohne diese Schritte lässt sich die Vollversion nicht verkaufen.
3. **Händlerstatus nach EU-Recht (DSA)**: App Store Connect → **Business** → *Compliance* → „Digital Services Act“. Weil die App etwas verkauft, bist du Händler. Apple zeigt dann in der EU **Adresse, Telefonnummer und E-Mail** öffentlich im Store an. Apple prüft die Angaben, das kann ein paar Tage dauern. Ohne diese Angabe ist die App in der EU nicht sichtbar.

### A2. Einmalig: App anlegen

1. App Store Connect → **Apps** → **+** → **Neue App**.
2. Plattform **iOS**, Name `Kreuzdame: Doppelkopf & Skat`, Hauptsprache **Deutsch**, Bundle-ID `de.simaehlmann.kreuzdame`, SKU `kreuzdame`, Zugriff „Vollständiger Zugriff“.
   - Ist der Name vergeben, nimm `Kreuzdame – Spielblock`.
3. Links **App-Informationen**: Untertitel, Kategorien, Altersfreigabe-Fragebogen und Datenschutz-URL aus `TEXTE.md` eintragen.
4. Links **App-Datenschutz** → „Beginnen“ → **„Nein, wir erheben keine Daten“** → Veröffentlichen.
5. Links **Preise und Verfügbarkeit**: Preis **0,00 €** (kostenlos), Länder: alle oder nur Deutschland, Österreich, Schweiz (Doppelkopf und Skat sind dort zu Hause).
6. Links **In-App-Käufe** → **+** → *Nicht-verbrauchbar*, Daten aus `TEXTE.md` („In-App-Kauf Vollversion“). Als Prüf-Screenshot ein Bild der Kaufseite (Einstellungen → Vollversion) aus dem Simulator.

### A3. App bauen und hochladen

Genau wie in [docs/APP-STORE.md](../docs/APP-STORE.md), Abschnitt „Bei jeder neuen Version“: `npm ci`, `npm run sync`, `npm run ios`, in Xcode Team wählen, **Product → Archive**, **Distribute App → App Store Connect → Upload**.
Nach 10 bis 30 Minuten steht der Build unter **TestFlight**. Dort einmal selbst auf dem iPhone ausprobieren, auch den Kauf (wird in TestFlight nicht abgebucht).

### A4. Store-Seite der Version füllen

App Store Connect → deine App → links unter **iOS-App** die Version (z. B. „1.0 Vorbereitung für die Einreichung“):

1. **App-Vorschauen und Bildschirmfotos**
   - Reiter **iPhone 6,9"**: oben die App-Vorschau `videos/app-vorschau-iphone-886x1920.mp4` hineinziehen, darunter die 10 Bilder aus `screenshots/iphone-6.9/` in der Reihenfolge 01 bis 10. Kleinere iPhones übernimmt Apple automatisch.
   - Reiter **iPad 13"**: `videos/app-vorschau-ipad-1200x1600.mp4` und die Bilder aus `screenshots/ipad-13/`.
   - Beim Video fragt Apple nach dem **Vorschaubild** (Poster Frame). Gut ist die Stelle bei etwa 0:03, wenn der Doppelkopf-Stand zu sehen ist.
   - Hochladen geht nur im Browser (Safari oder Chrome). Die Videos verarbeitet Apple einige Minuten lang.
2. **Werbetext**, **Beschreibung**, **Schlüsselwörter** und **Support-URL** aus `TEXTE.md`. Die Marketing-URL bleibt leer (Begründung in `TEXTE.md`).
3. **Build**: auf **+** klicken und den hochgeladenen Build wählen. Frage zur Verschlüsselung erscheint nicht (ist im Projekt schon mit „Nein“ beantwortet).
4. **In-App-Käufe und Abonnements**: die *Vollversion* auswählen, damit sie mit geprüft wird.
5. **Copyright**: `2026 Simon Mählmann`.
6. **App-Review-Informationen**: Name, Telefon, E-Mail. „Anmeldung erforderlich“ **aus**. Bei **Notizen** den Prüfhinweis aus `TEXTE.md` einfügen.
7. **Versionsfreigabe**: „Diese Version manuell freigeben“, dann bestimmst du den Starttag selbst.

### A5. Einreichen

Oben rechts **Zur Prüfung hinzufügen** → **Zur Prüfung einreichen**. Die Prüfung dauert meist 1 bis 3 Tage. Den Stand siehst du in App Store Connect und in der App „App Store Connect“ auf dem iPhone.

Nach „Bereit zur Freigabe“ → **Diese Version freigeben**. Nach ein paar Stunden ist Kreuzdame im App Store zu finden.

### A6. Häufige Ablehnungsgründe und was hilft

| Grund | Was tun |
|---|---|
| **4.2 Minimalfunktion** („nur eine Webseite“) | Im Antwortfeld auf Offline-Nutzung, Statistik, Sicherungsdatei, Teilen als Bild und Profilfotos hinweisen. Die App läuft komplett ohne Internet. |
| **2.1 Kauf funktioniert nicht** | Prüfen, ob die Vollversion „Bereit zum Einreichen“ ist und mit der Version eingereicht wurde, und ob das Paid Apps Agreement aktiv ist. |
| **3.1.1 Käufe wiederherstellen fehlt** | Ist da: Einstellungen → Vollversion → „Käufe wiederherstellen“. Im Prüfhinweis steht es schon. |
| **5.1.1 Datenschutz** | Datenschutz-URL muss erreichbar sein und das Gleiche sagen wie die Datenschutzetiketten. |
| **2.3 Metadaten** | Bilder müssen die echte App zeigen. Das tun sie. Keine Preise anderer Plattformen nennen. |

---

## Teil B: Google Play

### B1. Einmalig: Konto (bis zu einige Tage Wartezeit)

1. **Play Console** anlegen: <https://play.google.com/console/signup>, Kontotyp **Privat**, einmalig 25 $. Google prüft deinen Ausweis und deine Adresse.
2. **Wichtig für neue private Konten:** Bevor die App für alle erscheinen darf, verlangt Google einen **geschlossenen Test mit mindestens 12 Testern über 14 Tage am Stück**. Plane das ein (z. B. deine Doppelkopf- und Skatrunde plus Familie). Erst danach lässt sich die **Produktion** beantragen.
3. **Zahlungsprofil** (für den Verkauf der Vollversion): Play Console → **Einrichtung → Zahlungsprofil** → Händlerkonto anlegen, Bankkonto eintragen. Google zeigt bei Apps mit Käufen deine **Adresse öffentlich** im Store an.

### B2. Einmalig: App anlegen

1. Play Console → **App erstellen**: Name `Kreuzdame: Doppelkopf & Skat`, Sprache Deutsch, **App** (nicht Spiel), **Kostenlos**, Erklärungen bestätigen.
2. Im **Dashboard** führt dich Google durch „App einrichten“. Die Antworten:
   - **Datenschutzerklärung**: URL aus `TEXTE.md`.
   - **App-Zugriff**: „Alle Funktionen sind ohne besonderen Zugriff verfügbar“.
   - **Werbung**: Nein.
   - **Einstufung des Inhalts**: Fragebogen wie in `TEXTE.md`.
   - **Zielgruppe**: 18 und älter.
   - **Datensicherheit**: wie in `TEXTE.md` („Keine Daten erhoben oder geteilt“).
   - **Behörden-Apps, Finanz-Apps, Gesundheit**: jeweils Nein. Bei „Finanzfunktionen“: „Meine App bietet keine Finanzfunktionen“ (die App rechnet nur, sie bewegt kein Geld).
   - **Kategorie und Kontakt**: Kategorie *Unterhaltung*, E-Mail, Website.

### B3. Store-Eintrag (Wachstum → Store-Präsenz → Haupteintrag im Store)

1. **App-Name**, **Kurzbeschreibung**, **Vollständige Beschreibung** aus `TEXTE.md`.
2. **App-Symbol**: `play/play-icon-512.png`.
3. **Vorstellungsgrafik**: `play/feature-graphic.png`.
4. **Video**: YouTube-Link des Werbevideos (siehe [YOUTUBE.md](YOUTUBE.md)). Freiwillig, aber es lohnt sich.
5. **Screenshots für Smartphones**: die 8 besten aus `screenshots/play-handy/` (Google erlaubt bis zu 8). Vorschlag: 01, 02, 03, 05, 06, 07, 08, 09.
6. **Tablets** (7" und 10"): Bilder aus `screenshots/ipad-13/`. Freiwillig, verbessert aber die Sichtbarkeit auf Tablets.
7. **Speichern**.

### B4. App-Paket bauen und hochladen

1. Im Repository-Ordner `npm ci` und `npm run sync`, dann `npm run android`.
2. In Android Studio **Build → Generate Signed App Bundle or APK → Android App Bundle**.
3. Beim ersten Mal **Create new…** einen Upload-Schlüssel anlegen (`kreuzdame-upload.jks`). Passwort und Datei **sicher aufheben** (z. B. Passwort-Manager und zweites Backup), **nie** ins Repository legen.
4. Variante **release** → **Create**. Ergebnis: `android/app/release/app-release.aab`.
5. Play Console → **Test und Veröffentlichung → Testen → Geschlossener Test** → Track anlegen → **Neuer Release**:
   - „Play App-Signatur“ bestätigen (Google verwaltet den App-Schlüssel, du behältst nur den Upload-Schlüssel).
   - `.aab` hochladen, Versionshinweise aus `TEXTE.md`.
6. Unter **Tester** eine E-Mail-Liste mit mindestens 12 Google-Adressen anlegen und den Einladungslink an die Tester schicken. Jeder muss über den Link beitreten und die App aus dem Play Store installieren.

### B5. Vollversion anlegen

Geht erst, wenn ein Paket hochgeladen ist. Schritt für Schritt in [docs/VOLLVERSION.md](../docs/VOLLVERSION.md), Abschnitt „Google Play“: Produkt-ID `kreuzdame_vollversion`, 3,99 €, aktivieren. Unter **Einrichtung → Lizenztests** deine Adresse eintragen, dann kostet dich der Testkauf nichts.

### B6. Produktion beantragen und veröffentlichen

1. Nach 14 Tagen geschlossenem Test mit 12 Testern: **Dashboard → Zugriff auf Produktion beantragen**. Google fragt nach den Erfahrungen im Test (kurze Antworten genügen, z. B. „12 Tester aus Spielerunden, Feedback zu Bockregeln eingebaut“).
2. Nach der Freigabe: **Produktion → Neuer Release** → denselben oder einen neueren `.aab` → **Länder**: Deutschland, Österreich, Schweiz (oder alle) → **Zur Überprüfung senden**.
3. Die Prüfung dauert meist 1 bis 7 Tage. Danach ist die App im Play Store.

---

## Teil C: Danach

- **Links eintragen**: Store-Links in die YouTube-Beschreibung und auf die Webseite.
- **YouTube-Video**: Wenn Google Play dazukommt, den Schlusstext anpassen (siehe [YOUTUBE.md](YOUTUBE.md)).
- **Neue Version**: Versionsnummer in `package.json` erhöhen, `npm run sync`, dann wie oben bauen und hochladen. Im App Store eine neue Version anlegen (oben links **+**), bei Play einen neuen Release im Track **Produktion**. Die Texte unter „Neuerungen“ bzw. „Versionshinweise“ anpassen.
- **Bewertungen** in beiden Konsolen lesen und beantworten. Antworten sind öffentlich.
