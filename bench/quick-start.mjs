import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";

const readme=readFileSync("README.md","utf8");
const section=readme.split("## Start a REPL\n")[1].split("\n## ")[0];
const examples=[...section.matchAll(/```lisp\n([\s\S]*?)```/g)].map(m=>m[1]).join("");
const run=(args,input="")=>execFileSync("./forma",args,{input,encoding:"utf8",timeout:10000});
const output=run(["repl"],examples.replace(/^;.*$/gm,"")+":quit\n");
let start=0;
for(const [,expected] of examples.matchAll(/^; (.*)$/gm)) {
  const at=output.indexOf(expected,start);
  assert.ok(at>=0,`Missing ${expected} in ${output}`);
  start=at+expected.length;
}
const {value}=JSON.parse(run(["emit-json","examples/lending-explore.lisp"]));
assert.equal(value.checked,42);
assert.equal(value.changed,3);
assert.deepEqual(value.minimal,[{account:{borrowed:4,overdue:false,today:0},
  before:{reason:"approved",due:21},after:{reason:"limit",due:0}}]);
console.log("README: REPL transcript and lending witness passed");
