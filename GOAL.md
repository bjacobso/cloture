# Cloture · Goals and work queue

**Goal:** Explore Forma from first principles in Blood. Cloture is the project; Forma is the language and CLI. Test each design choice by building something in Forma, comparing implementations and recording what the experiment shows.

**Thesis:** Forma libraries can own domain rules and tooling over a checked core that preserves source locations, type-directed conversions and cleanup. Test that boundary with [replacement experiments](findings/core-size.md), live revisions and independent implementations of the portable rules.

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

**Where we are.** The [overview](findings/overview.md) summarizes the first four questions. The queue is complete through WRITE-5. [Needs a decision](#needs-a-decision) lists the remaining choices.

## The loop

**Start or resume with this prompt:**

> Read `GOAL.md` and the latest evidence in `MIGRATION.md`. Take the first unchecked item in “Current mission”, top to bottom, unless I name an item ID; when it is complete, do the same in “Next mission”. Follow “Each iteration” exactly. When the item is checked off, continue with the next one. When the mission is complete, continue into “Later” in track order. Do not stop to ask about routine implementation decisions. If an item is blocked, record the blocker under it and move to the next unblocked item. Stop only when the queue is empty, every remaining item is blocked, or an item under “Needs a decision” is the only way forward. Preserve the original Forma checkout.

> Close stdin for non-interactive commands and their children (`< /dev/null` or `stdin: ignore`). Pass deliberate payloads as finite input and enable non-interactive options on tools that prompt. Use short timeouts except for gates and long builds, with a 60-minute maximum per command. After 15 silent minutes check for a wait on input before continuing. Investigate timeouts before retrying.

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
- [x] **TEST-2. One runner, three targets.** [Commands and selection](README.md#run-forma-tests). All 34 results matched across the interpreter, Blood and Effect.
  - [x] TEST-2a. Interpreter runner with exact suite and test selection. `node bench/test-cli.mjs` checks the three files and failure exits.
  - [x] TEST-2b. The full gate runs the compiled suites and `node bench/test-targets.mjs`, which caught a generated Effect fault at `arithmetic / sum`.
- [x] **TEST-3. External references.** [Live functions and recorded tables](README.md#external-reference-checks) agreed on three targets. `node bench/test-references.mjs` verifies wrong answers and located registry, digest and JSON errors.
- [x] **TEST-4. Properties.** [Seeded properties](README.md#seeded-properties). Six money and set laws passed at 1,000 draws each on three targets. Seed 73 reproduced the [minimum failing point](findings/tests-in-forma.md#property-search-and-shrinking).
- [x] **TEST-5. What it replaced. Finding.** [Comparison and limitations](findings/tests-in-forma.md#which-javascript-comparisons-moved). Three Wasm suites caught 11/20 faults, previously 10/20. No lost detections. JavaScript fell by 27 lines and total source grew by 24.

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
| APP-11 | Decode decimal digits without a vector scan | `parse-int` uses the existing `scalar-code` | 0 | −1 net | [Measured on the seeded batch](findings/0018-expense-batch.md) |
| APP-10 | Commit a submitted request before replying | Optional HTTP journal sink and file host | 55 net | 26 | Effect libraries also needed service declarations. No new primitive. |
| APP-8 | Load modules, import a file and persist a desktop model | Desktop host options and session tokens | 49 net | 0 | Reused heading, field and toggle. No new widget or language primitive. |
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

- [x] **LIVE-11. Workspaces for any data-only model.** [Checked workspace v3](experiments/web/README.md#checked-data-models). Lending and review restored in a new process, including 32 expenses and eight errors.

- [x] **LIVE-13. Canvas layout.** [Blood UI scrolling](experiments/web/README.md) verified with 19 tasks at 390 and 780 CSS pixels. Minimum sampled contrast in those views: 16.12:1.

- [x] **APP-8. The review desk.** The same [Forma source](examples/expenses/review.lisp) runs on both Blood UI hosts. Both scripts cover import, decisions and reasons, search, filters, selection, approval and rejection with notes, totals by category and approver, and resume. No new widget.

  - [x] APP-8a. [Shared review model](examples/expenses/review.lisp) and event replay on the imported batch.
  - [x] APP-8b. Browser file import and [scripted Blood UI review](experiments/web/verify-review.mjs), including reload.
  - [x] APP-8c. [Native review](experiments/blood-ui/README.md#review-desk) restored both notes and choices after process exit.

- [x] **APP-9. Edit a rule while the desk is open. Finding.** [Lowering the meal limit](findings/0017-live-policy.md) changed ten decisions, reused 49 definitions after APP-10 and rechecked six. Clean reload, invalid edit rollback and undo passed. Editing the imported declaration still rebuilds 14 modules.

- [x] **LIVE-12. Exploration as a library.** [Bounded comparisons](examples/expenses/README.md#compare-rules-over-finite-inputs): 4/20 expense grid statuses and 10/32 sample statuses changed. First differences at 1,501 and 1,700 cents respectively.

- [x] **APP-10. One function, three doors.** [HTTP, RPC and MCP descriptors](examples/expenses/api.lisp) and a [standalone HTTP host](examples/expenses/README.md#submit-and-import-over-http). Wasm, generated Effect and native HTTP agreed on import and three submissions. Offline replay, denied grants and failed storage tested.

- [x] **APP-11. Ten thousand lines of expenses. Finding.** [Seeded import, decisions and totals](findings/0018-expense-batch.md) matched across hosts. Replacing decimal digit searches raised the default single-call prefix from 60 to 67. All 10,000 ran in 25-record chunks.

- [x] **APP-12. What it took. Finding.** [Desk inventory and RQ5](findings/expense-desk.md): 399 application lines plus 582 library lines, one new primitive. [Run the desk](README.md#what-you-can-build-today) on desktop or web. The full gate includes the mission checks.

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
- [x] **CORE-4. Rows, stated. Finding.** [Rules](CORE.md#open-records-and-effect-rows) and [6,000 signature checks](findings/0019-rows.md). All 2,820 accepted ground signatures specialized the inferred scheme.
- [x] **CORE-5. Instance resolution terminates. Finding.** [Structural descent](findings/0020-instance-descent.md) through recursive classes. 150 generated resolutions passed and 57 bad prerequisites failed. Mutual descent and reconstruction fixtures passed on all three interpreters.
- [x] **CORE-6. Hygiene, stated. Finding.** [Eight scope probes](findings/0021-hygiene.md) exposed five Python discrepancies. Fixed the reference and qualified all 270 fixtures on native, Wasm and Python.
- [x] **CORE-7. Stretch: mechanize.** [Lean statements and failed GROUP lemma](findings/0022-core-safety.md). Checked D2 lookup safety and a counterexample to inductive closure typing. General proof open.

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
| 2026-12-28 (MIN-2, retained) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-3, retained) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-4, retained) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-5, retained) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-6, derived explicitly) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-7, experimental elaboration) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-8, retained) | 14,707 | 1,594 | 21 | 33 |
| 2026-12-28 (MIN-9, OpenAPI grouping) | 14,707 | 1,607 | 21 | 33 |
| 2026-12-28 (MIN-10, synthesis) | 14,707 | 1,607 | 21 | 33 |

- [x] **MIN-2. `do!`.** [Sequencing macro](findings/0023-sequencing.md) passed six small cases but exhausted expansion depth on twenty bindings.
  - [x] **MIN-2a. Stateless Wasm checking.** Guard descending linear stack frames. The 40-pair `do!` reports the physical stack limit in checked modes and a following call succeeds.
- [x] **MIN-3. `with-resource`.** [Specialized catch and sequencing](findings/0024-resources.md) preserved E2 release order and typed precedence but skipped cleanup on a runtime diagnostic. Keep the scope operation.
- [x] **MIN-4. `effect` and `await`.** [L5 transformation](findings/0025-direct.md) matched nine examples. The stock spelling lowers before macro expansion and rebuilt calls lose the authored operation site.
- [x] **MIN-5. `Optional` and `Nullable`.** [Explicit tagged values](findings/0026-optional.md) matched six consumers. Retain contextual conversion for T3 and use explicit constructors when erasure agreement matters.
- [x] **MIN-6. `form` and `macro` typed slots.** [Derived declaration](findings/0027-forms.md) passed seven reauthored cases. The extra expansion frame precludes transparent replacement.
- [x] **MIN-7. Typeclasses as elaboration.** [Explicit dictionaries](findings/0028-dictionaries.md) matched all six accepted T5–T6 fixtures. Five failed before translation. Manual dictionary choice can distinguish two vector instances.
- [x] **MIN-8. Handlers.** [Implicit resumption](findings/0029-handlers.md): success continues once, typed failure skips the continuation. Replacing requests with calls loses request accounting.
- [x] **MIN-9. Reauthor an elaborator.** [OpenAPI response grouping](findings/0030-response-groups.md) moved from JavaScript into Forma. Generated client and schema bytes matched the original example.
- [x] **MIN-10. Synthesis.** [Core size](findings/core-size.md) reviews nine experiments and revises the thesis. The inventory is an upper bound.

### LIVE · Live Forma development

- [x] **LIVE-11. Workspaces for any data-only model.** `node experiments/web/model-snapshots.mjs` verifies checked initializer contracts, named rejection of functions and handles, rollback and subsequent events. Grants require fresh consent.
- [x] **LIVE-12. Exploration as a library.** [Ordered finite comparisons](preludes/explore.lisp) shared by lending and expenses. `node bench/lending.mjs` still reports 3/42, with the same minimal witness.
- [x] **LIVE-13. Canvas layout.** `node experiments/web/verify-canvas.mjs --serve` checked scrolling, width, pixels, roles, names and state at the end of a long list. No physical screen-reader trial.
- [x] **LIVE-8. Debugger.** `node bench/debug.mjs` paused inside `view` → filter callback → `matches` on native and Wasm. Both exposed `query` and `task` and resumed to the uninterrupted view. [One-shot breakpoints](EMBEDDING.md#pause-a-pure-call) require an in-process native session.

### SPEC · Specification profiles

- [x] **SPEC-1. Unchecked evaluation profile.** [Unchecked v1](SPEC.md#unchecked-profile--forma-uncheckedv1) passed 148 erasure observations and 20 dynamic cases on native, Wasm and Python.
- [x] **SPEC-2. Multi-file projects.** [Project v1](SPEC.md#project-profile--forma-projectv1) matched 15 bundles on native, Wasm and independent Python, including private names, aliases, cycles, missing files and shared dependencies.
- [x] **SPEC-3. Host data.** [Host data profile](SPEC.md#host-data-profile--forma-datav1): ten direct calls on native and Wasm, checked IR and schema round trips, malformed envelopes and rejected non-data values.
- [x] **SPEC-4. Authority, cancellation and replay.** [Authority profile](SPEC.md#authority-cancellation-and-replay-profile) checks preflight, offline replay, changed sites, typed failures, malformed journals and masked cleanup.
- [x] **SPEC-5. Revisions and workspaces.** [Revision profile](SPEC.md#revisions-and-workspaces-profile) includes reuse reports, ten native and Wasm observations and a portable v3 counter snapshot.
- [x] **SPEC-6. Boundaries.** [Session fixtures](conformance/boundaries.mjs) verify Unicode byte spans, expansion frames, 28 type variables and recursive callback row obligations.
- [x] **SPEC-7. Freeze an edition.** [Forma 2.0 review](findings/forma-2.0.md) accounts for 21 first-contact misses, extension boundaries and compatibility. The checked corpus is frozen.

### HOST · Hosts and delivery

- [x] **HOST-1.** [Worker mappings](native/README.md#measuring-isolated-worker-mappings) by operation, 32 temporary and retained forks, and two revision checkpoints. Wide records exhausted the 128 MiB cap.
- [x] **HOST-2a. Native cancellation.** `Session.cancel()` interrupts active calls and loads in both worker modes. Rollback, retry and independent peers passed.
- [x] **HOST-2b. Concurrent MCP cancellation.** [Stdio test](bench/mcp-cancel.py) cancelled live tools with numeric and text IDs and retried on the same connection.
- [x] **HOST-2c. Compiled data contracts.** [Nullable contracts](bench/linked-data.mjs) passed 18 HTTP/RPC/MCP cases. Escaping local failure payloads must also be host data.
- [x] **HOST-3.** [SQLite contacts](HOSTS.md#sqlite-contacts-executable) packages the Wasm session into one Node 24 executable script. Verified grants, create, pair rollback, restart, read-back and two migration versions.
- [x] **HOST-4.** [Structured origins](CORE-FORMAT.md#origin-representation) pass source IDs through generation and store typed macro locations. The wire format still renders strings.
- [x] **HOST-5.** [Independent Python policy](bench/lending-reference.py) matched native and Wasm on 126 decisions and three journeys.
- [x] **HOST-6.** [Forma banners](experiments/blood-ui/README.md#verify) changed layout on desktop and web. Verified desktop input and window closure on success and error.

### WRITE · Making it legible

- [x] **WRITE-1. Related work.** [Four comparisons](RELATED.md) link primary sources to CORE, MIN, EV and LIVE experiments.
- [x] **WRITE-3. Reader's path.** [Native lending quick start](README.md#reproduce-the-lending-result) and REPL verified from a public shallow clone.
- [x] **WRITE-4. Continuous integration.** [Push workflow](.github/workflows/gate.yml) runs EV-1 and the README check with the public macOS Blood 0.0.19 archive.
- [x] **WRITE-5. Overview draft.** [Four research questions](findings/overview.md) with evidence, limitations and reproduction commands.

### Needs a decision

The loop does not act on these. It may add evidence under an item.

- **V1 parity.** [Section 3](#3-what-remains-from-typescripteffect) is parked. Higher kinds, multi-parameter superclasses, typed holes, linear use and information-flow analysis return to the queue only with a concrete application that needs them. Confirm, or name the ones to keep.
- **Backends.** Which of interpreter, Wasm and standalone compilation are first-class, and whether the v1 bytecode VM is retired.
- **Old documents.** Whether `PORTING.md` and the v1 audit stay in this repository, since both need a checkout readers do not have.

## Scorecard · 2026-12-28

Each row measures a different obligation. There is no aggregate migration percentage.

| Gate | Evidence | Remaining work |
| --- | --- | --- |
| Research context | [Four comparisons](RELATED.md) and [answers to RQ1–4](findings/overview.md) | Lower bound, general migration and a fresh specification trial remain open |
| Two targets | Source-free evaluation matched 141 fixture values and previously 10,000 generated programs; six Blood libraries passed nine host tests; 83,525 money/date comparisons and 45 Effect goldens passed; 115/159 programs matched on both targets | JSON: 183 printer outputs and 12 errors matched on both targets. Effect supports imported recursive JSON, lending, text, days and money; generic dictionary exports remain unsupported |
| Verification | `node scripts/gate.mjs --full` passed; both planted failures stopped at the intended stage. [Hosted standard gate](https://github.com/bjacobso/cloture/actions/workflows/gate.yml) | Extended checks run locally |
| Tests in Forma | 34 checks, three reference cases and 11 properties agree on three targets. Three Wasm ports caught 11/20 faults, previously 10/20 | Structured displays in Effect; decimal report cost |
| Expense desk | [981 Forma lines including libraries](findings/expense-desk.md); 20 journeys across five modes; both UIs restored reviews; three service hosts agreed; 10,000 seeded lines at 2,934 native and 1,233 Wasm lines/s | 67 seeded lines per call; file storage lacks crash recovery |
| Reproducibility | Three README findings rerun from a fresh clone; [quick start](bench/quick-start.mjs), standard gate and lending replay repeated at `32e153a` | Verify on additional platforms |
| Core size | [Nine experiments](findings/core-size.md), 21 expression variants and 33 primitives. [Lean](findings/0022-core-safety.md) checked integer vector lookup. [Structured origins](CORE-FORMAT.md#origin-representation) preserved 148 exported fixture graphs. | No lower bound. General safety proof needs a recursive heap invariant |
| Generated agreement | EV-4: 10,000 programs (7/20); [EV-5](findings/0008-checked-failures.md): 10,000 triples (7/20). [EV-10](findings/0012-generators.md): fractions measure faults caught at 100 draws per suite, 13/20 combined. EV-7: 51 standalone binaries outside the audit; four additional division cases | More result types; rules without generators |
| Generated features | Tagged and indexed match: 10,000 (5/20); classes: 10,000 (6/20); templates: 10,000 (6/20); actions: 10,000 (5/20) | [Unreached rule clauses](findings/generator-reach.md) |
| Live development | 33 shared cases, 16 deletion subsets, 24 permutations and [5,000 generated edits](findings/0002-generated-revisions.md) (12/20); 10,000 alternating edits under 32 MiB per engine; [two locals inspected on both engines](EMBEDDING.md#pause-a-pure-call) | Full check every 30 edits; one breakpoint per pure call; isolated native debugging unavailable |
| Libraries and UI | Twelve sequence checks, 38 text checks and 1,460 Unicode lowercase mappings; matching rectangles, 22-point banner shift, window closure, Chrome accessibility tree, Tab order, IME protocol and 19 scrolling tasks at two widths | Physical screen-reader testing and GPU leak checks |
| Workspace migration | V3 restores [counter](conformance/counter.workspace.json), lending and review against checked initializer types. Live and saved task upgrades, rollback, undo and redo passed | Migration edges support one task schema transition with identical dependencies |
| [Forma 2.0](findings/forma-2.0.md) | Native, Wasm, Python and relocated Python passed 270/270 across 27 rules. Unchecked v1: 168/168; project v1: 15/15 on three targets. [Session boundaries](SPEC.md#session-boundary-profile) passed on Wasm. [First contact](findings/0009-first-contact.md): 171/192 on the earlier draft | Imported macros and types are outside project v1. Repeat the independent experiment after clarification. |
| Persistent collections | Interpreter and compiled forks share storage. [32 retained forks](bench/allocations.py) used 9,551,872 mapped bytes for vectors and 20,070,400 for records | Includes checker and session costs. A 48-field run exhausted 128 MiB. |
| Execution budgets | [182 allowances](findings/0010-step-boundaries.md) agreed across native, Wasm and standalone. Wide allocations and [in-flight native cancellation](bench/native.py) passed. | Costs across releases remain implementation-defined; short requests may finish before cancellation. |
| Types and macros | [6,000 row signature checks](findings/0019-rows.md), [207 instance tests](findings/0020-instance-descent.md), [dictionary elaboration](findings/0028-dictionaries.md), [six explicit absence cases](findings/0026-optional.md), [seven derived forms](findings/0027-forms.md) and [eight scope probes](findings/0021-hygiene.md) | Multi-method dictionary translation, polymorphic row signatures and higher kinds beyond unary constructors |
| V1 checker audit | 53 matching types + 34 matching rejection categories + 6 reviewed changes across 93 fixtures | Cover v1 suites outside this sample. |
| Blood architecture | Structural type comparison, phase interface checks, structured diagnostics in embedding and LSP, tagged expression dispatch and standalone slots | Type grammar, binders and quoted syntax still use text. |
| Library lending | [126 independent comparisons](bench/lending-independent.mjs), 3/3 journeys; 3/42 changed accounts for book limit 5 → 4, minimal example replayed on Wasm | Bounded grid, two collections |
| App delivery | 10 HTTP responses match native, Node and in-memory; 126 descriptor comparisons; [18 nullable cases](bench/linked-data.mjs); [OpenAPI grouping in Forma](findings/0030-response-groups.md); [host data](conformance/host-data.mjs), [replay](conformance/authority.mjs), [MCP cancellation](bench/mcp-cancel.py) and [SQLite restart](bench/contacts.mjs) | SQLite requires Node 24. Native database integration, concurrent workers and deployment checks remain open. |

## Completed

- [x] **LIVE-14. Wide cumulative session budgets.** Allow logical memory and temporary allocation counts above 4 GiB independently of physical limits. Keep previous session requests valid. Verify wide and exhausted counts in the JavaScript and Python hosts.

### Live Forma development · 2026-12-24

Each item lists what was verified and the limit that a queue item now addresses.

- [x] **LIVE-1. Incremental definition replacement** (`8efb7ba`, `b7f7cc0`). `revise` and the REPL recheck a changed function and its transitive callers transactionally; eight shared cases match fresh native and Wasm sessions. Limits: unsigned function files only, old syntax retained → LIVE-9, LIVE-2, LIVE-10.
- [x] **LIVE-3. Projects and reusable libraries** (`e27cb84`). Explicit source bundles link in native and Wasm sessions; the browser loads `preludes/sequence.lisp` through its exports. Limit: a project edit rebuilds the graph → LIVE-9.
- [x] **LIVE-4. Portable workspaces** (`782623c`). Versioned snapshots restore atomically in a fresh Wasm process; corrupt and mismatched snapshots are rejected. LIVE-11 extends snapshots to session data. Grants are never restored.
- [x] **LIVE-6. Shared native and browser UI** (`de1646e`). The Blood UI scene renders on canvas with native HTML inputs; headless Chrome verifies search, selection, reload and rejection. LIVE-13 adds scrolling and responsive width.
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
node bench/row-instances.mjs
node bench/instance-descent.mjs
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
python3 bench/allocations.py
node bench/core-inventory.mjs
node bench/vector-library.mjs
node bench/compare.mjs --vector-library
node conformance/run.mjs
node conformance/run.mjs node conformance/blood.mjs native
node conformance/run.mjs python3 conformance/reference.py
node conformance/run.mjs --coverage
node conformance/run.mjs --unchecked
node conformance/projects.mjs
node bench/end-to-end.mjs
node conformance/host-data.mjs
node conformance/authority.mjs
node conformance/revisions.mjs
node conformance/boundaries.mjs
node conformance/edition.mjs
node bench/independent.mjs
node bench/first-contact.mjs
node bench/compare.mjs ../forma-lang
node bench/check.mjs ../forma-lang
node bench/expansion.mjs ../forma-lang
node bench/core-export.mjs
node bench/session-sharing.mjs
node bench/sessions.mjs
python3 bench/native.py
python3 bench/native.py NativeSessions.test_cancel_in_flight
python3 bench/mcp-cancel.py
node bench/http.mjs
node bench/linked-data.mjs
node scripts/build-contacts.mjs
node bench/contacts.mjs
node bench/parity.mjs ../forma-lang --wasm
./forma emit-json examples/lending.lisp
node bench/quick-start.mjs
node bench/aot-domain.mjs
node experiments/web/verify.mjs
node experiments/web/snapshots.mjs
node bench/lending.mjs
node bench/lending-independent.mjs
node examples/expenses/run.mjs
node examples/expenses/review.mjs
node examples/expenses/edit-rule.mjs
node examples/expenses/explore.mjs
node bench/expense-targets.mjs
node examples/expenses/service.mjs
node bench/expense-speed.mjs
node bench/expense-batch.mjs
python3 bench/money-days.py
node bench/keyed.mjs
node bench/text.mjs
node bench/text-search.mjs
node bench/text-cost.mjs
./forma run examples/lending.lisp
./forma run examples/sequence.lisp
```

When behavior changes, update the relevant rule and fixtures, run the affected gates, record dated evidence in `MIGRATION.md` and update this scorecard. Reopen a gate on regression. Keep external verifier results distinct from Forma execution.
