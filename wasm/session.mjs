// One private linear memory and one suspended Blood frame per session.
export const version = "forma-session/v1";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal:true, ignoreBOM:true});
const capacity = 1024 * 1024;
const stackSize = 256 * 1024;
const pageSize = 65536;
const initialPages = 144; // --initial-memory in scripts/session-engine.mjs
const defaultPhysicalBytes = 128 * capacity;
const exhausted = Symbol("Wasm memory growth denied");
// Outside the range of signed byte counts returned by write_result.
const checkpoint = -2147483647;
const service = -2147483645, maskedService = -2147483644;
const paused = -2147483643;
const yieldToHost = () => new Promise(resolve => setTimeout(resolve, 0));

export class FormaError extends Error {
  constructor(operation, message, diagnostic) {
    super(message);
    this.name = "FormaError";
    this.operation = operation;
    this.diagnostic = diagnostic;
  }
}

export class Keyword {
  constructor(value) {
    if (typeof value !== "string" || !value.startsWith(":") || value.length < 2)
      throw new TypeError("Expected a keyword such as :active");
    this.value = value;
    Object.freeze(this);
  }
}

// Use Float for whole-valued floats so round trips retain the Forma type.
export class Float {
  constructor(value) {
    if (!Number.isFinite(value)) throw new TypeError("Expected a finite float");
    this.value = value;
    Object.freeze(this);
  }
}

function encode(value, tokens, depth = 0) {
  if (depth > 128) throw new RangeError("Host data depth limit");
  if (value === null) tokens.push("n");
  else if (typeof value === "boolean") tokens.push(value ? "t" : "f");
  else if (typeof value === "string") tokens.push("s" + value);
  else if (value instanceof Keyword) tokens.push(value.value);
  else if (value instanceof Float) tokens.push("d" + value.value);
  else if (typeof value === "bigint") {
    if (BigInt.asIntN(64, value) !== value) throw new RangeError("Expected signed 64-bit Int");
    tokens.push("i" + value);
  } else if (typeof value === "number") {
    if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))
      throw new RangeError("Use bigint for large integers and Float for whole floats");
    tokens.push((Number.isInteger(value) ? "i" : "d") + value);
  } else if (Array.isArray(value)) {
    tokens.push("v" + value.length);
    for (const item of value) encode(item, tokens, depth + 1);
  } else if (typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    const keys = Object.keys(value);
    tokens.push("r" + keys.length);
    for (const key of keys) {
      if (!key) throw new TypeError("Empty record field");
      tokens.push(":" + key);
      encode(value[key], tokens, depth + 1);
    }
  } else throw new TypeError("Expected Forma data");
}

function decode(text) {
  const tokens = JSON.parse(text);
  let i = 0;
  function next(depth=0) {
    if(depth>128) throw new RangeError("Host data depth limit");
    const token = tokens[i++];
    const payload = token.slice(1);
    switch (token[0]) {
      case "n": return null;
      case "t": return true;
      case "f": return false;
      case "s": return payload;
      case ":": return new Keyword(token);
      case "i": return Number.isSafeInteger(Number(payload)) ? Number(payload) : BigInt(payload);
      case "d": return Number.isInteger(Number(payload)) ? new Float(Number(payload)) : Number(payload);
      case "v": case "r": {
        const length=Number(payload);
        if(!Number.isSafeInteger(length)||length<0||length>tokens.length-i) throw new Error("Invalid Forma data length");
        if(token[0]==="v") return Array.from({length},()=>next(depth+1));
        return Object.fromEntries(Array.from({length},()=>[tokens[i++].slice(1),next(depth+1)]));
      }
      default: throw new Error("Invalid Forma data");
    }
  }
  const result = next();
  if (i !== tokens.length) throw new Error("Trailing Forma data");
  return result;
}

// Workspaces use the same typed data tokens as calls. Keep this separate
// from host JSON conversion: a whole Float and a wide Int need their tags.
export function packModel(model) {
  const tokens=[];
  function visit(v,path,depth) {
    if(depth>128) throw Error(`${path}: model depth limit`);
    if(Array.isArray(v)) {
      tokens.push(`v${v.length}`);
      for(let i=0;i<v.length;i++) visit(v[i],`${path}[${i}]`,depth+1);
    } else if(v!==null&&typeof v==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(v))) {
      const keys=Object.keys(v);
      tokens.push(`r${keys.length}`);
      for(const k of keys) {
        if(!k) throw Error(`${path}: empty field name`);
        tokens.push(":"+k);
        visit(v[k],`${path}.${k}`,depth+1);
      }
    } else {
      try { encode(v,tokens,depth); }
      catch(e) { throw Error(`${path}: ${e.message}`); }
    }
  }
  visit(model,"model",0);
  return tokens;
}

