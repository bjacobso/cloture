# Expense desk

## Compare rules over finite inputs

`node examples/expenses/explore.mjs` prints JSON reports for an ordered
grid, the accepted records in `sample.txt`, and an empty input. The
[exploration library](../../preludes/explore.lisp) compares two functions
in the supplied order. `grid3` enumerates the Cartesian product of three
ordered vectors. For files, sort by amount with ties in import order.
The first difference is minimal only within that order and those bounds.

Lowering the meal limit from 5,000 to 1,500 cents changed 4 of 20 grid
statuses (first: 1,501 cents) and 10 of 32 sample statuses (first: 1,700
cents). The comparison ignores changes to reasons alone. The sample
report includes all accepted input records, so treat it as sensitive.

## Review a batch

`node examples/expenses/review.mjs` exercises the shared [review
desk](review.lisp) on `sample.txt`. The supplied day defaults to
2024-10-04. Each line is an independent submission with no prior spend.
The status and category controls cycle through the available filters.
Search matches claimant or category using ASCII case folding. Select
a row to see policy reasons, enter a note and approve or reject. A
blank note leaves the detail open. Review choices override the displayed
decision while preserving the input for policy evaluation.

Approved totals cover the whole batch regardless of filters. Automatic
approvals are grouped under `auto`, manual approvals under `reviewer`.
The configured manager is the policy's proposed approver. The demo has
no authenticated reviewer identity or shared storage.

With the sample loaded, change `(define meal-limit [configured] configured)`
to `(define meal-limit [configured] 1500)` in the browser editor. Apply
the change, evaluate `:changes` and use Undo to return to the original
rule. This override applies to this desk. The [live policy experiment](../../findings/0017-live-policy.md)
compares the result with editing the shared declaration.

Ana files meals and travel. Her manager Sam reports to Lee, the director.
A reviewer needs every reason a line failed and the next person who can
approve it. Each case in `journeys.lisp` starts fresh. Run from the repo root:

```sh
./forma check examples/expenses/journeys.lisp
./forma emit-json examples/expenses/journeys.lisp
node examples/expenses/run.mjs
node examples/expenses/run.mjs --standalone
./forma run examples/expenses/reasons.lisp
```

The runner compares native and Wasm reports. `--standalone` also builds
and compares an executable. A temporary edit changes the expected outcome
for “team lunch”; the report must name only that case and exit 1.
Use `node examples/expenses/run.mjs --report examples/expenses/run.lisp`
to print the failing names for the current source.

`decide.lisp` takes the category rules, organization, one line, the
claimant's monthly totals and today's day number. Only automatic approval
adds to spending. A rejection retains all applicable receipt and limit
reasons. A missing or cyclic reporting chain returns `no-approver`.
Each journey submits one normalized line or exercises the batch boundary.

## Measure bulk import

