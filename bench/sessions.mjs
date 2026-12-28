import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession, version, FormaError, Float, Keyword} from "../wasm/session.mjs";
import {load} from "./wasm.mjs";

const module = await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
assert.equal(version, "forma-session/v1");
await assert.rejects(createSession(readFileSync("build/forma-api.wasm")), /forma-session\/v1/);
const a = await createSession(module);
const b = await createSession(module);
const failure = (operation, pattern) => error =>
  error instanceof FormaError && error.operation === operation && pattern.test(error.message);
const MiB = 1024 * 1024;
const physical = operation => failure(operation, /^Physical memory limit exhausted$/);

// Repeated closure calls charge a captured string cumulatively. The
// same workload fits comfortably inside the unchanged physical cap.
const metered = await createSession(module, {physicalMemoryBytes:64*MiB});
try {
  metered.load("sum", "(define scan [s] (reduce (fn [total c] (if (= s c) total (+ total 1))) 0 (text-chars s)))");
  const args = ["x".repeat(65536)];
  const options = {steps:5_000_000, temporaryBytes:2**35};
  assert.throws(() => metered.call("scan", args, {...options, memoryBytes:0xffffffff}),
    failure("call", /memory budget exhausted/));
  assert.equal(metered.call("scan", args, {...options, memoryBytes:2**36}), 65536);
  assert.ok(metered.linearMemoryBytes <= 64*MiB);
} finally { metered.dispose(); }

const live = await createSession(module);
try {
  for (const [source, expr, expected, report] of JSON.parse(readFileSync("bench/revisions.json"))) {
    const clean = await createSession(module);
    try {
      const project = typeof source === "object";
      const load = () => project ? clean.project(source) : clean.load("app",source);
      const revise = () => project ? live.reviseProject(source) : live.revise("app",source);
      if (report === null) {
        assert.throws(load, FormaError);
        assert.throws(revise, FormaError);
      } else {
        load();
        assert.equal(clean.probe("test", expr), expected);
        const result = revise();
        assert.ok(result.startsWith(report), result);
        if (!project && report.includes("reused 1")) assert.match(result, /reused: \["other"\]$/);
        if (report.startsWith("revision 15:")) {
          assert.match(result, /removed: \["added"\]/);
          assert.throws(() => live.inspect("test","added"), FormaError);
          assert.throws(() => live.call("added",[30]), FormaError);
        }
        assert.equal(live.inspect("test",expr),clean.inspect("test",expr));
      }
      assert.equal(live.probe("test", expr), expected);
    } finally { clean.dispose(); }
  }
} finally { live.dispose(); }

const transaction = await createSession(module);
try {
  const bundle = source => ({format:"forma-source/v1",entry:"/app",preludes:[],files:[{path:"/app",source}]});
  transaction.reviseProject(bundle("(define f [n] (+ n 1))"));
  let leaked;
  assert.throws(() => transaction.reviseProject(bundle("(define f [n] (+ n 2))"), call => {
    leaked = call;
    assert.equal(call("f",[5]),7);
    throw Error("invalid host model");
  }), /invalid host model/);
  assert.throws(() => leaked("f",[5]), /Expired/);
  assert.equal(transaction.call("f",[5]),6);
  assert.match(transaction.reviseProject(bundle("(define f [n] (+ n 3))")), /^project 2: reused graph/);
  const macro = "(macro (inc x) `(+ ~x 1)) (define f [x] (inc x))";
  transaction.reviseProject(bundle(macro));
  assert.match(transaction.reviseProject(bundle(macro.replace("1","2"))), /rebuilt graph.*macro/);
  assert.equal(transaction.call("f",[5]),7);
  const imported=(n,step=1)=>({format:"forma-source/v1",entry:"/app",preludes:[],files:[
    {path:"/lib",source:`(export inc) (macro (inc x) \`(+ ~x ${step}))`},
    {path:"/app",source:`(import "./lib" [inc]) (define f [x] (inc (+ x ${n}))) (define g [x] (f x))`}
  ]});
  transaction.reviseProject(imported(2));
  assert.match(transaction.reviseProject(imported(3)),/reused graph.*rechecked 2/);
  assert.equal(transaction.call("g",[5]),9);
  assert.throws(()=>transaction.reviseProject(imported("true")),FormaError);
  assert.equal(transaction.call("g",[5]),9);
  assert.match(transaction.reviseProject(imported(3,2)),/rebuilt graph.*macro/);
  assert.equal(transaction.call("g",[5]),10);
} finally { transaction.dispose(); }

