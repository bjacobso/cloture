# Can a task list survive a new required field?

Yes, for the tested `showDone : Bool` addition. `node experiments/web/snapshots.mjs`
preserved the search query, selection, task text and completion flags in
both a live edit and a fresh Wasm session reading an older snapshot.
Undo recovered the old model. A mistyped result and a division by zero
both left the running workspace intact.

**Question and hypothesis.** Can a pure function written in the new
program transform existing state without exposing a partially updated
application? The workspace already validates the candidate view before
acceptance. The migration can run in that same transaction.

**Method.** The host checks the old `init` result type against the known
expanded task record. It adds a signed wrapper from that record to the
new program's `Model`, checks its call to the author's `migrate`, applies
it to the old data, then checks the model and renders the candidate view.
Restoration stages the old snapshot and the upgrade before swapping
sessions. The test sets `showDone` to false during migration and true
in `init`, so a reset cannot pass for a successful transfer. It saves
again, resumes, undoes, redoes and dispatches the next event.

**Comparison.** [Kitsune](https://mhicks.me/papers/hayden12kitsune.html)
uses annotations to generate transformations that traverse old C program
state. Here one application-owned record crosses the update boundary
between events. [Unison](https://www.unison-lang.org/docs/the-big-idea/)
identifies definitions by hashes of syntax trees with dependency references
replaced by hashes. Forma keeps ordered source revisions and checks a
workspace dependency digest; that digest alone cannot convert values.
[Erlang's gen_server code_change/3](https://www.erlang.org/doc/apps/stdlib/gen_server.html#c:code_change/3)
receives a version, state and extra argument and returns a new state or
an error. Forma checks the conversion against both model types and
retains data on each side for undo instead of requiring a reverse function.

**Limits.** The host recognizes a single old type rendering and a closed
target data profile. A different field order in the printed old type can
require another profile. Additional snapshots of the model consume the
same workspace byte allowance. The tests cover trusted offline code with
matching dependencies. They do not establish correctness of the author's
choice of field values or cover in-flight requests.

```sh
node scripts/gate.mjs --full
node experiments/web/snapshots.mjs
```

See the [editor steps and snapshot format](../experiments/web/README.md#migrate-an-existing-task-list).
