import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {Workspace} from "./live.mjs";
import {upgrade} from "./task-upgrade.mjs";
import {createSession} from "../../wasm/session.mjs";

const read = path => readFileSync(path,"utf8");
const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open = (text=read("preludes/text.lisp")) => new Workspace(() => createSession(module),
  read("experiments/ui/ui.lisp"), "tasks", read("preludes/sequence.lisp"), text);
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
    await assert.rejects(open("; changed text module").restore(saved), /Incompatible/);
    const earlier = open(""), replay = open();
    try {
      await earlier.apply(`(type Task {:id String :letters (Vector String) :done Bool})
        (type Model {:query String :selected String :tasks (Vector Task)})
        (signature init (-> Model))
        (define init [] {:query "" :selected "" :tasks [{:id "a" :letters ["π"] :done false}]})
        (define view [m] [(heading "title" (first (get (first m.tasks) :letters)))])
        (define update [m e] m)`);
      for (const migrate of [false,true]) {
        if (migrate) await earlier.apply(upgrade(earlier.source),{migrate:true});
        const legacy = await earlier.snapshot();
        await replay.restore(legacy);
        assert.equal(await replay.snapshot(),legacy);
        assert.equal(replay.rows[0].label,"π");
      }
      await replay.restore(saved);
      assert.equal(replay.model.tasks[0].title,"book train");
    } finally { earlier.session?.dispose(); replay.session?.dispose(); }
    app.update(event);
    assert.equal(state(),after);
    await app.move(1);
    assert.equal(app.rows[0].label,"Today   0 / 1 complete");
    const next = upgrade(app.source);
    const bad = next.replace(":showDone false",':showDone "no"');
    const live = state(), active = app.session;
    await assert.rejects(app.apply(bad,{migrate:true}),/Bool|String/);
    await assert.rejects(app.restore(saved,{upgrade:bad}),/Bool|String/);
    await assert.rejects(app.apply(next.replace(":showDone false",":showDone (= (quot 1 0) 1)"),{migrate:true}),
      /division by zero/);
    assert.equal(app.session,active);
    assert.equal(state(),live);
    const old = app.model;
    await app.apply(next,{migrate:true});
    assert.deepEqual(app.model,{...old,showDone:false});
    await app.move(-1);
    assert.deepEqual(app.model,old);
    await app.move(1);
    assert.deepEqual(app.model,{...old,showDone:false});
    const fresh = open(), resumed = open();
    try {
      const {model,revisions,index} = JSON.parse(JSON.parse(saved).payload);
      await fresh.restore(saved,{upgrade:upgrade(revisions[index])});
      assert.deepEqual(fresh.model,{...model,showDone:false});
      assert.equal(fresh.rows[0].label,"Tasks   0 / 0 complete");
      await resumed.restore(await fresh.snapshot());
      assert.deepEqual(resumed.model,fresh.model);
      await resumed.move(-1);
      assert.deepEqual(resumed.model,model);
      await resumed.move(1);
      resumed.update(event);
      assert.equal(resumed.rows[0].label,"Tasks   0 / 1 complete");
    } finally { fresh.session?.dispose(); resumed.session?.dispose(); }
    console.log("Fresh process: model, migration, rollback, undo/redo and next event passed");
  }
} finally { app.session?.dispose(); }