export function unpackModel(tokens) {
  if(!Array.isArray(tokens)||!tokens.every(t=>typeof t==="string")) throw Error("Invalid model tokens");
  const text=JSON.stringify(tokens);
  const value=decode(text);
  if(JSON.stringify(packModel(value))!==text) throw Error("Noncanonical workspace model");
  return value;
}

function limits({steps=1_000_000, requests=10_000, depth=128, memoryBytes=64*capacity,
                 outputBytes=capacity, parseNodes=100_000, parseDepth=128, checkSteps=1_000_000,
                 lowerSteps=1_000_000, expandSteps=1_000_000, solverSteps=1_000_000, temporaryBytes=64*capacity}) {
  const values = [steps, requests, depth, memoryBytes, outputBytes, parseNodes, parseDepth, checkSteps,
    lowerSteps, expandSteps, solverSteps, temporaryBytes];
  if (depth > 128 || parseDepth > 128 || values.some((n,i) =>
      !Number.isSafeInteger(n) || n < 0 || (i !== 3 && i !== 11 && n > 0xffffffff)))
    throw new RangeError("Expected unsigned safe allocation counts, other limits unsigned 32-bit and depth <= 128");
  if (memoryBytes > 0xffffffff || temporaryBytes > 0xffffffff) {
    values.push(Math.floor(memoryBytes / 2**32), Math.floor(temporaryBytes / 2**32));
    values[3] %= 2**32;
    values[11] %= 2**32;
  }
  return values;
}

