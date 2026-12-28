"""Independent Forma draft interpreter. Python stdlib only."""
import hashlib
import math
import posixpath
from decimal import Decimal
import json
import re
import sys
import zlib
from collections import Counter
from dataclasses import dataclass, replace


@dataclass
class Node:
    token: str
    at: tuple
    children: tuple = ()
    written: tuple = ()
    trace: tuple = ()
    template_free: bool = False

    @property
    def head(self):
        return self.children[0].token if self.token == "(" and self.children else ""

    @property
    def origin(self):
        return self.written or self.at


class Rejection(Exception):
    def __init__(self, n, code, phase="check"):
        self.result = dict(phase=phase, code=code, at=n.at)
        self.trace = n.trace


def read(source):
    tokens = []
    for m in re.finditer(r''';[^\n]*|"(?:\\.|[^"\\\r\n])*"|~@|[()\[\]{}'`~]|[^\s;()\[\]{}"'`~]+|"''', source):
        text = m.group()
        if text.startswith(";"):
            continue
        prefix = source[:m.start()]
        col = len(prefix.rsplit("\n", 1)[-1].encode()) + 1
        tokens.append(Node(text, (prefix.count("\n") + 1, col)))
    tokens.reverse()
    closers = {"(": ")", "[": "]", "{": "}"}

    def parse():
        n = tokens.pop()
        prefix = {"'": "quote", "`": "quasiquote", "~": "unquote", "~@": "unquote-splicing"}
        if n.token in prefix:
            if not tokens:
                raise Rejection(n, "unclosed", "read")
            return Node("(", n.at, (Node(prefix[n.token], n.at), parse()))
        if n.token in closers:
            children = []
            while tokens and tokens[-1].token != closers[n.token]:
                children.append(parse())
            if not tokens:
                raise Rejection(n, "unclosed", "read")
            tokens.pop()
            n.children = tuple(children)
        elif n.token in closers.values() or n.token == '"':
            raise Rejection(n, "unclosed", "read")
        return n

    program = []
    while tokens:
        program.append(parse())
    return program


def syntax(n):
    if n.token in ("(", "[", "{"):
        return n.token + " ".join(map(syntax, n.children)) + {"(": ")", "[": "]", "{": "}"}[n.token]
    return n.token


class SymbolValue(str):
    """A keyword or primitive prints without string delimiters."""


class Quoted(str):
    """Printed syntax is distinct from the primitive with the same spelling."""


def literal(s):
    if s.startswith('"'):
        return "String", json.loads(s)
    if s in ("true", "false"):
        return "Bool", s == "true"
    if s == "nil":
        return "Unit", None
    if re.fullmatch("-?[0-9]+", s):
        return "Int", int(s)
    if s.startswith(":"):
        return s, SymbolValue(s)


def call(site, op, *args):
    return Node("(", site.at, (Node(op, site.at, trace=site.trace), *args), trace=site.trace)


def data_node(value, site):
    if isinstance(value, Node):
        return value
    if isinstance(value, list):
        return Node("[", site.at, tuple(data_node(x, site) for x in value), trace=site.trace)
    if isinstance(value, dict):
        pairs = [(Node(":"+k, site.at), data_node(v, site)) for k, v in value.items()]
        return Node("{", site.at, tuple(x for pair in pairs for x in pair), trace=site.trace)
    return Node(display(value), site.at, trace=site.trace)


def validate_helper(n, depth=0, container=False):
    if n.head in ("quasiquote", "unquote", "unquote-splicing"):
        if len(n.children) != 2:
            raise Rejection(n, "quote-arity")
        if n.head != "quasiquote" and not depth:
            raise Rejection(n, "unquote-outside")
        if n.head == "unquote-splicing" and depth == 1 and not container:
            raise Rejection(n, "splice-context")
        validate_helper(n.children[1], depth + (1 if n.head == "quasiquote" else -1))
        return
    if not depth and n.head in EFFECTS | {"service", "error"}:
        raise Rejection(n, "forbidden-computation")
    for x in n.children:
        validate_helper(x, depth, True)


