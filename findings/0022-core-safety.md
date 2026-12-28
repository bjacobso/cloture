# Progress, preservation and the recursive environment

Lean checks progress and preservation for a single D2 lookup on integer
values. The full CORE-1 proof remains open. Lean refutes a premise of my
first attempt: a recursively bound closure cannot have a finite derivation
that requires such a derivation for every captured closure.

Run `lean +leanprover/lean4:v4.37.1 proofs/Core.lean` with the indicated
toolchain installed. The file uses only `Std`. `CoreSafety` states the
two obligations for a machine over resolved expressions, environments
and a heap. The machine relations for the full language are parameters,
so type checking the statement supplies no evidence that they hold.

**Progress.** A closed, well-typed state is a value, a specified fault,
or can step. **Preservation.** Every step of such a state yields a state
of the same type. Assume sufficient resources. The D2 proof takes an
already evaluated list of integers and an index. A negative or excessive
index steps to `bounds`, which may inhabit the expected result type.
For example `./forma run` on `(nth [42] -1)` reports a bounds error.
This explains why omitting faults from a terminal-state rule would be
wrong. The model uses mathematical integers and performs no arithmetic
that would require a range check.

**Failed lemma.** [GROUP](../CORE.md#evaluation) extends the environment
with closures pointing into that very environment. To show this extension
well typed, try inductively requiring every captured address to be well
typed first. Even omitting all checks on code and argument types, the
remaining `CapturesTyped` premise fails. Consider:

```lisp
(define down [n] (if (= n 0) 42 (down (- n 1))))
(down 3)
```

The checker accepts this and the evaluator returns 42. One heap cell
captures itself. Induction on any proposed derivation shows the address
cannot be among its own children (`noSelfCapture`). Applying that result
to cell zero proves `groupCounterexample`. This is a counterexample to
the proof method, with no observed failure of Forma type safety.

**Next lemma.** Give the heap a simultaneous typing, or decrease an
observation index when following a capture, as in Appel and McAllester's
*An Indexed Model of Recursive Types for Foundational Proof-Carrying
Code* (2001). `loopAtEveryDepth` checks allocation along every finite
path in this example. A proof still needs closure bodies checked under
the assumed environment, compatibility of scheme instantiation, and
preservation by calls, records and the remaining primitives.
