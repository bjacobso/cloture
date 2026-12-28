import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {resolveReference} from "../scripts/test-references.mjs";
import live from "../examples/references/live.mjs";
import recorded from "../examples/references/recorded.mjs";

const file="examples/references/squares.lisp";
const rows=JSON.parse(execFileSync("./forma",["emit-json",file],{stdio:["ignore","pipe","pipe"]})).value;
assert.equal(rows.length,3);
for(const registry of [live,recorded]) {
  const used=new Map();
  for(const r of rows) assert.equal(resolveReference(r,registry,used).passed,true);
  assert.equal(used.get("square").split(" ")[0],registry===live?"live":"recorded");
}
assert.equal(resolveReference(rows[0],{square:()=>10},new Map()).passed,false);
for(const [registry,reason] of [
  [{},"unregistered reference"],
  [{square:{...recorded.square,rows:[[0,42]]}},"stale digest"],
  [{square:()=>({missing:undefined})},"cannot round-trip"],
  [{square:()=>Infinity},"outside the JSON reference range"]
]) {
  assert.throws(()=>resolveReference(rows[0],registry,new Map()),
    e=>e.message.startsWith(`${file}:6:7: reference square:`)&&e.message.includes(reason));
}
console.log("Live and recorded references matched; wrong result, missing name, stale table and lossy JSON detected");
