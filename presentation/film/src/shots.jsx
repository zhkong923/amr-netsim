// Independent silent footage studies. The comparison page supplies the model.
// Inputs: silence, 5.1 s, scale to 1920x1080 after crop. Sources in footage.html.
// Turn4: ERC 215a at 27.9 s, crop=2112:1188:0:588.
// Load4: ERC 215a at 19.2 s, crop=2240:1260:376:592.
// Rack4: Pexels 4294436 at 2 s, full 16:9 frame.
import React from 'react';
import {AbsoluteFill,Composition,Freeze,OffthreadVideo,registerRoot,staticFile,useCurrentFrame} from 'remotion';
import '@fontsource-variable/inter';

function Shot({name}) {
  const frame=useCurrentFrame(), t=frame/30;
  function ease(start,duration){
    const x=Math.max(0,Math.min(1,(t-start)/duration));
    return x*x*x*(10+x*(6*x-15));
  }
  const label=(start,y,size,text)=>
    <text x="54" y={y+10*(1-ease(start,.75))} fontSize={size} opacity={ease(start,.75)}
      letterSpacing={-size*.035}>{text}</text>;
  return <AbsoluteFill style={{background:'#f6f6f3'}}>
    <AbsoluteFill style={{opacity:ease(.37,.9)}}>
      <Freeze frame={Math.min(frame,144)}>
        <OffthreadVideo muted src={staticFile('reference/'+name+'.mp4')}
          style={{width:'100%',height:'100%',filter:'saturate(.85)'}}/>
      </Freeze>
      <AbsoluteFill style={{background:'linear-gradient(90deg,rgba(10,18,30,.86),rgba(10,18,30,.64) 34%,transparent 67%)'}}/>
      <AbsoluteFill>
        <svg viewBox="0 0 960 540" fontFamily="Inter Variable" fill="white" fontWeight="560">
          {label(.67,185,38,'One broadcast.')}
          {label(1.52,235,38,'Eleven receivers.')}
          {label(2.48,302,19,'12-robot warehouse simulation')}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  </AbsoluteFill>;
}
registerRoot(()=><>{['Turn4','Load4','Rack4'].map(name=>
  <Composition key={name} id={name} component={Shot} defaultProps={{name}}
    width={1920} height={1080} fps={30} durationInFrames={225}/>
)}</>);
