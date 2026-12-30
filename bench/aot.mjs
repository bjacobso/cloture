// Compile each program in an isolated package. No generated source is added
// to the interpreter's Blood package, even when a compiler invocation fails.
import { execFileSync, spawnSync } from "../scripts/child.mjs";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const blood = process.env.BLOOD ? resolve(process.env.BLOOD) : "blood";
const root = mkdtempSync(join(tmpdir(), "forma-aot-"));
const pkg = join(root, "compiled");
const executable = join(pkg, "compiled");
const store = "(service Store (: read (-> Int (Effect Int [] [])))) ";
const missing = `(error Missing {:id Int})
                 (: missing (-> Int (Effect Int [Missing] [])))
                 (define missing [id] (fail (Missing {:id id}))) `;
const constrained = readFileSync("examples/row-constraints.lisp", "utf8");
const recursive = readFileSync("examples/recursive-effects.lisp", "utf8");
const signed = readFileSync("examples/recursive-signatures.lisp", "utf8");
const poly = readFileSync("examples/polymorphic-recursion.lisp", "utf8");
const wrap = `(define wrap [x n] (if (= n 0) 42 (wrap [x] (- n 1))))`;
const mutual = `(: wrap (-> a Int Int))
  (define wrap [x n] (if (= n 0) 42 (back [x] (- n 1))))
  (define back [x n] (wrap [x] n))
  [(wrap false 3) (back 0 2)]`;
const parity = `(: even? (-> Int Bool))
  (define even? [n] (if (= n 0) true (odd? (- n 1))))
  (: odd? (-> Int Bool))
  (define odd? [n] (if (= n 0) false (even? (- n 1))))`;
const localChain = store + `
  (: local (where (has Store.read r s)
    (-> (-> Int (Effect Int [& e] [& r])) (-> Int (Effect Int [& f] [& s]))
        (Effect Int [& e & f] [& (without r Store.read) & (without s Store.read)]))))
  (define local [f g]
    (provide {:Store.read (fn [x] (+ x 1))} (do! [n (f 40)] (g n))))
  (define pure [n] (succeed (+ n 1))) `;
