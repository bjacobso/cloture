import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "../scripts/child.mjs";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const entry = "examples/expenses/policy.lisp";
const read = path => readFileSync(path,"utf8");
const display = "examples/expenses/show-policy.lisp";
const run = op => execFileSync("./forma",[op,display],{encoding:"utf8"}).trim();
const source = read(entry);
assert.deepEqual(JSON.parse(run("emit-json")), {format:"forma-data/v1", value:{
  org:{roles:["staff","manager","director"], people:[
    {id:"ana",role:"staff",manager:"sam"}, {id:"sam",role:"manager",manager:"lee"},
    {id:"lee",role:"director",manager:""}]},
  categories:[
    {name:"meal",limit:5000,receipt:2000,cap:10000,approval:"auto"},
    {name:"travel",limit:50000,receipt:2000,cap:100000,approval:"director"}]
}});
const session = await createSession(readFileSync("build/forma-session-v1.wasm"));
const dir = mkdtempSync("build/policy-");
const path = `${dir}/policy.lisp`;
try {
  const bundle = {format:"forma-source/v1",entry:`/${display}`,preludes:[],
    files:[entry,display,"preludes/org.lisp","preludes/expenses.lisp"].map(path=>({path:`/${path}`,source:read(path)}))};
  assert.equal(session.project(bundle),run("run"));
  for (const [old,edit,message,ancestry] of [
    ["5000 ","false ","expected Int, got Bool",["expense-policy","category"]],
    ['"director")','"boss")',"syntax error: unknown approval role",["expense-policy"]],
    ['"travel"','"meal"',"syntax error: duplicate category",["expense-policy"]],
    ['"staff" "sam"','"visitor" "sam"',"syntax error: unknown person role",["expense-policy","organization"]]
  ]) {
    const i = source.indexOf(old);
    assert.ok(i >= 0);
    const lines = source.slice(0,i).split("\n");
    const site = `${lines.length}:${Buffer.byteLength(lines.at(-1))+1}`;
    const changed = source.replace(old,edit);
    writeFileSync(path,changed);
    const p = spawnSync("./forma",["trace",path],{encoding:"utf8"});
    assert.equal(p.status,1);
    const [primary,...trace] = p.stderr.trim().split("\n  expanded ");
    assert.equal(primary,`${path}:${site}: ${message}`);
    const frames = trace.map(s => JSON.parse(s));
    assert.deepEqual(frames.map(f => f.name),ancestry);
    assert.equal(frames[0].invocation,`${path}:6:3`);
    if (old === "5000 ") assert.equal(frames.at(-1).arguments[1],`${path}:${site}`);
    bundle.files[0].source = changed;
    assert.throws(() => session.project(bundle), e => e.message.includes(`:${site}: ${message}`));
    console.log(`${site} ${message} (${ancestry.join(" → ")})`);
  }
} finally { session.dispose(); rmSync(dir,{recursive:true,force:true}); }
