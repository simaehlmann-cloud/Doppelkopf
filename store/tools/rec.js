// Aufnahme per CDP-Screencast in voller Auflösung -> MP4 (H.264, 30 fps, konstant)
const L = require('./lib'); const fs = require('fs'); const { execFileSync } = require('child_process');
const TAP = () => { addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = '.__tap{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(20,20,20,.35);z-index:99999;pointer-events:none;animation:__t .55s ease-out forwards}@keyframes __t{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.5);opacity:0}}';
  document.head.appendChild(st);
  addEventListener('pointerdown', e => { const d = document.createElement('div'); d.className='__tap'; d.style.left=e.clientX+'px'; d.style.top=e.clientY+'px'; document.body.appendChild(d); setTimeout(()=>d.remove(), 700); }, true);
}); };
async function record(opts, scenario) {
  const { vw, vh, dsf, out, theme } = opts;
  const b = await L.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:vw,height:vh}, deviceScaleFactor:dsf, storageState:'state.json', colorScheme: theme||'light' });
  const p = await ctx.newPage(); await p.addInitScript(TAP);
  p.on('pageerror', e => console.error('PAGEERR', e.message));
  const frames = []; const dir = out + '.frames'; fs.rmSync(dir,{recursive:true,force:true}); fs.mkdirSync(dir);
  const cdp = await ctx.newCDPSession(p);
  let rec = false;
  cdp.on('Page.screencastFrame', async f => { cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{}); if (!rec) return; const n = dir+'/'+String(frames.length).padStart(5,'0')+'.jpg'; fs.writeFileSync(n, Buffer.from(f.data,'base64')); frames.push([n, f.metadata.timestamp]); });
  const marks = [];
  const api = {
    p,
    mark: (n) => marks.push([n, Date.now()/1000]),
    start: async () => { rec = true; await cdp.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:vw*dsf,maxHeight:vh*dsf}); await p.waitForTimeout(100); },
    tap: async (sel, wait=650) => { const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); const bb = await el.boundingBox(); await p.mouse.move(bb.x+bb.width/2, bb.y+bb.height/2, {steps:4}); await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); await p.waitForTimeout(wait); },
    wait: (ms) => p.waitForTimeout(ms),
    scroll: async (dy, ms=900, el) => { const steps = Math.round(ms/16); for (let i=1;i<=steps;i++){ const t=i/steps, e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2, pe=(i-1)/steps, pe2=pe<.5?2*pe*pe:1-Math.pow(-2*pe+2,2)/2; const d=(e-pe2)*dy; await p.evaluate(([d,el])=>{ (el?document.querySelector(el):window).scrollBy(0,d); },[d,el||null]); await p.waitForTimeout(16);} },
    type: async (sel, text) => { await p.click(sel); for (const c of text) { await p.keyboard.type(c); await p.waitForTimeout(110); } },
  };
  await scenario(api);
  const tEnd = Date.now()/1000; rec = false; await cdp.send('Page.stopScreencast'); await b.close();
  fs.writeFileSync(out + '.marks.json', JSON.stringify(marks.map(([n,t]) => [n, +(t - frames[0][1]).toFixed(3)])));
  // CFR-Video aus Zeitstempeln
  let list = ''; for (let i=0;i<frames.length;i++){ const d = i+1<frames.length ? frames[i+1][1]-frames[i][1] : Math.max(0.1, tEnd-frames[i][1]); list += `file '${require('path').resolve(frames[i][0])}'\nduration ${d.toFixed(4)}\n`; }
  list += `file '${require('path').resolve(frames[frames.length-1][0])}'\n`;
  fs.writeFileSync(dir+'/list.txt', list);
  const W = vw*dsf, H = vh*dsf;
  execFileSync('ffmpeg', ['-y','-loglevel','error','-f','concat','-safe','0','-i',dir+'/list.txt','-vf',`scale=${W}:${H}:flags=lanczos,fps=30,format=yuv420p`,'-c:v','libx264','-profile:v','high','-crf','16','-preset','slow','-movflags','+faststart',out]);
  console.log('video', out, frames.length, 'frames');
}
module.exports = { record };
