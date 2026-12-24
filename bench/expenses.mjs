import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";

const run = (op, file) => execFileSync("./forma", [op, `examples/expenses/${file}.lisp`], {encoding:"utf8"});
const data = file => JSON.parse(run("emit-json", file)).value;
run("check", "journeys");
const cases = data("journeys");
assert.deepEqual(data("summary"), {person:"ada", amount:"18.00", date:"2024-10-04"});
const report = data("run");
assert.equal(cases.length, 21);
assert.equal(new Set(cases.map(c => c.name)).size, cases.length);
assert.deepEqual(report, {unimplemented:cases.length,
  results:cases.map(({name}) => ({name, status:"unimplemented"}))});
const reasons = cases.flatMap(c => c.expected.reasons);
const totals = new Map();
for (const c of cases) for (const key of new Set(c.expected.reasons))
  totals.set(key, (totals.get(key) ?? 0) + 1);
assert.deepEqual(data("reasons"), [...totals].map(([key,value]) => ({key,value}))
  .sort((a,b) => b.value - a.value));
for (const reason of ["unknown-person","unknown-category","nonpositive","future-day",
  "closed-project","line-limit","monthly-cap","missing-project","missing-receipt","invalid-amount"])
  assert.ok(reasons.includes(reason), reason);
assert.ok(cases.some(c => c.expected.route.length === 2));
assert.ok(cases.some(c => c.expected.decision === "empty" && !c.input.lines.length && !c.input.raw));
assert.ok(cases.some(c => c.input.raw.includes("€") && c.expected.decision === "invalid"));
run("check", "scan");
assert.deepEqual(data("scan"), cases.filter(c => c.input.raw).map(c => [...c.input.raw]));
console.log(`Expense desk: ${report.unimplemented} checked cases, all unimplemented`);
