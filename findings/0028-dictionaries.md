# What does explicit evidence cost?

All six successful T5 and T6 fixtures ran on native and Wasm after
translation to ordinary records and functions. Five invalid cases
failed during checked export. Retain runtime dispatch: the experimental
translator covers one method, and constructing dictionaries on demand
increased logical allocation for nested boxes.

**Hypothesis and method.** Following Wadler and Blott's *How to make
ad-hoc polymorphism less ad hoc* (1989), turn an instance into a function
that accepts prerequisite dictionaries and returns a record containing
the method. Run `node bench/dictionaries.mjs` after the standard gate.
The [translator](../bench/dictionaries.mjs) reads checked core, follows
the dispatch position to the argument type, recursively supplies
evidence for `Box (Box Int)` and replaces the method call with a record
projection and application. It uses dispatch metadata through the
`display` alias. A second export must contain no class, instance or
dispatch sites.

**Acceptance.** The automatic translation inherits the front end's
rejections, including missing evidence and invalid implementations.
Manual dictionaries permit separate methods for vectors of integers
and booleans. Erased dispatch rejects the pair because both outer
constructors are `Vector`. A signed boolean method still rejects integer
elements. Another explicitly supplied method can change the result for
the same input, so uniqueness has to come from the elaborator.

| T6.nested, checked Wasm | Outer dispatch | Dictionaries |
| --- | ---: | ---: |
| Steps | 46 | 60 |
| Depth | 11 | 8 |
| Logical bytes | 2,815 | 4,549 |
| Median µs | 213 | 259 |

The [measurement](../bench/action-cost.mjs) includes reading each program
and checking it on each call, excluding the one-time translation. It
uses 101 timed observations after ten warmups. Evidence sharing could
change the result. No shipping lines changed: the method selection path
in `functions.blood` also supports multiple positions and higher-order
uses. The fixture translator assumes one class, a single prerequisite
on the first type parameter, and fresh generated names. It does not
implement a general source-to-source compiler.
