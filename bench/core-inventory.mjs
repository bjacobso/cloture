import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = path => readFileSync(path,"utf8");
const doc = read("CORE.md");
const core = read("core.blood");
const section = (text, start, end) => {
  const body = text.split(start)[1];
  assert.ok(body && (!end || body.includes(end)),start);
  return end ? body.split(end)[0] : body;
};
const names = text => [...text.matchAll(/`([^`]+)`/g)].map(m => m[1]);
const rows = text => [...text.matchAll(/^\| ([^|]+?) \|/gm)].map(m => m[1]);
const variants = section(core,"enum Core {","}").replace(/\([^)]*\)/g,"")
  .split(",").map(s => s.trim()).filter(Boolean);
const table = section(doc,"| Core variant","| Classification");
assert.deepEqual(rows(table).slice(1),variants);
const recognized = section(core,"pub fn core_expr","// A plan");
for (const tag of variants) assert.ok(recognized.includes(`.${tag}`),tag);
for (const text of [recognized,section(read("effects.blood"),"fn action_form","}"),
  section(read("syntax_tree.blood"),"fn tree_op","}")]) {
  for (const [,op] of text.matchAll(/(?:op|s|key) == "([^"]+)"/g))
    assert.ok(names(table).includes(op),op);
}
const arity = section(read("eval.blood"),"fn primitive_arity","pub fn number");
const primitives = [...arity.matchAll(/s == "([^"]+)"/g)].map(m => m[1]);
assert.deepEqual(rows(section(doc,"| Primitive operation")).flatMap(names).sort(),primitives.sort());
const forms = variants.filter(v => v !== "Invalid").length;
assert.ok(read("GOAL.md").includes(`| ${forms} | ${primitives.length} |`));
console.log(`${forms} expression variants, ${primitives.length} primitives`);
