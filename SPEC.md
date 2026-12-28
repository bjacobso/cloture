# Forma v2 language specification

**Frozen edition:** `forma/2.0` (2026-12-28) · **Scope:** portable checked programs, one UTF-8 source, empty prelude, no host grants.

This is the language contract for implementers. [GOAL.md](GOAL.md) tracks delivery and [MIGRATION.md](MIGRATION.md) records implementation evidence. The examples in [conformance/cases.json](conformance/cases.json) have stable IDs prefixed by the rules below. The rules define behavior beyond those examples.

**Must** means required for this edition. **May** means an implementation choice. An implementation may interpret, compile, cache or otherwise transform the program if its observable results are preserved. Extensions must be disabled when they change the meaning of a portable case.

The [edition review](findings/forma-2.0.md) accounts for all 21 first-contact
discrepancies. The 27 checked rules stand alone. Qualify unchecked,
project, host data, authority, revision and session boundary profiles
separately. A checked pass implies no support for those profiles, native
code generation, UI rendering, networking or resource limits.

## 1. Program model

A program is a sequence of declarations and expressions. Each test starts with a fresh environment. A checked implementation must read the complete source, check every declaration and expression, and only then evaluate. On success the observation is the type and value of the last expression. No conformance program depends on printing a declaration or starts with an implicit import.

The portable subset has three layers:

| Rules | Responsibility |
| --- | --- |
| R1, B1–2, N1, D1–2 | Source, bindings, evaluation and immutable data |
| T1–11, L1–7 | Static checking, domain declarations, expansion and traces |
| E1–2 | Inert actions, requirements, typed failures and local execution |

The agreement rule below concerns successful checked sources. General unchecked evaluation, packages, persistence, resource budgets, host interfaces and tooling have separate compatibility obligations. Domain-specific resource kinds and decision rules belong to libraries.

### A1 · Agreement under erasure

For a portable program that checks and evaluates successfully, an implementation
offering unchecked evaluation must produce the same last value when it skips
checking, provided no type-directed construction is required. Compare values
using the same printing rules, with fresh environments and sufficient budgets.
This rule makes no claim about programs rejected by the checker.

T3 optional-field insertion and wrapping are type-directed. Unchecked evaluation
erases the annotation and evaluates the record as written. An omitted field
stays absent; reading it fails. A supplied bare value stays bare. An explicitly
constructed optional needs no conversion and remains subject to agreement.
The checked protocol still carries `expect` only; a fixture's optional
`unchecked` observation (`value` or `failure`) describes the separate
erasure test. Without it, the expected value is the checked value.

### Unchecked profile · `forma-unchecked/v1`

