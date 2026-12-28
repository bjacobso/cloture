import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {measure,run} from "./action-cost.mjs";

const lib=readFileSync("bench/direct-library.lisp","utf8");
const {version,cases}=JSON.parse(readFileSync("conformance/cases.json"));
const fixtures=cases.filter(c=>["E2.await","E2.payload"].includes(c.id));
assert.equal(fixtures.length,2);
const candidate=s=>lib+s.replaceAll("(effect ","(direct! ").replaceAll("(await ","(await! ");
const examples=[
  "(run-effect (effect (+ (await (succeed 40)) (await (succeed 2)))))",
  "(run-effect (effect (if (await (succeed true)) 42 (quot 1 0))))",
  "(let [a (effect (quot 1 0))] 42)",
  "(run-effect (run-effect (effect (succeed 42))))",
  "(run-effect (effect (let [n (await (succeed 40))] (+ n 2))))",
  "(let [left 40] (run-effect (effect (+ (await (succeed 2)) left))))",
  "(run-effect (effect (+ (* 2 (await (succeed 20))) 2)))"
];
for(const s of examples)assert.equal(run(s),"42");
const tests=[...fixtures,...examples.map((source,i)=>({source,id:`direct${i}`,expect:{type:"Int",value:"42"}}))];
for(const target of ["native","wasm"]){
  const {results}=JSON.parse(execFileSync(process.execPath,["conformance/blood.mjs",target],{
    input:JSON.stringify({version,cases:tests.map(({source,id})=>({source:candidate(source),id}))}),timeout:15000}));
  assert.equal(results.length,tests.length);
  for(const {actual,id} of results)assert.deepEqual(actual,tests.find(t=>t.id===id).expect,id);
}
assert.throws(()=>run(lib+"(direct! (await (succeed 42)))"),/await requires an enclosing effect/);
const ordering="(run-effect (effect (+ (quot 1 0) (await (succeed (nth [1] 1))))))";
for(const s of [ordering,candidate(ordering)]){
  const lines=s.split("\n");
  const col=lines.at(-1).indexOf(s===ordering?"(quot":"(direct!")+1;
  assert.throws(()=>run(s),e=>e.message.startsWith(`input:${lines.length}:${col}: division by zero`));
}
const sample=fixtures.find(c=>c.id==="E2.await").source;
measure("built-in",sample);
measure("macro",candidate(sample));
console.log(`Two E2 fixtures and ${examples.length} direct-style probes passed on native and Wasm`);
