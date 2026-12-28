import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";

// Reject lossy JS conversions (NaN -> null, omitted properties, BigInt, etc.).
function encode(value) {
  const text=JSON.stringify(value,(_,v)=>{
    if(typeof v==="number"&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))
      throw Error("number outside the JSON reference range");
    return v;
  });
  if(text===undefined||!isDeepStrictEqual(JSON.parse(text),value))
    throw Error("value cannot round-trip through JSON");
  return text;
}

export function resolveReference(row,registry,used) {
  const key=row.reference;
  if(!key) return row;
  try {
    if(!Object.hasOwn(registry,key)) throw Error("unregistered reference");
    const ref=registry[key], input=JSON.parse(row.expected), output=JSON.parse(row.actual);
    encode(input);
    encode(output);
    let value;
    if(typeof ref==="function") {
      value=ref(input);
      used.set(key,"live");
    } else {
      if(!Array.isArray(ref?.rows)) throw Error("invalid recorded table");
      const digest=createHash("sha256").update(encode(ref.rows)).digest("hex");
      if(digest!==ref.sha256) throw Error("stale digest");
      if(ref.rows.some(r=>!Array.isArray(r)||r.length!==2)) throw Error("invalid recorded row");
      const matches=ref.rows.filter(([x])=>isDeepStrictEqual(x,input));
      if(matches.length!==1) throw Error(`expected one recorded answer, found ${matches.length}`);
      value=matches[0][1];
      used.set(key,`recorded sha256:${digest}`);
    }
    const expected=encode(value);
    return {...row,expected,passed:isDeepStrictEqual(output,JSON.parse(expected))};
  } catch(e) {
    throw Error(`${row.site}: reference ${key}: ${e.message}`);
  }
}
