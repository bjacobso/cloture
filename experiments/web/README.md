# Forma live workspace

From the repository root, run `node experiments/web/serve.mjs` and open
http://127.0.0.1:48137/ (override with `PORT`). Requires the existing
`build/forma-session-v1.wasm` from `node scripts/build-session.mjs`.

Node serves only the demo files. The browser runs [the shared Forma apps](../ui/)
in independent Wasm sessions. HTML controls display `view` and forward events
to `update`. Switch apps to retain state, reset to call `init`, or refresh to
reload both original sources. DOM is the default preview.

## Blood UI canvas

With Blood and `wasm-ld` on PATH, build the optional preview from the
pinned Blood release. Use `BLOOD_SRC` to select an existing source checkout.

```sh
git clone --depth 1 --branch v0.0.19 https://github.com/anomalyco/blood.git build/.blood-src
node experiments/web/build-scene.mjs
npm install --prefix build/web-tools --no-save playwright@1.58.2
# With the server running and Chrome installed:
node experiments/web/verify-canvas.mjs
```

**Canvas** switches between DOM and `ui.web`. The build stages the desktop
`ui_draw` function with Blood’s preview wrapper. A separate Wasm surface
turns each Forma view into a 400×320 frame. Canvas paints quads and text;
native HTML search and checkbox controls follow the frame’s accessibility
rectangles and forward events to the same Forma update. Each render rebuilds
the surface; keyed DOM nodes retain focus. This demo has no scrolling or
general icon renderer. See [desktop verification](../blood-ui/README.md).

Run (Ctrl/Command + Enter) checks the draft and validates the current model
and new view before replacing the previous app. Edit `Tasks   ` in the
heading, run the draft and enter `:changes` to see the reused module graph,
the number of retained bindings and the rechecked `view` and `ui-check`.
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
that form in the editor. Single-module function body edits can reuse the
linked graph and recheck just the affected definitions. Changes to imports,
signatures, new global references or the declaration list rebuild the graph.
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

The contract `(define ui-accept [m] (if true m (init)))` makes the checker
infer the application's model type from `init`. The host calls it on save
and in the candidate session on restore, before committing the new view.
Supply any imported modules as the final array of `{path,source}` records
in `new Workspace(openSession, uiSource, name, sequence, textLibrary, modules)`.
Use a name relative to the bundle root without `.lisp`. Dependencies include
the module sources. Restore requires the same bundle.

Only values supported by the session data bridge can cross this boundary.
Functions, opaque objects and handles are rejected with their field path.
JSON models still use v1 or v2. For large signed integers, keywords or boxed
floats, `forma-workspace/v3` replaces `model` and optional `transitions`
with a `data` record containing both as applicable. Records and JSON
scalars keep their shapes; vectors are `["v",items]`, large integers
`["i",decimalString]`, keywords `["k",":name"]` and floats `["f",number]`.

No host session, grants, handles or services are serialized. Restoration
does not invoke services. Before the next effectful operation, the host
must ask again for its checked requirements and pass only freshly approved
grants and matching handlers to `invokeAsync`. Denial leaves the operation
unavailable. The workspace itself supplies no authority.
Never embed secrets in source or model text. The checksum detects accidental
corruption; only open trusted snapshots. Run `node experiments/web/snapshots.mjs`
to compare the next event after a process restart. `node experiments/web/data-workspaces.mjs`
also restarts the lending and expense applications and checks the v3 codec.

Run `node experiments/web/verify.mjs` to check session behavior.

### Migrate an existing task list

Save a workspace with the original task list. In the editor add
`:showDone Bool` inside the `Model` record type, add `:showDone true` to
the record returned by `init`, and append:

```lisp
(define migrate [old]
  {:query old.query :selected old.selected :tasks old.tasks :showDone false})
```

Choose **Migrate current tasks** or **Resume and migrate saved tasks**.
The first uses the running model; the second reads the saved workspace
into a fresh session and applies the draft before publishing it. The
[test edit](task-upgrade.mjs) also uses `showDone` to hide completed tasks.
Programmatically, use `await app.apply(draft,{migrate:true})` or
`await app.restore(saved,{upgrade:draft})`. Normal Run never calls `migrate`.

This example adds one required Boolean field. The contract checks a call
to `migrate` from the prior checked `(init)` type to
the draft's `Model`. Dependencies must still match. Undo across this edit
restores the prior model; redo restores the last model on the new side.
Ordinary source edits continue to carry the current model across revisions.
`forma-workspace/v2` adds `transitions`, an array aligned with `revisions`.
Each entry is null or a pair of `before` and `after` models for the move
from the previous source. The first entry is always null. The same size,
history and trust limits apply. Unchanged v1 profiles still save as v1.
