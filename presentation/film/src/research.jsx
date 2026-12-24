import React from 'react';
import {AbsoluteFill,Composition,Sequence,OffthreadVideo,Img,Freeze,staticFile,registerRoot,useCurrentFrame,useVideoConfig} from 'remotion';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/latin-500.css';
import {World} from './world';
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
function PHY(t){
 const far=ease(t,1.6,1.55),ob=ease(t,4.1,1.4);
 const rx=450+320*far;
 const level=20+20*Math.log10(5+5*far);
 return <>
 {line(130,268,rx,268,blue,3)}{radio(130,268,'00')}{radio(rx,268,'01')}
 <g opacity={ob}>{shelf(375,231)}</g>
 {line(130,335,rx,335,fade)}{each(2,i=>line(i?rx:130,328,i?rx:130,342,fade))}
 {txt((rx+130)/2,366,19,(5+5*far).toFixed(1)+' m',fade,'middle',true)}
 {rise((1-ob)*ease(t,.14),txt(rx,194,34,'−'+level.toFixed(far===1?0:2)+' dBm',blue,'middle'))}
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

function Aisles(){
 const t=useSeconds();
 return <AbsoluteFill style={{background:'#091121',opacity:1-ease(t,3,.95)}}>
 {['aisle','turn','stack'].map((name,i)=>{
 const enter=ease(t,i*.19,.8),exit=ease(t,3+i*.16,.68);
 return <AbsoluteFill key={name} style={{left:(i*33.5)+'%',width:'33%',overflow:'hidden',
  clipPath:`inset(${100*(1-enter)}% 0 ${100*exit}% 0)`}}>
 <OffthreadVideo muted src={media(name+'.mp4')} style={{...fill,transform:`scale(${1.13-.03*t})`,filter:'saturate(.82)'}}/>
 </AbsoluteFill>})}
 </AbsoluteFill>;
}

// Coordinates below are measured on a 560 x 315 proxy of the Chromium viewport.
// Pan between captured UI states; pointer and English annotations are editorial.
function Desk(){
 const t=useSeconds();
 const poses=[
 [0,280,157.5,1],[1,280,157.5,1],[2.1,392,143,1.43],[3.05,392,160,1.43],
 [4.3,227,177,1.22],[5.58,176,192,1.58],[6.85,188,193,1.48],
 [7.6,308,130,1.28],[8.7,421,175,1.96],[9.7,421,175,1.96],
 [10.8,328,95,1.65],[12.4,328,95,1.65],[13.3,280,157.5,1]];
 function sample(keys){
  let v=keys[0].slice(1);
  for(let i=1;i<keys.length;i++){
   const [start]=keys[i-1],[end,...next]=keys[i];
   v=v.map((x,j)=>x+(next[j]-x)*ease(t,start,end-start));
  }
  return v;
 }
 const [cx,cy,z]=sample(poses);
 const dx=Math.max(560-560*z,Math.min(0,280-cx*z)),dy=Math.max(315-315*z,Math.min(0,157.5-cy*z));
 const [x,y]=sample([[0,220,149],[1.78,407,116],[2.24,407,116],[2.98,453,213],[7.5,453,213],[8.4,478,172],[9,478,165],[9.58,461,205]]);
 const pointer=ease(t,.7,.4)*(1-ease(t,3.2,.26))+ease(t,7.72,.36)*(1-ease(t,9.7,.26));
 const states=[['workbench',-1],['setup',1.95],['loss',3.2],['setup',7.23],['control',8.62],['blocked',9.78],['clear',11.16]];
 return <AbsoluteFill style={{overflow:'hidden',background:'#0b1424'}}>
 <AbsoluteFill style={{transformOrigin:'0 0',transform:`translate(${dx/5.6}%,${dy/3.15}%) scale(${z})`}}>
 {states.map(([name,start],i)=>t>=start&&(!states[i+1]||t<states[i+1][1]+.4)?
 <Img key={start} src={media(name+'.png')} style={{...fill,position:'absolute',opacity:ease(t,start,.38)}}/>:null)}
 <svg viewBox="0 0 560 315" style={{...fill,position:'absolute'}}>
 <g transform={`translate(${x} ${y})`} opacity={pointer}>
 {[1.95,3.2,8.62,9.78].map(at=><circle key={at} r={18*ease(t,at-.14,.45)} stroke="white" fill="none" opacity={1-ease(t,at,.33)}/>)}
 <path d="M0 0L2 14L5 10L9 16L12 14L8 8L13 7Z" fill="white" stroke="#18253b" strokeWidth=".7"/>
 </g></svg></AbsoluteFill>
 <Canvas>
 {[[3.68,6.94,'Packet 18    /    −55 dBm    /    Below the −50 dBm threshold'],
 [7.62,9.6,'Change only the mobile obstruction loss'],
 [10.02,11.02,'Before     /     15 dB     /     37 of 41 delivered'],[11.23,12.96,'After     /     0 dB     /     41 of 41 delivered']].map(([a,b,label])=>
 <g key={a} opacity={ease(t,a,.3)*(1-ease(t,b,.28))}>
 <rect y="462" width="960" height="78" fill="#091221" opacity=".95"/>
 {txt(480,510,22,label,'#f4f7fc','middle')}</g>)}
 </Canvas>
 </AbsoluteFill>;
}

function Board({type}){
 const t=useSeconds(),ref=useRef(null);
 const cert=type===0, spec=art.motionSpecs[type];
 const ms=t*(cert?1270:1350)-spec.intro;
 useLayoutEffect(()=>{
  const svg=ref.current;
  svg.innerHTML=cert?art.certificate()+'<text x="480" y="87" text-anchor="middle" font-size="16" class="signal">Fixed endpoints · Static group stays clear</text>':art.timing();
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

function Return(){
 const t=useSeconds(),lift=11.2-5.1*cut((t-.22)/3.15),real=ease(t,2.85,1.3);
 const clip=<OffthreadVideo muted trimBefore={120} src={media('fleet.mp4')} style={{...fill,filter:'saturate(.67) brightness(1.06) contrast(1.08)'}}/>;
 return <AbsoluteFill style={{background:paper}}>
 <AbsoluteFill style={{opacity:1-ease(t,5.33,.66)}}>
 <Sequence durationInFrames={258}><Freeze frame={0}>{clip}</Freeze></Sequence>
 <Sequence from={258}>{clip}</Sequence>
 <AbsoluteFill style={{background:paper,opacity:1-real}}>
 <Canvas><World t={lift} sim={0}/></Canvas>
 </AbsoluteFill>
 <Canvas>
 <path d="M255 362V220L376 217L422 220V362L375 371Z M376 217L375 371M255 324L375 346L422 340" pathLength="1" opacity={ease(t,2.89,.52)*(1-ease(t,3.66,.6))} fill="none" stroke="white" strokeWidth="1.8" strokeDasharray="1" strokeDashoffset={1-ease(t,2.8,.69)}/>
 </Canvas>
 </AbsoluteFill>
 </AbsoluteFill>;
}
function Reveal({children}){
 const t=useSeconds(),v=ease(t,0,.39),edge=124*v;
 return <AbsoluteFill style={{maskImage:v===1?'none':`linear-gradient(100deg,black ${edge-24}%,transparent ${edge}%)`}}>{children}</AbsoluteFill>
}
function Research(){
 return <AbsoluteFill style={{background:paper}}>
 <Sequence name="Workstation" from={180} durationInFrames={804}><Desk/></Sequence>
 <Sequence name="Warehouse" durationInFrames={240}><Aisles/></Sequence>
 <Sequence name="Path loss" from={960} durationInFrames={324}><Reveal><Plate title="What weakens a signal?" note="Distance exponent 2   /   Configured shelf loss" draw={PHY} rate={1.45}/></Reveal></Sequence>
 <Sequence name="Overlap" from={1260} durationInFrames={324}><Reveal><Plate title="What if two robots transmit together?" note="Hidden senders   /   Carrier sensing and backoff cannot prevent every overlap" draw={MAC} rate={1.38}/></Reveal></Sequence>
 <Sequence name="07 · Certificates" from={1560} durationInFrames={384}><Reveal><Board type={0}/></Reveal></Sequence>
 <Sequence name="Witness" from={1920} durationInFrames={384}><Reveal><Plate title="Revalidate the last blocking robot" note="Binary loss   /   Test the previous witness at its current position" draw={Witness}/></Reveal></Sequence>
 <Sequence name="Direct check" from={2280} durationInFrames={264}><Reveal><Plate title="Did we change a single delivery?" note="Crossing   /   One archived sequence shown twice after direct comparison" draw={Equality}/></Reveal></Sequence>
 <Sequence name="08 · Six matched runs" from={2520} durationInFrames={504}><Reveal><Board type={1}/></Reveal></Sequence>
 <Sequence name="Return to the warehouse" from={3000}><Reveal><Return/></Reveal></Sequence>
 </AbsoluteFill>
}
registerRoot(()=><Composition id="Research" component={Research} width={1920} height={1080} fps={60} durationInFrames={3360}/>);
