# Blood libraries

From the repository root with the current `forma` executable:

```sh
./forma emit-core preludes/text.lisp | node backends/blood/library.mjs > build/text.blood.in
./forma emit-core preludes/dict.lisp | node backends/blood/library.mjs bench/dict-types.json > build/dict.blood.in
node bench/blood-library.mjs
node scripts/build-native.mjs
node bench/blood-library.mjs --parity
```

The generator passes checked rows to `forma emit-blood-library` through
a private temporary file. It needs a writable system temporary directory
and removes the file when the emitter returns or times out after 30 seconds.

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
By default module initializers run on each call. Each call owns its version pool;
output records and vectors are copied out before it is dropped.

Plain calls bypass step, memory and scratch counters. The depth guard
remains. Pass `.Some(compiled.text.Limits { steps: 1000 })` as the final
argument to `parse_int_with_limits` to meter evaluation. Limits cover
initialization and evaluation, excluding conversion at the host boundary.

With Node 24, `library(doc, {}, false, {direct:["evaluate"]})` requests
typed lowering of a pure export. Its ordinary wrapper can pass closed
records through helpers as Blood structs, specialize checked references
and inline known callbacks. Literal data and simple record constructors
can be built at use sites when all initializers are provably total.
Potentially failing initialization still runs in order. Unsupported
branches, depth checks near the limit and arithmetic failures retry through
the boxed implementation for the original diagnostics. `_with_limits`
always uses that implementation. See [the measurements](../../findings/0016-library-speed.md).

Public closed signatures support `Int`, `Bool`, `String`, `Symbol`
(represented by its spelling), vectors, optional values, records and
unparameterized tagged families. Recursive payloads must cross a vector
before returning to their enclosing enum, as in `preludes/json.lisp`.
Conversion copies the tree recursively on the host stack outside the
evaluation budget. Constructors become Blood
enum variants, including variants with several payload fields.
Record names are generated and can change with the exports. For records
of JSON-compatible scalars, vectors and records, the driver option
`library(doc, {}, false, {jsonRows:true})` adds `@derive(std.Json)`.
The generator uses Blood raw identifiers for record fields, so a label
such as `:requires` is accessed as `row.r#requires` and encoded as
`"requires"`. Existing identifier normalization still applies to hyphens
and trailing question marks.
Form and type declarations are compile-time names. The current mode rejects
actions, service and instance declarations, expressions other than
lookups of already initialized definitions, exported
constants, unspecialized variables, indexed or directly recursive tagged types,
general function arguments and variadic exports. Treat core input as compiler
output from the same revision; the graph checks do not establish type
safety for untrusted documents.

The comparison harness also uses an observation mode for closed programs.
It emits a single `observe()` function returning the printed final value.
That mode can run internally handled actions and class dispatch without
exposing an action, dictionary of methods or service across the typed
library boundary.

## Choosing concrete types

For polymorphic functions, supply a JSON file mapping exported names to
type arguments in first-occurrence order across the arrow. Use `"Int"`,
`"String"` or `"Bool"` for a variable and an object for a row tail.
The [dictionary example](../../bench/dict-types.json) selects string keys
and integer values. `dict-get` takes `["String","Int",{}]` because both
fields occur in its type. `dict-has?` only projects the key, so its tail
is `{"value":"Int"}`. The host gets the same entry struct for both.
An `(-> Int Int Int)` argument accepts `IntBinary` with `Add`, `Subtract`,
`Multiply` and `Divide` (checked integer `quot`). These use the same
primitive bodies as first-class calls inside the module.

## Comparing library calls

The host tests compare both policies on all 42 lending inputs against
the Wasm interpreter and exercise the six dictionary
assertions in `bench/keyed.mjs`. The text test is generated from the
checked assertions in `examples/text.lisp` and calls the exported Blood
functions. `--parity` also builds a separate executable. The existing
`bench/money-days.py` suite sends it the same requests that the native
Forma session received and compares each result before discarding the
batch. The Python reference checks still run. The host uses integer JSON
through Python and Blood to preserve the full signed 64-bit range.
