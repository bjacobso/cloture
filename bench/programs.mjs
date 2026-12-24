// Integer-valued expressions carry their closed, same-typed subexpressions
// as shrink candidates. Templates introduce their own lexical binders.
export function random(seed) {
  let state = seed >>> 0;
  return n => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return Math.floor(state * n / 2 ** 32);
  };
}

export const rules = ["R1","B1","B2","N1","D1","D2","T1","T2","T3","T4"];
export const features = {
  tagged:["T4","T7"], classes:["T5","T6","T9"], templates:["L2"], actions:["E1","E2"]
};
const leaf = n => ({source:String(n), children:[]});
const form = (render,...children) => ({
  source:render(...children.map(c => c.source)), render, children
});

export function generate(rand, rule, size, {standalone=false}={}) {
  const literal = () => leaf(rand(41)-20);
  function expr(n) {
    if (n <= 0) return literal();
    const left = rand(n);
    const a = expr(left), b = expr(n-1-left);
    switch (rand(7)) {
      case 0: return form((x,y) => `(+ ${x} ${y})`,a,b);
      case 1: return form((x,y) => `(- ${x} ${y})`,a,b);
      case 2: return form((x,y) => `(let [v ${x}] (+ v ${y}))`,a,b);
      case 3: return form((x,y) => `(if (< ${x} 0) ${y} 1)`,a,b);
      case 4: return form((x,y) => `(nth [${x} ${y}] 1)`,a,b);
      case 5: return form((x,y) => `(get (assoc {:n ${x}} :n ${y}) :n)`,a,b);
      default: return form((x,y) => `(reduce + ${x} [${y}])`,a,b);
    }
  }
  const a = expr(1+rand(size)), b = literal();
  switch (rule) {
    case "R1": return form(x => `; π\n(let [s "λ\\n"] ${x})`,a);
    case "B1": return form((x,y) => `(let [v ${x} f (fn [n] (+ v n)) v ${y}] (f v))`,a,b);
    case "B2": return form(x => `(if true ${x} ${standalone ? "(nth [0] 1)" : "(quot 1 0)"})`,a);
    case "N1": return form((x,y) => standalone ? `(* ${x} ${y})` : `(quot (* ${x} ${y}) -3)`,a,b);
    case "D1": return form((x,y) => `(let [r {:n ${x}} s (assoc r :n ${y})] (- r.n s.n))`,a,b);
    case "D2": return form((x,y) => `(reduce - ${y} (filter (fn [x] (< x 10)) (conj [${x}] ${y})))`,a,b);
    case "T1": return form(x => `(define id [x] x) (if (id true) (id ${x}) 0)`,a);
    case "T2": return form((x,y) => `(signature f (-> Int Int)) (define f [n] (+ n ${y})) (f ${x})`,a,b);
    case "T3": return rand(2)
      ? form(x => `(nullable-or (: nil (Nullable Int)) ${x})`,a)
      : form(x => `(let [r (: {:n (Some ${x})} {:n (Optional Int)})] (match r.n (Some k) k None 0))`,a);
    case "T4": {
      const yes = rand(2);
      return form((x,y) => `(type Choice (Tagged (Yes Int) No)) (match ${yes ? `(Yes ${x})` : "(No)"} (Yes k) k No ${y})`,a,b);
    }
    case "T5": {
      const mode = rand(2) ? "On" : "Off";
      return form((x,y) => `(type Mode (Tagged On Off))
(typeclass (Enabled a) (signature enabled (-> a Bool)))
(instance (Enabled Mode) (define enabled [m] (match m On true Off false)))
(if (enabled (${mode})) ${x} ${y})`,a,b);
    }
    case "T6": {
      const depth = 1+rand(Math.min(size,4));
      return form(x => `(type (Box a) (Tagged (Pack a)))
(typeclass (Score a) (signature score (-> a Int)))
(instance (Score Int) (define score [n] n))
(instance (Score (Box a)) :where [(Score a)]
  (define score [b] (match b (Pack x) (+ 1 (score x)))))
(define measure score)
(measure ${"(Pack ".repeat(depth)}${x}${")".repeat(depth)})`,a);
    }
    case "T9": return form((x,y) => `(typeclass (Pair a b) (signature pair (-> a b Int)))
(instance (Pair Int Bool) (define pair [x y] x))
(instance (Pair Bool Int) (define pair [x y] y))
(define use [a b] (pair a b))
(+ (use ${x} true) (use false ${y}))`,a,b);
    case "T7": {
      const flag = rand(2) ? "true" : "false";
      return form((x,y) => `(type (Value a) (Tagged (I Int :returns (Value Int)) (B Bool :returns (Value Bool))))
(signature read (-> (Value a) a))
(define read [v] (match v (I n) n (B p) p))
(if (read (B ${flag})) (read (I ${x})) (match (I ${y}) (I n) n))`,a,b);
    }
    case "L2": {
      if (rand(2)) return form((x,y) => `(macro (pair a b value) \`(declarations (define ~a ~value) (define ~b (+ ~a 1))))
(pair First Second ${x})
(+ Second ${y})`,a,b);
      const rest = Array.from({length:rand(Math.min(size,4)+1)},literal);
      return form((x,...xs) => `(macro (sum x xs ...) \`(reduce + ~x [~@xs]))
(sum ${[x,...xs].join(" ")})`,a,...rest);
    }
    case "E1": return form((x,y) => `(service Store (signature read (-> Int (Effect Int))))
(run-effect (provide {:Store.read (fn [n] (- n ${y}))} (Store.read ${x})))`,a,b);
    case "E2": return form((x,y) => `(error Oops Int)
(run-effect (catch (effect (+ 1 (await (fail (Oops ${x})))))
                   (Oops e) (match e (Oops n) (succeed (+ n ${y})))))`,a,b);
    default: throw Error(`Unknown rule ${rule}`);
  }
}

export function* smaller(tree) {
  if (tree.source !== "0") yield leaf(0);
  for (const child of tree.children) yield child;
  for (const [i,child] of tree.children.entries())
    for (const replacement of smaller(child))
      yield form(tree.render,...tree.children.with(i,replacement));
}
