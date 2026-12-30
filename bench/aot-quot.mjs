import assert from "node:assert/strict";
import {spawnSync} from "../scripts/child.mjs";
import {writeFileSync} from "node:fs";
import {compiled} from "./standalone.mjs";

for (const [source, expected] of [
  ["(quot -7 3)", "-2"],
  ["[(quot 7 -3) (reduce quot 21 [2 3])]", "[-2 3]"],
  ["(quot 5 0)", "division by zero"],
  ["[(quot -9223372036854775808 -1)]", "integer overflow"]
]) {
  compiled(source, (exe,path) => {
    const invoke = (command,args) => {
      const {status,stdout,stderr} = spawnSync(command,args,{encoding:"utf8"});
      return {status,stdout,stderr};
    };
    const standalone = invoke(exe,[]);
    writeFileSync(path,source);
    const reference = invoke("./forma",["run",path]);
    assert.deepEqual(standalone,reference);
    if (reference.status === 0) assert.equal(reference.stdout.trim(),expected);
    else {
      assert.equal(reference.status,1);
      assert.ok(reference.stderr.trim().endsWith(": "+expected),reference.stderr);
    }
    console.log(source, expected);
  });
}
