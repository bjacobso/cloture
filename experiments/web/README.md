# Forma live workspace

Blood UI renders the [shared Forma apps](../ui/) by default. From the repo
root, with Blood 0.0.19, `wasm-ld` 21 and Binaryen on `PATH`, build the
session and scene, then open http://127.0.0.1:48137/ (override with `PORT`).
Clone Blood once, or set `BLOOD_SRC` to an existing v0.0.19 checkout.

```sh
git clone --depth 1 --branch v0.0.19 https://github.com/anomalyco/blood.git build/.blood-src
node scripts/build-session.mjs
node experiments/web/build-scene.mjs
node experiments/web/serve.mjs
```

Node serves only the demo files. The browser runs independent Wasm sessions.
Switch apps to retain state, reset to call `init`, or refresh to reload both
original sources. The editor, REPL and model inspector use HTML.

## Blood UI canvas

```sh
npm install --prefix build/web-tools --no-save playwright@1.58.2
sh experiments/blood-ui/build.sh
# With the server running and Chrome installed:
node experiments/web/verify-canvas.mjs
# Or start an isolated server automatically and capture the walkthrough:
node experiments/web/shots.mjs
```

`build/shots/` contains seven captures: initial tasks, a filtered toggle,
`:changes`, a REPL comparison, a rejected edit, HTML controls and the lamp.
The README uses `1-tasks-initial.png` and `3-live-edit-changes.png`.

**Blood UI** toggles between `ui.web` and HTML without resetting state.
If the scene fails to load, the browser keeps HTML controls available.
The build stages the desktop
`ui_draw` function with Blood’s preview wrapper. A separate Wasm surface
turns each Forma view into a 320-point-high frame that follows the
preview column up to 640 points wide. Blood's `start` mounts its
renderer and invisible semantics tree. Surface messages cross into Forma
after the Wasm step; the host returns the new rows before painting.
The build adapts the pinned preview wrapper to retain field text and
selection marks otherwise left to HTML. Row replacement invalidates the
existing scene. Both hosts use the same vertical Blood UI scroll
container. This demo has no general icon renderer.
See [desktop verification](../blood-ui/README.md).

`node experiments/web/verify-canvas.mjs --serve` launches a temporary
server. It compares the four initial control rectangles with native
`--rects` output at 400×320 and checks screenshot pixels for the heading,
field and each switch. It measures dark glyph interiors against blank
space in each row, excluding the indicator, edge antialiasing and borders.
The 4.5:1 threshold applies to the light theme. This test samples the
renderer Chrome selects; it does not certify every GPU or font.

The test reads Chrome's accessibility tree for textbox and switch names,
values and checked states. It tabs through the task rows and uses Chrome's
IME protocol to compose `に` and commit `日`. The invisible editor supports
composition, clipboard and keyboard selection. No person using a screen
reader or platform candidate window has tested this path. In particular,
speech output, virtual cursor navigation and focus announcements during
scrolling remain unverified. The 19-task regression resizes Chrome to
390 and 780 CSS pixels, checks contrast on fully visible rows, scrolls
to the last switch, toggles it with Space and verifies its accessible
name and state. The scene accepts one editable field.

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
The task list imports `index-of` from [text.lisp](../../preludes/text.lisp)
to search plain string titles.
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
sequence sources locally, plus the text module for current tasks.
Earlier task workspaces with `letters` vectors replay their own source
using the original dependency set. Restoring them preserves their model
and history. Start a fresh task list to use string titles.
Only the selected revision is checked immediately;
undo and redo check other revisions on demand.

The v1 profile covers a lamp Boolean or the task list’s query, selection
and task data. No host session, grants, handles or services are serialized.
Never embed secrets in source or model text. The checksum detects accidental
corruption; only open trusted snapshots. Run `node experiments/web/snapshots.mjs`
to compare the next event after a process restart.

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

This profile accepts either known task type (string titles or legacy
letter vectors) and adds one required
Boolean field. The contract checks a call to `migrate` from that type to
the draft's `Model`. Dependencies must still match. Undo across this edit
restores the prior model; redo restores the last model on the new side.
Ordinary source edits continue to carry the current model across revisions.
`forma-workspace/v2` adds `transitions`, an array aligned with `revisions`.
Each entry is null or a pair of `before` and `after` models for the move
from the previous source. The first entry is always null. The same size,
history and trust limits apply. Unchanged v1 profiles still save as v1.

### Review desk

Select **Review desk**, download the sample and select it under **Replace
batch**. Import replaces the current queue and its notes. The browser reads
the file locally. Save the workspace before replacing a batch you want to
keep. Resume from the same browser profile and origin. Each application
has one local save slot. `node experiments/web/verify-review.mjs` exercises
the [review workflow](../../examples/expenses/README.md#review-a-batch)
in Chrome with the Blood UI scene enabled.

### Checked data models

`forma-workspace/v3` uses the same envelope, revision limits, dependency
digest and trust rules. Its payload adds `modelType`, the checked result
of inspecting `(init)`, and stores `model` as the session's typed data
tokens. This preserves 64-bit integers, whole-valued floats and keywords.
The boundary accepts Forma session data: scalar values, vectors and
records. Functions and opaque host objects are rejected with the field
path. An application whose initializer itself returns non-data cannot
cross the session boundary in the first place.

Supply extra trusted modules as the sixth `Workspace` constructor
argument, an array of `{path, source}` entries. Their content and order
participate in the dependency digest. Restore decodes canonical tokens,
rechecks the active source, passes the model through the checked
`ui-accept` contract and verifies the initializer type in a fresh session
before swapping sessions. Generic snapshots have no migration edges.
Changing the model type requires a fresh model or an explicit migration.

Restore starts without grants. Before invoking a service again the host
must present the checked service requirements to the user, obtain fresh
approval, then register local providers and supply only the approved
grants to that invocation. Denial leaves the service unavailable. The
demo itself uses pure updates and never requests service access.

`node experiments/web/model-snapshots.mjs` saves the lending and review
models in a child process, restores both, checks the next event and
verifies rejection and rollback.
