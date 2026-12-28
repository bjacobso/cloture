# Lowering a meal limit during review

Changing the desk’s `meal-limit` function from the configured 5,000 cents
to 1,500 rejected ten previously approved meals. Forma rechecked six
definitions, reused 49 and retained an earlier 71 linked forms. Editing
the imported policy declaration to the same value rebuilt all 14 modules.
Both paths produced the same queue as a fresh load.

## Question and hypothesis

Can the reviewer test a stricter rule without losing the batch? If the
imported declarations stay fixed, the checker should need only the changed
function and its callers. The earlier revision algorithm rebuilt any
project containing a macro, even on a function edit.

## Method and result

Run `node examples/expenses/edit-rule.mjs` after building the session
Wasm. The script imports `sample.txt` once and compares every rendered
row with a clean workspace. It checks a bad String limit, undo and a
separate change to the declaration. `node experiments/web/verify-review.mjs`
also exercises the editor. To try it, replace `[configured] configured`
with `[configured] 1500` in `review.lisp`, apply and evaluate `:changes`.

The affected chain was `meal-limit`, `desk-rule`, `current-policy`,
`describe-line`, `view`, `ui-check`. Undo had the same counts. Reuse
covered `ui-accept` and the desk’s `init-at`, `init`, `entry`, `ingest`,
`next-status`, `next-category`, `revise-line`, `back`, `record-choice`,
`has-id`, `select-line`, `update`, `matches-filter`, `visible`,
`line-widgets`, `choice`, `queue-view`, `detail`, `add-total`,
`total-widget` and `summary-view`, plus 27 imported definitions. APP-9
originally counted 22 reused definitions and 106 retained forms.
APP-10 moved the final display expression out of the policy module,
making more imported definitions eligible for individual reuse. APP-11
removed one earlier definition from the text library.

Each changed decision gained `line-limit`. IDs count accepted import
records, excluding the header and eight invalid records.

| Claimant | Record ID and amount |
| --- | --- |
| Ana | 1: 18.00, 6: 18.40, 7: 17.00, 11: 17.00, 14: 18.00, 17: 19.90, 20: 26.00, 23: 43.99 |
| Sam | 13: 32.00, 29: 19.95 |

## Limits and related work

The counters measure checker work. The view still evaluates decisions
for every record. No timing comparison follows from these counts.
The test uses one batch, a fixed date, no reviewer overrides and zero
prior spend. An existing rejection can gain a reason without changing
status. The live function overrides the desk only; the underlying policy
remains unchanged. Following the [incremental editing experiments](0005-incremental-limits.md),
reuse is conservative: only whole modules after the final unsupported
form are eligible, and a periodic checkpoint still rebuilds the graph.
