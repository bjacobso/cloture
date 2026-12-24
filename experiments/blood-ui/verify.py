"""Exercise the native macOS shell offscreen, including real Scene input routing."""
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[2]
ui = root / "experiments/ui"
out = root / "build/blood-ui/out"
out.mkdir(parents=True, exist_ok=True)
tasks = ui / "tasks.lisp"
lamp = ui / "light.lisp"


def capture(name, app, *actions):
    png = out / f"{name}.png"
    png.unlink(missing_ok=True)
    result = subprocess.run(
        [root / "build/forma-ui", root / "build/blood-ui/ui.lisp", app, *actions,
         "--dump", "--headless-render", png, "--frames", "3"],
        capture_output=True, text=True, timeout=20,
    )
    log = result.stderr + result.stdout
    assert result.returncode == 0, log
    assert png.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), log
    return log


start = capture("start", tasks)
assert "Tasks   1 / 3 complete" in start and "call|call sam||true" in start, start
search = ["--tap", "search", "--type", "rainx", "--key", "backspace"]
after = capture("after", tasks, *search, "--dump", "--tap", "book")
assert "Tasks   0 / 1 complete" in after and "Tasks   1 / 1 complete" in after, after
assert "search|Search tasks|rain|" in after and "pack|" not in after, after
assert "book|book train  ·  selected||true" in after, after
assert "Light on" in capture("lamp", lamp, "--tap", "mode")

edited = out / "edited.lisp"
edited.write_text(tasks.read_text().replace("Tasks   ", "Today   ")
                  .replace("(if task.done false true)", "true"))
bad = out / "bad.lisp"
bad.write_text(edited.read_text().replace(":done true", ':done "oops"'))
changes = [*search, "--tap", "book", "--reload", edited, "--tap", "book"]
live = capture("reload", tasks, *changes)
assert "Today   1 / 1 complete" in live and "selected||true" in live, live
failed = capture("error", tasks, *changes, "--reload", bad, "--tap", "book")
assert "bad.lisp:" in failed and "Today   1 / 1 complete" in failed, failed
incompatible = capture("incompatible", tasks, "--reload", lamp)
assert "Tasks   1 / 3 complete" in incompatible and "host:ui-accept" in incompatible, incompatible
reset = capture("reset", tasks, "--reset", lamp, "--tap", "mode")
assert "Light on" in reset and "Tasks" not in reset, reset

# Edit a disposable source after the first frame, without the scripted reload flag.
watched = out / "watched.lisp"
watched.write_text(tasks.read_text())
with subprocess.Popen(
    [root / "build/forma-ui", root / "build/blood-ui/ui.lisp", watched, *search, "--watch", "--dump",
     "--headless-render", out / "watch.png", "--frames", "60"],
    stderr=subprocess.PIPE, text=True,
) as proc:
    try:
        assert "0 / 1 complete" in proc.stderr.readline()
        edited.replace(watched)
        _, log = proc.communicate(timeout=10)
        assert proc.returncode == 0 and f"loaded {watched}" in log, log
    finally:
        if proc.poll() is None:
            proc.kill()
print("Blood UI: eight native snapshots, input, file watching, rollback and reset passed")
