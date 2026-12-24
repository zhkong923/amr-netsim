// Run against delivery/presentation-workbench at 9e470380, on loopback only.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=new URL(process.env.AMR_URL);
assert.equal(url.hostname,'127.0.0.1');
const out=process.env.SHOTS||'public/reference/workbench';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:950},deviceScaleFactor:2});
  const p=await context.newPage(),errors=[];
  context.on('weberror',e=>errors.push(e.error().message));
  context.setDefaultTimeout(10000);
  const settle=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  async function shot(page,name,height){
   await settle(page);
   await page.screenshot({path:out+'/'+name+'.png',clip:{x:0,y:0,width:1440,height},fullPage:true,animations:'disabled'});
  }
  await p.goto(new URL('?preset=warehouse',url).href);
  await p.waitForSelector('#run:enabled');
  assert.equal(await p.inputValue('#preset'),'warehouse');
  assert.equal(await p.inputValue('#factor'),'20');
  await p.focus('#preset');
  await shot(p,'setup',810);
  // Keep the real pending state visible for one capture, then return the
  // unchanged response. Shot durations are editorial, never a speed test.
  await p.route('**/api/run',async route=>{
   const response=await route.fetch();
   assert.match(await p.innerText('#run-state'),/运行中/);
   await shot(p,'running',810);
   await route.fulfill({response});
  });
  const [res]=await Promise.all([p.waitForResponse(r=>r.url()===url.href+'api/run'),p.click('#run')]);
  const run=await res.json();
  assert.match(run.log,/delivery_mismatches=0,same_schedule=1/);
  await p.waitForSelector('#present');
  assert.match(await p.innerText('#numbers'),/4390.*7920.*55.43%/);
  await p.waitForTimeout(850);
  await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await shot(p,'results',1280);
  const [r]=await Promise.all([p.waitForEvent('popup'),p.click('#present')]);
  await r.waitForSelector('.presentation #map-iso.active');
  await r.waitForFunction(()=>document.querySelector('#packet-focus').textContent.includes('#371 '));
  assert.equal(await r.inputValue('#link-scope'),'packet');
  assert.match(await r.innerText('#signal'),/10 成功.*1 失败/);
  const packet=await r.evaluate(()=>E.filter(e=>e[3]===371));
  assert.equal(packet.length,11);
  const end=packet[0][0];
  assert(packet.every(e=>e[0]===end && e[1]===packet[0][1] && e[4]===11));
  await shot(r,'broadcast',1150);
  for(const [name,rx,code,power] of [['received',4,0,-62.58],['weak',0,1,-81.55]]){
   const event=packet.find(e=>e[5]===rx);
   assert.equal(event[6],code);
   assert.equal(+event[7].toFixed(2),power);
   // Use the replay's native event selection, including its own map highlight.
   await r.evaluate(id=>locate(E.findIndex(e=>e[3]===371&&e[5]===id)),rx);
   await shot(r,name,1150);
   console.log(name,await r.innerText('#signal'),await r.innerText('#status'),event);
  }
  await r.locator('#seek').press('End');
  await r.waitForFunction(()=>document.querySelector('#pdr').textContent==='55.43%');
  await shot(r,'end',1150);
  // Step the real scrubber on a fixed clock. Hide dense link history during
  // motion, then dissolve to the exact transmission chosen by presentationStart.
  await r.uncheck('#links');
  for(let i=0;i<=45;i++){
   await r.evaluate(ns=>{
    const slider=document.querySelector('#seek');
    slider.value=ns/1e6; slider.dispatchEvent(new Event('input'));
   },end-(45-i)*40000000);
   await settle(r);
   assert.equal(await r.evaluate(()=>now),end-(45-i)*40000000);
   await r.screenshot({path:out+'/move'+i+'.jpg',type:'jpeg',quality:96,fullPage:true,clip:{x:0,y:0,width:1440,height:1150}});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',browser.version());
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
