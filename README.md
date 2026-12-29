# Cloture

Cloture is a first-principles exploration of [Forma](https://github.com/bjacobso/forma) in the [Blood programming language](https://blood-lang.org/).

The starting question is simple: **what belongs in the core of a Lisp, and what can people build for themselves in the language?**

Forma is the language you write. It has immutable data, optional static checking and a live REPL. Cloture is the project where we rebuild its implementation in Blood, starting with a reader and evaluator and working up to typed languages defined in ordinary Forma libraries.

Consider a function that reads one field from a record:

```lisp
(define display-name [user]
  (get user :name))

(define active-names [users]
  (map display-name (filter (fn [user] (get user :active)) users)))

(active-names [{:name "Ada" :active true}
               {:name "Sam" :active false}])
; => ["Ada"]
```

What does `display-name` need to know about a user? Just that `:name` exists. The checker can infer that requirement from the body, accept records with extra fields and point to a missing field before the program runs. You can also evaluate the same code dynamically. For records with optional fields, [checking can change the value](findings/0001-checked-and-dynamic.md).

## What we're exploring

- **How small can the core stay?** The [reader](reader.blood), [type inference](infer.blood) and [evaluator](eval.blood) are written in Blood. The [libraries](preludes/) use those building blocks to define new vocabulary, from vector operations to borrowing rules.
- **What can change while a program is running?** The [REPL](repl.blood) lets you replace a definition and compare the old and new results. The [browser workspace](experiments/web/README.md) applies the same idea to a running application with state.
- **What should stay the same across hosts?** A program can run natively or in a browser through WebAssembly. The host controls external operations and resource limits. The [Forma 2.0 specification](SPEC.md), [shared examples](conformance/cases.json) and an [independent Python interpreter](conformance/reference.py) let us check which behavior is portable.

Cloture is experimental. The executable is called `forma`.

## Findings

Start with the [four research questions](findings/overview.md) or try an experiment:

- [Which definitions survive a live edit?](findings/0005-incremental-limits.md) Changing the task heading rechecked two definitions and reused 56.
- [What survives closing the workspace?](findings/0006-portable-workspaces.md) A fresh process restored the task list and reproduced the next event.
- [Which borrowers notice a lower book limit?](findings/0007-lending-limits.md) Three of 42 decisions changed. The example replays the smallest changed account.

### Reproduce the lending result

Install the [Blood 0.0.19 SDK](https://github.com/anomalyco/blood/releases/tag/v0.0.19)
for your platform. Keep the extracted directory together and add the
directory containing `blood` to `PATH`. On Apple Silicon use macOS 15+
and Xcode Command Line Tools. On Linux use Clang 16+ and glibc 2.27+.

```sh
git clone --depth 1 https://github.com/bjacobso/cloture.git
cd cloture
blood build
./forma emit-json examples/lending-explore.lisp
```

Look for `"checked":42` and `"changed":3` inside `value`. The first
changed borrower has four books, no overdue loans and a request on day
zero. The old policy approves a loan due on day 21; the new policy
returns `limit`. The [finding](findings/0007-lending-limits.md) explains
the sample and how to replay it in WebAssembly.

## Start a REPL

Install [Blood 0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19), put `blood` on your `PATH`, and run these commands from the repository root:

```sh
blood build
./forma repl
```

Enter one form per line. Parentheses call a function. In a `define`, the vector after the function name lists its parameters. The last expression is the result.

```lisp
(signature fee (-> Int Int))
(define fee [n] (+ n 1))
(define total [n] (* 2 (fee n)))
(define other [n] (+ n 10))
:type total
; (-> Int Int)
(total 5)
; 12
```

Change `fee` while the session is running, then ask how the change affected `total`:

```lisp
(define fee [n] (+ n 2))
:changes
; revision 2: reused 1, rechecked 2 (edits and dependents): ["fee","total"]; reused: ["other"]
:compare (total 5)
; previous: 12
; current: 14
```

The REPL holds a `signature` line until the next definition and retains it when you replace the body. Try `(define fee [n] false)`. The checker rejects it because `fee` promises an integer. `(total 5)` still returns `14`. Use `:source fee` to see the active definition and signature, `:undo` to restore the previous replacement (`12`), and `:quit` to exit. Adding a declaration clears the one-step undo history.

## Read and run a program

Vectors use brackets, records use braces, and keywords such as `:name` identify fields. Updating a record produces a new value. The original is still available:

```lisp
(define ana {:name "Ana" :active false})
(define active-ana (assoc ana :active true))
[(get ana :active) (get active-ana :active)]
; => [false true]
```

Choose when to check your code:

```sh
./forma examples/records.lisp          # Evaluate dynamically
./forma check examples/profile.lisp    # Infer types without running
./forma run examples/records.lisp      # Check first, then evaluate
./forma call examples/profile.lisp display-name '{:name "Ada" :team "Red"}'
# "Ada"
```

For `display-name`, the checker infers `(-> {:name a & b} a)`. The record must have a `:name` field. Its value can have any type `a`, and `& b` allows other fields such as `:team`. The result has the same type as `:name`.

When a public function needs a specific contract, put a signature before its definition:

```lisp
(signature double (-> Int Int))
(define double [n] (* 2 n))
```

## Build a vocabulary with libraries

Forma loads no prelude implicitly. Import the names you need, or have the host supply a set of libraries. The [sequence library](preludes/sequence.lisp) implements eager vector operations in Forma. For example, in a file at the repository root:

```lisp
(import "preludes/sequence.lisp" [distinct group-by])
(group-by (fn [n] (< n 3)) (distinct [1 3 4 2 1]))
; => [{:key true :items [1 2]} {:key false :items [3 4]}]
```

The [lending example](examples/lending.lisp) goes a step further. It imports a new declaration, `loan-rule`, alongside an ordinary function, `decide-loan`:

```lisp
(import "../preludes/lending.lisp" [loan-rule decide-loan])

(loan-rule Books 5 21)
(decide-loan Books {:today 100 :borrowed 4 :overdue false})
; => {:reason "approved" :due 121}
```

The [library](preludes/lending.lisp) defines what `loan-rule` means: a collection name, a borrowing limit and a loan duration in days. The declaration produces typed data. The function uses that data and an account to decide whether to approve a loan. Passing the day explicitly makes the result repeatable.

The [JSON library](preludes/json.lisp) represents objects as ordered entries.
`json-print` keeps their order. `json-canonical` sorts keys recursively by
Unicode scalar value; `json-indented` adds LF breaks and two spaces per
level. Neither adds a trailing newline. These printers preserve number
spellings, so `1.0` and `1` remain distinct. When constructing values
directly, supply valid JSON number tokens and unique keys. See
[printing examples](examples/json-print.lisp) and [immutable path updates](examples/json-paths.lisp).

`json-parse` returns `(JsonOk value)` or `(JsonError line column reason)`.
Locations count lines and Unicode scalars from one; CRLF is one break.
The parser rejects duplicate decoded keys and unpaired surrogate escapes.
See [parser examples](examples/json-parse.lisp). The parser uses an explicit
container stack; token scans can take quadratic time. Printing still uses
recursive calls, so depth and memory budgets limit large documents.

```sh
./forma run examples/sequence.lisp
./forma run examples/lending.lisp
./forma emit-json examples/lending.lisp
```

The complete lending program tests three cases: the last available book slot, an equipment limit and an overdue account. `emit-json` exports the rules and test results as `forma-data/v1` so another program can read them.

## What you can build today

The [expense desk](examples/expenses/README.md) checks a team's spending
policy, imports claims, explains decisions and routes reviews. The same
[Forma application](examples/expenses/review.lisp) drives Blood UI in a
macOS window and a browser. You can also [serve the decision function over
HTTP](examples/expenses/README.md#submit-and-import-over-http).

**Try the policy first.** With Blood 0.0.19 on `PATH`, run from the repo root:

```sh
blood build
./forma emit-json examples/expenses/show-policy.lisp
./forma emit-json examples/expenses/run.lisp
```

The second report contains 20 journeys and should say `"failed":0`.

**Open the desktop desk.** On macOS with Xcode command line tools and
network access for Blood packages:

```sh
BLOOD=blood sh experiments/blood-ui/build.sh
build/forma-ui experiments/ui/ui.lisp examples/expenses/review.lisp \
  --import examples/expenses/sample.txt --save build/desk.json
```

Select Sam's 52.10 travel claim, enter a note and approve it. Open
**Approved totals** to see the amount under both travel and reviewer.
Close the window normally. Replace `--import examples/expenses/sample.txt`
with `--resume build/desk.json` to reopen the saved review.

**Edit a rule in the browser.** Use Git, Node.js 24, Blood 0.0.19,
`wasm-ld` 21 and Binaryen (`wasm-opt` and `wasm-metadce`) on `PATH`.
Skip the clone if you already have the pinned checkout.

```sh
git clone --depth 1 --branch v0.0.19 https://github.com/anomalyco/blood.git build/.blood-src
node scripts/build-session.mjs
node experiments/web/build-scene.mjs
node experiments/web/serve.mjs
```

Open [the workspace](http://127.0.0.1:48137/) in Chrome, select **Review
desk**, download the sample and load it under **Replace batch**. You
should see 32 expenses and eight errors. In `meal-limit` change
`[configured] configured` to `[configured] 1500` and click **Run**. Ten approvals
become rejections. Evaluate `:changes` to see what was rechecked, then
undo. Click **Save workspace** before leaving the page to retain the model.

This is a single-reviewer demonstration. Larger files need chunking;
the [implementation report](findings/expense-desk.md) covers measured
limits, library costs and the work each host still does.

## Embed Forma or build an application

A host can keep a session open, load checked source and call functions with plain data. For programs that need I/O, Forma can describe the required services and possible failures in the function's type. The host supplies permissions and implementations. Recorded service responses can be replayed in tests.

| Start here | What you can try |
| --- | --- |
| [Language guide](LANGUAGE.md) | Modules, pattern matching, macros, effects and editor support |
| [Live browser workspace](experiments/web/README.md) | Preview the app in Blood UI, edit the task list, and save or resume a workspace |
| [Lending exploration](examples/lending-explore.lisp) | Run `node bench/lending.mjs` to compare 42 accounts and replay the smallest changed decision |
| [Blood UI desktop](experiments/blood-ui/README.md) | Run the same application source in a native macOS window with checked live reload |
| [Embedding guide](EMBEDDING.md) | Use native or Wasm sessions, set resource limits and call host services |
| [Compilation and hosting](HOSTS.md) | Build a standalone executable or expose HTTP, RPC and MCP endpoints |

## Edit a running Forma application

The [browser workspace](experiments/web/README.md) runs the task list in
Wasm. Blood UI draws the preview on canvas. Search for `rain`, press Tab
and Space to finish “book train”, then clear the search.

![Forma source and the Blood UI task list before editing](docs/tasks.png)

Change `Tasks` to `Today` in the heading and click **Run**. Evaluate
`:changes` in the REPL to see which definitions were checked again.
The selected task and its completed state survive the edit.

![The revised heading, two completed tasks and a report showing 49 definitions reused and two rechecked](docs/live-edit.png)

## Compile checked libraries

`./forma emit-core FILE…` writes [checked JSON](CORE-FORMAT.md) without
running the program. The [Blood library emitter](backends/blood/README.md)
and [Effect TypeScript generator](findings/0014-effect.md) consume this
graph. Each supports a subset of Forma.

```sh
npm ci --prefix backends/effect --ignore-scripts
./forma emit-core examples/direct-effects.lisp | node backends/effect/generate.ts
node backends/effect/verify.mjs
```

For a pure library, `--library` emits the concrete exports and the
functions they call. It uses the checked type of each reference to
specialize internal helpers, including helpers whose arguments have
extra record fields. It keeps eager definitions in evaluation order.

```sh
./forma emit-core examples/expenses/decide.lisp > build/decide.json
mkdir -p backends/effect/build
node backends/effect/generate.ts --library < build/decide.json > backends/effect/build/decide.ts
```

Public signatures must be concrete. Directly exporting the generic
dictionary still produces a located error. One helper may have up to
64 concrete function signatures. The default mode emits whole programs.

`node bench/targets.mjs` runs the [cross-target checks](bench/README.md)
after the ordinary gate has built the CLI and Wasm session. It lists each
backend's unsupported cases and checks that two planted faults are caught.

## Run Forma tests

```sh
./forma test examples/tests/*.lisp
./forma test --suite expenses --test "team lunch" examples/tests/expenses.lisp
node scripts/test.mjs examples/tests/*.lisp
```

Each file runs in a fresh interpreter. The final expression must return
a vector of [test results](examples/tests/smoke.lisp). Selectors match
exact names after evaluation. Failed expectations show their source
location and both values. Empty results and selections with no matches
exit unsuccessfully.

The Node runner also builds a Blood host and checks generated Effect
TypeScript using the [backend dependencies](#compile-checked-libraries).
It compares every result with the interpreter before applying the same
selectors. A disagreement fails even if the selected tests pass.

### External reference checks

```sh
node scripts/test.mjs --references examples/references/live.mjs examples/references/squares.lisp
node scripts/test.mjs --references examples/references/recorded.mjs examples/references/squares.lisp
```

`(agrees-with "square" {:input (str "" n) :output (str "" (square n))})`
returns a request with two JSON texts. Use `json-print` for structured
JSON. The runner checks all three targets produced the same request,
then resolves it once. Only load trusted reference modules: the default
export maps names to synchronous JavaScript functions or `{rows, sha256}`
tables. Rows are `[input, answer]` pairs. The digest covers the UTF-8
bytes of `JSON.stringify(rows)` in order. Each input must match exactly
one row. Use strings for integers outside JavaScript's safe range.
`./forma test` alone fails on unresolved requests.

### Seeded properties

```sh
node scripts/test.mjs examples/properties/*.lisp
node bench/properties.mjs
```

Inside a `suite`, `(property "identity" [x gen-int] (= (+ x 0) x))`
checks 1,000 draws with seed 42. Use `(property-seeded 73 "identity"
[x gen-int] (= (+ x 0) x))` to choose a seed. A generator takes an
index from 0 to 999 and returns a record with `value` and a string
`display`. See [the point generator](examples/properties/data.lisp)
for a user record. Put smaller cases first: the shrinker reports the
lowest failing index. Multiple generators share a draw with a different
permutation per binding; this samples a finite set of tuples.

## Verify the implementation

`blood test` runs the implementation tests. To compare the native and Wasm interpreters, install Node.js 24, `wasm-ld` 21 and [Binaryen 129](https://github.com/WebAssembly/binaryen/releases/tag/version_129) on your `PATH`. The independent reference interpreter uses Python 3 and its standard library.

```sh
node scripts/gate.mjs
```

[GitHub Actions](https://github.com/bjacobso/cloture/actions/workflows/gate.yml)
runs this standard gate and `node bench/quick-start.mjs` on pushes
using an Apple Silicon macOS runner. The [workflow](.github/workflows/gate.yml)
pins the Blood SDK archive by checksum.

The gate builds the CLI and Wasm artifacts, runs Blood tests and lint,
then checks native, Wasm and Python conformance. It stops at the first
failure. Use `BLOOD=blood node scripts/gate.mjs --full` to include native and Wasm
sessions, web, snapshots, lending and both backend suites. Install the
Effect dependencies above first. The full run also needs a C compiler,
`nm` and `llvm-objcopy` (`objcopy` on Linux). See the
[native build instructions](EMBEDDING.md#persistent-native-sessions--forma-sessionv1).
The full gate also builds and compares the macOS and browser scenes.
Install Chrome and follow the [web setup](experiments/web/README.md)
for the pinned Blood source and Playwright. The gate starts its own
loopback server on an available port.
`node conformance/run.mjs --coverage` lists every rule heading from the spec.
Each needs three ordinary successes and two rejections or boundaries.
A successful checked case with a different expected unchecked observation
counts only as a boundary. Run `node bench/gate-failures.mjs` to verify
the gate rejects a failing test, a wrong result and a missing rule in a
disposable copy.

See the [executable language examples](conformance/cases.json), [development goals](GOAL.md) and [benchmark methodology](bench/README.md).

## License

[MIT](LICENSE) © 2026 Ben Jacobson
