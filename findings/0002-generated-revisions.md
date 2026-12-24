# Do incremental edits agree with clean loads?

`node bench/revise-fuzz.mjs --seed 1 --count 1000` found no disagreement
in 5,000 edits across 1,000 starting programs on native and Wasm. The
797 rejected edits preserved the last successful probe on both hosts.

**Hypothesis.** Rechecking edited definitions and their transitive
dependents should produce the same observations as loading the resulting
source in an empty session, even after a failed edit.

**Method.** Generate a function, a caller and an independent function
with a shadowing parameter. Vary the signature and integer subexpressions
using the EV-4 generator. Replace the callee, add a function or eager
value, delete a binding, resubmit the source before the last successful
edit, then swap two declarations. For each candidate compare the full
structured rejection or the type and value of a vector probing every
binding. After rejection probe the last accepted program again. Compare
both hosts' reports, diagnostics and observations.

| Edit | Accepted | Rejected | Reused / surviving bindings on acceptance | Rate |
| --- | ---: | ---: | ---: | ---: |
| Replace | 773 | 227 | 773 / 2,319 | 33.33% |
| Add | 1,000 | 0 | 3,000 / 4,000 | 75.00% |
| Delete | 491 | 509 | 1,473 / 1,473 | 100% |
| Undo | 1,000 | 0 | 3,000 / 3,491 | 85.94% |
| Reorder | 939 | 61 | 3,247 / 3,247 | 100% |

**Limits.** The order of operations and dependency shape are fixed.
Each function is sampled at one input. Undo tests source resubmission.
The hosts share the Blood implementation, so a common checker bug can
pass. Reuse counts exclude parsing, resolution and copying costs.

**Related work.** The oracle follows the from-scratch consistency
criterion in Hammer et al., [Adapton](https://doi.org/10.1145/2594291.2594324).
Here the experiment samples observable results and rejection locations.

**Reproduce** from the repository root with the README toolchain:

```sh
node scripts/gate.mjs --full
node bench/revise-fuzz.mjs --seed 1 --count 1000
```
