const { chromium } = require('playwright'); const path=require('path'); const fs=require('fs');
const [dev, src, dst] = process.argv.slice(2);
const size = { iphone:[1320,2868,0.82], ipad:[2064,2752,0.92], play:[1080,1920,0.80] }[dev];
const T = {
 '01-start':['Der Spielblock für <b>Doppelkopf und Skat</b>','Kein Papier, kein Kopfrechnen'],
 '02-stand':['Immer wissen, <b>wer vorne liegt</b>','Stand, Geber, Aussetzer und Bockrunden auf einen Blick'],
 '03-eintragen':['Gewinner antippen, <b>Tacken eintragen</b>','Gegenansage, Sub und In mit einem Tipp'],
 '04-spielblock':['Der Block wie auf Papier, <b>nur ohne Rechnen</b>','Jedes Spiel lässt sich ändern oder löschen'],
 '05-abrechnung':['Am Ende klar: <b>wer zahlt wem</b>','Mit Höchstbetrag und Ergebnis zum Teilen'],
 '06-skat-eintragen':['Skat: den Spielwert <b>rechnet die App</b>','Grand, Null, Hand, Schneider, Kontra und Re'],
 '07-skat-liste':['Skatliste nach <b>Seeger-Fabian</b>','Für 3 bis 7 Spieler, mit Ramsch und Bock'],
 '08-statistik':['Statistik über <b>alle Abende</b>','Wer gewinnt wie oft, welche Soli klappen'],
 '09-einstellungen':['Eure <b>Hausregeln</b>','Bock, Sub und In, Solo-Faktor, Limit und eigene Zusatztacken'],
 '10-hilfe':['Spielregeln <b>inklusive</b>','Doppelkopf und Skat verständlich erklärt'],
};
(async () => {
  fs.mkdirSync(dst,{recursive:true});
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:size[0],height:size[1]}, deviceScaleFactor:1 });
  for (const f of fs.readdirSync(src).filter(f=>f.endsWith('.png')).sort()) {
    const k=f.replace('.png',''); if(!T[k]) continue;
    const u='file://'+path.join(__dirname,'frame/frame.html')+'?h='+encodeURIComponent(T[k][0])+'&s='+encodeURIComponent(T[k][1])+'&w='+size[2]+'&img='+encodeURIComponent('file://'+path.resolve(src,f));
    await p.goto(u); await p.waitForFunction(()=>document.title==='ready'); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(dst,f) }); console.log(dst, f);
  }
  await b.close();
})();
