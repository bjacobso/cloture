import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {Workspace} from "./live.mjs";
import {createSession,Float,Keyword,packModel,unpackModel} from "../../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const module=await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const modules=["preludes/lending","examples/expenses/import","examples/expenses/decide","examples/expenses/policy",
  ...["delimited","days","money","text","dict","set","org","expenses"].map(n=>`preludes/${n}`)]
  .map(n=>({path:`/${n}.lisp`,source:read(`${n}.lisp`)}));
const open=name=>new Workspace(()=>createSession(module),read("experiments/ui/ui.lisp"),name,"","",modules);
const alter=(saved,change)=>{
  const envelope=JSON.parse(saved), payload=JSON.parse(envelope.payload);
  change(payload);
  envelope.payload=JSON.stringify(payload);
  envelope.sha256=createHash("sha256").update(envelope.payload).digest("hex");
  return JSON.stringify(envelope);
};
const wide={number:9223372036854775807n,decimal:new Float(3),key:new Keyword(":ok"),items:[null,false,"λ"]};
assert.deepEqual(unpackModel(packModel(wide)),wide);
for(const tokens of [["v999999999"],["i01"],["r2",":x","t",":x","f"],["sok","n"]])
  assert.throws(()=>unpackModel(tokens));

const snapshots=process.argv[2]==="save"?[]:execFileSync(process.execPath,[process.argv[1],"save"],
  {stdio:["ignore","pipe","inherit"],encoding:"utf8",timeout:30000}).trimEnd().split("\n").map(line=>JSON.parse(line));
for(const name of ["lending","review"]) {
  const app=open(name);
  try {
    if(process.argv[2]==="save") {
      await app.apply(read(name==="review"?"examples/expenses/review.lisp":`experiments/ui/${name}.lisp`));
      app.update(name==="lending"?{target:"borrowed",value:""}:
        {target:"import",value:read("examples/expenses/sample.txt")});
      console.log(JSON.stringify(await app.snapshot()));
      continue;
    }
    const saved=snapshots.shift();
    await app.restore(saved);
    assert.equal(JSON.parse(saved).format,"forma-workspace/v3");
    assert.equal(await app.snapshot(),saved);
    if(name==="lending") {
      assert.equal(app.rows[0].label,"limit");
      app.update({target:"overdue",value:""});
      assert.equal(app.rows[0].label,"overdue");
    } else {
      assert.equal(app.model.queue.length,32);
      assert.equal(app.model.errors,8);
      app.update({target:"search",value:"ana"});
      assert.equal(app.rows[1].value,"ana");
    }
    const previous=app.session, model=app.model;
    for(const edit of [p=>p.modelType="Bool",p=>p.model=["t"],p=>p.grants=["Store"],
      p=>p.dependencies="bad",p=>p.model=["v999999999"]]) {
      await assert.rejects(app.restore(alter(saved,edit)));
      assert.equal(app.session,previous);
      assert.equal(app.model,model);
    }
    for(const value of [()=>true,new Map()]) {
      app.model={...model,nested:[{resource:value}]};
      await assert.rejects(app.snapshot(),/model\.nested\[0\]\.resource/);
    }
    app.model=model;
  } finally { app.session?.dispose(); }
}
if(process.argv[2]!=="save") console.log("Fresh lending and review workspaces, checked contracts, named resource rejection and rollback passed");
