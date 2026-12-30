import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
import {sample,boundaries} from "./samples.mjs";
import {random} from "./programs.mjs";
import {load} from "./wasm.mjs";

const {values} = parseArgs({options:{
  seed:{type:"string",default:"1"}, count:{type:"string",default:"10000"}
}});
const seed = Number(values.seed), count = Number(values.count);
if (seed !== (seed >>> 0) || !Number.isSafeInteger(count) || count<1) throw Error("Invalid seed or count");
const rand = random(seed);
const module = await WebAssembly.compile(readFileSync("build/forma-api.wasm"));
const [check,run] = await Promise.all(["check","run"].map(op => load(module,op)));
function wasm(source) {
  let phase = "check";
  try {
    const type = check(source).split("\n").at(-1);
    phase = "run";
    return {type,value:run(source)};
  } catch (e) {
    if (!/^input:\d+:\d+: /.test(e.message)) throw e;
    return {phase,error:e.message};
  }
}
function classify(result) {
  if (result.phase === "check") return "rejected";
  if (result.phase === "run") {
    if (result.code) return result.code;
    const detail = result.error.replace(/^input:\d+:\d+: /,"");
    return new Map([["integer overflow","overflow"],["division by zero","division-by-zero"],
      ["index out of bounds","bounds"]]).get(detail) ?? result.error;
  }
  assert.equal(typeof result.value,"string");
  return "value";
}
const python = (file,data) => JSON.parse(execFileSync("python3",[file],{
  input:JSON.stringify(data),maxBuffer:16<<20
}));
const totals = {};
for (let start=0;start<count;start+=250) {
  const samples = Array.from({length:Math.min(count-start,250)},(_,i) => sample(rand,start+i)).flat();
  const native = python("bench/fuzz-native.py",samples.map(s=>s.source));
  const {results} = python("conformance/reference.py",{version:"forma/2-draft.1",
    cases:samples.map(({source},i) => ({id:String(i),source}))});
  assert.equal(native.length,samples.length);
  assert.equal(results.length,samples.length);
  for (const [i,{kind,source}] of samples.entries()) {
    assert.equal(results[i].id,String(i));
    if (kind === "mutant") assert.notEqual(source,samples[i-1].source);
    const observations = [native[i],wasm(source),results[i].actual];
    const outcomes = observations.map(classify);
    const expected = kind === "valid" ? ["value"] : kind === "mutant" ?
      ["rejected","value",...boundaries.map(([code])=>code)] : [kind];
    if (!outcomes.every(o=>expected.includes(o)) || new Set(outcomes).size !== 1)
      throw Error(JSON.stringify({seed,index:start+Math.floor(i/3),kind,source,observations}));
    if (outcomes[0] === "value") {
      assert.deepEqual(observations[0],observations[1],source);
      assert.deepEqual(observations[0],observations[2],source);
    }
    const key = `${kind}:${outcomes[0]}`;
    totals[key] = (totals[key] ?? 0)+1;
  }
}
console.log(JSON.stringify({seed,programs:3*count,totals}));
