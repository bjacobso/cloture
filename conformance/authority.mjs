import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  session.load("files",readFileSync("examples/scoped.lisp","utf8")+`
    (define lookup [id] (Files.read id))
    (define choose [flag] (if flag (Files.read 7) (Files.open 7)))`);
  const calls=[];
  const services=new Map(["Files.open","Files.read","Files.close"].map(key=>[key,([n],{signal})=>{
    calls.push([key,n,signal]);
    if(key==="Files.read") return n===0 ? {error:"Missing",value:n} : {value:41};
    return {value:key==="Files.open"?n:null};
  }]));
  const grants=[...services.keys()];
  const invoke=(id,options={})=>session.invokeAsync("read-one",[id],{grants,services,...options});
  for(const missing of grants)
    await assert.rejects(invoke(7,{grants:grants.filter(k=>k!==missing)}),e=>e.message.includes(`missing grant ${missing}`));
  await assert.rejects(session.invokeAsync("choose",[true],{grants:["Files.read"],services}),/missing grant Files.open/);
  await assert.rejects(invoke(7,{signal:AbortSignal.abort()}),/cancelled/);
  assert.deepEqual(calls,[]);
  const live=await invoke(7);
  assert.deepEqual(live,{value:42,error:"",events:grants.map((operation,i)=>({
    operation,site:["files:9:24","files:10:25","files:9:40"][i],
    arguments:[7],response:[7,41,null][i],error:""
  }))});
  assert.deepEqual(calls.map(([op])=>op),grants);
  const failure=await invoke(0);
  assert.equal(failure.error,"Missing");
  assert.equal(failure.value,0);
  assert.equal(failure.events[1].error,"Missing");
  calls.length=0;
  assert.deepEqual(await invoke(0,{replay:failure.events}),failure);
  const replay=live.events.map(e=>({...e,site:"old:1:1"}));
  assert.deepEqual(await invoke(7,{replay}),live);
  await assert.rejects(invoke(7,{replay,grants:[]}),/missing grant/);
  await assert.rejects(invoke(7,{replay:[]}),/replay exhausted/);
  await assert.rejects(invoke(7,{replay:[...replay,replay[0]]}),/unused replay entries/);
  await assert.rejects(invoke(8,{replay}),/argument mismatch/);
  await assert.rejects(invoke(7,{replay:replay.toReversed()}),/operation mismatch/);
  const read=live.events[1];
  for(const [change,pattern] of [
    [{response:false},/expected Int/],
    [{error:"CloseFailed"},/undeclared failure/],
    [{error:"Missing",response:"bad"},/expected Int/]
  ]) await assert.rejects(session.invokeAsync("lookup",[7],{grants,services,replay:[{...read,...change}]}),pattern);
  assert.deepEqual(calls,[]);

  const abort=new AbortController();
  const interrupt=new Map(services);
  interrupt.set("Files.read",([id],{signal})=>{
    calls.push(["Files.read",id,signal]);
    abort.abort();
    return {value:41};
  });
  await assert.rejects(invoke(8,{services:interrupt,signal:abort.signal}),/cancelled/);
  assert.deepEqual(calls,[[grants[0],8,undefined],[grants[1],8,abort.signal],[grants[2],8,undefined]]);
  assert.deepEqual(await invoke(7),live);
  console.log("Authority: static grants, recorded success and failure, offline replay, invalid journals, masked cleanup and retry passed");
} finally { session.dispose(); }