class Expander:
    def __init__(self):
        self.macros = {}
        self.helpers = {}
        self.types = primitives()
        self.log = []
        self.depth = 0
        self.serial = 0

    def compute(self, expr, slots, site):
        validate_helper(expr)

        def substitute(x):
            if x.head == "syntax":
                if len(x.children) != 2 or x.children[1].token not in slots:
                    raise Rejection(x, "syntax-slot")
                arg = slots[x.children[1].token]
                return call(arg, "syntax", arg)
            if x.token in slots:
                arg = slots[x.token]
                if not literal_tree(arg):
                    raise Rejection(arg, "literal-required")
                return arg
            return replace(x, children=tuple(map(substitute, x.children)))

        tree = substitute(expr)
        if not self.unchecked:
            infer(tree, self.types)
        return data_node(evaluate(tree, {**self.helpers, "@site": site}), site)

    def quote(self, n, site, env, depth=1, helper=False, renames=None):
        renames = renames or {}
        if depth == 1 and n.head == "unquote":
            x = n.children[1]
            if helper:
                return data_node(evaluate(x, env), site)
            if x.head == "syntax-site":
                if len(x.children) != 1:
                    raise Rejection(x, "syntax-site-arity")
                return data_node(f"input:{site.at[0]}:{site.at[1]}", site)
            if x.head == "compute":
                return self.compute(x.children[1], env, site)
            if x.token not in env:
                raise Rejection(x, "syntax-slot")
            return env[x.token]
        if n.head in ("unquote", "unquote-splicing"):
            depth -= 1
        elif n.head == "quasiquote":
            depth += 1
        name, dot, path = n.token.partition(".")
        gen = replace(n, at=site.at, written=n.origin, trace=site.trace,
                      token=renames.get(name, name) + dot + path,
                      template_free=name not in renames and depth == 1)
        def recur(x):
            return self.quote(x, site, env, depth, helper, renames)
        if n.head == "fn" and depth == 1:
            renames = renames.copy()
            _, params, body = n.children
            for key in params.children:
                if key.token != "&":
                    self.serial += 1
                    renames[key.token] = f"@local{self.serial}"
            return call(site, "fn", recur(params), recur(body))
        if n.head == "let" and depth == 1:
            renames = renames.copy()
            pairs = n.children[1].children
            bindings = []
            for key, val in zip(pairs[::2], pairs[1::2]):
                rhs = recur(val)
                self.serial += 1
                renames[key.token] = f"@local{self.serial}"
                bindings.extend((recur(key), rhs))
            return call(site, "let", Node("[", site.at, tuple(bindings)), recur(n.children[2]))
        out = []
        for x in n.children:
            if x.head == "unquote-splicing" and depth == 1:
                operand = x.children[1]
                values = evaluate(operand, env) if helper else env[operand.token]
                if not isinstance(values, (list, tuple)):
                    raise Rejection(values if isinstance(values, Node) else site, "mismatch")
                out.extend(values)
            else:
                out.append(recur(x))
        return replace(gen, children=tuple(out))

    def expand(self, n):
        if n.head in ("quote", "macro", "form", "declarations", "define-for-syntax"):
            return n
        if n.head not in self.macros:
            return replace(n, children=tuple(map(self.expand, n.children)))
        decl = self.macros[n.head]
        _, header, *body = decl.children
        params = [p.token for p in header.children[1:]]
        args = n.children[1:]
        frame = dict(name=n.head, definition=decl.origin, invocation=n.origin,
                     arguments=[a.origin for a in args])
        self.log.append(frame)
        chain = decl.trace + tuple(f for f in n.trace if all(f is not g for g in decl.trace)) + (frame,)
        site = replace(n, trace=chain)

        def attach(x):
            return replace(x, trace=chain, children=tuple(map(attach, x.children)))
        args = tuple(map(attach, args))
        rest = params and params[-1] == "..."
        fixed = len(params) - (2 if rest else 0)
        if len(args) < fixed or (not rest and len(args) != fixed):
            raise Rejection(site, "macro-arity")
        slots = dict(zip(params, args))
        if rest:
            slots[params[-2]] = args[fixed:]
        try:
            if body[0].token == ":types":
                _, types, _, result, builder = body
                pairs = types.children
                annotations = {k.token[1:]: v for k, v in zip(pairs[::2], pairs[1::2])}
                bindings = []
                symbol = None
                for key, arg in slots.items():
                    ty = annotations[key]
                    if ty.token == "Symbol":
                        symbol = arg
                        value = Node(json.dumps(arg.token), arg.at)
                    else:
                        value = call(arg, ":", self.expand(arg), ty)
                    bindings.extend((Node(key, arg.at), value))
                expr = call(site, ":", call(site, "let", Node("[", site.at, tuple(bindings)), builder), result)
                return call(site, "define", symbol, expr) if symbol and decl.head == "form" else expr
            tree = self.quote(body[0].children[1], site, slots)
            return self.expand(tree)
        except Rejection as error:
            if not error.trace:
                error.trace = chain
            raise

    def program(self, roots):
        todo = list(reversed(roots))
        out = []
        while todo:
            n = todo.pop()
            if n.head == "define-for-syntax":
                _, name, params, body = n.children
                validate_helper(body)
                if not self.unchecked:
                    self.types[name.token] = (Var(), set())
                    t = function(params, body, self.types)
                    unify(self.types.pop(name.token)[0], t, body)
                    bind(self.types, name.token, t)
                self.helpers[name.token] = Closure(tuple(x.token for x in params.children), body, self.helpers)
            elif n.head in ("form", "macro"):
                self.macros[n.children[1].children[0].token] = n
                if n.children[2].token == ":types":
                    # Validate the builder at definition time even if it has
                    # no callers. The checker sees it in declaration order.
                    out.append(n)
            elif n.head == "declarations":
                todo.extend(reversed(n.children[1:]))
            else:
                expanded = self.expand(n)
                if expanded.head in ("declarations", "macro", "form", "define-for-syntax"):
                    todo.append(expanded)
                else:
                    out.append(expanded)
        return out


def literal_tree(n):
    return bool(literal(n.token)) or n.token in ("[", "{") and all(map(literal_tree, n.children))


class Var:
    link = None


def root(t):
    while isinstance(t, Var) and t.link is not None:
        t = t.link
    return t


def free(t):
    t = root(t)
    if isinstance(t, Var):
        return {t}
    return set().union(*(free(x) for x in t)) if isinstance(t, tuple) else set()


def freshen(t, replacements):
    t = root(t)
    if isinstance(t, tuple):
        return tuple(freshen(x, replacements) for x in t)
    return replacements.get(t, t)


def bind(env, key, t):
    fixed = set().union(*(free(other) - quantified for other, quantified in env.values()))
    env[key] = (t, free(t) - fixed)


def lookup(env, n, name):
    if name not in env:
        raise Rejection(n, "unbound")
    t, quantified = env[name]
    return freshen(t, {x: Var() for x in quantified})


def unify(a, b, n):
    a, b = root(a), root(b)
    if a == b:
        return
    if isinstance(a, Var):
        if a in free(b):
            raise Rejection(n, "infinite-type")
        a.link = b
        return
    if isinstance(b, Var):
        return unify(b, a, n)
    if not isinstance(a, tuple) or not isinstance(b, tuple):
        raise Rejection(n, "mismatch")
    unify(a[0], b[0], n)
    if a[0] == "row":
        left, right = dict(a[1]), dict(b[1])
        for key in left.keys() & right.keys():
            unify(left[key], right[key], n)
        x = tuple((k, v) for k, v in left.items() if k not in right)
        y = tuple((k, v) for k, v in right.items() if k not in left)
        if x and root(b[2]) == "closed" or y and root(a[2]) == "closed":
            raise Rejection(n, "missing-field")
        if not x and not y:
            return unify(a[2], b[2], n)
        tail = Var()
        unify(a[2], ("row", y, tail) if y else tail, n)
        unify(b[2], ("row", x, tail) if x else tail, n)
        return
    if len(a) != len(b):
        raise Rejection(n, "mismatch")
    for left, right in zip(a[1:], b[1:]):
        unify(left, right, n)


def arrow(*types):
    return ("->", *types)


def vector(t):
    return ("Vector", t)


