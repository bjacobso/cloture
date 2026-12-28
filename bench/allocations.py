"""Profile the bounded archive in a disposable worker, one exchange at a time."""
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import _DEFAULTS


def request(op, source="", name="app", **extra):
    body = dict(op=op, name=name, source=source, args=[], structured=True,
                limits=list(_DEFAULTS.values()), **extra)
    data = json.dumps(body).encode()
    return struct.pack("=I", len(data)) + data


def profile(worker, scenario, steps):
    payload = b"".join(message for _, message, _ in steps)
    stream = io.BytesIO(subprocess.run([worker, str(128 << 20)], input=payload,
                                      stdout=subprocess.PIPE, timeout=30, check=True).stdout)
    previous = 0
    history = []
    for label, _, expected in [("open", None, ""), *steps]:
        status, live, _, count, mapped, freed, peak = struct.unpack("=7q", stream.read(56))
        text = stream.read(abs(status)).decode()
        report = expected.startswith("revision ")
        assert status >= 0 and (expected in text if report else expected == text), (label, status, text)
        assert previous + mapped - freed == live
        assert max(previous, live) <= peak <= previous + mapped
        assert mapped >= count * os.sysconf("SC_PAGE_SIZE")
        history.append(live)
        if label:
            print(scenario, label, count, mapped, freed, peak, live, live-previous, sep=",")
        previous = live
    assert not stream.read()
    return history


def run(worker):
    print("scenario,operation,maps,mapped_bytes,released_bytes,peak_bytes,live_bytes,delta_bytes")
    vector = "[" + " ".join(map(str, range(512))) + "]"
    width = int(os.environ.get("PROFILE_RECORD_WIDTH", "8"))
    record = "{" + " ".join(f":k{i} {i}" for i in range(width)) + "}"
    for kind, initial, fork, observe in [
        ("vector", vector, "(conj x0 7)", "(count {})"),
        ("record", record, "(assoc x0 :k0 7)", "(get {} :k0)")
    ]:
        old, new = ("512", "513") if kind == "vector" else ("0", "7")
        steps = [("load", request("load", f"(define x0 {initial}) 42"), "42"),
                 ("inspect", request("inspect", observe.format("x0")), "Int"),
                 ("probe", request("probe", observe.format(fork)), new)]
        transient = steps.copy()
        for i in range(1, 33):
            source = f"(define x{i} {fork}) {observe.format('x'+str(i))}"
            steps.append((f"keep-{i}" if i in (1, 8, 32) else "", request("load", source), new))
            transient.append((f"drop-{i}" if i in (1, 8, 32) else "", request("probe", source), new))
        steps.append(("read", request("probe", "["+" ".join(observe.format(x)
                      for x in ("x0", "x1", "x32"))+"]"), f"[{old} {new} {new}]"))
        dropped = profile(worker, kind+"-temporary", transient)
        kept = profile(worker, kind, steps)
        assert kept[-2] > dropped[-1], "retained definitions did not increase mapped bytes"

    steps = []
    vector = "[" + " ".join(map(str, range(64))) + "]"
    for i in range(1, 61):
        source = f"(define values {vector}) (define size [] (+ {i} (count values)))"
        checkpoint = i % 30 == 0
        steps.append((f"revise-{i}" if i in (1, 29, 30, 59, 60) else "",
                      request("revise", source, **({"checkpoint": i} if checkpoint else {})),
                      "revision checkpoint" if checkpoint else f"revision {i}:"))
        steps.append(("call" if checkpoint else "", request("call", name="size"), f'["i{64+i}"]'))
    live = profile(worker, "revision", steps)
    for i in (30, 60):
        assert live[2*i] < live[2*(i-1)], "checkpoint did not reduce retained mappings"


with tempfile.TemporaryDirectory() as directory:
    binary = Path(directory) / "profile"
    subprocess.run([os.environ.get("CC", "cc"), "-std=c11", "-Wall", "-Wextra", "-Werror",
                    "-O2", "-pthread", "-DFORMA_PROFILE_MAPPINGS", "-Ibuild", "native/worker.c",
                    "build/forma-bounded.a", "-lm", *([] if sys.platform == "darwin" else ["-ldl"]),
                    "-o", binary], check=True, stdin=subprocess.DEVNULL, timeout=30)
    run(binary)
