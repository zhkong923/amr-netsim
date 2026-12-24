import React from 'react';
import {AbsoluteFill, Composition, Freeze, OffthreadVideo, Sequence, registerRoot, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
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
// The drawing and the first moving image share the same source frame.
function Footage(){
 const f=useCurrentFrame(),{fps}=useVideoConfig(),t=f/fps;
 const exposure=ease(t,.35,1.85),zoom=1+.09*(1-ease(t,0,2.45));
 const plate=<OffthreadVideo muted src={staticFile('reference/approach.mp4')} style={screen}/>;
 return <AbsoluteFill style={{transform:`scale(${zoom})`,transformOrigin:'45% 52%'}}>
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
 <g opacity={grid*(.52-.31*plan)} stroke="#bcc6cf" strokeWidth=".65">
 {each(21,i=><polyline fill="none" points={[project(i-10,0,-8),project(i-10,0,2)].join(' ')}/>)}
 {each(11,i=><polyline fill="none" points={[project(-10,0,i-8),project(10,0,i-8)].join(' ')}/>)}
 </g>
 <g opacity={ease(t,8.85,10.5)*(1-ease(t,10.45,11.5))}>
 {each(12,i=>box(i*.5-2.75,-5.5,.49,1,0,.82,'#d8dfe4','#8b9fb1','#a3b1bb'))}
 {each(12,i=>box(i*.5-2.75,-5.5,.408,.83,.82,.84,'#e9edf0','#afb9c2','#b8c3ce'))}
 </g>
 <defs><linearGradient id="paper" x2="0" y2="1"><stop stopColor={paper}/><stop offset=".74" stopColor={paper}/><stop offset="1" stopColor={paper} stopOpacity="0"/></linearGradient></defs>
 <rect width="960" height="255" fill="url(#paper)" opacity={ease(t,10.21,11.43)}/>
 <g opacity={ease(t,7.85,9.6)}>{robot(-5,-2,0)}</g>
 {robot(mix(1.59,5,lift),mix(-5.55,-2,lift),1)}
 {robot(0,mover-2,2)}
 </g>;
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
 return <AbsoluteFill style={{background:'#090f1b',fontFamily:'Inter Variable'}}>
  <Sequence name="Live approach" durationInFrames={6.7*fps}><Footage/></Sequence>
  <Sequence name="Projection and crossing" durationInFrames={21*fps}><Model/></Sequence>
  <Title/>
 </AbsoluteFill>;
}
registerRoot(()=> <Composition id="Architectural" component={Architectural} width={1920} height={1080} fps={60} durationInFrames={1440}/>);
