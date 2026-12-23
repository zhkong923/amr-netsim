// Run real page logic against the actual HTTP test's saved C++ artifacts.
// DOM/Canvas stub tests state and interaction, not browser layout.
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const html=fs.readFileSync(process.argv[2],"utf8"),dir=process.argv[3],id=path.basename(dir);
const state=JSON.parse(fs.readFileSync(path.join(dir,"status.json"),"utf8"));
class Element {
 constructor(){this.value="";this.textContent="";this.className="";this.children=[];this.style={};this.dataset={};this.hidden=false;this.classList={toggle:(c,v)=>{if(c==="hidden")this.hidden=v},add:()=>{}}}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 getBoundingClientRect(){return {width:600,height:250,left:0,top:0}}
 getContext(){return new Proxy({}, {get:(t,k)=>t[k]||(()=>{}),set:(t,k,v)=>(t[k]=v,true)})}
}
const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
const $=k=>{assert(elements.has(k),"missing DOM id "+k);return elements.get(k)};
$("mode").value="condition";$("nodes").value="12";$("seed").value="42";
let submitted=null,fail=false,route="";
const fetch=async(url,opt)=>{
 if(url==="/api/study"){submitted=JSON.parse(opt.body);return {ok:!fail,json:async()=>fail?{error:"busy"}:{id,total:6}}}
 const prefix="/api/study/"+id;assert(url.startsWith(prefix));const suffix=url.slice(prefix.length+1);
 const content=fs.readFileSync(path.join(dir,suffix||"status.json"),"utf8");
 return {ok:true,json:async()=>JSON.parse(content),text:async()=>content}
};
const context={document:{getElementById:$,createElement:()=>new Element()},window:{devicePixelRatio:1,addEventListener(){}},history:{replaceState:(a,b,c)=>{route=c}},location:{search:""},URLSearchParams,fetch,setTimeout,console};
vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 $("compare").value="tight_margin";await $("start").onclick();assert.match($("message").textContent,/不同条件/);
 $("compare").value="tight_margin_open";await $("start").onclick();await flush();
 assert.equal(submitted.nodes,12);assert.equal(submitted.mode,"condition");assert.equal(route,"/experiments?job="+id);
 assert.equal($("rows").children.length,6);assert.equal($("progress-label").textContent,"实验完成");
 assert.match($("contrast").textContent,/百分点/);
 const delta=((state.rows[3].local_pdr-state.rows[0].local_pdr)*100).toFixed(2);
 assert($("contrast").textContent.includes("广播 +"+delta));
 assert(!$("detail").hidden);assert.equal($("node-rows").children.length,12);
 assert.match($("detail-title").textContent,/广播/);
 await $("rows").children[5].children.at(-1).children[0].onclick();
 assert.match($("detail-title").textContent,/可靠近邻单播/);
 assert.equal($("scene-link").href,"/api/study/"+id+"/case5/scene.amr");
 assert.equal($("cards").children[0].children[1].textContent,(state.rows[5].local_pdr*100).toFixed(2)+"%");
 $("node-rows").children[0].children[0].children[0].onclick();
 assert.match($("node-info").textContent,/机器人 .*近邻 PDR/);
 fail=true;await $("start").onclick();assert.equal($("message").textContent,"busy");assert(!$("start").disabled);
 console.log("study UI logic and real artifact binding passed");
})().catch(e=>{console.error(e);process.exitCode=1});
