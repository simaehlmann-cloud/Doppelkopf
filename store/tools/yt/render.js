const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [outDir, cta, url, only] = process.argv.slice(2);
(async () => {
  fs.rmSync(outDir,{recursive:true,force:true}); fs.mkdirSync(outDir,{recursive:true});
  const b = await chromium.launch(); const p = await b.newPage({ viewport:{width:1920,height:1080} });
  const marks = fs.readFileSync(process.env.KD_MARKS || '../prev-iphone.mp4.marks.json','utf8'); const nph = fs.readdirSync('phone').length;
  await p.goto('file://'+path.resolve('video.html')+'?marks='+encodeURIComponent(marks)+'&nph='+nph+'&cta='+encodeURIComponent(cta)+'&url='+encodeURIComponent(url));
  await p.waitForFunction(()=>document.title==='ready');
  const END = await p.evaluate(()=>END); const n = Math.ceil(END*30);
  const list = only ? only.split(',').map(Number) : [...Array(n).keys()];
  for (const i of list) { await p.evaluate(t=>render(t), only ? i : i/30); await p.screenshot({ path: `${outDir}/${String(i).padStart(5,'0')}.jpg`, type:'jpeg', quality:94 }); }
  console.log('frames', list.length, 'dauer', END); await b.close();
})();
