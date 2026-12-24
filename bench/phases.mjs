// Blood permits namespace changes within a file. Check direct qualified
// dependencies in each section, including the compile-time evaluator bridge.
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";

const entries=new Map([
  ["checker","check_interruptible"],
  ["expander","expand_phase"],
  ["evaluator","execute_steps"],
]);
const found=new Set();
const exposed=new Set(),used=new Set();
const templates=readdirSync("scripts").filter(name=>name.endsWith(".blood.in")).map(name=>"scripts/"+name);
for (const file of [...readdirSync(".").filter(name=>/^\w+\.blood$/.test(name)),...templates]) {
  let phase;
  for (const [i,line] of readFileSync(file,"utf8").split("\n").entries()) {
    if (line.startsWith("namespace ")) {
      phase=line.trim().split(".")[1];
      continue;
    }
    if (line.trimStart().startsWith("//")) continue;
    const declaration=/^pub fn (\w+)\(/.exec(line);
    if (entries.has(phase) && declaration) exposed.add(`${phase}.${declaration[1]}`);
    if (line.startsWith(`pub fn ${entries.get(phase)}(`)) found.add(phase);
    for (const [,target,member] of line.matchAll(/\bforma\.(checker|expander|evaluator)\.(\w+)/g)) {
      if (target===phase) continue;
      used.add(`${target}.${member}`);
      if (!entries.has(phase)) continue;
      assert.ok(phase==="expander" && file==="compute.blood" && target==="evaluator" &&
        ["eval","closure"].includes(member),`${file}:${i+1}: ${phase} calls ${target}.${member}`);
    }
  }
}
assert.deepEqual(found,new Set(entries.keys()));
for (const name of exposed) assert.ok(used.has(name),`Make unused phase export private: ${name}`);
console.log("Blood: three phase entry points and direct dependencies checked");
