# Forma on Blood UI

Run from the repository root on macOS with Blood 0.0.19 and the native
developer tools. Set `BLOOD=blood` to use a compiler on PATH. The first
build needs network access for the pinned Blood packages.

```sh
sh experiments/blood-ui/build.sh
build/forma-ui experiments/ui/ui.lisp experiments/ui/tasks.lisp --watch
build/forma-ui experiments/ui/ui.lisp experiments/ui/light.lisp
```

Type `rain` to find “book train”. Clicking the row selects it and toggles
completion. Edit the heading in [tasks.lisp](../ui/tasks.lisp) and save.
`--watch` rereads the app file after each input poll. A fresh script checks
the candidate source, initializes it, checks the retained model against the
new initializer type, and renders the next view before replacing the old
script. An invalid revision leaves the previous handlers and model active.
Restart to discard state or change the prelude. For scripted transitions,
`--reload path` preserves the model and `--reset path` runs the new initializer
without carrying state forward. There is no automatic migration.

## Review desk

```sh
build/forma-ui experiments/ui/ui.lisp examples/expenses/review.lisp \
  --import examples/expenses/sample.txt --save build/desk.json
build/forma-ui experiments/ui/ui.lisp examples/expenses/review.lisp \
  --resume build/desk.json --save build/desk.json
```

Choose a file at launch. Closing the window normally with `--save`
atomically writes the model as session tokens. Resume checks the model
and renders it against the supplied local source. Keep that source and
its libraries alongside the saved data: this desktop file contains
neither code nor revision history. Use trusted files only. A `.modules`
sidecar next to the application lists additional trusted `.lisp` paths
from the repository root, one per line.

`python3 experiments/blood-ui/verify.py` drives the native scene offscreen
and opens the saved review in another process to check both notes and
decisions.

## How it works

The build stages a separate entry point and manifest in `build/blood-ui`.
This keeps UI dependencies out of the standard Forma package. The executable
loads a project containing the UI prelude, the application and the text
library at `../../preludes/text.lisp` relative to the prelude. On reload
it reuses the same library sources. The host checks its contract with
`load_script` and dispatches events with `call_script`. No Rust toolchain, C session
protocol, JavaScript runtime or separate Forma library is required.

The desktop host and [browser workspace](../web/README.md) share the
[UI prelude](../ui/ui.lisp) and the `ui_draw` layout.
An application defines `init : (-> Model)`, `view : (-> Model View)` and
`update : (-> Model Event Model)` with a data-only model. A view is one column
of keyed headings, toggles and at most one field. The field sends the full
edited text; toggles send an empty value. Keys must be unique and nonempty;
Blood reserves `diagnostic`. Widget kinds and event targets are strings.
Failed updates or malformed views never commit a new model.

Use trusted local programs. Script calls receive no service grants. The host
reads files and owns window and input resources. Calls and source checks run
synchronously. Forma controls row order in a scrolling column. Define
`(define banner [key label] (assoc (heading key label) :active true))`
in the application before `view`. Replace
`(heading "count" label)` with `(banner "count" label)` to reserve 48
points instead of 26 and select a larger font, padding and background.
The scene defines the two styles. State checks validate concrete data only.

## Verify

```sh
python3 experiments/blood-ui/verify.py
```

The macOS shell renders through Metal to `build/blood-ui/out/`. Tests route
pointer down/up through measured scene rectangles, commit text and send
Backspace. They check model-derived rows, PNG generation, changed handlers,
failed edits, incompatible state, explicit reset and a real file replacement.
The banner shifts the search field by 22 points on both hosts. The desktop
test taps a task after the shift and checks `Window.is_open()` after
deferred close on success and early error. This verifies handle lifetime;
GPU allocations and physical input devices remain unmeasured.
