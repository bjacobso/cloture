# Cloture implementation notes

Selected experiments in implementing Forma in Blood. See [GOAL.md](GOAL.md) for the current roadmap and [SPEC.md](SPEC.md) for the language rules.

## Stretch goal · Dynamic UI with Blood and Rune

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

- [x] Validate both adapters with a shared typed UI prelude. Kinds and targets use runtime-validated strings.
- [x] Author a list with a text filter, selection and a count in Forma. Exercise headless pointer and keyboard routing through both backends.
- [x] Change the view and a handler while the application runs. Reload compatible state, explicitly reset incompatible state, and preserve the last working UI on a failed edit with a source diagnostic (Blood UI).
- [ ] Demonstrate the same host binary loading two different applications with explicit capabilities. Verify that replacing or closing a view releases subscriptions and host resources.

2026-12-23: [Blood UI](experiments/blood-ui/README.md) passed eight offscreen scenarios on macOS including a watched file edit. [Rune](experiments/rune/README.md) passed two Rust tests and three PNG/accessibility checks on the same sources. Prefer the direct Blood adapter for continued experiments: it loads scripts without the C ABI and has checked reload. Both use fixed host styling and one column; selecting a task also toggles it. Blood tests 121/121; native and Wasm conformance 157/157 each. These experiments do not gate M2–M6.

## Implementation log

2026-12-24 · APP-9. [Live policy finding](findings/0012-live-policy.md).
`node bench/desk-edit.mjs` compared incremental and clean models and views,
invalid input and undo. The declaration rechecked six definitions and
the label function three. Preview replays the original batch without
manual decisions. Macro edits still rebuild. `git diff --numstat 3a866d1 HEAD
-- embed.blood project_revisions.blood` at this commit gives +39/−13.
`wc -l examples/expenses/{desk.lisp,preview.mjs} bench/desk-edit.mjs`:
153 application (+7), 16 host and 56 test lines; no library change.
`node scripts/gate.mjs` passed before and after (213 per target). Rebuilt
with `node scripts/build-session.mjs` and `node scripts/build-native.mjs`.
Passed `node bench/sessions.mjs`, `python3 bench/native.py`, `node
bench/revision-memory.mjs 60`, the web verify, snapshot and data-workspace
scripts, `node bench/desk.mjs`, `node bench/lending.mjs`, `node bench/expenses.mjs`
and `PORT=48376 node experiments/web/verify-desk.mjs` with the server on that port.

2026-12-24 · APP-8b. `sh experiments/blood-ui/build.sh` then `python3
experiments/blood-ui/verify-desk.py` and `python3 experiments/blood-ui/verify.py`
passed. With `PORT=48376 node experiments/web/serve.mjs` running, `PORT=48376
node experiments/web/verify-desk.mjs` passed in Chrome. Both scripts imported
the file, paged, searched, filtered, reviewed and restored totals after restart.
Native saves are explicit model files; browser DOM uses local storage and
the test transfers its contents to a new browser. `wc -l examples/expenses/bundle.mjs
experiments/{blood-ui/verify-desk.py,web/verify-desk.mjs}`: 16 host lines,
36 and 64 test lines. `git diff --numstat adf40a2 HEAD -- experiments/blood-ui/desktop.blood.in`
at this commit: +60/−11 Blood host lines, no core or Forma changes.
`node scripts/gate.mjs` passed before and after (213 per target), as did
`node bench/desk.mjs`, `node bench/expenses.mjs`, `node bench/lending.mjs`
and `node experiments/web/{verify,snapshots,data-workspaces}.mjs` run separately.

2026-12-24 · APP-8a. `node bench/desk.mjs` passed the complete checked
review flow, including required notes, two managers and 52.10 approved
by Cy. The new `button` was initially unbound at `desk.lisp:48:21`.
`wc -l examples/expenses/desk.lisp experiments/ui/ui.lisp bench/desk.mjs`
gives 146 application (+129), 20 shared UI (+4) and 60 test lines. No
Blood changes. The desk uses a fixed sample day, simulated reviewers
and a fresh ledger on each import. `node scripts/gate.mjs` passed before
and after (213 per target). Also passed: `node bench/expenses.mjs`,
`node bench/expense-import.mjs`, `node bench/expense-policy.mjs`,
`node bench/lending.mjs`, `node experiments/web/data-workspaces.mjs`,
`node experiments/web/verify.mjs` and `node experiments/web/snapshots.mjs`.
Native and DOM button rendering remain for APP-8b.

