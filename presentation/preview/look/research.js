const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
const path=(d,fill,stroke='none',width=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line=(d,c,w=1)=>path(d,'none',c,w);
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const text=(x,y,size,s,cls='',anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
const group=(x,y,s,content)=>`<g transform="translate(${x} ${y}) scale(${s})">${content}</g>`;
const hot='var(--hot)',link='var(--link)',ink='var(--ink)',bad='var(--bad)',bg='var(--bg)',wall='var(--wall)';

// Close-up, fixed radios. One metre spans 210 px. The robot moves at the bound.
function layer(name,content){
 return `<g data-part="${name}">${content}</g>`;
}
function vehicle(id){
 return rect(-65,-33,130,66,ink,8)+rect(-58,-58,116,116,ink,22)+
   rect(-55,-55,110,110,hot,19)+rect(-31,-56,62,12,ink,5)+
   rect(-18,-53,36,3,bg,1)+repeat(2,i=>dot(i?36:-36,38,3,ink))+
   rect(-34,36,68,4,ink,2)+text(0,12,37,id,'num','middle');
}
function certificate(){
 const y=368;
 const ring=(x,y,r,c,dash='')=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="${c}" fill="none" stroke-dasharray="${dash}"/>`;
 const plan=repeat(2,k=>group(k?684:-44,-18,1,repeat(4,i=>group(80*i,0,1,
   rect(0,0,78,96,wall)+rect(6,8,66,79,bg)+
   line('M6 8L72 87M72 8L6 87M0 92H78',wall,1.6)+rect(2,90,5,5,ink)))));
 const radio=(x,label)=>group(x,200,1,
   ring(0,0,37,wall)+ring(0,0,30,wall)+dot(0,0,19,link)+dot(0,0,6,bg)+
   text(0,-54,16,label,'num','middle'));
 const bot=group(480,y,1,dot(0,0,84,bg)+ring(0,0,84,hot,'4 4')+vehicle("02"));
 return plan+text(480,51,23,'Motion certificate','','middle')+
  line('M480 200V461',wall)+layer('beam',line('M140 200H820',link,3))+
  radio(140,'TX')+radio(820,'RX')+
  ring(480,368,84,wall,'5 5')+
  layer('gap',line('M378 284H481M378 200H481',ink)+
   line('M384 200V284M379 207L384 200L389 207M379 277L384 284L389 277',ink,1.4)+
   text(368,225,14,'Initial gap','num','end')+text(368,250,19,'0.4 m','num','end'))+
  layer('clearance',rect(462,200,36,84,hot)+repeat(10,i=>rect(462,200+i*8.4,36,1,bg)))+
  layer('vehicle',bot+layer('leader',line('M561 368H620L644 344H678',ink)+dot(561,368,3,ink))+
    layer('speed',text(690,348,20,'2 m/s','num')))+
  layer('remaining',text(518,228,17,'0.2 m remaining','num signal'))+
  layer('reuse',text(480,160,24,'Reuse while valid','signal','middle'))+
  layer('check',text(480,160,24,'Expired · recheck the mobile group','accent','middle'))+
  line('M62 484H898',wall,2)+layer('track',line('M62 484H898',link,3))+
  repeat(51,i=>rect(62+i*16.72,484,1,i%5?5:10,ink))+
  layer('marker',dot(62,484,6,link))+text(62,518,15,'0 ms','num')+
  layer('formula',text(480,518,16,'½ × 0.4 m ÷ (2 m/s) ≈ 100 ms','num','middle'))+
  text(898,518,15,'100 ms','num','end');
}

// capacity.csv, binary_200, local_ack. Rows are ordered by seed then repeat.
// Each lane ends at a measured wall_ms value. No within-run progress is inferred.
const times=[
 [8652.180150,8684.137310,8787.895179,8787.428051,8778.407747,8830.503943],
 [2799.710579,2812.893328,2859.343284,2851.016976,2827.822620,2832.741354],
 [1426.505643,1415.780449,1451.798384,1442.990932,1433.779493,1437.138682]
];
function median6(values){
 const v=[...values].sort((a,b)=>a-b);
 return (v[2]+v[3])/2;
}
function timing(){
 const row=(runs,i)=>{
  const color=[ink,link,hot][i], cls=['','signal','accent'][i];
  const speed=median6(runs.map((n,k)=>times[0][k]/n));
  return group(0,141+i*124,1,
   layer('label'+i,text(66,0,22,['BVH baseline','Certificates + witness','Full combination'][i]))+
   layer('median'+i,text(712,0,18,(median6(runs)/1000).toFixed(3)+' s','num','end'))+
   repeat(6,k=>{
    const y=k*8+20, stop=66+runs[k]*.073;
    return layer('lane'+i+k,line(`M66 ${y}H${stop}`,color,2.4))+
     layer('point'+i+k,dot(stop,y,3.3,color));
   })+layer('ratio'+i,text(899,54,42,speed.toFixed(2)+'×',cls,'end')));
 };
 return text(64,50,25,'200 robots  ·  Reliable unicast')+
  layer('clock',text(712,50,18,'0.00 s','num signal','end'))+
  text(899,50,16,'Paired speedup','num','end')+
  repeat(10,i=>line(`M${66+i*73} 151v60m0 64v60m0 64v60`,wall))+
  times.map(row).join('')+
  layer('cursor',line('M66 151v60m0 64v60m0 64v60',link,1.6)+path('M61 461h10l-5 7Z',link))+
  line('M66 467H723',ink)+repeat(10,i=>text(66+i*73,490,15,i+'s','num','middle'))+
  text(66,520,15,'Core time   /   6 runs per method   /   Medians','num')+
  text(899,520,15,'5 s simulated','num','end');
}

// Presentation time includes a lead-in and a hold. Only annotations ease.
// The physical motion and the measured runtime axis stay linear.
const motionSpecs=[
 {intro:1150,run:5000,hold:1120},
 {intro:720,run:9000,hold:1020}
];
function ease(ms,start,duration){
 const x=Math.max(0,Math.min(1,(ms-start)/duration));
 return x*x*x*(10+x*(6*x-15));
}
function bindMotion(svg,isCertificate,rate=1){
 const parts=Object.fromEntries([...svg.querySelectorAll('[data-part]')].map(g=>[g.dataset.part,g]));
 function set(name,opacity,transform=''){
  const g=parts[name];
  if(g.opacityValue!==opacity){
   g.setAttribute('opacity',opacity);
   g.opacityValue=opacity;
  }
  if(g.transformValue!==transform){
   g.setAttribute('transform',transform);
   g.transformValue=transform;
  }
 }
 function rise(name,value,dy=7){
  set(name,value,`translate(0 ${dy*(1-value)})`);
 }
 if(isCertificate)return (ms,t)=>{
  const beam=ease(ms,-1150,610), expiry=ms-5000;
  set('beam',beam,`translate(${140*(1-beam)} 0) scale(${beam} 1)`);
  rise('gap',ease(ms,-880,510));
  set('clearance',ease(ms,-800,480),`translate(0 ${100*t}) scale(1 ${1-t/2})`);
  const appear=ease(ms,-1150,460);
  set('vehicle',appear,`translate(0 ${(1-appear)*10-42*t})`);
  set('leader',ease(ms,-790,370));
  rise('speed',ease(ms,-660,430));
  rise('formula',ease(ms,-590,520));
  const away=ease(expiry,-240,330);
  set('reuse',ease(ms,-490,490)*(1-away),`translate(0 ${-8*away})`);
  rise('check',ease(expiry,0,450),10);
  rise('remaining',ease(expiry,0,450));
  set('track',1,`translate(${62*(1-t)} 0) scale(${t} 1)`);
  set('marker',beam,`translate(${836*t} 0)`);
 };
 const clock=parts.clock.firstChild;
 return (ms,t)=>{
  const elapsed=t*9000;
  const stamp=(elapsed/1000).toFixed(2)+' s';
  if(clock.textContent!==stamp)clock.textContent=stamp;
  set('clock',ease(ms,-500*rate,460*rate));
  set('cursor',ease(ms,-320*rate,320*rate)*(1-ease(ms,8900,360*rate)),`translate(${elapsed*.073} 0)`);
  times.forEach((runs,i)=>{
   rise('label'+i,ease(ms,(-720+105*i)*rate,500*rate));
   runs.forEach((stop,k)=>{
    const fraction=Math.min(1,elapsed/stop);
    set('lane'+i+k,1,`translate(${66*(1-fraction)} 0) scale(${fraction} 1)`);
    const v=ease(ms,stop,260*rate);
    set('point'+i+k,v);
    parts['point'+i+k].firstChild.setAttribute('r',3.3*v);
   });
   const finish=Math.max(...runs);
   rise('median'+i,ease(ms,finish+55*rate,rate===1?440:760*rate));
   rise('ratio'+i,ease(ms,finish+195*rate,rate===1?570:960*rate),16);
  });
 };
}

// Remotion and the palette preview use exactly the same SVG and motion clock.
if (typeof module !== 'undefined') module.exports={vehicle,certificate,timing,bindMotion,motionSpecs,times};
