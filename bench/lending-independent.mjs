import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const run=(cmd,args,input="")=>execFileSync(cmd,args,{input,timeout:15000,encoding:"utf8"});
const {samples,journeys}=JSON.parse(run("python3",["-I","-S","bench/lending-reference.py"]));
assert.equal(samples.length,42);
assert.equal(journeys.report.failed,0);
const entry="examples/lending.lisp";
assert.deepEqual(JSON.parse(run("./forma",["emit-json",entry])),{format:"forma-data/v1",value:journeys});
const files=[entry,"preludes/lending.lisp","preludes/journeys.lisp","preludes/test.lisp"]
  .map(path=>({path:`/${path}`,source:readFileSync(path,"utf8")}));
const bundle={format:"forma-source/v1",entry:`/${entry}`,preludes:[],files};
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  assert.equal(session.project(bundle),run("./forma",["run",entry]).trim());
  const inputs=samples.map(({account:{borrowed,today,overdue}})=>
    `{:borrowed ${borrowed} :today ${today} :overdue ${overdue}}`);
  files[0].source+=`
    (define decisions [a] [(decide-loan Books a) (decide-loan Equipment a)
                           (decide-loan (assoc Books :limit 4) a)])
    (map decisions [${inputs.join(" ")}])`;
  const native=JSON.parse(run("./forma",["project","emit-json","-"],JSON.stringify(bundle)));
  assert.deepEqual(native.value,samples.map(x=>x.decisions));
  session.project(bundle);
  for(const {account,decisions} of samples)
    assert.deepEqual(session.call("decisions",[account]),decisions,JSON.stringify(account));
  assert.equal(samples.filter(({decisions:[a,,b]})=>a.reason!==b.reason).length,3);
  const mutated=structuredClone(bundle);
  mutated.files[0].source=mutated.files[0].source.replace("Equipment 1 3","Equipment 1 4");
  const wrong=JSON.parse(run("./forma",["project","emit-json","-"],JSON.stringify(mutated)));
  assert.equal(wrong.value.filter((row,i)=>row[1].due!==samples[i].decisions[1].due).length,3);
  console.log("Independent Python, native and Wasm: 126 decisions and three journeys matched; equipment term fault caught");
} finally { session.dispose(); }
