const L = require('./lib');
const DK = ['Anna','Ben','Clara','David','Emil'];
(async () => {
  const b = await L.chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 440, height: 956 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.error('PAGEERR', e.message));
  await p.goto(L.URL0);
  // 1. älterer Abend (für Statistik), danach beenden
  await L.newEvening(p, 'doppelkopf', ['Anna','Ben','Clara','David'], 'Doko bei Ben');
  const old = [
    { w:['Anna','Ben'], t:2 },{ w:['Clara','David'], t:1, zus:['Fuchs'] },{ solo:'Anna', won:true, t:2, art:'Damen' },
    { w:['Ben','Clara'], t:3, dopp:1, partei:'re' },{ w:['Anna','David'], t:2 },{ w:['Anna','Clara'], t:4, zus:['Doppelkopf'] },
    { w:['Ben','David'], t:1 },{ w:['Anna','Ben'], t:2, zus:['Karlchen'] },
  ];
  for (const g of old) await L.dkGame(p, g);
  await p.click('[data-act=close] >> nth=0').catch(()=>{}); await p.waitForTimeout(300);
  // 2. Skat
  await L.newEvening(p, 'skat', ['Jonas','Lena','Max'], 'Skatrunde');
  const sk = [
    { d:'Jonas', typ:'kreuz', sp:2, won:true, reiz:27 },{ d:'Lena', typ:'grand', sp:1, won:true, reiz:48 },
    { d:'Max', typ:'herz', sp:1, won:false, reiz:20 },{ d:'Lena', typ:'null', won:true, reiz:23 },
    { d:'Jonas', typ:'pik', ohne:true, sp:2, won:true, flags:['schneider'], reiz:33 },{ d:'Max', typ:'karo', sp:3, won:true, reiz:36 },
  ];
  for (const g of sk) await L.skGame(p, g);
  // 3. laufender Doppelkopf-Abend mit 5
  await L.newEvening(p, 'doppelkopf', DK, 'Doppelkopf-Freitag');
  const cur = [
    { w:['Anna','Clara'], t:2, zus:['Fuchs'] },{ partei:'kontra', w:['Ben','David'], t:3, dopp:1 },
    { solo:'Emil', won:false, t:3, art:'Buben' },{ w:['Clara','Emil'], t:2 },
    { w:['Anna','Ben'], t:3, dopp:1, partei:'re', zus:['Karlchen'] },{ w:['David','Emil'], t:1 },
    { w:['Anna','David'], t:2, zus:['Doppelkopf'] },{ solo:'Clara', won:true, t:3, art:'Damen' },
    { w:['Ben','Emil'], t:2, bock:['Herz'] },{ w:['Anna','Clara'], t:3, zus:['Fuchs'] },
  ];
  for (const g of cur) await L.dkGame(p, g);
  await p.waitForTimeout(3500);
  // Sicherungs-Hinweis ausblenden (sonst steht er auf jedem Startbild)
  await p.evaluate(() => { const k = 'kreuzdame.v2'; const d = JSON.parse(localStorage.getItem(k)); d.lastExport = Date.now() + 1e10; localStorage.setItem(k, JSON.stringify(d)); });
  await ctx.storageState({ path: 'state.json' });
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
