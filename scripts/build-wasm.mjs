// Blood 0.0.19 retains all @export roots regardless of selected entry.
// Keep only the exports used by the adapter for each delivery target.
import { execFileSync } from "./child.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { load } from "../bench/wasm.mjs";
import { boundMemory } from "./bounded-wasm.mjs";

mkdirSync("build", {recursive: true});
const raw = "build/forma-all.wasm";
execFileSync(process.env.BLOOD ?? "blood", [
  "build", "forma.wasm_api", "--target", "wasm32", "--emit", "cdylib", "-o", raw,
], {stdio: ["ignore","inherit","inherit"]});
const exportsOf = bytes => WebAssembly.Module.exports(new WebAssembly.Module(bytes)).map(x => x.name);
const original = readFileSync(raw);
const names = exportsOf(original);
const {instance: {exports: probe}} = await WebAssembly.instantiate(original);
probe.__wasm_call_ctors?.();
const buffer = probe.blood_alloc(1024, 16);
assert.ok(buffer);
const length = probe.forma_test_rollback(buffer, 1024);
const result = new TextDecoder().decode(new Uint8Array(probe.memory.buffer, buffer, Math.abs(length)));
assert.equal(length, 2, result);
assert.equal(result, "42");
probe.blood_free(buffer, 1024);
console.log("Wasm: persistent script rollback and retry passed");
for (const [target, entry] of [["forma", "forma_eval"], ["forma-api", "forma_api"]]) {
  const keep = ["memory", "__wasm_call_ctors", "blood_alloc", "blood_free", entry,
    `${entry}_limited`, `${entry}_budget`, `${entry}_limits`, `${entry}_work`, `${entry}_temporary`];
  if (entry === "forma_api") keep.push("forma_api_solver");
  const graph = `build/${target}.graph.json`;
  writeFileSync(graph, JSON.stringify(names.map(name =>
    ({name, export: name, ...(keep.includes(name) ? {root: true} : {})}))));
  const output = `build/${target}.wasm`;
  const trimmed = `build/${target}.trimmed.wasm`;
  execFileSync("wasm-metadce", [raw, "--all-features", "-f", graph, "-o", trimmed]);
  const standalone = `build/${target}.freestanding.wasm`;
  execFileSync("wasm-opt", [trimmed, "--all-features", "-Oz", "-o", standalone]);
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(readFileSync(standalone))), []);
  boundMemory(standalone, output, {stateless:true});
  const bytes = readFileSync(output);
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(bytes))
    .map(x => `${x.module}.${x.name}:${x.kind}`).sort(), ["env.forma_grow_v1:function", "env.memory:memory"]);
  assert.deepEqual(exportsOf(bytes).sort(), [...keep,"forma_stack_fault"].sort());
  const evaluate = await load(bytes);
  assert.equal(evaluate("(if false absent 42)"), "42");
  if (entry === "forma_eval") {
    await assert.rejects(load(bytes, "check"), /Missing Forma Wasm operation/);
  } else {
    const run = await load(bytes, "run");
    assert.throws(() => run("(if false absent 42)"), /unbound symbol/);
    const check = await load(bytes, "check");
    assert.equal(check("(+ 1 2)"), "Int");
    // Flat surface syntax lowers to nested continuations. Never accept a
    // raw trap or a damaged allocator on the next call.
    const pairs = Array.from({length:40},(_,i)=>`x${i} (succeed 1)`).join(" ");
    for (const [invoke,expected] of [[check,"Int"],[run,"42"]]) {
      try { assert.equal(invoke(`(run-effect (do! [${pairs}] (succeed 42)))`),expected); }
      catch (error) { assert.equal(error.message,"Physical Wasm stack limit exhausted"); }
      assert.equal(invoke("(+ 40 2)"),expected);
    }
  }
  console.log(output, bytes.length, "raw", gzipSync(bytes, {level:9}).length, "gzip bytes");
}
await import("./build-session.mjs");