Use the [batch protocol](#6-conformance-interface) with this profile's version,
fresh environments and sufficient resources. Submit only `id` and
`source`. A success returns `{"value":"42"}` with the final printed
value and no inferred type. A failure returns, for example,
`{"phase":"run","code":"dynamic-type","at":[1,1]}` for `(+ true 1)`.
Positions follow R1. Diagnostic prose is implementation-specific.

The portable inputs are successful checked programs under A1, including
the stated T3 exceptions, and the following dynamic fragment. Use
well-formed single-file expressions with B1 functions, `let`, `if`,
signatures, ascriptions, literals, vectors, closed records, integer
arithmetic and comparisons, `not`, `=`, `first`, `count`, `nth` and
`get`. Each selected operation must have a defined result or a fault
below. Ill-formed declarations, ill-typed macro helpers, and unchecked
service or instance errors are outside this extension.

* Read and expand before execution. Register constructors and dispatch
  rules. Skip expression inference and erase signatures and ascriptions
  without converting values. In particular, `(: 42 String)` yields `42`.
* Evaluate only the selected `if` arm. An unused arm may name a missing
  value or have a different type. Evaluate ordinary arguments left to
  right before checking call arity. Report the first evaluated fault.
* Compare data by runtime kind and structure. A Boolean differs from
  an integer and quoted syntax differs from a primitive. Only Booleans
  select branches; only integers are integer operands and indices.
* Report `run/unbound` at the evaluated missing name. Report `run/arity`
  at the application for the wrong number of arguments. Report
  `run/dynamic-type` at the application or `if` for a non-function,
  wrong operand kind, non-Boolean test, non-record receiver or
  non-keyword field key. A dotted projection uses the dotted token's
  position. Missing fields use `run/missing-field`; a bad integer index
  or empty `first` uses `run/bounds`. Arithmetic retains `run/overflow`
  and `run/division-by-zero`.

Run `node conformance/run.mjs --unchecked` for native, Wasm and Python.
The runner combines [dynamic cases](conformance/unchecked.json) with
every checked success, using a fixture's `unchecked.diagnostic` for a
located failure. Supply an adapter command after `--unchecked` to test
another implementation.

### Project profile · `forma-project/v1`

Each batch case supplies `id` and `bundle`. The [source bundle](examples/shop.json)
has `format: "forma-source/v1"`, an `entry` path, an ordered `preludes`
array and `files` containing `{path,source}` pairs. Use unique, normalized
absolute virtual paths with `/` separators. Only supplied files are
visible. This profile covers checked value definitions and functions,
their lexical bindings and a final entry expression. Imported types,
macros, malformed bundles and module initialization effects are extensions.

1. Link preludes in order, then the entry, in a fresh program. Their
   top-level definitions are visible by name. Ignore unreachable files.
2. For each top-level `(import "./file" [a b])` or
   `(import "../file" :as m)`, resolve the path relative to the importing
   file's directory. Collapse `.` and `..` before lookup. Visit imports
   in source order before evaluating the importer. A completed path
   contributes its definitions only once, even in a diamond. A path
   still being linked is a cycle, including through an empty selection.
3. Each imported file owns distinct definition identities. `(export a b)`
   publishes only listed names, including names imported into that file.
   Exports can precede their definitions. A selection introduces the
   named exports directly. An alias introduces `m/a`, `m/b` and so on
   for every export. Private helpers remain visible inside their defining
   module. A local parameter or `let` binding can shadow an import.
4. After linking, check and evaluate. Return `{"value":"42"}` for a
   final value of 42. A linking failure returns `code` and `path`:
   `missing` identifies the absent normalized target; `cycle` identifies
   the active path revisited. For a token error also include R1 `at`
   within the reporting file. Use `private` for a requested selection
   absent from the exports, `unknown-export` for an export without a
   binding, `duplicate` at the second binding (the import form for an
   alias collision), and `unbound` at an unresolved reference.

`node conformance/projects.mjs --input` prints the request without
answers. `node conformance/projects.mjs` compares the native CLI, Wasm
session and isolated Python adapter. An adapter command may replace Python.

### Host data profile · `forma-data/v1`

**Direct calls.** Validate each argument against its instantiated
parameter type before entering the function. Report a mismatch with the
function and one-based argument number. A `Nullable` slot accepts null
or its declared scalar (`Int`, `Bool`, `String`), including within a
vector. Zero, false and empty text remain present. Every required key
must exist even when nullable. Direct host values have no `Some` or
`None` tag. T3 insertion applies to checked source literals only: calls
to a function requiring `{:n (Optional Int)}` reject `{}`, `{"n":null}`
and `{"n":0}`. A host can call a Forma wrapper that constructs the tags.

**Artifacts.** Emit the final checked value as UTF-8 JSON with exactly
two envelope members, `{"format":"forma-data/v1","value":...}`. Project
`nil` to null, booleans and numbers to their JSON counterparts, and
vectors to arrays in order. Sort record labels by UTF-8 bytes and drop
their initial colon for object keys. Keywords used as values retain
the colon. Symbols and quoted syntax project to text. Captured checked
types project to schemas. Reject closures, actions and tagged values.
Import restores JSON data; a string alone cannot restore a symbol,
keyword, syntax tree or type identity.

Reject malformed or trailing JSON, unmatched UTF-16 surrogate escapes,
empty or duplicate decoded keys, unknown versions and missing or extra
envelope members. Integer tokens must fit signed 64 bits. Fraction or
exponent tokens must decode to finite binary64. Compare round trips by
data, preserving integer precision, without requiring input whitespace,
escape spelling or member order. Failure emits no partial artifact.

**Schema subset.** Supply a separate envelope containing a schema to
validate an artifact. Validate the entire schema before testing data,
including absent fields and item schemas of empty arrays. Only the
following members are allowed:

| Type | Schema |
| --- | --- |
| `Int`, `Float`, `Bool`, `String`, `Unit` | `type` is `integer`, `number`, `boolean`, `string`, `null` respectively. `number` also accepts integers. |
| `Nullable T` | `type` is `[kind,"null"]` for integer, boolean or string. |
| `Vector T` | `type:"array"` and `items` set to the element schema. |
| Closed record | `type:"object"`, `properties`, `required` and `additionalProperties:false`. Require each non-optional property. Project an optional field using its inner schema. |
| String restriction | `type:"string"` with either a string `const` or a nonempty `enum` of distinct strings. |

`required` lists distinct declared keys. Emit them in sorted label order.
An optional property may be absent. If present it must satisfy its inner
schema, so only a nullable inner type permits null for a scalar property.
For example, `{:rank (Nullable Int) :label (Optional String)}` admits
`{"rank":null}` and rejects `{}` and `{"rank":1,"label":null}`.

Run `node bench/end-to-end.mjs` for CLI artifacts and, after building
both session engines, `node conformance/host-data.mjs` for direct calls
and checked IR projection.

### Authority, cancellation and replay profile

**Authorization.** Start each invocation with explicit grants, initially
empty. Specialize the checked entry on the supplied data. Require a closed
effect contract and an exact grant for every remaining operation, including
operations on untaken branches and release paths. Reject a missing grant
before invoking any provider. A registered provider alone confers no
authority. Extra grants do not add operations to the contract. Recheck
authorization on every call, including replay.

**Recording.** Validate each argument and reply against that operation's
signature. A declared error carries its validated payload; an undeclared
label or invalid payload is a host diagnostic outside `catch`. In dispatch
order append one event per validated external reply:

```json
{"operation":"Files.read","site":"files:10:25","arguments":[7],"error":"","response":41}
```

`site` is the current request's file, line and byte column. The empty
error string denotes success. Otherwise `response` is the payload.
An outcome has `value`, `error` and `events`; on an uncaught declared
failure, `value` is its payload. A rejected invocation returns no partial
journal. Completed external work is not rolled back. Preserve host data
kinds and integer precision when saving a journal.

**Replay.** Execute the program again with no live provider calls.
Consume one event per external request. Require matching operation,
arity and structurally equal arguments in order. Validate the saved
reply under the current contract. Reject an exhausted or unused suffix,
wrong operation, different argument, or ill-typed reply. The recorded
site is provenance: moving source alone permits replay and the new
journal carries the current site. Replay consumes request budget and
does not authenticate saved responses.

**Cancellation.** A pre-cancelled invocation dispatches nothing.
Cooperative hosts check cancellation during execution and around live
requests. A provider must yield or return for the call to unwind.
Cancellation bypasses typed recovery. Mask cancellation while acquiring
and releasing a resource. Failed acquisition owns nothing. After a
successful acquisition, attempt release once even when cancellation
interrupts the body. Unwind nested resources inside out before making the
session available again. Resource limits still apply during cleanup.

`node conformance/authority.mjs` exercises the async Wasm host, including
changed sites, rejected journals, cancellation and subsequent reuse.
`blood test` exercises native dispatch and `node bench/linked.mjs`
compares interpreted and compiled hosts. The Python offline session
supports cooperative `Session.cancel()` from a second thread. Live
providers remain outside the offline binding.

### Revisions and workspaces profile

**File session.** Begin with an empty session. `revise(path,source)`
submits the complete replacement file. Check and evaluate a candidate
before publishing it. A failure preserves the previous bindings and
revision number. Count every success from 1, including identical input.
`probe(path,source)` checks and executes against a private copy, returns
the printed final result, and discards all definitions even on success.
Undo by revising to earlier source.

Use one of these report shapes. `N`, `R`, `C` and `F` are decimal
revision, reused definition, rechecked definition and input form counts.
`A`, `B` and `D` are compact JSON arrays of binding names.

```text
revision N: rebuilt F forms: REASON
revision N: reused R, rechecked C (edits and dependents): A; reused: B
```

For incremental updates, `A` includes changed definitions and transitive
dependents, `B` the retained definitions, each in current source order.
Their lengths are `C` and `R`. Append `; removed: D` for deleted names
in prior order. Signature edits count as definition edits. The initial
file reports `no reusable definitions`. A full check every 30th success
reports `revision checkpoint`. Rebuild conservatively for unsupported
edits and give a reason. A rejected checkpoint is retried.

**Project session.** Replace the complete source bundle. Report
`project N: rebuilt graph (M modules): REASON` or `project N: reused graph; `
followed by `unchanged project` or `edited PATH; reused R, rechecked C: A`.
An optional `; retained prefix of F linked forms` describes the immutable
prefix excluded from those counts. Imports and declarations can force
relinking. A host may decline a successful candidate during validation;
this also preserves the prior session.

**Workspace v3.** The [counter fixture](conformance/counter.workspace.json)
is a complete example. The outer JSON object has exactly `format`
(`forma-workspace/v3`), `payload` (a JSON string, at most 4 MiB UTF-8)
and `sha256` (lowercase hex SHA-256 of the exact UTF-8 payload).
The payload object has exactly:

* `name`, the application name; `revisions`, 1–30 complete source strings
  oldest first; and `index`, the zero-based active revision.
* `modelType`, the printed checked type of `(init)`, and `model`, a
  prefix-ordered array of string tokens encoding one value.
* `dependencies`, the same digest over the host's project JSON with the
  application source replaced by `""`. Serialize with ECMAScript
  `JSON.stringify` without indentation. Preserve member and file order:
  `format,entry,preludes,files`, and `path,source` per file. The counter
  uses `/contract.lisp` as entry, `/ui.lisp` and `/counter.lisp` as
  preludes, and those two files followed by the entry in `files`. The
  [UI source](experiments/ui/ui.lisp) and [contract and bundle builder](experiments/web/live.mjs)
  fix the dependency bytes for this example.

Model tokens are `n` for null, `t` and `f` for booleans, `s` plus text,
`:` plus a nonempty keyword name, `i` plus canonical signed decimal i64,
and `d` plus ECMAScript string conversion of a finite binary64 number.
`vK` precedes K values and `rK` precedes K pairs of `:name` and value.
Counts use unsigned decimal without redundant zeros. Reject duplicate
or empty field names, trailing data, depth over 128 (root depth 0)
and encodings that change upon decoding and re-encoding in ECMAScript
property order.

Restore in a fresh candidate with matching name and dependencies.
Recheck the active source and initializer type, validate the saved
model and run `view` before replacing the old session. Restore no grants
or live handles. Moving one revision retains the current compatible
model. A new edit discards redo and evicts the oldest revision above
30. Legacy v1 and v2 task and lamp migrations are host extensions.
Run `node conformance/revisions.mjs` after building both engines.

### Session boundary profile

Use zero-based half-open UTF-8 byte ranges for outline spans. Exclude
surrounding whitespace and comments. Locations use one-based lines
and one-based byte columns. Do not normalize combining sequences.
For `[(café) 失敗]` the unbound name starts in column 10.

Session errors carry a diagnostic object:

```json
{"message":"α:a:3:10: unbound symbol 失敗","detail":"unbound symbol 失敗","code":"unbound","primary":{"path":"α:a","line":3,"column":10},"frames":[]}
```

`primary` is null without a source site. `detail` is the explanation;
`message` includes context for display. The coarse session codes are
`unbound`, `budget`, `cancelled` and `general`. Keep the checked batch's
phase and finer rule code when reporting portable observations. Each
expansion frame has `name`, `definition`, `invocation` and `arguments`
(an ordered array of sites). Frame sites use `path:line:column`; paths
may contain colons. Underlining a substituted argument uses its written
location. A session client can use `primary` without parsing prose.

Reset variable names for each type. Traverse left to right, parameters
before result, field types before the row tail. Assign each new variable
identity the next zero-based index across all kinds, printing `a` through
`z`, then `t26`, `t27`, etc. Reuse its name on subsequent occurrences.

In the [recursive callback example](examples/polymorphic-recursion.lisp),
check the signed body at arbitrary element type and instantiate its
scheme freshly at each recursive call, including the row variables.
`(has Missing e f)` requires at least one callback error row to supply
`Missing`. The service constraint applies independently to requirement
rows. Swapping callbacks preserves both obligations. Passing `Store.read`
twice fails at the recursive call. Omitting a necessary constraint
fails at `where`. An unsigned recursive assumption equating `a` with
`(Vector a)` fails the occurs check when closing the definition.
Run `node conformance/boundaries.mjs` against the Wasm session.

## 2. Source and grammar

### R1 · Reading and locations

Input is UTF-8. Space, tab, CR and LF separate tokens. `;` starts a comment ending at LF or end of input. These separators have no special meaning inside strings. LF advances the line. Locations are one-based lines and one-based **UTF-8 byte columns**, measured from the previous LF. A tab occupies one byte. A compound form starts at its opening delimiter. An unmatched opener at end of input produces `read/unclosed` at that opener.

```ebnf
program    = { datum } ;
datum      = atom | string | list | vector | record
           | "'" datum | "`" datum | "~" datum | "~@" datum ;
list       = "(" { datum } ")" ;
vector     = "[" { datum } "]" ;
record     = "{" { keyword datum } "}" ;
keyword    = ":" name ;
```

An atom is a nonempty maximal run excluding whitespace, delimiters `()[]{}`, double quote, apostrophe, backtick, tilde and semicolon. Names are case sensitive. Portable binding names exclude literals, keywords, special forms and internal prefixes `F#`, `L#`, `M#`. Strings are double quoted and support `\"`, `\\`, `\n`, `\r`, `\t`; raw CR and LF are excluded. Booleans are `true` and `false`; `nil` has type `Unit`. A bare `:` is an annotation operator in the positions described below.

`'datum` denotes `(quote datum)`. A backtick starts a quasiquotation, `~` an unquote and `~@` an unquote-splicing; L2–L6 define where they are valid. Quotation preserves syntax without resolving or evaluating the quoted names. The result has type `Syntax`. Spacing and comments are not part of the observation. For example `(quote (signature f (-> Int Int)))` preserves a three-element list whose last element is another list.

## 3. Evaluation

### B1 · Bindings and functions

```lisp
(define name expression)
(define name [parameters ...] body)
(fn [parameters ...] body)
(let [name expression ...] body)
(callee argument ...)
```

The second definition is shorthand for a definition of an `fn`. A binding has lexical scope. A closure retains its definition environment. `let` evaluates bindings sequentially; a later binding may shadow an earlier one. A right-hand side sees earlier bindings, including a shadowed name's previous value. Global definitions have unique names. Adjacent function definitions may refer to each other. An eager value definition ends a recursive group.

Fixed parameters are distinct names and require exact arity. A final `& rest` binds the remaining arguments as a homogeneous vector, including the empty vector. Evaluate the callee and then arguments from left to right, once each. The first failure stops the call.

A second global definition of the same name produces `check/duplicate-definition` at the start of the second definition. Calling a fixed-arity function with the wrong number of arguments produces `check/mismatch` at the callee.

The reserved primitive names are `+`, `-`, `*`, `quot`, `=`, `<`, `<=`, `>`, `>=`, `get`, `assoc`, `not` and `nth`. Binding one produces `check/invalid-binding` at the name. Other primitive names such as `count` can be shadowed.

### B2 · Control and checking

`(if test yes no)` requires `Bool` and compatible branch types. Evaluate only the selected branch. Both branches and all unused function bodies must still check. An unresolved identifier produces `check/unbound` at its use. A checker must not execute a program to decide which branches to check.

### N1 · Integers

Decimal `Int` values are signed 64-bit integers. Preserve exact values across the entire range. Binary `+`, `-`, `*` and `quot` operate on integers. Division truncates toward zero. Zero divisors produce `run/division-by-zero`. Results outside the range produce `run/overflow`. Report either at the call. `<`, `<=`, `>` and `>=` return booleans. Portable programs exclude `Float` and floating-point literals. Implementations may accept them as extensions. For example, Blood evaluates `(+ 1.5 2)` to `3.5`; this draft requires neither that result nor rejection.

### D1 · Records and equality

Record keys are distinct literal keywords. Evaluate field values in source order. `(get r :key)` projects a field; `r.key` on a local binding is equivalent. `(assoc r :key v)` returns a new record with that field added or replaced. Reads of a statically missing field produce `check/missing-field` at the record argument. A function requiring a field through projection accepts records with additional fields.

`=` compares same-typed data structurally. Vector order matters; record field order does not. `nil`, `false`, `0` and `""` are distinct values. Data operations preserve the original values, including nested collections. Updates may share storage internally. Earlier versions and independent updates from the same version must remain observable unchanged.

Comparing user-defined functions returns `false`, even for two references to the same closure. This rule applies recursively inside collections. Primitive functions and tagged constructors compare by name.

### D2 · Vectors

`(conj xs x)` returns a vector with `x` appended after the existing elements of `xs`. Its element type must unify with the type of `x`. The original vector remains available for further reads and independent updates.

All elements of `[e ...]` must unify with a single element type. An empty vector has a fresh element type. `nth` uses a zero-based index and produces `run/bounds` at the call for an invalid index. `count` returns an `Int`. `map` applies a function to each element in order. `filter` retains elements for which its callback returns `true`. `(reduce f seed xs)` calls `f` with accumulator then element, left to right, and returns `seed` for an empty vector.

`text-chars` has type `(-> String (Vector String))`. It returns one
single-scalar string per Unicode scalar value, in order, without
normalization. Empty input yields `[]`. For example, `é` is one scalar
while `e` followed by U+0301 is two. Supplementary characters occupy
one position each. Positions in the result are zero-based; `nth` at a
negative position or at or beyond the scalar count raises `run/bounds`.
Source diagnostic columns retain their existing units.

`text-concat : (-> (Vector String) String)` concatenates all elements
in order without separators or normalization. Each fragment may contain
zero or more scalars. The empty vector yields `""`. The metered evaluator
visits each fragment and charges for the UTF-8 bytes appended.

`scalar-code : (-> String Int)` returns the Unicode scalar value of a
single-scalar string. Empty input or multiple scalars return `-1`.
`scalar-text : (-> Int String)` returns the corresponding one-scalar
string for 0 through 0x10FFFF except 0xD800 through 0xDFFF. All other
integers return `""`. Neither operation normalizes text. In particular
U+0000 round-trips and a combining sequence can contain several scalars.

`canonical-number? : (-> String Bool)` holds exactly for strings returned
by ECMAScript Number::toString with radix 10 on finite binary64 values.
Zero is `"0"`. Use the nearest shortest decimal that rounds to the same
binary64 value (ties to even). Write ordinary decimal for magnitudes in
`[1e-6,1e21)`; otherwise use one leading digit, optional fraction and `e`
with an explicit sign and unpadded exponent. Reject whitespace, redundant
zeros, negative zero and nonfinite values. A canonical spelling fits in
25 ASCII bytes; longer inputs return false without numeric conversion.

`sha256 : (-> String String)` computes SHA-256 (FIPS 180-4) over the
UTF-8 bytes of the input without normalization, byte-order mark insertion
or a trailing terminator. The result is exactly 64 lowercase hexadecimal
characters, including leading zeroes.

`sha256-bytes : (-> (Vector Int) (Optional String))` computes the same
digest over the octets in vector order, without text encoding. Each
integer must be in 0 through 255 inclusive. An out-of-range element
returns `None`. Otherwise the result is `Some` of the 64 lowercase
hexadecimal digits, including for the empty vector. For example,
`(sha256-bytes [97 98 99])` equals `(Some (sha256 "abc"))`.

`crc32 : (-> (Vector Int) (Optional Int))` returns `Some` of the
unsigned CRC-32/ISO-HDLC checksum in vector order (reflected
polynomial 0xedb88320, initial and final XOR values 0xffffffff).
The empty vector gives zero and ASCII `123456789` gives 3421780262.
Any element outside 0 through 255 returns `None`.

`inflate-raw : (-> Int (Vector Int) (Optional (Vector Int)))` decodes
the first complete raw DEFLATE stream (RFC 1951, 32 KiB window, no
preset dictionary). The first argument bounds the number of output
octets. Both this limit and the input length must be between 0 and
1,048,576 inclusive. Each input element must be in 0 through 255,
including any octets after the stream, which otherwise have no effect.
Success returns `Some` of the output octets. Invalid bounds, invalid
octets, corrupt or truncated streams and output exceeding the limit
return `None`. Execution budgets can still interrupt the call.

## 4. Types and declarations

### T1 · Inference and function types

```ebnf
type       = "Int" | "Bool" | "String" | "Unit" | "Syntax" | name
           | "{" { keyword type } "}"
           | "(" "->" { type } type ")"
           | "(" ("Vector" | "Optional" | "Nullable") type ")"
           | "(" name type { type } ")"
           | "(" "Effect" type [ labels [ labels ] ] ")" ;
labels     = "[" { name } "]" ;
```

Use lowercase names for type parameters in scope. `(Name T ...)` applies a declared alias or tagged family to exactly its declared number of arguments. A unary constructor parameter also accepts one argument (T5). `(Tagged ...)` appears as the body of a `type` declaration (T4, T7). `Symbol` names the type of a captured identifier in `form` and `macro` declarations (L1, L2); it can also occur in ordinary type expressions, including descriptor fields.

When the record type is open, `(assoc r :k value)` requires a field `:k` in the input. The output replaces its type with the type of `value` and preserves the rest of the row. Each use of a generalized updater may supply different extra fields and a different original field type. A missing required field produces `check/missing-field` at the argument. Closed records also support adding a new key.

Infer a principal type for the ordinary polymorphic subset. Generalize variables free in a binding's type but absent from its environment. Instantiate quantified variables freshly at each use. Unsigned recursive cycles share monomorphic assumptions until the group checks. A type variable cannot unify with a type containing itself (`check/infinite-type`). Incompatible types produce `check/mismatch`.

The last type in an arrow is its result. `(-> Int)` takes no arguments; `(-> Int Int Int)` takes two. `(-> Int (-> Int Int))` takes one argument and returns a function. These three types are distinct.

### T2 · Signatures and annotations

`(signature name type)` immediately precedes the corresponding definition. `(: name type)` is the compatible declaration spelling. The definition must check against the entire declared type. Lowercase type variables in signatures are universally quantified within that signature. Recursive calls to a signed function instantiate its declared scheme. `(: expression type)` checks a literal or compound expression against an expected type and preserves its value subject to T3. `(type Name type)` introduces a transparent alias.

### T3 · Absence and null

For a record literal checked against a declared record type, an omitted `(Optional T)` field becomes `None`; a supplied `T` becomes `(Some value)`. An already optional value retains its constructor. Other fields must be present. `(Nullable T)` for `Int`, `Bool` or `String` permits `nil` or a value of `T`. Nullability does not imply omission. A nullable value cannot be used as a bare `T`. `(nullable-or value default)` evaluates both arguments and returns `default` only when `value` is `nil`.

The built-in absence value is written `None` in an expression and prints
as `(None)`. Unlike a user-declared nullary constructor, it is already
a value. Calling it as `(None)` produces `check/mismatch` at `None`.

### T4 · Tagged choices

`(type Name (Tagged (Case T ...) Other ...))` defines a family of constructors. A nullary constructor is applied as `(Other)`. In `(match subject pattern body ...)` evaluate the subject once, bind constructor payloads in the selected arm and evaluate that arm. A bare constructor pattern matches a nullary case. `_` matches any remaining case. Arms must have compatible results. Missing cases produce `check/missing-case` at the `match` keyword (T4.exhaustive). Repeated cases produce `check/duplicate-case` at the repeated pattern. Reject an unreachable wildcard and any arm after a wildcard.

### T5 · Nominal typeclass dispatch

`(typeclass (C a) (signature method (-> a T)))` declares a method selected by the argument's type. `(instance (C Name) (define method [x] body))` supplies its implementation for a nullary tagged family. All constructors of the family select the same instance. A unary parameter `(f : (-> * *))` accepts `Vector` or a tagged family with exactly one type parameter. Dispatch uses the outer constructor of the first argument typed `(f a)`. Instance methods must satisfy the declared signature for every remaining type variable. A method returning a fixed element where a universally quantified one is required produces `check/mismatch` at its definition.

### T6 · Generic instances

`(instance (C (Box a)) :where [(D a)] definitions ...)` supplies `C` for a unary tagged family or vector. The constraint vector can be omitted with `:where` when empty. Check the methods with a rigid element type, admitting only the declared class assumptions on that element. A missing assumption produces `check/missing-constraint` at the method definition. Allow one instance per class and outer family. Resolve each prerequisite on the element, descending through nested applications. A missing concrete instance during resolution produces `check/missing-instance` at the argument. Aliasing a method preserves its constraints.

### T7 · Indexed tagged types

In `(type (Value a) (Tagged (I Int :returns (Value Int)) (B Bool :returns (Value Bool))))`, `:returns` specifies a constructor's result type. It contributes no runtime argument. The result must belong to the declared family, with its declared arity.

For a signed function whose body matches a `Value a`, check each arm under its own index equation: `a = Int` in `I`, `a = Bool` in `B`. Use that equation when checking the arm against the declared result. A mismatched arm produces `check/mismatch` at the arm body. Outside the arm the original type variable remains abstract. For a concrete index, require only reachable constructors and reject a contradictory pattern with `check/impossible-case` at the pattern.

### T8 · Structural indices and existential payloads

For a known subject type, compare each constructor result with the entire subject, including nested type applications and repeated variables. Each comparison starts with fresh variables. For example, `(Vec Zero a)` cannot match `(Vec (Succ n) a)`. In a signature-directed match, the equations refine the subject, other parameters and expected result only inside the corresponding arm. `(Equal x x)` matching `(Equal a b)` implies `a = b` there.

Lowercase variables local to an explicitly indexed constructor may occur in several payloads. At construction their types must agree. When opening a pattern, each type variable whose identity cannot be recovered from the subject introduces a fresh abstract type. Within `(Pack a (-> a Int) :returns Packed)` the second argument can consume the first. A witness may be repackaged. It must not escape as an arm result, inside a returned function type or through a type variable from the surrounding environment. Report `check/existential-escape` at the arm body.

### T9 · Multi-parameter instances

`(typeclass (Pair a b) (signature pair (-> a b Int)))` associates one ordered tuple of type arguments with each instance. Every class parameter must occur directly as a method input. Select each parameter's first such position and order the resulting types by the class header. Concrete heads use scalar types or nullary tagged families. An instance for `(Pair Int Bool)` supplies no evidence for `(Pair Bool Int)` or `(Pair Int Int)`. Generalization preserves the complete constraint. Report `check/missing-instance` when the argument that completes a concrete tuple has no matching instance.

### T10 · Generic multi-parameter instances

```lisp
(instance (Pair (Box a) b) :where [(Pair a b)]
  (define pair [box y] (match box (Pack x) (pair x y))))
```

Each position can be concrete, a unary tagged family or vector applied to a variable, or a bare variable. At least one position must have a fixed outer type. A repeated variable requires equal argument types at its occurrences. For example, `(Pair (Vector a) a)` accepts a vector and one element of its element type. Incompatible occurrences produce `check/mismatch`.

Select by the ordered outer types. A bare variable matches any type. Reject a second head with `check/ambiguous-instance` at the declaration if both heads could match the same outer tuple. Element types, equality constraints and prerequisites cannot disambiguate overlapping heads. This rule applies in either declaration order.

Each `:where` predicate names a value class and supplies its declared number of arguments in order. Each argument must be a variable in the head, and each variable may appear at most as often in a single predicate as it appears in the head. Together with the fixed outer type requirement, this ensures each prerequisite is structurally smaller. Report `check/invalid-prerequisite` for wrong arity or excess occurrences, and `check/ambiguous-instance` at an unbound variable.

Check methods with a distinct rigid type for each head variable. `(Pair a b)` does not supply `(Pair b a)` when `a` and `b` are distinct. Missing evidence produces `check/missing-constraint` at the method definition. Resolve prerequisites recursively after substituting actual types. Preserve open constraints through generalization. A constraint with a variable that cannot be determined from the exposed type, such as an unconstrained empty vector's element type, produces `check/ambiguous-instance` at the enclosing declaration or expression.

### T11 · Nested instance heads

Each value position in T10 can also contain a pattern built recursively from variables, scalars, vectors and tagged families applied to their declared number of arguments. For example, `(Score (Batch (Vector a) a) b)` requires the first `Batch` parameter to be a vector of the second parameter. Variables bind across the entire ordered head. Check the method against this full pattern, with a distinct rigid type for each distinct variable. Reject unknown families and incorrect constructor arities with `check/invalid-instance-pattern` at the instance.

First select by T10's outer tuple. For example, `(C (Vector Int))` and `(C (Vector Bool))` overlap even though their elements differ. Then compare corresponding constructors and recursively match their arguments. A constructor mismatch produces `check/missing-instance`; inconsistent bindings of one variable produce `check/mismatch`. When a constructor test needs an unknown type, retain the whole constraint through generalization and retry when the type becomes known. Apply T10's ambiguity rule if it remains undetermined.

Count variable occurrences at every depth when checking prerequisites. Each prerequisite may use only variables from the head, within the T10 occurrence bound. Reject a constructed prerequisite argument with `check/invalid-prerequisite` at that argument. Every substitution therefore removes at least one fixed constructor and never increases the number of copies of any substituted type.

### L1 · Typed domain declarations

```lisp
(form (flag name enabled)
  :types {:name Symbol :enabled Bool}
  :ir Bool
  enabled)
(flag Mode true)
Mode
```

`form` defines a top-level declaration with ordered slots, one declared type per slot, a result type and a builder expression. Check the builder against the slot and result types. Check applications at their authored arguments. A leading `Symbol` slot receives an unevaluated name and binds the result under that name. The example binds `Mode` to `true`. A malformed argument must fail even when the resulting binding is unused. Implementations may lower forms to typed functions.

### L2 · Expression macros and declaration groups

`(macro (name slots ...) :types {...} :ir T body)` uses L1's slot and result checks. Its invocation is an expression. A leading `Symbol` captures a name without creating a binding. Evaluate ordinary arguments once in source order. Check the body even when the macro is unused.

A template macro ``(macro (name slots ...) `template)`` substitutes `~slot` with the caller's syntax. A final `name ...` collects zero or more remaining arguments, which `~@name` splices into a containing form; this differs from the `& rest` spelling of function parameters in B1. A template call with too few fixed arguments, or extra arguments without a rest parameter, produces `check/macro-arity` at the opening parenthesis of the call. For a generated call the primary location is the generating invocation; L7 retains the call as written. At top level `(declarations item ...)` expands one or more items in source order, including generated definitions and nested groups. A substituted argument retains its original location for diagnostics. Check all expanded items before evaluation.

For L2 templates and L5 constructed syntax, resolve literal `let` and
`fn` binders and their bound occurrences before inserting caller syntax.
An argument keeps its lexical bindings; an unbound argument stays
unbound even under an introduced binder of the same spelling. A free
expression name written in the template uses the surrounding global or
primitive binding, ignoring caller locals. If none exists it is unbound
at the invocation. This does not freeze a snapshot of global values or
privatize names of emitted top-level declarations. A macro generated in
`declarations` applies these rules at its own expansion depth (L6).

### L3 · Computed literals

In a template `~(compute expression)` evaluates the template author's pure primitive calls and `if` during expansion. Fixed macro slots referenced in the expression must contain literal data: integers, strings, keywords, booleans, `nil`, vectors or records of these values. An authored call in a slot produces `check/literal-required` at that argument. Validate all branches before evaluating the selected one. Application globals, effect operations and service calls are unavailable. A forbidden operation produces `check/forbidden-computation` at the operation's enclosing call. Insert the result as literal data at the invocation location; never parse returned strings as source.

### L4 · Expansion-time functions

`(define-for-syntax name [parameters ...] body)` defines a function only in the expansion environment. In checked programs check its body before use, allowing recursion and references to earlier expansion functions. Reject effect forms even in unselected branches with `check/forbidden-computation`. Looking up a runtime binding from a helper, or a helper from runtime code, produces `check/unbound`.

`~(compute (name slot ...))` checks literal arguments at their authored locations and evaluates the helper under expansion work and temporary storage limits, with zero service requests. Results may be L3 data or explicit syntax as defined in L5. A nonterminating recursive helper must be interrupted; the depth guard reports `check/computation-depth` at the macro invocation. Failed submissions must not expose their helper definitions.

### L5 · Structured expansion

At active template depth, `~(syntax-site)` inserts a literal `String`
containing the macro invocation's `source:line:column`. The source name
comes from the host; line and UTF-8 byte column are one-based. Generated
calls inherit the generating invocation's site. Only the zero-argument
escape is valid; extra arguments produce `check/syntax-site-arity` at
the `syntax-site` list. This escape reads no file and adds no runtime call.

In a `compute` expression, `(syntax slot)` passes the syntax of a fixed macro argument to a helper without evaluating it. An unknown slot produces `check/syntax-slot` at the `syntax` form. Ordinary slot references retain the literal-only rule. An expansion function can:

- Inspect `(syntax-kind x)` for `"list"`, `"vector"`, `"record"` or `"atom"`.
- Obtain `(syntax-children x)` in source order, including a list's operator and alternating keys and values for records. Atoms have no children.
- Read an atom with `(syntax-token x)`. A local identifier retains its spelling and a string includes its quotation marks. A compound argument produces `check/syntax-atom` at that argument.
- Reject a domain construct with `(syntax-error x "message")`, producing `check/syntax-error` at the selected node.

Returning syntax inserts the selected expression into the program for normal expansion and checking. Unselected input remains inert. Reused nodes keep the caller's positions; newly constructed nodes receive the macro invocation position. Keep introduced local bindings distinct from the caller's bindings. Strings remain literal data. The same expansion limits apply to inspection, construction and splicing.

### L6 · Nested quasiquotation

Each quasiquote increases quotation depth by one. Each unquote or unquote-splicing decreases it by one. At depth one, a helper evaluates the unquoted expression and inserts its syntax, or splices a vector of syntax into a containing form. A macro template substitutes its slot or splices its rest parameter at this depth. Deeper escapes remain in the output with their operands processed at the decreased depth. This lets a macro generate another macro in `declarations`. For example, `` `(declarations (macro (bump ~p) `(+ ~~p 2))) `` with `p` holding the identifier `n` produces a macro whose parameter and inner unquote both refer to `n`.

Report `check/unquote-outside` for a helper escape at depth zero, `check/splice-context` for a splice without a containing form, and `check/quote-arity` for a quotation operator without exactly one operand. A non-vector splice in a checked helper is a type mismatch.

### L7 · Macro expansion traces

When a case requests `trace: true`, include a `trace` array in its observation. Each frame records `name` (the source name), `definition` (the start of the macro or form declaration), `invocation` (the start of the call as written), and `arguments` (the start of each supplied operand, in order). Positions use the same one-based line and UTF-8 byte column as `at`. A generated call or declaration points into the template or helper quotation that wrote it. Forwarded syntax keeps its original position, including each element of a rest splice. A synthesized value with no source token uses the invocation site.

Success reports calls in expansion order, including repeated calls. Enter a call before expanding its result or its value slots. Process declaration groups in source order. Inert quotations, helper function calls and captured syntax do not themselves produce frames.

On failure keep the primary location and category. Report only the failing expansion's ancestry, outermost first, including the failing call even for `check/macro-arity`. For a generated definition, prepend its generating ancestry to the invocation ancestry, counting shared calls once. Exclude unrelated siblings, including earlier successful definitions for `check/duplicate-definition`. A rejected substituted expression points at the caller's offending token; a failure in newly generated code points at its invocation. An empty trace is `[]`.

## 5. Actions

### E1 · Requirements

`(Effect A [E ...] [R ...])` describes success `A`, possible typed failures and required operations. Omitted rows are empty in closed annotations. Labels have set semantics. `(service S (signature op (-> ... (Effect A [E ...]))))` introduces `S.op` whose action requires `S.op`. Constructing an action performs no service request.

`(provide {:S.op handler} action)` supplies a local pure handler whose parameters and success type match the operation. Discharge that requirement. `run-effect` executes an action only if no requirement or failure can escape; otherwise reject with `check/unresolved-effects`. A portable program has no ambient authority.

If the inferred handler type disagrees with the operation signature,
report `check/mismatch` at the provider record. Errors inside the handler
body retain their own locations.

### E2 · Sequencing and recovery

`succeed` constructs a successful action. `effect` defers its body; `await` inside it executes an action, binds the successful result and continues in evaluation order. Returning an action without `await` preserves the nesting. A typed failure skips subsequent work. `(error E T)` declares a failure carrying `T`. `(fail (E payload))` constructs it. `(catch action (E problem) recovery)` handles only `E`, binding the tagged failure. Recovery returns an action with the same success type.

`(with-resource [name acquire release] body)` acquires once, binds the resource for body and release, and runs release once after success or typed failure. Failed acquisition skips both. Release succeeds with `Unit`; a body failure takes precedence over a release failure. Nested releases run in reverse acquisition order.

## 6. Conformance interface

`node conformance/run.mjs` runs both bundled adapters. `node conformance/run.mjs COMMAND [ARGS...]` invokes any compatible executable once, with a UTF-8 JSON request on stdin. The executable must return one JSON response on stdout and exit zero for a completed batch, including rejected programs. Infrastructure failures exit nonzero. Diagnostics for humans belong on stderr.

```json
{"version":"forma/2.0","cases":[{"id":"example","source":"(+ 20 22)"}]}
```

```json
{"version":"forma/2.0","implementation":"example","results":[{"id":"example","actual":{"type":"Int","value":"42"}}]}
```

Return exactly one result for each ID, in any order. Each `actual` is either `{type,value}` or `{phase,code,at}`. Values and types are **strings** to preserve exact integers and syntax. Use the S-expression spellings in this document, single spaces between elements, quoted strings with escaped control characters, `#<function>` for a closure and `#<effect>` for an action. Show both effect rows, sorting labels within each. An error such as `{"phase":"check","code":"unbound","at":[1,11]}` names a rule's phase and category plus its line and byte column. Fixtures with several potential failures specify the first required observation. Human wording, paths, stack traces and timing are excluded.

The optional request field `trace: true` adds the L7 `trace` array to either result shape. Omit this array for ordinary cases. The [runner](conformance/run.mjs) sends no expected answers. The [Blood adapter](conformance/blood.mjs) translates local diagnostics to portable categories. A tested implementation must report its edition identifier, target and passing case count. Two builds of the same engine provide target coverage. Independent implementations must be tracked separately.

`node conformance/run.mjs python3 conformance/reference.py` runs the entire edition against the independent Python interpreter. `node bench/independent.mjs` runs it from a temporary directory with only the interpreter file, reversed inputs, new case IDs and a line offset. The harness checks the shifted locations, including expansion traces. For a partial implementation, select complete rule groups with `--rules R1,B1` before the command. Report the selected fraction and excluded rules as subset coverage. An unfiltered run remains the gate for the whole edition.

### Portable observations and diagnostic conventions

The following clarifications use the question numbers in the
[independent implementation log](findings/0009-ambiguities.md).

**Program and reader (1–9).** A successful test must supply a final
expression. Empty and declaration-only successes have no portable
observation (1). `trace` is a per-case flag, defaulting to false (2).
Read failures precede static failures, which precede execution; the edition
does not impose a total order on independent static errors (3). Locate
`read/unclosed` at the innermost unmatched opener (4). Other malformed
reader inputs have no portable category unless specified by a rule (5).
Decimal literals use ASCII digits, an optional leading minus and no leading
plus. Leading zeroes are decimal; `+01` is a name (6). The literal itself
must fit in `Int`; diagnostics for larger literals are outside this edition.
N1 overflow applies to arithmetic results (7). A keyword is its own
singleton type; print both as `:key` (8). Expand abbreviated quotation
inside printed syntax, e.g. `''x` produces `(quote x)` (9).

**Printing (10–14).** Print a record literal and its inferred fields in
source order. Equality ignores this order (10). Name free variables `a`,
`b`, … in first traversal order, reusing the same name for shared
variables. The session boundary profile extends this past 26 names
(11). Separate an open row tail with `&`, as in `{:n a & b}` (12).
Print rest functions as `(Variadic fixed ... element result)`; `element`
is the element type of the final vector parameter (13). Print primitives
and unapplied constructors by name; reserve `#<function>` for closures (14).

**Checking (15–25).** Within adjacent function definitions, generalize
dependencies before their users. Share monomorphic assumptions for
unsigned members of each mutually recursive component (15). Top-level
`(: name type)` with a bare binding name is a declaration; for ascription
use a literal or compound operand (16). Locate argument, element and
branch mismatches at the offending expression. A declared function
returning the wrong type points at its body (17). Locate `infinite-type`
at the operand that forces the cycle (18). Missing required or additional
fields in a literal checked against a closed record produce `check/mismatch`
at the literal. D1 projection of a missing field remains `missing-field`
(19–20). Match optional values with `None` and `(Some x)` (21). An
impossible indexed arm produces `impossible-case` at its pattern. Check
for an escaping existential before reporting an arm result mismatch (22).
Wrong prerequisite arity or excess variable occurrences point at the
instance declaration. A constructed argument points at that argument;
an unbound variable points at its occurrence (23). Duplicate unary heads
give `check/ambiguous-instance` at the second declaration (24). Preserve
generalizable constraints in definitions; displaying a final constrained
scheme is outside the portable profile. T10 still rejects constraints
with variables absent from the exposed type (25).

**Expansion (26–30).** A `form` without a leading `Symbol` returns the
builder result as an expression (26). Typed forms and typed macros use
`check/macro-arity` at the invocation for wrong argument count (27).
Portable `compute` includes `if`, literal slots, pure arithmetic and
comparisons, binary `str`, helper calls and `(syntax slot)` capture.
`str` concatenates raw string contents and ordinary printed forms of
other scalar values. Runtime code and helpers also have `first` on a
nonempty vector (equivalent to `nth` at zero) and `reverse` on vectors.
Helpers may use L5 inspection. A helper splice requiring a vector
reports an incompatible argument at its authored position (28).
Implementations bound expansion work, storage and nesting; the numeric
limits are implementation-defined. L4 specifies the recursive depth
diagnostic (29). Distinguish syntax written in a helper quotation,
whose token keeps its written trace position, from a computed literal
without a token, which uses the generating invocation (30).

**Actions (31–35).** `effect` takes one expression. Sequence awaited
actions using successive `let` bindings. `await` takes one action (31).
Locate `unresolved-effects` at the opening parenthesis of `run-effect`
(32). A pure provider removes only its operation requirement and preserves
the declared failure row (33). An error constructor returns the same-named
tagged type; matching the caught value exposes the payload (34).
The release guarantees cover success and typed failure. Resource cleanup
after ordinary runtime diagnostics has no portable guarantee (35).

## 7. Evolution

The checked version changes from `forma/2-draft.1` to `forma/2.0`.
Echo the requested identifier exactly. Reject unsupported versions.
Blood and Python also accept the draft identifier for old clients.
All 270 checked expectations carry forward unchanged. The new identifier
requires explicit adapter opt-in. A draft-only response fails a 2.0 run.

Preserve IDs. Add positive and boundary cases for each new rule. Publish
a new major identifier for incompatible semantics, changed observations
(including locations and traces), or incompatible wire shapes. Version
fixtures and adapters together. Use a minor edition for new compatible
rules; editorial corrections and optional fields preserving existing
requests and responses may retain the identifier. Record v1 differences
in [PORTING.md](PORTING.md). Resolve conflicts between prose and fixtures
explicitly before claiming conformance.