const cases = [
  ["scoped", readFileSync("examples/scoped.lisp","utf8"), "[42 -1 -2]"],
  ["scope-inert", `(with-resource [x (succeed 1) (succeed nil)]
     (succeed (+ x 9223372036854775807)))`, "#<effect>"],
  ["scope-failed-open", missing + `(run-effect (catch
     (with-resource [x (missing 1) (let [bad (+ x 9223372036854775807)] (succeed nil))]
       (succeed x)) (Missing e) (succeed 42)))`, "42"],
  ["scope-double-failure", `(error Broken Int)
    (run-effect (catch (with-resource [x (succeed 42) (fail (Broken 0))] (fail (Broken x)))
       (Broken e) (match e (Broken n) (succeed n))))`, "42"],
  ["direct", readFileSync("examples/direct-effects.lisp","utf8"), "[42 40 -1]"],
  ["direct-inert", store + `(effect (+ (+ 9223372036854775807 1) (await (Store.read 1))))`, "#<effect>"],
  ["direct-order", missing + `(run-effect (catch
    (effect (+ (+ 9223372036854775807 1) (await (missing 0))))
    (Missing e) (succeed 0)))`, /integer overflow/],
  ["direct-skip", missing + `(run-effect (catch
    (effect (+ (await (missing 0)) (+ 9223372036854775807 1)))
    (Missing e) (succeed 42)))`, "42"],
  ["direct-nested", `(define chain [f g] (effect (await (g (await (f 40))))))
    (define inc [x] (effect (+ x 1))) (run-effect (chain inc inc))`, "42"],
  ["direct-branches", store + `(run-effect (provide {:Store.read (fn [x] (+ x 2))}
    (effect (match (await (succeed (Some 40)))
       (Some n) (if (await (succeed true)) (await (Store.read n)) (+ 9223372036854775807 1))
       None 0))))`, "42"],
  ["direct-data", `(run-effect (effect
    (let [{:n x} (await (succeed {:n 40})) y (await (succeed (+ x 1)))]
      {:values [x y (await (succeed (+ y 1)))]})))`, "{:values [40 41 42]}"],
  ["poly-self", `(: wrap (-> a Int Int)) ${wrap} (wrap true 5)`, "42"],
  ["poly-mixed", mutual, "[42 42]"],
  ["poly-mutual", mutual.replace("(define back", "(: back (-> b Int Int)) (define back"), "[42 42]"],
  ["poly-rows", poly, "[42 -1]"],
  ["signed-cycle", parity + "\n(even? 8)", "true"],
  ["signed-effects", signed, "[42 42]"],
  ["mixed-signatures", signed.replace(/\(: supply[\s\S]*?(?=\(define supply)/,""), "[42 42]"],
  ["signed-residual", `(error Missing Int) (error Other Int)
    (: recover (-> (Effect Int [Missing & e] [& r]) Int (Effect Int [& e] [& r])))
    (define recover [x n] (if (= n 0) (catch x (Missing err) (succeed 0)) (again x (- n 1))))
    (define again [x n] (recover x n))
    (define both [n] (if (= n 0) (fail (Missing n)) (fail (Other n))))
    (run-effect (catch (again (both 42) 1) (Other e) (match e (Other n) (succeed n))))`, "42"],
  ["handlers", readFileSync("examples/handlers.lisp","utf8"), "[42 40]"],
  ["handler-forward", store + `(run-effect
    (provide {:Store.read (fn [n] (+ n 1))}
      (handle {:Store.read (fn [n] (Store.read (+ n 1)))} (Store.read 40))))`, "42"],
  ["handler-siblings", store + `(service Other (: read (-> Int (Effect Int))))
    (run-effect (provide {:Other.read (fn [x] (+ x 1))}
      (handle {:Store.read Other.read :Other.read (fn [x] (succeed (+ x 2)))}
        (do! [x (Store.read 39)] (Other.read x)))))`, "42"],
  ["handler-rethrow", missing + `(error Other Int)
    (run-effect (handle {:Other (fn [e] (match e (Other n) (succeed n)))}
      (handle {:Missing (fn [e] (fail (Other 42)))} (missing 1))))`, "42"],
  ["handler-open", store + `(define local [action]
      (handle {:Store.read (fn [n] (succeed (+ n 1)))} action))
    (run-effect (local (Store.read 41)))`, "42"],
  ["handler-inert", store + `(handle {:Store.read (fn [n] (succeed (+ n 9223372036854775807)))} (Store.read 42))`, "#<effect>"],
  ["handler-nullary", `(service Clock (: now (-> (Effect Int))))
    (run-effect (handle {:Clock.now (fn [] (succeed 42))} (Clock.now)))`, "42"],
  ["recursive-effects", recursive, "[42 -1 42 43]"],
  ["recursive-recovery", missing + `
    (define start [f g n] (catch (if (= n 0) (do! [v (f 40)] (g v)) (again g f (- n 1)))
                                (Missing e) (succeed 42)))
    (define again [g f n] (start f g n))
    (define pure [n] (succeed (+ n 1)))
    [(run-effect (again pure missing 2)) (run-effect (start pure missing 3))]`, "[42 42]"],
  ["constrained-catch", constrained, "[42 42 42]"],
  ["constrained-provider", localChain + `[(run-effect (local Store.read pure))
    (run-effect (local pure Store.read)) (run-effect (local Store.read Store.read))]`, "[42 42 42]"],
  ["inferred-provider", store + `
    (define local [f g] (provide {:Store.read (fn [x] (+ x 1))} (do! [n (f 40)] (g n))))
    (define forward [f g] (local f g))
    (run-effect (forward (fn [n] (succeed (+ n 1))) Store.read))`, "42"],
  ["effects", readFileSync("examples/aot-effects.lisp", "utf8"), "42"],
  ["console", readFileSync("examples/console.lisp", "utf8"), "nil"],
  ["effect-success", "(run-effect (succeed 42))", "42"],
  ["effect-countdown", `(define countdown [n] (if (= n 0) (succeed 42) (countdown (- n 1))))
    (run-effect (countdown 2))`, "42"],
  ["effect-chain", store + `(define chain [f g n] (do! [x (f n)] (g x)))
    (define local [action] (provide {:Store.read (fn [n] (+ n 1))} action))
    (define pure [n] (succeed n))
    [(run-effect (local (chain Store.read Store.read 40)))
     (run-effect (local (chain pure Store.read 41)))
     (run-effect (chain pure pure 42))]`, "[42 42 42]"],
  ["effect-mask", store + `(define local [f]
    (provide {:Store.read (fn [n] (+ n 1))} (do! [x (Store.read 40)] (f x))))
    (run-effect (local Store.read))`, "42"],
  ["effect-recover", missing + `(define recover [action] (catch action (Missing e) (succeed 42)))
    (run-effect (recover (missing 1)))`, "42"],
  ["effect-bind", "(run-effect (do! [x (succeed 40) y (succeed 2)] (succeed (+ x y))))", "42"],
  ["effect-depth", `(define a (succeed 40))
                    (define b (do! [x a] (succeed (+ x 1))))
                    (define c (do! [x b] (succeed (+ x 1))))
                    (run-effect c)`, "42"],
  ["effect-skip", missing + `(run-effect
    (catch (do! [x (missing 42)] (succeed (+ 9223372036854775807 1)))
           (Missing e) (match e (Missing row) (succeed row.id))))`, "42"],
  ["effect-rethrow", missing + `(error Other {:n Int})
    (run-effect (catch (catch (missing 1) (Missing e) (fail (Other {:n 42})))
                       (Other e) (match e (Other row) (succeed row.n))))`, "42"],
  ["effect-select", missing + `(error Other {:n Int})
    (run-effect
      (catch (catch (do! [x (missing 1)] (fail (Other {:n x})))
                    (Other e) (succeed (+ 9223372036854775807 1)))
             (Missing e) (succeed 42)))`, "42"],
  ["effect-nullary", `(service Clock (: now (-> (Effect Int [] []))))
    (run-effect (provide {:Clock.now (fn [] 42)} (Clock.now)))`, "42"],
  ["effect-inert", store + "(Store.read 1)", "#<effect>"],
  ["effect-reuse", store + `(define pending (Store.read 40))
    [(run-effect (provide {:Store.read (fn [n] (+ n 1))} pending))
     (run-effect (provide {:Store.read (fn [n] (+ n 2))} pending))]`, "[41 42]"],
  ["effect-primitive", `(service Calc (: add (-> Int Int (Effect Int [] []))))
    (run-effect (provide {:Calc.add +} (Calc.add 40 2)))`, "42"],
  ["effect-operation", store + `(let [read Store.read offset 2]
    (run-effect (provide {:Store.read (fn [x] (+ offset x))} (read 40))))`, "42"],
  ["effect-provider-error", store + `(run-effect
    (provide {:Store.read (fn [x] (+ 9223372036854775807 x))} (Store.read 1)))`, /integer overflow/],
  ["orders", readFileSync("examples/orders.lisp", "utf8"), "[45 0]"],
  ["tree", readFileSync("examples/aot-tree.lisp", "utf8"), "42"],
  ["tag-import", `(import "shapes.lisp" [Shape Rect Dot])
                  (: area (-> Shape Int))
                  (define area [s] (match s (Rect x y) (* x y) Dot 0))
                  (area (Rect 6 7))`, "42"],
  ["same-arity", `(type Choice (Tagged (Left Int) (Right Int)))
                   (define choose [x] (match x (Left n) (- 0 n) (Right n) n))
                   [(choose (Right 42)) (choose (Left 3))]`, "[42 -3]"],
  ["nullary-tag", `(type Color (Tagged Red Green Blue))
                   (define index [c] (match c Blue 3 Red 1 Green 2))
                   (map index [(Red) (Green) (Blue)])`, "[1 2 3]"],
  ["tag-wildcard", "(type State (Tagged Idle Busy)) (match (Busy) Idle (nth [] 0) _ 42)", "42"],
  ["tag-generic", `(type (Box a) (Tagged (Wrap a)))
                   (define unwrap [b] (match b (Wrap x) x))
                   {:n (unwrap (Wrap 42)) :ok (unwrap (Wrap true))}`, "{:n 42 :ok true}"],
  ["tag-ctor", "(type T (Tagged (Box Int))) (map Box [1 2])", "[(Box 1) (Box 2)]"],
  ["tag-alias", "(type Pair (Tagged (Pair Int Bool))) (define make Pair) (make 1 true)", "(Pair 1 true)"],
  ["tag-capture", `(type T (Tagged (Pair Int Int)))
                   ((match (Pair 40 2) (Pair x y) (fn [] (+ x y))))`, "42"],
  ["tag-equality", `(type T (Tagged (One Int Int) (Other Int Int)))
                    [(= (One 1 2) (One 1 2)) (= (One 1 2) (Other 1 2)) (= (One 1 2) (One 1 3))]`,
    "[true false false]"],
  ["tag-overflow", "(type T (Tagged (Box Int))) (match (Box 9223372036854775807) (Box n) (+ n 1))", /integer overflow/],
  ["optional", readFileSync("examples/aot-optional.lisp", "utf8"), '["missing" "missing" "Ada" "Kai"]'],
  ["optional-fields", "(: {:enabled false :count 0} {:enabled (Optional Bool) :count (Optional Int) :label (Optional String)})",
    "{:enabled (Some false) :count (Some 0) :label (None)}"],
  ["nullable-fields", `(type Details {:n (Nullable Int) :flag (Nullable Bool)})
    (let [r (: {:n nil :flag false} Details)]
      {:n (nullable-or r.n 42) :flag (nullable-or r.flag true)})`, "{:n 42 :flag false}"],
  ["optional-empty", "(type Details {:note (Optional String)}) (: {} Details)", "{:note (None)}"],
  ["optional-return", `(: tag (-> Int {:value (Optional Int)}))
                       (define tag [n] {:value n}) (tag 42)`, "{:value (Some 42)}"],
  ["optional-equality", `(type Row {:v (Optional (Vector Int))})
                         [(= (: {} Row) (: {:v None} Row))
                          (= (: {:v [1 2]} Row) (: {:v (Some [1 2])} Row))
                          (= (: {} Row) (: {:v []} Row))]`, "[true true false]"],
  ["optional-record", `(: read (-> {:point (Optional {:x Int})} Int))
                       (define read [r] (match (get r :point) None 0 (Some p) (get p :x)))
                       [(read {}) (read {:point {:x 42}})]`, "[0 42]"],
  ["optional-wildcard", "(match (Some 42) (Some x) x _ (nth [0] 1))", "42"],
  ["optional-absent", "(match None (Some x) (+ 9223372036854775807 1) _ 42)", "42"],
  ["optional-capture", `((match (Some 42) None (fn [] 0) (Some x) (fn [] x)))`, "42"],
  ["optional-constructor", "(map Some [1 2])", "[(Some 1) (Some 2)]"],
  ["optional-overflow", "(match (Some 9223372036854775807) (Some x) (+ x 1) None 0)", /integer overflow/],
  ["rest", readFileSync("examples/aot-rest.lisp", "utf8"),
    '{:empty 0 :sum 42 :invoice {:name "Ada" :items [12 30] :total 42}}'],
  ["rest-only", "(define gather [& xs] xs) {:empty (gather) :ints (gather 1 2) :flags (gather true false)}",
    "{:empty [] :ints [1 2] :flags [true false]}"],
  ["rest-local", "(let [f (fn [first second & tail] {:a first :b second :tail tail})] (f 1 true 2 3))",
    "{:a 1 :b true :tail [2 3]}"],
  ["rest-immediate", "((fn [& xs] (count xs)))", "0"],
  ["rest-returned", "(define make [base] (fn [& xs] (reduce + base xs))) ((make 40) 1 1)", "42"],
  ["rest-global", "(define make [n] (fn [x & ys] (+ n (reduce + x ys)))) (define add (make 1)) (add 40 1)", "42"],
  ["rest-higher", "(define identity [f] f) ((identity (fn [& xs] xs)) 1 2 3)", "[1 2 3]"],
  ["rest-records", "(define sum [& rows] (reduce + 0 (map (fn [row] (get row :n)) rows))) (sum {:n 12} {:n 30})", "42"],
  ["rest-unused", "(define keep [x & unused] x) (keep 42 true false)", "42"],
  ["rest-order", "(define keep [x & unused] x) (keep 42 (nth [] 0) (+ 9223372036854775807 1))", /index out of bounds/],
  ["rest-overflow", "(define sum [& xs] (reduce + 0 xs)) (sum 9223372036854775807 1)", /integer overflow/],
  ["closures", readFileSync("examples/aot-closures.lisp", "utf8"), "{:answer 42 :shifted [11 12 13]}"],
  ["shadow-capture", "(let [x 40 f (fn [y] (+ x y)) x 100] (f 2))", "42"],
  ["returned", "(define make [x] (fn [y] (fn [z] (+ x (+ y z))))) (((make 30) 10) 2)", "42"],
  ["global-closure", "(define make [x] (fn [y] (+ x y))) (define add (make 40)) (add 2)", "42"],
  ["compose", `(define compose [f g] (fn [x] (f (g x))))
               (define inc [x] (+ x 1))
               (define double [x] (* x 2))
               ((compose double inc) 20)`, "42"],
  ["primitive", "(define combine [f x y] (f x y)) (combine + 40 2)", "42"],
  ["map-as-value", "(define apply-map [m f xs] (m f xs)) (apply-map map (fn [x] (+ x 1)) [1 2])", "[2 3]"],
  ["primitive-alias", "(define plus +) (plus 40 2)", "42"],
  ["nullary", "(define maker [x] (fn [] x)) ((maker 42))", "42"],
  ["conditional", "((if true (fn [x] (+ x 1)) (fn [x] (- x 1))) 41)", "42"],
  ["captured-data", `(let [cfg {:base 40 :items [1 2]} make (fn [i] (fn [] (+ (get cfg :base) (nth (get cfg :items) i))))]
                      ((make 1)))`, "42"],
  ["reducer", "(define weighted [n] (fn [a b] (+ a (* b n)))) (reduce (weighted 2) 0 [10 11])", "42"],
  ["recursive-apply", `(define repeat [n f x] (if (= n 0) x (repeat (- n 1) f (f x))))
                      (let [offset 2] (repeat 5 (fn [x] (+ x offset)) 32))`, "42"],
  ["lexical-global", `(define base 40)
                      (define make [x] (fn [y] (+ base (+ x y))))
                      (let [base 100 f (make 1)] (f 1))`, "42"],
  ["function-equality", "(let [f (fn [x] x)] (= f f))", "false"],
  ["stored", "(let [n 40 r {:f (fn [x] (+ n x))}] ((get r :f) 2))", "42"],
  ["loop-closures", `(let [fs (map (fn [x] (fn [y] (+ x y))) [1 2 3])]
                      (map (fn [f] (f 40)) fs))`, "[41 42 43]"],
  ["computed-callback", "(define plus [n] (fn [x] (+ x n))) (map (plus 40) [1 2])", "[41 42]"],
  ["print-function", "(fn [x] x)", "#<function>"],
  ["call-overflow", "((fn [x] (+ x 1)) 9223372036854775807)", /integer overflow/],
  ["invoices", readFileSync("examples/aot-vectors.lisp", "utf8"), "{:amounts [12 30] :total 42}"],
  ["vectors", `(let [xs [1 2] ys (reverse (concat (conj xs 3) [4 5]))]
                  {:original xs :new ys :first (first ys) :last (nth ys 4) :size (count ys)})`,
    "{:original [1 2] :new [5 4 3 2 1] :first 5 :last 1 :size 5}"],
  ["nested-vectors", `(define pair [a b] [a b])
                      (let [x (pair ["a" "b"] ["c"])]
                        {:equal (= x [["a" "b"] ["c"]]) :sizes (map count x)})`,
    "{:equal true :sizes [2 1]}"],
  ["captures", `(let [n 2 xs [1 2 3 4]]
                 (map (fn [x] (* x n)) (filter (fn [x] (> x n)) xs)))`, "[6 8]"],
  ["fold", "(define subtract [x y] (- x y)) (reduce subtract 10 [1 2 3])", "4"],
  ["inline-fold", "(reduce (fn [xs x] (conj xs (+ x 1))) [] [1 2])", "[2 3]"],
  ["nested-map", "(map (fn [xs] (map (fn [n] (+ n (count xs))) xs)) [[1 2] [3]])", "[[3 4] [4]]"],
  ["shadow", "(define count [x] (+ x 1)) [(count 1)]", "[2]"],
  ["callback-error", "(map first [[1] [] [2]])", /index out of bounds/],
  ["vector-equality", "(= [[1] [2 3]] [[1] [4 3]])", "false"],
  ["empty", "{:xs (map not []) :keep (filter not []) :sum (reduce + 42 []) :none (reverse [])}",
    "{:xs [] :keep [] :sum 42 :none []}"],
  ["bounds", "(nth [1 2] 2)", /index out of bounds/],
  ["negative", "(nth [1] -1)", /index out of bounds/],
  ["first-empty", "(first [])", /index out of bounds/],
  ["fold-overflow", "(reduce + 9223372036854775807 [1])", /integer overflow/],
  ["customer", `(define ana {:name "Ana" :active false})
                (define activate [] (assoc ana :active true))
                (define active (activate))
                {:before (get ana :active) :after active}`, '{:before false :after {:name "Ana" :active true}}'],
  ["quoted", String.raw`{:π "$name\n\"quoted\"\\end" :$key :ok}`, String.raw`{:π "$name\n\"quoted\"\\end" :$key :ok}`],
  ["points", readFileSync("examples/aot-records.lisp", "utf8"),
    "{:start {:x 2 :y 3} :end {:x 42 :y 3} :moved true}"],
  ["signature", `(: increment (-> {:x Int} {:x Int}))
                 (define increment [r] (let [x (get r :x)] {:x (+ x 1)}))
                 (increment {:x 41})`, "{:x 42}"],
  ["nested-access", "(get (get {:point {:x 42 :y 3}} :point) :x)", "42"],
  ["field", "(define field [x] (get x :x)) (+ (field {:x 2}) (field {:y false :x 40}))", "42"],
  ["assoc", `(let [a {:n 1} b (assoc a :n true) c (assoc b :other {})]
               {:original a :changed b :extended c})`,
    "{:original {:n 1} :changed {:n true} :extended {:n true :other {}}}"],
  ["record-branch", `(define choose [n] (if (< n 0) {:x (+ 9223372036854775807 1)} {:x n}))
                     (get (choose 42) :x)`, "42"],
  ["record-equality", "(= {:a 1 :b {:c false}} {:b {:c false} :a 1})", "true"],
  ["record-overflow", "(get {:unused (+ 9223372036854775807 1) :x 1} :x)", /integer overflow/],
  ["factorial", readFileSync("examples/factorial.lisp", "utf8"), "3628800"],
  ["mutual", `(define even? [n] (if (= n 0) true (odd? (- n 1))))
              (define odd? [n] (if (= n 0) false (even? (- n 1))))
              (even? 10)`, "true"],
  ["branch", "(if false (+ 9223372036854775807 1) 7)", "7"],
  ["let", "(let [x 9 y (+ x 2)] (* y x))", "99"],
  ["comparison", "(define smaller? [n] (< n 10)) (not (smaller? 20))", "true"],
  ['nested-$var-"π"', "(: sum (-> Int Int Int)) (define sum [x y] (let [z (+ x y)] (let [q (* z 2)] (+ q x)))) (sum 2 3)", "12"],
  ["literal", "1", "1"],
  ["imports", '(import "lib.lisp" [square]) (square 6)', "36"],
  ["overflow", "(+ 9223372036854775807 1)", /integer overflow/],
  ["limit", "(: loop (-> Int Int)) (define loop [n] (loop n)) (loop 1)", /depth limit/],
];

// Build once, then launch the same executable with different runtime limits.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("FORMA_")));
function run(command, args, limits = {}) {
  const result = spawnSync(command, args, {encoding:"utf8", timeout:5000, env:{...env, ...limits}});
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return {status:result.status, stdout:result.stdout, stderr:result.stderr};
}

function compare(file, limits, expected) {
  const interpreted = run("./forma", ["run", file], limits);
  const compiled = run(executable, [], limits);
  assert.deepEqual(compiled, interpreted, `${file}: ${JSON.stringify(limits)}`);
  if (expected instanceof RegExp) {
    assert.equal(compiled.status, 1);
    assert.equal(compiled.stdout, "");
    assert.match(compiled.stderr, expected);
  } else {
    assert.equal(compiled.status, 0, compiled.stderr);
    assert.equal(compiled.stdout, expected + "\n");
  }
  return compiled;
}

// Discover the checked interpreter's minimum allowance independently of
// generated code. The next smaller amount must fail at the identical site.
function boundary(file, name, upper, expected, diagnostic) {
  let lo = 0, hi = upper;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const result = run("./forma", ["run", file], {[name]:String(mid)});
    if (result.status === 0) hi = mid;
    else {
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, diagnostic);
      lo = mid + 1;
    }
  }
  assert.ok(lo > 0);
  compare(file, {[name]:String(lo - 1)}, diagnostic);
  compare(file, {[name]:String(lo)}, expected);
  return lo;
}

