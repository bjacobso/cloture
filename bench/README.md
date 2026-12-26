# Generated agreement checks

## Comparing the two compilers

After `node scripts/gate.mjs` and `npm ci --prefix backends/effect
--ignore-scripts`, run `node bench/targets.mjs`. This checks all successful
portable fixtures and one seed-1 draw per EV-4 and EV-6 rule in each suite.
It deletes each temporary source after getting the interpreter value and
the checked export. Blood exposes a no-argument `observe` function for
these closed programs; a separate host calls the compiled modules in
batches. Generated TypeScript must pass strict checking and the escape
scan before import. Both backends also receive a private copy of the
arithmetic case with one generated operand changed. The comparator must
catch both differences.

The report counts the first located unsupported construct per target
and lists the affected cases. Compiler crashes, TypeScript errors and
value disagreements fail the run. A program supported by only one
backend still runs against the interpreter. Library checks are counted
separately: the Effect runner compares lending with the Wasm session
and checks text, days and money against fixed examples. The
[Blood host](../backends/blood/README.md) also exercises dictionaries
and JSON. `--programs-only` omits the native rebuild and
Blood library suite, which `gate.mjs --full` already runs separately.

## JSON agreement

Run `node bench/json.mjs` with the same prerequisites. The seed-1
corpus includes 16-level arrays and objects, control escapes, surrogate pairs,
combining sequences, keys whose UTF-16 and scalar order differ, and
number tokens outside the safe integer range. `JSON.rawJSON` preserves
those tokens in the independent expected strings. Object keys in this
corpus are non-index strings; the oracle sorts their UTF-8 bytes.

Each distinct ordinary and compact canonical string is parsed and
printed three ways by the Wasm interpreter and both generated libraries.
The harness compares UTF-8 bytes and checks malformed input locations
and error messages. Indented output is compared as output only: parsing
the 16-level pretty-printed array exhausted the default interpreter
memory budget in a separate probe.

## Unicode 16 default lowercase

Import `unicode-lower` from `preludes/unicode.lisp` for locale-independent
lowercasing with final sigma and dotted I. This does no normalization or
case folding. `node bench/unicode.mjs` checks the tables and compares
three targets with Node 24.13.0 (Unicode 16.0). To reproduce the committed
data, run `node scripts/unicode-tables.mjs --write` with that version.
The compiler and runtime use the checked-in Forma tables directly.

## Compiled decision costs

Run `node bench/expense-targets.mjs` first, then `node bench/expense-speed.mjs`.
The [seed-1 generator](../examples/expenses/batch.mjs) supplies 10,000
single-line submissions and matching CSV text. Each submission includes
its own prior monthly balance. The benchmark checks the first 30 imports
and times only decisions. It checks each decision, including totals and
ordered reasons, against a Wasm interpreter session. Session timings
include calls through the host boundary. Blood timings include any
initialization the selected wrapper requires. Node conversion to `bigint` and external
JSON decoding, encoding and process startup are outside the timed loops.
`node bench/profile-library.mjs` uses macOS `sample` on a separate
100,000-line run of the generated host and saves the profile under
`build/library-loop/`. Sampling includes host I/O.

## Interpreter agreement

Run `node scripts/gate.mjs --full` to build both session adapters and
exercise the short checks, then:

```sh
node bench/fuzz.mjs --seed 1 --count 10000
node bench/fuzz.mjs --seed 1 --count 100 --plant
```

The generator cycles through R1, B1, B2, N1, D1, D2 and T1–4. Each template
uses a closed Int expression with at most `--size` recursive production
steps (default 8, maximum 32) plus literals and the outer template. It
avoids overflow and uses explicit optional constructors. Native session
inspection and probing, Wasm check/run, Python and unchecked Wasm must
agree on the printed Int, including its checked type where available.
The digest covers the ordered UTF-8 sources separated by zero bytes.

`--plant` changes addition in a private copy of the Python evaluator.
The shrinker tries closed children, zero and smaller subtrees, keeping
the same disagreeing targets. It reports a local minimum. The test counts
parenthesized forms, including nested calls. A real disagreement exits
nonzero and prints the reduced source and observations for review.

### Feature suites

`node bench/fuzz.mjs --feature tagged --seed 1 --count 10000` alternates
ordinary tagged choices (T4) with indexed constructors (T7). The latter
checks a single polymorphic reader at both Bool and Int and exercises
a match with an impossible arm omitted. These templates have fixed
declarations and generated payloads. Use `--count 100 --plant` with
the same feature to exercise shrinking. The default EV-4 sequence stays
independent of feature selection.

