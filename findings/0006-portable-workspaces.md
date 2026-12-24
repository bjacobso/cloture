# What survives closing the workspace?

A search for `rain`, a completed train-booking task and a pending redo
survived the writer process exiting. After restoration, toggling the
same task produced the same model and widgets as in the writer.

**Question and hypothesis.** Is source history plus application data
sufficient to resume an interactive program? For deterministic updates,
rechecking the selected source against identical dependencies should
reconstruct the behavior needed for the next event.

**Method.** `node experiments/web/snapshots.mjs` starts a child that
changes the heading, undoes the edit, filters the list and toggles the
visible task. It saves the workspace and records the states before and
after a further toggle. The parent reconstructs the selected program in
fresh Wasm and compares source history, index, model and rendered rows,
then redoes the heading edit.

**Negative controls.** Truncated data, changed bytes, an incompatible
version, unexpected grants, an invalid history index, broken source and
different dependencies all failed. The active workspace survived the
rejected replacements. The [migration experiment](0004-task-migration.md)
adds a separate test for changing the task model.

**Limits and related work.** Like the [Elm Architecture](https://guide.elm-lang.org/architecture/),
the demo separates model, update and view. This test covers a task list
and one next event, on the same Wasm implementation. It requires matching
local libraries. The [format](../experiments/web/README.md#portable-workspaces)
stores at most 30 source revisions and checks only the selected revision
immediately. Live handles, permissions and in-flight work stay with the
host. A checksum detects corruption; snapshots must come from a trusted source.

```sh
node scripts/gate.mjs --full
node experiments/web/snapshots.mjs
```
