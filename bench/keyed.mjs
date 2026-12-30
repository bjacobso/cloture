import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "../scripts/child.mjs";
import {load} from "./wasm.mjs";

const library = ["dict","set","sequence"].map(name =>
  readFileSync(`preludes/${name}.lisp`, "utf8").replace(/^\(export .+$/m, "")).join("\n");
const run = await load(readFileSync("build/forma-api.wasm"), "run", {physicalMemoryBytes:512<<20});
const dir = mkdtempSync(join(tmpdir(),"forma-keyed-"));
const path = join(dir,"test.lisp");
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("FORMA_")));
const ceiling = 1_000_000;
const limits = {parseNodes:150000,checkSteps:5000000,lowerSteps:5000000,
  expandSteps:5000000,solverSteps:5000000,memoryBytes:256<<20,temporaryBytes:256<<20};
const nativeLimits = Object.fromEntries(Object.entries(limits).map(([k,v]) =>
  ["FORMA_"+k.replace(/[A-Z]/g, c => "_"+c).toUpperCase(),String(v)]));
function compare(name, body, expected, measure=false) {
  const source = `${library}\n${body}`;
  writeFileSync(path, source);
  function native(steps) {
    const p = spawnSync("./forma", ["run",path], {encoding:"utf8",timeout:30000,
      env:{...env,...nativeLimits,FORMA_STEPS:String(steps)}});
    if (p.error) throw p.error;
    assert.equal(p.signal,null);
    if (p.status) throw new Error(p.stderr.trim());
    return p.stdout.trim();
  }
  function attempt(f,steps) {
    try { assert.equal(f(steps),expected,name); return "ok"; }
    catch (err) {
      const match = err.message.match(/(execution step|temporary allocation|memory) budget exhausted/);
      if (!match) throw err;
      return match[1];
    }
  }
  const wasm = steps => run(source,{...limits,steps});
  const t = performance.now(), result = attempt(native,ceiling), u = performance.now();
  assert.equal(attempt(wasm,ceiling),result,name);
  const end = performance.now();
  if (!measure) return assert.equal(result,"ok",name);
  let budget = `${result} limit`;
  if (result === "ok") {
    let lo = -1, hi = ceiling;
    while (hi-lo > 1) {
      const mid = Math.floor((hi+lo)/2);
      if (attempt(wasm,mid) === "ok") hi = mid;
      else lo = mid;
    }
    assert.equal(attempt(native,hi),"ok");
    assert.equal(attempt(native,hi-1),"execution step");
    budget = hi;
  }
  console.log(`${name}\t${(u-t).toFixed(2)}\t${(end-u).toFixed(2)}\t${budget}`);
}

try {
  compare("dictionary",`(let [d (dict-put [] (str "a" "b") 2)
      e (dict-put (dict-put d "b" 3) "ab" 5)
      m (dict-merge-with - e (dict-put (dict-put [] "ab" 2) "c" 4))]
    [(= (dict-keys m) ["ab" "b" "c"]) (= (dict-get m "ab" 0) 3)
     (= (dict-get d "ab" 0) 2) (= (dict-get (dict-remove m "ab") "ab" -1) -1)
     (dict-has? m "c") (= (dict-remove d "missing") d)])`, "[true true true true true true]");
  compare("set",`(set-union [1 2] [2 3 3 1 4])`,"[1 2 3 4]");
  compare("stable",`(sort-by (fn [n] (quot n 10)) [21 10 23 11 0])`,"[0 10 11 21 23]");
  compare("empty",`(sort-by (fn [n] n) [])`,"[]");
  console.log("operation n\tnative ms\tWasm ms\tlogical steps or first exhausted limit");
  for (const n of [10,1000,100000]) {
    // Capture only the offset, never the growing vector, in the map callback.
    const start = `(define offset [n] (fn [x] (+ x n)))
      (define range-down [n]
        (if (= n 1) [1]
          (let [half (quot n 2) tail (range-down half)
                both (concat (map (offset half) tail) tail)]
            (if (= n (* half 2)) both (concat [n] both)))))
      (define xs (range-down ${n}))\n`;
    compare(`input ${n}`,start+"(count xs)",String(n),n<100000);
    compare(`dict ${n}`,start+`(let [d (dict-merge-with + [] (map (fn [x] {:key x :value x}) xs))]
      (+ (dict-get d 1 0) (count (dict-keys (dict-remove (dict-put d 1 0) 1)))))`,String(n),true);
    compare(`set ${n}`,start+"(let [s (set-union [] xs)] (if (set-has? s 1) (count s) 0))",String(n),true);
    compare(`sort ${n}`,start+"(first (sort-by (fn [x] x) xs))","1",true);
    const keys = start+`(define key [x] (quot (- x 1) ${n/10}))\n`;
    for (const [label,fn,value] of [["groups","group-by","(conj (dict-get d k []) x)"],
        ["counts","frequencies-by","(+ 1 (dict-get d k 0))"]]) {
      compare(`${label} ${n}`,keys+`(count (${fn} key xs))`,"10",true);
      compare(`${label}-dict ${n}`,keys+`(count (reduce (fn [d x]
        (let [k (key x)] (dict-put d k ${value}))) [] xs))`,"10",true);
    }
  }
} finally { rmSync(dir,{recursive:true,force:true}); }
