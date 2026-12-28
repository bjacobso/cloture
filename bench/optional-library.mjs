import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {load} from "./wasm.mjs";
import {measure,run} from "./action-cost.mjs";

const lib=readFileSync("bench/optional-library.lisp","utf8");
const dynamic=await load(readFileSync("build/forma-api.wasm"),"eval");
const pairs=[
  ["(let [r (: {} {:n (Optional Int)})] (match r.n (Some n) n None 42))",
   "(let [r (: {:n (Absent)} {:n (Maybe Int)})] (or-else r.n 42))","42"],
  ["(let [r (: {:n 42} {:n (Optional Int)})] (match r.n (Some n) n None 0))",
   "(let [r (: {:n (Present 42)} {:n (Maybe Int)})] (or-else r.n 0))","42"],
  ["(nullable-or (: nil (Nullable Int)) 42)","(or-else (Absent) 42)","42"],
  ['(nullable-or (: "" (Nullable String)) "default")','(or-else (Present "") "default")','""'],
  ["(nullable-or (: false (Nullable Bool)) true)","(or-else (Present false) true)","false"],
  ["(nullable-or (: 0 (Nullable Int)) 42)","(or-else (Present 0) 42)","0"]
];
for(const [stock,explicit,value] of pairs){
  assert.equal(run(stock),value);
  assert.equal(run(lib+explicit),value);
  assert.equal(dynamic(lib+explicit),value);
}
for(const target of ["native","wasm"]){
  const cases=pairs.flatMap(([stock,explicit],i)=>[stock,lib+explicit].map((source,j)=>({id:`${i}/${j}`,source})));
  const {results}=JSON.parse(execFileSync(process.execPath,["conformance/blood.mjs",target],{
    input:JSON.stringify({version:"forma/2-draft.1",cases}),timeout:15000}));
  assert.equal(results.length,cases.length);
  for(let i=0;i<results.length;i+=2){
    assert.equal(results[i].actual.value,pairs[i/2][2]);
    assert.deepEqual(results[i].actual,results[i+1].actual);
  }
}
assert.throws(()=>dynamic(pairs[0][0]),/missing field :n/);
assert.throws(()=>run(lib+"(: {} {:n (Maybe Int)})"),/missing field :n/);
assert.throws(()=>run(lib+"(: {:n 42} {:n (Maybe Int)})"),/expected .*Maybe/);
assert.throws(()=>run(lib+"(or-else (Present 7) (quot 1 0))"),/division by zero/);
assert.throws(()=>run("(type (Optional a) (Tagged (Some a) None))"),/duplicate type Optional/);
assert.equal(run("(: nil (Nullable Int))"),"nil");
assert.equal(run(lib+"(Absent)"),"(Absent)");
measure("implicit",pairs[0][0]);
measure("explicit",lib+pairs[0][1]);
console.log("Six explicit translations matched on native and Wasm; omission needs contextual checking");
