import React from 'react';
import {AbsoluteFill,Img,staticFile,useCurrentFrame} from 'remotion';

// All coordinates refer to the 1440 CSS pixel Chromium captures. Only the
// camera, click cues and translated readout are added by the film.
const ease=(t,a,b)=>{
 const p=Math.max(0,Math.min(1,(t-a)/(b-a)));
 return p*p*p*(10+p*(6*p-15));
};
const layer=(name,opacity=1)=>opacity>0&&<Img
 src={staticFile('reference/workbench/'+name)}
 style={{position:'absolute',top:0,left:0,width:1440,opacity}}/>;
const ink='#171f2b',blue='#174ac5',amber='#ac5407';

function Setup({t}){
 const zoom=ease(t,.78,2.38),scroll=ease(t,2.78,4.27);
 const push=zoom-scroll;
 const run=ease(t,2.29,2.55),done=ease(t,2.88,3.18);
 const click=(x,y,start)=>{
  const p=ease(t,start,start+.58);
  return <div style={{position:'absolute',left:x,top:y,width:74,height:74,
   transform:`translate(-50%,-50%) scale(${.2+p})`,border:'3px solid white',
   borderRadius:'50%',opacity:Math.sin(p*Math.PI)}}/>;
 };
 return <AbsoluteFill style={{transformOrigin:'0 0',
   transform:`translate(${-432*push}px,${-106*push-218*scroll+12*(1-zoom)}px) scale(${2/3+.30*push})`}}>
  {layer('setup.png')}{layer('running.png',run)}{layer('results.png',done)}
  {click(1197,522,2.12)}{click(1190,959,4.19)}
 </AbsoluteFill>;
}

function Replay({t}){
 const enter=ease(t,4.45,5.28),pan=ease(t,5,7.16);
 const frame=Math.min(45,Math.max(0,Math.round((t-5.24)*25)));
 const packet=ease(t,7.02,7.52),detail=ease(t,7.62,8.94);
 const success=ease(t,8.55,9.11),loss=ease(t,10.72,11.31);
 const x=-10*detail,y=-134*pan-44*detail;
 const scale=2/3+.035*detail;
 const row=(k,top,color,label,value)=>(
  <g opacity={k} transform={`translate(0 ${top+9*(1-k)})`}>
   <text fill={color} fontSize="19" fontWeight="560">{label}</text>
   <text y="43" fontSize="30" fontFamily="IBM Plex Mono">{value} dBm</text>
  </g>);
 return <AbsoluteFill style={{opacity:enter,background:'#f6f6f3'}}>
  <AbsoluteFill style={{transformOrigin:'0 0',width:1440,height:1150,
    transform:`translate(${x}px,${y}px) scale(${scale})`,
    overflow:'hidden'}}>
   {layer('move'+frame+'.jpg')}{layer('broadcast.png',packet)}
   {layer('received.png',success)}{layer('weak.png',loss)}
   <svg width="1440" height="1150" style={{position:'absolute'}} opacity={ease(t,7.62,8.39)}>
    <path fillRule="evenodd" fill="#f6f6f3" d="M0 0H1440V1150H0Z M37 392H962V915H37Z"/>
   </svg>
  </AbsoluteFill>
  <svg viewBox="0 0 960 540" style={{position:'absolute',width:960,height:540}}
    fontFamily="Inter Variable" fill={ink}>
   <g opacity={ease(t,8.26,8.98)} transform={`translate(0 ${(1-detail)*10})`}>
    <text x="52" y="63" fontSize="32" letterSpacing="-1.1" fontWeight="560">One broadcast. Two outcomes.</text>
    <text x="906" y="62" textAnchor="end" fontSize="16" fontFamily="IBM Plex Mono">PACKET 371</text>
    <g transform="translate(686 0)">
     {row(success,192,blue,'11 → 04   Received','−62.58')}
     {row(loss,314,amber,'11 → 00   Weak signal','−81.55')}
    </g>
    <text x="52" y="495" fontSize="16" fill="#586574">Warehouse   /   Seed 42   /   3.001 s   /   10 received, 1 lost</text>
   </g>
  </svg>
 </AbsoluteFill>;
}

export function Workbench(){
 const t=useCurrentFrame()/60;
 return <AbsoluteFill style={{background:'#f6f6f3',overflow:'hidden'}}>
  <div style={{width:960,height:540,transformOrigin:'0 0',transform:'scale(2)',position:'relative'}}>
   {t<5.3&&<Setup t={t}/>}
   {t>4.45&&<Replay t={t}/>}
  </div>
 </AbsoluteFill>;
}
