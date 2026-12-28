import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {batch} from "../examples/expenses/batch.mjs";
import {reviewFiles} from "../experiments/web/review-files.mjs";
import {createSession} from "../wasm/session.mjs";

const size=25, count=10000, today=100;
const entry="examples/expenses/throughput.lisp";
const project={format:"forma-source/v1",entry:`/${entry}`,preludes:[],
  files:[entry,...reviewFiles].map(path=>({path:`/${path}`,source:readFileSync(path,"utf8")}))};
const baseline=process.argv.includes("--baseline");
if(baseline) project.files.find(f=>f.path==="/preludes/text.lisp").source=
  execFileSync("git",["show","2f0e162:preludes/text.lisp"],{encoding:"utf8",timeout:5000,stdio:["ignore","pipe","inherit"]});
const {text,inputs}=batch(count,1);
const [header,...lines]=text.split("\n");
const part=(start,n)=>[header,...lines.slice(start,start+n)].join("\n");
const chunks=Array.from({length:count/size},(_,i)=>part(i*size,size));
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const log=(name,{seconds,rss,report})=>console.log(name,seconds.toFixed(3),"s",
  Math.round(count/seconds),"lines/s", (rss/2**20).toFixed(1),"MiB peak RSS", report);
try {
  session.project(project);
  const zero=session.call("zero");
  const run=(s,prior=zero,limits={})=>session.call("process-batch",[s,today,prior],limits);
  let report=zero;
  const start=performance.now();
  for(const s of chunks) report=run(s,report);
  log("Wasm",{seconds:(performance.now()-start)/1000,rss:process.resourceUsage().maxRSS*1024,report});
  assert.equal(report.errors,0);
  assert.equal(report.approved+report.rejected+report.review+report.missing,count);
  const approved=inputs.map(x=>x.lines[0]).filter(r=>r.category==="meal"&&r.cents<=5000&&
    r.day<=today&&(r.cents<2000||r.receipt==="yes"));
  assert.equal(report.approved,approved.length);
  assert.equal(report.cents,approved.reduce((sum,r)=>sum+r.cents,0));
  assert.deepEqual(report,{approved:2139,rejected:4708,review:1414,missing:1739,errors:0,cents:4479017});
  const checks=[];
  function verify(text,limits,error="") {
    const native=Object.fromEntries(Object.entries(limits).map(([k,v])=>[k.replace("Bytes","_bytes"),v]));
    checks.push({text,limits:native,error});
    if(error) assert.throws(()=>run(text,zero,limits),e=>e.message.includes(error));
    else run(text,zero,limits);
  }
  function fits(text,limits,error) {
    try { run(text,zero,limits); return true; }
    catch(e) { if(!e.message.includes(error)) throw e; return false; }
  }
  let lo=0,hi=count;
  while(hi-lo>1) {
    const n=(lo+hi)>>1;
    if(fits(part(0,n),{},"budget exhausted")) lo=n; else hi=n;
  }
  verify(part(0,lo),{});
  assert.ok(lo>=(baseline?60:67),`seeded prefix regressed to ${lo} records`);
  verify(part(0,hi),{},"memory budget");
  verify(text,{},"memory budget");
  console.log("Default single-call prefix:",lo,"pass,",hi,"and",count,"exhaust memory");
  for(const [key,max,reason] of [["steps",1e6,"step budget"],["memoryBytes",64<<20,"memory budget"],
                                 ["temporaryBytes",64<<20,"temporary allocation"]]) {
    let low=0,high=max;
    while(high-low>1) {
      const mid=(low+high)>>1;
      if(fits(chunks[0],{[key]:mid},reason)) high=mid; else low=mid;
    }
    verify(chunks[0],{[key]:high});
    verify(chunks[0],{[key]:low},reason);
    console.log(`First ${size} rows: ${key} ${high}`);
  }
  const native=JSON.parse(execFileSync("python3",["bench/expense-batch.py"],{
    input:JSON.stringify({project,chunks,today,checks}),encoding:"utf8",timeout:180000}));
  assert.deepEqual(native.report,report);
  log("Native",native);
  for(const name of ["scan-count","import-count","process-batch"]) {
    const t=performance.now();
    for(const s of chunks.slice(0,40)) {
      if(name==="process-batch") run(s);
      else assert.equal(session.call(name,[s]),size);
    }
    console.log("Wasm cumulative",name,(performance.now()-t).toFixed(1),"ms / 1000 lines");
  }
  // Isolate money, date and integer parsing on the same unquoted generator rows.
  const source=["money","days","text"].map((name,i)=>
    `(import "./preludes/${name}.lisp" [${["parse-money","parse-day","parse-int"][i]}])`).join("\n");
  const parsers=["parse-money","parse-day","parse-int"];
  const calls=parsers.map((name,i)=>`(define stage${i} [xs] (count (map ${name} xs)))`).join("\n");
  session.project({...project,entry:"/profile",files:[...project.files,{path:"/profile",source:source+"\n"+calls}]});
  const rows=lines.slice(0,1000).map(r=>r.split(";"));
  for(const [i,name] of parsers.entries()) {
    const data=rows.map(r=>i===0?r[2]:i===1?r[3]:r[2].replace(".",""));
    const t=performance.now();
    for(let j=0;j<data.length;j+=size)
      assert.equal(session.call(`stage${i}`,[data.slice(j,j+size)]),size);
    console.log("Wasm isolated",name,(performance.now()-t).toFixed(1),"ms / 1000 values");
  }
} finally { session.dispose(); }
