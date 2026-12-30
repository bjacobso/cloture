import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createSession} from "../wasm/session.mjs";
import {invokeSqlTransaction,prepareQuery,prepareSqlMutation,prepareSqlService} from "../sql/sqlite.mjs";

const model="examples/sql-model.lisp";
const artifact=path=>JSON.parse(execFileSync("./forma",["emit-json",model,path]));
const read=artifact("examples/sql.lisp"), write=artifact("examples/sql-rename.lisp");
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
const db=new DatabaseSync(":memory:");
const peer=new DatabaseSync(":memory:");
try {
  session.load("model",readFileSync(model,"utf8"));
  session.load("transactions",`
    (define rename-twice [first second]
      (do! [_ (Sql.Rename first)] (Sql.Rename second)))
    (define recover-second [first second]
      (do! [rows (Sql.Rename first)]
        (catch (Sql.Rename second) (SqlFailure problem) (succeed rows))))
    (define reject-change [change]
      (do! [_ (Sql.Rename change)] (fail (SqlFailure "rejected"))))`);
  const schema=`CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT, team TEXT, active INTEGER)`;
  peer.exec(schema);
  db.exec(`${schema};
    INSERT INTO customers VALUES (1,'Ada','red',1),(2,'Kai','red',1),(3,'Bad','bad',2);
    WITH RECURSIVE rows(i) AS (VALUES(100) UNION ALL SELECT i+1 FROM rows WHERE i<399)
      INSERT INTO customers SELECT i,'name','large',1 FROM rows;
    CREATE TRIGGER reject AFTER UPDATE ON customers WHEN new.name='invalid'
      BEGIN SELECT RAISE(FAIL,'private diagnostic'); END;
    CREATE TRIGGER abort_all AFTER UPDATE ON customers WHEN new.name='abort'
      BEGIN SELECT RAISE(ROLLBACK,'transaction lost'); END;
    CREATE TABLE refs(id INTEGER REFERENCES customers(id) DEFERRABLE INITIALLY DEFERRED);
    CREATE TRIGGER deferred AFTER UPDATE ON customers WHEN new.name='deferred'
      BEGIN INSERT INTO refs VALUES(9999); END;`);
  const grants=["Sql.Transaction","Sql.Rename","Sql.Customers"];
  const services=new Map([...prepareSqlService(db,read),...prepareSqlMutation(db,write)]);
  const change={id:1,name:"Grace"}, params={team:"red",minimum:1};
  const args=[change,params], entry="rename-and-list";
  const run=(values=args,options={},name=entry)=>
    invokeSqlTransaction(db,session,name,values,{grants,services,...options});
  const check=(name,second="Kai")=>{
    assert.equal(db.isTransaction,false);
    assert.deepEqual(db.prepare("SELECT name FROM customers WHERE id<=2 ORDER BY id").all().map(r=>r.name),[name,second]);
  };
  assert.throws(()=>prepareSqlService(db,write),/SELECT/);
  assert.throws(()=>prepareSqlMutation(db,read),/RETURNING/);
  await assert.rejects(session.invokeAsync(entry,args,{services,grants}),/requires a transaction/);
  for (const missing of grants) {
    await assert.rejects(run(args,{grants:grants.filter(k=>k!==missing)}),/missing grant/i);
    check("Ada");
  }
  await assert.rejects(run(args,{services:prepareSqlMutation(peer,write)}),/this connection/);
  db.exec("BEGIN");
  await assert.rejects(run(),/connection busy/);
  assert.equal(db.isTransaction,true);
  db.exec("ROLLBACK");
  const committed=await run();
  assert.deepEqual(committed.value,["Grace","Kai"]);
  assert.equal(committed.error,"");
  assert.deepEqual(committed.events.map(e=>e.operation),grants.slice(1));
  check("Grace");
  console.log("SQL transactions: separate grants, connection ownership, read-your-writes and commit passed");

  const next={id:1,name:"Lin"}, invalid={id:2,name:"invalid"};
  await assert.rejects(run([next,{id:2,name:"abort"}],{},"recover-second"),/ended unexpectedly/);
  check("Grace");
  const rejected=await run([next],{},"reject-change");
  assert.equal(rejected.error,"SqlFailure");
  assert.equal(rejected.value,"rejected");
  check("Grace");
  const failed=await run([next,invalid],{},"rename-twice");
  assert.equal(failed.error,"SqlFailure");
  assert.equal(failed.value,"ERR_SQLITE_ERROR");
  assert.equal(failed.events[1].error,"SqlFailure");
  check("Grace");
  for (const [values,options,pattern] of [
    [[next,params],{requests:1},/request budget/],
    [[next,params],{outputBytes:20},/output budget/],
    [[next,{...params,team:"bad"}],{},/boolean column/],
    [[next,params],{services:prepareSqlMutation(db,write)},/No provider/],
    [[next,params],{services:new Map([...services,...prepareSqlMutation(db,write,{maxRows:0})])},/row budget/],
    [[{id:1,name:"deferred"},params],{},/FOREIGN KEY/]
  ]) {
    await assert.rejects(run(values,options),pattern);
    check("Grace");
  }
  const caught=await run([next,invalid],{},"recover-second");
  assert.equal(caught.error,"");
  check("Lin"); // RAISE(FAIL) leaves the second update in place without a savepoint.
  console.log("SQL transactions: domain, SQLite, commit, budget and provider rollback; caught failure savepoint passed");

  const controller=new AbortController();
  const offline=prepareQuery(db,session,read);
  const pending=run([change,{...params,team:"large"}],{signal:controller.signal});
  assert.equal(db.isTransaction,true);
  assert.equal(db.prepare("SELECT name FROM customers WHERE id=1").get().name,"Grace");
  await assert.rejects(run(),/connection busy/);
  assert.throws(()=>offline(params,grants),/connection busy/);
  await assert.rejects(services.get("Sql.Customers")([params],{}),/connection busy/);
  setImmediate(()=>controller.abort());
  await assert.rejects(pending,/cancelled/);
  check("Lin");
  assert.deepEqual(await run(),committed);
  check("Grace");
  console.log("SQL transactions: in-flight abort after write, exclusive connection, rollback and retry passed");

  db.exec("DROP TABLE customers");
  const replay=(result,values,name,extra={})=>invokeSqlTransaction(null,session,name,values,
    {grants,replay:result.events,...extra});
  assert.deepEqual(await replay(committed,args,entry),committed);
  assert.deepEqual(await replay(failed,[next,invalid],"rename-twice"),failed);
  assert.deepEqual(await replay(rejected,[next],"reject-change"),rejected);
  assert.deepEqual(await replay(caught,[next,invalid],"recover-second"),caught);
  await assert.rejects(replay(committed,args,entry,{grants:grants.slice(1)}),/Missing grant/);
  await assert.rejects(replay(committed,args,entry,{grants:grants.slice(0,2)}),/missing grant/);
  await assert.rejects(replay(committed,[next,params],entry),/argument mismatch/);
  await assert.rejects(replay(committed,args,entry,{replay:committed.events.toReversed()}),/operation mismatch/);
  console.log("SQL transactions: offline replay of commit, rollback and recovery; grant and tamper checks passed");
} finally {
  session.dispose();
  db.close();
  peer.close();
}
