import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";

const fixture = "examples/tests/smoke.lisp";
const original = readFileSync(fixture,"utf8");
const dir = mkdtempSync("build/test-prelude-");
const file = `${dir}/suite.lisp`;
function run(source, command="emit-json") {
  writeFileSync(file,source);
  const p = spawnSync("./forma",[command,file],{encoding:"utf8",timeout:5000,stdio:["ignore","pipe","pipe"]});
  assert.ifError(p.error);
  if (command==="check") {
    assert.equal(p.status,1,p.stdout);
    return p.stderr.split("\n")[0];
  }
  assert.equal(p.status,0,p.stderr);
  return JSON.parse(p.stdout).value;
}
try {
  for (const [name,count] of [["expenses",20],["money-days",9]]) {
    const source = readFileSync(`examples/tests/${name}.lisp`,"utf8")
      .replaceAll('"../expenses/', '"../../examples/expenses/');
    const rows = run(source);
    assert.equal(rows.length,count);
    assert.deepEqual(rows.filter(r=>!r.passed),[]);
    if (name==="expenses") {
      const changed = run(source.replace("actual.decision",'"rejected"'));
      assert.equal(changed[0].name,"team lunch");
      assert.equal(changed[0].passed,false);
      assert.equal(changed[0].actual,"rejected||");
      assert.equal(changed[0].expected,"approved||");
    } else {
      const changed = run(source.replace(":weekday 4",":weekday 5").replace("1,234.50","1234.50"));
      assert.deepEqual(changed.filter(r=>!r.passed).map(r=>r.name),["calendar","amount"]);
    }
  }
  const checks = run(original);
  assert.equal(checks.length,5);
  assert.ok(checks.every(r=>r.passed));
  const failed = run(original.replace("=> 3","=> 4")).filter(r=>!r.passed);
  assert.deepEqual(failed,[{suite:"arithmetic",name:"sum",site:`${file}:3:15`,
    expected:"4",actual:"3",passed:false,reference:""}]);
  const wrong = run(original.replace('digit" 2','digit" 3')).filter(r=>!r.passed);
  assert.deepEqual(wrong,[{suite:"arithmetic",name:"located error",site:`${file}:7:5`,
    expected:"bad digit at 3",actual:"bad digit at 2",passed:false,reference:""}]);
  assert.equal(run(original.replace("+ 1 2","+ 1 true"),"check"),`${file}:3:28: expected Int, got Bool`);
  assert.equal(run(original.replace("=>","!="),"check"),`${file}:3:31: syntax error: expected =>`);
  for (const body of ["",'(test "empty")','(cases "empty" [] (fn [n] (expect (+ n 1) => 1)))']) {
    const rows = run(`${original.split("\n")[0]}\n(suite "none" ${body})`);
    assert.equal(rows.length,1);
    assert.equal(rows[0].passed,false);
    assert.equal(rows[0].actual,"0");
  }
  console.log("34 checks passed; caught three domain faults, wrong value and offset, type and syntax errors, and three empty groups");
} finally { rmSync(dir,{recursive:true,force:true}); }
