"""Run from the repository root after node scripts/build-native.mjs."""
import random
import json
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path("native").resolve()))
from forma import Session

entry = "examples/tests/money-days.lisp"
files = [entry] + [f"preludes/{name}.lisp" for name in ("test", "text", "days", "money")]
bundle = {"format":"forma-source/v1", "entry":"/"+entry, "preludes":[],
          "files":[{"path":"/"+path,"source":Path(path).read_text()} for path in files]}
lo, hi = -(1 << 63), (1 << 63)-1
bad = {"ok":False, "value":0}

def ok(n):
    return {"ok":True, "value":n}

epoch = date(1970, 1, 1)
def day(n):
    d = epoch + timedelta(days=n)
    return {"text":d.isoformat(), "parsed":ok(n), "weekday":d.isoweekday()}

def money(n):
    units, cents = divmod(abs(n), 100)
    return {"text":("-" if n < 0 else "") + f"{units:,}.{cents:02}", "parsed":ok(n)}

def verify(name, values, reference, size):
    for i in range(0, len(values), size):
        batch = list(values[i:i+size])
        session.compare(name, [batch], [reference(n) for n in batch])
    print(name, len(values), "passed", flush=True)

class Comparison(Session):
    """Optionally replay the exact native calls through a compiled Blood host."""
    def __init__(self):
        super().__init__()
        self.pending = []
        self.checked = 0

    def compare(self, name, args, expected):
        table = name in ("days", "amounts")
        inputs = [dict(n=n, **ref) for n, ref in zip(args[0], expected, strict=True)] if table else None
        checks = self.call(name, [inputs] if table else [*args, expected])
        assert len(checks) == (len(inputs) if table else 1)
        for i, check in enumerate(checks):
            assert check["passed"], (inputs[i] if table else args, check)
        if len(sys.argv) == 1:
            return
        if table:
            for n, result in zip(args[0], expected, strict=True):
                self.pending.append((dict(op=name, ns=[n], text=""), result))
        else:
            text = args[0] if name.startswith("read-") else ""
            ns = [] if name.startswith("read-") else args[0] if name == "total" else args
            self.pending.append((dict(op=name, ns=ns, text=text), expected))
        if len(self.pending) >= 1024:
            self.flush()

    def flush(self):
        if not self.pending:
            return
        payload = json.dumps([req for req, _ in self.pending], ensure_ascii=False)
        data = subprocess.check_output([sys.argv[1]], input=payload, text=True)
        for (req, expected), actual in zip(self.pending, json.loads(data), strict=True):
            result = {"ok":actual["ok"], "value":actual["value"]}
            if req["op"] in ("days", "amounts"):
                result = {"text":actual["text"], "parsed":result}
                if req["op"] == "days":
                    result["weekday"] = actual["weekday"]
            assert result == expected, (req, expected, result)
        self.checked += len(self.pending)
        self.pending.clear()

with Comparison() as session:
    session.project(bundle)
    for s in ["", "1", "1.2", "1.234", "1.2x", "+1.23", "1,00.00", ",123.45",
              "1,,000.00", "1.23,000", "1.2.3", "€1.234,50", " 1.23", "--1.00",
              "92233720368547758.08", "-92233720368547758.09"]:
        session.compare("read-money", [s], bad)
    session.compare("read-money", ["1234.50"], ok(123450))
    for ns, result in [([],ok(0)), ([hi,1],bad), ([lo,-1],bad), ([hi,lo],ok(-1))]:
        session.compare("total", [ns], result)
    for n in [lo, hi, -101, -1, 0, 1, 99, 101]:
        for rate in [-1,0,1,33,50,99,100,101]:
            expected = ok((abs(n)*rate+50)//100 * (-1 if n < 0 else 1)) if 0 <= rate <= 100 else bad
            session.compare("share", [n,rate], expected)
    for s in ["", "2024/10/04", "2024-1-04", "1900-02-29", "2100-02-29", "2024-04-31",
              "0000-01-01", "2024-13-01", "2024-00-01", "2024-01-00", "2024-01-0a"]:
        session.compare("read-day",[s],bad)
    session.compare("difference",[1,-1],ok(-2))
    session.compare("difference",[lo,hi],bad)
    verify("days", [-719162, -25567, -1, 0, 11016, 20000, 2932896], day, 7)
    verify("amounts", [lo, hi, -1, 0, 1, 123450], money, 3)
    rng = random.Random(42)
    verify("amounts", [rng.randint(lo,hi) for _ in range(10000)], money, 8)
    verify("days", range((date(1900,1,1)-epoch).days, (date(2101,1,1)-epoch).days), day, 32)
    session.flush()
    if session.checked:
        print("Blood library observations matched:", session.checked)
