// Drives the "Adjust check picture (screen only)" editor through the real controls and checks that only the
// on-screen picture moves, never the printed text or the print output.
//   npm i --no-save playwright-core
//   CHROME=/path/to/chrome node tests/mock-adjust.js [url] [screenshotDir]
const {chromium}=require('playwright-core');
const path=require('path');
const URL_=process.argv[2]||'file://'+path.resolve(__dirname,'..','index.html');
const SHOTS=process.argv[3]||null;
const CHROME=process.env.CHROME||'/usr/local/bin/google-chrome';
const PX=96;
let failures=0;
function check(name,ok,detail){ console.log((ok?'PASS ':'FAIL ')+name+(ok||!detail?'':'\n     '+detail)); if(!ok) failures++; }
const near=(a,b,t=0.05)=>Math.abs(a-b)<=t;

const mockRects=p=>p.evaluate(()=>{ const o={}, c=document.getElementById('check').getBoundingClientRect(); document.querySelectorAll('#mock .mk').forEach(e=>{ const r=e.getBoundingClientRect(); o[e.dataset.mk]=[r.left-c.left,r.top-c.top,r.width,r.height]; }); return o; });
const fieldRects=p=>p.evaluate(()=>{ const o={}, c=document.getElementById('check').getBoundingClientRect(); document.querySelectorAll('#fields .fld').forEach(e=>{ const r=e.getBoundingClientRect(); o[e.dataset.field]=[r.left-c.left,r.top-c.top]; }); return o; });
const printShot=async p=>{ await p.emulateMedia({media:'print'}); const b=await p.screenshot(); await p.emulateMedia({media:'screen'}); return b; };
const IDS=['company','bank','checkNo','dateLabel','dateLine','yearPrefix','yearLine','payLabel','payeeLine','amountBox','dollarsLabel','wordsLine','forLabel','memoLine','signLine','signLabel','micr'];
const mkInput=(p,id,col)=>p.locator('#mockRows tr[data-mk="'+id+'"] input').nth(col);
async function typeInto(p,loc,val){ await loc.click({clickCount:3}); await p.keyboard.type(String(val)); await p.keyboard.press('Enter'); }
function moved(a,b,ids){ return ids.every(k=>near(b[k][0]-a[k][0],ids.dx[0]*PX,0.1) && near(b[k][1]-a[k][1],ids.dx[1]*PX,0.1)); }
const unchanged=(a,b,ids)=>ids.every(k=>near(b[k][0],a[k][0],0.01)&&near(b[k][1],a[k][1],0.01));

