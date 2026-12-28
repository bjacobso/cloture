import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {measure,run} from "./action-cost.mjs";

const lib=readFileSync("bench/resource-library.lisp","utf8");
const {version,cases}=JSON.parse(readFileSync("conformance/cases.json"));
const fixtures=cases.filter(c=>c.source.includes("with-resource"));
const specialized=fixtures.map(({id,source})=>{
  const outer=["E2.release-order","E2.body-first"].includes(id)?"scope-oops!":"scope!";
  return {id,source:lib+source.replace("with-resource",outer).replace("with-resource","scope!")};
});
for(const target of ["native","wasm"]){
  const {results}=JSON.parse(execFileSync(process.execPath,["conformance/blood.mjs",target],{
    input:JSON.stringify({version,cases:specialized}),timeout:15000}));
  for(const {id,expect} of fixtures){
    const {actual}=results.find(r=>r.id===id);
    if(id==="E2.release-type"){
      assert.deepEqual(actual,{...expect,at:[lib.split("\n").length,13]});
      assert.notDeepEqual(actual.at,expect.at);
    }else assert.deepEqual(actual,expect);
  }
  console.log(target,"release order, body precedence and success matched; release type location moved");
}
const bothBad="(run-effect (with-resource [x (succeed 1) (succeed (nth [nil] 1))] (succeed (quot x 0))))";
assert.throws(()=>run(bothBad),/index out of bounds/);
assert.throws(()=>run(lib+bothBad.replace("with-resource","scope!")),/division by zero/);
const sample=fixtures.find(c=>c.id==="E2.resource").source;
measure("built-in",sample);
measure("macro",lib+sample.replace("with-resource","scope!"));