export async function createSession(bytes, defaults = {}) {
  const module = bytes instanceof WebAssembly.Module ? bytes : await WebAssembly.compile(bytes);
  if (!WebAssembly.Module.exports(module).some(x => x.name === "forma_session_v1"))
    throw new TypeError(`Expected ${version} module`);
  const base = {...defaults};
  limits(base);
  const {physicalMemoryBytes = defaultPhysicalBytes} = base;
  if (!Number.isSafeInteger(physicalMemoryBytes) || physicalMemoryBytes < initialPages * pageSize ||
      physicalMemoryBytes > 2 ** 32)
    throw new RangeError("physicalMemoryBytes must be an integer from 9 MiB to 4 GiB");
  const maximum = Math.floor(physicalMemoryBytes / pageSize);
  const ceiling = maximum * pageSize;
  const imports = WebAssembly.Module.imports(module);
  if (!imports.some(x => x.kind === "memory" && x.module === "env" && x.name === "memory") ||
      !imports.some(x => x.kind === "function" && x.module === "env" && x.name === "forma_grow_v1"))
    throw new TypeError("Rebuild the persistent Forma module with bounded memory support");
  let memory = new WebAssembly.Memory({initial:initialPages, maximum});
  // Only successful, offline loads are replayable. Keep their original
  // validated wire messages, never caller-owned options or AbortSignals.
  const committed = [];
  let committedBytes = 0;
  let lastOp, revision = 0;
  const checkpointFor = op => (op === "revise" || op === "reviseProject") &&
    lastOp === op && (revision + 1) % 30 === 0;
  function commit(op, message) {
    if (op === "project" || checkpointFor(op)) {
      committed.length = 0;
      committedBytes = 0;
    }
    revision = lastOp === op ? revision + 1 : 1;
    lastOp = op;
    committed.push(message);
    committedBytes += message.length;
  }
  let e, stack, input, output, status, reply, pending, busy = false;
  function grow(pages) {
    // The engine enforces the maximum. Only a failed grow takes the
    // recovery path; an unrelated allocator or Wasm trap remains fatal.
    try { return memory.grow(pages >>> 0); }
    catch (error) {
      if (error instanceof RangeError) throw exhausted;
      throw error;
    }
  }
  // On rewind, return a length at the message boundary or an abort bit
  // inside the evaluator. Blood owns the transaction across both yields.
  function exchange(_in, _inLen, _out, _outLen, result) {
    if (e.asyncify_get_state() === 2) {
      e.asyncify_stop_rewind();
      return reply;
    }
    status = result;
    if (status===service || status===maskedService || status===paused)
      pending={input:_in,capacity:_inLen,output:_out,length:_outLen};
    e.asyncify_start_unwind(stack);
    return 0;
  }
  function initialize() {
    e = new WebAssembly.Instance(module, {env:{
      memory, forma_exchange_v1:exchange, forma_grow_v1:grow,
    }}).exports;
    if (e.memory !== memory) throw new TypeError("Expected the session to export its imported memory");
    e.__wasm_call_ctors?.();
    stack = e.blood_alloc(stackSize, 16) >>> 0;
    input = e.blood_alloc(capacity, 16) >>> 0;
    output = e.blood_alloc(capacity, 16) >>> 0;
    if (!stack || !input || !output) throw new Error("Session allocation failed");
    new Uint32Array(memory.buffer, stack, 2).set([stack + 8, stack + stackSize]);
    resume();
  }
  function release() {
    e = memory = null;
    committed.length = 0;
    committedBytes = 0;
  }
  function resume(value, closing = false) {
    try {
      if (value !== undefined) {
        reply = value;
        e.asyncify_start_rewind(stack);
      }
      e.forma_session_v1(input, capacity, output, capacity);
      if (!closing) {
        if (e.asyncify_get_state() !== 1) throw new Error("Unexpected Forma session exit");
        e.asyncify_stop_unwind();
      }
    } catch (error) {
      e = null; // Never resume a trapped stack.
      if (error !== exhausted) release();
      throw error;
    }
  }
  try { initialize(); }
  catch (error) {
    release();
    if (error === exhausted) throw new FormaError("create", "Physical memory limit too small for session buffers");
    throw error;
  }
  function send(message) {
    new Uint8Array(memory.buffer, input, message.length).set(message);
    resume(message.length);
  }
  function restoreCommitted(op) {
    try {
      // Zero the entire arena, including allocator state, and reset module
      // globals by reinstantiating over the same capped WebAssembly.Memory.
      new Uint8Array(memory.buffer).fill(0);
      initialize();
      for (const message of committed) {
        send(message);
        while (status === checkpoint) resume(0);
        if (status < 0) throw new Error("Committed load failed during recovery");
      }
    } catch {
      release();
      throw new FormaError(op, "Physical memory limit exhausted; session recovery failed");
    }
  }
  function recover(op, error) {
    if (error !== exhausted) throw error;
    restoreCommitted(op);
    throw new FormaError(op, "Physical memory limit exhausted");
  }
  function acquire(op) {
    if (!e) throw new FormaError(op, "Session disposed");
    if (busy) throw new FormaError(op, "Session busy");
    busy = true;
  }
  function start(op, name, source, args, options, interruptible) {
    if (typeof name !== "string" || !name || typeof source !== "string" || !Array.isArray(args))
      throw new TypeError("Expected name, source text and argument array");
    if (options && "physicalMemoryBytes" in Object(options))
      throw new TypeError("physicalMemoryBytes can only be set at session creation");
    const config = {...base, ...options};
    const tokens = [];
    for (const arg of args) encode(arg, tokens);
    const message = encoder.encode(JSON.stringify({
      op: interruptible ? op + "Async" : op, name, source, args:tokens, limits:limits(config), structured:true,
      checkpoint: checkpointFor(op) ? revision + 1 : undefined,
    }));
    if (message.length > capacity) throw new RangeError("Session request exceeds 1 MiB");
    if (config.signal?.aborted) throw new FormaError(op, "execution cancelled");
    if ((op === "load" || op === "revise" || op === "reviseProject") && !checkpointFor(op) && message.length > ceiling - committedBytes)
      throw new FormaError(op, "Session recovery log limit exhausted");
    send(message);
    return {signal:config.signal, message};
  }
  function result(op, message) {
    const text = decoder.decode(new Uint8Array(e.memory.buffer, output, Math.abs(status)));
    if (status < 0) {
      let diagnostic;
      if (text.startsWith('{"message":')) {
        try { diagnostic=JSON.parse(text); } catch { /* legacy text diagnostic */ }
      }
      throw new FormaError(op,status===-1?"Diagnostic exceeds buffer":diagnostic?.message??text,diagnostic);
    }
    if (op === "load" || op === "revise" || op === "project") {
      commit(op,message);
      return text;
    }
    if (op === "outline") return JSON.parse(text);
    if (op === "inspect" || op === "probe" || op === "reviseProject") return text;
    return decode(text);
  }
  function request(op, name, source, args, options) {
    acquire(op);
    try {
      const {message} = start(op, name, source, args, options, false);
      return result(op, message);
    } catch (error) { recover(op, error); }
    finally { busy = false; }
  }
  // Hold exclusive access until the host has checked its model and view.
  // Only accepted project edits enter the recovery log. Replaying that log
  // also rolls back a successful compilation rejected by the host.
  function reviseProject(bundle, validate, options) {
    const op = "reviseProject";
    acquire(op);
    try {
      const {message} = start(op,"project",JSON.stringify(bundle),[],options,false);
      const report = result(op,message);
      if (validate) {
        let active = true;
        try {
          const response = validate((name,args=[]) => {
            if (!active) throw new Error("Expired project validation");
            const call = start("call",name,"",args,options,false);
            return result("call",call.message);
          });
          if (response?.then) throw new TypeError("Project validation must be synchronous");
        } catch (error) {
          if (error !== exhausted) restoreCommitted(op);
          throw error;
        } finally { active = false; }
      }
      commit(op,message);
      return report;
    } catch (error) { recover(op,error); }
    finally { busy = false; }
  }
  async function requestAsync(op, name, source, args, options, services) {
    acquire(op);
    try {
      const {signal, message} = start(op, name, source, args, options, true);
      let hostError;
      while (status === checkpoint || status === service || status === maskedService || status === paused) {
        if (status!==checkpoint) {
          // Resume even on host errors: Blood must unwind the invocation
          // and may request a masked release before returning a diagnostic.
          const active=status===maskedService ? undefined : signal;
          let size=0, cancelled=false;
          try {
            const [key,values]=decode(decoder.decode(new Uint8Array(memory.buffer,pending.output,pending.length)));
            if ((status===paused)!==(op==="debug") || (status===paused && key!=="F#debug"))
              throw new FormaError(op,"Unexpected debugger exchange");
            const handler=services?.get(key);
            if (!handler) throw new FormaError(op,`No provider for ${key}`);
            cancelled=active?.aborted;
            if (!cancelled) {
              const response=await handler(values,{signal:active});
              cancelled=active?.aborted;
              const tokens=[];
              if (!response || !Object.hasOwn(response,"value") ||
                  (response.error!==undefined && (typeof response.error!=="string" || !response.error)))
                throw new TypeError(`Invalid host reply for ${key}`);
              encode(response.error??"",tokens);
              encode(response.value,tokens);
              const bytes=encoder.encode(JSON.stringify(tokens));
              if (bytes.length>pending.capacity) throw new RangeError("Service reply exceeds 1 MiB");
              new Uint8Array(memory.buffer,pending.input,bytes.length).set(bytes);
              size=bytes.length;
            }
          } catch (error) { hostError??=error; }
          pending=undefined;
          resume(cancelled ? capacity+1 : size);
          continue;
        }
        let aborted;
        try {
          await yieldToHost();
          aborted = signal?.aborted;
        } catch (error) {
          // Even a failed scheduler or signal getter must unwind the
          // pending Blood operation before another request can start.
          hostError??=error;
          aborted=true;
        }
        resume(aborted ? 1 : 0);
      }
      if (op==="invoke" && signal?.aborted) throw new FormaError(op,"execution cancelled");
      if (hostError) throw hostError;
      return result(op, message);
    } catch (error) { recover(op, error); }
    finally { busy = false; }
  }
  async function invokeAsync(name,args=[],options={}) {
    const {grants=[],services=new Map(),replay,...config}=options;
    if (!Array.isArray(args) || !Array.isArray(grants) || !grants.every(k=>typeof k==="string") ||
        !(services instanceof Map) || (replay!==undefined && !Array.isArray(replay)))
      throw new TypeError("Expected argument and grant arrays, a service Map and optional replay array");
    const saved=replay?.map(e=>[e.operation,e.site,e.arguments,e.error,e.response])??null;
    const [error,value,entries]=await requestAsync("invoke",name,"",[grants,args,saved],config,new Map(services));
    const events=entries.map(([operation,site,args,error,response])=>({operation,site,arguments:args,error,response}));
    return {error,value,events};
  }
  async function debug(name,args,at,onPause,options) {
    if (typeof onPause!=="function" || typeof at!=="string" || !at)
      throw new TypeError("Expected breakpoint location and pause callback");
    const stop=async ([site,depth,bindings])=>{
      await onPause({site,depth,bindings});
      return {value:null};
    };
    return requestAsync("debug",name,at,args,options,new Map([["F#debug",stop]]));
  }
  return Object.freeze({
    version,
    physicalMemoryBytes: ceiling,
    get linearMemoryBytes() { return memory?.buffer.byteLength ?? 0; },
    get recoveryBytes() { return committedBytes; },
    get disposed() { return !e; },
    outline: (path, source, options) => request("outline", path, source, [], options),
    inspect: (path, source, options) => request("inspect", path, source, [], options),
    probe: (path, source, options) => request("probe", path, source, [], options),
    load: (path, source, options) => request("load", path, source, [], options),
    revise: (path, source, options) => request("revise", path, source, [], options),
    project: (bundle, options) => request("project", "project", JSON.stringify(bundle), [], options),
    reviseProject,
    call: (name, args = [], options) => request("call", name, "", args, options),
    loadAsync: (path, source, options) => requestAsync("load", path, source, [], options),
    callAsync: (name, args = [], options) => requestAsync("call", name, "", args, options),
    debug,
    invokeAsync,
    dispose() {
      if (!e) return;
      if (busy) throw new FormaError("dispose", "Session busy");
      try {
        resume(0, true);
        e.blood_free(output, capacity);
        e.blood_free(input, capacity);
        e.blood_free(stack, stackSize);
      } catch (error) {
        if (error === exhausted) throw new FormaError("dispose", "Physical memory limit exhausted");
        throw error;
      } finally { release(); }
    },
  });
}
