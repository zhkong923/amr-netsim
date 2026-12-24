// Run against the loopback workbench. Save only the captured UI, never the trace directory.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=new URL(process.env.AMR_URL);
assert.equal(url.hostname,'127.0.0.1');
const dir='public/reference';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:2});
  p.setDefaultTimeout(8000);
  const capture=async name=>p.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});
  await p.goto(url.href);
  await p.waitForSelector('#run:enabled');
  await p.waitForFunction(()=>document.querySelector('#preset').value==='warehouse');
  await capture('workbench');
  await p.click('#cross');
  await p.waitForFunction(()=>document.querySelector('#preset').value==='crossing');
  await capture('setup');
  async function run(received){
   const [response]=await Promise.all([p.waitForResponse(r=>r.url()===url.href+'api/run'),p.click('#run')]);
   const d=await response.json();
   assert.equal(+d.summary[1].received_copies,received);
   assert.match(d.log,/delivery_mismatches=0,same_schedule=1/);
   await p.waitForSelector('#result');
   console.log(await p.innerText('#numbers'));
   return new URL(d.replay,url).href;
  }
  const replay=await run(37);
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await p.fill('#factor','0');
  await p.locator('#factor').blur();
  await p.mouse.move(5,5);
  await capture('control');
  const control=await run(41);
  await p.goto(replay);
  await p.click('#first-loss');
  assert.match(await p.locator('#signal').filter({hasText:'已选'}).innerText(),/#18.*-55/);
  await capture('loss');
  for(const [file,name] of [[replay,'blocked'],[control,'clear']]){
   await p.goto(file);
   await p.locator('#seek').evaluate(s=>{s.value=s.max;s.dispatchEvent(new Event('input'))});
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   await capture(name);
  }
 }finally{await browser.close()}
})();