After the standard gate, build the [native session](../../EMBEDDING.md#persistent-native-sessions--forma-sessionv1)
with `node scripts/build-native.mjs`, then run `node bench/expense-batch.mjs`.
This compares 10,000 seeded submissions on native and Wasm, including
parsing and totals. It repeats the header every 25 rows and checks
the [single-call budget boundary](../../findings/0018-expense-batch.md).
For decisions on already parsed records run `node bench/expense-targets.mjs`
as described below, then `node bench/expense-speed.mjs`.

## Submit and import over HTTP

Build the CLI and Wasm session, install the Effect dependencies as below,
then run `node examples/expenses/service.mjs`. To keep a server binary,
choose an unused output path. From the repository root:

```sh
scripts/build-app build/desk-http examples/store-host.blood.in --manifest examples/expenses/app.json
export FORMA_HTTP_TOKEN="$(openssl rand -hex 32)"
export FORMA_STORE="$PWD/build/submissions.jsonl"
build/desk-http
```

Use the printed loopback origin and `Authorization: Bearer <token>`.
Both routes accept `application/json`. `POST /expenses/import` takes a
JSON string containing the complete delimited file and returns records
and errors without writing. `POST /expenses` takes one request, for example:

```json
{"line":{"person":"ana","category":"meal","day":20000,"cents":1800,"receipt":"no"},"totals":[],"today":20000}
```

The [descriptor](api.lisp) also declares `expenses.submit` and
`expenses.import` for RPC and `submit_expense` and `import_expenses` for
MCP. The executable serves HTTP only. The host grants `Store.save`
after authentication and appends one JSON request per submission,
including rejected claims. Choose a private file in a trusted directory.
This loopback demo has no TLS, deduplication or crash recovery. Retry
after a lost reply can duplicate a write.

## Compiled libraries

After the ordinary gate, run `npm ci --prefix backends/effect --ignore-scripts`
and `node bench/expense-targets.mjs`. This builds [the engine](engine.lisp)
from one checked export and compares both complete reports, including
totals and the deliberately changed expectation, with the interpreter.

- `build/expense-host/engine.blood` exposes the `compiled.engine` namespace.
  `build/expense-host/observe` reads the JSON array of journeys on stdin.
- `backends/effect/build/expense-engine/` contains an ESM package with
  `index.js`, `index.d.ts` and a dependency on Effect. See the
  [strict TypeScript consumer](consumer.ts). Forma integers are `bigint`.

`configuration()` returns the checked organization and categories.
`evaluate(categories, org, line, totals, today)` calls `decide` with a
caller-supplied policy. `assess(input)` handles a single submission with
the configured policy. `report(cases)` returns all observations and the
number that failed.

## Batch import

`node bench/expense-import.mjs` sends [the sample](sample.txt) to
`import-batch` on native and Wasm. The header names five fields in order:
`person;category;amount;date;receipt`. Each of the 40 data lines produces
one expense or its first error. The sample yields 32 expenses and eight
errors. Receipt values are `yes`, `no` and `unknown`.

`preludes/delimited.lisp` accepts a single-character delimiter, quoted
fields, doubled quotes, CRLF and LF. Blank lines count for locations
and produce no record. Columns count Unicode scalars starting at one.
A quoted field starts at its opening quote. Fields cannot span lines:
an unfinished quote fails only that physical line. A bad header produces
an error and subsequent rows use the declared column order.
`reasons.lisp` counts journeys by expected reason. A repeated reason
within one journey counts once. Ties retain first appearance order.

`./forma run examples/expenses/summary.lisp` displays Ana's first meal.
Day zero is 1970-01-01. `days.lisp` accepts Gregorian years 0001–9999
and uses ISO weekdays (Monday = 1). `money.lisp` accepts an optional
minus, whole digits with optional three-digit comma groups, a decimal
point and two cents digits. Parsing and sums report failure with
`{:ok false :value 0}`. Whole percentages from 0 through 100 round
half cents away from zero. Run `node scripts/build-native.mjs` then
`python3 bench/money-days.py` for exhaustive 1900–2100 date checks and
seeded amounts.

## Sample policy

`policy.lisp` declares the organization and categories together.
`./forma emit-json examples/expenses/show-policy.lisp` exports both as
`forma-data/v1`. Use literal names so the outer macro can compare
category names and resolve roles during expansion. `auto` is reserved
for automatic approval. Manager IDs are resolved when deciding a claim.

`node bench/expense-policy.mjs` checks the export and four temporary
edits against native expansion traces and Wasm diagnostics. For example,
setting the meal limit to `false` points at `12:23` through
`expense-policy → category`. A duplicate category points at `13:16`,
and an unknown travel approval role at `13:43`.

All amounts are integer cents. `prior` is the claimant's spending in that
category for the month before this submission. `today` is supplied as a
day number. Reject unknown people or categories, amounts at or below
zero and purchases after today.

| Category | Line limit | Receipt required from | Monthly cap | Approval |
| --- | ---: | ---: | ---: | --- |
| meal | 5,000 | 2,000 | 10,000 | automatic |
| travel | 50,000 | 2,000 | 100,000 | director |

Equality is allowed at both limits. Report category violations in order:
line limit, receipt, monthly cap. A required receipt marked `no` fails;
`unknown` means the reviewer needs a fact. Ignore the receipt below the
threshold. For travel, walk up from the claimant's manager to the first
director. Lee cannot approve Lee's own trip. An empty approver means no
reviewer was assigned.

`lines` contains normalized submissions. The importer case instead supplies
one raw semicolon-delimited row (person, category, amount, date, receipt).
The amount `€12,50` is invalid under the desk's decimal-point convention.
An empty batch has neither raw text nor lines. These two cases exercise
the batch boundary separately from the single-line rules.
