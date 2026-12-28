import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {uiProject} from "../experiments/web/live.mjs";
import {createSession} from "../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const bundle=uiProject("tasks",read("experiments/ui/tasks.lisp"),read("experiments/ui/ui.lisp"),
  "",read("preludes/text.lisp"));
const at="/tasks.lisp:13:30"; // view → filter callback → matches
const s=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  s.project(bundle);
  const model=s.call("update",[s.call("init"),{target:"search",value:"rain"}]);
  const view=s.call("view",[model]);
  assert.equal(view.length,3);
  const hit=Promise.withResolvers(), proceed=Promise.withResolvers();
  let count=0, done=false;
  const result=s.debug("view",[model],at,async frame=>{
    count++;
    hit.resolve(frame);
    await proceed.promise;
  }).then(value=>{done=true;return value;});
  const frame=await Promise.race([hit.promise,result.then(()=>assert.fail("missed breakpoint"))]);
  try {
    assert.equal(done,false);
    assert.equal(frame.site,at);
    assert.ok(frame.depth>1);
    assert.throws(()=>s.call("init"),/busy/);
    const locals=Object.fromEntries(frame.bindings.map(([k,v])=>[k.replace(/^L#\d+\//,""),v]));
    assert.equal(locals.query,'"rain"');
    assert.match(locals.task,/book train/);
  } finally {
    proceed.resolve();
    assert.deepEqual(await result,view);
  }
  assert.equal(count,1);
  assert.deepEqual(await s.debug("view",[model],"missing",()=>assert.fail()),view);
  await assert.rejects(s.debug("view",[model],at,()=>{throw Error("callback failed");}),/callback failed/);
  const controller=new AbortController();
  await assert.rejects(s.debug("view",[model],at,()=>controller.abort(),{signal:controller.signal}),/cancelled/);
  assert.deepEqual(s.call("view",[model]),view);
  const native=JSON.parse(execFileSync("python3",["bench/debug.py"],{
    input:JSON.stringify({bundle,at,model}),encoding:"utf8",timeout:10000}));
  assert.deepEqual(native.view,view);
  assert.equal(native.frame.site,frame.site);
  assert.equal(native.frame.depth,frame.depth);
  assert.deepEqual(Object.fromEntries(native.frame.bindings),Object.fromEntries(frame.bindings));
  console.log("Native and Wasm paused inside matches, inspected query and task, resumed view and recovered after callback failure");
} finally { s.dispose(); }
