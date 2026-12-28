import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
import {createSession} from "../wasm/session.mjs";

const source=`
(signature optional (-> {:n (Optional Int)} Int))
(define optional [r] (match r.n (Some n) n None 9))
(signature nullable (-> {:n (Nullable Int)} Int))
(define nullable [r] (nullable-or r.n 9))
(signature flags (-> (Vector (Nullable Bool)) (Vector Bool)))
(define flags [xs] (map (fn [x] (nullable-or x true)) xs))
(signature label (-> (Nullable String) String))
(define label [x] (nullable-or x "missing"))`;
const cases=[
  ["optional",{},"missing field"],["optional",{n:0},"expected (Optional Int)"],
  ["optional",{n:null},"expected (Optional Int)"],["nullable",{},"missing field"],
  ["nullable",{n:false},"expected Int"],["nullable",{n:null},null,9],
  ["nullable",{n:0},null,0],["flags",[true,null,false],null,[true,true,false]],
  ["label",null,null,"missing"],["label","",null,""]
];
const input=JSON.stringify({source,calls:cases.map(([name,arg])=>[name,arg])});
const native=JSON.parse(execFileSync("python3",["-c",`
import json, sys
from native.forma import Session, FormaError
batch=json.load(sys.stdin)
out=[]
with Session() as s:
    s.load("profile",batch["source"])
    for name,arg in batch["calls"]:
        try: out.append({"value":s.call(name,[arg])})
        except FormaError as e: out.append({"error":str(e)})
print(json.dumps(out))`],{input,timeout:10000}));
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  session.load("profile",source);
  for(const [i,[name,arg,error,value]] of cases.entries()){
    let actual;
    try { actual={value:session.call(name,[arg])}; }
    catch(e) { actual={error:e.message}; }
    assert.deepEqual(actual,native[i],name);
    if(error) assert.ok(actual.error?.startsWith(`host:${name}:argument 1: ${error}`),JSON.stringify(actual));
    else assert.deepEqual(actual,{value});
  }
} finally { session.dispose(); }

function emit(source) {
  const bundle={format:"forma-source/v1",entry:"/main",preludes:[],files:[{path:"/main",source}]};
  return spawnSync("./forma",["project","emit-json","-"],{input:JSON.stringify(bundle),encoding:"utf8",timeout:5000});
}
const ir=emit(`(macro (schema t) :types {:t Type} :ir Type t)
  {:tag :example :schema (schema {:z (Optional (Nullable String)) :a (Vector Int)})}`);
assert.equal(ir.status,0,ir.stderr);
assert.deepEqual(JSON.parse(ir.stdout),{format:"forma-data/v1",value:{tag:":example",
  schema:{type:"object",properties:{a:{type:"array",items:{type:"integer"}},z:{type:["string","null"]}},
    required:["a"],additionalProperties:false}}});
const load=input=>execFileSync("./forma",["import-json","-"],{input,encoding:"utf8",timeout:5000});
assert.deepEqual(JSON.parse(load(ir.stdout)),JSON.parse(ir.stdout));
assert.equal(load(load(ir.stdout)),load(ir.stdout));
for(const source of ["(Some 7)","(succeed 1)","(fn [x] x)"]){
  const result=emit(source);
  assert.equal(result.status,1);
  assert.equal(result.stdout,"");
  assert.match(result.stderr,/artifact expects plain data/);
}
console.log(`${cases.length} native and Wasm host calls, schema IR round trip and three non-data rejections passed`);
