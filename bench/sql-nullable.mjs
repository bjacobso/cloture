import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createSession} from "../wasm/session.mjs";
import {prepareQuery,prepareSqlService,prepareSqlMutation,invokeSqlTransaction} from "../sql/sqlite.mjs";

const model="examples/sql-nullable-model.lisp";
const artifact=JSON.parse(execFileSync("./forma",["emit-json",model,"examples/sql-nullable.lisp"]));
const {params,row}=artifact.value;
assert.deepEqual(params.required,["enabled","minimum","team"]);
assert.deepEqual(row.required,["active","id","nickname","rank"]);
assert.deepEqual(row.properties,{active:{type:["boolean","null"]},id:{type:"integer"},
  nickname:{type:["string","null"]},rank:{type:["integer","null"]}});
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const db=new DatabaseSync(":memory:");
try {
  session.load("model",readFileSync(model,"utf8"));
  for (const bad of ["(Nullable Unit)","(Nullable (Nullable String))","(Nullable Bool Int)"])
    assert.throws(()=>session.load("bad",`(type Bad ${bad})`),/Nullable expects/);
  assert.throws(()=>session.load("bad",`(: {:active nil} {:active Bool})`),/expected/);
  assert.throws(()=>session.load("bad",`(: {} {:active (Nullable Bool)})`),/missing field/);
  assert.throws(()=>session.load("bad",`(: {:active 0} {:active (Nullable Bool)})`),/expected/);
  assert.throws(()=>session.load("bad",`(+ (: nil (Nullable Int)) 1)`),/expected/);
  assert.equal(session.load("fallback",`(nullable-or (: nil (Nullable Int)) 42)`),"42");
  db.exec(`CREATE TABLE contacts(id INTEGER PRIMARY KEY,team TEXT,nickname TEXT,rank INTEGER,active INTEGER);
    INSERT INTO contacts VALUES(1,NULL,NULL,NULL,NULL),(2,'','',0,0),(3,'red','Ada',9223372036854775807,1)`);
  const op="Sql.Contacts",grants=[op];
  const services=prepareSqlService(db,artifact);
  const query=prepareQuery(db,session,artifact);
  const all={team:null,minimum:null,enabled:null}, zero={team:"",minimum:0,enabled:false};
  const max=9223372036854775807n;
  const only={team:"red",minimum:max,enabled:true};
  const rows=[{id:1,nickname:null,rank:null,active:null},{id:2,nickname:"",rank:0,active:false},
    {id:3,nickname:"Ada",rank:max,active:true}];
  const invoke=(filter,options={})=>session.invokeAsync("contacts",[filter],{services,grants,...options});
  assert.deepEqual(query(all,grants),["anonymous","","Ada"]);
  assert.deepEqual(query(zero,grants),[""]);
  assert.deepEqual(query(only,grants),["Ada"]);
  assert.throws(()=>query({team:null,minimum:null},grants),/exact parameter/);
  assert.throws(()=>query({...all,enabled:0},grants),/boolean parameter/);
  assert.throws(()=>query({...all,team:undefined},grants),/string parameter/);
  for (const type of [["boolean"],["null","null"],["integer","string"],["boolean","null","integer"]]) {
    const bad=structuredClone(artifact);
    bad.value.params.properties.enabled.type=type;
    assert.throws(()=>prepareSqlService(db,bad),/Unsupported parameter/);
  }
  console.log("Nullable SQL: required schemas, checked literals, fallback, binding and scalar validation passed");
  const live=await invoke(all);
  assert.deepEqual(live.value,rows);
  assert.deepEqual(live.events[0].arguments,[all]);
  assert.deepEqual(live.events[0].response,rows);
  assert.deepEqual((await invoke(zero)).value,[rows[1]]);
  const wide=await invoke(only);
  assert.deepEqual(wide.value,[rows[2]]);
  const labels=await session.invokeAsync("all-contacts",[],{services,grants});
  assert.deepEqual(labels.value,["anonymous","","Ada"]);
  await assert.rejects(invoke({team:null,minimum:null}),/field|expected/);
  await assert.rejects(invoke({...all,enabled:1}),/expected Bool/);
  await assert.rejects(invoke(all,{grants:[]}),/missing grant/);
  for (const bad of [{...rows[0],id:null},{...rows[0],active:0},{...rows[0],rank:"0"},
    {...rows[0],nickname:false},{id:1,active:null,rank:null}]) {
    await assert.rejects(invoke(all,{services:new Map([[op,()=>({value:[bad]})]])}),/expected|field/);
    await assert.rejects(invoke(all,{replay:[{...live.events[0],response:[bad]}]}),/expected|field/);
  }
  db.exec("UPDATE contacts SET active=2 WHERE id=1");
  await assert.rejects(invoke(all),/boolean column/);
  console.log("Nullable SQL: mixed rows, exact i64, grant denial and malformed live and replay responses passed");

  // Use the same typed operation with a trusted RETURNING statement.
  const mutation=structuredClone(artifact);
  mutation.value.statement=`UPDATE contacts SET nickname=:team,rank=:minimum,active=:enabled
    WHERE id=1 RETURNING id,nickname,rank,active`;
  const tx={services:prepareSqlMutation(db,mutation),grants:[...grants,"Sql.Transaction"]};
  for (const [filter,expected] of [[only,rows[2]],[all,rows[0]]]) {
    const result=await invokeSqlTransaction(db,session,"contacts",[filter],tx);
    assert.deepEqual(result.value,[{...expected,id:1,nickname:filter.team}]);
    assert.deepEqual((await invoke(all)).value[0],result.value[0]);
  }
  db.exec("DROP TABLE contacts");
  assert.deepEqual(await invoke(all,{replay:live.events}),live);
  assert.deepEqual(await invoke(only,{replay:wide.events}),wide);
  assert.deepEqual(await session.invokeAsync("all-contacts",[],{grants,replay:labels.events}),labels);
  await assert.rejects(invoke(zero,{replay:live.events}),/argument mismatch/);
  console.log("Nullable SQL: transactional writes, offline replay and null vs falsy argument mismatch passed");
} finally { session.dispose(); db.close(); }
