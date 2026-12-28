"""Native interpreter worker for expense-batch.mjs. Read one finite JSON request."""
import json
import resource
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError

data = json.load(sys.stdin)
with Session() as session:
    session.project(data["project"])
    zero = session.call("zero")
    report = zero
    start = time.perf_counter()
    for text in data["chunks"]:
        report = session.call("process-batch", [text, data["today"], report])
    seconds = time.perf_counter() - start
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    print(json.dumps(dict(report=report, seconds=seconds,
                          rss=rss if sys.platform == "darwin" else rss * 1024)), flush=True)
    for test in data["checks"]:
        try:
            session.call("process-batch", [test["text"], data["today"], zero], **test["limits"])
        except FormaError as err:
            assert test["error"] and test["error"] in str(err), (test["error"], err)
        else:
            assert not test["error"], test
