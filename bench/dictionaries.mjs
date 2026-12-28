import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {measure,run} from "./action-cost.mjs";

// Experimental single-method T5/T6 elaborator. Input is a checked graph,
// including resolved call positions and concrete argument types.
function elaborate({nodes,steps}){
  const graph=new Map(nodes.map(n=>[n.id,n]));
  const children=n=>n.children.map(i=>graph.get(i));
  const instances=new Map(), methods=new Set(), out=[];
  const delimiters={"(":")","[":"]","{":"}"};
  function evidence(type){
    if(type.tag==="'instance:0") return "required";
    const inst=instances.get(type.tag);
    assert.ok(inst,`missing dictionary for ${type.tag}`);
    const inner=inst.requires?` ${evidence(type.parts[0])}`:"";
    return `(${inst.name}${inner})`;
  }
  function emit(n){
    const xs=children(n);
    if(n.dispatch){
      const {positions,nested}=n.dispatch;
      assert.ok(!nested&&positions.length===1);
      const arg=xs[1+positions[0]];
      return `((get ${evidence(arg.type)} :method) ${xs.slice(1).map(emit).join(" ")})`;
    }
    if(Object.hasOwn(delimiters,n.text))
      return n.text+xs.map(emit).join(" ")+delimiters[n.text];
    if(n.tag==="Text") return JSON.stringify(n.text.slice(1));
    return n.text.replace(/^L#(\d+)\/.*/,"local$1");
  }
  for(const step of steps){
    const n=graph.get(step.id), xs=children(n);
    if(step.kind==="Class"){
      assert.equal(step.methods.length,1);
      methods.add(step.methods[0].name);
      assert.equal(methods.size,1);
    }else if(step.kind==="Instance"){
      const name=`dictionary${step.id}`,requires=xs[2].text===":where";
      assert.equal(step.targets.length,1);
      if(requires) assert.equal(children(xs[3]).length,1);
      instances.set(step.targets[0],{name,requires});
      const [,method,fn]=children(xs.at(-1));
      assert.ok(methods.has(method.text));
      out.push(`(define ${name} [${requires?"required":""}] {:method ${emit(fn)}})`);
    }else if(step.kind==="Define"&&methods.has(xs[2].text)){
      // Alias calls already carry the original dispatch metadata.
      continue;
    }else out.push(emit(n));
  }
  return out.join("\n");
}

const dir=mkdtempSync("build/dicts-");
try{
  const path=`${dir}/program.lisp`;
  const cli=op=>execFileSync("./forma",[op,path],{encoding:"utf8",timeout:5000,stdio:["ignore","pipe","pipe"]}).trim();
  const cases=JSON.parse(readFileSync("conformance/cases.json")).cases.filter(c=>/^T[56]\./.test(c.id));
  let compared=0;
  for(const {id,source,expect} of cases){
    writeFileSync(path,source);
    if(expect.phase){assert.throws(()=>cli("emit-core"),e=>e.status===1);continue;}
    const explicit=elaborate(JSON.parse(cli("emit-core")));
    writeFileSync(path,explicit);
    assert.equal(cli("run"),expect.value,id);
    const core=JSON.parse(cli("emit-core"));
    assert.ok(core.steps.every(s=>!["Class","Instance"].includes(s.kind)));
    assert.ok(core.nodes.every(n=>!n.dispatch));
    assert.equal(run(explicit),expect.value,id);
    if(id==="T6.nested"){
      measure("outer",source,expect.value);
      measure("dictionary",explicit,expect.value);
    }
    compared++;
  }
  assert.equal(compared,6);
  const ambiguous=`(typeclass (C a) (signature c (-> a Int)))
    (instance (C (Vector Int)) (define c [xs] 1))
    (instance (C (Vector Bool)) (define c [xs] 2))`;
  assert.throws(()=>run(ambiguous),/overlap|ambiguous instance/);
  const manual=`(define choose [dict xs] ((get dict :method) xs))
    (signature number (-> (Vector Int) Int)) (define number [xs] 1)
    (signature flag (-> (Vector Bool) Int)) (define flag [xs] 2)
    (define ints {:method number}) (define flags {:method flag})`;
  assert.equal(run(manual+" [(choose ints [42]) (choose flags [true])]"),"[1 2]");
  assert.throws(()=>run(manual+" (choose flags [42])"),/expected .*Bool.*got .*Int/);
  assert.equal(run(manual+" (choose {:method (fn [x] 3)} [42])"),"3");
  console.log(`${compared} T5/T6 translations; ${cases.length-compared} rejected before elaboration; explicit choice tested`);
}finally{rmSync(dir,{recursive:true,force:true});}
