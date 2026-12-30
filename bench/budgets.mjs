// Run after blood build and node scripts/build-wasm.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "../scripts/child.mjs";
import { load } from "./wasm.mjs";

const consoleProgram = readFileSync("examples/console.lisp", "utf8");
const MiB = 1024 * 1024;
const inferred = "(define id [x] x) [" + "(id 1) ".repeat(650) + "]";
const growth = '(define grow [n s] (if (= n 0) s (grow (- n 1) (str s s)))) (= (grow 19 "a") "a")';
const oversized = ";" + "x".repeat(1_100_000) + "\n42";
async function physicalLimits(file, bytes) {
  const module = await WebAssembly.compile(bytes);
  const standalone = readFileSync(`build/${file}.freestanding.wasm`);
  await assert.rejects(load(standalone), /Expected a bounded Forma module/);
  for (const physicalMemoryBytes of [0, MiB, 2*MiB+0.5, 2**32+1, NaN, "2"]) {
    await assert.rejects(load(module, "eval", {physicalMemoryBytes}), RangeError);
  }
  await assert.rejects(load(module, "eval", {physicalMemoryBytes:17*65536}), /18 Wasm pages/);
  await assert.rejects(load(module, "eval", {physicalMemoryBytes:18*65536}), /too small for output buffer/);
  assert.equal((await load(module)).physicalMemoryBytes, 128*MiB);
  for (const mode of file === "forma" ? ["eval"] : ["eval", "check", "run"]) {
    const small = await load(module, mode, {physicalMemoryBytes:2*MiB+65535});
    const peer = await load(module, mode, {physicalMemoryBytes:16*MiB});
    assert.equal(small.physicalMemoryBytes, 2*MiB);
    assert.throws(() => small("1", {physicalMemoryBytes:16*MiB}), /instance creation/);
    const ok = mode === "check" ? "Int" : "42";
    const source = mode === "check" ? inferred : growth;
    const expected = mode === "check" ? "id : (-> a a)\n(Vector Int)" : "false";
    if (mode === "eval") assert.equal(small(inferred).length, 1301);
    for (const input of [source, oversized, source]) {
      const before = peer.linearMemoryBytes;
      assert.throws(() => small(input), /^Error: Physical memory limit exhausted$/);
      assert.equal(peer.linearMemoryBytes, before);
      assert.ok(small.linearMemoryBytes > 0 && small.linearMemoryBytes <= small.physicalMemoryBytes);
      assert.equal(small("(+ 40 2)"), ok);
      assert.throws(() => small("1", {memoryBytes:0}), /memory budget exhausted/);
      assert.equal(peer(input), input === oversized ? ok : expected);
      assert.ok(peer.linearMemoryBytes > small.physicalMemoryBytes && peer.linearMemoryBytes <= peer.physicalMemoryBytes);
    }
    console.log(`${file}.wasm ${mode}: 2 MiB exhaustion, repeated recovery and 16 MiB peer passed`);
  }
}
for (const [file, modes] of [["forma", ["eval"]], ["forma-api", ["eval", "run"]]]) {
  const bytes = readFileSync(`build/${file}.wasm`);
  await physicalLimits(file, bytes);
  for (const mode of modes) {
    const run = await load(bytes, mode);
    const layers = 115;
    const pattern = "(Vector ".repeat(layers) + "a" + ")".repeat(layers);
    const value = "[".repeat(layers) + "42" + "]".repeat(layers);
    const deep = `(typeclass (C a) (signature c (-> a Int)))
      (instance (C ${pattern}) (define c [x] 42)) (c ${value})`;
    assert.equal(run(deep), "42");
    assert.throws(()=>run(deep,{depth:100}), /evaluation depth limit/);
    if (mode==="run") assert.throws(()=>run(deep,{solverSteps:100}), /solver step budget exhausted/);
    assert.equal(run(deep), "42");
    assert.throws(() => run("(+ 1 2)", {parseNodes:3}), /input:1:6: parser node budget exhausted/);
    assert.throws(() => run("[[1]]", {parseDepth:1}), /input:1:3: nesting limit/);
    assert.equal(run("(+ 1 2)", {parseNodes:4, parseDepth:1}), "3");
    assert.throws(() => run("1", {parseDepth:129}), RangeError);
    assert.throws(() => run("1", {parseNodes:-1}), RangeError);
    assert.throws(() => run("1", {checkSteps:2 ** 32}), RangeError);
    assert.throws(() => run("1", {lowerSteps:-1}), RangeError);
    assert.throws(() => run("1", {expandSteps:2 ** 32}), RangeError);
    assert.throws(() => run("1", {solverSteps:-1}), RangeError);
    assert.throws(() => run("1", {temporaryBytes:2 ** 32}), RangeError);
    const scratch = mode === "eval" ? 363 : 475;
    assert.throws(() => run("1", {temporaryBytes:0}), /temporary allocation budget exhausted during source staging/);
    assert.throws(() => run("1", {temporaryBytes:scratch - 1}), /temporary allocation budget exhausted during evaluation/);
    assert.equal(run("1", {temporaryBytes:scratch, memoryBytes:34}), "1");
    if (mode === "eval") assert.equal(run("1", {solverSteps:0}), "1");
    assert.throws(() => run("1", {lowerSteps:1}), /lowering step budget exhausted/);
    assert.throws(() => run("(macro (m x) `[~x ~x]) (m 1)", {expandSteps:5}), /macro expansion step budget exhausted/);
    assert.equal(run("42", {lowerSteps:2, expandSteps:1}), "42");
    if (mode === "eval") assert.equal(run("1", {checkSteps:0}), "1");
    assert.throws(() => run("1", {steps:0}), /input:1:1: execution step budget exhausted/);
    assert.throws(() => run("(+ 1 2)", {steps:2}), /input:1:6: execution step budget exhausted/);
    assert.equal(run("(+ 1 2)", {steps:3}), "3");
    assert.throws(() => run("(= [1 2] [1 2])", {steps:8}), /step budget exhausted/);
    assert.throws(() => run("(reverse [1 2 3])", {steps:8}), /step budget exhausted/);
    assert.throws(() => run("(+ 1 2)", {depth:0}), /evaluation depth limit/);
    assert.throws(() => run(consoleProgram, {requests:0}), /service request budget exhausted/);
    assert.equal(run(consoleProgram, {requests:1}), "nil");
    assert.throws(() => run("1", {signal: AbortSignal.abort()}), /execution cancelled/);
    assert.throws(() => run("1", {steps:-1}), RangeError);
    assert.throws(() => run("1", {requests:2 ** 32}), RangeError);
    assert.throws(() => run("1", {memoryBytes:33}), /memory budget exhausted/);
    assert.equal(run("1", {memoryBytes:34, outputBytes:1}), "1");
    assert.throws(() => run('"é\\n"', {outputBytes:5}), /output budget exhausted/);
    assert.equal(run('"é\\n"', {outputBytes:6}), '"é\\n"');
    assert.throws(() => run("1", {outputBytes:0}), /output budget exhausted/);
    assert.equal(run("(define x 1)", {outputBytes:0}), "");
    assert.throws(() => run("1", {memoryBytes:-1}), RangeError);
    assert.equal(run("42", {steps:1}), "42");
    console.log(`${file}.wasm ${mode}: bounded execution and recovery passed`);
  }
  if (file === "forma-api") {
    for (const mode of ["check", "run"]) {
      const run = await load(bytes, mode);
      assert.throws(() => run("1", {parseNodes:0}), /parser node budget exhausted/);
      assert.throws(() => run("1", {lowerSteps:0}), /lowering step budget exhausted/);
      assert.throws(() => run("1", {expandSteps:0}), /macro expansion step budget exhausted/);
      assert.throws(() => run("(define x 2) x", {checkSteps:7}), /input:1:14: checker step budget exhausted/);
      assert.throws(() => run("x"), /unbound symbol/);
      assert.throws(() => run("1", {checkSteps:3}), /checker step budget exhausted/);
      assert.throws(() => run("1", {solverSteps:3}), /input:1:1: solver step budget exhausted/);
      assert.throws(() => run("1", {temporaryBytes:442}), /temporary allocation budget exhausted during type resolution/);
      if (mode === "check") assert.equal(run("1", {temporaryBytes:443}), "Int");
      assert.equal(run("1", {solverSteps:4, checkSteps:4}), mode === "check" ? "Int" : "1");
      assert.equal(run("1", {checkSteps:4, parseNodes:1}), mode === "check" ? "Int" : "1");
      assert.equal(run("(define x 2) x").split("\n").at(-1), mode === "check" ? "Int" : "2");
      console.log(`Wasm ${mode}: parser and checker exhaustion and instance recovery passed`);
    }
  }
}

