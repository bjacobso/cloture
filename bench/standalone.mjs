import {execFileSync} from "../scripts/child.mjs";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";

const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith("FORMA_")));
// Compile each input in isolation. Run only the executable, without source
// files, so an unintended dependency on the generator checkout is visible.
export function compiled(source, observe = executable =>
  execFileSync(executable,{encoding:"utf8",timeout:10000,env}).trimEnd()) {
  const dir = mkdtempSync(join(tmpdir(),"forma-generated-"));
  const file = join(dir,"input.lisp"), exe = join(dir,"program");
  try {
    writeFileSync(file,source);
    execFileSync("scripts/build-native",[exe,file],{stdio:"pipe",timeout:120000,env});
    rmSync(file);
    return observe(exe,file);
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

if (import.meta.main) {
  const source = `(let [f count g first count (fn [v] 42) op +]
    [(f [7 8]) (g [7 8]) (count [7 8]) (op 1 2)
     (reduce + 0 [4 5]) (reduce - 9 [3])])`;
  assert.equal(compiled(source),"[2 7 42 3 9 6]");
  assert.equal(compiled(readFileSync("examples/aot-effects.lisp","utf8")),"42");
  assert.equal(compiled('(let [f text-chars] [(f "") (text-chars "é🙂")])'),'[[] ["é" "🙂"]]');
  assert.equal(compiled('(let [f text-concat] [(f []) (text-concat (conj ["a" ""] "é🙂"))])'),'["" "aé🙂"]');
  assert.equal(compiled('(map scalar-code (map scalar-text [0 65 55296 128578 1114111]))'),'[0 65 -1 128578 1114111]');
  const million=JSON.parse(readFileSync("conformance/cases.json")).cases.find(c=>c.id==="D2.sha-million");
  assert.equal(compiled(million.source),million.expect.value);
  assert.equal(compiled('(let [f crc32] [(f [0 128 255]) (crc32 [-1])])'),'[(Some 3921718996) (None)]');
  assert.equal(compiled('(let [f inflate-raw] [(f 3 [75 76 74 6 0]) (inflate-raw 0 [7])])'),
    '[(Some [97 98 99]) (None)]');
  assert.equal(compiled('(let [f sha256-bytes] [(f (conj [0 128] 255)) (sha256-bytes [-1])])'),
    '[(Some "5240672d7b51756b829ad0ef8d9468b7a078afa2f410484fd3892dab47becb72") (None)]');
  assert.equal(compiled('(map canonical-number? ["1e+21" "1e-7" "-0" "9007199254740993"])'),"[true true false false]");
  console.log("Primitive slots, shadowing, effect recovery and providers passed");
}
