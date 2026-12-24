import React from 'react';
import {AbsoluteFill, Composition, Freeze, OffthreadVideo, Sequence, interpolate, registerRoot, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import data from './data.json';

const paper='#f6f6f3',ink='#171f2b',blue='#164dcc',red='#d63721',mono='IBM Plex Mono';
const mix=(a,b,k)=>a+(b-a)*k;
const cut=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
function ease(v,a,b){
 const x=cut(v,a,b);
 return x*x*x*(10+x*(6*x-15));
}
const each=(n,fn)=>Array.from({length:n},(_,i)=><React.Fragment key={i}>{fn(i)}</React.Fragment>);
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
function Hook(){
 const t=useSeconds(),a=ease(t,0,.75),b=ease(t,.72,1.55),p=ease(t,.45,1.68);
 return <Sheet opacity={1-ease(t,1.78,3)}>
 <g opacity={a}><Waves x={198} y={270} t={t} color="#a7ceff"/></g>
 <g opacity={b}><Waves x={762} y={270} t={t} color="#a7ceff"/></g>
 <path d={`M207 270h${546*p}`} stroke="#b0d4ff" opacity={a}/>
 <circle cx={207+546*p} cy={270} r={3.5} fill="white" opacity={a*(1-b)}/>
 </Sheet>;
}
function Footage(){
 const f=useCurrentFrame(),{fps}=useVideoConfig();
 return <AbsoluteFill style={{opacity:ease(f/fps,0,1.13),filter:'saturate(.67) brightness(1.06) contrast(1.08)'}}>
 <Freeze frame={200} active={f>=200}>
 <OffthreadVideo muted src={staticFile('reference/approach.mp4')} style={screen}/>
 </Freeze></AbsoluteFill>;
}

// Perspective projection in camera-relative metres. The first pose is aligned
// to the foreground vehicle and horizon on source frame 200. Beyond that pose
// the illustrated factory resolves into the separate crossing scenario.
function World({t,sim}){
 const lift=ease(t,6.25,10.94),plan=ease(t,8.5,11.2);
 const yaw=.46*(1-lift),pitch=lift*Math.PI/2;
 const c=Math.cos(yaw),s=Math.sin(yaw),up=Math.sin(pitch),forward=Math.cos(pitch);
 const pixels=mix(148,72,lift),distance=mix(7,23,lift);
 function project(x,h,z){
  z+=2*lift;
  const depth=x*s+z*c;
  const k=pixels*distance/(distance-depth*forward-h*up);
  return [mix(337,480,lift)+(x*c-z*s)*k,
   mix(217,270,lift)+(depth*up+(1.01*forward-h*forward))*k];
 }
 function box(x,z,w,d,h0,h1,top,front,side,stroke='#23364b36'){
  const face=height=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>project(x+i*w/2,height,z+j*d/2));
  const lo=face(h0),hi=face(h1);
  const polygon=(v,color)=><polygon points={v.join(' ')} fill={color} stroke={stroke} strokeWidth=".55" strokeLinejoin="round"/>;
  const right=distance*s*forward>x+w/2;
  const left=distance*s*forward<x-w/2;
  return <g>
   {right&&polygon([lo[1],lo[2],hi[2],hi[1]],side)}
   {left&&polygon([lo[0],lo[3],hi[3],hi[0]],side)}
   {distance*c*forward-2*lift>z+d/2&&polygon([lo[2],lo[3],hi[3],hi[2]],front)}
   {polygon(hi,top)}
  </g>;
 }
 function robot(x,z,id){
  const main=id===2, w=mix(.89,.73,lift),d=mix(.76,.64,lift);
  const color=main?'#e54522':'#c3cdd6';
  const [cx,cy]=project(x,0,z);
  return <g>
   <ellipse cx={cx} cy={cy+2} rx={mix(main?88:46,35,lift)} ry={mix(9,26,lift)} fill="url(#shadow)"/>
   {box(x,z,w*.92,d*.95,0,.09,ink,ink,ink)}
   {box(x,z,w,d,.07,.22,'#838f9c','#9aa7b1','#627486')}
   {box(x,z,w,d,.22,.97,'#fff','#e7edf1','#abbccc')}
   {box(x,z,w*.96,d*.95,.97,1,'#f5f7fa','#d2dce7','#93a3b5')}
   {box(x,z,w*.88,d*.83,1,1.025,color,'#dce5ec','#8f9eaf')}
   {box(x,z-d*.32,.31,.048,1.025,1.048,ink,ink,ink)}
   <g opacity={1-plan}>
    {box(x-.29,z+d/2,.19,.014,.88,.963,blue,blue,blue)}
    {box(x-.39,z+d/2,.03,.02,.08,.32,red,red,red)}
    {box(x,z+d/2,.15,.02,.12,.175,'#738596','#738596','#738596')}
    {box(x,z,.03,.03,1.025,1.11,red,ink,ink)}
   </g>
   <text x={cx} y={project(x,1.03,z)[1]+6} fill={main?'white':ink} fontFamily={mono} fontSize="17" textAnchor="middle" opacity={plan}>0{id}</text>
  </g>;
 }
 const mover=2-4*cut(sim,1,3);
 const grid=lift>.3?ease(lift,.3,.9):0;
 return <g>
 <defs>
 <radialGradient id="shadow"><stop stopColor="#0a1726" stopOpacity=".55"/><stop offset="1" stopColor="#182432" stopOpacity="0"/></radialGradient>
 <linearGradient id="floor" x2="0" y2="1"><stop stopColor="#becad4"/><stop offset="1" stopColor="#f5f6f5"/></linearGradient>
 </defs>
 <rect width="960" height="540" fill="url(#floor)"/>
 <g opacity={1-ease(t,6.4,8.55)} transform={`translate(0 ${-700*lift})`}>
 <path d="M0 0H960V143L0 221Z" fill="#647686"/>
 {each(15,i=><path d={`M${225+i*154} 0L${-93+i*15} 208`} stroke="#f9fcff" strokeWidth="3"/>)}
 {each(8,i=><path d={`M0 ${121+i*12}L960 ${-108+i*37}`} stroke="#d6e2ee" strokeWidth="2"/>)}
 <path d="M0 86L716 163V181L0 121Z" fill="#506478"/>
 <path d="M648 176L687 178V274H648Z" fill="#94a4b3"/>
 {each(8,i=><g transform={`translate(${i*110-60} 218)`}>
 <rect width="106" height="58" fill="#9eafbf"/><rect x="3" y="13" width="100" height="43" fill="#435465"/>
 <path d="M4 24H103M4 40H103" stroke="#c5d1dc" strokeWidth="3"/>
 <rect x="74" y="4" width="26" height="6" fill={blue}/>
 </g>)}
 </g>
 <rect width="960" height="540" fill={paper} opacity={grid}/>
 <g opacity={grid*.52} stroke="#bcc6cf" strokeWidth=".65">
 {each(21,i=><polyline fill="none" points={[project(i-10,0,-8),project(i-10,0,2)].join(' ')}/>)}
 {each(11,i=><polyline fill="none" points={[project(-10,0,i-8),project(10,0,i-8)].join(' ')}/>)}
 </g>
 <g opacity={ease(t,8.85,10.5)}>
 {each(12,i=>box(i*.5-2.75,-5.5,.49,1,0,.82,'#d8dfe4','#8b9fb1','#a3b1bb'))}
 {each(12,i=>box(i*.5-2.75,-5.5,.408,.83,.82,.84,'#e9edf0','#afb9c2','#b8c3ce'))}
 </g>
 <g opacity={ease(t,7.85,9.6)}>{robot(-5,-2,0)}</g>
 {robot(mix(1.59,5,lift),mix(-5.55,-2,lift),1)}
 {robot(0,mover-2,2)}
 </g>;
}
function Link({t,sim}){
 const n=Math.max(0,data.events.filter(e=>e[0]<=sim+1e-8).length-1);
 const blocked=ease(t,14.3,14.72)-ease(t,17.15,17.6);
 const arrive=ease(t,10.38,11.52), draw=ease(t,10.75,11.94);
 const transmit=(t*1.04)%1;
 const readout=ease(t,11.52,12.3);
 const r=1-ease(t,19.05,19.93);
 const signal=(lost,power)=>{
  const color=lost?red:blue;
  const k=lost?blocked:1-blocked;
  return <g opacity={k} fill={color}>
   <g transform={`translate(0 ${(1-k)*(lost?8:-8)})`}>
    <text x="591" y="163" fontSize="17" fontWeight="600">{lost?'Below threshold':'Received'}</text>
    <text x="588" y="219" fontSize="58" fontWeight="610" letterSpacing="-3">{String(power).replace('-','−')}</text>
   </g>
   <g opacity=".88">{each(21,i=><rect x={592+8*i} y={232} width="5" height="9" fill={i<=power+60?color:'#cbd1d6'}/>)}</g>
  </g>;
 };
 return <g opacity={arrive*r}>
 <g opacity={1-ease(t,11.8,13.2)} fontSize="23" fontWeight="540" fill={ink}>
  <text x="54" y="115">A robot can also</text><text x="54" y="143">block a signal.</text>
 </g>
 <g fontFamily={mono} fill={ink} fontSize="15">
 <text x="55" y="55">SIMULATION</text><text x="905" y="55" textAnchor="end">CROSSING</text>
 <text x="120" y="330" textAnchor="middle">TX</text><text x="840" y="330" textAnchor="middle">RX</text>
 <text x="55" y="481">PACKET {String(n).padStart(2,'0')}</text>
 <text x="905" y="481" textAnchor="end">{data.events[n][0].toFixed(3)} s</text>
 </g>
 <path d={`M150 270h${660*draw}`} stroke={blue} strokeWidth="2.5" opacity={1-blocked}/>
 <path d="M150 270H456" stroke={blue} strokeWidth="2.5" opacity={blocked}/>
 <path d="M504 270H810" stroke={red} strokeDasharray="7 6" strokeWidth="2.5" opacity={blocked}/>
 <circle cx={150+660*transmit} cy={270} r="4.5" fill={blue} opacity={Math.sin(Math.PI*transmit)*draw*(1-blocked)}/>
 <g opacity={readout} transform={`translate(0 ${(1-readout)*10})`}>
 <path d="M840 237V199L816 175H780" stroke={ink} fill="none"/><circle cx="840" cy="237" r="3" fill={ink}/>
 {signal(false,data.events[17][1])}{signal(true,data.events[18][1])}
 <text x="706" y="216" fontSize="20" fontFamily={mono} fill={ink}>dBm</text>
 <path d="M674 227V246" stroke={ink} strokeWidth="2"/>
 <text x="674" y="261" fontSize="12" fontFamily={mono} fill={ink} textAnchor="middle">−50 limit</text>
 </g>
 <g opacity={readout}>
 {each(26,i=>{
  const e=data.events[i];
  // Packet 18 has an editorial hold. Fade on film time, even while simulation time is paused.
  const start=i<=18?interpolate(e[0],[0,1,data.events[18][0]],[11.6,12.3,14.3]):
    interpolate(e[0],[data.events[18][0],data.events[22][0],2.59],[15.16,17.15,18.83]);
  const lit=ease(t,start,start+(i===18||i===22?.28:.09));
  return <g><rect x={260+i*17} y="473" width="12" height="4" fill="#d7dcdf"/>
   <rect x={260+i*17} y={477-13*lit} width="12" height={13*lit} opacity={lit} fill={e[2]?blue:red}/></g>;
 })}
 </g>
 </g>;
}
function Model(){
 const t=useSeconds();
 const sim=interpolate(t,[11.6,12.3,14.3,15.16,17.15,18.83],[0,1,data.events[18][0],data.events[18][0],data.events[22][0],2.59],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
 const reveal=ease(t,5.04,6.64);
 const z=1+.018*ease(t,5.64,6.55)*(1-ease(t,6.55,9.1));
 return <Sheet>
 <g transform={`translate(337 284) scale(${z}) translate(-337 -284)`}>
 <g opacity={reveal}><World t={t} sim={sim}/></g>
 <g opacity={1-ease(t,5.65,6.75)} fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="1" strokeDashoffset={1-ease(t,4.96,5.99)}>
 <path pathLength="1" d="M255 362V220L376 217L422 220V362L375 371Z M376 217L375 371M255 324L375 346L422 340"/>
 <path pathLength="1" d="M668 308V229H708L751 232V307L710 312Z M708 229L710 312"/>
 <path pathLength="1" d="M0 86L716 163V181L0 121Z"/>
 </g>
 </g>
 <Link t={t} sim={sim}/>
 </Sheet>;
}
function Title(){
 const t=useSeconds(),p=ease(t,19.12,20.48),q=ease(t,20.22,21.42);
 const y=mix(270,321,ease(t,19.54,20.84));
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
 <text x="480" y="498" opacity={ease(t,21,22)*.82} fontFamily={mono} fontSize="12" fill={ink} textAnchor="middle">Warehouse footage by Usman AbdulrasheedGambo / Pexels</text>
 </Sheet>;
}
function Architectural(){
 const {fps}=useVideoConfig();
 return <AbsoluteFill style={{background:'#090f1b',fontFamily:'Inter Variable'}}>
  <Sequence name="Live approach" from={1.7*fps} durationInFrames={5*fps}><Footage/></Sequence>
  <Sequence name="Signal" durationInFrames={3*fps}><Hook/></Sequence>
  <Sequence name="Projection and crossing" durationInFrames={21*fps}><Model/></Sequence>
  <Title/>
 </AbsoluteFill>;
}
registerRoot(()=> <Composition id="Architectural" component={Architectural} width={1920} height={1080} fps={60} durationInFrames={1440}/>);