function cli(args, limits, status, input = "") {
  const result = spawnSync("./forma", args, {
    input, encoding:"utf8", timeout:5000,
    env:{...process.env, FORMA_STEPS:"1000000", FORMA_REQUESTS:"10000", FORMA_DEPTH:"128", ...limits},
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr);
  if (status) assert.equal(result.stdout, "");
  return result;
}
for (const mode of [[], ["run"], ["emit-json"]]) {
  assert.match(cli([...mode, "examples/console.lisp"], {FORMA_REQUESTS:"0"}, 1).stderr,
    /console.lisp:8:11: service request budget exhausted/);
}
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_STEPS:"3"}, 1).stderr, /step budget exhausted/);
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_DEPTH:"3"}, 1).stderr, /evaluation depth limit/);
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_DEPTH:"129"}, 2).stderr, /cannot exceed/);
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_STEPS:"-1"}, 2).stderr, /unsigned integer/);
assert.match(cli(["check", "examples/factorial.lisp"], {FORMA_STEPS:"0"}, 0).stdout, /factorial :/);
assert.match(cli(["project", "call", "examples/shop.json", "price", "6"], {FORMA_STEPS:"15"}, 1).stderr,
  /step budget exhausted/);
const repl = cli(["repl"], {FORMA_STEPS:"4"}, 0,
  "(define x 1)\n(define x (+ 1 (+ 2 3)))\nx\n:quit\n");
