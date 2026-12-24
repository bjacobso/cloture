# When does checking change a value?

On both Blood targets, `node bench/agreement.mjs` found **74 equal values,
two different values and one unchecked failure** among 77 successful checked
programs. All three exceptions involve a record field declared `Optional`.

**Question and hypothesis.** Does removing checking preserve the final
value? We expected agreement except where the checker constructs data.

**Method.** Use the checked observations verified by `node scripts/gate.mjs`
as the baseline. Run each successful source through the native CLI without
`run` and through the Wasm evaluator without checking. Compare printed
values exactly. The harness prints the per-rule table and fails on any
unrecorded difference, including an unexpected improvement.

**Result.** In the original suite, `T3.optional` returns `9` after checking
and fails with `missing field :n` dynamically. Checking `(: {} {:n (Optional Int)})`
inserts `None`. Reading the field in the unchecked empty record fails
before the match can select a branch. Four new A1 fixtures isolate the cause:

| Input field | Checked | Unchecked |
| --- | --- | --- |
| Required `7` | `7` | `7` |
| Explicit `(Some 7)` | `(Some 7)` | `(Some 7)` |
| Omitted optional | `(None)` | absent |
| Bare optional `7` | `(Some 7)` | `7` |

[A1](../SPEC.md#a1--agreement-under-erasure) limits the agreement claim
to programs that do not rely on type-directed construction. Authors who
need both modes can supply explicit constructors.

**Threats to validity.** These fixtures sample successful programs. They
do not cover every nesting of optional fields or guarantee agreement on
failure locations, budgets or timing. Both targets share Blood code.
Python independently checks the baseline, not the unchecked behavior.

**Related work.** The [TypeScript handbook on erased types](https://www.typescriptlang.org/docs/handbook/2/basic-types.html#erased-types)
illustrates the assumption that deleting annotations leaves runtime behavior
intact. Forma’s optional-field conversion gives a concrete limit to that
assumption.

**Reproduce** from the repository root with the [README tools](../README.md#verify-the-implementation):

```sh
node scripts/gate.mjs
node bench/agreement.mjs
node bench/independent.mjs
```
