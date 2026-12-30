import assert from "node:assert/strict";
import {execFileSync,spawn,spawnSync} from "../scripts/child.mjs";
import {channel} from "node:diagnostics_channel";
import {once} from "node:events";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {connect} from "node:net";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {createHttpServer} from "../http/server.mjs";

const root=mkdtempSync(join(tmpdir(),"forma-socket-"));
const binary=join(root,"app");
const manifest="examples/descriptor-app.json";
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("FORMA_")));
const servers=[];
const children=[];
async function native(args=[],executable=binary,options={}) {
  const proc=spawn(executable,["--listen",...args],{cwd:root,env:{...env,...options},stdio:["ignore","pipe","inherit"]});
  children.push(proc);
  const [line]=await Promise.race([
    once(proc.stdout,"data",{signal:AbortSignal.timeout(5000)}),
    once(proc,"exit").then(([code])=>{throw Error(`Native host exited: ${code}`)})
  ]);
  const address=line.toString().trim();
  assert.match(address,/^http:\/\/127\.0\.0\.1:\d+$/);
  return address;
}
const authorize=({authorization})=>{
  if (authorization==="Bearer writer") return ["Users.find","Users.save"];
  if (authorization==="Bearer reader") return ["Users.find"];
  if (authorization==="Bearer public") return [];
  if (authorization==="Bearer broken") throw Error("private auth diagnostic");
  return null;
};
async function listen(options={}) {
  const server=createHttpServer({executable:binary,authorize,...options});
  servers.push(server);
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  return `http://127.0.0.1:${server.address().port}`;
}
function raw(origin,text) {
  return new Promise((resolve,reject)=>{
    const socket=connect(Number(new URL(origin).port),"127.0.0.1",()=>socket.write(text));
    let reply="";
    socket.setTimeout(3000,()=>socket.destroy(Error("socket test timed out")));
    socket.on("data",data=>{reply+=data.toString()});
    socket.on("error",error=>reject(new Error(`Socket ${origin}, ${text.length} bytes, reply ${reply.slice(0,40)}: ${error.message}`)));
    socket.on("close",()=>resolve(reply));
  });
}
try {
  execFileSync("scripts/build-app",[binary,"bench/http.blood.in","--manifest",manifest],{env});
  execFileSync(process.execPath,["scripts/generate-http.mjs",manifest,join(root,"generated")],{env});
  const {createClient}=await import(pathToFileURL(join(root,"generated/client.mjs")));
  assert.throws(()=>createHttpServer({executable:binary}),/authorize/);
  assert.throws(()=>createHttpServer({executable:binary,authorize,maxBodyBytes:1048577}),RangeError);
  const origin=await listen();
  const blood=await native();
  const client=(role,base=origin)=>createClient(base,(url,init)=>fetch(url,{...init,
    headers:{...init.headers,authorization:`Bearer ${role}`,"x-forma-grants":"Users.find,Users.save"}}));
  let compared=0;
  // Use the exact URL and body produced by the client as input to the
  // independent CLI harness. Journals stay on the trusted side.
  function parity(role,expected) {
    return createClient(origin,async (url,init)=>{
      const u=new URL(url);
      const grants={writer:"all",reader:"read",public:"none"}[role];
      const [code,body]=execFileSync(binary,["http",grants,init.method,u.pathname+u.search,
        init.body??"",init.headers?.["Content-Type"]??""],{env,encoding:"utf8",cwd:root}).split("\n");
      for (const base of [origin,blood]) {
        const response=await fetch(base+u.pathname+u.search,{...init,signal:AbortSignal.timeout(5000),
          headers:{...init.headers,authorization:`Bearer ${role}`,"x-forma-grants":"Users.find,Users.save"}});
        assert.equal(response.status,expected);
        assert.equal(response.status,Number(code));
        assert.equal(response.headers.get("content-type"),"application/json");
        assert.equal(response.headers.get("connection"),"close");
        assert.equal(await response.text(),body);
      }
      compared++;
    });
  }
  const change={amounts:[1,1],note:"demo"};
  await Promise.all([
    parity("reader",200).lookup(1),parity("writer",404).lookup(2),
    parity("writer",200).update(2),parity("writer",200).adjust(1,true,change),
    parity("writer",422).adjust(1,false,{amounts:[-1],note:"demo"}),
    parity("public",200).echo("a+b π","a b&c=1"),
    parity("reader",403).adjust(1,true,change),parity("public",403).lookup(1),
    parity("writer",400).adjust(1,true,{...change,grants:["Users.save"]}),
    parity("writer",400).lookup("wrong")
  ]);
  console.log(`${compared} generated-client calls matched Node, native Blood and in-memory status and body bytes`);
  for (const base of [origin,blood]) {
    for (const role of ["reader","broken","unknown"]) {
      const r=await client(role,base).adjust(1,true,change);
      assert.equal(r.status,403);
      assert.deepEqual(await r.json(),{status:403});
    }
    assert.equal((await fetch(base+"/echo/x?label=y")).status,403);
    const bad=await client("reader",base).lookup(3);
    assert.equal(bad.status,500);
    assert.deepEqual(await bad.json(),{status:500});
    assert.deepEqual(await (await client("reader",base).lookup(1)).json(),{score:40});
  }
  console.log("Fresh authorization, forged grants, redacted worker failure and retry passed");

  const headers={authorization:"Bearer writer","content-type":"application/json"};
  const post=body=>fetch(origin+"/users/1?add=true",{method:"POST",headers,body});
  const full=JSON.stringify(change).padEnd(1048576);
  assert.equal((await post(full)).status,200);
  assert.equal((await post(Buffer.from([0xff]))).status,400);
  assert.equal((await fetch(origin+"/"+"a".repeat(8192),{headers})).status,414);
  const start="POST /users/1?add=true HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer writer\r\nContent-Type: application/json\r\n";
  assert.match(await raw(origin,start+"Content-Length: 1048577\r\nExpect: 100-continue\r\n\r\n"),/^HTTP\/1.1 413/);
  assert.match(await raw(origin,start+"Authorization: Bearer reader\r\nContent-Length: 0\r\n\r\n"),/^HTTP\/1.1 400/);
  assert.match(await raw(origin,start+"X-A: 1\r\n".repeat(65)+"\r\n"),/^HTTP\/1.1 431/);
  const tiny=await listen({maxBodyBytes:32,maxResponseBytes:4});
  assert.match(await raw(tiny,start+"Transfer-Encoding: chunked\r\n\r\n10\r\n"+"a".repeat(16)+
    "\r\n11\r\n"+"b".repeat(17)+"\r\n0\r\n\r\n"),/^HTTP\/1.1 413/);
  assert.equal((await fetch(tiny+"/users/1",{headers})).status,500);
  assert.equal((await fetch(tiny+"/users/1/update",{method:"POST",headers})).status,200);
  const short=await listen({timeoutMs:250,maxConnections:1});
  const partial=await raw(short,start+"Content-Length: 32\r\n\r\n{");
  assert.ok(partial==="" || partial.startsWith("HTTP/1.1 408"));
  assert.equal((await fetch(short+"/users/1",{headers})).status,200);
  console.log("1 MiB body, declared/chunked overflow, target, headers, UTF-8, output cap and stalled input recovery passed");

  const limited=await native(["tiny"]);
  const fast=await native(["short"]);
  const nativePost=body=>fetch(blood+"/users/1?add=true",{method:"POST",headers,body});
  assert.equal((await nativePost(full)).status,200);
  assert.equal((await nativePost(Buffer.from([0xff]))).status,400);
  assert.equal((await fetch(blood+"/"+"a".repeat(8192),{headers})).status,414);
  assert.equal((await fetch(limited+"/users/1",{headers})).status,500);
  assert.equal((await fetch(limited+"/users/1/update",{method:"POST",headers})).status,200);
  for (const [text,code] of [
    [start+"Content-Length: 1048577\r\nExpect: 100-continue\r\n\r\n",413],
    [start+"Authorization: Bearer reader\r\nContent-Length: 0\r\n\r\n",400],
    [start+"X-A: 1\r\n".repeat(65)+"\r\n",431],
    [start+"X-A: "+"a".repeat(16384)+"\r\n\r\n",431],
    [start+"Content-Length: 1\r\nContent-Length: 1\r\n\r\nx",400],
    [start+"Content-Length: 0\r\nTransfer-Encoding: chunked\r\n\r\n",400],
    [start+"Content-Encoding: gzip\r\n\r\n",415],
    [start+"Expect: other\r\n\r\n",417],
    [start.replace("writer","unknown")+"Expect: 100-continue\r\nContent-Length: 999\r\n\r\n",403],
    [start+"Transfer-Encoding: chunked\r\n\r\nzz\r\n",400],
    [start+"Transfer-Encoding: chunked\r\n\r\n100001\r\n",413]
  ]) assert.match(await raw(blood,text),new RegExp(`^HTTP/1.1 ${code}`));
  assert.match(await raw(limited,start+"Transfer-Encoding: chunked\r\n\r\n10\r\n"+"a".repeat(16)+
    "\r\n11\r\n"+"b".repeat(17)+"\r\n0\r\n\r\n"),/^HTTP\/1.1 413/);
  const payload=JSON.stringify(change);
  const chunks=start+"Transfer-Encoding: chunked\r\n\r\n"+[payload.slice(0,8),payload.slice(8)]
    .map(s=>s.length.toString(16)+"\r\n"+s+"\r\n").join("")+"0\r\n\r\n";
  for (const base of [origin,blood]) {
    const reply=await raw(base,chunks);
    assert.match(reply,/^HTTP\/1.1 200/);
    assert.ok(reply.endsWith("\r\n\r\n42"));
  }
  const interim=await raw(blood,start+`Expect: 100-continue\r\nContent-Length: ${payload.length}\r\n\r\n`+payload);
  assert.match(interim,/^HTTP\/1.1 100 Continue\r\n\r\nHTTP\/1.1 200/);
  console.log("Native Blood: header, body, output, framing, authorization before continue, chunked and UTF-8 limits passed");

  const wait="GET /users/99 HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer reader\r\n\r\n";
  for (const text of [start+"Content-Length: 32\r\n\r\n{",wait]) {
    const began=performance.now();
    const reply=await raw(fast,text);
    assert.ok(reply==="" || reply.startsWith("HTTP/1.1 408"));
    assert.ok(performance.now()-began>=150);
    assert.equal((await fetch(fast+"/users/1",{headers,signal:AbortSignal.timeout(1500)})).status,200);
  }
  // With the long deadline the next request can only complete quickly
  // if disconnecting the first client cancels its blocked provider.
  const hanging=connect(Number(new URL(blood).port),"127.0.0.1");
  await once(hanging,"connect");
  hanging.write(wait.replace("Host:","Expect: 100-continue\r\nHost:"));
  const [ack]=await once(hanging,"data",{signal:AbortSignal.timeout(2000)});
  assert.match(ack.toString(),/^HTTP\/1.1 100 Continue/);
  hanging.destroy();
  assert.equal((await fetch(blood+"/users/1",{headers,signal:AbortSignal.timeout(1500)})).status,200);
  const exhausted=await native([],binary,{FORMA_REQUESTS:"0"});
  assert.equal((await client("reader",exhausted).lookup(1)).status,500);
  assert.equal((await client("public",exhausted).echo("x","y")).status,200);
  console.log("Native Blood: input deadline, provider timeout, disconnect cancellation, request exhaustion and retry passed");

  const demo=join(root,"demo");
  execFileSync("scripts/build-app",[demo,"examples/http-host.blood.in","--manifest",manifest],{env});
  assert.equal(spawnSync(demo,["--listen"],{env,timeout:2000}).status,2);
  const token="local-test-authorization";
  const example=await native(["0"],demo,{FORMA_HTTP_TOKEN:token});
  assert.equal((await client("writer",example).lookup(1)).status,403);
  assert.equal((await client(token,example).lookup(1)).status,200);
  console.log("Native example: missing token refused, wrong token denied and authorized request passed");

  // A worker that remains alive until killed lets us test cleanup without a
  // timing race against a fast application response.
  const blocked=join(root,"blocked.cjs");
  writeFileSync(blocked,`#!/usr/bin/env node
    process.stdin.resume();
    require("node:net").createServer().listen(0,"127.0.0.1");
  `,{mode:0o700});
  const busy=await listen({executable:blocked,maxConnections:1,timeoutMs:10000});
  const server=servers.at(-1);
  const port=Number(new URL(busy).port);
  const signal=AbortSignal.timeout(4000);
  const events=channel("child_process");
  let notify;
  const started=new Promise(resolve=>{notify=({process})=>resolve(process)});
  events.subscribe(notify);
  const first=connect(port,"127.0.0.1");
  try {
    await once(first,"connect",{signal});
    first.write("GET /users/1 HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer reader\r\n\r\n");
    const worker=await Promise.race([started,once(signal,"abort").then(()=>{throw Error("worker did not start")})]);
    const reaped=once(worker,"close",{signal});
    const dropped=once(server,"drop",{signal});
    const extra=connect(port,"127.0.0.1");
    extra.on("error",()=>extra.destroy());
    await dropped;
    extra.destroy();
    first.destroy();
    const [,reason]=await reaped;
    assert.equal(reason,"SIGKILL");
  } finally {
    events.unsubscribe(notify);
    first.destroy();
  }
  console.log("Connection cap and disconnected worker cleanup passed");
} finally {
  for (const child of children) child.kill();
  for (const server of servers) {
    server.close();
    server.closeAllConnections();
  }
  rmSync(root,{recursive:true,force:true});
}
