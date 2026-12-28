import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Workspace} from "../../experiments/web/live.mjs";
import {createSession} from "../../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const module=await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const files=["import","decide","policy"].map(n=>`examples/expenses/${n}.lisp`)
  .concat(["delimited","days","money","text","dict","set","org","expenses"].map(n=>`preludes/${n}.lisp`));
const open=()=>new Workspace(()=>createSession(module),read("experiments/ui/ui.lisp"),"review","","",
  files.map(path=>({path:`/${path}`,source:read(path)})));
const app=open(), restored=open();
const send=(target,value="")=>app.update({target,value});
const label=key=>app.rows.find(r=>r.key===key)?.label;
try {
  await app.apply(read("examples/expenses/review.lisp"));
  send("import",read("examples/expenses/sample.txt"));
  assert.equal(label("total"),"Expenses: 32 · errors: 8");
  assert.equal(label("line-1"),"ana meal 18.00 · approved");
  assert.equal(label("line-2"),"sam travel 52.10 · review");
  assert.equal(label("why-line-3"),"receipt-required");
  send("search","SAM");
  assert.ok(!label("line-1")&&label("line-2"));
  send("status");
  assert.ok(app.rows.slice(5).every(r=>r.label.endsWith("review")));
  send("category");
  assert.equal(app.rows.length,5);
  send("category");
  assert.ok(label("line-2"));
  send("line-2");
  assert.equal(label("policy"),"Policy: review · lee");
  send("approve");
  assert.equal(app.model.selected,"line-2");
  send("note","Receipt checked");
  send("approve");
  assert.equal(app.model.queue[1].override,"approved");
  assert.equal(app.model.queue[1].note,"Receipt checked");
  send("summary");
  assert.equal(label("person-reviewer"),"reviewer: 52.10");
  assert.equal(label("category-travel"),"travel: 52.10");
  send("back");
  send("search","");
  send("category");
  send("status");
  send("status");
  send("line-3");
  assert.equal(label("reason"),"receipt-required");
  send("note","No receipt");
  send("reject");
  assert.equal(app.model.queue[2].override,"rejected");
  await restored.restore(await app.snapshot());
  assert.deepEqual(restored.model,app.model);
  assert.deepEqual(restored.rows,app.rows);
  console.log("32 expenses, search, both filters, reasons, approval, rejection, notes, totals and resume passed");
} finally { app.session?.dispose(); restored.session?.dispose(); }
