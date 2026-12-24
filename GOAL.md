# Cloture · Goals and work queue

**Goal:** Explore Forma from first principles in Blood. Cloture is the project; Forma is the language and CLI. Test each design choice by building something in Forma, comparing implementations and recording what the experiment shows.

**Thesis:** A small core is enough. Domain languages are typed libraries, programs are edited live under checked revisions, and meaning is pinned by a specification that independent implementations pass. Each part is a claim to test; a negative result is a result.

**Language goal:** A team can define a domain language in Forma, compose it with other domain languages, export portable IR, and implement its pure decision engine and tests in Forma. The same source and inputs must mean the same thing across implementations.

| Research question | Claim under test | Track |
| --- | --- | --- |
| RQ1 · How small can the core stay? | Most surface features can be Forma libraries over a small, formally stated core. | CORE, MIN |
| RQ2 · Does checking change meaning? | A program that checks produces the same observation checked or dynamic, interpreted or compiled. | EV |
| RQ3 · What can change while a program runs? | An incremental revision is indistinguishable from a clean rebuild, including when the model's type changes. | LIVE |
| RQ4 · Is the specification sufficient? | Someone holding only `SPEC.md` can build an implementation that passes. | EV, SPEC |

**Where we are.** The five live development milestones passed on 2026-12-24 (`8efb7ba` to `b7f7cc0`); see [Completed](#completed). They work on hand-written cases and narrow inputs. The next batch replaces hand-written confidence with generated evidence, writes the core down, and widens live editing past its current limits.

## The loop

**Start or resume with this prompt:**

> Read `GOAL.md` and the latest evidence in `MIGRATION.md`. Take the first unchecked item in “Next batch”, top to bottom, unless I name an item ID. Follow “Each iteration” exactly. When the item is checked off, continue with the next one. When the batch is empty, continue into “Later” in track order. Do not stop to ask about routine implementation decisions. If an item is blocked, record the blocker under it and move to the next unblocked item. Stop only when the queue is empty, every remaining item is blocked, or an item under “Needs a decision” is the only way forward. Preserve the original Forma checkout.

**Each iteration:**

1. **Baseline.** Run the gate before changing anything. If it fails, fixing it is the iteration.
2. **Do one item.** Keep the change scoped to that item's acceptance text. Split an item that turns out to be two; add the second half directly below it.
3. **Prove it.** Add regression tests and a reproduction command. Rebuild affected artifacts before testing. Serialize Blood compiler operations; background long builds.
4. **Gate.** Run `blood test`, `blood lint` and `node conformance/run.mjs`, plus the commands in [Reproduce and update](#reproduce-and-update) that the change touches. For session changes add `node bench/sessions.mjs`, `python3 bench/native.py` and `node experiments/web/verify.mjs`. For language changes update `SPEC.md`, the portable fixtures and the independent Python qualification. Preserve portable data formats and lending results. After EV-1 lands, the gate is that one command.
5. **Record.** Check the item off, update the scorecard row, add a dated entry to `MIGRATION.md`. Items marked **Finding** also need a note in `findings/` (format below).
6. **Commit and push** verified work, one item per commit.

**An item is done** only with reproducible evidence and documented limitations. “Could not be done, and here is why” completes a Finding item if the note shows the attempt and the obstacle. Reopen an item on regression.

**Finding notes.** `findings/NNNN-short-name.md`, one page: question, hypothesis, method, result, threats to validity, related work, reproduction commands. State the result in the first paragraph. Report numbers with the command that produced them.

**Standing rules.** Keep Scheme-style `define`, explicit `(signature name type)`, dynamic evaluation, opt-in checking and empty-prelude operation. Blood owns general language machinery. Forma libraries own domain behavior. Hosts own I/O, persistence, time acquisition, permissions and delivery. Require a concrete application need before extending the type system or macro language. Keep external verifier results distinct from Forma execution.

| Document | Responsibility |
| --- | --- |
| [SPEC.md](SPEC.md) | Versioned language rules and the implementation-neutral test protocol |
| [Conformance fixtures](conformance/cases.json) | Executable examples with expected types, results and located rejections |
| [MIGRATION.md](MIGRATION.md) | Detailed milestone checklist, design tradeoffs and [dated evidence](MIGRATION.md#implementation-log) |
| [PORTING.md](PORTING.md) | V1 behavior inventory, audit methodology and intentional differences |
| `findings/` | One note per experiment, written for a reader outside the project |

## Next batch

Starting point: `b7f7cc0`. Ten items in order. Item IDs are stable and match the tracks under [Later](#later).

- [x] **EV-1. One gate command.** Add `node scripts/gate.mjs` that builds, then runs `blood test`, `blood lint` and the conformance suite on native, Wasm and Python. Print one line per stage and exit nonzero on the first failure. `--full` adds the session, web, snapshot and lending checks from step 4. **Accept:** a deliberately broken fixture and a deliberately broken Blood test each fail the gate at the right stage.

- [ ] **EV-2. Checked versus dynamic agreement. Finding.** The README says the same code can be checked or evaluated dynamically, and `SPEC.md` leaves unchecked evaluation outside its claim. Run every successful conformance case through unchecked evaluation on native and Wasm. Classify each as same value, different value or dynamic failure. T3 is the known suspect: an omitted `Optional` field is filled in from the annotation. **Accept:** a committed harness (`bench/agreement.mjs`), a table per rule, and for each difference either a fix or a `SPEC.md` rule stating that the form is type-directed. Add a rule ID for the agreement property with fixtures on both sides of it.

- [ ] **EV-4. Program generator.** Generate well-typed programs for R1, B1–2, N1, D1–2 and T1–T4 from a seed, with a size bound. Run each on native, Wasm, Python and unchecked evaluation and compare observations. Shrink any disagreement and commit it as a fixture. **Accept:** `node bench/fuzz.mjs --seed 1 --count 10000` is deterministic and clean, and a planted evaluator bug is found and shrunk to under ten forms.

- [ ] **LIVE-9. Widen incremental replacement.** Today `revise` reuses work only for a file made entirely of unsigned function definitions with the same names and order; a signature, a value definition, an added or removed name, a project or a UI contract forces a full check. Extend reuse, one case per commit, to: signed functions whose signature is unchanged; a changed signature (recheck callers); eager value definitions (re-evaluate dependents in order); added, removed and reordered definitions; and an edit to one module of a project without rebuilding the graph. Keep the fallback for macros, instances and imports and report its reason. **Accept:** each case added to `bench/revisions.json` and compared with a fresh native and Wasm session; the README REPL example with a `signature` reports reuse instead of a rebuild; the browser task list edits one function without a full check, shown by counters.

- [ ] **LIVE-2. Incremental equals clean, by search. Finding.** The eight revision cases are hand-written. Using EV-4, generate edit sequences: replace, add, delete, reorder, undo. After each step compare types, values and diagnostics with a clean rebuild of the same source. **Accept:** `node bench/revise-fuzz.mjs --seed 1 --count 1000` is clean on native and Wasm, the reuse rate is reported per edit kind, and any divergence is shrunk into `bench/revisions.json`.

- [ ] **LIVE-10. Reclaim old revisions.** Old syntax stays allocated until a full rebuild, so long sessions grow without bound. Release syntax and closures that no retained revision can reach, keeping the history limit. **Accept:** 10,000 alternating revisions of the README example hold native memory and Wasm linear memory within a fixed bound, undo still works across the retained window, and LIVE-2 stays clean.

- [ ] **CORE-1. Write `CORE.md`.** Give the core grammar, typing rules and evaluation rules as inference rules for B1–2, N1, D1–2 and T1–T2. List every surface form and primitive in the implementation and mark each as core, elaboration into core, or primitive operation. **Accept:** every form `core_expr` in `core.blood` recognizes appears in the table, each rule cites the `SPEC.md` rule it formalizes, and the form and primitive counts fill the first row of the [core-size table](#min--minimality-experiments).

- [ ] **MIN-1. `map`, `filter`, `reduce` as a library. Finding.** Define them in Forma over `count`, `nth` and `conj` and run the D2 fixtures against the library versions. Report Blood lines removable, Forma lines added, the change in `node bench/compare.mjs` and in logical budget, and whether diagnostics still point at the author's source. **Accept:** the note states whether these can leave the core and at what cost; if they can, the Blood versions are removed and all three implementations still pass.

- [ ] **LIVE-5. When the model's type changes. Finding.** Workspace v1 covers the task and lamp models and rejects a snapshot whose dependencies differ. A revision that changes the model's type can only be rejected or reset. Add an explicit migration function, checked from the old model type to the new one, applied inside the revision transaction and when restoring an older snapshot. Undo restores the old model. **Accept:** the task list survives adding a required field, live and across a save and restore into fresh Wasm; a migration that does not check is rejected and leaves the session untouched; the note compares the design with dynamic software updating, Unison and Erlang code change, with sources looked up.

- [ ] **WRITE-2. First findings.** Create `findings/` and write up three results that already have evidence in `MIGRATION.md`: incremental replacement and its limits, portable workspaces, and bounded comparison of lending revisions. Link them from the README. **Accept:** each note's reproduction commands run from a clean checkout with only the tools the README names.

## Later

Tracks in default priority order. Items within a track are ordered.

### EV · Evidence you can trust

- [ ] **EV-3. Fixture depth.** Bring every rule to at least three successful and two rejection or boundary cases. Start with the thinnest: T2, L1, T4, T5, T9, E1. Derive each new case from a sentence in `SPEC.md` that no existing case exercises, and name that sentence in the commit. **Accept:** `node conformance/run.mjs --coverage` prints counts per rule and fails below the floor; all three implementations pass.
- [ ] **EV-5. Soundness by search. Finding.** Using EV-4, assert that a program that checks never fails at run time except with a category `SPEC.md` names (`run/overflow`, `run/division-by-zero`, `run/bounds`). Generate ill-typed mutants and assert the checker rejects them or they run without a type failure. **Accept:** the note reports programs tried, failures found and each one's resolution.
- [ ] **EV-6. Extend the generator.** Add tagged types and `match` (T4, T7), typeclasses (T5–T6, T9), template macros (L2) and actions with local handlers (E1–E2). One feature per iteration. **Accept:** same as EV-4 for each feature, with the per-feature count in the scorecard.
- [ ] **EV-7. Standalone agreement.** Add compiled executables as a target in the generator wherever a rule applies. **Accept:** the unsupported rules are listed explicitly; everything else agrees.
- [ ] **EV-8. Clean-room implementation. Finding.** In a fresh session given only `SPEC.md`, write a reader, checker and evaluator in a language other than Python and Blood. It must not see the Blood source, `reference.py` or the expected values. Log every question the spec did not answer. **Accept:** the pass rate on first contact with the fixtures, the ambiguity log, and a `SPEC.md` change or fixture for each ambiguity.
- [ ] **EV-9. Deterministic budgets. Finding.** Logical budgets charge the same cost with and without structural sharing. Test whether budget exhaustion is portable: the same program and limit must stop at the same step on native, Wasm and standalone. **Accept:** a boundary sweep over ten programs, and either a spec rule for logical cost or a list of where the count is implementation-defined.

### CORE · A stated core

- [ ] **CORE-2. Executable model.** Implement `CORE.md` directly as a small-step interpreter and a declarative checker, as close to the rules as the host language allows and with no code shared with `reference.py`. Run it against the EV-4 generator. **Accept:** agreement on 10,000 generated programs, and every disagreement resolved in the model, the spec or an implementation.
- [ ] **CORE-3. Resolve before evaluating.** `core_expr` selects special forms by token text. Lower once to a resolved core: binding identities, core tags and origins. The evaluator, checker and emitters consume that and never compare spellings. **Accept:** conformance unchanged, `node bench/compare.mjs` within 10% on each workload, and a test that fails if evaluation reads a node's text for dispatch.
- [ ] **CORE-4. Rows, stated. Finding.** Write the typing rules for open records and for effect rows with `has` and `without`. Test the principal-type claim in T1: for generated programs, every signature the checker accepts must be an instance of the inferred type. **Accept:** rules in `CORE.md`, a generator property, and a comparison with Rémy rows, scoped labels and Koka's effect rows.
- [ ] **CORE-5. Instance resolution terminates. Finding.** T10 and T11 claim each prerequisite is structurally smaller. Write the argument, relate it to the Paterson conditions, and try to break it with generated adversarial instance sets. **Accept:** a proof sketch or a counterexample fixed in the spec, plus the adversarial cases as fixtures.
- [ ] **CORE-6. Hygiene, stated. Finding.** L5 says introduced locals stay distinct from the caller's. State the guarantee precisely, including what template macros (L2) do and do not promise, and attack it: capture of a caller local, capture by a caller local, shadowed primitives, nested macro-generating macros. **Accept:** success and rejection fixtures for each attack and a paragraph in `SPEC.md` that matches observed behavior.
- [ ] **CORE-7. Stretch: mechanize.** State progress and preservation for the CORE-1 fragment in a proof assistant, after CORE-2 is stable. **Accept:** checked proofs, or a note on which lemma failed and what it says about the rules.

### MIN · Minimality experiments

Each item moves one feature out of Blood into a Forma library, or shows why it cannot move. Every one is a **Finding** and reports what MIN-1 reports. Keep the Blood path behind a flag until the library path passes, then delete it. Update the table after each.

| Date | Blood lines | Forma library lines | Core forms | Primitives |
| --- | ---: | ---: | ---: | ---: |
| 2026-12-24 (`b7f7cc0`) | 13,308 | 217 | CORE-1 | CORE-1 |

- [ ] **MIN-2. `do!`.** Express sequencing as a template macro over one bind operation.
- [ ] **MIN-3. `with-resource`.** Express acquire, body and release over `catch` and sequencing. The E2 precedence and ordering fixtures decide whether it worked. Cancellation and runtime diagnostics are the likely obstacle.
- [ ] **MIN-4. `effect` and `await`.** Move the direct-style lowering in `direct.blood` into an expansion function using L5 syntax operations. This tests whether the macro system can express a real program transformation.
- [ ] **MIN-5. `Optional` and `Nullable`.** Define `Optional` as an ordinary tagged type. The omitted-field rule in T3 is type-directed; decide with evidence from EV-2 whether it stays in the checker, becomes an explicit form, or goes.
- [ ] **MIN-6. `form` and `macro` typed slots.** Express L1 `form` in terms of L2 `macro` plus a binding, or the reverse. One of them should be derived.
- [ ] **MIN-7. Typeclasses as elaboration.** Elaborate T5–T6 dispatch to explicit dictionaries in the core. Compare with the current dispatch on the outer constructor: what programs does each accept, and what does each cost?
- [ ] **MIN-8. Handlers.** State what `handle` needs from the core given that clauses resume exactly once. Compare with Koka, Effekt and Unison abilities and say what single resumption gives up and buys.
- [ ] **MIN-9. Reauthor an elaborator.** Move one piece of reusable elaboration or tooling, such as JSON Schema projection in `emit-json`, into Forma while the Blood compiler still builds alone and the empty-prelude path still works.
- [ ] **MIN-10. Synthesis.** Write `findings/core-size.md`: what moved, what could not, and the smallest core the evidence supports. Revise the thesis sentence at the top of this file to match.

### LIVE · Live Forma development

- [ ] **LIVE-11. Workspaces for any data-only model.** Workspace v1 is a profile for the task and lamp models. Derive the snapshot contract from the application's checked model type so a new application needs no host code. Specify how host grants are requested again after restore. **Accept:** the lending example saves and restores with no change to `live.mjs`, and a model containing a function or handle is rejected when saving, with the offending field named.
- [ ] **LIVE-12. Exploration as a library.** The lending comparison enumerates 42 hand-listed accounts for one rule. Write a Forma library that takes two revisions of a decision function and a description of finite input bounds, enumerates the inputs, and returns the changed cases with a minimal one first. **Accept:** `examples/lending-explore.lisp` shrinks to a call into the library with the same 3 of 42 result; a second domain uses it unchanged; the report always states its bounds and never claims equivalence beyond them.
- [ ] **LIVE-13. Canvas layout.** The canvas scene is fixed-size and rebuilds per view. Add scrolling and a responsive width, and expose roles and labels so a screen reader can operate the task list. **Accept:** `verify-canvas.mjs` covers a list longer than the viewport and two widths, plus an accessibility-tree check; note what was not tested with a real screen reader.
- [ ] **LIVE-8. Debugger.** Inspect suspended evaluations and local bindings. **Accept:** stop inside a nested call in the task list, read two locals, resume, and get the same result as an uninterrupted run on native and Wasm.

### SPEC · Specification profiles

- [ ] **SPEC-1. Unchecked evaluation profile.** Specify dynamic evaluation using the EV-2 results: which programs are portable without checking and what a dynamic type failure reports. Add fixtures and run them on all implementations.
- [ ] **SPEC-2. Multi-file projects.** Profile for `import`, `export`, `:as`, private names, cycles and missing modules over a `forma-source/v1` bundle, with fixtures.
- [ ] **SPEC-3. Host data.** Profile for optional and nullable host data and for schema and IR serialization, including `forma-data/v1` round trips and rejected inputs.
- [ ] **SPEC-4. Authority, cancellation and replay.** Profile for host grants, denied operations, cooperative cancellation and journal replay.
- [ ] **SPEC-5. Revisions and workspaces.** Specify `revise`, `probe`, the reuse report and the workspace snapshot format as a profile another implementation could pass.
- [ ] **SPEC-6. Boundaries.** Fixtures for Unicode spans in locations, polymorphic recursion and row constraints. Specify type-variable normalization and the shape of a diagnostic beyond phase, code and position.
- [ ] **SPEC-7. Freeze an edition.** Only after EV-8 and SPEC-1 to SPEC-6: review every recorded discrepancy, document extension boundaries and version breaking changes explicitly.

### HOST · Hosts and delivery

- [ ] **HOST-1.** Profile physical allocations by operation and retained snapshot lifetime.
- [ ] **HOST-2.** Close gaps in in-flight native cancellation, concurrent MCP cancellation and compiled data contracts while keeping native and Wasm sessions isolated.
- [ ] **HOST-3.** Deliver one database-backed HTTP executable with versioned migrations, host-issued grants and rollback on failure. Verify create, restart and read-back.
- [ ] **HOST-4.** Remove the remaining generated sites that use printed positions; carry structured origins instead.
- [ ] **HOST-5.** Independent implementation comparison for the lending rules and journeys.
- [ ] **HOST-6.** Stretch: Forma-controlled layout and styling, desktop interaction and resource lifetime verification.

### WRITE · Making it legible

- [ ] **WRITE-1. Related work.** `RELATED.md`: for each of typed macros and language-oriented programming (Racket, Turnstile, Klister, Lean 4), rows and effects (Rémy, Koka, Effekt, Unison), gradual and optional typing, live programming and code update (Hazel, Unison, Erlang, dynamic software updating), say in a paragraph what Forma does the same, what it does differently and which track tests the difference. Look sources up; do not cite from memory.
- [ ] **WRITE-3. Reader's path.** A newcomer can go from the README to one finding and reproduce it with only public tools. Run the README quick start in a clean checkout and fix what breaks.
- [ ] **WRITE-4. Continuous integration.** Run EV-1 on push if Blood 0.0.19 can be installed on a hosted runner; otherwise document why and publish the gate's output with each finding.
- [ ] **WRITE-5. Overview draft.** After MIN-10: `findings/overview.md` answering the four research questions from the notes, with limitations stated as plainly as results.

### Needs a decision

The loop does not act on these. It may add evidence under an item.

- **V1 parity.** [Section 3](#3-what-remains-from-typescripteffect) is parked. Higher kinds, multi-parameter superclasses, typed holes, linear use and information-flow analysis return to the queue only with a concrete application that needs them. Confirm, or name the ones to keep.
- **Backends.** Which of interpreter, Wasm and standalone compilation are first-class, and whether the v1 bytecode VM is retired.
- **Old documents.** Whether `PORTING.md` and the v1 audit stay in this repository, since both need a checkout readers do not have.

## Scorecard · 2026-12-24

Each row measures a different obligation. There is no aggregate migration percentage.

| Gate | Evidence | Remaining work |
| --- | --- | --- |
| Verification | `node scripts/gate.mjs --full` passed; both planted failures stopped at the intended stage | Hosted CI |
| Live development | CLI undo and dependency counts; eight revision cases compared with fresh native and Wasm sessions; task snapshot restored across processes | Broader model support; reclaim old syntax in long sessions |
| Libraries and UI | Twelve sequence checks; shared CLI/Wasm task bundle; Blood UI desktop and Chrome canvas input and reload verified | Scrolling, responsive layout and screen-reader testing |
| V2 language draft | Blood native, Blood Wasm and independent Python each passed 157/157. Python also passed all 157 relocated cases in isolation. | Broaden fixture coverage and test standalone language programs. |
| Persistent collections | Interpreter and compiled vector and record forks share storage; generated parent indices and four budget boundaries verified | Physical allocation profiles and longer-lived snapshots |
| Types and macros | Nested instance patterns, ordered prerequisites, structural GADT refinement, existential packages, typed macros, structured syntax, nested quasiquotation and expansion traces | Multi-parameter superclasses and higher kinds beyond unary constructors |
| V1 checker audit | 53 matching types + 34 matching rejection categories + 6 reviewed changes across 93 fixtures | Cover v1 suites outside this sample. |
| Blood architecture | Structural type comparison, phase interface checks, structured diagnostics in embedding and LSP | Some generated sites still use printed positions; shared contracts live in `forma`. |
| Library lending | Two rules and 3/3 journeys; 3/42 changed accounts for book limit 5 → 4, minimal example replayed on Wasm | Independent implementation comparison |
| Native app delivery | 10 HTTP responses match native, Node and in-memory; 126 descriptor comparisons | Native persistent database integration, concurrent workers and deployment checks |

## Completed

### Live Forma development · 2026-12-24

Each item lists what was verified and the limit that a queue item now addresses.

- [x] **LIVE-1. Incremental definition replacement** (`8efb7ba`, `b7f7cc0`). `revise` and the REPL recheck a changed function and its transitive callers transactionally; eight shared cases match fresh native and Wasm sessions. Limits: unsigned function files only, old syntax retained → LIVE-9, LIVE-2, LIVE-10.
- [x] **LIVE-3. Projects and reusable libraries** (`e27cb84`). Explicit source bundles link in native and Wasm sessions; the browser loads `preludes/sequence.lisp` through its exports. Limit: a project edit rebuilds the graph → LIVE-9.
- [x] **LIVE-4. Portable workspaces** (`782623c`). Versioned snapshots restore atomically in a fresh Wasm process; corrupt and mismatched snapshots are rejected. Limits: task and lamp models only, no grants restored → LIVE-5, LIVE-11.
- [x] **LIVE-6. Shared native and browser UI** (`de1646e`). The Blood UI scene renders on canvas with native HTML inputs; headless Chrome verifies search, selection, reload and rejection. Limits: fixed-size layout, no screen-reader qualification → LIVE-13.
- [x] **LIVE-7. Explore behavior** (`5dc4a60`). Book limit 5 → 4 changes 3 of 42 enumerated decisions; the minimal case replays on Wasm. Limits: one rule, hand-listed bounds → LIVE-12.

### 1. Library acceptance

- [x] Author [library lending](examples/lending.lisp) without adding domain-specific primitives to Blood. Reuse the same IR facilities, validation and journey runner.

### 2. Language and implementation conformance

Open items moved to EV and SPEC.

- [x] Publish an initial checked-language draft, stable rule IDs and portable source/observation fixtures. Run native and Wasm without a v1 checkout. Reject a deliberately wrong adapter.
- [x] Specify expansion traces and verify successful and failing nested expansions across native and Wasm (L7).
- [x] Exercise B1 arity and duplicate globals, N1 division by zero, T3 required fields and nullability, T4 payloads and wildcards, E2 uncaught failures, nested cleanup and failure precedence.
- [x] Run another independently implemented reader, checker and evaluator against the same fixtures. Record unsupported rules separately.
- [x] Run the unfiltered draft on the independent implementation, including typeclasses, indexed matches, macros, traces and effects.

### 3. What remains from TypeScript/Effect

**Parked.** See [Needs a decision](#needs-a-decision). Baseline: `../forma-lang` at `2bcc5dbe`. The [ledger](PORTING.md#migration-ledger) includes experimental features. Each needs an implementation, an approved replacement or a documented retirement.

| Area | V1 capabilities still missing or partial in v2 | Acceptance evidence |
| --- | --- | --- |
| Type system | Higher kinds beyond unary constructors, multi-parameter superclasses, typed holes, linear/affine use and information-flow analysis | Positive and negative fixtures per feature; check repairs and evidence where applicable |
| Domain authoring | Descriptor metachecking, serialized IR origins and portable prelude interfaces | Extend the [rules example](examples/syntax-rules.lisp) to imported DSLs and preserve provenance in exported resources |
| Execution | V1 bytecode VM and backend behavior, collection and numeric edge cases, broad prelude coverage | Compare evaluated values, failures and service traces; explicitly decide which backends to retain |
| Verification and persistence | Independent core checker, definition identities, revision transactions, evidence cache and provenance | Reject malformed checked modules and stale evidence; reproduce revision and rollback semantics |
| Developer tools | Formatter, typed-hole repairs, local completions, expansion inspection and richer editor recovery | Run shared projects through CLI, REPL, LSP and browser adapters |
| Libraries | Symbolic, ontology and workflow libraries, richer HTTP/RPC and UI applications | Reauthor representative projects and compare IR and execution independently |

The six reviewed checker differences are four stricter redundant-match rejections, nullary arrows and explicit nested function grouping. See [the audit](PORTING.md#running-the-checker-audit).

### 4. Host and delivery goals

Open items moved to HOST, MIN and LIVE.

- [x] Benchmark interpreted `conj` and `assoc` with and without forks. Preserve D1 and D2 behavior and compare standalone logical budget boundaries.
- [x] Exercise structural sharing in generated Blood and compare snapshot results and logical budgets with interpreted execution.
- [x] Measure warm Wasm elapsed time and linear memory growth for vector and record updates with and without forks.
- [x] Compare 16 vector forks retained across session loads at two base sizes.
- [x] Track checker latency, expansion, execution time, process memory and Wasm size against the pinned reference. Record measurements and identify regressions per workload.
- [x] Shared Forma task list and lamp rendered through [Blood UI](experiments/blood-ui/README.md), [Rune](experiments/rune/README.md) and [browser Wasm](experiments/web/README.md); Blood UI supports checked live replacement.
- [x] Browser workspace with checked source replacement, revision history, live model inspection and a per-app REPL.
- [x] Replace individual definitions with full rechecking, inspect types and compare source revisions in the browser REPL.
- [x] Add optional eager Forma vector functions for grouping, partitioning, flattening and frequency counts.
- [x] Track dependencies for incremental replacement (LIVE-1).

## Reproduce and update

After building the CLI and combined Wasm module as described in [README.md](README.md):

```sh
node scripts/gate.mjs --full
node bench/gate-failures.mjs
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
