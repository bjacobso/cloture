# Porting Forma by behavior

**Proposal.** Rebuild the capabilities of [Forma v1 at `2bcc5dbe`](https://github.com/bjacobso/forma/tree/2bcc5dbedfaa103e0e296d66a0f8fab737bf0da2) in Blood. Syntax and prelude APIs are greenfield. [SPEC.md](SPEC.md) defines portable semantics. [GOAL.md](GOAL.md) and the [migration checklist](MIGRATION.md) track delivery.

## What should survive a rewrite?

Start with an author task: define a function that reads `:name`, apply it to a wider record, then call it with a missing field. Preserve the principal type, the successful value and the reason and location of rejection. The author might write `(get user :name)`, a field projection, or a prelude macro. All three should yield the same core operation with different source origins.

V1's `type/checked-program.ts` gives a checking run ownership of its inference context. Keep that isolation. Its `type/unified-form-provider.ts` also has to pair generated and authored trees after rewriting. In v2, carry an origin through every transformation so diagnostics never have to reconstruct that relationship from text.

## Boundaries to build

1. **Source and expansion.** Keep source identity and byte ranges on syntax. Resolve phase-specific imports and names to binding IDs. Each expansion records its call site and parent expansion. Assign generated bindings fresh identities. Syntax has no authority to assert a type.
2. **Resolved core.** Lower `define` with parameters and a value bound to `fn` to the same binding and lambda. Start with literals, variable references, binding groups, calls, branches, records and vectors. Give projection by a known field a distinct operation from dynamic lookup. Remove spelling-based dispatch from evaluation once this path works.
3. **Inference.** Each checking run owns its type arena, fresh variables, substitutions and constraint origins. Start with equality, occurs checks and instantiation. Infer recursive groups with monomorphic assumptions, solve, then generalize variables free of the environment. Add checking against expected types for annotations and constructors. Keep widening and assignability separate from unification. Model open rows with explicit tails and prevent duplicate labels.
4. **Checked module.** Freeze resolved terms, types per expression, exported schemes, effect signatures, declarations and origins. Editor recovery can expose partial results; execution and emission require a successful check. Consumers never rerun inference or parse generated source. Independently validate explicit terms at untrusted artifact boundaries, extending coverage only with rejection tests.
5. **Preludes.** Distinguish expansion to syntax from elaboration to typed data. A library specifies binding positions, slot categories, expected types and output schema. It can ask the checker to check an argument and return a declaration; it cannot mutate substitutions or certify its own output. Test this first with `entity` and two consumers, before generalizing hooks.
6. **Execution and tools.** Interpret the checked module first. Keep host calls behind supplied capabilities. Reuse the module for inspection, editor queries and optional code generators. Cache by definition and dependency interfaces only after a clean rebuild and incremental edit agree.

## Migration ledger

Each row needs positive and negative fixtures before parity can be claimed. These are **candidate obligations**, including v1 experiments. Inventory individual cases before declaring a family complete. V1 proposals are separate research.

| Work | V1 reference suites or code | Exit evidence |
| --- | --- | --- |
| M2 pure core | `fixtures/typecheck`, `surfaces`, `numeric` | Same inferred schemes up to renaming, scope, evaluation, arity and invalid application failures |
| M2 data | `row-operations`, `checker-parity`, `type/variant.ts` | Width, row constraints, tagged choices, exhaustive matches, optional vs nullable, brands, numeric conversions |
| Advanced typing | `type/gadt.ts`, `type/kind.ts`, `type/typeclass.ts`, `typed-holes` | Scoped equations, existential escape rejection, kind errors, constraint resolution and useful hole reports |
| M3 languages | `modules`, `compile-time-modules`, `descriptor-metacheck`, `form-extensions`, `consumer-prelude` | Imports, expansion, typed slots, scope, origin traces, portable prelude loading |
| M4 effects | `operational-effects`, `typed-authority`, `host-call-journals` | Operation and failure rows, polymorphism, handlers, resources, permission denial, replay |
| M5 runtimes and artifacts | `runtime-parity`, `fixtures/canonical-ir`, `artifacts`, `effect-typescript` | Evaluated results, schemas, validated artifact round trips, backend-specific execution where retained |
| M5 tools | `analysis`, `session-load`, `host-abi`, `embedding`, `diagnostic-repairs` | CLI, REPL, formatter, editor, browser and embedding agree on one module |
| Persistence and trust | `src/store`, `src/kernel`, verification and contract tests | Revision identity, transactions, comparison, evidence provenance, clear limits on verification |
| M6 libraries | `preludes`, `examples`, `forma-zero` | Reauthor representative ontology, RPC, HTTP, UI and workflow projects; distinguish declarations from available execution |

## Comparing versions

Use two source files per case when syntax differs. Pin v1 expectations to a revision, then store reviewed, version-independent observations locally. Normal builds must work without another checkout. Compare normalized schemes (rename bound variables, sort unordered fields and operation sets), values, host traces, declaration structure and diagnostics by category and marked source expression. Keep order for sequences and effects. Compare raw source spans only within each version.

Classify each case as pending, matched, intentionally changed with rationale, or retired with a documented replacement. Track evaluation and checking independently. Never update reference results automatically after a discrepancy. Report matched and changed counts separately.

| First cases from `conformance/surfaces` | Required observation | V2 status |
| --- | --- | --- |
| `arithmetic` | `(+ 1 2)` evaluates to `3` and checks as an integer | matched in [tests](checker_tests.blood) |
| `keyword-map` | `(get {:name "Ada"} :name)` evaluates to `"Ada"` | matched in [tests](checker_tests.blood) |
| `unbound-symbol` | reject `unknownVar` before execution at the symbol | matched in [tests](checker_tests.blood) |

The first migration gate is a check-only command for these cases plus polymorphic identity, recursive calls, self-application and a bad unused body. Then route those cases through checked execution. Do not silently fall back to the unchecked interpreter on a type error.

## Running the checker audit

The pinned audit has 53 matching final types and 34 matching rejection categories. [Ten paired regressions](bench/checker-pairs.mjs) assert the original result or exact located diagnostic, then check and execute an adjacent positive case. A closed record literal missing a required field reports a type mismatch including the field name. Projection on an open row still reports a missing field. Three v1 cases named `non-exhaustive-warning` have `success: false` in the pinned expectations; both engines reject them.

Six intentional differences remain visible in the report:

| Cases | v1 | v2 and rationale |
| --- | --- | --- |
| Three duplicate constructors and one arm after `_` | Accept with a redundancy warning | Reject unreachable code at the offending arm. A final `_` may cover remaining alternatives. |
| `function-type-arity-error` | `(-> Float)` is invalid syntax | It describes a thunk, matching `(fn [] 1.5)`. The integer in the original fails the annotation check. |
| `nested-function-success` | Prints `Int -> Int -> Int` | Preserve `(-> Int (-> Int Int))` so a consumer knows to make two unary calls. The companion executes both. |

After `node scripts/build-wasm.mjs`, `node bench/parity.mjs ../forma-lang --wasm` also requires the optimized combined Wasm module and native CLI to return the same complete signatures or diagnostic text, ignoring the input file name.

After `blood build`, run `node bench/parity.mjs ../forma-lang`. Only this optional audit needs the v1 git history. It reads pinned `conformance/fixtures/typecheck` files directly from Git, invokes `./forma check` on each, and writes `build/parity/report.json`. A crash, timeout, unreviewed difference or failed pair fails the command.

The initial 93-case audit found 36 matching final type strings after spelling normalization, 19 matching error categories, 34 differences and 4 successes with reference warning diagnostics. No reference rejection was accepted. This is a triage tool: category inference from text is approximate, and a matching category does not establish matching blame, behavior or diagnostic spans. Review the source and full report before recording semantic parity. Prioritize paired v2 fixtures for syntax changes, and keep warning differences explicit.
