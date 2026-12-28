const pageSize = 65536;
const initial = 18; // linker minimum verified in scripts/bounded-wasm.mjs
const exhausted = Symbol("Wasm growth denied");
const stackExhausted = Symbol("Wasm stack exhausted");

export async function load(bytes, operation = "eval", {physicalMemoryBytes = 128 * 1024 * 1024} = {}) {
  if (!Number.isSafeInteger(physicalMemoryBytes) || physicalMemoryBytes < initial * pageSize ||
      physicalMemoryBytes > 2 ** 32)
    throw new RangeError(`physicalMemoryBytes must be an integer from ${initial} Wasm pages to 4 GiB`);
  const module = bytes instanceof WebAssembly.Module ? bytes : await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(module);
  if (!imports.some(x => x.module === "env" && x.name === "memory" && x.kind === "memory") ||
      !imports.some(x => x.module === "env" && x.name === "forma_grow_v1" && x.kind === "function"))
    throw new TypeError("Expected a bounded Forma module; rebuild with scripts/build-wasm.mjs");
  const maximum = Math.floor(physicalMemoryBytes / pageSize);
  const memory = new WebAssembly.Memory({initial, maximum});
  function grow(pages) {
    try { return memory.grow(pages >>> 0); }
    catch (error) {
      if (error instanceof RangeError) throw exhausted;
      throw error;
    }
  }
  function initialize() {
    try {
      const {exports} = new WebAssembly.Instance(module, {env:{memory, forma_grow_v1:grow}});
      if (exports.memory !== memory) throw new TypeError("Expected imported Forma memory");
      return bind(exports, operation);
    } catch (error) {
      if (error === exhausted) throw new RangeError("Physical memory limit too small for output buffer");
      throw error;
    }
  }
  let invoke = initialize();
  function run(source, options) {
    if (options && "physicalMemoryBytes" in Object(options))
      throw new TypeError("physicalMemoryBytes can only be set at instance creation");
    try { return invoke(source, options); }
    catch (error) {
      if (error !== exhausted && error !== stackExhausted && !(error instanceof WebAssembly.RuntimeError)) throw error;
      // Never call the interrupted allocator again. Clear its arena and
      // recreate globals and function bindings without a second linear heap.
      invoke = null;
      new Uint8Array(memory.buffer).fill(0);
      invoke = initialize();
      if (error === stackExhausted) throw new Error("Physical Wasm stack limit exhausted");
      if (error !== exhausted) throw error;
      throw new Error("Physical memory limit exhausted");
    }
  }
  return Object.freeze(Object.defineProperties(run, {
    physicalMemoryBytes: {value:maximum * pageSize},
    linearMemoryBytes: {get:() => memory.buffer.byteLength},
  }));
}

function bind(e, operation) {
  const mode = ["eval", "check", "run", "trace"].indexOf(operation);
  if (mode < 0 || (!e.forma_api && !(mode === 0 && e.forma_eval))) {
    throw new Error(`Missing Forma Wasm operation ${operation}`);
  }
  e.__wasm_call_ctors?.();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const capacity = 65536;
  const output = e.blood_alloc(capacity, 16);
  const entry = e.forma_api ? "forma_api" : "forma_eval";
  const work = e[`${entry}_work`];
  const temporary = e[`${entry}_temporary`];
  const limited = temporary ?? e.forma_api_solver ?? work ?? e[`${entry}_limits`] ?? e[`${entry}_budget`] ?? e[`${entry}_limited`];
  if (!output) throw new Error("output allocation failed");
  return (source, options) => {
    let limits;
    if (options !== undefined) {
      const {steps = 1_000_000, requests = 10_000, depth = 128,
        memoryBytes = 64 * 1024 * 1024, temporaryBytes = 64 * 1024 * 1024, outputBytes = capacity,
        parseNodes = 100_000, parseDepth = 128, checkSteps = 1_000_000,
        lowerSteps = 1_000_000, expandSteps = 1_000_000, solverSteps = 1_000_000, signal} = options;
      if (signal?.aborted) throw new Error("execution cancelled");
      limits = [steps, requests, depth, memoryBytes, outputBytes, parseNodes, parseDepth, checkSteps];
      if (work) limits.push(lowerSteps, expandSteps);
      else if (options.lowerSteps !== undefined || options.expandSteps !== undefined)
        throw new Error("Missing Forma Wasm lowering and expansion limits");
      if (depth > 128 || parseDepth > 128 || [...limits, solverSteps, temporaryBytes].some(n => !Number.isInteger(n) || n < 0 || n > 0xffffffff))
        throw new RangeError("Expected unsigned 32-bit limits and depth <= 128");
      if (e.forma_api_solver) limits.push(solverSteps);
      else if (mode !== 0 && options.solverSteps !== undefined)
        throw new Error("Missing Forma Wasm solver limits");
      if (temporary) limits.push(temporaryBytes);
      else if (options.temporaryBytes !== undefined) throw new Error("Missing Forma Wasm temporary allocation limits");
      if (!e[`${entry}_limits`]) {
        if (options.parseNodes !== undefined || options.parseDepth !== undefined || options.checkSteps !== undefined)
          throw new Error("Missing Forma Wasm parser and checker limits");
        limits.length = 5;
      }
      if (!e[`${entry}_limits`] && !e[`${entry}_budget`]) {
        if (options.memoryBytes !== undefined || options.outputBytes !== undefined ||
            !(e.forma_api ? e.forma_api_limited : e.forma_eval_limited))
          throw new Error("Missing Forma Wasm budget support");
        limits.length = 3;
      }
    }
    const input = encoder.encode(source);
    if (input.length > (options?.memoryBytes ?? 64 * 1024 * 1024))
      throw new Error("input: memory budget exhausted");
    const ptr = e.blood_alloc(input.length || 1, 16) >>> 0;
    if (!ptr) throw new Error("input allocation failed");
    let interrupted = false;
    try {
      new Uint8Array(e.memory.buffer, ptr, input.length).set(input);
      const n = limits
        ? (e.forma_api ? limited(ptr, input.length, output, capacity, mode, ...limits)
          : limited(ptr, input.length, output, capacity, ...limits))
        : (e.forma_api ? e.forma_api(ptr, input.length, output, capacity, mode)
          : e.forma_eval(ptr, input.length, output, capacity));
      if (n === -1) throw new Error("invalid UTF-8 or result exceeds 64 KiB");
      const value = decoder.decode(new Uint8Array(e.memory.buffer, output, Math.abs(n)));
      if (n < 0) throw new Error(value);
      return value;
    } catch (error) {
      interrupted = error === exhausted || error instanceof WebAssembly.RuntimeError;
      if (interrupted && e.forma_stack_fault?.value) throw stackExhausted;
      throw error;
    } finally {
      if (!interrupted) e.blood_free(ptr, input.length || 1);
    }
  };
}
