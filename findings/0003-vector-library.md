# Can map, filter and reduce move into a Forma library?

Keep all three primitives. The [17-line library](../bench/vector-library.lisp)
passes all five D2 fixtures on native, Wasm and Python, but changes a
[D1](../SPEC.md#d1--records-and-equality) observation: `(= map map)` goes
from `true` to `false`. The same holds for `filter` and `reduce`. Primitive
functions compare by name and closures always compare unequal. The library
also exhausts the default logical memory allowance mapping 512 integers.

**Hypothesis and method.** A fold with `count`, `nth` and `conj` should
express all three operations. Split the index interval in half and pass
the left result to the right fold. This keeps logarithmic recursion depth
while preserving callback order, including subtraction in D2.fold. The
experiment prepends the definitions to shadow the three primitives; the
default implementation remains available for comparison. Check exact types,
values and locations after subtracting the library line offset. Both D2
errors and division by zero in an authored callback retained their sites.
An allocation failure inside the fold points into the library.

**Cost.** `node bench/vector-library.mjs` binary-searches the minimum
accepted limits of the checked Wasm API for the sum of squares from 1 to
100, varying one allowance at a time. `node bench/compare.mjs --vector-library`
measures unchecked Wasm from source to printed value for the same input.

| Measurement | Primitive | Library |
| --- | ---: | ---: |
| Evaluation steps | 610 | 15,530 |
| Depth | 4 | 38 |
| Logical bytes | 35,887 | 5,849,091 |
| Median µs per evaluation | 123.10 | 2,447.53 |

`node bench/compare.mjs` independently measured 124.58 µs for the stock
Wasm case (v1 `2bcc5dbe`: 224.93 µs). The paired run was 19.88× slower
with the library. The two evaluator branches in `functions.blood:226–253`
and the three type schemes in `infer.blood:30–38` account for 37 candidate
lines before shared dispatch and code generation. Zero Blood lines can
be removed by this substitution under the current contract. The 17
experimental lines include comments and blanks; shipping preludes are unchanged.

**Limits and related work.** The construction uses the list-fold pattern
described by Hutton, *A Tutorial on the Universality and Expressiveness
of Fold* (1999), with vector indexing. One implementation and workload
cannot establish a performance lower bound. Timing includes reading the
library each time; logical bytes are budget charges, not resident memory.
The equality counterexample applies independently of these costs.

```sh
node scripts/gate.mjs --full
node bench/vector-library.mjs
node bench/compare.mjs --vector-library
node bench/compare.mjs  # additionally needs the v1 checkout in ../forma-lang
wc -l bench/vector-library.lisp
```
