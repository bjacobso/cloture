# Tests written in Forma

Three ported suites caught **11 of 20 faults**, previously 10, and
lost no detections. JavaScript shrank from 104 lines to 77; including
51 new Forma lines, the total grew. I expected type-checked comparisons
to reduce duplication without losing sensitivity to the [EV-10
mutations](0012-generators.md). The gain came from exercising the test
library itself. It says little about coverage of the domain algorithms.

## Capturing an expectation's location

L5 could already highlight an argument with `syntax-error`, but doing so
ends expansion. A failed expectation has to return its location as data
and let the next test run. `syntax-kind`, `syntax-token` and
`syntax-children` cannot distinguish two identical calls on different
lines. The new active template escape `~(syntax-site)` inserts the
invocation's existing location as a string literal. It uses the same
allocation and origin handling as computed literals. No new runtime
primitive, inference rule or backend operation is required.

The host supplies the source name. Compiling the same suite under two
different paths can therefore change the path prefix. The portable L5
fixtures compare sites within a source; the Blood regression checks an
exact path, line and column across two submissions.

## Pure suites

[The smoke suite](../examples/tests/smoke.lisp) demonstrates the five
forms. `suite` concatenates groups in declaration order. `test` groups
one or more checks. `cases` maps a checked function over a vector of
rows; named fields replace positional table columns. `expect` binds its
two operands once, compares them with Forma equality and retains their
displays. It checks the `=>` separator at expansion time. `expect-error`
compares a nonempty `error` string and `next` offset returned by a parser.
It does not intercept evaluator faults. Empty suites, tests and tables
return a failed result at the enclosing invocation.

The result is a vector of `{suite, name, site, passed, expected, actual, reference}`
records. The journey adapter reuses typed comparison and failure counting
while preserving its existing report format, including raw values.

## Domain suites

`examples/tests/expenses.lisp` runs `assess` on the same 20 submissions
as the existing report. The comparison displays decision, ordered reasons
and approver together. The policy vocabulary excludes commas and pipes,
the separators in that display. An explicit outcome signature fixes the
element type of the empty approved reason vector for Effect.

`examples/tests/money-days.lisp` contains nine fixed checks and exposes
the same checks for batches from `bench/money-days.py`. Python supplies
the calendar, integer and formatting references; Forma decides each
verdict, including the parsed validity bit and payload. The optional
compiled library comparison independently checks the same references.
The large batches require the Python host; invoking the suite file alone
runs the nine fixed checks.

## Running the same files on three targets

The CLI loads each file independently. `scripts/test.mjs` exports its
checked core once for the two compilers. Blood runs each generated module
in a separate namespace in one executable. The host reads the returned
display with `read-json` as inert syntax. Effect uses the library
specializer to discover concrete functions reachable from the last
expression, then evaluates that expression in a strict TypeScript module.
Ordinary library generation still requires exports.

The runner compares ordered rows, including locations and both displays.
It applies exact name filters to verdicts after checking agreement. A
fault control changes the generated Effect addition in `sum` to subtraction.

## External references

`agrees-with` accepts an expression returning `{input, output}` as JSON
texts. It returns a pending failed check with the reference name, input
in `expected` and output in `actual`. Ordinary checks have an empty
reference name. After agreement the Node host replaces the input with
the reference answer and computes the verdict by structural equality.
The [examples](../examples/references/) use the same suite with a live
function and a recorded table. The digest detects stale rows; the module
itself must be trusted. This boundary uses JavaScript JSON numbers.

## Property search and shrinking

The draw at position `j` has index `(seed + 919*j) mod 1000`. Since
919 and 1,000 are coprime, this visits every index once. A new seed
changes the order, with the same finite coverage. Subsequent bindings
use `(37*i + 1) mod 1000` on the preceding index. These tuples are
correlated. The balanced search limits stack depth and stops at the
first failure. Searching all lower indices in ascending order establishes
minimality in the generator's ordering, even for nonmonotone predicates.

`node bench/properties.mjs` plants `x < 3` for points `(x, -x)`.
Seeds 73 and 91 fail at different first indices and both shrink to index
5, `(3, -3)`. The earlier x values are 0, 1, -1, 2 and -2. The smallest
failing absolute x is 3. The script parses the reported seed, replays
the case and checks the same witness on all three targets.

## Which JavaScript comparisons moved?

