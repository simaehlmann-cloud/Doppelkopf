# Store-Auftritt von Kreuzdame

Alles für App Store, Google Play und YouTube an einem Ort.

| Datei / Ordner | Inhalt |
|---|---|
| [ANLEITUNG.md](ANLEITUNG.md) | Schritt für Schritt: Konto, Einreichung und Freigabe in beiden Stores |
| [TEXTE.md](TEXTE.md) | Alle Store-Texte zum Kopieren, Zeichenlimits geprüft |
| [YOUTUBE.md](YOUTUBE.md) | Titel, Beschreibung, Tags und Upload des Werbevideos |
| `screenshots/iphone-6.9/` | 10 Bildschirmfotos 1320 × 2868 (App Store, iPhone) |
| `screenshots/ipad-13/` | 10 Bildschirmfotos 2064 × 2752 (App Store, iPad) |
| `screenshots/play-handy/` | 10 Bildschirmfotos 1080 × 1920 (Google Play) |
| `videos/` | App-Vorschauvideos für den App Store (iPhone 886 × 1920, iPad 1200 × 1600, je 23 s, ohne Ton) |
| `play/` | Vorstellungsgrafik 1024 × 500 und Symbol 512 × 512 für Google Play |
| `youtube/` | Werbevideo 1920 × 1080 mit Musik (zwei Schluss-Varianten), Thumbnail 1280 × 720, Musik |
| `tools/` | Skripte, die alles oben aus der echten App erzeugen |

## Neu erzeugen, wenn sich die App ändert

Alle Bilder und Videos entstehen automatisch: Ein Browser öffnet die App aus `www/`, legt einen Beispielabend an (Doppelkopf, Skat, ein beendeter Abend für die Statistik), tippt sich durch und nimmt auf.

```bash
npm i --no-save playwright && npx playwright install chromium   # einmalig
pip install numpy pillow                                        # einmalig, dazu ffmpeg
bash store/tools/make.sh                                        # dauert etwa 8 Minuten
node store/tools/check-texte.js                                 # Zeichenlimits der Texte prüfen
```

Was wohin gehört:

- `tools/setup.js` legt die Beispieldaten an (Namen, Spiele).
- `tools/shots.js` macht die Bildschirmfotos, `tools/frame.js` setzt Überschrift und Rahmen darum (Überschriften stehen in `frame.js`).
- `tools/preview.js` ist das Drehbuch der App-Vorschauvideos.
- `tools/yt/` enthält Musik (`music.py`), Schnitt und Texte des YouTube-Videos (`video.html`), Thumbnail (`thumb.html`) und Play-Grafik (`feature.html`).

Die Aufnahmen zeigen die Web-Version im Handy-Format. Sie sieht aus wie die App, nur ohne die Statusleiste des Telefons (Uhrzeit, Akku). Apple und Google akzeptieren das, solange die Bilder die echte App zeigen.
