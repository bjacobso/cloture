import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";
import {Workspace} from "../experiments/web/live.mjs";
import {deskSource} from "../examples/expenses/bundle.mjs";

const {name,source,modules} = deskSource();
const read = p=>readFileSync(p,"utf8");
const wasm = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open = ()=>new Workspace(()=>createSession(wasm),read("experiments/ui/ui.lisp"),name,"","",structuredClone(modules));
const app = open(), clean = open();
const policy = w=>w.modules.find(f=>f.path.endsWith("/policy.lisp"));
const text = read("examples/expenses/sample.txt");
const original = policy(app).source;
const lower = original.replace("5000 2500","3000 2500");
function edit(src,body=source) {
  const bundle = app.project(body);
  bundle.files = bundle.files.map(f=>f===policy(app)?{...f,source:src}:f);
  let model,rows;
  const report = app.session.reviseProject(bundle,call=>{
    model = call("replay-batch",[app.model]);
    rows = call("view",[model]);
  });
  console.log(report);
  assert.match(report,/reused graph; .*reused [1-9]\d*, rechecked [1-9]/);
  policy(app).source = src;
  Object.assign(app,{model,rows});
  return report;
}
try {
  await app.apply(source);
  app.update({target:"import",value:text});
  const before = app.model;
  assert.match(edit(lower),/policy.*enqueue.*replay-batch.*retained: .*decide"/);
  policy(clean).source = lower;
  await clean.apply(source);
  clean.update({target:"import",value:text});
  assert.deepEqual(app.model,clean.model);
  assert.deepEqual(app.rows,clean.rows);
  const changes = [];
  const errors = before.batch.errors.map(e=>e.line);
  let line = 1;
  for (const [i,item] of app.model.queue.entries()) {
    do { line++; } while (errors.includes(line));
    const prior = before.queue[i];
    if (item.status !== prior.status) changes.push([line,prior.status,item.status,item.reasons]);
  }
  console.log(changes);
  assert.deepEqual(changes,[17,31].map(n=>[n,"approved","rejected",["line-limit"]]));
  assert.throws(()=>edit(lower.replace("3000 2500","false 2500")),/expected Int/);
  assert.deepEqual(app.session.call("replay-batch",[before]),clean.model);
  edit(original);
  assert.deepEqual(app.model,before);
  edit(original,source.replace("Next page","More claims"));
  assert.equal(app.rows.find(r=>r.key==="next").label,"More claims");
} finally { app.session?.dispose(); clean.session?.dispose(); }
