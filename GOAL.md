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
| RQ5 · Is it enough for a real program? | A complete application of about 1,000 lines can be written in Forma, with every missing capability supplied by a library or by a primitive whose need is shown. | APP |

**Where we are.** The five live development milestones passed on 2026-12-24 (`8efb7ba` to `b7f7cc0`); see [Completed](#completed). They work on hand-written cases and narrow inputs. The next batch replaces hand-written confidence with generated evidence, writes the core down, and widens live editing past its current limits.

## The loop

**Start or resume with this prompt:**

> Read `GOAL.md` and the latest evidence in `MIGRATION.md`. Take the first unchecked item in “Next mission”, top to bottom, unless I name an item ID. Follow “Each iteration” exactly. When the item is checked off, continue with the next one. When the mission is complete, continue into “Later” in track order. Do not stop to ask about routine implementation decisions. If an item is blocked, record the blocker under it and move to the next unblocked item. Stop only when the queue is empty, every remaining item is blocked, or an item under “Needs a decision” is the only way forward. Preserve the original Forma checkout.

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
| APP-2, APP-7 | Inspect a submitted string | `text-chars` | 36 | 0 | `first`, `nth` and `count` reject strings; `str` only concatenates. Added lines include the standalone runtime. |
| APP-2, APP-4, APP-7 | Search, split and parse text | `preludes/text.lisp` | 0 | 105 | Twelve operations; [contracts and budget measurements](findings/0011-text.md). |

**Items in order.** Starting point: the commit that adds this section.

- [x] **APP-1. Journeys before code.** [Scenario](examples/expenses/README.md) and [20 journeys](examples/expenses/journeys.lisp) cover approvals, rejections, absent and unknown receipts, exact limits, two reporting links, malformed input and an empty batch. `node examples/expenses/run.mjs` checked the data and reported 20 unimplemented.

- [x] **APP-2. Text. Finding.** [One new primitive](findings/0011-text.md) supports twelve operations in `preludes/text.lisp`. Positions count Unicode scalars. Invalid slices yield `None`. Task titles are strings.
  - [x] APP-2a. [One primitive](findings/0011-text.md) exposes Unicode scalar values as a vector of strings. Six new D2 fixtures and standalone calls passed.
  - [x] APP-2b. All twelve operations in Forma, with [boundaries and cost](findings/0011-text.md). `node bench/text.mjs` passes 34 checks on three targets.
  - [x] APP-2c. Task search uses `index-of`; desktop input and both legacy workspace formats passed.

- [ ] **UI-1. Render the application on a real canvas.** The Blood UI preview is a hybrid. `experiments/web/canvas.mjs` paints four strings of text on a 2D canvas and lays native HTML search and checkbox inputs over the scene's rectangles; `read_surface_rows` reopens the surface on every view and `on` discards the surface's messages. Labels are painted `#f4f4f5` on a white card and cannot be read, and `verify-canvas.mjs` passes because it counts `fillText` calls. Blood's own web host (`build/scene/host.js`, `start`, `renderer`, `semantics`) already renders a surface on canvas, takes pointer, keyboard and text input, and mirrors controls into an accessibility tree. Use it.

  - [ ] UI-1a. Keep one surface for the life of the application. Update its rows without reopening it, so focus, caret, hover and animation survive a Forma update.
  - [ ] UI-1b. Let the surface own input. Pointer, keyboard and text entry go to the canvas host; `on` forwards `Toggle` and `Edit` to the page, which calls the Forma `update` and returns the new view. Remove the overlaid HTML inputs from the canvas path.
  - [ ] UI-1c. Draw every control on the canvas: field, caret and selection, checkbox, focus ring, hover. Fix the label color at its source in the shared scene, on desktop too if it has the same fault. Use the GPU renderer where available and the 2D path otherwise.
  - [ ] UI-1d. Accessibility comes from the host's semantics layer, not from visible HTML: every control has a role, a name and a state, Tab order follows layout, and text entry works with an input method editor.
  - [ ] UI-1e. Add `experiments/web/shots.mjs`, capturing the task list, a search and toggle, a live edit with `:changes`, a rejected edit, the HTML preview and the lamp into `build/shots/`.

  **Accept:** in canvas mode no visible HTML control sits over the application and every pixel of it comes from the canvas; `verify-canvas.mjs` drives search, Backspace, Tab, Space, a pointer click, live reload, rejection and workspace resume through the canvas, and reads names and states from the accessibility tree; it samples rendered pixels and fails when any text is under 4.5 to 1 against its background, which fails on `7b70667`; typing three characters keeps focus and caret with no surface reopen, shown by a counter; the desktop and browser frames for the same model agree on control rectangles; the HTML preview stays as the comparison path; `gate.mjs --full` runs all of it; two screenshots are committed under `docs/` and shown in the README. Record what the canvas path still cannot do.

- [ ] **EV-10. How strong are the generators? Finding.** The generators are about 100 lines each and several landed minutes apart, so their reach is unmeasured. For `fuzz.mjs`, `soundness.mjs`, `revise-fuzz.mjs` and each EV-6 suite, report distinct programs per 10,000, the distribution of program size and depth, and which sentences of each covered rule a generated program can and cannot reach. Then plant 20 single-line faults across the reader, checker, evaluator and revision code, one at a time, and record which suites catch each. **Accept:** a table of faults against suites; every fault no suite catches gets either a generator extension that catches it or a hand-written fixture; the scorecard states the caught fraction beside each generated count.

- [ ] **APP-3. Keyed collections. Finding.** Records have literal keys only. Write `preludes/dict.lisp` and `preludes/set.lisp` with keys computed at run time (`dict-get`, `dict-put`, `dict-remove`, `dict-keys`, `dict-merge-with`, membership, union) and `sort-by` in `preludes/sequence.lisp`, first as plain Forma over vectors. Measure them at 10, 1,000 and 100,000 entries on native and Wasm with time and logical budget. Only then decide whether a primitive is justified. **Accept:** the types infer without annotations at use sites; the measurements are in the note; `group-by` and `frequencies` in the sequence library are rebuilt on the dictionary if that is faster.

- [ ] **APP-4. Money and days.** `preludes/money.lisp`: cents to and from text such as `1,234.50`, rejection of malformed amounts as data, sums and percentages with stated rounding. `preludes/days.lisp`: a day number to and from `YYYY-MM-DD`, validity including leap years, difference in days, day of week. **Accept:** round trips over every day from 1900 to 2100 and 10,000 seeded amounts; overflow near the 64-bit limit is reported, not wrapped.

- [ ] **APP-5. The policy language.** `preludes/expenses.lisp` defines declarations for a category with a per-line limit, a receipt threshold, a monthly cap and an approval rule. A separate `preludes/org.lisp` defines people, roles and reporting lines. A policy refers to roles declared in the org library. **Accept:** `examples/expenses/policy.lisp` reads as policy with no helper code in it; a wrong type, an unknown role and a duplicate category are each rejected at the argument the author wrote, shown by an expansion trace; `./forma emit-json` exports the policy and org as `forma-data/v1`; the gap ledger records anything the `form` and `macro` system could not express.

- [ ] **APP-6. Decisions with reasons.** A pure `decide` takes the policy, org, an expense, the month's prior totals and the day, and returns the decision, every reason that applied, the next approver and the updated totals. A missing fact is reported as missing. **Accept:** all APP-1 journeys pass with identical reports from the native interpreter, Wasm and a standalone executable; changing one expected value fails exactly one case and exits nonzero; `decide` has an explicit signature and no effects in its type.

- [ ] **APP-7. Import with located errors.** Parse delimited expense text (quoted fields, embedded separators, blank lines, a header row) into typed records using APP-2 and APP-4. A bad row yields an error value carrying its line, column and reason, and does not stop the batch. **Accept:** a 40-line sample with eight deliberately bad rows produces 32 records and eight located errors; the parser is a reusable `preludes/delimited.lisp` with no expense vocabulary in it.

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
- [x] **EV-7. Standalone agreement.** 51 generated executables agreed across 17 rule templates. The [standalone profile](bench/README.md#standalone-executables) lists the unsupported `quot` operation and rules without templates.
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
- [ ] **HOST-7. An Effect backend. Finding.** The original Forma elaborated programs into Effect in TypeScript. This version interprets, or compiles to Blood, and runs its own action runtime. Emit a checked Forma module as a TypeScript module in which each Forma action is an Effect value with its failures and requirements in the Effect type, so it composes with existing Effect code. Start with `examples/direct-effects.lisp` and `examples/handlers.lisp`. **Accept:** generated code type-checks under `tsc --strict`; results and failure outcomes match the interpreter for the E1 and E2 fixtures; the note says which Forma features have no faithful Effect encoding.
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
| Expense desk | 20 typed journeys exported as portable data | Decisions and import still unimplemented |
| Reproducibility | Three README findings rerun from a fresh clone, including 125 uncached Blood tests | Verify on additional platforms |
| Core size | [CORE.md](CORE.md): 21 successful expression variants and 25 primitive names; [MIN-1](findings/0003-vector-library.md) retained three for D1 equality. [Executable model](CORE.md#executable-model): 10,000 generated programs agreed | Prove the pure fragment's properties and measure further library alternatives |
| Generated agreement | EV-4: 1,000 per rule for R1, B1–2, N1, D1–2, T1–4; planted arithmetic bug reduced to one call. [EV-5](findings/0008-checked-failures.md): 10,000 mutations rejected, 10,000 allowed runtime errors. EV-7: 51 standalone binaries across 17 rules | More result types; standalone `quot`; rules without generators |
| Generated features | Tagged choices and indexed match: 10,000 (5,000 each T4 and T7); typeclasses: 10,000 (3,334 T5, 3,333 each T6 and T9); template macros: 10,000 L2; local actions: 10,000 (5,000 each E1 and E2) | More varied declarations and host interactions |
| Live development | 33 shared cases, 16 deletion subsets, 24 permutations and [5,000 generated edits](findings/0002-generated-revisions.md); 10,000 alternating edits under 32 MiB per engine; task heading reused 29 bindings and rechecked 2 | Full check every 30 edits; wider project changes |
| Libraries and UI | Twelve sequence checks and 34 text checks; task search on string titles; Blood UI desktop and Chrome canvas input and reload verified | Scrolling, responsive layout and screen-reader testing |
| Workspace migration | Live and saved task upgrades, rejection, undo and redo in fresh Wasm; both Chrome buttons tested | One closed task schema transition with identical dependencies |
| V2 language draft | Native, Wasm, Python and relocated Python passed 213/213 across 27 rules. A1: 108 same, 2 different, 1 unchecked failure per Blood target. [First contact](findings/0009-first-contact.md): 171/192 on the earlier draft | Repeat the independent experiment after clarification. |
| Persistent collections | Interpreter and compiled vector and record forks share storage; generated parent indices and four budget boundaries verified | Physical allocation profiles and longer-lived snapshots |
| Execution budgets | [182 allowances](findings/0010-step-boundaries.md) across ten programs agreed on native, Wasm and standalone | Costs across releases remain implementation-defined |
| Types and macros | Nested instance patterns, ordered prerequisites, structural GADT refinement, existential packages, typed macros, structured syntax, nested quasiquotation and expansion traces | Multi-parameter superclasses and higher kinds beyond unary constructors |
| V1 checker audit | 53 matching types + 34 matching rejection categories + 6 reviewed changes across 93 fixtures | Cover v1 suites outside this sample. |
| Blood architecture | Structural type comparison, phase interface checks, structured diagnostics in embedding and LSP, tagged expression dispatch and standalone slots | Type grammar, binders and quoted syntax still use text. |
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
