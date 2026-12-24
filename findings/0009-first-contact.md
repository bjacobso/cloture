# Can an implementer work from the draft alone?

`node bench/first-contact.mjs` reproduces **171/192 exact matches (89.1%)**
on first contact with `forma/2-draft.1` at `121f243`. The JavaScript
implementation missed ten expected successes and eleven expected
rejections. Five of those rejections had the right phase and code but
the wrong location. Full agreement from the original text was the
hypothesis; this run did not achieve it.

**Method.** A fresh session received a directory containing only the
draft, a Node 24 target and instructions to use invented examples.
It returned a [reader, checker and evaluator](../conformance/cleanroom.mjs)
and [35 questions and decisions](0009-ambiguities.md) before seeing the
fixture results. The harness sent just IDs, source and requested trace
flags. It checks the original adapter digest and loads the historical
fixtures from Git to keep later clarifications out of the denominator.

**What went wrong.** Fourteen misses involved `first`, `reverse` or `str`.
The draft used these primitives without giving the implementer a complete
account of them. A missing `first` can make a typeclass test fail before
instance resolution begins. Five more cases differed on positions for
signature results, prerequisites and splices. The last two were missing
required fields and escaping existential types under annotations.

The [clarifications](../SPEC.md#portable-observations-and-diagnostic-conventions)
answer each numbered question, including which inputs remain outside the
profile. Fifteen new fixtures test printing, reading, closed records,
typed forms, duplicate instances and caught payloads. They exposed
differences in Python printing and extra-field checking. The original
JavaScript adapter remains unchanged.

**Limits and related work.** One implementation cannot separate every
specification omission from an implementation mistake. The session was
isolated by directory and instructions, without a system-level sandbox.
No repeat run on a revised draft is claimed. As in the
[WebAssembly specification tests](https://github.com/WebAssembly/spec/tree/main/test/core),
executable examples complement the written rules. The first-contact
measurement asks what a reader can infer before using those examples.

```sh
# Requires Git history through 121f243 and Node 24.
node bench/first-contact.mjs
node bench/independent.mjs
node scripts/gate.mjs --full
```
