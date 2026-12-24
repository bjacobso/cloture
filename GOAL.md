# Cloture · Goals and Forma parity tracker

**Goal:** Explore Forma from first principles in Blood. Cloture is the project; Forma is the language and CLI. Test each design choice by building something in Forma, comparing implementations and recording what the experiment shows.

**Language goal:** A team can define a domain language in Forma, compose it with other domain languages, export portable IR, and implement its pure decision engine and tests in Forma. The same source and inputs must mean the same thing across implementations.

**Current priority:** Make Forma practical for daily, interactive application development. The five [live development milestones](#next-goal--live-forma-development) have reproducible checks. See the scorecard for remaining limitations. Keep the language, libraries and development environment under the Forma name.

## Next goal · Live Forma development

**Prompt for an open or reopened milestone:**

> Read `GOAL.md` and the latest evidence in `MIGRATION.md`. Implement the first unchecked milestone under “Live Forma development”, then continue in order. Start by running the existing examples and tests. Deliver working code, regression tests and reproduction commands for each milestone. Update the scorecard and dated evidence, commit and push verified changes to the personal repository. Continue through routine implementation decisions. If blocked, record the specific blocker and proceed with independent work. Preserve the original Forma checkout.

**Outcome:** A developer can open a multi-file Forma application, change a shared function while it runs, see which callers changed, compare outcomes, undo a bad revision and resume work in a fresh process. The same application runs on desktop and in a browser. Use the task list for fast feedback and the lending rules for an independent check that the tools work outside UI code.

**Verified scope.** The [CLI REPL](repl.blood) and [single-file sessions](EMBEDDING.md#editing-a-single-file) reuse unsigned functions. The [browser workspace](experiments/web/README.md) checks its full project on edits and keeps up to 30 source revisions. It supports separate draft and workspace saves, DOM controls and a Blood UI canvas preview. The original Forma checkout remains independent.

### Milestones in order

- [x] **1. Incremental definition replacement.** Track resolved dependencies and revision identities in Blood. Begin with pure top-level functions in one file. Stage the changed definition and its transitive callers, treating mutually recursive groups together. Publish only after checking and evaluation succeed. Fall back to a full rebuild when reuse is uncertain, including changes to macros, signatures, instances or imports. Report what was reused, rechecked or rebuilt and why.

  **First acceptance test:** Define `fee(n) = n + 1`, `total(n) = 2 * fee(n)` and an unrelated function. Replace `fee` with `n + 2`. `:compare (total 5)` must show `12` then `14`. Assert the unrelated function was reused using counters, not elapsed time. Replace `fee` with a Boolean result and verify rejection leaves `total(5) = 14`, the model and history intact. Undo the successful change and recover `12`. Compare each revision against a clean rebuild on native and Wasm. Include shadowed names, recursive groups and a forced fallback.

- [x] **2. Projects and reusable libraries.** Open the same multi-file project from the CLI and browser using an explicit source map. Load `preludes/sequence.lisp` through normal module exports without rewriting its source in JavaScript. Check private names, cycles, missing dependencies and edits to imported definitions. Add library functions when a real example needs them; cover empty inputs, boundaries and budget exhaustion.
- [x] **3. Portable workspaces.** Specify a versioned snapshot of source, dependency identities, selected revision and data-only model. Save a filtered, toggled task list, close the process and restore it in a fresh native or Wasm session. Check the next event against uninterrupted execution. Reject incompatible or corrupt snapshots atomically. Require fresh host grants; exclude credentials, handles and live resources.
- [x] **4. Shared native and browser UI.** Run the same Forma view and update code through Blood UI on desktop and `ui.web` in the browser. Render the browser scene on canvas and retain accessible keyboard and text input. Verify search, selection, counts, reload and error recovery across hosts. Keep the DOM preview available for comparison until the canvas path passes.
- [x] **5. Explore behavior.** Compare two revisions of the lending rules over a finite set of account states. Generate and replay a minimal example of a changed decision. Report the exploration bounds.

### Completion rules

Keep Scheme-style `define`, explicit `(signature name type)`, dynamic evaluation, opt-in checking and empty-prelude operation. Blood owns general language machinery. Forma libraries own domain behavior. Hosts own I/O, persistence, time acquisition, permissions and delivery. Require a concrete application need before extending the type system or macro language.

For each milestone, rebuild affected artifacts before testing. Serialize Blood compiler operations; background long builds. Run `blood test`, `blood lint` and `node conformance/run.mjs`, plus the relevant commands in [Reproduce and update](#reproduce-and-update). For session changes run `node bench/sessions.mjs`, `python3 bench/native.py` and `node experiments/web/verify.mjs`. For language changes update `SPEC.md`, the portable fixtures and independent Python qualification. Preserve portable data formats and lending results. Mark a milestone complete only with reproducible evidence and documented limitations.

| Document | Responsibility |
| --- | --- |
| [SPEC.md](SPEC.md) | Versioned language rules and the implementation-neutral test protocol |
| [Conformance fixtures](conformance/cases.json) | Executable examples with expected types, results and located rejections |
| [MIGRATION.md](MIGRATION.md) | Detailed milestone checklist, design tradeoffs and [dated evidence](MIGRATION.md#implementation-log) |
| [PORTING.md](PORTING.md) | V1 behavior inventory, audit methodology and intentional differences |

## Scorecard · 2026-12-24

Each row measures a different obligation. There is no aggregate migration percentage.

| Gate | Evidence | Remaining work |
| --- | --- | --- |
| Live development | CLI undo and dependency counts; eight revision cases compared with fresh native and Wasm sessions; task snapshot restored across processes | Broader model support; reclaim old syntax in long sessions |
| Libraries and UI | Twelve sequence checks; shared CLI/Wasm task bundle; Blood UI desktop and Chrome canvas input and reload verified | Scrolling, responsive layout and screen-reader testing |
| V2 language draft | Blood native, Blood Wasm and independent Python each passed 157/157. Python also passed all 157 relocated cases in isolation. | Broaden fixture coverage and test standalone language programs. |
| Persistent collections | Interpreter and compiled vector and record forks share storage; generated parent indices and four budget boundaries verified | Physical allocation profiles and longer-lived snapshots |
| Types and macros | Nested instance patterns, ordered prerequisites, structural GADT refinement, existential packages, typed macros, structured syntax, nested quasiquotation and expansion traces | Multi-parameter superclasses and higher kinds beyond unary constructors |
| V1 checker audit | 53 matching types + 34 matching rejection categories + 6 reviewed changes across 93 fixtures | Cover v1 suites outside this sample. |
| Blood architecture | Structural type comparison, phase interface checks, structured diagnostics in embedding and LSP | Some generated sites still use printed positions; shared contracts live in `forma`. |
| Library lending | Two rules and 3/3 journeys; 3/42 changed accounts for book limit 5 → 4, minimal example replayed on Wasm | Independent implementation comparison |
| Native app delivery | 10 HTTP responses match native, Node and in-memory; 126 descriptor comparisons | Native persistent database integration, concurrent workers and deployment checks |

## 1. Library acceptance

- [x] Author [library lending](examples/lending.lisp) without adding domain-specific primitives to Blood. Reuse the same IR facilities, validation and journey runner.

## 2. Language and implementation conformance

- [x] Publish an initial checked-language draft, stable rule IDs and portable source/observation fixtures. Run native and Wasm without a v1 checkout. Reject a deliberately wrong adapter.
- [x] Specify expansion traces and verify successful and failing nested expansions across native and Wasm (L7).
- [ ] Add profiles for multi-file projects, optional and nullable host data, schema and IR serialization, and host authority, cancellation and replay.
- [x] Exercise B1 arity and duplicate globals, N1 division by zero, T3 required fields and nullability, T4 payloads and wildcards, E2 uncaught failures, nested cleanup and failure precedence.
- [ ] Expand boundary coverage for Unicode spans, polymorphic recursion and row constraints. Specify type-variable normalization and structured diagnostics.
- [x] Run another independently implemented reader, checker and evaluator against the same fixtures. Record unsupported rules separately.
- [x] Run the unfiltered draft on the independent implementation, including typeclasses, indexed matches, macros, traces and effects.
- [ ] Test standalone compilation wherever a language rule applies.
- [ ] Freeze a stable edition only after reviewing every discrepancy and documenting extension boundaries. Version breaking changes explicitly.

## 3. What remains from TypeScript/Effect

Baseline: `../forma-lang` at `2bcc5dbe`. The [ledger](PORTING.md#migration-ledger) includes experimental features. Each needs an implementation, an approved replacement or a documented retirement.

| Area | V1 capabilities still missing or partial in v2 | Acceptance evidence |
| --- | --- | --- |
| Type system | Higher kinds beyond unary constructors, multi-parameter superclasses, typed holes, linear/affine use and information-flow analysis | Positive and negative fixtures per feature; check repairs and evidence where applicable |
| Domain authoring | Descriptor metachecking, serialized IR origins and portable prelude interfaces | Extend the [rules example](examples/syntax-rules.lisp) to imported DSLs and preserve provenance in exported resources |
| Execution | V1 bytecode VM and backend behavior, collection and numeric edge cases, broad prelude coverage | Compare evaluated values, failures and service traces; explicitly decide which backends to retain |
| Verification and persistence | Independent core checker, definition identities, revision transactions, evidence cache and provenance | Reject malformed checked modules and stale evidence; reproduce revision and rollback semantics |
| Developer tools | Formatter, typed-hole repairs, local completions, expansion inspection and richer editor recovery | Run shared projects through CLI, REPL, LSP and browser adapters |
| Libraries | Symbolic, ontology and workflow libraries, richer HTTP/RPC and UI applications | Reauthor representative projects and compare IR and execution independently |

The six reviewed checker differences are four stricter redundant-match rejections, nullary arrows and explicit nested function grouping. See [the audit](PORTING.md#running-the-checker-audit).

## 4. Host and delivery goals

- [x] Benchmark interpreted `conj` and `assoc` with and without forks. Preserve D1 and D2 behavior and compare standalone logical budget boundaries.
- [x] Exercise structural sharing in generated Blood and compare snapshot results and logical budgets with interpreted execution.
- [x] Measure warm Wasm elapsed time and linear memory growth for vector and record updates with and without forks.
- [x] Compare 16 vector forks retained across session loads at two base sizes.
- [ ] Profile physical allocations by operation and retained snapshot lifetime.

- [ ] Keep embeddable native and Wasm sessions isolated. Close gaps in in-flight native cancellation, concurrent MCP cancellation and compiled data contracts.
- [ ] Deliver one database-backed HTTP executable with versioned migrations, host-issued grants and rollback on failure. Verify create, restart and read-back.
- [ ] Move reusable elaboration and tooling into Forma while preserving an independently buildable Blood compiler and an empty-prelude path.
- [x] Track checker latency, expansion, execution time, process memory and Wasm size against the pinned reference. Record measurements and identify regressions per workload.
- [x] Shared Forma task list and lamp rendered through [Blood UI](experiments/blood-ui/README.md), [Rune](experiments/rune/README.md) and [browser Wasm](experiments/web/README.md); Blood UI supports checked live replacement.
- [ ] Stretch: Forma-controlled layout and styling, desktop interaction and resource lifetime verification.
- [x] Browser workspace with checked source replacement, revision history, live model inspection and a per-app REPL.
- [x] Replace individual definitions with full rechecking, inspect types and compare source revisions in the browser REPL.
- [x] Add optional eager Forma vector functions for grouping, partitioning, flattening and frequency counts.
- [x] Track dependencies for incremental replacement (milestone 1 above).
- [ ] Inspect suspended evaluations and local bindings in a debugger.

## Reproduce and update

After building the CLI and combined Wasm module as described in [README.md](README.md):

```sh
node conformance/run.mjs
node conformance/run.mjs node conformance/blood.mjs native
node conformance/run.mjs python3 conformance/reference.py
node bench/independent.mjs
node bench/compare.mjs ../forma-lang
node bench/check.mjs ../forma-lang
node bench/expansion.mjs ../forma-lang
node bench/session-sharing.mjs
node bench/sessions.mjs
python3 bench/native.py
node bench/parity.mjs ../forma-lang --wasm
./forma emit-json examples/lending.lisp
node bench/aot-domain.mjs
node experiments/web/verify.mjs
node experiments/web/snapshots.mjs
node bench/lending.mjs
./forma run examples/lending.lisp
./forma run examples/sequence.lisp
```

When behavior changes, update the relevant rule and fixtures, run the affected gates, record dated evidence in `MIGRATION.md` and update this scorecard. Reopen a gate on regression. Keep external verifier results distinct from Forma execution.
