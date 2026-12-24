// Compare equivalent Forma programs on one warm Wasm instance per mode.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {load} from "./wasm.mjs";

const direct = readFileSync("examples/direct-effects.lisp","utf8");
const explicit = direct.replace(/\(effect\s+\(let \[value[\s\S]*?(?=\n\n\(define read-local)/,
  `(do! [value (Store.read id)]
     (if save (Store.write (+ value 2)) (succeed value))))`);
assert.notEqual(direct,explicit);
for (const operation of ["eval","run"]) {
  const run = await load(readFileSync(operation === "eval" ? "build/forma.wasm" : "build/forma-api.wasm"),operation);
  const samples = {direct:[],explicit:[]};
  for (let batch=0; batch<12; batch++) {
    for (const [key,source] of Object.entries({direct,explicit})) {
      const start = performance.now();
      for (let i=0; i<100; i++) assert.equal(run(source),"[42 40 -1]");
      if (batch>=3) samples[key].push((performance.now()-start)*10);
    }
  }
  const median = xs => xs.sort((a,b)=>a-b)[4].toFixed(2);
  console.log(operation,"µs/program",{direct:median(samples.direct),do:median(samples.explicit)});
}
