// Checks that "Nudge all text" moves every printed field together, in the preview and in print output,
// and that per-field arrow nudging still works.
//   npm i --no-save playwright-core
//   CHROME=/path/to/chrome node tests/nudge-all-text.js [url] [screenshotDir]
const {chromium}=require('playwright-core');
const path=require('path');
const URL_=process.argv[2]||'file://'+path.resolve(__dirname,'..','index.html');
const SHOTS=process.argv[3]||null;
const CHROME=process.env.CHROME||'/usr/local/bin/google-chrome';
const PX=96; // CSS px per inch
let failures=0;
function check(name,ok,detail){ console.log((ok?'PASS ':'FAIL ')+name+(ok||!detail?'':'\n     '+detail)); if(!ok) failures++; }
const rel=(r,k)=>[r[k][0]-r.__origin[0],r[k][1]-r.__origin[1]];
const near=(a,b,t=0.05)=>Math.abs(a-b)<=t;

const rects=p=>p.evaluate(()=>{
  const o={}; document.querySelectorAll('#fields .fld').forEach(e=>{ const r=e.getBoundingClientRect(); o[e.dataset.field]=[r.left,r.top]; });
  const m=document.querySelector('#mock .ln').getBoundingClientRect(); o.__mock=[m.left,m.top];
  const sh=document.getElementById('check').getBoundingClientRect(); o.__origin=[sh.left,sh.top]; return o; });
const FIELDS=['date','year','payee','amount','words','memo'];
function deltas(a,b){ const o={}; for(const k of [...FIELDS,'__mock']) o[k]=[b[k][0]-a[k][0],b[k][1]-a[k][1]]; return o; }
function allMoved(name,a,b,dxIn,dyIn){
  const d=deltas(a,b), want=[dxIn*PX,dyIn*PX];
  const bad=FIELDS.filter(k=>!near(d[k][0],want[0])||!near(d[k][1],want[1]));
  check(name+': all 6 fields moved by exactly ('+dxIn+', '+dyIn+') in',!bad.length,'expected '+want+' got '+JSON.stringify(d));
  check(name+': check picture (mock) did not move',near(d.__mock[0],0)&&near(d.__mock[1],0));
}
const cur=p=>p.evaluate(()=>[cfg.tx,cfg.ty]);

