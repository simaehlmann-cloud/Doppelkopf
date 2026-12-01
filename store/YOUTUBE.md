# YouTube-Werbevideo für Kreuzdame

## Dateien (Ordner `store/youtube/`)

| Datei | Was |
|---|---|
| `kreuzdame-youtube.mp4` | Video, 58 Sekunden. Schluss: „Jetzt im App Store“ und „Im App Store nach ‚Kreuzdame‘ suchen“ |
| `thumbnail.jpg` | Vorschaubild 1280 × 720 (unter 2 MB, so will es YouTube) |
| `thumbnail.png` | Dasselbe verlustfrei, falls du es weiterbearbeiten willst |
| `kreuzdame-musik.flac` | Die Musik allein |

Technik: 1920 × 1080, 30 Bilder/s, H.264 mit AAC-Ton, Lautheit auf YouTube-Norm (−14 LUFS). Aufgenommen mit App-Version 3.3.0.
Wenn Kreuzdame auch bei Google Play ist, in `store/tools/make.sh` den Schlusstext (`CTA`) auf „Jetzt im App Store und bei Google Play“ ändern und neu erzeugen.

## Musik und Rechte

Die Musik ist eine **eigene Komposition**, die per Programm erzeugt wurde (`store/tools/yt/music.py`, 104 BPM, G-Dur, Akkorde G – D – Em – C). Sie enthält keine fremden Samples oder Aufnahmen. Darum brauchst du keine Lizenz und keine Quellenangabe, und YouTubes Content-ID findet nichts.

Wenn du lieber einen Titel aus der **YouTube-Audio-Mediathek** nimmst (YouTube Studio → Audio-Mediathek, Filter „Keine Quellenangabe erforderlich“): Video ohne Ton hochladen und im YouTube-Editor die Musik darunterlegen. Oder schick mir den Titel, dann tausche ich ihn ein.

Die App-Aufnahmen zeigen nur Beispielnamen (Anna, Ben, Clara, …), keine echten Daten.

## Titel (max. 100 Zeichen)

```
Kreuzdame – der Spielblock für Doppelkopf & Skat | jetzt im App Store
```

Kürzere Alternative: `Doppelkopf & Skat ohne Zettel: die App Kreuzdame`

## Beschreibung

```
Schluss mit Zettel und Kopfrechnen: Kreuzdame ist der Spielblock für eure Doppelkopf- und Skatrunde. Gewinner antippen, Tacken eintragen, fertig. Bockrunden, Gegenansagen, Geber und die Abrechnung am Ende zählt die App für euch mit.

▶ Jetzt im App Store für iPhone und iPad: https://apps.apple.com/de/app/id6840612959

Was Kreuzdame kann:
✓ Doppelkopf für 4 bis 6 Spieler, mit Geber und Aussetzer
✓ Gegenansage, Sub und In, Solo, Schwarz, Fuchs, Karlchen, Doppelkopf
✓ Bock und Doppelbock mit eigenen Auslösern wie „Herz-Fehl geht durch“
✓ Skat für 3 bis 7 Spieler: Spielwert automatisch, Hand, Schneider, Kontra und Re, Ramsch
✓ Skatliste nach Seeger-Fabian
✓ Schnelles Spiel für jedes andere Spiel
✓ „Wer zahlt wem?“ mit Höchstbetrag, Ergebnis per WhatsApp teilen
✓ Statistik über alle Abende
✓ Eure Hausregeln: Tackenwert, Solo-Faktor, Limit, Regelvorlagen und mehr
✓ Spielregeln von Doppelkopf und Skat in der App erklärt

Ohne Konto, ohne Werbung, ohne Tracking. Alle Daten bleiben auf deinem Gerät.

Kapitel:
0:00 Doppelkopf eintragen
0:20 Skat
0:30 Statistik, Hausregeln und Spielregeln
0:44 Alles auf einen Blick

Musik: eigene Komposition für dieses Video.

#Doppelkopf #Skat #Kartenspiel
```

Die Kapitel passen zur Schnittfolge des Videos. Sobald Google Play dazukommt, eine Zeile „▶ Google Play: …“ unter den App-Store-Link setzen.

**Kategorie:** „Wissenschaft & Technik“ (App-Vorstellungen landen dort bei YouTube am häufigsten). Alternative: „Unterhaltung“.

## Tags (zusammen unter 500 Zeichen)

```
Doppelkopf, Doppelkopf App, Doko, Skat, Skat App, Skatliste, Spielblock, Doppelkopf Block, Doppelkopf Abrechnung, Bockrunde, Kartenspiel, Kartenspiel App, Punkte zählen, Spieleabend, Doppelkopf zählen, Skat zählen, Seeger-Fabian, Kreuzdame, Doppelkopf Regeln, Skat Regeln, Doppelkopf iPhone, Skat iPhone
```

## Hochladen, Schritt für Schritt

1. <https://studio.youtube.com> öffnen → oben rechts **Erstellen → Videos hochladen** → `kreuzdame-youtube.mp4` wählen.
2. **Titel** und **Beschreibung** von oben einfügen.
3. **Thumbnail**: „Hochladen“ → `thumbnail.jpg`. (Klappt erst, wenn dein Kanal per Telefonnummer bestätigt ist: <https://www.youtube.com/verify>.)
4. **Zielgruppe**: „Nein, es ist nicht speziell für Kinder“.
5. **Mehr anzeigen** → **Tags** einfügen, **Sprache des Videos** Deutsch, **Kategorie** „Wissenschaft & Technik“.
6. Weiter bis **Sichtbarkeit**: erst „Nicht gelistet“, ansehen, dann „Öffentlich“.
7. Den Link des Videos kannst du in der **Play Console** als Vorschauvideo eintragen (Store-Eintrag → Video). Google will dafür einen YouTube-Link, kein Video zum Hochladen. Werbung muss auf dem Video aus sein, und „Nicht gelistet“ oder „Öffentlich“ geht beides.

## Kurzformat (Shorts)

Für YouTube Shorts eignet sich `store/videos/app-vorschau-iphone-886x1920.mp4` (Hochformat, 23 Sekunden). Im YouTube-Editor Musik darunterlegen oder so hochladen.
