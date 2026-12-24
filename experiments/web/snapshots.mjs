import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {Workspace} from "./live.mjs";
import {createSession} from "../../wasm/session.mjs";

const read = path => readFileSync(path,"utf8");
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open = () => new Workspace(() => createSession(module), read("experiments/ui/ui.lisp"),
  "tasks", read("preludes/sequence.lisp"));
const app = open();
const event = {target:"book",value:""};
const state = () => JSON.stringify([app.index,app.revisions,app.rows,app.model]);
try {
  if (process.argv[2] === "save") {
    const source = read("experiments/ui/tasks.lisp");
    await app.apply(source);
    await app.apply(source.replace("Tasks   ", "Today   "));
    await app.move(-1);
    app.update({target:"search",value:"rain"});
    app.update(event);
    const saved = await app.snapshot(), before = state();
    app.update(event);
    process.stdout.write(JSON.stringify({saved,before,after:state()}));
  } else {
    const {saved,before,after} = JSON.parse(execFileSync(process.execPath,[process.argv[1],"save"]));
    await app.restore(saved);
    assert.equal(state(), before);
    assert.equal(app.rows[0].label,"Tasks   1 / 1 complete");
    const original = app.session;
    function changed(patch) {
      const envelope = JSON.parse(saved);
      envelope.payload = JSON.stringify({...JSON.parse(envelope.payload), ...patch});
      envelope.sha256 = createHash("sha256").update(envelope.payload).digest("hex");
      return JSON.stringify(envelope);
    }
    for (const bad of [saved.slice(0,-2), saved.replace("rain","ruin"), saved.replace("/v1","/v2"),
      changed({index:99}), changed({grants:["service"]}), changed({model:{...app.model,handle:42}}),
      changed({revisions:["(define broken"]})]) {
      await assert.rejects(app.restore(bad));
      assert.equal(app.session,original);
      assert.equal(state(),before);
    }
    const incompatible = open();
    incompatible.sequence += "\n";
    await assert.rejects(incompatible.restore(saved), /Incompatible/);
    assert.equal(incompatible.session,undefined);
    app.update(event);
    assert.equal(state(),after);
    await app.move(1);
    assert.equal(app.rows[0].label,"Today   0 / 1 complete");
    console.log("Fresh process: model, history, rejected snapshots and next event passed");
  }
} finally { app.session?.dispose(); }
