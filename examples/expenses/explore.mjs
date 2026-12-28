import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {reviewFiles} from "../../experiments/web/review-files.mjs";
import {createSession} from "../../wasm/session.mjs";

const read=path=>readFileSync(path,"utf8");
const entry="examples/expenses/explore.lisp";
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try {
  session.project({format:"forma-source/v1",entry:`/${entry}`,preludes:[],
    files:[entry,...reviewFiles,"preludes/sequence.lisp","preludes/explore.lisp"]
      .map(path=>({path:`/${path}`,source:read(path)}))});
  const finite=session.call("bounded");
  assert.deepEqual(finite,JSON.parse(execFileSync("./forma",["emit-json",entry],
    {encoding:"utf8",timeout:10000,stdio:["ignore","pipe","inherit"]})).value);
  assert.equal(finite.checked,20);
  assert.deepEqual(finite.cases.map(p=>[p.input.cents,p.input.receipt]),
    [[1501,"no"],[1501,"yes"],[2000,"yes"],[5000,"yes"]]);
  const sample=session.call("sample",[read("examples/expenses/sample.txt")]);
  assert.equal(sample.checked,32);
  assert.equal(sample.bounds.excluded,8);
  const expected=[1,6,7,11,13,14,17,20,23,29].map(i=>sample.bounds.records[i-1])
    .sort((a,b)=>a.cents-b.cents);
  assert.deepEqual(sample.cases.map(p=>p.input),expected);
  const empty=session.call("sample",["person;category;amount;date;receipt\n"]);
  assert.equal(empty.checked,0);
  for(const report of [finite,sample,empty]) {
    assert.equal(report.changed,report.cases.length);
    assert.deepEqual(report.minimal,report.cases.slice(0,1));
    for(const pair of report.cases) assert.deepEqual([pair.before,pair.after],["approved","rejected"]);
    console.log(JSON.stringify(report));
  }
} finally { session.dispose(); }
