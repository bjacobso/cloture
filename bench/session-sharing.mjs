import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createSession} from "../wasm/session.mjs";

const module=await WebAssembly.compile(readFileSync("build/forma-session-v1.wasm"));
for (const n of [128,1024]) {
  const session=await createSession(module);
  try {
    session.load("base",`(define base (reduce conj [] [${Array.from({length:n},(_,i)=>i).join(" ")}]))`);
    const initial=session.linearMemoryBytes;
    for (let i=0;i<16;i++) session.load(`fork${i}`,`(define branch${i} (conj base ${i}))`);
    session.load("inspect",`(define inspect [] [(count base) (nth branch0 ${n}) (nth branch15 ${n})])`);
    const inspect=()=>assert.deepEqual(session.call("inspect",[]),[n,0,15]);
    inspect();
    const warm=session.linearMemoryBytes;
    const samples=[];
    for(let i=0;i<51;i++) {
      const start=performance.now();
      inspect();
      samples.push(performance.now()-start);
    }
    console.log(`base ${n}, 16 retained forks: ${initial}/${warm}/${session.linearMemoryBytes} linear bytes base/warm/final, ${(samples.sort((a,b)=>a-b)[25]*1000).toFixed(1)} µs/read`);
  } finally { session.dispose(); }
}
