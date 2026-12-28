# What it took to build the expense desk

**RQ5: Can Forma support a real application of about 1,000 lines?** The
desk exercises 981 lines of Forma across the application and its
libraries. It supports a review from import to a saved decision in two
Blood UI hosts. The application directory accounts for 399 lines,
including examples and checks. This is evidence for a small, complete
workflow. It leaves open how a thousand lines of application-specific
logic would scale.

## Method and inventory

Count physical lines including comments and blank lines once per file.
Start with all Forma files in `examples/expenses`, follow their imports
and add the UI prelude supplied by both hosts. Exclude fixture text,
generated code, compiler, harnesses and host implementations. The
application and library totals therefore describe the Forma source a
reader encounters across the examples, including files used only for tests.

```sh
wc -l examples/expenses/*.lisp
wc -l preludes/{days,delimited,dict,expenses,explore,journeys,money,operations,org,sequence,set,test,text}.lisp experiments/ui/ui.lisp
```

| Application files | Lines |
| --- | ---: |
| Policy 13, decision 53, engine 41, import 30 | 137 |
| Review desk | 112 |
| Service 16, endpoint descriptors 10 | 26 |
| Exploration 27, throughput 24 | 51 |
| Journeys 51, reasons 10, summary 7, run 3, show-policy 2 | 73 |
| **Total** | **399** |

| Library | Lines | Role |
| --- | ---: | --- |
| text | 104 | Search, integer conversion and padding |
| delimited | 61 | Quoting, columns and row recovery |
| money | 54 | Integer cents and checked sums |
| days | 51 | Gregorian dates and epoch days |
| dict | 30 | Keyed totals |
| set | 6 | Deduplication and reporting cycles |
| sequence | 64 | Stable sorting and enumeration |
| org | 31 | People and reporting structure |
| expenses | 33 | Categories and policy validation |
| operations | 45 | HTTP, RPC and MCP descriptions |
| explore | 16 | Ordered finite comparisons |
| journeys | 12 | Named scenarios |
| test | 59 | Expectations used by journeys |
| ui | 16 | Headings, fields and toggles |
| **Total** | **582** | |

## What needed runtime support

The [project ledger](../GOAL.md#next-mission--a-real-program) records
additions as they landed. These incremental counts differ from current
file sizes.

| Gap | Resolution | Blood lines | Forma lines |
| --- | --- | ---: | ---: |
| Decompose strings | `text-chars` including standalone support | 36 | 0 |
| Search, split, parse | Text library | 0 | 105 |
| Locale-independent lowercase | Unicode library and generated tables, tested separately | 0 | 34 + 439 |
| Rank reasons | Dictionary, set and sort | 0 | 61 |
| Validate amounts and dates | Money and day libraries | 0 | 105 |
| Check policy references | Organization and policy declarations | 0 | 64 |
| Compile integer division | Lower `quot` | 7 | 0 |
| Recover from bad rows | Delimited reader | 0 | 61 |
| Import and resume on desktop | Host and session support | 49 net | 0 |
| Commit submissions | HTTP journal sink, file host and service declarations | 55 net | 26 |
| Decode digits faster | Reuse scalar codes | 0 | −1 net |

The application needed one new primitive, `text-chars`. Equality and
concatenation alone could not recover an arbitrary character from
submitted text. [The text experiment](0011-text.md) explains why trying
candidate numbers would fail on malformed input. Later, `parse-int`
reused `scalar-code` from the data mission to check ASCII digits directly.
The standalone backend also needed an implementation of the existing
`quot` operation. Money, dates, dictionaries, policy syntax, exploration
and the review interactions used ordinary library code.

Hosts supply file access, persistence, authority, networking and
rendering. In particular, the HTTP host appends the staged submission
before acknowledging it. The browser and desktop use different save
formats. The browser checks dependency digests; desktop reloads a local
project and checks the saved model. Neither restores service grants.

## What worked and what was awkward

The most useful boundary was the pure `decide` function. A reviewer can
keep the original line and a separate override, change a rule, see
the new recommendation and undo. The same input drives the journey
checks and the HTTP service. On the sample, [one function edit](0017-live-policy.md)
rechecked six definitions and changed ten decisions. Changing the
imported declaration still rebuilt all 14 modules.

The single editable field forced the queue search and the review note
onto separate views. Status and category controls cycle through values.
A vector dictionary works for the handful of categories here;
[1,000 distinct insertions](0013-keyed-collections.md) exhausted the
default step budget. The [batch profile](0018-expense-batch.md) found
that even after improving digit conversion, 68 seeded lines exceeded
the default memory allowance in one call. The 10,000-line experiment
used 400 calls and carried totals between them.

## Reproduce and interpret the results

Follow the [README walkthrough](../README.md#what-you-can-build-today)
and [verification setup](../README.md#verify-the-implementation) before running
`BLOOD=blood node scripts/gate.mjs --full`. The [desk guide](../examples/expenses/README.md)
has the individual commands. Compare the bounded checks with the
[compiled library measurements](0016-library-speed.md): the latter
time already structured inputs and omit file parsing.

These tests cover one organization, two categories and a sample file.
They do not qualify concurrent reviewers, crash recovery, authenticated
reviewer identity or actual screen-reader use. A different file order
or line length can change the largest affordable batch.
