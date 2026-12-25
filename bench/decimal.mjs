import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createSession} from "../wasm/session.mjs";
import {random} from "./programs.mjs";

// Draw raw binary64 patterns; using integer random values directly would
// miss subnormals and nearly all decimal point positions.
const samples=new Set(["","0","-0","0.0","-0.1","01","1.0","1e0","1e+21","1e21","NaN",
  "Infinity","1e309","9007199254740993","5e-324","0.000001","1e-7"," 42","0.30000000000000001"]);
const bytes=Buffer.alloc(8), rand=random(1);
for(let i=0;i<5000;i++){
  for(let j=0;j<8;j++) bytes[j]=rand(256);
  const x=bytes.readDoubleBE();
  if(Number.isFinite(x)){samples.add(String(x));samples.add(x.toPrecision(17));}
}
for(let e=-324;e<=308;e++){
  for(const n of [1,1.2345678901234567,-9.999999999999998]){
    const x=Number(`${n}e${e}`);
    if(Number.isFinite(x)) samples.add(String(x));
  }
}
const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try{
  const path="/decimal.lisp";
  session.project({format:"forma-source/v1",entry:path,preludes:[],files:[{path,
    source:"(define check [xs] (map canonical-number? xs))"}]});
  const values=[...samples];
  for(let i=0;i<values.length;i+=64){
    const batch=values.slice(i,i+64);
    const observed=session.call("check",[batch]);
    batch.forEach((s,j)=>assert.equal(observed[j],Number.isFinite(Number(s))&&String(Number(s))===s,s));
  }
}finally{session.dispose();}
console.log(`${samples.size} binary64 spellings matched ECMAScript in Wasm`);
