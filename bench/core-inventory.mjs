import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = path => readFileSync(path,"utf8");
const doc = read("CORE.md");
const core = read("core.blood");
const decimal=read("canonical_number.blood").split("pub fn canonical_number")[1].trim();
const emitted=read("emit_records.blood").split("priv fn canonical_number")[1].split("priv fn digest")[0]
  .replace(/^    /gm,"").replaceAll("$$","$").trim();
assert.equal(emitted,decimal,"standalone binary64 conversion drift");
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
const recognized = section(core,"pub fn core_expr","\n}");
for (const tag of variants) assert.ok(recognized.includes(`.${tag}`),tag);
for (const text of [recognized,section(read("effects.blood"),"fn action_op","pub fn action_form"),
  section(read("syntax_tree.blood"),"fn tree_op","pub fn infer_tree")]) {
  for (const [,op] of text.matchAll(/(?:op|s|key) == "([^"]+)"/g))
    assert.ok(names(table).includes(op),op);
}
const arity = section(core,"pub fn direct_operator","pub fn scalar");
const primitives = [...arity.matchAll(/key == "([^"]+)" \{ return \.(\w+)/g)]
  .filter(m=>!["Present","Absent"].includes(m[2])).map(m=>m[1]);
assert.deepEqual(rows(section(doc,"| Primitive operation")).flatMap(names).sort(),primitives.sort());
// Printed primitive names are still used for diagnostics and equality.
// Dispatch in these consumers must use the lowered operation instead.
for (const [file,start,end] of [
  ["functions.blood","pub fn apply",null],
  ["eval.blood","priv fn calculate","namespace forma\n"],
  ["infer.blood","priv fn primitive_type","priv fn infer_lambda"],
  ["emit.blood","priv fn emit_operation","unsupported call for Blood target"]
]) {
  const body=section(read(file),start,end);
  for (const [,name] of body.matchAll(/(?:==|!=)\s*"([^"]+)"/g))
    assert.ok(!primitives.includes(name),`${file}: dispatch on ${name}`);
}
const forms = variants.filter(v => v !== "Invalid").length;
// Quoted syntax is data; tests and the expansion pass use written names.
// Executing or inferring an action/tree operation must use its tag.
for (const [file,start,end] of [
  ["actions.blood","priv fn eval_action","priv fn scoped_reply"],
  ["effects.blood","priv fn infer_action",null],
  ["syntax_tree.blood","pub fn infer_tree","test \"syntax selection"],
  ["emit_effects.blood","priv fn emit_action",null]
]) {
  const body=section(read(file),start,end);
  assert.doesNotMatch(body,/(?:\bop|\.kind)\s*[!=]=\s*"|nodes\[xs\[0\]\]\.text/,file);
}
assert.ok(read("GOAL.md").includes(`| ${forms} | ${primitives.length} |`));
console.log(`${forms} expression variants, ${primitives.length} primitives`);