def field(t, key, site, replacement=None):
    current = root(t)
    if replacement is not None and isinstance(current, tuple) and current[0] == "row":
        fields = dict(current[1])
        if current[2] == "closed" or key in fields:
            fields[key] = replacement
            return ("row", tuple(fields.items()), current[2])
    old, tail = Var(), Var()
    unify(("row", ((key, old),), tail), t, site)
    return old if replacement is None else ("row", ((key, replacement),), tail)


def primitives():
    a, b = Var(), Var()
    types = {op: arrow("Int", "Int", "Int") for op in ("+", "-", "*", "quot")}
    types.update({op: arrow("Int", "Int", "Bool") for op in ("<", ">", "<=", ">=")})
    types.update({"=": arrow(a, a, "Bool"), "not": arrow("Bool", "Bool"),
                  "conj": arrow(vector(a), a, vector(a)), "count": arrow(vector(a), "Int"),
                  "nth": arrow(vector(a), "Int", a), "first": arrow(vector(a), a),
                  "reverse": arrow(vector(a), vector(a)),
                  "text-chars": arrow("String", vector("String")),
                  "text-concat": arrow(vector("String"), "String"),
                  "scalar-code": arrow("String", "Int"), "scalar-text": arrow("Int", "String"),
                  "sha256": arrow("String", "String"),
                  "sha256-bytes": arrow(vector("Int"), ("Optional", "String")),
                  "inflate-raw": arrow("Int", vector("Int"), ("Optional", vector("Int"))),
                  "crc32": arrow(vector("Int"), ("Optional", "Int")),
                  "canonical-number?": arrow("String", "Bool"),
                  "syntax-kind": arrow("Tree", "String"), "syntax-token": arrow("Tree", "String"),
                  "syntax-children": arrow("Tree", vector("Tree")),
                  "syntax-error": arrow("Tree", "String", a),
                  "nullable-or": arrow(("Nullable", a), a, a),
                  "map": arrow(arrow(a, b), vector(a), vector(b)),
                  "filter": arrow(arrow(a, "Bool"), vector(a), vector(a)),
                  "reduce": arrow(arrow(b, a, b), b, vector(a), b)})
    return {op: (t, free(t)) for op, t in types.items()}


EFFECTS = {"run-effect", "provide", "succeed", "effect", "await", "fail", "catch", "with-resource"}


@dataclass
class Tagged:
    name: str
    values: list


def outer(t):
    t = root(t)
    return root(t[0]) if isinstance(t, tuple) else t


def declare_type(n, env):
    _, header, cases = n.children
    family = header.head or header.token
    params = header.children[1:]
    if cases.head != "Tagged":
        aliases[family] = (tuple(p.token for p in params), cases)
        return
    families[family] = len(params)
    for case in cases.children[1:]:
        name = case.head or case.token
        fields = list(case.children[1:])
        variables = {}
        result = header
        if len(fields) >= 2 and fields[-2].token == ":returns":
            result = fields[-1]
            fields = fields[:-2]
        signature = arrow(*(annotation(f, variables) for f in fields), annotation(result, variables))
        if outer(signature[-1]) != family:
            raise Rejection(case, "mismatch")
        constructors[name] = signature
        env[name] = signature, free(signature)


def infer_match(n, args, env, expected):
    subject = root(infer(args[0], env))
    arms = list(zip(args[1::2], args[2::2]))
    if isinstance(subject, Var):
        first = arms[0][0]
        sample = constructors[first.head or first.token][-1]
        family = outer(sample)
        subject.link = (family, *(Var() for _ in range(families[family]))) if families[family] else family
        subject = root(subject)
    # A new unification context per constructor prevents sibling refinements
    # from leaking back into the subject or the declared result.
    reachable = {}
    for name, signature in constructors.items():
        if outer(signature[-1]) != outer(subject):
            continue
        local = {v: Var() for v in free(subject)}
        hidden = free(signature) - free(signature[-1])
        witnesses = {v: object() for v in hidden}
        specific = freshen(signature, {**{v: Var() for v in free(signature)}, **witnesses})
        try:
            unify(specific[-1], freshen(subject, local), n)
        except Rejection:
            continue
        reachable[name] = (local, specific[1:-1], set(witnesses.values()))
    result = expected if expected is not None else Var()
    used = set()
    for pattern, body in arms:
        key = pattern.head or pattern.token
        if key in used or "_" in used or key == "_" and used == set(reachable):
            raise Rejection(pattern, "duplicate-case")
        used.add(key)
        if key != "_" and key not in reachable:
            raise Rejection(pattern, "impossible-case")
        local, payload, hidden = reachable.get(key, ({}, (), set()))
        if len(pattern.children[1:]) != len(payload):
            raise Rejection(pattern, "mismatch")
        # Ordinary (unindexed) payloads retain their original parameters.
        if key != "_" and len(free(constructors[key][-1])) == families[outer(subject)]:
            unify(freshen(subject, local), subject, pattern)
        scope = {k: (freshen(t, local), q) for k, (t, q) in env.items()}
        for p, t in zip(pattern.children[1:], payload):
            scope[p.token] = t, set()
        branch = infer(body, scope)

        def escapes(t):
            t = root(t)
            return any(map(escapes, t)) if isinstance(t, tuple) else t in hidden

        if hidden and (escapes(branch) or any(escapes(scope[k][0]) for k in env)):
            raise Rejection(body, "existential-escape")
        unify(freshen(result, local), branch, body)
    if "_" not in used and used != set(reachable):
        raise Rejection(n.children[0], "missing-case")
    return result


@dataclass(frozen=True)
class Rigid:
    name: str


@dataclass
class Method:
    name: str
    label: str
    positions: tuple
    qualified: tuple


def declare_class(n, env):
    _, header, *sigs = n.children
    label = header.head
    params = header.children[1:]
    classes[label] = (params, [])
    for sig in sigs:
        _, name, spec = sig.children
        variables = {}
        signature = annotation(spec, variables)
        positions, targets = [], []
        for p in params:
            variable = variables[p.head or p.token]
            targets.append(variable)
            positions.append(next(i for i, t in enumerate(signature[1:-1])
                                  if outer(t) == variable))
        qualified = ("qualified", signature, ((label, *targets),))
        methods[name.token] = Method(name.token, label, tuple(positions), qualified)
        env[name.token] = qualified, free(qualified)


