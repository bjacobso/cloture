// Exercise the Python interpreter without a checkout, installed packages,
// fixture files or stable case names. Moving all input by one line must
// move every reported source position by exactly one line as well.
import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {copyFileSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const {version,cases}=JSON.parse(readFileSync(new URL("../conformance/cases.json",import.meta.url)));
const dir=mkdtempSync(join(tmpdir(),"forma-independent-"));
const shifted=([line,col])=>[line+1,col];
try {
  copyFileSync(new URL("../conformance/reference.py",import.meta.url),join(dir,"reference.py"));
  const batch=cases.toReversed().map(({source,trace},i)=>({
    id:`program-${i}`,source:`; relocated\n${source}`,trace
  }));
  const response=JSON.parse(execFileSync("python3",["-I","-S","reference.py"],{
    cwd:dir,input:JSON.stringify({version,cases:batch}),timeout:30000
  }));
  assert.equal(response.version,version);
  assert.equal(response.results.length,cases.length);
  const results=new Map(response.results.map(({id,actual})=>[id,actual]));
  for (const [i,{id}] of batch.entries()) {
    const {expect}=cases.at(-1-i);
    const moved={...expect};
    if (expect.at) moved.at=shifted(expect.at);
    if (expect.trace) moved.trace=expect.trace.map(f=>({...f,
      definition:shifted(f.definition),invocation:shifted(f.invocation),arguments:f.arguments.map(shifted)}));
    assert.deepEqual(results.get(id),moved,id);
  }
  console.log(`Isolated Python: ${cases.length}/${cases.length} passed with reversed order, new IDs and relocated sources`);
} finally { rmSync(dir,{recursive:true,force:true}); }
