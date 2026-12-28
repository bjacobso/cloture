# Forma 2.0 edition review

The checked edition freezes 270 observations under `forma/2.0`. Blood
native, Blood Wasm and Python each passed 270/270. The relocated Python
run also passed. The [historical first-contact result](0009-first-contact.md)
remains 171/192. Comparing the original corpus at `121f243` with this
edition found all 192 IDs, sources and checked expectations unchanged.
The revised text has yet to face a second independent first-contact trial.

## Disposition of the 21 first-contact misses

The [35 implementation questions](0009-ambiguities.md) are answered in
[the observation conventions](../SPEC.md#portable-observations-and-diagnostic-conventions).
The following groups account for every mismatch reported by
`node bench/first-contact.mjs`. Each retains the original expectation.

| Fixture IDs | Decision |
| --- | --- |
| `T6.nested`, `T6.missing`, `T6.constraint` | Bind `str` before checking the instance. Nested display succeeds; absent evidence fails at the use or the unconstrained definition, respectively. |
| `L3.inert` | Allow `str` in the helper. Rendering quoted syntax cannot execute its contents. |
| `T10.mixed`, `T11.recursive`, `T11.multi`, `T11.reordered`, `T11.alias`, `T11.alias-mismatch` | Bind `first` on vectors. The first five programs succeed. The last fails instance selection at the call. |
| `L5.select`, `L5.splice`, `L5.domain`, `L5.domain-error` | Provide `first` and `reverse` to syntax helpers. The first three succeed; the last reaches the authored syntax error. |
| `T2.mismatch` | Locate the declaration result mismatch at the body, column 47. |
| `T10.arity`, `T10.decrease`, `T11.duplication` | Locate the invalid prerequisite at the instance declaration, line 2 column 1. |
| `L6.wrong-splice` | Blame the supplied syntax at line 3 column 4. |
| `T3.required` | Missing required field during record checking is `mismatch`; projection has its own diagnostic. |
| `T8.annotated-escape` | Report `existential-escape` before an arm result mismatch. |

## Other disagreements and limits

Python printing and closed-record checks were corrected during EV-8.
The [five hygiene failures](0021-hygiene.md) required fresh lambda
parameters and definition-site lookup for free template names. The
portable suite includes the eight scope probes. No fixture permits
capture as an alternate result.

Of 148 checked successes, unchecked evaluation preserves 145 values.
`A1.omitted` and `A1.wrapped` retain the written records; `T3.optional`
fails on projection. These are documented conversions. The separate
unchecked suite adds 20 dynamic cases. Direct host calls cannot construct
optional tags from missing keys. Artifact schemas can permit omission.

The edition excludes imported macros and types from project v1, live
providers from the offline Python binding, and legacy migrations from
workspace v3. Session diagnostics and row probes have their own profile.
Standalone and generated targets must report their own coverage. No
conformance result establishes general type safety or identical memory
costs. See the [version policy](../SPEC.md) for incompatible changes.

## Reproduce

Run `node scripts/gate.mjs`, `node bench/independent.mjs` and, with
history through `121f243`, `node bench/first-contact.mjs`. The gate runs
`node conformance/edition.mjs` to check the frozen corpus digest, draft
compatibility and rejection of unknown versions on all three targets.
