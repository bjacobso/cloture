# Which part of a form is a declaration?

All seven L1 fixtures can be written with L2 and a [binding template](../bench/form-library.lisp).
Keep the original spelling for compatibility. Its expansion trace has
one frame; the explicit library version has two.

**Hypothesis.** The typed expression macro already checks inputs,
captures a `Symbol` and checks the result. As with a Scheme definition
macro, the remaining step is syntax construction:

```lisp
(macro (named builder name args ...)
  `(define ~name (~builder ~name ~@args)))
(macro (double name x) :types {:name Symbol :x Int} :ir Int (+ x x))
(named double Twice 21)
Twice
```

**Reproduce.** After the standard gate run `node bench/form-library.mjs`.
It changes the declaration keyword and adds `named` at calls that bind
a leading symbol. Expression-only forms require just the keyword change.
Both Blood targets matched types, values and error categories and sites,
accounting for the inserted lines and bytes. The checks include a bad
slot on an unused declaration and slots supplied out of type-map order.

| L1.builder, checked Wasm | Stock | Explicit |
| --- | ---: | ---: |
| Steps | 11 | 11 |
| Depth | 2 | 2 |
| Logical bytes | 546 | 702 |
| Median µs | 63 | 86 |

The [timing](../bench/action-cost.mjs) includes the three-line library,
101 calls after ten warmups and separate budget searches. The fixture
rewriter assumes a single declaration and call; it is not a general
source converter. `forms.blood:125–128` already implements declaration
binding around the same typed call. The L7 trace for `Twice` changes
from `double` to `named → double`, with the inner invocation in the
template. Removing those lines would lose the original observation.
No shipping source lines were removed.
