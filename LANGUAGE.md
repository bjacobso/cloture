# Writing Forma programs

[Forma v2](README.md) · Run commands from the repository root.

### A small language example

```lisp
; preludes/core.lisp
(define square [x] (* x x))

; examples/distance.lisp
(define distance-squared [x y]
  (+ (square x) (square y)))

(distance-squared 3 4)
; => 25
```

## Checking, collections and macros

```sh
./forma check examples/profile.lisp
# display-name : (-> {:name a & b} a)
# active-names : (-> (Vector {:active Bool :name a & b}) (Vector a))
./forma run preludes/core.lisp examples/users.lisp
# ["Ana" "Kai"]
./forma call examples/profile.lisp display-name '{:name "Ada" :team "Red"}'
# "Ada"
./forma run examples/orders.lisp
# [45 0]
./forma run examples/modules/shop.lisp
# [96 100]
```

`check` infers types without running code. `run` checks all files before evaluating. `call` loads one checked file and invokes a named function with literal data. The bare `./forma file.lisp` interpreter and Wasm benchmark entry still use runtime checks only. The static subset requires homogeneous vectors and direct applications of `get` and `assoc`. Open records support replacing an existing field while preserving the other fields. Closed records also accept new keys.

The native and Wasm interpreters and standalone executables share immutable vector prefixes and record versions within an evaluation. Linked applications store self-contained initializers and allocate a fresh version arena per invocation. Record edits compact every 32 updates. Whole-vector consumers may materialize their inputs. Logical budgets still charge the original copy costs.

Run `node bench/sharing.mjs [OLD_BINARY]` for interpreter timings, `node bench/aot-sharing.mjs` to inspect parent indices in the emitted runtime, and `node bench/aot-domain.mjs` for standalone results and budget boundaries.

