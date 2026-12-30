import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "../scripts/child.mjs";
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const root=mkdtempSync(join(tmpdir(),"forma-openapi-"));
const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!name.startsWith("FORMA_")));
const manifest="examples/descriptor-app.json";
const generate=(input,folder)=>execFileSync(process.execPath,["scripts/generate-http.mjs",input,join(root,folder)],{env});
const read=(folder,name)=>readFileSync(join(root,folder,name),"utf8");
const schema=item=>item.content["application/json"].schema;
try {
  generate(manifest,"lisp");
  generate("examples/http-app.json","legacy");
  for (const name of ["openapi.json","client.mjs"]) {
    assert.equal(read("legacy",name),read("lisp",name));
    assert.doesNotMatch(read("lisp",name),/Users\.find|Users\.save|grants|\.lisp/);
  }
  const doc=JSON.parse(read("lisp","openapi.json"));
  assert.equal(doc.openapi,"3.1.0");
  const user=doc.paths["/users/{id}"];
  assert.equal(user.get.operationId,"lookup");
  assert.equal(user.post.operationId,"adjust");
  assert.deepEqual(user.post.parameters,[
    {in:"path",name:"id",required:true,schema:{type:"integer"}},
    {in:"query",name:"add",required:true,schema:{type:"boolean"}}
  ]);
  assert.deepEqual(schema(user.post.requestBody),{type:"object",additionalProperties:false,
    required:["amounts","note"],properties:{amounts:{type:"array",items:{type:"integer"}},note:{type:"string"}}});
  assert.equal(schema(user.post.responses[200]).type,"integer");
  assert.equal(schema(user.post.responses[404]).properties.error.const,"Missing");
  assert.deepEqual(schema(user.post.responses[422]).properties.payload.required,["score"]);
  assert.equal(doc.paths["/users/{id}/update"].post.responses[404],undefined);

  const spec=JSON.parse(readFileSync("examples/http-app.json","utf8"));
  for (const name of [...spec.preludes,spec.program]) copyFileSync(join("examples",name),join(root,name));
  spec.http[2].failures[1].status=404;
  const file=join(root,"test.json");
  writeFileSync(file,JSON.stringify(spec));
  generate(file,"shared");
  const shared=JSON.parse(read("shared","openapi.json")).paths["/users/{id}"].post;
  assert.equal(shared.responses[404].description,"Missing or Rejected");
  assert.deepEqual(schema(shared.responses[404]).oneOf.map(x=>x.properties.error.const),["Missing","Rejected"]);
  const conflict=structuredClone(spec);
  conflict.http[0].path="/users/:user";
  conflict.http[0].args=["path:user"];
  writeFileSync(file,JSON.stringify(conflict));
  const invalid=spawnSync(process.execPath,["scripts/generate-http.mjs",file,join(root,"conflict")],{env,encoding:"utf8"});
  assert.equal(invalid.status,1);
  assert.match(invalid.stderr,/inconsistent path parameters/);
  writeFileSync(file,JSON.stringify(spec));
  const reject=(pattern,limits={})=>{
    const r=spawnSync("./forma",["emit-http","--manifest",file],{encoding:"utf8",env:{...env,...limits}});
    assert.equal(r.status,1);
    assert.equal(r.stdout,"");
    assert.match(r.stderr,pattern);
  };
  reject(/output budget exhausted/,{FORMA_OUTPUT_BYTES:"10"});
  spec.entries[0].grants=[];
  writeFileSync(file,JSON.stringify(spec));
  reject(/missing grant Users.find/);
  console.log("OpenAPI: identical Lisp and JSON generation, checked schemas, shared statuses and rejection passed");

  if (!process.argv.includes("--projection-only")) await verifyClient();
} finally { rmSync(root,{recursive:true,force:true}); }

async function verifyClient() {
  const binary=join(root,"host");
  execFileSync("scripts/build-app",[binary,"bench/http.blood.in","--manifest",manifest],{env});
  const {createClient}=await import(pathToFileURL(join(root,"lisp","client.mjs")));
  const connect=grants=>createClient("https://example.test",(target,init)=>{
    const url=new URL(target);
    assert.equal(url.origin,"https://example.test");
    const [status,body]=execFileSync(binary,["http",grants,init.method,url.pathname+url.search,
      init.body??"",init.headers?.["Content-Type"]??""],{env,cwd:root,encoding:"utf8"}).split("\n");
    return new Response(body,{status:Number(status)});
  });
  const client=connect("all");
  for (const [res,status,expected] of [
    [client.lookup(1),200,{score:40}],
    [client.lookup(2),404,{error:"Missing",payload:{id:2}}],
    [client.update(2),200,-2],
    [client.adjust(1,true,{amounts:[1,1],note:"demo"}),200,42],
    [client.adjust(1,false,{amounts:[-1],note:"demo"}),422,{error:"Rejected",payload:{score:-1}}],
    [client.echo("a+b π","a b&c=1"),200,{text:"a+b π",label:"a b&c=1"}],
    [connect("read").adjust(1,true,{amounts:[],note:""}),403,{status:403}]
  ]) {
    assert.equal(res.status,status);
    assert.deepEqual(await res.json(),expected);
  }
  assert.throws(()=>client.echo("..","x"),/invalid text/);
  assert.throws(()=>client.lookup(),/expected 1 arguments/);
  assert.throws(()=>client.adjust(1,true,{amounts:[2**53],note:""}),/safe JSON integer/);
  console.log("Generated client: seven compiled requests, recovery, grant denial, Unicode and invalid inputs passed");
}
