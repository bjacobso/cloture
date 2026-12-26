import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {crc32} from "node:zlib";
import {createSession} from "../wasm/session.mjs";

const session=await createSession(readFileSync("build/forma-session-v1.wasm"));
try{
  session.project({format:"forma-source/v1",entry:"/main.lisp",preludes:[],files:[{
    path:"/main.lisp",source:`
      (define xor [x y]
        (reduce (fn [n bit]
          (let [sum (+ (quot x bit) (quot y bit))]
            (+ n (* bit (- sum (* 2 (quot sum 2)))))))
          0 [${Array.from({length:32},(_,i)=>2**i).join(" ")}]))
      (define library-crc [xs]
        (let [end (reduce (fn [v b]
          (reduce (fn [c i] (let [half (quot c 2)]
            (if (= c (* half 2)) half (xor half 3988292384))))
            (xor v b) [0 1 2 3 4 5 6 7])) 4294967295 xs)]
          (- 4294967295 end)))
      (define checksum [xs] (match (crc32 xs) None -1 (Some n) n))`}]});
  for(const n of [0,9,64,1024,4097]){
    const bytes=Array.from({length:n},(_,i)=>n===9?49+i:i%256);
    const expected=crc32(Uint8Array.from(bytes));
    if(n<=64)assert.equal(session.call("library-crc",[bytes]),expected);
    if(n===1024)assert.throws(()=>session.call("library-crc",[bytes]),/memory budget exhausted/);
    assert.equal(session.call("checksum",[bytes]),expected);
  }
  assert.throws(()=>session.call("checksum",[Array(256).fill(0)],{steps:100}),/step budget exhausted/);
  console.log("CRC-32: library cost, five lengths and step exhaustion passed");
}finally{session.dispose();}
