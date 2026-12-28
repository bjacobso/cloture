import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {load} from "./wasm.mjs";
import {measure} from "./action-cost.mjs";

const lib=readFileSync("bench/form-library.lisp","utf8");
const {version,cases}=JSON.parse(readFileSync("conformance/cases.json"));
const fixtures=cases.filter(c=>c.id.startsWith("L1."));
// Reauthor the single-declaration fixtures; account for both edits when
// comparing the authored byte columns in these ASCII programs.
function derive(source){
  const [,key]=source.match(/^\(form \((\S+)/);
  const typed=source.replace("(form ","(macro ");
  if(!source.includes(":name Symbol")) return lib+typed;
  const call=typed.lastIndexOf(`(${key} `);
  assert.ok(call>typed.indexOf(":ir"));
  return lib+typed.slice(0,call)+"(named "+typed.slice(call+1);
}
for(const target of ["native","wasm"]){
  const {results}=JSON.parse(execFileSync(process.execPath,["conformance/blood.mjs",target],{
    input:JSON.stringify({version,cases:fixtures.map(({id,source})=>({id,source:derive(source)}))}),timeout:15000}));
  assert.equal(results.length,fixtures.length);
  for(const {id,actual} of results){
    const {source,expect}=fixtures.find(c=>c.id===id);
    if(actual.at){
      actual.at[0]-=lib.split("\n").length-1;
      if(actual.at[0]===1) actual.at[1]--;
      if(source.includes(":name Symbol")) actual.at[1]-="named ".length;
    }
    assert.deepEqual(actual,expect,id);
  }
}
const stock=fixtures.find(c=>c.id==="L1.builder").source;
const derived=derive(stock);
const trace=await load(readFileSync("build/forma-api.wasm"),"trace");
const frames=s=>JSON.parse(trace(s)).map(f=>f.name);
assert.deepEqual(frames(stock),["double"]);
assert.deepEqual(frames(derived),["named","double"]);
measure("stock",stock);
measure("derived",derived);
console.log(`${fixtures.length} reauthored L1 cases matched on native and Wasm`);
