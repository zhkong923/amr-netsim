import React from 'react';
import {AbsoluteFill,Composition,Sequence,registerRoot,useCurrentFrame,useVideoConfig} from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import data from './data.json';

const paper='#f6f6f3',ink='#171f2b',blue='#174ac5',red='#d63c20',fade='#586574',rule='#cbd2da';
const cut=x=>Math.min(1,Math.max(0,x));
function ease(t,start,d=.65){const x=cut((t-start)/d);return x*x*x*(10+x*(6*x-15))}
const each=(n,fn)=>Array.from({length:n},(_,i)=><React.Fragment key={i}>{fn(i)}</React.Fragment>);
const txt=(x,y,s,v,color=ink,anchor='start',mono=false)=><text x={x} y={y} fontSize={s} fontWeight={mono?500:560} letterSpacing={mono?0:-s*.035} fill={color} textAnchor={anchor} fontFamily={mono?'IBM Plex Mono':'Inter Variable'}>{v}</text>;
const line=(x,y,X,Y,c=rule,w=1,dash='')=><line x1={x} y1={y} x2={X} y2={Y} stroke={c} strokeWidth={w} strokeDasharray={dash}/>;
const rise=(k,children)=><g transform={`translate(0 ${10*(1-k)})`} opacity={k}>{children}</g>;
function radio(x,y,id,moving=false){
 return <g transform={`translate(${x} ${y})`}>
  <rect x="-26" y="-22" width="52" height="47" rx="8" fill={ink}/>
  <rect x="-24" y="-21" width="48" height="42" rx="7" fill={moving?red:'#dbe3ec'}/>
  {line(-10,-17,10,-17,ink,3)}{txt(0,8,17,id,moving?paper:ink,'middle',true)}
 </g>
}
function shelf(x,y){
 return <g transform={`translate(${x} ${y})`}>{each(4,i=><g transform={`translate(${i*39} 0)`}>
 <rect width="37" height="74" fill="#d3dce4" stroke={fade}/>
 {line(1,1,36,73,'#9aaabd')}{line(1,73,36,1,'#9aaabd')}</g>)}</g>
}
function PHY(t){
 const far=ease(t,1.6,1.55),ob=ease(t,4.1,1.4);
 const rx=450+320*far;
 return <>
 {line(130,268,rx,268,blue,3)}{radio(130,268,'00')}{radio(rx,268,'01')}
 <g opacity={ob}>{shelf(375,231)}</g>
 {line(130,335,rx,335,fade)}{each(2,i=>line(i?rx:130,328,i?rx:130,342,fade))}
 {txt((rx+130)/2,366,19,(5+5*far).toFixed(1)+' m',fade,'middle',true)}
 {rise(1-far,txt(450,194,34,'−33.98 dBm',blue,'middle'))}
 {rise(far*(1-ob),txt(770,194,34,'−40 dBm',blue,'middle'))}
 {rise(ob,<>{txt(770,194,34,'−60 dBm',red,'middle')}{txt(450,205,19,'20 dB shelf loss',red,'middle')}</>)}
 {txt(480,444,22,'Distance loss + configured obstruction loss',ink,'middle')}
 </>;
}
function MAC(t){
 const overlap=ease(t,2,1.6);
 return <>
 {each(2,i=><g>
 {radio(114,181+134*i,i?'02':'00')}{line(144,181+i*134,286,248,blue,2)}
 {txt(394,188+134*i,18,i?'02':'00',fade,'end',true)}
 <rect x={414+(i?245-127*overlap:0)} y={162+i*134} rx="4" width={208*ease(t,.3+i*.4)} height="38" fill={i?red:blue}/>
 </g>)}
 {radio(313,248,'01')}
 {rise(overlap,<><rect x="532" y="150" width="90" height="210" fill={red} opacity=".11"/>
 {txt(577,255,18,'Overlap',red,'middle')}{txt(480,412,24,'Hidden senders can reduce SINR at the receiver.',ink,'middle')}</>)}
 {rise(ease(t,4.6),txt(480,450,19,'Reliable unicast uses ACKs and bounded retries.',blue,'middle'))}
 </>;
}
function Cert(t){
 const k=cut((t-2)/5),y=360-40*k,expired=ease(t,7,.4);
 return <>
 {shelf(171,105)}{txt(343,149,19,'Static group stays clear',blue)}
 {line(117,200,510,200,blue,3)}{radio(97,200,'TX')}{radio(530,200,'RX')}
 <circle cx="320" cy={y} r="80" fill="none" stroke={red} strokeDasharray="5 4"/>
 {radio(320,y,'02',true)}
 {line(320,200,320,y-80,red,3)}{line(312,y-80,328,y-80,red,2)}
 {txt(298,230,18,(.4-.2*k).toFixed(2)+' m',red,'end',true)}
 {txt(420,y,19,'2 m/s',ink,'start',true)}
 {txt(621,163,18,'Mobile certificate',blue)}
 {txt(621,220,32,'½ × 0.4 m ÷ 2 m/s')}
 {txt(620,284,48,'≈ 100 ms',blue)}
 {rise(expired,txt(621,338,20,'Expired. Check again.',red))}
 {line(81,458,880,458)}{line(81,458,81+799*k,458,blue,4)}
 {txt(880,439,18,Math.round(100*k)+' ms',ink,'end',true)}
 </>;
}
function Witness(t){
 const leave=ease(t,4.2,2.4),enter=ease(t,3.2,2.2);
 const step=(a,b)=>ease(t,a)*(1-ease(t,b));
 return <>
 {line(110,258,850,258,blue,3)}{radio(90,258,'TX')}{radio(870,258,'RX')}
 {radio(337,258-103*leave,'02',true)}{radio(613,361-103*enter,'03',true)}
 {each(2,i=><circle cx={i?613:337} cy="258" r={40} fill="none" stroke={red} strokeWidth="2" opacity={i?ease(t,7.7):1-ease(t,6.2)}/>)}
 {rise(step(0,3.55),txt(480,430,23,'02 still intersects. Renew the blocked certificate.',ink,'middle'))}
 {rise(step(3.9,7),txt(480,430,23,'02 moved away. Is the path clear?',ink,'middle'))}
 {rise(ease(t,7.45),txt(480,430,23,'Search the BVH again. 03 is now blocking the link.',blue,'middle'))}
 </>;
}
function Equality(t){
 return <>
 {each(2,i=><g>
 {txt(64,169+i*98,21,i?'Certificates + witness':'BVH baseline')}
 {each(41,j=><rect x={65+j*20.3} y={185+i*98} width="15" height="34" opacity={ease(t,.4+j*.069,.38)} fill={data.events[j][2]?blue:red}/>)}
 </g>)}
 {rise(ease(t,3.4),txt(480,395,28,'37 of 41 delivered · 0 differences · Same schedule',ink,'middle'))}
 {rise(ease(t,4.4),txt(480,444,20,'200 robots: matching counts and fingerprints in all 18 groups',blue,'middle'))}
 </>;
}
function Timing(t){
 const elapsed=Math.max(0,t-.85);
 return <>
 {each(10,i=><g>{line(70+i*68,132,70+i*68,439)}{txt(70+i*68,465,15,i+' s',fade,'middle',true)}</g>)}
 {each(3,i=>{
 const [seconds,ratio]=data.times[i],c=[ink,blue,red][i],y=168+102*i;
 return <g>
 <rect x="60" y={y-33} width="650" height="40" fill={paper}/>
 {txt(70,y,22,['BVH baseline','Independent certificates + witness','Full optimization bundle'][i])}
 {line(70,y+28,70+68*Math.min(elapsed,seconds),y+28,c,13)}
 {rise(ease(elapsed,seconds,.48),txt(670,y,19,seconds.toFixed(3)+' s',ink,'end',true))}
 {rise(ease(elapsed,seconds+.15),txt(895,y+32,39,ratio.toFixed(2)+'×',c,'end'))}
 </g>;
 })}
 {txt(894,122,16,'Paired speedup',fade,'end')}
 </>;
}
function Results(t,external){
 const rows=external?['Final delivery','Within 5 ms']:['Binary · reliable unicast','Cumulative · broadcast','Cumulative · reliable unicast'];
 return <>
 {external?<>{txt(625,157,20,'AMRNetSim',blue,'end')}{txt(882,157,20,'ns-3.41',ink,'end')}</>:
 <>{txt(628,141,17,'Completed',fade,'end')}{txt(885,141,17,'Core median',fade,'end')}</>}
 {rows.map((v,i)=>{
 const y=(external?225:196)+i*72;
 return <g key={v}>{rise(ease(t,.35+i*.85),<>
 {line(75,y+24,884,y+24)}{txt(75,y,22,v)}
 {txt(625,y,28,external?(data.paired[i][0]*100).toFixed(2)+'%':data.completion[i],!external&&i===2?red:blue,'end',true)}
 {txt(882,y,28,external?(data.paired[i][1]*100).toFixed(2)+'%':['16.050 s','11.465 s','Timeout'][i],ink,'end',true)}
 </>)}</g>;
 })}
 {rise(ease(t,3.6),txt(480,411,21,external?'360 isolated decisions agreed. Contention exposed a timing gap.':'Binary unicast within 300 ms: 82.83% of local demands',ink,'middle'))}
 {rise(ease(t,5),txt(480,451,19,external?'Behavioral comparison only · Simplified MAC · No field RF calibration':'5 s simulated · 30 s process limit · 256 MiB RSS budget',blue,'middle'))}
 </>;
}
const scenes=[
 [8,'Distance and static obstruction','Propagation controls   /   Log-distance exponent 2   /   Synthetic loss',PHY],
 [9,'Two senders, one receiver','Illustration   /   Carrier sensing and backoff cannot prevent every overlap',MAC],
 [10,'Independent obstruction certificates','Fixed endpoints   /   Ignore numerical margin   /   Reuse only before expiry',Cert],
 [11,'Revalidate the last blocking object','Binary loss   /   At expiry, test the old witness at its current position',Witness],
 [7,'Do the same packets arrive?','Crossing   /   One archived sequence shown twice after direct comparison',Equality],
 [12,'200 robots · Reliable local unicast','i7-13650HX   /   Binary loss   /   5 s simulated   /   Six matched pairs   /   Medians',Timing],
 [8,'500 robots · Independent CI runs','Full optimization   /   Different CI hosts   /   Three cumulative unicast timeouts',t=>Results(t,false)],
 [9,'Hidden terminals · Synchronous unicast','DCF-inspired mode vs ns-3.41   /   Seven attempts max   /   Ten-seed means',t=>Results(t,true)]
];
function Scene({item:[length,title,source,draw]}){
 const t=useCurrentFrame()/useVideoConfig().fps;
 return <svg viewBox="0 0 960 540" style={{width:'100%',height:'100%',opacity:ease(t,0,.42)*(1-ease(t,length-.36,.36))}}>
 {txt(62,75,37,title)}{draw(t)}{txt(480,507,15,source,fade,'middle')}
 </svg>;
}
function Research(){
 const {fps}=useVideoConfig();
 return <AbsoluteFill style={{background:paper}}>{scenes.map((item,i)=>
 <Sequence key={item[1]} name={item[1]} from={fps*scenes.slice(0,i).reduce((n,v)=>n+v[0],0)} durationInFrames={item[0]*fps}><Scene item={item}/></Sequence>)}</AbsoluteFill>;
}
registerRoot(()=><Composition id="Research" component={Research} width={1920} height={1080} fps={60} durationInFrames={74*60}/>);
