import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";

const files = ["smoke","money-days","expenses"].map(name=>`examples/tests/${name}.lisp`);
function test(status,...args) {
  const p = spawnSync("./forma",["test",...args],{
    encoding:"utf8",timeout:10000,stdio:["ignore","pipe","pipe"]
  });
  assert.ifError(p.error);
  assert.equal(p.status,status,p.stdout+p.stderr);
  return p.stdout+p.stderr;
}
assert.match(test(0,...files),/34 expectations, 0 failed/);
assert.match(test(0,"--suite","money",...files),/5 expectations, 0 failed/);
assert.match(test(0,...files,"--test","team lunch"),/1 expectation, 0 failed/);
assert.match(test(1,"--suite","days","--test","sum",...files),/no matching expectations/);
assert.match(test(2,"--test"),/requires a name/);
assert.match(test(2),/usage:/);
const dir = mkdtempSync("build/test-cli-");
try {
  const file = `${dir}/fault.lisp`;
  const source = readFileSync(files[0],"utf8");
  writeFileSync(file,source.replace("=> 3","=> 4"));
  assert.ok(test(1,file,...files).includes(`${file}:3:15: FAIL arithmetic / sum: expected "4", actual "3"`));
  assert.match(test(0,file,"--test","double"),/2 expectations, 0 failed/);
  writeFileSync(file,source.replace("+ 1 2","+ 1 true"));
  assert.ok(test(1,file).includes(`${file}:3:28: expected Int, got Bool`));
  writeFileSync(file,"[42]");
  assert.match(test(1,file),/expected a vector of test results/);
  writeFileSync(file,"(filter (fn [n] false) [1])");
  assert.match(test(1,file,...files),/no expectations/);
} finally { rmSync(dir,{recursive:true,force:true}); }
console.log("Interpreter: 34 checks, exact selectors, failures, diagnostics and empty results verified");
