// Run real negative controls without modifying the working tree.
import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {cpSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const cwd = mkdtempSync(join(tmpdir(),"forma-gate-"));
function failsAt(stage, detail) {
  const run = spawnSync(process.execPath,["scripts/gate.mjs"],{cwd,encoding:"utf8"});
  assert.ifError(run.error);
  assert.ok(run.status > 0, run.stdout);
  assert.equal(run.stderr.split("\n")[0],`FAIL ${stage}`,run.stderr);
  assert.ok(run.stderr.includes(detail),run.stderr);
  console.log(`Rejected planted failure at ${stage}`);
}
try {
  for (const file of [...readdirSync(".").filter(f => f.endsWith(".blood")),
    "scripts","bench","conformance","wasm","examples","preludes","CORE.md","GOAL.md","SPEC.md"])
    cpSync(file,join(cwd,file),{recursive:true});
  const test = join(cwd,"negative.blood");
  writeFileSync(test,'namespace forma\ntest "gate sentinel" { assert false }\n');
  failsAt("blood test","gate sentinel");
  rmSync(test);
  const path = join(cwd,"conformance/cases.json");
  const fixtures = JSON.parse(readFileSync(path));
  const item = fixtures.cases.find(c => "value" in c.expect);
  item.expect.value = "deliberately wrong";
  writeFileSync(path,JSON.stringify(fixtures));
  failsAt("conformance native",item.id);
  fixtures.cases = fixtures.cases.filter(c => !c.id.startsWith("T2."));
  writeFileSync(path,JSON.stringify(fixtures));
  failsAt("fixture coverage","Coverage requires");
} finally { rmSync(cwd,{recursive:true,force:true}); }
