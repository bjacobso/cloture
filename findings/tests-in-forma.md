# Tests written in Forma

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
