# Can ordinary sequencing guarantee release?

Keep `with-resource`. On native and Wasm the [two specialized macros](../bench/resource-library.lisp)
matched successful release, reverse order and body-first typed failure.
The release type error moved from column 43 to the macro invocation at
column 13. More importantly, a runtime error bypassed the library close.

**Hypothesis.** Bind acquisition first, so failure skips the body and
release. Catch a body failure, run release while suppressing a later
typed failure, then rethrow the original. Put normal release outside the
catch to avoid running it twice. `catch` requires a specific label to
be present, so the experiment chooses a version for a known `Oops`
failure or one for an infallible body. It cannot infer that choice from
the syntax of an arbitrary call.

**Reproduce.** After the gate, run `node bench/resource-library.mjs`.
The driver compares the four E2 resource fixtures with the stock
observations. For the decisive Wasm case, the body divides by zero and
release indexes past `[nil]`. Stock reports the bounds error from
release, showing that it ran. The macro reports division by zero:
ordinary `catch` handles typed failures only. `actions.blood` also masks
cancellation during acquisition and release. The experiment did not
inject cancellation.

| Successful E2.resource, checked Wasm | Stock | Library |
| --- | ---: | ---: |
| Steps | 18 | 31 |
| Depth | 4 | 7 |
| Logical bytes | 911 | 2,645 |
| Median µs | 73 | 236 |

The [timer](../bench/action-cost.mjs) measures from source, including both
macro declarations, over 101 calls after ten warmups. It finds minimum
allowances by binary search. The 20 experimental lines replace none of
the 19 lowering lines (`effects.blood:57–75`) or the runtime scope.
As in Haskell's `bracket`, masking and cleanup after interruption need
support below the successful continuation. The error example establishes
an observable difference independently of these particular timings.