The comparison baseline is `c5823c1`. I counted physical lines with
`wc -l`, including comments and blanks. The three Wasm drivers formerly
constructed a Forma program inline and compared returned data themselves.
They now supply independent inputs to `checks` functions in
[bench/suites](../bench/suites/). The common Wasm adapter checks that
the expected number of verdicts came back and fails on any false verdict.

| Suite | JavaScript before | JavaScript after | Forma after |
| --- | ---: | ---: | ---: |
| Text search and padding | 25 | 14 | 11 |
| Binary64 spellings | 34 | 27 | 7 |
| Expense import | 45 | 18 | 33 |
| Shared Wasm adapter | 0 | 18 | 0 |
| Total | 104 | 77 | 51 |

That saves 27 JavaScript lines. Counting the Forma case files too,
the total grew by 24 lines. This comparison excludes the reusable
testing library, runners and their own tests, which already existed
in the baseline. The migration put the checks under Forma's type checker.
It did not reduce total source size.

For a narrower timing comparison, I ran the old and new scripts against
one clean Wasm build three times, alternating which ran first. Median
seconds including Node startup were 0.425 → 0.539 for search, 0.251 →
1.972 for decimal and 0.698 → 0.703 for import. Decimal now returns
9,679 full result records instead of booleans. These samples were
collected during the mutation audit and include machine contention.

The standard gate took 30.80 seconds before and 28.00 seconds after
(`time node scripts/gate.mjs`, one wall-clock sample per version).
The latter includes all three checks: decimal and import moved from
`--full`, and search was previously separate. Cache state and machine
load varied; the lower total does not establish a speedup.

**Host responsibilities.** JavaScript supplies the independent ECMAScript
binary64 spellings, scalar offsets and splits, reads the expense sample,
and runs the native CLI to get the second implementation's import result.
These parameterized suites use the Wasm session ABI. The Effect emitter
rejects `str` on vector and record operands in the search and import
checks, so their results here cover Wasm only. The separate closed suites
remain in the three-target gate.

Other harnesses exercise interfaces outside pure Forma: the lending
host independently enumerates and replays a witness through the session
API; text checks compare Wasm, CLI and a standalone executable; Unicode
regenerates tables and exercises library exports; JSON checks host
codecs; CRC and DEFLATE test resource exhaustion. Compiler diagnostics,
module linking, generated programs, mutations, revision invalidation,
service dispatch, memory measurements and browser events also require
their hosts. The original EV-10 generator columns test language
implementations, including rejected source and sequences of edits.

**Fault protocol.** `node bench/faults.mjs --suites` retrieves the old
drivers from `c5823c1` and runs each old/new pair against the same private
Wasm session build. The native expense reference stays clean. The audit
uses the 20 [EV-10 edits](0012-generators.md), with moved line numbers
updated. A failing clean control, build error, timeout, unexpected process
error or lost detection aborts the audit. A comparison failure or Forma
rejection counts as a detection. These columns measure different programs
from the original seven generator columns.

| Suite | Before | After | Fault IDs caught before | Additional IDs |
| --- | ---: | ---: | --- | --- |
| Search | 7 | 8 | 3, 7, 8, 10, 11, 12, 13 | 5 |
| Decimal | 0 | 5 | None | 3, 5, 7, 10, 13 |
| Import | 10 | 11 | 1, 3, 6, 7, 8, 10, 11, 12, 13, 14 | 5 |

All six clean controls passed. Fault 5 breaks `suite` splicing.
Fault 13 reverses the condition that validates the `=>` separator.
None of the selected mutations directly changes decimal recognition.
The five revision faults survive because these suites never edit code.

```sh
node bench/faults.mjs --suites
wc -l bench/{decimal,text-search,expense-import,wasm-suite}.mjs bench/suites/*.lisp
git show c5823c1:bench/decimal.mjs | wc -l  # repeat for text-search and expense-import
time node scripts/gate.mjs
```

```sh
node scripts/gate.mjs
node bench/independent.mjs
./forma emit-json examples/tests/smoke.lisp
node bench/test-prelude.mjs
node examples/expenses/run.mjs
./forma run examples/lending.lisp
node scripts/build-native.mjs
node bench/blood-library.mjs --parity
node bench/test-cli.mjs
node scripts/test.mjs examples/tests/*.lisp
node bench/test-targets.mjs
node bench/test-references.mjs
node scripts/test.mjs --references examples/references/live.mjs examples/references/squares.lisp
node scripts/test.mjs --references examples/references/recorded.mjs examples/references/squares.lisp
```