assert.match(repl.stderr, /repl-2:1:19: execution step budget exhausted/);
assert.equal(repl.stdout, "ok\n1\n");
console.log("CLI: checked, dynamic, project, export and REPL budget checks passed");
const json = ["project", "emit-json", "examples/shop.json"];
const call = ["project", "call", "examples/shop.json", "price", "6"];
assert.equal(cli(call, {FORMA_OUTPUT_BYTES:"2"}, 0).stdout, "22\n");
assert.match(cli(call, {FORMA_OUTPUT_BYTES:"1"}, 1).stderr, /output budget exhausted/);
const value = cli(json, {}, 0).stdout.trimEnd();
const size = Buffer.byteLength(value);
assert.match(cli(json, {FORMA_OUTPUT_BYTES:String(size - 1)}, 1).stderr, /output budget exhausted/);
assert.equal(cli(json, {FORMA_OUTPUT_BYTES:String(size)}, 0).stdout, value + "\n");
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_MEMORY_BYTES:"1"}, 1).stderr, /memory budget exhausted/);
for (const limits of [{FORMA_OUTPUT_BYTES:"2"}, {FORMA_MEMORY_BYTES:"100"}]) {
  const result = cli(["repl"], limits, 0, "(define x 1)\n(define x (+ 2 3))\nx\n:quit\n");
  assert.match(result.stderr, /budget exhausted/);
  assert.equal(result.stdout, "ok\n1\n");
}
console.log("CLI: exact JSON output, memory limits and REPL rollback passed");
for (const limits of [{FORMA_PARSE_NODES:"8"}, {FORMA_CHECK_STEPS:"8"}]) {
  const result = cli(["repl"], limits, 0, "(define x 1)\n(define x (+ 2 3))\nx\n:quit\n");
  assert.match(result.stderr, /repl-2:.*(parser node|checker step) budget exhausted/);
  assert.equal(result.stdout, "ok\n1\n");
}
assert.match(cli(["check", "examples/factorial.lisp"], {FORMA_CHECK_STEPS:"0"}, 1).stderr, /checker step budget exhausted/);
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_PARSE_DEPTH:"0"}, 1).stderr, /nesting limit/);
assert.match(cli(["run", "examples/factorial.lisp"], {FORMA_PARSE_DEPTH:"129"}, 2).stderr, /cannot exceed/);
assert.match(cli(["project", "check", "examples/shop.json"], {FORMA_PARSE_NODES:"4"}, 1).stderr, /shop.lisp:1:1: parser node/);
console.log("CLI: parser and checker limits, project sharing and REPL rollback passed");
for (const mode of [[], ["run"], ["check"], ["emit-json"], ["emit-blood"]]) {
  const args = [...mode, "examples/factorial.lisp"];
  assert.match(cli(args, {FORMA_LOWER_STEPS:"0"}, 1).stderr, /lowering step budget exhausted/);
  assert.match(cli(args, {FORMA_EXPAND_STEPS:"0"}, 1).stderr, /macro expansion step budget exhausted/);
}
const limited = cli(["repl"], {FORMA_LOWER_STEPS:"12"}, 0, "(define x 1)\n(define x (+ 2 3))\nx\n:quit\n");
assert.match(limited.stderr, /lowering step budget exhausted/);
assert.equal(limited.stdout, "ok\n1\n");
console.log("CLI: lowering and expansion budgets and REPL recovery passed");
assert.match(cli(["check", "examples/factorial.lisp"], {FORMA_SOLVER_STEPS:"0"}, 1).stderr, /solver step budget exhausted/);
assert.match(cli(["check", "examples/factorial.lisp"], {FORMA_SOLVER_STEPS:"-1"}, 2).stderr, /unsigned integer/);
const solver = cli(["repl"], {FORMA_SOLVER_STEPS:"10"}, 0, "(define x 1)\n(define x [1 2 3])\nx\n:quit\n");
assert.match(solver.stderr, /repl-2:.*solver step budget exhausted/);
assert.equal(solver.stdout, "ok\n1\n");
console.log("CLI: solver limits and failed replacement rollback passed");
for (const mode of [[], ["check"], ["run"], ["emit-json"], ["emit-blood"]]) {
  assert.match(cli([...mode, "examples/factorial.lisp"], {FORMA_TEMPORARY_BYTES:"0"}, 1).stderr,
    /temporary allocation budget exhausted/);
}
assert.match(cli(["check", "examples/factorial.lisp"], {FORMA_TEMPORARY_BYTES:"-1"}, 2).stderr, /unsigned integer/);
const temporary = cli(["repl"], {FORMA_TEMPORARY_BYTES:"3000"}, 0,
  "(define x 1)\n(define x [1 2 3 4 5 6 7 8 9 10])\nx\n:quit\n");
assert.match(temporary.stderr, /repl-2:.*temporary allocation budget exhausted/);
assert.equal(temporary.stdout, "ok\n1\n");
console.log("CLI and Wasm: temporary byte limits, exact boundaries and REPL recovery passed");
