import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deflateRawSync,inflateRawSync,constants} from "node:zlib";
import {createSession} from "../wasm/session.mjs";

const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try{
  session.project({format:"forma-source/v1",entry:"/main.lisp",preludes:[],files:[{
    path:"/main.lisp",source:`
      (define expand [ticks]
        (count (reduce (fn [out t] (conj out (nth out (- (count out) 3)))) [97 98 99] ticks)))
      (define unpack [limit bytes]
        (match (inflate-raw limit bytes) None [-1] (Some raw) raw))`}]});
  assert.equal(session.call("expand",[Array(128).fill(0)]),131);
  assert.throws(()=>session.call("expand",[Array(1024).fill(0)]),/memory budget exhausted/);
  const payload=Buffer.from(Array.from({length:8192},(_,i)=>i%113));
  const kinds=new Set();
  for(const options of [{level:0},{strategy:constants.Z_FIXED},{}]){
    const data=[...deflateRawSync(payload,options)];
    kinds.add((data[0]>>1)&3);
    assert.deepEqual(session.call("unpack",[payload.length,data]),[...payload]);
    assert.deepEqual(session.call("unpack",[payload.length-1,data]),[-1]);
    assert.deepEqual(session.call("unpack",[payload.length,data.slice(0,-1)]),[-1]);
  }
  assert.deepEqual(kinds,new Set([0,1,2]));
  const compressed=[...deflateRawSync(payload)];
  assert.throws(()=>session.call("unpack",[payload.length,compressed],{steps:1000}),/step budget exhausted/);
  assert.deepEqual(session.call("unpack",[0,[3,0,-1]]),[-1]);
  assert.deepEqual(session.call("unpack",[1048576,[3,0]]),[]);
  assert.deepEqual(session.call("unpack",[8,[]]),[-1]);
  const seed=deflateRawSync("abc".repeat(8));
  for(let i=0;i<seed.length*8;i++){
    const data=Buffer.from(seed);
    data[i>>3]^=1<<(i%8);
    let expected;
    try{expected=[...inflateRawSync(data,{maxOutputLength:4096})];}
    catch{expected=[-1];}
    assert.deepEqual(session.call("unpack",[4096,[...data]]),expected,`bit ${i}`);
  }
  console.log("DEFLATE: overlap cost, stored, fixed and dynamic blocks, limits and truncation passed");
}finally{session.dispose();}
