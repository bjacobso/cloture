// Run from the Cloture root. Only the benchmark needs a Forma v1 checkout.
import { execFileSync } from "../scripts/child.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { strict as assert } from "node:assert";
import { load } from "./wasm.mjs";

const cases = [
  ["arithmetic", "(+ 1 2)", "3"],
  ["closure", "(let [square (fn [x] (* x x))] (+ (square 3) (square 4)))", "25"],
  ["record", "(get (assoc {:name 1 :n 2} :n 42) :n)", "42"],
  ["sumSquares", `(reduce + 0 (map (fn [x] (* x x)) [${Array.from({length: 100}, (_, i) => i + 1).join(" ")}]))`, "338350"],
  ["fib10", "(define fib [n] (if (< n 2) n (+ (fib (- n 1)) (fib (- n 2))))) (fib 10)", "55"],
];
const wasm = process.env.FORMA_WASM ?? "build/forma.wasm";
const js = "build/effect.mjs";
async function engine(name) {
  if (name === "wasm") return load(readFileSync(wasm));
  const { evaluate } = await import("../build/effect.mjs");
  return async source => {
    const result = await evaluate({ source });
    if (result.diagnostics.length) throw new Error(JSON.stringify(result.diagnostics));
    return result.printed;
  };
}

if (process.argv[2] === "--baseline") {
  const runs = await Promise.all([process.argv[3],wasm].map(path=>load(readFileSync(path))));
  const median = xs=>xs.toSorted((a,b)=>a-b)[Math.floor(xs.length/2)];
  // Let both modules reach optimized Wasm before timing the shortest case.
  // A cold pair can penalize the second module even when roles are reversed.
  for (let i=0;i<200;i++) for (const [,source,expected] of cases)
    for (const run of runs) assert.equal(run(source),expected);
  for (const [label,source,expected] of cases) {
    const samples=[[],[]];
    for (let round=0;round<24;round++) {
      for (const index of round%2 ? [1,0] : [0,1]) {
        const start=performance.now();
        for (let i=0;i<100;i++) assert.equal(runs[index](source),expected);
        if (round>=6) samples[index].push((performance.now()-start)*10);
      }
    }
    const [before,after]=samples.map(median);
    console.log(label,before.toFixed(2),after.toFixed(2),"µs",`${(after/before).toFixed(3)}x`);
    if (after>before*1.10) process.exitCode=1;
  }
} else if (process.argv[2] === "--vector-library") {
  const run = await engine("wasm");
  const [,source,expected] = cases.find(([label]) => label === "sumSquares");
  const programs = [source,readFileSync("bench/vector-library.lisp","utf8")+"\n"+source];
  const samples = [[],[]];
  for (let round=0; round<12; round++) {
    for (const i of round%2 ? [1,0] : [0,1]) {
      const start = performance.now();
      for (let j=0; j<100; j++) assert.equal(await run(programs[i]),expected);
      if (round>=3) samples[i].push((performance.now()-start)*10);
    }
  }
  const [primitive,library] = samples.map(s => s.sort((a,b) => a-b)[4]);
  console.log("sumSquares µs/call",{primitive,library,ratio:library/primitive});
} else if (process.argv[2] === "--memory") {
  const run=await engine(process.argv[3]);
  for (let i=0;i<100;i++) for (const [,source,expected] of cases)
    assert.equal(await run(source),expected);
  global.gc();
  console.log(JSON.stringify({rss:process.memoryUsage().rss,peakKiB:process.resourceUsage().maxRSS}));
} else if (process.argv[2] === "--once") {
  const run = await engine(process.argv[3]);
  console.log(await run(readFileSync("build/closure.lisp", "utf8")));
} else {
  const cwd = resolve(process.argv[2] ?? "../forma-lang");
  execFileSync("node_modules/.bin/esbuild", [
    "--bundle", "--minify", "--platform=browser", "--format=esm", "--target=es2022",
    `--outfile=${resolve(js)}`,
  ], { cwd, input: 'export { evaluate } from "./packages/core/src/Engine.ts";' });
  console.log("v1 revision", execFileSync("git", ["rev-parse", "--short", "HEAD"], {cwd, encoding:"utf8"}).trim());
  for (const path of [wasm, "bench/wasm.mjs", js, "forma"]) {
    const bytes = readFileSync(path);
    console.log(path, { raw: bytes.length, gzip: gzipSync(bytes, {level:9}).length,
      brotli: brotliCompressSync(bytes).length });
  }
  const median = xs => xs.toSorted((a,b) => a-b)[Math.floor(xs.length/2)];
  const file = fileURLToPath(import.meta.url);
  writeFileSync("build/closure.lisp", cases[1][1]);
  const cold = { native: [], wasm: [], effect: [] };
  for (let i = 0; i < 11; i++) {
    for (const name of Object.keys(cold)) {
      const [cmd, ...args] = name === "native" ? ["./forma", "build/closure.lisp"]
        : [process.execPath, file, "--once", name];
      const start = performance.now();
      const result = execFileSync(cmd, args, {encoding:"utf8"});
      cold[name].push(performance.now() - start);
      assert.equal(result.trim(), "25");
    }
  }
  for (const [name, times] of Object.entries(cold)) console.log("fresh process ms", name, median(times).toFixed(2));
  for (const name of ["wasm","effect"]) {
    const samples=Array.from({length:5},()=>JSON.parse(execFileSync(process.execPath,
      ["--expose-gc",file,"--memory",name],{encoding:"utf8"})));
    console.log(name,"Node process median RSS bytes after GC",median(samples.map(s=>s.rss)),
      "peak KiB",median(samples.map(s=>s.peakKiB)));
  }
  const engines = { wasm: await engine("wasm"), effect: await engine("effect") };
  assert.throws(() => engines.wasm("(get {} :x)"), /missing field/);
  for (const [label, source, expected] of cases) {
    const results = { wasm: [], effect: [] };
    for (let i = 0; i < 12; i++) {
      for (const [name, run] of Object.entries(engines)) {
        const start = performance.now();
        for (let j = 0; j < 100; j++) assert.equal(await run(source), expected);
        if (i >= 3) results[name].push((performance.now() - start) * 10);
      }
    }
    const w = median(results.wasm), t = median(results.effect);
    console.log(label, "µs/call", { wasm: w.toFixed(2), effect: t.toFixed(2), ratio: (t/w).toFixed(2) });
  }
}