`--feature classes` rotates through nominal dispatch on two constructors
of a tagged family (T5), a method alias with nested prerequisites (T6)
and two opposite instance orders called through a generalized helper
(T9). The T6 payload is wrapped between one and `min(size,4)` times.

`--feature templates` exercises L2 declaration groups and rest slots.
The first macro generates two definitions with a dependency between
them. The second splices zero to four trailing arguments into a vector.
Both receive generated expressions in their fixed slots.

`--feature actions` alternates a service request handled by `provide`
with an `effect` that awaits a typed failure and catches it locally.
The service handler and recovery arm use generated integer inputs.
Neither program needs host services.

### Standalone executables

`node bench/fuzz.mjs --standalone --seed 1 --count 51` cycles three times
through the 17 distinct rules in the base and feature suites. Without
`--count`, standalone mode visits each selected rule once. `--feature`
restricts the selection. Each case gets a private Blood build, then the
input file is removed and the program's printed value is compared with
the native session result. Compilation and execution failures abort the
run. Run this separately from other Blood builds.

Standalone runs use the same templates as the interpreter, including
integer division in N1 and a skipped zero divisor in B2. Run `node
bench/aot-quot.mjs` for direct and first-class calls and error sites.
A1, T8, T10–11,
L1 and L3–7 have no separate generator templates. Coverage of a template
does not imply support for the whole rule.

## Comparing core changes

Before changing the interpreter, save `build/forma.wasm` from a passing
gate as `build/before-core3.wasm`. Rebuild with the same compiler and run
`node bench/compare.mjs --baseline build/before-core3.wasm`. This mode
loads two Wasm engines side by side, exercises every program 200 times
on each engine to warm the JIT, and alternates which goes first.
Each workload uses six warm-up rounds and eighteen measured rounds of
100 evaluations per engine. The columns show median microseconds per
evaluation and the new-to-old ratio. A slowdown above 10% fails the run.
Use an idle machine; the smallest programs take only a few microseconds.

## Replaying first contact

`node bench/first-contact.mjs` uses Git history at `121f243` and the
frozen Node 24 implementation in `conformance/cleanroom.mjs`. It checks
the adapter digest and the historical 171/192 result, listing every
disagreement. This experiment stays separate from the current qualification
gate. See [the ambiguity log](../findings/0009-ambiguities.md) and
[the original measurement](../findings/0009-first-contact.md).

## Checked failures

`node bench/soundness.mjs --seed 1 --count 10000` generates three inputs
per sample: an EV-4 program, a mutation of an Int operand present in its
source, and a checked program with an intentional runtime error. It compares
native, Wasm and reference Python outcomes. Mutants may be rejected or
run safely. Only overflow, division by zero and vector bounds are admitted
as runtime errors. The native adapter distinguishes inspection from
execution failures, and transport failures abort the batch. A disagreement
prints the seed, sample number, source and observations.

# Interpreter baseline · 2026-12-22

Can we keep interactive evaluation fast as we port the checker? This measures **source to printed value**, using fresh bindings on every call. Neither path requests static type checking. V1 is Forma's TypeScript `Engine.evaluate` using Effect, not code generated for an Effect application. V2 is the Blood interpreter compiled to WebAssembly, not Lisp compiled to WebAssembly.

## Reproduce

