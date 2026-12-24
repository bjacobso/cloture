"""macOS: compare development builds, including process startup and PNG output."""
from pathlib import Path
from statistics import median
import re
import subprocess
import time

root = Path(__file__).resolve().parents[2]
blood = root / "build/forma-ui"
rune = root / "experiments/rune/target/debug/forma-rune"
lib = root / "build/libforma-v1.dylib"
png = root / "build/blood-ui/compare.png"
cases = {
    "Blood": ([blood, "experiments/ui/ui.lisp", "experiments/ui/tasks.lisp",
               "--headless-render", png, "--frames", "1"], [blood]),
    "Rune": ([rune, "--snap", png, "--settle"], [rune, lib]),
}
samples = {key: [] for key in cases}
for i in range(6):
    for name in list(cases)[::1 if i % 2 else -1]:
        cmd, files = cases[name]
        png.unlink(missing_ok=True)
        start = time.perf_counter()
        run = subprocess.run(["/usr/bin/time", "-l", *cmd], cwd=root,
                             capture_output=True, text=True, check=True, timeout=20)
        elapsed = time.perf_counter() - start
        assert png.stat().st_size
        rss = int(re.search(r"(\d+)\s+maximum resident set size", run.stderr)[1])
        if i:
            samples[name].append((elapsed * 1000, rss))
for name, runs in samples.items():
    ms, rss = map(median, zip(*runs))
    size = sum(f.stat().st_size for f in cases[name][1])
    print(f"{name}: {size:,} bytes; {ms:.1f} ms to exit; {rss:,} bytes peak RSS")
