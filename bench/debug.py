"""Native peer of debug.mjs. The callback holds the interpreter at the site."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError

request = json.load(sys.stdin)
frames = []
with Session() as session:
    session.project(request["bundle"])
    args = [request["model"]]
    reference = session.call("view", args)

    def inspect(frame):
        frames.append(frame)
        try:
            session.call("init")
        except FormaError as error:
            assert "busy" in str(error)
        else:
            raise AssertionError("allowed a call while paused")

    view = session.debug("view", args, request["at"], inspect)
    assert len(frames) == 1 and view == reference

    def fail(frame):
        raise RuntimeError("callback failed")

    try:
        session.debug("view", args, request["at"], fail)
    except RuntimeError as error:
        assert str(error) == "callback failed"
    else:
        raise AssertionError("missing callback error")
    assert session.call("view", args) == reference
    print(json.dumps(dict(frame=frames[0], view=view)))
