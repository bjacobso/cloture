import assert from "node:assert/strict";
import {coreGraph} from "./core-graph.mjs";
import {execFileSync,spawnSync} from "../scripts/child.mjs";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import Ajv from "../build/core-tools/node_modules/ajv/dist/ajv.js";

const validate=new Ajv().compile(JSON.parse(readFileSync("forma-core.schema.json","utf8")));
function load(...paths){
  const json=execFileSync("./forma",["emit-core",...paths],{encoding:"utf8",maxBuffer:16<<20});
  const doc=JSON.parse(json);
  assert.ok(validate(doc),JSON.stringify(validate.errors));
  coreGraph(doc);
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
  assert.ok(doc.nodes.some(n=>n.text==="f" && n.binding!==undefined && n.id!==n.binding));
  for(const change of [x=>x.nodes.pop(),x=>x.nodes.push(x.nodes[0]),
    x=>x.nodes[0].children.push(x.nodes[0].id),x=>x.nodes.find(n=>n.binding!==undefined).binding=-1]){
    const bad=structuredClone(doc);
    change(bad);
    assert.throws(()=>coreGraph(bad));
  }
  const fixtures=JSON.parse(readFileSync("conformance/cases.json")).cases.filter(c=>!c.expect.phase);
  for(const {source,id} of fixtures){
    writeFileSync(file,source);
    const program=load(file);
    const calls=program.nodes.filter(n=>n.dispatch);
    if(id==="T9.ordered") assert.equal(calls[0].dispatch.instances.length,2);
    if(id==="T9.reordered") assert.deepEqual(calls[0].dispatch.positions,[1,2,0]);
    if(id==="T6.nested") assert.ok(calls.some(n=>n.dispatch.instances.length===1));
    if(id==="E2.resource"){
      const params=program.nodes.filter(n=>n.tag==="Lambda").map(n=>
        program.nodes.find(p=>p.id===n.children[1]).children[0]);
      assert.equal(new Set(params).size,2);
      const refs=program.nodes.filter(n=>n.text.endsWith("/x") && !params.includes(n.id));
      assert.deepEqual(refs.map(n=>n.binding),[params[0]]);
    }
    for(const n of program.nodes){
      if(n.text.startsWith("L#")) assert.ok(n.type && n.binding!==undefined,`${id}: ${n.text}`);
    }
  }
  console.log(`${fixtures.length} successful fixture graphs validated`);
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
