import {execFileSync} from "node:child_process";
import {readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {createSession} from "../wasm/session.mjs";
import {buildEngine} from "./session-engine.mjs";
import {boundMemory} from "./bounded-wasm.mjs";

const raw = resolve("build/session-all.wasm");
// Blood 0.0.19's default optimizer can introduce an unresolved __udivti3
// in path normalization. Optimize for size and keep the host ABI closed.
buildEngine("wasm", ["--target", "wasm32", "--opt", "s", "--emit", "cdylib", "-o", raw]);
const keep = ["memory", "__wasm_call_ctors", "blood_alloc", "blood_free", "forma_session_v1"];
const moduleOf = path => new WebAssembly.Module(readFileSync(path));
const graph = WebAssembly.Module.exports(moduleOf(raw)).map(({name}) =>
  ({name, export:name, ...(keep.includes(name) ? {root:true} : {})}));
writeFileSync("build/session.graph.json", JSON.stringify(graph));
execFileSync("wasm-metadce", [raw, "--all-features", "-f", "build/session.graph.json",
  "-o", "build/session.trimmed.wasm"]);
const asyncified = "build/session.async.wasm";
const target = "build/forma-session-v1.wasm";
// Optimize after Asyncify: inlining first can leave SIMD locals live
// across suspension points on LLVM 21, which Asyncify cannot spill.
execFileSync("wasm-opt", ["build/session.trimmed.wasm", "--all-features", "--disable-tail-call",
  "--asyncify", "--pass-arg=asyncify-imports@env.forma_exchange_v1", "-Oz", "-o", asyncified]);
boundMemory(asyncified, target);
assert.deepEqual(WebAssembly.Module.imports(moduleOf(target)).map(x => `${x.module}.${x.name}:${x.kind}`).sort(),
  ["env.forma_exchange_v1:function", "env.forma_grow_v1:function", "env.memory:memory"]);
const bytes = readFileSync(target);
const session = await createSession(bytes);
try {
  session.load("lib", "(define inc [x] (+ x 1))");
  assert.equal(session.call("inc", [41]), 42);
} finally { session.dispose(); }
console.log(target, bytes.length, "raw", gzipSync(bytes, {level:9}).length, "gzip bytes");
