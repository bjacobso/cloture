# What belongs in Forma's core?

A library can decide which borrowers qualify for a loan. It can even
define the declaration that describes a loan policy. But when a program
fails halfway through using a resource, the evaluator knows something
the library may never learn: control left the program before its cleanup
code could run. That distinction explains several results from Cloture,
an implementation of Forma in Blood.

## 1. How small can the core stay?

The smallest implementation we tested that preserves the observations
we measure has **21 expression variants and 33 primitives**. This is an
upper bound. The [nine replacement experiments](core-size.md) compared
more than return values: they also checked source positions, expansion
frames, request counts and behavior under limits.

For example, [grouping OpenAPI responses](0030-response-groups.md) moved
into Forma and preserved the example client's bytes. A library version
of [resource scopes](0024-resources.md) preserved release order on
ordinary paths but skipped release after a division fault. We kept
cleanup in the evaluator. The [Lean experiment](0022-core-safety.md)
covers a fragment; a safety argument for recursive closures remains open.

## 2. Does checking change meaning?

**Yes.** Consider a record whose `:n` field is optional. Checking can
insert `None` into an empty record. A match on that field can then return
a default. Dynamic evaluation sees the original empty record, and field
access fails before the match runs.

The [original comparison](0001-checked-and-dynamic.md) found the issue
among 77 checked successes. In the expanded corpus, each Blood target
reported **145 equal values, two changed values and one dynamic failure**
among 148 checked successes. Both changed values involved optional-field
conversion. Agreement between native and Wasm thus leaves a separate
question for callers: which evaluation mode did they choose?

## 3. What can change while a program runs?

For the generated edits we tried, incremental updates and clean rebuilds
agreed. [Five thousand edits](0002-generated-revisions.md) included 797
rejections. Each rejection preserved the last successful probe. Changing
a task heading [rechecked two bindings](0005-incremental-limits.md).
The generator covers a small family of functions. Imports and periodic
reclamation can still force a rebuild.

Changing the type of saved state required a different test. A
[task migration](0004-task-migration.md) added `showDone` and preserved
the query, selection and completion flags. Migration set the new field
to false while initialization set it to true, so a silent reset would
have failed. This establishes one transition between events. It says
little about transforming arbitrary models or suspended computations.

## 4. Can someone implement Forma from the specification alone?

The [first independent attempt](0009-first-contact.md) matched **171 of
192** draft observations. The implementer received the text before
seeing the tests. Fourteen misses involved three underspecified
primitives; five rejections identified the right problem at the wrong
location. The experiment exposed missing detail even where the original
implementations agreed.

The [2.0 review](forma-2.0.md) retained all 192 original expectations and
clarified the text. Native, Wasm and Python now pass 270 of 270 checked
cases, including a separate Python run with relocated sources and new
IDs. The revised text still needs a fresh reader who has never seen the
fixtures. The first-contact question remains open.

## Reproduce the comparisons

Follow the [tool setup](../README.md#reproduce-the-lending-result) and
install Node 24, Python 3, Binaryen 129 and `wasm-ld` 21. Use a full Git
clone for the historical adapter, which reads fixtures from `121f243`.

```sh
node scripts/gate.mjs
node bench/agreement.mjs
node bench/revise-fuzz.mjs --seed 1 --count 1000
node experiments/web/verify.mjs
node experiments/web/snapshots.mjs
node bench/first-contact.mjs
node bench/independent.mjs
```

The [core experiments](core-size.md) give separate reproduction steps.
[Related work](../RELATED.md) compares these choices with other languages.
