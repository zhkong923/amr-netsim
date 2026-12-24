import React from 'react';
import {AbsoluteFill, Composition, Freeze, OffthreadVideo, Sequence, registerRoot, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import data from './data.json';

import {paper,ink,blue,red,mono,mix,cut,ease,each,World} from './world';
const screen={position:'absolute',inset:0,width:'100%',height:'100%'};
const Sheet=({children,...props})=><svg viewBox="0 0 960 540" style={screen} {...props}>{children}</svg>;
function useSeconds(){return useCurrentFrame()/useVideoConfig().fps}
function Waves({x,y,t,color}){
 return <g transform={`translate(${x} ${y})`} fill="none" stroke={color}>
 {each(24,i=>{
  const u=(i+t*.92)%24/24;
  return <circle r={9+u*241} opacity={Math.sin(u*Math.PI)**.8*.25*(1-u)} strokeWidth={i%4===0?1.5:.65}/>;
 })}
 <circle r="9" strokeWidth="1.4"/><circle r="4" fill={color}/>
 </g>;
}
// The drawing and the first moving image share the same source frame.
function Footage(){
 const f=useCurrentFrame(),{fps}=useVideoConfig(),seconds=f/fps;
 // Hold black for 36 frames. Resolve the drawing before the camera moves.
 const t=1.7*cut(seconds,.6,1.7);
 const exposure=ease(seconds,.92,2.24),zoom=1+.09*(1-ease(seconds,.6,2.62));
 const plate=<OffthreadVideo muted src={staticFile('reference/approach.mp4')} style={screen}/>;
 return <AbsoluteFill style={{opacity:ease(seconds,.6,1.12),transform:`scale(${zoom})`,transformOrigin:'45% 52%'}}>
  <AbsoluteFill style={{opacity:exposure,filter:'saturate(.67) brightness(1.06) contrast(1.08)'}}>
   <Sequence durationInFrames={1.7*fps} name="First pose"><Freeze frame={0}>{plate}</Freeze></Sequence>
   <Sequence from={1.7*fps} name="Approach"><Freeze frame={200} active={f>=1.7*fps+200}>{plate}</Freeze></Sequence>
  </AbsoluteFill>
  <Sheet opacity={1-ease(t,1.02,1.7)}>
   <g fill="none" strokeLinecap="round" stroke="#d5e6fb">
    {['M28 65L139 -8','M113 112L405 -8','M163 119L536 -6','M267 128L766 -4','M416 142L792 69','M554 154L793 127'].map((d,i)=>
     <path key={d} d={d} pathLength="1" strokeWidth={1.8} strokeDasharray="1" strokeDashoffset={1-ease(t,.065*i,.82+.07*i)}/>)}
    <path pathLength="1" strokeDasharray="1" strokeDashoffset={1-ease(t,.12,1.17)} d="M0 105L691 171V187L0 137" opacity=".5"/>
    <g strokeWidth="1.4" strokeDasharray="1" strokeDashoffset={1-ease(t,.32,1.32)}>
     <path pathLength="1" d="M370 337L370 310L376 308V225H494V307L491 338Z"/>
     <path pathLength="1" d="M376 308H494M430 224V213"/>
     <path pathLength="1" d="M305 314V229H373M632 302V231H703V302Z" opacity=".55"/>
    </g>
    <circle cx="430" cy="214" r="2" stroke="#ff7437" fill="#ff7437" opacity={ease(t,.65,1.05)}/>
   </g>
  </Sheet>
 </AbsoluteFill>;
}

// Ease the film clock into and out of the first failed packet. Position,
// reception and the plotted samples all refer to the very same simulation time.
function clock(t){
 const loss=data.events[18][0];
 if(t<12)return ease(t,10.95,12)*.72;
 if(t<14.5)return mix(.72,loss,ease(t,12,14.5));
 if(t<15.04)return loss;
 return mix(loss,2.59,ease(t,15.04,19.18));
}
const samples=data.events.slice(0,26).map(([time,power,ok])=>{
 let a=10,b=19.2;
 for(let i=0;i<32;i++){
  const mid=(a+b)/2;
  if(clock(mid)<time)a=mid;
  else b=mid;
 }
 return {start:b,power,ok};
});
// Complete the camera move before the first transmission. Both radios and
// the distance scale stay fixed in screen coordinates throughout the trace.
const floorOffset=t=>34*ease(t,9.15,10.94);
function Link({t}){
 const on=ease(t,10.25,11.34),off=1-ease(t,18.95,19.94);
 const loss=samples[18].start,back=samples[22].start;
 const failed=ease(t,loss,loss+.32)-ease(t,back,back+.32);
 const draw=ease(t,10.27,11.55);
 const plot=ease(t,10.62,11.52);
 const x=i=>337+18*i, y=db=>127-(db+50)*4;
 const phase=(t*1.25)%1;
 const roll=(lost,label,power)=>{
  const k=lost?failed:1-failed;
  const color=lost?red:blue;
  return <g opacity={k*k} fill={color} transform={`translate(0 ${(1-k)*(lost?13:-13)})`}>
   <text x="78" y="143" fontWeight="590" fontSize="66" letterSpacing="-4">{String(power).replace('-','−')}</text>
   <text x="84" y="180" fontSize="19" fontWeight="550">{label}</text>
  </g>;
 };
 return <g opacity={on*off}>
  <g opacity={plot} transform={`translate(0 ${15+10*(1-plot)})`}>
   <text x="83" y="72" fontSize="16" fontWeight="540" fill={ink}>Received power</text>
   {roll(false,'Received',samples[17].power)}{roll(true,'Below threshold',samples[18].power)}
   <text x="212" y="141" fill={ink} fontSize="20" fontFamily={mono}>dBm</text>
   <path d="M337 127H800" fill="none" stroke="#808997" strokeDasharray="4 5"/>
   <text x="813" y="132" fontFamily={mono} fontSize="14" fill={ink}>−50 dBm</text>
   <text x="317" y="60" textAnchor="end" fontSize="14" fontFamily={mono} fill="#505c6c">PACKET</text>
   {samples.map(({power,ok,start},i)=>{
    const v=ease(t,start,start+.19),c=ok?blue:red;
    return <g key={i}>
     <path d={`M${x(i)} 68v4`} stroke="#8794a6"/>
     {i%5===0&&<text x={x(i)} y="60" fontFamily={mono} textAnchor="middle" fontSize="13" fill="#505c6c">{i}</text>}
     <g opacity={v}>
      <path d={`M${x(i)} 127V${mix(127,y(power),v)}`} stroke={c} strokeWidth="1.5" opacity=".56"/>
      <circle cx={x(i)} cy={mix(127,y(power),v)} r={v*4.1} fill={c}/>
     </g>
    </g>;
   })}
   <g opacity={ease(t,loss,loss+.5)} fill={red}>
    <text x={x(19.5)} y="179" fontSize="15" fontWeight="560" textAnchor="middle" opacity={ease(t,samples[21].start,samples[21].start+.4)}>4 lost</text>
   </g>
  </g>
  <g transform={`translate(0 ${270+floorOffset(t)})`}>
   <path d={`M150 0h${660*draw}`} stroke={blue} strokeWidth="2.3" opacity={1-failed}/>
   <g opacity={failed}>
    <path d="M150 0H452" stroke={blue} strokeWidth="2.3"/>
    <path d="M508 0H810" stroke={red} strokeWidth="2.3" strokeDasharray="6 7" strokeDashoffset={-(t-loss)*17}/>
   </g>
   {each(2,i=>{
    const p=(phase+i*.5)%1;
    const visible=draw*Math.sin(Math.PI*p)*(1-failed*ease(p,.41,.46));
    return <g opacity={visible}><circle cx={150+660*p} r="10" fill={blue} opacity=".13"/>
     <circle cx={150+660*p} r="4" fill={blue}/></g>;
   })}
   {each(2,i=>{
    const p=ease(t,i?back:loss,(i?back:loss)+.94);
    return <circle cx={i?840:480} cy={i?0:2} r={18+57*p} stroke={i?blue:red} fill="none" opacity={Math.sin(p*Math.PI)*.75}/>;
   })}
  </g>
  <g transform={`translate(0 ${floorOffset(t)})`} fontFamily={mono} fontSize="15" textAnchor="middle" fill={ink}>
   <text x="120" y="329">TX</text><text x="840" y="329">RX</text>
  </g>
  <g opacity={ease(t,11.35,12.12)*(1-ease(t,18.5,19.25))}>
   <path d="M120 489v12m0 -6H434M526 495H840m0 -6v12" stroke="#818c9b"/>
   <text x="480" y="501" fill={ink} textAnchor="middle" fontFamily={mono} fontSize="17">10 m</text>
  </g>
 </g>;
}
function Model(){
 const t=useSeconds();
 const sim=clock(t);
 const reveal=ease(t,5.04,6.64);
 const z=1+.018*ease(t,5.64,6.55)*(1-ease(t,6.55,9.1));
 return <Sheet>
 <g transform={`translate(337 284) scale(${z}) translate(-337 -284)`}>
 <rect width="960" height="540" fill={paper} opacity={ease(t,9,10)}/>
 <g opacity={reveal} transform={`translate(0 ${floorOffset(t)})`}><World t={t} sim={sim}/></g>
 <g opacity={1-ease(t,5.65,6.75)} fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="1" strokeDashoffset={1-ease(t,4.96,5.99)}>
 <path pathLength="1" d="M255 362V220L376 217L422 220V362L375 371Z M376 217L375 371M255 324L375 346L422 340"/>
 <path pathLength="1" d="M668 308V229H708L751 232V307L710 312Z M708 229L710 312"/>
 <path pathLength="1" d="M0 86L716 163V181L0 121Z"/>
 </g>
 </g>
 <Link t={t}/>
 </Sheet>;
}
function Title(){
 const t=useSeconds(),p=ease(t,19.12,20.48),q=ease(t,20.22,21.42);
 const y=270+floorOffset(t)+17*ease(t,20,20.94),byline=ease(t,20.94,21.97);
 return <Sheet>
 <rect width="960" height="540" fill={paper} opacity={p}/>
 <path d={`M150 ${y}H810`} opacity={ease(t,18.97,19.52)} stroke={blue} strokeWidth="1.5"/>
 <g opacity={p}>
 <Waves x={152} y={y} color={blue} t={t}/><Waves x={808} y={y} color={blue} t={t}/>

 <circle cx={161+638*ease(t,19.85,22.6)} cy={y} r="4" fill={blue}/>
 </g>
 <g opacity={ease(t,19.72,20.89)} transform={`translate(0 ${18*(1-q)})`}>
 <text x="480" y="266" textAnchor="middle" fontSize="111" fontWeight="610" letterSpacing="-7" fill={ink}>AMR<tspan fill={blue}>Net</tspan>Sim</text>
 </g>
 <text x="480" y={392-9*q} opacity={q} textAnchor="middle" fontSize="22" letterSpacing="-.6" fill={ink}>Dynamic obstruction in warehouse wireless networks</text>
 <text x="480" y={456-10*byline} opacity={byline} fontWeight="540" fontSize="20" letterSpacing=".25" fill={ink} textAnchor="middle"><tspan fontWeight="420" fill="#576170">Created by </tspan>Zhenghao Kong</text>
 </Sheet>;
}
function Architectural(){
 const {fps}=useVideoConfig();
 return <AbsoluteFill style={{background:'#000',fontFamily:'Inter Variable'}}>
  <Sequence name="Live approach" durationInFrames={6.7*fps}><Footage/></Sequence>
  <Sequence name="Projection and crossing" durationInFrames={21*fps}><Model/></Sequence>
  <Title/>
 </AbsoluteFill>;
}
registerRoot(()=> <Composition id="Architectural" component={Architectural} width={1920} height={1080} fps={60} durationInFrames={1440}/>);
