import {execFileSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {library} from "../backends/blood/library.mjs";

const blood=process.env.BLOOD??"blood";
const compiler=blood.includes("/")?resolve(blood):blood;
const dir=mkdtempSync("build/library-"), cwd=resolve(dir,"compiled");
function core(path){
  return JSON.parse(execFileSync("./forma",["emit-core",path],{encoding:"utf8",maxBuffer:16<<20}));
}
try{
  execFileSync(compiler,["new",cwd,"--name","compiled"]);
  for(const name of ["text","lending","days","money"]){
    const doc=core(`preludes/${name}.lisp`);
    writeFileSync(`${cwd}/${name}.blood`,library(doc));
  }
  assert.throws(()=>library(core("examples/text.lisp")),/text\.lisp:\d+:\d+: unsupported Expression/);
  const bad=`${dir}/action.lisp`;
  writeFileSync(bad,"(export later) (define later [n] (succeed (+ n 1)))");
  assert.throws(()=>library(core(bad)),/action\.lisp:1:\d+: unsupported Action/);
  writeFileSync(`${cwd}/main.blood`,readFileSync("bench/blood-library.blood.in"));
  for(const op of ["check","test"]) execFileSync(compiler,[op],{cwd,stdio:"inherit"});
}finally{rmSync(dir,{recursive:true,force:true});}
