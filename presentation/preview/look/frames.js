// Shared 960 × 540 artboard. All palettes use the same shot and data.
const themes = [
 ['A 工业研究','#151719','#f2f1ec','#ff682c','#66d4ed','#ff5848','#394349','#db5018','#087999','saturate(.67) contrast(1.09) sepia(.12)'],
 ['B 建筑极简','#f4f3ef','#171d26','#e34426','#174ac5','#c52319','#c6cdd3','#e34426','#174ac5','saturate(.4) brightness(1.16)'],
 ['C 电影科技','#090e23','#eff6ff','#b398ff','#42f4ea','#ff667d','#242952','#b398ff','#42f4ea','saturate(.88) contrast(1.12) hue-rotate(23deg) brightness(.76)']
];
const shots = [
 ['信号初现','两个端点在暗处建立联系。弧线只示意通信方向，画面不显示虚构读数。'],
 ['实拍调色','比较车身白色、地面反射和远处作业服的颜色。实拍只交代环境。'],
 ['虚实对位','拖动滑块检查前景车身、远处机器人和横梁。按实拍第 2 秒单帧描绘，尚未跟踪连续运动。'],
 ['链路建立','切入 crossing 场景俯视图。包 17 成功接收，第三台机器人即将横穿 10 m 链路。'],
 ['遮挡与丢包','包 18 发送时刻为 1.800144 s。接收功率降低 15 dB，低于门限 5 dB。包 18–21 均为弱信号，包 22 恢复。'],
 ['片名','用贯穿片名的水平链路呼应第一镜。'],
 ['算法原理','固定端点示例。间隙 0.4 m，移动速度上界 2 m/s。忽略数值余量，保守系数为 ½，约 100 ms 到期时仍有 0.2 m 间隙，下一次查询需重验。'],
 ['性能对照','作者 i7-13650HX，Release，200 台，二值损耗，近邻可靠单播，仿真 5 s。种子 42–44 各两次。每条线显示一次实测核心耗时，数字为六次中位数，倍率为六对基线耗时除以对应方法耗时的中位数。']
];
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
const path=(d,fill,stroke='none',width=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line=(d,c,w=1)=>path(d,'none',c,w);
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const text=(x,y,size,s,cls='',anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
const group=(x,y,s,content)=>`<g transform="translate(${x} ${y}) scale(${s})">${content}</g>`;
const hot='var(--hot)',link='var(--link)',ink='var(--ink)',bad='var(--bad)',bg='var(--bg)',wall='var(--wall)';

// Manual perspective landmarks on the Pexels frame, including the chassis and ceiling beam.
function factory(){
 const bay=rect(0,0,109,67,'#85929e')+rect(3,13,103,52,'#263340')+rect(7,24,95,4,'#a9b4bc')+
  rect(75,4,24,6,link)+repeat(5,i=>rect(5+i*19,36,16,23,'#53616d'));
 const cart=path('M0 0H41L83 3V78L42 83L0 80Z','#d7dfe4')+path('M41 0L83 3V78L42 83Z','#8897a3')+
 rect(2,12,37,43,'#253443')+rect(3,58,39,13,hot)+rect(1,73,42,7,'#202630')+rect(8,-4,8,4,link);
 return rect(0,0,960,540,'#93a2ae')+rect(0,0,960,192,'#36434f')+
 repeat(12,i=>line(`M${220+i*159} 0L${-42+i*15} 205`,'#d9e4eb',3))+
 repeat(7,i=>line(`M0 ${137+i*10}L960 ${-119+i*40}`,'#b5c7d1',2))+
 path('M0 86L716 163V181L0 121Z','#52616d')+rect(649,177,37,104,'#abbac1')+
 rect(0,275,960,265,'url(#floor)')+repeat(12,i=>line(`M420 238L${-1800+i*400} 540`,'#ffffff2a'))+
 repeat(8,i=>group(i*111-65,218,1,bay))+group(462,234,.78,cart)+group(667,229,1,cart)+
 path('M248 366L391 385L446 359L323 344Z','#18253266')+
 path('M255 220L376 217L422 220V362L375 371L255 362Z','#e7ebed')+
 path('M376 217L422 220V362L375 371Z','#a0aeb7')+
 path('M256 324L376 346L422 340V362L375 371L256 362Z','#485966')+
 path('M256 324L363 330V368L256 362Z','#8597a2')+
 line('M256 233L375 235L422 233M363 235V345M256 324L363 330','#6a7986',.75)+
 rect(258,221,28,13,'#293c51')+rect(259,325,4,22,hot)+rect(296,349,26,10,'#576672',4)+
 rect(335,204,5,14,'#283746')+rect(335,202,5,7,hot)+dot(378,254,2,'#223242')+dot(378,327,2,'#223242')+
 text(260,231,10,'0269','num signal');
}
function crossing(lost){
 const y=281+(lost?.399712:.59989)*72;
 const unit=(x,y,id,turn=0)=>group(x,y,1,`<g transform="rotate(${turn})">`+
  rect(-29,-23,66,55,'#0005',10)+rect(-32,-27,64,54,'#10151b',9)+
  rect(-30,-25,60,47,'#909ba1',8)+rect(-30,-25,60,43,'#e6e8e8',8)+
  rect(-28,-20,56,35,id===2?hot:'#b6c1ca',6)+rect(20,-13,6,21,'#253443',2)+
  rect(-26,-13,3,21,'#26313e',1)+dot(15,-17,2,'#34404c')+dot(15,12,2,'#34404c')+
  `<text transform="rotate(${-turn} -5 -2)" x="-6" y="4" font-size="19" class="num" text-anchor="middle" style="fill:#101315">0${id}</text></g>`);
 const color=lost?bad:link;
 return rect(0,0,960,540,'url(#grid)')+
 group(264,8,1,rect(5,8,446,89,'#0002')+rect(0,0,432,72,wall)+repeat(12,i=>
 group(i*36,0,1,rect(2,5,31,61,'#81909b55')+rect(7,5,2,61,'#fff2')+rect(19,10,10,4,'#fff5')))+
 rect(0,68,432,4,'#87919a'))+
 text(42,51,15,'CROSSING   /   SIM','num')+text(918,51,15,lost?'TX   1.800144 s':'TX   1.700055 s','num','end')+
 `<path d="M480 425V125" stroke="${hot}" stroke-dasharray="5 6" stroke-width="2"/>`+line('M472 138L480 124L488 138',hot,2)+
 line('M120 281H480',link,3)+
 (lost?`<path d="M481 281H840" stroke="${bad}" stroke-width="2" stroke-dasharray="6 7"/>`:
 line('M480 281H840',link,3))+repeat(4,i=>dot(280+i*9,281,1+i,link))+
 unit(120,281,0)+unit(840,281,1,180)+unit(480,y,2,-90)+
 text(120,344,16,'TX','num','middle')+text(840,344,16,'RX','num','middle')+
 line('M840 245V210L815 185H788',color,1.6)+dot(840,245,3,color)+
 text(600,143,15,lost?'#18   /   WEAK SIGNAL':'#17   /   RECEIVED','num')+
 text(595,201,60,lost?'−55':'−40',lost?'weak':'signal')+text(716,199,21,'dBm','num')+
 repeat(21,i=>rect(600+i*9,217,6,i===10?18:10,i<=(lost?5:20)?color:wall))+
 rect(692,211,2,25,ink)+text(690,254,13,'−50 limit','num','middle')+
 line('M120 461V477M120 469H445M515 469H840M840 461V477',ink)+text(480,475,16,'10 m','num','middle');
}
function signalTitle(title){
 const y=title?338:270;
 return repeat(2,i=>group(i?782:178,y,1,repeat(28,k=>
 `<circle r="${16+k*8}" fill="none" stroke="${link}" stroke-opacity="${(1-k/28)*(title?.13:.38)}" stroke-width="${k%5?0.6:1.6}"/>`)+dot(0,0,9,link)+dot(0,0,4,bg)))+
 line(`M186 ${y}H774`,link,1.4)+repeat(42,i=>rect(440+2*i,y-1,i/15,2,link))+
 dot(527,y,4,link)+(title?
 text(480,266,109,'AMR<tspan class="accent">Net</tspan>Sim','','middle')+
 text(480,396,21,'Dynamic obstruction in warehouse wireless networks','','middle'):
 text(178,315,14,'TX','num','middle')+text(782,315,14,'RX','num','middle'));
}
const $=s=>document.querySelector(s);
const params=new URLSearchParams(location.search);
let shot=Math.min(7,Math.max(0,(Number(params.get('shot'))||5)-1|0));
let mode=Math.max(0,['A','B','C','all'].indexOf(params.get('style')||'B'));
const slider=$('#wipe input');
const scrub=$('#scrub');
let progress=1,animation=0,renderers=[],duration=0;
function paint(){
 const {intro,run}=motionSpecs[shot-6];
 const ms=progress*duration-intro;
 const t=Math.max(0,Math.min(1,ms/run));
 for(const render of renderers)render(ms,t);
 scrub.value=Math.round(progress*1000);
 $('#elapsed').textContent=shot===6?Math.floor(100*t)+' ms':(9*t).toFixed(2)+' s';
}
function stop(){
 cancelAnimationFrame(animation);
 animation=0;
 $('#play').textContent=progress===1?'重新播放':'播放';
}
function play(){
 if(animation){stop();return}
 if(progress===1){
  // Fade the outgoing drawing over the first frame without resetting the layout.
  for(const svg of document.querySelectorAll('#art svg')){
   const previous=svg.cloneNode(true);
   previous.style.cssText+=';position:absolute;inset:0;pointer-events:none';
   previous.setAttribute('aria-hidden','true');
   previous.querySelector('defs').remove();
   svg.after(previous);
   const fade=previous.animate([{opacity:1},{opacity:0}],{duration:340,easing:'ease-in-out'});
   fade.onfinish=()=>previous.remove();
  }
  progress=0;
  paint();
 }
 const start=performance.now()-progress*duration;
 $('#play').textContent='暂停';
 function tick(now){
  progress=Math.min(1,Math.max(0,(now-start)/duration));
  paint();
  if(progress===1)stop();
  else animation=requestAnimationFrame(tick);
 }
 animation=requestAnimationFrame(tick);
}
scrub.oninput=()=>{progress=scrub.value/1000;stop();paint()};
$('#play').onclick=play;
slider.value=params.get('real')??44;
function frame(i){
 const [name,dark,light,accent,sig,loss,grey,a,b,grade]=themes[i];
 const paper=shot>=6&&i!==2;
 const vars=[paper?'#f6f6f2':dark,paper?'#181c21':light,paper?a:accent,paper?b:sig,loss,paper?'#dfe2e3':grey];
 const style=['bg','ink','hot','link','bad','wall'].map((v,k)=>'--'+v+':'+vars[k]).join(';');
 const photo=`<image href="look/floor.jpg" width="960" height="540" style="filter:${grade}"/>`;
 const width=slider.value*9.6;
 const art=[()=>signalTitle(false),()=>photo,()=>factory()+
 `<clipPath id="wipe${i}"><rect width="${width}" height="540"/></clipPath><g clip-path="url(#wipe${i})">${photo}</g>`+
 rect(width-1,0,2,540,'white'),()=>crossing(false),()=>crossing(true),()=>signalTitle(true),certificate,timing][shot]();
 return `<figure><svg viewBox="0 0 960 540" style="${style}" role="img" aria-label="${name} · ${shots[shot][0]}">
 <defs><pattern id="grid${i}" patternUnits="userSpaceOnUse" width="72" height="72" x="48" y="65">
 <path d="M72 0H0V72" stroke="${ink}" stroke-opacity=".12" fill="none"/></pattern>
 <linearGradient id="floor${i}" x2="0" y2="1"><stop stop-color="#8899a7"/><stop offset="1" stop-color="${wall}"/></linearGradient></defs>
 ${rect(0,0,960,540,bg)+art.replaceAll('#floor)', '#floor'+i+')').replaceAll('#grid)', '#grid'+i+')')}</svg>
 <figcaption>${name}　·　${vars[2]}　${vars[3]}</figcaption></figure>`;
}
function draw(){
 $('#art').classList.toggle('multi',mode===3);
 $('#motion').hidden=shot<6;
 progress=1;
 stop();
 $('#art').innerHTML=mode===3?[0,1,2].map(frame).join(''):frame(mode);
 renderers=[];
 if(shot>=6){
  const spec=motionSpecs[shot-6];
  duration=spec.intro+spec.run+spec.hold;
  renderers=[...document.querySelectorAll('#art svg')].map(svg=>bindMotion(svg,shot===6));
  paint();
 }
 $('#wipe').hidden=shot!==2;
 $('#note').textContent=shots[shot][1]+(shot===7?' 每组六条线按种子及重复号排列，端点对应实测耗时。播放用同一时钟重现耗时，不推算仿真内部进度。':shot===6?' 以速度上界匀速接近，放慢 50 倍展示。':'');
 $('#pos').textContent='0'+(shot+1)+' / 08　'+shots[shot][0];
 $('#copy').textContent='复制当前视图链接';
 for(const [sel,n] of [['aside',shot],['nav',mode]]){
  [...$(sel).children].forEach((el,j)=>el.setAttribute('aria-pressed',j===n));
 }
 const url=new URL(location.href);
 url.search=new URLSearchParams({shot:shot+1,style:['A','B','C','all'][mode],real:slider.value});
 try{history.replaceState(null,'',url)}catch{}
}
function add(parent,label,fn){
 const el=document.createElement('button');
 el.innerHTML=label;
 el.onclick=()=>{fn();draw()};
 $(parent).append(el);
}
themes.forEach(([name,...colors],i)=>add('nav','<span>'+colors.slice(2,5).map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>'+name,()=>mode=i));
add('nav','三版对比',()=>mode=3);
shots.forEach(([label],i)=>add('aside','<b>0'+(i+1)+'</b>'+label,()=>shot=i));
slider.oninput=draw;
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(location.href);$('#copy').textContent='已复制'}
 catch{window.prompt('复制链接',location.href)}
};
document.onkeydown=e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches("input"))return;
 if(['ArrowRight','ArrowLeft'].includes(e.key))shot=(shot+(e.key==='ArrowRight'?1:7))%8;
 else if(['a','b','c'].includes(e.key.toLowerCase()))mode='abc'.indexOf(e.key.toLowerCase());
 else if(e.key===' '&&!e.target.matches('button,a'))mode=mode===3?0:3;
 else return;
 e.preventDefault();draw();
 $('aside [aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'});
};
draw();
