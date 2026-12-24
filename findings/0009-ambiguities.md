# Clean-room implementation notes

Source: `SPEC.md`, `forma/2-draft.1`. Target: Node 24, standard library only. These choices describe `cleanroom.mjs`; they are not proposed changes to the draft.

## Questions and choices

1. What is observed when there is no expression? Return `Unit` and `nil`.
2. Does `trace` belong on the batch or each case? Accept both, with the case taking precedence.
3. Which error wins across phases? Read the entire source first. Expand and check in source order, deferring adjacent function groups until their boundary. Evaluate only after checking succeeds.
4. Where should an unclosed nested form point? Use the innermost still-open delimiter.
5. How are reader failures other than an unclosed opener categorized? Use `unexpected-close`, `invalid-string`, `invalid-escape`, `invalid-record` and `duplicate-field` in the read phase. A string reaching EOF is `unclosed`.
6. Does decimal notation allow a plus sign or leading zeroes? Accept both and print a canonical decimal integer.
7. When does an out-of-range integer literal fail? On evaluation, with `run/overflow` at the literal.
8. What type does a standalone keyword have? Use `Keyword` and preserve the colon when printing.
9. How should abbreviated quotation appear inside printed syntax? Expand prefixes to their named list forms; retain source token spellings inside the syntax.
10. In what order should records print? Preserve insertion order, replace existing keys in place, and append omitted optionals in declaration order. Inferred record types follow field traversal order.
11. How should unconstrained type parameters print? Assign `a`, `b`, … in first traversal order, with numeric suffixes after the alphabet.
12. How should an open row print? Append `|` and its type variable before the closing brace.
13. How should a variadic function type print? Use an arrow with the rest element type in the last input position. Keep the variadic flag internally.
14. What should a primitive or unapplied constructor print? Use `#<function>`.
15. How much of an adjacent function group shares monomorphic assumptions? Use strongly connected components of syntactic references. Generalize completed components before their dependents.
16. How is `(: name type)` distinguished from an expression annotation? Treat it as a signature when the next item is a definition of that name.
17. Where does a general type mismatch point? Prefer the offending argument, field value, vector element, branch or expression. A declared function's outer type discrepancy points to its definition.
18. Where is an infinite type reported? At the expression whose unification would create the cycle.
19. What happens when a required field is absent from a checked record literal? Report `check/missing-field` at the literal.
20. Are extra fields allowed by a closed record annotation? Require exactly the declared fields after optional insertion.
21. May `None` and `Some` be matched? Treat them as cases of `Optional`, retaining the expression-level distinction for `None`.
22. What diagnostic identifies unreachable match arms? Use `check/unreachable-case` at the pattern; an explicitly repeated pattern takes `duplicate-case` precedence.
23. What locations apply to malformed prerequisites? Use the predicate for arity or occurrence-count failures, the offending argument for a constructed argument, and the variable for an unbound name.
24. How are duplicate unary instance heads diagnosed? Apply the same `ambiguous-instance` declaration diagnostic as for overlapping multi-parameter heads.
25. Can a final expression retain an unresolved class constraint? Reject it with `ambiguous-instance` because the observation syntax has no constraint context.
26. What happens to a `form` without a leading `Symbol`? Treat the application as an expression that returns the builder's result.
27. What category applies to wrong arity on a typed form or macro? Use `macro-arity` at the invocation.
28. Which operations are available directly inside `compute`? Permit pure primitives, `if`, syntax inspection, `syntax` capture and expansion helpers. Reject unknown calls as forbidden computations.
29. Which limits should interrupt expansion? Use a call-depth limit of 150 for helpers, a work counter of 100,000, a syntax construction/copy counter of 300,000, and limits of 5,000 macro calls and 120 ancestry frames. Use `computation-depth` for these limits.
30. Which location is used for a synthesized literal in a nested generated call's trace? Use the generating call's written invocation position; retain the outer invocation for primary diagnostics.
31. How is sequencing written inside `effect`? Use one deferred expression, with `await` as a unary expression usable in `let` bindings and other evaluation positions.
32. Where should unresolved effects be reported? At the opening parenthesis of `run-effect`.
33. Does providing a pure service handler discharge declared failure labels? Remove only the corresponding requirement; preserve the operation's failure row.
34. What type does a declared error constructor return? Treat it as the sole case of a same-named tagged family, so a caught value can be matched to extract its payload.
35. How does a runtime fault interact with resource cleanup? Apply cleanup and precedence guarantees to success and typed failures. Ordinary runtime faults abort evaluation.

## Unsupported features and limitations

- Only the checked stdin protocol is implemented. There is no separate unchecked evaluator, floating-point extension, persistent environment, host authority or external library loading.
- Diagnostics for malformed or unspecified syntax are partial. Unexpected internal exceptions fall back to `check/mismatch` at `[1,1]`; setting `CLEANROOM_DEBUG` writes those exceptions to stderr.
- Inference has no general mechanism for polymorphic effect rows, first-class key-dependent projection through arbitrary higher-order functions, or exhaustive kind checking. Variadic types have no distinct printable notation.
- Indexed matching uses local unification and rollback. Nested refinements, existential escapes through indirect constraints, and interactions with generalized bindings are not fully covered.
- Class evidence is passed at specialization. Mutually recursive constrained functions, independently polymorphic uses inside one recursive group, and eager evaluation of constrained non-function bindings are incomplete.
- Macro hygiene covers introduced local binders in common forms. There is no complete definition-site resolution for free identifiers, or guaranteed collision avoidance against arbitrary user spellings. Expansion counters approximate storage use; they are not byte-accurate memory quotas.
- Evaluation uses the JavaScript stack. Deep source trees, large recursive programs and runaway runtime recursion can exceed it. There is no tail-call trampoline.
- No conformance results are claimed. Testing used invented inputs only.