// Exhaust deletion subsets, including deleting every definition, keeping a
// shadowed parameter, and retaining a caller after dropping its dependency.
const definitions = ["(define base 2)", "(define f [x] (+ base x))",
  "(define cached (f 4))", "(define spare [f] f)"];
const probes = ["base","(f 3)","cached","(spare 1)"];
for (let mask=0; mask<16; mask++) {
  const edited = await createSession(module), clean = await createSession(module);
  try {
    edited.revise("test",definitions.join(" "));
    const keep = i => mask & (1 << i);
    const source = definitions.filter((_,i) => keep(i)).join(" ");
    if ((keep(1) && !keep(0)) || (keep(2) && !keep(1))) {
      assert.throws(() => clean.load("test",source),FormaError);
      assert.throws(() => edited.revise("test",source),FormaError);
      assert.equal(edited.probe("test","cached"),"6");
    } else {
      clean.load("test",source);
      edited.revise("test",source);
      for (const [i,expr] of probes.entries()) {
        if (keep(i)) assert.equal(edited.probe("test",expr),clean.probe("test",expr));
        else assert.throws(() => edited.probe("test",expr),FormaError);
      }
    }
  } finally { edited.dispose(); clean.dispose(); }
}

function* permutations(xs) {
  if (!xs.length) { yield []; return; }
  for (const x of xs)
    for (const tail of permutations(xs.filter(y => y !== x))) yield [x,...tail];
}
const reordered = await createSession(module);
try {
  reordered.revise("order",definitions.join(" "));
  for (const permutation of permutations(definitions)) {
    const clean = await createSession(module);
    const source = permutation.join(" ");
    try {
      const positions = definitions.map(d => permutation.indexOf(d));
      if (positions[0] < positions[1] && positions[1] < positions[2]) {
        clean.load("order",source);
        assert.match(reordered.revise("order",source), /reused 4, rechecked 0/);
        assert.equal(reordered.probe("test","cached"),clean.probe("test","cached"));
      } else {
        assert.throws(() => clean.load("order",source),FormaError);
        assert.throws(() => reordered.revise("order",source),FormaError);
        assert.equal(reordered.probe("test","cached"),"6");
      }
    } finally { clean.dispose(); }
  }
} finally { reordered.dispose(); }

const trace = await load(readFileSync("build/forma-api.wasm"),"trace");
assert.throws(()=>trace("(macro (again x) `(again ~x)) (again 0)"),/expansion limit/);
assert.throws(()=>trace("(macro (id x) `~x) (id 42)",{outputBytes:2}),/output budget exhausted/);
assert.equal(trace("(quot 1 0)"),"[]");

const traces = await createSession(module);
try {
  traces.load("lib","(macro (inc n) `(+ ~n 1))");
  traces.load("dsl","(macro (pass x) `(inc ~x))");
  await assert.rejects(traces.loadAsync("app","(pass false)"),error=>{
    const [message,...frames]=error.message.split("\n  expanded ");
    assert.deepEqual(error.diagnostic.primary,{path:"app",line:1,column:7});
    assert.deepEqual(error.diagnostic.frames,frames.map(f=>JSON.parse(f)));
    assert.match(message,/app:1:7: expected Int/);
    assert.deepEqual(frames.map(frame=>JSON.parse(frame)),[
      {name:"pass",definition:"dsl:1:1",invocation:"app:1:1",arguments:["app:1:7"]},
      {name:"inc",definition:"lib:1:1",invocation:"dsl:1:18",arguments:["app:1:7"]}
    ]);
    return error instanceof FormaError;
  });
  assert.equal(traces.load("retry","(pass 41)"),"42");
  console.log("Expansion trace: cross-submission locations, rollback and retry passed");
} finally { traces.dispose(); }

const rows = await createSession(module);
try {
  const example = readFileSync("examples/recursive-effects.lisp","utf8");
  assert.equal(rows.load("recursive",example),"[42 -1 42 43]");
  assert.throws(()=>rows.load("bad","(recover step step 1)"),
    failure("load",/no callback supplies Store.read/));
  await assert.rejects(rows.loadAsync("bad","(supply Store.read Store.read 2)"),
    failure("load",/no callback supplies Missing/));
  assert.equal(await rows.loadAsync("retry","(run-effect (finish (supply Store.read step 1)))"),"43");
  console.log("Recursive effect constraints: specialization, rollback and retry passed");
} finally { rows.dispose(); }

