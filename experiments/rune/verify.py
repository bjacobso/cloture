"""Run after cargo build --locked, from experiments/rune."""
import json
import os
from pathlib import Path
import subprocess

out = Path("out")
out.mkdir(exist_ok=True)


def capture(name, app, *args):
    tree = out / f"{name}.json"
    subprocess.run(
        ["target/debug/forma-rune", "--snap", out / f"{name}.png", "--tree", tree, *args],
        env={**os.environ, "FORMA_APP": str(Path("../ui") / app)},
        check=True,
    )
    frame = json.loads(tree.read_text())
    assert not frame["warnings"], frame["warnings"]
    return {n["key"]: n for n in frame["accessibility"]["children"] if "key" in n}


start = capture("start", "tasks.lisp", "--settle")
assert list(start) == ["count", "search", "book", "pack", "call"]
assert start["count"]["name"] == "Tasks   1 / 3 complete"
assert "checked" in start["call"]["states"]
after = capture("after", "tasks.lisp", "--script", "demo.json", "--at", "1.2")
assert list(after) == ["count", "search", "book"]
assert after["search"]["value"] == "rain"
assert after["count"]["name"] == "Tasks   1 / 1 complete"
assert "checked" in after["book"]["states"]
assert "selected" in after["book"]["name"]

script = out / "lamp-script.json"
script.write_text('{"events":[{"t":0.1,"type":"tap","key":"mode","hold":0.03}]}')
lamp = capture("lamp", "light.lisp", "--script", script, "--at", "0.4")
assert lamp["status"]["name"] == "Light on"
assert "checked" in lamp["mode"]["states"]
print("Rune snapshots and accessibility checks passed")
