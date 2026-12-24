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

## How it works

The build stages a separate entry point and manifest in `build/blood-ui`.
This keeps UI dependencies out of the standard Forma package. The executable
loads a project containing the UI prelude, the application and the text
library at `../../preludes/text.lisp` relative to the prelude. On reload
it reuses the same library sources. The host checks its contract with
`load_script` and dispatches events with `call_script`. No Rust toolchain, C session
protocol, JavaScript runtime or separate Forma library is required.

Both this host and [Rune](../rune/README.md) use [the same prelude](../ui/ui.lisp).
An application defines `init : (-> Model)`, `view : (-> Model View)` and
`update : (-> Model Event Model)` with a data-only model. A view is one column
of keyed headings, toggles and at most one field. The field sends the full
edited text; toggles send an empty value. Keys must be unique and nonempty;
Blood reserves `diagnostic`. Widget kinds and event targets are strings.
Failed updates or malformed views never commit a new model.

Use trusted local programs. Script calls receive no service grants. The host
reads files and owns window and input resources. Calls and source checks run
synchronously. Layout and styling are fixed, there is no scrolling, and
state compatibility checks validate concrete data, not business meaning.

## Verify and compare

```sh
python3 experiments/blood-ui/verify.py
# After also building Rune and its native library:
python3 experiments/blood-ui/compare.py
```

The macOS shell renders through Metal to `build/blood-ui/out/`. Tests route
pointer down/up through measured scene rectangles, commit text and send
Backspace. They check model-derived rows, PNG generation, changed handlers,
failed edits, incompatible state, explicit reset and a real file replacement.
The PNGs are for inspection; there is no pixel golden. Desktop interaction,
other platforms and resource leak behavior remain unverified.

Apple Silicon development measurements, 2026-12-23:

| Measurement | Blood UI | Rune |
|---|---:|---:|
| Executable plus required Forma library, bytes | 2,315,077 | 193,673,328 |
| Host source lines including inline tests | 192 | 364 |
| One rebuild with dependencies cached | 7.74 s | 8.07 s |
| Launch through initial PNG and exit, median | 145.8 ms | 163.1 ms |
| Peak process RSS, median | 46,907,392 B | 80,576,512 B |

`compare.py` alternates launches, discards one warmup per host and takes five
samples each. It includes rendering, file output and shutdown. Rune uses
Cargo's unoptimized dev profile plus `libforma-v1.dylib`; Blood uses the
default build. Rebuilds timed with `/usr/bin/time -l` after host edits exclude
building the Rune host's Forma library. These numbers describe local development
costs; release size, isolated startup latency and frame throughput need separate tests.
