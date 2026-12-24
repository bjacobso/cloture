import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {model} from "./core-model.mjs";

const {cases}=JSON.parse(readFileSync("conformance/cases.json"));
const core=cases.filter(c=>/^(R1|B[12]|D[12]|N1|T[12])\./.test(c.id));
for (const {id,source,expect} of core) {
  if (expect.phase) assert.throws(()=>model(source),{message:expect.code},id);
  else assert.deepEqual(model(source),expect,id);
}
assert.throws(()=>model("(signature bad (-> a a)) (define bad [x] 1) 0"),/mismatch/);
assert.equal(model("(define f [n] (if (= n 0) 0 (f (- n 1)))) (f 10000)").value,"0");
console.log(`${core.length} core fixture values or error categories, rigid signature and deep recursion passed`);
