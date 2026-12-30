# Cloture implementation notes

Selected experiments in implementing Forma in Blood. See [GOAL.md](GOAL.md) for the current roadmap and [SPEC.md](SPEC.md) for the language rules.

## 2026-12-30 · Non-interactive builds and tests

The standard gate passed with stdin closed: 130 Blood tests (five cached),
zero lint findings, 270/270 fixtures each on native, Wasm and Python, and
148 source-free fixtures. `node bench/child.mjs` gives the parent a pending
request and checks that a synchronous child sees EOF, the parent retains
the request, explicit payloads arrive and fd 3 remains usable. Interactive
protocols retain their own pipes. `node bench/independent.mjs` also passed
all 270 relocated fixtures. This run did not include `--full`.

## 2026-12-28 · WRITE-5 · Four research questions

`findings/overview.md` summarizes RQ1–4. Repeated the standard gate,
`node bench/agreement.mjs` (145/2/1), `node bench/revise-fuzz.mjs --seed 1 --count 1000`
(5,000 matching edits, 797 rejected), web verification and snapshots.
The current task workspace reused 56 definitions and rechecked two.
`node bench/first-contact.mjs` reproduced 171/192 on the draft;
`node bench/independent.mjs` passed 270/270 on the frozen edition.
The latter run used an existing implementation.

## 2026-12-28 · WRITE-4 · Push verification

Added a macOS 15 Actions job for `node scripts/gate.mjs` and
`node bench/quick-start.mjs`. Downloaded the public Apple Silicon SDK,
verified the release checksum and extracted it into a temporary directory.
A clean local clone passed both commands with 130 uncached Blood tests,
zero lint findings and 270/270 on each checked target. The extended
gate still runs separately.

The hosted runner's Apple Clang 17 failed to link Wasm with LLD 21
(`input module has no datalayout`). Use Homebrew LLVM 21 for Wasm and
Apple Clang for native code. With LLVM 21, running `-Oz` before Asyncify
failed on non-number locals. Reversing the passes cleared the build.
The standard gate, `node bench/sessions.mjs`, native sessions, revision
profile, web verification and lending replay passed locally.
The runner's Binaryen 134 then produced an import kind rejected by
Node 24 after assembly. Pin the verified Binaryen 129 release in CI.

## 2026-12-28 · WRITE-3 · Public quick start

A clean shallow clone of `32e153a` built with Blood 0.0.19 on macOS.
The REPL compared 12 with 14. Native lending found three changes out of
42, and the standard gate and Wasm replay passed. `node bench/quick-start.mjs`
checks the README transcript and witness after `blood build`. Native
reproduction needs neither a Wasm toolchain nor the full gate.

## 2026-12-28 · WRITE-1 · Related work

`RELATED.md` connects four design comparisons to the experiments.
Checked the cited sources and local finding links. The comparisons
describe semantics; they do not benchmark the other systems.

## 2026-12-28 · HOST-6 · Forma banner and window lifetime

After `sh experiments/blood-ui/build.sh` and `node experiments/web/build-scene.mjs`,
`python3 experiments/blood-ui/verify.py` and `node experiments/web/verify-canvas.mjs --serve`
measured the same 22-point shift. Desktop taps reached the relocated
task. The native window handle closed on normal and error paths.
The experiment covers two heading styles in one column and does not
measure GPU memory.

The initial prelude addition invalidated the v3 counter dependency
fingerprint. Moved `banner` into application code. `node conformance/revisions.mjs`
restored the unchanged snapshot and both hosts retained the 22-point shift.

## 2026-12-28 · HOST-5 · Lending comparison

`node bench/lending-independent.mjs` compared an isolated Python policy
with native and Wasm. All three journeys and 42 accounts under three
rules agreed. Extending the equipment term by a day changed three due
dates. The sample covers counts 0–6 and days 0, 1 and 100.

## 2026-12-28 · HOST-4 · Generated origins

Generated nodes copy coordinates from source IDs. Expansion frames
retain typed locations across editor compaction. The regression test
distinguishes an opaque `provider:3:7` label from source coordinates.
`node bench/core-export.mjs` validated 148 successful graphs and
`node bench/expansion.mjs ../forma-lang` exercised trace output.
Legacy diagnostic APIs receiving only text still parse printed sites.

## 2026-12-28 · HOST-3 · SQLite contacts executable

`node scripts/build-contacts.mjs` packages the Wasm engine, host and
checked queries into one executable Node 24 script. `node bench/contacts.mjs`
verified denial, creation, two-write rollback, restart and read-back in
a clean directory. Version 1 upgraded to 2 after a duplicate-name
migration failure preserved version 1. Future schemas were refused.
`node bench/sql-transactions.mjs` passed. The server is loopback-only
and permits one active invocation.

## 2026-12-28 · HOST-2c · Compiled host contracts

`node bench/linked-data.mjs` passed 18 HTTP, RPC and MCP observations
including nulls in vectors, zero, false, missing fields and type errors.
Compilation rejected an optional local failure payload before emitting
code. Float and tagged values remain outside the compiled host boundary.

## 2026-12-28 · HOST-2b · Concurrent MCP cancellation

`python3 bench/mcp-cancel.py` ran a cooperative provider while the
stdio reader processed notifications. Numeric and text IDs stayed
distinct, malformed reasons were ignored, and both calls retried on
the same connection. `node bench/http.mjs` passed 126 comparisons and
the stdio suite. One tool runs at a time; the next ordinary request
ends the cancellation window.

## 2026-12-28 · HOST-2a · Native cancellation

`python3 bench/native.py` passed 13 tests including cancellation of
loads and calls in both native modes, rollback, retry and peer isolation.
The isolated worker asks its parent at checkpoints; recovery runs with
no pending signal. Rebuild the worker and library together. Cancellation
is cooperative. Wasm sessions, web verification, allocation accounting
and lending also passed.

## 2026-12-28 · HOST-1 · Physical allocations

