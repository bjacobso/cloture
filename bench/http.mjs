import assert from "node:assert/strict";
import {execFileSync, spawnSync} from "../scripts/child.mjs";
import {copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir = mkdtempSync(join(tmpdir(), "forma-http-"));
const binary = join(dir, "http");
const fromLisp = join(dir, "from-lisp");
let comparisons = 0;
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("FORMA_")));
function run(args, limits = {}) {
  const options = {encoding:"utf8", timeout:5000,
    cwd:args[0] === "direct" ? process.cwd() : dir, env:{...env,...limits}};
  const r = spawnSync(binary, args, options);
  if (r.error) throw r.error;
  assert.equal(r.signal, null);
  if (args[0] !== "direct") {
    const other = spawnSync(fromLisp,args,options);
    if (other.error) throw other.error;
    assert.equal(other.signal,null);
    assert.deepEqual([other.status,other.stdout,other.stderr],[r.status,r.stdout,r.stderr],
      `Lisp descriptor parity: ${args[0]} ${args[2]} ${JSON.stringify(limits)}`);
    comparisons++;
  }
  if (r.status === 1) return {problem:r.stderr.trim()};
  assert.equal(r.status, 0, r.stderr);
  const [code, data, ...journal] = r.stdout.trimEnd().split("\n");
  return {code, value:JSON.parse(data), journal:journal.join("\n")};
}
const change = '{"amounts":[1,1],"note":"demo"}';
const post = ["POST","/users/1?add=true",change];
const http = ([method,target,body="",type="application/json"], grants="all", limits) =>
  run(["http",grants,method,target,body,type], limits);
const direct = (scenario, grants="all", limits) => run(["direct",grants,scenario], limits);
const rpc = (scenario, grants="all", limits) => run(["rpc",grants,scenario], limits);
const methods = {lookup:"users.get", missing:"users.get", bonus:"users.adjust",
  rejected:"users.adjust", caught:"users.update", echo:"echo.text"};
const init = JSON.stringify({jsonrpc:"2.0",id:0,method:"initialize",params:{protocolVersion:"2025-06-18",
  capabilities:{},clientInfo:{name:"test",version:"1"}}});
const ready = JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"});
const list = JSON.stringify({jsonrpc:"2.0",id:7,method:"tools/list"});
const call = (name,args) => JSON.stringify({jsonrpc:"2.0",id:"π-7",method:"tools/call",params:{name,arguments:args}});
const messages = {
  lookup:call("get_user",{id:1}), missing:call("get_user",{id:2}), caught:call("update_user",{id:2}),
  bonus:call("adjust_score",{change:JSON.parse(change),add:true,id:1}),
  rejected:call("adjust_score",{id:1,add:false,change:{note:"demo",amounts:[-1]}}),
  echo:call("echo_text",{text:"a+b π",label:"a b&c=1"})
};
const mcp = (wire,grants="all",limits={},mode="normal") => run(["mcp",grants,mode,init,ready,wire],limits);