Use Blood 0.0.19, `wasm-ld` 21 on PATH (or set `BLOOD_WASM_LD`), Node 24 and a separate [Forma v1 checkout](https://github.com/bjacobso/forma/tree/2bcc5dbedfaa103e0e296d66a0f8fab737bf0da2) with its frozen pnpm dependencies installed. From the Cloture root:

```sh
mkdir -p build
blood build
node scripts/build-wasm.mjs
node bench/compare.mjs ../forma-lang
node bench/check.mjs ../forma-lang
node bench/expansion.mjs ../forma-lang
node bench/direct.mjs
node bench/sharing.mjs --wasm
node bench/session-sharing.mjs
```

Only this comparison needs v1. The script bundles its `evaluate` export with esbuild 0.28.1 (browser ESM, minified, ES2022, Effect 4.1.1 included). The Wasm module takes UTF-8 source and writes UTF-8 output into a caller-provided buffer. The benchmark adapter keeps one 64 KiB output buffer per instance and defaults to a [128 MiB linear memory ceiling](../EMBEDDING.md#stateless-wasm-memory-limits). Build with Binaryen including `wasm-dis` and `wasm-as`. Use the bounded targets for comparisons. `node bench/budgets.mjs` tests recovery and isolation across both targets.

`sharing.mjs` checks the final value and independent forks of persistent vector and record updates. Pass a saved pre-sharing CLI path to compare native runs. `--wasm` also reports warm timings and initial, warmed and final linear memory sizes for a fresh instance per workload. Native timings include process startup, while Wasm timings exclude compilation and instantiation. Treat linear memory as whole-instance capacity; it includes parsing and allocator overhead.

See the [December 23 measurements](../MIGRATION.md#implementation-log) for the post-refactor comparison. `compare.mjs` reports whole-process RSS after 500 evaluations in each of five fresh Node processes per engine. `expansion.mjs` times public expansion APIs including result construction. `session-sharing.mjs` measures retained vector versions across loads and checks that the original and two forks remain distinct.

## Direct-style effects · 2026-12-22

Node 24.13.0, v1 revision `2bcc5dbe`, default limits. Warm median microseconds per call with fresh bindings, three warm-up batches and nine measured batches of 100. Both harnesses check the results. The evaluator and checker use different source examples for records.

| Operation | V2 Blood/Wasm | V1 TS/Effect |
| --- | ---: | ---: |
| Arithmetic | 2.90 | 38.72 |
| Closure | 10.94 | 63.42 |
| Record | 6.34 | 47.17 |
| Sum squares | 101.16 | 220.95 |
| Fibonacci, n = 10 | 151.72 | 111.01 |
| Check arithmetic | 5.60 | 78.95 |
| Check closure | 18.34 | 209.30 |
| Check record | 8.51 | 66.43 |
| Check match | 23.74 | 181.77 |

The runtime is 216,453 gzip bytes and the checker plus runtime is 309,940. Including the separately compressed 2,012-byte JS adapter brings the totals to 218,465 and 311,952 bytes, respectively, 12.0% and 34.6% below v1's 248,366 and 476,847 bytes. Persistent sessions use a separate 372,395-byte Wasm module before the session adapter. Fresh-process medians for the closure example were 2.57 ms native CLI, 33.18 ms Node + Wasm and 57.43 ms Node + TS/Effect.

`node bench/direct.mjs` compares [the same Forma program](../examples/direct-effects.lisp) written with `effect` and `await` or `do!`. Each run produces `[42 40 -1]` using local handlers. Dynamic evaluation took 80.24 vs 63.54 µs; checked execution took 310.25 vs 248.57 µs. Direct style cost 26% and 25% more respectively on this example. Both timings include parsing, lowering and printing. The direct version delays even the first pure computation and introduces additional lexical continuations. These measurements do not isolate the cost of invoking a previously loaded function.

## With execution and byte budgets · 2026-12-22

Reran `compare.mjs` and `check.mjs` with [default limits](../EMBEDDING.md#execution-limits). Warm medians in µs per call, in the same order as the original examples below:

| Operation | V2 Wasm | V1 TS/Effect |
| --- | ---: | ---: |
| Arithmetic | 2.80 | 35.43 |
| Closure | 9.84 | 61.53 |
| Record | 5.37 | 44.79 |
| Sum squares | 90.86 | 226.79 |
| Fibonacci | 138.26 | 104.51 |
| Check arithmetic | 4.08 | 82.10 |
| Check closure | 14.52 | 223.91 |
| Check record | 6.74 | 68.90 |
| Check match | 19.68 | 170.62 |

Gzip bytes: 188,034 runtime and 246,848 combined, plus 948 for the JS adapter. V1 measured 248,366 and 476,847 respectively. Fresh process medians: 2.47 ms native, 32.81 ms Node + Wasm, 57.54 ms Node + TS/Effect. The original baseline below predates budgeting.

## Observed on Apple M2 Max, Node 24.13.0

Warm medians in microseconds per call, including parsing, evaluation, printing, the JS boundary and result checks. Each engine is loaded once. Discard three warm-up batches, then take the median of nine batches of 100 calls. Every result must match the expected value.

| Program | V2 Wasm | V1 TS/Effect | Faster in this run |
| --- | ---: | ---: | --- |
| `(+ 1 2)` | 2.06 | 37.71 | Wasm 18.35× |
| Local square function, two calls | 5.87 | 57.76 | Wasm 9.84× |
| Update and read one field | 3.26 | 45.25 | Wasm 13.89× |
| Sum squares of 1–100 with `map` and `reduce` | 86.20 | 228.11 | Wasm 2.65× |
| Recursive Fibonacci, n = 10 | 206.92 | 104.22 | TS 1.99× |

Fresh-process median over 11 launches of the square example: **2.44 ms** native CLI, **29.18 ms** Node + Wasm, **57.51 ms** Node + TS/Effect. Includes process creation, file input and output. The Node paths include the benchmark harness. These are local launch times, not browser load times.

| Artifact | Bytes | gzip -9 | Brotli |
| --- | ---: | ---: | ---: |
| V2 Wasm | 133,339 | 48,505 | 39,369 |
| V2 JS adapter | 984 | 455 | 398 |
| V1 JS bundle | 948,373 | 248,366 | 211,101 |
| V2 native macOS arm64 CLI | 251,618 | 116,261 | 90,955 |

The Wasm module plus adapter takes about 20% of the gzipped JS bytes. The engines differ in feature coverage, built-ins and diagnostics. V1 also counts evaluation steps. This is a baseline for tracking changes, not a prediction at feature parity. Profile recursive calls and allocation before choosing a new runtime representation. Repeat after introducing checked execution and measure check-only work separately.

## Follow-up · `99db7d5` · customer scenario

Same machine, v1 revision and workload. This still measures dynamic evaluation only. The native CLI now includes the checker and source emitter, but the Wasm entry invokes the dynamic path.

| Program | V2 Wasm µs | V1 TS/Effect µs |
| --- | ---: | ---: |
| Arithmetic | 2.69 | 37.41 |
| Closure | 8.31 | 63.68 |
| Record | 4.62 | 47.79 |
| Sum squares | 99.18 | 223.02 |
| Fibonacci | 227.31 | 108.10 |

Wasm: 324,296 bytes raw, 113,813 gzip, 84,927 Brotli. With the adapter, gzip totals 114,268 bytes (46% of the v1 JS bundle). Native CLI: 649,010 bytes raw. Fresh process medians: native 2.36 ms, Node + Wasm 29.76 ms, Node + TS/Effect 56.74 ms. A standalone factorial application built separately was 169,045 bytes. These single-machine measurements are observations, not regression thresholds.

## Checker + evaluator · 2026-12-22

```sh
node scripts/build-wasm.mjs
node bench/check.mjs ../forma-lang
```

The combined module has three modes: `eval` (dynamic), `check` (signatures) and `run` (checked evaluation). Each invocation uses fresh state. The combined v1 bundle exports both `Engine.evaluate` and `Engine.typecheck`. On the same machine the Wasm module measured 473,561 bytes raw / 162,675 gzip, excluding the small adapter. The JS bundle measured 1,734,098 raw / 476,847 gzip.

| Warm check only, µs | V2 Wasm | V1 TS/Effect |
| --- | ---: | ---: |
| Arithmetic | 5.75 | 91.36 |
| Closure | 14.60 | 230.17 |
| Field access | 6.34 | 69.92 |
| Generic tagged match | 19.00 | 188.69 |

Each row uses 3 warm-up and 9 measured batches of 100 fresh checks. Both return the same final display type for these inputs. V1 includes richer diagnostics and more type-system features. This sample says little about larger applications or incremental edits.

## Split Wasm builds

2026-12-22, same machine and pinned v1 revision. Install Binaryen (`wasm-metadce` and `wasm-opt`, tested with version 129) alongside Blood and wasm-ld. The raw Blood link now retains both `@export` roots whichever entry is selected. `node scripts/build-wasm.mjs` builds once, removes unused exports and their dependencies, runs `wasm-opt -Oz`, verifies export lists and exercises each bundle. Run `node bench/parity.mjs ../forma-lang --wasm` to compare full checker output to native on all 93 standalone fixtures.

| Delivery target | V2 gzip, including 574-byte JS adapter | V1 gzip | Reduction |
| --- | ---: | ---: | ---: |
| Dynamic evaluator | 175,964 | 248,366 | 29% |
| Evaluator + checker | 230,473 | 476,847 | 52% |

| Program | Wasm eval µs | Effect eval µs | Wasm check µs | Effect check µs |
| --- | ---: | ---: | ---: | ---: |
| Arithmetic | 2.90 | 38.44 | 4.06 | 81.57 |
| Closure | 10.22 | 65.57 | 14.74 | 210.42 |
| Record (update + read for eval, read for check) | 5.46 | 45.63 | 6.83 | 66.77 |
| Sum squares | 91.43 | 218.96 | | |
| Fibonacci | 149.09 | 100.94 | | |
| Generic tagged match | | | 19.49 | 169.66 |

Fresh process medians: native 2.47 ms, Node + Wasm 33.06 ms, Node + JS 57.80 ms. The dynamic interpreter now avoids temporary argument vectors for direct scalar operations and borrows named closures when filling fixed-arity frames. V1 remains faster on recursive Fibonacci. Compare alternate builds with `FORMA_WASM` and `FORMA_API_WASM` respectively. Measure again as the language grows; neither feature coverage nor resource accounting is equal yet.
