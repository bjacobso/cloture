import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {library} from "../backends/blood/library.mjs";
import {moduleText} from "../backends/effect/generate.ts";
import {check} from "../backends/effect/verify.mjs";
import {createSession} from "../wasm/session.mjs";
import {random} from "./programs.mjs";

const rand=random(1), pick=xs=>xs[rand(xs.length)];
const atoms=[null,true,false,0,"",JSON.rawJSON("922337203685477580812345"),
  JSON.rawJSON("-0.0100E+42"),"🙂\n\t\\\"","汉字","e\u0301","\0\b\f\r\u001f"];
const keys=["z","a","aa","π","🙂","\ue000","é","e\u0301","a\n","\"",""];
function draw(depth){
  if(!depth||rand(3)===0) return pick(atoms);
  const list=Array.from({length:rand(3)},()=>draw(depth-1));
  return rand(2)?list:Object.fromEntries(list.map(x=>[pick(keys),x]));
}
function sorted(v){
  if(Array.isArray(v)) return v.map(sorted);
  if(!v||typeof v!=="object"||JSON.isRawJSON(v)) return v;
  const keys=Object.keys(v).sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b)));
  return Object.fromEntries(keys.map(k=>[k,sorted(v[k])]));
}
let deep=0;
for(let i=0;i<16;i++) deep=[deep];
let nested="quoted\nvalue";
for(let i=0;i<16;i++) nested={k:nested};
const corpus=[...atoms,deep,nested,{"🙂":[{"z":true,"a":false}],"\ue000":"π"},
  ...Array.from({length:64},()=>draw(4))];
const cases=new Map();
for(const value of corpus){
  const ordinary=JSON.stringify(value), canonical=sorted(value);
  const row=[ordinary,JSON.stringify(canonical),JSON.stringify(canonical,null,2)];
  // Feed the expected compact output back through every parser. This also
  // checks canonical idempotence when input order differs.
  cases.set(ordinary,row);
  cases.set(row[1],[row[1],row[1],row[2]]);
}
cases.set(' \r\n"\\uD83D\\uDE42\\/\\u00e9" ',Array(3).fill('"🙂/é"'));
const many=Array.from({length:32},(_,index)=>({index,word:`word-${index}`}));
const pretty=JSON.stringify(many,null,2);
cases.set(pretty,[JSON.stringify(many),JSON.stringify(many),pretty]);
const errors=[
  ["[1,\r\n ]",2,2],['{"🙂":1 "x":2}',1,8],['"\\uD800"',1,8],
  ["[truex]",1,6],["  1false",1,4],['{"k": "abc',1,11],["[  \n",2,1],
  ['"\n"',1,2],['{"a":1,"a":0}',1,8],["1e+",1,4],["false\nx",2,1],["",1,1]
];
const inputs=[...cases.keys(),...errors.map(([s])=>s)];
const path="preludes/json.lisp";
const session=await createSession(readFileSync("build/forma-session-v1.wasm"),{physicalMemoryBytes:512<<20});
const longText=("a".repeat(127)+'🙂\n"\\').repeat(220);
const wideKeys=Array.from({length:256},(_,i)=>`k${(i*73)%256}`);
wideKeys.push("k0","🙂","\ue000","k0","");
const entries=wideKeys.map((key,i)=>({key,value:String(i)}));
// Keep duplicate keys and their original relative order in the reference.
const wide="{"+[...entries].sort((a,b)=>Buffer.compare(Buffer.from(a.key),Buffer.from(b.key)))
  .map(({key,value})=>`${JSON.stringify(key)}:${JSON.stringify(value)}`).join(",")+"}";
