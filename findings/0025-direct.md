# Direct style as a syntax transformation

Keep the 135 lines of `direct.blood`. The [23-line L5 experiment](../bench/direct-library.lisp)
matched both E2 await fixtures and seven other cases on native and Wasm.
It required `await!` because lowering rejects a bare `await` before
the enclosing macro runs. Reconstructing a call also moves its diagnostic.

**Method.** After the standard gate run `node bench/direct-library.mjs`.
The driver rewrites `effect` and `await` to select the experiment. Like
a monadic translation, `lower-direct` returns syntax for an action.
It lifts atoms with `succeed`, uses a bind for an `if` test and keeps
its arms separate. A binary call sequences both operands before applying
the operator. An initial unit bind delays even a pure failure. The tests
exercise a skipped branch, an unused action, a returned action, nested
arithmetic, a `let`, shadowing and two suspensions.

**Counterexample.** In `(+ (quot 1 0) (await (succeed (nth [1] 1))))`
both paths report division by zero first. Stock points at `quot`.
The library constructs a new application around the original operator,
so L5 assigns it the invocation site. Even a complete traversal needs a
way to preserve that site or a different diagnostic contract.

| E2.await, checked Wasm | Stock | Library |
| --- | ---: | ---: |
| Steps | 27 | 27 |
| Depth | 5 | 6 |
| Logical bytes | 1,482 | 2,747 |
| Median µs | 103 | 457 |

The [measurement](../bench/action-cost.mjs) includes reading and expansion,
uses 101 timed calls after ten warmups and varies one limit at a time.
The helper covers a single `let` binding and binary applications. It
does not attempt general arities, `match` or all data forms. The spelling
and location failures already prevent replacement. No shipping lines
changed in Blood or the prelude.
