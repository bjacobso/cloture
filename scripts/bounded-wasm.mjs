import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";

// Instrument after optimization and Asyncify. A failed memory.grow normally
// returns -1 to Blood's allocator, which can trap without identifying why.
// A host import can stop immediately and distinguish OOM from other traps.
export function boundMemory(input, output, {stateless = false} = {}) {
  let wat = execFileSync("wasm-dis", [input, "--all-features"], {
    encoding:"utf8", maxBuffer:64*1024*1024,
  });
  if (stateless) {
    // Fail at build time if the linker's minimum changes under the adapter.
    const memory = /^ \(memory \$0 18\)$/m;
    assert.ok(memory.test(wat),`unexpected linker minimum: ${wat.match(/^ \(memory .*$/m)?.[0]}`);
    wat = wat.replace(memory, "").replace(/^ \(global /m,
      ' (import "env" "memory" (memory $0 18))\n (global ');
  }
  // Only match instruction lines, never bytes inside a data segment.
  const grow = /^( *)\(memory\.grow\b/gm;
  assert.match(wat, grow);
  const instrumented = wat.replace(grow, "$1(call $formaGrow")
    .replace(/^ \(import /m, ' (import "env" "forma_grow_v1" (func $formaGrow (param i32) (result i32)))\n (import ');
  execFileSync("wasm-as", ["-", "--all-features", "-o", output], {input:instrumented});
}
