import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
const cli = command => execFileSync("./forma", [command, "examples/expenses/journeys.lisp"],
  {cwd, encoding:"utf8"});
cli("check");
const {format, value: cases} = JSON.parse(cli("emit-json"));
assert.equal(format, "forma-data/v1");
assert.ok(Array.isArray(cases) && cases.length >= 16);
assert.equal(new Set(cases.map(c => c.name)).size, cases.length);
const totals = new Map();
for (const {name, input, expected} of cases) {
  assert.ok(name && Array.isArray(input.lines) && typeof input.raw === "string");
  assert.ok(expected.decision && Array.isArray(expected.reasons));
  assert.equal(typeof expected.approver, "string");
  for (const reason of new Set(expected.reasons))
    totals.set(reason,(totals.get(reason) ?? 0)+1);
  console.log(`unimplemented: ${name}`);
}
const tally = JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/reasons.lisp"],
  {cwd,encoding:"utf8"}));
assert.equal(tally.format,"forma-data/v1");
assert.deepEqual(tally.value,[...totals].map(([key,value])=>({key,value})).sort((a,b)=>b.value-a.value));
const summary = JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/summary.lisp"],
  {cwd,encoding:"utf8"}));
assert.deepEqual(summary.value,{person:"ana",amount:"14.50",date:"1970-04-10"});
console.log(`${cases.length} checked journeys, ${cases.length} unimplemented`);
