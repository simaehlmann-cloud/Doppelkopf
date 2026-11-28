# Store-Texte für Kreuzdame (ab Version 3.2)

Alle Texte sind zum Kopieren gedacht. Die Zeichenzahlen sind geprüft (`node store/tools/check-texte.js`).
Wenn du etwas änderst, das Skript noch einmal laufen lassen.

---

## Apple App Store (App Store Connect)

### App-Informationen

| Feld | Text | Limit |
|---|---|---|
| Name | `Kreuzdame: Doppelkopf & Skat` | 30 |
| Untertitel | `Spielblock mit Abrechnung` | 30 |
| Primäre Kategorie | Unterhaltung | |
| Sekundäre Kategorie | Dienstprogramme | |

Warum nicht „Spiele → Karten“? Kreuzdame ist ein Punkteblock, kein spielbares Kartenspiel. In der Kategorie „Spiele“ prüft Apple strenger, ob man in der App wirklich spielen kann. „Unterhaltung“ ist sicherer.

### Werbetext (Promotional Text, max. 170 Zeichen, jederzeit ohne neue Prüfung änderbar)

<!-- feld:apple-werbetext -->
```
Neu: Skat für 3 bis 7 Spieler und das schnelle Spiel für jede andere Runde. Ein Abend ist gratis, die Vollversion kostet einmalig 3,99 €.
```

### Beschreibung (max. 4000 Zeichen)

<!-- feld:apple-beschreibung -->
```
Kreuzdame ist der Spielblock für eure Doppelkopf- und Skatrunde. Gewinner antippen, Tacken eintragen, fertig. Bockrunden, Gegenansagen, Geber und die Abrechnung am Ende zählt die App für euch mit. Kein Zettel, kein Kopfrechnen, kein Streit, wer wem wie viel zahlt.

DOPPELKOPF
• Für 4 bis 6 Spieler, Geber und Aussetzer werden reihum mitgezählt
• Normalspiel, Solo und Nullspiel mit wenigen Tipps eintragen
• Gegenansage, Sub und In per ×2-Knopf, Schwarz, Fuchs, Karlchen und Doppelkopf als Zusatztacken
• Bock und Doppelbock mit Anzeige, wie viele Bockspiele noch offen sind
• Eigene Bock-Auslöser wie „Herz-Fehl geht durch“

SKAT
• Für 3 bis 7 Spieler, der Geber und alle weiteren setzen aus
• Spielwert automatisch: Farbe, Grand oder Null, Spitzen, Hand, Schneider, Schwarz, ouvert
• Kontra und Re, überreizt, Ramsch und Bockrunden nach euren Regeln
• Skatliste nach Seeger-Fabian oder als Kasse

SCHNELLES SPIEL
• Für jedes andere Spiel: Namen eintragen, pro Runde Punkte oder Euro eingeben, die App zählt zusammen

ABRECHNUNG UND STATISTIK
• Laufender Stand wie auf dem Papierblock, mit Verlauf als Grafik
• „Wer zahlt wem?“ auf einen Blick, mit Höchstbetrag pro Spiel oder pro Abend
• Ergebnis als Text oder Bild teilen, z. B. per WhatsApp
• Stand vom letzten Abend als Übertrag weiterführen
• Statistik über alle Abende: Gewinne, Soli, Re gegen Kontra
• Spielerprofile mit Foto

EURE HAUSREGELN
• Tackenwert in Cent, Solo-Faktor, Verdoppeln bis In, Limit, Pflichtsolo und vieles mehr
• Eigene Zusatztacken und Faktoren anlegen
• Regeln pro Abend ändern, ohne die Standardregeln anzufassen

HILFE INKLUSIVE
• Spielregeln von Doppelkopf und Skat verständlich erklärt, mit Spielwert-Tabelle
• Beispielabend zum Ausprobieren

PREIS
Ein kompletter Spielabend ist gratis. Danach schaltet die Vollversion alles unbegrenzt frei: einmalig 3,99 €, kein Abo.

DATENSCHUTZ
Alle Daten bleiben auf deinem Gerät. Kein Konto, keine Werbung, kein Tracking. Mit einer Sicherungsdatei nimmst du deine Abende auf ein neues Handy mit.
```

### Schlüsselwörter (max. 100 Zeichen, nur Kommas, keine Leerzeichen)

