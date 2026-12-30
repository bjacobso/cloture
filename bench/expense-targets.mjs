import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {mkdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {library} from "../backends/blood/library.mjs";
import {moduleText} from "../backends/effect/generate.ts";
import {check} from "../backends/effect/verify.mjs";

const compiler=process.env.BLOOD??"blood", blood=compiler.includes("/")?resolve(compiler):compiler;
const base=resolve("backends/effect"), pkg=resolve(base,"build/expense-engine");
const host=resolve("build/expense-host");
const read=path=>readFileSync(path,"utf8");
const write=(file,data)=>writeFileSync(file,typeof data==="string"?data:JSON.stringify(data,null,2)+"\n");
const forma=(op,name)=>JSON.parse(execFileSync("./forma",[op,`examples/expenses/${name}.lisp`],{
  encoding:"utf8",maxBuffer:16<<20,env:{...process.env,FORMA_OUTPUT_BYTES:"16777216"}
}));
const doc=forma("emit-core","engine");
const data=name=>forma("emit-json",name).value;
const cases=data("journeys"), reference=data("run");
assert.equal(cases.length,20);
assert.equal(reference.failed,0);
const changed=structuredClone(cases);
changed[0].expected.decision="rejected";
const failure=structuredClone(reference);
failure.failed=1;
failure.results[0].expected=changed[0].expected;
failure.results[0].passed=false;

// Import through package exports from a separate consumer. The emitted JS
// and declarations require only Effect; the harness owns JSON conversion.
mkdirSync(pkg,{recursive:true});
write(`${pkg}/package.json`,{name:"expense-engine",version:"0.0.0",private:true,type:"module",
  exports:{".":{types:"./index.d.ts",import:"./index.js"}},files:["index.js","index.d.ts"],
  dependencies:{effect:JSON.parse(read(`${base}/package.json`)).dependencies.effect}});
write(`${pkg}/index.ts`,await moduleText(doc,true));
check([`${pkg}/index.ts`]);
const tsc=(...args)=>execFileSync(`${base}/node_modules/.bin/tsc`,[
  "--strict","--exactOptionalPropertyTypes","--skipLibCheck","--target","ES2023",
  "--module","NodeNext","--noEmitOnError",...args],{cwd:pkg,stdio:["ignore","inherit","inherit"]});
tsc("--declaration","index.ts");
// Keep the source available for inspection without shadowing index.d.ts.
renameSync(`${pkg}/index.ts`,`${pkg}/generated.ts`);
assert.doesNotMatch(read(`${pkg}/index.d.ts`),/\b(?:any|unknown)\b|@ts-/);
write(`${pkg}/consumer.ts`,read("examples/expenses/consumer.ts"));
tsc("consumer.ts");
const consumer=await import(pathToFileURL(`${pkg}/consumer.js`));
const engine=await import(pathToFileURL(`${pkg}/index.js`));
const typed=v=>JSON.parse(JSON.stringify(v),(_,x)=>typeof x==="number"?BigInt(x):x);
assert.deepEqual(engine.configuration(),typed(data("show-policy")));
assert.deepEqual(consumer.checkJourneys(typed(cases)),typed(reference));
assert.deepEqual(consumer.checkJourneys(typed(changed)),typed(failure));
for(const [i,c] of cases.entries())
  assert.deepEqual(consumer.submit(typed(c.input)),typed(reference.results[i].actual),c.name);
assert.equal(consumer.review(typed(cases[0].input.lines[0]),100n).decision,"approved");

// Use a generic single-argument JSON host with the generated input type.
mkdirSync(host,{recursive:true});
const source=library(doc,{},false,{jsonRows:true,direct:["assess","evaluate"]});
const [,row]=source.match(/pub fn report\(a0: Vec<(Row\d+)>\)/)??[];
assert.ok(row,"report must accept a vector of closed records");
write(`${host}/engine.blood`,source);
write(`${host}/main.blood`,read("bench/json-call.blood.in")
  .replace("INPUT_TYPE",`Vec<engine.${row}>`).replace("FUNCTION","engine.report"));
write(`${host}/package.blood`,'Package {\n    name: "compiled"\n    version: "0.1.0"\n    entry: "compiled.main"\n}\n');
const exe=resolve(host,"observe");
execFileSync(blood,["build","-o",exe],{cwd:host,stdio:["ignore","inherit","inherit"]});
const run=input=>JSON.parse(execFileSync(exe,{input:JSON.stringify(input),encoding:"utf8"}));
assert.deepEqual(run(cases),reference);
assert.deepEqual(run(changed),failure);
console.log("20 expense journeys and one planted failure matched on interpreter, Blood and typed Node package");