The [thresholds prelude](preludes/thresholds.lisp) captures a field name in a typed expression macro, then generates two checked definitions from one domain declaration. `./forma run examples/thresholds.lisp` returns `[17 18]`. See [T5 and L2](SPEC.md#t5--nominal-typeclass-dispatch) for tagged typeclass instances and macro rules.

These examples also run as standalone executables:

| Source | Feature | Result |
| --- | --- | --- |
| [generic-instance.lisp](examples/generic-instance.lisp) | `(Describe (Box a))` requires `(Describe a)` and resolves recursively | `"box:box:int:42"` |
| [indexed.lisp](examples/indexed.lisp) | An evaluator with signature `(-> (Expr a) a)` refines `a` separately in each constructor arm | `42` |
| [computed.lisp](examples/computed.lisp) | A macro computes a reminder label and delay during expansion | `{:label "2 days" :delay-ms 172800000}` |
| [length-index.lisp](examples/length-index.lisp) | `safe-head` accepts only nonempty vectors, as witnessed by the length index | `42` |
| [existential.lisp](examples/existential.lisp) | Each package holds a value and a function that can consume its hidden type | `[43 2]` |
| [multi-instance.lisp](examples/multi-instance.lisp) | One polymorphic helper dispatches on two ordered argument types | `["yes:42" "ok:7"]` |
| [generic-pair.lisp](examples/generic-pair.lisp) | A generic `Combine` instance unwraps boxes recursively and requires evidence for both inner arguments | `["box:box:yes:42" "yes:7"]` |
| [nested-instance.lisp](examples/nested-instance.lisp) | `Score (Batch (Vector a) a) b` checks the fallback against the vector element type and recursively scores nested batches | `[42 7 0]` |
| [syntax-functions.lisp](examples/syntax-functions.lisp) | Recursive expansion functions build a literal reminder schedule | `[86400000 172800000 259200000]` |
| [syntax-rules.lisp](examples/syntax-rules.lisp) | A rule macro inspects comparisons and generates checks over local variables | `[true false]` |

Inside a template, `~(compute (* days 86400000))` evaluates a pure primitive expression with literal arguments. Its result becomes literal data in the expanded program. Computations share expansion fuel and temporary space, have no application globals or grants, and reject calls in literal slots even in an untaken branch.

Pass `(syntax slot)` explicitly to inspect a caller expression without running it. For example, this macro reverses expressions before they run:

```lisp
(define-for-syntax flip [x] `[~@(reverse (syntax-children x))])
(macro (backwards xs) `~(compute (flip (syntax xs))))
(backwards [(+ 2 3) 42]) ; [42 5]
```

Use `syntax-error` to point to a particular input node. See [L5 and L6](SPEC.md#l5--structured-expansion) for syntax operations and nested quotation.

Run `./forma trace examples/thresholds.lisp` to check the program and print the [expansion trace](SPEC.md#l7--macro-expansion-traces) as JSON without executing it. The combined Wasm module exposes the same operation as `load(module, "trace")`. Each frame gives the definition, invocation and argument positions as `path:line:byte-column`. For example, `limits` expands into two `threshold` calls written in the prelude; their forwarded arguments still point into the example. Errors show the failing chain below the primary diagnostic. The language server exposes those locations as related information.

Use `define-for-syntax` for reusable functions called by `compute`. Helpers can call earlier helpers or themselves. The checked path infers helper types in a separate environment. Dynamic evaluation uses runtime checks. Both paths reject effect forms and cap computation depth at 32. The generated executable contains the computed data and omits the helper definitions.

## Modules and source bundles

[The orders example](examples/orders.lisp) combines a record alias, a generic tagged type, a function signature and exhaustive pattern matching. The checker validates every arm, including those the program never takes.

File modules can `(export price)` and `(import "./pricing.lisp" [price])` or use `:as pricing` to call `pricing/price`. Imports are relative to the importing file. See [shop.lisp](examples/modules/shop.lisp).

Hosts can supply a [self-contained source bundle](examples/shop.json). `decode_project` reads `forma-source/v1`; `check_project` checks without executing and `load_project` commits only after successful evaluation. The linker reads only the supplied source map. Use normalized absolute virtual paths, select preludes in load order, and import modules relative to their importer. Python and JavaScript sessions accept the decoded bundle via `session.project(bundle)`. Success replaces the entire session program. Failed edits leave it intact.

```sh
./forma project check examples/shop.json
./forma project run examples/shop.json          # 18
./forma project call examples/shop.json price 6 # 22
./forma project emit-json examples/shop.json
```

`./forma run examples/unless.lisp` loads a [template macro](preludes/syntax.lisp) with quasiquote and unquote. Macro parameters can also splice rest arguments into a template. See [L4](SPEC.md#l4--expansion-time-functions) for bounded compile-time functions.

## Typed preludes

```lisp
(import "../preludes/entities.lisp" [entity])
(entity Customer {:name String :active Bool})
Customer
```

Run `./forma run examples/customer.lisp` to see the result. [`entity`](preludes/entities.lisp) is written in Forma. [The operations prelude](preludes/operations.lisp) also checks handler references against declared request and response types. `./forma run examples/greetings.lisp` produces HTTP, RPC and MCP descriptions plus a sample result. The [compiled MCP example](HOSTS.md#mcp-tools) serves manifest-selected tools over stdio.

`./forma emit-json examples/customer.lisp` projects the checked result to versioned JSON, including JSON Schema for the captured record.

`./forma import-json artifact.json [schema.json]` reads a `forma-data/v1` envelope, validates it and writes the normalized envelope. Use `-` for stdin. To check the value against a contract, supply a second `forma-data/v1` envelope whose `value` is the schema. For example:

```sh
printf '%s\n' '{"format":"forma-data/v1","value":{"type":"integer"}}' > build/id-schema.json
printf '%s\n' '{"format":"forma-data/v1","value":9223372036854775807}' | ./forma import-json - build/id-schema.json
```

Blood hosts call `import_artifact(text, mut budget)` to obtain `Data` and `validate_artifact(value, schema, mut budget)` to enforce a trusted contract. Schema selection is explicit because a projected schema and an ordinary record can have identical JSON. Symbols and keywords import as text. Integer tokens must fit signed 64-bit values; decimal or exponent tokens decode as finite floats. Validation supports the exported subset: scalars, string `const` and `enum`, arrays and closed objects with required and optional fields. Unsupported schema keywords fail validation. Each input is limited to 8 MiB and shares parser, memory, temporary and checking allowances. Import never executes Forma.

Run `./forma repl examples/customer.lisp` and enter one form per line:

```lisp
:type display-name
(get Customer :fields)
(define fee [n] (+ n 1))
(define fee [n] (+ n 2))
:compare (fee 5)
:quit
```

Only definitions entered interactively can be replaced. A `signature` line
returns `pending`; the REPL checks it together with the next definition.
Replacing only the body retains the signature. Submit a new `signature`
followed by the definition to change the contract. The REPL rechecks
callers even if the body is identical. `:source` shows both lines.
Failed updates preserve the previous working state. `:compare` evaluates
one expression on two revisions; it does not establish equivalence for every
input. `:changes` reports reuse and rechecking or the reason for replay.

## Functions, optional fields and tagged types

Use `&` before a final parameter to collect extra arguments into an immutable vector. All extra arguments in one call must share an element type. Fixed parameters can have different types. The rest vector is empty when the caller supplies only the required arguments.

```lisp
(define total [base & amounts] (reduce + base amounts))
[(total 42) (total 10 12 20)] ; [42 42]
```

The [receipt example](examples/aot-rest.lisp) captures the rest vector in a returned closure. Variadic functions use the general invocation path, including when called by name. The checker still requires a fixed function type in callback positions such as `map`; wrap a variadic call in a fixed-arity lambda there.

When a record literal is checked against a type containing an `(Optional T)` field, omission supplies `None`. A raw `T` becomes `(Some value)`, including `false`, zero and empty vectors. Explicit `None` and `Some` values pass through unchanged. Use `match` to handle both cases:

```lisp
(type Details {:id Int :vendor (Optional String)})
(signature vendor (-> Details String))
(define vendor [details]
  (match details.vendor (Some name) name None "missing"))
```

Build [the complete example](examples/aot-optional.lisp) with `scripts/build-native build/vendors examples/aot-optional.lisp`. Running `./build/vendors` prints `["missing" "missing" "Ada" "Kai"]`.

User-defined `Tagged` types can be generic or recursive. Constructors are first-class functions: `(Empty)` constructs a value, while `Empty` in a pattern selects that variant. The checker requires exhaustive coverage, either by naming every variant or by ending with a reachable `_` case. The [tree example](examples/aot-tree.lisp) sums the leaves of a recursive tree:

```lisp
(type Tree (Tagged Empty (Leaf Int) (Branch Tree Tree)))
(define sum [tree]
  (match tree
    Empty 0
    (Leaf value) value
    (Branch left right) (+ (sum left) (sum right))))
(sum (Branch (Leaf 12) (Branch (Empty) (Leaf 30)))) ; 42
```

## Effects

`./forma check examples/console.lisp` infers the operation required by `log` and the error it can return. `./forma run examples/console.lisp` supplies a local function for `Console.print`, catches `ConsoleUnavailable` and runs the resulting closed action. The example returns `nil` and writes nothing to a real console.

Compiled actions stay inert until `run-effect`. Use `do!` to sequence actions, `fail` to raise a declared error, and `catch` to recover from a specific error. A failure skips subsequent bindings until a matching handler runs. `provide` supplies pure functions for service operations. The checker rejects `run-effect` if any operation or typed failure remains unresolved. Standalone binaries have no ambient host services.

Use `(effect expression)` to write a direct-style body. `(await action)` gives you the action's success value inside that body. For example, [direct-effects.lisp](examples/direct-effects.lisp) reads a value and optionally writes an updated one:

```lisp
(define update [id save]
  (effect
    (let [value (await (Store.read id))]
      (if save (await (Store.write (+ value 2))) value))))
```

`./forma check examples/direct-effects.lisp` infers `(-> Int Bool (Effect Int [Missing] [Store.read Store.write]))`. Both operations need authorization even when `save` is false. Only the selected branch runs. A missing record skips the write. Run `./forma run examples/direct-effects.lisp` to see `[42 40 -1]` with local handlers.

The body stays inert until execution, including work before the first `await`. Strict operands run left to right. The final value becomes the successful result; returning an action without `await` leaves it nested. `effect` and `await` are reserved. Use a new `effect` inside a nested function, or inside a `do!` or `catch` continuation. Lowering generates ordinary lexical continuations and checks the resulting body against a 128-level nesting limit.

#### Scoped resources

`(with-resource [name acquire release] body)` returns an inert action. The acquisition action supplies `name` to the body and release expressions. Both expressions return actions. Release must produce `Unit` on success. For example:

```lisp
(define read-one [id]
  (with-resource [file (Files.open id) (Files.close file)]
    (effect (+ 1 (await (Files.read file))))))
```

`./forma run examples/scoped.lisp` returns `[42 -1 -2]` for success, a read failure and a close failure. The checker includes the requirements and failures of all three actions. A host must grant `Files.close` before any file can open. The example passes integer handles; hosts are responsible for rejecting stale handles.

After acquisition succeeds, Forma runs release once on success, typed failure, a runtime diagnostic or cooperative cancellation. Nested scopes close in reverse order. A failed acquisition skips its own release. A typed release failure replaces a successful result; if both actions fail with typed errors, the body error wins. An outer `catch` runs after cleanup.

Acquisition and release defer caller cancellation, so keep both bounded. The body sees the caller's original cancellation flag. All phases share the same host, journal and execution limits. Cleanup can itself fail: exhausted budgets, hard process termination and a provider that never returns can prevent completion. Hosts that own external resources need their own fallback cleanup for those cases.

### Handlers

Use `(handle clauses action)` when a local implementation can perform other operations or fail. `handle` is a reserved form. Its first argument is a nonempty closed record. For example, [handlers.lisp](examples/handlers.lisp) delegates cache reads to a store and recovers from a missing cache entry:

```lisp
(handle {:Cache.read cached
         :Missing (fn [problem]
                    (match problem (Missing row) (Store.read (+ row.id 4))))}
  (do! [n (Cache.read id)] (succeed (+ n 2))))
```

An operation clause accepts the operation's arguments and returns an action producing its result. Success resumes the protected computation once. A recovery clause receives the tagged error and supplies the result of the whole computation, skipping any remaining bindings. It can catch failures introduced by an operation clause. Run `./forma run examples/handlers.lisp`: `[42 40]` shows the successful read getting the extra two and the recovered read skipping that step.

Clause bodies run under the surrounding providers. A clause can forward the same operation outward or rethrow an error. Sibling operation clauses cannot supply its requests. The checker removes handled requirements and recovered failures, retaining effects introduced by the clauses and any failures declared by a service until explicitly recovered. Each local or forwarded request consumes budget. Host grants cover every remaining requirement, including those used only during recovery. Invalid host replies and budget exhaustion bypass recovery.

### Effect rows and constraints

Higher-order functions can combine actions without naming every service or failure up front. For example, [the users application](examples/aot-host.lisp) defines:

```lisp
(define chain [first-step next-step id]
  (do! [user (first-step id)] (next-step user)))

(define recover-missing [action]
  (catch action
    (Missing problem)
    (match problem (Missing info) (succeed (- 0 info.id)))))
```

`./forma check examples/aot-host.lisp` prints `recover-missing : (-> (Effect Int [Missing & a] [& b]) (Effect Int [& a] [& b]))`. Here `a` represents the remaining failures and `b` represents all required operations. `chain` combines both callbacks’ rows. Passing a lookup and a save through `chain` and `recover-missing` leaves `update` with `(Effect Int [Rejected] [Users.find Users.save])`. The host must grant both operations before execution, even if the lookup fails.

Function signatures can use `[& e]` for an unknown failure row, `[& r]` for an unknown requirement row and `[& e & f]` for their union within one kind. Each variable has one kind. `[Missing & e]` requires `Missing` and binds the remaining failures to `e`. Host entries and service declarations still require closed contracts.

When either callback can supply a handled label, the checker infers a `has` constraint. Write it explicitly with `where`:

```lisp
(signature recover-chain
  (where (has Missing e f)
    (-> (-> Int (Effect Int [& e] [& r]))
        (-> Int (Effect Int [& f] [& s]))
        (Effect Int [& (without e Missing) & (without f Missing)] [& r & s]))))
```

At least one callback must declare `Missing`. The handler removes it from both rows, preserving all other failures and requirements. `provide` works the same way with operation labels such as `(has Store.read r s)`. Run `./forma run examples/row-constraints.lisp` to try the first, second and both callbacks failing. Passing two callbacks that cannot fail with `Missing` is a type error.

## Signatures and polymorphic recursion

Adjacent functions can be mutually recursive. The checker infers one set of callback constraints for each cycle and checks them afresh at every external call. In [recursive-effects.lisp](examples/recursive-effects.lisp), `recover` catches `Missing` and `supply` provides `Store.read`. Either function can reach the other, so both require the callbacks to supply both labels between them. Either label can also escape via the other branch. `finish` handles those remaining effects. Run `./forma run examples/recursive-effects.lisp` to see `[42 -1 42 43]`.

Write `(signature name type)` immediately before a definition to check its full contract. The final type in `(-> ... result)` is the return type. This spelling also works for service operations and typeclass methods. Existing `(: name type)` declarations still work. Use `(: expression type)` for expression annotations.

Place a signature immediately before any or all functions in a cycle. An eager definition between functions ends the group.

```lisp
(signature even? (-> Int Bool))
(define even? [n] (if (= n 0) true (odd? (- n 1))))
(signature odd? (-> Int Bool))
(define odd? [n] (if (= n 0) false (even? (- n 1))))
```

Type and row variable names are local to each signature. Every call to a signed function gets fresh variables, including calls from its own body. The checker verifies each body against the full signature. In [recursive-signatures.lisp](examples/recursive-signatures.lisp), the functions reverse their callback arguments and each declares `has` constraints for both `Missing` and `Store.read`. Run `./forma run examples/recursive-signatures.lisp` to see `[42 42]`. Removing `(has Missing x y)` from `supply` produces `missing has constraint for Missing`.

**Polymorphic recursion** lets a recursive call change the type of an argument. For example, `wrap` changes `a` to `(Vector a)` at each step:

```lisp
(signature wrap (-> a Int Int))
(define wrap [x n] (if (= n 0) 42 (wrap [x] (- n 1))))
(wrap true 3)
```

Without the signature, `wrap` must use one argument type throughout its recursive definition. Unifying `a` with `(Vector a)` then fails with `infinite type`. In a mutual cycle you can annotate just the function called at different types. Calls within a remaining unsigned cycle still share monomorphic assumptions.

The [effectful example](examples/polymorphic-recursion.lisp) also swaps two callbacks at each step. Each recursive call must satisfy the failure and service constraints with the callbacks it actually passes. Run `./forma run examples/polymorphic-recursion.lisp` to see `[42 -1]`. Passing `Store.read` twice in the recursive call fails checking because neither callback supplies `Missing`.

## Editor support

Build `forma`, then configure a language client for `.lisp` with command `node`, argument `/absolute/path/to/cloture/scripts/forma-lsp.mjs`, stdio transport and a workspace root URI. For projects using the [core prelude](preludes/core.lisp), set `initializationOptions` to `{"preludes":["preludes/core.lisp"]}`. Paths are relative to the workspace. Alternatively, explicitly import selected helpers such as `(import "../preludes/core.lisp" [identity compose])`.

The server accepts incremental UTF-16 edits and full-document replacements and supports diagnostics, hover, go to definition, document symbols and top-level completion. It sends `forma-source/v1` bundles, including unsaved imports and preludes, to persistent `./forma editor` workers. Compare a fresh inspection with `./forma project inspect examples/shop.json`. Neither path evaluates the program.

The server keeps up to four workers and tracks which open projects depend on each changed file. Each worker rereads, resolves and expands the project, then resumes inference from a matching declaration boundary. It keeps up to 16 checkpoints. Changes to syntax, source locations, expanded macros or recursive groups can invalidate a checkpoint. The checker rechecks the entire suffix after the checkpoint.

Signatures and recursive groups commit together. On a type error, the checker discards the failed group's bindings and continues with independent declarations, reporting up to 16 errors. Valid definitions remain available for hover and completion. An unfinished form or string can trigger up to three checks of earlier complete lines while preserving the syntax diagnostic. Other reader, module and expansion errors can still stop checking. Snapshots are limited to 8 MiB. Run `node bench/lsp.mjs` to exercise the editor protocol and compare reuse with fresh checks.
