import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createSession} from "../wasm/session.mjs";
import {prepareQuery,prepareSqlService} from "../sql/sqlite.mjs";

const model=readFileSync("examples/sql-model.lisp","utf8");
const artifact=JSON.parse(execFileSync("./forma",["emit-json","examples/sql-model.lisp","examples/sql.lisp"]));
const bad=spawnSync("./forma",["project","check","-"],{encoding:"utf8",input:JSON.stringify({
  format:"forma-source/v1",entry:"/examples/sql.lisp",preludes:["/model.lisp"],files:[
    {path:"/model.lisp",source:model},
    {path:"/preludes/sql.lisp",source:readFileSync("preludes/sql.lisp","utf8")},
    {path:"/examples/sql.lisp",source:readFileSync("examples/sql.lisp","utf8").replace("(Vector String)","Int")}
  ]})});
assert.equal(bad.status,1);
assert.match(bad.stderr,/sql.lisp:3:.*expected/);
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const db=new DatabaseSync(":memory:");
try {
  session.load("model",model);
  db.exec(`CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT, team TEXT, active INTEGER);
    INSERT INTO customers VALUES (1,'Ada','red',1),(2,'Sam','red',0),(3,'Kai','red',1),
    (4,'Bad','bad',2),(9223372036854775807,'Max','blue',1);`);
  const grants=["Sql.Customers"], params={team:"red",minimum:1};
  const query=prepareQuery(db,session,artifact);
  assert.throws(()=>query(params),/Missing grant/);
  assert.deepEqual(query(params,grants),["Ada","Kai"]);
  assert.deepEqual(query({team:"red",minimum:2},grants),["Kai"]);
  assert.deepEqual(query({team:"blue",minimum:9223372036854775807n},grants),["Max"]);
  assert.deepEqual(query({...params,team:"red' OR 1=1 --"},grants),[]);
  assert.throws(()=>query({...params,team:"bad"},grants),/boolean column/);
  assert.throws(()=>query({...params,minimum:1.5},grants),/integer parameter/);
  assert.throws(()=>query({...params,minimum:2n**63n},grants),/integer parameter/);
  assert.throws(()=>query({...params,extra:true},grants),/exact parameter/);
  assert.throws(()=>prepareQuery(db,session,artifact,{maxRows:2})(params,grants),/row budget/);
  assert.throws(()=>prepareQuery(db,session,artifact,{maxBytes:10})(params,grants),/byte budget/);
  for (const [statement,pattern] of [["DELETE FROM customers",/SELECT/],
    [artifact.value.statement.replace(":team",":other"),/placeholders/],
    [artifact.value.statement.replace("name,","name AS wrong,"),/columns/]]) {
    assert.throws(()=>prepareQuery(db,session,{...artifact,value:{...artifact.value,statement}}),pattern);
  }
  assert.deepEqual(query(params,grants),["Ada","Kai"]);
  console.log("SQLite: checked Forma handler, named bindings, grants, i64, row validation, limits and retry passed");

  const op="Sql.Customers";
  const select=prepareSqlService(db,artifact).get(op);
  let calls=0;
  const services=new Map([[op,(args,context)=>{calls++;return select(args,context);}]]);
  const invoke=(args=params,options={},entry="customer-names")=>
    session.invokeAsync(entry,[args],{grants,services,...options});
  await assert.rejects(invoke(params,{grants:[]}),/missing grant Sql.Customers/);
  await assert.rejects(invoke(params,{services:new Map()}),/No provider/);
  await assert.rejects(invoke(params,{requests:0}),/request budget/);
  await assert.rejects(invoke(params,{signal:AbortSignal.abort()}),/cancelled/);
  await assert.rejects(invoke({...params,minimum:false}),/expected Int/);
  assert.equal(calls,0);
  const live=await invoke();
  assert.deepEqual(live.value,["Ada","Kai"]);
  assert.equal(live.error,"");
  assert.equal(live.events.length,1);
  const [event]=live.events;
  assert.equal(event.operation,op);
  assert.match(event.site,/^model:\d+:\d+$/);
  assert.deepEqual(event.arguments,[params]);
  assert.equal(event.response.length,3);
  assert.deepEqual(event.response[1],{id:2,name:"Sam",active:false});
  assert.deepEqual(await invoke(params,{replay:live.events}),live);
  await assert.rejects(invoke(params,{grants:[]}),/missing grant Sql.Customers/);
  await assert.rejects(invoke(params,{grants:[],replay:live.events}),/missing grant/);
  await assert.rejects(invoke(params,{replay:[]}),/replay exhausted/);
  await assert.rejects(invoke(params,{replay:[event,event]}),/unused replay/);
  await assert.rejects(invoke({...params,minimum:2},{replay:[event]}),/argument mismatch/);
  for (const [patch,pattern] of [
    [{operation:"Sql.Other"},/operation mismatch/],
    [{error:"Forged",response:"x"},/undeclared failure/],
    [{error:"SqlFailure",response:1},/expected String/],
    [{response:[{id:2,name:"Sam",active:0}]},/expected Bool/]
  ]) await assert.rejects(invoke(params,{replay:[{...event,...patch}]}),pattern);
  assert.equal(calls,1);
  const wide=await invoke({team:"blue",minimum:9223372036854775807n});
  assert.equal(wide.events[0].response[0].id,9223372036854775807n);
  assert.deepEqual((await invoke({...params,team:"none"})).value,[]);
  session.load("batch",`(define both [params]
    (effect [(await (customer-names params))
             (await (customer-names (assoc params :minimum 2)))]))`);
  const pair=await invoke(params,{},"both");
  assert.deepEqual(pair.value,[["Ada","Kai"],["Kai"]]);
  assert.deepEqual(pair.events.map(e=>e.arguments[0].minimum),[1,2]);
  assert.deepEqual(await invoke(params,{services:new Map(),replay:pair.events},"both"),pair);
  await assert.rejects(invoke(params,{replay:pair.events.toReversed()},"both"),/argument mismatch/);
  const prior=calls;
  await assert.rejects(invoke(params,{requests:1},"both"),/request budget/);
  assert.equal(calls,prior+1);
  await assert.rejects(invoke(params,{replay:pair.events,requests:1},"both"),/request budget/);
  assert.equal(calls,prior+1);
  await assert.rejects(invoke({...params,team:"bad"},{},"available-names"),/boolean column/);
  await assert.rejects(invoke(params,{services:prepareSqlService(db,artifact,{maxRows:2})}),/row budget/);
  await assert.rejects(invoke(params,{services:prepareSqlService(db,artifact,{maxBytes:10})}),/byte budget/);
  await assert.rejects(invoke(params,{services:new Map([[op,()=>({value:123})]])}),/expected/);
  await assert.rejects(invoke(params,{services:new Map([[op,()=>({error:"Other",value:"bad"})]])}),
    /undeclared failure Other/);
  await assert.rejects(invoke(params,{services:new Map([[op,()=>({error:"SqlFailure",value:1})]])}),
    /expected String/);
  await assert.rejects(invoke(params,{temporaryBytes:65536}),/temporary allocation budget/);
  await assert.rejects(invoke(params,{outputBytes:20}),/output budget/);
  console.log("SQL dispatch: grant preflight, requests, validated rows, i64, journals and forged replay rejection passed");

  db.exec(`WITH RECURSIVE rows(i) AS (VALUES(100) UNION ALL SELECT i+1 FROM rows WHERE i<399)
           INSERT INTO customers SELECT i,'name','large',1 FROM rows;`);
  const controller=new AbortController();
  const started=calls;
  const inFlight=invoke({...params,team:"large"},{signal:controller.signal},"both");
  assert.equal(calls,started+1);
  await assert.rejects(invoke(),/Session busy/);
  setImmediate(()=>controller.abort());
  await assert.rejects(inFlight,/cancelled/);
  assert.equal(calls,started+1);
  assert.deepEqual(await invoke(),live);
  db.exec("DROP TABLE customers");
  const failed=await invoke();
  assert.equal(failed.error,"SqlFailure");
  assert.equal(failed.value,"ERR_SQLITE_ERROR");
  assert.equal(failed.events[0].error,"SqlFailure");
  assert.equal(failed.events[0].response,"ERR_SQLITE_ERROR");
  const stopped=await invoke(params,{},"both");
  assert.equal(stopped.error,"SqlFailure");
  assert.equal(stopped.events.length,1);
  const caught=await invoke(params,{},"available-names");
  assert.deepEqual(caught.value,[]);
  assert.equal(caught.error,"");
  assert.deepEqual(caught.events,failed.events);
  const before=calls;
  assert.deepEqual(await invoke(params,{replay:live.events}),live);
  assert.deepEqual(await invoke(params,{replay:failed.events}),failed);
  assert.deepEqual(await invoke(params,{replay:failed.events},"available-names"),caught);
  assert.equal(calls,before);
  console.log("SQL dispatch: in-flight cancellation, retry, typed database failure, catch and offline replay passed");
} finally { session.dispose(); db.close(); }