try {
  execFileSync("scripts/build-app", [binary,"bench/http.blood.in","--manifest","examples/http-app.json"], {env});
  execFileSync("scripts/build-app", [fromLisp,"bench/http.blood.in","--manifest","examples/descriptor-app.json"], {env});
  const hello = run(["mcp","all","normal",init]).value;
  assert.equal(hello.id,0);
  assert.deepEqual(hello.result.capabilities,{tools:{}});
  assert.equal(hello.result.protocolVersion,"2025-06-18");
  assert.equal(run(["mcp","all","normal",init,list]).value.error.code,-32002);
  const discovery = mcp(list).value;
  assert.equal(discovery.id,7);
  const tools = discovery.result.tools;
  assert.deepEqual(tools.map(t=>t.name),["get_user","update_user","adjust_score","echo_text"]);
  assert.deepEqual(mcp(list,"read").value.result.tools,[tools[0],tools[3]]);
  assert.deepEqual(mcp(list,"none").value.result.tools,[tools[3]]);
  assert.equal(tools[2].description,"Add to or replace a score.");
  assert.deepEqual(tools[2].inputSchema,{type:"object",additionalProperties:false,required:["id","add","change"],
    properties:{id:{type:"integer"},add:{type:"boolean"},change:{type:"object",additionalProperties:false,
      required:["amounts","note"],properties:{amounts:{type:"array",items:{type:"integer"}},note:{type:"string"}}}}});
  assert.deepEqual(tools[0].outputSchema.oneOf[0].properties.success.properties,{score:{type:"integer"}});
  assert.deepEqual(tools[1].outputSchema.oneOf.slice(1).map(x=>x.properties.failure.properties.name.const),["Rejected"]);
  assert.deepEqual(tools[0].outputSchema.oneOf[1].properties.failure.properties.payload.properties,{id:{type:"integer"}});
  for (const [scenario, request, status, value] of [
    ["lookup", ["GET","/users/%31"], 200, {score:40}],
    ["bonus", post, 200, 42],
    ["missing", ["GET","/users/2"], 404, {error:"Missing",payload:{id:2}}],
    ["caught", ["POST","/users/2/update"], 200, -2],
    ["rejected", ["POST","/users/1?add=false",'{"note":"demo","amounts":[-1]}'], 422,
      {error:"Rejected",payload:{score:-1}}],
    ["echo", ["GET","/echo/a+b%20%CF%80?label=a+b%26c%3D1"], 200, {text:"a+b π",label:"a b&c=1"}]
  ]) {
    const host = direct(scenario);
    const response = http(request);
    assert.deepEqual(response, {code:String(status),value,journal:host.journal}, scenario);
    assert.deepEqual(host.code ? {error:host.code,payload:host.value} : host.value, value);
    const outcome = host.code ? {failure:{name:host.code,payload:host.value}} : {success:host.value};
    assert.deepEqual(rpc(scenario), {code:"rpc",value:{id:"π-7",method:methods[scenario],...outcome},
      journal:host.journal});
    const packet = mcp(messages[scenario]);
    assert.equal(packet.journal,host.journal);
    assert.deepEqual(packet.value,{jsonrpc:"2.0",id:"π-7",result:{isError:!!host.code,
      structuredContent:outcome,content:[{type:"text",text:JSON.stringify(outcome)}]}});
    console.log(scenario, status, JSON.stringify(value), "MCP, HTTP, RPC and direct journals matched");
  }
  const denied = mcp(messages.bonus,"read",{FORMA_REQUESTS:"0",FORMA_STEPS:"0"});
  assert.equal(denied.value.error.code,-32602);
  assert.equal(denied.journal,"");
  for (const wire of [call("lookup",{id:1}),call("get_user",{id:"1"}),call("get_user",{}),
    call("get_user",{id:1,grants:["Users.find"]}),messages.lookup.replace('"id":1','"id":1,"id":2'),
    call("adjust_score",{change:{amounts:[false],note:"demo"},add:true,id:1})]) {
    const invalid = mcp(wire,"all",{FORMA_STEPS:"0",FORMA_REQUESTS:"0"});
    assert.equal(invalid.value.error.code,-32602);
    assert.equal(invalid.journal,"");
  }
  assert.equal(mcp("{").value.error.code,-32700);
  assert.equal(mcp(list+"{}").value.error.code,-32700);
  assert.equal(mcp(list.replace("tools/list","other")).value.error.code,-32601);
  assert.deepEqual(mcp(call("get_user",{id:3})),direct("protocol"));
  assert.match(mcp(messages.bonus,"all",{},"before").problem,/execution cancelled/);
  assert.match(mcp(list,"all",{},"numeric").problem,/execution cancelled/);
  assert.deepEqual(mcp(messages.bonus,"all",{},"retry"),mcp(messages.bonus));
  assert.match(mcp(messages.bonus,"all",{FORMA_TEMPORARY_BYTES:"0"}).problem,/during MCP decoding/);
  assert.deepEqual(rpc("bonus","read",{FORMA_REQUESTS:"0"}),direct("bonus","read"));
  assert.deepEqual(rpc("protocol"),direct("protocol"));
  assert.match(run(["before","all","bonus"],{FORMA_STEPS:"0"}).problem,/execution cancelled/);
  assert.match(direct("cancel").problem,/execution cancelled/);
  assert.deepEqual(rpc("cancel"),direct("cancel"));
  assert.deepEqual(run(["retry","all","bonus"]),rpc("bonus"));
  assert.match(rpc("bonus","all",{FORMA_TEMPORARY_BYTES:"0"}).problem,/during RPC decoding/);
  const getRequest = {id:"π-7",method:"users.get",args:[1]};
  for (const bad of [{id:""},{method:"lookup"},{method:"Users.find"},{args:[]},{args:[1,2]},
    {args:["1"]},{grants:["Users.find"]},{method:"users.adjust",args:[1,true,{amounts:["1"],note:"demo"}]}]) {
    assert.match(run(["raw","all",JSON.stringify({...getRequest,...bad})],{FORMA_STEPS:"0"}).problem,/invalid RPC request/);
  }
  for (const wire of ['{"id":"x","id":"π-7","method":"users.get","args":[1]}',JSON.stringify(getRequest)+"{}"]) {
    assert.match(run(["raw","all",wire]).problem,/invalid RPC request/);
  }
  const missing = {name:"Missing",payload:{id:2}};
  for (const bad of [{success:true},{success:{score:1},id:"other"},{success:{score:1},method:"users.update"},
    {success:{score:1},failure:missing},{failure:{name:"Missing",payload:{id:false}}},
    {failure:{name:"Rejected",payload:{score:-1}}}, {success:{score:1},events:[]}]) {
    assert.match(run(["reply","all","lookup",JSON.stringify({id:"π-7",method:"users.get",...bad})]).problem,
      /invalid RPC reply/);
  }
  assert.match(run(["reply","all","caught",JSON.stringify({id:"π-7",method:"users.update",failure:missing})]).problem,
    /invalid RPC reply/);
  assert.match(direct("bonus","read").problem, /missing grant Users.save/);
  assert.deepEqual(http([...post,"Application/JSON; charset=UTF-8"]), http(post));
  assert.deepEqual(http(["POST",post[1],`  ${change}\n`]), http(post));
  assert.deepEqual(http(post,"read",{FORMA_REQUESTS:"0"}), {code:"403",value:{status:403},journal:""});
  assert.deepEqual(http(["GET","/users/3"]),direct("protocol"));
  assert.match(direct("protocol").problem,/expected \{:score Int\}, got Bool/);
  for (const [status, request] of [
    [404,["GET","/private"]], [405,["DELETE","/users/1"]], [400,["GET","/users/not-an-int"]],
    [400,["GET","/users/1?extra=1"]], [400,["GET","/users/%ZZ"]], [400,["GET","/users/%2F"]],
    [400,["GET","/echo/%FF?label=x"]], [400,["GET","/echo/a?label=%FF"]],
    [400,["GET","/users/1","null"]], [400,["POST","/users/1",change]],
    [400,["POST","/users/1?add=0",change]], [400,["POST","/users/1?add=true&%61dd=false",change]],
    [415,[...post,"text/plain"]], [415,[...post,"application/json;charset=utf-16"]],
    [413,["POST",post[1],"oversized"]],
    [414,["GET","/echo/"+"a".repeat(8192)]],
    ...["", "{", "null", "[]", "{}", change+"{}", '{"amounts":[true],"note":"demo"}',
        '{"amounts":[1.5],"note":"demo"}','{"amounts":[9223372036854775808],"note":"demo"}',
        '{"amounts":1,"note":"demo"}','{"amounts":[],"note":"a","note":"b"}',
        '{"amounts":[],"note":"a","extra":1}'].map(body => [400,[post[0],post[1],body]])
  ]) {
    assert.deepEqual(http(request,"all",{FORMA_REQUESTS:"0",FORMA_STEPS:"0"}),
      {code:String(status),value:{status},journal:""}, JSON.stringify(request).slice(0,120));
  }
  for (const limits of [{FORMA_REQUESTS:"0"},{FORMA_REQUESTS:"1"},{FORMA_STEPS:"3"},{FORMA_DEPTH:"1"},
    {FORMA_CHECK_STEPS:"0"},{FORMA_SOLVER_STEPS:"0"},{FORMA_MEMORY_BYTES:"100"},{FORMA_OUTPUT_BYTES:"1"}]) {
    const host = direct("bonus","all",limits);
    assert.match(host.problem,/budget exhausted|depth limit/);
    assert.deepEqual(http(post,"all",limits),host);
    assert.deepEqual(rpc("bonus","all",limits),host);
    assert.deepEqual(mcp(messages.bonus,"all",limits),host);
  }
  assert.match(http(post,"all",{FORMA_TEMPORARY_BYTES:"0"}).problem,/during request target/);
  assert.match(http(post,"all",{FORMA_TEMPORARY_BYTES:"700"}).problem,/during JSON body/);
  const spec = JSON.parse(readFileSync("examples/http-app.json","utf8"));
  for (const file of [...spec.preludes, spec.program]) copyFileSync(join("examples",file),join(dir,file));
  const manifest = join(dir,"invalid.json");
  const [tool] = spec.mcp;
  for (const [mcp, diagnostic] of [[[tool,tool],/duplicate MCP tool/],
    [[{...tool,entry:"internal"}],/unknown MCP entry/],[[{...tool,name:"bad tool"}],/invalid MCP tool/],
    [[{...tool,description:" "}],/invalid MCP tool/],[[{...tool,args:[]}],/wrong MCP argument count/],
    [[{...spec.mcp[3],args:["text","text"]}],/duplicate MCP argument/]]) {
    writeFileSync(manifest,JSON.stringify({...spec,mcp}));
    const r = spawnSync("./forma",["emit-app","--manifest",manifest],{env,encoding:"utf8"});
    assert.equal(r.status,1);
    assert.equal(r.stdout,"");
    assert.match(r.stderr,diagnostic);
  }
  console.log("MCP lifecycle, schemas, grants, typed results, cancellation, retry and exhaustion passed");
  const server = join(dir,"stdio");
  execFileSync("scripts/build-app",[server,"examples/http-host.blood.in","--manifest","examples/http-app.json"],{env});
  const lines = [init,ready,list,messages.bonus,messages.missing];
  const replies = execFileSync(server,["--mcp"],{cwd:dir,env,input:lines.join("\n")+"\n",encoding:"utf8"})
    .trimEnd().split("\n").map(line=>JSON.parse(line));
  assert.deepEqual(replies,[hello,discovery,mcp(messages.bonus).value,mcp(messages.missing).value]);
  const overflow = spawnSync(server,["--mcp"],{cwd:dir,env,input:"x".repeat(1048577)+"\n",encoding:"utf8"});
  assert.equal(overflow.status,1);
  assert.match(overflow.stderr,/exceeds 1 MiB/);
  assert.equal(overflow.stdout,"");
  console.log("MCP stdio handshake, discovery, success, failure and input cap passed");
  const [binding] = spec.rpc;
  for (const [rpc, diagnostic] of [[[binding,binding],/duplicate RPC method/],
    [[{...binding,entry:"internal"}],/unknown application entry/],
    [[{...binding,method:"bad name"}],/invalid RPC method/]]) {
    writeFileSync(manifest,JSON.stringify({...spec,rpc}));
    const r = spawnSync("./forma",["emit-app","--manifest",manifest],{env,encoding:"utf8"});
    assert.equal(r.status,1);
    assert.equal(r.stdout,"");
    assert.match(r.stderr,diagnostic);
  }
  console.log("Unary RPC contracts, grants, cancellation, invalid messages and exhaustion passed");
  const [get,,adjust] = spec.http;
  for (const [routes, diagnostic] of [
    [[get,{...get,path:"/users/:other",args:["path:other"]}],/overlapping HTTP route/],
    [[{...get,entry:"internal"}],/unknown application entry/],
    [[{...get,args:["path:other"]}],/invalid HTTP argument/],
    [[{...get,args:[]}],/wrong HTTP argument count/],
    [[{...get,failures:[]}],/missing failure mapping/],
    [[{...get,failures:[{name:"Rejected",status:400}]}],/unexpected failure mapping/],
    [[{...get,failures:[{name:"Missing",status:200}]}],/expected status/],
    [[{...adjust,args:["path:id","query:add","query:record"]}],/requires Int, Bool or String/]
  ]) {
    writeFileSync(manifest,JSON.stringify({...spec,http:routes}));
    const r = spawnSync("./forma",["emit-app","--manifest",manifest],{env,encoding:"utf8"});
    assert.equal(r.status,1);
    assert.equal(r.stdout,"");
    assert.match(r.stderr,diagnostic);
  }
  console.log("HTTP decoding, route checks, grant denial, invalid replies and exhaustion passed");
  console.log(`${comparisons} Lisp descriptor and JSON adapter calls matched status, output, journals and diagnostics`);
} finally {
  rmSync(dir,{recursive:true,force:true});
}
