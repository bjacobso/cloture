# Do execution budgets stop at the same expression?

`node bench/step-sweep.mjs` found agreement at **182 program/limit pairs**
on the native CLI, Wasm and standalone Blood. All 172 failing allowances
gave the same line and byte column across targets. All ten first successes
returned the expected value. Comparing a vector with itself and comparing
it with a separately constructed equal vector both took 20 steps.

**Hypothesis and method.** Compiling a call or sharing an immutable value
should preserve logical charges. Starting at zero, increase `FORMA_STEPS`
by one until native execution succeeds. Replay every allowance through
the Wasm `steps` option and the compiled executable after removing its
source. Check the exact exhaustion diagnostic apart from the input path.
For the equality pair, both programs build both vectors; only the final
operand changes. Compare their complete traces too.

| Program | First success |
| --- | ---: |
| Skipped bounds error | 5 |
| Captured variable | 10 |
| Recursive sum | 39 |
| Vector fork | 21 |
| Record fork | 20 |
| Same vector / independent vectors | 20 / 20 |
| Map | 15 |
| Tagged match | 7 |
| Local provider | 15 |

**Limits.** The targets share a front end. Several steps can report the
same source span, so the trace cannot distinguish all internal operations.
The pair controls aliasing at source level; it does not measure allocation.
Application dispatch, declarations, callback and equality traversal, and
effect lowering have implementation-defined charges across releases.
The sweep makes no claim for compiler work, memory, requests or depth.

**Related work.** [Wasmtime fuel](https://docs.wasmtime.dev/api/wasmtime/struct.Config.html#method.consume_fuel)
meters Wasm operators. Forma meters source evaluation so that one test can
also cover execution outside Wasm.

```sh
node scripts/gate.mjs --full
node bench/step-sweep.mjs
```