const signed = await createSession(module);
try {
  const example = readFileSync("examples/recursive-signatures.lisp","utf8");
  assert.throws(()=>signed.load("missing",example.replace("(has Missing x y)","")),
    failure("load",/missing:17:3: missing has constraint for Missing/));
  assert.equal(await signed.loadAsync("signed",example),"[42 42]");
  assert.throws(()=>signed.load("bad","(supply Store.read Store.read 1)"),
    failure("load",/no callback supplies Missing/));
  assert.equal(signed.load("retry","(run-effect (finish (recover step Store.read 1)))"),"-1");
  console.log("Signed recursive functions: constraint diagnostics, rollback and retry passed");
} finally { signed.dispose(); }

const poly = await createSession(module);
try {
  const example = readFileSync("examples/polymorphic-recursion.lisp","utf8");
  assert.throws(()=>poly.load("invalid",example.replace("next first)))","Store.read Store.read)))")),
    failure("load",/invalid:17:8: no callback supplies Missing/));
  assert.throws(()=>poly.load("leak","descend"),failure("load",/unbound symbol descend/));
  assert.equal(await poly.loadAsync("valid",example),"[42 -1]");
  assert.equal(poly.load("again","(run-effect (descend [true] 1 step Store.read))"),"42");
  console.log("Polymorphic recursion: failed declaration rollback and fresh row instantiation passed");
} finally { poly.dispose(); }

const direct = await createSession(module);
try {
  const example = readFileSync("examples/direct-effects.lisp","utf8");
  assert.throws(()=>direct.load("low",example,{lowerSteps:60}),
    failure("load",/lowering step budget exhausted/));
  await assert.rejects(direct.loadAsync("short",example,{requests:3}),
    failure("load",/service request budget exhausted/));
  assert.throws(()=>direct.load("leak","update"),failure("load",/unbound symbol update/));
  assert.equal(direct.load("direct",example,{requests:4}),"[42 40 -1]");
  assert.equal(await direct.callAsync("demo",[4,false],{requests:1}),40);
  console.log("Direct effects: lowering and request exhaustion, rollback and retry passed");
} finally { direct.dispose(); }

const scoped = await createSession(module);
try {
  const example = readFileSync("examples/scoped.lisp","utf8");
  assert.throws(()=>scoped.load("short",example,{requests:8}),
    failure("load",/service request budget exhausted/));
  assert.equal(scoped.load("scoped",example,{requests:9}),"[42 -1 -2]");
  assert.equal(await scoped.callAsync("demo",[1],{requests:3}),-2);
  const abort=new AbortController(), closed=[];
  const services=new Map([
    ["Files.open",([id])=>({value:id})],
    ["Files.read",()=>{abort.abort();return {value:41};}],
    ["Files.close",([id],{signal})=>{assert.equal(signal,undefined);closed.push(id);return {value:null};}]
  ]);
  const grants=[...services.keys()];
  await assert.rejects(scoped.invokeAsync("read-one",[7],{grants,services,signal:abort.signal}),
    failure("invoke",/cancelled/));
  assert.deepEqual(closed,[7]);
  services.set("Files.read",()=>{throw Error("provider failed");});
  await assert.rejects(scoped.invokeAsync("read-one",[8],{grants,services}),/provider failed/);
  assert.deepEqual(closed,[7,8]);
  services.set("Files.read",()=>({value:41}));
  const result=await scoped.invokeAsync("read-one",[9],{grants,services});
  assert.equal(result.value,42);
  assert.deepEqual(result.events.map(e=>e.operation),grants);
  assert.deepEqual(await scoped.invokeAsync("read-one",[9],{grants,replay:result.events}),result);
  assert.deepEqual(closed,[7,8,9]);
  await assert.rejects(scoped.callAsync("read-one",[9],{grants,services}),failure("call",/missing grant/));
  console.log("Wasm services: cancellation and provider exceptions unwind masked cleanup, replay and offline isolation passed");
  console.log("Scoped resources: body and cleanup failures, request limits and retry passed");
} finally { scoped.dispose(); }

const handlers = await createSession(module);
try {
  assert.equal(handlers.load("handlers", readFileSync("examples/handlers.lisp","utf8")), "[42 40]");
  assert.throws(()=>handlers.load("denied","(run-effect (lookup 0))"),
    failure("load",/unresolved effects: .*Store.read/));
  assert.equal(await handlers.loadAsync("retry-handler","(demo 0)"),"40");
  console.log("Effectful handlers: typed recovery, unresolved requirement and retry passed");
} finally { handlers.dispose(); }