`python3 bench/allocations.py` compared temporary probes with retained
forks and balanced mapped and released bytes on each request. At 32
forks, retention added 4,521,984 bytes for vectors and 12,763,136 for
eight-field records. The 48-field trial exhausted 128 MiB. Checkpoints
30 and 60 each reclaimed over 1 MiB. [Scope and measurements](native/README.md#measuring-isolated-worker-mappings)
include engine caches and exclude host memory. Instrumentation is
compiled only into the benchmark worker.

## 2026-12-28 · SPEC-7 · Forma 2.0

The [edition review](findings/forma-2.0.md) accounts for every EV-8
miss. `node scripts/gate.mjs` and `node bench/independent.mjs` passed
270/270 under `forma/2.0`. Blood and Python accept draft clients and
reject unknown versions. `node bench/first-contact.mjs` reproduced
171/192 on the historical draft. No fresh clean-room trial is claimed.

## 2026-12-28 · SPEC-6 · Session boundaries

`node conformance/boundaries.mjs` verified UTF-8 byte spans and columns,
structured error details, macro frames, type names through `t27`, and
fresh recursive instantiation with independent error and service rows.
These are Wasm session fixtures. The independent Python check remains
270/270 for the portable batch.

## 2026-12-28 · SPEC-5 · Revisions and workspace v3

`node conformance/revisions.mjs` matched ten edits and probes on
native and Wasm. The saved counter restored byte for byte and kept
its current model through undo, a corrupt restore attempt and redo.
`node bench/revision-memory.mjs 60` covered failed checkpoint retry
and all 29 undo steps. Both web snapshot suites passed. V3 requires
the original dependency bytes and renews no grants.

## 2026-12-28 · SPEC-4 · Invocation authority

`node conformance/authority.mjs` verified denial before callbacks,
including an untaken branch, then recorded and replayed success and
typed failure without provider calls. Changed source positions replayed
with updated sites. Wrong arguments, operations, labels, payloads and
event counts failed. Aborting the body ran masked cleanup and the next
call succeeded. The Python offline binding remains outside the live
provider profile.

## 2026-12-28 · SPEC-3 · Host data and checked artifacts

`node conformance/host-data.mjs` matched ten native and Wasm calls and
checked schema IR, normalization and three non-data rejections.
`node bench/end-to-end.mjs` covered exact signed integers, malformed
envelopes, schema validation and optional properties. An optional
artifact property can be absent. Direct host calls cannot supply an
`Optional` tag and do not insert one on omission.

## 2026-12-28 · SPEC-2 · Value modules

`node conformance/projects.mjs` compared 15 source bundles across
the native CLI, Wasm session and independent Python linker. The profile
covers selection, aliases, re-export, lexical shadowing, distinct
private helpers, diamond dependencies, prelude order and located errors.
`--input` emits the request without expected answers. Imported types
and macros remain extensions.

## 2026-12-28 · SPEC-1 · Unchecked evaluation

`node conformance/run.mjs --unchecked` sends only IDs and sources to
each adapter. Native, Wasm and Python passed 168 observations, including
all 148 successful checked sources under erasure. The 20 extra fixtures
cover skipped arms, erased signatures, runtime kinds, operand order and
located failures. The Python path registers declarations without checking
expression bodies. The checked protocol stays at `forma/2-draft.1`.
Unchecked service failures and invalid declarations remain outside v1.

## 2026-12-28 · LIVE-8 · Suspended local bindings

Rebuild the Wasm and native session engines together with their adapters.
`node bench/debug.mjs` stopped a task-list `view` at `/tasks.lisp:13:30`
inside `matches`. Both engines exposed the search query `"rain"` and
the first task, then returned the same three widgets as uninterrupted
execution. Callback failure left both sessions usable. The Wasm check
also aborts during the pause; `python3 bench/native.py` covers closing a
suspended native worker. The [debug API](EMBEDDING.md#pause-a-pure-call)
supports one exact expression site per pure call, printed locals and
in-process native sessions. It does not expose caller frames or stepping.

## 2026-12-28 · MIN-10 · Core size

Reran all nine [replacement experiments](findings/core-size.md) and
`node bench/core-inventory.mjs`. The inventory remains 21 expression
variants and 33 primitives. The revised thesis distinguishes reusable
domain logic from the observations that blocked transparent replacement.

## 2026-12-28 · MIN-9 · Group OpenAPI errors in Forma

`node bench/response-groups.mjs` checked interleaved errors, ordered
alternatives and an empty session. `node bench/openapi.mjs --projection-only`
checked both manifest formats and the generated `oneOf`. The descriptor
example's two output files matched the pre-change bytes. The internal
`generate-route` result now groups errors by status; deploy the generator
and [library](preludes/openapi.lisp) together.

## 2026-12-28 · MIN-8 · Implicit resumption

`node bench/handlers.mjs` verified outward forwarding, two charged
requests, implicit continuation on success and skipping on failure.
The [comparison](findings/0029-handlers.md) retains scoped dispatch.

## 2026-12-28 · MIN-7 · Dictionary passing

`node bench/dictionaries.mjs` translated all six successful T5 and T6
fixtures to core without class dispatch. The [single-method experiment](findings/0028-dictionaries.md)
reduced depth from 11 to 8 on nested boxes but increased steps and bytes.

## 2026-12-28 · MIN-6 · Derived forms

`node bench/form-library.mjs` matched seven L1 cases on native and Wasm
after [rewriting declarations](findings/0027-forms.md) as named typed
macros. The second expansion frame remains observable.

## 2026-12-28 · MIN-5 · Explicit absence

`node bench/optional-library.mjs` matched six consumers on native and
Wasm. `node bench/agreement.mjs` still reports two value differences
and one missing field among 148 successful checked fixtures. Retain
[contextual insertion and raw nullable values](findings/0026-optional.md).

## 2026-12-28 · MIN-4 · Direct-style transformation

`node bench/direct-library.mjs` compared [recursive L5 lowering](findings/0025-direct.md)
on native and Wasm. Nine cases matched. The macro needed a different
await spelling and reported a division error at its own invocation.

## 2026-12-28 · MIN-3 · Resource cleanup

`node bench/resource-library.mjs` matched success, reverse release
order and body-first typed failures on native and Wasm. The release
type error moved and a runtime diagnostic bypassed the library close.
Keep [the scope operation](findings/0024-resources.md).

## 2026-12-28 · MIN-2a · Stateless Wasm stack recovery

The bounded build guards assignments to the pinned linker's descending
stack pointer. `node scripts/build-wasm.mjs` includes a 40-pair sequence
and a following small call. The guarded checker and runner reported
`Physical Wasm stack limit exhausted`, then returned `Int` and `42`.
All 270 Wasm fixtures and `node bench/budgets.mjs` passed with the
guard. The [adapter](EMBEDDING.md) resets after a trap; the freestanding
artifacts and persistent sessions do not use this transformation.

## 2026-12-28 · MIN-2 · Sequencing as a macro

`node bench/do-library.mjs` matched six native and Wasm examples using
a [template with a unary bind](findings/0023-sequencing.md). Twenty
bindings exceeded expansion depth in the library. The original lowering
remains available with an empty prelude. A separate longer input exposed
a stateless Wasm checker trap, tracked as MIN-2a.

## 2026-12-28 · CORE-7 · Progress and preservation

`lean +leanprover/lean4:v4.37.1 proofs/Core.lean` checked the D2 lookup
proofs and refuted a proposed inductive premise for GROUP. The
[failed lemma](findings/0022-core-safety.md) concerns a self-capturing
closure. Safety of the full fragment remains open.

## 2026-12-28 · CORE-6 · Template scope

Eight [scope probes](findings/0021-hygiene.md) distinguished spliced
arguments from introduced locals, free globals and primitives, including
macros generated in declaration groups. Python now renames introduced
lambda parameters and resolves free template references globally.
`node bench/independent.mjs` passed 270 relocated fixtures, including
the five cases Python previously got wrong.

## 2026-12-28 · CORE-5 · Structural descent of instances

`node bench/instance-descent.mjs` resolved 150 generated calls through
class cycles and rejected 57 attempts to reconstruct or duplicate type
arguments. [The argument](findings/0020-instance-descent.md) bounds
branch depth. All 262 fixtures passed on native, Wasm and Python.

## 2026-12-28 · CORE-4 · Record and effect rows

`node bench/row-instances.mjs` checked 6,000 seed-1 signatures. All
2,820 accepted cases matched the inferred scheme; 3,180 negative cases
failed both checks. The [comparison](findings/0019-rows.md) covers
ground instances of five body patterns. The [rules](CORE.md#open-records-and-effect-rows)
distinguish disjoint record tails from overlapping effect sets.

## 2026-12-28 · APP-12 · Expense desk inventory

The [RQ5 report](findings/expense-desk.md) counts 399 application and
582 library lines, including checks. The desk needed `text-chars` and
host support for rendering, persistence and storage. The README's CLI
commands returned the policy and 20 passing journeys. A headless desktop
run imported 32 expenses with eight errors and resumed the saved model.
Chrome verified the policy edit, undo and saved review. The extended
gate now includes the reference dates and amounts, keyed collection
and text costs, and compiled decision throughput.

## 2026-12-28 · APP-11 · Import, decisions and totals

`node bench/expense-batch.mjs` matched 10,000 seed-1 submissions in
400 calls on each interpreter. The [profile](findings/0018-expense-batch.md)
identified integer parsing inside money decoding. Direct ASCII digit
checks reduced the first call from 168,301 to 122,843 steps. The
largest single-call prefix rose from 60 to 67 records. Full-batch
times in the measured runs fell from 5.074 to 3.409 s native and
12.190 to 8.110 s Wasm. Larger inputs still need chunking.
The text module changed; saved workspaces with that dependency require
the matching version, as specified by their digest.

## 2026-12-28 · APP-10 · Operation descriptors and HTTP storage

`node examples/expenses/service.mjs` compared the Wasm interpreter,
an Effect service generated from the same source and a standalone
loopback HTTP server. The sample produced 32 records and eight errors.
Three submissions produced approval, review and rejection. Replay ran
without storage, a mismatched request failed, denied grants wrote
nothing and an unwritable destination returned 500. RPC and MCP are
descriptors; this server exposes HTTP only. The append-only file has
no transaction recovery. [Instructions](examples/expenses/README.md#submit-and-import-over-http).

Moving the policy's display expression into `show-policy.lisp` allowed
declaration-only application linking. This changed the APP-9 reuse
counts to 49 retained definitions and 72 earlier forms; the six
rechecked definitions and ten changed decisions stayed the same.

## 2026-12-28 · LIVE-12 · Finite comparisons

`node bench/lending.mjs` retained the exact 3/42 report and replayed
all accounts in a different order. `node examples/expenses/explore.mjs`
checked the same library on 20 grid inputs (four changes), 32 accepted
records (ten changes) and no records. The least changed amounts were
1,501 and 1,700 cents within their respective bounds. This compares
status only. Reports make no claim outside the supplied inputs.

## 2026-12-28 · APP-9 · Live policy edit

`node examples/expenses/edit-rule.mjs` compared a running desk with
a fresh load, rejected an invalid edit, and verified undo. Lowering the
meal limit to 1,500 cents changed ten decisions. `:changes` reported
22 reused definitions, six rechecked and 106 retained linked forms.
An edit to the declaration rebuilt 14 modules. See [the measured
comparison](findings/0017-live-policy.md). Reuse is limited to plain
modules after the last expansion boundary. A separate imported macro
regression in `node bench/sessions.mjs` exercises expansion, invalid
arguments, rollback and a macro definition change. Chrome, native
desktop, web and 11 native session checks passed.

## 2026-12-28 · APP-8c · Native review

`sh experiments/blood-ui/build.sh` and `python3 experiments/blood-ui/verify.py`
passed on macOS. Both Blood UI hosts drove the same Forma source. Native
scene input exercised the filters, notes, reasons, decisions and totals.
A second process reopened the model and verified both notes and decisions.
The lamp rejected the saved model at `ui-accept`. Desktop persistence
requires the local project and saves on normal exit. File selection is a
launch argument. No new widget was required.

## 2026-12-28 · APP-8b · Browser review

`node experiments/web/verify-review.mjs` imported the sample via a browser
file input, searched and filtered the queue, checked a policy reason,
approved and rejected with notes, checked both totals and restored the
model after page navigation. The desk uses existing Blood UI widgets.
The browser stores one snapshot per application and origin. The task
and lamp canvas regressions also passed.

## 2026-12-28 · APP-8a · Shared review model

`node examples/expenses/review.mjs` exercised 32 submissions, eight
import errors, search, status and category filters, detail, required
notes, approval, rejection, totals and resume. Searching a combined
label and reason exhausted 64 MiB on the sample. Matching claimant
and category separately, with a fast path for empty search, fits the
default allowance. The desk reuses heading, field and toggle widgets.
`node experiments/web/model-snapshots.mjs` also passed with the new model.

## 2026-12-28 · LIVE-13 · Scrollable Blood UI

The shared scene uses a Blood UI scroll container. Rebuilt desktop and
web scenes passed `python3 experiments/blood-ui/verify.py` and
`node experiments/web/verify-canvas.mjs --serve`. Chrome showed 19
tasks at viewport widths 390 and 780, scrolled to the last switch,
activated it with Space and verified its accessible name and state.
Visible row contrast was at least 16.12:1 in both long-list views.
No human screen-reader or speech-output trial was performed.

## 2026-12-28 · LIVE-11 · Checked model workspaces

`node experiments/web/model-snapshots.mjs` restored lending and review
models in a different process, replayed subsequent events and rejected
malformed data, grants, type and dependency changes without replacing
the live session. `model.nested[0].resource` was named for both a
function and an opaque host object. V3 uses typed session tokens and
the checked initializer. V1 and V2 remain readable; migration edges
remain specific to tasks. The [profile](experiments/web/README.md#checked-data-models)
requires fresh service approval. The legacy snapshots, web and Chrome
checks, Wasm sessions and 11 native session tests passed.

## 2026-12-28 · TEST-5 · Replacing JavaScript verdicts

`node bench/faults.mjs --suites` ran 20 mutations and the clean control
against three pairs of Wasm suites. Search went from 7 to 8 detections,
decimal from 0 to 5, import from 10 to 11. No prior detection was lost.
`node scripts/gate.mjs` passed in 28.00 seconds, previously 30.80 seconds
without the three stages. Single samples cannot establish a speedup.
[Source counts, host responsibilities and limitations](findings/tests-in-forma.md).

## 2026-12-28 · TEST-4 · Seeded properties

`node scripts/test.mjs examples/properties/money.lisp examples/properties/sets.lisp`
passed six laws with 1,000 draws each on all three targets. The data
suite also exercises a user record and scalar, vector, optional and unit
generators. `node bench/properties.mjs` reproduced the planted failure
at seed 73 on every target, shrinking from index 73 to 5, `(3, -3)`.
The [minimality claim](findings/tests-in-forma.md#property-search-and-shrinking)
is relative to the generator's finite ordering.

## 2026-12-28 · TEST-3 · External references

The [square suite](examples/references/squares.lisp) passed three
checks on all three targets with both `live.mjs` and `recorded.mjs`.
The runner compares requests before invoking a trusted host module once
per case. `node bench/test-references.mjs` caught a wrong result and
located an unregistered name, stale digest and two lossy JSON replies
at `examples/references/squares.lisp:6:7`. The interpreter CLI alone
rejects unresolved requests. [Reproduction and JSON limits](README.md#external-reference-checks).

## 2026-12-28 · TEST-2b · Compiled suite agreement

`node scripts/test.mjs examples/tests/*.lisp` matched all 34 results
on the interpreter, Blood and strict Effect. `node backends/effect/verify.mjs`
passed 45 goldens. The Effect suite mode specializes imported functions
from the final expression. The Blood build uses `--opt 0` after the
default build exceeded five minutes during heavy machine load.
The standard gate checks the prelude and CLI. The full gate adds both
compiled targets and `node bench/test-targets.mjs`.
The planted subtraction was attributed to Effect at `arithmetic / sum`.
Selecting that test ran two checks per target. The standard gate passed.

## 2026-12-28 · TEST-2a · Interpreter test command

`./forma test examples/tests/*.lisp` ran 34 expectations across three
files. Each gets a fresh checked session and budget. `node bench/test-cli.mjs`
exercises exact `--suite` and `--test` matches, a planted failure,
a type error, invalid output, empty results and empty selections.
Selectors filter the result data after evaluation.

## 2026-12-28 · TEST-1c · Domain suites

`node bench/test-prelude.mjs` passed 34 checks including 20 journeys
and detected ten negative controls. `node examples/expenses/run.mjs`
preserved the report. After `node scripts/build-native.mjs`, `python3
bench/money-days.py` passed 73,414 dates, 10,000 seeded amounts and
111 boundary and invalid cases. Python supplies the independent values
to [Forma expectations](examples/tests/money-days.lisp).
`node bench/blood-library.mjs --parity` passed ten host tests and
matched all 83,525 observations in compiled Blood.

## 2026-12-28 · TEST-1b · Pure testing prelude

`node bench/test-prelude.mjs` verified five successful expectations,
the authored positions of a wrong value and wrong error offset, two
check failures and three empty groups. `node examples/expenses/run.mjs`
preserved the 4,208-byte report and caught the planted failure.
`./forma emit-json examples/lending.lisp` still reports three passes.
`expect-error` checks located errors returned as data. The test forms
are implemented entirely in [Forma](preludes/test.lisp).

## 2026-12-28 · TEST-1a · Authored locations in templates

`~(syntax-site)` inserts the caller's location during template expansion.
The [rationale](findings/tests-in-forma.md) explains why a test result
needs this as data. `node scripts/gate.mjs` passed 129 Blood tests,
zero lint findings and 260 fixtures per target. `node bench/independent.mjs`
also passed 260 relocated cases.

## 2026-12-25 · DATA-1b · Nested JSON objects

At `8b7eed9`, wrapping a string in 15 successive `{"k": ...}`
objects exhausted the 128-level evaluation guard in `quoted-string`.
The existing 16-level array case did not expose the extra frames
inside object rendering. Preparing indentation and ordering in
argument expressions removes the enclosing `let` frames from the
recursive path. The guard stays at 128. `node bench/json.mjs` now
includes an escaped string under 16 objects. This remains bounded:
a separate Wasm probe reached the guard with 19 nested objects.
The standard gate passed. All 183 printer outputs and 12 located
errors matched across Wasm, native Blood and strict Effect.

## 2026-12-25 · LIVE-14 · Cumulative allocations in persistent sessions

The evaluator uses unsigned 64-bit cumulative counters. The session
wire previously limited each allowance to one 32-bit word. A reduction
over 65,536 characters repeatedly charges a captured string, exhausting
4,294,967,295 logical bytes while fitting in a 64 MiB Wasm session.
With a 64 GiB logical allowance it returned 65,536; the probe used
24,510,464 bytes of linear memory. Physical limits and defaults stay
the same. The optional 14-word request adds the two high words; old
engines reject the longer request. JavaScript stops at safe integers.

Reproduce with `node scripts/gate.mjs`, `node bench/sessions.mjs`,
`node scripts/build-native.mjs`, `python3 bench/native.py` and
`node experiments/web/verify.mjs`. The standard gate, Wasm sessions,
11 Python tests and web verification passed. The stateless API retains
its existing 32-bit limits.

## Stretch goal · Dynamic applications with Blood UI

2026-12-24: The browser REPL now edits a single `define` using byte ranges
from the Blood reader. It rechecks the entire candidate and keeps the old
session if a caller breaks. Native and Wasm sessions expose read-only
`outline`, `inspect` and `probe` operations. Verified `:type`, `:compare`
and a live view change in the browser, UTF-8 replacement and rollback in
`node experiments/web/verify.mjs`, eight native tests, and the Wasm session
suite. The rebuilt session module was 1,264,917 bytes (479,548 gzip).
`./forma examples/sequence.lisp` returned twelve true checks for the new
optional eager vector library. This remains a DOM-based browser host.

2026-12-24: [Forma live workspace](experiments/web/README.md) adds source editing, local draft storage, model inspection and an app-scoped REPL. Browser checks exercised evaluation, source replacement and undo. `node experiments/web/verify.mjs` also checked rollback, retained state, redo and explicit reset. This rebuilds the complete session; no in-place redefinition or image persistence. Blood 121/121, native and Wasm 157/157 each.

2026-12-23: The [web preview](experiments/web/README.md) runs the same two source files in separate Wasm sessions with DOM controls. Browser checks covered filtering `rain`, toggling 0/1 to 1/1, switching apps, turning the lamp on, returning to retained state and resetting. Blood tests 121/121; native and Wasm conformance 157/157 each.

Build an interactive application entirely in Forma on a reusable native host. Install or compile the host once. An application author should be able to change the model, layout, styling, event handlers and update logic by loading Forma source at runtime, without writing application-specific Blood or rebuilding a binary.

- [x] Validate desktop and web applications with a shared typed UI prelude. Kinds and targets use runtime-validated strings.
- [x] Author a list with a text filter, selection and a count in Forma. Exercise headless pointer and keyboard routing.
- [x] Change the view and a handler while the application runs. Reload compatible state, explicitly reset incompatible state, and preserve the last working UI on a failed edit with a source diagnostic (Blood UI).
- [ ] Demonstrate the same host binary loading two different applications with explicit capabilities. Verify that replacing or closing a view releases subscriptions and host resources.

2026-12-23: [Blood UI](experiments/blood-ui/README.md) passed eight offscreen scenarios on macOS including a watched file edit. The desktop host uses fixed styling and one column; selecting a task also toggles it. Blood tests 121/121; native and Wasm conformance 157/157 each. These experiments do not gate M2–M6.

## Implementation log

2026-12-25 · REPL diagnostics. Incremental replacement now identifies
both snapshots by the submission path, preserving reuse and restoring
`repl-2` on a failed second submission. Line numbers still refer to
the assembled notebook. `node scripts/gate.mjs` passed before and
after the fix. `node bench/budgets.mjs` passed the CLI location and
rollback checks and both stateless modules' physical memory limits.

2026-12-25 · DATA-2. `crc32` shares byte validation and step charges
with `sha256-bytes`. `node bench/crc32.mjs` compares five lengths with
Node, checks step exhaustion and reproduces the 1 KiB library memory
limit. `node scripts/gate.mjs` passed 128 Blood tests and 257 fixtures
per runtime; `node bench/independent.mjs` passed 257 relocated cases.
The linker minimum for the stateless modules grew from 17 to 18 pages.
`node bench/budgets.mjs` passed the Wasm limits, exhaustion and recovery
checks, then found a pre-existing CLI location mismatch: replacement
errors use `repl` since the incremental revision change in `8efb7ba`,
while the budget test requires the submitted cell's `repl-2` path.
`node bench/standalone.mjs` passed. `node bench/targets.mjs --programs-only`
matched all four executable CRC fixtures on both targets and caught
both mutations. Generated CRC code requires Node's `node:zlib` CRC API.

2026-12-25 · DATA-2. `inflate-raw` uses Blood's bounded raw DEFLATE
decoder, Python zlib and Node zlib. `node bench/inflate.mjs` reproduced
the overlapping-copy library limit at 1,024 bytes and matched 8 KiB
stored, fixed and dynamic blocks, truncation, output limits and 56
single-bit changes. `node scripts/gate.mjs` passed 128 Blood tests and
251 fixtures per runtime. `node bench/independent.mjs` passed 251;
`node bench/standalone.mjs`, `node bench/lending.mjs` and the 45
Effect goldens passed. `node bench/targets.mjs --programs-only`
matched all six executable inflate fixtures on both targets.
Decoding accepts a stream prefix, caps both directions at 1 MiB,
and reports malformed data and overflow as `None`. Cancellation
checks run during input and output conversion, outside the decoder.

2026-12-25 · DATA-2. `sha256-bytes` hashes integer vectors without
UTF-8 conversion. The new D2 fixtures cover an empty vector, a snapshot
ending in `ff`, first-class use, both range boundaries and two static
type failures. `node scripts/gate.mjs` passed 128 Blood tests and 243
fixtures per runtime; `node bench/independent.mjs` matched all 243 after
relocation. `node bench/digest-cost.mjs` matched nine lengths from 0
through 4,097 bytes with Node, rejected a negative byte and interrupted
the operation on step exhaustion. Integer vectors cost more space than
packed bytes. See [0015](findings/0015-digests.md).
`node bench/standalone.mjs` passed, including calls via a local
binding. `node bench/targets.mjs --programs-only` matched 105 of 149
programs on both targets, including all four valid byte digest programs.

2026-12-25 · DATA-1c. The old string and number scanners folded over
the whole input for every token. `9b09c92` exhausted 384 MiB parsing
1,518 bytes of indented JSON with 32 short records. Ending those folds
early still passed the entire vector through reader calls and exhausted
the same budget. The parser now feeds one lexeme at a time, retaining
document offsets for errors. `node bench/json.mjs` exercises the records,
trailing junk, unfinished strings and whitespace at EOF. Large arrays
and long tokens can still exhaust memory: 48 records failed at 384 MiB
in the initial streaming experiment. The JSON bench and both backend verifiers
allow 16 MiB for checked-core export; the CLI default is unchanged.
The three targets agreed on 60 inputs × three printers and 12 errors.
`node backends/effect/verify.mjs` passed 45 goldens. A separate Wasm
comparison of 496 single-character edits against `9b09c92` agreed on
values, error reasons and positions.
The public gate passed through three-way agreement, including 128
Blood tests, 237 fixtures per runtime, 10,000 generated programs and
83,525 Blood library observations. The extended run hit the ten-minute
limit at the standalone expense journeys. Repeating the remaining
stages from that point also timed out there. `node examples/expenses/run.mjs`
passed all 20 journeys without standalone compilation.

2026-12-25 · Blood library record labels use raw identifiers. A checked
record with a `:requires` field previously emitted a reserved word in
the generated struct. `node bench/blood-library.mjs --parity` now
decodes `requires` and `match` through derived JSON, calls a direct
function and its metered wrapper, and checks the encoded field names.
All ten host tests and 83,525 money and date observations passed. The
change covers record labels only; namespace, type and function naming
rules are unchanged. `node bench/json.mjs` matched all three printers
and eight errors. `node scripts/gate.mjs` passed 128 Blood tests and
237 conformance fixtures on each runtime.

2026-12-25 · Canonical JSON now partitions wide objects in Forma.
`0fabf84` exhausted 384 MiB sorting 256 shuffled keys. `node bench/json.mjs`
now checks 261 entries including duplicates, an empty key, and scalar
ordering across the BMP boundary. Wasm passed with 128 MiB allocation
budgets and four million steps; Blood and strict Effect matched the
same bytes. Equal keys retain input order. At 12 partition levels the
sort falls back to insertion, so skewed inputs can still be expensive.
`node scripts/gate.mjs` passed 128 Blood tests and 237 fixtures per
runtime. `node backends/effect/verify.mjs` passed 45 goldens.

2026-12-25 · `text-concat` joins string vectors in one pass. The previous
JSON quoting fold and a 128-scalar chunk accumulator both exceeded a
384 MiB allocation budget on 28,820 scalars. `node bench/json.mjs`
now quotes that input under default Wasm limits and checks Blood and
Effect against `JSON.stringify`. A 100-fragment call exhausted 20 steps
and succeeded with 500. The 59 three-printer cases and eight located
errors still pass. Parser token accumulation remains unchanged.

`node scripts/gate.mjs` passed 128 Blood tests and 237 native, Wasm and
Python fixtures. `node bench/independent.mjs` passed all 237 relocated
cases. `node bench/standalone.mjs` and `node backends/effect/verify.mjs`
passed, including strict compilation and 45 goldens. `node
bench/targets.mjs --programs-only` matched 141/145 on Blood, 102/145
on Effect and 101/145 on both and caught both mutations.

2026-12-25 · Blood library emission. A macOS process sample showed the
emitter blocked in `read` after nine hours. The generator now supplies a
regular file as stdin and limits the child to 30 seconds. `node
bench/blood-library.mjs --parity` generated identical output twice with
a 300 KB literal, preserved its final marker, passed nine host tests and
matched 83,525 observations. `node scripts/gate.mjs` passed 128 Blood
tests and 232 fixtures each on native, Wasm and Python. The large input
exercises the new path; it does not reliably reproduce the old stall.

2026-12-24 · Effect vector concatenation. Direct `concat` emits a fresh
array with both inputs spread in order. A local alias keeps a generic
element type. `node backends/effect/verify.mjs` passed strict compilation,
escape checks, 45 goldens, interpreter comparison for an alias and three
library calls with tagged elements and empty operands. `node scripts/gate.mjs`
passed 128 Blood tests and all 232 fixtures on native, Wasm and Python.

2026-12-24 · DATA-3. A `parse-int` / `format-int` round trip accepted
`9007199254740993` and rejected `5e-324`, `1e+21` and `0.000001`.
`canonical-number?` recognizes finite shortest binary64 text with
ECMAScript decimal point placement, using the SDK's parser and shortest
formatter. It returns a Boolean and never converts a Forma integer.
`node bench/decimal.mjs` matched 9,679 spellings against Node; this
seeded check samples the domain. The gate and `node bench/independent.mjs`
passed 232 fixtures. `node bench/targets.mjs --programs-only` matched
138 Blood, 99 Effect and 98 common results out of 142 programs,
including all five new success cases, and caught both mutations.

2026-12-24 · APP-2 follow-up. `node bench/unicode.mjs` passed on the
Wasm interpreter, generated Blood and strict Effect TypeScript. Unicode
16.0 default lowercase is opt-in via `preludes/unicode.lisp`; ASCII
`lower` is unchanged. All 1,460 changed scalars were checked in chunks
and 15 probes exercise context including final sigma. Node 24.13.0
supplied both the tables and expected strings, so this tests agreement
with Node. It is not an independent qualification of Unicode data.
Blood 0.0.19 rejected a single large context function with `inconsistent
instance input for 8:33`; splitting the generated tree into helpers
passed. Long strings remain subject to normal evaluation budgets.

2026-12-24 · BACK-3 imports. The Effect generator keeps checked module
identities in constructor discriminants and maps qualified family names
to valid TypeScript identifiers in declarations, schemas and references.
`node backends/effect/verify.mjs` passed 45 goldens and an imported JSON
printer with a nested array and escaped newline. Strict project `tsc`
passed. Module IDs are internal to a checked graph; generated names are
not a persistent interchange format.

2026-12-24 · BACK-3 follow-up. `node backends/effect/verify.mjs`
passed all 45 goldens and a recursive tagged tree with nested records,
vectors and options. `Equal.equals` compares immutable data structurally;
the emitter checks payloads before selecting it because a shared closure
compares false in Forma. A vector of functions is rejected at `=`.
Hosts must preserve immutability because Effect caches comparisons.
`backends/effect/node_modules/.bin/tsc --project backends/effect` passed.
`node bench/targets.mjs --programs-only` matched 133/137 on Blood,
94/137 on Effect, 93 on both and caught both planted mutations.

2026-12-24 · BACK-6b. `node bench/expense-speed.mjs` compared 10,000
decisions. Typed helpers took 189.0 ms with boxed constants, then
15.0 ms when building total constants directly. Metered Blood took
397.3 ms, Wasm session 2,166.3 ms and Node 19.7 ms. [Finding 0016](findings/0016-library-speed.md)
records the baseline, profile and limits. The two generators share checked
instance substitution. `node backends/effect/verify.mjs` passed 45 goldens.
Final rerun with the conservative depth guard: 21.0 ms plain Blood,
385.9 ms metered. Both modes also matched the 20 journeys including
raw imports. The ordinary gate and nine Blood library tests passed.

2026-12-24 · BACK-6a.2. `node bench/expense-speed.mjs` matched 10,000
decisions after skipping recursive copy, frame and capture accounting
in unmetered libraries. Plain Blood 344.0 ms (389.1 before), metered
383.7 ms, Node 26.0 ms, Wasm session 2,068.5 ms. Single runs.
`node bench/blood-library.mjs` passed nine tests including the new
memory refusal. `node bench/standalone.mjs` and the ordinary gate passed.

2026-12-24 · BACK-6a. `node bench/expense-targets.mjs` followed by
`node bench/expense-speed.mjs`: all 10,000 normalized submissions
matched including ordered reasons and totals. Seed 1, independent
balances. Wasm session 2,120.5 ms including host calls, plain Blood
389.1 ms, metered Blood 386.2 ms, Node 18.2 ms. Single samples; the
small metering difference is within run-to-run variation. The first
30 CSV records were checked against their generated inputs outside the
timed loop. `node scripts/gate.mjs` passed.
`node bench/profile-library.mjs` sampled an unmetered run with symbols:
193 inclusive samples in `copy_cost`, 173 in `invoke_item`, 137 in
initialization and 64 in `access` (overlapping counts). Copy accounting
recursively walks records even when its leaf counters are off.

2026-12-24 · BACK-5b. `node bench/expense-targets.mjs` generated the
Blood library and strict TypeScript package from one checked engine
export. The generic Blood JSON host and the Node consumer matched all
20 observations, including totals and malformed submissions. Changing
one expectation failed only “team lunch”. A separate TypeScript
consumer compiled with the generated declarations and no Forma source.
`node bench/expense-policy.mjs` passed four diagnostics, and
`node bench/expense-import.mjs` matched 32 records and eight failures.
Library modes permit a top-level reference to an initialized definition
so the existing data export remains usable. JSON derivation is opt-in
for compatible Blood rows. The Node package uses `bigint`; the test
adapter converts only the fixture's safe JSON integers.
`node examples/expenses/run.mjs --standalone` preserved the 4,208-byte
report and `node scripts/gate.mjs` passed.

2026-12-24 · BACK-5a. `node scripts/gate.mjs`, `node backends/effect/verify.mjs`
and `node bench/targets.mjs --programs-only` passed. Effect `--library`
specializes reachable internal functions from checked references and
preserves eager initialization. One helper was checked at two different
record shapes. Text, money and days passed fixed examples; lending
matched both policies. Generic public signatures still fail at the
definition, and each helper is capped at 64 instances. The program
comparison remains 133 Blood, 93 Effect and 92 on both out of 137.

2026-12-24 · DATA-2. [Digest experiment](findings/0015-digests.md).
`node bench/digest-cost.mjs` exhausted default budgets before the Forma
schedule completed for 1 KiB, 1 MiB and 16 MiB. The UTF-8 `sha256`
primitive matched Node at all three sizes. `node scripts/gate.mjs` and
`node bench/independent.mjs` passed 225/225 fixtures including the
million-a vector. `node bench/standalone.mjs` ran that vector from a
generated executable; `node bench/core-export.mjs` validated 119
successful graphs. Strict generated TypeScript uses `node:crypto`.
`node backends/effect/verify.mjs` passed 45 goldens.
`node bench/targets.mjs --programs-only` matched 133/137 Blood,
93/137 Effect, 92 on both including all five digest cases. Both
mutations were detected.

2026-12-24 · DATA-1c. `node bench/json.mjs` matched 59 distinct valid
inputs × three printing modes and eight located failures on the Wasm
interpreter, generated Blood and strict Effect TypeScript. Seed 1,
independent UTF-8 key ordering and raw number tokens; compact canonical
outputs are fed back through all parsers. The 16-level array passed,
including indented output. Re-reading that indented form exhausted the
default memory allowance in a separate probe. `scripts/gate.mjs --full`
now includes this comparison.

2026-12-24 · DATA-1b.3. `./forma run examples/json-parse.lisp` passed
19 checks. Recursive descent initially exhausted evaluation depth on
30 characters and wide arrays. A fold now carries open containers and
token positions. Token scans can still take quadratic time. An array
nested 32 levels parsed in a local probe; printing 24 levels exceeded
the unchanged depth budget. The parser rejects duplicate decoded keys
and unpaired surrogates. Errors use one-based scalar columns and count
CRLF as one line break. `node backends/effect/verify.mjs` compares 360
number spellings with JSON.parse and checks exact accepted tokens.
`node bench/blood-library.mjs` passed nine host tests, including
surrogate-pair decoding, number preservation and located failures.

2026-12-24 · DATA-1b.2. `./forma run examples/json-print.lisp` passed
four checks, including nested objects and a U+E000 key that sorts before
U+1F642 by scalar value. `node backends/effect/verify.mjs` compares all
32 C0 controls with JSON.stringify. The Effect emitter accepts `str`
on strings, integers and booleans. The text, money and days libraries
still encounter the polymorphic `window?` at `preludes/text.lisp:12`.
Canonical output sorts keys with stable insertion sort (quadratic
comparisons); it preserves number tokens and assumes valid input trees.
Indented output uses two spaces and LF without a final newline.
`node bench/blood-library.mjs` passed eight tests including all three
printing modes. `node scripts/gate.mjs` passed all stages.

2026-12-24 · DATA-1b.1. `node scripts/gate.mjs` passed 218/218
fixtures on native, Wasm and Python, including five new D2 cases.
`node bench/independent.mjs` passed all 218 after relocation.
`node bench/core-export.mjs` validated 114 successful fixture graphs;
`node backends/effect/verify.mjs` passed 45 goldens. `scalar-code`
and `scalar-text` use out-of-domain sentinels (−1 and empty string).
They preserve NUL, reject surrogate code points and do no normalization.
The ledger records why a table of scalar literals is impractical.
`node bench/standalone.mjs` passed, including first-class scalar calls.
`node bench/targets.mjs --programs-only` matched 128/132 Blood, 88/132
Effect and 87 on both, including all three new successful cases. Both
planted mutations were detected.

2026-12-24 · DATA-1a. `./forma run examples/json-paths.lisp` passed
seven path checks. `node bench/blood-library.mjs` passed eight tests;
`node backends/effect/verify.mjs` checked and ran the recursive library
alongside 45 goldens. Nested arrays and object fields crossed both
boundaries, retaining the number token `9007199254740993`. Empty paths
refer to the root. Absent keys, invalid indices and incompatible steps
return `None`; a stored null is `Some (JNull)`. Updates replace existing
values only. Blood requires vector indirection for recursive enums; the
host conversions are recursive and unmetered. The TypeScript generator
uses lazy schema references for tagged fields. Parser and canonical
printing remain open.

2026-12-24 · BACK-4. The ordinary gate and `node bench/targets.mjs`
passed. Of 111 successful fixtures and 18 seed-1 generated samples
(one per rule per suite), Blood matched 125 and Effect 85, with 84 in
common. Both operand mutations were detected. The harness reports first
unsupported constructs and counts. Blood rejected three quotations and
one alias call. Effect rejected 44 programs and four libraries (type
variable in dict, `str` in text and its dependents). Both targets checked
42 lending inputs under two policies. Blood passed the other four library
suites including 83,525 date and money observations. An initial service
failure exposed a zero request allowance in the observer; it now uses
the interpreter default of 10,000.

2026-12-24 · BACK-3. `node backends/effect/verify.mjs` passed 45
goldens with Effect 4.2.2, TypeScript 5.9.3 and six scanner controls.
The original generator and conformance runner at `2bcc5dbe` informed
the design. The gate and lending passed. [Finding 0014](findings/0014-effect.md)
records the checked subset, failure observations and limitations.

2026-12-24 · BACK-2c. `node scripts/build-native.mjs` then
`node bench/blood-library.mjs --parity` matched 83,525 individual date
and money observations, including 73,414 consecutive days and 10,000
seeded amounts. Seven Blood tests passed. The host reads the 34 text
assertions from exported core. `node bench/lending.mjs` and `node
bench/keyed.mjs` passed; the host repeated the dictionary assertions
and compared both policies on 42 accounts to the Wasm session. The
dictionary benchmark's large-input resource limits remain interpreter
measurements. The full gate now includes the library comparison.

2026-12-24 · BACK-2b. `node bench/blood-library.mjs` passed six tests
in one package. `bench/dict-types.json` closes the row tails and chooses
string keys and integer values for all six dictionary functions.
The subtraction merge checks argument order. A nullary and a two-field
constructor crossed the host boundary in both directions. Missing type
arguments still produce a located error. [Restrictions](backends/blood/README.md)
include recursive types and arbitrary callbacks. Lending passed.

2026-12-24 · BACK-2a. `node bench/blood-library.mjs` built text, days,
money and lending together from exported core. Four host tests passed,
including 42 lending inputs, a zero-step rejection, Unicode slicing and
vector and record round trips. A final expression and an action were
rejected at their sites. The gate, lending and core export tests passed.
The [library interface](backends/blood/README.md) meters initialization
and evaluation on request. Host conversions are outside that budget.
`dict-get` still needs a closed type for its key, value and record tail.

2026-12-24 · Linked host regression. `node bench/linked.mjs` found
that the host template still passed a string after the action enum
conversion. With `.Request`, contracts, grants, cleanup order, journals
and budget boundaries passed. Added this suite to the full gate.

2026-12-24 · BACK-1c. `node bench/core-agreement.mjs` compared checked
native execution to `evaluateCore` after unlinking each source. All 111
successful fixtures and 10,000 EV-4 programs (seed 1, size 8) agreed.
The model also matched `examples/text.lisp` and `examples/lending-explore.lisp`.
It uses JS recursion and covers the portable subset; see [limits](CORE-FORMAT.md).
`node bench/core-export.mjs`, lending and the gate passed. The gate now
runs the successful fixtures and ten draws, or all 10,000 with `--full`.

2026-12-24 · BACK-1b. `node bench/core-export.mjs` checked 111 successful
fixture exports, including reordered dispatch, a polymorphic call with
two candidates, an alias and separate resource body/release binders.
The latter shared a spelling and initially resolved to the same ID.
Lexical scope now distinguishes them. Higher-order method values carry
the class dispatch rule until applied. Graph checks reject dangling IDs,
cycles and duplicates; they do not authenticate edits. Lending and
`node scripts/gate.mjs` passed (128 Blood tests, 213 cases per target).

2026-12-24 · BACK-1a. `node scripts/gate.mjs` passed before and after
(128 Blood tests, 213 fixtures per implementation). `node bench/core-export.mjs`
checked five libraries, policy origins, schema rejection and an unevaluated
zero divisor. `FORMA_OUTPUT_BYTES=16777216 ./forma emit-core
examples/expenses/run.lisp | wc -c` reported 1,621,243 bytes, above the
default limit. [Format and setup](CORE-FORMAT.md). The schema checks
structure; explicit binding and instance evidence and source-free
evaluation remain open. Lending passed.

2026-12-24 · APP-7. `./forma check examples/expenses/import.lisp` exposed
the missing delimited library. Adapted `cd3c494` for five semicolon fields,
optional slicing and scalar positions. `node bench/expense-import.mjs`
verified 32 records and eight errors with exact line, column and reason
on native and Wasm. Each record occupies one physical line, so an
unfinished quote cannot swallow the next record. `node examples/expenses/run.mjs`
with `--standalone` passed 20 journeys with the same 4,208-byte report
on all three targets. Lending passed. `node scripts/gate.mjs` passed
before and after, including 213 fixtures per implementation.

2026-12-24 · APP-6b. `node examples/expenses/run.mjs --standalone`
produced identical 4,208-byte reports on native, Wasm and a standalone
binary. All 20 journeys passed. Changing just the team lunch expectation
in a temporary copy returned status 1 and `["team lunch"]`. Also checked
preservation of another category, mixed missing and rejected reasons,
and cyclic reporting lines. `./forma check examples/expenses/decide.lisp`
shows a pure signature. Raw input is limited to the APP-1 boundary cases.
Policy trace checks and lending passed. `node scripts/gate.mjs` passed
before and after (213 fixtures per target).

2026-12-24 · APP-6a. The decision runner passed in the interpreter but
`./forma emit-blood examples/expenses/run.lisp` stopped at
`preludes/money.lisp:52:13`. The standalone target now lowers existing
N1 `quot` through checked division. `node bench/aot-quot.mjs` compared
output, diagnostics and status for signed, first-class, zero and overflow
cases. The standalone generator now uses the original B2 and N1 roots.
The runner itself belongs to APP-6b. `node scripts/gate.mjs` before and
`node scripts/gate.mjs --full` after passed, including 17 generated
executables. Lint advice concerned a temporary generated `build/app6.blood`
file; moved that capture out of the Blood source scan.

2026-12-24 · APP-5. `./forma check examples/expenses/policy.lisp`
first stopped at the missing org library. Adapted `eb1e423` for Ana,
Sam and Lee with the APP-1 thresholds. `node bench/expense-policy.mjs`
verified `forma-data/v1`, native trace frames and matching Wasm error
sites at 12:23, 13:43, 13:16 and 8:22. The expansion checks literal
names in inline declarations. `node examples/expenses/run.mjs` and
`node bench/lending.mjs` passed. `node scripts/gate.mjs` passed before
and after with 213 fixtures per implementation.

2026-12-24 · APP-4. `./forma check examples/expenses/summary.lisp`
stopped at the missing money library. Adapted `cd4941a` for `text-chars`
and optional slice and parse results. `python3 bench/money-days.py`
after `node scripts/build-native.mjs` compared 73,414 Gregorian dates
and 10,000 seed-42 amounts with Python plus invalid spellings, signed
limits and rounding. The exhaustive loop uses native sessions only.
`node examples/expenses/run.mjs` checked Ana's first meal. Whole rates
are limited to 0–100 and dates to years 0001–9999. `node scripts/gate.mjs`
passed before and after, 213 cases per target. Lending passed.

2026-12-24 · APP-3. `./forma check examples/expenses/reasons.lisp` first
stopped at the missing dictionary. Adapted the vector libraries from
`d62fe4e` to the 20 journeys on main. `node examples/expenses/run.mjs`
verified the ten ranked reasons. `node bench/keyed.mjs` measured both
targets at 10, 1,000 and 100,000 entries; [results](findings/0013-keyed-collections.md)
include refusals at one million steps or 256 MiB. No primitive added.
`node scripts/gate.mjs` passed before and after, as did `./forma run
examples/sequence.lisp`, web verification, Chrome, snapshots and lending.

2026-12-24 · EV-10. `node bench/reach.mjs` measured distinct sources,
size and depth. Two runs of `node bench/faults.mjs` agreed: the seven
suites caught 13/20 private native faults at seed 1 and 100 draws each.
The second run also verified that `python3 bench/fault-fixtures.py`
fails on each survivor and passes on the control. See the [matrix and
limits](findings/0012-generators.md). `node bench/fuzz.mjs --count 10000`
passed alone and separately with `--feature` tagged, classes, templates
and actions. `node bench/soundness.mjs --count 10000` passed 30,000
observations. `node bench/revise-fuzz.mjs --count 1000` passed 5,000
edits. None of the larger counts determines the mutation scores.
`node scripts/gate.mjs` before and `node scripts/gate.mjs --full` after
passed, including 213 cases per target and the new native fixtures.

2026-12-24 · UI-1e. `node experiments/web/shots.mjs` captured seven
states on an ephemeral port, checking contrast, the changed graph,
REPL comparison and rejected edit. Copied `build/shots/1-tasks-initial.png`
and `3-live-edit-changes.png` to `docs/tasks.png` and `docs/live-edit.png`.
These show Chrome at a 1440×960 viewport and 2× device scale. `node
scripts/gate.mjs` before and `node scripts/gate.mjs --full` after passed
including the canvas test. The HTML fallback is a separate capture.

2026-12-24 · UI-1d. `node experiments/web/verify-canvas.mjs --serve`
read Chrome's accessibility tree before and after input, tabbed through
the three tasks, composed `に` and committed `日` through CDP. The model
received the committed text. No physical IME or screen reader tested.
`node scripts/gate.mjs` passed before and after (213 per implementation);
web verify, snapshots and lending passed too.

2026-12-24 · UI-1c. `node scripts/gate.mjs` before and `node
scripts/gate.mjs --full` after passed including native UI, Chrome and
213 fixtures per implementation. `node experiments/web/verify-canvas.mjs
--serve` checks composited pixels and four native control rectangles.
Against a server in a detached `7b70667` worktree with its own rebuilt
scene, `PORT=48379 node experiments/web/verify-canvas.mjs` failed at
1.10:1 for each task label. New task and lamp labels measured 17.72:1.
The desktop already used a light window. Both targets now set the label
foreground explicitly and draw the checkmark as text. Chrome chooses
the backend; this run does not qualify every GPU.

2026-12-24 · UI-1b. `node experiments/web/build-scene.mjs` stages Blood
v0.0.19's `start`, renderer and semantics. The host drains an event after
the Wasm borrow ends and returns the updated rows before paint. `PORT=48378
node experiments/web/verify-canvas.mjs` against the server on that port
passed keyboard input, lamp pointer click, reload, rejection, resume and
HTML fallback. The invisible editor remains for browser text input.
Label contrast and checkmark rendering are still pending. `node
scripts/gate.mjs` passed before and after (213 per target), plus web
verify, snapshots and lending.

2026-12-24 · UI-1a. `node experiments/web/build-scene.mjs` rebuilt the
preview. With `PORT=48377 node experiments/web/serve.mjs`, `PORT=48377
node experiments/web/verify-canvas.mjs` verified one open and five successive
caret positions. The build rejects a second surface constructor in the view.
The input is still HTML at this step. `node scripts/gate.mjs` passed before
and after (128 Blood tests, 213 fixtures per target), as did the web verify,
snapshots and lending scripts.

2026-12-24 · Blood UI is the desktop host and the default browser app
preview. The two targets share `ui_draw`. Browser controls retain native
keyboard handling and accessible names. `node experiments/web/verify-canvas.mjs`
checks first paint in Chrome, input, reload, resume, migration and recovery
after an unavailable scene. HTML also hosts the editor and inspector.

2026-12-24 · APP-2c. Tasks now have `:title String` and import `index-of`.
Blood UI passed eight native snapshots, input, reload, rollback and reset.
Web session tests checked Unicode
matching, dependency invalidation and both workspace formats. Saved v1
and v2 workspaces from `2b00b2a` round-tripped byte-for-byte and handled
the next event after returning to the original model. Legacy workspaces
keep the saved program and letter vectors; no source rewrite is attempted.
See [the text finding](findings/0011-text.md) for reproduction.

2026-12-24 · APP-2b. `node bench/text.mjs` passed 34 checks on native,
Wasm and a standalone executable using `preludes/text.lisp`. Invalid
half-open slices and decimal overflow yield `None`. Case conversion
is ASCII-only; literal search counts Unicode scalars. `node
bench/text-cost.mjs` measured 821 steps for the task search example
including library startup. See [the contract and costs](findings/0011-text.md).

2026-12-24 · APP-2a. `text-chars` splits strings into Unicode scalars.
`node scripts/gate.mjs --full` passed 128 Blood tests, 213 fixtures on
native, Wasm, Python and isolated Python, 62 core checks and direct and
indirect standalone calls. [Text finding](findings/0011-text.md).

2026-12-24 · APP-1. `node examples/expenses/run.mjs` checks and exports
20 journeys through `forma-data/v1`. Each reports `unimplemented`.
The examples reuse `preludes/journeys.lisp`; no domain behavior lives
in the host. The sample limits and two reporting links are assumptions
documented in `examples/expenses/README.md`. An unknown receipt, a
confirmed absence and an irrelevant unknown have separate outcomes.

2026-12-24 · CORE-3c. Action construction, execution and standalone
generation use `ActionOp`. Blood code constructing `Action` directly
must now supply an enum variant for `kind`. The syntax interpreter and
checker use `TreeOp`, including for splices. `blood test` changes
`succeed` to `fail` and `F#syntax-kind` to `F#syntax-token` after
lowering. `node bench/core-inventory.mjs` checks the operation tables
and guards against direct spelling comparisons in these consumers.
Names, pattern binders, type syntax and quoted data still carry text;
the dispatch checks cover executable expressions.
The full gate passed 128 tests, clean lint, 207 fixtures per target and
the standalone recovery example (42). `node bench/compare.mjs --baseline
build/before-core3.wasm` against `3308559` gave 1.018× arithmetic, 1.027×
closure, 1.018× record, 1.011× sumSquares and 0.990× fib10.

2026-12-24 · CORE-3b. Lookup retains a fallback tag for each of the 24
primitives and the two built-in optional names. Local and global bindings
still take precedence. A test changes `count` to `first` after lowering
and passes the original operation through a local alias. The Blood
`Value.Primitive` payload now includes the operation tag alongside the
printable name. This affects direct Blood pattern matches; portable data,
source and the session ABI do not expose that payload.
`node bench/standalone.mjs` verified generated numeric slots on repeated
references, different primitives and shadowing. The full gate passed 127
tests and 207 fixtures per target. `node bench/compare.mjs --baseline
build/before-core3b.wasm` against `49d22f5` measured 0.973×, 1.027×,
1.011×, 1.010× and 1.001× in workload order.

2026-12-24 · CORE-3a. Reserved calls now carry operator tags. A test
rewrites `+` to `-` and both delimiters after lowering and still obtains
42. Blood 0.0.19 introduced a `__udivti3` host dependency in the session
build's path handling. Using `--opt s` for that build preserved the
existing import list; the CLI and evaluator Wasm flags are unchanged.
`node bench/compare.mjs --baseline build/before-core3.wasm` compares
against the `3308559` evaluator. A cold comparison penalized whichever
engine ran second on arithmetic, so the test warms both modules first.
During compilation fib10 measured 1.183×. After the full gate passed
(126 tests, lint clean, 207 fixtures), arithmetic, closure, record,
sumSquares and fib10 measured 0.977×, 1.019×, 1.015×, 1.011× and
1.006× respectively. These timings are sensitive to concurrent builds.

2026-12-24 · EV-8. `node bench/first-contact.mjs` reproduced 171/192
matches on the original draft. The [finding](findings/0009-first-contact.md)
links the frozen implementation and 35 logged questions. Clarified
the draft, added 15 fixtures, corrected Python printing and closed-record
checks, and aligned diagnostic categories in the Blood adapter. Native,
Wasm, Python and isolated Python passed 207/207. The independent model
passed 56 core fixture values or error categories. The first-contact
adapter has deliberately not been tuned to the tests.
`node bench/fuzz.mjs --model --seed 1 --count 10000` retained the
EV-4 digest, and `node bench/soundness.mjs --seed 1 --count 10000`
retained the EV-5 totals after the Python changes.

2026-12-24 · CORE-2. `node bench/fuzz.mjs --model --seed 1 --count 10000`
agreed with native, Wasm, Python and unchecked Wasm on the original EV-4
corpus (`dbf3c50ad0eee84472599066081f481e3b1f77c776355067b352d6c99befb736`).
`node bench/core-cases.mjs` checked 47 fixture values or error categories,
a rejected overgeneral signature and 10,000 recursive calls. The
[model](CORE.md#executable-model) has its own reader and type checker.
Source spans and resource counters are outside this comparison.

2026-12-24 · EV-9. `node bench/step-sweep.mjs` compared every allowance
from zero through first success on ten programs. Native, Wasm and standalone
agreed at 182 boundaries, including identical exhaustion sites for shared
and independent vector comparisons. [Counts and limits](findings/0010-step-boundaries.md)
are specific to the current runtime. The first executable launch exceeded
a five-second process timeout; the sweep now allows 30 seconds per launch.

2026-12-24 · EV-7. `node bench/fuzz.mjs --standalone --seed 1 --count 51`
compiled three programs per generated rule. All executable values agreed
with native session, checked and dynamic Wasm, and Python. Input digest:
`7d7a419939cf388883e4f5f5009864b0cd06341f16ec810d8552e2eb86f45993`.
The emitter rejects `quot` even in dead branches. The [standalone
profile](bench/README.md#standalone-executables) exercises multiplication
and a skipped bounds error instead, and lists rules without generators.

2026-12-24 · EV-6d. `node bench/fuzz.mjs --feature actions --seed 1 --count 10000`
twice produced `b844150c2881c87d15d5852cc28edc2a8a110ddbcc17e54c19158fc63a7753fb`.
All four targets agreed on 5,000 local providers and 5,000 caught failures.
`--count 100 --plant` reduced 21 forms to `(+ 0 0)` at index 2. All
requests stay local; this does not exercise host grants or cancellation.

2026-12-24 · EV-6c. `node bench/fuzz.mjs --feature templates --seed 1 --count 10000`
twice produced `8ba95cd09ccdfb4dec1ea5f2cc507a59575182f4d1134030a232c1f616c2f511`.
The four observations agreed for 5,057 declaration groups and 4,943 rest
splices. `--count 100 --plant` reduced the first case from twelve to eight
forms. This suite varies the arguments to two fixed L2 templates.

2026-12-24 · EV-6b. `node bench/fuzz.mjs --feature classes --seed 1 --count 10000`
twice produced `d5cf17249bd7b298349b2fb2705fe1ca0c986cffdcc5a2ecb19a5da7089a793f`.
All four observations agreed for T5 (3,334), T6 (3,333) and T9 (3,333).
`--count 100 --plant` reduced 27 forms to `(reduce + 0 [0])` at index
1. The generic instance recurses through at most four boxes.

2026-12-24 · EV-6a. `node bench/fuzz.mjs --feature tagged --seed 1 --count 10000`
twice gave `0b9afce9b717bf984aedf5cf2e891cca0e166c89396787fb7d15dcbbeb9adbd4`.
All 5,000 T4 and 5,000 T7 samples agreed across checked native, Wasm,
Python and unchecked Wasm. `--count 100 --plant` shrank the index 2
failure from ten forms to `(reduce + 8 [0])`. The indexed family and
reader are fixed; the payloads and branch selection vary.

2026-12-24 · EV-5. `node bench/soundness.mjs --seed 1 --count 10000`
compared 30,000 inputs across native, Wasm and Python. All mutations
were rejected and all runtime failures matched N1 or D2. An initial test
could select an omitted operand; the driver now verifies each source
changes. See [method and limits](findings/0008-checked-failures.md).

2026-12-24 · EV-3. `node conformance/run.mjs --coverage` enumerates
27 rules from the spec and counts 192 distinct fixtures. Each rule has
at least three ordinary successes and two rejections or erasure boundaries.
`node bench/independent.mjs` passed 192/192 with relocated inputs.
The new cases exposed a Python `None` constructor/value disagreement and
a provider mismatch site discrepancy. T3 and E1 now state the expression
syntax and provider-record location explicitly. Coverage measures counts;
it cannot establish that all interactions are covered.
`node bench/gate-failures.mjs` caught the removed T2 rule, incorrect
fixture result and deliberately failing Blood test at their respective stages.

2026-12-24 · WRITE-2. [Three findings](README.md#findings) reproduced
from a clean local clone of `a327974` with the README tools on macOS.
`node scripts/gate.mjs --full` passed with 125 uncached Blood tests.
`node bench/revise-fuzz.mjs --seed 1 --count 1000` matched all 5,000
edits. `node experiments/web/snapshots.mjs` passed. `./forma emit-json
examples/lending-explore.lisp` and `node bench/lending.mjs` agreed on
three changes and the first witness. This was a single-host test.

2026-12-24 · LIVE-5. `node experiments/web/snapshots.mjs` verified
live and fresh-session upgrades from v1, rejection before publication,
v2 round trip, undo/redo and subsequent task updates. With the canvas
server on 48139, `PORT=48139 node experiments/web/verify-canvas.mjs`
exercised both migration buttons and undo in Chrome. [Finding](findings/0004-task-migration.md):
the host accepts one known task model transition, with unchanged dependencies.

2026-12-24 · MIN-1. `node bench/vector-library.mjs` passed five D2 cases
and callback locations on all three implementations. D1 equality changed
for all three closures. `node bench/compare.mjs --vector-library` measured
123.10 vs 2,447.53 µs on sumSquares. [Costs and counterexample](findings/0003-vector-library.md)
explain why the 17-line experiment stays under `bench/`. Production
counts use `wc -l *.blood` and `wc -l preludes/*.lisp`.

2026-12-24 · CORE-1. [Core rules and inventory](CORE.md) cover B1–2,
N1, D1–2 and T1–2. `node bench/core-inventory.mjs` checks 21 successful
expression variants and 24 primitive names against Blood. `Invalid` is
excluded, and grouped syntax and action operations count once per variant.
The four registries match `b7f7cc0`. The rules assume sufficient resources
and exclude type-directed absence conversion and effects. This inventory
does not establish soundness or minimality.

2026-12-24 · LIVE-10. `node bench/revision-memory.mjs 10000` alternated
the signed README example under 32 MiB per engine. Wasm peaked at
15,138,816 bytes of linear capacity and 8,508 bytes of replay messages.
The isolated native worker peaked at 8,241,152 mapped bytes sampled after
calls (excludes process overhead and host allocations). Both survived a
failed checkpoint and forced allocation failure with numbering intact.
One CLI undo and all 29 browser undo steps passed. Every 30th revision
requires a full check; dead syntax can survive until then. The session
adapters trim recovery history on success. Raw native clients need the
[checkpoint field](native/README.md#isolated-workers) for log trimming.
`node bench/revise-fuzz.mjs --seed 1 --count 1000` remained clean.

2026-12-24 · LIVE-2. `node bench/revise-fuzz.mjs --seed 1 --count 1000`
matched clean sessions for 4,203 accepted edits and 797 rejections on
both targets. No divergence required a fixture. The full gate samples
20 sequences. See [reuse by edit and sampling limits](findings/0002-generated-revisions.md).

2026-12-24 · LIVE-9g. `node scripts/gate.mjs --full` covers imported
function edits, rejected caller types and changed imports on native and
Wasm. `node experiments/web/verify.mjs` changes the task heading and
checks that the graph survives: 29 definitions reused, `view` and `ui-check`
rechecked. `node bench/sessions.mjs` rejects a checked candidate in the
host validator, checks rollback and exercises macro fallback. The browser
keeps a single session and replays accepted requests if validation fails.
Reuse currently requires stable declarations and no new global references
in one edited module. The [project API](EMBEDDING.md#editing-a-project)
documents fallback conditions and the bounded recovery log.

2026-12-24 · LIVE-9f. The definition index now accepts reordered names.
`node scripts/gate.mjs --full` compares reordered functions, an eager
dependency moved too late, and a forward reference split by an initializer
against fresh native and Wasm sessions. `node bench/sessions.mjs` exercises
24 permutations of a four-binding file. The valid orders keep the chain
`base`, `f`, `cached` in that order, with `spare` anywhere. Reused bindings
still retain their original diagnostic positions.

2026-12-24 · LIVE-9e. `node scripts/gate.mjs --full` checks removal from
the type and runtime environments. Deleting `added` reused all five
surviving definitions. Deleting `f` while `a` still calls it failed and
the original `f` remained callable. Complete replacement with no shared
names still takes the rebuild path. Removed syntax remains in the arena.
`node bench/sessions.mjs` also exercises all 16 subsets of four definitions;
eight were rejected for a missing dependency, with the prior result intact.

2026-12-24 · LIVE-9d. `node scripts/gate.mjs --full` includes an insertion
in the middle of a file and a duplicate-name attempt in `bench/revisions.json`.
The revision index maps names to the previous form and signature, so
shifting later declarations no longer makes their source appear changed.
Duplicate bindings are sent to the full checker for located diagnostics.

2026-12-24 · LIVE-9c. In `./forma repl` enter `(define divisor 2)`,
`(define quotient (quot 12 divisor))`, `(define answer (+ quotient 1))`,
`(define other 7)` and `(define divisor 3)`. `:changes` showed one reuse
and three rechecks. `:compare answer` yielded 7 and 5. Replacing the
divisor with zero failed during evaluation and retained 5. The shared
revision cases in `node scripts/gate.mjs --full` also check propagation
through a closure and reject reading a later reused value. Forward edges
crossing an eager initializer require checking the entire sequence.

2026-12-24 · LIVE-9b. `./forma repl` with signed identity `f`, forwarding
`g` and independent `other`: changing only `(signature f (-> Int Int))`
to `(signature f (-> Bool Bool))` and resubmitting the same definition
changed `:type g` to `(-> Bool Bool)`, rechecked two, reused one and
restored `(-> Int Int)` on `:undo`. `node scripts/gate.mjs --full` exercises
the same signature-only change with valid and invalid callers on both
session targets. Comparison uses source text, so cosmetic edits can recheck.

2026-12-24 · LIVE-9a. Run the signed `./forma repl` example in README.
`:changes` reported `fee` and `total` rechecked, `other` reused; `:compare`
gave 12 and 14. The invalid Boolean edit kept the signature and undo
restored 12. `node scripts/gate.mjs --full` includes the shared signed
revision cases in both session suites. Signatures travel with their
definitions; the unit counted is one binding even when two forms are checked.

2026-12-24 · EV-4. `node bench/fuzz.mjs --seed 1 --count 10000` twice
produced `dbf3c50ad0eee84472599066081f481e3b1f77c776355067b352d6c99befb736`.
All 10,000 checked Int results agreed on native, Wasm and Python, and
matched unchecked Wasm. The round-robin templates cover R1, B1–2, N1,
D1–2 and T1–4 (1,000 each). `node bench/fuzz.mjs --seed 1 --count 100 --plant`
found the private Python addition mutation at index 2 and reduced 14
parenthesized forms to `(+ 0 0)` (0 versus 1). No real discrepancy
needed a fixture. [Generator bounds](bench/README.md#generated-agreement-checks)
exclude overflow, implicit T3 conversion and non-Int final values.

2026-12-24 · EV-2. `node scripts/gate.mjs` passed 122 Blood tests, lint
and 161/161 checked cases per implementation. `node bench/independent.mjs`
passed all 161 relocated cases. `node bench/agreement.mjs` found 74 equal
values, two different values and one dynamic failure per target. All three
exceptions require T3 construction. [Finding 0001](findings/0001-checked-and-dynamic.md)
records the scope of A1. The unchecked comparison runs on both Blood targets.

2026-12-24 · EV-1. `node scripts/gate.mjs --full` passed all 13 stages:
CLI, Wasm and native builds, 122 Blood tests, lint, 157 conformance cases
each on native, Wasm and Python, both session suites, web, snapshots and
lending. `node bench/gate-failures.mjs` ran the gate twice in a disposable
copy. An assertion stopped it at Blood tests and a wrong expected value at
native conformance. The full gate exercises the web workspace in Node;
Chrome and desktop rendering still require their separate build recipes.

2026-12-24 · Final regression pass. A replacement could introduce a
reference to a later REPL cell and break a subsequent full replay. The REPL
now rejects this edit; whole-file revisions retain recursive groups.
`:changes` lists reused names as well as counts. Snapshot tests also reject
invalid selected source, extra grants, unexpected model fields and invalid
indices with valid checksums. After rebuilding the CLI, native, Wasm and
desktop targets: Blood 122/122, lint clean, native sessions 10/10, native
and Wasm conformance 157/157 each. The session, sharing, web, fresh-process,
Chrome, desktop and lending checks above passed.

2026-12-24 · [Lending exploration](examples/lending-explore.lisp).
`./forma emit-json examples/lending-explore.lisp` compared book limits 5
and 4 for borrowed 0–6, today 0, 1 or 100 and both overdue flags. Three
of 42 decisions changed. The lexicographically smallest by borrowed, day,
then overdue (false first) was `(4, 0, false)`: approved with due day 21
became limit with due 0. `node bench/lending.mjs` replayed the generated
account in a fresh Wasm project, checked the native report and enumerated
all 42 inputs again. The original three journeys still pass. This comparison
addresses only the listed bounds and the Books rule.

2026-12-24 · Shared scene. `BLOOD=blood sh experiments/blood-ui/build.sh`
and `python3 experiments/blood-ui/verify.py` passed eight native snapshots
and live watching. Follow the [canvas build](experiments/web/README.md#blood-ui-canvas)
and run `node experiments/web/verify-canvas.mjs` against the server. Headless
Chrome verified painted counts, search and Backspace, Tab/Space selection,
live reload, rejection, saved workspace resume, lamp and DOM switching.
The `ui.web` surface uses desktop drawing code and rebuilds per view.
HTML supplies native inputs. Fixed-size layout, no screen-reader qualification.
Blood 121 passed, lint clean, conformance 157 each on native, Wasm and Python.

2026-12-24 · [Workspace v1](experiments/web/README.md#portable-workspaces).
`node experiments/web/snapshots.mjs` saved a filtered, toggled task list,
exited the writer, restored into fresh Wasm, compared the next toggle and
exercised redo. Truncation, changed bytes, version and dependency mismatches
failed without publishing a candidate. `node experiments/web/verify.mjs`
passed. The profile covers the task and lamp models and requires matching
local dependencies. No host grants are restored.

2026-12-24 · Project sessions. `std.sys.MemFs` pulled `pthread_self` into
Wasm. The linker now asks a Blood `ModuleSource` layer for each file.
Project sessions use the supplied map; filesystem commands retain bounded
reads. `session.project` atomically replaces the entire program. The browser
imports the original sequence module and binds its exports for the REPL.
After `blood build`, `node scripts/build-native.mjs`, `node scripts/build-wasm.mjs`,
run `node experiments/web/verify.mjs` (same task initializer through CLI and
Wasm, private/missing/cyclic imports, imported edit, empty and boundary cases,
parse exhaustion and rollback), `python3 bench/native.py` (10 passed),
`node bench/sessions.mjs`, `blood test` (121 passed), `blood lint` (clean),
`node conformance/run.mjs` (157 per host) and `./forma run examples/sequence.lisp`
(12 true). Project edits still rebuild the graph.

2026-12-24 · Incremental replacement. After `blood build`, `node scripts/build-native.mjs`
and `node scripts/build-wasm.mjs`, run `blood test` (121 passed), `blood lint`
(clean), `node conformance/run.mjs` (157/157 each), `python3 bench/native.py`
(nine passed), `node bench/sessions.mjs` and `node experiments/web/verify.mjs`.
The README REPL example with `(define other [n] n)` added before replacement
reported one reuse and two rechecks. Comparison gave 12 and 14, Boolean
replacement failed, and undo recovered 12. [Shared cases](bench/revisions.json)
cover transitive callers, lexical shadowing, recursion, signature fallback
and failed evaluation. Blood resolves the complete file and checks only
affected unsigned functions. Old syntax stays allocated, and mixed files
including the browser UI retain full checking. See [embedding](EMBEDDING.md).

Newest first. Add an entry when behavior, scope or a design decision changes. Use `date · milestone · change`, then record evidence and remaining limitations.

### 2026-12-23 · Independent implementation and Blood interfaces

`conformance/reference.py` implements reading, type inference and evaluation using the Python standard library. The runner supplied only IDs and sources. R1, B1, B2, N1, D1, D2, T1 and T2 passed 40/40. The remaining 117 cases (T3–T11, L1–L7, E1–E2) are excluded from that result. This measures fixture coverage; full-draft qualification remains open.

The checker compares type constructors structurally and normalizes applied instance patterns at their source. `bench/phases.mjs` checks public phase functions for callers including linked templates. Session clients opt in to structured errors; the editor preserves expansion frames when renumbering nodes. The LSP regression checks UTF-16 ranges and ordered related locations, and the C ABI regression sends the original eight-counter request without new fields.

### 2026-12-23 · Measurements · Blood 0.0.19 and v1 `2bcc5dbe`

Local medians, µs per warm program, from `bench/compare.mjs`, `bench/check.mjs` and `bench/expansion.mjs`. The expansion endpoints return different outputs: v2 serializes frames and v1 constructs a located AST. Fresh processes took 4.80 ms native, 49.26 ms Wasm and 74.70 ms v1. Timing varies with other builds on the machine.

| Operation | v2 Wasm | v1 JS |
| --- | ---: | ---: |
| Evaluate arithmetic | 5.52 | 46.34 |
| Evaluate closure | 14.56 | 68.24 |
| Evaluate record | 7.66 | 45.89 |
| Sum squares | 129.84 | 239.75 |
| Fibonacci 10 | 187.01 | 118.11 |
| Check arithmetic | 7.02 | 108.20 |
| Check closure | 23.21 | 237.97 |
| Check record | 11.00 | 80.84 |
| Check match | 31.95 | 203.42 |
| Expand one call | 28.79 | 54.28 |
| Expand 32 calls | 149.14 | 618.13 |

Fibonacci remains slower. After 500 evaluations and forced GC, median Node process RSS over five runs was 89,063,424 bytes for Wasm and 131,661,824 for v1. This includes the host and JIT. After the type comparison changes gzip sizes were 254,469 versus 248,366 bytes dynamic and 377,229 versus 476,847 combined. The persistent Wasm session was 482,073 bytes.

`bench/sharing.mjs --wasm` measured vector updates/forks at 0.77/0.59 ms and record updates/forks at 1.33/1.31 ms. `bench/session-sharing.mjs` retained 16 forks across loads. With 128 elements linear memory grew from 11,075,584 to 12,124,160 bytes (36.2 µs/read); with 1,024 elements it grew from 12,320,768 to 20,316,160 (161.5 µs/read). Both stayed flat for 51 further reads. Escaping snapshots detach from the execution arena. The measurements include compiler state and transient high-water marks. Persistent sharing would need ownership across rollback, disposal and budget accounting; per-operation allocation remains unmeasured.

### 2026-12-23 · Blood · Phase namespaces

`forma.checker.check_interruptible`, `forma.expander.expand_phase` and `forma.evaluator.execute_steps` own checking, expansion and execution. The root namespace coordinates sessions, holds shared contracts and protects the collection arena. Computed templates call the evaluator through `closure` and `eval`; `PhaseCheck` supplies the checking policy. `node bench/phases.mjs` checks direct qualified references and the three entry points. These namespaces share a single Blood package and build.

The initial representation exceeded the 2 MiB Wasm evaluation test and exhausted the stack on 115 nested vectors. Sharing path storage, boxing diagnostic details and separating call inference restored both tests without changing limits. `node bench/budgets.mjs` and `node bench/sessions.mjs` passed. Rebuilt gzip sizes: 254,559 bytes dynamic, 377,222 combined and 474,113 persistent. Both targets passed 157/157 conformance cases. The 93-case v1 audit retained six reviewed differences and all ten paired regressions passed.

### 2026-12-23 · Blood · Structured diagnostics

Source nodes retain byte positions and share the path prefix with the rendered site. Located errors expose a primary `Location`, diagnostic kind and ordered expansion frames alongside the existing rendered message. The editor checks unbound names directly and indexed matching distinguishes cancellation structurally. Generated-site and host adapters still accept printed positions. Blood passed 121 tests including a path containing the former diagnostic separator. Both conformance targets passed 157/157.

### 2026-12-23 · Blood · Type and core enums

`Ty` distinguishes inference variables, instance parameters, named types, predicates and structural constructors. `Core` stores lowered expression variants and operand indices in the syntax arena. The checker, interpreter and emitter share these variants. Variable-length operands still use arena children. Blood passed 120 tests, native and rebuilt Wasm passed 157/157 each, and the Wasm session regressions passed.

### 2026-12-23 · Documentation · Split the reference guides

The README links to language, embedding, host and package guides. Deployment changes formerly recorded there: the persistent build now uses Binaryen's `wasm-dis` and `wasm-as` to route growth through the host. The bounded stateless modules now import `env.memory` and `env.forma_grow_v1`. `Budget` no longer derives `Copy`; clone it for an independent allowance.

### 2026-12-23 · Protocol · Optional trace fields

Section 7 permits opt-in additive fields under draft.1 when omission preserves earlier observations. L7 still requires trace support.

### 2026-12-23 · Diagnostics · Budget classification

The evaluator, generated runtime, editor and indexed matching use an exhaustion flag. A source path containing `budget exhausted` no longer hides the trace of a genuine runtime error. Blood passed 120 tests and both targets passed 157/157. Frames remain JSON lines in diagnostic strings to preserve CLI and session consumers; a structured transport for failed calls would need its own compatibility tests.

### 2026-12-23 · Conformance · Equality, shadowing and numeric extensions

Three cases cover closure and primitive equality, a reserved primitive and a shadowable one. Portable inputs exclude floating-point literals; the Blood extension accepts mixed addition. The suite contains 157 cases.

### 2026-12-23 · Conformance · Binding, data and action boundaries

Nine cases bring the suite to 154. Native module loading now reports repeated globals at the second definition like Wasm. Distinct failure payloads identify the first failing release and verify that a body failure wins over cleanup.

### 2026-12-23 · Conformance · Reader and type grammar verification

Verified the reader prefixes, template rest and arity rules, and `read_type` against the implementation. Applied aliases and unary constructor parameters are valid. `Symbol` also occurs outside slot declarations. A direct short template call reports the opening parenthesis; L7 covers generated calls.

### 2026-12-23 · Typeclasses · Nested instance heads

`node conformance/run.mjs` passed 145/145 native and 145/145 Wasm. The 15 T11 cases exercise nested vectors, tagged families with multiple parameters, repeated variables, reordered evidence, aliases, missing evidence, invalid arity, overlap in either order and nondecreasing prerequisites. Outer types still select the implementation; element types constrain its applicability. `examples/nested-instance.lisp` produced `[42 7 0]` in the interpreter, Wasm and standalone, with four standalone budget boundaries checked.

Blood passed 119 tests with zero lint findings. Host tests cover deferred constraints, rollback and retry. The pinned v1 comparison retained 53 matching types, 34 matching rejection categories and six reviewed differences. A stress test exposed a Wasm stack trap evaluating 115 nested vectors. Separating literal and call evaluation made `node bench/budgets.mjs` pass at that depth, including depth and solver exhaustion followed by retry. Gzip sizes: dynamic 263,084 bytes, combined 394,773 bytes, persistent 491,705 bytes.

### 2026-12-23 · Conformance · Review of the spec, goals and coverage

A read-through found the L7 work passing while several rules lagged their text. SPEC.md now gives grammar productions for quasiquotation, unquote and splicing, applied tagged families in types, the macro rest spelling `name ...` and `check/macro-arity`. The T1 paragraph on open-record `assoc` moved below the type grammar. GOAL.md lists the fixture gaps: no successful T4 match, no N1 division by zero, and no rejection or boundary case for B1, T3 or E2. This entry changes documents only; no fixture or implementation changed.

Open: traces travel inside `Problem.message` and the evaluator matches the text `budget exhausted` to decide whether to attach one. The trace field was added under `forma/2-draft.1` as an optional extension without a new draft identifier.

### 2026-12-23 · Collection workloads in Wasm

`node bench/sharing.mjs --wasm` verified 1,200 vector appends and 900 updates to a 48-field record, with and without forks. In one local run the warm Wasm medians were 1.28/0.56 ms for vectors and 1.37/1.33 ms for records (without/with forks). Each program ran in a fresh instance. After three warmups, linear memory stayed at 2,490,368 bytes for vectors and 2,293,760 bytes for records through nine measured calls. These are whole-instance capacities including parsing. Per-operation allocations remain unmeasured. JIT warmup and run order can affect timing.

### 2026-12-23 · Standalone sharing, generic instances, indexed matches and computed literals

Generated Blood uses invocation-local version arenas for `conj` and `assoc`. Linked initializers keep owned data so a loaded app survives its startup budget. `node bench/aot-sharing.mjs` compiled two internal tests that inspect parent indices, check 1,026 indexed reads and retain earlier records through 70 edits. `node bench/aot-domain.mjs` matched output and exact and one-unit-short step, memory, temporary and output allowances for forks, compaction, equality, the recursive indexed evaluator, generic method dispatch and computed reminder data.

T6 covers unary instance prerequisites, including nested resolution and missing evidence. T7 checks scalar constructor indices and sibling-arm isolation. L3 evaluates template-authored primitive expressions in an empty environment and rejects executable caller arguments. The emitted reminder contains `num(172800000)`. Computed results are data; arbitrary syntax generation and general compile-time functions remain open.

Native and Wasm each passed 65/65 conformance cases, including expansion into two typed domain declarations and an inert string containing effect syntax. The 93 pinned checker fixtures retained six reviewed differences. The runtime, combined and session Wasm builds measured 231,871, 334,696 and 427,022 gzip bytes.

### 2026-12-22 · SQL · Scoped SQLite transactions

The [adapter](sql/sqlite.mjs) holds one connection for one Wasm invocation. `Sql.Transaction` authorizes the scope; Blood checks each operation grant. Trusted mutations return checked rows. Savepoints undo partial statement failures, and the host commits only after validating the full outcome. An escaping failure or rejected invocation rolls back. Replay dispatches no SQL.

`node bench/sql-transactions.mjs` exercises read-your-writes, grant denial, connection exclusion, caught and escaping failures, deferred commit errors, interrupted work, exhausted budgets, retry and offline journal validation. Transactions exclude unrelated providers and nesting. SQLite steps remain synchronous.

### 2026-12-22 · Conformance · Separate the language contract and delivery goals

The initial `forma/2-draft.1` contract has portable fixtures for checked programs, typed domain declarations and effects. `node conformance/run.mjs` runs the same inputs against native and Wasm. Both targets share the Blood implementation. Cross-implementation coverage, multi-file projects, host protocols and artifact profiles remain open. The historical `bench/parity.mjs` comparison still measures v1 behavior separately.

### 2026-12-22 · Language and SQL · Explicit signatures and required nullable fields

`signature` works on functions, services and typeclass methods. `:` still supports legacy declarations and expression annotations. `(Nullable T)` supports Int, String and Bool with `nil` as the null value. `nullable-or` supplies a typed fallback. Presence is independent of nullability. Schema export and import use `[scalar, "null"]` as the JSON Schema type.

All 105 Blood tests passed with zero lint findings. `node bench/sql-nullable.mjs` checks mixed rows, exact integers, null and falsy parameters, mutations, invalid replies and offline replay. Both existing SQL suites passed. All 93 checker fixtures agreed across native and Wasm with six documented v1 differences. Native standalone compilation returned `{:n 42 :flag false}` for a nullable record.

### 2026-12-22 · HTTP · Native Blood loopback serving

The [listener](scripts/http-socket.blood.in) reuses a compiled app with a fresh budget, grant decision, service mode, journal and cancellation flag per request. It serves one HTTP/1.1 request per connection, one connection at a time. A watcher signals cooperative cancellation on disconnect or deadline. The host must supply responsive providers. TLS, concurrent workers and Linux verification remain open.

`node bench/socket.mjs` matched ten generated-client responses across Blood, Node and the in-memory adapter, including typed failures and grant denial. Framing limits, malformed input, blocked provider timeout, disconnect, retry and token checks passed. `node bench/linked.mjs` compared cancellation before acquisition and during scoped work against the interpreter. All 126 HTTP/RPC/MCP descriptor comparisons passed.

`node bench/socket-perf.mjs` on macOS measured median startup of 1.72 ms for Blood and 49.83 ms for Node, 584 and 394 requests/s respectively, and 3,344 and 63,536 KiB idle listener RSS. Three runs each used ten warmups and 100 sequential authenticated lookups. Node launches a fresh worker per request; idle RSS excludes its transient workers.

### 2026-12-22 · SQL · Service dispatch and replay

`invokeAsync` lets a persistent Wasm session suspend at a granted service request, validate a JavaScript provider's reply in Blood and return an outcome with events. The [SQLite provider](sql/sqlite.mjs) registers a trusted prepared SELECT under `Sql.<query>`; Forma supplies typed parameters and receives checked rows. The [example](examples/sql-model.lisp) catches `SqlFailure`. Cancellation yields every 64 rows when an abort signal is present. A synchronous SQLite step can still block.

`node bench/sql.mjs` verifies denial before dispatch, exact integer handling, ordered queries, shared request limits, malformed live and replay replies, in-flight abort, retry and typed failure recovery. After dropping the table, successful and failed journals replay without provider calls. `node bench/sessions.mjs` checks masked cleanup after cancellation or a thrown provider error, plus offline call isolation. Native C sessions remain offline.

The persistent Wasm module measures 387,870 gzip bytes. All 105 Blood tests and six native integrations passed. Restored public `Budget` literal construction across Blood namespaces after the scoped-resource change; 126 adapter comparisons and ten socket loopback cases passed.

### 2026-12-22 · Editor · Declaration checkpoints and diagnostic recovery

The [Blood editor worker](editor.blood) stages a fresh source bundle, resolves and expands it, then compares source locations and syntax in declaration order. It reuses a checked prefix only at a shared group boundary. Each worker keeps up to 16 checkpoints. Failed groups roll back solver state and bindings while retaining spent budgets. Later independent declarations can still supply editor information. Recovery suppresses unbound references to rejected definitions and stops at 16 checker diagnostics. The [transport](scripts/forma-lsp.mjs) processes edits in order with at most four resident workers.

`node bench/lsp.mjs` verifies reuse, invalidation of unsaved imports and forward groups, diagnostics alongside unfinished forms, repair and six comparisons against fresh inspection. All 105 Blood tests passed, including reduced checker work and rollback after a failed budget. A separate local comparison matched all sites across 100 randomized edits to 60 definitions. In a 501-form worker sample, all 12 last-definition edits reused 500 declarations. Parsing, expansion and checking the affected suffix still run on every edit.

### 2026-12-22 · Editor · Incremental edits and prefix recovery

The [stdio transport](scripts/forma-lsp.mjs) applies sequential UTF-16 changes, tracks each successfully inspected project's source files and skips unrelated open projects. A syntax error or unknown symbol can trigger up to three fresh prefix checks while preserving the original diagnostic. [Protocol tests](bench/lsp.mjs) verify CRLF and astral characters, multiline recovery, removal of renamed symbols, changes to unsaved dependencies and restored hover after repair. The compiler still checks each affected snapshot from scratch.

### 2026-12-22 · Artifacts · Validated imports

The [Blood importer](import_artifact.blood) returns host `Data` without evaluating code. `forma import-json artifact.json [schema.json]` validates the envelope, optionally checks the value against the exported schema subset and writes normalized JSON. Schema selection is explicit because v1 projects schemas and records into the same JSON representation. [End-to-end checks](bench/end-to-end.mjs) cover generated customer and optional union schemas, both signed integer bounds, malformed and incompatible inputs, duplicate keys, unsupported schema constraints, exhausted limits and empty stdout on rejection.

### 2026-12-22 · Effects · Scoped resources

The scoped-resource build passed 103 Blood tests, six native integrations and 93 native/Wasm checker comparisons. Sharing the evaluator and solver across cancellation masks reduced runtime Wasm from 255,714 to 218,228 gzip bytes. Combined and persistent modules measured 312,475 and 372,160 bytes before adapters.

`with-resource` binds the acquired value in separate body and release closures. The checker requires release to return `Effect Unit` and combines all three sets of requirements and typed failures. Acquisition and cleanup defer cooperative cancellation. The same grants, journal and remaining budgets apply throughout. Hard termination or exhaustion can still prevent cleanup.

The [linked host tests](bench/linked.mjs) compare nested releases, denied grants, acquisition failures, malformed replies and cancellation between interpreted and compiled execution. [Interpreter tests](actions.blood) check the exact handles released during cancellation and reject missing or altered replay events. All 138 standalone AOT cases passed; [the example](examples/scoped.lisp) returned `[42 -1 -2]` at nine requests and failed at eight. Persistent Wasm sessions verified rollback and retry.

### 2026-12-22 · Effects · Direct-style bodies

The [lowerer](direct.blood) translates `(effect expression)` and `(await action)` into `succeed`, lexical closures and the same bind operation as `do!`. The first continuation defers pure work until execution. Awaited operands run in source order; `if` and `match` select one branch and check the union of possible effects. New function bodies require their own `effect`. Generated names use the reserved namespace. Lowering charges work and temporary storage and limits generated nesting to 128 levels.

The [example](examples/direct-effects.lisp) returns `[42 40 -1]` for a write, a read and a recovered failure. The [linked host](bench/linked.mjs) preflights both grants before execution and skips the write after a failed read. Wasm sessions passed lowering and request exhaustion, rollback and retry. LSP hover reported both requirements and the escaping error. [Local measurements](bench/README.md#direct-style-effects--2026-12-22) show a 25% checked execution overhead against `do!` on this example. With the JS adapter, gzip delivery is 218,465 bytes runtime and 311,952 combined. The persistent Wasm module is 372,395 bytes.

### 2026-12-22 · Checker · Explicit polymorphic recursion

The [planner](core.blood) recognizes signed self calls. The [checker](groups.blood) makes written signatures available before inferring unsigned components, instantiates types and row predicates independently at each use, then checks signed bodies against rigid parameters. A failed check rolls back provisional bindings. Unsigned cycles retain monomorphic inference. This supersedes the shared assumptions for signed functions in the previous milestone.

The [example](examples/polymorphic-recursion.lisp) nests its value in a vector and reverses callback rows on each call. Interpreter, standalone AOT and persistent Wasm returned `[42 -1]`. Interpreter and AOT matched at 149 steps, one request, 10,285 logical memory bytes, 92,903 temporary bytes and seven output bytes. [Regressions](bench/aot.mjs) cover self calls, fully and partially signed cycles, missing constraints, incorrect results, unsigned infinite types and budget boundaries. 97 Blood tests passed with zero lint findings, 127 AOT programs, 126 adapter comparisons, six native integrations, Wasm rollback, LSP, budgets and end-to-end checks. Native and Wasm checkers agreed on all 93 pinned fixtures. Gzip sizes: 209,033 bytes runtime, 302,511 combined, 367,948 persistent.

### 2026-12-22 · Checker · Explicit recursive group signatures

The [planner](core.blood) preserves signature steps and lets adjacent functions refer across them. The [checker](infer.blood) specializes each cycle against flexible instances of its declarations, then verifies each written signature with independent rigid variables. Written and inferred callback constraints propagate to every entry. Recursive calls still share monomorphic assumptions. Eager definitions still end a group.

The [signed example](examples/recursive-signatures.lisp) returned `[42 42]` in the interpreter, standalone AOT and persistent Wasm. Interpreter and AOT matched at 123 steps, 11,907 logical memory bytes, 146,466 temporary bytes and seven output bytes. Mixed signatures, an unrelated polymorphic helper, residual failures, invalid names, conflicting signatures, missing predicates, row kinds, LSP hovers and Wasm rollback passed. Verification: 93 Blood tests, zero lint findings, 123 AOT programs, 126 adapter comparisons, six native integrations, budget and end-to-end suites. Native and Wasm checkers agreed on all 93 pinned fixtures. Gzip sizes: 209,438 bytes runtime, 305,332 combined, 367,805 persistent.

### 2026-12-22 · Effects · Operation handlers and typed recovery

[`handle`](examples/handlers.lisp) installs effectful operation clauses and typed recovery clauses. The [checker](effects.blood) removes protected requirements before merging operation effects, then subtracts recovered failures before merging recovery effects. Clauses execute under the surrounding providers. Operation success resumes once; recovery returns the result of the whole action. The [linked example](examples/users-app.lisp) discharges `Scores.load` locally and retains `Users.find`, `Users.save` and the escaping failure `Rejected`. Grant checks run before execution, including for recovery-only calls. Only external operations enter the host journal.

Interpreter and AOT returned `[42 40]` with matching minima of 104 steps, four requests, 6,826 logical memory bytes, 54,202 temporary bytes and seven output bytes. Verification passed 91 Blood tests, zero lint findings, 119 standalone AOT programs, linked grant and journal checks, 126 adapter comparisons, ten socket comparisons, six native integrations, Wasm rollback and retry, budgets, descriptor elaboration and LSP. Native and Wasm checkers agreed on all 93 pinned fixtures. Gzip sizes: 208,828 bytes runtime, 305,337 combined, 363,303 persistent.

### 2026-12-22 · Checker · Constraints across recursive functions

The [checker](infer.blood) collects inputs across each strongly connected component before defaulting recursive result rows. It resolves and deduplicates shared callback obligations, then attaches them to each member's generalized scheme. Independent helpers within the same forward-reference span keep their own schemes. An obligation that cannot be expressed in a member's signature fails checking. Group annotations and polymorphic recursion remain separate work.

The [recursive example](examples/recursive-effects.lisp) exercises recovery in one branch and a local provider in another. Interpreter and AOT returned `[42 -1 42 43]`; the minimum allowances matched at 251 steps, 23,056 logical memory bytes, 140,766 temporary bytes and 13 output bytes. The [AOT harness](bench/aot.mjs) now searches up to 256 KiB for the minimum temporary allowance. A second case wraps the recursive call itself in `catch`. 89 Blood tests passed with zero lint findings, along with 112 AOT programs, 126 adapter comparisons, linked hosts, six native integration tests, budget tests and LSP. Native and Wasm checkers agreed on 93 fixtures. Gzip sizes: 208,213 bytes runtime, 298,048 combined, 357,568 persistent.

### 2026-12-22 · HTTP · Bounded socket host

The [Node listener](http/server.mjs) checks a host authorization callback for each request and bounds connections, elapsed time, headers, target, declared and streamed body bytes, and worker output. The [Blood worker](scripts/linked-app.blood.in) runs the existing compiled adapter with host-selected grants and providers. A private stdin envelope separates grants from the HTTP body. The [example](examples/serve-http.mjs) requires a bearer credential and binds to loopback. This version starts a fresh process for each authorized request and serves one request per connection.

[Socket tests](bench/socket.mjs) matched ten real generated-client requests against the in-memory harness by status and body bytes. Authorization denial, forged grants, redacted provider errors, a 1 MiB request, chunked overflow, header, target, UTF-8 and response limits, stalled input recovery, connection saturation and worker termination on disconnect passed. The standalone example returned 403 without a token and 200 with `42` for an authorized adjustment. Blood check, lint (zero findings), 86 tests, linked hosts, descriptor checks, resources, OpenAPI and 126 adapter comparisons passed.

### 2026-12-22 · Bootstrapping · HTTP contract consumer

`emit-http --manifest` exports checked public routes, argument schemas, success schemas and escaping failure mappings after application compilation checks. [Forma](preludes/openapi.lisp) produces the OpenAPI operation and client binding data in a Wasm session. [Node](scripts/generate-http.mjs) packs dictionaries and emits a standalone Fetch client. [Integration tests](bench/openapi.mjs) matched both generated files byte for byte across the descriptor and reference manifests and verified seven requests against the compiled host, including Unicode, recovery, typed failures and denied authority. No socket listener is included.

After the row checker changes, gzip sizes were 207,654 bytes runtime, 294,014 combined and 354,581 persistent. Native and Wasm checker results matched across 93 pinned fixtures. Session, budget, LSP, SQL and end-to-end suites passed.

### 2026-12-22 · Checker · Written rows and callback constraints

[Written signatures](examples/aot-host.lisp) bind independent failure and requirement tails. [Callback constraints](row_constraints.blood) defer a `has` obligation across generalized helpers, instantiate it at use sites and reject calls where no callback supplies the handled label. [The recovery example](examples/row-constraints.lisp) handles the first callback, second callback or both. The same rules apply to providers. Definitions expose constraints to editor hover. Mutually recursive components still require resolved constraints.

86 Blood tests passed. The AOT suite exercised 110 programs, including inferred and annotated providers and recovery, plus matched invalid diagnostics. Linked hosts, LSP, descriptor checks and 126 JSON/Lisp adapter comparisons passed.

### 2026-12-22 · Checker · Higher-order effect rows

[Row inference](effect_rows.blood) tracks independently quantified callback failures and service requirements. Sequencing and effectful branches union labels. Recovery and local providers subtract a label, including duplicates introduced by later specialization. The checker rejects ambiguous subtraction across independent unknown tails. Recursive functions can close result rows independent of their inputs. Written signatures still require closed labels.

The [users host](examples/aot-host.lisp) now composes `chain` and `recover-missing`. `update` retains `Rejected`, `Users.find` and `Users.save`. [Linked tests](bench/linked.mjs) matched interpreter and AOT grants, failure recovery, escaping failures, journals, replay and eight budget boundaries. All 83 Blood tests, 107 [standalone programs](bench/aot.mjs), 126 adapter comparisons and six native integrations passed. Native and Wasm checkers agreed on 93 fixtures with six documented v1 differences. Lint, descriptor, end-to-end, LSP, SQLite, budgets and persistent sessions passed. Gzip sizes increased to 206,077 bytes runtime (+7,492), 280,028 combined (+7,408) and 338,177 persistent (+7,290).

### 2026-12-22 · AOT · Bounded Lisp operation descriptors

The [elaborator](elaborate.blood) imports exported signatures into a fresh checker, walks resolved dependencies, evaluates a selected vector and passes its bindings to the existing adapter emitters. The manifest selects the descriptor and retains authority over exports and grants. [Build tests](bench/elaboration.mjs) verified selection, computed methods, effect rejection, disconnected initializers, limits and byte-identical generated Blood for equal-sized manifests. The two original manifests differ in startup scratch charges by their byte-length difference.

[126 comparisons](bench/http.mjs) matched process status, output, diagnostics and journals across the Lisp and JSON builds. Six domain cases also matched the interpreter. All 80 Blood tests passed with zero lint findings, as did 103 standalone AOT programs, linked hosts, resources, LSP, SQLite, end-to-end, budgets, native and Wasm sessions, 93 checker comparisons and ten paired regressions. Rebuilt gzip sizes: 198,585 bytes runtime, 272,620 with checker and 330,887 persistent.

### 2026-12-22 · Design · Bootstrapping in Forma

Proposed making checked Lisp operation descriptors the first input to a bounded elaboration phase. Today the Lisp descriptions and compiled manifest adapters remain separate. The acceptance test is equivalent behavior across both declaration paths, including failure and authority checks.

### 2026-12-22 · SQL · Parameterized SQLite reads

The [SQL prelude](preludes/sql.lisp) checks a handler against an explicit vector of rows and output type. The [SQLite test](bench/sql.mjs) prepared an exported query in Node, bound named values and passed validated rows to the Blood Wasm session. It covered permission denial, quoted input, signed 64-bit integers, invalid columns and bindings, row and byte limits and retry. SQL is currently a trusted host adapter outside the effect dispatcher.

### 2026-12-22 · Typechecker, preludes and editor

The [checker](groups.blood) uses strongly connected components for adjacent forward references while keeping source order for execution and signatures. The core prelude exports `identity` and `compose`. The [LSP](scripts/forma-lsp.mjs) consumes source-located types and resolved definition targets from Blood's `inspect_project`. [Protocol tests](bench/lsp.mjs) matched CLI diagnostics, UTF-16 positions, hover, definition lookup, symbols, completion and unsaved prelude edits. All 79 Blood tests, 93 checker comparisons, ten paired regressions and native, Wasm, budget and end-to-end suites passed. Rebuilt gzip sizes: 198,543 bytes runtime, 272,101 with checker, 321,989 persistent.

### 2026-12-22 · AOT · Embedded resources

The [resource packager](resources.blood) validates public paths and manifest-relative regular files, checks size and allocation limits before reading, and emits Base64 literals. The host performs exact path lookup and decodes bytes on demand. [Resource tests](bench/resources.mjs) removed the manifest, host, Lisp sources and assets before running the executable. A named operation and UTF-8, empty and 256 KiB binary resources worked. Exact and one-byte-short memory, temporary and output limits passed for one and two reads. The linked host and HTTP/RPC/MCP suites passed alongside 78 Blood tests with zero lint findings.

### 2026-12-22 · MCP · Manifest tools and stdio

The [tool compiler](mcp_tools.blood) derives closed schemas from entry signatures and escaping failures. The [in-memory adapter](mcp.blood) supports MCP 2025-06-18 initialization, ping, grant-filtered discovery, named argument decoding and structured tool results. A host reader can match cancellation notifications to the active request. The [stdio example](examples/http-host.blood.in) handles one request at a time and caps input lines at 1 MiB.

[Six cases](bench/http.mjs) matched direct, HTTP, RPC and MCP domain values and journals. The suite checked malformed arguments, six invalid tool manifests, grant denial, cancellation after one request, same-session retry, budget exhaustion and stdio exchanges. A live stdio client also initialized, listed tools and received a typed `Missing` reply. All 78 Blood tests passed with zero lint findings, as did linked host, end-to-end and 93 native/Wasm checker comparisons.

### 2026-12-22 · RPC · Checked unary calls

The [RPC adapter](rpc.blood) compiles explicit method bindings and derives response contracts from each entry's remaining failure row. The host controls grants, journals and a per-call cancellation flag. [Shared tests](bench/http.mjs) compare six JSON round trips against HTTP and direct interpreter calls, including recovered and escaping failures. They reject forged replies and invalid requests and check cancellation before execution and after one service request. The linked host suite, 103 standalone AOT cases and 78 Blood tests passed with zero lint findings. Transport remains in memory.

### 2026-12-22 · HTTP · Checked in-memory routes

The [route compiler](http_routes.blood) validates method, path, argument sources and exhaustive typed failure mappings against manifest entries. The [adapter](http.blood) decodes scalar path and query parameters and typed JSON bodies. Responses carry a JSON value or a named error and payload. Journals stay with the host. The interpreter's `invoke_script_outcome` exposes typed failures for direct comparisons while existing callers retain unhandled-error diagnostics.

[Six cases](bench/http.mjs) matched direct invocation values and journals, including UTF-8, a caught failure returning 200, `Missing` returning 404 and `Rejected` returning 422. Eight invalid route manifests failed before emission. Tests covered malformed requests, denied grants, invalid provider replies, request limits and resource exhaustion. The [example host](examples/http-host.blood.in) ran outside the source tree without opening a socket. All 78 Blood tests passed with zero lint findings. The linked, standalone AOT, budget, end-to-end, native session, Wasm session and 93-case checker suites passed.

### 2026-12-22 · AOT · Multi-entry application manifests

The [manifest reader](manifest.blood) selects a program, ordered preludes and named entry points. The [emitter](emit_linked.blood) checks each grant list against the inferred requirements and builds a separate operation contract table for each entry. `invoke_named` checks host grants on every call. Unlisted helpers stay private. The single-entry command retains `invoke`.

The [four-entry example](examples/users-app.json) compiled to a 483,298-byte executable on macOS and printed `["v1" {:score 41} 42]` outside the source tree. [Parity tests](bench/linked.mjs) compared success, grant denial after a privileged call, caught and uncaught failures, malformed replies, forged replay and eight budget boundaries. Lookup and save each needed six steps and one request. Update needed 24 steps and two requests on success, one request on recovery. Ten invalid manifests produced no generated source. The 103 standalone programs, 49 invalid cases, 78 Blood tests, budget suite, end-to-end scenarios and 93 native/Wasm checker comparisons passed with zero lint findings.

### 2026-12-22 · AOT · Compiled host entry points

[Build-app](scripts/build-app) links a trusted Blood host to a named function in a declarations-only module. The [emitter](emit_linked.blood) embeds closed structural contracts for the selected entry and required operations. Each invocation starts with fresh grants and a fresh journal. The [bridge](scripts/linked.blood.in) shares argument checking, authorization, request dispatch, typed reply validation and replay with the interpreter. The [example](examples/aot-host.lisp) ran outside the source tree and returned `42` and `-2` from one loaded app.

[Linked comparisons](bench/linked.mjs) matched journals, denied and partial grants, invalid inputs, malformed replies, caught and uncaught failures, and valid and forged replay. Success required 24 steps, two requests, depth 5, 1,828 logical memory bytes, 2,128 temporary bytes, 93 output bytes, 12 checker steps and 34 solver steps. Recovery required 24 steps and one request. Both paths matched at each minimum and one unit below. The standalone suite passed 103 programs and 49 invalid cases. All 78 Blood tests passed with zero lint findings. Native and Wasm builds, six native integrations, persistent sessions, budgets, end-to-end scenarios and 93 native/Wasm checker comparisons passed.

### 2026-12-22 · AOT · Closed effects and pure providers

The [effect emitter](emit_effects.blood) compiles inert actions and uses ordinary lexical closures for sequencing and recovery. Each `run-effect` starts with an empty provider scope. Nested providers and repeated runs share the executable's request and execution budgets. Only matching typed failures enter a handler. Standalone execution currently supports pure local providers.

[103 compiled programs](bench/aot.mjs) matched checked execution, and 49 invalid programs matched diagnostics without emitting code. The [standalone example](examples/aot-effects.lisp) returned `42` with 61 steps, two requests, 4,390 logical memory bytes, 43,290 temporary bytes and two output bytes. At 60 steps both paths failed at 18:51. With zero or one request they failed at 12:48 or 13:5 respectively. Tests also covered effect depth, provider frame copies, skipped continuations, rethrowing and action reuse. All 78 Blood tests passed with zero lint findings. Budget, end-to-end and 93-case native/Wasm checker comparisons passed.

### 2026-12-22 · AOT · User-defined tagged types

The [emitter](emit.blood) registers constructors in declaration order. Generated [matches](emit_records.blood) evaluate the subject once, distinguish same-arity variants by name and bind payloads only in the selected arm. The [orders example](examples/orders.lisp) now compiles and returns `[45 0]`.

[89 compiled programs](bench/aot.mjs) matched checked execution and 39 invalid programs matched diagnostics. The [recursive tree](examples/aot-tree.lisp) returned `42` at 44 steps, 3,927 logical memory bytes, 21,108 temporary bytes and 2 output bytes. At 43 steps both paths failed at line 6, column 18. Tests also covered exhaustion during argument evaluation, constructor application, frame copying and pattern binding. All 78 Blood tests passed with zero lint findings. Budget, end-to-end and 93-case native/Wasm checker comparisons passed.

### 2026-12-22 · AOT · Optional record fields

The [emitter](emit.blood) uses the checker's field labels to insert `None` or wrap raw values in `Some`. Explicit options remain unchanged. The [record runtime](emit_records.blood) copies, compares and prints options. Generated matches evaluate their subject once and charge only the selected arm. Transparent aliases are accepted; custom tagged declarations still fail during emission.

[77 compiled cases](bench/aot.mjs) matched checked execution. All 31 invalid cases produced identical diagnostics without emitting code. The [vendor example](examples/aot-optional.lisp) returned `["missing" "missing" "Ada" "Kai"]` at 51 steps. At 50 steps both paths failed at line 5, column 17. Minimum allowances were 3,514 logical memory bytes, 27,791 temporary bytes and 33 output bytes. Targeted tests covered insertion, wrapping, frame copying and pattern binding. All 78 Blood tests passed with zero lint findings. The budget, end-to-end and 93-case native/Wasm checker comparisons passed.

### 2026-12-22 · AOT · Homogeneous rest parameters

The [closure emitter](emit_closures.blood) records the required parameter count and binds remaining arguments to an immutable vector. Named and computed variadic functions follow the interpreter's general application path. The checker enforces a shared element type per call and still distinguishes variadic functions from fixed-arity callbacks.

[66 compiled programs](bench/aot.mjs) matched checked execution, and 25 invalid programs matched diagnostics without emitting code. The [receipt example](examples/aot-rest.lisp) matched at every step limit through 51. At 50 steps both paths failed at line 5, column 44. At 51 both returned the captured amounts `[12 30]` and total `42`. Minimum allowances were 3,450 logical memory bytes, 29,793 temporary bytes and 66 output bytes. All 78 Blood tests passed with zero lint findings. Budget, end-to-end and 93-case native/Wasm checker comparisons passed.

### 2026-12-22 · AOT · First-class closures

The [closure emitter](emit_closures.blood) compiles lambda bodies and saves lexical bindings by value in numbered slots. Computed calls and collection callbacks share a dispatcher for closures, named functions and supported primitives. Global closures use the interpreter's direct call accounting. A scalar regression checks that factorial still compiles without tagged values.

[55 compiled cases](bench/aot.mjs) matched checked execution, including independent captures, nested returns, composition, function storage, recursion and callbacks created inside loops. Five invalid closure programs and 13 invalid collection programs matched the interpreter's diagnostics without emitting code. The [standalone example](examples/aot-closures.lisp) required 48 steps, 3,010 logical memory bytes, 22,266 temporary bytes and 32 output bytes. At 47 steps both paths failed at line 2, column 25. All 78 Blood tests passed with zero lint findings. The budget suite, end-to-end scenarios and 93-case native/Wasm checker comparison passed.

### 2026-12-22 · AOT · Immutable vectors and collection operations

The [collection runtime](emit_records.blood) supports vector construction, copying, indexing, equality and incremental printing. The [emitter](emit_vectors.blood) generates eager loops for named functions, supported primitives and inline lambdas with lexical captures. Callbacks cannot yet escape the loop as first-class closures.

[35 compiled cases](bench/aot.mjs) matched interpreter results and diagnostics. Seven invalid vector programs and six invalid record programs produced identical errors without emitting code. The [invoice example](examples/aot-vectors.lisp) matched at every step limit from zero through 64. At 63 both paths failed at line 8, column 28. At 64 both returned `{:amounts [12 30] :total 42}`. Minimum allowances were 5,391 logical memory bytes, 32,046 temporary bytes and 28 output bytes. All 78 Blood tests, budget checks, end-to-end scenarios and native/Wasm checker comparisons passed with zero lint findings.

### 2026-12-22 · AOT · Immutable records

The [emitter](emit.blood) selects a [tagged record representation](emit_records.blood) for record programs, preserving direct scalar code generation elsewhere. Named functions can read top-level constants, accept records with different extra fields and return nested records. The runtime charges for field construction, copying, `get`, immutable `assoc`, equality and incremental printing.

[Twenty compiled programs](bench/aot.mjs) matched checked exit status, stdout and stderr. Six malformed or ill-typed record programs matched diagnostics and emitted no code. The [points example](examples/aot-records.lisp) required 40 steps, 2,451 logical memory bytes, 32,853 temporary bytes and 50 output bytes. At 39 steps both paths failed at line 7, column 33. All 78 Blood tests passed with zero lint findings. The budget, end-to-end and 93-case checker suites passed.

### 2026-12-22 · M4 · Native session heap isolation

`forma_v1_open_isolated` and Python `Session(physical_memory_bytes=...)` start a [private native worker](native/README.md#isolated-workers). The worker caps page-backed Blood allocations, including retained state and exchange buffers. On exhaustion the host replaces the worker and replays acknowledged loads from a separately bounded log. The original threaded ABI remains available. Host and system-library allocations are outside the worker ceiling.

All six [native integration tests](bench/native.py) passed on macOS arm64, including concurrent 8 MiB and 64 MiB sessions, failed definition rollback, repeated call recovery, compiler exhaustion, retained definitions and log exhaustion. A direct test found `staged` unbound after exhaustion in the smaller session and equal to `7` in the larger one; both returned `42` on retry. All 78 Blood tests and the persistent Wasm and budget suites passed. Linux remains unverified.

### 2026-12-22 · M4 · Stateless Wasm memory ceilings

The [stateless adapter](bench/wasm.mjs) enforces a creation-time `physicalMemoryBytes` ceiling (128 MiB default) with private imported memory. The [build](scripts/bounded-wasm.mjs) routes allocator growth through the host for all three Wasm targets. After failed growth, stateless execution clears the arena and initializes a fresh instance. Import-free variants remain available separately without configurable ceilings.

`node bench/budgets.mjs` passed repeated exhaustion and recovery at 2 MiB with isolated 16 MiB peers for both evaluators, checking and checked execution. The persistent suite and 93-case checker comparison passed. Runtime and combined modules measured 198,657 and 264,006 gzip bytes, plus 2,012 for the adapter. Four local checks took 5.39–23.99 µs in Wasm versus 66.02–206.75 µs in TypeScript/Effect. Wasm won four of five evaluation samples; `fib10` took 148.81 µs versus 105.51 µs.

### 2026-12-22 · M4 · Persistent Wasm memory ceilings

The [adapter](wasm/session.mjs) supplies private `WebAssembly.Memory` with a creation-time maximum (128 MiB by default). After denied growth it reuses the cleared memory and replays committed offline loads from a separately bounded JavaScript log. Recovery is synchronous and closes the session if replay fails. Deploy the rebuilt persistent module with its adapter; the wire format is unchanged.

`node bench/sessions.mjs` verified rollback, repeated synchronous and asynchronous exhaustion, eight retained 32 KiB loads before exhaustion at 12 MiB, continued calls after log exhaustion and isolation from a 32 MiB peer. The rebuilt module measured 809,927 raw and 316,419 gzip bytes. All four Python integrations and the budget suite passed. Native and Wasm checker output agreed on 93 fixtures.

### 2026-12-22 · M4 · Temporary allocation limits

`temporary_bytes` defaults to 64 MiB of cumulative logical scratch space, independent of `memory_bytes`. Compiler and runtime phases share the allowance, including imported modules, macro splices, solver buffers, evaluation frames, collection builders, intermediate strings and session encoding. [Blood tests](memory.blood) cover overflow-safe reservations, exact boundaries and recovery from collection and effect failures. [Session regressions](bench/sessions.mjs) verify that exhausting scratch space during expansion or execution discards staged syntax and definitions. Earlier Wasm exports and native requests with 8, 10 or 11 counters remain supported.

All 78 Blood tests and four Python integrations passed. The native and Wasm checkers agreed on all 93 pinned cases. Runtime-only, combined and persistent Wasm sizes were 198,296, 263,303 and 315,497 gzip bytes. Four local checker samples took 5.50–25.16 µs in Wasm and 70.91–214.53 µs in TypeScript/Effect. Internal copies and retained state can still exceed logical accounting.

### 2026-12-22 · M4 · Structural solver work limits

`solver_steps` defaults to 1,000,000 and shares the existing cooperative cancellation mechanism. [Blood regressions](budget.blood) verify exact charges, link traversal, substitution, record rows, diagnostic exhaustion, shared project budgets and service validation before dispatch and during replay. [Wasm tests](bench/sessions.mjs) interrupt solving, exhaust a partially checked load and recover after argument and result type failures. Native requests with eight or ten limits still work. All 74 Blood tests, four Python integrations and ten paired regressions passed. Native and Wasm checker outputs agreed across the 93 pinned cases. The combined and persistent modules measure 259,283 and 310,086 gzip bytes respectively. Four local checker samples took 5.74–24.23 µs in Wasm and 73.83–220.87 µs in v1. Allocation, sorting and formatting costs can still vary per step.

### 2026-12-22 · M4 · Lowering and expansion work limits

`lower_steps` and `expand_steps` each default to 1,000,000. The expansion budget replaces the fixed 10,000-visit counter and covers generated syntax, including template splices and typed references. [Blood tests](budget.blood) verify exact costs, project sharing and failed transaction accounting. [Session tests](bench/sessions.mjs) exhaust work during temporary-name searches and expansion, then retry on the same instance. Existing eight-counter native requests and stateless Wasm exports remain supported. All 72 Blood tests and four Python integrations passed. The persistent module measures 307,530 gzip bytes. The combined module measures 257,415 versus 476,847 for v1; four local checker samples took 5.19–23.40 µs in Wasm versus 71.90–217.00 µs in TypeScript/Effect. These counters do not enforce heap or elapsed-time ceilings.

### 2026-12-22 · M4 · Cancellation through session result serialization

Lowering, name resolution and expansion poll every 1,024 visits, including temporary-name scans, splices and reference type substitution. Result formatting polls while traversing values and scanning strings. The session writer encodes JSON tokens in UTF-8 chunks and checks the response ceiling before appending each chunk. [Wasm regressions](bench/sessions.mjs) interrupted each of lowering, typed forms, macros, printing and wire encoding, then retried on the same session. Cancelling during printing rolled back a definition after evaluation. All 71 Blood tests and four Python integrations passed. The persistent module measures 303,672 gzip bytes. Request decoding, JavaScript conversion and standalone artifact export remain synchronous. Traversal checkpoints provide cancellation without imposing a hard work limit.

### 2026-12-22 · M4 · Cooperative compiler cancellation

Blood hosts and asynchronous Wasm sessions now poll during parsing and type checking. Reader checkpoints cover every 4,096 bytes and each multiple of 1,024 remaining parser nodes. Checker checkpoints use the same interval for metered work, including inference, unification and argument checking. The [session suite](bench/sessions.mjs) interrupted compilation with zero execution steps, confirmed staged bindings were absent and retried on the same session. [Blood tests](checkpoint.blood) verify consumed work stays charged. All 70 Blood tests and four Python tests passed. Sharing compiler code across synchronous and asynchronous requests reduced the persistent module from 312,810 to 298,526 gzip bytes. The stateless checker plus runtime measures 255,003 gzip bytes versus 476,847 for v1. Checkpoints do not guarantee a wall-clock deadline.

### 2026-12-22 · M4 · In-flight cancellation for persistent Wasm

`loadAsync` and `callAsync` suspend through the v1 exchange at intervals of at most 1,024 execution steps. The host resumes with an abort bit so the interpreter can unwind normally and discard an interrupted transaction. [Session tests](bench/sessions.mjs) passed timer-driven abort, rollback after staging a definition, effect continuation cancellation, busy-session rejection and successful retries. A recursive test exposed a linear stack overflow before the language depth limit; the persistent build now reserves 8 MiB for that stack. The module measures 312,810 gzip bytes. All 69 Blood tests and four Python tests passed. Synchronous calls and parsing, checking and serialization still run without event-loop yields.

### 2026-12-22 · M4 · Native session ABI v1

The [native build](scripts/build-native.mjs) links a Blood static library and a POSIX thread adapter. Each handle owns a worker running the same `forma-session/v1` request loop as Wasm. On macOS arm64, `python3 bench/native.py` passed four tests including 1,000 calls from four threads across two sessions, 20 open/close cycles, rollback, data conversion and recovery. All 69 Blood tests and the Wasm session regressions passed. Linux linking remains unverified. Native sessions share the process heap, accept offline calls only and lack in-flight cancellation through C.

### 2026-12-22 · M4 · Persistent Wasm sessions

The [session target](scripts/build-session.mjs) keeps a checked Blood `Script` alive in an isolated Wasm instance. 69 Blood tests passed. `node bench/sessions.mjs` passed 1,000 interleaved calls, rollback after parse, check, runtime and budget errors, structured data, retry and disposal. The exchange loop uses Binaryen Asyncify and two 1 MiB buffers. The host can share compiled code across sessions. The API currently supports trusted standalone scripts with offline calls, pre-entry cancellation and no hard heap limit. The persistent module measures 296,634 gzip bytes excluding the adapter. The two existing stateless targets retain their interfaces and sizes.

### 2026-12-22 · M4 · Parser and checker budgets

67 Blood tests passed. The [Wasm build](scripts/build-wasm.mjs) runs a persistent script through parser exhaustion, checker exhaustion and a successful retry yielding `42`, then strips the test export from both bundles. [CLI and adapter tests](bench/budgets.mjs) cover exact limits, project sharing, REPL rollback and reuse of a Wasm instance. Public Wasm calls still start with fresh bindings. Native and Wasm checkers agreed on all 93 pinned fixtures. The combined module measures 249,529 gzip bytes versus 476,847 for v1; `node bench/check.mjs ../forma-lang` measured 4.85–20.97 µs/check across four examples versus 69.07–211.47 µs/check for v1. These work counters do not impose a time or heap ceiling.

### 2026-12-22 · M4 · Logical memory and output budgets

62 Blood tests passed. [CLI and Wasm checks](bench/budgets.mjs) cover exact byte limits, escaped Unicode, JSON export and recovery. Blood hosts can limit input data, execution, journal events and results with the same budget. Defaults are 64 MiB of cumulative logical allocations and 1 MiB of output, subject to the caller's Wasm buffer capacity. These counters cannot guarantee a physical memory ceiling. [Benchmarks](bench/README.md) include both budgets.

### 2026-12-22 · M4 · Execution budgets and cooperative cancellation

58 Blood tests passed. The host cancellation test stops a two-request action at its first callback; a zero request allowance blocks dispatch entirely. Failed project and script loads preserve the session. [Cross-target tests](bench/budgets.mjs) exercise the CLI, REPL and both Wasm builds. Initial defaults are 1,000,000 steps, 10,000 requests and the existing depth ceiling of 128. The synchronous JS adapter observes cancellation before entry. These limits do not establish memory isolation or undo completed calls.

### 2026-12-22 · M3/M4 · Host projects and typed service failures

54 tests passed. `forma project run examples/shop.json` returns `18`; calling `price 6` returns `22`. The host project test verifies a failed evaluation rolls back and a file in an outer filesystem is inaccessible. The customer test loads real sources through the public project API. A host `Missing` failure carries an ID into Forma recovery; replay reproduces `-7` and rejects undeclared failures or malformed payloads. `forma-source/v1` carries source to recheck; it does not import compiled code or grants.

### 2026-12-22 · M2 · Reviewed checker differences

52 tests passed. Ordinary library names such as `first` can be shadowed, so the alias-chain cases reach pattern checking. The 93-case native/Wasm audit records 53 matching final types, 34 matching rejection categories and [six intentional differences](PORTING.md#running-the-checker-audit). Ten positive companions also check and execute on both targets. This closes triage for this suite only.

### 2026-12-22 · M2 / delivery · Optional records and split Wasm

50 Blood tests, four CLI scenarios and seven native comparisons passed. The original optional record program returns `[true true]`. Native and optimized Wasm checker output agreed on all 93 audit inputs. Against v1, 53 final types and 30 rejection categories match; six differences and four warning cases remain. The [packaging script](scripts/build-wasm.mjs) removes the checker from the runtime bundle. [Measurements](bench/README.md#split-wasm-builds) include adapter bytes and the recursive workload where v1 remains faster.

### 2026-12-22 · M2 · Contextual checking and function groups

49 tests and seven AOT comparisons passed. The pinned checker audit now has 52 matching types and 29 matching rejection categories. The generic role example returns `[true true]`; `even?` and `odd?` share monomorphic assumptions before generalization. Both checked interpretation and the standalone binary return `true` for `(even? 10)`.

### 2026-12-22 · M2 · Numeric values and class constraints

45 tests passed. The pinned audit moved to 47 matching final types and 25 matching rejection categories, with 17 differences and four warning cases. The v1 vector `Functor` example evaluates to `[2 3 4]`. A class without any instances can be checked before linking, as in v1; invoking it still requires an implementation.

### 2026-12-22 · Wasm · Optional checker

The combined Wasm entry exposes dynamic evaluation, static checking and checked execution on standalone scripts. [The check benchmark](bench/check.mjs) verifies rejection of a bad unused branch and an infinite type, runs the orders example and compares final display types with v1 on four inputs. See [measurements](bench/README.md). Instances still have no persistent session or filesystem access.

### 2026-12-22 · M5/M6 · Customer acceptance scenario

42 Blood tests, [four CLI scenarios](bench/end-to-end.mjs) and six native comparisons passed. The REPL rebuilds user-defined cells on replacement. `emit-json` checks and evaluates a program, then projects the final value to JSON. The customer fixture uses a successful host response for each lookup and raises `MissingCustomer` inside Forma for an inactive record. External host failures remain separate work.

### 2026-12-22 · M4 · Host grants and replay

`invoke_script` now accepts explicit operation names and a host mode. The journal test denies a missing grant, records `Lookup.read(3)`, replays the result without invoking the callback and rejects changed arguments. Journals are in memory and the callback returns successful `Data` only.

### 2026-12-22 · M4 · Closed effects

37 tests passed. `./forma check ../forma-lang/conformance/operational-effects/program.lisp` accepted the unmodified v1 program and inferred `(-> String (Effect Unit [ConsoleUnavailable] [Console.print]))` for `log`. `./forma run examples/console.lisp` returns `nil` with a local provider. This validates the checked signature and local execution, not v1 backend or host parity.

### 2026-12-22 · M3 · Template macros

35 tests passed. `./forma run examples/unless.lisp` imports [syntax.lisp](preludes/syntax.lisp) and returns `42`. Expansion uses template parameters with bounded recursion and preserves argument locations. This subset does not execute arbitrary Lisp during expansion.

### 2026-12-22 · M3 · Typed declarations and application contracts

33 tests passed. The customer example imports `entity` and produces `{:name Customer :fields {:name String :active Bool}}`. The greetings example checks `greet` against `Request → Greeting`, produces three transport descriptions and evaluates a direct call. The application and compilation targets above describe the remaining work.

### 2026-12-22 · M2 · Declarations, shared lowering and v1 comparison

27 tests passed. `./forma run examples/orders.lisp` and the dynamic Wasm interpreter both printed `[45 0]`. The [93-case audit](PORTING.md#running-the-checker-audit) found 36 agreeing success types and 19 matching diagnostic categories. Other outcomes remain under review. V2 rejects incomplete and duplicate matches instead of issuing v1's warnings.

### 2026-12-22 · Baseline · Wasm interpreter and TypeScript comparison

The [freestanding entry](wasm.blood) evaluates UTF-8 input in a fresh session. The [benchmark](bench/README.md) verifies five matching results against v1 and exercises a Wasm diagnostic. The module and JS adapter total 48,960 gzip bytes. V1 wins the recursion case. Neither path measures static checking. Repeat when M2 lands.
