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
| Dictionary | 10.3/13.3 · 1,633 | 116.9/196.7 · S | 192.5/1432.8 · S |
| Set | 9.5/12.6 · 806 | 65.1/114.6 · S | 101.7/159.5 · S |
| Sort | 27.0/13.5 · 1,580 | 57.6/93.7 · 322,255 | 152.4/197.3 · S |
| Groups | 9.7/13.0 · 2,373 | 43.0/65.8 · 204,673 | 151.3/195.5 · S |
| Groups via dictionary | 9.7/13.1 · 1,671 | 21.8/35.4 · M | 86.8/124.1 · M |
| Counts | 9.6/12.7 · 1,566 | 22.0/34.2 · 126,646 | 119.1/190.3 · S |
| Counts via dictionary | 9.8/13.0 · 1,651 | 28.9/45.5 · 245,531 | 113.3/167.6 · S |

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
`./forma check examples/expenses/reasons.lisp`, `node bench/expenses.mjs`
and `./forma run examples/sequence.lisp`. The runner binary-searches Wasm
steps and checks the same passing and one-short limits on native.
