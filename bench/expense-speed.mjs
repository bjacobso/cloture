import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {createSession} from "../wasm/session.mjs";
import {batch} from "../examples/expenses/batch.mjs";
import {library} from "../backends/blood/library.mjs";

const compiler=process.env.BLOOD??"blood", blood=compiler.includes("/")?resolve(compiler):compiler;
const read=path=>readFileSync(path,"utf8");
const cwd=resolve("build/library-loop");
mkdirSync(cwd,{recursive:true});
const {inputs}=batch();
const doc=JSON.parse(execFileSync("./forma",["emit-core","examples/expenses/engine.lisp"],{
  maxBuffer:16<<20,env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"}
}));
const source=library(doc,{},false,{jsonRows:true,direct:["assess","evaluate"]});
const typedBodies=source.slice(source.indexOf("priv fn typed"),source.indexOf("pub fn assess("));
assert.match(typedBodies,/priv fn typed\d+_\d+\(v\d+: Vec<Row\d+>, v\d+: Row\d+/);
assert.match(typedBodies,/\.(?:r#)?category\b/);
assert.doesNotMatch(typedBodies,/invoke_item|Map<|\.Record\(/);
const [,input,output]=source.match(/pub fn assess\(a0: (Row\d+)\) -> (Row\d+)/);
const template=read("bench/library-loop.blood.in")
  .replace("INPUT_TYPE",`engine.${input}`).replace("OUTPUT_TYPE",`engine.${output}`);
writeFileSync(`${cwd}/package.blood`,read("build/expense-host/package.blood"));
writeFileSync(`${cwd}/engine.blood`,source);
const engine=await import("../backends/effect/build/expense-engine/index.js");
const typed=JSON.parse(JSON.stringify(inputs),(_,x)=>typeof x==="number"?BigInt(x):x);
function report(label,ms){
  console.log(`${label}: ${ms.toFixed(1)} ms, ${Math.round(inputs.length*1000/ms)} lines/s`);
}
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const files=doc.modules.map(({path})=>({path:`/${path}`,source:read(path)}));
const entry="/examples/expenses/engine.lisp";
let expected;
try{
  session.project({format:"forma-source/v1",entry:"/examples/expenses/import.lisp",preludes:[],files});
  assert.deepEqual(session.call("import-batch",[batch(30).text]),
    {records:inputs.slice(0,30).map(x=>x.lines[0]),errors:[]});
  session.project({format:"forma-source/v1",entry,preludes:[],files});
  const start=performance.now();
  expected=inputs.map(x=>session.call("assess",[x]));
  report("Wasm interpreter including session calls",performance.now()-start);
}finally{session.dispose();}
const start=performance.now();
const results=typed.map(engine.assess);
const elapsed=performance.now()-start;
assert.deepEqual(JSON.parse(JSON.stringify(results,(_,x)=>typeof x==="bigint"?Number(x):x)),expected);
report("Node",elapsed);
writeFileSync(`${cwd}/main.blood`,template.replace("PLAIN","engine.assess(input)")
  .replace("METERED","engine.assess_with_limits(input, .Some(engine.Limits {}))"));
const exe=resolve(cwd,"measure");
execFileSync(blood,["build","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
const journeys=JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/journeys.lisp"])).value;
const reference=JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/run.lisp"])).value;
assert.ok(journeys.some(j=>!j.input.lines.length));
for(const name of ["plain","metered"]){
  const check=execFileSync(exe,{input:JSON.stringify({inputs:journeys.map(j=>j.input),metered:name==="metered"}),encoding:"utf8"});
  assert.deepEqual(JSON.parse(check.slice(check.indexOf("\n")+1)),reference.results.map(r=>r.actual));
  const stdin=JSON.stringify({inputs,metered:name==="metered"});
  const out=execFileSync(exe,{input:stdin,encoding:"utf8",maxBuffer:16<<20});
  const cut=out.indexOf("\n");
  assert.deepEqual(JSON.parse(out.slice(cut+1)),expected);
  report(`Blood ${name}`,Number(out.slice(0,cut))/1e6);
}
console.log(`${inputs.length} decisions matched, seed 1`);
