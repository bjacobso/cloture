# Embedding Forma

[Forma v2](README.md) · Run commands from the repository root.

## Blood scripts

Blood applications can own a [Script](embed.blood), load definitions with `load_script` and call them repeatedly via `call_script`. This experimental API is for trusted programs. Each load stages a copy of the session and commits only on success.

Blood applications can use `invoke_script` with explicit grants and a pure callback. `.Record` returns successful data and `.Handle` can return a typed failure. Both record events for `.Replay`. A failure must be declared by that operation and its payload must match the declared type, including during replay. See the [record/replay tests](journal.blood). External I/O callbacks remain planned.

### Persistent native sessions · `forma-session/v1`

Python and JavaScript expose structured engine failures as `FormaError.diagnostic` when available. `message` preserves the rendered text, `detail` gives the explanation, `code` identifies `general`, `unbound`, `budget` or `cancelled`, and `frames` lists macro expansions in order. `primary` is null or `{path,line,column}` with one-based UTF-8 byte columns. Transport and buffer errors may have only text. LSP publishes `code` and `data.{primary,frames}`, converting displayed ranges to UTF-16.

Run `node scripts/build-native.mjs` with Blood 0.0.19, a C compiler, `nm` and `llvm-objcopy` (Linux: `objcopy`), then `python3 bench/native.py`. Deploy `build/forma-worker-v1` alongside `build/libforma-v1.dylib` on macOS or `build/libforma-v1.so` on Linux. Tested on macOS arm64. From the repository root:

```python
from native.forma import Session

with Session(steps=50_000, physical_memory_bytes=64 << 20) as session:
    session.load("prices", "(define base 40)")
    session.load("shop", "(define price [order] (+ base (get order :extra)))")
    print(session.call("price", [{"extra": 2}]))  # 42
```

The [Python binding](native/forma.py) uses `ctypes`. Set `physical_memory_bytes` at creation to run the session in a private process with a capped Blood heap. Omitting it keeps the original in-process worker thread with a shared host heap. Each session owns one live Blood `Script`. The binding serializes requests per session. Use separate sessions for parallel execution. The context manager closes the session; explicit `close()` is also safe to repeat.

`session.heap_bytes` reports current engine mappings in isolated mode. The cap covers live page-rounded allocations, including the two 1 MiB exchange buffers and retained state. It excludes stacks, system-library overhead, Python allocations and the host's separate recovery log. On exhaustion, the host replaces the worker and synchronously replays successful loads before raising `FormaError`. Retry a smaller operation on the same session. If recovery fails, the binding closes the session. See [native isolation](native/README.md#isolated-workers) for costs and deployment details.

