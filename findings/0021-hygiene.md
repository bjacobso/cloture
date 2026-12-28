# Which names survive expansion?

The new scope probes agreed on Blood native and Wasm. Five of eight
initially disagreed in Python: its template walker renamed `let` bindings
but left lambda parameters and free references exposed to capture.
After correcting the reference, all 270 portable cases passed on all
three hosts.

## Hypothesis and attacks

Resolving introduced local binders before splicing should prevent
capture in either direction. Each pair in `conformance/cases.json`
tests a value and a rejection.

| Scope boundary | Value | Rejection |
| --- | --- | --- |
| Caller argument under an introduced local | `L2.local-scope` reads caller `tmp` = 41 | `L2.lambda-scope` cannot borrow an introduced parameter |
| Caller local around a free template name | `L2.global-scope` uses global `base` = 40 | `L2.no-caller-base` lacks a global |
| Shadowable primitive | `L2.primitive-scope` returns 42 despite a local `first` returning 99 | `L2.primitive-mismatch` still requires a vector |
| Generated template | `L6.generated-scope` adds one to the caller's 41 | `L6.generated-unbound` leaves `tmp` unbound |

The earlier `L5.scope` case builds a `let` in a syntax helper. Blood
resolves the template before filling slots. Python now freshens lambda
parameters and marks free template references for global lookup in
both inference and evaluation. Spliced arguments keep their own marks.

## Scope and reproduction

Run `node scripts/gate.mjs` and `node bench/independent.mjs` after the
[verification setup](../README.md#verify-the-implementation). The latter
relocates sources, reverses order and changes fixture IDs. The
[L2 rule](../SPEC.md#l2--expression-macros-and-declaration-groups) covers lexical locals and
global lookup. Unlike a full account of Scheme `syntax-rules`, these
probes establish no general result about module identity, binding
forms supplied as slots or arbitrary phases. Generated public names
still participate in top-level declaration checks.
