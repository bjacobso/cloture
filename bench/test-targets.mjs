import assert from "node:assert/strict";
import {test} from "../scripts/test.mjs";

const file="examples/tests/smoke.lisp";
await assert.rejects(test([file],source=>{
  const mutant=source.replace("int((1n) + (2n))","int((1n) - (2n))");
  assert.notEqual(mutant,source);
  return mutant;
}),/Effect disagreement at examples\/tests\/smoke.lisp:3:15 arithmetic \/ sum \(passed\): interpreter true, Effect false/);
console.log("Caught generated Effect subtraction at arithmetic / sum");