const dir=mkdtempSync(resolve("build/json-")), cwd=resolve(dir,"compiled");
const ts=mkdtempSync(resolve("backends/effect/json-"));
const compiler=process.env.BLOOD??"blood", blood=compiler.includes("/")?resolve(compiler):compiler;
try{
  session.project({format:"forma-source/v1",entry:"/main.lisp",preludes:[],files:[
    {path:`/${path}`,source:readFileSync(path,"utf8")},
    {path:"/main.lisp",source:`(import "./${path}" [Json JString JObject JsonResult JsonOk JsonError json-parse json-print json-canonical json-indented])
      (signature wide (-> (Vector {:key String :value String}) String))
      (define wide [entries]
        (json-canonical (JObject (map (fn [e] {:key e.key :value (JString e.value)}) entries))))
      (define quote-text [s] (json-canonical (JString s)))
      (define glue [parts] (text-concat parts))
      (define observe [text]
        (match (json-parse text)
          (JsonOk v) [(json-print v) (json-canonical v) (json-indented v)]
          (JsonError l c reason) [(str "" l) (str "" c) reason]))`}]});
  const reference=inputs.map((text,i)=>{
    try{
      const row=session.call("observe",[text],text===pretty?
        {memoryBytes:384<<20,temporaryBytes:384<<20,steps:4000000}:{});
      if(cases.has(text)) assert.deepEqual(row,cases.get(text),text);
      else{
        assert.deepEqual(row.slice(0,2),errors[i-cases.size].slice(1).map(String),text);
        assert.ok(row[2].length);
      }
      return row;
    }catch(e){throw Error(`case ${i}: ${text}`,{cause:e});}
  });
  const quoted=JSON.stringify(longText);
  assert.equal(session.call("quote-text",[longText]),quoted);
  assert.equal(session.call("wide",[entries],{memoryBytes:128<<20,temporaryBytes:128<<20,steps:4000000}),wide);
  const parts=Array(100).fill("x");
  assert.throws(()=>session.call("glue",[parts],{steps:20}),/execution step budget exhausted/);
  assert.equal(session.call("glue",[parts],{steps:500}),parts.join(""));
  const core=JSON.parse(execFileSync("./forma",["emit-core",path],{
    maxBuffer:16<<20,env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"}}));
  const file=resolve(ts,"json.ts");
  writeFileSync(file,await moduleText(core));
  check([file]);
  const m=await import(pathToFileURL(file));
  assert.equal(m.json_canonical({_tag:"JString",p0:longText}),quoted);
  assert.equal(m.json_canonical({_tag:"JObject",p0:entries.map(({key,value})=>
    ({key,value:{_tag:"JString",p0:value}}))}),wide);
  function compare(name,rows){
    assert.equal(rows.length,inputs.length);
    rows.forEach((row,i)=>assert.deepEqual(row.map(s=>Buffer.from(s)),
      reference[i].map(s=>Buffer.from(s)),`${name} case ${i}: ${inputs[i]}`));
  }
  compare("Effect",inputs.map(text=>{
    const r=m.json_parse(text);
    return r._tag==="JsonOk"?[m.json_print(r.p0),m.json_canonical(r.p0),m.json_indented(r.p0)]:
      [String(r.p0),String(r.p1),r.p2];
  }));
  execFileSync(blood,["new",cwd,"--name","compiled"]);
  writeFileSync(`${cwd}/json.blood`,library(core));
  writeFileSync(`${cwd}/main.blood`,readFileSync("bench/json.blood.in"));
  const exe=resolve(dir,"probe");
  execFileSync(blood,["build","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
  const output=execFileSync(exe,{encoding:"utf8",input:JSON.stringify([longText,JSON.stringify(wideKeys),...inputs]),timeout:30000});
  const [long,ordered,...rows]=output.trimEnd().split("\n");
  assert.equal(long,quoted);
  assert.equal(ordered,wide);
  compare("Blood",rows.map(line=>JSON.parse(line)));
  console.log(`JSON seed 1: ${cases.size} distinct inputs × 3 printers, ${errors.length} located errors matched on interpreter, Blood and Effect`);
}finally{
  session.dispose();
  for(const d of [dir,ts]) rmSync(d,{recursive:true,force:true});
}
