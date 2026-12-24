import React from 'react';
import {Workbench} from './workbench';
import {AbsoluteFill,Composition,Sequence,OffthreadVideo,Freeze,staticFile,registerRoot,useCurrentFrame,useVideoConfig} from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';

import {useLayoutEffect,useRef} from 'react';
const art=require('../../preview/look/research.js');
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
function Witness(t){
 const leave=ease(t,2.75,1.65),enter=ease(t,2,1.65);
 const robot=(x,y,id)=><g transform={`translate(${x} ${y}) scale(.49)`} style={{'--ink':ink,'--hot':'#e34426','--bg':paper,fontFamily:'IBM Plex Mono'}} dangerouslySetInnerHTML={{__html:art.vehicle(id)}}/>;
 const step=(a,b)=>ease(t,a)*(1-ease(t,b));
 return <>
 {line(110,258,850,258,blue,3)}{radio(90,258,'TX')}{radio(870,258,'RX')}
 {robot(337,258-103*leave,'02')}{robot(613,361-103*enter,'03')}
 {each(2,i=><circle cx={i?613:337} cy="258" r={40} fill="none" stroke={red} strokeWidth="2" opacity={i?ease(t,4.45):1-ease(t,3.75)}/>)}
 {rise(step(0,1.75),txt(480,430,23,'02 still intersects. Renew the blocked certificate.',ink,'middle'))}
 {rise(step(1.87,3.85),txt(480,430,23,'02 moved away. Is the path clear?',ink,'middle'))}
 {rise(ease(t,4.12),txt(480,430,23,'Search the BVH again. 03 is now blocking the link.',blue,'middle'))}
 </>;
}
function Equality(t){
 return <>
 {each(2,i=><g>
 {txt(64,169+i*98,21,i?'Certificates + witness':'BVH baseline')}
 {each(41,j=><rect x={65+j*20.3} y={185+i*98} width="15" height="34" opacity={ease(t,.25+j*.048,.38)} fill={data.events[j][2]?blue:red}/>)}
 </g>)}
 {rise(ease(t,2.25),txt(480,395,28,'37 of 41 delivered · 0 differences · Same schedule',ink,'middle'))}
 {rise(ease(t,2.91),txt(480,444,20,'200 robots: matching counts and fingerprints in all 18 groups',blue,'middle'))}
 </>;
}
const media=name=>staticFile('reference/'+name);
const fill={width:'100%',height:'100%',objectFit:'cover'};
const Pace=React.createContext(1);
const useSeconds=()=>useCurrentFrame()/useVideoConfig().fps*React.useContext(Pace);
// Only slow diagram time after the live camera has settled.
const after=(t,start,rate)=>Math.min(t,start)+Math.max(0,t-start)*rate;
function Location({t,label,start,end}){
 const show=ease(t,start,.63)*(1-ease(t,end,.58));
 return <Canvas><g opacity={show} transform={`translate(54 ${49+5*(1-show)})`}>
 <path d="M0 0H18" stroke="#ff8545" strokeWidth="2.5"/>
 <text x="28" y="4" fill="white" fontSize="12" letterSpacing="1.5" fontFamily="IBM Plex Mono"
 style={{textShadow:'0 1px 4px #101820,0 0 14px #101820'}}>{label}</text>
 </g></Canvas>;
}
const Canvas=({children})=><svg viewBox="0 0 960 540" style={{width:'100%',height:'100%',position:'absolute'}}>{children}</svg>;

