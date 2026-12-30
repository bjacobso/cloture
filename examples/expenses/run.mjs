import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "../../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {createSession} from "../../wasm/session.mjs";
import {fileURLToPath} from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(cwd);
if (process.argv[2] === "--report") {
  const report = JSON.parse(execFileSync("./forma",["emit-json",process.argv[3]],{encoding:"utf8"})).value;
  const failed = report.results.filter(r=>!r.passed).map(r=>r.name);
  assert.equal(report.failed,failed.length);
  console.log(JSON.stringify(failed));
  process.exit(failed.length ? 1 : 0);
}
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
}
const tally = JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/reasons.lisp"],
  {cwd,encoding:"utf8"}));
assert.equal(tally.format,"forma-data/v1");
assert.deepEqual(tally.value,[...totals].map(([key,value])=>({key,value})).sort((a,b)=>b.value-a.value));
const summary = JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/summary.lisp"],
  {cwd,encoding:"utf8"}));
assert.deepEqual(summary.value,{person:"ana",amount:"14.50",date:"1970-04-10"});
const entry = "examples/expenses/run.lisp";
const report = JSON.parse(execFileSync("./forma",["emit-json",entry],{encoding:"utf8"})).value;
assert.equal(report.failed,0);
assert.deepEqual(report.results,cases.map(({name,input,expected})=>{
  const [line] = input.lines;
  const totals = line ? [{key:line.category,value:input.prior+
    (expected.decision==="approved"?line.cents:0)}] : [];
  return {name,passed:true,expected,actual:{...expected,totals}};
}));
assert.match(execFileSync("./forma",["check","examples/expenses/decide.lisp"],{encoding:"utf8"}),
  /^decide : \(-> (?!.*Effect).*$/m);
const reference = execFileSync("./forma",["run",entry],{encoding:"utf8"});
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
const dir = mkdtempSync("build/journeys-");
try {
  const files = ["run","engine","decide","policy","journeys","import"].map(n=>`examples/expenses/${n}.lisp`)
    .concat(["org","expenses","dict","set","journeys","test","money","text","days","delimited"].map(n=>`preludes/${n}.lisp`));
  const project = {format:"forma-source/v1",entry:`/${entry}`,preludes:[],
    files:files.map(path=>({path:`/${path}`,source:readFileSync(path,"utf8")}))};
  assert.equal(session.project(project)+"\n",reference);
  project.files[0].source = '(import "engine.lisp" [evaluate configuration])\n'+project.files[0].source+
    "\n(define evaluate-line [line org totals] (evaluate (get (configuration) :categories) org line totals 100))";
  session.project(project);
  const {org} = JSON.parse(execFileSync("./forma",["emit-json","examples/expenses/show-policy.lisp"],{encoding:"utf8"})).value;
  const meal = cases[0].input.lines[0], prior = [{key:"travel",value:123}];
  const evaluate = line=>session.call("evaluate-line",[line,org,prior]);
  assert.deepEqual(evaluate(meal).totals,[...prior,{key:"meal",value:1450}]);
  assert.deepEqual(evaluate({...meal,cents:11000,receipt:"unknown"}).reasons,
    ["line-limit","receipt-unknown","monthly-cap"]);
  org.people[1].manager = "ana";
  assert.deepEqual(evaluate({...meal,category:"travel"}),
    {decision:"missing",reasons:["no-approver"],approver:"",totals:prior});
  for (const {path,source} of project.files.filter(f=>f.path.startsWith("/examples/"))) {
    writeFileSync(`${dir}/${path.split("/").at(-1)}`,path.endsWith("journeys.lisp") ?
      source.replace('1450 99 "no") approved','1450 99 "no") (outcome "rejected" [] "")') :
      readFileSync(path.slice(1)));
  }
  const changed = spawnSync(process.execPath,[process.argv[1],"--report",`${dir}/run.lisp`],{encoding:"utf8"});
  assert.equal(changed.status,1,changed.stderr);
  assert.deepEqual(JSON.parse(changed.stdout),["team lunch"]);
  if (process.argv.includes("--standalone")) {
    const exe = `${dir}/desk`;
    execFileSync("scripts/build-native",[exe,entry],{stdio:"inherit"});
    assert.equal(execFileSync(exe,{encoding:"utf8"}),reference);
  }
  console.log(`${cases.length} journeys passed, ${Buffer.byteLength(reference)} report bytes, one planted failure`);
} finally { session.dispose(); rmSync(dir,{recursive:true,force:true}); }