Use `None`, booleans, signed 64-bit integers, finite floats, strings, `Keyword(":active")`, lists and dictionaries with nonempty string keys. Keys omit the leading colon. Per-call keyword limits override defaults using the [Blood field names](#execution-limits). The native API accepts trusted standalone scripts and offline calls. See the [C header](native/forma.h) and [wire protocol](native/README.md) for other hosts.

From a second Python thread, call `session.cancel()` to signal a running
request in either native mode. It returns false when idle. Wait for the
request to finish: a checkpoint raises `FormaError`, while short work
may finish before the signal is observed. Failed loads leave prior
definitions available. A paused debugger still needs its callback to return.

### Read-only session operations

Rebuild the native and Wasm session engines before using these additive
methods on Python and JavaScript sessions. All take `(path, source)` with
the same optional limits as `load`. None enter the session recovery log.

* `outline` reads top-level forms without expansion and returns records with
  `start`, `end` (half-open UTF-8 byte offsets), `line` (one-based), `kind`
  and `name`. It identifies `define`, `signature`, `type` and `macro`; other
  forms have kind `expression` and an empty name. This is syntax only.
* `inspect` returns inferred signatures without executing the program.
* `probe` checks and runs a submission on a temporary copy and returns the
  rendered result. Even successful definitions are discarded.

### Pause a pure call

Rebuild both engines and run `node bench/debug.mjs` for the task list
example. `debug` runs a checked call with one breakpoint. Use an exact
expression location (`path:line:column`), including the leading slash for
bundle paths. Here `view` calls `matches` inside its filter callback:

```js
const view = await session.debug("view", [model], "/tasks.lisp:13:30",
  async ({site, depth, bindings}) => {
    console.log(site, depth, Object.fromEntries(bindings));
    await waitForContinue(); // supplied by the debugger UI
  });
```

In Python, `session.debug("view", [model], "/tasks.lisp:13:30", print)`
uses a synchronous callback on the calling thread. It requires an
in-process session. Returning from the callback resumes execution. In
JavaScript the session waits for the returned promise. Avoid calling
the same session from the callback. A missed breakpoint runs to completion.

The snapshot contains evaluation depth and pairs of resolved names
and printed values. Names retain their scope IDs to distinguish shadowed
bindings. Only the first visit pauses. The snapshot is read-only with
respect to the running program. Printing and transporting locals consume
the call's budgets and may expose sensitive data to the debugger. Use a
trusted host. The breakpoint is local to this request and never enters
the recovery log.

### Persistent Wasm sessions · `forma-session/v1`

Build with `node scripts/build-wasm.mjs` and test with `node bench/sessions.mjs`. The [JavaScript module](wasm/session.mjs) accepts Wasm bytes or a compiled `WebAssembly.Module`. Compile once and create a session per independent script environment:

```js
import {readFile} from "node:fs/promises";
import {createSession} from "./wasm/session.mjs";

const module = await WebAssembly.compile(await readFile("build/forma-session-v1.wasm"));
const session = await createSession(module, {steps: 50_000, physicalMemoryBytes: 32 * 1024 * 1024});
try {
  session.load("prices", "(define base 40)");
  session.load("shop", "(define price [order] (+ base (get order :extra)))");
  console.log(session.call("price", [{extra: 2}])); // 42
} finally {
  session.dispose();
}
```

`load(path, source, options)` returns the last printed expression or `""`. Each successful load adds checked definitions to the same Blood `Script`. A failed load leaves previous bindings intact. `call(name, args, options)` invokes a named function directly with structured data. Each operation gets fresh [limits](#execution-limits) with optional overrides. Catch `FormaError` for language failures; `operation` identifies the failing method and `message` includes the diagnostic. Disposing twice is safe. Calls after disposal fail.

Use `null`, booleans, strings, numbers, signed 64-bit `bigint`, arrays and plain objects. Field `name` maps to `:name`. Safe integers return as numbers, larger integers as `bigint`. Import `Keyword` and `Float` for `new Keyword(":ready")` and whole floats such as `new Float(1)`. Arguments are data, never evaluated as source. Functions and tagged values must be converted to data in Forma.

Each session owns private Wasm linear memory. Binaryen Asyncify suspends its Blood loop between calls. Rebuild the persistent module and deploy it with the matching adapter: the build uses Binaryen's `wasm-dis` and `wasm-as` to route growth through the host. The existing `forma.wasm` and `forma-api.wasm` remain stateless.

The bounded **stateless** artifacts also guard the linker's 1 MiB linear
stack. `bench/wasm.mjs` reports `Physical Wasm stack limit exhausted`
when a descending frame would cross its lower bound. It clears linear
memory and recreates the instance before the next call. Other Wasm
traps are rethrown after reset. A host using the raw bounded artifacts
can read the exported `forma_stack_fault` flag after a trap and must
discard the interrupted instance. This physical limit is independent of
the source depth budget: lowering a flat sequence creates nested calls.

#### Limiting session memory

Set `physicalMemoryBytes` at creation only. The default is 128 MiB. The adapter accepts integer byte counts from 9 MiB to 4 GiB and rounds down to whole 64 KiB pages. The engine enforces that maximum across requests, including retained definitions, the 8 MiB linear stack, the 256 KiB Asyncify buffer and two 1 MiB exchange buffers. Creation fails if these do not fit; allow at least 12 MiB for small scripts. Read `session.physicalMemoryBytes` for the effective ceiling and `session.linearMemoryBytes` for current linear memory capacity. Capacity can stay high after recovery and reads as zero after disposal.

If growth fails, the adapter clears the same memory, creates a fresh instance and synchronously replays successful offline loads before reporting `FormaError` with `Physical memory limit exhausted`. A smaller operation can then use earlier definitions. Calls and failed loads are excluded from replay. Recovery can take as long as reloading the script. A failed recovery or unrelated trap closes the session.

The JavaScript recovery log retains encoded loads up to a separate byte allowance equal to the linear memory ceiling. A load that would exceed it fails before execution. Disposal releases both the log and the instance. The ceiling excludes JavaScript objects, engine overhead and other host allocations. Use trusted standalone scripts. Loads and ordinary calls are offline. Only `invokeAsync` can use explicitly granted host services.

#### Invoking a service-backed action

`await session.invokeAsync(name, args, {grants, services, signal})` preflights the checked operation names before execution. `services` is a `Map` from operation names to host functions accepting `(args, {signal})`. Each returns or resolves to `{value}` or `{error: "DeclaredFailure", value: payload}`. Blood checks the arguments, replies and declared failures. Host exceptions and malformed replies reject the invocation. An invocation holds the session until all handlers and cleanup finish. Providers must cooperate with cancellation. Acquisition and release receive no abort signal.

The result is `{value, error, events}`. `error` is empty on success; otherwise `value` holds the uncaught typed failure payload. Each event records `operation`, `site`, `arguments`, `error` and `response`. For offline replay, pass `{grants, replay: events}`. Blood checks the operation sequence, arguments and reply contracts, including unused entries. Keep journals private: they contain application data and can include `bigint`. A rejected invocation does not return a partial journal. Each live service exchange has a 1 MiB reply buffer charged to temporary storage; the whole encoded invocation and result must each fit the session's 1 MiB message limit.

#### Cancelling a running evaluation

Use `loadAsync` or `callAsync` with an `AbortSignal`. Both return promises and accept the same arguments as `load` and `call`. Rebuild the persistent module alongside the JS adapter to enable these operations.

```js
const session = await createSession(module);
try {
  session.load("lib", "(define fib [n] (if (< n 2) n (+ (fib (- n 1)) (fib (- n 2)))))");
  const controller = new AbortController();
  const pending = session.callAsync("fib", [25], {signal: controller.signal});
  controller.abort();
  try {
    await pending;
  } catch (error) {
    if (!error.message.includes("execution cancelled")) throw error;
  }
  console.log(session.call("fib", [5])); // 5
} finally {
  session.dispose();
}
```

`loadAsync` can also be interrupted while reading source or checking types. `callAsync` checks for cancellation while validating structured arguments. The reader yields every 4,096 source bytes, including inside comments and strings. The reader, checker and evaluator also yield when their respective remaining node or step counts reach a multiple of 1,024.

Lowering, lexical resolution, template macros and typed forms also yield every 1,024 traversal steps. Result formatting polls every 1,024 values and every 4,096 bytes scanned in quoted strings. Structured calls encode the JSON reply incrementally, yielding as the buffer grows. An interrupted load discards staged definitions even when evaluation has finished and only formatting remains.

An abort at a checkpoint rejects with `FormaError`. Compiler diagnostics identify the source location and phase, for example `app:1:4096: execution cancelled during parsing`. Wait for the promise to settle before reusing or disposing of that session. Other sessions remain independent. Short requests can finish before the first yield. Request decoding, some solver operations, individual primitives and JavaScript data conversion still run synchronously, so cancellation latency varies. Synchronous `load` and `call` check the signal only before entry.

## Stateless Wasm

For browser or Node embedding, run `node scripts/build-wasm.mjs` with Blood, wasm-ld and Binaryen on PATH. This produces `build/forma.wasm` for dynamic evaluation and `build/forma-api.wasm` for checking and evaluation. The [adapter](bench/wasm.mjs) accepts `load(bytes, "check")`, `load(bytes, "run")` `load(bytes, "trace")` and `load(bytes, "eval")` for standalone scripts in the combined build. See the [packaging measurements](bench/README.md#split-wasm-builds).

### Stateless Wasm memory limits

```js
import {readFile} from "node:fs/promises";
import {load} from "./bench/wasm.mjs";

const module = await WebAssembly.compile(await readFile("build/forma-api.wasm"));
const check = await load(module, "check", {physicalMemoryBytes: 16 * 1024 * 1024});
console.log(check("(+ 40 2)")); // Int
console.log(check.linearMemoryBytes, check.physicalMemoryBytes); // current capacity, ceiling
```

Each `load` creates private linear memory, even when sharing a compiled module. `physicalMemoryBytes` defaults to 128 MiB, rounds down to 64 KiB pages and cannot change per call. The module requires 18 pages plus room for a 64 KiB output buffer. Start with at least 2 MiB for small scripts. The maximum is 4 GiB. These limits cover Wasm linear memory; JavaScript source encoding, results and engine overhead are separate.

If growth fails, the adapter clears the arena and reinstantiates the module before throwing `Physical memory limit exhausted`. Retry a smaller program on the same function. Memory capacity can stay high after recovery. Per-call logical budgets still apply independently.

Deploy the rebuilt modules with the matching adapter. Both import `env.memory` and `env.forma_grow_v1`. Direct hosts that require the previous import-free interface can use `build/forma.freestanding.wasm` and `build/forma-api.freestanding.wasm`. Those variants lack configurable ceilings, so the adapter rejects them.

## Execution limits

| CLI setting | Blood `Budget` field | Default |
| --- | --- | ---: |
| `FORMA_PARSE_NODES` | `parse_nodes` | 100,000 |
| `FORMA_PARSE_DEPTH` | `parse_depth` | 128 |
| `FORMA_LOWER_STEPS` | `lower_steps` | 1,000,000 |
| `FORMA_EXPAND_STEPS` | `expand_steps` | 1,000,000 |
| `FORMA_CHECK_STEPS` | `check_steps` | 1,000,000 |
| `FORMA_SOLVER_STEPS` | `solver_steps` | 1,000,000 |
| `FORMA_STEPS` | `steps` | 1,000,000 |
| `FORMA_REQUESTS` | `requests` | 10,000 |
| `FORMA_DEPTH` | `depth` | 128 |
| `FORMA_MEMORY_BYTES` | `memory_bytes` | 67,108,864 (64 MiB) |
| `FORMA_TEMPORARY_BYTES` | `temporary_bytes` | 67,108,864 (64 MiB) |
| `FORMA_OUTPUT_BYTES` | `output_bytes` | 1,048,576 (1 MiB) |

Zero is a real limit. Depth starts at zero and cannot exceed 128. One CLI invocation shares its allowances across files, argument evaluation and execution. Each REPL submission starts fresh, including after an unsuccessful edit.

```sh
FORMA_PARSE_NODES=4 ./forma project check examples/shop.json
# /shop.lisp:1:1: parser node budget exhausted
FORMA_CHECK_STEPS=0 ./forma check examples/factorial.lisp
FORMA_STEPS=3 ./forma run examples/factorial.lisp
# examples/factorial.lisp:6:12: execution step budget exhausted
FORMA_REQUESTS=0 ./forma run examples/console.lisp
# examples/console.lisp:8:11: service request budget exhausted
```

Blood hosts can set `script.limits` for a fresh allowance per load or call. To share the remaining counters between operations, pass the same mutable `Budget` and an `Atomic<bool>` to `load_script_with_budget`, `load_project_with_budget` and `invoke_script_with_budget`. `evaluate_with_budget` runs a fresh unchecked script.

```blood
let script = forma.new_script()
let budget = forma.Budget { steps: 500, requests: 0, depth: 32 }
let cancel = Atomic.new<bool>(false)
let _ = forma.load_script_with_budget(mut script, "lib", "(define inc [n] (+ n 1))", mut budget, cancel)?
let result = forma.invoke_script_with_budget(script, "inc", [.Int(41)], [], .Offline, mut budget, cancel)?
```

Set `cancel.store(true, std.sync.Ordering.Release)` to request cancellation. Blood script and project loads poll the flag during parsing, lowering, name resolution, expansion, type checking and result formatting. A `.Controlled` service callback receives the same flag so it can cooperate during a call. The interpreter checks at step boundaries and around callbacks. It cannot interrupt a blocked callback. Exhaustion and cancellation bypass Lisp `catch`. Failed loads discard staged changes; consumed allowances and completed host calls are never rolled back. See [compiler](checkpoint.blood) and [host tests](budget.blood).

**Parsing** counts atoms, strings and enclosing forms. Quote shorthand counts its wrapper and operator, then the quoted expression. The nesting limit applies independently of evaluation depth. Prelude, module and argument reads draw from the same allowance. The REPL charges both its initial read to identify the submission and any reads to load or rebuild cells.

**Lowering** charges source visits, destructuring, temporary-name searches and lexical resolution. **Expansion** charges each top-level form, macro traversal, template substitution, spliced arguments, typed form slots, reference type substitution and lowering of generated syntax. The configurable expansion allowance replaces the old fixed 10,000-visit macro counter. The separate expansion depth limit remains 128. For example, a standalone `42` consumes two lowering steps and one expansion step.

Use `lowerSteps` and `expandSteps` in JavaScript or `lower_steps` and `expand_steps` in Python and Blood. Rebuild the engine with the adapters. Blood hosts can use `budget.clone()` when they need an independent allowance..

**Checking** charges visits to expanded syntax, inference, unification, occurs checks, alias expansion, type traversal during generalization and finalization, and host data validation. Unchecked `eval` skips static checking.

**Solver work** has its own allowance: `solverSteps` in JavaScript, `solver_steps` in Blood and Python, or `FORMA_SOLVER_STEPS` on the CLI. It counts root lookups and links followed, type resolution, variable collection, scheme instantiation and substitution, record row scans, literal union membership, class constraints and effect labels. Resolving signatures for diagnostics also spends solver steps. A low limit can therefore return `solver step budget exhausted` while preparing a type error.

For example, `session.load("answer", "42", {checkSteps:4, solverSteps:4})` spends both allowances exactly. Host invocation shares solver work across signature specialization, argument checking, result type resolution and service validation, including replay. Failed requests keep work charged to the supplied Blood budget. These counters measure selected operations; internal copies, sorting and text formatting can still take variable time.

**Execution** steps cover evaluated expressions, declarations, general function applications, effect nodes, and element work in collection operations and structural equality. Local providers, live calls and replay each consume a request before dispatch. Exact counts may change with compiler optimizations.

`node bench/step-sweep.mjs` checks each execution allowance from zero
through first success for ten programs on native, Wasm and standalone.
It compares failure locations as well as values. Exact costs of application
dispatch, generated declarations, collection traversal and effect lowering
are implementation-defined. Do not use a step count from another release
as a portable execution guarantee.

**Memory** counts cumulative logical allocations. Charges include source bytes (both staging and reading project files), 32 bytes per evaluated expression, declaration, application or effect step, and the payloads of strings, copied values, host data and result buffers. Releasing a value does not replenish the allowance.

**Temporary allocations** have a separate cumulative allowance. Use `temporaryBytes` in JavaScript, `temporary_bytes` in Python and Blood, or `FORMA_TEMPORARY_BYTES` on the CLI. For example, `session.load("app", source, {temporaryBytes: 4 * 1024 * 1024})` allows 4 MiB of logical scratch space for the entire load. The diagnostic identifies the phase that ran out. Failed reservations leave the remaining bytes intact; earlier successful charges stay spent even on rollback.

The compiler charges source staging, parser nodes, syntax copies, macro splices, plans, scope entries and type-solving buffers. Runtime charges include expression slots, frames, collection construction, intermediate strings, effects, host arguments and response encoding. Examples of logical costs are 64 bytes per parser node, 8 per child index, 32 per value slot and 48 per frame entry. JSON escaping reserves up to six bytes per input byte plus two quotes per chunk. A checked `1` currently spends 443 temporary bytes compiling and 32 evaluating. The same operation can consume both memory allowances.

Persistent sessions accept cumulative memory and temporary budgets above 4 GiB. JavaScript accepts nonnegative safe integers and Python accepts unsigned 64-bit integers. For example, `{memoryBytes: 8 * 2**30}` allows 8 GiB of cumulative charges, leaving the physical ceiling and other limits unchanged. Use multiplication for wide counts: JavaScript bit shifts truncate to 32 bits. Rebuild the session engine before using wide budgets.

These counts estimate selected allocations independently of the target allocator. They do not cap physical heap usage, peak live memory, retained session state, internal copies, request JSON decoding, callback work or elapsed time. Continue to use trusted inputs.

**Output** counts UTF-8 bytes, including escaping and delimiters, excluding diagnostics and the CLI's trailing newline. `emit-json` counts the complete artifact. Host data counts as its printed Forma representation; journal entries also charge the operation, site, arguments, error name and response. A callback may already have run when its response exceeds a limit. See [byte limit tests](memory.blood).

The synchronous [Wasm adapter](bench/wasm.mjs) accepts `run(source, {parseNodes: 100, parseDepth: 16, checkSteps: 1000, steps: 500, requests: 0, depth: 32, memoryBytes: 8192, outputBytes: 256, signal})`. Counts are unsigned 32-bit integers. Each call starts with fresh bindings. The adapter caps output at 64 KiB and checks `AbortSignal` before entry only. Run `node bench/budgets.mjs` after building the CLI and both Wasm bundles.

## Editing a single file

Start a dedicated native Python or Wasm JavaScript session and call
`session.revise("app", source)` with the complete file for each revision.
Use `session.probe("test", "(total 5)")` to compare results without committing
an expression. Resubmit an earlier source to undo. The returned text gives
the successful revision number, reused and rechecked counts and affected
names, or the reason for a full rebuild. Errors leave the session unchanged.
An ordinary `load` ends incremental editing; start a new session to resume.

Files consisting of functions and eager values qualify when at least one
binding name survives. Reordering, inserting or deleting a definition
preserves independent bindings. A reference to a deleted name rejects
the edit. Adding, removing or editing a signature invalidates the
definition and its transitive callers. The reader and resolver visit the whole file.
The checker and evaluator receive only changed forms and their transitive
dependents. Eager values are evaluated in source order. Forward references
across eager initializers require checking the full sequence. Reused
closures keep their original source locations until a rebuild. Every 30th
successful file or project revision checks the full source in a fresh arena.
This releases old syntax and closures in batches. Allow enough per-request
budget for a full check. A failed checkpoint keeps the previous revision
and retries the checkpoint on the next edit. The Python and Wasm adapters
start a new recovery log at each checkpoint; `session.recoveryBytes` reports
encoded log bytes in Wasm. Linear memory can keep its high-water capacity.
The CLI retains one undo and the browser keeps 30 sources independently.
Projects and UI contracts require a
full check on initial load. A file submitted with `revise` may define mutually recursive
functions. Interactive REPL cells retain their sequential scope: a replacement
cannot start using a name introduced by a later cell.

## Editing a project

Use `session.reviseProject(bundle)` in Wasm or `session.revise_project(bundle)`
in Python, starting with the initial `forma-source/v1` bundle. Each call
returns a report. The first call links the project and caches the resolved
module scopes and roots. Single-module function body changes can reuse them,
including edits to imported functions. Adding global dependencies, changing
declarations, imports, exports or multiple files, and projects with macros,
instances or top-level expressions conservatively rebuild. `session.project`
remains the clean execution path and returns the program result.

Wasm accepts a synchronous validator as the second argument. It receives a
temporary `call(name, args)` function. Throw to reject the revision; the
adapter restores the committed session by replaying its recovery log.
Accepted submissions retain full source bundles in that bounded log.