// Overlay paths refer to the rack and the load in the held 3.6 s frame.
// The diagram has its own metre scale. No RF values are inferred from video.
function Aisle(){
 const t=after(useSeconds(),3.6,602/704),far=ease(t,1.3,1.6),rack=ease(t,3.7)*(1-ease(t,5.94,.53)),mobile=ease(t,6.44,.44);
 const crossing=ease(t,6.48,.51);
 const control=ease(t,10.3,.74),expand=ease(t,8.8,1.35);
 const left=390-304*expand,right=616+256*far,mid=(left+right)/2;
 const level=20+20*Math.log10(5+far*5);
 const frame=Math.min(216,useCurrentFrame());
 const intro=ease(t,0,.83),exit=ease(t,12.93,.7);
 const outline=(path,d,c)=><path d={path} stroke={c} fill="none" strokeWidth="2" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-d}/>;
 const hit=ease(t,7,.37),blocked=hit*(1-control);
 const out=1-ease(t,8.72,.53),incoming=ease(t,9.51,.54);
 const linkColor=blocked>.5||rack>.5?red:blue;
 return <AbsoluteFill style={{background:paper,opacity:intro*(1-exit)}}>
 <AbsoluteFill style={{width:608,left:-608*expand,opacity:ease(t,0,.55),overflow:'hidden'}}>
 <Freeze frame={frame}><OffthreadVideo muted src={media('aisle.mp4')} style={fill}/></Freeze>
 </AbsoluteFill>
 <Canvas>
 <g transform={`translate(${-304*expand} 0)`}>
 <rect width="304" height="540" fill="#000b21" opacity={.36*ease(t,3.45)}/>
 <g opacity={1-ease(t,8.44,.45)}>
 <g opacity={1-ease(t,5.94,.53)}>
 {outline('M80 37V238H296M80 121L296 186M133 34V238',ease(t,3.62,.74),'#a2ceff')}
 {outline('M158 128H287L339 151H361',ease(t,4.12,.65),blue)}
 </g>
 {outline('M79 268L146 271L225 262V351L146 390L79 367ZM146 271V390',ease(t,6.3,.8),'#ffaf6b')}
 {outline('M205 337H270L338 355H361',ease(t,6.72,.65),red)}
 </g></g>
 {rise(ease(t,.25),<>{rise(out*(1-ease(t,5.93,.47)),txt(mid,69,32,'Distance and shelf loss',ink,'middle'))}
 {rise(out*crossing,txt(mid,69,32,'Why did packet 18 fail?',ink,'middle'))}{rise(incoming,txt(mid,69,32,'Same path. Different loss.',ink,'middle'))}</>)}
 {rise((1-ease(t,3.44,.35))*ease(t,.45),txt(631,132,19,'Distance only   /   Path-loss exponent 2',fade,'middle'))}
 {rise(rack,<rect x="335" y="100" width="580" height="48" fill={paper}/>)}
 {rise(rack,txt(631,132,21,'Separate example   /   Shelf only   /   20 dB loss',blue,'middle'))}
 {rise(ease(t,4.4)*(1-ease(t,5.94,.53)),txt(376,157,18,'Fixed rack',blue))}
 {rise(crossing*out,txt(631,132,20,'Crossing   /   Robot 02 only   /   No shelf in the path',ink,'middle'))}
 {rise(ease(t,7.3)*out,txt(376,361,18,'Moving load',red))}
 <g opacity={ease(t,.35)}>
 {line(left,247,right,247,linkColor,3)}
 {radio(left,247,'00')}{radio(right,247,'01')}
 {rise(rack,shelf(mid-76,210))}
 <g opacity={mobile}>{radio(mid,385-138*ease(t,6.4,.86),'02',true)}</g>
 <g>{line(left,300,right,300,fade)}{[left,right].map(x=><g key={x}>{line(x,294,x,306,fade)}</g>)}
 {txt(mid,326,17,(5+5*far).toFixed(1)+' m',fade,'middle',true)}
 {rise(1-ease(t,3.42,.41)+ease(t,6.48,.32)*(1-ease(t,6.9,.22))+ease(t,10.75,.36),txt(right,190,26,'−'+level.toFixed(far===1?0:2)+' dBm',blue,'end'))}
 {rise(ease(t,3.88,.46)*(1-ease(t,6.05,.38)),txt(right,190,26,'−60 dBm',red,'end'))}
 {rise(ease(t,7.15,.29)*(1-ease(t,10.26,.41)),txt(right,190,26,'−55 dBm',red,'end'))}
 </g></g>
 {rise(ease(t,7.22,.43)*out,txt(631,429,23,'15 dB mobile loss  ·  Below the −50 dBm threshold',red,'middle'))}
 {rise((out)*ease(t,.5),txt(631,495,15,'Simulation controls   /   Illustrative footage   /   No field calibration',fade,'middle'))}
 {rise(incoming,<>{txt(mid,131,19,'Only the mobile loss changes',fade,'middle')}
 {rise(1-ease(t,10.3,.36),txt(mid,189,23,'15 dB',red,'middle'))}{rise(ease(t,10.72,.38),txt(mid,189,23,'0 dB',blue,'middle'))}
 {each(41,i=><rect x={72+i*20} y="393" width="15" height="31" fill={blue}/>)}
 {each(4,i=><rect x={72+(18+i)*20} y="393" width="15" height="31" fill={red} opacity={1-ease(t,10.44+i*.14,.38)}/>)}
 {rise(1-ease(t,10.3,.36),txt(mid,473,26,'37 / 41 delivered    ·    Packets 18–21 lost',ink,'middle'))}
 {rise(ease(t,10.72,.38),txt(mid,473,26,'41 / 41 delivered    ·    Four packets restored',blue,'middle'))}
 {txt(mid,513,15,'Crossing   /   Seed 42   /   Receiver threshold −50 dBm',fade,'middle')}</>)}
 </Canvas></AbsoluteFill>;
}

