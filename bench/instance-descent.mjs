// Generate cycles in the class graph and force every edge by calling a method.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {load} from "./wasm.mjs";

const bytes=readFileSync("build/forma-api.wasm");
const check=await load(bytes,"check"), run=await load(bytes,"run");
const wrap=(n,f,x)=>{while(n-->0) x=f(x); return x;};
let cycles=0, rejected=0;
for(let width=1;width<=5;width++){
  const names=Array.from({length:width},(_,i)=>`C${i}`);
  const declarations=names.map((c,i)=>`(typeclass (${c} a) (signature m${i} (-> a Int)))
(instance (${c} Int) (define m${i} [n] n))`).join("\n");
  for(let layers=1;layers<=3;layers++){
    const head=wrap(layers,x=>`(Vector ${x})`,"a");
    const arg=wrap(layers,x=>`(first ${x})`,"xs");
    const rules=names.map((c,i)=>{
      const next=(i+1)%width;
      return `(instance (${c} ${head}) :where [(${names[next]} a)] (define m${i} [xs] (m${next} ${arg})))`;
    });
    const source=[declarations,...rules].join("\n");
    for(let depth=1;depth<=10;depth++){
      const input=wrap(depth*layers,x=>`[${x}]`,"42");
      assert.equal(run(`${source}\n(m0 ${input})`),"42");
      cycles++;
    }
    // Reconstructing the head would allow a same-size edge. Try each edge.
    for(let i=0;i<width;i++){
      const invalid=rules.with(i,rules[i].replace(" a)]",` ${head})]`));
      assert.throws(()=>check([declarations,...invalid].join("\n")),/invalid instance prerequisite/);
      rejected++;
    }
  }
}
// A smaller syntactic predicate can grow after substituting a large type for a.
for(let n=1;n<=12;n++){
  const head=wrap(n,x=>`(Vector ${x})`,"a");
  const bad=`(typeclass (Pair a b) (signature pair (-> a b Int)))
(instance (Pair ${head} b) :where [(Pair a a)] (define pair [xs y] 1))`;
  assert.throws(()=>check(bad),/nondecreasing instance prerequisite/);
  rejected++;
}
console.log(`${cycles} decreasing calls returned 42; ${rejected} constructed or duplicating prerequisites rejected`);
