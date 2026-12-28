# Can ordinary tags replace optional fields?

Keep T3 in the checker. A [three-line tagged library](../bench/optional-library.lisp)
matched six consumers with explicit inputs. It cannot synthesize a
missing field from the expected type, and a tagged absence changes
the representation of nullable data.

**Hypothesis and method.** Use the ordinary ML option construction
under the name `Maybe`, since redeclaring `Optional` is rejected. An
ordinary nullary constructor requires `(Absent)` where built-in `None`
is a value. Replace omitted fields with explicit `Absent`, bare values
with `Present`, and `nullable-or` with a strict function using `match`.
Run `node bench/optional-library.mjs` and `node bench/agreement.mjs`
after the standard gate.

**Results.** Native and Wasm agreed on omitted and bare field consumers,
null, the empty string, false and zero. Dynamic Wasm returned the same
six values on the explicit programs. A failing default still fails when
the first argument is present. But `(: {} {:n (Maybe Int)})` lacks `:n`,
and `(: {:n 42} {:n (Maybe Int)})` needs a constructor. An exposed
nullable null prints `nil` where the translation prints `(Absent)`.

| Omitted-field consumer, checked Wasm | T3 | Explicit |
| --- | ---: | ---: |
| Steps | 10 | 19 |
| Depth | 3 | 4 |
| Logical bytes | 592 | 1,086 |
| Median µs | 78 | 141 |

The [timer](../bench/action-cost.mjs) includes the library declaration
and helper call, 101 samples after ten warmups. These are consumer
costs, not an isolated comparison of tag layouts.

**Decision.** The [EV-2 experiment](0001-checked-and-dynamic.md) now
reports 145 equal values, two differences and one unchecked failure on
each host. The three exceptions are still optional field conversions.
Removing insertion would change the checked contract; keep the
exception explicit in A1 and supply constructors in code shared between
modes. No lines from `contextual.blood:12–71` can be removed by this
translation. Shipping library size is unchanged.