2026-12-24 · LIVE-11. `node experiments/web/data-workspaces.mjs`
restored lending and the 32-record desk in new processes with matching
views and next events. The checked `ui-accept` contract replaces model
allowlists. Functions and handles fail at `model.batch.records[0].project`.
The v3 codec preserves big integers, keywords and boxed floats. Only
session-bridge data is supported. The host must obtain new grants.
`wc -l examples/expenses/desk.lisp examples/lending-ui.lisp
experiments/web/{model,data-workspaces}.mjs` gives 17 app, 11 example,
57 host codec and 67 test lines. No Blood or prelude changes. Before and
after `node scripts/gate.mjs` passed (213 per target). Also passed:
`node experiments/web/verify.mjs`, `node experiments/web/snapshots.mjs`,
`node bench/revision-memory.mjs 60`, `node bench/sessions.mjs`,
`python3 bench/native.py`, `node bench/lending.mjs`, `node bench/expenses.mjs`.

2026-12-24 · APP-7. `node bench/expense-import.mjs` verified identical
32 records and eight errors on native and Wasm. Header plus 40 data rows;
blank lines, escaped quotes, CRLF, Unicode positions and a second separator
have separate checks. One error per bad row; no multiline fields. `wc -l
preludes/delimited.lisp examples/expenses/{import.lisp,sample.txt,run.lisp}
bench/expense-import.mjs` gives 60 library, 31 application, 41 sample,
23 runner and 45 test lines. No Blood changes. `node bench/expenses.mjs
--standalone` retained 21/21 on three targets and one planted failure.
`node scripts/gate.mjs` passed before and after (213 per target);
`node bench/lending.mjs` and `node bench/expense-policy.mjs` passed.

2026-12-24 · APP-6b. `node bench/expenses.mjs` verified 21/21 native
and Wasm journeys including totals, next reviewer and a cycle check.
Changing just “small meal” failed that case and exited 1. `scripts/build-native
build/expense-run examples/expenses/run.lisp` then `diff <(./forma run
examples/expenses/run.lisp) <(./build/expense-run)` confirmed identical
4,619-byte output. Repeat together with `node bench/expenses.mjs --standalone`.
The raw fixture checks a quoted amount only. Prior totals are for one
person and month. `wc -l examples/expenses/{decide,run}.lisp bench/expenses.mjs`
gives 58 application, 27 runner and 81 test lines; no Blood or library
changes. `node scripts/gate.mjs` passed before and after (213 per target),
as did `node bench/expense-policy.mjs` and `node bench/lending.mjs`.

2026-12-24 · APP-6a. Compiling the new runner stopped at `money.lisp:49:13`
because the emitter lacked N1 `quot`. `node bench/aot-quot.mjs` compared
four standalone programs with native evaluation, including first-class
division, zero and minimum Int divided by −1. Output, exit status and
located errors matched. `./forma emit-blood examples/expenses/summary.lisp`
now succeeds. `wc -l *.blood` gives 13,694 (+4 this item); 28 test lines.
No new language rule. `node scripts/gate.mjs` passed before and after
(213 per target), as did `node bench/lending.mjs` and `node bench/expense-policy.mjs`.
The complete journey report still needs standalone verification.

2026-12-24 · APP-5. `./forma emit-json examples/expenses/policy.lisp`
exports three people and two categories. `node bench/expense-policy.mjs`
compared native and Wasm and checked bad limit 12:24, unknown approval
role 13:44, duplicate name 13:16 and unknown employee role 8:22 with
native `./forma trace` ancestry. Validation needs inline role and category
vectors; it does not establish reachability or acyclicity. `wc -l
preludes/{org,expenses}.lisp examples/expenses/policy.lisp bench/expense-policy.mjs`
gives 31, 33, 14 and 49. No Blood changes. `node scripts/gate.mjs`
passed before and after (213 per target); `node bench/expenses.mjs`
and `node bench/lending.mjs` passed.