def declare_instance(n, env, *, unchecked=False):
    _, head, *definitions = n.children
    params, rules = classes[head.head]
    if len(head.children)-1 != len(params):
        raise Rejection(n, "invalid-instance-pattern")
    counts = Counter()
    variables = {}

    def pattern(x, higher=False):
        key = x.head or x.token
        if key[0].islower() and not x.children:
            counts[key] += 1
            return variables.setdefault(key, Rigid(key))
        arity = families.get(key)
        if arity is None or arity != (1 if higher else len(x.children[1:])):
            raise Rejection(n, "invalid-instance-pattern")
        return (key, *map(pattern, x.children[1:])) if x.children else key

    targets = tuple(pattern(x, bool(p.head)) for x, p in zip(head.children[1:], params))
    keys = tuple(None if isinstance(t, Rigid) else outer(t) for t in targets)
    if not any(keys):
        raise Rejection(n, "invalid-instance-pattern")
    for previous, *_ in rules:
        if all(a is None or b is None or a == b for a, b in zip(keys, previous)):
            raise Rejection(n, "ambiguous-instance")
    given = []
    if definitions[0].token == ":where":
        _, predicates, *definitions = definitions
        for pred in predicates.children:
            args = pred.children[1:]
            if pred.head not in classes or len(args) != len(classes[pred.head][0]):
                raise Rejection(n, "invalid-prerequisite")
            for x in args:
                if x.children:
                    raise Rejection(x, "invalid-prerequisite")
                if x.token not in variables:
                    raise Rejection(x, "ambiguous-instance")
            if Counter(x.token for x in args) - counts:
                raise Rejection(n, "invalid-prerequisite")
            given.append((pred.head, *(variables[x.token] for x in args)))
    impl = {}
    for definition in definitions:
        _, name, parameters, body = definition.children
        if unchecked:
            impl[name.token] = (parameters, body)
            continue
        _, sig, (pred,) = methods[name.token].qualified
        replacements = {v: Rigid(f"@{i}") for i, v in enumerate(free(sig))}
        replacements.update(zip(pred[1:], targets))
        expected = freshen(sig, replacements)
        evidence.extend(given)
        try:
            actual = function(parameters, body, env, expected)
            unify(expected, actual, definition)
        except Rejection as error:
            raise Rejection(definition, error.result["code"]) from error
        finally:
            evidence.clear()
        impl[name.token] = (parameters, body)
    rules.append((keys, targets, given, impl))


class Undetermined(Exception):
    """Instance selection needs more information from the caller."""


def resolve(predicate, site):
    label, *args = freshen(predicate, {})
    if (label, *args) in evidence:
        return
    if any(isinstance(outer(t), Var) for t in args):
        raise Undetermined
    if any(isinstance(t, Rigid) for t in args):
        raise Rejection(site, "missing-constraint")
    bindings = {}

    def compare(pattern, actual):
        if isinstance(pattern, Rigid):
            unify(bindings.setdefault(pattern, actual), actual, site)
        elif isinstance(outer(actual), Var):
            raise Undetermined
        elif outer(pattern) != outer(actual):
            raise Rejection(site, "missing-instance")
        elif isinstance(pattern, tuple):
            for part, value in zip(pattern[1:], actual[1:]):
                compare(part, value)

    for keys, targets, given, _ in classes[label][1]:
        if all(k is None or k == outer(a) for k, a in zip(keys, args)):
            for t, arg in zip(targets, args):
                compare(t, arg)
            if free(tuple(args)):
                raise Undetermined
            for requirement in given:
                resolve(freshen(requirement, bindings), site)
            return
    raise Rejection(site, "missing-instance")


def runtime_type(value):
    if isinstance(value, Tagged):
        return outer(constructors[value.name][-1])
    return {bool: "Bool", int: "Int", str: "String", list: "Vector", type(None): "Unit"}[type(value)]


def dispatch(method, env):
    def invoke(args, site):
        actual = [runtime_type(args[i]) for i in method.positions]
        for keys, _, _, implementations in classes[method.label][1]:
            if all(k is None or k == a for k, a in zip(keys, actual)):
                params, body = implementations[method.name]
                return apply(Closure(tuple(p.token for p in params.children), body, env), args, site)
        raise Rejection(site, "missing-instance", "run")
    return invoke


def effect(success, errors=(), needs=()):
    return ("Effect", success, frozenset(errors), frozenset(needs))


def infer_effect(op, n, args, env):
    def action(x, scope=env):
        t = root(infer(x, scope))
        if outer(t) != "Effect":
            raise Rejection(x, "mismatch")
        return t

    if op == "succeed":
        return effect(infer(args[0], env))
    if op == "fail":
        return effect(Var(), [outer(infer(args[0], env))])
    if op == "effect":
        rows = [set(), set()]
        awaits.append(rows)
        try:
            return effect(infer(args[0], env), *rows)
        finally:
            awaits.pop()
    if op == "with-resource":
        key, acquire, release = args[0].children
        a = action(acquire)
        scope = {**env, key.token: (a[1], set())}
        body, cleanup = action(args[1], scope), action(release, scope)
        unify(cleanup[1], "Unit", release)
        return effect(body[1], a[2] | body[2] | cleanup[2], a[3] | body[3] | cleanup[3])
    if op == "provide":
        t = action(args[1])
        pairs = args[0].children
        needs = set(t[3])
        for key, handler in zip(pairs[::2], pairs[1::2]):
            name = key.token[1:]
            declared = lookup(env, key, name)
            unify(arrow(*declared[1:-1], declared[-1][1]), infer(handler, env), args[0])
            needs.discard(name)
        return effect(t[1], t[2], needs)
    t = action(args[0])
    if op == "catch":
        label, name = args[1].children
        recovery = action(args[2], {**env, name.token: (label.token, set())})
        unify(t[1], recovery[1], args[2])
        return effect(t[1], (t[2] - {label.token}) | recovery[2], t[3] | recovery[3])
    if op == "await" and awaits:
        for row, labels in zip(awaits[-1], t[2:]):
            row.update(labels)
    elif t[2] or t[3] or op == "await":
        raise Rejection(n, "unresolved-effects")
    return t[1]


@dataclass
class Action:
    run: object


class Failure(Exception):
    def __init__(self, value):
        self.value = value


