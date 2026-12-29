# Which definitions survive a live edit?

Changing the task heading reused **56 definitions** in the current
workspace (`node experiments/web/verify.mjs`). The original smaller
workspace reused 29. Both rechecked `view` and `ui-check`.
Editing an imported fee function rechecked that
function and its caller while leaving an independent function alone.
The full gate exercises both edits and compares the fee result with a
fresh load on native and Wasm.

**Question and hypothesis.** When a body changes, can the checker restrict
its work to the changed binding and code that depends on it? Consider
the [signed REPL example](../README.md#start-a-repl). Raising the fee by
one changes `total 5` from 12 to 14. The unrelated function `other` can
keep its existing type and closure.

**Method.** Resolve lexical bindings before indexing global references,
including functions passed as values. Traverse reverse edges from edits,
then check and evaluate affected bindings in order in a candidate session.
For a project, retain module scopes and linked names. Validate the new
view before publishing the session. A failed update must leave the last
accepted result observable.

**Evidence and limits.** `node scripts/gate.mjs --full` runs the shared
[revision cases](../bench/revisions.json) and the [task test](../experiments/web/verify.mjs).
`node bench/revise-fuzz.mjs --seed 1 --count 1000` also found no discrepancy
in [5,000 edits](0002-generated-revisions.md). Counters measure binding
reuse. They omit copying, reading and dependency discovery. Changed imports,
macros and new project dependencies can require a rebuild; every 30th
revision also rebuilds to release old syntax. Retained closures can report
positions from their original source.

**Related work.** [Adapton](https://doi.org/10.1145/2594291.2594324)
studies demand-driven incremental computation. Here the editor eagerly
checks transitive dependents before accepting an edit, even when the
user has yet to call them.

```sh
node scripts/gate.mjs --full
node bench/revise-fuzz.mjs --seed 1 --count 1000
```
