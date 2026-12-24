import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import Ajv from "../build/core-tools/node_modules/ajv/dist/ajv.js";

const validate=new Ajv().compile(JSON.parse(readFileSync("forma-core.schema.json","utf8")));
function load(...paths){
  const json=execFileSync("./forma",["emit-core",...paths],{encoding:"utf8",maxBuffer:16<<20});
  const doc=JSON.parse(json);
  assert.ok(validate(doc),JSON.stringify(validate.errors));
  const ids=new Set(doc.nodes.map(n=>n.id));
  assert.equal(ids.size,doc.nodes.length);
  for(const step of doc.steps) assert.ok(ids.has(step.id));
  for(const node of doc.nodes) for(const child of node.children) assert.ok(ids.has(child));
  return doc;
}
const dir=mkdtempSync("build/core-");
try {
  const file=`${dir}/input.lisp`;
  writeFileSync(file,"(define f [x] (+ x 1)) (quot (f 2) 0)");
  const doc=load(file);
  assert.deepEqual(doc,load(file));
  assert.deepEqual(doc.steps.map(s=>s.kind),["Define","Expression"]);
  assert.equal(doc.nodes.find(n=>n.id===doc.steps[1].id).type.tag,"Int");
  assert.ok(doc.nodes.some(n=>n.tag==="Lambda"));
  for(const change of [x=>delete x.steps,x=>delete x.nodes[0].type,x=>x.nodes[0].tag="Bogus",
    x=>x.format="forma-core/v2",x=>x.nodes[0].children.push(-1)]){
    const bad=structuredClone(doc);
    change(bad);
    assert.equal(validate(bad),false);
  }
  writeFileSync(file,"(+ true 2)");
  const failed=spawnSync("./forma",["emit-core",file],{encoding:"utf8"});
  assert.equal(failed.status,1);
  assert.equal(failed.stdout,"");
  assert.match(failed.stderr,/expected Int/);
  for(const name of ["text","dict","money","days","lending"]){
    const path=`preludes/${name}.lisp`;
    const lib=load(path);
    assert.ok(Object.keys(lib.modules.find(m=>m.path===path).exports).length,path);
  }
  const policy=load("examples/expenses/policy.lisp");
  assert.ok(policy.nodes.some(n=>n.frames.some(f=>f.name==="expense-policy")));
  assert.ok(policy.modules.length>=3);
  console.log("Core export: schema, modules, origins, rejection and non-execution passed");
} finally { rmSync(dir,{recursive:true,force:true}); }
