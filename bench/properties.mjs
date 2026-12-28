import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {test} from "../scripts/test.mjs";

const dir=mkdtempSync("build/property-"), file=`${dir}/fault.lisp`;
try {
  const source=readFileSync("examples/properties/data.lisp","utf8")
    .replace("(= (+ (get p :x) (get p :y)) 0)","(< (get p :x) 3)");
  function replay(seed) {
    writeFileSync(file,source.replace("seeded 73",`seeded ${seed}`));
    const rows=JSON.parse(execFileSync("./forma",["emit-json",file],{
      stdio:["ignore","pipe","pipe"],timeout:15000
    })).value;
    assert.equal(rows.filter(r=>!r.passed).length,1);
    assert.equal(rows[0].site,`${file}:9:3`);
    return rows[0].actual;
  }
  const witness=replay(73);
  assert.equal(witness,"seed 73, first index 73, minimum index 5 x=3,y=-3");
  assert.equal(replay(91),"seed 91, first index 91, minimum index 5 x=3,y=-3");
  assert.equal(replay(Number(witness.match(/^seed (\d+)/)[1])),witness);
  await assert.rejects(test([file]),e=>e.message.includes(`${file}:9:3: FAIL data / point`)&&e.message.includes(witness));
  console.log(`Three targets reproduced ${witness}`);
} finally { rmSync(dir,{recursive:true,force:true}); }
