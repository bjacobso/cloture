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
| RQ6 · Can one source serve two runtimes? | A Forma library compiles to Blood and to Effect TypeScript, and both agree with the interpreter on every observation. | BACK |
| RQ7 · Can the tests be Forma too? | A testing library and one runner replace per-suite drivers, catch the same planted faults, and need no new primitive. | TEST |
| RQ5 · Is it enough for a real program? | A complete application of about 1,000 lines can be written in Forma, with every missing capability supplied by a library or by a primitive whose need is shown. | APP |

**Where we are.** The five live development milestones passed on 2026-12-24 (`8efb7ba` to `b7f7cc0`); see [Completed](#completed). They work on hand-written cases and narrow inputs. The next batch replaces hand-written confidence with generated evidence, writes the core down, and widens live editing past its current limits.

## The loop

**Start or resume with this prompt:**

> Read `GOAL.md` and the latest evidence in `MIGRATION.md`. Take the first unchecked item in “Current mission”, top to bottom, unless I name an item ID; when it is complete, do the same in “Next mission”. Follow “Each iteration” exactly. When the item is checked off, continue with the next one. When the mission is complete, continue into “Later” in track order. Do not stop to ask about routine implementation decisions. If an item is blocked, record the blocker under it and move to the next unblocked item. Stop only when the queue is empty, every remaining item is blocked, or an item under “Needs a decision” is the only way forward. Preserve the original Forma checkout.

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

- [x] **EV-2. Checked versus dynamic agreement. Finding.** [A1 and T3 results](findings/0001-checked-and-dynamic.md). `node bench/agreement.mjs` reports same values, differences and failures per rule on native and Wasm. Four A1 fixtures exercise both sides of the type-directed construction boundary.

- [x] **EV-4. Program generator.** Generate well-typed programs for R1, B1–2, N1, D1–2 and T1–T4 from a seed, with a size bound. Run each on native, Wasm, Python and unchecked evaluation and compare observations. Shrink any disagreement and commit it as a fixture. **Accept:** `node bench/fuzz.mjs --seed 1 --count 10000` is deterministic and clean, and a planted evaluator bug is found and shrunk to under ten forms.

- [x] **LIVE-9. Widen incremental replacement.** Keep the fallback for macros, instances and imports and report its reason. Add each case to `bench/revisions.json` and compare with a fresh native and Wasm session. One commit per case:
  - [x] **LIVE-9a.** Signed functions with unchanged signatures, including reuse counters in the README REPL example.
  - [x] **LIVE-9b.** Changed signatures recheck callers.
  - [x] **LIVE-9c.** Eager value definitions re-evaluate dependents in order.
  - [x] **LIVE-9d.** Added definitions.
  - [x] **LIVE-9e.** Removed definitions.
  - [x] **LIVE-9f.** Reordered definitions.
  - [x] **LIVE-9g.** Edit one project module without rebuilding the graph; show browser task function reuse with counters.

- [x] **LIVE-2. Incremental equals clean, by search. Finding.** [Results and reuse by edit kind](findings/0002-generated-revisions.md). `node bench/revise-fuzz.mjs --seed 1 --count 1000` compared types, values, diagnostics and rollback after replacement, addition, deletion, undo and reorder on native and Wasm. No divergence needed a fixture.

- [x] **LIVE-10. Reclaim old revisions.** `node bench/revision-memory.mjs 10000` passed with 32 MiB caps, forced recovery and retained undo. LIVE-2 remained clean. [Periodic rebuilds](EMBEDDING.md#editing-a-project) require full-check budgets every 30th revision.

- [x] **CORE-1. Write `CORE.md`.** [Grammar, typing, evaluation and implementation inventory](CORE.md) for B1–2, N1, D1–2 and T1–2. `node bench/core-inventory.mjs` checks the expression and primitive lists and [baseline counts](#min--minimality-experiments).

- [x] **MIN-1. `map`, `filter`, `reduce` as a library. Finding.** [Keep the primitives](findings/0003-vector-library.md). All D2 fixtures passed with Forma definitions on all three targets. D1 equality changed and a 512-element map exhausted the default memory budget.

- [x] **LIVE-5. When the model's type changes. Finding.** [Explicit task migration](findings/0004-task-migration.md) adds a required Boolean live and from an older snapshot in fresh Wasm. Failed checking and failed evaluation preserve the prior workspace. Undo restores the old model.

- [x] **WRITE-2. First findings.** [README findings](README.md#findings) cover incremental replacement, portable workspaces and bounded lending comparison. Reproduced from a clean clone of `a327974`.

## Current mission · One source, two targets

**Why.** A team that writes its rules in Forma should be able to ship them wherever its software runs. Today a Forma program can be interpreted, or compiled to Blood as a closed program ending in an expression. There is no way to compile a library, no form of a checked program that a tool outside this compiler can read, and no TypeScript output. The original Forma generated [Effect](https://effect.website) TypeScript; this version does not. This mission makes one Forma library produce a Blood library and an Effect TypeScript package that agree with the interpreter.

**Order.** Finish the expense desk item in progress, then work this mission top to bottom. The remaining expense desk items follow it; APP-10 and APP-12 should then use both targets.

**Rules for this mission.**

- The interpreter is the reference. A backend that cannot translate a construct stops with a located error naming it. It never emits a placeholder or a cast.
- Generated TypeScript passes `tsc --strict` with no `any`, `unknown`, type assertion or `@ts-` directive, checked by scanning the output.
- Pure Forma functions become plain functions in both targets. Only Forma actions become Effect values.
- Backends read the exported core. They do not re-run inference or parse Forma source.

- [x] **BACK-1. Export the checked core.** `./forma emit-core FILE…` writes `forma-core/v1` after expansion and checking. [Format, schema and limitations](CORE-FORMAT.md). Structural edits are checked; well-formed value substitutions can still describe valid programs.

  - [x] BACK-1a. [Checked graph and schema](CORE-FORMAT.md). `node bench/core-export.mjs` verifies non-execution, module exports, macro origins and malformed documents.
  - [x] BACK-1b. `node bench/core-export.mjs` validated 111 successful fixture graphs, including lexical binding IDs and concrete and polymorphic instance evidence.
  - [x] BACK-1c. `node bench/core-agreement.mjs` matched all 111 conformance successes and 10,000 seed-1 generated programs after deleting the input.

- [x] **BACK-2. Compile a library to Blood.** [Library interface and restrictions](backends/blood/README.md). Five libraries compiled from exported core with separate namespaces, typed host functions and optional metering. Dictionary exports use explicit type arguments.

  - [x] BACK-2a. [Closed signatures](backends/blood/README.md). `node bench/blood-library.mjs` compiled four namespaces and passed four host tests covering limits, records, vectors and `Optional`.
  - [x] BACK-2b. `node bench/blood-library.mjs` passed six host tests including tagged payloads and all six dictionary functions specialized to `String` keys and `Int` values.
  - [x] BACK-2c. `node bench/blood-library.mjs --parity` compared 83,525 money and date observations, 34 text assertions, 42 lending inputs under two policies and six dictionary assertions.
  - [x] BACK-2 follow-up. File-backed emitter input with a 30-second timeout passed repeated generation with a 300 KB literal and all 83,525 parity observations.
  - [x] BACK-2 record labels. `node bench/blood-library.mjs --parity` round-tripped Blood keywords through derived JSON, direct and metered wrappers.

- [x] **BACK-3. An Effect TypeScript backend. Finding.** [45 goldens and limitations](findings/0014-effect.md). `node backends/effect/verify.mjs` passed strict compilation, escape checks, runtime comparisons and located rejections with Effect 4.2.2.
  - [x] BACK-3 follow-up. Recursive data equality via `Equal.equals` passed nested field-order, payload, optional and vector-order checks. Collections of functions still stop at the comparison site.
  - [x] BACK-3 imports. `node backends/effect/verify.mjs` compiled a consumer of imported recursive JSON constructors and checked escaped output.

- [x] **BACK-4. Three-way agreement.** `node bench/targets.mjs` matched 125 Blood and 85 Effect cases out of 129, 84 on both, and caught both planted faults. [Coverage and reproduction](bench/README.md). Full gate includes program and library checks.

- [x] **DATA-1. JSON as a value.** [Library](preludes/json.lisp) and [reproduction](bench/README.md#json-agreement). Seeded compact round trips include 16 nested arrays, escapes, large integers and non-ASCII text. All three printers and located failures agreed across targets.

  - [x] DATA-1a. `./forma run examples/json-paths.lisp` passed seven checks. Blood and strict Effect hosts exercised recursive values, lookup and immutable replacement.
  - [x] DATA-1b.1. Unicode scalar conversion passed five D2 fixtures and both compiled targets.
  - [x] DATA-1b.2. Ordinary and canonical printers passed interpreter, Blood and strict Effect checks. [Examples](examples/json-print.lisp).
  - [x] DATA-1b follow-up. `node bench/json.mjs` matched 28,820 scalars against `JSON.stringify` on Wasm, Blood and Effect with `text-concat`. Five new D2 fixtures passed on native, Wasm and Python.
  - [x] DATA-1b wide objects. `node bench/json.mjs` matched 261 entries including duplicate keys on Wasm, Blood and Effect.
  - [x] DATA-1b nested objects. All three printers handled an escaped string inside 16 nested objects on Wasm, Blood and Effect with the depth guard unchanged.
  - [x] DATA-1b.3. [Located parser](examples/json-parse.lisp) passed 19 interpreter checks, Blood host tests and strict Effect comparisons including 360 numeric forms.
  - [x] DATA-1c. `node bench/json.mjs`: 60 distinct inputs × 3 printers, 12 located errors. Token-local scanning covers 32 indented records within 384 MiB.

- [x] **DATA-2. Digests. Finding.** [Keep the UTF-8 `sha256` primitive](findings/0015-digests.md). The library schedule exceeded budgets at 1 KiB, 1 MiB and 16 MiB. Five successful digest fixtures matched on both targets.
  - [x] DATA-2 follow-up. `sha256-bytes` digests arbitrary byte vectors, including invalid UTF-8. `node bench/digest-cost.mjs` matched nine lengths; six new D2 fixtures passed.
  - [x] DATA-2 follow-up. `inflate-raw` bounds compressed and decoded data at 1 MiB each. Six successful programs agreed on both targets; `node bench/inflate.mjs` covers three block types and corrupt streams.
  - [x] DATA-2 follow-up. IEEE CRC-32 matched five lengths and four executable fixtures on both targets.
  - [x] Restore REPL submission paths for budget diagnostics. `node bench/budgets.mjs` passed unchanged location checks and now runs in the extended gate.

- [x] **DATA-3. Canonical binary64 text.** `node bench/decimal.mjs` matched 9,679 spellings against ECMAScript. Five successful D2 fixtures matched on both targets; two located type errors passed on native, Wasm and Python.

- [x] **BACK-5. One engine, three doors.** [Compiled expense engine](examples/expenses/README.md#compiled-libraries). `node bench/expense-targets.mjs` matched all 20 journeys and one planted failure on the interpreter, a Blood host and Node.

  - [x] BACK-5a. Effect `--library` specializes internal helpers from concrete checked use sites, including record tails. Text, money, days and lending passed typed runtime checks.
  - [x] BACK-5a follow-up. `node backends/effect/verify.mjs` checked nested and first-class `concat` with empty vectors, repeated elements and immutable tagged inputs.
  - [x] BACK-5b. One checked export supplies Blood and the Node package. [TypeScript consumer](examples/expenses/consumer.ts) uses only the generated declarations.

- [x] **BACK-6. Speed of the compiled library. Finding.** [10,000 decisions across four modes](findings/0016-library-speed.md). Plain Blood 389.1 → 15.0 ms. Constant initialization and conversion accounted for the largest measured improvement.

  - [x] BACK-6a. [Seeded input, comparison and baseline profile](bench/README.md#compiled-decision-costs). 10,000 matching decisions; unmetered calls still traverse values for copy accounting.
  - [x] BACK-6a.2. Skipping unmetered copy accounting reduced the 10,000-call sample from 389.1 to 344.0 ms. Metered memory limits still enforced.
  - [x] BACK-6b. Opt-in typed structs, direct calls and known callbacks; metered calls and unsupported branches use the boxed runtime.

## Current mission · Tests written in Forma

**Why.** Programs are now written in Forma, but their tests are not. Each suite is a JavaScript file that builds cases, drives the interpreter and both backends itself, and compares results. The harness is larger than the code it tests, it is not type-checked against that code, and every new library adds another driver. `preludes/journeys.lisp` shows the alternative in miniature: a test is a name, an input and an expected value. This mission turns that into a testing library and one runner, and measures what it replaces.

**Rules for this mission.**

- `suite`, `test`, `expect`, `cases` and `property` are library definitions built on the L5 syntax operations. If one of them needs a new primitive, say which and why before adding it.
- A suite is a pure value. Running it yields a vector of results as data, so the same suite runs unchanged on the interpreter, Blood and Effect. Printing belongs to the runner.
- A failure names the authored file, line and column of the failing expectation and shows expected against actual. A type error in a test is a located check error, not a runtime failure.
- A missing external reference is an error. Nothing is ever skipped silently; a suite that ran zero expectations fails.

**TEST-1 steps**, each verified separately:

- [x] TEST-1a. [Capture the authored invocation](findings/tests-in-forma.md) as data during macro expansion.
- [x] TEST-1b. [Pure testing library](preludes/test.lisp) and journey adapter. `node bench/test-prelude.mjs` checks wrong values, offsets, authored diagnostics and empty groups.
- [x] TEST-1c. [Expense](examples/tests/expenses.lisp) and [money and calendar](examples/tests/money-days.lisp) suites. `node bench/test-prelude.mjs` detects a planted fault in each domain.

**Sketch, not a commitment.**

```lisp
(suite "money"
  (test "addition keeps the currency"
    (expect (add (usd 150) (usd 250)) => (usd 400)))
  (cases "rounding" [amount places rounded]
    [[(usd 1005) 1 (usd 1010)] [(usd 1004) 1 (usd 1000)]]
    (expect (round-to amount places) => rounded))
  (cases "matches the reference" [amount places]
    [[(usd 1005) 1] [(usd -1005) 1]]
    (agrees-with "reference/round" (round-to amount places))))
```

- [x] **TEST-1. A testing prelude.** [Pure suites and authored diagnostics](findings/tests-in-forma.md). The 20 journeys and all money and calendar comparisons pass. `node bench/test-prelude.mjs` verifies located failures and check errors.
- [ ] **TEST-2. One runner, three targets.** `./forma test FILE…` runs suites on the interpreter. `node scripts/test.mjs FILE…` compiles each file once per backend and runs the same suites on Blood and Effect through one generic host, then reports per target and fails on any disagreement between targets. Selecting by suite or test name is supported. **Accept:** the TEST-1 suites agree on all three targets; a fault planted in one backend's output is reported as a disagreement naming the target and the test; the runner is wired into the gate.
  - [x] TEST-2a. Interpreter runner with exact suite and test selection. `node bench/test-cli.mjs` checks the three files and failure exits.
  - [ ] TEST-2b. Compile and compare the same files on Blood and Effect, plant a backend fault and wire the runner into the gate.
- [ ] **TEST-3. External references.** `agrees-with NAME EXPR` compares a result with a reference the host supplies by name, as a live function or as a recorded table with a digest. Values cross as JSON. The report states which kind was used. **Accept:** one suite agrees with a JavaScript reference on all three targets; an unregistered name, a stale digest and a value JSON cannot represent each fail with a located message.
- [ ] **TEST-4. Properties.** `property NAME [x gen …] EXPR` with seeded generators for the built-in data and for user records, and shrinking to a small counterexample. The same seed produces the same cases on every target. **Accept:** three algebraic laws for money and for sets pass at 1,000 draws on all three targets; a planted violation is found and shrunk to a counterexample of stated minimal size; the seed in the report reproduces it.
- [ ] **TEST-5. What it replaced. Finding.** Port every JavaScript suite that only builds cases and compares results. Repeat the EV-10 fault matrix against the ported suites. Report lines of harness before and after, faults caught before and after, gate time before and after, and what still needs JavaScript and why. **Accept:** `findings/tests-in-forma.md` with those four comparisons; no ported suite catches fewer planted faults than the one it replaced.

## Next mission · A real program

**Why.** Every Forma program so far is under 50 lines, and the whole public library is 217. The task list stores each title as a vector of one-letter strings because there is no way to look inside a string. The type system is far ahead of the vocabulary. This mission writes one complete application and lets what it lacks decide what gets built next.

**The program: an expense desk.** A team states its expense policy in a small language. Expense lines arrive as text. Forma decides each one, explains why, and routes it to an approver. A reviewer works the queue in a window or a browser, edits a rule while the queue is open and sees which decisions move. The same decision function answers over HTTP.

**Rules for this mission.**

- Write the application first and stop at the first thing Forma cannot say. That gap becomes the next commit, in a library if a library can do it.
- A new Blood primitive needs a row in the gap ledger showing what a library version cost or why it was impossible. A new primitive is a language change: add its rule and fixtures to `SPEC.md` and pass them on native, Wasm and Python.
- Money is integer cents. The day is an input. Nothing reads a clock, a file or the network except through a host-supplied operation.
- Application code lives in `examples/expenses/`, reusable vocabulary in `preludes/`. Nothing in Blood may mention expenses.
- Keep every earlier gate passing. The lending example and the task list must keep working, and should get shorter where a new library replaces a workaround.

**Gap ledger.** Add a row each time the application needs something Forma lacks.

| Needed by | Capability | Supplied as | Blood lines | Forma lines | Note |
| --- | --- | --- | ---: | ---: | --- |
| DATA-1b | Canonicalize wide objects | Stable partitioning in `json.lisp` | 0 | 26 net | Insertion sorting 256 shuffled keys exhausted 384 MiB. Limit partition depth and keep small objects on the insertion path. |
| DATA-1b | Assemble escaped fragments without repeated prefix copies | `text-concat` | 24 | 1 | Quoting 28,820 scalars with `reduce` and `str` exhausted 384 MiB. A 128-scalar chunk accumulator also exhausted it because each iteration charges for the complete record. |
| APP-7 | Delimited records with located errors | `delimited.lisp` | 0 | 61 | One physical line per record, one-based scalar columns |
| APP-6a | Compile the money library | Standalone lowering of existing N1 `quot` | 7 | 0 | `emit-blood` rejected `money.lisp:52:13` |
| APP-5 | Typed policies with cross-references | Organization and expense macros | 0 | 64 | A typed declaration sees only its own arguments. The enclosing template checks sibling syntax; it cannot inspect a runtime organization value. |
| APP-4 | Render and validate submissions | Money and Gregorian date libraries | 0 | 105 | Checked cents, ISO weekdays, explicit epoch |
| APP-3 | Count and rank reasons by computed key | Dictionary, set and stable sort libraries | 0 | 61 | [Vector costs](findings/0013-keyed-collections.md); added lines include sequence helpers |
| APP-2, APP-7 | Inspect a submitted string | `text-chars` | 36 | 0 | `first`, `nth` and `count` reject strings; `str` only concatenates. Added lines include the standalone runtime. |
| DATA-1 | Decode `\u` escapes and compare arbitrary Unicode keys | `scalar-code`, `scalar-text` | 37 | 0 | Splitting, testing equality and joining cannot construct an unseen scalar. A lookup table would need 1,112,064 scalar entries, exceeding the default step budget just to traverse. |
| DATA-2 | Digest packaged UTF-8 data | `sha256` | 34 | 0 | `node bench/digest-cost.mjs --prefix`: 1 KiB exceeds the step budget in the message schedule alone, 1 MiB while splitting input, 16 MiB exceeds memory. |
| DATA-2 | Digest binary files | `sha256-bytes` | 31 net | 0 | A lone `ff` octet cannot be encoded as UTF-8. The same library message schedule still exceeds the step budget for 1 KiB. |
| DATA-2 | Read compressed binary streams | `inflate-raw` | 52 net | 0 | `node bench/inflate.mjs`: expanding overlapping distance-three copies with `conj` exhausts the default memory budget at 1,024 copied bytes before decoding any Huffman codes. |
| DATA-2 | Verify binary checksums | `crc32` | 16 net | 0 | `node bench/crc32.mjs`: emulating XOR with integer arithmetic exhausts default memory at 1,024 bytes. |
| APP-2, APP-4, APP-7 | Search, split and parse text | `preludes/text.lisp` | 0 | 105 | Twelve operations; [contracts and budget measurements](findings/0011-text.md). |
| APP-2 | Lowercase multilingual text without a locale | `preludes/unicode.lisp` | 0 | 34 + 439 generated | Unicode 16 mappings and case context in 128-scalar pages. |
| DATA-3 | Recognize canonical binary64 text | `canonical-number?` | 76 | 0 | `parse-int` accepts `9007199254740993` even though binary64 rounds it, and rejects `5e-324`. `text-chars` can check decimal syntax but the core provides no conversion from text to Float. The exact denominator of the smallest subnormal is 2^1074, beyond checked Int. |

**Items in order.** Starting point: the commit that adds this section.

- [x] **APP-1. Journeys before code.** [Scenario](examples/expenses/README.md) and [20 journeys](examples/expenses/journeys.lisp) cover approvals, rejections, absent and unknown receipts, exact limits, two reporting links, malformed input and an empty batch. `node examples/expenses/run.mjs` checked the data and reported 20 unimplemented.

- [x] **APP-2. Text. Finding.** [One new primitive](findings/0011-text.md) supports twelve operations in `preludes/text.lisp`. Positions count Unicode scalars. Invalid slices yield `None`. Task titles are strings.
  - [x] APP-2 follow-up. `node bench/unicode.mjs` verified `unicode-lower` on all 1,460 changed Unicode 16 scalars and 15 context probes on Wasm, Blood and Effect.
  - [x] APP-2a. [One primitive](findings/0011-text.md) exposes Unicode scalar values as a vector of strings. Six new D2 fixtures and standalone calls passed.
  - [x] APP-2b. All twelve operations in Forma, with [boundaries and cost](findings/0011-text.md). `node bench/text.mjs` passes 34 checks on three targets.
  - [x] APP-2c. Task search uses `index-of`; desktop input and both legacy workspace formats passed.

- [x] **UI-1. Render the application on a real canvas.** Blood's `start`, renderer and semantics now drive the [workspace](experiments/web/README.md). HTML comparison remains available. Limitations: a short list, one editable field, no general system icon renderer and no physical IME or screen-reader trial.

  - [x] UI-1a. Keep one surface per mounted preview. Invalidate its window on row changes. Chrome checks one open and the caret after each keystroke.
  - [x] UI-1b. Blood's web host owns input. `on` forwards `Toggle` and `Edit` to Forma. Only the invisible semantics mirror remains in canvas mode.
  - [x] UI-1c. Shared scene sets the foreground, hover, focus target and portable checkmark. Blood selects WebGPU or 2D. The full gate compares native rectangles and screenshot contrast.
  - [x] UI-1d. Chrome accessibility tree verified for names, roles, values and checked states. Tab order and simulated Japanese IME composition passed.
  - [x] UI-1e. `node experiments/web/shots.mjs` captures seven states in `build/shots/`. [README walkthrough](README.md#edit-a-running-forma-application) shows the initial task list and a live revision.

  **Accept:** in canvas mode no visible HTML control sits over the application and every pixel of it comes from the canvas; `verify-canvas.mjs` drives search, Backspace, Tab, Space, a pointer click, live reload, rejection and workspace resume through the canvas, and reads names and states from the accessibility tree; it samples rendered pixels and fails when any text is under 4.5 to 1 against its background, which fails on `7b70667`; typing three characters keeps focus and caret with no surface reopen, shown by a counter; the desktop and browser frames for the same model agree on control rectangles; the HTML preview stays as the comparison path; `gate.mjs --full` runs all of it; two screenshots are committed under `docs/` and shown in the README. Record what the canvas path still cannot do.

- [x] **EV-10. How strong are the generators? Finding.** [Fault matrix](findings/0012-generators.md) and [reach per 10,000](findings/generator-reach.md). Seven suites caught 13/20 at 100 draws each. Dedicated fixtures caught all seven survivors.

- [x] **APP-3. Keyed collections. Finding.** [Native and Wasm measurements](findings/0013-keyed-collections.md). Plain Forma dictionaries, sets and stable sorting suffice for the reason tally. Retained filter-based grouping and counts.

- [x] **APP-4. Money and days.** `python3 bench/money-days.py` passed 73,414 dates and 10,000 seeded amounts, invalid inputs, signed limits and whole percentages rounded half away from zero.

- [x] **APP-5. The policy language.** [Policy and org](examples/expenses/policy.lisp) export as `forma-data/v1`; `node bench/expense-policy.mjs` checks four located errors.

- [x] **APP-6a. Standalone checked division.** `node bench/aot-quot.mjs` checks signed results and N1 error sites for zero and overflow.

- [x] **APP-6b. Decisions with reasons.** [Pure decision function](examples/expenses/decide.lisp). `node examples/expenses/run.mjs --standalone` verified 20 identical reports across three targets and one isolated failure.

- [x] **APP-7. Import with located errors.** `node bench/expense-import.mjs` verified 32 records and eight located errors from 40 data lines on native and Wasm. `preludes/delimited.lisp` handles quoted fields and recovers at physical line boundaries.

- [ ] **LIVE-11. Workspaces for any data-only model.** As specified under [Later](#live--live-forma-development). Done here because APP-8 needs it. **Accept:** as written there, plus the expense desk model saves and restores with no host code specific to it.

- [ ] **LIVE-13. Canvas layout.** As specified under [Later](#live--live-forma-development). Done here because the review desk needs a queue longer than the 400×320 frame. **Accept:** as written there, with the pixel contrast check from UI-1 applied at both widths.

- [ ] **APP-8. The review desk.** A model-view-update application over the shared UI library: import a batch, list the queue with decision and reasons, search by text, filter by status and category, select a line, approve or reject with a note, and show totals by category and by approver. **Accept:** the same source runs through Blood UI on the desktop and in the browser; a scripted session covers every interaction on both; the workspace survives closing the process; the UI library gains only widgets a second application could use, each listed in the gap ledger.

- [ ] **APP-9. Edit a rule while the desk is open. Finding.** With a batch loaded, lower one category's limit in the running session. Report which definitions were reused, which lines changed decision and why, and undo. **Accept:** the edit rechecks the policy and its dependents without a full rebuild, shown by counters; the changed lines match a clean reload of the edited source; a policy edit that does not check leaves the queue untouched; the note says what a declaration edit costs compared with a function edit.

- [ ] **LIVE-12. Exploration as a library.** As specified under [Later](#live--live-forma-development). **Accept:** as written there, with the expense policy as the second domain: two policy revisions compared over stated bounds and over the imported sample, changed decisions listed with a minimal case first.

- [ ] **APP-10. One function, three doors.** Expose `decide` and batch import through the operations library as HTTP, RPC and MCP descriptions and as a standalone HTTP executable. Storage of submitted expenses is a service the host supplies. **Accept:** the same request gives the same response from the interpreter, Node and the executable; a test host replays a recorded journal with no storage present; a request the host has not granted is refused before any work.

- [ ] **APP-11. Ten thousand lines of expenses. Finding.** Generate a seeded batch of 10,000 lines and run import, decisions and totals. Record time, peak memory and logical budget on native and Wasm, and find the worst hot spot with a profile. **Accept:** fix the hot spot if the fix is general, or record why not; the note gives lines per second and states the largest batch that fits the default limits.

- [ ] **APP-12. What it took. Finding.** Write `findings/expense-desk.md`: lines of Forma in the application and in each library, primitives added with their justification, the completed gap ledger, what was awkward to write and what was pleasant, and an answer to RQ5. Update the README with a section on what you can build today, using this program as the example, and add the mission's commands to the gate. **Accept:** a reader can build and run the desk from the README with only the tools it names.

## Later

Tracks in default priority order. Items within a track are ordered.

### EV · Evidence you can trust

- [x] **EV-3. Fixture depth.** `node conformance/run.mjs --coverage` checks three successes and two rejections or boundaries per rule. All 192 fixtures passed on three implementations. Removing T2 failed the gate at fixture coverage.
- [x] **EV-5. Soundness by search. Finding.** [30,000 generated inputs](findings/0008-checked-failures.md) produced no unexpected runtime failures across the three checked targets.
- [x] **EV-6. Extend the generator.** Each feature passed two deterministic 10,000-program runs and shrank the planted bug to fewer than ten forms.
  - [x] EV-6a. Tagged types and `match` (T4, T7).
  - [x] EV-6b. Typeclasses (T5–T6, T9).
  - [x] EV-6c. Template macros (L2).
  - [x] EV-6d. Actions with local handlers (E1–E2).
- [x] **EV-7. Standalone agreement.** 51 generated executables agreed across 17 rule templates. The [standalone profile](bench/README.md#standalone-executables) now includes N1 division.
- [x] **EV-8. Clean-room implementation. Finding.** The [spec-only JavaScript implementation](findings/0009-first-contact.md) passed 171/192 on first contact. Addressed all 35 questions in the draft and added 15 fixtures.
- [x] **EV-9. Deterministic budgets. Finding.** [All 182 allowances](findings/0010-step-boundaries.md) agreed across native, Wasm and standalone. Exact costs remain implementation-defined across releases.

### CORE · A stated core

- [x] **CORE-2. Executable model.** The [independent checker and small-step evaluator](CORE.md#executable-model) agreed on all 10,000 EV-4 programs and 47 core fixture results or error categories.
- [x] **CORE-3. Resolve before evaluating.** Lower once to binding identities, core tags and origins. The evaluator, checker and emitters dispatch on tags. All 207 fixtures passed and the largest slowdown against `3308559` was 2.7%. Token mutation tests in `core.blood` cover direct, indirect, action and syntax operations.
  - [x] CORE-3a. Dispatch control forms, literals and direct scalar calls by core tag. All five Wasm workloads were within 2.3% of the preceding build after compilation finished.
  - [x] CORE-3b. Resolve built-in lookup and indirect calls, preserving lexical shadowing. The standalone test covers repeated references and shadowed names.
  - [x] CORE-3c. Resolve action and syntax operations and check all consumers for residual spelling-based dispatch.
- [ ] **CORE-4. Rows, stated. Finding.** Write the typing rules for open records and for effect rows with `has` and `without`. Test the principal-type claim in T1: for generated programs, every signature the checker accepts must be an instance of the inferred type. **Accept:** rules in `CORE.md`, a generator property, and a comparison with Rémy rows, scoped labels and Koka's effect rows.
- [ ] **CORE-5. Instance resolution terminates. Finding.** T10 and T11 claim each prerequisite is structurally smaller. Write the argument, relate it to the Paterson conditions, and try to break it with generated adversarial instance sets. **Accept:** a proof sketch or a counterexample fixed in the spec, plus the adversarial cases as fixtures.
- [ ] **CORE-6. Hygiene, stated. Finding.** L5 says introduced locals stay distinct from the caller's. State the guarantee precisely, including what template macros (L2) do and do not promise, and attack it: capture of a caller local, capture by a caller local, shadowed primitives, nested macro-generating macros. **Accept:** success and rejection fixtures for each attack and a paragraph in `SPEC.md` that matches observed behavior.
- [ ] **CORE-7. Stretch: mechanize.** State progress and preservation for the CORE-1 fragment in a proof assistant, after CORE-2 is stable. **Accept:** checked proofs, or a note on which lemma failed and what it says about the rules.

### MIN · Minimality experiments

Each item moves one feature out of Blood into a Forma library, or shows why it cannot move. Every one is a **Finding** and reports what MIN-1 reports. Keep the Blood path behind a flag until the library path passes, then delete it. Update the table after each.

| Date | Blood lines | Forma library lines | Core forms | Primitives |
| --- | ---: | ---: | ---: | ---: |
| 2026-12-24 (`b7f7cc0`) | 13,308 | 217 | 21 | 24 |
| 2026-12-24 (MIN-1, [retained](findings/0003-vector-library.md)) | 13,655 | 217 | 21 | 24 |
| 2026-12-24 (APP-2a, Unicode scalars) | 13,840 | 217 | 21 | 25 |
| 2026-12-24 (DATA-1b.1, scalar codes) | 14,333 | 660 | 21 | 27 |
| 2026-12-24 (DATA-2, SHA-256) | 14,364 | 914 | 21 | 28 |
| 2026-12-24 (DATA-3, binary64 text) | 14,443 | 1,387 | 21 | 29 |
| 2026-12-25 (DATA-1b, text-concat) | 14,467 | 1,385 | 21 | 30 |
| 2026-12-25 (DATA-1b, wide objects) | 14,467 | 1,411 | 21 | 30 |
| 2026-12-25 (BACK-2, raw record labels) | 14,467 | 1,411 | 21 | 30 |
| 2026-12-25 (DATA-2, byte vectors) | 14,498 | 1,449 | 21 | 31 |
| 2026-12-25 (DATA-2, raw DEFLATE) | 14,550 | 1,449 | 21 | 32 |
| 2026-12-25 (DATA-2, CRC-32) | 14,566 | 1,449 | 21 | 33 |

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
| Two targets | Source-free evaluation matched 141 fixture values and previously 10,000 generated programs; six Blood libraries passed nine host tests; 83,525 money/date comparisons and 45 Effect goldens passed; 115/159 programs matched on both targets | JSON: 183 printer outputs and 12 errors matched on both targets. Effect supports imported recursive JSON, lending, text, days and money; generic dictionary exports remain unsupported |
| Verification | `node scripts/gate.mjs --full` passed; both planted failures stopped at the intended stage | Hosted CI |
| Tests in Forma | `./forma test examples/tests/*.lisp` passed 34 checks. Ten negative controls and 83,525 independent money and date comparisons | Compiled runner and disagreement checks |
| Expense desk | 20 journeys passed on native, Wasm, standalone, generated Blood and Node; 10,000 seeded decisions matched across four modes (15 ms plain Blood); 10 ranked reasons, 73,414 dates, 10,000 amounts, four policy diagnostics and 32 imported records with eight errors | Workspaces and review |
| Reproducibility | Three README findings rerun from a fresh clone, including 125 uncached Blood tests | Verify on additional platforms |
| Core size | [CORE.md](CORE.md): 21 successful expression variants and 25 primitive names; [MIN-1](findings/0003-vector-library.md) retained three for D1 equality. [Executable model](CORE.md#executable-model): 10,000 generated programs agreed | Prove the pure fragment's properties and measure further library alternatives |
| Generated agreement | EV-4: 10,000 programs (7/20); [EV-5](findings/0008-checked-failures.md): 10,000 triples (7/20). [EV-10](findings/0012-generators.md): fractions measure faults caught at 100 draws per suite, 13/20 combined. EV-7: 51 standalone binaries outside the audit; four additional division cases | More result types; rules without generators |
| Generated features | Tagged and indexed match: 10,000 (5/20); classes: 10,000 (6/20); templates: 10,000 (6/20); actions: 10,000 (5/20) | [Unreached rule clauses](findings/generator-reach.md) |
| Live development | 33 shared cases, 16 deletion subsets, 24 permutations and [5,000 generated edits](findings/0002-generated-revisions.md) (12/20); 10,000 alternating edits under 32 MiB per engine; task heading reused 29 bindings and rechecked 2 | Full check every 30 edits; wider project changes |
| Libraries and UI | Twelve sequence checks, 34 text checks and 1,460 Unicode lowercase mappings; matching rectangles, Chrome accessibility tree, Tab order, IME protocol and seven captures | Scrolling and physical screen-reader testing |
| Workspace migration | Live and saved task upgrades, rejection, undo and redo in fresh Wasm; both Chrome buttons tested | One closed task schema transition with identical dependencies |
| V2 language draft | Native, Wasm, Python and relocated Python passed 232/232 across 27 rules. A1: 121 same, 2 different, 1 unchecked failure per Blood target. [First contact](findings/0009-first-contact.md): 171/192 on the earlier draft | Repeat the independent experiment after clarification. |
| Persistent collections | Interpreter and compiled vector and record forks share storage; generated parent indices and four budget boundaries verified | Physical allocation profiles and longer-lived snapshots |
| Execution budgets | [182 allowances](findings/0010-step-boundaries.md) across ten programs agreed on native, Wasm and standalone. Persistent sessions support wider cumulative allocations (LIVE-14). | Costs across releases remain implementation-defined |
| Types and macros | Nested instance patterns, ordered prerequisites, structural GADT refinement, existential packages, typed macros, structured syntax, nested quasiquotation and expansion traces | Multi-parameter superclasses and higher kinds beyond unary constructors |
| V1 checker audit | 53 matching types + 34 matching rejection categories + 6 reviewed changes across 93 fixtures | Cover v1 suites outside this sample. |
| Blood architecture | Structural type comparison, phase interface checks, structured diagnostics in embedding and LSP, tagged expression dispatch and standalone slots | Type grammar, binders and quoted syntax still use text. |
| Library lending | Two rules and 3/3 journeys; 3/42 changed accounts for book limit 5 → 4, minimal example replayed on Wasm | Independent implementation comparison |
| Native app delivery | 10 HTTP responses match native, Node and in-memory; 126 descriptor comparisons | Native persistent database integration, concurrent workers and deployment checks |

## Completed

- [x] **LIVE-14. Wide cumulative session budgets.** Allow logical memory and temporary allocation counts above 4 GiB independently of physical limits. Keep previous session requests valid. Verify wide and exhausted counts in the JavaScript and Python hosts.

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
- [x] Shared Forma task list and lamp rendered through [Blood UI on desktop](experiments/blood-ui/README.md) and [browser Wasm](experiments/web/README.md); Blood UI supports checked live replacement.
- [x] Browser workspace with checked source replacement, revision history, live model inspection and a per-app REPL.
- [x] Replace individual definitions with full rechecking, inspect types and compare source revisions in the browser REPL.
- [x] Add optional eager Forma vector functions for grouping, partitioning, flattening and frequency counts.
- [x] Track dependencies for incremental replacement (LIVE-1).

## Reproduce and update

After building the CLI and combined Wasm module as described in [README.md](README.md):

```sh
node scripts/gate.mjs --full
node bench/gate-failures.mjs
node bench/fuzz.mjs --seed 1 --count 10000
node bench/fuzz.mjs --model --seed 1 --count 10000
node bench/core-cases.mjs
node bench/fuzz.mjs --feature tagged --seed 1 --count 10000
node bench/fuzz.mjs --feature classes --seed 1 --count 10000
node bench/fuzz.mjs --feature templates --seed 1 --count 10000
node bench/fuzz.mjs --feature actions --seed 1 --count 10000
node bench/fuzz.mjs --standalone --seed 1 --count 51
node bench/step-sweep.mjs
node bench/standalone.mjs
node bench/soundness.mjs --seed 1 --count 10000
node bench/revise-fuzz.mjs --seed 1 --count 1000
node bench/revision-memory.mjs 10000
node bench/core-inventory.mjs
node bench/vector-library.mjs
node bench/compare.mjs --vector-library
node conformance/run.mjs
node conformance/run.mjs node conformance/blood.mjs native
node conformance/run.mjs python3 conformance/reference.py
node conformance/run.mjs --coverage
node bench/independent.mjs
node bench/first-contact.mjs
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
node examples/expenses/run.mjs
node bench/text.mjs
node bench/text-search.mjs
node bench/text-cost.mjs
./forma run examples/lending.lisp
./forma run examples/sequence.lisp
```

When behavior changes, update the relevant rule and fixtures, run the affected gates, record dated evidence in `MIGRATION.md` and update this scorecard. Reopen a gate on regression. Keep external verifier results distinct from Forma execution.
