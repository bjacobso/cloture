import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import {createSession, FormaError} from "../wasm/session.mjs";
import {generate, random} from "./programs.mjs";

const {values} = parseArgs({options:{
  seed:{type:"string",default:"1"}, count:{type:"string",default:"1000"}
}});
const seed = Number(values.seed), count = Number(values.count);
if ((seed >>> 0) !== seed || !Number.isSafeInteger(count) || count < 1) throw Error("Invalid seed or count");
const rand = random(seed);
const rules = ["R1","B1","B2","N1","D1","D2","T3"];
const term = () => generate(rand,rules[rand(rules.length)],3).source;
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));

function sequence() {
  const n = rand(20);
  const steps = [];
  const declarations = {
    f:`${rand(2) ? "(signature f (-> Int Int)) " : ""}(define f [n] (+ n ${term()}))`,
    g:`(define g [n] (* ${rand(5)+1} (f n)))`,
    spare:`(define spare [f] (+ f ${term()}))`
  };
  const snapshot = (kind, defs) => steps.push({kind, source:Object.values(defs).join("\n"),
    expr:`[${Object.keys(defs).sort().map(key => defs[key].startsWith("(define extra (") ? key : `(${key} ${n})`).join(" ")}]`});
  snapshot("initial",declarations);
  const reject = rand(4) === 0;
  const replacement = {...declarations,f:reject ? "(define f [n] false)" : `(define f [n] (- n ${term()}))`};
  snapshot("replace",replacement);
  const accepted = reject ? declarations : replacement;
  const added = {...accepted,extra:rand(2) ? `(define extra [n] (+ (g n) ${term()}))` :
    `(define extra (+ (g ${n}) ${term()}))`};
  snapshot("add",added);
  const deleted = {...added};
  const key = ["spare","extra","f","g"][rand(4)];
  delete deleted[key];
  snapshot("delete",deleted);
  // Undo the last successful edit. Dropping f or g must reject, so in
  // those cases the last published edit was the addition.
  const current = key === "spare" || key === "extra" ? added : accepted;
  snapshot("undo",current);
  const entries = Object.entries(current);
  const first = rand(entries.length);
  const second = (first + 1 + rand(entries.length-1)) % entries.length;
  [entries[first],entries[second]] = [entries[second],entries[first]];
  snapshot("reorder",Object.fromEntries(entries));
  return steps;
}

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
  const batch = Array.from({length:Math.min(50,count-start)},sequence);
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
