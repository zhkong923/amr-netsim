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
  for(const shot of [7,8]){
   await page.goto(preview('style.html?style=B&shot='+shot));
   const svg=page.locator('#art svg');
   assert.match(await svg.textContent(),shot===7?/0.2 m remaining/:/6.11×/);
   await page.click('#play');
   await page.waitForFunction(()=>Number(document.querySelector('#scrub').value)<900);
  }
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});
   await page.goto(preview('index.html'));
   await page.waitForFunction(()=>document.querySelector('video').duration===105.2);
   assert.equal(await page.locator('nav button').count(),24);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   await page.locator('video').evaluate(v=>{v.currentTime=23.5;return v.play()});
   await page.waitForFunction(()=>document.querySelector('video').currentTime>24.5);
   for(const [i,t] of [0,2,5,7,11,15,18,21,24.75,28.75,32.3,35.7,38.75,43.75,48.75,53.75,57.75,62.75,69.75,76.75,83.75,88.75,93.75,99.75].entries()){
    await page.locator('nav button').nth(i).click();
    await page.waitForFunction(t=>{const v=document.querySelector('video');return v.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.02},t);
   }
   await page.click('#demo');
   await page.waitForFunction(()=>document.querySelector('video').duration===81.2);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(246, 246, 242)');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#demo')).backgroundColor==='rgb(23, 74, 197)');
   await page.locator('video').evaluate(v=>v.play());
   await page.waitForFunction(()=>document.querySelector('video').currentTime>.06);
   for(const [i,t] of [.75,4.75,8.3,11.7,14.75,19.75,24.75,29.75,33.75,38.75,45.75,52.75,59.75,64.75,69.75,75.75].entries()){
    await page.locator('nav button').nth(i).click();
    await page.waitForFunction(t=>{const v=document.querySelector('video');return v.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.02},t);
   }
   await page.click('#latest');
   await page.waitForFunction(()=>document.querySelector('video').duration===24);
   console.log(width,'PASS');
  }
  for(const time of [24,26.6,29,31.8,36,68.9,74.2,79]){
   await page.goto(preview('index.html?cut=demo&t='+time));
   await page.waitForFunction(t=>{const v=document.querySelector('video');return v.duration===81.2&&!v.seeking&&Math.abs(v.currentTime-t)<.02},time);
  }
  for(const time of [63.5,72.5]){
   await page.goto(preview('index.html?cut=research&t='+time));
   await page.waitForFunction(t=>{const v=document.querySelector('video');return v.duration===74&&!v.seeking&&Math.abs(v.currentTime-t)<.02},time);
  }
  assert.deepEqual(errors,[]);
  console.log('Palette, timing and evidence PASS');
 }finally{await browser.close()}
})();
