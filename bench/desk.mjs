import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";
import {Workspace} from "../experiments/web/live.mjs";

const read = path => readFileSync(path,"utf8");
const modules = ["examples/expenses/import","examples/expenses/decide","examples/expenses/policy",
  ...["money","days","text","delimited","dict","set","org","expenses"].map(n=>"preludes/"+n)]
  .map(n=>({path:`/${n}.lisp`,source:read(`${n}.lisp`)}));
const wasm = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open = () => new Workspace(()=>createSession(wasm),read("experiments/ui/ui.lisp"),
  "examples/expenses/desk","","",modules);
const app = open(), resumed = open();
const row = key => app.rows.find(r=>r.key===key);
function send(target,value="") {
  if (target !== "import") assert.ok(row(target),`missing ${target}: ${JSON.stringify(app.rows)}`);
  app.update({target,value});
}
try {
  await app.apply(read("examples/expenses/desk.lisp"));
  send("import",read("examples/expenses/sample.txt"));
  assert.equal(row("count").label,"32 claims · 8 import errors");
  assert.match(row("claim-3").label,/incomplete · missing-receipt/);
  send("next");
  assert.ok(row("claim-5"));
  send("search","Rail");
  assert.equal(row("count").label,"1 claims · 8 import errors");
  send("category");
  send("status");
  assert.equal(row("status").label,"Status: review");
  assert.equal(row("category").label,"Category: travel");
  send("claim-2");
  send("approve");
  assert.ok(row("note"),"empty note must not approve");
  send("note","ticket checked");
  send("approve");
  assert.equal(app.model.queue[1].status,"approved");
  assert.match(app.model.queue[1].note,/ticket checked/);
  send("search","");
  send("claim-5");
  assert.match(row("reviewer").label,/bea/);
  send("note","first review");
  send("approve");
  send("claim-5");
  assert.match(row("reviewer").label,/cy/);
  send("note","duplicate fare");
  send("reject");
  assert.equal(app.model.queue[4].status,"rejected");
  assert.match(app.model.queue[4].note,/first review.*duplicate fare/);
  send("totals");
  assert.match(row("by-category").label,/travel: 52.10/);
  assert.match(row("by-approver").label,/cy: 52.10/);
  await resumed.restore(await app.snapshot());
  assert.deepEqual(resumed.model,app.model);
  assert.deepEqual(resumed.rows,app.rows);
  send("back");
  resumed.update({target:"back",value:""});
  assert.deepEqual(resumed.rows,app.rows);
  console.log("Desk: import, paging, search, both filters, notes, handoff, approval, rejection, totals and restore passed");
} finally { app.session?.dispose(); resumed.session?.dispose(); }
