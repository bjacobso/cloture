import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createSession} from "../wasm/session.mjs";

const version="forma-project/v1";
const cases=[];
function fixture(id,main,modules,expect,preludes=[]) {
  const files=Object.entries({...modules,"/main":main}).map(([path,source])=>({path,source}));
  cases.push({id,bundle:{format:"forma-source/v1",entry:"/main",preludes,files},expect});
}
const lib={"/lib":"(export plus) (define offset 2) (define plus [x] (+ offset x))"};
fixture("selected","(import \"./lib\" [plus]) (define offset 7) (plus 40)",lib,{value:"42"});
fixture("qualified","(import \"./lib\" :as m) (m/plus 40)",lib,{value:"42"});
fixture("private","(import \"./lib\" [offset]) offset",lib,{code:"private",path:"/main",at:[1,18]});
fixture("hidden","(import \"./lib\" :as m) m/offset",lib,{code:"unbound",path:"/main",at:[1,24]});
fixture("private-direct","(import \"./lib\" [plus])\noffset",lib,{code:"unbound",path:"/main",at:[2,1]});
fixture("private-pair","(import \"./lib\" [plus]) (import \"./other\" [minus]) [(plus 40) (minus 40)]",
  {...lib,"/other":"(define offset 7) (define minus [x] (- x offset)) (export minus)"},{value:"[42 33]"});
fixture("collision","(import \"./lib\" [plus]) (define plus 0) plus",lib,{code:"duplicate",path:"/main",at:[1,33]});
fixture("unknown","(import \"./lib\" []) 1",{"/lib":"(export x)"},{code:"unknown-export",path:"/lib",at:[1,9]});
fixture("cycle","(import \"./lib\" []) 1",{"/lib":"(import \"./main\" [])"},{code:"cycle",path:"/main"});
fixture("cycle-normalized","(import \"./lib\" []) 1",{"/lib":"(import \"./sub/../lib\" [])"},{code:"cycle",path:"/lib"});
fixture("missing","(import \"./sub/mod\" []) 1",{"/sub/mod":"(import \"../gone\" [])"},{code:"missing",path:"/gone"});
fixture("diamond","(import \"./a\" [f]) (import \"./sub/b\" :as b) [(f 10) (b/f 10)]",{
  ...lib,"/a":"(import \"./lib\" [plus]) (export f) (define f [x] (plus x))",
  "/sub/b":"(import \"../lib\" [plus]) (export f) (define f [x] (plus (plus x)))"
},{value:"[12 14]"});
fixture("shadow","(import \"./lib\" [plus]) [(let [plus 7] plus) (plus 1)]",lib,{value:"[7 3]"});
fixture("preludes","(+ n 1)",{"/first":"(define base 40)","/second":"(define n (+ base 1))","/unused":"("},
  {value:"42"},["/first","/second"]);
fixture("reexport","(import \"./api\" [plus]) (plus 40)",{
  ...lib,"/api":"(import \"./lib\" [plus]) (export plus)"
},{value:"42"});
const input=JSON.stringify({version,cases:cases.map(({id,bundle})=>({id,bundle}))});
if (process.argv[2]==="--input") {
  console.log(input);
  process.exit(0);
}
function failure(message) {
  const match=/^(\/[^:]+)(?::(\d+):(\d+))?: (.+)$/.exec(message);
  if(!match) throw Error(message);
  const [,path,line,column,detail]=match;
  const codes={"module does not export":"private","unbound symbol":"unbound","duplicate binding":"duplicate",
    "unknown export":"unknown-export","import cycle":"cycle","cannot read UTF-8 source":"missing"};
  const code=Object.entries(codes).find(([prefix])=>detail.startsWith(prefix))?.[1];
  if(!code) throw Error(message);
  return {code,path,...(line?{at:[+line,+column]}:{})};
}
function invoke(command,args,input) {
  const p=spawnSync(command,args,{input,encoding:"utf8",timeout:10000});
  if(p.error || ![0,1].includes(p.status)) throw p.error??Error(p.stderr);
  return p;
}
const external=process.argv.slice(2);
const [cmd,...args]=external.length?external:["python3","-I","-S","conformance/reference.py"];
const response=invoke(cmd,args,input);
assert.equal(response.status,0,response.stderr);
const batch=JSON.parse(response.stdout);
assert.equal(batch.version,version);
assert.equal(batch.results.length,cases.length);
const actual=new Map(batch.results.map(({id,actual})=>[id,actual]));
assert.equal(actual.size,cases.length);
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  for(const {id,bundle,expect} of cases) {
    const cli=invoke("./forma",["project","run","-"],JSON.stringify(bundle));
    assert.deepEqual(cli.status?failure(cli.stderr.trimEnd()):{value:cli.stdout.trimEnd()},expect,`native ${id}`);
    let wasm;
    try { wasm={value:session.project(bundle)}; } catch(error) { wasm=failure(error.message); }
    assert.deepEqual(wasm,expect,`Wasm ${id}`);
    assert.deepEqual(actual.get(id),expect,`${batch.implementation} ${id}`);
  }
  console.log(`${version}: ${cases.length} bundles matched on native, Wasm and ${batch.implementation}`);
} finally { session.dispose(); }
