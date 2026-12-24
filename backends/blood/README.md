# Blood libraries

From the repository root with the current `forma` executable:

```sh
./forma emit-core preludes/text.lisp | node backends/blood/library.mjs > build/text.blood.in
node bench/blood-library.mjs
```

Put the generated source in a Blood package named `compiled` with a
`.blood` suffix. Each input's basename becomes a namespace under `compiled`.
For example, `compiled.text.parse_int("42")?` returns `Option<i64>`.
Hyphens become underscores and a trailing question mark becomes `_p`.
Choose distinct module basenames. See the [host tests](../../bench/blood-library.blood.in).

The driver reads a trusted `forma-core/v1` export, checks graph references,
orders children before parents and sends a dense projection to the internal
`emit-blood-library` command. Blood emits direct calls and the standalone
collection runtime. The driver uses the full exported types for host
wrappers. No Forma parser, inference or interpreter runs in the library.
Module initializers run on each call. Each call owns its version pool;
output records and vectors are copied out before it is dropped.

Plain calls bypass step, memory and scratch counters. The depth guard
remains. Pass `.Some(compiled.text.Limits { steps: 1000 })` as the final
argument to `parse_int_with_limits` to meter evaluation. Limits cover
initialization and evaluation, excluding conversion at the host boundary.

Public closed signatures support `Int`, `Bool`, `String`, `Symbol`
(represented by its spelling), vectors, optional values and records.
Record names are generated and can change with the exports. Form and
type declarations are compile-time names. The current mode rejects
actions, service and instance declarations, final expressions, exported
constants, open records, type variables, function arguments, custom
tagged boundaries and variadic exports. Treat core input as compiler
output from the same revision; the graph checks do not establish type
safety for untrusted documents.
