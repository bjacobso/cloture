# 0016 · Cost of a compiled decision

**Result.** Plain Blood went from 389.1 to 15.0 ms for 10,000 matching
decisions. The largest measured reduction came from avoiding per-call
boxed initialization and conversion of constant records (189.0 to 15.0 ms).
Metered execution kept its accounting and saw no clear improvement.

**Question and hypothesis.** Would eliminating record maps and indirect
calls account for most of the time? `node bench/profile-library.mjs`
at `5c9c5ce` sampled a separate 100,000-input macOS run. Of 1,419
inclusive samples in the wrapper, 229 included indirect invocation,
228 copy accounting, 158 initialization and 76 field access. These
overlap and include callees. Known global calls were already direct.
Sampling the third stage with the same command found 792 samples in
`unpack9` (configuration conversion), 249 in `initialize` and none
in `invoke_item`. The generated caller read two fields by unpacking
the whole configuration twice.

**Method.** `node bench/expense-speed.mjs` checks every result against
a Wasm interpreter session. Seed 1 supplies independent normalized lines
and monthly balances. Times in ms, one local run per stage:

| Change | Wasm session | Blood plain | Blood metered | Node |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 2120.5 | 389.1 | 386.2 | 18.2 |
| Skip recursive accounting when off | 2068.5 | 344.0 | 383.7 | 26.0 |
| Typed helpers, boxed constants | 2165.7 | 189.0 | 387.0 | 19.4 |
| Construct total constants directly | 2166.3 | 15.0 | 397.3 | 19.7 |
| Final verification with conservative depth guard | 2038.1 | 21.0 | 385.9 | 19.6 |

**Related work.** As in [the Effect backend](0014-effect.md), matching
checked use sites closes record tails. Blood emits structs, direct calls
and loops for known callbacks. A typed helper previously unpacked the
same configuration twice per call. Constructing it directly also avoids
initializing unused literal tables. The last measurement combines both
changes; the profile alone cannot attribute the entire gain to startup.

**Limits.** The fast path is opt-in. Metering, dynamic callbacks,
unresolved rows, tagged values and the raw import branch still use
boxed values. A failed fast path retries the pure entry for diagnostics.
The benchmark excludes CSV parsing, external JSON conversion and startup.
Wasm includes session calls. Single samples, JIT warmup and different
host boundaries limit cross-runtime comparisons.

**Reproduce.** Build the CLI and Wasm with `node scripts/gate.mjs`,
then run `node bench/expense-targets.mjs` and `node bench/expense-speed.mjs`.
Use `5c9c5ce` and `2c153a6` for the first two rows. To isolate the third
row, temporarily force `initialize` to `constants` in the direct emitter.
