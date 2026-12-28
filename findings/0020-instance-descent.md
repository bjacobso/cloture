# Why recursive prerequisites terminate

T10 and T11 decrease a natural number on every recursive prerequisite
edge, even when class names form a cycle. In an adversarial sweep all
150 legal calls returned 42 and all 57 invalid declarations failed.

## Argument

Measure a goal by the sum of the tree sizes of its type arguments,
counting one node for each variable, scalar and constructor occurrence.
Count a repeated subtree each time. Ignore the class name. Suppose a
head `H` matches with substitution `θ`. Write `c` for the number of fixed
nodes in `H` and `hᵢ` for its occurrences of variable `i`. For any one
prerequisite `P`, let `pᵢ` count its occurrences of that variable.

```text
size(Hθ) − size(Pθ) = c + Σᵢ (hᵢ − pᵢ) size(θi) ≥ 1
```

The fixed outer position gives `c ≥ 1`. Prerequisite arguments are
head variables only, and `pᵢ ≤ hᵢ` includes occurrences nested under
constructors. This holds after any further substitution. A suspended
goal waits for more type information; it creates no recursive edge
while waiting. Each declaration has finitely many prerequisites, so a
finite starting goal has a finite resolution tree. The sum over sibling
goals can grow. This argument bounds branch depth, not total work,
scheduler retries, or execution of user methods.

These are a restricted form of the [Paterson conditions](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/instances.html#instance-termination-rules):
no increase in variable multiplicity, strictly fewer constructors and
variables in each predicate, and no type family applications. Forma's
tagged families are ordinary constructors with no type-level reduction.
The variables-only restriction excludes even some decreasing predicates.
For example, stripping just one of two vector layers would be safe but
would require a constructed argument. Conversely, using `a` twice in
place of `Vector a,b` could grow after substituting a large tree for `a`.

## Reproduction and limits

After `node scripts/gate.mjs`, run `node bench/instance-descent.mjs`.
The generator cycles through one to five classes, stripping one to three
vector layers at each of one to ten calls. It then tries reconstructing
the input at each possible edge and duplicating a variable under twelve
different head depths. The generated sweep uses checked Wasm. Portable
fixtures `T10.mutual-descent`, `T11.mutual-rebuild`, `T11.growth` and
`T11.duplication` exercise the boundary on all three implementations.
The argument assumes finite types, fixed declarations and the matching
and occurrence checks of [T10 and T11](../SPEC.md#t10--generic-multi-parameter-instances).
