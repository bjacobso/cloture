import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {library} from "../backends/blood/library.mjs";
import {coreGraph} from "./core-graph.mjs";
import {createSession} from "../wasm/session.mjs";

const blood=process.env.BLOOD??"blood";
const compiler=blood.includes("/")?resolve(blood):blood;
const dir=mkdtempSync("build/library-"), cwd=resolve(dir,"compiled");
async function lendingOracle(){
  const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
  const entry="examples/lending-explore.lisp";
  try{
    session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],
      files:[entry,"preludes/lending.lisp","preludes/sequence.lisp","preludes/explore.lisp"].map(path=>
        ({path:`/${path}`,source:readFileSync(path,"utf8")}))});
    const expected=[];
    for(const overdue of [false,true]) for(const today of [0,1,100]) for(let borrowed=0;borrowed<7;borrowed++){
      const {before,after}=session.call("compare-loan",[{borrowed,today,overdue}]);
      for(const {reason,due} of [before,after]){
        assert.match(reason,/^[a-z]+$/);
        assert.ok(Number.isSafeInteger(due));
        expected.push(`lending.Row5 { reason: "${reason}", due: ${due} }`);
      }
    }
    return `namespace compiled\npriv fn oracle() -> Vec<lending.Row5> { [${expected.join(",\n")}] }\n`;
  }finally{session.dispose();}
}
function core(path){
  return JSON.parse(execFileSync("./forma",["emit-core",path],{
    encoding:"utf8",maxBuffer:16<<20,env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"}}));
}

// Reuse the checked operands of the text assertions so the public calls
// and their expected values cannot drift from examples/text.lisp.
function textTests(){
  const path="examples/text.lisp", doc=core(path), graph=coreGraph(doc);
  const names=new Map(Object.entries(doc.modules[0].exports).map(([k,v])=>
    [v,k.replaceAll("-","_").replace(/\?$/,"_p")]));
  const children=n=>n.children.map(i=>graph.get(i));
  function code(n){
    if(n.tag==="Number" && /^-?\d+$/.test(n.text)) return n.text;
    if(n.tag==="Text") return JSON.stringify(n.text.slice(1)).replaceAll("$","$$$$");
    if(n.tag==="Vector") return `[${children(n).map(code).join(", ")}]`;
    const [op,...args]=children(n);
    if(op?.text==="not") return `!${code(args[0])}`;
    if(names.has(op?.text)) return `text.${names.get(op.text)}(${args.map(code).join(", ")})?`;
    throw Error(`${n.at}: unsupported text test ${n.text}`);
  }
  const checks=children(graph.get(doc.steps.at(-1).id));
  const expected=execFileSync("./forma",["run",path],{encoding:"utf8"}).trim();
  assert.equal(expected,`[${checks.map(()=>"true").join(" ")}]`);
  return `test "text assertions from exported core" {\n${checks.map((n,i)=>{
    const [op,a,b]=children(n);
    if(op.text!=="=") return `assert ${code(n)}`;
    const value=`result${i}`, init=`let ${value} = ${code(a)}\nassert ${value}`;
    if(b.tag==="Vector") return `${init}.len() == ${b.children.length}`+
      children(b).map((x,j)=>` && ${value}[${j}] == ${code(x)}`).join("");
    if(b.text==="None") return `${init} is .None`;
    if(children(b)[0]?.text==="Some") return `${init} is .Some(v) && v == ${code(children(b)[1])}`;
    return `${init} == ${code(b)}`;
  }).join("\n")}\n}\n`;
}
try{
  const large=`${dir}/large.lisp`, payload="abc".repeat(100000);
  writeFileSync(large,`(export message) (define message [] "${payload}end-of-input")`);
  const largeDoc=core(large);
  const first=library(largeDoc);
  assert.ok(first.includes("end-of-input"));
  assert.equal(library(largeDoc),first);
  execFileSync(compiler,["new",cwd,"--name","compiled"]);
  for(const name of ["text","lending","days","money","json"]){
    const doc=core(`preludes/${name}.lisp`);
    const generated=library(doc);
    for(const fn of ["copy_cost","capture_cost","frame_cost"]){
      const body=generated.split(`priv fn ${fn}(`)[1].split("\n")[1];
      assert.equal(body.trim(),"if !budget.metered { return }");
    }
    writeFileSync(`${cwd}/${name}.blood`,generated);
  }
  const dict=core("preludes/dict.lisp");
  assert.throws(()=>library(dict),/dict\.lisp:6:1: missing type argument/);
  const types=JSON.parse(readFileSync("bench/dict-types.json"));
  writeFileSync(`${cwd}/dict.blood`,library(dict,types));
  const tagged=`${dir}/choices.lisp`;
  writeFileSync(tagged,`(export change Choice)
    (type Choice (Tagged Empty (Pair String Int)))
    (define change [x] (match x Empty (Pair "first" 1) (Pair label n) (Pair label (+ n 1))))`);
  writeFileSync(`${cwd}/choices.blood`,library(core(tagged)));
  const labels=`${dir}/labels.lisp`;
  writeFileSync(labels,`(export bump)
    (signature bump (-> {:requires Int :match String} {:requires Int :match String}))
    (define bump [row] {:requires (+ row.requires 1) :match row.match})`);
  const rows=library(core(labels),{},false,{jsonRows:true,direct:["bump"]});
  assert.match(rows,/let attempt = try typed\d+_\d+\(/);
  writeFileSync(`${cwd}/labels.blood`,rows);
  assert.throws(()=>library(core("examples/text.lisp")),/text\.lisp:\d+:\d+: unsupported Expression/);
  const bad=`${dir}/action.lisp`;
  writeFileSync(bad,"(export id) (type Tree (Tagged Tip (Node Tree))) (: id (-> Tree Tree)) (define id [x] x)");
  assert.throws(()=>library(core(bad)),/recursive boundary Tree needs vector indirection/);
  writeFileSync(bad,"(export later) (define later [n] (succeed (+ n 1)))");
  assert.throws(()=>library(core(bad)),/action\.lisp:1:\d+: unsupported Action/);
  writeFileSync(`${cwd}/main.blood`,readFileSync("bench/blood-library.blood.in"));
  writeFileSync(`${cwd}/text_tests.blood`,"namespace compiled\n"+textTests());
  writeFileSync(`${cwd}/oracle.blood`,await lendingOracle());
  writeFileSync(`${cwd}/parity.blood`,readFileSync("bench/blood-parity.blood.in"));
  for(const op of ["check","test"]) execFileSync(compiler,[op],{cwd,stdio:["ignore","inherit","inherit"]});
  if(process.argv.includes("--parity")){
    const exe=resolve(dir,"parity");
    execFileSync(compiler,["build","-o",exe],{cwd,stdio:["ignore","inherit","inherit"]});
    execFileSync("python3",["bench/money-days.py",exe],{stdio:["ignore","inherit","inherit"]});
  }
}finally{rmSync(dir,{recursive:true,force:true});}
