# Forma on Rune: native session experiment

The Rust executable embeds [text.lisp](../../preludes/text.lisp) and loads
[ui.lisp](../ui/ui.lisp) and a Forma application at startup.
[tasks.lisp](../ui/tasks.lisp) owns the tasks, substring search, count, widget order
and completion toggles. [light.lisp](../ui/light.lisp) exercises the same host with
a Boolean model. Edit either file and relaunch the same executable.

## Reproduce

Tested on Apple Silicon macOS with the existing `build/libforma-v1.dylib`.
If absent, follow [the native build instructions](../../native/README.md)
from the repository root first. Use rustup, a native linker and Python 3.
Run Cargo **from this directory** so rustup picks up Rune's Rust 1.99.1
toolchain. Cargo 1.93 reported “no matching package named `rune` found”
on the same revision. First build needs network access.

```sh
cd experiments/rune
cargo test --locked --no-default-features --lib
cargo test --locked
cargo build --locked
python3 verify.py
```

The first test exercises the C ABI without compiling Rune. The second run
also drives Rune `Runtime` frames, pointer down/up and `Key::Text`, checking
that filtering removes rows and pressing the remaining row changes the count.
The Python script launches the debug binary three times, writes PNGs and JSON
trees under ignored `out/`, and asserts accessibility keys, labels, field
value, checkbox states and absence of Rune warnings. It doesn't compare pixels.

Observed in the generated 800×640 PNGs (400×320 points):

* `start.png`: search field, book train, pack bag, call sam; only call sam
  checked, `1 / 3 complete`.
* `after.png`: [demo.json](demo.json) taps search, types `rain` and taps
  `book`. Only book train remains, checked, `1 / 1 complete`. Before the
  tap the runtime test sees `0 / 1 complete`.
* `lamp.png`: `FORMA_APP=../ui/light.lisp` and a tap on `mode` produce a checked
  Reading lamp and `Light on`.

For a custom run:

```sh
FORMA_APP=../ui/tasks.lisp target/debug/forma-rune --script demo.json --at 1.2 --snap result.png
```

Omit headless flags to request a desktop window. Desktop interaction and
other platforms are unverified.

## Boundary and evidence

Pinned `anomalyco/rune` dev `60692252b953373ac66b1322550544fcb3999d4f`
in the manifest and lockfile. See the pinned [hello app and Runtime test](https://github.com/anomalyco/rune/blob/60692252b953373ac66b1322550544fcb3999d4f/examples/hello/src/main.rs),
[input handlers](https://github.com/anomalyco/rune/blob/60692252b953373ac66b1322550544fcb3999d4f/crates/rune-el/src/el/input.rs)
and [headless CLI](https://github.com/anomalyco/rune/blob/60692252b953373ac66b1322550544fcb3999d4f/crates/rune/README.md).
[main.rs](src/main.rs) maps widgets to keyed Rune elements. Rune owns
`TextEdit` and focus; `on_input_change` sends the whole edited string,
`on_press` sends an empty string. The widget key identifies the target.

The Forma signatures are `init : (-> Model)`, `view : (-> Model View)` and
`update : (-> Model Event Model)` for any ABI data model. The checker checks
the declared signatures at load. `View` is a vector of uniform records;
`Event` is `{target: String, value: String}`. Kind and target are strings:
the Rust decoder validates supported kinds, property types, unique nonempty
keys and the single-field limit at runtime. Entry names are conventional.

[lib.rs](src/lib.rs) loads the trusted local library via [native/forma.h](../../native/forma.h)
symbols, serializes requests, copies borrowed replies and closes the session
on drop before unloading. The model passes unchanged as tokens between calls.
Only a successful update and decoded next view replace the previous state.
Calls have no service grants. The host uses the in-process threaded ABI with
standard request limits; use trusted code only.

## Limits

This explores a Rust adapter for [the migration goal](../../MIGRATION.md#stretch-goal--dynamic-ui-with-blood-and-rune).
See [Blood UI](../blood-ui/README.md) for live replacement. Rune leaves live source replacement, state migration, explicit
capability configuration and subscription/leak tests open. Paths to the
library and prelude depend on the build checkout. Native calls block the UI
thread. Layout is one fixed, unscrolled column with host-defined styling.
Toggling a task also marks it as the most recently selected row.
Search is case-sensitive and constructs suffixes from character vectors
in Forma, suitable only for these short labels.
