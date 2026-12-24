// Close-up, fixed radios. One metre spans 210 px. The robot moves at the bound.
function certificate(t){
 const y=368-84*t, clear=84*(1-t);
 const ring=(x,y,r,c,dash='')=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="${c}" fill="none" stroke-dasharray="${dash}"/>`;
 const plan=repeat(2,k=>group(k?684:-44,-18,1,repeat(4,i=>group(80*i,0,1,
   rect(0,0,78,96,wall)+rect(6,8,66,79,bg)+
   line('M6 8L72 87M72 8L6 87M0 92H78',wall,1.6)+rect(2,90,5,5,ink)))));
 const radio=(x,label)=>group(x,200,1,
   ring(0,0,37,wall)+ring(0,0,30,wall)+dot(0,0,19,link)+dot(0,0,6,bg)+
   text(0,-54,16,label,'num','middle'));
 const bot=group(480,y,1,
   dot(0,0,84,bg)+ring(0,0,84,hot,'4 4')+
   rect(-65,-33,130,66,ink,8)+rect(-58,-58,116,116,ink,22)+
   rect(-55,-55,110,110,hot,19)+rect(-31,-56,62,12,ink,5)+
   rect(-18,-53,36,3,bg,1)+repeat(2,i=>dot(i?36:-36,38,3,ink))+
   rect(-34,36,68,4,ink,2)+text(0,12,37,'02','num','middle'));
 const reached=t>=1;
 return plan+text(480,51,23,'Motion certificate','','middle')+
  line('M480 200V461',wall)+line('M140 200H820',link,3)+radio(140,'TX')+radio(820,'RX')+
  ring(480,368,84,wall,'5 5')+line('M378 284H481M378 200H481',ink)+
  line('M384 200V284M379 207L384 200L389 207M379 277L384 284L389 277',ink,1.4)+
  text(368,225,14,'Initial gap','num','end')+text(368,250,19,'0.4 m','num','end')+
  rect(462,200,36,clear,hot)+
  repeat(10,i=>rect(462,200+i*8.4,36,1,bg))+bot+
  line(`M561 ${y}H620L644 ${y-24}H678`,ink)+dot(561,y,3,ink)+
  text(690,y-20,20,'2 m/s','num')+
  (reached?dot(480,200,7,hot):'')+
  text(480,160,24,reached?'Recheck the link':'Clear until 100 ms',reached?'accent':'signal','middle')+
  line('M62 484H898',wall,2)+line(`M62 484h${836*t}`,link,3)+
  repeat(51,i=>rect(62+i*16.72,484,1,i%5?5:10,ink))+
  dot(62+t*836,484,6,link)+text(62,518,15,'0 ms','num')+
  text(480,518,16,'0.4 m ÷ 2 m/s = 100 ms','num','middle')+text(898,518,15,'100 ms','num','end');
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
function timing(t){
 const end=t*9000, x=ms=>66+ms*.073;
 const row=(runs,i)=>{
  const color=[ink,link,hot][i], cls=['','signal','accent'][i];
  const speed=median6(runs.map((n,k)=>times[0][k]/n));
  const done=end>=Math.max(...runs);
  return group(0,141+i*124,1,
   text(66,0,22,['BVH baseline','Certificates + witness','Full combination'][i])+
   text(712,0,18,done?(median6(runs)/1000).toFixed(3)+' s':'','num','end')+
   repeat(6,k=>{
    const y=k*8+20, stop=x(Math.min(end,runs[k]));
    return line(`M66 ${y}H${stop}`,color,2.4)+
     (end>=runs[k]?dot(stop,y,3.3,color):'');
   })+
   (done?text(899,54,42,speed.toFixed(2)+'×',cls,'end'):''));
 };
 const cursor=x(end);
 return text(64,50,25,'200 robots  ·  Reliable unicast')+
  text(712,50,18,(end/1000).toFixed(2)+' s','num signal','end')+text(899,50,16,'Paired speedup','num','end')+
  repeat(10,i=>line(`M${x(i*1000)} 151v60m0 64v60m0 64v60`,wall))+
  times.map(row).join('')+
  (t<1?line(`M${cursor} 151v60m0 64v60m0 64v60`,link,1.6)+path(`M${cursor-5} 461h10l-5 7Z`,link):'')+
  line('M66 467H723',ink)+repeat(10,i=>text(x(i*1000),490,15,i+'s','num','middle'))+
  text(66,520,15,'Core time   /   6 runs per method   /   Medians','num')+
  text(899,520,15,'5 s simulated','num','end');
}