(async()=>{
  const browser=await chromium.launch({executablePath:CHROME,args:['--no-sandbox']});
  const p=await (await browser.newContext({viewport:{width:1300,height:1000}})).newPage();
  p.on('pageerror',e=>check('no page error',false,e.message)); p.on('dialog',d=>d.accept());
  await p.goto(URL_);
  await p.fill('#payee','Acme Supply Co.'); await p.fill('#amount','1234.56'); await p.fill('#memo','Invoice 1042');
  await p.selectOption('#ntStep','0.03125');
  const base=await rects(p);
  check('starts at 0, 0',(await cur(p)).join()==='0,0' && /not moved/.test(await p.textContent('#ntRead')));

  // Each direction, preview
  let prev=base;
  for(const [id,dx,dy] of [['#ntRight',1,0],['#ntDown',0,1],['#ntLeft',-1,0],['#ntUp',0,-1]]){
    await p.click(id); const now=await rects(p); allMoved('preview '+id.slice(3),prev,now,dx/32,dy/32); prev=now;
  }
  check('returned to the start after right, down, left, up',(await cur(p)).join()==='0,0');
  for(const [v,label] of [['0.015625','1/64'],['0.0625','1/16'],['0.125','1/8']]){
    await p.selectOption('#ntStep',v); const a=await rects(p); await p.click('#ntRight'); await p.click('#ntDown');
    const b=await rects(p); allMoved('step '+label+' right+down',a,b,+v,+v);
    await p.click('#ntReset'); check('reset returns to 0, 0 ('+label+')',(await cur(p)).join()==='0,0');
  }
  const afterReset=await rects(p);
  check('reset restores original positions',FIELDS.every(k=>near(afterReset[k][0],base[k][0],0.01)&&near(afterReset[k][1],base[k][1],0.01)));

  // Typed values and the readout (in and mm)
  await p.selectOption('#ntStep','0.03125');
  const t0=await rects(p);
  await p.fill('#ntX','0.125'); await p.press('#ntX','Enter'); await p.fill('#ntY','-0.0625'); await p.press('#ntY','Enter');
  const t1=await rects(p); allMoved('typed X 0.125 / Y -0.0625',t0,t1,0.125,-0.0625);
  const read=await p.textContent('#ntRead'); check('readout shows inches and mm',/X \+0\.125 in/.test(read)&&/Y -0\.0625 in/.test(read)&&/3\.2, -1\.6 mm/.test(read),read);

  // Keyboard: no field selected, then Shift
  await p.click('#ntReset'); await p.evaluate(()=>document.activeElement.blur()); const k0=await rects(p);
  await p.keyboard.press('ArrowRight'); const k1=await rects(p); allMoved('keyboard ArrowRight (no field selected)',k0,k1,1/32,0);
  await p.keyboard.press('Shift+ArrowDown'); const k2=await rects(p); allMoved('keyboard Shift+ArrowDown (4 steps)',k1,k2,0,4/32);

  // Per-field nudging still works and moves only that field
  await p.click('#adv summary'); await p.click('#ntReset');
  await p.locator('#fields .fld[data-field="payee"]').click();
  const f0=await rects(p); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); const f1=await rects(p);
  const d=deltas(f0,f1);
  check('selected field arrow keys move only that field',near(d.payee[0],PX/32)&&near(d.payee[1],PX/32)&&['date','year','amount','words','memo'].every(k=>near(d[k][0],0)&&near(d[k][1],0)),JSON.stringify(d));
  check('selected field arrow keys left the group nudge alone',(await cur(p)).join()==='0,0');
  await p.keyboard.press('Escape');
  const g0=await rects(p); await p.keyboard.press('ArrowLeft'); const g1=await rects(p); allMoved('after Escape, arrows nudge all text again',g0,g1,-1/32,0);
  await p.click('#adv summary');

  // Print output: same offset applied on top of the printer feed offset; text relative to each other unchanged
  await p.click('#ntReset'); await p.selectOption('#ntStep','0.0625');
  await p.emulateMedia({media:'print'}); const pr0=await rects(p);
  await p.emulateMedia({media:'screen'}); await p.click('#ntRight'); await p.click('#ntRight'); await p.click('#ntDown');
  await p.emulateMedia({media:'print'}); const pr1=await rects(p);
  const dp=deltas(pr0,pr1), wantP=[2/16*PX,1/16*PX];
  check('print output: all fields moved together by (0.125, 0.0625) in',FIELDS.every(k=>near(dp[k][0],wantP[0])&&near(dp[k][1],wantP[1])),JSON.stringify(dp));
  const gx=await p.evaluate(()=>cfg.gx);
  await p.emulateMedia({media:'screen'}); const sc1=await rects(p);
  check('print = preview + printer feed offset (both offsets apply in print)',FIELDS.every(k=>near(rel(pr1,k)[0]-rel(sc1,k)[0],gx*PX,0.1)&&near(rel(pr1,k)[1]-rel(sc1,k)[1],0,0.1)),'gx='+gx+' print '+JSON.stringify(pr1)+' screen '+JSON.stringify(sc1));
  // Test print path
  await p.evaluate(()=>{ document.body.classList.add('testing'); $('check').classList.add('test-on'); render(); });
  const tp=await rects(p);
  check('test print: same nudged positions',FIELDS.every(k=>near(tp[k][0],sc1[k][0],0.1)&&near(tp[k][1],sc1[k][1],0.1)));
  await p.evaluate(()=>{ document.body.classList.remove('testing'); $('check').classList.remove('test-on'); render(); });
  const pdf=await p.pdf({preferCSSPageSize:true,printBackground:true});
  check('print to PDF still produces a document',pdf.length>1000);

  // Persistence
  await p.reload(); const rl=await p.evaluate(()=>[cfg.tx,cfg.ty]);
  check('nudge survives a page reload',rl.join()==='0.125,0.0625',rl.join());
  await p.fill('#payee','Acme Supply Co.'); await p.fill('#amount','1234.56'); await p.fill('#memo','Invoice 1042');
  await p.selectOption('#ntStep','0.0625'); await p.reload();
  check('step choice is remembered',await p.inputValue('#ntStep')==='0.0625');
  if(SHOTS){
    await p.fill('#payee','Acme Supply Co.'); await p.fill('#amount','1234.56'); await p.fill('#memo','Invoice 1042');
    await p.click('#ntReset'); await p.screenshot({path:path.join(SHOTS,'before.png')});
  }
  await browser.close();
  console.log(failures?failures+' check(s) failed':'All checks passed'); process.exit(failures?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
