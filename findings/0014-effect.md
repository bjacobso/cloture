# 0014 · Which checked programs can run as Effect 4?

The [generator](../backends/effect/generate.ts) matched the interpreter on
45 golden programs with `effect@4.2.2`. Both an explicit failure and a
failed release retained their typed error payload. This establishes a
closed subset. Typeclass dispatch and open effect rows remain outside it.

**Question and hypothesis.** Can a consumer lower checked operations into
ordinary typed functions and Effect programs without parsing source or
inferring types? The hypothesis was that solved types and lexical IDs
would be sufficient for closed records, concrete services and tagged data.

**Method.** Each fixture goes through `emit-core`. The runner compares
generated TypeScript with a checked-in file, runs `tsc --strict` with
TypeScript 5.9.3, scans the syntax tree and inferred expression types,
then imports the matching file and compares its value to `forma run`.
Six negative controls exercise explicit `any`, `unknown`, a const
assertion, a non-null assertion, an inferred `any` and a suppression.
Three backend rejections check source locations. The four E1/E2
checker rejections must agree with `run` and produce no core document.

**Results.** The [goldens](../backends/effect/golden) include ordinary
functions, signed 64-bit `bigint` operations, `Schema.Struct` and its
exported type, tagged unions, `Option` fields, `Schema.TaggedError`,
`Context.Service`, `Effect.gen`, `provideService` and `catchTag`.
Resource cleanup uses `uninterruptibleMask` and two exits. If the body
and release both fail, the body wins. The nested release fixture checks
which error survives. An inert action prints `#<effect>` in Forma;
two additional host checks flip failed effects and inspect the actual
tag and payload.

**Limits.** The sample is selected for coverage. It does not measure
coverage of all successful fixtures. There is no general encoding here
for first-class typeclass methods, open records, parameterized tagged
families, arbitrary syntax, partial service provision or row-polymorphic
effects. A Forma requirement names one operation; a generated service
groups operations. The backend rejects incomplete literal providers.
The tests do not measure asynchronous interruption or reproduce Forma
budgets. The scanner covers generated files; library declarations are
skipped by `tsc`. Use trusted core from the same checkout.

**Related work.** The original [generator at 2bcc5dbe](https://github.com/bjacobso/forma/blob/2bcc5dbedfaa103e0e296d66a0f8fab737bf0da2/packages/core/src/mechanics/effect-typescript.ts)
informed the service, error and schema shapes. Its [conformance suite](https://github.com/bjacobso/forma/tree/2bcc5dbedfaa103e0e296d66a0f8fab737bf0da2/conformance/effect-typescript)
combines goldens, compiler checks and executable harnesses. This generator
requires exported judgments, and its scan rejects even `as const`.

**Reproduce** from the repository root with a current CLI and Node 24:

```sh
npm ci --prefix backends/effect --ignore-scripts
node backends/effect/verify.mjs
./forma emit-core examples/direct-effects.lisp | node backends/effect/generate.ts
```
