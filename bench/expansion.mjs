// Compare the public expansion endpoints, including their different outputs:
// v1 builds a located AST, v2 serializes expansion frames.
import assert from "node:assert/strict";
import {execFileSync} from "../scripts/child.mjs";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {load} from "./wasm.mjs";

const cwd=resolve(process.argv[2]??"../forma-lang");
const bundle=resolve("build/expand-v1.mjs");
execFileSync("node_modules/.bin/esbuild",["--bundle","--minify","--platform=browser",
  "--format=esm","--target=es2022",`--outfile=${bundle}`],{cwd,
  input:'export { expand } from "./packages/core/src/Engine.ts";'});
const {expand}=await import(bundle);
const trace=await load(readFileSync("build/forma-api.wasm"),"trace");
for (const size of [1,32]) {
  const source="(macro (inc x) `(+ ~x 1))\n["+Array(size).fill("(inc 41)").join(" ")+"]";
  const request={source};
  const v1=expand(request);
  assert.deepEqual(v1.diagnostics,[]);
  assert.ok(v1.ast.length);
  assert.equal(JSON.parse(trace(source)).length,size);
  for (const [label,call] of [["v1 AST",()=>expand(request)],["v2 trace",()=>trace(source)]]) {
    const samples=[];
    for(let i=0;i<12;i++) {
      const start=performance.now();
      for(let j=0;j<50;j++) call();
      if(i>=3) samples.push((performance.now()-start)*20);
    }
    console.log(`${label}, ${size} calls: ${samples.sort((a,b)=>a-b)[4].toFixed(2)} µs/program`);
  }
}
