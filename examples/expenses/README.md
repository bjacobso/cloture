# Expense desk

Ada files meals and travel for a project. Bea manages Ada. Cy, the director,
manages Bea. Meals can be approved automatically. Travel goes up the reporting
chain to the director, starting with the claimant's immediate manager.

| Category | Line limit | Receipt required from | Monthly cap |
| --- | ---: | ---: | ---: |
| meals | 5,000 | 2,500 | 20,000 |
| travel | 50,000 | 10,000 | 150,000 |

All amounts are integer cents. Each journey starts independently with the
claimant's prior spend in that category for the expense month. The host
supplies today's day number (days since 1970-01-01). Equal limits pass and
receipts are required at the threshold. An approval increases spend; other
outcomes leave it unchanged.

Amounts import with an optional minus, digits with optional three-digit
comma groups, a point and two fractional digits. `parse-money`, `sum-cents`
and `percent` return `{:ok Bool :value Int}`; ignore the value on failure.
Sums reject any intermediate overflow. Rates are whole percentages from
0 to 100; half cents round away from zero. Dates use the Gregorian calendar
from `0001-01-01` through `9999-12-31`. `parse-day` and `days-between`
use the same result shape. Invalid day numbers format as empty text and
have weekday zero. Monday is 1 and Sunday is 7.

Collect all applicable reasons in order: unknown person, unknown category,
nonpositive amount, future day, closed project, line limit, monthly cap,
missing project, missing receipt. The first seven reject the claim. Missing
information alone leaves it incomplete. An empty project means the fact
was unavailable. A closed project explicitly fails the policy.

The route lists reviewers in order, with the next approver first. Only
reviewable claims have a route. The import example supplies a raw row in
person, category, date, amount, receipt, project order. Unsupported currency
notation produces an import error before policy evaluation. No rows means
no decisions.

Run from the repository root after building the CLI:

```sh
./forma check examples/expenses/journeys.lisp
./forma emit-json examples/expenses/journeys.lisp
./forma run examples/expenses/run.lisp
./forma run examples/expenses/scan.lisp
./forma run examples/expenses/reasons.lisp
./forma run examples/expenses/summary.lisp
node bench/expenses.mjs
node bench/expenses.mjs --standalone
node bench/expense-import.mjs
node bench/desk.mjs
node scripts/build-native.mjs
python3 bench/money-days.py
```

`decide` accepts category rules, an organization, a line, the claimant's
category totals for that month and today's day number. It returns every
applicable reason, the route, the next reviewer (empty when none) and the
updated totals. A missing or cyclic reporting chain leaves the claim
incomplete with `missing-reviewer`. An overflowing addition fails the cap.

The runner returns results as data. `node bench/expenses.mjs --report
examples/expenses/run.lisp` prints failed names and exits nonzero on failure.
`--standalone` adds a fresh executable build to the native/Wasm comparison.
`scan.lisp` exposes the raw row as Unicode scalar values, including the
quoted comma. The raw journey passes through the same `import-batch` as
[the sample](sample.txt), which has one header and 40 data rows.

The host supplies the entire input string. Use the exact header
`person,category,date,amount,receipt,project`. Receipt values are `yes`
or `no`. Double quotes protect commas; double an internal quote to escape it.
Empty physical lines are skipped. Each record occupies one LF or CRLF line;
multiline fields are unsupported so an open quote cannot consume later rows.
The parser keeps good records in order and reports the first error per bad
row. Locations count lines and Unicode scalars from 1, including the header
and blank lines. Bad values point to the field start. A wrong header reports
an error and leaves the declared column order in effect.
`reasons.lisp` ranks the expected reasons by number of affected journeys.
Ties retain first appearance order.

`policy.lisp` names each role, employee and immediate manager. An empty
manager ends the reporting chain. Each category declares its three cent
amounts followed by `"auto"` or the final reviewer role. Keep the organization
and category vectors inline: expansion checks literal role references and
duplicate category names before evaluation. The declarations do not check
manager cycles or whether a role is reachable from every employee.

The desk starts with the sample's explicit day 20000. Import replaces the
queue, with zero prior spend and automatic approvals applied in file order
per claimant, month and category. Search is case-sensitive. Cycle the status
or category filter, or open a claim to see its notes. Only claims in review
accept actions. Each reviewer must supply a note. Approval advances the
route; the last reviewer gets credit in the totals. Rejection stops review.
Totals cover all approved claims regardless of filters. Manual reviews do
not rerun later claims. The demo simulates reviewers and has no identity
provider or persistent accounting ledger.

## Run the desk

Run these from the repository root with Blood on PATH:

```sh
sh experiments/blood-ui/build.sh
node examples/expenses/bundle.mjs > build/desk.json
build/forma-ui --project build/desk.json --file-event import examples/expenses/sample.txt
```

Desktop imports and saves are ordered command-line operations. Append
`--save-model build/desk-model.json` to capture the model at that step,
or replace the file event with `--restore-model build/desk-model.json`.
This stores session data only. Supply the project again on restart.
There is no autosave on window close.

For the browser, build Wasm with `node scripts/build-session.mjs`, then run
`node experiments/web/serve.mjs`. Open http://127.0.0.1:48137/ and choose
**Expenses** → **Load sample** or **Import file**. Use **Save workspace**
before closing and **Resume workspace** on return. Browser snapshots include
source history and require matching dependencies. The desk uses DOM controls;
the optional 400×320 canvas remains available for tasks and the lamp.

With the sample loaded, choose **Preview policy**, change the meals limit
from `5000` to `3000` cents and click **Compare**. The preview shows changed
claim IDs and the definitions rechecked and retained. It evaluates the
original batch before manual reviews. **Undo and close** restores the policy;
the preview never replaces review notes. See [the experiment](../../findings/0012-live-policy.md).

Verify both flows with `python3 experiments/blood-ui/verify-desk.py` and,
with the server running, `node experiments/web/verify-desk.mjs` (Chrome and
`npm install --prefix build/web-tools --no-save playwright@1.58.2`).

```sh
./forma trace examples/expenses/policy.lisp
./forma emit-json examples/expenses/policy.lisp
node bench/expense-policy.mjs
```
