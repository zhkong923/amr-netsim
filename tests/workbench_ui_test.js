// Exercise actual editor application on a DOM/Canvas stub; not visual rendering.
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync(process.argv[2],"utf8"),preset=fs.readFileSync(process.argv[3],"utf8");
class Element{
 constructor(){this.value="";this.textContent="";this.className="";this.dataset={};this.listeners={};this.checked=false;this.style={};this.hidden=true;this.classList={contains:()=>this.hidden,toggle:(key,value)=>{this.hidden=value},remove:()=>{this.hidden=false}};}
 addEventListener(k,f){this.listeners[k]=f}getBoundingClientRect(){return{width:800,height:420,left:0,top:0}}
 getContext(){return new Proxy({}, {get:(t,k)=>t[k]||(()=>{}),set:(t,k,v)=>(t[k]=v,true)})}setPointerCapture(){}
 scrollIntoView(){}
}
const elements=new Map(),$=k=>{if(!elements.has(k))elements.set(k,new Element());return elements.get(k)};
const modes=["move","robot","rect"].map(mode=>{const e=new Element();e.dataset.mode=mode;return e});
$("parameter").value="seed";$("preset").value="crossing";
let submitted=null;
const context={document:{getElementById:$,querySelectorAll:()=>modes,createElement:()=>new Element()},window:{addEventListener(){}},
 devicePixelRatio:1,confirm:()=>true,fetch:async(url,options)=>url==="/api/run"?(submitted=options.body,{ok:true,json:async()=>({replay:"/runs/mock/replay.html",scenario:"/runs/mock/scenario.amr",nodes:4,events:43,summary:[{geometry_checks:50},{geometry_checks:20,intended_copies:43,received_copies:40,weak_copies:3}],log:"delivery_mismatches=0,same_schedule=1"})}):({ok:true,text:async()=>preset}),console};
vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
setImmediate(async()=>{
 assert.match($("scene-info").textContent,/3 台机器人/);
 // Spatial preview must not edit the real scenario; the original editor remains accessible.
 const initial=$("dsl").value;
 $("map").listeners.pointerdown({clientX:400,clientY:280,pointerId:1});
 assert.equal($("dsl").value,initial);
 assert.match($("view-note").textContent,/立体高度与车体图标仅为示意/);
 $("view-flat").onclick();
 assert.match($("view-note").textContent,/拖动机器人/);
 $("view-iso").onclick();
 modes[0].onclick();
 assert.match($("view-note").textContent,/拖动机器人/);
 $("access").value="1";$("access").onchange();
 assert.match($("dsl").value,/set dcf_idle_access 1/);
 $("access").value="0";$("access").onchange();
 assert.match($("dsl").value,/set dcf_idle_access 0/);
 const before=$("dsl").value;
 $("dsl").value=before.replace(/(robot 2 [^\n]+)/, "$1 8 20");
 $("dsl").listeners.input();
 // Drag the moving third robot one metre to the right; all waypoints shift.
 $("map").listeners.pointerdown({clientX:400,clientY:285.6,pointerId:1});
 $("map").listeners.pointermove({clientX:437.8,clientY:285.6,pointerId:1});
 $("map").listeners.pointerup();
 assert.match($("dsl").value,/robot 2 0.4 11 3 8 20/);
 assert.match($("dsl").value,/waypoint 2 4 13 7/);
 $("parameter").value="mobile_loss_db";$("value").value="18";$("apply-param").onclick();
 assert.match($("dsl").value,/set mobile_loss_db 18/);
 modes[1].onclick();$("map").listeners.pointerdown({clientX:400,clientY:200,pointerId:1});
 assert.match($("dsl").value,/robot 3 0.4/);
 modes[2].onclick();$("map").listeners.pointerdown({clientX:180,clientY:180});$("map").listeners.pointerdown({clientX:210,clientY:210});
 assert.equal($("dsl").value.split(/\n/).filter(x=>x.startsWith("rect ")).length,before.split(/\n/).filter(x=>x.startsWith("rect ")).length+1);
 $("source").value="3";$("destination").value="0";$("first").value="0";$("period").value="0.1";$("count").value="2";$("bytes").value="256";$("add-traffic").onclick();
 assert.match($("dsl").value,/traffic 3 0 0 0.1 2 256/);
 const pending=$("run").onclick();assert.equal($("factor").disabled,true);assert.equal($("access").disabled,true);
 await pending;assert.equal($("factor").disabled,false);assert.equal(submitted,$("dsl").value);assert.match($("run-state").textContent,/运行成功/);assert.equal($("replay").src,"/runs/mock/replay.html");assert.equal($("present").href,"/runs/mock/replay.html?present=1");
 assert.equal($("result").hidden,false);
 assert.match($("numbers").textContent,/50 → 20/);
 $("factor").value="-60";$("factor").onchange();
 assert.match($("dsl").value,/set sensitivity_dbm -60/);
 assert.equal($("result").hidden,true);
 $("dsl").value="bad";$("dsl").listeners.input();assert.match($("scene-info").textContent,/未知指令/);
 console.log("workbench UI logic smoke passed");
});
