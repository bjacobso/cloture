import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {random,generate,rules} from "./programs.mjs";
import {evaluateCore} from "./core-model.mjs";

const count=Number(process.argv[2]??10000);
assert.ok(Number.isSafeInteger(count)&&count>=0);
const dir=mkdtempSync("build/agreement-"), file=`${dir}/source.lisp`;
const run=cmd=>execFileSync("./forma",[cmd,file],{encoding:"utf8"}).trimEnd();
function compare(id,source,expected){
  writeFileSync(file,source);
  const value=run("run"), doc=JSON.parse(run("emit-core"));
  rmSync(file);
  try{
    if(expected!==undefined) assert.equal(value,expected);
    assert.equal(evaluateCore(doc),value);
  }catch(e){throw Error(`${id}: ${source}`,{cause:e});}
}
try{
  const cases=JSON.parse(readFileSync("conformance/cases.json")).cases.filter(c=>!c.expect.phase);
  for(const c of cases) compare(c.id,c.source,c.expect.value);
  const rand=random(1);
  for(let i=0;i<count;i++) compare(i,generate(rand,rules[i%rules.length],8).source);
  console.log(`Source-free core agrees with checked interpreter: ${cases.length} fixtures, ${count} generated (seed 1)`);
}finally{rmSync(dir,{recursive:true,force:true});}
