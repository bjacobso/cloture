import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";
import {measure} from "./action-cost.mjs";

const library=readFileSync("preludes/openapi.lisp","utf8");
const session=await createSession(readFileSync("build/forma-session-v1.wasm"),{requests:0});
const dir=mkdtempSync("build/responses-");
try {
  session.load("empty.lisp","(define answer [] 42)");
  assert.equal(session.call("answer",[]),42);
  session.load("openapi.lisp",library);
  const group=xs=>session.call("group-errors",[xs]);
  assert.deepEqual(group([]),[]);
  const failures=[404,422,404,403,404].map((status,i)=>({status,name:`E${i}`,payload:`{"const":${i}}`}));
  const groups=group(failures);
  assert.deepEqual(groups.map(g=>[g.status,g.description]),[[404,"E0 or E2 or E4"],[422,"E1"],[403,"E3"]]);
  for(const g of groups) assert.deepEqual(g.schemas.map(s=>s.properties),
    failures.filter(f=>f.status===g.status).map(f=>({error:{const:f.name},payload:f.payload})));
  const source=library+`(get (nth (group-errors [${failures.map(f=>
    `{:status ${f.status} :name "${f.name}" :payload ${JSON.stringify(f.payload)}}`).join(" ")}]) 0) :description)`;
  const path=`${dir}/test.lisp`;
  writeFileSync(path,source);
  const expected='"E0 or E2 or E4"';
  assert.equal(execFileSync("./forma",["run",path],{encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:5000}).trim(),expected);
  measure("five failures",source,expected);
  console.log("OpenAPI: empty session, interleaved statuses and three ordered alternatives passed");
} finally {
  session.dispose();
  rmSync(dir,{recursive:true,force:true});
}
