import {execFileSync} from "../scripts/child.mjs";
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {features,rules,generate,random} from "./programs.mjs";
import {library} from "../backends/blood/library.mjs";
import {moduleText} from "../backends/effect/generate.ts";
import {check,show} from "../backends/effect/verify.mjs";
import {createSession} from "../wasm/session.mjs";

const compiler=process.env.BLOOD??"blood";
const blood=compiler.includes("/")?resolve(compiler):compiler;
const run=(cmd,path)=>execFileSync("./forma",[cmd,path],{encoding:"utf8",maxBuffer:16<<20}).trimEnd();
const exportFile=path=>JSON.parse(run("emit-core",path));
const fixtures=JSON.parse(readFileSync("conformance/cases.json")).cases.filter(c=>!c.expect.phase);
const rand=random(1);
const cases=[...fixtures];
for(const [suite,selected] of Object.entries({base:rules,...features})){
  for(const rule of selected) cases.push({id:`${suite}/${rule}`,source:generate(rand,rule,8).source});
}
const denied={Blood:new Map(),Effect:new Map()};
function unsupported(target,id,e){
  const match=e.message.match(/:\d+:\d+: unsupported (?:Effect target: )?(.+)$/);
  if(!match) throw e;
  const key=match[1], list=denied[target].get(key)??[];
  list.push(id);
  denied[target].set(key,list);
}
const temp=mkdtempSync("build/targets-");
mkdirSync("backends/effect/build",{recursive:true});
const tsdir=mkdtempSync(resolve("backends/effect/build/targets-"));
const compiled=[], modules=[], observed=new Map(), caught=new Set();
function compare(target,c,value){
  if(c.fault){
    assert.notEqual(value,c.expected,`${target} missed planted arithmetic fault`);
    caught.add(target);
    return;
  }
  assert.equal(value,c.expected,`${target}: ${c.id}`);
  const targets=observed.get(c.id)??new Set();
  targets.add(target);
  observed.set(c.id,targets);
}
function batch(entries,index){
  const cwd=resolve(temp,`batch${index}`);
  execFileSync(blood,["new",cwd,"--name","compiled"]);
  let main="namespace compiled\npub fn main() -> u8 needs { std.sys.Stdio } fails { std.sys.IoError } {\n";
  for(const [i,c] of entries.entries()){
    writeFileSync(`${cwd}/${c.name}.blood`,c.blood);
    main+=`let attempt${i} = try ${c.name}.observe()
if attempt${i} is .Err(e) { std.sys.Stdio.eprintln(e.message); return ${i+1} }
if attempt${i} is .Ok(r) { std.sys.Stdio.write_out(std.json.encode(r))?; std.sys.Stdio.write_out("\\n")? }
`;
  }
  writeFileSync(`${cwd}/main.blood`,main+"0\n}\n");
  const exe=resolve(temp,`host${index}`);
  execFileSync(blood,["build","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
  const values=execFileSync(exe,{encoding:"utf8"}).trimEnd().split("\n").map(x=>JSON.parse(x));
  assert.equal(entries.length,values.length);
  entries.forEach((c,i)=>compare("Blood",c,values[i]));
}
async function lending(path){
  const {decide_loan}=await import(pathToFileURL(path));
  const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
  try{
    const entry="examples/lending-explore.lisp";
    session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],
      files:[entry,"preludes/lending.lisp","preludes/sequence.lisp","preludes/explore.lisp"].map(path=>
        ({path:`/${path}`,source:readFileSync(path,"utf8")}))});
    for(const overdue of [true,false]) for(const today of [0,1,100]) for(let borrowed=0;borrowed<7;borrowed++){
      const witness=session.call("compare-loan",[{overdue,today,borrowed}]);
      for(const [key,limit] of [["before",5n],["after",4n]]){
        const result=decide_loan({collection:"Books",limit,days:21n},{today:BigInt(today),borrowed:BigInt(borrowed),overdue});
        assert.equal(result.reason,witness[key].reason);
        assert.equal(result.due,BigInt(witness[key].due));
      }
    }
  }finally{session.dispose();}
}
try{
  for(const [i,c] of cases.entries()){
    const name=`sample${i}`, path=`${temp}/${name}.lisp`;
    writeFileSync(path,c.source);
    const expected=run("run",path), doc=exportFile(path);
    rmSync(path);
    if(c.expect) assert.equal(expected,c.expect.value,c.id);
    const item={id:c.id,expected,name};
    try{
      const source=library(doc,{},true);
      compiled.push({...item,blood:source});
      if(c.id==="R1.comment"){
        const mutant=source.replace(`namespace compiled.${name}`,"namespace compiled.mutant").replace("num(20)","num(21)");
        assert.ok(mutant.includes("num(21)"));
        compiled.push({...item,name:"mutant",blood:mutant,fault:true});
      }
    }catch(e){unsupported("Blood",c.id,e);}
    try{
      const source=await moduleText(doc), file=`${tsdir}/${name}.ts`;
      writeFileSync(file,source);
      modules.push({...item,file});
      if(c.id==="R1.comment"){
        const file=`${tsdir}/mutant.ts`, mutant=source.replace("20n","21n");
        assert.notEqual(mutant,source);
        writeFileSync(file,mutant);
        modules.push({...item,file,fault:true});
      }
    }catch(e){unsupported("Effect",c.id,e);}
  }
  const libraries=[];
  for(const name of ["lending","dict","text","days","money"]){
    const doc=exportFile(`preludes/${name}.lisp`);
    try{
      const file=`${tsdir}/${name}.ts`;
      writeFileSync(file,await moduleText(doc,true));
      libraries.push({name,file});
    }catch(e){
      if(name!=="dict") throw e;
      unsupported("Effect",`library/${name}`,e);
    }
  }
  check([...modules,...libraries].map(c=>c.file));
  for(const c of modules){
    const m=await import(pathToFileURL(c.file));
    compare("Effect",c,show(m.result));
  }
  for(const {name,file} of libraries){
    const m=await import(pathToFileURL(file));
    if(name==="lending") await lending(file);
    else if(name==="text"){
      assert.deepEqual(m.split("a🙂🙂b","🙂"),["a","","b"]);
      assert.equal(m.slice("a🙂b",1n,2n).value,"🙂");
      assert.equal(m.parse_int("-9223372036854775808").value,-9223372036854775808n);
      assert.equal(m.parse_int("9223372036854775808")._tag,"None");
    }else if(name==="days"){
      assert.equal(m.parse_day("1900-02-29").ok,false);
      assert.equal(m.parse_day("2000-02-29").value,11016n);
      assert.equal(m.format_day(0n),"1970-01-01");
    }else if(name==="money"){
      assert.equal(m.format_money(-123450n),"-1,234.50");
      assert.equal(m.parse_money("1,234.50").value,123450n);
      assert.equal(m.percent(-1n,50n).value,-1n);
      assert.equal(m.sum_cents([9223372036854775807n,1n]).ok,false);
    }
    else throw Error(`add Effect library checks for newly supported ${name}`);
  }
  for(let i=0;i<compiled.length;i+=12) batch(compiled.slice(i,i+12),i);
  assert.equal(caught.size,2);
  for(const c of fixtures.filter(c=>/^D2\.(bytes|inflate|crc)-/.test(c.id)))
    assert.equal(observed.get(c.id)?.size,2,`missing binary target: ${c.id}`);
  for(const [target,groups] of Object.entries(denied)){
    for(const [reason,ids] of groups) console.log(`${target} unsupported ${reason}: ${ids.length} (${ids.join(", ")})`);
  }
  const both=[...observed.values()].filter(set=>set.size===2).length;
  console.log(`${cases.length} programs: Blood ${compiled.length-1}, Effect ${modules.length-1}, both ${both}; both mutations caught`);
  if(!process.argv.includes("--programs-only")){
    execFileSync(process.execPath,["scripts/build-native.mjs"],{stdio:["ignore","inherit","inherit"]});
    execFileSync(process.execPath,["bench/blood-library.mjs","--parity"],{stdio:["ignore","inherit","inherit"]});
  }
}finally{
  rmSync(temp,{recursive:true,force:true});
  rmSync(tsdir,{recursive:true,force:true});
}
