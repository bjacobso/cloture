import {generate,rules} from "./programs.mjs";

const mutations = [
  x => `(+ ${x} false)`, x => `(if ${x} 0 1)`, x => `(if true ${x} false)`,
  x => `[${x} true]`, x => `(nth [${x}] false)`, x => `(get {:n ${x}} :missing)`,
  x => `(filter (fn [n] ${x}) [1])`, x => `(${x} 1)`, x => `(: (+ 0 ${x}) Bool)`,
  x => `(let [bad (fn [] (+ ${x} true))] 0)`, x => `(map ${x} [1])`
];
export const boundaries = [
  ["overflow",x => `(let [n ${x}] (+ 9223372036854775807 1))`],
  ["division-by-zero",x => `(let [n ${x}] (quot n (- n n)))`],
  ["bounds",x => `(nth [${x}] 1)`]
];
export function sample(rand,i) {
  const tree = generate(rand,rules[i%rules.length],8);
  // Each EV-4 root has at least one closed Int operand. Mutate an operand
  // at a time, preserving top-level declarations and binding structure.
  const args = tree.children.map(c => c.source);
  // Some T4 constructors omit the first operand entirely.
  const used = args.map((_,i)=>i).filter(i=>tree.render(...args.with(i,"false"))!==tree.source);
  const index = used[rand(used.length)];
  const edit = fn => tree.render(...args.with(index,fn(args[index])));
  const [code,fail] = boundaries[i%boundaries.length];
  return [{kind:"valid",source:tree.source},
    {kind:"mutant",source:edit(mutations[i%mutations.length])},
    {kind:code,source:fail(args[index])}];
}

export function sequence(rand) {
  const rules = ["R1","B1","B2","N1","D1","D2","T3"];
  const term = () => generate(rand,rules[rand(rules.length)],3).source;
  const n = rand(20);
  const steps = [];
  const declarations = {
    f:`${rand(2) ? "(signature f (-> Int Int)) " : ""}(define f [n] (+ n ${term()}))`,
    g:`(define g [n] (* ${rand(5)+1} (f n)))`,
    spare:`(define spare [f] (+ f ${term()}))`
  };
  const snapshot = (kind, defs) => steps.push({kind, source:Object.values(defs).join("\n"),
    expr:`[${Object.keys(defs).sort().map(key => defs[key].startsWith("(define extra (") ? key : `(${key} ${n})`).join(" ")}]`});
  snapshot("initial",declarations);
  const reject = rand(4) === 0;
  const replacement = {...declarations,f:reject ? "(define f [n] false)" : `(define f [n] (- n ${term()}))`};
  snapshot("replace",replacement);
  const accepted = reject ? declarations : replacement;
  const added = {...accepted,extra:rand(2) ? `(define extra [n] (+ (g n) ${term()}))` :
    `(define extra (+ (g ${n}) ${term()}))`};
  snapshot("add",added);
  const deleted = {...added};
  const key = ["spare","extra","f","g"][rand(4)];
  delete deleted[key];
  snapshot("delete",deleted);
  // Undo the last successful edit. Dropping f or g must reject, so in
  // those cases the last published edit was the addition.
  const current = key === "spare" || key === "extra" ? added : accepted;
  snapshot("undo",current);
  const entries = Object.entries(current);
  const first = rand(entries.length);
  const second = (first + 1 + rand(entries.length-1)) % entries.length;
  [entries[first],entries[second]] = [entries[second],entries[first]];
  snapshot("reorder",Object.fromEntries(entries));
  return steps;
}
