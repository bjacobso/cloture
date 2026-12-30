import { strict as assert } from "node:assert";
import { execFileSync } from "../scripts/child.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { load } from "./wasm.mjs";

const cwd = resolve(process.argv[2] ?? "../forma-lang");
const bundle = resolve("build/effect-api.mjs");
execFileSync("node_modules/.bin/esbuild", [
  "--bundle", "--minify", "--platform=browser", "--format=esm",
  "--target=es2022", `--outfile=${bundle}`,
], {cwd, input: 'export { evaluate, typecheck } from "./packages/core/src/Engine.ts";'});
const {typecheck} = await import(bundle);
const wasm = readFileSync(process.env.FORMA_API_WASM ?? "build/forma-api.wasm");
for (const [name, data] of [["v2 wasm", wasm], ["v1 js", readFileSync(bundle)]]) {
  console.log(name, data.length, "raw", gzipSync(data, {level: 9}).length, "gzip bytes");
}
const check = await load(wasm, "check");
const run = await load(wasm, "run");
const evaluate = await load(wasm, "eval");
assert.equal(evaluate("(if false absent 42)"), "42");
assert.throws(() => run("(if false absent 42)"), /unbound symbol/);
assert.throws(() => check("(fn [x] (x x))"), /infinite type/);
assert.equal(run(readFileSync("examples/orders.lisp", "utf8")), "[45 0]");
const cases = [
  ["arithmetic", "(+ 1 2)", "Int"],
  ["closure", "(let [square (fn [x] (* x x))] (+ (square 3) (square 4)))", "Int"],
  ["record", '(get {:name "Ada"} :name)', "String"],
  ["match", "(type (Maybe a) (Tagged (Some a) None)) (match (Some 1) (Some x) x None 0)", "Int"],
];
for (const [label, source, expected] of cases) {
  const samples = {wasm: [], js: []};
  for (let batch = 0; batch < 12; batch++) {
    for (const engine of ["wasm", "js"]) {
      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        const result = engine === "wasm" ? check(source).split("\n").at(-1) : (await typecheck({source})).display;
        assert.equal(result, expected);
      }
      if (batch >= 3) samples[engine].push((performance.now() - start) * 10);
    }
  }
  const median = xs => xs.sort((a,b) => a-b)[4].toFixed(2);
  console.log(label, "µs/check", {wasm: median(samples.wasm), js: median(samples.js)});
}
