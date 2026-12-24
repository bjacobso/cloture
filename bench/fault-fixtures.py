"""Independent observations for EV-10 blind spots, outside generator scores."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
from forma import Session, FormaError


class FaultFixtures(unittest.TestCase):
    def test_observations(self):
        with Session() as s:
            for source, signature, value in [
                (r'"a\nb"', "String", r'"a\nb"'),
                (r'"a\tb"', "String", r'"a\tb"'),
                ("; 1\n2", "Int", "2"),
                ("(macro (sum x xs ...) `(reduce + ~x [~@xs])) (sum 2 3 4)", "Int", "9"),
                ("(not true)", "Bool", "false"),
                ("(count [1])", "Int", "1"),
                ("(nth [3 4] 1)", "Int", "4"),
                ("(if true 3 5)", "Int", "3"),
                ("(< 7 7)", "Bool", "false"),
                ("(- 8 2)", "Int", "6"),
                ("(reverse [1 2 3])", "(Vector Int)", "[3 2 1]"),
            ]:
                with self.subTest(source=source):
                    self.assertEqual(s.inspect("input", source), signature)
                    self.assertEqual(s.probe("input", source), value)
            with self.assertRaisesRegex(FormaError, "input:2:1: unbound"):
                s.inspect("input", "\nmissing")
            with self.assertRaisesRegex(FormaError, "expected Int, got Bool"):
                s.inspect("input", "[1 true]")

    def test_signature_only_edit(self):
        with Session() as s:
            body = "(define f [x] x)"
            s.revise("app", body)
            with self.assertRaisesRegex(FormaError, "expected Bool, got Int"):
                s.revise("app", "(signature f (-> Int Bool)) " + body)

    def test_dependencies(self):
        with Session() as s:
            f = "(define f [n] (+ n 1))"
            g = "(define g [n] (+ (f n) 2))"
            s.revise("app", f + " " + g)
            with self.assertRaisesRegex(FormaError, "unbound symbol f"):
                s.revise("app", g)
            with self.assertRaises(FormaError):
                s.revise("app", "(define f [n] false) " + g)
            self.assertIn('removed: ["g"]', s.revise("app", f))


if __name__ == "__main__":
    unittest.main()
