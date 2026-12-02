// End-to-end check that saved setups really keep and restore every setting, driven through the UI.
//   npm i --no-save playwright-core
//   CHROME=/path/to/chrome node tests/setups-roundtrip.js [url] [screenshotDir]
const {chromium}=require('playwright-core');
const path=require('path'), fs=require('fs'), os=require('os');
const URL_=process.argv[2]||'file://'+path.resolve(__dirname,'..','index.html');
const SHOTS=process.argv[3]||null;
const CHROME=process.env.CHROME||'/usr/local/bin/google-chrome';
let failures=0;
function check(name,ok,detail){ console.log((ok?'PASS ':'FAIL ')+name+(ok||!detail?'':'\n     '+detail)); if(!ok) failures++; }

const SETTINGS=c=>JSON.stringify({W:c.W,H:c.H,pageW:c.pageW,mode:c.mode,gx:c.gx,gy:c.gy,tx:c.tx,ty:c.ty,dateSplit:c.dateSplit,dateFormat:c.dateFormat,yearDigits:c.yearDigits,font:c.font,bold:c.bold,fillChar:c.fillChar,fields:c.fields,mock:c.mock});

async function openPage(browser){
  const ctx=await browser.newContext({viewport:{width:1300,height:1050},acceptDownloads:true});
  const p=await ctx.newPage();
  p.on('dialog',d=>d.accept());
  p.on('pageerror',e=>check('no page error',false,e.message));
  await p.goto(URL_);
  await p.click('#adv summary');
  return p;
}
const live=p=>p.evaluate(()=>JSON.stringify(cfg));
const liveSettings=async p=>SETTINGS(JSON.parse(await live(p)));
/* What the user sees: the Fields table, offset and setup controls */
const uiState=p=>p.evaluate(()=>{
  const rows={}; document.querySelectorAll('#cfgRows tr').forEach(tr=>{ rows[tr.cells[0].textContent]=[...tr.querySelectorAll('input')].map(i=>+i.value); });
  const mrows={}; document.querySelectorAll('#mockRows tr').forEach(tr=>{ mrows[tr.dataset.mk]=[...tr.querySelectorAll('input')].map(i=>+i.value); });
  return JSON.stringify({rows,mrows,mkX:+$('mkX').value,mkY:+$('mkY').value,gx:+$('gxIn').value,gy:+$('gyIn').value,ntX:+$('ntX').value,ntY:+$('ntY').value,W:+$('cW').value,H:+$('cH').value,pW:+$('pW').value,dateSplit:$('dateSplit').value,dateFormat:$('dateFormat').value,yearDigits:$('yearDigits').value,font:$('font').value,bold:$('bold').checked,fill:$('fillChar').value,active:$('setupSel').selectedOptions[0].textContent,badge:$('setupBadgeName').textContent});
});
const rowInput=(p,label,col)=>p.locator('#cfgRows tr').filter({has:p.locator('td',{hasText:new RegExp('^'+label.replace(/[()$]/g,'\\$&')+'$')})}).locator('input').nth(col);
async function typeInto(p,loc,val){ await loc.click({clickCount:3}); await p.keyboard.type(String(val)); await p.keyboard.press('Enter'); }
const badge=p=>p.textContent('#setupBadgeName');
const mockIn=(p,id,col)=>p.locator('#mockRows tr[data-mk="'+id+'"] input').nth(col);
async function storedSetup(p,name){ return p.evaluate(n=>{ const s=JSON.parse(localStorage.getItem('hotnotify.checkPrinter.setups.v1')); const x=s.setups.find(y=>y.name===n); return x?JSON.stringify(x.cfg):null; },name); }

