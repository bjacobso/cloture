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
Use trusted programs; evaluation runs on the UI thread.

## Portable workspaces

**Save workspace** stores the running example locally. **Resume workspace**
rechecks it in a new session. The draft buttons remain independent. To move
between hosts, pass the string from `await app.snapshot()` to
`await app.restore(saved)` on a workspace with matching dependencies.

`forma-workspace/v1` is JSON with `format`, `payload` (a JSON string, at most
4 MiB UTF-8), and `sha256` (lowercase hex of the UTF-8 payload). The payload
contains `name`, `revisions` (1–30 source strings), `index` (zero-based),
`model` and `dependencies` (SHA-256 of the UTF-8 `JSON.stringify` output
of `uiProject` with empty app source). Supply matching UI, contract and
sequence sources locally. Only the selected revision is checked immediately;
undo and redo check other revisions on demand.

Models are limited to a lamp Boolean or the task list’s query, selection
and task data. No host session, grants, handles or services are serialized.
Never embed secrets in source or model text. The checksum detects accidental
corruption; only open trusted snapshots. Run `node experiments/web/snapshots.mjs`
to compare the next event after a process restart.

Run `node experiments/web/verify.mjs` to check session behavior.
