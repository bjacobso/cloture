# Importing and deciding 10,000 submissions

The seed-1 batch took **3.409 s native and 8.110 s in Wasm** in 400 calls
of 25 records. Under default limits a single call handled the first 67
records. The 68th exhausted logical memory. Both hosts agreed on 2,139
approvals worth 4,479,017 cents, 4,708 rejections, 1,414 reviews, 1,739
missing decisions and zero import errors.

## Question and hypothesis

How much of the cost is deciding, and how much is reading the text?
Given the [compiled decision measurements](0016-library-speed.md), I
expected parsing to dominate.

## Method

Run from the repository root with Blood on PATH:

```sh
node scripts/gate.mjs
node scripts/build-native.mjs
node bench/expense-batch.mjs
node bench/expense-batch.mjs --baseline
```

The [driver](../bench/expense-batch.mjs) uses `batch(10000,1)` and the
same [Forma pipeline](../examples/expenses/throughput.lisp) in the native
Python binding and Wasm Node session. Each generated line stands alone
with zero prior spend and day 100. Only the six report counters carry
over. The timer includes calls and data conversion, excluding startup,
generation and project loading. RSS is the process high-water mark through
the timed pass, including the host. Each chunk has a header and a fresh
default budget. Input has no quoted newlines. Splitting is specific to
this one-record-per-line format.

## Results

| Interpreter | Before, s | Before, lines/s | Before, MiB RSS | After, s | After, lines/s | After, MiB RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Native | 5.074 | 1,971 | 33.6 | 3.409 | 2,934 | 33.5 |
| Wasm | 12.190 | 820 | 301.2 | 8.110 | 1,233 | 289.3 |

Logical limits for the first 25 rows were measured by binary search,
then replayed at the exact limit and one unit short on both hosts.
The single-call boundary uses the same prefix search. The full 10,000
also failed as one request on both hosts.

| First call | Before | After | Default per call |
| --- | ---: | ---: | ---: |
| Steps | 168,301 | 122,843 | 1,000,000 |
| Logical bytes | 20,935,597 | 16,442,887 | 67,108,864 |
| Temporary bytes | 16,952,689 | 13,972,881 | 67,108,864 |
| Largest seeded prefix | 60 | 67 | |

The Wasm profile times the first 1,000 lines at successive processing
stages, then runs the parsers separately on 1,000 values. Isolated times
overlap the cumulative measurements.

| Milliseconds | Before | After |
| --- | ---: | ---: |
| Scan delimited rows | 512 | 516 |
| Scan and decode fields | 1,090 | 681 |
| Scan, decode, decide and total | 1,216 | 806 |
| Parse money alone | 516 | 88 |
| Parse dates alone | 52 | 53 |
| Parse integer digits alone | 433 | 41 |

`parse-int` searched a ten-element vector for every digit. Subtracting
48 from `scalar-code` and checking both bounds eliminated that search.
The [text tests](../examples/text.lisp) cover signs, overflow, ASCII
neighbors and non-ASCII digits. The remaining largest stage scans the
delimited rows. Its growing record accumulator incurs repeated logical
charges; changing those charges would affect budget semantics.

## Limits and related work

These are individual runs on one Mac. The prefix limit depends on order,
length and content. The prefix search assumes monotonic cost and checks
both sides of the boundary. Neither the first-call costs nor peak host RSS
measure total allocations. `--baseline` reads `2f0e162`'s `preludes/text.lisp`
from Git without changing the checkout. See also [text operations](0011-text.md) and
[vector costs](0013-keyed-collections.md).
