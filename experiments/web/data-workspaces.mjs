import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {Workspace} from "./live.mjs";
import {createSession} from "../../wasm/session.mjs";

const read = path => readFileSync(path,"utf8");
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const ui = read("experiments/ui/ui.lisp");
const datasets = [
  ["examples/lending-ui",["preludes/lending"],{target:"late",value:""}],
  ["examples/expenses/desk",["examples/expenses/import","examples/expenses/decide","examples/expenses/policy",
    ...["money","days","text","delimited","dict","set","org","expenses"].map(n=>"preludes/"+n)],
    {target:"import",value:read("examples/expenses/sample.txt")}]
];
function open(name,paths=[]) {
  const modules = paths.map(n=>({path:`/${n}.lisp`,source:read(`${n}.lisp`)}));
  return new Workspace(()=>createSession(module),ui,name,"","",modules);
}
for (const [name,paths,event] of datasets) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const app = open(name,paths);
  try {
    if (process.argv[2]) {
      await app.apply(read(`${name}.lisp`));
      app.update(event);
      process.stdout.write(JSON.stringify({saved:await app.snapshot(),model:app.model,rows:app.rows}));
      continue;
    }
    const {saved,model,rows} = JSON.parse(execFileSync(process.execPath,[process.argv[1],name]));
    await app.restore(saved);
    assert.deepEqual(app.model,model);
    assert.deepEqual(app.rows,rows);
    if (event.target === "late") {
      assert.equal(app.rows[0].label,"overdue");
      app.update(event);
      assert.equal(app.rows[0].label,"approved");
    } else {
      assert.equal(app.model.batch.records.length,32);
      assert.equal(app.model.batch.errors.length,8);
      app.update({target:"search",value:"Rail"});
      assert.equal(app.model.query,"Rail");
      const record = app.model.batch.records[0];
      for (const unsafe of [()=>42,new Map(),app.session]) {
        record.project = unsafe;
        await assert.rejects(app.snapshot(),/model\.batch\.records\[0\]\.project/);
      }
      record.project = "open";
      app.model.query = true;
      await assert.rejects(app.snapshot(),/expected String/);
    }
    console.log(`${name}: fresh process restored model, view and next event`);
  } finally { app.session?.dispose(); }
}
if (!process.argv[2]) {
  const app = open("values"), resumed = open("values");
  try {
    await app.apply(`(define init [] {:limit 9223372036854775807 :kind :open :ratio 2.0 :items ["i" "7"]})
      (define view [m] [(heading "total" (str "" m.limit))])
      (define update [m event] m)`);
    const saved = await app.snapshot();
    assert.equal(JSON.parse(saved).format,"forma-workspace/v3");
    await resumed.restore(saved);
    assert.deepEqual(resumed.model,app.model);
    console.log("Large Int, keyword, whole Float and tag-shaped vector round-tripped");
  } finally { app.session?.dispose(); resumed.session?.dispose(); }
}
