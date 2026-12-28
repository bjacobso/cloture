import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {measure,run} from "./action-cost.mjs";

const lib=readFileSync("bench/do-library.lisp","utf8");
const forms=[
  "(run-effect (do! [] (succeed 42)))",
  "(run-effect (do! [x (succeed 40) y (succeed (+ x 1))] (succeed (+ y 1))))",
  "(run-effect (let [x 41] (do! [x (succeed (+ x 1))] (succeed x))))",
  "(run-effect (do! [x (succeed 41) x (succeed (+ x 1))] (succeed x)))",
  "(error Missing Int) (run-effect (catch (do! [x (fail (Missing 1))] (succeed (quot 1 0))) (Missing e) (succeed 42)))",
  "(service A (signature read (-> Int (Effect Int)))) (run-effect (provide {:A.read (fn [x] (+ x 1))} (do! [x (A.read 40)] (A.read x))))"
];
for(const useLibrary of [false,true]){
  const source=s=>useLibrary?lib+s.replaceAll("do!","then!"):s;
  const cases=forms.map((s,i)=>({id:String(i),source:source(s)}));
  for(const {source} of cases) assert.equal(run(source),"42");
  const {results}=JSON.parse(execFileSync(process.execPath,["conformance/blood.mjs","native"],{
    input:JSON.stringify({version:"forma/2-draft.1",cases}),timeout:10000}));
  assert.equal(results.length,cases.length);
  for(const {actual} of results) assert.deepEqual(actual,{type:"Int",value:"42"});
  const bad=source("(run-effect (do! [x (succeed 40)] (succeed (quot x 0))))");
  const lines=bad.split("\n");
  assert.throws(()=>run(bad),e=>e.message.startsWith(`input:${lines.length}:${lines.at(-1).indexOf("(quot")+1}: division by zero`));
  measure(useLibrary?"macro":"built-in",source(forms[1]));
}
assert.throws(()=>run(lib+"(then! [x] (succeed 42))"),/expected name\/action pairs/);
assert.throws(()=>run("(F#bind (succeed 42) succeed)"),/reserved internal name/);
assert.equal(run("(macro (do! xs b) `(succeed 99)) (run-effect (do! [] (succeed 42)))"),"42");
const chain=`(run-effect (do! [${Array.from({length:20},(_,i)=>`x${i} (succeed 1)`).join(" ")}] (succeed 42)))`;
assert.equal(run(chain),"42");
assert.throws(()=>run(lib+chain.replace("do!","then!")),/computation failed: .*depth limit/);
console.log("Six sequences matched on native and Wasm; do! lowers before template dispatch");