async function physicalLimits() {
  for (const physicalMemoryBytes of [0, 8*MiB, 12*MiB+0.5, 2**32+1, NaN, "12"]) {
    await assert.rejects(createSession(module, {physicalMemoryBytes}), RangeError);
  }
  await assert.rejects(createSession(module, {physicalMemoryBytes:9*MiB}),
    failure("create", /too small for session buffers/));
  const small = await createSession(module, {physicalMemoryBytes:12*MiB + 65535});
  const large = await createSession(module, {physicalMemoryBytes:32*MiB});
  const library = `(define grow [n s] (if (= n 0) s (grow (- n 1) (str s s))))
                   (define add [n] (+ base n))`;
  try {
    assert.equal(small.physicalMemoryBytes, 12*MiB);
    assert.equal(large.physicalMemoryBytes, 32*MiB);
    assert.throws(() => small.load("invalid", "1", {physicalMemoryBytes:32*MiB}), /session creation/);
    const signal = new AbortController();
    await small.loadAsync("initial", "(define base 40)\n;" + "x".repeat(5000), {signal:signal.signal});
    signal.abort(); // Recovery must not consult a previously used signal.
    small.load("lib", library);
    large.load("lib", "(define base 5) " + library);
    const initial = small.linearMemoryBytes;
    assert.ok(initial > 0 && initial <= small.physicalMemoryBytes);
    const candidate = '(define candidate 17) (grow 19 "a")';
    await assert.rejects(small.loadAsync("candidate", candidate), physical("load"));
    assert.ok(small.linearMemoryBytes > initial);
    assert.ok(small.linearMemoryBytes <= 12*MiB);
    assert.equal(small.disposed, false);
    assert.throws(() => small.load("inspect", "candidate"), /unbound symbol/);
    assert.equal(small.load("retry", "(define candidate 2) (add candidate)"), "42");
    assert.equal(large.load("candidate", candidate).length, 2**19 + 2);
    assert.ok(large.linearMemoryBytes > 12*MiB && large.linearMemoryBytes <= 32*MiB);
    for (let attempt = 0; attempt < 3; attempt++) {
      assert.throws(() => small.call("grow", [19, "a"]), physical("call"));
      assert.equal(small.call("add", [2]), 42);
      await assert.rejects(small.callAsync("grow", [19, "a"]), physical("call"));
      assert.equal(await small.loadAsync("inspect", "(add candidate)"), "42");
      assert.ok(small.linearMemoryBytes <= small.physicalMemoryBytes);
      assert.equal(large.call("add", [2]), 7);
    }
    // Small, individually valid loads eventually fill the retained heap.
    // The cap belongs to the instance and cannot reset with each request.
    let loaded = 0;
    for (; loaded < 32; loaded++) {
      const source = `(define part${loaded} "${"x".repeat(32768)}")`;
      try { small.load("retained", source); }
      catch (error) { assert.ok(physical("load")(error), String(error)); break; }
    }
    assert.ok(loaded > 0 && loaded < 32);
    assert.ok(small.linearMemoryBytes <= 12*MiB);
    assert.equal(small.call("add", [2]), 42);
    small.dispose();
    assert.equal(small.linearMemoryBytes, 0);
    assert.equal(large.call("add", [2]), 7);
    console.log(`Physical memory: 12 MiB cap, ${loaded} retained loads, rollback, repeated recovery and 32 MiB peer passed`);
  } finally { small.dispose(); large.dispose(); }

  // Comments occupy the host recovery log but add no definitions to Wasm.
  const history = await createSession(module, {physicalMemoryBytes:12*MiB});
  try {
    history.load("lib", "(define id [x] x)");
    const comment = ";" + "x".repeat(65000);
    let count = 0;
    assert.throws(() => {
      for (; count < 200; count++) history.load("comment", comment);
    }, failure("load", /recovery log limit exhausted/));
    assert.ok(count > 180 && count * comment.length < history.physicalMemoryBytes);
    assert.equal(history.call("id", [42]), 42);
    console.log("Recovery log: bounded history and continued invocation passed");
  } finally { history.dispose(); }
}
try {
  await physicalLimits();
  assert.equal(a.version, version);
  assert.equal(a.load("lib", "(define base 40) (define add [n] (+ base n))"), "");
  assert.equal(b.load("lib", "(define base 5) (define add [n] (+ base n)) base"), "5");
  assert.equal(a.load("app", "(define twice [x] (add (add x))) (twice 1)"), "81");
  assert.throws(() => b.call("twice", [1]), failure("call", /unknown script function/));
  for (let i = 0; i < 500; i++) {
    assert.equal(a.call("add", [i]), i + 40);
    assert.equal(b.call("add", [i]), i + 5);
  }
  console.log("Independent sessions: incremental loads and 1,000 interleaved calls passed");
  // Exact multiples leave a zero low word. Check each high word independently.
  for (const key of ["memoryBytes", "temporaryBytes"]) {
    assert.equal(a.call("add", [2], {[key]:2**32}), 42);
    assert.equal(await a.callAsync("add", [2], {[key]:Number.MAX_SAFE_INTEGER}), 42);
    for (const value of [-1, 2**32 + 0.5, 2**53])
      assert.throws(() => a.call("add", [2], {[key]:value}), RangeError);
  }
  assert.throws(() => a.call("add", [2], {steps:2**32}), RangeError);
  assert.throws(() => a.call("add", [2], {memoryBytes:2**32, temporaryBytes:0}), /temporary allocation/);
  assert.throws(() => a.call("add", [2], {temporaryBytes:2**32, memoryBytes:0}), /memory budget/);

  for (const [tail, options, pattern] of [
    ["(", {}, /unclosed form/],
    ["unknown", {}, /unbound symbol/],
    ["(quot 1 0)", {}, /zero/],
    ["x", {parseNodes:4}, /parser node budget/],
    ["x", {lowerSteps:9}, /lowering step budget/],
    ["x", {expandSteps:1}, /macro expansion step budget/],
    ["x", {checkSteps:7}, /checker step budget/],
    ["x", {steps:2}, /execution step budget/],
    ["x", {memoryBytes:80}, /memory budget/],
    ["x", {temporaryBytes:1600}, /temporary allocation budget exhausted during type resolution/],
    ["x", {outputBytes:0}, /output budget/],
    ["x", {signal:AbortSignal.abort()}, /cancelled/],
  ]) {
    assert.throws(() => a.load("bad", `(define x 2) ${tail}`, options), failure("load", pattern));
    assert.throws(() => a.load("inspect", "x"), failure("load", /unbound symbol/));
    assert.equal(a.call("add", [2]), 42);
  }
  assert.equal(a.load("retry", "(define x 2) (add x)"), "42");
  a.load("grow", '(define grow [n s] (if (= n 0) s (grow (- n 1) (str s s))))');
  const growing = '(define late 2) (grow 12 "a")';
  await assert.rejects(a.loadAsync("late", growing, {temporaryBytes:12000}),
    failure("load", /grow:.*temporary allocation budget exhausted during string construction/));
  assert.throws(() => a.load("verify", "late"), /unbound symbol/);
  assert.equal(await a.loadAsync("retry", "(define late 2) (add late)"), "42");
  assert.throws(() => a.load("duplicate", "(define x 90)"), /duplicate definition/);
  assert.equal(a.load("inspect", "x"), "2");
  console.log("Transactional load: syntax, checking, execution, cancellation, budget failures and retry passed");

  a.load("profile", readFileSync("examples/profile.lisp", "utf8"));
  assert.deepEqual(a.call("active-names", [[{name:"Ada", active:true}, {name:"Ben", active:false}]]), ["Ada"]);
  assert.throws(() => a.call("display-name", [{}]), failure("call", /field/));
  assert.equal(a.call("display-name", [{name:'") (define hacked 1) ("'}]), '") (define hacked 1) ("');
  assert.throws(() => a.load("verify", "hacked"), /unbound symbol/);
  a.load("data", "(define echo [x] x)");
  const candidate = "(define stagedSolver 42)\n(echo stagedSolver)";
  await assert.rejects(a.loadAsync("solver", candidate, {solverSteps:5}),
    failure("load", /solver:2:2: solver step budget exhausted/));
  assert.throws(() => a.load("inspect", "stagedSolver"), /unbound symbol/);
  assert.equal(await a.loadAsync("retry", candidate), "42");
  assert.throws(() => a.call("echo", [42], {solverSteps:5}), /host:echo:argument 1: solver step budget exhausted/);
  await assert.rejects(a.callAsync("echo", [42], {solverSteps:9}), /host:echo: solver step budget exhausted/);
  assert.equal(a.call("echo", [42], {solverSteps:10}), 42);
  // The first solver charge yields, before the reader or checker can yield.
  const wide = "(define wide [" + "1 ".repeat(300) + "])";
  const solving = new AbortController();
  const solvingRequest = a.loadAsync("wide", wide, {solverSteps:1025, checkSteps:10240, signal:solving.signal});
  solving.abort();
  await assert.rejects(solvingRequest, failure("load", /wide:1:\d+: execution cancelled during type checking/));
  await assert.rejects(a.loadAsync("wide", wide, {solverSteps:1025, checkSteps:10240}),
    failure("load", /solver step budget exhausted/));
  assert.equal(a.load("retry", "(define wide 42) wide"), "42");
  console.log("Solver: partial load, argument and result exhaustion, rollback and retry passed");
  const data = {text:"東京 👋\n\"\\", nested:[{id:1}, {id:2}], mark:new Keyword(":ready"),
    small:-9223372036854775808n, large:9223372036854775807n, nil:null, flag:false, rate:0.25,
    whole:new Float(3), ["__proto__"]:"plain field"};
  assert.deepEqual(a.call("echo", [data]), data);
  const large = "λ".repeat(330_000);
  assert.equal(a.call("echo", [large]), large);
  a.load("service", "(service Lookup (: read (-> Int (Effect Int)))) (define fetch [x] (Lookup.read x))");
  assert.throws(() => a.call("fetch", [1]), failure("call", /missing grant Lookup.read/));
  assert.throws(() => a.call("echo", [{get field() { a.dispose(); }}]), failure("dispose", /busy/));
  assert.throws(() => a.call("echo", [1n << 63n]), RangeError);
  assert.throws(() => a.call("echo", [Infinity]), RangeError);
  assert.throws(() => a.call("echo", [undefined]), TypeError);
  assert.throws(() => a.call("add", []), failure("call", /argument|arity/));
  assert.throws(() => a.call("add", ["bad"]), failure("call", /host:add/));
  assert.throws(() => a.call("add", [2], {steps:0}), /step budget/);
  assert.throws(() => a.call("add", [2], {checkSteps:0}), /checker step budget/);
  assert.throws(() => a.call("add", [2], {outputBytes:1}), /output budget/);
  assert.throws(() => a.call("add", [2], {depth:129}), RangeError);
  assert.throws(() => a.call("echo", ["z".repeat(1024 * 1024)]), /exceeds 1 MiB/);
  assert.deepEqual(a.call("echo", [null]), null);
  assert.equal(a.call("add", [2]), 42);
  console.log("Structured invocation: record/vector types, scalar round trips, invalid inputs and recovery passed");

  // No execution steps allowed: cancellation must happen inside the compiler.
  // A long comment has no nodes, so only reader byte checkpoints can yield.
  const reading = new AbortController();
  const pendingRead = a.loadAsync("comment", "(define parsed 9)\n;" + "x".repeat(32_768),
    {signal:reading.signal, steps:0});
  const abortRead = setTimeout(() => reading.abort(), 0);
  try {
    await assert.rejects(pendingRead, failure("load", /comment:2:\d+: execution cancelled during parsing/));
  } finally { clearTimeout(abortRead); }
  assert.throws(() => a.load("inspect", "parsed"), /unbound symbol/);
  assert.equal(await a.loadAsync("retry", "(define parsed 2) (add parsed)"), "42");

  for (const source of ['"' + "é".repeat(3000) + '"', "a".repeat(5000), "[" + "1 ".repeat(900) + "]"]) {
    const controller = new AbortController();
    const read = a.loadAsync("reader", source, {signal:controller.signal, steps:0});
    controller.abort();
    await assert.rejects(read, failure("load", /reader:1:\d+: execution cancelled during parsing/));
  }
  // Resume a reader checkpoint that falls inside a multi-byte character.
  const unicode = '"' + "界".repeat(3000) + '"';
  assert.equal(await a.loadAsync("unicode", unicode), unicode);

  // Fewer than 1,024 nodes and 4 KiB. The first yield is during inference
  // of the second form, after the first binding entered the pending checker.
  const checking = new AbortController();
  const vector = "[" + "1 ".repeat(450) + "]";
  const compilation = a.loadAsync("types", "(define checked 9)\n" + vector,
    {parseNodes:1024, checkSteps:2048, steps:0, signal:checking.signal});
  assert.throws(() => a.load("busy", "1"), failure("load", /busy/));
  assert.equal(b.call("add", [2]), 7);
  checking.abort();
  await assert.rejects(compilation, failure("load", /types:2:\d+: execution cancelled during type checking/));
  assert.throws(() => a.load("inspect", "checked"), /unbound symbol/);
  assert.equal(await a.loadAsync("retry", "(define checked 2) (add checked)"), "42");
  assert.equal(await a.loadAsync("resume", vector), a.load("sync", vector));
  const validating = new AbortController();
  const items = Array(450).fill(7);
  const validation = a.callAsync("echo", [items], {steps:0, signal:validating.signal});
  validating.abort();
  await assert.rejects(validation, failure("call", /host:echo:argument 1: execution cancelled during type checking/));
  assert.deepEqual(await a.callAsync("echo", [items]), items);
  console.log("Async compiler: byte and node scans, inference, argument checking, rollback and recovery passed");

  const stages = await createSession(module);
  try {
    assert.throws(() => stages.load("invalid", "1", {lowerSteps:-1}), RangeError);
    await assert.rejects(stages.loadAsync("invalid", "1", {expandSteps:0.5}), RangeError);
    stages.load("lib", "(define echo [x] x) (define base 40)");
    assert.throws(() => stages.load("invalid", "1", {temporaryBytes:-1}), RangeError);
    const spread = "(macro (fan xs ...) `[" + "~@xs ".repeat(12) + "]) (fan " + "1 ".repeat(12) + ")";
    await assert.rejects(stages.loadAsync("fan", spread, {temporaryBytes:16000}),
      failure("load", /temporary allocation budget exhausted during macro expansion/));
    assert.equal(stages.load("retry", "(macro (fan x) `~x) (fan 42)"), "42");
    const payload = "a".repeat(2000);
    await assert.rejects(stages.callAsync("echo", [payload], {temporaryBytes:5000}),
      failure("call", /temporary allocation budget exhausted during response encoding/));
    assert.equal(stages.call("echo", [payload]), payload);
    console.log("Temporary bytes: macro rollback, response encoding and session retry passed");
    async function interruptLoad(source, phase, options) {
      const controller = new AbortController();
      const pending = stages.loadAsync("stage", source, {...options, signal:controller.signal});
      controller.abort();
      await assert.rejects(pending, failure("load", phase));
      assert.equal(stages.load("inspect", "base"), "40");
    }
    // Small sources amplify work in temporary-name scans and template splices.
    // Neither case can reach the checker or evaluator with these limits.
    const beforeCheck = {checkSteps:0, steps:0};
    const sequence = "(do " + "1 ".repeat(45) + "42)";
    await assert.rejects(stages.loadAsync("limited", "(define lowered 1) " + sequence,
      {lowerSteps:1100, checkSteps:0}), failure("load", /lowering step budget exhausted/));
    await interruptLoad("(define lowered 1) " + sequence, /cancelled during lowering/, beforeCheck);
    assert.throws(() => stages.load("inspect", "lowered"), /unbound symbol/);
    assert.equal(await stages.loadAsync("retry", "(define lowered 1) " + sequence), "42");
    // A compact declaration can substitute a large reference type repeatedly.
    const signature = "(-> " + "Int ".repeat(260) + "Int)";
    const descriptor = `(form (bind f) :types {:f (Ref ${signature})} :ir Symbol f)`;
    assert.throws(() => stages.load("limited", descriptor + " (bind echo)".repeat(4),
      {expandSteps:500}), /macro expansion step budget exhausted/);
    await interruptLoad(descriptor + " (bind echo)".repeat(4), /cancelled during macro expansion/, beforeCheck);
    assert.equal(stages.load("retry", "(form (bind x) :types {:x Int} :ir Int x) (bind 42)"), "42");
    const macro = "(macro (spread xs ...) `[" + "~@xs ".repeat(32) + "])";
    const invocation = "(spread " + "1 ".repeat(40) + ")";
    await assert.rejects(stages.loadAsync("limited", macro + " " + invocation,
      {expandSteps:1100, checkSteps:0}), failure("load", /macro expansion step budget exhausted/));
    assert.equal(stages.call("echo", [42]), 42);
    await interruptLoad(macro + " " + invocation, /cancelled during macro expansion/, beforeCheck);
    assert.equal(await stages.loadAsync("retry", macro + " (spread 1)"), "[" + Array(32).fill(1).join(" ") + "]");

    // Generate output larger than the source so the first suspension happens
    // after evaluating the definition and before committing the transaction.
    const chunk = "界".repeat(800);
    const result = `(let [s "${chunk}"] (str s (str s s)))`;
    await interruptLoad("(define printed 2) " + result, /cancelled during serialization/);
    assert.throws(() => stages.load("inspect", "printed"), /unbound symbol/);
    assert.equal(await stages.loadAsync("retry", "(define printed 2) " + result), `"${chunk.repeat(3)}"`);
    assert.equal(stages.load("inspect", "(+ base printed)"), "42");

    // Escaping grows the wire JSON past 4 KiB before the string scan yields.
    const escaped = "\n".repeat(2500);
    const controller = new AbortController();
    const response = stages.callAsync("echo", [escaped], {signal:controller.signal});
    controller.abort();
    await assert.rejects(response, failure("call", /cancelled during wire serialization/));
    const text = "🙂".repeat(2300) + escaped + "\"\\\0";
    assert.equal(await stages.callAsync("echo", [text]), text);
    assert.equal(stages.call("echo", [42]), 42);
    console.log("Async stages: lowering, macro expansion, print and wire cancellation and retry passed");
  } finally { stages.dispose(); }

  await a.loadAsync("recursive", `
    (define fib [n] (if (< n 2) n (+ (fib (- n 1)) (fib (- n 2)))))
    (define delayed [n] (do! [x (succeed n)] (succeed (fib x))))`);
  // The first slice runs synchronously. Only a checkpoint reached inside
  // fib can let the host run here while this request is still active.
  const loading = new AbortController();
  const pending = a.loadAsync("candidate", "(define staged 17) (fib 37)", {signal:loading.signal});
  assert.throws(() => a.call("add", [1]), failure("call", /busy/));
  assert.throws(() => a.dispose(), failure("dispose", /busy/));
  await assert.rejects(a.callAsync("add", [1]), failure("call", /busy/));
  assert.equal(b.call("add", [2]), 7);
  loading.abort();
  await assert.rejects(pending, failure("load", /recursive:\d+:\d+: execution cancelled/));
  assert.equal(a.disposed, false);
  assert.throws(() => a.load("verify", "staged"), /unbound symbol/);
  assert.equal(await a.loadAsync("retry", "(define staged 2) (add staged)"), "42");

  const calling = new AbortController();
  const interrupted = a.callAsync("fib", [25], {signal:calling.signal});
  // Use a real event-loop turn to catch implementations that only yield
  // microtasks or check the signal before starting.
  const timer = setTimeout(() => calling.abort(), 0);
  try {
    await assert.rejects(interrupted, failure("call", /recursive:\d+:\d+: execution cancelled/));
  } finally { clearTimeout(timer); }
  await assert.rejects(a.callAsync("fib", [12], {signal:calling.signal}), failure("call", /cancelled/));
  assert.equal(await a.callAsync("fib", [12]), 144);
  const effect = new AbortController();
  const continuation = a.callAsync("delayed", [25], {signal:effect.signal});
  effect.abort();
  await assert.rejects(continuation, failure("call", /recursive:\d+:\d+: execution cancelled/));
  assert.equal(await a.callAsync("delayed", [12]), 144);
  await assert.rejects(a.callAsync("fib", [37], {steps:4096}), /execution step budget exhausted/);
  await assert.rejects(a.callAsync("fib", [55]), /evaluation depth limit/);
  assert.equal(a.call("fib", [12]), 144);
  assert.equal(await a.loadAsync("continued", "(fib 12)"), "144");
  assert.deepEqual(await a.callAsync("echo", [data]), data);
  console.log("Async execution: in-flight abort, timer delivery, rollback, isolation and recovery passed");
  a.dispose();
  a.dispose();
  assert.equal(a.disposed, true);
  assert.throws(() => a.call("add", [2]), failure("call", /disposed/));
  assert.throws(() => a.load("retry", "42"), failure("load", /disposed/));
  await assert.rejects(a.callAsync("add", [2]), failure("call", /disposed/));
  assert.equal(b.call("add", [2]), 7);
  const c = await createSession(module, {steps:0});
  try {
    assert.throws(() => c.call("add", [1]), /unknown script function/);
    assert.throws(() => c.load("new", "1"), /step budget/);
    assert.equal(c.load("new", "1", {steps:1}), "1");
  } finally { c.dispose(); }
  console.log("Disposal: idempotence, stale calls, surviving sessions and fresh defaults passed");
} finally {
  a.dispose();
  b.dispose();
}
