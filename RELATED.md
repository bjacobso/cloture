# Where Forma makes different choices

## Typed macros and language-oriented programming

[Racket](https://docs.racket-lang.org/guide/languages.html) lets authors
build languages with macros and choose a module language with `#lang`.
Forma authors import vocabulary into a shared reader. For example,
`loan-rule` introduces a checked declaration whose result is an ordinary
record. [Turnstile](https://docs.racket-lang.org/turnstile/) lets macro
authors implement typing rules. A Forma `form` specifies argument roles
and a result type; the existing checker checks the generated helper.
[Klister](https://github.com/gelisam/klister) allows macros to suspend
and communicate during expansion. Forma's `compute` evaluates a pure
helper under a budget during template expansion. Like
[Lean 4](https://lean-lang.org/doc/reference/latest/Notations-and-Macros/Macros/),
Forma separates syntax transformation from elaboration. Its templates
resolve introduced names without exposing Lean's elaborator interface.
CORE tests [capture and definition-site lookup](findings/0021-hygiene.md);
MIN asks [which declarations survive translation](findings/0027-forms.md).

## Rows and effects

Like [Rémy's work on records in ML](https://pauillac.inria.fr/~remy/publications.html),
Forma lets a projection constrain a field while leaving other fields
open. Forma uses a finite map with a disjoint tail. Its effect rows
have a different rule: two calls to the same operation impose one
requirement. [Koka](https://arxiv.org/abs/1406.2061) allows duplicate
effect labels. CORE tests the distinction by [removing a shared
requirement from two tails](findings/0019-rows.md). Both
[Effekt](https://effekt-lang.org/docs/concepts/effect-handlers) and
[Unison](https://www.unison-lang.org/docs/fundamentals/abilities/writing-abilities/)
let handlers resume a suspended computation explicitly. A Forma provider
supplies a result; the evaluator controls resumption. MIN's
[handler experiment](findings/0029-handlers.md) checks what happens to
static requirements and observable requests when handlers move.

## Gradual and optional typing

[Gradual typing](https://jsiek.github.io/home/WhatIsGradualTyping.html)
lets programmers combine dynamically and statically typed regions.
[Typed Racket](https://docs.racket-lang.org/ts-guide/typed-untyped-interaction.html)
offers several enforcement strategies at boundaries, including contracts
by default and an Optional mode. Forma also lets the programmer choose
checking, but the choice applies to an evaluation. An unannotated
function in checked code still undergoes inference. Checked elaboration
can insert an optional-field conversion that dynamic evaluation skips.
EV compares [the actual values and failures](findings/0001-checked-and-dynamic.md)
under both modes. Passing the checker alone cannot establish agreement.

## Live programming and dynamic software updating

[Hazel](https://hazel.org/) keeps incomplete programs executable using
typed holes. Forma keeps the last accepted revision running while a
candidate fails. [Unison](https://www.unison-lang.org/docs/the-big-idea/)
identifies definitions by content and stores names separately. Forma
revises named definitions and tracks dependencies; LIVE checks reuse
against [clean rebuilds](findings/0002-generated-revisions.md).
[Erlang](https://www.erlang.org/doc/system/code_loading.html) permits
old and current module code to coexist. Its [release handling](https://www.erlang.org/doc/system/release_handling.html)
can invoke [`code_change`](https://www.erlang.org/doc/apps/stdlib/gen_server.html)
to transform server state. Forma's dynamic software updates likewise
need an explicit state transformation when a model changes. The workspace
switches between events after validating the replacement model and view.
LIVE tests [migration and rollback](findings/0004-task-migration.md);
it makes no claim about replacing active stack frames.
