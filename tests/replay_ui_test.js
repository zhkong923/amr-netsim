// Dependency-free JS smoke test using a small DOM/canvas stub.
// This exercises the actual embedded application, not a real browser renderer.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(process.argv[2], "utf8");
const payload = html.match(/<script id="trace-data" type="application\/json">([\s\S]*?)<\/script>/)[1];
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const data = JSON.parse(payload);
class Element {
  constructor() {this.children=[];this.style={};this.dataset={};this.value="";this.textContent="";this.checked=false;this.listeners={};}
  append(...els){this.children.push(...els);}
  replaceChildren(...els){this.children=els;}
  setAttribute(){}
  addEventListener(name, fn){this.listeners[name]=fn;}
  getBoundingClientRect(){return {width:800,height:440,left:0,top:0};}
  getContext(){return new Proxy({}, {get:(t,k)=>t[k]||(()=>{}),set:(t,k,v)=>(t[k]=v,true)});}
}
const elements=new Map();
const document={getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},
  createElement(){return new Element();},createTextNode(s){return s;}};
const $=document.getElementById;
$("trace-data").textContent=payload;
$("focus").value="-1";$("outcome").value="-1";$("window").value="100000000";
$("speed").value="1";$("paths").checked=true;$("links").checked=true;
const frames=[];
const context={document,window:{devicePixelRatio:1,location:{search:process.argv[3]||""},addEventListener(){}},requestAnimationFrame:fn=>frames.push(fn)};
vm.createContext(context);
vm.runInContext(code,context);
function flush(){let n=0;while(frames.length){if(++n>20)throw Error("unexpected recursive animation");frames.shift()(n*16);}}
flush();
if(data.ack_enabled || data.neighbor) {
  assert.equal($("protocol-panel").style.display,"");
  const protocol=$("protocol-summary").children.map(x=>x.textContent).join(" ");
  if(data.ack_enabled) assert.match(protocol,/ACK成功/);
  if(data.neighbor) assert.match(protocol,/AoI/);
}
assert.equal($("nodes").textContent,data.robots.length.toLocaleString("en-US"));
if(process.argv[3]==="?present=1"){
 assert.equal($("page").className,"presentation");
 assert.equal($("link-scope").value,"packet");
 assert.ok(Number($("resolved").textContent.replace(/,/g,""))>0);
 $("presentation-toggle").onclick();flush();
 $("reset").onclick();flush();
}
assert.equal($("resolved").textContent,"0");
$("map-flat").onclick();flush();
assert.equal($("resolved").textContent,"0");
$("map-iso").onclick();flush();
assert.equal($("resolved").textContent,"0");
// The final outcome distribution stays independent of playback and filter state.
const distribution=$("outcome-list").children;
assert.equal(distribution.length,5);
for(let i=0;i<5;i++){
 const n=data.events.filter(e=>e[6]===i).length;
 assert.equal(distribution[i].children[2].textContent,n.toLocaleString("en-US"));
 assert.equal(distribution[i].children[1].children[0].style.width,(data.events.length?100*n/data.events.length:0)+"%");
}

const loss=data.events.find(e=>e[6]!==0);
if(loss){
 $("first-loss").onclick();flush();
 assert.equal($("selected-id").textContent,"包 #"+loss[3]);
 assert.ok($("signal").textContent.includes("#"+loss[3]+" · "));
 if(loss[10])assert.match($("signal").textContent,/移动有/);
}
$("seek").value=data.duration/1e6;$("seek").oninput();flush();
assert.equal($("resolved").textContent,data.events.length.toLocaleString("en-US"));
assert.equal($("received").textContent,data.events.filter(e=>e[6]===0).length.toLocaleString("en-US"));
// Seek to first transmitted event's completion and inspect its actual record.
const event=data.events.find(e=>e[1]!==null);
$("seek").value=event[0]/1e6;$("seek").oninput();flush();
const before=$("resolved").textContent;
$("presentation-toggle").onclick();flush();
assert.equal($("page").className,"presentation");
assert.equal($("link-scope").value,"packet");
assert.equal($("resolved").textContent,before);
assert.match($("packet-focus").textContent,/包 #/);
const at=event[0], latest=data.events.filter(e=>e[0]<=at&&e[0]>at-100000000&&e[1]!==null).at(-1);
const count=data.events.filter(e=>e[0]<=at&&e[0]>at-100000000&&e[3]===latest[3]&&e[4]===latest[4]&&e[1]===latest[1]).length;
assert.equal($("window-note").textContent,"历史链路 "+count+" 条");
$("presentation-toggle").onclick();flush();
assert.equal($("page").className,"");
assert.equal($("link-scope").value,"recent");
assert.equal($("resolved").textContent,before);
const row=$("event-table").children.find(r=>r.dataset.event!==undefined);
assert.ok(row);
row.listeners.click();flush();
assert.ok(!$("jump").disabled);
$("jump").onclick();flush();
assert.equal($("clock").textContent,(data.events[Number(row.dataset.event)][1]/1e9).toFixed(3)+" s");
$("clear").onclick();flush();assert.ok($("jump").disabled);
$("focus").value="0";$("outcome").value="0";$("focus").onchange();flush();
$("reset").onclick();flush();assert.equal($("resolved").textContent,"0");
console.log("replay UI logic smoke passed");
