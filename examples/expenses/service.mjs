import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {moduleText} from "../../backends/effect/generate.ts";
import {check} from "../../backends/effect/verify.mjs";
import {reviewFiles} from "../../experiments/web/review-files.mjs";
import {createSession} from "../../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const entry="examples/expenses/service.lisp", manifest="examples/expenses/app.json";
const root=resolve("backends/effect/build");
mkdirSync(root,{recursive:true});
const dir=mkdtempSync(`${root}/service-`), store=`${dir}/records.jsonl`;
const token=randomUUID();
const cli=(...args)=>JSON.parse(execFileSync("./forma",args,{timeout:20000,maxBuffer:16<<20,
  env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"},stdio:["ignore","pipe","inherit"]}));
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
let server;
try {
  const routes=cli("emit-http","--manifest",manifest).routes;
  assert.deepEqual(routes.map(r=>[r.method,r.path]),[["POST","/expenses"],["POST","/expenses/import"]]);
  session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],
    files:[entry,...reviewFiles].map(path=>({path:`/${path}`,source:read(path)}))});
  const text=read("examples/expenses/sample.txt");
  const batch=await session.invokeAsync("ingest",[text]);
  assert.equal(batch.value.records.length,32);
  assert.equal(batch.value.errors.length,8);
  const grants=["Store.save"], writes=[];
  const services=new Map([["Store.save",([request])=>{writes.push(request);return {value:null};}]]);
  const requests=batch.value.records.slice(0,3).map(line=>({line,totals:[],today:20000}));
  await assert.rejects(session.invokeAsync("submit",[requests[0]],{services}),/Store.save/);
  assert.equal(writes.length,0);
  const results=[];
  for(const request of requests) {
    const response=await session.invokeAsync("submit",[request],{grants,services});
    assert.equal(response.events.length,1);
    assert.deepEqual(await session.invokeAsync("submit",[request],{grants,replay:response.events}),response);
    if(request===requests[0])
      await assert.rejects(session.invokeAsync("submit",[requests[1]],{grants,replay:response.events}),/replay|journal/i);
    results.push(response.value);
  }
  assert.deepEqual(writes,requests);
  assert.deepEqual(results.map(d=>d.decision),["approved","review","rejected"]);

  const file=`${dir}/service.ts`;
  writeFileSync(file,await moduleText(cli("emit-core",entry),true)+"\nexport {Effect};\n");
  check([file]);
  const {Effect,Store,submit,ingest}=await import(pathToFileURL(file));
  const typed=v=>JSON.parse(JSON.stringify(v),(_,x)=>typeof x==="number"?BigInt(x):x);
  const saved=[];
  const provider=Store.of({save:r=>Effect.sync(()=>{saved.push(r);return null;})});
  assert.deepEqual(Effect.runSync(ingest(text)),typed(batch.value));
  for(const [i,r] of requests.entries())
    assert.deepEqual(Effect.runSync(Effect.provideService(submit(typed(r)),Store,provider)),typed(results[i]));
  assert.deepEqual(saved,typed(requests));

  const binary=process.argv[2]??`${dir}/server`;
  if(!process.argv[2]) execFileSync("scripts/build-app",[binary,"examples/store-host.blood.in","--manifest",manifest],
    {timeout:900000,stdio:["ignore","inherit","inherit"]});
  server=spawn(binary,[],{stdio:["ignore","pipe","inherit"],env:{...process.env,FORMA_STORE:store,FORMA_HTTP_TOKEN:token}});
  const [line]=await Promise.race([once(server.stdout,"data",{signal:AbortSignal.timeout(5000)}),
    once(server,"exit").then(([code])=>{throw Error(`Server exited: ${code}`);})]);
  const origin=line.toString().trim();
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const post=(path,body,key=token)=>fetch(origin+path,{method:"POST",signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json",Authorization:`Bearer ${key}`},body:JSON.stringify(body)});
  const denied=await post("/expenses",requests[0],"denied");
  assert.equal(denied.status,403);
  assert.equal((await post("/expenses",{},"denied")).status,403);
  assert.ok(!existsSync(store));
  const imported=await post("/expenses/import",text);
  assert.equal(imported.status,200);
  assert.deepEqual(await imported.json(),batch.value);
  assert.ok(!existsSync(store));
  for(const [i,request] of requests.entries()) {
    const reply=await post("/expenses",request);
    assert.equal(reply.status,200);
    assert.deepEqual(await reply.json(),results[i]);
  }
  assert.deepEqual(read(store).trim().split("\n").map(s=>JSON.parse(s)),requests);
  rmSync(store);
  mkdirSync(store);
  const failed=await post("/expenses",requests[0]);
  assert.equal(failed.status,500,"a storage failure must not acknowledge a submission");
  console.log("Wasm, Effect and standalone HTTP: import, three decisions, storage, offline replay and grant denial passed");
} finally {
  if(server&&server.exitCode===null) server.kill();
  session.dispose();
  rmSync(dir,{recursive:true,force:true});
}