2026-12-24 · APP-4. `./forma run examples/expenses/summary.lisp` shows
Ada's `18.00` on `2024-10-04`. After `node scripts/build-native.mjs`,
`python3 bench/money-days.py` compared native Forma with Python integer
formatting and Gregorian dates for 10,000 signed 64-bit amounts (seed 42)
and every day from 1900 through 2100 (73,414). Malformed values, endpoint
dates, weekdays, subtraction, sums, percentages and overflow passed.
Years span 0001–9999; rates are integers 0–100 with ties rounded away
from zero. The exhaustive run used native sessions only. `wc -l
preludes/{days,money}.lisp examples/expenses/summary.lisp bench/money-days.py`
gives 51, 51, 7 and 75; one extra host assertion and zero Blood changes.
`node scripts/gate.mjs` passed before and after (213 per target), as did
`node bench/expenses.mjs` and `node bench/lending.mjs`.

2026-12-24 · APP-3. `./forma check examples/expenses/reasons.lisp`
first failed to find `dict.lisp`; the completed tally infers its types.
`node bench/expenses.mjs` verified counts and tie order. [Measurements](findings/0011-keyed-collections.md)
from `node bench/keyed.mjs` show 1,000 unique insertions exceed a million
steps and all 100,000-entry operations hit limits. No primitive added.
`wc -l preludes/{dict,set,sequence}.lisp examples/expenses/reasons.lisp
bench/keyed.mjs` gives 30, 6, 64 (+17), 10 and 91; five more test lines in
`bench/expenses.mjs`. `node scripts/gate.mjs` passed before and after
(213 per target), `./forma run examples/sequence.lisp` returned twelve
true values, `node bench/lending.mjs` retained 3/42, and `node
experiments/web/verify.mjs`, `node experiments/web/snapshots.mjs` and
`node bench/revision-memory.mjs 60` passed.

2026-12-24 · APP-2b. [Text finding](findings/0010-text.md). The new
`matches` first failed at `tasks.lisp:13:8` with unbound `index-of`.
`node bench/text.mjs` passed 37 cases per Blood target. `wc -l
preludes/text.lisp experiments/ui/tasks.lisp bench/text.mjs` gives 92
library lines, 37 task lines (−8) and 40 test lines. No new Blood or
expense lines. Case conversion is ASCII; the changed dependencies reject
old task snapshots. `node scripts/gate.mjs` passed before and after
(213 per target). `node experiments/web/verify.mjs` and `node
experiments/web/snapshots.mjs` passed. `sh experiments/blood-ui/build.sh`
then `python3 experiments/blood-ui/verify.py` passed eight snapshots.
After `node scripts/build-native.mjs`, `node bench/revision-memory.mjs 60`
passed all 29 undo steps, `python3 bench/native.py` passed ten tests and
`cargo test --locked --no-default-features --lib` in `experiments/rune`
passed native transitions. `node bench/sessions.mjs`, `node bench/expenses.mjs`
and `node bench/lending.mjs` also passed.

2026-12-24 · APP-2a. `./forma check examples/expenses/scan.lisp` first
stopped at `6:6: unbound symbol chars`. D2 now decomposes a string into
Unicode scalar strings. This allocates the entire vector even to read a
single position. `node scripts/gate.mjs` passed before (207) and after
(213 per target, 62 core judgments). `node bench/independent.mjs` passed
213 relocated fixtures, `node bench/vector-library.mjs` passed all 11 D2
cases per target, `node bench/expenses.mjs` preserved the quoted row and
`node bench/lending.mjs` retained 3/42 changes. `wc -l *.blood` gives
13,690 (+35); `wc -l examples/expenses/scan.lisp` gives six application
lines. No new library yet. Tests gained six fixtures and two host assertions.
`scripts/build-native build/scan examples/expenses/scan.lisp` followed by
`diff <(./forma run examples/expenses/scan.lisp) <(./build/scan)` showed
byte-identical output.

2026-12-24 · APP-1. `node bench/expenses.mjs` checked and loaded 21
independent cases. `./forma run examples/expenses/run.lisp` lists all 21
as unimplemented. No policy or parser runs yet. `wc -l examples/expenses/*.lisp
bench/expenses.mjs` gives 55 lines of fixtures, five of runner and 20 of
host tests; application logic, library and Blood deltas from `3308559` are
zero. `node scripts/gate.mjs` passed before and after (207/207 per target);
`node bench/lending.mjs` retained 3/42 changes and replay.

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
