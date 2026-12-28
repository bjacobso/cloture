# What must `handle` do?

Keep scoped request dispatch. A successful operation clause supplies
one value to the existing continuation. A typed failure skips the rest
of that bind. Replacing the operation with a function returned the same
42 but ran with zero requests available; the handled version needed two.

**Mechanism.** `actions.blood:98–129` pushes a frame of clauses, charges
a request and looks up the nearest matching frame. Run the selected
clause's action under the frames outside that handler. This allows
forwarding a request with the same name. Resume the original action
under its original frames on success. A recovery clause handles the
whole failed action and itself runs outside the frame. The checker must
remove handled labels while retaining the requirements of the clauses.
The core needs bind, tagged outcomes, a dynamically scoped environment
and a request boundary. No user-level continuation object is necessary.

**Reproduce.** Run `node bench/handlers.mjs` after the gate. A sequence
requests two increments. One request of budget fails and two succeed.
Forwarding without an outer handler leaves a static requirement.
Adding a `resume` argument fails arity checking. A successful clause
reaches a deliberate division error; raising a typed error skips it.

| Checked Wasm | Pure provider | Effectful handler | Direct function |
| --- | ---: | ---: | ---: |
| Steps | 28 | 32 | 21 |
| Depth | 5 | 6 | 5 |
| Logical bytes | 1,429 | 1,630 | 975 |
| Median µs | 158 | 131 | 68 |

The [timer](../bench/action-cost.mjs) includes checking and parsing over
101 observations after ten warmups. These small samples cannot rank
provider and handler speed. None of the shared dispatch code was removed.

**Tradeoff.** [Koka](https://koka-lang.github.io/koka/doc/book.html)
also offers control clauses that can resume more than once.
[Effekt](https://effekt-lang.org/docs/concepts/effect-handlers) uses
two resumptions of a choice to combine both search branches.
[Unison](https://www.unison-lang.org/docs/fundamentals/abilities/writing-abilities/)
exposes a continuation in the request pattern and lets the handler
choose how to handle the resumed computation. Forma's operation clause
cannot park the caller or evaluate both futures. It also cannot duplicate
pending writes or releases by resuming twice. It can still issue a new
request twice; implicit resumption gives no transport delivery guarantee.