Wörter aus Name und Untertitel (Kreuzdame, Doppelkopf, Skat, Spielblock, Abrechnung) zählt Apple schon mit. Sie stehen darum hier nicht noch einmal.

<!-- feld:apple-keywords -->
```
Doko,Kartenspiel,Bockrunde,Tacken,Punkte,Ramsch,Skatliste,Spieleabend,Block,Zähler,Rechner,Karten
```

### Neuerungen dieser Version (What's New)

Für die erste Einreichung:

<!-- feld:apple-neu -->
```
Kreuzdame ist da: der Spielblock für Doppelkopf und Skat. Ein Abend ist gratis. Viel Spaß an eurem nächsten Spieleabend!
```

### URLs

| Feld | Adresse |
|---|---|
| Support-URL | https://simaehlmann-cloud.github.io/Doppelkopf/impressum.html |
| Marketing-URL | leer lassen (siehe unten) |
| Datenschutzrichtlinie | https://simaehlmann-cloud.github.io/Doppelkopf/datenschutz.html |

Warum keine Marketing-URL: Sie würde auf die Web-App zeigen, in der alles kostenlos ist. Apple sieht Hinweise auf einen Weg am In-App-Kauf vorbei nicht gern (Richtlinie 3.1.1). Aus demselben Grund erwähnen Texte und Bilder für den App Store weder Android noch die Browser-Version.

### Altersfreigabe

Im Fragebogen überall „Nein“ bzw. „Keine“ wählen. Ergebnis: **4+**.
Bei „Simuliertes Glücksspiel“ ebenfalls „Keine“: Die App rechnet nur aus, was ihr am Tisch vereinbart habt. Es gibt in der App keine Einsätze und keine Gewinne.

### App-Datenschutz („Datenschutzetiketten“)

„Werden Daten von dieser App erhoben?“ → **Nein, wir erheben keine Daten.**
(Die Fotos für Spielerprofile bleiben auf dem Gerät. Käufe laufen über Apple.)

### Hinweis für die Prüfung (App Review Information → Notes)

<!-- feld:apple-review -->
```
Kreuzdame is a score pad for the German card games Doppelkopf and Skat. There is no account, no server and no real-money gambling: the app only adds up points that players agree on at the table.

To try it: tap "Beispielabend ansehen" (sample evening) on the start screen. One full evening is free. After that, the non-consumable in-app purchase "Vollversion" unlocks everything (Einstellungen > Vollversion, where "Käufe wiederherstellen" restores purchases).

The app is in German only.
```

Kein Demo-Konto nötig, also „Anmeldung erforderlich“ ausschalten.

### In-App-Kauf „Vollversion“

| Feld | Text |
|---|---|
| Typ | Nicht-verbrauchbar |
| Referenzname | Vollversion |
| Produkt-ID | `kreuzdame_vollversion` |
| Anzeigename | `Vollversion` |
| Beschreibung (max. 55) | `Unbegrenzt viele Abende, einmal zahlen` |
| Preis | 3,99 € |

---

## Google Play Store (Play Console)

### Store-Eintrag

| Feld | Text | Limit |
|---|---|---|
| App-Name | `Kreuzdame: Doppelkopf & Skat` | 30 |
| Kategorie | App → Unterhaltung | |
| Tags | Unterhaltung, Karten (falls angeboten), Tools | max. 5 |
| E-Mail-Adresse | deine Kontakt-Adresse aus dem Impressum | |
| Website | https://simaehlmann-cloud.github.io/Doppelkopf/ | |
| Datenschutzerklärung | https://simaehlmann-cloud.github.io/Doppelkopf/datenschutz.html | |

### Kurzbeschreibung (max. 80 Zeichen)

<!-- feld:play-kurz -->
```
Spielblock für Doppelkopf & Skat: Gewinner antippen, die App rechnet alles.
```

### Vollständige Beschreibung (max. 4000 Zeichen)

Google erlaubt keine Werbe-Formulierungen wie „beste App“ oder „Nr. 1“ und keine Emojis in Massen. Der Text hält sich daran.

