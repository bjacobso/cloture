import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";
import {Workspace} from "../experiments/web/live.mjs";

const count = Number(process.argv[2] ?? 10000);
assert.ok(Number.isSafeInteger(count) && count >= 60);
const sources = [1,2].map(n => `(signature fee (-> Int Int))
(define fee [n] (+ n ${n}))
(define total [n] (* 2 (fee n)))
(define other [n] (+ n 10))`);
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const s = await createSession(module,{physicalMemoryBytes:32 << 20});
try {
  let peak = 0, log = 0;
  for (let i=1; i<=count; i++) {
    if (i === 30) {
      assert.throws(() => s.revise("app",sources[0],{checkSteps:1}), /budget/);
      assert.equal(s.call("total",[5]),12);
    }
    const report = s.revise("app",sources[(i-1)%2]);
    assert.ok(report.startsWith(`revision ${i}:`),report);
    assert.equal(report.includes("revision checkpoint"),i%30 === 0);
    assert.equal(s.call("total",[5]),i%2 ? 12 : 14);
    peak = Math.max(peak,s.linearMemoryBytes);
    log = Math.max(log,s.recoveryBytes);
    assert.ok(s.recoveryBytes < 16384);
  }
  console.log(`Wasm: ${count} revisions, peak linear capacity ${peak}, peak recovery log ${log} bytes`);
  assert.throws(() => s.load("large","["+"1 ".repeat(80000)+"]"), /Physical memory/);
  assert.equal(s.call("total",[5]),count%2 ? 12 : 14);
  assert.ok(s.revise("app",sources[0]).startsWith(`revision ${count+1}:`));
} finally { s.dispose(); }
execFileSync("python3",["bench/revision-memory.py",String(count)],{
  input:JSON.stringify(sources),stdio:["pipe","inherit","inherit"]
});
const input = [sources[0], ...Array.from({length:29},(_,i) => sources[1-i%2].split("\n")[1]),
  ":changes",":compare (total 5)",":undo","(total 5)",""].join("\n");
assert.match(execFileSync("./forma",["repl"],{input,encoding:"utf8"}),
  /revision 30: rebuilt 3 cells: revision checkpoint\nprevious: 12\ncurrent: 14\nundone\n12/);

const read = path => readFileSync(path,"utf8");
const app = new Workspace(() => createSession(module), read("experiments/ui/ui.lisp"),
  "tasks",read("preludes/sequence.lisp"),read("preludes/text.lisp"));
const tasks = read("experiments/ui/tasks.lisp");
try {
  for (let i=0; i<35; i++) await app.apply(tasks.replace("Tasks   ",`Tasks ${i}   `));
  assert.equal(app.revisions.length,30);
  for (let i=33; i>=5; i--) {
    await app.move(-1);
    assert.ok(app.rows[0].label.startsWith(`Tasks ${i}   `));
  }
  assert.throws(() => app.move(-1),RangeError);
  console.log("Workspace: all 29 undo steps passed across a checkpoint");
} finally { app.session?.dispose(); }
