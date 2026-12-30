import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {readFileSync,writeFileSync,rmSync} from "node:fs";
import {compiled} from "./standalone.mjs";
import {load} from "./wasm.mjs";

const run = await load(await WebAssembly.compile(readFileSync("build/forma-api.wasm")),"run");
const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("FORMA_")));
const examples = [
  ["branch","(if false (nth [] 0) (+ 1 2))","3"],
  ["closure","(let [k 2 f (fn [x] (+ x k))] (f 5))","7"],
  ["recursion","(define sum [n] (if (= n 0) 0 (+ n (sum (- n 1)))))\n(sum 3)","6"],
  ["conj","(let [xs [1 2] ys (conj xs 3)] (+ (count xs) (nth ys 2)))","5"],
  ["assoc","(let [r {:n 1} s (assoc r :n 2)] (+ r.n s.n))","3"],
  ["shared","(let [v (conj [1] 2) w (conj [1] 2)] (= v v))","true"],
  ["distinct","(let [v (conj [1] 2) w (conj [1] 2)] (= v w))","true"],
  ["map","(map (fn [n] (+ n 1)) [1 2])","[2 3]"],
  ["match","(type T (Tagged (A Int) B))\n(match (A 7) (A x) x B 0)","7"],
  ["provider","(service S (signature op (-> Int (Effect Int))))\n(run-effect (provide {:S.op (fn [n] (+ n 1))} (S.op 4)))","5"]
];
function site(message,path) {
  assert.ok(message.startsWith(path+":"),message);
  const suffix = message.slice(path.length+1);
  assert.match(suffix,/^\d+:\d+: execution step budget exhausted$/);
  return suffix.split(": ")[0];
}
function probe(command,args,path,steps,expected) {
  const p = spawnSync(command,args,{encoding:"utf8",timeout:30000,env:{...env,FORMA_STEPS:String(steps)}});
  assert.ifError(p.error);
  if (p.status===0) {
    assert.equal(p.stdout,expected+"\n");
    assert.equal(p.stderr,"");
    return null;
  }
  assert.equal(p.status,1,p.stderr);
  assert.equal(p.stdout,"");
  return site(p.stderr.trimEnd(),path);
}
const traces = new Map();
for (const [label,source,expected] of examples) {
  compiled(source,(exe,path)=>{
    // Obtain the native trace first; the executable never sees the input.
    writeFileSync(path,source);
    const trace=[];
    do {
      assert.ok(trace.length<512,label);
      trace.push(probe("./forma",["run",path],path,trace.length,expected));
    } while (trace.at(-1)!==null);
    rmSync(path);
    for (const [steps,native] of trace.entries()) {
      let wasm=null;
      try { assert.equal(run(source,{steps}),expected); }
      catch (error) { wasm=site(error.message,"input"); }
      const standalone=probe(exe,[],path,steps,expected);
      assert.deepEqual({wasm,standalone},{wasm:native,standalone:native},`${label} at ${steps}: ${JSON.stringify({native,wasm,standalone})}`);
    }
    traces.set(label,trace);
    console.log(label,trace.length-1);
  });
}
assert.deepEqual(traces.get("shared"),traces.get("distinct"));
console.log(`${traces.size} programs, ${[...traces.values()].reduce((n,t)=>n+t.length,0)} limits agreed`);
