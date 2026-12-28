# How small can the Forma core stay?

The smallest implementation tested here that preserves the current
observations has **21 expression variants and 33 primitives**. We moved
OpenAPI response grouping into Forma. We also expressed typed declarations
and six examples of class dispatch with ordinary functions, records and
macros. Neither translation yet supports deleting the existing path.
The count is an upper bound on what we need. No experiment establishes
that every variant or primitive is necessary.

## What counts as a replacement?

The hypothesis was that most surface features could live in the library.
For each candidate we compared the result and the observations a caller
can make: types, diagnostics, expansion frames, ordering, and which
programs run under the default limits. A smaller expression grammar by
itself does not preserve those observations.

| Experiment | Decisive observation |
| --- | --- |
| [Vector operations](0003-vector-library.md) | `(= map map)` changes from true to false when a closure replaces a primitive. |
| [Sequencing](0023-sequencing.md) | Six sequences agree. The template hits expansion depth at 20 bindings. |
| [Resource scopes](0024-resources.md) | A division fault bypasses the library release. The built-in still attempts cleanup. |
| [Direct style](0025-direct.md) | Nine results agree. A rebuilt call points at the macro invocation on failure. |
| [Absence](0026-optional.md) | Explicit tags work for six consumers. An empty record alone cannot tell a library which field to insert. |
| [Typed forms](0027-forms.md) | Seven rewritten cases agree after adjusting source positions. A second expansion frame remains visible. |
| [Dictionaries](0028-dictionaries.md) | Six checked programs lose all dispatch sites. For nested boxes, depth falls from 11 to 8 while allocation rises from 2,815 to 4,549 logical bytes. |
| [Handlers](0029-handlers.md) | Two requests become zero charged requests when replaced by ordinary calls. |
| [OpenAPI](0030-response-groups.md) | Forma groups interleaved failures by status. The example client and schema keep their original bytes. |

## Where to draw the boundary

The [pure calculus](../CORE.md) needs lexical binding, application,
conditionals and immutable data. The checked implementation also carries
types and source origins through expansion. Keep type-directed insertion
and the evidence checks there until a translation can preserve that
information. For actions, keep bind, failure, scoped dispatch and cleanup
with cancellation masking. A successful handler returns to its caller
once. The experiments found no need to expose a continuation to the clause.

Two distinctions matter for the next reduction. First, [dictionary
passing](0028-dictionaries.md) in the style of Wadler and Blott can
remove runtime selection while leaving instance resolution in the checker.
Test multiple methods and shared evidence before changing the runtime.
Second, the sequencing and direct-style failures involve expansion order,
depth and locations. They leave open whether a different expander could
support the same surface language. The cleanup counterexample requires
a way to observe interruption even when a continuation never runs.

## Reproduce and interpret the counts

Run `node scripts/gate.mjs --full` for the comparisons, or use the
individual commands in the notes after a standard build.
`node bench/core-inventory.mjs` checks the inventory against Blood;
`wc -l *.blood` and `wc -l preludes/*.lisp` give 14,707 and 1,607 lines
at `e95ff54`. MIN-9 added 13 library lines and removed four net host
lines. The [earlier inventory](../GOAL.md#min--minimality-experiments)
started at 24 primitives. Data and compiler work added nine before
MIN-2. A variant can represent several operations, and root Blood files
include tooling and tests. Neither count measures semantic complexity.

The fixtures are finite. Resource tests did not inject cancellation,
and the [Lean result](0022-core-safety.md) covers integer vector lookup.
General safety and a lower bound on the core remain open.
