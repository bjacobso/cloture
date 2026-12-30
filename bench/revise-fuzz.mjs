import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import {createSession, FormaError} from "../wasm/session.mjs";
import {sequence} from "./samples.mjs";
import {random} from "./programs.mjs";

const {values} = parseArgs({options:{
  seed:{type:"string",default:"1"}, count:{type:"string",default:"1000"}
}});
const seed = Number(values.seed), count = Number(values.count);
if ((seed >>> 0) !== seed || !Number.isSafeInteger(count) || count < 1) throw Error("Invalid seed or count");
const rand = random(seed);
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));

function attempt(fn) {
  try { return [fn(),null]; }
  catch (e) {
    if (!(e instanceof FormaError) || !e.diagnostic) throw e;
    return [null,e.diagnostic];
  }
}
const observe = (s,expr) => [s.inspect("query",expr),s.probe("query",expr)];
const stats = new Map();
async function verify(steps, native) {
  const live = await createSession(module);
  let active, oracle;
  try {
    for (const [i,{kind,source,expr}] of steps.entries()) {
      const clean = await createSession(module);
      try {
        const [,expected] = attempt(() => clean.load("app",source));
        const [report,actual] = attempt(() => live.revise("app",source));
        assert.deepEqual(actual,expected);
        if (!actual) {
          active = expr;
          oracle = observe(clean,expr);
        }
        assert.deepEqual(observe(live,active),oracle);
        assert.deepEqual([report,actual,oracle],native[i]);
        if (kind === "initial") continue;
        const row = stats.get(kind) ?? {accepted:0,rejected:0,reused:0,total:0};
        stats.set(kind,row);
        if (actual) { row.rejected++; continue; }
        const match = /reused (\d+), rechecked (\d+)/.exec(report);
        assert.ok(match,report);
        row.accepted++;
        row.reused += Number(match[1]);
        row.total += Number(match[1]) + Number(match[2]);
      } finally { clean.dispose(); }
    }
  } finally { live.dispose(); }
}

for (let start=0; start<count; start+=50) {
  const batch = Array.from({length:Math.min(50,count-start)},()=>sequence(rand));
  const p = spawnSync("python3",["bench/revise-native.py"],{
    input:JSON.stringify(batch),encoding:"utf8",maxBuffer:16<<20
  });
  if (p.status !== 0) throw p.error ?? Error(`Seed ${seed}, batch ${start}: ${p.stderr}`);
  const results = JSON.parse(p.stdout);
  for (const [i,steps] of batch.entries()) {
    try { await verify(steps,results[i]); }
    catch (e) { console.error({seed,sequence:start+i,steps}); throw e; }
  }
}
console.log("kind accepted rejected reused total rate");
for (const [kind,r] of stats)
  console.log(kind,r.accepted,r.rejected,r.reused,r.total,r.total ? `${(100*r.reused/r.total).toFixed(2)}%` : "n/a");
console.log(`${count} sequences agreed on native and Wasm, seed ${seed}`);