def evaluate_effect(op, args, env):
    if op == "run-effect":
        return evaluate(args[0], env).run({})
    if op == "await":
        return evaluate(args[0], env).run(env["@providers"])
    if op == "effect":
        return Action(lambda providers: evaluate(args[0], {**env, "@providers": providers}))
    if op == "provide":
        providers, task = (evaluate(x, env) for x in args)
        return Action(lambda outer: task.run({**outer, **providers}))
    if op == "with-resource":
        key, acquire, release = args[0].children
        start = evaluate(acquire, env)

        def run(providers):
            scope = {**env, key.token: start.run(providers)}
            try:
                result = evaluate(args[1], scope).run(providers)
            except Failure:
                try:
                    evaluate(release, scope).run(providers)
                except Failure:
                    pass
                raise
            evaluate(release, scope).run(providers)
            return result
        return Action(run)
    value = evaluate(args[0], env)
    if op == "catch":
        label, name = args[1].children

        def recover(providers):
            try:
                return value.run(providers)
            except Failure as e:
                if e.value.name != label.token:
                    raise
                return evaluate(args[2], {**env, name.token: e.value}).run(providers)
        return Action(recover)

    def finish(providers):
        if op == "fail":
            raise Failure(value)
        return value
    return Action(finish)


def function(params, body, env, expected=None):
    scope = env.copy()
    if expected is not None and (outer(expected) != "->" or len(expected) != len(params.children)+2):
        raise Rejection(body, "mismatch")
    types = []
    rest = False
    for p in params.children:
        if p.token == "&":
            rest = True
            continue
        v = expected[len(types)+1] if expected else Var()
        types.append(v)
        scope[p.token] = (vector(v) if rest else v, set())
    result = infer(body, scope, expected[-1] if expected else None)
    return ("rest" if rest else "->", *types, result)


def infer(n, env, expected=None):
    s, xs = n.token, n.children
    if literal(s):
        return literal(s)[0]
    if s == "[":
        item = Var()
        for x in xs:
            unify(item, infer(x, env), x)
        return vector(item)
    if s == "{":
        return ("row", tuple((k.token[1:], infer(v, env)) for k, v in zip(xs[::2], xs[1::2])), "closed")
    if s != "(":
        if n.template_free:
            env = expander.global_types
        if s in env:
            return lookup(env, n, s)
        name, *path = s.split(".")
        t = lookup(env, n, name)
        for key in path:
            t = field(t, key, n)
        return t
    op, *args = xs
    if op.token == "match":
        return infer_match(n, args, env, expected)
    if op.token in EFFECTS:
        return infer_effect(op.token, n, args, env)
    if op.token in ("syntax", "quasiquote"):
        return "Tree"
    if op.token == "str":
        for arg in args:
            infer(arg, env)
        return "String"
    if op.token == ":":
        want = annotation(args[1])
        actual = infer(args[0], env)
        if isinstance(want, tuple) and want[0] == "Nullable":
            if actual != "Unit":
                unify(want[1], actual, args[0])
        elif isinstance(want, tuple) and want[0] == "row" and args[0].token == "{":
            supplied = dict(actual[1])
            if supplied.keys() - dict(want[1]).keys():
                raise Rejection(args[0], "mismatch")
            for key, ty in want[1]:
                optional = isinstance(ty, tuple) and ty[0] == "Optional"
                if key not in supplied:
                    if optional:
                        continue
                    raise Rejection(args[0], "mismatch")
                got = root(supplied[key])
                if optional and not (isinstance(got, tuple) and got[0] == "Optional"):
                    ty = ty[1]
                unify(ty, got, args[0])
        else:
            unify(want, actual, args[0])
        return want
    if op.token == "quote":
        return "Syntax"
    if op.token == "if":
        unify("Bool", infer(args[0], env), args[0])
        yes = infer(args[1], env)
        unify(yes, infer(args[2], env), args[2])
        return yes
    if op.token == "fn":
        return function(*args, env)
    if op.token == "let":
        scope = env.copy()
        pairs = args[0].children
        for key, value in zip(pairs[::2], pairs[1::2]):
            bind(scope, key.token, infer(value, scope))
        return infer(args[1], scope)
    if op.token in ("get", "assoc"):
        t = infer(args[0], env)
        return field(t, args[1].token[1:], args[0], infer(args[2], env) if len(args) == 3 else None)
    f = root(infer(op, env))
    predicates = ()
    if outer(f) == "qualified":
        _, f, predicates = f
    if isinstance(f, Var):
        unify(f, arrow(*(Var() for _ in range(len(args)+1))), op)
        f = root(f)
    if isinstance(f, tuple) and f[0] == "rest" and len(args) >= len(f)-3:
        f = arrow(*f[1:-2], *([f[-2]] * (len(args)-len(f)+3)), f[-1])
    if not isinstance(f, tuple) or f[0] != "->" or len(args) != len(f)-2:
        raise Rejection(op, "mismatch")
    for param, arg in zip(f[1:-1], args):
        unify(param, infer(arg, env), arg)
    for pred in predicates:
        try:
            resolve(pred, args[-1] if args else op)
        except Undetermined:
            deferred.append(pred)
    return f[-1]


def annotation(n, names=None):
    if names is None:
        names = {}
    if (n.head or n.token) in aliases:
        params, body = aliases[n.head or n.token]
        if len(params) != len(n.children[1:]):
            raise Rejection(n, "mismatch")
        return annotation(body, {k: annotation(x, names) for k, x in zip(params, n.children[1:])})
    if n.head == "Effect":
        _, success, *rows = n.children
        return effect(annotation(success, names), *[[x.token for x in row.children] for row in rows])
    if n.token == "{":
        return ("row", tuple((k.token[1:], annotation(v, names))
                             for k, v in zip(n.children[::2], n.children[1::2])), "closed")
    if n.token == "(":
        return tuple(annotation(x, names) for x in n.children)
    if n.token[0].islower():
        return names.setdefault(n.token, Var())
    return n.token


