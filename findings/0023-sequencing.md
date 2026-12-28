# Can a macro replace `do!`?

Keep the existing lowering. The [14-line experiment](../bench/do-library.lisp)
produces the same answer on six small sequences, but its expansion helper
hits the depth guard on twenty bindings where the built-in returns 42.
The stock reader reserves `F#bind`, and declaring a macro literally named
`do!` has no effect: lowering runs before expansion.

**Hypothesis.** As with Haskell's translation of `do` notation, fold
bindings from the right into one bind and a continuation per action.
The experiment uses a one-pair `do!` to expose the existing unary bind
to Forma. `then!` passes syntax to a recursive expansion helper. It emits
the whole parameter vector as one splice because a literal lambda binder
must resolve before substitution.

**Reproduce.** After `node scripts/gate.mjs`, run `node bench/do-library.mjs`.
The driver selects the implementation by prepending the macro and
changing the call head. Native and Wasm check empty, dependent, outer
and repeated bindings, a typed failure skipping division by zero, and
two local requests. Wasm also checks the original division site and
malformed bindings. Python has no portable `do!` surface rule.

| Two dependent bindings, checked Wasm | Stock | Library |
| --- | ---: | ---: |
| Steps | 22 | 38 |
| Depth | 5 | 6 |
| Logical bytes | 1,141 | 3,255 |
| Median µs | 83 | 408 |

Binary search varies one limit at a time. Times include source reading,
checking and expansion on each call, with 101 observations after ten
warmups. The unary wrapper adds a call. This comparison measures the
currently expressible version; exposing bind directly could change the
cost. The 12 candidate lines in `effects.blood:89–100` stay in Blood,
with zero shipping prelude changes. A separate 40-binding probe trapped
in the stateless Wasm checker; it is excluded from the timing comparison.
MIN-2a added a stack guard to the bounded modules. The probe now reports
the physical stack limit and the same adapter accepts another call.
