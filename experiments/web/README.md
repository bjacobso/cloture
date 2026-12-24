# Forma live workspace

From the repository root, run `node experiments/web/serve.mjs` and open
http://127.0.0.1:48137/ (override with `PORT`). Requires the existing
`build/forma-session-v1.wasm` from `node scripts/build-session.mjs`.

Node serves only the demo files. The browser runs [the shared Forma apps](../ui/)
in independent Wasm sessions. HTML controls display `view` and forward events
to `update`. Switch apps to retain state, reset to call `init`, or refresh to
reload both original sources. The adapter uses DOM controls.

Run (Ctrl/Command + Enter) checks the whole draft in a fresh session and
validates the current model and new view before replacing the previous app.
Run from init discards the model on success. Undo/redo keep up to 30 source
revisions in memory and require a compatible current model. Discard edit
returns to the running source. Save locally writes one draft per example to
browser storage for this origin. Open saved loads it into the editor only.

The REPL shares the running definitions. Try these one at a time:

```lisp
(define square [x] (* x x))
(square 9)
:type square
:source square
(define square [x] (+ x x))
:compare (square 9)
(distinct [2 1 2])
```

`:defs` lists application definitions and their line numbers. **Edit view**
copies the running view into the REPL. A single `define` adds or replaces
that form in the editor, then rechecks the full application, including callers.
Existing signatures stay in place. Run or discard pending editor changes first.
Use the main editor to change a signature and its definition together.
Other submissions, including multiple forms, run on a temporary copy. `:type`
checks without executing. `:compare` evaluates in the preceding and current
source revisions, independently of UI event history. `:help` lists commands.

The workspace explicitly loads [sequence.lisp](../../preludes/sequence.lisp).
The inspector shows current state; `(init)` always returns fresh state.
Only source is saved. Use trusted programs; evaluation runs on the UI thread.

Run `node experiments/web/verify.mjs` to check session behavior.
