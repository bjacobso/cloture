import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

// Keep process status in the host. The Forma runner only returns data.
if (process.argv[2] === "--report") {
  const report = JSON.parse(execFileSync("./forma",["emit-json",process.argv[3]],{encoding:"utf8"})).value;
  const failed = report.results.filter(r=>!r.passed).map(r=>r.name);
  assert.equal(report.failed,failed.length);
  console.log(JSON.stringify(failed));
  process.exit(failed.length ? 1 : 0);
}

const run = (op, file) => execFileSync("./forma", [op, `examples/expenses/${file}.lisp`], {encoding:"utf8"});
const data = file => JSON.parse(run("emit-json", file)).value;
run("check", "journeys");
const cases = data("journeys");
assert.deepEqual(data("summary"), {person:"ada", amount:"18.00", date:"2024-10-04"});
const report = data("run");
assert.equal(cases.length, 21);
assert.equal(new Set(cases.map(c => c.name)).size, cases.length);
assert.equal(report.failed,0,JSON.stringify(report.results.filter(r=>!r.passed)));
assert.deepEqual(report.results,cases.map(({name,input,expected}) => {
  const [line] = input.lines;
  const totals = line ? [{key:line.category,
    value:input.prior+(expected.decision === "approved" ? line.cents : 0)}] : [];
  return {name,passed:true,expected,actual:{...expected,next:expected.route[0]??"",totals}};
}));
assert.match(run("check","decide"),/^decide : \(-> (?!.*Effect).*$/m);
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
const read = path => readFileSync(path,"utf8");
const reference = run("run","run");
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
const dir = mkdtempSync("build/journeys-");
try {
  const files = ["run","decide","policy","journeys","import"].map(n=>`examples/expenses/${n}.lisp`)
    .concat(["org","expenses","dict","set","journeys","money","text","days","delimited"].map(n=>`preludes/${n}.lisp`));
  const project = {format:"forma-source/v1",entry:"/examples/expenses/run.lisp",preludes:[],
    files:files.map(path=>({path:`/${path}`,source:read(path)}))};
  assert.equal(session.project(project)+"\n",reference);
  const policy = data("policy");
  const meal = cases[0].input.lines[0];
  const totals = [{key:"travel",value:123}];
  // Import a callable name into the entry module via an ordinary wrapper.
  project.files[0].source += "\n(define evaluate-line [rules org line totals day] (decide rules org line totals day))";
  session.project(project);
  const evaluate = (line,org=policy.org) => session.call("evaluate-line",[policy.categories,org,line,totals,20000]);
  assert.deepEqual(evaluate(meal).totals,[...totals,{key:"meals",value:1800}]);
  const cycle = structuredClone(policy.org);
  cycle.people[1].manager = "ada";
  assert.deepEqual(evaluate({...meal,category:"travel"},cycle),
    {decision:"incomplete",reasons:["missing-reviewer"],route:[],next:"",totals});
  for (const file of files.filter(f=>f.startsWith("examples/"))) {
    const source = read(file);
    writeFileSync(`${dir}/${file.split("/").at(-1)}`,file.endsWith("journeys.lisp") ?
      source.replace('(result "approved"', '(result "rejected"') : source);
  }
  const changed = spawnSync(process.execPath,[process.argv[1],"--report",`${dir}/run.lisp`],{encoding:"utf8"});
  assert.equal(changed.status,1);
  assert.deepEqual(JSON.parse(changed.stdout),["small meal"]);
  if (process.argv[2] === "--standalone") {
    const exe = `${dir}/desk`;
    execFileSync("scripts/build-native",[exe,"examples/expenses/run.lisp"],{stdio:"inherit"});
    assert.equal(execFileSync(exe,{encoding:"utf8"}),reference);
  }
  console.log(`Expense desk: ${cases.length} passed, ${Buffer.byteLength(reference)} report bytes, one planted failure`);
} finally { session.dispose(); rmSync(dir,{recursive:true,force:true}); }
