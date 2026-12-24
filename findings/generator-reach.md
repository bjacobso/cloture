# EV-10 data: generated syntax and rule coverage

`node bench/reach.mjs` uses seed 1 independently for each suite, size
8 (3 for revision terms). Distinct means exact source text. Size counts
atoms, collections and quote prefixes before expansion; depth counts
open collections. Columns show minimum / median / 95th percentile /
maximum. Each row has 10,000 observations. The second distinct count
replaces every signed decimal literal with zero before deduplication.

| Sample | Distinct (integers zeroed) | Nodes | Depth |
| --- | ---: | --- | --- |
| fuzz | 9,546 (7,839) | 9/38/65/88 | 2/8/13/19 |
| soundness, first interleaved programs | 8,859 (7,784) | 5/37/66/88 | 2/8/13/22 |
| valid alone | 9,521 (7,865) | 9/39/65/90 | 2/8/13/20 |
| mutated alone | 9,789 (8,985) | 11/44/71/98 | 3/9/14/22 |
| boundary alone | 6,781 (5,251) | 5/22/55/74 | 2/6/12/17 |
| revision, first snapshots without probes | 7,951 (7,854) | 34/86/127/160 | 4/9/12/16 |
| revision, six snapshots plus probes per sequence | 10,000 (10,000) | 385/594/721/867 | 5/10/12/16 |
| tagged | 7,554 (5,815) | 19/70/111/132 | 3/7/12/18 |
| classes | 9,998 (7,963) | 47/85/116/138 | 3/8/13/19 |
| templates | 9,997 (7,837) | 22/53/79/102 | 3/7/11/17 |
| actions | 9,997 (7,500) | 32/57/81/103 | 5/11/16/22 |

## Which obligations can the templates exercise?

Read against [the draft](../SPEC.md) at `74a3dea`. These are limits from
source inspection, not branch counters. “Reach” includes constructing a
case even when its result is discarded. None of the suites proves single
evaluation, allocation sharing or the absence of hidden side effects.

All suites draw from the same seven integer expression forms: addition,
subtraction, sequential binding, comparison with zero in an `if`, index
one of a pair, replace then project `:n`, and a singleton reduction.
They inherit those parts of B1, B2, N1, D1 and D2. Fuzz and soundness
use the ten base roots below. Revision terms use R1 through D2 and T3;
revision declarations add signed and unsigned functions, forward calls,
eager initializers, shadowing, deletion of referenced names and rejected
result changes. They never isolate a signature edit, change files, edit
macros or cross the 30-revision checkpoint. EV-6 adds only the indicated
feature roots to the shared expressions.

| Rule | Reach | Outside the generated cases |
| --- | --- | --- |
| R1 | UTF-8 comment to LF, spaces, delimiters, escaped LF in an unused string, booleans, nil, annotation. Templates add backtick, unquote and splice. | Tab, CR, EOF comment, string value and other escapes, raw newline rejection, case collisions, forbidden names, malformed delimiters, quote and Syntax preservation. Fuzz does not observe columns; revision compares diagnostics on rejected edits. |
| B1 | Fixed calls, shorthand, lexical capture before rebinding, sequential RHS, successful arity. Revision adds globals and eager barriers. Soundness calls a nonfunction. | Rest arguments, duplicate and reserved bindings, primitive shadowing, mutual recursion, fixed arity errors, observable argument order and first failure. |
| B2 | Dead division by zero. Soundness adds nonboolean tests, incompatible arms and an unused ill-typed function. Revision can leave an unbound use. | A checker evaluating a harmless branch can escape; no unresolved name in the dead branch. |
| N1 | Small signed decimal operands, four arithmetic operators, negative divisor and `<`. Soundness adds max plus one and zero divisor, comparing categories. | Full-range fidelity, minimum divided by −1, other overflow operations, exact error sites, `<=`, `>`, `>=`, floating extensions. |
| D1 | Single literal key, get and dot, replacement and reading the old version. Soundness adds a missing key. | Duplicate keys, field order, width, insertion, nested forks, structural equality, distinct empty values, closure and primitive equality. |
| D2 | Homogeneous pairs, append, filtering and ordered subtraction including empty reductions. Soundness adds mixed types, bad callback/index and upper bound. Templates can splice an empty vector. | Independent append forks, negative index, `count`, successful `map`, empty-vector polymorphism and every `text-chars` clause. |
| T1 | Identity instantiated at Bool and Int, simple arrows and vector/record inference. Soundness adds mismatches. | Principal scheme inspection, environment escape, recursive groups, occurs check, open row updates, arbitrary type applications, arrow arity versus currying. |
| T2 | Adjacent monomorphic signature and compound annotation. Soundness adds a wrong annotation. | Alternate spelling, misplaced declarations, quantified recursion and transparent aliases. |
| T3 | Already wrapped `Some`, nil default, match. | Missing fields, implicit wrapping, bare or called None as an expression, non-null fallback, eager default failure, nullable misuse and other scalar types. |
| T4 (base and tagged) | Payload and nullary constructors, selected arm binding, compatible results. | Wildcards, repeated, missing or unreachable arms, wrong arm types. |
| T7 (tagged) | Explicit result indices, signed arm refinement and a concrete single reachable case. | Foreign result family, wrong arity, escaping equations, mismatched arm and impossible pattern. |
| T5 (classes) | Both constructors select one nominal instance. | Higher-kinded parameters, outer-family dispatch and violation of a universal result. |
| T6 (classes) | Constrained Box nesting one to four deep, rigid method, scalar base and method alias. | Vector heads, omitted empty constraint, overlap, missing prerequisite or instance. |
| T9 (classes) | Ordered reversed scalar pairs and generalized forwarding. | Repeated input positions, reordered header, absent parameter, nominal arguments and missing tuple. |
| L2 (templates) | Declaration pair in order, caller substitution and zero to four spliced arguments. | Typed expression macros, Symbol capture, unused definitions, arity and location failures, nested groups, invalid later item. |
| E1 (actions) | One service, matching local handler, closed run. | Multiple or repeated labels, escaping failures or requirements, ambient requests, handler errors and sites. |
| E2 (actions) | Declared payload, failed await skips addition, catch binds failure, recovery succeeds. | Successful sequencing, nested actions, unrelated handlers, wrong recovery type and all resource acquisition/release cases. |