def check(program):
    env, pending, declared = primitives(), {}, set()
    expander.global_types = env
    t = "Unit"
    for name, sig in constructors.items():
        # Keep constructor arrows for pattern inference. The built-in
        # absence value is used directly in expression position.
        value_type = sig[-1] if name == "None" else sig
        env[name] = value_type, free(value_type)
    for n in program:
        if n.token == "(" and n.children[0].token == "define" and len(n.children) == 4:
            env[n.children[1].token] = (Var(), set())
    for index, n in enumerate(program):
        op = n.children[0].token if n.token == "(" else ""
        if op in ("macro", "form"):
            _, header, _, types, _, result, body = n.children
            pairs = types.children
            slots = {key.token[1:]: annotation(value) for key, value in zip(pairs[::2], pairs[1::2])}
            scope = env.copy()
            for param in header.children[1:]:
                if param.token not in slots:
                    raise Rejection(param, "mismatch")
                ty = slots[param.token]
                scope[param.token] = ("String" if ty == "Symbol" else ty, set())
            unify(annotation(result), infer(body, scope), body)
        elif op == "typeclass":
            declare_class(n, env)
        elif op == "instance":
            declare_instance(n, env)
        elif op == "type":
            declare_type(n, env)
        elif op == "error":
            _, name, payload = n.children
            families[name.token] = 0
            constructors[name.token] = arrow(annotation(payload), name.token)
            env[name.token] = constructors[name.token], set()
        elif op == "service":
            for sig in n.children[2:]:
                _, key, spec = sig.children
                name = n.children[1].token + "." + key.token
                t = annotation(spec)
                _, success, errors, needs = t[-1]
                env[name] = arrow(*t[1:-1], effect(success, errors, needs | {name})), set()
        elif op == "signature" or (op == ":" and index+1 < len(program)
                                   and program[index+1].head == "define"
                                   and program[index+1].children[1].token == n.children[1].token):
            if index+1 == len(program) or program[index+1].head != "define" or \
                    program[index+1].children[1].token != n.children[1].token:
                raise Rejection(n, "mismatch")
            name = n.children[1].token
            pending[name] = annotation(n.children[2])
            env[name] = pending[name], free(pending[name])
            n.children[0].token = "signature"
        elif op == "define":
            _, name, *args = n.children
            key = name.token
            if key in declared:
                raise Rejection(n, "duplicate-definition")
            if key in "+ - * quot = < <= > >= get assoc not nth".split():
                raise Rejection(name, "invalid-binding")
            declared.add(key)
            t = function(*args, env, pending.get(key)) if len(args) == 2 else infer(args[0], env)
            if len(args) == 2:
                unify(env.pop(key)[0], t, args[-1])
            if key in pending:
                unify(pending.pop(key), t, args[-1])
            if deferred:
                if free(tuple(deferred)) - free(t):
                    raise Rejection(n, "ambiguous-instance")
                t = ("qualified", t, tuple(deferred))
                deferred.clear()
            bind(env, key, t)
        else:
            t = infer(n, env)
            for pred in deferred:
                if free(pred):
                    raise Rejection(n, "ambiguous-instance")
                resolve(pred, n)
            deferred.clear()
    return t


@dataclass
class Closure:
    params: tuple
    body: Node
    scope: dict


def equal(a, b):
    if type(a) is not type(b) or isinstance(a, Closure):
        return False
    if isinstance(a, list):
        return len(a) == len(b) and all(map(equal, a, b))
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(equal(a[k], b[k]) for k in a)
    return a == b


