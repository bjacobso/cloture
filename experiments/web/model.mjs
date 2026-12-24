import {Float,Keyword} from "../../wasm/session.mjs";

// Reject host objects and functions before JSON can silently erase them.
// Preserve ordinary JSON snapshots. When a scalar needs a tag, tag every
// vector as well so user vectors can never be interpreted as scalar tags.
export function packModel(value) {
  let typed = false;
  function visit(x,path,depth) {
    const invalid = () => { throw new TypeError(`Unsupported workspace data at ${path}`); };
    if (depth > 128) invalid();
    if (x === null || typeof x === "string" || typeof x === "boolean") return x;
    if (typeof x === "number") {
      if (!Number.isFinite(x) || (Number.isInteger(x) && !Number.isSafeInteger(x))) invalid();
      return x;
    }
    if (typeof x === "bigint" || x instanceof Float || x instanceof Keyword) {
      typed = true;
      if (typeof x === "bigint") {
        if (BigInt.asIntN(64,x) !== x) invalid();
        return ["i",String(x)];
      }
      return x instanceof Float ? ["f",x.value] : ["k",x.value];
    }
    if (typeof x !== "object") invalid();
    if (Array.isArray(x)) {
      if (Reflect.ownKeys(x).length !== x.length+1) invalid();
      return ["v",Array.from(x,(item,i)=>visit(item,`${path}[${i}]`,depth+1))];
    }
    if (![Object.prototype,null].includes(Object.getPrototypeOf(x))) invalid();
    return Object.fromEntries(Reflect.ownKeys(x).map(key=>{
      const prop = Object.getOwnPropertyDescriptor(x,key);
      if (typeof key !== "string" || !prop.enumerable || !("value" in prop)) invalid();
      return [key,visit(prop.value,`${path}.${key}`,depth+1)];
    }));
  }
  const data = visit(value,"workspace",0);
  return {typed,value:typed ? {data} : structuredClone(value)};
}

export function unpackModel(data,depth=0) {
  const next = item => unpackModel(item,depth+1);
  if (depth > 128) throw new Error("Workspace data depth limit");
  if (data === null || typeof data !== "object") return data;
  if (!Array.isArray(data))
    return Object.fromEntries(Object.entries(data).map(([k,x])=>[k,next(x)]));
  const [tag,value] = data;
  if (data.length === 2) {
    if (tag === "v" && Array.isArray(value)) return value.map(next);
    if (tag === "k") return new Keyword(value);
    if (tag === "f") return new Float(value);
    if (tag === "i" && typeof value === "string" && /^-?\d{1,19}$/.test(value)) {
      const n = BigInt(value);
      if (BigInt.asIntN(64,n) === n) return n;
    }
  }
  throw new Error("Invalid workspace scalar or vector");
}
