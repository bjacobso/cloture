# Can generated programs pass checking and fail with a type error?

`node bench/soundness.mjs --seed 1 --count 10000` found **zero unexpected
runtime failures** in 30,000 inputs on native Blood, Wasm Blood and Python.
All three rejected 10,000 mutations during checking and returned identical
types and values for 10,000 unmodified programs. The remaining 10,000
inputs passed checking and produced the intended runtime errors: 3,334
overflows, 3,333 divisions by zero and 3,333 out-of-bounds vector reads.

**Hypothesis.** With adequate resources, the ordinary checked fragment
should reach a value or an error explicitly allowed by N1 or D2.
In particular, applying an integer as a function or supplying a non-Boolean
predicate should be caught before execution.

**Method.** For each bounded EV-4 program, replace one closed integer
operand with one of eleven malformed expressions, cycling independently
of the ten program templates. The mutations include incompatible branches,
heterogeneous vectors, an absent field, a bad callback and a bad unused
function. Each trial also takes a valid operand through a separate program
that triggers one permitted error. Compare outcomes across implementations
and fail on an unexpected runtime category or different successful results.

**Test correction.** An early 250-sample run returned seven values for
supposed mutations. A tagged template can omit an operand when constructing
its nullary alternative. The generator now selects only operands that
affect the rendered source and asserts that every mutation changes it.
No language change was needed.

**Limits and related work.** This follows the generated-property approach
of Claessen and Hughes, [QuickCheck](https://doi.org/10.1145/351240.351266).
The counts include repeated shapes. The search samples integer results,
small terms and selected faults. It cannot prove soundness, distinguish
all rejection reasons or cover effects and expansion. The two Blood targets
also share the checker.

```sh
node scripts/gate.mjs --full
node bench/soundness.mjs --seed 1 --count 10000
```
