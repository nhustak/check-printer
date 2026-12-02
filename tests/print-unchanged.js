// Proves print and test-print output is pixel-identical to a baseline build (default: the last release before the
// per-setup check-picture feature), for a setup with Nick-style calibration (+1.44 in printer feed offset), and that
// adjusting the screen-only check picture never changes it.
//   npm i --no-save playwright-core
//   CHROME=/path/to/chrome node tests/print-unchanged.js [baselineGitRef=b3d81f6] [screenshotDir]
const {chromium}=require('playwright-core');
const path=require('path'), fs=require('fs'), os=require('os'), {execSync}=require('child_process');
const ROOT=path.resolve(__dirname,'..');
const REF=process.argv[2]||'b3d81f6';
const CHROME=process.env.CHROME||'/usr/local/bin/google-chrome';
let failures=0;
function check(name,ok,detail){ console.log((ok?'PASS ':'FAIL ')+name+(ok||!detail?'':'\n     '+detail)); if(!ok) failures++; }

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cp-base-'));
const baseFile=path.join(tmp,'index.html');
fs.writeFileSync(baseFile,execSync('git show '+REF+':index.html',{cwd:ROOT,maxBuffer:1e8}));
const NEW='file://'+path.join(ROOT,'index.html'), OLD='file://'+baseFile;
const KEY='hotnotify.checkPrinter.config.v1';

/* A calibrated setup like Nick's: +1.44 in feed offset, 10x3 print page, hand-moved fields, nudge-all, odd fonts */
function nickCfg(defaults){
  const c=JSON.parse(JSON.stringify(defaults));
  c.gx=1.44; c.gy=0; c.pageW=10; c.tx=0.0625; c.ty=-0.03125; c.fillChar='*'; c.bold=false; c.mockInTest=true;
  c.fields.date.x+=0.21; c.fields.date.y+=0.11; c.fields.year.x+=0.3; c.fields.payee.x+=0.5; c.fields.payee.y+=0.07;
  c.fields.amount.x-=0.2; c.fields.words.y+=0.05; c.fields.words.w-=0.4; c.fields.memo.x+=0.9; c.fields.memo.pt=8;
  return c;
}
async function open(browser,url,cfgObj){
  const ctx=await browser.newContext({viewport:{width:960,height:288}});
  const p=await ctx.newPage(); p.on('pageerror',e=>check('no page error',false,e.message)); p.on('dialog',d=>d.accept());
  await p.goto(url);
  await p.evaluate(([k,c])=>{ localStorage.setItem(k,JSON.stringify(c)); localStorage.removeItem('hotnotify.checkPrinter.setups.v1'); },[KEY,cfgObj]);
  await p.reload();
  await p.fill('#payee','Anna Holcombe Toombs County Tax Comissioner'); await p.fill('#amount','4823.75'); await p.fill('#memo','Prop Tax 2026 133 Brooklyn Pl'); await p.fill('#date','2026-12-02');
  return p;
}
async function captures(p,withTestPrint){
  const out={};
  await p.emulateMedia({media:'print'});
  out.print=await p.screenshot();
  out.pageStyle=await p.evaluate(()=>document.getElementById('pageStyle').textContent);
  out.fieldsHtml=await p.evaluate(()=>document.getElementById('fields').outerHTML);
  out.rects=await p.evaluate(()=>[...document.querySelectorAll('#fields .fld')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.field,r.left,r.top,r.width,r.height].join(',');}).join('|'));
  if(withTestPrint){
    await p.emulateMedia({media:'screen'});
    await p.evaluate(()=>{ document.body.classList.add('testing'); $('check').classList.add('test-on'); if(cfg.mockInTest) $('check').classList.add('mock-in-test'); render(); });
    await p.emulateMedia({media:'print'});
    out.testPrint=await p.screenshot();
    out.printMockHtml=await p.evaluate(()=>(document.getElementById('mockPrint')||document.getElementById('mock')).innerHTML);
    await p.evaluate(()=>{ $('check').classList.remove('mock-in-test'); render(); });
    out.testPrintNoLines=await p.screenshot();
    await p.evaluate(()=>{ document.body.classList.remove('testing'); $('check').classList.remove('test-on'); render(); });
  }
  await p.emulateMedia({media:'screen'});
  return out;
}
const eq=(a,b)=>Buffer.isBuffer(a)?a.equals(b):a===b;