try {
  execFileSync(blood, ["new", pkg, "--name", "compiled"]);
  writeFileSync(join(root, "lib.lisp"), "(define square [n] (* n n)) (export square)");
  writeFileSync(join(root, "shapes.lisp"), "(type Shape (Tagged (Rect Int Int) Dot)) (export Shape Rect Dot)");
  for (const [label, source, expected] of cases) {
    const file = join(root, `${label}.lisp`);
    writeFileSync(file, source);
    const emitted = execFileSync("./forma", ["emit-blood", file], {env});
    if (label === "factorial") assert.doesNotMatch(emitted.toString(), /enum Item/);
    writeFileSync(join(pkg, "main.blood"), emitted);
    execFileSync(blood, ["build"], {cwd: pkg});
    const native = compare(file, {}, expected);
    compare(file, {FORMA_STEPS:"0"}, /execution step budget exhausted/);
    compare(file, {FORMA_MEMORY_BYTES:"0"}, /memory budget exhausted/);
    compare(file, {FORMA_TEMPORARY_BYTES:"0"}, /temporary allocation budget exhausted during source staging/);
    if (label === "imports") {
      compare(file, {FORMA_MEMORY_BYTES:String(Buffer.byteLength(source))}, /lib\.lisp: memory budget exhausted/);
    }
    if (typeof expected === "string") {
      const steps = boundary(file, "FORMA_STEPS", 1024, expected, /execution step budget exhausted/);
      const memory = boundary(file, "FORMA_MEMORY_BYTES", 65536, expected, /memory budget exhausted/);
      const temporary = boundary(file, "FORMA_TEMPORARY_BYTES", 262144, expected, /temporary allocation budget exhausted/);
      const output = Buffer.byteLength(expected);
      compare(file, {FORMA_OUTPUT_BYTES:String(output - 1)}, /output budget exhausted/);
      compare(file, {FORMA_STEPS:String(steps), FORMA_MEMORY_BYTES:String(memory),
        FORMA_TEMPORARY_BYTES:String(temporary), FORMA_OUTPUT_BYTES:String(output)}, expected);
      if (label === "literal") assert.deepEqual([steps, memory, temporary], [1, 34, 475]);
      if (label === "branch") assert.equal(steps, 3);
      if (["effects", "console", "effect-skip", "effect-reuse", "effect-depth", "handlers", "handler-forward", "direct", "direct-branches", "scoped",
           "tree", "orders", "tag-capture", "optional", "optional-record", "optional-capture", "rest", "rest-global", "rest-returned",
           "closures", "returned", "compose", "global-closure", "captured-data", "invoices"].includes(label)) {
        for (let n = 1; n < steps; n++) {
          compare(file, {FORMA_STEPS:String(n)}, /execution step budget exhausted/);
        }
        boundary(file, "FORMA_DEPTH", 128, expected, /(?:evaluation|effect) depth limit/);
      }
      if (label === "effect-depth") compare(file, {FORMA_DEPTH:"2"}, /effect depth limit/);
      if (label === "scoped") {
        for (let n=0;n<9;n++) compare(file,{FORMA_REQUESTS:String(n)},/service request budget exhausted/);
        compare(file,{FORMA_REQUESTS:"9"},expected);
      }
      if (label === "poly-rows") {
        compare(file,{FORMA_REQUESTS:"0"},/service request budget exhausted/);
        compare(file,{FORMA_REQUESTS:"1"},expected);
        boundary(file,"FORMA_DEPTH",128,expected,/(?:evaluation|effect) depth limit/);
      }
      if (label === "handlers" || label === "direct") {
        for (let n=0; n<4; n++) compare(file,{FORMA_REQUESTS:String(n)},/service request budget exhausted/);
        compare(file,{FORMA_REQUESTS:"4"},expected);
      }
      if (label === "effects" || label === "effect-reuse" || label === "handler-forward") {
        compare(file, {FORMA_REQUESTS:"0"}, /service request budget exhausted/);
        compare(file, {FORMA_REQUESTS:"1"}, /service request budget exhausted/);
        compare(file, {FORMA_REQUESTS:"2"}, expected);
      }
      if (["effect-inert", "effect-skip", "handler-inert", "direct-inert"].includes(label)) compare(file, {FORMA_REQUESTS:"0"}, expected);
      if (label === "effects") {
        for (const [delta, phase] of [[225, /:13:5: .*during effect execution/],
          [1825, /:7:22: .*during effect execution/], [1921, /:18:7: .*during frame copy/],
          [2113, /:18:7: .*during handler frames/],
          [2945, /:10:15: .*during effect arguments/], [3041, /:10:3: .*during effect arguments/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [64, 512, 1024, 2048, 3072, 4096]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "tree") {
        for (const [delta, phase] of [[33, /:4:3: .*during pattern bindings/],
          [97, /:4:3: .*during frame copy/], [1473, /:9:6: .*during application/],
          [2081, /:9:6: .*during arguments/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [128, 512, 1024, 2048, 3072]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "optional") {
        // Fail during insertion, wrapping, and selection of each constructor.
        for (const [delta, phase] of [[3233, /:8:10: .*during optional fields/],
          [1633, /:10:10: .*during optional fields/], [1921, /:4:3: .*during frame copy/],
          [33, /:4:3: .*during pattern bindings/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [64, 512, 1024, 2048, 3072]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "rest") {
        // Both minimum-arity and longer calls must take the general apply path.
        for (const [delta, phase] of [[1537, /:8:26: .*during call frame/],
          [1793, /:8:26: .*during arguments/], [2241, /:8:11: .*during call frame/],
          [2625, /:5:3: .*during frame copy/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [128, 768, 1536, 2048]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "invoices") {
        for (const [delta, phase] of [[64, /during reduce arguments/], [1249, /during map/], [3073, /during filter/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [64, 512, 2048, 4096]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "closures") {
        for (const [delta, phase] of [[97, /during frame copy/], [145, /during call frame/],
          [1441, /:4:3: .*during frame copy/], [1729, /:4:6: .*during call frame/],
          [1825, /:4:6: .*during arguments/]]) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, phase);
        }
        for (const delta of [128, 768, 1536, 2048]) {
          compare(file, {FORMA_MEMORY_BYTES:String(memory - delta)}, /memory budget exhausted/);
        }
      }
      if (label === "points") {
        compare(file, {FORMA_DEPTH:"2"}, /evaluation depth limit/);
        compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - 103)}, /during frame copy/);
        compare(file, {FORMA_MEMORY_BYTES:String(memory - output - 1)}, /memory budget exhausted/);
        compare(file, {FORMA_OUTPUT_BYTES:"9"}, /output budget exhausted/);
      }
      if (label === "assoc") {
        // Exercise failures within the update itself, before later bindings.
        for (let delta = 1; delta <= 640; delta += 32) {
          compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - delta)}, /temporary allocation budget exhausted/);
        }
      }
      if (label === "factorial") {
        compare(file, {FORMA_STEPS:"3"}, /factorial\.lisp:6:12: execution step budget exhausted/);
        compare(file, {FORMA_DEPTH:"3"}, /evaluation depth limit/);
        compare(file, {FORMA_MEMORY_BYTES:"400"}, /memory budget exhausted/);
        compare(file, {FORMA_TEMPORARY_BYTES:String(temporary - 500)}, /temporary allocation budget exhausted/);
        for (const limits of [{FORMA_STEPS:"-1"}, {FORMA_MEMORY_BYTES:"bad"}, {FORMA_REQUESTS:"-1"},
          {FORMA_TEMPORARY_BYTES:"18446744073709551616"}, {FORMA_DEPTH:"129"}]) {
          const invalid = run(executable, [], limits);
          assert.equal(invalid.status, 2);
          assert.deepEqual(invalid, run("./forma", ["run", file], limits));
        }
      }
      console.log(label, {steps, memory, temporary, output});
    }
    console.log(label, native.stdout.trim() || native.stderr.trim(), statSync(executable).size, "bytes");
  }
  for (const [source, diagnostic] of [
    ["(with-resource [x (succeed 1)] (succeed x))", /expected \(with-resource/],
    ["(with-resource [x 1 (succeed nil)] (succeed x))", /expected an Effect/],
    ["(with-resource [x (succeed 1) (succeed x)] (succeed x))", /expected Unit, got Int/],
    ["(with-resource [x (succeed 1) (succeed nil)] x)", /expected an Effect/],
    ["(service Pool (: close (-> Int (Effect Unit)))) (run-effect (with-resource [x (succeed 1) (Pool.close x)] (succeed x)))", /unresolved effects: .*Pool.close/],
    ["(effect)", /effect expects one body/],
    ["(effect (await))", /await expects one action/],
    ["(effect (await 42))", /:1:9: expected an Effect/],
    ["(await (succeed 1))", /await requires an enclosing effect body/],
    ["(effect (fn [x] (await x)))", /await requires an enclosing effect body/],
    ["(effect (+ (await (succeed false)) 2))", /expected Int, got Bool/],
    [store + "(run-effect (effect (if false (await (Store.read 1)) 0)))", /unresolved effects: .*Store.read/],
    [missing + "(run-effect (effect (await (missing 1))))", /unresolved effects: .*Missing/],
    [`(effect [${"(await (succeed 1)) ".repeat(80)}])`, /effect body nesting limit/],
    [parity.replace("(: odd?", "(: wrong"), /signature and definition names differ/],
    [parity.replace("(: odd? (-> Int Bool)", "(: odd? (-> Int Int)"), /expected Bool, got Int/],
    [wrap, /infinite type/],
    [`(: wrap (-> a Int a)) ${wrap}`, /expected Int, got \(Vector a\)/],
    [`(: wrap (-> a Int b)) ${wrap}`, /expected 'b, got Int/],
    [poly.replace("next first)))","Store.read Store.read)))"), /:17:8: no callback supplies Missing/],
    [poly.replace("next first)))","first first)))"), /missing has constraint for Missing/],
    [poly.replace("(has Store.read r s)", ""), /missing has constraint for Store.read/],
    [poly + "\n(descend 0 1 step step)", /no callback supplies Store.read/],
    [signed.replace("(has Missing x y)", ""), /:17:3: missing has constraint for Missing/],
    [signed.replace("(has Store.read r s)", ""), /:7:3: missing has constraint for Store.read/],
    [signed.replace("(has Missing x y)", "(has Missing a b)"), /expected Errors row a/],
    [signed.replace("[& b & a]", "[]"), /expected \[\], got \[&/],
    [signed + "\n(recover step step 1)", /no callback supplies Store.read/],
    [signed + "\n(supply Store.read Store.read 1)", /no callback supplies Missing/],
    ["(run-effect 42)", /expected an Effect/],
    ["(handle {} (succeed 1))", /nonempty closed handler record/],
    ["(handle {:Unknown (fn [x] (succeed 1))} (succeed 1))", /unknown handler Unknown/],
    [store + "(handle {:Store.read (fn [x] x)} (Store.read 1))", /expected an Effect/],
    [store + "(handle {:Store.read (fn [x] (succeed false))} (Store.read 1))", /expected Int, got Bool/],
    [store + "(handle {:Store.read (fn [] (succeed 1))} (Store.read 1))", /expected .*got/],
    [store + "(handle {:Store.read (fn [x] (succeed x))} (succeed 1))", /unneeded provider Store.read/],
    [store + "(run-effect (handle {:Store.read Store.read} (Store.read 1)))", /unresolved effects: .*Store.read/],
    [missing + "(handle {:Missing (fn [e] (succeed false))} (missing 1))", /expected Int, got Bool/],
    [missing + "(handle {:Missing (fn [e] (succeed 1))} (succeed 1))", /error Missing is not present/],
    [missing + "(run-effect (handle {:Missing (fn [e] (fail e))} (missing 1)))", /unresolved effects: .*Missing/],
    [recursive + "\n(recover step step 0)", /no callback supplies Store.read/],
    [recursive + "\n(supply Store.read Store.read 0)", /no callback supplies Missing/],
    [recursive + "\n(run-effect (recover step Store.read 0))", /unresolved effects: .*Missing.*Store.read/],
    [constrained + "\n(recover-chain pure pure)", /no callback supplies Missing/],
    [localChain + "(let [use local] (use pure pure))", /no callback supplies Store.read/],
    [localChain + "(service Db (: write (-> Int (Effect Int)))) (run-effect (local Store.read Db.write))",
      /unresolved effects: .*Db.write/],
    [localChain.replace("(where (has Store.read r s)", "").replace("s Store.read)]))))", "s Store.read)])))"),
      /missing has constraint for Store.read/],
    [constrained.replace("(has Missing e f)", "(has Missing r s)"), /expected Errors row r/],
    [constrained.replace("(without f Missing)", "f"), /expected .*got/],
    ["(define unsafe [f] (run-effect (f 1)))", /unresolved effects/],
    [store + "(define lift [f] (do! [x (f 1)] (succeed x))) (run-effect (lift Store.read))", /unresolved effects: .*Store.read/],
    [missing + "(define recover [x] (catch x (Missing e) (succeed 42))) (recover (succeed 1))", /expected .*Missing/],
    ["(fail 2)", /expected a declared error/],
    [missing + "(run-effect (missing 1))", /unresolved effects: .*\[Missing\]/],
    ["(catch (succeed 2) (Missing e) (succeed 1))", /error Missing is not present/],
    ["(do! [x (succeed 1)] 1)", /expected an Effect/],
    ["(do! [x] (succeed 1))", /expected do! bindings and body/],
    [store + "(run-effect (Store.read 1))", /unresolved effects: .*Store\.read/],
    [store + "(provide {:Store.read (fn [x] false)} (Store.read 1))", /expected Int, got Bool/],
    [store + "(provide {:Store.read (fn [x] (succeed x))} (Store.read 1))", /expected Int, got \(Effect/],
    [store + "(provide {:Store.read (fn [x] x)} (succeed 1))", /unneeded provider Store.read/],
    ["(type Status (Tagged On Off)) (match (Off) On 1)", /missing case Off/],
    ["(type Flag (Tagged On Off)) (match (On) On 1 Off 2 _ 3)", /unreachable wildcard/],
    ["(type Flag (Tagged On Off)) (match (On) On 1 On 2 Off 3)", /duplicate case On/],
    ["(type T (Tagged (Pair Int Int))) (match (Pair 1 2) (Pair x) x)", /wrong pattern arity/],
    ["(type T (Tagged (Pair Int Int))) (match (Pair 1 2) (Pair x x) x)", /duplicate pattern binding/],
    ["(type A (Tagged One Two)) (type B (Tagged Three)) (match (Two) Two 1 Three 2)", /expected A, got B/],
    ["(type State (Tagged (A Int) B)) (A)", /function expects 1 arguments, got 0/],
    ["(type State (Tagged (A Int) B)) (A true)", /expected Int, got Bool/],
    ["(: {} {:x Int :y (Optional Bool)})", /missing field :x/],
    ["(: {:x 1} {:x (Optional String)})", /expected String, got Int/],
    ["(: {:x (Some true)} {:x (Optional Int)})", /expected Int, got Bool/],
    ["(match None (Some x) x)", /missing case None/],
    ["(match None None 1 None 2)", /duplicate case None/],
    ["(match (Some 1) (Some) 1 None 2)", /wrong pattern arity/],
    ["(define sum [base & xs] (reduce + base xs)) (sum)", /function expects at least 1 arguments/],
    ["((fn [a b & xs] xs) 1)", /function expects at least 2 arguments/],
    ["((fn [& xs] (count xs)) 1 false)", /expected Int, got Bool/],
    ["(define gather [a & xs] xs) (gather true 1 false)", /expected Int, got Bool/],
    ["((fn [x & x] x) 1 2)", /duplicate parameter/],
    ["(fn [x &] x)", /expected one final rest parameter/],
    ["(fn [& x y] x)", /expected one final rest parameter/],
    ["(let [f (fn [x] x)] (f))", /function expects 1 arguments, got 0/],
    ["((fn [x] (+ x 1)) false)", /expected Int, got Bool/],
    ["((fn [x] y) 1)", /unbound symbol y/],
    ["(define call [f x] (f x)) (call 1 2)", /expected .*got Int/],
    ["(let [f (fn [x] (x x))] f)", /infinite type/],
    ["[1 true]", /expected Int, got Bool/],
    ["(nth [1] false)", /expected Int, got Bool/],
    ["(first 1)", /expected \(Vector a\), got Int/],
    ["(conj [1] true)", /expected Bool, got Int/],
    ["(map + [1])", /expected \(-> a b\), got \(-> Int Int Int\)/],
    ["(filter (fn [x] x) [1])", /expected Bool, got Int/],
    ["(reduce + false [1])", /expected Int, got Bool/],
    ["(get {:x 1} :missing)", /missing field :missing/],
    ["{:x 1 :x 2}", /duplicate field :x/],
    ["{:x 1 :y}", /missing field value/],
    ["(get 1 :x)", /expected .*got Int/],
    ["(get {:x 1} 2)", /expected keyword/],
    ["(define x {:a 2}) (+ (get x :a) true)", /expected Int, got Bool/],
  ]) {
    const file = join(root, "invalid.lisp");
    writeFileSync(file, source);
    const rejected = run("./forma", ["emit-blood", file]);
    assert.equal(rejected.status, 1);
    assert.equal(rejected.stdout, "");
    assert.match(rejected.stderr, diagnostic);
    assert.deepEqual(rejected, run("./forma", ["run", file]));
  }
  console.log("Invalid effect, tagged, optional, rest, closure, vector and record programs matched checked diagnostics without emitting code");
} finally {
  rmSync(root, {recursive:true, force:true});
}
