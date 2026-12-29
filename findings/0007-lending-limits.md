# Which borrowers notice a lower book limit?

Reducing the limit from five books to four changed **3 of 42 decisions**.
Every changed account held four books and had no overdue loans. At day
zero the old rule approved another loan due on day 21; the new rule
returned `limit` with due day zero.

**Question and hypothesis.** Which accounts cross the policy boundary?
The [decision function](../preludes/lending.lisp) tests overdue status
first. For the remaining accounts only a count of four satisfies the
new limit test while failing the old one. Changing the day affects an
approved due date but cannot change eligibility.

**Method.** The [Forma program](../examples/lending-explore.lisp) keeps
the collection and 21-day term fixed. It enumerates counts 0 through 6,
days 0, 1 and 100, and both overdue flags. It compares complete decisions
and returns the first difference ordered by count, day and overdue flag,
with false first. `node bench/lending.mjs` checks the native report,
replays that witness in Wasm, and independently iterates the same product
in a different order. It asserts the exact set of changed inputs.

**Limits and related work.** This follows the finite-domain testing idea
of [SmallCheck](https://hackage.haskell.org/package/smallcheck). Minimality
depends on the listed bounds and ordering. The hosts share the same
decision code. Agreement gives no assurance that the policy is desirable
or that other collections and dates behave the same way.

**Reproduce.** Follow the [native quick start](../README.md#reproduce-the-lending-result)
for the first two commands. For the optional cross-host checks, add
Node.js 24, Python 3, Binaryen 129 and `wasm-ld` 21 to `PATH`.

```sh
blood build
./forma emit-json examples/lending-explore.lisp
node scripts/gate.mjs
node bench/lending.mjs
node bench/lending-independent.mjs
```
