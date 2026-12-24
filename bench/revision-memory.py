"""Measure the isolated worker's live mapped allocations, including buffers."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError

sources = json.load(sys.stdin)
count = int(sys.argv[1])
with Session(physical_memory_bytes=32 << 20) as session:
    peak = 0
    for i in range(1, count + 1):
        if i == 30:
            try:
                session.revise("app", sources[0], check_steps=1)
            except FormaError as error:
                assert "budget" in str(error), error
            else:
                raise AssertionError("accepted exhausted checkpoint")
            assert session.call("total", [5]) == 12
        report = session.revise("app", sources[(i-1) % 2])
        assert report.startswith(f"revision {i}:"), report
        assert ("revision checkpoint" in report) == (i % 30 == 0)
        assert session.call("total", [5]) == (12 if i % 2 else 14)
        peak = max(peak, session.heap_bytes)
    print(f"Native: {count} revisions, peak sampled worker mappings {peak} bytes")
    try:
        session.load("large", "[" + "1 " * 80000 + "]")
    except FormaError as error:
        assert "Physical memory" in str(error), error
    else:
        raise AssertionError("expected worker exhaustion")
    assert session.call("total", [5]) == (12 if count % 2 else 14)
    assert session.revise("app", sources[0]).startswith(f"revision {count+1}:")
