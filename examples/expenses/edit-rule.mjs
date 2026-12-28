import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Workspace} from "../../experiments/web/live.mjs";
import {reviewFiles} from "../../experiments/web/review-files.mjs";
import {createSession} from "../../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const module=await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open=()=>new Workspace(()=>createSession(module),read("experiments/ui/ui.lisp"),"review","","",
  reviewFiles.map(path=>({path:`/${path}`,source:read(path)})));
const source=read("examples/expenses/review.lisp");
const limit=value=>source.replace("[configured] configured",`[configured] ${value}`);
const batch={target:"import",value:read("examples/expenses/sample.txt")};
const app=open(),clean=open();
try {
  await app.apply(source);
  app.update(batch);
  const before=app.rows, model=app.model;
  await app.apply(limit("1500"));
  console.log(app.report);
  assert.match(app.report,/reused graph; edited \/review.lisp; reused [1-9]\d*, rechecked/);
  const dirty=JSON.parse(app.report.match(/rechecked \d+: (\[.*?\])/)[1]);
  assert.deepEqual(dirty,["meal-limit","desk-rule","current-policy","describe-line","view","ui-check"]);
  console.log("Reused desk definitions:",app.outline.filter(f=>f.kind==="define"&&!dirty.includes(f.name)).map(f=>f.name).join(", "));
  assert.deepEqual(app.model,model);
  await clean.apply(limit("1500"));
  clean.update(batch);
  assert.deepEqual(app.rows,clean.rows);
  const label=(rows,key)=>rows.find(r=>r.key===key)?.label;
  const changed=model.queue.filter(r=>label(before,r.id)!==label(app.rows,r.id));
  assert.deepEqual(changed.map(r=>r.id),[1,6,7,11,13,14,17,20,23,29].map(i=>`line-${i}`));
  for(const {id} of changed) {
    assert.match(label(before,id),/meal .*approved$/);
    assert.match(label(app.rows,id),/rejected$/);
    assert.equal(label(app.rows,`why-${id}`),"line-limit");
    console.log(id,label(before,id),"→ rejected: line-limit");
  }
  const rows=app.rows;
  await assert.rejects(app.apply(limit('"bad"')),/Int|String/);
  assert.equal(app.rows,rows);
  assert.deepEqual(app.model,model);
  await app.move(-1);
  assert.deepEqual(app.rows,before);
  console.log("Undo:",app.report);
  const declaration=app.modules.find(f=>f.path.endsWith("/policy.lisp"));
  declaration.source=declaration.source.replace("5000 2000","1500 2000");
  await app.apply(source);
  console.log("Declaration:",app.report);
  assert.match(app.report,/rebuilt graph/);
  assert.deepEqual(app.rows,clean.rows);
} finally { app.session?.dispose(); clean.session?.dispose(); }
