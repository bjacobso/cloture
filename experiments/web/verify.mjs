import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Workspace, uiProject} from "./live.mjs";
import {execFileSync} from "node:child_process";
import {createSession} from "../../wasm/session.mjs";

const module = await WebAssembly.compile(await readFile("build/forma-session-v1.wasm"));
const read = name => readFile(`experiments/ui/${name}.lisp`, "utf8");
const sequence = await readFile("preludes/sequence.lisp", "utf8");
const textLibrary = await readFile("preludes/text.lisp","utf8");
const app = new Workspace(() => createSession(module), await read("ui"), "tasks", sequence, textLibrary);
const tasks = await read("tasks"), lamp = await read("light");
const project = uiProject("tasks", tasks, app.prelude, sequence, textLibrary);
const cli = execFileSync("./forma", ["project","call","-","init"],
  {input:JSON.stringify(project), encoding:"utf8"}).trim();
const linked = await createSession(module);
try {
  linked.project(project);
  assert.equal(linked.probe("test","(init)"), cli);
  assert.equal(linked.probe("test","(take 0 [1 2])"), "[]");
  assert.equal(linked.probe("test","(drop 2 [1 2])"), "[]");
  assert.equal(linked.probe("test","(empty? [])"), "true");
  assert.throws(() => linked.project(project, {parseNodes:1}), /budget/);
  assert.equal(linked.probe("test","(init)"), cli);
  const shop = JSON.parse(await readFile("examples/shop.json"));
  assert.equal(linked.project(shop), "18");
  shop.files[1].source = "(export twice) (define secret 3) (define twice [x] (* secret x))";
  assert.equal(linked.project(shop), "22");
  for (const [source, pattern] of [
    ['(import "./lib/math.lisp" [secret])', /does not export/],
    ['(import "./missing" [x])', /cannot read/],
    ['(import "./shop.lisp" [price])', /import cycle/]
  ]) {
    shop.files[2].source = source;
    assert.throws(() => linked.project(shop), pattern);
    assert.equal(linked.call("price",[6]), 28);
  }
} finally { linked.dispose(); }
try {
  await app.apply(tasks);
  assert.equal(app.model.tasks[0].title,"book train");
  assert.equal(app.session.call("matches",["🙂π",{id:"test",title:"a🙂π",done:false}]),true);
  app.update({target:"search",value:"rain"});
  app.update({target:"book",value:""});
  assert.equal(await app.evaluate("(define square [x] (* x x))"), "Defined square");
  assert.equal(await app.evaluate("(square 9)"), "81");
  const first = app.session;
  await assert.rejects(app.apply(tasks.replace(":done true", ':done "oops"')), /expected Bool/);
  await assert.rejects(app.apply(lamp), /ui-accept/);
  assert.equal(app.session, first);
  assert.equal(await app.evaluate("(square 7)"), "49");
  assert.equal(app.revisions.length, 2);
  await app.apply(tasks.replace("Tasks   ", "Today   "));
  assert.equal(first, app.session);
  assert.match(await app.evaluate(":changes"), /rebuilt graph/);
  assert.equal(app.rows[0].label, "Today   1 / 1 complete");
  await app.apply(tasks.replace("Tasks   ", "New   "));
  assert.match(await app.evaluate(":changes"), /reused graph; edited \/tasks.lisp; reused [1-9]\d*, rechecked 2: \["view","ui-check"\]/);
  assert.equal(app.rows[0].label, "New   1 / 1 complete");
  await app.move(-1);
  await app.move(-1);
  assert.equal(app.rows[0].label, "Tasks   1 / 1 complete");
  await app.move(1);
  assert.equal(app.model.query, "rain");
  await app.apply(lamp, {reset:true});
  assert.equal(app.model, false);
  app.update({target:"mode",value:""});
  assert.equal(app.rows[1].label, "Light on");
  await app.apply(`; 😀 example (define view [x] [])\r\n${lamp} ; preserve λ\n`);
  const original = app.source;
  const old = await app.evaluate(":source view");
  assert.match(await app.evaluate(":defs"), / view\n/);
  const replacement = old.replace("Light on", "🌙 (on);");
  await assert.rejects(app.evaluate(replacement, {dirty:true}), /discard/);
  await app.evaluate(replacement);
  assert.equal(app.source, original.replace(old, replacement));
  assert.equal(app.rows[1].label, "🌙 (on);");
  await app.move(-1);
  assert.equal(app.source, original);
  await app.move(1);
  assert.equal(app.model, true);
  await app.evaluate("(define twice [x] (+ x x))");
  await app.evaluate("(define more [x] (+ 1 (twice x)))");
  assert.equal(await app.evaluate("(more 3)"), "7");
  await app.evaluate("(define twice [x] (* 3 x))");
  assert.equal(await app.evaluate("(more 3)"), "10");
  assert.equal(await app.evaluate(":type (quot 1 0)"), "Int");
  assert.equal(await app.evaluate(":compare (more 3)"), "previous: 7\ncurrent: 10");
  await app.evaluate("(define fee [n] (+ n 1))");
  await app.evaluate("(define total [n] (* 2 (fee n)))");
  await app.evaluate("(define other [fee] (+ fee 7))");
  await app.evaluate("(define fee [n] (+ n 2))");
  assert.equal(await app.evaluate(":compare (total 5)"), "previous: 12\ncurrent: 14");
  const history = [...app.revisions], index = app.index, model = app.model;
  await assert.rejects(app.evaluate("(define fee [n] false)"), /Bool/);
  assert.deepEqual(app.revisions, history);
  assert.equal(app.index, index);
  assert.equal(app.model, model);
  assert.equal(await app.evaluate("(total 5)"), "14");
  await app.move(-1);
  assert.equal(await app.evaluate("(total 5)"), "12");
  assert.equal(await app.evaluate("(define temp 7) (+ temp 2)"), "9");
  await assert.rejects(app.evaluate("temp"), /unbound/);
  const last = app.session;
  await assert.rejects(app.evaluate("(define twice [x] true)"), /Bool/);
  await assert.rejects(app.evaluate("(define twice [x]"), /unclosed/);
  assert.equal(app.session, last);
  assert.equal(await app.evaluate("(more 3)"), "10");
  assert.throws(() => last.outline("limited", lamp, {outputBytes:4}), /budget/);
  assert.throws(() => last.outline("limited", lamp, {parseNodes:1}), /budget/);
  assert.equal(await app.evaluate("(distinct [2 1 2])"), "[2 1]");
  console.log("Forma: definitions, dependent recheck, UTF-8 spans, budgets, rollback, undo/redo and reset passed");
} finally { app.session?.dispose(); }
