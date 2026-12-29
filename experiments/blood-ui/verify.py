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
        [root / "build/forma-ui", ui / "ui.lisp", app, *actions,
         "--dump", "--headless-render", png, "--frames", "3"],
        stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=20,
    )
    log = result.stderr + result.stdout
    assert result.returncode == 0, log
    assert png.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), log
    return log


start = capture("start", tasks)
highlight = out / "highlight.lisp"
highlight.write_text('(define banner [key label] (assoc (heading key label) :active true))\n'
                     + tasks.read_text().replace('(heading "count"', '(banner "count"'))
layout = capture("banner", tasks, "--trace-window", "--rects", "--reload", highlight,
                 "--rects", "--tap", "book")
tops = [float(line.split("|")[3]) for line in layout.splitlines() if line.startswith("rect|Search tasks|")]
assert len(tops) == 2 and tops[1] - tops[0] == 22, layout
assert "Tasks   2 / 3 complete" in layout and layout.count("window-open-after-close|false") == 1, layout
aborted = subprocess.run([root / "build/forma-ui", ui / "ui.lisp", tasks, "--trace-window",
                          "--invalid", "x", "--headless-render", out / "abort.png", "--frames", "3"],
                         stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=20)
assert aborted.returncode == 2 and aborted.stderr.count("window-open-after-close|false") == 1, aborted
print("Banner moved search 22 points; tap and window closure on normal and error exits passed")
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
    [root / "build/forma-ui", ui / "ui.lisp", watched, *search, "--watch", "--dump",
     "--headless-render", out / "watch.png", "--frames", "60"],
    stdin=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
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

desk = root / "examples/expenses/review.lisp"
state = out / "review.json"
state.unlink(missing_ok=True)
review = capture("review", desk, "--import", desk.with_name("sample.txt"), "--dump",
                 "--tap", "search", "--type", "sam", "--tap", "status",
                 "--tap", "category", "--dump", "--tap", "category", "--dump",
                 "--tap", "line-2", "--dump", "--tap", "note", "--type", "Receipt checked",
                 "--tap", "approve", "--tap", "summary", "--dump", "--tap", "back",
                 "--tap", "search", *(["--key", "backspace"] * 3), "--tap", "category",
                 "--tap", "status", "--tap", "status", "--tap", "line-3", "--dump",
                 "--tap", "note", "--type", "No receipt", "--tap", "reject", "--save", state)
for expected in ["Expenses: 32 · errors: 8", "Expenses: 0 · errors: 8", "Search expenses|sam|",
                 "Category: travel", "Policy: review · lee", "travel: 52.10", "reviewer: 52.10",
                 "reason|receipt-required", "Status: rejected"]:
    assert expected in review, (expected, review)
resumed = capture("resumed", desk, "--resume", state, "--tap", "line-3", "--dump",
                  "--scroll", "down", "--tap", "back", "--scroll", "top",
                  "--tap", "status", "--tap", "status", "--tap", "search", "--type", "sam",
                  "--tap", "line-2")
assert "note|Review note (required)|No receipt|" in resumed and "Reject||true" in resumed, resumed
assert "note|Review note (required)|Receipt checked|" in resumed and "Approve||true" in resumed, resumed
print("Desktop review: import, search, filters, reasons, decisions, totals and fresh process resume passed")
