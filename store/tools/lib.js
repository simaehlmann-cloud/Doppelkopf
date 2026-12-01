const { chromium } = require('playwright');
const URL0 = process.env.KD_URL || 'http://localhost:8080/';
async function addPlayers(p, names) {
  for (const n of names) { await p.fill('#neu-new', n); await p.press('#neu-new', 'Enter'); await p.waitForTimeout(80); }
}
async function newEvening(p, game, names, title) {
  await p.goto(URL0 + '#neu'); await p.waitForTimeout(300);
  await p.click(`[data-act=neu-game][data-v=${game}]`);
  while (await p.$('[data-act=neu-del]')) { await p.click('[data-act=neu-del] >> nth=0'); await p.waitForTimeout(50); }
  if (title) await p.fill('#neu-name', title);
  await addPlayers(p, names);
  await p.click('[data-act=neu-start]'); await p.waitForTimeout(300);
}
async function dkGame(p, o) {
  await p.click('[data-act=new-game]'); await p.waitForTimeout(250);
  const act = await p.$$eval('.sheet [data-act=d-winner], .sheet [data-act=d-solowon]', e=>e.filter(x=>x.dataset.act==='d-winner').map(x=>x.innerText.trim()));
  const fix = (want) => { let r = want.filter(x => !act.length || act.includes(x)); for (const a of act) if (r.length < want.length && !r.includes(a) && !want.includes(a)) r.push(a); return r; };
  if (o.w) o = Object.assign({}, o, { w: fix(o.w) });
  if (o.solo && act.length && !act.includes(o.solo)) o = Object.assign({}, o, { solo: act.find(a=>a!==o.solo) });
  if (o.solo) {
    await p.click('[data-act=d-kind][data-v=solo]');
    await p.click(`[data-act=d-solowon][data-v="${o.won?1:0}"]`);
    await p.click(`.sheet [data-act=d-soloist]:has-text("${o.solo}")`);
    if (o.art) await p.click(`[data-act=d-soloart]:has-text("${o.art}")`);
  } else {
    if (o.partei) await p.click(`[data-act=d-partei][data-v=${o.partei}]`);
    for (const w of o.w) await p.click(`.sheet [data-act=d-winner]:has-text("${w}")`);
  }
  await p.click(`[data-act=d-tset][data-v="${o.t}"]`);
  for (let i=0;i<(o.dopp||0);i++) await p.click('[data-act=d-dopp][data-v="1"]');
  for (const z of (o.zus||[])) await p.click(`[data-act=d-zus]:has-text("${z}")`);
  for (const b of (o.bock||[])) await p.click(`[data-act=d-bock]:has-text("${b}")`);
  await p.click('#d-save'); await p.waitForTimeout(250);
}
module.exports = { chromium, URL0, addPlayers, newEvening, dkGame };
async function skGame(p, o) {
  await p.click('[data-act=new-game]'); await p.waitForTimeout(250);
  if (o.kind) { await p.click(`[data-act=k-kind][data-v=${o.kind}]`); }
  else {
    await p.click(`.sheet [data-act=k-decl]:has-text("${o.d}")`);
    await p.click(`[data-act=k-typ][data-v=${o.typ}]`);
    if (o.ohne) await p.click('[data-act=k-mit][data-v="0"]');
    for (let i=1;i<(o.sp||1);i++) await p.click('[data-act=k-sp][data-v="1"]');
    for (const f of (o.flags||[])) await p.click(`[data-act=k-flag][data-f=${f}]`);
    await p.click(`[data-act=k-won][data-v="${o.won?1:0}"]`);
    if (o.reiz) await p.click(`[data-act=k-reiz][data-v="${o.reiz}"]`);
    if (o.kontra) await p.click(`[data-act=k-kontra][data-v="${o.kontra}"]`);
  }
  await p.click('#d-save'); await p.waitForTimeout(250);
}
module.exports.skGame = skGame;