// Separate delivery shares from the previous airtime illustration.
function Deadline(t){
 const show=ease(t,1.7,1.1);
 return <>
 {each(2,i=>{
 const x=232,y=190+i*113,all=data.paired[0][i],onTime=data.paired[1][i];
 const w=525*ease(t,.07+i*.09,.79);
 return <g>
 {txt(62,y+27,22,i?'ns-3.41':'AMRNetSim')}
 <rect x={x} y={y} width="525" height="38" fill="#dfe3e9"/>
 <rect x={x} y={y} width={w*all} height="38" fill={blue}/>
 <rect x={x+w*(all-(all-onTime)*show)} y={y} width={w*(all-onTime)*show} height="38" fill={red}/>
 {rise(ease(t,.55)*(1-ease(t,1.7,.52)),txt(893,y+30,26,(100*all).toFixed(2)+'%',blue,'end',true))}
 {rise(ease(t,2.25,.55),txt(893,y+30,26,(100*onTime).toFixed(2)+'%',blue,'end',true))}
 </g>})}
 {rise(ease(t,.31)*(1-ease(t,1.7,.52)),txt(232,146,21,'Final delivery',blue))}
 {rise(ease(t,2.25,.55),<>{txt(232,146,21,'Within 5 ms',blue)}{txt(755,146,19,'Late arrivals',red,'end')}</>)}
 {rise(ease(t,2.85),txt(480,433,25,'A 25.05 percentage-point gap at 5 ms',ink,'middle'))}
 </>;
}
function Fleet(t){
 return <>
 {each(500,i=>{
 const x=i%25,y=Math.floor(i/25);
 const f=ease(t,(x+y)*.041,.46);
 return <circle cx={70+x*14} cy={144+y*14} r={4.6*f} fill={blue}/>})}
 {rise(ease(t,.2),txt(235,119,17,'One dot per robot',fade,'middle'))}
 {['Binary · reliable unicast','Cumulative · broadcast','Cumulative · reliable unicast'].map((name,i)=>{
 const y=146+i*108,n=i===0?6:3;
 return <g key={name} opacity={ease(t,.6+i*1.15)}>
 {txt(477,y,21,name)}
 {each(n,j=><rect x={478+j*44} width={36*ease(t,.77+i*1.15+.074*j,.42)} y={y+16} height="14" fill={i===2?red:blue}/>)}
 {txt(882,y+30,19,data.completion[i]+(i===2?'  Timeout':''),i===2?red:blue,'end',true)}
 </g>})}
 {rise(ease(t,4.12),txt(480,466,21,'Binary unicast took 16.05 s to simulate 5 s.',ink,'middle'))}
 </>;
}
function Sweep(t){
 const k=cut((t-.39)/3.12);
 return <>
 {line(76,266,455,266,blue,3)}
 {radio(76,266,'TX')}{radio(455,266,'RX')}
 <rect x="220" y="157" width="91" height="218" fill="#174ac510" stroke={blue} strokeDasharray="6 4"/>
 {line(266,340,266,195,fade,1,'4 4')}
 {radio(266,340-k*145,'02',true)}
 {rise(ease(t,.35),txt(265,418,20,'Swept bounds',blue,'middle'))}
 {['Independent certificates','Witness revalidation','Swept bounds + fast tests','Shared sums + power cache'].map((s,i)=>
 <g key={s}>{rise(ease(t,.15+i*.58),txt(530,176+i*65,22,s,i<2?blue:red))}</g>)}
 {rise(ease(t,2.45),txt(530,458,17,'The full bundle includes all four.',fade))}
 </>;
}
function Board({type}){
 const t=useSeconds(),ref=useRef(null);
 const cert=type===0, spec=art.motionSpecs[type];
 const ms=cert?t*1100-spec.intro:(t-.96)*4000;
 useLayoutEffect(()=>{
  const svg=ref.current;
  svg.innerHTML=cert?art.certificate()+'<text x="480" y="87" text-anchor="middle" font-size="16" class="signal">Fixed endpoints · Static group stays clear</text>':art.timing()+'<text x="66" y="87" font-size="15" class="num signal">4× playback   /   Binary loss   /   i7-13650HX</text>';
  art.bindMotion(svg,cert,cert?1:4)(ms,cut(ms/spec.run));
 },[cert,ms,spec]);
 return <AbsoluteFill style={{background:'#f6f6f2'}}>
 <style>{'.board text{font-family:"Inter Variable";fill:var(--ink);font-weight:550;letter-spacing:-.04em}.board .num{font-family:"IBM Plex Mono";letter-spacing:0;font-weight:500}.board .accent{fill:var(--hot)}.board .signal{fill:var(--link)}'}</style>
 <svg className="board" ref={ref} viewBox="0 0 960 540" style={{...fill,'--bg':'#f6f6f2','--ink':'#181c21','--hot':'#e34426','--link':'#174ac5','--wall':'#dfe2e3'}}/>
 </AbsoluteFill>;
}