def apply(f, args, site):
    if callable(f):
        return f(args, site)
    if isinstance(f, Closure):
        if "&" in f.params:
            if len(args) < f.params.index("&"):
                raise Rejection(site, "arity", "run")
        elif len(args) != len(f.params):
            raise Rejection(site, "arity", "run")
        scope = f.scope.copy()
        for i, key in enumerate(f.params):
            if key == "&":
                scope[f.params[i+1]] = args[i:]
                break
            scope[key] = args[i]
        return evaluate(f.body, scope)
    if expander.unchecked:
        if not isinstance(f, SymbolValue) or f not in expander.arities:
            raise Rejection(site, "dynamic-type", "run")
        if len(args) != expander.arities[f]:
            raise Rejection(site, "arity", "run")
        if ((f in ("+", "-", "*", "quot", "<", ">", "<=", ">=") and any(type(x) is not int for x in args))
                or (f == "not" and type(args[0]) is not bool)
                or (f in ("nth", "count", "first", "conj", "reverse") and not isinstance(args[0], list))
                or (f == "nth" and type(args[1]) is not int)
                or (f in ("get", "assoc") and (not isinstance(args[0], dict)
                    or not isinstance(args[1], SymbolValue) or not args[1].startswith(":")))):
            raise Rejection(site, "dynamic-type", "run")
    if f == "first":
        if not args[0]:
            raise Rejection(site, "bounds", "run")
        return args[0][0]
    if f == "reverse":
        return args[0][::-1]
    if f == "text-chars":
        return list(args[0])
    if f == "text-concat":
        return "".join(args[0])
    if f == "canonical-number?":
        s = args[0]
        if len(s) > 25:
            return False
        try:
            number = float(s)
        except ValueError:
            return False
        if not math.isfinite(number):
            return False
        if number == 0:
            return s == "0"
        shortest = Decimal(repr(number)).normalize()
        if -6 <= shortest.adjusted() < 21:
            return s == format(shortest, "f")
        return s == format(shortest, "e")
    if f == "sha256":
        return hashlib.sha256(args[0].encode("utf-8")).hexdigest()
    if f == "inflate-raw":
        limit, data = args
        if not 0 <= limit <= 1048576 or len(data) > 1048576 or any(n < 0 or n > 255 for n in data):
            return Tagged("None", [])
        decoder = zlib.decompressobj(-15)
        try:
            decoded = decoder.decompress(bytes(data), limit + 1)
        except zlib.error:
            return Tagged("None", [])
        if not decoder.eof or len(decoded) > limit:
            return Tagged("None", [])
        return Tagged("Some", [list(decoded)])
    if f in ("sha256-bytes", "crc32"):
        if any(n < 0 or n > 255 for n in args[0]):
            return Tagged("None", [])
        if f == "crc32":
            return Tagged("Some", [zlib.crc32(bytes(args[0]))])
        return Tagged("Some", [hashlib.sha256(bytes(args[0])).hexdigest()])
    if f == "scalar-code":
        return ord(args[0]) if len(args[0]) == 1 else -1
    if f == "scalar-text":
        n = args[0]
        return chr(n) if 0 <= n <= 0x10ffff and not 0xd800 <= n <= 0xdfff else ""
    if f == "str":
        return "".join(x if isinstance(x, str) else display(x) for x in args)
    if f == "nullable-or":
        return args[1] if args[0] is None else args[0]
    if f == "syntax-kind":
        return {"(": "list", "[": "vector", "{": "record"}.get(args[0].token, "atom")
    if f == "syntax-children":
        return list(args[0].children)
    if f == "syntax-token":
        if args[0].token in ("(", "[", "{"):
            raise Rejection(args[0], "syntax-atom")
        return args[0].token
    if f == "syntax-error":
        raise Rejection(args[0], "syntax-error")
    if f in ("map", "filter"):
        callback, items = args
        if f == "map":
            return [apply(callback, [x], site) for x in items]
        return [x for x in items if apply(callback, [x], site)]
    if f == "reduce":
        callback, acc, items = args
        for item in items:
            acc = apply(callback, [acc, item], site)
        return acc
    if f == "count":
        return len(args[0])
    if f == "not":
        return not args[0]
    a, b = args[:2]
    if f == "nth":
        if not 0 <= b < len(a):
            raise Rejection(site, "bounds", "run")
        return a[b]
    if f == "conj":
        return a + [b]
    if f == "get":
        if b[1:] not in a:
            raise Rejection(site, "missing-field", "run")
        return a[b[1:]]
    if f == "assoc":
        return {**a, b[1:]: args[2]}
    if f == "=":
        return equal(a, b)
    if f == "quot":
        if not b:
            raise Rejection(site, "division-by-zero", "run")
        result = (abs(a)//abs(b)) * (-1 if (a < 0) != (b < 0) else 1)
    else:
        result = {"+": a+b, "-": a-b, "*": a*b, "<": a<b, ">": a>b, "<=": a<=b, ">=": a>=b}[f]
    if not -(1 << 63) <= result < 1 << 63:
        raise Rejection(site, "overflow", "run")
    return result


def evaluate(n, env):
    s, xs = n.token, n.children
    if literal(s):
        return literal(s)[1]
    if s == "[":
        return [evaluate(x, env) for x in xs]
    if s == "{":
        return {k.token[1:]: evaluate(v, env) for k, v in zip(xs[::2], xs[1::2])}
    if s != "(":
        if n.template_free:
            env = expander.global_values
        if s in env:
            return env[s]
        name, *path = s.split(".")
        if expander.unchecked and name not in env and name not in expander.arities:
            raise Rejection(n, "unbound", "run")
        value = env.get(name, SymbolValue(name))
        for key in path:
            if not isinstance(value, dict):
                raise Rejection(n, "dynamic-type", "run")
            if key not in value:
                raise Rejection(n, "missing-field", "run")
            value = value[key]
        return value
    head, *args = xs
    if head.token in EFFECTS:
        return evaluate_effect(head.token, args, env)
    if head.token in ("type", "error", "signature", "instance", "typeclass", "macro", "form"):
        return
    if head.token == "service":
        for sig in args[1:]:
            key = args[0].token + "." + sig.children[1].token
            env[key] = lambda values, site, key=key: Action(lambda p: apply(p[key], values, site))
        return
    if head.token == "match":
        value = evaluate(args[0], env)
        for pat, body in zip(args[1::2], args[2::2]):
            if (pat.head or pat.token) in ("_", value.name):
                return evaluate(body, {**env, **{k.token: v for k, v in zip(pat.children[1:], value.values)}})
        raise Rejection(n, "missing-case", "run")
    if head.token == "syntax":
        return args[0]
    if head.token == "quasiquote":
        return expander.quote(args[0], env["@site"], env, helper=True)
    if head.token == ":":
        value = evaluate(args[0], env)
        if not expander.unchecked and args[1].token == "{":
            value = value.copy()
            for k, t in zip(args[1].children[::2], args[1].children[1::2]):
                key = k.token[1:]
                if t.head == "Optional" and not isinstance(value.get(key), Tagged):
                    value[key] = Tagged("Some", [value[key]]) if key in value else Tagged("None", [])
        return value
    if head.token == "quote":
        return Quoted(syntax(args[0])) if expander.unchecked else syntax(args[0])
    if head.token == "if":
        test = evaluate(args[0], env)
        if type(test) is not bool:
            raise Rejection(n, "dynamic-type", "run")
        return evaluate(args[1] if test else args[2], env)
    if head.token == "let":
        pairs, scope = args[0].children, env.copy()
        for key, expr in zip(pairs[::2], pairs[1::2]):
            scope[key.token] = evaluate(expr, scope)
        return evaluate(args[1], scope)
    if head.token == "fn":
        return Closure(tuple(p.token for p in args[0].children), args[1], env.copy())
    if head.token == "define":
        key = args[0].token
        env[key] = (Closure(tuple(p.token for p in args[1].children), args[2], env)
                    if len(args) == 3 else evaluate(args[1], env))
        return env[key]
    if head.token != "signature":
        f = evaluate(head, env)
        values = [evaluate(x, env) for x in args]
        if "@site" in env and isinstance(f, Closure):
            expander.depth += 1
            try:
                if expander.depth > 64:
                    raise Rejection(env["@site"], "computation-depth")
                return apply(replace(f, scope={**f.scope, "@site": env["@site"]}), values, n)
            finally:
                expander.depth -= 1
        return apply(f, values, n)


def display(value):
    if isinstance(value, (SymbolValue, Quoted)):
        return str(value)
    if hasattr(value, "constructor_name"):
        return value.constructor_name
    if isinstance(value, Action):
        return "#<effect>"
    if isinstance(value, Tagged):
        return "(" + " ".join([value.name, *map(display, value.values)]) + ")"
    if isinstance(value, Closure):
        return "#<function>"
    if isinstance(value, list):
        return "[" + " ".join(map(display, value)) + "]"
    if isinstance(value, dict):
        return "{" + " ".join(f":{k} {display(v)}" for k, v in value.items()) + "}"
    if value is None:
        return "nil"
    return json.dumps(value, ensure_ascii=False)


def typename(t, names):
    t = root(t)
    if isinstance(t, frozenset):
        return "[" + " ".join(sorted(t)) + "]"
    if isinstance(t, Var):
        return names.setdefault(t, chr(97 + len(names)))
    if isinstance(t, tuple):
        if t[0] == "row":
            fields = []
            while isinstance(t, tuple) and t[0] == "row":
                fields.extend(f":{k} {typename(v, names)}" for k, v in t[1])
                t = root(t[2])
            if t != "closed":
                fields.append("& " + typename(t, names))
            return "{" + " ".join(fields) + "}"
        if t[0] == "rest":
            t = ("Variadic", *t[1:])
        return "(" + " ".join(typename(x, names) for x in t) + ")"
    return t


def register_runtime(program):
    # Dispatch and constructors need declarations even when expression
    # inference, instance body checking and contextual conversions are off.
    env = {}
    for index, n in enumerate(program):
        if (n.head == ":" and index+1 < len(program) and program[index+1].head == "define"
                and n.children[1].token == program[index+1].children[1].token):
            n.children[0].token = "signature"
        elif n.head == "type":
            declare_type(n, env)
        elif n.head == "typeclass":
            declare_class(n, env)
        elif n.head == "instance":
            declare_instance(n, env, unchecked=True)
        elif n.head == "error":
            name = n.children[1].token
            families[name] = 0
            constructors[name] = arrow(Var(), name)


def observe(source, trace=False, unchecked=False, *, roots=None):
    global expander, constructors, families, awaits, classes, methods, evidence, deferred, aliases
    a = Var()
    families = {"Optional": 1, "Vector": 1, "Int": 0, "Bool": 0, "String": 0, "Unit": 0}
    classes, methods, evidence, deferred = {}, {}, [], []
    aliases = {}
    constructors = {"Some": arrow(a, ("Optional", a)), "None": arrow(("Optional", a))}
    awaits = []
    expander = Expander()
    expander.unchecked = unchecked
    if unchecked:
        expander.arities = {k: len(t)-2 for k, (t, _) in primitives().items()}
        expander.arities.update(get=2, assoc=3, str=2)
    frames = expander.log
    try:
        program = expander.program(read(source) if roots is None else roots)
        if unchecked:
            register_runtime(program)
        else:
            t = typename(check(program), {})
        env = {k: (lambda args, site, name=k: Tagged(name, args)) for k in constructors}
        expander.global_values = env
        for name, constructor in env.items():
            constructor.constructor_name = name
        env["None"] = Tagged("None", [])
        env.update({key: dispatch(method, env) for key, method in methods.items()})
        for expr in program:
            value = evaluate(expr, env)
        result = (dict(value=display(value)) if unchecked else
                  dict(type=t, value=value if t == "Syntax" else display(value)))
    except Rejection as e:
        result, frames = e.result, e.trace
    if trace:
        result["trace"] = frames
    return result


def project(bundle):
    """Value-module profile. Only virtual files participate in resolution."""
    if bundle["format"] != "forma-source/v1":
        raise ValueError("unsupported bundle")
    files = {f["path"]: f["source"] for f in bundle["files"]}
    loaded, visiting, program = {}, set(), []

    def resolve(n, names):
        if not n.children:
            return replace(n, token=names.get(n.token, n.token))
        if n.head == "quote":
            return n
        if n.head == "let":
            op, bindings, body = n.children
            local, pairs = names.copy(), []
            for key, value in zip(bindings.children[::2], bindings.children[1::2]):
                pairs.extend((key, resolve(value, local)))
                local.pop(key.token, None)
            return replace(n, children=(op, replace(bindings, children=tuple(pairs)), resolve(body, local)))
        if n.head == "fn" or (n.head == "define" and len(n.children) == 4):
            *header, params, body = n.children
            local = names.copy()
            for key in params.children:
                local.pop(key.token, None)
            return replace(n, children=(*[resolve(h, names) for h in header], params, resolve(body, local)))
        return replace(n, children=tuple(resolve(x, names) for x in n.children))

    def load(path, entry=False):
        if path in loaded:
            return loaded[path]
        if path in visiting or path not in files:
            raise Rejection(Node("", (path,)), "cycle" if path in visiting else "missing")
        visiting.add(path)
        names, public = {}, {}
        roots = read(files[path])

        def bind(target, key, value, site):
            if key in target:
                raise Rejection(site, "duplicate")
            target[key] = value

        def locate(n):
            n.at = (path, *n.at)
            for child in n.children:
                locate(child)

        for n in roots:
            locate(n)
            if n.head == "import":
                _, file, selection, *alias = n.children
                target = posixpath.normpath(posixpath.join(posixpath.dirname(path), json.loads(file.token)))
                exports = load(target)
                if selection.token == ":as":
                    for key, value in exports.items():
                        bind(names, alias[0].token + "/" + key, value, n)
                else:
                    for child in selection.children:
                        if child.token not in exports:
                            raise Rejection(child, "private")
                        bind(names, child.token, exports[child.token], child)
            elif n.head == "define":
                key = n.children[1]
                bind(names, key.token, key.token if entry else f"@{path}/{key.token}", key)
        for n in roots:
            if n.head == "export":
                for key in n.children[1:]:
                    if key.token not in names:
                        raise Rejection(key, "unknown-export")
                    bind(public, key.token, names[key.token], key)
            elif n.head != "import":
                program.append(resolve(n, names))
        visiting.remove(path)
        loaded[path] = public
        return public

    try:
        for path in [*bundle["preludes"], bundle["entry"]]:
            load(path, True)
        result = observe("", roots=program)
        if "value" in result:
            return {"value": result["value"]}
    except Rejection as error:
        result = error.result
    path, *at = result["at"]
    return dict(code=result["code"], path=path, **({"at": at} if at else {}))


if __name__ == "__main__":
    batch = json.load(sys.stdin)
    if batch["version"] == "forma-project/v1":
        results = [dict(id=c["id"], actual=project(c["bundle"])) for c in batch["cases"]]
    elif batch["version"] in ("forma/2.0", "forma/2-draft.1", "forma-unchecked/v1"):
        results = [dict(id=c["id"], actual=observe(c["source"], c.get("trace"),
                                                   batch["version"] == "forma-unchecked/v1")) for c in batch["cases"]]
    else:
        raise ValueError("unsupported draft")
    print(json.dumps(dict(version=batch["version"], implementation="Python", results=results)))
