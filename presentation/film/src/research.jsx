import React from 'react';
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
function Witness(t){
 const leave=ease(t,2.55,1.65),enter=ease(t,1.8,1.65);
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
const useSeconds=()=>useCurrentFrame()/useVideoConfig().fps;
const Canvas=({children})=><svg viewBox="0 0 960 540" style={{width:'100%',height:'100%',position:'absolute'}}>{children}</svg>;

// Overlay paths refer to the rack and the load in the held 3.6 s frame.
// The diagram has its own metre scale. No RF values are inferred from video.
function Aisle(){
 const t=useSeconds(),far=ease(t,1.3,1.6),rack=ease(t,3.7)*(1-ease(t,6.1)),mobile=ease(t,6.44,.44);
 const control=ease(t,10.3,.74),expand=ease(t,8.8,1.35);
 const left=390-304*expand,right=616+256*far,mid=(left+right)/2;
 const level=20+20*Math.log10(5+far*5);
 const frame=Math.min(216,useCurrentFrame());
 const outline=(path,d,c)=><path d={path} stroke={c} fill="none" strokeWidth="2" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-d}/>;
 const hit=ease(t,7,.37),blocked=hit*(1-control);
 const out=1-ease(t,8.72,.53),incoming=ease(t,9.51,.54);
 const linkColor=blocked>.5||rack>.5?red:blue;
 return <AbsoluteFill style={{background:paper}}>
 <AbsoluteFill style={{width:608,left:-608*expand,opacity:ease(t,0,.55),overflow:'hidden'}}>
 <Freeze frame={frame}><OffthreadVideo muted src={media('aisle.mp4')} style={fill}/></Freeze>
 </AbsoluteFill>
 <Canvas>
 <g transform={`translate(${-304*expand} 0)`}>
 <rect width="304" height="540" fill="#000b21" opacity={.36*ease(t,3.45)}/>
 <g opacity={1-ease(t,8.44,.45)}>
 {outline('M80 37V238H296M80 121L296 186M133 34V238',ease(t,3.62,.74),'#a2ceff')}
 {outline('M79 268L146 271L225 262V351L146 390L79 367ZM146 271V390',ease(t,6.3,.8),'#ffaf6b')}
 {outline('M158 128H287L339 151H361',ease(t,4.12,.65),blue)}
 {outline('M205 337H270L338 355H361',ease(t,6.72,.65),red)}
 </g></g>
 {rise(ease(t,.25),<>{rise(out,txt(mid,69,32,'Why did packet 18 fail?',ink,'middle'))}{rise(incoming,txt(mid,69,32,'Same path. Different loss.',ink,'middle'))}</>)}
 {rise((1-ease(t,3.44,.35))*ease(t,.45),txt(631,132,19,'Distance only   /   Path-loss exponent 2',fade,'middle'))}
 {rise(rack,<rect x="335" y="100" width="580" height="48" fill={paper}/>)}
 {rise(rack,txt(631,132,21,'Shelf in the path   /   20 dB loss',blue,'middle'))}
 {rise(ease(t,4.4)*out,txt(376,157,18,'Fixed rack',blue))}
 {rise(ease(t,7.3)*out,txt(376,361,18,'Moving load',red))}
 <g opacity={ease(t,.35)}>
 {line(left,247,right,247,linkColor,3)}
 {radio(left,247,'00')}{radio(right,247,'01')}
 {rise(rack,shelf(mid-76,210))}
 <g opacity={mobile}>{radio(mid,385-138*ease(t,6.4,.86),'02',true)}</g>
 {line(left,300,right,300,fade)}{[left,right].map(x=><g key={x}>{line(x,294,x,306,fade)}</g>)}
 {txt(mid,326,17,(5+5*far).toFixed(1)+' m',fade,'middle',true)}
 {rise(1-ease(t,3.42,.41)+ease(t,6.48,.32)*(1-ease(t,6.9,.22))+ease(t,10.75,.36),txt(right,190,26,'−'+level.toFixed(far===1?0:2)+' dBm',blue,'end'))}
 {rise(ease(t,3.88,.46)*(1-ease(t,6.05,.38)),txt(right,190,26,'−60 dBm',red,'end'))}
 {rise(ease(t,7.15,.29)*(1-ease(t,10.26,.41)),txt(right,190,26,'−55 dBm',red,'end'))}
 </g>
 {rise(ease(t,7.22,.43)*out,txt(631,429,23,'15 dB mobile loss  ·  Below −50 dBm',red,'middle'))}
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

// The same two timelines as the overlap example, now expressed as shares
// of the generated packets. The narrow section shows late deliveries.
function Deadline(t){
 const show=ease(t,1.7,1.1);
 return <>
 {each(2,i=>{
 const x=232,y=190+i*113,all=data.paired[0][i],onTime=data.paired[1][i];
 const w=525*ease(t,.23+.18*i,.95);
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
 const ms=cert?t*1270-spec.intro:(t-.45)*4000;
 useLayoutEffect(()=>{
  const svg=ref.current;
  svg.innerHTML=cert?art.certificate()+'<text x="480" y="87" text-anchor="middle" font-size="16" class="signal">Fixed endpoints · Static group stays clear</text>':art.timing()+'<text x="66" y="87" font-size="15" class="num signal">4× playback   /   Binary loss   /   i7-13650HX</text>';
  art.bindMotion(svg,cert)(ms,cut(ms/spec.run));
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

function Reveal({children}){
 const t=useSeconds(),v=ease(t,0,.39),edge=124*v;
 return <AbsoluteFill style={{maskImage:v===1?'none':`linear-gradient(100deg,black ${edge-24}%,transparent ${edge}%)`}}>{children}</AbsoluteFill>
}
function Research(){
 return <AbsoluteFill style={{background:paper}}>
 <Sequence name="From the aisle to packet 18" durationInFrames={804}><Aisle/></Sequence>
 <Sequence name="Overlap" from={780} durationInFrames={324}><Reveal><Plate title="What if two robots transmit together?" note="Hidden senders   /   Carrier sensing and backoff cannot prevent every overlap" draw={MAC} rate={1.38}/></Reveal></Sequence>
 <Sequence name="Timely delivery" from={1080} durationInFrames={384}><Reveal><Plate title="Does the packet arrive in time?" note="Hidden synchronous unicast   /   DCF-inspired vs ns-3.41   /   7 attempts max   /   10-seed means" draw={Deadline}/></Reveal></Sequence>
 <Sequence name="Scale" from={1440} durationInFrames={384}><Reveal><Plate title="500 robots. Which runs finish?" note="Independent CI hosts   /   30 s process limit   /   256 MiB RSS budget   /   Median core time" draw={Fleet}/></Reveal></Sequence>
 <Sequence name="07 · Certificates" from={1800} durationInFrames={384}><Reveal><Board type={0}/></Reveal></Sequence>
 <Sequence name="Witness" from={2160} durationInFrames={384}><Reveal><Plate title="Revalidate the last blocking robot" note="Binary loss   /   Test the previous witness at its current position" draw={Witness}/></Reveal></Sequence>
 <Sequence name="Direct check" from={2520} durationInFrames={264}><Reveal><Plate title="Did we change a single delivery?" note="Crossing   /   One archived sequence shown twice after direct comparison" draw={Equality}/></Reveal></Sequence>
 <Sequence name="Bundle" from={2760} durationInFrames={264}><Reveal><Plate title="What else can we reuse?" note="Binary loss   /   Reuse power only for matching inputs" draw={Sweep}/></Reveal></Sequence>
 <Sequence name="08 · Six matched runs" from={3000}><Reveal><Board type={1}/></Reveal></Sequence>
 </AbsoluteFill>
}
registerRoot(()=><Composition id="Research" component={Research} width={1920} height={1080} fps={60} durationInFrames={3240}/>);
