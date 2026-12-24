# Editing an expense rule in a running project

Lowering the meals limit from 5,000 to 3,000 cents rechecked six definitions
and retained 93. Sample lines 17 and 31 changed from approved to rejected
for `line-limit` (3,200 and 4,399 cents). A clean reload matched the entire
model and view. Changing a queue button label rechecked three definitions
and retained 96. `node bench/desk-edit.mjs` prints both sets of names.

**Question and hypothesis.** Can the desk reuse the graph when a rule is
written with a macro? If the macro definitions are unchanged and already
visible at the edit site, expanding the edited initializer again should
let ordinary dependency tracking find its callers.

**Method.** Load the sample, replace one literal in the imported policy,
and replay the parsed records in file order. Compare to a second Wasm
session started with the new source and the original text. Try a Boolean
limit, check that the running decisions survive, undo the valid change,
then edit `queue-view` in the same session.

**Result.** The original implementation rebuilt all 14 modules when it
encountered `macro`. The linker now retains both authored and expanded
roots. A binding connects an edited definition to its expanded root even
when a macro declaration emitted helper functions. Rechecking reached
`policy`, `enqueue`, `load-batch`, `replay-batch`, `update` and `ui-check`.
`decide` takes the policy as data and stayed unchanged. The function edit
reached `queue-view`, `view` and `ui-check`.

**Threats to validity.** Counts measure dependency reach, not elapsed time.
The two edits have different callers. Replay starts with zero prior spend
and excludes manual reviews. The sample has no blank lines, so its physical
line numbers follow from the header and located errors. Macro definition
edits, new global dependencies and periodic checkpoints can still rebuild.

**Related work.** [Generated revision comparisons](0002-generated-revisions.md)
also use clean execution as an oracle. Here the edited value crosses a module
boundary and uses typed expansion.

**Reproduce** from the repository root with Blood and the Wasm tools installed:

```sh
node scripts/build-session.mjs
node bench/desk-edit.mjs
node bench/sessions.mjs
```