function Plate({title,note,draw,rate=1}){
 const t=useSeconds();
 return <AbsoluteFill style={{background:paper}}>
 <Canvas>{rise(ease(t,.1,.55),txt(62,75,36,title))}{draw(t*rate)}
 {rise(ease(t,.32),txt(480,507,15,note,fade,'middle'))}</Canvas></AbsoluteFill>;
}

// Oblique projection adapted from the original short film. The floor and
// robot lanes follow warehouse.amr. Rings illustrate traffic, not RF range.
const project=(x,y,z=0)=>[225+(x-y)*11,98+(x+y)*5.5-12*z];
const corners=points=>points.map(p=>project(...p).join(',')).join(' ');
function box(x,y,w,h,d,colors,z=0){
 const a=[x,y,z+d],b=[x+w,y,z+d],c=[x+w,y+h,z+d],e=[x,y+h,z+d];
 return <g stroke="#60738b" strokeWidth=".52" strokeLinejoin="round">
 {[[e,c,[x+w,y+h,z],[x,y+h,z]],[c,b,[x+w,y,z],[x+w,y+h,z]],[a,b,c,e]].map((f,i)=>
 <polygon key={i} points={corners(f)} fill={colors[i]}/>)}</g>;
}
function Model({t,match}){
 // Build from the floor up. Slow the whole model to a stop before the camera follows the floor into the editor.
 const time=6.5*ease(t,.42,8.26),motion=cut((time-.5)/2)-cut((time-3)/2);
 const floor=ease(t,0,1.21);
 return <g opacity={floor} transform={`translate(280 238) scale(${.91+.09*floor}) translate(-280 -238)`}>
 {box(0,0,30,20,.55,['#b6c2d3','#92a3b8','#fdfdfb'],-.55)}
 {each(31,x=><polyline points={corners([[x,0],[x,20]])} stroke="#d4dce5" strokeWidth=".55"/>)}
 {each(21,y=><polyline points={corners([[0,y],[30,y]])} stroke="#d4dce5" strokeWidth=".55"/>)}
 {/* Workbench projects +y up the screen. Use depth = 20 − y here. */}
 {[2,6,12,18].map((y,j)=><g key={y}>
 <polyline points={corners([[.3,y],[29.7,y]])} stroke="#9baec3" strokeDasharray="5 5"/>
 {[3,12,21].map((start,i)=>{
 const x=start+motion*(j%2?2:-2),[u,v]=project(x,y),sender=j===2&&i===1;
 const show=sender?ease(t,0,.7):ease(t,1.01+j*.12+i*.055,.78);
 const delay=sender?0:.55+.1*(Math.abs(j-2)+Math.abs(i-1));
 const phase=(Math.max(0,t-1.98-delay)%2.86)/2.86;
 return <g key={i} opacity={show} transform={`translate(0 ${-13*(1-show)})`}>
 <ellipse cx={u} cy={v} rx={9+34*phase} ry={4.5+17*phase} fill="none" stroke={sender?red:blue}
  strokeWidth="1.7" opacity={Math.sin(phase*Math.PI)**2*.72*(1-match)}/>
 {box(x-.51,y-.51,1.02,1.02,.67,sender?['#e34426','#b93d24','#ff8452']:['#1e51b3','#123975','#417cec'])}
 <circle cx={u} cy={v-8} r="2.6" fill="white"/></g>})}
 {j<3&&[4,18].map((x,i)=><g key={x}>{each(5,k=>{
 const h=ease(t,.34+.17*j+.07*k+.1*i,.91);
 return <g opacity={h}>{box(x+k*1.6,[3.5,8,14][j],1.56,j===0?1:2,1.27*h,['#b8c5d4','#8395ac','#e2e9f0'])}</g>
 })}</g>)}
 </g>)}
 </g>;
}
function Warehouse(){
 const seconds=useSeconds(),match=ease(seconds,14.4,1.68);
 const t=after(seconds,6.8,442/532),w=data.warehouse,breakdown=ease(t,8.12,.57);
 const held=Math.min(useCurrentFrame(),288);
 const light=ease(t,4.89,1.47),pull=ease(t,5.27,1.92);
 // The near wheel is at (593,432). Keep the transmitter over the chassis
 // until the photograph dissolves, then pull the whole floor into view.
 const x=593-5*pull,y=428-168*pull;
 const scale=1.32-.35*pull;
 // Match the four floor corners to the actual 1440px workbench capture
 // before its UI fades in. The two views use different projection angles.
 const sx=scale+(1.083-scale)*match, sy=scale+(.946-scale)*match;
 // Offset the near-camera anchor for the reflected lane (12,12).
 const floorX=x+(256-x)*match-22*scale*(1-pull);
 const floorY=y+(348-y)*match+11*scale*(1-pull);
 const heading=col=><>
 {rise(ease(t,.67),txt(54,185,38,'One broadcast.',col||ink))}
 {rise(ease(t,1.52,.82),txt(54,235,38,'Eleven receivers.',col||blue))}
 {rise(ease(t,2.48),txt(55,302,19,'12-robot warehouse simulation',col||fade))}
 </>;
 return <AbsoluteFill style={{background:paper,opacity:ease(t,.37,.9)}}>
 <Sequence durationInFrames={387} name="ERC 215a at the maintenance depot">
 <AbsoluteFill style={{opacity:1-light}}>
 <Freeze frame={held}><OffthreadVideo muted src={media('Turn4.mp4')} style={{...fill,filter:'saturate(.85)'}}/></Freeze>
 <AbsoluteFill style={{background:'linear-gradient(90deg,rgba(10,18,30,.86),rgba(10,18,30,.64) 34%,transparent 67%)'}}/>
 <Canvas>{heading('#fff')}</Canvas>
 <Location t={t} label="AUTOMATED TRANSPORT  /  COLOGNE DEPOT" start={.75} end={4.43}/>
 </AbsoluteFill>
 </Sequence>
 <Canvas>
 <g transform={`translate(${floorX} ${floorY}) scale(${sx} ${sy}) translate(-203 -241)`}><Model t={t-4.63} match={match}/></g>
 <g opacity={1-ease(seconds,14.04,.84)}>
 <g opacity={(1-breakdown)*ease(t,5.19,.99)}>
 {heading()}
 {rise(ease(t,6.26,.85),txt(55,343,19,'720 × 11 = 7,920 copies',ink,'start',true))}
 </g>
 {rise(ease(t,8.64,.72),txt(54,118,29,'Where did packets go?'))}
 {['Received','Interference','Half-duplex','Weak signal'].map((label,i)=>{
 const show=ease(t,8.99+.4*i,.82),y=177+i*66;
 return <g key={label} opacity={show}>
 {txt(55,y,20,label)}{txt(368,y,22,w[i].toLocaleString('en-US'),i===0?blue:ink,'end',true)}
 <rect x="55" y={y+13} width={313*w[i]/w[0]*show} height="5" rx="2.5" fill={[blue,red,'#818fa4','#818fa4'][i]}/></g>})}
 {rise(ease(t,6.27)*(1-breakdown),txt(55,488,15,'Warehouse   /   30 × 20 m   /   Seed 42   /   Broadcast   /   Schematic layout',fade))}
 {rise(ease(t,9.06,.72),<>
  {txt(55,449,18,data.broadcastPdr[0]+'% PDR',blue,'start',true)}
  {txt(203,449,18,'This run   /   10 Hz synchronized updates   /   Seed 42',ink)}
 </>)}
 {rise(ease(t,9.72,.72),<>
  {txt(55,486,18,data.broadcastPdr[1]+'% PDR',fade,'start',true)}
  {txt(203,486,18,'Separate study   /   4 Hz staggered updates   /   Mean of 10 seeds',fade)}
 </>)}
 </g></Canvas>
 </AbsoluteFill>;
}

