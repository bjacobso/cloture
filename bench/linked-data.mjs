import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";

const dir=mkdtempSync(join(tmpdir(),"forma-contracts-"));
const binary=join(dir,"server"), manifest=join(dir,"app.json"), file=join(dir,"data.lisp");
const request=(...args)=>spawnSync(binary,args,{encoding:"utf8",input:"",timeout:5000});
const wire=(method,params,id)=>JSON.stringify({jsonrpc:"2.0",method,params,id});
const init=wire("initialize",{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"test",version:"1"}},0);
const ready=wire("notifications/initialized",{});
const second=p=>{
  assert.equal(p.status,0,p.stderr);
  return JSON.parse(p.stdout.split("\n")[1]);
};
try {
  writeFileSync(file,`(type Row {:amount (Nullable Int) :flag (Nullable Bool) :labels (Vector (Nullable String))})
    (: normalize (-> Row (Effect {:amount Int :flag Bool :labels (Vector (Nullable String))})))
    (define normalize [r] (succeed {:amount (nullable-or r.amount 9) :flag (nullable-or r.flag true) :labels r.labels}))`);
  const entry="normalize";
  writeFileSync(manifest,JSON.stringify({format:"forma-app/v1",program:"data.lisp",preludes:[],
    entries:[{name:entry,grants:[]}],rpc:[{entry,method:entry}],
    mcp:[{name:entry,entry,args:["row"],description:"Normalize a row"}],
    http:[{method:"POST",path:"/row",entry,args:["body"],failures:[]}]}));
  execFileSync("scripts/build-app",[binary,"bench/http.blood.in","--manifest",manifest],{input:"",timeout:300000});
  const mcp=message=>second(request("mcp","none","normal",init,ready,message));
  const schema=mcp(wire("tools/list",{},1)).result.tools[0].inputSchema.properties.row;
  assert.deepEqual(schema.properties.amount.type,["integer","null"]);
  assert.ok(schema.required.includes("amount"));
  const labels=["",null,"π"];
  for(const [row,expected] of [
    [{amount:null,flag:null,labels},{amount:9,flag:true,labels}],
    [{amount:0,flag:false,labels},{amount:0,flag:false,labels}],
    [{flag:null,labels}], [{amount:false,flag:null,labels}],
    [{amount:null,flag:1,labels}], [{amount:null,flag:null,labels:[null,1]}]
  ]) {
    const rpc=request("raw","none",JSON.stringify({id:"x",method:entry,args:[row]}));
    const http=request("http","none","POST","/row",JSON.stringify(row),"application/json");
    const tool=mcp(wire("tools/call",{name:entry,arguments:{row}},2));
    assert.equal(http.status,0,http.stderr);
    if(expected) {
      assert.deepEqual(second(rpc).success,expected);
      assert.deepEqual(second(http),expected);
      assert.deepEqual(tool.result.structuredContent.success,expected);
    } else {
      assert.equal(rpc.status,1);
      assert.match(rpc.stderr,/invalid RPC request/);
      assert.match(http.stdout,/^400\n/);
      assert.equal(tool.error.code,-32602);
    }
  }
  writeFileSync(file,`(error Invalid (Optional Int))
    (: bad (-> (Effect Int [Invalid]))) (define bad [] (fail (Invalid (Some 7))))`);
  const bad=spawnSync("./forma",["emit-app","bad",file],{encoding:"utf8",input:"",timeout:5000});
  assert.equal(bad.status,1);
  assert.equal(bad.stdout,"");
  assert.match(bad.stderr,/unsupported compiled host data type Optional/);
  console.log("18 compiled HTTP/RPC/MCP nullable cases and non-data failure rejection passed");
} finally { rmSync(dir,{recursive:true,force:true}); }
