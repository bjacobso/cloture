"""Compare a persistent native session with fresh loads after every edit."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError


def attempt(operation):
    try:
        return operation(), None
    except FormaError as error:
        if error.diagnostic is None:
            raise
        return None, error.diagnostic


def observe(session, expr):
    return [session.inspect("query", expr), session.probe("query", expr)]


def run(sequence):
    results = []
    with Session() as live:
        for step in sequence:
            source, expr = step["source"], step["expr"]
            with Session() as clean:
                _, expected = attempt(lambda: clean.load("app", source))
                report, actual = attempt(lambda: live.revise("app", source))
                if step["kind"] == "initial" and expected is not None:
                    raise AssertionError(("valid initial program rejected", step, expected))
                if expected != actual:
                    raise AssertionError((step, expected, actual))
                if expected is None:
                    active = expr
                    oracle = observe(clean, expr)
                if observe(live, active) != oracle:
                    raise AssertionError((step, oracle, observe(live, active)))
                results.append([report, actual, oracle])
    return results


print(json.dumps([run(sequence) for sequence in json.load(sys.stdin)]))
