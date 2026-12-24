import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {load} from "./wasm.mjs";

// The single-source API has no module loader. Include all definitions
// in every measurement so initialization costs are visible.
const run = await load(readFileSync("build/forma-api.wasm"),"run");
const library = readFileSync("preludes/text.lisp","utf8").replace(/^\(export .*$/m,"");
for (const [expression,expected] of [
  ['(index-of "book train" "rain")',"6"],
  ['(split "a,,b," ",")','["a" "" "b" ""]'],
  ['(parse-int "15000")',"(Some 15000)"]
]) {
  const source = library + "\n" + expression;
  const cost = {};
  for (const [key,max] of Object.entries({steps:1e6,memoryBytes:64<<20})) {
    let low = -1, high = max;
    assert.equal(run(source,{[key]:high}),expected);
    while (low + 1 < high) {
      const mid = Math.floor((low+high)/2);
      try { assert.equal(run(source,{[key]:mid}),expected); high=mid; }
      catch (e) {
        if (!e.message.includes("budget exhausted")) throw e;
        low=mid;
      }
    }
    cost[key] = high;
  }
  console.log(expression,cost);
}
