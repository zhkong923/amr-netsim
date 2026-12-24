// Run from presentation/film using the same Chromium settings as capture.cjs.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const art=require('../preview/look/research.js');
const base=pathToFileURL(path.resolve(__dirname,'../preview')+'/');
const preview=name=>new URL(name,base).href;
// Speeding up the measured time axis must preserve a gradual label reveal.
const parts={};
const svg={querySelectorAll:()=>Object.keys(parts).map(k=>parts[k])};
for(const key of art.timing().matchAll(/data-part="([^"]+)"/g)){
 const part=key[1];
 parts[part]={dataset:{part},setAttribute(){},firstChild:{setAttribute(){}}};
}
const draw=art.bindMotion(svg,false,4);
for(const [i,row] of art.times.entries()){
 const finish=Math.max(...row);
 for(const fraction of [0,.25,.5,.75,1]){
  const ms=finish+4*(195+960*fraction);
  draw(ms,Math.min(1,ms/9000));
  const opacity=parts['ratio'+i].opacityValue;
  assert(Math.abs(opacity-(fraction**3)*(10+fraction*(6*fraction-15)))<1e-6);
 }
}
const expected=require('./src/data.json').times;
const median=a=>{const v=a.slice().sort((x,y)=>x-y);return (v[2]+v[3])/2};
art.times.forEach((row,i)=>{
 const speed=median(row.map((x,j)=>art.times[0][j]/x));
 assert(Math.abs(speed-expected[i][1])<1e-6);
 assert(Math.abs(median(row)/1000-expected[i][0])<1e-6);
});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7000);
  for(const width of [390,1366]){
   await page.setViewportSize({width,height:width===390?844:768});
   await page.goto(preview('index.html?cut=presentation'));
   await page.waitForFunction(()=>document.querySelector('video').duration===131);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   assert(await page.locator('#play').isVisible());
   if(width===390)await page.evaluate(()=>{document.querySelector('video').requestFullscreen=()=>Promise.reject()});
   await page.click('#play');
   await page.waitForFunction(()=>document.querySelector('video').currentTime>0);
   if(width===1366){
    await page.waitForFunction(()=>!!document.fullscreenElement);
    await page.evaluate(()=>document.exitFullscreen());
   }
   for(const t of [24,51.4,67.1,89,118.25]){
    await page.click('[data-time="'+t+'"]');
    await page.waitForFunction(t=>{const v=document.querySelector('video');return !v.paused&&!v.seeking&&v.currentTime>=t&&v.currentTime<t+2},t);
   }
   console.log('Homepage',width,'PASS');
  }
  for(const shot of [7,8]){
   await page.goto(preview('style.html?style=B&shot='+shot));
   const svg=page.locator('#art svg');
   assert.match(await svg.textContent(),shot===7?/0.2 m remaining/:/6.11×/);
   await page.click('#play');
   await page.waitForFunction(()=>Number(document.querySelector('#scrub').value)<900);
  }
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});
   await page.goto(preview('review.html'));
   await page.waitForFunction(()=>document.querySelector('video').duration===131);
   assert.equal(await page.locator('nav button').count(),26);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   await page.locator('video').evaluate(v=>{v.currentTime=23.5;return v.play()});
   await page.waitForFunction(()=>document.querySelector('video').currentTime>24.5);
   for(const [i,t] of [0,2,5,7,11,15,18,21,24.75,28.75,33.3,37,39.75,47,52.5,57.5,62,67.75,76.6,81.75,89.75,98.25,106.75,112.75,119.5,124.75].entries()){
    await page.locator('nav button').nth(i).click();
    await page.waitForFunction(t=>{const v=document.querySelector('video');return v.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.02},t);
   }
   await page.click('#demo');
   await page.waitForFunction(()=>document.querySelector('video').duration===107);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(246, 246, 242)');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#demo')).backgroundColor==='rgb(23, 74, 197)');
   await page.locator('video').evaluate(v=>v.play());
   await page.waitForFunction(()=>document.querySelector('video').currentTime>.06);
   for(const [i,t] of [0.75,4.75,9.3,13,15.75,23,28.5,33.5,38,43.75,52.6,57.75,65.75,74.25,82.75,88.75,95.5,100.75].entries()){
    await page.locator('nav button').nth(i).click();
    await page.waitForFunction(t=>{const v=document.querySelector('video');return v.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.02},t);
   }
   await page.click('#latest');
   await page.waitForFunction(()=>document.querySelector('video').duration===24);
   console.log(width,'PASS');
  }
  for(const time of [27.4,29,32.1,32.8,33.5,37,43.8,49.5,52.6,55,57.4,94.5,100.5,105]){
   await page.goto(preview('index.html?cut=demo&t='+time));
   await page.waitForFunction(t=>{const v=document.querySelector('video');return v.duration===107&&!v.seeking&&Math.abs(v.currentTime-t)<.02},time);
  }
  for(const time of [63.5,72.5]){
   await page.goto(preview('index.html?cut=research&t='+time));
   await page.waitForFunction(t=>{const v=document.querySelector('video');return v.duration===74&&!v.seeking&&Math.abs(v.currentTime-t)<.02},time);
  }
  assert.deepEqual(errors,[]);
  console.log('Palette, timing and evidence PASS');
 }finally{await browser.close()}
})();
