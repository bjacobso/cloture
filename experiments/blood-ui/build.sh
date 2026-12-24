#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
root=$PWD
compiler=${BLOOD:-.blood-sdk/blood}
case "$compiler" in /*) ;; */*) compiler=$root/$compiler ;; esac
# Stage a separate package so core CLI and Wasm builds never depend on UI.
dir=build/blood-ui
mkdir -p "$dir"
# The single-script loader takes definitions without module directives.
sed '/^(export /d' preludes/text.lisp experiments/ui/ui.lisp > "$dir/ui.lisp"
rm -f "$dir"/*.blood
cp ./*.blood "$dir/"
cp experiments/blood-ui/desktop.blood.in "$dir/entry.blood"
cp experiments/blood-ui/package.lock.in "$dir/package.lock"
cp experiments/blood-ui/package.blood.in "$dir/package.blood"
cd "$dir"
"$compiler" build forma.main -o "$root/build/forma-ui"