// Only the archived packet marks and the project signature remain.
function Signoff(){
 const t=useSeconds(),title=ease(t,.6,1.26);
 return <AbsoluteFill style={{opacity:1-ease(t,6.05,.95)}}>
 <Canvas>
 {rise(title,<text x="480" y="228" fontFamily="Inter Variable" textAnchor="middle" fontSize="94" letterSpacing="-5.2" fontWeight="610" fill={ink}>AMR<tspan fill={blue}>Net</tspan>Sim</text>)}
 {each(41,i=>{
 const ok=data.events[i][2],f=ease(t,1.36+i*.036,.65),h=6+(ok?0:13*ease(t,2.85,.78));
 return <rect x={198+i*13.8} y={272-h/2} width="10" height={h} rx="2" opacity={f} fill={ok?blue:red}/>;
 })}
 {rise(ease(t,2.88,.95),txt(480,346,27,'Same packet outcomes. Faster simulation.',ink,'middle'))}
 {rise(ease(t,3.49,.96),txt(480,411,17,'Zhenghao Kong    /    Computer Networks',fade,'middle'))}
 </Canvas></AbsoluteFill>
}
function Air(){
 const t=useSeconds()*602/722;
 const overlap=ease(t,1.68,1.32),enter=ease(t,0,.65);
 const airtime=enter*(1-ease(t,4.79,.59));
 return <AbsoluteFill style={{background:paper,opacity:1-ease(t,10.14,.72)}}>
 <Canvas>
 <g opacity={airtime}>
 {rise(enter,txt(62,75,36,'What if two robots transmit together?'))}
 {each(2,i=><g>{line(144,181+i*134,144+142*enter,181+i*134+(67-134*i)*enter,blue,2)}
 {radio(114,181+i*134,i?'02':'00',!!i)}
 {rise(enter,txt(394,188+i*134,18,i?'02':'00',fade,'end',true))}</g>)}
 {radio(313,248,'01')}
 {rise(overlap,<><rect x="532" y="150" width="90" height="210" fill={red} opacity=".11"/>
 {txt(577,255,18,'Overlap',red,'middle')}{txt(480,412,24,'Hidden senders can reduce SINR at the receiver.',ink,'middle')}</>)}
 {rise(ease(t,3),txt(480,450,19,'Reliable unicast uses ACKs and bounded retries.',blue,'middle'))}
 {rise(enter,txt(480,507,15,'Carrier sensing and backoff cannot prevent every overlap',fade,'middle'))}
 </g>
 {each(2,i=><rect x={414+(i?245-127*overlap:0)} y={162+i*134} rx="4"
 width={208*ease(t,.35+i*.35)} height="38" opacity={airtime} fill={i?red:blue}/>)}
 <g opacity={ease(t,5.31,.62)}>
 {txt(62,75,36,'Does the packet arrive in time?')}
 {Deadline(t-5.37)}
 {txt(480,507,15,'Hidden synchronous unicast   /   DCF-inspired vs ns-3.41   /   7 attempts max   /   10-seed means',fade,'middle')}
 </g>
 </Canvas></AbsoluteFill>
}
// Stagger the outgoing and incoming layers on the same paper background.
function Flow({children,span,pace=1}){
 const t=useSeconds();
 return <AbsoluteFill style={{opacity:ease(t,.17,.57)*(1-ease(t,span-.99,.7))}}><Pace.Provider value={pace}>{children}</Pace.Provider></AbsoluteFill>;
}
function Research(){
 return <AbsoluteFill style={{background:paper}}>
 <Sequence name="From the aisle to packet 18" durationInFrames={920}><Aisle/></Sequence>
 <Sequence name="From overlap to deadlines" from={920} durationInFrames={813}><Air/></Sequence>
 <Sequence name="A shared warehouse" from={1642} durationInFrames={990}><Warehouse/></Sequence>
 <Sequence name="Workbench · broadcast 371" from={2582} durationInFrames={889}><Flow span={889/60}><Workbench/></Flow></Sequence>
 <Sequence name="Scale" from={3422} durationInFrames={529}><Flow span={529/60} pace={400/480}><Plate title="500 robots. Which runs finish?" note="Independent CI hosts   /   30 s process limit   /   256 MiB RSS budget   /   Median core time" draw={Fleet}/></Flow></Sequence>
 <Sequence name="07 · Certificates" from={3902} durationInFrames={552}><Flow span={552/60} pace={420/504}><Board type={0}/></Flow></Sequence>
 <Sequence name="Witness" from={4406} durationInFrames={540}><Flow span={540/60} pace={408/492}><Plate title="Revalidate the last blocking robot" note="Binary loss   /   Test the previous witness at its current position" draw={Witness}/></Flow></Sequence>
 <Sequence name="Direct check" from={4898} durationInFrames={426}><Flow span={426/60} pace={318/378}><Plate title="Did we change a single delivery?" note="Crossing   /   One archived sequence shown twice after direct comparison" draw={Equality}/></Flow></Sequence>
 <Sequence name="Bundle" from={5276} durationInFrames={426}><Flow span={426/60} pace={318/378}><Plate title="What else can we reuse?" note="Binary loss   /   Reuse power only for matching inputs" draw={Sweep}/></Flow></Sequence>
 <Sequence name="08 · Six matched runs" from={5654} durationInFrames={414}><Flow span={414/60} pace={1}><Board type={1}/></Flow></Sequence>
 <Sequence name="Closing signature" from={6000}><Signoff/></Sequence>
 </AbsoluteFill>;
}
function OpeningCut(){
 const t=useSeconds(),leave=ease(t,23.07,.93);
 return <AbsoluteFill style={{opacity:1-leave,transform:`translateY(${-12*leave}px)`}}>
 <OffthreadVideo muted src={media('Outline.mp4')} style={fill}/>
 <Location t={t} label="WAREHOUSE AUTOMATION" start={1.72} end={3.81}/>
 </AbsoluteFill>;
}
function Presentation(){
 return <AbsoluteFill style={{background:paper}}>
 <Sequence name="Outline" durationInFrames={1440}><OpeningCut/></Sequence>
 <Sequence name="Packet 18" from={1440}><Research/></Sequence>
 </AbsoluteFill>;
}
registerRoot(()=><>
 <Composition id="Research" component={Research} width={1920} height={1080} fps={60} durationInFrames={6420}/>
 <Composition id="Presentation" component={Presentation} width={1920} height={1080} fps={60} durationInFrames={7860}/>
</>);