(async()=>{
  const browser=await chromium.launch({executablePath:CHROME,args:['--no-sandbox']});
  const p=await openPage(browser);
  const defaults=await liveSettings(p);

  check('badge shows "No setup" before any setup exists',await badge(p)==='No setup' && await p.evaluate(()=>$('setupBadge').classList.contains('none')));
  // Natural order: name the setup first, then calibrate.
  await p.fill('#setupName','Business checks'); await p.click('#setupSaveNew');
  check('badge shows the new active setup name',await badge(p)==='Business checks');

  await typeInto(p,p.locator('#cW'),'8.25');
  await p.locator('#fields .fld[data-field="payee"]').click();
  for(let i=0;i<5;i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Shift+ArrowDown');
  await p.locator('#fields .fld[data-field="amount"]').click();
  await p.keyboard.press('Shift+ArrowLeft'); await p.keyboard.press('ArrowUp');
  // "Nudge all text": buttons and keyboard, with no field selected
  await p.keyboard.press('Escape');
  await p.selectOption('#ntStep','0.0625');
  for(let i=0;i<3;i++) await p.click('#ntRight');
  for(let i=0;i<2;i++) await p.click('#ntDown');
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Shift+ArrowUp');
  { const c=JSON.parse(await live(p)); check('nudge-all text offset is exact (3 right, 2 down, 1 left, 4 up at 1/16 in)',c.tx===0.125 && c.ty===-0.125,'tx='+c.tx+' ty='+c.ty); }
  // Check picture (screen only): whole offset, table values, and a drag, all through the UI
  await p.locator('#mockEd summary').click();
  await p.selectOption('#mkStep','0.0625'); await p.click('#mkRight'); await p.click('#mkRight'); await p.click('#mkDown');
  await typeInto(p,mockIn(p,'dateLine',0),'5.6'); await typeInto(p,mockIn(p,'payeeLine',2),'4.9');
  await typeInto(p,mockIn(p,'amountBox',3),'0.3'); await typeInto(p,mockIn(p,'company',2),'10');
  const memo0=await p.evaluate(()=>cfg.mock.el.memoLine.x);
  await p.locator('#mockEditMode').check();
  { const bx=await p.locator('#mock [data-mk="memoLine"]').boundingBox();
    await p.mouse.move(bx.x+bx.width/2,bx.y+1); await p.mouse.down(); await p.mouse.move(bx.x+bx.width/2+24,bx.y+1-12,{steps:4}); await p.mouse.move(bx.x+bx.width/2+48,bx.y+1-24,{steps:4}); await p.mouse.up(); }
  await p.locator('#mockEditMode').uncheck();
  { const m=JSON.parse(await live(p)).mock;
    check('picture edits are exact (offset 0.125/0.0625, date line x 5.6, payee line w 4.9, box h 0.3, company 10pt, memo line dragged +0.5 in)',
      m.dx===0.125&&m.dy===0.0625&&m.el.dateLine.x===5.6&&m.el.payeeLine.w===4.9&&m.el.amountBox.h===0.3&&m.el.company.pt===10&&Math.abs(m.el.memoLine.x-(memo0+0.5))<0.0011,JSON.stringify(m)); }
  const dateRow=p.locator('#cfgRows tr').first();
  await dateRow.locator('button',{hasText:'↓'}).click(); await dateRow.locator('button',{hasText:'→'}).click();
  await typeInto(p,rowInput(p,'Memo',0),'1.3125');
  await typeInto(p,rowInput(p,'Memo',1),'2.4');
  await typeInto(p,rowInput(p,'Amount in words',2),'5.25');
  await typeInto(p,rowInput(p,'Amount in words',3),'9.5');
  await typeInto(p,rowInput(p,'Date (year, after "20")',0),'6.75');
  await typeInto(p,p.locator('#gxIn'),'0.875');
  await typeInto(p,p.locator('#gyIn'),'-0.0625');
  check('whole-text nudge unaffected by later edits',(await p.evaluate(()=>[cfg.tx,cfg.ty])).join()==='0.125,-0.125');
  await p.selectOption('#dateFormat','abbr');
  await p.selectOption('#fillChar','*');
  await p.locator('#bold').click();
  const A=await liveSettings(p), uiA=await uiState(p);
  check('UI edits changed the settings (test is meaningful)',A!==defaults);
  const a=JSON.parse(A), d=JSON.parse(defaults);
  check('every field moved or resized by the UI',['date','year','payee','amount','words','memo'].every(k=>JSON.stringify(a.fields[k])!==JSON.stringify(d.fields[k])),JSON.stringify(a.fields));
  const sA=await storedSetup(p,'Business checks');
  check('stored setup equals live settings right after editing',sA && SETTINGS(JSON.parse(sA))===A,'stored '+sA+'\n     live   '+A);

  // Second setup: single-field date and different positions.
  await p.fill('#setupName','Home checks'); await p.click('#setupSaveNew');
  await p.selectOption('#dateSplit','single');
  await typeInto(p,rowInput(p,'Payee',0),'2');
  await typeInto(p,rowInput(p,'Date',3),'10');
  await typeInto(p,p.locator('#gxIn'),'0');
  await typeInto(p,p.locator('#ntX'),'-0.1875'); await typeInto(p,p.locator('#ntY'),'0.25');
  // Second check, different picture layout
  await p.click('#mkZero'); await p.click('#mkDown'); await p.click('#mkDown'); await p.click('#mkLeft');
  await typeInto(p,mockIn(p,'dateLine',1),'1.0'); await typeInto(p,mockIn(p,'micr',0),'2.5'); await typeInto(p,mockIn(p,'signLine',2),'2.0');
  const B=await liveSettings(p), uiB=await uiState(p);
  check('second setup differs',B!==A);
  check('second setup has its own picture layout',JSON.stringify(JSON.parse(B).mock)!==JSON.stringify(JSON.parse(A).mock) && JSON.parse(B).mock.dx===-0.0625 && JSON.parse(B).mock.dy===0.125);
  check('badge shows the second setup',await badge(p)==='Home checks');
  check('first setup untouched by edits to the second',SETTINGS(JSON.parse(await storedSetup(p,'Business checks')))===A);

  // Switch with the dropdown.
  await p.selectOption('#setupSel',{label:'Business checks'});
  check('switch to "Business checks" restores every setting',await liveSettings(p)===A,await liveSettings(p));
  check('switch to "Business checks" restores the UI controls',await uiState(p)===uiA,await uiState(p)+'\n     want '+uiA);
  check('switch updates the badge',await badge(p)==='Business checks');
  { const sig=await p.evaluate(()=>document.getElementById('mock').innerHTML); await p.selectOption('#setupSel',{label:'Home checks'}); check('switching setups changes the drawn picture',sig!==await p.evaluate(()=>document.getElementById('mock').innerHTML) && await badge(p)==='Home checks'); await p.selectOption('#setupSel',{label:'Business checks'}); }
  await p.selectOption('#setupSel',{label:'Home checks'});
  check('switch to "Home checks" restores every setting',await liveSettings(p)===B);
  check('switch to "Home checks" restores the UI controls',await uiState(p)===uiB);
  await p.selectOption('#setupSel',{label:'Business checks'});

  // Reload.
  await p.reload(); await p.click('#adv summary');
  check('after reload: active setup and every setting restored',await liveSettings(p)===A && await uiState(p)===uiA,await uiState(p));
  check('after reload: badge shows the active setup',await badge(p)==='Business checks');
  await p.selectOption('#setupSel',{label:'Home checks'});
  check('after reload: other setup restored',await liveSettings(p)===B);
  await p.selectOption('#setupSel',{label:'Business checks'});

  // Rename + delete.
  await p.fill('#setupName','Business (laser)'); await p.click('#setupRename');
  check('rename updates the badge',await badge(p)==='Business (laser)');
  check('rename keeps settings',SETTINGS(JSON.parse(await storedSetup(p,'Business (laser)')))===A && await storedSetup(p,'Business checks')===null);
  await p.fill('#setupName','Throwaway'); await p.click('#setupSaveNew'); await p.click('#setupDelete');
  check('delete (of the active setup) shows "No setup"',await badge(p)==='No setup' && await p.evaluate(()=>$('setupBadge').classList.contains('none')));
  check('delete removes only that setup',await storedSetup(p,'Throwaway')===null && !!await storedSetup(p,'Home checks'));
  await p.selectOption('#setupSel',{label:'Business (laser)'});
  check('badge returns when a setup is picked again',await badge(p)==='Business (laser)');
  { await p.emulateMedia({media:'print'}); const printed=await p.evaluate(()=>({badge:getComputedStyle(document.getElementById('setupBadge')).display, bar:getComputedStyle(document.querySelector('.appbar')).display, panel:getComputedStyle(document.querySelector('.mockpanel')).display}));
    await p.emulateMedia({media:'screen'}); check('badge, header and picture editor are screen-only (hidden in print)',printed.bar==='none'&&printed.panel==='none'&&(printed.badge==='none'||printed.bar==='none'),JSON.stringify(printed)); }
  if(SHOTS){ await p.fill('#payee','Acme Supply Co.'); await p.fill('#amount','1234.56'); await p.fill('#memo','Invoice 1042'); }
  if(SHOTS) await p.screenshot({path:path.join(SHOTS,'restored-after-reload.png'),fullPage:true});

  // Export, then import into a fresh profile.
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cp-')), file=path.join(tmp,'check-printer-setups.json');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#setupExport')]); await dl.saveAs(file);
  const ex=JSON.parse(fs.readFileSync(file,'utf8'));
  check('export contains both setups with current settings',
    SETTINGS(ex.setups.find(x=>x.name==='Business (laser)').cfg)===A && SETTINGS(ex.setups.find(x=>x.name==='Home checks').cfg)===B);
  const q=await openPage(browser);
  check('fresh profile starts at defaults',await liveSettings(q)===defaults);
  await q.setInputFiles('#setupImportFile',file);
  await q.waitForFunction(()=>/Imported/.test($('setupFlash').textContent));
  check('fresh profile: import loads the first setup with every setting (including the picture layout)',await liveSettings(q)===A,await liveSettings(q));
  check('fresh profile: badge shows the imported active setup',await badge(q)==='Business (laser)');
  check('fresh profile: UI controls show imported positions',(await uiState(q)).replace(/"(active|badge)":"[^"]*"/g,'')===uiA.replace(/"(active|badge)":"[^"]*"/g,''));
  await q.selectOption('#setupSel',{label:'Home checks'});
  check('fresh profile: second imported setup restores every setting',await liveSettings(q)===B);
  check('fresh profile: badge follows the switch',await badge(q)==='Home checks');
  await q.selectOption('#setupSel',{label:'Business (laser)'});
  await q.reload(); await q.click('#adv summary');
  check('fresh profile: survives reload',await liveSettings(q)===A);
  if(SHOTS){ await q.fill('#payee','Acme Supply Co.'); await q.fill('#amount','1234.56'); await q.fill('#memo','Invoice 1042');
    await q.screenshot({path:path.join(SHOTS,'restored-in-fresh-profile.png'),fullPage:true});
    await q.locator('.preview-stage').screenshot({path:path.join(SHOTS,'restored-preview-fresh-profile.png')}); }

  // Setups saved before the picture editor existed (no "mock" key) load with no adjustment, and are not affected by other setups
  const o=await openPage(browser);
  const defMock=await o.evaluate(()=>JSON.stringify(cfg.mock)), defDrawn=await o.evaluate(()=>document.getElementById('mock').innerHTML);
  await o.evaluate(()=>{ const c=JSON.parse(JSON.stringify(cfg)); delete c.mock; c.fields.payee.x=2;
    localStorage.setItem('hotnotify.checkPrinter.setups.v1',JSON.stringify({activeId:null,setups:[{id:'legacy1',name:'Before pictures',cfg:c}]})); });
  await o.reload(); await o.click('#adv summary'); await o.selectOption('#setupSel',{label:'Before pictures'});
  check('older setup (no picture data) loads with the default, unadjusted picture',await o.evaluate(()=>JSON.stringify(cfg.mock))===defMock && await o.evaluate(()=>document.getElementById('mock').innerHTML)===defDrawn);
  check('older setup keeps its other settings and shows its name',await o.evaluate(()=>cfg.fields.payee.x)===2 && await badge(o)==='Before pictures');

  // Data saved by v2026.12.01.2: active setup snapshot older than the working config. The newer working settings win.
  const r=await openPage(browser);
  await r.evaluate(()=>{ const c=JSON.parse(JSON.stringify(cfg)); const stale=JSON.parse(JSON.stringify(cfg)); c.fields.payee.x=3.5; c.gx=0.25;
    localStorage.setItem('hotnotify.checkPrinter.config.v1',JSON.stringify(c));
    localStorage.setItem('hotnotify.checkPrinter.setups.v1',JSON.stringify({activeId:'old1',setups:[{id:'old1',name:'Old',cfg:stale}]})); });
  await r.reload();
  const old=JSON.parse(await r.evaluate(()=>localStorage.getItem('hotnotify.checkPrinter.setups.v1'))).setups[0].cfg;
  check('upgrade: stale active setup adopts newer working settings',old.fields.payee.x===3.5 && old.gx===0.25);

  await browser.close();
  console.log(failures?failures+' check(s) failed':'All checks passed');
  process.exit(failures?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
