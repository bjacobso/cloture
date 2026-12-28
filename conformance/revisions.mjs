import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createSession} from "../wasm/session.mjs";
import {Workspace} from "../experiments/web/live.mjs";

const module=await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
const open=()=>createSession(module);
const file=x=>`(define offset [x] (+ x ${x})) (define total [n] (offset n)) (define other [n] n)`;
const steps=[
  ["revise",file(1),"revision 1: rebuilt 3 forms: no reusable definitions"],
  ["probe","(define transient 41) (+ transient 1)","42"],
  ["probe","transient",null,"unbound symbol"],
  ["revise",file(false),null,"expected Int"],
  ["probe","(total 40)","41"],
  ["revise",file(2),'revision 2: reused 1, rechecked 2 (edits and dependents): ["offset","total"]; reused: ["other"]'],
  ["probe","(total 40)","42"],
  ["revise",file(2),'revision 3: reused 3, rechecked 0 (edits and dependents): []; reused: ["offset","total","other"]'],
  ["revise",file(2).split(" (define other")[0],
    'revision 4: reused 2, rechecked 0 (edits and dependents): []; reused: ["offset","total"]; removed: ["other"]'],
  ["probe","(other 0)",null,"unbound symbol"]
];
const native=JSON.parse(execFileSync("python3",["-c",`
from native.forma import Session, FormaError
import json, sys
results=[]
with Session() as s:
    for op,source in json.load(sys.stdin):
        try: results.append({"value":getattr(s,op)("app",source)})
        except FormaError as e: results.append({"error":str(e)})
print(json.dumps(results))`],{input:JSON.stringify(steps.map(([op,src])=>[op,src])),timeout:10000}));
const session=await open();
try {
  for(const [i,[op,src,value,error]] of steps.entries()){
    let result;
    try { result={value:session[op]("app",src)}; }
    catch(e) { result={error:e.message}; }
    assert.deepEqual(result,native[i]);
    if(error) assert.ok(result.error?.includes(error),JSON.stringify(result));
    else assert.deepEqual(result,{value});
  }
} finally { session.dispose(); }

const saved=readFileSync("conformance/counter.workspace.json","utf8").trim();
const app=new Workspace(open,readFileSync("experiments/ui/ui.lisp","utf8"),"counter");
try {
  await app.restore(saved);
  assert.equal(app.rows[0].label,"#1");
  assert.equal(await app.snapshot(),saved);
  app.update({target:"inc",value:""});
  await app.apply(app.source.replace('"#"','"Count: "'));
  assert.equal(app.rows[0].label,"Count: 2");
  await app.move(-1);
  assert.equal(app.rows[0].label,"#2");
  await assert.rejects(app.restore(saved.replace("i1","i2")),/Invalid workspace/);
  await app.move(1);
  assert.equal(app.rows[0].label,"Count: 2");
  console.log(`${steps.length} native/Wasm edits and probes; v3 counter restore, update, undo, rejection and redo passed`);
} finally { app.session?.dispose(); }
