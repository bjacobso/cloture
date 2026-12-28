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
    // The pinned linker places the descending stack below static data.
    // A wrapped subtraction must stop before the new frame is accessed.
    const stack = /^ \(global (\$\S+) \(mut i32\) \(i32.const 1048576\)\)$/m.exec(wat);
    assert.ok(stack, "unexpected stateless Wasm stack layout");
    const setStack = `(global.set ${stack[1]}\n`;
    assert.ok(wat.includes(setStack));
    wat = wat.replaceAll(setStack, "(call $checkedStack\n");
    assert.ok(!wat.includes(`(global.set ${stack[1]}`), "unrecognized stack assignment");
    wat = wat.replace(/\)\s*$/, () => ` (global $stackFault (export "forma_stack_fault") (mut i32) (i32.const 0))
 (func $checkedStack (param $sp i32)
  (if (i32.gt_u (local.get $sp) (i32.const 1048576))
   (then (global.set $stackFault (i32.const 1)) (unreachable)))
  (global.set ${stack[1]} (local.get $sp))
 )
)`);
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
