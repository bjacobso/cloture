import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const {version,cases}=JSON.parse(readFileSync("conformance/cases.json"));
assert.equal(version,"forma/2.0");
assert.equal(createHash("sha256").update(JSON.stringify(cases)).digest("hex"),
  "324e95c721c1b26bed204d12a6e43bee432418be2662b2579911dbcddd4ae1cb",
  "Review changes to the frozen 2.0 corpus before publishing another edition");
for(const [cmd,...args] of [
  [process.execPath,"conformance/blood.mjs","native"],
  [process.execPath,"conformance/blood.mjs","wasm"],
  ["python3","-I","-S","conformance/reference.py"]
]) {
  for(const identifier of ["forma/2-draft.1","forma/3.0"]) {
    const input=JSON.stringify({version:identifier,cases:[{id:"test",source:"(+ 20 22)"}]});
    const p=spawnSync(cmd,args,{input,timeout:10000,encoding:"utf8"});
    if(p.error) throw p.error;
    if(identifier==="forma/3.0") {
      assert.equal(p.status,1);
      assert.match(p.stderr,/unsupported/i);
      assert.equal(p.stdout,"");
    } else {
      assert.equal(p.status,0,p.stderr);
      const batch=JSON.parse(p.stdout);
      assert.equal(batch.version,identifier);
      assert.deepEqual(batch.results,[{id:"test",actual:{type:"Int",value:"42"}}]);
    }
  }
}
console.log("Frozen 2.0 corpus, draft compatibility and unknown edition rejection passed");
