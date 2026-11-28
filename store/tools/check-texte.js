// Prüft die Zeichenlimits der Store-Texte in store/TEXTE.md.  Aufruf: node store/tools/check-texte.js
const fs = require('fs'); const path = require('path');
const md = fs.readFileSync(path.join(__dirname, '..', 'TEXTE.md'), 'utf8');
const LIMITS = { 'apple-werbetext': 170, 'apple-beschreibung': 4000, 'apple-keywords': 100, 'apple-neu': 4000, 'apple-review': 4000, 'play-kurz': 80, 'play-beschreibung': 4000, 'play-neu': 500 };
const INLINE = { 'Name': ['Kreuzdame: Doppelkopf & Skat', 30], 'Untertitel': ['Spielblock mit Abrechnung', 30], 'IAP-Beschreibung': ['Unbegrenzt viele Abende, einmal zahlen', 55] };
let bad = 0;
const re = /<!-- feld:([a-z-]+) -->\s*```\n([\s\S]*?)\n```/g; let m;
while ((m = re.exec(md))) {
  const [_, k, txt] = m; const n = [...txt].length; const lim = LIMITS[k];
  const ok = n <= lim; if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'ZU LANG'} ${k.padEnd(20)} ${String(n).padStart(5)} / ${lim}`);
  if (k === 'apple-keywords' && /,\s|\s,/.test(txt)) { console.log('   Leerzeichen bei Kommas entfernen'); bad++; }
}
for (const [k, [t, lim]] of Object.entries(INLINE)) { const n = [...t].length; if (n > lim) bad++; console.log(`${n <= lim ? 'ok ' : 'ZU LANG'} ${k.padEnd(20)} ${String(n).padStart(5)} / ${lim}`); if (!md.includes(t)) { console.log('   steht nicht mehr so in TEXTE.md'); bad++; } }
process.exit(bad ? 1 : 0);
