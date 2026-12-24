import React from 'react';
const paper='#f6f6f3',ink='#171f2b',blue='#164dcc',red='#d63721',mono='IBM Plex Mono';
const mix=(a,b,k)=>a+(b-a)*k;
const cut=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
function ease(v,a,b){
 const x=cut(v,a,b);
 return x*x*x*(10+x*(6*x-15));
}
const each=(n,fn)=>Array.from({length:n},(_,i)=><React.Fragment key={i}>{fn(i)}</React.Fragment>);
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
  // Settle into an orthographic plan so roof and wheelbase share one centre.
  const k=pixels*distance/(distance-(depth*forward+h*up)*(1-plan));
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
  const [roofX,roofY]=project(x,1.025,z);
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
   <text x={roofX} y={roofY+6} fill={main?'white':ink} fontFamily={mono} fontSize="17" textAnchor="middle" opacity={plan}>0{id}</text>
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
export {paper,ink,blue,red,mono,mix,cut,ease,each,World};
