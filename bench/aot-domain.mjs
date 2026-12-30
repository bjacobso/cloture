// Compile the actual module graphs, then launch the executables outside the
// checkout. The interpreter supplies the expected bytes and budget cutoffs.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "../scripts/child.mjs";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const dir=mkdtempSync(join(tmpdir(),"forma-domain-"));
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("FORMA_")));
function run(command,args,limits={},cwd) {
  const p=spawnSync(command,args,{cwd,env:{...env,...limits},encoding:"utf8",timeout:10000});
  if (p.error) throw p.error;
  assert.equal(p.signal,null);
  return {status:p.status,stdout:p.stdout,stderr:p.stderr};
}

function compare(name,source,expected) {
  const file=source===null?`examples/${name}.lisp`:join(dir,`${name}.lisp`);
  if (source!==null) writeFileSync(file,source);
  const binary=join(dir,name);
  execFileSync("scripts/build-native",[binary,file],{env});
  const interpreted=limits=>run("./forma",["run",file],limits);
  const compiled=limits=>run(binary,[],limits,dir);
  const reference=interpreted({});
  assert.deepEqual(compiled({}),reference,name);
  if (expected instanceof RegExp) {
    assert.equal(reference.status,1);
    assert.match(reference.stderr,expected);
    console.log(`${name}: matched earlier expression failure`);
    return;
  }
  assert.equal(reference.status,0,reference.stderr);
  if (expected!==undefined) assert.equal(reference.stdout,expected+"\n");
  if (name==="lending") {
    assert.equal(reference.stdout.match(/:passed true/g)?.length,3);
    assert.match(reference.stdout,/:failed 0\}\}\n$/);
  }
  const limits={};
  for (const key of ["FORMA_STEPS","FORMA_MEMORY_BYTES","FORMA_TEMPORARY_BYTES","FORMA_OUTPUT_BYTES"]) {
    let low=0,high=1;
    while (interpreted({[key]:String(high)}).status!==0) {
      high*=2;
      assert.ok(high<=2**30,`${name}: no passing ${key}`);
    }
    while (low<high) {
      const mid=Math.floor((low+high)/2);
      if (interpreted({[key]:String(mid)}).status===0) high=mid;
      else low=mid+1;
    }
    limits[key]=String(low);
    const short={[key]:String(low-1)};
    const rejected=interpreted(short);
    assert.equal(rejected.status,1);
    assert.deepEqual(compiled(short),rejected,`${name}: ${key} one short`);
  }
  assert.deepEqual(interpreted(limits),reference);
  assert.deepEqual(compiled(limits),reference,`${name}: exact limits`);
  console.log(`${name}: matched ${Buffer.byteLength(reference.stdout)} stdout bytes and four budget boundaries`);
}

try {
  compare("lending",null);
  compare("forks",`(let [xs (reduce conj [] [1 2 3]) base {:values xs}
    left (assoc base :values (conj xs 4)) right (assoc base :values (conj xs 5))]
    [base.values left.values right.values])`,"[[1 2 3] [1 2 3 4] [1 2 3 5]]");
  const range=Array.from({length:72},(_,i)=>i).join(" ");
  compare("version-paths",`(let [xs (reduce conj [99] [${range}])
    r (reduce (fn [acc i] (assoc acc :x i)) {:x 0 :xs xs} xs)
    fork (assoc r :x 12) read (fn [] (nth r.xs 49))]
    [(first xs) (read) (nth xs 72) r.x fork.x (count (concat xs (reverse xs)))])`,
    "[99 48 71 71 12 146]");
  compare("version-equality",`(let [xs (conj [1] 2) r (assoc {:x xs} :y true)]
    [(= r {:x [1 2] :y true}) (= [1 2] xs) (= xs (reverse xs))])`,"[true true false]");
  compare("thresholds",null,"[17 18]");
  compare("indexed",null,"42");
  compare("length-index",null,"42");
  compare("existential",null,"[43 2]");
  compare("multi-instance",null,'["yes:42" "ok:7"]');
  compare("generic-pair",null,'["box:box:yes:42" "yes:7"]');
  compare("nested-instance",null,"[42 7 0]");
  compare("syntax-functions",null,"[86400000 172800000 259200000]");
  compare("syntax-rules",null,"[true false]");
  const schedule=execFileSync("./forma",["emit-blood","examples/syntax-functions.lisp"],{encoding:"utf8",env});
  assert.match(schedule,/\bnum\(259200000\)/);
  assert.doesNotMatch(schedule,/days-ms|deadlines/);
  compare("generic-instance",null,'"box:box:int:42"');
  compare("computed",null,'{:label "2 days" :delay-ms 172800000}');
  const emitted=execFileSync("./forma",["emit-blood","examples/computed.lisp"],{encoding:"utf8",env});
  assert.match(emitted,/\bnum\(172800000\)/);
  assert.doesNotMatch(emitted,/\bnum\(86400000\)/);
  compare("str-direct",`(str "π:" (str 42 true))`,'"π:42true"');
  compare("str-callback",`(reduce str "" ["a" "b" "c"])`,'"abc"');
  compare("str-record",String.raw`(str "value=" {:text ["π\n" "\""] :n 2})`,
    JSON.stringify(String.raw`value={:text ["π\n" "\""] :n 2}`));
  compare("str-symbol",`(form (label name) :types {:name Symbol} :ir String (str "key:" name))
    (label Example) Example`,'"key:Example"');
  compare("str-discard",`(str "long intermediate " "value") 1`,"1");
  compare("earlier-error",`(nth [] 0) (str "never" "reached")`,/index out of bounds/);
  compare("nested-trace","(macro (pick x) `(nth ~x 2))\n(macro (wrap x) `(pick ~x))\n(wrap [1])",
    /index out of bounds\n  expanded .*"wrap".*\n  expanded .*"pick"/);
} finally { rmSync(dir,{recursive:true,force:true}); }
