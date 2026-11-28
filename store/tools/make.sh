#!/usr/bin/env bash
# Erzeugt alle Store-Bilder, Vorschauvideos und das YouTube-Video neu aus der aktuellen App in www/.
# Braucht: Node 22, Playwright mit Chromium (npm i -D playwright && npx playwright install chromium),
#          ffmpeg, Python 3 mit numpy und Pillow.
# Aufruf aus dem Repo-Hauptordner:  bash store/tools/make.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"; STORE="$REPO/store"
B="$HERE/build"; rm -rf "$B"; mkdir -p "$B/yt"
python3 -m http.server 8080 -d "$REPO/www" >/dev/null 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null || true' EXIT; sleep 1
cd "$B"
echo "1/6 Beispieldaten anlegen";   node "$HERE/setup.js"
echo "2/6 Bildschirmfotos";         for d in iphone ipad play; do node "$HERE/shots.js" $d raw-$d >/dev/null; node "$HERE/frame.js" $d raw-$d framed-$d >/dev/null; done
echo "3/6 App-Vorschauvideos";      node "$HERE/preview.js" iphone prev-iphone.mp4; node "$HERE/preview.js" ipad prev-ipad.mp4
echo "4/6 Musik";                   python3 "$HERE/yt/music.py" yt/music.wav
echo "5/6 YouTube-Video";           cd yt
cp "$HERE/yt/"*.html .; cp "$REPO/www/fonts/"*.woff2 .; cp "$REPO/resources/icon-only.png" icon.png
cp ../raw-iphone/{02-stand,05-abrechnung,08-statistik,09-einstellungen,10-hilfe}.png .
mkdir -p phone; ffmpeg -loglevel error -i ../prev-iphone.mp4 -vf fps=30 -q:v 2 phone/%04d.jpg
URLTXT="Kostenlos im Browser: simaehlmann-cloud.github.io/Doppelkopf"
for v in bald jetzt; do
  [ $v = bald ] && CTA="Bald im App Store und bei Google Play" || CTA="Jetzt im App Store und bei Google Play"
  KD_MARKS=../prev-iphone.mp4.marks.json node "$HERE/yt/render.js" fr-$v "$CTA" "$URLTXT"
  ffmpeg -loglevel error -y -framerate 30 -i fr-$v/%05d.jpg -i music.wav -filter_complex "[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[a]" -map 0:v -map "[a]" \
    -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -r 30 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart kreuzdame-youtube-$v.mp4
done
node -e "
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
for (const [f,w,h,o] of [['thumb.html',1280,720,'thumbnail'],['feature.html',1024,500,'feature-graphic']]) {
const p=await b.newPage({viewport:{width:w,height:h}});await p.goto('file://'+process.cwd()+'/'+f);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
await p.screenshot({path:o+'.png'}); if(o==='thumbnail') await p.screenshot({path:o+'.jpg',type:'jpeg',quality:92}); await p.close();}
await b.close()})()"
python3 -c "from PIL import Image; Image.open('icon.png').convert('RGB').resize((512,512),Image.LANCZOS).save('play-icon-512.png')"
ffmpeg -loglevel error -y -i music.wav -c:a flac music.flac
cd "$B"
echo "6/6 In store/ kopieren"
mkdir -p "$STORE"/{screenshots/iphone-6.9,screenshots/ipad-13,screenshots/play-handy,play,videos,youtube}
cp framed-iphone/*.png "$STORE/screenshots/iphone-6.9/"; cp framed-ipad/*.png "$STORE/screenshots/ipad-13/"; cp framed-play/*.png "$STORE/screenshots/play-handy/"
# Apple verlangt eine Tonspur, darum eine stille Stereo-Spur dazu
for v in iphone:886x1920 ipad:1200x1600; do
  ffmpeg -loglevel error -y -i prev-${v%%:*}.mp4 -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 -map 0:v -map 1:a -c:v copy -c:a aac -b:a 128k -shortest -movflags +faststart "$STORE/videos/app-vorschau-${v%%:*}-${v#*:}.mp4"
done
cp yt/feature-graphic.png yt/play-icon-512.png "$STORE/play/"
cp yt/kreuzdame-youtube-bald.mp4 yt/kreuzdame-youtube-jetzt.mp4 yt/thumbnail.png yt/thumbnail.jpg "$STORE/youtube/"; cp yt/music.flac "$STORE/youtube/kreuzdame-musik.flac"
echo "Fertig. Zwischenstände liegen in $B (nicht im Git)."
