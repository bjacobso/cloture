# Forma checked core · `forma-core/v1`

`./forma emit-core [prelude.lisp ...] program.lisp` loads modules, expands
macros and checks the resulting program. It writes one JSON document to
stdout. No initializer or final expression runs. On failure it exits
nonzero with a diagnostic on stderr. The ordinary output and memory
limits apply. For a larger program try:

```sh
FORMA_OUTPUT_BYTES=16777216 ./forma emit-core examples/expenses/run.lisp > build/report.json
npm install --prefix build/core-tools --no-save --ignore-scripts ajv@8.17.1
node bench/core-export.mjs
```

The [draft-07 schema](forma-core.schema.json) checks the document shape,
required fields and closed sets of node and step tags. It rejects missing
properties and invalid tags. A structurally valid edit, such as replacing
one integer with another, can still describe a valid program. Schema
validation does not authenticate a document.

## Graph

`modules` lists dependencies before importers. Each `path` names a file;
`exports` maps public spellings to linked identities. Import aliases
resolve to their targets. `M#` and `L#` identities belong to this artifact.
`steps` gives execution order. Each `id` selects a root in `nodes`.
`groupEnd` is zero for an independent step, otherwise the inclusive
zero-based end of a recursive definition group.

| Step | Meaning |
| --- | --- |
| `Signature` | Signature for the following definition, including the compatible `:` declaration |
| `TypeDecl` | Alias, tagged family, indexed constructor or declared error; children retain the header and body |
| `Class`, `Instance` | Class parameters and method signatures, or instance head, constraints and implementations |
| `Service` | Service and operation signatures |
| `Define` | Head, linked binding name, initializer. Function shorthand has a `Lambda` initializer. |
| `Expression` | Evaluate in sequence; the final expression supplies the program result |

Node IDs are sparse nonnegative integers. Resolve `children` by ID in
order, preserving shared subtrees. Only nodes reachable from steps are
included. The step kind determines the meaning of a declaration root.
`at` is the lowered site and `authored` the original site. Locations end
in `:line:column` with one-based UTF-8 byte columns. `frames` records
expansion ancestry from outer to inner with definition, invocation and
argument sites. Form and macro invocations, templates, computed literals
and syntax transformations contribute expanded nodes and frames.

| Node tag | Payload or children |
| --- | --- |
| `Unit`, `Boolean`, `Number`, `Keyword` | Token in `text`; preserve decimal integers exactly |
| `Text` | One leading quote marker followed by the decoded string, without a closing marker |
| `Lookup` | Linked name or primitive spelling |
| `Vector`, `Record` | Elements or alternating literal keys and values. `optional` carries checked optional field elaboration. |
| `Lambda`, `Let` | Head, parameters or alternating names and initializers, body |
| `If`, `Match` | Head, test and two arms, or head, subject and pattern/body pairs |
| `Ascribe` | Head, operand and type syntax |
| `Call` | Callee followed by arguments, including lowered field projections and constructor calls |
| `Quote`, `Symbol`, `Schema`, `Reference`, `Entry` | Head followed by retained datum or descriptor operands |
| `SyntaxOp`, `Action` | Child zero identifies the operation; subsequent children hold operands and clauses |
| `Invalid` | Non-expression syntax such as an empty parameter list in a declaration. Never execute as an expression. |

`type` holds a recursive `{tag, parts}` tree when the checker recorded a
judgment. `var` includes a numeric `variable` identity. Arrow arguments
precede the result; `Variadic` includes a rest element type. `Record`
contains `Field` pairs and possibly a row tail. `Vector`, `Optional` and
`Nullable` have one child. `Effect` carries success, `Errors` and `Needs`
in that order. `Apply`, `Union`, predicates and nominal types preserve
their child order. `null` means no recorded judgment, for example a
parameter vector, a syntactic head, a pattern or a quoted datum.

## Bindings and dispatch

`binding` on a typed lookup points to a definition name, parameter,
let or pattern binder, constructor variant, or method or service type
specification. Primitive references have no declaration ID. Use the ID
for lexical identity: two expanded resource lambdas can share a spelling.
Rest parameters have vector type inside the body.

Class steps carry `methods` with zero-based dispatch argument `positions`
in class parameter order. `nested` dispatches on the first vector element.
Instance steps carry the corresponding outer type `targets` (`*` matches
any family). A direct method call or simple alias carries `dispatch` with
the method name, positions, nesting flag and compatible instance root IDs.
A concrete call selects one instance. Polymorphic bodies may have several
candidates; select by the actual argument families at invocation. For a
method passed through a higher-order parameter, retain the class descriptor
on the method value. No instance is chosen until that value is applied.

`bench/core-graph.mjs` checks child reachability, cycles, binding targets,
group bounds and dispatch references after schema validation. These
structural checks do not repeat type checking.

## Operation inventory

`Lookup` without a binding can denote `+`, `-`, `*`, `quot`, `=`, `<`,
`<=`, `>`, `>=`, `not`, `sqrt`, `get`, `assoc`, `first`, `nth`, `count`,
`reverse`, `conj`, `concat`, `map`, `filter`, `reduce`, `nullable-or`,
`str`, `text-chars`, `text-concat`, `scalar-code`, `scalar-text`, `sha256`,
`sha256-bytes`, `inflate-raw`, `crc32`, `canonical-number?`, `Some` or `None`. A field projection becomes a `get`
call with a keyword. Optional construction wraps supplied fields listed in
`optional` in `Some` and inserts `None` for missing ones.

`Action` heads `succeed`, `fail` and `run-effect` take one operand.
`provide` and `handle` take a handler record and an action. A service
request is a `Call` to the qualified operation. `effect` and `await`
expand to `F#bind` (action, continuation) and `succeed`. `catch` becomes
`F#catch` (action, handler, error name); `with-resource` becomes `F#scope`
(acquisition, body function, release function). Error declarations
expand to single-constructor tagged types.

`F#symbol`, `F#type`, `F#ref` and `F#entry` introduce `Symbol`, `Schema`,
`Reference` and `Entry` respectively. Expansion-time `SyntaxOp` heads
are `F#input`, `F#build`, `F#splice`, `F#syntax-kind`, `F#syntax-token`,
`F#syntax-children` and `F#syntax-error`. Quasiquotation, unquotation,
splicing and generated declaration groups generally disappear during
expansion. A quoted tree retains its data, including unbound names.

## Source-free checks

`node bench/core-agreement.mjs` runs successful fixtures and 10,000 EV-4
programs (seed 1, size 8). It deletes the input before passing the parsed
document to `evaluateCore`. The model uses JS recursion and targets the
portable fixture subset. It does not model resource budgets, floating
point, `handle`, or runtime schema, reference, entry or syntax operations.
The default gate samples ten generated programs; `--full` runs all 10,000.
## Origin representation

The syntax arena carries a path length, line and byte column alongside
each display label. Lowering, lexical resolution and template expansion
copy the coordinates from a source node ID. Expansion frames own the
definition, invocation and argument locations so they survive editor
compaction. `emit-core` renders these locations at the format boundary;
the existing `at`, `authored` and frame strings remain compatible.
Imported library graph labels are opaque to the emitter. Host diagnostics
that receive only a printed label still use the compatibility adapter.