(async()=>{
  const browser=await chromium.launch({executablePath:CHROME,args:['--no-sandbox']});
  const p=await (await browser.newContext({viewport:{width:1250,height:1150}})).newPage();
  p.on('pageerror',e=>check('no page error',false,e.message)); p.on('dialog',d=>d.accept());
  await p.goto(URL_);
  await p.fill('#payee','Anna Holcombe Toombs County Tax Comissioner'); await p.fill('#amount','4823.75'); await p.fill('#memo','Prop Tax 2026'); await p.fill('#date','2026-12-02');
  await p.locator('#mockEd summary').click();
  const f0=await fieldRects(p), m0=await mockRects(p), pr0=await printShot(p);
  check('picture has all 17 elements in split-date mode',Object.keys(m0).length===17,Object.keys(m0).join());

  // 1) Whole picture offset: every picture element moves together, text and print do not
  await p.selectOption('#mkStep','0.0625');
  await p.click('#mkRight'); await p.click('#mkRight'); await p.click('#mkDown');
  let m1=await mockRects(p); const all=Object.assign([...IDS],{dx:[0.125,0.0625]});
  check('whole-picture offset: all picture elements moved by (0.125, 0.0625) in',moved(m0,m1,all),JSON.stringify(m1));
  check('whole-picture offset: printed text did not move',unchanged(f0,await fieldRects(p),Object.keys(f0)));
  check('whole-picture offset: print output unchanged',(await printShot(p)).equals(pr0));
  await p.fill('#mkX','-0.25'); await p.press('#mkX','Enter'); await p.fill('#mkY','0.5'); await p.press('#mkY','Enter');
  m1=await mockRects(p); check('typed offset applies (-0.25, 0.5)',moved(m0,m1,Object.assign([...IDS],{dx:[-0.25,0.5]})));
  await p.click('#mkZero'); check('whole-picture reset restores positions',unchanged(m0,await mockRects(p),IDS));

  // 2) One element: row nudge buttons move only that element
  await p.selectOption('#mkStep','0.03125');
  for(const id of ['dateLine','memoLine','amountBox','micr','company']){
    const a=await mockRects(p);
    await p.locator('#mockRows tr[data-mk="'+id+'"] button',{hasText:'→'}).click();
    await p.locator('#mockRows tr[data-mk="'+id+'"] button',{hasText:'↓'}).click();
    const b=await mockRects(p), others=IDS.filter(k=>k!==id);
    check(id+': row nudge buttons move only this element by (1/32, 1/32) in',near(b[id][0]-a[id][0],PX/32,0.1)&&near(b[id][1]-a[id][1],PX/32,0.1)&&unchanged(a,b,others));
  }
  // 3) Typed X/Y/W/H/font in the table
  const before=await mockRects(p);
  await typeInto(p,mkInput(p,'dateLine',0),'5.25'); await typeInto(p,mkInput(p,'dateLine',1),'0.9'); await typeInto(p,mkInput(p,'dateLine',2),'1.5');
  const dl=await p.evaluate(()=>cfg.mock.el.dateLine);
  check('typed X/Y/width for the date line are stored exactly',dl.x===5.25&&dl.y===0.9&&dl.w===1.5,JSON.stringify(dl));
  const m3=await mockRects(p); check('date line rendered at typed width',near(m3.dateLine[2],1.5*PX,1.5));
  await typeInto(p,mkInput(p,'amountBox',2),'1.3'); await typeInto(p,mkInput(p,'amountBox',3),'0.3');
  const m3b=await mockRects(p); check('$ box width/height from the table',near(m3b.amountBox[2],1.3*PX,3)&&near(m3b.amountBox[3],0.3*PX,3),JSON.stringify(m3b.amountBox));
  await typeInto(p,mkInput(p,'company',2),'12'); check('label font size from the table',await p.evaluate(()=>document.querySelector('#mock [data-mk=company]').style.fontSize)==='12pt');
  check('text unchanged by table edits',unchanged(f0,await fieldRects(p),Object.keys(f0)));
  check('print unchanged after table edits',(await printShot(p)).equals(pr0));

  // 4) Edit mode: click selects, arrows move, Shift = 4 steps, Escape deselects; text fields are not clickable
  await p.locator('#mockEditMode').check();
  await p.locator('#mock [data-mk="payeeLine"]').click({position:{x:40,y:0}});
  check('click selects the element and highlights its row',await p.evaluate(()=>document.querySelector('#mock [data-mk=payeeLine]').classList.contains('mk-sel') && document.querySelector('#mockRows tr.mk-row-sel').dataset.mk==='payeeLine'));
  let a=await mockRects(p); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown');
  let b=await mockRects(p); check('arrow keys move only the selected element',near(b.payeeLine[0]-a.payeeLine[0],PX/32,0.1)&&near(b.payeeLine[1]-a.payeeLine[1],PX/32,0.1)&&unchanged(a,b,IDS.filter(k=>k!=='payeeLine')));
  await p.keyboard.press('Shift+ArrowLeft'); b=await mockRects(p); check('Shift+arrow moves 4 steps',near(b.payeeLine[0]-a.payeeLine[0],PX/32-4*PX/32,0.1));
  check('arrow keys in edit mode did not nudge the text',unchanged(f0,await fieldRects(p),Object.keys(f0)) && (await p.evaluate(()=>[cfg.tx,cfg.ty])).join()==='0,0');
  // Drag
  a=await mockRects(p); const box=await p.locator('#mock [data-mk="memoLine"]').boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+1); await p.mouse.down(); await p.mouse.move(box.x+box.width/2+30,box.y-10,{steps:5}); await p.mouse.move(box.x+box.width/2+48,box.y+1-24,{steps:5}); await p.mouse.up();
  b=await mockRects(p); check('dragging moves the memo line by (+0.5, -0.25) in (snapped to 1/64)',near(b.memoLine[0]-a.memoLine[0],48,0.6)&&near(b.memoLine[1]-a.memoLine[1],-24,0.6)&&unchanged(a,b,IDS.filter(k=>k!=='memoLine')),JSON.stringify([a.memoLine,b.memoLine]));
  const st=await p.evaluate(()=>cfg.mock.el.memoLine); check('drag result is saved in the config on mouse release',await p.evaluate(()=>JSON.parse(localStorage.getItem('hotnotify.checkPrinter.config.v1')).mock.el.memoLine.x)===st.x);
  // Resize handle
  a=await mockRects(p); const h=await p.locator('#mock [data-mk="memoLine"] .rh').boundingBox();
  await p.mouse.move(h.x+5,h.y+5); await p.mouse.down(); await p.mouse.move(h.x+5+40,h.y+5,{steps:4}); await p.mouse.up();
  b=await mockRects(p); check('drag handle resizes a line (+40 px = +0.4167 in)',near(b.memoLine[2]-a.memoLine[2],40,1.5)&&near(b.memoLine[0],a.memoLine[0],0.1),JSON.stringify([a.memoLine,b.memoLine]));
  // Fields are not clickable in edit mode
  await p.locator('#adv summary').click();
  await p.locator('#fields .fld[data-field="payee"]').click({force:true}).catch(()=>{});
  check('text fields cannot be selected while editing the picture',await p.evaluate(()=>selected===null));
  await p.locator('#adv summary').click();
  await p.keyboard.press('Escape'); check('Escape deselects',await p.evaluate(()=>selMock===null));
  if(SHOTS){ await p.locator('#mock [data-mk="dateLine"]').click({position:{x:20,y:0}}); await p.screenshot({path:path.join(SHOTS,'edit-mode.png'),fullPage:true}); await p.keyboard.press('Escape'); }
  await p.locator('#mockEditMode').uncheck();
  check('after edit mode, text fields are clickable again',await p.evaluate(()=>getComputedStyle(document.getElementById('fields')).pointerEvents!=='none'));
  check('print unchanged after dragging/resizing',(await printShot(p)).equals(pr0));
  check('printed text positions unchanged after all picture edits',unchanged(f0,await fieldRects(p),Object.keys(f0)));

  // 5) Single-date layout: year elements hidden, date line spans to the old year-line end
  await p.locator('#adv summary').click(); await p.selectOption('#dateSplit','single'); await p.locator('#adv summary').click();
  const ms=await mockRects(p);
  check('single date: "20" and year line are hidden, 15 elements remain',!ms.yearPrefix&&!ms.yearLine&&Object.keys(ms).length===15);
  check('single date: table hides the year rows',await p.locator('#mockRows tr[data-mk="yearLine"]').count()===0);
  const e=await p.evaluate(()=>cfg.mock.el); check('single date: date line spans to the end of the year line',near(ms.dateLine[2],((e.yearLine.x+e.yearLine.w)-e.dateLine.x)*PX,2));
  await p.locator('#adv summary').click(); await p.selectOption('#dateSplit','split'); await p.locator('#adv summary').click();

  // 6) Reset picture
  await p.click('#mockReset');
  check('reset picture returns every element to the default layout',unchanged(m0,await mockRects(p),IDS));
  // 7) Check size scaling keeps the picture proportional
  await p.locator('#adv summary').click(); await typeInto(p,p.locator('#cW'),'4.25'); await p.locator('#adv summary').click();
  const ms2=await mockRects(p); check('halving the check width scales the picture with it',near((ms2.payeeLine[2])/(m0.payeeLine[2]),0.5,0.01),JSON.stringify([m0.payeeLine,ms2.payeeLine]));
  await browser.close();
  console.log(failures?failures+' check(s) failed':'All checks passed'); process.exit(failures?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
