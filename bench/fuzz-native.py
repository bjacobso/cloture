"""Batch driver: probe and inspect always start from the empty script."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError

with Session() as session:
    results = []
    for source in json.load(sys.stdin):
        try:
            signature = session.inspect("input", source).splitlines()[-1]
            results.append(dict(type=signature, value=session.probe("input", source)))
        except FormaError as error:
            results.append(dict(error=str(error)))
    print(json.dumps(results))
