// Reproduce the historical EV-8 experiment even after adding new fixtures.
import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {isDeepStrictEqual} from "node:util";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const adapter = "conformance/cleanroom.mjs";
const revision = "121f243";
const snapshot = path => execFileSync("git",["show",`${revision}:${path}`]);
const {version,cases} = JSON.parse(snapshot("conformance/cases.json"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
console.log("SPEC.md",digest(snapshot("SPEC.md")));
console.log(adapter,digest(readFileSync(adapter)));
const input = JSON.stringify({version,cases:cases.map(({id,source,trace})=>({id,source,trace}))});
const response = JSON.parse(execFileSync(process.execPath,[adapter],{input,timeout:30000,maxBuffer:8<<20}));
assert.equal(response.version,version);
const results = new Map(response.results.map(({id,actual})=>[id,actual]));
assert.equal(results.size,cases.length);
assert.equal(response.results.length,cases.length);
const misses = {};
for (const {id,expect} of cases) {
  assert.ok(results.has(id),id);
  const actual = results.get(id);
  if (isDeepStrictEqual(expect,actual)) continue;
  const category = expect.phase && actual?.code===expect.code && actual.phase===expect.phase
    ? "location or trace" : expect.phase ? "other rejection mismatch" : "success mismatch";
  (misses[category]??=[]).push(id);
}
for (const [category,ids] of Object.entries(misses)) console.log(category,ids.length,ids.join(", "));
const passed = cases.length-Object.values(misses).flat().length;
console.log(`${version} ${response.implementation}: ${passed}/${cases.length} (${(100*passed/cases.length).toFixed(1)}%)`);
assert.equal(digest(readFileSync(adapter)),"bb7ad0c3cd0c9f9eb85d586851a4b53b62b7fabef705040701e6fcea810c46e7");
assert.equal(passed,171);