<!-- feld:play-beschreibung -->
```
Kreuzdame ist der Spielblock für eure Doppelkopf- und Skatrunde. Gewinner antippen, Tacken eintragen, fertig. Bockrunden, Gegenansagen, Geber und die Abrechnung am Ende zählt die App für euch mit. Kein Zettel, kein Kopfrechnen, kein Streit, wer wem wie viel zahlt.

<b>Doppelkopf</b>
• Für 4 bis 6 Spieler, Geber und Aussetzer werden reihum mitgezählt
• Normalspiel, Solo und Nullspiel mit wenigen Tipps eintragen
• Gegenansage, Sub und In per ×2-Knopf, Schwarz, Fuchs, Karlchen und Doppelkopf als Zusatztacken
• Bock und Doppelbock mit Anzeige, wie viele Bockspiele noch offen sind
• Eigene Bock-Auslöser wie „Herz-Fehl geht durch“

<b>Skat</b>
• Für 3 bis 7 Spieler, der Geber und alle weiteren setzen aus
• Spielwert automatisch: Farbe, Grand oder Null, Spitzen, Hand, Schneider, Schwarz, ouvert
• Kontra und Re, überreizt, Ramsch und Bockrunden nach euren Regeln
• Skatliste nach Seeger-Fabian oder als Kasse

<b>Schnelles Spiel</b>
• Für jedes andere Spiel: Namen eintragen, pro Runde Punkte oder Euro eingeben, die App zählt zusammen

<b>Abrechnung und Statistik</b>
• Laufender Stand wie auf dem Papierblock, mit Verlauf als Grafik
• „Wer zahlt wem?“ auf einen Blick, mit Höchstbetrag pro Spiel oder pro Abend
• Ergebnis als Text oder Bild teilen, z. B. per WhatsApp
• Stand vom letzten Abend als Übertrag weiterführen
• Statistik über alle Abende: Gewinne, Soli, Re gegen Kontra
• Spielerprofile mit Foto

<b>Eure Hausregeln</b>
• Tackenwert in Cent, Solo-Faktor, Verdoppeln bis In, Limit, Pflichtsolo und vieles mehr
• Eigene Zusatztacken und Faktoren anlegen
• Regeln pro Abend ändern, ohne die Standardregeln anzufassen

<b>Hilfe inklusive</b>
• Spielregeln von Doppelkopf und Skat verständlich erklärt, mit Spielwert-Tabelle
• Beispielabend zum Ausprobieren

<b>Preis</b>
Ein kompletter Spielabend ist gratis. Danach schaltet die Vollversion alles unbegrenzt frei: einmalig 3,99 €, kein Abo.

<b>Datenschutz</b>
Alle Daten bleiben auf deinem Gerät. Kein Konto, keine Werbung, kein Tracking. Mit einer Sicherungsdatei nimmst du deine Abende auf ein neues Handy mit.
```

### Versionshinweise (Was ist neu, max. 500 Zeichen)

<!-- feld:play-neu -->
```
Kreuzdame ist da: der Spielblock für Doppelkopf und Skat. Ein Abend ist gratis. Viel Spaß an eurem nächsten Spieleabend!
```

### Datensicherheit (Data safety)

- Erhebt oder teilt die App Nutzerdaten? → **Nein.**
- Alle Daten werden verschlüsselt übertragen? → nicht zutreffend (keine Übertragung).
- Können Nutzer das Löschen ihrer Daten beantragen? → Die Daten liegen nur auf dem Gerät und verschwinden mit der App. In der App lassen sich Abende und Spieler löschen.
- Käufe wickelt Google Play ab. Das zählt nicht als Datenerhebung der App.

### Einstufung des Inhalts (IARC-Fragebogen)

- Kategorie: **Dienstprogramm, Produktivität, Kommunikation oder Sonstiges**
- Gewalt, Sexualität, Sprache, Drogen: alles **Nein**
- Glücksspiel: „Simuliertes Glücksspiel“ **Nein**, „Echtgeld-Glücksspiel“ **Nein**
- Nutzerinteraktion, Standort teilen, digitale Käufe: Nur „Digitale Käufe“ **Ja** (Vollversion)
- Erwartetes Ergebnis: USK ab 0 / PEGI 3

### Zielgruppe

Zielgruppe **18 und älter** wählen (oder 13+). Nicht „Kinder“, sonst greifen die Regeln der Familienrichtlinie, und die passen zu einer App mit Geldabrechnung nicht.

### Werbung

„Enthält deine App Werbung?“ → **Nein.**