(async()=>{
  const browser=await chromium.launch({executablePath:CHROME,args:['--no-sandbox']});
  // Baseline defaults, then Nick-style calibration
  const probe=await open(browser,OLD,{}); const defaults=JSON.parse(await probe.evaluate(()=>JSON.stringify(cfg))); await probe.context().close();
  const cfgNick=nickCfg(defaults);

  const oldP=await open(browser,OLD,cfgNick); const base=await captures(oldP,true);
  const newP=await open(browser,NEW,cfgNick); const cur=await captures(newP,true);
  check('baseline really has +1.44 in feed offset and a moved layout',cfgNick.gx===1.44 && await oldP.evaluate(()=>cfg.gx)===1.44);
  check('sanity: the captures are not blank and the check lines really appear in test-print',base.print.length>3000 && !eq(base.testPrint,base.testPrintNoLines) && !eq(base.print,base.testPrint),base.print.length+'');
  check('print output pixel-identical to baseline',eq(base.print,cur.print));
  check('test-print (with check lines) pixel-identical to baseline',eq(base.testPrint,cur.testPrint));
  check('test-print (without check lines) pixel-identical to baseline',eq(base.testPrintNoLines,cur.testPrintNoLines));
  check('print @page / offset CSS identical',eq(base.pageStyle,cur.pageStyle));
  check('printed text elements identical (markup)',eq(base.fieldsHtml,cur.fieldsHtml));
  check('printed text positions identical',eq(base.rects,cur.rects));
  check('test-print check-lines markup identical to the old picture',eq(base.printMockHtml,cur.printMockHtml));

  // Heavily adjust the screen-only picture (offset, per element, single-date mode): print must not change
  await newP.evaluate(()=>{
    cfg.mock.dx=1.1; cfg.mock.dy=-0.4; for(const k in cfg.mock.el){ cfg.mock.el[k].x+=0.37; cfg.mock.el[k].y+=0.21; if(cfg.mock.el[k].w) cfg.mock.el[k].w*=0.5; if(cfg.mock.el[k].pt) cfg.mock.el[k].pt+=3; }
    save(); render(); });
  const screenMockMoved=await newP.evaluate(()=>document.getElementById('mock').innerHTML);
  const adj=await captures(newP,true);
  check('screen picture really was changed by the adjustment',screenMockMoved!==await oldP.evaluate(()=>document.getElementById('mock').innerHTML));
  check('print pixel-identical after adjusting the picture',eq(base.print,adj.print));
  check('test-print (with check lines) pixel-identical after adjusting the picture',eq(base.testPrint,adj.testPrint));
  check('test-print (without check lines) pixel-identical after adjusting the picture',eq(base.testPrintNoLines,adj.testPrintNoLines));
  check('text positions identical after adjusting the picture',eq(base.rects,adj.rects));

  // Same for single-date layout
  await oldP.evaluate(()=>{ cfg.dateSplit='single'; save(); render(); }); await newP.evaluate(()=>{ cfg.dateSplit='single'; save(); render(); });
  const b2=await captures(oldP,true), c2=await captures(newP,true);
  check('single-date layout: print and test-print identical to baseline',eq(b2.print,c2.print)&&eq(b2.testPrint,c2.testPrint)&&eq(b2.testPrintNoLines,c2.testPrintNoLines));
  await browser.close();
  console.log(failures?failures+' check(s) failed':'All checks passed'); process.exit(failures?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
