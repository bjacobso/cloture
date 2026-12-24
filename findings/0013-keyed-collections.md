# When are vectors enough for keyed collections?

The expense tally works with ordinary Forma vectors and inferred types.
Building 1,000 distinct keys exceeded a million steps on both targets.
For ten repeating keys, grouping and counting by filtering finished at
1,000 inputs; the dictionary variants either failed or cost more. Keep the
filter implementations and defer a new primitive until the desk profile
shows a need for large distinct-key tables.

**Question and hypothesis.** Can a vector of unique key/value records
replace dynamic field access? Lookup scans linearly. Repeated insertion
should become quadratic, while ten categories might still be cheap.

**Method.** `node bench/keyed.mjs` runs checked source with a descending
input, first checking that the input alone fits. Dictionary work merges
distinct records, updates, looks up, removes and lists keys. Set work
unions and tests membership. Stable sort projects integer keys. Group and
count workloads project ten keys. Helpers capture the search key or pivot
outside the frame holding the vector to avoid copying it per callback.

**Result.** Each cell gives native/Wasm milliseconds and logical steps,
including input generation. S means one million steps exhausted; M means
256 MiB of logical memory exhausted. Failure times measure only the work
before refusal. Both targets agreed on the limit or exact step threshold.

| Work | 10 | 1,000 | 100,000 |
| --- | ---: | ---: | ---: |
| Dictionary | 31.0/18.3 · 1,633 | 124.3/203.7 · S | 210.6/1635.9 · S |
| Set | 10.1/13.3 · 806 | 69.9/123.0 · S | 109.6/170.0 · S |
| Sort | 10.2/13.2 · 1,580 | 60.2/98.8 · 322,255 | 166.6/211.0 · S |
| Groups | 10.2/13.7 · 2,373 | 69.6/122.8 · 204,673 | 158.0/205.0 · S |
| Groups via dictionary | 9.8/13.6 · 1,671 | 23.6/37.3 · M | 88.5/130.2 · M |
| Counts | 10.0/13.4 · 1,566 | 24.6/36.0 · 126,646 | 123.3/202.7 · S |
| Counts via dictionary | 9.9/13.8 · 1,651 | 26.0/43.7 · 245,531 | 116.4/176.9 · S |

**Threats to validity.** One wall-clock sample includes CLI launch versus
a resident Wasm module, parsing and checking. Small differences are noisy.
The harness raises both byte budgets to 256 MiB. Dictionary alternatives
omit final field renaming. Middle-pivot partitioning can exceed the depth
limit on adversarial input. Callers must construct unique keys and set
members through the library; the vector type cannot enforce uniqueness.

**Related work.** Like association lists, these dictionaries support
structural keys without a hash function. [MIN-1](0003-vector-library.md)
also found immutable accumulator copies expensive.

**Reproduction.** Run `node scripts/gate.mjs`, `node bench/keyed.mjs`,
`./forma check examples/expenses/reasons.lisp`, `node examples/expenses/run.mjs`
and `./forma run examples/sequence.lisp`. The runner binary-searches Wasm
steps and checks the same passing and one-short limits on native.
