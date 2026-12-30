import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {load} from "./wasm.mjs";

const library = readFileSync("bench/vector-library.lisp","utf8").trimEnd()+"\n";
const {version,cases} = JSON.parse(readFileSync("conformance/cases.json"));
const fixtures = cases.filter(c => c.id.startsWith("D2."));
fixtures.push(
  {id:"callback",source:"(map (fn [x] (quot 1 x)) [0])",expect:{phase:"run",code:"division-by-zero",at:[1,14]}},
  {id:"identity",source:"[(= map map) (= filter filter) (= reduce reduce)]",
    expect:{type:"(Vector Bool)",value:"[false false false]"}}
);
for (const command of [[process.execPath,"conformance/blood.mjs","native"],
  [process.execPath,"conformance/blood.mjs","wasm"],["python3","conformance/reference.py"]]) {
  const input = JSON.stringify({version,cases:fixtures.map(({id,source}) => ({id,source:library+source}))});
  const {implementation,results} = JSON.parse(execFileSync(command[0],command.slice(1),{input}));
  for (const {id,expect} of fixtures) {
    const {actual} = results.find(r => r.id === id);
    if (actual.at) actual.at[0] -= library.split("\n").length-1;
    assert.deepEqual(actual,expect,`${implementation} ${id}: ${JSON.stringify(actual)}`);
  }
  console.log(`${implementation}: ${fixtures.length-2} D2 fixtures, callback location and closure equality passed`);
}
const run = await load(readFileSync("build/forma-api.wasm"),"run");
const large = `(count (map (fn [x] x) [${"1 ".repeat(512)}]))`;
assert.equal(run(large),"512");
assert.throws(() => run(library+large),/memory budget exhausted/);
const source = `(reduce + 0 (map (fn [x] (* x x)) [${Array.from({length:100},(_,i) => i+1).join(" ")}]))`;
function threshold(program,key,hi) {
  let lo = -1;
  assert.equal(run(program,{[key]:hi}),"338350");
  while (lo+1 < hi) {
    const mid = Math.floor((lo+hi)/2);
    try { assert.equal(run(program,{[key]:mid}),"338350"); hi = mid; }
    catch (e) {
      if (!/budget|depth limit/.test(e.message)) throw e;
      lo = mid;
    }
  }
  return hi;
}
for (const prefix of ["",library]) {
  const label = prefix ? "library" : "primitive";
  const equality = run(prefix+fixtures.at(-1).source);
  assert.equal(equality,prefix ? "[false false false]" : "[true true true]");
  console.log(label,equality,Object.fromEntries(Object.entries({steps:1e6,depth:128,memoryBytes:64<<20})
    .map(([key,max]) => [key,threshold(prefix+source,key,max)])));
}
