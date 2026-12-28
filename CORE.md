# Forma core: bindings, control and immutable data

This describes the checked, pure fragment of [the draft](SPEC.md).
The reference semantics below assume sufficient resources. They omit
physical representation, expansion, services, typeclass resolution and
the expected-type conversions of T3. The inventory at the end covers the
larger Blood implementation, including extensions.

## Grammar

Use [R1](SPEC.md#r1--reading-and-locations) tokens and positions. In this
grammar `*` repeats the preceding group, `?` marks an option, and quoted
punctuation is literal. `x` ranges over names, `k` over literal keywords.

```text
program ::= item*
item    ::= e | (type X t) | sig? (define x e)
sig     ::= (signature x t)
e       ::= nil | true | false | int | string | k | x | (quote datum)
          | (fn "[" x* ("&" x)? "]" e) | (e e*) | (if e e e)
          | (let "[" (x e)* "]" e) | (: e t)
          | "[" e* "]" | "{" (k e)* "}"
t       ::= Unit | Bool | Int | String | Syntax | a | X
          | (Vector t) | "{" (k t)* "}" | (-> t* t)
```

Here `a` is a bound type parameter and `X` a transparent alias. A signature
and definition must name the same binding. The reader distinguishes a
declaration `(: x t)` from ascription of a literal or compound expression.
Function definition sugar expands to `define` of `fn` (B1, T2).

## Static judgments

`Γ ⊢ e : t` checks an expression under a map of schemes. Each line is
an inference rule: premises above the conclusion are written left of `⇒`.
Commas join premises; semicolons separate rules. Repeated metavariables
must unify. Apply substitutions throughout the environment before
generalizing. `V a` means vector, `A → b` takes the **tuple** A, and
`{k:a | r}` contains field k and a disjoint row r. An empty row closes
a record. Type variables, keyword singleton types and row tails used
internally need not have source spellings.

### [B1](SPEC.md#b1--bindings-and-functions), [T1](SPEC.md#t1--inference-and-function-types): scope and inference

```text
GEN    σ = ∀(free(t) − free(Γ)).t                  ⇒ Gen(Γ,t) = σ
USE    Γ(x)=∀a.t, b fresh for each a               ⇒ Γ ⊢ x : t[b/a]
ATOM   c ∈ {nil, true, false, integer, string, k}  ⇒ Γ ⊢ c : kind(c)
QUOTE  d is an R1 datum                            ⇒ Γ ⊢ (quote d) : Syntax
FN     distinct x, Γ[x:A] ⊢ body : b              ⇒ Γ ⊢ (fn [x…] body) : A → b
REST   distinct x,z, Γ[x:A,z:V a] ⊢ body : b      ⇒ Γ ⊢ (fn [x… & z] body) : (A,a*) → b
APP    Γ ⊢ f : A → b, Γ ⊢ args : A               ⇒ Γ ⊢ (f args…) : b
LET0   Γ ⊢ body : b                               ⇒ Γ ⊢ (let [] body) : b
LET    Γ ⊢ e : t, Γ[x:Gen(Γ,t)] ⊢ (let [xs…] body) : b
                                                    ⇒ Γ ⊢ (let [x e xs…] body) : b
```

`kind` maps the six cases to Unit, Bool, Bool, Int, String and the
singleton k. Parameters are monomorphic. APP requires equal tuple lengths
except that a rest tail matches zero or more arguments of its element
type. A zero-argument arrow differs from a unary arrow returning an arrow.
For USE, an unbound name fails at its occurrence. Unification decomposes
equal constructors of equal arity and aligns record labels, solving open
tails with the remaining fields. Solve `a=t` by substitution only if
`a` is absent from `t` (discard `a=a`). Cycles give `infinite-type`;
incompatible constructors or arities give `mismatch`.

### [T2](SPEC.md#t2--signatures-and-annotations), B1, T1: declarations

Write `Γ ⊢ items ↦ Γ′` for an environment transition. Start with primitive
schemes. Global names are unique; duplicate definitions fail at the second
definition. B1 forbids binding `+ - * quot = < <= > >= get assoc not nth`.
Other primitives may be shadowed. Expand aliases capture-free before
unification. `rigid(σ)` replaces quantified variables by distinct fresh
constants that cannot escape into Γ.

```text
ALIAS  t well formed in Γ                         ⇒ Γ ⊢ (type X t) ↦ Γ[X≡t]
ANN    Γ ⊢ e : t                                  ⇒ Γ ⊢ (: e t) : t
DEF    Γ ⊢ e : t, x fresh                         ⇒ Γ ⊢ (define x e) ↦ Γ[x:Gen(Γ,t)]
SIGNED σ=∀free(t).t, Γ ⊢ e : rigid(σ), x fresh    ⇒ Γ ⊢ (signature x t) (define x e) ↦ Γ[x:σ]
GROUP  Δ=Γ[xᵢ:sᵢ], Δ ⊢ fnᵢ : target(sᵢ) for all i
                                                    ⇒ Γ ⊢ group ↦ Γ[xᵢ:publish(sᵢ)]
SEQ    Γ ⊢ items ↦ Δ, Δ ⊢ more ↦ Θ                ⇒ Γ ⊢ items more ↦ Θ
EXPR   Γ ⊢ e : t                                  ⇒ Γ ⊢ e ↦ Γ
```

DEF and SIGNED apply to eager definitions. For adjacent functions,
process strongly connected components in dependency order. GROUP assigns
each unsigned member a fresh monotype shared across recursive uses;
its target is that monotype and publication generalizes its solved type
against Γ. A signed member gets its declared scheme, checks against its
rigid instance and publishes the scheme. USE thus permits polymorphic
recursive calls to signed members. An initializer ends the group.

### [B2](SPEC.md#b2--control-and-checking), [N1](SPEC.md#n1--integers), [D1](SPEC.md#d1--records-and-equality), [D2](SPEC.md#d2--vectors), T1

```text
IF     Γ ⊢ p : Bool, Γ ⊢ yes : t, Γ ⊢ no : t      ⇒ Γ ⊢ (if p yes no) : t
REC    distinct kᵢ, Γ ⊢ eᵢ : tᵢ for all i         ⇒ Γ ⊢ {kᵢ eᵢ …} : {kᵢ:tᵢ …}
GET    Γ ⊢ e : {k:a | r}                          ⇒ Γ ⊢ (get e k) : a
SET    Γ ⊢ e : {k:a | r}, Γ ⊢ v : b               ⇒ Γ ⊢ (assoc e k v) : {k:b | r}
ADD    Γ ⊢ e : R closed, k absent, Γ ⊢ v : b      ⇒ Γ ⊢ (assoc e k v) : {k:b | R}
VEC    a fresh, Γ ⊢ eᵢ : a for all i              ⇒ Γ ⊢ [eᵢ …] : V a
PRIM   p : σ in table, p unshadowed               ⇒ Γ ⊢ p : fresh instance of σ
```

GET and SET require the field even on open inputs. ADD needs a known
closed record. A missing required field fails at the record argument.
GET, SET and ADD require direct application with a literal key. VEC
leaves the fresh type unconstrained on empty input. IF checks both arms;
FN checks unused bodies. Primitive schemes below quantify free variables.

### Open records and effect rows

These are checker rules. The action rules extend the fragment above;
the pure evaluator below does not execute services. Write `∅` for a
closed empty row. A record row is a finite map `F` optionally extended
by a tail `ρ`. In `{F | ρ}`, `dom(F) ∩ dom(ρ) = ∅`. Flatten solved
tails before comparing records; repeated keys are an error. The printed
`& a` in an inferred record stands for a fresh tail. The concrete record
signatures used below are closed.

```text
Given {F | ρ} ≐ {G | σ}, unify F(k) ≐ G(k) on every common k.
Let L = F restricted to dom(F) − dom(G), R = G restricted to dom(G) − dom(F).
Both closed: require L = R = ∅.
Only ρ open: require L = ∅; solve ρ := R. Symmetrically for σ.
Both open, L = R = ∅: unify ρ ≐ σ.
Otherwise both open: require ρ ≠ σ; fresh δ disjoint from F and G;
                     solve ρ := {R | δ}, σ := {L | δ}.
```

Apply the ordinary occurs check. GET determines one field and leaves
the rest unconstrained. SET preserves exactly that rest, including
types of fields never read. For example `(fn [r] (assoc r :x r.y))`
has type `{x:a,y:b | ρ} → {x:b,y:b | ρ}`. A caller may add a `z`
field to both records with the same type. Dropping it on return fails.

An action `A(t,E,N)` has two separately kinded finite **sets**: failures
`E` and operation requirements `N`. An open set is a union of labels
and tails, each possibly masked. Under a closing substitution θ:

```text
θ([L & r₁ … & rₙ]) = L ∪ θ(r₁) ∪ … ∪ θ(rₙ)
θ((without r k …)) = θ(r) − {k,…}
θ ⊨ (has k r₁ … rₙ) iff k ∈ θ(r₁) ∪ … ∪ θ(rₙ)

succeed v, v:t                                   ⇒ A(t,∅,∅)
fail (K v), v:payload(K), fresh t                ⇒ A(t,{K},∅)
S.op(args), args match declared inputs           ⇒ A(result,declared failures,{S.op})
await a:A(t,E,N); continuation on t:A(u,F,M)     ⇒ A(u,E∪F,N∪M)
catch a:A(t,E,N), K∈E, recovery on K:A(t,F,M)   ⇒ A(t,(E−{K})∪F,N∪M)
provide k to a:A(t,E,N), k∈N, pure handler for k ⇒ A(t,E,N−{k})
run-effect a:A(t,∅,∅)                          ⇒ t
```

The sequencing rule describes a bind inside `effect`; a plain return
there wraps its value in `succeed`. A handler can reintroduce a failure.
Set subtraction distributes over every union operand. When a required
label is absent from the known part, a closed row fails. A single free
tail can split into the label and a residual row. With several possible
sources, preserve the membership obligation and mask each contributing
tail; assigning the label to just the first would exclude valid callers.
Generalization carries unresolved obligations into the scheme. A written
`(where (has K e f) …)` assumption entails a requirement on any superset
of those tails of the same kind. At specialization check membership
again. This describes the accepted forms; the implementation does not
search all solutions to arbitrary set equations.

For T1 the tested implication is: if inference gives `∀a.C ⇒ t` and
checking the same body against a ground signature `s` succeeds, some
kind-preserving θ satisfies `C` and `θ(t) = s`. Compare records modulo
key order and effects modulo set equality. [Generated instances](findings/0019-rows.md)
cover projection, update, sequencing, recovery and provision.

## Evaluation

`ρ ⊢ e ⇓ v` evaluates under a lexical value environment. `f @ A ⇓ v`
applies a value to evaluated arguments. Premises run left to right; a
sequence premise evaluates each expression exactly once in source order.
For every rule, if the next premise fails with error E after earlier
premises succeed, the conclusion fails with E and later premises do not
run (B1). Divergence has no finite successful derivation.

### B1, B2, T2 and [R1](SPEC.md#r1--reading-and-locations)

```text
LIT    c literal                                   ⇒ ρ ⊢ c ⇓ c
LOOK   ρ(x)=v                                      ⇒ ρ ⊢ x ⇓ v
QUOTE  d datum                                     ⇒ ρ ⊢ (quote d) ⇓ syntax(d)
CLOSE  parameters P                                ⇒ ρ ⊢ (fn P e) ⇓ ⟨P,e,ρ⟩
CALL   ρ ⊢ f ⇓ g, ρ ⊢ args ⇓ A, g @ A ⇓ v         ⇒ ρ ⊢ (f args…) ⇓ v
APPLY  bind(P,A)=B, ρ₀[B] ⊢ e ⇓ v                 ⇒ ⟨P,e,ρ₀⟩ @ A ⇓ v
LET0   ρ ⊢ e ⇓ v                                   ⇒ ρ ⊢ (let [] e) ⇓ v
LET    ρ ⊢ a ⇓ w, ρ[x:w] ⊢ (let [xs…] e) ⇓ v      ⇒ ρ ⊢ (let [x a xs…] e) ⇓ v
TRUE   ρ ⊢ p ⇓ true, ρ ⊢ a ⇓ v                     ⇒ ρ ⊢ (if p a b) ⇓ v
FALSE  ρ ⊢ p ⇓ false, ρ ⊢ b ⇓ v                    ⇒ ρ ⊢ (if p a b) ⇓ v
ERASE  ρ ⊢ e ⇓ v                                   ⇒ ρ ⊢ (: e t) ⇓ v
DEF    ρ ⊢ e ⇓ v                                   ⇒ ρ ⊢ (define x e) ↦ ρ[x:v]
GROUP  ρ′=ρ[xᵢ:⟨Pᵢ,eᵢ,ρ′⟩]                        ⇒ ρ ⊢ group ↦ ρ′
```

`bind` pairs fixed names with arguments and packs any rest suffix into
a vector; wrong arity fails. GROUP ties the recursive environment for
adjacent functions. Process items in order, threading ρ through DEF
and GROUP. Signatures and aliases leave ρ unchanged. Expression items
produce observations without extending ρ. Checked execution begins only
after checking the entire program. ERASE is restricted to this fragment.

### N1, D1, D2: primitive application

`I = [−2⁶³,2⁶³−1]`. All errors below locate the application. Integer
arithmetic first computes a mathematical result; quotient truncates
toward zero. A zero divisor takes precedence over the range test.

```text
INT    op ∈ {+,-,*,quot}, defined op(a,b)=z, z∈I   ⇒ op @ (a,b) ⇓ z
OVF    same operation defined, z∉I                 ⇒ op @ (a,b) ⇓ error(overflow)
ZERO   a∈I                                         ⇒ quot @ (a,0) ⇓ error(division-by-zero)
CMP    op ∈ {<,<=,>,>=}, a,b∈I                    ⇒ op @ (a,b) ⇓ truth(a op b)
EQ     structural(a,b)=q                           ⇒ = @ (a,b) ⇓ q
REC    ρ ⊢ eᵢ ⇓ vᵢ in order                        ⇒ ρ ⊢ {kᵢ eᵢ …} ⇓ {kᵢ:vᵢ …}
GET    R(k)=v                                      ⇒ get @ (R,k) ⇓ v
ASSOC  R′ agrees with R except R′(k)=v             ⇒ assoc @ (R,k,v) ⇓ R′
VEC    ρ ⊢ eᵢ ⇓ vᵢ in order                        ⇒ ρ ⊢ [eᵢ …] ⇓ [vᵢ …]
COUNT  length(X)=n                                 ⇒ count @ (X) ⇓ n
NTH    0 ≤ i < length(X)                           ⇒ nth @ (X,i) ⇓ X[i]
BOUNDS i < 0 or i ≥ length(X)                      ⇒ nth @ (X,i) ⇓ error(bounds)
CONJ   Y=X followed by v                           ⇒ conj @ (X,v) ⇓ Y
EMPTY  h ∈ {map,filter}                            ⇒ h @ (f,[]) ⇓ []
MAP    f @ (x) ⇓ y, map @ (f,X) ⇓ Y               ⇒ map @ (f,x::X) ⇓ y::Y
FILTER f @ (x) ⇓ q, filter @ (f,X) ⇓ Y            ⇒ filter @ (f,x::X) ⇓ (if q then x::Y else Y)
SEED   z value                                     ⇒ reduce @ (f,z,[]) ⇓ z
FOLD   f @ (z,x) ⇓ w, reduce @ (f,w,X) ⇓ v        ⇒ reduce @ (f,z,x::X) ⇓ v
```

`::` denotes a head and suffix. Updates preserve the input, including
nested values. Structural equality compares scalar tags and values,
vectors pointwise at equal lengths, records recursively by identical key
sets, and primitives and constructors by name. Closure comparison is
always false, including inside data. No truthiness coercion applies.

## Executable model

`node bench/fuzz.mjs --model --seed 1 --count 10000` adds the independent
[JavaScript model](bench/core-model.mjs) to the original EV-4 comparison.
It reads source directly. Its checker replaces shared type variables by
unification links, instantiates schemes at lookup, and checks signatures
with rigid variables. It groups adjacent recursive functions by mutual
reachability. Checking finishes before execution begins.

The machine state consists of a global environment, pending instructions
and a value stack. One loop iteration consumes one instruction. For CALL,
`visit` schedules a `collect` continuation below the function and argument
visits. `collect` consumes their values and schedules `apply`. Applying a
closure visits its body under the saved environment extended by the arguments.
For MAP, FILTER and FOLD, `loop` consumes one callback result before
scheduling the next application. The branch continuation schedules only
the chosen expression. No recursive call to the evaluator is needed.

The EV-4 corpus also needs two extensions. T3 uses explicit `Some`, `None`,
nullable literals and strict `nullable-or`. T4 adds closed nominal families
and exhaustive constructor arms. The model checks payloads against constructor
arrows and selects an arm by tag. It has no implicit optional insertion,
indexed types, macro expansion, effects or typeclasses.

`node bench/core-cases.mjs` checks R1, B1–2, N1, D1–2 and T1–2 fixture
results or error categories, plus a rigid signature and 10,000 recursive
calls. This is a model for well-formed core syntax. It does not validate
all malformed inputs, carry source positions, or model resource limits.
Generated results are integers; the comparison does not establish
canonical printing of all open types or nested data.

## Implementation inventory

The arena assigns each expression a `Core` tag at construction, including
rebuilt nodes after expansion. `Call` carries the callee index and a
`Direct` tag copied from the callee's `Lookup`. Reserved arithmetic and
comparison operations can run directly. The general application path
checks lexical and global bindings before using the primitive fallback.
The interpreter carries the tag with first-class primitive values;
standalone executables assign each referenced primitive a numeric slot.
Names remain available for printing, diagnostics and environment keys.
`Ascribe` records whether the target is the Float extension. `Action`
and `SyntaxOp` include the operation, including internal continuations
and splice markers. Deferred actions retain the tag until execution.
Origin links stay separate from these operands. The dispatch tests in
`core.blood` change tokens after lowering and require the original result.
Quotation and syntax inspection still read the text being inspected.

Count one core form per successful [Core](core.blood) expression variant,
including variants used only by extensions. `Invalid` is a diagnostic.
The separate top-level planner, type grammar, reader abbreviations and
individual members of grouped opcodes are listed separately. Count one
primitive per name with positive [primitive_arity](eval.blood). This
measures dispatch surface; it does not measure implementation complexity.
Run `node bench/core-inventory.mjs` to check both lists.

| Core variant | Surface or generated spelling | Role |
| --- | --- | --- |
| Unit | `nil` | R1 |
| Boolean | `true` `false` | R1 |
| Number | integer, Float extension | N1 |
| Text | string literal | R1 |
| Keyword | `:key` | D1 |
| Lookup | identifier | B1 |
| Vector | `[ … ]` | D2 |
| Record | `{ … }` | D1 |
| Lambda | `fn` including `&` | B1 |
| Let | `let` | B1 |
| If | `if` | B2 |
| Match | `match` with constructor or `_` patterns | T4, T7–8 |
| Ascribe | `F#ascribe` | T2 |
| Quote | `quote` | R1 |
| Symbol | `F#symbol` | L1 symbol capture |
| Schema | `F#type` | Type slot |
| Reference | `F#ref` | Ref slot |
| Entry | `F#entry` | EntryRef slot |
| SyntaxOp | `F#input` `F#build` `F#splice` `F#syntax-kind` `F#syntax-token` `F#syntax-children` `F#syntax-error` | L5 |
| Action | `succeed` `fail` `provide` `handle` `run-effect` `F#bind` `F#catch` `F#scope` | E1–2 and extensions |
| Call | `(callee args …)` | B1 |
| Invalid | bare `:`, empty call, malformed special forms | rejection only |

| Classification | Other spellings | Interpretation |
| --- | --- | --- |
| Core declaration | `define`, `signature`, `type`, `service`, `typeclass`, `instance` | planner items; `Tagged` introduces constructors |
| Core type syntax | `->`, `Vector`, `Optional`, `Nullable`, `Effect`, `where`, `has`, `without`, `*`, record and named type application | type, kind and constraint positions |
| Elaboration | function `define`, declaration `:`, expression `:` | `define` of `fn`, signature, ascription |
| Elaboration | `x.field`, vector and record parameter or `let` patterns | `get`, temporaries and projections with `nth` or `get` |
| Elaboration | `cond` with `:else`, `do` | nested `if`, sequential `let` or `nil` |
| Elaboration | `'`, backtick, `~`, `~@` | `quote`, `quasiquote`, `unquote`, `unquote-splicing` |
| Elaboration | `form`, typed `macro`, `:types`, `:ir`, `Symbol`, `Type`, `Ref`, `EntryRef` slots | typed helpers, captures and calls |
| Elaboration | template `macro`, `...`, `declarations`, `quasiquote`, `unquote`, `unquote-splicing` | substitute, splice (`F#splice` inside build), expand items |
| Elaboration | `define-for-syntax`, `compute`, `syntax`, `syntax-kind`, `syntax-token`, `syntax-children`, `syntax-error` | expansion environment, literal computation and SyntaxOp |
| Elaboration | `error`, `effect`, `await`, `do!`, `catch`, `with-resource` | tagged error, action construction, bind, recovery, scope |
| Elaboration | `import`, `:as`, `export` | linker scopes and resolved names |

| Primitive operation | Scheme or direct rule | Basis |
| --- | --- | --- |
| `+` `-` `*` `quot` | (Int,Int) → Int | N1 |
| `<` `<=` `>` `>=` | (Int,Int) → Bool | N1 |
| `=` | (a,a) → Bool | D1 |
| `get` `assoc` | GET, SET, ADD | D1, T1 |
| `count` | (V a) → Int | D2 |
| `nth` | (V a,Int) → a | D2 |
| `conj` | (V a,a) → V a | D2 |
| `map` | ((a) → b,V a) → V b | D2 |
| `filter` | ((a) → Bool,V a) → V a | D2 |
| `reduce` | ((a,b) → a,a,V b) → a | D2 |
| `not` | (Bool) → Bool | Boolean negation |
| `first` | (V a) → a | vector head |
| `reverse` | (V a) → V a | reverse order |
| `concat` | (V a,V a) → V a | concatenate |
| `str` | (a,b) → String | concatenate displays |
| `text-chars` | String → Vector String | Unicode scalars in input order |
| `text-concat` | Vector String → String | Join fragments in order with no separator |
| `scalar-code` | String → Int | One scalar's code, or −1 |
| `scalar-text` | Int → String | One scalar, or empty for an invalid code |
| `sha256` | String → String | Lowercase hexadecimal SHA-256 of UTF-8 bytes |
| `sha256-bytes` | Vector Int → Optional String | SHA-256 of octets in order; None for an out-of-range element |
| `inflate-raw` | Int, Vector Int → Optional (Vector Int) | Bounded first RFC 1951 stream; None on failure |
| `crc32` | Vector Int → Optional Int | Unsigned CRC-32/ISO-HDLC of octets, None on invalid input |
| `canonical-number?` | String → Bool | Finite binary64 shortest decimal in ECMAScript notation |
| `sqrt` | (Float) → Float | extension |
| `nullable-or` | (Nullable a,a) → a | T3 |
