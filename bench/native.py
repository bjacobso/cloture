"""Run from the repo root after node scripts/build-native.mjs."""
import ctypes as c
import json
import sys
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, Keyword, FormaError, _lib


class NativeSessions(unittest.TestCase):
    def test_cancel_in_flight(self):
        fib = "(define fib [n] (if (< n 2) n (+ (fib (- n 1)) (fib (- n 2)))))"
        for cap in (None, 32 << 20):
            with self.subTest(cap=cap), Session(physical_memory_bytes=cap) as s, \
                    Session() as peer, ThreadPoolExecutor(1) as pool:
                self.assertFalse(s.cancel())
                s.load("recursive", fib)
                peer.load("other", "(define fib [n] (+ n 1))")
                for operation, args in [(s.load, ("candidate", "(define staged 17) (fib 37)")),
                                        (s.call, ("fib", [37]))]:
                    pending = pool.submit(operation, *args)
                    self.assertEqual(peer.call("fib", [41]), 42)
                    deadline = time.monotonic() + 2
                    while not s.cancel():
                        self.assertFalse(pending.done())
                        self.assertLess(time.monotonic(), deadline)
                        time.sleep(0.001)
                    with self.assertRaisesRegex(FormaError, "execution cancelled") as failure:
                        pending.result(timeout=3)
                    self.assertEqual(failure.exception.diagnostic["code"], "cancelled")
                    self.assertFalse(s.cancel())
                    self.assertEqual(s.call("fib", [10]), 55)
                self.assertRaisesRegex(FormaError, "unbound symbol", s.probe, "retry", "staged")
                self.assertEqual(s.load("retry", "(define staged 42) staged"), "42")
            self.assertFalse(s.cancel())

    def test_wide_allocations(self):
        with Session() as s:
            s.load("lib", "(define add [x] (+ 40 x))")
            for key in ("memory_bytes", "temporary_bytes"):
                for value in (1 << 32, (1 << 64) - 1):
                    self.assertEqual(s.call("add", [2], **{key: value}), 42)
                self.assertRaises(ValueError, s.call, "add", [2], **{key: 1 << 64})
            self.assertRaises(ValueError, s.call, "add", [2], steps=1 << 32)
            self.assertRaisesRegex(FormaError, "memory budget", s.call, "add", [2],
                                   memory_bytes=0, temporary_bytes=1 << 32)
            self.assertRaisesRegex(FormaError, "temporary allocation", s.call, "add", [2],
                                   memory_bytes=1 << 32, temporary_bytes=0)

    def test_project(self):
        bundle = json.loads(Path("examples/shop.json").read_text())
        with Session() as session:
            self.assertEqual(session.project(bundle), "18")
            bundle["files"][1]["source"] = "(export twice) (define twice [x] (* 3 x))"
            self.assertEqual(session.project(bundle), "22")
            bundle["files"].pop(1)
            with self.assertRaisesRegex(FormaError, "cannot read"):
                session.project(bundle)
            self.assertEqual(session.call("price", [6]), 28)

    def test_revisions(self):
        cases = json.loads(Path("bench/revisions.json").read_text())
        with Session() as live:
            for source, expr, expected, report in cases:
                with Session() as clean:
                    project = isinstance(source, dict)
                    load = lambda: clean.project(source) if project else clean.load("app", source)
                    revise = lambda: live.revise_project(source) if project else live.revise("app", source)
                    if report is None:
                        with self.assertRaises(FormaError):
                            load()
                        with self.assertRaises(FormaError):
                            revise()
                    else:
                        load()
                        self.assertEqual(clean.probe("test", expr), expected)
                        actual = revise()
                        self.assertTrue(actual.startswith(report), actual)
                        if report.startswith("revision 15:"):
                            self.assertIn('removed: ["added"]', actual)
                            with self.assertRaises(FormaError):
                                live.inspect("test", "added")
                            with self.assertRaises(FormaError):
                                live.call("added", [30])
                        self.assertEqual(live.inspect("test", expr), clean.inspect("test", expr))
                    self.assertEqual(live.probe("test", expr), expected)

    def test_editor_operations(self):
        for options in ({}, {"physical_memory_bytes": 64 << 20}):
            with Session(**options) as session:
                session.load("lib", "(define base 40)")
                source = '; 😀\r\n(define answer (+ base 2)) ; ignored'
                form, = session.outline("repl", source)
                self.assertEqual(form["line"], 2)
                self.assertEqual(form["name"], "answer")
                self.assertEqual(source.encode()[form["start"]:form["end"]], b"(define answer (+ base 2))")
                self.assertEqual(session.inspect("repl", "(quot base 0)"), "Int")
                self.assertEqual(session.probe("repl", source + "\nanswer"), "42")
                with self.assertRaisesRegex(FormaError, "unbound"):
                    session.probe("repl", "answer")
                self.assertEqual(session.load("repl", "base"), "40")

    def test_expansion_trace(self):
        with Session() as session:
            session.load("lib", "(macro (inc n) `(+ ~n 1))")
            session.load("dsl", "(macro (pass x) `(inc ~x))")
            with self.assertRaises(FormaError) as caught:
                session.load("app", "(pass false)")
            lines = str(caught.exception).split("\n  expanded ")
            detail = caught.exception.diagnostic
            self.assertEqual(detail["primary"], {"path": "app", "line": 1, "column": 7})
            self.assertEqual([f["name"] for f in detail["frames"]], ["pass", "inc"])
            self.assertEqual(len(lines), 3)
            self.assertIn("app:1:7: expected Int", lines[0])
            self.assertIn('"definition":"dsl:1:1","invocation":"app:1:1"', lines[1])
            self.assertIn('"definition":"lib:1:1","invocation":"dsl:1:18","arguments":["app:1:7"]', lines[2])
            self.assertEqual(session.load("retry", "(pass 41)"), "42")

    def test_isolated_heap(self):
        for invalid in (0, -1, True, 1.5, 1 << 64):
            self.assertRaises(ValueError, Session, physical_memory_bytes=invalid)
        self.assertRaisesRegex(FormaError, "physical memory limit", Session, physical_memory_bytes=1 << 20)
        library = """(define add [x] (+ x base))
                     (define grow [n s] (if (= n 0) s (grow (- n 1) (str s s))))
                     (define big [n] (= (grow n "a") "b"))"""
        with Session(physical_memory_bytes=8 << 20) as small, Session(physical_memory_bytes=64 << 20) as peer:
            for session, value in [(small, 40), (peer, 5)]:
                session.load("base", f"(define base {value})")
                session.load("lib", library)
                self.assertGreater(session.heap_bytes, 2 << 20)
                self.assertLessEqual(session.heap_bytes, session.physical_memory_bytes)
            self.assertRaises(ValueError, small.call, "add", [2], physical_memory_bytes=64 << 20)
            candidate = "(define late 7) (big 22)"
            with ThreadPoolExecutor(max_workers=2) as pool:
                larger = pool.submit(peer.load, "large", candidate)
                smaller = pool.submit(small.load, "small", candidate)
                self.assertRaisesRegex(FormaError, "Physical memory limit exhausted", smaller.result)
                self.assertEqual(larger.result(), "false")
            self.assertRaisesRegex(FormaError, "unbound symbol", small.load, "verify", "late")
            self.assertEqual(small.load("retry", "(define late 2) (add late)"), "42")
            for _ in range(3):
                self.assertRaisesRegex(FormaError, "Physical memory limit exhausted", small.call, "big", [22])
                self.assertEqual(small.load("check", "(add late)"), "42")
                self.assertEqual(peer.load("check", "(add late)"), "12")
                self.assertLessEqual(small.heap_bytes, 8 << 20)
            self.assertRaisesRegex(FormaError, "Physical memory limit exhausted",
                                   small.load, "syntax", "[" + "1 " * 20000 + "]")
            self.assertEqual(small.call("add", [2]), 42)
            small.close()
            self.assertEqual(small.heap_bytes, 0)
            self.assertEqual(peer.call("add", [2]), 7)

    def test_isolated_retention_and_history(self):
        for kind, expected in [("retained", "Physical memory"), ("comments", "recovery log")]:
            with self.subTest(kind=kind), Session(physical_memory_bytes=8 << 20) as s:
                s.load("lib", "(define id [x] x)")
                with self.assertRaisesRegex(FormaError, expected):
                    for i in range(100):
                        source = (";" + "x" * 131072 if kind == "comments"
                                  else f'(define k{i} "{"x" * 65536}")')
                        s.load(kind, source)
                self.assertGreater(i, 0)
                self.assertFalse(s.disposed)
                self.assertLessEqual(s.heap_bytes, 8 << 20)
                self.assertEqual(s.call("id", [42]), 42)

    def test_independent_concurrent_sessions(self):
        with Session() as a, Session() as b:
            self.assertEqual(a.version, "forma-session/v1")
            for session, base in [(a, 40), (b, 5)]:
                self.assertEqual(session.load("lib", f"(define base {base})"), "")
                session.load("app", "(define add [x] (+ base x))")
            a.load("more", "(define twice [x] (add (add x)))")
            self.assertRaisesRegex(FormaError, "unknown script function", b.call, "twice", [1])

            def invoke(i):
                return (a if i % 2 else b).call("add", [i])

            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertEqual(list(pool.map(invoke, range(1000))),
                                 [i + (40 if i % 2 else 5) for i in range(1000)])
            a.close()
            a.close()
            self.assertTrue(a.disposed)
            self.assertRaisesRegex(FormaError, "disposed", a.call, "add", [1])
            self.assertRaisesRegex(FormaError, "disposed", a.load, "lib", "1")
            self.assertEqual(b.call("add", [2]), 7)
        self.assertTrue(b.disposed)

    def test_transactional_retry(self):
        with Session() as s:
            s.load("lib", "(define add [x] (+ 40 x))")
            for expr, limits, message in [
                ("(", {}, "unclosed form"), ("unknown", {}, "unbound symbol"),
                ("(quot 1 0)", {}, "zero"), ("x", dict(parse_nodes=4), "parser node"),
                ("x", dict(lower_steps=9), "lowering step"), ("x", dict(expand_steps=1), "macro expansion step"),
                ("x", dict(solver_steps=5), "solver step"),
                ("x", dict(temporary_bytes=1600), "temporary allocation"),
                ("x", dict(check_steps=7), "checker step"), ("x", dict(steps=2), "execution step"),
                ("x", dict(memory_bytes=80), "memory budget"), ("x", dict(output_bytes=0), "output budget"),
            ]:
                with self.subTest(message=message), self.assertRaisesRegex(FormaError, message) as err:
                    s.load("bad", "(define x 2) " + expr, **limits)
                self.assertEqual(err.exception.operation, "load")
                self.assertRaisesRegex(FormaError, "unbound symbol", s.load, "inspect", "x")
                self.assertEqual(s.call("add", [2]), 42)
            self.assertEqual(s.load("retry", "(define x 2) (add x)"), "42")
            self.assertRaisesRegex(FormaError, "duplicate definition", s.load, "bad", "(define x 90)")
            self.assertEqual(s.load("inspect", "x"), "2")

    def test_data_and_call_recovery(self):
        with Session() as s:
            s.load("profile", Path("examples/profile.lisp").read_text())
            self.assertEqual(s.call("active-names", [[dict(name="Ada", active=True),
                                                       dict(name="Bo", active=False)]]), ["Ada"])
            self.assertRaisesRegex(FormaError, "field", s.call, "display-name", [{}])
            s.load("lib", "(define echo [x] x)")
            data = dict(name='東京 👋\n") (define hacked 1) ("', numbers=[-(1 << 63), (1 << 63)-1],
                        nested=[dict(v=True), dict(v=False)], mark=Keyword(":ok"), nil=None, f=3.0)
            returned = s.call("echo", [data])
            self.assertEqual(returned, data)
            self.assertIsInstance(returned["f"], float)
            self.assertRaisesRegex(FormaError, "unbound symbol", s.load, "inspect", "hacked")
            self.assertRaises(ValueError, s.call, "echo", [1 << 63])
            self.assertRaises(ValueError, s.call, "echo", [float("nan")])
            self.assertRaises(ValueError, s.call, "echo", [1], depth=129)
            self.assertRaisesRegex(FormaError, "1 MiB", s.call, "echo", ["z" * (1 << 20)])
            self.assertRaisesRegex(FormaError, "checker step", s.call, "echo", [1], check_steps=0)
            self.assertRaisesRegex(FormaError, "solver step", s.call, "echo", [1], solver_steps=9)
            self.assertEqual(s.call("echo", [1], solver_steps=10), 1)
            self.assertRaisesRegex(FormaError, "response encoding", s.call, "echo", ["a" * 2000], temporary_bytes=5000)
            self.assertEqual(s.call("echo", [42]), 42)
            self.assertEqual(s.call("echo", [42]), 42)
            s.load("service", "(service Lookup (: read (-> Int (Effect Int)))) (define fetch [x] (Lookup.read x))")
            self.assertRaisesRegex(FormaError, "missing grant", s.call, "fetch", [1])

    def test_close_suspended_worker(self):
        with Session() as session:
            session.load("test", "(define id [x] x)")
            message = json.dumps(dict(op="debug", name="id", source="test:1:16",
                                      args=["i42"], limits=[100, 0, 128, 4096, 128, 10, 128, 100])).encode()
            reply, size = c.c_void_p(), c.c_size_t()
            self.assertEqual(_lib.forma_v1_request(session._handle, message, len(message),
                                                   c.byref(reply), c.byref(size)), 7)
            self.assertIn("sF#debug", json.loads(c.string_at(reply, size.value)))
        self.assertTrue(session.disposed)

    def test_abi_errors_and_lifetime(self):
        for _ in range(20):
            handle = c.c_void_p(_lib.forma_v1_open())
            self.assertTrue(handle)
            p, n = c.c_void_p(), c.c_size_t()
            try:
                def send(msg):
                    return _lib.forma_v1_request(handle, msg, len(msg), c.byref(p), c.byref(n))
                self.assertEqual(send(b""), 2)
                self.assertEqual(send(b"{"), 1)
                self.assertIn(b"invalid request", c.string_at(p, n.value))
                self.assertEqual(send(b'{"op":"load","name":"lib","source":"42","args":[],'
                                      b'"limits":[10,0,128,4096,128,10,128,100,1]}'), 1)
                self.assertIn(b"invalid limits", c.string_at(p, n.value))
                # Existing eight-counter clients keep their original wire layout.
                self.assertEqual(send(b'{"op":"load","name":"lib","source":"42","args":[],'
                                      b'"limits":[10,0,128,4096,128,10,128,100]}'), 0)
                self.assertEqual(c.string_at(p, n.value), b"42")
                self.assertEqual(send(b'{"op":"load","name":"lib","source":"42","args":[],'
                                      b'"limits":[10,0,128,4096,128,10,128,100,2,1]}'), 0)
                self.assertEqual(c.string_at(p, n.value), b"42")
                self.assertEqual(send(b'{"op":"load","name":"lib","source":"42","args":[],'
                                      b'"limits":[10,0,128,4096,128,10,128,100,2,1,4]}'), 0)
                self.assertEqual(c.string_at(p, n.value), b"42")
            finally:
                _lib.forma_v1_close(c.byref(handle))
            self.assertFalse(handle)
            _lib.forma_v1_close(c.byref(handle))
            self.assertEqual(send(b"{}"), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
