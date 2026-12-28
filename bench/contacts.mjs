import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {copyFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";

const cwd=mkdtempSync(join(tmpdir(),"forma-contacts-"));
const env={PATH:process.env.PATH,CONTACTS_TOKEN:"test-only-contacts-token",NODE_NO_WARNINGS:"1"};
const db=join(cwd,"contacts.sqlite"),bin=join(cwd,"contacts.mjs");
const ada={id:1,name:"Ada"},kai={id:2,name:"Kai"};
async function serve(test) {
  const child=spawn(bin,[db],{cwd,env,stdio:["ignore","pipe","pipe"],timeout:15000});
  const closed=once(child,"close");
  let errors="";
  child.stderr.on("data",chunk=>{errors=(errors+chunk).slice(-1024);});
  try {
    const url=await Promise.race([once(child.stdout,"data").then(([b])=>b.toString().trim()),
      closed.then(()=>{throw Error(errors||"server closed");})]);
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    await test(async(status,data,token=env.CONTACTS_TOKEN)=>{
      const read=typeof data==="number";
      const response=await fetch(url+"/contacts"+(read?`/${data}`:""),{
        method:read?"GET":"POST",signal:AbortSignal.timeout(3000),
        headers:{authorization:`Bearer ${token}`,"content-type":"application/json"},
        body:read?undefined:JSON.stringify(data)});
      const result=await response.json();
      assert.equal(response.status,status,JSON.stringify(result));
      return result;
    });
  } finally {
    child.kill();
    const [code]=await closed;
    assert.equal(code,0,errors);
  }
}
try {
  copyFileSync("build/contacts.mjs",bin);
  await serve(async request=>{
    await request(403,ada,"wrong");
    await request(400,{...ada,grants:["Sql.Create"]});
    assert.deepEqual(await request(201,ada),[ada]);
    await request(409,[kai,{id:3,name:"Ada"}]);
    await request(404,2);
  });
  await serve(async request=>{
    assert.deepEqual(await request(200,1),[ada]);
    await request(404,2);
    const rows=[kai,{id:3,name:"Zoë"}];
    assert.deepEqual(await request(201,rows),rows);
  });
  const check=new DatabaseSync(db);
  assert.equal(check.prepare("PRAGMA user_version").get().user_version,2);
  assert.equal(check.prepare("SELECT count(*) AS n FROM contacts").get().n,3);
  check.exec("PRAGMA user_version=3");
  check.close();
  const refused=spawnSync(bin,[db],{cwd,env,input:"",timeout:5000,encoding:"utf8"});
  assert.equal(refused.status,1);
  assert.match(refused.stderr,/Unsupported contacts schema/);
  const legacy=new DatabaseSync(db);
  legacy.exec("DROP INDEX contact_name; PRAGMA user_version=1; INSERT INTO contacts VALUES(4,'Ada')");
  legacy.close();
  const conflict=spawnSync(bin,[db],{cwd,env,input:"",timeout:5000,encoding:"utf8"});
  assert.equal(conflict.status,1);
  assert.match(conflict.stderr,/UNIQUE constraint/);
  const repair=new DatabaseSync(db);
  assert.equal(repair.prepare("PRAGMA user_version").get().user_version,1);
  repair.exec("DELETE FROM contacts WHERE id=4");
  repair.close();
  await serve(async request=>{
    assert.deepEqual(await request(200,1),[ada]);
    await request(409,{id:4,name:"Ada"});
  });
  console.log("SQLite HTTP: migrations, denial, create, pair rollback, restart, read-back and future schema rejection passed");
} finally { rmSync(cwd,{recursive:true,force:true}); }
